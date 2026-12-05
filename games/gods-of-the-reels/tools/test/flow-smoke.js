// Plays the game in headless Chromium through the test hook (window.GODS) and saves screenshots.
// Run: node tools/test/flow-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { localStorage.clear(); window.__seed = 7; });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(800);
  const E = (fn, arg) => pg.evaluate(fn, arg);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const step = (n = 30) => E(n => GODS.step(1 / 60, n), n);
  await E(() => { GODS.frozen = true; GODS.newGame(7); GODS.step(1 / 60, 120); });
  await shot('01_board');

  // a normal move by swipe: watch the clear and the fall
  const mv = await E(() => { const m = GODS.game.board.findMove(); GODS.swipe(m[0], m[1]); return m; });
  console.log('move', mv);
  await step(12); await shot('02_clear');
  await step(14); await shot('03_fall');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  const after = await E(() => ({ score: GODS.game.score, moves: GODS.game.moves, runs: GODS.game.board.findRuns().length }));
  console.log('after move', JSON.stringify(after));

  // set up specials by hand on the real board, then swap them (via the engine helpers in game.js)
  const setup = (fn) => E(fn);
  // POWER next to a match: blast reaches the centre slot block
  await setup(() => {
    const b = GODS.game.board, put = (x, y, s, sp = 0) => { b.cells[at(x, y)] = b.piece(s, sp); };
    put(7, 10, 5, POWER); put(6, 10, 5); put(5, 11, 5); put(5, 10, 0); put(4, 10, 1);
    GODS.trySwap(at(5, 11), at(5, 10));
  });
  await step(18); await shot('04_power');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  // CROSS: row and column beams
  await setup(() => {
    const b = GODS.game.board, put = (x, y, s, sp = 0) => { b.cells[at(x, y)] = b.piece(s, sp); };
    put(11, 5, 2, CROSS); put(12, 5, 2); put(13, 6, 2); put(13, 5, 0); put(14, 5, 1);
    GODS.trySwap(at(13, 6), at(13, 5));
  });
  await step(14); await shot('05_cross');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  // WILD ORB swapped with a symbol: lightning to every one of that kind
  await setup(() => {
    const b = GODS.game.board; b.cells[at(6, 6)] = b.piece(-1, ORB);
    GODS.trySwap(at(6, 6), at(7, 6));
  });
  await step(20); await shot('06_orb');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  // the TRY SPECIALS button, then specials on the board
  await E(() => { GODS.tapButton('gift'); GODS.step(1 / 60, 40); });
  await shot('07_specials_on_board');
  // power + cross combo
  await setup(() => {
    const b = GODS.game.board; b.cells[at(10, 12)] = b.piece(3, POWER); b.cells[at(11, 12)] = b.piece(4, CROSS);
    GODS.trySwap(at(10, 12), at(11, 12));
  });
  await step(16); await shot('08_grand_cross');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  // a long cascade chain text: play moves until a chain of 2+ shows
  const chain = await E(() => {
    for (let k = 0; k < 40; k++) {
      const all = GODS.game.board.allMoves();
      for (const m of all) {
        const snap = GODS.game.board.cells.slice(), nid = GODS.game.board.nid, rngState = null;
        const g = GODS.game;
        // try the move on a copy to see if it cascades
        const copy = new Board(mulberry32(k + 1), { empty: true }); copy.cells = snap.slice(); copy.nid = nid;
        const r = copy.swap(m[0], m[1]);
        if (r.chain >= 2) { GODS.trySwap(m[0], m[1]); return r.chain; }
      }
      const m = all[0]; GODS.trySwap(m[0], m[1]); while (GODS.busy()) GODS.step(1 / 60, 1);
    }
    return 0;
  });
  console.log('cascade try', chain);
  // step until the chain text is up
  await E(() => { for (let k = 0; k < 400 && !GODS.S.chainText && GODS.busy(); k++) GODS.step(1 / 60, 1); GODS.step(1 / 60, 8); });
  await shot('09_cascade');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  // a stuck board shuffles
  const stuck = await E(() => {
    const b = GODS.game.board;
    for (let i = 0; i < N; i++) if (!isBlock(i)) b.cells[i] = b.piece((cx(i) % 2) + 2 * (cy(i) % 2));
    const stuckNow = !b.findMove();
    const sh = b.shuffle(); sh.stuck = true; startPhase(sh);
    const sawShuffle = stuckNow && GODS.S.ph.kind === 'shuffle', r = !!b.findMove();
    return { r, sawShuffle };
  });
  console.log('stuck', JSON.stringify(stuck));
  await step(20); await shot('10_shuffle');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); GODS.step(1 / 60, 60 * 6); });
  const hint = await E(() => GODS.S.hint);
  console.log('hint', JSON.stringify(hint));
  await shot('11_hint');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || !after.moves || after.runs || !stuck.sawShuffle || !hint) process.exit(1);
})();
