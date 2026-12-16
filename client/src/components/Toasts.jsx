import { useState } from 'react';
import { S, useStore, hideToast, clearLost, copyText } from '../store.js';

/* a toast button that hid itself must not drop keyboard focus to <body> while a card is open */
function keepFocus() {
  requestAnimationFrame(() => {
    const a = document.activeElement;
    if (S.open && (!a || a === document.body)) { const c = document.getElementById('iClose'); if (c) c.focus(); }
  });
}

/* two slots stacked bottom-left: lost text (stays until closed, collapsed to one line) above the regular flag */
export function Toasts() {
  useStore();
  const [open, setOpen] = useState(false);
  const n = S.lost.length, t = S.toast;
  return (
    <div className="toasts">
      {!!n && (
        <div className="toast lost" role="alert">
          <span className="t-ico" aria-hidden="true" />
          <div className="t-body">
            <div className="t-acts">
              <span>{n} unsaved {n === 1 ? 'text' : 'texts'}</span>
              <button type="button" aria-expanded={String(open)} onClick={() => setOpen(v => !v)}>{open ? 'Hide' : 'Show'}</button>
              <button type="button" onClick={() => copyText(S.lost.map(x => x.v).join('\n\n'), null)}>{n > 1 ? 'Copy all' : 'Copy'}</button>
              <button type="button" onClick={() => { setOpen(false); clearLost(); keepFocus(); }}>Close</button>
            </div>
            {open && <ul>{S.lost.map((x, i) => <li key={i}>{x.msg + ' “' + x.v.slice(0, 300) + (x.v.length > 300 ? '…' : '') + '”'}</li>)}</ul>}
          </div>
        </div>
      )}
      {t && (
        <div className="toast" role="status" aria-live="polite" key={t.key}>
          <span className="t-ico" aria-hidden="true" />
          <div className="t-body">
            <span>{t.msg}</span>
            {t.action && <button type="button" onClick={() => { hideToast(); keepFocus(); t.action.fn(); }}>{t.action.label}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
