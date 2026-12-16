import crypto from 'node:crypto';
import express from 'express';
import { ConfidentialClientApplication, CryptoProvider } from '@azure/msal-node';
import { config } from './config.js';
import { db } from './db.js';
import { ApiError } from './docs.js';

const COOKIE = 'ppvc_sid';
const SESSION_MS = 30 * 864e5;
const LOGIN_SCOPES = ['openid', 'profile', 'email', 'User.Read'];
export const TEAMS_SCOPES = ['Chat.Read', 'ChannelMessage.Read.All'];

/* test users for dev login (same ids as the old harness: ?as=u_mgr …); u_test is the board owner */
export const DEV_USERS = {
  u_test: { name: 'Doan Trong', email: 'owner@dev.local' },
  u_mgr: { name: 'Manager Minh', email: 'mgr@dev.local' },
  u_eng: { name: 'Engineer Lan', email: 'eng@dev.local' },
  u_bim: { name: 'BIM Huy', email: 'bim@dev.local' },
  u_new: { name: 'New User', email: 'new@dev.local' },
  u_req: { name: 'Engineer Tam', email: 'req@dev.local' },
};

const qUser = db.prepare('SELECT id, email, name FROM users WHERE id = ?');
const qUpsertUser = db.prepare('INSERT INTO users (id, email, name, created) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name');
const qSession = db.prepare('SELECT user_id, account, expires FROM sessions WHERE sid = ?');
const qNewSession = db.prepare('INSERT INTO sessions (sid, user_id, account, expires) VALUES (?, ?, ?, ?)');
const qDelSession = db.prepare('DELETE FROM sessions WHERE sid = ?');
const qPurge = db.prepare('DELETE FROM sessions WHERE expires < ?');
const qKvGet = db.prepare('SELECT v FROM kv WHERE k = ?');
const qKvSet = db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v');

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const secure = config.appUrl.startsWith('https://');
function setCookie(res, value, maxAgeMs) {
  res.append('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure ? '; Secure' : ''}`);
}

function startSession(res, user, account) {
  qUpsertUser.run(user.id, user.email || null, user.name || '', Date.now());
  const sid = crypto.randomBytes(32).toString('base64url');
  qNewSession.run(sid, user.id, account || null, Date.now() + SESSION_MS);
  qPurge.run(Date.now());
  setCookie(res, sid, SESSION_MS);
}

export function isOwner(user) {
  if (config.authMode === 'dev') return user.id === 'u_test';
  return !!user.email && config.ownerEmails.includes(user.email.toLowerCase());
}

/* req.user for every request with a live session */
export function sessionMiddleware(req, res, next) {
  const sid = cookies(req)[COOKIE];
  if (sid) {
    const s = qSession.get(sid);
    if (s && s.expires > Date.now()) {
      const u = qUser.get(s.user_id);
      if (u) { req.user = u; req.sid = sid; req.account = s.account; }
    } else if (s) qDelSession.run(sid);
  }
  next();
}
export function requireUser(req, res, next) {
  if (!req.user) return next(new ApiError(401, 'unauthenticated', 'sign in first'));
  next();
}

/* ---------- Microsoft 365 (Entra ID) ---------- */
let cca = null;
const pending = new Map(); // state -> {verifier, t}
if (config.authMode === 'microsoft') {
  /* the token cache (refresh tokens for the Teams search) survives restarts in the kv table */
  const cachePlugin = {
    beforeCacheAccess: async ctx => { const r = qKvGet.get('msal'); if (r) ctx.tokenCache.deserialize(r.v); },
    afterCacheAccess: async ctx => { if (ctx.cacheHasChanged) qKvSet.run('msal', ctx.tokenCache.serialize()); },
  };
  cca = new ConfidentialClientApplication({
    auth: {
      clientId: config.azure.clientId,
      authority: 'https://login.microsoftonline.com/' + config.azure.tenantId,
      clientSecret: config.azure.clientSecret,
    },
    cache: { cachePlugin },
  });
}
const redirectUri = config.appUrl + '/auth/callback';
const loginScopes = () => config.teamsSearch ? LOGIN_SCOPES.concat(TEAMS_SCOPES) : LOGIN_SCOPES;

/* an access token for Microsoft Graph on behalf of the signed-in person (null when they need to sign in again) */
export async function graphToken(req, scopes) {
  if (!cca || !req.account) return null;
  const account = await cca.getTokenCache().getAccountByHomeId(req.account);
  if (!account) return null;
  try { return (await cca.acquireTokenSilent({ account, scopes })).accessToken; }
  catch { return null; }
}

export const authRouter = express.Router();

authRouter.get('/auth/config', (req, res) => {
  res.json({ mode: config.authMode, devUsers: config.authMode === 'dev' ? Object.entries(DEV_USERS).map(([id, u]) => ({ id, name: u.name })) : [] });
});

authRouter.get('/auth/login', async (req, res, next) => {
  try {
    if (config.authMode !== 'microsoft') return res.redirect('/');
    const cp = new CryptoProvider();
    const { verifier, challenge } = await cp.generatePkceCodes();
    const state = crypto.randomBytes(16).toString('base64url');
    const now = Date.now();
    for (const [k, v] of pending) if (now - v.t > 10 * 6e4) pending.delete(k);
    pending.set(state, { verifier, t: now });
    const url = await cca.getAuthCodeUrl({ scopes: loginScopes(), redirectUri, state, codeChallenge: challenge, codeChallengeMethod: 'S256', prompt: 'select_account' });
    res.redirect(url);
  } catch (e) { next(e); }
});

authRouter.get('/auth/callback', async (req, res, next) => {
  try {
    if (config.authMode !== 'microsoft') return res.redirect('/');
    const { code, state, error, error_description: desc } = req.query;
    if (error) return res.redirect('/?login_error=' + encodeURIComponent(String(desc || error).slice(0, 200)));
    const p = state && pending.get(String(state));
    if (!p || !code) return res.redirect('/?login_error=' + encodeURIComponent('The sign-in attempt expired. Please try again.'));
    pending.delete(String(state));
    const r = await cca.acquireTokenByCode({ code: String(code), scopes: loginScopes(), redirectUri, codeVerifier: p.verifier });
    const claims = r.idTokenClaims || {};
    const id = String(claims.oid || r.account.localAccountId || r.uniqueId);
    startSession(res, { id, email: claims.preferred_username || claims.email || r.account.username || '', name: claims.name || r.account.name || '' }, r.account.homeAccountId);
    res.redirect('/');
  } catch (e) { next(e); }
});

authRouter.post('/auth/dev-login', express.json(), (req, res, next) => {
  if (config.authMode !== 'dev') return next(new ApiError(404, 'not_found'));
  const id = String((req.body && req.body.id) || '');
  const u = DEV_USERS[id];
  if (!u) return next(new ApiError(400, 'invalid_argument', 'unknown dev user'));
  startSession(res, { id, ...u }, null);
  res.json({ ok: true });
});

authRouter.post('/auth/logout', (req, res) => {
  if (req.sid) qDelSession.run(req.sid);
  setCookie(res, '', 0);
  res.json({ ok: true });
});
