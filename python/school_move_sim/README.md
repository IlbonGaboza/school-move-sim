# 교내 학생 이동 시뮬레이션 / 校内移動シミュレーション (v0.1)

쉬는 시간에 같은 조건으로 움직이는 학생들을 **이동 그룹**으로 묶고, 학교 네트워크(노드·엣지) 위 최단 경로로 이동시켜 서로 다른 그룹이 같은 셀에 있는 곳(**합류 후보**)을 기록합니다.
웹판(브라우저 시뮬레이터)과 같은 규칙으로 동작하며, 같은 입력이면 같은 CSV가 나옵니다.

休み時間に同じ条件で動く生徒を**移動グループ**にまとめ、校舎ネットワーク（ノード・エッジ）上の最短経路で移動させ、異なるグループが同じセルにいる場所（**合流候補**）を記録します。Web版と同じルールで動作し、同じ入力なら同じCSVを出力します。

> 합류 후보는 실제 혼잡을 뜻하지 않습니다. 사람의 흐름이 모일 가능성을 나타내는 지표이며, 혼잡 여부와 규모는 따로 검증해야 합니다.
> 合流候補は実際の混雑を意味しません。人の流れが集中する可能性を示す指標であり、混雑の有無や規模は別途検証が必要です。

## 실행 / 実行

```bash
pip install -r requirements.txt          # networkx, matplotlib, pillow
python run.py                            # data/ の例示データ + data/config.json
python run.py --cell-size 1.5 --tolerance 3 --speed 1.0
python run.py --tie-rule random --seed 7
python run.py --data my_school --out output_real --animate
```

| 옵션 / オプション | 설정 키 / 設定キー | 기본값(가정) / 初期値(仮) |
|---|---|---|
| `--step` | simulation_step_seconds | 1 s |
| `--cell-size` | cell_size | 2.0 m |
| `--tolerance` | merge_time_tolerance_seconds | 2 s |
| `--speed` | default_speed | 1.2 m/s |
| `--duration` | simulation_duration | 180 s |
| `--tie-rule` | path_tie_rule | fixed |
| `--seed` | random_seed | 42 |

설정은 `data/config.json`에서 바꾸거나 위 옵션으로 덮어씁니다. 실제로 쓴 설정은 `output/config_used.json`에 저장됩니다.
設定は `data/config.json` で変更するか、上のオプションで上書きします。実際に使った設定は `output/config_used.json` に保存されます。

## 입력 / 入力 (`data/`)

- `nodes.csv`: node_id, floor, node_type(classroom / corridor / stairs / special), label, x, y — 선택 / 任意: label_ja
- `edges.csv`: from_node, to_node, length(m), accessible(1/0) — 선택 / 任意: length_is_assumed(실측이 아니면 1 / 実測でなければ1)
- `groups.csv`: group_id, origin_node, destination_node, departure_time(초 또는 분:초 / 秒または分:秒), group_size, speed(빈칸=기본 속도 / 空欄=標準速度)
- `config.json`: 위 표의 설정 / 上の表の設定

셀(`cells.csv`)은 엣지와 cell_size로 자동 생성됩니다. セル（`cells.csv`）はエッジと cell_size から自動生成されます。

## 출력 / 出力 (`output/`)

| 파일 / ファイル | 내용 / 内容 |
|---|---|
| positions.csv | group_id, time, cell_id, edge_id, floor, x, y |
| merge_candidates.csv | cell_id, location, edge_id, floor, x, y, time, time_end, group_ids, group_count, total_people |
| cell_summary.csv | 셀별 통과 그룹·인원·합류 후보 횟수 / セル別の通過グループ・人数・合流候補回数 |
| group_summary.csv | 그룹별 경로·도착 시각·최단 경로 개수 / グループ別の経路・到着時刻・最短経路数 |
| cells.csv | 셀 정의 / セル定義 |
| merge_heatmap.png | 셀별 합류 후보 지도 / セル別合流候補マップ |
| animation.gif | `--animate` 시 이동 애니메이션 / `--animate` 指定時の移動アニメーション |

## 처리 규칙 / 処理ルール

1. **경로 / 経路**: `length`를 가중치로 한 최단 경로(NetworkX Dijkstra). `accessible=0` 통로는 제외 / 除外。
2. **최단 경로가 여러 개 / 最短経路が複数**: `fixed` = 노드 ID 열을 사전순으로 비교해 가장 앞선 경로 / ノードID列を辞書順で比べて最初の経路。`random` = 시드 고정 난수(mulberry32, 웹판과 같은 난수열)로 선택 / シード固定の乱数（mulberry32、Web版と同じ乱数列）で選択。
3. **셀 / セル**: 엣지마다 칸 수 = 반올림(length ÷ cell_size), 최소 1, 같은 길이로 등분. 셀 ID = `노드A~노드B#번호`（노드 ID 사전순, 양방향 공용）。
   エッジごとに区間数 = 四捨五入(length ÷ cell_size)、最小1で等分。セルID = `ノードA~ノードB#番号`（ノードIDの辞書順、双方向で共通）。
4. **이동 / 移動**: 출발 시각부터 그룹 속도로 이동, 시간 간격마다 위치·셀 기록. 출발 전·도착 후는 기록하지 않음.
   出発時刻からグループの速度で移動し、時間間隔ごとに位置・セルを記録。出発前・到着後は記録しない。
5. **합류 후보 / 合流候補**: 시각 t에 셀에 그룹이 있고, [t − 판정 시간, t] 안에 그 셀에 있던 서로 다른 그룹이 2개 이상이면 후보. 같은 셀·같은 그룹 조합이 연속되면 1건(time ~ time_end)으로 묶음.
   時刻 t にセルにグループがいて、[t − 判定時間, t] 内にそのセルにいた異なるグループが2つ以上なら候補。同じセル・同じ組み合わせが連続する場合は1件（time〜time_end）にまとめる。

## 가정값 / 仮の値

예시 데이터는 실제 학교가 아닙니다. 例示データは実際の学校ではありません。
- 3층 건물, 층마다 복도 60m·교실 4개·특별실 1개·서/동 계단, 1층 체육관 / 3階建て、各階に廊下60m・教室4・特別教室1・西/東階段、1階に体育館
- 복도 칸 10m, 교실 문~복도 7m, 계단 한 층 14m, 체육관 통로 25m (모두 실측 아님 / すべて実測ではない)
- 이동 그룹 10개, 인원·출발 시각은 예시 / 移動グループ10組、人数・出発時刻は例示

## 다음에 필요한 데이터 / 次に必要なデータ

- 층별 평면도와 노드·엣지 ID 목록, 계단 연결 / 階ごとの平面図とノード・エッジID一覧、階段の接続
- 통로 길이(대략값 가능) / 通路の長さ（おおよその値で可）
- 대상 쉬는 시간의 시간표, 반별 인원, 출발·도착 교실 / 対象の休み時間の時間割、クラス別人数、出発・到着教室

## 파일 구성 / ファイル構成

```
school_move_sim/
  run.py        실행 / 実行 (CLI)
  sim.py        시뮬레이션 엔진 / シミュレーションエンジン
  viz.py        지도·애니메이션 / 地図・アニメーション
  data/         nodes.csv, edges.csv, groups.csv, config.json
  requirements.txt
```
