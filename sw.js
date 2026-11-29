// CCN VTube · service worker: the app's own files, and the face model, kept for offline use
// © Computational Classnotes · CC BY-NC-SA 4.0
const CACHE = 'ccn-vtube-2026-11-29T1615';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'src/style.css', 'src/app.js', 'src/tracker.js', 'src/audio.js',
  'src/render3d.js', 'src/render2d.js', 'src/store.js', 'src/pitch-worklet.js', 'src/body.js',
  'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/addons/loaders/GLTFLoader.js',
  'vendor/three/addons/utils/BufferGeometryUtils.js', 'vendor/three/addons/utils/SkeletonUtils.js',
  'vendor/three-vrm/three-vrm.module.min.js', 'vendor/mediapipe/vision_bundle.mjs',
  'vendor/mediapipe/wasm/vision_wasm_internal.js', 'vendor/mediapipe/wasm/vision_wasm_internal.wasm',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];
const MODEL_HOST = 'storage.googleapis.com';

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ccn-vtube-') && k !== CACHE && k !== 'ccn-vtube-model').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === MODEL_HOST && url.pathname.endsWith('.task')) { // the face model: cache first, kept across releases
    e.respondWith(caches.open('ccn-vtube-model').then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // the app's own files: network first, asking the server past the browser's own cache (GitHub Pages lets it keep
  // files for 10 minutes), so a new release arrives at once; the cache when offline
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
