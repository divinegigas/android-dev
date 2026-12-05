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
    const b = GODS.game.board; b.cells[at(10, 9)] = b.piece(3, POWER); b.cells[at(11, 9)] = b.piece(4, CROSS);
    GODS.trySwap(at(10, 9), at(11, 9));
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
    for (let i = 0; i < N; i++) b.cells[i] = b.piece((cx(i) % 2) + 2 * (cy(i) % 2));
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

  // ---------------------------------------------------------------- the slot layer
  const settle = () => E(() => { for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1); GODS.step(1 / 60, 2); });
  // a full spin, mid-spin and after; look for one with a teasing column
  const spun = await E(() => {
    for (let s = 1; s < 60; s++) {
      GODS.newGame(100 + s); GODS.step(1 / 60, 5);
      GODS.tapButton('spin');
      if (GODS.S.ph && GODS.S.ph.kind === 'spin' && GODS.S.ph.tease.slice(2).some(x => x)) return { seed: 100 + s, tease: GODS.S.ph.tease, stops: GODS.S.ph.stops };
      for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1);
    }
    return null;
  });
  console.log('spin with tease', JSON.stringify(spun));
  await step(24); await shot('20_spin_turning');
  await E(() => { const c = GODS.S.ph.tease.findIndex((x, i) => i >= 2 && x); const target = GODS.S.ph.stops[c - 1] + 0.4; while (GODS.S.ph && GODS.S.phT < target) GODS.step(1 / 60, 1); });
  await shot('21_spin_tease');
  await E(() => { while (GODS.S.ph && GODS.S.ph.kind === 'spin') GODS.step(1 / 60, 1); });
  await shot('22_spin_landed');
  await settle(); await shot('23_after_spin');

  // a near miss: middle row 2, 2, ... -> reel 7 is the one to chase
  await E(() => { GODS.setReels([[0, 1, 3, 4, 0], [2, 2, 0, 5, 1], [4, 3, 1, 0, 5]]); GODS.S.game.board.reels[7].meter = 4; GODS.S.rv = GODS.S.game.reelsSnapshot(); GODS.step(1 / 60, 30); });
  await shot('24_near_miss');
  // the reel's meter fills, it mini re-spins, and lands the missing symbol: the line pays
  const won = await E(() => {
    const g = GODS.S.game;
    for (let k = 0; k < 400; k++) {
      GODS.setReels([[0, 1, 3, 4, 0], [2, 2, 0, 5, 1], [4, 3, 1, 0, 5]]);
      g.board.reels[7].meter = CFG.respinMeter - 1;
      const ev = g.afterClear({ groups: [], before: g.board.cells.slice(), cleared: [{ i: REEL_CELLS[7][0] }] });
      if (ev.wins.length) { GODS.S.rv = g.reelsSnapshot(); GODS.S.rv[7].sym = 0; startPhase(ev); return ev.wins.map(w => [w.line, w.sym, w.count, w.pay]); }
    }
    return null;
  });
  console.log('re-spin win', JSON.stringify(won));
  await step(20); await shot('25_mini_respin');
  await step(30); await shot('26_line_win');
  await settle();
  // a lock: third match of the reel's own symbol inside it
  await E(() => {
    const g = GODS.S.game; GODS.setReels([[0, 1, 3, 4, 0], [2, 2, 0, 5, 1], [4, 3, 1, 0, 5]]);
    g.board.reels[3].charge = 2; g.board.reels[8].charge = 1; g.board.reels[1].meter = 3;
    const ev = g.afterClear({ groups: [{ t: 4, cells: REEL_CELLS[3].slice(0, 3) }], before: g.board.cells.slice(), cleared: [] });
    startPhase(ev); GODS.step(1 / 60, 12);
  });
  await shot('27_lock');
  await settle();
  // a WILD reel: a matched Ra sun disk
  await E(() => {
    const g = GODS.S.game, i = REEL_CELLS[11][4], before = g.board.cells.slice();
    before[i] = { id: 99999, s: WILD, sp: 0 };
    const ev = g.afterClear({ groups: [{ t: 1, cells: [i] }], before, cleared: [{ i }] });
    startPhase(ev); GODS.step(1 / 60, 14);
  });
  await shot('28_wild_reel');
  await settle();
  // free spins: a re-spin lands the third sarcophagus
  const fs = await E(() => {
    const g = GODS.S.game;
    for (let k = 0; k < 2000; k++) {
      GODS.setReels([[SCATTER, 1, 3, 4, 0], [2, 4, SCATTER, 5, 1], [4, 3, 1, 0, 5]]);
      g.freeSpins = 0; g.board.reels[13].meter = CFG.respinMeter - 1;
      const ev = g.afterClear({ groups: [], before: g.board.cells.slice(), cleared: [{ i: REEL_CELLS[13][0] }] });
      if (ev.scatter) { startPhase(ev); return ev.scatter; }
    }
    return null;
  });
  console.log('scatter', JSON.stringify(fs));
  await E(() => { while (GODS.S.ph && GODS.S.phT < GODS.S.ph.dur - 1.2) GODS.step(1 / 60, 1); GODS.step(1 / 60, 20); });
  await shot('29_free_spins_banner');
  await settle(); await shot('30_free_spins_ready');
  await E(() => { GODS.tapButton('spin'); GODS.step(1 / 60, 40); });
  await shot('31_free_spin_turning');
  await settle(); await shot('32_free_spin_done');
  // the paytable
  await E(() => { GODS.tapButton('pays'); GODS.step(1 / 60, 2); });
  await shot('33_pays');
  await E(() => { GODS.tapButton('closepays'); GODS.step(1 / 60, 2); });
  const endState = await E(() => ({ overlay: GODS.S.overlay, free: GODS.S.game.freeSpins, score: GODS.S.game.score }));
  console.log('end', JSON.stringify(endState));

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || !after.moves || after.runs || !stuck.sawShuffle || !hint || !spun || !won || !fs || endState.overlay) process.exit(1);
})();
