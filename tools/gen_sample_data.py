"""가상 학교(가정값) 샘플 데이터 생성 스크립트. 실제 평면도가 오면 CSV를 교체한다."""
import csv, json, os, sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

nodes, edges = [], []
FLOORS = [1, 2, 3]
ROOM_X = [10, 20, 40, 50]
SPECIAL = {1: ("LAB", "과학실", "理科室"), 2: ("LIB", "도서실", "図書室"), 3: ("MUS", "음악실", "音楽室")}

for f in FLOORS:
    for i in range(7):
        nodes.append([f"C{f}-{i}", f, "corridor", f"{f}F 복도{i}", f"{f}F 廊下{i}", i * 10, 0])
    for k, x in enumerate(ROOM_X, 1):
        nodes.append([f"R{f}-{k}", f, "classroom", f"{f}-{k} 교실", f"{f}-{k} 教室", x, 7])
        edges.append([f"C{f}-{x // 10}", f"R{f}-{k}", 7, 1])
    sid, ko, ja = SPECIAL[f]
    nodes.append([f"{sid}", f, "special", ko, ja, 30, -7])
    edges.append([f"C{f}-3", sid, 7, 1])
    nodes.append([f"SA{f}", f, "stairs", f"{f}F 서쪽 계단", f"{f}F 西階段", -4, 0])
    nodes.append([f"SB{f}", f, "stairs", f"{f}F 동쪽 계단", f"{f}F 東階段", 64, 0])
    edges.append([f"SA{f}", f"C{f}-0", 4, 1])
    edges.append([f"C{f}-6", f"SB{f}", 4, 1])
    for i in range(6):
        edges.append([f"C{f}-{i}", f"C{f}-{i+1}", 10, 1])
for f in FLOORS[:-1]:
    edges.append([f"SA{f}", f"SA{f+1}", 14, 1])
    edges.append([f"SB{f}", f"SB{f+1}", 14, 1])
nodes.append(["GYM", 1, "special", "체육관", "体育館", 60, -18])
edges.append(["C1-6", "GYM", 25, 1])

with open(f"{out}/nodes.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["node_id", "floor", "node_type", "label", "label_ja", "x", "y"])
    w.writerows(nodes)
with open(f"{out}/edges.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["from_node", "to_node", "length", "accessible", "length_is_assumed"])
    w.writerows([e + [1] for e in edges])

# 쉬는 시간 이동 그룹 (가정값): departure_time = 쉬는 시간 시작 후 초
groups = [
    ["G01", "R1-1", "LAB", 0, 28, ""],
    ["G02", "R1-4", "GYM", 5, 30, ""],
    ["G03", "R2-1", "LAB", 0, 27, ""],
    ["G04", "R2-2", "GYM", 10, 29, "1.4"],
    ["G05", "R3-3", "LIB", 0, 25, ""],
    ["G06", "R3-1", "LAB", 20, 26, "1.0"],
    ["G07", "R2-4", "MUS", 5, 28, ""],
    ["G08", "R1-2", "MUS", 15, 27, ""],
    ["G09", "R3-4", "GYM", 0, 30, ""],
    ["G10", "R2-3", "R3-2", 30, 24, ""],
]
with open(f"{out}/groups.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["group_id", "origin_node", "destination_node", "departure_time", "group_size", "speed"])
    w.writerows(groups)

config = {
    "simulation_step_seconds": 1,
    "cell_size": 2.0,
    "merge_time_tolerance_seconds": 2,
    "default_speed": 1.2,
    "simulation_duration": 180,
    "path_tie_rule": "fixed",
    "random_seed": 42,
    "merge_mode": "proximity",
}
# 층 정보 (가정값): 3D 화면에서 층 높이로 쓴다
with open(f"{out}/floors.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["floor_id", "name_ko", "name_ja", "height_m", "height_is_assumed"])
    w.writerows([[f, f"{f}층", f"{f}階", (f - 1) * 4, 1] for f in FLOORS])

with open(f"{out}/config.json", "w", encoding="utf-8") as fh:
    json.dump(config, fh, indent=2, ensure_ascii=False)
print(len(nodes), "nodes", len(edges), "edges", len(groups), "groups")
