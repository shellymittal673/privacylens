export const LABEL = { personal: 'Personal', identifier: 'Identifier', financial: 'Financial', sensitive: 'Potentially sensitive', safe: 'Non-sensitive' };
export const TREAT = { personal: 'Never leaves the browser', identifier: 'Never leaves the browser', financial: 'Aggregates only', sensitive: 'Aggregates only', safe: 'Can group or filter' };

export function classify(col, vals) {
  const s = vals.slice(0, 60).filter(v => v !== ''), n = col.toLowerCase();
  const frac = re => s.length && s.filter(v => re.test(v)).length / s.length > 0.6;
  if (frac(/^[\w.+-]+@[\w-]+\.[\w.]+$/) || /e-?mail/.test(n)) return 'personal';
  if ((frac(/^\+?[\d\s()-]{10,}$/) && !frac(/^\d{1,9}(\.\d+)?$/)) || /phone|mobile|tel/.test(n)) return 'personal';
  if (/name|address|street|zip|postal|pincode/.test(n)) return 'personal';
  if (/customer.?id|uuid|row.?number|(^|[_\s])id$/.test(n)) return 'identifier';
  if (/salary|income|amount|spend|price|revenue|purchase|total|balance|payment|credit.?score/.test(n)) return 'financial';
  if (/\bage\b|^age|birth|dob|gender|\bsex\b/.test(n)) return 'sensitive';
  return 'safe';
}
export function scan(cols, rows) {
  const cls = {}, num = {};
  cols.forEach(c => {
    const v = rows.map(r => r[c]);
    cls[c] = classify(c, v);
    const s = v.slice(0, 60).filter(x => x !== '');
    num[c] = s.length > 0 && s.filter(x => isFinite(x) && !isNaN(parseFloat(x))).length / s.length >= 0.8;
  });
  return { cls, num };
}
export function riskScore(cls) {
  const w = { personal: 1, identifier: 1, financial: 0.6, sensitive: 0.5, safe: 0 }, k = Object.keys(cls);
  return k.length ? Math.round(100 * k.reduce((a, c) => a + w[cls[c]], 0) / k.length) : 0;
}