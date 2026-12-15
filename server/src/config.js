import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;

export const config = {
  port: Number(env.PORT) || 3001,
  appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  dataDir: path.resolve(root, env.DATA_DIR || './data'),
  clientDist: path.resolve(root, '../client/dist'),
  production: env.NODE_ENV === 'production',
  azure: {
    tenantId: env.AZURE_TENANT_ID || 'organizations',
    clientId: env.AZURE_CLIENT_ID || '',
    clientSecret: env.AZURE_CLIENT_SECRET || '',
  },
  ownerEmails: (env.OWNER_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  teamsSearch: env.TEAMS_SEARCH === '1',
  maxUpload: 32 * 1024 * 1024,
};

/* dev login (pick a test user, no password) only when Microsoft sign-in is not configured, and never in production */
config.authMode = config.azure.clientId ? 'microsoft' : 'dev';
if (config.authMode === 'dev' && config.production) {
  throw new Error('AZURE_CLIENT_ID is required when NODE_ENV=production');
}
