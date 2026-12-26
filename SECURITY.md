# Security Policy

## Threat model

quick-ejari processes radioactive PII: passports, Emirates IDs, visas, bank
statements, contract values. The design assumption is that this tool runs on
an operator machine that may be air-gapped, and that a leak of tenant data
into any shared or public artifact is a Sev-1 incident.

## Scope

- No network egress at runtime. The tool must work air-gapped; PRs that add
  outbound calls (including telemetry) are rejected.
- Secrets: operator config lives in `.env` (gitignored) or the OS keychain.
  CI runs gitleaks on every push/PR.
- Parsers (CSV/XLSX/JSON) are input-validated; malformed rows produce
  findings, never exceptions that leak values into logs.
- Output directories (`out/`, `ledger.json`, generated workbooks) may contain
  PII and are gitignored. Never attach them to issues, PRs, or chat.

## Reporting a vulnerability

Open a private security advisory on GitHub (moez89/quick-ejari). Do not post
vulnerabilities as public issues. Expect a response within 7 days; this is an
alpha project, so critical fixes may ship as tagged pre-releases.

## If you find PII in this repository

Treat as Sev-1: report immediately; maintainers purge history and revoke any
released artifact built from the affected commits.
