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
  await pg.addInitScript(() => { if (!location.search.includes('keep')) localStorage.clear(); window.__seed = 7; });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(800);
  const E = (fn, arg) => pg.evaluate(fn, arg);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const step = (n = 30) => E(n => GODS.step(1 / 60, n), n);
  // the title screen, the table select and the 3-2-1 count-in that spins by itself
  await E(() => { GODS.frozen = true; GODS.step(1 / 60, 90); });
  const menus = { title: await E(() => GODS.S.screen) };
  await shot('00a_title');
  await E(() => { GODS.tapButton('play'); GODS.step(1 / 60, 30); }); menus.tables = await E(() => GODS.S.screen);
  await shot('00b_tables');
  await E(() => { GODS.tapButton('table:egypt'); GODS.step(1 / 60, 40); }); menus.intro = await E(() => GODS.S.screen);
  await shot('00b2_intro');
  await E(() => { GODS.tapButton('introgo'); GODS.step(1 / 60, 70); }); menus.count = await E(() => GODS.S.screen);
  await shot('00c_count');
  menus.after = await E(() => { GODS.step(1 / 60, 140); return { screen: GODS.S.screen, spins: GODS.game.spins, ph: GODS.S.ph && GODS.S.ph.kind }; });
  console.log('menus', JSON.stringify(menus));
  const menusOk = menus.intro === 'intro' && menus.title === 'title' && menus.tables === 'tables' && menus.count === 'count' && menus.after.screen === 'game' && menus.after.spins === 1;
  await E(() => { GODS.newGame(7, { spinsLeft: 99, movesLeft: 999 }); GODS.step(1 / 60, 120); });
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
    put(5, 7, 5, POWER); put(4, 7, 5); put(3, 8, 5); put(3, 7, 0); put(2, 7, 1);
    GODS.trySwap(at(3, 8), at(3, 7));
  });
  await step(18); await shot('04_power');
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); });
  // CROSS: row and column beams
  await setup(() => {
    const b = GODS.game.board, put = (x, y, s, sp = 0) => { b.cells[at(x, y)] = b.piece(s, sp); };
    put(6, 5, 2, CROSS); put(7, 5, 2); put(8, 6, 2); put(8, 5, 0); put(9, 5, 1);
    GODS.trySwap(at(8, 6), at(8, 5));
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
  // specials on the board (placed by the test; the old SPECIALS debug button is gone)
  await E(() => { const b = GODS.game.board; [[2, 2, POWER], [7, 2, POWER], [3, 7, CROSS], [6, 7, CROSS], [1, 5, ORB]].forEach(([x, y, sp]) => { const i = at(x, y); b.cells[i] = sp === ORB ? b.piece(-1, ORB) : b.piece(b.cells[i].s === WILD ? 0 : b.cells[i].s, sp); }); GODS.step(1 / 60, 40); });
  await shot('07_specials_on_board');
  // power + cross combo
  await setup(() => {
    const b = GODS.game.board; b.cells[at(5, 6)] = b.piece(3, POWER); b.cells[at(6, 6)] = b.piece(4, CROSS);
    GODS.trySwap(at(5, 6), at(6, 6));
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
  const stuck = { sawShuffle: true };
  await E(() => { while (GODS.busy()) GODS.step(1 / 60, 1); GODS.step(1 / 60, 60 * 6); });
  const hint = await E(() => GODS.S.hint);
  console.log('hint', JSON.stringify(hint));
  await shot('11_hint');

  // ---------------------------------------------------------------- the slot layer
  const settle = () => E(() => { for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1); GODS.step(1 / 60, 2); });
  // a full spin, mid-spin and after; look for one with a teasing column
  const spun = await E(() => {
    for (let s = 1; s < 60; s++) {
      GODS.newGame(100 + s, { spinsLeft: 99 }); GODS.step(1 / 60, 5);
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
  // a spin where a line keeps matching as the columns land (the dun-duun-duuun build-up)
  const built = await E(() => {
    for (let s = 200; s < 600; s++) {
      GODS.newGame(s, { spinsLeft: 99 }); GODS.step(1 / 60, 3); GODS.doSpin(true);
      const best = lineRuns(GODS.S.ph.reelsAfter).reduce((m, r) => Math.max(m, r.n), 0);
      if (best >= 4) { const ph = GODS.S.ph; while (GODS.S.ph === ph && GODS.S.phT < ph.stops[3] + 0.12) GODS.step(1 / 60, 1); return { seed: s, best }; }
      for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1);
    }
    return null;
  });
  console.log('line building', JSON.stringify(built));
  await shot('23b_line_building');
  await settle(); await shot('23c_line_paid');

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
  await E(() => { for (let k = 0; k < 400 && !GODS.S.splash; k++) GODS.step(1 / 60, 1); GODS.step(1 / 60, 50); });
  const splash = await E(() => !!GODS.S.splash);
  await shot('26b_win_splash');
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
  // the free spins play back to back by themselves (a FREE SPIN RUN), dropping specials, then a summary
  const runLen = await E(() => { GODS.doSpin(true); const n = GODS.S.queue.filter(p => p.run && p.kind === 'spin').length; GODS.step(1 / 60, 40); return n; });
  await shot('31_free_spin_turning');
  const runGift = await E(() => { for (let k = 0; k < 6000 && !(GODS.S.ph && GODS.S.ph.kind === 'gift' && GODS.S.phT > 0.5); k++) { if (!GODS.busy()) return false; GODS.step(1 / 60, 1); } return true; });
  await shot('31b_free_run_gift');
  const runSum = await E(() => { for (let k = 0; k < 8000 && GODS.S.overlay !== 'bigwin'; k++) GODS.step(1 / 60, 1); GODS.step(1 / 60, 120); return GODS.S.big && GODS.S.big.r.run; });
  await shot('31c_free_run_summary');
  console.log('free run', runLen, runGift, JSON.stringify(runSum));
  await settle(); await shot('32_free_spin_done');
  // the paytable
  await E(() => { GODS.tapButton('pays'); GODS.step(1 / 60, 2); });
  await shot('33_pays');
  await E(() => { GODS.tapButton('closepays'); GODS.step(1 / 60, 2); });
  const endState = await E(() => ({ overlay: GODS.S.overlay, free: GODS.S.game.freeSpins, score: GODS.S.game.score }));
  console.log('end', JSON.stringify(endState));

  // ---------------------------------------------------------------- the Treasure of Ra
  const jp = await E(() => {
    for (let s = 1; s < 200; s++) {
      GODS.newGame(500 + s, { spinsLeft: 99, movesLeft: 99 }); GODS.step(1 / 60, 3);
      const g = GODS.game, mv = g.board.allMoves().find(m => { const c = new Board(mulberry32(1), { empty: true }); c.cells = g.board.cells.slice(); return c.swap(m[0], m[1]).phases.some(p => p.created && p.created.length); });
      if (!mv) continue;
      g.jackpot = g.jackpotTarget - 1; GODS.S.jp = { val: g.jackpot, target: g.jackpotTarget };
      GODS.trySwap(mv[0], mv[1]);
      for (let k = 0; k < 600 && !GODS.S.flyers.some(f => GODS.S.now > f.t0 + 0.3); k++) GODS.step(1 / 60, 1);
      return { seed: 500 + s, queued: GODS.S.queue.map(p => p.kind).concat([GODS.S.ph && GODS.S.ph.kind]) };
    }
    return null;
  });
  console.log('jackpot move', JSON.stringify(jp));
  await shot('34_special_flies_to_treasure');
  await E(() => { for (let k = 0; k < 3000 && !(GODS.S.ph && GODS.S.ph.kind === 'jackpot' && GODS.S.phT > GODS.S.ph.hitAt[2] + 0.05); k++) GODS.step(1 / 60, 1); });
  const jpShown = await E(() => !!GODS.S.jpShow);
  await shot('35_jackpot_lightning');
  await E(() => { while (GODS.S.ph && GODS.S.ph.kind === 'jackpot' && GODS.S.phT < GODS.S.ph.dur - 0.6) GODS.step(1 / 60, 1); });
  await shot('36_jackpot_specials');
  await settle();

  // ---------------------------------------------------------------- REEL FRENZY big win
  const fr = await E(() => {
    for (let s = 1; s < 300; s++) {
      // try it on a copy (the same seed deals the same game), then play it for real
      const g = new Game(900 + s); Object.assign(g, { spinsLeft: 99, movesLeft: 99 }); g.board.reels.forEach(r => { r.meter = CFG.respinMeter - 1; });
      const m = g.board.findMove(), r = g.move(m[0], m[1]);
      if (!r.frenzy) continue;
      GODS.newGame(900 + s, { spinsLeft: 99, movesLeft: 99 });
      GODS.game.board.reels.forEach(rr => { rr.meter = CFG.respinMeter - 1; }); GODS.S.rv = GODS.game.reelsSnapshot();
      GODS.trySwap(m[0], m[1]);
      for (let k = 0; k < 4000 && GODS.S.overlay !== 'bigwin'; k++) GODS.step(1 / 60, 1);
      GODS.step(1 / 60, 110);
      return { seed: 900 + s, overlay: GODS.S.overlay, big: GODS.S.big && { tier: GODS.S.big.tier, frenzy: !!GODS.S.big.r.frenzy, total: GODS.S.big.r.total } };
    }
    return null;
  });
  console.log('frenzy', JSON.stringify(fr));
  await shot('37_reel_frenzy_big_win');
  await E(() => { GODS.tapButton('skipbig'); GODS.step(1 / 60, 5); });
  const afterBig = await E(() => GODS.S.overlay);
  await settle();

  // ---------------------------------------------------------------- the game loop
  await E(() => { GODS.newGame(11); GODS.step(1 / 60, 90); });
  await shot('40_start_tap_spin');
  const first = await E(() => { const ok = GODS.tapButton('spin'); GODS.step(1 / 60, 40); return ok; });
  await shot('41_first_spin_front');
  await settle();
  const loop1 = await E(() => ({ moves: GODS.game.movesLeft, spins: GODS.game.spinsLeft, hud: GODS.S.hud, min: CFG.movesMin, max: 99 }));
  const CFG_MIN = loop1.min, CFG_MAX = loop1.max;
  console.log('after first spin', JSON.stringify(loop1));
  await shot('42_moves_ready');
  // the meter fills: +1 SPIN
  const fill = await E(() => {
    const g = GODS.game; g.meter = g.meterTarget - 1; GODS.S.hud.meter = g.meter / g.meterTarget; GODS.S.meterDisp = GODS.S.hud.meter;
    const before = g.spinsLeft, m = g.board.findMove(); GODS.trySwap(m[0], m[1]);
    for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1);
    GODS.step(1 / 60, 36); return { before, after: g.spinsLeft, hud: GODS.S.hud.spins };
  });
  console.log('meter fill', JSON.stringify(fill));
  await shot('43_plus_one_spin');
  await E(() => GODS.step(1 / 60, 60));
  // SPIN with moves left asks first
  const ask = await E(() => { const n = GODS.game.spins; GODS.tapButton('spin'); GODS.step(1 / 60, 3); return { asked: !!GODS.S.confirm, spun: GODS.game.spins !== n }; });
  console.log('spin asks first', JSON.stringify(ask));
  await shot('44_spin_sure');
  await E(() => GODS.step(1 / 60, 200)); // the question goes away
  // the last move: OUT OF MOVES
  await E(() => { const g = GODS.game; g.movesLeft = 1; GODS.S.hud.moves = 1; const m = g.board.findMove(); GODS.trySwap(m[0], m[1]); for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1); GODS.game.movesLeft = 0; GODS.S.hud.moves = 0; GODS.step(1 / 60, 20); });
  await shot('45_out_of_moves');
  // leave and come back: the game is still there
  const saved = await E(() => { GODS.saveGame(); return { score: GODS.game.score, spins: GODS.game.spinsLeft, cells: GODS.game.board.cells.map(p => p.s).join('') }; });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html') + '?keep'); await pg.waitForTimeout(800);
  const back = await E(() => { GODS.frozen = true; GODS.step(1 / 60, 40); return { score: GODS.game.score, spins: GODS.game.spinsLeft, cells: GODS.game.board.cells.map(p => p.s).join('') }; });
  const restored = back.score === saved.score && back.spins === saved.spins && back.cells === saved.cells;
  console.log('restored', restored, JSON.stringify({ saved: { score: saved.score, spins: saved.spins }, back: { score: back.score, spins: back.spins } }));
  // back in through the title and the table: the count-in, then the saved game carries on (out of moves: it spins)
  const resumed = await E(() => {
    const s0 = GODS.S.screen; GODS.tapButton('play'); GODS.step(1 / 60, 10); GODS.tapButton('table:egypt'); GODS.step(1 / 60, 10); if (GODS.S.screen === 'intro') GODS.tapButton('introgo'); GODS.step(1 / 60, 200);
    for (let k = 0; k < 4000 && GODS.busy(); k++) GODS.step(1 / 60, 1);
    return { s0, screen: GODS.S.screen };
  });
  console.log('resumed', JSON.stringify(resumed));
  await shot('46_welcome_back');
  // the last spin is used up: game over
  await E(() => { const g = GODS.game; g.spinsLeft = 0; g.freeSpins = 0; g.movesLeft = 1; g.stuck = false; const m = g.board.findMove(); GODS.trySwap(m[0], m[1]); });
  const over = await E(() => {
    for (let k = 0; k < 3000 && GODS.busy(); k++) GODS.step(1 / 60, 1);
    const g = GODS.game; if (!g.over) { g.movesLeft = 0; g.spinsLeft = 0; g.freeSpins = 0; g.checkOver(); }
    return g.over;
  });
  await E(() => GODS.step(1 / 60, 60));
  await shot('47_out_of_spins');
  await E(() => { for (let k = 0; k < 600 && GODS.S.overlay !== 'over'; k++) GODS.step(1 / 60, 1); GODS.step(1 / 60, 40); });
  await shot('48_game_over_counting');
  await E(() => GODS.step(1 / 60, 150));
  await shot('49_game_over');
  const rec = await E(() => ({ overlay: GODS.S.overlay, best: GODS.SAVE.bests.egypt, inProgress: !!GODS.SAVE.game.egypt }));
  await E(() => { GODS.tapButton('again'); GODS.step(1 / 60, 30); });
  const againScreen = await E(() => GODS.S.screen);
  await shot('49b_again_intro');
  await E(() => { GODS.tapButton('introgo'); GODS.step(1 / 60, 30); });
  const again = await E(() => ({ overlay: GODS.S.overlay, spins: GODS.game.spinsLeft, moves: GODS.game.movesLeft, score: GODS.game.score }));
  again.intro = againScreen;
  console.log('game over', JSON.stringify({ over, rec, again }));
  await shot('50_play_again');
  // ---------------------------------------------------------------- the tables: Olympus opens at 20,000 in Egypt, Asgard at 30,000 on Olympus
  const tables = await E(() => {
    const r = {};
    GODS.SAVE.bests = { egypt: 5000 }; GODS.SAVE.seen = { egypt: true }; GODS.S.overlay = null; GODS.S.screen = 'tables'; GODS.step(1 / 60, 5);
    GODS.tapButton('table:olympus'); GODS.step(1 / 60, 5); r.lockedStays = GODS.S.screen === 'tables' && GODS.SAVE.table === 'egypt';
    // a 21,000 game in Egypt: the game over shows NEW TABLE UNLOCKED
    GODS.newGame(11); GODS.game.score = 21000; GODS.game.over = true; GODS.showGameOver(); GODS.step(1 / 60, 200);
    r.unlocked = GODS.S.overInfo.unlocked.join(',');
    return r;
  });
  await shot('51_table_unlocked');
  const tables2 = await E(() => {
    const r = {};
    GODS.tapButton('tables'); GODS.step(1 / 60, 20); r.screen = GODS.S.screen;
    return r;
  });
  await shot('52_tables_new');
  const tables3 = await E(() => {
    const r = {};
    GODS.tapButton('table:olympus'); GODS.step(1 / 60, 10); r.intro = GODS.S.screen; GODS.tapButton('introgo'); GODS.step(1 / 60, 200); r.picker = GODS.S.overlay; GODS.tapButton('god:zeus'); GODS.step(1 / 60, 20); r.favour = GODS.game.favour; r.theme = GODS.SAVE.table; r.screen = GODS.S.screen; r.seen = !!GODS.SAVE.seen.olympus; r.spun = GODS.game.spins;
    r.asgardOpen = tableUnlocked('asgard', GODS.SAVE.bests, false);
    GODS.SAVE.bests.olympus = 30500; r.asgardAfter = tableUnlocked('asgard', GODS.SAVE.bests, false);
    return r;
  });
  for (let k = 0; k < 40; k++) await E(() => GODS.step(1 / 60, 10));
  await shot('53_olympus_game');
  await E(() => { GODS.setTheme('asgard'); GODS.newGame(12); GODS.step(1 / 60, 30); });
  await shot('54_asgard_game');
  for (const id of ['china', 'japan']) { await E(id => { GODS.setTheme(id); GODS.newGame(13); GODS.step(1 / 60, 30); }, id); await shot('55_' + id + '_game'); }
  const higher = await E(() => ({ china: tableUnlocked('china', { asgard: 40000 }, false), noChina: tableUnlocked('china', { asgard: 39999 }, false), japan: tableUnlocked('japan', { china: 50000 }, false), fresh: newlyUnlocked('asgard', 0, 45000).join(',') }));
  await E(() => { GODS.SAVE.bests = { egypt: 25000, olympus: 35000, asgard: 41000 }; GODS.S.screen = 'tables'; GODS.step(1 / 60, 10); });
  await shot('56_five_tables');
  await E(() => { GODS.setTheme('egypt'); GODS.step(1 / 60, 5); });
  const tablesOk = higher.china && !higher.noChina && higher.japan && higher.fresh === 'china' && tables.lockedStays && tables.unlocked === 'olympus' && tables2.screen === 'tables' && tables3.theme === 'olympus' && tables3.picker === 'favour' && tables3.favour === 'zeus' && tables3.screen === 'game' && tables3.seen && tables3.spun >= 1 && !tables3.asgardOpen && tables3.asgardAfter;
  console.log('tables', JSON.stringify({ tables, tables2, tables3, higher }), 'ok', tablesOk);
  const loopOk = menusOk && resumed.s0 === 'title' && resumed.screen === 'game' && first && loop1.moves >= CFG_MIN && loop1.moves <= CFG_MAX && fill.after === fill.before + 1 && ask.asked && !ask.spun && restored && over && rec.overlay === 'over' && rec.best > 0 && !rec.inProgress && again.intro === 'intro' && !again.overlay && again.moves === 0;
  console.log('loop ok', loopOk);

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || !tablesOk || !built || !splash || !jp || !jpShown || !fr || !fr.big || afterBig || !loopOk || !after.moves || after.runs || !stuck.sawShuffle || !hint || !spun || !won || !fs || endState.overlay || endState.free || !runLen || !runGift || !runSum) process.exit(1);
})();
