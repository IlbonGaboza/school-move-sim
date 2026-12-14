import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { groupColors, interpolatePositions, nodeLabel } from '../lib/geometry';
import { buildCampus } from './campus';
import { createWalkers, walkerLimit } from './walkers';
import { bakery } from './bakery';
import { isKagaku, shopId } from '../lib/kagaku';
import { DICT } from '../i18n';
import { encountersOf, useStore } from '../store';

const mix = (a, b, f) => a.clone().lerp(b, f);

export function createScene(canvas, context, result) {
  const { floors, nodes, edges, cells } = result.building;
  const tokyo = isKagaku(result);
  const heights = new Map(floors.filter(f => f.height_m?.trim() && Number.isFinite(+f.height_m))
    .map(f => [+f.floor_id, +f.height_m]));
  // Blender X/Y/Z → glTF +Y up, metres. Missing floor metadata uses the sample spacing.
  const toWorld = ({ x, y, floor }) => new THREE.Vector3(x, heights.get(floor) ?? (floor - 1) * 4, -y);
  const points = new Map(nodes.map(n => [n.id, toWorld(n)]));
  const point = id => points.get(id);
  const bounds = new THREE.Box3().setFromPoints([...points.values()]);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.hypot(size.x, size.z) + 14;
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const camera = new THREE.PerspectiveCamera(30, 1, .1, (span + size.y) * 8);
  const distance = (span + size.y) * (tokyo ? 1.22 : .88);
  const direction = tokyo ? new THREE.Vector3(-.64, .64, 1) : new THREE.Vector3(.36, .225, 1);
  camera.position.copy(center).addScaledVector(direction.normalize(), distance);
  scene.background = new THREE.Color(0xd2e6f1);
  scene.fog = new THREE.Fog(0xb8cad4, distance * 1.12, distance * 3.1);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(center);
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = .24;
  controls.minDistance = 3;
  controls.maxDistance = distance * 1.55;
  controls.maxPolarAngle = Math.PI * .47;
  let manual = false;
  controls.addEventListener('start', () => { manual = true; controls.autoRotate = false; });
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const view = Math.max(span / camera.aspect, tokyo ? size.y + size.z + 36 : size.y + 17);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(view / (2 * distance)));
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);

  const cube = new THREE.BoxGeometry();
  const sun = new THREE.DirectionalLight(0xffe2bb, 3.35);
  sun.position.copy(center).add(new THREE.Vector3(-49, 39, 37));
  sun.target.position.copy(center);
  const ambient = new THREE.HemisphereLight(0xd4e6ff, 0xc0b6b2, 1.35);
  scene.add(sun, sun.target, ambient);
  const extent = span * .63;
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, far: 180 });
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.normalBias = .045;
  sun.castShadow = renderer.shadowMap.enabled = !matchMedia('(pointer: coarse)').matches;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const { decks, cutaway, surfaces } = buildCampus(scene, result.building, point, bounds, renderer, tokyo);
  const elevations = [...decks.values()].map(d => d.min.y).sort((a, b) => a - b);
  const stall = tokyo && point(shopId) && bakery(point(shopId), surfaces);
  if (stall) scene.add(stall);
  let overview;
  let floor = null, lastSide, exterior = false;
  function box(p, w, h, d, color, opacity) {
    const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false
    }));
    mesh.position.copy(p);
    mesh.scale.set(w, h, d);
    scene.add(mesh);
    return mesh;
  }

  const labels = [];
  function label(position, name, level) {
    const el = document.createElement('span');
    canvas.parentElement.append(el);
    labels.push({ position, name, el, level });
  }
  for (const [floor, deck] of decks) {
    label(new THREE.Vector3(deck.min.x - 3, deck.min.y + 1.6, tokyo ? bounds.max.z : deck.getCenter(new THREE.Vector3()).z),
      lang => DICT[lang].floor(floor), floor);
  }
  for (const n of nodes) if (n.type === 'special' || (tokyo && n.type === 'classroom'))
    label(point(n.id), lang => n.type === 'classroom' ? nodeLabel(n, lang).split(' ')[0] : nodeLabel(n, lang), n.floor);
  const byId = new Map(edges.map(e => [e.id, e]));
  const heat = new Map();
  const events = result.events[result.run.config.merge_mode];
  for (const { cell_id: id } of events) {
    if (heat.has(id)) continue;
    const [edge, k] = cells[id], e = byId.get(edge);
    const a = point(e.a), b = point(e.b);
    const p = mix(a, b, (k + .5) / e.n);
    const tile = box(p, a.y === b.y ? a.distanceTo(b) / e.n : 3.4, .32, 3, 0xff210d, .78);
    tile.rotation.y = Math.atan2(a.z - b.z, b.x - a.x);
    const bar = box(p, .78, 1, .78, 0xf32a18, .65);
    tile.renderOrder = bar.renderOrder = 2;
    heat.set(id, { level: cells[id][2], p, tile, bar, count: 0 });
  }

  const colors = groupColors(result.groups.map(g => g.id)).map(c => new THREE.Color(c));
  const total = result.groups.reduce((sum, g) => sum + g.size, 0);
  const individual = total <= 5000;
  const fallback = new THREE.LatheGeometry([
    [0, -.62], [.16, -.62], [.2, .12], [.08, .23], [.18, .36], [.15, .54], [0, .62]
  ].map(([x, y]) => new THREE.Vector2(x, y)), 8).translate(0, .62, 0);
  const students = new THREE.InstancedMesh(fallback,
    new THREE.MeshBasicMaterial(), individual ? total : result.groups.length);
  students.frustumCulled = false;
  scene.add(students);
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ctx = shade.getContext('2d');
  const fade = ctx.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0,'#221914');
  fade.addColorStop(.45,'#22191488');
  fade.addColorStop(1,'#22191400');
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,64,64);
  const footprints = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, opacity: .42, depthWrite: false }),
    students.count + 2 * walkerLimit);
  footprints.renderOrder = 1;
  footprints.frustumCulled = false;
  scene.add(footprints);
  let disposed = false;
  const walkTime = { value: 0 };
  const phases = new THREE.InstancedBufferAttribute(new Float32Array(students.count), 1);
  const walkers = createWalkers(scene, students, renderer, footprints);
  let standardStudent, closeStudent, standardFabric, closeFabric, requestedStudent = false;
  function updateStudentDetail() {
    if (!standardStudent || !standardStudent.attributes.color) return;
    const near = students.count > 0 && students.count <= 128 && controls.getDistance() < 12;
    if (near && !requestedStudent) {
      requestedStudent = true;
      new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/student-detail.glb').then(({ scene: model }) => {
        const mesh = model.getObjectByProperty('isMesh', true);
        if (!mesh) throw new Error('Missing uniform mesh');
        mesh.material.dispose();
        if (disposed || !mesh.geometry.attributes.color) {
          mesh.geometry.dispose();
          return;
        }
        closeStudent = mesh.geometry;
        closeStudent.setAttribute('phaseOffset', phases);
        closeStudent.setAttribute('hasWalker', walkers.hidden);
        closeFabric = new THREE.MeshStandardMaterial({
          vertexColors: true, roughness: .78, envMap: surfaces.environment(), envMapIntensity: .52
        });
        closeFabric.onBeforeCompile = shader => {
          standardFabric.onBeforeCompile(shader);
          shader.vertexShader = 'varying vec3 garment;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            garment = position;
          `);
          shader.fragmentShader = 'varying vec3 garment;\n' + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
            #include <roughnessmap_fragment>
            bool hair = garment.y > 1.34 && diffuseColor.r < .07;
            roughnessFactor = hair ? .44 : garment.y < .105 ? .36 : .79;
            if (garment.y > .12 && garment.y < 1.32 && diffuseColor.r < .5) {
              float crease = sin(garment.y * 93. + garment.x * 23. + sin(garment.z * 37.));
              float fold = exp(-abs(garment.y-.45)*15.) + exp(-abs(garment.y-.85)*22.);
              diffuseColor.rgb *= 1.12 + .18 * crease * fold;
            }
          `);
        };
      }).catch(error => console.warn('Using standard student', error));
    }
    const geometry = near && closeStudent ? closeStudent : standardStudent;
    if (students.geometry !== geometry) {
      students.geometry = geometry;
      students.material = geometry === closeStudent ? closeFabric : standardFabric;
      renderer.shadowMap.needsUpdate = true;
    }
  }
  if (individual) {
    new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/student.glb').then(({ scene: model }) => {
      const mesh = model.getObjectByProperty('isMesh', true);
      if (!mesh) throw new Error('Missing student mesh');
      mesh.material.dispose();
      if (disposed) { mesh.geometry.dispose(); return; }
      students.geometry.dispose();
      students.material.dispose();
      standardStudent = students.geometry = mesh.geometry;
      students.geometry.setAttribute('phaseOffset', phases);
      students.geometry.setAttribute('hasWalker', walkers.hidden);
      standardFabric = students.material = new THREE.MeshLambertMaterial({ vertexColors: !!mesh.geometry.attributes.color });
      if (students.material.vertexColors) {
        const walk = shader => {
          shader.uniforms.walkTime = walkTime;
          shader.vertexShader = 'attribute float hasWalker; uniform float walkTime; attribute float phaseOffset;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            if (hasWalker > .5) { gl_Position = vec4(2.,2.,2.,1.); return; }
            float phase = walkTime * 5.9 + phaseOffset;
            float stride = sin(phase) * sign(position.x) * (.94 + .12 * cos(phaseOffset * 7.));
            float variation = sin(phaseOffset * 31.7);
            transformed.x *= 1.0 + .065 * variation;
            float sway = .045 * sin(phase) * smoothstep(.78, 1.24, position.y);
            transformed.xz = mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * transformed.xz;
            if (position.y > 1.34 && color.r < .05 && position.z < .045) {
              float curl = smoothstep(.18, .9, variation);
              transformed.y -= curl * max(0., 1.54 - position.y) * 1.16;
              transformed.z -= curl * .03;
            }
            if (position.y > 1.32) {
              float turn = .21 * sin(phaseOffset * 2.1) + .06 * sin(phase * .26);
              float tilt = .09 * cos(phaseOffset * 3.7) - .05;
              transformed.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * transformed.xz;
              vec2 pivot = vec2(1.34, 0.);
              transformed.yz = pivot + mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * (transformed.yz - pivot);
            }
            if (position.y < .73 && abs(position.x) < .17) {
              float swing = max(0., cos(phase) * sign(position.x));
              float knee = max(0., 1. - abs(position.y - .425) / .3);
              transformed.z += (.73 - position.y) * stride * .34 + .077 * swing * knee;
              transformed.y += swing * max(0., .54 - position.y) * .14;
            } else if (color.r > .55 && color.r < .9 && abs(position.x) > .12 && position.y < 1.24) {
              transformed.z -= (1.24 - position.y) * stride * .26;
            }
          `);
        };
        students.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, vertexColors: true });
        students.customDepthMaterial.onBeforeCompile = walk;
        students.material.onBeforeCompile = shader => {
          walk(shader);
          shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `
            #include <color_vertex>
            if (color.r < 0.9 || color.b < 0.8) {
              vColor.rgb = color.rgb;
              if (position.y > 1.3) vColor.rgb *= .92 + .22 * sin(phaseOffset * 4.);
            }
            else vColor.rgb = mix(vColor.rgb * .52, vec3(.035, .048, .07), .32 + .15 * sin(phaseOffset));
          `);
        };
      }
    }).catch(error => console.warn('Using fallback student geometry', error));
  }
  const marker = new THREE.Object3D();
  const route = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x095cff }));
  scene.add(route);
  let selected, lastTime;
  function update(time, group) {
    if (time === lastTime && selected === group) return;
    lastTime = time;
    if (overview) renderer.shadowMap.needsUpdate = true;
    walkTime.value = time;
    if (selected !== group) {
      selected = group;
      const path = result.groups.find(g => g.id === group)?.path;
      route.visible = !!path;
      route.geometry.dispose();
      route.geometry = new THREE.BufferGeometry().setFromPoints((path || []).map(point));
    }
    const positions = interpolatePositions(result, time, point, mix);
    const step = Math.min(result.frames.length - 1, Math.floor(time / result.time.dt + 1e-9));
    let index = 0;
    for (const [i, from, to] of result.frames[step]) {
      const p = positions.get(i);
      if (floor !== null) {
        const base = decks.get(floor).min.y;
        const ceiling = elevations.find(y => y > base) ?? Infinity;
        if (p.y < base || p.y >= ceiling) continue;
      }
      const g = result.groups[i];
      const a = point(from), b = point(to);
      marker.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      const count = individual ? g.size : 1;
      for (let j = 0; j < count; j++) {
        const angle = j * 2.4, radius = .43 * Math.sqrt(j);
        const phase = angle + i * 1.7;
        phases.setX(index, phase);
        walkers.cycles[index] = Math.max(0, time - g.dep) * g.speed;
        const bounce = individual ? .032 * Math.abs(Math.sin(time * 5.9 + phase)) : 0;
        marker.position.set(p.x + radius * Math.cos(angle), p.y + .047, p.z + radius * Math.sin(angle));
        marker.scale.set(.88, 1, 1.15);
        marker.updateMatrix();
        footprints.setMatrixAt(index, marker.matrix);
        marker.position.y = p.y + .028 + bounce;
        const scale = individual ? 1 : 4;
        marker.scale.set(scale, 1 + .065 * Math.sin(j * 31.7), scale).multiplyScalar(g.id === group ? 1.12 : 1);
        marker.updateMatrix();
        students.setMatrixAt(index, marker.matrix);
        students.setColorAt(index++, colors[i]);
      }
    }
    students.count = index;
    phases.needsUpdate = true;
    footprints.count = index;
    footprints.instanceMatrix.needsUpdate = true;
    students.instanceMatrix.needsUpdate = true;
    if (students.instanceColor) students.instanceColor.needsUpdate = true;
    for (const item of heat.values()) item.count = 0;
    for (const event of events) if (+event.time_start <= time) heat.get(event.cell_id).count++;
    for (const { level, p, tile, bar, count } of heat.values()) {
      tile.visible = bar.visible = !exterior && count > 0 && (floor === null || level === floor);
      if (overview) bar.visible = false;
      tile.scale.y = overview ? .19 : 1;
      tile.material.opacity = overview ? .38 : .78;
      bar.scale.y = count * 1.9;
      bar.position.y = p.y + bar.scale.y / 2;
    }
  }

  const encounters = encountersOf(result);
  function draw(seconds) {
    const { time, selectedGroup, focus, holdUntil, lang } = useStore.getState();
    update(time, selectedGroup);
    if (!manual) {
      const hit = holdUntil > 0 && encounters.find(e => e.encounter_id === focus);
      const target = hit && floor === null && !exterior && heat.get(hit.cell_id)?.p;
      const home = floor === null ? center : center.clone().setY(decks.get(floor).min.y + 1.5);
      const ease = 1 - Math.exp(-seconds * 6);
      const shift = (target || home).clone().sub(controls.target).multiplyScalar(ease);
      controls.target.add(shift);
      camera.position.add(shift);
      const offset = camera.position.clone().sub(controls.target);
      const pitch = tokyo ? (exterior ? .58 : floor === null ? .24 : .79) : (exterior ? .1 : .205);
      offset.y = THREE.MathUtils.lerp(offset.y, pitch * offset.length(), ease);
      offset.setLength(THREE.MathUtils.lerp(offset.length(), target ? distance * .32 : distance, ease));
      camera.position.copy(controls.target).add(offset);
    }
    controls.update(seconds);
    updateStudentDetail();
    walkers.draw(camera, time, phases, individual && !!standardStudent?.attributes.color && students.count > 0 && controls.getDistance() < 12);
    const side = Math.sign(camera.position.z - controls.target.z);
    if (side !== lastSide) {
      cutaway(camera, controls.target, floor, exterior);
      lastSide = side;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
    const placed = [];
    for (const { position, name, el, level } of labels) {
      const p = position.clone().project(camera);
      const x = (1 + p.x) * canvas.clientWidth / 2, y = (1 - p.y) * canvas.clientHeight / 2;
      el.hidden = !!overview || exterior || (tokyo && floor === null && position.x >= bounds.min.x) ||
        (floor !== null && level !== floor) || p.z > 1 || x < 24 || x > canvas.clientWidth - 24 || y < 14 || y > canvas.clientHeight - 35 ||
        placed.some(q => Math.abs(q.x - x) < (tokyo ? 44 : 62) && Math.abs(q.y - y) < 22);
      if (el.hidden) continue;
      placed.push({ x, y });
      const text = name(lang);
      if (el.textContent !== text) el.textContent = text;
      el.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%, -50%)';
    }
  }
  function dispose() {
    disposed = true;
    walkers.dispose();
    resize.disconnect();
    labels.forEach(({ el }) => el.remove());
    controls.dispose();
    const resources = new Set();
    if (standardStudent) resources.add(standardStudent);
    if (closeStudent) resources.add(closeStudent);
    if (standardFabric) resources.add(standardFabric);
    if (closeFabric) resources.add(closeFabric);
    students.customDepthMaterial?.dispose();
    scene.traverse(o => { if (o.geometry) resources.add(o.geometry); if (o.material) resources.add(o.material); if (o.material?.map) resources.add(o.material.map); });
    resources.forEach(resource => resource.dispose());
    scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    sun.shadow.dispose();
    surfaces.dispose();
    renderer.dispose();
  }
  const loading = new Set();
  function showCounter(close) {
    stall.getObjectByName('counterLight').visible = close;
    showDetail(close, 'display', 'proxy', 'bakery');
    showDetail(close, 'square', 'hallProxy', 'square');
  }
  function showDetail(close, name, fallback, file) {
    const proxy = stall.getObjectByName(fallback);
    const detail = stall.getObjectByName(name);
    proxy.visible = !close || !detail;
    if (detail) {
      detail.visible = close;
      return;
    }
    if (!close || loading.has(name)) return;
    loading.add(name);
    new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/props/' + file + '.glb').then(({ scene: model }) => {
      model.name = name;
      if (name === 'square') {
        model.position.y = .036;
        model.scale.y = .94;
      }
      model.traverse(mesh => {
        if (!mesh.isMesh) return;
        if (disposed) {
          mesh.geometry.dispose();
          mesh.material.map?.dispose();
          mesh.material.dispose();
          return;
        }
        if (name === 'square') {
          const original = mesh.material;
          if (original.map) {
            original.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            mesh.material = mesh.name === 'Passage'
              ? surfaces.terrazzo(original.map)
              : new THREE.MeshBasicMaterial({ map: original.map, color: 0xe2dfd9, toneMapped: false });
            if (mesh.name === 'Interior') {
              mesh.material.onBeforeCompile = shader => {
                shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
                  vec2 dx = vec2(0.000326,0.);
                  vec3 light = texture2D(map,vMapUv).rgb * .4;
                  light += .15 * (texture2D(map,vMapUv+dx).rgb + texture2D(map,vMapUv-dx).rgb
                    + texture2D(map,vMapUv+dx.yx).rgb + texture2D(map,vMapUv-dx.yx).rgb);
                  diffuseColor.rgb *= light;
                `);
              };
            }
            mesh.receiveShadow = mesh.name === 'Passage';
            original.dispose();
          } else if (original.name === 'Joinery') {
            mesh.material = surfaces.joinery(mesh.geometry);
            mesh.castShadow = mesh.receiveShadow = true;
            original.dispose();
          } else if (original.name === 'Brushed') {
            original.metalness = .64;
            original.roughness = .33;
            original.envMap = surfaces.environment();
          }
          return;
        }
        mesh.receiveShadow = true;
        mesh.castShadow = !mesh.material.transparent;
        if (mesh.material.name === 'Maple') {
          mesh.material.dispose();
          mesh.material = surfaces.joinery(mesh.geometry);
        }
        if (mesh.material.transparent || mesh.material.metalness > .4) {
          mesh.material.envMap = surfaces.environment();
          mesh.material.envMapIntensity = mesh.material.transparent ? 2.3 : .7;
        }
        if (mesh.material.transparent) {
          mesh.material.depthWrite = false;
          mesh.material.opacity = .13;
          mesh.material.roughness = .18;
        }
      });
      if (disposed) return;
      if (name === 'square') {
        const reflection = surfaces.floorReflection();
        if (reflection) model.add(reflection);
      }
      stall.add(model);
      model.visible = !!overview;
      proxy.visible = !model.visible;
      renderer.shadowMap.needsUpdate = true;
    }).catch(error => console.warn('Using fallback ' + file, error))
      .finally(() => { loading.delete(name); });
  }

  function setFloor(value) {
    exterior = value === 'exterior';
    lastSide = lastTime = undefined;
    if (stall) {
      const close = value === 'shop' || value === 'square';
      showCounter(close);
      sun.intensity = close ? 2.15 : 3.35;
      ambient.intensity = close ? 1.03 : 1.35;
      const radius = close ? 9 : extent;
      Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = close ? .009 : .045;
      sun.shadow.radius = close ? 4 : 1;
      sun.target.position.copy(close ? stall.position : center);
      sun.position.copy(sun.target.position).add(close ? new THREE.Vector3(-60, 26.4, 24.6) : new THREE.Vector3(-49, 39, 37));
      students.castShadow = close;
      students.receiveShadow = close;
      stall.visible = close || value === 1 || value === null || exterior;
      stall.getObjectByName('ceiling').visible = value !== 1;
    }
    const inside = value === 'square';
    camera.zoom = inside ? .52 : value === 'shop' ? .84 : 1;
    camera.updateProjectionMatrix();
    if ((value === 'shop' || inside) && stall) {
      overview ??= { position: camera.position.clone(), target: controls.target.clone(), manual, rotate: controls.autoRotate };
      floor = 1;
      manual = true;
      controls.autoRotate = false;
      if (inside) {
        controls.target.copy(stall.position).add(new THREE.Vector3(10, 1.53, -3.45));
        camera.position.copy(stall.position).add(new THREE.Vector3(3.35, 1.62, -5.25));
        return;
      }
      controls.target.copy(stall.position).add(new THREE.Vector3(1.22, 1.36, -.26));
      camera.position.copy(stall.position).add(new THREE.Vector3(-4.02, 1.68, 2.19));
      return;
    }
    if (overview) {
      camera.position.copy(overview.position);
      controls.target.copy(overview.target);
      manual = overview.manual;
      controls.autoRotate = overview.rotate;
      overview = undefined;
    }
    floor = exterior ? null : value;
    const y = floor === null ? center.y : decks.get(floor).min.y + 1.5;
    camera.position.y += y - controls.target.y;
    controls.target.y = y;
  }
  return { draw, dispose, setFloor };
}
