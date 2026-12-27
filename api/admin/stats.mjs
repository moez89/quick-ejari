import { ok, requireAdmin } from "../_lib/auth.mjs";
import { query } from "../_lib/store.mjs";

const percentile = (sorted, p) => {
  if (!sorted.length) return null;
  const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[index];
};

export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "GET only" });

  const days = Math.min(90, Math.max(1, Number(req.query?.days ?? 14)));

  const [totals, byProvider, byStatus, series, recentErrors, usersSummary, durations] = await Promise.all([
    query(`SELECT
             (SELECT COUNT(*) FROM runs) AS runs_total,
             (SELECT COUNT(*) FROM runs WHERE created_at >= datetime('now', '-1 day')) AS runs_24h,
             (SELECT COUNT(DISTINCT user_id) FROM runs WHERE created_at >= datetime('now', '-30 day')) AS active_30d,
             (SELECT COUNT(*) FROM users) AS users_total,
             (SELECT COUNT(*) FROM users WHERE status = 'pending') AS pending,
             (SELECT COUNT(*) FROM users WHERE status = 'approved') AS approved,
             (SELECT COUNT(*) FROM runs WHERE status = 'error') AS errors_total,
             (SELECT COUNT(*) FROM runs WHERE exported = 1) AS exports_total`),
    query(`SELECT provider, source, COUNT(*) AS runs, AVG(duration_ms) AS avg_ms,
                  SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors
             FROM runs GROUP BY provider, source ORDER BY runs DESC`),
    query(`SELECT status, COUNT(*) AS n FROM runs GROUP BY status`),
    query(`SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS runs,
                  SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors,
                  AVG(duration_ms) AS avg_ms
             FROM runs WHERE created_at >= datetime('now', ?)
            GROUP BY day ORDER BY day`, [`-${days} day`]),
    query(`SELECT at, kind, code, message, user_id FROM events
            WHERE kind IN ('error','admin','auth') ORDER BY id DESC LIMIT 40`),
    query(`SELECT u.email, u.status, COUNT(r.id) AS runs, MAX(r.created_at) AS last_run,
                  AVG(r.duration_ms) AS avg_ms
             FROM users u LEFT JOIN runs r ON r.user_id = u.id
            GROUP BY u.id ORDER BY runs DESC, u.email LIMIT 50`),
    query(`SELECT duration_ms FROM runs WHERE duration_ms IS NOT NULL
            ORDER BY created_at DESC LIMIT 2000`),
  ]);

  const sorted = durations.map((r) => Number(r.duration_ms)).sort((a, b) => a - b);

  return ok(res, {
    totals: totals[0] ?? {},
    latency: {
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      max: sorted.length ? sorted[sorted.length - 1] : null,
      sampled: sorted.length,
    },
    byProvider,
    byStatus,
    series,
    recentErrors,
    users: usersSummary,
    generatedAt: new Date().toISOString(),
  });
}
