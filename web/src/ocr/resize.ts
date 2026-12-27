/**
 * Shrinks a photo so it can leave the browser at all.
 *
 * A 12 megapixel phone photo is 3 to 6 MB of JPEG, which is more than a serverless
 * request can carry after base64. Resizing in the tab is the only way to send it,
 * and it is also where the resolution should be decided: the longest edge stays
 * large enough to read an Emirates ID, and quality only drops when the bytes force
 * it. Nothing here invents pixels; it only reduces resolution when required.
 */
export async function shrinkToBytes(
  blob: Blob,
  maxBytes: number,
  opts: { maxEdge?: number; minQuality?: number } = {},
): Promise<{ blob: Blob; reencoded: boolean }> {
  if (blob.size <= maxBytes) return { blob, reencoded: false };

  const maxEdge = opts.maxEdge ?? 2800;
  const minQuality = opts.minQuality ?? 0.55;

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    // Some formats cannot be decoded by the browser. Send the original and let
    // the caller report a size failure rather than pretending it was shrunk.
    return { blob, reencoded: false };
  }

  const longest = Math.max(bitmap.width, bitmap.height);
  let edge = Math.min(maxEdge, longest);
  let best: Blob | null = null;

  try {
    while (edge >= 900) {
      const ratio = edge / longest;
      const width = Math.max(1, Math.round(bitmap.width * ratio));
      const height = Math.max(1, Math.round(bitmap.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { blob, reencoded: false };
      ctx.drawImage(bitmap, 0, 0, width, height);

      for (const quality of [0.85, 0.75, 0.65, minQuality]) {
        const out = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
        );
        if (!out) continue;
        if (!best || out.size < best.size) best = out;
        if (out.size <= maxBytes) return { blob: out, reencoded: true };
      }
      edge = Math.floor(edge * 0.8);
    }
  } finally {
    bitmap.close();
  }

  // Best effort: caller sees a blob that is still too large and can say so.
  return { blob: best ?? blob, reencoded: Boolean(best) };
}
