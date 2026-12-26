import { PaddleOCR } from "@paddleocr/paddleocr-js";

export interface OcrLine {
  text: string;
  score: number;
  /** axis-aligned box in source-image pixels */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Self-hosted PP-OCRv6 tiny (PaddlePaddle), 6.1 MB of ONNX under /models.
 * Zero-egress enforcement is the CSP (connect-src 'self') plus same-origin
 * model paths; the SDK rejects a custom fetch in worker mode.
 */
let enginePromise: Promise<unknown> | null = null;

export function warmEngine(): Promise<unknown> {
  if (!enginePromise) {
    enginePromise = PaddleOCR.create({
      textDetectionModelName: "PP-OCRv6_tiny_det",
      textRecognitionModelName: "PP-OCRv6_tiny_rec",
      textDetectionModelAsset: { url: "/models/PP-OCRv6_tiny_det.tar" },
      textRecognitionModelAsset: { url: "/models/PP-OCRv6_tiny_rec.tar" },
      worker: false,
      ortOptions: { backend: "wasm", wasmPaths: "/ort/", numThreads: 1 },
    }).catch((err) => {
      enginePromise = null;
      throw err;
    });
  }
  return enginePromise;
}

interface RawItem {
  text: string;
  score: number;
  poly: Array<{ x: number; y: number }>;
}

export async function runOcr(blob: Blob): Promise<OcrLine[]> {
  const engine = (await warmEngine()) as {
    predict: (input: Blob) => Promise<Array<{ items: RawItem[] }>>;
  };
  const results = await engine.predict(blob);
  const first = results?.[0];
  if (!first) return [];
  return (first.items || []).map((it) => {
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
  }).filter((l) => l.text.length > 0);
}
