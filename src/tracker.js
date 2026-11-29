// CCN VTube · face tracking from the webcam (MediaPipe Face Landmarker, in the browser)
// © Computational Classnotes · CC BY-NC-SA 4.0
import { FaceLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs';
import { Matrix4, Quaternion, Euler, Vector3 } from 'three';

// Google's published face model; the service worker keeps a copy after the first visit.
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** MediaPipe's blink score seldom passes about 0.6 even with the eye shut, and sits near 0.1–0.2 when open:
 *  this maps that working range onto 0 (open) … 1 (closed), with a smooth step. */
export const BLINK_OPEN = 0.22, BLINK_SHUT = 0.5;
export function eyeClosure(v) {
  const x = Math.max(0, Math.min(1, (v - BLINK_OPEN) / (BLINK_SHUT - BLINK_OPEN)));
  return x * x * (3 - 2 * x);
}

/** The common pose every renderer reads. Angles are in radians. */
export function neutralPose() {
  return { yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, aa: 0, ih: 0, ou: 0, ee: 0, oh: 0,
    smile: 0, browUp: 0, browDown: 0, gazeX: 0, gazeY: 0, tracked: false };
}

/** Turns one frame of Face Landmarker output into a raw pose (not yet smoothed or mirrored). */
export function poseFromResult(result) {
  if (!result || !result.faceBlendshapes || !result.faceBlendshapes.length) return null;
  const b = {};
  for (const c of result.faceBlendshapes[0].categories) b[c.categoryName] = c.score;
  const p = neutralPose();
  p.tracked = true;
  const mats = result.facialTransformationMatrixes;
  if (mats && mats.length) {
    const m = new Matrix4().fromArray(mats[0].data);
    const q = new Quaternion(); m.decompose(new Vector3(), q, new Vector3());
    const e = new Euler().setFromQuaternion(q, 'YXZ');
    p.pitch = e.x; p.yaw = e.y; p.roll = e.z;
  }
  const g = (k) => b[k] || 0;
  // "Left" and "Right" are the subject's own left and right.
  p.blinkL = eyeClosure(g('eyeBlinkLeft')); p.blinkR = eyeClosure(g('eyeBlinkRight'));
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

/** Frame-rate-independent smoothing towards a target pose. */
export function smoothPose(cur, target, dt) {
  const kRot = 1 - Math.exp(-dt * 16), kFace = 1 - Math.exp(-dt * 28);
  const out = { ...cur, tracked: target.tracked };
  for (const k of ['yaw', 'pitch', 'roll', 'gazeX', 'gazeY']) out[k] = cur[k] + (target[k] - cur[k]) * kRot;
  for (const k of ['blinkL', 'blinkR', 'aa', 'ih', 'ou', 'ee', 'oh', 'smile', 'browUp', 'browDown'])
    out[k] = cur[k] + (target[k] - cur[k]) * kFace;
  return out;
}

export class FaceTracker {
  constructor(videoEl) {
    this.video = videoEl;
    this.video.playsInline = true; this.video.muted = true;
    this.landmarker = null; this.stream = null; this.running = false;
    this.lastTime = -1; this.raw = null; this.frame = 0; this.halfRate = false;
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
  /** Returns the latest raw pose, or null when no face is seen. */
  update(nowMs) {
    if (!this.running || !this.landmarker || this.video.readyState < 2) return null;
    this.frame++;
    if (this.halfRate && this.frame % 2) return this.raw;
    if (this.video.currentTime === this.lastTime) return this.raw;
    this.lastTime = this.video.currentTime;
    try { this.raw = poseFromResult(this.landmarker.detectForVideo(this.video, nowMs)); }
    catch (e) { console.warn(e); }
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
