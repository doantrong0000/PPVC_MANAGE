import { STAGES, SIDX, DAY } from './constants.js';

export const pad2 = n => String(n).padStart(2, '0');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
export const stageOf = id => STAGES[SIDX[id]] || STAGES[0];
export const catOf = id => 'cat-' + stageOf(id).cat;
export const normStage = s => SIDX[s] != null ? s : 'firstcut';
export const nextOf = id => STAGES[SIDX[normStage(id)] + 1] || null;
export const prevOf = id => STAGES[SIDX[normStage(id)] - 1] || null;
export const revFor = (to, cur) => { const r = stageOf(to).rev; return r == null ? (cur || '0') : r; };
export const normCast = v => { v = String(v || '').trim(); return /^\d+$/.test(v) ? v.padStart(4, '0') : v.toUpperCase(); };
/* duplicate check: numeric cast numbers compare by value, so 0001 and 00001 are the same module */
export const castKey = v => { v = normCast(v); return /^\d+$/.test(v) ? v.replace(/^0+(?=\d)/, '') : v; };
export function fmtDT(ms) { if (!Number.isFinite(ms)) return ''; const d = new Date(ms); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
export function fmtFull(ms) { if (!Number.isFinite(ms)) return ''; const d = new Date(ms); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
export const daysIn = m => m.stageSince ? Math.max(0, Math.floor((Date.now() - m.stageSince) / DAY)) : 0;
export const ageText = d => d ? d + (d === 1 ? ' day' : ' days') : 'today';
export function fmtSize(b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
export function initials(s) {
  const parts = String(s || '').trim().split(/[\s\-_.·/]+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
export function hashIdx(s) { let x = 0; for (const ch of String(s)) x = (x * 31 + ch.codePointAt(0)) >>> 0; return x % 6 + 1; }
/* case- and accent-insensitive: NFD drops the marks; đ has no decomposition so it is mapped by hand */
export const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
export const countOn = o => Object.values(o || {}).filter(Boolean).length;
export const fileList = m => Object.entries(m.files || {}).filter(e => e[1]).map(e => Object.assign({ id: e[0] }, e[1])).sort((a, b) => (a.t || 0) - (b.t || 0));
export const stepOf = (m, sid) => (m.stages && m.stages[sid]) || null;
export const cardCmp = (a, b) => (+!!b.hold - +!!a.hold) || natural(a.castNo || '', b.castNo || '');
export const evTime = e => Number.isFinite(e.at) ? e.at : e.t;
export function toLocalInput(ms) { const d = new Date(ms); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
export const lastWho = m => { const s = stepOf(m, m.stage); return (s && s.who) || ''; };

export const LS = {
  get(k) { try { return localStorage.getItem('ppvc.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('ppvc.' + k, v); } catch { /* storage blocked */ } },
};

/* every field quoted; a value starting with = + - @ (or tab/CR) gets a leading ' so a spreadsheet shows it as text, never runs it as a formula */
function csvCell(v) { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
export function boardCsv(mods) {
  const head = ['Cast no.', 'Name', 'Status', 'Rev', 'HOLDING', 'Where it is stuck', 'Open issues', 'Times returned', 'Firstcut by'];
  STAGES.forEach(s => head.push(s.name + ' – by', s.name + ' – date')); head.push('Last updated');
  const rows = mods.slice().sort((a, b) => (SIDX[a.stage] - SIDX[b.stage]) || cardCmp(a, b)).map(m => {
    const r = [m.castNo || '', m.name || '', stageOf(m.stage).name, m.rev || '0', m.hold ? 'Yes' : 'No', m.issue || '', countOn(m.open), countOn(m.backs), m.creator || ''];
    STAGES.forEach(s => { const st = stepOf(m, s.id); r.push(st ? st.who || '' : '', st && st.t ? fmtFull(st.t) : ''); });
    r.push(fmtFull(m.updatedAt)); return r;
  });
  /* BOM so Excel reads UTF-8 (Vietnamese) correctly; CRLF rows */
  return '﻿' + [head].concat(rows).map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
