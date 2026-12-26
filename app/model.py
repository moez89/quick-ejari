"""Core data model for quick-ejari. Deterministic, no I/O."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any


class Severity(StrEnum):
    BLOCKER = "BLOCKER"
    FAIL = "FAIL"
    NEEDS_HUMAN = "NEEDS_HUMAN"
    WARN = "WARN"
    INFO = "INFO"


class Outcome(StrEnum):
    PASS = "pass"
    NEEDS_HUMAN = "needs_human"
    FAIL = "fail"


@dataclass(frozen=True)
class Evidence:
    doc: str  # contract | passport | visa | emirates_id | bank_statement | input_row
    field: str
    value: str

    def to_dict(self) -> dict[str, str]:
        return {"doc": self.doc, "field": self.field, "value": self.value}


@dataclass
class Finding:
    rule_id: str
    severity: Severity
    message: str
    evidence: list[Evidence] = field(default_factory=list)
    llm_note: str | None = None  # raw comparison always kept beside verdict

    def to_dict(self) -> dict[str, Any]:
        return {
            "rule_id": self.rule_id,
            "severity": self.severity.value,
            "message": self.message,
            "evidence": [e.to_dict() for e in self.evidence],
            "llm_note": self.llm_note,
        }


@dataclass
class ContractRecord:
    """One tenancy row, flattened from structured intake (one row = one contract).

    Field names mirror docs/SPEC-ejari-template.md section 3 columns.
    """

    sn: int = 0
    owner_no: str = ""
    property_rent_approval_no: str = ""
    property_ref: str = ""
    tenant_name_en: str = ""
    tenant_name_ar: str = ""
    tenant_no: str = ""
    nationality: str = ""
    nationality_code: str = ""
    passport_no: str = ""
    emirates_id: str = ""
    license_issuer: str = ""
    trade_lic_no: str = ""
    license_state: str = ""
    mobile: str = ""
    visa_no: str = ""
    po_box: str = ""
    email: str = ""
    dob: str = ""            # ISO yyyy-mm-dd when known
    eid_expiry: str = ""     # ISO
    start_date: str = ""     # ISO
    end_date: str = ""       # ISO
    grace_start: str = ""
    grace_end: str = ""
    count_of_payments: str = ""
    rent_amount: str = ""
    contract_ref: str = ""
    shell_core: str = ""     # Yes/No
    move_in: str = ""
    move_out: str = ""
    move_out_contract: str = ""
    contract_value: str = ""
    security_deposit: str = ""
    payment_mode: str = ""
    property_usage: str = ""
    plot_no: str = ""
    dewa_premises_no: str = ""
    building_name: str = ""
    location: str = ""
    community: str = ""
    property_type: str = ""
    property_subtype: str = ""
    floor_level: str = ""
    # --- 2026 compliance fields (blueprint section 2/7.6; all optional) ---
    installments: str = ""       # pipe-separated amounts, e.g. "30000|30000"
    property_status: str = ""    # Approved | Pending | Rejected | Blocked | ...
    prior_ejari: str = ""        # None | Active | Cancelled | Unknown
    poa_expiry: str = ""         # ISO; present => owner-representative flow
    joint_ownership: str = ""    # Yes/No
    primary_owner: str = ""      # Yes/No (designated for this registration)
    co_occupants: str = ""       # count of occupants staying >= 1 month
    docs: dict[str, dict[str, str]] = field(default_factory=dict)
    # docs: {"passport": {...fields}, "visa": {...}, "emirates_id": {...},
    #        "bank_statement": {...}} as produced by DocumentExtractor

    def key(self) -> str:
        return self.contract_ref or f"{self.emirates_id}|{self.property_ref}|{self.start_date}"


@dataclass
class RowResult:
    record: ContractRecord
    findings: list[Finding]
    outcome: Outcome
    approved_rules: list[str] = field(default_factory=list)

    def exportable(self) -> bool:
        hard = [f for f in self.findings if f.severity in (Severity.BLOCKER, Severity.FAIL)]
        pending = [
            f for f in self.findings
            if f.severity == Severity.NEEDS_HUMAN and f.rule_id not in self.approved_rules
        ]
        return not hard and not pending
