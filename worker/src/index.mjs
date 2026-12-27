/**
 * Internal data plane for quick-ejari.
 *
 * The Vercel functions own sessions, cookies and every security decision. This
 * Worker exists for one reason: to hold the D1 binding, so no Cloudflare API
 * token ever has to live inside a publicly reachable function.
 *
 * Everything below requires an HMAC over the exact body plus a timestamp, both
 * signed with INTERNAL_HMAC. A request that cannot prove it came from the app
 * is rejected before it touches SQL.
 */

const MAX_SKEW_MS = 60_000;
const MAX_BODY = 256 * 1024;

const enc = new TextEncoder();

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function expectedSig(secret, ts, body) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${ts}.${body}`)));
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true });
    }
    if (request.method !== "POST" || url.pathname !== "/sql") {
      return json({ error: "not found" }, 404);
    }
    if (!env.INTERNAL_HMAC) {
      return json({ error: "worker is not configured" }, 500);
    }

    const body = await request.text();
    if (body.length > MAX_BODY) return json({ error: "body too large" }, 413);

    const ts = request.headers.get("x-qe-ts") ?? "";
    const sig = request.headers.get("x-qe-sig") ?? "";
    const drift = Math.abs(Date.now() - Number(ts));
    if (!ts || !Number.isFinite(drift) || drift > MAX_SKEW_MS) {
      return json({ error: "stale or missing timestamp" }, 401);
    }
    if (!timingSafeEqual(sig, await expectedSig(env.INTERNAL_HMAC, ts, body))) {
      return json({ error: "bad signature" }, 401);
    }

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return json({ error: "bad json" }, 400);
    }

    const { sql, params = [], mode = "all" } = payload ?? {};
    if (typeof sql !== "string" || sql.length > 8000) {
      return json({ error: "bad sql" }, 400);
    }
    if (!Array.isArray(params) || params.length > 64) {
      return json({ error: "bad params" }, 400);
    }

    try {
      const stmt = env.DB.prepare(sql);
      const bound = params.length ? stmt.bind(...params) : stmt;
      if (mode === "run") {
        const out = await bound.run();
        return json({ ok: true, changes: out.meta?.changes ?? 0 });
      }
      const out = await bound.all();
      return json({ ok: true, rows: out.results ?? [] });
    } catch (error) {
      return json({ error: String(error?.message ?? error).slice(0, 300) }, 400);
    }
  },
};
