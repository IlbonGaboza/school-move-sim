// 엔진 좌표(x, y, 층)를 3D 좌표로 바꾸는 곳은 여기 하나뿐이다. 2D 지도와 같은 결과를 다른 모양으로 보여줄 뿐 계산은 하지 않는다.
import type { NodeInfo, SimResult } from '../types';

export interface World {
  node: Map<string, NodeInfo>;
  floorY: (f: number) => number;
  toWorld: (x: number, y: number, f: number) => [number, number, number];
  nodeW: (id: string) => [number, number, number];
  center: [number, number, number];
  size: number;
}

/** 층 높이: floors.csv 의 height_m 이 있으면 그 값, 없으면 (층-1)×4m. 보기 좋게 2.4배 벌린다 (개미굴 단면처럼). */
export function makeWorld(r: SimResult): World {
  const node = new Map(r.building.nodes.map(n => [n.id, n]));
  const heights = new Map<number, number>();
  for (const f of r.building.floors) {
    const id = Number(f.floor_id), h = Number(f.height_m);
    if (Number.isFinite(id) && Number.isFinite(h)) heights.set(id, h);
  }
  const SPREAD = 2.4;
  const floorY = (f: number) => (heights.has(f) ? heights.get(f)! : (f - 1) * 4) * SPREAD;
  const toWorld = (x: number, y: number, f: number): [number, number, number] => [x, floorY(f), -y];
  const nodeW = (id: string) => { const n = node.get(id)!; return toWorld(n.x, n.y, n.floor); };
  const xs = r.building.nodes.map(n => n.x), ys = r.building.nodes.map(n => n.y), fs = r.building.nodes.map(n => n.floor);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const cyW = (floorY(Math.min(...fs)) + floorY(Math.max(...fs))) / 2;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), floorY(Math.max(...fs)) - floorY(Math.min(...fs)));
  return { node, floorY, toWorld, nodeW, center: [cx, cyW, -cy], size };
}

/** 시각 t 의 그룹 위치(3D)와 진행 방향. 계단 구간은 층 높이도 함께 보간한다. */
export function groupsAt(r: SimResult, w: World, t: number): Map<number, { p: [number, number, number]; dir: [number, number] }> {
  const dt = r.time.dt, s = Math.min(r.frames.length - 1, Math.max(0, Math.floor(t / dt + 1e-9)));
  const frac = Math.min(1, Math.max(0, t / dt - s));
  const one = (U: string, V: string, rr: number) => {
    const a = w.nodeW(U), b = w.nodeW(V);
    const p: [number, number, number] = [a[0] + (b[0] - a[0]) * rr, a[1] + (b[1] - a[1]) * rr, a[2] + (b[2] - a[2]) * rr];
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1;
    return { p, dir: [dx / L, dz / L] as [number, number] };
  };
  const next = new Map((r.frames[s + 1] || []).map(([gi, U, V, rr]) => [gi, one(U, V, rr)]));
  const out = new Map<number, { p: [number, number, number]; dir: [number, number] }>();
  for (const [gi, U, V, rr] of r.frames[s] || []) {
    const a = one(U, V, rr), b = next.get(gi);
    out.set(gi, b ? { p: [a.p[0] + (b.p[0] - a.p[0]) * frac, a.p[1] + (b.p[1] - a.p[1]) * frac, a.p[2] + (b.p[2] - a.p[2]) * frac], dir: a.dir } : a);
  }
  return out;
}

export function cellW(r: SimResult, w: World, cid: string): [number, number, number] {
  const c = r.building.cells[cid]; if (!c) return w.center;
  const e = r.building.edges.find(x => x.id === c[0])!;
  const a = w.nodeW(e.a), b = w.nodeW(e.b), k = (c[1] + 0.5) / e.n;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
