import { fail, logEvent, ok, requireAdmin } from "../_lib/auth.mjs";
import { randomToken, readBody, sha256 } from "../_lib/security.mjs";
import { nowIso, query, run } from "../_lib/store.mjs";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function appUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "quick-ejari.vercel.app";
  const proto = String(req.headers["x-forwarded-proto"] ?? "https").split(",")[0];
  return `${proto}://${host}`;
}

export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  if (req.method === "GET") {
    const rows = await query(
      `SELECT i.email, i.expires_at, i.used_at, i.created_by,
              (SELECT status FROM users u WHERE u.email = i.email) AS status
         FROM invites i ORDER BY i.expires_at DESC LIMIT 100`,
    );
    return ok(res, { invites: rows });
  }

  if (req.method !== "POST") return fail(res, 405, "GET or POST only");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(res, 400, "Enter a valid email address.");

  const existing = await query("SELECT id, status FROM users WHERE email = ?", [email]);
  if (existing.length && existing[0].status === "approved") {
    return fail(res, 409, "That operator is already approved.");
  }

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
  const userId = existing.length ? existing[0].id : crypto.randomUUID().replace(/-/g, "");

  if (existing.length) {
    await run("UPDATE users SET status = 'pending' WHERE id = ? AND status <> 'approved'", [userId]);
  } else {
    await run(
      "INSERT INTO users (id, email, status, is_admin, created_at) VALUES (?,?,?,?,?)",
      [userId, email, "pending", 0, nowIso()],
    );
  }
  await run(
    "INSERT INTO invites (token_hash, email, created_by, expires_at, purpose) VALUES (?,?,?,?,?)",
    [sha256(token), email, admin.email, expiresAt, "invite"],
  );
  await logEvent(admin.id, "admin", "INVITE_CREATED", email);

  return ok(res, { link: `${appUrl(req)}/join?token=${token}`, email, expiresAt });
}
