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
  if (!p) preview = 'Mã đúc chỉ gồm chữ số, VD 0001.';
  else if (p.tooMany) preview = 'Sẽ tạo ' + p.tooMany + ' thẻ, vượt giới hạn ' + MAX_BATCH + ' thẻ mỗi lần.';
  else {
    todo = p.filter(c => !ex.has(castKey(c)));
    const n = todo.length, dup = p.length - n;
    if (!n) preview = batch ? 'Mọi mã từ ' + p[0] + ' đến ' + p[p.length - 1] + ' đã có trong dự án.' : 'Mã đúc ' + p[0] + ' đã có trong dự án.';
    else {
      ok = true;
      const lines = batch ? pastedNames(f.names) : [];
      names = batch ? batchNames(p, todo, lines, f.pat.trim()) : [f.name.trim()];
      const named = batch && names.some(Boolean), extra = lines.length - p.length;
      /* pasted lines that land on codes that already exist, as ranges: "Dòng 1–5 thuộc mã đã có (0020–0024)" */
      const lost = []; lines.forEach((l, k) => { if (!l || k >= p.length || !ex.has(castKey(p[k]))) return; const g = lost[lost.length - 1]; if (g && g.b === k - 1) g.b = k; else lost.push({ a: k, b: k }); });
      const rng = (x, y) => x === y ? String(x) : x + '–' + y;
      const lostTxt = lost.slice(0, 3).map(g => 'Dòng ' + rng(g.a + 1, g.b + 1) + ' thuộc mã đã có (' + rng(p[g.a], p[g.b]) + ')').join('; ') + (lost.length > 3 ? '; …' : '');
      preview = <>Sẽ tạo <b>{n}</b> thẻ: <b>{todo[0]}</b>{n > 1 && <> … <b>{todo[n - 1]}</b></>}
        {dup ? ' (bỏ qua ' + dup + ' mã đã có)' : ''}
        {batch && (named ? <>. Tên: <b>{names[0] || '(trống)'}</b>{n > 1 && <> … <b>{names[n - 1] || '(trống)'}</b></>}</> : '. Chưa có mẫu tên thì tên để trống, điền sau trong từng thẻ.')}
        {lost.length ? '. ' + lostTxt + ', sẽ bỏ qua' : ''}{extra > 0 && batch ? '. Thừa ' + extra + ' dòng tên so với khoảng mã, sẽ bỏ qua' : ''}</>;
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
    if (r.err) { toast('Đã tạo ' + r.ok + '/' + todo.length + ' thẻ rồi dừng vì lỗi. Tạo lại với cùng khoảng mã: các mã đã có sẽ được bỏ qua.'); return; }
    if (r.ok) toast('Đã tạo ' + r.ok + ' thẻ PPVC' + (skip ? ', bỏ qua ' + skip + ' mã đã có' : '') + '.');
  };
  return (
    <form className="dlg" onSubmit={submit}>
      <h2 id="cdT">Tạo thẻ PPVC</h2>
      <div className="fgrid">
        <label className="f">Mã đúc từ<input inputMode="numeric" maxLength={6} required value={f.c1} onChange={set('c1')} /></label>
        <label className="f">đến mã<input inputMode="numeric" maxLength={6} required value={f.c2} onChange={set('c2')} /></label>
        {!batch && <label className="f wide">Tên<input maxLength={80} placeholder="VD B1-L05-M01 · 2BR-A" autoFocus value={f.name} onChange={set('name')} /></label>}
        {batch && <label className="f wide">Tên theo mẫu <span className="sub">{'{n}'} = mã đúc, {'{i}'} = thứ tự trong khoảng mã 01, 02…</span><input maxLength={80} placeholder="VD B1-L05-M{i}" value={f.pat} onChange={set('pat')} /></label>}
        {batch && <label className="f wide">Hoặc dán mỗi dòng một tên <span className="sub">(dòng k ứng với mã thứ k trong khoảng, kể cả mã đã có; dòng trống thì dùng mẫu)</span><textarea rows={3} maxLength={20000} value={f.names} onChange={set('names')} /></label>}
        <label className="f wide">Người tạo firstcut<input list="whoList" maxLength={40} value={f.creator} onChange={set('creator')} /></label>
      </div>
      <p className="preview">{preview}</p>
      <div className="dlg-actions">
        <button className="btn subtle" type="button" onClick={() => closeDlg('create')}>Hủy</button>
        <button className="btn primary" type="submit" disabled={!ok || prog != null}>{prog == null ? 'Tạo' : 'Đang tạo… ' + prog + '/' + todo.length}</button>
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
      <h2 id="pdT">{id ? 'Sửa dự án' : 'Thêm dự án'}</h2>
      <div className="fgrid">
        <label className="f wide">Tên dự án<input required maxLength={80} placeholder="VD Khu căn hộ Block 3 & 5" autoFocus value={name} onChange={e => setName(e.target.value)} /></label>
        <label className="f">Mã dự án<input maxLength={16} placeholder="VD PRJ-01" value={code} onChange={e => setCode(e.target.value)} /></label>
      </div>
      <div className="dlg-actions">
        {id && <ConfirmButton label="Xóa dự án" armedLabel="Xóa cả dự án và mọi thẻ?" onConfirm={() => { closeDlg('project'); deleteProject(id); }} />}
        <span className="spacer" />
        <button className="btn subtle" type="button" onClick={() => closeDlg('project')}>Hủy</button>
        <button className="btn primary" type="submit" disabled={busy}>Lưu</button>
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
  const self = uid === S.me, name = x.name || '(chưa có tên)';
  const [want, setWant] = useState(ROLES[x.want] ? x.want : 'designer');
  /* by === self only on the creator's own entry (nobody can set their own role) */
  const sub = pending ? ['Xin vai trò ' + (ROLES[x.want] ? ROLES[x.want].name : '—'), x.t ? fmtDT(x.t) : null]
    : [x.by && x.by === uid ? 'Tạo dự án' : x.byName ? 'Duyệt bởi ' + x.byName : null, x.t ? fmtDT(x.t) : null];
  let ctl;
  /* managers change everyone but themselves, so a project never loses its last manager by accident */
  if (!mgr || self) ctl = pending ? <span className="loz yellow">Chờ duyệt</span> : <span className={'loz cat-' + ROLES[x.role].cat}>{ROLES[x.role].name}</span>;
  else if (pending) {
    ctl = (
      <span className="mctl">
        <select aria-label={'Vai trò của ' + name} value={want} onChange={e => setWant(e.target.value)}>{ROLE_ORDER.map(k => <option key={k} value={k}>{ROLES[k].name}</option>)}</select>
        <button className="btn primary" type="button" onClick={() => setRole(pid, uid, want, name)}>Duyệt</button>
        <button className="btn subtle" type="button" onClick={() => removeMember(pid, uid, 'Đã từ chối ' + name + '.')}>Từ chối</button>
      </span>
    );
  } else {
    ctl = (
      <span className="mctl">
        <select aria-label={'Vai trò của ' + name} value={x.role} onChange={e => setRole(pid, uid, e.target.value, name)}>{ROLE_ORDER.map(k => <option key={k} value={k}>{ROLES[k].name}</option>)}</select>
        <ConfirmButton label="Gỡ" armedLabel="Bấm lần nữa" onConfirm={() => removeMember(pid, uid, 'Đã gỡ ' + name + ' khỏi dự án.')} />
      </span>
    );
  }
  return (
    <li><Avatar name={name} /><span className="mmeta"><span className="mname">{name + (self ? ' (bạn)' : '')}</span><span className="msub">{sub.filter(Boolean).join(' · ')}</span></span>{ctl}</li>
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
      <h2 id="mdT">Thành viên dự án</h2>
      <p className="dlg-sub">{(p.code ? p.code + ' · ' : '') + (p.name || '')}</p>
      <ul className="roles">
        {ROLE_ORDER.map(k => <li key={k}><span className={'loz cat-' + ROLES[k].cat}>{ROLES[k].name}</span><span>{ROLES[k].desc}</span></li>)}
        <li><span className="loz cat-grey">Chủ bảng</span><span>Luôn là Quản lý ở mọi dự án.</span></li>
      </ul>
      {join && (
        <div className="join">
          {mine && mine.role === 'pending' ? <>
            <p>Đã gửi yêu cầu tham gia với vai trò {ROLES[mine.want] ? ROLES[mine.want].name : '—'}. Chờ quản lý duyệt.</p>
            <button className="btn" type="button" onClick={() => removeMember(pid, S.me, 'Đã hủy yêu cầu tham gia.')}>Hủy yêu cầu</button>
          </> : <>
            <p>Bạn chưa có vai trò trong dự án này. Chọn vai trò muốn nhận rồi gửi cho quản lý duyệt.</p>
            <select aria-label="Vai trò muốn nhận" value={want} onChange={e => setWant(e.target.value)}>{ROLE_ORDER.slice().reverse().map(k => <option key={k} value={k}>{ROLES[k].name}</option>)}</select>
            <button className="btn primary" type="button" onClick={() => requestJoin(pid, want)}>Gửi yêu cầu</button>
          </>}
        </div>
      )}
      {!!pend.length && <section><h3>Chờ duyệt</h3><ul className="mlist">{pend.map(([uid, x]) => <MemberRow key={uid} pid={pid} uid={uid} x={x} mgr={mgr} pending />)}</ul></section>}
      <section><h3>Thành viên</h3>
        <ul className="mlist">
          {mem.length ? mem.map(([uid, x]) => <MemberRow key={uid} pid={pid} uid={uid} x={x} mgr={mgr} pending={false} />)
            : <li className="none">Chưa có thành viên. Người mới mở bảng, chọn dự án và bấm “Xin tham gia”; quản lý duyệt tại đây.</li>}
        </ul>
      </section>
      <div className="dlg-actions"><button className="btn primary" type="button" onClick={() => closeDlg('members')}>Xong</button></div>
    </div>
  );
}
export function MembersDialog() {
  useStore();
  const open = S.dlg.members && !!S.pid && S.projects.has(S.pid);
  return <Dialog id="dlgMembers" open={open} onClose={() => closeDlg('members')} aria-labelledby="mdT"><Members /></Dialog>;
}
