import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { db } from './db.js';
import * as docs from './docs.js';
import { ApiError } from './docs.js';
import { watch, setLister } from './realtime.js';
import { authRouter, sessionMiddleware, requireUser, isOwner } from './auth.js';
import { assetsRouter } from './assets.js';
import { teamsRouter } from './teams.js';

setLister(docs.list);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});
app.use(sessionMiddleware);
app.use(authRouter);

const api = express.Router();
api.use(requireUser);
/* writes need this header: a cross-site form cannot set it, so a page elsewhere cannot write with the person's cookie */
api.use((req, res, next) => {
  if (req.method !== 'GET' && req.get('X-PPVC') !== '1') return next(new ApiError(403, 'csrf', 'missing X-PPVC header'));
  next();
});
api.use(express.json({ limit: '1mb' }));

const qUsers = db.prepare('SELECT id, name FROM users WHERE id = ?');
const qPrefs = db.prepare('SELECT prefs FROM users WHERE id = ?');
const qSetPrefs = db.prepare('UPDATE users SET prefs = ? WHERE id = ?');
const readPrefs = id => { try { return JSON.parse((qPrefs.get(id) || {}).prefs || '{}') || {}; } catch { return {}; } };

api.get('/me', (req, res) => {
  const u = req.user;
  res.json({ id: u.id, name: u.name, email: u.email, avatarUrl: '', isOwner: isOwner(u), teams: config.teamsSearch && config.authMode === 'microsoft', prefs: readPrefs(u.id) });
});
/* the person's own settings; only known keys with short ids are kept */
api.put('/prefs', (req, res) => {
  const b = req.body || {}, prefs = readPrefs(req.user.id);
  if (typeof b.bg === 'string' && /^[a-z0-9-]{1,24}$/.test(b.bg)) prefs.bg = b.bg;
  if (['auto', 'on', 'off'].includes(b.motion)) prefs.motion = b.motion;
  qSetPrefs.run(JSON.stringify(prefs), req.user.id);
  res.json(prefs);
});
api.get('/users', (req, res) => {
  const ids = String(req.query.ids || '').split(',').filter(Boolean).slice(0, 50);
  const out = {};
  for (const id of ids) { const u = qUsers.get(id); if (u) out[id] = { id, name: u.name, avatarUrl: '' }; }
  res.json(out);
});

api.get('/list', (req, res) => res.json(docs.list(String(req.query.col))));
api.get('/watch', (req, res) => { const col = docs.checkCol(String(req.query.col)); watch(col, req, res); });
api.get('/doc', (req, res) => { const d = docs.get(String(req.query.path)); res.json({ exists: !!d, data: d }); });
api.put('/doc', (req, res) => { docs.set(String(req.query.path), req.body); res.json({ ok: true }); });
api.patch('/doc', (req, res) => { docs.update(String(req.query.path), req.body); res.json({ ok: true }); });
api.delete('/doc', (req, res) => { docs.remove(String(req.query.path)); res.json({ ok: true }); });
api.use(assetsRouter);
api.use(teamsRouter);

app.use('/api', api);

/* the built React app; any other path falls back to index.html */
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/|auth\/).*/, (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.too.large' ? 413 : err instanceof SyntaxError ? 400 : 500);
  const code = err.code && typeof err.code === 'string' && status < 500 ? err.code : status === 413 ? 'too_large' : status === 400 ? 'invalid_argument' : 'internal';
  if (status >= 500) console.error(err);
  if (res.headersSent) return;
  res.status(status).json({ code, message: status >= 500 ? 'server error' : String(err.message || code) });
});

app.listen(config.port, () => {
  console.log(`PPVC server on http://localhost:${config.port} (auth: ${config.authMode})`);
});
