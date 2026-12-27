/**
 * Transactional email. Used for one thing only: the sign-in link.
 *
 * The key and sender live in the deployment environment, never in the repo, and
 * nothing in this module logs a recipient address or a link. If email is not
 * configured the caller is told so and says it in the UI, instead of the app
 * pretending the mail went out.
 *
 * Resend requires a verified sending domain. Without one, delivery only works to
 * the account owner's own address.
 */
const key = () => process.env.QE_RESEND_API_KEY ?? process.env.RESEND_API_KEY;
const from = () => process.env.QE_MAIL_FROM ?? "";
const replyTo = () => process.env.QE_MAIL_REPLY_TO ?? "";

export const mailConfigured = () => Boolean(key() && from());

export async function sendMail({ to, subject, text }) {
  if (!mailConfigured()) {
    return {
      sent: false,
      reason: "Email is not configured on this deployment. Set QE_RESEND_API_KEY and QE_MAIL_FROM.",
    };
  }
  const payload = { from: from(), to: [to], subject, text };
  // Sign-in mail leaves from propetl.com for now, so give a human somewhere to
  // reply. A no-reply sender on a foreign domain reads as phishing.
  if (replyTo()) payload.reply_to = replyTo();
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const body = await response.text();
      const detail = body.slice(0, 200).replace(/\s+/g, " ");
      return { sent: false, reason: `The email provider refused the message (${response.status}). ${detail}` };
    }
    return { sent: true };
  } catch {
    return { sent: false, reason: "The email provider could not be reached." };
  }
}
