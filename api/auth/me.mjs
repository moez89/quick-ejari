import { currentUser, fail, ok } from "../_lib/auth.mjs";

export default async function handler(req, res) {
  if (req.method !== "GET") return fail(res, 405, "GET only");
  const user = await currentUser(req);
  if (!user) return res.status(200).json({ ok: true, user: null });
  return ok(res, { user: { email: user.email, status: user.status, isAdmin: user.isAdmin } });
}
