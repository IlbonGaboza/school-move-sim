"""셀: 엣지를 n 등분한 작은 구역."""
from __future__ import annotations


def build_cells(nodes: dict, edges: dict) -> dict:
    cells = {}
    for e in edges.values():
        A, B = nodes[e.a], nodes[e.b]
        for k in range(e.n):
            r = (k + 0.5) / e.n
            cells[f"{e.id}#{k}"] = {
                "cell_id": f"{e.id}#{k}", "edge_id": e.id, "k": k,
                "floor": A["floor"] if A["floor"] == B["floor"] else (A["floor"] if r < 0.5 else B["floor"]),
                "x": A["x"] + (B["x"] - A["x"]) * r, "y": A["y"] + (B["y"] - A["y"]) * r,
                "cell_size": e.seg,
            }
    return cells

