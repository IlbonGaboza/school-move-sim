"""이동 그룹: 경로를 따라 일정 속도로 이동. 시각별 위치와 셀 방문 구간을 계산한다."""
from __future__ import annotations

import math
from dataclasses import dataclass

from .util import edge_id


@dataclass
class Leg:
    u: str
    v: str
    edge: object
    start: float  # 경로 시작부터 이 구간 시작까지 거리


@dataclass
class Group:
    id: str
    origin: str
    dest: str
    dep: float
    size: int
    speed: float
    path: list
    legs: list
    total: float
    tie_count: int
    team: str = ""          # 선택: 같은 반(class_id). 같은 반끼리는 엇갈림으로 세지 않는다

    @property
    def arrival(self) -> float:
        return self.dep + self.total / self.speed


def make_legs(path: list, edges: dict):
    legs, cum = [], 0.0
    for i in range(len(path) - 1):
        u, v = path[i], path[i + 1]
        e = edges[edge_id(u, v)]
        legs.append(Leg(u, v, e, cum))
        cum += e.length
    return legs, cum


def position_at(g: Group, t: float, nodes: dict):
    """시각 t 의 위치. 출발 전·도착 후는 None."""
    if t < g.dep:
        return None
    dist = g.speed * (t - g.dep)
    if dist >= g.total:
        return None
    i = len(g.legs) - 1
    while i > 0 and g.legs[i].start > dist:
        i -= 1
    L = g.legs[i]
    e, o = L.edge, dist - L.start
    off_a = o if L.u == e.a else e.length - o
    k = min(e.n - 1, math.floor(off_a / e.seg))
    U, V, r = nodes[L.u], nodes[L.v], o / e.length
    return {
        "cell": f"{e.id}#{k}", "edge": e.id, "U": L.u, "V": L.v, "r": r,
        "x": U["x"] + (V["x"] - U["x"]) * r, "y": U["y"] + (V["y"] - U["y"]) * r,
        "floor": U["floor"] if r < 0.5 else V["floor"],
    }


def cell_visits(g: Group) -> list:
    """그룹이 지나는 셀과 연속 시간 [진입, 이탈] 구간 (시간 간격과 무관한 정확한 값)."""
    out = []
    for L in g.legs:
        e = L.edge
        ks = range(e.n) if L.u == e.a else range(e.n - 1, -1, -1)
        for k in ks:
            # 이 구간 안에서 셀 k 가 차지하는 거리 [o0, o1]
            if L.u == e.a:
                o0, o1 = k * e.seg, (k + 1) * e.seg
            else:
                o0, o1 = e.length - (k + 1) * e.seg, e.length - k * e.seg
            t0 = g.dep + (L.start + o0) / g.speed
            t1 = g.dep + (L.start + o1) / g.speed
            out.append({"cell": f"{e.id}#{k}", "group": g.id, "t_in": t0, "t_out": t1})
    return out
