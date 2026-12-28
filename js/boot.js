(() => {
  const root = document.documentElement;
  root.classList.add('booting');
  let pending = null;
  const onClick = (e) => {
    const b = e.target.closest && e.target.closest('[data-boot]');
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (pending) pending.classList.remove('waiting');
    pending = b; b.classList.add('waiting'); b.setAttribute('aria-busy', 'true');
  };
  document.addEventListener('click', onClick, true);
  window.bootReady = () => {
    root.classList.remove('booting');
    document.removeEventListener('click', onClick, true);
    if (!pending) return;
    const b = pending; pending = null;
    b.classList.remove('waiting'); b.removeAttribute('aria-busy');
    setTimeout(() => b.click(), 0);
  };
})();
