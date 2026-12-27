export interface OcrLine {
  text: string;
  score: number;
  /** axis-aligned box in source-image pixels */
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ModelId =
  | "pp-ocrv6"
  | "tesseract7"
  | "ocria-nano-15"
  | "pp-ocrv5-ar"
  | "cloud:gemini"
  | "cloud:llamacloud";

export interface OcrEngine {
  id: ModelId;
  label: string;
  ocr(blob: Blob, onProgress?: (fraction: number) => void): Promise<OcrLine[]>;
  dispose(): Promise<void>;
  /** approximate resident cost reported to the UI, MB */
  footprintMb: number;
}

export interface ModelOption {
  id: ModelId;
  label: string;
  detail: string;
  /** false means the UI shows it but Load explains why it cannot run yet */
  ready: boolean;
  /** true when the model runs on a server after explicit consent, not in this tab */
  cloud?: boolean;
  blockedReason?: string;
}
