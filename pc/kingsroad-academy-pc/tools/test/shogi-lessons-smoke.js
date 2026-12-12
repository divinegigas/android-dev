// The shogi Basics (lessons s01-s06) in headless Chromium: the shogi menu, the campaign map, every lesson played
// through on the real screen (taps, drops from the hand, the promote picker), a wrong answer, a hint, the tier
// ceremony. Screenshots of the key moments.
// Run from the game folder: node tools/test/shogi-lessons-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  // the shogi menu: LESSONS opens the shogi map
  await K(() => KINGSROAD.carSwitch(1)); await wait(1);
  await shot('sl01_menu');
  check(await K(() => KINGSROAD.button('camp') && KINGSROAD.S.screen === 'map' && KINGSROAD.S.map.vid === 'shogi'), 'CAMPAIGN opens the shogi campaign');
  await wait(0.6); await shot('sl02_map');
  await K(() => KINGSROAD.button('node0')); await wait(0.4); await shot('sl03_card');
  check(await K(() => KINGSROAD.button('card_play') && KINGSROAD.S.lesson.run.variant === 'shogi' && KINGSROAD.L.grid.files === 9), 'PLAY starts shogi lesson 1 on a 9 x 9 board');

  // lesson index -> step index -> screenshot name
  const SHOTS = { 0: { 0: 'sl04_s01_start', 3: 'sl05_s01_capture', 8: 'sl06_s01_sit1' }, 1: { 0: 'sl10_s02_knight', 8: 'sl11_s02_fork' },
    2: { 2: 'sl12_s03_compare', 7: 'sl13_s03_sit1' }, 3: { 0: 'sl14_s04_rook', 4: 'sl15_s04_zone', 6: 'sl17_s04_tokin', 11: 'sl14b_s04_open', 13: 'sl18_s04_sit3' },
    4: { 1: 'sl20_s05_drop', 2: 'sl21_s05_rules', 5: 'sl22_s05_sit1', 6: 'sl23_s05_smother' }, 5: { 0: 'sl30_s06_intro', 1: 'sl31_s06_tips' } };
  for (let li = 0; li < 6; li++) {
    if (li > 0) await K(i => KINGSROAD.startLesson(i, 'shogi'), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase === 'reply') { await wait(0.5); continue; }
      const name = SHOTS[li] && SHOTS[li][st.i];
      if (name) { await wait(0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      // lesson 1, situation 1: a wrong choice first (the pawn takes the gold), then a hint
      if (li === 0 && st.i === 8) {
        await K(() => KINGSROAD.move('8e8d')); await wait(0.3); await shot('sl07_wrong');
        await wait(1);
        check(await K(() => KINGSROAD.S.session.moves.length === 0 && KINGSROAD.S.lesson.phase === 'play'), 'the wrong move slides back');
        await K(() => KINGSROAD.lessonHint()); await wait(0.4); await shot('sl08_hint');
      }
      // lesson 6, the drop: show the targets first
      if (li === 4 && st.i === 1) { await K(() => KINGSROAD.button('hand04')); await wait(0.2); await shot('sl20b_drop_targets'); await K(() => KINGSROAD.button('hand04')); }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const id of ids) {
        if (id.endsWith('+') && !(li === 3 && st.i === 9)) { // the picker (a forced promotion asks nothing)
          await K(id => { KINGSROAD.tapCell(id.slice(0, 2)); KINGSROAD.tapCell(id.slice(2, 4)); }, id);
          await wait(0.3);
          if (li === 3 && st.i === 5) await shot('sl16_s04_picker');
          if (li === 3 && st.i === 14) await shot('sl19_s04_sit4_picker');
          check(await K(() => !!KINGSROAD.S.promo), `promote picker opens for ${id}`);
          await K(() => KINGSROAD.button('promo_yes'));
        } else await K(id => KINGSROAD.move(id), id);
        await wait(0.7);
      }
      if (li === 4 && st.i === 7) { await wait(0.1); await shot('sl24_s05_mate'); }
      await wait(1.6);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, kind: l.run.kind, stars: l.done && l.done.stars, slips: l.run.slips }; });
    if (li < 5) check(r.phase === 'done' && r.stars === (li === 0 ? 2 : 3), `shogi lesson ${li + 1} complete (${JSON.stringify(r)})`);
    else check(r.kind === 'game', 'shogi lesson 6 reaches the game');
  }
  // lesson 6: a real game against Pupil (two-piece handicap), won by following HINT
  await wait(0.5); await shot('sl32_s06_game_start');
  check(await K(() => KINGSROAD.S.session.mode === 'ai' && KINGSROAD.S.session.meta.human === 0), 'the boss game is against the computer, you are Sente');
  let moves = 0, sawAI = false, sawDropHint = false;
  for (; moves < 400; moves++) {
    const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length, ai: !!KINGSROAD.S.ai }; });
    if (st.over) break;
    if (st.ai) sawAI = true;
    if (!st.mine) { await wait(0.3); continue; }
    await K(() => KINGSROAD.lessonHint());
    if (moves === 0) { await wait(0.2); await shot('sl33_s06_hint'); }
    const hint = await K(() => { const h = KINGSROAD.S.lesson.hint, s = KINGSROAD.S.session;
      // the move the hint shows: same squares; a promotion when there's a choice
      const c = s.legal().filter(x => x.to === h.to && (h.from < 0 ? x.drop : x.from === h.from));
      const msg = KINGSROAD.S.lesson.msg && KINGSROAD.S.lesson.msg.text || '';
      const m = c.find(x => x.drop && msg.includes(SHOGI_NAMES[SG_LETTERS[x.drop]].toLowerCase())) || c.find(x => x.promo) || c[0];
      KINGSROAD.S.lesson.hint = null; KINGSROAD.commitMove(m); return { drop: !!(m && m.drop) }; });
    if (hint.drop && !sawDropHint) { sawDropHint = true; }
    if (moves === 30) { await wait(0.5); await shot('sl34_s06_midgame'); }
    await wait(0.4);
  }
  check(sawAI, 'the computer thought about its moves');
  const res = await K(() => KINGSROAD.S.session.result);
  check(res && res.reason === 'checkmate' && res.winner === 0, `beat Pupil by checkmate (${JSON.stringify(res)}, ${await K(() => KINGSROAD.S.session.moves.length)} plies)`);
  await wait(2.5); await shot('sl35_s06_win');
  check(await K(() => KINGSROAD.button('l_collect')), 'FINISH button after the win');
  await wait(1);
  await wait(3); await shot('sl25_complete');
  const saved = await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons);
  check(['s01', 's02', 's03', 's04', 's05', 's06'].every(id => saved[id] && saved[id].stars > 0), 'all six shogi lessons saved');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'TIER COMPLETE: the shogi tier ceremony');
  await wait(2.8); await shot('sl26_reward');
  check(await K(() => KINGSROAD.button('reward_ok') && !KINGSROAD.S.map.reward), 'ONWARD closes the ceremony');
  check(await K(() => { const r = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).rewards; return r['shogi.tier1'] && !r.tier1; }), 'the shogi reward is remembered apart from chess');
  await wait(0.3); await shot('sl27_map_after');
  // Tier 2 (lessons 7-10): open on the map, then every puzzle played through
  await K(() => KINGSROAD.openMap(undefined, 'shogi')); await wait(0.6);
  check(await K(() => { const n = KINGSROAD.mapLayout().nodes[6]; return !!n; }), 'shogi map has a lesson 7 node');
  const SHOTS2 = { 6: { 3: 'sl40_s07_sit1' }, 7: { 2: 'sl41_s08_warmup', 3: 'sl42_s08_bishop', 5: 'sl43_s08_knight' }, 8: { 0: 'sl44_s09_pin', 1: 'sl45_s09_skewer', 5: 'sl46_s09_dragon' }, 9: { 0: 'sl47_s10_tsume', 2: 'sl48_s10_pawnrule' },
    10: { 0: 'sl53_s11_mino', 5: 'sl54_s11_build', 6: 'sl55_s11_knight' }, 11: { 3: 'sl56_s12_trap', 4: 'sl57_s12_drop' },
    12: { 3: 'sl58_s13_golds' }, 13: { 0: 'sl59_s14_threat', 4: 'sl60_s14_rook' }, 14: { 0: 'sl61_s15_boss', 3: 'sl62_s15_fork' } };
  for (let li = 6; li < 15; li++) {
    await K(i => KINGSROAD.startLesson(i, 'shogi'), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase }; });
      if (st.phase === 'done') break;
      if (st.phase === 'reply') { await wait(0.5); continue; }
      const name = SHOTS2[li] && SHOTS2[li][st.i];
      if (name) { await wait(0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const id of ids) {
        if (id.endsWith('+') && id[1] !== '*') {
          await K(id => { KINGSROAD.tapCell(id.slice(0, 2)); KINGSROAD.tapCell(id.slice(2, 4)); }, id);
          await wait(0.3);
          if (await K(() => !!KINGSROAD.S.promo)) await K(() => KINGSROAD.button('promo_yes'));
        } else await K(id => KINGSROAD.move(id), id);
        await wait(0.7);
      }
      if (li === 8 && st.i === 3) { await wait(0.3); await shot('sl49_s09_check'); }
      if (li === 9 && st.i === 3) { await wait(0.1); await shot('sl50_s10_mate'); }
      await wait(1.6);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, stars: l.done && l.done.stars }; });
    check(r.phase === 'done' && r.stars === 3, `shogi lesson ${li + 1} complete (${JSON.stringify(r)})`);
  }
  await wait(3); await shot('sl51_s15_complete');
  check(await K(() => ['s07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15'].every(id => { const l = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons; return l[id] && l[id].stars === 3; })), 'Tier 2 lessons 7-15 saved');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'TIER 2 COMPLETE: the ceremony');
  await wait(2.8); await shot('sl52_tier2_reward');
  check(await K(() => KINGSROAD.button('reward_ok') && !KINGSROAD.S.map.reward), 'ONWARD closes the Tier 2 ceremony');
  check(await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).rewards['shogi.tier2']), 'the shogi Tier 2 reward is remembered');
  await wait(1); await shot('sl52b_map_tier2');

  // Tier 3 (lessons 16-20): no hints; puzzles played through, the games against Knight won by fiat
  const SHOTS3 = { 15: { 2: 'sl70_s16_sit1' }, 16: { 0: 'sl71_s17_intro' }, 17: { 6: 'sl72_s18_sit3' }, 18: { 2: 'sl73_s19_fork' }, 19: { 0: 'sl75_s20_boss', 1: 'sl76_s20_strike' } };
  for (let li = 15; li < 20; li++) {
    await K(i => KINGSROAD.startLesson(i, 'shogi'), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase === 'reply') { await wait(0.5); continue; }
      const name = SHOTS3[li] && SHOTS3[li][st.i];
      if (name) { await wait(0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      check(await K(() => { const b = KINGSROAD.S.buttons.find(x => x.id === 'l_hint'); return !b || b.disabled; }), `lesson ${li + 1} step ${st.i}: no HINT`);
      const id = await K(() => KINGSROAD.S.lesson.run.answer());
      if (id.endsWith('+') && id[1] !== '*') {
        await K(id => { KINGSROAD.tapCell(id.slice(0, 2)); KINGSROAD.tapCell(id.slice(2, 4)); }, id);
        await wait(0.3);
        if (await K(() => !!KINGSROAD.S.promo)) await K(() => KINGSROAD.button('promo_yes'));
      } else await K(id => KINGSROAD.move(id), id);
      await wait(2.2);
    }
    const g = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, kind: l.run.kind, stars: l.done && l.done.stars }; });
    if (li === 16 || li === 19) {
      check(g.kind === 'game' && await K(() => KINGSROAD.S.session.meta.level === 2 && KINGSROAD.S.session.meta.human === 0), `shogi lesson ${li + 1} reaches a game against Knight`);
      await wait(0.6); await shot(li === 16 ? 'sl74_s17_game' : 'sl77_s20_game');
      await K(() => { KINGSROAD.S.ai = null; KINGSROAD.S.session.result = { winner: 0, reason: 'checkmate' }; KINGSROAD.beginOver(false); });
      await wait(3);
      check(await K(() => KINGSROAD.button('l_collect')), `lesson ${li + 1}: FINISH after the win`);
      await wait(1.5);
    } else check(g.phase === 'done' && g.stars === 3, `shogi lesson ${li + 1} complete (${JSON.stringify(g)})`);
  }
  await wait(3); await shot('sl78_s20_complete');
  check(await K(() => ['s16', 's17', 's18', 's19', 's20'].every(id => { const l = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons; return l[id] && l[id].stars > 0; })), 'Tier 3 lessons 16-20 saved');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'TIER 3 COMPLETE: the final ceremony');
  await wait(2.8); await shot('sl79_tier3_reward');
  check(await K(() => KINGSROAD.button('reward_use') && SAVE.shogiBoard === 'lacquer'), 'USE IT NOW puts on the Gold Leaf board');
  await wait(1); await shot('sl80_map_done');

  // losing the boss game offers TRY AGAIN with the handicap board back
  await K(() => KINGSROAD.startLesson(5, 'shogi')); await wait(0.5);
  for (let i = 0; i < 4 && await K(() => KINGSROAD.S.lesson.run.kind !== 'game'); i++) { await wait(0.5); await K(() => KINGSROAD.button('l_continue')); }
  await K(() => { for (const id of ['7g7f', '3c3d']) KINGSROAD.S.session.play(id); KINGSROAD.S.ai = null; KINGSROAD.S.session.result = { winner: 1, reason: 'checkmate' }; KINGSROAD.beginOver(false); });
  await wait(3); await shot('sl36_s06_lost');
  check(await K(() => KINGSROAD.button('l_retry')), 'TRY AGAIN after a loss');
  check(await K(() => KINGSROAD.S.session.moves.length === 0 && !KINGSROAD.S.over && KINGSROAD.S.session.mode === 'ai' && KINGSROAD.S.session.variant === 'shogi'), 'shogi board reset for another go');
  // the chess campaign is untouched
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.carSwitch(-1); KINGSROAD.step(1 / 60, 60); KINGSROAD.button('camp'); });
  check(await K(() => KINGSROAD.S.map.vid === 'chess' && !KINGSROAD.S.map.reward), 'chess map still opens, no ceremony');
  await K(() => KINGSROAD.startLesson(0, 'chess'));
  check(await K(() => KINGSROAD.L.grid.files === 8 && KINGSROAD.S.lesson.run.variant === 'chess'), 'chess lesson 1 is still on 8 x 8');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
