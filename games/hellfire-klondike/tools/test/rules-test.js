// Rules + solver tests. Run: node tools/test/rules-test.js
// Every deal the solver calls "solved" is replayed move by move through the real
// rules engine, so "winnable deal" is proven, not hoped.
const assert = require('assert');
const { SAVE, isUnlocked, nextUnlock, grantNextUnlock, lockedCount, CFG, DIFFS, Klondike, Solver, Dealer, shuffled, mulberry32, suitOf, rankOf } = require('../../www/game.js');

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

test('wins unlock the decks one at a time, in order', () => {
  assert.deepEqual(SAVE.unlocks, CFG.startUnlocked);
  assert(isUnlocked('back:0') && !isUnlocked('back:1'));
  assert.equal(lockedCount('back'), 4);
  const got = [];
  let k;
  while ((k = grantNextUnlock())) got.push(k);
  assert.deepEqual(got, CFG.unlockOrder);
  assert.equal(nextUnlock(), null);
  assert.equal(grantNextUnlock(), null, 'nothing left to unlock');
  assert.equal(lockedCount('back'), 0);
});

console.log(passed + ' tests passed');
