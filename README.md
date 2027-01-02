# quick-ejari

Offline compliance validation and DLD/Ejari bulk-template export for Dubai
tenancy contracts. Built for property managers and brokers who register
contracts through the official Dubai Land Department bulk upload channel.

**Pipeline:** structured lease rows + identity document reads -> deterministic
2026 DLD rulebook -> per-contract visual preview overlay -> human approval ->
filled official Bulk Template (New) XLSX + batch reconciliation report.

## Privacy and egress

- Local models run entirely in your browser: passport numbers, Emirates IDs and contract values never leave your machine.
- Cloud models (Gemini, LlamaCloud) are opt-in per run on an approved account, behind an explicit consent tick that names the provider and says exactly what is sent.
- The hosted app stores account records and run counts and timings only, never tenant names, identifiers or document contents. The public privacy policy lives at `/privacy` (`web/src/site/Privacy.tsx`).
- No CAPTCHA bypass, no DOM automation against `dubailand.gov.ae`. The output is a template file for the authorised human operator.
- Every test fixture in this repository is synthetic.

## 2026 DLD rules enforced (deterministic)

- 9-digit DEWA Premise Number (Account/BP numbers rejected, leading zeros
  preserved, no silent rewrites)
- Financial parity: installment count + sum vs contract value, 5% housing fee
  and Dec 2026 fee context, 10-year max lease term
- ICAO Doc 9303 TD3 MRZ check-digit verification on passport reads
- Name parity across contract / passport / visa / Emirates ID (fuzzy band for
  bank statement names), age/capacity, expiry vs lease start
- Joint ownership primary-owner, representative POA validity, prior-Ejari
  cancellation, co-occupant registration prompts (Manage Occupants Data),
  commercial DED licence references
- DLD enum conformance (nationality, usage, licence issuer/state) and
  contract-reference duplicate/ledger blocking for resume-safe batches

Full rulebook: [docs/COMPLIANCE.md](docs/COMPLIANCE.md).
Template layout source: [docs/SPEC-ejari-template.md](docs/SPEC-ejari-template.md).
Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Accuracy eval (field-level, per-packet truth, browser and cloud providers):
[evals/README.md](evals/README.md).

## Quick start (synthetic demo data)

```bash
python -m venv .venv && .venv/Scripts/activate   # source activate on Linux/macOS
pip install -e .
python -m app.cli run fixtures/synthetic_contracts.csv \
    --docs fixtures/document_stubs.json --outdir out
```

Outputs in `out/` (gitignored): `index.html` + per-contract preview overlays,
`batch_report.csv` with per-row findings and evidence, and
`quick_ejari_new_<timestamp>.xlsx` containing only exportable (validated +
approved) rows.

Approve a needs-human finding before export:

```bash
python -m app.cli run <input.csv> --docs <stubs.json> --outdir out \
    --approve CONTRACT_REF=NAME-02
```

## Browser demo (`web/`)

Interactive validator (Vite + React + TS + Tailwind) with local models by default
and opt-in cloud models, per the
2026 blueprint: switch between valid/failing samples, edit fields, see
grouped ERROR/WARNING/INFO with the READY FOR BULK UPLOAD / BLOCKED badge and
download a staging `.xlsx` client-side. `cd web && npm install && npm test &&
npm run dev`. Static build is Vercel-ready (no env vars, no server).

## Attribution (mandatory for all users)

quick-ejari is MIT-licensed and free to use, but credit is not optional:

1. Every copy, fork, redistribution or substantial portion must retain the
   full copyright notice in the LICENSE file, including the author's GitHub
   (https://github.com/moez89) and LinkedIn
   (https://www.linkedin.com/in/moezshabbir) profile links. This is a license
   condition of MIT, not a suggestion: stripping it is a license violation.
2. Any product, service, report or content built with this tool must give
   visible credit to the author, linking to both profiles. Suggested line:
   "Built with quick-ejari by Moez Shabbir (GitHub: moez89 | LinkedIn:
   moezshabbir)."
3. Academic or commercial write-ups should cite the repository URL.

## Status

Alpha (v0.1). Export + preview only; there is no submission automation.
See CHANGELOG.md. MIT licensed.
