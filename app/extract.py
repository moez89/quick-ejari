"""Document extraction interface. v0.1 ships synthetic stubs only.

Real OCR wiring (RapidOCR, local) lands after v0.1 behind this same
interface; nothing here performs network calls.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Protocol


class DocumentExtractor(Protocol):
    def extract(self, record_key: str) -> dict[str, dict[str, str]]:
        """Return {doc_type: {field: value}} for one contract key."""
        ...


class SyntheticExtractor:
    """Reads a JSON fixture simulating OCR output for passport/visa/EID/bank.

    Format: {"<contract_ref>": {"passport": {...}, "visa": {...},
             "emirates_id": {...}, "bank_statement": {...}}}
    All shipped fixtures are synthetic.
    """

    def __init__(self, path: Path | str) -> None:
        self._data: dict[str, dict[str, dict[str, str]]] = json.loads(
            Path(path).read_text(encoding="utf-8"))

    def extract(self, record_key: str) -> dict[str, dict[str, str]]:
        return self._data.get(record_key, {})
