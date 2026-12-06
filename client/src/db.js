/* Tiny IndexedDB key-value store so a loaded dataset survives reloads and works offline. */
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('privacylens', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
export async function put(k, v) {
  try { const d = await open(); await new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch { /* storage unavailable */ }
}
export async function get(k) {
  try { const d = await open(); return await new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } catch { return undefined; }
}
