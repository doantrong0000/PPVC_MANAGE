import { S, useStore, whoNames, signInDev } from './store.js';
import { TopNav, Sidebar, ProjectHead, EmptyState } from './components/Shell.jsx';
import { Board, Toolbar } from './components/Board.jsx';
import { IssueView } from './components/IssueView.jsx';
import { CreateDialog, ProjectDialog, MembersDialog } from './components/Dialogs.jsx';
import { Toasts } from './components/Toasts.jsx';
import { Icon } from './components/ui.jsx';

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
  if (S.auth.state !== 'in') return <><Waves /><Login /><Toasts /></>;
  return (
    <>
      <Waves />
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
