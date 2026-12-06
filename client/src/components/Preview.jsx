import { useState } from 'react';
import { tone } from '../ui.js';
export default function Preview({ ds, cls }) {
  const [show, setShow] = useState(false);
  const mask = c => ['personal', 'identifier'].includes(cls[c]);
  return (
    <div>
      <label className="mb-2 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Show personal values</label>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr>{ds.cols.map(c => <th key={c} className={'whitespace-nowrap px-2 py-1 font-semibold ' + tone[cls[c]]}>{c}</th>)}</tr></thead>
          <tbody>{ds.rows.slice(0, 6).map((r, i) => <tr key={i} className="border-t border-slate-100">{ds.cols.map(c => <td key={c} className="whitespace-nowrap px-2 py-1">{mask(c) && !show ? '••••••' : r[c]}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
