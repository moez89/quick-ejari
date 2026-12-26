from datetime import date
from pathlib import Path

from app.batch import run_batch
from app.extract import SyntheticExtractor
from app.intake import read_csv

ROOT = Path(__file__).resolve().parent.parent


def test_previews_written(tmp_path):
    recs = read_csv(ROOT / "fixtures" / "synthetic_contracts.csv",
                    SyntheticExtractor(ROOT / "fixtures" / "document_stubs.json"))
    run_batch(recs, tmp_path, today=date(2026, 12, 26))
    idx = (tmp_path / "index.html").read_text(encoding="utf-8")
    assert "SYN-2027-0001" in idx
    c1 = (tmp_path / "contract_1.html").read_text(encoding="utf-8")
    assert "Mohammed Ali Al Ameeri" in c1
    assert "Dubai Unified Tenancy Contract" in c1
    c3 = (tmp_path / "contract_3.html").read_text(encoding="utf-8")
    assert "EID-02" in c3
    assert "sev-fail" in c3
    c2 = (tmp_path / "contract_2.html").read_text(encoding="utf-8")
    assert "NAME-01" in c2 and "sev-human" in c2
