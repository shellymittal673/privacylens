import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { card } from '../ui.js';
export default function Audit({ c }) {
  const { history, server, online } = c;
  const [logs, setLogs] = useState(null);
  useEffect(() => { api.logs().then(r => setLogs(r && r.logs ? r.logs : null)); }, [history.length, server, online]);
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="mb-1 font-semibold">Server audit log</h2>
        <p className="mb-3 text-sm text-slate-600">Stored in {server && server.db ? 'MongoDB' : 'server memory'}. Contains operation names and column names only, never values or rows.</p>
        {logs === null ? <p className="text-sm text-slate-600">The server is not reachable. Events are queued in this browser and will be sent when it returns.</p>
          : logs.length === 0 ? <p className="text-sm text-slate-600">No events yet. Run an analysis first.</p>
          : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Time', 'Action', 'Mode', 'Operation', 'Fields used', 'Fields excluded', 'Data sent'].map(h => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
            <tbody>{logs.map(l => <tr key={l._id} className="border-t border-slate-100"><td className="whitespace-nowrap px-2 py-1">{new Date(l.timestamp).toLocaleTimeString()}</td><td className="px-2 py-1">{l.action}</td><td className="px-2 py-1">{l.executionMode}</td><td className="px-2 py-1">{l.operation}</td><td className="px-2 py-1">{(l.fieldsUsed || []).join(', ')}</td><td className="px-2 py-1">{(l.fieldsExcluded || []).join(', ')}</td><td className="px-2 py-1">{l.dataSent ? 'aggregates' : 'no'}</td></tr>)}</tbody></table></div>}
      </section>
      <section className={card}>
        <h2 className="mb-2 font-semibold">This session</h2>
        {history.length === 0 ? <p className="text-sm text-slate-600">Nothing yet.</p> : <ul className="space-y-2 text-sm">{history.map((h, i) => <li key={i} className="border-t border-slate-100 pt-2"><b>{h.t}</b> {h.m}{h.v ? ' of ' + h.v : ''}{h.g ? ' by ' + h.g : ''}: <b>{h.where}</b>. {h.why[0]}</li>)}</ul>}
      </section>
    </div>
  );
}
