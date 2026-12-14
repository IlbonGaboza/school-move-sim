"""입출력: CSV 읽기·쓰기, 결과 저장."""
from __future__ import annotations

import csv
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

COLS = {
    "positions": ["group_id", "time", "cell_id", "edge_id", "floor", "x", "y"],
    "merges": ["cell_id", "location", "edge_id", "floor", "x", "y", "time", "time_end",
               "group_ids", "group_count", "total_people"],
    "events": ["event_id", "mode", "cell_id", "edge_id", "floor", "x", "y", "group_a", "group_b",
               "time_start", "time_end", "overlap_seconds", "gap_seconds", "people"],
    "cell_summary": ["cell_id", "edge_id", "floor", "x", "y", "groups_passed", "people_passed",
                     "merge_events", "merge_steps", "max_groups_same_time"],
    "group_summary": ["group_id", "origin_node", "destination_node", "departure_time", "group_size",
                      "speed", "path_length", "arrival_time", "shortest_path_count", "path"],
    "cells": ["cell_id", "edge_id", "node_id", "floor", "x", "y", "cell_size"],
}
FILES = {
    "positions": "positions.csv",
    "merges": "merge_candidates.csv",
    "events": "merge_events.csv",
    "cell_summary": "cell_summary.csv",
    "group_summary": "group_summary.csv",
    "cells": "cells.csv",
}
INPUTS = ("nodes.csv", "edges.csv", "groups.csv", "floors.csv")


def read_csv(path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as fh:
        return [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in csv.DictReader(fh)
                if any((v or "").strip() for v in row.values())]


def write_csv(path, rows, cols):
    with open(path, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(cols)
        for r in rows:
            w.writerow([r.get(c, "") for c in cols])


def load_dir(data_dir) -> tuple:
    d = Path(data_dir)
    return read_csv(d / "nodes.csv"), read_csv(d / "edges.csv"), read_csv(d / "groups.csv")


def load_floors(data_dir) -> list | None:
    p = Path(data_dir) / "floors.csv"
    return read_csv(p) if p.exists() else None


def save_outputs(res, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for key, rows in res.tables().items():
        write_csv(out / FILES[key], rows, COLS[key])


def save_run_meta(res, out_dir, data_dir, scenario: str, model_version: str):
    """실행마다 설정·입력 파일 지문·결과 요약을 남겨, 나중에 여러 실행을 비교할 수 있게 한다."""
    d = Path(data_dir)
    digests = {f: hashlib.sha256((d / f).read_bytes()).hexdigest()[:12] for f in INPUTS if (d / f).exists()}
    now = datetime.now(timezone.utc)
    meta = {
        "run_id": now.strftime("R%Y%m%d-%H%M%S-") + f"{now.microsecond // 1000:03d}",
        "created_at": now.isoformat(timespec="seconds"),
        "scenario": scenario,
        "model_version": model_version,
        "config": res.config,
        "inputs": digests,
        "counts": {"groups": len(res.groups), "people": sum(g.size for g in res.groups),
                   "steps": res.S + 1, "merge_candidates": len(res.merges), "merge_events": len(res.events)},
        "warnings": res.warnings,
    }
    Path(out_dir, "run_meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    return meta
