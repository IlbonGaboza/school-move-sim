from core.engine import simulate
from core.movement import cell_visits, position_at


def test_tie_paths_and_fixed_rule(sample, config):
    res = simulate(*sample, config)
    g10 = next(g for g in res.groups if g.id == "G10")
    assert g10.tie_count == 2
    assert g10.path[1] == "C2-4" and g10.path[-2] == "C3-2"  # 사전순 첫 경로 (C2-4 쪽, 서쪽 계단)
    assert "SA2" in g10.path


def test_visits_agree_with_sampled_positions(sample, config):
    """연속 시간 셀 방문 구간과 0.5초마다 찍은 위치의 셀이 서로 맞아야 한다.

    셀 경계를 지나는 바로 그 순간은 두 셀 어느 쪽으로 기록돼도 맞는 것으로 본다
    (시간 간격 기반 기록은 웹판과 같은 규칙을 유지하므로, 역방향 이동에서는 경계 순간이 앞 셀에 남는다).
    """
    res = simulate(*sample, config)
    for g in res.groups:
        visits = cell_visits(g)
        t = g.dep
        while t < g.arrival:
            p = position_at(g, t, res.nodes)
            hits = {v["cell"] for v in visits if v["t_in"] - 1e-9 <= t <= v["t_out"] + 1e-9}
            assert p["cell"] in hits, (g.id, t)
            t += 0.5


def test_arrival_matches_summary(sample, config):
    res = simulate(*sample, config)
    for g, row in zip(res.groups, res.group_summary):
        assert abs(g.arrival - float(row["arrival_time"])) < 1e-3
