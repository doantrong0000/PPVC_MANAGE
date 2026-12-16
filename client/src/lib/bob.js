/* every press makes what was pressed rock like a boat on water: a quick dip, then a few smaller swings that settle.
   Added on top of whatever it is already doing (the columns' slow float), so nothing jumps. Off when motion is off (<html data-motion>). */
const SMALL = '.btn,.chip,.pitem,.icon-btn,.status-btn,.side-add,.bg-swatch,.tabs button';

const still = () => document.documentElement.dataset.motion === 'off';

/* size scales the swing; a negative size starts upward (a boat that just got lighter) */
function rock(el, size, duration = 950) {
  const y = 1.05 * size, r = 0.42 * size;
  el.animate([
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: `translateY(${y}px) rotate(${-r}deg)`, offset: 0.14 },
    { transform: `translateY(${-y * 0.8}px) rotate(${r * 0.75}deg)`, offset: 0.34 },
    { transform: `translateY(${y * 0.45}px) rotate(${-r * 0.4}deg)`, offset: 0.54 },
    { transform: `translateY(${-y * 0.2}px) rotate(${r * 0.18}deg)`, offset: 0.74 },
    { transform: 'translateY(0) rotate(0deg)' },
  ], { duration, easing: 'cubic-bezier(.33,.9,.4,1)', composite: 'add' });
}

/* the live water (when shown) takes one wave per rock, spreading out from the whole hull: column head down to the bottom of its body */
let rippleSink = null;
export function setRippleSink(fn) { rippleSink = fn; }
function ringAt(id, strength) {
  if (!rippleSink) return;
  const head = document.querySelector('.col-head[data-col="' + id + '"]'), cell = document.querySelector('.cell[data-col="' + id + '"]');
  if (!head || !cell) return;
  const a = head.getBoundingClientRect(), b = cell.getBoundingClientRect();
  rippleSink({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: a.top, bottom: b.bottom }, strength);
}

/* a card moved from one boat (column) to another: the one it left rises and rocks, the one it lands in dips under the new load */
export function rockBoats(from, to) {
  if (still()) return;
  const col = id => document.querySelectorAll('[data-col="' + id + '"]');
  col(from).forEach(el => rock(el, -0.9, 1400));
  col(to).forEach(el => rock(el, 1.6, 1600));
  ringAt(from, 0.55); ringAt(to, 1);
}
/* cards that just changed boat, so each lands with a small splash when it appears in its new column */
const landing = new Map();
export function markLanding(id) { landing.set(id, Date.now()); }
export function land(el, id) {
  const t = landing.get(id); if (!t) return;
  landing.delete(id);
  if (still() || Date.now() - t > 4000 || !el) return;
  el.animate([
    { transform: 'translateY(-4.9px) rotate(-.7deg)', opacity: 0.4 },
    { transform: 'translateY(1.4px) rotate(.42deg)', opacity: 1, offset: 0.35 },
    { transform: 'translateY(-.7px) rotate(-.21deg)', offset: 0.6 },
    { transform: 'translateY(.35px) rotate(.08deg)', offset: 0.8 },
    { transform: 'none', opacity: 1 },
  ], { duration: 900, easing: 'cubic-bezier(.33,.9,.4,1)' });
}

export function installBob() {
  document.addEventListener('pointerdown', e => {
    if (still() || e.button > 0) return;
    const t = e.target instanceof Element ? e.target : null; if (!t) return;
    const card = t.closest('.card');
    if (card) { rock(card, 1); return; }
    const small = t.closest(SMALL);
    if (small) { rock(small, 0.5); return; }
    /* pressing a column (not a card in it) rocks the whole column, head and body together */
    const col = t.closest('[data-col]');
    if (col) { document.querySelectorAll('[data-col="' + col.dataset.col + '"]').forEach(x => rock(x, 0.6)); ringAt(col.dataset.col, 0.45); }
  }, { passive: true });
}
