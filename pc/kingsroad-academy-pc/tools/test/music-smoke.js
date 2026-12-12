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
  const ids = await K(() => COSMETICS.music.map(m => m.id));
  const only = process.env.TRACKS ? process.env.TRACKS.split(',') : ids;
  check(ids.length === 13, `13 tracks (${ids.join(', ')})`);
  for (const id of only) {
    const r = await K(async id => {
      const { data, notes, rate } = await musicRenderOffline(id, 16);
      const secs = data.length / rate, quarter = Math.floor(data.length / 4), rms = [];
      let peak = 0, bad = 0;
      for (let q = 0; q < 4; q++) {
        let s = 0;
        for (let i = q * quarter; i < (q + 1) * quarter; i++) { const v = data[i]; if (!isFinite(v)) bad++; s += v * v; peak = Math.max(peak, Math.abs(v)); }
        rms.push(Math.sqrt(s / quarter));
      }
      // how the energy splits across low, middle and high (one-pole filters at 250 Hz and 2.5 kHz)
      const k1 = 1 - Math.exp(-2 * Math.PI * 250 / rate), k2 = 1 - Math.exp(-2 * Math.PI * 2500 / rate);
      let l1 = 0, l2 = 0; const band = [0, 0, 0];
      for (let i = 0; i < data.length; i++) { const v = data[i]; l1 += k1 * (v - l1); l2 += k2 * (v - l2); band[0] += l1 * l1; band[1] += (l2 - l1) ** 2; band[2] += (v - l2) ** 2; }
      const bt = band[0] + band[1] + band[2] || 1;
      // 16-bit WAV for listening
      const pcm = new Int16Array(data.length); for (let i = 0; i < data.length; i++) pcm[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
      return { notes, secs, peak, rms, bad, bands: band.map(x => Math.round(100 * x / bt)), wav: Array.from(new Uint8Array(pcm.buffer)), rate };
    }, id);
    const db = x => (20 * Math.log10(x)).toFixed(1);
    console.log(`${id}: ${r.secs.toFixed(1)} s, ${r.notes} notes, peak ${db(r.peak)} dB, section loudness ${r.rms.map(db).join(' / ')} dB, energy low/mid/high ${r.bands.join('/')}%`);
    check(r.bands[0] < 80 && r.bands[1] > 10, `${id}: not all bass, with a real middle`);
    check(r.bad === 0, `${id}: no broken samples`);
    check(r.peak < 0.98, `${id}: no clipping`);
    check(r.rms.every(x => x > 0.008), `${id}: every section is audible`);
    check(r.rms.every(x => x < 0.3), `${id}: never too loud`);
    const avg = Math.sqrt(r.rms.reduce((a, x) => a + x * x, 0) / 4);
    check(avg > 0.035 && avg < 0.09, `${id}: about as loud as the others (${db(avg)} dB, aim -21 to -29)`);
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
  check(await K(() => KINGSROAD.button('track_cafe') && MUSIC.track === 'hall'), 'a locked track does not play');
  check(await K(() => S.style.pop && /6 stars in the Chess lessons/.test(S.style.pop.text)), 'and says how many stars, in which game');
  await K(() => { for (let i = 1; i <= 10; i++) SAVE.lessons['c' + String(i).padStart(2, '0')] = { stars: 3 }; }); // 30 chess stars
  check(await K(() => KINGSROAD.button('track_tourney') && MUSIC.track === 'tourney' && SAVE.track === 'tourney'), 'Grand Tourney plays once chess has 30 stars');
  check(await K(() => KINGSROAD.button('track_kissa') && MUSIC.track === 'tourney'), 'chess stars do not open a shogi track');
  await K(() => { SAVE.lessons.s01 = { stars: 3 }; SAVE.lessons.s02 = { stars: 3 }; });
  check(await K(() => KINGSROAD.button('track_kissa') && MUSIC.track === 'kissa'), 'Kissa After Hours plays with 6 shogi stars');
  await pg.waitForTimeout(500); await wait(0.6); await shot('mu03_tab_playing');
  check(await K(() => KINGSROAD.button('track_arcade') && MUSIC.track === 'arcade'), 'Night Arcade plays');
  // a game's own tab lists that game first
  await K(() => { KINGSROAD.button('style_menu'); openStyle('glinski'); KINGSROAD.button('tab_music'); }); await wait(0.6);
  await shot('mu05_tab_hex');
  check(await K(() => { const b = S.buttons.find(x => x.id === 'track_warsaw'), c = S.buttons.find(x => x.id === 'track_cafe'); return b && c && b.r[1] < c.r[1]; }), 'from hex chess, its tracks come first');
  check(await K(() => S.buttons.filter(x => x.id.startsWith('track_')).every(x => x.r[1] + x.r[3] < L.H - L.safeBottom)), 'every track card fits on the screen');
  await K(() => { KINGSROAD.button('style_menu'); KINGSROAD.button('style'); KINGSROAD.button('tab_music'); KINGSROAD.button('track_arcade'); }); await wait(0.6);
  // ducking
  await pg.waitForTimeout(1800); // past the fade-in
  const g0 = await K(() => MUSIC.out.gain.value);
  await K(() => sfx('fanfare')); await pg.waitForTimeout(400);
  const g1 = await K(() => MUSIC.out.gain.value);
  check(g1 < g0 * 0.5, `music dips under the fanfare (${g0.toFixed(2)} -> ${g1.toFixed(2)})`);
  check(await K(() => KINGSROAD.button('music_toggle') && !MUSIC.track), 'MUSIC OFF in the tab');
  await wait(0.2); await shot('mu04_tab_off');
  // finishing a lesson that crosses a track's star count says so
  await K(() => { SAVE.lessons = { t02: { stars: 3 }, t03: { stars: 2 } }; KINGSROAD.startLesson(0, 'tafl'); });
  await wait(0.5);
  const won = await K(() => { S.lesson.run.stars = 3; finishLesson(); return S.lesson.done.track && S.lesson.done.track.id; });
  check(won === 'fjord', `a lesson that reaches 6 Hnefatafl stars wins Fjord Night (${won})`);
  await wait(4); await shot('mu06_new_track');
  const again = await K(() => { S.lesson.run.stars = 3; finishLesson(); return S.lesson.done.track; });
  check(again === null, 'replaying it wins nothing new');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
