"""시각화: 교내 지도(층을 위아래로 쌓아 그림) + 합류 후보 누적 지도 + 이동 애니메이션(GIF)."""
from __future__ import annotations

import math

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import animation  # noqa: E402

COLORS = ["#0a5cff", "#00a05a", "#f0a800", "#7b4fd6", "#f07c00", "#00a3a3", "#d6336c", "#8a6a2f", "#5b7083", "#6aa316"]
RED, AMBER, CORR = "#e6261f", "#ffb400", "#b9c0c8"


class Layout:
    """층마다 세로 띠를 배정해 (x, y, floor) 를 그림 좌표로 바꾼다."""

    def __init__(self, res, gap=3):
        ns = list(res.nodes.values())
        self.floors = sorted({n["floor"] for n in ns}, reverse=True)
        self.band, top = {}, 0.0
        for f in self.floors:
            ys = [n["y"] for n in ns if n["floor"] == f]
            hi, lo = max(ys) + 9, min(ys) - 7
            self.band[f] = (top, hi, hi - lo)
            top += hi - lo + gap
        self.total = top - gap
        xs = [n["x"] for n in ns]
        self.x0, self.x1 = min(xs) - 10, max(xs) + 10
        self.res = res

    def P(self, x, y, f):
        top, hi, _ = self.band[f]
        return x - self.x0, -(top + hi - y)

    def PN(self, nid):
        n = self.res.nodes[nid]
        return self.P(n["x"], n["y"], n["floor"])

    def cell(self, cid):
        c = self.res.cells[cid]
        e = self.res.edges[c["edge_id"]]
        (ax, ay), (bx, by) = self.PN(e.a), self.PN(e.b)
        r = (c["k"] + 0.5) / e.n
        return ax + (bx - ax) * r, ay + (by - ay) * r


def draw_base(ax, res, L, title=""):
    W = L.x1 - L.x0
    for f in L.floors:
        top, hi, h = L.band[f]
        ax.add_patch(plt.Rectangle((0, -(top + h)), W, h, color="#f4f6f8", zorder=0))
        ax.text(2.5, -(top + 5), f"{f}F", fontsize=13, fontweight="bold", va="center")
    for e in res.edges.values():
        A, B = res.nodes[e.a], res.nodes[e.b]
        (ax_, ay), (bx, by) = L.PN(e.a), L.PN(e.b)
        stair = A["floor"] != B["floor"]
        corr = A["type"] == "corridor" and B["type"] == "corridor"
        ax.plot([ax_, bx], [ay, by], color=AMBER if stair else CORR, lw=5 if corr else 2.5,
                ls=(0, (2, 1.5)) if stair else "-", solid_capstyle="round", zorder=1)
    for n in res.nodes.values():
        x, y = L.PN(n["id"])
        if n["type"] == "corridor":
            ax.plot(x, y, "o", ms=3, mfc="white", mec=CORR, zorder=2)
        elif n["type"] == "stairs":
            ax.plot(x, y, "s", ms=8, color=AMBER, zorder=2)
        else:
            ax.text(x, y, n["id"], fontsize=7, ha="center", va="center", zorder=3,
                    bbox=dict(boxstyle="round,pad=0.3", fc="white", ec="#121417", lw=0.8))
    ax.set_xlim(0, W)
    ax.set_ylim(-L.total, 0)
    ax.set_aspect("equal")
    ax.axis("off")
    if title:
        ax.set_title(title, loc="left", fontsize=12, fontweight="bold")


def heat_map(res, path):
    L = Layout(res)
    fig, ax = plt.subplots(figsize=(8, 8 * L.total / (L.x1 - L.x0) + 0.6))
    draw_base(ax, res, L, "Merge candidates per cell (count of events)")
    mx = max([c["merge_events"] for c in res.cell_summary] + [1])
    for c in res.cell_summary:
        if c["merge_events"]:
            x, y = L.cell(c["cell_id"])
            ax.add_patch(plt.Circle((x, y), 0.8 + 2.2 * c["merge_events"] / mx, color=RED,
                                    alpha=0.25 + 0.5 * c["merge_events"] / mx, zorder=4))
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def animate(res, path, fps=10, every=1):
    L = Layout(res)
    fig, ax = plt.subplots(figsize=(7, 7 * L.total / (L.x1 - L.x0) + 0.6))
    draw_base(ax, res, L)
    idx = {g.id: i for i, g in enumerate(res.groups)}
    dyn = []
    clock = ax.set_title("", loc="left", fontsize=12, fontweight="bold")

    def frame(s):
        for a in dyn:
            a.remove()
        dyn.clear()
        for cid in res.cand_at[s]:
            x, y = L.cell(cid)
            dyn.append(ax.add_patch(plt.Circle((x, y), 4, fill=False, ec=RED, lw=1.5, zorder=5)))
        for p in res.frames[s]:
            (ux, uy), (vx, vy) = L.PN(p["U"]), L.PN(p["V"])
            x, y = ux + (vx - ux) * p["r"], uy + (vy - uy) * p["r"]
            g = res.groups[idx[p["id"]]]
            dyn.append(ax.add_patch(plt.Circle((x, y), 1.1 + math.sqrt(g.size) * 0.22,
                                               color=COLORS[idx[p["id"]] % len(COLORS)], zorder=6)))
            dyn.append(ax.text(x, y + 3, p["id"], fontsize=6, ha="center", fontweight="bold", zorder=7))
        clock.set_text(f"t = {s * res.dt:g} s   merge candidate cells: {len(res.cand_at[s])}")
        return dyn

    frames = range(0, res.S + 1, max(1, every))
    anim = animation.FuncAnimation(fig, frame, frames=frames, blit=False)
    anim.save(path, writer=animation.PillowWriter(fps=fps), dpi=90)
    plt.close(fig)
