'use strict';
// Gods of the Reels: every sound, synthesized in code (no audio files).
// Sounds are rendered once into buffers when audio starts (on the first tap: browsers only allow sound after a gesture).
//
// SWAPPING IN REAL SOUNDS LATER: every effect is a named buffer in AUDIO.bufs (swap, bad, pop, land, power, cross,
// orb, special, shuffle, block, nova). To use a real file instead, decode it into AUDIO.bufs[name] after
// buildSounds() (see loadFile below). Nothing else in the game needs to change.

const AUDIO = { ctx: null, master: null, bufs: {}, ready: false, last: {} };

function audioUnlock() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  AUDIO.ctx = ctx;
  AUDIO.master = ctx.createGain();
  AUDIO.master.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor(); // stacked sounds never clip harshly
  comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 6;
  AUDIO.master.connect(comp); comp.connect(ctx.destination);
  buildSounds();
}

/** Play a named sound. rate > 1 is higher and shorter. The same sound is not restarted within 30 ms. */
function sfx(name, gain = 1, rate = 1) {
  if (!SAVE.sound || !AUDIO.ready) return;
  const buf = AUDIO.bufs[name];
  if (!buf) return;
  const now = AUDIO.ctx.currentTime;
  if (AUDIO.last[name] && now - AUDIO.last[name] < 0.03) return;
  AUDIO.last[name] = now;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = buf; src.playbackRate.value = rate;
  const g = AUDIO.ctx.createGain();
  g.gain.value = gain;
  src.connect(g); g.connect(AUDIO.master);
  src.start();
}

/** Optional: replace a synthesized sound with a real file (e.g. loadFile('pop', 'sfx/pop.ogg')). */
function loadFile(name, url) {
  if (!AUDIO.ctx) return Promise.resolve();
  return fetch(url).then(r => r.arrayBuffer()).then(a => AUDIO.ctx.decodeAudioData(a)).then(b => { AUDIO.bufs[name] = b; }).catch(() => {});
}

function buzz(pattern) {
  if (!SAVE.vibe || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not supported */ }
}

// ---------------------------------------------------------------- sound design
function buildSounds() {
  const R = AUDIO.ctx.sampleRate;
  const make = (sec, fn) => {
    const n = Math.floor(sec * R), b = AUDIO.ctx.createBuffer(1, n, R);
    fn(b.getChannelData(0), R);
    // soft ends so nothing clicks
    const d = b.getChannelData(0), f = Math.min(n >> 1, Math.floor(R * 0.004));
    for (let i = 0; i < f; i++) { d[i] *= i / f; d[n - 1 - i] *= i / f; }
    return b;
  };
  const rnd = () => Math.random() * 2 - 1;
  const B = AUDIO.bufs, TAU = Math.PI * 2;
  const lpCoef = (f, r) => Math.min(1, TAU * f / r);

  // swap: a quick airy swish
  B.swap = make(0.16, (d, r) => {
    let lp = 0, bp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, f = 900 + 2600 * (t / 0.16);
      lp += lpCoef(f, r) * (rnd() - lp); bp += lpCoef(f * 0.4, r) * (lp - bp);
      d[i] = (lp - bp) * 0.8 * Math.sin(Math.PI * t / 0.16);
    }
  });
  // bad: a dull wooden double knock (a swap that makes nothing)
  B.bad = make(0.25, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r, t2 = t - 0.11;
      d[i] = Math.sin(TAU * 150 * t) * Math.exp(-t * 40) * 0.6 + (t2 > 0 ? Math.sin(TAU * 120 * t2) * Math.exp(-t2 * 40) * 0.5 : 0);
    }
  });
  // pop: a bright glassy "ting" (played at rising pitch through a cascade)
  B.pop = make(0.45, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r, e = Math.exp(-t * 9);
      d[i] = (Math.sin(TAU * 880 * t) * 0.45 + Math.sin(TAU * 1320 * t) * 0.25 + Math.sin(TAU * 2640 * t) * 0.12 * Math.exp(-t * 20)) * e
        + rnd() * 0.15 * Math.exp(-t * 120);
    }
  });
  // land: a tiny soft tick as symbols settle
  B.land = make(0.06, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / r; lp += lpCoef(1800, r) * (rnd() - lp); d[i] = lp * Math.exp(-t * 90) * 0.7 + Math.sin(TAU * 320 * t) * 0.3 * Math.exp(-t * 70); }
  });
  // special: a sparkling rising arpeggio (a special symbol is made)
  B.special = make(0.7, (d, r) => {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      notes.forEach((f, k) => { const s = t - k * 0.06; if (s > 0) v += (Math.sin(TAU * f * s) + 0.3 * Math.sin(TAU * f * 2 * s)) * Math.exp(-s * 7) * 0.22; });
      d[i] = v;
    }
  });
  // power: a deep boom with a crack on top
  B.power = make(0.9, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, f = 40 + 110 * Math.exp(-t * 14);
      ph += TAU * f / r; lp += lpCoef(1200, r) * (rnd() - lp);
      d[i] = Math.sin(ph) * Math.exp(-t * 4.5) * 0.9 + lp * Math.exp(-t * 10) * 0.6 + rnd() * Math.exp(-t * 60) * 0.3;
    }
  });
  // cross: a laser zap sweeping down, with a bright shimmer
  B.cross = make(0.6, (d, r) => {
    let ph = 0, ph2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, f = 2400 * Math.exp(-t * 6) + 180;
      ph += TAU * f / r; ph2 += TAU * f * 1.5 / r;
      const saw = ((ph / TAU) % 1) * 2 - 1;
      d[i] = (saw * 0.3 + Math.sin(ph2) * 0.3) * Math.exp(-t * 5);
    }
  });
  // orb: a magic chord swell with a tremolo shimmer
  B.orb = make(1.3, (d, r) => {
    const chord = [261.6, 329.6, 392, 523.25, 659.3, 784];
    for (let i = 0; i < d.length; i++) {
      const t = i / r, env = Math.min(1, t / 0.08) * Math.exp(-t * 2.4), trem = 0.75 + 0.25 * Math.sin(TAU * 14 * t);
      let v = 0; chord.forEach((f, k) => { v += Math.sin(TAU * f * t * (1 + 0.002 * k)) * 0.12; });
      d[i] = v * env * trem + rnd() * 0.08 * Math.exp(-t * 8);
    }
  });
  // nova: orb + orb, a huge whoosh and chord
  B.nova = make(2.0, (d, r) => {
    const chord = [130.8, 196, 261.6, 329.6, 392, 523.25];
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, env = Math.min(1, t / 0.15) * Math.exp(-t * 1.6);
      lp += lpCoef(300 + 3000 * Math.exp(-t * 2), r) * (rnd() - lp);
      let v = 0; chord.forEach(f => { v += Math.sin(TAU * f * t) * 0.12; });
      d[i] = (v + lp * 0.7) * env;
    }
  });
  // shuffle: a rattle of small taps
  B.shuffle = make(0.8, (d, r) => {
    const hits = []; for (let k = 0; k < 22; k++) hits.push([Math.random() * 0.7, 500 + Math.random() * 900]);
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const [h, f] of hits) { const s = t - h; if (s > 0 && s < 0.05) v += Math.sin(TAU * f * s) * Math.exp(-s * 80) * 0.25; }
      d[i] = v;
    }
  });
  // block: a little golden bell (a slot block was touched; the mini re-spin comes in step 3)
  B.block = make(0.6, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      d[i] = (Math.sin(TAU * 1568 * t) * 0.3 + Math.sin(TAU * 2350 * t) * 0.15 + Math.sin(TAU * 3920 * t) * 0.06) * Math.exp(-t * 7);
    }
  });
  AUDIO.ready = true;
}
