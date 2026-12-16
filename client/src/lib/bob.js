/* every press makes what was pressed rock like a boat on water: a quick dip, then a few smaller swings that settle.
   Added on top of whatever it is already doing (the columns' slow float), so nothing jumps. Off when motion is off (<html data-motion>). */
const SMALL = '.btn,.chip,.pitem,.icon-btn,.status-btn,.side-add,.bg-swatch,.tabs button';

function rock(el, size) {
  const y = 3 * size, r = 1.2 * size;
  el.animate([
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: `translateY(${y}px) rotate(${-r}deg)`, offset: 0.14 },
    { transform: `translateY(${-y * 0.8}px) rotate(${r * 0.75}deg)`, offset: 0.34 },
    { transform: `translateY(${y * 0.45}px) rotate(${-r * 0.4}deg)`, offset: 0.54 },
    { transform: `translateY(${-y * 0.2}px) rotate(${r * 0.18}deg)`, offset: 0.74 },
    { transform: 'translateY(0) rotate(0deg)' },
  ], { duration: 950, easing: 'cubic-bezier(.33,.9,.4,1)', composite: 'add' });
}

export function installBob() {
  document.addEventListener('pointerdown', e => {
    if (document.documentElement.dataset.motion === 'off' || e.button > 0) return;
    const t = e.target instanceof Element ? e.target : null; if (!t) return;
    const card = t.closest('.card');
    if (card) { rock(card, 1); return; }
    const small = t.closest(SMALL);
    if (small) { rock(small, 0.5); return; }
    /* pressing a column (not a card in it) rocks the whole column, head and body together */
    const col = t.closest('[data-col]');
    if (col) document.querySelectorAll('[data-col="' + col.dataset.col + '"]').forEach(x => rock(x, 0.6));
  }, { passive: true });
}
