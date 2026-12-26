"""조건 바꾸기(시나리오): 입력 데이터를 바꾼 사본을 만든다. 원본은 건드리지 않는다.

지원하는 조건
  speed_factor   : 모든 그룹의 걷는 속도 배율 (예 0.75, 1.25)
  departure      : plan(예정대로) | same(모두 0초에 동시 출발)
                   | rush(예정 출발 시각을 앞쪽으로 당김: 종 치자마자 몰림) | last(뒤쪽으로 밀어 끝날 때쯤 몰림)
                   | split(반 안에서 나눠 나감: groups.csv 출발 시각 / 쉬는 시간 중간 / 다음 종 직전에 도착하도록)
  split          : split 일 때 비율 {"early": 0.4, "middle": 0.4, "late": 0.2}
  break_seconds  : 쉬는 시간 길이 (기본 600초 = 10분). middle 은 그 절반에 출발, late 는 종 치기 late_margin 초 전에 도착
  late_margin    : 기본 15초
  size_factor    : 반 인원 배율 (예 0.8, 1.2). 반올림, 최소 1명
  window_seconds : 출발 시각을 이 시간 안에 들어오게 늘이거나 줄인다 (쉬는 시간 길이를 바꿀 때)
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
    groups = []
    brk = float(sc.get("break_seconds", 600))
    shares = {"early": 0.4, "middle": 0.4, "late": 0.2, **(sc.get("split") or {})}
    deps = []
    for g in groups_in:
        try:
            deps.append(max(0.0, float(g.get("departure_time") or 0)))
        except ValueError:
            pass
    last_dep = max(deps) if deps else 0.0
    win = sc.get("window_seconds")
    stretch = (float(win) / last_dep) if win and last_dep > 0 else 1.0
    size_f = float(sc.get("size_factor", 1) or 1)
    for g in groups_in:
        g = dict(g)
        if size_f != 1:
            try:
                g["group_size"] = str(max(1, round(float(g.get("group_size") or 0) * size_f)))
            except ValueError:
                pass
        if (dep in ("rush", "last") or (dep == "plan" and stretch != 1)) and str(g.get("departure_time", "")).strip() != "":
            try:
                d0 = max(0.0, float(g["departure_time"]))
                W = last_dep * stretch
                d1 = d0 * stretch
                if dep == "rush":
                    d1 *= 0.3
                elif dep == "last":
                    d1 = W - (W - d1) * 0.3
                g["departure_time"] = repr(round(d1, 3))
            except ValueError:
                pass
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
        groups.append(g)
    if f != 1:
        cfg["default_speed"] = float(cfg.get("default_speed", 1.2)) * f
    edges = edges_in
    closed = set(sc.get("closed_stairs") or [])
    if closed:
        ids = {nid for s in stair_sides(nodes_in) if s["key"] in closed for nid in s["node_ids"]}
        edges = [e for e in edges_in if e["from_node"] not in ids and e["to_node"] not in ids]
    if dep == "split":
        cfg["simulation_duration"] = max(float(cfg.get("simulation_duration", 180)), brk)
    if win:   # 출발 시간대를 바꾸면 그만큼 지켜볼 시간도 (마지막 출발 + 2분, 최소 원래 길이의 절반)
        cfg["simulation_duration"] = max(float(win) + 120, float(cfg.get("simulation_duration", 180)) * 0.5)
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
    try:   # groups.csv 의 출발 시각을 기준으로 삼는다 (일찍 = 그 시각, 중간 = 그 시각과 쉬는 시간 중간 중 늦은 쪽)
        base = max(0.0, float(g.get("departure_time") or 0))
    except ValueError:
        base = 0.0
    out = []
    for k, n in split_counts(size, shares).items():
        if n <= 0:
            continue
        sub = {**g, "group_id": g['group_id'] + '-' + str({'early': 1, 'middle': 2, 'late': 3}[k]), "group_size": str(n)}
        if k == "early":
            sub["departure_time"], sub["arrive_by"] = repr(base), ""
        elif k == "middle":
            sub["departure_time"], sub["arrive_by"] = repr(max(base, brk / 2)), ""
        else:
            sub["departure_time"], sub["arrive_by"] = "", repr(brk - margin)
        out.append(sub)
    return out
