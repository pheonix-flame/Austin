import { TOD_KEY, targetHour, sunElevation } from './clock.js';

const root = document.documentElement;
export const isLight = () => root.dataset.theme === 'light';

export function themed(dark, light) {
  return new Proxy({}, { get: (_, k) => (isLight() ? light : dark)[k] ?? dark[k] });
}

export function applyPageTheme() {
  const set = () => {
    const next = sunElevation(targetHour()) > 4 ? 'light' : 'dark';
    if (root.dataset.theme === next) return;
    root.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'light' ? '#f3f1ea' : '#0d0d0c');
    window.dispatchEvent(new Event('themechange'));
    window.dispatchEvent(new Event('resize'));
  };
  set();
  setInterval(set, 60000);
  window.addEventListener('todchange', set);
  window.addEventListener('storage', (e) => { if (e.key === TOD_KEY) set(); });
}
