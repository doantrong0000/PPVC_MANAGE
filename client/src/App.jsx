import { S, useStore, whoNames, signInDev } from './store.js';
import { TopNav, Sidebar, ProjectHead, EmptyState } from './components/Shell.jsx';
import { Board, Toolbar } from './components/Board.jsx';
import { IssueView } from './components/IssueView.jsx';
import { CreateDialog, ProjectDialog, MembersDialog } from './components/Dialogs.jsx';
import { Toasts } from './components/Toasts.jsx';
import { Icon } from './components/ui.jsx';
import { useEffect, useRef } from 'react';
import { createWater } from './lib/water.js';
import { setRippleSink } from './lib/bob.js';
import { bgOf } from './lib/backgrounds.js';

function Login() {
  const a = S.auth;
  return (
    <div className="login">
      <div className="empty">
        <Icon name="logo" />
        <h2>Bảng theo dõi PPVC</h2>
        {a.state === 'loading' ? <p>Đang kiểm tra tài khoản…</p> : <>
          <p>Đăng nhập để xem và cập nhật thẻ PPVC.</p>
          {!!a.error && <p className="login-err" role="alert">{a.error}</p>}
          {a.mode === 'microsoft' && <a className="btn primary" href="/auth/login">Đăng nhập bằng Microsoft 365</a>}
          {a.mode === 'dev' && <>
            <p className="login-dev">Chế độ thử trên máy (chưa cấu hình Microsoft 365). Chọn người dùng thử:</p>
            <div className="login-users">
              {a.devUsers.map(u => <button key={u.id} className="btn" type="button" onClick={() => signInDev(u.id)}>{u.name}</button>)}
            </div>
          </>}
        </>}
      </div>
    </div>
  );
}

/* the live water background: a canvas behind everything, drawn by lib/water.js; boats rocking send it rings */
function Water() {
  const ref = useRef(null);
  const api = useRef(null);
  useEffect(() => {
    const still = () => document.documentElement.dataset.motion === 'off';
    api.current = createWater(ref.current, { still });
    if (!api.current) return; // no WebGL: the CSS gradient stays
    ref.current.dataset.ready = '1';
    setRippleSink((rect, s) => api.current.ripple(rect, s));
    return () => { setRippleSink(null); api.current.destroy(); api.current = null; };
  }, []);
  useEffect(() => { if (api.current) api.current.refresh(); }, [S.motion]);
  return <canvas ref={ref} className="water" aria-hidden="true" />;
}

/* slow waves along the bottom of the page, behind the floating panels (shown only with a background picked) */
function Waves() {
  const wave = 'M0 30 Q 75 0 150 30 T 300 30 T 450 30 T 600 30 V 60 H 0 Z';
  return (
    <div className="waves" aria-hidden="true">
      {[0, 1, 2].map(i => (
        <svg key={i} className={'wave w' + i} viewBox="0 0 600 60" preserveAspectRatio="none"><path d={wave} /></svg>
      ))}
    </div>
  );
}

function WhoList() {
  useStore();
  return <datalist id="whoList">{whoNames().map(n => <option key={n} value={n} />)}</datalist>;
}

function Main() {
  useStore();
  const p = S.pid ? S.projects.get(S.pid) : null;
  return (
    <main className="main" aria-label="Thẻ PPVC">
      {/* title, banner and search ride together on one panel, so they stay readable over any background */}
      <div className="deck">
        <ProjectHead />
        {p && <Toolbar />}
      </div>
      {p ? <Board /> : <div className="view"><EmptyState /></div>}
    </main>
  );
}

export default function App() {
  useStore();
  const live = bgOf(S.bg).live;
  if (S.auth.state !== 'in') return <>{live ? <Water /> : <Waves />}<Login /><Toasts /></>;
  return (
    <>
      {live ? <Water /> : <Waves />}
      <div className="app">
        <TopNav />
        <Sidebar />
        <Main />
      </div>
      <WhoList />
      <IssueView />
      <CreateDialog />
      <ProjectDialog />
      <MembersDialog />
      <Toasts />
    </>
  );
}
