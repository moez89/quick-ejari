// Copies OCR/PDF runtime assets into public/ at build time so the repo stays small
// and the deployed app is still 100% self-hosted (no third-party fetches at runtime).
import { copyFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const pub = join(root, "public");

function ensure(dir) {
  mkdirSync(dir, { recursive: true });
}

function copyIfMissing(src, dst) {
  if (!existsSync(src)) return false;
  if (existsSync(dst) && statSync(dst).mtimeMs >= statSync(src).mtimeMs) return true;
  copyFileSync(src, dst);
  return true;
}

// 1. onnxruntime-web wasm runtime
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
if (copyIfMissing(pdfium, join(pub, "wasm", "pdfium.wasm"))) {
  console.log("assets: pdfium.wasm ready");
} else {
  console.warn("assets: pdfium.wasm missing from node_modules");
}

// 3. PP-OCRv6 tiny models, packed as tar archives the SDK expects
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
  const { writeFileSync } = await import("node:fs");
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
