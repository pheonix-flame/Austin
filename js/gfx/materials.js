import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let aniso = 4;
const made = [];
export function setAnisotropy(n) { aniso = n; made.forEach((t) => { t.anisotropy = n; t.needsUpdate = true; }); }

function hash(i, j, s) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, p, q, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const i0 = ((xi % p) + p) % p, j0 = ((yi % q) + q) % q, i1 = (i0 + 1) % p, j1 = (j0 + 1) % q;
  const a = hash(i0, j0, s), b = hash(i1, j0, s), c = hash(i0, j1, s), d = hash(i1, j1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(u, v, f, oct, s, fy = f) {
  let t = 0, a = 0.5, n = 0;
  for (let o = 0; o < oct; o++) { t += a * vnoise(u * f, v * fy, f, fy, s + o * 17); n += a; a *= 0.5; f *= 2; fy *= 2; }
  return t / n;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fr = (x) => x - Math.floor(x);
function cells(u, v, f, fy, s) {
  const x = u * f, y = v * fy, xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const ci = ((xi + i) % f + f) % f, cj = ((yi + j) % fy + fy) % fy;
    const px = xi + i + 0.15 + 0.7 * hash(ci, cj, s), py = yi + j + 0.15 + 0.7 * hash(ci, cj, s + 9);
    const d = Math.hypot(px - x, (py - y) * 1.15);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [d1, d2];
}

function dataTex(data, n, srgb) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  made.push(t); return t;
}

function bake(n, fn, strength = 2) {
  const alb = new Uint8Array(n * n * 4), rgh = new Uint8Array(n * n * 4), nrm = new Uint8Array(n * n * 4), H = new Float32Array(n * n);
  const o = { r: 0, g: 0, b: 0, h: 0, ro: 0.9 };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    fn((x + 0.5) / n, (y + 0.5) / n, o, x, y);
    const k = (y * n + x) * 4;
    alb[k] = Math.max(0, Math.min(255, o.r * 255)); alb[k + 1] = Math.max(0, Math.min(255, o.g * 255)); alb[k + 2] = Math.max(0, Math.min(255, o.b * 255)); alb[k + 3] = 255;
    const r = Math.max(0, Math.min(255, o.ro * 255)); rgh[k] = r; rgh[k + 1] = r; rgh[k + 2] = 0; rgh[k + 3] = 255;
    H[y * n + x] = o.h;
  }
  const s = strength * n / 256;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const xl = (x + n - 1) % n, xr = (x + 1) % n, yd = (y + n - 1) % n, yu = (y + 1) % n;
    let nx = -(H[y * n + xr] - H[y * n + xl]) * s, ny = -(H[yu * n + x] - H[yd * n + x]) * s, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (y * n + x) * 4; nrm[k] = (nx * 0.5 + 0.5) * 255; nrm[k + 1] = (ny * 0.5 + 0.5) * 255; nrm[k + 2] = (nz * 0.5 + 0.5) * 255; nrm[k + 3] = 255;
  }
  return { map: dataTex(alb, n, true), normalMap: dataTex(nrm, n, false), roughnessMap: dataTex(rgh, n, false) };
}

const PAT = {
  brick: [512, 1.8, (u, v, o) => {
    const BX = 8, BY = 24, row = Math.floor(v * BY), bu = u * BX + (row % 2) * 0.5, col = Math.floor(bu), lu = bu - col, lv = v * BY - row;
    const edge = Math.min(Math.min(lu, 1 - lu) / 0.05, Math.min(lv, 1 - lv) / 0.16), id = hash(((col % BX) + BX) % BX, row, 7);
    const lo = fbm(u, v, 4, 4, 3), hi = fbm(u, v, 64, 2, 9);
    if (edge < 1) { const m = 0.5 + 0.12 * hi; o.r = m; o.g = m * 0.97; o.b = m * 0.92; o.h = 0.1 + 0.1 * hi; o.ro = 0.96; return; }
    const P = [[0.47, 0.2, 0.13], [0.55, 0.25, 0.16], [0.4, 0.17, 0.11], [0.6, 0.32, 0.21], [0.34, 0.15, 0.1], [0.5, 0.28, 0.2]][Math.floor(id * 6)];
    const k = (0.82 + 0.3 * hi) * (0.85 + 0.25 * lo) * (id > 0.93 ? 0.7 : 1);
    o.r = P[0] * k; o.g = P[1] * k; o.b = P[2] * k;
    o.h = 0.55 + 0.25 * Math.min(1, (edge - 1) * 0.9) + 0.14 * hi - (hash(Math.floor(u * 512), Math.floor(v * 512), 5) > 0.995 ? 0.25 : 0);
    o.ro = 0.8 + 0.12 * hi;
  }, 2.2],
  concrete: [512, 3, (u, v, o) => {
    const lo = fbm(u, v, 3, 5, 11), hi = fbm(u, v, 48, 2, 13), pore = hash(Math.floor(u * 512), Math.floor(v * 512), 3) > 0.993;
    const c = 0.5 * (0.84 + 0.26 * lo) * (0.92 + 0.14 * hi) * (pore ? 0.55 : 1);
    o.r = c; o.g = c * 0.985; o.b = c * 0.955; o.h = 0.5 + 0.08 * lo + 0.12 * hi - (pore ? 0.4 : 0); o.ro = 0.84 + 0.12 * hi;
  }, 1.4],
  slab: [512, 4, (u, v, o) => {
    PAT.concrete[2](u, v, o);
    const j = Math.min(u, 1 - u, v, 1 - v); if (j < 0.004) { o.r *= 0.45; o.g *= 0.45; o.b *= 0.45; o.h -= 0.5; o.ro = 0.97; }
    const st = fbm(u, v, 2, 3, 41); if (st > 0.62) { const d = 1 - (st - 0.62) * 1.4; o.r *= d; o.g *= d; o.b *= d; o.ro -= (st - 0.62) * 0.8; }
  }, 1.4],
  panel: [512, 3, (u, v, o) => {
    PAT.concrete[2](u, v, o);
    if (Math.min(u, 1 - u) < 0.005 || Math.min(v, 1 - v) < 0.004) { o.r *= 0.5; o.g *= 0.5; o.b *= 0.5; o.h -= 0.6; }
    for (const [a, b] of [[0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]]) { const d = Math.hypot(u - a, v - b); if (d < 0.012) { o.r *= 0.35; o.g *= 0.35; o.b *= 0.35; o.h -= 0.5 * (1 - d / 0.012); } else if (d < 0.02) o.h += 0.05; }
    const streak = fbm(u, v * 0.3, 12, 3, 77, 2); if (streak > 0.6) { const d = 1 - (streak - 0.6) * 0.9; o.r *= d; o.g *= d; o.b *= d; }
  }, 1.6],
  plaster: [256, 2, (u, v, o) => {
    const lo = fbm(u, v, 3, 4, 21), hi = fbm(u, v, 32, 3, 23), c = 0.82 * (0.9 + 0.12 * lo) * (0.95 + 0.07 * hi);
    o.r = c; o.g = c; o.b = c * 0.98; o.h = 0.5 + 0.2 * hi; o.ro = 0.9;
    const grime = fbm(u, v, 2, 3, 29, 4); if (grime > 0.58) { const d = 1 - (grime - 0.58) * 0.5; o.r *= d; o.g *= d; o.b *= d; }
  }, 0.9],
  corrugated: [512, 2.4, (u, v, o) => {
    const p = fr(u * 12), h = sm(0.08, 0.22, p) - sm(0.58, 0.72, p), hi = fbm(u, v, 64, 2, 31);
    const rust = sm(0.62, 0.8, fbm(u, v, 3, 4, 33, 10) * 0.7 + fbm(u, v, 16, 2, 35) * 0.3) * 0.7;
    const base = 0.78 * (0.93 + 0.1 * hi), scr = 1 - 0.12 * (1 - h);
    o.r = (base * (1 - rust) + 0.42 * rust) * scr; o.g = (base * (1 - rust) + 0.26 * rust) * scr; o.b = (base * (1 - rust) + 0.18 * rust) * scr;
    o.h = h * 0.9 + hi * 0.05 + rust * 0.04; o.ro = 0.48 + 0.4 * rust + 0.08 * hi;
  }, 3.5],
  asphalt: [512, 4, (u, v, o) => {
    const lo = fbm(u, v, 3, 4, 51), hi = hash(Math.floor(u * 512), Math.floor(v * 512), 53), crack = Math.abs(fbm(u, v, 5, 4, 55) - 0.5) + (1 - sm(0.55, 0.7, fbm(u, v, 2, 2, 57))) * 0.1;
    let c = 0.2 * (0.8 + 0.35 * lo); if (hi > 0.92) c *= 1.6; if (hi < 0.05) c *= 0.7;
    o.h = 0.5 + (hi - 0.5) * 0.25;
    if (crack < 0.005) { c *= 0.55; o.h -= 0.35 * (1 - crack / 0.005); }
    o.r = c; o.g = c; o.b = c * 1.02; o.ro = 0.9 + 0.06 * hi;
  }, 0.8],
  diamond: [256, 0.6, (u, v, o) => {
    const N = 6, cu = u * N, cv = v * N, i = Math.floor(cu), j = Math.floor(cv), lu = cu - i - 0.5, lv = cv - j - 0.5, s = (i + j) % 2 ? 1 : -1;
    const a = (lu + s * lv) * 0.7071, b = (lu - s * lv) * 0.7071, d = (a * a) / 0.09 + (b * b) / 0.006, lo = fbm(u, v, 4, 3, 61), hi = fbm(u, v, 48, 2, 63);
    o.h = d < 1 ? 0.6 + 0.35 * (1 - d) : 0.2 + 0.05 * hi;
    const c = 0.62 * (0.85 + 0.2 * lo) * (d < 1 ? 1.12 : 1); o.r = c; o.g = c; o.b = c * 1.03; o.ro = 0.38 + 0.25 * lo + (d < 1 ? -0.08 : 0);
  }, 2.5],
  cloth: [256, 0.5, (u, v, o) => {
    const w = Math.sin(u * Math.PI * 2 * 48) * Math.sin(v * Math.PI * 2 * 48), lo = fbm(u, v, 4, 3, 71), hi = fbm(u, v, 32, 2, 73);
    const c = 0.78 * (0.85 + 0.2 * lo) * (0.95 + 0.06 * w); o.r = c; o.g = c * 0.97; o.b = c * 0.9; o.h = 0.5 + 0.12 * w + 0.2 * hi; o.ro = 0.95;
  }, 1.2],
  crate: [256, 1, (u, v, o) => {
    const B = 0.1, inFrame = u < B || u > 1 - B || v < B || v > 1 - B, dg = Math.abs(u - v) < B * 0.72 && !inFrame;
    const plank = Math.floor(v * 6), pv = fr(v * 6), gap = !inFrame && !dg && (pv < 0.035 || pv > 0.965);
    const grain = inFrame && (u < B || u > 1 - B) ? fbm(u * 0.1 + 0.3, v, 30, 3, 81, 3) : dg ? fbm(u - v, u + v, 3, 3, 83, 30) : fbm(u, v + plank * 0.13, 3, 3, 85 + plank, 30);
    const tone = 0.84 + 0.3 * hash(plank, inFrame ? 9 : 1, 87);
    let r = 0.56 * tone * (0.8 + 0.35 * grain), g = 0.41 * tone * (0.8 + 0.33 * grain), b = 0.25 * tone * (0.8 + 0.3 * grain);
    o.h = inFrame || dg ? 0.8 + 0.08 * grain : 0.5 + 0.1 * grain;
    if (gap) { r *= 0.3; g *= 0.3; b *= 0.3; o.h = 0.1; }
    const nail = [[B / 2, B / 2], [1 - B / 2, B / 2], [B / 2, 1 - B / 2], [1 - B / 2, 1 - B / 2]].some(([a, c]) => Math.hypot(u - a, v - c) < 0.012);
    if (nail) { r = g = b = 0.25; o.h = 0.95; }
    o.r = r; o.g = g; o.b = b; o.ro = nail ? 0.4 : 0.82;
  }, 2.5],
  cardboard: [256, 1, (u, v, o) => {
    const hi = fbm(u, v, 32, 2, 91), lo = fbm(u, v, 3, 3, 93), tape = Math.abs(u - 0.5) < 0.08, edge = Math.min(u, 1 - u, v, 1 - v) < 0.02;
    let c = 0.6 * (0.9 + 0.12 * lo) * (0.96 + 0.06 * hi);
    if (tape) { o.r = 0.72; o.g = 0.62; o.b = 0.44; o.ro = 0.35; o.h = 0.6; } else { o.r = c; o.g = c * 0.74; o.b = c * 0.5; o.ro = 0.88; o.h = 0.5 + 0.05 * hi; }
    if (edge) { o.r *= 0.78; o.g *= 0.78; o.b *= 0.78; o.h = 0.35; }
  }, 1.2],
  micro: [256, 0.3, (u, v, o) => {
    const hi = fbm(u, v, 64, 2, 101), lo = fbm(u, v, 6, 3, 103);
    o.r = o.g = o.b = 0.9 + 0.1 * lo; o.h = 0.5 + 0.5 * hi; o.ro = 0.75 + 0.25 * lo;
  }, 0.6],
  hide: [256, 1, (u, v, o) => {
    const [a1, a2] = cells(u, v, 22, 14, 301), edge = sm(0, 0.12, a2 - a1), dome = 1 - Math.min(1, a1 * 1.25);
    const vein = 1 - sm(0, 0.05, Math.abs(fbm(u, v, 3, 4, 307) - 0.5)), fine = fbm(u, v, 48, 2, 311);
    const c = 0.62 + 0.3 * edge * dome + 0.06 * fine - 0.22 * vein; o.r = c; o.g = c; o.b = c;
    o.h = 0.25 + 0.5 * edge * Math.sqrt(dome) + 0.08 * fine - 0.12 * vein; o.ro = 0.3 + 0.45 * (1 - edge) + 0.15 * fine;
  }, 2.4],
  chitin: [256, 1, (u, v, o) => {
    const [a1, a2] = cells(u, v, 7, 5, 331), edge = sm(0, 0.06, a2 - a1), pore = sm(0.72, 0.8, fbm(u, v, 40, 2, 337));
    const c = 0.55 + 0.4 * edge * (1 - a1 * 0.6) - 0.15 * pore; o.r = c; o.g = c; o.b = c;
    o.h = 0.2 + 0.6 * edge * (1 - a1 * 0.5) - 0.1 * pore; o.ro = 0.22 + 0.5 * (1 - edge) + 0.2 * pore;
  }, 3],
  stipple: [256, 0.12, (u, v, o) => {
    const hi = fbm(u, v, 48, 1, 111), d = hash(Math.floor(u * 128), Math.floor(v * 128), 113);
    o.r = o.g = o.b = 1; o.h = 0.5 + 0.4 * (hi - 0.5) + (d > 0.6 ? 0.25 : 0); o.ro = 1;
  }, 2.2],
};

const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const cache = {};
export function surface(kind) {
  if (!cache[kind]) { const [n, , fn, str] = PAT[kind]; cache[kind] = bake(COARSE && n > 256 ? n / 2 : n, fn, str); }
  return cache[kind];
}
export const TILE = Object.fromEntries(Object.entries(PAT).map(([k, v]) => [k, v[1]]));

const mats = new Map();
export function mat(kind, o = {}) {
  const key = kind + JSON.stringify(o);
  if (mats.has(key)) return mats.get(key);
  const s = kind ? surface(kind) : {};
  const { normal = 1, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, metalness: 0, ...rest });
  if (m.normalMap) m.normalScale.set(normal, normal);
  mats.set(key, m); return m;
}

export function boxGeo(w, h, d, tile = 1, y0 = 0) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  if (tile > 0) {
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      const [du, dv] = dims[f], vert = f !== 2 && f !== 3;
      for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * du / tile, uv.getY(k) * dv / tile + (vert ? y0 / tile : 0)); }
    }
  }
  return g;
}
export const rounded = (w, h, d, r, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));

export class Batch {
  constructor() { this.parts = new Map(); }
  add(material, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, opts = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')); m.setPosition(x, y, z);
    if (opts.scale) m.scale(new THREE.Vector3(...opts.scale));
    g.applyMatrix4(m);
    const key = material.uuid + (opts.noShadow ? '-n' : '');
    if (!this.parts.has(key)) this.parts.set(key, { material, geos: [], noShadow: !!opts.noShadow });
    this.parts.get(key).geos.push(g);
    return this;
  }
  box(material, x, y, z, w, h, d, tile, ry = 0, opts) { return this.add(material, boxGeo(w, h, d, tile ?? 1, y - h / 2), x, y, z, ry, 0, 0, opts); }
  build(parent, { cast = true } = {}) {
    const out = [];
    for (const { material, geos, noShadow } of this.parts.values()) {
      for (const g of geos) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      const merged = mergeGeometries(geos, false); geos.forEach((g) => g.dispose());
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material); mesh.castShadow = cast && !noShadow; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh); out.push(mesh);
    }
    this.parts.clear();
    return out;
  }
}

const P = {};
function pm() {
  if (P.ready) return P;
  P.ready = true;
  P.glass = new THREE.MeshStandardMaterial({ color: 0x0d1218, roughness: 0.06, metalness: 0.9 });
  P.tyre = mat('micro', { color: 0x141414, roughness: 0.9 });
  P.rim = new THREE.MeshStandardMaterial({ color: 0x9a9ea4, roughness: 0.3, metalness: 0.9 });
  P.trim = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.5, metalness: 0.3 });
  P.head = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, emissive: 0xfff1d6, emissiveIntensity: 0, roughness: 0.2 });
  P.tail = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xff2a1a, emissiveIntensity: 0, roughness: 0.3 });
  P.cast = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7, metalness: 0.6 });
  P.pole = mat('micro', { color: 0x2b2d31, roughness: 0.55, metalness: 0.7 });
  P.lampHead = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.5, metalness: 0.6 });
  P.bulb = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc77a, emissiveIntensity: 0, roughness: 0.3 });
  P.bag = mat('cloth', { color: 0x9a8f72 });
  P.crate = mat('crate', { color: 0xffffff });
  P.barrier = mat('concrete', { color: 0xd8d4cc });
  P.stripe = new THREE.MeshStandardMaterial({ color: 0xd8a52a, roughness: 0.7 });
  P.paint = new Map();
  return P;
}
export const propMats = () => pm();
const paint = (c) => { const p = pm(); if (!p.paint.has(c)) p.paint.set(c, mat('micro', { color: c, roughness: 0.28, metalness: 0.55, normal: 0.15 })); return p.paint.get(c); };

const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18).rotateZ(Math.PI / 2), rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12).rotateZ(Math.PI / 2);
export function car(b, x, z, w, d, h, color) {
  const p = pm(), alongX = w > d, L = Math.max(w, d) * 0.98, Wd = Math.min(w, d) * 0.96, ry = alongX ? Math.PI / 2 : 0;
  const local = (lx, ly, lz) => alongX ? [x + lz, ly, z - lx] : [x + lx, ly, z + lz];
  const put = (m, g, lx, ly, lz, ex = 0) => { const [px, py, pz] = local(lx, ly, lz); b.add(m, g, px, py, pz, ry + ex); };
  const bodyH = Math.min(0.62, h * 0.48), cabH = Math.max(0.35, h - bodyH - 0.28);
  put(paint(color), rounded(Wd, bodyH, L, 0.14, 3), 0, 0.28 + bodyH / 2, 0);
  put(p.glass, rounded(Wd * 0.86, cabH, L * 0.5, 0.12, 3), 0, 0.28 + bodyH + cabH / 2 - 0.02, -L * 0.04);
  put(paint(color), rounded(Wd * 0.88, 0.06, L * 0.42, 0.03, 1), 0, 0.28 + bodyH + cabH - 0.02, -L * 0.04);
  put(p.trim, rounded(Wd * 1.01, 0.16, 0.12, 0.05, 1), 0, 0.36, L / 2 - 0.04);
  put(p.trim, rounded(Wd * 1.01, 0.16, 0.12, 0.05, 1), 0, 0.36, -L / 2 + 0.04);
  [-1, 1].forEach((s) => { put(p.head, rounded(0.32, 0.1, 0.04, 0.02, 1), s * Wd * 0.33, 0.28 + bodyH * 0.72, L / 2 + 0.005); put(p.tail, rounded(0.3, 0.1, 0.04, 0.02, 1), s * Wd * 0.34, 0.28 + bodyH * 0.72, -L / 2 - 0.005); });
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => { put(p.tyre, wheelGeo, sx * (Wd / 2 - 0.1), 0.34, sz * (L / 2 - 0.72)); put(p.rim, rimGeo, sx * (Wd / 2 - 0.09), 0.34, sz * (L / 2 - 0.72)); });
}

const bagGeo = new THREE.CapsuleGeometry(0.14, 0.24, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.62, 1.05);
export function sandbags(b, x, z, w, d, h) {
  const p = pm(), alongX = w >= d, L = alongX ? w : d, D = alongX ? d : w, rows = Math.max(1, Math.round(h / 0.165)), cols = Math.max(1, Math.round(L / 0.5)), deep = Math.max(1, Math.round(D / 0.32));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols + (r % 2 ? -1 : 0); c++) for (let k = 0; k < deep; k++) {
    const t = -L / 2 + (c + 0.5 + (r % 2 ? 0.5 : 0)) * (L / cols), q = -D / 2 + (k + 0.5) * (D / deep), y = 0.085 + r * (h - 0.17) / Math.max(1, rows - 1);
    const j = (hash(r, c * 7 + k, 3) - 0.5) * 0.25;
    b.add(p.bag, bagGeo, x + (alongX ? t : q), y, z + (alongX ? q : t), (alongX ? 0 : Math.PI / 2) + j * 0.4, 0, j * 0.1, { scale: [L / cols / 0.5, 1, 1] });
  }
}

export function jersey(b, x, z, w, d, h) {
  const p = pm(), alongX = w >= d, L = alongX ? w : d, D = alongX ? d : w;
  const s = new THREE.Shape(); s.moveTo(-D / 2, 0); s.lineTo(D / 2, 0); s.lineTo(D / 2, h * 0.08); s.lineTo(D * 0.3, h * 0.3); s.lineTo(D * 0.16, h); s.lineTo(-D * 0.16, h); s.lineTo(-D * 0.3, h * 0.3); s.lineTo(-D / 2, h * 0.08); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false }); g.translate(0, 0, -L / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
  b.add(p.barrier, g, x, 0, z, alongX ? Math.PI / 2 : 0);
  b.add(p.stripe, new THREE.BoxGeometry(alongX ? L * 0.999 : D * 0.34, 0.08, alongX ? D * 0.34 : L * 0.999), x, h * 0.88, z);
}

export function crate(b, x, y, z, w, h, d) { b.add(pm().crate, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z); }

export function container(b, x, z, w, d, h, color, y0 = 0) {
  const p = pm(), m = mat('corrugated', { color, metalness: 0.45, normal: 1.2 });
  const alongX = w >= d, L = alongX ? w : d, D = alongX ? d : w;
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / 2.4, uv.getY(k) * dims[f][1] / 2.4); }
  b.add(m, g, x, y0 + h / 2, z);
  const c = 0.16;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [0, 1]) b.add(p.cast, new THREE.BoxGeometry(c, c, c), x + sx * (w / 2 - c / 2 + 0.01), y0 + (sy ? h - c / 2 + 0.01 : c / 2 - 0.01), z + sz * (d / 2 - c / 2 + 0.01));
  const endOff = L / 2 + 0.02;
  for (let i = 0; i < 4; i++) {
    const off = -D / 2 + D * (0.15 + i * 0.233);
    const geo = new THREE.CylinderGeometry(0.025, 0.025, h * 0.92, 6);
    b.add(p.cast, geo, x + (alongX ? endOff : off), y0 + h / 2, z + (alongX ? off : endOff));
  }
  b.add(p.trim, new THREE.BoxGeometry(alongX ? 0.03 : 0.04, h * 0.96, alongX ? 0.04 : 0.03), x + (alongX ? endOff - 0.005 : 0), y0 + h / 2, z + (alongX ? 0 : endOff - 0.005));
}

export function lampPost(b, x, z, h = 6, dir = 0) {
  const p = pm(), ax = Math.cos(dir), az = Math.sin(dir);
  b.add(p.pole, new THREE.CylinderGeometry(0.07, 0.12, h, 10), x, h / 2, z);
  b.add(p.pole, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), x, 0.25, z);
  b.add(p.pole, new THREE.CylinderGeometry(0.045, 0.045, 1.3, 8), x + ax * 0.6, h - 0.05, z + az * 0.6, -dir, 0, Math.PI / 2);
  b.add(p.lampHead, rounded(0.7, 0.14, 0.32, 0.06, 2), x + ax * 1.2, h - 0.1, z + az * 1.2, -dir);
  b.add(p.bulb, new THREE.BoxGeometry(0.56, 0.03, 0.22), x + ax * 1.2, h - 0.18, z + az * 1.2, -dir, 0, 0, { noShadow: true });
  return new THREE.Vector3(x + ax * 1.2, h - 0.45, z + az * 1.2);
}

export function decals(parent, count, area, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62); grd.addColorStop(0, 'rgba(10,8,6,.55)'); grd.addColorStop(0.6, 'rgba(10,8,6,.3)'); grd.addColorStop(1, 'rgba(10,8,6,0)');
  g.fillStyle = grd; g.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = 40 + hash(i, seed, 2) * 22; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), im = new THREE.InstancedMesh(geo, m, count), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const s = 1 + hash(i, seed, 4) * 3.5; q.setFromEuler(e.set(0, hash(i, seed, 5) * 6.3, 0));
    M4.compose(new THREE.Vector3((hash(i, seed, 6) - 0.5) * area[0], 0.015, (hash(i, seed, 7) - 0.5) * area[1]), q, new THREE.Vector3(s, 1, s * (0.6 + hash(i, seed, 8) * 0.6)));
    im.setMatrixAt(i, M4);
  }
  im.receiveShadow = true; parent.add(im); return im;
}
