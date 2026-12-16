/* permission and history rules, end to end against a running server with the sample data loaded:
     DATA_DIR=<empty dir> node src/seed.js && DATA_DIR=<same> PORT=3102 node src/index.js
     node --test test/permissions.test.mjs          (BASE defaults to http://localhost:3102)
   Covers the holes found in docs/use-cases (test-*.md): no-role and viewer writes, self-promotion, engineer limits,
   forged authors, history deletion, concurrent moves, undo, duplicate cast no., project delete cascade. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://localhost:3102';
const jars = {};
async function login(id) {
  const r = await fetch(BASE + '/auth/dev-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
  assert.equal(r.status, 200, 'dev login ' + id);
  jars[id] = r.headers.get('set-cookie').split(';')[0];
}
async function api(who, method, url, body) {
  const r = await fetch(BASE + url, {
    method, headers: { cookie: jars[who], 'X-PPVC': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null; try { data = await r.json(); } catch { /* empty */ }
  return { status: r.status, data };
}
const doc = (who, path) => api(who, 'GET', '/api/doc?path=' + encodeURIComponent(path)).then(r => r.data && r.data.data);
const patch = (who, path, body) => api(who, 'PATCH', '/api/doc?path=' + encodeURIComponent(path), body);
const put = (who, path, body) => api(who, 'PUT', '/api/doc?path=' + encodeURIComponent(path), body);
const del = (who, path) => api(who, 'DELETE', '/api/doc?path=' + encodeURIComponent(path));
const list = (who, col) => api(who, 'GET', '/api/list?col=' + encodeURIComponent(col)).then(r => r.data);
const rid = p => p + Math.random().toString(36).slice(2, 10);

/* sample cards: demo-b 0101–0104 at sent0/engcheck (engineer may act), 0109–0112 at firstcut */
const B_SENT0 = 'modules/b-a-l02-m01', B_ENG = 'modules/b-a-l02-m03', B_FIRST = 'modules/b-a-l04-m01', B_CHECK = 'modules/b-a-l03-m03';

test('setup', async () => { for (const u of ['u_test', 'u_mgr', 'u_eng', 'u_bim', 'u_new']) await login(u); });

test('people outside a project cannot see its cards or change anything', async () => {
  const mods = await list('u_new', 'modules');
  assert.equal(mods.length, 0, 'no cards for a non-member');
  const projects = await list('u_new', 'projects');
  assert.ok(projects.every(p => Object.keys(p.data.members).length === 0), 'member lists hidden');
  assert.equal((await patch('u_new', B_SENT0, { issue: 'x' })).status, 403);
  assert.equal((await patch('u_new', 'projects/demo-b', { members: { u_new: { role: 'manager' } } })).status, 403, 'no self-promotion');
  assert.equal((await patch('u_new', 'projects/demo-b', { members: { u_mgr: { role: 'designer' } } })).status, 403, 'cannot demote a manager');
  assert.equal((await del('u_new', B_SENT0)).status, 403);
  assert.equal((await put('u_new', 'projects/' + rid('p'), { name: 'X' })).status, 403, 'only managers create projects');
});

test('asking to join, then becoming a Viewer: sees cards, changes nothing', async () => {
  assert.equal((await patch('u_new', 'projects/demo-b', { members: { u_new: { role: 'pending', want: 'viewer' } } })).status, 200);
  const p = await doc('u_mgr', 'projects/demo-b');
  assert.equal(p.members.u_new.role, 'pending');
  assert.equal((await patch('u_mgr', 'projects/demo-b', { members: { u_new: { role: 'viewer' } } })).status, 200);
  assert.equal((await list('u_new', 'modules')).length, 12, 'viewer sees the project cards');
  assert.equal((await patch('u_new', B_SENT0, { issue: 'viewer' })).status, 403);
  assert.equal((await put('u_new', B_SENT0 + '/log/' + rid('l'), { type: 'note', text: 'hi' })).status, 403);
  assert.equal((await patch('u_new', 'projects/demo-b', { members: { u_new: { role: 'manager' } } })).status, 403, 'viewer cannot promote self');
});

test('engineer: no firstcut work, no identity edits, no going back to firstcut, no self-promotion, no deletes', async () => {
  assert.equal((await patch('u_eng', B_FIRST, { issue: 'eng' })).status, 403, 'work at firstcut');
  assert.equal((await patch('u_eng', B_FIRST, { stage: 'checkvn', stageSince: Date.now(), rev: '0', stages: { checkvn: { who: 'Lan', t: Date.now(), by: 'u_eng' } } })).status, 403, 'move out of firstcut');
  assert.equal((await patch('u_eng', B_SENT0, { name: 'renamed' })).status, 403, 'identity');
  assert.equal((await patch('u_eng', B_SENT0, { stage: 'firstcut', stageSince: Date.now(), rev: '0', stages: { firstcut: { who: '', t: Date.now(), by: 'u_eng', back: true } } })).status, 403, 'back to firstcut');
  assert.equal((await patch('u_eng', 'projects/demo-b', { members: { u_eng: { role: 'manager' } } })).status, 403);
  assert.equal((await del('u_eng', B_SENT0)).status, 403);
  assert.equal((await put('u_eng', 'modules/' + rid('m'), { projectId: 'demo-b', castNo: '9999' })).status, 403, 'create card');
});

test('the server signs moves and history with the real account', async () => {
  const t = Date.now();
  const r = await patch('u_eng', B_ENG, { stage: 'sent0', stageSince: t, rev: '0', stages: { sent0: { who: 'Manager Minh', t, by: 'u_mgr' } }, _expect: { stage: 'engcheck' } });
  assert.equal(r.status, 200);
  const m = await doc('u_eng', B_ENG);
  assert.equal(m.stages.sent0.by, 'u_eng', 'forged step author replaced');
  assert.equal(m.updatedBy, 'u_eng');
  const lid = rid('l');
  assert.equal((await put('u_eng', B_ENG + '/log/' + lid, { type: 'move', from: 'engcheck', to: 'sent0', by: 'u_mgr', t, who: 'Lan' })).status, 200);
  assert.equal((await doc('u_eng', B_ENG + '/log/' + lid)).by, 'u_eng', 'forged log author replaced');
  assert.equal((await patch('u_eng', B_ENG + '/log/' + lid, { at: Date.now() + 30 * 864e5 })).status, 400, 'actual date in the future');
  assert.equal((await patch('u_eng', B_ENG + '/log/' + lid, { from: 'firstcut' })).status, 403, 'history fields are fixed');
  assert.equal((await del('u_eng', B_ENG + '/log/' + lid)).status, 403, 'moves cannot be deleted');
});

test('notes: only author or manager may delete, and it leaves a mark', async () => {
  const lid = rid('n');
  assert.equal((await put('u_eng', B_SENT0 + '/log/' + lid, { type: 'note', text: 'rebar clash at grid C', open: true })).status, 200);
  assert.equal((await del('u_bim', B_SENT0 + '/log/' + lid)).status, 403, 'designer cannot delete an engineer note');
  assert.equal((await del('u_eng', B_SENT0 + '/log/' + lid)).status, 200);
  const n = await doc('u_mgr', B_SENT0 + '/log/' + lid);
  assert.ok(n && n.deleted && n.text === '' && n.deletedBy === 'u_eng', 'tombstone kept');
});

test('two people moving the same card: the second is refused', async () => {
  const t = Date.now();
  const a = patch('u_bim', B_CHECK, { stage: 'updated', stageSince: t, rev: '0', stages: { updated: { who: 'Huy', t, by: 'u_bim' } }, _expect: { stage: 'checkvn' } });
  const b = patch('u_mgr', B_CHECK, { stage: 'engcheck', stageSince: t, rev: '0', stages: { engcheck: { who: 'Minh', t, by: 'u_mgr' } }, _expect: { stage: 'checkvn' } });
  const statuses = (await Promise.all([a, b])).map(r => r.status).sort();
  assert.deepEqual(statuses, [200, 409]);
});

test('field edits: a stale value is refused, own pending writes are accepted', async () => {
  const m = await doc('u_bim', B_FIRST);
  assert.equal((await patch('u_bim', B_FIRST, { issue: 'one', _expect: { issue: { oneOf: [m.issue || ''] } } })).status, 200);
  assert.equal((await patch('u_mgr', B_FIRST, { issue: 'two', _expect: { issue: m.issue || '' } })).status, 409, 'manager saw the old value');
  assert.equal((await patch('u_bim', B_FIRST, { issue: 'three', _expect: { issue: { oneOf: [m.issue || '', 'one'] } } })).status, 200, 'own earlier write');
});

test('undo: only your own recent move, and the server removes it from history', async () => {
  const card = 'modules/b-a-l04-m02', t = Date.now(), lid = rid('u');
  const before = await doc('u_bim', card);
  assert.equal((await patch('u_bim', card, { stage: 'checkvn', stageSince: t, rev: '0', stages: { checkvn: { who: 'Huy', t, by: 'u_bim' } }, _expect: { stage: 'firstcut' } })).status, 200);
  assert.equal((await put('u_bim', card + '/log/' + lid, { type: 'move', from: 'firstcut', to: 'checkvn', back: false, rev: '0', fromRev: '0', t })).status, 200);
  const undoBody = { stage: 'firstcut', stageSince: before.stageSince, rev: '0', stages: { checkvn: null }, _expect: { stage: 'checkvn', stageSince: t }, _undo: lid };
  assert.equal((await patch('u_mgr', card, undoBody)).status, 409, 'someone else cannot undo it');
  assert.equal((await patch('u_bim', card, undoBody)).status, 200);
  assert.equal((await doc('u_bim', card)).stage, 'firstcut');
  assert.equal(await doc('u_bim', card + '/log/' + lid), null, 'move removed from history');
});

test('manager: duplicate cast no. refused; deleting a project removes its cards', async () => {
  const pid = rid('p');
  assert.equal((await put('u_mgr', 'projects/' + pid, { name: 'Temp', code: 'TMP', members: { u_new: { role: 'manager' } } })).status, 200);
  const p = await doc('u_mgr', 'projects/' + pid);
  assert.deepEqual(Object.keys(p.members), ['u_mgr'], 'members set by the server, creator only');
  assert.equal((await put('u_mgr', 'modules/' + rid('m'), { projectId: pid, castNo: '0001', name: 'A' })).status, 200);
  assert.equal((await put('u_mgr', 'modules/' + rid('m'), { projectId: pid, castNo: '1' })).status, 409, '0001 and 1 are the same cast no.');
  assert.equal((await del('u_mgr', 'projects/' + pid)).status, 200);
  const left = (await list('u_test', 'modules')).filter(d => d.data.projectId === pid);
  assert.equal(left.length, 0, 'no orphan cards');
});

test('viewers cannot upload files', async () => {
  const fd = new FormData();
  fd.append('file', new Blob(['%PDF-1.4\n%test\n'], { type: 'application/pdf' }), 'x.pdf');
  const r = await fetch(BASE + '/api/assets', { method: 'POST', headers: { cookie: jars.u_new, 'X-PPVC': '1' }, body: fd });
  /* u_new is a Viewer in demo-b and has no role in demo-a */
  assert.equal(r.status, 403);
});
