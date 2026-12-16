/* app state and every action on it (ported from the single-page board): components read S and re-render on emit() */
import { useEffect, useReducer } from 'react';
import { STAGES, SIDX, ROLES, ENG_FROM, FIELD, SAVE_DELAY, BUSY_MS, CHECK_MS, MAX_BATCH } from './lib/constants.js';
import { normStage, stageOf, revFor, normCast, castKey, natural, fold, countOn, fileList, stepOf, fmtDT, sleep, LS, pad2, boardCsv } from './lib/util.js';
import { db, auth, assets, saveFile, setAuthLostHandler } from './lib/backend.js';
import { applyBackground, applyMotion, bgOf } from './lib/backgrounds.js';
import { rockBoats, markLanding } from './lib/bob.js';

export const S = {
  auth: { state: 'loading', mode: null, devUsers: [], error: null },
  me: null, myName: '', email: '', isOwner: false, teams: false,
  projects: new Map(), modules: new Map(), ready: { p: false, m: false }, dbState: 'loading', dbErr: null,
  online: navigator.onLine !== false, stale: false, pendTotal: 0, pendSlow: false,
  pend: new Map(), saveErr: new Set(), saved: new Set(), busy: new Set(),
  pid: LS.get('pid'), wantPid: null, pseq: 0, deleting: 0, syncMsg: null, open: null, seenUpd: null, uploading: 0,
  asRole: LS.get('asRole') || '', bg: LS.get('bg') || 'water', motion: LS.get('motion') || 'on',
  filter: { pid: null, q: '', c: new Set() },
  toast: null, lost: [],
  /* the open card: what its text inputs show, which one has focus, edits held by a conflict */
  fields: { issue: '', name: '', creator: '', pdfLink: '', castNo: '' }, focusField: null, conflicts: new Map(),
  notice: '', upMsg: { text: '', err: false }, drafts: new Map(),
  act: { id: null, unsub: null, items: [], ready: false, err: null, filter: 'all', limit: 30 },
  dlg: { create: false, project: undefined, members: false },
};

/* ---------- subscriptions: 'app' for everything, 'issue' for typing in the open card ---------- */
const subs = { app: new Set(), issue: new Set() };
export function emit(topic = 'app') { subs[topic].forEach(f => f()); }
export const schedule = () => emit('app');
export function useStore(...topics) {
  const [, force] = useReducer(x => x + 1, 0);
  useEffect(() => {
    const ts = topics.length ? topics : ['app'];
    ts.forEach(t => subs[t].add(force));
    return () => ts.forEach(t => subs[t].delete(force));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return S;
}

/* ---------- roles ---------- */
export const canEdit = () => S.auth.state === 'in' && S.dbState !== 'none';
/* the name written on a stage when this viewer moves a card: their account name, else the last name they typed */
export const defaultWho = () => S.myName || LS.get('who') || '';
export function memberOf(pid, uid) { const p = S.projects.get(pid), x = p && p.members && uid ? p.members[uid] : null; return x && typeof x === 'object' ? x : null; }
export function roleIn(pid) {
  if (!canEdit() || !pid) return null;
  if (S.isOwner) return S.asRole ? (ROLES[S.asRole] ? S.asRole : null) : 'manager';
  const x = memberOf(pid, S.me); return x && ROLES[x.role] ? x.role : null;
}
export const isMgr = pid => roleIn(pid) === 'manager';
/* move a card: managers and designers anywhere; engineers only once the card has reached "Checked in VN", and never back to firstcut */
export function canMove(m, to) {
  const r = roleIn(m.projectId);
  if (r === 'manager' || r === 'designer') return true;
  return r === 'engineer' && SIDX[normStage(m.stage)] >= ENG_FROM && SIDX[to] >= ENG_FROM;
}
/* HOLDING, issue, PDFs, who updated each stage */
export function canWork(m) { const r = roleIn(m.projectId); return r === 'manager' || r === 'designer' || (r === 'engineer' && SIDX[normStage(m.stage)] >= ENG_FROM); }
/* notes in the activity log: anyone with a role in the project, at any stage */
export const canNote = m => { const r = roleIn(m.projectId); return !!r && r !== 'viewer'; };
/* cast number, name, firstcut creator */
export function canIdent(m) { const r = roleIn(m.projectId); return r === 'manager' || r === 'designer'; }
export function canAddProject() {
  if (!canEdit()) return false;
  if (S.isOwner) return !S.asRole || S.asRole === 'manager';
  return [...S.projects.keys()].some(isMgr);
}
export function permNote(m) {
  if (!canEdit()) return '';
  const r = roleIn(m.projectId);
  if (!r) return 'You have no role in this project, so you can only view cards.';
  if (r === 'viewer') return 'You are a Viewer in this project: you can see everything but not change it.';
  if (r === 'engineer' && !canWork(m)) return 'This card is at “Firstcut”. Engineers update and move cards from “Checked in VN” onward; you can still add notes under Activity.';
  return '';
}

/* ---------- derived data ---------- */
export function projList() { return [...S.projects].map(([id, p]) => Object.assign({}, p, { id })).sort((a, b) => ((a.order == null ? 1e9 : a.order) - (b.order == null ? 1e9 : b.order)) || natural(a.name || '', b.name || '')); }
export function projMods(pid) { const out = []; S.modules.forEach((m, id) => { if (m.projectId === pid) out.push(Object.assign({}, m, { id, stage: normStage(m.stage) })); }); return out; }
export const openModule = () => { const m0 = S.open && S.modules.get(S.open); return m0 ? Object.assign({}, m0, { id: S.open, stage: normStage(m0.stage) }) : null; };
export function whoNames() {
  const names = new Set();
  S.modules.forEach(m => { if (m.creator) names.add(m.creator); Object.values(m.stages || {}).forEach(s => { if (s && s.who) names.add(s.who); }); });
  if (S.myName) names.add(S.myName);
  return [...names].sort(natural);
}
/* a project just created here stays selected until a snapshot newer than the write still lacks it */
function normalizePid() {
  const list = projList(), w = S.wantPid;
  if (w && (S.projects.has(w.id) || w.id !== S.pid || (S.pseq > w.seq && Date.now() - w.t > 5000))) S.wantPid = null;
  if (!S.wantPid && (!S.pid || !S.projects.has(S.pid))) S.pid = list.length ? list[0].id : null;
  if (S.pid && S.filter.pid !== S.pid) loadFilter();
}
export function selectProject(id) { S.pid = id; S.wantPid = null; LS.set('pid', id); loadFilter(); schedule(); }
/* each person's background is saved with their account (and kept in this browser so the next load starts with it) */
export function setBackground(id) {
  id = bgOf(id).id;
  if (id === S.bg) return;
  const prev = S.bg;
  S.bg = id; applyBackground(id); LS.set('bg', id); schedule();
  auth.savePrefs({ bg: id }).catch(e => {
    if (S.bg !== id) return;
    S.bg = prev; applyBackground(prev); LS.set('bg', prev); schedule();
    toast('Could not save the background (' + ((e && e.code) || 'error') + '). Try again later.');
  });
}
export function setMotion(v) {
  if (v === S.motion) return;
  const prev = S.motion;
  S.motion = v; applyMotion(v); LS.set('motion', v); schedule();
  auth.savePrefs({ motion: v }).catch(e => {
    if (S.motion !== v) return;
    S.motion = prev; applyMotion(prev); LS.set('motion', prev); schedule();
    toast('Could not save the motion setting (' + ((e && e.code) || 'error') + '). Try again later.');
  });
}
export function setAsRole(v) { S.asRole = ROLES[v] || v === 'none' ? v : ''; LS.set('asRole', S.asRole); schedule(); }

/* ---------- board filter: search + chips, per viewer and per project (localStorage only) ---------- */
const foldCache = new WeakMap();
export const CHIPS = { hold: m => !!m.hold, open: m => countOn(m.open) > 0, back: m => countOn(m.backs) > 0, mine: (m, x) => isMine(m, x) };
/* mine: I created it, I'm on any step, or I wrote the note shown on the card; by name (the one I type / my account name) or by account id */
function isMine(m, x) {
  const me = x.me, uid = x.uid, nm = v => !!me && fold(v) === me, id = v => !!uid && v === uid;
  return nm(m.creator) || id(m.createdBy) || (!!m.lastNote && (nm(m.lastNote.who) || id(m.lastNote.by))) || Object.values(m.stages || {}).some(s => s && (nm(s.who) || id(s.by)));
}
function loadFilter() {
  const F = S.filter; F.pid = S.pid; let o = null;
  try { o = JSON.parse(LS.get('flt.' + S.pid) || 'null'); } catch { /* bad json */ }
  F.q = o && typeof o.q === 'string' ? o.q : ''; F.c = new Set(o && Array.isArray(o.c) ? o.c.filter(k => CHIPS[k]) : []);
}
function saveFilter() { const F = S.filter; if (F.pid) LS.set('flt.' + F.pid, JSON.stringify({ q: F.q, c: [...F.c] })); }
export const filterOn = () => !!S.filter.q.trim() || S.filter.c.size > 0;
export function setFilterQ(q) { S.filter.q = q; filterChanged(); }
export function toggleChip(k) { const c = S.filter.c; if (c.has(k)) c.delete(k); else c.add(k); filterChanged(); }
export function clearFilter() { S.filter.q = ''; S.filter.c.clear(); filterChanged(); }
function filterChanged() { saveFilter(); schedule(); requestAnimationFrame(scrollToMatch); }
/* after the filter changes, bring the first column with a match into view (the board scrolls sideways on narrow screens) */
function scrollToMatch() {
  const b = document.getElementById('board'), c = b && [...b.querySelectorAll('.cell')].find(x => x.querySelector('.card'));
  if (c) b.scrollLeft += c.getBoundingClientRect().left - b.getBoundingClientRect().left - 4;
}
/* null when nothing is filtered; the folded search text is cached per stored module object, so typing re-renders stay cheap */
export function matcher() {
  if (!filterOn()) return null;
  const words = fold(S.filter.q).trim().split(/\s+/).filter(Boolean), x = { me: fold(defaultWho()).trim(), uid: S.me || null }, cs = [...S.filter.c];
  return m => {
    const src = S.modules.get(m.id) || m; let t = foldCache.get(src);
    if (t == null) { t = fold([src.castNo, src.name, src.creator].join(' ')); foldCache.set(src, t); }
    return words.every(w => t.includes(w)) && cs.every(k => CHIPS[k](src, x));
  };
}
export function exportCsv() {
  const p = S.projects.get(S.pid); if (!p) return;
  const match = matcher(), mods = projMods(S.pid).filter(m => !match || match(m)), d = new Date();
  const name = 'PPVC_' + (String(p.code || p.name || 'du-an').normalize('NFD').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'du-an') + '_' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.csv';
  saveFile(name, new Blob([boardCsv(mods)], { type: 'text/csv;charset=utf-8' }));
  softToast('Exported ' + mods.length + (mods.length === 1 ? ' card' : ' cards') + ' to ' + name + '.');
}

/* ---------- writes ---------- */
const queues = new Map();
function track(id, p) {
  S.pendTotal++; S.pend.set(id, (S.pend.get(id) || 0) + 1); S.saveErr.delete(id);
  const slow = setTimeout(() => { S.pendSlow = true; schedule(); }, 6000);
  schedule();
  return p.then(ok => {
    clearTimeout(slow); S.pendTotal--;
    const n = (S.pend.get(id) || 1) - 1; if (n > 0) S.pend.set(id, n); else S.pend.delete(id);
    if (!S.pendTotal) S.pendSlow = false;
    if (ok) S.saved.add(id); else if (liveKey(id)) S.saveErr.add(id);
    schedule(); return ok;
  });
}
/* write keys are a module id, 'l:'+module id (its log) or 'p:'+project id; once that thing is deleted its saved/failed marks mean nothing */
const liveKey = k => { if (k.slice(0, 2) === 'p:') return S.projects.has(k.slice(2)); const id = k.slice(0, 2) === 'l:' ? k.slice(2) : k; return S.modules.has(id) && !goneIds.has(id); };
function pruneKeys() { [S.saveErr, S.saved].forEach(s => s.forEach(k => { if (!liveKey(k)) s.delete(k); })); }
async function withRetry(fn) {
  try { await fn(); return true; }
  catch (e) {
    if (e && e.code === 'unavailable') { await sleep(400 + Math.random() * 700); try { await fn(); return true; } catch (e2) { onWriteErr(e2); return false; } }
    onWriteErr(e); return false;
  }
}
/* one write at a time per key, in the order they were made */
function enqueue(key, fn) {
  const p = (queues.get(key) || Promise.resolve()).then(() => withRetry(fn));
  queues.set(key, p);
  return track(key, p);
}
function withTimeout(p, ms) { let t = 0; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej({ code: 'timeout' }), ms); })]).finally(() => clearTimeout(t)); }
/* cards found deleted by a failed write, before the snapshot says so */
const goneIds = new Set();
/* nested objects (stages, files, open, backs) merge on update, so two people editing different entries never overwrite each other */
function write(id, patch) {
  patch.updatedBy = S.me || null;
  /* a write that fails because the card was deleted meanwhile is not an error to report */
  return enqueue(id, () => db.doc('modules/' + id).update(patch).catch(e => {
    if (e && e.code === 'unavailable') throw e;
    return withTimeout(db.doc('modules/' + id).get(), CHECK_MS).then(d => { if (d && d.exists) throw e; goneIds.add(id); throw { code: 'gone' }; }, () => { throw e; });
  }));
}
/* activity log: one document per event under modules/<id>/log, so notes and dates are only ever added, never overwritten */
const logCol = id => db.collection('modules/' + id + '/log');
function logAdd(id, ev, ref) {
  ref = ref || logCol(id).doc();
  const data = Object.assign({ t: Date.now(), who: defaultWho(), by: S.me || null }, ev);
  return enqueue('l:' + id, () => ref.set(data));
}
const logUpdate = (id, lid, patch) => enqueue('l:' + id, () => logCol(id).doc(lid).update(patch));
const logDelete = (id, lid) => enqueue('l:' + id, () => logCol(id).doc(lid).delete());
function busy(id, p) {
  const t0 = Date.now(); S.busy.add(id); schedule();
  return p.then(r => { setTimeout(() => { S.busy.delete(id); schedule(); }, Math.max(0, BUSY_MS - (Date.now() - t0))); return r; });
}
function onWriteErr(e) {
  const code = e && e.code;
  if (code === 'gone' || code === 'unauthenticated') return;
  if (code === 'timeout') { toast('The server did not respond, so your change was not saved. Check your connection and try again.'); return; }
  if (code === 'too_large') { toast('That is too large to save. Shorten it and try again.'); return; }
  if (code === 'unavailable') { toast('Lost the connection to the server, so your change was not saved. Try again later.'); return; }
  /* the server's own reason: no permission, someone changed it meanwhile, duplicate cast no. */
  if (['forbidden', 'conflict', 'duplicate', 'exists'].includes(code) && e.message) { toast(e.message + ' Your change was not saved.'); return; }
  toast('Could not save your change (' + (code || 'error') + '). Try again later.');
}

export function moveTo(id, to) {
  const m = S.modules.get(id); if (!m || S.busy.has(id)) return;
  const from = normStage(m.stage); if (from === to) return;
  if (!canMove(m, to)) { toast(roleIn(m.projectId) === 'engineer' ? 'Engineers can only move cards from “Checked in VN” onward.' : 'Your role cannot move this card.'); return; }
  const now = Date.now(), who = defaultWho(), back = SIDX[to] < SIDX[from], rev = revFor(to, m.rev), lref = logCol(id).doc();
  const old = stepOf(m, to);
  const prev = { stage: from, stageSince: m.stageSince || now, rev: m.rev || '0', entry: old ? Object.assign({ who: '', t: null, by: null, back: null }, old) : null };
  /* sending a card back hands that step to whoever redoes it: its name starts empty instead of naming the person who sent it back */
  const patch = { stage: to, stageSince: now, rev, updatedAt: now, stages: { [to]: back ? { who: '', t: now, by: S.me || null, back: true } : { who, t: now, by: S.me || null, back: null } } };
  /* the server refuses the move if someone else moved the card meanwhile */
  patch._expect = { stage: from };
  if (back) patch.backs = { [lref.id]: true };
  const code = m.castNo || 'Card';
  busy(id, write(id, patch)).then(ok => {
    if (!ok) return;
    logAdd(id, { type: 'move', from, to, back, rev, fromRev: m.rev || '0', t: now }, lref);
    toast(code + (back ? ' ↩ sent back to ' : ' → ') + stageOf(to).name + (who ? ' · ' + who : ''), { label: 'Undo', fn: () => undoMove(id, prev, to, now, lref.id) });
  });
}
function undoMove(id, prev, to, stamp, lid) {
  const m = S.modules.get(id); if (!m || S.busy.has(id)) return;
  /* compare the move itself, so a note or field saved since does not block undo */
  if (normStage(m.stage) !== to || m.stageSince !== stamp) { toast('The card has been moved again since, so this cannot be undone.'); return; }
  if (!canMove(m, prev.stage)) return;
  /* _undo names the move's history entry: the server checks it is this person's recent move and removes it from the history */
  busy(id, write(id, { stage: prev.stage, stageSince: prev.stageSince, rev: prev.rev, updatedAt: Date.now(), stages: { [to]: prev.entry }, backs: { [lid]: null }, _expect: { stage: to, stageSince: stamp }, _undo: lid })).then(ok => {
    if (!ok) return;
    toast('Undid the move of ' + (m.castNo || 'the card') + '.');
  });
}
/* the hold log entry this viewer just wrote with no reason yet: the issue typed next (the flow the toast asks for) fills it in */
const holdLog = new Map();
export function setHold(id, on) {
  const m = S.modules.get(id); if (!m || !canWork(m) || !!m.hold === on || S.busy.has(id)) return;
  if (!on) holdReason(id, S.open === id ? S.fields.issue.trim() : (m.issue || ''));
  let reason = '';
  if (on) {
    const pe = pendingEdits.get('f:issue');
    if (pe && pe.id === id) { dropEdit('f:issue'); saveField('issue', pe.value, id); }
    reason = S.open === id ? S.fields.issue.trim() : (m.issue || '');
  }
  const now = Date.now(), lref = logCol(id).doc();
  busy(id, write(id, { hold: on, holdSince: on ? now : null, holdBy: on ? defaultWho() : '', updatedAt: now })).then(ok => {
    if (!ok) return;
    if (on) holdLog.set(id, { lid: lref.id, since: now, auto: !reason }); else holdLog.delete(id);
    logAdd(id, { type: 'hold', on, reason, since: on ? null : (m.holdSince || null), stage: normStage(m.stage), rev: m.rev || '0' }, lref);
    toast((m.castNo || 'Card') + (on ? (reason ? ' is on HOLDING.' : ' is on HOLDING. Describe the problem and where it is stuck.') : ' is off HOLDING.'));
    if (on && S.open === id && !reason) { const el = document.getElementById('iIssue'); if (el) el.focus(); }
  });
}
/* issue committed while on hold (blur, card closed, or hold ended; never the mid-typing autosave): fill the open hold entry's empty reason once */
function holdReason(id, v) {
  const m = S.modules.get(id); if (!m || !m.hold || !v || !canWork(m)) return;
  const loc = holdLog.get(id);
  if (loc && loc.since === m.holdSince) { if (loc.auto) { loc.auto = false; logUpdate(id, loc.lid, { reason: v }); } return; }
  if (S.act.id !== id) return;
  const e = S.act.items.filter(x => x.type === 'hold').sort((a, b) => (b.t || 0) - (a.t || 0))[0];
  if (e && e.on && !e.reason) logUpdate(id, e.id, { reason: v });
}

/* ---------- open card: text fields with autosave and edit conflicts ---------- */
/* a field edit dropped because the role changed while typing: say so and keep the text reachable */
export function lostToast(msg, v) { S.lost.push({ msg, v }); schedule(); }
export function clearLost() { S.lost = []; schedule(); }

const pendingEdits = new Map();
/* the stored value each field had when this person started typing; if it changed underneath, ask instead of overwriting */
const base = new Map();
/* values this client wrote to each field since that base, and writes still on the way: the stored value catching up to them is not someone else's edit */
const own = new Map(), inflight = new Map();
/* values this page sent for one field lately (the last few); returns the ones before v and remembers v */
const sentLog = new Map();
function sentValues(key, v) {
  const prev = sentLog.get(key) || [];
  sentLog.set(key, prev.concat(v).slice(-5));
  return prev;
}
const storedOf = (id, f) => { const m = S.modules.get(id); return m && m[f] != null ? String(m[f]) : ''; };
export const hasPendingEdits = () => pendingEdits.size > 0;

/* deb: called by the autosave timer while the person may still be typing */
export function saveField(f, v, id, deb) {
  id = id || S.open; const m = S.modules.get(id);
  if (!m) return null;
  if (!((f === 'issue' || f === 'pdfLink') ? canWork(m) : canIdent(m))) {
    if (v && v !== storedOf(id, f)) { lostToast('“' + FIELD[f][0] + '” was not saved because you can no longer edit this card.', v); S.saved.delete(id); }
    if (S.open === id) { S.fields[f] = storedOf(id, f); S.conflicts.delete(f); }
    schedule(); return null;
  }
  if (f === 'castNo') {
    v = normCast(v);
    if (!v) { toast('Cast no. cannot be empty.'); if (S.open === id) { S.fields.castNo = m.castNo || ''; emit('issue'); } return null; }
    const dup = [...S.modules].some(([oid, o]) => oid !== id && o.projectId === m.projectId && castKey(o.castNo) === castKey(v));
    if (dup) { toast('Cast no. ' + v + ' already exists in this project.'); if (S.open === id) { S.fields.castNo = m.castNo || ''; emit('issue'); } return null; }
    if (S.open === id) { S.fields.castNo = v; emit('issue'); }
  }
  const stored = m[f] == null ? '' : String(m[f]);
  if (stored === v) { if (f === 'issue' && !deb) holdReason(id, v); return null; }
  /* a conflict only when the stored value is neither what this person saw when they started nor one of their own writes */
  if (S.open === id && base.has(f) && base.get(f) !== stored && !(own.get(f) || []).includes(stored)) { S.conflicts.set(f, { id }); schedule(); return null; }
  if (f === 'creator' && v && !S.myName) LS.set('who', v);
  if (S.open === id) own.set(f, (own.get(f) || []).concat(v));
  const k = id + '|' + f; inflight.set(k, (inflight.get(k) || 0) + 1);
  /* the value this page last saw, or one of its own writes still landing: if the server has something else, it refuses instead of overwriting */
  return write(id, { [f]: v, updatedAt: Date.now(), _expect: { [f]: { oneOf: [m[f] == null ? '' : m[f]].concat(sentValues(id + '|' + f, v)) } } }).then(ok => {
    const n = (inflight.get(k) || 1) - 1; if (n > 0) inflight.set(k, n); else inflight.delete(k);
    if (!n && S.open === id && own.has(f)) own.set(f, own.get(f).slice(-1));
    if (ok && f === 'issue' && !deb) holdReason(id, v);
    return ok;
  });
}
export function saveWho(sid, v, id) {
  const m = S.modules.get(id); if (!m) return null;
  const cur = stepOf(m, sid);
  if (!(sid === 'firstcut' ? canIdent(m) : canWork(m))) {
    if (v && v !== ((cur && cur.who) || '')) { lostToast('The name for step “' + stageOf(sid).name + '” was not saved because you can no longer edit this card.', v); S.saved.delete(id); }
    schedule(); return null;
  }
  if (v && !S.myName) LS.set('who', v);
  if (!cur) {
    /* a step jumped over: create its entry, dated like the move that skipped it (the next step's entry up to the current one) */
    const i = SIDX[sid], c = SIDX[normStage(m.stage)]; if (!v || !(i < c)) return null;
    const nx = STAGES.slice(i + 1, c + 1).map(s => stepOf(m, s.id)).find(x => x && x.t);
    return write(id, { stages: { [sid]: { who: v, t: nx ? nx.t : (m.stageSince || Date.now()), by: S.me || null, skipped: true } }, updatedAt: Date.now() });
  }
  if ((cur.who || '') === v) return null;
  return write(id, { stages: { [sid]: { who: v } }, updatedAt: Date.now(), _expect: { ['stages.' + sid + '.who']: { oneOf: [cur.who || ''].concat(sentValues(id + '|who:' + sid, v)) } } });
}
export function queueEdit(key, id, value, auto, save) {
  const p = pendingEdits.get(key); if (p) clearTimeout(p.timer);
  const e = { id, value, save, timer: 0 };
  if (auto) e.timer = setTimeout(() => { pendingEdits.delete(key); save(value, id, true); schedule(); }, SAVE_DELAY);
  pendingEdits.set(key, e);
  emit('issue');
}
export function dropEdit(key) { const p = pendingEdits.get(key); if (p) { clearTimeout(p.timer); pendingEdits.delete(key); } }
function flushEdits() { const all = [...pendingEdits.values()]; pendingEdits.clear(); all.forEach(p => { clearTimeout(p.timer); p.save(p.value, p.id); }); }
function dropAllEdits() { pendingEdits.forEach(p => clearTimeout(p.timer)); pendingEdits.clear(); }

/* the input handlers for one text field of the open card */
let issueTyped = false;
export function fieldInput(f, value) {
  S.fields[f] = value; if (f === 'issue') issueTyped = true;
  if (S.open) queueEdit('f:' + f, S.open, value.trim(), FIELD[f][1], (v, id, deb) => saveField(f, v, id, deb));
  emit('issue');
}
/* blur after a change: save now */
export function fieldCommit(f) { dropEdit('f:' + f); if (S.open) saveField(f, S.fields[f].trim(), S.open); }
/* focusing a field with nothing of this person's pending or on the way takes what it shows now as the base (it already shows the latest value) */
export function fieldFocus(f) {
  S.focusField = f;
  if (!S.open || S.conflicts.has(f)) return;
  if (!base.has(f) || (!pendingEdits.has('f:' + f) && !inflight.get(S.open + '|' + f))) { base.set(f, storedOf(S.open, f)); own.delete(f); }
}
export function fieldBlur(f) { if (S.focusField === f) S.focusField = null; }
export const storedValue = storedOf;

export function resolveConflict(f, mine) {
  const c = S.conflicts.get(f); if (!c) return;
  S.conflicts.delete(f);
  dropEdit('f:' + f);
  base.set(f, storedOf(c.id, f)); own.delete(f);
  if (mine) saveField(f, S.fields[f].trim(), c.id);
  else S.fields[f] = storedOf(c.id, f);
  schedule();
  requestAnimationFrame(() => { const next = document.querySelector('#iConflict button') || document.getElementById(FIELD_IDS[f]); if (next) next.focus(); });
}
export const FIELD_IDS = { issue: 'iIssue', name: 'iNameIn', creator: 'iCreator', pdfLink: 'iPdfLink', castNo: 'iCastIn' };
/* text typed on the open card that has not been saved: pending edits, the field held by a conflict, the note draft */
function unsavedText(id) {
  const out = []; pendingEdits.forEach(p => { if (p.id === id && p.value) out.push(p.value); });
  S.conflicts.forEach((c, f) => { if (c.id !== id) return; const v = S.fields[f].trim(); if (v && !out.includes(v)) out.push(v); });
  const d = (S.drafts.get(id) || '').trim(); if (d) out.push(d);
  return out.join('\n');
}

/* ---------- open / close a card ---------- */
let lastFocus = null;
export function openIssue(id) {
  if (!S.modules.has(id)) return;
  const ae = document.activeElement;
  lastFocus = ae && ae.getAttribute && ae.getAttribute('data-key');
  S.open = id; S.seenUpd = null; base.clear(); own.clear(); S.conflicts.clear(); issueTyped = false;
  S.notice = ''; S.upMsg = { text: '', err: false }; S.focusField = null;
  syncIssue(true); subscribeLog(id);
  schedule();
}
/* force: the card is gone, so close even with a conflict open and drop what is pending (callers tell the user what was dropped) */
export function closeIssue(force) {
  if (!S.open) return;
  if (force === true) { dropAllEdits(); S.conflicts.clear(); }
  else {
    /* flush first: a pending edit can itself turn into a conflict, and then the card must stay open */
    flushEdits();
    if (S.conflicts.size) {
      schedule();
      requestAnimationFrame(() => { const c = document.getElementById('iConflict'); if (c) { c.scrollIntoView({ block: 'nearest' }); const b = c.querySelector('button'); if (b) b.focus(); } });
      toast(S.conflicts.size > 1 ? S.conflicts.size + ' fields were edited by someone else too. Choose which version to keep for each before closing the card.' : 'Choose which version to keep before closing the card.');
      return;
    }
    if (issueTyped) holdReason(S.open, S.fields.issue.trim());
  }
  unsubscribeLog();
  S.open = null; S.focusField = null;
  schedule();
  /* back to the card that was opened; if it is gone (deleted), to "＋ Create" or the first card */
  requestAnimationFrame(() => {
    const el = (lastFocus && document.querySelector('[data-key="' + CSS.escape(lastFocus) + '"]')) || document.getElementById('btnCreate') || document.querySelector('#board .card');
    if (el) el.focus({ preventScroll: true });
  });
}
/* keep the open card's inputs in step with the store: a field being typed in (or held by a conflict) keeps the person's text */
function syncIssue(initial) {
  const id = S.open; if (!id) return;
  const m0 = S.modules.get(id);
  if (!m0) {
    if (!initial && S.ready.m) {
      const lost = unsavedText(id); S.drafts.delete(id); closeIssue(true);
      if (lost) lostToast('This card was just deleted, so what you were typing was not saved.', lost); else toast('This card was just deleted.');
    }
    return;
  }
  if (m0.updatedAt !== S.seenUpd) {
    if (S.seenUpd != null && m0.updatedBy && m0.updatedBy !== S.me) showNotice(m0);
    S.seenUpd = m0.updatedAt;
  }
  for (const f of Object.keys(FIELD)) {
    if (!initial && S.conflicts.has(f)) continue;
    if (initial || S.focusField !== f) S.fields[f] = m0[f] == null ? '' : String(m0[f]);
  }
}
function showNotice(m) {
  const uid = m.updatedBy, when = fmtDT(m.updatedAt);
  S.notice = 'Someone else updated this card at ' + when + '.';
  auth.profiles([uid]).then(ps => { const n = ps && ps[uid] && ps[uid].name; if (n && S.open) { S.notice = n + ' updated this card at ' + when + '.'; schedule(); } }, () => {});
}

/* ---------- PDF files ---------- */
function assetErr(e) {
  switch (e && e.code) {
    case 'too_large': return 'The file is larger than 32 MB. Compress or split it and try again.';
    case 'unsupported_type': return (e && e.message) || 'Only PDF files are accepted.';
    case 'unauthenticated': return 'Your session has expired. Reload the page or sign in again.';
    case 'not_uploader': return 'Only the person who uploaded this file (or the board owner) can delete it.';
    default: return 'Could not upload the file (' + ((e && e.code) || 'error') + ').';
  }
}
export async function uploadFiles(list) {
  const id = S.open, m0 = S.modules.get(id); if (!m0 || !canWork(m0)) return;
  let okN = 0; const skipped = [], failed = [];
  const setMsg = (text, err) => { S.upMsg = { text, err }; schedule(); };
  /* the card can be deleted mid-batch: stop there, and remove a file that finished uploading after it was gone */
  const gone = () => !S.modules.has(id) || goneIds.has(id), drop = fid => assets.delete(fid).catch(() => {});
  for (const file of list) {
    if (gone()) break;
    if (!(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) { skipped.push(file.name); continue; }
    setMsg('Uploading ' + file.name + '…', false);
    S.uploading++; schedule();
    try {
      let r;
      try { r = await assets.upload(file); }
      catch (e) { if (e && e.code === 'unavailable') { await sleep(800); r = await assets.upload(file); } else throw e; }
      const name = file.name.slice(0, 120), size = r.sizeBytes || file.size;
      if (gone()) { await drop(r.id); break; }
      const ok = await write(id, { files: { [r.id]: { name, size, t: Date.now(), who: defaultWho(), by: S.me || null } }, updatedAt: Date.now() });
      if (!ok && gone()) { await drop(r.id); break; }
      if (ok) { okN++; logAdd(id, { type: 'file', action: 'add', fid: r.id, name, size, stage: normStage(m0.stage), rev: m0.rev || '0' }); }
      else failed.push(file.name + ': could not attach it to the card.');
    } catch (e) { failed.push(file.name + ': ' + assetErr(e)); }
    finally { S.uploading--; schedule(); }
  }
  setMsg([okN ? 'Attached ' + okN + (okN === 1 ? ' file.' : ' files.') : null, skipped.length ? 'Skipped (not PDF): ' + skipped.join(', ') + '.' : null].concat(failed).filter(Boolean).join(' '), !!(skipped.length || failed.length));
}
/* removing a PDF only unlinks it from the card: the file stays stored, opens from the history and can be attached again */
export async function removeFile(id, f) {
  const m = S.modules.get(id); if (!m || !canWork(m)) return;
  const ok = await write(id, { files: { [f.id]: null }, updatedAt: Date.now() });
  if (!ok) return;
  logAdd(id, { type: 'file', action: 'remove', fid: f.id, name: f.name || '', size: f.size || 0, upWho: f.who || '', stage: normStage(m.stage), rev: m.rev || '0' });
  toast('Removed ' + (f.name || 'the file') + ' from the card. It still opens from Activity and can be attached again there.');
}
const reBusy = new Set();
export function reattach(id, e) {
  const m = S.modules.get(id), k = id + '|' + e.fid; if (!m || !canWork(m) || reBusy.has(k) || (m.files && m.files[e.fid])) return;
  reBusy.add(k);
  write(id, { files: { [e.fid]: { name: e.name || 'file.pdf', size: e.size || 0, t: Date.now(), who: defaultWho(), by: S.me || null } }, updatedAt: Date.now() }).then(ok => {
    if (!ok) { reBusy.delete(k); return; }
    toast('Attached ' + (e.name || 'the file') + ' again.');
    return logAdd(id, { type: 'file', action: 'add', fid: e.fid, name: e.name || '', size: e.size || 0, stage: normStage(m.stage), rev: m.rev || '0' }).then(() => { reBusy.delete(k); });
  });
}

/* ---------- members and roles ---------- */
const writeProj = (pid, patch) => enqueue('p:' + pid, () => db.doc('projects/' + pid).update(patch));
export function setRole(pid, uid, role, name) {
  if (!isMgr(pid) || !ROLES[role] || uid === S.me) return;
  writeProj(pid, { members: { [uid]: { role, want: null, t: Date.now(), by: S.me || null, byName: S.myName || '' } } }).then(ok => { if (ok) toast(name + ' is now ' + ROLES[role].name + ' in this project.'); });
}
export function removeMember(pid, uid, doneMsg) { writeProj(pid, { members: { [uid]: null } }).then(ok => { if (ok) toast(doneMsg); }); }
export function requestJoin(pid, want) {
  if (!canEdit() || !S.me || !ROLES[want]) return;
  writeProj(pid, { members: { [S.me]: { role: 'pending', want, name: S.myName || LS.get('who') || '', t: Date.now() } } }).then(ok => { if (ok) toast('Request sent. A project manager will approve your role.'); });
}

/* ---------- activity: notes + history of the open card ---------- */
function subscribeLog(id) {
  unsubscribeLog();
  const A = S.act;
  Object.assign(A, { id, items: [], ready: false, err: null, limit: 30 });
  A.unsub = logCol(id).onSnapshot(snap => {
    if (A.id !== id) return;
    A.items = snap.docs.map(d => Object.assign({}, d.data(), { id: d.id })); A.ready = true; A.err = null; schedule();
  }, e => { if (A.id !== id) return; A.err = e || {}; schedule(); });
}
function unsubscribeLog() { const A = S.act; if (A.unsub) { try { A.unsub(); } catch { /* closed */ } } A.unsub = null; A.id = null; }
export function setActFilter(f) { S.act.filter = f; S.act.limit = 30; schedule(); }
export function moreActs() { S.act.limit += 30; schedule(); }
export function setDraft(id, v) { S.drafts.set(id, v); emit('issue'); }

let noteBusy = false;
/* returns true once saved (the composer then clears); on failure the text stays in the box so nothing typed is lost */
export async function addNote(open) {
  if (noteBusy) return false;
  const id = S.open, m0 = S.modules.get(id); if (!m0 || !canNote(m0)) return false;
  const text = (S.drafts.get(id) || '').trim(); if (!text) return false;
  const now = Date.now(), who = defaultWho(), ref = logCol(id).doc();
  noteBusy = true;
  let ok = false;
  try { ok = await logAdd(id, { type: 'note', text, open, stage: normStage(m0.stage), rev: m0.rev || '0', t: now }, ref); }
  finally { noteBusy = false; }
  if (!ok) return false;
  S.drafts.delete(id);
  /* resolved:false explicitly, since lastNote merges on update and the previous note's flag would otherwise stick */
  const patch = { lastNote: { text: text.slice(0, 300), who, by: S.me || null, t: now, id: ref.id, resolved: false }, updatedAt: now };
  if (open) patch.open = { [ref.id]: true };
  write(id, patch);
  emit('issue');
  return true;
}
export function resolveNote(id, e, done) {
  const now = Date.now(), m = S.modules.get(id);
  logUpdate(id, e.id, done ? { open: false, resolvedAt: now, resolvedBy: defaultWho() } : { open: true, resolvedAt: null, resolvedBy: '' });
  const patch = { open: { [e.id]: done ? null : true }, updatedAt: now };
  if (m && m.lastNote && m.lastNote.id === e.id) patch.lastNote = { resolved: done };
  write(id, patch);
}
export function deleteNote(id, e) {
  const m = S.modules.get(id);
  logDelete(id, e.id);
  const patch = { open: { [e.id]: null }, updatedAt: Date.now() };
  /* the card shows the newest note left in the loaded log, not nothing */
  if (m && m.lastNote && m.lastNote.id === e.id) {
    const n = S.act.id === id ? S.act.items.filter(x => x.type === 'note' && x.id !== e.id && x.text).sort((a, b) => (b.t || 0) - (a.t || 0))[0] : null;
    patch.lastNote = n ? { text: String(n.text).slice(0, 300), who: n.who || '', by: n.by || null, t: n.t || null, id: n.id, resolved: !n.open && !!n.resolvedAt } : null;
  }
  write(id, patch);
}
/* the real date something was submitted or returned, when it was entered late; keeps the step dates on the card in line */
export function setEventDate(id, e, ms) {
  const m = S.modules.get(id); if (!m) return;
  const old = Number.isFinite(e.at) ? e.at : e.t;
  logUpdate(id, e.id, { at: ms, atBy: S.me || null });
  const st = stepOf(m, e.to), patch = {}, stages = {};
  if (st && st.t === old) stages[e.to] = { t: ms };
  /* steps this move jumped over and that were named later carry the move's time: they move with it */
  Object.entries(m.stages || {}).forEach(([k, s]) => { if (s && s.skipped && s.t === old) stages[k] = { t: ms }; });
  if (Object.keys(stages).length) patch.stages = stages;
  if (normStage(m.stage) === e.to && m.stageSince === old) patch.stageSince = ms;
  if (Object.keys(patch).length) { patch.updatedAt = Date.now(); write(id, patch); }
  toast('Actual date set to ' + fmtDT(ms) + '.');
}

/* ---------- create cards / projects ---------- */
export function planCodes(a, b) {
  a = a.trim(); b = b.trim() || a;
  if (!/^\d{1,6}$/.test(a) || !/^\d{1,6}$/.test(b)) return null;
  let x = Number(a), y = Number(b); if (y < x) { const t = x; x = y; y = t; }
  const w = Math.max(4, a.length, b.length);
  if (y - x + 1 > MAX_BATCH) return { tooMany: y - x + 1 };
  const out = []; for (let i = x; i <= y; i++) out.push(String(i).padStart(w, '0'));
  return out;
}
export function existingCasts(pid) { return new Set(projMods(pid).map(m => castKey(m.castNo))); }
export function nextCast(pid) {
  const nums = projMods(pid).map(m => Number(m.castNo)).filter(Number.isFinite);
  return String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0');
}
/* creates the cards 4 at a time; progress(n) after each group */
export async function createModules(todo, names, creator, progress) {
  const pid = S.pid; if (!isMgr(pid)) return;
  if (creator && !S.myName) LS.set('who', creator);
  const now = Date.now();
  const tmpl = { projectId: pid, name: '', creator, stage: 'firstcut', rev: '0', hold: false, holdSince: null, holdBy: '', issue: '', pdfLink: '', files: {},
    stages: { firstcut: { who: creator, t: now, by: S.me || null } }, stageSince: now, createdAt: now, createdBy: S.me || null, updatedAt: now, updatedBy: S.me || null };
  let ok = 0, err = null;
  for (let i = 0; i < todo.length && !err; i += 4) {
    const res = await Promise.all(todo.slice(i, i + 4).map((c, k) => db.collection('modules').doc().set(Object.assign({}, tmpl, { castNo: c, name: names[i + k] || '' })).then(() => 1, er => { err = er; return 0; })));
    ok += res.reduce((a, b) => a + b, 0);
    progress(ok);
  }
  return { ok, err };
}
export async function saveProject(editPid, name, code) {
  if (!name || (editPid ? !isMgr(editPid) : !canAddProject())) return false;
  try {
    if (editPid) { await db.doc('projects/' + editPid).update({ name, code }); toast('Project saved.'); }
    else {
      const order = projList().reduce((a, p) => Math.max(a, p.order || 0), 0) + 1;
      const ref = db.collection('projects').doc();
      const now = Date.now(), members = S.me ? { [S.me]: { role: 'manager', name: S.myName || '', t: now, by: S.me, byName: S.myName || '' } } : {};
      await ref.set({ name, code, order, demo: false, createdAt: now, members });
      S.pid = ref.id; S.wantPid = { id: ref.id, seq: S.pseq, t: Date.now() }; LS.set('pid', ref.id); loadFilter();
      toast('Created project ' + (code || name) + '.');
    }
    schedule();
    return true;
  } catch (er) { onWriteErr(er); return false; }
}
async function deleteModule(id) {
  const m = S.modules.get(id), fids = new Set(m ? fileList(m).map(f => f.id) : []);
  let logs = [];
  /* a hung listing stops the delete (reported by the caller) rather than leaving the card's files behind */
  try { logs = (await withTimeout(logCol(id).get(), CHECK_MS * 2)).docs; } catch (e) { if (e && e.code === 'timeout') throw e; }
  logs.forEach(d => { const x = d.data(); if (x && x.type === 'file' && x.fid) fids.add(x.fid); });
  for (const fid of fids) { try { await assets.delete(fid); } catch { /* kept */ } }
  /* the server removes the card's log with it */
  await db.doc('modules/' + id).delete();
}
export function deleteOpenModule() {
  const id = S.open, m = S.modules.get(id); if (!id || !m || !isMgr(m.projectId)) return Promise.resolve();
  dropAllEdits();
  return deleteModule(id).then(() => { S.drafts.delete(id); lastFocus = null; closeIssue(true); softToast('Deleted card ' + (m.castNo || '') + '.'); },
    e => { const c = e && e.code; toast('Could not delete card ' + (m.castNo || '') + (c === 'timeout' ? ': the server did not respond' : c ? ' (' + c + ')' : '') + '. Try again later.'); });
}
export async function deleteProject(id) {
  if (!id || !isMgr(id)) return;
  const mods = projMods(id);
  /* 4 cards at a time; progress shows in the sync label (not a toast, which would push out an undo or lost-text flag) */
  let done = 0, err = null; S.deleting++;
  const prog = () => { S.syncMsg = { c: 'warn', t: 'Deleting project: ' + done + '/' + mods.length + ' cards, keep this page open…' }; schedule(); }; prog();
  try {
    for (let i = 0; i < mods.length && !err; i += 4) {
      await Promise.all(mods.slice(i, i + 4).map(m => deleteModule(m.id).then(() => { done++; prog(); }, er => { err = err || er; })));
    }
    if (err) throw err;
    await db.doc('projects/' + id).delete();
    S.syncMsg = null; softToast('Deleted the project and its ' + mods.length + (mods.length === 1 ? ' card.' : ' cards.'));
  } catch (er) { S.syncMsg = null; onWriteErr(er); toast('Stopped at ' + done + '/' + mods.length + ' cards. Open “Edit project” and delete again to finish.'); }
  finally { S.deleting--; schedule(); }
}
export function openDlg(name, value = true) { S.dlg[name] = value; schedule(); }
export function closeDlg(name) { S.dlg[name] = name === 'project' ? undefined : false; schedule(); }

/* ---------- toast (bottom-left flag) ---------- */
let toastT = 0, softT = 0, toastSeq = 0;
export function toast(msg, action, ms) {
  S.toast = { msg, action: action || null, key: ++toastSeq };
  clearTimeout(toastT); toastT = setTimeout(hideToast, ms || (action ? 8000 : 4000));
  schedule();
}
export function hideToast() { S.toast = null; schedule(); }
/* a status line that must not push out an undo: while a toast with a button is up it goes to the sync label for a few seconds */
export function softToast(msg) {
  if (!S.toast || !S.toast.action) { toast(msg); return; }
  S.syncMsg = { c: 'ok', t: msg }; clearTimeout(softT); softT = setTimeout(() => { S.syncMsg = null; schedule(); }, 5000);
  schedule();
}
export function copyText(txt, el) {
  if (!txt) return;
  const sel = () => {
    if (!el) { toast('Your browser blocked copying. Select this text and press Ctrl+C: ' + txt.slice(0, 1000), null, 30000); return; }
    if (el.select) el.select(); else { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    toast('Selected. Press Ctrl+C to copy.');
  };
  try { navigator.clipboard.writeText(txt).then(() => toast('Copied.'), sel); } catch { sel(); }
}

/* ---------- data ---------- */
let unsubs = [];
/* cards of the shown project that changed column since the last snapshot (moved here, by undo, or by someone else):
   the boat it lands in rocks and the card drops into it; a big batch (an import) is left still */
function sailMoves(before) {
  const moves = [];
  S.modules.forEach((m, id) => {
    const o = before.get(id);
    if (o && m.projectId === S.pid && normStage(o.stage) !== normStage(m.stage)) moves.push([id, normStage(o.stage), normStage(m.stage)]);
  });
  if (!moves.length || moves.length > 6) return;
  moves.forEach(([id]) => markLanding(id));
  setTimeout(() => moves.forEach(([, from, to]) => rockBoats(from, to)), 0);
}
function subscribe() {
  const timer = setTimeout(() => { if (!(S.ready.p && S.ready.m) && S.dbState === 'loading') { S.dbState = 'slow'; schedule(); } }, 10000);
  const done = () => { if (S.ready.p && S.ready.m && S.dbState !== 'error') { clearTimeout(timer); S.dbState = 'ok'; } };
  const fail = e => { clearTimeout(timer); if (e && e.code === 'unauthenticated') return; S.dbState = 'error'; S.dbErr = e || null; schedule(); };
  const onSnap = (key, snap) => {
    if (snap.metadata.fromCache) { if (S.ready.p && S.ready.m) S.stale = true; }
    else { S.ready[key] = true; S.stale = false; }
    done(); normalizePid(); schedule();
  };
  unsubs = [
    db.collection('projects').onSnapshot(snap => { S.projects = new Map(snap.docs.map(d => [d.id, d.data()])); if (!snap.metadata.fromCache) { S.pseq++; if (S.ready.m) pruneKeys(); } onSnap('p', snap); }, fail),
    db.collection('modules').onSnapshot(snap => {
      const before = S.modules;
      S.modules = new Map(snap.docs.map(d => [d.id, d.data()]));
      if (S.ready.m) sailMoves(before);
      if (!snap.metadata.fromCache && S.ready.p) pruneKeys(); onSnap('m', snap); syncIssue(false);
    }, fail),
  ];
}

export async function signInDev(id) {
  try { await auth.devLogin(id); location.reload(); }
  catch (e) { S.auth.error = 'Could not sign in (' + (e.code || 'error') + ').'; schedule(); }
}
export async function signOut() {
  try { await auth.logout(); } catch { /* already out */ }
  location.href = '/';
}

export async function boot() {
  setAuthLostHandler(() => {
    /* only a session that was signed in can expire; the first check on a fresh visit is handled in boot() */
    if (S.auth.state !== 'in') return;
    unsubs.forEach(u => u()); unsubs = []; unsubscribeLog();
    S.auth.state = 'out'; S.auth.error = 'Your session has expired. Sign in again to continue.'; S.open = null; schedule();
  });
  window.addEventListener('online', () => { S.online = true; schedule(); });
  window.addEventListener('offline', () => { S.online = false; schedule(); });
  window.addEventListener('beforeunload', e => {
    if (S.pendTotal > 0 || pendingEdits.size || S.uploading || S.deleting || S.conflicts.size || [...S.drafts.values()].some(Boolean)) { e.preventDefault(); e.returnValue = ''; }
  });
  const err = new URLSearchParams(location.search).get('login_error');
  if (err) { S.auth.error = err; history.replaceState(null, '', '/'); }
  try {
    const c = await auth.config();
    S.auth.mode = c.mode; S.auth.devUsers = c.devUsers || [];
  } catch { S.auth.mode = null; }
  try {
    const me = await auth.me();
    S.me = me.id; S.myName = me.name || ''; S.email = me.email || ''; S.isOwner = !!me.isOwner; S.teams = !!me.teams;
    S.bg = bgOf(me.prefs && me.prefs.bg).id; applyBackground(S.bg); LS.set('bg', S.bg);
    S.motion = (me.prefs && me.prefs.motion) || 'on'; applyMotion(S.motion); LS.set('motion', S.motion);
    S.auth.state = 'in';
    subscribe();
  } catch (e) {
    S.auth.state = 'out';
    if (e.code !== 'unauthenticated') S.auth.error = 'Could not reach the server (' + (e.code || 'error') + '). Reload the page to try again.';
  }
  schedule();
}
