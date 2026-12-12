// Hex chess (Gliński) in headless Chromium (or the nodom stand-in): the HEX CHESS menu, a pass & play game played
// by tapping hexagons, a pawn's double step and en passant, a promotion through the promotion panel, a checkmate,
// a stalemate (a win in hex chess, with its explanation), saving and continuing, VS COMPUTER (the setup, the
// computer moving first when you take Black), STYLE (hex boards, locked until their tier), and chess still on
// squares afterwards.
// Run from the game folder: node tools/test/hex-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => { if (location.hash !== '#keep') localStorage.clear(); });
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  await pg.goto(url);
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  // the carousel: hex chess is the fourth game
  for (let i = 0; i < 3; i++) { await K(() => KINGSROAD.carSwitch(1)); await wait(1); }
  await wait(0.5); await shot('h01_title');
  check(await K(() => ['camp', 'ai', 'pass', 'style'].every(id => KINGSROAD.S.buttons.some(b => b.id === id))), 'HEX CHESS menu: CAMPAIGN, VS COMPUTER, PASS & PLAY, STYLE');
  check(await K(() => KINGSROAD.button('pass') && KINGSROAD.S.session && KINGSROAD.S.session.variant === 'glinski'), 'PASS & PLAY starts hex chess');
  const st = await K(() => ({ kind: KINGSROAD.L.grid.kind, n: KINGSROAD.S.session.legal().length, turn: KINGSROAD.S.session.turn }));
  check(st.kind === 'hex' && st.n === 51 && st.turn === 0, 'a hex board, White to move, 51 moves ' + JSON.stringify(st));
  await wait(0.5); await shot('h02_start');
  // every hexagon's centre taps back to that hexagon, on both sides of the board
  check(await K(() => { const G = KINGSROAD.L.grid; for (let c = 0; c < G.size; c++) { const [x, y] = KINGSROAD.cellCenter(G.name(c)); if (KINGSROAD.cellAt(x, y) !== c) return false; } return true; }), 'every hexagon taps back to itself');
  check(await K(() => { const [x, y] = KINGSROAD.cellCenter('a1'); return KINGSROAD.cellAt(x - KINGSROAD.L.sq, y) === -1; }), 'a tap off the board hits nothing');
  // tap a pawn: its moves show; tap a target to move
  await K(() => KINGSROAD.tapCell('e4'));
  check(await K(() => KINGSROAD.S.targets.map(m => KINGSROAD.S.session.pos.moveId(m)).sort().join() === 'e4e5,e4e6'), 'the e4 pawn can go one or two cells');
  await wait(0.2); await shot('h03_selected');
  await K(() => KINGSROAD.tapCell('e6')); await wait(0.6);
  await K(() => KINGSROAD.tapCell('d7')); await K(() => KINGSROAD.tapCell('d5')); await wait(0.6);
  check(await K(() => KINGSROAD.S.session.moves.join(' ') === 'e4e6 d7d5'), 'two moves played by tapping');
  await K(() => KINGSROAD.tapCell('e6'));
  check(await K(() => KINGSROAD.S.targets.some(m => KINGSROAD.S.session.pos.moveId(m) === 'e6d6')), 'en passant is offered');
  await K(() => KINGSROAD.tapCell('d6')); await wait(0.8); await shot('h04_en_passant');
  check(await K(() => { const s = KINGSROAD.S.session; return s.sans[2] === 'exd6' && !s.pos.pieceAt(s.pos.constructor.grid.cellOf('d5')); }), 'exd6 takes the pawn on d5');
  // a knight jumps to twelve cells from the middle
  await K(() => KINGSROAD.startGame(new Session('glinski', 'KP4/7/8/9/10/5N5/10/9/8/7/5k w - 0 1', 'pass'))); await wait(0.4);
  await K(() => KINGSROAD.tapCell('f6'));
  check(await K(() => KINGSROAD.S.targets.length === 12), 'a knight in the middle has twelve jumps ' + await K(() => KINGSROAD.S.sel + ':' + KINGSROAD.S.targets.length + ':' + KINGSROAD.S.session.pos.toString()));
  await wait(0.2); await shot('h05_knight');
  // promotion: the panel, then a queen
  await K(() => KINGSROAD.startGame(new Session('glinski', '6/7/8/9/10/9P1/K9/9/8/k6/6 w - 0 1', 'pass'))); await wait(0.4);
  await K(() => { KINGSROAD.tapCell('f10'); KINGSROAD.tapCell('f11'); }); await wait(0.3); await shot('h06_promo_panel');
  check(await K(() => !!KINGSROAD.S.promo), 'the promotion panel opens');
  await K(() => KINGSROAD.button('promo_q')); await wait(0.8);
  check(await K(() => KINGSROAD.S.session.sans[0].startsWith('f11=Q')), 'promoted to a queen: ' + await K(() => KINGSROAD.S.session.sans[0]));
  await shot('h07_promoted');
  // checkmate
  await K(() => KINGSROAD.startGame(new Session('glinski', '6/7/5Q2/9/10/10k/10/9/8/7/2K3 w - 0 1', 'pass'))); await wait(0.4);
  await K(() => KINGSROAD.move('c6f9')); await wait(3);
  const mate = await K(() => KINGSROAD.S.session.result);
  check(mate && mate.reason === 'checkmate' && mate.winner === 0, 'Qf9 is checkmate ' + JSON.stringify(mate));
  await shot('h08_checkmate');
  // stalemate: a win for the side that gave it, with a line saying why
  await K(() => KINGSROAD.startGame(new Session('glinski', '6/7/1Q1R4/8k/10/11/10/7K1/8/7/6 w - 0 1', 'pass'))); await wait(0.4);
  await K(() => KINGSROAD.move('h8f9')); await wait(3);
  const sm = await K(() => KINGSROAD.S.session.result);
  check(sm && sm.reason === 'stalemate' && sm.winner === 0, 'stalemate wins for White ' + JSON.stringify(sm));
  await shot('h09_stalemate');
  // a saved game comes back from the menu
  await K(() => KINGSROAD.startPass('glinski')); await wait(0.3);
  await K(() => KINGSROAD.move('f5f6')); await wait(0.5); await K(() => KINGSROAD.move('e7e5')); await wait(0.5);
  const before = await K(() => KINGSROAD.S.session.moves.join(' '));
  await K(() => KINGSROAD.toTitle()); await wait(0.6);
  check(await K(() => KINGSROAD.S.buttons.some(b => b.id === 'continue')), 'CONTINUE shows on the hex chess menu');
  await K(() => KINGSROAD.button('continue')); await wait(0.4);
  check(await K(b => KINGSROAD.S.session.variant === 'glinski' && KINGSROAD.S.session.moves.join(' ') === b, before), 'the saved hex game comes back');
  // VS COMPUTER: take Black, the computer opens
  await K(() => KINGSROAD.toTitle()); await wait(0.6);
  check(await K(() => KINGSROAD.button('ai') && KINGSROAD.S.setup && KINGSROAD.S.setup.vid === 'glinski'), 'VS COMPUTER opens the setup');
  await wait(0.5); await shot('h10_setup');
  await K(() => { KINGSROAD.button('side1'); KINGSROAD.button('level0'); KINGSROAD.button('start_ai'); });
  await wait(2.5);
  const ai = await K(() => { const s = KINGSROAD.S.session; return { v: s.variant, human: s.meta.human, n: s.moves.length, saved: JSON.parse(localStorage.getItem('kingsroad-pc.v1')).glinskiAiSide }; });
  check(ai.v === 'glinski' && ai.human === 1 && ai.n === 1 && ai.saved === 1, 'the computer plays White and opens ' + JSON.stringify(ai));
  await shot('h11_vs_computer');
  for (let i = 0; i < 4; i++) {
    await K(() => { const s = KINGSROAD.S.session; if (s.turn === s.meta.human && !s.result) KINGSROAD.commitMove(s.legal()[0]); }); await wait(2.5);
  }
  check(await K(() => KINGSROAD.S.session.moves.length >= 8), 'the computer keeps answering');
  // STYLE: hex boards, only the first open
  await K(() => KINGSROAD.toTitle()); await wait(0.5);
  check(await K(() => KINGSROAD.button('style') && KINGSROAD.S.screen === 'style' && KINGSROAD.S.style.vid === 'glinski'), 'STYLE opens for hex chess');
  await wait(1); await shot('h12_style_boards');
  check(await K(() => { KINGSROAD.button('board_marble'); return JSON.parse(localStorage.getItem('kingsroad-pc.v1')).glinskiBoard !== 'marble'; }), 'Grey Marble is locked until Tier 1');
  await K(() => KINGSROAD.button('tab_pieces')); await wait(1); await shot('h13_style_pieces');
  // chess still plays on squares
  await K(() => KINGSROAD.startPass('chess')); await wait(0.4);
  await K(() => { KINGSROAD.tapCell('e2'); KINGSROAD.tapCell('e4'); }); await wait(0.5);
  check(await K(() => KINGSROAD.L.grid.kind === 'square' && KINGSROAD.S.session.moves[0] === 'e2e4'), 'chess after hex chess: e4 by tapping');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
