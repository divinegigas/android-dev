// Measures how hard each difficulty's deals are. Run: node tools/test/difficulty-check.js [deals per mode]
// - easy aces: aces dealt face up or in the first 8 stock cards
// - hint bot: a simple player that always follows the HINT button (no undo, no lookahead); its win rate is a
//   rough "how forgiving is this deal" score. Rookie should be clearly easiest, Legend / Inferno clearly hardest.
const { DIFFS, Dealer, Klondike, DEAL_ACCESS, rankOf } = require('../../www/game.js');
const n = +(process.argv[2] || 40);
function hintBot(order, rules) {
  const g = new Klondike(rules); g.deal(order);
  for (let step = 0; step < 2000 && !g.isWon; step++) {
    if (g.canAutoComplete()) { let m; while ((m = g.nextFoundationMove())) g.move(m[0], m[1], 'f' + Math.floor(g.pile(m[0])[m[1]] / 13)); break; }
    if (!g.hasProgressMove()) break;
    const h = g.hint();
    if (!h) break;
    if (h.stock) { if (g.drawFromStock() === 'nothing') break; }
    else g.move(h.from, h.index, h.to);
  }
  return g.isWon;
}
for (const d of DIFFS) {
  let aces = 0, wins = 0, ms = 0, nodes = 0;
  for (let i = 0; i < n; i++) {
    const t = Date.now();
    const deal = new Dealer(d).finish();
    ms += Date.now() - t;
    nodes += deal.nodes || 0;
    deal.order.forEach((c, k) => { if (rankOf(c) === 1 && DEAL_ACCESS[k] <= 11) aces++; });
    if (hintBot(deal.order, d)) wins++;
  }
  console.log(`${d.id.padEnd(8)} easy aces ${(aces / n).toFixed(2)} / 4   hint-bot wins ${String(Math.round(wins / n * 100)).padStart(3)}%   solver effort ${Math.round(nodes / n)}   deal time ${Math.round(ms / n)}ms`);
}
