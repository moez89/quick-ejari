/**
 * LlamaCloud extraction client.
 *
 * The server route returns DLD-shaped fields with per field evidence (value,
 * page, confidence). This module translates those into the same flat shape the
 * Gemini route uses, so the existing apply-and-provenance pipeline works without
 * a second copy of the mapping logic.
 *
 * The response also carries the deletion report. If a file could not be
 * confirmed deleted, the UI must say so rather than claim a clean run.
 */
import type { CloudExtraction, CloudPageInput } from './cloud';
import { planBatches } from './batch';

/** LlamaCloud schema path -> the flat key the apply map understands. */
const PATHS: Record<string, string> = {
  'tenant.tenant_name_en': 'tenant_name_en',
  'tenant.nationality': 'nationality',
  'tenant.tenant_number': 'tenant_number',
  'identity.emirates_id': 'emirates_id',
  'identity.eid_expiry_date': 'eid_expiry_date',
  'identity.passport_no': 'passport_no',
  'lease.start_date': 'start_date',
  'lease.end_date': 'end_date',
  'lease.rent_amount': 'annual_rent',
  'lease.count_of_payments': 'payment_count',
  'property.dewa_premise_number': 'dewa_premise_number',
  'property.community': 'community',
  'property.property_type': 'property_type',
  'property.property_sub_type': 'property_sub_type',
  'property.floor': 'floor',
  'property.owner_number': 'owner_number',
  'property.property_reference_number': 'property_reference_number',
  'property.property_rent_approval_number': 'rent_approval_number',
  'licence.trade_licence_no': 'trade_licence_no',
};

/** Termination paths, used when the operator exports against an active lease. */
export const TERMINATION_PATHS: Record<string, string> = {
  'contract.contract_number': 'contract_number',
  'contract.pms_reference_number': 'pms_reference_number',
  'contract.termination_reason': 'termination_reason',
  'contract.reason_description': 'reason_description',
  'contract.termination_date': 'termination_date',
};

export interface LlamaDeletion {
  verified: boolean;
  files: { fileId: string; deleted: boolean; verified: boolean; error: string | null }[];
}

export interface LlamaResult {
  extraction: CloudExtraction;
  deletion: LlamaDeletion;
  tier: string;
  perPage: { page: number; status: string; credits: number | null; fieldsFound?: number; error?: string }[];
  unmapped: string[];
  /** How many requests the run was split into, and anything the operator must know. */
  batches: number;
  warnings: string[];
}

type FieldRecord = { value: unknown; page: number | null };

/**
 * Regroups the field records the route returns.
 *
 * The route emits `{ "<path>.value": { value, page } }`; a flatter shape with
 * separate `.page` keys is also accepted so either side can change without
 * silently mapping an object into a text field.
 */
export function groupFields(flat: Record<string, unknown>): Record<string, FieldRecord> {
  const out: Record<string, FieldRecord> = {};
  for (const [key, raw] of Object.entries(flat)) {
    if (!key.endsWith('.value')) continue;
    const prefix = key.slice(0, -'.value'.length);
    if (raw && typeof raw === 'object' && 'value' in (raw as Record<string, unknown>)) {
      const record = raw as { value: unknown; page?: unknown };
      out[prefix] = {
        value: record.value,
        page: typeof record.page === 'number' ? record.page : null,
      };
      continue;
    }
    const page = flat[`${prefix}.page`];
    out[prefix] = {
      value: raw,
      page: typeof page === 'number' ? page : Number.isFinite(Number(page)) ? Number(page) : null,
    };
  }
  return out;
}

export function mapExtraction(
  flat: Record<string, unknown>,
  docType: 'new' | 'termination',
): { extraction: CloudExtraction; unmapped: string[] } {
  const grouped = groupFields(flat);
  const table = docType === 'termination' ? TERMINATION_PATHS : PATHS;
  const extraction: CloudExtraction = { document_type: docType, evidence: [], notes: '' };
  const unmapped: string[] = [];

  for (const [path, record] of Object.entries(grouped)) {
    const key = table[path];
    if (!key) {
      unmapped.push(path);
      continue;
    }
    if (record.value === null || record.value === undefined || record.value === '') continue;
    (extraction as Record<string, unknown>)[key] = record.value;
    extraction.evidence.push({ field: key, source_text: path, page: record.page ?? undefined });
  }
  return { extraction, unmapped };
}

type BatchResponse = {
  fields?: Record<string, unknown>;
  perPage?: LlamaResult['perPage'];
  deletion?: LlamaDeletion;
  tier?: string;
  durationMs?: number;
};

async function postBatch(
  pages: CloudPageInput[],
  docType: 'new' | 'termination',
): Promise<BatchResponse> {
  const res = await fetch('/api/extract-llamacloud', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pages, docType }),
  });
  const text = await res.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    // A platform level rejection (413 and friends) is HTML or plain text, not our
    // JSON, so name the status instead of leaking markup to the operator.
    throw new Error(`LlamaCloud request failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const body = payload as BatchResponse & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `LlamaCloud extraction failed (${res.status})`);
  return body;
}

/** Rewrites batch-local page numbers into positions across the whole run. */
function renumber(fields: Record<string, unknown>, offset: number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(fields)) {
    if (raw && typeof raw === 'object' && 'page' in (raw as Record<string, unknown>)) {
      const record = raw as { value?: unknown; page?: unknown };
      out[key] = {
        ...record,
        page: typeof record.page === 'number' ? record.page + offset : record.page,
      };
      continue;
    }
    out[key] = raw;
  }
  return out;
}

/**
 * Extracts a run in several requests.
 *
 * A single request cannot carry a realistic photo packet: the platform rejects
 * bodies above roughly 4.5 MB before our handler runs. So the pages are packed into
 * requests that fit, at most two in flight, and the responses are merged back into
 * one extraction with page numbers that refer to the whole run.
 *
 * A failed batch does not discard the rest. Partial results are returned with the
 * failure named in `warnings`, because an operator can act on six good pages and a
 * message, but cannot act on a blank screen.
 */
export async function extractWithLlamaCloud(
  pages: CloudPageInput[],
  docType: 'new' | 'termination' = 'new',
  onProgress?: (done: number, total: number) => void,
): Promise<LlamaResult> {
  const { batches, oversize } = planBatches(pages);
  const results: (BatchResponse | Error)[] = new Array(batches.length);
  let cursor = 0;
  let done = 0;

  const run = async () => {
    for (;;) {
      const index = cursor++;
      if (index >= batches.length) return;
      try {
        results[index] = await postBatch(
          batches[index].map((pageIndex) => pages[pageIndex]),
          docType,
        );
      } catch (error) {
        results[index] = error instanceof Error ? error : new Error(String(error));
      }
      done += 1;
      onProgress?.(done, batches.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(2, batches.length) }, run));

  const warnings: string[] = [];
  const merged: Record<string, unknown> = {};
  const perPage: LlamaResult['perPage'] = [];
  const files: LlamaDeletion['files'] = [];
  let durationMs = 0;
  let tier = 'agentic';
  let succeeded = 0;

  results.forEach((result, index) => {
    const batch = batches[index];
    if (result instanceof Error) {
      for (const pageIndex of batch) {
        perPage.push({ page: pageIndex + 1, status: 'error', credits: null, error: result.message });
      }
      warnings.push(
        `Pages ${batch[0] + 1} to ${batch[batch.length - 1] + 1} could not be read: ${result.message}`,
      );
      return;
    }
    succeeded += 1;
    tier = result.tier ?? tier;
    durationMs += result.durationMs ?? 0;
    const offset = batch[0];
    for (const [path, record] of Object.entries(renumber(result.fields ?? {}, offset))) {
      if (merged[path] === undefined) merged[path] = record;
    }
    for (const page of result.perPage ?? []) {
      perPage.push({ ...page, page: page.page + offset });
    }
    for (const file of result.deletion?.files ?? []) files.push(file);
  });

  if (succeeded === 0) {
    const first = results.find((r): r is Error => r instanceof Error);
    throw new Error(first?.message ?? 'LlamaCloud could not read any page.');
  }

  if (oversize.length) {
    warnings.push(
      `Page${oversize.length === 1 ? '' : 's'} ${oversize.map((i) => i + 1).join(', ')} ` +
        'could not be reduced under the upload limit and may have been refused.',
    );
  }

  const failedBatches = results.filter((r) => r instanceof Error).length;
  const deletionVerified =
    failedBatches === 0 && files.length > 0 && files.every((file) => file.verified);
  if (failedBatches > 0) {
    warnings.push(
      'Deletion could not be confirmed for the requests that failed, so treat those pages as unverified uploads.',
    );
  }

  perPage.sort((a, b) => a.page - b.page);
  const { extraction, unmapped } = mapExtraction(merged, docType);

  extraction.notes =
    `LlamaCloud ${tier} · ${perPage.length} page(s) in ${batches.length} request(s) · ` +
    `${deletionVerified ? 'files deleted and confirmed gone' : 'deletion NOT confirmed'}`;
  extraction._meta = { model: `llamacloud/${tier}`, ms: durationMs };

  return {
    extraction,
    deletion: { verified: deletionVerified, files },
    tier,
    perPage,
    unmapped,
    batches: batches.length,
    warnings,
  };
}
