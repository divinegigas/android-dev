// The title, settings, THE JOURNAL (opening, entries, endings) and Free Mode. Saves screenshots.
// Run: node tools/test/extras-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(900);
  const E = (fn, arg) => pg.evaluate(fn, arg);
  await E(() => { ELDRITCH.frozen = true; });
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const step = (n = 20) => E(n => ELDRITCH.step(1 / 60, n), n);
  const tap = id => E(id => ELDRITCH.tapButton(id), id);
  const ok = [];
  await step(); await shot('x01_title_new');
  await tap('free'); await step(10); await shot('x02_door_sealed');
  ok.push(await E(() => ELDRITCH.S.screen === 'title'));
  await tap('gear'); await step(); await shot('x03_settings'); await tap('sdone');
  // the journal on a fresh save: only the opening is there
  await tap('journal'); await step(); await shot('x04_journal_opening');
  await tap('tab_entries'); await step(); await shot('x05_entries_fresh');
  // part way through the campaign: 9 entries found, one ending seen
  await E(() => { SAVE.level = 10; SAVE.maxLevel = 10; SAVE.journalSeen = 9; SAVE.endingsSeen = ['whispers']; });
  await step(); await shot('x06_entries_found');
  await E(() => { const r = ELDRITCH.S; r.jv.scroll = 700; }); await step(); await shot('x07_entries_scrolled');
  await tap('tab_endings'); await step(); await shot('x08_endings');
  await tap('end_whispers'); await step(150); await shot('x09_ending_replay');
  await tap('skip'); await step(); ok.push(await E(() => ELDRITCH.S.screen === 'journal' && ELDRITCH.S.jv.tab === 'endings'));
  await tap('tab_opening'); await tap('jplay'); await step(60); await shot('x10_opening_replay');
  await tap('skip'); await step(); ok.push(await E(() => ELDRITCH.S.screen === 'journal'));
  await tap('jclose'); await step(); await shot('x11_title_progress');
  // win level 4: Free Mode opens, with only the Deep One and the Great Old One on offer
  await E(() => { SAVE.level = 4; SAVE.maxLevel = 4; ELDRITCH.startLevel(4); ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); ELDRITCH.S.mode = 'seal';
    const b = ELDRITCH.S.run.board; b.horrors.forEach(h => { const p = ELDRITCH.cellCenter(h.cells[0]); ELDRITCH.tap(p.x, p.y); }); ELDRITCH.step(1 / 60, 200); });
  await shot('x11b_free_opened');
  ok.push(await E(() => ELDRITCH.S.freeOpened === true));
  // DESCEND: the unlock cards, one per new thing (Free Mode, the Great Old One, the Deep), then level 5
  const q = await E(() => ELDRITCH.S.unlockQueue.slice());
  console.log('unlocks', JSON.stringify(q));
  ok.push(q.join() === 'mode,type:goo,place:water,track:drowned');
  await tap('next'); await step(24); await shot('x11e_unlock_chains');
  await step(90); await shot('x11f_unlock_mode');
  await tap('unlock'); await step(90); await shot('x11g_unlock_goo');
  await tap('unlock'); await step(90); await shot('x11h_unlock_water');
  await tap('unlock'); await step(90); await shot('x11h2_unlock_drowned');
  await tap('unlock'); await step(10);
  ok.push(await E(() => ELDRITCH.S.run.lv.n === 5 && ELDRITCH.S.overlay !== 'unlock'));
  // a later one: level 8 -> 9 brings the Shoggoth and the Sky
  await E(() => { ELDRITCH.startLevel(8); ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); ELDRITCH.S.mode = 'seal';
    const b = ELDRITCH.S.run.board; b.horrors.forEach(h => { const p = ELDRITCH.cellCenter(h.cells[0]); ELDRITCH.tap(p.x, p.y); }); ELDRITCH.step(1 / 60, 200); });
  ok.push(await E(() => ELDRITCH.S.unlockQueue.join() === 'type:shoggoth,place:sky,track:coil'));
  await tap('wmenu'); await step(90); await shot('x11i_unlock_shoggoth');
  await tap('unlock'); await step(90); await shot('x11j_unlock_sky');
  await tap('unlock'); await step(90);
  await tap('unlock'); await step(5);
  ok.push(await E(() => ELDRITCH.S.screen === 'title'));
  await step(10); await shot('x11c_title_door_open');
  await tap('free'); await step(); await shot('x11d_free_setup_early');
  ok.push(await E(() => ELDRITCH.S.screen === 'freesetup'));
  await E(() => ELDRITCH.toTitle());
  // finish the campaign: everything is open
  await E(() => { SAVE.complete = true; earnTracks(); }); await step(); await shot('x12_title_complete');
  await tap('free'); await step(); await shot('x13_free_setup');
  // a wide board, Madman, every horror
  await E(() => { const f = ELDRITCH.S.free; f.w = 14; f.h = 8; f.preset = 'madman'; f.types = ['deepone', 'goo', 'shoggoth', 'angles', 'herald']; f.sanity = 4; f.seals = 'plus1'; ELDRITCH.step(1 / 60, 5); });
  await shot('x14_free_custom');
  await tap('fbegin'); await step(90); await shot('x15_free_card');
  await E(() => { ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); }); await shot('x16_free_board');
  const info = await E(() => ({ w: ELDRITCH.S.run.board.w, h: ELDRITCH.S.run.board.h, n: ELDRITCH.S.run.board.horrors.length, types: ELDRITCH.S.run.board.typeCounts(), free: ELDRITCH.S.run.lv.free }));
  console.log('free board', JSON.stringify(info));
  // a release in Free Mode is not counted
  const before = await E(() => SAVE.released);
  await E(() => { const b = ELDRITCH.S.run.board; const hr = b.horrors.find(h => b.state[h.cells[0]] === 0); const p = ELDRITCH.cellCenter(hr.cells[0]); ELDRITCH.tap(p.x, p.y); ELDRITCH.step(1 / 60, 300); });
  ok.push(await E(b4 => SAVE.released === b4, before));
  // seal the rest: the Free Mode win
  await E(() => { const b = ELDRITCH.S.run.board; ELDRITCH.S.mode = 'seal'; b.horrors.filter(h => b.state[h.cells[0]] === 0).forEach(h => { const p = ELDRITCH.cellCenter(h.cells[0]); ELDRITCH.tap(p.x, p.y); }); ELDRITCH.step(1 / 60, 260); });
  await shot('x17_free_won');
  ok.push(await E(() => ELDRITCH.S.overlay === 'won'));
  // no-guess: the summoning screen, then a fair board
  await tap('wmenu'); await step();
  await E(() => { const f = ELDRITCH.S.free; f.w = 9; f.h = 12; f.preset = 'scholar'; f.types = ['deepone', 'goo']; f.noGuess = true; });
  await tap('fbegin'); await E(() => ELDRITCH.step(1 / 60, 1)); await shot('x18_summoning');
  await step(30); await shot('x19_fair_card');
  const fair = await E(() => ({ verified: ELDRITCH.S.run.board.verified, w: ELDRITCH.S.run.board.w, h: ELDRITCH.S.run.board.h }));
  console.log('fair board', JSON.stringify(fair));
  ok.push(fair.verified === true);
  console.log('checks', ok.join(','));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || ok.includes(false)) process.exit(1);
})();
