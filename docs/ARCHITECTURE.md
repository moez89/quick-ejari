# ARCHITECTURE - quick-ejari (v0.1)

Stage: alpha. Export + preview only. No portal automation, no network calls
at runtime. Must run air-gapped.

## Pipeline

```
intake (CSV/XLSX structured lease rows)
  -> extract (document reads behind DocumentExtractor interface;
              v0.1: synthetic JSON stubs; RapidOCR wiring post-v0.1)
  -> validate (deterministic rulebook, docs/COMPLIANCE.md section 3;
               LLM only optional fuzzy-name fallback, off by default,
               raw comparison always kept beside verdict)
  -> template_fill (official DLD bulk New layout, data rows from row 7)
  -> preview (per-contract HTML overlay of the unified tenancy contract;
              merged values; mismatch highlights; severity chips;
              approve/override marks recorded per finding)
  -> export (filled XLSX + batch report CSV + decisions JSON)
```

Batch orchestration (app/batch.py) is resume-safe: a ledger
(`ledger.json` in the operator output dir, never committed) keys rows by
Contract Reference Number; finished rows are skipped on re-run, duplicate
keys within/across batches are BLOCKERs.

## Modules

- app/model.py      ContractRecord, Finding, Severity, outcomes
- app/lookups.py    DLD enum/code loading (data/dld_lookups)
- app/names.py      normalization + fuzzy bands (NAME-01..05)
- app/validators.py one function per rule, returns Findings
- app/intake.py     structured input reader
- app/extract.py    DocumentExtractor protocol + SyntheticExtractor
- app/template_fill.py  official column layout writer (openpyxl)
- app/preview.py    HTML overlay renderer
- app/batch.py      orchestration, ledger, dedup, batch report
- app/cli.py        `python -m app.cli run INPUT --docs DOCJSON --outdir DIR`

## Trust boundaries

- Fixtures: synthetic only, header-marked.
- No secrets, no tokens; .env.example is placeholders only.
- Output dir is operator-controlled; nothing is uploaded anywhere.

## Known open items (from Phase A, SPEC section 8)

Row limits, required-column enforcement and date strictness of the live
importer are unverified until checked inside the operator's Ejari account.
The exporter emits .xlsx mirroring the official .xls column layout;
if the live importer rejects .xlsx, convert on save (flagged in README).
