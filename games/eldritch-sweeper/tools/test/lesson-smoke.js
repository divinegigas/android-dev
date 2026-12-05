// The horror lessons: SHOW ME HOW on the new-horror screen, every lesson page, and the Journal's HORRORS tab.
// Run: node tools/test/lesson-smoke.js <folder for screenshots>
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
  // level 5: the Great Old One's screen now offers a lesson
  await E(() => { ELDRITCH.startLevel(5); ELDRITCH.step(1 / 60, 80); }); await shot('l0_newtype_goo');
  await tap('lesson'); await step(5);
  ok.push(await E(() => ELDRITCH.S.overlay === 'lesson'));
  for (let p = 1; p <= 3; p++) { await step(190); await shot('l_goo_' + p); await tap(p < 3 ? 'tnext' : 'tdone'); }
  await step(30);
  ok.push(await E(() => ELDRITCH.S.overlay === 'intro')); // GOT IT goes on to the level card
  // I'LL MANAGE skips straight to the level card
  await E(() => { ELDRITCH.startLevel(9); ELDRITCH.step(1 / 60, 80); }); await tap('newtype'); await step(5);
  ok.push(await E(() => ELDRITCH.S.overlay === 'intro'));
  // every other lesson, every page
  for (const t of ['shoggoth', 'angles', 'herald']) {
    await E(t => { ELDRITCH.startLevel({ shoggoth: 9, angles: 13, herald: 17 }[t]); ELDRITCH.step(1 / 60, 80); }, t);
    await tap('lesson');
    for (let p = 1; p <= 3; p++) { await step(190); await shot(`l_${t}_${p}`); await tap(p < 3 ? 'tnext' : 'tdone'); }
  }
  // the Journal's HORRORS tab, up to the Stars: the Herald is still sealed
  await E(() => { SAVE.journalSeen = 14; ELDRITCH.toTitle(); ELDRITCH.step(1 / 60, 5); ELDRITCH.tapButton('journal'); ELDRITCH.step(1 / 60, 5); ELDRITCH.tapButton('tab_horrors'); ELDRITCH.step(1 / 60, 20); });
  await shot('l_journal_horrors');
  await tap('h_angles'); await step(100); await shot('l_journal_lesson');
  ok.push(await E(() => ELDRITCH.S.overlay === 'lesson' && ELDRITCH.S.screen === 'journal'));
  await tap('tclose'); await step(5);
  ok.push(await E(() => !ELDRITCH.S.overlay && ELDRITCH.S.screen === 'journal'));
  ok.push(await E(() => !ELDRITCH.S.buttons.find(b => b.id === 'h_herald'))); // not met yet: no lesson
  console.log('checks', ok.join(','));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || ok.includes(false)) process.exit(1);
})();
