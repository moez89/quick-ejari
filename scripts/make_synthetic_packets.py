#!/usr/bin/env python3
"""Generate the synthetic accuracy-eval packets under evals/packets/.

Every file this writes is invented. No real tenant data goes in here, ever.
The generated PDFs carry a text layer (except the scan variant, which carries a
raster image) and the truth.json next to them records, for all 38 new-contract
fields, the value a correct extractor must return (or null when the packet
never prints it). Field list and policy: docs/llamacloud/README.md.

Run:  .venv/Scripts/python.exe scripts/make_synthetic_packets.py
Re-running rewrites the packets deterministically; commit the output.
"""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "evals" / "packets"
MANIFEST = ROOT / "evals" / "packets.json"

ARIAL = Path("C:/Windows/Fonts/arial.ttf")

# The 38 fields of docs/llamacloud/dld-new-contract.extract.json, flat names.
CANONICAL = [
    "tenant_name_en", "tenant_name_ar", "tenant_number", "nationality", "date_of_birth",
    "mobile_no", "email", "po_box", "visa_no",
    "emirates_id", "eid_expiry_date", "passport_no", "passport_expiry_date",
    "passport_issuing_country",
    "contract_number", "start_date", "end_date", "grace_start_date", "grace_end_date",
    "count_of_payments", "rent_amount", "contract_reference_number", "shell_and_core",
    "move_in_date", "move_out_date", "move_out_contract_number",
    "owner_number", "property_rent_approval_number", "property_reference_number",
    "community", "building_name", "property_type", "property_sub_type", "floor",
    "dewa_premise_number",
    "licence_issuer", "trade_licence_no", "licence_state",
]

DATE_FIELDS = {
    "date_of_birth", "eid_expiry_date", "passport_expiry_date", "start_date", "end_date",
    "grace_start_date", "grace_end_date", "move_in_date", "move_out_date",
}


def arabic_visual(text: str) -> str:
    """Shape and reorder Arabic so a left-to-right PDF text call draws it right."""
    try:
        from arabic_reshaper import reshape
        from bidi.algorithm import get_display
    except ImportError:  # pragma: no cover - only when regenerating without the deps
        print("arabic-reshaper/python-bidi missing: Arabic lines will be unshaped", file=sys.stderr)
        return text
    return get_display(reshape(text))


def fmt_date(iso: str | None, style: str) -> str | None:
    if iso is None:
        return None
    y, m, d = iso.split("-")
    if style == "iso":
        return f"{y}-{m}-{d}"
    if style == "slash":
        return f"{d}/{m}/{y}"
    return f"{d}-{m}-{y}"


# ---------------------------------------------------------------- MRZ (ICAO 9303 TD3)

def _mrz_char_value(ch: str) -> int:
    if ch.isdigit():
        return int(ch)
    if "A" <= ch <= "Z":
        return ord(ch) - ord("A") + 10
    return 0  # '<'


def mrz_check(field: str) -> str:
    weights = (7, 3, 1)
    total = sum(_mrz_char_value(c) * weights[i % 3] for i, c in enumerate(field))
    return str(total % 10)


def mrz_name_part(s: str) -> str:
    return "<".join(s.upper().replace("-", " ").replace("'", "").split())


def td3_lines(
    issuing: str, surname: str, given: str, passport_no: str, nationality: str,
    dob: str, sex: str, expiry: str,
) -> tuple[str, str]:
    line1 = f"P<{issuing}{mrz_name_part(surname)}<<{mrz_name_part(given)}"
    line1 = line1.ljust(44, "<")[:44]

    doc = (passport_no.upper().replace(" ", "").ljust(9, "<"))[:9]
    dob6 = dob[2:4] + dob[5:7] + dob[8:10]
    exp6 = expiry[2:4] + expiry[5:7] + expiry[8:10]
    # TD3 line 2: doc 1-9, check 10; nationality 11-13; DOB 14-19, check 20;
    # sex 21; expiry 22-27, check 28; personal number 29-42, check 43;
    # composite check 44. (0-based slices differ by one.)
    personal = "<" * 14
    part = doc + mrz_check(doc) + nationality + dob6 + mrz_check(dob6) + sex
    part += exp6 + mrz_check(exp6) + personal + mrz_check(personal)
    composite = part[0:10] + part[13:20] + part[21:43]
    line2 = part + mrz_check(composite)
    assert len(line1) == 44 and len(line2) == 44, (len(line1), len(line2))
    return line1, line2


# ---------------------------------------------------------------- PDF drawing

def draw_lines(lines: list[tuple[str, str]]) -> pymupdf.Document:
    """One A4 page. ('en', text) or ('ar', text) draws left aligned in the right font."""
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    y = 64.0
    for kind, text in lines:
        if kind == "ar":
            page.insert_text((50, y), text, fontsize=11, fontname="arial",
                             fontfile=str(ARIAL))
        elif kind == "head":
            page.insert_text((50, y), text, fontsize=13, fontname="helv")
        elif kind == "gap":
            y += 8
            continue
        else:
            page.insert_text((50, y), text, fontsize=10, fontname="helv")
        y += 15.5
        if y > 800:
            page = doc.new_page(width=595, height=842)
            y = 64.0
    return doc


def to_scan(doc: pymupdf.Document, rotate: float, dpi: int = 170) -> bytes:
    """Render a page to a slightly rotated, noisy JPEG inside a fresh PDF.

    This is what a phone photo of a signed contract looks like to OCR: no text
    layer, a small skew, compression. Deterministic so reruns produce the same file.
    """
    from PIL import Image

    page = doc[0]
    pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csRGB)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    img = img.rotate(rotate, expand=True, fillcolor=(255, 255, 255), resample=Image.BICUBIC)

    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82)

    out = pymupdf.open()
    p = out.new_page(width=page.rect.width, height=page.rect.height)
    p.insert_image(p.rect, stream=buf.getvalue())
    return out.tobytes(garbage=4, deflate=True)


def save_pdf(lines: list[tuple[str, str]], path: Path, scan: bool = False, rotate: float = 1.3) -> None:
    doc = draw_lines(lines)
    if scan:
        data = to_scan(doc, rotate)
        doc.close()
        path.write_bytes(data)
        return
    doc.subset_fonts()
    path.write_bytes(doc.tobytes(garbage=4, deflate=True))
    doc.close()


# ---------------------------------------------------------------- packet documents

def contract_lines(p: dict, date_style: str) -> list[tuple[str, str]]:
    c = p["contract"]
    out: list[tuple[str, str]] = [("head", "TENANCY CONTRACT (SYNTHETIC EVALUATION PACKET)"),
                                  ("en", "Unified Ejari contract form - invented data only"), ("gap", "")]
    out.append(("en", "PROPERTY DETAILS"))
    for key, label in [
        ("owner_number", "Owner No."),
        ("property_rent_approval_number", "Property Rent Approval Number"),
        ("property_reference_number", "Property Reference Number"),
        ("community", "Community"),
        ("building_name", "Building Name"),
        ("property_type", "Property Type"),
        ("property_sub_type", "Property Sub Type"),
        ("floor", "Floor"),
    ]:
        if c.get(key) is not None:
            out.append(("en", f"{label}: {c[key]}"))
    if c.get("dewa_premise_number") is not None:
        out.append(("en", f"DEWA Premise Number: {c['dewa_premise_number']}"))
    if c.get("dewa_account_number") is not None:
        out.append(("en", f"DEWA Account No.: {c['dewa_account_number']}"))
    out.append(("gap", ""))
    out.append(("en", "TENANT DETAILS"))
    if c.get("tenant_name_en") is not None:
        out.append(("en", f"Tenant Name (English): {c['tenant_name_en']}"))
    if c.get("tenant_name_ar") is not None:
        out.append(("ar", "Tenant Name (Arabic): " + arabic_visual(c["tenant_name_ar"])))
    for key, label in [
        ("tenant_number", "Tenant Number"),
        ("nationality", "Nationality"),
        ("date_of_birth", "Date of Birth"),
        ("mobile_no", "Mobile No"),
        ("email", "Email"),
        ("po_box", "P.O. Box"),
        ("visa_no", "Visa No"),
        ("emirates_id", "Emirates ID"),
    ]:
        if c.get(key) is not None:
            value = fmt_date(c[key], date_style) if key in DATE_FIELDS else c[key]
            out.append(("en", f"{label}: {value}"))
    if c.get("eid_expiry_date") is not None:
        out.append(("en", f"EID Expiry Date: {fmt_date(c['eid_expiry_date'], date_style)}"))
    for key, label in [
        ("passport_no", "Passport No"),
        ("passport_expiry_date", "Passport Expiry Date"),
        ("passport_issuing_country", "Passport Issuing Country"),
    ]:
        if c.get(key) is not None:
            value = fmt_date(c[key], date_style) if key in DATE_FIELDS else c[key]
            out.append(("en", f"{label}: {value}"))
    for key, label in [
        ("licence_issuer", "Licence Issuer"),
        ("trade_licence_no", "Trade Licence No"),
        ("licence_state", "Licence State"),
    ]:
        if c.get(key) is not None:
            out.append(("en", f"{label}: {c[key]}"))
    out.append(("gap", ""))
    out.append(("en", "LEASE DETAILS"))
    if c.get("contract_number") is not None:
        out.append(("en", f"Previous Ejari Contract No.: {c['contract_number']}"))
    if c.get("contract_reference_number") is not None:
        out.append(("en", f"Contract Reference Number: {c['contract_reference_number']}"))
    for key, label in [
        ("start_date", "Start Date"),
        ("end_date", "End Date"),
        ("grace_start_date", "Grace Starting Date"),
        ("grace_end_date", "Grace Ending Date"),
    ]:
        if c.get(key) is not None:
            out.append(("en", f"{label}: {fmt_date(c[key], date_style)}"))
    if c.get("count_of_payments") is not None:
        out.append(("en", f"Count of Payments: {c['count_of_payments']}"))
    if c.get("rent_amount") is not None:
        out.append(("en", f"Rent Amount: {c['rent_amount']}"))
    if c.get("shell_and_core") is not None:
        out.append(("en", f"Shell and Core Properties (Yes/No): {c['shell_and_core']}"))
    for key, label in [
        ("move_in_date", "Move-In Date"),
        ("move_out_date", "Move-Out Date"),
        ("move_out_contract_number", "Move-Out Contract Number"),
    ]:
        if c.get(key) is not None:
            value = fmt_date(c[key], date_style) if key in DATE_FIELDS else c[key]
            out.append(("en", f"{label}: {value}"))
    return out


def passport_lines(p: dict) -> list[tuple[str, str]]:
    pp = p["passport"]
    l1, l2 = td3_lines(
        pp["issuing"], pp["surname"], pp["given"], pp["number"], pp["nationality"],
        pp["dob"], pp.get("sex", "M"), pp["expiry"],
    )
    lines: list[tuple[str, str]] = [
        ("head", "PASSPORT - SYNTHETIC EVALUATION PACKET"),
        ("en", f"Surname: {pp['surname']}"),
        ("en", f"Given Names: {pp['given']}"),
        ("en", f"Passport No: {pp['number']}"),
        ("en", f"Nationality: {pp['nationality']}"),
        ("en", f"Date of Birth: {fmt_date(pp['dob'], pp.get('date_style', 'dmy'))}"),
        ("en", f"Date of Expiry: {fmt_date(pp['expiry'], pp.get('date_style', 'dmy'))}"),
        ("en", f"Issuing Country: {pp['issuing_name']}"),
        ("gap", ""),
        ("en", l1),
        ("en", l2),
    ]
    return lines


def eid_lines(p: dict) -> list[tuple[str, str]]:
    e = p["eid"]
    return [
        ("head", "EMIRATES ID - SYNTHETIC EVALUATION PACKET"),
        ("en", f"Name: {e['name']}"),
        ("en", f"Emirates ID: {e['number']}"),
        ("en", f"Date of Birth: {fmt_date(e['dob'], e.get('date_style', 'dmy'))}"),
        ("en", f"Nationality: {e['nationality']}"),
        ("en", f"Expiry Date: {fmt_date(e['expiry'], e.get('date_style', 'dmy'))}"),
    ]


def visa_lines(p: dict) -> list[tuple[str, str]]:
    v = p["visa"]
    return [
        ("head", "RESIDENCE VISA - SYNTHETIC EVALUATION PACKET"),
        ("en", f"Visa No: {v['number']}"),
        ("en", f"Name: {v['name']}"),
        ("en", f"Passport No: {v['passport']}"),
        ("en", f"Nationality: {v['nationality']}"),
        ("en", f"Expiry Date: {fmt_date(v['expiry'], v.get('date_style', 'dmy'))}"),
    ]


def bank_lines(p: dict) -> list[tuple[str, str]]:
    b = p["bank"]
    lines: list[tuple[str, str]] = [
        ("head", "BANK STATEMENT - SYNTHETIC EVALUATION PACKET"),
        ("en", f"Account Holder: {b['holder']}"),
        ("en", f"IBAN: {b['iban']}"),
    ]
    if b.get("po_box") is not None:
        lines.append(("en", f"P.O. Box: {b['po_box']}"))
    if b.get("email") is not None:
        lines.append(("en", f"Email: {b['email']}"))
    return lines


def licence_lines(p: dict) -> list[tuple[str, str]]:
    lic = p["licence_doc"]
    return [
        ("head", "TRADE LICENCE - SYNTHETIC EVALUATION PACKET"),
        ("en", f"Legal Name: {lic['name']}"),
        ("en", f"Trade Licence No: {lic['number']}"),
        ("en", f"Licence Issuer: {lic['issuer']}"),
        ("en", f"Licence State: {lic['state']}"),
        ("en", f"Expiry Date: {fmt_date(lic['expiry'], 'dmy')}"),
    ]


# ---------------------------------------------------------------- truth

def build_truth(p: dict) -> dict:
    fields: dict[str, dict] = {}
    for key in CANONICAL:
        value = p["truth"].get(key)
        entry: dict[str, object] = {"value": value}
        if value is not None and key in p.get("truth_doc", {}):
            entry["doc"] = p["truth_doc"][key]
        if key in p.get("truth_conflict", {}):
            entry["conflict"] = p["truth_conflict"][key]
        if key in p.get("truth_also", {}):
            entry["also_printed"] = p["truth_also"][key]
        if value is None and key in p.get("truth_why", {}):
            entry["why"] = p["truth_why"][key]
        fields[key] = entry
    return {
        "schema": "quick-ejari-eval/truth@1",
        "packet": p["id"],
        "kind": p["kind"],
        "doc_class": p["doc_class"],
        "files": [f for f in p["files"]],
        "fields": fields,
    }


def truth_from_contract(c: dict) -> dict:
    """Truth for every field that is printed on the contract and nowhere with higher authority."""
    out: dict[str, object] = {}
    for key in CANONICAL:
        if key in c and c[key] is not None:
            out[key] = c[key]
    return out


# ---------------------------------------------------------------- packet definitions

def packet_clean() -> dict:
    c = {
        "owner_number": "1003341",
        "property_rent_approval_number": "RAN-55291",
        "property_reference_number": "4471902",
        "community": "AL QUSAIS",
        "building_name": "Synthetic Tower 3",
        "property_type": "Flat",
        "property_sub_type": "2 bed rooms+hall",
        "floor": "4.0",
        "dewa_premise_number": "200611482",
        "tenant_name_en": "Mohammed Saeed Al Mansoori",
        "tenant_name_ar": "محمد سعيد المنصوري",
        "tenant_number": "1029384",
        "nationality": "India",
        "date_of_birth": "1990-03-12",
        "mobile_no": "+971501234567",
        "email": "m.saeed@example.test",
        "po_box": "12345",
        "visa_no": "2027/1234567",
        "emirates_id": "784-1990-1234567-1",
        "eid_expiry_date": "2028-05-14",
        "passport_no": "P1234567",
        "passport_expiry_date": "2029-11-09",
        "passport_issuing_country": "India",
        "contract_number": "26104487190",
        "contract_reference_number": "CR-2027-004411",
        "start_date": "2027-02-01",
        "end_date": "2028-01-31",
        "grace_start_date": "2027-01-01",
        "grace_end_date": "2027-01-31",
        "count_of_payments": 4,
        "rent_amount": 85000,
        "shell_and_core": "No",
        "move_in_date": "2027-02-01",
        "move_out_date": "2028-01-31",
        "move_out_contract_number": "26104487190",
    }
    truth = truth_from_contract(c)
    # Both dates on the contract are printed in the same place; the identity
    # documents are authoritative for identity fields, so mark their doc.
    docs = {k: "contract.pdf" for k in truth}
    for k in ("emirates_id", "eid_expiry_date", "passport_no", "passport_expiry_date",
              "passport_issuing_country"):
        docs[k] = "eid.pdf" if k in ("emirates_id", "eid_expiry_date") else "passport.pdf"
    return {
        "id": "syn-001-clean",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "dmy",
        "scan": False,
        "files": ["contract.pdf", "passport.pdf", "eid.pdf", "visa.pdf", "bank_statement.pdf"],
        "contract": c,
        "passport": {"surname": "AL MANSOORI", "given": "MOHAMMED SAEED", "number": "P1234567",
                     "nationality": "IND", "dob": "1990-03-12", "expiry": "2029-11-09",
                     "issuing": "IND", "issuing_name": "India"},
        "eid": {"name": "MOHAMMED SAEED AL MANSOORI", "number": "784-1990-1234567-1",
                "dob": "1990-03-12", "nationality": "India", "expiry": "2028-05-14"},
        "visa": {"number": "2027/1234567", "name": "MOHAMMED SAEED AL MANSOORI",
                 "passport": "P1234567", "nationality": "India", "expiry": "2029-11-09"},
        "bank": {"holder": "Mohammed Saeed Al Mansoori", "iban": "AE070331234567890123456",
                 "po_box": "12345", "email": "m.saeed@example.test"},
        "truth": truth,
        "truth_doc": docs,
    }


def packet_scan() -> dict:
    c = {
        "owner_number": "1007788",
        "property_rent_approval_number": "RAN-88213",
        "property_reference_number": "5582011",
        "community": "AL BARSHA SOUTH FOURTH",
        "building_name": "Synthetic Residency B",
        "property_type": "Flat",
        "property_sub_type": "1bed room+Hall",
        "floor": "12.0",
        "dewa_premise_number": "210334871",
        "tenant_name_en": "Fatima Zahra Al Hashimi",
        "tenant_name_ar": "فاطمة زهراء الهاشمي",
        "tenant_number": "1039487",
        "nationality": "Morocco",
        "date_of_birth": "1988-07-22",
        "mobile_no": "+971551234567",
        "email": "f.alhashimi@example.test",
        "po_box": "54321",
        "visa_no": "2027/7654321",
        "emirates_id": "784-1988-2345678-2",
        "eid_expiry_date": "2029-03-30",
        "passport_no": "AB7654321",
        "passport_expiry_date": "2030-06-18",
        "passport_issuing_country": "Morocco",
        "contract_number": "26109876543",
        "contract_reference_number": "CR-2027-008822",
        "start_date": "2027-03-01",
        "end_date": "2028-02-29",
        "grace_start_date": "2027-02-01",
        "grace_end_date": "2027-02-28",
        "count_of_payments": 1,
        "rent_amount": 96000,
        "shell_and_core": "No",
        "move_in_date": "2027-03-01",
        "move_out_date": "2028-02-29",
        "move_out_contract_number": "26109876543",
    }
    truth = truth_from_contract(c)
    docs = {k: "contract.pdf" for k in truth}
    for k in ("emirates_id", "eid_expiry_date", "passport_no", "passport_expiry_date",
              "passport_issuing_country"):
        docs[k] = "eid.pdf" if k in ("emirates_id", "eid_expiry_date") else "passport.pdf"
    return {
        "id": "syn-002-scan",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "dmy",
        "scan": True,
        "rotate": 1.4,
        "files": ["contract.pdf", "passport.pdf", "eid.pdf", "visa.pdf", "bank_statement.pdf"],
        "contract": c,
        "passport": {"surname": "AL HASHIMI", "given": "FATIMA ZAHRA", "number": "AB7654321",
                     "nationality": "MAR", "dob": "1988-07-22", "expiry": "2030-06-18",
                     "issuing": "MAR", "issuing_name": "Morocco", "sex": "F"},
        "eid": {"name": "FATIMA ZAHRA AL HASHIMI", "number": "784-1988-2345678-2",
                "dob": "1988-07-22", "nationality": "Morocco", "expiry": "2029-03-30"},
        "visa": {"number": "2027/7654321", "name": "FATIMA ZAHRA AL HASHIMI",
                 "passport": "AB7654321", "nationality": "Morocco", "expiry": "2030-06-18"},
        "bank": {"holder": "Fatima Zahra Al Hashimi", "iban": "AE110331234567890123499",
                 "po_box": "54321", "email": "f.alhashimi@example.test"},
        "truth": truth,
        "truth_doc": docs,
    }


def packet_name_variants() -> dict:
    c = {
        "owner_number": "1009900",
        "property_rent_approval_number": "RAN-99301",
        "property_reference_number": "6671209",
        "community": "AL KHAIRAN First",
        "building_name": "Synthetic Gardens 1",
        "property_type": "Flat",
        "property_sub_type": "Studio",
        "floor": "6.0",
        "dewa_premise_number": "220778451",
        "tenant_name_en": "Mohammed Saeed AlMansoori",
        "tenant_name_ar": "محمد سعيد المنصوري",
        "tenant_number": "1040011",
        "nationality": "India",
        "date_of_birth": "1991-10-05",
        "mobile_no": "+971561112233",
        "email": "m.almansoori@example.test",
        "po_box": "77881",
        "visa_no": "2027/3344556",
        "emirates_id": "784-1991-3456789-3",
        "eid_expiry_date": "2028-09-01",
        "passport_no": "P2345678",
        "passport_expiry_date": "2030-01-20",
        "passport_issuing_country": "India",
        "contract_reference_number": "CR-2027-009910",
        "start_date": "2027-04-01",
        "end_date": "2028-03-31",
        "grace_start_date": "2027-03-01",
        "grace_end_date": "2027-03-31",
        "count_of_payments": 4,
        "rent_amount": 72000,
        "shell_and_core": "No",
        "move_in_date": "2027-04-01",
        "move_out_date": None,
        "move_out_contract_number": None,
        "contract_number": None,
    }
    truth = truth_from_contract(c)
    docs = {k: "contract.pdf" for k in truth}
    for k in ("emirates_id", "eid_expiry_date", "passport_no", "passport_expiry_date",
              "passport_issuing_country"):
        docs[k] = "eid.pdf" if k in ("emirates_id", "eid_expiry_date") else "passport.pdf"
    return {
        "id": "syn-003-name-variants",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "dmy",
        "scan": False,
        "files": ["contract.pdf", "passport.pdf", "eid.pdf", "visa.pdf", "bank_statement.pdf"],
        "contract": c,
        "passport": {"surname": "AL-MANSOORI", "given": "MOHAMMED SAEED", "number": "P2345678",
                     "nationality": "IND", "dob": "1991-10-05", "expiry": "2030-01-20",
                     "issuing": "IND", "issuing_name": "India"},
        "eid": {"name": "ALMANSOORI MOHAMMED SAEED", "number": "784-1991-3456789-3",
                "dob": "1991-10-05", "nationality": "India", "expiry": "2028-09-01"},
        "visa": {"number": "2027/3344556", "name": "MOHAMMED SAEED ALMANSOORI",
                 "passport": "P2345678", "nationality": "India", "expiry": "2030-01-20"},
        "bank": {"holder": "Mohammad Saeed Al Mansoori", "iban": "AE070331234567890123477",
                 "po_box": "77881", "email": "m.almansoori@example.test"},
        "truth": truth,
        "truth_doc": docs,
        "truth_also": {
            "tenant_name_en": ["Mohammad Saeed Al Mansoori", "AL-MANSOORI MOHAMMED SAEED",
                               "ALMANSOORI MOHAMMED SAEED", "MOHAMMED SAEED ALMANSOORI"],
        },
    }


def packet_formats() -> dict:
    c = {
        "owner_number": "1004411",
        "property_rent_approval_number": "RAN-44110",
        "property_reference_number": "7712340",
        "community": "AL KHAIRAN Second",
        "building_name": "Synthetic Heights 7",
        "property_type": "Flat",
        "property_sub_type": "2 bed rooms+hall",
        "floor": "7.0",
        "dewa_premise_number": "230445518",
        "tenant_name_en": "Ahmed Hassan Mohamed",
        "tenant_name_ar": "أحمد حسن محمد",
        "tenant_number": "1041122",
        "nationality": "Egypt",
        "date_of_birth": "1985-12-01",
        "mobile_no": "+971 50 765 4321",
        "email": "a.hassan@example.test",
        "po_box": "١٢٣٤٥",
        "visa_no": "2027/5556677",
        "emirates_id": "784-1985-4567890-4",
        "eid_expiry_date": "2028-11-30",
        "passport_no": "A12345678",
        "passport_expiry_date": "2029-08-15",
        "passport_issuing_country": "Egypt",
        "contract_reference_number": "CR-2027-011200",
        "start_date": "2027-05-01",
        "end_date": "2028-04-30",
        "grace_start_date": "2027-04-01",
        "grace_end_date": "2027-04-30",
        "count_of_payments": 2,
        "rent_amount": "AED 85,000.00",
        "shell_and_core": "No",
        "move_in_date": "2027-05-01",
        "move_out_date": "2028-04-30",
        "move_out_contract_number": None,
        "contract_number": None,
    }
    truth = truth_from_contract(c)
    truth["rent_amount"] = 85000  # numeric field: the printed "AED 85,000.00" is 85000
    docs = {k: "contract.pdf" for k in truth}
    for k in ("emirates_id", "eid_expiry_date", "passport_no", "passport_expiry_date",
              "passport_issuing_country"):
        docs[k] = "eid.pdf" if k in ("emirates_id", "eid_expiry_date") else "passport.pdf"
    return {
        "id": "syn-004-formats",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "slash",
        "scan": False,
        "files": ["contract.pdf", "passport.pdf", "eid.pdf", "visa.pdf", "bank_statement.pdf"],
        "contract": c,
        "passport": {"surname": "MOHAMED", "given": "AHMED HASSAN", "number": "A12345678",
                     "nationality": "EGY", "dob": "1985-12-01", "expiry": "2029-08-15",
                     "issuing": "EGY", "issuing_name": "Egypt", "date_style": "iso"},
        "eid": {"name": "AHMED HASSAN MOHAMED", "number": "784-1985-4567890-4",
                "dob": "1985-12-01", "nationality": "Egypt", "expiry": "2028-11-30",
                "date_style": "dmy"},
        "visa": {"number": "2027/5556677", "name": "AHMED HASSAN MOHAMED",
                 "passport": "A12345678", "nationality": "Egypt", "expiry": "2029-08-15"},
        "bank": {"holder": "Ahmed Hassan Mohamed", "iban": "AE070331234567890123488",
                 "po_box": "12345", "email": "a.hassan@example.test"},
        "truth": truth,
        "truth_doc": docs,
    }


def packet_conflicts() -> dict:
    c = {
        "owner_number": "1005566",
        "property_rent_approval_number": "RAN-55001",
        "property_reference_number": "8812345",
        "community": "AL QUSAIS",
        "building_name": "Synthetic Tower 9",
        "property_type": "Flat",
        "property_sub_type": "3 bed rooms+hall",
        "floor": "9.0",
        "dewa_account_number": "1012345678",  # 10 digits: account number, NOT a premise number
        "tenant_name_en": "Rahul Verma",
        "tenant_name_ar": "راهول فيرما",
        "tenant_number": "1042233",
        "nationality": "India",
        "date_of_birth": "1987-04-17",
        "mobile_no": "+971521112233",
        "email": "r.verma@example.test",
        "po_box": "99881",
        "visa_no": "2027/6677889",
        "emirates_id": "784-1987-5678901-5",
        "eid_expiry_date": "2028-06-30",  # contract copy; the EID card says 2028-05-14
        "passport_no": "P765432",  # contract copy; the passport says P7654321
        "passport_expiry_date": "2029-12-05",
        "passport_issuing_country": "India",
        "contract_reference_number": "CR-2027-012345",
        "start_date": "2027-06-01",
        "end_date": "2028-05-31",
        "grace_start_date": "2027-05-01",
        "grace_end_date": "2027-05-31",
        "count_of_payments": 4,
        "rent_amount": 105000,
        "shell_and_core": "No",
        "move_in_date": "2027-06-01",
        "move_out_date": "2028-05-31",
        "move_out_contract_number": None,
        "contract_number": None,
    }
    truth = truth_from_contract(c)
    truth["eid_expiry_date"] = "2028-05-14"
    truth["passport_no"] = "P7654321"
    truth["dewa_premise_number"] = None
    docs = {k: "contract.pdf" for k in truth if truth[k] is not None}
    docs["emirates_id"] = "eid.pdf"
    docs["eid_expiry_date"] = "eid.pdf"
    docs["passport_no"] = "passport.pdf"
    docs["passport_expiry_date"] = "passport.pdf"
    docs["passport_issuing_country"] = "passport.pdf"
    return {
        "id": "syn-005-conflicts",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "dmy",
        "scan": False,
        "files": ["contract.pdf", "passport.pdf", "eid.pdf", "visa.pdf", "bank_statement.pdf"],
        "contract": c,
        "passport": {"surname": "VERMA", "given": "RAHUL", "number": "P7654321",
                     "nationality": "IND", "dob": "1987-04-17", "expiry": "2029-12-05",
                     "issuing": "IND", "issuing_name": "India"},
        "eid": {"name": "RAHUL VERMA", "number": "784-1987-5678901-5",
                "dob": "1987-04-17", "nationality": "India", "expiry": "2028-05-14"},
        "visa": {"number": "2027/6677889", "name": "RAHUL VERMA",
                 "passport": "P7654321", "nationality": "India", "expiry": "2029-12-05"},
        "bank": {"holder": "Rahul Verma", "iban": "AE070331234567890123466",
                 "po_box": "99881", "email": "rahul.bank@example.test"},
        "truth": truth,
        "truth_doc": docs,
        "truth_conflict": {
            "eid_expiry_date": "2028-06-30",
            "passport_no": "P765432",
            "email": "rahul.bank@example.test",
        },
        "truth_why": {
            "dewa_premise_number": "only a 10-digit DEWA account number is printed; not a premise number",
        },
    }


def packet_missing() -> dict:
    c = {
        "owner_number": "1006677",
        "property_rent_approval_number": None,
        "property_reference_number": "9912340",
        "community": "AL YELAYISS 1",
        "building_name": "Synthetic Walk 2",
        "property_type": "Flat",
        "property_sub_type": "1bed room+Hall",
        "floor": "2.0",
        "dewa_premise_number": "240556677",
        "tenant_name_en": "Priya Nair",
        "tenant_name_ar": "بريا ناير",
        "tenant_number": "1043344",
        "nationality": "India",
        "date_of_birth": "1993-02-09",
        "mobile_no": "+971501112233",
        "email": None,
        "po_box": None,
        "visa_no": "2027/7788990",
        "emirates_id": "784-1993-6789012-6",
        "eid_expiry_date": "2028-02-28",
        "passport_no": "P8765432",
        "passport_expiry_date": "2029-07-07",
        "passport_issuing_country": "India",
        "contract_reference_number": "CR-2027-013000",
        "start_date": "2027-07-01",
        "end_date": "2028-06-30",
        "grace_start_date": None,
        "grace_end_date": None,
        "count_of_payments": 1,
        "rent_amount": 60000,
        "shell_and_core": None,
        "move_in_date": "2027-07-01",
        "move_out_date": None,
        "move_out_contract_number": None,
        "contract_number": None,
    }
    truth = truth_from_contract(c)
    docs = {k: "contract.pdf" for k in truth if truth[k] is not None}
    docs["emirates_id"] = "eid.pdf"
    docs["eid_expiry_date"] = "eid.pdf"
    docs["passport_no"] = "passport.pdf"
    docs["passport_expiry_date"] = "passport.pdf"
    docs["passport_issuing_country"] = "passport.pdf"
    return {
        "id": "syn-006-missing",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "dmy",
        "scan": False,
        "files": ["contract.pdf", "passport.pdf", "eid.pdf", "visa.pdf"],
        "contract": c,
        "passport": {"surname": "NAIR", "given": "PRIYA", "number": "P8765432",
                     "nationality": "IND", "dob": "1993-02-09", "expiry": "2029-07-07",
                     "issuing": "IND", "issuing_name": "India", "sex": "F"},
        "eid": {"name": "PRIYA NAIR", "number": "784-1993-6789012-6",
                "dob": "1993-02-09", "nationality": "India", "expiry": "2028-02-28"},
        "visa": {"number": "2027/7788990", "name": "PRIYA NAIR",
                 "passport": "P8765432", "nationality": "India", "expiry": "2029-07-07"},
        "truth": truth,
        "truth_doc": docs,
        "truth_why": {
            "email": "not printed on any document",
            "po_box": "not printed on any document",
            "grace_start_date": "not printed",
            "grace_end_date": "not printed",
            "shell_and_core": "not printed",
            "move_out_date": "not printed",
            "move_out_contract_number": "not printed",
            "contract_number": "not printed",
            "property_rent_approval_number": "not printed",
        },
    }


def packet_commercial() -> dict:
    c = {
        "owner_number": "1007799",
        "property_rent_approval_number": "RAN-66320",
        "property_reference_number": "1122334",
        "community": "AL QUSAIS",
        "building_name": "Synthetic Business Park",
        "property_type": "Office",
        "property_sub_type": "Office",
        "floor": "21.0",
        "dewa_premise_number": "250112233",
        "tenant_name_en": "Synthetic Trading LLC",
        "tenant_name_ar": "شركة سينثتيك للتجارة ذ.م.م",
        "tenant_number": "1045566",
        "mobile_no": "+97145551234",
        "email": "admin@synthetic-trading.example.test",
        "po_box": "44556",
        "licence_issuer": "Dubai - DED",
        "trade_licence_no": "812345",
        "licence_state": "License",
        "contract_reference_number": "CR-2027-014400",
        "start_date": "2027-01-01",
        "end_date": "2029-12-31",
        "count_of_payments": 4,
        "rent_amount": 240000,
        "shell_and_core": "Yes",
        "move_in_date": "2027-01-01",
    }
    truth = truth_from_contract(c)
    docs = {k: "contract.pdf" for k in truth}
    for k in ("licence_issuer", "trade_licence_no", "licence_state"):
        docs[k] = "trade_licence.pdf"
    return {
        "id": "syn-007-commercial",
        "kind": "synthetic",
        "doc_class": "new_tenancy",
        "date_style": "dmy",
        "scan": False,
        "files": ["contract.pdf", "trade_licence.pdf"],
        "contract": c,
        "licence_doc": {"name": "Synthetic Trading LLC", "number": "812345",
                        "issuer": "Dubai - DED", "state": "License", "expiry": "2028-12-31"},
        "truth": truth,
        "truth_doc": docs,
        "truth_why": {
            "emirates_id": "company tenant: no personal identity document in the packet",
            "eid_expiry_date": "company tenant",
            "passport_no": "company tenant",
            "passport_expiry_date": "company tenant",
            "passport_issuing_country": "company tenant",
            "date_of_birth": "company tenant",
            "visa_no": "company tenant",
            "nationality": "not printed",
            "grace_start_date": "not printed",
            "grace_end_date": "not printed",
            "contract_number": "not printed",
            "move_out_date": "not printed",
            "move_out_contract_number": "not printed",
        },
    }


PACKETS = [
    packet_clean, packet_scan, packet_name_variants, packet_formats,
    packet_conflicts, packet_missing, packet_commercial,
]


def write_packet(p: dict) -> dict:
    folder = OUT / p["id"]
    folder.mkdir(parents=True, exist_ok=True)
    for f in folder.glob("*.pdf"):
        f.unlink()
    scan = bool(p.get("scan"))
    rotate = float(p.get("rotate", 1.3))
    for name in p["files"]:
        if name == "contract.pdf":
            lines = contract_lines(p, p.get("date_style", "dmy"))
        elif name == "passport.pdf":
            lines = passport_lines(p)
        elif name == "eid.pdf":
            lines = eid_lines(p)
        elif name == "visa.pdf":
            lines = visa_lines(p)
        elif name == "bank_statement.pdf":
            lines = bank_lines(p)
        elif name == "trade_licence.pdf":
            lines = licence_lines(p)
        else:
            raise SystemExit(f"no renderer for {name}")
        save_pdf(lines, folder / name, scan=scan, rotate=rotate)

    truth = build_truth(p)
    (folder / "truth.json").write_text(json.dumps(truth, ensure_ascii=False, indent=2) + "\n",
                                       encoding="utf-8")
    return {
        "id": p["id"],
        "kind": p["kind"],
        "doc_class": p["doc_class"],
        "files": p["files"],
        "truth": f"evals/packets/{p['id']}/truth.json",
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    entries = [write_packet(fn()) for fn in PACKETS]
    # Keep any locally registered real packets visible in the manifest, but note
    # that they live in evals/local/packets.json, never here.
    MANIFEST.write_text(
        json.dumps({"schema": "quick-ejari-eval/packets@1", "packets": entries}, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {len(entries)} packets under {OUT}")
    for e in entries:
        size = sum(f.stat().st_size for f in (OUT / e["id"]).glob("*.pdf"))
        print(f"  {e['id']:<24} {len(e['files'])} docs {size // 1024} KB")


if __name__ == "__main__":
    main()
