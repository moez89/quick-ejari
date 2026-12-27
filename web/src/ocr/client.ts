import { extractDoc } from "./extract";
import type { ExtractedDoc } from "./extract";
import type { OcrEngine, OcrLine } from "./types";

export interface WorkerPage {
  page: number;
  index: number;
  total: number;
  blob: Blob;
  width: number;
  height: number;
  lines: OcrLine[];
  doc: ExtractedDoc;
  ms: number;
}

type Msg =
  | { id: string; type: "page"; page: number; index: number; total: number; blob: Blob; width: number; height: number }
  | { id: string; type: "done" }
  | { id: string; type: "error"; message: string };

/**
 * Rasterize in a worker (keeps the UI alive), then OCR each page with the
 * model currently loaded in this tab.
 */
export function processFile(
  file: File,
  opts: { maxPages?: number; scale?: number },
  hooks: { onProgress?: (page: number, total: number) => void; onPage: (p: WorkerPage) => void },
  engine: OcrEngine | null
): Promise<void> {
  if (!engine) return Promise.reject(new Error("Load an OCR model first"));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const id = Math.random().toString(36).slice(2);
    const queue: Promise<void>[] = [];
    let chain = Promise.resolve();

    const finish = (err?: Error) => {
      worker.terminate();
      if (err) reject(err);
      else resolve();
    };

    worker.onmessage = (ev: MessageEvent<Msg>) => {
      const m = ev.data;
      if (!m || m.id !== id) return;
      if (m.type === "page") {
        hooks.onProgress?.(m.index, m.total);
        chain = chain
          .then(async () => {
            const t0 = performance.now();
            const lines = await engine.ocr(m.blob);
            const ms = Math.round(performance.now() - t0);
            const doc = extractDoc(lines, m.page);
            hooks.onPage({
              page: m.page,
              index: m.index,
              total: m.total,
              blob: m.blob,
              width: m.width,
              height: m.height,
              lines,
              doc,
              ms,
            });
          })
          .catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
        queue.push(chain);
      } else if (m.type === "done") {
        void Promise.all(queue).then(() => finish());
      } else if (m.type === "error") {
        finish(new Error(m.message));
      }
    };
    worker.onerror = (ev) => finish(new Error(ev.message || "PDF worker failed"));

    file
      .arrayBuffer()
      .then((buf) => {
        worker.postMessage(
          {
            id,
            bytes: buf,
            isPdf: file.type === "application/pdf" || /\.pdf$/i.test(file.name),
            maxPages: opts.maxPages ?? 6,
            scale: opts.scale ?? 1.25,
          },
          [buf]
        );
      })
      .catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
  });
}

export interface RasterPage {
  page: number;
  index: number;
  total: number;
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Rasterize only, no OCR. Used by the cloud path: the page image is what gets
 * sent after consent, so no local model needs to be resident.
 */
export function rasterizeFile(
  file: File,
  opts: { maxPages?: number; scale?: number },
  onPage: (p: RasterPage) => void,
  onProgress?: (page: number, total: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const id = Math.random().toString(36).slice(2);
    const finish = (err?: Error) => {
      worker.terminate();
      if (err) reject(err);
      else resolve();
    };
    worker.onmessage = (ev: MessageEvent<Msg>) => {
      const m = ev.data;
      if (!m || m.id !== id) return;
      if (m.type === "page") {
        onProgress?.(m.index, m.total);
        onPage({ page: m.page, index: m.index, total: m.total, blob: m.blob, width: m.width, height: m.height });
      } else if (m.type === "done") {
        finish();
      } else if (m.type === "error") {
        finish(new Error(m.message));
      }
    };
    worker.onerror = (ev) => finish(new Error(ev.message || "PDF worker failed"));
    file
      .arrayBuffer()
      .then((buf) => {
        worker.postMessage(
          {
            id,
            bytes: buf,
            isPdf: file.type === "application/pdf" || /\.pdf$/i.test(file.name),
            maxPages: opts.maxPages ?? 6,
            scale: opts.scale ?? 1.25,
          },
          [buf]
        );
      })
      .catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
  });
}
