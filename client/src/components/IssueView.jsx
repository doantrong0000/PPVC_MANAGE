import { useEffect, useRef, useState } from 'react';
import { STAGES, SIDX, FIELD, DAY } from '../lib/constants.js';
import { stageOf, catOf, normStage, nextOf, prevOf, fileList, stepOf, fmtDT, fmtSize, daysIn, ageText, evTime, toLocalInput, LS } from '../lib/util.js';
import { assets, teams } from '../lib/backend.js';
import {
  S, useStore, openModule, canWork, canIdent, canNote, canMove, isMgr, permNote, moveTo, setHold, closeIssue,
  fieldInput, fieldCommit, fieldFocus, fieldBlur, resolveConflict, storedValue, FIELD_IDS, queueEdit, dropEdit, saveWho, hasPendingEdits,
  uploadFiles, removeFile, reattach, setActFilter, moreActs, setDraft, addNote, resolveNote, deleteNote, setEventDate, deleteOpenModule, copyText, toast,
} from '../store.js';
import { Avatar, ConfirmButton, Icon, Loz } from './ui.jsx';

const NARROW = '(max-width:860px)';
function useNarrow() {
  const [n, setN] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => {
    const mq = matchMedia(NARROW), on = () => setN(mq.matches);
    mq.addEventListener('change', on); window.addEventListener('resize', on);
    return () => { mq.removeEventListener('change', on); window.removeEventListener('resize', on); };
  }, []);
  return n;
}

/* a part of the card that starts folded to one line (its title and a short summary), so opening a card is not overwhelming;
   each person's open / closed choice per part is remembered in this browser */
function Section({ id, title, summary, headId, className = '', children }) {
  const [open, setOpen] = useState(() => LS.get('sec.' + id) === '1');
  return (
    <details className={'sec ' + className} open={open}
      onToggle={e => { const o = e.currentTarget.open; if (o !== open) { setOpen(o); LS.set('sec.' + id, o ? '1' : '0'); } }}>
      <summary>
        <span className="sec-t" id={headId} tabIndex={headId ? -1 : undefined}>{title}</span>
        {!open && !!summary && <span className="sec-s">{summary}</span>}
      </summary>
      <div className="sec-b">{children}</div>
    </details>
  );
}

/* one autosaved text field of the open card; a blur after a change saves at once (like the native change event) */
function Field({ f, as: Tag = 'input', disabled, onEnterBlur, ...rest }) {
  const atFocus = useRef(null);
  return (
    <Tag id={FIELD_IDS[f]} className="edit" value={S.fields[f]} disabled={disabled}
      onChange={e => fieldInput(f, e.target.value)}
      onFocus={() => { atFocus.current = S.fields[f]; fieldFocus(f); }}
      onBlur={() => { fieldBlur(f); if (S.fields[f] !== atFocus.current) fieldCommit(f); }}
      onKeyDown={onEnterBlur ? e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } } : undefined}
      {...rest} />
  );
}

function Conflicts() {
  const list = [...S.conflicts].filter(e => e[1].id === S.open);
  if (!list.length) return null;
  return (
    <div className="conflict" id="iConflict" role="alert">
      {list.map(([f, c]) => (
        <section key={f} aria-label={'Edit conflict in ' + FIELD[f][0]}>
          <span>“{FIELD[f][0]}” was changed by someone else while you were typing. Your version is not saved yet. The latest version:</span>
          <q>{storedValue(c.id, f) || '(empty)'}</q>
          <div>
            <button className="btn" type="button" onClick={() => resolveConflict(f, true)}>Keep mine</button>
            <button className="btn subtle" type="button" onClick={() => resolveConflict(f, false)}>Take theirs, drop mine</button>
          </div>
        </section>
      ))}
    </div>
  );
}

/* status menu (a button + menu instead of a native select, so arrow keys never move the card by themselves) */
function StageMenu({ m, targets, isBusy }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null), menu = useRef(null);
  useEffect(() => {
    if (!open) return;
    const cur = menu.current && (menu.current.querySelector('[aria-current="true"]') || menu.current.firstChild);
    if (cur) cur.focus();
    const off = e => { if (!e.target.closest('.status-wrap')) setOpen(false); };
    document.addEventListener('click', off);
    return () => document.removeEventListener('click', off);
  }, [open]);
  const close = refocus => { setOpen(false); if (refocus && btn.current) btn.current.focus(); };
  const key = e => {
    const items = [...menu.current.querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') { close(false); }
  };
  return (
    <div className="status-wrap">
      <button ref={btn} type="button" className={'status-btn ' + catOf(m.stage)} aria-haspopup="true" aria-expanded={String(open)} disabled={!targets.length || isBusy}
        aria-label={'Status: ' + stageOf(m.stage).name + (targets.length ? '. Click to change' : '')} onClick={() => setOpen(v => !v)}>
        <span>{stageOf(m.stage).name}</span><Icon name="chev" />
      </button>
      {open && (
        <div className="status-menu" role="menu" aria-label="Change status" ref={menu} onKeyDown={key}>
          {STAGES.filter(s => s.id === m.stage || canMove(m, s.id)).map(s => (
            <button key={s.id} type="button" role="menuitem" aria-current={s.id === m.stage ? 'true' : undefined}
              onClick={() => { close(true); if (s.id !== m.stage) moveTo(m.id, s.id); }}>
              <span className="no">{SIDX[s.id] + 1}</span><span className={'loz cat-' + s.cat}>{s.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* the name on one step; keeps what is being typed while saves and other people's edits redraw the list */
function StepInput({ m, s, st, skip, skipped, ed }) {
  const stored = (st && st.who) || '';
  const [v, setV] = useState(stored);
  const focused = useRef(false), atFocus = useRef('');
  useEffect(() => { if (!focused.current) setV(stored); }, [stored]);
  const key = 'who:' + s.id;
  return (
    <input className="edit" list="whoList" maxLength={40} value={v} disabled={!ed}
      placeholder={skip ? 'Step was skipped. Who did it? Type a name' : st && st.back ? 'Who is redoing this step? Type a name' : 'Who updated it? Type a name'}
      aria-label={'Who updated step ' + s.name + (skipped ? ' (skipped)' : '')}
      onChange={e => { setV(e.target.value); const id = m.id, sid = s.id; queueEdit(key, id, e.target.value.trim(), true, (val, i) => saveWho(sid, val, i)); }}
      onFocus={() => { focused.current = true; atFocus.current = v; }}
      onBlur={() => { focused.current = false; if (v !== atFocus.current) { dropEdit(key); saveWho(s.id, v.trim(), m.id); } else setV(stored); }} />
  );
}

function Steps({ m }) {
  const cur = SIDX[m.stage];
  return (
    <ol className="steps">
      {STAGES.map((s, i) => {
        const st = stepOf(m, s.id), now = i === cur, done = !!st && i <= cur, later = !!st && i > cur;
        /* a step the card jumped over has no entry; it still gets a name box, and the first name typed creates the entry */
        const skip = !st && i < cur, skipped = skip || (done && !!st.skipped);
        const ed = s.id === 'firstcut' ? canIdent(m) : canWork(m);
        return (
          <li key={s.id} className={'cat-' + s.cat + (done ? ' done' : '') + (now ? ' now' : '')}>
            <span className="dot" aria-hidden="true" />
            <span className="sname"><span>{s.name + (now ? ' (current)' : skipped ? ' (skipped)' : '')}</span><time>{done && st.t ? fmtDT(st.t) : skip ? 'skipped' : '—'}</time></span>
            {later && <span className="prev">Last time: {[st.who || null, st.t ? fmtDT(st.t) : null].filter(Boolean).join(' · ') || '—'}. See History for all of it.</span>}
            {(done || skip) && <StepInput m={m} s={s} st={st} skip={skip} skipped={skipped} ed={ed} />}
          </li>
        );
      })}
    </ol>
  );
}

function Files({ m, work }) {
  const list = fileList(m);
  const pdf = useRef(null);
  const okL = typeof m.pdfLink === 'string' && m.pdfLink.indexOf('https://') === 0;
  const summary = [list.length ? list.length + (list.length === 1 ? ' file' : ' files') : 'No files yet', m.pdfLink ? 'link' : null].filter(Boolean).join(' · ');
  return (
    <Section id="files" title="PDF files" headId="iSecFiles" summary={summary}>
      <p className="hint">Attach the drawing or a markup file so everyone can see where the problem is.</p>
      {!!list.length && <ul className="files">
        {list.map(f => (
          <li key={f.id}>
            <span className="ficon" aria-hidden="true">PDF</span>
            <span className="fmeta">
              <a className="fname" href={assets.url(f.id)} target="_blank" rel="noopener noreferrer" title={f.name || 'file.pdf'}>{f.name || 'file.pdf'}</a>
              <span className="fsub">{[f.size ? fmtSize(f.size) : null, f.who || null, f.t ? fmtDT(f.t) : null].filter(Boolean).join(' · ')}</span>
            </span>
            {work && <ConfirmButton className="linkbtn danger" label="Remove" armedLabel="Click again to remove" onConfirm={() => removeFile(m.id, f)} />}
          </li>
        ))}
      </ul>}
      {/* upload, link and copy share one row */}
      <div className="link-row">
        {work && <>
          <label className="btn" htmlFor="iUpload" tabIndex={0} role="button" onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pdf.current.click(); } }}>＋ Upload PDF</label>
          <input id="iUpload" ref={pdf} type="file" accept="application/pdf,.pdf" multiple className="vh" tabIndex={-1}
            onChange={e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) uploadFiles(files); }} />
        </>}
        <label className="vh" htmlFor="iPdfLink">PDF link or path</label>
        <Field f="pdfLink" maxLength={500} disabled={!work} placeholder={list.length ? 'Or paste a link / path' : 'No PDF yet · or paste a link / path, e.g. \\\\server\\ppvc\\0012.pdf'} />
        <button className="btn" type="button" onClick={() => copyText(S.fields.pdfLink.trim(), document.getElementById('iPdfLink'))}>Copy</button>
        {okL && <a className="ext" href={m.pdfLink} target="_blank" rel="noopener noreferrer">Open ↗</a>}
      </div>
      {!!S.upMsg.text && <p className={'up-msg' + (S.upMsg.err ? ' err' : '')} role="status">{S.upMsg.text}</p>}
    </Section>
  );
}

function EventDate({ m, e }) {
  const [v, setV] = useState(toLocalInput(evTime(e)));
  useEffect(() => { setV(toLocalInput(evTime(e))); }, [e.at, e.t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [max, setMax] = useState(toLocalInput(Date.now()));
  /* max only limits the picker: typed dates after now (a few minutes' clock slack) and a cleared box go back to the stored date */
  const change = val => {
    setV(val);
    const ms = val ? new Date(val).getTime() : NaN, reset = () => setV(toLocalInput(evTime(e)));
    if (!Number.isFinite(ms)) { reset(); return; }
    if (ms > Date.now() + 5 * 6e4) { reset(); toast('The actual date cannot be in the future.'); return; }
    if (ms !== evTime(e)) setEventDate(m.id, e, ms);
  };
  return (
    <label className="chk">Actual date sent / returned
      <input type="datetime-local" aria-label="Actual date of this move" max={max} value={v} onFocus={() => setMax(toLocalInput(Date.now()))} onChange={ev => change(ev.target.value)} />
    </label>
  );
}

function ActItem({ e, m, can }) {
  const own = !!e.by && e.by === S.me, who = e.who || '(no name)';
  const late = Number.isFinite(e.at) && e.at !== e.t;
  const when = <time title={late ? 'Logged on the board at ' + fmtDT(e.t) : undefined}>{fmtDT(evTime(e)) + (late ? ' (actual date)' : '')}</time>;
  let head = null, body = null; const ctl = [];
  if (e.type === 'move') {
    head = <>{e.back ? <span className="back">sent back</span> : 'moved'}<Loz stage={normStage(e.from)} />→<Loz stage={normStage(e.to)} />{e.rev ? 'Rev ' + e.rev : ''}{when}</>;
    if (can.note && (own || can.mgr)) ctl.push(<EventDate key="d" m={m} e={e} />);
  } else if (e.type === 'note' && e.deleted) {
    /* a withdrawn note keeps its place in the history, without its text */
    head = <>wrote a note{when}</>;
    body = <p className="a-body a-del">Deleted by {e.deletedByName || '—'} · {fmtDT(e.deletedAt)}</p>;
  } else if (e.type === 'note') {
    head = <>noted{e.open ? <span className="loz yellow">Open issue</span> : e.resolvedAt ? <span className="loz cat-green">Resolved</span> : ''}
      <span className="a-ctx">{[e.stage ? stageOf(e.stage).name : null, e.rev ? 'Rev ' + e.rev : null].filter(Boolean).join(' · ')}</span>{when}</>;
    body = <p className="a-body">{e.text || ''}</p>;
    if (e.resolvedAt && !e.open) ctl.push(<span key="r">Resolved by {e.resolvedBy || '—'} · {fmtDT(e.resolvedAt)}</span>);
    if (can.note) {
      if (e.open) ctl.push(<button key="rs" type="button" className="linkbtn" onClick={() => resolveNote(m.id, e, true)}>Mark resolved</button>);
      else if (e.resolvedAt) ctl.push(<button key="rs" type="button" className="linkbtn" onClick={() => resolveNote(m.id, e, false)}>Reopen</button>);
    }
    if (can.note && (own || can.mgr)) ctl.push(<ConfirmButton key="del" className="linkbtn danger" label="Delete" armedLabel="Click again to delete" onConfirm={() => deleteNote(m.id, e)} />);
  } else if (e.type === 'hold') {
    const d = (!e.on && e.since) ? Math.max(0, Math.round((e.t - e.since) / DAY)) : null;
    head = <>{e.on ? 'put on HOLDING' : 'took off HOLDING' + (d != null ? ' after ' + ageText(d) : '')}{when}</>;
    if (e.on && e.reason) body = <p className="a-body">Reason: {e.reason}</p>;
  } else if (e.type === 'file') {
    const rm = e.action === 'remove';
    head = <>{rm ? 'removed a file from the card' : 'attached a file'}<a className="ext" href={assets.url(e.fid)} target="_blank" rel="noopener noreferrer" title={e.name || ''}>{e.name || 'file.pdf'}</a>{when}</>;
    if (rm && can.work && !(m.files && m.files[e.fid])) ctl.push(<button key="ra" type="button" className="linkbtn" onClick={() => reattach(m.id, e)}>Attach again</button>);
  } else head = <>{String(e.type || 'update')}{when}</>;
  return (
    <li className={e.type === 'note' && e.open ? 'open' : undefined}>
      <Avatar name={who} />
      <div className="a-head"><b>{who}</b>{head}</div>
      {body}
      {!!ctl.length && <div className="a-ctl">{ctl}</div>}
    </li>
  );
}

function Activity({ m, can }) {
  const A = S.act;
  const [openIssueFlag, setOpenIssueFlag] = useState(false);
  const [saving, setSaving] = useState(false);
  const text = S.drafts.get(m.id) || '';
  const list = A.items.filter(e => A.filter === 'all' || (A.filter === 'note') === (e.type === 'note')).sort((a, b) => (evTime(b) - evTime(a)) || (b.t - a.t));
  const shown = list.slice(0, A.limit);
  const msg = A.err ? 'Could not load activity (' + (A.err.code || 'error') + '). Close and reopen the card to try again.'
    : !A.ready ? 'Loading activity…'
      : !list.length ? (A.filter === 'note' ? 'No notes yet.' : A.filter === 'hist' ? 'No moves, HOLDING or PDF history yet.' : 'No activity yet. Every move, HOLDING, PDF and note is recorded here from now on.') : '';
  const submit = async e => {
    if (e) e.preventDefault();
    if (!text.trim()) { document.getElementById('nText').focus(); return; }
    setSaving(true);
    const ok = await addNote(openIssueFlag);
    setSaving(false);
    if (ok) setOpenIssueFlag(false);
  };
  /* folded: how much there is, how many issues are open, and the newest note */
  const lastNote = A.items.filter(e => e.type === 'note' && e.text).sort((a, b) => (b.t || 0) - (a.t || 0))[0];
  const openN = A.items.filter(e => e.type === 'note' && e.open).length;
  const summary = !A.ready ? '' : [A.items.length ? A.items.length + (A.items.length === 1 ? ' entry' : ' entries') : 'Nothing yet',
    openN ? openN + ' open' : null, lastNote ? 'latest: ' + String(lastNote.text).split('\n')[0].slice(0, 60) : null].filter(Boolean).join(' · ');
  return (
    <Section id="activity" title="Activity" headId="aH" summary={summary}>
      <div className="act-head">
        <div className="tabs" role="group" aria-label="Filter activity">
          {[['all', 'All'], ['note', 'Notes'], ['hist', 'History']].map(([f, l]) => <button key={f} type="button" aria-pressed={String(A.filter === f)} onClick={() => setActFilter(f)}>{l}</button>)}
        </div>
      </div>
      {can.note && (
        <form className="composer" id="nForm" onSubmit={submit}>
          <label className="vh" htmlFor="nText">Add a note</label>
          <textarea id="nText" rows={2} maxLength={4000} placeholder="Add a note: what you found, what was fixed, who you are waiting on… (Ctrl+Enter to save)" value={text}
            onChange={e => setDraft(m.id, e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e); }} />
          <div className="c-row">
            <label className="chk"><input type="checkbox" checked={openIssueFlag} onChange={e => setOpenIssueFlag(e.target.checked)} />This is an issue to resolve</label>
            <span className="spacer" />
            <button className="btn primary" type="submit" disabled={saving}>Save note</button>
          </div>
        </form>
      )}
      {!!msg && <p className="act-msg">{msg}</p>}
      <ol className="acts">{shown.map(e => <ActItem key={e.id} e={e} m={m} can={can} />)}</ol>
      {list.length > A.limit && <button className="linkbtn" type="button" onClick={moreActs}>Show {list.length - A.limit} older</button>}
    </Section>
  );
}

/* Teams search through Microsoft Graph (when the server has it on), else open Teams and paste the keyword */
function Teams({ m }) {
  const kw = m.name || m.castNo || '';
  const [q, setQ] = useState(kw);
  const [st, setSt] = useState({ items: [], next: null, busy: false, msg: '', err: false, q: '' });
  const token = useRef(0);
  useEffect(() => { token.current++; setQ(kw); setSt({ items: [], next: null, busy: false, msg: '', err: false, q: '' }); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const errText = e => ({
    needs_reauth: 'Your Microsoft 365 session has expired. Sign out and sign in again.',
    rate_limited: 'Teams is not responding. Try again in a few minutes.',
    tool_error: 'Teams reported an error: ' + String((e && e.message) || '').slice(0, 240),
    capability_disabled: 'Teams search is not turned on on the server.',
  }[e && e.code] || 'Could not search Teams (' + ((e && e.code) || 'error') + ').');
  const search = async more => {
    const qq = more ? st.q : q.trim(); if (!qq || st.busy) return;
    const tok = ++token.current;
    /* a code like B1-L05-M01 is searched as one phrase */
    const query = (/^[^\s"]+$/.test(qq) && /[-_./]/.test(qq)) ? '"' + qq + '"' : qq;
    setSt(s => ({ ...s, busy: true, msg: 'Searching Teams…', err: false, ...(more ? {} : { items: [], next: null, q: qq }) }));
    try {
      const r = await teams.search({ query, limit: 10, offset: more ? (st.next || 0) : 0 });
      if (tok !== token.current) return;
      setSt(s => {
        const items = (more ? s.items : []).concat(r.items || []);
        return { ...s, items, next: r.next, busy: false, err: false, q: qq,
          msg: items.length ? items.length + (items.length === 1 ? ' message matches “' : ' messages match “') + qq + '”' + (r.next != null ? ', more available.' : '.') : 'No messages match “' + qq + '”. Try the cast no. or fewer characters.' };
      });
    } catch (e) { if (tok === token.current) setSt(s => ({ ...s, busy: false, msg: errText(e), err: true })); }
  };
  return (
    <Section id="teams" title="Search Microsoft Teams" className="teams">
      {S.teams ? (
        <form className="t-form" onSubmit={e => { e.preventDefault(); search(false); }}>
          <label className="vh" htmlFor="tQ">Keywords to search in Teams</label>
          <input id="tQ" type="search" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} />
          <button className="btn" type="submit" disabled={st.busy}>Search</button>
        </form>
      ) : null}
      <p className={'t-msg' + (st.err ? ' err' : '')}>{st.msg || (S.teams ? 'Find messages about this card in the Teams chats and channels you are in.' : 'Searching from this page needs Teams search turned on on the server.')}</p>
      <ol className="t-res">
        {st.items.map((it, i) => {
          const url = typeof it.webUrl === 'string' && it.webUrl.indexOf('https://') === 0 ? it.webUrl : null;
          const from = it.from && (it.from.displayName || it.from.email) || '';
          const txt = String(it.summary || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
          return (
            <li key={i} className="t-item">
              <div className="t-meta"><b>{from || 'Unknown sender'}</b><time>{it.createdDateTime ? fmtDT(Date.parse(it.createdDateTime)) : ''}</time></div>
              <p className="t-sum">{txt || '(no preview)'}</p>
              {url && <a className="ext" href={url} target="_blank" rel="noopener noreferrer">Open in Teams ↗</a>}
            </li>
          );
        })}
      </ol>
      {st.next != null && !st.busy && <button className="linkbtn" type="button" onClick={() => search(true)}>More results</button>}
      <p className="t-fallback">Or open <a className="ext" href="https://teams.microsoft.com/" target="_blank" rel="noopener noreferrer">Teams ↗</a> and paste <code id="tCode">{kw}</code>
        <button className="linkbtn" type="button" onClick={() => copyText(kw, document.getElementById('tCode'))}>Copy</button></p>
    </Section>
  );
}

export function IssueView() {
  useStore('app', 'issue');
  const narrow = useNarrow();
  const panel = useRef(null), body = useRef(null), navStart = useRef(null);
  const id = S.open;
  /* focus the close button when a card opens; scroll the body to the top */
  useEffect(() => {
    if (!id) return;
    document.body.classList.add('locked');
    if (body.current) body.current.scrollTop = 0;
    const c = document.getElementById('iClose'); if (c) c.focus();
    return () => document.body.classList.remove('locked');
  }, [id]);
  /* Escape closes; Tab stays inside the open card (plus the visible toast buttons) */
  useEffect(() => {
    if (!id) return;
    const focusables = () => [...panel.current.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])'), ...document.querySelectorAll('.toasts button')]
      .filter(el => !el.disabled && el.offsetParent !== null && !el.classList.contains('vh') && el.tabIndex >= 0);
    const key = e => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') { closeIssue(); return; }
      if (e.key !== 'Tab') return;
      const f = focusables(); if (!f.length) return;
      const a = document.activeElement, i = f.indexOf(a); e.preventDefault();
      if (i >= 0) { f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); return; }
      /* focus is outside the cycle (a heading the section nav jumped to, the panel after a click on plain text): continue from there in document order */
      const ref = (a && a !== document.body && a !== panel.current) ? a : (navStart.current && navStart.current.isConnected ? navStart.current : null);
      if (!ref) { (e.shiftKey ? f[f.length - 1] : f[0]).focus(); return; }
      const after = el => !!(ref.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      const next = e.shiftKey ? [...f].reverse().find(el => !after(el) && el !== ref) : f.find(after);
      (next || (e.shiftKey ? f[f.length - 1] : f[0])).focus();
    };
    const down = e => { navStart.current = e.target; };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down, true);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down, true); };
  }, [id]);

  const m = openModule();
  if (!m) return null;
  const p = S.projects.get(m.projectId) || {};
  const isBusy = S.busy.has(m.id), work = canWork(m), ident = canIdent(m), mgr = isMgr(m.projectId), note = canNote(m);
  const targets = STAGES.filter(s => s.id !== m.stage && canMove(m, s.id));
  const nx = nextOf(m.stage), pv = prevOf(m.stage), next = nx && canMove(m, nx.id) ? nx : null;
  const pend = S.pend.get(m.id), edits = hasPendingEdits();
  const saved = pend || edits || S.uploading ? (edits && !pend && !S.uploading ? 'Not saved yet…' : 'Saving…') : S.saveErr.has(m.id) ? 'Not saved' : S.saved.has(m.id) ? 'Saved' : '';
  const perm = permNote(m);
  /* scroll to a part of the card (opening it if it is folded) and put focus there */
  const goTo = (tid, focusId) => {
    const t = document.getElementById(tid), b = body.current; if (!t || !b) return;
    const sec = t.closest('details'); if (sec && !sec.open) sec.open = true;
    requestAnimationFrame(() => {
      b.scrollTop += t.getBoundingClientRect().top - b.getBoundingClientRect().top - 8;
      (document.getElementById(focusId) || t).focus({ preventScroll: true });
    });
  };
  const toggleHold = () => { const x = S.modules.get(m.id); if (x) setHold(m.id, !x.hold); };

  const cur = stepOf(m, m.stage);
  const details = (
    <div className="i-details">
      <Section id="details" title="Details" headId="iSecDetail" className="i-box"
        summary={['Cast no. ' + (m.castNo || '----'), m.creator ? 'firstcut by ' + m.creator : null].filter(Boolean).join(' · ')}>
        <div className="kv">
          <label className="k" htmlFor="iCastIn">Cast no.</label><Field f="castNo" maxLength={8} inputMode="numeric" autoComplete="off" disabled={!ident} onEnterBlur />
          <label className="k" htmlFor="iNameIn">Name</label><Field f="name" maxLength={80} disabled={!ident} />
          <label className="k" htmlFor="iCreator">Firstcut by</label><Field f="creator" list="whoList" maxLength={40} disabled={!ident} />
        </div>
      </Section>
      <Section id="steps" title="Who updated each step" className="i-box"
        summary={[stageOf(m.stage).name + ' (current)', cur && cur.who ? cur.who : 'no name yet', cur && cur.t ? fmtDT(cur.t) : null].filter(Boolean).join(' · ')}>
        <Steps m={m} />
      </Section>
    </div>
  );

  return (
    <>
      <div className="scrim" onClick={() => closeIssue()} />
      <section className="issue" role="dialog" aria-modal="true" aria-labelledby="iTitle" tabIndex={-1} ref={panel}>
        <header className="i-top">
          <div className="i-crumb"><span>{p.code || p.name || 'Project'}</span><span>/</span><Icon name="type" /><span className="key">{m.castNo || '----'}</span></div>
          <span className={'i-saved' + (S.saveErr.has(m.id) && !pend ? ' err' : '')} role="status">{saved}</span>
          <button className="icon-btn" id="iClose" type="button" aria-label="Close" onClick={() => closeIssue()}>✕</button>
        </header>
        <nav className="i-nav" aria-label="Go to section">
          <button type="button" onClick={() => goTo('iSecDetail')}>Details</button>
          <button type="button" onClick={() => goTo('iSecFiles')}>Files</button>
          <button type="button" onClick={() => goTo('aH')}>Activity</button>
        </nav>
        {(next || work || note) && (
          <div className="i-bar" role="toolbar" aria-label="Quick actions">
            {next && <button type="button" className="btn primary" disabled={isBusy} onClick={() => moveTo(m.id, next.id)}>→ {next.name}</button>}
            {work && <button type="button" className="btn hold-btn" role="switch" aria-checked={String(!!m.hold)} disabled={isBusy} onClick={toggleHold}><Icon name="flag" className="ico-flag" />{m.hold ? 'End HOLDING' : 'HOLDING'}</button>}
            {note && <button type="button" className="btn" onClick={() => goTo('aH', 'nText')}>Note</button>}
          </div>
        )}
        <div className="i-body" ref={body}>
          <div className="i-head">
            {!!S.notice && <p className="i-notice" role="status">{S.notice}</p>}
            {!!perm && <p className="perm">{perm}</p>}
            <Conflicts />
            {m.hold && <p className="i-flag"><Icon name="flag" />{'HOLDING' + (m.holdSince ? ' since ' + fmtDT(m.holdSince) : '') + (m.holdBy ? ' · ' + m.holdBy : '')}</p>}
            <div>
              <h2 className="i-title" id="iTitle">{m.name || '(untitled)'}</h2>
              <p className="i-sum">{['Cast no. ' + (m.castNo || '----'), 'Rev ' + (m.rev || '0'), 'in this step ' + ageText(daysIn(m))].join(' · ')}</p>
            </div>
            <div className="i-status">
              <StageMenu m={m} targets={targets} isBusy={isBusy} />
              {nx && canMove(m, nx.id) && <button type="button" className="btn" disabled={isBusy} onClick={() => moveTo(m.id, nx.id)}>→ {nx.name}</button>}
              {pv && canMove(m, pv.id) && <button type="button" className="btn subtle" disabled={isBusy} onClick={() => moveTo(m.id, pv.id)}>← {pv.name}</button>}
              <button type="button" className="btn hold-btn" role="switch" aria-checked={String(!!m.hold)} disabled={!work || isBusy} onClick={toggleHold}>
                <Icon name="flag" className="ico-flag" /><span>{m.hold ? 'End HOLDING' : 'Flag HOLDING'}</span>
              </button>
            </div>
          </div>
          {narrow && details}
          <div className="i-main">
            <section className={'i-sec issue-box' + (m.hold ? ' on' : '')}>
              <h3 title="A short summary of where things stand. Keep notes on each round (problems, fixes) under Activity below."><label htmlFor="iIssue">Where it is stuck</label></h3>
              <Field f="issue" as="textarea" rows={2} maxLength={2000} disabled={!work} placeholder="E.g. waiting for the engineer on the corner column starter bars; drawing is with the consultant…" />
            </section>
            <Files m={m} work={work} />
            <Activity m={m} can={{ note, mgr, work }} />
            <Teams m={m} />
          </div>
          <aside className="i-side">
            {!narrow && details}
            <p className="i-dates">{[m.createdAt ? 'Created ' + fmtDT(m.createdAt) : null, m.updatedAt ? 'Updated ' + fmtDT(m.updatedAt) : null].filter(Boolean).join(' · ')}</p>
            {mgr && <div><DeleteCard /></div>}
          </aside>
        </div>
      </section>
    </>
  );
}

function DeleteCard() {
  const [busy, setBusy] = useState(false);
  if (busy) return <button className="btn danger" type="button" disabled>Deleting…</button>;
  return <ConfirmButton label="Delete PPVC card" armedLabel="Click again to delete for good" onConfirm={() => { setBusy(true); deleteOpenModule().finally(() => setBusy(false)); }} />;
}
