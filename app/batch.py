"""Batch orchestration: validate -> dedup -> outcome -> ledger -> export.

Resume-safe: ledger.json keyed by Contract Reference Number stores prior
outcomes and operator approvals; finished keys are skipped on re-run.
"""

from __future__ import annotations

import json
import re
from datetime import UTC, date, datetime
from pathlib import Path

from .model import ContractRecord, Evidence, Finding, Outcome, RowResult, Severity
from .preview import write_previews
from .template_fill import fill
from .validators import EJARI_FEE_ONLINE_AED, EJARI_FEE_TRUSTEE_AED, housing_fee_annual, validate


def _outcome(findings: list[Finding], approved: set[str]) -> Outcome:
    if any(f.severity in (Severity.BLOCKER, Severity.FAIL) for f in findings):
        return Outcome.FAIL
    pending = [f for f in findings
               if f.severity == Severity.NEEDS_HUMAN and f.rule_id not in approved]
    return Outcome.NEEDS_HUMAN if pending else Outcome.PASS


def detect_duplicates(records: list[ContractRecord]) -> dict[int, list[str]]:
    """DEDUP-01 within batch: same tenant key + overlapping period, or same
    contract_ref repeated."""
    dups: dict[int, list[str]] = {}
    seen_ref: dict[str, int] = {}
    seen_tenant_unit: dict[tuple[str, str, str], int] = {}
    for r in records:
        if r.contract_ref:
            if r.contract_ref in seen_ref:
                dups.setdefault(r.sn, []).append(
                    f"DEDUP-01 duplicate Contract Reference Number (row {seen_ref[r.contract_ref]})")
            seen_ref[r.contract_ref] = r.sn
        ident = r.emirates_id or r.passport_no or r.tenant_name_en
        if ident and r.property_ref:
            tkey = (ident.lower(), r.property_ref.lower(), r.start_date)
            if tkey in seen_tenant_unit:
                dups.setdefault(r.sn, []).append(
                    f"DEDUP-01 same tenant+unit+start as row {seen_tenant_unit[tkey]}")
            seen_tenant_unit[tkey] = r.sn
    return dups


def run_batch(records: list[ContractRecord], outdir: Path, *,
              today: date | None = None,
              approvals: dict[str, list[str]] | None = None,
              skip_finished: bool = True) -> list[RowResult]:
    today = today or date.today()
    approvals = approvals or {}
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    ledger_path = outdir / "ledger.json"
    ledger: dict[str, dict[str, object]] = (
        json.loads(ledger_path.read_text(encoding="utf-8")) if ledger_path.exists() else {})

    batch_dups = detect_duplicates(records)
    results: list[RowResult] = []
    for r in records:
        approved = set(approvals.get(r.key(), []))
        findings = validate(r, today=today)
        if r.key() in ledger and skip_finished and ledger[r.key()].get("exported"):
            findings.append(Finding("RESUME-01", Severity.INFO,
                                    "row already exported in a previous batch; skipped",
                                    []))
        for msg in batch_dups.get(r.sn, []):
            findings.append(Finding("DEDUP-01", Severity.BLOCKER, msg,
                                    [Evidence("input_row", "SN", str(r.sn))]))
        out = _outcome([f for f in findings if f.severity != Severity.INFO], approved)
        results.append(RowResult(record=r, findings=findings, outcome=out,
                                 approved_rules=sorted(approved)))

    # DEDUP-02 against ledger history (keys exported in earlier batches)
    current_keys = {r.record.key() for r in results}
    for k in current_keys:
        prior = ledger.get(k)
        if prior and prior.get("exported"):
            for res in results:
                if res.record.key() == k:
                    res.findings.append(Finding(
                        "DEDUP-02", Severity.BLOCKER,
                        f"contract ref previously exported in batch {prior.get('batch')}", []))
                    res.outcome = Outcome.FAIL

    write_previews(results, outdir)

    report = outdir / "batch_report.csv"
    import csv
    with report.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["sn", "contract_ref", "tenant_name_en", "outcome", "exportable",
                    "findings", "evidence", "housing_fee_annual_aed",
                    "fee_online_aed", "fee_trustee_aed"])
        for res in results:
            ev = " ;; ".join(
                f"{fi.rule_id}:" + "|".join(f"{e.doc}.{e.field}={e.value}" for e in fi.evidence)
                for fi in res.findings)
            try:
                hf: float | str = housing_fee_annual(float(re.sub(
                    r"[,\sA-Za-z]|AED", "", res.record.rent_amount)))
            except ValueError:
                hf = ""
            w.writerow([res.record.sn, res.record.contract_ref, res.record.tenant_name_en,
                        res.outcome.value, res.exportable(),
                        ";".join(f"{fi.rule_id}/{fi.severity.value}" for fi in res.findings),
                        ev, hf, EJARI_FEE_ONLINE_AED, EJARI_FEE_TRUSTEE_AED])

    exportable = [res for res in results if res.exportable()
                  and not any(f.rule_id in ("RESUME-01",) for f in res.findings)]
    exported_xlsx = None
    if exportable:
        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        exported_xlsx = fill([res.record for res in exportable],
                             outdir / f"quick_ejari_new_{stamp}.xlsx")
        for res in exportable:
            ledger[res.record.key()] = {
                "exported": True,
                "batch": exported_xlsx.name,
                "at": datetime.now(UTC).isoformat(timespec="seconds"),
                "outcome": res.outcome.value,
            }
        ledger_path.write_text(json.dumps(ledger, ensure_ascii=False, indent=1),
                               encoding="utf-8")
    return results
