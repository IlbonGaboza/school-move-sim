// 학교 주변: 하늘, 잔디, 운동장(트랙), 가로수. 건물 크기에 맞춰 자동으로 놓는다.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Plan } from './building';
import { TEX_M, type Textures } from './textures';
import { theme } from './theme';

export function buildSite(plan: Plan, tx: Textures, sunDir: THREE.Vector3) {
  const g = new THREE.Group();
  const cx = (plan.min.x + plan.max.x) / 2, w = plan.max.x - plan.min.x;
  const front = plan.max.z + 8, y0 = plan.floorY(plan.floors[0]) - 0.32;

  // 하늘
  const sky = new Sky(); sky.scale.setScalar(4000);
  const u = sky.material.uniforms;
  u.turbidity.value = 2.2; u.rayleigh.value = 2.4; u.mieCoefficient.value = 0.003; u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(sunDir).multiplyScalar(100);
  g.add(sky);

  // 잔디 땅
  const grass = tx.grass.clone(); grass.needsUpdate = true; grass.repeat.set(1600 / TEX_M.grass, 1600 / TEX_M.grass);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, y0 - 0.02, (plan.min.z + plan.max.z) / 2 + 30); ground.receiveShadow = true;
  g.add(ground);

  // 건물 둘레 포장과 앞마당 흙
  const pave = tx.concrete.clone(); pave.needsUpdate = true; pave.repeat.set((w + 16) / 4, (plan.max.z - plan.min.z + 16) / 4);
  const ap = new THREE.Mesh(new THREE.PlaneGeometry(w + 16, plan.max.z - plan.min.z + 16), new THREE.MeshStandardMaterial({ map: pave, color: 0xdedbd4, roughness: 0.95 }));
  ap.rotation.x = -Math.PI / 2; ap.position.set(cx, y0, (plan.min.z + plan.max.z) / 2); ap.receiveShadow = true; g.add(ap);

  // 운동장: 흙 마당 + 트랙 + 가운데 잔디
  const straight = Math.min(80, Math.max(40, w * 0.8)), rIn = 18, lanes = 6, lane = 1.22, rOut = rIn + lanes * lane;
  const tz = front + rOut + 6;
  const yard = tx.yard.clone(); yard.needsUpdate = true; yard.repeat.set((straight + rOut * 2 + 20) / TEX_M.yard, (rOut * 2 + 16) / TEX_M.yard);
  const ym = new THREE.Mesh(new THREE.PlaneGeometry(straight + rOut * 2 + 20, rOut * 2 + 16), new THREE.MeshStandardMaterial({ map: yard, roughness: 1 }));
  ym.rotation.x = -Math.PI / 2; ym.position.set(cx, y0 + 0.01, tz); ym.receiveShadow = true; g.add(ym);
  const stadium = (r: number) => {
    const s = new THREE.Shape(), h = straight / 2;
    s.moveTo(-h, -r); s.lineTo(h, -r); s.absarc(h, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-h, r); s.absarc(-h, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    return s;
  };
  const ring = stadium(rOut); ring.holes.push(new THREE.Path(stadium(rIn).getPoints(64).reverse()));
  const track = new THREE.Mesh(new THREE.ShapeGeometry(ring, 48), new THREE.MeshStandardMaterial({ color: theme.colors.track, roughness: 0.9 }));
  track.rotation.x = -Math.PI / 2; track.position.set(cx, y0 + 0.03, tz); track.receiveShadow = true; g.add(track);
  const field = new THREE.Mesh(new THREE.ShapeGeometry(stadium(rIn - 0.4), 48), new THREE.MeshStandardMaterial({ map: (() => { const t = tx.grass.clone(); t.needsUpdate = true; t.repeat.set(12, 6); return t; })(), color: 0xc9e6b0, roughness: 1 }));
  field.rotation.x = -Math.PI / 2; field.position.set(cx, y0 + 0.03, tz); field.receiveShadow = true; g.add(field);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (let k = 1; k < lanes; k++) {
    const pts = stadium(rIn + k * lane).getPoints(80).map(p => new THREE.Vector3(p.x + cx, y0 + 0.05, -p.y + tz));
    g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  }
  const circle = new THREE.Mesh(new THREE.RingGeometry(5.8, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  circle.rotation.x = -Math.PI / 2; circle.position.set(cx, y0 + 0.05, tz); g.add(circle);

  // 가로수 (느티나무 느낌): 줄기 + 잎 덩어리 몇 개. 인스턴싱
  const trunk = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 7).translate(0, 1.6, 0);
  const blobs: THREE.BufferGeometry[] = [];
  const rnd = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let k = 0; k < 6; k++) {
    const b = mergeVertices(new THREE.IcosahedronGeometry(1.5 + rnd() * 0.7, 3).deleteAttribute('uv').deleteAttribute('normal'));
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) { const s = 0.85 + rnd() * 0.3; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.85, p.getZ(i) * s); }
    b.computeVertexNormals();
    const a = (k / 6) * Math.PI * 2;
    blobs.push(b.translate(Math.cos(a) * 1.4, 4.2 + rnd() * 1.2 + (k % 2) * 0.6, Math.sin(a) * 1.4));
  }
  const top = mergeVertices(new THREE.IcosahedronGeometry(1.9, 3).deleteAttribute('uv').deleteAttribute('normal')); top.computeVertexNormals();
  blobs.push(top.translate(0, 5.6, 0));
  const leaves = mergeGeometries(blobs);
  const spots: [number, number, number][] = [];
  const along = (z: number, x0: number, x1: number, step: number) => { for (let x = x0; x <= x1; x += step) spots.push([x + (rnd() - 0.5) * 2, z + (rnd() - 0.5) * 2, 0.8 + rnd() * 0.45]); };
  along(plan.min.z - 12, plan.min.x - 10, plan.max.x + 10, 9);
  along(front - 1, plan.min.x - 6, plan.max.x + 6, 11);
  along(tz + rOut + 9, cx - straight / 2 - rOut, cx + straight / 2 + rOut, 10);
  for (let z = plan.min.z - 6; z <= tz + rOut; z += 10) { spots.push([plan.min.x - 14 + rnd() * 3, z, 0.9 + rnd() * 0.4]); spots.push([plan.max.x + 14 + rnd() * 3, z, 0.9 + rnd() * 0.4]); }
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x6d5442, roughness: 1 }), spots.length);
  const lm = new THREE.InstancedMesh(leaves, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), spots.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
  const greens = [0x4f8f3e, 0x5d9b45, 0x6aa84f, 0x46803a].map(c => new THREE.Color(c));
  spots.forEach(([x, z, s], i) => {
    M.compose(new THREE.Vector3(x, y0, z), Q.setFromEuler(E.set(0, rnd() * 6.28, 0)), S.set(s, s * (0.9 + rnd() * 0.25), s));
    tm.setMatrixAt(i, M); lm.setMatrixAt(i, M); lm.setColorAt(i, greens[i % greens.length].clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
  });
  tm.castShadow = lm.castShadow = true; lm.receiveShadow = true;
  g.add(tm, lm);
  return g;
}
