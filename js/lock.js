const COOL = 1150;

export function guardRelock(canvas, ids) {
  let until = 0, timer = 0;
  const els = () => ids.map((id) => document.getElementById(id)).filter(Boolean);
  const set = (on) => els().forEach((b) => { b.classList.toggle('cooling', on); b.toggleAttribute('data-cooling', on); });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) return;
    until = performance.now() + COOL; set(true);
    clearTimeout(timer); timer = setTimeout(() => set(false), COOL);
  });
  document.addEventListener('click', (e) => {
    const zone = e.target.closest && e.target.closest('[data-cooling]');
    if (!zone || performance.now() >= until) return;
    const b = e.target.closest('button') || zone;
    e.preventDefault(); e.stopImmediatePropagation();
    b.classList.add('cooling', 'queued');
    setTimeout(() => { b.classList.remove('queued'); b.click(); }, until - performance.now() + 20);
  }, true);
}
