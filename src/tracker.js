// CCN VTube · face tracking from the webcam (MediaPipe Face Landmarker, in the browser)
// © Computational Classnotes · CC BY-NC-SA 4.0
import { FaceLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs';
import { Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { BodyTracker } from './body.js';

// Google's published face model; the service worker keeps a copy after the first visit.
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Eye closure, calibrated to each face as it is tracked (CCNV 1.0a6).
 *  MediaPipe's blink score differs from face to face, camera to camera and light to light: open eyes may rest
 *  anywhere from about 0.05 to 0.4, shut eyes reach anywhere from about 0.5 to 0.95, and the score trembles at
 *  rest by a few hundredths on a steady face and by a tenth on a noisy one. Each eye therefore learns:
 *  - its resting level and how much it trembles there (a running mean and spread of the open-eye scores, over
 *    about 2 s; a score held high for over 1.5 s is taken as a new resting level, since no blink lasts so long);
 *  - its shut level (follows higher scores at once, sinks back over about a minute).
 *  The eye begins to close only above the resting level plus four times its trembling (and at least 0.3 of the
 *  way to shut), and is shut at nine-tenths of the way. Closures under 0.12 are taken as none. Two eyes that
 *  differ only a little are drawn together; a real wink is kept. */
export class BlinkCalibrator {
  constructor() { this.mu = [0.15, 0.15]; this.v = [0.0009, 0.0009]; this.ceil = [0.6, 0.6]; this.high = [0, 0]; }
  closure(i, v, dt) {
    const k = (rate) => 1 - Math.exp(-dt * rate);
    let sd = Math.sqrt(this.v[i]);
    const resting = v < this.mu[i] + Math.max(0.12, 3 * sd);
    this.high[i] = resting ? 0 : this.high[i] + dt;
    // a high score is a shut eye, however long it is held (1.0a6 took over 1.5 s as a new resting level, which
    // reopened the avatar's eyes while the user's stayed shut); only a long stretch (20 s) re-learns the rest
    if (resting || this.high[i] > 20) {
      const d = v - this.mu[i], rate = resting ? 0.5 : 0.2;
      this.mu[i] += d * k(rate); this.v[i] += (d * d - this.v[i]) * k(rate);
      this.v[i] = Math.max(0.0004, Math.min(0.01, this.v[i])); sd = Math.sqrt(this.v[i]);
    }
    const c = this.ceil;
    c[i] += (v - c[i]) * (v > c[i] ? k(10) : k(0.017));
    c[i] = Math.max(this.mu[i] + 0.25, Math.min(1, c[i]));
    const span = c[i] - this.mu[i];
    const start = this.mu[i] + Math.max(4 * sd, 0.3 * span), full = c[i] - 0.1 * span;
    let x = Math.max(0, Math.min(1, (v - start) / Math.max(0.05, full - start)));
    x = x * x * (3 - 2 * x);
    return x < 0.12 ? 0 : x;
  }
  /** Raw left and right scores → closures 0 (open) … 1 (shut). */
  update(l, r, dt) {
    const a = this.closure(0, l, dt), b = this.closure(1, r, dt);
    const w = Math.max(0, Math.min(1, (Math.abs(a - b) - 0.15) / 0.2)); // 0: draw together … 1: a real wink
    const m = (a + b) / 2;
    return [m + (a - m) * w, m + (b - m) * w];
  }
}

/** The eyes' final closure (CCNV 1.0a7): the lids' geometry (eye aspect ratio) and the calibrated blink score
 *  together, with hysteresis, so that a shut eye stays shut without trembling, and an open one stays open.
 *  - The open-eye aspect ratio is learnt per eye: it follows higher readings within about a second, and sinks
 *    only very slowly (about a minute and a half), so a shut eye never becomes the new "open".
 *  - Bending the head down narrows the lids as seen by the camera; the expected opening is lowered with the nod,
 *    and nothing is learnt while the head is bent.
 *  - Geometry closure: 0 at 82 % of the open ratio, 1 at 45 %. Combined: 70 % geometry, 30 % blink score
 *    (blink score alone when the landmarks are missing).
 *  - Hysteresis: an eye counts as shut from 0.6, and open again only below 0.35; while shut it shows fully
 *    shut. Partly closed (a squint) shows between 0.3 and 0.6. */
export class EyeCloser {
  constructor() { this.cal = new BlinkCalibrator(); this.open = [null, null]; this.shut = [false, false]; this.held = [false, false]; }
  geo(i, ear, pitch, dt) {
    if (ear == null) return null;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    const bend = Math.max(0, Math.min(1, pitch / 0.6)); // 0 level … 1 bent 35° or more down
    if (this.open[i] == null) this.open[i] = ear;
    const ref = this.open[i] * (1 - 0.3 * bend);
    if (bend < 0.3 && !this.shut[i] && ear > ref * 0.82) this.open[i] += (ear - this.open[i]) * (ear > this.open[i] ? k(1.5) : k(0.15));
    else if (ear > this.open[i]) this.open[i] += (ear - this.open[i]) * k(1.5);
    else this.open[i] += (ear - this.open[i]) * k(0.011);
    return Math.max(0, Math.min(1, (ref * 0.82 - ear) / (ref * 0.37)));
  }
  /** Raw blink scores, eye aspect ratios (or null) and the nod → [left, right] closures, 0 open … 1 shut. */
  update(bl, br, earL, earR, pitch, dt) {
    const [sl, sr] = this.cal.update(bl, br, dt);
    const gl = this.geo(0, earL, pitch, dt), gr = this.geo(1, earR, pitch, dt);
    const mix = (g, s) => (g == null ? s : 0.7 * g + 0.3 * s);
    let c = [mix(gl, sl), mix(gr, sr)];
    const own = [...c]; // each eye's own closure, before the two are drawn together
    // Two eyes that differ only a little are drawn together (no stray half-winks): fully under a gap of 0.15,
    // not at all from 0.35. (1.0a5–1.0a8: under 0.25, and not at all only from 0.6, which pulled the open eye of
    // a wink towards the shut one.)
    const gap = Math.abs(c[0] - c[1]), w = Math.max(0, Math.min(1, (gap - 0.15) / 0.2)), m = (c[0] + c[1]) / 2;
    c = c.map((x) => m + (x - m) * w);
    // The two eyes as a pair (CCNV 1.0a9). Most people half-squint the other eye when they wink, and that squint
    // plus the tracker's noise kept pushing the open eye over the "shut" line (1.0a8 shut both eyes on a wink).
    // - An eye shuts above 0.6 and opens again below 0.35 (hysteresis), as before.
    // - When one eye shuts while the other is still below 0.5, it is a wink: the other eye is held open (shown
    //   fully open, its squint hidden) until it passes 0.85 (truly shut too), or until the winking eye opens.
    //   Both tests use each eye's own closure, before the two are drawn together.
    // - A blink closes both eyes within a frame or two, so the second eye passes 0.85 at once and joins.
    for (let i = 0; i < 2; i++) {
      const o = 1 - i;
      if (this.shut[i] && c[i] < 0.35) { this.shut[i] = false; this.held[o] = false; }
      else if (!this.shut[i] && !this.held[i] && c[i] > 0.6) { this.shut[i] = true; if (!this.shut[o] && own[o] < 0.5) this.held[o] = true; }
      else if (this.held[i] && own[i] > 0.85) { this.held[i] = false; this.shut[i] = true; }
    }
    return c.map((x, i) => {
      if (this.shut[i]) return 1;
      if (this.held[i]) return 0;
      return x < 0.3 ? 0 : Math.min(0.6, x);
    });
  }
}

/** The One Euro filter (Casiez, Roussel and Vogel, 2012): smooths hard when a value is still, and follows
 *  quickly when it moves, so trembling is removed without making the avatar slow. */
class OneEuro {
  constructor(minCutoff, beta) { this.minCutoff = minCutoff; this.beta = beta; this.x = null; this.dx = 0; }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  /** `calm` (0 … 1) asks for extra calm: it lowers the cut-off and the response to speed (used for a bent head). */
  filter(v, dt, calm = 0) {
    if (this.x === null) { this.x = v; return v; }
    const dv = (v - this.x) / dt;
    this.dx += (dv - this.dx) * OneEuro.alpha(1, dt);
    const cutoff = this.minCutoff * (1 - 0.65 * calm) + this.beta * (1 - 0.85 * calm) * Math.abs(this.dx);
    this.x += (v - this.x) * OneEuro.alpha(cutoff, dt);
    return this.x;
  }
}

/** The common pose every renderer reads. Angles are in radians. */
export function neutralPose() {
  return { yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, aa: 0, ih: 0, ou: 0, ee: 0, oh: 0,
    smile: 0, browUp: 0, browDown: 0, gazeX: 0, gazeY: 0, tracked: false };
}

/** Turns one frame of Face Landmarker output into a raw pose (not yet smoothed or mirrored). */
// The six landmarks of each eye (MediaPipe face mesh): two corners, two points on each lid.
// The subject's right eye appears on the left of the camera picture.
const EYE_R = [33, 160, 158, 133, 153, 144], EYE_L = [362, 385, 387, 263, 373, 380];
/** Eye aspect ratio (Soukupová and Čech, 2016): the lids' opening over the eye's width; about 0.25–0.35 open,
 *  under 0.1 shut, whatever the blink score says. `aspect` is the picture's width over its height. */
export function eyeAspect(lm, idx, aspect) {
  const P = idx.map((i) => lm[i]);
  const d = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const w = d(P[0], P[3]);
  return w > 1e-6 ? (d(P[1], P[5]) + d(P[2], P[4])) / (2 * w) : 0;
}

export function poseFromResult(result, aspect = 4 / 3) {
  if (!result || !result.faceBlendshapes || !result.faceBlendshapes.length) return null;
  const b = {};
  for (const c of result.faceBlendshapes[0].categories) b[c.categoryName] = c.score;
  const p = neutralPose();
  p.tracked = true;
  const mats = result.facialTransformationMatrixes;
  if (mats && mats.length) {
    const m = new Matrix4().fromArray(mats[0].data);
    const q = new Quaternion(); m.decompose(new Vector3(), q, new Vector3());
    // Order XYZ, the order in which the renderers turn the bones. The order YXZ (CCNV 1.0a1–1.0a6) is singular
    // at a nod of 90°: with the head bent far down it magnified 2° of tracking noise into 6–17° of shaking.
    const e = new Euler().setFromQuaternion(q, 'XYZ');
    p.pitch = e.x; p.yaw = e.y; p.roll = e.z;
  }
  const g = (k) => b[k] || 0;
  // "Left" and "Right" are the subject's own left and right.
  p.blinkL = g('eyeBlinkLeft'); p.blinkR = g('eyeBlinkRight'); // raw scores; FaceTracker calibrates them
  const lm = result.faceLandmarks && result.faceLandmarks[0];
  p.earL = p.earR = null;
  if (lm && lm.length > 387) { p.earL = eyeAspect(lm, EYE_L, aspect); p.earR = eyeAspect(lm, EYE_R, aspect); }
  const jaw = g('jawOpen'), funnel = g('mouthFunnel'), pucker = g('mouthPucker');
  const smile = (g('mouthSmileLeft') + g('mouthSmileRight')) / 2;
  const stretch = (g('mouthStretchLeft') + g('mouthStretchRight')) / 2;
  p.smile = smile;
  p.aa = clamp01(jaw * 1.6 * (1 - funnel) * (1 - pucker));
  p.oh = clamp01(jaw * funnel * 2.2);
  p.ou = clamp01(pucker * 1.4 * (1 - jaw));
  p.ee = clamp01((stretch * 1.5 + smile * 0.4) * (1 - jaw));
  p.ih = clamp01(jaw * smile * 1.5);
  p.browUp = clamp01(g('browInnerUp') * 0.6 + (g('browOuterUpLeft') + g('browOuterUpRight')) * 0.4);
  p.browDown = clamp01((g('browDownLeft') + g('browDownRight')) / 2);
  p.gazeX = (g('eyeLookOutLeft') + g('eyeLookInRight') - g('eyeLookInLeft') - g('eyeLookOutRight')) / 2;
  p.gazeY = (g('eyeLookUpLeft') + g('eyeLookUpRight') - g('eyeLookDownLeft') - g('eyeLookDownRight')) / 2;
  return p;
}

/** Mirror: the avatar moves as the user's reflection would. */
export function mirrorPose(p) {
  const q = { ...p };
  q.yaw = -p.yaw; q.roll = -p.roll; q.gazeX = -p.gazeX;
  q.blinkL = p.blinkR; q.blinkR = p.blinkL;
  return q;
}

const HEAD = ['yaw', 'pitch', 'roll'], GAZE = ['gazeX', 'gazeY'];
const FACE = ['blinkL', 'blinkR', 'aa', 'ih', 'ou', 'ee', 'oh', 'smile', 'browUp', 'browDown'];

/** Smooths the pose channel by channel with One Euro filters. `steady` (0 … 1, the Steadiness slider)
 *  trades calm for quickness: higher removes more trembling, lower follows faster. */
export class PoseFilter {
  constructor(steady = 0.5) { this.f = {}; this.setSteadiness(steady); }
  setSteadiness(s) {
    this.steady = s;
    const m = 1 - 0.8 * s; // minimum cut-off falls as steadiness rises
    const make = (minCutoff, beta) => new OneEuro(minCutoff * m, beta);
    for (const k of HEAD) this.f[k] = make(1.6, 0.6);
    for (const k of GAZE) this.f[k] = make(0.8, 0.3);
    for (const k of FACE) this.f[k] = make(k.startsWith('blink') ? 5 : 3.5, k.startsWith('blink') ? 3 : 2);
  }
  /** `calm` (0 … 1): extra calm for the head, given by the tracker as the head bends far (CCNV 1.0a8). */
  apply(p, dt, calm = 0) {
    const out = { ...p };
    dt = Math.max(1 / 240, dt);
    for (const k of HEAD) out[k] = this.f[k].filter(p[k], dt, calm);
    for (const k of [...GAZE, ...FACE]) out[k] = this.f[k].filter(p[k], dt);
    // tiny values are noise: a dead zone keeps a resting mouth and brows still
    for (const k of ['aa', 'ih', 'ou', 'ee', 'oh', 'browUp', 'browDown']) out[k] = out[k] < 0.06 ? 0 : (out[k] - 0.06) / 0.94;
    // the irises: glances under about an eighth of the way are trembling, not looking
    for (const k of GAZE) { const a = Math.abs(out[k]); out[k] = a < 0.12 ? 0 : Math.sign(out[k]) * (a - 0.12) / 0.88; }
    return out;
  }
}

/** Frame-rate-independent easing towards a target pose (used between sources, and when idle). */
export function smoothPose(cur, target, dt) {
  const kRot = 1 - Math.exp(-dt * 16), kFace = 1 - Math.exp(-dt * 28);
  const out = { ...cur, tracked: target.tracked };
  for (const k of [...HEAD, ...GAZE]) out[k] = cur[k] + (target[k] - cur[k]) * kRot;
  for (const k of FACE) out[k] = cur[k] + (target[k] - cur[k]) * kFace;
  return out;
}

/** How much a tracked smile should count as the Happy expression: none at all for an ordinary resting or
 *  slight smile (a resting mouth often scores 0.2–0.4), growing only for a broad smile. VRoid models close
 *  their eyes and change the whole face for Happy, so a trembling smile score made the face squeeze and rattle. */
export function smileToHappy(smile) {
  const x = Math.max(0, Math.min(1, (smile - 0.55) / 0.35));
  return x * x * (3 - 2 * x) * 0.6;
}

export class FaceTracker {
  constructor(videoEl) {
    this.video = videoEl;
    this.video.playsInline = true; this.video.muted = true;
    this.landmarker = null; this.stream = null; this.running = false;
    this.lastTime = -1; this.raw = null; this.frame = 0; this.halfRate = false;
    this.eyes = new EyeCloser(); this.filter = new PoseFilter(0.5); this.lastMs = 0;
    this.lostFor = 0; this.hist = []; this.rec = null;
    this.bodyTracker = new BodyTracker(); this.bodyOn = false; // arms and hands (CCNV 1.0a12), off unless chosen
  }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false });
    this.video.srcObject = this.stream;
    await this.video.play();
    if (!this.landmarker) {
      const wasm = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
      const files = await FilesetResolver.forVisionTasks(wasm);
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL_URL, delegate }, runningMode: 'VIDEO', numFaces: 1,
        outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
      try {
        try { this.landmarker = await FaceLandmarker.createFromOptions(files, opts('GPU')); }
        catch (e) { console.warn('GPU delegate unavailable, using the CPU', e); this.landmarker = await FaceLandmarker.createFromOptions(files, opts('CPU')); }
      } catch (e) {
        this.stop();
        throw new Error('the face model could not be downloaded. An internet connection is needed the first time; afterwards it is kept on this device.');
      }
    }
    this.running = true;
  }
  stop() {
    this.running = false; this.raw = null;
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null; this.video.srcObject = null;
  }
  /** One detection → the smoothed pose in `raw` (CCNV 1.0a7). Separate from `update` so that it can be tested
   *  with synthetic results.
   *  - **Hold-over:** when the face is lost (common with the head bent far down) the last pose is held for 0.6 s
   *    instead of dropping at once to the idle pose; before 1.0a7 the head snapped between the two.
   *  - **Glitch guard:** a single detection whose head angles jump by more than 0.35 rad (20°) from the last good
   *    one is ignored; if the jump persists for a third detection it is real, and accepted.
   *  - **Limits:** nod −0.9 … 1.1 rad, turn ±1.1, tilt ±0.8.
   *  - **Eyes:** closures from `EyeCloser`; gaze is held still while the eyes are shut (the iris scores are
   *    meaningless then). */
  process(res, nowMs, aspect) {
    const dt = this.lastMs ? Math.min(0.2, Math.max(1 / 240, (nowMs - this.lastMs) / 1000)) : 1 / 30; this.lastMs = nowMs;
    const p = poseFromResult(res, aspect);
    if (this.rec) this.record(nowMs, res, p);
    if (!p) {
      this.lostFor += dt;
      if (this.lostFor > 1.0) { this.raw = null; this.hist = []; } // otherwise keep showing the last pose
      return this.raw;
    }
    this.lostFor = 0;
    // Head angles (CCNV 1.0a8): the median of the latest detections, three normally and five when the head is bent
    // far, so that single bad detections, and readings flipping between two values, never reach the avatar.
    // (1.0a7 ignored up to two jumps and accepted the third, so a reading that flipped back and forth still shook.)
    this.hist.push({ yaw: p.yaw, pitch: p.pitch, roll: p.roll });
    const bentNow = Math.abs(this.raw ? this.raw.pitch : p.pitch);
    const n = bentNow > 0.5 ? 5 : 3;
    while (this.hist.length > 5) this.hist.shift();
    const recent = this.hist.slice(-n), med = (k) => recent.map((h) => h[k]).sort((a, b) => a - b)[Math.floor(recent.length / 2)];
    p.yaw = med('yaw'); p.pitch = med('pitch'); p.roll = med('roll');
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    p.pitch = cl(p.pitch, -0.9, 1.1); p.yaw = cl(p.yaw, -1.1, 1.1); p.roll = cl(p.roll, -0.8, 0.8);
    // the further the head bends (beyond about 25°), the less the tracker can be trusted: more calm, up to full at 55°
    const calm = cl((Math.abs(p.pitch) - 0.45) / 0.5, 0, 1);
    [p.blinkL, p.blinkR] = this.eyes.update(p.blinkL, p.blinkR, p.earL, p.earR, p.pitch, dt);
    const shut = Math.max(p.blinkL, p.blinkR);
    p.gazeX *= 1 - shut; p.gazeY *= 1 - shut;
    this.raw = this.filter.apply(p, dt, calm);
    if (this.rec) this.rec[this.rec.length - 1].out = ['yaw', 'pitch', 'roll', 'blinkL', 'blinkR'].map((k) => +this.raw[k].toFixed(4));
    return this.raw;
  }
  /** Diagnostics (CCNV 1.0a8): while `rec` is an array, each detection is kept as numbers only (never images):
   *  the time, whether a face was found, the head matrix, the blink and mouth scores, the eye openings, the pose
   *  read from them, and the pose shown. Started and saved by the app's **Record tracking data**. */
  record(nowMs, res, p) {
    const r4 = (x) => (x == null ? null : +x.toFixed(4));
    const e = { t: Math.round(nowMs), face: !!p };
    if (p) {
      const m = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0];
      if (m) e.matrix = Array.from(m.data, r4);
      const b = {}; for (const c of res.faceBlendshapes[0].categories)
        if (/^(eyeBlink|eyeSquint|jawOpen|mouthSmile|browInnerUp|eyeLook)/.test(c.categoryName)) b[c.categoryName] = r4(c.score);
      e.scores = b; e.ear = [r4(p.earL), r4(p.earR)]; e.read = [r4(p.yaw), r4(p.pitch), r4(p.roll)];
    }
    this.rec.push(e);
  }
  /** Returns the latest raw pose, or null when no face is seen. */
  update(nowMs) {
    if (!this.running || !this.landmarker || this.video.readyState < 2) return null;
    this.frame++;
    if (this.halfRate && this.frame % 2) return this.raw;
    if (this.video.currentTime === this.lastTime) return this.raw;
    this.lastTime = this.video.currentTime;
    try {
      const res = this.landmarker.detectForVideo(this.video, nowMs);
      this.process(res, nowMs, (this.video.videoWidth / this.video.videoHeight) || 4 / 3);
      if (this.bodyOn) this.bodyTracker.update(this.video, nowMs, this.halfRate);
    } catch (e) { console.warn(e); }
    return this.raw;
  }
}

/** Synthetic motion, for testing without a camera and for the demo switch. */
export function demoPose(t) {
  const p = neutralPose(); p.tracked = true;
  p.yaw = Math.sin(t * 0.7) * 0.35; p.pitch = Math.sin(t * 0.9 + 1) * 0.15; p.roll = Math.sin(t * 0.5) * 0.12;
  const bp = (t % 3.7); p.blinkL = p.blinkR = bp < 0.15 ? Math.sin(bp / 0.15 * Math.PI) : 0;
  const talk = Math.max(0, Math.sin(t * 1.3)) ; p.aa = talk * Math.abs(Math.sin(t * 9)) * 0.9;
  p.ou = talk * Math.max(0, Math.sin(t * 4.1)) * 0.4;
  p.smile = Math.max(0, Math.sin(t * 0.4)) * 0.8; p.browUp = Math.max(0, Math.sin(t * 0.6 + 2)) * 0.6;
  p.gazeX = Math.sin(t * 0.8) * 0.5; p.gazeY = Math.sin(t * 0.6) * 0.3;
  return p;
}

/** Synthetic arms and hands for the demo switch and for tests (CCNV 1.0a12): the avatar's left arm waves, its
 *  right arm rests then reaches forward, and the hands open and close. In the avatar's space (see body.js). */
export function demoBody(t) {
  const v = (x, y, z) => new Vector3(x, y, z).normalize();
  const wave = Math.sin(t * 3) * 0.5, curl = (Math.sin(t * 1.3) + 1) * 0.6;
  const fingers = (c) => ({ thumb: [c * 0.5, c * 0.5, c * 0.5], index: [c, c, c], middle: [c, c, c], ring: [c, c, c], little: [c, c, c] });
  return {
    L: { upper: v(0.7, 0.55, 0.15), lower: v(0.25 + wave, 1, 0.1), vis: 1,
      hand: { dir: v(0.2 + wave * 0.6, 1, 0.15), palm: v(0, 0, 1), curl: fingers(curl * 0.3) } },
    R: { upper: v(-0.35, -0.9, 0.35 + Math.max(0, Math.sin(t * 0.7)) * 0.8), lower: v(-0.1, -0.3, 1), vis: 1,
      hand: { dir: v(-0.1, -0.2, 1), palm: v(0, -1, 0), curl: fingers(curl) } },
  };
}
