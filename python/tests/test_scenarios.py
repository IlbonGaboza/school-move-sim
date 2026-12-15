from core.analytics import encounters
from core.engine import simulate
from core.scenarios import apply_scenario, stair_sides


def test_stair_sides(sample):
    sides = {s["key"]: s for s in stair_sides(sample[0])}
    assert set(sides) == {"서쪽 계단", "동쪽 계단"}
    assert sides["동쪽 계단"]["label_ja"] == "東階段" and len(sides["동쪽 계단"]["node_ids"]) == 3


def test_scenario_does_not_touch_input(sample, config):
    before = [dict(g) for g in sample[2]]
    apply_scenario(*sample, config, {"speed_factor": 1.25, "departure": "same", "closed_stairs": ["동쪽 계단"]})
    assert sample[2] == before


def test_closing_east_stairs_moves_everyone_west(sample, config):
    n, e, g, c = apply_scenario(*sample, config, {"closed_stairs": ["동쪽 계단"]})
    res = simulate(n, e, g, c)
    assert not res.warnings
    for grp in res.groups:
        assert not any(p.startswith("SB") for p in grp.path)



def test_speed_factor_scales_explicit_and_default(sample, config):
    _, _, g, c = apply_scenario(*sample, config, {"speed_factor": 0.5})
    assert float(next(x for x in g if x["group_id"] == "G04")["speed"]) == 0.7
    assert c["default_speed"] == 0.6


def test_encounters_merge_adjacent_cells(sample, config):
    res = simulate(*sample, {**config, "merge_mode": "proximity"})
    ms = encounters(res.events, 2)
    assert len(ms) == 5  # 12개 셀 이벤트 → 같은 두 그룹이 이어서 지나간 것끼리 묶어 5번의 만남
    assert {(m["group_a"], m["group_b"]) for m in ms} == {("G07", "G09"), ("G05", "G07"), ("G03", "G08"),
                                                          ("G04", "G05"), ("G06", "G08")}


def test_split_departure_keeps_people_and_arrives_before_bell(sample, config):
    n, e, g, c = apply_scenario(*sample, config, {"departure": "split", "break_seconds": 600})
    assert sum(int(x["group_size"]) for x in g) == sum(int(x["group_size"]) for x in sample[2])
    assert c["simulation_duration"] >= 600
    res = simulate(n, e, g, c)
    late = [x for x in res.groups if x.id.endswith("-3")]
    assert late and all(abs(x.arrival - 585) < 1e-6 for x in late)  # 종 15초 전에 도착
    dep0 = {r["group_id"]: float(r["departure_time"]) for r in sample[2]}
    assert all(x.dep == dep0[x.id[:-2]] for x in res.groups if x.id.endswith("-1"))  # 일찍 = groups.csv 출발 시각 그대로
    assert all(x.dep == 300 for x in res.groups if x.id.endswith("-2"))


def test_split_counts_rounding():
    from core.scenarios import split_counts
    assert split_counts(27, {"early": 0.4, "middle": 0.4, "late": 0.2}) == {"early": 11, "middle": 11, "late": 5}
    assert split_counts(10, {"early": 1, "middle": 0, "late": 0}) == {"early": 10}


def test_peak_load(sample, config):
    from core.analytics import peak_load
    res = simulate(*sample, config)
    peaks = peak_load(res.visits, {g.id: g.size for g in res.groups})
    best = max(peaks.values())
    assert best[0] == 58  # G07(28)+G09(30) 이 동쪽 계단 같은 칸에 동시에
    assert all(n >= 24 for n, _, _ in peaks.values())
    assert best[2] == 2  # 그때 같이 있던 반 수
