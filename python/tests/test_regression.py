"""기준 결과(golden) 비교: 예시 데이터 + 기본 설정의 출력이 저장된 기준과 같아야 한다.

모델 규칙을 일부러 바꾼 경우에는 tools/update_baseline.py 로 기준을 다시 만들고, 그 이유를 커밋 메시지에 남긴다.
"""
import csv

import pytest

from conftest import FIXTURES

FILES = ["positions", "merge_candidates", "cell_summary", "group_summary", "cells"]


def _rows(path):
    with open(path, encoding="utf-8") as fh:
        return list(csv.reader(fh))


@pytest.mark.parametrize("name", FILES)
def test_matches_baseline(tmp_path, sample, config, name):
    from core.engine import simulate
    from io_csv import save_outputs
    save_outputs(simulate(*sample, config), tmp_path)
    assert _rows(tmp_path / f"{name}.csv") == _rows(FIXTURES / "baseline" / f"{name}.csv")
