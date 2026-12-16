/* live updates over Server-Sent Events: each stream watches one collection and receives the whole collection (as that viewer
   may see it) whenever it changes */
const streams = new Map(); // col -> Map<res, filter>
const dirty = new Set();
let timer = null;
let lister = null;

export function setLister(fn) { lister = fn; }

function send(res, col, filter) {
  res.write('event: snapshot\ndata: ' + JSON.stringify(filter(lister(col))) + '\n\n');
}

export function watch(col, req, res, filter = l => l) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  if (!streams.has(col)) streams.set(col, new Map());
  streams.get(col).set(res, filter);
  send(res, col, filter);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(ping);
    const s = streams.get(col);
    if (s) { s.delete(res); if (!s.size) streams.delete(col); }
  });
}

/* several writes in a row (a batch create, a move plus its log entry) go out as one snapshot;
   a change to the projects (who is a member) can change what each person may see of every collection */
export function changed(col) {
  if (col === 'projects') for (const c of streams.keys()) dirty.add(c);
  else if (!streams.has(col)) return;
  else dirty.add(col);
  if (!timer) timer = setTimeout(flush, 30);
}
function flush() {
  timer = null;
  for (const col of dirty) {
    const s = streams.get(col);
    if (s) for (const [res, filter] of s) send(res, col, filter);
  }
  dirty.clear();
}
