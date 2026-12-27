/**
 * Trial limits.
 *
 * A self signed up account may process 10 leases in total and 50 pages in one
 * run. Approved accounts keep the same per run page ceiling and lose the lease
 * count limit.
 *
 * Honesty about enforcement: this counter guards the cloud routes and the app's
 * own pipeline, and it is the number the UI shows. A local run happens inside the
 * operator's browser, so a determined user can call the local model without
 * telling us. The counter is a product limit, not a security boundary.
 */
import { fail, ok, requireUser } from "../_lib/auth.mjs";
import { readBody } from "../_lib/security.mjs";
import { nowIso, queryOne, run } from "../_lib/store.mjs";

export const TRIAL_FILES = 10;
export const PAGES_PER_RUN = 50;

const shape = (row) => ({
  status: row.status,
  filesUsed: Number(row.files_used ?? 0),
  filesLimit: row.status === "approved" ? null : TRIAL_FILES,
  pagesPerRun: PAGES_PER_RUN,
});

export default async function handler(req, res) {
  const user = await requireUser(req, res);
  if (!user) return;

  if (req.method === "GET") {
    const row = await queryOne("SELECT status, files_used FROM users WHERE id = ?", [user.id]);
    if (!row) return fail(res, 401, "Sign in to continue.");
    return ok(res, shape(row));
  }

  if (req.method !== "POST") return fail(res, 405, "GET or POST only");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const files = Number(body.files ?? 0);
  if (!Number.isInteger(files) || files < 1 || files > PAGES_PER_RUN) {
    return fail(res, 400, `Send a whole number of files between 1 and ${PAGES_PER_RUN}.`);
  }

  // The limit is enforced inside the UPDATE, so two concurrent runs cannot both
  // pass a check-then-write and overshoot.
  const changed = await run(
    `UPDATE users SET files_used = files_used + ?
      WHERE id = ? AND (status = 'approved' OR status = 'trial') AND (status = 'approved' OR files_used + ? <= ?)`,
    [files, user.id, files, TRIAL_FILES],
  );

  const row = await queryOne("SELECT status, files_used FROM users WHERE id = ?", [user.id]);
  if (!row) return fail(res, 401, "Sign in to continue.");

  if (changed === 0 && row.status === "trial") {
    return fail(
      res,
      429,
      `A trial account can process ${TRIAL_FILES} leases. You have used ${row.files_used} of ${TRIAL_FILES}. Ask for an upgrade to continue.`,
    );
  }

  await run("UPDATE users SET last_login_at = COALESCE(last_login_at, ?) WHERE id = ?", [nowIso(), user.id]);
  return ok(res, shape(row));
}
