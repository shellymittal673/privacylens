import { LABEL, TREAT } from '../engine/scanner.js';
import Preview from '../components/Preview.jsx';
import { card, ghost, field, tone } from '../ui.js';
export default function Workspace({ c }) {
  const { ds, cls, setCls, loadFile, clearDS, msg } = c;
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="font-semibold">Upload a dataset</h2>
        <p className="mb-3 text-sm text-slate-600">CSV only, up to 5 MB. The file is parsed in your browser and never uploaded.</p>
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".csv,text/csv" aria-label="Upload CSV file" onChange={e => e.target.files[0] && loadFile(e.target.files[0])} />
          {ds && <button className={ghost} onClick={clearDS}>Remove dataset</button>}
        </div>
        <p className={'mt-2 min-h-5 text-sm ' + (msg.err ? 'text-rose-700' : 'text-slate-600')} aria-live="polite">{msg.t}</p>
        {ds && <p className="text-sm text-slate-600">{ds.name}: {ds.rows.length.toLocaleString()} rows, {ds.cols.length} columns, {(ds.size / 1024).toFixed(1)} KB</p>}
      </section>
      {ds && <>
        <section className={card}>
          <h2 className="font-semibold">Privacy scan</h2>
          <p className="mb-3 text-sm text-slate-600">{ds.cols.filter(x => cls[x] !== 'safe').length} of {ds.cols.length} columns look sensitive. Correct any classification and the router will follow it.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr><th className="px-2 py-1">Column</th><th className="px-2 py-1">Classification</th><th className="px-2 py-1">Treatment</th></tr></thead>
              <tbody>{ds.cols.map(col => (
                <tr key={col} className="border-t border-slate-100">
                  <td className="px-2 py-1">{col}</td>
                  <td className="px-2 py-1"><select className={field} aria-label={'Classification for ' + col} value={cls[col]} onChange={e => setCls({ ...cls, [col]: e.target.value })}>{Object.keys(LABEL).map(k => <option key={k} value={k}>{LABEL[k]}</option>)}</select></td>
                  <td className={'px-2 py-1 ' + tone[cls[col]]}>{TREAT[cls[col]]}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </section>
        <section className={card}><h2 className="mb-2 font-semibold">Preview</h2><Preview ds={ds} cls={cls} /></section>
      </>}
    </div>
  );
}