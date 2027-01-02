#!/usr/bin/env python3
"""Write an empty 38-field truth skeleton for a packet.

    python evals/truth_template.py <packet-id> [--kind real] [--out evals/local/<id>.truth.json]

The field list is read from docs/llamacloud/dld-new-contract.extract.json so the
eval, the LlamaCloud schema and the exporter can never drift apart. Fill every
value from the papers themselves (see evals/README.md, Ground-truth policy).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "docs" / "llamacloud" / "dld-new-contract.extract.json"


def flat_fields() -> list[str]:
    doc = json.loads(SCHEMA.read_text(encoding="utf-8"))
    out: list[str] = []

    def walk(node: dict, prefix: str) -> None:
        for key, value in (node.get("properties") or {}).items():
            path = f"{prefix}.{key}" if prefix else key
            props = value.get("properties") or {}
            if "value" in props:
                out.append(path.split(".")[-1])
            elif props:
                walk(value, path)

    walk(doc["data_schema"], "")
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("packet")
    ap.add_argument("--kind", default="real", choices=["real", "synthetic"])
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    fields = flat_fields()
    truth = {
        "schema": "quick-ejari-eval/truth@1",
        "packet": args.packet,
        "kind": args.kind,
        "doc_class": "new_tenancy",
        "files": [],
        "fields": {name: {"value": None} for name in fields},
    }
    out = Path(args.out) if args.out else ROOT / "evals" / "local" / f"{args.packet}.truth.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        raise SystemExit(f"{out} exists; refusing to overwrite an annotated truth file")
    out.write_text(json.dumps(truth, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {out} with {len(fields)} fields")


if __name__ == "__main__":
    main()
