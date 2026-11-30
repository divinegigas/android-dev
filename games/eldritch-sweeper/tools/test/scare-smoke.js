// The release sequence and game over: every scare (Shaken and Near Madness), the portal, the return,
// the maggots, and the mild setting. Saves screenshots.  Run: node tools/test/scare-smoke.js <folder>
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
  await E(() => { ELDRITCH.frozen = true; }); // time moves only when the test steps it
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const level = n => E(n => { ELDRITCH.startLevel(n); ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); }, n);
  // release a horror with a chosen scare; sanity set so the hit is Shaken (3 -> 2) or Near Madness (2 -> 1)
  const release = (style, sanity) => E(([style, sanity]) => {
    const S = ELDRITCH.S, b = S.run.board; S.forceScare = style; S.run.sanity = sanity; S.mode = 'reveal';
    const hr = b.horrors.find(h => b.state[h.cells[0]] === 0); const p = ELDRITCH.cellCenter(hr.cells[0]); ELDRITCH.tap(p.x, p.y);
  }, [style, sanity]);
  const at = sec => E(sec => ELDRITCH.step(1 / 60, Math.round(sec * 60)), sec);

  await level(9);
  for (const style of ['lunge', 'eyes', 'jaws', 'static']) {
    for (const [tag, san] of [['shaken', 4], ['near', 2]]) {
      await release(style, san);
      await at(style === 'eyes' ? 0.85 : style === 'jaws' ? 0.6 : 0.5); await shot(`s_${style}_${tag}`);
      const ph = await E(() => ELDRITCH.relPhase());
      if (style === 'lunge' && tag === 'shaken') {
        await at(0.95); await shot('s_portal_swallow'); await at(0.55); await shot('s_portal_gone'); await at(0.5); await shot('s_return');
      }
      await at(4);
      if (await E(() => ELDRITCH.S.run.result === 'lost')) { console.log('lost early'); await level(9); }
    }
  }
  // mild setting
  await E(() => { SAVE.scares = 'mild'; }); await release('jaws', 4); await at(0.4); await shot('s_mild');
  await at(4); await E(() => { SAVE.scares = 'full'; });
  // game over: sanity 1 -> 0
  await release('lunge', 1);
  await at(0.8); await shot('g1_final_scare');
  await at(1.0); await shot('g2_shred');
  await at(0.7); await shot('g3_horrors_shown');
  await at(1.0); await shot('g4_maggots');
  await at(1.6); await shot('g5_mind_lost');
  const st = await E(() => ({ overlay: ELDRITCH.S.overlay, maggots: 0 }));
  console.log(JSON.stringify(st));
  // settings on the title
  await E(() => { ELDRITCH.toTitle(); ELDRITCH.step(1 / 60, 10); ELDRITCH.tapButton('scr'); ELDRITCH.step(1 / 60, 5); }); await shot('t_title_settings');
  console.log('scares now', await E(() => SAVE.scares));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || st.overlay !== 'lost') process.exit(1);
})();
