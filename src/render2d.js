// CCN VTube · 2D renderer: the built-in drawn character, or a layered rig from the user's own artwork
// © Computational Classnotes · CC BY-NC-SA 4.0
import { smileToHappy } from './tracker.js';

export const LAYERS = ['base', 'eyesOpen', 'eyesClosed', 'mouthClosed', 'mouthHalf', 'mouthOpen'];

export class Renderer2D {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.source = 'builtin'; this.layers = {}; this.zoom = 1; this.height = 0; this.t = 0; this.bounce = 0;
  }
  setSize(w, h, pixelRatio) { this.canvas.width = Math.round(w * pixelRatio); this.canvas.height = Math.round(h * pixelRatio); }
  setLayer(name, bitmap) { if (bitmap) this.layers[name] = bitmap; else delete this.layers[name]; }
  get hasLayers() { return !!this.layers.base; }
  /** `body`: the tracked arms (CCNV 1.0a12), or null when arm tracking is off (then no arms are drawn, as before). */
  update(pose, expr, dt, body = null, bodyOn = false) { this.t += dt; this.pose = pose; this.expr = expr; this.bodyOn = bodyOn;
    // each arm's two segments as 2D directions (screen y down), eased; when an arm is not seen, it hangs
    const k = 1 - Math.exp(-dt * 12);
    this.arms = this.arms || { L: { up: [0.25, 1], lo: [0.1, 1] }, R: { up: [-0.25, 1], lo: [-0.1, 1] } };
    for (const side of ['L', 'R']) {
      const a = body && body[side], seen = !!a && a.vis > 0.5, sgn = side === 'L' ? 1 : -1;
      const tu = seen ? [a.upper.x, -a.upper.y] : [0.25 * sgn, 1], tl = seen ? [a.lower.x, -a.lower.y] : [0.1 * sgn, 1];
      const m = this.arms[side];
      for (let i = 0; i < 2; i++) { m.up[i] += (tu[i] - m.up[i]) * k; m.lo[i] += (tl[i] - m.lo[i]) * k; }
      m.fist = seen && a.hand ? Math.min(1, (a.hand.curl.middle[0] + a.hand.curl.middle[1]) / 2) : 0;
    }
    const talk = Math.max(pose.aa, pose.oh, pose.ih);
    this.bounce += ((talk > 0.25 ? 1 : 0) - this.bounce) * (1 - Math.exp(-dt * 10)); }
  render() {
    const { ctx, canvas } = this; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!this.pose) return;
    if (this.source === 'layers' && this.hasLayers) this.drawLayers(); else this.drawBuiltin();
  }

  drawLayers() {
    const { ctx, canvas, pose: p, layers: L } = this;
    const base = L.base, s = Math.min(canvas.width / base.width, canvas.height / base.height) * 0.95 * this.zoom;
    const w = base.width * s, h = base.height * s;
    const breathe = Math.sin(this.t * 2.2) * 0.006;
    const cx = canvas.width / 2 + p.yaw * w * 0.06, cy = canvas.height - h / 2 - (this.height * canvas.height * 0.5)
      + p.pitch * h * 0.04 - this.bounce * h * 0.015 + canvas.height * 0.02;
    ctx.save(); ctx.translate(cx, cy + h * 0.45); ctx.rotate(p.roll * 0.5); ctx.scale(1 - Math.abs(p.yaw) * 0.04, 1 + breathe); ctx.translate(0, -h * 0.45);
    const draw = (img) => img && ctx.drawImage(img, -w / 2, -h / 2, w, h);
    draw(base);
    const blink = Math.max(p.blinkL, p.blinkR, (this.expr.happy || 0) * 0.7);
    draw(blink > 0.5 && L.eyesClosed ? L.eyesClosed : L.eyesOpen);
    const open = Math.max(p.aa, p.oh, p.ih * 0.7, p.ou * 0.5);
    let m = L.mouthClosed;
    if (open > 0.45 && L.mouthOpen) m = L.mouthOpen;
    else if (open > 0.15) m = L.mouthHalf || L.mouthOpen || L.mouthClosed;
    draw(m);
    ctx.restore();
  }

  /** The built-in character's arms, in the body's frame: from each shoulder, an upper arm and a forearm drawn as
   *  thick rounded sleeves, foreshortened as they point towards or away from the viewer, and a hand. */
  drawArms(S) {
    const { ctx } = this;
    for (const side of ['L', 'R']) {
      const m = this.arms[side], sx = (side === 'L' ? 82 : -82) * S, sy = 22 * S;
      const ex = sx + m.up[0] * 72 * S, ey = sy + m.up[1] * 72 * S, wx = ex + m.lo[0] * 66 * S, wy = ey + m.lo[1] * 66 * S;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2c3170'; ctx.lineWidth = 30 * S;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(wx, wy); ctx.stroke();
      ctx.fillStyle = '#ffe3d3'; ctx.beginPath(); ctx.arc(wx, wy, (15 - 4 * m.fist) * S, 0, Math.PI * 2); ctx.fill();
    }
  }

  /** An original CCN character, drawn with paths; parallax gives a sense of depth when the head turns. */
  drawBuiltin() {
    const { ctx, canvas, pose: p, expr } = this;
    this.wide = (this.wide || 0) + ((this.bodyOn ? 1 : 0) - (this.wide || 0)) * 0.08; // smaller, to show the arms
    const S = Math.min(canvas.width, canvas.height) / 420 * this.zoom * (1 - 0.3 * this.wide);
    const cx = canvas.width / 2, base = canvas.height * (0.62 - 0.1 * this.wide - this.height * 0.5);
    const breathe = Math.sin(this.t * 2.2) * 2 * S;
    const happy = Math.max(expr.happy || 0, smileToHappy(p.smile)), angry = expr.angry || 0, sad = expr.sad || 0;
    const surprised = expr.surprised || 0, relaxed = expr.relaxed || 0;
    const tx = p.yaw * 26 * S, ty = p.pitch * 22 * S;

    // body
    ctx.save(); ctx.translate(cx + tx * 0.25, base + 108 * S + breathe); ctx.rotate(p.roll * 0.15);
    ctx.fillStyle = '#34397a';
    ctx.beginPath(); ctx.moveTo(-120 * S, 160 * S); ctx.bezierCurveTo(-118 * S, 40 * S, -80 * S, -10 * S, 0, -12 * S);
    ctx.bezierCurveTo(80 * S, -10 * S, 118 * S, 40 * S, 120 * S, 160 * S); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.ellipse(0, -8 * S, 34 * S, 12 * S, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(40 * S, 50 * S, 10 * S, 0, Math.PI * 2); ctx.fill();
    if (this.bodyOn) this.drawArms(S); // arms (CCNV 1.0a12): over the body, under the head
    ctx.restore();

    // head
    ctx.save(); ctx.translate(cx + tx, base + ty - this.bounce * 4 * S); ctx.rotate(p.roll * 0.8);
    const back = -0.5, front = 1; // parallax depths
    // hair behind
    ctx.fillStyle = '#3b3a8a';
    ctx.beginPath(); ctx.ellipse(tx * back * 0.3, 10 * S, 112 * S, 118 * S, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-108 * S + tx * back * 0.3, 10 * S, 216 * S, 80 * S);
    // face
    ctx.fillStyle = '#ffe3d3';
    ctx.beginPath(); ctx.ellipse(tx * 0.15, 8 * S, 92 * S, 96 * S, 0, 0, Math.PI * 2); ctx.fill();
    const fx = tx * 0.35 * front, fy = ty * 0.2;
    // cheeks
    ctx.fillStyle = `rgba(255,143,166,${0.25 + happy * 0.45})`;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + sd * 56 * S, fy + 38 * S, 16 * S, 10 * S, 0, 0, Math.PI * 2); ctx.fill(); }
    // eyes
    for (const sd of [-1, 1]) {
      const blink = sd < 0 ? p.blinkR : p.blinkL;
      const close = Math.min(1, Math.max(blink, happy * 0.55, relaxed * 0.5));
      const ex = fx + sd * 36 * S, ey = fy + 6 * S, rw = 17 * S * (1 + surprised * 0.15), rh = 23 * S * (1 + surprised * 0.2);
      const open = Math.max(0.07, 1 - close);
      if (open > 0.15) {
        ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, rw, rh * open, 0, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = '#fff'; ctx.fillRect(ex - rw, ey - rh, rw * 2, rh * 2);
        const ix = ex + p.gazeX * 6 * S, iy = ey - p.gazeY * 6 * S;
        ctx.fillStyle = '#2f5fd0'; ctx.beginPath(); ctx.ellipse(ix, iy, 12 * S, 16 * S, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#141433'; ctx.beginPath(); ctx.ellipse(ix, iy, 6 * S, 8 * S, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ix + 4 * S, iy - 6 * S, 3.5 * S, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#24224f'; ctx.lineWidth = 4 * S; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.ellipse(ex, ey, rw, rh * open, 0, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      } else { // closed: a gentle arc (smiling eyes when happy)
        ctx.strokeStyle = '#24224f'; ctx.lineWidth = 4 * S; ctx.lineCap = 'round'; ctx.beginPath();
        if (happy > 0.3) ctx.arc(ex, ey + 6 * S, 13 * S, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(ex, ey - 6 * S, 13 * S, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
      // brows
      const by = ey - 34 * S - p.browUp * 7 * S - surprised * 7 * S + p.browDown * 4 * S + angry * 3 * S;
      const tilt = -sd * (angry * 0.35 - sad * 0.3); // angry: inner ends down; sad: inner ends up (canvas turns clockwise)
      ctx.save(); ctx.translate(ex, by); ctx.rotate(tilt); ctx.strokeStyle = '#2e2d70'; ctx.lineWidth = 5 * S;
      ctx.beginPath(); ctx.moveTo(-12 * S, 0); ctx.lineTo(12 * S, 0); ctx.stroke(); ctx.restore();
    }
    // mouth
    const open = Math.min(1, p.aa + p.oh * 0.8 + p.ih * 0.5 + surprised * 0.5);
    const mw = (14 + p.ee * 9 + happy * 5 - p.ou * 6 - p.oh * 3) * S, mx = fx, my = fy + 52 * S;
    if (open > 0.06 || p.ou > 0.2) {
      ctx.fillStyle = '#9a2f45'; ctx.beginPath(); ctx.ellipse(mx, my, Math.max(5 * S, mw), (3 + open * 15) * S, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8fa6'; ctx.beginPath(); ctx.ellipse(mx, my + (open * 8) * S, Math.max(3 * S, mw * 0.55), (1 + open * 5) * S, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#7a2236'; ctx.lineWidth = 3.5 * S; ctx.lineCap = 'round'; ctx.beginPath();
      if (sad > 0.3 || angry > 0.3) ctx.arc(mx, my + 10 * S, mw, Math.PI * 1.2, Math.PI * 1.8); else ctx.arc(mx, my - 6 * S, mw, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
    // fringe in front
    ctx.fillStyle = '#3b3a8a'; const hx = tx * 0.45;
    ctx.beginPath(); ctx.moveTo(-100 * S + hx, -8 * S);
    ctx.bezierCurveTo(-98 * S + hx, -110 * S, 98 * S + hx, -110 * S, 100 * S + hx, -8 * S);
    for (let i = 0; i <= 6; i++) { const x = (100 - i * 33.3) * S + hx; ctx.quadraticCurveTo(x - 8 * S, -28 * S, x - 16.6 * S, -46 * S + (i % 2) * 10 * S); }
    ctx.closePath(); ctx.fill();
    // star hair-clip
    ctx.save(); ctx.translate(62 * S + hx, -62 * S); ctx.rotate(0.3); ctx.fillStyle = '#ffcf4a'; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = (i % 2 ? 7 : 17) * S, a = -Math.PI / 2 + i * Math.PI / 5; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.restore();
  }
}
