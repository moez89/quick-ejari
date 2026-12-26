import type { EjariContractDraft, ValidationIssue } from "../types/ejari";
import lookups from "../data/dldLookups.json";

type LookupKey = "communities" | "nationalities" | "propertyTypes" | "propertySubTypes" | "floors" | "usage";

const norm = (s: string): string =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[n];
}

interface Match {
  exact: boolean;
  suggestion?: string;
  distance: number;
}

function findMatch(value: string, list: string[]): Match {
  const v = norm(value);
  const normalized = list.map((raw) => ({ raw, key: norm(raw) }));
  const exact = normalized.find((x) => x.key === v);
  if (exact) return { exact: true, suggestion: exact.raw, distance: 0 };
  let best: { raw: string; d: number } | undefined;
  for (const x of normalized) {
    const d = editDistance(v, x.key);
    if (!best || d < best.d) best = { raw: x.raw, d };
  }
  return { exact: false, suggestion: best?.raw, distance: best?.d ?? Infinity };
}

interface FieldCheck {
  code: string;
  field: string;
  label: string;
  value: string | undefined;
  list: LookupKey;
}

/**
 * Validates free-text values against the value lists shipped inside the official
 * DLD bulk template (DATA + LookupValues sheets). Deterministic: exact match,
 * otherwise nearest value by edit distance. Nothing is auto-corrected.
 */
export function validateLookups(contract: EjariContractDraft): ValidationIssue[] {
  const checks: FieldCheck[] = [
    { code: "LOOKUP-01", field: "community", label: "Community", value: contract.community, list: "communities" },
    { code: "LOOKUP-02", field: "tenantCountry", label: "Nationality", value: contract.tenantCountry, list: "nationalities" },
    { code: "LOOKUP-03", field: "propertyType", label: "Property type", value: contract.propertyType, list: "propertyTypes" },
    { code: "LOOKUP-04", field: "propertySubType", label: "Property sub type", value: contract.propertySubType, list: "propertySubTypes" },
    { code: "LOOKUP-05", field: "floorLevel", label: "Floor", value: contract.floorLevel, list: "floors" },
    { code: "LOOKUP-06", field: "usageType", label: "Property usage", value: contract.usageType, list: "usage" },
  ];

  const issues: ValidationIssue[] = [];
  for (const c of checks) {
    const raw = (c.value ?? "").trim();
    if (!raw) {
      issues.push({
        code: c.code,
        field: c.field,
        severity: "INFO",
        message: `${c.label} is blank, so it cannot be checked against the DLD list.`,
        recommendation: "Fill it from the DLD template value list before export.",
      });
      continue;
    }
    const list = lookups[c.list] as string[];
    const m = findMatch(raw, list);
    if (m.exact) continue;
    const near = m.distance <= 2;
    issues.push({
      code: c.code,
      field: c.field,
      severity: near ? "WARNING" : "ERROR",
      message: near
        ? `${c.label} "${raw}" is not a listed DLD value. Closest match: "${m.suggestion}".`
        : `${c.label} "${raw}" is not in the DLD value list and has no close match.`,
      recommendation: m.suggestion ? `Use "${m.suggestion}" if that is the intended value.` : undefined,
    });
  }
  return issues;
}

export function lookupOptions(): Record<LookupKey | "dewa", string[]> {
  return {
    communities: lookups.communities as string[],
    nationalities: lookups.nationalities as string[],
    propertyTypes: lookups.propertyTypes as string[],
    propertySubTypes: lookups.propertySubTypes as string[],
    floors: lookups.floors as string[],
    usage: lookups.usage as string[],
    dewa: lookups.dewa as string[],
  };
}

export const LOOKUP_COUNTS = {
  communities: (lookups.communities as string[]).length,
  nationalities: (lookups.nationalities as string[]).length,
  propertyTypes: (lookups.propertyTypes as string[]).length,
  propertySubTypes: (lookups.propertySubTypes as string[]).length,
  floors: (lookups.floors as string[]).length,
  countries: (lookups.countries as Array<{ name: string }>).length,
  issuers: (lookups.issuers as Array<{ name: string }>).length,
};
