import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { TOD_MODES, todMode, setTodMode, clockHour, targetHour, sunElevation, phaseName } from './clock.js';
export { TOD_MODES, todMode, setTodMode, clockHour, targetHour, sunElevation, phaseName };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = (h) => new THREE.Color(h);
const lerpC = (out, a, b, t) => out.copy(a).lerp(b, t);


export function lightState(h) {
  const e = sunElevation(h);
  return { e, day: smooth(-4, 10, e), golden: e > -8 ? 1 - smooth(3, 24, e) : 0, lamps: 1 - smooth(-5, 4, e), stars: 1 - smooth(-10, -2, e) };
}


const SKY_SHADER_GAIN = 'uniform float skyGain;\nuniform float nightMix;\n';
function patchSky(sky) {
  const m = sky.material;
  m.uniforms.skyGain = { value: 1 }; m.uniforms.nightMix = { value: 0 };
  m.fragmentShader = SKY_SHADER_GAIN + m.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'vec3 nightCol = mix( vec3( 0.012, 0.022, 0.05 ), vec3( 0.0015, 0.003, 0.009 ), clamp( direction.y * 1.8, 0.0, 1.0 ) ); gl_FragColor = vec4( mix( retColor * skyGain, nightCol, nightMix ), 1.0 );');
  return sky;
}

function starField() {
  const n = 900, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = Math.random() * 0.95 + 0.05, th = u * Math.PI * 2, y = v, r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3);
    const b = 0.25 + Math.random() ** 4 * 1.5, w = Math.random();
    col.set([b * (0.85 + 0.15 * w), b * 0.92, b * (1.05 - 0.15 * w)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size: 1.3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const p = new THREE.Points(g, m); p.renderOrder = -9; p.frustumCulled = false;
  return p;
}
function moonDisc() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 10, 64, 64, 64); grd.addColorStop(0, 'rgba(235,240,255,1)'); grd.addColorStop(0.36, 'rgba(225,232,250,1)'); grd.addColorStop(0.42, 'rgba(160,180,230,.35)'); grd.addColorStop(1, 'rgba(120,140,200,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(150,160,185,.35)'; [[52, 54, 9], [74, 70, 6], [60, 78, 5], [76, 48, 4]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
  s.renderOrder = -8; s.frustumCulled = false;
  return s;
}

const COL = {
  sunHigh: C(0xfff4e4), sunLow: C(0xff9654), moon: C(0x9db4ff),
  hemiDay: C(0xcfe0ff), hemiGold: C(0xffc4a0), hemiNight: C(0x4e6494),
  groundDay: C(0x4a4136), groundNight: C(0x181a22),
  fogDay: C(0xb4c4d4), fogGold: C(0xc98a62), fogNight: C(0x070b16),
};

export function createDaylight(renderer, scene, opts = {}) {
  const o = { radius: 150, fog: [30, 140], sunDist: 90, shadowRange: 40, indoorNight: false, hemi: 0.55, sunPower: 3, exposure: 1, onChange: null, ...opts };
  const sky = patchSky(new Sky()); sky.scale.setScalar(o.radius * 2); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  const U = sky.material.uniforms; U.mieDirectionalG.value = 0.8;
  const stars = starField(); stars.scale.setScalar(o.radius * 0.9); scene.add(stars);
  const moon = moonDisc(); moon.scale.setScalar(o.radius * 0.07); scene.add(moon);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.5); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2); key.castShadow = true; scene.add(key); scene.add(key.target);
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.fog = new THREE.Fog(0x000000, o.fog[0], o.fog[1]);

  const envScene = new THREE.Scene(), envSky = patchSky(new Sky()); envSky.scale.setScalar(100); envScene.add(envSky);
  const envU = envSky.material.uniforms;
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, envEnabled = true;

  const lamps = [], glows = [];
  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), keyDir = new THREE.Vector3(), focus = new THREE.Vector3(), tmp = new THREE.Vector3();
  const right = new THREE.Vector3(), up2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const tc = new THREE.Color();
  let hour = targetHour(), goal = hour, acc = 0, envAcc = 99, state = lightState(hour), lastPhase = '';

  function dirs(h) {
    const t = (h - 6) / 12, e = THREE.MathUtils.degToRad(sunElevation(h)), az = t * Math.PI;
    sunDir.set(Math.cos(az) * Math.cos(e), Math.sin(e), (0.35 - Math.sin(az) * 0.65) * Math.cos(e)).normalize();
    const me = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(-sunElevation(h), 28, 55));
    moonDir.set(-sunDir.x, 0, -sunDir.z); if (moonDir.lengthSq() < 1e-4) moonDir.set(-0.6, 0, 0.4); moonDir.normalize().multiplyScalar(Math.cos(me)); moonDir.y = Math.sin(me); moonDir.normalize();
  }

  function apply() {
    dirs(hour); state = lightState(hour);
    const { e, day, golden, lamps: lampOn, stars: starOn } = state;
    U.sunPosition.value.copy(sunDir); envU.sunPosition.value.copy(sunDir);
    const turb = 4 + golden * 6, ray = 1 + golden * 1.6 + (1 - day) * 0.6;
    U.turbidity.value = envU.turbidity.value = turb; U.rayleigh.value = envU.rayleigh.value = ray;
    U.mieCoefficient.value = envU.mieCoefficient.value = 0.004 + golden * 0.004;
    envU.mieDirectionalG.value = 0.7;
    U.skyGain.value = 0.42 + 0.18 * day; envU.skyGain.value = 0.32 + 0.1 * day; U.nightMix.value = (1 - smooth(-9, 1, e)) * 0.92; envU.nightMix.value = U.nightMix.value * 0.8;
    const sunI = o.sunPower * smooth(-4, 3, e) * (0.5 + 0.5 * smooth(5, 35, e)), moonI = 0.95 * (1 - smooth(-8, -3, e));
    if (sunI >= moonI) { keyDir.copy(sunDir); lerpC(key.color, COL.sunLow, COL.sunHigh, smooth(2, 32, e)); key.intensity = sunI; }
    else { keyDir.copy(moonDir); key.color.copy(COL.moon); key.intensity = moonI; }
    if (o.indoorNight) {
      const k = lampOn;
      if (k > 0.01) { keyDir.lerp(tmp.set(0.18, 1, 0.25).normalize(), k).normalize(); key.color.lerp(tc.set(0xfff0dc), k); key.intensity = key.intensity * (1 - k) + 1.6 * k; }
    }
    lerpC(hemi.color, COL.hemiNight, COL.hemiDay, day); hemi.color.lerp(COL.hemiGold, golden * day * 0.6);
    lerpC(hemi.groundColor, COL.groundNight, COL.groundDay, day);
    hemi.intensity = o.hemi * (1.25 - 0.25 * day + golden * day * 0.5) + (o.indoorNight ? lampOn * 0.35 : 0);
    lerpC(scene.fog.color, COL.fogNight, COL.fogDay, day); scene.fog.color.lerp(COL.fogGold, golden * day * 0.75);
    stars.material.opacity = starOn * 0.9; stars.visible = starOn > 0.01;
    moon.material.opacity = 1 - smooth(-6, 6, e); moon.visible = moon.material.opacity > 0.01;
    renderer.toneMappingExposure = o.exposure * (1 + 0.55 * (1 - day) + 0.15 * golden * day);
    lamps.forEach((l) => (l.light.intensity = l.base * lampOn));
    glows.forEach((g) => { g.mat.emissiveIntensity = g.base * (g.always ? Math.max(g.always, lampOn) : lampOn); });
    const ph = phaseName(hour); if (ph !== lastPhase) { lastPhase = ph; o.onChange?.(ph, state); }
  }

  function rebuildEnv() {
    if (!envEnabled) { if (envRT) { envRT.dispose(); envRT = null; } scene.environment = null; return; }
    const rt = pmrem.fromScene(envScene, 0, 0.1, 400);
    scene.environment = rt.texture; envRT?.dispose(); envRT = rt;
  }

  function fit(camPos, center) {
    focus.copy(center || camPos);
    const range = key.shadow.camera.right, size = key.shadow.mapSize.x, texel = (2 * range) / size;
    right.crossVectors(UP, keyDir); if (right.lengthSq() < 1e-6) right.set(1, 0, 0); right.normalize(); up2.crossVectors(keyDir, right).normalize();
    const a = Math.round(focus.dot(right) / texel) * texel, b = Math.round(focus.dot(up2) / texel) * texel, c = focus.dot(keyDir);
    key.target.position.copy(right).multiplyScalar(a).addScaledVector(up2, b).addScaledVector(keyDir, c);
    key.position.copy(key.target.position).addScaledVector(keyDir, o.sunDist);
  }

  function setShadow(range, size) {
    const cam = key.shadow.camera; Object.assign(cam, { left: -range, right: range, top: range, bottom: -range, near: 1, far: o.sunDist + range * 2 }); cam.updateProjectionMatrix();
    if (key.shadow.mapSize.x !== size) { key.shadow.mapSize.set(size, size); key.shadow.map?.dispose(); key.shadow.map = null; }
  }
  setShadow(o.shadowRange, 2048);

  function update(dt, camPos, center) {
    acc += dt; envAcc += dt;
    if (acc > 60) { acc = 0; goal = targetHour(); }
    if (Math.abs(goal - hour) > 1e-4) {
      let d = goal - hour; if (d > 12) d -= 24; if (d < -12) d += 24;
      const step = Math.sign(d) * Math.min(Math.abs(d), Math.max(dt * 6, Math.abs(d) * dt * 2.5));
      hour = (hour + step + 24) % 24; apply();
      if (envAcc > 0.3) { envAcc = 0; rebuildEnv(); }
    } else if (envAcc > 60) { envAcc = 0; rebuildEnv(); }
    if (camPos) { sky.position.copy(camPos); stars.position.copy(camPos); moon.position.copy(camPos).addScaledVector(moonDir, o.radius * 0.8); fit(camPos, center); }
  }

  window.addEventListener('todchange', () => { goal = targetHour(); envAcc = 99; });
  apply(); rebuildEnv();

  return {
    sky, key, hemi, stars, moon,
    get hour() { return hour; }, get state() { return state; }, get phase() { return phaseName(hour); },
    lamp(light, base) { lamps.push({ light, base }); light.intensity = base * state.lamps; return light; },
    glow(mat, base, always = 0) { glows.push({ mat, base, always }); mat.emissiveIntensity = base * Math.max(always, state.lamps); return mat; },
    setShadow, setEnv(on) { envEnabled = on; rebuildEnv(); },
    setHemi(v) { o.hemi = v; apply(); },
    jump() { hour = goal = targetHour(); apply(); rebuildEnv(); },
    update, apply,
  };
}
