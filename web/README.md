# quick-ejari web demo

Interactive, 100% client-side validator per the 2026 engineering blueprint:
Vite + React + TypeScript + Tailwind, Vitest, SheetJS export.

- `npm install && npm test` (vitest)
- `npm run dev` (local demo) / `npm run build` (static bundle for Vercel)

## Zero-egress

No network calls: validation and the staging `.xlsx` export run entirely in
the browser tab. Deployed builds are static assets only.

## Rule parity with the Python engine

This demo implements the blueprint's rule codes (e.g.
`DEWA_ACCOUNT_DETECTED`, `CO_OCCUPANTS_REGISTRATION_REQUIRED`). The Python
engine at repo root implements the same checks with batch rule IDs
(`DEWA-02`, `OCC-01`, ...) documented in `../docs/COMPLIANCE.md`. One check
per behavior: changing rules here requires the same change in `app/validators.py`
plus tests in both suites. The exporter is a staging sample with provisional
column names; the authoritative layout is the official DLD bulk template
implemented by `app/template_fill.py` (see `../docs/SPEC-ejari-template.md`).

## Known dependency advisory

`xlsx` (SheetJS) 0.18.5 is what the blueprint pins; npm audit flags
prototype-pollution/ReDoS advisories for it. Acceptable here because parsing
never happens (write-only export, local input only), but revisit when
choosing the Vercel production dependency set.
