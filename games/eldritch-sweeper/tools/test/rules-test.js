// Rules + solver tests. Run: node tools/test/rules-test.js (from the game folder)
const assert = require('assert');
const G = require('../../www/game.js');
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok', name); };

test('clues count neighbouring horrors', () => {
  // 3x3, horrors in two corners
  const b = new G.Board(3, 3, [0, 8], 2);
  assert.deepStrictEqual(Array.from(b.clue), [-1, 1, 0, 1, 2, 1, 0, 1, -1]);
});

test('revealing a zero floods open, stops at runes, never opens a horror', () => {
  const b = new G.Board(4, 4, [15], 1);
  const r = b.reveal(0);
  assert.strictEqual(r.kind, 'open');
  assert.strictEqual(r.cells.length, 15);
  assert.strictEqual(b.state[15], G.HIDDEN);
  assert.strictEqual(r.cells[0][1], 0); // the tapped cell is ring 0
});

test('revealing a horror releases it', () => {
  const b = new G.Board(3, 3, [4], 1);
  const rr = b.reveal(4); assert.strictEqual(rr.kind, 'release'); assert.strictEqual(rr.cell, 4);
  assert.strictEqual(b.state[4], G.RELEASED);
  assert.strictEqual(b.reveal(4), null);
});

test('seals: limited, lift off again, win only when every horror is sealed or released', () => {
  const b = new G.Board(3, 3, [0, 8], 2);
  assert.strictEqual(b.toggleSeal(1), 'sealed');   // wrong seal
  assert.strictEqual(b.toggleSeal(0), 'sealed');
  assert.strictEqual(b.toggleSeal(8), 'empty');    // out of seals
  assert.strictEqual(b.isWon(), false);
  assert.strictEqual(b.toggleSeal(1), 'lifted');
  assert.strictEqual(b.toggleSeal(8), 'sealed');
  assert.strictEqual(b.isWon(), true);
  // revealing every safe cell is not enough
  const c = new G.Board(3, 3, [0], 1);
  for (let i = 1; i < 9; i++) c.reveal(i);
  assert.strictEqual(c.isWon(), false);
  c.reveal(0); // release counts as dealt with
  assert.strictEqual(c.isWon(), true);
});

test('lurking counter', () => {
  const b = new G.Board(3, 3, [0, 8], 3);
  assert.strictEqual(b.lurking, 2);
  b.toggleSeal(4); b.reveal(0);
  assert.strictEqual(b.lurking, 0);
});

test('solver needs no guesses and never touches a horror', () => {
  // a classic 50/50: two hidden cells, one horror, no way to tell -> not solvable
  const fifty = new G.Board(2, 1, [1], 1); // 2x1, start at 0 shows "1", then the global count solves it
  assert.strictEqual(G.Solver.solve(fifty, 0).solved, true);
  // 3x2, start at 0 opens 0,1,3,4; both runes see "1" and the horror could be at 2 or 5: a coin flip
  const coin = new G.Board(3, 2, [2], 1, 0);
  assert.strictEqual(G.Solver.solve(coin, 0).solved, false);
  const guess = new G.Board(2, 2, [1], 1); // reveal 0 shows 1: cells 1,2,3 all candidates
  assert.strictEqual(G.Solver.solve(guess, 0).solved, false);
});

test('generated boards (levels 1-8) are no-guess and start in a clearing', () => {
  for (const lv of G.LEVELS.slice(0, 8)) {
    for (let k = 0; k < 4; k++) {
      const b = G.generateBoard(lv.size, lv.size, G.mixFor(lv), G.sealsFor(lv), 1000 * lv.n + k);
      assert.ok(b.verified, 'level ' + lv.n + ' seed ' + k);
      assert.strictEqual(b.horrors.length, lv.horrors);
      assert.strictEqual(b.clue[b.start], 0);
      assert.ok(G.Solver.solve(b, b.start).solved);
    }
  }
});

test('Great Old One counts 2, Thing in the Angles skips diagonals', () => {
  const b = new G.Board(3, 3, [{ type: 'goo', cells: [0] }, { type: 'angles', cells: [8] }], 2);
  assert.strictEqual(b.clue[4], 2);       // centre: goo (2) + angles on a diagonal (0)
  assert.strictEqual(b.clue[5], 1);       // right-middle: angles straight below it
  assert.strictEqual(b.clue[1], 2);       // top-middle: goo
  assert.strictEqual(b.clue[7], 1);       // bottom-middle: angles beside it
});

test('Shoggoth: counted once, one seal binds both tiles, one tap releases both', () => {
  const b = new G.Board(4, 3, [{ type: 'shoggoth', cells: [5, 6] }], 1);
  assert.strictEqual(b.clue[1], 1);  // touches both halves, still counts once
  assert.strictEqual(b.clue[4], 1);  // touches one half
  assert.strictEqual(b.toggleSeal(6), 'sealed');
  assert.strictEqual(b.state[5], G.SEALED);
  assert.strictEqual(b.sealsUsed, 1);
  assert.ok(b.isWon());
  assert.strictEqual(b.toggleSeal(5), 'lifted');   // lifting from the other half works too
  assert.strictEqual(b.state[6], G.HIDDEN);
  const r = b.reveal(5);
  assert.strictEqual(r.kind, 'release'); assert.strictEqual(b.state[6], G.RELEASED);
  assert.strictEqual(b.releasedHorrors, 1);
});

test('Herald: neighbouring runes show a two-number range around the truth', () => {
  const b = new G.Board(3, 3, [{ type: 'herald', cells: [4] }, { type: 'deepone', cells: [0] }], 2, -1, { 1: 1, 2: 0 });
  assert.deepStrictEqual(b.range[1], [1, 2]);  // true 2, shown 1-2
  assert.deepStrictEqual(b.range[2], [1, 2]);  // true 1, shown 1-2
  assert.strictEqual(b.label(1), '1–2');
});

test('every stored campaign board is no-guess (any rotation)', () => {
  let n = 0;
  for (const lv of G.LEVELS) {
    const pool = SEEDS[lv.n] || [];
    pool.forEach((sd, k) => {
      const b = G.boardFromSeed(sd, G.sealsFor(lv), k % 8);
      assert.strictEqual(b.horrors.length, lv.horrors, 'level ' + lv.n);
      assert.ok(G.Solver.solve(b, b.start, Object.keys(G.mixFor(lv)).filter(t => G.mixFor(lv)[t])).solved, 'level ' + lv.n + ' board ' + k);
      n++;
    });
  }
  console.log('   (' + n + ' stored boards checked)');
});

test('type mix per level matches the design (newest type appears where introduced, specials <= ~25%)', () => {
  for (const lv of G.LEVELS) {
    const m = G.mixFor(lv), special = lv.horrors - m.deepone;
    assert.ok(special <= Math.ceil(lv.horrors * 0.27), 'level ' + lv.n);
    for (const t of G.TYPE_IDS) if (m[t]) assert.ok(G.HORROR_TYPES[t].level <= lv.n, t + ' too early on ' + lv.n);
  }
  assert.strictEqual(G.mixFor(G.LEVELS[16]).herald, 1); assert.strictEqual(G.mixFor(G.LEVELS[19]).herald, 2);
  assert.strictEqual(G.newTypeAt(9), 'shoggoth'); assert.strictEqual(G.newTypeAt(10), null);
});

test('same seed, same board', () => {
  const a = G.generateBoard(6, 6, 5, 6, 42), b = G.generateBoard(6, 6, 5, 6, 42);
  assert.deepStrictEqual(a.horrors, b.horrors); assert.strictEqual(a.start, b.start);
});

test('campaign table matches the design', () => {
  assert.strictEqual(G.LEVELS.length, 20);
  assert.strictEqual(G.LEVELS[19].horrors, 43);
  const total = G.LEVELS.reduce((s, l) => s + l.sanity, 0);
  assert.strictEqual(total, 61); // 59 in the design, +1 each on levels 6-7 (eased Dec 12)
  assert.strictEqual(G.LEVELS.filter(l => l.seals === 'minus1').length, 5);
  assert.strictEqual(G.sealsFor(G.LEVELS[0]), 3);
  assert.strictEqual(G.CFG.playableLevels, 20);
});

test('a run: releases cost sanity, are saved at once, and 0 sanity loses', () => {
  G.resetCampaign();
  const run = new G.Run(1, 7);
  const h = run.board.horrors.map(x => x.cells[0]);
  run.reveal(h[0]);
  assert.strictEqual(run.sanity, 1);
  assert.strictEqual(G.SAVE.released, 1);
  assert.strictEqual(run.result, null);
  run.reveal(h[1]);
  assert.strictEqual(run.result, 'lost');
  assert.strictEqual(G.SAVE.released, 2);
  assert.deepStrictEqual(G.SAVE.unsealedLog, ['deepone', 'deepone']);
});

test('a run: sealing every horror wins; reset keeps settings and endings', () => {
  const run = new G.Run(2, 9);
  for (const hr of run.board.horrors) run.toggleSeal(hr.cells[0]);
  assert.strictEqual(run.result, 'won');
  G.levelPassed(2);
  assert.strictEqual(G.SAVE.level, 3);
  G.SAVE.sound = false; G.SAVE.endingsSeen = ['dawn'];
  G.resetCampaign();
  assert.strictEqual(G.SAVE.level, 1); assert.strictEqual(G.SAVE.released, 0);
  assert.strictEqual(G.SAVE.sound, false); assert.deepStrictEqual(G.SAVE.endingsSeen, ['dawn']);
});

test('a journal entry for every level', () => {
  assert.strictEqual(G.JOURNAL.length, G.LEVELS.length);
  G.JOURNAL.forEach(e => assert.ok(e.day && e.text && e.text.length < 110));
});

test('forced sacrifice: the release that finishes the level costs no sanity', () => {
  G.resetCampaign();
  const run = new G.Run(16, 3);
  const hs = run.board.horrors;
  hs.slice(1).forEach(hr => run.toggleSeal(hr.cells[0]));
  assert.strictEqual(run.board.sealsLeft, 0);
  assert.strictEqual(run.result, null);
  run.reveal(hs[0].cells[0]);
  assert.strictEqual(run.result, 'won'); assert.ok(run.sacrifice);
  assert.strictEqual(run.sanity, run.lv.sanity);
  assert.strictEqual(G.SAVE.released, 1);
});

test('endings by releases: 5 dawn, 6-15 whispers, 16-30 long night, 31+ nothing', () => {
  assert.strictEqual(G.endingFor(5).id, 'dawn'); assert.strictEqual(G.endingFor(6).id, 'whispers');
  assert.strictEqual(G.endingFor(15).id, 'whispers'); assert.strictEqual(G.endingFor(16).id, 'night');
  assert.strictEqual(G.endingFor(30).id, 'night'); assert.strictEqual(G.endingFor(31).id, 'nothing');
  G.endingSeen('dawn'); G.resetCampaign();
  assert.deepStrictEqual(G.SAVE.endingsSeen, ['dawn']); assert.strictEqual(G.SAVE.complete, false);
});

test('Free Mode: presets, horror counts, mixes, places, nothing recorded', () => {
  const f = G.FREE_DEFAULT();
  assert.strictEqual(G.freeHorrors(f), 15);                       // Scholar 15% of 10x10
  assert.strictEqual(G.freeHorrors({ ...f, preset: 'madman', w: 20, h: 20 }), 100);
  assert.strictEqual(G.freeHorrors({ ...f, preset: 'custom', horrors: 999 }), 35);   // capped at 35% of the tiles
  G.SAVE.complete = true; // every horror met
  const m = G.freeMix({ ...f, types: ['deepone', 'goo', 'shoggoth', 'herald'], preset: 'madman', w: 20, h: 20 });
  assert.strictEqual(Object.values(m).reduce((a, b) => a + b, 0), 100);
  assert.ok(m.herald <= 2 && m.goo > 0 && m.shoggoth > 0 && m.deepone >= 75);
  assert.strictEqual(G.freeBackdrop(f), 'water'); assert.strictEqual(G.freeBackdrop({ ...f, preset: 'madman' }), 'void');
  assert.strictEqual(G.freeSummary({ ...f, w: 12, h: 16, preset: 'custom', horrors: 42 }), '12×16 · 42 horrors · 3 sanity');
  G.resetCampaign();
  const run = new G.Run(0, 5, G.freeLevel({ ...f, w: 12, h: 7, seals: 'minus1' }));
  assert.strictEqual(run.board.w, 12); assert.strictEqual(run.board.h, 7);
  assert.strictEqual(run.board.sealsMax, G.freeHorrors({ ...f, w: 12, h: 7 }) - 1); // 13 horrors, one seal short
  run.reveal(run.board.horrors[0].cells[0]);
  assert.strictEqual(G.SAVE.released, 0);                          // Free Mode never touches the campaign
  const fair = new G.Run(0, 9, G.freeLevel({ ...f, w: 8, h: 11, noGuess: true }));
  assert.ok(fair.board.verified);
});

test('journal entries found and Free Mode settings survive a campaign reset', () => {
  G.SAVE.journalSeen = 12; G.SAVE.freeLast = { w: 7 }; G.resetCampaign();
  assert.strictEqual(G.SAVE.journalSeen, 12); assert.deepStrictEqual(G.SAVE.freeLast, { w: 7 });
});

test('Free Mode opens on reaching level 5, offering only horrors and places already met', () => {
  G.resetCampaign();
  assert.strictEqual(G.freeOpen(), false);
  G.levelPassed(4);                                   // now on level 5
  assert.strictEqual(G.freeOpen(), true);
  assert.ok(G.freeTypeOpen('goo') && !G.freeTypeOpen('shoggoth'));
  assert.ok(G.freePlaceOpen('water') && !G.freePlaceOpen('sky'));
  const f = { ...G.FREE_DEFAULT(), preset: 'madman', types: ['deepone', 'goo', 'herald'] };
  assert.strictEqual(G.freeBackdrop(f), 'water');     // matched place falls back to the furthest reached
  assert.strictEqual(G.freeMix(f).herald, undefined); // a Herald not met yet stays out
  G.SAVE.complete = true;
  assert.ok(G.freeTypeOpen('herald') && G.freePlaceOpen('void'));
  G.resetCampaign();
  assert.strictEqual(G.freeOpen(), false);            // a campaign reset seals the door again
});

console.log(`\n${passed} tests passed`);
