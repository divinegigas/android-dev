// Match-3 engine tests. Run: node tools/test/rules-test.js (from the game folder)
const assert = require('assert');
const G = require('../../www/game.js');
const { W, N, WILD, POWER, ORB, CROSS, at, isBlock, BLOCK_AT } = G;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok', name); };

/** A board with no lines and no moves: a 2x2 tiling of symbols 0-3 (a b a b / c d c d). Place test pieces on top. */
function quiet(seed = 1) {
  const b = new G.Board(G.mulberry32(seed), { empty: true });
  for (let i = 0; i < N; i++) if (!isBlock(i)) b.cells[i] = b.piece((G.cx(i) % 2) + 2 * (G.cy(i) % 2));
  return b;
}
const put = (b, x, y, s, sp = 0) => { const i = at(x, y); b.cells[i] = b.piece(s, sp); return i; };
const full = b => { for (let i = 0; i < N; i++) if (!isBlock(i) && !b.cells[i]) return false; return true; };
const clearedAt = ph => new Set(ph.cleared.map(c => c.i));

test('the machine: 18x18, 9 slot blocks of 2x2 in the middle of each 6x6 window', () => {
  assert.strictEqual(N, 324);
  assert.strictEqual(G.BLOCK_CELLS.length, 9);
  assert.strictEqual([...BLOCK_AT].filter(k => k >= 0).length, 36);
  assert.deepStrictEqual(G.BLOCK_CELLS[0], [at(2, 2), at(3, 2), at(2, 3), at(3, 3)]);
  assert.strictEqual(BLOCK_AT[at(14, 15)], 8);
  assert.strictEqual(G.windowOf(at(7, 0)), 1);
});

test('a dealt board is full, has no lines, and has a move', () => {
  for (let s = 1; s <= 20; s++) {
    const b = new G.Board(G.mulberry32(s));
    assert.ok(full(b));
    for (const k of G.BLOCK_CELLS.flat()) assert.strictEqual(b.cells[k], null);
    assert.strictEqual(b.findRuns().length, 0);
    assert.ok(b.findMove());
  }
});

test('the quiet test board really is stuck', () => {
  const b = quiet();
  assert.strictEqual(b.findRuns().length, 0);
  assert.strictEqual(b.findMove(), null);
});

test('lines work across window borders, and slot blocks break them', () => {
  const b = quiet();
  put(b, 4, 0, 4); put(b, 5, 0, 4); put(b, 6, 0, 4); // x 5|6 is a window border
  assert.ok(b.findRuns().some(r => r.t === 4 && r.cells.length === 3));
  const c = quiet();
  put(c, 1, 2, 4); put(c, 4, 2, 4); put(c, 5, 2, 4); // block at x 2-3 between them
  const runs = c.findRuns().filter(r => r.t === 4);
  assert.strictEqual(runs.length, 0);
});

test('WILD matches anything; three WILDs match on their own; mismatched sides do not', () => {
  const b = quiet();
  put(b, 0, 0, 5); put(b, 1, 0, WILD); put(b, 2, 0, 5);
  assert.ok(b.findRuns().some(r => r.t === 5));
  const c = quiet();
  // WILDs join any symbol next to them, so a WILD-only line needs a block and an orb as its ends
  put(c, 2, 4, WILD); put(c, 2, 5, WILD); put(c, 2, 6, WILD); put(c, 2, 7, -1, ORB);
  put(c, 1, 4, 2); put(c, 3, 4, 1); put(c, 1, 5, 3); put(c, 3, 5, 0); put(c, 1, 6, 2); put(c, 3, 6, 1); // sides that don't line up
  assert.ok(c.findRuns().some(r => r.t === WILD && r.cells.length === 3));
  const d = quiet();
  put(d, 6, 0, 4); put(d, 7, 0, WILD); put(d, 8, 0, 5);
  assert.ok(!d.findRuns().some(r => r.cells.includes(at(7, 0))));
});

test('a swap that makes nothing bounces back and changes nothing', () => {
  const b = quiet(), before = b.cells.slice();
  const r = b.swap(at(0, 0), at(1, 0));
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.phases[0].ok, false);
  assert.deepStrictEqual(b.cells, before);
  assert.strictEqual(b.swap(at(0, 0), at(2, 0)).ok, false);   // not neighbours
  assert.strictEqual(b.swap(at(1, 2), at(2, 2)).ok, false);   // into a slot block
});

test('a plain match of 3 clears, everything falls, the board refills, no lines are left', () => {
  const b = quiet();
  put(b, 6, 5, 4); put(b, 7, 5, 4); put(b, 8, 4, 4); // move (8,4) down to (8,5)
  const r = b.swap(at(8, 4), at(8, 5));
  assert.ok(r.ok);
  const clear = r.phases[1];
  assert.strictEqual(clear.kind, 'clear');
  assert.ok([at(6, 5), at(7, 5), at(8, 5)].every(i => clearedAt(clear).has(i)));
  assert.strictEqual(r.phases[2].kind, 'fall');
  assert.ok(full(b));
  assert.strictEqual(b.findRuns().length, 0);
  assert.ok(r.points >= 3 * G.CFG.cellPoints[4]);
});

test('4 in a line makes a POWER symbol where the player moved', () => {
  const b = quiet();
  put(b, 6, 0, 4); put(b, 7, 0, 4); put(b, 9, 0, 4); put(b, 8, 1, 4);
  const r = b.swap(at(8, 1), at(8, 0));
  const c = r.phases[1];
  assert.strictEqual(c.created.length, 1);
  assert.strictEqual(c.created[0].p.sp, POWER);
  assert.strictEqual(c.created[0].i, at(8, 0));
  assert.strictEqual(c.created[0].p.s, 4);
});

test('5 in a line makes a WILD ORB; an L shape makes a CROSS', () => {
  const b = quiet();
  put(b, 6, 0, 5); put(b, 7, 0, 5); put(b, 9, 0, 5); put(b, 10, 0, 5); put(b, 8, 1, 5);
  const r = b.swap(at(8, 1), at(8, 0));
  assert.strictEqual(r.phases[1].created[0].p.sp, ORB);
  const c = quiet();
  // L: (9,0),(10,0),(11,0) across + (11,1),(11,2) down; the last piece arrives at (11,0)
  put(c, 9, 0, 5); put(c, 10, 0, 5); put(c, 12, 0, 5); put(c, 11, 1, 5); put(c, 11, 2, 5);
  const r2 = c.swap(at(12, 0), at(11, 0));
  const made = r2.phases[1].created[0];
  assert.strictEqual(made.p.sp, CROSS);
  assert.strictEqual(made.i, at(11, 0));
});

test('POWER blasts 3x3 across a window border and touches the slot block it hits', () => {
  const b = quiet();
  // power at (4,4): its 3x3 reaches the block cell (3,3) of block 0
  put(b, 4, 4, 5, POWER); put(b, 5, 4, 5); put(b, 6, 5, 5); // (6,5) moves up into (6,4)
  const r = b.swap(at(6, 5), at(6, 4));
  const c = r.phases[1];
  const hit = clearedAt(c);
  for (const [x, y] of [[5, 5], [4, 5], [3, 5], [3, 4], [5, 3]]) assert.ok(hit.has(at(x, y)), 'blast reaches ' + x + ',' + y);
  assert.ok(!hit.has(at(3, 3)));      // block cells are never cleared
  assert.ok(c.blocks.includes(0));    // ...but the block is touched (re-spin in step 3)
  assert.ok(c.effects.some(e => e.kind === 'power'));
});

test('CROSS clears its whole row and column, skipping slot blocks but touching each one it passes', () => {
  const b = quiet();
  put(b, 0, 2, 5, CROSS); put(b, 0, 3, 5); put(b, 1, 4, 5); // (1,4) moves left into (0,4)
  const r = b.swap(at(1, 4), at(0, 4));
  const c = r.phases[1], hit = clearedAt(c);
  for (let x = 0; x < 18; x++) if (!isBlock(at(x, 2))) assert.ok(hit.has(at(x, 2)), 'row cell ' + x);
  for (let y = 0; y < 18; y++) assert.ok(hit.has(at(0, y)), 'column cell ' + y);
  assert.deepStrictEqual(c.blocks.filter(k => k < 3), [0, 1, 2]); // the row passes through all three top blocks
});

test('swapping a WILD ORB with a symbol clears every symbol of that kind on the board', () => {
  const b = quiet();
  put(b, 11, 11, -1, ORB);
  const r = b.swap(at(11, 12), at(11, 11)); // (11,12) holds symbol 1 in the quiet board
  const t = r.phases[1].effects[0].s;
  const before = r.phases[1].before, hit = clearedAt(r.phases[1]);
  for (let i = 0; i < N; i++) if (before[i] && before[i].s === t && before[i].sp !== ORB) assert.ok(hit.has(i));
  assert.strictEqual(r.phases[1].combo, 'orb');
});

test('special combos: power+power is 5x5, power+cross is three rows and columns, orb+orb clears all', () => {
  const b = quiet();
  put(b, 9, 7, 1, POWER); put(b, 10, 7, 2, POWER);
  const r = b.swap(at(9, 7), at(10, 7));
  assert.strictEqual(r.phases[1].combo, 'power+power');
  assert.ok(clearedAt(r.phases[1]).has(at(12, 5)));
  const c = quiet();
  put(c, 9, 7, 1, POWER); put(c, 10, 7, 2, CROSS);
  const r2 = c.swap(at(9, 7), at(10, 7));
  assert.strictEqual(r2.phases[1].combo, 'power+cross');
  const h2 = clearedAt(r2.phases[1]);
  for (const y of [6, 7, 8]) assert.ok(h2.has(at(0, y)));
  for (const x of [9, 10, 11]) assert.ok(h2.has(at(x, 17)));
  const d = quiet();
  put(d, 0, 0, -1, ORB); put(d, 1, 0, -1, ORB);
  const r3 = d.swap(at(0, 0), at(1, 0));
  assert.strictEqual(r3.phases[1].cleared.length, 288);
  assert.deepStrictEqual(r3.phases[1].blocks, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test('symbols slide diagonally around a slot block to fill the cells under it', () => {
  const b = quiet();
  b.cells[at(2, 4)] = null; b.cells[at(3, 4)] = null;
  const fall = b.gravity();
  assert.ok(full(b));
  const diag = fall.moves.filter(m => m.path.some((s, k) => k > 0 && s[1] !== m.path[k - 1][1]));
  assert.ok(diag.length >= 2, 'two pieces slid in diagonally');
  for (const m of diag) {
    const first = m.path[0];
    assert.ok(first[1] === 1 || first[1] === 4, 'they came from beside the block (x 1 or 4)');
  }
  // new symbols entered at the top of the machine
  assert.ok(fall.moves.some(m => m.path[0][2] === -1));
});

test('every column refills after a huge clear, including under blocks', () => {
  for (let s = 1; s <= 5; s++) {
    const b = new G.Board(G.mulberry32(s));
    for (let i = 0; i < N; i++) if (!isBlock(i) && G.mulberry32(s + i)() < 0.6) b.cells[i] = null;
    b.gravity();
    assert.ok(full(b));
  }
});

test('cascades raise the chain number, and the multiplier grows the score', () => {
  let best = 0;
  for (let s = 1; s <= 60; s++) {
    const g = new G.Game(s);
    for (let k = 0; k < 15; k++) {
      const mv = g.board.findMove(); if (!mv) break;
      const r = g.move(mv[0], mv[1]);
      const chains = r.phases.filter(p => p.kind === 'clear').map(p => p.chain);
      chains.forEach((c, n) => assert.strictEqual(c, n + 1));
      best = Math.max(best, r.chain);
      assert.ok(full(g.board));
      assert.strictEqual(g.board.findRuns().length, 0);
      assert.ok(g.board.findMove(), 'a stuck board is shuffled');
    }
  }
  assert.ok(best >= 2, 'some cascade happened');
});

test('a stuck board shuffles: specials stay, no lines, and a move exists', () => {
  const b = quiet();
  const pi = put(b, 11, 11, 1, POWER);
  const ph = b.shuffle();
  assert.strictEqual(ph.kind, 'shuffle');
  assert.strictEqual(b.cells[pi].sp, POWER);
  assert.strictEqual(b.findRuns().length, 0);
  assert.ok(b.findMove());
});

test('the same seed deals the same game', () => {
  const a = new G.Game(42), b = new G.Game(42);
  assert.deepStrictEqual(a.board.cells.map(p => p && p.s), b.board.cells.map(p => p && p.s));
  const m = a.board.findMove();
  a.move(m[0], m[1]); b.move(m[0], m[1]);
  assert.strictEqual(a.score, b.score);
});

console.log(`\n${passed} tests passed`);
