"""FastAPI 서버: React 화면이 Python 시뮬레이션 엔진을 쓰게 해 주는 얇은 층.

계산은 모두 python/school_move_sim/core 에서 하고, 여기서는 입력 확인·변환·응답 모양만 맡는다.
"""
from __future__ import annotations

import io
import json
import re
import os
import sys
import zipfile
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

ENGINE_DIR = Path(os.environ.get("ENGINE_DIR", Path(__file__).resolve().parent.parent / "python/school_move_sim"))
sys.path.insert(0, str(ENGINE_DIR))

from core.analytics import encounters, peak_load  # noqa: E402
from core.engine import DEFAULT_CONFIG, MODEL_VERSION, simulate  # noqa: E402
from core.merge import MERGE_MODES, interval_events  # noqa: E402
from core.scenarios import apply_scenario, stair_sides  # noqa: E402
from io_csv import COLS, FILES, load_dir, load_floors  # noqa: E402
from validation import has_errors, validate  # noqa: E402

DATA_DIR = ENGINE_DIR / "data"
# 웹 화면 기본 학교: 일본 협력 학교 도면 기반 (반 이동·인원은 가정). 엔진 회귀 테스트는 DATA_DIR 의 단순 학교
SAMPLE_DIR = ENGINE_DIR / os.environ.get("SMS_SAMPLE", "data_partner")
LIMITS = {"nodes": 5000, "edges": 10000, "groups": 1000, "steps": 7200}

from fastapi.middleware.gzip import GZipMiddleware  # noqa: E402

app = FastAPI(title="School Movement Simulator API", version=MODEL_VERSION)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])
app.add_middleware(GZipMiddleware, minimum_size=1000)  # 결과 JSON(80KB 안팎)을 압축해서 보낸다


class Data(BaseModel):
    nodes: list[dict]
    edges: list[dict]
    groups: list[dict]
    floors: list[dict] | None = None


class RunRequest(BaseModel):
    data: Data | None = None
    config: dict = Field(default_factory=dict)
    scenario: dict = Field(default_factory=dict)
    scenario_name: str = "기본"


def _sample():
    nodes, edges, groups = load_dir(SAMPLE_DIR)
    cfg = json.loads((SAMPLE_DIR / "config.json").read_text(encoding="utf-8"))
    return {"nodes": nodes, "edges": edges, "groups": groups, "floors": load_floors(SAMPLE_DIR) or [], "config": cfg}


_NUM = re.compile(r"-?\d+(\.\d+)?([eE]-?\d+)?")


def _typed(rows):
    """CSV 에서 온 숫자 문자열("7", "0.5")을 JSON 숫자로 바꿔 내보낸다 (화면 쪽에서 숫자/문자 혼동 방지).
    엔진에 다시 넣을 때는 _str_rows 가 문자열로 되돌린다."""
    def conv(v):
        if isinstance(v, str) and _NUM.fullmatch(v.strip()):
            f = float(v)
            return int(f) if f.is_integer() and "." not in v and "e" not in v.lower() else f
        return v
    return [{k: conv(v) for k, v in r.items()} for r in rows]


def _str_rows(rows):
    """JSON 으로 받은 값을 CSV 에서 읽은 것과 같은 문자열 형태로 맞춘다."""
    return [{k: "" if v is None else str(v).strip() for k, v in r.items()} for r in rows]


def _inputs(req: RunRequest):
    s = _sample()
    if req.data:
        d = req.data
        for k in ("nodes", "edges", "groups"):
            if len(getattr(d, k)) > LIMITS[k]:
                raise HTTPException(413, f"{k}: 최대 {LIMITS[k]}행까지 받을 수 있습니다")
        nodes, edges, groups = _str_rows(d.nodes), _str_rows(d.edges), _str_rows(d.groups)
        floors = _str_rows(d.floors) if d.floors is not None else None
    else:
        nodes, edges, groups, floors = s["nodes"], s["edges"], s["groups"], s["floors"]
    cfg = {**DEFAULT_CONFIG, **s["config"], **req.config}
    if cfg.get("merge_mode") not in MERGE_MODES:
        raise HTTPException(422, f"merge_mode 는 {MERGE_MODES} 중 하나여야 합니다")
    return nodes, edges, groups, floors, cfg


def _run(req: RunRequest):
    nodes, edges, groups, floors, cfg = _inputs(req)
    issues = validate(nodes, edges, groups, floors)
    if has_errors(issues):
        raise HTTPException(422, {"message": "입력 데이터에 오류가 있습니다", "issues": issues})
    n2, e2, g2, cfg2 = apply_scenario(nodes, edges, groups, cfg, req.scenario)
    try:
        dt = float(cfg2["simulation_step_seconds"])
        if float(cfg2["simulation_duration"]) / dt > LIMITS["steps"]:
            raise HTTPException(413, f"시간 간격 수가 너무 많습니다 (최대 {LIMITS['steps']})")
        res = simulate(n2, e2, g2, cfg2)
    except ValueError as ex:
        raise HTTPException(422, str(ex)) from ex
    return res, issues, floors, nodes


@app.get("/api/health")
def health():
    return {"ok": True, "model_version": MODEL_VERSION}


@app.get("/api/sample")
def sample():
    s = _sample()
    typed = {k: _typed(s[k]) for k in ("nodes", "edges", "groups", "floors")}
    extra = {}
    bf = SAMPLE_DIR / "breaks.json"
    if bf.exists():   # 시간표에서 계산한 쉬는 시간별 반 이동 (고를 수 있게)
        b = json.loads(bf.read_text(encoding="utf-8"))
        extra = {"breaks": b["breaks"], "break_default": b["default"]}
    return {**s, **typed, **extra, "stairs": stair_sides(s["nodes"]), "model_version": MODEL_VERSION}


@app.post("/api/validate")
def validate_data(data: Data):
    issues = validate(_str_rows(data.nodes), _str_rows(data.edges), _str_rows(data.groups),
                      _str_rows(data.floors) if data.floors is not None else None)
    return {"ok": not has_errors(issues), "issues": issues}


@app.post("/api/simulate")
def run_simulation(req: RunRequest):
    res, issues, floors, nodes_in = _run(req)
    tol = float(res.config["merge_time_tolerance_seconds"])
    order = {g.id: i for i, g in enumerate(res.groups)}
    size_of = {g.id: g.size for g in res.groups}
    t_max = float(res.config["simulation_duration"])
    events = {m: (res.events if m == res.config["merge_mode"] else
                  interval_events(res.visits, res.cells, order, size_of, m, tol, t_max=t_max,
                                  team_of={g.id: g.team for g in res.groups})) for m in MERGE_MODES}
    gi = order
    return {
        "run": {"scenario": req.scenario_name, "scenario_params": req.scenario, "config": res.config,
                "model_version": MODEL_VERSION, "warnings": res.warnings, "issues": issues},
        "building": {
            "floors": _typed(floors or []),
            "nodes": list(res.nodes.values()),
            "edges": [{"id": e.id, "a": e.a, "b": e.b, "length": e.length, "n": e.n} for e in res.edges.values()],
            "cells": {cid: [c["edge_id"], c["k"], c["floor"], round(c["x"], 3), round(c["y"], 3)]
                      for cid, c in res.cells.items()},
            "stairs": stair_sides(nodes_in),
        },
        "groups": [{"id": g.id, "origin": g.origin, "dest": g.dest, "dep": g.dep, "size": g.size,
                    "speed": g.speed, "path": g.path, "length": g.total, "arrival": round(g.arrival, 3),
                    "tie_count": g.tie_count, "cls": g.team} for g in res.groups],
        "time": {"dt": res.dt, "steps": res.S + 1, "duration": res.S * res.dt},
        # frames[s] = [[그룹 순번, 출발 노드, 도착 노드, 구간 진행률], ...]
        "frames": [[[gi[p["id"]], p["U"], p["V"], round(p["r"], 4)] for p in fr] for fr in res.frames],
        "candidates_at": [sorted(c) for c in res.cand_at],
        "events": {m: _typed(v) for m, v in events.items()},
        "encounters": {m: encounters(events[m], tol) for m in MERGE_MODES},
        "cell_summary": _typed(res.cell_summary),
        # 칸마다 한 시각에 있던 최대 인원 [인원, 시각] — 사람이 몰릴 가능성 (실제 혼잡 아님)
        "cell_peaks": {cid: list(v) for cid, v in peak_load(res.visits, size_of, t_max).items()},
    }


_WEEK_CACHE: dict = {}


class WeekRequest(BaseModel):
    scenario: dict = {}
    config: dict = {}


@app.post("/api/week")
def week(req: WeekRequest):
    """시간표가 있는 학교: 모든 쉬는 시간을 같은 조건으로 돌려 한눈에 비교한다 (리포트의 요일·교시 표)."""
    bf = SAMPLE_DIR / "breaks.json"
    if not bf.exists():
        return {"breaks": []}
    key = json.dumps([req.scenario, req.config, MODEL_VERSION], sort_keys=True)
    if key in _WEEK_CACHE:
        return _WEEK_CACHE[key]
    s = _sample()
    cfg = {**DEFAULT_CONFIG, **s["config"], **req.config}
    if cfg.get("merge_mode") not in MERGE_MODES:
        raise HTTPException(422, f"merge_mode 는 {MERGE_MODES} 중 하나여야 합니다")
    out = []
    for b in json.loads(bf.read_text(encoding="utf-8"))["breaks"]:
        groups = _str_rows(b["groups"])
        n2, e2, g2, cfg2 = apply_scenario(s["nodes"], s["edges"], groups, cfg, req.scenario)
        try:
            res = simulate(n2, e2, g2, cfg2)
        except ValueError as ex:
            raise HTTPException(422, str(ex)) from ex
        enc = encounters(res.events, float(cfg2["merge_time_tolerance_seconds"]))
        peak = max((c["max_groups_same_time"] for c in res.cell_summary), default=0)
        busiest = max(res.cell_summary, key=lambda c: c["people_passed"], default=None)
        out.append({"id": b["id"], "day": b["day"], "after": b["after"], "label": b["label"], "label_ja": b["label_ja"],
                    "moving": sum(g.size for g in res.groups), "encounters": len(enc),
                    "people_met": sum(e.get("people", 0) for e in enc),
                    "last_arrival": round(max((g.arrival for g in res.groups), default=0), 1),
                    "avg_travel": round(sum(g.total / g.speed for g in res.groups) / max(1, len(res.groups)), 1),
                    "peak_groups": peak, "busiest_floor": busiest["floor"] if busiest else None})
    data = {"breaks": out}
    if len(_WEEK_CACHE) > 32:
        _WEEK_CACHE.clear()
    _WEEK_CACHE[key] = data
    return data


@app.post("/api/export")
def export(req: RunRequest):
    res, issues, _, _ = _run(req)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for key, rows in res.tables().items():
            s = io.StringIO()
            write_csv_to(s, rows, COLS[key])
            z.writestr(FILES[key], "﻿" + s.getvalue())
        s = io.StringIO()
        write_csv_to(s, issues, ["level", "code", "ref", "message"])
        z.writestr("validation.csv", "﻿" + s.getvalue())
        z.writestr("run_meta.json", json.dumps({"scenario": req.scenario_name, "scenario_params": req.scenario,
                                                "model_version": MODEL_VERSION, "config": res.config,
                                                "warnings": res.warnings}, ensure_ascii=False, indent=2))
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": 'attachment; filename="school-move-sim-results.zip"'})


def write_csv_to(fh, rows, cols):
    import csv
    w = csv.writer(fh, lineterminator="\n")
    w.writerow(cols)
    for r in rows:
        w.writerow([r.get(c, "") for c in cols])
