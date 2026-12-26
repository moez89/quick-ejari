"""DLD lookup lists loader (data/dld_lookups, extracted from the official bulk New workbook)."""

from __future__ import annotations

import csv
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "dld_lookups"


def _col(name: str) -> list[str]:
    with (DATA_DIR / name).open(encoding="utf-8-sig") as f:
        return [row[0].strip() for row in csv.reader(f) if row and row[0] and row[0] != "value"]


def _pairs(name: str) -> dict[str, str]:
    with (DATA_DIR / name).open(encoding="utf-8-sig") as f:
        r = csv.reader(f)
        next(r, None)
        return {row[0].strip(): row[1].strip() for row in r if len(row) >= 2 and row[0].strip()}


@lru_cache(maxsize=1)
def lookups() -> dict[str, Any]:
    return {
        "nationalities": set(_col("nationality.csv")),
        "communities": set(_col("community.csv")),
        "property_usage": set(_col("propertyusage.csv")),
        "property_types": set(_col("propertytype.csv")),
        "property_subtypes": set(_col("propertysubtype.csv")),
        "floors": set(_col("floor.csv")),
        "nationality_codes": _pairs("lookups_countries.csv"),
        "license_issuers": _pairs("lookups_issuer.csv"),
        "license_states": _pairs("lookups_licensestate.csv"),
        "shell_core": _pairs("lookups_shellandcore.csv"),
    }
