"""Rules ported from the 2026 engineering blueprint (Quick Ejari Studio).

Mirrors the blueprint's vitest cases: DEWA premise handling, installment
parity, MRZ check digits, and the 2026 compliance gates.
"""

from datetime import date

from app.model import ContractRecord, Severity
from app.validators import (
    mrz_check_digit,
    validate,
    verify_td3_line2,
)

TODAY = date(2026, 12, 26)


def _base(**kw) -> ContractRecord:
    r = ContractRecord(
        contract_ref="TST-001", owner_no="1", property_ref="P1",
        tenant_name_en="Tariq Al Mansoori", nationality="America",
        passport_no="A1234567", emirates_id="784-1990-1234567-1",
        mobile="+971****5678", email="t@example.test", dob="1990-05-15",
        eid_expiry="2028-05-01", start_date="2027-01-01", end_date="2027-12-31",
        count_of_payments="4", rent_amount="120000", contract_value="120000",
        security_deposit="6000", payment_mode="Cheque",
        property_usage="Residential", plot_no="392", dewa_premises_no="039312345",
        installments="30000|30000|30000|30000", property_status="Approved",
        prior_ejari="None", joint_ownership="No", co_occupants="0",
    )
    for k, v in kw.items():
        setattr(r, k, v)
    return r


def codes(r: ContractRecord) -> set[str]:
    return {f.rule_id for f in validate(r, TODAY)}


def rules(r: ContractRecord, rule: str):
    return [f for f in validate(r, TODAY) if f.rule_id == rule]


# --- DEWA ---

def test_dewa_valid_premise_passes():
    assert "DEWA-01" not in codes(_base())
    assert not any(c.startswith("DEWA-") for c in codes(_base(dewa_premises_no="039312345")))


def test_dewa_10_digit_account_detected():
    assert "DEWA-02" in codes(_base(dewa_premises_no="2006114824"))


def test_dewa_leading_zero_length():
    assert "DEWA-03" in codes(_base(dewa_premises_no="39312345"))


def test_dewa_dash_format_needs_human_not_silent():
    f = rules(_base(dewa_premises_no="039-31234-5"), "DEWA-04")
    assert f and f[0].severity == Severity.NEEDS_HUMAN
    assert "039312345" in f[0].message  # normalized shown, never auto-applied


def test_dewa_non_numeric():
    assert "DEWA-01" in codes(_base(dewa_premises_no="039A31234"))


# --- MRZ ---

def test_mrz_check_digit_known_value():
    assert mrz_check_digit("A1234567<") == "6"


def test_mrz_line2_roundtrip():
    good = "A1234567<6USA9004012M3001019<<<<<<<<<<<<<<0<"
    assert verify_td3_line2(good) is None


def test_mrz_tampered_detected():
    bad = "A1234567<0USA9004012M3001019<<<<<<<<<<<<<<0<"
    assert verify_td3_line2(bad) is not None


def test_mrz_blocker_and_missing_needs_human():
    r = _base()
    r.docs = {"passport": {"mrz_line2": "A1234567<0USA9004012M3001019<<<<<<<<<<<<<<0<"}}
    assert rules(r, "MRZ-01")[0].severity == Severity.BLOCKER
    r2 = _base()
    r2.docs = {"passport": {"mrz_line2": ""}}
    assert rules(r2, "MRZ-02")[0].severity == Severity.NEEDS_HUMAN


# --- Financial parity / term ---

def test_installment_sum_mismatch():
    assert "PAY-04" in codes(_base(installments="25000|30000", count_of_payments="2"))


def test_installment_count_mismatch():
    assert "PAY-03" in codes(_base(installments="30000|30000|30000|30000",
                                   count_of_payments="6"))


def test_term_over_10y_blocked():
    f = rules(_base(start_date="2027-01-01", end_date="2038-06-01",
                    installments="1370000", contract_value="1370000",
                    count_of_payments="1"), "TERM-01")
    assert f and f[0].severity == Severity.BLOCKER


# --- 2026 compliance gates ---

def test_property_not_approved():
    assert "ST-01" in codes(_base(property_status="Pending"))


def test_prior_active_ejari_blocker():
    f = rules(_base(prior_ejari="Active"), "PRIOR-01")
    assert f and f[0].severity == Severity.BLOCKER


def test_prior_ejari_unrecorded_warns_never_blocks():
    f = rules(_base(prior_ejari=""), "PRIOR-00")
    assert f and f[0].severity == Severity.WARN


def test_joint_ownership_requires_primary():
    assert "JOINT-01" in codes(_base(joint_ownership="Yes", primary_owner="No"))
    assert "JOINT-01" not in codes(_base(joint_ownership="Yes", primary_owner="Yes"))


def test_poa_expiry_before_start():
    assert "POA-01" in codes(_base(poa_expiry="2026-12-01"))
    assert "POA-01" not in codes(_base(poa_expiry="2028-01-01"))


def test_co_occupants_registration_prompt():
    f = rules(_base(co_occupants="2"), "OCC-01")
    assert f and f[0].severity == Severity.NEEDS_HUMAN
    assert "Manage Occupants Data" in f[0].message


def test_commercial_without_licence():
    assert "DED-01" in codes(_base(property_usage="Commercial", trade_lic_no=""))
