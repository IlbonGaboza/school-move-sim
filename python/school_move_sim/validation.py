"""입력 데이터 검증: 시뮬레이션 전에 오류와 누락을 찾는다.

level
  error   : 그대로 돌리면 결과가 틀리거나 그룹이 빠짐. 실행 전에 고쳐야 함.
  warning : 돌릴 수는 있지만 확인이 필요함.
  info    : 참고 (예: 가정값으로 넣은 길이 개수).
"""
from __future__ import annotations

import networkx as nx

from core.util import parse_time

REQUIRED = {
    "nodes": ["node_id", "floor", "node_type", "x", "y"],
    "edges": ["from_node", "to_node", "length"],
    "groups": ["group_id", "origin_node", "destination_node", "group_size"],  # + departure_time 또는 arrive_by
}
NODE_TYPES = {"classroom", "corridor", "stairs", "special", "entrance", "toilet", "other"}


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def validate(nodes_in, edges_in, groups_in, floors_in=None) -> list[dict]:
    issues = []

    def add(level, code, ref, msg):
        issues.append({"level": level, "code": code, "ref": ref, "message": msg})

    # 1. 필수 열
    for name, rows in (("nodes", nodes_in), ("edges", edges_in), ("groups", groups_in)):
        if not rows:
            add("error", "empty_file", f"{name}.csv", f"{name}.csv 에 행이 없습니다")
            continue
        missing = [c for c in REQUIRED[name] if c not in rows[0]]
        if missing:
            add("error", "missing_column", f"{name}.csv", f"{name}.csv 에 열이 없습니다: {', '.join(missing)}")
    if any(i["code"] in ("empty_file", "missing_column") for i in issues):
        return issues

    # 2. 노드
    nodes = {}
    for n in nodes_in:
        nid = n["node_id"]
        if not nid:
            add("error", "node_id_empty", "nodes.csv", "node_id 가 비어 있는 행이 있습니다")
            continue
        if nid in nodes:
            add("error", "node_duplicate", nid, f"노드 ID {nid} 가 두 번 이상 나옵니다")
        if _num(n["floor"]) is None or _num(n["x"]) is None or _num(n["y"]) is None:
            add("error", "node_number", nid, f"노드 {nid} 의 floor/x/y 가 숫자가 아닙니다")
            continue
        if n["node_type"] and n["node_type"] not in NODE_TYPES:
            add("warning", "node_type_unknown", nid, f"노드 {nid} 의 node_type '{n['node_type']}' 은 알 수 없는 종류입니다")
        nodes[nid] = {"floor": _num(n["floor"]), "type": n["node_type"]}

    if floors_in is not None:
        known = {_num(f.get("floor_id")) for f in floors_in}
        for f in sorted({v["floor"] for v in nodes.values()}):
            if f not in known:
                add("warning", "floor_missing", f"floor {f:g}", f"{f:g}층이 floors.csv 에 없습니다")

    # 3. 엣지
    G = nx.Graph()
    G.add_nodes_from(nodes)
    seen, assumed = set(), 0
    for e in edges_in:
        u, v = e["from_node"], e["to_node"]
        ref = f"{u}-{v}"
        if u not in nodes or v not in nodes:
            bad = [x for x in (u, v) if x not in nodes]
            add("error", "edge_unknown_node", ref, f"통로 {ref} 가 없는 노드를 가리킵니다: {', '.join(bad)}")
            continue
        if u == v:
            add("error", "edge_self_loop", ref, f"통로 {ref} 의 양 끝이 같은 노드입니다")
            continue
        length = _num(e["length"])
        if length is None or length <= 0:
            add("error", "edge_length", ref, f"통로 {ref} 의 길이가 0 이하이거나 숫자가 아닙니다")
            continue
        key = tuple(sorted((u, v)))
        if key in seen:
            add("warning", "edge_duplicate", ref, f"통로 {ref} 가 두 번 나옵니다 (뒤의 것은 무시)")
            continue
        seen.add(key)
        if str(e.get("length_is_assumed", "")) == "1":
            assumed += 1
        fu, fv = nodes[u]["floor"], nodes[v]["floor"]
        if fu != fv:
            if not (nodes[u]["type"] == "stairs" and nodes[v]["type"] == "stairs"):
                add("warning", "floor_link_not_stairs", ref, f"통로 {ref} 가 다른 층을 잇지만 양 끝이 모두 계단이 아닙니다")
            if abs(fu - fv) != 1:
                add("warning", "stairs_skip_floor", ref, f"통로 {ref} 가 {abs(fu - fv):g}개 층을 한 번에 잇습니다")
        if str(e.get("accessible", "1") or "1") == "0":
            continue
        G.add_edge(u, v, length=length)
    if assumed:
        add("info", "length_assumed", "edges.csv", f"통로 {assumed}개의 길이가 가정값입니다 (length_is_assumed=1)")

    for nid in nodes:
        if G.degree(nid) == 0:
            add("warning", "node_isolated", nid, f"노드 {nid} 에 연결된 통행 가능 통로가 없습니다")
    comps = list(nx.connected_components(G.subgraph([n for n in nodes if G.degree(n) > 0])))
    if len(comps) > 1:
        sizes = sorted((len(c) for c in comps), reverse=True)
        add("warning", "graph_split", "edges.csv", f"건물 네트워크가 {len(comps)}조각으로 나뉘어 있습니다 (노드 수 {sizes})")

    # 4. 이동 그룹
    gids = set()
    for g in groups_in:
        gid = g["group_id"] or "(빈 ID)"
        if gid in gids:
            add("error", "group_duplicate", gid, f"그룹 ID {gid} 가 두 번 이상 나옵니다")
        gids.add(gid)
        o, d = g["origin_node"], g["destination_node"]
        bad = [x for x in (o, d) if x not in nodes]
        if bad:
            add("error", "group_unknown_node", gid, f"그룹 {gid} 의 출발지·목적지가 없는 노드입니다: {', '.join(bad)}")
        elif o == d:
            add("error", "group_same_place", gid, f"그룹 {gid} 의 출발지와 목적지가 같습니다")
        elif not nx.has_path(G, o, d):
            add("error", "group_no_path", gid, f"그룹 {gid} 는 {o} 에서 {d} 로 갈 수 있는 통로가 없습니다")
        size = _num(g["group_size"])
        if size is None or size <= 0:
            add("error", "group_size", gid, f"그룹 {gid} 의 인원이 비었거나 0 이하입니다")
        elif not float(size).is_integer():
            add("warning", "group_size_fraction", gid, f"그룹 {gid} 의 인원이 정수가 아닙니다")
        dep_raw, arr_raw = str(g.get("departure_time", "")).strip(), str(g.get("arrive_by", "")).strip()
        if not dep_raw and not arr_raw:
            add("error", "group_departure", gid, f"그룹 {gid} 에 출발 시각(departure_time)도 도착 시각(arrive_by)도 없습니다")
        for col, raw in (("departure_time", dep_raw), ("arrive_by", arr_raw)):
            if not raw:
                continue
            try:
                if parse_time(raw) < 0:
                    add("error", "group_departure", gid, f"그룹 {gid} 의 {col} 이 음수입니다")
            except ValueError:
                add("error", "group_departure", gid, f"그룹 {gid} 의 {col} 을 읽을 수 없습니다: '{raw}'")
        sp = g.get("speed", "")
        if sp != "" and (_num(sp) is None or _num(sp) <= 0):
            add("error", "group_speed", gid, f"그룹 {gid} 의 속도가 0 이하이거나 숫자가 아닙니다")
        elif _num(sp) and not (0.3 <= _num(sp) <= 3.0):
            add("warning", "group_speed_range", gid, f"그룹 {gid} 의 속도 {sp}m/s 는 보행 속도로 보기 어렵습니다")
        if d in nodes and nodes[d]["type"] == "corridor":
            add("warning", "group_dest_corridor", gid, f"그룹 {gid} 의 목적지가 복도 노드입니다")
    return issues


def has_errors(issues) -> bool:
    return any(i["level"] == "error" for i in issues)
