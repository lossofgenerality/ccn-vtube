// CCN VTube · settings (localStorage) and the user's files (IndexedDB), kept on this device only
// © Computational Classnotes · CC BY-NC-SA 4.0

const KEY = 'ccn-vtube-settings';
export const DEFAULTS = { mode: '3d', src2d: 'builtin', bg: 'transparent', mirror: true, showCam: false, demo: false,
  micGain: 2.5, steady: 0.5, zoom: 1, height: 0, fast: 'auto', sparkles: false, vrmId: null, voiceFx: '0', pitch: 0, voiceOut: false, body: false };

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('ccn-vtube', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction('files', mode); const q = fn(t.objectStore('files'));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); });
}
export async function putFile(key, value) { try { await tx('readwrite', (s) => s.put(value, key)); } catch (e) { console.warn(e); } }
export async function getFile(key) { try { return await tx('readonly', (s) => s.get(key)); } catch { return undefined; } }
export async function delFile(key) { try { await tx('readwrite', (s) => s.delete(key)); } catch (e) { console.warn(e); } }
