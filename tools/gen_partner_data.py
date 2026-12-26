"""일본 협력 학교 도면(손글씨 치수 포함)을 바탕으로 만든 학교 데이터.

치수 (도면 손글씨 + 확인 답변)
- 普通教室棟(일반교실동) 복도: 54.40m (전 층). 교실 한 칸 폭 9m
- 実習棟(실습동) 복도: 72.22m (1~4층). 동쪽 끝이 일반교실동 동쪽 끝과 같은 선이라고 봄
- 特別教室棟(특별교실동) 세로 복도: 50.90m (1~4층, 일반교실동 ↔ 실습동), 34.40m (5층), 34.50m (6층)
- 5층: 準備室에서 3-5 앞까지 11.80m
가정 (도면에 없음, 실제 값이 오면 바꾼다)
- 방의 위치: 도면 그림의 비율로 어림. 특별교실동 복도는 일반교실동 서쪽 끝에서 39m 지점
- 층 높이 3.5m, 계단 한 층 이동 거리 10m, 복도 폭은 화면 설정(theme) 기본값
- 계단: 일반교실동 서쪽·동쪽 끝, 특별교실동, 실습동 서쪽·동쪽 (층마다 같은 자리라고 봄)
- 체육관: 동쪽 별동, 1층 일반교실동 동쪽 끝에서 18m
- 반 이동은 시간표(tools/partner_timetable.py)에서 계산. 쉬는 시간 10분, 1반 40명·2~6반 31명 (전교 585명)
- 3·4층, 1·2층은 같은 규격 (일본 측 답변). 교실·음악실·미술실·강의실은 복도에서 9m (방 가운데까지 4.5m)
사용: python tools/gen_partner_data.py python/school_move_sim/data_partner
"""
import csv, json, os, sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
FLOORS = [1, 2, 3, 4, 5, 6]
H = 3.5
FUTSU_L, JISSHU_L = 54.40, 72.22
JX0 = FUTSU_L - JISSHU_L          # 실습동 서쪽 끝 x (-17.82)
SX = 39.0                          # 특별교실동 세로 복도 x
SPECIAL_L = {1: 50.90, 2: 50.90, 3: 50.90, 4: 50.90, 5: 34.40, 6: 34.50}

nodes, edges = [], []
def N(i, f, t, ko, ja, x, y, w='', d=''): nodes.append([i, f, t, ko, ja, round(x, 2), round(y, 2), w, d])
def E(a, b, L): edges.append([a, b, round(L, 2), 1, 1])

# 방 목록: (id, 한국어, 일본어, 따라가는 복도, 위치(복도 방향 m), 옆으로 떨어진 거리(+/-), 종류)
# 복도: F=일반교실동(x 방향, y=0) / S=특별교실동(y 방향, x=SX) / J=실습동(x 방향, y=Sl)
ROOMS = {
    1: [("F", "OFF1", "주사실", "主事室", 5, -6, "special"), ("F", "OFF2", "사무실", "事務室", 16, -6, "special"),
        ("F", "OFF3", "탕비실", "湯沸室", 27, -6, "special"), ("F", "PRIN", "교장실", "校長室", 36, -6, "special"),
        ("F", "MEET1", "소회의실", "小会議室", 46, -6, "special"), ("F", "ENT", "현관", "玄関", 22, 5, "special"),
        ("F", "LOCK1", "탈의실", "更衣室", 31, 5, "special"),
        ("S", "EXH", "전시자료실", "展示資料室", 8, -5, "special"), ("S", "HEALTH", "보건실", "保健室", 6, 6, "special"),
        ("S", "CNSL", "교육상담실", "教育相談室", 13, 6, "special"), ("S", "SCI", "사이언스 스퀘어", "サイエンススクエア", 24, 7, "special"),
        ("J", "MAT", "재료계측실", "材料計測室", -12, 6, "special"), ("J", "GRIND", "연삭실", "研削", 6, 6, "special"),
        ("J", "MILL", "밀링실", "フライス", 18, 6, "special"), ("J", "FIN", "수가공실", "手仕上げ", 30, 6, "special"),
        ("J", "EQ1", "기자재실", "機材室", 46, 6, "special"), ("J", "L105", "105 강의실", "105講義室", -12, -5, "special"),
        ("J", "NC", "NC 공작기계실", "NC工作機械室", 0, -6, "special"), ("J", "LATHE", "선반실", "旋盤", 12, -6, "special"),
        ("J", "WELD", "용접실", "溶接", 24, -6, "special"), ("J", "FLUID", "유체·원동기실", "流体／原動機室", 50, -6, "special")],
    2: [("F", "BIGMEET", "대회의실", "大会議室", 8, -6, "special"), ("F", "STAFF", "교무실", "職員室", 28, -6, "special"),
        ("F", "PRINT", "인쇄실", "印刷室", 45, -6, "special"), ("F", "BCAST", "방송실", "放送室", 51, -5, "special"),
        ("F", "STLK", "교직원 탈의실", "職員更衣室", 20, 5, "special"), ("F", "TEACH", "강사 대기실", "講師控室", 30, 5, "special"),
        ("S", "CAREER", "진로상담실", "進路相談室", 8, -5, "special"), ("S", "CRDOC", "진로자료실", "進路資料室", 15, -5, "special"),
        ("S", "LIB", "도서실", "図書室", 9, 7, "special"), ("S", "AV", "시청각실", "視聴覚室", 24, 7, "special"),
        ("S", "EQ2", "기자재실", "機材室", 34, -5, "special"),
        ("J", "CAD1", "제1 CAD실", "第1CAD室", -12, 6, "special"), ("J", "CAD2", "제2 CAD실", "第2CAD室", -3, 6, "special"),
        ("J", "DRAW1", "제1 제도실", "第1製図室", 8, 7, "special"), ("J", "DRAW2", "제2 제도실", "第2製図室", 22, 7, "special"),
        ("J", "CTRL", "제어기기실", "制御機器室", 34, 6, "special"), ("J", "MEAS", "응용계측실", "応用計測室", 46, 6, "special"),
        ("J", "S201", "201 세미나실", "201ゼミ室", -14, -5, "special"), ("J", "S202", "202 세미나실", "202ゼミ室", -8, -5, "special"), ("J", "S203", "203 세미나실", "203ゼミ室", -2, -5, "special"), ("J", "S204", "204 세미나실", "204ゼミ室", 14, -5, "special"), ("J", "ELEC1", "제1 전기공작실", "第1電気工作室", 6, -6, "special"),
        ("J", "ELEC2", "제2 전기공작실", "第2電気工作室", 22, -6, "special")],
    3: [*[("F", f"R1-{k}", f"1-{k} 교실", f"1-{k} 教室", 4.5 + 9 * (k - 1), -4.5, "classroom") for k in range(1, 7)],
        ("F", "LOCK3A", "로커룸", "ロッカールーム", 4.7, 5, "special"), ("F", "TALK3", "담화실", "談話室", 21, 5, "special"), ("F", "LOCK3B", "로커룸", "ロッカールーム", 29.5, 5, "special"), ("F", "WC3", "화장실", "トイレ", 47, 5, "special"),
        ("S", "STU", "학생회실", "生徒会室", 9, -5, "special"), ("S", "JPN", "다다미실", "和室", 18, -5, "special"),
        ("S", "SEW", "피복실", "被服室", 9, 7, "special"), ("S", "PREP3", "준비실", "準備室", 19, 6, "special"),
        ("S", "COOK", "조리실", "調理室", 30, 7, "special"),
        ("J", "CHEMP", "화학제조실", "化学製造室", -13.5, 6, "special"), ("J", "CHEMA", "화학분석실", "化学分析室", -0.6, 7, "special"),
        ("J", "PHYC", "물리화학실", "物理化学室", 8, 7, "special"), ("J", "MATC", "재료화학실", "材料化学室", 24, 7, "special"),
        ("J", "ENVA", "환경분석실", "環境分析室", 34, 7, "special"), ("J", "INST", "기기분석실", "機器分析室", 49, 7, "special"),
        ("J", "S304", "304 세미나실", "304ゼミ室", -13.5, -5, "special"), ("J", "BIO", "바이오화학실", "バイオ化学室", 11.4, -5, "special"),
        ("J", "L305", "305 강의실", "305講義室", 26, -5, "special")],
    4: [*[("F", f"R2-{k}", f"2-{k} 교실", f"2-{k} 教室", 4.5 + 9 * (k - 1), -4.5, "classroom") for k in range(1, 7)],
        ("F", "LOCK4A", "로커룸", "ロッカールーム", 4.7, 5, "special"), ("F", "TALK4", "담화실", "談話室", 21, 5, "special"), ("F", "LOCK4B", "로커룸", "ロッカールーム", 29.5, 5, "special"), ("F", "WC4", "화장실", "トイレ", 47, 5, "special"),
        ("S", "MAT4A", "교재실", "教材室", 10, -5, "special"), ("S", "MAT4B", "교재실", "教材室", 22, -5, "special"),
        ("S", "CALL", "CALL 교실", "CALL教室", 8, 7, "special"), ("S", "L401", "401 강의실", "401講義室", 17, 6, "special"),
        ("S", "PC", "컴퓨터실", "パソコン室", 28, 7, "special"),
        ("J", "IT", "정보기술실", "情報技術室", -10, 7, "special"), ("J", "DES1", "제1 정보디자인실", "第1情報デザイン室", 9, 7, "special"),
        ("J", "DES2", "제2 정보디자인실", "第2情報デザイン室", 30, 7, "special"), ("J", "LAYOUT", "레이아웃실", "レイアウト室", 48, 7, "special"),
        ("J", "S401", "401 세미나실", "401ゼミ室", -10, -5, "special"), ("J", "S402", "402 세미나실", "402ゼミ室", 4, -5, "special"), ("J", "L405", "405 강의실", "405講義室", 22, -5, "special")],
    5: [*[("F", f"R3-{k}", f"3-{k} 교실", f"3-{k} 教室", 4.5 + 9 * (k - 1), -4.5, "classroom") for k in range(1, 5)],
        ("F", "PREP5A", "준비실", "準備室", 37.5, -6, "special"), ("F", "BIOL", "생물실험실", "生物実験室", 47, -6, "special"),
        ("F", "LOCK5A", "로커룸", "ロッカールーム", 4.7, 5, "special"), ("F", "TALK5", "담화실", "談話室", 21, 5, "special"), ("F", "LOCK5B", "로커룸", "ロッカールーム", 29.5, 5, "special"), ("F", "WC5", "화장실", "トイレ", 44, 5, "special"),
        ("S", "R3-5", "3-5 교실", "3-5 教室", 8, -4.5, "classroom"), ("S", "R3-6", "3-6 교실", "3-6 教室", 19.8, -4.5, "classroom"),
        ("S", "CHEM", "화학실험실", "化学実験室", 9, 7, "special"), ("S", "PREP5B", "준비실", "準備室", 18, 6, "special"),
        ("S", "PHYS", "물리실험실", "物理実験室", 28, 7, "special")],
    6: [("S", "L602", "602 강의실", "602講義室", 8, -4.5, "special"), ("S", "L601", "601 강의실", "601講義室", 19, -4.5, "special"),
        ("S", "MUS", "음악실", "音楽室", 9, 4.5, "special"), ("S", "PREP6", "준비실", "準備室", 18, 6, "special"),
        ("S", "ART", "미술실", "美術室", 28, 4.5, "special"), ("F", "STORE6", "창고", "倉庫", 50, 5, "special")],
}
# 계단 (층마다 같은 자리): id, 한국어, 일본어, 붙는 복도, 위치, 옆 거리, 있는 층
STAIRS = [("SW", "서쪽 계단", "西階段", "F", 13, 4, range(1, 6)),
          ("SE", "동쪽 계단", "東階段", "F", FUTSU_L + 2.2, 0, range(1, 7)),
          ("SP", "특별동 계단", "特別棟階段", "S", 30, -3.5, range(1, 7)),
          ("JW", "실습동 서쪽 계단", "実習棟西階段", "J", -6, -4, range(1, 5)),
          ("JE", "실습동 동쪽 계단", "実習棟東階段", "J", 44, -4, range(1, 5))]

def corridor_point(kind, f, s):
    if kind == "F": return (s, 0.0)
    if kind == "S": return (SX, s)
    return (s, SPECIAL_L[f])

# ── 보정: 손으로 잰 길이와 도면 비율로 어림한 방 위치를 "실제로 지을 수 있는" 배치로 맞춘다 ──
# 1) 모든 층에서 세 동의 복도선은 같은 자리 (위아래 층이 같은 기둥 위에 선다)
# 2) 방은 복도 양옆 띠 안에서 서로 겹치지 않고 빈틈없이 이어진다 (경계 = 이웃 방 사이 가운데)
# 3) 계단(폭 6m)과 다른 동 복도가 지나는 자리는 비워 둔다
# 4) 방 깊이: 교실 9m(일본 측 답변), 나머지는 도면 비율로 어림
CW = 3.0                                   # 복도 폭 (화면 설정과 같게)
DEPTH = {("F", -1): 9.0, ("F", 1): 8.0, ("S", -1): 4.5, ("S", 1): 11.4, ("J", 1): 15.0, ("J", -1): 8.0}
STAIR_W = 6.0

def side_span(kind, side, f):
    """복도 한쪽 띠에서 방이 들어갈 수 있는 구간과 막힌 구간"""
    if kind == "F":
        lo = SX + CW / 2 if f == 6 else 0.0
        return (lo, FUTSU_L), ([(SX - CW / 2, SX + CW / 2)] if side == 1 else [])
    if kind == "S":
        top = SPECIAL_L[f] - CW / 2 - DEPTH[("J", -1)] if f <= 4 else SPECIAL_L[f]
        return (CW / 2 + DEPTH[("F", 1)], top), []
    return (JX0, FUTSU_L), ([(SX - CW / 2, SX + CW / 2)] if side == -1 else [])

def fit_rooms(f):
    out = []
    fill_n = [0]
    groups = {}
    for kind, rid, ko, ja, s0, off, typ in ROOMS[f]:
        groups.setdefault((kind, 1 if off > 0 else -1), []).append((rid, ko, ja, s0, typ))
    for (kind, side), items in groups.items():
        (lo, hi), blocked = side_span(kind, side, f)
        for sid, _, _, k2, s2, off2, fl in STAIRS:
            if k2 == kind and f in fl and sid != "SE" and (1 if off2 > 0 else -1) == side:
                blocked.append((s2 - STAIR_W / 2, s2 + STAIR_W / 2))
        free, cur = [], lo                    # 막힌 곳을 뺀 빈 구간들
        for a, b in sorted(blocked):
            if a > cur: free.append((cur, min(a, hi)))
            cur = max(cur, b)
        if cur < hi: free.append((cur, hi))
        free = [(a, b) for a, b in free if b - a > 1]
        def home(it):                          # 방 가운데가 들어 있는 (없으면 가장 가까운) 빈 구간
            return min(free, key=lambda fr: 0 if fr[0] <= it[3] <= fr[1] else min(abs(it[3] - fr[0]), abs(it[3] - fr[1])))
        for a, b in free:
            inside = sorted([it for it in items if home(it) == (a, b)], key=lambda it: it[3])
            if not inside:                     # 도면에 이름이 없는 빈 자리: 벽이 끊기지 않게 "기타 공간"으로 채운다
                if b - a < 4: continue
                fill_n[0] += 1
                inside = [(f"X{f}-{fill_n[0]}", "기타 공간", "その他の部屋", (a + b) / 2, "special")]
            cs = [min(max(it[3], a + 1), b - 1) for it in inside]
            edges_ = [a] + [(cs[i] + cs[i + 1]) / 2 for i in range(len(cs) - 1)] + [b]
            if min(y - x for x, y in zip(edges_, edges_[1:])) < 3.5:   # 너무 좁은 방이 생기면 똑같이 나눈다
                edges_ = [a + (b - a) * i / len(inside) for i in range(len(inside) + 1)]
            d = DEPTH[(kind, side)]
            for it, x0, x1 in zip(inside, edges_, edges_[1:]):
                rid, ko, ja, _, typ = it
                out.append((kind, rid, ko, ja, round((x0 + x1) / 2, 2), side * (CW / 2 + d / 2), typ, round(x1 - x0, 2), d))
    return out

ROOMS_FIT = {f: fit_rooms(f) for f in FLOORS}
overlaps = [(f, r[1]) for f in FLOORS for r in ROOMS_FIT[f] if r[7] < 2.5]
assert not overlaps, overlaps

for f in FLOORS:
    has_J, has_F = f <= 4, True
    sl = SPECIAL_L[f]
    # 복도 노드 위치: 방·계단의 투영점 + 양 끝 + 교차점
    stops = {"F": {0.0, FUTSU_L, SX} if f != 6 else {SX, FUTSU_L}, "S": {0.0, sl}, "J": ({JX0, FUTSU_L, SX} if has_J else set())}
    for kind, rid, ko, ja, s, off, typ, w, d in ROOMS_FIT[f]: stops[kind].add(float(s))
    for sid, ko, ja, kind, s, off, fl in STAIRS:
        if f in fl and kind in stops and (kind != "J" or has_J): stops[kind].add(float(min(s, FUTSU_L) if kind == "F" else s))
    stops["F"] = {s for s in stops["F"] if f != 6 or s >= SX}
    ids = {}
    for kind in ("F", "S", "J"):
        pts = sorted(stops[kind])
        prev = None
        for s in pts:
            x, y = corridor_point(kind, f, s)
            key = (round(x, 2), round(y, 2))
            nid = ids.get(key) or f"{kind}{f}-{len([k for k in ids if True])}"
            if key not in ids:
                ids[key] = nid
                label = {"F": ("일반교실동 복도", "普通教室棟廊下"), "S": ("특별교실동 복도", "特別教室棟廊下"), "J": ("실습동 복도", "実習棟廊下")}[kind]
                N(nid, f, "corridor", f"{f}F {label[0]}", f"{f}F {label[1]}", x, y)
            if prev is not None: E(prev[0], nid, abs(s - prev[1]))
            prev = (nid, s)
    def at(kind, s):
        x, y = corridor_point(kind, f, s); return ids[(round(x, 2), round(y, 2))]
    for kind, rid, ko, ja, s, off, typ, w, d in ROOMS_FIT[f]:
        x, y = corridor_point(kind, f, s)
        if kind == "S": N(rid, f, typ, ko, ja, x + off, y, w, d)
        else: N(rid, f, typ, ko, ja, x, y + off, w, d)
        E(at(kind, s), rid, d / 2)             # 문에서 방 가운데까지
    for sid, ko, ja, kind, s, off, fl in STAIRS:
        if f not in fl: continue
        if sid == "SE":
            N(f"{sid}{f}", f, "stairs", f"{f}F {ko}", f"{f}F {ja}", s, 0); E(at("F", FUTSU_L), f"{sid}{f}", s - FUTSU_L)
            continue
        x, y = corridor_point(kind, f, s)
        if kind == "S": N(f"{sid}{f}", f, "stairs", f"{f}F {ko}", f"{f}F {ja}", x + off, y)
        else: N(f"{sid}{f}", f, "stairs", f"{f}F {ko}", f"{f}F {ja}", x, y + off)
        E(at(kind, s), f"{sid}{f}", abs(off))
    if f == 1:
        N("GYM", 1, "special", "체육관", "体育館", FUTSU_L + 18, -2); E(at("F", FUTSU_L), "GYM", 18)

for sid, ko, ja, kind, s, off, fl in STAIRS:
    fl = list(fl)
    for a, b in zip(fl, fl[1:]): E(f"{sid}{a}", f"{sid}{b}", 10)

with open(f"{out}/nodes.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["node_id", "floor", "node_type", "label", "label_ja", "x", "y", "width_m", "depth_m"]); w.writerows(nodes)
with open(f"{out}/edges.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["from_node", "to_node", "length", "accessible", "length_is_assumed"]); w.writerows(edges)

# 이동 그룹: 시간표(timetable.py)에서 쉬는 시간마다 계산한다
sys.path.insert(0, os.path.dirname(__file__))
from partner_timetable import all_breaks
breaks = all_breaks()
default = max(breaks, key=lambda b: b["moving"])
with open(f"{out}/groups.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["group_id", "class_id", "origin_node", "destination_node", "departure_time", "group_size", "speed"])
    w.writerows([[g["group_id"], g["class_id"], g["origin_node"], g["destination_node"], g["departure_time"], g["group_size"], ""] for g in default["groups"]])
with open(f"{out}/breaks.json", "w", encoding="utf-8") as fh:
    json.dump({"default": default["id"], "breaks": breaks}, fh, ensure_ascii=False)
groups = default["groups"]
with open(f"{out}/floors.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh); w.writerow(["floor_id", "name_ko", "name_ja", "height_m", "height_is_assumed"])
    w.writerows([[f, f"{f}층", f"{f}階", round((f - 1) * H, 2), 1] for f in FLOORS])
config = {"simulation_step_seconds": 1, "cell_size": 2.0, "merge_time_tolerance_seconds": 2, "default_speed": 1.2,
          "simulation_duration": 600, "path_tie_rule": "fixed", "random_seed": 42, "merge_mode": "proximity"}
with open(f"{out}/config.json", "w", encoding="utf-8") as fh:
    json.dump(config, fh, indent=2, ensure_ascii=False)
print(len(nodes), "nodes", len(edges), "edges", len(groups), "groups")
