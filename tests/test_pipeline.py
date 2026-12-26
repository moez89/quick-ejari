from datetime import date
from pathlib import Path

from openpyxl import load_workbook

from app.batch import run_batch
from app.extract import SyntheticExtractor
from app.intake import read_csv
from app.model import Outcome
from app.template_fill import COLUMNS, fill

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / "fixtures" / "synthetic_contracts.csv"
DOCS = ROOT / "fixtures" / "document_stubs.json"


def load():
    return read_csv(FIX, SyntheticExtractor(DOCS))


def test_intake_reads_all_rows():
    recs = load()
    assert len(recs) == 10
    assert recs[0].contract_ref == "SYN-2027-0001"


def test_template_columns_match_official():
    assert len(COLUMNS) == 34
    assert [c[0] for c in COLUMNS][:6] == [
        "SN", "Owner No.", "Property Rent Approval Number", "Property Reference Number",
        "Tenant Name (EN)", "Tenant Name (AR)"]
    assert [c[0] for c in COLUMNS][-1] == "Move-Out Contract Number"


def test_fill_writes_headers_dates_codes(tmp_path):
    recs = load()
    out = fill([recs[0]], tmp_path / "tpl.xlsx")
    ws = load_workbook(out).active
    assert ws.cell(row=6, column=1).value == "SN"
    assert (ws.cell(row=5, column=2).value or "").strip() == "رقم المالك"
    cell = ws.cell(row=7, column=23)  # Start Date col W
    assert cell.value is not None
    assert "mmm" in cell.number_format.lower()
    nat_code = ws.cell(row=7, column=9).value  # Nationality Code auto-filled
    assert nat_code not in (None, "")


def test_batch_outcomes(tmp_path):
    results = run_batch(load(), tmp_path, today=date(2026, 12, 26))
    by_ref = {}
    for r in results:
        by_ref.setdefault(r.record.contract_ref, []).append(r.outcome)
    assert by_ref["SYN-2027-0001"][0] == Outcome.PASS          # clean row exports
    assert by_ref["SYN-2027-0003"][0] == Outcome.FAIL          # expired EID
    assert by_ref["SYN-2027-0005"][0] == Outcome.FAIL          # text rent
    assert by_ref["SYN-2027-0006"][0] == Outcome.FAIL          # bad nationality
    assert by_ref["SYN-2027-0001"][1] == Outcome.FAIL          # duplicate ref
    assert (tmp_path / "index.html").exists()
    assert (tmp_path / "batch_report.csv").exists()
    assert len(list(tmp_path.glob("quick_ejari_new_*.xlsx"))) == 1


def test_resume_skips_finished(tmp_path):
    first = run_batch(load(), tmp_path, today=date(2026, 12, 26))
    assert any(f.rule_id == "RESUME-01" for f in first[0].findings) is False
    second = run_batch(load(), tmp_path, today=date(2026, 12, 26))
    resume = [r for r in second if any(f.rule_id == "RESUME-01" for f in r.findings)]
    assert resume, "previously exported rows must be marked RESUME-01"
    # no second export file besides first (only newly-exportable rows write)
    xlsx = list(tmp_path.glob("quick_ejari_new_*.xlsx"))
    assert len(xlsx) == 1
    # re-run must also flag DEDUP-02 for the prior key
    dup2 = [r for r in second if any(f.rule_id == "DEDUP-02" for f in r.findings)]
    assert dup2


def test_approval_makes_row_exportable(tmp_path):
    recs = load()
    needs = run_batch(recs, tmp_path / "a", today=date(2026, 12, 26))
    row8 = next(r for r in needs if r.record.contract_ref == "SYN-2027-0008")
    assert row8.outcome == Outcome.NEEDS_HUMAN
    rules = sorted({f.rule_id for f in row8.findings if f.severity.value == "NEEDS_HUMAN"})
    again = run_batch(recs, tmp_path / "b", today=date(2026, 12, 26),
                      approvals={"SYN-2027-0008": rules})
    row8b = next(r for r in again if r.record.contract_ref == "SYN-2027-0008")
    assert row8b.outcome == Outcome.PASS and row8b.exportable()
