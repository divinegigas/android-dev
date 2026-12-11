'use strict';
// Kingsroad Academy: background music, played live by a small synth (no audio files).
// Each track is a 4-chord progression plus patterns for drums, bass, chords and a melody, arranged over a
// 16-bar cycle (intro, full, breakdown) so it doesn't feel like a short loop. A bar is 16 sixteenth-note steps
// (or `steps`, e.g. 12 for a 3/4 mazurka). Study Hall is free; each game has three tracks to win with its own
// lesson stars: a jazzy one, an upbeat one and one from the game's own culture (COSMETICS.music in game.js).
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
  const pos = (bar % 4) * MUSIC.spb + s;
  for (const [p, m, d] of mel) if (p === pos) fn(m, d);
}

// ---------------------------------------------------------------- more instruments (jazz, folk and world sounds)
function filt(type, freq, q, dest) { const f = MUSIC.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(dest); return f; }
function vibrato(o, t, end, rate = 5.5, cents = 10, delay = 0.15) {
  const lfo = MUSIC.ctx.createOscillator(), lg = MUSIC.ctx.createGain(); lfo.frequency.value = rate; lg.gain.value = cents;
  lfo.connect(lg); lg.connect(o.detune); lfo.start(t + delay); lfo.stop(end);
}
function brush(t, v, len = 0.2) { // a brushed snare: a soft swish of filtered noise
  const g = gainTo(MUSIC.bus, 0.25); env(g, t, len * 0.35, v, len * 0.65);
  noiseSrc(t, len + 0.05, filt('bandpass', 3200, 0.5, g));
}
function ride(t, v) { // a ride cymbal: bright noise with a metallic ping
  const g = gainTo(MUSIC.bus, 0.2); env(g, t, 0.002, v, 0.45);
  noiseSrc(t, 0.5, filt('highpass', 6500, 0.7, g));
  const p = gainTo(MUSIC.bus, 0.2); env(p, t, 0.002, v * 0.18, 0.5);
  osc('triangle', 3240, t, t + 0.55, p); osc('triangle', 4870, t, t + 0.55, p);
}
function swell(t, dur, v) { // a cymbal rolled with soft mallets, rising into the next bar
  const g = gainTo(MUSIC.bus, 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
  noiseSrc(t, dur + 0.6, filt('highpass', 5000, 0.5, g));
}
function upright(m, t, dur, v) { // a plucked upright bass
  const f = lowpass(1400, 1, MUSIC.bus), g = MUSIC.ctx.createGain(); g.connect(f);
  f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(360, t + 0.18);
  env(g, t, 0.005, v, Math.max(0.15, dur));
  osc('triangle', mtof(m), t, t + dur + 0.25, g); osc('sine', mtof(m), t, t + dur + 0.25, g);
}
function arco(m, t, dur, v) { // a bowed bass: slow attack, held
  const f = lowpass(700, 1, MUSIC.bus), g = gainTo(f, 0.3); env(g, t, 0.35, v, 0.6, Math.max(0, dur - 0.9));
  osc('sawtooth', mtof(m), t, t + dur + 0.2, g, -4); osc('sine', mtof(m), t, t + dur + 0.2, g);
}
function piano(m, t, dur, v) { // a soft acoustic piano note
  const g = gainTo(MUSIC.bus, 0.35); env(g, t, 0.004, v, dur);
  osc('triangle', mtof(m), t, t + dur + 0.1, g);
  const h = gainTo(MUSIC.bus, 0.35); env(h, t, 0.002, v * 0.35, Math.min(0.6, dur));
  osc('sine', mtof(m) * 2.002, t, t + dur + 0.1, h);
}
function comp(chord, t, dur, v) { chord.forEach((m, i) => piano(m, t + i * 0.008, dur, v / chord.length * 1.5)); }
function vibes(m, t, steps, v) { // vibraphone: soft mallet tone with a motor tremolo
  const dur = steps * MUSIC.stepSec + 0.6;
  const g = gainTo(MUSIC.bus, 0.4); env(g, t, 0.004, v, dur);
  const trem = MUSIC.ctx.createGain(); trem.gain.value = 0.75; trem.connect(g);
  const lfo = MUSIC.ctx.createOscillator(), lg = MUSIC.ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 0.25;
  lfo.connect(lg); lg.connect(trem.gain); lfo.start(t); lfo.stop(t + dur + 0.1);
  osc('sine', mtof(m), t, t + dur + 0.1, trem);
  const h = gainTo(MUSIC.bus, 0.4); env(h, t, 0.002, v * 0.3, 0.3); osc('sine', mtof(m) * 4, t, t + 0.35, h);
}
function reed(m, t, steps, v, kind) { // horns and reeds: 'sax' warm, 'mute' a muted trumpet, 'flugel' mellow, 'clarinet' hollow
  const dur = steps * MUSIC.stepSec;
  const cut = { sax: 1700, mute: 1600, flugel: 1000, clarinet: 2000 }[kind];
  const f = kind === 'mute' ? filt('bandpass', cut, 1.6, gainTo(MUSIC.bus, 0.4)) : lowpass(cut, 1.2, gainTo(MUSIC.bus, 0.4));
  const g = MUSIC.ctx.createGain(); g.connect(f);
  env(g, t, kind === 'flugel' ? 0.07 : 0.04, v, 0.2, Math.max(0, dur - 0.15));
  const end = t + dur + 0.35;
  const o = osc(kind === 'clarinet' ? 'square' : kind === 'flugel' ? 'triangle' : 'sawtooth', mtof(m), t, end, g);
  vibrato(o, t, end, 5, kind === 'clarinet' ? 6 : 12, 0.2);
  if (kind === 'sax' || kind === 'flugel') osc('sine', mtof(m), t, end, g);
  if (kind === 'sax') { const b = gainTo(MUSIC.bus, 0.3); env(b, t, 0.03, v * 0.12, 0.15); noiseSrc(t, 0.2, filt('bandpass', mtof(m) * 3, 2, b)); } // breath
}
function flute(m, t, steps, v, scoop = 0) { // a breathy wooden flute (shakuhachi, tin whistle): a scoop into the note
  const dur = steps * MUSIC.stepSec, end = t + dur + 0.3;
  const g = gainTo(MUSIC.bus, 0.55); env(g, t, 0.08, v, 0.25, Math.max(0, dur - 0.2));
  const o = osc('sine', mtof(m), t, end, g);
  if (scoop) { o.detune.setValueAtTime(-scoop, t); o.detune.linearRampToValueAtTime(0, t + 0.14); }
  vibrato(o, t, end, 5, 14, 0.3);
  const h = MUSIC.ctx.createGain(); h.gain.value = 0.18; h.connect(g); osc('triangle', mtof(m) * 2, t, end, h);
  const b = gainTo(MUSIC.bus, 0.5); env(b, t, 0.05, v * 0.22, 0.25, Math.max(0, dur - 0.3)); // breath
  noiseSrc(t, Math.min(1, dur + 0.3), filt('bandpass', mtof(m) * 2, 3, b));
}
function koto(m, t, v, dur = 1.3) { // a koto pluck: bright, quick to darken, a tiny bend up
  const f = lowpass(5000, 2, MUSIC.bus), g = gainTo(f, 0.45); env(g, t, 0.002, v, dur);
  f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.5);
  const o = osc('sawtooth', mtof(m), t, t + dur + 0.1, g); o.detune.setValueAtTime(-25, t); o.detune.linearRampToValueAtTime(0, t + 0.05);
  osc('triangle', mtof(m), t, t + dur + 0.1, g);
}
function taiko(t, v, big) { // a taiko drum: a deep boom and the skin's slap
  const g = gainTo(MUSIC.bus, 0.45); env(g, t, 0.003, v, big ? 0.8 : 0.35);
  const o = osc('sine', big ? 95 : 150, t, t + 0.9, g); o.frequency.exponentialRampToValueAtTime(big ? 52 : 95, t + 0.25);
  const n = gainTo(MUSIC.bus, 0.3); env(n, t, 0.002, v * 0.35, 0.08); noiseSrc(t, 0.12, filt('lowpass', 900, 0.7, n));
}
function clack(t, v) { // wooden clappers
  const g = gainTo(MUSIC.bus, 0.35); env(g, t, 0.001, v, 0.05); osc('triangle', 1750, t, t + 0.07, g); osc('sine', 2630, t, t + 0.07, g);
}
function frameDrum(t, v, low) { // a frame drum or bodhran
  const g = gainTo(MUSIC.bus, 0.35); env(g, t, 0.003, v, low ? 0.4 : 0.16);
  const o = osc('sine', low ? 120 : 190, t, t + 0.5, g); o.frequency.exponentialRampToValueAtTime(low ? 70 : 140, t + 0.15);
  const n = gainTo(MUSIC.bus, 0.2); env(n, t, 0.002, v * 0.4, 0.06); noiseSrc(t, 0.1, filt('bandpass', 700, 1, n));
}
function shaker(t, v) { const g = gainTo(MUSIC.bus, 0.1); env(g, t, 0.01, v, 0.05); noiseSrc(t, 0.08, filt('highpass', 7500, 0.7, g)); }
function fiddle(m, t, steps, v) { // a folk fiddle: bowed, with vibrato
  const dur = steps * MUSIC.stepSec, end = t + dur + 0.2;
  const f = lowpass(2800, 1.5, gainTo(MUSIC.bus, 0.35)), g = MUSIC.ctx.createGain(); g.connect(f);
  env(g, t, 0.025, v, 0.12, Math.max(0, dur - 0.08));
  const o1 = osc('sawtooth', mtof(m), t, end, g, -5), o2 = osc('sawtooth', mtof(m), t, end, g, 5);
  if (dur > 0.3) { vibrato(o1, t, end, 6, 14, 0.12); vibrato(o2, t, end, 6.3, 14, 0.12); }
}
function accordion(notes, t, dur, v) { // a musette accordion: reeds tuned a little apart, so they beat
  const f = lowpass(2400, 1, MUSIC.bus), g = gainTo(f, 0.3); env(g, t, 0.02, v / notes.length * 1.5, 0.08, Math.max(0, dur - 0.08));
  notes.forEach(m => { osc('square', mtof(m), t, t + dur + 0.15, g, -9); osc('sawtooth', mtof(m), t, t + dur + 0.15, g, 9); });
}
function guitar(chord, t, dur, v, dir = 1) { // a strummed or chopped guitar
  const f = filt('bandpass', 1500, 0.6, gainTo(MUSIC.bus, 0.3)), g = MUSIC.ctx.createGain(); g.connect(f);
  env(g, t, 0.004, v, dur);
  (dir > 0 ? chord : chord.slice().reverse()).forEach((m, i) => { osc('sawtooth', mtof(m), t + i * 0.01, t + dur + 0.1, g, i % 2 ? 6 : -6); });
}
function slap(m, t, dur, v, pop) { // a slap bass: a hard filter snap, popped notes brighter
  const f = lowpass(pop ? 3000 : 2000, 3, MUSIC.bus), g = MUSIC.ctx.createGain(); g.connect(f);
  f.frequency.setValueAtTime(pop ? 3000 : 2000, t); f.frequency.exponentialRampToValueAtTime(320, t + 0.12);
  env(g, t, 0.003, v, Math.max(0.08, dur));
  osc('sawtooth', mtof(m), t, t + dur + 0.15, g); osc('sine', mtof(m), t, t + dur + 0.15, g);
}
function choir(m, t, dur, v) { // voices singing "ah": two formants over a buzzy source
  const g = gainTo(MUSIC.bus, 0.6); env(g, t, 0.3, v, 0.6, Math.max(0, dur - 0.9));
  const a = filt('bandpass', 750, 4, g), b = filt('bandpass', 1150, 5, g), src = MUSIC.ctx.createGain(); src.connect(a); src.connect(b);
  const end = t + dur + 0.2;
  vibrato(osc('sawtooth', mtof(m), t, end, src, -8), t, end, 4.8, 10, 0.3);
  vibrato(osc('sawtooth', mtof(m), t, end, src, 8), t, end, 5.2, 10, 0.3);
}
function lur(m, t, steps, v) { // a long bronze horn: dark and slow to speak
  const dur = steps * MUSIC.stepSec;
  const f = lowpass(650, 2, gainTo(MUSIC.bus, 0.55)), g = MUSIC.ctx.createGain(); g.connect(f);
  env(g, t, 0.18, v, 0.5, Math.max(0, dur - 0.5));
  f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(800, t + 0.3);
  const end = t + dur + 0.6;
  osc('sawtooth', mtof(m), t, end, g, -3); osc('square', mtof(m), t, end, g, 4);
}

// ---------------------------------------------------------------- each game's three tracks (Night Arcade and
// Grand Tourney above are chess's upbeat and culture tracks)
Object.assign(TRACKS, {
  cafe: { // chess, jazzy: a piano trio in a smoky chess cafe, vibraphone on the tune
    bpm: 128, swing8: 0.66, cutoff: 9000, level: 2.35,
    chords: [[53, 57, 60, 64], [53, 57, 59, 64], [52, 55, 59, 62], [55, 58, 61, 64]], // Dm9 G13 Cmaj9 A7b9
    walk: [[38, 41, 45, 44], [43, 47, 50, 37], [36, 40, 43, 46], [45, 49, 52, 39]],
    melody: [[0, 69, 2], [2, 72, 2], [4, 76, 4], [8, 74, 2], [10, 72, 2], [12, 69, 4],
      [16, 71, 2], [18, 74, 2], [20, 77, 2], [22, 76, 2], [24, 74, 6], [30, 71, 2],
      [32, 72, 6], [38, 71, 2], [40, 67, 4], [44, 64, 4],
      [48, 73, 2], [50, 76, 2], [52, 79, 2], [54, 82, 2], [56, 81, 6], [62, 79, 2]],
    play(b, s, t, sec) {
      const tr = TRACKS.cafe, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4];
      if (!intro) {
        if (s === 0 || s === 4 || s === 8 || s === 12 || (s % 8 === 6 && !brk)) ride(t, s % 8 === 6 ? 0.05 : 0.08);
        if (s === 4 || s === 12) { hat(t, 0.05); brush(t, 0.1); }
        if (s % 4 === 0) kick(t, 0.08, 0.8); // feathered
      }
      if (s % 4 === 0 && (!intro || sec === 1)) upright(tr.walk[b % 4][s / 4], t, 0.4, 0.24);
      if (s === 0) comp(ch, t, intro ? 1.6 : 0.3, 0.2);
      if (s === 6 && !intro) comp(ch, t, 0.5, 0.15); // the Charleston push
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => vibes(m, t, d, 0.13));
      if (brk && s % 4 === 2 && b % 2) piano(ch[(s >> 2) % 4] + 12, t, 0.35, 0.07); // a little piano solo
    },
  },
  kissa: { // shogi, jazzy: a late-night Tokyo jazz kissa, rain on the window, a muted trumpet
    bpm: 80, swing8: 0.62, cutoff: 7500, crackle: true, level: 2.4,
    chords: [[56, 60, 63, 67], [56, 60, 62, 67], [55, 58, 62, 65], [58, 62, 63, 67]], // Fm9 Bb13 Ebmaj9 Cm9
    bass: [41, 46, 39, 36],
    melody: [[0, 72, 6], [6, 75, 2], [8, 77, 4], [12, 75, 4], [16, 74, 8], [24, 72, 4], [28, 70, 4],
      [32, 67, 6], [38, 70, 2], [40, 74, 6], [46, 72, 2], [48, 70, 12], [60, 67, 4]],
    play(b, s, t, sec) {
      const tr = TRACKS.kissa, intro = sec < 4, brk = sec >= 12, ch = tr.chords[b % 4], r = tr.bass[b % 4];
      if (!intro || sec >= 2) {
        if (s === 4 || s === 12) brush(t, 0.1, 0.3);
        if (s % 4 === 0 && !brk) ride(t, 0.05);
        if (s === 0) kick(t, 0.15, 0.8);
      }
      if (!intro && (s === 0 || s === 8)) upright(s ? r + 7 : r, t, 0.9, 0.3);
      if (s === 0) keys(ch, t, 2.4, 0.2);
      if (s === 10 && !intro) keys(ch, t, 0.5, 0.1);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => reed(m, t, d, 0.12, 'mute'));
      if (brk && s % 4 === 0) bell(ch[(s / 4 + b) % 4] + 12, t, 3, 0.06);
    },
  },
  citypop: { // shogi, upbeat: 80s Tokyo city-pop, slap bass and chorus guitar, a night drive
    bpm: 112, swing: 0.53, cutoff: 11000, delay: true, level: 1.5,
    chords: [[53, 57, 60, 64], [56, 59, 62, 64], [57, 60, 64, 67], [52, 58, 62, 67]], // Fmaj7 E7 Am7 C9
    bass: [41, 40, 45, 36],
    melody: [[0, 72, 2], [2, 74, 2], [4, 76, 4], [8, 79, 2], [10, 76, 2], [12, 74, 4], [16, 76, 2], [18, 74, 2], [20, 71, 4], [24, 68, 4], [28, 71, 4],
      [32, 72, 6], [38, 76, 2], [40, 79, 4], [44, 81, 4], [48, 79, 6], [54, 76, 2], [56, 74, 4], [60, 72, 4]],
    play(b, s, t, sec) {
      const tr = TRACKS.citypop, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4], r = tr.bass[b % 4];
      if (!intro && !(brk && sec < 14)) {
        if (s === 0 || s === 8 || s === 10) kick(t, 0.7, 1);
        if (s === 4 || s === 12) snare(t, 0.32, 'big');
        hat(t, s % 4 === 2 ? 0.1 : 0.05, s === 14);
      } else if (brk && s % 2 === 0) shaker(t, 0.12);
      const pat = { 0: [0, 0], 3: [0, 0], 6: [12, 1], 8: [0, 0], 10: [0, 0], 11: [12, 1], 14: [-2, 0] }[s];
      if (!intro && pat) slap(r + pat[0], t, 0.14, 0.26, pat[1]);
      if (s % 4 === 2 && !intro) guitar(ch.map(m => m + 12), t, 0.12, 0.09);
      if (s === 0) keys(ch, t, 2, intro || brk ? 0.22 : 0.15);
      if (!brk && !intro && b % 2 === 0 && (s === 0 || s === 3)) brass(ch, t, s ? 0.15 : 0.25, 0.08);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => lead(m, t, d, 0.09));
    },
  },
  shrine: { // shogi, its culture: a shrine garden, koto and shakuhachi over taiko, in a Japanese scale
    bpm: 70, cutoff: 9000, level: 1.3,
    chords: [[57, 64, 65, 69], [52, 59, 60, 64], [53, 57, 60, 64], [52, 57, 59, 64]], // koto patterns in miyako-bushi
    bass: [45, 40, 41, 40],
    melody: [[0, 76, 8], [8, 77, 2], [10, 76, 2], [12, 72, 4], [16, 71, 10], [26, 72, 2], [28, 71, 4],
      [32, 69, 6], [38, 71, 2], [40, 72, 4], [44, 76, 4], [48, 77, 4], [52, 76, 4], [56, 71, 4], [60, 69, 4]],
    play(b, s, t, sec) {
      const tr = TRACKS.shrine, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4];
      if (!intro && !brk) {
        if (s === 0) taiko(t, 0.55, true);
        if (s === 8 || s === 11) taiko(t, 0.35, false);
        if (b % 4 === 3 && s >= 12) taiko(t, 0.2 + (s - 12) * 0.08, false); // a roll into the next phrase
      }
      if ((brk || intro) && s === 0) clack(t, b % 2 ? 0.12 : 0.18);
      if (s === 0) arco(tr.bass[b % 4], t, 3.2, 0.1);
      const kp = intro || brk ? [0, 2, 4, 6, 8] : [0, 3, 6, 8, 11, 14];
      const k = kp.indexOf(s);
      if (k >= 0) koto(ch[k % 4] + (k >= 4 ? 12 : 0), t, intro || brk ? 0.13 : 0.1);
      if (sec >= 4 && sec < 12 || brk && sec % 2 === 0) melodyAt(tr.melody, b, s, t, (m, d) => flute(m, t, d, brk ? 0.08 : 0.12, 100));
    },
  },
  fjord: { // Hnefatafl, jazzy: Nordic jazz, lots of space, piano and flugelhorn, cymbals like waves
    bpm: 66, swing8: 0.58, cutoff: 8000, level: 1.0,
    chords: [[57, 60, 64, 71], [53, 57, 64, 71], [55, 59, 64, 72], [52, 55, 59, 66]], // Am(add9) Fmaj7#11 Cmaj7 Em(add9)
    bass: [45, 41, 43, 40],
    melody: [[0, 76, 8], [8, 74, 4], [12, 72, 4], [16, 71, 12], [28, 69, 4], [32, 67, 4], [36, 69, 4], [40, 71, 4], [44, 74, 4], [48, 71, 16]],
    play(b, s, t, sec) {
      const tr = TRACKS.fjord, intro = sec < 4, brk = sec >= 12, ch = tr.chords[b % 4];
      if (!intro && !brk) {
        if (s % 4 === 0 || s % 8 === 6) ride(t, s % 8 === 6 ? 0.03 : 0.05);
        if (s === 4 || s === 12) brush(t, 0.07, 0.3);
      }
      if (b % 4 === 3 && s === 4 && sec !== 15) swell(t, 3 * 4 * MUSIC.stepSec, 0.08);
      if (s === 0) arco(tr.bass[b % 4], t, 3.4, intro ? 0.12 : 0.16);
      if (s === 0) comp(ch, t, 3, 0.18);
      if (s === 8) piano(ch[3] + 12, t, 1.5, 0.08);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => reed(m, t, d, 0.13, 'flugel'));
      if (brk && s % 4 === 2) piano(ch[(s >> 2) % 4] + 12, t, 1, 0.05);
    },
  },
  reel: { // Hnefatafl, upbeat: a folk-rock reel for rowing a longship, fiddle and bodhran
    bpm: 118, cutoff: 11000, level: 1.35,
    chords: [[50, 54, 57, 62], [48, 52, 55, 60], [47, 50, 55, 59], [49, 52, 57, 61]], // D C G A
    bass: [38, 36, 43, 45],
    melody: [[0, 74, 2], [2, 78, 2], [4, 81, 2], [6, 78, 2], [8, 74, 2], [10, 78, 2], [12, 81, 2], [14, 83, 2],
      [16, 84, 2], [18, 83, 2], [20, 81, 2], [22, 79, 2], [24, 76, 2], [26, 79, 2], [28, 72, 4],
      [32, 74, 2], [34, 79, 2], [36, 83, 2], [38, 79, 2], [40, 74, 2], [42, 71, 2], [44, 74, 4],
      [48, 76, 2], [50, 73, 2], [52, 69, 2], [54, 73, 2], [56, 76, 2], [58, 79, 2], [60, 81, 4]],
    play(b, s, t, sec) {
      const tr = TRACKS.reel, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4], r = tr.bass[b % 4];
      if (!intro && (!brk || sec >= 14)) {
        if (s === 0 || s === 8 || s === 10) kick(t, 0.75, 1);
        if (s === 4 || s === 12) snare(t, 0.34, 'big');
        if (s % 2 === 0) hat(t, s % 4 === 2 ? 0.1 : 0.06);
      }
      if (s % 2 === 0) frameDrum(t, s % 8 === 0 ? 0.32 : s % 4 === 0 ? 0.2 : 0.1, s % 8 === 0);
      if (!intro && s % 2 === 0 && !(brk && sec < 14)) bassNote((s % 4 ? r + 7 : r) + 12, t, 0.18, 0.24, 'round');
      if ([0, 3, 6, 8, 10, 12, 14].includes(s)) guitar(ch, t, 0.16, intro ? 0.14 : 0.1, s % 4 === 0 ? 1 : -1);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => fiddle(m, t, d, 0.1));
      if (brk) melodyAt(tr.melody, b, s, t, (m, d) => { if (s % 4 === 0) flute(m, t, d * 2, 0.08); });
    },
  },
  skald: { // Hnefatafl, its culture: a skald in the mead hall, drone, frame drum heartbeat, lyre, voices, a lur
    bpm: 68, cutoff: 7000, level: 1.45,
    chords: [[50, 57, 62], [48, 55, 64], [46, 53, 62], [48, 55, 60]], // Dm C Bb C, sung
    melody: [[0, 62, 8], [8, 65, 4], [12, 64, 4], [16, 62, 12], [28, 60, 4], [32, 58, 8], [40, 60, 4], [44, 62, 4], [48, 60, 8], [56, 57, 8]],
    play(b, s, t, sec) {
      const tr = TRACKS.skald, intro = sec < 4, brk = sec >= 12, ch = tr.chords[b % 4];
      if (s === 0) { arco(38, t, 3.6, 0.08); arco(45, t, 3.6, 0.05); } // the open-fifth drone
      if (!intro || sec >= 2) {
        if (s === 0 || s === 8) frameDrum(t, 0.3, true);
        if (s === 3 || s === 11) frameDrum(t, 0.18, false);
      }
      if ((sec === 0 || sec === 12) && s === 0) lur(50, t, 12, 0.12);
      if (sec === 1 && s === 0) lur(57, t, 8, 0.1);
      if (sec === 1 && s === 8) lur(50, t, 8, 0.1);
      if (!intro && s === 0) ch.forEach(m => choir(m + 12, t, 3.4, 0.06));
      if (s % 4 === 2 && sec >= 2) pluck([62, 69, 74, 76, 77, 74, 69, 64][(b * 4 + (s >> 2)) % 8], t, 0.8, 0.11); // the lyre
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => choir(m + 12, t, d * MUSIC.stepSec, 0.11));
    },
  },
  warsaw: { // hex chess, jazzy: Polish cool jazz in the 1960s Warsaw style, a dark tenor sax ballad
    bpm: 92, swing8: 0.62, cutoff: 8500, level: 2.1,
    chords: [[53, 57, 60, 64], [53, 57, 62, 64], [53, 57, 58, 62], [55, 58, 61, 65]], // Dm9 Bbmaj7#11 Gm9 A7alt
    walk: [[38, 45], [34, 41], [43, 38], [45, 40]],
    melody: [[0, 69, 6], [6, 72, 2], [8, 74, 4], [12, 77, 4], [16, 76, 10], [26, 74, 2], [28, 72, 4],
      [32, 70, 4], [36, 69, 4], [40, 67, 4], [44, 65, 4], [48, 64, 6], [54, 65, 2], [56, 61, 8]],
    play(b, s, t, sec) {
      const tr = TRACKS.warsaw, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4];
      if (!intro) {
        if (s % 4 === 0 || (s % 8 === 6 && !brk)) ride(t, s % 8 === 6 ? 0.04 : 0.065);
        if (s === 4 || s === 12) { brush(t, 0.09, 0.28); hat(t, 0.04); }
        if (s === 0) kick(t, 0.13, 0.8);
      }
      if (s === 0 || s === 8) upright(tr.walk[b % 4][s / 8], t, 0.9, intro ? 0.2 : 0.3);
      if (s === 0) comp(ch, t, intro ? 2 : 0.5, 0.19);
      if (s === 10 && !intro) comp(ch, t, 0.4, 0.13);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => reed(m - 12, t, d, 0.13, 'sax'));
      if (brk) melodyAt(tr.melody, b, s, t, (m, d) => piano(m, t, d * MUSIC.stepSec + 0.2, 0.08));
    },
  },
  hive: { // hex chess, upbeat: electro-swing, a 1930s dance band with a club beat
    bpm: 124, swing8: 0.64, cutoff: 10000, crackle: true, level: 1.3,
    chords: [[55, 58, 62, 64], [55, 60, 63, 69], [55, 58, 61, 63], [54, 57, 60, 62]], // Gm6 Cm6 Eb7 D7
    bass: [43, 48, 39, 38],
    melody: [[0, 74, 2], [2, 75, 2], [4, 74, 2], [6, 70, 2], [8, 67, 4], [12, 70, 4],
      [16, 72, 2], [18, 75, 2], [20, 79, 4], [24, 77, 2], [26, 75, 2], [28, 72, 4],
      [32, 73, 2], [34, 75, 2], [36, 79, 2], [38, 82, 2], [40, 79, 4], [44, 75, 4],
      [48, 74, 2], [50, 72, 2], [52, 69, 2], [54, 66, 2], [56, 62, 8]],
    play(b, s, t, sec) {
      const tr = TRACKS.hive, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4], r = tr.bass[b % 4];
      if (!intro && (!brk || sec >= 14)) {
        if (s % 4 === 0) kick(t, 0.75, 1.1);
        if (s === 4 || s === 12) snare(t, 0.3, 'soft');
        if (s % 4 === 2) hat(t, 0.12, true); else if (s % 2 === 0) hat(t, 0.05);
      }
      if (s % 4 === 0 && (!intro || sec === 1)) upright(s % 8 ? r + 7 : r, t, 0.25, 0.32); // oom-pah
      if (!intro && !brk && (s === 6 || s === 14)) brass(ch, t, 0.12, 0.09);
      if ((intro || brk) && s % 8 === 4) comp(ch, t, 0.3, 0.16);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => reed(m, t, d, 0.1, 'clarinet'));
      if (brk && sec >= 14) melodyAt(tr.melody, b, s, t, (m, d) => reed(m, t, d, 0.07, 'mute'));
    },
  },
  mazurka: { // hex chess, its culture: a Polish village mazurka in 3/4, fiddle and accordion, the accent on 2 and 3
    bpm: 138, steps: 12, cutoff: 10000, level: 1.2,
    chords: [[57, 60, 64], [57, 62, 65], [56, 59, 62, 64], [57, 60, 64]], // Am Dm E7 Am
    bass: [45, 38, 40, 45],
    melody: [[0, 76, 3], [3, 77, 1], [4, 76, 4], [8, 72, 4], [12, 74, 3], [15, 76, 1], [16, 77, 4], [20, 81, 4],
      [24, 80, 3], [27, 81, 1], [28, 83, 2], [30, 80, 2], [32, 76, 4], [36, 81, 3], [39, 79, 1], [40, 77, 2], [42, 76, 2], [44, 69, 4]],
    play(b, s, t, sec) {
      const tr = TRACKS.mazurka, intro = sec < 2, brk = sec >= 12, ch = tr.chords[b % 4], r = tr.bass[b % 4];
      const acc = b % 2 ? 8 : 4; // the mazurka's accent jumps between the 2nd and 3rd beat
      if (!intro) {
        if (s === 0) kick(t, 0.45, 0.9);
        if (s === 4 || s === 8) frameDrum(t, s === acc ? 0.28 : 0.14, false);
        if (s % 2 === 0 && !brk) shaker(t, s === acc ? 0.12 : 0.06);
      }
      if (s === 0) bassNote(r + 12, t, 0.4, 0.26, 'round');
      if (s === 4 || s === 8) accordion(ch, t, 0.24, s === acc ? 0.2 : 0.12);
      if (sec >= 4 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => fiddle(m, t, d, 0.11));
      if (brk) melodyAt(tr.melody, b, s, t, (m, d) => pluck(m, t, 0.4, 0.1)); // pizzicato
      if (sec >= 8 && sec < 12) melodyAt(tr.melody, b, s, t, (m, d) => accordion([m - 12], t, d * MUSIC.stepSec, 0.05));
    },
  },
});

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
  Object.assign(MUSIC, { bus, verb, noise: nz, echo, out, stepSec: 60 / tr.bpm / 4, spb: tr.steps || 16 });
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
    const spb = tr.steps || 16, step = MUSIC.step, s = step % spb, bar = Math.floor(step / spb), sec = bar % 16;
    // swing: `swing` pushes back every second 16th, `swing8` every second 8th (the jazz feel)
    const swing = s % 2 ? ((tr.swing || 0.5) - 0.5) * 2 * MUSIC.stepSec : tr.swing8 && s % 4 === 2 ? (tr.swing8 - 0.5) * 4 * MUSIC.stepSec : 0;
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
  const tr = TRACKS[id], sec = bars * (tr.steps || 16) / 4 * 60 / tr.bpm, R = 22050;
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
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (!AUDIO.ctx) return;
  if (document.hidden) AUDIO.ctx.suspend(); else AUDIO.ctx.resume();
});
if (typeof module !== 'undefined' && module.exports) module.exports = { TRACKS, MUSIC_LEVEL };
