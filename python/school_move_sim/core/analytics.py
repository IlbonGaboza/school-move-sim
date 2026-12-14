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
