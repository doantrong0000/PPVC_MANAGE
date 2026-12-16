/* who may read and write what. Mirrors the role rules of the page (client/src/store.js), so calling the API directly gives no more
   than the page does. Every write goes through authorizeWrite(), which checks the role, cleans the data (the server, not the page,
   decides who did it and when) and turns it into one operation for index.js to apply. */
import { ApiError, get as getDoc, list as listDocs, splitPath } from './docs.js';
import { isOwner } from './auth.js';

export const STAGE_IDS = ['firstcut', 'checkvn', 'updated', 'engcheck', 'sent0', 'rev1', 'sent1', 'rev2', 'finish'];
const SIDX = Object.fromEntries(STAGE_IDS.map((s, i) => [s, i]));
const ENG_FROM = SIDX.checkvn;
export const ROLE_IDS = ['manager', 'engineer', 'designer', 'viewer'];
/* allowed clock difference between the page and the server for times the page sets (move times are compared by the page later) */
const SKEW = 10 * 6e4;

const normStage = s => (SIDX[s] != null ? s : 'firstcut');
const normCast = v => { v = String(v || '').trim(); return /^\d+$/.test(v) ? v.padStart(4, '0') : v.toUpperCase(); };
const castKey = v => { v = normCast(v); return /^\d+$/.test(v) ? v.replace(/^0+(?=\d)/, '') : v; };
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const forbid = (msg = 'You do not have permission for that.') => new ApiError(403, 'forbidden', msg);
const bad = msg => new ApiError(400, 'invalid_argument', msg);
const conflict = msg => new ApiError(409, 'conflict', msg);

/* ---------- roles ---------- */
export function roleIn(project, user) {
  if (!project) return null;
  if (isOwner(user)) return 'manager';
  const m = project.members && project.members[user.id];
  return m && ROLE_IDS.includes(m.role) ? m.role : null;
}
const projectOf = pid => (typeof pid === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(pid) ? getDoc('projects/' + pid) : null);
const can = {
  /* managers and designers anywhere; engineers only from "Checked in VN" onward */
  move: (r, from, to) => r === 'manager' || r === 'designer' || (r === 'engineer' && SIDX[from] >= ENG_FROM && SIDX[to] >= ENG_FROM),
  /* HOLDING, issue, PDFs, who updated each stage */
  work: (r, stage) => r === 'manager' || r === 'designer' || (r === 'engineer' && SIDX[normStage(stage)] >= ENG_FROM),
  /* cast no., name, firstcut creator */
  ident: r => r === 'manager' || r === 'designer',
  /* notes: anyone with a working role (not viewers) */
  note: r => !!r && r !== 'viewer',
};
function canAddProject(user) {
  if (isOwner(user)) return true;
  return listDocs('projects').some(p => roleIn(p.data, user) === 'manager');
}

/* ---------- reading ---------- */
/* people outside a project see only what they need to ask to join it */
function publicProject(p, user) {
  const own = p.members && p.members[user.id];
  return { name: p.name, code: p.code, order: p.order, demo: p.demo, createdAt: p.createdAt, members: own ? { [user.id]: own } : {} };
}
export function filterList(col, docs, user) {
  if (col === 'projects') return docs.map(d => (roleIn(d.data, user) ? d : { id: d.id, data: publicProject(d.data, user) }));
  const roles = new Map();
  const readable = pid => { if (!roles.has(pid)) roles.set(pid, !!roleIn(projectOf(pid), user)); return roles.get(pid); };
  if (col === 'modules') return docs.filter(d => readable(d.data.projectId));
  const m = getDoc('modules/' + col.split('/')[1]);
  return m && readable(m.projectId) ? docs : [];
}
export function filterDoc(path, data, user) {
  if (!data) return null;
  const { col, id } = splitPath(path);
  const out = filterList(col, [{ id, data }], user);
  return out.length ? out[0].data : null;
}
/* uploading needs a working role somewhere; opening a file needs any role somewhere (file ids are random and only reach members) */
export function canUpload(user) { return isOwner(user) || listDocs('projects').some(p => can.note(roleIn(p.data, user))); }
export function canOpenFiles(user) { return isOwner(user) || listDocs('projects').some(p => !!roleIn(p.data, user)); }

/* ---------- writing ---------- */
const getPath = (o, path) => path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
const same = (a, b) => JSON.stringify(a == null ? '' : a) === JSON.stringify(b == null ? '' : b);
/* _expect: {field or dotted path: value the page last saw, or {oneOf: [...]} when its own earlier writes may still be landing};
   anything else stored means someone changed it meanwhile */
function checkExpect(cur, expect) {
  if (expect == null) return;
  if (!isObj(expect)) throw bad('bad _expect');
  for (const [k, v] of Object.entries(expect)) {
    const now = k === 'stage' ? normStage(cur.stage) : getPath(cur, k);
    const ok = (isObj(v) && Array.isArray(v.oneOf) ? v.oneOf : [v]).some(x => same(now, k === 'stage' ? normStage(x) : x));
    if (!ok) throw conflict('This card was changed by someone else just now.');
  }
}
const clampTime = t => (Number.isFinite(t) && Math.abs(t - Date.now()) <= SKEW ? t : Date.now());

/* returns {op, data?, path?, after?}: op is 'set', 'update', 'remove' or 'removeProject' */
export function authorizeWrite(user, method, path, body) {
  const { col, id } = splitPath(path);
  if (method !== 'DELETE' && !isObj(body)) throw bad('document must be an object');
  if (col === 'projects') return writeProject(user, method, path, body);
  if (col === 'modules') return writeModule(user, method, path, id, body);
  return writeLog(user, method, path, col.split('/')[1], body);
}

/* ---------- projects ---------- */
function writeProject(user, method, path, body) {
  const cur = getDoc(path), now = Date.now();
  if (method === 'PUT') {
    if (cur) throw new ApiError(409, 'exists', 'This project already exists.');
    if (!canAddProject(user)) throw forbid('Only managers can create projects.');
    const name = str(body.name, 80).trim();
    if (!name) throw bad('A project needs a name.');
    return { op: 'set', data: {
      name, code: str(body.code, 16).trim().toUpperCase(), order: Number.isFinite(body.order) ? body.order : now, demo: false, createdAt: now,
      /* the creator is the project's first manager */
      members: { [user.id]: { role: 'manager', name: user.name || '', t: now, by: user.id, byName: user.name || '' } },
    } };
  }
  if (!cur) throw new ApiError(404, 'not_found', 'document does not exist');
  const role = roleIn(cur, user);
  if (method === 'DELETE') {
    if (role !== 'manager') throw forbid('Only managers can delete a project.');
    return { op: 'removeProject' };
  }
  const data = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === 'name' || k === 'code') {
      if (role !== 'manager') throw forbid('Only managers can edit the project.');
      data[k] = k === 'name' ? str(v, 80).trim() : str(v, 16).trim().toUpperCase();
      if (k === 'name' && !data.name) throw bad('A project needs a name.');
    } else if (k === 'members') data.members = membersPatch(cur, role, user, v, now);
    else throw bad('Unknown project field: ' + k);
  }
  return { op: 'update', data };
}
function membersPatch(cur, role, user, patch, now) {
  if (!isObj(patch)) throw bad('bad members');
  const out = {};
  for (const [uid, v] of Object.entries(patch)) {
    const existing = cur.members && cur.members[uid];
    if (uid === user.id) {
      /* yourself: ask to join (when you have no role yet), or withdraw your own request; never set your own role */
      if (v === null && existing && existing.role === 'pending') out[uid] = null;
      else if (isObj(v) && v.role === 'pending' && !role) out[uid] = { role: 'pending', want: ROLE_IDS.includes(v.want) ? v.want : 'viewer', name: user.name || str(v.name, 80), t: now };
      else throw forbid('You cannot change your own role.');
    } else {
      if (role !== 'manager') throw forbid('Only managers can change members.');
      if (v === null) out[uid] = null;
      else if (isObj(v) && ROLE_IDS.includes(v.role)) out[uid] = { role: v.role, want: null, t: now, by: user.id, byName: user.name || '' };
      else throw bad('bad member entry');
    }
  }
  return out;
}

/* ---------- cards ---------- */
const ID_FIELDS = ['castNo', 'name', 'creator'];
const WORK_FIELDS = ['issue', 'pdfLink', 'hold', 'holdSince', 'holdBy', 'files'];
const NOTE_FIELDS = ['lastNote', 'open'];
const MOVE_FIELDS = ['stage', 'stageSince', 'rev', 'backs', 'stages'];

function checkCast(projectId, castNo, selfId) {
  const v = normCast(castNo);
  if (!v) throw bad('Cast no. cannot be empty.');
  const k = castKey(v);
  if (listDocs('modules').some(d => d.id !== selfId && d.data.projectId === projectId && castKey(d.data.castNo) === k)) {
    throw new ApiError(409, 'duplicate', 'Cast no. ' + v + ' already exists in this project.');
  }
  return v;
}

function writeModule(user, method, path, id, body) {
  const cur = getDoc(path), now = Date.now();
  if (method === 'PUT') {
    if (cur) throw new ApiError(409, 'exists', 'This card already exists.');
    if (roleIn(projectOf(body.projectId), user) !== 'manager') throw forbid('Only managers can create cards.');
    const creator = str(body.creator, 40);
    return { op: 'set', data: {
      projectId: body.projectId, castNo: checkCast(body.projectId, body.castNo, id), name: str(body.name, 80), creator,
      stage: 'firstcut', rev: '0', hold: false, holdSince: null, holdBy: '', issue: '', pdfLink: '', files: {},
      stages: { firstcut: { who: creator, t: now, by: user.id } }, stageSince: now,
      createdAt: now, createdBy: user.id, updatedAt: now, updatedBy: user.id,
    } };
  }
  if (!cur) throw new ApiError(404, 'not_found', 'document does not exist');
  const role = roleIn(projectOf(cur.projectId), user);
  if (method === 'DELETE') {
    if (role !== 'manager') throw forbid('Only managers can delete cards.');
    return { op: 'remove' };
  }
  if (!can.note(role)) throw forbid(role === 'viewer' ? 'Viewers cannot change cards.' : 'You have no role in this project.');

  const { _expect: expect, _undo: undo, ...patch } = body;
  checkExpect(cur, expect);
  const from = normStage(cur.stage);
  if (patch.stage !== undefined && SIDX[patch.stage] == null) throw bad('Unknown stage.');
  const to = patch.stage !== undefined ? patch.stage : from;
  const moving = to !== from;
  if (moving && !can.move(role, from, to)) throw forbid(role === 'engineer' ? 'Engineers can only move cards from “Checked in VN” onward.' : 'Your role cannot move this card.');

  /* undo of the move this person just made: the page restores the step entry as it was (with whoever was on it), and the
     server removes the move from the history itself */
  let after = null;
  if (undo !== undefined) {
    const lpath = 'modules/' + id + '/log/' + undo;
    const lg = /^[A-Za-z0-9_-]{1,40}$/.test(String(undo)) ? getDoc(lpath) : null;
    if (!lg || lg.type !== 'move' || lg.by !== user.id || normStage(lg.to) !== from || Date.now() - lg.t > 5 * 6e4) {
      throw conflict('This move can no longer be undone.');
    }
    if (Object.keys(patch).some(k => ![...MOVE_FIELDS, 'updatedAt', 'updatedBy'].includes(k))) throw bad('An undo only changes the step.');
    after = lpath;
  }

  const data = {};
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'updatedAt' || k === 'updatedBy') continue;
    if (ID_FIELDS.includes(k)) {
      if (!can.ident(role)) throw forbid('Your role cannot change the cast no., name or creator.');
      data[k] = k === 'castNo' ? checkCast(cur.projectId, v, id) : str(v, k === 'name' ? 80 : 40);
    } else if (WORK_FIELDS.includes(k)) {
      if (!can.work(role, from)) throw forbid('Your role cannot change this card at this step.');
      data[k] = v;
    } else if (NOTE_FIELDS.includes(k)) {
      data[k] = v;
    } else if (MOVE_FIELDS.includes(k)) {
      if (k === 'stages') {
        if (!isObj(v)) throw bad('bad stages');
        for (const [sid, e] of Object.entries(v)) {
          if (SIDX[sid] == null) throw bad('Unknown stage.');
          if (!moving && !(sid === 'firstcut' ? can.ident(role) : can.work(role, from))) throw forbid('Your role cannot change who did this step.');
          /* a step entry names its author by account: only yourself, nobody, or who is already there (undo restores it) */
          /* (the step being entered is re-signed below; an undo puts back the entry that was there) */
          if (isObj(e) && e.by != null && e.by !== user.id && !(moving && !after && sid === to) && !(after && sid !== to)) {
            const stored = cur.stages && cur.stages[sid];
            if (!(stored && stored.by === e.by)) throw bad('A step can only be signed by yourself.');
          }
        }
      } else if (!moving && !after) {
        /* without a move: the rev follows the step only; the step's start date moves with an actual date set in the history */
        if (k === 'rev' || k === 'stage') { if (k === 'rev' && !same(v, cur.rev)) throw bad('The rev changes only with the step.'); }
        else if (!can.work(role, from)) throw forbid();
      }
      data[k] = v;
    } else throw bad('Unknown card field: ' + k);
  }
  if (moving && !after) {
    data.stageSince = clampTime(data.stageSince);
    /* the step entered is signed by whoever moved the card */
    if (isObj(data.stages) && isObj(data.stages[to])) data.stages[to].by = user.id;
  }
  data.updatedAt = now; data.updatedBy = user.id;
  return { op: 'update', data, after };
}

/* ---------- activity log: only added to; a note can be withdrawn but leaves a mark ---------- */
const LOG_FIELDS = {
  move: ['from', 'to', 'back', 'rev', 'fromRev'],
  note: ['text', 'open', 'stage', 'rev'],
  hold: ['on', 'reason', 'since', 'stage', 'rev'],
  file: ['action', 'fid', 'name', 'size', 'upWho', 'stage', 'rev'],
};
function writeLog(user, method, path, mid, body) {
  const mod = getDoc('modules/' + mid);
  if (!mod) throw new ApiError(404, 'not_found', 'card does not exist');
  const role = roleIn(projectOf(mod.projectId), user);
  const cur = getDoc(path), now = Date.now();
  if (!can.note(role)) throw forbid(role === 'viewer' ? 'Viewers cannot add to the history.' : 'You have no role in this project.');

  if (method === 'PUT') {
    if (cur) throw new ApiError(409, 'exists', 'This history entry already exists.');
    const fields = LOG_FIELDS[body.type];
    if (!fields) throw bad('Unknown history entry type.');
    if (body.type === 'move' && !can.move(role, normStage(body.from), normStage(body.to))) throw forbid();
    if ((body.type === 'hold' || body.type === 'file') && !can.work(role, mod.stage)) throw forbid();
    const data = { type: body.type, t: clampTime(body.t), who: str(body.who, 40), by: user.id };
    for (const f of fields) if (body[f] !== undefined) data[f] = f === 'text' ? str(body[f], 4000) : body[f];
    return { op: 'set', data };
  }
  if (!cur) throw new ApiError(404, 'not_found', 'history entry does not exist');

  if (method === 'DELETE') {
    if (cur.type !== 'note') throw forbid('History entries cannot be deleted.');
    if (cur.by !== user.id && role !== 'manager') throw forbid('Only the author or a manager can delete a note.');
    if (cur.deleted) return { op: 'none' };
    return { op: 'set', data: { ...cur, text: '', open: false, deleted: true, deletedAt: now, deletedBy: user.id, deletedByName: user.name || '' } };
  }

  const data = {};
  const allowed = { note: ['open', 'resolvedAt', 'resolvedBy'], move: ['at', 'atBy'], hold: ['reason'] }[cur.type] || [];
  for (const [k, v] of Object.entries(body)) {
    if (!allowed.includes(k)) throw forbid('This part of the history cannot be changed.');
    data[k] = v;
  }
  if (cur.type === 'note') {
    if (cur.deleted) throw conflict('This note was deleted.');
    if (data.resolvedAt) { data.resolvedAt = now; data.resolvedById = user.id; }
  } else if (cur.type === 'move') {
    if (cur.by !== user.id && role !== 'manager') throw forbid('Only who made the move or a manager can set its actual date.');
    if (!Number.isFinite(data.at) || data.at > now + 5 * 6e4) throw bad('The actual date cannot be in the future.');
    data.atBy = user.id;
  } else if (cur.type === 'hold') {
    if (!can.work(role, mod.stage)) throw forbid();
    if (cur.reason) throw conflict('This HOLDING already has a reason.');
    data.reason = str(data.reason, 2000);
  }
  return { op: 'update', data };
}
