// Shogi pass & play in headless Chromium, with screenshots: the menu, a game with a promotion, captures going into
// the hand, drops, the kanji faces, a drop checkmate, saving and continuing.
// Run from the game folder: node tools/test/shogi-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const settle = () => K(() => KINGSROAD.step(1 / 60, 40));

  // the carousel: shogi is open now
  await K(() => KINGSROAD.carSwitch(1));
  await K(() => KINGSROAD.step(1 / 60, 60));
  await pg.waitForTimeout(400); await shot('s01_title');
  check(await K(() => { KINGSROAD.step(1 / 60, 1); return ['pass', 'ai', 'camp', 'style'].every(id => KINGSROAD.S.buttons.some(b => b.id === id)); }), 'shogi menu: CAMPAIGN, VS COMPUTER, PASS & PLAY, STYLE');
  // the shogi STYLE screen: its own boards and piece styles
  check(await K(() => KINGSROAD.button('style') && KINGSROAD.S.screen === 'style' && KINGSROAD.S.style.vid === 'shogi'), 'shogi STYLE opens');
  await settle(); await shot('s01a_style_boards');
  check(await K(() => KINGSROAD.button('board_sakura') && SAVE.shogiBoard === 'kaya'), 'a locked shogi board cannot be equipped');
  await K(() => { SAVE.lessons.s06 = { stars: 1 }; SAVE.rewards['shogi.tier1'] = true; saveNow(); }); await settle();
  check(await K(() => KINGSROAD.button('board_sakura') && SAVE.shogiBoard === 'sakura'), 'Sakura equipped after the shogi Basics');
  await settle(); await shot('s01b_style_sakura');
  await K(() => KINGSROAD.button('tab_pieces')); await settle(); await shot('s01c_style_pieces');
  check(await K(() => KINGSROAD.button('pieces_cherry') && SAVE.shogiPieces === 'boxwood'), 'a locked piece style cannot be equipped');
  await K(() => { SAVE.beaten['shogi.casual'] = true; saveNow(); }); await settle();
  check(await K(() => KINGSROAD.button('pieces_cherry') && SAVE.shogiPieces === 'cherry'), 'Cherry pieces equipped after beating Squire');
  check(await K(() => KINGSROAD.button('kanji') && SAVE.shogiKanji === true), 'the kanji switch lives in STYLE');
  await settle(); await shot('s01d_style_kanji');
  await K(() => { KINGSROAD.button('kanji'); KINGSROAD.startGame(new Session('shogi', null, 'pass')); KINGSROAD.step(1 / 60, 60); });
  await pg.waitForTimeout(200); await shot('s01e_sakura_cherry_game');
  for (const id of ['ink', 'lacquer']) {
    await K(id => { SAVE.lessons.s15 = { stars: 1 }; SAVE.lessons.s20 = { stars: 1 }; KINGSROAD.setShogiBoard(id); KINGSROAD.setShogiPieces(id === 'ink' ? 'ebony' : 'gilded'); KINGSROAD.step(1 / 60, 30); }, id);
    await pg.waitForTimeout(100); await shot('s01f_board_' + id);
  }
  await K(() => { KINGSROAD.setShogiBoard('kaya'); KINGSROAD.setShogiPieces('boxwood'); KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 60); });
  check(await K(() => KINGSROAD.button('pass')), 'PASS & PLAY');
  const st = await K(() => ({ v: KINGSROAD.S.session.variant, files: KINGSROAD.L.grid.files, n: KINGSROAD.S.session.legal().length }));
  check(st.v === 'shogi' && st.files === 9 && st.n === 30, 'a 9 x 9 shogi game with 30 opening moves ' + JSON.stringify(st));
  await settle(); await pg.waitForTimeout(200); await shot('s02_start');

  // select a piece: its moves show
  await K(() => KINGSROAD.tapCell('7g'));
  check(await K(() => KINGSROAD.S.targets.length === 1), 'the 7g pawn has one move');
  await K(() => KINGSROAD.tapCell('7f')); await settle();
  await K(() => KINGSROAD.move('3c3d')); await settle();
  // bishop takes bishop in the promotion zone: the promote / keep picker
  await K(() => { KINGSROAD.tapCell('8h'); KINGSROAD.tapCell('2b'); });
  check(await K(() => !!KINGSROAD.S.promo), 'promotion picker opens');
  await K(() => KINGSROAD.step(1 / 60, 20)); await pg.waitForTimeout(100); await shot('s03_promote');
  await K(() => KINGSROAD.button('promo_yes')); await K(() => KINGSROAD.step(1 / 60, 8));
  await pg.waitForTimeout(50); await shot('s04_to_hand'); // the captured bishop flying to the hand
  await settle();
  check(await K(() => KINGSROAD.S.session.pos.pieceAt(KINGSROAD.L.grid.cellOf('2b')) === '+B' && KINGSROAD.S.session.pos.hand[0][6] === 1), 'promoted to a horse, bishop in Sente\'s hand');
  await K(() => KINGSROAD.move('3a2b')); await settle();
  // drop the bishop from the hand
  await K(() => KINGSROAD.button('hand06'));
  const dropT = await K(() => KINGSROAD.S.targets.length);
  check(dropT > 30, `bishop picked up from the hand: ${dropT} squares to drop on`);
  await K(() => KINGSROAD.step(1 / 60, 2)); await pg.waitForTimeout(100); await shot('s05_drop_targets');
  await K(() => KINGSROAD.tapCell('4e')); await settle();
  check(await K(() => KINGSROAD.S.session.sans.slice(-1)[0] === 'B*4e'), 'dropped: B*4e');
  for (const id of ['8b3b', '4e3d', '3b3d', '2g2f']) { await K(i => KINGSROAD.move(i), id); await settle(); }
  check(await K(() => KINGSROAD.S.session.pos.hand[1][6] === 2), 'Gote holds two bishops');
  await pg.waitForTimeout(100); await shot('s06_hands');
  for (const id of ['B*5e', '2f2e', '5e9i+']) { await K(i => KINGSROAD.move(i), id); await settle(); }
  check(await K(() => KINGSROAD.S.session.sans.join(' ') === 'P-7f P-3d Bx2b+ Sx2b B*4e R-3b Bx3d Rx3d P-2f B*5e P-2e Bx9i+'), 'the whole game is in the move list');
  await pg.waitForTimeout(100); await shot('s07_midgame');

  // kanji faces, and the board turned around
  await K(() => KINGSROAD.button('kanji')); await settle();
  check(await K(() => KINGSROAD.S.session && JSON.parse(localStorage.getItem('kingsroad-pc.v1')).shogiKanji === true), 'kanji faces saved');
  await pg.waitForTimeout(100); await shot('s08_kanji');
  await K(() => KINGSROAD.flipBoard()); await K(() => KINGSROAD.step(1 / 60, 60));
  await pg.waitForTimeout(100); await shot('s09_kanji_flipped');
  await K(() => { KINGSROAD.flipBoard(); KINGSROAD.step(1 / 60, 60); KINGSROAD.button('kanji'); });
  await K(() => KINGSROAD.button('moves')); await K(() => KINGSROAD.step(1 / 60, 20));
  await pg.waitForTimeout(100); await shot('s10_movelist');
  await K(() => KINGSROAD.button('list_x'));

  // back to the menu: the game is saved and CONTINUE brings it back
  await K(() => KINGSROAD.button('menu')); await K(() => KINGSROAD.step(1 / 60, 30));
  check(await K(() => KINGSROAD.S.buttons.some(b => b.id === 'continue')), 'CONTINUE offered for the shogi game');
  await pg.waitForTimeout(100); await shot('s11_title_continue');
  await K(() => KINGSROAD.button('continue'));
  check(await K(() => KINGSROAD.S.session.variant === 'shogi' && KINGSROAD.S.session.moves.length === 12), 'continued the saved game');
  // the chess menu still has its own (no shogi game under CONTINUE there)
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.carSwitch(-1); KINGSROAD.step(1 / 60, 60); });
  check(await K(() => !KINGSROAD.S.buttons.some(b => b.id === 'continue')), 'chess menu does not offer the shogi game');
  // a chess game still lays out 8 x 8
  await K(() => KINGSROAD.button('pass'));
  check(await K(() => KINGSROAD.L.grid.files === 8 && KINGSROAD.S.session.legal().length === 20), 'chess is still 8 x 8');
  await K(() => KINGSROAD.toTitle());

  // a drop checkmate: gold onto 5b, backed by the pawn
  await K(() => { KINGSROAD.startGame(new Session('shogi', '4k4/9/4P4/9/9/9/9/9/4K4 b G 1', 'pass')); KINGSROAD.step(1 / 60, 10); });
  await K(() => KINGSROAD.move('G*5b'));
  check(await K(() => { const r = KINGSROAD.S.session.result; return r && r.winner === 0 && r.reason === 'checkmate'; }), 'G*5b is checkmate, Sente wins');
  await K(() => KINGSROAD.step(1 / 60, 200)); await pg.waitForTimeout(300); await shot('s12_mate');
  // a pawn drop that would mate is not allowed
  await K(() => { KINGSROAD.startGame(new Session('shogi', '3lkl3/9/4G4/9/9/9/9/9/4K4 b P 1', 'pass')); KINGSROAD.step(1 / 60, 10); });
  check(await K(() => !KINGSROAD.S.session.legal().some(m => KINGSROAD.S.session.pos.moveId(m) === 'P*5b')), 'no checkmate by dropping a pawn');

  // vs computer: the shogi menu opens the setup with Sente / Gote, the computer answers your move
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.carSwitch(1); KINGSROAD.step(1 / 60, 60); });
  check(await K(() => KINGSROAD.button('ai') && KINGSROAD.S.setup && KINGSROAD.S.setup.vid === 'shogi'), 'shogi VS COMPUTER opens the setup');
  await K(() => KINGSROAD.step(1 / 60, 50)); await pg.waitForTimeout(200); await shot('s13_setup');
  await K(() => { KINGSROAD.button('side1'); KINGSROAD.button('level1'); KINGSROAD.step(1 / 60, 2); KINGSROAD.button('start_ai'); });
  check(await K(() => { const s = KINGSROAD.S.session; return s.variant === 'shogi' && s.mode === 'ai' && s.meta.human === 1 && s.meta.level === 1 && KINGSROAD.S.orient === 1; }), 'playing Gote against Squire, board turned round');
  // the computer (Sente) moves first
  for (let i = 0; i < 40 && await K(() => KINGSROAD.S.session.moves.length < 1); i++) await K(() => KINGSROAD.step(1 / 60, 15));
  check(await K(() => KINGSROAD.S.session.moves.length === 1 && KINGSROAD.S.session.turn === 1), 'the computer opened the game');
  await K(() => KINGSROAD.move('3c3d'));
  for (let i = 0; i < 40 && await K(() => KINGSROAD.S.session.moves.length < 3); i++) await K(() => KINGSROAD.step(1 / 60, 15));
  check(await K(() => KINGSROAD.S.session.moves.length === 3), 'the computer answered');
  await K(() => KINGSROAD.step(1 / 60, 40)); await pg.waitForTimeout(200); await shot('s14_vs_computer');
  check(await K(() => { KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 30); return JSON.parse(localStorage.getItem('kingsroad-pc.v1')).games['shogi.ai'].moves.length === 3; }), 'the game is saved as shogi.ai');
  await pg.waitForTimeout(100); await shot('s15_title_continue_ai');
  // winning: remembered as shogi.<level>, no chess piece set
  await K(() => { KINGSROAD.startGame(new Session('shogi', '4k4/9/4P4/9/9/9/9/9/4K4 b G 1', 'ai', { level: 0, human: 0 })); KINGSROAD.step(1 / 60, 10); KINGSROAD.move('G*5b'); KINGSROAD.step(1 / 60, 120); });
  check(await K(() => { const b2 = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).beaten || {}; return !b2.beginner && !KINGSROAD.S.over.unlock; }), 'a made-up position win counts for nothing');
  await K(() => { KINGSROAD.S.over = null; const s = new Session('shogi', null, 'ai', { level: 0, human: 0 }); s.result = { winner: 0, reason: 'checkmate' }; KINGSROAD.startGame(s); });
  check(await K(() => { const b2 = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).beaten || {}; return b2['shogi.beginner'] && !b2.beginner && !KINGSROAD.S.over.unlock; }), 'beating Pupil at shogi is remembered apart from chess');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
