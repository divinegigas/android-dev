'use strict';
// Kingsroad Academy: background music, played live by a small synth (no audio files).
// Each track is a 4-chord progression plus patterns for drums, bass, chords and a melody, arranged over a
// 16-bar cycle (intro, full, breakdown) so it doesn't feel like a short loop.
// The engine works on any audio context, so tests can render a track offline and measure it.

const MUSIC = { ctx: null, bus: null, track: null, timer: 0, nextT: 0, step: 0, notes: 0, duckUntil: 0 };
const MUSIC_LEVEL = 0.34;          // overall music volume under the sound effects
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const trackLevel = () => MUSIC_LEVEL * ((TRACKS[MUSIC.track] || {}).level || 1);

// ---------------------------------------------------------------- the tracks
// chords: one per bar (MIDI notes); bass: one root per bar; melody: [step in the 4-bar phrase (0-63), note, length in steps]
const TRACKS = {
  hall: { // lo-fi: lazy swung beat, warm keys, a harp now and then, vinyl crackle
    bpm: 76, swing: 0.62, cutoff: 9000, crackle: true, level: 1.9,
    chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]],
    bass: [41, 40, 38, 36],
    melody: [[0, 76, 3], [3, 72, 3], [6, 69, 4], [12, 67, 2], [16, 71, 6], [22, 67, 2], [26, 64, 4],
      [32, 69, 3], [35, 72, 3], [38, 74, 6], [44, 77, 2], [46, 76, 2], [48, 74, 2], [50, 71, 4], [54, 67, 6]].map(([p, m, d]) => [p, m + 12, d]),
    play(b, s, t, sec) {
      const intro = sec < 4, brk = sec >= 12;
      // drums
      if (!intro || sec >= 2) {
        if (s === 0 || s === 10 || (s === 7 && b % 2)) kick(t, brk ? 0.4 : 0.6, 0.9);
        if ((s === 4 || s === 12) && !(brk && s === 4)) snare(t, 0.34, 'soft');
        if (s % 2 === 0) hat(t, s % 4 === 2 ? 0.2 : 0.11);
        if (s === 14 && b % 4 === 3) hat(t, 0.12, true);
      }
      // bass
      if (!intro && (s === 0 || s === 10)) bassNote(TRACKS.hall.bass[b % 4] + 12, t, s === 0 ? 1.1 : 0.5, 0.22, 'round');
      // keys: a chord at the top of the bar, a short push before beat 3
      const ch = TRACKS.hall.chords[b % 4];
      if (s === 0) keys(ch, t, 2.2, intro ? 0.2 : 0.24);
      if (s === 7 && !intro) keys(ch, t, 0.35, 0.12);
      // melody in the full section, harp arpeggios in the breakdown
      if (sec >= 4 && sec < 12) melodyAt(TRACKS.hall.melody, b, s, t, (m, d) => bell(m, t, d, 0.12));
      if (brk && s % 2 === 0) pluck(ch[(s / 2) % ch.length] + (s >= 8 ? 12 : 0), t, 0.5, 0.07);
    },
  },
  tourney: { // a swaggering march: boom-bap drums, brass stabs, a horn melody
    bpm: 88, swing: 0.54, cutoff: 10000,
    chords: [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]],
    bass: [38, 34, 36, 33],
    melody: [[0, 69, 6], [6, 74, 2], [8, 72, 2], [10, 69, 4], [16, 70, 6], [22, 65, 2], [24, 74, 8],
      [32, 72, 4], [36, 76, 4], [40, 79, 4], [44, 76, 4], [48, 73, 6], [54, 76, 2], [56, 69, 8]],
    play(b, s, t, sec) {
      const intro = sec < 2, brk = sec >= 12;
      if (!intro) {
        if (s === 0 || s === 8 || s === 11) kick(t, 0.85, 1);
        if (s === 4 || s === 12) snare(t, 0.42, 'big');
        if (s % 2 === 0 && !brk) hat(t, s % 4 === 0 ? 0.08 : 0.13);
        if (b % 4 === 3 && s >= 12) tom(52 - (s - 12) * 3, t, 0.4); // a fill into the next phrase
      } else if (s % 4 === 0) tom(45, t, 0.35); // timpani-ish intro
      const ch = TRACKS.tourney.chords[b % 4];
      if (!intro && (s === 0 || s === 8 || s === 11)) bassNote(TRACKS.tourney.bass[b % 4] + 12, t, s === 0 ? 0.6 : 0.3, 0.3, 'saw');
      if (s === 0) strings(ch, t, 2.8, brk ? 0.11 : 0.08);
      if (!brk && (s === 0 || s === 3) && b % 2 === 0) brass(ch, t, s === 0 ? 0.3 : 0.18, 0.12);
      if (sec >= 4 && sec < 12) melodyAt(TRACKS.tourney.melody, b, s, t, (m, d) => horn(m, t, d, 0.12));
    },
  },
  arcade: { // synthwave: four on the floor, pulsing bass, a bright arpeggio with echoes
    bpm: 104, swing: 0.5, cutoff: 11000, delay: true,
    chords: [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]],
    bass: [45, 41, 48, 43],
    melody: [[0, 76, 4], [4, 81, 4], [8, 79, 2], [10, 76, 6], [16, 77, 4], [20, 76, 2], [22, 72, 2], [24, 69, 8],
      [32, 79, 4], [36, 76, 4], [40, 72, 2], [42, 74, 2], [44, 76, 4], [48, 74, 6], [54, 71, 2], [56, 67, 8]],
    play(b, s, t, sec) {
      const intro = sec < 4, brk = sec >= 12;
      if (!brk || sec >= 14) {
        if (s % 4 === 0 && (!intro || sec >= 2)) kick(t, 0.8, 1.1);
        if ((s === 4 || s === 12) && !intro) snare(t, 0.36, 'gated');
        if (s % 4 === 2) hat(t, 0.15, true);
        else if (!intro) hat(t, 0.06);
      }
      const ch = TRACKS.arcade.chords[b % 4];
      if (!intro && s % 2 === 0) bassNote(TRACKS.arcade.bass[b % 4], t, 0.16, s % 4 === 0 ? 0.3 : 0.22, 'saw');
      if (s === 0) pad(ch, t, 2.4, intro || brk ? 0.11 : 0.07);
      if (!intro) arp(ch[s % ch.length] + 12 + (Math.floor(s / 3) % 2) * 12, t, 0.12, brk ? 0.07 : 0.05);
      if (sec >= 4 && sec < 12 && sec % 8 >= 4) melodyAt(TRACKS.arcade.melody, b, s, t, (m, d) => lead(m, t, d, 0.1));
    },
  },
};

// ---------------------------------------------------------------- instruments (all scheduled at time t)
function env(g, t, a, peak, d, hold = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  if (hold) g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
}
function osc(type, freq, t, stop, dest, detune = 0) {
  const o = MUSIC.ctx.createOscillator();
  o.type = type; o.frequency.value = freq; o.detune.value = detune;
  o.connect(dest); o.start(t); o.stop(stop);
  MUSIC.notes++;
  return o;
}
function gainTo(dest, wet = 0) {
  const g = MUSIC.ctx.createGain(); g.connect(dest);
  if (wet && MUSIC.verb) { const s = MUSIC.ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(MUSIC.verb); }
  return g;
}
function lowpass(freq, q, dest) { const f = MUSIC.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; f.connect(dest); return f; }
function noiseSrc(t, dur, dest) {
  const s = MUSIC.ctx.createBufferSource(); s.buffer = MUSIC.noise; s.connect(dest); s.start(t, Math.random() * 0.5, dur); MUSIC.notes++; return s;
}
function kick(t, v, punch) {
  const g = gainTo(MUSIC.bus); env(g, t, 0.003, v, 0.32);
  const o = osc('sine', 150 * punch, t, t + 0.4, g);
  o.frequency.setValueAtTime(150 * punch, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
  const c = gainTo(MUSIC.bus); env(c, t, 0.001, v * 0.25, 0.02); osc('triangle', 900, t, t + 0.03, c); // beater click
}
function snare(t, v, kind) {
  const wet = kind === 'big' ? 0.45 : kind === 'gated' ? 0.5 : 0.25;
  const g = gainTo(MUSIC.bus, wet); env(g, t, 0.002, v, kind === 'gated' ? 0.16 : kind === 'soft' ? 0.13 : 0.22);
  const hp = MUSIC.ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = kind === 'soft' ? 2200 : 1800; hp.Q.value = 0.7; hp.connect(g);
  noiseSrc(t, 0.3, hp);
  const b = gainTo(MUSIC.bus); env(b, t, 0.002, v * 0.5, 0.09); osc('triangle', kind === 'soft' ? 190 : 175, t, t + 0.12, b);
}
function hat(t, v, open) {
  const g = gainTo(MUSIC.bus, 0.08); env(g, t, 0.001, v, open ? 0.18 : 0.035);
  const hp = MUSIC.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000; hp.connect(g);
  noiseSrc(t, open ? 0.25 : 0.06, hp);
}
function tom(m, t, v) {
  const g = gainTo(MUSIC.bus, 0.3); env(g, t, 0.003, v, 0.35);
  const o = osc('sine', mtof(m), t, t + 0.45, g); o.frequency.exponentialRampToValueAtTime(mtof(m) * 0.6, t + 0.3);
}
function bassNote(m, t, dur, v, kind) {
  const f = lowpass(kind === 'saw' ? 520 : 380, kind === 'saw' ? 6 : 1, MUSIC.bus), g = MUSIC.ctx.createGain(); g.connect(f);
  env(g, t, 0.008, v, Math.max(0.08, dur), 0);
  osc(kind === 'saw' ? 'sawtooth' : 'triangle', mtof(m), t, t + dur + 0.2, g);
  osc('sine', mtof(m), t, t + dur + 0.2, g); // a solid fundamental
  if (kind === 'saw') { f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(380, t + 0.15); }
}
function keys(chord, t, dur, v) { // a soft electric piano: sine with a bell-ish overtone that fades fast
  chord.forEach((m, i) => {
    const tt = t + i * 0.012; // a gentle strum
    const g = gainTo(MUSIC.bus, 0.3); env(g, tt, 0.01, v / chord.length * 1.6, dur);
    osc('sine', mtof(m), tt, tt + dur + 0.1, g, (i % 2 ? 4 : -4));
    const o2 = gainTo(MUSIC.bus, 0.3); env(o2, tt, 0.004, v / chord.length * 0.5, 0.25);
    osc('sine', mtof(m) * 4.01, tt, tt + 0.3, o2);
  });
}
function bell(m, t, steps, v) {
  const dur = steps * MUSIC.stepSec;
  const g = gainTo(MUSIC.bus, 0.4); env(g, t, 0.006, v, dur + 0.4);
  osc('sine', mtof(m), t, t + dur + 0.5, g);
  const h = gainTo(MUSIC.bus, 0.4); env(h, t, 0.003, v * 0.35, 0.35);
  osc('triangle', mtof(m) * 2, t, t + 0.4, h);
}
function pluck(m, t, dur, v) { // a harp-like pluck
  const f = lowpass(3000, 1, MUSIC.bus), g = gainTo(f, 0.5); env(g, t, 0.003, v, dur);
  f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(800, t + dur);
  osc('triangle', mtof(m), t, t + dur + 0.05, g);
}
function strings(chord, t, dur, v) {
  const f = lowpass(1600, 0.5, MUSIC.bus), g = gainTo(f, 0.5);
  env(g, t, 0.5, v, 0.8, dur - 0.9);
  chord.forEach((m, i) => { osc('sawtooth', mtof(m), t, t + dur + 0.2, g, -7); osc('sawtooth', mtof(m), t, t + dur + 0.2, g, 7 + i); });
}
function brass(chord, t, dur, v) {
  const f = lowpass(600, 2, MUSIC.bus), g = gainTo(f, 0.35); env(g, t, 0.02, v, dur);
  f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.06); f.frequency.exponentialRampToValueAtTime(900, t + dur);
  chord.slice(1).forEach(m => { osc('sawtooth', mtof(m + 12), t, t + dur + 0.1, g, -5); osc('sawtooth', mtof(m + 12), t, t + dur + 0.1, g, 5); });
}
function horn(m, t, steps, v) {
  const dur = steps * MUSIC.stepSec;
  const f = lowpass(1200, 1.5, MUSIC.bus), g = gainTo(f, 0.4);
  env(g, t, 0.06, v, 0.25, Math.max(0, dur - 0.2));
  const o = osc('sawtooth', mtof(m), t, t + dur + 0.4, g);
  const lfo = MUSIC.ctx.createOscillator(), lg = MUSIC.ctx.createGain(); lfo.frequency.value = 5; lg.gain.value = 6; // vibrato
  lfo.connect(lg); lg.connect(o.detune); lfo.start(t + 0.15); lfo.stop(t + dur + 0.4);
  osc('square', mtof(m), t, t + dur + 0.4, g).detune.value = 3;
}
function pad(chord, t, dur, v) {
  const f = lowpass(1800, 1, MUSIC.bus), g = gainTo(f, 0.5); env(g, t, 0.35, v, 0.6, dur - 0.7);
  chord.forEach(m => { osc('sawtooth', mtof(m), t, t + dur + 0.2, g, -9); osc('sawtooth', mtof(m), t, t + dur + 0.2, g, 9); });
}
function arp(m, t, dur, v) {
  const f = lowpass(2600, 3, MUSIC.echo || MUSIC.bus), g = MUSIC.ctx.createGain(); g.connect(f);
  env(g, t, 0.003, v, dur);
  osc('square', mtof(m), t, t + dur + 0.05, g);
}
function lead(m, t, steps, v) {
  const dur = steps * MUSIC.stepSec;
  const f = lowpass(3200, 2, MUSIC.echo || MUSIC.bus), g = gainTo(f, 0.4); env(g, t, 0.02, v, 0.2, Math.max(0, dur - 0.15));
  osc('sawtooth', mtof(m), t, t + dur + 0.3, g, -6); osc('sawtooth', mtof(m), t, t + dur + 0.3, g, 6);
}
function melodyAt(mel, bar, s, t, fn) {
  const pos = (bar % 4) * 16 + s;
  for (const [p, m, d] of mel) if (p === pos) fn(m, d);
}

// ---------------------------------------------------------------- the engine
/** Builds a track's sound chain on `ctx`, ending at `dest`. */
function musicChain(ctx, dest, tr) {
  MUSIC.ctx = ctx;
  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = tr.cutoff; tone.connect(out);
  const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(tone);
  // reverb: a decaying noise tail
  const R = ctx.sampleRate, len = Math.floor(R * 1.8), ir = ctx.createBuffer(2, len, R);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const vg = ctx.createGain(); vg.gain.value = 0.35; verb.connect(vg); vg.connect(tone);
  // noise for drums
  const nz = ctx.createBuffer(1, R, R), nd = nz.getChannelData(0); for (let i = 0; i < R; i++) nd[i] = Math.random() * 2 - 1;
  let echo = null;
  if (tr.delay) { // a dotted-eighth echo for the synths
    echo = ctx.createGain(); echo.connect(bus);
    const dl = ctx.createDelay(1); dl.delayTime.value = 60 / tr.bpm * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2500;
    echo.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(bus);
  }
  Object.assign(MUSIC, { bus, verb, noise: nz, echo, out, stepSec: 60 / tr.bpm / 4 });
  if (tr.crackle) { // vinyl crackle, very quiet
    const cb = ctx.createBuffer(1, R * 2, R), cd = cb.getChannelData(0);
    for (let i = 0; i < cd.length; i++) cd[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.8 : (Math.random() * 2 - 1) * 0.012;
    const cs = ctx.createBufferSource(); cs.buffer = cb; cs.loop = true;
    const cg = ctx.createGain(); cg.gain.value = 0.18; cs.connect(cg); cg.connect(out); cs.start();
    MUSIC.crackle = cs;
  }
  return out;
}
/** Schedules 16th-note steps of the current track from MUSIC.nextT up to `until`. */
function musicSchedule(until) {
  const tr = TRACKS[MUSIC.track];
  if (MUSIC.ctx.currentTime !== undefined && MUSIC.nextT < MUSIC.ctx.currentTime - 0.2) MUSIC.nextT = MUSIC.ctx.currentTime + 0.05; // after a stall, skip ahead
  while (MUSIC.nextT < until) {
    const step = MUSIC.step, s = step % 16, bar = Math.floor(step / 16), sec = bar % 16;
    const swing = s % 2 ? (tr.swing - 0.5) * 2 * MUSIC.stepSec : 0;
    tr.play(bar, s, MUSIC.nextT + swing, sec);
    MUSIC.step++; MUSIC.nextT += MUSIC.stepSec;
  }
}
/** Starts a track (fading out whatever was playing). Needs the audio unlocked by a tap. */
function musicStart(id) {
  if (!AUDIO.ready || !TRACKS[id]) return;
  if (MUSIC.track === id && MUSIC.out) return;
  musicStop(0.6);
  const ctx = AUDIO.ctx, tr = TRACKS[id];
  MUSIC.track = id;
  const out = musicChain(ctx, AUDIO.master, tr);
  out.gain.setValueAtTime(0, ctx.currentTime);
  out.gain.linearRampToValueAtTime(trackLevel(), ctx.currentTime + 1.5);
  MUSIC.step = 0; MUSIC.nextT = ctx.currentTime + 0.1;
  clearInterval(MUSIC.timer);
  MUSIC.timer = setInterval(() => { if (MUSIC.ctx && MUSIC.ctx.state === 'running') musicSchedule(MUSIC.ctx.currentTime + 0.3); }, 60);
  musicSchedule(ctx.currentTime + 0.3);
}
function musicStop(fade = 0.4) {
  clearInterval(MUSIC.timer); MUSIC.timer = 0;
  if (MUSIC.out && MUSIC.ctx) {
    const o = MUSIC.out, t = MUSIC.ctx.currentTime, cr = MUSIC.crackle;
    o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { o.disconnect(); if (cr) cr.stop(); }, (fade + 0.5) * 1000);
  }
  MUSIC.out = null; MUSIC.track = null; MUSIC.crackle = null;
}
/** Dips the music for a moment (under fanfares). */
function musicDuck(sec = 3) {
  if (!MUSIC.out) return;
  const g = MUSIC.out.gain, t = MUSIC.ctx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  const lv = trackLevel();
  g.linearRampToValueAtTime(lv * 0.2, t + 0.15);
  g.setValueAtTime(lv * 0.2, t + sec); g.linearRampToValueAtTime(lv, t + sec + 1.2);
}
/** Plays the saved track if music is on (and it's unlocked), or stops. */
function musicApply() {
  if (!SAVE.music) { musicStop(); return; }
  const id = cosmeticOpen('music', SAVE.track, SAVE.lessons) ? SAVE.track : 'hall';
  musicStart(id);
}
/** Renders `bars` of a track offline (for tests): returns the samples. */
async function musicRenderOffline(id, bars) {
  const tr = TRACKS[id], sec = bars * 4 * 60 / tr.bpm, R = 22050;
  const ctx = new OfflineAudioContext(1, Math.ceil(R * (sec + 1)), R);
  const saved = Object.assign({}, MUSIC);
  const out = musicChain(ctx, ctx.destination, tr);
  MUSIC.track = id; out.gain.value = trackLevel(); MUSIC.step = 0; MUSIC.nextT = 0.05; MUSIC.notes = 0;
  musicSchedule(sec);
  const notes = MUSIC.notes;
  const buf = await ctx.startRendering();
  Object.assign(MUSIC, saved);
  return { data: buf.getChannelData(0), notes, rate: R };
}
// pause the music with the app in the background
document.addEventListener('visibilitychange', () => {
  if (!AUDIO.ctx) return;
  if (document.hidden) AUDIO.ctx.suspend(); else AUDIO.ctx.resume();
});
