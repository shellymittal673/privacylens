import { card, field } from '../ui.js';
export default function Settings({ c }) {
  const { settings, setSettings, server } = c, set = (k, v) => setSettings({ ...settings, [k]: v });
  return (
    <section className={card + ' max-w-xl space-y-4'}>
      <label className="flex flex-col gap-1 text-sm font-semibold">Privacy mode
        <select className={field} value={settings.privacyMode} onChange={e => set('privacyMode', e.target.value)}>
          <option value="BALANCED">Balanced: aggregates may go to the server on request</option>
          <option value="STRICT">Strict: everything stays in the browser</option></select></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={settings.localProcessing} onChange={e => set('localProcessing', e.target.checked)} /><span><b>Prefer local processing.</b> When off, the router uses the server whenever it is safe to.</span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={settings.offlineMode} onChange={e => set('offlineMode', e.target.checked)} /><span><b>Offline mode.</b> Pause all server requests. Local analysis keeps working.</span></label>
      <p className="text-sm text-slate-600">API status: {server ? 'connected, storage in ' + (server.db ? 'MongoDB' : 'memory') : 'not reachable'}. Settings are saved in this browser and synced to the server when it is available.</p>
    </section>
  );
}
