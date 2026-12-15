import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import basisJS from 'three/examples/jsm/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';

const styles = ['Ashort01', 'Bshort02', 'Ashort03', 'Bbob02', 'Ashort02', 'Bshort04'];

export interface StudentPose {
  index: number;
  distance: number;
  base: [number, number, number];
  yaw: number;
  /** 걸은 거리(m). null 이면 서 있는 학생 */
  cycle: number | null;
}

export async function loadWalkers(renderer: THREE.WebGLRenderer) {
  const files = new THREE.LoadingManager();
  files.setURLModifier(path => path === 'basis_transcoder.js' ? basisJS :
    path === 'basis_transcoder.wasm' ? basisWasm : path);
  const basis = new KTX2Loader(files).setWorkerLimit(1).detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(basis).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(import.meta.env.BASE_URL + 'models/walker.glb')
    .finally(() => basis.dispose());
  const template = gltf.scene, clip = gltf.animations[0];
  let missingTexture = false;
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture | THREE.Skeleton>();
  template.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    resources.add(part.skeleton);
    resources.add(part.geometry);
    resources.add(part.material);
    if (part.material.map) resources.add(part.material.map);
    else if (part.name !== 'Uniform') missingTexture = true;
    if (part.name === 'Bbob02') part.material.color.set(0x534338);
    part.frustumCulled = false;
    part.receiveShadow = true;
    part.castShadow = part.name === 'Uniform';
  });

  function spawn() {
    const root = clone(template);
    root.scale.setScalar(1.06);
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(clip);
    root.traverse(part => {
      if (part instanceof THREE.SkinnedMesh) {
        resources.add(part.skeleton);
      }
    });
    return { root, action, mixer, style: '' };
  }

  const pool: ReturnType<typeof spawn>[] = [];
  function dispose() {
    for (const { root, mixer } of pool) {
      root.removeFromParent();
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    }
    resources.forEach(r => r.dispose());
  }

  if (missingTexture || !clip?.duration || !['Uniform', 'AFace', 'BFace', ...styles].every(name =>
    template.getObjectByName(name) instanceof THREE.SkinnedMesh)) {
    dispose();
    throw new Error('Incomplete walker model');
  }

  // 걷기 동작 한 번(clip.duration)에 앞으로 가는 거리와, 두 발이 가장 가까운 '서 있는' 프레임을 모델에서 잰다.
  // 걸은 거리 → 동작 시각으로 바꿀 때 이 보폭을 써야 발이 바닥에서 미끄러지지 않는다.
  const probe = spawn(), feet: THREE.Bone[] = [];
  probe.root.updateMatrixWorld(true);
  probe.root.traverse(o => { if (o instanceof THREE.Bone && /foot|ankle/i.test(o.name) && !/toe|end/i.test(o.name)) feet.push(o); });
  const pa = new THREE.Vector3(), pb = new THREE.Vector3();
  let loopMeters = 1.3, idleTime = 0;
  if (feet.length >= 2) {
    probe.action.play();
    let minGap = Infinity, zMin = Infinity, zMax = -Infinity;
    for (let k = 0; k < 48; k++) {
      const tt = (k / 48) * clip.duration;
      probe.mixer.setTime(tt); probe.root.updateMatrixWorld(true);
      feet[0].getWorldPosition(pa); feet[1].getWorldPosition(pb);
      const gap = Math.hypot(pa.x - pb.x, pa.z - pb.z);
      if (gap < minGap) { minGap = gap; idleTime = tt; }
      zMin = Math.min(zMin, pa.z); zMax = Math.max(zMax, pa.z);
    }
    // 제자리 걷기 동작: 한 발이 앞뒤로 움직이는 폭 = 반 걸음, 동작 한 번 = 두 걸음
    const range = zMax - zMin;
    if (range > 0.2 && range < 1.5) loopMeters = range * 2;
    probe.action.stop();
  }
  probe.mixer.uncacheRoot(probe.root);

  function draw(parent: THREE.Group, poses: StudentPose[]) {
    for (let i = 0; i < poses.length; i++) {
      const pose = poses[i];
      const actor = pool[i] ?? (pool[i] = spawn());
      const { root, action, mixer } = actor;
      if (!root.parent) parent.add(root);
      root.visible = true;
      const style = styles[pose.index % styles.length];
      if (actor.style !== style) {
        root.traverse(part => {
          if (part instanceof THREE.SkinnedMesh) {
            part.visible = part.name === 'Uniform' || part.name === style ||
              (part.name[0] === style[0] && ['Face', 'Eyes', 'Eyebrows'].includes(part.name.slice(1)));
          }
        });
        actor.style = style;
      }
      root.position.fromArray(pose.base);
      root.rotation.y = pose.yaw;
      // 서 있는 학생도 동작을 멈추지 않고 '두 발을 모은 프레임'에 고정한다.
      // (stop 하면 three.js 가 뼈대를 기본 자세로 되돌려 팔을 벌린 자세가 보인다)
      action.play();
      mixer.setTime(pose.cycle === null ? idleTime : ((pose.cycle / loopMeters) % 1) * clip.duration);
    }
    for (let i = poses.length; i < pool.length; i++) pool[i].root.visible = false;
  }

  return { draw, dispose };
}
