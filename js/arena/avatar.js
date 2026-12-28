import * as THREE from 'three';
import { mat, rounded, Batch } from '../gfx/materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeGun } from '../gfx/guns.js';

const skinTones = [0x8d5524, 0xc68642, 0x5c3a21, 0xe0ac69, 0x3b2219, 0xa86b3c];
const Y = new THREE.Vector3(0, 1, 0);

function taper(r0, r1, seg = 12) { const g = new THREE.CylinderGeometry(r1, r0, 1, seg, 1); g.translate(0, 0.5, 0); return g; }
function lathe(pts, seg = 18) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
const sph = new THREE.SphereGeometry(1, 16, 12), dome = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
const body = lathe([[0.001, 0], [0.15, 0.01], [0.158, 0.14], [0.182, 0.3], [0.196, 0.43], [0.19, 0.5], [0.15, 0.57], [0.06, 0.61], [0.001, 0.615]]);
const thighG = taper(0.088, 0.066), shinG = taper(0.064, 0.047), upperG = taper(0.05, 0.043, 10), foreG = taper(0.043, 0.035, 10);
const neckG = taper(0.052, 0.048, 10), bootG = rounded(0.115, 0.12, 0.27, 0.035, 2), soleG = rounded(0.12, 0.035, 0.285, 0.012, 1);
const gloveG = (() => { const a = rounded(0.058, 0.085, 0.1, 0.022, 2).toNonIndexed(), t = new THREE.CapsuleGeometry(0.016, 0.045, 3, 6).toNonIndexed(); t.rotateX(0.5); t.translate(0.03, -0.01, 0.03); [a, t].forEach((g) => g.deleteAttribute('uv')); const r = mergeGeometries([a, t]); r.translate(0, 0.035, 0); return r; })();
const gloveL = gloveG.clone().scale(-1, 1, 1);
const glassG = new THREE.CylinderGeometry(0.114, 0.114, 0.032, 20, 1, true, -1.2, 2.4);
const UPPER = 0.31, FORE = 0.3;
const GRIP = {
  pistol: { at: [-0.03, -0.01, 0.5], poleR: [-0.6, -1, -0.2], poleL: [0.6, -1, -0.2] },
  default: { at: [-0.1, -0.02, 0.28], poleR: [-0.7, -1.3, -0.3], poleL: [0.3, -1, 0] },
};

export function makeSoldier(color) {
  const g = new THREE.Group();
  const kit = mat('cloth', { color: 0x4b5040, normal: 1.1 });
  const vest = mat('cloth', { color, normal: 1.3 });
  const strap = mat('cloth', { color: 0x2b2d26 });
  const boot = mat('micro', { color: 0x1c1a17, roughness: 0.62 });
  const glove = mat('micro', { color: 0x262522, roughness: 0.75 });
  const skin = new THREE.MeshStandardMaterial({ color: skinTones[Math.floor(Math.random() * skinTones.length)], roughness: 0.58 });
  const lens = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.08, metalness: 0.7, envMapIntensity: 1.2 });

  const legs = [], knees = [];
  [-1, 1].forEach((sx) => {
    const hip = new THREE.Group(); hip.position.set(sx * 0.1, 0.92, 0); g.add(hip);
    const hb = new Batch();
    hb.add(kit, thighG, 0, -0.44, 0, 0, 0, 0, { scale: [1, 0.46, 1.05] });
    hb.add(strap, rounded(0.07, 0.11, 0.05, 0.015, 1), sx * 0.075, -0.2, 0.02, 0, 0, sx * 0.08);
    hb.build(hip);
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    const kb = new Batch();
    kb.add(kit, shinG, 0, -0.42, 0, 0, 0, 0, { scale: [1, 0.42, 1.05] });
    kb.add(strap, rounded(0.1, 0.1, 0.05, 0.02, 2), 0, -0.02, 0.06);
    kb.add(boot, bootG, 0, -0.43, 0.045);
    kb.add(boot, soleG, 0, -0.475, 0.045);
    kb.build(knee);
    legs.push(hip); knees.push(knee);
  });

  const torso = new THREE.Group(); torso.position.y = 0.95; g.add(torso);
  const tb = new Batch();
  tb.add(kit, body, 0, -0.03, 0, 0, 0, 0, { scale: [1, 1, 0.66] });
  tb.add(kit, rounded(0.34, 0.2, 0.23, 0.07, 2), 0, -0.05, 0);
  tb.add(strap, rounded(0.36, 0.055, 0.25, 0.02, 1), 0, 0.03, 0);
  [-0.12, 0.12].forEach((x) => tb.add(strap, rounded(0.07, 0.09, 0.06, 0.015, 1), x, 0.02, 0.12));
  tb.add(vest, rounded(0.33, 0.36, 0.07, 0.025, 2), 0, 0.33, 0.115);
  tb.add(vest, rounded(0.33, 0.38, 0.07, 0.025, 2), 0, 0.33, -0.115);
  tb.add(vest, rounded(0.39, 0.13, 0.25, 0.04, 2), 0, 0.22, 0);
  [-0.18, 0.18].forEach((x) => tb.add(vest, rounded(0.06, 0.03, 0.28, 0.012, 1), x * 0.62, 0.53, 0, 0, 0, x > 0 ? -0.25 : 0.25));
  [-0.1, 0, 0.1].forEach((x) => tb.add(strap, rounded(0.085, 0.13, 0.05, 0.015, 1), x, 0.25, 0.165));
  tb.add(strap, rounded(0.12, 0.06, 0.04, 0.012, 1), 0.07, 0.42, 0.162);
  tb.add(kit, rounded(0.27, 0.3, 0.11, 0.04, 2), 0, 0.33, -0.2);
  tb.add(strap, rounded(0.2, 0.08, 0.05, 0.015, 1), 0, 0.2, -0.26);
  [-0.2, 0.2].forEach((x) => tb.add(kit, sph, x, 0.49, 0, 0, 0, 0, { scale: [0.078, 0.07, 0.08] }));
  tb.add(skin, neckG, 0, 0.56, 0.005, 0, 0, 0, { scale: [1, 0.12, 1] });
  tb.build(torso);

  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  const hd = new Batch();
  hd.add(skin, sph, 0, 0.06, 0, 0, 0, 0, { scale: [0.1, 0.122, 0.112] });
  hd.add(skin, sph, 0, 0, 0.022, 0, 0, 0, { scale: [0.083, 0.07, 0.09] });
  hd.add(skin, new THREE.ConeGeometry(0.022, 0.05, 6), 0, 0.045, 0.112, 0, 1.25, 0);
  [-1, 1].forEach((s) => hd.add(skin, sph, s * 0.1, 0.055, -0.005, 0, 0, 0, { scale: [0.018, 0.033, 0.024] }));
  hd.add(lens, glassG, 0, 0.08, 0.004);
  hd.add(vest, dome, 0, 0.112, -0.008, 0, 0, 0, { scale: [0.132, 0.11, 0.145] });
  hd.add(strap, new THREE.CylinderGeometry(0.134, 0.136, 0.016, 20, 1, true), 0, 0.114, -0.008, 0, 0, 0, { scale: [1, 1, 1.1] });
  hd.add(strap, rounded(0.05, 0.03, 0.025, 0.008, 1), 0, 0.2, 0.1);
  [-1, 1].forEach((s) => hd.add(strap, rounded(0.012, 0.11, 0.018, 0.004, 1), s * 0.098, 0.02, 0.01, 0, 0, s * 0.12));
  hd.build(head);

  const arms = new THREE.Group(); arms.position.set(0, 0.48, 0.02); torso.add(arms);
  const limb = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; arms.add(x); return x; };
  const side = (s) => ({ s, upper: limb(upperG, kit), fore: limb(foreG, kit), elbow: limb(sph, kit), hand: limb(s > 0 ? gloveL : gloveG, glove), shoulder: new THREE.Vector3(s * 0.2, 0.01, s > 0 ? 0.05 : 0) });
  const armR = side(-1), armL = side(1);
  armR.elbow.scale.setScalar(0.045); armL.elbow.scale.setScalar(0.045);
  const gun = new THREE.Group(); gun.rotation.y = Math.PI; arms.add(gun);
  g.userData = { legs, knees, torso, head, arms, gun, guns: {}, armR, armL, vest, phase: Math.random() * 6 };
  return g;
}

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _h = new THREE.Vector3();
function place(mesh, a, b) { _d.subVectors(b, a); const l = _d.length(); mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(Y, _d.divideScalar(l || 1)); mesh.scale.set(1, l, 1); }
function reach(arm, target, pole) {
  const S = arm.shoulder; _d.subVectors(target, S); let d = _d.length(); _d.divideScalar(d || 1);
  d = Math.min(d, UPPER + FORE - 0.002); _h.copy(S).addScaledVector(_d, d);
  const x = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d), h = Math.sqrt(Math.max(0, UPPER * UPPER - x * x));
  _p.set(...pole).addScaledVector(_d, -_p.set(...pole).dot(_d)).normalize();
  _e.copy(S).addScaledVector(_d, x).addScaledVector(_p, h);
  place(arm.upper, S, _e); place(arm.fore, _e, _h); arm.elbow.position.copy(_e);
  arm.hand.position.copy(_h); arm.hand.quaternion.copy(arm.fore.quaternion);
}

export function setSoldierWeapon(s, w) {
  const u = s.userData;
  if (!u.guns[w]) { const g = makeGun(w, { cast: true }); u.guns[w] = g; u.gun.add(g.root); }
  Object.entries(u.guns).forEach(([k, r]) => (r.root.visible = k === w));
  const spec = GRIP[w] || GRIP.default, gun = u.guns[w];
  u.gun.position.set(...spec.at); u.gun.updateMatrix();
  const toArms = (v) => v.clone().applyAxisAngle(Y, Math.PI).add(u.gun.position);
  const [gr, fr] = gun.hands;
  reach(u.armR, toArms(gr).add(new THREE.Vector3(0, -0.02, 0)), spec.poleR);
  reach(u.armL, toArms(fr).add(new THREE.Vector3(0, -0.025, 0)), spec.poleL);
}

export function animateSoldier(s, speed, dt, pitch, alive, stance = 0) {
  const u = s.userData;
  if (!alive) { s.rotation.x = Math.min(Math.PI / 2, s.rotation.x + dt * 6); return; }
  u.pose = (u.pose ?? 0) + ((stance === 2 ? 1 : 0) - (u.pose ?? 0)) * Math.min(1, dt * 8);
  u.crouch = (u.crouch ?? 0) + ((stance === 1 ? 1 : 0) - (u.crouch ?? 0)) * Math.min(1, dt * 10);
  s.rotation.x = u.pose * Math.PI / 2;
  s.position.y += u.pose * 0.18;
  const c = u.crouch, m = Math.min(1, speed / 4);
  u.phase += dt * (2 + speed * 1.6);
  const sw = Math.sin(u.phase) * m * 0.55;
  [sw, -sw].forEach((a, i) => { u.legs[i].rotation.x = a - c * (1 - 0.4 * i) - 0.1 * c; u.knees[i].rotation.x = Math.max(0, a) * 1.1 + 0.08 * m + c * (1.85 - 0.6 * i); });
  const bob = Math.abs(Math.cos(u.phase)) * 0.03 * Math.min(1, speed / 3);
  u.legs.forEach((l) => (l.position.y = 0.92 - 0.34 * c + bob * 0.5));
  u.torso.position.y = 0.95 - 0.34 * c + bob;
  u.torso.rotation.x = 0.08 * m + c * 0.28;
  u.torso.rotation.y = Math.sin(u.phase) * 0.06 * m;
  u.arms.rotation.x = -pitch * 0.8 - u.torso.rotation.x; u.head.rotation.x = -pitch * 0.5 - u.torso.rotation.x * 0.6;
}
