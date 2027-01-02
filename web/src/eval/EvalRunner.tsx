import { useEffect, useState } from 'react';
import { loadEngine } from '../ocr/engines';
import { processFile } from '../ocr/client';
import type { OcrLine } from '../ocr/types';

/**
 * Dev-only accuracy harness page, mounted at /eval in the Vite dev server.
 *
 * It runs the real browser pipeline (same raster worker, same model, same
 * extract.ts) over every packet the dev middleware offers at /eval-api, and
 * posts the raw page output back so evals/score.py can grade it field by field.
 * Nothing here is reachable in a production build.
 */

interface ManifestFile {
  name: string;
  url: string;
}

interface ManifestPacket {
  id: string;
  kind: string;
  files: ManifestFile[];
}

type EvalModel = 'pp-ocrv6' | 'pp-ocrv5-ar' | 'tesseract7';

/** The model under test comes from ?model=, default PP-OCRv6. */
function modelFromQuery(): EvalModel {
  const raw = new URLSearchParams(window.location.search).get('model');
  return raw === 'pp-ocrv5-ar' || raw === 'tesseract7' ? raw : 'pp-ocrv6';
}

interface EvalState {
  status: 'running' | 'done' | 'error';
  packetsDone: number;
  packetsTotal: number;
  current?: string;
  saved?: string;
  error?: string | null;
}

declare global {
  interface Window {
    __evalState?: EvalState;
  }
}

let started = false;

function setState(patch: Partial<EvalState>) {
  window.__evalState = {
    status: 'running',
    packetsDone: 0,
    packetsTotal: 0,
    error: null,
    ...(window.__evalState ?? {}),
    ...patch,
  };
}

interface PageRow {
  file: string;
  page: number;
  docType: string;
  typeConfidence: number;
  meanScore: number;
  lineCount: number;
  ms: number;
  fields: { key: string; value: string; confidence: number }[];
  lines: string[];
}

async function saveResult(packets: unknown[], startedAt: string, model: EvalModel): Promise<string> {
  const result = {
    schema: 'quick-ejari-eval/result@1',
    provider: 'browser',
    model,
    generatedAt: startedAt,
    packets,
  };
  const res = await fetch('/eval-api/results', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: `browser_${model}`, result }),
  });
  if (!res.ok) throw new Error(`saving results failed (${res.status}): ${await res.text()}`);
  const body = (await res.json()) as { path?: string };
  return body.path ?? 'saved';
}

async function runEval(log: (line: string) => void, model: EvalModel): Promise<void> {
  setState({ status: 'running', error: null });
  const startedAt = new Date().toISOString();
  try {
    const manifestRes = await fetch('/eval-api/manifest');
    if (!manifestRes.ok) throw new Error(`manifest request failed (${manifestRes.status})`);
    const manifest = (await manifestRes.json()) as { packets: ManifestPacket[] };
    const packets = manifest.packets ?? [];
    setState({ packetsTotal: packets.length });
    log(`manifest: ${packets.length} packet(s)`);

    const engine = await loadEngine(model);
    log(`engine loaded: ${model}`);
    const results: unknown[] = [];

    for (const packet of packets) {
      setState({ current: packet.id });
      const t0 = performance.now();
      const pages: PageRow[] = [];
      const errors: string[] = [];
      for (const file of packet.files) {
        try {
          const res = await fetch(file.url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const wrapped = new File([blob], file.name, { type: 'application/pdf' });
          await processFile(
            wrapped,
            { maxPages: 4, scale: 1.25 },
            {
              onProgress: (page, total) => {
                setState({ current: `${packet.id}/${file.name} ${page}/${total}` });
              },
              onPage: (p) => {
                pages.push({
                  file: file.name,
                  page: p.page,
                  docType: p.doc.docType,
                  typeConfidence: p.doc.typeConfidence,
                  meanScore: p.doc.meanScore,
                  lineCount: p.lines.length,
                  ms: p.ms,
                  fields: p.doc.fields.map((f) => ({
                    key: f.key,
                    value: f.value,
                    confidence: f.confidence,
                  })),
                  lines: p.lines.map((l: OcrLine) => l.text),
                });
              },
            },
            engine,
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          errors.push(`${file.name}: ${message}`);
          log(`  ${packet.id}/${file.name} failed: ${message}`);
        }
      }
      const ms = Math.round(performance.now() - t0);
      results.push({ id: packet.id, ms, pages, ...(errors.length ? { errors } : {}) });
      // Save after every packet: a long run that is cut short still leaves
      // the packets it finished.
      const saved = await saveResult(results, startedAt, model);
      setState({ packetsDone: results.length, saved });
      log(`done ${packet.id}: ${pages.length} page(s) in ${ms} ms -> ${saved}`);
    }

    await engine.dispose();
    const saved = await saveResult(results, startedAt, model);
    setState({ status: 'done', packetsDone: results.length, saved, current: undefined });
    log(`complete: ${results.length} packet(s) -> ${saved}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    setState({ status: 'error', error: message });
    log(`ERROR: ${message}`);
  }
}

export default function EvalRunner() {
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    if (started) return;
    started = true;
    const log = (line: string) => setLines((prev) => [...prev, line]);
    void runEval(log, modelFromQuery());
  }, []);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <h1 className="text-lg font-bold">Accuracy eval (dev only)</h1>
      <p className="text-sm text-slate-500">
        Runs the browser model plus the browser extractor over every packet in evals/.
        Pick the model with ?model=pp-ocrv6 (default), pp-ocrv5-ar or tesseract7.
        Results go to evals/results/browser_&lt;model&gt;.json and are scored by evals/score.py.
      </p>
      <pre id="eval-log" className="mt-4 whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-xs">
        {lines.length ? lines.join('\n') : 'starting...'}
      </pre>
    </div>
  );
}
