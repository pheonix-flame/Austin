import * as THREE from 'three';
import { Batch, mat, TILE, crate, jersey, sandbags, car, container, propMats, rounded, decals } from '../gfx/materials.js';

export const STEP = 0.65, PLAYER_H = 1.75;

const CONTAINER = { c1: 0x8e4030, c2: 0x2f6476, c3: 0x8c7a3e, c4: 0x435a46 };
const CARS = [0x7a2f2f, 0x2d3e57, 0xa8aaa6, 0x2b2b2e, 0x5b6b3a];

function dress(group, map, boxes, dl) {
  const B = new Batch(), [W, D] = map.size;
  const wall = mat('panel', { color: 0xbdb8ae }), coping = mat('concrete', { color: 0x8f8b84 }), brick = mat('brick', { color: 0xffffff });
  const skirt = mat('concrete', { color: 0x9c978e }), plate = mat('diamond', { color: 0xa3a9ae, metalness: 0.75 }), steel = mat('corrugated', { color: 0x6f7a84, metalness: 0.5 });
  let ci = 0;
  for (const [x, z, w, d, h, m, y0 = 0] of map.boxes) {
    const cy = y0 + h / 2;
    if (m === 'wall') { B.box(wall, x, cy, z, w, h, d, TILE.panel); B.box(coping, x, y0 + h + 0.06, z, w + 0.12, 0.12, d + 0.12, 1); }
    else if (m === 'brick') {
      B.box(brick, x, cy, z, w, h, d, TILE.brick);
      if (!y0) B.box(skirt, x, 0.16, z, w + 0.05, 0.32, d + 0.05, 1);
      if (y0 + h >= 5.9) B.box(coping, x, y0 + h + 0.05, z, w + 0.1, 0.1, d + 0.1, 1);
    } else if (m === 'crate') {
      const nx = Math.ceil(w / 1.3), ny = Math.ceil(h / 1.25), nz = Math.ceil(d / 1.3), sw = w / nx, sh = h / ny, sd = d / nz;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) crate(B, x - w / 2 + sw * (i + 0.5), y0 + sh * j, z - d / 2 + sd * (k + 0.5), sw - 0.03, sh - 0.01, sd - 0.03);
    } else if (m === 'concrete') jersey(B, x, z, w, d, h);
    else if (m === 'sand') sandbags(B, x, z, w, d, h);
    else if (m === 'car') car(B, x, z, w, d, h, CARS[ci++ % CARS.length]);
    else if (CONTAINER[m]) container(B, x, z, w, d, h, CONTAINER[m], y0);
    else if (m === 'steel') { B.box(steel, x, cy - 0.01, z, w, h - 0.02, d, TILE.corrugated); B.box(plate, x, y0 + h - 0.012, z, w + 0.02, 0.024, d + 0.02, TILE.diamond); }
    else B.box(wall, x, cy, z, w, h, d, TILE.panel);
  }
  const lamps = [[-23, -32, Math.PI / 2], [23, 32, -Math.PI / 2], [-46, 14, 0], [46, -14, Math.PI]].map(([x, z, dir]) => {
    const ax = Math.cos(dir), az = Math.sin(dir), px = x + ax * 0.62, pz = z + az * 0.62;
    B.add(propMats().lampHead, rounded(0.7, 0.22, 0.35, 0.05), px, 4.3, pz, -dir + Math.PI / 2);
    B.add(propMats().bulb, new THREE.BoxGeometry(0.6, 0.03, 0.28), px + ax * 0.02, 4.18, pz + az * 0.02, -dir + Math.PI / 2, 0, 0, { noShadow: true });
    return new THREE.Vector3(px + ax * 0.8, 3.9, pz + az * 0.8);
  });
  lamps.push(new THREE.Vector3(0, 5.2, 0));
  B.add(propMats().lampHead, new THREE.CylinderGeometry(0.12, 0.45, 0.3, 16, 1, true), 0, 5.55, 0);
  B.add(propMats().bulb, new THREE.SphereGeometry(0.14, 12, 8), 0, 5.42, 0, 0, 0, 0, { noShadow: true });
  B.add(propMats().pole, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), 0, 5.95, 0);
  const ground = mat('slab', { color: 0xa8a49c });
  const gg = new THREE.PlaneGeometry(W + 60, D + 60).rotateX(-Math.PI / 2), uv = gg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (W + 60) / TILE.slab, uv.getY(i) * (D + 60) / TILE.slab);
  const g = new THREE.Mesh(gg, ground); g.receiveShadow = true; group.add(g);
  B.build(group);
  decals(group, 26, [W - 6, D - 6], 3);
  const lights = lamps.map((p, i) => { const l = new THREE.PointLight(i === 4 ? 0xffd9a8 : 0xffe7c4, 0, i === 4 ? 16 : 24, 2); l.position.copy(p); l.shadow.mapSize.set(256, 256); l.shadow.bias = -0.004; l.shadow.camera.near = 0.3; l.shadow.camera.far = l.distance; group.add(l); return dl ? dl.lamp(l, i === 4 ? 30 : 42) : l; });
  if (dl) dl.glow(propMats().bulb, 6, 0.04);
  return lights;
}

export function buildWorld(scene, map, { dl } = {}) {
  const group = new THREE.Group(); scene.add(group);
  const [W, D] = map.size;
  const boxes = [];
  for (const [x, z, w, d, h, m, y0 = 0] of map.boxes) boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, y0, y1: y0 + h });
  const lamps = dress(group, map, boxes, dl);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function collide(p, r, feet) {
    for (const b of boxes) {
      if (b.y0 >= feet + PLAYER_H || b.y1 <= feet + STEP) continue;
      const cx = clamp(p.x, b.minX, b.maxX), cz = clamp(p.z, b.minZ, b.maxZ), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 < 1e-9) { const o = [[b.minX - r - p.x, 0], [b.maxX + r - p.x, 0], [0, b.minZ - r - p.z], [0, b.maxZ + r - p.z]].sort((a, q) => Math.abs(a[0] + a[1]) - Math.abs(q[0] + q[1]))[0]; p.x += o[0]; p.z += o[1]; }
      else { const dd = Math.sqrt(d2); p.x += (dx / dd) * (r - dd); p.z += (dz / dd) * (r - dd); }
    }
    p.x = clamp(p.x, -W / 2 + r, W / 2 - r); p.z = clamp(p.z, -D / 2 + r, D / 2 - r);
  }
  function floorAt(p, r, feet) {
    let f = 0; const s = r * 0.6;
    for (const b of boxes) if (b.y1 <= feet + STEP && p.x > b.minX - s && p.x < b.maxX + s && p.z > b.minZ - s && p.z < b.maxZ + s) f = Math.max(f, b.y1);
    return f;
  }
  function rayBox(o, d, b, tMax) {
    let t0 = 0, t1 = tMax; const mn = [b.minX, b.y0, b.minZ], mx = [b.maxX, b.y1, b.maxZ], os = [o.x, o.y, o.z], ds = [d.x, d.y, d.z];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(ds[a]) < 1e-9) { if (os[a] < mn[a] || os[a] > mx[a]) return Infinity; continue; }
      let ta = (mn[a] - os[a]) / ds[a], tb = (mx[a] - os[a]) / ds[a]; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return Infinity;
    }
    return t0;
  }
  function ray(o, d, tMax = 400) {
    let t = tMax; if (d.y < -1e-6) t = Math.min(t, -o.y / d.y);
    for (const b of boxes) { const tb = rayBox(o, d, b, t); if (tb < t) t = tb; }
    return t;
  }
  const _d = new THREE.Vector3();
  function los(a, b) { _d.subVectors(b, a); const L = _d.length(); _d.divideScalar(L); return ray(a, _d, L) >= L - 0.05; }

  const NW = Math.ceil(W), ND = Math.ceil(D), blocked = new Uint8Array(NW * ND), heightAt = new Float32Array(NW * ND);
  for (let j = 0; j < ND; j++) for (let i = 0; i < NW; i++) {
    const x = i - W / 2 + 0.5, z = j - D / 2 + 0.5; let top = 0;
    for (let pass = 0; pass < 2; pass++) for (const b of boxes) if (b.y0 <= top + 0.1 && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) top = Math.max(top, b.y1);
    let block = false;
    for (const b of boxes) if (x > b.minX - 0.45 && x < b.maxX + 0.45 && z > b.minZ - 0.45 && z < b.maxZ + 0.45 && b.y1 > top + STEP && b.y0 < top + PLAYER_H) { block = true; break; }
    blocked[j * NW + i] = block ? 1 : 0; heightAt[j * NW + i] = top;
  }
  const cell = (x, z) => clamp(Math.floor(x + W / 2), 0, NW - 1) + clamp(Math.floor(z + D / 2), 0, ND - 1) * NW;
  const q = new Int32Array(NW * ND);
  function field(tx, tz, out) {
    out.fill(-1); const s = cell(tx, tz); let h = 0, t = 0; q[t++] = s; out[s] = 0;
    while (h < t) {
      const k = q[h++], i = k % NW, j = (k / NW) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= NW || nj >= ND) continue;
        const nk = nj * NW + ni; if (out[nk] >= 0 || blocked[nk] === 1) continue;
        if (Math.abs(heightAt[nk] - heightAt[k]) > STEP) continue;
        out[nk] = out[k] + 1; q[t++] = nk;
      }
    }
    return out;
  }
  function stepDir(f, x, z, v) {
    const k = cell(x, z), i = k % NW, j = (k / NW) | 0; let best = f[k] < 0 ? 1e9 : f[k], bi = i, bj = j;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ni = i + di, nj = j + dj; if ((!di && !dj) || ni < 0 || nj < 0 || ni >= NW || nj >= ND) continue;
      const nk = nj * NW + ni; if (f[nk] < 0) continue;
      if (di && dj && (f[j * NW + ni] < 0 || f[nj * NW + i] < 0)) continue;
      const val = f[nk] + (di && dj ? 0.4 : 0); if (val < best) { best = val; bi = ni; bj = nj; }
    }
    v.set(bi - W / 2 + 0.5 - x, 0, bj - D / 2 + 0.5 - z); const L = v.length(); if (L > 1e-6) v.divideScalar(L);
    return f[k];
  }
  const newField = () => new Int32Array(NW * ND);

  return { group, boxes, lamps, collide, floorAt, ray, los, field, stepDir, newField, size: [W, D] };
}
