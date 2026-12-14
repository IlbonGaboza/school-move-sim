// WebGL 지원 여부 (Three.js 를 불러오지 않고 확인해서, 3D 코드는 필요할 때만 내려받게 한다)
let cached: boolean | null = null;
export function webglAvailable(): boolean {
  if (cached !== null) return cached;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    cached = !!gl;
    (gl?.getExtension('WEBGL_lose_context'))?.loseContext();
  } catch { cached = false; }
  return cached;
}
