// CCN VTube · arms and hands (CCNV 1.0a12): MediaPipe Pose and Hand landmarkers, and a solver that turns their
// points into the directions of each arm's bones, each hand's direction and palm, and each finger's bend.
// © Computational Classnotes · CC BY-NC-SA 4.0
import { PoseLandmarker, HandLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs';
import { Vector3 } from 'three';

// Google's published models (Apache 2.0); the service worker keeps a copy after the first visit.
export const POSE_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
export const HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Pose landmarks (the subject's own sides): shoulders 11/12, elbows 13/14, wrists 15/16.
const POSE = { L: { shoulder: 11, elbow: 13, wrist: 15 }, R: { shoulder: 12, elbow: 14, wrist: 16 } };
// Hand landmarks: 0 the wrist; then for each finger its base (MCP), middle joints and tip.
export const FINGERS = { thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], little: [17, 18, 19, 20] };

/** MediaPipe's world coordinates (metres; x to the picture's right, y down, z away from the camera) → the avatar's
 *  space (x to the avatar's left as the viewer sees it, y up, z towards the viewer). With `mirror`, left and right
 *  are reflected, as in a mirror. */
export function toAvatar(p, mirror) { return new Vector3(mirror ? -p.x : p.x, -p.y, -p.z); }

/** The angle (radians) between two vectors. */
function angle(a, b) { const d = a.length() * b.length(); return d > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, a.dot(b) / d))) : 0; }

/** One hand's world landmarks → { dir, palm, curl } in the avatar's space, for the avatar's side `side`.
 *  `dir`: wrist → base of the middle finger; `palm`: the way the palm faces; `curl`: for each finger, the bend at
 *  its three joints (radians, 0 straight). */
export function solveHand(world, side, mirror) {
  const P = world.map((p) => toAvatar(p, mirror));
  const dir = P[9].clone().sub(P[0]).normalize();
  const a = P[5].clone().sub(P[0]), b = P[17].clone().sub(P[0]);
  // the palm's normal: index base × little-finger base, whose sign depends on the side (worked out for a hand
  // held up, palm to the camera: the avatar's left hand gives +z with a × b, its right hand with b × a)
  const palm = (side === 'L' ? a.clone().cross(b) : b.clone().cross(a)).normalize();
  const curl = {};
  for (const [name, idx] of Object.entries(FINGERS)) {
    const pts = [P[0], ...idx.map((i) => P[i])];
    const seg = (k) => pts[k + 1].clone().sub(pts[k]);
    curl[name] = [angle(seg(0), seg(1)), angle(seg(1), seg(2)), angle(seg(2), seg(3))].map((x) => Math.min(1.7, x));
  }
  return { dir, palm, curl };
}

/** The pose and hands → the avatar's arms: for 'L' and 'R' (the avatar's sides), the directions of the upper and
 *  lower arm, how far each can be trusted (`vis`, 0 … 1), and the hand when one was found. */
export function solveBody(pose, hands, mirror) {
  const out = { L: null, R: null };
  if (!pose || !pose.worldLandmarks || !pose.worldLandmarks.length) return out;
  const W = pose.worldLandmarks[0], I = pose.landmarks[0];
  for (const subj of ['L', 'R']) {
    const side = mirror ? (subj === 'L' ? 'R' : 'L') : subj; // in a mirror the subject's left drives the avatar's right
    const ix = POSE[subj];
    const vis = Math.min(I[ix.elbow].visibility ?? 1, I[ix.wrist].visibility ?? 1, I[ix.shoulder].visibility ?? 1);
    const s = toAvatar(W[ix.shoulder], mirror), e = toAvatar(W[ix.elbow], mirror), w = toAvatar(W[ix.wrist], mirror);
    out[side] = { upper: e.clone().sub(s).normalize(), lower: w.clone().sub(e).normalize(), vis, hand: null, wristImg: I[ix.wrist] };
  }
  // match each hand found to the nearer pose wrist in the picture (the hand model's own left/right labels assume a
  // mirrored picture, so they are not trusted)
  if (hands && hands.worldLandmarks) {
    hands.worldLandmarks.forEach((world, h) => {
      const w0 = hands.landmarks[h][0];
      let best = null, bd = 0.12; // at most 12 % of the picture away
      for (const side of ['L', 'R']) {
        const arm = out[side]; if (!arm) continue;
        const d = Math.hypot(arm.wristImg.x - w0.x, arm.wristImg.y - w0.y);
        if (d < bd) { bd = d; best = side; }
      }
      if (best) out[best].hand = solveHand(world, best, mirror);
    });
  }
  return out;
}

/** Runs the Pose and Hand landmarkers on the camera's picture, alternately, and keeps the latest solution. */
export class BodyTracker {
  constructor() { this.pose = null; this.hands = null; this.ready = false; this.loading = null; this.frame = 0; this.lastPose = null; this.lastHands = null; }
  async load() {
    if (this.ready) return;
    if (!this.loading) this.loading = (async () => {
      const files = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm', import.meta.url).href);
      const make = async (Kind, url, extra) => {
        const opts = (delegate) => ({ baseOptions: { modelAssetPath: url, delegate }, runningMode: 'VIDEO', ...extra });
        try { return await Kind.createFromOptions(files, opts('GPU')); } catch { return Kind.createFromOptions(files, opts('CPU')); }
      };
      this.pose = await make(PoseLandmarker, POSE_URL, { numPoses: 1 });
      this.hands = await make(HandLandmarker, HAND_URL, { numHands: 2 });
      this.ready = true;
    })();
    try { await this.loading; } catch (e) { this.loading = null; throw new Error('the arm and hand models could not be downloaded. An internet connection is needed the first time.'); }
  }
  /** One video frame: pose on even frames, hands on odd ones (every fourth and sixth in fast mode). */
  update(video, nowMs, slow) {
    if (!this.ready) return;
    this.frame++;
    const n = slow ? 3 : 1;
    if (this.frame % (2 * n) === 0) { try { this.lastPose = this.pose.detectForVideo(video, nowMs); } catch (e) { console.warn(e); } }
    else if (this.frame % (2 * n) === n) { try { this.lastHands = this.hands.detectForVideo(video, nowMs); } catch (e) { console.warn(e); } }
  }
  solve(mirror) { return solveBody(this.lastPose, this.lastHands, mirror); }
}

/** Plain arrays for the BroadcastChannel (Vector3 does not survive structured cloning as itself). */
export function packBody(b) {
  if (!b) return null;
  const v = (x) => (x ? [x.x, x.y, x.z] : null), side = (s) => s && { upper: v(s.upper), lower: v(s.lower), vis: s.vis,
    hand: s.hand && { dir: v(s.hand.dir), palm: v(s.hand.palm), curl: s.hand.curl } };
  return { L: side(b.L), R: side(b.R) };
}
export function unpackBody(b) {
  if (!b) return null;
  const v = (x) => (x ? new Vector3(x[0], x[1], x[2]) : null), side = (s) => s && { upper: v(s.upper), lower: v(s.lower), vis: s.vis,
    hand: s.hand && { dir: v(s.hand.dir), palm: v(s.hand.palm), curl: s.hand.curl } };
  return { L: side(b.L), R: side(b.R) };
}
