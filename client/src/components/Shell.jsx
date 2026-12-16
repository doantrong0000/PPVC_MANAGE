import { useEffect, useRef, useState } from 'react';
import { STAGES, ROLES } from '../lib/constants.js';
import { normStage, hashIdx, initials } from '../lib/util.js';
import {
  S, useStore, canEdit, roleIn, isMgr, memberOf, canAddProject, projList, selectProject, setAsRole, openDlg, signOut, setBackground, setMotion,
} from '../store.js';
import { BACKGROUNDS, MOTIONS, deviceReducesMotion } from '../lib/backgrounds.js';
import { Icon } from './ui.jsx';

/* background picker: a palette button in the top bar opens a grid of the preset backgrounds */
function BackgroundPicker() {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return;
    const cur = wrap.current.querySelector('.bg-swatch[aria-pressed="true"]') || wrap.current.querySelector('.bg-swatch');
    if (cur) cur.focus();
    const off = e => { if (!wrap.current || !wrap.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') { setOpen(false); wrap.current.querySelector('.icon-btn').focus(); } };
    document.addEventListener('click', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="bg-pick" ref={wrap}>
      <button className="icon-btn" type="button" aria-label="Change background" title="Change background" aria-haspopup="dialog" aria-expanded={String(open)} onClick={e => { e.stopPropagation(); setOpen(v => !v); }}>
        <Icon name="palette" />
      </button>
      {open && (
        <div className="bg-pop" role="dialog" aria-label="Choose a background">
          <p className="bg-pop-h">Your background</p>
          <div className="bg-grid">
            {BACKGROUNDS.map(b => (
              <button key={b.id} type="button" className="bg-swatch" aria-pressed={String(S.bg === b.id)} onClick={() => setBackground(b.id)}>
                <span className="bg-prev" style={b.css ? { background: b.css } : undefined} />
                <span className="bg-name">{b.name}</span>
              </button>
            ))}
          </div>
          <p className="bg-pop-h bg-pop-h2" id="mvH">Motion</p>
          <div className="seg" role="group" aria-labelledby="mvH">
            {MOTIONS.map(([k, label]) => <button key={k} type="button" aria-pressed={String(S.motion === k)} onClick={() => setMotion(k)}>{label}</button>)}
          </div>
          {S.motion === 'auto' && deviceReducesMotion() && <p className="bg-pop-sub">Your device asks for reduced motion, so effects are off. Choose “On” to see the board float and rock.</p>}
          <p className="bg-pop-sub">Only changes it for your account, and is kept for next time.</p>
        </div>
      )}
    </div>
  );
}

function syncState() {
  let c = '', t = 'Loading…';
  if (S.dbState === 'error') { c = 'bad'; t = 'Data connection lost'; }
  else if (!S.online) { c = 'bad'; t = 'Offline'; }
  else if (S.dbState === 'slow') { c = 'warn'; t = 'Still loading data'; }
  else if (S.dbState === 'loading') { c = ''; t = 'Loading…'; }
  else if (S.syncMsg) { c = S.syncMsg.c; t = S.syncMsg.t; }
  else if (S.pendSlow) { c = 'warn'; t = 'Slow network, saving…'; }
  else if (S.pendTotal > 0 || S.uploading) { c = ''; t = 'Saving…'; }
  else if (S.saveErr.size) { c = 'bad'; t = 'Some changes were not saved'; }
  else if (S.stale) { c = 'warn'; t = 'Reconnecting…'; }
  else { c = 'ok'; t = 'Synced'; }
  return { c, t };
}

export function TopNav() {
  useStore();
  const sync = syncState();
  const p = S.pid ? S.projects.get(S.pid) : null;
  return (
    <header className="topnav">
      <div className="logo"><Icon name="logo" /><span>PPVC Board</span></div>
      <div className={'sync ' + sync.c} role="status"><i className="dot" /><span>{sync.t}</span></div>
      <span className="nav-spacer" />
      {S.isOwner && (
        <label className="as-role">View as
          <select value={S.asRole} onChange={e => setAsRole(e.target.value)}>
            <option value="">Board owner (real)</option>
            <option value="manager">Manager</option>
            <option value="engineer">Engineer</option>
            <option value="designer">BIM Designer</option>
            <option value="viewer">Viewer</option>
            <option value="none">No role</option>
          </select>
        </label>
      )}
      <BackgroundPicker />
      {!!p && isMgr(S.pid) && <button className="btn primary" id="btnCreate" type="button" onClick={() => openDlg('create')}>＋ Create</button>}
      <div className="acct">
        <span className={'av a' + hashIdx(S.myName || '?')} style={{ width: 28, height: 28 }} aria-hidden="true">{initials(S.myName)}</span>
        <div className="acct-meta">
          <span className="acct-name">{S.myName || 'You'}</span>
          <span className="acct-sub">{S.isOwner ? 'Board owner' : (S.email || 'Signed in')}</span>
        </div>
        <button className="btn subtle" type="button" onClick={signOut}>Sign out</button>
      </div>
    </header>
  );
}

export function Sidebar() {
  useStore();
  const list = projList();
  const stats = {};
  S.modules.forEach(m => { const s = stats[m.projectId] || (stats[m.projectId] = { n: 0, hold: 0, by: {} }); s.n++; if (m.hold) s.hold++; const st = normStage(m.stage); s.by[st] = (s.by[st] || 0) + 1; });
  return (
    <aside className="side" aria-label="Projects">
      <div className="side-h"><span id="plH">Projects</span></div>
      <div className="side-wrap">
        <nav className="plist" aria-labelledby="plH">
          {list.map(p => {
            const st = stats[p.id] || { n: 0, hold: 0, by: {} }, r = roleIn(p.id);
            return (
              <button key={p.id} type="button" className="pitem" aria-pressed={String(p.id === S.pid)} data-key={'p:' + p.id} onClick={() => selectProject(p.id)}
                aria-label={(p.name || 'Project') + ', ' + st.n + ' PPVC cards' + (st.hold ? ', ' + st.hold + ' on holding' : '')}>
                <span className={'pav a' + hashIdx(p.code || p.name || '')} style={{ background: 'var(--avc)' }}>{initials(p.code || p.name)}</span>
                <span className="pmeta">
                  <span className="pname">{p.name || 'Untitled project'}</span>
                  <span className="pcode">{[p.code || null, p.demo ? 'sample' : null, r ? ROLES[r].name : null].filter(Boolean).join(' · ')}</span>
                  {!!st.n && <span className="pbar" aria-hidden="true">{STAGES.map(s => st.by[s.id] ? <i key={s.id} className={'cat-' + s.cat} style={{ flex: st.by[s.id] }} /> : null)}</span>}
                </span>
                <span className="pcount" aria-hidden="true">{st.n}{!!st.hold && <b>{st.hold} hold</b>}</span>
              </button>
            );
          })}
          {!list.length && S.dbState === 'ok' && <p className="side-empty">No projects yet.</p>}
        </nav>
        {canAddProject() && (
          <button className="side-add" type="button" onClick={() => openDlg('project', null)}>
            <span className="pav" style={{ background: 'var(--bg-neutral)', color: 'var(--text-subtle)' }}>＋</span>Add project
          </button>
        )}
      </div>
    </aside>
  );
}

function bannerText() {
  if (S.dbState === 'error') return 'Could not read the data (' + ((S.dbErr && S.dbErr.code) || 'error') + '). Reload the page to try again.';
  if (!S.online) return 'You are offline. The board may be out of date, and changes cannot be saved until you are back online.';
  if (S.dbState === 'slow') return 'Data has not loaded after 10 seconds. Check your connection; the board updates by itself once it loads.';
  if (S.stale && S.dbState === 'ok') return 'Briefly lost the connection to the server. The board shows the last saved version and updates by itself once reconnected.';
  if (S.isOwner && S.asRole && canEdit()) return 'Previewing as ' + (ROLES[S.asRole] ? ROLES[S.asRole].name : 'someone with no role') + '. Only you see this; choose “Board owner (real)” at the top to go back.';
  if (S.pid && S.projects.has(S.pid) && S.me && canEdit() && S.ready.p && !roleIn(S.pid)) {
    const mine = memberOf(S.pid, S.me);
    return mine && mine.role === 'pending' ? 'You asked to join this project. Its cards appear here once a manager approves you.' : 'You are not a member of this project, so its cards are hidden. Click “Request to join” (as a Viewer to only look) so a project manager can add you.';
  }
  return '';
}

export function ProjectHead() {
  useStore();
  const [menu, setMenu] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const off = e => { if (!wrap.current || !wrap.current.contains(e.target)) setMenu(false); };
    document.addEventListener('click', off);
    return () => document.removeEventListener('click', off);
  }, [menu]);
  const p = S.pid ? S.projects.get(S.pid) : null;
  const mgr = !!p && isMgr(S.pid), r = p ? roleIn(S.pid) : null, mine = p ? memberOf(S.pid, S.me) : null;
  const pend = mgr ? Object.values(p.members || {}).filter(x => x && x.role === 'pending').length : 0;
  const acts = [
    p && { key: 'members', label: 'Members' + (pend ? ' · ' + pend + ' waiting' : ''), cls: 'btn subtle', run: () => openDlg('members') },
    mgr && { key: 'edit', label: 'Edit project', cls: 'btn subtle', run: () => openDlg('project', S.pid) },
    p && canEdit() && S.me && !S.isOwner && !r && !(mine && mine.role === 'pending') && { key: 'join', label: 'Request to join', cls: 'btn primary', run: () => openDlg('members') },
  ].filter(Boolean);
  const banner = bannerText();
  let role = null;
  if (p && S.ready.p) {
    if (r) role = <span className={'loz cat-' + ROLES[r].cat}>{ROLES[r].name}</span>;
    else if (mine && mine.role === 'pending') role = <span className="loz yellow">Waiting</span>;
    else role = <span className="loz cat-grey">View only</span>;
  }
  const menuKey = e => {
    const items = [...e.currentTarget.querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); setMenu(false); wrap.current.querySelector('.icon-btn').focus(); }
  };
  return (
    <>
      <div className="crumbs">
        <span>Projects</span><span className="sep">/</span><span>{p ? (p.code || p.name || '') : '—'}</span><span className="sep">/</span><span>Board</span>
      </div>
      <div className="ptitle">
        <h1>{p ? (p.name || 'Untitled project') : (S.dbState === 'loading' || S.wantPid ? 'Loading…' : 'PPVC cards')}</h1>
        {p && p.demo && <span className="loz yellow">Sample data</span>}
        {role}
        {acts.map(a => <button key={a.key} className={a.cls + ' p-act'} type="button" onClick={a.run}>{a.label}</button>)}
        {!!acts.length && (
          <div className="p-more-wrap ph" ref={wrap}>
            <button className="icon-btn" type="button" aria-label="Project actions" aria-haspopup="menu" aria-expanded={String(menu)}
              onClick={e => { e.stopPropagation(); setMenu(v => !v); if (!menu) requestAnimationFrame(() => { const b = wrap.current && wrap.current.querySelector('[role=menuitem]'); if (b) b.focus(); }); }}>⋯</button>
            {menu && (
              <div className="status-menu menu-r" role="menu" aria-label="Project actions" onKeyDown={menuKey}>
                {acts.map(a => <button key={a.key} type="button" role="menuitem" onClick={() => { setMenu(false); a.run(); }}>{a.label}</button>)}
              </div>
            )}
          </div>
        )}
      </div>
      {!!banner && <div className="banner" role="status">{banner}</div>}
    </>
  );
}

export function EmptyState() {
  useStore();
  const logo = <Icon name="logo" />;
  if (S.dbState === 'loading' || S.wantPid) return <div className="empty">{logo}<h2>Loading the board…</h2><p>Projects are listed on the left; the PPVC cards of the selected project appear here.</p></div>;
  if (S.dbState !== 'ok') return <div className="empty">{logo}<h2>Data not loaded yet</h2><p>Once connected, the PPVC cards of the selected project appear here.</p></div>;
  return (
    <div className="empty">{logo}<h2>No projects yet</h2>
      <p>Create a project on the left, then create PPVC cards by cast number. Each card goes from “Firstcut” to “Finish”.</p>
      {canAddProject() && <button className="btn primary" type="button" onClick={() => openDlg('project', null)}>＋ Create project</button>}
    </div>
  );
}
