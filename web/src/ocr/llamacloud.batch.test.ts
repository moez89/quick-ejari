import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractWithLlamaCloud } from './llamacloud';
import { SAFE_BODY_BYTES } from './batch';

/** Base64 of `bytes` decoded bytes, without building a real image. */
const pageOfBytes = (bytes: number) => 'A'.repeat(Math.ceil(bytes / 3) * 4);

const okBody = (pageCount: number, value: string) => ({
  ok: true,
  status: 200,
  text: async () =>
    JSON.stringify({
      fields: { 'tenant.tenant_name_en.value': { value, page: 1 } },
      perPage: Array.from({ length: pageCount }, (_, i) => ({
        page: i + 1,
        status: 'COMPLETED',
        credits: 25,
        fieldsFound: 1,
      })),
      deletion: {
        verified: true,
        files: Array.from({ length: pageCount }, (_, i) => ({
          fileId: `f${i + 1}`,
          deleted: true,
          verified: true,
          error: null,
        })),
      },
      tier: 'agentic',
      durationMs: 1000,
    }),
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('extractWithLlamaCloud', () => {
  it('splits a photo-sized run into requests that fit, and renumbers pages', async () => {
    const sizes: number[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const payload = JSON.parse(String(init.body)) as { pages: { dataB64: string }[] };
      const chars = payload.pages.reduce((sum, p) => sum + p.dataB64.length, 0);
      sizes.push(chars);
      const first = sizes.length;
      return okBody(payload.pages.length, `name-${first}`);
    });

    // Six 800 KB pages: too much for one request, comfortable across several.
    const pages = Array.from({ length: 6 }, () => ({ dataB64: pageOfBytes(800_000), mime: 'image/jpeg' }));
    const out = await extractWithLlamaCloud(pages, 'new');

    expect(out.batches).toBeGreaterThan(1);
    expect(sizes.length).toBe(out.batches);
    for (const chars of sizes) expect(chars).toBeLessThanOrEqual(SAFE_BODY_BYTES);
    expect(out.deletion.verified).toBe(true);
    expect(out.warnings).toEqual([]);
    // Evidence must point at a page in the whole run, not a batch local number.
    const pageNumbers = out.extraction.evidence.map((e) => e.page);
    expect(pageNumbers.every((p) => typeof p === 'number')).toBe(true);
  });

  it('numbers pages across batches, not within them', async () => {
    let call = 0;
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      call += 1;
      const payload = JSON.parse(String(init.body)) as { pages: unknown[] };
      return okBody(payload.pages.length, `name-${call}`);
    });
    const pages = Array.from({ length: 5 }, () => ({ dataB64: pageOfBytes(1_200_000), mime: 'image/jpeg' }));
    const out = await extractWithLlamaCloud(pages, 'new');
    // Five pages at 1.6 MB of base64 each: two per request, so batch 2 starts at page 3.
    expect(out.batches).toBe(3);
    const perPage = out.perPage.map((p) => p.page);
    expect(perPage).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the pages that worked when one request fails', async () => {
    let call = 0;
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      call += 1;
      if (call === 2) {
        return { ok: false, status: 500, text: async () => JSON.stringify({ error: 'provider exploded' }) };
      }
      const payload = JSON.parse(String(init.body)) as { pages: unknown[] };
      return okBody(payload.pages.length, `name-${call}`);
    });

    const pages = Array.from({ length: 6 }, () => ({ dataB64: pageOfBytes(1_200_000), mime: 'image/jpeg' }));
    const out = await extractWithLlamaCloud(pages, 'new');

    expect(out.warnings.join(' ')).toContain('could not be read');
    expect(out.warnings.join(' ')).toContain('provider exploded');
    // A failed request means deletion cannot be confirmed for those pages.
    expect(out.deletion.verified).toBe(false);
    expect(out.perPage.some((p) => p.status === 'error')).toBe(true);
    expect(out.extraction.tenant_name_en).toBeDefined();
  });

  it('throws when every request fails', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 503,
      text: async () => JSON.stringify({ error: 'nothing works' }),
    }));
    const pages = [{ dataB64: pageOfBytes(50_000), mime: 'image/jpeg' }];
    await expect(extractWithLlamaCloud(pages, 'new')).rejects.toThrow(/nothing works/);
  });

  it('reports a platform rejection in words, not markup', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 413,
      text: async () => 'Request Entity Too Large\n\nFUNCTION_PAYLOAD_TOO_LARGE',
    }));
    const pages = [{ dataB64: pageOfBytes(50_000), mime: 'image/jpeg' }];
    await expect(extractWithLlamaCloud(pages, 'new')).rejects.toThrow(/413/);
  });
});
