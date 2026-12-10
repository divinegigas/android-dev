'use strict';
// Kingsroad Academy: every sound, synthesized in code (no audio files).
// Rendered once into buffers on the first tap (browsers only allow sound after a user gesture).

const AUDIO = { ctx: null, master: null, bufs: {}, ready: false };

function audioUnlock() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  AUDIO.ctx = ctx;
  AUDIO.master = ctx.createGain();
  AUDIO.master.gain.value = 0.75;
  const comp = ctx.createDynamicsCompressor(); // keeps stacked sounds from clipping
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6;
  AUDIO.master.connect(comp); comp.connect(ctx.destination);
  buildSounds();
  AUDIO.ready = true;
  if (typeof musicApply === 'function') musicApply();
}

function sfx(name, gain = 1, delay = 0) {
  if (!SAVE.sound || !AUDIO.ready) return;
  const buf = AUDIO.bufs[name];
  if (!buf) return;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = buf;
  const g = AUDIO.ctx.createGain();
  g.gain.value = gain;
  src.connect(g); g.connect(AUDIO.master);
  src.start(AUDIO.ctx.currentTime + delay);
  if ((name === 'fanfare' || name === 'drawChord') && typeof musicDuck === 'function') musicDuck(name === 'fanfare' ? 3.5 : 2);
}

function buzz(pattern) {
  if (!SAVE.vibe || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not supported */ }
}

// ---------------------------------------------------------------- sound design
function buildSounds() {
  const R = AUDIO.ctx.sampleRate, B = AUDIO.bufs;
  const make = (sec, fn) => {
    const n = Math.floor(sec * R), b = AUDIO.ctx.createBuffer(1, n, R);
    fn(b.getChannelData(0), R);
    return b;
  };
  const rnd = () => Math.random() * 2 - 1;

  // a wooden piece set down on a wooden board: a short knock with a hollow body
  const knock = (pitch, weight, len = 0.14) => make(len, (d, r) => {
    let bp1 = 0, bp2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const body = Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t * 45) + 0.5 * Math.sin(2 * Math.PI * pitch * 2.31 * t) * Math.exp(-t * 70);
      // band-limited click for the contact
      bp1 += 0.45 * (rnd() - bp1); bp2 += 0.45 * (bp1 - bp2);
      const click = (bp1 - bp2) * Math.exp(-t * 260);
      d[i] = (body * 0.55 * weight + click * 0.9) * Math.min(1, t * 3000);
    }
  });
  B.move = knock(420, 1);
  B.capture = make(0.22, (d, r) => { // two knocks: the taker lands, the taken piece is knocked over
    const a = knock(380, 1.3).getChannelData(0), b2 = knock(250, 1).getChannelData(0), off = Math.floor(0.045 * r);
    for (let i = 0; i < d.length; i++) d[i] = (a[i] || 0) + 0.7 * (b2[i - off] || 0);
  });
  B.castle = make(0.26, (d, r) => {
    const a = knock(440, 1).getChannelData(0), b2 = knock(360, 1).getChannelData(0), off = Math.floor(0.11 * r);
    for (let i = 0; i < d.length; i++) d[i] = (a[i] || 0) + (b2[i - off] || 0);
  });
  B.tick = make(0.04, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = Math.sin(2 * Math.PI * 1800 * t) * 0.18 * Math.exp(-t * 160); } });
  B.click = make(0.06, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = (Math.sin(2 * Math.PI * 900 * t) * 0.25 + rnd() * 0.05) * Math.exp(-t * 90); } });
  // a blade slash for menu wipes: bright noise sweeping down fast, then a snap
  B.slash = make(0.22, (d, r) => { let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / r, k = Math.exp(-t * 16); const cut = 0.05 + 0.6 * Math.exp(-t * 20); lp += cut * (rnd() - lp); d[i] = (rnd() - lp) * 0.32 * k + (t < 0.012 ? Math.sin(2 * Math.PI * 2400 * t) * 0.3 * (1 - t / 0.012) : 0); } });
  B.nope = make(0.16, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = Math.sin(2 * Math.PI * (140 - 40 * t) * t) * 0.35 * Math.exp(-t * 22); } });

  // a bell: inharmonic partials, long ring
  const bell = (f, len, gain) => (d, r, off = 0) => {
    const P = [[1, 1, 2.4], [2.0, 0.55, 3.5], [2.76, 0.4, 4.5], [5.4, 0.2, 7], [8.9, 0.08, 10]];
    for (let i = off; i < d.length; i++) {
      const t = (i - off) / r; let v = 0;
      for (const [m, a, k] of P) v += Math.sin(2 * Math.PI * f * m * t) * a * Math.exp(-t * k);
      d[i] += v * gain * Math.min(1, t * 2000);
    }
  };
  B.check = make(1.0, (d, r) => { bell(1046.5, 1, 0.16)(d, r); bell(1318.5, 1, 0.12)(d, r, Math.floor(0.09 * r)); });

  // promotion: a sparkling run up a major arpeggio
  B.promote = make(1.2, (d, r) => {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, k) => bell(523.25 * Math.pow(2, n / 12), 1, 0.07)(d, r, Math.floor(k * 0.055 * r)));
  });

  // brass voice: a few saw-ish harmonics with a soft attack and a little vibrato
  const brass = (d, r, f, start, len, gain) => {
    const s0 = Math.floor(start * r), n = Math.floor(len * r);
    for (let i = 0; i < n && s0 + i < d.length; i++) {
      const t = i / r, env = Math.min(1, t / 0.03) * (t > len - 0.08 ? Math.max(0, (len - t) / 0.08) : 1) * (0.85 + 0.15 * Math.exp(-t * 6));
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t * 3);
      let v = 0;
      for (let h = 1; h <= 7; h++) v += Math.sin(2 * Math.PI * f * h * vib * t) / (h * (1 + 0.4 * Math.max(0, 0.3 - t) * 10 * (h > 3)));
      d[s0 + i] += v * gain * env;
    }
  };
  const timpani = (d, r, start, gain) => {
    const s0 = Math.floor(start * r);
    let lp = 0;
    for (let i = 0; s0 + i < d.length && i < r * 0.9; i++) {
      const t = i / r; lp += 0.08 * (rnd() - lp);
      d[s0 + i] += (Math.sin(2 * Math.PI * (98 - 10 * t) * t) * 0.8 + lp * 1.5) * gain * Math.exp(-t * 5);
    }
  };
  // checkmate fanfare: a royal flourish in C major, ending on a held chord with a timpani roll
  B.fanfare = make(3.4, (d, r) => {
    const N = st => 261.63 * Math.pow(2, st / 12);
    const g = 0.055;
    // pickup triplet, then the call
    [[7, 0, 0.11], [7, 0.12, 0.11], [7, 0.24, 0.11], [12, 0.38, 0.42], [7, 0.84, 0.18], [12, 1.04, 0.18], [16, 1.24, 0.3]].forEach(([n, s, l]) => brass(d, r, N(n), s, l, g));
    // the big chord
    [0, 4, 7, 12, 16].forEach(n => brass(d, r, N(n), 1.6, 1.7, g * 0.75));
    [-12].forEach(n => brass(d, r, N(n), 1.6, 1.7, g));
    for (let k = 0; k < 6; k++) timpani(d, r, 1.6 + k * 0.06, 0.12 * (1 - k / 7));
    timpani(d, r, 0.38, 0.18); timpani(d, r, 1.24, 0.14);
    bell(1046.5, 1, 0.06)(d, r, Math.floor(1.6 * r));
  });
  // draw: a calm, slightly wistful chord
  B.drawChord = make(2.6, (d, r) => {
    const N = st => 220 * Math.pow(2, st / 12);
    [0, 3, 7, 10].forEach((n, k) => brass(d, r, N(n), k * 0.08, 2.2, 0.035));
    bell(880, 1, 0.05)(d, r, Math.floor(0.3 * r));
  });
  // lessons: a bright two-note "correct!" and a rising ding for each star
  B.good = make(0.9, (d, r) => { bell(1318.5, 1, 0.1)(d, r); bell(1760, 1, 0.12)(d, r, Math.floor(0.1 * r)); });
  [0, 4, 7].forEach((n, k) => { B['star' + k] = make(1.1, (d, r) => { bell(880 * Math.pow(2, n / 12), 1, 0.14)(d, r); bell(1760 * Math.pow(2, n / 12), 1, 0.05)(d, r); }); });
  // whoosh for the board turning around
  B.whoosh = make(0.45, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length, a = 0.02 + 0.25 * Math.sin(Math.PI * t);
      lp += a * (rnd() - lp);
      d[i] = lp * 0.5 * Math.sin(Math.PI * t);
    }
  });
}
