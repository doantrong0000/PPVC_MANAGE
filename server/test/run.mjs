/* npm test: a throwaway database with the sample data, a server on a spare port, the test files against it, then clean up */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppvc-test-'));
const port = 3102;
const env = { ...process.env, DATA_DIR: dir, PORT: String(port), APP_URL: 'http://localhost:' + port, NODE_ENV: 'test', AZURE_CLIENT_ID: '', OWNER_EMAILS: '' };

const seed = spawnSync(process.execPath, ['src/seed.js'], { cwd: root, env, stdio: 'inherit' });
if (seed.status) process.exit(seed.status);
const server = spawn(process.execPath, ['src/index.js'], { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });

let code = 1;
try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://localhost:${port}/auth/config`)).ok) break; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  const files = fs.readdirSync(path.join(root, 'test')).filter(f => f.endsWith('.test.mjs')).map(f => path.join('test', f));
  code = spawnSync(process.execPath, ['--test', ...files], { cwd: root, env: { ...env, BASE: `http://localhost:${port}` }, stdio: 'inherit' }).status ?? 1;
} finally {
  server.kill();
  await new Promise(r => server.on('exit', r));
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(code);
