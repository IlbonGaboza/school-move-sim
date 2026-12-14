"""테스트 기준 결과(python/tests/fixtures/baseline)를 지금 엔진으로 다시 만든다.

모델 규칙을 일부러 바꿨을 때만 실행하고, 커밋 메시지에 무엇이 왜 바뀌었는지 적는다.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PKG = ROOT / "python/school_move_sim"
sys.path.insert(0, str(PKG))
from core.engine import simulate  # noqa: E402
from io_csv import COLS, FILES, load_dir, write_csv  # noqa: E402

res = simulate(*load_dir(PKG / "data"), json.loads((PKG / "data/config.json").read_text(encoding="utf-8")))
out = ROOT / "python/tests/fixtures/baseline"
out.mkdir(parents=True, exist_ok=True)
for key in ("positions", "merges", "cell_summary", "group_summary", "cells"):
    write_csv(out / FILES[key], res.tables()[key], COLS[key])
print("updated", out)
