"""DLD template value-list checks (LK-06..LK-09) mirror the browser lookups validator."""

from __future__ import annotations

from app.model import ContractRecord, Severity
from app.validators import validate


def _codes(record: ContractRecord) -> list[tuple[str, str]]:
    return [(f.rule_id, f.severity.value) for f in validate(record)]


def test_exact_values_pass_silently():
    r = ContractRecord(sn=1, community="AL BARSHA SOUTH FOURTH", property_type="Building",
                       property_subtype="2 bed rooms+hall", floor_level="3.0")
    ids = [rid for rid, _ in _codes(r)]
    assert not [i for i in ids if i.startswith("LK-0") and i not in {"LK-01", "LK-02", "LK-04", "LK-05"}]


def test_near_miss_community_warns_with_suggestion():
    r = ContractRecord(sn=2, community="AL BARSHA SOTH FOURTH")
    findings = [f for f in validate(r) if f.rule_id == "LK-06"]
    assert findings and findings[0].severity == Severity.WARN
    assert "AL BARSHA SOUTH FOURTH" in findings[0].message
    assert findings[0].llm_note == "AL BARSHA SOUTH FOURTH"


def test_unknown_community_fails():
    r = ContractRecord(sn=3, community="ZZZ Not A Place 999")
    findings = [f for f in validate(r) if f.rule_id == "LK-06"]
    assert findings and findings[0].severity == Severity.FAIL


def test_blank_values_are_not_flagged():
    r = ContractRecord(sn=4, community="", property_type="", property_subtype="", floor_level="")
    assert not [f for f in validate(r) if f.rule_id in {"LK-06", "LK-07", "LK-08", "LK-09"}]


def test_floor_and_type_use_dld_vocabulary():
    r = ContractRecord(sn=5, property_type="Bulding", floor_level="Basemnt 1")
    ids = {f.rule_id: f for f in validate(r) if f.rule_id in {"LK-07", "LK-09"}}
    assert ids["LK-07"].severity == Severity.WARN
    assert ids["LK-09"].severity in {Severity.WARN, Severity.FAIL}


def test_values_are_never_rewritten():
    r = ContractRecord(sn=6, community="AL BARSHA SOTH FOURTH")
    validate(r)
    assert r.community == "AL BARSHA SOTH FOURTH"
