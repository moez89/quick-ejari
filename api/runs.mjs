import { fail, ok, requireUser } from "./_lib/auth.mjs";
import { query } from "./_lib/store.mjs";

/**
 * The signed-in operator's own recent runs.
 *
 * Same columns as the admin view: counts and timings only, filtered by user_id
 * so one account can never read another's rows. source='client_asserted' means
 * the browser reported a local run the server could not observe, and the UI
 * labels it as such.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") return fail(res, 405, "GET only");
  const user = await requireUser(req, res);
  if (!user) return;

  const rows = await query(
    `SELECT created_at, provider, model, source, pages, bytes, duration_ms, status, error_code, exported
       FROM runs
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 25`,
    [user.id],
  );

  return ok(res, {
    runs: rows.map((r) => ({
      createdAt: r.created_at,
      provider: r.provider,
      model: r.model,
      source: r.source,
      pages: r.pages,
      bytes: r.bytes,
      durationMs: r.duration_ms,
      status: r.status,
      errorCode: r.error_code,
      exported: Boolean(r.exported),
    })),
  });
}
