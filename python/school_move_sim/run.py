"""실행 진입점.

예)
  python run.py                               # data/ 의 예시 데이터, config.json 설정
  python run.py --cell-size 1.5 --tolerance 3 # 설정 일부만 바꿔 실행
  python run.py --data mydata --out out_real --animate
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from sim import FILES, load_dir, save_outputs, simulate

HERE = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser(description="School movement-group simulation")
    ap.add_argument("--data", default=str(HERE / "data"), help="nodes/edges/groups.csv 가 있는 폴더")
    ap.add_argument("--config", default=None, help="설정 JSON (기본: <data>/config.json)")
    ap.add_argument("--out", default=str(HERE / "output"), help="결과 폴더")
    ap.add_argument("--step", type=float, help="simulation_step_seconds")
    ap.add_argument("--cell-size", type=float, help="cell_size (m)")
    ap.add_argument("--tolerance", type=float, help="merge_time_tolerance_seconds")
    ap.add_argument("--speed", type=float, help="default_speed (m/s)")
    ap.add_argument("--duration", type=float, help="simulation_duration (s)")
    ap.add_argument("--tie-rule", choices=["fixed", "random"], help="path_tie_rule")
    ap.add_argument("--seed", type=int, help="random_seed")
    ap.add_argument("--animate", action="store_true", help="animation.gif 도 만든다")
    ap.add_argument("--no-plot", action="store_true", help="그림을 만들지 않는다")
    a = ap.parse_args()

    cfg_path = Path(a.config) if a.config else Path(a.data) / "config.json"
    cfg = json.loads(cfg_path.read_text(encoding="utf-8")) if cfg_path.exists() else {}
    for k, v in {"simulation_step_seconds": a.step, "cell_size": a.cell_size,
                 "merge_time_tolerance_seconds": a.tolerance, "default_speed": a.speed,
                 "simulation_duration": a.duration, "path_tie_rule": a.tie_rule, "random_seed": a.seed}.items():
        if v is not None:
            cfg[k] = v

    nodes, edges, groups = load_dir(a.data)
    res = simulate(nodes, edges, groups, cfg)
    save_outputs(res, a.out)
    out = Path(a.out)
    (out / "config_used.json").write_text(json.dumps(res.config, indent=2, ensure_ascii=False), encoding="utf-8")

    for w in res.warnings:
        print("WARNING:", w)
    print(f"groups: {len(res.groups)}  steps: {res.S + 1}  merge candidates: {len(res.merges)}")
    for f in FILES.values():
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
