// CCN VTube · 3D renderer: the user's VRM model, or the built-in CCN sample avatar
// © Computational Classnotes · CC BY-NC-SA 4.0
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { smileToHappy } from './tracker.js';

const EXPRESSIONS = ['happy', 'angry', 'sad', 'surprised', 'relaxed'];

function toonGradient() {
  const d = new Uint8Array([90, 90, 90, 255, 180, 180, 180, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

/** An original CCN avatar built from simple shapes, so the app works before any model is loaded. */
function buildSampleAvatar() {
  const grad = toonGradient();
  const toon = (color) => new THREE.MeshToonMaterial({ color, gradientMap: grad });
  const flat = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, ...opts });
  const root = new THREE.Group();

  // body: a hooded jacket in CCN indigo
  const body = new THREE.Group(); root.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.26, 8, 24), toon(0x34397a));
  torso.position.y = 0.95; torso.scale.set(1.1, 0.88, 0.78); body.add(torso);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 12, 32), toon(0xffcf4a));
  collar.rotation.x = Math.PI / 2; collar.position.y = 1.2; body.add(collar);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.03, 24), flat(0xffcf4a));
  badge.position.set(0.08, 1.05, 0.135); badge.scale.setScalar(0.7); body.add(badge);

  const neck = new THREE.Group(); neck.position.y = 1.2; body.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.08, 16), toon(0xffe0cf));
  neckMesh.position.y = 0.03; neck.add(neckMesh);

  const head = new THREE.Group(); head.position.y = 0.16; neck.add(head);
  const skin = new THREE.Mesh(new THREE.SphereGeometry(0.14, 48, 32), toon(0xffe3d3));
  skin.scale.set(1, 0.97, 0.95); head.add(skin);

  // hair: a soft bob with a fringe, and a star hair-clip
  const hairMat = toon(0x3b3a8a);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.152, 48, 32), hairMat);
  hairCap.scale.set(1.06, 1.0, 0.98); hairCap.position.set(0, 0.03, -0.05); head.add(hairCap);
  for (const side of [-1, 1]) { // side locks of a soft bob
    const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 6, 16), hairMat);
    lock.position.set(side * 0.128, -0.045, 0.01); lock.rotation.z = side * 0.12; lock.scale.set(1, 1, 0.8); head.add(lock);
  }
  for (let i = -2; i <= 2; i++) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), hairMat);
    lock.scale.set(0.9, 0.95, 0.5); lock.position.set(i * 0.045, 0.108 - Math.abs(i) * 0.014, 0.098 - Math.abs(i) * 0.014);
    lock.rotation.z = -i * 0.18; head.add(lock);
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.013 : 0.032, a = Math.PI / 2 + i * Math.PI / 5;
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const clip = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.01, bevelEnabled: false }), toon(0xffcf4a));
  clip.position.set(0.1, 0.09, 0.075); clip.rotation.set(-0.3, 0.6, 0.2); head.add(clip);

  // eyes
  const eyes = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(side * 0.052, -0.005, 0.118); head.add(g);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.032, 24, 16), flat(0xffffff));
    white.scale.set(1, 1.25, 0.35); g.add(white);
    const iris = new THREE.Group(); iris.position.z = 0.008; g.add(iris);
    const irisMesh = new THREE.Mesh(new THREE.SphereGeometry(0.022, 24, 16), flat(0x2f5fd0)); irisMesh.scale.set(1, 1.2, 0.3); iris.add(irisMesh);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 16, 12), flat(0x141433)); pupil.scale.set(1, 1.2, 0.3); pupil.position.z = 0.004; iris.add(pupil);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.005, 12, 8), flat(0xffffff)); hi.position.set(0.007, 0.009, 0.008); iris.add(hi);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.006, 0.01), flat(0x24224f));
    lash.position.set(0, 0.04, 0.006); g.add(lash);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.007, 0.01), flat(0x2e2d70));
    brow.position.set(side * 0.052, 0.064, 0.118); head.add(brow);
    eyes.push({ g, iris, lash, brow, side });
  }
  // mouth and cheeks
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.02, 24, 16), flat(0x9a2f45));
  mouth.position.set(0, -0.07, 0.119); head.add(mouth);
  const smileLine = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0028, 8, 24, Math.PI), flat(0x7a2236));
  smileLine.rotation.z = Math.PI; smileLine.position.set(0, -0.062, 0.123); head.add(smileLine);
  const cheeks = [];
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.02, 24), flat(0xff8fa6, { transparent: true, opacity: 0.25 }));
    c.position.set(side * 0.085, -0.04, 0.112); c.rotation.y = side * 0.5; head.add(c); cheeks.push(c);
  }
  // arms: a shoulder pivot with the upper arm, an elbow pivot with the forearm, and a hand (CCNV 1.0a12)
  const arms = {};
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.2, 1.1, 0); body.add(shoulder);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.047, 0.12, 6, 16), toon(0x2c3170)); up.position.y = -0.1; shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = -0.2; shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.11, 6, 16), toon(0x2c3170)); fore.position.y = -0.095; elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 14), toon(0xffe0cf)); hand.position.y = -0.2; elbow.add(hand);
    shoulder.rotation.z = side * 0.18;
    arms[side > 0 ? 'L' : 'R'] = { shoulder, elbow, hand, side }; // the avatar's left arm is on +x
  }
  return { root, body, neck, head, eyes, mouth, smileLine, cheeks, arms, headY: 1.36 };
}

// ---------- arms and hands on a VRM model (CCNV 1.0a12) ----------
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);
const JOINTS = { thumb: ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'], index: ['IndexProximal', 'IndexIntermediate', 'IndexDistal'],
  middle: ['MiddleProximal', 'MiddleIntermediate', 'MiddleDistal'], ring: ['RingProximal', 'RingIntermediate', 'RingDistal'],
  little: ['LittleProximal', 'LittleIntermediate', 'LittleDistal'] };

/** Learns, from the model's rest pose (the T-pose of its normalised bones), each arm bone's direction and each
 *  hand's palm in the bone's own frame, and the axis about which each finger bone bends towards the palm. Then any
 *  direction asked for can be turned into a rotation of that bone, whatever the model's own proportions. */
function buildArmRig(vrm) {
  const h = vrm.humanoid, node = (n) => h.getNormalizedBoneNode(n);
  vrm.scene.updateMatrixWorld(true);
  const wpos = (o) => o.getWorldPosition(new THREE.Vector3()), wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const toLocal = (o, v) => v.clone().applyQuaternion(wq(o).invert()).normalize();
  const rig = {};
  for (const [side, pre] of [['L', 'left'], ['R', 'right']]) {
    const up = node(pre + 'UpperArm'), lo = node(pre + 'LowerArm'), ha = node(pre + 'Hand'), mid = node(pre + 'MiddleProximal');
    if (!up || !lo || !ha) continue;
    const handDirW = mid ? wpos(mid).sub(wpos(ha)).normalize() : wpos(ha).sub(wpos(lo)).normalize();
    const palmW = new THREE.Vector3(0, -1, 0); // in a T-pose, palms face down
    const fingers = [];
    for (const [name, joints] of Object.entries(JOINTS)) {
      joints.forEach((j, k) => {
        const n = node(pre + j); if (!n) return;
        const next = joints[k + 1] && node(pre + joints[k + 1]);
        const dirW = next ? wpos(next).sub(wpos(n)).normalize() : (k > 0 && node(pre + joints[k - 1]) ? wpos(n).sub(wpos(node(pre + joints[k - 1]))).normalize() : handDirW.clone());
        // bending moves a finger from its direction towards the palm: about the axis direction × palm
        const axisW = dirW.clone().cross(palmW).normalize();
        if (axisW.lengthSq() < 0.5) return;
        fingers.push({ node: n, finger: name, joint: k, axis: toLocal(n, axisW) });
      });
    }
    rig[side] = {
      upper: { node: up, rest: toLocal(up, wpos(lo).sub(wpos(up))) },
      lower: { node: lo, rest: toLocal(lo, wpos(ha).sub(wpos(lo))) },
      hand: { node: ha, dir: toLocal(ha, handDirW), palm: toLocal(ha, palmW) },
      fingers,
      restUpper: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side === 'L' ? -1.2 : 1.2)),
      restLower: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side === 'L' ? -0.2 : 0.2, 0)),
    };
  }
  return rig;
}

/** The rotation that turns a bone's rest direction (in its own frame) to point along `dirWorld`, given its parent. */
function aimLocal(node, restLocal, dirWorld) {
  node.parent.getWorldQuaternion(_q); _q.invert();
  const d = dirWorld.clone().applyQuaternion(_q).normalize();
  return new THREE.Quaternion().setFromUnitVectors(restLocal, d);
}
/** The rotation that turns a hand's rest frame (direction, palm) into the asked-for frame. */
function frameLocal(node, restDir, restPalm, dirWorld, palmWorld) {
  node.parent.getWorldQuaternion(_q); _q.invert();
  const basis = (d, n) => { const x = d.clone().normalize(), z = x.clone().cross(n).normalize(), y = z.clone().cross(x); return _m2.clone().makeBasis(x, y, z); };
  const target = basis(dirWorld.clone().applyQuaternion(_q), palmWorld.clone().applyQuaternion(_q));
  const rest = basis(restDir, restPalm);
  return new THREE.Quaternion().setFromRotationMatrix(target.multiply(rest.invert()));
}

/** Moves a VRM model's arms, hands and fingers towards the tracked `body`, or back to rest; `k` is the easing. */
function poseVRMArms(rig, body, k) {
  for (const side of ['L', 'R']) {
    const r = rig[side]; if (!r) continue;
    const arm = body && body[side], tracked = !!arm && arm.vis > 0.5;
    r.upper.node.quaternion.slerp(tracked ? aimLocal(r.upper.node, r.upper.rest, arm.upper) : r.restUpper, k);
    r.upper.node.updateMatrixWorld(true);
    r.lower.node.quaternion.slerp(tracked ? aimLocal(r.lower.node, r.lower.rest, arm.lower) : r.restLower, k);
    r.lower.node.updateMatrixWorld(true);
    const hand = tracked && arm.hand;
    r.hand.node.quaternion.slerp(hand ? frameLocal(r.hand.node, r.hand.dir, r.hand.palm, hand.dir, hand.palm) : _q2.identity(), k);
    for (const f of r.fingers) {
      const bend = hand ? hand.curl[f.finger][f.joint] * (f.finger === 'thumb' ? 0.7 : 1) : 0.15; // at rest, a slight natural curl
      f.node.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(f.axis, bend), k);
    }
  }
}

export class Renderer3D {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(0.6, 2.2, 2.4); this.scene.add(key);
    this.sample = buildSampleAvatar(); this.scene.add(this.sample.root);
    this.vrm = null; this.headY = this.sample.headY;
    this.zoom = 1; this.height = 0; this.t = 0; this.wide = 0;
    this.loader = new GLTFLoader(); this.loader.register((p) => new VRMLoaderPlugin(p));
  }
  setSize(w, h, pixelRatio) {
    this.renderer.setPixelRatio(pixelRatio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  async loadVRM(arrayBuffer) {
    const gltf = await this.loader.parseAsync(arrayBuffer, '');
    const vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('This file holds no VRM avatar.');
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => { o.frustumCulled = false; });
    this.unloadVRM();
    this.vrm = vrm; this.scene.add(vrm.scene); this.sample.root.visible = false;
    vrm.update(0);
    const p = new THREE.Vector3();
    const hb = vrm.humanoid.getRawBoneNode('head');
    if (hb) { hb.getWorldPosition(p); this.headY = p.y + 0.06; } else this.headY = 1.4;
    if (vrm.lookAt) vrm.lookAt.autoUpdate = false;
    this.armRig = buildArmRig(vrm);
    return vrm;
  }
  unloadVRM() {
    if (!this.vrm) return;
    this.scene.remove(this.vrm.scene); VRMUtils.deepDispose(this.vrm.scene);
    this.vrm = null; this.sample.root.visible = true; this.headY = this.sample.headY;
  }
  frame() {
    // the face fills the picture; with arm tracking on (`wide` → 1) the camera steps back to show from the waist up
    const d = (1.15 / this.zoom) * (1 + 0.75 * this.wide), y = this.headY - 0.05 - 0.2 * this.wide - this.height * 0.5;
    this.camera.position.set(0, y + 0.02, d); this.camera.lookAt(0, y, 0);
  }
  /** `body`: the tracked arms and hands (CCNV 1.0a12), or null when arm tracking is off. */
  update(pose, expr, dt, body = null, bodyOn = false) {
    this.wide += ((bodyOn ? 1 : 0) - this.wide) * (1 - Math.exp(-dt * 4)); // frame the upper body while arms are tracked
    this.t += dt; this.frame();
    const breathe = Math.sin(this.t * 2.2) * 0.012;
    const k = 1 - Math.exp(-dt * 12); // arms ease towards their target
    if (this.vrm) this.updateVRM(pose, expr, dt, breathe, body, k); else this.updateSample(pose, expr, breathe, body, k);
  }
  updateVRM(p, expr, dt, breathe, body, k) {
    const h = this.vrm.humanoid;
    const set = (name, x, y, z) => { const n = h.getNormalizedBoneNode(name); if (n) n.rotation.set(x, y, z); };
    set('head', p.pitch * 0.6, p.yaw * 0.6, p.roll * 0.6);
    set('neck', p.pitch * 0.3, p.yaw * 0.3, p.roll * 0.3);
    set('spine', breathe + p.pitch * 0.05, p.yaw * 0.12, p.roll * 0.1);
    set('chest', breathe, 0, 0);
    // arms, hands and fingers: towards the tracked body, or to rest (CCNV 1.0a12; before, always at rest)
    if (this.armRig) { this.vrm.scene.updateMatrixWorld(true); poseVRMArms(this.armRig, body, k); }
    const em = this.vrm.expressionManager;
    if (em) {
      const happy = Math.max(expr.happy || 0, smileToHappy(p.smile));
      // VRoid's Happy already closes the eyes: blinking on top of it would squeeze them shut and distort the face
      const open = 1 - Math.min(1, happy * 1.5);
      em.setValue('blinkLeft', p.blinkL * open); em.setValue('blinkRight', p.blinkR * open);
      em.setValue('aa', p.aa); em.setValue('ih', p.ih); em.setValue('ou', p.ou); em.setValue('ee', p.ee); em.setValue('oh', p.oh);
      em.setValue('happy', happy);
      for (const e of EXPRESSIONS) if (e !== 'happy') em.setValue(e, expr[e] || 0);
    }
    if (this.vrm.lookAt) { this.vrm.lookAt.yaw = p.gazeX * 14; this.vrm.lookAt.pitch = p.gazeY * 10; }
    this.vrm.update(dt);
  }
  updateSample(p, expr, breathe, body, k) {
    const s = this.sample;
    s.head.rotation.set(p.pitch * 0.7, p.yaw * 0.7, p.roll * 0.7);
    s.neck.rotation.set(p.pitch * 0.25, p.yaw * 0.25, p.roll * 0.25);
    s.body.rotation.set(0, p.yaw * 0.1, p.roll * 0.08);
    s.body.position.y = breathe * 0.4;
    s.body.updateMatrixWorld(true);
    for (const side of ['L', 'R']) { // arms (CCNV 1.0a12): towards the tracked body, or hanging at rest
      const a = s.arms[side], arm = body && body[side], tracked = !!arm && arm.vis > 0.5;
      const restQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, (a.side) * 0.18));
      a.shoulder.quaternion.slerp(tracked ? aimLocal(a.shoulder, DOWN, arm.upper) : restQ, k);
      a.shoulder.updateMatrixWorld(true);
      a.elbow.quaternion.slerp(tracked ? aimLocal(a.elbow, DOWN, arm.lower) : _q2.identity(), k);
      const fist = tracked && arm.hand ? (arm.hand.curl.middle[0] + arm.hand.curl.middle[1]) / 3 : 0;
      a.hand.scale.setScalar(1 - 0.25 * Math.min(1, fist)); // a closed hand is a little smaller
    }
    const angry = expr.angry || 0, sad = expr.sad || 0, surprised = expr.surprised || 0, happy = Math.max(expr.happy || 0, smileToHappy(p.smile));
    const relaxed = expr.relaxed || 0;
    for (const e of s.eyes) {
      const blink = e.side < 0 ? p.blinkR : p.blinkL; // the avatar's right eye is on the viewer's left
      const close = Math.min(1, Math.max(blink, happy * 0.55, relaxed * 0.5));
      e.g.scale.set(1 + surprised * 0.15, Math.max(0.08, 1 - close * 0.92) * (1 + surprised * 0.2), 1);
      e.iris.position.set(p.gazeX * 0.008, p.gazeY * 0.008, 0.008);
      e.brow.position.y = 0.064 + p.browUp * 0.012 + surprised * 0.012 - p.browDown * 0.006 - angry * 0.006;
      e.brow.rotation.z = e.side * (angry * 0.35 - sad * 0.3);
    }
    const open = Math.min(1, p.aa + p.oh * 0.8 + p.ih * 0.5 + surprised * 0.5);
    const width = 1 + p.ee * 0.6 + happy * 0.3 - p.ou * 0.45 - p.oh * 0.2;
    s.mouth.scale.set(Math.max(0.4, width), 0.12 + open * 0.95, 0.3);
    s.mouth.visible = open > 0.06 || p.ou > 0.2;
    s.smileLine.visible = !s.mouth.visible;
    s.smileLine.scale.set(1 + happy * 0.3, sad > 0.3 || angry > 0.3 ? -0.6 : 0.4 + happy * 0.6, 1);
    for (const c of s.cheeks) c.material.opacity = 0.2 + happy * 0.5;
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
