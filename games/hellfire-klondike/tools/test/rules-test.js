// Rules + solver tests. Run: node tools/test/rules-test.js
// Every deal the solver calls "solved" is replayed move by move through the real
// rules engine, so "winnable deal" is proven, not hoped.
const assert = require('assert');
const { setScoreName, recordScore, removeScore, BOARD_SIZE, stackedOrder, DEAL_ACCESS, StyleMeter, SAVE, isUnlocked, nextUnlock, nextUnlockType, grantNextUnlock, lockedCount, CFG, DIFFS, Klondike, Solver, Dealer, shuffled, mulberry32, suitOf, rankOf } = require('../../www/game.js');

let passed = 0;
function test(name, fn) { const t = Date.now(); fn(); passed++; console.log('ok', name, (Date.now() - t) + 'ms'); }

test('deal layout', () => {
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  g.deal(shuffled(mulberry32(1)));
  for (let c = 0; c < 7; c++) { assert.equal(g.tab[c].length, c + 1); assert.equal(g.down[c], c); }
  assert.equal(g.stock.length, 24);
  assert.equal(new Set(g.allCards()).size, 52);
});

test('draw 3 with a 2-pass limit', () => {
  const g = new Klondike({ draw: 3, maxPasses: 2 });
  g.deal(shuffled(mulberry32(2)));
  for (let i = 0; i < 8; i++) assert.equal(g.drawFromStock(), 'drew');
  assert.equal(g.drawFromStock(), 'recycled');
  for (let i = 0; i < 8; i++) assert.equal(g.drawFromStock(), 'drew');
  assert.equal(g.drawFromStock(), 'nothing');
  assert.equal(g.waste.length, 24);
});

test('undo restores everything', () => {
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  g.deal(shuffled(mulberry32(3)));
  const before = JSON.stringify(g.allCards());
  g.drawFromStock(); g.drawFromStock();
  assert(g.undo()); assert(g.undo()); assert(!g.undo());
  assert.equal(JSON.stringify(g.allCards()), before);
  assert.equal(g.moves, 0);
});

test('moving a card reveals the one under it', () => {
  const order = [];
  for (let i = 0; i < 52; i++) order.push(i);
  const put = (pos, c) => { const i = order.indexOf(c); [order[pos], order[i]] = [order[i], order[pos]]; };
  put(0, 0 * 13 + 8);  // column 0: 9 of spades
  put(7, 1 * 13 + 7);  // column 1 top: 8 of hearts
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  g.deal(order);
  const r = g.move('t1', 1, 't0');
  assert(r && r.revealed);
  assert.equal(g.down[1], 0);
  assert.equal(g.tab[0].length, 2);
});

test('solver solutions replay to a win in the real rules', () => {
  const rand = mulberry32(7);
  let proven = 0;
  for (const d of DIFFS.filter(d => d.verified)) {
    for (let n = 0; n < 15; n++) {
      const order = shuffled(rand);
      const s = new Solver(d.draw, d.maxPasses, 60000);
      if (s.solve(order) !== 'solved') continue;
      const g = new Klondike(d);
      g.deal(order);
      for (const [k, a, b, c] of s.solution) {
        let ok;
        if (k === 0) ok = g.move('t' + a, g.tab[a].length - 1, 'f' + suitOf(g.tab[a][g.tab[a].length - 1]));
        else if (k === 1) ok = g.move('waste', g.waste.length - 1, 'f' + suitOf(g.waste[g.waste.length - 1]));
        else if (k === 2) ok = g.move('t' + a, b, 't' + c);
        else if (k === 3) ok = g.move('waste', g.waste.length - 1, 't' + a);
        else if (k === 4) ok = g.drawFromStock() === 'drew';
        else ok = g.drawFromStock() === 'recycled';
        assert(ok, `illegal solver step ${[k, a, b, c]} in ${d.id}`);
      }
      if (!g.isWon) {
        assert(g.canAutoComplete(), 'solver end state not auto-completable in ' + d.id);
        let m;
        while ((m = g.nextFoundationMove())) g.move(m[0], m[1], 'f' + suitOf(g.pile(m[0])[m[1]]));
      }
      assert(g.isWon);
      proven++;
    }
  }
  assert(proven > 20, 'expected some solved deals, got ' + proven);
  console.log('   proven winnable:', proven);
});

test('dealer gives winnable deals and chaos is unverified', () => {
  for (const d of DIFFS) {
    const t = Date.now();
    const deal = new Dealer(d).finish();
    assert.equal(new Set(deal.order).size, 52);
    assert.equal(deal.verified, d.verified, d.id);
    console.log(`   ${d.id}: ${deal.attempts} shuffle(s), ${Date.now() - t}ms`);
  }
});

test('unlocks are random but fair: types take turns until one runs out', () => {
  assert.deepEqual(SAVE.unlocks, CFG.startUnlocked);
  assert(isUnlocked('back:0') && !isUnlocked('back:1'));
  assert.equal(lockedCount('back'), 4);
  assert.equal(nextUnlockType(), 'track', 'first win brings a track');
  const got = [];
  let k;
  while ((k = grantNextUnlock())) got.push(k);
  assert.deepEqual([...got].sort(), [...CFG.unlockPool].sort(), 'everything unlocks exactly once');
  const types = got.map(k => k.split(':')[0]);
  // take turns while every type still has items (4 decks, 4 tables -> the first 12 wins rotate)
  const turn = ['track', 'back', 'table'];
  assert.deepEqual(types.slice(0, 12), [...turn, ...turn, ...turn, ...turn]);
  assert(types.slice(12).every(t => t === 'track'), 'only tracks are left after the decks and tables run out');
  assert.equal(nextUnlockType(), null);
  assert.equal(grantNextUnlock(), null, 'nothing left to unlock');
});

test('unlock picks really are random', () => {
  const seen = new Set();
  for (let run = 0; run < 30; run++) {
    const saved = SAVE.unlocks.slice(), last = SAVE.lastUnlockType;
    SAVE.unlocks = CFG.startUnlocked.slice(); SAVE.lastUnlockType = undefined;
    seen.add(grantNextUnlock());
    SAVE.unlocks = saved; SAVE.lastUnlockType = last;
  }
  assert(seen.size >= 4, 'first unlock should vary between tracks, got ' + [...seen]);
});

test('dead end detection', () => {
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  const C = (s, r) => s * 13 + r - 1;
  const set = (tab, stock = [], waste = []) => {
    g.tab = tab; g.down = tab.map(() => 0); g.stock = stock; g.waste = waste; g.found = [[], [], [], []]; g.pass = 1;
  };
  // a lone 2 of spades: nowhere to go, nothing in the stock
  set([[C(0, 2)], [], [], [], [], [], []]);
  assert.equal(g.hasProgressMove(), false);
  // an ace somewhere in the stock can still be reached with draw 1
  set([[C(0, 2)], [], [], [], [], [], []], [C(1, 5), C(2, 1), C(3, 9)]);
  assert.equal(g.hasProgressMove(), true);
  // draw 3, one pass: the ace sits second from the top of a 3-card group, so you never see it
  const g3 = new Klondike({ draw: 3, maxPasses: 1 });
  g3.tab = [[C(0, 2)], [], [], [], [], [], []]; g3.down = [0, 0, 0, 0, 0, 0, 0]; g3.found = [[], [], [], []]; g3.waste = []; g3.pass = 1;
  g3.stock = [C(3, 9), C(2, 1), C(1, 5)]; // top = last: draws 5h, then ace, then 9c ends on top
  assert.equal(g3.hasProgressMove(), false);
  // ...but with unlimited passes it's the same order every pass, so still a dead end
  g3.rules = { draw: 3, maxPasses: 0 };
  assert.equal(g3.hasProgressMove(), false);
  // moving a run back and forth between two columns isn't progress
  set([[C(0, 6)], [C(3, 6)], [C(1, 5)], [], [], [], []]);
  assert.equal(g.hasProgressMove(), false);
  // ...but uncovering a face-down card is
  set([[C(0, 6)], [C(2, 9), C(1, 5)], [], [], [], [], []]); g.down[1] = 1;
  assert.equal(g.hasProgressMove(), true);
  // a fresh deal always has something to do
  const f = new Klondike({ draw: 1, maxPasses: 0 }); f.deal(shuffled(mulberry32(5)));
  assert.equal(f.hasProgressMove(), true);
});

test('hint picks a sensible move', () => {
  const C = (s, r) => s * 13 + r - 1;
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  const set = (tab, down, stock = [], waste = []) => { g.tab = tab; g.down = down; g.stock = stock; g.waste = waste; g.found = [[], [], [], []]; g.pass = 1; };
  // an ace on top of a face-down card: foundation play that turns a card over beats everything
  set([[C(2, 9), C(0, 1)], [C(1, 5)], [], [], [], [], []], [1, 0, 0, 0, 0, 0, 0], [], [C(3, 1)]);
  assert.deepEqual([g.hint().from, g.hint().to], ['t0', 'f0']);
  // a move that turns a card over beats a plain waste play
  set([[C(0, 9)], [C(2, 4), C(1, 8)], [], [], [], [], []], [0, 1, 0, 0, 0, 0, 0], [], []);
  assert.deepEqual([g.hint().from, g.hint().index, g.hint().to], ['t1', 1, 't0']);
  // nothing to play: turn the deck
  set([[C(0, 9)], [], [], [], [], [], []], [0, 0, 0, 0, 0, 0, 0], [C(1, 4)], []);
  assert.deepEqual(g.hint(), { stock: true });
  // every hinted move is legal on real deals
  for (let seed = 1; seed < 30; seed++) {
    const r = new Klondike({ draw: 3, maxPasses: 0 }); r.deal(shuffled(mulberry32(seed)));
    for (let step = 0; step < 60; step++) {
      const h = r.hint();
      if (!h) break;
      if (h.stock) r.drawFromStock(); else assert(r.move(h.from, h.index, h.to), 'hint must be legal');
    }
  }
});

test('style meter: a hint drops a full rank and breaks the combo', () => {
  const m = new StyleMeter();
  for (let i = 0; i < 12; i++) m.add(34);
  const before = m.rank;
  assert(before >= 2);
  m.dropRank();
  assert.equal(m.rank, before - 1);
  assert.equal(m.combo, 0);
  m.reset(); m.dropRank();
  assert.equal(m.rank, 0); assert.equal(m.points, 0);
});

test('scoring: once per card, multiplied, undone by undo', () => {
  const C = (s, r) => s * 13 + r - 1;
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  g.deal(shuffled(mulberry32(9)));
  g.tab = [[C(0, 1)], [C(0, 9)], [C(1, 8)], [], [], [], []]; g.down = [0, 0, 0, 0, 0, 0, 0]; g.stock = []; g.waste = [];
  // ace up at x4 = 40
  g.move('t0', 0, 'f0'); assert.equal(g.scoreMove('f0', 1, 4), 40);
  // 8 of hearts onto the 9 of spades at x2 = 2
  g.move('t2', 0, 't1'); assert.equal(g.scoreMove('t1', 1, 2), 2);
  assert.equal(g.score, 42);
  // undo takes the points back; doing it again scores again (it never counted)
  g.undo(); assert.equal(g.score, 40);
  g.move('t2', 0, 't1'); assert.equal(g.scoreMove('t1', 1, 2), 2);
  // ...but moving the same card onto a column again later doesn't score twice
  g.tab[3] = [C(3, 9)];
  g.move('t1', 1, 't3'); assert.equal(g.scoreMove('t3', 1, 64), 0);
});

test('difficulty multipliers, and hint / miss penalties that undo does not refund', () => {
  const C = (s, r) => s * 13 + r - 1;
  const mult = id => DIFFS.find(d => d.id === id).scoreMult;
  assert.deepEqual(['rookie', 'hunter', 'legend', 'inferno', 'chaos'].map(mult), [0.5, 1, 3, 6, 6]);
  const g = new Klondike({ draw: 1, maxPasses: 0 });
  g.deal(shuffled(mulberry32(9)));
  g.tab = [[C(0, 1)], [C(0, 9)], [C(1, 8)], [], [], [], []]; g.down = [0, 0, 0, 0, 0, 0, 0]; g.stock = []; g.waste = [];
  // Inferno at rank B (x4): ace up = 10 x 4 x 6
  g.move('t0', 0, 'f0'); assert.equal(g.scoreMove('f0', 1, 4 * 6), 240);
  // Rookie at D: a column card is half a point, rounded
  g.move('t2', 0, 't1'); assert.equal(g.scoreMove('t1', 1, 0.5), 1);
  assert.equal(g.score, 241);
  g.losePoints(CFG.scoreHintPenalty * 6);
  assert.equal(g.score, 241 - 3000);
  // undo takes the last move's point back, but the hint stays paid
  g.undo(); assert.equal(g.score, 240 - 3000);
  g.undo(); assert.equal(g.score, -3000);
  assert.equal(g.undo(), false);
  // a fresh deal starts clean
  g.deal(shuffled(mulberry32(9))); assert.equal(g.score, 0); assert.equal(g.lost, 0);
});

test('auto-complete can only climb one style rank', () => {
  const m = new StyleMeter();
  m.maxRank = m.rank + 1;
  for (let i = 0; i < 40; i++) m.add(34);
  assert.equal(m.rank, 1);
  assert.equal(m.mult, 2);
});

test('Rookie deals are stacked for you, Inferno against you', () => {
  const easyAces = bias => {
    const rand = mulberry32(21); let n = 0;
    for (let i = 0; i < 200; i++) stackedOrder(rand, bias).forEach((c, k) => { if (rankOf(c) === 1 && DEAL_ACCESS[k] <= 11) n++; });
    return n / 200;
  };
  const rookie = easyAces(DIFFS[0].stack), fair = easyAces(0.0001), inferno = easyAces(DIFFS[3].stack);
  assert(rookie > fair + 1.5, `rookie ${rookie} vs fair ${fair}`);
  assert(inferno < fair, `inferno ${inferno} vs fair ${fair}`);
  // a stacked deal is still a full deck
  assert.equal(new Set(stackedOrder(mulberry32(1), 0.6)).size, 52);
});

test('scoreboard: top 10, highest first, F runs included, undo takes a run back off', () => {
  SAVE.board = [];
  const scores = [500, -900, 12000, 300, -50, 8000, 70, 45000, 1200, 2, -3000, 600];
  const places = scores.map((s, i) => recordScore({ score: s, grade: s < 0 ? 'F' : 'A', diff: 'rookie', secs: 100 + i }).place);
  assert.equal(SAVE.board.length, BOARD_SIZE);
  assert.deepEqual(SAVE.board.map(e => e.score), [45000, 12000, 8000, 1200, 600, 500, 300, 70, 2, -50]);
  assert.equal(places[0], 0, 'first run is #1 on an empty board');
  assert.equal(places[10], -1, '-3000 is off a full board');
  const r = recordScore({ score: 99999, grade: 'SSS', diff: 'inferno', secs: 90 });
  assert.equal(r.place, 0);
  const f = recordScore({ score: 100, grade: 'F', diff: 'chaos', secs: 400 });
  assert(f.place > 0 && SAVE.board.some(e => e.id === f.id));
  removeScore(f.id);
  assert(!SAVE.board.some(e => e.id === f.id));
  // initials: 3 characters, A-Z / 0-9, remembered for next time
  assert.equal(SAVE.board[0].name, '???');
  assert.equal(setScoreName(SAVE.board[0].id, 'x!7'), 'X7A');
  assert.equal(SAVE.board[0].name, 'X7A'); assert.equal(SAVE.lastName, 'X7A');
});

console.log(passed + ' tests passed');
