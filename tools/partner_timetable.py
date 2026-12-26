"""일본 협력 학교 2026년도 시간표(제3판)와 교실 사용표를 옮겨 적고, 쉬는 시간마다 반별 이동을 계산한다.

옮겨 적은 자료
- TT: 반별 시간표 (요일마다 1~7교시). "^" = 앞 교시와 같은 수업(2시간 연속), "-" = 수업 없음
- ROOMS: 교실 사용표 (특별실·강의실·세미나실을 어느 반이 쓰는지). 반 표기 "1-34" = 1-3반과 1-4반

이동 규칙 (가정, 바뀌면 여기만 고친다)
- 체육 → 체육관, 정보 → 컴퓨터실, 화학기초 → 화학실험실, 생물기초 → 생물실험실 (반 전체)
- 실습·과제연구·졸업연구·공업기초·공학 → 실습동 실습실 여러 곳으로 나뉘어 이동
- 교실 사용표에 나온 수업:
  · 반 전체 수업(理数○○, 探究, 家基礎, 情報I, 理数探 등) → 반 전체가 그 교실로
  · 음악·미술 → 반의 절반씩 음악실·미술실로
  · 나머지(수준별·선택 수업) → 그 교실로 가는 몫 = 1 / (그 시간 그 반이 나온 칸 수 + 칸에 묶인 반 수), 나머지는 자기 교실에 남음
- 3학년 선택 과목(A: C: D: E: F: G: …) → 같은 글자의 선택 교실과 자기 교실에 고르게 나뉨
- 점심시간(4→5교시)은 쉬는 시간이 아니므로 뺀다
- 반 학생은 한꺼번에 나가지 않고 6명 안팎씩(최대 5무리) 나뉘어 0~8분 사이에 고르게 나선다.
  계산용으로만 나눈 것이라 class_id 로 같은 반임을 표시한다: 화면에는 반 이름으로만 보이고, 같은 반끼리는 엇갈림으로 세지 않는다
"""
from collections import defaultdict

DAYS = ["mon", "tue", "wed", "thu", "fri"]
DAY_KO = {"mon": "월", "tue": "화", "wed": "수", "thu": "목", "fri": "금"}
DAY_JA = {"mon": "月", "tue": "火", "wed": "水", "thu": "木", "fri": "金"}
CLASSES = [f"{g}-{c}" for g in (1, 2, 3) for c in range(1, 7)]
SIZE = {k: (40 if k.endswith("-1") else 31) for k in CLASSES}
HOME = {k: f"R{k}" for k in CLASSES}
BREAKS_AFTER = [1, 2, 3, 5, 6]   # 4→5 는 점심시간
DEPART_LAST = 480                # 쉬는 시간 10분 중 나서는 시간대: 0~8분

_T = """
1-1 mon 音美 ^ 数IA 現国 言文 理数化 数IB
1-2 mon 音美 ^ ECI ^ 公共 数I 言文
1-3 mon 生基 言文 音美 ^ 数I ECI ^
1-4 mon 言文 生基 音美 ^ 数I ECI ^
1-5 mon 化基 数I 言文 情報 音美 ^ 数A
1-6 mon 言文 数I 現国 情報 音美 ^ 数A
2-1 mon 理数生 ECII 理数探 ^ ^ 論表II 理数II
2-2 mon 課研 ^ ^ ECII 地総 論表II 物・化・生
2-3 mon 数II 物理・化学 ^ 保健 課研 ^ ^
2-4 mon 課研 ^ ^ 地総 数BC 保健 数II
2-5 mon 数II 物理・化学 ^ 論国 課研 ^ ^
2-6 mon 課研 ^ ^ 数BC 保健 論国 数II
3-1 mon 理数情 ^ 体育 ^ 論国 - -
3-2 mon 論国 歴総 体育 ^ A:数III G:地探 ^
3-3 mon 体育 ^ 歴総 A:数III ECIII G:政経 ^
3-4 mon 論国 ECIII ^ A:数III 歴総 G:数C ^
3-5 mon 体育 ^ 論国 A:IIB演 ECIII G:数C ^
3-6 mon 論表III ECIII ^ A:IIB演 論国 G:ソフト ^
1-1 tue 理数化 ^ 体育 歴総 ECI ^ 現国
1-2 tue 物基 ^ 体育 論表I 数I 探究 ^
1-3 tue 数I 体育 化基 情報 現国 生基 数A
1-4 tue 数I 体育 化基 情報 数A 現国 生基
1-5 tue 体育 現国 数I 生基 工基 ^ ^
1-6 tue 体育 生基 数I 化基 工基 ^ ^
2-1 tue ECII ^ 保健 論国 地総 理数II 理数特
2-2 tue 理論I ^ 数BC 数II 物・化・生 ^ 保健
2-3 tue 論表II 数BC 理論I ^ 数II ECII ^
2-4 tue 理論I ^ 論表II 物・生 ECII 数II 数BC
2-5 tue 論表II 保健 理論I ^ 数II ECII ^
2-6 tue 理論I ^ 地総 物・生 ECII 数II 論国
3-1 tue 理物特・理生特 ^ 理数II ECIII 論表III T:数特講 ^
3-2 tue 歴総 ECIII ^ 必理演 A:数III D:地探 ^
3-3 tue 卒研 ^ ^ A:数III 論国 D:コンシス ^
3-4 tue ECIII 論表III 必理演 A:数III 体育 D:物演 ^
3-5 tue 卒研 ^ ^ A:IIB演 歴総 - -
3-6 tue ECIII 歴総 必理演 A:IIB演 体育 D:生演 ^
1-1 wed 理数生 ^ 保健 公共 歴総 理数物 ^
1-2 wed 数I 保健 公共 数A 工学 ^ ^
1-3 wed ECI 数A 論表I 保健 公共 探究 ^
1-4 wed ECI 論表I 公共 現国 保健 探究 ^
1-5 wed 公共 現国 ECI 情報 論表I 保健 化基
1-6 wed 現国 公共 ECI 情報 数A 論表I 保健
2-1 wed 理数物 ^ 理数化 ^ 体育 ECII 論表II
2-2 wed 数II ECII 家基礎 ^ 体育 数BC 論国
2-3 wed 実習 ^ ^ 数II ECII 体育 地総
2-4 wed 家基礎 ^ 物理・生物 ^ 論国 論表II 体育
2-5 wed 実習 ^ ^ 数II ECII 体育 数BC
2-6 wed 論表II 数BC 物理・生物 ^ 家基礎 ^ 体育
3-1 wed 理化特 ^ 理数II 理物特・理生特 ECIII 理数特 ^
3-2 wed ECIII 論表III 理論II A:数III 必理演 E:英演 ^
3-3 wed 論国 理論II ECIII ^ A:数III E:政経 ^
3-4 wed 体育 ^ 理論II 論国 A:数III E:数C ^
3-5 wed 歴総 理論II ECIII ^ A:IIB演 E:数C ^
3-6 wed 体育 ^ 理論II 歴総 A:IIB演 E:原動機 ^
1-1 thu 情報I ^ 論表I 体育 公共 ECI LHR
1-2 thu 生基 化基 現国 体育 ECI 情報 LHR
1-3 thu 物基 ^ 体育 情報 論表I 公共 LHR
1-4 thu 物基 ^ 体育 情報 化基 論表I LHR
1-5 thu 数I 体育 物基 ^ 探究 ^ LHR
1-6 thu 数I 体育 物基 ^ 探究 ^ LHR
2-1 thu 地総 論国 古探I 理数特 理数生 ^ LHR
2-2 thu 実習 ^ ^ 数II ECII ^ LHR
2-3 thu 論国 ECII 数II 数BC 物・化 地総 LHR
2-4 thu 実習 ^ ^ ECII 地総 数II LHR
2-5 thu 数BC ECII 数II 地総 物・化 論国 LHR
2-6 thu 実習 ^ ^ ECII 数BC 数II LHR
3-1 thu U:古探II ^ 理数II ^ 体育 理化特 LHR
3-2 thu F:英演 ^ 論国 論表III 体育 理論II LHR
3-3 thu F:IIB演 ^ 必理演 歴総 理論II 論表III LHR
3-4 thu F:物理 ^ 歴総 必理演 ECIII 理論II LHR
3-5 thu - - 必理演 論表III 理論II 論国 LHR
3-6 thu F:生物 ^ 論表III 必理演 ECIII 理論II LHR
1-1 fri 数IB 論表I 探究基 ^ 言文 数IA ^
1-2 fri 現国 生基 論表I 情報 数A 言文 化基
1-3 fri 化基 数I 言文 現国 工基 ^ ^
1-4 fri 言文 数I 公共 数A 工基 ^ ^
1-5 fri 公共 言文 数A 生基 ECI ^ 論表I
1-6 fri 化基 公共 生基 論表I ECI ^ 言文
2-1 fri 古探I 理数II ^ 理数物 家基礎 ^ 体育
2-2 fri 数II 論表II 数BC 物・化・生 地総 論国 体育
2-3 fri 論表II 数BC 家基礎 ^ 物・化・生 体育 論国
2-4 fri 物・生 論国 ECII ^ 体育 数BC 数II
2-5 fri 家基礎 ^ 数BC 論表II 物・化 体育 地総
2-6 fri 物・生 地総 ECII ^ 体育 論表II 数II
3-1 fri 理数II 論表III 理数探 ^ 論国 ECIII ^
3-2 fri 卒研 ^ ^ ECIII A:数III - -
3-3 fri 論表III 必理演 体育 A:数III ECIII C:IIB演 ^
3-4 fri 卒研 ^ ^ A:数III 論表III C:物理 ^
3-5 fri 論表III 必理演 体育 A:IIB演 ECIII - -
3-6 fri 卒研 ^ ^ A:IIB演 論国 C:生物 ^
"""

# 교실 사용표: 교실, 요일, 교시들, 과목, 반들 (반이 없으면 3학년 선택 과목 교실)
_R = """
L105 mon 2,3 ECIII 3-46
L105 mon 5 ECIII 3-35
L105 tue 1 ECIII 3-46
L105 tue 2,3 ECIII 3-2
L105 tue 4 ECIII 3-1
L105 tue 5,6 ECI 1-1
L105 wed 1 ECIII 3-2
L105 wed 3,4 ECIII 3-35
L105 wed 5 ECIII 3-1
L105 thu 5 ECIII 3-46
L105 thu 6 ECI 1-1
L105 fri 4 ECIII 3-2
L105 fri 5 ECIII 3-35
L105 fri 6,7 ECIII 3-1
L305 mon 1 理数生 2-1
L305 mon 4 A:数III
L305 mon 5 A:IIB演
L305 mon 6 理数化 1-1
L305 tue 1,2 理数化 1-1
L305 tue 3 必生演 3-46
L305 tue 4 A:数III
L305 tue 5 A:IIB演
L305 tue 6,7 D:化演
L305 wed 1,2 理数生 1-1
L305 wed 4 A:IIB演
L305 wed 5 A:数III
L305 thu 1,2 F:化学
L305 thu 3 必生演 3-35
L305 thu 4 必生演 3-46
L305 thu 5,6 理数生 2-1
L305 fri 2 必生演 3-35
L305 fri 4 A:数III
L305 fri 5 A:IIB演
L305 fri 6,7 C:化学
L401 mon 2 ECII 2-1
L401 mon 4 ECII 2-2
L401 mon 6,7 ECI 1-34
L401 tue 1,2 ECII 2-1
L401 tue 4 必化演 3-2
L401 tue 5 ECII 2-46
L401 tue 6,7 ECII 2-35
L401 wed 1 ECI 1-34
L401 wed 2 ECII 2-2
L401 wed 3 ECI 1-56
L401 wed 5 ECII 2-35
L401 wed 6 ECII 2-1
L401 thu 2 ECII 2-35
L401 thu 4 ECII 2-46
L401 thu 5,6 ECII 2-2
L401 fri 3,4 ECII 2-46
L401 fri 5,6 ECI 1-56
L405 mon 1 数II 2-35
L405 mon 7 数II 2-46
L405 tue 1,2 物基 1-2
L405 tue 4 数II 2-2
L405 tue 5 数II 2-35
L405 tue 6 数II 2-46
L405 wed 1 数II 2-2
L405 wed 2 理論II 3-35
L405 wed 3 理論II 3-246
L405 wed 4 数II 2-35
L405 wed 5 必化演 3-2
L405 thu 3 数II 2-35
L405 thu 4 数II 2-2
L405 thu 5 理論II 3-35
L405 thu 6 理論II 3-246
L405 fri 1 数II 2-2
L405 fri 5,6 家基礎 2-1
L405 fri 7 数II 2-46
L601 mon 2 数I 1-56
L601 mon 3,4 ECI 1-2
L601 mon 5 数I 1-34
L601 mon 6 数I 1-2
L601 tue 1 数I 1-34
L601 tue 3 数I 1-56
L601 tue 5 数I 1-2
L601 wed 1 数I 1-2
L601 wed 3,4 理数化 2-1
L601 thu 1 数I 1-56
L601 thu 3,4 物基 1-56
L601 thu 5 ECI 1-2
L601 thu 6 数II 2-46
L601 fri 2 数I 1-34
L601 fri 4 理数物 2-1
L602 mon 2,3 化学 2-35
L602 mon 7 化学 2-2
L602 tue 1,2 理生特 3-1
L602 tue 4 必生演 3-2
L602 tue 5,6 化学 2-2
L602 wed 1,2 理数物 2-1
L602 wed 4 理生特 3-1
L602 wed 5 必生演 3-2
L602 wed 6,7 理数物 1-1
L602 thu 1,2 物基 1-34
L602 thu 3 必化演 3-35
L602 thu 5 化学 2-35
L602 fri 2 必化演 3-35
L602 fri 4 化学 2-2
L602 fri 5 化学 2-35
CALL mon 1,2 理数情 3-1
CALL mon 3,4,5 理数探 2-1
CALL thu 1,2 情報I 1-1
CALL fri 3,4 理数探 3-1
S202 mon 7 生物 2-2
S202 tue 4 生物 2-46
S202 tue 5,6 生物 2-2
S202 wed 3,4 生物 2-46
S202 fri 1 生物 2-46
S202 fri 4 生物 2-2
S204 wed 1,2 理化特 3-1
S204 thu 6 理化特 3-1
AV tue 6,7 探究 1-2
AV wed 6,7 探究 1-34
AV thu 5,6 探究 1-56
AV fri 3,4 探究基 1-1
S304 mon 4 A:理化
S304 tue 4 A:理化
S304 wed 5 A:理化
S304 fri 4 A:理化
S401 tue 4 論表I 1-2
S401 wed 2 論表I 1-4
S401 wed 3 論表I 1-3
S401 wed 5 論表I 1-5
S401 wed 6 論表I 1-6
S401 thu 3 論表I 1-1
S401 thu 5 論表I 1-3
S401 thu 6 論表I 1-4
S401 fri 2 論表I 1-1
S401 fri 3 論表I 1-2
S401 fri 4 論表I 1-6
S401 fri 7 論表I 1-5
S402 wed 1,2 家基礎 2-4
S402 wed 3,4 家基礎 2-2
S402 wed 5,6 家基礎 2-6
S402 fri 1,2 家基礎 2-5
S402 fri 3,4 家基礎 2-3
DRAW2 mon 4 A:製図
DRAW2 tue 4 A:製図
DRAW2 wed 5 A:製図
DRAW2 fri 4 A:製図
MAT thu 1,2 F:設計
MAT fri 6,7 C:設計
MUS mon 1,2 音楽I 1-12
MUS mon 3,4 音楽I 1-34
MUS mon 5,6 音楽I 1-56
ART mon 1,2 美術I 1-12
ART mon 3,4 美術I 1-34
ART mon 5,6 美術I 1-56
"""

WHOLE = ("理数", "探究", "家基礎", "情報", "理化特")
SUBJECT_ROOM = {"体育": "GYM", "情報": "PC", "化基": "CHEM", "生基": "BIOL"}
WORKSHOP = {   # 학년별로 쓰는 실습실 (가정)
    1: ["NC", "LATHE", "WELD", "FIN", "MILL", "GRIND"],
    2: ["ELEC1", "ELEC2", "CAD1", "CAD2", "CTRL", "MEAS", "DRAW1", "FLUID"],
    3: ["IT", "DES1", "DES2", "LAYOUT", "CHEMA", "PHYC", "MATC", "INST", "BIO"],
}
WORK_SUBJ = ("実習", "課研", "卒研", "工基", "工学")


def _expand(code):
    """'1-34' → ['1-3', '1-4'], '3-246' → ['3-2','3-4','3-6']"""
    g, cs = code.split("-")
    return [f"{g}-{c}" for c in cs]


def _parse():
    tt = {}
    for line in _T.strip().splitlines():
        k, d, *cells = line.split()
        assert len(cells) == 7, line
        row = []
        for c in cells:
            row.append(row[-1] if c == "^" else c)
        tt[(k, d)] = (row, cells)
    rooms = defaultdict(list)   # (day, period) -> [(room, subject, classes)]
    for line in _R.strip().splitlines():
        parts = line.split()
        room, d, ps, subj = parts[:4]
        classes = _expand(parts[4]) if len(parts) > 4 else []
        for p in ps.split(","):
            rooms[(d, int(p))].append((room, subj, classes))
    return tt, rooms


TT, ROOMS = _parse()


def where(k, d, p):
    """반 k 가 d요일 p교시에 있는 곳: {노드: 비율}. 수업이 없으면 {}."""
    subj = TT[(k, d)][0][p - 1]
    if subj == "-":
        return {}
    home, grade, num = HOME[k], int(k[0]), int(k[2])
    if ":" in subj and grade == 3 and subj[0] in "ACDEFG":
        opts = [r for r, s, cl in ROOMS[(d, p)] if not cl and s[0] == subj[0]]
        spots = [home] + opts
        return {r: 1 / len(spots) for r in spots}
    if subj.startswith(WORK_SUBJ):
        rs = WORKSHOP[grade]
        pick = [rs[(num + i) % len(rs)] for i in range(4)]
        return {r: 0.25 for r in pick}
    if subj in SUBJECT_ROOM:
        return {SUBJECT_ROOM[subj]: 1.0}
    mine = [(r, s, cl) for r, s, cl in ROOMS[(d, p)] if k in cl]
    if not mine:
        return {home: 1.0}
    if subj == "音美":
        return {r: 1 / len(mine) for r, _, _ in mine}
    if "・" not in subj and subj.startswith(WHOLE):
        return {r: 1 / len(mine) for r, _, _ in mine}
    out = {}
    for r, s, cl in mine:
        out[r] = out.get(r, 0) + 1 / (len(mine) + len(cl))
    rest = 1 - sum(out.values())
    if rest > 1e-9:
        out[home] = out.get(home, 0) + rest
    return out


def moves(d, p):
    """d요일 p교시 → p+1교시 쉬는 시간의 이동 그룹."""
    groups = []
    for k in CLASSES:
        row, raw = TT[(k, d)]
        if raw[p] == "^":           # 2시간 연속 수업: 그대로 있는다
            continue
        a, b = where(k, d, p), where(k, d, p + 1)
        if not a or not b:
            continue
        flows = []
        for ra, fa in a.items():
            for rb, fb in b.items():
                if ra != rb:
                    flows.append((ra, rb, SIZE[k] * fa * fb))
        flows.sort(key=lambda f: -f[2])
        n = 0
        for ra, rb, x in flows:
            size = round(x)
            if size < 1:
                continue
            gid = k if n == 0 else f"{k}{'abcdefghijklmnop'[n]}"
            # 종이 치자마자 다 같이 나가지 않는다: 몇 명씩 나눠서 10분 동안 나선다.
            # 다음 수업 전에 도착하도록 마지막 무리는 8분(480초)쯤 나선다.
            parts = min(5, max(1, round(size / 6)))
            sizes = [size // parts + (1 if i < size % parts else 0) for i in range(parts)]
            jitter = (int(k[0]) * 7 + int(k[2]) * 11 + n * 13) % 5 * 8 - 16    # 반마다 조금씩 다르게 (-16~+16초)
            for i, sz in enumerate(sizes):
                dep = max(0, min(DEPART_LAST, round((i + 0.5) / parts * DEPART_LAST + jitter)))
                groups.append({"group_id": gid if parts == 1 else f"{gid}({i + 1})", "class_id": k, "origin_node": ra, "destination_node": rb,
                               "departure_time": dep, "group_size": sz})
            n += 1
    return groups


def all_breaks():
    out = []
    for d in DAYS:
        for p in BREAKS_AFTER:
            g = moves(d, p)
            if not g:
                continue
            out.append({"id": f"{d}-{p}", "day": d, "after": p,
                        "label": f"{DAY_KO[d]} {p}→{p + 1}교시", "label_ja": f"{DAY_JA[d]} {p}→{p + 1}限",
                        "moving": sum(x["group_size"] for x in g), "groups": g})
    return out


if __name__ == "__main__":
    for b in all_breaks():
        print(b["id"], b["moving"], len(b["groups"]))
