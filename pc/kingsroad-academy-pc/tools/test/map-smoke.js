// The campaign map in headless Chromium: a fresh map, scrolling, lesson cards, locked lessons, skipping ahead to
// the Basics boss, and the Tier 1 reward ceremony. Run from the game folder: node tools/test/map-smoke.js <folder>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { if (!sessionStorage.getItem('keep')) localStorage.clear(); });
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  await pg.goto(url);
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  await K(() => KINGSROAD.button('camp')); await wait(0.5);
  await shot('p01_map_fresh');
  check(await K(() => KINGSROAD.S.screen === 'map'), 'map open');
  // a locked lesson explains itself
  check(await K(() => KINGSROAD.button('node2')), 'tap locked lesson 3');
  await wait(0.4); await shot('p02_locked_card');
  check(await K(() => !KINGSROAD.button('card_play') || KINGSROAD.S.screen === 'map'), 'locked: PLAY does nothing');
  // tapping empty space closes the card
  await K(() => KINGSROAD.tap(20, KINGSROAD.L.H * 0.3));
  check(await K(() => KINGSROAD.S.map.sel === -1), 'tap outside closes the card');
  // scroll down to the boss and the tiers below
  await K(() => { const x = KINGSROAD.L.W / 2, y = KINGSROAD.L.H * 0.7; KINGSROAD.drag(x, y, x, y - 900); });
  check(await K(() => KINGSROAD.S.map.scroll > 0 && KINGSROAD.S.map.sel === -1), 'dragging scrolls, no lesson tapped');
  await wait(0.2); await shot('p03_scrolled');
  await K(() => { const x = KINGSROAD.L.W / 2, y = KINGSROAD.L.H * 0.7; KINGSROAD.drag(x, y, x, y - 2500); });
  await wait(0.2); await shot('p04_bottom');
  // skip ahead: the boss card
  await K(() => KINGSROAD.openMap(5)); await wait(0.2);
  check(await K(() => KINGSROAD.button('node5')), 'tap the boss');
  await wait(0.4); await shot('p05_boss_card');
  check(await K(() => KINGSROAD.button('card_play') && KINGSROAD.S.lesson && KINGSROAD.S.lesson.idx === 5), 'CHALLENGE THE BOSS starts lesson 6');
  // win it (a quick scripted checkmate stands in for a real game)
  await wait(0.5); await K(() => KINGSROAD.button('l_continue')); await wait(0.3);
  await K(() => { const s = KINGSROAD.S.session; s.meta.human = 1; KINGSROAD.S.session = s; for (const id of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) s.play(id); KINGSROAD.beginOver(false); });
  await wait(3);
  check(await K(() => KINGSROAD.button('l_collect')), 'FINISH after beating the boss');
  await wait(3.5); await shot('p06_boss_complete');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'tier reward ceremony starts');
  await wait(0.9); await shot('p07_reward_early');
  await wait(2); await shot('p08_reward');
  await K(() => KINGSROAD.button('reward_ok')); await wait(0.3);
  await shot('p09_after_skip');
  const st = await K(() => { const c = campaignState('chess', SAVE.lessons); return { t2: c.tiers[1].reached, open: c.nodes.slice(0, 5).every(n => n.open), cur: c.current }; });
  check(st.t2 && st.open && st.cur === 0, 'Tier 2 open, skipped lessons open, lesson 1 suggested');
  // the ceremony only happens once
  await K(() => KINGSROAD.toTitle()); await wait(0.2); await shot('p10_title');
  await K(() => KINGSROAD.button('camp'));
  check(await K(() => !KINGSROAD.S.map.reward), 'no second ceremony');
  // a finished lesson's card
  await K(() => { SAVE.lessons.c01 = { stars: 2 }; KINGSROAD.openMap(0); KINGSROAD.button('node0'); }); await wait(0.4);
  await shot('p11_done_card');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
