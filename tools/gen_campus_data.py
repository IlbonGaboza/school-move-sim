"""테스트용 가상 학교(가정값) — 본관 + 특별동 + 2개 층의 연결 복도 + 별동 체육관.
실제 평면도가 오면 이 CSV 를 교체한다. 엔진 회귀 테스트는 python/school_move_sim/data (단순 학교)를 그대로 쓴다.
사용: python tools/gen_campus_data.py python/school_move_sim/data_campus
"""
import csv, json, os, sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
nodes, edges = [], []
N = lambda *a: nodes.append(list(a))
E = lambda a, b, L: edges.append([a, b, L, 1, 1])
FLOORS = [1, 2, 3]

# 본관: 복도 x=0..80 (y=0). 북쪽 교실 6개, 남쪽 특별실·화장실, 계단 3곳(서·중앙·동)
CLASS_X = [10, 20, 50, 60, 70]
SOUTH = {1: [(60, "STAFF", "교무실", "職員室"), (10, "NURSE", "보건실", "保健室")],
         2: [(60, "LIB", "도서실", "図書室"), (10, "CNSL", "상담실", "相談室")],
         3: [(60, "AV", "시청각실", "視聴覚室"), (10, "PREP", "준비실", "準備室")]}
for f in FLOORS:
    for i in range(9):
        N(f"C{f}-{i}", f, "corridor", f"{f}F 본관 복도", f"{f}F 本館廊下", i * 10, 0)
        if i: E(f"C{f}-{i-1}", f"C{f}-{i}", 10)
    for k, x in enumerate(CLASS_X, 1):
        N(f"R{f}-{k}", f, "classroom", f"{f}-{k} 교실", f"{f}-{k} 教室", x, 7); E(f"C{f}-{x // 10}", f"R{f}-{k}", 7)
    for x, sid, ko, ja in SOUTH[f]:
        N(f"{sid}", f, "special", ko, ja, x, -7); E(f"C{f}-{x // 10}", sid, 7)
    N(f"WC{f}", f, "special", f"{f}층 화장실", f"{f}階トイレ", 80, 7); E(f"C{f}-8", f"WC{f}", 7)
    N(f"SA{f}", f, "stairs", f"{f}F 서쪽 계단", f"{f}F 西階段", -4, 0); E(f"SA{f}", f"C{f}-0", 4)
    N(f"SC{f}", f, "stairs", f"{f}F 중앙 계단", f"{f}F 中央階段", 33, -4); E(f"C{f}-3", f"SC{f}", 6)
    N(f"SB{f}", f, "stairs", f"{f}F 동쪽 계단", f"{f}F 東階段", 84, 0); E(f"C{f}-8", f"SB{f}", 4)

# 특별동: 복도 x=10..60 (y=34). 북쪽에 특별실, 계단 2곳
NORTH = {1: [(20, "LAB", "과학실", "理科室"), (40, "ART", "미술실", "美術室"), (55, "COOK", "조리실", "調理室")],
         2: [(20, "PC", "컴퓨터실", "パソコン室"), (40, "LANG", "어학실", "語学室"), (55, "LAB2", "생물실", "生物室")],
         3: [(25, "MUS", "음악실", "音楽室"), (50, "HALL", "다목적실", "多目的室")]}
for f in FLOORS:
    for i in range(6):
        N(f"D{f}-{i}", f, "corridor", f"{f}F 특별동 복도", f"{f}F 特別棟廊下", 10 + i * 10, 34)
        if i: E(f"D{f}-{i-1}", f"D{f}-{i}", 10)
    for x, sid, ko, ja in NORTH[f]:
        N(sid, f, "special", ko, ja, x, 42)
        near = min(range(6), key=lambda i: abs(10 + i * 10 - x))
        E(f"D{f}-{near}", sid, 8 + abs(10 + near * 10 - x))
    N(f"TA{f}", f, "stairs", f"{f}F 특별동 서쪽 계단", f"{f}F 特別棟西階段", 6, 34); E(f"TA{f}", f"D{f}-0", 4)
    N(f"TB{f}", f, "stairs", f"{f}F 특별동 동쪽 계단", f"{f}F 特別棟東階段", 64, 34); E(f"D{f}-5", f"TB{f}", 4)

# 연결 복도(渡り廊下): 1층·2층, 본관 x=30 ↔ 특별동 x=30
for f in (1, 2):
    N(f"J{f}-0", f, "corridor", f"{f}F 연결 복도", f"{f}F 渡り廊下", 30, 12)
    N(f"J{f}-1", f, "corridor", f"{f}F 연결 복도", f"{f}F 渡り廊下", 30, 24)
    E(f"C{f}-3", f"J{f}-0", 12); E(f"J{f}-0", f"J{f}-1", 12); E(f"J{f}-1", f"D{f}-2", 10)

for f in FLOORS[:-1]:
    for s in ("SA", "SC", "SB", "TA", "TB"):
        E(f"{s}{f}", f"{s}{f+1}", 14)

# 별동 체육관 (본관 동쪽 끝 남쪽)
N("GYM", 1, "special", "체육관", "体育館", 80, -30); E("C1-8", "GYM", 30)

with open(f"{out}/nodes.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["node_id", "floor", "node_type", "label", "label_ja", "x", "y"]); w.writerows(nodes)
with open(f"{out}/edges.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["from_node", "to_node", "length", "accessible", "length_is_assumed"]); w.writerows(edges)

# 쉬는 시간 이동 그룹 (가정값). 출발 = 쉬는 시간 시작 후 초
groups = [
    ["G01", "R1-1", "LAB", 0, 28], ["G02", "R1-2", "GYM", 5, 30], ["G03", "R1-3", "ART", 0, 27], ["G04", "R1-4", "PC", 10, 29],
    ["G05", "R1-5", "GYM", 0, 26], ["G06", "R2-1", "LAB2", 0, 28], ["G07", "R2-2", "MUS", 5, 27], ["G08", "R2-3", "LAB", 15, 30],
    ["G09", "R2-4", "COOK", 0, 25], ["G10", "R2-5", "R1-2", 20, 28], ["G11", "R3-1", "PC", 0, 29], ["G12", "R3-2", "GYM", 0, 30],
    ["G13", "R3-3", "LANG", 10, 26], ["G14", "R3-4", "HALL", 0, 27], ["G15", "R3-5", "ART", 5, 28], ["G16", "LIB", "R3-1", 30, 20],
]
with open(f"{out}/groups.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["group_id", "origin_node", "destination_node", "departure_time", "group_size", "speed"])
    w.writerows([g + [""] for g in groups])
with open(f"{out}/floors.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["floor_id", "name_ko", "name_ja", "height_m", "height_is_assumed"])
    w.writerows([[f, f"{f}층", f"{f}階", (f - 1) * 4, 1] for f in FLOORS])
config = {"simulation_step_seconds": 1, "cell_size": 2.0, "merge_time_tolerance_seconds": 2, "default_speed": 1.2,
          "simulation_duration": 180, "path_tie_rule": "fixed", "random_seed": 42, "merge_mode": "proximity"}
with open(f"{out}/config.json", "w", encoding="utf-8") as fh:
    json.dump(config, fh, indent=2, ensure_ascii=False)
print(len(nodes), "nodes", len(edges), "edges", len(groups), "groups")
