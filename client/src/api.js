import { getToken, setToken } from './auth.js';
const B = import.meta.env.VITE_API_URL || '';
export const USER = 'demo-user'; // demo only: there is no login in this version, so settings are shared
export const SESSION = (() => {
  let s = sessionStorage.getItem('pl_sid');
  if (!s) {
    const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
    s = 'session_' + id.slice(0, 12);
    sessionStorage.setItem('pl_sid', s);
  }
  return s;
})();

/* Returns the parsed JSON, { error } for a rejected request (4xx), or null when the server is unreachable or failing (network error, 5xx). */
async function call(path, opt) {
  try {
    const tok = getToken();
    const r = await fetch(B + path, { ...opt, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) } });
    if (r.status === 401 && !path.startsWith('/api/auth')) { setToken(''); location.reload(); return null; }
    if (r.status >= 500) return null;
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || 'Request failed (' + r.status + ').' };
  } catch { return null; }
}
const post = (p, b) => call(p, { method: 'POST', body: JSON.stringify(b) });

/* Last line of defence before anything leaves the browser: only aggregate-shaped payloads may be sent. */
const TOP = ['op', 'group_by', 'value_field', 'groups'];
const GROUP = ['g', 'count', 'sum', 'nv', 'min', 'max'];
const PII = /@|^\+?[\d\s()-]{10,}$/;
function assertAggregate(p) {
  const bad = m => { throw new Error('Blocked before sending: ' + m); };
  if (!p || typeof p !== 'object' || Array.isArray(p)) bad('the payload is not an object.');
  if (Object.keys(p).some(k => !TOP.includes(k))) bad('it contains fields outside the aggregate schema.');
  if (!Array.isArray(p.groups) || p.groups.length > 500) bad('invalid or too many groups.');
  for (const g of p.groups) {
    if (!g || typeof g !== 'object' || Object.keys(g).some(k => !GROUP.includes(k))) bad('a group contains unexpected fields.');
    if (typeof g.g !== 'string' || PII.test(g.g)) bad('a group label looks like personal data.');
    for (const k of GROUP.slice(1)) if (g[k] != null && typeof g[k] !== 'number') bad('aggregate values must be numbers.');
  }
}
function analyze(p) {
  try { assertAggregate(p); } catch (e) { return Promise.resolve({ error: e.message }); }
  return post('/api/analyze', p);
}

export const api = {
  health: () => call('/api/health'),
  login: b => post('/api/auth/login', b),
  register: b => post('/api/auth/register', b),
  analyze,
  dataset: d => post('/api/datasets', d),
  logs: () => call('/api/audit?sessionId=' + SESSION),
  saveSettings: s => call('/api/settings/' + USER, { method: 'PUT', body: JSON.stringify(s) }),
};

/* Audit events are queued locally while the server is unreachable, then flushed. The queue holds operation and column names only. */
function readQueue() {
  try { const q = JSON.parse(localStorage.getItem('pl_q') || '[]'); return Array.isArray(q) ? q.filter(d => d && typeof d === 'object') : []; }
  catch { return []; }
}
export async function sendAudit(doc) {
  const r = await post('/api/audit', doc);
  if (r === null) { // only retry when the server was unreachable, not when it rejected the event
    const q = readQueue(); q.push(doc);
    try { localStorage.setItem('pl_q', JSON.stringify(q.slice(-50))); } catch { /* storage full or blocked */ }
  }
}
export async function flushQueue() {
  const q = readQueue(); if (!q.length) return;
  try { localStorage.setItem('pl_q', '[]'); } catch { return; }
  for (const d of q) await sendAudit(d);
}