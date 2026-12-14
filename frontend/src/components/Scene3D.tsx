// 3D "개미굴" 화면. 서버 결과와 공통 재생 시계(store.time)를 읽어서 그리기만 한다.
// 학생 한 명 한 명은 보기 좋게 만든 연출이다. 계산은 반(이동 그룹) 단위로 한다.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { groupColors, makeLayout, nodeLabel, placeName } from '../lib/geometry';
import { cellW, groupsAt, makeWorld } from '../lib/world';
import type { SimResult } from '../types';

const GOLDEN = 2.399963229728653; // 해바라기 배치 각도: 학생들이 고르게 퍼진 무리처럼 보이게

function labelSprite(text: string, color: string, bold = true, scale = 1) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  const font = `${bold ? 800 : 600} 44px Figtree, "Noto Sans KR", "Noto Sans JP", sans-serif`;
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(text).width) + 24; c.height = 64;
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(text, 12, 34);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set((c.width / 64) * 1.6 * scale, 1.6 * scale, 1);
  return s;
}

function beam(a: THREE.Vector3, b: THREE.Vector3, width: number, thick: number, mat: THREE.Material) {
  const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.BoxGeometry(width, thick, len), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b);
  return m;
}

function buildScene(r: SimResult, dark: boolean, lang: 'ko' | 'ja', t: ReturnType<typeof useT>) {
  const w = makeWorld(r), root = new THREE.Group();
  const col = dark
    ? { slab: 0x1c2330, corr: 0x4a5463, room: 0x8fa3bf, roomFill: 0x223047, stair: 0xffb400, text: '#e9ecf1', mute: '#9aa3ae' }
    : { slab: 0xdfe5ec, corr: 0xb9c0c8, room: 0x24303f, roomFill: 0xf4f6f8, stair: 0xf0a800, text: '#121417', mute: '#5d6570' };
  const live = new Set(r.building.edges.flatMap(e => [e.a, e.b]));

  // 층 바닥판 (반투명, 위에서 내려다보면 개미굴 단면처럼 층이 겹쳐 보임)
  const floors = [...new Set(r.building.nodes.map(n => n.floor))].sort((a, b) => a - b);
  for (const f of floors) {
    const ns = r.building.nodes.filter(n => n.floor === f);
    const xs = ns.map(n => n.x), ys = ns.map(n => n.y);
    const x0 = Math.min(...xs) - 8, x1 = Math.max(...xs) + 8, y0 = Math.min(...ys) - 8, y1 = Math.max(...ys) + 8;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.2, y1 - y0),
      new THREE.MeshStandardMaterial({ color: col.slab, transparent: true, opacity: 0.35, depthWrite: false }));
    slab.position.set((x0 + x1) / 2, w.floorY(f) - 0.15, -(y0 + y1) / 2);
    root.add(slab);
    const lab = labelSprite(t.floor(f), col.text, true, 1.6);
    lab.position.set(x0 + 6, w.floorY(f) + 1.5, -y0 - 3);
    root.add(lab);
  }

  // 통로: 복도는 넓게, 교실 문 쪽은 좁게, 계단은 층 사이 경사판
  const corrMat = new THREE.MeshStandardMaterial({ color: col.corr });
  const stairMat = new THREE.MeshStandardMaterial({ color: col.stair });
  for (const e of r.building.edges) {
    const A = w.node.get(e.a)!, B = w.node.get(e.b)!;
    const a = new THREE.Vector3(...w.nodeW(e.a)), b = new THREE.Vector3(...w.nodeW(e.b));
    if (A.floor !== B.floor) { root.add(beam(a, b, 2.2, 0.25, stairMat)); continue; }
    const corr = A.type === 'corridor' && B.type === 'corridor';
    const m = beam(a, b, corr ? 2.8 : 1.4, 0.12, corrMat); m.position.y += 0.06; root.add(m);
  }

  // 교실·특별실: 복도 반대쪽으로 놓인 반투명 상자 + 이름
  const neighbor = new Map<string, string>();
  for (const e of r.building.edges) { neighbor.set(e.a, neighbor.get(e.a) || e.b); neighbor.set(e.b, neighbor.get(e.b) || e.a); }
  for (const n of r.building.nodes) {
    const p = new THREE.Vector3(...w.nodeW(n.id));
    if (n.type === 'stairs') {
      const closed = !live.has(n.id);
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), new THREE.MeshStandardMaterial({ color: closed ? 0x8a93a0 : col.stair }));
      m.position.copy(p).add(new THREE.Vector3(0, 0.3, 0)); root.add(m);
      if (closed) { const l = labelSprite(t.closed, '#e6261f', true, 0.9); l.position.copy(p).add(new THREE.Vector3(0, 2.2, 0)); root.add(l); }
      continue;
    }
    if (n.type === 'corridor') continue;
    const nb = neighbor.get(n.id), q = nb ? new THREE.Vector3(...w.nodeW(nb)) : p.clone().add(new THREE.Vector3(0, 0, 1));
    const dir = p.clone().sub(q).setY(0).normalize();
    const big = n.type !== 'classroom', W = big ? 11 : 8, D = big ? 7 : 6, H = big ? 3.4 : 3;
    const geo = new THREE.BoxGeometry(W, H, D);
    const box = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col.roomFill, transparent: true, opacity: 0.28, depthWrite: false }));
    box.position.copy(p).add(dir.clone().multiplyScalar(D / 2)).add(new THREE.Vector3(0, H / 2, 0));
    box.rotation.y = Math.atan2(dir.x, dir.z);
    box.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col.room, transparent: true, opacity: 0.7 })));
    root.add(box);
    const lab = labelSprite(big ? nodeLabel(n, lang) : nodeLabel(n, lang).split(' ')[0], col.text, true, big ? 1 : 0.85);
    lab.position.copy(box.position).add(new THREE.Vector3(0, H / 2 + 1, 0));
    root.add(lab);
  }
  return { root, world: w };
}

export function Scene3D() {
  const t = useT();
  const host = useRef<HTMLDivElement>(null), bubble = useRef<HTMLDivElement>(null);
  const result = useStore(s => s.result), lang = useStore(s => s.lang), selectedGroup = useStore(s => s.selectedGroup);

  useEffect(() => {
    const el = host.current; if (!el || !result) return;
    const r = result;
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, dark ? 0x202634 : 0xb9c0c8, dark ? 1.4 : 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 1.2 : 1.6); sun.position.set(40, 80, 30); scene.add(sun);

    const { root, world } = buildScene(r, dark, lang, t);
    scene.add(root);
    const center = new THREE.Vector3(...world.center);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 1000);
    const home = new THREE.Vector3(world.size * 0.42, world.size * 0.55, world.size * 0.78);
    camera.position.copy(center).add(home);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 10; controls.maxDistance = world.size * 3;
    let lastTouch = -1e9;
    controls.addEventListener('start', () => { lastTouch = performance.now(); });

    // 학생: 반 인원수만큼. 몸통·머리 두 개의 InstancedMesh 로 한 번에 그린다
    const colors = groupColors(r.groups.map(g => g.id)).map(c => new THREE.Color(c));
    const total = r.groups.reduce((a, g) => a + g.size, 0);
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), new THREE.MeshStandardMaterial(), Math.max(1, total));
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf3d2b3 }), Math.max(1, total));
    const start: number[] = [];
    let k = 0;
    r.groups.forEach((g, gi) => { start[gi] = k; for (let j = 0; j < g.size; j++) body.setColorAt(k++, colors[gi]); });
    body.instanceColor!.needsUpdate = true;
    scene.add(body, head);
    const M = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), P = new THREE.Vector3();

    // 만남: 바닥 빛 + 기둥 (만날수록 높아짐). 기둥 높이는 누적 횟수, 혼잡도가 아님
    const heat = new Map<string, { pillar: THREE.Mesh; glow: THREE.Mesh }>();
    const heatMat = new THREE.MeshStandardMaterial({ color: 0xe6261f, emissive: 0xe6261f, emissiveIntensity: 0.35, transparent: true, opacity: 0.75 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xe6261f, transparent: true, opacity: 0.35, depthWrite: false });
    const heatFor = (cid: string) => {
      let h = heat.get(cid);
      if (!h) {
        const p = new THREE.Vector3(...cellW(r, world, cid));
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1, 16), heatMat);
        const glow = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), glowMat);
        glow.rotation.x = -Math.PI / 2; glow.position.copy(p).add(new THREE.Vector3(0, 0.16, 0));
        pillar.position.copy(p);
        scene.add(pillar, glow); h = { pillar, glow }; heat.set(cid, h);
      }
      return h;
    };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.18, 8, 40), new THREE.MeshBasicMaterial({ color: 0xe6261f }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);

    // 고른 반의 경로
    let route: THREE.Line | null = null;
    const sel = r.groups.findIndex(g => g.id === selectedGroup);
    if (sel >= 0) {
      const pts = r.groups[sel].path.map(id => new THREE.Vector3(...world.nodeW(id)).add(new THREE.Vector3(0, 0.5, 0)));
      route = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: colors[sel], linewidth: 2 }));
      scene.add(route);
    }

    let homeLen = home.length();
    const resize = () => {
      const W = el.clientWidth, H = Math.max(380, Math.min(720, Math.round(W * 0.72)));
      renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
      homeLen = home.length() * (camera.aspect < 1.2 ? 1.2 / camera.aspect : 1); // 좁은 화면에서는 건물 전체가 들어오도록 멀리
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const encs = encountersOf(r);
    const goalT = new THREE.Vector3(), goalOff = new THREE.Vector3();
    let raf = 0;
    const loop = (now: number) => {
      const s = useStore.getState();
      const time = s.time;

      // 학생 위치
      const pos = groupsAt(r, world, time);
      r.groups.forEach((g, gi) => {
        const q = pos.get(gi);
        for (let j = 0; j < g.size; j++) {
          const idx = start[gi] + j;
          if (!q) { body.setMatrixAt(idx, ZERO); head.setMatrixAt(idx, ZERO); continue; }
          const rad = 0.42 * Math.sqrt(j + 0.5), ang = j * GOLDEN;
          const lx = Math.cos(ang) * rad, lz = Math.sin(ang) * rad * 0.7;      // 진행 방향으로 조금 길쭉한 무리
          const [dx, dz] = q.dir, ox = lx * -dz + lz * dx, oz = lx * dx + lz * dz;
          const bob = reduce || !s.playing ? 0 : Math.abs(Math.sin(now / 140 + j * 1.7)) * 0.08;
          P.set(q.p[0] + ox, q.p[1] + 0.48 + bob, q.p[2] + oz);
          body.setMatrixAt(idx, M.makeTranslation(P.x, P.y, P.z));
          head.setMatrixAt(idx, M.makeTranslation(P.x, P.y + 0.52, P.z));
        }
      });
      body.instanceMatrix.needsUpdate = true; head.instanceMatrix.needsUpdate = true;

      // 지금까지의 만남
      const cnt = new Map<string, number>();
      for (const e of encs) if (e.time_start <= time) cnt.set(e.cell_id, (cnt.get(e.cell_id) || 0) + 1);
      for (const [cid, h] of heat) if (!cnt.has(cid)) { h.pillar.visible = false; h.glow.visible = false; }
      for (const [cid, n] of cnt) {
        const h = heatFor(cid), H = 0.8 + n * 1.4;
        h.pillar.visible = h.glow.visible = true;
        h.pillar.scale.y = H; h.pillar.position.y = cellW(r, world, cid)[1] + H / 2;
      }

      // 카메라: 만남 순간에는 그 장소로 다가가고, 아니면 천천히 돈다
      const fe = s.focus ? encs.find(e => e.encounter_id === s.focus) : undefined;
      const holding = !!fe && s.holdUntil > 0;
      if (fe) {
        const p = cellW(r, world, fe.cell_id);
        ring.visible = true; ring.position.set(p[0], p[1] + 0.25, p[2]);
        ring.scale.setScalar(reduce ? 1 : 1 + 0.12 * Math.sin(now / 160));
      } else ring.visible = false;
      const idle = now - lastTouch > 8000;
      if (idle) {
        if (holding) { goalT.set(...cellW(r, world, fe!.cell_id)); goalOff.copy(camera.position).sub(controls.target).setLength(world.size * 0.55); }
        else { goalT.copy(center); goalOff.copy(camera.position).sub(controls.target).setLength(homeLen); }
        const a = reduce ? 1 : 0.06;
        controls.target.lerp(goalT, a);
        const off = camera.position.clone().sub(controls.target);
        off.setLength(off.length() + (goalOff.length() - off.length()) * a);
        camera.position.copy(controls.target).add(off);
        controls.autoRotate = !reduce && s.playing && !holding;
        controls.autoRotateSpeed = 0.5;
      } else controls.autoRotate = false;
      controls.update();
      renderer.render(scene, camera);

      // 말풍선 위치 (HTML)
      const b = bubble.current;
      if (b) {
        if (fe && holding) {
          const v = new THREE.Vector3(...cellW(r, world, fe.cell_id)).add(new THREE.Vector3(0, 3, 0)).project(camera);
          b.style.display = 'block';
          b.style.left = `${Math.min(80, Math.max(20, (v.x * 0.5 + 0.5) * 100))}%`;
          b.style.top = `${Math.max(10, (-v.y * 0.5 + 0.5) * 100)}%`;
          const L = makeLayoutCache(r);
          b.textContent = t.bubble(placeName(r, L, fe.cell_id, t, lang), fe.group_a, fe.group_b, fe.people);
        } else b.style.display = 'none';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      scene.traverse(o => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach(x => { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose(); });
      });
      renderer.dispose(); renderer.forceContextLoss(); el.removeChild(renderer.domElement);
    };
  }, [result, lang, selectedGroup]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="map-wrap scene3d">
      <div ref={host} className="scene-host" />
      <div ref={bubble} className="bubble" style={{ display: 'none' }} />
      <p className="hint3d">{t.hint3d}</p>
    </div>
  );
}

// 장소 이름에 쓰는 2D 배치는 결과마다 한 번만 만든다
const layoutCache = new WeakMap<SimResult, ReturnType<typeof makeLayout>>();
function makeLayoutCache(r: SimResult) {
  let L = layoutCache.get(r);
  if (!L) { L = makeLayout(r); layoutCache.set(r, L); }
  return L;
}

// WebGL 확인은 한 번만 한다 (확인할 때마다 컨텍스트를 만들면 브라우저 한도를 넘는다)
let glOk: boolean | null = null;
export function webglAvailable() {
  if (glOk === null) {
    try {
      const c = document.createElement('canvas'), gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
      glOk = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { glOk = false; }
  }
  return glOk;
}
