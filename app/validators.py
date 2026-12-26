"""Deterministic validators implementing the docs/COMPLIANCE.md rulebook.

One function per rule family; every rule emits Finding(rule_id, severity,
message, evidence). No silent corrections: raw values always in evidence.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from datetime import date, datetime

from .lookups import lookups
from .model import ContractRecord, Evidence, Finding, Severity
from .names import name_band, similarity

NAME_PASS, NAME_HUMAN = 0.93, 0.75
BANK_PASS, BANK_HUMAN = 0.85, 0.60

_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-\u0600-\u06FF]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
_EID_RE = re.compile(r"^784\d{12}$")


def _d(v: str) -> date | None:
    v = (v or "").strip()
    if not v:
        return None
    for fmt in ("%Y-%m-%d", "%d-%b-%y", "%d-%b-%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(v, fmt).date()
        except ValueError:
            continue
    return None


def _ev(doc: str, field: str, value: object) -> Evidence:
    return Evidence(doc=doc, field=field, value=str(value))


def _name_checks(r: ContractRecord) -> Iterable[Finding]:
    docs = r.docs
    is_company = bool(r.trade_lic_no) and not r.passport_no
    for doc, _field, key in (
        ("passport", "Name", "name"),
        ("visa", "Name", "name"),
        ("emirates_id", "Name", "name"),
    ):
        if is_company and doc not in docs:
            continue  # identity docs do not apply to a licensed-company tenant
        other = docs.get(doc, {}).get(key, "")
        rule = {"passport": "NAME-01", "visa": "NAME-03", "emirates_id": "NAME-02"}[doc]
        if not other:
            if is_company:
                continue
            yield Finding(rule, Severity.NEEDS_HUMAN,
                          f"{doc} name missing; cross-document check not possible",
                          [_ev("contract", "Tenant Name (EN)", r.tenant_name_en)])
            continue
        ratio = similarity(r.tenant_name_en, other)
        band = name_band(ratio, NAME_PASS, NAME_HUMAN)
        sev = {"pass": Severity.INFO, "needs_human": Severity.NEEDS_HUMAN,
               "fail": Severity.FAIL}[band]
        if band != "pass":
            yield Finding(rule, sev,
                          f"contract vs {doc} name similarity {ratio:.2f} ({band})",
                          [_ev("contract", "Tenant Name (EN)", r.tenant_name_en),
                           _ev(doc, "Name", other)])


def _bank_name(r: ContractRecord) -> Iterable[Finding]:
    other = r.docs.get("bank_statement", {}).get("account_name", "")
    if not other:
        return
    ratio = similarity(r.tenant_name_en, other)
    if ratio >= BANK_PASS:
        return
    band = name_band(ratio, BANK_PASS, BANK_HUMAN)
    yield Finding("NAME-05", Severity.NEEDS_HUMAN if band == "needs_human" else Severity.WARN,
                  f"bank statement name similarity {ratio:.2f} (never a blocker in v0.1)",
                  [_ev("contract", "Tenant Name (EN)", r.tenant_name_en),
                   _ev("bank_statement", "Account name", other)])


def _identity(r: ContractRecord, today: date) -> Iterable[Finding]:
    docs = r.docs
    is_company = bool(r.trade_lic_no) and not r.passport_no
    dob = _d(r.dob) or _d(docs.get("passport", {}).get("dob", "")) \
        or _d(docs.get("emirates_id", {}).get("dob", ""))
    start = _d(r.start_date)
    if dob is None:
        if not is_company:
            yield Finding("AGE-01", Severity.NEEDS_HUMAN, "tenant date of birth unknown",
                          [_ev("contract", "DOB", "")])
    elif start and (start - dob).days < 18 * 365:
        yield Finding("AGE-01", Severity.FAIL, "tenant under 18 at contract start",
                      [_ev("contract", "DOB", str(dob)), _ev("contract", "Start Date", r.start_date)])
    eid = re.sub(r"[\s\-]", "", r.emirates_id or "")
    if r.emirates_id:
        if not _EID_RE.match(eid):
            yield Finding("EID-01", Severity.FAIL, "Emirates ID malformed (expect 784 + 12 digits)",
                          [_ev("input_row", "Emirates ID", r.emirates_id)])
        exp = _d(r.eid_expiry)
        if exp is None:
            yield Finding("EID-02", Severity.NEEDS_HUMAN, "EID expiry unknown",
                          [_ev("input_row", "EID Expiry Date", r.eid_expiry)])
        elif exp <= today:
            yield Finding("EID-02", Severity.FAIL, "Emirates ID expired",
                          [_ev("input_row", "EID Expiry Date", r.eid_expiry)])
        elif (exp - today).days < 90:
            yield Finding("EID-02", Severity.WARN, "Emirates ID expires within 90 days",
                          [_ev("input_row", "EID Expiry Date", r.eid_expiry)])
        doc_eid = re.sub(r"[\s\-]", "", docs.get("emirates_id", {}).get("eid_no", ""))
        if doc_eid and doc_eid != eid:
            yield Finding("EID-03", Severity.BLOCKER, "Emirates ID mismatch vs document read",
                          [_ev("input_row", "Emirates ID", r.emirates_id),
                           _ev("emirates_id", "EID no", doc_eid)])
    doc_pp = docs.get("passport", {}).get("passport_no", "")
    if doc_pp and r.passport_no and doc_pp.strip().upper() != r.passport_no.strip().upper():
        yield Finding("VISA-02", Severity.BLOCKER, "passport number mismatch vs document read",
                      [_ev("input_row", "Passport No", r.passport_no),
                       _ev("passport", "Passport No", doc_pp)])
    pp_exp = _d(docs.get("passport", {}).get("expiry", ""))
    if pp_exp and start and pp_exp <= start:
        yield Finding("PASSPORT-01", Severity.FAIL, "passport expired at contract start",
                      [_ev("passport", "Expiry", str(pp_exp)), _ev("contract", "Start Date", r.start_date)])
    vtype = docs.get("visa", {}).get("type", "").strip().lower()
    if (vtype and "visit" in vtype) or vtype in ("tourist", "turist"):
        yield Finding("VISA-01", Severity.FAIL, "visa is not a residence visa",
                      [_ev("visa", "Type", vtype)])
    elif not vtype and not is_company:
        yield Finding("VISA-01", Severity.NEEDS_HUMAN, "visa type unknown",
                      [_ev("visa", "Type", "")])


def _contact(r: ContractRecord) -> Iterable[Finding]:
    m = re.sub(r"[\s\-()+]", "", r.mobile or "")
    if m:
        norm = re.sub(r"^(00971|971|0)", "", m)
        if not re.match(r"^5\d{8}$", norm):
            if re.match(r"^[2-9]\d{7,8}$", norm):
                yield Finding("PHONE-01", Severity.NEEDS_HUMAN,
                              "tenant number is a landline; Ejari OTP needs a UAE mobile",
                              [_ev("input_row", "Mobile No", r.mobile)])
            else:
                yield Finding("PHONE-01", Severity.FAIL, "mobile number not a valid UAE number",
                              [_ev("input_row", "Mobile No", r.mobile)])
    else:
        yield Finding("PHONE-01", Severity.FAIL, "mobile number missing",
                      [_ev("input_row", "Mobile No", "")])
    if r.email and not _EMAIL_RE.match(r.email.strip()):
        yield Finding("EMAIL-01", Severity.FAIL, "email malformed",
                      [_ev("input_row", "Email", r.email)])


def _dates_money(r: ContractRecord, today: date) -> Iterable[Finding]:
    s, e = _d(r.start_date), _d(r.end_date)
    if not s or not e:
        yield Finding("DATE-01", Severity.FAIL, "start/end date missing or unparseable",
                      [_ev("input_row", "Start Date", r.start_date),
                       _ev("input_row", "End Date", r.end_date)])
    elif e <= s:
        yield Finding("DATE-01", Severity.BLOCKER, "end date not after start date",
                      [_ev("input_row", "Start Date", r.start_date),
                       _ev("input_row", "End Date", r.end_date)])
    elif s < today:
        yield Finding("DATE-02", Severity.WARN, "contract start date is in the past",
                      [_ev("input_row", "Start Date", r.start_date)])
    raw_rent = (r.rent_amount or "").strip()
    rent = None
    if raw_rent and re.match(r"^[\d,.\s]+$", raw_rent):
        try:
            rent = float(raw_rent.replace(",", "").strip())
        except ValueError:
            rent = None
    if rent is None or rent <= 0:
        yield Finding("MONEY-01", Severity.FAIL,
                      "rent amount must be a positive number with no embedded text",
                      [_ev("input_row", "Rent Amount", raw_rent)])
        rent = 0.0
    if r.contract_value:
        try:
            cval = float(re.sub(r"[,\s]", "", r.contract_value))
            e2 = _d(r.end_date)
            years = ((e2 - s).days / 365.0) if (e2 and s) else 1.0
            years = max(years, 1.0)
            if abs(cval - float(rent)) > 0.5 and abs(cval - float(rent) * round(years)) > max(2.0, float(rent) * 0.02):
                yield Finding("MONEY-02", Severity.BLOCKER,
                              "contract value matches neither annual rent nor rent x term(years)",
                              [_ev("contract", "Contract Value", r.contract_value),
                               _ev("input_row", "Rent Amount", raw_rent),
                               _ev("contract", "Period", f"{r.start_date}->{r.end_date}")])
        except ValueError:
            yield Finding("MONEY-02", Severity.FAIL, "contract value not numeric",
                          [_ev("contract", "Contract Value", r.contract_value)])
    try:
        n = int(r.count_of_payments)
        if not 1 <= n <= 12:
            raise ValueError
    except (TypeError, ValueError):
        yield Finding("MONEY-03", Severity.FAIL, "count of payments must be 1..12",
                      [_ev("input_row", "Count of Payments", r.count_of_payments)])
        n = None
    if r.security_deposit and rent:
        try:
            dep = float(re.sub(r"[,\sA-Za-z]|AED", "", r.security_deposit))
            if dep > rent * 0.10:
                yield Finding("MONEY-03", Severity.WARN,
                              "security deposit exceeds 10% of annual rent (furnished cap)",
                              [_ev("contract", "Security Deposit", r.security_deposit),
                               _ev("input_row", "Rent Amount", raw_rent)])
        except ValueError:
            pass
    if not r.payment_mode:
        yield Finding("PAY-01", Severity.WARN, "mode of payment not recorded",
                      [_ev("contract", "Mode of Payment", "")])


def _lookups(r: ContractRecord) -> Iterable[Finding]:
    lk = lookups()
    nat = r.nationality.strip()
    if nat:
        if nat not in lk["nationalities"]:
            yield Finding("LK-01", Severity.FAIL, "nationality not in DLD list",
                          [_ev("input_row", "Nationality", nat)])
        else:
            want = lk["nationality_codes"].get(nat, "")
            if r.nationality_code and want and r.nationality_code.strip() != want:
                yield Finding("LK-04", Severity.FAIL,
                              f"nationality code {r.nationality_code} != DLD code {want}",
                              [_ev("input_row", "Nationality", nat),
                               _ev("input_row", "Nationality Code", r.nationality_code)])
    usage = r.property_usage.strip()
    if usage and usage not in lk["property_usage"]:
        yield Finding("LK-02", Severity.FAIL, "property usage not in DLD list",
                      [_ev("input_row", "Property Usage", usage)])
    if r.license_issuer and r.license_issuer not in lk["license_issuers"]:
        yield Finding("LK-05", Severity.FAIL, "license issuer not in DLD list",
                      [_ev("input_row", "License Issuer", r.license_issuer)])
    if r.license_state and r.license_state not in lk["license_states"]:
        yield Finding("LK-05", Severity.FAIL, "license state not in DLD list",
                      [_ev("input_row", "License State", r.license_state)])
    if r.shell_core and r.shell_core.strip().lower() not in ("yes", "no", ""):
        yield Finding("LK-05", Severity.FAIL, "shell-and-core flag must be Yes/No",
                      [_ev("input_row", "Shell and Core", r.shell_core)])


def _norm_value(v: str) -> str:
    v = (v or "").strip().lower()
    v = re.sub(r"[^a-z0-9]+", " ", v)
    return re.sub(r"\s+", " ", v).strip()


def _closest(value: str, options: Iterable[str]) -> tuple[str | None, int]:
    """Deterministic nearest value by edit distance. No auto-correction, only a hint."""
    from difflib import SequenceMatcher

    v = _norm_value(value)
    best: tuple[str | None, int] = (None, 10**6)
    for raw in sorted(options):
        r = _norm_value(raw)
        if not r:
            continue
        ratio = SequenceMatcher(None, v, r).ratio()
        dist = round((1.0 - ratio) * max(len(v), len(r)))
        if dist < best[1]:
            best = (raw, dist)
    return best


def _dld_list_checks(r: ContractRecord) -> Iterable[Finding]:
    """Community, property type, sub type and floor against the official template lists.

    LK-06..LK-09. Exact match passes silently; a near match is WARN with the closest
    listed value; anything else is FAIL. Values are never rewritten.
    """
    lk = lookups()
    checks = (
        ("LK-06", "Community", r.community, "communities"),
        ("LK-07", "Property Type", r.property_type, "property_types"),
        ("LK-08", "Property Sub Type", r.property_subtype, "property_subtypes"),
        ("LK-09", "Floor", r.floor_level, "floors"),
    )
    for rule_id, label, raw, key in checks:
        value = (raw or "").strip()
        if not value:
            continue
        options = lk[key]
        if value in options:
            continue
        suggestion, dist = _closest(value, options)
        near = dist <= 2
        msg = f"{label} '{value}' is not a listed DLD value"
        if suggestion:
            msg += f" (closest: '{suggestion}')"
        yield Finding(
            rule_id,
            Severity.WARN if near else Severity.FAIL,
            msg,
            [_ev("input_row", label, value)],
            llm_note=suggestion,
        )


def _required(r: ContractRecord) -> Iterable[Finding]:
    if not (r.owner_no or r.trade_lic_no or r.passport_no):
        yield Finding("REQ-01", Severity.FAIL,
                      "owner identity chain missing (Owner No, or trade licence for company, or passport+nationality for individual)",
                      [_ev("input_row", "Owner No", r.owner_no)])
    person_ok = bool(r.tenant_name_en and r.passport_no and r.nationality)
    if not (person_ok or r.trade_lic_no):
        yield Finding("REQ-02", Severity.FAIL,
                      "tenant details incomplete (person: name+passport+nationality; company: trade licence)",
                      [_ev("input_row", "Tenant Name (EN)", r.tenant_name_en),
                       _ev("input_row", "Passport No", r.passport_no),
                       _ev("input_row", "Nationality", r.nationality)])
    if not (r.plot_no or r.dewa_premises_no):
        yield Finding("REQ-03", Severity.FAIL,
                      "land number or DEWA/DM number mandatory per title deed",
                      [_ev("input_row", "Plot No", r.plot_no),
                       _ev("input_row", "DEWA Premises No", r.dewa_premises_no)])


def _dewa(r: ContractRecord) -> Iterable[Finding]:
    """Blueprint 2026 rule: fixed 9-digit DEWA Premise Number.

    Account/BP numbers are rejected by Ejari. We never silently rewrite the
    value; the corrected form is shown in the message for the operator.
    """
    raw = (r.dewa_premises_no or "").strip()
    if not raw:
        return  # presence already covered by REQ-03
    cleaned = re.sub(r"[\s\-]", "", raw)
    if not cleaned.isdigit():
        yield Finding("DEWA-01", Severity.FAIL, "DEWA Premise Number contains non-digits",
                      [_ev("input_row", "DEWA Premises No", raw)])
        return
    if len(cleaned) == 10:
        yield Finding("DEWA-02", Severity.FAIL,
                      "10-digit value looks like a DEWA Account/BP number; Ejari requires the "
                      f"fixed 9-digit Premise Number (got {cleaned})",
                      [_ev("input_row", "DEWA Premises No", raw)])
    elif len(cleaned) != 9:
        yield Finding("DEWA-03", Severity.FAIL,
                      f"DEWA Premise Number must be exactly 9 digits (got {len(cleaned)}); "
                      "check for leading zeros stripped by Excel",
                      [_ev("input_row", "DEWA Premises No", raw)])
    elif cleaned != raw:
        yield Finding("DEWA-04", Severity.NEEDS_HUMAN,
                      f"DEWA value has formatting; normalized premise is {cleaned}",
                      [_ev("input_row", "DEWA Premises No", raw)])


_MW = (7, 3, 1)


def _mrz_value(ch: str) -> int:
    if "0" <= ch <= "9":
        return ord(ch) - 48
    if "A" <= ch <= "Z":
        return ord(ch) - 55
    return 0


def mrz_check_digit(input_str: str) -> str:
    return str(sum(_mrz_value(c) * _MW[i % 3] for i, c in enumerate(input_str)) % 10)


def verify_td3_line2(line2: str) -> str | None:
    """Return None if TD3 MRZ line 2 check digits verify, else the reason."""
    n = line2.strip().upper()
    if len(n) != 44:
        return f"TD3 MRZ line 2 must be 44 characters (got {len(n)})"
    if mrz_check_digit(n[0:9]) != n[9]:
        return "passport number MRZ check digit mismatch"
    if mrz_check_digit(n[13:19]) != n[19]:
        return "date of birth MRZ check digit mismatch"
    if mrz_check_digit(n[21:27]) != n[27]:
        return "expiry date MRZ check digit mismatch"
    return None


def _mrz(r: ContractRecord) -> Iterable[Finding]:
    pp = r.docs.get("passport", {})
    line2 = pp.get("mrz_line2", "")
    if not line2:
        if pp:
            yield Finding("MRZ-02", Severity.NEEDS_HUMAN,
                          "passport read did not capture MRZ line 2; check digits unverified",
                          [_ev("passport", "MRZ line 2", "")])
        return
    reason = verify_td3_line2(line2)
    if reason:
        yield Finding("MRZ-01", Severity.BLOCKER, f"MRZ check failed: {reason}",
                      [_ev("passport", "MRZ line 2", line2)])


EJARI_FEE_ONLINE_AED = 177.75  # 100 + 10 + 10 + 55 + 2.75 VAT (Dec 2026)
EJARI_FEE_TRUSTEE_AED = 220.00  # trustee centre list price (exact sum 219.75)
HOUSING_FEE_RATE = 0.05


def housing_fee_annual(rent: float) -> float:
    return round(rent * HOUSING_FEE_RATE, 2)


def _installments_term(r: ContractRecord) -> Iterable[Finding]:
    s, e = _d(r.start_date), _d(r.end_date)
    if s and e and e > s:
        years = (e - s).days / 365.25
        if years > 10.01:
            yield Finding("TERM-01", Severity.BLOCKER,
                          f"lease term {years:.2f} years exceeds the 10-year Ejari maximum",
                          [_ev("input_row", "Start Date", r.start_date),
                           _ev("input_row", "End Date", r.end_date)])
    if not r.installments.strip():
        if r.contract_value:
            yield Finding("PAY-02", Severity.NEEDS_HUMAN,
                          "installment schedule not recorded; parity vs contract value unverified",
                          [_ev("contract", "Contract Value", r.contract_value)])
        return
    try:
        amounts = [float(x) for x in r.installments.split("|") if x.strip()]
    except ValueError:
        yield Finding("PAY-02", Severity.FAIL, "installment amounts not parseable",
                      [_ev("input_row", "Installments", r.installments)])
        return
    try:
        declared = int(r.count_of_payments)
        if declared != len(amounts):
            yield Finding("PAY-03", Severity.FAIL,
                          f"declared payment count {declared} != installment rows {len(amounts)}",
                          [_ev("input_row", "Count of Payments", r.count_of_payments),
                           _ev("input_row", "Installments", r.installments)])
    except (TypeError, ValueError):
        pass
    if r.contract_value:
        try:
            cval = float(re.sub(r"[,\s]", "", r.contract_value))
            total = round(sum(amounts), 2)
            if abs(total - cval) > 0.01:
                yield Finding("PAY-04", Severity.FAIL,
                              f"installment sum {total} != contract value {cval}",
                              [_ev("contract", "Contract Value", r.contract_value),
                               _ev("input_row", "Installments", r.installments)])
        except ValueError:
            pass


def _compliance(r: ContractRecord) -> Iterable[Finding]:
    st = (r.property_status or "").strip().lower()
    if st and st != "approved":
        yield Finding("ST-01", Severity.FAIL,
                      f"property status is '{r.property_status}'; tenancy contracts are allowed "
                      "only on Approved properties",
                      [_ev("input_row", "Property Status", r.property_status)])
    pe = (r.prior_ejari or "").strip().lower()
    if pe == "active":
        yield Finding("PRIOR-01", Severity.BLOCKER,
                      "a prior active Ejari exists on this unit; it must be cancelled before "
                      "new registration",
                      [_ev("input_row", "Prior Ejari", r.prior_ejari)])
    elif not pe:
        yield Finding("PRIOR-00", Severity.WARN,
                      "prior Ejari state not recorded (mandatory cancellation check skipped)",
                      [_ev("input_row", "Prior Ejari", "")])
    if (r.joint_ownership or "").strip().lower() == "yes" \
            and (r.primary_owner or "").strip().lower() != "yes":
        yield Finding("JOINT-01", Severity.FAIL,
                      "joint ownership requires a designated Primary Owner",
                      [_ev("input_row", "Joint Ownership", r.joint_ownership),
                       _ev("input_row", "Primary Owner", r.primary_owner)])
    poa = _d(r.poa_expiry)
    start = _d(r.start_date)
    if poa is None and r.poa_expiry:
        yield Finding("POA-02", Severity.FAIL, "POA expiry date unparseable",
                      [_ev("input_row", "POA Expiry", r.poa_expiry)])
    elif poa and start and poa < start:
        yield Finding("POA-01", Severity.FAIL,
                      "representative POA expires before the lease start date",
                      [_ev("input_row", "POA Expiry", r.poa_expiry),
                       _ev("input_row", "Start Date", r.start_date)])
    if r.co_occupants.strip():
        try:
            n = int(r.co_occupants)
            if n >= 1:
                yield Finding("OCC-01", Severity.NEEDS_HUMAN,
                              f"{n} co-occupant(s) staying 1+ month must be registered via DLD's "
                              "free 'Manage Occupants Data' service (Emirates ID + DOB, UAE PASS)",
                              [_ev("input_row", "Co-Occupants", r.co_occupants)])
        except ValueError:
            yield Finding("OCC-02", Severity.FAIL, "co-occupant count not numeric",
                          [_ev("input_row", "Co-Occupants", r.co_occupants)])
    else:
        yield Finding("OCC-00", Severity.WARN,
                      "co-occupants not recorded; 2026 registration prompt check skipped",
                      [_ev("input_row", "Co-Occupants", "")])
    usage = (r.property_usage or "").strip().lower()
    if usage in ("commercial",) and not r.trade_lic_no:
        yield Finding("DED-01", Severity.WARN,
                      "commercial lease without trade licence / DED initial approval reference",
                      [_ev("input_row", "Property Usage", r.property_usage),
                       _ev("input_row", "Trade Lic No", r.trade_lic_no)])


def validate(r: ContractRecord, today: date | None = None) -> list[Finding]:
    today = today or date.today()
    findings: list[Finding] = []
    findings.extend(_name_checks(r))
    findings.extend(_bank_name(r))
    findings.extend(_identity(r, today))
    findings.extend(_contact(r))
    findings.extend(_dates_money(r, today))
    findings.extend(_lookups(r))
    findings.extend(_dld_list_checks(r))
    findings.extend(_required(r))
    findings.extend(_dewa(r))
    findings.extend(_mrz(r))
    findings.extend(_installments_term(r))
    findings.extend(_compliance(r))
    if r.tenant_name_ar and r.tenant_name_en:
        findings.append(Finding("NAME-04", Severity.NEEDS_HUMAN,
                                "EN and AR tenant names both present; operator to confirm equivalence",
                                [_ev("contract", "Tenant Name (EN)", r.tenant_name_en),
                                 _ev("template", "Tenant Name (AR)", r.tenant_name_ar)]))
    return [f for f in findings if f.severity != Severity.INFO]
