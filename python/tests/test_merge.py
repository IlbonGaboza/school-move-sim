"""합류 판정 두 방식: 리뷰에서 든 예시 (G01 10~12초, G02 11~13초, G03 15~17초)."""
from core.merge import interval_events

CELLS = {"A~B#0": {"cell_id": "A~B#0", "edge_id": "A~B", "floor": 1, "x": 0, "y": 0}}
VISITS = [
    {"cell": "A~B#0", "group": "G01", "t_in": 10, "t_out": 12},
    {"cell": "A~B#0", "group": "G02", "t_in": 11, "t_out": 13},
    {"cell": "A~B#0", "group": "G03", "t_in": 15, "t_out": 17},
]
ORDER = {"G01": 0, "G02": 1, "G03": 2}
SIZE = {"G01": 28, "G02": 30, "G03": 27}


def pairs(events):
    return {(e["group_a"], e["group_b"]) for e in events}


def test_overlap_only_real_cooccupancy():
    ev = interval_events(VISITS, CELLS, ORDER, SIZE, "overlap", tol=2)
    assert pairs(ev) == {("G01", "G02")}
    assert ev[0]["time_start"] == "11" and ev[0]["time_end"] == "12" and ev[0]["overlap_seconds"] == "1"


def test_proximity_uses_gap():
    assert pairs(interval_events(VISITS, CELLS, ORDER, SIZE, "proximity", tol=1)) == {("G01", "G02")}
    # G02 가 나간 13초와 G03 가 들어온 15초 사이는 2초
    assert pairs(interval_events(VISITS, CELLS, ORDER, SIZE, "proximity", tol=2)) == {("G01", "G02"), ("G02", "G03")}


def test_touching_counts_as_overlap():
    v = [{"cell": "A~B#0", "group": "G01", "t_in": 10, "t_out": 12},
         {"cell": "A~B#0", "group": "G02", "t_in": 12, "t_out": 14}]
    assert pairs(interval_events(v, CELLS, ORDER, SIZE, "overlap", tol=0)) == {("G01", "G02")}


def test_overlap_is_subset_of_proximity(sample, config):
    from core.engine import simulate
    ov = simulate(*sample, {**config, "merge_mode": "overlap"}).events
    px = simulate(*sample, {**config, "merge_mode": "proximity"}).events
    key = lambda e: (e["cell_id"], e["group_a"], e["group_b"])  # noqa: E731
    assert {key(e) for e in ov} <= {key(e) for e in px}
    assert len(ov) == 6
