// Match-3 engine tests. Run: node tools/test/rules-test.js (from the game folder)
const assert = require('assert');
const G = require('../../www/game.js');
const { W, H, N, WILD, POWER, ORB, CROSS, at } = G;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok', name); };

/** A board with no lines and no moves: a 2x2 tiling of symbols 0-3 (a b a b / c d c d). Place test pieces on top. */
function quiet(seed = 1) {
  const b = new G.Board(G.mulberry32(seed), { empty: true });
  for (let i = 0; i < N; i++) b.cells[i] = b.piece((G.cx(i) % 2) + 2 * (G.cy(i) % 2));
  return b;
}
const put = (b, x, y, s, sp = 0) => { const i = at(x, y); b.cells[i] = b.piece(s, sp); return i; };
const full = b => b.cells.every(p => p);
const clearedAt = ph => new Set(ph.cleared.map(c => c.i));

test('the machine: 5 reels across, 3 down, each 3 wide and 4 tall: a 15 x 12 board', () => {
  assert.strictEqual(W, 15); assert.strictEqual(H, 12); assert.strictEqual(N, 180);
  assert.strictEqual(G.NREELS, 15);
  assert.ok(G.REEL_CELLS.every(c => c.length === 12));
  assert.deepStrictEqual(G.REEL_CELLS[0].slice(0, 4), [at(0, 0), at(1, 0), at(2, 0), at(0, 1)]);
  assert.strictEqual(G.reelOf(at(3, 0)), 1);
  assert.strictEqual(G.reelOf(at(14, 11)), 14);
  assert.strictEqual(G.reelOf(at(0, 4)), 5);
  const b = new G.Board(G.mulberry32(3));
  assert.strictEqual(b.reels.length, 15);
  assert.ok(b.reels.every(r => r.sym >= 0 && r.sym < G.NSYM));
});

test('a dealt board is full, has no lines, and has a move', () => {
  for (let s = 1; s <= 20; s++) {
    const b = new G.Board(G.mulberry32(s));
    assert.ok(full(b));
    assert.strictEqual(b.findRuns().length, 0);
    assert.ok(b.findMove());
  }
});

test('the quiet test board really is stuck', () => {
  const b = quiet();
  assert.strictEqual(b.findRuns().length, 0);
  assert.strictEqual(b.findMove(), null);
});

test('lines work across reel frames, both across and down', () => {
  const b = quiet();
  put(b, 1, 0, 4); put(b, 2, 0, 4); put(b, 3, 0, 4); // x 2|3 is a reel frame
  assert.ok(b.findRuns().some(r => r.t === 4 && r.dir === 'h' && r.cells.length === 3));
  const c = quiet();
  put(c, 6, 2, 5); put(c, 6, 3, 5); put(c, 6, 4, 5); // y 3|4 is a reel frame
  assert.ok(c.findRuns().some(r => r.t === 5 && r.dir === 'v'));
});

test('WILD matches anything; three WILDs match on their own; mismatched sides do not', () => {
  const b = quiet();
  put(b, 0, 0, 5); put(b, 1, 0, WILD); put(b, 2, 0, 5);
  assert.ok(b.findRuns().some(r => r.t === 5));
  const c = quiet();
  // WILDs join any symbol next to them, so a WILD-only line needs orbs (or the edge) as its ends
  put(c, 0, 0, WILD); put(c, 1, 0, WILD); put(c, 2, 0, WILD); put(c, 3, 0, -1, ORB);
  put(c, 0, 1, 2); put(c, 1, 1, 3); put(c, 2, 1, 0); // nothing below lines up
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
  assert.strictEqual(b.swap(at(14, 0), at(15, 0)).ok, false); // off the edge (wraps to the next row)
});

test('a plain match of 3 clears, everything falls, the board refills, no lines are left', () => {
  const b = quiet();
  put(b, 6, 5, 4); put(b, 7, 5, 4); put(b, 8, 4, 4); // move (8,4) down to (8,5)
  const r = b.swap(at(8, 4), at(8, 5));
  assert.ok(r.ok);
  const clear = r.phases[1];
  assert.strictEqual(clear.kind, 'clear');
  assert.ok([at(6, 5), at(7, 5), at(8, 5)].every(i => clearedAt(clear).has(i)));
  assert.deepStrictEqual(clear.reels, [7]); // all three cells sit in reel 7 (middle row, middle reel)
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

test('POWER blasts 3x3 across reel frames and touches every reel it reaches', () => {
  const b = quiet();
  // power at (3,4): the corner of reels 0, 1, 5, 6 is between x 2|3 and y 3|4
  put(b, 3, 4, 5, POWER); put(b, 4, 4, 5); put(b, 5, 5, 5); // (5,5) moves up into (5,4)
  const r = b.swap(at(5, 5), at(5, 4));
  const c = r.phases[1], hit = clearedAt(c);
  for (const [x, y] of [[2, 3], [3, 3], [4, 3], [2, 4], [2, 5], [4, 5]]) assert.ok(hit.has(at(x, y)), 'blast reaches ' + x + ',' + y);
  assert.deepStrictEqual(c.reels, [0, 1, 5, 6]);
  assert.ok(c.effects.some(e => e.kind === 'power'));
});

test('CROSS clears its whole row (15) and column (12), touching each reel it passes', () => {
  const b = quiet();
  put(b, 0, 2, 5, CROSS); put(b, 0, 3, 5); put(b, 1, 4, 5); // (1,4) moves left into (0,4)
  const r = b.swap(at(1, 4), at(0, 4));
  const c = r.phases[1], hit = clearedAt(c);
  for (let x = 0; x < W; x++) assert.ok(hit.has(at(x, 2)), 'row cell ' + x);
  for (let y = 0; y < H; y++) assert.ok(hit.has(at(0, y)), 'column cell ' + y);
  for (const k of [0, 1, 2, 3, 4, 5, 10]) assert.ok(c.reels.includes(k), 'reel ' + k);
});

test('swapping a WILD ORB with a symbol clears every symbol of that kind on the board', () => {
  const b = quiet();
  put(b, 11, 6, -1, ORB);
  const r = b.swap(at(11, 7), at(11, 6));
  const t = r.phases[1].effects[0].s;
  const before = r.phases[1].before, hit = clearedAt(r.phases[1]);
  for (let i = 0; i < N; i++) if (before[i] && before[i].s === t && before[i].sp !== ORB) assert.ok(hit.has(i));
  assert.strictEqual(r.phases[1].combo, 'orb');
});

test('special combos: power+power is 5x5, power+cross is three rows and columns, orb+orb clears all', () => {
  const b = quiet();
  put(b, 7, 5, 1, POWER); put(b, 8, 5, 2, POWER);
  const r = b.swap(at(7, 5), at(8, 5));
  assert.strictEqual(r.phases[1].combo, 'power+power');
  assert.ok(clearedAt(r.phases[1]).has(at(10, 3)));
  const c = quiet();
  put(c, 7, 5, 1, POWER); put(c, 8, 5, 2, CROSS);
  const r2 = c.swap(at(7, 5), at(8, 5));
  assert.strictEqual(r2.phases[1].combo, 'power+cross');
  const h2 = clearedAt(r2.phases[1]);
  for (const y of [4, 5, 6]) assert.ok(h2.has(at(0, y)));
  for (const x of [7, 8, 9]) assert.ok(h2.has(at(x, 11)));
  const d = quiet();
  put(d, 0, 0, -1, ORB); put(d, 1, 0, -1, ORB);
  const r3 = d.swap(at(0, 0), at(1, 0));
  assert.strictEqual(r3.phases[1].cleared.length, N);
  assert.strictEqual(r3.phases[1].reels.length, 15);
});

test('symbols fall straight down and new ones enter at the top', () => {
  const b = quiet();
  const above = b.cells[at(4, 6)];
  b.cells[at(4, 7)] = null; b.cells[at(4, 8)] = null;
  const fall = b.gravity();
  assert.ok(full(b));
  assert.strictEqual(b.cells[at(4, 8)], above);
  for (const m of fall.moves) assert.strictEqual(m.path[0][1], m.path[m.path.length - 1][1], 'no sideways moves');
  const fresh = fall.moves.filter(m => m.path[0][2] < 0);
  assert.strictEqual(fresh.length, 2);
  assert.deepStrictEqual(fresh.map(m => m.path[1][2]).sort(), [0, 1]);
});

test('every column refills after a huge clear', () => {
  for (let s = 1; s <= 5; s++) {
    const b = new G.Board(G.mulberry32(s));
    for (let i = 0; i < N; i++) if (G.mulberry32(s + i)() < 0.6) b.cells[i] = null;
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
  const pi = put(b, 11, 6, 1, POWER);
  const ph = b.shuffle();
  assert.strictEqual(ph.kind, 'shuffle');
  assert.strictEqual(b.cells[pi].sp, POWER);
  assert.strictEqual(b.findRuns().length, 0);
  assert.ok(b.findMove());
});

test('the same seed deals the same game', () => {
  const a = new G.Game(42), b = new G.Game(42);
  assert.deepStrictEqual(a.board.cells.map(p => p && p.s), b.board.cells.map(p => p && p.s));
  assert.deepStrictEqual(a.board.reels, b.board.reels);
  const m = a.board.findMove();
  a.move(m[0], m[1]); b.move(m[0], m[1]);
  assert.strictEqual(a.score, b.score);
});

console.log(`\n${passed} tests passed`);
