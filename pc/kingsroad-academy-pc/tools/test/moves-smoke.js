// The move list and looking back through a game, in headless Chromium, with screenshots.
// Run from the game folder: node tools/test/moves-smoke.js <folder for screenshots>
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

  // a real 40-move game (a well-known 1990s grandmaster game opening, played through the board)
  const GAME = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6b8 d2d4 b8d7 ' +
    'b1d2 c8b7 b3c2 f8e8 d2f1 e7f8 f1g3 g7g6 c1g5 h7h6 g5d2 f8g7 a2a4 c7c5 d4d5 c5c4 b2b4 d7b6 a4a5 b6d7';
  await K(() => KINGSROAD.button('pass'));
  await K(g => { for (const id of g.split(' ')) { KINGSROAD.move(id); KINGSROAD.step(1 / 60, 20); } }, GAME);
  const n = await K(() => KINGSROAD.S.session.moves.length);
  check(n === 40, `40 moves played through the board (${n})`);
  await pg.waitForTimeout(300); await shot('m01_game');

  // open the list: it starts scrolled to the latest move
  check(await K(() => KINGSROAD.button('moves')), 'MOVES button');
  await pg.waitForTimeout(350); await shot('m02_list');
  const sc = await K(() => KINGSROAD.S.list.scroll);
  check(sc > 0, `list opens scrolled to the end (${Math.round(sc)})`);
  // drag to scroll to the top: the drag must not count as a tap on a row
  await K(() => { KINGSROAD.step(1 / 60, 1); const R = KINGSROAD.listRect(); const x = R.x + R.w * 0.7, y = R.y + R.head + 40; KINGSROAD.drag(x, y, x, y + 3000); });
  const dr = await K(() => ({ list: !!KINGSROAD.S.list, sc: KINGSROAD.S.list && KINGSROAD.S.list.scroll, rev: !!KINGSROAD.S.review }));
  check(dr.list && dr.sc === 0 && !dr.rev, 'dragged to the top, no row tapped ' + JSON.stringify(dr));
  await pg.waitForTimeout(100); await shot('m03_list_top');
  // tap Black's 4th move (a7a6 is ply 6 -> 'mv5')
  check(await K(() => KINGSROAD.button('mv5')), 'tap a move in the list');
  const r1 = await K(() => ({ ply: KINGSROAD.S.review && KINGSROAD.S.review.ply, list: !!KINGSROAD.S.list, fen: KINGSROAD.S.review.pos.toString() }));
  check(r1.ply === 6 && !r1.list, 'board shows the game after move 6, list closed');
  check(r1.fen.startsWith('r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R'), 'the reviewed position is right');
  await pg.waitForTimeout(150); await shot('m04_review');
  // step forward: the move slides in
  check(await K(() => { KINGSROAD.button('rev_next'); return KINGSROAD.S.review.ply === 7 && KINGSROAD.S.anims.length > 0; }), 'step forward plays the move out');
  await pg.waitForTimeout(90); await shot('m05_review_step');
  // the board can't be moved on while looking back
  await K(() => { KINGSROAD.tapCell('d2'); KINGSROAD.tapCell('d4'); });
  check(await K(() => KINGSROAD.S.session.moves.length === 40), 'no moves while looking back');
  await K(() => { KINGSROAD.button('rev_prev'); KINGSROAD.button('rev_prev'); });
  check(await K(() => KINGSROAD.S.review.ply === 5), 'step back twice');
  await K(() => KINGSROAD.button('rev_back'));
  check(await K(() => !KINGSROAD.S.review), 'BACK TO GAME');
  // the ticker opens the list too, and START goes to the beginning
  await K(() => KINGSROAD.button('ticker'));
  await K(() => KINGSROAD.button('list_start'));
  check(await K(() => KINGSROAD.S.review.ply === 0), 'START shows the opening position');
  await pg.waitForTimeout(150); await shot('m06_start');
  await K(() => KINGSROAD.button('rev_back'));

  // against the computer: it keeps thinking but waits to move while you look back
  await K(() => KINGSROAD.startAIGame(0, 0));
  await K(() => { KINGSROAD.move('e2e4'); });
  await K(() => KINGSROAD.openReview(0));
  await pg.waitForTimeout(1500);
  check(await K(() => KINGSROAD.S.session.moves.length === 1), 'computer waits while you look back');
  await K(() => KINGSROAD.closeReview());
  await pg.waitForFunction(() => KINGSROAD.S.session.moves.length === 2, null, { timeout: 5000 }).catch(() => {});
  check(await K(() => KINGSROAD.S.session.moves.length === 2), 'computer moves once you are back');
  await pg.waitForTimeout(400); await shot('m07_ai_buttons');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
