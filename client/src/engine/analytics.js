/* Pure functions: used by the Web Worker and the in-page fallback. */
export function agg(rows, s) {
  const m = (a, o, b) => {
    const x = parseFloat(a), y = parseFloat(b);
    if (o === 'contains') return String(a).toLowerCase().includes(String(b).toLowerCase());
    if (o === '=') return String(a).toLowerCase() === String(b).toLowerCase();
    if (isNaN(x) || isNaN(y)) return false;
    return o === '>' ? x > y : x < y;
  };
  const out = {};
  for (const r of rows) {
    if (s.f && !m(r[s.f.c], s.f.o, s.f.v)) continue;
    const k = s.g ? (r[s.g] || '(blank)') : 'All records';
    const o = out[k] || (out[k] = { g: k, count: 0, sum: 0, nv: 0, min: Infinity, max: -Infinity });
    o.count++;
    if (s.v) { const x = parseFloat(r[s.v]); if (!isNaN(x)) { o.sum += x; o.nv++; if (x < o.min) o.min = x; if (x > o.max) o.max = x; } }
  }
  return Object.values(out);
}
export function fin(p, m, hv) {
  const part = x => hv ? x.sum : x.count;
  const tot = m === 'percentage' ? p.reduce((a, x) => a + part(x), 0) : 0;
  return p.map(x => ({ g: x.g, n: x.count, val: m === 'count' ? x.count : m === 'sum' ? x.sum : m === 'average' ? (x.nv ? x.sum / x.nv : null) : m === 'min' ? x.min : m === 'max' ? x.max : (tot ? 100 * part(x) / tot : 0) }));
}
