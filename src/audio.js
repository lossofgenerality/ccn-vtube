// CCN VTube · microphone lip-sync, and voice effects (from CCNV 1.0a11)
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
    this.src = src;
    await this.buildEffects();
    this.on = true;
  }
  /** The voice-effect chain (CCNV 1.0a11): microphone → pitch shifter (AudioWorklet) → gain → a stream for
   *  recordings, and, when asked, the speakers (for OBS to capture the page's sound). Lip-sync keeps reading the
   *  untouched voice. Built once per microphone start; if the browser has no AudioWorklet, effects are off. */
  async buildEffects() {
    this.fx = null;
    try {
      await this.ctx.audioWorklet.addModule(new URL('./pitch-worklet.js', import.meta.url));
      const node = new AudioWorkletNode(this.ctx, 'ccn-pitch-shifter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const gain = this.ctx.createGain();
      const dest = this.ctx.createMediaStreamDestination();
      this.src.connect(node); node.connect(gain); gain.connect(dest);
      this.fx = { node, gain, dest, toSpeakers: false };
      this.setEffect(this.effect || { semitones: 0, robot: false });
      this.setPlayback(this.playback || false);
    } catch (e) { console.warn('Voice effects are not available in this browser', e); }
  }
  /** `semitones` −12 … +12 (0 leaves the pitch), `robot` adds a ring-modulated "robot" voice. */
  setEffect(effect) {
    this.effect = effect;
    if (!this.fx) return;
    const t = this.ctx.currentTime;
    this.fx.node.parameters.get('ratio').setValueAtTime(Math.pow(2, (effect.semitones || 0) / 12), t);
    this.fx.node.parameters.get('ring').setValueAtTime(effect.robot ? 60 : 0, t);
    this.fx.gain.gain.setValueAtTime(effect.robot ? 1.5 : 1, t); // the ring modulator halves the loudness
  }
  /** Plays the changed voice on the speakers, for OBS to capture (Browser Source with "Control audio via OBS",
   *  or an application-audio capture). Headphones are needed, or the voice feeds back. */
  setPlayback(on) {
    this.playback = on;
    if (!this.fx) return;
    if (on && !this.fx.toSpeakers) { this.fx.gain.connect(this.ctx.destination); this.fx.toSpeakers = true; }
    if (!on && this.fx.toSpeakers) { this.fx.gain.disconnect(this.ctx.destination); this.fx.toSpeakers = false; }
  }
  /** Whether an effect is on (a pitch other than 0, or the robot voice). */
  get effectOn() { return !!this.effect && ((this.effect.semitones || 0) !== 0 || !!this.effect.robot); }
  stop() {
    this.on = false; this.level = 0;
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    if (this.ctx) this.ctx.close();
    this.stream = null; this.ctx = null; this.fx = null;
  }
  /** The voice for recordings: the changed voice when an effect is on, otherwise the microphone as it is. */
  get track() {
    if (!this.stream) return null;
    if (this.fx && this.effectOn) return this.fx.dest.stream.getAudioTracks()[0];
    return this.stream.getAudioTracks()[0];
  }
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
