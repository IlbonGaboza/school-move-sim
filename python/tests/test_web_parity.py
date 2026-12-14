"""웹 엔진(web/sim-engine.js)과 Python 엔진이 같은 입력에서 같은 CSV를 내는지 확인. node 가 없으면 건너뛴다."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from conftest import DATA

ROOT = Path(__file__).resolve().parents[2]
FILES = ["positions", "merge_candidates", "cell_summary", "group_summary", "cells"]
CASES = [
    {},
    {"path_tie_rule": "random", "random_seed": 7},
    {"simulation_step_seconds": 0.3, "cell_size": 1.7, "merge_time_tolerance_seconds": 1.5, "default_speed": 0.9},
    {"cell_size": 3.3, "path_tie_rule": "random", "random_seed": -5, "merge_time_tolerance_seconds": 0},
]


@pytest.mark.skipif(shutil.which("node") is None, reason="node 가 없음")
@pytest.mark.parametrize("override", CASES, ids=["default", "random", "fine", "coarse"])
def test_web_and_python_match(tmp_path, sample, config, override):
    from core.engine import simulate
    from io_csv import save_outputs
    js_out, py_out = tmp_path / "js", tmp_path / "py"
    subprocess.run(["node", str(ROOT / "tools/run_web_engine.js"), str(DATA), str(js_out), json.dumps(override)],
                   check=True, capture_output=True)
    save_outputs(simulate(*sample, {**config, **override}), py_out)
    for f in FILES:
        assert (js_out / f"{f}.csv").read_text() == (py_out / f"{f}.csv").read_text(), f
