/**
 * Cloud extraction clients. Nothing here runs unless the operator explicitly
 * turns a cloud model on and confirms the send, per lease.
 *
 * The API key never reaches the browser: the browser posts page images to our
 * own /api/extract-gemini function, which holds the key server-side.
 */

export interface CloudStatus {
  gemini: boolean;
  llamacloud: boolean;
}

export interface CloudPageInput {
  dataB64: string;
  mime: string;
}

export interface CloudEvidence {
  field: string;
  source_text: string;
  page?: number;
}

export interface CloudExtraction {
  document_type: string;
  evidence: CloudEvidence[];
  notes: string;
  unreadable_pages?: number[];
  _meta?: { model: string; ms: number; usage?: { promptTokenCount?: number; candidatesTokenCount?: number } };
  [field: string]: unknown;
}

export async function cloudStatus(): Promise<CloudStatus> {
  try {
    const res = await fetch('/api/cloud-status', { headers: { accept: 'application/json' } });
    if (!res.ok) return { gemini: false, llamacloud: false };
    return (await res.json()) as CloudStatus;
  } catch {
    return { gemini: false, llamacloud: false };
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.includes(',') ? result.split(',', 2)[1] : result);
    };
    reader.onerror = () => reject(new Error('could not read page image'));
    reader.readAsDataURL(blob);
  });
}

export async function extractWithGemini(pages: CloudPageInput[]): Promise<CloudExtraction> {
  const res = await fetch('/api/extract-gemini', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pages }),
  });
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`extraction endpoint returned ${res.status}: ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    const message = (json as { error?: string }).error ?? `extraction failed (${res.status})`;
    throw new Error(message);
  }
  return json as CloudExtraction;
}
