/**
 * Signed transport to the Cloudflare Worker that owns the D1 binding.
 * No Cloudflare API token exists anywhere in this deployment.
 */

const WORKER = process.env.QE_DATA_URL ?? "https://quick-ejari-data.moezsr.workers.dev";
const SECRET = () => {
  const value = process.env.INTERNAL_HMAC;
  if (!value) throw new Error("INTERNAL_HMAC is not configured");
  return value;
};
const UA = "quick-ejari-data/1.0";

function hex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(timestamp, body) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
}

async function call(payload) {
  const body = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const response = await fetch(`${WORKER}/sql`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": UA,
      "x-qe-ts": timestamp,
      "x-qe-sig": await sign(timestamp, body),
    },
    body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error ?? `data plane ${response.status}`);
  return data;
}

/** Read rows. */
export async function query(sql, params = []) {
  const out = await call({ sql, params, mode: "all" });
  return out.rows ?? [];
}

/** Read one row or null. */
export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

/** Write. Returns the number of changed rows. */
export async function run(sql, params = []) {
  const out = await call({ sql, params, mode: "run" });
  return out.changes ?? 0;
}

export const nowIso = () => new Date().toISOString();
