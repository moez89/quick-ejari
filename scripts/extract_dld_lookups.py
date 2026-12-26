"""Extract the DLD reference lists out of the official bulk template.

Run against the DLD "create_contract_template-v2.xls" that ships in the operator's
own studio folder. The template itself is not committed; only the derived value
lists are, so the validator can check against real DLD values instead of guesses.

    python scripts/extract_dld_lookups.py "path/to/create_contract_template-v2.xls"
"""

from __future__ import annotations

import json
import pathlib
import sys

import xlrd

OUT = pathlib.Path(__file__).resolve().parent.parent / "web" / "src" / "data" / "dldLookups.json"


def clean(value: object) -> str:
    return " ".join(str(value).split()) if value is not None else ""


def main(src: str) -> None:
    book = xlrd.open_workbook(src)
    data = book.sheet_by_name("DATA")
    lookup = book.sheet_by_name("LookupValues")

    header = [clean(data.cell_value(0, c)) for c in range(data.ncols)]
    columns: dict[str, list[str]] = {}
    for idx, name in enumerate(header):
        values = [clean(data.cell_value(r, idx)) for r in range(1, data.nrows)]
        columns[name] = [v for v in values if v]

    countries = []
    for r in range(2, lookup.nrows):
        name = clean(lookup.cell_value(r, 0))
        code = lookup.cell_value(r, 1)
        if name:
            countries.append({"name": name, "code": int(code) if code not in ("", None) else None})

    issuers = []
    for r in range(2, lookup.nrows):
        name = clean(lookup.cell_value(r, 6)) if lookup.ncols > 6 else ""
        code = lookup.cell_value(r, 7) if lookup.ncols > 7 else ""
        if name:
            issuers.append({"name": name, "code": int(code) if code not in ("", None) else None})

    out = {
        "source": "create_contract_template-v2.xls (DLD bulk upload template)",
        "communities": columns.get("Community", []),
        "nationalities": columns.get("Nationality", []),
        "usage": columns.get("PropertyUsage", []),
        "propertyTypes": columns.get("PropertyType", []),
        "propertySubTypes": columns.get("PropertySubType", []),
        "dewa": columns.get("Dewa", []),
        "floors": columns.get("Floor", []),
        "countries": countries,
        "issuers": issuers,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        "wrote",
        OUT,
        "| communities",
        len(out["communities"]),
        "| nationalities",
        len(out["nationalities"]),
        "| usage",
        len(out["usage"]),
        "| types",
        len(out["propertyTypes"]),
        "| subtypes",
        len(out["propertySubTypes"]),
        "| dewa",
        len(out["dewa"]),
        "| floors",
        len(out["floors"]),
        "| countries",
        len(countries),
        "| issuers",
        len(issuers),
    )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
