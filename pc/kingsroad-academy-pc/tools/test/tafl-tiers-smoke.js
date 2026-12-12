// Hnefatafl Tiers 2 and 3 in headless Chromium (or the nodom stand-in): every puzzle lesson played through on the
// real screen with the right answers (scripted replies and all), a wrong move taken back, a HINT, the Tier 2
// ceremony (Ember Hall board), HINT switched off in Tier 3, both challenge games won (a strong computer plays
// our side), and the final ceremony (Aurora board).
// Run from the game folder: node tools/test/tafl-tiers-smoke.js <folder for screenshots>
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
  // the Hnefatafl Basics already done (and its ceremony seen)
  await pg.addInitScript(() => {
    localStorage.clear();
    const lessons = {}; for (let i = 1; i <= 6; i++) lessons['t0' + i] = { stars: 3 };
    localStorage.setItem('kingsroad-pc.v1', JSON.stringify({ lessons, rewards: { 'tafl.tier1': true } }));
  });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);
  const saved = () => K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')));

  for (let li = 6; li < 20; li++) {
    await K(i => KINGSROAD.startLesson(i, 'tafl'), li);
    const id = await K(() => KINGSROAD.S.lesson.run.def.id);
    let first = true;
    for (let guard = 0; guard < 60; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase, part: r.step.part || '' }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase !== 'play' && st.phase !== 'read') { await wait(0.4); continue; }
      if (st.kind === 'read') { if (st.i === 0) { await wait(0.6); await shot(`tt_${id}_a_read`); } await wait(0.3); await K(() => KINGSROAD.button('l_continue')); await wait(0.1); continue; }
      if (first) {
        first = false; await wait(0.6); await shot(`tt_${id}_b_puzzle`);
        if (li >= 15) { // Tier 3: no hints
          await K(() => KINGSROAD.button('l_hint'));
          check(await K(() => !KINGSROAD.S.lesson.hint), `${id}: HINT is switched off`);
        }
      }
      // lesson t10: a capture that lets the king out is taken back; lesson t11: a HINT
      if (id === 't10' && st.i === 3) {
        const before = await K(() => KINGSROAD.S.session.pos.toString());
        const wrong = await K(() => { const r = KINGSROAD.S.lesson.run, s = KINGSROAD.S.session; const ok = new Set(r.step.expect); const m = s.legal().find(x => !ok.has(s.pos.moveId(x)) && x.caps && x.caps.length); return m ? s.pos.moveId(m) : s.pos.moveId(s.legal().find(x => !ok.has(s.pos.moveId(x)))); });
        await K(w => KINGSROAD.move(w), wrong); await wait(0.3); await shot('tt_t10_wrong');
        await wait(2); check(await K(b => KINGSROAD.S.session.pos.toString() === b && KINGSROAD.S.lesson.phase === 'play', before), `t10: the wrong move ${wrong} is taken back`);
      }
      if (id === 't11' && st.i === 1) {
        await K(() => KINGSROAD.lessonHint()); await wait(0.4); await shot('tt_t11_hint');
        check(await K(() => !!KINGSROAD.S.lesson.hint), 't11: HINT shows a move');
      }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const m of ids) { await K(m => KINGSROAD.move(m), m); await wait(0.7); }
      await wait(1.6);
    }
    const g = await K(() => { const l = KINGSROAD.S.lesson; return { kind: l.run.kind, phase: l.phase }; });
    if (g.kind === 'game' && g.phase !== 'done') {
      const meta = await K(() => KINGSROAD.S.session.meta);
      check(meta.human === 1 && meta.level === (id === 't17' ? 1 : 2), `${id}: the game: you defend against ${id === 't17' ? 'Squire' : 'Knight'} (${JSON.stringify(meta)})`);
      check(await K(() => { const b = KINGSROAD.S.buttons.find(x => x.id === 'l_hint'); return !b || b.disabled; }), `${id}: no HINT in the game`);
      await wait(0.5); await shot(`tt_${id}_c_game`);
      let plies = 0;
      for (let n = 0; n < 600; n++) {
        const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length }; });
        if (st.over) break;
        if (!st.mine) { await wait(0.3); continue; }
        await K(() => { const s = KINGSROAD.S.session, p = new Hnefatafl(s.pos.toString());
          const best = aiThinkNow(p, CFG.aiLevels[3], s.pos.historyHashes ? s.pos.historyHashes() : []).best;
          KINGSROAD.commitMove(s.legal().find(x => s.pos.moveId(x) === p.moveId(best))); });
        plies++;
        if (plies === 8) { await wait(0.4); await shot(`tt_${id}_d_midgame`); }
        await wait(0.4);
      }
      const res = await K(() => ({ r: KINGSROAD.S.session.result, n: KINGSROAD.S.session.moves.length }));
      check(res.r && res.r.winner === 1, `${id}: the defenders win (${JSON.stringify(res)})`);
      await wait(2.6); await shot(`tt_${id}_e_win`);
      check(await K(() => KINGSROAD.button('l_collect')), `${id}: FINISH`);
      await wait(1);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, stars: l.done && l.done.stars }; });
    check(r.phase === 'done' && r.stars >= 1, `${id} complete (${JSON.stringify(r)})`);
    if (id === 't15' || id === 't20') {
      await wait(3.5); await shot(`tt_${id}_done`);
      check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), `${id}: TIER COMPLETE leads to the ceremony on the map`);
      await wait(2.8); await shot(`tt_${id}_reward`);
      check(await K(() => KINGSROAD.button('reward_use')), `${id}: USE IT NOW`);
      const sv = await saved();
      const want = id === 't15' ? 'ember' : 'aurora';
      check(sv.taflBoard === want && sv.rewards[id === 't15' ? 'tafl.tier2' : 'tafl.tier3'], `${id}: the ${want} board is put on and the reward remembered (${sv.taflBoard})`);
      await wait(0.6); await shot(`tt_${id}_map_after`);
    }
  }
  const sv = await saved();
  check(Object.keys(sv.lessons).filter(k => /^t\d\d$/.test(k)).length === 20, 'all twenty Hnefatafl lessons saved');
  check(!sv.rewards.tier2 && !sv.rewards.tier3, 'the chess rewards are untouched');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
