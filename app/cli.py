"""CLI: python -m app.cli run <input.(csv|xlsx)> [--docs docs.json] [--outdir out] [--approve ref=RULE ...]"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .batch import run_batch
from .extract import SyntheticExtractor
from .intake import read_csv, read_xlsx


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="quick-ejari")
    sub = ap.add_subparsers(dest="cmd", required=True)
    run = sub.add_parser("run", help="validate + preview + export a batch")
    run.add_argument("input", help="structured lease data CSV/XLSX")
    run.add_argument("--docs", help="document-extraction JSON (synthetic stubs in v0.1)")
    run.add_argument("--outdir", default="out")
    run.add_argument("--approve", action="append", default=[],
                     help="KEY=RULE_ID to record a human approval")
    args = ap.parse_args(argv)

    ext = SyntheticExtractor(args.docs) if args.docs else None
    p = Path(args.input)
    records = read_xlsx(p, ext) if p.suffix.lower() == ".xlsx" else read_csv(p, ext)
    approvals: dict[str, list[str]] = {}
    for spec in args.approve:
        key, _, rule = spec.partition("=")
        approvals.setdefault(key, []).append(rule)
    results = run_batch(records, Path(args.outdir), approvals=approvals)
    ok = sum(1 for r in results if r.outcome.value == "pass")
    human = sum(1 for r in results if r.outcome.value == "needs_human")
    bad = sum(1 for r in results if r.outcome.value == "fail")
    print(f"batch: {len(results)} rows | pass {ok} | needs_human {human} | fail {bad}")
    print(f"previews: {Path(args.outdir)/'index.html'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
