'use strict';
// Eldritch Sweeper: every sound, synthesized in code (no audio files).
// Sounds are rendered once into buffers when audio starts (on the first tap: browsers only allow sound after a gesture).

const AUDIO = { ctx: null, master: null, bufs: {}, ready: false, drone: null };

function audioUnlock() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  AUDIO.ctx = ctx;
  AUDIO.master = ctx.createGain();
  AUDIO.master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor(); // stacked sounds never clip harshly
  comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 6;
  AUDIO.master.connect(comp); comp.connect(ctx.destination);
  buildSounds();
  droneStart();
  if (typeof musicUpdate === 'function') musicUpdate();
}

function sfx(name, gain = 1, rate = 1) {
  if (!SAVE.sound || !AUDIO.ready) return;
  const buf = AUDIO.bufs[name];
  if (!buf) return;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = buf; src.playbackRate.value = rate;
  const g = AUDIO.ctx.createGain();
  g.gain.value = gain;
  src.connect(g); g.connect(AUDIO.master);
  src.start();
}

function buzz(pattern) {
  if (!SAVE.vibe || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) { /* not supported */ }
}

// A low, slow ambient bed under everything: two detuned bass tones breathing through a filter.
function droneStart() {
  const ctx = AUDIO.ctx;
  const out = ctx.createGain(); out.gain.value = SAVE.sound ? 0.11 * (SAVE.music ? 0.3 : 1) : 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 4;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoG = ctx.createGain(); lfoG.gain.value = 120;
  lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
  [[41.2, 'sawtooth', 0.5], [41.6, 'sawtooth', 0.5], [61.7, 'triangle', 0.35], [82.4, 'sine', 0.2]].forEach(([f, type, g]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const og = ctx.createGain(); og.gain.value = g;
    o.connect(og); og.connect(lp); o.start();
  });
  lp.connect(out); out.connect(AUDIO.master);
  AUDIO.drone = out;
}
function droneLevel(v, sec = 1.5) {
  if (!AUDIO.drone) return;
  const t = AUDIO.ctx.currentTime, g = AUDIO.drone.gain;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(SAVE.sound ? v * (SAVE.music ? 0.3 : 1) : 0, t + sec); // quieter under the music
}

// ---------------------------------------------------------------- sound design
function buildSounds() {
  const R = AUDIO.ctx.sampleRate;
  const make = (sec, fn) => {
    const n = Math.floor(sec * R), b = AUDIO.ctx.createBuffer(1, n, R);
    fn(b.getChannelData(0), R);
    return b;
  };
  const rnd = () => Math.random() * 2 - 1;
  const B = AUDIO.bufs, TAU = Math.PI * 2;
  const lpCoef = (f, r) => Math.min(1, TAU * f / r);

  // reveal: a dry stone tick with a soft low knock
  B.tick = make(0.12, (d, r) => {
    let lp = 0; const a = lpCoef(2400, r);
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += a * (rnd() - lp);
      d[i] = lp * 0.9 * Math.exp(-t * 70) + Math.sin(TAU * 140 * t) * 0.35 * Math.exp(-t * 40);
    }
  });

  // a rune lighting up: a glassy chime, played at different pitches in a cascade
  B.rune = make(0.9, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r, e = Math.exp(-t * 5) * Math.min(1, t * 200);
      d[i] = e * 0.22 * (Math.sin(TAU * 660 * t) + 0.5 * Math.sin(TAU * 990.7 * t + 0.3) + 0.25 * Math.sin(TAU * 1981 * t));
    }
  });

  // seal: grinding stone, a rattle of chains, then a deep lock thud. Beefy.
  B.seal = make(1.1, (d, r) => {
    let lp = 0, bp1 = 0, bp2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      // stone grind (0 - 0.22 s): low-passed noise with a ragged amplitude
      lp += lpCoef(500 + 300 * Math.sin(t * 90), r) * (rnd() - lp);
      const grind = lp * 1.6 * (t < 0.22 ? (0.6 + 0.4 * Math.sin(t * 160)) * Math.min(1, t * 30) : Math.exp(-(t - 0.22) * 30));
      // chains (0.05 - 0.3 s): bright metallic clinks
      const n = rnd(); bp1 += 0.5 * (n - bp1); bp2 += 0.5 * (bp1 - bp2);
      const clinkEnv = [0.06, 0.11, 0.15, 0.2, 0.26].reduce((s, c) => s + (t > c ? Math.exp(-(t - c) * 60) : 0), 0);
      const chain = (n - bp2) * 0.25 * clinkEnv + Math.sin(TAU * 2900 * t) * 0.05 * clinkEnv;
      // lock thud (0.24 s): a falling sine boom
      const tt = t - 0.24;
      const thud = tt > 0 ? Math.sin(TAU * (38 + 70 * Math.exp(-tt * 18)) * tt) * 1.1 * Math.exp(-tt * 5.5) : 0;
      const knock = tt > 0 ? rnd() * 0.5 * Math.exp(-tt * 90) : 0;
      d[i] = grind * 0.55 + chain + thud + knock;
    }
  });

  // lifting a seal: a short stone scrape upward
  B.unseal = make(0.25, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(400 + t * 6000, r) * (rnd() - lp);
      d[i] = lp * 0.9 * Math.sin(Math.PI * t / 0.25);
    }
  });

  // no seals left: a dull thunk
  B.nope = make(0.2, (d, r) => {
    for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = Math.sin(TAU * 90 * t) * 0.5 * Math.exp(-t * 25); }
  });

  // release: a scream of noise sweeping down, a suction roar and a sub drop
  B.release = make(2.2, (d, r) => {
    let lp = 0, ph1 = 0, ph2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(5000 * Math.exp(-t * 2.2) + 120, r) * (rnd() - lp);
      const f = 70 * Math.exp(-t * 0.8) + 30;
      ph1 += TAU * f / r; ph2 += TAU * f * 1.51 / r;
      const saw = ((ph1 / TAU) % 1) * 2 - 1, saw2 = ((ph2 / TAU) % 1) * 2 - 1;
      const env = Math.min(1, t * 40) * Math.exp(-t * 1.6);
      const shriek = Math.sin(TAU * (1800 - 1300 * t) * t) * 0.12 * Math.exp(-t * 3);
      d[i] = (lp * 1.2 + (saw + saw2) * 0.3) * env + shriek + Math.sin(TAU * 32 * t) * 0.6 * Math.exp(-t * 1.2);
    }
  });

  // game over: a collapsing drone with a wet crawling texture
  B.lost = make(3.5, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const f = 110 * Math.exp(-t * 0.6);
      ph += TAU * f / r;
      lp += lpCoef(900, r) * (rnd() - lp);
      const crawl = lp * (0.5 + 0.5 * Math.sin(t * 47 + Math.sin(t * 13) * 3)) * 0.6;
      d[i] = (Math.sin(ph) * 0.5 + Math.sin(ph * 1.02) * 0.4 + crawl) * Math.min(1, t * 4) * Math.exp(-t * 0.7);
    }
  });

  // win: a dark choir chord that blooms open (minor, then the third lifts), with a deep bell
  B.win = make(4.5, (d, r) => {
    const notes = [55, 110, 164.8, 220, 329.6];
    const ph = notes.map(() => 0);
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      const env = Math.min(1, t * 1.2) * Math.exp(-Math.max(0, t - 1.8) * 1.1);
      let s = 0;
      notes.forEach((f, k) => {
        const third = k === 2 ? (t < 1.2 ? 130.8 : 138.6) : f; // C -> C# (A minor -> A major)
        ph[k] += TAU * third / r;
        s += Math.sin(ph[k] + 0.3 * Math.sin(ph[k] * 2.01)) * (k ? 0.16 : 0.3);
      });
      const bell = Math.sin(TAU * 220 * t) * 0.3 * Math.exp(-t * 1.5) + Math.sin(TAU * 553 * t) * 0.12 * Math.exp(-t * 2.5);
      d[i] = s * env + bell;
    }
  });

  // count-in: a deep drum with a stone knock
  B.drum = make(0.9, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      d[i] = Math.sin(TAU * (45 + 90 * Math.exp(-t * 25)) * t) * 0.9 * Math.exp(-t * 4.5) + rnd() * 0.35 * Math.exp(-t * 60);
    }
  });

  // menu tap
  B.click = make(0.06, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / r; lp += lpCoef(1800, r) * (rnd() - lp); d[i] = lp * 0.6 * Math.exp(-t * 80); }
  });

  // a low whoosh for level cards
  // thunder: a crack, then a long rolling rumble
  B.thunder = make(3.2, (d, r) => {
    let lp = 0, lp2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      lp += lpCoef(120 + 600 * Math.exp(-t * 3), r) * (n - lp); lp2 += lpCoef(60, r) * (lp - lp2);
      const roll = 0.6 + 0.4 * Math.sin(t * 7 + Math.sin(t * 2.3) * 3);
      d[i] = n * 0.5 * Math.exp(-t * 30) + lp * 1.6 * Math.exp(-t * 1.1) * roll + lp2 * 3 * Math.exp(-t * 0.8);
    }
  });

  // scare stinger: a shrieking cluster of detuned saws sliding down, with ragged noise bursts
  B.screech = make(1.1, (d, r) => {
    const fs = [1320, 1397, 1480, 1865], ph = fs.map(() => 0);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, bend = Math.exp(-t * 1.4);
      let sv = 0;
      fs.forEach((f, k) => { ph[k] += TAU * f * (0.55 + 0.45 * bend) * (1 + 0.004 * Math.sin(t * 40 + k)) / r; sv += ((ph[k] / TAU) % 1) * 2 - 1; });
      lp += lpCoef(3000, r) * (rnd() - lp);
      const env = Math.min(1, t * 60) * Math.exp(-t * 2.4);
      d[i] = (sv * 0.11 + lp * 0.5 * (Math.sin(t * 70) > 0.3 ? 1 : 0.2)) * env;
    }
  });

  // a heartbeat: lub-dub
  B.heart = make(0.7, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r, beat = (t0, f) => t > t0 ? Math.sin(TAU * f * (t - t0)) * Math.exp(-(t - t0) * 18) : 0;
      d[i] = (beat(0, 52) * 1.1 + beat(0.2, 44) * 0.8) * 0.9;
    }
  });

  // the portal: suction rising into a roar
  B.portal = make(1.4, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, k = t / 1.4;
      lp += lpCoef(200 + 2600 * k * k, r) * (rnd() - lp);
      ph += TAU * (60 + 340 * k * k) / r;
      const env = Math.min(1, t * 3) * (k < 0.85 ? 1 : (1 - k) / 0.15);
      d[i] = (lp * 1.4 + Math.sin(ph) * 0.25 + Math.sin(ph * 0.5) * 0.3) * env;
    }
  });

  // the board comes back: a muffled, red, heavy thump
  B.back = make(1.0, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(300, r) * (rnd() - lp);
      d[i] = Math.sin(TAU * (34 + 40 * Math.exp(-t * 12)) * t) * 0.9 * Math.exp(-t * 3.5) + lp * 0.6 * Math.exp(-t * 6);
    }
  });

  // maggots: a wet, crawling, clicking texture
  B.maggots = make(2.6, (d, r) => {
    let lp = 0, bp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      lp += lpCoef(1400, r) * (n - lp); bp += 0.3 * (lp - bp);
      const wet = (lp - bp) * (0.4 + 0.6 * Math.max(0, Math.sin(t * 31 + Math.sin(t * 7) * 4)));
      const click = Math.random() < 0.004 ? 0.5 : 0;
      d[i] = (wet * 1.6 + click * rnd()) * Math.min(1, t * 2) * Math.min(1, (2.6 - t) * 1.5);
    }
  });

  // TV static: a bright hiss with crackles that swells in as the maggots turn to snow
  B.static = make(1.6, (d, r) => {
    let hp = 0, prev = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      hp = 0.85 * (hp + n - prev); prev = n; // high-passed: the thin hiss of an old set
      const crackle = Math.random() < 0.002 ? rnd() * 0.9 : 0;
      d[i] = (hp * 0.45 + crackle) * Math.min(1, t * 1.6) * Math.min(1, (1.6 - t) * 6);
    }
  });
  // the old TV clicking off: a hard click, a thump as the picture collapses, a whine that dies away
  B.tvoff = make(1.1, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(2500, r) * (rnd() - lp);
      let v = lp * 1.2 * Math.exp(-t * 90);                                          // click
      v += Math.sin(TAU * (55 + 90 * Math.exp(-t * 20)) * t) * 0.7 * Math.exp(-t * 9); // thump
      v += Math.sin(TAU * (7800 - 2600 * t) * t) * 0.06 * Math.exp(-t * 4) * Math.min(1, t * 40); // dying whine
      d[i] = v;
    }
  });

  // ---- each horror's own cry (played when it's released, when it's introduced, and when its lesson opens)
  // Deep One: a wet, bubbling croak from the surf that sinks in pitch, with gurgles under it
  B.cry_deepone = make(1.3, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, f = 150 * Math.exp(-t * 0.9) + 55;
      ph += TAU * f / r;
      const pulse = Math.pow(Math.max(0, Math.sin(TAU * (11 - 4 * t) * t)), 3); // the croak's throaty pulses
      lp += lpCoef(900, r) * (rnd() - lp);
      const gurgle = lp * (0.5 + 0.5 * Math.sin(TAU * 23 * t + Math.sin(TAU * 3 * t) * 3));
      const voice = (Math.sin(ph) + 0.5 * Math.sin(ph * 2.03) + 0.3 * Math.sin(ph * 3.1)) * pulse;
      d[i] = (voice * 0.45 + gurgle * 0.9) * Math.min(1, t * 25) * Math.exp(-t * 1.9);
    }
  });
  // Great Old One: a drowned bell struck once, very deep, with a sub growl swelling under it
  B.cry_goo = make(2.4, (d, r) => {
    const parts = [[48, 1], [48 * 2.41, 0.5], [48 * 3.9, 0.3], [48 * 5.4, 0.18], [48 * 6.8, 0.1]];
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      let v = 0;
      parts.forEach(([f, g], k) => { v += Math.sin(TAU * f * t + 0.4 * Math.sin(TAU * 0.7 * t + k)) * g * Math.exp(-t * (0.9 + k * 0.7)); });
      lp += lpCoef(120, r) * (rnd() - lp);
      const growl = (Math.sin(TAU * 31 * t) * 0.6 + lp * 2.2) * Math.min(1, t * 1.5) * Math.exp(-Math.max(0, t - 1.2) * 2.5);
      d[i] = (v * 0.5 + growl * 0.5) * Math.min(1, t * 60);
    }
  });
  // Shoggoth: a boiling, squelching mass with thin, piping whistles rising out of it
  B.cry_shoggoth = make(1.6, (d, r) => {
    let lp = 0, ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(600, r) * (rnd() - lp);
      const bubble = lp * 1.8 * Math.max(0, Math.sin(TAU * (14 + 6 * Math.sin(t * 9)) * t));
      const pipeOn = Math.max(0, Math.sin(TAU * 4.5 * t)) * (t > 0.15 ? 1 : 0);
      ph += TAU * (1300 + 700 * Math.sin(TAU * 4.5 * t) + 120 * Math.sin(TAU * 31 * t)) / r;
      d[i] = (bubble + Math.sin(ph) * 0.13 * pipeOn * pipeOn) * Math.min(1, t * 20) * Math.min(1, (1.6 - t) * 3);
    }
  });
  // Thing in the Angles: hard, rigid clicks in a strict rhythm and a metallic scrape, all straight lines
  B.cry_angles = make(1.4, (d, r) => {
    let ph = 0, hp = 0, prev = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, step = Math.floor(t / 0.11), tt = t - step * 0.11;
      const click = (step % 4 !== 3 && step < 10) ? Math.sign(Math.sin(TAU * 2200 * tt)) * 0.35 * Math.exp(-tt * 160) : 0;
      ph += TAU * (420 + (step % 2) * 63) / r;
      const sq = Math.sign(Math.sin(ph)) * 0.08 + Math.sign(Math.sin(ph * 1.414)) * 0.06; // two square tones a tritone apart
      const n = rnd(); hp = 0.9 * (hp + n - prev); prev = n;
      const scrape = hp * 0.18 * Math.max(0, Math.sin(TAU * 1.4 * t));
      d[i] = (click + sq + scrape) * Math.min(1, t * 30) * Math.exp(-t * 1.4);
    }
  });
  // Herald: a choir of whispers and a falling, detuned horn call that never lands on a note
  B.cry_herald = make(2.0, (d, r) => {
    let lp1 = 0, lp2 = 0, ph1 = 0, ph2 = 0, ph3 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      lp1 += lpCoef(2600, r) * (n - lp1); lp2 += lpCoef(1700, r) * (lp1 - lp2);
      const whisper = (lp1 - lp2) * 1.4 * (0.6 + 0.4 * Math.sin(TAU * 5.5 * t)) * Math.max(0, Math.sin(TAU * 0.9 * t + 0.4));
      const f = 330 * Math.pow(0.5, t * 0.45);
      ph1 += TAU * f / r; ph2 += TAU * f * 1.012 / r; ph3 += TAU * f * 1.498 / r;
      const horn = (Math.sin(ph1) + Math.sin(ph2) + 0.5 * Math.sin(ph3)) * 0.12 * Math.min(1, t * 4) * Math.exp(-Math.max(0, t - 0.8) * 1.8);
      d[i] = (whisper + horn) * Math.min(1, (2.0 - t) * 3);
    }
  });

  // unlock fanfare: chains snap, a sub boom, then bells climbing a bright arpeggio over a shimmering chord
  B.unlock = make(3.2, (d, r) => {
    const bells = [220, 277.2, 329.6, 440, 554.4, 659.3, 880], chord = [110, 164.8, 220, 277.2];
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(3000 * Math.exp(-t * 8) + 200, r) * (rnd() - lp);
      let v = lp * 0.8 * Math.exp(-t * 14);                                    // the snap
      v += Math.sin(TAU * (40 + 60 * Math.exp(-t * 10)) * t) * 0.8 * Math.exp(-t * 3); // the boom
      bells.forEach((f, k) => { const t0 = 0.12 + k * 0.09; if (t > t0) { const tt = t - t0; v += (Math.sin(TAU * f * tt) + 0.4 * Math.sin(TAU * f * 2.76 * tt)) * 0.12 * Math.exp(-tt * 2.6); } });
      const sw = Math.min(1, Math.max(0, t - 0.6) * 1.5) * Math.exp(-Math.max(0, t - 1.6) * 1.4);
      chord.forEach((f, k) => { v += Math.sin(TAU * f * t + 0.3 * Math.sin(TAU * 5 * t + k)) * 0.07 * sw; });
      d[i] = v;
    }
  });

  B.whoosh = make(1.2, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      lp += lpCoef(200 + 900 * Math.sin(Math.PI * t / 1.2), r) * (rnd() - lp);
      d[i] = lp * 1.2 * Math.sin(Math.PI * t / 1.2);
    }
  });

  AUDIO.ready = true;
}

if (typeof module !== 'undefined') module.exports = {};
