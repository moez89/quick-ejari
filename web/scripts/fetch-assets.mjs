// Copies OCR/PDF runtime assets into public/ at build time so the repo stays small
// and the deployed app is still 100% self-hosted (no third-party fetches at runtime).
import { copyFileSync, mkdirSync, existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const pub = join(root, "public");
const ensure = (dir) => mkdirSync(dir, { recursive: true });

function copyIfMissing(src, dst) {
  if (!existsSync(src)) return false;
  if (existsSync(dst) && statSync(dst).mtimeMs >= statSync(src).mtimeMs) return true;
  copyFileSync(src, dst);
  return true;
}

// 1. onnxruntime-web runtime
const ortSrc = join(root, "node_modules", "onnxruntime-web", "dist");
ensure(join(pub, "ort"));
for (const f of readdirSync(ortSrc)) {
  if (f.startsWith("ort-wasm") && (f.endsWith(".wasm") || f.endsWith(".mjs"))) {
    copyIfMissing(join(ortSrc, f), join(pub, "ort", f));
  }
}

// 2. PDFium wasm
ensure(join(pub, "wasm"));
const pdfium = join(root, "node_modules", "@hyzyla", "pdfium", "dist", "pdfium.wasm");
console.log(copyIfMissing(pdfium, join(pub, "wasm", "pdfium.wasm")) ? "assets: pdfium.wasm ready" : "assets: pdfium.wasm MISSING");

// 3. Tesseract.js 7 worker, core and language data
ensure(join(pub, "tess", "core"));
ensure(join(pub, "tess", "lang"));
const tessDist = join(root, "node_modules", "tesseract.js", "dist");
copyIfMissing(join(tessDist, "worker.min.js"), join(pub, "tess", "worker.min.js"));
const coreSrc = join(root, "node_modules", "tesseract.js-core");
if (existsSync(coreSrc)) {
  for (const f of readdirSync(coreSrc)) {
    if (/^tesseract-core.*\.(js|wasm)$/.test(f)) copyIfMissing(join(coreSrc, f), join(pub, "tess", "core", f));
  }
}
for (const lang of ["eng", "ara"]) {
  const dst = join(pub, "tess", "lang", `${lang}.traineddata.gz`);
  if (existsSync(dst) && statSync(dst).size > 100000) continue;
  try {
    // tessdata_fast stores plain .traineddata; tesseract.js wants the gzip form
    const res = await fetch(`https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/${lang}.traineddata`);
    if (!res.ok) throw new Error(String(res.status));
    const raw = Buffer.from(await res.arrayBuffer());
    const { gzipSync } = await import("node:zlib");
    writeFileSync(dst, gzipSync(raw, { level: 9 }));
    console.log(`assets: ${lang}.traineddata.gz ready (${Math.round(raw.length / 1024)} KB)`);
  } catch (err) {
    console.warn(`assets: ${lang}.traineddata.gz failed (${err.message})`);
  }
}

// 4. PP-OCRv6 tiny models, packed as tar archives the SDK expects
const models = [
  {
    tar: "PP-OCRv6_tiny_det.tar",
    files: [
      ["inference.onnx", "https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_det_onnx/resolve/main/inference.onnx"],
      ["inference.yml", "https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_det_onnx/resolve/main/inference.yml"],
    ],
  },
  {
    tar: "PP-OCRv6_tiny_rec.tar",
    files: [
      ["inference.onnx", "https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec_onnx/resolve/main/inference.onnx"],
      ["inference.yml", "https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec_onnx/resolve/main/inference.yml"],
    ],
  },
];

const modelDir = join(pub, "models");
ensure(modelDir);

// Arabic PP-OCRv5 recogniser is converted on Linux (scripts/convert_arabic_rec.sh)
// and committed, so it is not fetched here.
if (!existsSync(join(modelDir, "PP-OCRv5_ar_rec.tar"))) {
  console.warn("assets: PP-OCRv5_ar_rec.tar missing (run scripts/convert_arabic_rec.sh on Linux)");
}

function tarHeader(name, size) {
  const buf = Buffer.alloc(512, 0);
  buf.write(name, 0, 100, "utf8");
  buf.write("000644 \0", 100, "utf8");
  buf.write("000000 \0", 108, "utf8");
  buf.write("000000 \0", 116, "utf8");
  buf.write(size.toString(8).padStart(11, "0") + " ", 124, "utf8");
  buf.write("00000000000 ", 136, "utf8");
  buf.write("        ", 148, "utf8");
  buf.write("0", 156, "utf8");
  buf.write("ustar\0", 257, "utf8");
  buf.write("00", 263, "utf8");
  let sum = 0;
  for (const b of buf) sum += b;
  buf.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "utf8");
  return buf;
}

async function buildTar(spec) {
  const out = join(modelDir, spec.tar);
  if (existsSync(out) && statSync(out).size > 1024 * 1024) return true;
  const chunks = [];
  for (const [name, url] of spec.files) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    const data = Buffer.from(await res.arrayBuffer());
    chunks.push(tarHeader(name, data.length), data);
    const pad = data.length % 512 === 0 ? 0 : 512 - (data.length % 512);
    if (pad) chunks.push(Buffer.alloc(pad, 0));
  }
  chunks.push(Buffer.alloc(1024, 0));
  writeFileSync(out, Buffer.concat(chunks));
  return true;
}

for (const spec of models) {
  try {
    await buildTar(spec);
    console.log(`assets: ${spec.tar} ready`);
  } catch (err) {
    console.warn(`assets: ${spec.tar} could not be built (${err.message}). OCR will not start until it exists.`);
  }
}
