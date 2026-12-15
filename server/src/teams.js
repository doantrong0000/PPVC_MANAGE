import express from 'express';
import { config } from './config.js';
import { graphToken, TEAMS_SCOPES } from './auth.js';
import { ApiError } from './docs.js';

export const teamsRouter = express.Router();

/* Microsoft Graph search over the Teams chats and channels the signed-in person is in */
teamsRouter.post('/teams/search', express.json(), async (req, res, next) => {
  try {
    if (!config.teamsSearch) throw new ApiError(404, 'capability_disabled', 'Teams search is off');
    const { query, limit = 10, offset = 0 } = req.body || {};
    const q = String(query || '').trim().slice(0, 200);
    if (!q) throw new ApiError(400, 'invalid_argument', 'empty query');
    const token = await graphToken(req, TEAMS_SCOPES);
    if (!token) throw new ApiError(401, 'needs_reauth', 'sign in again');
    const r = await fetch('https://graph.microsoft.com/v1.0/search/query', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ entityTypes: ['chatMessage'], query: { queryString: q }, from: Math.max(0, offset | 0), size: Math.min(25, Math.max(1, limit | 0)) }] }),
    });
    if (r.status === 429) throw new ApiError(429, 'rate_limited', 'Teams is busy');
    if (!r.ok) throw new ApiError(502, 'tool_error', (await r.text()).slice(0, 240));
    const body = await r.json();
    const box = (((body.value || [])[0] || {}).hitsContainers || [])[0] || {};
    const items = (box.hits || []).map(h => {
      const m = h.resource || {};
      const from = m.from && (m.from.emailAddress || m.from.user) || {};
      return { summary: h.summary || m.bodyPreview || '', from: { displayName: from.name || from.displayName || '' }, createdDateTime: m.createdDateTime || null, webUrl: m.webLink || m.webUrl || null };
    });
    res.json({ items, next: box.moreResultsAvailable ? (offset | 0) + items.length : null });
  } catch (e) { next(e); }
});
