
import { useEffect, useState } from 'react';
import Papa from 'papaparse';
import { scan, riskScore } from './engine/scanner.js';
import * as idb from './db.js';
import { api, flushQueue } from './api.js';
import Preview from './components/Preview.jsx';
import Workspace from './views/Workspace.jsx';
import Analytics from './views/Analytics.jsx';
import Audit from './views/Audit.jsx';
import Settings from './views/Settings.jsx';
import { card, btn, field } from './ui.js';
import { setToken } from './auth.js';

const NAV = [
  { name: 'Dashboard', icon: '⌂' },
  { name: 'Dataset Workspace', icon: '▦' },
  { name: 'Analytics', icon: '▥' },
  { name: 'Privacy Audit', icon: '◉' },
  { name: 'Settings', icon: '⚙' }
];

const DEFAULTS = {
  privacyMode: 'BALANCED',
  localProcessing: true,
  offlineMode: false
};

function StatCard({ icon, label, value, color = 'indigo' }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600'
  };

  return (
    <div className={card + ' flex items-center gap-3'}>
      <div className={'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ' + colors[color]}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-2xl font-bold tracking-tight">{value}</div>
        <div className="text-xs text-slate-500">{label}</div>
      </div>
    </div>
  );
}

function Dashboard({ c }) {
  const { ds, cls, history, setView, online } = c;

  const sensitiveColumns = ds
    ? ds.cols.filter(x => cls[x] !== 'safe')
    : [];

  const localRuns = history.filter(h => h.where === 'local').length;
  const remoteRuns = history.filter(h => h.where === 'remote').length;
  const blockedRuns = history.filter(h => h.where === 'blocked').length;

  const score = ds ? riskScore(cls) : null;

  const categories = [
    { key: 'personal', label: 'Personal information', color: 'rose' },
    { key: 'identifier', label: 'Identifiers', color: 'rose' },
    { key: 'financial', label: 'Financial information', color: 'amber' },
    { key: 'sensitive', label: 'Potentially sensitive', color: 'amber' }
  ];

  const alerts = categories.map(item => ({
    ...item,
    columns: ds
      ? ds.cols.filter(col => cls[col] === item.key)
      : []
  })).filter(item => item.columns.length > 0);

  return (
    <div className="space-y-6">

      {/* Welcome section */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Welcome to PrivacyLens
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Analyze personal data while keeping raw records in your browser.
            Monitor privacy risks, perform secure analytics and review activity.
          </p>
        </div>

        <span className={
          'rounded-full px-3 py-1.5 text-xs font-semibold ' +
          (online
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-amber-100 text-amber-700')
        }>
          {online ? '● Online' : '● Offline mode'}
        </span>
      </section>

      {/* Quick actions */}
      <section className="flex flex-wrap gap-2">
        <button
          className={btn}
          onClick={() => setView('Dataset Workspace')}
        >
          + Upload Dataset
        </button>

        <button
          className="rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          onClick={() => setView('Analytics')}
          disabled={!ds}
        >
          View Analytics
        </button>

        <button
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => setView('Privacy Audit')}
        >
          View Audit Logs
        </button>
      </section>

      {/* Summary cards */}
      <section>
        <h2 className="mb-3 text-base font-bold text-slate-800">
          Privacy Overview
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            icon="▦"
            label="Dataset Records"
            value={ds ? ds.rows.length.toLocaleString() : '0'}
            color="blue"
          />

          <StatCard
            icon="▤"
            label="Total Columns"
            value={ds ? ds.cols.length : '0'}
            color="indigo"
          />

          <StatCard
            icon="◈"
            label="Sensitive Columns"
            value={sensitiveColumns.length}
            color="rose"
          />

          <StatCard
            icon="⌘"
            label="Local Operations"
            value={localRuns}
            color="green"
          />

          <StatCard
            icon="⇧"
            label="Raw Rows Sent"
            value="0"
            color="blue"
          />

          <StatCard
            icon="⚠"
            label="Blocked Operations"
            value={blockedRuns}
            color="amber"
          />
        </div>
      </section>

      {/* Privacy risk and execution summary */}
      <section className="grid gap-4 lg:grid-cols-2">

        <div className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-800">
                Privacy Risk Overview
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Based on detected column classifications
              </p>
            </div>

            <span className="rounded-lg bg-indigo-50 px-3 py-2 text-2xl font-bold text-indigo-700">
              {score === null ? 'N/A' : score + '/100'}
            </span>
          </div>

          {ds ? (
            <>
              <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: score + '%' }}
                />
              </div>

              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span>0</span>
                <span>100</span>
              </div>

              <p className="mt-4 text-sm text-slate-600">
                {sensitiveColumns.length} of {ds.cols.length} columns
                are classified as non-safe by the scanner.
              </p>
            </>
          ) : (
            <p className="mt-5 text-sm text-slate-500">
              Upload a dataset to calculate its privacy risk score.
            </p>
          )}
        </div>

        <div className={card}>
          <h2 className="font-bold text-slate-800">
            Processing Summary
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            Analysis execution history for this session
          </p>

          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">
                Local operations
              </span>
              <span className="font-bold text-emerald-700">
                {localRuns}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">
                Remote operations
              </span>
              <span className="font-bold text-indigo-700">
                {remoteRuns}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">
                Blocked operations
              </span>
              <span className="font-bold text-rose-700">
                {blockedRuns}
              </span>
            </div>
          </div>

          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Raw dataset rows are not uploaded by the current application.
            Remote analytics, when selected and permitted, can transmit
            minimized aggregate information.
          </p>
        </div>
      </section>

      {/* Privacy alerts */}
      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-800">
              Privacy Alerts
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Columns identified by the current scanner
            </p>
          </div>

          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {sensitiveColumns.length} detected
          </span>
        </div>

        {!ds ? (
          <p className="text-sm text-slate-500">
            No dataset available. Upload a CSV to scan its columns.
          </p>
        ) : alerts.length === 0 ? (
          <p className="text-sm text-emerald-700">
            No non-safe columns were detected by the current scanner.
          </p>
        ) : (
          <div className="space-y-3">
            {alerts.map(item => (
              <div
                key={item.key}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-100 p-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {item.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.columns.join(', ')}
                  </p>
                </div>

                <span className={
                  'rounded-full px-2.5 py-1 text-xs font-semibold ' +
                  (item.color === 'rose'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-amber-50 text-amber-700')
                }>
                  {item.columns.length} column(s)
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent activity */}
      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-800">
              Recent Activity
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Recent analytics actions in this session
            </p>
          </div>

          <button
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
            onClick={() => setView('Privacy Audit')}
          >
            View all
          </button>
        </div>

        {history.length === 0 ? (
          <div className="rounded-lg bg-slate-50 p-5 text-center">
            <div className="text-2xl">◷</div>
            <p className="mt-2 text-sm font-semibold text-slate-700">
              No recent activity
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run an analysis to see your activity here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.slice(0, 5).map((h, i) => (
              <div
                key={i}
                className="flex items-start gap-3 border-b border-slate-100 pb-3 last:border-0"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  {h.where === 'blocked' ? '⚠' : '✓'}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800">
                    {h.t || 'Analysis'} {h.m || ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {h.g ? 'Grouped by ' + h.g : 'Overall analysis'}
                    {' · '}
                    {h.where || 'Unknown mode'}
                  </p>
                  {h.why?.[0] && (
                    <p className="mt-1 text-xs text-slate-500">
                      {h.why[0]}
                    </p>
                  )}
                </div>

                <span className="text-xs text-slate-400">
                  {h.t || ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dataset preview */}
      {ds ? (
        <section className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-slate-800">
                Dataset Preview
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {ds.name} · {ds.rows.length.toLocaleString()} records · {ds.cols.length} columns
              </p>
            </div>

            <button
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
              onClick={() => setView('Dataset Workspace')}
            >
              Open Workspace
            </button>
          </div>

          <Preview ds={ds} cls={cls} />
        </section>
      ) : (
        <section className={card}>
          <h2 className="font-bold text-slate-800">
            Get Started
          </h2>
          <p className="mb-4 mt-2 text-sm text-slate-500">
            Upload a CSV dataset or load sample data to begin privacy analysis.
          </p>
          <button
            className={btn}
            onClick={() => setView('Dataset Workspace')}
          >
            Upload a CSV Dataset
          </button>
        </section>
      )}
    </div>
  );
}

export default function App() {
  const [view, setView] = useState('Dashboard');
  const [ds, setDs] = useState(null);
  const [cls, setCls] = useState({});
  const [num, setNum] = useState({});
  const [msg, setMsg] = useState({ t: '', err: false });
  const [history, setHistory] = useState([]);

  const [settings, setSettings] = useState(() => {
    try {
      return {
        ...DEFAULTS,
        ...JSON.parse(localStorage.getItem('pl_settings') || '{}')
      };
    } catch {
      return DEFAULTS;
    }
  });

  const [net, setNet] = useState(navigator.onLine);
  const [server, setServer] = useState(null);
  const online = net && !settings.offlineMode;

  useEffect(() => {
    idb.get('dataset').then(d => {
      if (d) {
        setDs({
          name: d.name,
          size: d.size,
          cols: d.cols,
          rows: d.rows
        });
        setCls(d.cls);
        setNum(d.num);
      }
    });

    const on = () => setNet(true);
    const off = () => setNet(false);

    window.addEventListener('online', on);
    window.addEventListener('offline', off);

    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (online) {
      flushQueue();
      api.health().then(setServer);
    }
  }, [online]);

  useEffect(() => {
    try {
      localStorage.setItem('pl_settings', JSON.stringify(settings));
    } catch {
      // Ignore local storage errors
    }

    if (online) api.saveSettings(settings);
  }, [settings, online]);

  useEffect(() => {
    if (ds) idb.put('dataset', { ...ds, cls, num });
  }, [ds, cls, num]);

  const fail = t => setMsg({ t, err: true });

  function build(name, size, r) {
    const cols = r.meta.fields || [];

    if (
      !r.data.length ||
      !cols.length ||
      cols.some(x => !x) ||
      new Set(cols).size !== cols.length
    ) {
      return fail('The file needs a header row with unique column names and at least one data row.');
    }

    if (
      r.errors.filter(e => e.type === 'FieldMismatch').length / r.data.length > 0.2
    ) {
      return fail('Many rows do not match the header. Is this a comma-separated file?');
    }

    const rows = r.data.map(o => {
      const x = {};
      cols.forEach(c => {
        x[c] = String(o[c] ?? '').trim();
      });
      return x;
    });

    const s = scan(cols, rows);

    setDs({ name, size, cols, rows });
    setCls(s.cls);
    setNum(s.num);
    setHistory([]);

    setMsg({
      t: 'Loaded ' + name + '. Scanned in your browser.',
      err: false
    });

    if (online) {
      api.dataset({
        datasetName: name.slice(0, 100),
        rowCount: rows.length,
        columnCount: cols.length,
        sensitiveColumnCount: Object.values(s.cls).filter(x => x !== 'safe').length
      });
    }
  }

  function loadFile(file) {
    if (!/\.csv$/i.test(file.name)) {
      return fail('Only .csv files are supported. Export your sheet as CSV and try again.');
    }

    if (file.size > 5 * 1024 * 1024) {
      return fail('That file is larger than 5 MB. Use a smaller extract.');
    }

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: h => h.trim(),
      complete: r => build(file.name, file.size, r),
      error: () => fail('The file could not be read.')
    });
  }


  const clearDS = () => {
    setDs(null);
    setCls({});
    setNum({});
    setHistory([]);
    idb.put('dataset', null);
    setMsg({ t: '', err: false });
  };

  const c = {
    ds,
    cls,
    setCls,
    num,
    settings,
    setSettings,
    online,
    server,
    history,
    addRun: h => setHistory(x => [h, ...x]),
    loadFile,
    clearDS,
    msg,
    setView
  };

  const needData = (
    <section className={card}>
      <p className="mb-3 text-sm text-slate-600">
        Load a dataset first.
      </p>
      <button
        className={btn}
        onClick={() => setView('Dataset Workspace')}
      >
        Go to Dataset Workspace
      </button>
    </section>
  );

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">

      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 bg-slate-900 p-4 text-slate-200 md:block">
        <div className="mb-2 flex items-center gap-2 px-2 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-xl text-white">
            ◈
          </span>
          <span className="text-xl font-bold tracking-tight">
            PrivacyLens
          </span>
        </div>

        <p className="mb-6 px-2 text-xs uppercase tracking-widest text-slate-500">
          Privacy Platform
        </p>

        <nav className="space-y-2">
          {NAV.map(item => (
            <button
              key={item.name}
              onClick={() => setView(item.name)}
              className={
                'flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition ' +
                (view === item.name
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white')
              }
            >
              <span className="w-6 text-center text-lg">
                {item.icon}
              </span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="mt-10 rounded-xl border border-slate-700 bg-slate-800/60 p-3">
          <div className="text-xs font-semibold text-slate-300">
            SYSTEM STATUS
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className={online ? 'text-emerald-400' : 'text-amber-400'}>
              ●
            </span>
            {online ? 'Connected' : 'Offline'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Privacy mode: {settings.privacyMode}
          </div>
          <button
            className="mt-3 text-xs text-slate-300 underline"
            onClick={() => idb.put('dataset', null).finally(() => { setToken(''); location.reload(); })}
          >
            Log out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-w-0 flex-1 p-4 md:p-8">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {view}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Privacy-first data analysis platform
            </p>
          </div>

          <select
            className={field + ' md:hidden'}
            value={view}
            onChange={e => setView(e.target.value)}
            aria-label="Navigate"
          >
            {NAV.map(n => (
              <option key={n.name} value={n.name}>
                {n.name}
              </option>
            ))}
          </select>
        </div>

        {!online && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
            Offline: loaded data, filtering and local calculations still work.
            Server requests are paused.
          </div>
        )}

        {msg.t && (
          <div className={
            'mb-4 rounded-lg border px-3 py-2 text-sm ' +
            (msg.err
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700')
          }>
            {msg.t}
          </div>
        )}

        {view === 'Dashboard' && <Dashboard c={c} />}

        {view === 'Dataset Workspace' && <Workspace c={c} />}

        {view === 'Analytics' && (
          ds ? <Analytics c={c} key={ds.name} /> : needData
        )}

        {view === 'Privacy Audit' && <Audit c={c} />}

        {view === 'Settings' && <Settings c={c} />}

      </main>
    </div>
  );
}
