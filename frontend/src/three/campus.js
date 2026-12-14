import * as THREE from 'three';
import { kagakuSite, kagakuWing } from './kagakuCampus';
import { campusSurfaces } from './surfaces';

const silver = 0x9eaaae;
const concrete = 0xeeeae3, steel = 0x344352, oak = 0xffc990, plaster = 0xf1eee7;
const brick = 0xffeada, grass = 0x88bf77, glass = 0x8caabb;
const finishes = new Map([
  [brick, 'red_brick_03'], [oak, 'brown_planks_03'], [grass, 'leafy_grass'],
  [concrete, 'concrete_floor_02'], [glass, 'glass']
]);

export function buildCampus(scene, building, point, bounds, renderer, tokyo) {
  const cube = new THREE.BoxGeometry();
  const tree = new THREE.PlaneGeometry();
  const surfaces = campusSurfaces(scene, renderer);
  const batches = new Map();
  const transform = new THREE.Object3D();
  let level = null, wing = 0;
  function block(p, w, h, d, color, yaw = 0, shape = cube) {
    const kind = shape === tree ? 'zelkova' : finishes.get(color);
    const high = tokyo && level !== null && p.y + h / 2 > decks.get(level).min.y + 2.65;
    const key = [level, wing, kind, high].join('/');
    if (!batches.has(key)) batches.set(key, { level, wing, shape, kind, high, parts: [] });
    transform.position.copy(p);
    transform.rotation.y = yaw;
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    batches.get(key).parts.push([transform.matrix.clone(), new THREE.Color(color)]);
  }

  const { nodes, edges } = building;
  const byId = new Map(nodes.map(n => [n.id, n]));
  const live = new Set(edges.flatMap(e => [e.a, e.b]));
  const halls = new Map();
  for (const n of nodes) {
    if (n.type !== 'corridor') continue;
    if (!halls.has(n.floor)) halls.set(n.floor, new THREE.Box3());
    halls.get(n.floor).expandByPoint(point(n.id));
  }
  const decks = new Map();
  const entrances = new Map();
  for (const { a, b } of edges) {
    for (const [id, other] of [[a, b], [b, a]]) {
      if (byId.get(id).type !== 'corridor' || ['stairs', 'corridor'].includes(byId.get(other).type)) continue;
      if (!entrances.has(id)) entrances.set(id, new Set());
      entrances.get(id).add(Math.sign(point(other).z - point(id).z));
    }
  }
  const heights = [...new Set(nodes.map(n => point(n.id).y))].sort((a, b) => a - b);
  const story = new Map(heights.map((h, i) => [h, (heights[i + 1] - h) || (h - heights[i - 1]) || 4]));
  for (const n of nodes) {
    const p = point(n.id);
    level = n.floor;
    if (!decks.has(level)) decks.set(level, new THREE.Box3());
    decks.get(level).expandByPoint(p);
    if (tokyo && n.type !== 'stairs') {
      const handled = kagakuWing(n, p, story.get(p.y), block, glass, concrete);
      if (handled) continue;
    }
    if (n.type === 'corridor') {
      const height = story.get(p.y);
      const hall = halls.get(level);
      const width = Math.min(10, hall.max.x - hall.min.x);
      if (!width) continue;
      for (const sign of [-1, 1]) {
        const wall = (x, y, z, w, h, d, color) =>
          block(new THREE.Vector3(p.x + x, p.y + y, p.z + sign * z), w, h, d, color);
        wall(-width / 2 + .22, height / 2, 2.12, .44, height, .48, concrete);
        wall(0, height - .22, 2.12, width, .44, .45, concrete);
        wall(0, height - .47, 2.12, width, .07, .46, steel);
        wing = sign;
        if (!entrances.get(n.id)?.has(sign)) {
          wall(0, .59, 2.23, width, 1.18, .25, tokyo ? concrete : brick);
          wall(0, height - .75, 2.23, width, .65, .25, tokyo ? concrete : brick);
          wall(0, 1.18, 2.23, width, .09, .44, plaster);
          wall(0, height / 2, 2.23, width, height - 2, .09, glass);
          for (let i = -4; i <= 4; i++) {
            wall(i * width / 9, height / 2, 2.23, i % 3 ? .081 : .25, height - 2, .26, plaster);
          }
          wall(0, height - 1.57, 2.23, width, .07, .25, plaster);
          for (let i = -3; i <= 3; i++) {
            const x = i * .55;
            wall(x, .57, 1.92, .54, 1.14, .36, 0x8aa8a7);
            wall(x, .87, 1.72, .27, .075, .06, steel);
            wall(x + .19, .5, 1.72, .045, .16, .05, steel);
          }
        }
        wing = 0;
      }
      continue;
    }
    if (n.type === 'stairs') {
      const h = story.get(p.y);
      const side = p.x < (halls.get(level)?.min.x ?? p.x) ? -1 : 1;
      block(new THREE.Vector3(p.x + side * 2, p.y + h / 2, p.z), .32, h, 4.9, tokyo ? concrete : brick);
      block(new THREE.Vector3(p.x + side * 2, p.y + h - .16, p.z), .48, .32, 5, plaster);
      for (const sign of [-1, 1]) {
        wing = sign;
        const z = p.z + sign * 2.36;
        block(new THREE.Vector3(p.x, p.y + h / 2, z), 4.1, h, .23, tokyo ? concrete : brick);
        block(new THREE.Vector3(p.x, p.y + h / 2, z), 2.42, h - .38, .3, plaster);
        for (const dx of [-.75, 0, .75]) {
          block(new THREE.Vector3(p.x + dx, p.y + h / 2, z), .65, h - .65, .34, glass);
        }
      }
      wing = 0;
      block(p.clone().setY(p.y - .1), 4.2, .23, 4.3, concrete);
      block(p.clone().setY(p.y + .03), 3.9, .05, .42, live.has(n.id) ? 0xffaf22 : steel);
      continue;
    }
    const hall = halls.get(level)?.getCenter(new THREE.Vector3());
    const side = (tokyo && n.id.startsWith('KST-S')) || (hall && p.z > hall.z) ? 1 : -1;
    wing = side;
    const scaleY = story.get(p.y) / 4;
    const room = (x, y, z, w, h, d, color) =>
      block(new THREE.Vector3(p.x + x, p.y + y * scaleY, p.z + side * z), w, h * scaleY, d, color);
    room(0, -.14, 0, 9.8, .28, 8.2, concrete);
    room(0, .012, 0, 9.5, .025, 8, n.type === 'classroom' ? oak : 0xb2c9c3);
    for (let i = -4; i <= 4; i++) room(i, .03, 0, .018, .01, 8, 0xb9976b);
    room(0, .53, 4, 9.8, 1.06, .26, tokyo ? concrete : brick);
    room(0, 3.49, 4, 9.8, .81, .26, tokyo ? concrete : brick);
    room(0, 1.04, 4, 9.8, .09, .45, plaster);
    room(0, 2.02, 4, 9.5, 1.97, .08, glass);
    for (let i = -4; i <= 4; i++) {
      room(i * 1.17, 2.04, 4, i % 4 ? .075 : .28, 2.1, .27, plaster);
    }
    room(0, 2.59, 4, 9.6, .08, .19, plaster);
    room(0, 3.89, 0, 9.95, .2, 8.5, concrete);
    if (!tokyo || n.id.startsWith('KST-N') && level === 4 || level === 5 || level === 6)
      room(0, 3.99, 0, 9.72, .04, 8.25, 0x78908b);
    if (tokyo) {
      room(0, 3.23, 4.57, 10, .12, 1.32, silver);
      room(0, .98, 4.2, 10, .12, .45, silver);
      for (const sign of [-1, 1]) {
        room(sign * 4.85, 1.94, 4.18, .31, 3.88, .54, plaster);
        room(sign * 4.54, 2, 4.31, .09, 4, .09, steel);
      }
      if (n.floor === 6) room(0, 4.2, 0, 11, .24, 10, steel);
    }
    if (p.y === bounds.max.y) {
      for (const sign of [-1, 1]) {
        room(0, 4.19, sign * 4.1, 9.9, .38, .17, concrete);
        room(sign * 4.86, 4.19, 0, .16, .38, 8.2, concrete);
        room(sign * 1.14, 4.49, 1.8, 1.85, .87, 1.1, 0xc0c5c1);
        for (let k = 0; k < 5; k++) room(sign * 1.14, 4.25 + k * .12, 1.8, 1.57, .063, 1.12, steel);
      }
    }
    if (tokyo ? n.id === 'KST-S3-1' : p.y === bounds.min.y && n.type === 'special') {
      room(0, 1.36, 4.18, 4.73, 2.72, .17, steel);
      for (const sign of [-1, 1]) {
        room(sign * .56, 1.26, 4.28, 1.04, 2.42, .08, glass);
        room(sign * 1.71, 1.26, 4.28, 1.03, 2.42, .08, glass);
        room(sign * .14, 1.17, 4.38, .055, .6, .06, plaster);
        room(sign * 2.74, 1.42, 6.21, .26, 2.94, .26, plaster);
      }
      room(0, 2.93, 5.36, 6.38, .24, 3.02, steel);
      room(0, 3.1, 5.36, 6.53, .12, 3.15, plaster);
      for (let i = 0; i < 3; i++) room(0, -.32 + i * .13, 5.46 - i * .21, 6.29, .135, 3.1 - i * .42, concrete);
    }
    for (const sign of [-1, 1]) {
      room(sign * 4.78, 1.88, 0, .16, 3.76, 8, tokyo ? concrete : brick);
      room(sign * 4.67, 1.88, 0, .09, 3.76, 8, plaster);
      room(sign * 4.65, .49, 0, .12, .98, 8, 0xa1bba9);
      room(sign * 4.62, 1.96, -3.95, .36, 3.92, .44, concrete);
      room(sign * 3.62, 1.18, -3.89, 1.26, 2.36, .13, oak);
      room(sign * 3.62, 1.67, -3.89, .88, .87, .15, glass);
      room(sign * 3.23, 1, -3.89, .14, .07, .23, steel);
      for (const z of [-2, 0, 2]) room(sign * 2, 3.68, z, 1.7, .09, .28, 0xfffef4);
    }
    room(0, 3.32, -3.95, 9.6, .94, .2, plaster);
    room(0, 1.48, 3.74, 4.95, 1.58, .17, 0x22594e);
    room(0, .7, 3.63, 5.12, .09, .3, oak);
    room(0, .53, 2.63, 1.42, 1.03, .68, oak);
    if (tokyo && n.type === 'special') {
      if (n.id.startsWith('KST-N') || level === 5) {
        for (const x of [-2.5, 0, 2.5]) for (const z of [-1.6, 1]) {
          room(x, .48, z, 1.65, .93, 1.15, silver);
          room(x, .98, z, 1.8, .1, 1.26, steel);
          room(x, 1.24, z, .58, .44, .19, 0x33414a);
        }
      } else if (n.id === 'KST-S0-2') {
        for (const x of [-3, -1, 1, 3]) {
          room(x, .95, 0, .61, 1.9, 5.4, oak);
          for (let i = 0; i < 5; i++) room(x, .2 + i * .35, 0, .68, .27, 5, 0x758a83);
        }
      }
      wing = 0;
      continue;
    }
    for (const x of [-3.45, -2.15, -.85, .85, 2.15, 3.45]) {
      for (const z of [-2.45, -1.19, .07, 1.33]) {
        room(x, .76, z, .94, .08, .58, oak);
        for (const dx of [-.36, .36]) room(x + dx, .38, z, .047, .75, .36, steel);
        room(x, .44, z - .46, .48, .08, .46, 0x586e76);
        room(x, .65, z - .69, .48, .5, .055, 0x586e76);
      }
    }
    wing = 0;
  }

  for (const e of edges) {
    const a = point(e.a), b = point(e.b);
    level = byId.get(e.a).floor;
    const yaw = Math.atan2(a.z - b.z, b.x - a.x);
    const length = a.distanceTo(b);
    if (a.y === b.y) {
      const p = a.clone().lerp(b, .5);
      if (tokyo && (e.a.includes('GYM') || e.b.includes('GYM'))) continue;
      if (tokyo && (byId.get(e.b).type === 'classroom' || byId.get(e.b).type === 'special')) continue;
      block(p.clone().setY(p.y - .15), length + .05, .3, 4.5, concrete, yaw);
      if (byId.get(e.a).type !== 'corridor' || byId.get(e.b).type !== 'corridor') continue;
      if (!tokyo || a.z !== b.z)
        block(p.clone().setY(p.y + story.get(p.y) - .12), length, .2, 4.5, 0x879a94, yaw);
      for (let i = 0; i < Math.ceil(length); i++) {
        block(a.clone().lerp(b, i / Math.ceil(length)).setY(a.y + .008), .018, .018, 4.45, 0xb6b1a6, yaw);
      }
      for (const sign of [-1, 1]) {
        const offset = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(2.14 * sign);
        block(p.clone().add(offset).setY(p.y - .13), length, .18, .15, steel, yaw);
        block(p.clone().add(offset).setY(p.y + .016), length, .025, .15, 0x508f89, yaw);
      }
    } else {
      const steps = Math.ceil(Math.abs(b.y - a.y) / .2);
      const vertical = a.x === b.x && a.z === b.z;
      for (let i = 0; i < steps; i++) {
        const f = (i + .5) / steps;
        const p = a.clone().lerp(b, f);
        if (vertical) {
          p.x += f < .5 ? -.91 : .91;
          p.z += (Math.abs(2 * f - 1) - .5) * 3.6;
        }
        const angle = vertical ? Math.PI / 2 : yaw;
        const run = vertical ? .39 : length / steps;
        block(p, run, .19, 1.82, concrete, angle);
        p.x += Math.sin(angle) * (f < .5 ? -.84 : .84);
        p.z += Math.cos(angle) * (f < .5 ? -.84 : .84);
        if (i % 2 === 0) block(p.clone().setY(p.y + .46), .05, .94, .05, steel);
        block(p.clone().setY(p.y + .96), run + .04, .11, .1, 0xe69326, angle);
      }
    }
  }

  level = null;
  if (tokyo) {
    kagakuSite(bounds, point, block, glass, concrete, tree);
  } else {
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const ground = bounds.min.y - .44;
    const yard = (x, z, y = 0) => new THREE.Vector3(center.x + x, ground + y, center.z + z);
    const width = size.x + 20, depth = size.z + 17;
    block(yard(0, 0, -.32), width * 5, .5, depth * 8, grass);
    block(yard(0, 0), width, .12, depth, concrete);
    block(yard(0, depth / 2 + 13), width, .1, 24, 0x994f3c);
    for (let i = 0; i <= 5; i++) block(yard(0, depth / 2 + 1 + i * 1.22, .06), width, .02, .08, plaster);
    block(yard(0, depth / 2 + 29, .06), width - 12, .02, 42, grass);
    block(yard(0, depth / 2 + 8.5, .1), width - 15, .02, .14, plaster);
    block(yard(0, depth / 2 + 29, .1), .14, .02, 41, plaster);
    const circle = new THREE.Mesh(new THREE.RingGeometry(6.9, 7.04, 80),
      new THREE.MeshLambertMaterial({ color: plaster }));
    circle.rotation.x = -Math.PI / 2;
    circle.position.copy(yard(0, depth / 2 + 29, .105));
    scene.add(circle);
    function plant(x, z, h, phase) {
      const p = yard(x, z, h / 2);
      const tint = [0xb2c3b0, 0xdac899, 0x849c95, 0xd5e4d3][phase % 4];
      block(p, h * (.83 + .16 * Math.sin(phase * 7)), h, 1, tint, .18, tree);
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 13; i++) {
        if (i === 6) continue;
        const x = (i / 12 - .5) * width;
        const z = sign * (depth / 2 - 1.8);
        block(yard(x, z, .08), 3.52, .12, 2.83, concrete);
        block(yard(x, z, .14), 3.27, .08, 2.58, grass);
        plant(x, z, 5.7 + Math.sin(i * 15) * .91, i);
        if (i % 2 === 0 && i < 12) {
          const mid = x + width / 24;
          for (const dx of [-.83, .83]) block(yard(mid + dx, z, .33), .11, .55, .56, steel);
          for (let j = 0; j < 4; j++) block(yard(mid, z - .24 + j * .16, .61), 2.12, .09, .14, oak);
          block(yard(mid, z - sign * .28, .88), 2.12, .39, .09, oak);
        }
      }
    }
    for (let i = 0; i < 220; i++) {
      const angle = i * 2.4;
      const radius = Math.max(width, depth) * (1.3 + .12 * Math.cos(i * 17));
      plant(Math.cos(angle) * radius, Math.sin(angle) * radius, 12 + 5 * Math.sin(i * 7), i);
    }
  }

  for (const batch of batches.values()) {
    const material = surfaces.material(batch.kind);
    const mesh = new THREE.InstancedMesh(batch.shape, material, batch.parts.length);
    batch.parts.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    batch.mesh = mesh;
    batch.parts.length = 0;
  }
  function cutaway(camera, target, floor, exterior) {
    for (const { mesh, wing, level, high } of batches.values()) {
      mesh.visible = level === null || floor === null || (level === floor && !high);
      const near = !exterior && !(tokyo && floor !== null) && wing * (camera.position.z - target.z) > 0;
      const mat = mesh.material;
      if (mat.transparent === near) continue;
      mat.transparent = near;
      mat.opacity = near ? .015 : 1;
      mat.depthWrite = !near;
      mesh.castShadow = !near;
      mat.needsUpdate = true;
    }
  }
  return { decks, cutaway, surfaces };
}
