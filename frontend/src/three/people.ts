// 학생: 교복 입은 사람 모양 (머리·머리카락·셔츠·바지·팔·다리·신발·가방). 부위마다 InstancedMesh 하나씩.
// 한 반은 복도 폭 안에서 흩어져 줄줄이 걷는다: 학생마다 앞사람과의 간격·좌우 위치가 달라서 덩어리로 뭉치지 않는다
// (뒤쪽 학생은 같은 경로를 조금 늦게 따라온다. 반 위치는 엔진 결과 그대로).
// 출발 전에는 자기 교실 안에, 도착 후에는 도착한 교실 안에 서 있다. 가방 색 = 반 색.
import * as THREE from 'three';
import type { SimResult } from '../types';
import type { Plan, StairInfo } from './building';
import type { StudentPose, loadWalkers } from './walkers';
import { theme } from './theme';

type P3 = [number, number, number];
const C = theme.colors;

function parts() {
  const cap = (r: number, len: number, y: number) => new THREE.CapsuleGeometry(r, len, 4, 10).translate(0, y, 0);
  const torso = new THREE.CapsuleGeometry(0.16, 0.36, 4, 12).scale(1.2, 1, 0.72).translate(0, 1.16, 0);
  const hips = new THREE.SphereGeometry(0.17, 12, 8).scale(1.1, 0.7, 0.75).translate(0, 0.9, 0);
  return {
    torso, hips,
    head: new THREE.SphereGeometry(0.112, 16, 12).scale(0.92, 1.1, 1).translate(0, 1.58, 0.01),
    neck: new THREE.CylinderGeometry(0.045, 0.05, 0.12, 8).translate(0, 1.44, 0),
    hair: new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58).scale(0.94, 1.05, 1.05).translate(0, 1.6, -0.012),
    leg: cap(0.068, 0.7, -0.42),            // 엉덩이 관절(0)에서 아래로
    shoe: new THREE.BoxGeometry(0.1, 0.07, 0.24).translate(0, -0.84, 0.04),
    arm: cap(0.05, 0.46, -0.28),            // 어깨 관절(0)에서 아래로
    hand: new THREE.SphereGeometry(0.048, 8, 6).translate(0, -0.6, 0),
    bag: new THREE.BoxGeometry(0.28, 0.34, 0.13).translate(0, 1.18, -0.17),
  };
}

export class Crowd {
  group = new THREE.Group();
  private meshes: Record<string, THREE.InstancedMesh> = {};
  private total: number;
  private start: number[] = [];
  private slots: { origin: number[]; dest: number[] } = { origin: [], dest: [] };
  private phase: Float32Array; private follow: Float32Array; private side: Float32Array;
  private byGroup: ([string, string, number] | undefined)[][];
  private M = new THREE.Matrix4(); private B = new THREE.Matrix4(); private L = new THREE.Matrix4(); private Z = new THREE.Matrix4().makeScale(0, 0, 0);
  private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private e = new THREE.Euler();

  private walkers?: Awaited<ReturnType<typeof loadWalkers>>;
  private requested = false;
  private disposed = false;
  private ceiling = Infinity;
  // 상세 모델 수. 휴대폰·태블릿과 2코어 이하는 끄고, 켜진 뒤에도 프레임이 느리면(아래 slow) 스스로 끈다
  private limit = matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 2 ? 0 : 6;
  private lastFrame = 0; private slowMs = 0;
  private readonly frustum = new THREE.Frustum();
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(), .86);

  constructor(private r: SimResult, private plan: Plan, colors: THREE.Color[], private renderer: THREE.WebGLRenderer) {
    const p = parts();
    this.total = Math.max(1, r.groups.reduce((a, g) => a + g.size, 0));
    const mk = (name: string, geo: THREE.BufferGeometry, color: number, shadow = true, rough = 0.75) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough }), this.total);
      m.castShadow = shadow; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes[name] = m; this.group.add(m);
    };
    mk('torso', p.torso, C.shirt, true, 0.85); mk('hips', p.hips, C.pants);
    mk('head', p.head, 0xffffff, true, 0.7); mk('neck', p.neck, 0xffffff, false); mk('hair', p.hair, 0xffffff, false, 0.55);
    mk('legL', p.leg, C.pants); mk('legR', p.leg, C.pants); mk('shoeL', p.shoe, C.shoe, false, 0.4); mk('shoeR', p.shoe, C.shoe, false, 0.4);
    mk('armL', p.arm, C.shirt, false, 0.85); mk('armR', p.arm, C.shirt, false, 0.85);
    mk('handL', p.hand, 0xffffff, false); mk('handR', p.hand, 0xffffff, false); mk('bag', p.bag, 0xffffff, false, 0.6);

    // 사람마다 피부·머리색 조금씩, 가방은 반 색
    const rnd = (() => { let s = 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    this.phase = new Float32Array(this.total); this.follow = new Float32Array(this.total); this.side = new Float32Array(this.total);
    let k = 0;
    r.groups.forEach((g, gi) => {
      this.start[gi] = k;
      let back = 0;
      for (let j = 0; j < g.size; j++, k++) {
        this.follow[k] = back; back += 0.5 + rnd() * 0.75;           // 앞사람과 0.5~1.25m (옆사람과 나란히 걷는 경우 포함)
        this.side[k] = (rnd() * 2 - 1) * (0.55 + rnd() * 0.45);        // 복도 폭 안 좌우 자리
        const skin = new THREE.Color(C.skin[Math.floor(rnd() * C.skin.length)]), hair = new THREE.Color(C.hair[Math.floor(rnd() * C.hair.length)]);
        for (const n of ['head', 'neck', 'handL', 'handR']) this.meshes[n].setColorAt(k, skin);
        this.meshes.hair.setColorAt(k, hair);
        this.meshes.bag.setColorAt(k, colors[gi]);
        this.phase[k] = rnd() * Math.PI * 2;
      }
    });
    for (const m of Object.values(this.meshes)) if (m.instanceColor) m.instanceColor.needsUpdate = true;

    // 같은 교실에서 출발/도착하는 반이 여럿이면 자리를 이어서 쓴다
    const used = new Map<string, number>(), used2 = new Map<string, number>();
    r.groups.forEach((g, gi) => {
      this.slots.origin[gi] = used.get(g.origin) || 0; used.set(g.origin, this.slots.origin[gi] + g.size);
      this.slots.dest[gi] = used2.get(g.dest) || 0; used2.set(g.dest, this.slots.dest[gi] + g.size);
    });
    // 반별 프레임 표
    this.byGroup = r.groups.map(() => []);
    r.frames.forEach((fr, s) => { for (const [gi, U, V, rr] of fr) this.byGroup[gi][s] = [U, V, rr]; });
  }

  private nodeW(id: string): P3 { const n = this.r.building.nodes.find(x => x.id === id)!; return [n.x, this.plan.floorY(n.floor), -n.y]; }
  private nodeCache = new Map<string, P3>();
  private nw(id: string) { let v = this.nodeCache.get(id); if (!v) { v = this.nodeW(id); this.nodeCache.set(id, v); } return v; }

  /** 간선 위 한 점. 층이 다른 간선(계단)은 계단실의 꺾인 계단을 따라 오른다. */
  private onEdge(U: string, V: string, rr: number): { p: P3; dir: [number, number]; stair: boolean } {
    const a = this.nw(U), b = this.nw(V);
    if (Math.abs(a[1] - b[1]) > 0.5) {
      const lowId = a[1] < b[1] ? U : V, st = this.plan.stairs.get(lowId) || this.plan.stairs.get(lowId === U ? V : U);
      const t = a[1] < b[1] ? rr : 1 - rr, lo = a[1] < b[1] ? a : b, H = Math.abs(b[1] - a[1]);
      if (st) { const r = stairPath(st, lo, H, t); return { p: r.p, dir: a[1] < b[1] ? r.dir : [-r.dir[0], -r.dir[1]], stair: true }; }
    }
    const p: P3 = [a[0] + (b[0] - a[0]) * rr, a[1] + (b[1] - a[1]) * rr, a[2] + (b[2] - a[2]) * rr];
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1;
    return { p, dir: [dx / L, dz / L], stair: false };
  }

  /** 반 gi 의 시각 tt 위치. 출발 전/도착 후는 null */
  pos(gi: number, tt: number) {
    const dt = this.r.time.dt, fr = this.byGroup[gi];
    const s = Math.floor(tt / dt + 1e-9), f = tt / dt - s;
    const A = fr[s]; if (!A) return null;
    const a = this.onEdge(...A), Bf = fr[s + 1];
    if (!Bf) return a;
    const b = this.onEdge(...Bf);
    if (Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) > 6) return a; // 계단 꼭짓점 건너뛰기 방지
    return { p: [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f, a.p[2] + (b.p[2] - a.p[2]) * f] as P3, dir: a.dir, stair: a.stair };
  }

  /** 교실 안 자리 (책상 줄처럼 격자). 넘치면 겹쳐 선다 */
  private seats = new Map<string, { p: P3; yaw: number }>();
  private seat(nodeId: string, slot: number): { p: P3; yaw: number } {
    const key = nodeId + '|' + slot; let v = this.seats.get(key);
    if (!v) { v = this.seat0(nodeId, slot); this.seats.set(key, v); }
    return v;
  }
  private seat0(nodeId: string, slot: number): { p: P3; yaw: number } {
    const R = this.plan.rooms.get(nodeId), y = this.plan.floorY(this.r.building.nodes.find(n => n.id === nodeId)!.floor);
    if (!R) { const p = this.nw(nodeId); const a = slot * 2.4, rad = 0.45 * Math.sqrt(slot + 0.5); return { p: [p[0] + Math.cos(a) * rad, p[1], p[2] + Math.sin(a) * rad], yaw: 0 }; }
    const { a0, a1, b0, b1 } = R.inner, cols = Math.max(1, Math.floor((a1 - a0) / 1.15) + 1), rows = Math.max(1, Math.floor((b1 - b0 - 1.6) / 1.25) + 1);
    const k = slot % (cols * rows), layer = Math.floor(slot / (cols * rows));
    const a = a0 + 0.3 + (k % cols) * 1.15 + layer * 0.35, b = b0 + 1.6 + 0.55 + Math.floor(k / cols) * 1.25 + layer * 0.3;
    const x = R.o.x + R.d.x * a + R.l.x * b, z = R.o.z + R.d.z * a + R.l.z * b;
    return { p: [x, y, z], yaw: Math.atan2(-R.l.x, -R.l.z) };   // 칠판 쪽을 본다
  }

  private async loadDetail() {
    this.requested = true;
    try {
      const module = await import('./walkers');
      if (this.disposed) return;
      const walkers = await module.loadWalkers(this.renderer);
      if (this.disposed) walkers.dispose();
      else this.walkers = walkers;
    } catch (error) {
      console.warn('Using instanced students', error);
    }
  }

  update(t: number, playing: boolean, selected: number, dim: boolean, camera: THREE.Camera | null, reduce: boolean) {
    const nearby: StudentPose[] = [];
    if (camera && this.limit) {
      camera.updateMatrixWorld();
      this.frustum.setFromProjectionMatrix(this.M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    const { M, B, L } = this;
    const ms = this.meshes;
    this.r.groups.forEach((g, gi) => {
      const pace = g.length > 0 && g.arrival > g.dep ? g.length / (g.arrival - g.dep) : 1.2;
      for (let j = 0; j < g.size; j++) {
        const idx = this.start[gi] + j;
        const tt = t - this.follow[idx] / Math.max(0.3, pace);
        let base: P3, yaw: number, moving = false;
        if (tt < g.dep) { const s = this.seat(g.origin, this.slots.origin[gi] + j); base = s.p; yaw = s.yaw; }
        else {
          const q = this.pos(gi, tt);
          if (!q) { const s = this.seat(g.dest, this.slots.dest[gi] + j); base = s.p; yaw = s.yaw; }
          else {
            const lat = this.side[idx] * (q.stair ? 0.45 : 1.05) + Math.sin(t * 0.6 + this.phase[idx]) * 0.12, [dx, dz] = q.dir;
            base = [q.p[0] - dz * lat, q.p[1], q.p[2] + dx * lat]; yaw = Math.atan2(dx, dz); moving = true;
          }
        }
        const ph = t * Math.PI * 2 * 0.95 * Math.max(0.6, pace / 1.2) + this.phase[idx];
        const sw = moving && playing ? Math.sin(ph) : moving ? Math.sin(ph) * 0.6 : 0;
        const bob = moving ? Math.abs(Math.cos(ph)) * 0.035 : 0;
        const s = selected >= 0 && selected !== gi && dim ? 0 : 1;
        if (!s) { for (const m of Object.values(ms)) m.setMatrixAt(idx, this.Z); continue; }
        if (camera && this.limit && base[1] + 1.75 <= this.ceiling) {
          const center = this.bounds.center.set(base[0], base[1] + .85, base[2]);
          const distance = center.distanceToSquared(camera.position);
          if (distance < 14 * 14 && this.frustum.intersectsSphere(this.bounds)) {
            nearby.push({ index: idx, distance, base, yaw,
              cycle: moving && !reduce ? (tt - g.dep) * pace + this.phase[idx] * .19 : null });   // 걸은 거리(m)
          }
        }
        B.compose(new THREE.Vector3(base[0], base[1] + bob, base[2]), this.q.setFromAxisAngle(this.up, yaw), new THREE.Vector3(1, 1, 1));
        for (const n of ['torso', 'hips', 'head', 'neck', 'hair', 'bag']) ms[n].setMatrixAt(idx, B);
        const limb = (n: string, x: number, y: number, ang: number) => {
          L.makeRotationFromEuler(this.e.set(ang, 0, 0)).setPosition(x, y, 0);
          ms[n].setMatrixAt(idx, M.multiplyMatrices(B, L));
        };
        limb('legL', 0.085, 0.9, sw * 0.42); limb('shoeL', 0.085, 0.9, sw * 0.42);
        limb('legR', -0.085, 0.9, -sw * 0.42); limb('shoeR', -0.085, 0.9, -sw * 0.42);
        limb('armL', 0.235, 1.4, -sw * 0.38); limb('handL', 0.235, 1.4, -sw * 0.38);
        limb('armR', -0.235, 1.4, sw * 0.38); limb('handR', -0.235, 1.4, sw * 0.38);
      }
    });
    if (nearby.length && !this.requested) void this.loadDetail();
    // 상세 모델을 그리는 동안 한 프레임이 계속 45ms(약 22fps)보다 길면 3초 뒤 꺼서 기존 학생으로 돌아간다
    const now = performance.now(), dt = this.lastFrame ? now - this.lastFrame : 0; this.lastFrame = now;
    if (this.walkers && nearby.length && dt > 0 && dt < 500) {
      this.slowMs = dt > 45 ? this.slowMs + dt : Math.max(0, this.slowMs - dt);
      if (this.slowMs > 3000) { this.limit = 0; nearby.length = 0; console.info('Detail students off: slow frames'); }
    }
    if (this.walkers) {
      nearby.sort((a, b) => a.distance - b.distance);
      nearby.length = Math.min(nearby.length, this.limit);
      this.walkers.draw(this.group, nearby);
      // 상세 모델에는 가방이 없으므로 네모 가방도 같이 숨긴다 (몸과 안 맞아 떠 보이던 문제)
      for (const { index } of nearby) for (const m of Object.values(ms)) m.setMatrixAt(index, this.Z);
    }
    for (const m of Object.values(ms)) m.instanceMatrix.needsUpdate = true;
  }

  /** 층 보기: 그 층보다 위에 있는 학생은 숨긴다 */
  set maxY(y: number) { this.ceiling = y; for (const m of Object.values(this.meshes)) (m.material as THREE.MeshStandardMaterial).clippingPlanes = Number.isFinite(y) ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), y)] : []; }

  dispose() { this.disposed = true; this.walkers?.dispose(); for (const m of Object.values(this.meshes)) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}

/** 계단실 안 경로: 아래층 계단 노드 → 첫 줄 계단 → 층참 → 돌아서 둘째 줄 → 위층 계단 노드 */
export function stairPath(st: StairInfo, lo: P3, H: number, t: number): { p: P3; dir: [number, number] } {
  const w = (a: number, b: number, h: number): P3 => [lo[0] + st.d.x * a + st.l.x * b, lo[1] + h, lo[2] + st.d.z * a + st.l.z * b];
  const pts = [w(0, 0, 0), w(-1.2, 0.8, 0), w(2.8, 0.8, H / 2), w(3.5, 0.8, H / 2), w(3.5, -0.8, H / 2), w(2.8, -0.8, H / 2), w(-1.2, -0.8, H), w(0, 0, H)];
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[2] - pts[i][2]) + Math.abs(p[1] - pts[i][1]) * 0.3);
  const tot = seg.reduce((a, b) => a + b, 0);
  let d = Math.max(0, Math.min(1, t)) * tot, i = 0;
  while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
  const k = seg[i] ? d / seg[i] : 0, a = pts[i], b = pts[i + 1];
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1;
  return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], dir: [dx / L, dz / L] };
}
