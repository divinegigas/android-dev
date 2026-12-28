'use strict';
// Soulbreaker: every sound, synthesized in code (no audio files).
// Sounds are rendered once into buffers on the first tap (browsers only allow sound after a tap).
// Brick pops are played faster as the combo climbs, so their pitch rises with it.

const AUDIO = { ctx: null, master: null, bufs: {}, ready: false, fire: null, fireGain: null };

function audioUnlock() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume(); return; }
  const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return;
  let ctx;
  try { ctx = new AC(); } catch (e) { return; }
  AUDIO.ctx = ctx;
  AUDIO.master = ctx.createGain();
  AUDIO.master.gain.value = 0.75 * SAVE.volume;
  const comp = ctx.createDynamicsCompressor();   // keeps stacked pops from clipping
  comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 6;
  AUDIO.master.connect(comp); comp.connect(ctx.destination);
  buildSounds();
  AUDIO.ready = true;
  fireAmbience(SAVE.sound);
}

// the SOUND slider (0 .. 1); 0 turns sound off
function setVolume(v) {
  SAVE.volume = Math.max(0, Math.min(1, v));
  SAVE.sound = SAVE.volume > 0.001;
  if (AUDIO.master) AUDIO.master.gain.setTargetAtTime(0.75 * SAVE.volume, AUDIO.ctx.currentTime, 0.03);
  fireAmbience(SAVE.sound);
}

// play a sound; rate > 1 raises the pitch
function sfx(name, gain = 1, rate = 1) {
  if (!SAVE.sound || !AUDIO.ready) return;
  const buf = AUDIO.bufs[name];
  if (!buf) return;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = AUDIO.ctx.createGain();
  g.gain.value = gain;
  src.connect(g); g.connect(AUDIO.master);
  src.start();
}

function buzz(pattern) {
  if (!SAVE.vibe || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not supported */ }
}

// the fire's low roar, looping quietly under everything
function fireAmbience(on) {
  if (!AUDIO.ready) return;
  if (on && !AUDIO.fire) {
    const src = AUDIO.ctx.createBufferSource();
    src.buffer = AUDIO.bufs.fireLoop; src.loop = true;
    const g = AUDIO.ctx.createGain(); g.gain.value = 0.0;
    g.gain.setTargetAtTime(0.16, AUDIO.ctx.currentTime, 1.2);
    src.connect(g); g.connect(AUDIO.master); src.start();
    AUDIO.fire = src; AUDIO.fireGain = g;
  } else if (!on && AUDIO.fire) {
    try { AUDIO.fire.stop(); } catch (e) { /* already stopped */ }
    AUDIO.fire = null; AUDIO.fireGain = null;
  }
}
// make the fire flare up for a moment (a lost ball)
function fireSurge() {
  if (!AUDIO.fireGain) return;
  const g = AUDIO.fireGain.gain, t = AUDIO.ctx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(0.5, t + 0.08); g.setTargetAtTime(0.16, t + 0.3, 0.6);
}

// ---------------------------------------------------------------- sound design
function buildSounds() {
  const R = AUDIO.ctx.sampleRate;
  const make = (sec, fn) => {
    const n = Math.max(1, Math.floor(sec * R));
    const b = AUDIO.ctx.createBuffer(1, n, R);
    fn(b.getChannelData(0), R);
    return b;
  };
  const rnd = () => Math.random() * 2 - 1;
  const B = AUDIO.bufs;
  const TAU = Math.PI * 2;
  const dist = (x, k) => Math.tanh(x * k) / Math.tanh(k);

  // brick pop: a crunchy noise crack plus a bright pitched glass "tink" (pitch rises with the combo)
  B.pop = make(0.16, (d, r) => {
    let lp = 0, hp = 0, prev = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const n = rnd(); lp += 0.35 * (n - lp); hp = n - prev; prev = n;
      const crunch = (lp * 0.7 + hp * 0.25) * Math.exp(-t * 55);
      const f = 880 * (1 + 0.25 * Math.exp(-t * 90));
      const tone = (Math.sin(TAU * f * t) * 0.6 + Math.sin(TAU * f * 2.01 * t) * 0.25) * Math.exp(-t * 26);
      d[i] = dist(crunch * 1.1 + tone * 0.55, 1.8) * 0.5;
    }
  });
  // a hit that only cracks a tough or heavy brick: dull stone knock
  B.crack = make(0.12, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r; lp += 0.12 * (rnd() - lp);
      const f = 210 * (1 + 0.8 * Math.exp(-t * 70));
      d[i] = (Math.sin(TAU * f * t) * 0.55 + lp * 1.2) * Math.exp(-t * 38) * 0.6;
    }
  });
  // a gold brick breaking: heavier, with a bell ring
  B.gold = make(0.7, (d, r) => {
    let lp = 0;
    const parts = [[523, 1], [1046, 0.5], [1569, 0.3], [2093, 0.18], [2637, 0.1]];
    for (let i = 0; i < d.length; i++) {
      const t = i / r; lp += 0.3 * (rnd() - lp);
      let s = 0; for (const [f, a] of parts) s += Math.sin(TAU * f * t) * a * Math.exp(-t * (4 + f / 600));
      d[i] = (s * 0.35 + lp * 0.9 * Math.exp(-t * 40)) * 0.55;
    }
  });
  // the shield: a bright metal "tang"
  B.paddle = make(0.22, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const s = Math.sin(TAU * 330 * t) * 0.6 + Math.sin(TAU * 661 * t) * 0.35 + Math.sin(TAU * 1490 * t) * 0.2 * Math.exp(-t * 30);
      d[i] = dist(s, 1.4) * Math.exp(-t * 16) * 0.38;
    }
  });
  // the walls: a dry tick
  B.wall = make(0.05, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / r; lp += 0.5 * (rnd() - lp); d[i] = lp * Math.exp(-t * 90) * 0.35; }
  });
  // launch: a quick rising whoosh
  B.launch = make(0.35, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, u = t / 0.35;
      lp += (0.04 + 0.3 * u) * (rnd() - lp);
      ph += TAU * (300 + 900 * u * u) / r;
      d[i] = (lp * 0.8 + Math.sin(ph) * 0.15) * Math.sin(Math.PI * u) * 0.5;
    }
  });
  // a ball into the fire: a roar plus a low distorted note sliding down
  B.lost = make(1.4, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, u = t / 1.4;
      lp += 0.08 * (rnd() - lp);
      ph += TAU * (110 * Math.pow(0.5, u * 1.3)) / r;
      const saw = ((ph / Math.PI) % 2) - 1;
      const env = Math.min(1, t * 30) * Math.exp(-t * 2.2);
      d[i] = (dist(saw * 2.5, 2.5) * 0.35 + lp * 2.2) * env * 0.5;
    }
  });
  // the choir: an "ah" chord (detuned saws through two vowel filters)
  const choir = (notes, sec, gain) => make(sec, (d, r) => {
    const f1 = 730, f2 = 1090;
    const bp = (f, q) => { const w = TAU * f / r, al = Math.sin(w) / (2 * q); const a0 = 1 + al; return { b0: al / a0, b2: -al / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }; };
    const run = (s, x) => { const y = s.b0 * x + s.b2 * s.x2 - s.a1 * s.y1 - s.a2 * s.y2; s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = y; return y; };
    const A = bp(f1, 4), Bf = bp(f2, 5), C = bp(f1 * 3.4, 6);
    const ph = []; notes.forEach(() => ph.push([0, 0, 0]));
    for (let i = 0; i < d.length; i++) {
      const t = i / r, u = t / sec;
      let s = 0;
      notes.forEach((f, k) => {
        const vib = 1 + 0.006 * Math.sin(TAU * 5.2 * t + k);
        [-0.004, 0, 0.005].forEach((det, j) => { ph[k][j] += f * vib * (1 + det) / r; s += ((ph[k][j] % 1) * 2 - 1); });
      });
      s /= notes.length * 3;
      const v = run(A, s) * 1.0 + run(Bf, s) * 0.6 + run(C, s) * 0.25;
      const env = Math.min(1, t / 0.18) * Math.min(1, (1 - u) / 0.45);
      d[i] = v * env * gain;
    }
  });
  B.choir = choir([196, 247, 294, 392], 2.6, 2.2);                 // G major, bright
  B.doom = choir([110, 131, 165, 156], 2.6, 2.2);                  // a dark A minor
  // power chord hit for the level clear (distorted guitar + kick)
  B.chord = make(2.0, (d, r) => {
    const fs = [82.4, 123.5, 164.8, 247];
    const ph = fs.map(() => 0);
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      let s = 0; fs.forEach((f, k) => { ph[k] += f * (1 + 0.003 * k) / r; s += (ph[k] % 1) * 2 - 1; });
      const g = dist(s * 1.8, 3) * 0.32 * Math.exp(-t * 1.3) * Math.min(1, t * 200);
      const kick = Math.sin(TAU * (50 + 120 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9) * 0.6;
      d[i] = g + kick;
    }
  });
  // UI button
  B.click = make(0.06, (d, r) => {
    for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = Math.sin(TAU * 1250 * t) * Math.exp(-t * 70) * 0.3; }
  });
  // the fire loop: brown rumble with crackles; 4 s that loop seamlessly (the tail is faded into the head)
  {
    const len = Math.floor(R * 4), fade = Math.floor(R * 0.5);
    const raw = new Float32Array(len + fade);
    let br = 0, lp = 0;
    for (let i = 0; i < raw.length; i++) {
      br = (br + rnd() * 0.02) * 0.995; lp += 0.05 * (rnd() - lp);
      const c = Math.random() < 0.0009 ? rnd() * 0.9 : 0;
      raw[i] = (br * 3.2 + lp * 0.5 + c) * 0.6;
    }
    B.fireLoop = make(4, (d) => {
      for (let i = 0; i < len; i++) d[i] = raw[i];
      for (let i = 0; i < fade; i++) { const a = i / fade; d[i] = raw[i] * a + raw[len + i] * (1 - a); }
    });
  }
}

// ---------------------------------------------------------------- game sounds
const SOUND = {
  brick(combo, gold) {
    const rate = Math.pow(2, Math.min(combo - 1, 14) / 12);     // a semitone up per brick in the combo
    sfx('pop', 0.9, rate);
    if (gold) sfx('gold', 0.8, Math.pow(2, Math.min(combo - 1, 12) / 24));
  },
  crack() { sfx('crack', 0.9, 0.9 + Math.random() * 0.2); },
  paddle(off) { sfx('paddle', 0.7, 1 + off * 0.06); },
  wall() { sfx('wall', 0.6, 0.9 + Math.random() * 0.25); },
  launch() { sfx('launch', 0.6); },
  lost() { sfx('lost', 0.9); sfx('doom', 0.35, 0.5); fireSurge(); },   // the choir an octave down, sinking
  clear() { sfx('chord', 0.9); sfx('choir', 0.9); },
  over() { sfx('doom', 0.9); sfx('chord', 0.6, 0.94); },
  click() { sfx('click', 0.8); },
};
