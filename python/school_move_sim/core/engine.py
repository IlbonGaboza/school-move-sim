"""전체 시뮬레이션 실행: 그래프 → 경로 → 이동 → 셀 → 합류 판정 → 집계."""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from .cells import build_cells
from .graph import build_graph, build_nodes
from .merge import interval_events, step_candidates
from .movement import Group, cell_visits, make_legs, position_at
from .pathfinding import choose_path, shortest_paths
from .util import EPS, fmt, mulberry32, parse_time

MODEL_VERSION = "0.2.0"

DEFAULT_CONFIG = {
    "simulation_step_seconds": 1,       # 가정값
    "cell_size": 2.0,                   # 가정값 (m)
    "merge_time_tolerance_seconds": 2,  # 가정값
    "default_speed": 1.2,               # 가정값 (m/s)
    "simulation_duration": 180,         # 가정값 (s)
    "path_tie_rule": "fixed",           # fixed | random
    "random_seed": 42,
    "merge_mode": "proximity",          # overlap | proximity (merge_events.csv 에만 적용)
}


@dataclass
class Result:
    config: dict
    nodes: dict
    edges: dict
    cells: dict
    groups: list
    positions: list = field(default_factory=list)
    merges: list = field(default_factory=list)
    events: list = field(default_factory=list)
    cell_summary: list = field(default_factory=list)
    group_summary: list = field(default_factory=list)
    cell_rows: list = field(default_factory=list)
    frames: list = field(default_factory=list)
    cand_at: list = field(default_factory=list)
    visits: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    dt: float = 1.0
    S: int = 0

    def tables(self):
        return {"positions": self.positions, "merges": self.merges, "events": self.events,
                "cell_summary": self.cell_summary, "group_summary": self.group_summary, "cells": self.cell_rows}


def _build_groups(groups_in, nodes, G, edges, cfg, warnings):
    rng = mulberry32(int(cfg["random_seed"]))
    groups = []
    for g in groups_in:
        o, d = g["origin_node"], g["destination_node"]
        if o not in nodes or d not in nodes:
            warnings.append(f"{g['group_id']}: unknown node")
            continue
        if o == d:
            warnings.append(f"{g['group_id']}: origin = destination")
            continue
        paths = shortest_paths(G, o, d)
        r = rng()  # 경로 수와 상관없이 그룹마다 하나씩 소비 (웹판과 같은 난수열)
        if not paths:
            warnings.append(f"{g['group_id']}: no path")
            continue
        path = choose_path(paths, cfg["path_tie_rule"], r)
        legs, total = make_legs(path, edges)
        sp_raw = g.get("speed", "")
        try:
            sp = float(sp_raw)
        except ValueError:
            sp = 0.0
        speed = sp if sp_raw != "" and sp > 0 else float(cfg["default_speed"])
        try:
            size = int(float(g.get("group_size") or 0))
        except ValueError:
            size = 0
        # 출발 시각: departure_time 이 있으면 그대로, 없고 arrive_by 가 있으면 "그 시각에 도착하도록" 거꾸로 계산
        if str(g.get("departure_time", "")).strip() != "":
            dep = parse_time(g["departure_time"])
        else:
            dep = max(0.0, parse_time(g["arrive_by"]) - total / speed)
        groups.append(Group(g["group_id"], o, d, dep, size, speed, path, legs, total, len(paths), str(g.get("class_id") or "").strip()))
    return groups


def simulate(nodes_in, edges_in, groups_in, cfg_in=None) -> Result:
    cfg = dict(DEFAULT_CONFIG)
    cfg.update(cfg_in or {})
    dt, cs = float(cfg["simulation_step_seconds"]), float(cfg["cell_size"])
    if not (dt > 0 and cs > 0):
        raise ValueError("simulation_step_seconds and cell_size must be > 0")
    warnings = []

    nodes = build_nodes(nodes_in)
    G, edges = build_graph(nodes, edges_in, cs, warnings)
    cells = build_cells(nodes, edges)
    groups = _build_groups(groups_in, nodes, G, edges, cfg, warnings)
    order = {g.id: i for i, g in enumerate(groups)}
    size_of = {g.id: g.size for g in groups}

    S = math.floor(float(cfg["simulation_duration"]) / dt + EPS)
    res = Result(cfg, nodes, edges, cells, groups, warnings=warnings, dt=dt, S=S)

    # 시각별 위치
    occ = []
    for s in range(S + 1):
        t = s * dt
        cells_at, fr = {}, []
        for g in groups:
            p = position_at(g, t, nodes)
            if p is None:
                continue
            res.positions.append({"group_id": g.id, "time": fmt(t), "cell_id": p["cell"], "edge_id": p["edge"],
                                  "floor": p["floor"], "x": fmt(p["x"]), "y": fmt(p["y"])})
            fr.append({"id": g.id, **p})
            cells_at.setdefault(p["cell"], []).append(g.id)
        occ.append(cells_at)
        res.frames.append(fr)

    # 합류 후보: 시간 간격 기반 (기존 호환) + 연속 시간 이벤트
    tol = float(cfg["merge_time_tolerance_seconds"])
    res.merges, stats, res.cand_at = step_candidates(occ, cells, order, size_of, dt, tol)
    res.visits = [v for g in groups for v in cell_visits(g)]
    res.events = interval_events(res.visits, cells, order, size_of, cfg["merge_mode"], tol,
                                 t_max=float(cfg["simulation_duration"]), team_of={g.id: g.team for g in groups})

    for cid in sorted(stats):
        st, c = stats[cid], cells[cid]
        res.cell_summary.append({"cell_id": cid, "edge_id": c["edge_id"], "floor": c["floor"], "x": fmt(c["x"]),
                                 "y": fmt(c["y"]), "groups_passed": len(st["groups"]),
                                 "people_passed": sum(size_of[i] for i in st["groups"]),
                                 "merge_events": st["merge_events"], "merge_steps": st["merge_steps"],
                                 "max_groups_same_time": st["max_groups"]})
    res.group_summary = [{"group_id": g.id, "origin_node": g.origin, "destination_node": g.dest,
                          "departure_time": fmt(g.dep), "group_size": g.size, "speed": fmt(g.speed),
                          "path_length": fmt(g.total), "arrival_time": fmt(g.arrival),
                          "shortest_path_count": g.tie_count, "path": ">".join(g.path)} for g in groups]
    res.cell_rows = [{"cell_id": c["cell_id"], "edge_id": c["edge_id"], "node_id": "", "floor": c["floor"],
                      "x": fmt(c["x"]), "y": fmt(c["y"]), "cell_size": fmt(c["cell_size"])} for c in cells.values()]
    return res
