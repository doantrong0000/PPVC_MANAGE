import { useMemo, useState } from 'react';
import { ROLES, ROLE_ORDER, MAX_BATCH } from '../lib/constants.js';
import { castKey, fmtDT, natural } from '../lib/util.js';
import {
  S, useStore, isMgr, roleIn, memberOf, canEdit, defaultWho, closeDlg, planCodes, existingCasts, nextCast, createModules, saveProject, deleteProject,
  setRole, removeMember, requestJoin, toast,
} from '../store.js';
import { Avatar, ConfirmButton, Dialog } from './ui.jsx';

/* ---------- create cards: one cast number or a range ---------- */
function pastedNames(t) { t = t.replace(/\s+$/, ''); return t ? t.split(/\r?\n/).map(s => s.trim()) : []; }
/* names by position k in the whole typed range (codes that already exist included, then skipped):
   line k of the pasted list, else the pattern with {n} = cast number and {i} = k+1 padded to 2 digits (3 past 99 codes).
   So a name always belongs to the same code, also when a half-finished batch is run again. */
function batchNames(plan, todo, lines, pat) {
  const w = plan.length > 99 ? 3 : 2;
  const at = new Map(plan.map((c, k) => [c, (lines[k] || (pat ? pat.replace(/\{n\}/g, c).replace(/\{i\}/g, String(k + 1).padStart(w, '0')) : '')).slice(0, 80)]));
  return todo.map(c => at.get(c) || '');
}

function CreateForm() {
  const [f, setF] = useState(() => { const n = nextCast(S.pid); return { c1: n, c2: n, name: '', pat: '', names: '', creator: defaultWho() }; });
  const [prog, setProg] = useState(null);
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));
  const p = planCodes(f.c1, f.c2);
  const ex = useMemo(() => existingCasts(S.pid), []); // eslint-disable-line react-hooks/exhaustive-deps
  const batch = !!p && !p.tooMany && p.length > 1;
  let preview, ok = false, todo = [], names = [];
  if (!p) preview = 'Cast numbers are digits only, e.g. 0001.';
  else if (p.tooMany) preview = 'That would create ' + p.tooMany + ' cards, over the limit of ' + MAX_BATCH + ' at a time.';
  else {
    todo = p.filter(c => !ex.has(castKey(c)));
    const n = todo.length, dup = p.length - n;
    if (!n) preview = batch ? 'Every cast no. from ' + p[0] + ' to ' + p[p.length - 1] + ' already exists in the project.' : 'Cast no. ' + p[0] + ' already exists in the project.';
    else {
      ok = true;
      const lines = batch ? pastedNames(f.names) : [];
      names = batch ? batchNames(p, todo, lines, f.pat.trim()) : [f.name.trim()];
      const named = batch && names.some(Boolean), extra = lines.length - p.length;
      /* pasted lines that land on codes that already exist, as ranges: "Lines 1–5 belong to existing codes (0020–0024)" */
      const lost = []; lines.forEach((l, k) => { if (!l || k >= p.length || !ex.has(castKey(p[k]))) return; const g = lost[lost.length - 1]; if (g && g.b === k - 1) g.b = k; else lost.push({ a: k, b: k }); });
      const rng = (x, y) => x === y ? String(x) : x + '–' + y;
      const lostTxt = lost.slice(0, 3).map(g => 'Line ' + rng(g.a + 1, g.b + 1) + ' belongs to existing codes (' + rng(p[g.a], p[g.b]) + ')').join('; ') + (lost.length > 3 ? '; …' : '');
      preview = <>Will create <b>{n}</b> {n === 1 ? 'card' : 'cards'}: <b>{todo[0]}</b>{n > 1 && <> … <b>{todo[n - 1]}</b></>}
        {dup ? ' (skipping ' + dup + ' existing)' : ''}
        {batch && (named ? <>. Names: <b>{names[0] || '(empty)'}</b>{n > 1 && <> … <b>{names[n - 1] || '(empty)'}</b></>}</> : '. With no name pattern the names stay empty; fill them in on each card later.')}
        {lost.length ? '. ' + lostTxt + ', will be skipped' : ''}{extra > 0 && batch ? '. ' + extra + ' more name lines than codes in the range, will be skipped' : ''}</>;
    }
  }
  const submit = async e => {
    e.preventDefault();
    if (!ok || prog != null || !isMgr(S.pid)) return;
    setProg(0);
    const skip = p.length - todo.length;
    const r = await createModules(todo, names, f.creator.trim(), setProg);
    closeDlg('create');
    if (!r) return;
    if (r.err) { toast('Created ' + r.ok + '/' + todo.length + ' cards, then stopped on an error. Create again with the same range: existing codes are skipped.'); return; }
    if (r.ok) toast('Created ' + r.ok + (r.ok === 1 ? ' PPVC card' : ' PPVC cards') + (skip ? ', skipped ' + skip + ' existing' : '') + '.');
  };
  return (
    <form className="dlg" onSubmit={submit}>
      <h2 id="cdT">Create PPVC cards</h2>
      <div className="fgrid">
        <label className="f">Cast no. from<input inputMode="numeric" maxLength={6} required value={f.c1} onChange={set('c1')} /></label>
        <label className="f">to<input inputMode="numeric" maxLength={6} required value={f.c2} onChange={set('c2')} /></label>
        {!batch && <label className="f wide">Name<input maxLength={80} placeholder="e.g. B1-L05-M01 · 2BR-A" autoFocus value={f.name} onChange={set('name')} /></label>}
        {batch && <label className="f wide">Name pattern <span className="sub">{'{n}'} = cast no., {'{i}'} = position in the range 01, 02…</span><input maxLength={80} placeholder="e.g. B1-L05-M{i}" value={f.pat} onChange={set('pat')} /></label>}
        {batch && <label className="f wide">Or paste one name per line <span className="sub">(line k goes with the k-th code in the range, existing ones included; empty lines use the pattern)</span><textarea rows={3} maxLength={20000} value={f.names} onChange={set('names')} /></label>}
        <label className="f wide">Firstcut by<input list="whoList" maxLength={40} value={f.creator} onChange={set('creator')} /></label>
      </div>
      <p className="preview">{preview}</p>
      <div className="dlg-actions">
        <button className="btn subtle" type="button" onClick={() => closeDlg('create')}>Cancel</button>
        <button className="btn primary" type="submit" disabled={!ok || prog != null}>{prog == null ? 'Create' : 'Creating… ' + prog + '/' + todo.length}</button>
      </div>
    </form>
  );
}
export function CreateDialog() {
  useStore();
  return <Dialog open={S.dlg.create && isMgr(S.pid)} onClose={() => closeDlg('create')} aria-labelledby="cdT"><CreateForm /></Dialog>;
}

/* ---------- add / edit / delete a project ---------- */
function ProjectForm({ id }) {
  const p = id ? S.projects.get(id) : null;
  const [name, setName] = useState(p ? p.name || '' : '');
  const [code, setCode] = useState(p ? p.code || '' : '');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true);
    const ok = await saveProject(id, name.trim(), code.trim().toUpperCase());
    setBusy(false);
    if (ok) closeDlg('project');
  };
  return (
    <form className="dlg" onSubmit={submit}>
      <h2 id="pdT">{id ? 'Edit project' : 'Add project'}</h2>
      <div className="fgrid">
        <label className="f wide">Project name<input required maxLength={80} placeholder="e.g. Apartments Block 3 & 5" autoFocus value={name} onChange={e => setName(e.target.value)} /></label>
        <label className="f">Project code<input maxLength={16} placeholder="e.g. PRJ-01" value={code} onChange={e => setCode(e.target.value)} /></label>
      </div>
      <div className="dlg-actions">
        {id && <ConfirmButton label="Delete project" armedLabel="Delete the project and all its cards?" onConfirm={() => { closeDlg('project'); deleteProject(id); }} />}
        <span className="spacer" />
        <button className="btn subtle" type="button" onClick={() => closeDlg('project')}>Cancel</button>
        <button className="btn primary" type="submit" disabled={busy}>Save</button>
      </div>
    </form>
  );
}
export function ProjectDialog() {
  useStore();
  const v = S.dlg.project;
  const open = v !== undefined && (v ? isMgr(v) && S.projects.has(v) : true);
  return <Dialog open={open} onClose={() => closeDlg('project')} aria-labelledby="pdT">{open && <ProjectForm key={v || 'new'} id={v} />}</Dialog>;
}

/* ---------- members and roles ---------- */
function MemberRow({ pid, uid, x, mgr, pending }) {
  const self = uid === S.me, name = x.name || '(no name)';
  const [want, setWant] = useState(ROLES[x.want] ? x.want : 'designer');
  /* by === self only on the creator's own entry (nobody can set their own role) */
  const sub = pending ? ['Asks to be ' + (ROLES[x.want] ? ROLES[x.want].name : '—'), x.t ? fmtDT(x.t) : null]
    : [x.by && x.by === uid ? 'Created the project' : x.byName ? 'Approved by ' + x.byName : null, x.t ? fmtDT(x.t) : null];
  let ctl;
  /* managers change everyone but themselves, so a project never loses its last manager by accident */
  if (!mgr || self) ctl = pending ? <span className="loz yellow">Waiting</span> : <span className={'loz cat-' + ROLES[x.role].cat}>{ROLES[x.role].name}</span>;
  else if (pending) {
    ctl = (
      <span className="mctl">
        <select aria-label={'Role for ' + name} value={want} onChange={e => setWant(e.target.value)}>{ROLE_ORDER.map(k => <option key={k} value={k}>{ROLES[k].name}</option>)}</select>
        <button className="btn primary" type="button" onClick={() => setRole(pid, uid, want, name)}>Approve</button>
        <button className="btn subtle" type="button" onClick={() => removeMember(pid, uid, 'Declined ' + name + '.')}>Decline</button>
      </span>
    );
  } else {
    ctl = (
      <span className="mctl">
        <select aria-label={'Role for ' + name} value={x.role} onChange={e => setRole(pid, uid, e.target.value, name)}>{ROLE_ORDER.map(k => <option key={k} value={k}>{ROLES[k].name}</option>)}</select>
        <ConfirmButton label="Remove" armedLabel="Click again" onConfirm={() => removeMember(pid, uid, 'Removed ' + name + ' from the project.')} />
      </span>
    );
  }
  return (
    <li><Avatar name={name} /><span className="mmeta"><span className="mname">{name + (self ? ' (you)' : '')}</span><span className="msub">{sub.filter(Boolean).join(' · ')}</span></span>{ctl}</li>
  );
}

function Members() {
  const pid = S.pid, p = S.projects.get(pid);
  const [want, setWant] = useState('designer');
  if (!p) return null;
  const mgr = isMgr(pid), r = roleIn(pid), mine = memberOf(pid, S.me);
  const all = Object.entries(p.members || {}).filter(e => e[1] && typeof e[1] === 'object');
  /* only managers see who is waiting; others see their own request in the join box */
  const pend = all.filter(e => mgr && e[1].role === 'pending').sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  const mem = all.filter(e => ROLES[e[1].role]).sort((a, b) => (ROLE_ORDER.indexOf(a[1].role) - ROLE_ORDER.indexOf(b[1].role)) || natural(a[1].name || '', b[1].name || ''));
  const join = canEdit() && S.me && !S.isOwner && !r;
  return (
    <div className="dlg">
      <h2 id="mdT">Project members</h2>
      <p className="dlg-sub">{(p.code ? p.code + ' · ' : '') + (p.name || '')}</p>
      <ul className="roles">
        {ROLE_ORDER.map(k => <li key={k}><span className={'loz cat-' + ROLES[k].cat}>{ROLES[k].name}</span><span>{ROLES[k].desc}</span></li>)}
        <li><span className="loz cat-grey">Board owner</span><span>Always a Manager in every project.</span></li>
      </ul>
      {join && (
        <div className="join">
          {mine && mine.role === 'pending' ? <>
            <p>You asked to join as {ROLES[mine.want] ? ROLES[mine.want].name : '—'}. Waiting for a manager to approve.</p>
            <button className="btn" type="button" onClick={() => removeMember(pid, S.me, 'Join request cancelled.')}>Cancel request</button>
          </> : <>
            <p>You have no role in this project. Pick the role you want and send it to a manager to approve.</p>
            <select aria-label="Role you want" value={want} onChange={e => setWant(e.target.value)}>{ROLE_ORDER.slice().reverse().map(k => <option key={k} value={k}>{ROLES[k].name}</option>)}</select>
            <button className="btn primary" type="button" onClick={() => requestJoin(pid, want)}>Send request</button>
          </>}
        </div>
      )}
      {!!pend.length && <section><h3>Waiting for approval</h3><ul className="mlist">{pend.map(([uid, x]) => <MemberRow key={uid} pid={pid} uid={uid} x={x} mgr={mgr} pending />)}</ul></section>}
      <section><h3>Members</h3>
        <ul className="mlist">
          {mem.length ? mem.map(([uid, x]) => <MemberRow key={uid} pid={pid} uid={uid} x={x} mgr={mgr} pending={false} />)
            : <li className="none">No members yet. New people open the board, pick the project and click “Request to join”; managers approve them here.</li>}
        </ul>
      </section>
      <div className="dlg-actions"><button className="btn primary" type="button" onClick={() => closeDlg('members')}>Done</button></div>
    </div>
  );
}
export function MembersDialog() {
  useStore();
  const open = S.dlg.members && !!S.pid && S.projects.has(S.pid);
  return <Dialog id="dlgMembers" open={open} onClose={() => closeDlg('members')} aria-labelledby="mdT"><Members /></Dialog>;
}
