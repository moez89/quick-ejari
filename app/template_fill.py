"""Fill the official DLD 'Ejari Tenancy Contract - Bulk Template (New)' layout.

Column order/layout mirrors create_contract_template-v2.xls Sheet1
(docs/SPEC-ejari-template.md section 3): title row 3, section groups row 4,
Arabic headers row 5, English headers row 6, data from row 7.
Output is .xlsx; if the live importer requires legacy .xls, convert on save
(openpyxl cannot write .xls; flagged UNVERIFIED in SPEC section 8).
"""

from __future__ import annotations

from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font

from .lookups import lookups
from .model import ContractRecord

# (english, arabic, group, record_attr, is_date, is_number)
COLUMNS: list[tuple[str, str, str, str, bool, bool]] = [
    ("SN", "م", "", "sn", False, True),
    ("Owner No.", "رقم المالك", "Owner Information", "owner_no", False, False),
    ("Property Rent Approval Number", "رقم موافقة ", "Property Information",
     "property_rent_approval_no", False, False),
    ("Property Reference Number", "رقم العقار المرجعي", "Property Information",
     "property_ref", False, False),
    ("Tenant Name (EN)", "إسم المستأجر انجليزي", "Tenant Information",
     "tenant_name_en", False, False),
    ("Tenant Name (AR)", "إسم المستأجر بالعربية", "Tenant Information",
     "tenant_name_ar", False, False),
    ("Tenant Number", "رقم المستأجر", "Tenant Information", "tenant_no", False, False),
    ("Nationality", "الجنسيه", "Tenant Information", "nationality", False, False),
    ("Nationality Code", "رمز الجنسيه", "Tenant Information", "nationality_code", False, True),
    ("Passport No", "رقم الجواز", "Tenant Information", "passport_no", False, False),
    (" Emirates ID", "رقم الهويه ", "Tenant Information", "emirates_id", False, False),
    ("License Issuer", "مصدر الرخصة", "Tenant Information", "license_issuer", False, False),
    ("License Issuer Code", "رمز مصدر الرخصة", "Tenant Information", "_issuer_code", False, True),
    ("Trade.L.No", "رقم الرخصه التجاريه", "Tenant Information", "trade_lic_no", False, False),
    ("License State", "مرحلة إصدار الرخصة", "Tenant Information", "license_state", False, False),
    ("License State Code", "رمز مرحلة إصدار الرخصة", "Tenant Information", "_state_code", False, True),
    ("Mobile No", "رقم الموبايل", "Tenant Information", "mobile", False, False),
    ("Visa No", "رقم التأشيرة ", "Tenant Information", "visa_no", False, False),
    ("P.O. Box", "رقم الصندوق البريدي", "Tenant Information", "po_box", False, False),
    ("Email", "البريد الالكتروني", "Tenant Information", "email", False, False),
    ("Date of Birth", "تاريخ الميلاد", "Tenant Information", "dob", True, False),
    ("EID Expiry Date", "تاريخ أنتهاء الهوية", "Tenant Information", "eid_expiry", True, False),
    ("Start Date", "بداية العقد", "Tenancy Contract Information", "start_date", True, False),
    ("End Date", "نهاية العقد", "Tenancy Contract Information", "end_date", True, False),
    ("Grace Starting Date", "تاريخ بداية فترة السماح", "Tenancy Contract Information",
     "grace_start", True, False),
    ("Grace Ending Date", "تاريخ نهاية فترة السماح", "Tenancy Contract Information",
     "grace_end", True, False),
    ("Count of Payments", "عدد الدفعات", "Tenancy Contract Information",
     "count_of_payments", False, True),
    ("Rent Amount", "القيمة الإيجاريه", "Tenancy Contract Information",
     "rent_amount", False, True),
    (" Contract Reference Number", "رقم العقد المرجعي", "Tenancy Contract Information",
     "contract_ref", False, False),
    (" Shell and Core Properties  (Yes/No)", "عقار غير مكتمل التشطيب؟",
     "Tenancy Contract Information", "_shell_core", False, True),
    ("Code", "الشفرة", "Tenancy Contract Information", "_code", False, False),
    ("Move-In Date", "تاريخ الإنتقال الى العقار", "DEWA Information", "move_in", True, False),
    ("Move-Out Date", "تاريخ الإنتقال الى العقار", "DEWA Information", "move_out", True, False),
    ("Move-Out Contract Number", "رقم العقد المرجعي", "DEWA Information",
     "move_out_contract", False, False),
]

DATE_FMT = "DD-MMM-YY"  # official sample: "Enter start date in dd-mmm-YY Format"


def _parse_date(v: str) -> date | None:
    v = (v or "").strip()
    for fmt in ("%Y-%m-%d", "%d-%b-%y", "%d-%b-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(v, fmt).date()
        except ValueError:
            continue
    return None


def _derived(rec: ContractRecord, attr: str) -> object:
    lk = lookups()
    if attr == "_issuer_code":
        return lk["license_issuers"].get(rec.license_issuer, "")
    if attr == "nationality_code" and not rec.nationality_code:
        return lk["nationality_codes"].get(rec.nationality, "")
    if attr == "_state_code":
        return lk["license_states"].get(rec.license_state, "")
    if attr == "_shell_core":
        v = (rec.shell_core or "").strip().lower()
        return {"yes": 1, "no": 0}.get(v, "")
    if attr == "_code":
        return ""
    return getattr(rec, attr)


def fill(records: list[ContractRecord], out_path: Path | str) -> Path:
    wb = Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    ws.cell(row=3, column=1, value="بيانات عقود الإيجار  Tenancy Contract Details")
    ws.cell(row=3, column=1).font = Font(bold=True)
    groups: dict[str, int] = {}
    for idx, (en, ar, group, *_rest) in enumerate(COLUMNS, start=1):
        if group:
            groups.setdefault(group, idx)
            ws.cell(row=4, column=idx, value=group)
        ws.cell(row=5, column=idx, value=ar)
        c = ws.cell(row=6, column=idx, value=en)
        c.font = Font(bold=True)
    row = 7
    for rec in records:
        for idx, (_en, _ar, _g, attr, is_date, is_num) in enumerate(COLUMNS, start=1):
            val = _derived(rec, attr)
            if is_date:
                d = _parse_date(str(val))
                if d:
                    cell = ws.cell(row=row, column=idx, value=d)
                    cell.number_format = DATE_FMT
                else:
                    ws.cell(row=row, column=idx, value=val or "")
            elif is_num and str(val) not in ("", "None"):
                sv = str(val)
                try:
                    ws.cell(row=row, column=idx,
                            value=float(sv) if "." in sv else int(float(sv)))
                except ValueError:
                    ws.cell(row=row, column=idx, value=val)
            else:
                ws.cell(row=row, column=idx, value=val if val != "" else None)
        row += 1
    p = Path(out_path)
    wb.save(p)
    return p
