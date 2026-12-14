"""교내 학생 이동 시뮬레이션 엔진 (Python판).

웹판(sim-engine.js)과 같은 규칙으로 동작하며, 같은 입력이면 같은 CSV를 출력한다.
경로 탐색은 NetworkX(Dijkstra)를 사용한다.
"""
from __future__ import annotations

import csv
import math
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import networkx as nx

EPS = 1e-9

DEFAULT_CONFIG = {
    "simulation_step_seconds": 1,       # 가정값
    "cell_size": 2.0,                   # 가정값 (m)
    "merge_time_tolerance_seconds": 2,  # 가정값
    "default_speed": 1.2,               # 가정값 (m/s)
    "simulation_duration": 180,         # 가정값 (s)
    "path_tie_rule": "fixed",           # fixed | random
    "random_seed": 42,
}

COLS = {
    "positions": ["group_id", "time", "cell_id", "edge_id", "floor", "x", "y"],
    "merges": ["cell_id", "location", "edge_id", "floor", "x", "y", "time", "time_end",
               "group_ids", "group_count", "total_people"],
    "cell_summary": ["cell_id", "edge_id", "floor", "x", "y", "groups_passed", "people_passed",
                     "merge_events", "merge_steps", "max_groups_same_time"],
    "group_summary": ["group_id", "origin_node", "destination_node", "departure_time", "group_size",
                      "speed", "path_length", "arrival_time", "shortest_path_count", "path"],
    "cells": ["cell_id", "edge_id", "node_id", "floor", "x", "y", "cell_size"],
}
FILES = {
    "positions": "positions.csv",
    "merges": "merge_candidates.csv",
    "cell_summary": "cell_summary.csv",
    "group_summary": "group_summary.csv",
    "cells": "cells.csv",
}


# ---------- 공통 유틸 ----------
def fmt(x) -> str:
    """소수 셋째 자리 반올림(0.5는 0에서 먼 쪽) 후 끝의 0 제거. JS toFixed(3)과 같은 결과."""
    d = Decimal(float(x)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    s = format(d, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def mulberry32(seed: int):
    """웹판과 같은 난수열을 내는 32비트 난수 생성기."""
    a = seed & 0xFFFFFFFF
    M = 0xFFFFFFFF

    def imul(x, y):
        return (x * y) & M

    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & M
        t = imul(a ^ (a >> 15), a | 1)
        t = (t ^ ((t + imul(t ^ (t >> 7), t | 61)) & M)) & M
        return ((t ^ (t >> 14)) & M) / 4294967296

    return rnd


def parse_time(v) -> float:
    s = str(v).strip()
    if ":" in s:
        m, sec = s.split(":")[:2]
        return float(m) * 60 + float(sec)
    return float(s)


def read_csv(path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as fh:
        return [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in csv.DictReader(fh)
                if any((v or "").strip() for v in row.values())]


def write_csv(path, rows, cols):
    with open(path, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(cols)
        for r in rows:
            w.writerow([r.get(c, "") for c in cols])


# ---------- 모델 ----------
@dataclass
class Edge:
    id: str
    a: str
    b: str
    length: float
    n: int
    seg: float


@dataclass
class Group:
    id: str
    origin: str
    dest: str
    dep: float
    size: int
    speed: float
    path: list
    legs: list  # (u, v, Edge, start)
    total: float
    tie_count: int


@dataclass
class Result:
    config: dict
    nodes: dict
    edges: dict
    cells: dict
    groups: list
    positions: list = field(default_factory=list)
    merges: list = field(default_factory=list)
    cell_summary: list = field(default_factory=list)
    group_summary: list = field(default_factory=list)
    cell_rows: list = field(default_factory=list)
    frames: list = field(default_factory=list)
    cand_at: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    dt: float = 1.0
    S: int = 0

    def tables(self):
        return {"positions": self.positions, "merges": self.merges, "cell_summary": self.cell_summary,
                "group_summary": self.group_summary, "cells": self.cell_rows}


def simulate(nodes_in, edges_in, groups_in, cfg_in=None) -> Result:
    cfg = dict(DEFAULT_CONFIG)
    cfg.update(cfg_in or {})
    dt, cs = float(cfg["simulation_step_seconds"]), float(cfg["cell_size"])
    if not (dt > 0 and cs > 0):
        raise ValueError("simulation_step_seconds and cell_size must be > 0")
    warnings = []

    nodes = {}
    for n in nodes_in:
        nodes[n["node_id"]] = {"id": n["node_id"], "floor": float(n["floor"]), "type": n.get("node_type", ""),
                               "label": n.get("label") or n["node_id"],
                               "x": float(n["x"]), "y": float(n["y"])}
        if nodes[n["node_id"]]["floor"].is_integer():
            nodes[n["node_id"]]["floor"] = int(nodes[n["node_id"]]["floor"])

    G = nx.Graph()
    G.add_nodes_from(nodes)
    edges = {}
    for e in edges_in:
        u, v = e["from_node"], e["to_node"]
        if u not in nodes or v not in nodes:
            warnings.append(f"edge {u}-{v}: unknown node")
            continue
        if str(e.get("accessible", "1") or "1") == "0":
            continue
        length = float(e["length"])
        if not length > 0:
            warnings.append(f"edge {u}-{v}: length must be > 0")
            continue
        a, b = (u, v) if u <= v else (v, u)
        eid = f"{a}~{b}"
        if eid in edges:
            warnings.append(f"edge {eid}: duplicate ignored")
            continue
        # JS Math.round 과 맞추기 위해 floor(x+0.5)
        n = max(1, math.floor(length / cs + 0.5))
        edges[eid] = Edge(eid, a, b, length, n, length / n)
        G.add_edge(a, b, length=length, id=eid)

    # 셀: 엣지를 n 등분
    cells = {}
    for e in edges.values():
        A, B = nodes[e.a], nodes[e.b]
        for k in range(e.n):
            r = (k + 0.5) / e.n
            cells[f"{e.id}#{k}"] = {"cell_id": f"{e.id}#{k}", "edge_id": e.id, "k": k,
                                   "floor": A["floor"] if A["floor"] == B["floor"] else (A["floor"] if r < 0.5 else B["floor"]),
                                   "x": A["x"] + (B["x"] - A["x"]) * r, "y": A["y"] + (B["y"] - A["y"]) * r,
                                   "cell_size": e.seg}

    def shortest_paths(src, dst):
        dist = nx.single_source_dijkstra_path_length(G, src, weight="length")
        if dst not in dist:
            return []
        out = []

        def back(v, acc):
            if len(out) >= 1000:
                return
            if v == src:
                out.append([src] + acc)
                return
            for p in G.neighbors(v):
                w = G[p][v]["length"]
                if p in dist and abs(dist[p] + w - dist[v]) < EPS:
                    back(p, [v] + acc)

        back(dst, [])
        return sorted(out)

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
        paths = shortest_paths(o, d)
        r = rng()
        if not paths:
            warnings.append(f"{g['group_id']}: no path")
            continue
        path = paths[math.floor(r * len(paths))] if cfg["path_tie_rule"] == "random" else paths[0]
        legs, cum = [], 0.0
        for i in range(len(path) - 1):
            u, v = path[i], path[i + 1]
            e = edges[f"{u}~{v}" if u <= v else f"{v}~{u}"]
            legs.append((u, v, e, cum))
            cum += e.length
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
        groups.append(Group(g["group_id"], o, d, parse_time(g["departure_time"]), size, speed, path, legs, cum, len(paths)))
    order = {g.id: i for i, g in enumerate(groups)}
    size_of = {g.id: g.size for g in groups}

    S = math.floor(float(cfg["simulation_duration"]) / dt + EPS)
    res = Result(cfg, nodes, edges, cells, groups, warnings=warnings, dt=dt, S=S)
    occ = []
    for s in range(S + 1):
        t = s * dt
        cells_at, fr = {}, []
        for g in groups:
            if t < g.dep:
                continue
            dist = g.speed * (t - g.dep)
            if dist >= g.total:
                continue
            i = len(g.legs) - 1
            while i > 0 and g.legs[i][3] > dist:
                i -= 1
            u, v, e, start = g.legs[i]
            o = dist - start
            off_a = o if u == e.a else e.length - o
            k = min(e.n - 1, math.floor(off_a / e.seg))
            cid = f"{e.id}#{k}"
            U, V, r = nodes[u], nodes[v], o / e.length
            x, y = U["x"] + (V["x"] - U["x"]) * r, U["y"] + (V["y"] - U["y"]) * r
            floor = U["floor"] if r < 0.5 else V["floor"]
            res.positions.append({"group_id": g.id, "time": fmt(t), "cell_id": cid, "edge_id": e.id,
                                  "floor": floor, "x": fmt(x), "y": fmt(y)})
            fr.append({"id": g.id, "x": x, "y": y, "floor": floor, "U": u, "V": v, "r": r, "cell": cid})
            cells_at.setdefault(cid, []).append(g.id)
        occ.append(cells_at)
        res.frames.append(fr)

    # 합류 후보
    W = math.floor(float(cfg["merge_time_tolerance_seconds"]) / dt + EPS)
    open_ev, stats = {}, {}

    def stat(c):
        return stats.setdefault(c, {"groups": [], "merge_events": 0, "merge_steps": 0, "max_groups": 0})

    def close(cid, ev):
        c = cells[cid]
        res.merges.append({"cell_id": cid, "edge_id": c["edge_id"], "floor": c["floor"],
                           "location": f"{c['floor']}F:{c['edge_id']}", "x": fmt(c["x"]), "y": fmt(c["y"]),
                           "time": fmt(ev["start"] * dt), "time_end": fmt(ev["last"] * dt),
                           "group_ids": ";".join(ev["ids"]), "group_count": len(ev["ids"]),
                           "total_people": sum(size_of[i] for i in ev["ids"]), "_s": ev["start"]})
        stat(cid)["merge_events"] += 1

    for s in range(S + 1):
        now = set()
        for cid, ids in occ[s].items():
            st = stat(cid)
            for i in ids:
                if i not in st["groups"]:
                    st["groups"].append(i)
            st["max_groups"] = max(st["max_groups"], len(ids))
            seen = set()
            for s2 in range(max(0, s - W), s + 1):
                seen.update(occ[s2].get(cid, []))
            if len(seen) < 2:
                continue
            ids2 = sorted(seen, key=order.get)
            key = ";".join(ids2)
            now.add(cid)
            st["merge_steps"] += 1
            ev = open_ev.get(cid)
            if ev and ev["key"] == key and ev["last"] == s - 1:
                ev["last"] = s
            else:
                if ev:
                    close(cid, ev)
                open_ev[cid] = {"key": key, "ids": ids2, "start": s, "last": s}
        for cid in list(open_ev):
            if cid not in now:
                close(cid, open_ev.pop(cid))
        res.cand_at.append(now)
    for cid, ev in list(open_ev.items()):
        close(cid, ev)
    res.merges.sort(key=lambda m: (m["_s"], m["cell_id"]))
    for m in res.merges:
        del m["_s"]

    for cid in sorted(stats):
        st, c = stats[cid], cells[cid]
        res.cell_summary.append({"cell_id": cid, "edge_id": c["edge_id"], "floor": c["floor"], "x": fmt(c["x"]),
                                 "y": fmt(c["y"]), "groups_passed": len(st["groups"]),
                                 "people_passed": sum(size_of[i] for i in st["groups"]),
                                 "merge_events": st["merge_events"], "merge_steps": st["merge_steps"],
                                 "max_groups_same_time": st["max_groups"]})

    res.group_summary = [{"group_id": g.id, "origin_node": g.origin, "destination_node": g.dest,
                          "departure_time": fmt(g.dep), "group_size": g.size, "speed": fmt(g.speed),
                          "path_length": fmt(g.total), "arrival_time": fmt(g.dep + g.total / g.speed),
                          "shortest_path_count": g.tie_count, "path": ">".join(g.path)} for g in groups]
    res.cell_rows = [{"cell_id": c["cell_id"], "edge_id": c["edge_id"], "node_id": "", "floor": c["floor"],
                      "x": fmt(c["x"]), "y": fmt(c["y"]), "cell_size": fmt(c["cell_size"])} for c in cells.values()]
    return res


def load_dir(data_dir) -> tuple:
    d = Path(data_dir)
    return read_csv(d / "nodes.csv"), read_csv(d / "edges.csv"), read_csv(d / "groups.csv")


def save_outputs(res: Result, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for key, rows in res.tables().items():
        write_csv(out / FILES[key], rows, COLS[key])
