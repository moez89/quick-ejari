import { OcrLine } from "./paddle";

export type DocType =
  | "PASSPORT" | "EMIRATES_ID" | "VISA" | "TENANCY_CONTRACT"
  | "TITLE_DEED" | "BANK_STATEMENT" | "UNKNOWN";

export interface ExtractedField {
  key: string;
  label: string;
  value: string;
  confidence: number;
  needsReview: boolean;
  page: number;
  box: { x: number; y: number; w: number; h: number };
}

export interface ExtractedDoc {
  docType: DocType;
  typeConfidence: number;
  fields: ExtractedField[];
  lineCount: number;
  meanScore: number;
  page: number;
  warnings: string[];
}

const KEYWORDS: Array<{ type: DocType; words: RegExp }> = [
  { type: "PASSPORT", words: /passport|P<[A-Z]{3}/i },
  { type: "EMIRATES_ID", words: /emirates\s*id|identity\s*card|الهوية|بطاقة الهوية/i },
  { type: "VISA", words: /residence\s*visa|entry\s*permit|تأشيرة/i },
  { type: "TENANCY_CONTRACT", words: /tenancy|ejari|lessor|lessee|landlord|إيجار/i },
  { type: "TITLE_DEED", words: /title\s*deed|سند الملكية/i },
  { type: "BANK_STATEMENT", words: /bank\s*statement|iban|account\s*statement/i },
];

const EID = /\b(784)[-\s]?(\d{4})[-\s]?(\d{7})[-\s]?(\d)\b/;
const MRZ_LINE = /[A-Z0-9<]{30,44}/;
const PASSPORT_NO = /\b[A-Z]{1,2}\d{6,8}\b/;
const IBAN = /\bAE\d{2}[0-9]{3}[0-9]{16}\b/;
const DATE = /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/;

function normalizeDate(raw: string): string | null {
  const dm = raw.match(DATE);
  if (!dm) return null;
  if (dm[4]) return `${dm[4]}-${dm[5]}-${dm[6]}`;
  const [, d, m, y] = dm;
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

function classify(lines: OcrLine[]): { type: DocType; confidence: number } {
  const text = lines.map((l) => l.text).join(" ");
  let best: DocType = "UNKNOWN";
  let hits = 0;
  for (const k of KEYWORDS) {
    const m = text.match(k.words);
    if (m) {
      const count = (text.match(new RegExp(k.words.source, "gi")) || []).length;
      if (count > hits) { hits = count; best = k.type; }
    }
  }
  if (best === "UNKNOWN") {
    const mrz = lines.filter((l) => MRZ_LINE.test(l.text) && l.text.includes("<"));
    if (mrz.length >= 1) return { type: "PASSPORT", confidence: 0.55 };
    return { type: "UNKNOWN", confidence: 0 };
  }
  return { type: best, confidence: Math.min(0.95, 0.5 + hits * 0.1) };
}

/** Pattern-only extraction. Absent pattern = absent field, never a guess. */
export function extractFields(lines: OcrLine[], page: number, docType: DocType): ExtractedField[] {
  const fields: ExtractedField[] = [];
  const used = new Set<string>();

  const push = (key: string, label: string, value: string, line: OcrLine | null, review = true) => {
    if (!value || used.has(key)) return;
    used.add(key);
    fields.push({
      key, label, value,
      confidence: line ? Number(line.score.toFixed(2)) : 0,
      needsReview: review,
      page,
      box: line ? { x: line.x, y: line.y, w: line.w, h: line.h } : { x: 0, y: 0, w: 0, h: 0 },
    });
  };

  for (const line of lines) {
    const eid = line.text.match(EID);
    if (eid && !used.has("emirates_id")) {
      push("emirates_id", "Emirates ID", `${eid[1]}-${eid[2]}-${eid[3]}-${eid[4]}`, line, false);
    }
    const iban = line.text.match(IBAN);
    if (iban) push("iban", "IBAN", iban[0], line, false);
  }

  if (docType === "PASSPORT") {
    const mrz = lines
      .map((l) => ({ line: l, text: l.text.replace(/\s+/g, "") }))
      .filter((x) => x.text.length >= 40 && x.text.length <= 44 && x.text.includes("<"));
    if (mrz.length >= 2) {
      const [l1, l2] = mrz;
      push("surname", "Surname (MRZ)", l1.text.slice(5, 44).split("<<")[0].replace(/</g, " ").trim(), l1.line, true);
      push("given_names", "Given names (MRZ)", l1.text.slice(5, 44).split("<<")[1]?.replace(/</g, " ").trim() ?? "", l1.line, true);
      push("passport_no", "Passport number (MRZ)", l2.text.slice(0, 9).replace(/</g, "").trim(), l2.line, false);
      push("mrz_line2", "MRZ line 2", l2.text, l2.line, false);
    } else {
      const pn = lines.find((l) => PASSPORT_NO.test(l.text));
      if (pn) push("passport_no", "Passport number", (pn.text.match(PASSPORT_NO) || [""])[0], pn, true);
    }
  }

  if (docType === "TENANCY_CONTRACT") {
    for (const line of lines) {
      const lower = line.text.toLowerCase();
      const date = line.text.match(DATE);
      if (!date) continue;
      const iso = normalizeDate(line.text);
      if (!iso) continue;
      if (/start|commenc|begin/.test(lower)) push("start_date", "Lease start", iso, line, true);
      if (/end|expir/.test(lower)) push("end_date", "Lease end", iso, line, true);
    }
    const rent = lines.find((l) => /rent/i.test(l.text) && /\d{3,}/.test(l.text));
    if (rent) push("rent_amount", "Rent (line)", rent.text.replace(/[^\d.,]/g, "").trim(), rent, true);
  }

  for (const line of lines) {
    if (!/\d/.test(line.text)) continue;
    const iso = normalizeDate(line.text);
    if (iso && !fields.some((f) => f.key === "expiry_date") && /expir|valid\s*until|until/i.test(line.text)) {
      push("expiry_date", "Expiry (label)", iso, line, true);
    }
  }

  return fields;
}

export function extractDoc(lines: OcrLine[], page: number): ExtractedDoc {
  const cls = classify(lines);
  const fields = extractFields(lines, page, cls.type);
  const mean = lines.length ? lines.reduce((a, l) => a + l.score, 0) / lines.length : 0;
  const warnings: string[] = [];
  if (mean < 0.6) warnings.push("Low OCR confidence on this page (mean below 0.60); verify every field manually.");
  const mrz = fields.find((f) => f.key === "mrz_line2");
  if (mrz && mrz.value.length !== 44) warnings.push(`MRZ line 2 is ${mrz.value.length} chars, TD3 requires 44.`);
  if (cls.type === "UNKNOWN") warnings.push("Document type not recognised; no type-specific fields extracted.");
  return {
    docType: cls.type,
    typeConfidence: Number(cls.confidence.toFixed(2)),
    fields,
    lineCount: lines.length,
    meanScore: Number(mean.toFixed(2)),
    page,
    warnings,
  };
}
