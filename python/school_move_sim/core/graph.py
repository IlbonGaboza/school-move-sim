"""학교 네트워크: 노드·엣지 표준화와 NetworkX 그래프 생성."""
from __future__ import annotations

import math
from dataclasses import dataclass

import networkx as nx

from .util import edge_id


@dataclass
class Edge:
    id: str
    a: str          # 사전순 앞 노드
    b: str          # 사전순 뒤 노드
    length: float
    n: int          # 셀 개수
    seg: float      # 셀 하나의 길이


def build_nodes(nodes_in) -> dict:
    nodes = {}
    for n in nodes_in:
        floor = float(n["floor"])
        nodes[n["node_id"]] = {
            "id": n["node_id"],
            "floor": int(floor) if floor.is_integer() else floor,
            "type": n.get("node_type", ""),
            "label": n.get("label") or n["node_id"],
            "label_ja": n.get("label_ja") or n.get("label") or n["node_id"],
            "x": float(n["x"]),
            "y": float(n["y"]),
        }
        # 선택: 방 크기 (3D 화면이 방을 그릴 때만 쓴다. 계산에는 쓰지 않는다)
        for k, key in (("width_m", "w"), ("depth_m", "d")):
            try:
                v = float(n.get(k) or "")
                if v > 0: nodes[n["node_id"]][key] = v
            except ValueError:
                pass
    return nodes


def build_graph(nodes: dict, edges_in, cell_size: float, warnings: list):
    """통행 가능한 엣지만으로 그래프를 만들고, 엣지를 cell_size에 가까운 같은 길이 칸으로 나눈다."""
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
        eid = edge_id(u, v)
        if eid in edges:
            warnings.append(f"edge {eid}: duplicate ignored")
            continue
        n = max(1, math.floor(length / cell_size + 0.5))  # JS Math.round 과 같게
        edges[eid] = Edge(eid, a, b, length, n, length / n)
        G.add_edge(a, b, length=length, id=eid)
    return G, edges
