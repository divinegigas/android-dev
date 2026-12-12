// Tier 2 (lessons 7-15, the guided puzzles) in headless Chromium: every lesson played through on the real
// screen with the right answers (scripted replies and all), a wrong move taken back, a HINT, then the boss
// (the review set) finishing the tier: TIER COMPLETE, the map ceremony and the Neon Arcade board.
// Run from the game folder: node tools/test/tier2-smoke.js <folder for screenshots>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = process.argv[2] || '.';
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  // Tier 1 already done (and its ceremony seen)
  await pg.addInitScript(() => {
    localStorage.clear();
    const lessons = {}; for (const id of ['c01', 'c02', 'c03', 'c04', 'c05', 'c06']) lessons[id] = { stars: 3 };
    localStorage.setItem('kingsroad-pc.v1', JSON.stringify({ lessons, rewards: { tier1: true } }));
  });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);
  const lessonState = () => K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase, id: r.def.id }; });

  await K(() => KINGSROAD.openMap()); await wait(0.6); await shot('u00_map_tier2');
  check(await K(() => KINGSROAD.S.screen === 'map'), 'map opens with Tier 2 reached');

  for (let li = 6; li <= 14; li++) {
    await K(i => KINGSROAD.startLesson(i), li);
    let firstMove = true;
    for (let guard = 0; guard < 40; guard++) {
      const st = await lessonState();
      if (st.phase === 'done') break;
      if (st.phase !== 'play' && st.phase !== 'read') { await wait(0.3); continue; }
      if (st.kind === 'read') {
        await wait(1.2); if (st.i === 0) await shot(`u_${st.id}_a_read`);
        await K(() => KINGSROAD.button('l_continue')); await wait(0.1); continue;
      }
      if (firstMove) { await wait(1.2); await shot(`u_${st.id}_b_puzzle`); firstMove = false; }
      const part = await K(() => KINGSROAD.S.lesson.run.step.part || '');
      if (part.startsWith('SITUATION')) { await wait(0.3); await shot(`u_${st.id}_s${part.split(' ')[1]}`); }
      // lesson 8: a wrong move first (taken back), then a HINT in lesson 9
      if (li === 7 && st.i === 3) {
        await K(() => KINGSROAD.move('b5d6')); await wait(0.3); await shot('u_c08_wrong');
        await wait(1); check(await K(() => KINGSROAD.S.session.pos.pieceAt(Chess.grid.cellOf('b5')) === 'N' && KINGSROAD.S.lesson.phase === 'play'), 'wrong move taken back');
      }
      if (li === 8 && st.i === 3) {
        await K(() => KINGSROAD.lessonHint()); await wait(0.4); await shot('u_c09_hint');
      }
      const id = await K(() => KINGSROAD.S.lesson.run.answer());
      await K(id => KINGSROAD.move(id), id);
      await wait(0.25);
      if (li === 12 && st.i === 4) await shot('u_c13_reply');
      await wait(2);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, stars: l.done && l.done.stars, slips: l.run.slips, id: l.run.def.id }; });
    const want = li === 7 || li === 8 ? 2 : 3;
    check(r.phase === 'done' && r.stars === want, `${r.id} complete with ${want} stars (${JSON.stringify(r)})`);
    if (li === 9 || li === 14) { await wait(3.5); await shot(`u_${r.id}_done`); }
  }
  const saved = await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons);
  check(Object.keys(saved).length === 15, `fifteen lessons saved (${Object.keys(saved).length})`);
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map'), 'TIER COMPLETE leads to the map');
  await wait(2.9); await shot('u_reward');
  check(await K(() => KINGSROAD.S.map.reward && KINGSROAD.S.map.reward.tier === 1), 'Tier 2 ceremony on the map');
  check(await K(() => KINGSROAD.button('reward_use')), 'USE IT NOW in the ceremony');
  check(await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).board === 'neon'), 'Neon Arcade board put on');
  await wait(0.5); await shot('u_map_after');
  // a Tier 2 puzzle on the Neon board
  await K(() => KINGSROAD.startLesson(7)); await wait(0.3); await K(() => KINGSROAD.button('l_continue')); await wait(1.2);
  await shot('u_neon_puzzle');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
