// 건물을 데이터(nodes / edges / floors)에서 자동으로 만든다. 학교가 바뀌어도 데이터만 바꾸면 된다.
//  1) 평면 계획: 복도 띠, 교실(복도 옆), 계단실, 멀리 떨어진 특별실(별동 + 연결 통로)을 사각형으로 놓는다
//  2) 0.5m 격자에 칠한 뒤, 서로 다른 칸이 만나는 경계에 벽을 세운다 (바깥벽 = 벽돌 + 창, 교실↔복도 = 문 있는 칸막이)
//  3) 위층이 덮지 않는 곳에는 지붕과 난간
// 3D 화면을 위한 연출이고, 계산(엔진)은 이 모양을 쓰지 않는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { NodeInfo, SimResult } from '../types';
import { theme } from './theme';
import { TEX_M, worldUV, type Textures } from './textures';

export type V2 = { x: number; z: number };
export type Kind = 'corridor' | 'walk' | 'stairs' | 'classroom' | 'special' | 'hall';
export interface Rect { x0: number; z0: number; x1: number; z1: number; kind: Kind; id: string; floor: number; height: number; node?: NodeInfo }
export interface StairInfo { p: V2; d: V2; l: V2 }
export interface RoomInfo { rect: Rect; center: V2; inner: { a0: number; a1: number; b0: number; b1: number }; o: V2; d: V2; l: V2 }
export type Band = 'slab' | 'low' | 'high' | 'frontLow' | 'frontHigh' | 'roof' | 'furn' | 'stairs';

export interface Plan {
  floors: number[]; floorY: (f: number) => number; height: (f: number) => number;
  rects: Rect[]; stairs: Map<string, StairInfo>; rooms: Map<string, RoomInfo>;
  min: V2; max: V2; closed: Set<string>;
}

const add = (a: V2, b: V2, k = 1): V2 => ({ x: a.x + b.x * k, z: a.z + b.z * k });
const dot = (a: V2, b: V2) => a.x * b.x + a.z * b.z;
const snap = (dx: number, dz: number): V2 => (Math.abs(dx) >= Math.abs(dz) ? { x: Math.sign(dx) || 1, z: 0 } : { x: 0, z: Math.sign(dz) || 1 });

export function makePlan(r: SimResult): Plan {
  const nodes = r.building.nodes, byId = new Map(nodes.map(n => [n.id, n]));
  const P = (n: NodeInfo): V2 => ({ x: n.x, z: -n.y });
  const ys = new Map<number, number>();
  for (const f of r.building.floors) { const id = Number(f.floor_id), h = Number(f.height_m); if (Number.isFinite(id) && Number.isFinite(h)) ys.set(id, h); }
  const floors = [...new Set(nodes.map(n => n.floor))].sort((a, b) => a - b);
  const floorY = (f: number) => (ys.has(f) ? ys.get(f)! : (f - 1) * theme.floorHeight);
  const height = (f: number) => { const i = floors.indexOf(f); return i >= 0 && i < floors.length - 1 ? floorY(floors[i + 1]) - floorY(f) : theme.floorHeight; };
  const cw = theme.corridorWidth;
  const rects: Rect[] = [];
  const rect = (o: V2, d: V2, l: V2, a0: number, a1: number, b0: number, b1: number, kind: Kind, id: string, floor: number, h: number, node?: NodeInfo): Rect => {
    const cs = [add(add(o, d, a0), l, b0), add(add(o, d, a1), l, b1)];
    const R = { x0: Math.min(cs[0].x, cs[1].x), x1: Math.max(cs[0].x, cs[1].x), z0: Math.min(cs[0].z, cs[1].z), z1: Math.max(cs[0].z, cs[1].z), kind, id, floor, height: h, node };
    rects.push(R); return R;
  };

  // 복도 띠
  for (const e of r.building.edges) {
    const A = byId.get(e.a)!, B = byId.get(e.b)!;
    if (A.type !== 'corridor' || B.type !== 'corridor' || A.floor !== B.floor) continue;
    const a = P(A), b = P(B);
    rects.push({ x0: Math.min(a.x, b.x) - cw / 2, x1: Math.max(a.x, b.x) + cw / 2, z0: Math.min(a.z, b.z) - cw / 2, z1: Math.max(a.z, b.z) + cw / 2,
      kind: 'corridor', id: e.id, floor: A.floor, height: height(A.floor) });
  }
  const corrs = nodes.filter(n => n.type === 'corridor');
  const nearest = (n: NodeInfo) => {
    const same = corrs.filter(c => c.floor === n.floor), pool = same.length ? same : corrs;
    let best = pool[0], bd = Infinity;
    for (const c of pool) { const d = (c.x - n.x) ** 2 + (c.y - n.y) ** 2; if (d < bd) { bd = d; best = c; } }
    return best;
  };

  // 계단실
  const live = new Set(r.building.edges.flatMap(e => [e.a, e.b]));
  const stairs = new Map<string, StairInfo>(), closed = new Set<string>();
  for (const n of nodes.filter(n => n.type === 'stairs')) {
    const c = nearest(n), p = P(n), dv = c ? { x: p.x - c.x, z: p.z + c.y } : { x: -1, z: 0 };
    const d = snap(dv.x, dv.z), l = { x: -d.z, z: d.x };
    stairs.set(n.id, { p, d, l });
    if (!live.has(n.id)) closed.add(n.id);
    rect(p, d, l, -2.5, 4.2, -3, 3, 'stairs', n.id, n.floor, height(n.floor), n);
  }

  // 교실·특별실: 복도에 붙이거나, 멀면 별동 건물 + 연결 통로
  type Pending = { n: NodeInfo; c: NodeInfo; d: V2; l: V2; o: V2; dist: number; key: string; along: number };
  const pend: Pending[] = [];
  const rooms = new Map<string, RoomInfo>();
  for (const n of nodes) {
    if (n.type === 'corridor' || n.type === 'stairs') continue;
    const c = nearest(n); if (!c) continue;
    const p = P(n), cp = P(c), dv = { x: p.x - cp.x, z: p.z - cp.z };
    const d = snap(dv.x, dv.z), l = { x: -d.z, z: d.x }, dist = dot(dv, d), o = add(cp, l, dot(dv, l));
    if (dist > theme.attachMax) {
      const H = theme.hall;
      rect(o, d, l, cw / 2, dist - H.depth / 2, -1.6, 1.6, 'walk', n.id + ':walk', n.floor, 3.2);
      const R = rect(o, d, l, dist - H.depth / 2, dist + H.depth / 2, -H.width / 2, H.width / 2, 'hall', n.id, n.floor, H.height, n);
      rooms.set(n.id, { rect: R, center: add(o, d, dist), inner: { a0: dist - H.depth / 2 + 1, a1: dist + H.depth / 2 - 1, b0: -H.width / 2 + 1, b1: H.width / 2 - 1 }, o, d, l });
      continue;
    }
    pend.push({ n, c, d, l, o, dist, key: `${n.floor}|${d.x},${d.z}|${Math.round(dot(cp, d))}`, along: dot(p, l) });
  }
  // 같은 줄(같은 층·같은 쪽)에 있는 방끼리 폭을 나눠 가진다 → 붙어 있으면 이어진 외벽이 된다
  const lines = new Map<string, Pending[]>();
  for (const q of pend) (lines.get(q.key) || lines.set(q.key, []).get(q.key)!).push(q);
  for (const list of lines.values()) {
    list.sort((a, b) => a.along - b.along);
    list.forEach((q, i) => {
      const spec = q.n.type === 'classroom' ? theme.classroom : theme.special;
      const gp = i > 0 ? q.along - list[i - 1].along : Infinity, gn = i < list.length - 1 ? list[i + 1].along - q.along : Infinity;
      // 데이터에 방 크기가 있으면 그대로, 없으면 이웃 방과의 간격으로 어림
      const W = q.n.w ?? Math.min(spec.width, gp, gn), D = q.n.d ?? Math.max(spec.depth, q.dist + 2);
      const R = rect(q.o, q.d, q.l, cw / 2, cw / 2 + D, -W / 2, W / 2, q.n.type === 'classroom' ? 'classroom' : 'special', q.n.id, q.n.floor, height(q.n.floor), q.n);
      rooms.set(q.n.id, { rect: R, center: add(q.o, q.d, cw / 2 + D / 2), inner: { a0: cw / 2 + 0.8, a1: cw / 2 + D - 0.8, b0: -W / 2 + 0.8, b1: W / 2 - 0.8 }, o: q.o, d: q.d, l: q.l });
    });
  }
  const min = { x: Math.min(...rects.map(r => r.x0)), z: Math.min(...rects.map(r => r.z0)) };
  const max = { x: Math.max(...rects.map(r => r.x1)), z: Math.max(...rects.map(r => r.z1)) };
  return { floors, floorY, height, rects, stairs, rooms, min, max, closed };
}

// ── 격자 ───────────────────────────────────────────────
const RES = 0.5;
const ORDER: Kind[] = ['corridor', 'walk', 'stairs', 'classroom', 'special', 'hall'];
interface Grid { x0: number; z0: number; nx: number; nz: number; cell: Int32Array; rects: Rect[] }
function raster(plan: Plan, f: number): Grid {
  const x0 = plan.min.x - 2, z0 = plan.min.z - 2;
  const nx = Math.ceil((plan.max.x - x0 + 2) / RES), nz = Math.ceil((plan.max.z - z0 + 2) / RES);
  const cell = new Int32Array(nx * nz), rects = plan.rects.filter(r => r.floor === f);
  for (const k of ORDER) rects.forEach((R, i) => {
    if (R.kind !== k) return;
    const i0 = Math.round((R.x0 - x0) / RES), i1 = Math.round((R.x1 - x0) / RES), j0 = Math.round((R.z0 - z0) / RES), j1 = Math.round((R.z1 - z0) / RES);
    for (let a = i0; a < i1; a++) for (let b = j0; b < j1; b++) cell[b * nx + a] = i + 1;
  });
  return { x0, z0, nx, nz, cell, rects };
}
const at = (g: Grid, i: number, j: number) => (i < 0 || j < 0 || i >= g.nx || j >= g.nz ? null : g.rects[g.cell[j * g.nx + i] - 1] || null);
const open = (k: Kind) => k === 'corridor' || k === 'walk' || k === 'stairs';

// ── 메시 만들기 ───────────────────────────────────────────
export function makeMaterials(tx: Textures) {
  const C = theme.colors;
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const tint = (t: THREE.Texture, rep = 1) => { const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; return c; };
  return {
    brick: std({ map: tx.brick, roughness: 0.92 }),
    white: std({ color: C.white, roughness: 0.6 }),
    glass: new THREE.MeshPhysicalMaterial({ color: C.glass, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.34, envMapIntensity: 1.6, depthWrite: false }),
    frame: std({ color: C.frame, roughness: 0.4, metalness: 0.3 }),
    plaster: std({ map: tx.plaster, roughness: 0.95 }),
    wainscot: std({ color: C.wainscot, roughness: 0.75 }),
    terrazzo: std({ map: tx.terrazzo, roughness: 0.35 }),
    wood: std({ map: tx.wood, roughness: 0.6 }),
    gym: std({ map: tint(tx.wood), color: 0xffe6c2, roughness: 0.45 }),
    concrete: std({ map: tx.concrete, roughness: 0.9 }),
    roof: std({ map: tx.concrete, color: 0xb9bab5, roughness: 0.95 }),
    board: std({ color: C.board, roughness: 0.85 }),
    desk: std({ color: C.desk, roughness: 0.6 }),
    metal: std({ color: C.deskLeg, roughness: 0.5, metalness: 0.4 }),
    barrier: std({ color: 0xe8473a, roughness: 0.6 }),
  };
}
export type Mats = ReturnType<typeof makeMaterials>;
type MatKey = keyof Mats;
const UVM: Partial<Record<MatKey, number>> = { brick: TEX_M.brick, terrazzo: TEX_M.terrazzo, wood: TEX_M.wood, gym: TEX_M.wood, concrete: TEX_M.concrete, roof: TEX_M.concrete * 2, plaster: TEX_M.plaster };

export interface Building { group: THREE.Group; plan: Plan; labels: { floor: number; pos: THREE.Vector3; node: NodeInfo }[] }

export function buildBuilding(r: SimResult, mats: Mats): Building {
  const plan = makePlan(r);
  const buckets = new Map<string, THREE.BufferGeometry[]>();
  const put = (floor: number, band: Band, mat: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return;
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (UVM[mat]) worldUV(g, UVM[mat]!);
    const k = `${floor}|${band}|${mat}`;
    (buckets.get(k) || buckets.set(k, []).get(k)!).push(g);
  };
  // 축 방향 벽 한 토막: axis 'x' → z=at 선 위 x∈[s,e], axis 'z' → x=at 선 위 z∈[s,e]
  const seg = (floor: number, band: Band, mat: MatKey, axis: 'x' | 'z', atv: number, s: number, e: number, y0: number, y1: number, t: number) =>
    axis === 'x' ? put(floor, band, mat, s, e, y0, y1, atv - t / 2, atv + t / 2) : put(floor, band, mat, atv - t / 2, atv + t / 2, y0, y1, s, e);
  // 창문 띠: 유리 + 흰 창틀 + 일정 간격 벽돌 기둥
  const windows = (floor: number, band: Band, axis: 'x' | 'z', atv: number, s: number, e: number, y0: number, y1: number) => {
    seg(floor, band, 'glass', axis, atv, s, e, y0, y1, 0.04);
    seg(floor, band, 'frame', axis, atv, s, e, y0 - 0.05, y0 + 0.05, 0.34);
    seg(floor, band, 'frame', axis, atv, s, e, y1 - 0.05, y1 + 0.05, 0.3);
    const L = e - s, n = Math.max(1, Math.round(L / 1.6));
    for (let k = 0; k <= n; k++) {
      const c = s + (L * k) / n, pier = k % 3 === 0 && k > 0 && k < n;
      if (pier) seg(floor, band, 'brick', axis, atv, c - 0.3, c + 0.3, y0, y1, 0.34);
      else seg(floor, band, 'frame', axis, atv, c - 0.04, c + 0.04, y0, y1, 0.12);
    }
  };

  const grids = new Map(plan.floors.map(f => [f, raster(plan, f)]));
  for (const f of plan.floors) {
    const g = grids.get(f)!, y0 = plan.floorY(f), up = grids.get(plan.floors[plan.floors.indexOf(f) + 1]);
    const covered = (x: number, z: number) => !!up && !!at(up, Math.floor((x - up.x0) / RES), Math.floor((z - up.z0) / RES));

    // 바닥판
    for (const R of g.rects) {
      const m: MatKey = R.kind === 'corridor' || R.kind === 'walk' ? 'terrazzo' : R.kind === 'stairs' ? 'concrete' : R.kind === 'hall' ? 'gym' : 'wood';
      const lift = R.kind === 'corridor' ? 0 : R.kind === 'stairs' ? 0.004 : 0.008;
      const st = R.kind === 'stairs' ? plan.stairs.get(R.id) : undefined;
      if (st && f !== plan.floors[0]) {   // 아래층에서 올라오는 계단 자리는 뚫어 둔다 (입구 쪽만 바닥)
        const P1 = add(add(st.p, st.d, -2.5), st.l, -3), P2 = add(add(st.p, st.d, -1.2), st.l, 3);
        put(f, 'slab', m, Math.min(P1.x, P2.x), Math.max(P1.x, P2.x), y0 - 0.3, y0 + lift, Math.min(P1.z, P2.z), Math.max(P1.z, P2.z));
        continue;
      }
      put(f, 'slab', m, R.x0, R.x1, y0 - 0.3, y0 + lift, R.z0, R.z1);
    }

    // 경계마다 벽: dir 0 = x 가 일정한 선(벽은 z 방향으로 뻗음), dir 1 = z 가 일정한 선
    for (const dir of [0, 1] as const) {
      const outer = dir === 0 ? g.nx + 1 : g.nz + 1, inner = dir === 0 ? g.nz : g.nx;
      for (let u = 0; u < outer; u++) {
        let run: { key: string; s: number; A: Rect | null; B: Rect | null } | null = null;
        const flush = (endv: number) => {
          if (!run) return;
          wall(f, y0, dir, u, run.s, endv, run.A, run.B, covered);
          run = null;
        };
        for (let v = 0; v <= inner; v++) {
          let A: Rect | null = null, B: Rect | null = null;
          if (v < inner) { A = dir === 0 ? at(g, u - 1, v) : at(g, v, u - 1); B = dir === 0 ? at(g, u, v) : at(g, v, u); }
          const key = !A && !B || A === B || (A && B && open(A.kind) && open(B.kind)) ? '' : `${A?.id}|${A?.kind}|${B?.id}|${B?.kind}`;
          if (run && run.key !== key) flush(v);
          if (!run && key) run = { key, s: v, A, B };
        }
        flush(inner);
      }
    }

    // 지붕: 위층이 덮지 않는 칸
    const done = new Uint8Array(g.nx * g.nz);
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const R = at(g, i, j); if (!R || done[j * g.nx + i]) continue;
      const x = g.x0 + (i + 0.5) * RES, z = g.z0 + (j + 0.5) * RES;
      if (covered(x, z) && R.height <= plan.height(f) + 1e-6) continue;
      let i1 = i; while (i1 + 1 < g.nx && at(g, i1 + 1, j)?.height === R.height && !done[j * g.nx + i1 + 1] && !(covered(g.x0 + (i1 + 1.5) * RES, z) && R.height <= plan.height(f))) i1++;
      let j1 = j;
      outer: while (j1 + 1 < g.nz) {
        for (let a = i; a <= i1; a++) { const q = at(g, a, j1 + 1); if (!q || q.height !== R.height || done[(j1 + 1) * g.nx + a] || (covered(g.x0 + (a + 0.5) * RES, g.z0 + (j1 + 1.5) * RES) && R.height <= plan.height(f))) break outer; }
        j1++;
      }
      for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) done[b * g.nx + a] = 1;
      const top = y0 + R.height;
      put(f, 'roof', 'roof', g.x0 + i * RES, g.x0 + (i1 + 1) * RES, top - 0.3, top, g.z0 + j * RES, g.z0 + (j1 + 1) * RES);
    }
  }

  function wall(f: number, y0: number, dir: 0 | 1, u: number, v0: number, v1: number, A: Rect | null, B: Rect | null, covered: (x: number, z: number) => boolean) {
    const g = grids.get(f)!;
    const axis: 'x' | 'z' = dir === 0 ? 'z' : 'x';
    const atv = dir === 0 ? g.x0 + u * RES : g.z0 + u * RES;
    const s = (dir === 0 ? g.z0 : g.x0) + v0 * RES, e = (dir === 0 ? g.z0 : g.x0) + v1 * RES;
    if (!A || !B) {
      const R = (A || B)!, h = R.height, outward = A ? 1 : -1; // B 쪽이 비었으면 + 방향이 바깥
      const front = axis === 'x' && outward > 0;               // 카메라 쪽(+z)을 보는 바깥벽 = 단면 보기에서 걷어낼 면
      const lo: Band = front ? 'frontLow' : 'low', hi: Band = front ? 'frontHigh' : 'high';
      const mid = (s + e) / 2, px = axis === 'x' ? mid : atv, pz = axis === 'x' ? atv : mid;
      const off = 0.15 * outward;
      if (R.kind === 'walk') { seg(f, lo, 'white', axis, atv, s, e, y0, y0 + 1.0, 0.18); if (!covered(px, pz)) seg(f, 'roof', 'white', axis, atv + off * 0, s, e, y0 + h - 0.35, y0 + h, 0.25); return; }
      const tall = h > 5.5, sill = tall ? 3 : 0.95, head = tall ? h - 1.4 : 2.75;
      seg(f, lo, 'brick', axis, atv + off * 0, s, e, y0, y0 + sill, 0.3);
      windows(f, hi, axis, atv, s, e, y0 + sill, y0 + head);
      seg(f, hi, 'white', axis, atv, s, e, y0 + head, y0 + h, 0.32);
      if (!covered(px - (axis === 'z' ? outward * 0.4 : 0), pz - (axis === 'x' ? outward * 0.4 : 0)) || h > plan.height(f) + 1e-6)
        seg(f, 'roof', 'white', axis, atv, s, e, y0 + h, y0 + h + 0.9, 0.3);   // 옥상 난간
      return;
    }
    const room = open(A.kind) ? B : open(B.kind) ? A : null, h = Math.max(A.height, B.height);
    if (room && A.kind !== 'stairs' && B.kind !== 'stairs' && room.node) {
      // 교실 ↔ 복도: 문 하나
      const n = room.node, door = axis === 'x' ? n.x : -n.y;
      const gaps = door > s + 0.9 && door < e - 0.9 ? [[s, door - 0.8], [door + 0.8, e]] : [[s, e]];
      for (const [a, b] of gaps) { seg(f, 'low', 'wainscot', axis, atv, a, b, y0, y0 + 1, 0.16); seg(f, 'high', 'plaster', axis, atv, a, b, y0 + 1, y0 + h, 0.16); }
      if (gaps.length > 1) seg(f, 'high', 'plaster', axis, atv, door - 0.8, door + 0.8, y0 + 2.2, y0 + h, 0.16);
      if (gaps.length > 1) seg(f, 'high', 'glass', axis, atv, gaps[0][0] + 0.6, gaps[0][1] - 0.6, y0 + 1.6, y0 + 2.2, 0.18); // 복도 쪽 작은 창
      return;
    }
    seg(f, 'low', 'plaster', axis, atv, s, e, y0, y0 + 1, 0.16);
    seg(f, 'high', 'plaster', axis, atv, s, e, y0 + 1, y0 + h, 0.16);
  }

  // 계단: 반 층씩 꺾이는 두 줄 계단 + 층참
  const flight = (f: number, st: StairInfo, y0: number, H: number) => {
    const N = 12, a0 = -1.2, a1 = 2.8, rise = H / 2 / N, run = (a1 - a0) / N;
    const box = (a: number, b: number, b0: number, b1: number, ya: number, yb: number, mat: MatKey) => {
      const P1 = add(add(st.p, st.d, a), st.l, b0), P2 = add(add(st.p, st.d, b), st.l, b1);
      put(f, 'stairs', mat, Math.min(P1.x, P2.x), Math.max(P1.x, P2.x), ya, yb, Math.min(P1.z, P2.z), Math.max(P1.z, P2.z));
    };
    for (let k = 0; k < N; k++) {
      box(a0 + k * run, a0 + (k + 1) * run, 0.1, 1.5, y0 + k * rise, y0 + (k + 1) * rise, 'concrete');               // 올라가는 줄
      box(a1 - (k + 1) * run, a1 - k * run, -1.5, -0.1, y0 + H / 2 + k * rise - 0.25, y0 + H / 2 + (k + 1) * rise, 'concrete'); // 돌아 올라가는 줄
    }
    box(a1, 4.2, -1.6, 1.6, y0 + H / 2 - 0.25, y0 + H / 2, 'concrete');   // 층참
    box(a0, a1, -0.08, 0.08, y0 + 0.9, y0 + H / 2 + 1.0, 'frame');        // 가운데 난간
  };
  for (const side of r.building.stairs) {
    const ns = side.node_ids.map(id => r.building.nodes.find(n => n.id === id)!).filter(Boolean).sort((a, b) => a.floor - b.floor);
    for (let i = 0; i < ns.length - 1; i++) {
      const st = plan.stairs.get(ns[i].id); if (!st) continue;
      flight(ns[i].floor, st, plan.floorY(ns[i].floor), plan.floorY(ns[i + 1].floor) - plan.floorY(ns[i].floor));
    }
    // 막힌 계단: 입구에 빨간 차단봉
    for (const n of ns) if (plan.closed.has(n.id)) {
      const st = plan.stairs.get(n.id)!, y = plan.floorY(n.floor), a = -2.3;
      const P1 = add(add(st.p, st.d, a), st.l, -1.6), P2 = add(add(st.p, st.d, a + 0.12), st.l, 1.6);
      put(n.floor, 'furn', 'barrier', Math.min(P1.x, P2.x), Math.max(P1.x, P2.x), y + 0.85, y + 1.0, Math.min(P1.z, P2.z), Math.max(P1.z, P2.z));
    }
  }

  // 교실 가구: 칠판 + 책상 줄. 특별실은 큰 탁자
  for (const [, R] of plan.rooms) {
    const f = R.rect.floor, y = plan.floorY(f), { a0, a1, b0, b1 } = R.inner;
    const box = (a: number, b: number, w: number, dpt: number, ya: number, yb: number, mat: MatKey) => {
      const c = add(add(R.o, R.d, a), R.l, b), hx = Math.abs(R.d.x) * dpt / 2 + Math.abs(R.l.x) * w / 2, hz = Math.abs(R.d.z) * dpt / 2 + Math.abs(R.l.z) * w / 2;
      put(f, 'furn', mat, c.x - hx, c.x + hx, y + ya, y + yb, c.z - hz, c.z + hz);
    };
    if (R.rect.kind === 'hall') continue;
    const am = (a0 + a1) / 2;
    if (R.rect.kind === 'classroom') {
      box(am, b0 - 0.6, 0.06, Math.min(4.2, a1 - a0 - 0.5), 0.9, 2.1, 'board');
      for (let b = b0 + 1.6; b <= b1 - 0.3; b += 1.25) for (let a = a0 + 0.3; a <= a1 - 0.3; a += 1.15) {
        box(a, b, 0.45, 0.62, 0.68, 0.72, 'desk'); box(a, b, 0.36, 0.5, 0.05, 0.68, 'metal');
        box(a, b + 0.5, 0.36, 0.38, 0.42, 0.46, 'desk');
      }
    } else {
      for (let b = b0 + 1.4; b <= b1 - 1; b += 2.6) for (let a = a0 + 0.8; a <= a1 - 0.6; a += 2.4) {
        box(a, b, 1.0, 1.8, 0.78, 0.84, 'desk'); box(a, b, 0.8, 1.6, 0.05, 0.78, 'metal');
      }
    }
  }

  const group = new THREE.Group();
  for (const [k, list] of buckets) {
    const [f, band, mat] = k.split('|');
    const m = new THREE.Mesh(mergeGeometries(list), mats[mat as MatKey]);
    list.forEach(g => g.dispose());
    m.userData = { floor: Number(f), band };
    m.castShadow = mat !== 'glass' && band !== 'slab'; m.receiveShadow = true;
    if (mat === 'glass') m.renderOrder = 5;
    group.add(m);
  }
  const labels = [...plan.rooms].map(([, R]) => ({ floor: R.rect.floor, pos: new THREE.Vector3(R.center.x, plan.floorY(R.rect.floor) + Math.min(R.rect.height, 4) + 0.2, R.center.z), node: R.rect.node! }));
  return { group, plan, labels };
}

export type ViewMode = 'outside' | 'cut' | number;
/** 보기 모드: 외관 = 전부, 단면 = 앞쪽 바깥벽·지붕을 걷어냄, n층 = 그 층까지만 + 그 층은 허리 높이로 자른 평면 */
export function applyView(b: Building, mode: ViewMode) {
  for (const m of b.group.children) {
    const { floor, band } = m.userData as { floor: number; band: Band };
    let vis = true;
    if (mode === 'cut') vis = band !== 'frontHigh' && band !== 'roof';
    else if (typeof mode === 'number') vis = floor < mode || (floor === mode && band !== 'high' && band !== 'frontHigh' && band !== 'roof');
    m.visible = vis;
  }
}
