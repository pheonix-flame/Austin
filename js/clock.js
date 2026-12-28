const KEY = 'gfx-tod';
export const TOD_KEY = KEY;
export const TOD_MODES = [['auto', 'Auto'], ['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night']];
const PRESET = { day: 13, sunset: 18.35, night: 22.5 };
const qs = new URLSearchParams(location.search);
export const forcedHour = qs.has('hour') && qs.get('hour') !== '' && Number.isFinite(Number(qs.get('hour'))) ? ((Number(qs.get('hour')) % 24) + 24) % 24 : null;
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

export const todMode = () => { const m = read(KEY, 'auto'); return TOD_MODES.some(([k]) => k === m) ? m : 'auto'; };
export function setTodMode(m) { write(KEY, m); window.dispatchEvent(new CustomEvent('todchange', { detail: m })); }
export function clockHour() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
export function targetHour() { if (forcedHour !== null) return forcedHour; const m = todMode(); return m === 'auto' ? clockHour() : PRESET[m]; }
export function sunElevation(h) { return Math.sin(((h - 6) / 12) * Math.PI) * 62; }
export function phaseName(h) {
  const e = sunElevation(h), am = h < 12;
  if (e < -6) return 'Night';
  if (e < 8) return am ? 'Dawn' : 'Sunset';
  if (e < 30) return am ? 'Morning' : 'Afternoon';
  return 'Midday';
}
