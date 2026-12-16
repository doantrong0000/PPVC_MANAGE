/* client for the Node API: documents (collections / docs with live snapshots over SSE), the signed-in user, PDF files */

class ApiErr extends Error {
  constructor(code, message, status) { super(message || code); this.code = code; this.status = status; }
}

let onAuthLost = () => {};
export function setAuthLostHandler(fn) { onAuthLost = fn; }

async function call(method, url, body, isForm) {
  let r;
  try {
    r = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: Object.assign({ 'X-PPVC': '1' }, body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiErr('unavailable', 'network error');
  }
  let data = null;
  try { data = await r.json(); } catch { /* empty body */ }
  if (!r.ok) {
    const code = (data && data.code) || (r.status >= 500 ? 'unavailable' : 'error_' + r.status);
    if (r.status === 401 && code === 'unauthenticated') onAuthLost();
    throw new ApiErr(code, data && data.message, r.status);
  }
  return data;
}

const rid = () => {
  const a = crypto.getRandomValues(new Uint8Array(15));
  return Array.from(a, b => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[b % 62]).join('');
};
const enc = encodeURIComponent;

function snapOf(list, fromCache) {
  const docs = list.map(d => ({ id: d.id, exists: true, data: () => d.data }));
  return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache } };
}

function docRef(path) {
  const id = path.slice(path.lastIndexOf('/') + 1);
  return {
    id, path,
    async get() { const r = await call('GET', '/api/doc?path=' + enc(path)); return { id, exists: r.exists, data: () => r.data }; },
    set: d => call('PUT', '/api/doc?path=' + enc(path), d),
    update: d => call('PATCH', '/api/doc?path=' + enc(path), d),
    delete: () => call('DELETE', '/api/doc?path=' + enc(path)),
  };
}

function colRef(col) {
  return {
    path: col,
    doc: id => docRef(col + '/' + (id || rid())),
    async get() { return snapOf(await call('GET', '/api/list?col=' + enc(col)), false); },
    /* every change to the collection arrives as a full snapshot; while the stream is down the last one is re-sent marked fromCache */
    onSnapshot(fn, onErr) {
      let last = null, closed = false, failures = 0;
      const es = new EventSource('/api/watch?col=' + enc(col));
      es.addEventListener('snapshot', e => {
        if (closed) return;
        failures = 0;
        try { last = JSON.parse(e.data); } catch { return; }
        fn(snapOf(last, false));
      });
      es.onerror = () => {
        if (closed) return;
        failures++;
        if (last) fn(snapOf(last, true));
        /* never connected at all: most likely signed out; check, and report as an error after a few tries */
        if (!last && failures >= 3) {
          call('GET', '/api/me').then(() => onErr && onErr({ code: 'unavailable' }), e2 => onErr && onErr(e2));
          closed = true; es.close();
        }
      };
      return () => { closed = true; es.close(); };
    },
  };
}

export const db = { collection: colRef, doc: docRef };

export const auth = {
  config: () => call('GET', '/auth/config'),
  me: () => call('GET', '/api/me'),
  devLogin: id => call('POST', '/auth/dev-login', { id }),
  logout: () => call('POST', '/auth/logout', {}),
  profiles: ids => call('GET', '/api/users?ids=' + enc([].concat(ids).join(','))),
  savePrefs: prefs => call('PUT', '/api/prefs', prefs),
};

export const assets = {
  async upload(file) {
    const fd = new FormData();
    fd.append('file', file, file.name);
    return call('POST', '/api/assets', fd, true);
  },
  delete: id => call('DELETE', '/api/assets/' + enc(id)),
  url: id => '/api/assets/' + enc(id),
};

export const teams = {
  search: input => call('POST', '/api/teams/search', input),
};

/* save a file the browser makes (CSV export) */
export function saveFile(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
