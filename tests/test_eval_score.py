"""Tests for the accuracy-eval scorer (evals/score.py).

The scorer decides whether the benchmark says a pipeline is right or wrong, so
its normalisers and verdicts are pinned here.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("eval_score", ROOT / "evals" / "score.py")
assert _spec and _spec.loader
score = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(score)


def test_dates_parse_from_the_formats_the_documents_print():
    assert score.normalize("start_date", "01-02-2027") == "2027-02-01"
    assert score.normalize("start_date", "01/02/2027") == "2027-02-01"
    assert score.normalize("start_date", "2027-02-01") == "2027-02-01"
    assert score.normalize("start_date", "1-Feb-2027") == "2027-02-01"
    assert score.normalize("start_date", "not a date") is None


def test_numbers_ignore_currency_and_separators():
    assert score.compare("rent_amount", "AED 85,000.00", 85000) is True
    assert score.compare("count_of_payments", "4", 4) is True
    assert score.compare("rent_amount", "85,000", 96000) is False


def test_identifiers_compare_as_digits_and_arabic_indic_folds_there():
    assert score.compare("emirates_id", "784199012345671", "784-1990-1234567-1") is True
    assert score.compare("mobile_no", "+971 50 123 4567", "+971501234567") is True
    assert score.compare("emirates_id", "٧٨٤-١٩٩٠-١٢٣٤٥٦٧-1", "784-1990-1234567-1") is True


def test_text_fields_fold_case_whitespace_and_light_arabic_forms():
    assert score.compare("tenant_name_en", "  mohammed   saeed ", "Mohammed Saeed") is True
    assert score.compare("tenant_name_ar", "أحمد حسن محمد", "احمد حسن محمد") is True
    # Hamza folding does not turn one name into another.
    assert score.compare("tenant_name_en", "Mohammed", "Muhammad") is False


def test_po_box_keeps_arabic_indic_digits_as_printed():
    assert score.normalize("po_box", "١٢٣٤٥") == "١٢٣٤٥"
    assert score.compare("po_box", "12345", "١٢٣٤٥") is False


def test_floor_compares_numerically():
    assert score.compare("floor", "4", "4.0") is True
    assert score.compare("floor", "12.0", "4.0") is False


def test_value_in_ocr_finds_printed_forms_and_misses_when_absent():
    lines = "Start Date: 01-02-2027 | Emirates ID: 784-1990-1234567-1 | Rent Amount: 85,000"
    assert score.value_in_ocr("start_date", "2027-02-01", lines) is True
    assert score.value_in_ocr("emirates_id", "784-1990-1234567-1", lines) is True
    assert score.value_in_ocr("rent_amount", 85000, lines) is True
    assert score.value_in_ocr("start_date", "2027-03-01", lines) is False


def test_browser_fields_maps_expiry_by_document_type_and_keeps_first():
    packet = {
        "pages": [
            {
                "file": "contract.pdf",
                "page": 1,
                "docType": "TENANCY_CONTRACT",
                "fields": [
                    {"key": "start_date", "value": "2027-02-01"},
                    {"key": "expiry_date", "value": "2028-05-14"},
                    {"key": "rent_amount", "value": "85,000"},
                ],
            },
            {
                "file": "eid.pdf",
                "page": 1,
                "docType": "EMIRATES_ID",
                "fields": [
                    {"key": "emirates_id", "value": "784-1990-1234567-1"},
                    {"key": "expiry_date", "value": "2028-05-14"},
                    {"key": "iban", "value": "AE070331234567890123456"},
                ],
            },
        ]
    }
    got, diagnostics, conflicts = score.browser_fields(packet)
    assert got["start_date"] == "2027-02-01"
    assert got["rent_amount"] == "85,000"
    assert got["emirates_id"] == "784-1990-1234567-1"
    # The contract page expiry is not a passport or EID expiry, so it is dropped.
    assert got["eid_expiry_date"] == "2028-05-14"
    assert "passport_expiry_date" not in got
    # "expiry_date" from the contract page is dropped (not an identity expiry);
    # only the EID page's expiry maps, and iban is never a scored field.
    assert diagnostics == ["expiry_date", "iban"]
    assert conflicts == []


def test_first_value_wins_and_the_loser_is_reported_as_a_conflict():
    packet = {
        "pages": [
            {"file": "contract.pdf", "page": 1, "docType": "TENANCY_CONTRACT",
             "fields": [{"key": "passport_no", "value": "P0000001"}]},
            {"file": "passport.pdf", "page": 1, "docType": "PASSPORT",
             "fields": [{"key": "passport_no", "value": "P7654321"}]},
        ]
    }
    got, _, conflicts = score.browser_fields(packet)
    assert got["passport_no"] == "P0000001"
    assert conflicts and conflicts[0]["dropped"] == "P7654321"


def test_score_result_verdicts(tmp_path):
    truth = {
        "schema": "quick-ejari-eval/truth@1",
        "packet": "toy",
        "fields": {
            "start_date": {"value": "2027-02-01"},
            "tenant_name_en": {"value": "Mohammed Saeed", "also_printed": ["Mohammad Saeed"]},
            "emirates_id": {"value": "784-1990-1234567-1", "conflict": "784-1990-0000000-0"},
            "email": {"value": None},
            "community": {"value": "AL QUSAIS"},
            "passport_expiry_date": {"value": None, "why": "not printed in this toy"},
        },
    }
    truth_file = tmp_path / "toy.truth.json"
    truth_file.write_text(json.dumps(truth), encoding="utf-8")
    manifest = {"toy": {"id": "toy", "files": [], "truth": str(truth_file)}}
    result = {
        "schema": "quick-ejari-eval/result@1",
        "provider": "browser",
        "model": "toy",
        "packets": [
            {
                "id": "toy",
                "pages": [
                    {
                        "file": "contract.pdf",
                        "page": 1,
                        "docType": "TENANCY_CONTRACT",
                        "lines": ["Community: AL QUSAIS", "Email: a@b.test"],
                        "fields": [
                            {"key": "start_date", "value": "2027-02-01"},
                            {"key": "rent_amount", "value": "1"},  # truth has no rent: not scored
                        ],
                    },
                    {
                        "file": "passport.pdf",
                        "page": 1,
                        "docType": "PASSPORT",
                        "lines": ["P7654321"],
                        "fields": [
                            {"key": "passport_no", "value": "P7654321"},
                            {"key": "expiry_date", "value": "2029-11-09"},
                        ],
                    },
                ],
            }
        ],
    }
    summary = score.score_result(result, manifest)
    stats = summary["field_stats"]
    assert stats["start_date"]["hit"] == 1
    assert stats["tenant_name_en"]["missing"] == 1
    assert stats["tenant_name_en"]["extract_miss"] == 0  # not in OCR text either
    assert stats["emirates_id"]["missing"] == 1
    assert stats["community"]["missing"] == 1
    assert stats["community"]["extract_miss"] == 1  # in OCR text, extractor missed it
    assert stats["email"]["blank"] == 1
    assert stats["email"]["false_positive"] == 0
    # An expiry read off a page typed PASSPORT lands on a field the truth says is blank.
    assert stats["passport_expiry_date"]["false_positive"] == 1
    assert summary["present"] == 4
    assert summary["hits"] == 1
    assert summary["null"] == 2
    assert summary["blank"] == 1
    assert summary["ocr_read"] == 1


def test_score_result_wrong_source_and_near(tmp_path):
    truth = {
        "schema": "quick-ejari-eval/truth@1",
        "packet": "toy",
        "fields": {
            "emirates_id": {"value": "784-1990-1234567-1", "conflict": "784-1990-0000000-0"},
            "tenant_name_en": {"value": "Mohammed Saeed", "also_printed": ["Mohammad Saeed"]},
        },
    }
    truth_file = tmp_path / "toy.truth.json"
    truth_file.write_text(json.dumps(truth), encoding="utf-8")
    manifest = {"toy": {"id": "toy", "files": [], "truth": str(truth_file)}}
    result = {
        "schema": "quick-ejari-eval/result@1",
        "provider": "llamacloud",
        "model": "toy",
        "packets": [
            {"id": "toy", "fields": {"emirates_id": "784-1990-0000000-0",
                                     "tenant_name_en": "Mohammad Saeed"}}
        ],
    }
    summary = score.score_result(result, manifest)
    stats = summary["field_stats"]
    assert stats["emirates_id"]["wrong_source"] == 1
    assert stats["tenant_name_en"]["near"] == 1
    assert summary["hits"] == 0
