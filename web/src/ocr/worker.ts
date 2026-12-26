import { PDFiumLibrary } from "@hyzyla/pdfium";

type Req = {
  id: string;
  bytes: ArrayBuffer;
  isPdf: boolean;
  maxPages: number;
  scale: number;
};

let libPromise: Promise<PDFiumLibrary> | null = null;
function lib(): Promise<PDFiumLibrary> {
  if (!libPromise) {
    libPromise = PDFiumLibrary.init({ wasmUrl: "/wasm/pdfium.wasm" }).catch((e) => {
      libPromise = null;
      throw e;
    });
  }
  return libPromise;
}

/**
 * Rasterizes up to maxPages of a PDF into JPEG blobs, inside a worker.
 * Pages are closed as soon as their pixels are copied so memory stays bounded.
 */
async function rasterize(bytes: ArrayBuffer, maxPages: number, scale: number) {
  const l = await lib();
  const doc = await l.loadDocument(new Uint8Array(bytes));
  const pages = Array.from(doc.pages()).slice(0, maxPages);
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    try {
      const r = await page.render({ scale, colorSpace: "RGBA" });
      const w = Math.floor(r.width);
      const h = Math.floor(r.height);
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D | null;
      if (!ctx) throw new Error("OffscreenCanvas 2d unavailable");
      ctx.putImageData(new ImageData(new Uint8ClampedArray(r.data), w, h), 0, 0);
      const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
      self.postMessage({
        id: (self as unknown as { __id: string }).__id,
        type: "page",
        page: page.number + 1,
        index: i + 1,
        total: pages.length,
        blob,
        width: w,
        height: h,
      });
    } finally {
      page.close();
    }
  }
}

let currentId = "";

self.onmessage = async (ev: MessageEvent<Req>) => {
  const req = ev.data;
  currentId = req.id;
  (self as unknown as { __id: string }).__id = req.id;
  try {
    if (req.isPdf) {
      await rasterize(req.bytes, req.maxPages, req.scale);
    } else {
      const blob = new Blob([req.bytes], { type: "image/jpeg" });
      self.postMessage({
        id: req.id,
        type: "page",
        page: 1,
        index: 1,
        total: 1,
        blob,
        width: 0,
        height: 0,
      });
    }
    self.postMessage({ id: currentId, type: "done" });
  } catch (e) {
    self.postMessage({ id: currentId, type: "error", message: String((e as Error)?.message ?? e) });
  }
};
