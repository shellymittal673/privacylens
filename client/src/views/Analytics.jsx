import { useEffect, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { agg, fin } from '../engine/analytics.js';
import { blockReasons, route, minimize } from '../engine/router.js';
import { api, sendAudit, SESSION } from '../api.js';
import { btn, ghost, field, card } from '../ui.js';

const fmt = (x, m) => x == null || !isFinite(x) ? 'n/a' : x.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + (m === 'percentage' ? '%' : '');
const chip = { local: 'border-emerald-600 text-emerald-700', remote: 'border-indigo-600 text-indigo-700', blocked: 'border-rose-600 text-rose-700' };

function useAgg() {
  const w = useRef(null);
  useEffect(() => {
    try { w.current = new Worker(new URL('../workers/agg.worker.js', import.meta.url), { type: 'module' }); } catch { w.current = null; }
    return () => w.current && w.current.terminate();
  }, []);
  return (rows, s) => new Promise(res => {
    const worker = w.current;
    if (!worker) return res({ r: agg(rows, s), where: 'in-page' });
    const id = Math.random(), t = setTimeout(() => res({ r: agg(rows, s), where: 'in-page' }), 4000);
    const h = e => { if (e.data.id === id) { clearTimeout(t); worker.removeEventListener('message', h); res({ r: e.data.r, where: 'web worker' }); } };
    worker.addEventListener('message', h); worker.postMessage({ id, rows, s });
  });
}

export default function Analytics({ c }) {
  const { ds, cls, num, settings, online, addRun } = c;
  const localAgg = useAgg();
  const [f, setF] = useState(() => ({ m: 'average', v: ds.cols.find(x => num[x] && cls[x] === 'financial' && /spend|total|amount|salary/i.test(x)) || '', g: ds.cols.find(x => /city/i.test(x)) || '', fc: ds.cols[0], fo: '=', fv: '', pref: 'auto' }));
  const [out, setOut] = useState(null), [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });

  function done(a) {
    const excluded = a.where === 'remote' ? ds.cols.filter(x => x !== a.g && x !== a.v) : ds.cols;
    const full = { ...a, excluded }; setOut(full); addRun(full);
    sendAudit({ sessionId: SESSION, action: a.where === 'remote' ? 'REMOTE_ANALYSIS' : a.where === 'blocked' ? 'BLOCKED' : 'LOCAL_ANALYSIS', executionMode: a.where.toUpperCase(), operation: a.m.toUpperCase(), fieldsUsed: [a.g, a.v, f.fv.trim() && f.fc].filter(Boolean), fieldsExcluded: excluded, dataSent: !!a.sent });
  }
  async function run() {
    setErr('');
    const { m, v, g } = f;
    if (['sum', 'average', 'min', 'max'].includes(m) && !v) return setErr('Pick a value column for this calculation.');
    const s = { g, v, f: f.fv.trim() ? { c: f.fc, o: f.fo, v: f.fv.trim() } : null };
    const base = { m, g, v, t: new Date().toLocaleTimeString(), rows: ds.rows.length };
    const bl = blockReasons(s, cls);
    if (bl.length) return done({ ...base, where: 'blocked', why: bl, res: null, sent: null });
    const lr = await localAgg(ds.rows, s), parts = lr.r;
    const r = route(s, parts, { wantRemote: f.pref === 'remote' || !settings.localProcessing, strict: settings.privacyMode === 'STRICT', offline: !online, op: m });
    let { where, why } = r, sent = null, res = null;
    if (where === 'remote') {
      sent = minimize(m, v, g, parts, why);
      const o = await api.analyze(sent);
      if (!o) { why.push('The server could not be reached, so it ran locally instead. Nothing was sent.'); where = 'local'; sent = null; }
      else if (o.error) { why.push(o.error); return done({ ...base, where: 'blocked', why, res: null, sent }); }
      else res = o.result;
    }
    if (!res) res = fin(parts, m, !!v);
    done({ ...base, where, why, res, sent, matched: r.n, engine: lr.where });
  }

  const rows = out && out.res ? out.res.slice().sort((a, b) => (b.val ?? -Infinity) - (a.val ?? -Infinity)) : null;
  function csv() {
    const q = x => '"' + String(/^[=+\-@]/.test(String(x)) ? "'" + x : x).replace(/"/g, '""') + '"';
    const t = 'group,records,value\n' + rows.map(r => [q(r.g), r.n ?? '', r.val ?? ''].join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = 'privacylens-result.csv'; a.click();
  }
  const Sel = ({ k, opts, none }) => <select className={field + ' w-full'} value={f[k]} onChange={set(k)}>{none && <option value="">{none}</option>}{opts.map(o => <option key={o}>{o}</option>)}</select>;
  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">Calculation
            <select className={field} value={f.m} onChange={set('m')}>{[['average', 'Average'], ['sum', 'Total'], ['count', 'Count'], ['min', 'Minimum'], ['max', 'Maximum'], ['percentage', 'Share of total (%)']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Value column<Sel k="v" opts={ds.cols.filter(x => num[x])} none="(none, count rows)" /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Group by<Sel k="g" opts={ds.cols} none="(none, one overall result)" /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Filter
            <span className="flex gap-1"><select className={field + ' min-w-0 flex-1'} aria-label="Filter column" value={f.fc} onChange={set('fc')}>{ds.cols.map(o => <option key={o}>{o}</option>)}</select>
              <select className={field} aria-label="Filter operator" value={f.fo} onChange={set('fo')}><option value="=">equals</option><option value="contains">contains</option><option value=">">greater than</option><option value="<">less than</option></select>
              <input className={field + ' w-24'} aria-label="Filter value" placeholder="value" value={f.fv} onChange={set('fv')} /></span></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Where to run
            <select className={field} value={f.pref} onChange={set('pref')}><option value="auto">Automatic (recommended)</option><option value="remote">Prefer the server</option></select></label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3"><button className={btn} onClick={run}>Run analysis</button>{rows && <button className={ghost} onClick={csv}>Download result as CSV</button>}<span className="text-sm text-rose-700">{err}</span></div>
      </section>
      {out && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={card}>
            <div className="mb-3 flex items-start gap-3"><span className={'rounded-md border-2 px-2 text-xs font-bold ' + chip[out.where]}>{out.where}</span>
              <ul className="list-disc pl-4 text-sm">{out.why.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            {rows ? <>
              <div className="h-60"><ResponsiveContainer><BarChart data={rows.map(r => ({ name: String(r.g), value: r.val }))}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Bar dataKey="value" fill="#4f46e5" /></BarChart></ResponsiveContainer></div>
              <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="px-2 py-1">{out.g || 'Overall'}</th><th className="px-2 py-1">Records</th><th className="px-2 py-1">{out.m}{out.v ? ' of ' + out.v : ''}</th></tr></thead>
                <tbody>{rows.map(r => <tr key={r.g} className="border-t border-slate-100"><td className="px-2 py-1">{r.g}</td><td className="px-2 py-1">{r.n ?? ''}</td><td className="px-2 py-1">{fmt(r.val, out.m)}</td></tr>)}</tbody></table></div>
            </> : <p className="text-sm text-slate-600">No result was produced. Change the grouping or value column and run again.</p>}
          </section>
          <section className={card + ' border-dashed border-indigo-500'}>
            <h2 className="mb-2 font-semibold">Data sent to the server</h2>
            <pre className="max-h-72 overflow-auto rounded-md bg-slate-100 p-3 text-xs">{out.sent ? JSON.stringify(out.sent, null, 2) : 'Nothing sent. This ran entirely in your browser.'}</pre>
            <p className="mt-3 text-sm text-slate-600">Fields excluded from transmission: {out.excluded.join(', ') || 'none'}</p>
          </section>
        </div>
      )}
    </div>
  );
}