import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './materials.js';

let M = null;
function mats() {
  if (M) return M;
  const metal = (c, r, m = 0.85) => mat('micro', { color: c, roughness: r, metalness: m, normal: 0.08, envMapIntensity: 0.45 });
  const poly = (c, r = 0.62) => mat('stipple', { color: c, roughness: r, metalness: 0, normal: 0.18 });
  M = {
    steel: metal(0x2a2b2e, 0.46, 0.62), dark: metal(0x1b1c1f, 0.5, 0.55), bright: metal(0x8a8d92, 0.28, 0.95), brass: metal(0xb8893a, 0.3, 1),
    poly: poly(0x1d1e20), tan: poly(0x8b7656), olive: poly(0x4b5137), white: poly(0xcfcbc2, 0.45),
    wood: mat('micro', { color: 0x6b3f22, roughness: 0.5, metalness: 0, normal: 0.5 }),
    glove: mat('cloth', { color: 0x2a2b2d, normal: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1a2a3a, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.45, depthWrite: false }),
    lens: new THREE.MeshStandardMaterial({ color: 0x0c1830, roughness: 0.02, metalness: 1 }),
    red: new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }),
    glow: new THREE.MeshStandardMaterial({ color: 0x0a3a44, emissive: 0x58e6ff, emissiveIntensity: 2.2, roughness: 0.3 }),
    inner: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.6, side: THREE.DoubleSide }),
  };
  return M;
}
const sleeves = new Map();
const sleeveMat = (c) => { if (!sleeves.has(c)) sleeves.set(c, mat('cloth', { color: c, normal: 0.9 })); return sleeves.get(c); };

const rb = (w, h, d, r = 0.004, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
const cyl = (r, len, seg = 16, r2 = r, open = false) => new THREE.CylinderGeometry(r2, r, len, seg, 1, open).rotateX(Math.PI / 2);
const ring = (r, t, seg = 20) => new THREE.TorusGeometry(r, t, 8, seg);
const sph = (r) => new THREE.SphereGeometry(r, 12, 10);

function builder() {
  const parts = [];
  const e = new THREE.Euler(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  return {
    p(material, geo, x, y, z, rx = 0, ry = 0, rz = 0, tag = 'base') {
      const g = geo.index ? geo.toNonIndexed() : geo;
      m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one); g.applyMatrix4(m4);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      parts.push({ material, g, tag });
    },
    pm(material, geo, mtx, tag = 'base') {
      const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(mtx);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      parts.push({ material, g, tag });
    },
    arm(material, wrist, dir, len, r = 0.036, tag = 'base') {
      const g = new THREE.CylinderGeometry(r * 1.05, r, len, 12).toNonIndexed(), d = new THREE.Vector3(...dir).normalize();
      m4.compose(v.set(...wrist).addScaledVector(d, len / 2), q.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d), one); g.applyMatrix4(m4);
      parts.push({ material, g, tag });
    },
    build(cast) {
      const groups = {};
      for (const { material, g, tag } of parts) {
        groups[tag] ??= new Map();
        if (!groups[tag].has(material)) groups[tag].set(material, []);
        groups[tag].get(material).push(g);
      }
      const out = {};
      for (const [tag, byMat] of Object.entries(groups)) {
        const grp = new THREE.Group();
        for (const [material, geos] of byMat) { const mesh = new THREE.Mesh(mergeGeometries(geos, false), material); mesh.castShadow = cast; mesh.receiveShadow = true; grp.add(mesh); }
        out[tag] = grp;
      }
      return out;
    },
  };
}

const fing = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 8);
function hand(b, m, x, y, z, rx = 0, ry = 0, rz = 0, tag = 'base', w = 0.05, fore = false) {
  w = w || 0.05;
  const H = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  const at = (geo, px, py, pz, ex = 0, ey = 0, ez = 0) => b.pm(m, geo, H.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(ex, ey, ez)), new THREE.Vector3(1, 1, 1))), tag);
  if (!fore) {
    at(rb(w, 0.078, 0.05, 0.016), 0.002, -0.004, 0.02);
    for (let i = 0; i < 4; i++) at(fing(0.0098, w * 0.62), -0.004, 0.026 - i * 0.0185, -0.024, 0, 0, Math.PI / 2);
    at(fing(0.0105, 0.04), w * 0.46, 0.03, -0.004, Math.PI / 2 - 0.5, 0, 0);
    at(rb(w * 0.9, 0.05, 0.04, 0.014), 0.002, -0.05, 0.032);
  } else {
    at(rb(0.06, 0.026, 0.085, 0.012), -0.004, -0.032, 0);
    for (let i = 0; i < 4; i++) at(fing(0.0092, 0.036), -0.032, -0.012, -0.03 + i * 0.019);
    at(fing(0.0098, 0.045), 0.03, -0.008, 0.012, Math.PI / 2, 0, 0);
  }
}

function trigger(b, z, y = -0.012) {
  const k = mats();
  b.p(k.poly, rb(0.012, 0.006, 0.058, 0.002), 0, y - 0.017, z - 0.006);
  b.p(k.poly, rb(0.012, 0.03, 0.006, 0.002), 0, y - 0.003, z - 0.034);
  b.p(k.steel, rb(0.005, 0.02, 0.006, 0.002), 0, y, z + 0.004, 0.35);
}
function rail(b, y, z0, z1, w = 0.022) {
  const k = mats();
  b.p(k.dark, rb(w, 0.008, z1 - z0, 0.002), 0, y, (z0 + z1) / 2);
  for (let z = z0 + 0.008; z < z1 - 0.004; z += 0.02) b.p(k.dark, rb(w + 0.003, 0.004, 0.008, 0.001), 0, y + 0.004, z);
}
function prof(pts, w, bev = 0.003) {
  let s = pts;
  if (Array.isArray(pts)) { s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); }
  const d = Math.max(0.001, w - 2 * bev);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 2, curveSegments: 10 });
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 6);
  g.rotateY(-Math.PI / 2); g.translate(d / 2, 0, 0);
  return g;
}
const GRIP = [[0, 0], [0.012, -0.028], [0.008, -0.044], [0.017, -0.058], [0.013, -0.073], [0.024, -0.1], [0.06, -0.102], [0.064, -0.094], [0.046, 0]];
function grip(b, m, z, y = 0, w = 0.031) { b.p(m, prof(GRIP, w, 0.006), 0, y, z); }

const BUILD = {
  pistol(b, k) {
    b.p(k.steel, prof([[-0.145, 0.017], [-0.145, 0.041], [-0.136, 0.049], [0.043, 0.049], [0.046, 0.017]], 0.03, 0.003), 0, 0, 0, 0, 0, 0, 'slide');
    for (let i = 0; i < 6; i++) b.p(k.dark, new THREE.BoxGeometry(0.0312, 0.024, 0.0022), 0, 0.033, 0.012 + i * 0.0048, 0, 0, 0, 'slide');
    b.p(k.dark, new THREE.BoxGeometry(0.0312, 0.012, 0.04), 0.0005, 0.042, -0.03, 0, 0, 0, 'slide');
    b.p(k.dark, rb(0.004, 0.008, 0.006, 0.001), 0, 0.052, -0.138, 0, 0, 0, 'slide');
    [-1, 1].forEach((s) => b.p(k.dark, rb(0.007, 0.009, 0.007, 0.001), s * 0.0075, 0.052, 0.03, 0, 0, 0, 'slide'));
    b.p(k.bright, cyl(0.0078, 0.006), 0, 0.03, -0.147);
    b.p(k.inner, cyl(0.0048, 0.004), 0, 0.03, -0.1505);
    const fr = new THREE.Shape(); [[-0.132, 0.017], [-0.132, -0.003], [-0.074, -0.004], [-0.07, -0.03], [-0.03, -0.034], [-0.012, -0.018], [0.0, -0.016], [0.026, -0.112], [0.06, -0.11], [0.064, -0.1], [0.044, -0.012], [0.054, 0.006], [0.046, 0.017]].forEach(([x, y], i) => (i ? fr.lineTo(x, y) : fr.moveTo(x, y)));
    const hole = new THREE.Path(); [[-0.064, -0.008], [-0.062, -0.025], [-0.034, -0.027], [-0.02, -0.01]].forEach(([x, y], i) => (i ? hole.lineTo(x, y) : hole.moveTo(x, y))); fr.holes.push(hole);
    b.p(k.poly, prof(fr, 0.028, 0.004), 0, 0, 0);
    b.p(k.poly, prof([[0.004, -0.024], [0.028, -0.104], [0.058, -0.102], [0.04, -0.016]], 0.031, 0.005), 0, 0, 0);
    for (let i = 0; i < 2; i++) b.p(k.dark, new THREE.BoxGeometry(0.029, 0.004, 0.006), 0, -0.004, -0.115 + i * 0.016);
    b.p(k.steel, rb(0.005, 0.018, 0.005, 0.002), 0, -0.014, -0.045, 0.35);
    b.p(k.steel, rb(0.021, 0.094, 0.03, 0.003), 0, -0.058, 0.03, -0.3, 0, 0, 'mag');
    b.p(k.poly, rb(0.032, 0.01, 0.05, 0.003), 0, -0.108, 0.044, -0.3, 0, 0, 'mag');
    return { sight: [0, 0.0555, 0.03], muzzle: [0, 0.03, -0.16], eye: 0.32, hip: [0.15, -0.15, -0.46], hands: [[0.003, -0.06, 0.03, -0.32, 0, 0, 'base', 0.044], [-0.03, -0.066, 0.016, -0.25, 0, 0.4, 'base', 0.04]], arms: [[[0.01, -0.1, 0.07], [0.25, -0.5, 1]], [[-0.04, -0.1, 0.05], [-0.35, -0.5, 1]]] };
  },
  smg(b, k) {
    b.p(k.poly, prof([[-0.17, 0.004], [-0.17, 0.05], [-0.16, 0.058], [0.07, 0.058], [0.078, 0.045], [0.078, 0.004]], 0.042, 0.006), 0, 0, 0);
    b.p(k.dark, new THREE.BoxGeometry(0.0425, 0.014, 0.05), 0.0005, 0.04, -0.03);
    rail(b, 0.062, -0.15, 0.06);
    b.p(k.dark, rb(0.02, 0.012, 0.012, 0.002), 0, 0.071, -0.135);
    b.p(k.dark, rb(0.003, 0.012, 0.003, 0.001), 0, 0.079, -0.135);
    [-1, 1].forEach((s) => b.p(k.dark, rb(0.003, 0.018, 0.008, 0.001), s * 0.009, 0.08, -0.135));
    b.p(k.dark, rb(0.022, 0.016, 0.012, 0.002), 0, 0.072, 0.03);
    b.p(k.dark, ring(0.0075, 0.0022), 0, 0.085, 0.03);
    b.p(k.steel, cyl(0.017, 0.07, 18), 0, 0.03, -0.205);
    for (let i = 0; i < 3; i++) b.p(k.inner, new THREE.BoxGeometry(0.036, 0.008, 0.012), 0, 0.03, -0.185 - i * 0.018);
    b.p(k.steel, cyl(0.009, 0.05), 0, 0.03, -0.26);
    b.p(k.bright, cyl(0.012, 0.018), 0, 0.03, -0.28);
    b.p(k.poly, prof([[-0.118, 0.006], [-0.118, -0.032], [-0.06, -0.032], [-0.05, 0.006]], 0.034, 0.004), 0, 0, 0);
    b.p(k.steel, prof([[-0.112, -0.02], [-0.106, -0.18], [-0.07, -0.178], [-0.066, -0.02]], 0.025, 0.003), 0, 0, 0, 0, 0, 0, 'mag');
    b.p(k.poly, rb(0.031, 0.012, 0.046, 0.003), 0, -0.183, -0.088, 0, 0, 0, 'mag');
    trigger(b, 0.0, 0.0);
    grip(b, k.poly, 0.02, 0.004);
    [-1, 1].forEach((s) => b.p(k.steel, cyl(0.005, 0.07, 8), s * 0.018, 0.012, 0.11));
    b.p(k.steel, rb(0.042, 0.012, 0.01, 0.003), 0, 0.012, 0.145);
    return { sight: [0, 0.085, 0.03], muzzle: [0, 0.03, -0.29], eye: 0.2, hip: [0.15, -0.18, -0.46], hands: [[0.003, -0.045, 0.05, -0.32], [-0.008, -0.004, -0.2, -0.05, 0, 0.4]], arms: [[[0.015, -0.09, 0.09], [0.35, -0.4, 1]], [[-0.03, -0.04, -0.16], [-0.6, -0.45, 0.8]]] };
  },
  ar(b, k, o = {}) {
    const furn = o.furn || k.tan, body = o.body || k.steel;
    b.p(body, prof([[-0.124, 0.023], [-0.124, -0.008], [-0.12, -0.048], [-0.05, -0.048], [-0.045, -0.01], [0.075, -0.01], [0.09, 0.004], [0.09, 0.023]], 0.034, 0.004), 0, 0, 0);
    b.p(body, prof([[-0.17, 0.022], [-0.17, 0.064], [0.085, 0.064], [0.085, 0.048], [0.095, 0.03], [0.095, 0.022]], 0.036, 0.004), 0, 0, 0);
    b.p(k.dark, new THREE.BoxGeometry(0.0365, 0.014, 0.06), 0.0005, 0.044, -0.02);
    b.p(k.dark, cyl(0.007, 0.018, 10).rotateY(Math.PI / 2), 0.022, 0.05, 0.03);
    b.p(k.dark, rb(0.04, 0.009, 0.02, 0.002), 0, 0.066, 0.08);
    rail(b, 0.072, -0.42, 0.08);
    b.p(furn, prof([[-0.47, 0.016], [-0.47, 0.062], [-0.462, 0.067], [-0.172, 0.067], [-0.168, 0.016], [-0.18, 0.012], [-0.46, 0.012]], 0.046, 0.009), 0, 0, 0);
    for (let i = 0; i < 4; i++) b.p(k.inner, new THREE.BoxGeometry(0.047, 0.012, 0.032), 0, 0.034, -0.22 - i * 0.065);
    b.p(k.steel, cyl(0.0095, 0.16), 0, 0.04, -0.55);
    b.p(k.dark, rb(0.024, 0.026, 0.024, 0.004), 0, 0.044, -0.49);
    b.p(k.dark, cyl(0.014, 0.055, 12), 0, 0.04, -0.655);
    for (let i = 0; i < 3; i++) b.p(k.inner, new THREE.BoxGeometry(0.03, 0.006, 0.007), 0, 0.048, -0.64 - i * 0.012);
    if (o.straightMag) b.p(k.poly, prof([[-0.118, -0.04], [-0.108, -0.17], [-0.046, -0.168], [-0.055, -0.04]], 0.028, 0.004), 0, 0, 0, 0, 0, 0, 'mag');
    else { const s = new THREE.Shape(); s.moveTo(-0.118, -0.04); s.quadraticCurveTo(-0.114, -0.15, -0.075, -0.21); s.lineTo(-0.02, -0.19); s.quadraticCurveTo(-0.05, -0.125, -0.055, -0.04); s.closePath(); b.p(k.poly, prof(s, 0.026, 0.003), 0, 0, 0, 0, 0, 0, 'mag'); }
    for (const [a, c] of [[-0.11, 0.05], [-0.085, 0.07]]) b.p(k.dark, new THREE.BoxGeometry(0.0265, 0.004, 0.04), 0, -0.06 + a * 0.2, -0.085 + c * 0.1, 0, 0, 0, 'mag');
    trigger(b, 0.0, -0.01);
    grip(b, furn, 0.02, -0.008);
    b.p(k.dark, cyl(0.016, 0.12, 14), 0, 0.03, 0.15);
    b.p(furn, prof([[0.13, 0.054], [0.315, 0.058], [0.322, -0.05], [0.296, -0.056], [0.2, -0.006], [0.13, 0.004]], 0.042, 0.008), 0, 0, 0);
    b.p(k.poly, prof([[0.318, 0.06], [0.33, 0.06], [0.336, -0.054], [0.322, -0.054]], 0.044, 0.004), 0, 0, 0);
    if (o.holo) {
      b.p(k.dark, rb(0.036, 0.016, 0.08, 0.004), 0, 0.084, -0.05);
      [-1, 1].forEach((s) => b.p(k.dark, prof([[-0.085, 0.09], [-0.08, 0.138], [-0.02, 0.138], [-0.015, 0.09]], 0.006, 0.0015), s * 0.024, 0, 0));
      b.p(k.dark, rb(0.054, 0.006, 0.065, 0.002), 0, 0.138, -0.05);
      b.p(k.glass, new THREE.PlaneGeometry(0.042, 0.042), 0, 0.114, -0.07);
      b.p(k.red, ring(0.0045, 0.0005, 24), 0, 0.114, -0.071);
      b.p(k.red, sph(0.0008), 0, 0.114, -0.071);
      return { sight: [0, 0.114, -0.02], muzzle: [0, 0.04, -0.685], eye: 0.2, hip: [0.15, -0.2, -0.5], hands: [[0.003, -0.05, 0.05, -0.36], [-0.012, 0.012, -0.34, 0, 0, 0.35]], arms: [[[0.015, -0.095, 0.1], [0.35, -0.4, 1]], [[-0.035, -0.02, -0.3], [-0.6, -0.45, 0.8]]] };
    }
    b.p(k.dark, rb(0.03, 0.018, 0.05, 0.004), 0, 0.084, -0.07);
    b.p(k.dark, cyl(0.022, 0.056, 20, 0.022, true), 0, 0.114, -0.07);
    b.p(k.dark, ring(0.022, 0.0035, 24), 0, 0.114, -0.098);
    b.p(k.dark, ring(0.022, 0.0035, 24), 0, 0.114, -0.042);
    b.p(k.dark, cyl(0.007, 0.016, 10).rotateX(Math.PI / 2), 0, 0.14, -0.07);
    b.p(k.dark, cyl(0.007, 0.016, 10).rotateY(Math.PI / 2), 0.026, 0.114, -0.07);
    b.p(k.glass, new THREE.CircleGeometry(0.019, 24), 0, 0.114, -0.095);
    b.p(k.red, sph(0.0011), 0, 0.114, -0.094);
    return { sight: [0, 0.114, -0.04], muzzle: [0, 0.04, -0.685], eye: 0.2, hip: [0.15, -0.2, -0.5], hands: [[0.003, -0.05, 0.05, -0.36], [-0.012, 0.012, -0.34, 0, 0, 0.35]], arms: [[[0.015, -0.095, 0.1], [0.35, -0.4, 1]], [[-0.035, -0.02, -0.3], [-0.6, -0.45, 0.8]]] };
  },
  rifle(b, k) { return BUILD.ar(b, k, { furn: k.olive, body: mats().tan, straightMag: true, holo: true }); },
  shotgun(b, k) {
    b.p(k.steel, prof([[-0.12, -0.012], [-0.12, 0.05], [-0.11, 0.058], [0.07, 0.058], [0.08, 0.04], [0.08, -0.012]], 0.04, 0.005), 0, 0, 0);
    b.p(k.inner, new THREE.BoxGeometry(0.0405, 0.02, 0.07), 0.0005, 0.03, -0.03);
    b.p(k.steel, cyl(0.0125, 0.5, 18), 0, 0.04, -0.37);
    b.p(k.inner, cyl(0.0095, 0.004), 0, 0.04, -0.621);
    b.p(k.dark, cyl(0.012, 0.42, 14), 0, 0.012, -0.33);
    b.p(k.dark, rb(0.03, 0.05, 0.022, 0.006), 0, 0.026, -0.52);
    b.p(k.dark, rb(0.008, 0.006, 0.5, 0.002), 0, 0.055, -0.37);
    b.p(k.brass, sph(0.0045), 0, 0.061, -0.612);
    b.p(k.dark, rb(0.014, 0.006, 0.012, 0.002), 0, 0.058, 0.06);
    b.p(k.wood, prof([[-0.37, -0.008], [-0.37, 0.026], [-0.19, 0.026], [-0.19, -0.008], [-0.2, -0.014], [-0.36, -0.014]], 0.046, 0.01), 0, 0, 0, 0, 0, 0, 'pump');
    for (let i = 0; i < 5; i++) b.p(k.inner, new THREE.BoxGeometry(0.0475, 0.03, 0.005), 0, 0.006, -0.33 + i * 0.022, 0, 0, 0, 'pump');
    trigger(b, 0.03, -0.012);
    b.p(k.wood, prof([[0.075, 0.046], [0.2, 0.028], [0.36, 0.012], [0.37, -0.11], [0.33, -0.114], [0.16, -0.05], [0.13, -0.056], [0.1, -0.022], [0.075, -0.012]], 0.04, 0.01), 0, 0, 0);
    b.p(k.poly, prof([[0.365, 0.016], [0.385, 0.016], [0.39, -0.116], [0.368, -0.116]], 0.042, 0.005), 0, 0, 0);
    return { sight: [0, 0.061, 0.06], muzzle: [0, 0.04, -0.625], eye: 0.2, hip: [0.15, -0.19, -0.5], hands: [[0.003, -0.03, 0.13, -0.2], [-0.012, -0.012, -0.28, 0, 0, 0.35, 'pump']], arms: [[[0.015, -0.07, 0.17], [0.35, -0.4, 1]], [[-0.035, -0.04, -0.24], [-0.6, -0.45, 0.8], 'pump']] };
  },
  sniper(b, k) {
    b.p(k.steel, cyl(0.02, 0.22, 18), 0, 0.03, -0.02);
    b.p(k.steel, cyl(0.0105, 0.56, 18, 0.0145), 0, 0.03, -0.41);
    for (let i = 0; i < 4; i++) b.p(k.dark, new THREE.BoxGeometry(0.004, 0.024, 0.32), 0, 0.03, -0.42, 0, 0, i * Math.PI / 4);
    b.p(k.dark, cyl(0.018, 0.065, 12), 0, 0.03, -0.72);
    for (let i = 0; i < 3; i++) b.p(k.inner, new THREE.BoxGeometry(0.038, 0.007, 0.008), 0, 0.03, -0.705 - i * 0.016);
    b.p(k.bright, cyl(0.004, 0.05, 8).rotateY(Math.PI / 2), 0.03, 0.03, 0.05);
    b.p(k.bright, sph(0.01), 0.058, 0.026, 0.05);
    [-0.08, 0.05].forEach((z) => b.p(k.dark, rb(0.03, 0.036, 0.016, 0.004), 0, 0.062, z));
    b.p(k.dark, cyl(0.016, 0.26, 20), 0, 0.087, -0.02);
    b.p(k.dark, new THREE.CylinderGeometry(0.028, 0.017, 0.07, 22).rotateX(-Math.PI / 2), 0, 0.087, -0.185);
    b.p(k.dark, new THREE.CylinderGeometry(0.028, 0.028, 0.04, 22).rotateX(Math.PI / 2), 0, 0.087, -0.237);
    b.p(k.lens, new THREE.CircleGeometry(0.025, 22).rotateY(Math.PI), 0, 0.087, -0.2575);
    b.p(k.dark, new THREE.CylinderGeometry(0.017, 0.022, 0.06, 20).rotateX(-Math.PI / 2), 0, 0.087, 0.135);
    b.p(k.lens, new THREE.CircleGeometry(0.019, 20), 0, 0.087, 0.166);
    b.p(k.dark, new THREE.CylinderGeometry(0.01, 0.01, 0.03, 12), 0, 0.112, -0.02);
    b.p(k.dark, new THREE.CylinderGeometry(0.01, 0.01, 0.03, 12).rotateZ(Math.PI / 2), 0.025, 0.087, -0.02);
    const st = new THREE.Shape(); [[-0.44, 0.016], [0.1, 0.016], [0.16, 0.058], [0.35, 0.058], [0.37, 0.05], [0.372, -0.085], [0.335, -0.092], [0.2, -0.04], [0.155, -0.03], [0.14, -0.12], [0.105, -0.124], [0.07, -0.03], [-0.1, -0.026], [-0.43, -0.02]].forEach(([x, y], i) => (i ? st.lineTo(x, y) : st.moveTo(x, y)));
    const th = new THREE.Path(); [[0.16, -0.006], [0.2, -0.008], [0.235, 0.03], [0.17, 0.032]].forEach(([x, y], i) => (i ? th.lineTo(x, y) : th.moveTo(x, y))); st.holes.push(th);
    b.p(k.olive, prof(st, 0.05, 0.008), 0, 0, 0);
    b.p(k.poly, prof([[0.37, 0.054], [0.39, 0.054], [0.392, -0.088], [0.372, -0.088]], 0.05, 0.005), 0, 0, 0);
    trigger(b, 0.04, -0.03);
    b.p(k.steel, rb(0.03, 0.026, 0.07, 0.004), 0, -0.034, -0.03, 0, 0, 0, 'mag');
    [-1, 1].forEach((s) => b.p(k.dark, cyl(0.005, 0.16, 8), s * 0.012, -0.028, -0.34));
    return { sight: [0, 0.087, 0.17], muzzle: [0, 0.03, -0.755], eye: 0.1, hip: [0.15, -0.19, -0.52], hands: [[0.003, -0.07, 0.13, -0.42], [-0.008, -0.035, -0.28, 0, 0, 0.35]], arms: [[[0.015, -0.11, 0.17], [0.35, -0.4, 1]], [[-0.035, -0.07, -0.24], [-0.6, -0.45, 0.8]]] };
  },
  plasma(b, k) {
    b.p(k.dark, prof([[-0.32, 0.0], [-0.3, 0.058], [0.08, 0.068], [0.12, 0.04], [0.12, -0.01], [0.09, -0.03], [-0.22, -0.032]], 0.08, 0.016), 0, 0, 0);
    b.p(k.white, prof([[-0.28, 0.058], [-0.26, 0.085], [0.04, 0.09], [0.07, 0.066]], 0.066, 0.012), 0, 0, 0);
    b.p(k.glow, rb(0.012, 0.006, 0.24, 0.003), 0, 0.091, -0.11);
    [-1, 1].forEach((s) => b.p(k.glow, rb(0.004, 0.02, 0.2, 0.002), s * 0.041, 0.022, -0.1));
    b.p(k.steel, cyl(0.03, 0.16, 20), 0, 0.022, -0.4);
    for (let i = 0; i < 4; i++) b.p(k.glow, ring(0.04, 0.007, 24), 0, 0.022, -0.34 - i * 0.035);
    b.p(k.glow, cyl(0.022, 0.012, 20), 0, 0.022, -0.484);
    b.p(k.dark, rb(0.028, 0.02, 0.03, 0.004), 0, 0.1, 0.03);
    b.p(k.glow, rb(0.004, 0.006, 0.02, 0.001), 0, 0.112, 0.03);
    b.p(k.dark, rb(0.02, 0.02, 0.02, 0.004), 0, 0.104, -0.24);
    b.p(k.glow, rb(0.004, 0.008, 0.008, 0.001), 0, 0.118, -0.24);
    grip(b, k.poly, 0.02, -0.025);
    trigger(b, 0.0, -0.03);
    b.p(k.dark, rb(0.046, 0.085, 0.07, 0.01), 0, -0.065, -0.14, 0, 0, 0, 'mag');
    b.p(k.glow, rb(0.048, 0.05, 0.012, 0.002), 0, -0.065, -0.14, 0, 0, 0, 'mag');
    return { sight: [0, 0.115, 0.03], muzzle: [0, 0.022, -0.495], eye: 0.24, hip: [0.18, -0.2, -0.44], hands: [[0.003, -0.07, 0.05, -0.3], [-0.03, -0.03, -0.3, 0, 0, 0.5]], arms: [[[0.015, -0.11, 0.1], [0.35, -0.4, 1]], [[-0.05, -0.06, -0.26], [-0.6, -0.45, 0.8]]] };
  },
};

export const VM_SCALE = 1.15;

export function makeGun(id, { hands = false, sleeve = 0x3b4232, scale = 1, cast = false } = {}) {
  const k = mats(), b = builder(), fn = BUILD[id] || BUILD.ar;
  const spec = fn(b, k);
  if (hands) {
    const sl = sleeveMat(sleeve);
    spec.hands.forEach(([x, y, z, rx = 0, ry = 0, rz = 0, tag = 'base', w], i) => hand(b, k.glove, x, y, z, rx, ry, rz, tag, w, i === 1 && id !== 'pistol'));
    spec.arms.forEach(([w, d, tag = 'base']) => { b.arm(k.glove, w, d, 0.06, 0.03, tag); b.arm(sl, [w[0] + d[0] * 0.05, w[1] + d[1] * 0.05, w[2] + d[2] * 0.05], d, 0.42, 0.048, tag); });
  }
  const parts = b.build(cast);
  const root = new THREE.Group(), body = parts.base;
  root.add(body);
  const mag = parts.mag || null, slide = parts.slide || null, pump = parts.pump || null;
  [mag, slide, pump].forEach((p) => p && root.add(p));
  root.scale.setScalar(scale);
  const v = (a) => new THREE.Vector3(...a).multiplyScalar(scale);
  return { id, root, mag, slide, pump, sight: v(spec.sight), muzzle: v(spec.muzzle), eye: spec.eye, hip: new THREE.Vector3(...spec.hip), hands: spec.hands.map((h) => v(h)) };
}

export function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.translate(64, 64);
  for (let i = 0; i < 7; i++) {
    g.rotate((Math.PI * 2) / 7 + Math.random() * 0.3);
    const grd = g.createLinearGradient(0, 0, 0, -60); grd.addColorStop(0, 'rgba(255,240,200,1)'); grd.addColorStop(0.4, 'rgba(255,170,70,.8)'); grd.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = grd; g.beginPath(); g.moveTo(-7, 0); g.lineTo(0, -40 - Math.random() * 22); g.lineTo(7, 0); g.fill();
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 26); core.addColorStop(0, 'rgba(255,255,240,1)'); core.addColorStop(0.5, 'rgba(255,200,110,.85)'); core.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = core; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeFlash() {
  const t = flashTexture();
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), m); g.add(front);
  const s1 = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.22), m); s1.rotation.x = Math.PI / 2; s1.position.z = -0.08; g.add(s1);
  const s2 = s1.clone(); s2.rotation.set(Math.PI / 2, 0, Math.PI / 2); g.add(s2);
  g.renderOrder = 5;
  return { group: g, material: m, set(o) { m.opacity = o; g.visible = o > 0.01; }, spin() { front.rotation.z = Math.random() * Math.PI; g.scale.setScalar(0.8 + Math.random() * 0.5); } };
}

export class Viewmodel {
  constructor(parent, ids, { sleeve = 0x3b4232, scale = VM_SCALE } = {}) {
    this.root = new THREE.Group(); parent.add(this.root);
    this.guns = {}; this.cur = null; this.scale = scale;
    ids.forEach((id) => { const g = makeGun(id, { hands: true, sleeve, scale }); g.root.visible = false; this.root.add(g.root); this.guns[id] = g; });
    this.flash = makeFlash(); this.root.add(this.flash.group);
    this.sway = new THREE.Vector2(); this.lastYaw = null; this.lastPitch = 0; this.kick = 0; this.slideT = 0; this.swapT = 0;
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  }
  equip(id) { if (this.cur === id) return; Object.entries(this.guns).forEach(([k, g]) => (g.root.visible = k === id)); this.cur = id; this.swapT = 1; }
  get gun() { return this.guns[this.cur]; }
  muzzleLocal(out) { const g = this.gun; return out.copy(g.muzzle).applyMatrix4(g.root.matrix); }
  fire(kick = 0.05) { this.kick = Math.min(1.5, this.kick + 1); this.slideT = 1; if (this.gun?.pump) this.pumpT = 1.4; this.flash.set(1); this.flash.spin(); this.kickAmt = kick; }
  update(dt, s) {
    const g = this.gun; if (!g) return;
    const ads = s.adsT || 0, moving = s.moving || 0, bob = s.bob || 0;
    if (this.lastYaw === null) { this.lastYaw = s.yaw; this.lastPitch = s.pitch; }
    let dy = s.yaw - this.lastYaw; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    const dp = s.pitch - this.lastPitch; this.lastYaw = s.yaw; this.lastPitch = s.pitch;
    const lim = 0.08, f = 1 - ads * 0.85;
    this.sway.x += (THREE.MathUtils.clamp(dy * 0.9, -lim, lim) * f - this.sway.x) * Math.min(1, dt * 10);
    this.sway.y += (THREE.MathUtils.clamp(dp * 0.9, -lim, lim) * f - this.sway.y) * Math.min(1, dt * 10);
    this.kick = Math.max(0, this.kick - dt * 9); this.slideT = Math.max(0, this.slideT - dt * 14); this.swapT = Math.max(0, this.swapT - dt * 3.5);
    const sc = this.scale, ax = -g.sight.x, ay = -g.sight.y, az = -g.eye - g.sight.z;
    const amp = (1 - ads) * moving, sprint = s.sprint ? 1 : 0;
    const bx = Math.cos(bob * 0.5) * 0.014 * amp * (1 + sprint), by = Math.abs(Math.sin(bob * 0.5)) * 0.012 * amp * (1 + sprint);
    const breathe = Math.sin((s.t || 0) * 1.6) * 0.0018 * (1 - ads * 0.7);
    const rel = s.reload || 0, relK = rel > 0 ? Math.sin(Math.min(1, rel) * Math.PI) : 0;
    const k = this.kick * (this.kickAmt ?? 0.05) * (1 - ads * 0.4);
    g.root.position.set(
      g.hip.x + (ax - g.hip.x) * ads + bx - this.sway.x * 0.15 + sprint * 0.03,
      g.hip.y + (ay - g.hip.y) * ads - by + breathe + this.sway.y * 0.12 - relK * 0.05 - this.swapT * 0.25 - sprint * 0.03,
      g.hip.z + (az - g.hip.z) * ads + k * 1.4);
    const hy = (1 - ads) * 0.07;
    g.root.rotation.set(k * 2.2 + this.sway.y * 0.6 - relK * 0.35 - sprint * 0.25, this.sway.x * 0.8 + sprint * 0.5 + hy, -this.sway.x * 0.6 + relK * 0.5 + sprint * 0.2 + hy * 0.5);
    if (g.slide) g.slide.position.z = this.slideT * 0.03;
    if (g.mag) {
      const p = rel > 0 ? rel : 0, drop = p > 0 ? (p < 0.4 ? p / 0.4 : p < 0.55 ? 1 : p < 0.85 ? 1 - (p - 0.55) / 0.3 : 0) : 0;
      g.mag.position.set(0, -drop * 0.32, drop * 0.04); g.mag.rotation.x = drop * 0.4; g.mag.visible = !(p > 0.38 && p < 0.58);
    }
    if (g.pump) { const p = rel > 0 ? Math.abs(Math.sin(rel * Math.PI * 3)) : 0; g.pump.position.z = Math.min(1, Math.max(this.pumpT || 0, p)) * 0.07; }
    this.pumpT = Math.max(0, (this.pumpT || 0) - dt * 3);
    g.root.updateMatrix();
    this.flash.group.position.copy(g.muzzle).applyMatrix4(g.root.matrix);
    this.flash.group.quaternion.copy(g.root.quaternion);
    this.flash.set(Math.max(0, this.flash.material.opacity - dt * 22));
  }
}
