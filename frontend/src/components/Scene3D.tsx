// 3D 학교: 데이터로 자동 생성한 건물(벽돌·창·교실·계단실) + 운동장 + 교복 입은 학생.
// 서버 결과와 공통 재생 시계(store.time)를 읽어서 그리기만 한다. 학생 한 명 한 명은 연출이고, 계산은 반(이동 그룹) 단위.
// 보기: 외관 / 단면(앞벽을 걷어냄) / 층별(그 층을 허리 높이로 자른 평면). '분석 색'을 켜면 건물 색을 빼고 만난 곳만 진하게.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { groupColors, makeLayout, nodeLabel, placeName } from '../lib/geometry';
import { applyView, buildBuilding, makeMaterials, type ViewMode } from '../three/building';
import { buildSite } from '../three/site';
import { Crowd } from '../three/people';
import { makeTextures } from '../three/textures';
import type { SimResult } from '../types';

const HEAT = ['#2f6bff', '#22c3e6', '#4cd964', '#ffd23f', '#ff3b30'];
const heatColor = (v: number) => {
  const x = Math.max(0, Math.min(1, v)) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(x));
  return new THREE.Color(HEAT[i]).lerp(new THREE.Color(HEAT[i + 1]), x - i);
};

function labelSprite(text: string, scale = 1, warn = false) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  const font = `600 40px "Pretendard Variable", Pretendard, "Pretendard JP Variable", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 28;
  c.width = w; c.height = 60; ctx.font = font;
  ctx.fillStyle = warn ? 'rgba(232,71,58,.95)' : 'rgba(255,255,255,.9)'; ctx.strokeStyle = warn ? '#a02a20' : 'rgba(34,37,59,.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(2, 2, w - 4, 56, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = warn ? '#fff' : '#22253b'; ctx.textBaseline = 'middle'; ctx.fillText(text, 14, 32);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set((w / 60) * 1.1 * scale, 1.1 * scale, 1); s.renderOrder = 10;
  return s;
}

function glowTexture(vertical = false) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = vertical ? g.createLinearGradient(0, 128, 0, 0) : g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(120,200,255,1)'); grd.addColorStop(vertical ? 1 : 0.35, vertical ? 'rgba(80,170,255,0)' : 'rgba(70,160,255,.55)');
  if (!vertical) grd.addColorStop(1, 'rgba(40,120,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

interface Ctl { setMode(m: ViewMode): void; setAnalysis(on: boolean): void }

export function Scene3D() {
  const t = useT();
  const host = useRef<HTMLDivElement>(null), bubble = useRef<HTMLDivElement>(null), ctl = useRef<Ctl | null>(null);
  const result = useStore(s => s.result), lang = useStore(s => s.lang), colorBy = useStore(s => s.colorBy), roomNames = useStore(s => s.roomNames);
  const [mode, setMode] = useState<ViewMode>('cut');
  const [analysis, setAnalysis] = useState(false);
  const toFloor = useRef<(f: number) => void>(() => {});
  toFloor.current = (f: number) => setMode(f);
  const floors = result ? [...new Set(result.building.nodes.map(n => n.floor))].sort((a, b) => b - a) : [];

  useEffect(() => {
    const el = host.current; if (!el || !result) return;
    const r: SimResult = result;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex; scene.environmentIntensity = 0.45;

    const tx = makeTextures(), mats = makeMaterials(tx);
    const B = buildBuilding(r, mats), plan = B.plan;
    scene.add(B.group);
    const span = Math.max(plan.max.x - plan.min.x, plan.max.z - plan.min.z);
    const topY = plan.floorY(plan.floors[plan.floors.length - 1]) + plan.height(plan.floors[plan.floors.length - 1]);
    const center = new THREE.Vector3((plan.min.x + plan.max.x) / 2, topY * 0.4, (plan.min.z + plan.max.z) / 2);
    const sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
    scene.add(buildSite(plan, tx, sunDir));
    scene.fog = new THREE.Fog(0xcfe2ef, span * 2.5, span * 8);
    scene.add(new THREE.HemisphereLight(0xe3f0ff, 0x8c7c62, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.copy(center).addScaledVector(sunDir, span * 1.4); sun.target.position.copy(center);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -span * 0.75; sc.right = sc.top = span * 0.75; sc.near = 1; sc.far = span * 4;
    scene.add(sun, sun.target);

    // 학생
    const colors = groupColors(r.groups.map(g => g.name), useStore.getState().colorBy).map(c => new THREE.Color(c));
    const crowd = new Crowd(r, plan, colors, renderer);
    scene.add(crowd.group);

    // 이름표 (단면·층별 보기에서만)
    const labels: { s: THREE.Sprite; floor: number; minor?: boolean }[] = [];
    const used = new Set<string>(r.groups.flatMap(g => [g.origin, g.dest]));
    for (const L of B.labels) {
      const n = L.node, big = n.type !== 'classroom';
      const rn = useStore.getState().roomNames;
      if (rn === 'off' || (rn === 'used' && big && !used.has(n.id))) continue;   // 보기 설정의 "방 이름"
      const s = labelSprite(big ? nodeLabel(n, lang) : nodeLabel(n, lang).split(' ')[0], big ? 1.6 : 1.3);
      // 오가지 않는 방 이름은 한 층만 볼 때만 (단면 보기에서는 너무 빽빽해서)
      s.position.copy(L.pos); scene.add(s); labels.push({ s, floor: L.floor, minor: big && !used.has(n.id) });
    }
    for (const id of plan.closed) {
      const st = plan.stairs.get(id)!, n = r.building.nodes.find(x => x.id === id)!;
      const s = labelSprite(t.closed, 1.3, true);
      s.position.set(st.p.x - st.d.x * 2.3, plan.floorY(n.floor) + 2.4, st.p.z - st.d.z * 2.3); scene.add(s); labels.push({ s, floor: n.floor });
    }

    // 카메라: 비스듬히 내려다봄. 끌면 돌리고, 휠로 확대 (자동 회전 없음)
    const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 5000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.48; controls.minDistance = 6; controls.maxDistance = span * 4;
    let lastTouch = -1e9, curMode: ViewMode = 'cut', analysisOn = false;
    controls.addEventListener('start', () => { lastTouch = performance.now(); });
    const homeFor = (m: ViewMode) => {
      if (typeof m === 'number') {
        const y = plan.floorY(m);
        return { target: new THREE.Vector3(center.x, y, center.z), off: new THREE.Vector3(span * 0.1, span * 0.92, span * 0.7) };
      }
      return m === 'outside'
        ? { target: new THREE.Vector3(center.x, topY * 0.45, center.z), off: new THREE.Vector3(span * 0.55, span * 0.17, span * 1.25) }
        : { target: new THREE.Vector3(center.x, topY * 0.35, center.z), off: new THREE.Vector3(span * 0.34, span * 0.52, span * 1.1) };
    };
    let home = homeFor(curMode), flying = 1;
    controls.target.copy(home.target); camera.position.copy(home.target).add(home.off);

    const resize = () => {
      const W = Math.max(1, el.clientWidth), H = Math.max(200, el.clientHeight || Math.round(W * 0.6));
      renderer.setSize(W, H); camera.aspect = W / H;
      camera.fov = camera.aspect < 1.2 ? 44 : 32; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    // 분석 색: 건물 재질의 색·무늬를 빼서 회색 모형처럼
    const orig = new Map<THREE.MeshStandardMaterial, { c: THREE.Color; map: THREE.Texture | null; o: number }>();
    for (const m of Object.values(mats)) orig.set(m, { c: m.color.clone(), map: m.map, o: m.opacity });
    const setAnalysisFn = (on: boolean) => {
      analysisOn = on;
      for (const [m, o] of orig) {
        if (on) { const l = o.c.getHSL({ h: 0, s: 0, l: 0 }).l; m.color.setHSL(0.6, 0.04, 0.55 + l * 0.4); m.map = null; if (m.transparent) m.opacity = 0.12; }
        else { m.color.copy(o.c); m.map = o.map; m.opacity = o.o; }
        m.needsUpdate = true;
      }
    };
    const setModeFn = (m: ViewMode) => {
      curMode = m; applyView(B, m); home = homeFor(m); flying = 0; lastTouch = -1e9;
      const maxY = typeof m === 'number' ? plan.floorY(m) + 2.6 : Infinity;
      crowd.maxY = maxY;
      for (const L of labels) L.s.visible = m !== 'outside' && (typeof m !== 'number' || L.floor === m) && (!L.minor || typeof m === 'number');
    };
    ctl.current = { setMode: setModeFn, setAnalysis: setAnalysisFn };
    setModeFn(curMode);

    // 만난 곳: 바닥 히트맵 원판
    const encs = encountersOf(r);
    const heat = new Map<string, THREE.Mesh>();
    const cellP = (cid: string) => {
      const c = r.building.cells[cid]; if (!c) return center.clone();
      const e = r.building.edges.find(x => x.id === c[0])!, k = (c[1] + 0.5) / e.n;
      const a = r.building.nodes.find(n => n.id === e.a)!, b = r.building.nodes.find(n => n.id === e.b)!;
      if (a.floor !== b.floor) {   // 계단 위 칸은 계단실 층참 근처에
        const lo = a.floor < b.floor ? a : b, st = plan.stairs.get(lo.id);
        if (st) return new THREE.Vector3(st.p.x + st.d.x * 1.5, plan.floorY(lo.floor) + (plan.floorY(Math.max(a.floor, b.floor)) - plan.floorY(lo.floor)) * k, st.p.z + st.d.z * 1.5);
      }
      return new THREE.Vector3(a.x + (b.x - a.x) * k, plan.floorY(a.floor) + 0.06, -(a.y + (b.y - a.y) * k));
    };
    const heatFor = (cid: string) => {
      let m = heat.get(cid);
      if (!m) {
        m = new THREE.Mesh(new THREE.CircleGeometry(2, 40), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.copy(cellP(cid)).add(new THREE.Vector3(0, 0.05, 0)); m.renderOrder = 6;
        scene.add(m); heat.set(cid, m);
      }
      return m;
    };
    const perCell = new Map<string, number>();
    for (const e of encs) perCell.set(e.cell_id, (perCell.get(e.cell_id) || 0) + 1);
    const maxPer = Math.max(1, ...perCell.values());
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.3, 48), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, depthWrite: false, depthTest: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 11; scene.add(ring);

    // 파란 LED 표시: 답 카드를 누른 장소 (바닥 고리 + 빛 기둥 + 파란 조명)
    const led = new THREE.Group(); led.visible = false; scene.add(led);
    const add = { transparent: true, depthWrite: false, depthTest: false } as const;
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.22, 12, 64), new THREE.MeshBasicMaterial({ color: 0x1e8bff, ...add }));
    ledRing.rotation.x = -Math.PI / 2; ledRing.position.y = 0.15; ledRing.renderOrder = 12;
    const ledGlow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x2f8fff, ...add }));
    ledGlow.rotation.x = -Math.PI / 2; ledGlow.position.y = 0.12; ledGlow.renderOrder = 12;
    const ledBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 9, 32, 1, true), new THREE.MeshBasicMaterial({ map: glowTexture(true), color: 0x3d9bff, side: THREE.DoubleSide, ...add, opacity: 0.55 }));
    ledBeam.position.y = 4.5; ledBeam.renderOrder = 12;
    const ledLight = new THREE.PointLight(0x4aa8ff, 30, 16, 1.6); ledLight.position.y = 1.5;
    led.add(ledRing, ledGlow, ledBeam, ledLight);
    let spotAt = -1, spotPos = new THREE.Vector3();
    const spotWhere = (sp: { cell?: string; node?: string }) => {
      if (sp.cell) return { p: cellP(sp.cell), floor: (() => { const c = r.building.cells[sp.cell!]; const e = c && r.building.edges.find(x => x.id === c[0]); return e ? Math.min(...[e.a, e.b].map(id => r.building.nodes.find(n => n.id === id)!.floor)) : plan.floors[0]; })() };
      const n = r.building.nodes.find(x => x.id === sp.node)!, R = plan.rooms.get(sp.node!);
      return { p: R ? new THREE.Vector3(R.center.x, plan.floorY(n.floor) + 0.06, R.center.z) : new THREE.Vector3(n.x, plan.floorY(n.floor), -n.y), floor: n.floor };
    };

    // 고른 반의 경로 (연구자 보기)
    let route: THREE.Mesh | null = null, lastSel: string | null = null;
    const L2 = makeLayout(r);
    const goalT = new THREE.Vector3(), goalP = new THREE.Vector3();
    let raf = 0;
    // 키보드로 걸어 다니기: W·A·S·D 앞뒤좌우, Q·E 아래위, Shift 빠르게 (입력칸에 글을 쓸 때는 무시)
    const keys = new Set<string>();
    const MOVE = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const onDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (MOVE.has(k)) { keys.add(k); e.preventDefault(); } else if (k === 'shift') keys.add(k);
    };
    const onUp = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); };
    const onBlur = () => keys.clear();
    window.addEventListener('keydown', onDown); window.addEventListener('keyup', onUp); window.addEventListener('blur', onBlur);
    let lastNow = performance.now();
    const fwd = new THREE.Vector3(), right = new THREE.Vector3(), step = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

    const loop = (now: number) => {
      const dtk = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
      if ([...keys].some(k => MOVE.has(k))) {
        camera.getWorldDirection(fwd); fwd.y = 0;
        if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
        fwd.normalize(); right.crossVectors(fwd, UP).normalize();
        const has = (...ks: string[]) => (ks.some(k => keys.has(k)) ? 1 : 0);
        step.set(0, 0, 0)
          .addScaledVector(fwd, has('w', 'arrowup') - has('s', 'arrowdown'))
          .addScaledVector(right, has('d', 'arrowright') - has('a', 'arrowleft'))
          .addScaledVector(UP, has('e') - has('q'));
        if (step.lengthSq() > 0) {
          const speed = Math.max(6, controls.getDistance() * 0.7) * (keys.has('shift') ? 2.5 : 1);
          step.normalize().multiplyScalar(speed * dtk);
          camera.position.add(step); controls.target.add(step);
          if (controls.target.y < -1) { const d = -1 - controls.target.y; controls.target.y += d; camera.position.y += d; }
          lastTouch = now;            // 직접 움직이는 동안 카메라가 제자리로 돌아가지 않게
        }
      }
      const s = useStore.getState(), time = s.time;
      if (s.selectedGroup !== lastSel) {
        lastSel = s.selectedGroup;
        if (route) { scene.remove(route); route.geometry.dispose(); route = null; }
        const gi = r.groups.findIndex(g => g.name === lastSel);
        if (gi >= 0) {
          const pts: THREE.Vector3[] = [];
          for (let tt = r.groups[gi].dep; tt <= r.groups[gi].arrival; tt += r.time.dt) { const q = crowd.pos(gi, tt); if (q) pts.push(new THREE.Vector3(q.p[0], q.p[1] + 0.25, q.p[2])); }
          if (pts.length > 1) {
            route = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.18, 6), new THREE.MeshBasicMaterial({ color: colors[gi], transparent: true, opacity: 0.75, depthTest: false }));
            route.renderOrder = 9; scene.add(route);
          }
        }
      }
      const selIdx = r.groups.findIndex(g => g.name === s.selectedGroup);

      // 지금까지 만난 곳 → 바닥 색
      const maxY = typeof curMode === 'number' ? plan.floorY(curMode) + 2.6 : Infinity;
      const cnt = new Map<string, number>();
      for (const e of encs) if (e.time_start <= time) cnt.set(e.cell_id, (cnt.get(e.cell_id) || 0) + 1);
      for (const [cid, m] of heat) if (!cnt.has(cid)) m.visible = false;
      for (const [cid, n] of cnt) {
        const m = heatFor(cid), rel = n / maxPer, mat = m.material as THREE.MeshBasicMaterial;
        m.visible = m.position.y <= maxY; mat.color.copy(heatColor(0.35 + 0.65 * rel)); mat.opacity = (analysisOn ? 0.85 : 0.6) + 0.15 * rel;
        m.scale.setScalar((analysisOn ? 1.25 : 0.9) + 0.6 * rel);
      }

      // 파란 LED: 새로 누르면 그 층 보기로 바꾸고 카메라를 그 장소로. 12초 뒤 꺼짐
      const sp = s.spot;
      if (sp && sp.at !== spotAt) {
        spotAt = sp.at; const w = spotWhere(sp); spotPos.copy(w.p);
        led.position.copy(spotPos); toFloor.current(w.floor); lastTouch = -1e9;
      }
      const spotOn = !!sp && now - sp.at < 12000;
      led.visible = spotOn;
      if (spotOn) {
        const k = reduce ? 1 : 0.65 + 0.35 * Math.sin(now / 180);
        (ledRing.material as THREE.MeshBasicMaterial).opacity = k; (ledGlow.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.4 * k;
        (ledBeam.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * k; ledLight.intensity = 18 + 22 * k;
        ledRing.scale.setScalar(reduce ? 1 : 1 + 0.08 * Math.sin(now / 240));
      }

      // 만남 순간: 고리, 카메라는 그 장소로 살짝 다가감 (사용자가 조작한 지 8초 안이면 따라가지 않음)
      const fe = s.focus ? encs.find(e => e.encounter_id === s.focus) : undefined;
      const holding = !!fe && s.holdUntil > 0;
      if (fe) { ring.visible = true; ring.position.copy(cellP(fe.cell_id)).add(new THREE.Vector3(0, 0.1, 0)); ring.scale.setScalar(reduce ? 1 : 1 + 0.12 * Math.sin(now / 150)); }
      else ring.visible = false;
      if (now - lastTouch > 8000) {
        if (spotOn) { goalT.copy(spotPos); goalP.copy(goalT).add(home.off.clone().multiplyScalar(0.38)); }
        else if (holding) { goalT.copy(cellP(fe!.cell_id)); goalP.copy(goalT).add(home.off.clone().multiplyScalar(0.42)); }
        else { goalT.copy(home.target); goalP.copy(home.target).add(home.off); }
        const a = reduce ? 1 : flying < 1 ? 0.07 : 0.04; flying = Math.min(1, flying + 0.01);
        controls.target.lerp(goalT, a); camera.position.lerp(goalP, a);
      }
      controls.update();
      const near = !analysisOn && curMode !== 'outside' && controls.getDistance() < 16;
      crowd.update(time, s.playing && !reduce, selIdx, false, near ? camera : null, reduce);
      renderer.render(scene, camera);

      const b = bubble.current;
      if (b) {
        if (fe && holding) {
          const v = cellP(fe.cell_id).add(new THREE.Vector3(0, 3, 0)).project(camera);
          b.style.display = 'block';
          b.style.left = `${Math.min(80, Math.max(20, (v.x * 0.5 + 0.5) * 100))}%`;
          b.style.top = `${Math.max(12, (-v.y * 0.5 + 0.5) * 100 - 6)}%`;
          b.textContent = t.bubble(placeName(r, L2, fe.cell_id, t, lang), fe.group_a, fe.group_b, fe.people);
        } else b.style.display = 'none';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); crowd.dispose(); ctl.current = null;
      window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', onBlur);
      scene.traverse(o => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        ms.forEach(x => { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); });
      });
      Object.values(tx).forEach(x => x.dispose()); envTex.dispose(); pmrem.dispose();
      renderer.dispose(); renderer.forceContextLoss(); el.removeChild(renderer.domElement);
    };
  }, [result, lang, colorBy, roomNames]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { ctl.current?.setMode(mode); }, [mode, result, lang, colorBy, roomNames]);
  useEffect(() => { ctl.current?.setAnalysis(analysis); }, [analysis, result, lang, colorBy, roomNames]);

  return (
    <div className="map-wrap scene3d">
      <div ref={host} className="scene-host" />
      <div ref={bubble} className="bubble" style={{ display: 'none' }} />
      <div className="view-modes" role="group" aria-label={t.view3d}>
        <button aria-pressed={mode === 'outside'} onClick={() => setMode('outside')}>{t.vOutside}</button>
        <button aria-pressed={mode === 'cut'} onClick={() => setMode('cut')}>{t.vCut}</button>
        {floors.map(f => <button key={f} aria-pressed={mode === f} onClick={() => setMode(f)}>{t.floor(f)}</button>)}
        <span className="vm-sep" />
        <button className="vm-ana" aria-pressed={analysis} onClick={() => setAnalysis(a => !a)} title={t.vAnalysisHint}>{t.vAnalysis}</button>
      </div>
      <p className="hint3d">{t.hintShort}</p>
    </div>
  );
}

export default Scene3D;
