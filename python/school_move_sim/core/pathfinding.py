"""최단 경로 탐색. 통로 길이를 가중치로 하는 Dijkstra(NetworkX)."""
from __future__ import annotations

import math

import networkx as nx

from .util import EPS


def shortest_paths(G, src: str, dst: str, limit: int = 1000) -> list:
    """길이가 같은 최단 경로를 모두 찾아 노드 ID 사전순으로 정렬해 돌려준다."""
    dist = nx.single_source_dijkstra_path_length(G, src, weight="length")
    if dst not in dist:
        return []
    out = []

    def back(v, acc):
        if len(out) >= limit:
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


def choose_path(paths: list, rule: str, r: float):
    """rule: fixed = 사전순 첫 경로, random = 시드 고정 난수 r 로 선택."""
    if not paths:
        return None
    return paths[math.floor(r * len(paths))] if rule == "random" else paths[0]
