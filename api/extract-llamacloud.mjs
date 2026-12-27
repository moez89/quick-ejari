// LlamaCloud extraction. Server side only, session gated, and it deletes every
// uploaded file it creates.
//
// The trust promise for this route is deletion, not retention policy: each page
// is uploaded, extracted, then removed, and the removal is verified with a
// follow-up read. If the read does not 404, the response says so instead of
// claiming a clean run.
//
// Credentials: LLAMA_CLOUD_API_KEY (or the account's older LLAMACLOUD_API_KEY).
import newConfig from "../docs/llamacloud/dld-new-contract.extract.json" with { type: "json" };
import terminationConfig from "../docs/llamacloud/dld-termination.extract.json" with { type: "json" };
import { fail, logEvent, ok, requireApproved } from "./_lib/auth.mjs";
import { readBody } from "./_lib/security.mjs";
import { nowIso, run as dbRun } from "./_lib/store.mjs";

const BASE = "https://api.cloud.llamaindex.ai";
const MAX_PAGES = 8;
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
// The platform rejects a function body above roughly 4.5 MB before this handler
// runs, so a request that gets here has already passed that gate. The limit is
// enforced again for honesty: a client bug should return a JSON explanation, not
// a platform error page. The browser splits runs to stay under it.
const MAX_REQUEST_BYTES = 3_400_000;
const POLL_MS = 3000;
const POLL_ATTEMPTS = 50;

// v2 tiers are cost_effective and agentic. The schema files were written when
// the UI called the high quality mode "turbo", so map unknown values to the
// quality tier rather than silently downgrading extraction.
const TIER = (() => {
  const configured = (process.env.QE_LLAMA_TIER ?? "").toLowerCase();
  return configured === "cost_effective" ? "cost_effective" : "agentic";
})();

const key = () => process.env.LLAMA_CLOUD_API_KEY ?? process.env.LLAMACLOUD_API_KEY;

const configFor = (docType) => (docType === "termination" ? terminationConfig : newConfig);

async function api(path, { method = "GET", body, headers, raw } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${key()}`,
      // Without this the provider parses the body as text and rejects it with a
      // body validation error that names nothing useful.
      ...(body ? { "content-type": "application/json" } : {}),
      ...(headers ?? {}),
    },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await response.text();
  let parsed = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text.slice(0, 300) };
  }
  if (!response.ok) {
    const detail = parsed?.detail ?? parsed?.error ?? `LlamaCloud ${response.status}`;
    const message = typeof detail === "string" ? detail : JSON.stringify(detail);
    const error = new Error(String(message).slice(0, 500));
    error.status = response.status;
    throw error;
  }
  return parsed;
}

async function uploadPage(page, index) {
  const bytes = Buffer.from(String(page.dataB64 ?? ""), "base64");
  const form = new FormData();
  form.set("file", new Blob([bytes], { type: page.mime || "image/png" }), `page-${index + 1}.png`);
  form.set("purpose", "extract");
  const response = await fetch(`${BASE}/api/v1/beta/files`, {
    method: "POST",
    headers: { authorization: `Bearer ${key()}` },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.id) {
    const detail = data?.detail ?? data?.error ?? response.status;
    throw new Error(`upload failed: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`.slice(0, 400));
  }
  return { id: data.id, bytes: bytes.length };
}

async function runJob(fileId, docType) {
  const config = configFor(docType);
  const created = await api("/api/v2/extract", {
    method: "POST",
    body: {
      file_input: fileId,
      configuration: {
        data_schema: config.data_schema,
        tier: TIER,
        version: "latest",
        cite_sources: true,
        system_prompt: config?.llamacloud?.system_prompt,
      },
    },
  });
  const jobId = created.id;
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    const job = await api(`/api/v2/extract/${jobId}?expand=extract_metadata&expand=usage`);
    if (["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
      if (job.status === "FAILED") {
        const reason = job.error_message ?? job.error ?? job.failure_reason ?? "job failed";
        throw new Error(typeof reason === "string" ? reason : JSON.stringify(reason));
      }
      return { job, jobId };
    }
  }
  return { job: { status: "TIMEOUT" }, jobId };
}

/** Deletes the file and proves it. Never reports a clean delete it did not see. */
async function purge(fileId) {
  try {
    await api(`/api/v1/beta/files/${fileId}`, { method: "DELETE" });
  } catch (error) {
    return { fileId, deleted: false, verified: false, error: String(error.message).slice(0, 120) };
  }
  try {
    await api(`/api/v1/beta/files/${fileId}`);
    return { fileId, deleted: true, verified: false, error: "file still readable after delete" };
  } catch (error) {
    return { fileId, deleted: true, verified: error.status === 404, error: null };
  }
}

/** Flattens nested extraction objects into dot paths, keeping first non-null. */
function flatten(value, prefix = "", out = {}) {
  if (value === null || value === undefined) return out;
  if (Array.isArray(value)) {
    value.forEach((item, index) => flatten(item, `${prefix}[${index}]`, out));
    return out;
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  if (prefix) out[prefix] = value;
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  const user = await requireApproved(req, res);
  if (!user) return;

  if (!key()) return fail(res, 503, "LlamaCloud is not configured on this deployment.");

  let body;
  try {
    body = await readBody(req);
  } catch {
    return fail(res, 400, "Malformed request.");
  }

  const pages = Array.isArray(body.pages) ? body.pages : [];
  const docType = body.docType === "termination" ? "termination" : "new";
  if (!pages.length) return fail(res, 400, "No pages supplied.");
  if (pages.length > MAX_PAGES) return fail(res, 400, `At most ${MAX_PAGES} pages per request.`);

  const oversized = pages.find((p) => Buffer.from(String(p?.dataB64 ?? ""), "base64").length > MAX_PAGE_BYTES);
  if (oversized) return fail(res, 413, "A page exceeded the 4 MB limit.");

  // Measured on the base64 length, because that is what the platform weighs: a
  // 3.4 MB decoded payload is 4.5 MB on the wire and would be refused before this
  // handler ran. The browser packs requests to this same budget.
  const requestChars = pages.reduce((sum, p) => sum + String(p?.dataB64 ?? "").length, 0);
  if (requestChars > MAX_REQUEST_BYTES) {
    const mb = (n) => `${(n / 1_000_000).toFixed(1)} MB`;
    return fail(
      res,
      413,
      `This request carried ${mb(requestChars)} of page data. Send at most ${mb(MAX_REQUEST_BYTES)} per request. The browser splits a run into requests that fit.`,
    );
  }

  const startedAt = Date.now();
  const perPage = [];
  const purges = [];
  const merged = {};
  let totalBytes = 0;

  for (const [index, page] of pages.entries()) {
    let fileId = null;
    try {
      const upload = await uploadPage(page, index);
      fileId = upload.id;
      totalBytes += upload.bytes;
      const { job } = await runJob(fileId, docType);
      const fields = flatten(job.extract_result ?? {});
      for (const [path, value] of Object.entries(fields)) {
        if (merged[path] === undefined || merged[path] === null) {
          merged[path] = { value, page: index + 1 };
        }
      }
      perPage.push({
        page: index + 1,
        status: job.status,
        credits: job.usage?.credits ?? null,
        fieldsFound: Object.keys(fields).length,
      });
    } catch (error) {
      perPage.push({ page: index + 1, status: "error", error: String(error.message).slice(0, 160) });
    } finally {
      if (fileId) purges.push(await purge(fileId));
    }
  }

  const deletionVerified = purges.length > 0 && purges.every((p) => p.verified);
  const failedPages = perPage.filter((p) => p.status !== "COMPLETED").length;

  // Telemetry is best effort and carries no document content.
  try {
    await dbRun(
      `INSERT INTO runs (id, user_id, created_at, provider, model, source, pages, bytes,
                         duration_ms, status, error_code, input_tokens, output_tokens, exported)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      [
        crypto.randomUUID().replace(/-/g, ""),
        user.id,
        nowIso(),
        "cloud:llamacloud",
        `extract-v2/${TIER}`,
        "server",
        pages.length,
        totalBytes || null,
        Date.now() - startedAt,
        failedPages === pages.length ? "error" : "ok",
        failedPages ? "LLAMA_PAGE_FAILED" : null,
        null,
        null,
      ],
    );
  } catch {
    // ignore
  }

  if (!deletionVerified) {
    await logEvent(user.id, "error", "LLAMA_PURGE_UNVERIFIED", "a uploaded file could not be confirmed deleted");
  }

  return ok(res, {
    docType,
    tier: TIER,
    fields: merged,
    perPage,
    deletion: { verified: deletionVerified, files: purges },
    durationMs: Date.now() - startedAt,
  });
}
