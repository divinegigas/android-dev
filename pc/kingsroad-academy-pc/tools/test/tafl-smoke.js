// Hnefatafl in headless Chromium: the HNEFATAFL menu, an 11 x 11 pass & play game (moving, a capture, a double
// capture, the king surrounded and falling over), a 7 x 7 Brandubh game won by the king escaping, saving and
// continuing, and chess still working afterwards.
// Run from the game folder: node tools/test/tafl-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => { if (location.hash !== '#keep') localStorage.clear(); });
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  await pg.goto(url);
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);
  const cell = n => K(n => KINGSROAD.L.grid.cellOf(n), n);

  // the carousel: Hnefatafl is the third game
  await K(() => KINGSROAD.carSwitch(1)); await wait(1);
  await K(() => KINGSROAD.carSwitch(1)); await wait(1.2);
  await pg.waitForTimeout(200); await shot('t01_title');
  check(await K(() => ['camp', 'ai', 'pass'].every(id => KINGSROAD.S.buttons.some(b => b.id === id))), 'Hnefatafl menu: CAMPAIGN, VS COMPUTER, PASS & PLAY');
  check(await K(() => KINGSROAD.button('pass') && !!KINGSROAD.S.pick), 'PASS & PLAY opens the board picker');
  await wait(0.8); await shot('t01b_pick');
  check(await K(() => KINGSROAD.button('pick_tafl') && KINGSROAD.S.session.variant === 'tafl' && !KINGSROAD.S.pick), 'picking 11 x 11 starts Hnefatafl');
  const st = await K(() => ({ files: KINGSROAD.L.grid.files, n: KINGSROAD.S.session.legal().length, turn: KINGSROAD.S.session.turn }));
  check(st.files === 11 && st.n === 116 && st.turn === 0, 'an 11 x 11 board, attackers to move, 116 moves ' + JSON.stringify(st));
  await wait(0.5); await shot('t02_start');
  // select an attacker: its moves show
  await K(async () => KINGSROAD.tapCell('d1'));
  check(await K(() => KINGSROAD.S.targets.length === 6), 'the d1 attacker can go to 6 squares');
  await wait(0.2); await shot('t03_selected');
  await K(() => KINGSROAD.tapCell('d3')); await wait(0.6);
  await K(() => KINGSROAD.move('f4c4')); await wait(0.6);
  await K(() => KINGSROAD.move('a4a3')); await wait(0.6);
  check(await K(() => KINGSROAD.S.session.moves.join(' ') === 'd1d3 f4c4 a4a3'), 'three moves played');
  await shot('t04_moves');
  // a double capture
  await K(() => KINGSROAD.startGame(new Session('tafl', '11/1A9/3A7/6d4/6kd3/5d4A/1Ad1dA5/11/9A1/11/11 a', 'pass')));
  await wait(0.4);
  await K(() => KINGSROAD.move('d9d5')); await wait(0.25); await shot('t05_double_capture');
  await wait(0.8);
  const dc = await K(() => [KINGSROAD.S.session.pos.counts(), KINGSROAD.S.session.sans]);
  check(dc[0][1] === 4 && dc[1][0] === 'd9-d5xe5xc5', 'one move took two defenders ' + JSON.stringify(dc));
  await shot('t06_after_capture');
  // the king surrounded
  await K(() => KINGSROAD.startGame(new Session('tafl', '11/11/2d6A1/7d3/11/11/A10/3AkA5/4A5A/11/11 a', 'pass')));
  await wait(0.4); await shot('t07_king_trap');
  await K(() => KINGSROAD.move('a5e5')); await wait(1.3); await shot('t08_king_falls');
  const r = await K(() => KINGSROAD.S.session.result);
  check(r && r.winner === 0 && r.reason === 'kingCaptured', 'four attackers capture the king ' + JSON.stringify(r));
  await wait(2.5); await shot('t09_attackers_win');
  // Brandubh, the quick game: menu, then the king escapes
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 60); });
  check(await K(() => KINGSROAD.button('pass') && KINGSROAD.button('pick_brandubh') && KINGSROAD.S.session.variant === 'brandubh' && KINGSROAD.L.grid.files === 7 && KINGSROAD.S.session.legal().length === 40), 'the picker 7 x 7: Brandubh');
  await wait(0.5); await shot('t10_brandubh');
  await K(() => { KINGSROAD.move('d6b6'); });
  await wait(0.6); await shot('t11_brandubh_move');
  await K(() => KINGSROAD.startGame(new Session('brandubh', '3A3/7/4d2/k5A/7/5A1/7 d', 'pass')));
  await wait(0.4);
  await K(() => KINGSROAD.move('a4a1')); await wait(0.8); await shot('t12_escape');
  const r2 = await K(() => KINGSROAD.S.session.result);
  check(r2 && r2.winner === 1 && r2.reason === 'escape', 'the king reaches a corner: defenders win ' + JSON.stringify(r2));
  await wait(2.5); await shot('t13_defenders_win');
  // save and continue
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 30); KINGSROAD.button('pass'); KINGSROAD.button('pick_tafl'); KINGSROAD.move('d1d3'); KINGSROAD.step(1 / 60, 30); KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 60); });
  await pg.waitForTimeout(100); await shot('t14_continue');
  check(await K(() => KINGSROAD.button('continue') && KINGSROAD.S.session.variant === 'tafl' && KINGSROAD.S.session.moves.length === 1), 'CONTINUE brings the saved game back');
  // VS COMPUTER: side, board and level, then the computer moves
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 60); });
  check(await K(() => KINGSROAD.button('ai') && KINGSROAD.S.setup && KINGSROAD.S.setup.vid === 'tafl'), 'VS COMPUTER opens the setup');
  await wait(1); await shot('t16_vs_setup');
  check(await K(() => ['side0', 'side1', 'side2', 'board_tafl', 'board_brandubh', 'level0', 'level3', 'start_ai'].every(id => KINGSROAD.S.buttons.some(b => b.id === id))), 'setup: sides, boards, levels, PLAY');
  await K(() => { KINGSROAD.button('board_tafl'); KINGSROAD.button('side1'); KINGSROAD.button('level2'); });
  await wait(0.3); await shot('t17_vs_setup_picked');
  check(await K(() => KINGSROAD.button('start_ai') && KINGSROAD.S.session.mode === 'ai' && KINGSROAD.S.session.variant === 'tafl' && KINGSROAD.S.session.meta.human === 1 && KINGSROAD.S.orient === 0), 'PLAY: 11 x 11, you defend (the board stays the right way up)');
  await wait(0.3); await shot('t18_vs_thinking');
  await wait(3);
  check(await K(() => KINGSROAD.S.session.moves.length === 1 && KINGSROAD.S.session.turn === 1), 'the computer (attackers) opens');
  await shot('t19_vs_opened');
  // Brandubh against Pupil, you attack; play the computer to the end with Knight's moves for you
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 60); KINGSROAD.button('ai'); KINGSROAD.button('board_brandubh'); KINGSROAD.button('side0'); KINGSROAD.button('level0'); KINGSROAD.button('start_ai'); });
  check(await K(() => KINGSROAD.S.session.variant === 'brandubh' && KINGSROAD.S.session.meta.human === 0 && JSON.parse(localStorage.getItem('kingsroad-pc.v1')).taflAiBoard === 'brandubh'), 'Brandubh vs Pupil, and the choice is remembered');
  for (let n = 0; n < 120; n++) {
    const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length }; });
    if (st.over) break;
    if (!st.mine) { await wait(0.3); continue; }
    await K(() => { const s = KINGSROAD.S.session, b = aiThinkNow(new VARIANTS[s.variant](s.pos.toString()), CFG.aiLevels[2], s.pos.historyHashes()).best; KINGSROAD.commitMove(s.legal().find(x => s.pos.sameMove(x, b))); });
    if (n === 4) { await wait(0.5); await shot('t20_brandubh_vs'); }
    await wait(0.4);
  }
  const r3 = await K(() => KINGSROAD.S.session.result);
  check(r3 && r3.winner === 0, 'you (with Knight\'s moves) beat Pupil at Brandubh ' + JSON.stringify(r3));
  await wait(2.5); await shot('t21_vs_win');
  // the full Copenhagen rules, and every ending that isn't an escape or a capture says why
  const ending = async (fen, moves, reason, name) => {
    await K(f => { KINGSROAD.startGame(new Session('tafl', f, 'pass')); }, fen); await wait(0.3);
    for (const id of moves) { await K(id => KINGSROAD.move(id), id); await wait(0.5); }
    const r = await K(() => KINGSROAD.S.session.result);
    check(r && r.reason === reason, `${reason}: ${JSON.stringify(r)}`);
    await wait(0.2); await shot(name + '_toast');
    await wait(2.6); await shot(name);
    check(await K(() => KINGSROAD.S.buttons.some(b => b.id === 'rematch')), `${reason}: the end screen and its buttons`);
  };
  await K(() => KINGSROAD.startGame(new Session('tafl', '11/11/11/11/7d3/5k5/1A9/11/11/2AAA6/2dddA5 a', 'pass'))); await wait(0.3);
  await K(() => KINGSROAD.move('b5b1')); await wait(0.15); await shot('t22_shieldwall');
  check(await K(() => { const m = KINGSROAD.S.session.pos.stack[0].m; return m.shield && m.caps.length === 3; }), 'SHIELDWALL: three defenders on the edge taken at once');
  await wait(1);
  await ending('11/11/5A5/11/11/A9A/2A4A3/5d5/3dd6/3d1d5/3dkd5 d', ['f4f3'], 'fort', 't23_fort');
  await ending('11/9A1/11/5A5/4AdA4/4AkA4/11/11/5A5/1A9/11 a', ['f3f5'], 'encircled', 't24_encircled');
  await ending('11/11/11/7d3/11/5k5/11/11/11/1d9/1Ad8 a', [], 'nomoves', 't25_nomoves');
  await ending('11/9A1/11/7d3/11/5k5/11/11/11/1A9/11 a', ['b2b3', 'h8h9', 'b3b2', 'h9h8', 'b2b3', 'h8h9', 'b3b2', 'h9h8'], 'taflRepeat', 't26_repeat');
  // chess is still chess
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.carSwitch(-1); KINGSROAD.step(1 / 60, 60); KINGSROAD.carSwitch(-1); KINGSROAD.step(1 / 60, 60); });
  await pg.waitForTimeout(200); await shot('t15_chess_title');
  check(await K(() => KINGSROAD.button('pass') && KINGSROAD.S.session.variant === 'chess' && KINGSROAD.L.grid.files === 8), 'chess still opens on 8 x 8');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
