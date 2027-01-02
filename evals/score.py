#!/usr/bin/env python3
"""Score extraction results against the packet truth files.

Usage:
    python evals/score.py [--provider browser] [--results-dir evals/results] [--detail]

Every result file in evals/results/ is one provider run (browser OCR, LlamaCloud,
anything that writes the result@1 shape). Scoring is exact-after-normalisation:
see the per-field normalisers below and the matching rules in evals/README.md.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EVALS = ROOT / "evals"
DEFAULT_RESULTS = EVALS / "results"

DATE_FIELDS = {
    "date_of_birth", "eid_expiry_date", "passport_expiry_date", "start_date", "end_date",
    "grace_start_date", "grace_end_date", "move_in_date", "move_out_date",
}
NUMERIC_FIELDS = {"count_of_payments", "rent_amount"}
DIGIT_FIELDS = {"emirates_id", "mobile_no"}
FLOAT_FIELDS = {"floor"}

MONTHS = {
    "jan": "01", "january": "01", "feb": "02", "february": "02", "mar": "03", "march": "03",
    "apr": "04", "april": "04", "may": "05", "jun": "06", "june": "06", "jul": "07",
    "july": "07", "aug": "08", "august": "08", "sep": "09", "sept": "09", "september": "09",
    "oct": "10", "october": "10", "nov": "11", "november": "11", "dec": "12", "december": "12",
}

ARABIC_INDIC = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
TASHKEEL = re.compile(r"[\u064B-\u0652\u0640]")


def strip_accents_ar(s: str) -> str:
    s = TASHKEEL.sub("", s)
    return s.translate(str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي"}))


def norm_text(value: object) -> str:
    s = unicodedata.normalize("NFC", str(value)).strip()
    s = re.sub(r"\s+", " ", s).casefold()
    return strip_accents_ar(s)


def digits_only(value: object) -> str:
    s = str(value).translate(ARABIC_INDIC)
    return "".join(ch for ch in s if ch.isdigit())


def parse_iso_date(value: object) -> str | None:
    s = str(value).strip()
    m = re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", s)
    if m:
        y, mo, d = m.groups()
        return _iso(y, mo, d)
    m = re.fullmatch(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", s)
    if m:
        d, mo, y = m.groups()
        return _iso(y, mo, d)
    m = re.fullmatch(r"(\d{1,2})[-/. ]([A-Za-z]{3,9})[-/. ](\d{4})", s)
    if m:
        d, name, y = m.groups()
        mo = MONTHS.get(name.casefold())
        if mo:
            return _iso(y, mo, d)
    return None


def _iso(y: str, mo: str, d: str) -> str | None:
    try:
        yi, mi, di = int(y), int(mo), int(d)
    except ValueError:
        return None
    if not (1 <= mi <= 12 and 1 <= di <= 31):
        return None
    return f"{yi:04d}-{mi:02d}-{di:02d}"


def parse_number(value: object) -> float | None:
    s = str(value)
    s = re.sub(r"(?i)aed|dhs?", "", s).strip()
    s = s.replace(",", "").replace(" ", "")
    try:
        return float(s)
    except ValueError:
        return None


def normalize(field: str, value: object) -> object | None:
    """The comparable form of a value for one field. None means unparseable/blank."""
    if value is None:
        return None
    if isinstance(value, str) and value.strip() == "":
        return None
    if field in DATE_FIELDS:
        return parse_iso_date(value)
    if field in NUMERIC_FIELDS:
        return parse_number(value)
    if field in DIGIT_FIELDS:
        d = digits_only(value)
        return d or None
    if field in FLOAT_FIELDS:
        n = parse_number(value)
        return n if n is not None else norm_text(value)
    return norm_text(value) or None


def compare(field: str, got: object, truth: object) -> bool:
    a, b = normalize(field, got), normalize(field, truth)
    if a is None or b is None:
        return False
    if isinstance(a, (int, float)) or isinstance(b, (int, float)):
        if isinstance(a, (int, float)) and isinstance(b, (int, float)):
            return abs(float(a) - float(b)) < 1e-6
        return False
    return a == b


# ---------------------------------------------------------------- manifests

def load_manifest() -> dict[str, dict]:
    """Packet id -> entry, from the committed synthetic list plus the local one."""
    packets: dict[str, dict] = {}
    for path in (EVALS / "packets.json", EVALS / "local" / "packets.json"):
        if not path.exists():
            continue
        doc = json.loads(path.read_text(encoding="utf-8"))
        for entry in doc.get("packets", []):
            entry.setdefault("files", [])
            packets[entry["id"]] = entry
    return packets


def truth_path(entry: dict) -> Path:
    p = Path(entry["truth"])
    return p if p.is_absolute() else ROOT / p


# ---------------------------------------------------------------- provider mapping

BROWSER_DIRECT = {
    "emirates_id": "emirates_id",
    "passport_no": "passport_no",
    "start_date": "start_date",
    "end_date": "end_date",
    "rent_amount": "rent_amount",
}
BROWSER_EXPIRY = {"EMIRATES_ID": "eid_expiry_date", "PASSPORT": "passport_expiry_date"}


def browser_fields(packet_result: dict) -> tuple[dict[str, object], list[str], list[dict]]:
    """Map the browser runner's raw page output to canonical field keys.

    Returns (field -> value, diagnostic keys seen but not scored, conflicting picks).
    """
    out: dict[str, object] = {}
    diagnostics: list[str] = []
    conflicts: list[dict] = []
    for page in packet_result.get("pages", []):
        doc_type = page.get("docType")
        for f in page.get("fields", []):
            key = f.get("key", "")
            target = BROWSER_DIRECT.get(key)
            if target is None and key == "expiry_date":
                target = BROWSER_EXPIRY.get(doc_type)
            if target is None:
                if key not in diagnostics:
                    diagnostics.append(key)
                continue
            value = f.get("value")
            if target in out and not compare(target, out[target], value):
                conflicts.append({"field": target, "kept": out[target], "dropped": value,
                                  "file": page.get("file"), "page": page.get("page")})
                continue
            out.setdefault(target, value)
    return out, diagnostics, conflicts


def llamacloud_fields(packet_result: dict) -> tuple[dict[str, object], list[str], list[dict]]:
    fields = packet_result.get("fields") or {}
    return dict(fields), [], []


PROVIDER_FIELDS = {"browser": browser_fields, "llamacloud": llamacloud_fields}

# What the browser classifier should say for the synthetic packet file names.
EXPECTED_DOC_TYPE = {
    "contract.pdf": "TENANCY_CONTRACT",
    "passport.pdf": "PASSPORT",
    "eid.pdf": "EMIRATES_ID",
    "visa.pdf": "VISA",
    "bank_statement.pdf": "BANK_STATEMENT",
    "trade_licence.pdf": "UNKNOWN",
}


# ---------------------------------------------------------------- attribution

def value_in_ocr(field: str, truth: object, ocr_text: str) -> bool:
    """Does the truth value appear anywhere in the OCR text of the packet?

    Yes means the pages were read well enough and the extractor failed to use
    the text (extraction miss). No points at OCR or the document itself.
    """
    if not ocr_text:
        return False
    flat = re.sub(r"\s+", " ", ocr_text).casefold()
    if field in DATE_FIELDS:
        iso = normalize(field, truth)
        if not isinstance(iso, str):
            return False
        y, m, d = iso.split("-")
        candidates = [f"{y}-{m}-{d}", f"{d}-{m}-{y}", f"{d}/{m}/{y}", f"{d}.{m}.{y}"]
        month_name = next((k for k, v in MONTHS.items() if v == m and len(k) == 3), m)
        candidates += [f"{d}-{month_name}-{y}", f"{d} {month_name} {y}"]
        return any(c in flat for c in candidates)
    if field in NUMERIC_FIELDS:
        n = normalize(field, truth)
        if not isinstance(n, (int, float)):
            return False
        plain = str(int(n)) if float(n).is_integer() else str(n)
        return plain in digits_only(ocr_text) or plain in flat.replace(",", "")
    if field in DIGIT_FIELDS:
        d = normalize(field, truth)
        return isinstance(d, str) and d in digits_only(ocr_text)
    t = norm_text(truth)
    return bool(t) and t in norm_text(ocr_text)


# ---------------------------------------------------------------- scoring

def score_result(result: dict, manifest: dict[str, dict]) -> dict:
    provider = result.get("provider", "unknown")
    mapper = PROVIDER_FIELDS.get(provider)
    if mapper is None:
        raise SystemExit(f"no field mapper for provider {provider!r}")

    field_stats: dict[str, dict] = {}
    fp_rows: list[dict] = []
    detail_rows: list[dict] = []
    page_type_rows: list[dict] = []
    total_present = total_hits = 0
    total_null = total_blank = 0
    ocr_read = 0
    packets_scored = 0

    for packet in result.get("packets", []):
        entry = manifest.get(packet["id"])
        if entry is None:
            print(f"warning: result packet {packet['id']} has no manifest entry; skipped",
                  file=sys.stderr)
            continue
        truth_doc = json.loads(truth_path(entry).read_text(encoding="utf-8"))
        truth_fields = truth_doc["fields"]
        got, diagnostics, conflicts = mapper(packet)
        ocr_text = " ".join(
            line for page in packet.get("pages", []) for line in page.get("lines", [])
        )
        packets_scored += 1

        expectations = entry.get("expect_doc_types")
        if expectations is None:
            expectations = [
                {"file": name, "doc_type": EXPECTED_DOC_TYPE[name]}
                for name in entry.get("files", [])
                if name in EXPECTED_DOC_TYPE
            ]
        for expect in expectations:
            page = next((p for p in packet.get("pages", []) if p.get("file") == expect["file"]),
                        None)
            if page is not None:
                page_type_rows.append({
                    "packet": packet["id"], "file": expect["file"],
                    "expected": expect["doc_type"], "got": page.get("docType"),
                })

        for field, spec in truth_fields.items():
            expected = spec.get("value")
            stats = field_stats.setdefault(field, {
                "present": 0, "hit": 0, "near": 0, "wrong": 0, "wrong_source": 0,
                "missing": 0, "null": 0, "blank": 0, "false_positive": 0,
                "extract_miss": 0, "ocr_miss": 0,
            })
            value = got.get(field)
            has_value = value is not None and str(value).strip() != ""

            if expected is None:
                total_null += 1
                stats["null"] += 1
                if has_value:
                    stats["false_positive"] += 1
                    fp_rows.append({"packet": packet["id"], "field": field, "value": value})
                else:
                    stats["blank"] += 1
                    total_blank += 1
                continue

            total_present += 1
            stats["present"] += 1
            in_ocr = value_in_ocr(field, expected, ocr_text)
            if in_ocr:
                ocr_read += 1
            verdict: str
            if not has_value:
                verdict = "missing"
                stats["missing"] += 1
                stats["extract_miss" if in_ocr else "ocr_miss"] += 1
                detail_rows.append({"packet": packet["id"], "field": field, "verdict": verdict,
                                    "expected": expected, "got": None, "in_ocr": in_ocr})
            elif compare(field, value, expected):
                verdict = "hit"
                stats["hit"] += 1
                total_hits += 1
            elif any(compare(field, value, alt) for alt in spec.get("also_printed", []) or []):
                verdict = "near"
                stats["near"] += 1
                detail_rows.append({"packet": packet["id"], "field": field, "verdict": verdict,
                                    "expected": expected, "got": value})
            elif "conflict" in spec and compare(field, value, spec["conflict"]):
                verdict = "wrong_source"
                stats["wrong_source"] += 1
                detail_rows.append({"packet": packet["id"], "field": field, "verdict": verdict,
                                    "expected": expected, "got": value})
            else:
                verdict = "wrong"
                stats["wrong"] += 1
                detail_rows.append({"packet": packet["id"], "field": field, "verdict": verdict,
                                    "expected": expected, "got": value})

        packet.setdefault("_diagnostics", diagnostics)
        packet.setdefault("_conflicts", conflicts)

    return {
        "provider": provider,
        "model": result.get("model", ""),
        "packets": packets_scored,
        "present": total_present,
        "hits": total_hits,
        "null": total_null,
        "blank": total_blank,
        "ocr_read": ocr_read,
        "field_stats": field_stats,
        "false_positives": fp_rows,
        "details": detail_rows,
        "page_types": page_type_rows,
    }


def render(summary: dict, detail: bool) -> str:
    lines: list[str] = []
    present, hits = summary["present"], summary["hits"]
    null, blank = summary["null"], summary["blank"]
    acc = 100.0 * hits / present if present else 0.0
    spec = 100.0 * blank / null if null else 0.0
    lines.append(f"provider={summary['provider']} model={summary['model']} "
                 f"packets={summary['packets']}")
    lines.append(f"printed-truth fields: {present}   exact hits: {hits} ({acc:.1f}%)   "
                 f"expected-blank fields: {null}   kept blank: {blank} ({spec:.1f}%)")
    read = summary.get("ocr_read", 0)
    read_pct = 100.0 * read / present if present else 0.0
    lines.append(f"OCR text contains {read}/{present} printed truth values ({read_pct:.1f}%): "
                 "the rest are recognition misses before extraction is involved")
    lines.append("")

    rows = sorted(summary["field_stats"].items(),
                  key=lambda kv: (kv[1]["hit"] - kv[1]["present"], kv[0]))
    lines.append("FIELD TABLE (printed-truth fields; worst accuracy first)")
    header = (f"{'field':<30} {'n':>3} {'hit':>4} {'near':>4} {'wsrc':>4} {'wrong':>5} "
              f"{'miss':>4} {'acc':>6}   {'extract/ocr miss':>16}")
    lines.append(header)
    lines.append("-" * len(header))
    for field, s in rows:
        if s["present"] == 0:
            continue
        f_acc = 100.0 * s["hit"] / s["present"]
        lines.append(
            f"{field:<30} {s['present']:>3} {s['hit']:>4} {s['near']:>4} "
            f"{s['wrong_source']:>4} {s['wrong']:>5} {s['missing']:>4} {f_acc:>5.0f}%   "
            f"{s['extract_miss']:>7}/{s['ocr_miss']:<7}"
        )
    lines.append("")

    null_rows = sorted(((f, s) for f, s in summary["field_stats"].items() if s["null"]),
                       key=lambda kv: (-kv[1]["false_positive"], kv[0]))
    if null_rows:
        lines.append("EXPECTED-BLANK FIELDS (false positives break trust)")
        for field, s in null_rows:
            lines.append(f"  {field:<30} n={s['null']:<3} blank={s['blank']:<3} "
                         f"false_positive={s['false_positive']}")
        lines.append("")

    if summary["false_positives"]:
        lines.append("FALSE POSITIVES (truth is blank, extractor returned a value)")
        for row in summary["false_positives"]:
            lines.append(f"  {row['packet']}  {row['field']}: {row['value']!r}")
        lines.append("")

    if summary["page_types"]:
        ok = sum(1 for r in summary["page_types"] if r["expected"] == r["got"])
        lines.append(f"DOCUMENT TYPE CLASSIFICATION: {ok}/{len(summary['page_types'])}")
        wrong = {}
        for r in summary["page_types"]:
            if r["expected"] != r["got"]:
                key = (r["expected"], r["got"])
                wrong[key] = wrong.get(key, 0) + 1
        for (expected, got), count in sorted(wrong.items(), key=lambda kv: -kv[1]):
            lines.append(f"  expected {expected:<18} got {got:<18} x{count}")
        lines.append("")

    if detail:
        lines.append("DETAIL (non-hit rows)")
        for row in summary["details"]:
            lines.append(
                f"  {row['packet']:<24} {row['field']:<28} {row['verdict']:<12} "
                f"expected={row['expected']!r} got={row['got']!r}"
                + (f" in_ocr={row['in_ocr']}" if "in_ocr" in row else "")
            )

    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--results-dir", default=str(DEFAULT_RESULTS))
    ap.add_argument("--provider", default=None)
    ap.add_argument("--detail", action="store_true")
    ap.add_argument("--json", default=None, help="write the summary as JSON here")
    args = ap.parse_args()

    manifest = load_manifest()
    if not manifest:
        raise SystemExit("no packets in evals/packets.json or evals/local/packets.json")

    files = sorted(Path(args.results_dir).glob("*.json"))
    results = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    results = [r for r in results
               if isinstance(r, dict) and r.get("schema") == "quick-ejari-eval/result@1"]
    if args.provider:
        results = [r for r in results if r.get("provider") == args.provider]
    if not results:
        raise SystemExit("no result files match; run a runner first (see evals/README.md)")

    summaries = []
    for result in results:
        summary = score_result(result, manifest)
        print(render(summary, args.detail))
        print()
        summaries.append(summary)

    if args.json:
        out = [{k: v for k, v in s.items() if k != "details"} for s in summaries]
        Path(args.json).write_text(json.dumps(out, indent=2, ensure_ascii=False, default=str),
                                   encoding="utf-8")


if __name__ == "__main__":
    main()
