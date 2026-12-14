import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export function campusSurfaces(scene, renderer) {
  const loader = new THREE.TextureLoader().setPath(import.meta.env.BASE_URL + 'campus/');
  const maps = new Map();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.onBeforeRender = (_, __, camera) => {
    sky.position.copy(camera.position);
    sky.scale.setScalar(camera.far * .75);
    sky.position.y -= sky.scale.y * .205;
    sky.updateMatrixWorld();
  };
  let disposed = false;
  let reflection;
  function environment() {
    if (!reflection) {
      reflection = maps.get('sky').clone();
      reflection.mapping = THREE.EquirectangularReflectionMapping;
    }
    return reflection;
  }
  function load(name, metres) {
    const texture = loader.load(name + '.webp', image => {
      if (disposed) return;
      if (name === 'sky') {
        if (reflection) reflection.needsUpdate = true;
        sky.material.map = image;
        sky.rotation.y = 1.05;
        scene.add(sky);
      }
      if (name === 'zelkova') renderer.shadowMap.needsUpdate = true;
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    if (metres) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.setScalar(1 / metres);
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    }
    maps.set(name, texture);
  }
  load('sky');
  load('zelkova');
  load('red_brick_03', 1.55);
  load('concrete_floor_02', 5);
  load('brown_planks_03', 2.4);
  load('leafy_grass', 6);

  function material(kind) {
    if (kind === 'zelkova') {
      const tree = new THREE.MeshBasicMaterial({
        map: maps.get(kind), side: THREE.DoubleSide, alphaTest: .56
      });
      tree.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
          vec3 center = instanceMatrix[3].xyz;
          vec3 right = normalize(vec3(viewMatrix[0].x, 0., viewMatrix[2].x));
          vec3 offset = right * position.x * length(instanceMatrix[0].xyz) + position.y * instanceMatrix[1].xyz;
          vec4 mvPosition = modelViewMatrix * vec4(center + offset, 1.);
          gl_Position = projectionMatrix * mvPosition;
        `);
      };
      return tree;
    }
    if (kind === 'glass') {
      const glass = new THREE.MeshBasicMaterial();
      glass.onBeforeCompile = shader => {
        shader.uniforms.panorama = { value: maps.get('sky') };
        shader.vertexShader = 'varying vec3 reflection; varying vec3 pane;\n' + shader.vertexShader.replace(
          '#include <project_vertex>', `
            #include <project_vertex>
            vec3 world = (instanceMatrix * vec4(position, 1.0)).xyz;
            reflection = reflect(world - cameraPosition, normalize(mat3(instanceMatrix) * normal));
            pane = world;
          `);
        shader.fragmentShader = 'uniform sampler2D panorama; varying vec3 reflection; varying vec3 pane;\n' +
          shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            vec3 ray = normalize(reflection);
            ray.y = .24 + .47 * ray.y;
            vec2 st = equirectUv(normalize(ray));
            st.x = fract(st.x + .17);
            float blind = fract(sin(dot(floor(pane.xy / vec2(1.1, 3.95)), vec2(13.17, 3.1))) * 318.7);
            vec3 skyLight = texture2D(panorama, st).rgb;
            diffuseColor.rgb = mix(vec3(.014, .032, .045), skyLight * diffuseColor.rgb, .32 + .66 * blind);
          `);
      };
      return glass;
    }
    const map = maps.get(kind);
    if (!map) return new THREE.MeshLambertMaterial();
    const mat = new THREE.MeshStandardMaterial({ map, roughness: .87 });
    mat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        #ifdef USE_INSTANCING
          vec3 world = (instanceMatrix * vec4(position, 1.0)).xyz;
          vec3 face = abs(normalize(mat3(instanceMatrix) * normal));
        #else
          vec3 world = position;
          vec3 face = abs(normal);
        #endif
        vec2 plane = face.y > 0.7 ? world.xz : vec2(face.x > 0.7 ? world.z : world.x, world.y);
        vMapUv = (mapTransform * vec3(plane, 1.0)).xy;
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 albedo = texture2D(map, vMapUv).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), albedo * 1.6, ${kind === 'concrete_floor_02' ? '0.52' : '0.94'});
        ${kind === 'concrete_floor_02' ? `
          vec2 tiles = vMapUv * 4.;
          vec2 seam = abs(fract(tiles + .5) - .5) / max(fwidth(tiles), vec2(.001));
          diffuseColor.rgb *= .8 + .2 * smoothstep(.0, .7, min(seam.x, seam.y));
        ` : ''}
      `);
    };
    mat.customProgramCacheKey = () => kind;
    return mat;
  }

  let reflectionPlane;
  function floorReflection() {
    if (matchMedia('(pointer: coarse)').matches || !renderer.extensions.has('EXT_color_buffer_float')) return;
    const shader = {
      ...Reflector.ReflectorShader,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec4 vUv;
        void main() {
          vec2 p = vUv.xy / vUv.w;
          vec3 reflected = vec3(0.);
          for (int i = -2; i <= 2; ++i) {
            reflected += texture2D(tDiffuse, p + vec2(0.,float(i)*.005)).rgb;
          }
          gl_FragColor = vec4(reflected * .19, .115);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    };
    reflectionPlane = new Reflector(new THREE.PlaneGeometry(13.78,7.98), {
      textureWidth: 384, textureHeight: 256, multisample: 0, clipBias: .002, shader
    });
    reflectionPlane.rotation.x = -Math.PI / 2;
    reflectionPlane.position.set(-2.9,.002,1);
    reflectionPlane.material.transparent = true;
    reflectionPlane.material.depthWrite = false;
    return reflectionPlane;
  }

  function pbr(kind) {
    function tile(channel) {
      const key = kind + '_' + channel;
      if (!maps.has(key)) {
        const texture = loader.load(key + '.jpg');
        texture.colorSpace = channel === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        maps.set(key, texture);
      }
      return maps.get(key);
    }
    return { map: tile('diff'), roughnessMap: tile('rough'), normalMap: tile('nor_gl') };
  }

  function joinery(geometry) {
    const { position, normal } = geometry.attributes;
    const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const top = Math.abs(normal.getY(i)) > .7;
      uv.setXY(i, (top ? x : y) / 2.2, (top || Math.abs(normal.getX(i)) > .7 ? z : x) / 2.2);
    }
    geometry.setAttribute('uv', uv);
    const wood = new THREE.MeshStandardMaterial({
      ...pbr('oak'), color: 0xfff2db, roughness: .83, normalScale: new THREE.Vector2(.45,.45),
      envMap: environment(), envMapIntensity: .28
    });
    wood.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 grain = texture2D(map, vMapUv).rgb;
        diffuseColor.rgb *= pow(grain, vec3(.54, .47, .43)) * 1.45;
      `);
    };
    return wood;
  }

  function terrazzo(lightMap) {
    const mat = new THREE.MeshStandardMaterial({
      ...pbr('terrazzo'),
      normalScale: new THREE.Vector2(.44,.44), roughness: .8,
      envMap: environment(), envMapIntensity: .32, lightMap, lightMapIntensity: 3.9
    });
    mat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vMapUv = vNormalMapUv = vRoughnessMapUv = position.xz / 2.5;
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float grey = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, .17) * .96;
      `);
    };
    return mat;
  }

  function dispose() {
    disposed = true;
    reflectionPlane?.getRenderTarget().dispose();
    reflection?.dispose();
    for (const map of maps.values()) map.dispose();
  }
  return { material, environment, joinery, terrazzo, floorReflection, dispose };
}
