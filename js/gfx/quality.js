import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TOD_MODES, todMode, setTodMode } from '../clock.js';

const KEY = 'gfx-quality';
export const GFX_LEVELS = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
const IDX = { low: 0, medium: 1, high: 2 };
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const qs = new URLSearchParams(location.search);

export function gfxSetting() {
  if (qs.has('gfx') && (qs.get('gfx') in IDX || qs.get('gfx') === 'auto')) return qs.get('gfx');
  if (qs.has('lowfx')) return 'low';
  const v = read(KEY, 'auto'); return v in IDX ? v : 'auto';
}
export function setGfxSetting(v) { write(KEY, v); window.dispatchEvent(new CustomEvent('gfxchange', { detail: v })); }

export function createGfx(renderer, scene, camera, { isTouch = false, onLevel = () => {}, bloom = { strength: 0.32, radius: 0.45, threshold: 0.92 } } = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const dpr = window.devicePixelRatio || 1;
  let setting = gfxSetting(), level = setting === 'auto' ? (isTouch ? 1 : 2) : IDX[setting], composer = null, bloomPass = null, w = 1, h = 1, avg = 1 / 60, slow = 0, warm = 0;

  function makeComposer() {
    if (composer) return;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: isTouch ? 0 : 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), bloom.strength, bloom.radius, bloom.threshold);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }
  function dropComposer() { if (!composer) return; composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); bloomPass.dispose(); composer = null; bloomPass = null; }

  function apply() {
    const pr = level === 2 ? Math.min(dpr, isTouch ? 1.6 : 2) : level === 1 ? Math.min(dpr, isTouch ? 1.25 : 1.5) : Math.min(dpr, isTouch ? 0.85 : 1);
    renderer.setPixelRatio(pr);
    if (level === 2 && !isTouch) makeComposer(); else dropComposer();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
    onLevel(level);
  }

  function resize(width, height) {
    w = width; h = height; renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
  }

  function render() { if (composer) composer.render(); else renderer.render(scene, camera); }

  function watch(rawDt, active) {
    if (setting !== 'auto' || !active || level === 0) { slow = 0; return; }
    if (warm < 2) { warm += rawDt; return; }
    avg += (Math.min(rawDt, 0.25) - avg) * 0.05;
    slow = avg > 1 / 45 ? slow + rawDt : Math.max(0, slow - rawDt * 2);
    if (slow > 3) { slow = 0; warm = 0; avg = 1 / 60; level -= 1; apply(); }
  }

  function setLevel(v) { setting = v; level = v === 'auto' ? (isTouch ? 1 : 2) : IDX[v]; slow = 0; warm = 0; apply(); }
  window.addEventListener('gfxchange', (e) => setLevel(e.detail));

  return { get level() { return level; }, get setting() { return setting; }, get bloom() { return !!composer; }, apply, resize, render, watch, setLevel };
}

export function mountGfxSettings(root = document) {
  root.querySelectorAll('.gfx-settings').forEach((box) => {
    if (box.dataset.mounted) return; box.dataset.mounted = '1';
    const seg = (label, attr, items) => `<div class="gfx-row"><span>${label}</span><div class="seg" role="radiogroup" aria-label="${label}">${items.map(([k, n]) => `<button type="button" data-${attr}="${k}">${n}</button>`).join('')}</div></div>`;
    box.innerHTML = seg('Time of day', 'tod', TOD_MODES) + seg('Graphics', 'gfx', GFX_LEVELS);
    box.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tod]'), g = e.target.closest('[data-gfx]');
      if (t) setTodMode(t.dataset.tod);
      if (g) setGfxSetting(g.dataset.gfx);
      sync();
    });
  });
  const sync = () => {
    const tm = todMode(), gs = read(KEY, 'auto');
    document.querySelectorAll('[data-tod]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tod === tm)));
    document.querySelectorAll('[data-gfx]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gfx === gs)));
  };
  sync();
}
