"""합류 후보 판정.

두 가지 결과를 만든다.
1) 시간 간격 기반 후보 (merge_candidates.csv) — 웹판과 같은 규칙. 기존 결과 호환용.
2) 연속 시간 기반 이벤트 (merge_events.csv) — 셀 진입·이탈 시각으로 두 그룹씩 비교.
   - overlap   : 동시 점유. 두 그룹이 셀에 있던 구간이 겹치거나 맞닿음.
   - proximity : 시간 근접. 두 구간 사이 간격이 판정 시간 이하 (겹침 포함).
"""
from __future__ import annotations

import math

from .util import EPS, fmt

MERGE_MODES = ("overlap", "proximity")


def step_candidates(occ: list, cells: dict, order: dict, size_of: dict, dt: float, tol: float):
    """occ[s] = {cell_id: [group_id, ...]}. 같은 셀·같은 그룹 조합이 이어지면 1건."""
    W = math.floor(tol / dt + EPS)
    open_ev, stats, merges, cand_at = {}, {}, [], []

    def stat(c):
        return stats.setdefault(c, {"groups": [], "merge_events": 0, "merge_steps": 0, "max_groups": 0})

    def close(cid, ev):
        c = cells[cid]
        merges.append({"cell_id": cid, "edge_id": c["edge_id"], "floor": c["floor"],
                       "location": f"{c['floor']}F:{c['edge_id']}", "x": fmt(c["x"]), "y": fmt(c["y"]),
                       "time": fmt(ev["start"] * dt), "time_end": fmt(ev["last"] * dt),
                       "group_ids": ";".join(ev["ids"]), "group_count": len(ev["ids"]),
                       "total_people": sum(size_of[i] for i in ev["ids"]), "_s": ev["start"]})
        stat(cid)["merge_events"] += 1

    for s in range(len(occ)):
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
        cand_at.append(now)
    for cid, ev in list(open_ev.items()):
        close(cid, ev)
    merges.sort(key=lambda m: (m["_s"], m["cell_id"]))
    for m in merges:
        del m["_s"]
    return merges, stats, cand_at


def interval_events(visits: list, cells: dict, order: dict, size_of: dict, mode: str, tol: float,
                    t_max: float | None = None, team_of: dict | None = None) -> list:
    """셀 방문 구간을 두 그룹씩 비교해 합류 이벤트를 만든다.

    gap = max(0, 늦게 들어온 시각 - 먼저 나간 시각)
    overlap   : 두 구간이 겹치거나 맞닿음 (늦게 들어온 시각 <= 먼저 나간 시각).
                마주 오던 두 그룹이 셀 경계에서 정확히 스치는 경우도 놓치지 않기 위해 맞닿음을 포함한다.
    proximity : gap <= tol
    """
    if mode not in MERGE_MODES:
        raise ValueError(f"merge_mode must be one of {MERGE_MODES}")
    by_cell = {}
    for v in visits:
        if t_max is not None and v["t_in"] > t_max:
            continue
        by_cell.setdefault(v["cell"], []).append(v)
    out = []
    for cid, vs in by_cell.items():
        vs.sort(key=lambda v: (v["t_in"], order[v["group"]]))
        for i in range(len(vs)):
            for j in range(i + 1, len(vs)):
                a, b = vs[i], vs[j]
                if a["group"] == b["group"]:
                    continue
                if team_of and team_of.get(a["group"]) and team_of.get(a["group"]) == team_of.get(b["group"]):
                    continue            # 같은 반 친구끼리 앞뒤로 걷는 것은 엇갈림이 아니다
                late_in, early_out = max(a["t_in"], b["t_in"]), min(a["t_out"], b["t_out"])
                gap = max(0.0, late_in - early_out)
                hit = (late_in <= early_out + EPS) if mode == "overlap" else (gap <= tol + EPS)
                if not hit:
                    continue
                ga, gb = sorted([a["group"], b["group"]], key=order.get)
                c = cells[cid]
                out.append({"cell_id": cid, "edge_id": c["edge_id"], "floor": c["floor"],
                            "x": fmt(c["x"]), "y": fmt(c["y"]), "mode": mode,
                            "group_a": ga, "group_b": gb,
                            "time_start": fmt(min(late_in, early_out)), "time_end": fmt(max(late_in, early_out)),
                            "overlap_seconds": fmt(max(0.0, early_out - late_in)), "gap_seconds": fmt(gap),
                            "people": size_of[ga] + size_of[gb], "_t": min(late_in, early_out)})
    out.sort(key=lambda e: (e["_t"], e["cell_id"], order[e["group_a"]], order[e["group_b"]]))
    for i, e in enumerate(out, 1):
        e["event_id"] = f"E{i:04d}"
        del e["_t"]
    return out
