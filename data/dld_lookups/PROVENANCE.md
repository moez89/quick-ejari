# Provenance - DLD reference lists

All CSVs in this directory were extracted programmatically on 2026-12-26 from
the official DLD workbook:

  https://dubailand.gov.ae/media/dphj2zss/create_contract_template-v2.xls
  (Ejari Tenancy Contract - Bulk Template (New), published 2020-06-08)

- `community.csv`, `nationality.csv`, `propertyusage.csv`, `propertytype.csv`,
  `propertysubtype.csv`, `dewa.csv`, `floor.csv` <- sheet `DATA`, one column
  per list.
- `lookups_countries.csv` (nationality -> code), `lookups_issuer.csv`,
  `lookups_licensestate.csv`, `lookups_shellandcore.csv` <- sheet
  `LookupValues`.

These are DLD-published values, not client or tenant data. The lists are
frozen snapshots: DLD revises them without notice, so a real batch must be
re-checked against the lookup lists embedded in the account's current portal
template before upload (see docs/SPEC-ejari-template.md section 8).

Extraction script was throwaway; re-extract with xlrd from the same URL if a
refresh is needed.
