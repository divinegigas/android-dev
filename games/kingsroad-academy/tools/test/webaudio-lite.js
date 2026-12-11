'use strict';
// A small Web Audio for tests that run without a browser (nodom.js). It covers what audio.js and music.js use:
// oscillators, buffer sources, gains, biquad filters, a convolver, a delay, and AudioParam automation
// (set, linear and exponential ramps, cancel, and modulation from another node).
// OfflineAudioContext really renders (mono, 128-sample blocks), so music tests can measure loudness and peaks.
// The live AudioContext keeps time with the test clock and renders nothing: its params still answer `.value`.

const BLOCK = 128;

class Param {
  constructor(ctx, v) { this.ctx = ctx; this.v = v; this.ev = []; this.mods = []; }
  get value() { return this.at(this.ctx.currentTime); }
  set value(v) { this.v = v; this.ev = this.ev.filter(e => e.t > this.ctx.currentTime); }
  push(e) { this.ev.push(e); this.ev.sort((a, b) => a.t - b.t); return this; }
  setValueAtTime(v, t) { return this.push({ k: 'set', v, t }); }
  linearRampToValueAtTime(v, t) { return this.push({ k: 'lin', v, t }); }
  exponentialRampToValueAtTime(v, t) { return this.push({ k: 'exp', v, t }); }
  setTargetAtTime(v, t, tc) { return this.push({ k: 'target', v, t, tc }); }
  cancelScheduledValues(t) { this.ev = this.ev.filter(e => e.t < t); return this; }
  /** The value at time t (no modulation). */
  at(t) {
    const ev = this.ev;
    if (!ev.length) return this.v;
    let i = -1;
    while (i + 1 < ev.length && ev[i + 1].t <= t) i++;
    const prev = i >= 0 ? ev[i] : null, next = ev[i + 1];
    let pv = this.v, pt = 0;
    if (prev) {
      // the value an event leaves behind
      if (prev.k === 'target') { pv = (i > 0 ? this.endOf(i - 1) : this.v); pv = prev.v + (pv - prev.v) * Math.exp(-(t - prev.t) / prev.tc); if (!next || next.k === 'set' || next.k === 'target') return pv; }
      else pv = prev.v;
      pt = prev.t;
    }
    if (next && (next.k === 'lin' || next.k === 'exp')) {
      const f = (t - pt) / Math.max(1e-9, next.t - pt);
      if (next.k === 'lin') return pv + (next.v - pv) * f;
      if (pv > 0 && next.v > 0) return pv * Math.pow(next.v / pv, f);
      return pv;
    }
    return pv;
  }
  endOf(i) { const e = this.ev[i]; return e.k === 'target' ? e.v : e.v; }
  /** Per-sample values for a block starting at sample n0 (modulation added). */
  block(n0, out) {
    const R = this.ctx.sampleRate;
    if (!this.ev.length && !this.mods.length) { out.fill(this.v); return out; }
    if (!this.ev.length) out.fill(this.v);
    else for (let i = 0; i < BLOCK; i++) out[i] = this.at((n0 + i) / R);
    for (const m of this.mods) { const b = m.pull(n0); if (b) for (let i = 0; i < BLOCK; i++) out[i] += b[i]; }
    return out;
  }
  /** One value for the block (k-rate). */
  k(n0) {
    let v = this.at(n0 / this.ctx.sampleRate);
    for (const m of this.mods) { const b = m.pull(n0); if (b) v += b[0]; }
    return v;
  }
}

class Node {
  constructor(ctx) { this.ctx = ctx; this.ins = []; this.memo = -1; this.buf = new Float32Array(BLOCK); this.done = false; }
  connect(d) {
    if (this.ctx.live) return d;
    if (d instanceof Param) d.mods.push(this); else d.ins.push(this);
    return d;
  }
  disconnect() { this.done = true; }
  /** Sum of the inputs for the block, or null when all are silent. */
  input(n0) {
    let out = null, alive = false;
    for (let i = 0; i < this.ins.length; i++) {
      const s = this.ins[i];
      if (s.done) { this.ins.splice(i--, 1); continue; }
      alive = true;
      const b = s.pull(n0);
      if (!b) continue;
      if (!out) { out = this.ctx.scratch(); out.set(b); } else for (let k = 0; k < BLOCK; k++) out[k] += b[k];
    }
    this.alive = alive;
    return out;
  }
  pull(n0) {
    if (this.memo === n0) return this.out;
    this.memo = n0;
    this.out = this.process(n0);
    return this.out;
  }
}

class Gain extends Node {
  constructor(ctx) { super(ctx); this.gain = new Param(ctx, 1); this.g = new Float32Array(BLOCK); }
  process(n0) {
    const x = this.input(n0);
    if (!x) { if (!this.alive && !this.keep) this.done = true; return null; }
    this.gain.block(n0, this.g);
    for (let i = 0; i < BLOCK; i++) this.buf[i] = x[i] * this.g[i];
    return this.buf;
  }
}

class Osc extends Node {
  constructor(ctx) { super(ctx); this.type = 'sine'; this.frequency = new Param(ctx, 440); this.detune = new Param(ctx, 0); this.ph = 0; this.t0 = Infinity; this.t1 = Infinity; this.f = new Float32Array(BLOCK); this.d = new Float32Array(BLOCK); }
  start(t = 0) { this.t0 = t; }
  stop(t = 0) { this.t1 = t; }
  process(n0) {
    const R = this.ctx.sampleRate, a = this.t0 * R, b = this.t1 * R;
    if (n0 + BLOCK <= a) return null;
    if (n0 >= b) { this.done = true; return null; }
    this.frequency.block(n0, this.f); this.detune.block(n0, this.d);
    for (let i = 0; i < BLOCK; i++) {
      const n = n0 + i;
      if (n < a || n >= b) { this.buf[i] = 0; continue; }
      const p = this.ph;
      let v;
      switch (this.type) {
        case 'square': v = p < 0.5 ? 1 : -1; break;
        case 'sawtooth': v = 2 * p - 1; break;
        case 'triangle': v = p < 0.5 ? 4 * p - 1 : 3 - 4 * p; break;
        default: v = Math.sin(2 * Math.PI * p);
      }
      this.buf[i] = v;
      this.ph = (p + this.f[i] * Math.pow(2, this.d[i] / 1200) / R) % 1;
    }
    return this.buf;
  }
}

class BufSrc extends Node {
  constructor(ctx) { super(ctx); this.buffer = null; this.loop = false; this.t0 = Infinity; this.t1 = Infinity; this.off = 0; this.playbackRate = new Param(ctx, 1); }
  start(t = 0, off = 0, dur) { this.t0 = t; this.off = off; if (dur !== undefined) this.t1 = Math.min(this.t1, t + dur); }
  stop(t = 0) { this.t1 = Math.min(this.t1, t); }
  process(n0) {
    const R = this.ctx.sampleRate, a = Math.round(this.t0 * R), b = this.t1 * R;
    if (!this.buffer || n0 + BLOCK <= a) return null;
    const d = this.buffer.mixed(), L = d.length, o = Math.round(this.off * this.buffer.sampleRate);
    if (n0 >= b || (!this.loop && n0 - a + o >= L)) { this.done = true; return null; }
    for (let i = 0; i < BLOCK; i++) {
      const n = n0 + i;
      if (n < a || n >= b) { this.buf[i] = 0; continue; }
      let j = n - a + o;
      if (this.loop) j %= L; else if (j >= L) { this.buf[i] = 0; continue; }
      this.buf[i] = d[j];
    }
    return this.buf;
  }
}

class Biquad extends Node {
  constructor(ctx) { super(ctx); this.type = 'lowpass'; this.frequency = new Param(ctx, 350); this.Q = new Param(ctx, 1); this.gain = new Param(ctx, 0); this.detune = new Param(ctx, 0); this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  coef(n0) {
    const R = this.ctx.sampleRate, f = Math.min(R / 2 * 0.999, Math.max(10, this.frequency.k(n0))), q = this.Q.k(n0);
    const w = 2 * Math.PI * f / R, cw = Math.cos(w), sw = Math.sin(w);
    let b0, b1, b2, a0, a1, a2;
    if (this.type === 'lowpass' || this.type === 'highpass') {
      const alpha = sw / (2 * Math.pow(10, q / 20)); // Web Audio's Q is in dB for these
      a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
      if (this.type === 'lowpass') { b1 = 1 - cw; b0 = b2 = b1 / 2; } else { b1 = -(1 + cw); b0 = b2 = (1 + cw) / 2; }
    } else { // bandpass
      const alpha = sw / (2 * Math.max(1e-4, q));
      b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
    }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  process(n0) {
    const x = this.input(n0);
    if (!x && Math.abs(this.y1) + Math.abs(this.y2) + Math.abs(this.x1) + Math.abs(this.x2) < 1e-7) {
      this.x1 = this.x2 = this.y1 = this.y2 = 0;
      if (!this.alive) this.done = true;
      return null;
    }
    const [b0, b1, b2, a1, a2] = this.coef(n0);
    for (let i = 0; i < BLOCK; i++) {
      const xi = x ? x[i] : 0, y = b0 * xi + b1 * this.x1 + b2 * this.x2 - a1 * this.y1 - a2 * this.y2;
      this.x2 = this.x1; this.x1 = xi; this.y2 = this.y1; this.y1 = y; this.buf[i] = y;
    }
    return this.buf;
  }
}

class Delay extends Node {
  constructor(ctx, max = 1) { super(ctx); this.delayTime = new Param(ctx, 0); this.size = Math.ceil(max * ctx.sampleRate) + BLOCK * 2; this.ring = new Float32Array(this.size); this.energy = 0; this.keep = true; }
  // the output only reads the past, so feedback loops work: the input is written after the block (ctx.after)
  process(n0) {
    if (!this.ctx.afterSet.has(this)) { this.ctx.afterSet.add(this); this.ctx.after.push(this); }
    const d = Math.max(BLOCK, Math.round(this.delayTime.k(n0) * this.ctx.sampleRate));
    let e = 0;
    for (let i = 0; i < BLOCK; i++) { const v = this.ring[(n0 + i - d + this.size * 4) % this.size]; this.buf[i] = v; e += Math.abs(v); }
    return e > 1e-7 ? this.buf : null;
  }
  write(n0) {
    const x = this.input(n0);
    for (let i = 0; i < BLOCK; i++) this.ring[(n0 + i) % this.size] = x ? x[i] : 0;
  }
}

// FFT for the convolver (radix 2, in place)
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j], k = i + j + len / 2;
        const vr = re[k] * cr - im[k] * ci, vi = re[k] * ci + im[k] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi; re[k] = ur - vr; im[k] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

class Convolver extends Node {
  constructor(ctx) { super(ctx); this.normalize = true; this.parts = null; this.keep = true; }
  set buffer(b) {
    this._b = b;
    const R = this.ctx.sampleRate, chans = [];
    for (let c = 0; c < b.numberOfChannels; c++) chans.push(b.getChannelData(c));
    // Web Audio's normalisation (the spec's calculateNormalizationScale)
    let scale = 1;
    if (this.normalize) {
      let p = 0; for (const d of chans) for (let i = 0; i < d.length; i++) p += d[i] * d[i];
      p = Math.sqrt(p / (chans.length * b.length));
      scale = (p < 0.000125 ? 1 / 0.000125 : 1 / p) * 0.00125 * (44100 / R);
    }
    // a stereo impulse on a mono input, heard on a mono output: the average of the channels
    const ir = new Float32Array(b.length);
    for (const d of chans) for (let i = 0; i < d.length; i++) ir[i] += d[i] * scale / chans.length;
    const N = BLOCK * 2, P = Math.ceil(ir.length / BLOCK);
    this.parts = [];
    for (let p = 0; p < P; p++) {
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < BLOCK && p * BLOCK + i < ir.length; i++) re[i] = ir[p * BLOCK + i];
      fft(re, im, false); this.parts.push([re, im]);
    }
    this.hist = []; // spectra of recent input blocks, newest first
    this.tail = new Float64Array(BLOCK);
    this.quiet = 0;
  }
  get buffer() { return this._b; }
  process(n0) {
    if (!this.parts) return null;
    const x = this.input(n0), N = BLOCK * 2;
    if (!x) { this.quiet++; if (this.quiet > this.parts.length + 1) { this.hist.length = 0; if (!this.alive) this.done = true; return null; } }
    else this.quiet = 0;
    const re = new Float64Array(N), im = new Float64Array(N);
    if (x) for (let i = 0; i < BLOCK; i++) re[i] = x[i];
    fft(re, im, false);
    this.hist.unshift(x ? [re, im] : null);
    if (this.hist.length > this.parts.length) this.hist.length = this.parts.length;
    const ar = new Float64Array(N), ai = new Float64Array(N);
    for (let p = 0; p < this.hist.length; p++) {
      const h = this.hist[p]; if (!h) continue;
      const [hr, hi] = h, [kr, ki] = this.parts[p];
      for (let i = 0; i < N; i++) { ar[i] += hr[i] * kr[i] - hi[i] * ki[i]; ai[i] += hr[i] * ki[i] + hi[i] * kr[i]; }
    }
    fft(ar, ai, true);
    for (let i = 0; i < BLOCK; i++) { this.buf[i] = ar[i] + this.tail[i]; this.tail[i] = ar[i + BLOCK]; }
    return this.buf;
  }
}

class Pass extends Node { // a compressor or anything else: passes sound through
  constructor(ctx) { super(ctx); this.keep = true; for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) this[k] = new Param(ctx, 0); }
  process(n0) { const x = this.input(n0); if (!x) return null; this.buf.set(x); return this.buf; }
}

class Buffer_ {
  constructor(ch, len, rate) { this.numberOfChannels = ch; this.length = len; this.sampleRate = rate; this.data = []; for (let c = 0; c < ch; c++) this.data.push(new Float32Array(len)); this.duration = len / rate; }
  getChannelData(c) { this._mix = null; return this.data[c]; }
  mixed() {
    if (this.numberOfChannels === 1) return this.data[0];
    if (!this._mix) { this._mix = new Float32Array(this.length); for (const d of this.data) for (let i = 0; i < this.length; i++) this._mix[i] += d[i] / this.numberOfChannels; }
    return this._mix;
  }
}

class Ctx {
  constructor(rate = 44100) {
    this.sampleRate = rate; this._t = 0; this.state = 'running';
    this.destination = new Pass(this); this.destination.maxChannelCount = 2;
    this.after = []; this.afterSet = new Set(); this.pool = []; this.pi = 0;
    this.listener = {};
  }
  get currentTime() { return this._t; }
  scratch() { if (this.pi >= this.pool.length) this.pool.push(new Float32Array(BLOCK)); return this.pool[this.pi++]; }
  createGain() { return new Gain(this); }
  createOscillator() { return new Osc(this); }
  createBufferSource() { return new BufSrc(this); }
  createBiquadFilter() { return new Biquad(this); }
  createDelay(max) { return new Delay(this, max); }
  createConvolver() { return new Convolver(this); }
  createDynamicsCompressor() { return new Pass(this); }
  createBuffer(ch, len, rate) { return new Buffer_(ch, len, rate); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}

class OfflineCtx extends Ctx {
  constructor(ch, len, rate) {
    if (typeof ch === 'object') ({ numberOfChannels: ch, length: len, sampleRate: rate } = ch);
    super(rate); this.length = len; this.state = 'suspended';
  }
  startRendering() {
    const out = new Buffer_(1, this.length, this.sampleRate), d = out.data[0];
    for (let n0 = 0; n0 < this.length; n0 += BLOCK) {
      this._t = n0 / this.sampleRate; this.pi = 0;
      const b = this.destination.pull(n0);
      if (b) for (let i = 0; i < BLOCK && n0 + i < this.length; i++) d[n0 + i] = b[i];
      for (const dl of this.after) dl.write(n0);
    }
    this.state = 'closed';
    return Promise.resolve(out);
  }
}

/** A live context: time follows `clock()` (ms); nothing is rendered or kept, but params answer `.value`. */
function liveContext(clock) {
  const c = new Ctx(44100), t0 = clock();
  c.live = true;
  Object.defineProperty(c, 'currentTime', { get: () => (c.state === 'running' ? (clock() - t0) / 1000 : c._paused || 0) });
  return c;
}

module.exports = { OfflineCtx, liveContext };
