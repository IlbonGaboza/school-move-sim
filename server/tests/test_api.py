import io
import sys
import zipfile
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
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
