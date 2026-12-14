"""결과 분석: 셀 단위 합류 이벤트를 '만남' 단위로 묶고 요약한다.

두 그룹이 엇갈려 지나가면 이어진 여러 셀에서 각각 이벤트가 생긴다. 같은 두 그룹의 이벤트가
시간상 이어지면(다음 이벤트 시작 <= 앞 만남 끝 + 판정 시간 + 연결 여유) 하나의 만남으로 본다.
"""
from __future__ import annotations

JOIN_SLACK = 1.0  # 초. 이웃 셀 사이 이동 시간 정도의 여유


def encounters(events: list, tol: float) -> list:
    by_pair = {}
    for e in events:
        by_pair.setdefault((e["group_a"], e["group_b"]), []).append(e)
    out = []
    for (ga, gb), evs in by_pair.items():
        evs.sort(key=lambda e: float(e["time_start"]))
        cur = None
        for e in evs:
            t0, t1 = float(e["time_start"]), float(e["time_end"])
            ov = float(e.get("overlap_seconds", 0) or 0)
            if cur and t0 <= cur["time_end"] + tol + JOIN_SLACK:
                cur["time_end"] = max(cur["time_end"], t1)
                cur["cells"].append(e["cell_id"])
                if ov > cur["_best"]:
                    cur["_best"], cur["cell_id"] = ov, e["cell_id"]
                continue
            cur = {"group_a": ga, "group_b": gb, "time_start": t0, "time_end": t1, "cell_id": e["cell_id"],
                   "cells": [e["cell_id"]], "people": e["people"], "_best": ov}
            out.append(cur)
    out.sort(key=lambda m: (m["time_start"], m["cell_id"], m["group_a"], m["group_b"]))
    for i, m in enumerate(out, 1):
        m["encounter_id"] = f"M{i:03d}"
        m["time_start"] = round(m["time_start"], 3)
        m["time_end"] = round(m["time_end"], 3)
        del m["_best"]
    return out


def peak_load(visits: list, size_of: dict, t_max: float | None = None) -> dict:
    """셀마다 '같은 순간 그 칸에 있던 인원'의 최댓값과 그 시각 (연속 시간, 시간 간격과 무관).

    셀 방문 구간을 시간순으로 훑는다. 맞닿은 순간(한 그룹이 나가는 시각 = 다른 그룹이 들어오는 시각)도
    같이 있었던 것으로 센다 (overlap 판정과 같은 규칙).
    합류 후보처럼 실제 혼잡을 뜻하지는 않는다. 사람이 한꺼번에 몰릴 가능성을 보는 지표다.
    반환: {cell_id: (최대 인원, 그 인원이 처음 된 시각, 그때 같이 있던 그룹 수)}
    """
    by_cell = {}
    for v in visits:
        if t_max is not None and v["t_in"] > t_max:
            continue
        by_cell.setdefault(v["cell"], []).append(v)
    out = {}
    for cid, vs in by_cell.items():
        # 같은 시각이면 들어오는 쪽을 먼저 처리해서 맞닿은 순간을 포함한다
        ev = sorted([(v["t_in"], 0, size_of[v["group"]], 1) for v in vs] + [(v["t_out"], 1, -size_of[v["group"]], -1) for v in vs])
        cur, ng, best = 0, 0, (0, 0.0, 0)
        for t, _, d, dg in ev:
            cur += d
            ng += dg
            if cur > best[0]:
                best = (cur, round(t, 3), ng)
        out[cid] = best
    return out
