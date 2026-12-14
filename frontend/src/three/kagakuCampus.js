import * as THREE from 'three';

const white = 0xf3f4ef, silver = 0x9eaaae, charcoal = 0x4b555b;

export function kagakuSite(bounds, point, block, glass, concrete, tree) {
  const origin = point('KST-SH0-1');
  const east = point('KST-SH5-1');
  const lab = point('KST-NH0-1');
  const gym = point('KST-GYM-2');
  const mid = point('KST-MID-1');
  const ground = bounds.min.y - .35;
  const site = (x, z, y, w, h, d, tint, yaw = 0, shape) =>
    block(new THREE.Vector3(x, ground + y, z), w, h, d, tint, yaw, shape);
  const cx = (origin.x + east.x) / 2;
  const cz = (origin.z + lab.z) / 2;
  const span = east.x - origin.x + 15;
  const depth = origin.z - lab.z + 37;
  site(cx, cz, -.5, 1200, .6, 1200, 0x969992);
  site(cx + 13, cz, -.12, span + 46, .24, depth, concrete);
  site(origin.x - 17, cz, -.04, 8, .16, 280, charcoal);
  site(origin.x - 29, cz, -.15, 12, .1, 280, 0x52777c);
  for (const dx of [-35, -23]) site(origin.x + dx, cz, .38, .6, 1.2, 280, concrete);
  for (let i = -12; i <= 12; i++) site(origin.x - 17, cz + i * 8, .06, .13, .02, 3, white);
  const field = gym.x + 39;
  site(field, cz, -.03, 54, .14, depth, 0xc9bfa6);
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      site(field + 26 * sign, cz + depth * (i / 10 - .5), 4, .12, 8, .12, silver);
    }
    for (const dx of [-3, 3]) site(field + dx, cz + sign * 27, 1.25, .12, 2.5, .12, white);
    site(field, cz + sign * 27, 2.5, 6.12, .12, .12, white);
  }
  site(gym.x, lab.z - 4, 2.7, 18, 5.4, 9, silver);
  site(gym.x, lab.z - 4, 5.5, 18.5, .22, 9.5, white);
  const length = gym.x - mid.x;
  const center = (gym.x + mid.x) / 2;
  const deck = gym.y - ground;
  site(center, gym.z, deck - .23, length, .45, 4.7, concrete);
  site(center, gym.z, deck + 3.1, length, .22, 5, silver);
  for (const side of [-1, 1]) {
    const z = gym.z + side * 2.18;
    site(center, z, deck + .65, length, .07, .075, white);
    site(center, z, deck + 1.15, length, .085, .09, white);
    for (let i = 0; i < 9; i++) {
      const x = mid.x + length * i / 9;
      site(x, z, deck + 1.5, .12, 3, .12, white);
      if (i % 3 === 0 && x > (point('KST-SS-1')?.x ?? mid.x) + 5) site(x, z, deck / 2, .42, deck, .42, concrete);
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = origin.x + i * 5;
    site(x, cz, .31, 3.7, .62, 3.7, concrete);
    site(x, cz, 3, 5, 5.8, 1, 0x98b088, 0, tree);
  }
  for (const z of [origin.z - 3, lab.z + 3]) {
    site(origin.x - 6, z, 7.8, 3.2, 15.6, 5.8, glass);
    for (let i = 0; i <= 4; i++) site(origin.x - 6, z, i * 3.87, 3.35, .17, 5.95, silver);
    for (const dz of [-2.88, 0, 2.88]) site(origin.x - 7.64, z + dz, 7.8, .18, 15.6, .13, white);
  }
  for (let i = 0; i < 13; i++) {
    const x = origin.x - 10 + i * 5.4;
    for (const z of [lab.z - 14, origin.z + 14]) {
      const height = 4 + Math.sin(i * 11);
      site(x, z, height / 2, height, height, 1, 0xb4c6ad, 0, tree);
    }
  }
  const boundary = depth / 2;
  for (const side of [-1, 1]) {
    const z = cz + side * boundary;
    site(cx + 13, z, -.025, span + 46, .11, 2.8, 0x88bf77);
    site(cx + 13, z, .24, span + 46, .48, .21, concrete);
    for (const y of [.54, 1.42]) site(cx + 13, z, y, span + 46, .05, .055, charcoal);
    for (let i = 0; i <= 56; i++) {
      const x = cx + 13 + (span + 46) * (i/56 - .5);
      site(x, z, .94, .072, 1.04, .072, charcoal);
      if (i % 4 === 0) {
        const h = 5.5 + Math.cos(i * 9);
        site(x, z - side, h / 2, h, h, 1, 0xd5e4d3, 0, tree);
      }
    }
    site(cx + 78, z + side * 6, -.08, 232, .15, 7, charcoal);
    for (let i = 0; i < 24; i++) site(origin.x - 9 + i * 8, z + side * 6, .01, 3, .02, .12, white);
    for (let i = 0; i < 7; i++) site(origin.x - 19.6 + i * .86, z + side, .08, .44, .025, 2.8, white);
    site(field + side * 20, cz, .05, .16, .012, 54, white);
    site(field, cz + side * 27, .05, 40, .012, .16, white);
  }
  site(field, cz, .05, 40, .012, .16, white);
  for (let i = 0; i < 42; i++) {
    const x = origin.x - 42, z = cz - 123 + i * 6;
    const h = 6 + 2 * Math.cos(3.7 * i);
    site(x, z, h / 2, h, h, 1, 0xb8c6ac, 0, tree);
  }
  for (let i = 0; i < 24; i++) {
    const side = i % 2 ? -1 : 1;
    const x = origin.x - 6 + Math.floor(i / 2) * 20;
    const z = cz + side * (boundary + 41 + 10 * Math.sin(i * 17));
    const h = 7 + 13 * Math.pow(Math.cos(i * 7), 2);
    site(x, z, -.1, 19, .19, 23, concrete);
    site(x + 2, z, h + .85, 6, 1.7, 4, silver);
    for (let j = -1; j <= 1; j++) {
      const size = 7 + Math.sin(i * 5 + j) * 2;
      site(x + j * 6, z - side * 10, size / 2, size, size, 1, 0xbacdaa, 0, tree);
    }
    site(x, z, h / 2, 16, h, 16, i % 2 ? 0xb8b7b0 : 0x94989e);
    for (let y = 2; y < h; y += 3.3) {
      site(x, z, y, 16.1, 1.37, 16.1, glass);
      site(x, z, y - .87, 16.6, .24, 16.6, silver);
    }
    for (let j = -7; j <= 7; j += 2) {
      site(x + j, z, h / 2, .19, h, 16.17, white);
      site(x, z + j, h / 2, 16.17, h, .19, white);
    }
  }
}

export function kagakuWing(n, p, height, block, glass, concrete) {
  const part = (x, y, z, w, h, d, color) =>
    block(new THREE.Vector3(p.x + x, p.y + y, p.z + z), w, h, d, color);
  if (n.id === 'KST-MID-1') {
    part(0, -.13, 0, 12, .26, 11.1, concrete);
    return true;
  }
  if (n.id === 'KST-PAN-1' || n.id === 'KST-SS-1') return true;
  if (n.id === 'KST-NURSE-1') {
    part(0, -.13, 0, 10, .26, 7, concrete);
    part(4.9, 2, 0, .2, 4, 7, white);
    part(0, 2, 3.4, 10, 4, .2, white);
    part(0, 1.7, 3.4, 8, 1.4, .25, glass);
    return true;
  }
  if (/^KST-(LOCK|LOUNGE|COUNCIL)/.test(n.id)) {
    const width = n.id.includes('COUNCIL') ? 5 : 9;
    part(0, -.15, 0, width, .3, 5.5, concrete);
    part(0, 1.85, -2.62, width, 3.7, .2, white);
    part(0, 2.05, -2.62, width - .5, 1.65, .26, glass);
    part(0, 3.84, 0, width, .24, 5.5, silver);
    if (n.id.includes('LOCK')) {
      for (let i = -6; i <= 6; i++) {
        part(i * .62, .91, -2, .6, 1.82, .6, 0x95adaf);
        part(i * .62, 1.52, -1.68, .33, .08, .05, charcoal);
      }
    }
    return true;
  }
  if (n.id === 'KST-GYM-2') {
    part(0, -.26, 0, 18, .52, 37, concrete);
    part(0, 10, 0, 19, .57, 38, silver);
    for (const sign of [-1, 1]) {
      part(0, 3, sign * 18, 18, 14, .35, white);
      part(sign * 8.8, -2, 0, .42, 4, 36, concrete);
      part(sign * 8.8, 5, 0, .38, 10, 36, white);
      part(sign * 8.8, 7, 0, .44, 2.6, 34, glass);
      for (let i = -8; i <= 8; i++) part(sign * 8.8, 7, i * 2, .5, 2.7, .11, silver);
    }
    return true;
  }
  if (/^KST-(MID|END)-/.test(n.id)) {
    if (n.floor <= 5) {
      for (const s of n.id.includes('END') ? [-1, 1] : [1]) {
        if (n.floor === 5) {
          part(s * 10, 2, 0, 10, 4, 10.75, white);
          part(s * 10, 2, 0, 9.4, 1.86, 10.81, glass);
          part(s * 10, 4.06, 0, 10, .16, 11, silver);
          continue;
        }
        part(s * 10, -.13, 0, 10, .26, 10.9, concrete);
        part(s * 14.9, 2, 0, .24, 4, 10.9, white);
        part(s * 14.9, 2, 0, .3, 1.86, 9, glass);
        for (const z of [-5.39, 5.39]) {
          part(s * 10, 2, z, 10, 4, .16, white);
          part(s * 10, 2, z, 9, 2, .19, glass);
          part(s * 10, 3.1, z, 10, .12, 1.05, silver);
        }
      }
    }
    part(0, -.12, 0, 12, .24, 11.1, concrete);
    part(0, height - .19, 0, 12.5, .32, 11.1, silver);
    for (const side of [-1, 1]) {
      part(side * 5.86, height / 2, 0, .22, height, 11, white);
      part(side * 5.86, 2, 0, .27, 1.87, 9.8, glass);
      for (let i = -4; i <= 4; i++) part(side * 5.86, 2, i * 1.18, .32, 2, .08, silver);
    }
    return true;
  }
  if (n.type !== 'corridor') return false;
  const side = n.id.startsWith('KST-N') ? 1 : -1;
  part(0, -.13, 0, 10, .26, 4.5, concrete);
  part(0, height - .19, 0, 10, .34, 4.6, white);
  part(-4.8, height / 2, -side * 2.03, .38, height, .42, white);
  part(0, height - .28, -side * 2.06, 10, .38, .42, silver);
  part(-4.8, height / 2, side * 2.03, .38, height, .42, white);
  if (n.id.includes('H0-') || n.id.includes('H5-')) {
    const end = n.id.includes('H0-') ? -1 : 1;
    part(end * 4.97, height / 2, 0, .17, height, 4.51, glass);
    for (let i = -2; i <= 2; i++) part(end * 4.97, height / 2, i, .23, height, .08, white);
  }
  if (!n.id.includes('H4-')) {
    part(0, .55, side * 2.1, 10, 1.1, .19, white);
    part(0, 2.14, side * 2.1, 10, 2.08, .11, glass);
    part(0, 3.55, side * 2.1, 10, .9, .26, white);
    for (let i = -4; i <= 4; i++) part(i * 1.1, 2.14, side * 2.1, .085, 2.22, .22, silver);
    part(0, 3.12, side * 2.52, 10, .12, 1.1, silver);
  }
  if (n.floor === 6 && !n.id.includes('H0-') && !n.id.includes('H1-')) {
    part(0, 2, 2.14, 10, 4, .18, silver);
    part(0, 4, 0, 10, .2, 6, white);
  }
  return true;
}
