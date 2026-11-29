// CCN VTube · the application: tracking → pose → 2D or 3D avatar → stage (backgrounds, sparkles) → OBS / recording
// © Computational Classnotes · CC BY-NC-SA 4.0
import { FaceTracker, neutralPose, mirrorPose, smoothPose, demoPose, demoBody } from './tracker.js';
import { packBody, unpackBody } from './body.js';
import { MicLipSync } from './audio.js';
import { Renderer3D } from './render3d.js';
import { Renderer2D, LAYERS } from './render2d.js';
import { loadSettings, saveSettings, putFile, getFile, delFile } from './store.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const OBS = params.get('view') === 'obs';
const s = loadSettings();
if (params.get('bg')) s.bg = params.get('bg');
if (params.get('avatar')) s.mode = params.get('avatar') === '2d' ? '2d' : '3d';
if (params.has('demo')) s.demo = params.get('demo') !== '0';
if (OBS) { document.documentElement.classList.add('obs'); document.body.classList.add('obs'); }

const stage = $('stage'), sctx = stage.getContext('2d');
const tracker = new FaceTracker($('camPreview'));
const mic = new MicLipSync(); mic.gain = s.micGain;
function voiceEffect() { // the chosen voice effect, from the settings
  if (s.voiceFx === 'robot') return { semitones: 0, robot: true };
  if (s.voiceFx === 'custom') return { semitones: s.pitch, robot: false };
  return { semitones: parseInt(s.voiceFx, 10) || 0, robot: false };
}
mic.setEffect(voiceEffect()); mic.setPlayback(s.voiceOut);
tracker.filter.setSteadiness(s.steady);
const r3 = new Renderer3D(), r2 = new Renderer2D();
r2.source = s.src2d;
const chan = 'BroadcastChannel' in window ? new BroadcastChannel('ccn-vtube') : null;

let pose = neutralPose(), expr = { neutral: 1 }, exprTarget = 'neutral';
let lastBody = null, remote = { pose: null, body: null, at: 0 }, fast = s.fast === 'on', autoFast = false, lowSince = 0;
let W = 0, H = 0, PR = 1, last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 60, t0 = performance.now();
let idleBlinkAt = 2, idleBlink = 0, recorder = null, chunks = [];

function toast(msg, ms = 3500) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, ms); }
function persist() { saveSettings(s); if (chan && !OBS) chan.postMessage({ type: 'settings', s }); }

/* ---------- sizing and fast mode ---------- */
function resize() {
  const r = $('stageWrap').getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
  PR = fast ? Math.min(1, 540 / H) : Math.min(window.devicePixelRatio || 1, 2);
  stage.width = Math.round(W * PR); stage.height = Math.round(H * PR);
  r3.setSize(W, H, PR); r2.setSize(W, H, PR);
  tracker.halfRate = fast;
  $('fastBadge').hidden = !fast;
}
new ResizeObserver(resize).observe($('stageWrap'));
function setFast(on, why) { if (on === fast) return; fast = on; resize(); if (why) toast(why); }
const coarse = matchMedia('(pointer: coarse)').matches;
if (s.fast === 'auto' && coarse) fast = true; // phones and tablets start in fast mode

/* ---------- backgrounds and sparkles ---------- */
const stars = Array.from({ length: 70 }, (_, i) => ({ x: (Math.sin(i * 91.7) * 0.5 + 0.5), y: (Math.sin(i * 37.3 + 1) * 0.5 + 0.5) * 0.8, r: 0.6 + (i % 3) * 0.5, p: i }));
function drawBackground(ctx, w, h, t) {
  const bg = s.bg;
  if (bg === 'transparent') return;
  if (bg === 'green' || bg === 'blue') { ctx.fillStyle = bg === 'green' ? '#00b140' : '#0047bb'; ctx.fillRect(0, 0, w, h); return; }
  let g;
  if (bg === 'dusk') { g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2b2d6e'); g.addColorStop(0.6, '#a65f8f'); g.addColorStop(1, '#f2a07b'); }
  else if (bg === 'studio') { g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.45, Math.max(w, h) * 0.75); g.addColorStop(0, '#4a4fa6'); g.addColorStop(1, '#141530'); }
  else { g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#07081c'); g.addColorStop(1, '#232560'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (bg === 'night') for (const st of stars) {
    ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + st.p)); ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.r * PR, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function starPath(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r, a = -Math.PI / 2 + i * Math.PI / 5; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
function drawSparkles(ctx, w, h, t) {
  const n = fast ? 8 : 16;
  for (let i = 0; i < n; i++) {
    const a = t * 0.6 + i * (Math.PI * 2 / n), rad = Math.min(w, h) * (0.33 + 0.05 * Math.sin(t * 2 + i));
    const x = w / 2 + Math.cos(a) * rad * 1.1, y = h * 0.42 + Math.sin(a) * rad * 0.7;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7); ctx.fillStyle = i % 3 ? '#ffcf4a' : '#ffffff';
    starPath(ctx, x, y, (6 + 4 * Math.sin(t * 2.5 + i)) * PR); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------- the frame loop ---------- */
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = (now - t0) / 1000;
  // frame rate, and automatic fast mode
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; $('fps').textContent = `${fps.toFixed(0)} fps`;
    if (s.fast === 'auto' && !fast) { if (fps < 22) { lowSince = lowSince || now; if (now - lowSince > 2500) { autoFast = true; setFast(true, 'Fast mode is on: the frame rate was low.'); } } else lowSince = 0; } }

  // where the pose comes from: this window's camera, the demo, the main window (OBS view), or idle
  let target = null, source = 'idle';
  if (s.demo) { target = demoPose(t); source = 'demo'; }
  else if (tracker.running) { const raw = tracker.update(now); if (raw) { target = s.mirror ? mirrorPose(raw) : raw; source = 'camera'; } else source = 'no face'; }
  if (!target && remote.pose && now - remote.at < 600) { target = remote.pose; source = OBS ? 'main window' : 'OBS view'; }
  let ease = 1;
  if (!target && source === 'no face') ease = 0.08; // the face lost: drift slowly towards rest, never snap (CCNV 1.0a8)
  if (!target) { // idle: gentle sway and natural blinks
    target = neutralPose(); target.yaw = Math.sin(t * 0.5) * 0.05; target.roll = Math.sin(t * 0.37) * 0.03;
    if (t > idleBlinkAt) { idleBlink = 1; idleBlinkAt = t + 2.5 + Math.random() * 3; }
    idleBlink = Math.max(0, idleBlink - dt * 7); target.blinkL = target.blinkR = idleBlink > 0.5 ? 1 : idleBlink * 2;
  }
  // microphone: opens the mouth when speaking, coloured by the sound
  const lvl = mic.update(dt); $('micMeter').style.width = `${(lvl * 100).toFixed(0)}%`;
  if (mic.on && lvl > 0.02) { target = { ...target };
    target.aa = Math.max(target.aa, lvl * (1 - Math.abs(mic.bright - 0.5)));
    target.ee = Math.max(target.ee, lvl * Math.max(0, mic.bright - 0.5) * 1.6);
    target.ou = Math.max(target.ou, lvl * Math.max(0, 0.5 - mic.bright) * 1.6); }
  pose = smoothPose(pose, target, dt * ease);
  if (chan && (source === 'camera' || source === 'demo')) chan.postMessage({ type: 'pose', pose, body: lastBody }); // whichever window tracks, leads
  $('trackState').textContent = source;

  // expressions fade in and out
  const k = 1 - Math.exp(-dt * 8);
  for (const e of ['neutral', 'happy', 'angry', 'sad', 'surprised', 'relaxed']) expr[e] = (expr[e] || 0) + ((e === exprTarget ? 1 : 0) - (expr[e] || 0)) * k;

  // arms and hands (CCNV 1.0a12): from the demo, this window's camera, or the other window
  let body = null;
  if (s.body) {
    if (s.demo) body = demoBody(t);
    else if (tracker.running && tracker.bodyOn && tracker.bodyTracker.ready) body = tracker.bodyTracker.solve(s.mirror);
    else if (remote.body && now - remote.at < 600) body = unpackBody(remote.body);
  }
  lastBody = body ? packBody(body) : null;

  const r = s.mode === '3d' ? r3 : r2;
  r.zoom = s.zoom; r.height = s.height;
  r.update(pose, expr, dt, body, !!s.body); r.render();
  sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, stage.width, stage.height);
  drawBackground(sctx, stage.width, stage.height, t);
  sctx.drawImage(r.canvas, 0, 0, stage.width, stage.height);
  if (s.sparkles) drawSparkles(sctx, stage.width, stage.height, t);
  window.__vtube = { fps, source, mode: s.mode, fast, pose, vrm: !!r3.vrm, layers: Object.keys(r2.layers) };
  requestAnimationFrame(loop);
}

/* ---------- avatar files: the character library (CCNV 1.0a10) ---------- */
// Several VRM models are kept on this device (IndexedDB): their list under 'vrmList' ({ id, name, size, added,
// url }), and each model's bytes under 'vrm:<id>'. The chosen one is s.vrmId (null: the built-in sample).
// A model may come from a file, from a file dropped on the stage, or from a web address (?vrm=<address>, or
// the address box), which an OBS Browser Source can use, since it cannot reach the user's files.
let library = [], vrmFromURL = null; // vrmFromURL: the address of the model now shown, when it came from one
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
async function saveList() { await putFile('vrmList', library); }
function sizeText(n) { return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`; }
async function showVRM(id) {
  if (!id) { r3.unloadVRM(); vrmFromURL = null; $('vrmName').textContent = 'Using the built-in CCN sample avatar.'; return true; }
  const item = library.find((x) => x.id === id), rec = item && await getFile('vrm:' + id);
  if (!rec) { toast('That character is no longer on this device.'); return false; }
  try { await r3.loadVRM(rec.buf); vrmFromURL = item.url || null; $('vrmName').textContent = `Using ${item.name}.`; return true; }
  catch (e) { console.error(e); toast(`That model could not be opened: ${e.message}`); return false; }
}
async function chooseVRM(id) {
  if (await showVRM(id)) { s.vrmId = id; s.mode = '3d'; persist(); if (chan) chan.postMessage({ type: 'useVRM', id }); reflect(); showLibrary(); }
}
/** Adds a model to the library and shows it. `buf` is its bytes; `url` its web address, if it came from one. */
async function addVRM(buf, name, url = null) {
  try { await r3.loadVRM(buf); } catch (e) { console.error(e); toast(`That model could not be opened: ${e.message}`); return; }
  const id = newId();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ask the browser to keep it
  try { await putFile('vrm:' + id, { buf }); } catch (e) { toast('There is no room left on this device to keep that model.'); return; }
  library.push({ id, name, size: buf.byteLength, added: Date.now(), url }); await saveList();
  s.vrmId = id; s.mode = '3d'; vrmFromURL = url; $('vrmName').textContent = `Using ${name}.`;
  persist(); if (chan) chan.postMessage({ type: 'useVRM', id }); reflect(); showLibrary();
  toast(`${name} is kept in My characters.`);
}
async function removeVRM(id) {
  library = library.filter((x) => x.id !== id); await saveList(); await delFile('vrm:' + id);
  if (s.vrmId === id) await chooseVRM(null); else showLibrary();
}
/** Fetches a model from a web address. The address must allow other sites to read it (CORS). */
async function fetchVRM(url) {
  let r;
  try { r = await fetch(url, { mode: 'cors' }); }
  catch (e) { throw new Error('that address does not let other sites read it (CORS), or it cannot be reached. A file on GitHub Pages, or on GitHub itself, works.'); }
  if (!r.ok) throw new Error(`the address answered ${r.status} ${r.statusText}`);
  return r.arrayBuffer();
}
function nameFromURL(url) { try { return decodeURIComponent(new URL(url).pathname.split('/').pop()) || 'model.vrm'; } catch { return 'model.vrm'; } }
async function addVRMFromURL(url) {
  url = url.trim(); if (!url) return;
  toast(`Fetching ${nameFromURL(url)}…`, 20000);
  try { await addVRM(await fetchVRM(url), nameFromURL(url), url); } catch (e) { toast(`The model could not be fetched: ${e.message}`, 9000); }
}
function showLibrary() {
  const ul = $('vrmList'); ul.textContent = '';
  const row = (id, label, extra) => {
    const li = document.createElement('li'); if ((s.vrmId || null) === id) li.classList.add('on');
    const b = document.createElement('button'); b.className = 'use'; b.textContent = label; b.onclick = () => chooseVRM(id); li.append(b);
    if (extra) { const sm = document.createElement('span'); sm.className = 'small'; sm.textContent = extra; li.append(sm); }
    if (id) { const x = document.createElement('button'); x.className = 'ghost del'; x.title = 'Remove from this device'; x.textContent = '✕';
      x.onclick = () => { if (confirmRemove(label)) removeVRM(id); }; li.append(x); }
    ul.append(li);
  };
  row(null, 'Built-in CCN sample');
  for (const v of library) row(v.id, v.name, sizeText(v.size) + (v.url ? ' · from an address' : ''));
}
function confirmRemove(name) { return window.confirm(`Remove ${name} from this device? (The original file or address is not touched.)`); }
async function restoreFiles() {
  library = (await getFile('vrmList')) || [];
  const old = await getFile('vrm'); // a single model kept by CCNV 1.0a1–1.0a9: moved into the library
  if (old && old.buf) { const id = newId(); await putFile('vrm:' + id, { buf: old.buf }); library.push({ id, name: old.name || 'model.vrm', size: old.buf.byteLength, added: Date.now(), url: null });
    await saveList(); await delFile('vrm'); if (s.vrmId === undefined || s.vrmId === null) s.vrmId = id; persist(); }
  showLibrary(); // the list at once; the model itself takes a moment to open
  const fromAddress = params.get('vrm');
  if (fromAddress) { // ?vrm=<address>: shown for this visit, not kept (an OBS Browser Source fetches it each time)
    try { await r3.loadVRM(await fetchVRM(fromAddress)); vrmFromURL = fromAddress; $('vrmName').textContent = `Using ${nameFromURL(fromAddress)} (from its address).`; s.mode = '3d'; }
    catch (e) { console.error(e); toast(`The model at the address could not be loaded: ${e.message}`, 9000); }
  } else if (s.vrmId) { if (!await showVRM(s.vrmId)) s.vrmId = null; }
  for (const L of LAYERS) { const f = await getFile('layer:' + L); if (f) r2.setLayer(L, await createImageBitmap(f)); }
  showLayers(); showLibrary(); reflect();
}
function showLayers() { const ks = Object.keys(r2.layers); $('layerList').textContent = ks.length ? `Loaded: ${ks.join(', ')}.` : 'No artwork loaded yet.'; }

/* ---------- controls ---------- */
function reflect() {
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === s.mode));
  document.querySelectorAll('[data-src2d]').forEach((b) => b.classList.toggle('on', b.dataset.src2d === s.src2d));
  $('opts3d').hidden = s.mode !== '3d'; $('opts2d').hidden = s.mode !== '2d'; $('layersBox').hidden = s.src2d !== 'layers';
  $('body').checked = !!s.body; $('mirror').checked = s.mirror; $('showCam').checked = s.showCam; $('demo').checked = s.demo; $('sparkles').checked = s.sparkles;
  $('voiceFx').value = s.voiceFx; $('pitch').value = s.pitch; $('pitchVal').textContent = (s.pitch > 0 ? '+' : '') + s.pitch; $('pitchRow').hidden = s.voiceFx !== 'custom'; $('voiceOut').checked = s.voiceOut;
  $('micGain').value = s.micGain; $('steady').value = s.steady; $('zoom').value = s.zoom; $('height').value = s.height; $('bg').value = s.bg; $('fastMode').value = s.fast;
  $('camPreview').hidden = !(s.showCam && tracker.running);
  $('stageWrap').classList.toggle('checker', s.bg === 'transparent' && !OBS);
  document.querySelectorAll('[data-expr]').forEach((b) => b.classList.toggle('on', b.dataset.expr === exprTarget));
}
document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { s.mode = b.dataset.mode; persist(); reflect(); });
document.querySelectorAll('[data-src2d]').forEach((b) => b.onclick = () => { s.src2d = r2.source = b.dataset.src2d; persist(); reflect(); });
document.querySelectorAll('[data-expr]').forEach((b) => b.onclick = () => setExpr(b.dataset.expr));
function setExpr(e) { exprTarget = e; reflect(); if (chan) chan.postMessage({ type: 'expr', e }); }
for (const id of ['mirror', 'showCam', 'demo', 'sparkles', 'body']) $(id).onchange = () => { s[id] = $(id).checked; persist(); reflect(); if (id === 'body') enableBody(); };
for (const id of ['micGain', 'zoom', 'height', 'steady']) $(id).oninput = () => { s[id] = parseFloat($(id).value); mic.gain = s.micGain; tracker.filter.setSteadiness(s.steady); persist(); };
$('bg').onchange = () => { s.bg = $('bg').value; persist(); reflect(); };
$('voiceFx').onchange = () => { s.voiceFx = $('voiceFx').value; mic.setEffect(voiceEffect()); persist(); reflect();
  if (!mic.on && s.voiceFx !== '0') toast('Switch the microphone on to hear the effect.'); };
$('pitch').oninput = () => { s.pitch = parseInt($('pitch').value, 10); mic.setEffect(voiceEffect()); persist(); reflect(); };
$('voiceOut').onchange = () => { s.voiceOut = $('voiceOut').checked; mic.setPlayback(s.voiceOut); persist();
  if (s.voiceOut) toast('Your changed voice now plays on this device: use headphones, or it will echo.', 6000); };
$('fastMode').onchange = () => { s.fast = $('fastMode').value; persist(); setFast(s.fast === 'on' || (s.fast === 'auto' && (autoFast || coarse))); };

$('vrmFile').onchange = async (e) => { for (const f of e.target.files) { toast(`Opening ${f.name}…`); await addVRM(await f.arrayBuffer(), f.name); } e.target.value = ''; };
$('vrmUrlBtn').onclick = () => addVRMFromURL($('vrmUrl').value);
$('vrmUrl').onkeydown = (e) => { if (e.key === 'Enter') addVRMFromURL($('vrmUrl').value); };
// drag and drop: a .vrm (or .glb) dropped anywhere on the page
addEventListener('dragover', (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) { e.preventDefault(); document.body.classList.add('dropping'); } });
addEventListener('dragleave', (e) => { if (e.target === document.documentElement || e.clientX <= 0 || e.clientY <= 0) document.body.classList.remove('dropping'); });
addEventListener('drop', async (e) => {
  e.preventDefault(); document.body.classList.remove('dropping');
  const files = [...e.dataTransfer.files], models = files.filter((f) => /\.(vrm|glb)$/i.test(f.name));
  if (!models.length) { toast(files.length ? 'Drop a .vrm model here (2D artwork is loaded in the 2D section).' : 'Nothing to open.'); return; }
  for (const f of models) { toast(`Opening ${f.name}…`); await addVRM(await f.arrayBuffer(), f.name); }
});
function cycleVRM(step) { const ids = [null, ...library.map((x) => x.id)]; const i = ids.indexOf(s.vrmId || null); chooseVRM(ids[(i + step + ids.length) % ids.length]); }
document.querySelectorAll('[data-layer]').forEach((inp) => inp.onchange = async () => {
  const f = inp.files[0]; if (!f) return; const L = inp.dataset.layer;
  r2.setLayer(L, await createImageBitmap(f)); await putFile('layer:' + L, f); showLayers();
  if (chan) chan.postMessage({ type: 'reload' }); });
$('clearLayers').onclick = async () => { for (const L of LAYERS) { r2.setLayer(L, null); await delFile('layer:' + L); } showLayers(); if (chan) chan.postMessage({ type: 'reload' }); };

/** Arms and hands (CCNV 1.0a12): loads the two extra models the first time, then tracks them with the face. */
async function enableBody() {
  tracker.bodyOn = false;
  if (!s.body || !tracker.running) return;
  if (!tracker.bodyTracker.ready) toast('Loading the arm and hand models…', 20000);
  try { await tracker.bodyTracker.load(); tracker.bodyOn = true; toast('Arms and hands are tracked. Keep your elbows in the picture.'); }
  catch (e) { console.error(e); toast(`Arms and hands cannot be tracked: ${e.message}`, 8000); }
}
async function startCamera() {
  $('camBtn').disabled = true; $('trackState').textContent = 'starting camera…';
  try { await tracker.start(); $('camBtn').textContent = 'Stop camera'; if (s.demo) { s.demo = false; persist(); } enableBody(); }
  catch (e) { console.error(e); toast(e.name === 'NotAllowedError' ? 'The camera was not allowed. Allow it in the browser to track your face.' : `The camera could not start: ${e.message}`, 6000); }
  $('camBtn').disabled = false; reflect();
}
$('camBtn').onclick = () => { if (tracker.running) { tracker.stop(); $('camBtn').textContent = 'Start camera'; reflect(); } else startCamera(); };
$('micBtn').onclick = async () => {
  if (mic.on) { mic.stop(); $('micBtn').textContent = 'Microphone off'; $('micBtn').classList.remove('on'); return; }
  try { await mic.start(); $('micBtn').textContent = 'Microphone on'; $('micBtn').classList.add('on'); }
  catch (e) { toast('The microphone was not allowed.'); }
};

function obsURL() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('view', 'obs'); u.searchParams.set('avatar', s.mode); u.searchParams.set('bg', s.bg);
  if (s.mode === '3d' && vrmFromURL) u.searchParams.set('vrm', vrmFromURL); // so that an OBS Browser Source can load the same model
  return u.href; }
$('obsBtn').onclick = () => {
  // the camera moves to the OBS view, which is the window OBS captures; this window then follows it
  if (tracker.running) { tracker.stop(); $('camBtn').textContent = 'Start camera'; reflect(); toast('The camera now works in the OBS view; this window follows it.'); }
  window.open(obsURL(), 'ccn-vtube-obs', 'popup,width=960,height=720');
};
$('copyObs').onclick = async () => { try { await navigator.clipboard.writeText(obsURL()); toast('The OBS view address is copied.'); } catch { prompt('The OBS view address:', obsURL()); } };

/* ---------- recording ---------- */
function toggleRecord() {
  if (recorder) { recorder.stop(); return; }
  const stream = stage.captureStream(30); if (mic.track) stream.addTrack(mic.track);
  const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!type) { toast('This browser cannot record clips.'); return; }
  chunks = []; recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type }); const a = document.createElement('a');
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    a.href = URL.createObjectURL(blob); a.download = `ccn-vtube-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    recorder = null; $('recBadge').hidden = true; $('recBtn').textContent = '● Record a clip (key R)'; toast('The clip is saved to your downloads.');
  };
  recorder.start(1000); $('recBadge').hidden = false; $('recBtn').textContent = '■ Stop recording';
}
$('recBtn').onclick = toggleRecord;

/* ---------- keys ---------- */
const BGS = ['transparent', 'green', 'blue', 'dusk', 'studio', 'night'];
const EXPRS = ['neutral', 'happy', 'angry', 'sad', 'surprised', 'relaxed'];
addEventListener('keydown', (e) => {
  if (e.target.matches('input[type=text], input[type=url], input[type=file], select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 6) setExpr(EXPRS[n - 1]);
  else if (e.key === 'p' || e.key === 'P') { s.sparkles = !s.sparkles; persist(); reflect(); }
  else if (e.key === 'b' || e.key === 'B') { s.bg = BGS[(BGS.indexOf(s.bg) + 1) % BGS.length]; persist(); reflect(); }
  else if (e.key === 'r' || e.key === 'R') toggleRecord();
  else if (e.key === ']') cycleVRM(1);
  else if (e.key === '[') cycleVRM(-1);
  else if (OBS && (e.key === 'Escape' || e.key === 'h' || e.key === 'H')) document.body.classList.toggle('panel-open');
});
if (OBS) stage.ondblclick = () => document.body.classList.toggle('panel-open');

/* ---------- the OBS view listens to the main window ---------- */
if (chan) chan.onmessage = async ({ data }) => {
  if (data.type === 'pose') { remote = { pose: data.pose, body: data.body || null, at: performance.now() }; return; }
  if (data.type === 'expr') { exprTarget = data.e; reflect(); return; }
  if (!OBS) return; // settings and files flow from the main window to the OBS view
  if (data.type === 'settings') { Object.assign(s, data.s); r2.source = s.src2d; mic.gain = s.micGain; resize(); reflect(); }
  else if (data.type === 'useVRM') { library = (await getFile('vrmList')) || []; s.vrmId = data.id; await showVRM(data.id); }
  else if (data.type === 'reload') { r2.layers = {}; for (const L of LAYERS) { const f = await getFile('layer:' + L); if (f) r2.setLayer(L, await createImageBitmap(f)); } }
};

/* ---------- install as an app ---------- */
// The button is always shown (unless already running as an installed app). Chrome and Edge give their own
// install offer; Safari and others have none, so the button explains the way for that browser.
let deferred = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function installHelp() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|FxiOS|Firefox/.test(ua);
  if (ios) return 'To install: press Share, then "Add to Home Screen".';
  if (safari) return 'To install: File menu → "Add to Dock".';
  if (/Firefox/.test(ua)) return 'Firefox cannot install web apps on computers: open this page in Chrome, Edge or Safari to install it.';
  if (/Android/.test(ua)) return 'To install: the menu ⋮ → "Install app" (or "Add to Home screen").';
  return 'To install: the install icon at the right of the address bar, or the menu → "Install CCN VTube" (Chrome, Edge).';
}
if (installed() || OBS) $('installBtn').hidden = true;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => { deferred = null; $('installBtn').hidden = true; toast('CCN VTube is installed.'); });
$('installBtn').onclick = async () => {
  if (deferred) { deferred.prompt(); const c = await deferred.userChoice; deferred = null; if (c.outcome === 'accepted') $('installBtn').hidden = true; }
  else toast(installHelp(), 9000);
};

/* ---------- updates ---------- */
// An installed app on a phone is usually resumed, not restarted, so it can run an old release for days.
// It therefore asks for a new service worker whenever it is opened or brought back to the screen, and every
// half hour; each release changes sw.js, so a new release means a new service worker. When the new one takes
// over, the app offers "Update now" (it never reloads by itself: that could cut a stream or a recording).
let swReg = null, reloading = false;
function showUpdate() { if (!OBS) $('updateBar').hidden = false; }
async function checkForUpdate(manual) {
  if (!swReg) { if (manual) toast('Updates are checked only when the app is served from the web.'); return; }
  try {
    await swReg.update();
    if (manual) toast(swReg.installing || swReg.waiting ? 'A new version is downloading…' : `You have the latest version, ${$('versionName').textContent}.`);
  } catch (e) { if (manual) toast('Could not check for updates: no connection?'); }
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller; // false on the very first visit: nothing to update
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => { swReg = r; }).catch((e) => console.warn(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) showUpdate(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(false); });
  setInterval(() => checkForUpdate(false), 30 * 60 * 1000);
}
$('updateBtn').onclick = () => { if (recorder) { toast('Stop the recording first, then update.'); return; } reloading = true; location.reload(); };
$('checkUpdate').onclick = () => checkForUpdate(true);

/* ---------- diagnostics: record the tracker's numbers (never images) for 15 s ---------- */
$('recordData').onclick = () => {
  if (!tracker.running) { toast('Start the camera first.'); return; }
  if (tracker.rec) return;
  tracker.rec = []; let left = 15; $('recordData').disabled = true; $('recordData').textContent = `Recording… ${left} s`;
  const tick = setInterval(() => {
    left--; $('recordData').textContent = `Recording… ${left} s`;
    if (left > 0) return;
    clearInterval(tick);
    const data = { app: $('versionName').textContent, when: new Date().toISOString(), userAgent: navigator.userAgent,
      video: [tracker.video.videoWidth, tracker.video.videoHeight], mirror: s.mirror, steady: s.steady, fast,
      frames: tracker.rec, note: 'CCN VTube tracking data: numbers only, no images. © Computational Classnotes · CC BY-NC-SA 4.0' };
    tracker.rec = null;
    const a = document.createElement('a'), d = new Date(), pad = (x) => String(x).padStart(2, '0');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `ccn-vtube-tracking-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    $('recordData').disabled = false; $('recordData').textContent = 'Record tracking data (15 s)';
    toast(`Saved ${data.frames.length} frames of tracking data to your downloads.`, 6000);
  }, 1000);
};

/* ---------- start ---------- */
reflect(); resize(); restoreFiles();
requestAnimationFrame(loop);
if (OBS && params.get('cam') !== '0' && !s.demo) {
  // follow the main window when it is tracking; otherwise use this window's own camera
  setTimeout(() => { if (!remote.pose && !tracker.running) startCamera(); }, 1500);
}
