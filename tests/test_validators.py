from datetime import date

from app.model import ContractRecord, Severity
from app.validators import validate

TODAY = date(2026, 12, 26)

GOOD = dict(
    contract_ref="T-1", owner_no="1001", property_ref="PR-1",
    tenant_name_en="Mohammed Ali Al Ameeri", nationality="America",
    passport_no="A1234567", emirates_id="784-2001-1234567-1",
    mobile="+971501234567", email="m@example.test", dob="1990-04-01",
    eid_expiry="2029-05-01", start_date="2027-01-01", end_date="2028-01-01",
    count_of_payments="4", rent_amount="60000", security_deposit="6000",
    payment_mode="Cheque", property_usage="Residential", plot_no="392-1",
    dewa_premises_no="123456789", prior_ejari="None", co_occupants="0",
)
GOOD_DOCS = {
    "passport": {"name": "MOHAMMED ALI AL AMEERI", "passport_no": "A1234567",
                 "expiry": "2030-01-01",
                 "mrz_line2": "A1234567<6USA9004012M3001019<<<<<<<<<<<<<<0<"},
    "visa": {"name": "MOHAMMED ALI AL AMEERI", "type": "Residence"},
    "emirates_id": {"name": "MOHAMMED ALI AL AMEERI", "eid_no": "784200112345671"},
    "bank_statement": {"account_name": "MOHAMMED ALI AMEERI"},
}


def _ids(findings):
    return {f.rule_id: f.severity for f in findings}


def rec(**over):
    d = dict(GOOD)
    d.update(over)
    docs_default = {k: dict(v) for k, v in GOOD_DOCS.items()}
    docs = over.get("docs", docs_default)
    for k in ("docs",):
        d.pop(k, None)
    return ContractRecord(sn=1, docs=docs, **d)


def test_clean_row_has_no_findings():
    assert validate(rec(), today=TODAY) == []


def test_name_mismatch_fail():
    r = rec(docs={"passport": {"name": "Totally Different Person", "passport_no": "A1234567"},
                  "visa": {"name": "Totally Different Person", "type": "Residence"},
                  "emirates_id": {"name": "Totally Different Person",
                                  "eid_no": "784200112345671"}})
    sev = _ids(validate(r, today=TODAY))
    assert sev.get("NAME-01") == Severity.FAIL


def test_eid_expired_fails():
    sev = _ids(validate(rec(eid_expiry="2025-01-01"), today=TODAY))
    assert sev.get("EID-02") == Severity.FAIL


def test_eid_bad_format_fails():
    sev = _ids(validate(rec(emirates_id="123"), today=TODAY))
    assert sev.get("EID-01") == Severity.FAIL


def test_eid_doc_mismatch_blocker():
    docs = {k: dict(v) for k, v in GOOD_DOCS.items()}
    docs["emirates_id"]["eid_no"] = "784-2009-9999999-9"
    sev = _ids(validate(rec(docs=docs), today=TODAY))
    assert sev.get("EID-03") == Severity.BLOCKER


def test_passport_doc_mismatch_blocker():
    docs = {k: dict(v) for k, v in GOOD_DOCS.items()}
    docs["passport"]["passport_no"] = "A9999999"
    sev = _ids(validate(rec(docs=docs), today=TODAY))
    assert sev.get("VISA-02") == Severity.BLOCKER


def test_landline_needs_human():
    sev = _ids(validate(rec(mobile="+97141234567"), today=TODAY))
    assert sev.get("PHONE-01") == Severity.NEEDS_HUMAN


def test_text_rent_fails():
    sev = _ids(validate(rec(rent_amount="AED 55,000 per annum"), today=TODAY))
    assert sev.get("MONEY-01") == Severity.FAIL


def test_dates_order_blocker():
    sev = _ids(validate(rec(end_date="2026-01-01"), today=TODAY))
    assert sev.get("DATE-01") == Severity.BLOCKER


def test_bad_nationality_fails():
    sev = _ids(validate(rec(nationality="Atlantis"), today=TODAY))
    assert sev.get("LK-01") == Severity.FAIL


def test_contract_value_mismatch_blocker():
    sev = _ids(validate(rec(contract_value="72000"), today=TODAY))
    assert sev.get("MONEY-02") == Severity.BLOCKER


def test_company_skips_identity_docs():
    r = rec(tenant_name_en="Synthetic Trading LLC", trade_lic_no="T-7788",
            passport_no="", emirates_id="", nationality="", docs={})
    findings = validate(r, today=TODAY)
    assert not [f for f in findings if f.rule_id.startswith(("NAME-0", "AGE-01", "VISA-01"))]


def test_visit_visa_fails():
    docs = {k: dict(v) for k, v in GOOD_DOCS.items()}
    docs["visa"]["type"] = "Visit"
    sev = _ids(validate(rec(docs=docs), today=TODAY))
    assert sev.get("VISA-01") == Severity.FAIL
