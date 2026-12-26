"""Structured intake: CSV or XLSX lease rows -> ContractRecord list."""

from __future__ import annotations

import csv
from pathlib import Path

from .extract import DocumentExtractor
from .model import ContractRecord

FIELDS = [f for f in ContractRecord.__dataclass_fields__ if f not in ("sn", "docs")]


def _norm_header(h: str) -> str:
    return h.strip().lower().replace(" ", "_").replace("-", "_")


COL_ALIASES = {
    "tenant_name": "tenant_name_en",
    "name_en": "tenant_name_en",
    "eid": "emirates_id",
    "emiratesid": "emirates_id",
    "passport": "passport_no",
    "rent": "rent_amount",
    "annual_rent": "rent_amount",
    "start": "start_date",
    "end": "end_date",
    "contract_number": "contract_ref",
    "usage": "property_usage",
}


def read_csv(path: Path | str, extractor: DocumentExtractor | None = None) -> list[ContractRecord]:
    out: list[ContractRecord] = []
    with open(path, newline="", encoding="utf-8-sig") as f:
        lines = [ln for ln in f if not ln.lstrip().startswith("#")]
        reader = csv.DictReader(lines)
        for i, row in enumerate(reader, start=1):
            kwargs: dict[str, str] = {}
            for k, v in row.items():
                if k is None:
                    continue
                key = _norm_header(k)
                key = COL_ALIASES.get(key, key)
                if key in FIELDS:
                    kwargs[key] = (v or "").strip()
            rec = ContractRecord()
            rec.sn = i
            for key, value in kwargs.items():
                setattr(rec, key, value)
            if extractor is not None:
                rec.docs = extractor.extract(rec.contract_ref)
            out.append(rec)
    return out


def read_xlsx(path: Path | str, extractor: DocumentExtractor | None = None) -> list[ContractRecord]:
    from openpyxl import load_workbook

    wb = load_workbook(path, read_only=True, data_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(rows)]
    tmp = Path(path).with_suffix(".intake.csv")
    import tempfile

    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False,
                                     encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        for r in rows:
            w.writerow(["" if v is None else (v.strftime("%Y-%m-%d") if hasattr(v, "strftime") else v)
                        for v in r])
        tmp = Path(f.name)
    try:
        return read_csv(tmp, extractor)
    finally:
        tmp.unlink(missing_ok=True)
