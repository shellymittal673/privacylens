import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy
app.use(helmet());
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));
const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: '100kb' })); // a raw dataset cannot fit in this limit

/* ---- storage: MongoDB if available, otherwise memory ---- */
let useDb = false;
const mem = { audit_logs: [], user_settings: [], dataset_metadata: [], users: [] };
const S = {
  audit_logs: new mongoose.Schema({ userId: String, sessionId: String, action: String, executionMode: String, operation: String, fieldsUsed: [String], fieldsExcluded: [String], dataSent: Boolean, timestamp: { type: Date, default: Date.now } }),
  user_settings: new mongoose.Schema({ userId: { type: String, unique: true }, privacyMode: String, localProcessing: Boolean, offlineMode: Boolean, createdAt: { type: Date, default: Date.now } }),
  users: new mongoose.Schema({ username: { type: String, unique: true }, passwordHash: String, role: String, createdAt: { type: Date, default: Date.now } }),
  dataset_metadata: new mongoose.Schema({ datasetName: String, rowCount: Number, columnCount: Number, sensitiveColumnCount: Number, createdAt: { type: Date, default: Date.now } }),
};
const M = Object.fromEntries(Object.entries(S).map(([k, s]) => [k, mongoose.model(k, s, k)]));
const add = async (c, d) => useDb ? (await M[c].create(d)).toObject()
  : (mem[c].push({ _id: String(mem[c].length + 1), createdAt: new Date(), timestamp: new Date(), ...d }), mem[c].at(-1));
const list = async (c, q = {}) => useDb ? M[c].find(q).sort({ _id: -1 }).limit(100).lean()
  : mem[c].filter(x => Object.entries(q).every(([k, v]) => x[k] === v)).reverse().slice(0, 100);

if (process.env.MONGODB_URI) {
  try { await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 4000 }); useDb = true; console.log('MongoDB connected'); }
  catch (e) { console.warn('MongoDB unavailable, using in-memory store:', e.message); }
} else console.warn('No MONGODB_URI set: using in-memory store (data resets on restart).');

/* ---- validation: only aggregate-shaped data is accepted ---- */
const OPS = ['count', 'sum', 'average', 'min', 'max', 'percentage'];
const GK = ['g', 'count', 'sum', 'nv', 'min', 'max'];
const PII = /@|^\+?[\d\s()-]{10,}$/;
function validate(b) {
  if (!b || typeof b !== 'object') return 'Invalid payload.';
  if (Object.keys(b).some(k => !['op', 'group_by', 'value_field', 'groups'].includes(k))) return 'Payload contains fields outside the aggregate schema.';
  if (!OPS.includes(b.op) || !Array.isArray(b.groups) || b.groups.length > 500) return 'Invalid operation or too many groups.';
  if (b.op === 'min' || b.op === 'max') return 'Minimum and maximum reveal one individual\'s exact value, so they are not accepted.';
  for (const g of b.groups) {
    if (!g || typeof g !== 'object' || Object.keys(g).some(k => !GK.includes(k))) return 'A group contains fields outside the aggregate schema.';
    if (typeof g.g !== 'string' || PII.test(g.g)) return 'A group label looks like personal data, so the request was rejected.';
    for (const k of GK.slice(1)) if (g[k] != null && typeof g[k] !== 'number') return 'Aggregate values must be numbers.';
  }
  return null;
}
const fin = (p, m, hv) => {
  const part = x => hv ? x.sum : x.count;
  const tot = m === 'percentage' ? p.reduce((a, x) => a + part(x), 0) : 0;
  return p.map(x => ({ g: x.g, n: x.count, val: m === 'count' ? x.count : m === 'sum' ? x.sum : m === 'average' ? (x.nv ? x.sum / x.nv : null) : m === 'min' ? x.min : m === 'max' ? x.max : (tot ? 100 * part(x) / tot : 0) }));
};
const strs = a => Array.isArray(a) ? a.slice(0, 50).map(x => String(x).slice(0, 60)).filter(x => !x.includes('@')) : [];

/* ---- routes ---- */
const ah = fn => (q, r, next) => Promise.resolve(fn(q, r, next)).catch(next); // forward async errors to the error handler
app.get('/api/health', (_q, r) => r.json({ ok: true, db: useDb }));

/* ---- authentication and authorization ---- */
const sign = u => jwt.sign({ id: String(u._id), name: u.username, role: u.role }, JWT_SECRET, { expiresIn: '8h' });
const requireAuth = (q, r, next) => {
  const t = (q.headers.authorization || '').replace(/^Bearer /, '');
  try { q.user = jwt.verify(t, JWT_SECRET); next(); }
  catch { r.status(401).json({ error: 'Please log in.' }); }
};
app.post('/api/auth/register', authLimit, ah(async (q, r) => {
  const { username, password } = q.body || {};
  if (typeof username !== 'string' || !/^[\w.-]{3,30}$/.test(username) || typeof password !== 'string' || password.length < 8 || password.length > 100)
    return r.status(400).json({ error: 'Username: 3-30 letters, numbers, dot, dash or underscore. Password: at least 8 characters.' });
  if ((await list('users', { username }))[0]) return r.status(409).json({ error: 'That username is already taken.' });
  const u = await add('users', { username, passwordHash: await bcrypt.hash(password, 10), role: 'analyst' });
  r.json({ token: sign(u), user: { name: u.username, role: u.role } });
}));
app.post('/api/auth/login', authLimit, ah(async (q, r) => {
  const { username, password } = q.body || {};
  const u = typeof username === 'string' ? (await list('users', { username }))[0] : null;
  if (!u || typeof password !== 'string' || !(await bcrypt.compare(password, u.passwordHash))) return r.status(401).json({ error: 'Wrong username or password.' });
  r.json({ token: sign(u), user: { name: u.username, role: u.role } });
}));
app.use(['/api/analyze', '/api/audit', '/api/settings', '/api/datasets'], requireAuth);

app.post('/api/analyze', (q, r) => {
  const e = validate(q.body);
  if (e) return r.status(400).json({ error: 'The server rejected the request: ' + e });
  r.json({ result: fin(q.body.groups, q.body.op, !!q.body.value_field) });
});

app.post('/api/audit', ah(async (q, r) => {
  const b = q.body || {};
  if (!['LOCAL_ANALYSIS', 'REMOTE_ANALYSIS', 'BLOCKED'].includes(b.action)) return r.status(400).json({ error: 'Unknown action.' });
  const d = await add('audit_logs', { userId: q.user.id, sessionId: String(b.sessionId || '').slice(0, 60), action: b.action, executionMode: String(b.executionMode || '').slice(0, 10), operation: String(b.operation || '').slice(0, 20), fieldsUsed: strs(b.fieldsUsed), fieldsExcluded: strs(b.fieldsExcluded), dataSent: !!b.dataSent });
  r.json({ ok: true, id: d._id });
}));
app.get('/api/audit', ah(async (q, r) => {
  if (!q.query.sessionId) return r.status(400).json({ error: 'sessionId is required.' });
  r.json({ logs: await list('audit_logs', { userId: q.user.id, sessionId: String(q.query.sessionId) }) });
}));

app.get('/api/settings/:userId', ah(async (q, r) => {
  const found = (await list('user_settings', { userId: q.user.id }))[0];
  r.json(found || { userId: q.user.id, privacyMode: 'BALANCED', localProcessing: true, offlineMode: false });
}));
app.put('/api/settings/:userId', ah(async (q, r) => {
  const b = q.body || {}, userId = q.user.id;
  if (!['STRICT', 'BALANCED'].includes(b.privacyMode)) return r.status(400).json({ error: 'privacyMode must be STRICT or BALANCED.' });
  const s = { privacyMode: b.privacyMode, localProcessing: !!b.localProcessing, offlineMode: !!b.offlineMode };
  if (useDb) return r.json(await M.user_settings.findOneAndUpdate({ userId }, { $set: s }, { new: true, upsert: true, lean: true }));
  const i = mem.user_settings.findIndex(x => x.userId === userId);
  if (i >= 0) Object.assign(mem.user_settings[i], s); else mem.user_settings.push({ _id: String(mem.user_settings.length + 1), userId, createdAt: new Date(), ...s });
  r.json(mem.user_settings.find(x => x.userId === userId));
}));

app.post('/api/datasets', ah(async (q, r) => {
  const b = q.body || {}, n = k => Number.isFinite(b[k]) ? b[k] : 0;
  const d = await add('dataset_metadata', { datasetName: String(b.datasetName || 'dataset').slice(0, 100), rowCount: n('rowCount'), columnCount: n('columnCount'), sensitiveColumnCount: n('sensitiveColumnCount') });
  r.json({ ok: true, id: d._id });
}));
app.get('/api/datasets', ah(async (_q, r) => r.json({ datasets: await list('dataset_metadata') })));

app.use((e, _q, r, _n) => { // last resort: never crash or leak details
  console.error(e);
  r.status(e.status || 500).json({ error: e.status && e.status < 500 ? 'Bad request.' : 'Server error.' });
});

app.listen(process.env.PORT || 4000, () => console.log('PrivacyLens API on port ' + (process.env.PORT || 4000)));