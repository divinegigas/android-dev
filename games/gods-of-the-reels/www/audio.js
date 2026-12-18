'use strict';
// Gods of the Reels: every sound, synthesized in code (no audio files).
// Sounds are rendered once into buffers when audio starts (on the first tap: browsers only allow sound after a gesture).
//
// SWAPPING IN REAL SOUNDS LATER: every effect is a named buffer in AUDIO.bufs (swap, bad, pop, land, power, cross,
// orb, special, shuffle, block, nova, lever, tick, stop, tease, mini, lock, charge, wildconv, win, bigwin, scatter,
// dun1-dun4, chime, bell, coin, thunder, jackpot, zap, fire, bubbles). Background music is music.js. To use a real file instead, decode it into AUDIO.bufs[name] after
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
  let buf = AUDIO.bufs[name];
  if (!buf) return;
  if (buf.lazy) buf = AUDIO.bufs[name] = buf.lazy(); // not rendered yet: render it now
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
  // each sound is rendered lazily: one at a time in the background (so the first tap doesn't freeze), or at once
  // if it's played before its turn
  const make = (sec, fn) => ({ lazy: () => render(sec, fn) });
  const render = (sec, fn) => {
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
  // ---- the slot layer
  // lever: the pull of the big SPIN handle, a clunk and a rising whirr
  B.lever = make(0.7, (d, r) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, f = 60 + 220 * Math.min(1, t / 0.5);
      ph += TAU * f / r;
      d[i] = Math.sin(TAU * 90 * t) * Math.exp(-t * 30) * 0.7 + Math.sin(ph) * 0.18 * Math.min(1, t / 0.1) * Math.exp(-Math.max(0, t - 0.45) * 12) + rnd() * 0.25 * Math.exp(-t * 60);
    }
  });
  // tick: one click of a spinning reel (played rapidly while reels turn)
  B.tick = make(0.03, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = (rnd() * 0.5 + Math.sin(TAU * 2200 * t) * 0.5) * Math.exp(-t * 260); } });
  // stop: a reel slamming to a stop: a deep thunk with a bright clink
  B.stop = make(0.35, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      d[i] = Math.sin(TAU * (70 + 60 * Math.exp(-t * 40)) * t) * Math.exp(-t * 16) * 0.8 + Math.sin(TAU * 1900 * t) * Math.exp(-t * 30) * 0.2 + rnd() * Math.exp(-t * 90) * 0.3;
    }
  });
  // tease: a rising, wobbling whine while a column stops slowly (a win could be coming)
  B.tease = make(1.4, (d, r) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, f = 300 * Math.pow(2, t * 1.3) * (1 + 0.03 * Math.sin(TAU * 9 * t));
      ph += TAU * f / r;
      d[i] = (Math.sin(ph) * 0.3 + Math.sin(ph * 2) * 0.1) * Math.min(1, t / 0.2) * Math.min(1, (1.4 - t) / 0.15);
    }
  });
  // mini: a single reel's quick re-spin: a fast ratchet that slows, then a bright ding
  B.mini = make(0.75, (d, r) => {
    const clicks = []; let tc = 0, gap = 0.022; while (tc < 0.5) { clicks.push(tc); tc += gap; gap *= 1.09; }
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const c of clicks) { const s = t - c; if (s > 0 && s < 0.02) v += (Math.sin(TAU * 3000 * s) * 0.3 + rnd() * 0.2) * Math.exp(-s * 300); }
      const s2 = t - 0.52; if (s2 > 0) v += (Math.sin(TAU * 1318 * s2) * 0.35 + Math.sin(TAU * 1976 * s2) * 0.18) * Math.exp(-s2 * 8);
      d[i] = v;
    }
  });
  // lock: a heavy metal clank and rattle of chain
  B.lock = make(0.8, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const [f, a, dk] of [[523, 0.3, 9], [1250, 0.22, 12], [2730, 0.12, 18], [140, 0.5, 20]]) v += Math.sin(TAU * f * t) * a * Math.exp(-t * dk);
      for (const h of [0.12, 0.2, 0.26]) { const s = t - h; if (s > 0) v += rnd() * 0.25 * Math.exp(-s * 80); }
      d[i] = v + rnd() * 0.3 * Math.exp(-t * 70);
    }
  });
  // charge: a small rising ding (a pip on a reel lights)
  B.charge = make(0.3, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = (Math.sin(TAU * 1568 * t) * 0.3 + Math.sin(TAU * 2093 * t) * 0.2 * (t > 0.06 ? 1 : 0)) * Math.exp(-t * 12); } });
  // wildconv: a reel turning WILD: a sweeping shimmer and a warm chord
  B.wildconv = make(1.1, (d, r) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r; lp += lpCoef(800 + 5000 * t, r) * (rnd() - lp);
      let v = 0; [392, 493.9, 587.3, 784].forEach((f, k) => { const s = t - k * 0.05; if (s > 0) v += Math.sin(TAU * f * s) * 0.13 * Math.exp(-s * 3); });
      d[i] = v + lp * 0.25 * Math.exp(-t * 4);
    }
  });
  // win: a payline fanfare: a bright brassy arpeggio with bells
  B.win = make(1.5, (d, r) => {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      notes.forEach((f, k) => {
        const s = t - k * 0.085; if (s <= 0) return;
        const e = Math.exp(-s * (k === notes.length - 1 ? 2.5 : 7));
        v += (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 2 * s) + 0.25 * Math.sin(TAU * f * 3 * s)) * 0.11 * e;
      });
      d[i] = v;
    }
  });
  // bigwin: a bigger fanfare for 4-5 in a row and multi-line wins: chords that climb
  B.bigwin = make(2.4, (d, r) => {
    const chords = [[261.6, 329.6, 392], [293.7, 370, 440], [329.6, 415.3, 493.9], [392, 493.9, 587.3, 784]];
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      chords.forEach((ch, k) => {
        const s = t - k * 0.22; if (s <= 0) return;
        const e = Math.min(1, s / 0.02) * Math.exp(-s * (k === 3 ? 1.4 : 5));
        ch.forEach(f => { v += (Math.sin(TAU * f * s) + 0.4 * Math.sin(TAU * f * 2 * s)) * 0.08 * e; });
      });
      for (const h of [0.9, 1.0, 1.1, 1.2]) { const s = t - h; if (s > 0) v += Math.sin(TAU * 2637 * s) * 0.08 * Math.exp(-s * 9); }
      d[i] = v;
    }
  });
  // scatter: the free-spins trigger: a gong, then a rising magic run
  B.scatter = make(2.6, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const [f, a] of [[98, 0.4], [147, 0.25], [196, 0.2], [261, 0.12]]) v += Math.sin(TAU * f * t * (1 + 0.004 * Math.sin(TAU * 3 * t))) * a * Math.exp(-t * 1.3);
      for (let k = 0; k < 12; k++) { const s = t - 0.4 - k * 0.07, f = 523.25 * Math.pow(2, k / 6); if (s > 0) v += Math.sin(TAU * f * s) * 0.09 * Math.exp(-s * 6); }
      d[i] = v * Math.min(1, t / 0.01);
    }
  });
  // dun1..dun4: the brass-and-timpani stabs as matching reels land on a line, each louder, higher and longer:
  // dun ... duun ... duuun ... DUUUUN (D, F#, A, high D: a fanfare that climbs)
  const brassHit = (f0, dur, peak, roll) => make(dur, (d, r) => {
    const voices = [[1, -0.004], [1, 0.004], [1.5, 0.002], [2, -0.003], [0.5, 0]];
    const ph = voices.map(() => Math.random());
    let a1 = 0, a2 = 0, noise = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r;
      let saw = 0;
      voices.forEach(([ratio, det], k) => { ph[k] += f0 * ratio * (1 + det) / r; saw += (2 * (ph[k] % 1) - 1) * (ratio === 0.5 ? 0.7 : 0.45); });
      const bright = Math.min(1, t / 0.04) * Math.exp(-t * 2.2 / dur) * 0.85 + 0.15;
      const k = lpCoef(f0 * (1.5 + 9 * bright), r);
      a1 += k * (saw - a1); a2 += k * (a1 - a2);
      const env = Math.min(1, t / 0.012) * Math.exp(-t * 2.6 / dur) * (1 - Math.pow(t / dur, 6));
      // timpani: a low boom that drops in pitch (a roll for the biggest one)
      let tim = 0;
      const hits = roll ? [0, 0.06, 0.12, 0.18, 0.24, 0.3] : [0];
      for (const h of hits) { const s2 = t - h; if (s2 > 0) tim += Math.sin(TAU * (f0 / 2) * s2 * (1 + 0.25 * Math.exp(-s2 * 30))) * Math.exp(-s2 * (roll ? 3 : 5)) * (roll ? 0.35 : 0.8); }
      noise += lpCoef(1800, r) * (rnd() - noise);
      d[i] = (a2 * 0.55 * env + tim * Math.exp(-t * 2) + noise * 0.5 * Math.exp(-t * 40)) * peak;
    }
  });
  B.dun1 = brassHit(146.83, 0.45, 0.55, false);
  B.dun2 = brassHit(185.0, 0.7, 0.7, false);
  B.dun3 = brassHit(220.0, 1.0, 0.85, false);
  B.dun4 = brassHit(293.66, 1.6, 1.0, true);
  // chime: a scatter landing (rate rises with each one)
  B.chime = make(0.9, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; let v = 0; for (const [m, a, dk] of [[1, 0.35, 4], [2.76, 0.18, 7], [5.4, 0.1, 11]]) v += Math.sin(TAU * 880 * m * t) * a * Math.exp(-t * dk); d[i] = v * Math.min(1, t / 0.003); } });
  // bell: the slot machine's ringing alarm bell (a clapper hitting a bell 22 times a second)
  B.bell = make(1.6, (d, r) => {
    const parts = [[1, 0.35], [2.32, 0.22], [4.25, 0.14], [6.63, 0.08]];
    for (let i = 0; i < d.length; i++) {
      const t = i / r, strike = 0.55 + 0.45 * Math.exp(-((t * 22) % 1) * 5);
      let v = 0; for (const [m, a] of parts) v += Math.sin(TAU * 1180 * m * t) * a;
      d[i] = v * strike * Math.min(1, t / 0.005) * (t > 1.2 ? Math.exp(-(t - 1.2) * 9) : 1) * 0.8;
    }
  });
  // coin: one coin dropping into the tray (played over and over, at random pitches, while a win counts up)
  B.coin = make(0.16, (d, r) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const [m, a] of [[1, 0.3], [1.47, 0.22], [2.09, 0.16], [2.56, 0.1]]) v += Math.sin(TAU * 3100 * m * t) * a;
      d[i] = v * Math.exp(-t * 28) + rnd() * 0.25 * Math.exp(-t * 300);
    }
  });
  // thunder: a lightning strike (the jackpot turning a piece into a special): crack, then rumble
  B.thunder = make(1.3, (d, r) => {
    let lp = 0, lp2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      lp += lpCoef(140 + 200 * Math.exp(-t * 3), r) * (n - lp); lp2 += lpCoef(4000, r) * (n - lp2);
      d[i] = lp * 3.2 * Math.exp(-t * 2.6) * (1 + 0.4 * Math.sin(TAU * 7 * t)) + lp2 * 0.9 * Math.exp(-t * 35) + Math.sin(TAU * 52 * t) * 0.4 * Math.exp(-t * 5);
    }
  });
  // ---- the big elemental hits (played over specials, wins and bonuses; each table has its element: elemSfx in art.js)
  // zap: a lightning strike: a white-hot crack, sizzling crackle, then a rolling rumble
  B.zap = make(2.4, (d, r) => {
    let lp = 0, hp = 0, rum = 0, rum2 = 0, prev = 0;
    const cracks = []; for (let k = 0; k < 14; k++) cracks.push([0.02 + Math.pow(Math.random(), 1.8) * 0.5, 0.3 + Math.random() * 0.7]);
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd();
      hp = n - prev * 0.97; prev = n; // bright hiss
      lp += lpCoef(2600, r) * (n - lp);
      rum += lpCoef(90 + 120 * Math.exp(-t * 2), r) * (n - rum); rum2 += lpCoef(60, r) * (rum - rum2);
      let crack = hp * 1.4 * Math.exp(-t * 28) + lp * 0.9 * Math.exp(-t * 9);
      for (const [c0, a] of cracks) { const s2 = t - c0; if (s2 > 0 && s2 < 0.03) crack += rnd() * a * (1 - s2 / 0.03); }
      const roll = rum2 * 9 * Math.min(1, t / 0.08) * Math.exp(-t * 1.5) * (1 + 0.5 * Math.sin(TAU * 3.3 * t) * Math.sin(TAU * 0.9 * t));
      d[i] = Math.tanh((crack + roll + Math.sin(TAU * 45 * t) * 0.5 * Math.exp(-t * 3)) * 1.3) * 0.95;
    }
  });
  // fire: a fireball: a rushing whoosh that swells into a roar, with spitting crackles
  B.fire = make(1.9, (d, r) => {
    let lp = 0, lp2 = 0, bp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r, n = rnd(), sw = Math.min(1, t / 0.25), env = sw * Math.exp(-Math.max(0, t - 0.35) * 2.2);
      const f = 300 + 1700 * sw * Math.exp(-Math.max(0, t - 0.3) * 1.5);
      lp += lpCoef(f, r) * (n - lp); lp2 += lpCoef(f * 0.35, r) * (lp - lp2); bp += lpCoef(140, r) * (n - bp);
      const flicker = 1 + 0.35 * Math.sin(TAU * 11 * t + Math.sin(TAU * 3 * t) * 2);
      let crk = 0; if (Math.random() < 0.0016 * env) crk = rnd() * 2.2; // spits and pops
      d[i] = Math.tanh(((lp - lp2) * 2.6 * flicker + bp * 5 + crk) * env * 1.2) * 0.9;
    }
  });
  // bubbles: a burst of bubbles rising (blips that glide up), over a deep watery gulp
  B.bubbles = make(1.6, (d, r) => {
    const bub = []; for (let k = 0; k < 26; k++) bub.push([Math.pow(Math.random(), 1.4) * 1.1, 300 + Math.random() * 900, 0.05 + Math.random() * 0.08, 0.15 + Math.random() * 0.25]);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const [b0, f0, len, a] of bub) { const s2 = t - b0; if (s2 > 0 && s2 < len) { const k = s2 / len; v += Math.sin(TAU * f0 * s2 * (1 + 2.2 * k)) * a * Math.sin(Math.PI * k); } }
      lp += lpCoef(220, r) * (rnd() - lp);
      const gulp = Math.sin(TAU * (70 + 60 * Math.exp(-t * 6)) * t) * 0.6 * Math.exp(-t * 5) + lp * 2.5 * Math.exp(-t * 3);
      d[i] = Math.tanh((v + gulp) * 1.1) * 0.9;
    }
  });
  // jackpot: the Treasure of Ra opens: a deep gong, a swelling choir-like chord and a shimmering run up
  B.jackpot = make(3.4, (d, r) => {
    const chord = [146.8, 220, 293.7, 370, 440, 587.3];
    for (let i = 0; i < d.length; i++) {
      const t = i / r; let v = 0;
      for (const [f, a] of [[73.4, 0.45], [110, 0.25], [164.8, 0.18], [233, 0.1]]) v += Math.sin(TAU * f * t * (1 + 0.003 * Math.sin(TAU * 2.5 * t))) * a * Math.exp(-t * 0.9);
      const sw = Math.min(1, t / 0.6) * Math.exp(-Math.max(0, t - 1.2) * 1.4);
      chord.forEach((f, k) => { v += (Math.sin(TAU * f * t + Math.sin(TAU * 5 * t + k) * 0.3) + 0.3 * Math.sin(TAU * f * 2 * t)) * 0.07 * sw; });
      for (let k = 0; k < 16; k++) { const s2 = t - 0.3 - k * 0.06, f = 587.3 * Math.pow(2, k / 8); if (s2 > 0) v += Math.sin(TAU * f * s2) * 0.06 * Math.exp(-s2 * 5); }
      d[i] = v * Math.min(1, t / 0.01);
    }
  });
  AUDIO.ready = true;
  const queue = Object.keys(B).filter(k => B[k].lazy);
  const next = () => { const k = queue.shift(); if (!k) return; if (B[k].lazy) B[k] = B[k].lazy(); setTimeout(next, 0); };
  setTimeout(next, 0);
  if (typeof MUSIC !== 'undefined') MUSIC.sync();
}
