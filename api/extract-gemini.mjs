// Gemini extraction proxy. The API key lives only in the server environment.
// The browser posts page images here; nothing is written to disk or logged.
//
// Retention: pages are sent to Gemini as inline data, not uploaded through the
// Files API, so no file object is created that would need deleting. Google's
// own handling of API requests is governed by their terms, not by us; we say so
// in the UI rather than promising a deletion we do not control.

import { requireApproved } from "./_lib/auth.mjs";
import { nowIso, run as dbRun } from "./_lib/store.mjs";

const MODEL = "gemini-3-flash-preview";
const FALLBACK_MODEL = "gemini-2.5-flash";
const MAX_PAGES = 8;
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 12 * 1024 * 1024;

// While the deployment is still reachable without a login, do not let a stray
// script spend the operator's provider quota. Same-origin only, and a coarse
// per-instance cap. This is a brake, not authentication: the real gate is
// deployment protection.
const ALLOWED_HOST = /^(quick-ejari(-[a-z0-9-]+)?\.vercel\.app|localhost)(:\d+)?$/;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX = 20;
const hits = new Map();

function hostOf(value) {
  if (!value) return "";
  try {
    return new URL(value).host;
  } catch {
    return "";
  }
}

function sameOrigin(req) {
  const origin = req.headers?.origin;
  if (origin) return ALLOWED_HOST.test(hostOf(origin));
  const referer = req.headers?.referer;
  if (referer) return ALLOWED_HOST.test(hostOf(referer));
  return false;
}

function rateLimited(req) {
  const ip = (req.headers?.["x-forwarded-for"] ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 500) {
    for (const [k, v] of hits) if (v.every((t) => now - t > RATE_WINDOW_MS)) hits.delete(k);
  }
  return recent.length > RATE_MAX;
}

const FIELD_SPEC = `
Return only values that are literally printed on the supplied pages.
If a value is absent, return null for it. Never guess, never infer a value from
another field, never expand an abbreviation, never change digits that are not
printed that way. Dates as YYYY-MM-DD or null. Emirates ID as printed
(15 digits, with or without dashes).`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    document_type: {
      type: "string",
      enum: ["TENANCY_CONTRACT", "EMIRATES_ID", "PASSPORT", "VISA", "TITLE_DEED", "BANK_STATEMENT", "OTHER", "UNKNOWN"],
    },
    tenant_name_en: { type: "string", nullable: true },
    tenant_name_ar: { type: "string", nullable: true },
    owner_name: { type: "string", nullable: true },
    emirates_id: { type: "string", nullable: true },
    eid_expiry_date: { type: "string", nullable: true },
    passport_no: { type: "string", nullable: true },
    passport_expiry_date: { type: "string", nullable: true },
    nationality: { type: "string", nullable: true },
    date_of_birth: { type: "string", nullable: true },
    visa_number: { type: "string", nullable: true },
    visa_expiry_date: { type: "string", nullable: true },
    dewa_premise_number: { type: "string", nullable: true },
    community: { type: "string", nullable: true },
    property_type: { type: "string", nullable: true },
    property_sub_type: { type: "string", nullable: true },
    floor: { type: "string", nullable: true },
    unit_number: { type: "string", nullable: true },
    start_date: { type: "string", nullable: true },
    end_date: { type: "string", nullable: true },
    annual_rent: { type: "string", nullable: true },
    contract_value: { type: "string", nullable: true },
    security_deposit: { type: "string", nullable: true },
    payment_count: { type: "string", nullable: true },
    installments: { type: "array", items: { type: "string" }, nullable: true },
    contract_number: { type: "string", nullable: true },
    evidence: {
      type: "array",
      items: {
        type: "object",
        properties: {
          field: { type: "string" },
          source_text: { type: "string" },
          page: { type: "integer" },
        },
        required: ["field", "source_text"],
      },
    },
    unreadable_pages: { type: "array", items: { type: "integer" } },
    notes: { type: "string" },
  },
  required: ["document_type", "evidence", "notes"],
};

async function callGemini(model, key, parts) {
  const body = {
    contents: [{ parts }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0,
    },
  };
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`gemini ${model} ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("gemini returned no text");
  return { parsed: JSON.parse(text), usage: json.usageMetadata ?? null };
}

export async function extractPages({ pages, key = process.env.GEMINI_API_KEY }) {
  if (!key) {
    const err = new Error(
      "GEMINI_API_KEY is not configured on the server. Cloud extraction is unavailable.",
    );
    err.status = 503;
    throw err;
  }
  if (!Array.isArray(pages) || pages.length === 0) {
    const err = new Error("no pages supplied");
    err.status = 400;
    throw err;
  }
  if (pages.length > MAX_PAGES) {
    const err = new Error(`at most ${MAX_PAGES} pages per request`);
    err.status = 400;
    throw err;
  }

  let total = 0;
  const parts = [{
    text: `${FIELD_SPEC}\nThese pages belong to one lease packet. Page 1 is the first page supplied.`,
  }];
  pages.forEach((p, i) => {
    if (!p || typeof p.dataB64 !== "string" || !p.mime) {
      const err = new Error(`page ${i + 1} is malformed`);
      err.status = 400;
      throw err;
    }
    const bytes = Math.floor((p.dataB64.length * 3) / 4);
    if (bytes > MAX_PAGE_BYTES) {
      const err = new Error(`page ${i + 1} is larger than 4 MB`);
      err.status = 413;
      throw err;
    }
    total += bytes;
    if (total > MAX_TOTAL_BYTES) {
      const err = new Error("pages exceed 12 MB in total");
      err.status = 413;
      throw err;
    }
    parts.push({ text: `Page ${i + 1}:` });
    parts.push({ inlineData: { mimeType: p.mime, data: p.dataB64 } });
  });

  const started = Date.now();
  let model = MODEL;
  let out;
  try {
    out = await callGemini(model, key, parts);
  } catch (e) {
    if (e.status === 404 || e.status === 400) {
      model = FALLBACK_MODEL;
      out = await callGemini(model, key, parts);
    } else {
      throw e;
    }
  }
  return { ...out.parsed, _meta: { model, ms: Date.now() - started, usage: out.usage } };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "POST only" });
    return;
  }
  // A session is now the real gate on a paid provider call. The origin check and
  // rate cap below stay as defence in depth.
  const user = await requireApproved(req, res);
  if (!user) return;
  if (!sameOrigin(req)) {
    res.status(403).json({ error: "This endpoint only accepts requests from the app itself." });
    return;
  }
  if (rateLimited(req)) {
    res.status(429).json({ error: "Too many extraction requests from this address. Try again later." });
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { res.status(400).json({ error: "invalid JSON" }); return; }
  }
  const pages = Array.isArray(body?.pages) ? body.pages : [];
  const bytes = pages.reduce((sum, p) => sum + (typeof p?.dataB64 === "string" ? p.dataB64.length : 0), 0);
  const startedAt = Date.now();
  try {
    const result = await extractPages({ pages: body?.pages });
    const usage = result?._meta?.usage ?? {};
    res.status(200).json(result);
    void recordRun(user.id, {
      provider: "cloud:gemini",
      model: result?._meta?.model ?? "gemini",
      pages: pages.length,
      bytes,
      durationMs: Date.now() - startedAt,
      status: "ok",
      inputTokens: usage.promptTokenCount ?? usage.input_tokens ?? null,
      outputTokens: usage.candidatesTokenCount ?? usage.output_tokens ?? null,
    });
  } catch (e) {
    res.status(e.status ?? 500).json({ error: String(e.message ?? e) });
    void recordRun(user.id, {
      provider: "cloud:gemini",
      model: "gemini",
      pages: pages.length,
      bytes,
      durationMs: Date.now() - startedAt,
      status: "error",
      errorCode: String(e.code ?? e.status ?? "GEMINI_ERROR").replace(/[^A-Za-z0-9_]/g, "").slice(0, 40),
    });
  }
}

/**
 * Telemetry is best effort: a failed insert must never turn a successful
 * extraction into an error the operator sees.
 */
async function recordRun(userId, row) {
  try {
    await dbRun(
      `INSERT INTO runs (id, user_id, created_at, provider, model, source, pages, bytes,
                         duration_ms, status, error_code, input_tokens, output_tokens, exported)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      [
        crypto.randomUUID().replace(/-/g, ""),
        userId,
        nowIso(),
        row.provider,
        row.model ? String(row.model).slice(0, 40) : null,
        "server",
        row.pages ?? null,
        row.bytes ?? null,
        row.durationMs ?? null,
        row.status,
        row.errorCode ?? null,
        row.inputTokens ?? null,
        row.outputTokens ?? null,
      ],
    );
  } catch {
    // ignore
  }
}
