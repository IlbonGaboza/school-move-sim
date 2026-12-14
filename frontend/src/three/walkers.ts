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
      if (pose.cycle === null) action.stop();
      else {
        action.play();
        mixer.setTime(pose.cycle % clip.duration);
      }
    }
    for (let i = poses.length; i < pool.length; i++) pool[i].root.visible = false;
  }

  return { draw, dispose };
}
