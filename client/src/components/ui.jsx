import { cloneElement, useEffect, useRef, useState } from 'react';
import { ARM_MS } from '../lib/constants.js';
import { catOf, stageOf, hashIdx, initials } from '../lib/util.js';

const ICONS = {
  logo: (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="var(--brand)" /><rect x="5" y="6" width="4" height="12" rx="1.2" fill="var(--on-brand)" /><rect x="10.5" y="6" width="4" height="8" rx="1.2" fill="var(--on-brand)" /><rect x="16" y="6" width="3" height="5" rx="1.2" fill="var(--on-brand)" /></svg>
  ),
  type: (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect width="16" height="16" rx="3" fill="var(--c-blue)" /><path d="M8 3.2 12.2 5.5v5L8 12.8 3.8 10.5v-5z" fill="none" stroke="var(--on-icon)" strokeWidth="1.4" strokeLinejoin="round" /><path d="M3.8 5.5 8 7.8l4.2-2.3M8 7.8v5" fill="none" stroke="var(--on-icon)" strokeWidth="1.4" strokeLinejoin="round" /></svg>
  ),
  flag: (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 1.75a.75.75 0 0 1 .75.75V3h7.9a.6.6 0 0 1 .5.93L11.2 6.5l1.45 2.57a.6.6 0 0 1-.52.9H4.25v5.28a.75.75 0 0 1-1.5 0V2.5a.75.75 0 0 1 .75-.75z" fill="currentColor" /></svg>
  ),
  clip: (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10.5 4.5 5.8 9.2a1.4 1.4 0 0 0 2 2l5-5a2.8 2.8 0 0 0-4-4L3.6 7.4a4.2 4.2 0 0 0 6 6L13.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
  palette: (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 2.5a7.5 7.5 0 1 0 0 15c1 0 1.6-.7 1.6-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1 0-.8.7-1.5 1.5-1.5h1.8a3.4 3.4 0 0 0 3.4-3.4C17.5 5.6 14.1 2.5 10 2.5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><circle cx="6.3" cy="10" r="1.1" fill="currentColor" /><circle cx="7.8" cy="6.4" r="1.1" fill="currentColor" /><circle cx="11.6" cy="5.6" r="1.1" fill="currentColor" /><circle cx="14.4" cy="8.2" r="1.1" fill="currentColor" /></svg>
  ),
  chev: (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
};

export function Icon({ name, className }) {
  const svg = ICONS[name];
  return className ? cloneElement(svg, { className }) : svg;
}

export function Avatar({ name }) {
  return <span className={'av a' + (name ? hashIdx(name) : 0)} aria-hidden="true">{name ? initials(name) : '?'}</span>;
}

export function Loz({ stage }) {
  return <span className={'loz ' + catOf(stage)}>{stageOf(stage).name}</span>;
}

/* a destructive button that needs a second click within 4 s; the second click of a double-click never confirms */
export function ConfirmButton({ label, armedLabel, onConfirm, className = 'btn danger', disabled, ...rest }) {
  const [armed, setArmed] = useState(false);
  const at = useRef(0), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const click = () => {
    if (armed) {
      if (Date.now() - at.current < ARM_MS) return;
      clearTimeout(timer.current); setArmed(false); onConfirm(); return;
    }
    at.current = Date.now(); setArmed(true); clearTimeout(timer.current);
    timer.current = setTimeout(() => setArmed(false), 4000);
  };
  return <button type="button" className={className} disabled={disabled} onClick={click} {...rest}>{armed ? armedLabel : label}</button>;
}

/* a native <dialog> opened as a modal while `open` is true; Escape or the backdrop's close event calls onClose */
export function Dialog({ open, onClose, children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return <dialog ref={ref} onClose={onClose} {...rest}>{open ? children : null}</dialog>;
}
