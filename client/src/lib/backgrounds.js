/* preset backgrounds the person picks from; everything but "plain" turns the board into glass panels floating over it */
/* the first one is what everyone starts with; wave = colour of the waves along the bottom */
export const BACKGROUNDS = [
  /* drawn live (lib/water.js); the gradient shows until it is ready and wherever WebGL is missing */
  { id: 'water', name: 'Mặt nước', live: true, css: 'radial-gradient(90% 70% at 50% 60%,#4cc4c6 0%,transparent 70%),linear-gradient(180deg,#1b8f9e 0%,#3fb6bb 55%,#1a7f91 100%)' },
  /* photo: Pexels 12915553, sea seen from straight above (free to use, no attribution required), with a light veil so the glass panels keep their contrast */
  { id: 'seaphoto', name: 'Ảnh biển', css: 'linear-gradient(#ffffff1f,#ffffff1f),url(/backgrounds/sea-above.jpg) center / cover no-repeat' },
  { id: 'sea', name: 'Biển nhạt', wave: '#0284c7', css: 'radial-gradient(110% 70% at 85% -10%,#ffffffcc 0%,transparent 55%),radial-gradient(90% 60% at 0% 100%,#7dd3fc80 0%,transparent 60%),linear-gradient(180deg,#f0f9ff 0%,#dbeafe 45%,#bae6fd 100%)' },
  { id: 'plain', name: 'Trơn', css: '' },
  { id: 'ocean', name: 'Biển', css: 'radial-gradient(120% 80% at 80% 0%,#7dd3fc55 0%,transparent 60%),linear-gradient(165deg,#0ea5e9 0%,#2563eb 45%,#1e3a8a 100%)' },
  { id: 'lagoon', name: 'Đầm phá', css: 'radial-gradient(90% 70% at 15% 10%,#ccfbf1 0%,transparent 60%),linear-gradient(160deg,#5eead4 0%,#22d3ee 50%,#0e7490 100%)' },
  { id: 'sunset', name: 'Hoàng hôn', css: 'radial-gradient(80% 60% at 70% 15%,#fde68a88 0%,transparent 60%),linear-gradient(170deg,#fb923c 0%,#ec4899 50%,#6d28d9 100%)' },
  { id: 'forest', name: 'Rừng', css: 'radial-gradient(90% 70% at 20% 0%,#d9f99d66 0%,transparent 60%),linear-gradient(165deg,#4d7c0f 0%,#15803d 45%,#064e3b 100%)' },
  { id: 'night', name: 'Đêm', css: 'radial-gradient(1.5px 1.5px at 20% 30%,#fff 50%,transparent 51%),radial-gradient(1px 1px at 70% 20%,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 85% 60%,#fffa 50%,transparent 51%),radial-gradient(1px 1px at 40% 75%,#fffa 50%,transparent 51%),radial-gradient(80% 60% at 50% 0%,#4338ca88 0%,transparent 70%),linear-gradient(180deg,#0f172a 0%,#1e1b4b 100%)' },
  { id: 'mint', name: 'Bạc hà', css: 'radial-gradient(70% 60% at 85% 10%,#fff 0%,transparent 60%),linear-gradient(160deg,#bbf7d0 0%,#a5f3fc 55%,#bae6fd 100%)' },
  { id: 'lavender', name: 'Oải hương', css: 'radial-gradient(70% 60% at 15% 5%,#fff 0%,transparent 60%),linear-gradient(160deg,#e9d5ff 0%,#fbcfe8 55%,#fde2e4 100%)' },
  { id: 'sand', name: 'Cát', css: 'radial-gradient(80% 60% at 80% 0%,#fffbeb 0%,transparent 60%),linear-gradient(165deg,#fde68a 0%,#fcd34d 40%,#d6a35c 100%)' },
];
export const bgOf = id => BACKGROUNDS.find(b => b.id === id) || BACKGROUNDS[0];

/* motion: 'on' by default (the board is meant to move); 'auto' follows the device's reduce-motion setting, 'on' / 'off' are the person's own choice; the result goes on <html data-motion> */
export const MOTIONS = [['on', 'Bật'], ['auto', 'Theo máy'], ['off', 'Tắt']];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let motionPref = 'on';
export function applyMotion(pref) {
  motionPref = MOTIONS.some(m => m[0] === pref) ? pref : 'on';
  document.documentElement.dataset.motion = motionPref === 'auto' ? (reduce.matches ? 'off' : 'on') : motionPref;
}
reduce.addEventListener('change', () => applyMotion(motionPref));
export const deviceReducesMotion = () => reduce.matches;

/* the chosen background goes on <html> (data-bg + --app-bg), so the CSS switches the whole page to floating glass */
export function applyBackground(id) {
  const b = bgOf(id), root = document.documentElement;
  if (b.css) { root.dataset.bg = b.id; root.style.setProperty('--app-bg', b.css); root.style.setProperty('--wave', b.wave || '#ffffff'); }
  else { delete root.dataset.bg; root.style.removeProperty('--app-bg'); root.style.removeProperty('--wave'); }
}
