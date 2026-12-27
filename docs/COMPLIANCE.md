# COMPLIANCE - access routes, rulebook, boundaries

Research date: 2026-12-26. Field/fee citations: docs/SPEC-ejari-template.md.

## 1. Documented automation / operating routes

Route v0.1 ships (ONLY one implemented):
1. EXPORT-ONLY (implemented): operator prepares data locally; quick-ejari
   validates it and fills the official DLD bulk XLS template. A human uploads
   the file inside their own authorized Ejari account. No login, no portal
   automation, no CAPTCHA, no bot evasion.

### 1.1 Browser workflow and export rules

The browser app runs the same packet-to-ETL path with zero egress:

1. A lease starts empty. No value appears unless a document supplied it or the
   operator typed it. Each contract field shows its provenance (document and
   page, typed, or demo). The demo button is the only source of sample data and
   is labelled as such.
2. Several files belong to one lease: contract, passport, Emirates ID, visa and
   cheque images can be added in one drop and extended later.
3. "Apply N fields" writes only the fields the operator selects, and reports
   which values were applied. Pages with nothing mapped say so explicitly.
4. Review before export lists every value with its source and the validation
   result. Export is disabled while blocking errors remain.
5. The operator supplies their own DLD workbooks; the app does not redistribute
   government templates. Header rows are preserved, values are written from
   Excel row 7, and dates are written as dd-mmm-yyyy strings.
6. When a prior Ejari on the unit is still live, the termination block is
   completed and two files are produced: termination first, then the new
   contract. A complete termination record downgrades PRIOR-01 to a sequencing
   warning; a termination date after the new start date is still an error.

### 1.2 Cloud extraction (opt-in, off by default)

Two cloud routes exist. Neither runs unless the operator selects a cloud model
and ticks a per-lease consent box that names the provider.

1. GEMINI (implemented). The browser rasterizes the pages it was given and posts
   them to this app's own server function (`api/extract-gemini.mjs`). That
   function holds `GEMINI_API_KEY` in the server environment and calls Google
   with the pages as inline request data, then returns JSON. No file object is
   created in Google's Files API, so there is nothing for us to delete
   afterwards; Google's own handling of API requests is governed by their terms,
   not by this project. The server writes nothing to disk and logs no page
   content. Limits: 8 pages, 4 MB per page, 12 MB per request.
2. LLAMACLOUD (schemas written, route not wired). Planned order is Classify >
   Parse > Extract in turbo mode. LlamaCloud persists uploaded files in the
   project, so a delete call after each lease is mandatory, not optional. The
   extraction schemas and the deletion obligation are documented in
   `docs/llamacloud/`. The route stays disabled until an API key exists and the
   delete step is verified against the live API.

Deployment rule: because a paid provider key now sits behind the site, the
deployment must require a login before anyone can reach it.

Access control status (2026-12-27): the team is on Pro. Vercel Authentication is
enabled on the project but with `prod_deployment_urls_and_all_previews` (legacy
Standard), which covers preview deployments and production deployment URLs and
does NOT cover the production domain, so https://quick-ejari.vercel.app still
answers without a login. The setting needed is `deploymentType: "all"`. Vercel
CLI 54.6.1 cannot express it, minting a personal token returns 403 in this
session, and the stored VERCEL_TOKEN is invalid, so it has to be set from the
dashboard or with a fresh API token. The change is project-scoped
(`PATCH /v9/projects/quick-ejari`), so no other project on the team is touched.

Until that is set, `api/extract-gemini.mjs` refuses requests whose Origin is not
the app itself and caps each address at 20 extraction runs per hour. That is a
brake on stray quota spend, not authentication.

Routes considered and rejected:
2. Portal automation against ejari.gov.ae / Dubai REST: NOT implemented and
   out of scope. No published public API exists for bulk contract submission;
   scripted interaction with a government portal would require re-assessing
   DLD terms of service first. If ever revisited, it needs Moez's explicit
   per-batch approval and a documented ToS reading.
3. Typing-centre / trustee-centre delegation: manual route outside this tool
   (fees in SPEC section 7). Not automated.

## 2. PII boundary

- All processing local. The app must run air-gapped.
- Real tenant documents (passport, visa, Emirates ID, bank statement, signed
  contracts) never leave the operator's machine when a local model is used, except via the operator's own
  manual upload into their Ejari account.
- No telemetry, no analytics, no cloud OCR. Any future OCR backend must be
  local (RapidOCR) and stated in README.
- Repo fixtures are SYNTHETIC only, each carrying a header comment
  "SYNTHETIC DATA - NOT A REAL PERSON". Leak of real PII into a commit is
  Sev-1: purge history, report immediately.

## 3. Cross-document compliance rulebook

Evidence model: every finding carries
  {rule_id, severity, outcome, message, evidence: [{doc, field, value}]}
with doc in {contract, passport, visa, emirates_id, bank_statement, input_row}
and never a silent auto-correction. Outcomes: pass | needs_human | fail.

Severity ladder:
- BLOCKER: batch must not be exported.
- FAIL: row must not be exported until fixed/human-overridden (override is
  logged with operator identity in the batch report).
- NEEDS_HUMAN: shown in preview with raw values side by side; operator clicks
  approve.
- WARN/INFO: advisory.

### Name matching (contract tenant vs passport vs visa vs Emirates ID)

Normalization (deterministic, applied before every name compare):
- casefold; strip diacritics; Arabic->Latin unaffected (kept as-is);
- collapse whitespace/hyphens to single space;
- drop honorifics/particles set: {mr, mrs, ms, sheikh, sheik, al, el, aal,
  abdul, abdel, ben, ibn, ibin, bin, binte, bint, bnoora, bnoor, sayyid,
  seyed, s/o, d/o, w/o};
  Note: particles are dropped for comparison but ALWAYS displayed raw.
- transliteration equivalences (fuzzy stage): ae<->i<->y vowel folding,
  f<->v, s<->z, c<->k, q<->k, gh<->g, hh<->h doubling collapse.

Rules:
- NAME-01 (BLOCKER rule set): Tenant Name (EN) on contract vs passport name:
  exact match after normalization -> pass; else fuzzy:
    ratio = SequenceMatcher(normalized).ratio()
    ratio >= 0.93 -> pass (raw values shown anyway)
    0.75 <= ratio < 0.93 -> needs_human
    ratio < 0.75 -> fail
  Evidence: contract.TenantName, passport.Name.
- NAME-02: contract tenant vs Emirates ID name: same thresholds
  (EID names are machine-printed; expect high ratios; lower bound fail).
- NAME-03: contract tenant vs visa page name: same thresholds.
- NAME-04: contract Tenant Name (EN) vs Template AR name when both present:
  deterministic equivalence only via approved AR transliteration table
  (v0.1: needs_human whenever EN and AR both set and differ after mapping).
- NAME-05 (bank statement, WARN): beneficiary/payer name fuzzy vs contract
  tenant. Bank names are noisy (transliteration variants, truncation at 3ch
  initials). Thresholds: >=0.85 pass; >=0.60 needs_human; else warn only.
  Bank mismatch is NEVER a blocker in v0.1 (payee-name policy of banks
  differs), unless the batch config sets strict mode.
- LLM assist (optional, off by default): only for fuzzy name alignment when
  deterministic ratio lands in needs_human band; the LLM verdict is recorded
  beside the raw comparison and never auto-passes a fail.

### Identity / capacity / validity

- AGE-01: tenant age at contract Start Date >= 18 (legal capacity; EID/
  passport DOB). No DOB -> needs_human (LOW data completeness). Fail -> FAIL.
- EID-01: Emirates ID format ^784-\d{7}-\d{5}$ (or 15 bare digits, spaces/
  hyphens optional). Malformed -> FAIL.
- EID-02: EID Expiry Date (template col V) > today at export time. Expired ->
  FAIL. Within 90 days -> WARN.
- EID-03: EID number on template matches number read from Emirates ID doc
  (when document intake active). Mismatch -> BLOCKER.
- VISA-01: visa type must be residence (not visit/tourist) for tenancy
  registration. Detect from visa page fields; unknown -> needs_human.
- VISA-02: passport number on contract/template vs passport doc: exact after
  trimming -> pass; else BLOCKER (identity confusion risk).
- PASSPORT-01: passport expiry > contract Start Date. Expired -> FAIL.

### Contact and form data

- PHONE-01: Mobile No (col Q) is a UAE mobile: normalize (+971|00971|0)
  prefix; body ^5\d{8}$ after normalization. Landline -> needs_human (Ejari
  sends OTP to mobile; secondary source: tenant mobile must be local UAE
  number). Invalid -> FAIL.
- EMAIL-01: basic RFC5322-lite regex + MX not checked (offline). Invalid ->
  FAIL (clause 7 of the unified contract makes these the legal-notice
  addresses).
- DATE-01: End Date > Start Date. Violation -> BLOCKER.
- DATE-02: Start Date not before export date minus batch-config tolerance
  (new contracts normally start ~now). Historic -> WARN.
- MONEY-01: Rent Amount numeric, > 0, no embedded text (official form field
  takes figures only; extra text is a common rejection cause - secondary
  source). Non-numeric -> FAIL.
- MONEY-02: Contract Value (form) == Annual Rent for 1-year terms; for longer
  terms == Annual Rent x whole years (2% tolerance). Mismatch beyond that ->
  BLOCKER.
- MONEY-03: Count of Payments (1..12) divides instalment plan; Security
  Deposit ratio residential <= 5% unfurnished / 10% furnished of annual rent
  (Law 26/2007 Art. 20 via RERA guidance) -> WARN on exceed.
- PAY-01: Mode of Payment present; if cheque instalments listed, count
  matches Count of Payments -> WARN.

### Template/lookup conformance (against data/dld_lookups + row structure)

- LK-01 Nationality must be in DLD list; else FAIL (uploads rejected outside
  list).
- LK-02 PropertyUsage in list {Residential, Commercial, Industrial, ...8}.
- LK-03 Community in list (superseded by LK-06, kept for older reports).
- LK-04 Nationality Code (col I) must equal code for supplied Nationality
  (lookupCountries map); else FAIL.
- LK-05 License Issuer / License State / Shell&Core codes must match lookup
  sheets when those columns are used.
- LK-06..LK-09 Community, Property Type, Property Sub Type and Floor are checked
  against the value lists shipped inside the official template (DATA sheet).
  Exact match passes silently. A near match (edit distance <= 2) is WARN and
  names the closest listed value, anything else is FAIL. Values are never
  rewritten; the operator fixes them. Same semantics as the browser validator
  (LOOKUP-01/03/04/05). Real DLD vocabulary differs from colloquial usage, for
  example the nationality for the UAE is "Emirates", not "United Arab Emirates".
- REQ-01 Owner identity chain: Owner No. OR (company: Trade.L.No) OR
  (individual: passport + nationality) - per official sample annotations.
  None present -> FAIL.
- REQ-02 Tenant details mandatory: name + passport + nationality (person) or
  trade licence (company). Missing -> FAIL.
- REQ-03 Property: Land No OR DM No mandatory (title-deed format).
  (Applied at unified-contract level: Plot No./DEWA premise.)
- FMT-01 all dates exported as dd-mmm-yyyy date-typed cells (sample shows
  dd-mmm-yy; UNVERIFIED strictness - flagged in preview).
- DEDUP-01 within batch: same tenant EID/passport + same property +
  overlapping period -> BLOCKER on second row.
- DEDUP-02 against history ledger (ledger.json in operator workspace, never
  in repo): Contract Reference Number reuse or same-key resubmission ->
  BLOCKER with pointer to previous batch (idempotency backbone for any
  future submission path).

### 2026 DLD reality checks (per Quick Ejari Studio blueprint, Dec 2026)

Obsolete 2010-2012 Ejari PDFs are NOT implemented; these 2026 rules are:

- DEWA-01..04: DEWA Premise Number must be exactly 9 digits after stripping
  spaces/dashes (leading zeros preserved). 10-digit values are DEWA
  Account/BP numbers and FAIL (Ejari rejects them). Formatted-but-valid
  values are NEEDS_HUMAN with the normalized number shown; never rewritten
  silently. Old "Dewa Account no (621-27049-0)" format is obsolete.
- MRZ-01 (BLOCKER): ICAO Doc 9303 TD3 passport MRZ line 2 check digits
  (document number, DOB, expiry) must verify against the read.
  MRZ-02 (NEEDS_HUMAN): passport read without MRZ line 2 - unknown is never
  a soft pass.
- TERM-01 (BLOCKER): lease term > 10 years (DLD max).
- PAY-02/03/04: installment parity - declared payment count = installment
  rows; sum of installments = Actual Contract Value (±0.01); missing
  schedule with a stated contract value is NEEDS_HUMAN.
- ST-01: property must be Approved before tenancy registration.
- PRIOR-00/01: prior active Ejari on the unit must be cancelled
  (PRIOR-01 BLOCKER); unrecorded state is WARN, not silent pass.
- JOINT-01: joint ownership requires a designated Primary Owner.
- POA-01/02: representative POA must not expire before lease start.
- OCC-00/01/02: co-occupants staying >= 1 month must be registered via
  DLD "Manage Occupants Data" (NEEDS_HUMAN prompt per contract); count
  must be numeric; blank is WARN.
- DED-01: commercial lease without trade licence / DED initial approval
  reference is WARN.
- Fee context recorded in batch_report.csv: housing fee 5% of annual rent
  (AED 177.75 online / AED 220 trustee registration fees, Dec 2026;
  verify at docs/SPEC-ejari-template.md section 8 before submission).

### Severity policy

A row exports only if it has no BLOCKER/FAIL findings and every NEEDS_HUMAN
finding is explicitly approved in the preview UI. Every decision is written
to the batch report with its evidence citations.

## 4. What is unverified (must be confirmed in the operator's own Ejari account before ANY real submission)

See SPEC section 8: bulk row limits, entitlement granularity, exact required
columns, number formats, duplicate-upload behaviour, current template
validity. No real batch should be submitted until each UNVERIFIED item is
checked live by the operator (Moez) - this is a human gate, by design.

## 5. Models we do not ship, and why

### OCRia-nano (LlamaIndex)

Not offered in the model list. Decision taken by the owner on 2026-12-27: skip it.

- The weights live at `llamaindex/OCRia-nano` (1.5 is the version published
  there). The licence is `ocria-nano-license`, an OpenRAIL-M modification by
  LlamaIndex, and it defines Distribution as including "providing the Model ...
  as a hosted service made available by electronic or other remote means,
  including API-based or web access". This app is a public web service, so
  serving those weights from it, or committing them to this MIT repository,
  would redistribute them under terms MIT cannot grant.
- It is not a single model: 11 ONNX graphs totalling 76 MB (detector, script
  router, four per-script recognisers with separate charset files, and a table
  net), built for the Python `liteparse` library. Running it in the browser
  needs box decoding, script routing and per-script charset decoding written
  from scratch.
- The DLD bulk template consumes text fields only, so the gains (table
  structure, multi-script routing) are not needed. PP-OCRv6 plus the Arabic
  PP-OCRv5 recogniser cover the fields the template carries.

Do not re-add it to `web/src/ocr/engines.ts` without written permission from
LlamaIndex for redistribution, including hosting.
