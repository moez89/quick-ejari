"""Per-contract HTML preview overlaying merged values on the unified
tenancy-contract layout (own reconstruction of the DLD form, not a
redistributed government PDF). Mismatches highlighted, severity chips shown.
"""

from __future__ import annotations

import html
from pathlib import Path

from .model import ContractRecord, RowResult, Severity

_SEV_CLASS = {
    Severity.BLOCKER: "sev-blocker",
    Severity.FAIL: "sev-fail",
    Severity.NEEDS_HUMAN: "sev-human",
    Severity.WARN: "sev-warn",
    Severity.INFO: "sev-info",
}

_CSS = """
body{font-family:Segoe UI,Arial,sans-serif;margin:24px;background:#f6f6f4;color:#1a1a1a}
.form{max-width:860px;background:#fff;border:1px solid #c9a227;padding:28px}
h1{font-size:20px;border-bottom:3px solid #c9a227;padding-bottom:8px}
h2{font-size:15px;margin:20px 0 6px;color:#7a5c00;text-transform:uppercase}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px}
.f{padding:6px 8px;border:1px solid #ddd;border-radius:4px;background:#fafafa}
.f .k{font-size:11px;color:#666;display:block}
.f .v{font-size:14px;font-weight:600}
.flag-BLOCKER,.flag-FAIL{border-color:#b3261e;background:#fdecea}
.flag-NEEDS_HUMAN{border-color:#c9a227;background:#fdf6e3}
.flag-WARN{border-color:#8a6d3b;background:#fff8e1}
.chips{margin:12px 0}
.chip{display:inline-block;margin:3px;padding:4px 8px;border-radius:10px;font-size:12px;color:#fff}
.sev-blocker{background:#b3261e}.sev-fail{background:#c62828}.sev-human{background:#c9a227}
.sev-warn{background:#8a6d3b}.sev-info{background:#546e7a}
.ev{font-size:12px;color:#444;margin:2px 0 8px;padding-left:10px;border-left:3px solid #ddd}
.ev b{color:#111}
.approved{background:#e8f5e9;border-color:#2e7d32}
.summary{font-size:13px;color:#555}
a{color:#7a5c00}
"""


def _esc(v: object) -> str:
    return html.escape(str(v)) if v not in (None, "") else "&mdash;"


def _section(title: str, fields: list[tuple[str, str, str, set[str]]]) -> str:
    parts = [f"<h2>{_esc(title)}</h2><div class='grid'>"]
    for label, value, flag, _ in fields:
        cls = f" flag-{flag}" if flag else ""
        parts.append(f"<div class='f{cls}'><span class='k'>{_esc(label)}</span>"
                     f"<span class='v'>{_esc(value)}</span></div>")
    parts.append("</div>")
    return "".join(parts)


def render_contract(rec: ContractRecord, result: RowResult) -> str:
    approved = set(result.approved_rules)
    flagged: dict[str, str] = {}
    ev_lines: list[str] = []
    chips: list[str] = []
    for f in result.findings:
        cls = _SEV_CLASS[f.severity]
        mark = " &#10003;" if f.rule_id in approved else ""
        chips.append(f"<span class='chip {cls}'>{_esc(f.rule_id)} {_esc(f.severity.value)}{mark}</span>")
        evs = " &rarr; ".join(
            f"<b>{_esc(e.doc)}.{_esc(e.field)}</b>={_esc(e.value)}" for e in f.evidence)
        note = f" | llm: {_esc(f.llm_note)}" if f.llm_note else ""
        ev_lines.append(
            f"<div class='ev{' approved' if f.rule_id in approved else ''}'>"
            f"{_esc(f.rule_id)} [{_esc(f.severity.value)}] {_esc(f.message)}<br>{evs}{note}</div>")
        for e in f.evidence:
            if e.doc != "input_row" or f.severity.value not in flagged:
                flagged.setdefault(f"{e.doc}.{e.field}", f.severity.value)

    def val(attr: str, doc_field: str | None = None) -> str:
        raw = getattr(rec, attr, "")
        if raw:
            return str(raw)
        if doc_field:
            d, fld = doc_field.split(".", 1)
            return rec.docs.get(d, {}).get(fld, "") or ""
        return ""

    tenant_flags = next((v for k, v in flagged.items() if k.startswith(("passport.Name", "visa.Name",
                        "emirates_id.Name", "contract.Tenant"))) , "")
    fields_tenant: list[tuple[str, str, str, set[str]]] = [
        ("Tenant Name (EN)", val("tenant_name_en"), tenant_flags, set()),
        ("Tenant Name (AR)", val("tenant_name_ar"), "", set()),
        ("Emirates ID", val("emirates_id"), flagged.get("input_row.Emirates ID", ""), set()),
        ("Passport No", val("passport_no"), flagged.get("passport.Passport No", ""), set()),
        ("Nationality", val("nationality"), flagged.get("input_row.Nationality", ""), set()),
        ("Date of Birth", val("dob"), flagged.get("contract.DOB", ""), set()),
        ("Mobile No", val("mobile"), flagged.get("input_row.Mobile No", ""), set()),
        ("Email", val("email"), flagged.get("input_row.Email", ""), set()),
        ("Visa No", val("visa_no"), "", set()),
        ("Trade Licence No", val("trade_lic_no"), "", set()),
    ]
    fields_owner: list[tuple[str, str, str, set[str]]] = [
        ("Owner No.", val("owner_no"), flagged.get("input_row.Owner No", ""), set()),
        ("Owner/Company Trade Lic (row)", val("trade_lic_no"), "", set()),
        ("Building Name", val("building_name"), "", set()),
        ("Location", val("location"), "", set()),
    ]
    fields_prop: list[tuple[str, str, str, set[str]]] = [
        ("Property Usage", val("property_usage"), flagged.get("input_row.Property Usage", ""), set()),
        ("Plot No / Land No", val("plot_no"), flagged.get("input_row.Plot No", ""), set()),
        ("DEWA Premises No", val("dewa_premises_no"), flagged.get("input_row.DEWA Premises No", ""), set()),
        ("Property Ref No", val("property_ref"), "", set()),
    ]
    fields_contract: list[tuple[str, str, str, set[str]]] = [
        ("Start Date", val("start_date"), flagged.get("input_row.Start Date", ""), set()),
        ("End Date", val("end_date"), flagged.get("input_row.End Date", ""), set()),
        ("Annual Rent (AED)", val("rent_amount"), flagged.get("input_row.Rent Amount", ""), set()),
        ("Contract Value (form)", val("contract_value"), flagged.get("contract.Contract Value", ""), set()),
        ("Count of Payments", val("count_of_payments"), flagged.get("input_row.Count of Payments", ""), set()),
        ("Security Deposit", val("security_deposit"), flagged.get("contract.Security Deposit", ""), set()),
        ("Mode of Payment", val("payment_mode"), flagged.get("contract.Mode of Payment", ""), set()),
        ("Contract Ref (PMS)", val("contract_ref"), "", set()),
        ("Grace Start / End", f"{val('grace_start')} / {val('grace_end')}", "", set()),
        ("Shell and Core", val("shell_core"), "", set()),
    ]
    body = [
        f"<div class='form'><h1>Dubai Unified Tenancy Contract &mdash; preview "
        f"row {_esc(rec.sn)} &mdash; {_esc(rec.tenant_name_en)}</h1>",
        f"<p class='summary'>Outcome: <b>{_esc(result.outcome.value)}</b> &middot; "
        f"exportable: <b>{result.exportable()}</b> &middot; findings: {len(result.findings)}</p>",
        _section("Owner / Lessor Information", fields_owner),
        _section("Tenant Information", fields_tenant),
        _section("Property Information", fields_prop),
        _section("Contract Information", fields_contract),
        f"<div class='chips'>{''.join(chips)}</div>",
        *ev_lines,
        "</div>",
    ]
    return ("<!doctype html><meta charset='utf-8'><title>Ejari preview "
            f"{_esc(rec.contract_ref or rec.sn)}</title><style>{_CSS}</style>"
            + "".join(body))


def render_index(results: list[RowResult], outdir: Path) -> str:
    rows = []
    for r in results:
        cls = {"pass": "sev-info", "needs_human": "sev-human", "fail": "sev-fail"}[r.outcome.value]
        rows.append(
            f"<tr><td>{_esc(r.record.sn)}</td>"
            f"<td><a href='contract_{_esc(r.record.sn)}.html'>{_esc(r.record.tenant_name_en)}</a></td>"
            f"<td>{_esc(r.record.contract_ref)}</td>"
            f"<td><span class='chip {cls}'>{_esc(r.outcome.value)}</span></td>"
            f"<td>{len(r.findings)}</td><td>{'YES' if r.exportable() else 'no'}</td></tr>")
    return ("<!doctype html><meta charset='utf-8'><title>Ejari batch report</title>"
            f"<style>{_CSS}table{{border-collapse:collapse;background:#fff}}td,th{{border:1px solid #ccc;"
            "padding:6px 10px;font-size:13px}}</style><h1>Ejari bulk batch &mdash; contract index</h1>"
            "<table><tr><th>SN</th><th>Tenant</th><th>Contract ref</th><th>Outcome</th>"
            f"<th>Findings</th><th>Exportable</th></tr>{''.join(rows)}</table>")


def write_previews(results: list[RowResult], outdir: Path) -> list[Path]:
    outdir.mkdir(parents=True, exist_ok=True)
    paths = []
    for r in results:
        p = outdir / f"contract_{r.record.sn}.html"
        p.write_text(render_contract(r.record, r), encoding="utf-8")
        paths.append(p)
    idx = outdir / "index.html"
    idx.write_text(render_index(results, outdir), encoding="utf-8")
    paths.append(idx)
    return paths
