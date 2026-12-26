import { PaddleOCR } from "@paddleocr/paddleocr-js";
import { createWorker } from "tesseract.js";
import type { ModelId, ModelOption, OcrEngine, OcrLine } from "./types";

/**
 * Model registry. Every engine runs fully in the browser; assets are served from
 * this origin, so selecting a model never causes a third-party request.
 */
export const MODELS: ModelOption[] = [
  {
    id: "pp-ocrv6",
    label: "PP-OCRv6 tiny",
    detail: "PaddleOCR + onnxruntime-web · 6.1 MB",
    ready: true,
  },
  {
    id: "tesseract7",
    label: "Tesseract.js 7",
    detail: "LSTM · eng + ara · 5.5 MB",
    ready: true,
  },
  {
    id: "ocria-nano-15",
    label: "OCRia-nano-1.5",
    detail: "LlamaIndex · 32M params · ONNX",
    ready: false,
    blockedReason:
      "Ships under a custom LlamaIndex licence (not MIT compatible) and needs a router + detector + per-script recogniser pipeline. Not wired yet.",
  },
  {
    id: "pp-ocrv5-ar",
    label: "PP-OCRv5 mobile rec (Arabic)",
    detail: "PaddleOCR fine-tune · medyas",
    ready: false,
    blockedReason:
      "Published as Paddle .pdiparams, not ONNX, so the browser runtime cannot load it until it is converted with paddle2onnx.",
  },
];

interface RawItem {
  text: string;
  score: number;
  poly: Array<{ x: number; y: number }>;
}

function polyToBox(it: RawItem): OcrLine {
  const xs = it.poly.map((p) => p.x);
  const ys = it.poly.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    text: (it.text || "").trim(),
    score: it.score ?? 0,
    x,
    y,
    w: Math.max(...xs) - x,
    h: Math.max(...ys) - y,
  };
}

type PaddleInstance = {
  predict: (input: Blob) => Promise<Array<{ items: RawItem[] }>>;
  destroy?: () => Promise<void> | void;
};

async function createPaddleEngine(): Promise<OcrEngine> {
  const instance = (await PaddleOCR.create({
    textDetectionModelName: "PP-OCRv6_tiny_det",
    textRecognitionModelName: "PP-OCRv6_tiny_rec",
    textDetectionModelAsset: { url: "/models/PP-OCRv6_tiny_det.tar" },
    textRecognitionModelAsset: { url: "/models/PP-OCRv6_tiny_rec.tar" },
    worker: false,
    ortOptions: { backend: "wasm", wasmPaths: "/ort/", numThreads: 1 },
  })) as unknown as PaddleInstance;

  return {
    id: "pp-ocrv6",
    label: "PP-OCRv6 tiny",
    footprintMb: 12,
    async ocr(blob) {
      const results = await instance.predict(blob);
      const first = results?.[0];
      if (!first) return [];
      return (first.items || []).map(polyToBox).filter((l) => l.text.length > 0);
    },
    async dispose() {
      await instance.destroy?.();
    },
  };
}

interface TessLine {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
interface TessBlock {
  paragraphs?: Array<{ lines?: TessLine[] }>;
}

async function createTesseractEngine(): Promise<OcrEngine> {
  const worker = await createWorker(["eng", "ara"], 1, {
    workerPath: "/tess/worker.min.js",
    corePath: "/tess/core",
    langPath: "/tess/lang",
    cacheMethod: "none",
  });

  return {
    id: "tesseract7",
    label: "Tesseract.js 7",
    footprintMb: 20,
    async ocr(blob, onProgress) {
      const { data } = await worker.recognize(blob, {}, { blocks: true, text: false });
      onProgress?.(1);
      const blocks = (data as unknown as { blocks?: TessBlock[] }).blocks ?? [];
      const lines: OcrLine[] = [];
      for (const b of blocks) {
        for (const p of b.paragraphs ?? []) {
          for (const l of p.lines ?? []) {
            const text = (l.text || "").trim();
            if (!text) continue;
            lines.push({
              text,
              score: (l.confidence ?? 0) / 100,
              x: l.bbox.x0,
              y: l.bbox.y0,
              w: l.bbox.x1 - l.bbox.x0,
              h: l.bbox.y1 - l.bbox.y0,
            });
          }
        }
      }
      return lines;
    },
    async dispose() {
      await worker.terminate();
    },
  };
}

export function modelOption(id: ModelId): ModelOption {
  const m = MODELS.find((x) => x.id === id);
  if (!m) throw new Error(`unknown model ${id}`);
  return m;
}

/** Loads one engine at a time. Call dispose() on the previous engine first. */
export async function loadEngine(id: ModelId): Promise<OcrEngine> {
  const opt = modelOption(id);
  if (!opt.ready) throw new Error(opt.blockedReason ?? "model not available yet");
  if (id === "pp-ocrv6") return createPaddleEngine();
  if (id === "tesseract7") return createTesseractEngine();
  throw new Error("model not implemented");
}
