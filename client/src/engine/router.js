/* Privacy execution router and data minimizer. */
export const K = 3; // smallest group that may be sent to the server

export function blockReasons(s, cls) {
  const b = [];
  if (s.g && ['personal', 'identifier'].includes(cls[s.g])) b.push(`Grouping by ${s.g} (${cls[s.g]}) makes one group per person, which would expose individual records.`);
  if (s.v && cls[s.v] === 'personal') b.push(`Calculating on ${s.v} (personal data) could expose individuals.`);
  return b;
}
export function route(s, parts, ctx) {
  const n = parts.reduce((a, x) => a + x.count, 0);
  const why = [`Request reduces to ${parts.length} aggregate group${parts.length === 1 ? '' : 's'} from ${n} matching records.`];
  let where = 'local';
  if (ctx.wantRemote) {
    if (ctx.strict) why.push('Strict privacy mode keeps everything in the browser.');
    else if (ctx.offline) why.push('You are offline, so it ran locally instead.');
    else if (ctx.op === 'min' || ctx.op === 'max') why.push(`Minimum and maximum would reveal one person's exact value, so it ran locally instead.`);
    else if (n < K) why.push(`Only ${n} matching records: too few to send safely, so it ran locally instead.`);
    else where = 'remote';
  } else why.push('All needed data is already in the browser, so no server is needed.');
  return { where, why, n };
}
export function minimize(m, v, g, parts, why) {
  const P = parts.filter(x => x.count >= K), small = parts.filter(x => x.count < K);
  if (small.length) {
    const mg = small.reduce((a, x) => ({ g: 'Other (small groups)', count: a.count + x.count, sum: a.sum + x.sum, nv: a.nv + x.nv, min: Math.min(a.min, x.min), max: Math.max(a.max, x.max) }), { count: 0, sum: 0, nv: 0, min: Infinity, max: -Infinity });
    const word = `${small.length} group${small.length > 1 ? 's' : ''} under ${K} records`;
    if (mg.count >= K) { P.push(mg); why.push(`${word} merged into "Other (small groups)" before sending.`); }
    else why.push(`${word} dropped from the payload.`);
  }
  const pick = x => {
    const o = { g: x.g };
    if (m === 'count') o.count = x.count; else if (m === 'sum') o.sum = x.sum;
    else if (m === 'average') { o.sum = x.sum; o.nv = x.nv; }
    else if (m === 'min') o.min = x.min; else if (m === 'max') o.max = x.max;
    else if (v) o.sum = x.sum; else o.count = x.count;
    return o;
  };
  why.push('Raw rows, personal columns and unused columns were excluded. Only aggregates were sent.');
  return { op: m, group_by: g || null, value_field: v || null, groups: P.map(pick) };
}