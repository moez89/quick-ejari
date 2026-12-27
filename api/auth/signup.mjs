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
import { fail, ok, recordAttempt, tooManyAttempts } from "../_lib/auth.mjs";
import { mailConfigured, sendMail } from "../_lib/mail.mjs";
import { randomToken, readBody, sha256 } from "../_lib/security.mjs";
import { queryOne, run } from "../_lib/store.mjs";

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

  let existing = await queryOne("SELECT id, status FROM users WHERE email = ?", [email]);

  // A suspended account gets the same neutral answer and no mail, so suspension
  // cannot be probed either.
  if (existing && existing.status === "suspended") {
    await recordAttempt(email, req, true, "signup");
    return ok(res, { mailConfigured: mailConfigured() });
  }

  // No account row yet. The address is carried on the link, and the account is
  // only created when the holder proves they can open it. Typing someone else's
  // address therefore creates nothing.
  const token = randomToken();
  const expiresAt = new Date(Date.now() + LINK_TTL_MINUTES * 60_000).toISOString();
  await run(
    "INSERT INTO invites (token_hash, email, created_by, expires_at, purpose) VALUES (?,?,?,?,?)",
    [sha256(token), email, "signup", expiresAt, "signup"],
  );

  // Email is sent from the PropETL Resend account until Quick Ejari has its own
  // verified domain. The notice is on by default and only disappears when the
  // deployment is told the domain is live, so it cannot be forgotten silently.
  const ownDomain = process.env.QE_MAIL_DOMAIN_LIVE === "1";
  const interim =
    "Sent from propetl.com for now: Quick Ejari's own sending domain is not live yet, so this message comes from our PropETL domain. " +
    "The product you are signing in to is Quick Ejari, and this will come from its own domain once that is set up.";

  const link = `${appUrl()}/join?token=${token}`;
  const mail = await sendMail({
    to: email,
    subject: "QUICK EJARI sign-in link",
    text:
      `Open this link to finish setting up your Quick Ejari account and authenticator:\n\n${link}\n\n` +
      `The link works once and expires in ${LINK_TTL_MINUTES} minutes. If you did not ask for it, ignore this email and nothing is created.\n\n` +
      (ownDomain ? "" : `${interim}\n\n`) +
      `A new account is limited to 10 leases and 50 pages per run. Tenant documents stay in your browser unless you opt in to a cloud model, and cloud models need an approved account.\n\n` +
      `Quick Ejari is open source: https://github.com/moez89/quick-ejari`,
  });
  await recordAttempt(email, req, mail.sent, "signup");

  return ok(res, {
    mailConfigured: mailConfigured(),
    reason: mail.sent ? undefined : mail.reason,
  });
}
