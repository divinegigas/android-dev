'use strict';
// Hellfire Klondike: every sound, synthesized in code (no audio files).
// Sounds are rendered once into buffers the first time audio starts (on the first tap,
// because browsers only allow sound after a user gesture).

const AUDIO = { ctx: null, master: null, bufs: {}, ready: false };

function audioUnlock() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  AUDIO.ctx = ctx;
  AUDIO.master = ctx.createGain();
  AUDIO.master.gain.value = 0.8;
  // gentle limiter so stacked sounds never clip harshly
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6;
  AUDIO.master.connect(comp); comp.connect(ctx.destination);
  AUDIO.comp = comp;
  buildSounds();
  if (typeof musicStart === 'function') musicStart(SAVE.track);
}

function sfx(name, gain = 1) {
  if (!SAVE.sound || !AUDIO.ready) return;
  const buf = AUDIO.bufs[name];
  if (!buf) return;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = buf;
  const g = AUDIO.ctx.createGain();
  g.gain.value = gain * SAVE.sfxVol; // the SFX volume slider
  src.connect(g); g.connect(AUDIO.master);
  src.start();
}

function buzz(pattern) {
  if (!SAVE.vibe || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not supported */ }
}

// ---------------------------------------------------------------- sound design
function buildSounds() {
  const R = AUDIO.ctx.sampleRate;
  const make = (sec, fn) => {
    const n = Math.floor(sec * R);
    const b = AUDIO.ctx.createBuffer(1, n, R);
    fn(b.getChannelData(0), R);
    return b;
  };
  const rnd = () => Math.random() * 2 - 1;
  const B = AUDIO.bufs;

  const noiseHit = (len, cutoff, gain) => make(len, (d, r) => {
    let lp = 0; const a = Math.min(1, 2 * Math.PI * cutoff / r);
    for (let i = 0; i < d.length; i++) { lp += a * (rnd() - lp); d[i] = lp * gain * 3 * Math.exp(-i / d.length * 6); }
  });
  B.flip = noiseHit(0.05, 2600, 0.35);
  B.deal = noiseHit(0.03, 4000, 0.22);

  B.place = make(0.09, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r; lp += 0.2 * (rnd() - lp);
      const f = 150 * (1 + 0.6 * Math.exp(-t * 60));
      d[i] = (Math.sin(2 * Math.PI * f * t) * 0.8 + lp * 0.6) * 0.6 * Math.exp(-t * 40);
    }
  });

  B.bad = make(0.18, (d, r) => {
    for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = (Math.sin(2 * Math.PI * 85 * t) > 0 ? 1 : -1) * 0.22 * Math.exp(-t * 14); }
  });

  B.rank = make(0.35, (d, r) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length; ph += 2 * Math.PI * (300 + 1500 * t * t) / r;
      d[i] = (((ph / Math.PI) % 2) - 1) * 0.16 * Math.sin(Math.PI * t);
    }
  });

  B.boom = make(0.9, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r; lp += 0.06 * (rnd() - lp);
      const crackle = Math.random() < 0.002 * Math.exp(-t * 3) ? Math.random() * 0.5 : 0;
      d[i] = lp * 3.2 * Math.exp(-t * 5) + crackle + Math.sin(2 * Math.PI * 55 * t) * 0.4 * Math.exp(-t * 9);
    }
  });

  // rising plucks for foundation combos (a major scale over two octaves)
  const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
  for (let k = 0; k < 16; k++) {
    const f = 392 * Math.pow(2, MAJOR[k % 8] / 12 + Math.floor(k / 8));
    B['found' + k] = make(0.45, (d, r) => {
      for (let i = 0; i < d.length; i++) {
        const t = i / r, w = 2 * Math.PI * f * t;
        const s = Math.sin(w) + 0.5 * Math.sin(2 * w) * Math.exp(-t * 8) + 0.25 * Math.sin(3 * w) * Math.exp(-t * 12);
        d[i] = s * 0.3 * Math.exp(-t * 7) * Math.min(1, t * 400);
      }
    });
  }

  // unlock: a low hit, then a shimmering bell arpeggio climbing up
  B.unlock = make(1.6, (d, r) => {
    const notes = [0, 4, 7, 12, 16, 19, 24];
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      let v = Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-t * 20)) * t) * 0.7 * Math.exp(-t * 6);
      notes.forEach((n, k) => {
        const st = k * 0.07;
        if (t < st) return;
        const tt = t - st, f = 523.25 * Math.pow(2, n / 12);
        v += (Math.sin(2 * Math.PI * f * tt) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * tt) * Math.exp(-tt * 6)) * 0.12 * Math.exp(-tt * 2.2);
      });
      d[i] = v;
    }
  });
  // needle drop: a soft thump and vinyl crackle
  B.needle = make(0.6, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const thump = Math.sin(2 * Math.PI * 70 * t) * 0.5 * Math.exp(-t * 30);
      const crackle = Math.random() < 0.02 ? (Math.random() * 2 - 1) * 0.5 : 0;
      d[i] = thump + crackle * Math.exp(-t * 3) + (Math.random() * 2 - 1) * 0.03 * Math.exp(-t * 4);
    }
  });
  // dead end: a distorted chord sliding down, a heavy hit and a long rumble
  B.fail = make(2.4, (d, r) => {
    let p1 = 0, p2 = 0, lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const f = 82.41 * Math.pow(2, -Math.min(t, 1.2) * 4 / 12);
      p1 += 2 * Math.PI * f / r; p2 += 2 * Math.PI * f * 1.4983 / r;
      const saw = ((p1 / Math.PI) % 2 - 1) + ((p2 / Math.PI) % 2 - 1) * 0.8;
      lp += 0.05 * ((Math.random() * 2 - 1) - lp);
      d[i] = Math.tanh(saw * 3) * 0.22 * Math.exp(-t * 1.1) * Math.min(1, t * 200)
        + Math.sin(2 * Math.PI * (45 + 60 * Math.exp(-t * 15)) * t) * 0.8 * Math.exp(-t * 4)
        + lp * 1.6 * Math.exp(-t * 1.5);
    }
  });
  // fire crackle for the menus: sparse pops and snaps over a soft low roar (6 s, looped)
  B.crackle = make(6, (d, r) => {
    let lp = 0, lp2 = 0;
    for (let i = 0; i < d.length; i++) { lp += 0.01 * (rnd() - lp); lp2 += 0.04 * (lp - lp2); d[i] = lp2 * 1.6; }
    const pops = Math.floor(6 * 14);
    for (let k = 0; k < pops; k++) {
      const at = Math.floor(Math.random() * (d.length - r * 0.05)), big = Math.random() < 0.12;
      const len = Math.floor(r * (big ? 0.03 : 0.006 + Math.random() * 0.01)), amp = (big ? 0.55 : 0.12 + Math.random() * 0.25);
      let hp = 0, prev = 0;
      for (let i = 0; i < len; i++) {
        const n = rnd(); hp = 0.7 * (hp + n - prev); prev = n; // bright, snappy noise
        d[at + i] += hp * amp * Math.exp(-i / len * 5);
      }
      if (big) for (let j = 1; j < 4; j++) { // a snap often spits a few tiny sparks after it
        const at2 = at + Math.floor(r * (0.01 + Math.random() * 0.05) * j);
        for (let i = 0; i < r * 0.003 && at2 + i < d.length; i++) d[at2 + i] += rnd() * 0.15 * Math.exp(-i / (r * 0.003) * 4);
      }
    }
  });
  // the "press Enter" moment: a rising whoosh, a huge low boom, a fire roar and a power chord stab
  B.ignite = make(2.6, (d, r) => {
    let lp = 0, p1 = 0, p2 = 0, p3 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      const rise = t < 0.35 ? t / 0.35 : 1;
      lp += (0.02 + 0.25 * rise * rise) * (n - lp);
      const whoosh = t < 0.4 ? lp * 0.9 * rise * rise : 0;
      const tb = t - 0.35;
      let v = whoosh;
      if (tb >= 0) {
        v += Math.sin(2 * Math.PI * (38 + 90 * Math.exp(-tb * 18)) * tb) * 1.1 * Math.exp(-tb * 3.2); // boom
        v += lp * 1.5 * Math.exp(-tb * 1.6);                                                          // roar
        p1 += 2 * Math.PI * 82.41 / r; p2 += 2 * Math.PI * 123.47 / r; p3 += 2 * Math.PI * 164.81 / r;
        const saw = ((p1 / Math.PI) % 2 - 1) + ((p2 / Math.PI) % 2 - 1) * 0.8 + ((p3 / Math.PI) % 2 - 1) * 0.6;
        v += Math.tanh(saw * 3) * 0.32 * Math.exp(-tb * 1.3) * Math.min(1, tb * 300);                  // chord
      }
      d[i] = Math.tanh(v * 0.9);
    }
  });
  B.win = riff(make);
  AUDIO.ready = true;
}

// Looping fire crackle under the menus; `on` fades it in or out. Quiet, follows the SFX switch and slider.
function fireAmbience(on) {
  if (!AUDIO.ready) return;
  const ctx = AUDIO.ctx;
  if (!AUDIO.fire) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    src.buffer = AUDIO.bufs.crackle; src.loop = true;
    f.type = 'highshelf'; f.frequency.value = 3000; f.gain.value = -4;
    g.gain.value = 0; src.connect(f); f.connect(g); g.connect(AUDIO.master); src.start();
    AUDIO.fire = { g, target: -1 };
  }
  const target = on && SAVE.sound ? 0.42 * SAVE.sfxVol : 0;
  if (Math.abs(target - AUDIO.fire.target) > 0.001) {
    AUDIO.fire.target = target;
    AUDIO.fire.g.gain.setTargetAtTime(target, ctx.currentTime, on ? 0.4 : 0.25);
  }
}

// Distorted power-chord victory riff with kick drum and a crash cymbal.
function riff(make) {
  const beat = 60 / 168;
  const E = 82.41, G = 98.0, A = 110.0, Bn = 123.47, D = 146.83, E2 = 164.81;
  const notes = [[E, 0, 0.4], [E, 0.5, 0.4], [G, 1, 0.45], [A, 1.5, 0.9], [E, 2.5, 0.4], [E, 3, 0.4], [Bn, 3.5, 0.45], [A, 4, 0.9],
    [G, 5, 0.45], [A, 5.5, 0.45], [D, 6, 0.9], [E2, 7, 4]];
  return make(12 * beat, (out, r) => {
    notes.forEach(([root, sb, lb], k) => {
      const start = Math.floor(sb * beat * r), len = Math.floor(lb * beat * r);
      const last = k === notes.length - 1;
      let p1 = 0, p2 = 0, p3 = 0;
      for (let i = 0; i < len && start + i < out.length; i++) {
        const t = i / r;
        const vib = 1 + (last ? 0.006 * Math.sin(2 * Math.PI * 5.5 * t) : 0);
        p1 += 2 * Math.PI * root * vib / r; p2 += 2 * Math.PI * root * 1.5 * vib / r; p3 += 2 * Math.PI * root * 2 * vib / r;
        const saw = ((p1 / Math.PI) % 2 - 1) + ((p2 / Math.PI) % 2 - 1) * 0.8 + ((p3 / Math.PI) % 2 - 1) * 0.6;
        const env = Math.min(1, t * 300) * (last ? Math.exp(-t * 0.6) : Math.exp(-t * 2)) * Math.min(1, (len - i) / 400);
        out[start + i] += Math.tanh(saw * 3) * 0.3 * env;
      }
    });
    let lp = 0;
    const crash = Math.floor(7 * beat * r);
    for (let i = crash; i < out.length; i++) {
      const t = (i - crash) / r, n = Math.random() * 2 - 1;
      lp += 0.5 * (n - lp);
      out[i] += (n - lp) * 0.35 * Math.exp(-t * 1.4);
    }
    for (const bt of [0, 1, 2.5, 3.5, 5, 6, 7]) {
      const s = Math.floor(bt * beat * r);
      for (let i = 0; i < 0.25 * r && s + i < out.length; i++) {
        const t = i / r;
        out[s + i] += Math.sin(2 * Math.PI * (50 + 120 * Math.exp(-t * 30)) * t) * 0.7 * Math.exp(-t * 12);
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 0.9);
  });
}
