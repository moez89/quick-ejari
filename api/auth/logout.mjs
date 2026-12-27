import { currentUser, fail, logEvent, ok, revokeSession } from "../_lib/auth.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  const user = await currentUser(req);
  await revokeSession(req, res);
  if (user) await logEvent(user.id, "auth", "LOGOUT", null);
  return ok(res);
}
