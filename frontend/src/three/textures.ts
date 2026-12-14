// 텍스처는 이미지 파일 없이 캔버스로 그린다 (내려받을 용량 0). 반복해서 붙인다.
import * as THREE from 'three';

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.repeat.set(...repeat);
  return t;
}
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
function noise(g: CanvasRenderingContext2D, w: number, h: number, n: number, a: number) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${a * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}

/** 1 텍스처 = 가로세로 몇 m 인지 (worldUV 와 함께 쓴다) */
export const TEX_M = { brick: 1.2, terrazzo: 2, wood: 2, grass: 6, yard: 8, concrete: 3, plaster: 2 };

export function makeTextures() {
  return {
    brick: canvas(256, 256, g => {   // 1.2m × 1.2m: 벽돌 20줄
      g.fillStyle = '#d8cfc2'; g.fillRect(0, 0, 256, 256);
      const rows = 20, bh = 256 / rows, bw = 256 / 5.5;
      for (let r = 0; r < rows; r++) for (let c = -1; c < 7; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0);
        g.fillStyle = shade('#a5573d', 0.82 + rnd() * 0.3);
        g.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
      noise(g, 256, 256, 2500, .12);
    }),
    terrazzo: canvas(256, 256, g => {
      g.fillStyle = '#e4e0d8'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1400; i++) { g.fillStyle = ['#b9b2a6', '#cfc8bc', '#8f8a82', '#f4f1ea', '#c8b89c'][i % 5]; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, .6 + rnd() * 2.2, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(120,115,105,.35)'; g.lineWidth = 1.5; g.strokeRect(0, 0, 256, 256);
    }),
    wood: canvas(256, 256, g => {     // 마룻바닥 판자
      const n = 8, h = 256 / n;
      for (let i = 0; i < n; i++) {
        g.fillStyle = shade('#c49464', 0.85 + rnd() * 0.25); g.fillRect(0, i * h, 256, h);
        g.strokeStyle = 'rgba(80,50,25,.18)';
        for (let k = 0; k < 6; k++) { g.beginPath(); const y = i * h + rnd() * h; g.moveTo(0, y); g.bezierCurveTo(80, y + rnd() * 4 - 2, 170, y + rnd() * 4 - 2, 256, y); g.stroke(); }
        g.fillStyle = 'rgba(60,35,15,.45)'; g.fillRect(0, i * h, 256, 1.2);
        const cut = rnd() * 256; g.fillRect(cut, i * h, 1.2, h);
      }
    }),
    grass: canvas(256, 256, g => {
      g.fillStyle = '#7fae5e'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 9000; i++) { g.fillStyle = shade(['#7fae5e', '#6e9f52', '#93bf6c', '#5f8f47'][i % 4], .9 + rnd() * .2); g.fillRect(rnd() * 256, rnd() * 256, 1, 2 + rnd() * 3); }
    }),
    yard: canvas(256, 256, g => {
      g.fillStyle = '#cdbb98'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 5000; i++) { g.fillStyle = ['#b9a681', '#ddcfb2', '#a8957a'][i % 3]; g.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5); }
    }),
    concrete: canvas(256, 256, g => {
      g.fillStyle = '#c9c6bf'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 6000, .1);
      g.strokeStyle = 'rgba(90,90,90,.25)'; g.strokeRect(0, 0, 256, 256);
    }),
    plaster: canvas(128, 128, g => { g.fillStyle = '#f3efe7'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, 1500, .05); }),
  };
}
export type Textures = ReturnType<typeof makeTextures>;

/** 상자를 월드 좌표에 놓은 다음, 면 방향에 맞춰 UV 를 m 단위로 다시 계산한다 (텍스처가 늘어나지 않게). */
export function worldUV(geo: THREE.BufferGeometry, meters: number) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, x / meters, z / meters);
    else if (ax >= az) uv.setXY(i, z / meters, y / meters);
    else uv.setXY(i, x / meters, y / meters);
  }
  uv.needsUpdate = true;
  return geo;
}
