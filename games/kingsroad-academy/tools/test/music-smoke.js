// Background music in headless Chromium: each track rendered offline for a full 16-bar cycle and measured
// (loudness per 4-bar section, peaks, no silence or clipping), then the live music: starts on the first tap,
// the title toggle, the STYLE music tab, locked tracks, ducking under a fanfare.
// Run from the game folder: node tools/test/music-smoke.js <folder for screenshots and WAVs>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  // ---- each track, rendered offline
  for (const id of ['hall', 'tourney', 'arcade']) {
    const r = await K(async id => {
      const { data, notes, rate } = await musicRenderOffline(id, 16);
      const secs = data.length / rate, quarter = Math.floor(data.length / 4), rms = [];
      let peak = 0, bad = 0;
      for (let q = 0; q < 4; q++) {
        let s = 0;
        for (let i = q * quarter; i < (q + 1) * quarter; i++) { const v = data[i]; if (!isFinite(v)) bad++; s += v * v; peak = Math.max(peak, Math.abs(v)); }
        rms.push(Math.sqrt(s / quarter));
      }
      // 16-bit WAV for listening
      const pcm = new Int16Array(data.length); for (let i = 0; i < data.length; i++) pcm[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
      return { notes, secs, peak, rms, bad, wav: Array.from(new Uint8Array(pcm.buffer)), rate };
    }, id);
    const db = x => (20 * Math.log10(x)).toFixed(1);
    console.log(`${id}: ${r.secs.toFixed(1)} s, ${r.notes} notes, peak ${db(r.peak)} dB, section loudness ${r.rms.map(db).join(' / ')} dB`);
    check(r.bad === 0, `${id}: no broken samples`);
    check(r.peak < 0.98, `${id}: no clipping`);
    check(r.rms.every(x => x > 0.008), `${id}: every section is audible`);
    check(r.rms.every(x => x < 0.3), `${id}: never too loud`);
    // write a WAV
    const pcm = Buffer.from(r.wav), hdr = Buffer.alloc(44);
    hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVEfmt ', 8); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
    hdr.writeUInt32LE(r.rate, 24); hdr.writeUInt32LE(r.rate * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(out, `music_${id}.wav`), Buffer.concat([hdr, pcm]));
  }

  // ---- live
  check(await K(() => !MUSIC.track), 'silent before the first tap');
  await K(() => KINGSROAD.tap(5, 5)); await pg.waitForTimeout(800);
  const live = await K(() => ({ track: MUSIC.track, notes: MUSIC.notes, state: AUDIO.ctx && AUDIO.ctx.state }));
  check(live.track === 'hall' && live.notes > 0, `Study Hall starts on the first tap (${JSON.stringify(live)})`);
  await shot('mu01_title');
  check(await K(() => KINGSROAD.button('set_music') && !SAVE.music && !MUSIC.track), 'MUSIC off on the title stops it');
  check(await K(() => KINGSROAD.button('set_music') && SAVE.music && MUSIC.track === 'hall'), 'and on again');
  // style tab
  await K(() => { KINGSROAD.button('style'); KINGSROAD.button('tab_music'); }); await wait(0.6);
  await shot('mu02_tab_locked');
  check(await K(() => KINGSROAD.button('track_tourney') && MUSIC.track === 'hall'), 'a locked track does not play');
  await K(() => { Object.assign(SAVE.lessons, { c01: { stars: 3 }, c02: { stars: 3 }, c03: { stars: 3 }, c04: { stars: 3 }, c05: { stars: 3 }, c06: { stars: 1 } }); });
  check(await K(() => KINGSROAD.button('track_tourney') && MUSIC.track === 'tourney' && SAVE.track === 'tourney'), 'Grand Tourney plays once unlocked');
  await pg.waitForTimeout(500); await wait(0.6); await shot('mu03_tab_playing');
  check(await K(() => KINGSROAD.button('track_arcade') && MUSIC.track === 'arcade'), 'Night Arcade plays');
  // ducking
  await pg.waitForTimeout(1800); // past the fade-in
  const g0 = await K(() => MUSIC.out.gain.value);
  await K(() => sfx('fanfare')); await pg.waitForTimeout(400);
  const g1 = await K(() => MUSIC.out.gain.value);
  check(g1 < g0 * 0.5, `music dips under the fanfare (${g0.toFixed(2)} -> ${g1.toFixed(2)})`);
  check(await K(() => KINGSROAD.button('music_toggle') && !MUSIC.track), 'MUSIC OFF in the tab');
  await wait(0.2); await shot('mu04_tab_off');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
