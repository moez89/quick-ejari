/**
 * Request sizing for the cloud routes.
 *
 * Vercel rejects a serverless invocation body above roughly 4.5 MB before the
 * function runs, so an oversized request never reaches our handler and cannot be
 * answered with a helpful error. The only place to solve it is here, in the tab:
 * pack pages into requests that fit, and shrink a page that cannot fit alone.
 *
 * The limits below are deliberately under the platform cap because the same
 * budget has to cover the JSON envelope around the base64 payload.
 */

/** The platform's documented body cap, kept for reference in messages. */
export const FUNCTION_BODY_LIMIT = 4_500_000;

/** Budget for one request body, measured on the base64 text the platform weighs. */
export const SAFE_BODY_BYTES = 3_400_000;

/** Pages per request. Small requests parallelise better than one large call. */
export const MAX_PAGES_PER_REQUEST = 4;

/**
 * Largest decoded image we will send for one page. base64 adds a third, so this
 * keeps a single-page request inside the budget on its own.
 */
export const MAX_PAGE_BYTES = 2_400_000;

/** Decoded byte length of a base64 string, without allocating the buffer. */
export function base64Bytes(dataB64: string): number {
  const length = dataB64.length;
  if (length === 0) return 0;
  const padding = dataB64.endsWith('==') ? 2 : dataB64.endsWith('=') ? 1 : 0;
  return Math.floor((length * 3) / 4) - padding;
}

/** Bytes one page contributes to the JSON request body. */
export function bodyCost(dataB64: string): number {
  // Quotes, the comma and the mime field. Small, but it is not zero and the
  // budget is checked against it.
  return dataB64.length + 80;
}

export interface BatchPlan {
  batches: number[][];
  /** Pages too large to send alone, as indices into the input. */
  oversize: number[];
}

/**
 * Groups pages into requests that each fit the body budget.
 *
 * Order is preserved so evidence page numbers stay meaningful. A page that
 * cannot fit on its own still gets its own batch and is reported separately:
 * silently dropping it would lose a document, and returning it inside a batch
 * would fail the whole run.
 */
export function planBatches(
  pages: { dataB64: string }[],
  opts: { maxBodyBytes?: number; maxPages?: number } = {},
): BatchPlan {
  const maxBodyBytes = opts.maxBodyBytes ?? SAFE_BODY_BYTES;
  const maxPages = opts.maxPages ?? MAX_PAGES_PER_REQUEST;

  const batches: number[][] = [];
  const oversize: number[] = [];
  let current: number[] = [];
  let currentBytes = 0;

  pages.forEach((page, index) => {
    const cost = bodyCost(page.dataB64 ?? '');

    if (cost > maxBodyBytes) {
      if (current.length) {
        batches.push(current);
        current = [];
        currentBytes = 0;
      }
      batches.push([index]);
      oversize.push(index);
      return;
    }

    if (current.length && (currentBytes + cost > maxBodyBytes || current.length >= maxPages)) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }

    current.push(index);
    currentBytes += cost;
  });

  if (current.length) batches.push(current);
  return { batches, oversize };
}
