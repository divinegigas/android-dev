'use strict';
// Eldritch Sweeper: background music. Original tracks, written as patterns and synthesized live with Web Audio.
//
// A song is a list of bars; each bar has 16 steps (16th notes) per voice line.
// Note lines hold 16 space-separated tokens: '.' rest, 'n' or 'n:len' (semitones above the song root, held len
// steps), with an optional chord 'n:len^m'. Hit lines are 16 characters, 'x' = hit.
//   d  drone (two detuned saws an octave below the root, slow swell)     layer 1
//   w  wind (a swell of filtered noise; hit line)                         layer 1
//   p  pad: dark choir chords at the root                                 layer 1
//   u  sub bass pulses, two octaves down                                  layer 2
//   b  bells: glassy, two octaves up, long ring                           layer 2
//   o  low piano chords, an octave down                                   layer 2
//   s  strings: high trembling notes, an octave up                        layer 3
//   k  heartbeat thump (hit line)                                         layer 3
//   t  clock tick, metallic (hit line)                                    layer 4
//   g  grind: a harsh metallic drone (FM)                                 layer 4
// LAYERS: the deeper the place, the more layers play (the Shore 1 ... the Void 4); low sanity adds one.

const MUSIC_LAYER = { d: 1, w: 1, p: 1, u: 2, b: 2, o: 2, s: 3, k: 3, t: 4, g: 4 };
const CHORD = { M: [0, 4, 7], m: [0, 3, 7], d: [0, 3, 6], s: [0, 5, 7], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], a: [0, 4, 8], c: [0, 1, 7], t: [0, 6], o: [0, 7, 12] };

const SONGS = [];
(() => {
  // helpers: a held note filling a bar, tokens at given steps, hit lines
  const hold = (n, len = 16, ch = '') => { const a = Array(16).fill('.'); a[0] = n + ':' + len + (ch ? '^' + ch : ''); return a.join(' '); };
  const at = map => { const a = Array(16).fill('.'); for (const k in map) a[+k] = map[k]; return a.join(' '); };
  const hits = steps => { const a = Array(16).fill('.'); for (const s of steps) a[s] = 'x'; return a.join(''); };
  const HEART = hits([0, 3]), HEART2 = hits([0, 3, 8, 11]), TICK4 = hits([0, 4, 8, 12]), TICK8 = hits([0, 2, 4, 6, 8, 10, 12, 14]);

  // ---------------------------------------------------------------- THE TIDE WENT OUT (start)
  // D minor, 66 BPM. A slow sea of drone and choir; bells answer from far off.
  {
    const prog = [[0, 'm'], [-4, 'M'], [-7, 'm'], [-5, 'M']];
    const bells = [at({ 0: '12:6', 6: '10:4', 10: '7:6' }), at({ 2: '5:6', 8: '7:8' }), at({ 0: '10:6', 6: '9:4', 10: '5:6' }), at({ 4: '4:6', 10: '1:6' })];
    const bars = [];
    for (let rep = 0; rep < 2; rep++) prog.forEach(([n, ch], k) => bars.push({
      d: hold(n), p: hold(n, 16, ch), w: k % 2 ? '' : hits([0]),
      u: at({ 0: n + ':6', 8: n + ':6' }), b: bells[k], o: k === 3 ? at({ 0: '-5:12^M' }) : '',
      s: rep ? hold(n + 12 + (k % 2 ? 3 : 0), 16) : '', k: HEART, t: TICK4, g: k === 3 ? hold(1, 16) : '',
    }));
    SONGS.push({ id: 'tide', title: 'The Tide Went Out', style: 'D minor · 66 BPM', bpm: 66, root: 50, bars, unlock: { start: true } });
  }

  // ---------------------------------------------------------------- DROWNED BELLS (level 5)
  // F# minor, 58 BPM. Tolling bells under water, a sub that swells like a slow wave.
  {
    const prog = [[0, 'm'], [0, 'm'], [-2, 'M'], [-4, 'M'], [0, 'm'], [3, 'M'], [-2, 'M'], [-5, 'c']];
    const toll = [at({ 0: '0:8', 8: '7:8' }), at({ 0: '3:8', 8: '2:8' }), at({ 0: '-2:16' }), at({ 0: '-4:8', 8: '-5:8' })];
    const bars = prog.map(([n, ch], k) => ({
      d: hold(n), p: hold(n, 16, ch), w: k % 4 === 0 ? hits([0]) : '',
      u: at({ 0: n + ':14' }), b: toll[k % 4], o: k % 2 ? at({ 4: n + ':10^' + ch }) : '',
      s: k >= 4 ? at({ 0: (n + 15) + ':8', 8: (n + 14) + ':8' }) : '', k: hits([0, 4]), t: k % 2 ? TICK4 : '', g: k === 7 ? hold(6, 16) : '',
    }));
    SONGS.push({ id: 'drowned', title: 'Drowned Bells', style: 'F# minor · 58 BPM', bpm: 58, root: 54, bars, unlock: { level: 5 } });
  }

  // ---------------------------------------------------------------- THE COILING SKY (level 9)
  // A Phrygian, 72 BPM. Trembling strings that climb and slip back, a pulse that never settles.
  {
    const prog = [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'm'], [0, 'm'], [1, 'M'], [3, 'M'], [1, 'a']];
    const climb = [at({ 0: '12:4', 4: '13:4', 8: '15:4', 12: '13:4' }), at({ 0: '13:8', 8: '12:8' }), at({ 0: '12:4', 4: '15:4', 8: '17:4', 12: '15:4' }), at({ 0: '13:16' })];
    const bars = prog.map(([n, ch], k) => ({
      d: hold(n), p: hold(n, 16, ch), w: k % 2 ? '' : hits([8]),
      u: at({ 0: n + ':3', 6: n + ':3', 12: n + ':3' }), b: at({ 2: (n + 19) + ':3', 9: (n + 18) + ':3' }), o: '',
      s: climb[k % 4], k: HEART2, t: TICK8, g: k % 4 === 3 ? hold(n + 6, 16) : '',
    }));
    SONGS.push({ id: 'coil', title: 'The Coiling Sky', style: 'A Phrygian · 72 BPM', bpm: 72, root: 57, bars, unlock: { level: 9 } });
  }

  // ---------------------------------------------------------------- WRONG STARS (level 13)
  // E, whole-tone and tritones, 80 BPM. Cold bell arpeggios that never resolve.
  {
    const arps = [at({ 0: '0', 2: '4', 4: '8', 6: '10', 8: '6', 10: '2', 12: '8', 14: '4' }), at({ 0: '6', 2: '10', 4: '14', 6: '12', 8: '8', 10: '4', 12: '6', 14: '2' })];
    const bars = [];
    for (let k = 0; k < 8; k++) bars.push({
      d: hold(k % 4 < 2 ? 0 : 6), p: hold(k % 4 < 2 ? 0 : 6, 16, k % 2 ? 't' : 'a'), w: k % 4 === 0 ? hits([0]) : '',
      u: at({ 0: (k % 4 < 2 ? 0 : 6) + ':4', 10: (k % 4 < 2 ? 0 : 6) + ':4' }), b: arps[k % 2], o: k % 4 === 3 ? at({ 0: '-6:16^t' }) : '',
      s: at({ 0: (k % 2 ? 18 : 16) + ':16' }), k: hits([0, 6, 10]), t: TICK8, g: k % 2 ? hold(1, 16) : '',
    });
    SONGS.push({ id: 'stars', title: 'Wrong Stars', style: 'E whole-tone · 80 BPM', bpm: 80, root: 52, bars, unlock: { level: 13 } });
  }

  // ---------------------------------------------------------------- PRISMATIC HYMN (level 17)
  // C minor, 54 BPM. A choir sinking by half steps, bells like broken glass.
  {
    const prog = [[0, 'm'], [-1, 'M'], [-2, 'm'], [-3, 'M'], [-4, 'm'], [-5, 'd'], [-7, 'M'], [-1, 'd']];
    const bars = prog.map(([n, ch], k) => ({
      d: hold(n), p: hold(n, 16, ch), w: hits([0]),
      u: at({ 0: n + ':16' }), b: at({ 0: (n + 12) + ':5', 5: (n + 15) + ':5', 10: (n + 19) + ':6' }), o: at({ 8: n + ':8^' + ch }),
      s: at({ 0: (n + 12) + ':8', 8: (n + 11) + ':8' }), k: hits([0, 8]), t: TICK4, g: k >= 4 ? hold(n + 1, 16) : '',
    }));
    SONGS.push({ id: 'hymn', title: 'Prismatic Hymn', style: 'C minor · 54 BPM', bpm: 54, root: 48, bars, unlock: { level: 17 } });
  }

  // ---------------------------------------------------------------- THE UNSEALED (finish the campaign)
  // G minor, 92 BPM. A grinding march: the heaviest thing here.
  {
    const prog = [[0, 'm'], [0, 'm'], [3, 'M'], [1, 'c'], [0, 'm'], [-2, 'M'], [-4, 'M'], [-5, 'M']];
    const bars = prog.map(([n, ch], k) => ({
      d: hold(n), p: hold(n, 16, ch), w: k % 4 === 0 ? hits([0]) : '',
      u: at({ 0: n + ':2', 3: n + ':2', 6: n + ':2', 8: n + ':2', 11: n + ':2', 14: n + ':2' }),
      b: at({ 0: (n + 12) + ':4', 12: (n + 13) + ':4' }), o: at({ 0: n + ':4^' + ch, 8: n + ':4^' + ch }),
      s: at({ 0: (n + 12) + ':4', 4: (n + 15) + ':4', 8: (n + 13) + ':8' }), k: hits([0, 3, 8, 11]), t: TICK8, g: hold(n + 6, 16),
    }));
    SONGS.push({ id: 'unsealed', title: 'The Unsealed', style: 'G minor · 92 BPM', bpm: 92, root: 55, bars, unlock: { complete: true } });
  }

  // ---------------------------------------------------------------- HALE'S SILENCE (3 Free Mode boards)
  // B minor, 60 BPM. A lone piano lament with breath between the notes.
  {
    const prog = [[0, 'm'], [-5, 'M'], [-2, 'M'], [-7, 'M']];
    const tune = [at({ 0: '7:4', 4: '5:4', 8: '3:8' }), at({ 0: '2:4', 4: '3:4', 8: '-2:8' }), at({ 0: '5:4', 4: '7:4', 8: '10:8' }), at({ 0: '9:12', 12: '7:4' })];
    const bars = [];
    for (let rep = 0; rep < 2; rep++) prog.forEach(([n, ch], k) => bars.push({
      d: hold(n), p: rep ? hold(n, 16, ch) : '', w: k === 0 ? hits([0]) : '',
      u: '', b: rep ? at({ 12: (n + 24) + ':4' }) : '', o: tune[k].replace(/(-?\d+):(\d+)/g, (m, a, l) => (+a + 12) + ':' + l),
      s: rep ? at({ 0: (n + 24) + ':16' }) : '', k: '', t: '', g: '',
    }));
    SONGS.push({ id: 'hale', title: "Hale's Silence", style: 'B minor · 60 BPM', bpm: 60, root: 47, gain: 1.7, bars, unlock: { freeWins: 3 } });
  }

  // ---------------------------------------------------------------- A TIDE OF TEETH (10 Free Mode boards)
  // D minor, 104 BPM. A driving low ostinato that keeps biting.
  {
    const riff = at({ 0: '0:2', 2: '0:1', 3: '3:2', 6: '0:1', 7: '1:2', 10: '0:2', 12: '6:2', 14: '5:2' });
    const bars = [];
    for (let k = 0; k < 8; k++) {
      const n = [0, 0, -2, -2, 0, 0, 1, -1][k];
      bars.push({
        d: hold(n), p: k % 2 ? '' : hold(n, 16, 'm'), w: k % 4 === 0 ? hits([0]) : '',
        u: riff.replace(/(-?\d+):(\d+)/g, (m, a, l) => (+a + n) + ':' + l), b: k % 2 ? at({ 8: '12:4', 12: '13:4' }) : '', o: riff.replace(/(-?\d+):(\d+)/g, (m, a, l) => (+a + n) + ':' + l),
        s: k >= 4 ? at({ 0: '24:2', 2: '25:2', 4: '24:2', 6: '25:2', 8: '24:2', 10: '25:2', 12: '27:4' }) : '', k: hits([0, 4, 8, 12]), t: TICK8, g: hold(n + 6, 16),
      });
    }
    SONGS.push({ id: 'teeth', title: 'A Tide of Teeth', style: 'D minor · 104 BPM', bpm: 104, root: 50, bars, unlock: { freeWins: 10 } });
  }

  // ---------------------------------------------------------------- CATHEDRAL OF EYES (25 Free Mode boards)
  // E minor, 63 BPM. A vast organ-like choir and bells that open like a great door.
  {
    const prog = [[0, 'm'], [-4, 'M'], [-9, 'M'], [-5, 'M'], [0, 'm'], [-2, 'M'], [-4, 'M7'], [-5, 's']];
    const bars = prog.map(([n, ch], k) => ({
      d: hold(n), p: hold(n, 16, ch), w: k % 4 === 0 ? hits([0]) : '',
      u: at({ 0: n + ':16' }), b: at({ 0: (n + 12) + ':4', 4: (n + 19) + ':4', 8: (n + 24) + ':8' }), o: at({ 0: n + ':16^' + ch }),
      s: at({ 0: (n + 24) + ':16' }), k: hits([0]), t: '', g: '',
    }));
    SONGS.push({ id: 'cathedral', title: 'Cathedral of Eyes', style: 'E minor · 63 BPM', bpm: 63, root: 52, bars, unlock: { freeWins: 25 } });
  }
})();

// ---------------------------------------------------------------- the synthesizer
function parseLine(str) {
  if (!str) return null;
  const toks = str.trim().split(/\s+/);
  if (toks.length === 1 && /^[x.]{16}$/.test(toks[0])) return toks[0].split('').map(ch => ch === 'x');
  return toks.map(t => {
    if (t === '.' || t === '') return null;
    const m = /^(-?\d+)(?::(\d+))?(?:\^(\w+))?$/.exec(t);
    return m ? { n: +m[1], len: +(m[2] || 1), ch: m[3] || null } : null;
  });
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

class MusicPlayer {
  constructor(ctx, dest, song) {
    this.ctx = ctx; this.song = song;
    this.bars = song.bars.map(b => { const o = {}; for (const k in b) o[k] = parseLine(b[k]); return o; });
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.vol = 0.6 * (song.gain || 1);
    this.out.gain.setTargetAtTime(this.vol, ctx.currentTime, 1.2); // fade in
    this.out.connect(dest);
    this.stepDur = 60 / song.bpm / 4;
    this.bar = 0; this.step = 0; this.next = 0; this.level = 2;
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n * 2, n);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a big dark room: a generated impulse response
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(n * 3.2), n);
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 2.6); }
    this.verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    this.verb.connect(wet); wet.connect(this.out);
    this.dry = ctx.createGain(); this.dry.gain.value = 1; this.dry.connect(this.out);
    this.dry.connect(this.verb);
  }
  start(t) { this.next = t; this.bar = 0; this.step = 0; }
  stop(t) { this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => this.out.disconnect(), 3000); }
  tick(until) {
    while (this.next < until) {
      this.playStep(this.bars[this.bar], this.step, this.next);
      this.next += this.stepDur;
      if (++this.step >= 16) { this.step = 0; this.bar = (this.bar + 1) % this.bars.length; }
    }
  }
  on(line) { return MUSIC_LAYER[line] <= this.level; }
  playStep(bar, i, t) {
    const sd = this.stepDur, root = this.song.root, N = (line, off) => { const a = bar[line]; return a && this.on(line) && a[i] ? a[i] : null; };
    let x;
    if ((x = N('d'))) this.drone(t, root - 12 + x.n, sd * x.len);
    if ((x = N('p'))) this.pad(t, root + x.n, CHORD[x.ch || 'm'], sd * x.len);
    if ((x = N('u'))) this.sub(t, root - 24 + x.n, sd * x.len);
    if ((x = N('b'))) this.bell(t, root + 24 + x.n);
    if ((x = N('o'))) this.piano(t, root - 12 + x.n, CHORD[x.ch || 'o'], sd * x.len);
    if ((x = N('s'))) this.string(t, root + 12 + x.n, sd * x.len);
    if ((x = N('g'))) this.grind(t, root - 12 + x.n, sd * x.len);
    if (bar.w && this.on('w') && bar.w[i]) this.wind(t, sd * 16);
    if (bar.k && this.on('k') && bar.k[i]) this.heart(t);
    if (bar.t && this.on('t') && bar.t[i]) this.tickHit(t);
  }

  env(t, peak, attack, hold, release) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return g;
  }
  osc(type, freq, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  lp(freq, q = 0.7) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; return f; }

  drone(t, note, dur) {
    const f = this.lp(260, 2), g = this.env(t, 0.075, Math.min(1.6, dur * 0.4), dur * 0.5, 2.2);
    f.connect(g); g.connect(this.dry);
    for (const det of [-9, 9]) this.osc('sawtooth', mtof(note), t, dur + 2.4, f, det);
    this.osc('sine', mtof(note - 12), t, dur + 2.4, g);
  }
  pad(t, note, chord, dur) {
    const f = this.lp(820, 0.9), g = this.env(t, 0.03, Math.min(1.2, dur * 0.35), dur * 0.5, 1.8);
    f.connect(g); g.connect(this.dry);
    for (const k of chord) { this.osc('sawtooth', mtof(note + k), t, dur + 2, f, -6); this.osc('triangle', mtof(note + k), t, dur + 2, f, 6); }
  }
  sub(t, note, dur) {
    const g = this.env(t, 0.22, 0.03, Math.max(0.05, dur * 0.4), Math.max(0.3, dur * 0.6));
    g.connect(this.dry); this.osc('sine', mtof(note), t, dur + 0.6, g);
  }
  bell(t, note) {
    const f = mtof(note), g = this.ctx.createGain(); g.gain.value = 1; g.connect(this.dry);
    [[1, 0.05, 3.2], [2.76, 0.022, 1.6], [5.4, 0.01, 0.8]].forEach(([r, a, rel]) => { const e = this.env(t, a, 0.003, 0.02, rel); e.connect(g); this.osc('sine', f * r, t, rel + 0.1, e); });
  }
  piano(t, note, chord, dur) {
    for (const k of chord) {
      const e = this.env(t, 0.05, 0.004, 0.05, Math.min(3, dur + 1)); e.connect(this.dry);
      const f = mtof(note + k);
      this.osc('triangle', f, t, Math.min(3, dur + 1.1), e); this.osc('sine', f * 2, t, 1.2, e);
    }
  }
  string(t, note, dur) {
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.9;
    const trem = this.ctx.createGain(); trem.gain.value = 0.6;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 8.5; const lg = this.ctx.createGain(); lg.gain.value = 0.4;
    lfo.connect(lg); lg.connect(trem.gain); lfo.start(t); lfo.stop(t + dur + 1);
    const g = this.env(t, 0.03, 0.35, Math.max(0.05, dur * 0.6), 0.9);
    bp.connect(trem); trem.connect(g); g.connect(this.dry);
    const o = this.osc('sawtooth', mtof(note), t, dur + 1, bp);
    const vib = this.ctx.createOscillator(); vib.frequency.value = 5.2; const vg = this.ctx.createGain(); vg.gain.value = 9;
    vib.connect(vg); vg.connect(o.detune); vib.start(t); vib.stop(t + dur + 1);
  }
  grind(t, note, dur) {
    const f = this.lp(1100, 3), g = this.env(t, 0.018, Math.min(1, dur * 0.3), dur * 0.5, 1.2);
    f.connect(g); g.connect(this.dry);
    const car = this.osc('sawtooth', mtof(note), t, dur + 1.3, f);
    const mod = this.ctx.createOscillator(); mod.frequency.value = mtof(note) * 1.414; const mg = this.ctx.createGain(); mg.gain.value = mtof(note) * 2.5;
    mod.connect(mg); mg.connect(car.frequency); mod.start(t); mod.stop(t + dur + 1.3);
  }
  wind(t, dur) {
    const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t); bp.frequency.linearRampToValueAtTime(900, t + dur * 0.5); bp.frequency.linearRampToValueAtTime(320, t + dur);
    const g = this.env(t, 0.06, dur * 0.45, 0.05, dur * 0.5);
    src.connect(bp); bp.connect(g); g.connect(this.dry);
    src.start(t, Math.random()); src.stop(t + dur + 0.1);
  }
  heart(t) {
    for (const [d, a] of [[0, 0.3], [0.17, 0.2]]) {
      const g = this.env(t + d, a, 0.004, 0.02, 0.28); g.connect(this.out);
      const o = this.osc('sine', 70, t + d, 0.35, g); o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + 0.2);
    }
  }
  tickHit(t) {
    const g = this.env(t, 0.02, 0.001, 0.005, 0.07); g.connect(this.dry);
    this.osc('square', 1900, t, 0.09, g); this.osc('square', 2870, t, 0.09, g);
  }
}

// ---------------------------------------------------------------- what plays, and how intensely
const MUSIC = { player: null, bus: null, timer: null, songId: null, level: 2, preview: null };
const PLACE_TRACK = { beach: 'tide', water: 'drowned', sky: 'coil', space: 'stars', void: 'hymn' };
const PLACE_LEVEL = { beach: 1, water: 2, sky: 3, space: 3, void: 4 };
const songById = id => SONGS.find(s => s.id === id) || SONGS[0];
const trackUnlocked = id => (SAVE.tracks || []).includes(id);

/** The track for a place: the chosen one, or (on "match the place") the place's own track if earned. */
function trackFor(place) {
  if (SAVE.track && SAVE.track !== 'auto' && trackUnlocked(SAVE.track)) return SAVE.track;
  const want = PLACE_TRACK[place] || 'tide';
  if (trackUnlocked(want)) return want;
  const order = ['hymn', 'stars', 'coil', 'drowned', 'tide']; // the deepest earned so far
  return order.find(trackUnlocked) || 'tide';
}
function musicPlay(id, level = MUSIC.level) {
  MUSIC.level = level;
  if (MUSIC.player) MUSIC.player.level = level;
  if (!AUDIO.ctx || MUSIC.songId === id) return;
  const ctx = AUDIO.ctx;
  if (!MUSIC.bus) { MUSIC.bus = ctx.createGain(); MUSIC.bus.gain.value = SAVE.music ? 1 : 0; MUSIC.bus.connect(AUDIO.master); }
  if (MUSIC.player) MUSIC.player.stop(ctx.currentTime);
  MUSIC.songId = id;
  MUSIC.player = new MusicPlayer(ctx, MUSIC.bus, songById(id));
  MUSIC.player.level = level;
  MUSIC.player.start(ctx.currentTime + 0.1);
  if (!MUSIC.timer) MUSIC.timer = setInterval(() => { if (MUSIC.player && AUDIO.ctx) MUSIC.player.tick(AUDIO.ctx.currentTime + 0.4); }, 60);
}
function musicApplyVolume() { if (MUSIC.bus) MUSIC.bus.gain.setTargetAtTime(SAVE.music ? 1 : 0, AUDIO.ctx.currentTime, 0.3); }
/** Quieten the music for a moment (scares, the game over). */
function musicDuck(seconds, to = 0.15) {
  if (!MUSIC.bus || !SAVE.music) return;
  const g = MUSIC.bus.gain, t = AUDIO.ctx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + 0.15);
  g.setValueAtTime(to, t + seconds); g.linearRampToValueAtTime(1, t + seconds + 1.5);
}

// ---------------------------------------------------------------- earning tracks
/** Tracks earned by the save so far (they stay earned through a campaign reset). */
function earnTracks() {
  const got = new Set(SAVE.tracks || []), out = [];
  for (const s of SONGS) {
    const u = s.unlock, ok = u.start || (u.level && (SAVE.complete || (SAVE.maxLevel || 1) >= u.level)) || (u.complete && SAVE.complete) || (u.freeWins && (SAVE.freeWins || 0) >= u.freeWins);
    if (ok && !got.has(s.id)) { got.add(s.id); out.push(s.id); }
  }
  SAVE.tracks = [...got];
  if (out.length) saveNow();
  return out; // the ones newly earned
}
const trackHow = s => s.unlock.start ? 'yours from the start' : s.unlock.level ? 'reach level ' + ROMAN[s.unlock.level] : s.unlock.complete ? 'finish the campaign' : `win ${s.unlock.freeWins} Free Mode boards`;

if (typeof module !== 'undefined') module.exports = { SONGS, MUSIC_LAYER, CHORD, parseLine, MusicPlayer, trackFor, earnTracks, trackHow, PLACE_TRACK };
