# Changelog

All notable changes to quick-ejari. Format based on Keep a Changelog;
this project is alpha and not yet semver-stable.

## [Unreleased]

- Attribution made explicit and mandatory: LICENSE copyright notice now
  carries the author's GitHub + LinkedIn profile links (MIT requires every
  copy to retain the notice); README "Attribution" section + web demo footer
  credit.

## [0.2.0a] - 2026-12-26

- Added `web/`: zero-egress browser validator demo per the 2026 engineering
  blueprint (Vite + React + TypeScript + Tailwind, Vitest suite, client-side
  SheetJS staging export, two-column test workbench). CI gains a web job
  (npm ci / vitest / vite build). Vercel deployment pending operator go-ahead.
- Rule parity policy documented in web/README.md (same checks as the Python
  engine, blueprint rule codes kept).

## [0.1.0a] - 2026-12-26

Initial open-source scaffold.

- Structured intake (CSV/XLSX) of lease rows; synthetic document-extractor
  stubs behind a `DocumentExtractor` interface (OCR wiring planned post-v0.1).
- Deterministic 2026 DLD rulebook: cross-document name parity (fuzzy bands,
  bank-statement-safe), identity/expiry checks, DEWA 9-digit Premise Number
  validation, ICAO TD3 MRZ check digits, installment and financial parity,
  10-year lease term cap, property-approval / prior-Ejari / joint-ownership /
  POA / co-occupant / DED compliance gates, DLD enum conformance.
- Batch orchestration: resume-safe ledger, duplicate-contract BLOCKERs,
  per-row outcomes, operator approvals per finding.
- Outputs: filled official Bulk Template (New) XLSX (exportable rows only),
  batch_report.csv with findings + evidence + housing/registration fee
  context, per-contract HTML preview overlay for human verification.
- Docs: COMPLIANCE.md (rulebook + automation routes),
  SPEC-ejari-template.md (parsed from the official DLD template),
  ARCHITECTURE.md. CI: ruff, mypy, pytest, gitleaks. MIT license.

[0.1.0a]: https://github.com/moez89/quick-ejari/releases/tag/v0.1.0a
