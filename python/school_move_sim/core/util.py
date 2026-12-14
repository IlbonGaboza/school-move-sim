"""웹판(sim-engine.js)과 결과를 맞추기 위한 공통 유틸."""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

EPS = 1e-9
MASK = 0xFFFFFFFF


def fmt(x) -> str:
    """소수 셋째 자리 반올림(0.5는 0에서 먼 쪽) 후 끝의 0 제거. JS toFixed(3)과 같은 결과."""
    d = Decimal(float(x)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    s = format(d, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def mulberry32(seed: int):
    """웹판과 같은 난수열을 내는 32비트 난수 생성기."""
    a = seed & MASK

    def imul(x, y):
        return (x * y) & MASK

    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & MASK
        t = imul(a ^ (a >> 15), a | 1)
        t = (t ^ ((t + imul(t ^ (t >> 7), t | 61)) & MASK)) & MASK
        return ((t ^ (t >> 14)) & MASK) / 4294967296

    return rnd


def parse_time(v) -> float:
    """초(숫자) 또는 분:초."""
    s = str(v).strip()
    if ":" in s:
        m, sec = s.split(":")[:2]
        return float(m) * 60 + float(sec)
    return float(s)


def edge_id(u: str, v: str) -> str:
    return f"{u}~{v}" if u <= v else f"{v}~{u}"
