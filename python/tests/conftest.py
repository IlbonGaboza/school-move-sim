import json
import sys
from pathlib import Path

import pytest

PKG = Path(__file__).resolve().parent.parent / "school_move_sim"
sys.path.insert(0, str(PKG))
DATA = PKG / "data"
FIXTURES = Path(__file__).resolve().parent / "fixtures"


@pytest.fixture
def sample():
    from io_csv import load_dir
    return load_dir(DATA)


@pytest.fixture
def config():
    return json.loads((DATA / "config.json").read_text(encoding="utf-8"))
