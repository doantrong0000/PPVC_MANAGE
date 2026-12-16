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
      <button className="icon-btn" type="button" aria-label="Đổi hình nền" title="Đổi hình nền" aria-haspopup="dialog" aria-expanded={String(open)} onClick={e => { e.stopPropagation(); setOpen(v => !v); }}>
        <Icon name="palette" />
      </button>
      {open && (
        <div className="bg-pop" role="dialog" aria-label="Chọn hình nền">
          <p className="bg-pop-h">Hình nền của bạn</p>
          <div className="bg-grid">
            {BACKGROUNDS.map(b => (
              <button key={b.id} type="button" className="bg-swatch" aria-pressed={String(S.bg === b.id)} onClick={() => setBackground(b.id)}>
                <span className="bg-prev" style={b.css ? { background: b.css } : undefined} />
                <span className="bg-name">{b.name}</span>
              </button>
            ))}
          </div>
          <p className="bg-pop-h bg-pop-h2" id="mvH">Chuyển động</p>
          <div className="seg" role="group" aria-labelledby="mvH">
            {MOTIONS.map(([k, label]) => <button key={k} type="button" aria-pressed={String(S.motion === k)} onClick={() => setMotion(k)}>{label}</button>)}
          </div>
          {S.motion === 'auto' && deviceReducesMotion() && <p className="bg-pop-sub">Máy của bạn đang bật giảm chuyển động nên hiệu ứng đang tắt. Chọn “Bật” để xem bảng nổi và dập dềnh.</p>}
          <p className="bg-pop-sub">Chỉ đổi trên tài khoản của bạn, lưu cho lần sau.</p>
        </div>
      )}
    </div>
  );
}

function syncState() {
  let c = '', t = 'Đang tải…';
  if (S.dbState === 'error') { c = 'bad'; t = 'Mất kết nối dữ liệu'; }
  else if (!S.online) { c = 'bad'; t = 'Ngoại tuyến'; }
  else if (S.dbState === 'slow') { c = 'warn'; t = 'Chưa tải xong dữ liệu'; }
  else if (S.dbState === 'loading') { c = ''; t = 'Đang tải…'; }
  else if (S.syncMsg) { c = S.syncMsg.c; t = S.syncMsg.t; }
  else if (S.pendSlow) { c = 'warn'; t = 'Mạng chậm, đang lưu…'; }
  else if (S.pendTotal > 0 || S.uploading) { c = ''; t = 'Đang lưu…'; }
  else if (S.saveErr.size) { c = 'bad'; t = 'Có thay đổi chưa lưu được'; }
  else if (S.stale) { c = 'warn'; t = 'Đang kết nối lại…'; }
  else { c = 'ok'; t = 'Đã đồng bộ'; }
  return { c, t };
}

export function TopNav() {
  useStore();
  const sync = syncState();
  const p = S.pid ? S.projects.get(S.pid) : null;
  return (
    <header className="topnav">
      <div className="logo"><Icon name="logo" /><span>Bảng PPVC</span></div>
      <div className={'sync ' + sync.c} role="status"><i className="dot" /><span>{sync.t}</span></div>
      <span className="nav-spacer" />
      {S.isOwner && (
        <label className="as-role">Xem như
          <select value={S.asRole} onChange={e => setAsRole(e.target.value)}>
            <option value="">Chủ bảng (thật)</option>
            <option value="manager">Quản lý</option>
            <option value="engineer">Kỹ sư</option>
            <option value="designer">BIM Designer</option>
            <option value="none">Chưa có vai trò</option>
          </select>
        </label>
      )}
      <BackgroundPicker />
      {!!p && isMgr(S.pid) && <button className="btn primary" id="btnCreate" type="button" onClick={() => openDlg('create')}>＋ Tạo</button>}
      <div className="acct">
        <span className={'av a' + hashIdx(S.myName || '?')} style={{ width: 28, height: 28 }} aria-hidden="true">{initials(S.myName)}</span>
        <div className="acct-meta">
          <span className="acct-name">{S.myName || 'Bạn'}</span>
          <span className="acct-sub">{S.isOwner ? 'Chủ bảng' : (S.email || 'Đã đăng nhập')}</span>
        </div>
        <button className="btn subtle" type="button" onClick={signOut}>Đăng xuất</button>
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
    <aside className="side" aria-label="Dự án">
      <div className="side-h"><span id="plH">Dự án</span></div>
      <div className="side-wrap">
        <nav className="plist" aria-labelledby="plH">
          {list.map(p => {
            const st = stats[p.id] || { n: 0, hold: 0, by: {} }, r = roleIn(p.id);
            return (
              <button key={p.id} type="button" className="pitem" aria-pressed={String(p.id === S.pid)} data-key={'p:' + p.id} onClick={() => selectProject(p.id)}
                aria-label={(p.name || 'Dự án') + ', ' + st.n + ' thẻ PPVC' + (st.hold ? ', ' + st.hold + ' đang holding' : '')}>
                <span className={'pav a' + hashIdx(p.code || p.name || '')} style={{ background: 'var(--avc)' }}>{initials(p.code || p.name)}</span>
                <span className="pmeta">
                  <span className="pname">{p.name || 'Dự án chưa đặt tên'}</span>
                  <span className="pcode">{[p.code || null, p.demo ? 'mẫu' : null, r ? ROLES[r].name : null].filter(Boolean).join(' · ')}</span>
                  {!!st.n && <span className="pbar" aria-hidden="true">{STAGES.map(s => st.by[s.id] ? <i key={s.id} className={'cat-' + s.cat} style={{ flex: st.by[s.id] }} /> : null)}</span>}
                </span>
                <span className="pcount" aria-hidden="true">{st.n}{!!st.hold && <b>{st.hold} hold</b>}</span>
              </button>
            );
          })}
          {!list.length && S.dbState === 'ok' && <p className="side-empty">Chưa có dự án.</p>}
        </nav>
        {canAddProject() && (
          <button className="side-add" type="button" onClick={() => openDlg('project', null)}>
            <span className="pav" style={{ background: 'var(--bg-neutral)', color: 'var(--text-subtle)' }}>＋</span>Thêm dự án
          </button>
        )}
      </div>
    </aside>
  );
}

function bannerText() {
  if (S.dbState === 'error') return 'Không đọc được dữ liệu (' + ((S.dbErr && S.dbErr.code) || 'lỗi') + '). Tải lại trang để thử lại.';
  if (!S.online) return 'Bạn đang ngoại tuyến. Bảng có thể không phải bản mới nhất và thay đổi sẽ chưa lưu được cho tới khi có mạng lại.';
  if (S.dbState === 'slow') return 'Chưa tải được dữ liệu sau 10 giây. Kiểm tra kết nối mạng; bảng tự cập nhật khi tải xong.';
  if (S.stale && S.dbState === 'ok') return 'Mất kết nối tới máy chủ trong giây lát. Bảng đang hiện bản đã lưu trước đó và sẽ tự cập nhật khi kết nối lại.';
  if (S.isOwner && S.asRole && canEdit()) return 'Đang xem thử với vai trò ' + (ROLES[S.asRole] ? ROLES[S.asRole].name : 'người chưa có vai trò') + '. Chỉ mình bạn thấy chế độ này; chọn “Chủ bảng (thật)” ở góc trên để quay lại.';
  if (S.pid && S.projects.has(S.pid) && S.me && canEdit() && S.ready.p && !roleIn(S.pid)) {
    const mine = memberOf(S.pid, S.me);
    return mine && mine.role === 'pending' ? 'Đã gửi yêu cầu tham gia dự án này. Trong lúc chờ quản lý duyệt, bạn chỉ xem được thẻ.' : 'Bạn chưa có vai trò trong dự án này nên chỉ xem được. Bấm “Xin tham gia” để quản lý dự án phân quyền.';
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
    p && { key: 'members', label: 'Thành viên' + (pend ? ' · ' + pend + ' chờ duyệt' : ''), cls: 'btn subtle', run: () => openDlg('members') },
    mgr && { key: 'edit', label: 'Sửa dự án', cls: 'btn subtle', run: () => openDlg('project', S.pid) },
    p && canEdit() && S.me && !S.isOwner && !r && !(mine && mine.role === 'pending') && { key: 'join', label: 'Xin tham gia', cls: 'btn primary', run: () => openDlg('members') },
  ].filter(Boolean);
  const banner = bannerText();
  let role = null;
  if (p && S.ready.p) {
    if (r) role = <span className={'loz cat-' + ROLES[r].cat}>{ROLES[r].name}</span>;
    else if (mine && mine.role === 'pending') role = <span className="loz yellow">Chờ duyệt</span>;
    else role = <span className="loz cat-grey">Chỉ xem</span>;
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
        <span>Dự án</span><span className="sep">/</span><span>{p ? (p.code || p.name || '') : '—'}</span><span className="sep">/</span><span>Bảng</span>
      </div>
      <div className="ptitle">
        <h1>{p ? (p.name || 'Dự án chưa đặt tên') : (S.dbState === 'loading' || S.wantPid ? 'Đang tải…' : 'Thẻ PPVC')}</h1>
        {p && p.demo && <span className="loz yellow">Dữ liệu mẫu</span>}
        {role}
        {acts.map(a => <button key={a.key} className={a.cls + ' p-act'} type="button" onClick={a.run}>{a.label}</button>)}
        {!!acts.length && (
          <div className="p-more-wrap ph" ref={wrap}>
            <button className="icon-btn" type="button" aria-label="Thao tác dự án" aria-haspopup="menu" aria-expanded={String(menu)}
              onClick={e => { e.stopPropagation(); setMenu(v => !v); if (!menu) requestAnimationFrame(() => { const b = wrap.current && wrap.current.querySelector('[role=menuitem]'); if (b) b.focus(); }); }}>⋯</button>
            {menu && (
              <div className="status-menu menu-r" role="menu" aria-label="Thao tác dự án" onKeyDown={menuKey}>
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
  if (S.dbState === 'loading' || S.wantPid) return <div className="empty">{logo}<h2>Đang tải bảng…</h2><p>Danh sách dự án hiện ở bên trái, thẻ PPVC của dự án đang chọn hiện ở đây.</p></div>;
  if (S.dbState !== 'ok') return <div className="empty">{logo}<h2>Chưa tải được dữ liệu</h2><p>Khi kết nối được, thẻ PPVC của dự án đang chọn sẽ hiện ở đây.</p></div>;
  return (
    <div className="empty">{logo}<h2>Chưa có dự án nào</h2>
      <p>Tạo một dự án ở cột bên trái, rồi tạo thẻ PPVC theo mã đúc. Mỗi thẻ đi từ “Tạo firstcut” đến “Finish”.</p>
      {canAddProject() && <button className="btn primary" type="button" onClick={() => openDlg('project', null)}>＋ Tạo dự án</button>}
    </div>
  );
}
