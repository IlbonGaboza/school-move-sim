"""실행 진입점.

예)
  python run.py                               # data/ 의 예시 데이터, config.json 설정
  python run.py --validate                    # 입력 데이터 검증만
  python run.py --cell-size 1.5 --tolerance 3 # 설정 일부만 바꿔 실행
  python run.py --merge-mode overlap          # 합류 판정: 동시 점유
  python run.py --data mydata --out out_real --scenario "동쪽 계단 폐쇄" --animate
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from core.engine import MODEL_VERSION, simulate  # noqa: E402
from io_csv import FILES, load_dir, load_floors, save_outputs, save_run_meta, write_csv  # noqa: E402
from validation import has_errors, validate  # noqa: E402

LEVEL_MARK = {"error": "ERROR  ", "warning": "WARNING", "info": "INFO   "}


def print_issues(issues):
    for i in issues:
        print(f"  {LEVEL_MARK[i['level']]} [{i['code']}] {i['message']}")
    n = {lv: sum(1 for i in issues if i["level"] == lv) for lv in LEVEL_MARK}
    print(f"  검증 결과: 오류 {n['error']} · 경고 {n['warning']} · 참고 {n['info']}")


def main():
    ap = argparse.ArgumentParser(description="School movement-group simulation")
    ap.add_argument("--data", default=str(HERE / "data"), help="nodes/edges/groups.csv 가 있는 폴더")
    ap.add_argument("--config", default=None, help="설정 JSON (기본: <data>/config.json)")
    ap.add_argument("--out", default=str(HERE / "output"), help="결과 폴더")
    ap.add_argument("--scenario", default="기본", help="실행 이름 (run_meta.json 에 기록)")
    ap.add_argument("--step", type=float, help="simulation_step_seconds")
    ap.add_argument("--cell-size", type=float, help="cell_size (m)")
    ap.add_argument("--tolerance", type=float, help="merge_time_tolerance_seconds")
    ap.add_argument("--speed", type=float, help="default_speed (m/s)")
    ap.add_argument("--duration", type=float, help="simulation_duration (s)")
    ap.add_argument("--tie-rule", choices=["fixed", "random"], help="path_tie_rule")
    ap.add_argument("--seed", type=int, help="random_seed")
    ap.add_argument("--merge-mode", choices=["overlap", "proximity"], help="merge_mode (merge_events.csv)")
    ap.add_argument("--validate", action="store_true", help="입력 데이터 검증만 하고 끝낸다")
    ap.add_argument("--force", action="store_true", help="검증 오류가 있어도 실행한다")
    ap.add_argument("--animate", action="store_true", help="animation.gif 도 만든다")
    ap.add_argument("--no-plot", action="store_true", help="그림을 만들지 않는다")
    a = ap.parse_args()

    cfg_path = Path(a.config) if a.config else Path(a.data) / "config.json"
    cfg = json.loads(cfg_path.read_text(encoding="utf-8")) if cfg_path.exists() else {}
    for k, v in {"simulation_step_seconds": a.step, "cell_size": a.cell_size,
                 "merge_time_tolerance_seconds": a.tolerance, "default_speed": a.speed,
                 "simulation_duration": a.duration, "path_tie_rule": a.tie_rule, "random_seed": a.seed,
                 "merge_mode": a.merge_mode}.items():
        if v is not None:
            cfg[k] = v

    nodes, edges, groups = load_dir(a.data)
    issues = validate(nodes, edges, groups, load_floors(a.data))
    print("입력 데이터 검증")
    print_issues(issues)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    write_csv(out / "validation.csv", issues, ["level", "code", "ref", "message"])
    if a.validate:
        sys.exit(1 if has_errors(issues) else 0)
    if has_errors(issues) and not a.force:
        print("오류가 있어 실행하지 않았습니다. 고친 뒤 다시 실행하거나 --force 를 붙이세요.")
        sys.exit(1)

    res = simulate(nodes, edges, groups, cfg)
    save_outputs(res, out)
    meta = save_run_meta(res, out, a.data, a.scenario, MODEL_VERSION)
    (out / "config_used.json").write_text(json.dumps(res.config, indent=2, ensure_ascii=False), encoding="utf-8")

    for w in res.warnings:
        print("WARNING:", w)
    c = meta["counts"]
    print(f"run {meta['run_id']} ({a.scenario}) · groups {c['groups']} · people {c['people']} · steps {c['steps']}"
          f" · merge candidates {c['merge_candidates']} · merge events [{res.config['merge_mode']}] {c['merge_events']}")
    for f in list(FILES.values()) + ["validation.csv", "run_meta.json"]:
        print("  wrote", out / f)

    if not a.no_plot:
        from viz import animate, heat_map
        heat_map(res, out / "merge_heatmap.png")
        print("  wrote", out / "merge_heatmap.png")
        if a.animate:
            animate(res, out / "animation.gif")
            print("  wrote", out / "animation.gif")


if __name__ == "__main__":
    main()
