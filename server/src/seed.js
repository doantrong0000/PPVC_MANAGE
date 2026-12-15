/* load the sample data (tools/seed/_all.json: 2 projects, 36 cards) and give the dev users their roles; refuses to run twice */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import * as docs from './docs.js';
import { DEV_USERS } from './auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, '../../tools/seed/_all.json');
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

if (docs.list('projects').length && !process.argv.includes('--force')) {
  console.log('Database already has projects; run with --force to add the sample data anyway.');
  process.exit(0);
}

const t0 = Date.now() - 3 * 864e5;
const qUser = db.prepare('INSERT INTO users (id, email, name, created) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING');
for (const [id, u] of Object.entries(DEV_USERS)) qUser.run(id, u.email, u.name, t0);

for (const [id, p] of Object.entries(data.projects)) {
  p.members = {
    u_mgr: { role: 'manager', name: DEV_USERS.u_mgr.name, t: t0 },
    u_eng: { role: 'engineer', name: DEV_USERS.u_eng.name, t: t0 },
    u_bim: { role: 'designer', name: DEV_USERS.u_bim.name, t: t0 },
    u_req: { role: 'pending', want: 'engineer', name: DEV_USERS.u_req.name, t: t0 + 864e5 },
  };
  docs.set('projects/' + id, p);
}
for (const [id, m] of Object.entries(data.modules)) docs.set('modules/' + id, m);
console.log(`Seeded ${Object.keys(data.projects).length} projects and ${Object.keys(data.modules).length} cards.`);
