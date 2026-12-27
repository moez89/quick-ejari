/**
 * Invite consumption and authenticator enrolment.
 *
 * There is no email in this flow by design: the owner mints an invite link and
 * hands it to the operator out of band. The link is single use, expires, and
 * only lets the holder set up an authenticator. It never grants access on its
 * own, because the account still has to be approved.
 */
import { fail, issueSession, logEvent, ok, recordAttempt } from "../_lib/auth.mjs";
import { newTotpSecret, otpauthUrl, readBody, recoveryCodes, sha256, verifyTotp } from "../_lib/security.mjs";
import { nowIso, queryOne, run } from "../_lib/store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const token = String(body.token ?? "").trim();
  const action = String(body.action ?? "start");
  if (token.length < 20) return fail(res, 400, "That invite link is not valid.");

  const invite = await queryOne(
    "SELECT token_hash, email, expires_at, used_at, purpose FROM invites WHERE token_hash = ?",
    [sha256(token)],
  );
  if (!invite) return fail(res, 400, "That invite link is not valid.");
  if (invite.used_at) return fail(res, 400, "That invite link has already been used.");
  if (new Date(invite.expires_at).getTime() < Date.now()) return fail(res, 400, "That invite link has expired.");

  let user = await queryOne("SELECT id, email, status, totp_secret, totp_enrolled_at FROM users WHERE email = ?", [
    invite.email,
  ]);

  // A self signup link carries the address, and the account only exists once the
  // holder opens the link. Typing an address creates nothing.
  if (!user && invite.purpose === "signup") {
    const id = crypto.randomUUID().replace(/-/g, "");
    const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim().slice(0, 60) || null;
    await run("INSERT INTO users (id, email, status, created_at, signup_ip) VALUES (?,?,?,?,?)", [
      id,
      invite.email,
      "trial",
      nowIso(),
      ip,
    ]);
    await logEvent(id, "info", "SIGNUP_TRIAL", "self signup confirmed the address and created a trial account");
    user = await queryOne("SELECT id, email, status, totp_secret, totp_enrolled_at FROM users WHERE email = ?", [
      invite.email,
    ]);
  }
  if (!user) return fail(res, 400, "That invite link is not valid.");

  if (action === "start") {
    const pendingSecret = user.totp_enrolled_at ? null : newTotpSecret();
    if (pendingSecret) {
      await run("UPDATE users SET totp_secret = ? WHERE id = ?", [pendingSecret, user.id]);
    }
    return ok(res, {
      email: user.email,
      alreadyEnrolled: Boolean(user.totp_enrolled_at),
      secret: pendingSecret ?? undefined,
      otpauth: pendingSecret ? otpauthUrl(pendingSecret, user.email) : undefined,
    });
  }

  if (action !== "confirm") return fail(res, 400, "Unknown action.");

  const secret = user.totp_secret;
  if (!secret) return fail(res, 400, "Start the setup again.");
  if (!verifyTotp(secret, body.code)) {
    await recordAttempt(user.email, req, false, "enrol");
    return fail(res, 400, "That code did not match. Check the authenticator and try again.");
  }

  const codes = recoveryCodes(10);
  await run(
    "UPDATE users SET totp_enrolled_at = ?, recovery_hashes = ? WHERE id = ?",
    [nowIso(), JSON.stringify(codes.map((c) => sha256(c))), user.id],
  );
  await run("UPDATE invites SET used_at = ? WHERE token_hash = ?", [nowIso(), invite.token_hash]);
  await recordAttempt(user.email, req, true, "enrol");
  await logEvent(user.id, "auth", "TOTP_ENROLLED", "authenticator enrolled");

  // Enrolment is not access: the account still needs approval, and this session
  // exists only so the waiting screen can identify who is waiting.
  await issueSession(req, res, user.id);
  return ok(res, { recoveryCodes: codes, status: user.status });
}
