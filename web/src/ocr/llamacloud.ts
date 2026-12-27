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
  perPage: { page: number; status: string; credits: number | null; fieldsFound?: number }[];
  unmapped: string[];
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

export async function extractWithLlamaCloud(
  pages: CloudPageInput[],
  docType: 'new' | 'termination' = 'new',
): Promise<LlamaResult> {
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
    throw new Error(`LlamaCloud returned ${res.status}: ${text.slice(0, 200)}`);
  }
  const body = payload as {
    error?: string;
    fields?: Record<string, unknown>;
    perPage?: LlamaResult['perPage'];
    deletion?: LlamaDeletion;
    tier?: string;
    durationMs?: number;
  };
  if (!res.ok) throw new Error(body.error ?? `LlamaCloud extraction failed (${res.status})`);

  const { extraction, unmapped } = mapExtraction(body.fields ?? {}, docType);

  extraction.notes =
    `LlamaCloud ${body.tier ?? 'agentic'} · ${body.perPage?.length ?? 0} page(s) · ` +
    `${body.deletion?.verified ? 'files deleted and confirmed gone' : 'deletion NOT confirmed'}`;
  extraction._meta = { model: `llamacloud/${body.tier ?? 'agentic'}`, ms: body.durationMs ?? 0 };

  return {
    extraction,
    deletion: body.deletion ?? { verified: false, files: [] },
    tier: body.tier ?? 'agentic',
    perPage: body.perPage ?? [],
    unmapped,
  };
}
