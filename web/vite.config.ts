import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const webDir = dirname(fileURLToPath(import.meta.url));
const repoDir = resolve(webDir, '..');
const evalDir = join(repoDir, 'evals');

interface ManifestEntry {
  id: string;
  kind?: string;
  files?: (string | { name: string; path: string })[];
  truth?: string;
}

interface EvalFile {
  name: string;
  disk: string;
  url: string;
}

/**
 * Serves the accuracy-eval packets to the dev-only /eval page and stores the
 * runner's results under evals/results/. Dev server only: never part of a build.
 *
 * Synthetic packets live in evals/packets/ (committed). Real packets are listed
 * in the gitignored evals/local/packets.json, with absolute paths, so tenant
 * documents are read from disk on this machine and never copied into the repo.
 */
function evalApiPlugin(): Plugin {
  function loadPackets(): { id: string; kind: string; files: EvalFile[] }[] {
    const out: { id: string; kind: string; files: EvalFile[] }[] = [];
    for (const manifestPath of [join(evalDir, 'packets.json'), join(evalDir, 'local', 'packets.json')]) {
      if (!existsSync(manifestPath)) continue;
      let doc: { packets?: ManifestEntry[] };
      try {
        doc = JSON.parse(readFileSync(manifestPath, 'utf8')) as { packets?: ManifestEntry[] };
      } catch {
        continue; // a malformed local manifest must not take the dev server down
      }
      for (const p of doc.packets ?? []) {
        const files = (p.files ?? []).map((f) => {
          const name = typeof f === 'string' ? f : f.name;
          const disk = typeof f === 'string'
            ? join(evalDir, 'packets', p.id, f)
            : isAbsolute(f.path) ? f.path : join(repoDir, f.path);
          return {
            name,
            disk,
            url: `/eval-api/file?packet=${encodeURIComponent(p.id)}&name=${encodeURIComponent(name)}`,
          };
        });
        out.push({ id: p.id, kind: p.kind ?? 'synthetic', files });
      }
    }
    return out;
  }

  return {
    name: 'quick-ejari-eval-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/eval-api', (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const pathname = url.pathname;

        if (req.method === 'GET' && pathname === '/manifest') {
          const packets = loadPackets().map((p) => ({
            id: p.id,
            kind: p.kind,
            files: p.files.map((f) => ({ name: f.name, url: f.url })),
          }));
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ packets }));
          return;
        }

        if (req.method === 'GET' && pathname === '/file') {
          const id = url.searchParams.get('packet');
          const name = url.searchParams.get('name');
          const file = loadPackets().find((p) => p.id === id)?.files.find((f) => f.name === name);
          if (!file || !existsSync(file.disk)) {
            res.statusCode = 404;
            res.end('not found');
            return;
          }
          res.setHeader('content-type', 'application/pdf');
          res.end(readFileSync(file.disk));
          return;
        }

        if (req.method === 'POST' && pathname === '/results') {
          const chunks: Buffer[] = [];
          let size = 0;
          req.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > 100 * 1024 * 1024) {
              res.statusCode = 413;
              res.end('result too large');
              req.destroy();
              return;
            }
            chunks.push(chunk);
          });
          req.on('end', () => {
            try {
              const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
                name?: string;
                result?: unknown;
              };
              const safe = (body.name ?? 'result').replace(/[^a-z0-9._-]/gi, '_').slice(0, 80);
              if (!body.result || typeof body.result !== 'object') {
                res.statusCode = 400;
                res.end('missing result');
                return;
              }
              const dir = join(evalDir, 'results');
              mkdirSync(dir, { recursive: true });
              const target = join(dir, `${safe}.json`);
              writeFileSync(target, JSON.stringify(body.result, null, 2));
              res.setHeader('content-type', 'application/json');
              res.end(JSON.stringify({ path: target }));
            } catch (err) {
              res.statusCode = 400;
              res.end(String((err as Error).message ?? err));
            }
          });
          return;
        }

        res.statusCode = 404;
        res.end('unknown eval-api route');
      });
    },
  };
}

/**
 * onnxruntime-web lazily imports its wasm glue module with a `?import` query.
 * Vite's dev server answers that URL for a public/ file with "This file is in
 * /public and will be copied as-is", so OCR cannot load in `vite dev` even
 * though the production build is fine. Serve /ort/* straight from public/ort
 * in dev so the dev server matches production.
 */
function devOrtAssetsPlugin(): Plugin {
  const ortDir = join(webDir, 'public', 'ort');
  return {
    name: 'quick-ejari-dev-ort-assets',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (req.method !== 'GET' || !pathname.startsWith('/ort/')) return next();
        const name = pathname.slice('/ort/'.length);
        if (!/^[A-Za-z0-9._-]+$/.test(name)) return next();
        const disk = join(ortDir, name);
        if (!existsSync(disk)) return next();
        res.setHeader('content-type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        res.end(readFileSync(disk));
      });
    },
  };
}

/**
 * The preview proxy exists only so `vite preview` can drive the real api/
 * handlers locally. Production is served by Vercel, where /api is native.
 */
export default defineConfig({
  plugins: [react(), evalApiPlugin(), devOrtAssetsPlugin()],
  preview: {
    proxy: {
      '/api': {
        target: process.env.QE_API_ORIGIN ?? 'http://localhost:4331',
        changeOrigin: false,
      },
    },
  },
});
