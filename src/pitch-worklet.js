// CCN VTube · voice effects: a real-time pitch shifter and a "robot" ring modulator (an AudioWorklet)
// © Computational Classnotes · CC BY-NC-SA 4.0
//
// The pitch shifter reads the voice back from a ring buffer through two "grains": two read heads, each moving
// through the buffer at the pitch ratio (faster than the writing to raise the voice, slower to lower it), each
// faded in and out with a sin² window over a grain of 40 ms, the two half a grain apart so that the fades always
// add up to one. When a head finishes its grain it starts again elsewhere in the buffer; it chooses where by
// matching the waveform to the other head's (the start whose next 6 ms correlate best with what the other head
// is about to play), so that the two heads stay in phase and do not cancel each other: the voice keeps its
// loudness and its pitch, without a warble (a simple form of WSOLA).
// Parameters: `ratio` (the pitch ratio, 2^(semitones/12); 1 leaves the voice as it is) and `ring` (the robot
// voice's frequency in Hz; 0 is off).

class CCNPitchShifter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'ratio', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' },
      { name: 'ring', defaultValue: 0, minValue: 0, maxValue: 400, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    this.G = Math.round(sampleRate * 0.04);   // the grain: 40 ms
    this.S = Math.round(sampleRate * 0.012);  // how far a new grain may move to match the other: 12 ms
    this.M = Math.round(sampleRate * 0.006);  // how much is compared: 6 ms
    this.L = this.G * 4 + this.S * 2 + this.M * 4;
    this.buf = new Float32Array(this.L);
    this.w = 0; this.ringPhase = 0;
    this.heads = [{ d: 0, age: 0 }, { d: 0, age: this.G / 2 }]; // d: the delay behind the writer, in samples
    this.started = false;
  }
  at(delay) { // the buffer, `delay` samples behind the writer, with linear interpolation
    const L = this.L; let pos = this.w - delay; pos = ((pos % L) + L) % L;
    const i = Math.floor(pos), f = pos - i;
    return this.buf[i] * (1 - f) + this.buf[(i + 1) % L] * f;
  }
  /** Where a head should start its new grain: the nominal start, moved by up to S to match the other head. */
  restart(head, other, ratio) {
    const G = this.G, S = this.S, M = this.M;
    // the delay must stay behind the writer for the whole grain (a head moving faster than the writer catches up),
    // and far enough behind for the comparison, which looks M samples ahead at the ratio
    const base = (ratio > 1 ? (ratio - 1) * G : 0) + 2 * M + 2;
    let best = 0, bestScore = -Infinity;
    for (let o = 0; o <= S; o += 2) {
      let sc = 0;
      for (let j = 0; j < M; j += 3) sc += this.at(base + o - j * (ratio - 1) - j) * this.at(other.d - j * (ratio - 1) - j);
      if (sc > bestScore) { bestScore = sc; best = o; }
    }
    head.d = base + best; head.age = 0;
  }
  process(inputs, outputs, params) {
    const input = inputs[0], output = outputs[0];
    if (!output || !output.length) return true;
    const out = output[0], inp = input && input[0];
    const ratio = params.ratio[0], ring = params.ring[0], G = this.G, ringStep = ring / sampleRate;
    if (!this.started) { this.heads[0].d = 2 * this.M + this.S + G; this.heads[1].d = 2 * this.M + this.S + G / 2; this.started = true; }
    for (let i = 0; i < out.length; i++) {
      this.buf[this.w] = inp ? inp[i] : 0;
      let y;
      if (Math.abs(ratio - 1) < 1e-4) y = inp ? inp[i] : 0;
      else {
        y = 0;
        for (let h = 0; h < 2; h++) {
          const hd = this.heads[h];
          if (hd.age >= G) this.restart(hd, this.heads[1 - h], ratio);
          y += this.at(hd.d) * Math.sin(Math.PI * hd.age / G) ** 2;
          hd.d += 1 - ratio; // a head reading at the ratio drifts against the writer by (1 − ratio) a sample
          if (hd.d < 1) hd.d = 1; else if (hd.d > this.L - 2) hd.d = this.L - 2;
          hd.age++;
        }
      }
      if (ring > 0) { y *= Math.sin(2 * Math.PI * this.ringPhase); this.ringPhase += ringStep; if (this.ringPhase >= 1) this.ringPhase -= 1; }
      out[i] = y;
      this.w = (this.w + 1) % this.L;
    }
    for (let c = 1; c < output.length; c++) output[c].set(out);
    return true;
  }
}
registerProcessor('ccn-pitch-shifter', CCNPitchShifter);
