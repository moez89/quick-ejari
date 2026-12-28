# Changelog

All notable changes to quick-ejari. Format based on Keep a Changelog;
this project is alpha and not yet semver-stable.

## [Unreleased]

- Admin dashboard restyled on the same primitives: stat cards, approval queue, invite box with copy feedback, provider and operator tables with status badges, and a labelled "Reported by browser" source badge.
- shadcn/ui base added (copy-in): `Button`, `Card`, `Badge`, `Alert`, `Input`, `Label`, `Table`, `Progress`, `InputOTP`, plus the `cn` helper, design tokens and `web/DESIGN.md` guardrail adapted from the Mercury DESIGN.md in VoltAgent/awesome-design-md (MIT).
- Sign in uses the 6-slot OTP input for authenticator codes and a separate 10-character field for recovery codes, with the submit button disabled until the code has the right shape.
- Dashboard account panel: plan badge, leases used against the trial limit with a meter, pages per run, and a recent-runs table from the new `GET /api/runs` endpoint (own rows only, counts and timings, browser-reported local runs labelled as unverified). Trial banner replaced.
- Public surface and real routes: `/` landing (plain-language explanation, "not an official DLD service" statement, glossary), `/pricing`, `/privacy`, `/terms`, `/help`, `/sign-in`, `/create-account`, `/join`, `/dashboard`, `/admin`, and a 404 page for unknown paths. Signed-out `/dashboard` now redirects to `/sign-in?next=...`.
- Sign-in copy corrected to match the real access model: self signup opens a 10-lease / 50-page trial with local models only; cloud extraction and higher limits need approval.
- Sign-in code is validated in the browser before submit: 6-digit authenticator code or 10-character recovery code only. Auth toggle keeps the email and works with browser Back.
- Lost authenticator recovery path documented at `/help` (recovery codes, then ceo@propetl.com reset), and the misleading "approved operators only" wording is gone.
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
