import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const styles = ['Ashort02', 'Bbob02', 'Ashort01', 'Bshort04', 'Ashort03', 'Bshort02'];

export const walkerLimit = matchMedia('(pointer: coarse)').matches ? 4 : 12;

export function createWalkers(scene, students, renderer, footprints) {
  const pool = [];
  const cycles = new Float32Array(students.count);
  const hidden = new THREE.InstancedBufferAttribute(new Float32Array(students.count), 1);
  const matrix = new THREE.Matrix4(), center = new THREE.Vector3();
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere(center, 1);
  let model, clip, requested = false, disposed = false;

  function release(root) {
    const resources = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      for (const item of [o.skeleton, o.geometry, o.material, o.material.map]) {
        if (item) resources.add(item);
      }
    });
    resources.forEach(resource => resource.dispose());
  }

  async function load() {
    requested = true;
    try {
      const gltf = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/walker.glb');
      if (disposed) return release(gltf.scene);
      if (!gltf.animations[0] || !gltf.scene.getObjectByName('Uniform')?.isSkinnedMesh) {
        release(gltf.scene);
        throw new Error('Missing walk clip or skinned uniform');
      }
      model = gltf.scene;
      model.getObjectByName('Bbob02').material.color.set(0x534338);
      model.traverse(o => {
        if (o.isMesh && o.material.alphaTest) o.material.side = THREE.DoubleSide;
      });
      clip = gltf.animations[0];
    } catch (error) {
      console.warn('Using instanced students', error);
    }
  }

  function spawn() {
    const root = clone(model);
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    const fabric = root.getObjectByName('Uniform').material.clone();
    root.getObjectByName('Uniform').material = fabric;
    const badge = new THREE.Color();
    fabric.onBeforeCompile = shader => {
      shader.uniforms.badge = { value: badge };
      shader.vertexShader = 'uniform vec3 badge;\n' + shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        if (color.r >= .9 && color.b >= .8) vColor.rgb = badge;
      `);
    };
    root.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
    });
    scene.add(root);
    const feet = ['Foot_l','Foot_r'].map(name => root.getObjectByName(name));
    const entry = { root, mixer, badge, feet };
    pool.push(entry);
    return entry;
  }

  function draw(camera, time, phases, near) {
    if (!requested && near) load();
    footprints.count = students.count;
    if (!model) return;
    if (!near && !pool.some(entry => entry.root.visible)) return;
    const candidates = [];
    if (near) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (let i = 0; i < students.count; ++i) {
        students.getMatrixAt(i, matrix);
        center.setFromMatrixPosition(matrix);
        center.y += .8;
        const distance = center.distanceToSquared(camera.position);
        if (distance < 81 && frustum.intersectsSphere(sphere)) candidates.push({ i, distance });
      }
      candidates.sort((a,b) => a.distance - b.distance);
    }
    const count = Math.min(walkerLimit, candidates.length);
    hidden.array.fill(0);
    for (let k = 0; k < count; k++) {
      const { i } = candidates[k];
      const entry = pool[k] ?? spawn();
      const { root, mixer, badge } = entry;
      const phase = phases.getX(i);
      const hair = styles[Math.round(phase/2.4) % styles.length];
      root.visible = true;
      if (entry.hair !== hair) root.traverse(o => {
        if (o.isMesh) o.visible = o.name === 'Uniform' || o.name === hair ||
          (o.name[0] === hair[0] && ['Face','Eyes','Eyebrows'].includes(o.name.slice(1)));
      });
      entry.hair = hair;
      students.getMatrixAt(i, matrix);
      matrix.decompose(root.position, root.quaternion, root.scale);
      root.position.y -= .032 * Math.abs(Math.sin(time*5.9 + phase));
      students.getColorAt(i, badge);
      mixer.setTime((cycles[i] + phase * .19) % clip.duration);
      for (const foot of entry.feet) {
        if (!foot) continue;
        foot.getWorldPosition(center);
        const lift = center.y - root.position.y - .096 * root.scale.y;
        const contact = THREE.MathUtils.clamp(1 - lift / .16, 0, 1);
        if (!contact) continue;
        center.y = root.position.y + .018;
        matrix.makeRotationFromQuaternion(root.quaternion);
        center.x += matrix.elements[8] * .045;
        center.z += matrix.elements[10] * .045;
        matrix.setPosition(center);
        matrix.scale(center.set(.32 * contact, 1, .51 * contact));
        footprints.setMatrixAt(footprints.count++, matrix);
      }
      hidden.setX(i,1);
    }
    for (let k = count; k < pool.length; k++) pool[k].root.visible = false;
    footprints.instanceMatrix.needsUpdate = true;
    hidden.needsUpdate = true;
    if (count) renderer.shadowMap.needsUpdate = true;
  }

  function dispose() {
    disposed = true;
    for (const { root, mixer } of pool) {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      scene.remove(root);
      root.getObjectByName('Uniform').material.dispose();
      root.traverse(o => o.skeleton?.dispose());
    }
    if (model) release(model);
  }
  return { draw, hidden, cycles, dispose };
}
