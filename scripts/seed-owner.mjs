/**
 * Seeds the owner account and mints a single use enrolment link.
 * Bootstrap only: it prints a token that can enrol an authenticator, so it must
 * never run in CI or be pasted into public logs.
 *
 * Usage: node scripts/seed-owner.mjs <email>
 */
import { createHmac, createHash, randomBytes, randomUUID } from "node:crypto";

const WORKER = process.env.QE_DATA_URL ?? "https://quick-ejari-data.moezsr.workers.dev";
const SECRET = process.env.INTERNAL_HMAC;
const email = String(process.argv[2] ?? "").trim().toLowerCase();
const appUrl = process.env.APP_URL ?? "https://quick-ejari.vercel.app";

if (!SECRET) throw new Error("INTERNAL_HMAC missing");
if (!email) throw new Error("usage: node scripts/seed-owner.mjs <email>");

const hash = (value) => createHash("sha256").update(String(value)).digest("hex");

async function sql(statement, params = [], mode = "all") {
  const body = JSON.stringify({ sql: statement, params, mode });
  const ts = String(Date.now());
  const sig = createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex");
  const res = await fetch(`${WORKER}/sql`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "quick-ejari-data/1.0",
      "x-qe-ts": ts,
      "x-qe-sig": sig,
    },
    body,
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error);
  return data;
}

const existing = await sql("SELECT id FROM users WHERE email = ?", [email]);
let userId = existing.rows[0]?.id;

if (userId) {
  await sql("UPDATE users SET status = 'approved', is_admin = 1 WHERE id = ?", [userId], "run");
  if (process.argv.includes("--reset")) {
    await sql("UPDATE users SET totp_secret = NULL, totp_enrolled_at = NULL, recovery_hashes = NULL WHERE id = ?", [userId], "run");
    await sql("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", [new Date().toISOString(), userId], "run");
    console.log("reset: authenticator and sessions cleared for", email);
  }
} else {
  userId = randomUUID().replace(/-/g, "");
  await sql(
    "INSERT INTO users (id, email, status, is_admin, created_at) VALUES (?,?,?,?,?)",
    [userId, email, "approved", 1, new Date().toISOString()],
    "run",
  );
}

const token = randomBytes(32).toString("base64url");
const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
await sql(
  "INSERT INTO invites (token_hash, email, created_by, expires_at, purpose) VALUES (?,?,?,?,?)",
  [hash(token), email, "bootstrap", expiresAt, "invite"],
  "run",
);

console.log(`owner ready: ${email} (admin, approved)`);
console.log(`enrolment link: ${appUrl}/join?token=${token}`);
console.log(`expires: ${expiresAt}`);
