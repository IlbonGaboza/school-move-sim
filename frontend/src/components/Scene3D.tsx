// 3D "개미굴" 화면: 잔디 위에 놓인 미니어처 학교. 서버 결과와 공통 재생 시계(store.time)를 읽어서 그리기만 한다.
// 학생 한 명 한 명은 보기 좋게 만든 연출이다. 계산은 반(이동 그룹) 단위로 한다.
// 만난 곳은 바닥 히트맵(색이 진해질수록 자주)으로만 표시한다. 카메라는 자동으로 돌지 않는다.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { groupColors, makeLayout, nodeLabel, placeName } from '../lib/geometry';
import { cellW, groupsAt, makeWorld } from '../lib/world';
import type { SimResult } from '../types';

const GOLDEN = 2.399963229728653; // 해바라기 배치: 학생들이 고르게 퍼진 무리처럼 보이게
const FLOOR_COLORS = [0xffe1c2, 0xcdf1d6, 0xdcd6ff, 0xcfe9ff, 0xffd6e4];
const ROOM_COLORS = [0xffc89a, 0x9fe0b2, 0xbcb2ff, 0x9fd3ff, 0xffb3cb];
const HEAT = ['#2f6bff', '#22c3e6', '#4cd964', '#ffd23f', '#ff3b30'];
const heatColor = (v: number) => {
  const x = Math.max(0, Math.min(1, v)) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(x));
  return new THREE.Color(HEAT[i]).lerp(new THREE.Color(HEAT[i + 1]), x - i);
};

function labelSprite(text: string, scale = 1) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  const font = `600 40px "Pretendard Variable", Pretendard, "Pretendard JP Variable", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 28;
  c.width = w; c.height = 60;
  ctx.font = font;
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = '#22253b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(2, 2, w - 4, 56, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#22253b'; ctx.textBaseline = 'middle'; ctx.fillText(text, 14, 32);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set((w / 60) * 1.3 * scale, 1.3 * scale, 1);
  return s;
}

function beam(a: THREE.Vector3, b: THREE.Vector3, width: number, thick: number, mat: THREE.Material) {
  const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.BoxGeometry(width, thick, len), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function buildScene(r: SimResult, lang: 'ko' | 'ja', t: ReturnType<typeof useT>) {
  const w = makeWorld(r), root = new THREE.Group();
  const live = new Set(r.building.edges.flatMap(e => [e.a, e.b]));
  const floors = [...new Set(r.building.nodes.map(n => n.floor))].sort((a, b) => a - b);
  const xs = r.building.nodes.map(n => n.x), ys = r.building.nodes.map(n => n.y);
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);

  // 잔디 땅과 나무 (건물 둘레)
  const groundY = w.floorY(floors[0]) - 0.6;
  const ground = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 60, 1, Y1 - Y0 + 60), new THREE.MeshStandardMaterial({ color: 0x8fd47a }));
  ground.position.set((X0 + X1) / 2, groundY - 0.5, -(Y0 + Y1) / 2); ground.receiveShadow = true; root.add(ground);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa8774f }), leafMat = new THREE.MeshStandardMaterial({ color: 0x4fb35e });
  const spots: [number, number][] = [];
  for (let i = 0; i < 14; i++) {
    const tt = i / 14, side = i % 4;
    const px = side < 2 ? X0 - 16 + (X1 - X0 + 32) * tt : (side === 2 ? X0 - 18 : X1 + 18);
    const py = side < 2 ? (side === 0 ? Y0 - 18 : Y1 + 18) : Y0 - 12 + (Y1 - Y0 + 24) * ((i * 0.37) % 1);
    spots.push([px, py]);
  }
  for (const [px, py] of spots) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2, 8), trunkMat);
    tr.position.set(px, groundY + 1, -py); tr.castShadow = true; root.add(tr);
    const lf = new THREE.Mesh(new THREE.SphereGeometry(2.2, 14, 10), leafMat);
    lf.position.set(px, groundY + 3.3, -py); lf.scale.y = 1.1; lf.castShadow = true; root.add(lf);
  }

  // 층 바닥판 (파스텔, 위층은 반투명: 위에서 보면 개미굴 단면처럼 층이 겹쳐 보임)
  floors.forEach((f, fi) => {
    const ns = r.building.nodes.filter(n => n.floor === f);
    const fx = ns.map(n => n.x), fy = ns.map(n => n.y);
    const x0 = Math.min(...fx) - 8, x1 = Math.max(...fx) + 8, y0 = Math.min(...fy) - 8, y1 = Math.max(...fy) + 8;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.4, y1 - y0),
      new THREE.MeshStandardMaterial({ color: FLOOR_COLORS[fi % FLOOR_COLORS.length], transparent: fi > 0, opacity: fi > 0 ? 0.55 : 1, depthWrite: fi === 0 }));
    slab.position.set((x0 + x1) / 2, w.floorY(f) - 0.25, -(y0 + y1) / 2); slab.receiveShadow = true;
    root.add(slab);
    const lab = labelSprite(t.floor(f), 1.4);
    lab.position.set(x0 + 4, w.floorY(f) + 1.4, -y0 - 2);
    root.add(lab);
  });

  // 통로: 복도는 크림색 길, 계단은 나무 경사판
  const corrMat = new THREE.MeshStandardMaterial({ color: 0xfff6e2 });
  const stairMat = new THREE.MeshStandardMaterial({ color: 0xd9a066 });
  for (const e of r.building.edges) {
    const A = w.node.get(e.a)!, B = w.node.get(e.b)!;
    const a = new THREE.Vector3(...w.nodeW(e.a)), b = new THREE.Vector3(...w.nodeW(e.b));
    if (A.floor !== B.floor) { root.add(beam(a, b, 2.4, 0.3, stairMat)); continue; }
    const corr = A.type === 'corridor' && B.type === 'corridor';
    const m = beam(a, b, corr ? 3 : 1.6, 0.14, corrMat); m.position.y += 0.07; root.add(m);
  }

  // 교실·특별실: 낮은 파스텔 블록 (복도 반대쪽) + 이름표
  const neighbor = new Map<string, string>();
  for (const e of r.building.edges) { neighbor.set(e.a, neighbor.get(e.a) || e.b); neighbor.set(e.b, neighbor.get(e.b) || e.a); }
  for (const n of r.building.nodes) {
    const p = new THREE.Vector3(...w.nodeW(n.id));
    if (n.type === 'stairs') {
      const closed = !live.has(n.id);
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 2.6), new THREE.MeshStandardMaterial({ color: closed ? 0xb9c2cf : 0xf0a830 }));
      m.position.copy(p).add(new THREE.Vector3(0, 0.25, 0)); m.castShadow = true; root.add(m);
      if (closed) { const l = labelSprite(t.closed, 0.9); l.position.copy(p).add(new THREE.Vector3(0, 2.4, 0)); root.add(l); }
      continue;
    }
    if (n.type === 'corridor') continue;
    const fi = floors.indexOf(n.floor);
    const nb = neighbor.get(n.id), q = nb ? new THREE.Vector3(...w.nodeW(nb)) : p.clone().add(new THREE.Vector3(0, 0, 1));
    const dir = p.clone().sub(q).setY(0).normalize();
    const big = n.type !== 'classroom', W = big ? 11 : 8, D = big ? 7 : 6, H = big ? 2.2 : 1.8;
    const box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({ color: ROOM_COLORS[fi % ROOM_COLORS.length] }));
    box.position.copy(p).add(dir.clone().multiplyScalar(D / 2 + 0.3)).add(new THREE.Vector3(0, H / 2, 0));
    box.rotation.y = Math.atan2(dir.x, dir.z); box.castShadow = box.receiveShadow = true;
    root.add(box);
    const lab = labelSprite(big ? nodeLabel(n, lang) : nodeLabel(n, lang).split(' ')[0], big ? 1 : 0.85);
    lab.position.copy(box.position).add(new THREE.Vector3(0, H / 2 + 1.1, 0));
    root.add(lab);
  }
  return { root, world: w, span: Math.max(X1 - X0, Y1 - Y0) };
}

export function Scene3D() {
  const t = useT();
  const host = useRef<HTMLDivElement>(null), bubble = useRef<HTMLDivElement>(null);
  const result = useStore(s => s.result), lang = useStore(s => s.lang), selectedGroup = useStore(s => s.selectedGroup);

  useEffect(() => {
    const el = host.current; if (!el || !result) return;
    const r = result;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9fd08f, 1.9));
    const { root, world, span } = buildScene(r, lang, t);
    scene.add(root);
    const center = new THREE.Vector3(...world.center);
    const sun = new THREE.DirectionalLight(0xfff3dc, 1.7);
    sun.position.copy(center).add(new THREE.Vector3(span * 0.6, span * 1.1, span * 0.5)); sun.target.position.copy(center);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 1; sc.far = span * 4;
    scene.add(sun, sun.target);

    // 비스듬히 내려다보는 고정 시점 (자동 회전 없음). 끌면 돌리고, 휠로 확대
    const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 2000);
    const home = new THREE.Vector3(world.size * 0.75, world.size * 0.95, world.size * 1.25);
    camera.position.copy(center).add(home);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 12; controls.maxDistance = world.size * 3;
    let lastTouch = -1e9;
    controls.addEventListener('start', () => { lastTouch = performance.now(); });

    // 학생: 2등신 (몸통 + 큰 머리 + 머리카락), 반 색 옷
    const colors = groupColors(r.groups.map(g => g.id)).map(c => new THREE.Color(c));
    const total = Math.max(1, r.groups.reduce((a, g) => a + g.size, 0));
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 0.4, 4, 10), new THREE.MeshStandardMaterial({ roughness: 0.7 }), total);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffe0c4, roughness: 0.8 }), total);
    const hair = new THREE.InstancedMesh(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x4a3527 }), total);
    body.castShadow = head.castShadow = hair.castShadow = true;
    const start: number[] = [];
    let k = 0;
    r.groups.forEach((g, gi) => { start[gi] = k; for (let j = 0; j < g.size; j++) body.setColorAt(k++, colors[gi]); });
    body.instanceColor!.needsUpdate = true;
    scene.add(body, head, hair);
    const M = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

    // 만난 곳: 바닥 히트맵 원판 (진할수록 자주). 높이로 표시하지 않는다
    const encs = encountersOf(r);
    const heat = new Map<string, THREE.Mesh>();
    const heatFor = (cid: string) => {
      let m = heat.get(cid);
      if (!m) {
        const p = cellW(r, world, cid);
        m = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(p[0], p[1] + 0.17, p[2]); m.renderOrder = 2;
        scene.add(m); heat.set(cid, m);
      }
      return m;
    };
    const perCell = new Map<string, number>();
    for (const e of encs) perCell.set(e.cell_id, (perCell.get(e.cell_id) || 0) + 1);
    const maxPer = Math.max(1, ...perCell.values());
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.9, 40), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 3; scene.add(ring);
    const bang = labelSprite('!', 1.2); bang.visible = false; scene.add(bang);

    // 고른 반의 경로
    const sel = r.groups.findIndex(g => g.id === selectedGroup);
    if (sel >= 0) {
      const pts = r.groups[sel].path.map(id => new THREE.Vector3(...world.nodeW(id)).add(new THREE.Vector3(0, 0.35, 0)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), pts.length * 8, 0.25, 6),
        new THREE.MeshBasicMaterial({ color: colors[sel], transparent: true, opacity: 0.7 }));
      scene.add(tube);
    }

    let homeLen = home.length();
    const resize = () => {
      const W = Math.max(1, el.clientWidth), H = Math.max(200, el.clientHeight || Math.round(W * 0.68));
      renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
      homeLen = home.length() * (camera.aspect < 1.2 ? 1.2 / camera.aspect : 1);
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const goalT = new THREE.Vector3();
    const L2 = makeLayout(r);
    let raf = 0;
    const loop = (now: number) => {
      const s = useStore.getState(), time = s.time;

      // 학생 위치 (반 무리 + 통통 튀는 걸음)
      const pos = groupsAt(r, world, time);
      r.groups.forEach((g, gi) => {
        const q = pos.get(gi);
        for (let j = 0; j < g.size; j++) {
          const idx = start[gi] + j;
          if (!q) { body.setMatrixAt(idx, ZERO); head.setMatrixAt(idx, ZERO); hair.setMatrixAt(idx, ZERO); continue; }
          const rad = 0.5 * Math.sqrt(j + 0.5), ang = j * GOLDEN;
          const lx = Math.cos(ang) * rad, lz = Math.sin(ang) * rad * 0.7;
          const [dx, dz] = q.dir, ox = lx * -dz + lz * dx, oz = lx * dx + lz * dz;
          const hop = reduce || !s.playing ? 0 : Math.abs(Math.sin(now / 120 + j * 1.7)) * 0.16;
          const x = q.p[0] + ox, y = q.p[1] + 0.48 + hop, z = q.p[2] + oz;
          body.setMatrixAt(idx, M.makeTranslation(x, y, z));
          head.setMatrixAt(idx, M.makeTranslation(x, y + 0.62, z));
          hair.setMatrixAt(idx, M.makeTranslation(x, y + 0.66, z));
        }
      });
      body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = hair.instanceMatrix.needsUpdate = true;

      // 지금까지 만난 곳 → 바닥 색
      const cnt = new Map<string, number>();
      for (const e of encs) if (e.time_start <= time) cnt.set(e.cell_id, (cnt.get(e.cell_id) || 0) + 1);
      for (const [cid, m] of heat) if (!cnt.has(cid)) m.visible = false;
      for (const [cid, n] of cnt) {
        const m = heatFor(cid), rel = n / maxPer, mat = m.material as THREE.MeshBasicMaterial;
        m.visible = true; mat.color.copy(heatColor(0.35 + 0.65 * rel)); mat.opacity = 0.55 + 0.35 * rel;
        m.scale.setScalar(0.8 + 0.5 * rel);
      }

      // 만남 순간: 고리 + 느낌표, 카메라는 그 장소로 살짝 다가감 (사용자가 조작 중이면 따라가지 않음)
      const fe = s.focus ? encs.find(e => e.encounter_id === s.focus) : undefined;
      const holding = !!fe && s.holdUntil > 0;
      if (fe) {
        const p = cellW(r, world, fe.cell_id);
        ring.visible = bang.visible = true;
        ring.position.set(p[0], p[1] + 0.2, p[2]);
        ring.scale.setScalar(reduce ? 1 : 1 + 0.12 * Math.sin(now / 150));
        bang.position.set(p[0], p[1] + 4 + (reduce ? 0 : Math.sin(now / 200) * 0.3), p[2]);
      } else ring.visible = bang.visible = false;
      if (now - lastTouch > 8000) {
        goalT.copy(holding ? new THREE.Vector3(...cellW(r, world, fe!.cell_id)) : center);
        const goalLen = holding ? homeLen * 0.55 : homeLen, a = reduce ? 1 : 0.05;
        controls.target.lerp(goalT, a);
        const off = camera.position.clone().sub(controls.target);
        off.setLength(off.length() + (goalLen - off.length()) * a);
        camera.position.copy(controls.target).add(off);
      }
      controls.update();
      renderer.render(scene, camera);

      const b = bubble.current;
      if (b) {
        if (fe && holding) {
          const v = new THREE.Vector3(...cellW(r, world, fe.cell_id)).add(new THREE.Vector3(0, 5, 0)).project(camera);
          b.style.display = 'block';
          b.style.left = `${Math.min(80, Math.max(20, (v.x * 0.5 + 0.5) * 100))}%`;
          b.style.top = `${Math.max(12, (-v.y * 0.5 + 0.5) * 100)}%`;
          b.textContent = t.bubble(placeName(r, L2, fe.cell_id, t, lang), fe.group_a, fe.group_b, fe.people);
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
