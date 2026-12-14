// 지도 좌표 계산과 장소 이름. 계산 결과(엔진)를 화면 좌표로 바꾸기만 한다.
import type { T } from '../i18n';
import type { Lang } from '../i18n';
import type { Frame, NodeInfo, SimResult } from '../types';

export interface Layout {
  W: number; H: number;
  floors: number[];
  bands: Map<number, { top: number; hi: number; h: number }>;
  x0: number;
  node: Map<string, NodeInfo>;
  P: (x: number, y: number, f: number) => [number, number];
  PN: (id: string) => [number, number];
}

export function makeLayout(r: SimResult): Layout {
  const nodes = r.building.nodes, node = new Map(nodes.map(n => [n.id, n]));
  const floors = [...new Set(nodes.map(n => n.floor))].sort((a, b) => b - a);
  const xs = nodes.map(n => n.x), x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10;
  const bands = new Map<number, { top: number; hi: number; h: number }>();
  let top = 0;
  for (const f of floors) {
    const ys = nodes.filter(n => n.floor === f).map(n => n.y), hi = Math.max(...ys) + 9, lo = Math.min(...ys) - 7;
    bands.set(f, { top, hi, h: hi - lo }); top += hi - lo + 3;
  }
  const P = (x: number, y: number, f: number): [number, number] => { const b = bands.get(f)!; return [x - x0, b.top + (b.hi - y)]; };
  const PN = (id: string) => { const n = node.get(id)!; return P(n.x, n.y, n.floor); };
  return { W: x1 - x0, H: top - 3, floors, bands, x0, node, P, PN };
}

export function cellXY(r: SimResult, L: Layout, cid: string): [number, number] {
  const c = r.building.cells[cid]; if (!c) return [0, 0];
  const e = r.building.edges.find(x => x.id === c[0])!;
  const [ax, ay] = L.PN(e.a), [bx, by] = L.PN(e.b), t = (c[1] + 0.5) / e.n;
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

/** 시각 t 의 그룹 위치(지도 좌표). 이웃한 두 시각 사이를 부드럽게 잇는다. */
export function positionsAt(r: SimResult, L: Layout, t: number): Map<number, [number, number]> {
  return interpolatePositions(r, t, L.PN, (p, q, f) =>
    [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
}

export function interpolatePositions<P>(r: SimResult, t: number, point: (id: string) => P, mix: (a: P, b: P, f: number) => P) {
  const dt = r.time.dt, s = Math.min(r.frames.length - 1, Math.max(0, Math.floor(t / dt + 1e-9)));
  const frac = Math.min(1, Math.max(0, t / dt - s));
  const at = (fr: Frame | undefined) => {
    const m = new Map<number, P>();
    for (const [gi, U, V, rr] of fr || []) {
      m.set(gi, mix(point(U), point(V), rr));
    }
    return m;
  };
  const a = at(r.frames[s]), b = at(r.frames[s + 1]);
  const out = new Map<number, P>();
  for (const [gi, p] of a) {
    const q = b.get(gi);
    out.set(gi, q !== undefined ? mix(p, q, frac) : p);
  }
  return out;
}

const stripF = (s: string) => String(s).replace(/^\s*\d+\s*(F|층|階)\s*/i, '');
export const nodeLabel = (n: NodeInfo, lang: Lang) => (lang === 'ja' ? n.label_ja : n.label);

/** 셀이 있는 곳을 사람이 읽는 장소 이름으로. 예) "동쪽 계단 2↔3층", "2층 복도 · 2-4 교실 근처" */
export function placeName(r: SimResult, L: Layout, cid: string, t: T, lang: Lang): string {
  const c = r.building.cells[cid]; if (!c) return cid;
  const e = r.building.edges.find(x => x.id === c[0])!;
  const A = L.node.get(e.a)!, B = L.node.get(e.b)!;
  if (A.floor !== B.floor) return `${stripF(nodeLabel(A, lang))} ${t.between(Math.min(A.floor, B.floor), Math.max(A.floor, B.floor))}`;
  const st = [A, B].find(n => n.type === 'stairs');
  if (st) return `${t.floor(st.floor)} ${t.entrance(stripF(nodeLabel(st, lang)))}`;
  const rm = [A, B].find(n => n.type !== 'corridor');
  if (rm) return t.front(nodeLabel(rm, lang));
  let best: NodeInfo | null = null, bd = Infinity;
  for (const n of r.building.nodes) if (n.floor === c[2] && n.type !== 'corridor') {
    const d = Math.hypot(n.x - c[3], n.y - c[4]); if (d < bd) { bd = d; best = n; }
  }
  return `${t.floor(c[2])} ${t.corridor}${best ? t.sep + t.near(stripF(nodeLabel(best, lang))) : ''}`;
}

export const fmtTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const COLORS = ['#0a5cff', '#00a05a', '#f0a800', '#7b4fd6', '#f07c00', '#00a3a3', '#d6336c', '#8a6a2f', '#5b7083', '#6aa316'];

/** 나눠 나간 작은 그룹(G01-1, G01-3)은 원래 반(G01)과 같은 색을 쓴다. */
export function groupColors(ids: string[]): string[] {
  const parent = (id: string) => id.replace(/-\d+$/, '');
  const order: string[] = [];
  for (const id of ids) if (!order.includes(parent(id))) order.push(parent(id));
  return ids.map(id => COLORS[order.indexOf(parent(id)) % COLORS.length]);
}
