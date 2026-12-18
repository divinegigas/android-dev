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

test('the machine: 5 reels across, 3 down, each 2 wide and 3 tall: a 10 x 9 board; 7 symbols + WILD + SCATTER', () => {
  assert.strictEqual(W, 10); assert.strictEqual(H, 9); assert.strictEqual(N, 90);
  assert.strictEqual(G.NREELS, 15);
  assert.ok(G.REEL_CELLS.every(c => c.length === 6));
  assert.deepStrictEqual(G.REEL_CELLS[0].slice(0, 3), [at(0, 0), at(1, 0), at(0, 1)]);
  assert.strictEqual(G.reelOf(at(2, 0)), 1);
  assert.strictEqual(G.reelOf(at(9, 8)), 14);
  assert.strictEqual(G.reelOf(at(0, 3)), 5);
  assert.strictEqual(G.NREG, 7); assert.strictEqual(G.WILD, 7); assert.strictEqual(G.SCATTER, 8);
  for (const k of ['cellOdds', 'reelOdds', 'cellPoints']) assert.strictEqual(G.CFG[k].length, G.NSYM, k);
  assert.strictEqual(G.CFG.pays.length, G.NREG + 1);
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
  put(b, 1, 0, 4); put(b, 2, 0, 4); put(b, 3, 0, 4); // x 1|2 is a reel frame
  assert.ok(b.findRuns().some(r => r.t === 4 && r.dir === 'h' && r.cells.length === 3));
  const c = quiet();
  put(c, 6, 1, 5); put(c, 6, 2, 5); put(c, 6, 3, 5); // y 2|3 is a reel frame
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
  assert.strictEqual(b.swap(at(9, 0), at(10, 0)).ok, false);  // off the edge (wraps to the next row)
});

test('a plain match of 3 clears, everything falls, the board refills, no lines are left', () => {
  const b = quiet();
  put(b, 4, 3, 4); put(b, 4, 4, 4); put(b, 5, 5, 4); // move (5,5) left to (4,5)
  const r = b.swap(at(5, 5), at(4, 5));
  assert.ok(r.ok);
  const clear = r.phases[1];
  assert.strictEqual(clear.kind, 'clear');
  assert.ok([at(4, 3), at(4, 4), at(4, 5)].every(i => clearedAt(clear).has(i)));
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
  put(b, 4, 0, 5); put(b, 5, 0, 5); put(b, 7, 0, 5); put(b, 8, 0, 5); put(b, 6, 1, 5);
  const r = b.swap(at(6, 1), at(6, 0));
  assert.strictEqual(r.phases[1].created[0].p.sp, ORB);
  const c = quiet();
  // L: (4,0),(5,0),(6,0) across + (6,1),(6,2) down; the last piece arrives at (6,0)
  put(c, 4, 0, 5); put(c, 5, 0, 5); put(c, 7, 0, 5); put(c, 6, 1, 5); put(c, 6, 2, 5);
  const r2 = c.swap(at(7, 0), at(6, 0));
  const made = r2.phases[1].created[0];
  assert.strictEqual(made.p.sp, CROSS);
  assert.strictEqual(made.i, at(6, 0));
});

test('POWER blasts 3x3 across reel frames and touches every reel it reaches', () => {
  const b = quiet();
  // power at (2,3): the corner of reels 0, 1, 5, 6 is between x 1|2 and y 2|3
  put(b, 2, 3, 5, POWER); put(b, 3, 3, 5); put(b, 4, 4, 5); // (4,4) moves up into (4,3)
  const r = b.swap(at(4, 4), at(4, 3));
  const c = r.phases[1], hit = clearedAt(c);
  for (const [x, y] of [[1, 2], [2, 2], [3, 2], [1, 3], [1, 4], [3, 4]]) assert.ok(hit.has(at(x, y)), 'blast reaches ' + x + ',' + y);
  assert.deepStrictEqual(c.reels, [0, 1, 5, 6, 7]); // (4,3), the end of the match, is in reel 7
  assert.ok(c.effects.some(e => e.kind === 'power'));
});

test('CROSS clears its whole row (10) and column (9), touching each reel it passes', () => {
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
  put(b, 7, 6, -1, ORB);
  const r = b.swap(at(7, 7), at(7, 6));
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
  assert.ok(clearedAt(r.phases[1]).has(at(6, 3)) && clearedAt(r.phases[1]).has(at(9, 7)));
  const c = quiet();
  put(c, 7, 5, 1, POWER); put(c, 8, 5, 2, CROSS);
  const r2 = c.swap(at(7, 5), at(8, 5));
  assert.strictEqual(r2.phases[1].combo, 'power+cross');
  const h2 = clearedAt(r2.phases[1]);
  for (const y of [4, 5, 6]) assert.ok(h2.has(at(0, y)));
  for (const x of [7, 8, 9]) assert.ok(h2.has(at(x, 8)));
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
    const g = new G.Game(s); g.spin();
    for (let k = 0; k < 15; k++) {
      const mv = g.board.findMove(); if (!mv) break;
      const r = g.move(mv[0], mv[1]);
      if (g.stuck) break;
      const chains = r.phases.filter(p => p.kind === 'clear').map(p => p.chain);
      chains.forEach((c, n) => assert.strictEqual(c, n + 1));
      best = Math.max(best, r.chain);
      assert.ok(full(g.board));
      assert.strictEqual(g.board.findRuns().length, 0);
      assert.ok(g.board.findMove(), 'only a stuck game has no move');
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
  a.spin(); b.spin();
  const m = a.board.findMove();
  a.move(m[0], m[1]); b.move(m[0], m[1]);
  assert.strictEqual(a.score, b.score);
});

// ---------------------------------------------------------------- the slot layer
const { REELS_X, SCATTER: SC } = G;
/** A game whose reels are set by hand: rows of 5 symbols, top to bottom. */
function slotGame(rows, seed = 5) {
  const g = new G.Game(seed);
  rows.flat().forEach((s, k) => Object.assign(g.board.reels[k], { sym: s, meter: 0, charge: 0, locked: false, wild: false }));
  g.paid = {}; g.lastScatter = 0;
  return g;
}
const R = (k) => k; // readability: reel index = row * 5 + column

test('a new game starts with no line already standing', () => {
  for (let s = 1; s <= 30; s++) assert.strictEqual(new G.Game(s).evalLines().length, 0);
});

test('paylines: 3, 4, 5 in a row from the left pay by symbol; WILD substitutes; scatters do not pay', () => {
  const g = slotGame([[0, 1, 2, 3, 4], [5, 5, 5, 1, 2], [3, 3, 0, 1, 2]]);
  const w = g.evalLines();
  const mid = w.find(x => x.line === 0);
  assert.ok(mid && mid.sym === 5 && mid.count === 3 && mid.pay === G.CFG.pays[5][0]);
  assert.deepStrictEqual(mid.reels, [5, 6, 7]);
  const g2 = slotGame([[0, 1, 2, 3, 4], [4, G.WILD, 4, 4, 1], [3, 3, 0, 1, 2]]);
  const m2 = g2.evalLines().find(x => x.line === 0);
  assert.strictEqual(m2.count, 4); assert.strictEqual(m2.sym, 4);
  const g3 = slotGame([[0, 1, 2, 3, 4], [G.WILD, G.WILD, G.WILD, 0, 1], [3, 3, 0, 1, 2]]);
  const m3 = g3.evalLines().find(x => x.line === 0);
  assert.strictEqual(m3.sym, G.WILD); // 3 WILDs pay more than 4 scarabs
  const g4 = slotGame([[0, 1, 2, 3, 4], [SC, SC, SC, 0, 1], [3, 3, 0, 1, 2]]);
  assert.ok(!g4.evalLines().some(x => x.line === 0));
  // a gap breaks the line: 2 in a row, then something else
  const g5 = slotGame([[0, 1, 2, 3, 4], [2, 2, 3, 2, 2], [3, 3, 0, 1, 2]]);
  assert.ok(!g5.evalLines().some(x => x.line === 0));
  assert.ok(g5.nearMisses().some(n => n.line === 0 && n.need === 7 && n.sym === 2));
});

test('the V line and the others follow their rows', () => {
  // line 3 is [0,1,2,1,0]: top-left, middle, bottom, middle, top-right
  const g = slotGame([[3, 0, 1, 2, 3], [0, 3, 2, 3, 4], [1, 2, 3, 4, 5]]);
  const v = g.evalLines().find(x => x.line === 3);
  assert.ok(v && v.count === 5 && v.sym === 3);
  assert.deepStrictEqual(v.reels, [0, 6, 12, 8, 4]);
});

test('a line is paid once; it pays again only if it breaks and forms again, or gets better', () => {
  const g = slotGame([[0, 1, 2, 3, 4], [5, 5, 5, 1, 2], [3, 3, 0, 1, 2]]);
  assert.strictEqual(g.payLines().length, 1);
  assert.strictEqual(g.payLines().length, 0);
  g.board.reels[8].sym = 5; // 4 in a row now
  const better = g.payLines();
  assert.strictEqual(better.length, 1); assert.strictEqual(better[0].count, 4);
  g.board.reels[6].sym = 0; g.payLines();                  // broken
  g.board.reels[6].sym = 5; assert.strictEqual(g.payLines().length, 1); // formed again
});

test('clearing symbols in a reel fills its meter; a full meter mini re-spins that reel', () => {
  const g = new G.Game(9);
  const k = 7, ph = { groups: [], before: g.board.cells.slice(), cleared: G.REEL_CELLS[k].slice(0, 4).map(i => ({ i })) };
  let ev = g.afterClear(ph);
  assert.strictEqual(g.board.reels[k].meter, 4);
  assert.strictEqual(ev.respins.length, 0);
  ev = g.afterClear({ groups: [], before: ph.before, cleared: G.REEL_CELLS[k].slice(4, 6).map(i => ({ i })) });
  assert.strictEqual(ev.respins.length, 1);
  assert.strictEqual(ev.respins[0].k, k);
  assert.strictEqual(g.board.reels[k].meter, 0);
  assert.strictEqual(ev.after[k].sym, g.board.reels[k].sym);
});

test('a mini re-spin that completes a line pays it', () => {
  // middle row 2,2,_,_,_ : re-spin reel 7 until it lands a 2 (or a WILD)
  for (let seed = 1; seed < 200; seed++) {
    const g = slotGame([[0, 1, 3, 4, 0], [2, 2, 0, 5, 1], [4, 3, 1, 0, 5]], seed);
    g.board.reels[7].meter = G.CFG.respinMeter - 1;
    const ev = g.afterClear({ groups: [], before: g.board.cells.slice(), cleared: [{ i: G.REEL_CELLS[7][0] }] });
    const to = ev.respins[0].to;
    if (to === 2 || to === G.WILD) {
      assert.ok(ev.wins.some(w => w.line === 0));
      assert.ok(ev.points >= G.CFG.pays[2][0]);
      return;
    }
  }
  assert.fail('never landed');
});

test('three matches of a reel\'s own symbol inside it lock the reel; locked reels hold through a full spin, then unlock', () => {
  const g = new G.Game(11);
  const k = 3; g.board.reels[k].sym = 4;
  const group = { t: 4, cells: G.REEL_CELLS[k].slice(0, 3) };
  for (let n = 1; n <= 3; n++) {
    const ev = g.afterClear({ groups: [group], before: g.board.cells.slice(), cleared: [] });
    if (n < 3) assert.strictEqual(g.board.reels[k].charge, n);
    else assert.deepStrictEqual(ev.locks, [k]);
  }
  assert.ok(g.board.reels[k].locked);
  // a locked reel ignores its meter
  g.afterClear({ groups: [], before: g.board.cells.slice(), cleared: G.REEL_CELLS[k].map(i => ({ i })) });
  assert.strictEqual(g.board.reels[k].sym, 4);
  const r = g.spin();
  const sp = r.phases[0].reels[k];
  assert.ok(sp.held); assert.strictEqual(sp.to, 4);
  assert.strictEqual(g.board.reels[k].locked, false);
});

test('matching a WILD symbol turns its reel WILD until the next full spin', () => {
  const g = new G.Game(13);
  const i = G.REEL_CELLS[2][5], before = g.board.cells.slice();
  before[i] = { id: 999, s: G.WILD, sp: 0 };
  const ev = g.afterClear({ groups: [{ t: 1, cells: [i] }], before, cleared: [{ i }] });
  assert.deepStrictEqual(ev.wilds, [2]);
  assert.strictEqual(g.effSym(2), G.WILD);
  g.spin();
  assert.strictEqual(g.board.reels[2].wild, false);
});

test('3 / 4 / 5 SCATTER reels give free spins (CFG.freeSpinsFor); free spin wins pay double; no re-trigger', () => {
  const FS = G.CFG.freeSpinsFor;
  const g = slotGame([[SC, 0, SC, 1, 2], [3, SC, 4, 5, 0], [1, 2, 3, 4, 5]]);
  const sc = g.checkScatter();
  assert.strictEqual(sc.count, 3); assert.strictEqual(sc.award, FS[3]); assert.strictEqual(g.freeSpins, FS[3]);
  assert.strictEqual(g.checkScatter(), null); // not twice for the same scatters
  g.board.reels[14].sym = SC;
  assert.strictEqual(g.checkScatter().award, FS[4] - FS[3]); // topped up
  assert.strictEqual(g.freeSpins, FS[4]);
  const g5 = slotGame([[SC, SC, SC, SC, SC], [0, 1, 2, 3, 4], [1, 2, 3, 4, 5]]);
  assert.strictEqual(g5.checkScatter().award, FS[5]);
  // while playing a free spin, scatters don't give more free spins
  const r5 = slotGame([[SC, SC, SC, 0, 1], [0, 1, 2, 3, 4], [1, 2, 3, 4, 5]]); r5.spinFree = true;
  assert.strictEqual(r5.checkScatter(), null); assert.strictEqual(r5.freeSpins, 0);
  // during a free spin run, line wins are multiplied by the run multiplier
  const f = slotGame([[0, 1, 2, 3, 4], [5, 5, 5, 1, 2], [3, 3, 0, 1, 2]]);
  f.spinFree = true; f.runMult = 3;
  assert.strictEqual(f.payLines().find(x => x.line === 0).pay, G.CFG.pays[5][0] * 3);
});

test('RISING SUN: a whole reel column of Ra sun disks pays once, and again only after it breaks', () => {
  const W7 = G.WILD;
  const g = slotGame([[0, W7, 2, 3, 4], [5, W7, 0, 1, 2], [3, W7, 0, 1, 2]]);
  const sun = g.risingSuns();
  assert.deepStrictEqual(sun.cols, [1]); assert.strictEqual(sun.points, G.CFG.risingSunPoints);
  assert.strictEqual(g.risingSuns().cols.length, 0, 'not twice');
  g.board.reels[6].sym = 3; assert.strictEqual(g.risingSuns().cols.length, 0);
  g.board.reels[6].wild = true; assert.deepStrictEqual(g.risingSuns().cols, [1], 'a reel turned WILD counts');
  // in a free spin run it is multiplied
  const f = slotGame([[W7, 1, 2, 3, 4], [W7, 0, 0, 1, 2], [W7, 3, 0, 1, 2]]); f.spinFree = true; f.runMult = 3;
  assert.strictEqual(f.risingSuns().points, G.CFG.risingSunPoints * 3);
});

test('tables unlock: Olympus 20,000 in Egypt, Asgard 30,000 on Olympus, China 40,000 in Asgard, Japan 50,000 in China', () => {
  const { newlyUnlocked: fresh } = G, open = (id, bests) => G.tableUnlocked(id, bests, false);   // the real locks, test switch off
  assert.ok(open('egypt', {}));
  assert.ok(!open('olympus', { egypt: 19999 })); assert.ok(open('olympus', { egypt: 20000 }));
  assert.ok(!open('asgard', { egypt: 99999, olympus: 29999 })); assert.ok(open('asgard', { olympus: 30000 }));
  assert.deepStrictEqual(fresh('egypt', 15000, 21000), ['olympus']);
  assert.deepStrictEqual(fresh('egypt', 25000, 40000), [], 'already open');
  assert.deepStrictEqual(fresh('olympus', 0, 30500), ['asgard']);
  assert.deepStrictEqual(fresh('asgard', 0, 41000), ['china']);
  assert.ok(!open('china', { asgard: 39999 })); assert.ok(open('china', { asgard: 40000 }));
  assert.ok(!open('japan', { asgard: 99999, china: 49999 })); assert.ok(open('japan', { china: 50000 }));
  assert.deepStrictEqual(fresh('china', 10000, 50000), ['japan']);
  assert.deepStrictEqual(fresh('japan', 0, 999999), []);
});

test('test switch: TEST_ALL_TABLES opens every table, and turning it off puts the normal locks back', () => {
  assert.strictEqual(typeof G.TEST_ALL_TABLES, 'boolean');
  for (const id of G.TABLE_IDS) assert.ok(G.tableUnlocked(id, {}, true), id + ' open in test mode');
  assert.ok(!G.tableUnlocked('japan', {}, false), 'locked again with the switch off');
  assert.strictEqual(G.tableUnlocked('japan', {}), G.TEST_ALL_TABLES || false, 'the default follows the switch');
});

test('secret table: Atlantis stays hidden until every other table has a best of 100,000 or more', () => {
  const open = b => G.tableUnlocked('atlantis', b, false), all = v => Object.fromEntries(G.MAIN_TABLES.map(t => [t, v]));
  assert.deepStrictEqual(G.MAIN_TABLES, ['egypt', 'olympus', 'asgard', 'china', 'japan']);
  assert.ok(!open({}));
  assert.ok(!open(Object.assign(all(250000), { japan: 99999 })), 'one table short');
  assert.ok(open(all(100000)), 'exactly 100,000 everywhere');
  assert.ok(open(Object.assign(all(100000), { egypt: 400000 })), 'bigger scores are fine');
  // the game over that crosses the last mark reports it; one that was already open, or still short, does not
  const bests = Object.assign(all(120000), { china: 90000 });
  assert.deepStrictEqual(G.newlyUnlocked('china', 90000, 101000, bests), ['atlantis']);
  assert.deepStrictEqual(G.newlyUnlocked('china', 90000, 99000, bests), []);
  assert.deepStrictEqual(G.newlyUnlocked('china', 120000, 130000, all(120000)), [], 'already open');
  assert.deepStrictEqual(G.newlyUnlocked('egypt', 0, 25000, {}), ['olympus'], 'normal unlocks unchanged');
  assert.deepStrictEqual(G.newlyUnlocked('atlantis', 0, 999999, all(200000)), []);
  const g = new G.Game(5, 'atlantis'); g.spin(); assert.ok(g.spins === 1 && g.board.cells.every(Boolean), 'a game plays at Atlantis');
});

test('FREE SPIN RUN: won free spins play back to back, keep the board, drop specials and grow the multiplier', () => {
  let sawWin = false;
  for (let s = 1; s <= 30; s++) {
    const g = new G.Game(700 + s); g.spin(); g.stuck = false;
    const ids = g.board.cells.map(p => p.id), moves = g.movesLeft;
    g.freeSpins = 4;
    const run = g.freeRun();
    assert.strictEqual(g.freeSpins, 0); assert.ok(!g.spinFree);
    assert.strictEqual(run.run.spins, 4);
    assert.strictEqual(run.phases.filter(p => p.kind === 'spin').length, 4);
    assert.strictEqual(g.movesLeft, moves, 'a run does not change your moves');
    const gifts = run.phases.filter(p => p.kind === 'gift');
    assert.ok(run.run.specials >= 4, 'every free spin drops at least one special');
    // the board was not re-dealt: every cell is the same piece, or the special that replaced it
    const turned = new Set(gifts.flatMap(p => p.transforms.map(t => t.i)));
    g.board.cells.forEach((p, i) => { if (!turned.has(i)) assert.strictEqual(p.id, ids[i]); else assert.ok(p.sp); });
    const winners = run.phases.filter(p => p.kind === 'reels' && p.wins.length).length;
    assert.strictEqual(run.run.mult, G.CFG.freeSpinMult + winners * G.CFG.runMultStep);
    if (winners) sawWin = true;
  }
  assert.ok(sawWin);
  // a spin that starts with free spins in hand plays them all
  const h = new G.Game(5); h.freeSpins = 3; const r = h.spin();
  assert.strictEqual(h.freeSpins, 0); assert.strictEqual(r.run.spins, 2);
});

test('a full spin re-deals the board, pays its lines, and marks teasing columns', () => {
  let sawWin = false, sawTease = false;
  for (let s = 1; s <= 80; s++) {
    const g = new G.Game(s), before = g.board.cells.slice();
    const r = g.spin();
    assert.strictEqual(r.phases[0].kind, 'spin');
    assert.notDeepStrictEqual(g.board.cells.map(p => p.id), before.map(p => p.id));
    assert.strictEqual(g.board.findRuns().length, 0);
    const p1 = r.phases[1], paid = p1 && p1.kind === 'reels' && !p1.run ? p1.wins.reduce((t, w) => t + w.pay, 0) + (p1.sunPoints || 0) : 0;
    assert.strictEqual(r.points, paid); assert.strictEqual(g.score, paid + (r.run ? r.run.total : 0)); // (+ a free spin run it won)
    if (r.points) sawWin = true;
    if (r.phases[0].tease.some(x => x)) sawTease = true;
  }
  assert.ok(sawWin && sawTease);
});

test('moves on the board run the slot layer: every clear updates meters', () => {
  const g = new G.Game(21);
  let respins = 0;
  for (let k = 0; k < 60; k++) {
    g.movesLeft = 99; if (g.stuck) { g.board.shuffle(); g.stuck = false; }
    const m = g.board.findMove(); const r = g.move(m[0], m[1]);
    const kinds = r.phases.map(p => p.kind);
    kinds.forEach((kd, n) => { if (kd === 'clear') assert.strictEqual(kinds[n + 1], 'reels'); });
    for (const p of r.phases) if (p.kind === 'reels') respins += p.respins.length;
  }
  assert.ok(respins > 0, 'some reel re-spun');
});

// ---------------------------------------------------------------- the game loop
test('a game starts with 3 spins and no moves: you must SPIN first; a spin gives 15 moves', () => {
  const g = new G.Game(3);
  assert.strictEqual(g.spinsLeft, G.CFG.startSpins); assert.strictEqual(g.movesLeft, 0);
  const m = g.board.findMove();
  assert.ok(g.move(m[0], m[1]).refused, 'no moves before the first spin');
  g.spin();
  assert.strictEqual(g.spinsLeft, G.CFG.startSpins - 1); assert.strictEqual(g.movesLeft, g.movesGiven);
  const given = g.movesGiven, m2 = g.board.findMove(), r = g.move(m2[0], m2[1]);
  assert.ok(r.ok);
  assert.strictEqual(g.movesLeft, given - 1 + r.bonusMoves);
  g.spin(); // spinning early throws the rest of the moves away
  assert.strictEqual(g.movesLeft, g.movesGiven);
  // the spin decides the moves: base + every reel's symbol moves, never below movesMin; the spin phase says how
  const h = new G.Game(11); let lo = 99, hi = 0;
  for (let k = 0; k < 400; k++) {
    h.spinsLeft = 5; const ph = h.spin().phases[0], want = G.CFG.movesBase + ph.reelsAfter.reduce((a, r) => a + G.CFG.reelMoves[r.sym], 0);
    assert.strictEqual(h.movesLeft, Math.max(G.CFG.movesMin, want));
    assert.strictEqual(ph.moves.total, h.movesLeft); assert.strictEqual(ph.moves.base + ph.moves.per.reduce((a, v) => a + v, 0) + ph.moves.topUp, h.movesLeft);
    lo = Math.min(lo, h.movesLeft); hi = Math.max(hi, h.movesLeft);
  }
  assert.ok(lo >= G.CFG.movesMin && hi > lo + 6, 'spins give different numbers of moves: ' + lo + '..' + hi);
  assert.strictEqual(G.CFG.reelMoves.length, G.NSYM);
});

test('free spins in hand are all played before a regular spin is used', () => {
  const g = new G.Game(4); g.freeSpins = 2;
  g.spin(); assert.strictEqual(g.freeSpins, 0); assert.strictEqual(g.spinsLeft, G.CFG.startSpins);
  assert.ok(!g.spinFree);
  g.spin(); assert.strictEqual(g.freeSpins, 0); assert.strictEqual(g.spinsLeft, G.CFG.startSpins - 1);
  assert.ok(!g.spinFree);
});

test('making a special gives a bonus move; match points fill the spin meter and a full meter gives +1 SPIN', () => {
  const g = new G.Game(5); g.spin();
  const b = g.board;
  // 4 in a row -> POWER: + bonusSpecial
  let tries = 0, r;
  do {
    const s = new G.Game(100 + tries); s.spin();
    const mv = s.board.allMoves().find(m => { const c = new G.Board(G.mulberry32(1), { empty: true }); c.cells = s.board.cells.slice(); return c.swap(m[0], m[1]).phases.some(p => p.created && p.created.length); });
    if (mv) { const left = s.movesLeft; r = s.move(mv[0], mv[1]); assert.ok(r.bonusMoves >= G.CFG.bonusSpecial); assert.strictEqual(s.movesLeft, left - 1 + r.bonusMoves); }
  } while (!r && ++tries < 50);
  assert.ok(r, 'found a special-making move');
  // the meter
  g.meter = g.meterTarget - 1;
  const spins = g.spinsLeft, target = g.meterTarget, m = b.findMove(), r2 = g.move(m[0], m[1]);
  assert.strictEqual(r2.spinsEarned, 1); assert.strictEqual(g.spinsLeft, spins + 1);
  assert.ok(g.meterTarget > target, 'the next fill is bigger');
  assert.ok(g.meter < g.meterTarget);
});

test('a stuck board asks for a spin; out of moves and spins is game over', () => {
  const g = new G.Game(6); g.spin();
  // stuck: a quiet board after a move
  const mv = g.board.findMove();
  g.move(mv[0], mv[1]);
  const q = quiet(); g.board.cells = q.cells; g.stuck = !g.board.findMove(); g.checkOver();
  assert.ok(g.stuck && !g.over, 'stuck with spins left: not over');
  assert.ok(g.move(0, 1).refused);
  g.spin(); assert.ok(!g.stuck && g.movesLeft === g.movesGiven && g.movesLeft >= G.CFG.movesMin);
  // out of spins: using the last moves ends the game
  g.spinsLeft = 0; g.freeSpins = 0; g.movesLeft = 1;
  const m = g.board.findMove(), r = g.move(m[0], m[1]);
  if (r.bonusMoves || r.spinsEarned || g.freeSpins) { g.movesLeft = 0; g.spinsLeft = 0; g.freeSpins = 0; g.checkOver(); }
  assert.ok(g.over); assert.ok(!g.canSpin()); assert.ok(g.move(0, 1).refused);
});

test('a whole game ends: play every move and every spin', () => {
  for (let s = 1; s <= 20; s++) {
    const g = new G.Game(s); let guard = 0;
    while (!g.over && guard++ < 2000) {
      if (g.canMove()) { const m = g.board.findMove(); g.move(m[0], m[1]); }
      else g.spin();
    }
    assert.ok(g.over, 'game ' + s + ' ended');
    assert.ok(g.score > 0);
  }
});

test('a game in progress saves and loads exactly', () => {
  const g = new G.Game(9); g.spin();
  for (let k = 0; k < 5; k++) { const m = g.board.findMove(); if (!m || !g.canMove()) break; g.move(m[0], m[1]); }
  g.board.reels[3].locked = true; g.freeSpins = 2;
  const o = JSON.parse(JSON.stringify(g.toSave())), h = G.Game.load(o);
  for (const k of ['score', 'moves', 'spinsLeft', 'movesLeft', 'meter', 'meterTarget', 'freeSpins', 'biggestWin', 'stuck', 'over', 'jackpot', 'jackpotTarget', 'jackpots'])
    assert.deepStrictEqual(h[k], g[k], k);
  assert.deepStrictEqual(h.board.cells.map(p => [p.s, p.sp]), g.board.cells.map(p => [p.s, p.sp]));
  assert.deepStrictEqual(h.board.reels, g.board.reels);
  assert.deepStrictEqual(h.paid, g.paid);
  assert.strictEqual(G.Game.load({ cells: [1] }), null);
  const m = h.board.findMove(); assert.ok(h.move(m[0], m[1]).ok, 'the loaded game plays on');
});

// ---------------------------------------------------------------- the Treasure of Ra, REEL FRENZY, big wins
test('specials you make fill the Treasure of Ra; when it fills, pieces on the board turn into specials', () => {
  const g = new G.Game(31); g.spin();
  const jp = g.payJackpot.call(Object.assign(g, { jackpot: g.jackpotTarget }));
  assert.strictEqual(jp.kind, 'jackpot');
  assert.strictEqual(jp.transforms.length, G.CFG.jackpotGives.length);
  jp.transforms.forEach((t, k) => { assert.strictEqual(g.board.cells[t.i], t.p); assert.strictEqual(t.p.sp, G.CFG.jackpotGives[k]); assert.ok(!t.from.sp); });
  assert.strictEqual(new Set(jp.transforms.map(t => t.i)).size, jp.transforms.length);
  assert.strictEqual(g.board.findRuns().length, 0, 'turning pieces into specials makes no lines');
  assert.ok(g.jackpotTarget > G.CFG.jackpotStart); assert.strictEqual(jp.points, G.CFG.jackpotPoints);
  // through real moves: a move that makes a special adds its worth; a full jackpot comes back as the last phase
  let seen = false;
  for (let s = 1; s < 80 && !seen; s++) {
    const h = new G.Game(s); h.spin(); h.jackpot = h.jackpotTarget - 1;
    for (let k = 0; k < 40 && !seen && h.canMove(); k++) {
      const m = h.board.findMove(), from = h.jackpot, r = h.move(m[0], m[1]);
      const made = r.phases.reduce((n, ph) => n + (ph.created ? ph.created.length : 0), 0);
      if (made) { assert.ok(r.jackpot, 'filled'); assert.ok(r.phases.includes(r.jackpot)); assert.ok(r.run && r.run.spins === G.CFG.jackpotFreeSpins, 'its free spins run straight after'); assert.strictEqual(r.phases[r.phases.indexOf(r.jackpot) + 1].kind, 'spin'); seen = true; }
      else assert.strictEqual(h.jackpot, from);
      h.movesLeft = 15;
    }
  }
  assert.ok(seen);
});

test('one move that re-spins ' + G.CFG.frenzyAt + '+ reels is a REEL FRENZY with a bonus; big moves get a win tier', () => {
  let seen = false;
  for (let s = 1; s < 300 && !seen; s++) {
    const g = new G.Game(s); g.spin();
    g.board.reels.forEach(r => { r.meter = G.CFG.respinMeter - 1; });
    const m = g.board.findMove(), before = g.score, r = g.move(m[0], m[1]);
    if (r.respun >= G.CFG.frenzyAt) {
      assert.ok(r.frenzy); assert.strictEqual(r.frenzy.reels, r.respun);
      assert.strictEqual(g.score - before, r.total);
      assert.strictEqual(r.winTier, G.CFG.bigWinAt.filter(v => r.total >= v).length);
      seen = true;
    } else assert.ok(!r.frenzy);
  }
  assert.ok(seen);
});

test('Temple of Ra twist: a lone sarcophagus is SEALED, held through spins, and opens after 3 matches in its reel', () => {
  const { Game, REEL_CELLS, SCATTER, CFG } = G;
  const g = new Game(5, 'egypt');
  g.board.reels.forEach((r, k) => { r.sym = k === 6 ? SCATTER : k % 5; r.wild = r.locked = false; r.curse = 0; });
  const s1 = g.sealSarcophagi(null, g.board.reels.map((_, k) => k));
  assert.deepStrictEqual(s1.sealed, [6]); assert.strictEqual(g.board.reels[6].curse, CFG.curseSeals);
  g.board.reels[7].sym = SCATTER; assert.deepStrictEqual(g.sealSarcophagi(null, [7]).sealed, [], 'only curseMax at once');
  const r = g.spin(); assert.ok(r.phases[0].reels[6].held && r.phases[0].reels[6].sealed); assert.strictEqual(g.board.reels[6].sym, SCATTER);
  let ev; const spins0 = g.spinsLeft;
  for (let n = 0; n < CFG.curseSeals; n++) ev = g.afterClear({ groups: [{ t: 0, cells: [REEL_CELLS[6][0]] }], cleared: [], before: g.board.cells.slice() });
  assert.strictEqual(ev.opened.length, 1); assert.ok(!(g.board.reels[6].curse > 0));
  assert.ok(ev.respins.some(x => x.k === 6), 'the opened reel re-spins');
  const o = ev.opened[0];
  if (o.kind === 'points') assert.ok(ev.points >= o.points && o.points > 0);
  if (o.kind === 'spin') assert.strictEqual(g.spinsLeft, spins0 + 1);
  if (o.kind === 'special') assert.strictEqual(g.pendingGifts.length, 1);
  // free spins open every seal; other tables never seal
  const g2 = new Game(6, 'egypt'); g2.board.reels[3].sym = SCATTER; g2.sealSarcophagi(null, [3]);
  assert.deepStrictEqual(g2.sealSarcophagi({ award: 3 }, []).unsealed, [3]);
  const g3 = new Game(7, 'olympus'); g3.board.reels[3].sym = SCATTER; assert.deepStrictEqual(g3.sealSarcophagi(null, [3]).sealed, []);
  assert.strictEqual(Game.load(JSON.parse(JSON.stringify(g.toSave()))).table, 'egypt');
});

test('Mount Olympus twist: Gods\' Favour blesses each regular spin (Zeus: WILD reels, Poseidon: a tide, Athena: moves)', () => {
  const { Game, CFG, SCATTER, NREELS, WILD } = G;
  assert.ok(!new Game(1, 'egypt').needsFavour(), 'only Olympus asks for a god');
  assert.ok(new Game(1, 'olympus').needsFavour());
  // Zeus: his bolts turn reels WILD (never a pomegranate), and the blessing plays before the lines pay
  for (let seed = 1; seed <= 30; seed++) {
    const g = new Game(seed, 'olympus'), r = g.spin('zeus'), fav = r.phases.find(p => p.kind === 'favour');
    assert.strictEqual(fav.god, 'zeus'); assert.strictEqual(fav.ks.length, CFG.zeusBolts);
    if (r.run) continue; // a free spin run followed: its spins re-rolled the reels
    assert.strictEqual(new Set(fav.ks).size, CFG.zeusBolts);
    fav.ks.forEach(k => { assert.ok(g.board.reels[k].wild); assert.notStrictEqual(g.board.reels[k].sym, SCATTER); });
    assert.strictEqual(r.phases[1].kind, 'favour', 'right after the reels land');
    assert.ok(r.phases[0].reelsAfter.every(x => !x.wild), 'the reels land plain; the bolts come after');
    assert.strictEqual(g.favour, 'zeus');
  }
  // Zeus aims where a WILD wins: one bolt never does worse than leaving the reels alone
  const gz = new Game(3, 'olympus'), before = gz.evalLines().reduce((t, w) => t + w.pay, 0), k = gz.zeusReel();
  gz.board.reels[k].wild = true; assert.ok(gz.evalLines().reduce((t, w) => t + w.pay, 0) >= before);
  // Poseidon: the board is dealt with far more of the symbol the reels show most; refills are normal again
  let tideCells = 0, plainCells = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const g = new Game(seed, 'olympus'); if (g.spin('poseidon').run) continue; // a free spin run re-rolled the reels
    const counts = new Array(7).fill(0); g.board.reels.forEach(r => { if (r.sym < 7) counts[r.sym]++; });
    assert.strictEqual(counts[g.tide], Math.max(...counts));
    tideCells += g.board.cells.filter(p => p.s === g.tide).length;
    assert.ok(!(g.board.tide >= 0), 'refills are not part of the tide');
    const h = new Game(seed, 'olympus'); h.spin('athena'); plainCells += h.board.cells.filter(p => p.s === g.tide).length;
    assert.ok(!G.Board.prototype.findRuns.call(g.board).length && g.board.findMove(), 'still a fair board: no ready matches, a move');
  }
  assert.ok(tideCells > plainCells * 1.6, 'a real flood: ' + tideCells + ' vs ' + plainCells);
  // Athena: extra moves on top of what the reels give
  const ga = new Game(9, 'olympus'), gb = new Game(9, 'olympus'); ga.spin('athena'); gb.spin();
  assert.strictEqual(ga.movesLeft, gb.movesLeft + CFG.athenaMoves);
  // free spins are never blessed, other tables ignore a god, and the next spin clears the last blessing
  const gf = new Game(4, 'olympus'); gf.freeSpins = 1; assert.ok(!gf.needsFavour());
  const ge = new Game(4, 'egypt'); const re = ge.spin('zeus'); assert.ok(!re.phases.some(p => p.kind === 'favour')); assert.strictEqual(ge.favour, null);
  const gp = new Game(5, 'olympus'); gp.spin('poseidon'); gp.spin('athena'); assert.strictEqual(gp.tide, -1); assert.strictEqual(gp.favour, 'athena');
  const sv = Game.load(JSON.parse(JSON.stringify(gp.toSave()))); assert.strictEqual(sv.favour, 'athena');
});

test('Halls of Asgard twist: Frozen Reels hold their symbol, grow a prize, and shatter after 3 touching matches', () => {
  const { Game, CFG, REEL_CELLS, NREELS } = G;
  // frost freezes a reel on some regular spins (Asgard only)
  let froze = 0; for (let seed = 1; seed <= 60; seed++) { const g = new Game(seed, 'asgard'); g.spin(); if (g.board.reels.some(r => r.ice > 0)) froze++; }
  assert.ok(froze > 10 && froze < 50, 'froze ' + froze + ' of 60');
  for (let seed = 1; seed <= 20; seed++) { const g = new Game(seed, 'egypt'); g.spin(); assert.ok(!g.board.reels.some(r => r.ice > 0)); }
  // a frozen reel is held through a spin and its prize doubles
  const g = new Game(3, 'asgard'), r = g.board.reels[6];
  Object.assign(r, { ice: CFG.frostStart, iceSpins: 0, cracks: 0, sym: 2 });
  const sp = g.spin(); assert.strictEqual(r.sym, 2); assert.ok(sp.phases[0].reels[6].held && sp.phases[0].reels[6].frozen);
  if (!sp.run) assert.strictEqual(r.ice, CFG.frostStart * CFG.frostSpinMult);
  // each move grows it; a refused swap doesn't
  const ice0 = r.ice;
  g.frostMove(); assert.strictEqual(r.ice, ice0 + CFG.frostPerMove);
  // matches touching it (inside, or a neighbouring cell) crack it; the last crack shatters it: prize, re-spin
  const inside = REEL_CELLS[6][0], next = G.around(REEL_CELLS[6][1]).find(i => G.reelOf(i) !== 6);
  let ev = g.afterClear({ groups: [{ t: 0, cells: [next] }], cleared: [], before: g.board.cells.slice() });
  assert.deepStrictEqual(ev.cracked, [6]); assert.strictEqual(r.cracks, 1); assert.strictEqual(ev.shattered.length, 0);
  for (let n = 1; n < CFG.frostHits; n++) ev = g.afterClear({ groups: [{ t: 0, cells: [inside] }], cleared: [], before: g.board.cells.slice() });
  assert.strictEqual(ev.shattered.length, 1); assert.strictEqual(ev.shattered[0].points, ice0 + CFG.frostPerMove);
  assert.ok(ev.points >= ev.shattered[0].points); assert.ok(!(r.ice > 0)); assert.ok(ev.respins.some(x => x.k === 6));
  // a match far away doesn't touch it; the save keeps the ice
  const h = new Game(4, 'asgard'); Object.assign(h.board.reels[14], { ice: 900, cracks: 1 });
  ev = h.afterClear({ groups: [{ t: 0, cells: [REEL_CELLS[0][0]] }], cleared: [], before: h.board.cells.slice() });
  assert.strictEqual(ev.cracked.length + ev.shattered.length, 0);
  const sv = Game.load(JSON.parse(JSON.stringify(h.toSave()))); assert.strictEqual(sv.board.reels[14].ice, 900); assert.strictEqual(sv.board.reels[14].cracks, 1);
});

test('Palace of Four Kings twist: a King on a corner takes his throne; four thrones wake the Four Kings', () => {
  const { Game, CFG, REEL_CELLS } = G;
  const K = CFG.kingSym, corners = CFG.kingReels;
  assert.deepStrictEqual(corners, [0, 4, 10, 14]);
  // empty thrones land their King more often (Palace only)
  const count = (table, k) => { const g = new Game(9, table); let n = 0; for (let j = 0; j < 4000; j++) if (g.rollReel(k) === K) n++; return n; };
  assert.ok(count('china', 0) > count('egypt', 0) * 2, 'corner king odds');
  assert.ok(count('china', 7) < count('china', 0) / 2, 'the middle reel is normal');
  // a spin that lands a King on a corner crowns it; the throne is held through the next spin
  let g = null, sp = null;
  for (let seed = 1; seed < 400 && !sp; seed++) { const t = new Game(seed, 'china'); const r = t.spin(); if (t.thrones() > 0 && t.kingsAwoken === 0) { g = t; sp = r; } }
  assert.ok(sp, 'some spin crowns a king');
  const k = corners.find(c => g.board.reels[c].king);
  assert.strictEqual(g.board.reels[k].sym, K);
  assert.ok(sp.phases.some(p => p.kind === 'reels' && p.crowned.includes(k)));
  g.spinsLeft = Math.max(g.spinsLeft, 1); g.freeSpins = 0;
  const sp2 = g.spin(); assert.ok(sp2.phases[0].reels[k].held && sp2.phases[0].reels[k].throne); assert.strictEqual(g.board.reels[k].sym, K);
  // a throne gets no meter, lock pips or WILD
  const r = g.board.reels[k]; r.meter = 0; r.charge = 0; r.king = true; r.wild = false;
  const ev = g.afterClear({ groups: [{ t: K, cells: REEL_CELLS[k].slice(0, 3) }], cleared: REEL_CELLS[k].slice(0, 3).map(i => ({ i })), before: g.board.cells.slice() });
  assert.strictEqual(r.meter, 0); assert.strictEqual(r.charge, 0); assert.ok(!ev.respins.some(x => x.k === k));
  // all four thrones taken: the Four Kings awaken (points + free spins), then the thrones empty
  const h = new Game(5, 'china');
  corners.forEach(c => { h.board.reels[c].sym = K; });
  h.board.reels[0].king = true; h.board.reels[4].king = true; h.board.reels[10].king = true;
  const out = h.kingsSpin();
  assert.deepStrictEqual(out.crowned, [14]); assert.strictEqual(out.awoken.points, CFG.kingsPoints); assert.strictEqual(h.freeSpins, CFG.kingsFreeSpins);
  assert.strictEqual(h.thrones(), 0); assert.strictEqual(h.kingsAwoken, 1);
  // other tables never crown; the save keeps the thrones
  const e = new Game(5, 'egypt'); corners.forEach(c => { e.board.reels[c].sym = K; }); assert.strictEqual(e.kingsSpin().crowned.length, 0);
  const s = new Game(6, 'china'); Object.assign(s.board.reels[4], { king: true, sym: K }); s.kingsAwoken = 2;
  const sv = Game.load(JSON.parse(JSON.stringify(s.toSave()))); assert.ok(sv.board.reels[4].king); assert.strictEqual(sv.kingsAwoken, 2);
  // a spin that wakes the kings plays their free spins straight away, and pays the prize
  const w = new Game(7, 'china'); corners.forEach(c => Object.assign(w.board.reels[c], { sym: K, king: c !== 14 }));
  w.rollReel = (orig => kk => kk === 14 ? K : orig.call(w, kk))(w.rollReel);
  const before = w.score, res = w.spin();
  const ph = res.phases.find(p => p.kind === 'reels' && p.awoken);
  assert.ok(ph && ph.kingsPoints === CFG.kingsPoints); assert.ok(res.run && res.run.spins >= CFG.kingsFreeSpins);
  assert.ok(w.score - before >= CFG.kingsPoints);
});

test('Sakura Shrine twist: cleared blossoms grow the tree; a full tree blooms into a PETAL STORM', () => {
  const { Game, CFG, REEL_CELLS, POWER, CROSS } = G;
  const B = CFG.bloomSym, cells = [0, 1, 2];
  const clearOf = (g, sym, n) => { const before = g.board.cells.slice(); for (let j = 0; j < n; j++) before[j] = g.board.piece(sym); return { groups: [], cleared: [...Array(n).keys()].map(i => ({ i })), before }; };
  // blossoms feed the tree (Shrine only), other symbols don't
  const g = new Game(3, 'japan');
  let ev = g.afterClear(clearOf(g, B, 3)); assert.strictEqual(ev.bloom.added, 3); assert.strictEqual(g.bloom, 3); assert.strictEqual(ev.bloom.target, CFG.bloomNeed);
  ev = g.afterClear(clearOf(g, 0, 3)); assert.strictEqual(ev.bloom.added, 0); assert.strictEqual(g.bloom, 3);
  const e = new Game(3, 'egypt'); e.afterClear(clearOf(e, B, 3)); assert.strictEqual(e.bloom, 0);
  // reaching the target: FULL BLOOM pays, queues 3 specials on blossoms, and the next tree needs more
  g.bloom = CFG.bloomNeed - 2;
  const pts = g.score; ev = g.afterClear(clearOf(g, B, 3));
  assert.ok(ev.bloom.full); assert.strictEqual(ev.bloom.full.points, CFG.bloomPoints); assert.ok(ev.points >= CFG.bloomPoints);
  assert.strictEqual(g.blooms, 1); assert.strictEqual(g.bloom, 0); assert.strictEqual(g.bloomTarget, Math.round(CFG.bloomNeed * CFG.bloomGrow));
  assert.strictEqual(ev.bloom.full.next, g.bloomTarget);
  assert.strictEqual(g.pendingGifts.length, CFG.bloomGifts.length);
  // the specials land on blossoms when there are some
  for (let i = 0; i < 6; i++) g.board.cells[i] = g.board.piece(B);
  const gp = g.giftPhase(); assert.strictEqual(gp.transforms.length, CFG.bloomGifts.length);
  for (const tr of gp.transforms) { assert.strictEqual(g.board.cells[tr.i].s, B); assert.ok([POWER, CROSS].includes(tr.p.sp)); }
  // the prize grows with each bloom, up to x4
  g.blooms = 5; g.bloom = g.bloomTarget - 1; ev = g.afterClear(clearOf(g, B, 1)); assert.strictEqual(ev.bloom.full.points, CFG.bloomPoints * 4);
  // the save keeps the tree
  const s = new Game(4, 'japan'); s.bloom = 7; s.blooms = 1; s.bloomTarget = 30;
  const sv = Game.load(JSON.parse(JSON.stringify(s.toSave()))); assert.strictEqual(sv.bloom, 7); assert.strictEqual(sv.blooms, 1); assert.strictEqual(sv.bloomTarget, 30);
});

test('Atlantis twist: the Kraken grips a reel so it can\'t pay; 3 touching matches drive it off for a prize and free the win', () => {
  const { Game, CFG, REEL_CELLS, GRIPPED, SCATTER, around, reelOf } = G;
  // a gripped reel counts as nothing: it breaks the line through it and is no scatter
  const g = new Game(21, 'atlantis');
  g.board.reels.forEach(r => { r.sym = 0; r.grip = 0; r.wild = false; });
  g.board.reels[1].sym = 4; g.board.reels[6].sym = 4; g.board.reels[11].sym = 4; // break every line except the middle row
  g.board.reels.forEach((r, k) => { if (k >= 5 && k < 10) r.sym = 2; });
  assert.ok(g.lineWin(0) && g.lineWin(0).count === 5);
  g.board.reels[7].grip = CFG.krakenHits;
  assert.strictEqual(g.effSym(7), GRIPPED); // 2 in a row before it pays nothing
  assert.strictEqual(g.lineWin(0), null);
  g.board.reels[7].grip = 0; g.board.reels[7].sym = SCATTER; assert.strictEqual(g.effSym(7), SCATTER);
  g.board.reels[7].grip = 1; assert.strictEqual(g.effSym(7), GRIPPED);
  // the Kraken only comes to Atlantis, only on regular spins, and goes for a reel on a winning line
  CFG.krakenChance = 1;
  try {
    const e = new Game(3, 'egypt'); assert.strictEqual(e.krakenSpin(false).gripped.length, 0);
    const a = new Game(3, 'atlantis'); assert.strictEqual(a.krakenSpin(true).gripped.length, 0);
    const w = new Game(4, 'atlantis');
    w.board.reels.forEach((r, k) => { r.grip = 0; r.wild = false; r.locked = false; r.sym = k >= 5 && k < 10 ? 3 : [0, 1, 2, 4, 6][k % 5]; });
    const out = w.krakenSpin(false);
    assert.strictEqual(out.gripped.length, 1); const k = out.gripped[0];
    assert.ok(k >= 5 && k < 10, 'it grips a reel on the winning middle line');
    assert.ok(out.hostage >= CFG.pays[3][2], 'it reports the win it is holding');
    assert.strictEqual(w.board.reels[k].grip, CFG.krakenHits);
    assert.strictEqual(w.krakenSpin(false).gripped.length, 0, 'only one reel gripped at a time');
    // a full spin holds the gripped reel (it keeps its symbol) and its phase says so
    w.spinsLeft = 1; w.freeSpins = 0; const sym = w.board.reels[k].sym;
    const sp = w.spin(); assert.ok(sp.phases[0].reels[k].held && sp.phases[0].reels[k].gripped); assert.strictEqual(w.board.reels[k].sym, sym);
  } finally { CFG.krakenChance = 0.4; }
  // matches touching it are hits; it gets no meter, lock pips or WILD while gripped; the last hit frees it with its symbol
  const h = new Game(8, 'atlantis');
  h.board.reels.forEach((r, k) => { r.grip = 0; r.wild = false; r.sym = k >= 5 && k < 10 ? 3 : [0, 1, 2, 4, 6][k % 5]; });
  h.board.reels[7].grip = CFG.krakenHits; h.paid = {};
  const inside = REEL_CELLS[7][0], next = around(REEL_CELLS[7][0]).find(i => reelOf(i) !== 7), far = REEL_CELLS[0][0];
  const clear = cells => h.afterClear({ groups: [{ t: 0, cells }], cleared: cells.map(i => ({ i })), before: h.board.cells.slice() });
  let ev = clear([far]); assert.strictEqual(h.board.reels[7].grip, CFG.krakenHits, 'a match far away does nothing');
  ev = clear([inside]); assert.deepStrictEqual(ev.lashed, [7]); assert.strictEqual(h.board.reels[7].grip, CFG.krakenHits - 1);
  assert.strictEqual(h.board.reels[7].meter, 0); assert.strictEqual(h.board.reels[7].charge, 0);
  for (let n = 2; n < CFG.krakenHits; n++) clear([next]);
  const sym = h.board.reels[7].sym, before = h.score;
  ev = clear([next]);
  assert.strictEqual(ev.freed.length, 1); assert.strictEqual(ev.freed[0].points, CFG.krakenPoints);
  assert.strictEqual(h.board.reels[7].grip, 0); assert.strictEqual(h.board.reels[7].sym, sym, 'freed with its symbol');
  assert.ok(ev.wins.some(w => w.line === 0 && w.count === 5), 'the line it held hostage pays now');
  assert.ok(ev.points >= CFG.krakenPoints + CFG.pays[3][2]);
  assert.strictEqual(h.krakens, 1);
  // the prize grows each time (up to x4), and the save keeps the grip and the count
  h.krakens = 6; h.board.reels[2].grip = 1; ev = clear([REEL_CELLS[2][0]]); assert.strictEqual(ev.freed[0].points, CFG.krakenPoints * 4);
  const s = new Game(9, 'atlantis'); s.board.reels[3].grip = 2; s.krakens = 2;
  const sv = Game.load(JSON.parse(JSON.stringify(s.toSave()))); assert.strictEqual(sv.board.reels[3].grip, 2); assert.strictEqual(sv.krakens, 2);
});

test("more ways to free spins: GODS' CHAIN, FIVE OF A KIND, ORB CLASH (never during a free spin run)", () => {
  const { Game, CFG } = G;
  const g = new Game(3);
  assert.strictEqual(g.bonusFreeSpins({ chain: CFG.chainFreeAt - 1 }), null);
  let b = g.bonusFreeSpins({ chain: CFG.chainFreeAt });
  assert.strictEqual(b.kind, 'bonusfs'); assert.strictEqual(b.spins, CFG.chainFreeSpins); assert.strictEqual(g.freeSpins, CFG.chainFreeSpins);
  b = g.bonusFreeSpins({ wins: [{ count: 4 }] }); assert.strictEqual(b, null);
  b = g.bonusFreeSpins({ wins: [{ count: 5 }] }); assert.strictEqual(b.spins, CFG.fiveFreeSpins);
  b = g.bonusFreeSpins({ orbs: true, chain: 9 }); assert.deepStrictEqual(b.triggers.map(x => x.id), ['orbs', 'chain']);
  assert.strictEqual(b.spins, CFG.orbClashFreeSpins + CFG.chainFreeSpins);
  const f = new Game(4); f.spinFree = true; assert.strictEqual(f.bonusFreeSpins({ chain: 20, orbs: true }), null); assert.strictEqual(f.freeSpins, 0);
  // a spin that lands 5 in a row wins its free spin and plays it straight away
  const s = slotGame([[0, 0, 0, 0, 0], [1, 2, 3, 4, 5], [2, 3, 4, 5, 6]]);
  const wins = s.payLines(); const bb = s.bonusFreeSpins({ wins });
  assert.ok(bb && bb.triggers[0].id === 'five');
});

test('one unlock per round: the next table first, then the extras one at a time', () => {
  const { nextUnlock, grantUnlock, tableOpen } = G;
  const items = () => [{ what: 'tune2', score: 10000 }, { what: 'pixel', score: 20000 }, { what: 'tune3', score: 30000 }];
  const save = { bests: { egypt: 35000 }, opened: ['egypt'], got: {} };
  const seen = [];
  for (let round = 0; round < 6; round++) { const u = nextUnlock('egypt', save, items); seen.push(u && (u.kind === 'table' ? u.id : u.table + ':' + u.what)); grantUnlock(save, u); }
  assert.deepStrictEqual(seen, ['olympus', 'egypt:tune2', 'egypt:pixel', 'egypt:tune3', null, null]);
  assert.ok(tableOpen('olympus', save, false)); assert.ok(!tableOpen('asgard', save, false));
  // a table earned elsewhere still comes before this table's extras; an unopened table's extras wait
  const s2 = { bests: { egypt: 25000, olympus: 31000 }, opened: ['egypt', 'olympus'], got: {} };
  assert.deepStrictEqual(nextUnlock('egypt', s2, items), { kind: 'table', id: 'asgard' });
  grantUnlock(s2, nextUnlock('egypt', s2, items));
  assert.deepStrictEqual(nextUnlock('egypt', s2, items), { kind: 'cust', table: 'egypt', what: 'tune2' });
  // nothing earned: nothing opens
  assert.strictEqual(nextUnlock('egypt', { bests: { egypt: 500 }, opened: ['egypt'], got: {} }, items), null);
});

console.log(`\n${passed} tests passed`);
