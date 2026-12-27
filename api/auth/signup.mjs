/**
 * Self signup.
 *
 * A stranger types their email, we create a trial account and mail them a single
 * use link. The link lands on the same enrolment screen an invited operator uses,
 * so the authenticator setup is identical and is a hard requirement: a trial
 * account with no authenticator has no session.
 *
 * The response never reveals whether the address already had an account, so this
 * endpoint cannot be used to enumerate users.
 */
import { fail, logEvent, ok, recordAttempt, tooManyAttempts } from "../_lib/auth.mjs";
import { mailConfigured, sendMail } from "../_lib/mail.mjs";
import { randomToken, readBody, sha256 } from "../_lib/security.mjs";
import { nowIso, queryOne, run } from "../_lib/store.mjs";

const LINK_TTL_MINUTES = 30;

const appUrl = () => (process.env.APP_URL ?? "").replace(/\/$/, "");

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, "Enter a valid email address.");
  if (email.length > 200) return fail(res, 400, "That email address is too long.");

  // A link request is cheap to spam, so brake it before doing any work.
  if (await tooManyAttempts(email, req, 5, 30)) {
    return fail(res, 429, "Too many attempts for this address. Try again in half an hour.");
  }

  const existing = await queryOne("SELECT id, status FROM users WHERE email = ?", [email]);

  // A suspended account gets the same neutral answer and no mail, so suspension
  // cannot be probed either.
  if (existing && existing.status === "suspended") {
    await recordAttempt(email, req, true, "signup");
    return ok(res, { mailConfigured: mailConfigured() });
  }

  let userId = existing?.id;
  if (!userId) {
    userId = crypto.randomUUID().replace(/-/g, "");
    const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim().slice(0, 60) || null;
    await run(
      "INSERT INTO users (id, email, status, created_at, signup_ip) VALUES (?,?,?,?,?)",
      [userId, email, "trial", nowIso(), ip],
    );
    await logEvent(userId, "info", "SIGNUP_TRIAL", "self signup created a trial account");
  }

  const token = randomToken();
  const expiresAt = new Date(Date.now() + LINK_TTL_MINUTES * 60_000).toISOString();
  await run(
    "INSERT INTO invites (token_hash, email, created_by, expires_at, purpose) VALUES (?,?,?,?,?)",
    [sha256(token), email, "signup", expiresAt, "signup"],
  );

  const link = `${appUrl()}/join?token=${token}`;
  const mail = await sendMail({
    to: email,
    subject: "Your Quick Ejari sign-in link",
    text:
      `Open this link to set up your Quick Ejari account and authenticator:\n\n${link}\n\n` +
      `The link works once and expires in ${LINK_TTL_MINUTES} minutes. If you did not ask for it, ignore this email.\n\n` +
      `A new account is limited to 10 leases and 50 pages per run. Tenant documents stay in your browser unless you opt in to a cloud model.`,
  });
  await recordAttempt(email, req, mail.sent, "signup");

  return ok(res, {
    mailConfigured: mailConfigured(),
    reason: mail.sent ? undefined : mail.reason,
  });
}
