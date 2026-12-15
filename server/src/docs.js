import { db } from './db.js';
import { changed } from './realtime.js';

/* only these collections exist; ids are what the client generates (random, url-safe) */
const COL_RE = /^(projects|modules|modules\/[A-Za-z0-9_-]{1,40}\/log)$/;
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_DOC = 256 * 1024;

export class ApiError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

export function checkCol(col) {
  if (typeof col !== 'string' || !COL_RE.test(col)) throw new ApiError(400, 'invalid_argument', 'bad collection');
  return col;
}
export function splitPath(p) {
  if (typeof p !== 'string') throw new ApiError(400, 'invalid_argument', 'bad path');
  const i = p.lastIndexOf('/');
  const col = checkCol(p.slice(0, i)), id = p.slice(i + 1);
  if (!ID_RE.test(id)) throw new ApiError(400, 'invalid_argument', 'bad id');
  return { col, id };
}
function checkData(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new ApiError(400, 'invalid_argument', 'document must be an object');
  if (JSON.stringify(d).length > MAX_DOC) throw new ApiError(413, 'too_large', 'document too large');
  return d;
}

const qList = db.prepare('SELECT id, data FROM docs WHERE col = ?');
const qGet = db.prepare('SELECT data FROM docs WHERE col = ? AND id = ?');
const qPut = db.prepare('INSERT INTO docs (col, id, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data, updated = excluded.updated');
const qDel = db.prepare('DELETE FROM docs WHERE col = ? AND id = ?');
const qDelCol = db.prepare('DELETE FROM docs WHERE col = ?');

export function list(col) {
  return qList.all(checkCol(col)).map(r => ({ id: r.id, data: JSON.parse(r.data) }));
}
export function get(path) {
  const { col, id } = splitPath(path);
  const r = qGet.get(col, id);
  return r ? JSON.parse(r.data) : null;
}
export function set(path, data) {
  const { col, id } = splitPath(path);
  qPut.run(col, id, JSON.stringify(checkData(data)), Date.now());
  changed(col);
}

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
/* nested objects merge key by key (stages, files, members, open, backs), so two people editing different entries never overwrite each other */
function merge(target, patch) {
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (isObj(v) && isObj(target[k])) merge(target[k], v);
    else target[k] = v === undefined ? null : structuredClone(v);
  }
}
export function update(path, patch) {
  const { col, id } = splitPath(path);
  checkData(patch);
  const r = qGet.get(col, id);
  if (!r) throw new ApiError(404, 'not_found', 'document does not exist');
  const cur = JSON.parse(r.data);
  merge(cur, patch);
  qPut.run(col, id, JSON.stringify(checkData(cur)), Date.now());
  changed(col);
}
export function remove(path) {
  const { col, id } = splitPath(path);
  qDel.run(col, id);
  /* a deleted card takes its activity log with it */
  if (col === 'modules') qDelCol.run('modules/' + id + '/log');
  changed(col);
}
