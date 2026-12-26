import io
import sys
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient

import os

os.environ["SMS_SAMPLE"] = "data"   # 엔진 회귀 기준(단순 학교)과 같은 데이터로 API 를 검사한다
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import app as app_module  # noqa: E402
from app import app  # noqa: E402

client = TestClient(app)


def test_health_and_sample():
    assert client.get("/api/health").json()["ok"]
    s = client.get("/api/sample").json()
    assert len(s["nodes"]) == 43 and len(s["groups"]) == 10 and {x["key"] for x in s["stairs"]} == {"서쪽 계단", "동쪽 계단"}


def test_simulate_default_matches_engine():
    r = client.post("/api/simulate", json={}).json()
    assert r["time"]["steps"] == 181 and len(r["groups"]) == 10
    assert len(r["events"]["proximity"]) == 12 and len(r["events"]["overlap"]) == 6
    assert len(r["encounters"]["proximity"]) == 5
    assert len(r["frames"]) == 181 and r["frames"][10][0][0] == 0
    assert max(v[0] for v in r["cell_peaks"].values()) == 58


def test_scenario_and_config():
    r = client.post("/api/simulate", json={"scenario": {"closed_stairs": ["동쪽 계단"]},
                                           "config": {"merge_mode": "overlap"}}).json()
    assert all(not any(p.startswith("SB") for p in g["path"]) for g in r["groups"])
    assert r["run"]["config"]["merge_mode"] == "overlap"


def test_uploaded_data_with_errors_is_rejected():
    s = client.get("/api/sample").json()
    s["groups"][0]["destination_node"] = "NOPE"
    r = client.post("/api/simulate", json={"data": {k: s[k] for k in ("nodes", "edges", "groups")}})
    assert r.status_code == 422 and any(i["code"] == "group_unknown_node" for i in r.json()["detail"]["issues"])
    v = client.post("/api/validate", json={k: s[k] for k in ("nodes", "edges", "groups")}).json()
    assert not v["ok"]


def test_limits():
    r = client.post("/api/simulate", json={"config": {"simulation_step_seconds": 0.01, "simulation_duration": 600}})
    assert r.status_code == 413


def test_export_zip():
    r = client.post("/api/export", json={"scenario_name": "테스트"})
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert {"positions.csv", "merge_events.csv", "validation.csv", "run_meta.json"} <= set(z.namelist())


def test_campus_sample_runs():
    """웹 기본 예시(본관 + 특별동 + 연결 복도)도 오류 없이 돌아간다."""
    old = app_module.SAMPLE_DIR
    try:
        app_module.SAMPLE_DIR = app_module.ENGINE_DIR / "data_campus"
        s = client.get("/api/sample").json()
        assert len(s["groups"]) == 16 and len(s["stairs"]) == 5
        r = client.post("/api/simulate", json={"scenario": {"closed_stairs": ["중앙 계단"]}}).json()
        assert all(g["arrival"] > 0 for g in r["groups"]) and not [i for i in r["run"]["issues"] if i["level"] == "error"]
    finally:
        app_module.SAMPLE_DIR = old


def test_partner_school_runs():
    """웹 기본 학교(일본 협력 학교 도면 기반, 6층·3개 동)도 오류 없이 돌아간다."""
    old = app_module.SAMPLE_DIR
    try:
        app_module.SAMPLE_DIR = app_module.ENGINE_DIR / "data_partner"
        s = client.get("/api/sample").json()
        assert len({n["floor"] for n in s["nodes"]}) == 6 and len(s["stairs"]) == 5
        r = client.post("/api/simulate", json={"scenario": {"closed_stairs": ["특별동 계단"]}}).json()
        assert all(g["arrival"] > 0 for g in r["groups"]) and not [i for i in r["run"]["issues"] if i["level"] == "error"]
        # 시간표에서 계산한 쉬는 시간: 모두 고를 수 있고, 10분 안에 모두 도착한다
        assert s["break_default"] in {b["id"] for b in s["breaks"]} and len(s["breaks"]) == 25
        data = {k: s[k] for k in ("nodes", "edges", "floors")}
        for b in s["breaks"]:
            r = client.post("/api/simulate", json={"data": {**data, "groups": b["groups"]}})
            assert r.status_code == 200, b["id"]
            cls = {g["id"]: g["cls"] for g in r.json()["groups"]}
            same = [e for e in r.json()["encounters"]["proximity"] if cls[e["group_a"]] == cls[e["group_b"]]]
            assert not same, b["id"]      # 같은 반 무리끼리는 엇갈림으로 세지 않는다
            assert max(g["arrival"] for g in r.json()["groups"]) < 600, b["id"]   # 10분 쉬는 시간 안에 모두 도착
        # 요일·교시 비교: 25개 쉬는 시간, 조건(쉬는 시간 5분·인원 늘림)도 그대로 적용
        w = client.post("/api/week", json={}).json()["breaks"]
        assert len(w) == 25 and all(x["encounters"] >= 0 for x in w)
        w2 = client.post("/api/week", json={"scenario": {"size_factor": 1.2, "window_seconds": 180}}).json()["breaks"]
        assert sum(x["moving"] for x in w2) > sum(x["moving"] for x in w)
        assert max(x["last_arrival"] for x in w2) < max(x["last_arrival"] for x in w)
    finally:
        app_module.SAMPLE_DIR = old
