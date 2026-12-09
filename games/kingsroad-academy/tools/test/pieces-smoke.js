// Piece sets in headless Chromium: a close-up sheet of every set, the STYLE pieces tab (locked, then won),
// a first win against a computer level winning its set (USE IT NOW), each set on a real board.
// Run from the game folder: node tools/test/pieces-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  // close-up sheet: every set, both colours, on light and dark squares
  const png = await K(() => {
    const sets = Object.keys(PIECE_STYLES), n = 120, c = document.createElement('canvas');
    c.width = n * 12; c.height = n * sets.length; const x = c.getContext('2d');
    sets.forEach((id, r) => 'KQRBNPkqrbnp'.split('').forEach((ch, i) => {
      x.fillStyle = (i + r) % 2 ? '#9a6136' : '#e8c792'; x.fillRect(i * n, r * n, n, n);
      x.drawImage(makePieceSprite(ch, n, id), i * n, r * n);
    }));
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(path.join(out, 'pc00_sheet.png'), Buffer.from(png.split(',')[1], 'base64'));
  console.log('shot pc00_sheet');

  // the tab, all locked
  await K(() => { KINGSROAD.button('style'); KINGSROAD.button('tab_pieces'); }); await wait(0.6);
  await shot('pc01_tab_locked');
  check(await K(() => KINGSROAD.button('pieces_cartoony') && SAVE.pieces === 'wood'), 'a locked set cannot be used');
  // beat Squire (a scripted win stands in for a game): the set is won
  await K(() => { KINGSROAD.startAIGame(1, 1); const s = KINGSROAD.S.session; KINGSROAD.S.ai = null;
    for (const id of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) s.play(id); KINGSROAD.beginOver(false); });
  await wait(3.6); await shot('pc02_win_unlock');
  check(await K(() => SAVE.beaten.casual === true && KINGSROAD.S.over.unlock && KINGSROAD.S.over.unlock.id === 'marble'), 'beating Squire wins Ivory & Onyx');
  check(await K(() => KINGSROAD.button('unlock_use') && SAVE.pieces === 'marble'), 'USE IT NOW equips them');
  await wait(0.5); await shot('pc03_after_use');
  // a second win shows no unlock
  await K(() => { KINGSROAD.startAIGame(1, 1); const s = KINGSROAD.S.session; KINGSROAD.S.ai = null;
    for (const id of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) s.play(id); KINGSROAD.beginOver(false); });
  check(await K(() => !KINGSROAD.S.over.unlock), 'no unlock the second time');
  // setup panel shows the challenges
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.button('ai'); }); await wait(0.5);
  await shot('pc04_setup');
  // every set on a real board
  await K(() => { Object.assign(SAVE.beaten, { beginner: true, casual: true, club: true, expert: true }); });
  for (const id of ['wood', 'cartoony', 'marble', 'royal', 'cgi']) {
    await K(id => { KINGSROAD.setPieces(id); KINGSROAD.startGame(new Session('chess', null, 'pass'));
      for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']) KINGSROAD.move(m); }, id);
    await wait(0.6); await shot('pc05_game_' + id);
  }
  await K(() => { KINGSROAD.setBoard('neon'); KINGSROAD.setPieces('cgi'); }); await wait(0.2); await shot('pc06_neon_cgi');
  await K(() => { KINGSROAD.setBoard('candy'); KINGSROAD.setPieces('cartoony'); }); await wait(0.2); await shot('pc07_candy_cartoony');
  await K(() => { KINGSROAD.setBoard('wood'); KINGSROAD.toTitle(); KINGSROAD.button('style'); KINGSROAD.button('tab_pieces'); }); await wait(0.6);
  await shot('pc08_tab_all');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
