// Plays through the game in headless Chromium like a player and saves screenshots.
// Run from the game folder: node tools/test/flow-smoke.js <folder for screenshots>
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
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(700);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  await shot('01_title');

  // a locked variant shakes and explains
  await K(() => KINGSROAD.button('v_shogi'));
  await pg.waitForTimeout(150); await shot('02_title_locked');

  // start pass & play
  check(await K(() => KINGSROAD.button('pass')), 'PASS & PLAY button exists');
  await pg.waitForTimeout(300);
  // select a piece: legal moves show
  await K(() => KINGSROAD.tapCell('e2'));
  await pg.waitForTimeout(100); await shot('03_selected');
  check(await K(() => KINGSROAD.S.targets.length) === 2, 'e2 pawn shows two targets');
  await K(() => KINGSROAD.tapCell('e4'));
  await pg.waitForTimeout(80); await shot('04_sliding');
  await pg.waitForTimeout(300);
  // a drag move for black
  await K(() => { const a = KINGSROAD.cellCenter('e7'), b = KINGSROAD.cellCenter('e5'); KINGSROAD.drag(a[0], a[1], b[0], b[1]); });
  await pg.waitForTimeout(300);
  check(await K(() => KINGSROAD.S.session.sans.join(' ')) === 'e4 e5', 'tap move and drag move both played');
  // illegal tap does nothing
  await K(() => KINGSROAD.move('d1d5'));
  check(await K(() => KINGSROAD.S.session.moves.length) === 2, 'illegal queen move refused');
  // Scholar's mate, with a pause on the check-free middle
  for (const m of ['f1c4', 'b8c6', 'd1h5', 'g8f6']) { await K(id => KINGSROAD.move(id), m); await pg.waitForTimeout(260); }
  await shot('05_midgame');
  await K(() => KINGSROAD.move('h5f7'));
  await pg.waitForTimeout(250); await shot('06_mate_moment');
  check(await K(() => KINGSROAD.S.session.result && KINGSROAD.S.session.result.reason) === 'checkmate', 'Qxf7 is checkmate');
  await pg.waitForTimeout(1700); await shot('07_checkmate_show');
  await pg.waitForTimeout(1500); await shot('08_checkmate_buttons');
  check(await K(() => KINGSROAD.button('review')), 'SEE THE BOARD button');
  await pg.waitForTimeout(200); await shot('09_review_board');
  // undo the mate and play on
  await K(() => KINGSROAD.undoMove());
  check(await K(() => !KINGSROAD.S.over && !KINGSROAD.S.session.result), 'undo takes back the mate');

  // castling + check + flip
  await K(() => { KINGSROAD.S.session = null; KINGSROAD.startGame(new Session('chess', 'r3k2r/pppq1ppp/2n2n2/2b1p1B1/2BPP1b1/2N2N2/PPPQ1PPP/R3K2R w KQkq - 0 1')); });
  await K(() => KINGSROAD.move('e1g1'));
  await pg.waitForTimeout(120); await shot('10_castling');
  await pg.waitForTimeout(300);
  check(await K(() => KINGSROAD.S.session.sans[0]) === 'O-O', 'castled by tapping king then g1');
  await K(() => KINGSROAD.move('c5d4'));
  await pg.waitForTimeout(300);
  await K(() => KINGSROAD.move('c4f7'));
  await pg.waitForTimeout(150); await shot('11_check');
  check(await K(() => KINGSROAD.S.session.sans[2]) === 'Bxf7+', 'bishop check');
  await pg.waitForTimeout(400);
  await K(() => KINGSROAD.button('flip'));
  await pg.waitForTimeout(120); await shot('12_flipping');
  await pg.waitForTimeout(500); await shot('13_flipped');

  // promotion picker
  await K(() => { KINGSROAD.S.orient = 0; KINGSROAD.startGame(new Session('chess', '8/1P4k1/8/8/8/8/6K1/8 w - - 0 1')); });
  await K(() => KINGSROAD.move('b7b8'));
  await pg.waitForTimeout(300); await shot('14_promotion_picker');
  check(await K(() => !!KINGSROAD.S.promo), 'promotion picker opens');
  await K(() => KINGSROAD.button('promo_n'));
  await pg.waitForTimeout(200); await shot('15_promoted_knight');
  check(await K(() => KINGSROAD.S.session.sans[0]) === 'b8=N', 'chose a knight');

  // stalemate show
  await K(() => KINGSROAD.startGame(new Session('chess', 'k7/8/2Q5/8/8/8/8/7K w - - 0 1')));
  await K(() => KINGSROAD.move('c6b6'));
  await pg.waitForTimeout(3200); await shot('16_stalemate');

  // save and resume: play two moves, reload the page, continue
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.step(1 / 60, 1); KINGSROAD.button('pass'); });
  await K(() => { KINGSROAD.move('d2d4'); KINGSROAD.step(1 / 60, 30); KINGSROAD.move('d7d5'); KINGSROAD.step(1 / 60, 30); KINGSROAD.move('c2c4'); KINGSROAD.step(1 / 60, 30); });
  console.log('saved', await K(() => { KINGSROAD.toTitle(); return JSON.stringify(SAVE.games) + localStorage.getItem('kingsroad-pc.v1'); }));
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html') + '#keep');
  await pg.waitForTimeout(700); await shot('17_title_continue');
  check(await K(() => KINGSROAD.button('continue')), 'CONTINUE button after reload');
  await pg.waitForTimeout(300); await shot('18_resumed');
  check(await K(() => KINGSROAD.S.session.sans.join(' ')) === 'd4 d5 c4', 'resumed with the same moves');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
