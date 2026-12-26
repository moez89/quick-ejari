# Contributing to quick-ejari

## Ground rules

1. Local-only development. Never commit real tenant documents, real lease
   data, or any output directory (`out/`, `ledger.json`, generated XLSX).
2. All test fixtures must be synthetic and clearly marked
   (`SYNTHETIC DATA - NOT A REAL PERSON`).
3. Validators are deterministic code. LLM/OCR output is input to a rule,
   never a verdict: "the model reads; code decides."
4. No portal automation: nothing that bypasses CAPTCHA, evades anti-bot
   controls, or fills `dubailand.gov.ae` forms. Document any new operating
   route in docs/COMPLIANCE.md section 1; if a capability only exists via
   ToS-violating means, stop and open an issue instead.

## Process

- Branch from `main`, open a pull request. Never push to `main` directly.
- CI must be green: `ruff check app tests`, `mypy app`, `pytest -q`.
- Changes to the rulebook require: a rule ID documented in
  docs/COMPLIANCE.md, at least one passing and one failing test, and an
  adversarial fixture row in `fixtures/synthetic_contracts.csv`.
- Update CHANGELOG.md in the same PR.

## Ideas that need discussion first

New export formats, OCR engines, submission paths, or any change touching
money/legal-effect behaviour: open an issue before coding.
