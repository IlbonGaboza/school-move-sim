# 교내 학생 이동 시뮬레이션 / 校内移動シミュレーション (Python, model 0.2.0)

쉬는 시간에 같은 조건으로 움직이는 학생들을 **이동 그룹**으로 묶고, 학교 네트워크(노드·엣지) 위 최단 경로로 이동시켜 서로 다른 그룹이 같은 셀에 있는 곳(**합류 후보**)을 기록합니다. 웹판과 같은 규칙으로 동작하며, 같은 입력이면 같은 CSV가 나옵니다(테스트로 확인).

休み時間に同じ条件で動く生徒を**移動グループ**にまとめ、校舎ネットワーク上の最短経路で移動させ、異なるグループが同じセルにいる場所（**合流候補**）を記録します。Web版と同じルールで動作し、同じ入力なら同じCSVを出力します（テストで確認）。

> 합류 후보는 실제 혼잡을 뜻하지 않습니다. 사람의 흐름이 모일 가능성을 나타내는 지표이며, 혼잡 여부와 규모는 따로 검증해야 합니다.
> 合流候補は実際の混雑を意味しません。人の流れが集中する可能性を示す指標であり、混雑の有無や規模は別途検証が必要です。

## 실행 / 実行

```bash
pip install -r requirements.txt          # networkx, matplotlib, pillow
python run.py                            # data/ の例示データ + data/config.json
python run.py --validate                 # 입력 검증만 / 入力チェックのみ
python run.py --merge-mode overlap       # 합류 판정: 동시 점유 / 合流判定: 同時占有
python run.py --cell-size 1.5 --tolerance 3 --speed 1.0
python run.py --tie-rule random --seed 7
python run.py --data my_school --out output_real --scenario "東階段閉鎖" --animate
```

실행하면 먼저 입력 데이터를 검증합니다. 오류가 있으면 실행하지 않습니다(`--force`로 무시 가능).
実行時はまず入力データを検証します。エラーがあれば実行しません（`--force` で無視可能）。

| 옵션 / オプション | 설정 키 / 設定キー | 기본값(가정) / 初期値(仮) |
|---|---|---|
| `--step` | simulation_step_seconds | 1 s |
| `--cell-size` | cell_size | 2.0 m |
| `--tolerance` | merge_time_tolerance_seconds | 2 s |
| `--speed` | default_speed | 1.2 m/s |
| `--duration` | simulation_duration | 180 s |
| `--tie-rule` | path_tie_rule | fixed |
| `--seed` | random_seed | 42 |
| `--merge-mode` | merge_mode | proximity |

## 입력 / 入力 (`data/`)

- `nodes.csv`: node_id, floor, node_type(classroom / corridor / stairs / special), label, x, y — 선택 / 任意: label_ja, width_m·depth_m (방 폭·깊이, 3D 화면용)
- `edges.csv`: from_node, to_node, length(m), accessible(1/0) — 선택 / 任意: length_is_assumed
- `groups.csv`: group_id, origin_node, destination_node, departure_time(초 또는 분:초 / 秒または分:秒), group_size, speed(빈칸=기본 속도 / 空欄=標準速度) — 선택 / 任意: class_id (같은 반이면 같은 값: 화면에는 반 이름으로 보이고, 같은 반끼리는 엇갈림으로 세지 않음)
  - departure_time 대신 `arrive_by`(이 시각에 도착하도록)를 쓰면 출발 시각을 경로 길이와 속도로 거꾸로 계산합니다. / departure_time の代わりに `arrive_by` を使うと出発時刻を逆算します。
- `floors.csv` (선택 / 任意): floor_id, name_ko, name_ja, height_m, height_is_assumed — 3D 화면의 층 높이 / 3D表示の階の高さ
- `config.json`: 위 표의 설정 / 上の表の設定

## 출력 / 出力 (`output/`)

| 파일 / ファイル | 내용 / 内容 |
|---|---|
| positions.csv | 시각별 그룹 위치 / 時刻ごとのグループ位置 |
| merge_candidates.csv | 시간 간격 기반 합류 후보 (웹판과 같음) / 時間間隔ベースの合流候補（Web版と同じ） |
| merge_events.csv | 연속 시간 기반 합류 이벤트, 두 그룹씩 / 連続時間ベースの合流イベント（2グループずつ） |
| cell_summary.csv | 셀별 통과 그룹·인원·합류 후보 / セル別集計 |
| group_summary.csv | 그룹별 경로·도착 시각·최단 경로 개수 / グループ別の経路・到着時刻 |
| cells.csv | 셀 정의 / セル定義 |
| validation.csv | 입력 검증 결과 / 入力チェック結果 |
| run_meta.json | 실행 ID, 시나리오, 설정, 입력 파일 지문, 요약 / 実行ID・シナリオ・設定・入力の指紋・要約 |
| merge_heatmap.png / animation.gif | 지도 / 地図・アニメーション |

## 합류 판정 / 合流判定

두 가지 결과가 있습니다. / 2種類の結果があります。

1. **merge_candidates.csv (시간 간격 기반 / 時間間隔ベース):** 시각 t에 셀에 그룹이 있고, [t − 판정 시간, t] 안에 그 셀에 있던 서로 다른 그룹이 2개 이상이면 후보. 같은 셀·같은 그룹 조합이 이어지면 1건. 웹판과 같은 규칙.
2. **merge_events.csv (연속 시간 기반 / 連続時間ベース):** 그룹이 셀에 들어가고 나가는 시각을 정확히 계산해 두 그룹씩 비교합니다. 時間間隔に左右されません。
   - `overlap` (동시 점유 / 同時占有): 두 그룹이 셀에 있던 구간이 겹치거나 맞닿음. 마주 오던 두 그룹이 셀 경계에서 스치는 경우도 포함.
   - `proximity` (시간 근접 / 時間近接): 두 구간 사이 간격(gap)이 판정 시간 이하. overlap 을 모두 포함.

예시 데이터에서 `overlap` 은 6건, `proximity`(2초)는 12건입니다. 어느 쪽을 연구에 쓸지는 연구팀과 정해야 합니다.
例示データでは `overlap` 6件、`proximity`（2秒）12件です。どちらを研究に使うかは研究チームと決める必要があります。

## 조건 바꾸기 / シナリオ (`core/scenarios.py`)

서버·화면에서 쓰는 조건 변환입니다. 원본 데이터는 바꾸지 않습니다. / 元データは変更しません。

- `speed_factor`: 걷는 속도 배율 / 歩く速さの倍率
- `departure`: `plan` 예정대로 · `same` 모두 동시에 · `split` 반 안에서 나눠 나감
- `split` + `break_seconds`: 한 반을 일찍(종 직후)·중간(쉬는 시간 절반)·늦게(다음 종 15초 전 도착) 무리로 나눔. 기본 40%·40%·20%, 쉬는 시간 600초. 작은 그룹 ID 는 `G01-1`, `G01-2`, `G01-3`
- `closed_stairs`: 막을 계단 이름 (예 `동쪽 계단`)

## 검증 / 入力チェック

`validation.py` 가 확인하는 것 / 確認する項目: 필수 열, 노드 ID 중복, 좌표가 숫자인지, 없는 노드를 가리키는 통로, 길이 0 이하, 다른 층을 잇는데 계단이 아닌 통로, 두 층 이상 건너뛰는 계단, 연결이 없는 노드, 네트워크가 여러 조각인지, 그룹 ID 중복, 출발지=목적지, 갈 수 있는 길이 없는 그룹, 인원 누락, 출발 시각·속도 형식, 가정값 길이 개수.

## 구조 / 構成

```
school_move_sim/
  run.py            실행 (CLI)
  sim.py            예전 코드 호환용 진입점
  io_csv.py         CSV 입출력, run_meta.json
  validation.py     입력 검증
  viz.py            지도·애니메이션
  core/             계산 핵심부 (화면·서버 코드에 의존하지 않음)
    util.py         반올림·난수 (웹판과 같은 결과)
    graph.py        노드·엣지 → 그래프
    cells.py        통로 → 셀
    pathfinding.py  최단 경로, 동률 규칙
    movement.py     시각별 위치, 셀 방문 구간
    merge.py        합류 판정 (시간 간격 / overlap / proximity)
    engine.py       전체 실행 (simulate)
  data/             nodes.csv, edges.csv, groups.csv, floors.csv, config.json
```

## 테스트 / テスト

```bash
pip install -r ../requirements-dev.txt
python -m pytest ../tests -q
```

- 기준 결과(golden) 비교 / 基準結果との比較 — 규칙을 일부러 바꿨을 때만 `python ../../tools/update_baseline.py`
- 웹 엔진과 Python 결과 일치 (node 필요) / Web版との一致（node 必要）
- 입력 검증, 합류 판정 두 방식, 위치와 셀 방문 구간의 일치

## 가정값 / 仮の値

예시 데이터는 실제 학교가 아닙니다. 例示データは実際の学校ではありません。
- 3층 건물, 층마다 복도 60m·교실 4개·특별실 1개·서/동 계단, 1층 체육관, 층 높이 4m
- 복도 칸 10m, 교실 문~복도 7m, 계단 한 층 14m, 체육관 통로 25m (모두 실측 아님 / すべて実測ではない)
- 이동 그룹 10개(274명), 인원·출발 시각은 예시 / 移動グループ10組（274人）、人数・出発時刻は例示
