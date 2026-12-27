import { fail, logEvent, ok, requireAdmin } from "../_lib/auth.mjs";
import { readBody } from "../_lib/security.mjs";
import { nowIso, query, run } from "../_lib/store.mjs";

const ACTIONS = new Set(["approve", "reject", "suspend", "reinstate"]);

const STATUS_FOR = {
  approve: "approved",
  reinstate: "approved",
  reject: "rejected",
  suspend: "suspended",
};

export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  if (req.method === "GET") {
    const users = await query(
      `SELECT u.id, u.email, u.status, u.is_admin, u.created_at, u.approved_at,
              u.last_login_at, (u.totp_enrolled_at IS NOT NULL) AS enrolled,
              (SELECT COUNT(*) FROM runs r WHERE r.user_id = u.id) AS runs
         FROM users u
        ORDER BY CASE u.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, u.created_at DESC
        LIMIT 200`,
    );
    return ok(res, { users: users.map((u) => ({ ...u, is_admin: Number(u.is_admin) === 1, enrolled: Number(u.enrolled) === 1 })) });
  }

  if (req.method !== "POST") return fail(res, 405, "GET or POST only");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const action = String(body.action ?? "");
  const userId = String(body.userId ?? "");
  if (!ACTIONS.has(action)) return fail(res, 400, "Unknown action.");
  if (!userId) return fail(res, 400, "Missing user.");

  const target = await query("SELECT id, email, status, totp_enrolled_at FROM users WHERE id = ?", [userId]);
  if (!target.length) return fail(res, 404, "No such user.");
  const user = target[0];

  // An account cannot be approved before it has an authenticator, otherwise a
  // leaked invite link would become standing access.
  if (action === "approve" || action === "reinstate") {
    if (!user.totp_enrolled_at) return fail(res, 409, "This operator has not set up their authenticator yet.");
  }

  const status = STATUS_FOR[action];
  await run("UPDATE users SET status = ?, approved_at = ?, approved_by = ? WHERE id = ?", [
    status,
    action === "approve" ? nowIso() : null,
    admin.email,
    userId,
  ]);
  if (action === "suspend" || action === "reject") {
    await run("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", [nowIso(), userId]);
  }
  await logEvent(admin.id, "admin", action.toUpperCase(), user.email);

  return ok(res, { userId, status });
}
