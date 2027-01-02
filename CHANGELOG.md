# Changelog

All notable changes to quick-ejari. Format based on Keep a Changelog;
this project is alpha and not yet semver-stable.

## [Unreleased]

- Accuracy eval harness (`evals/`): 7 synthetic packets (contract, passport, Emirates ID, visa, bank statement, trade licence, including one rotated raster scan) with exhaustive truth files for the 38 DLD new-contract fields, a deterministic generator (`scripts/make_synthetic_packets.py`), `truth_template.py` for annotating real packets locally, and `evals/score.py`, which scores any provider per field and separates extraction misses from OCR misses. The dev-only `/eval` page (`web/src/eval/EvalRunner.tsx`) runs the real browser pipeline over a packet set; the Vite dev middleware serves packets and stores results under `evals/results/` (gitignored). Neither the page nor its chunk exists in a production build. Real packets and their truth stay in gitignored `evals/local/`.
- First PP-OCRv6 baseline (7 packets, 31 pages): 19/218 printed-truth fields exact (8.7%), 0/48 false positives, 209/218 printed values present in the OCR text (95.9%), 19/31 pages classified correctly. All six individual contracts were classified PASSPORT when classified at all, which drops every lease field; the classifier and the extractor, not the recogniser, are the bottleneck.
- Vite dev server now serves `/ort/*` itself: onnxruntime-web imports its wasm glue with a `?import` query, which the dev server answered with "This file is in /public and will be copied as-is", so browser OCR could not load in `vite dev` (production builds were unaffected).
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
