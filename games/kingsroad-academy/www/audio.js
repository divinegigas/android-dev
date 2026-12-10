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
  if ((name === 'fanfare' || name === 'drawChord') && typeof musicDuck === 'function') musicDuck(name === 'fanfare' ? 4.3 : 2);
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
  // big brass: two detuned saw voices, a bright "bwah" attack that mellows, a small scoop up into the note
  const horn = (d, r, f, start, len, gain, voices = 2) => {
    const s0 = Math.floor(start * r), n = Math.floor(len * r), H = f > 600 ? 5 : 7;
    const ph = new Float64Array(H * 2);
    for (let i = 0; i < n && s0 + i < d.length; i++) {
      const t = i / r;
      const env = Math.min(1, t / 0.018) * (t > len - 0.06 ? Math.max(0, (len - t) / 0.06) : 1) * (0.8 + 0.35 * Math.exp(-t * 9));
      const bright = 0.35 + 0.65 * Math.exp(-t * 5), scoop = 1 - 0.025 * Math.exp(-t * 40);
      const vib = 1 + 0.005 * Math.sin(2 * Math.PI * 5.8 * t) * Math.min(1, Math.max(0, t - 0.25) * 2);
      let v = 0, bp = 1;
      for (let h = 1; h <= H; h++, bp *= bright) {
        const a = bp / h;
        for (let k = 0; k < voices; k++) {
          ph[h * 2 - 2 + k] += 2 * Math.PI * f * h * scoop * vib * (k ? 1.004 : voices > 1 ? 0.996 : 1) / r;
          v += Math.sin(ph[h * 2 - 2 + k]) * a * (voices > 1 ? 1 : 2);
        }
      }
      d[s0 + i] += v * 0.5 * gain * env;
    }
  };
  const snare = (d, r, start, gain) => {
    const s0 = Math.floor(start * r); let hp = 0, prev = 0;
    for (let i = 0; s0 + i < d.length && i < r * 0.18; i++) {
      const t = i / r, x = rnd(); hp = 0.7 * (hp + x - prev); prev = x;
      d[s0 + i] += (hp * 0.8 + Math.sin(2 * Math.PI * 190 * t) * 0.5 * Math.exp(-t * 40)) * gain * Math.exp(-t * 22);
    }
  };
  const crash = (d, r, start, gain) => {
    const s0 = Math.floor(start * r); let hp = 0, prev = 0;
    for (let i = 0; s0 + i < d.length; i++) {
      const t = i / r, x = rnd(); hp = 0.85 * (hp + x - prev); prev = x;
      d[s0 + i] += hp * gain * Math.exp(-t * 1.6) * Math.min(1, t * 400);
    }
  };
  // victory fanfare (checkmate wins, lesson and tier completes): an original brass call in C major at a
  // brisk march: a triplet run up into a stab, again a step higher, then a turn into a long held high note
  // over the full band with a snare roll, a cymbal crash and timpani.
  // (rendered a moment after the first tap, so that tap stays instant; nothing wins a game that fast)
  setTimeout(() => { B.fanfare = make(4.2, (d, r) => {
    const N = st => 261.63 * Math.pow(2, st / 12), g = 0.05, T3 = 0.135;
    // melody [semitones from middle C, start, length] with a harmony line a third/sixth below
    const mel = [[7, 0, 0.12], [9, T3, 0.12], [11, T3 * 2, 0.12], [12, 0.42, 0.34],
      [12, 0.84, 0.12], [14, 0.84 + T3, 0.12], [16, 0.84 + T3 * 2, 0.12], [17, 1.26, 0.34],
      [16, 1.68, 0.18], [14, 1.9, 0.18], [19, 2.12, 1.9]];
    const har = [[4, 0, 0.12], [5, T3, 0.12], [7, T3 * 2, 0.12], [7, 0.42, 0.34],
      [9, 0.84, 0.12], [11, 0.84 + T3, 0.12], [12, 0.84 + T3 * 2, 0.12], [12, 1.26, 0.34],
      [12, 1.68, 0.18], [11, 1.9, 0.18], [16, 2.12, 1.9]];
    mel.forEach(([n, s, l]) => horn(d, r, N(n), s, l, g * 1.35));
    har.forEach(([n, s, l]) => horn(d, r, N(n), s, l, g * 0.6, 1));
    // band stabs under the long notes, and the bass
    [[[0, 4, 7], 0.42, 0.3], [[5, 9, 12], 1.26, 0.3], [[7, 11, 14], 1.68, 0.4]].forEach(([ch, s, l]) => ch.forEach(n => horn(d, r, N(n - 12), s, l, g * 0.45, 1)));
    [[-24, 0.42, 0.34], [-19, 1.26, 0.34], [-17, 1.68, 0.4], [-24, 2.12, 1.9]].forEach(([n, s, l]) => horn(d, r, N(n), s, l, g * 0.9));
    // the big final chord
    [0, 4, 7, 12].forEach(n => horn(d, r, N(n), 2.12, 1.9, g * 0.75, 1));
    [-12, -5].forEach(n => horn(d, r, N(n), 2.12, 1.9, g * 0.6, 1));
    // drums: hits on the stabs, a roll into the last note, crash and timpani on it
    [0.42, 1.26].forEach(t => { snare(d, r, t, 0.16); timpani(d, r, t, 0.16); });
    for (let k = 0; k < 8; k++) snare(d, r, 1.68 + k * 0.055, 0.06 + k * 0.012);
    crash(d, r, 2.12, 0.16); timpani(d, r, 2.12, 0.22);
    for (let k = 0; k < 8; k++) timpani(d, r, 2.5 + k * 0.07, 0.07 * (1 - k / 9));
    // sparkle on top
    [0, 4, 7, 12, 16].forEach((n, k) => bell(1046.5 * Math.pow(2, n / 12), 1, 0.035)(d, r, Math.floor((2.16 + k * 0.06) * r)));
   }); }, 600);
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
