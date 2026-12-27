/**
 * Sign in: email plus an authenticator code, or a single-use recovery code.
 * No password exists to be stolen, reused or reset over email.
 */
import { logEvent, fail, issueSession, ok, recordAttempt, tooManyAttempts } from "../_lib/auth.mjs";
import { clientIp, readBody, sha256, verifyTotp } from "../_lib/security.mjs";
import { nowIso, queryOne, run } from "../_lib/store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const code = String(body.code ?? "").trim();
  if (!email || !code) return fail(res, 400, "Enter your email and your 6 digit code.");

  if (await tooManyAttempts(email, req)) {
    return fail(res, 429, "Too many attempts. Wait 15 minutes and try again.");
  }

  const user = await queryOne(
    "SELECT id, email, status, totp_secret, totp_enrolled_at, recovery_hashes FROM users WHERE email = ?",
    [email],
  );

  // Same response for unknown accounts and bad codes, so this endpoint cannot be
  // used to discover which addresses exist.
  const reject = async (reason) => {
    await recordAttempt(email, req, false, reason);
    await recordAttempt(email, req, false, `ip:${clientIp(req)}`);
    return fail(res, 401, "Email or code is incorrect.");
  };

  if (!user || !user.totp_secret || !user.totp_enrolled_at) return reject("unknown");

  let matched = false;
  if (verifyTotp(user.totp_secret, code)) {
    matched = true;
  } else {
    const hashes = JSON.parse(user.recovery_hashes || "[]");
    const candidate = sha256(code.toUpperCase());
    const index = hashes.indexOf(candidate);
    if (index !== -1) {
      hashes.splice(index, 1);
      await run("UPDATE users SET recovery_hashes = ? WHERE id = ?", [JSON.stringify(hashes), user.id]);
      matched = true;
      await logEvent(user.id, "auth", "RECOVERY_CODE_USED", `${hashes.length} left`);
    }
  }
  if (!matched) return reject("bad_code");

  if (user.status !== "approved" && user.status !== "trial") {
    await recordAttempt(email, req, true, "not_active");
    return fail(
      res,
      403,
      user.status === "pending"
        ? "Your account is waiting for approval."
        : user.status === "suspended"
          ? "This account is suspended."
          : "This account is not active.",
    );
  }

  await run("UPDATE users SET last_login_at = ? WHERE id = ?", [nowIso(), user.id]);
  await recordAttempt(email, req, true, "login");
  await issueSession(req, res, user.id);
  await logEvent(user.id, "auth", "LOGIN", null);
  return ok(res, { email: user.email });
}
