// CCN VTube · microphone lip-sync
// © Computational Classnotes · CC BY-NC-SA 4.0

/** Reads the microphone level and a rough vowel colour (bright "ee" / dark "ou") from the spectrum. */
export class MicLipSync {
  constructor() { this.ctx = null; this.stream = null; this.an = null; this.level = 0; this.bright = 0.5; this.gain = 2.5; this.on = false; }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = 0.5;
    src.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize); this.freq = new Uint8Array(this.an.frequencyBinCount);
    this.on = true;
  }
  stop() {
    this.on = false; this.level = 0;
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    if (this.ctx) this.ctx.close();
    this.stream = null; this.ctx = null;
  }
  get track() { return this.stream ? this.stream.getAudioTracks()[0] : null; }
  update(dt) {
    if (!this.on || !this.an) return 0;
    this.an.getFloatTimeDomainData(this.buf);
    let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / this.buf.length);
    const gate = 0.012; // quiet room noise stays shut
    const target = Math.min(1, Math.max(0, (rms - gate) * this.gain * 9));
    const k = target > this.level ? 1 - Math.exp(-dt * 40) : 1 - Math.exp(-dt * 14); // open fast, close a little slower
    this.level += (target - this.level) * k;
    // spectral centroid between ~200 Hz and ~4 kHz → 0 (dark) … 1 (bright)
    this.an.getByteFrequencyData(this.freq);
    const hz = this.ctx.sampleRate / this.an.fftSize; let num = 0, den = 0;
    for (let i = Math.floor(200 / hz); i < Math.floor(4000 / hz); i++) { num += i * hz * this.freq[i]; den += this.freq[i]; }
    if (den > 0) { const c = num / den; this.bright += (Math.min(1, Math.max(0, (c - 700) / 1800)) - this.bright) * 0.2; }
    return this.level;
  }
}
