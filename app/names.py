"""Deterministic name normalization + fuzzy bands (rulebook NAME-01..05, docs/COMPLIANCE.md)."""

from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher

PARTICLES = {
    "mr", "mrs", "ms", "sheikh", "sheik", "al", "el", "aal", "abdul", "abdel",
    "ben", "ibn", "ibin", "bin", "binte", "bint", "sayyid", "seyed",
    "s", "o", "d", "w",
}

_EQUIV = str.maketrans({"f": "v", "z": "s", "c": "k", "q": "k", "y": "i"})


def normalize(name: str) -> str:
    """Fold case/diacritics/hyphens, drop honorifics/particles, normalize common
    Arabic-name transliteration variants. Comparison-only; raw values must always
    be displayed beside results."""
    s = unicodedata.normalize("NFKD", name)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.casefold()
    s = re.sub(r"[/\-'.(]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    toks = [t for t in s.split(" ") if t]
    out: list[str] = []
    for t in toks:
        if t in PARTICLES:
            continue
        if t.startswith("abdul") and len(t) > 5:
            out.append("abdul")
            out.append(t[5:].translate(_EQUIV))
            continue
        out.append(t.translate(_EQUIV))
    # collapse doubled consonants from transliteration noise (hassan->hasan)
    out = [re.sub(r"(.)\1", r"\1", t) for t in out]
    return " ".join(out)


def similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, normalize(a), normalize(b)).ratio()


def name_band(ratio: float, pass_at: float, human_at: float) -> str:
    if ratio >= pass_at:
        return "pass"
    if ratio >= human_at:
        return "needs_human"
    return "fail"
