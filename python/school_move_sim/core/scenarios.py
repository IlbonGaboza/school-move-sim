"""조건 바꾸기(시나리오): 입력 데이터를 바꾼 사본을 만든다. 원본은 건드리지 않는다.

지원하는 조건
  speed_factor   : 모든 그룹의 걷는 속도 배율 (예 0.75, 1.25)
  departure      : plan(예정대로) | same(모두 0초에 동시 출발) | spread(목록 순서대로 spread_seconds 간격)
                   | split(반 안에서 나눠 나감: 종 치자마자 / 쉬는 시간 중간 / 다음 종 직전에 도착하도록)
  spread_seconds : spread 일 때 간격 (기본 20초)
  split          : split 일 때 비율 {"early": 0.4, "middle": 0.4, "late": 0.2}
  break_seconds  : 쉬는 시간 길이 (기본 600초 = 10분). middle 은 그 절반에 출발, late 는 종 치기 late_margin 초 전에 도착
  late_margin    : 기본 15초
  closed_stairs  : 막을 계단 이름 목록. 이름은 계단 노드 label 에서 층 표시를 뗀 것 (예 "동쪽 계단")
"""
from __future__ import annotations

import re

_FLOOR_PREFIX = re.compile(r"^\s*\d+\s*(F|층|階)\s*", re.IGNORECASE)


def strip_floor(label: str) -> str:
    return _FLOOR_PREFIX.sub("", label or "").strip()


def stair_sides(nodes_in) -> list[dict]:
    """계단 묶음 목록: [{key, label, label_ja, node_ids}]. key 는 한국어 label 에서 층 표시를 뗀 것."""
    sides = {}
    for n in nodes_in:
        if n.get("node_type") != "stairs":
            continue
        key = strip_floor(n.get("label") or n["node_id"])
        s = sides.setdefault(key, {"key": key, "label": key,
                                   "label_ja": strip_floor(n.get("label_ja") or n.get("label") or n["node_id"]),
                                   "node_ids": []})
        s["node_ids"].append(n["node_id"])
    return list(sides.values())


def apply_scenario(nodes_in, edges_in, groups_in, cfg: dict, scenario: dict | None):
    """시나리오를 적용한 (nodes, edges, groups, cfg) 사본을 돌려준다."""
    sc = scenario or {}
    cfg = dict(cfg)
    f = float(sc.get("speed_factor", 1) or 1)
    dep = sc.get("departure", "plan")
    gap = float(sc.get("spread_seconds", 20))
    groups = []
    brk = float(sc.get("break_seconds", 600))
    shares = {"early": 0.4, "middle": 0.4, "late": 0.2, **(sc.get("split") or {})}
    for i, g in enumerate(groups_in):
        g = dict(g)
        if dep == "split":
            for sub in split_group(g, shares, brk, float(sc.get("late_margin", 15))):
                if f != 1 and str(sub.get("speed", "")).strip() not in ("", "0"):
                    sub["speed"] = repr(float(sub["speed"]) * f)
                groups.append(sub)
            continue
        if f != 1 and str(g.get("speed", "")).strip() not in ("", "0"):
            try:
                g["speed"] = repr(float(g["speed"]) * f)
            except ValueError:
                pass
        if dep == "same":
            g["departure_time"] = "0"
        elif dep == "spread":
            g["departure_time"] = repr(i * gap)
        groups.append(g)
    if f != 1:
        cfg["default_speed"] = float(cfg.get("default_speed", 1.2)) * f
    edges = edges_in
    closed = set(sc.get("closed_stairs") or [])
    if closed:
        ids = {nid for s in stair_sides(nodes_in) if s["key"] in closed for nid in s["node_ids"]}
        edges = [e for e in edges_in if e["from_node"] not in ids and e["to_node"] not in ids]
    if dep == "spread":  # 늦게 출발하는 그룹도 끝까지 보이도록 시간을 늘린다
        cfg["simulation_duration"] = max(float(cfg.get("simulation_duration", 180)), (len(groups_in) - 1) * gap + 150)
    if dep == "split":
        cfg["simulation_duration"] = max(float(cfg.get("simulation_duration", 180)), brk)
    return nodes_in, edges, groups, cfg


def split_counts(size: int, shares: dict) -> dict:
    """인원을 비율대로 나눈다. 합이 원래 인원과 같도록 남는 인원은 소수점이 큰 쪽부터 1명씩."""
    keys = [k for k in ("early", "middle", "late") if float(shares.get(k, 0)) > 0]
    tot = sum(float(shares[k]) for k in keys) or 1
    raw = {k: size * float(shares[k]) / tot for k in keys}
    out = {k: int(raw[k]) for k in keys}
    for k in sorted(keys, key=lambda k: raw[k] - out[k], reverse=True)[: size - sum(out.values())]:
        out[k] += 1
    return out


def split_group(g: dict, shares: dict, brk: float, margin: float) -> list[dict]:
    """한 반을 출발 시점이 다른 작은 그룹으로 나눈다. ID 는 원래 ID 뒤에 -1(일찍) -2(중간) -3(늦게)."""
    try:
        size = int(float(g.get("group_size") or 0))
    except ValueError:
        size = 0
    out = []
    for k, n in split_counts(size, shares).items():
        if n <= 0:
            continue
        sub = {**g, "group_id": g['group_id'] + '-' + str({'early': 1, 'middle': 2, 'late': 3}[k]), "group_size": str(n)}
        if k == "early":
            sub["departure_time"], sub["arrive_by"] = "0", ""
        elif k == "middle":
            sub["departure_time"], sub["arrive_by"] = repr(brk / 2), ""
        else:
            sub["departure_time"], sub["arrive_by"] = "", repr(brk - margin)
        out.append(sub)
    return out
