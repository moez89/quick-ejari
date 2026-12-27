/**
 * Sessions, guards and the approval model.
 *
 * Sessions are opaque ids in D1 plus an HMAC tag in the cookie, so a session can
 * be revoked server side (unlike a self-contained token) and forging a cookie
 * needs the server secret, not just a guess.
 */
import { createHmac } from "node:crypto";
import { clearCookie, clientIp, parseCookies, requestIsSecure, safeEqual, setCookie, sha256 } from "./security.mjs";
import { nowIso, queryOne, run } from "./store.mjs";

export const SESSION_COOKIE = "qe_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

const secret = () => {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET is missing or too short");
  return value;
};

export function ok(res, data = {}) {
  res.status(200).json({ ok: true, ...data });
}

export function fail(res, status, error) {
  res.status(status).json({ ok: false, error });
}

function tag(sessionId) {
  return createHmac("sha256", secret()).update(sessionId).digest("base64url");
}

export async function issueSession(req, res, userId) {
  const sessionId = crypto.randomUUID().replace(/-/g, "");
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await run(
    "INSERT INTO sessions (id, user_id, created_at, expires_at, ua_hash) VALUES (?,?,?,?,?)",
    [sessionId, userId, createdAt, expiresAt, sha256(req.headers["user-agent"] ?? "")],
  );
  setCookie(res, SESSION_COOKIE, `${sessionId}.${tag(sessionId)}`, SESSION_TTL_SECONDS, requestIsSecure(req));
  return sessionId;
}

export async function revokeSession(req, res) {
  const cookies = parseCookies(req.headers.cookie ?? "");
  const raw = cookies[SESSION_COOKIE];
  if (raw) {
    const [sessionId] = raw.split(".");
    if (sessionId) {
      await run("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", [
        nowIso(),
        sessionId,
      ]);
    }
  }
  clearCookie(res, SESSION_COOKIE, requestIsSecure(req));
}

/** Returns the signed-in user, or null. Never trusts the cookie without the DB row. */
export async function currentUser(req) {
  const raw = parseCookies(req.headers.cookie ?? "")[SESSION_COOKIE];
  if (!raw) return null;
  const [sessionId, signature] = raw.split(".");
  if (!sessionId || !signature) return null;
  if (!safeEqual(signature, tag(sessionId))) return null;

  const row = await queryOne(
    `SELECT s.id AS sid, s.expires_at, u.id, u.email, u.status, u.is_admin
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.revoked_at IS NULL`,
    [sessionId],
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return { id: row.id, email: row.email, status: row.status, isAdmin: Number(row.is_admin) === 1 };
}

export async function requireUser(req, res) {
  const user = await currentUser(req);
  if (!user) {
    fail(res, 401, "Sign in to continue.");
    return null;
  }
  return user;
}

export async function requireApproved(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (user.status !== "approved") {
    fail(
      res,
      403,
      user.status === "pending"
        ? "Your account is waiting for approval."
        : user.status === "trial"
          ? "Cloud extraction needs an approved account. Local models and export work now."
          : "This account is not active.",
    );
    return null;
  }
  return user;
}

export async function requireAdmin(req, res) {
  const user = await requireApproved(req, res);
  if (!user) return null;
  if (!user.isAdmin) {
    fail(res, 403, "Admin access only.");
    return null;
  }
  return user;
}

/** Coarse brute force brake: N failures per email or IP inside the window. */
export async function tooManyAttempts(email, req, limit = 8, minutes = 15) {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const emailHash = sha256(String(email).toLowerCase());
  const rows = await queryOne(
    `SELECT
       (SELECT COUNT(*) FROM login_attempts WHERE email_hash = ? AND at > ? AND ok = 0) AS by_email,
       (SELECT COUNT(*) FROM login_attempts WHERE reason = ? AND at > ? AND ok = 0) AS by_ip`,
    [emailHash, since, `ip:${clientIp(req)}`, since],
  );
  return Number(rows?.by_email ?? 0) >= limit || Number(rows?.by_ip ?? 0) >= limit * 3;
}

export async function recordAttempt(email, req, okFlag, reason) {
  await run("INSERT INTO login_attempts (email_hash, at, ok, reason) VALUES (?,?,?,?)", [
    sha256(String(email).toLowerCase()),
    nowIso(),
    okFlag ? 1 : 0,
    reason,
  ]);
}

export async function logEvent(userId, kind, code = null, message = null) {
  try {
    await run("INSERT INTO events (at, user_id, kind, code, message) VALUES (?,?,?,?,?)", [
      nowIso(),
      userId,
      kind,
      code,
      message ? String(message).slice(0, 400) : null,
    ]);
  } catch {
    // telemetry must never break the request it describes
  }
}
