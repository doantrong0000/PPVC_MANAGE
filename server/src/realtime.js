/* live updates over Server-Sent Events: each stream watches one collection and receives the whole collection whenever it changes */
const streams = new Map(); // col -> Set<res>
const dirty = new Set();
let timer = null;
let lister = null;

export function setLister(fn) { lister = fn; }

function send(res, col) {
  res.write('event: snapshot\ndata: ' + JSON.stringify(lister(col)) + '\n\n');
}

export function watch(col, req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  if (!streams.has(col)) streams.set(col, new Set());
  streams.get(col).add(res);
  send(res, col);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(ping);
    const s = streams.get(col);
    if (s) { s.delete(res); if (!s.size) streams.delete(col); }
  });
}

/* several writes in a row (a batch create, a move plus its log entry) go out as one snapshot */
export function changed(col) {
  if (!streams.has(col)) return;
  dirty.add(col);
  if (!timer) timer = setTimeout(flush, 30);
}
function flush() {
  timer = null;
  for (const col of dirty) {
    const s = streams.get(col);
    if (s) for (const res of s) send(res, col);
  }
  dirty.clear();
}
