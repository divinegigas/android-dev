// Music: the right track and layers for each place, the Music Room, and new-track unlock cards.
// Run: node tools/test/music-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(900);
  const E = (fn, arg) => pg.evaluate(fn, arg);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const tap = id => E(id => ELDRITCH.tapButton(id), id);
  const ok = [], now = () => E(() => ({ song: MUSIC.songId, level: MUSIC.level, tracks: SAVE.tracks.join(',') }));
  await E(() => { ELDRITCH.frozen = true; ELDRITCH.tap(5, 5); ELDRITCH.step(1 / 60, 10); }); // first tap starts audio
  let m = await now(); console.log('title', JSON.stringify(m)); ok.push(m.song === 'tide');
  // reaching level 5 earns Drowned Bells: its unlock card plays it
  await E(() => { SAVE.level = 4; SAVE.maxLevel = 4; ELDRITCH.startLevel(4); ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); ELDRITCH.S.mode = 'seal';
    const b = ELDRITCH.S.run.board; b.horrors.forEach(h => { const p = ELDRITCH.cellCenter(h.cells[0]); ELDRITCH.tap(p.x, p.y); }); ELDRITCH.step(1 / 60, 200); });
  const q = await E(() => ELDRITCH.S.unlockQueue.join()); console.log('queue', q); ok.push(q.endsWith('track:drowned'));
  await E(() => { ELDRITCH.tapButton('next'); for (let k = 0; k < 3; k++) { ELDRITCH.step(1 / 60, 80); ELDRITCH.tapButton('unlock'); } ELDRITCH.step(1 / 60, 90); });
  await shot('m1_unlock_track');
  m = await now(); console.log('on the card', JSON.stringify(m)); ok.push(m.song === 'drowned' && m.level === 4);
  await tap('unlock'); await E(() => ELDRITCH.step(1 / 60, 20));
  // in the Deep, Drowned Bells plays with two layers; at 1 sanity, three
  m = await now(); console.log('level 5', JSON.stringify(m)); ok.push(m.song === 'drowned' && m.level === 2);
  await E(() => { ELDRITCH.S.overlay = null; ELDRITCH.S.run.sanity = 1; ELDRITCH.step(1 / 60, 5); });
  m = await now(); ok.push(m.level === 3);
  // the Music Room: pick a track, it plays everywhere
  await E(() => { ELDRITCH.toTitle(); ELDRITCH.step(1 / 60, 5); ELDRITCH.tapButton('gear'); ELDRITCH.step(1 / 60, 5); }); await shot('m2_settings');
  await tap('mroom'); await E(() => ELDRITCH.step(1 / 60, 20)); await shot('m3_music_room');
  await tap('trk_drowned'); await E(() => ELDRITCH.step(1 / 60, 20)); await shot('m4_room_chosen');
  ok.push(await E(() => SAVE.track === 'drowned' && MUSIC.songId === 'drowned'));
  await E(() => { ELDRITCH.toTitle(); ELDRITCH.step(1 / 60, 5); }); ok.push((await now()).song === 'drowned');
  // three Free Mode wins earn Hale's Silence
  await E(() => { SAVE.track = 'auto'; SAVE.freeWins = 2; ELDRITCH.startFree(Object.assign(FREE_DEFAULT(), { w: 5, h: 5, preset: 'initiate' })); ELDRITCH.step(1 / 60, 30); ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); ELDRITCH.S.mode = 'seal';
    const b = ELDRITCH.S.run.board; b.horrors.forEach(h => { const p = ELDRITCH.cellCenter(h.cells[0]); ELDRITCH.tap(p.x, p.y); }); ELDRITCH.step(1 / 60, 220); });
  await shot('m5_free_win');
  ok.push(await E(() => SAVE.freeWins === 3 && ELDRITCH.S.unlockQueue.join() === 'track:hale'));
  await E(() => { ELDRITCH.tapButton('next'); ELDRITCH.step(1 / 60, 100); }); await shot('m6_unlock_hale');
  ok.push((await now()).song === 'hale');
  console.log('checks', ok.join(','));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || ok.includes(false)) process.exit(1);
})();
