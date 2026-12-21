/* Extreme Pinball Carnage: placeholder sound effects, synthesized in code.
 * Real sounds replace these later (the design doc's audio/<table>/ files); until then every
 * event has a short synth sound so the table is playable. Starts on the first touch.
 */
'use strict';

const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null;
  let on = true;
  const last = {};

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function tone(type, f0, f1, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, 0.004, vol, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, freq, q = 1, delay = 0) {
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    env(g, t, 0.002, vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  }

  // a wet splat: low noise through a filter that closes fast, a thump under it, then drips
  function wet(dur, vol, f0, f1, delay = 0) {
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.playbackRate.value = 0.6 + Math.random() * 0.5;
    f.type = 'lowpass'; f.Q.value = 4 + Math.random() * 6;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.003, vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.05);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  // five different splats; each plays with its own random pitch and a few drips, so no two sound alike
  const SPLATS = [
    () => { wet(0.22, 0.55, 2400, 180); tone('sine', 140, 45, 0.18, 0.3); },
    () => { wet(0.12, 0.5, 3200, 400); wet(0.18, 0.35, 1400, 150, 0.06); tone('sine', 110, 40, 0.14, 0.25); },
    () => { wet(0.3, 0.45, 1800, 120); tone('triangle', 90, 35, 0.25, 0.25); },
    () => { wet(0.08, 0.55, 4000, 600); wet(0.08, 0.4, 3000, 500, 0.09); wet(0.15, 0.3, 1500, 200, 0.17); },
    () => { wet(0.18, 0.5, 2000, 250); tone('sine', 220, 60, 0.1, 0.2); tone('sine', 180, 50, 0.12, 0.15, 0.08); },
  ];
  let lastSplat = -1;
  function splat(big) {
    let i; do { i = Math.floor(Math.random() * SPLATS.length); } while (i === lastSplat && SPLATS.length > 1);
    lastSplat = i;
    SPLATS[i]();
    // the gore landing: a few smaller splats and drips scattered over the next half second
    const n = big ? 7 : 2 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const d = rnd(0.12, big ? 1.2 : 0.55);
      if (Math.random() < 0.5) wet(rnd(0.04, 0.1), rnd(0.12, 0.25), rnd(1800, 3500), rnd(150, 400), d);
      else tone('sine', rnd(700, 1300), rnd(200, 350), 0.035, rnd(0.05, 0.1), d);
    }
  }

  // Each sound can't repeat faster than its gap (seconds), so a ball rattling about doesn't roar.
  const SOUNDS = {
    flipper:    { gap: 0.04, play: () => { noise(0.05, 0.5, 1800, 0.8); tone('square', 120, 60, 0.06, 0.25); } },
    flipperHit: { gap: 0.06, play: (s) => tone('sine', 160, 70, 0.08, Math.min(0.5, 0.15 + s / 4000)) },
    bumper:     { gap: 0.04, play: () => { tone('square', 520, 260, 0.12, 0.22); tone('sawtooth', 90, 45, 0.15, 0.3); noise(0.06, 0.3, 3000, 2); } },
    sling:      { gap: 0.05, play: () => { noise(0.04, 0.6, 2500, 1.5); tone('triangle', 900, 300, 0.06, 0.25); } },
    post:       { gap: 0.05, play: (s) => tone('sine', 700, 500, 0.05, Math.min(0.25, s / 6000)) },
    wall:       { gap: 0.05, play: (s) => noise(0.03, Math.min(0.3, s / 6000), 4200, 3) },
    launch:     { gap: 0.2,  play: (p) => { noise(0.25, 0.35 * p + 0.1, 900, 0.7); tone('sawtooth', 70, 140, 0.2, 0.2); } },
    pull:       { gap: 0.06, play: () => tone('triangle', 300, 250, 0.03, 0.06) },
    drain:      { gap: 0.5,  play: () => { tone('sawtooth', 300, 50, 0.9, 0.3); tone('square', 150, 30, 1.0, 0.15, 0.1); } },
    serve:      { gap: 0.3,  play: () => { tone('square', 330, 330, 0.08, 0.12); tone('square', 495, 495, 0.1, 0.12, 0.09); } },
    gameOver:   { gap: 1,    play: () => { [392, 330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * 0.98, 0.35, 0.18, i * 0.22)); } },
    newBest:    { gap: 1,    play: () => { [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.18, 0.14, 1.0 + i * 0.12)); } },
    shove:      { gap: 0.5,  play: () => noise(0.1, 0.3, 300, 1) },
    drop:       { gap: 0.04, play: () => { tone('square', 220, 110, 0.1, 0.18); noise(0.05, 0.25, 900, 1); } },
    lane:       { gap: 0.08, play: () => tone('sine', 880, 1320, 0.08, 0.12) },
    spinner:    { gap: 0.15, play: (n) => { for (let i = 0; i < Math.min(8, n); i++) tone('triangle', 1400, 1100, 0.025, 0.07, i * 0.045); } },
    saucerIn:   { gap: 0.3,  play: () => { tone('sawtooth', 200, 60, 0.35, 0.22); noise(0.2, 0.2, 400, 1); } },
    saucerOut:  { gap: 0.3,  play: () => { noise(0.08, 0.4, 1500, 1); tone('square', 90, 220, 0.12, 0.2); } },
    reset:      { gap: 0.3,  play: () => { [300, 400, 500].forEach((f, i) => tone('square', f, f, 0.05, 0.08, i * 0.05)); } },
    bell:       { gap: 0.05, play: () => { tone('sine', 660, 640, 0.5, 0.18); tone('sine', 1320, 1300, 0.3, 0.06); tone('square', 90, 60, 0.12, 0.15); } },
    missionStart: { gap: 0.5, play: () => { [262, 330, 392].forEach((f, i) => tone('sawtooth', f, f, 0.12, 0.12, i * 0.1)); } },
    fail:       { gap: 0.5,  play: () => { tone('sawtooth', 220, 110, 0.5, 0.18); } },
    rankUp:     { gap: 0.5,  play: () => { [392, 494, 587, 784, 988].forEach((f, i) => tone('square', f, f, 0.16, 0.13, i * 0.09)); } },
    zoneUp:     { gap: 0.5,  play: () => { tone('sawtooth', 120, 900, 0.6, 0.18); noise(0.5, 0.2, 2000, 0.5); } },
    zoneDown:   { gap: 0.5,  play: () => { tone('sawtooth', 700, 90, 0.6, 0.18); } },
    enemyHit:   { gap: 0.05, play: () => { noise(0.06, 0.4, 700, 1.5); tone('square', 300, 150, 0.08, 0.14); } },
    bossHit:    { gap: 0.08, play: () => { noise(0.12, 0.5, 400, 1); tone('sawtooth', 110, 55, 0.3, 0.25); tone('sine', 660, 640, 0.4, 0.1); } },
    kill:       { gap: 0.05, play: () => { noise(0.2, 0.4, 1200, 0.8); tone('square', 600, 1200, 0.15, 0.12); } },
    splat:      { gap: 0.03, play: (big) => splat(!!big) },
    bossDown:   { gap: 1,    play: () => { [330, 262, 220, 165].forEach((f, i) => tone('sawtooth', f, f * 0.98, 0.4, 0.2, i * 0.15)); [523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, 0.2, 0.13, 0.8 + i * 0.1)); } },
    shop:       { gap: 1,    play: () => { [392, 330, 392, 494].forEach((f, i) => tone('triangle', f, f, 0.15, 0.12, i * 0.12)); } },
    bigWin:     { gap: 0.5,  play: () => { [392, 523, 659, 784].forEach((f, i) => tone('square', f, f, 0.14, 0.13, i * 0.09)); tone('sawtooth', 98, 98, 0.5, 0.12, 0.3); } },
  };

  function play(name, arg = 0) {
    if (!on || !ctx || ctx.state !== 'running') return;
    const s = SOUNDS[name];
    if (!s) return;
    const now = ctx.currentTime;
    if (now - (last[name] || -9) < s.gap) return;
    last[name] = now;
    s.play(arg);
  }

  return {
    init, play,
    get on() { return on; },
    set on(v) { on = v; },
  };
})();
