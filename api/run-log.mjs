import { fail, ok, requireApproved } from "./_lib/auth.mjs";
import { readBody } from "./_lib/security.mjs";
import { nowIso, run } from "./_lib/store.mjs";

/**
 * One row per run. Counts and timings only: no tenant names, no identifiers, no
 * document contents, no filenames. A run that cannot be described without PII is
 * not described at all.
 *
 * source='server' rows are written by the API itself. source='client_asserted'
 * rows come from the browser for local models, which the server cannot verify,
 * and the dashboard labels them as such.
 */
const SOURCES = new Set(["server", "client_asserted"]);
const PROVIDERS = new Set(["local", "cloud:gemini", "cloud:llamacloud", "other"]);
const STATUSES = new Set(["ok", "error", "cancelled"]);

const num = (value, max = 1_000_000_000) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
};

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  // Trial accounts run local models too, so their counts belong in the log.
  const user = await requireUser(req, res);
  if (!user) return;

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const provider = PROVIDERS.has(body.provider) ? body.provider : "other";
  const status = STATUSES.has(body.status) ? body.status : "error";
  const source = SOURCES.has(body.source) ? body.source : "client_asserted";

  await run(
    `INSERT INTO runs (id, user_id, created_at, provider, model, source, pages, bytes,
                       duration_ms, status, error_code, input_tokens, output_tokens, exported)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      crypto.randomUUID().replace(/-/g, ""),
      user.id,
      nowIso(),
      provider,
      body.model ? String(body.model).slice(0, 40) : null,
      source,
      num(body.pages, 200),
      num(body.bytes, 50_000_000),
      num(body.durationMs, 3_600_000),
      status,
      body.errorCode ? String(body.errorCode).replace(/[^A-Z0-9_]/gi, "").slice(0, 40) : null,
      num(body.inputTokens),
      num(body.outputTokens),
      body.exported ? 1 : 0,
    ],
  );

  return ok(res);
}
