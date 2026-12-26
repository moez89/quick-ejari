# SPEC: Official Ejari / DLD Tenancy Artifacts

Status: researched against live official artifacts. All facts below were pulled
directly from Dubai Land Department (DLD) published files on 2026-12-26 unless
marked secondary or UNVERIFIED.

- Research date: 2026-12-26 (Dubai GST)
- Researcher: @ejari-expert
- Method: official files downloaded from dubailand.gov.ae and parsed
  programmatically (not transcribed from web copy).

## 1. Canonical source index (official)

| Artifact | Official URL | Published date | Type | Verified how |
|---|---|---|---|---|
| Ejari Templates index page | https://dubailand.gov.ae/en/eservices/ejari-templates/ | page live 2026-12-26 | HTML | fetched, links extracted |
| Unified Ejari Tenancy Contract (the form) | https://dubailand.gov.ae/media/151ksv00/ejari_unified_tenancy_contract.pdf | 2022-09-07 (per index) | PDF 2 MB | text extracted in full |
| Bulk Template (New) - create contracts | https://dubailand.gov.ae/media/dphj2zss/create_contract_template-v2.xls | 2020-06-08 (per index) | XLS 91 KB | downloaded 2026-12-26, parsed (SHA-256 in §6) |
| Bulk Template (Renew) | https://dubailand.gov.ae/media/zascukhh/renew_tenancy_contract_template-v2.xls | 2020-06-08 | XLS 177 KB | downloaded + parsed |
| Bulk Template (Terminate) | https://dubailand.gov.ae/media/byhoq3ov/terminate_contract_template-v2.xls | 2020-06-08 | XLS 203 KB | downloaded + parsed |
| User Guide / upload samples ZIP ("5 samples, one for each type of template ... examples of data form that should be followed for successful upload of your data") | https://dubailand.gov.ae/media/5mskah2c/uplaod-templates-sample.zip | 2020-06-08 | ZIP 373 KB | downloaded, unzipped, parsed `Sample Tenancy Contract.xls` |
| Ejari system user registration service | https://dubailand.gov.ae/en/eservices/request-for-registration-of-a-user-in-ejari-system | live 2026-12-26 | HTML | extracted |
| DLD FAQ (Ejari access, fees, brokers) | https://dubailand.gov.ae/en/frequently-asked-questions/ | live 2026-12-26 | HTML | extracted |
| DLD Top Questions (registration channels, card fees) | https://dubailand.gov.ae/en/top-questions-list/ | live 2026-12-26 | HTML | extracted |

Note: the index page also lists Building(s)/Unit(s)/Villa(s)/Typing Center
templates (property registration, not tenancy). Out of scope for v0.1 but they
carry the same embedded lookup lists.

## 2. Unified Tenancy Contract form - fields and positions

Bilingual (Arabic prevails per clause 13), 3 pages:

Page 1 (contract body):
- Header: "TENANCY CONTRACT / عقد إيجار", Date field.
- Section "Owner / Lessor Information": Owner's Name; Lessor's Name;
  Lessor's Emirates ID; License No. Incase of a Company; Licensing Authority
  Incase of a Company; Lessor's Email; Lessor's Phone.
- Section "Tenant Information": Tenant's Name; Tenant's Emirates ID;
  License No. Incase of a Company; Licensing Authority Incase of a Company;
  Tenant's Email; Tenant's Phone.
- Section "Property Information": Property Usage (checkboxes: Residential /
  Commercial / Industrial); Plot No.; Makani No.; Building Name; Property No.;
  Property Type; Property Area (s.m); Location; Premises No. (DEWA).
- Section "Contract Information": Contract Period From/To; Contract Value;
  Annual Rent; Security Deposit Amount; Mode of Payment.
- Signatures block (Tenant/Lessor signature + date).
- 14 standard Terms & Conditions (Law 26/2007, Law 33/2008, Law 43/2013 cited).

Page 2: Terms continued; "Know your Rights"; second signatures block.

Page 3: Additional Terms (5 numbered lines); "Attachments for Ejari
Registration: 1. Original unified tenancy contract 2. Original emirates ID of
applicant"; note that an addendum must be signed by all parties; final
signatures block. Contact: Tel 8004488, P.O.Box 1166 Dubai.

Secondary source confirming per-field operational rules (habis.ae field guide,
2026, licensed-marketplace operator, not official): names must match ID
documents exactly; company parties enter trade licence number + licensing
authority; tenant mobile must be a UAE local number; annual rent numeric only
("extra text in this field is a common cause of returned registrations");
Makani no longer required for Ejari registration as of 2026. Flagged as
secondary where it drives a validator below.

The form PDF is a government work; this repo does NOT redistribute it. The
preview overlay in app/ is our own HTML reconstruction of the layout.

## 3. Bulk Template (New) - exact columns (authoritative, parsed from official XLS)

File: `create_contract_template-v2.xls`, sheet `Sheet1`, 34 columns.
Layout: row 3 title, row 4 section groups, row 5 Arabic headers, row 6 English
headers, data begins row 7. Section groups: Owner Information | Property
Information | Tenant Information | Tenancy Contract Information | DEWA
Information.

Col | English header | Arabic header | Group
---|---|---|---
A | SN | م | -
B | Owner No. | رقم المالك | Owner Information
C | Property Rent Approval Number | رقم موافقة | Property Information
D | Property Reference Number | رقم العقار المرجعي | Property Information
E | Tenant Name (EN) | إسم المستأجر انجليزي | Tenant Information
F | Tenant Name (AR) | إسم المستأجر بالعربية | Tenant Information
G | Tenant Number | رقم المستأجر | Tenant Information
H | Nationality | الجنسيه | Tenant Information
I | Nationality Code | رمز الجنسيه | Tenant Information
J | Passport No | رقم الجواز | Tenant Information
K | Emirates ID | رقم الهويه | Tenant Information
L | License Issuer | مصدر الرخصة | Tenant Information
M | License Issuer Code | رمز مصدر الرخصة | Tenant Information
N | Trade.L.No | رقم الرخصه التجاريه | Tenant Information
O | License State | مرحلة إصدار الرخصة | Tenant Information
P | License State Code | رمز مرحلة إصدار الرخصة | Tenant Information
Q | Mobile No | رقم الموبايل | Tenant Information
R | Visa No | رقم التأشيرة | Tenant Information
S | P.O. Box | رقم الصندوق البريدي | Tenant Information
T | Email | البريد الالكتروني | Tenant Information
U | Date of Birth | تاريخ الميلاد | Tenant Information
V | EID Expiry Date | تاريخ أنتهاء الهوية | Tenant Information
W | Start Date | بداية العقد | Contract Information
X | End Date | نهاية العقد | Contract Information
Y | Grace Starting Date | تاريخ بداية فترة السماح | Contract Information
Z | Grace Ending Date | تاريخ نهاية فترة السماح | Contract Information
AA | Count of Payments | عدد الدفعات | Contract Information
AB | Rent Amount | القيمة الإيجاريه | Contract Information
AC | Contract Reference Number | رقم العقد المرجعي | Contract Information
AD | Shell and Core Properties (Yes/No) | عقار غير مكتمل التشطيب؟ | Contract Information
AE | Code | الشفرة | Contract Information
AF | Move-In Date | تاريخ الإنتقال الى العقار | DEWA Information
AG | Move-Out Date | تاريخ الإنتقال الى العقار (dup AR label) | DEWA Information
AH | Move-Out Contract Number | رقم العقد المرجعي | DEWA Information

Official rules from the DLD sample workbook `Sample Tenancy Contract.xls`
(row 9 annotations, quoted):
- "Enter star[t] date in dd-mmm-YY Format and It is Mandatory" (Start, End).
- "Has to Enter The Land Number Or the DM No in the above format as per given
  in the Title deed (any one is Mandatory)".
- "Select the Community name from the drop down list and It is Mandatory".
- "For [Property Usage] Please Select From the Drop Down and it is mandatory".
- Owner identity: "If Owner Number is there no need to enter Trade Lic No,
  Passport No, and Community. If [you] don't know the owner number and if the
  owner is company need to enter the trade Lic Number and If owner is Person
  then enter passport No and select the nationality from Drop Down List".
- "If the owner is the leaser leave it empty" (Leaser/company columns).
- Broker/management companies: "If you are registered in Ejari as Management
  company or Broker please enter your Trade Licence Number".
- Tenant: "You need to enter Tenant name and Passport Number and Nationality /
  Trade lic no ... tenant details is Mandatory".
- Sample rows carry dates as Excel serials formatted dd-mmm-yy (e.g. 40149 =
  01-Jan-10), confirming date-typed cells are accepted.

## 4. Bulk Template (Renew) - exact columns

Sheet1, 12 cols (EN row 6): SN | Contract Number | PMS reference number |
Tenant Number | New End Date | Count of Payments | Rent Amount | Shell and
Core Properties (Yes/No) | Code | New PMS reference number | Grace Starting
Date | Grace Ending Date.
Groups: Contract Information | Tenant Details | Tenancy Contract Information.
Template rows extend to row 1200.

## 5. Bulk Template (Terminate) - exact columns

Sheet1, 8 cols (EN row 6): SN | Contract Number | PMS reference number |
Tenant Number | Termination Code | Termination Reason | Reason Description |
Termination Date. Groups: Contract Information | Tenant Details |
Termination Information. Template rows to 1200.

## 6. Embedded DLD reference lists (validated enums)

Extracted from the official `new.xls` DATA + LookupValues sheets into
`data/dld_lookups/` (provenance in data/dld_lookups/PROVENANCE.md):

| List | Count | Used by |
|---|---|---|
| Community | 295 | property registration templates; sample-tenancy community field |
| Nationality (dropdown) | 210 | Tenant Nationality |
| PropertyUsage | 8 (Commercial, Educational facility, Health Facility, Industrial, Residential, Storage, Tourist origin, "Origin Tratij") | usage selection |
| PropertyType | 53 | unit type |
| PropertySubType | 43 | bedrooms/subtype |
| Dewa | 2 (YES/NO) | DEWA flag |
| Floor | 104 | unit floor |
| Countries -> Nationality Code | 213 | col I |
| License Issuer -> code | 28 | cols L/M |
| License State -> code | 2 (Initial Approval=0, License=1) | cols O/P |
| Shell and Core -> code | 2 (No=0, Yes=1) | col AE |

Batch uploads are rejected when a value falls outside these lists (DLD sample
annotations; corroborated by estatify360.com licensed-broker mirror,
secondary).

Source file hashes (downloaded 2026-12-26): see docs/STATUS.md appendix.

## 7. Who gets the bulk channel, and fees (official)

- Ejari user accounts: owners, real estate companies, owners' representatives,
  holding companies. Creating an Ejari user account is free (DLD FAQ).
- Companies must be registered in Trakheesi with one of the activities:
  "Leasing and Management of Other People's Property", "Real Estate Management
  Supervision Services", "Private real estate rental services", "Real estate
  supervision services". Ejari username/password then arrive by email (FAQ +
  user-registration service page). For real estate lease & management
  companies, "the right to use the system is directly awarded upon issuance
  of the licence" (service page, Required Documents section).
- Registration application channels: Ejari system online (Land Department
  website). Fees for the user-registration request: "Not Applicable".
- Individual broker path: RERA broker card required. Issuance AED 500;
  broker exam AED 700 + AED 10 knowledge + AED 10 innovation; ERES AED 50 +
  VAT; renewal AED 520. Broker conditions include 18+ and real-estate
  qualification course (DLD FAQ / top-questions / practice-card service page).
- Per-contract registration fees (what the operator ultimately pays on
  registration): AED 100 contract registration + AED 10 knowledge + AED 10
  innovation via Dubai REST/website; AED 120 via trustee centres; service
  partner fees AED 95 + VAT (DLD FAQ).

## 8. UNVERIFIED (do not treat as fact; confirm inside the operator's Ejari account before submission)

1. Max rows per bulk file / max contracts per batch. Renew/Terminate
   templates are pre-formatted to 1200 rows; New template is 27 rows. No
   documented limit found on DLD pages.
2. Whether the bulk-upload menu is enabled for every Ejari company account
   or requires an additional entitlement, and whether individual brokers
   (vs. licensed management companies) can use it.
3. Whether the importer accepts only dd-mmm-yy, or also other date forms;
   the sample implies dd-mmm-yy.
4. Which columns are strictly mandatory for a New bulk row beyond the
   sample annotations (e.g. is Tenant Name (AR) required? Is Nationality
   Code auto-filled from Nationality on upload?).
5. Exact accepted formats for Owner No., Property Reference Number,
   Contract Reference Number (length/charset) - no public spec.
6. Whether the 2020-dated v2 templates are still the live import format in
   the current portal (index lists them as the current downloads as of
   2026-12-26; portal-side changes are not published).
7. Makani requirement status (secondary source says not required as of 2026;
   the unified PDF still has the field).
8. Duplication/idempotency behaviour when the same Contract Reference Number
   is uploaded twice.
