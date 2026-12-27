import { describe, expect, it } from 'vitest';
import {
  MAX_PAGES_PER_REQUEST,
  SAFE_BODY_BYTES,
  base64Bytes,
  bodyCost,
  planBatches,
} from './batch';

/** A base64 string whose decoded size is `bytes`, built without a real image. */
function pageOfBytes(bytes: number): { dataB64: string } {
  const length = Math.ceil(bytes / 3) * 4;
  return { dataB64: 'A'.repeat(length) };
}

describe('base64Bytes', () => {
  it('measures decoded size for padded input', () => {
    expect(base64Bytes('')).toBe(0);
    expect(base64Bytes('TQ==')).toBe(1);
    expect(base64Bytes('TWE=')).toBe(2);
    expect(base64Bytes('TWFu')).toBe(3);
  });

  it('charges the envelope as well as the payload', () => {
    expect(bodyCost('TWFu')).toBe('TWFu'.length + 80);
  });
});

describe('planBatches', () => {
  it('packs small pages up to the page count', () => {
    const pages = Array.from({ length: 10 }, () => pageOfBytes(50_000));
    const { batches, oversize } = planBatches(pages);
    expect(oversize).toEqual([]);
    expect(batches[0]).toHaveLength(MAX_PAGES_PER_REQUEST);
    expect(batches.flat()).toEqual([...Array(10).keys()]);
  });

  it('splits when the byte budget is reached before the page count', () => {
    // Two 1 MB pages plus envelope stay under the 3.4 MB budget; a third does not.
    const pages = Array.from({ length: 5 }, () => pageOfBytes(1_000_000));
    const { batches } = planBatches(pages);
    expect(batches.every((b) => b.length <= 3)).toBe(true);
    expect(batches.flat()).toEqual([0, 1, 2, 3, 4]);
    for (const batch of batches) {
      const bytes = batch.reduce((sum, i) => sum + bodyCost(pages[i].dataB64), 0);
      expect(bytes).toBeLessThanOrEqual(SAFE_BODY_BYTES);
    }
  });

  it('gives an oversized page its own batch and reports it', () => {
    const pages = [pageOfBytes(1_000), pageOfBytes(9_000_000), pageOfBytes(1_000)];
    const { batches, oversize } = planBatches(pages);
    expect(oversize).toEqual([1]);
    expect(batches).toContainEqual([1]);
    expect(batches.flat()).toEqual([0, 1, 2]);
  });

  it('keeps order so page numbers stay meaningful', () => {
    const pages = Array.from({ length: 7 }, () => pageOfBytes(900_000));
    const { batches } = planBatches(pages);
    expect(batches.flat()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('handles a single page without a trailing empty batch', () => {
    const { batches } = planBatches([pageOfBytes(10_000)]);
    expect(batches).toEqual([[0]]);
  });

  it('returns nothing for no pages', () => {
    expect(planBatches([])).toEqual({ batches: [], oversize: [] });
  });
});
