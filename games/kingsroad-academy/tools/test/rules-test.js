// Rules tests for Kingsroad Academy. Run from the game folder: node tools/test/rules-test.js
// Perft counts every legal move sequence to a given depth and compares with well-known totals:
// if castling, en passant, promotion or check handling were wrong anywhere, the numbers would differ.
'use strict';
const path = require('path');
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/game.js')));
const { Chess } = require(path.resolve(__dirname, '../../www/chess.js'));
const G8 = Chess.grid;
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/chess.js')));
const { aiThinkNow, AISearch } = require(path.resolve(__dirname, '../../www/ai.js'));
require(path.resolve(__dirname, '../../www/lessons-chess.js'));

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const eq = (a, b, msg) => ok(a === b, `${msg}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

function perft(pos, depth) {
  if (depth === 0) return 1;
  const moves = pos.legalMoves();
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) { pos._do(m); n += perft(pos, depth - 1); pos._undo(); }
  return n;
}
const PERFT = [
  ['start', Chess.START, [20, 400, 8902, 197281]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['pos3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['pos4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['pos5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
const t0 = Date.now();
for (const [name, fen, counts] of PERFT) {
  const pos = new Chess(fen);
  counts.forEach((want, i) => eq(perft(pos, i + 1), want, `perft ${name} depth ${i + 1}`));
  eq(pos.toString(), new Chess(fen).toString(), `perft ${name} leaves the position unchanged`);
}
console.log(`perft done in ${Date.now() - t0} ms`);

// ---- FEN round trip
for (const [, fen] of PERFT) eq(new Chess(fen).toString(), fen, 'FEN round trip');

// ---- session plays a game, saves and restores
const play = (s, list) => list.split(' ').forEach(id => ok(s.play(id), 'legal move ' + id));
{
  const s = new Session('chess');
  play(s, 'f2f3 e7e5 g2g4 d8h4');
  eq(s.result && s.result.reason, 'checkmate', "fool's mate is checkmate");
  eq(s.result && s.result.winner, 1, "fool's mate: black wins");
  eq(s.sans.join(' '), 'f3 e5 g4 Qh4#', "fool's mate SAN");
  eq(s.play('a2a3'), null, 'no moves after the game ends');
  ok(s.undo(), 'undo after mate');
  eq(s.result, null, 'undo clears the result');
}
{
  const s = new Session('chess');
  eq(s.play('e2e5'), null, 'illegal move refused');
  play(s, 'e2e4 d7d5 e4d5 g8f6');
  const data = JSON.parse(JSON.stringify(s.serialize()));
  const r = Session.restore(data);
  eq(r.pos.toString(), s.pos.toString(), 'restore gives the same position');
  eq(r.sans.join(' '), 'e4 d5 exd5 Nf6', 'restore gives the same move list');
  eq(Session.restore({ v: 'chess', start: Chess.START, moves: ['e2e4', 'e2e4'] }), null, 'bad save is refused');
}

// ---- stalemate
{
  const s = new Session('chess', '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
  play(s, 'f7g7');
  eq(s.result && s.result.reason, 'checkmate', 'Qg7 is mate (guarded by the king)');
  const t = new Session('chess', '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
  eq(t.play('f1f7').san, 'Qf7', 'a quiet queen move');
  eq(t.result && t.result.reason, 'stalemate', 'Qf7 leaves the h8 king no move: stalemate');
  const v = new Session('chess', 'k7/8/2Q5/8/8/8/8/7K w - - 0 1');
  play(v, 'c6b6');
  eq(v.result && v.result.reason, 'stalemate', 'Qb6 stalemates');
  eq(v.result && v.result.winner, null, 'stalemate is a draw');
}

// ---- insufficient material
const insuff = (fen, want, msg) => eq(!!(new Chess(fen).result() || {}).reason && new Chess(fen).result().reason === 'material', want, msg);
insuff('8/8/4k3/8/8/2K5/8/8 w - - 0 1', true, 'K v K');
insuff('8/8/4k3/8/8/2KB4/8/8 w - - 0 1', true, 'K+B v K');
insuff('8/8/4k3/8/8/2KN4/8/8 w - - 0 1', true, 'K+N v K');
insuff('8/8/4k1b1/8/8/2KB4/8/8 w - - 0 1', true, 'K+B v K+B, bishops on the same colour (d3, g6)');
insuff('8/8/4kb2/8/8/2KB4/8/8 w - - 0 1', false, 'K+B v K+B, opposite colours (d3, f6)');
insuff('8/8/4k3/8/8/2KNN3/8/8 w - - 0 1', false, 'K+N+N v K');
insuff('8/8/4k3/8/8/2KP4/8/8 w - - 0 1', false, 'K+P v K');
{ // capturing down to bare kings ends the game
  const s = new Session('chess', '8/8/4k3/8/8/2K5/3r4/8 w - - 0 1');
  play(s, 'c3d2');
  eq(s.result && s.result.reason, 'material', 'king takes the last rook: draw');
}

// ---- fifty-move rule
{
  const s = new Session('chess', '8/8/4k3/8/8/2K5/8/R7 w - - 98 80');
  play(s, 'a1a2');
  eq(s.result, null, '99 half-moves: game goes on');
  play(s, 'e6e5');
  eq(s.result && s.result.reason, 'fifty', '100 half-moves: draw');
  const t = new Session('chess', '8/8/4k3/8/8/2K5/P7/8 w - - 99 80');
  play(t, 'a2a3');
  eq(t.result, null, 'a pawn move resets the count');
  eq(t.pos.half, 0, 'half-move clock reset');
}

// ---- threefold repetition
{
  const s = new Session('chess');
  play(s, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
  eq(s.result, null, 'start position seen twice: not yet');
  play(s, 'f6g8');
  eq(s.result && s.result.reason, 'repetition', 'start position a third time: draw');
  // castling rights make positions different
  const t = new Session('chess', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  play(t, 'e1d1 e8d8 d1e1 d8e8 e1d1 e8d8 d1e1 d8e8');
  eq(t.result, null, 'same pieces, but castling rights were lost after the first visit');
  play(t, 'e1d1 e8d8');
  eq(t.result && t.result.reason, 'repetition', 'without rights, the third repeat draws');
}

// ---- special moves
{
  const s = new Session('chess', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const ids = s.legal().map(m => s.pos.moveId(m));
  ok(ids.includes('e1g1') && ids.includes('e1c1'), 'both castles available');
  const r = s.play('e1g1');
  eq(r.san, 'O-O', 'castle SAN');
  eq(s.pos.pieceAt(G8.cellOf('f1')), 'R', 'rook jumped to f1');
  // can't castle through check
  const t = new Session('chess', 'r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
  const tid = t.legal().map(m => t.pos.moveId(m));
  ok(!tid.includes('e1g1'), 'no castling out of / through check (f2 rook attacks f1 and e1)');
  // en passant
  const e = new Session('chess');
  play(e, 'e2e4 a7a6 e4e5 d7d5');
  const ep = e.play('e5d6');
  eq(ep && ep.san, 'exd6', 'en passant SAN');
  eq(e.pos.pieceAt(G8.cellOf('d5')), '', 'en passant removes the pawn');
  // promotion
  const p = new Session('chess', '8/P6k/8/8/8/8/8/K7 w - - 0 1');
  eq(p.legal().filter(m => m.from === G8.cellOf('a7')).length, 4, 'four promotion choices');
  eq(p.play('a7a8n').san, 'a8=N', 'under-promotion to a knight');
  // SAN disambiguation
  const d = new Session('chess', '4k3/8/8/8/8/8/R6R/4K3 w - - 0 1');
  eq(d.play('a2d2').san, 'Rad2', 'rooks on the same rank: file letter');
  const d2 = new Session('chess', '4k3/8/R7/8/8/8/8/R3K3 w - - 0 1');
  eq(d2.play('a1a3').san, 'R1a3', 'rooks on the same file: rank number');
}

// ---- hex geometry (Gliński's board, used from Stage 6)
{
  const H = new HexGrid(5);
  eq(H.size, 91, 'hex board has 91 cells');
  const shades = [0, 0, 0]; for (let c = 0; c < H.size; c++) shades[H.colorOf(c)]++;
  eq(shades.slice().sort().join(','), '30,30,31', 'three cell shades: 30, 30, 31');
  let clash = 0, diagSame = true;
  for (let c = 0; c < H.size; c++) {
    for (const d of H.dirs.orth) { const n = H.step(c, d); if (n >= 0 && H.colorOf(n) === H.colorOf(c)) clash++; }
    for (const d of H.dirs.diag) { const n = H.step(c, d); if (n >= 0 && H.colorOf(n) !== H.colorOf(c)) diagSame = false; }
  }
  eq(clash, 0, 'neighbouring hexes never share a shade');
  ok(diagSame, 'hex diagonal steps keep the shade (one bishop per shade)');
  eq(H.cellOf('f6'), H.at(0, 0), 'f6 is the centre');
  eq(H.name(H.cellOf('a1')), 'a1', 'hex names round trip');
  eq(H.cellOf('a7'), -1, 'file a has only 6 cells');
  eq(H.cellOf('f11') >= 0 && H.cellOf('f12') < 0, true, 'file f has 11 cells');
  eq(H.cellOf('j1'), -1, 'no j file');
  const ctr = H.at(0, 0);
  eq(H.dirs.orth.filter(d => H.step(ctr, d) >= 0).length + H.dirs.diag.filter(d => H.step(ctr, d) >= 0).length, 12, 'centre has 12 neighbours');
  // neighbour distances are equal on screen
  const dist = (a, b) => Math.hypot(H.xy(a)[0] - H.xy(b)[0], H.xy(a)[1] - H.xy(b)[1]);
  ok(H.dirs.orth.every(d => Math.abs(dist(ctr, H.step(ctr, d)) - Math.sqrt(3)) < 1e-9), 'orthogonal neighbours all sqrt(3) apart');
  ok(H.dirs.diag.every(d => Math.abs(dist(ctr, H.step(ctr, d)) - 3) < 1e-9), 'diagonal neighbours all 3 apart');
}
// square geometry
{
  const Q = new SquareGrid(9, 9);
  eq(Q.size, 81, '9x9 board');
  eq(Q.name(Q.cellOf('i9')), 'i9', 'square names round trip');
  eq(Q.ray(Q.cellOf('a1'), [1, 1]).length, 8, 'long diagonal');
}

// ---- the AI player
{
  const strong = { depth: 6, timeMs: 1500, margin: 0, blunder: 0 };
  const best = (fen, lv = strong, hist) => { const p = new Chess(fen); const s = aiThinkNow(p, lv, hist); eq(p.toString(), new Chess(fen).toString(), 'search leaves the position unchanged'); return p.moveId(s.best); };
  eq(best('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'), 'a1a8', 'AI finds a back-rank mate in one');
  eq(best('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1'), 'd2d5', 'AI takes a free queen');
  eq(best('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1').slice(0, 2), 'h4', 'AI rescues its attacked queen');
  eq(best('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'), 'h5f7', "AI plays Scholar's mate when offered");
  // every level returns a legal move from the start, from a middlegame, and when only one move is legal
  for (const lv of CFG.aiLevels) {
    for (const fen of [Chess.START, 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8', '7k/8/8/8/8/8/6q1/7K w - - 0 1']) {
      const p = new Chess(fen), lvq = Object.assign({}, lv, { timeMs: Math.min(lv.timeMs, 500) });
      const id = p.moveId(aiThinkNow(p, lvq, []).best);
      ok(new Chess(fen).legalMoves().some(m => p.moveId(m) === id), `${lv.name} plays a legal move (${id})`);
    }
  }
  // the time limit holds, and the search pauses in slices
  {
    const p = new Chess(Chess.START), s = new AISearch(p, { depth: 40, timeMs: 600, margin: 0, blunder: 0 }), g = s.run();
    s.sliceMs = 8; let slices = 0, longest = 0; const t0 = Date.now();
    for (;;) { const a = Date.now(); s.sliceStart = performance.now(); if (g.next().done) break; slices++; longest = Math.max(longest, Date.now() - a); }
    ok(Date.now() - t0 < 900, `600 ms limit respected (${Date.now() - t0} ms)`);
    ok(slices > 20, `thinking came in slices (${slices})`);
    ok(longest < 40, `no slice froze the board (longest ${longest} ms)`);
  }
}

// ---- lessons: every lesson plays through with its own answers, for 3 stars
/** Plays the player's move and, like the lesson screen, the scripted reply or a pass. */
function lessonMove(run, id) {
  ok(run.session.play(id), `${run.def.id} step ${run.i + 1}: ${id} is legal`);
  const r = run.played(id);
  if (r !== 'wrong') { if (run.reply()) ok(run.session.play(run.reply()), `${run.def.id} step ${run.i + 1}: reply ${run.reply()} is legal`); else if (!run.session.result) run.session.passTurn(); }
  return r;
}
for (const def of LESSONS.chess) {
  ok(def.steps[0].fen, `${def.id} starts with a position`);
  const run = new LessonRun('chess', def);
  while (!run.complete) {
    const st = run.step;
    ok(typeof st.say === 'string' && st.say.length > 0, `${def.id} step ${run.i + 1} has text`);
    for (const sq of (st.show || []).concat(st.showMoves || [])) ok(G8.cellOf(sq) >= 0, `${def.id} step ${run.i + 1}: square ${sq}`);
    if (st.showMoves) ok(run.session.pos.pieceAt(G8.cellOf(st.showMoves)), `${def.id} step ${run.i + 1}: a piece on ${st.showMoves}`);
    if (run.intro) { ok(run.session.play(run.intro), `${def.id} step ${run.i + 1}: intro ${run.intro} is legal`); run.introDone(); }
    ok(run.kind === 'read' || run.kind === 'game' || !run.session.result, `${def.id} step ${run.i + 1}: the position is still playable`);
    if (run.kind === 'move') {
      const ans = run.answer();
      ok(ans, `${def.id} step ${run.i + 1}: has an answer (${ans})`);
      eq(lessonMove(run, ans), 'done', `${def.id} step ${run.i + 1}: the expected move completes it`);
    }
    if (run.kind === 'game') {
      eq(run.session.mode, 'ai', `${def.id} step ${run.i + 1}: a real game against the computer`);
      eq(run.session.meta.human, 0, `${def.id} step ${run.i + 1}: the player is White`);
      ok(CFG.aiLevels[st.game], `${def.id} step ${run.i + 1}: level ${st.game} exists`);
    }
    if (run.kind === 'goal') {
      ok(Array.isArray(st.solution) && st.solution.length === st.par, `${def.id} step ${run.i + 1}: solution fits par`);
      let r;
      for (const id of st.solution) r = lessonMove(run, id);
      eq(r, 'done', `${def.id} step ${run.i + 1}: the solution reaches the goal`);
    }
    run.next();
  }
  eq(run.stars, 3, `${def.id}: perfect play earns 3 stars`);
}
eq(LESSONS.chess.length >= 6, true, 'Tier 1 has six lessons');
eq(new Set(LESSONS.chess.map(d => d.id)).size, LESSONS.chess.length, 'lesson ids are unique');
{ // 'mate', 'check' and 'any' steps: a wrong move is caught, the hint finds a right one
  const def = LESSONS.chess.find(d => d.id === 'c05'), run = new LessonRun('chess', def);
  while (run.step.expect !== 'mate' || run.step.fen.startsWith('6k1')) run.next();
  const s = run.session;
  s.play('h7h1'); eq(run.played('h7h1'), 'wrong', 'a quiet queen move is not mate'); s.undo();
  const h = run.hint();
  s.play(h); ok(s.result && s.result.reason === 'checkmate', `the hint (${h}) is checkmate`);
  // en passant step: the intro sets it up, and a restart comes back to after the intro
  const run2 = new LessonRun('chess', def);
  while (!run2.step.intro) run2.next();
  eq(run2.intro, 'd7d5', 'the intro move is waiting');
  run2.session.play(run2.intro); run2.introDone();
  eq(run2.intro, null, 'the intro is played once');
  run2.session.play('e1e2'); eq(run2.played('e1e2'), 'wrong', 'a king move is not en passant'); run2.session.undo();
  run2.restartStep();
  ok(run2.session.pos.parseMove('e5d6'), 'after a restart en passant is still there');
  eq(run2.side, 0, 'the player is White in the en passant step');
}
{ // a wrong move is a slip; a hint is a slip; wandering off in a goal step, the hint restarts it
  const run = new LessonRun('chess', LESSONS.chess[0]);
  run.next();
  run.session.play('d4d1');
  eq(run.played('d4d1'), 'wrong', 'wrong move in a move step');
  run.session.undo();
  eq(run.hint(), 'd4d8', 'hint names the move');
  eq(run.slips, 2, 'wrong move + hint = 2 slips');
  while (run.kind !== 'goal') run.next();
  lessonMove(run, 'a1b1');
  ok(run.offTrack, 'off the solution path');
  eq(run.hint(), 'a1a3', 'hint restarts the step and gives the first move');
  eq(run.session.pos.pieceAt(G8.cellOf('a1')), 'R', 'the step was reset');
}

// ---- the campaign map: unlocking, tiers and skipping ahead to the boss
{
  const st = (lessons) => campaignState('chess', lessons);
  let c = st({});
  eq(c.nodes.length, 20, '20 lessons on the map');
  ok(c.nodes[0].open && !c.nodes[1].open, 'only lesson 1 is open at the start');
  eq(c.current, 0, 'lesson 1 is next');
  ok(c.nodes[5].open && c.nodes[5].skip, 'the Basics boss can be challenged straight away (skip)');
  ok(!c.tiers[1].reached && !c.nodes[6].open, 'Tier 2 is locked');
  c = st({ c01: { stars: 2 } });
  ok(c.nodes[1].open && !c.nodes[2].open && c.current === 1, 'finishing lesson 1 opens lesson 2');
  c = st({ c01: { stars: 3 }, c02: { stars: 3 }, c03: { stars: 1 }, c04: { stars: 3 }, c05: { stars: 2 } });
  ok(c.nodes[5].open && !c.nodes[5].skip && c.current === 5, 'after lesson 5 the boss is the next lesson, not a skip');
  c = st({ c06: { stars: 1 } });
  ok(c.tiers[0].complete && c.tiers[1].reached, 'beating the boss early completes the Basics');
  ok([0, 1, 2, 3, 4].every(i => c.nodes[i].open && !c.nodes[i].done), 'the skipped lessons stay open');
  eq(c.current, 0, 'the next suggestion is the first skipped lesson');
  ok(st({ c01: { stars: 1 } }).nodes[5].skip, 'after one lesson the boss is still a skip');
  ok(c.nodes[6].open && !c.nodes[7].open, 'Tier 2 opens at its first lesson');
  ok(c.nodes[14].open && c.nodes[14].skip, 'the Tier 2 boss can be challenged straight away');
  c = st({ c06: { stars: 1 }, c15: { stars: 2 } });
  ok(c.tiers[1].complete && c.tiers[2].reached, 'beating the review set completes Tier 2');
  ok([6, 7, 8, 9, 10, 11, 12, 13].every(i => c.nodes[i].open), 'every Tier 2 lesson opens after the boss');
  ok(c.nodes[15].open && !c.nodes[16].open, 'Tier 3 opens at its first lesson');
  ok(c.nodes[19].open && c.nodes[19].skip, 'the final boss can be challenged straight away');
  c = st({ c06: { stars: 1 }, c15: { stars: 2 }, c20: { stars: 1 } });
  ok(c.tiers[2].complete && c.nodes.every(n => n.open), 'beating the final boss completes the campaign');
  ok(cosmeticOpen('boards', 'chrome', { c06: { stars: 1 }, c15: { stars: 1 }, c20: { stars: 1 } }), 'the final boss opens 90s CGI Chrome');
  eq(LESSONS.chess.length, 20, 'all twenty chess lessons written');
  // Tier 3: no hints, and a par for the challenge games
  LESSONS.chess.filter(d => d.tier === 3).forEach(d => {
    ok(d.noHints, `${d.id} has no hints`);
    const g = d.steps[d.steps.length - 1];
    if (d.id !== 'c19') ok(g.game !== undefined && g.par > 0, `${d.id} ends in a game with a par`); // c19: puzzles only
  });
  {
    const def = LESSONS.chess.find(d => d.id === 'c16'), run = new LessonRun('chess', def);
    while (run.kind !== 'game') run.next();
    ok(run.noHints, 'the runner knows hints are off');
    run.gameWon(20); eq(run.stars, 3, 'mate within par: 3 stars');
    run.gameWon(21); eq(run.stars, 2, 'over par: a star less');
    eq(run.session.meta.level, 2, 'the challenge is against the Knight');
  }
  CAMPAIGN.tiers.forEach(t => ok(t.to - t.from >= 4, `tier ${t.n} has its lessons`));
  eq(CAMPAIGN.tiers[2].to + 1, CAMPAIGN.size, 'the tiers cover all 20 lessons');
}

// ---- cosmetics: boards unlock with their tier
ok(cosmeticOpen('boards', 'wood', {}), 'Classic Wood is always open');
ok(!cosmeticOpen('boards', 'candy', {}), 'Candy is locked at the start');
ok(cosmeticOpen('boards', 'candy', { c06: { stars: 1 } }), 'beating the Basics boss opens Candy');
ok(!cosmeticOpen('boards', 'neon', { c06: { stars: 1 } }), 'Neon waits for Tier 2');
ok(cosmeticOpen('pieces', 'wood', {}, {}) && !cosmeticOpen('pieces', 'cartoony', {}, {}), 'only wooden pieces at the start');
ok(!cosmeticOpen('pieces', 'cartoony', {}, { beginner: true }), 'beating Pupil wins no piece style (it is the warm-up)');
ok(cosmeticOpen('pieces', 'cartoony', {}, { casual: true }) && !cosmeticOpen('pieces', 'cgi', {}, { casual: true }), 'beating Squire at chess opens Cartoony');
// piece styles: one shared list; three free, and three to win in each game (Squire, Knight, Master)
ok(COSMETICS.pieces === COSMETICS.shogiPieces && COSMETICS.pieces === COSMETICS.taflPieces && COSMETICS.pieces === COSMETICS.glinskiPieces, 'every game lists the same piece styles');
eq(PIECE_SETS.length, 15, '15 piece styles in all');
eq(PIECE_SETS.filter(p => !p.level).map(p => p.id).join(), 'wood,boxwood,glass', 'three free styles: one from each look');
for (const g of ['chess', 'shogi', 'tafl', 'glinski'])
  eq(PIECE_SETS.filter(p => p.game === g).map(p => p.level).join(), 'casual,club,expert', `${g}: Squire, Knight and Master each win a style`);
ok(PIECE_SETS.every(p => !p.level || p.game), 'every style to win says which game wins it');
{ const keep = SAVE.beaten; SAVE.beaten = {};
  eq(recordWin(0, 'chess'), null, 'a first win over Pupil wins nothing');
  eq((recordWin(1, 'shogi') || {}).id, 'cherry', 'a first shogi win over Squire wins Cherry Wood');
  ok(cosmeticOpen('pieces', 'cherry', {}) && cosmeticOpen('taflPieces', 'cherry', {}) && cosmeticOpen('glinskiPieces', 'cherry', {}), 'a style won at shogi can be used in every game');
  ok(!cosmeticOpen('pieces', 'cartoony', {}), 'the shogi win does not open the chess Squire style');
  SAVE.beaten = keep; }
{
  const keep = SAVE.beaten; SAVE.beaten = {};
  eq(recordWin(1) && recordWin.length >= 0 ? SAVE.beaten.casual : null, true, 'a win is recorded');
  eq(recordWin(1), null, 'the second win unlocks nothing new');
  SAVE.beaten = keep;
}
ok(cosmeticOpen('music', 'hall', {}), 'Study Hall plays from the start');
{
  const st = n => { const o = {}; for (let i = 1; i <= 20 && n > 0; i++) { o['c' + String(i).padStart(2, '0')] = { stars: Math.min(3, n) }; n -= 3; } return o; };
  ok(!cosmeticOpen('music', 'cafe', st(5)) && cosmeticOpen('music', 'cafe', st(6)), 'Café Gambit (chess, jazzy) opens at 6 chess stars');
  ok(!cosmeticOpen('music', 'arcade', st(17)) && cosmeticOpen('music', 'arcade', st(18)), 'Night Arcade (chess, upbeat) opens at 18');
  ok(!cosmeticOpen('music', 'tourney', st(29)) && cosmeticOpen('music', 'tourney', st(30)), 'Grand Tourney (chess, culture) opens at 30');
}
eq(starTotal({ a: { stars: 3 }, b: { stars: 1 } }), 4, 'star total');
CAMPAIGN.tiers.forEach(t => ok(COSMETICS.boards.find(b => b.id === t.reward && b.tier === t.n - 1), `tier ${t.n} rewards its board`));

// ================================================================== shogi
{
  const { Shogi } = require(path.resolve(__dirname, '../../www/shogi.js'));
  const G9 = Shogi.grid;
  const ids = (sfen, filter = () => true) => { const p = new Shogi(sfen); return p.legalMoves().filter(filter).map(m => p.moveId(m)); };
  // perft from the start (published totals): every piece's moves, promotion choices and drops counted right
  {
    const p = new Shogi();
    [30, 900, 25470].forEach((want, i) => eq(perft(p, i + 1), want, `shogi perft ${i + 1}`));
    eq(p.toString(), Shogi.START, 'shogi start position round-trips');
  }
  // board names: files 9..1 left to right, ranks a..i top to bottom
  eq(G9.name(0), '9i', 'bottom-left is 9i'); eq(G9.name(80), '1a', 'top-right is 1a'); eq(G9.cellOf('5e'), 40, '5e is the centre');
  // SFEN with hands and promoted pieces
  {
    const s = '4k4/9/4+P4/9/9/9/9/9/4K4 b G2Pb 7';
    const p = new Shogi(s);
    eq(p.toString(), s, 'SFEN with hands and a tokin round-trips');
    eq(p.hand[0][1], 2, 'two pawns in hand'); eq(p.hand[1][6], 1, 'Gote holds a bishop');
    eq(p.pieceAt(G9.cellOf('5c')), '+P', 'the tokin');
  }
  // promotion: optional in the zone, forced where the piece could never move again
  {
    const pz = ids('4k4/9/9/4P4/9/9/9/9/4K4 b - 1', m => m.from === G9.cellOf('5d'));
    eq(pz.sort().join(' '), '5d5c 5d5c+', 'a pawn entering the zone may promote or not');
    eq(ids('4k4/4P4/9/9/9/9/9/9/K8 b - 1', m => m.from === G9.cellOf('5b')).join(' '), '5b5a+', 'a pawn reaching the last rank must promote');
    eq(ids('k8/9/4N4/9/9/9/9/9/8K b - 1', m => m.from === G9.cellOf('5c')).sort().join(' '), '5c4a+ 5c6a+', 'a knight on the last two ranks must promote');
    eq(ids('k8/9/9/9/9/9/9/9/4L3K b - 1', m => m.from === G9.cellOf('5i')).length, 10, 'lance: 6 plain moves up to 5d, 3 zone squares both ways, 5a forced');
    eq(ids('k8/9/9/9/9/9/9/9/4G3K b - 1', m => m.from === G9.cellOf('5i')).length, 5, 'gold never promotes (5 plain moves from the back rank)');
    const out = ids('4k4/9/1B7/9/9/9/9/9/4K4 b - 1', m => m.from === G9.cellOf('8c') && m.to === G9.cellOf('5f'));
    eq(out.sort().join(' '), '8c5f 8c5f+', 'moving OUT of the zone may also promote');
  }
  // captures go to the hand, unpromoted, and undo puts everything back
  {
    const p = new Shogi('4k4/9/9/9/4+r4/4G4/9/9/4K4 b - 1');
    const m = p.parseMove('5f5e'); p.make(m);
    eq(p.hand[0][7], 1, 'taking a dragon puts a plain rook in hand');
    p.undo(); eq(p.toString(), '4k4/9/9/9/4+r4/4G4/9/9/4K4 b - 1', 'undo restores the capture');
  }
  // drops
  {
    const d = ids('4k4/9/9/9/9/9/9/9/4K4 b P 1', m => m.drop);
    ok(!d.some(id => /a$/.test(id)), 'no pawn drops on the last rank');
    eq(d.length, 79 - 8, 'pawn drops: every empty square but the last rank');
    eq(ids('4k4/9/9/9/9/9/4P4/9/4K4 b P 1', m => m.drop).filter(id => id[2] === '5').length, 0, 'nifu: no second pawn on a file');
    eq(ids('4k4/9/9/9/9/9/4+P4/9/4K4 b P 1', m => m.drop).filter(id => id[2] === '5').length, 6, 'a tokin does not count for nifu');
    ok(!ids('4k4/9/9/9/9/9/9/9/4K4 b N 1', m => m.drop).some(id => /[ab]$/.test(id)), 'no knight drops on the last two ranks');
    ok(!ids('3lkl3/9/4G4/9/9/9/9/9/4K4 b P 1').includes('P*5b'), 'uchifuzume: no checkmate by dropping a pawn');
    ok(ids('3gkg3/9/4G4/9/9/9/9/9/4K4 b P 1').includes('P*5b'), 'a pawn drop check that can be answered is fine');
    const p = new Shogi('4k4/9/4P4/9/9/9/9/9/4K4 b G 1'); p.make(p.parseMove('G*5b'));
    const r = p.result(); ok(r && r.winner === 0 && r.reason === 'checkmate', 'a gold drop mates');
  }
  // pins and check
  {
    const p = new Shogi('4k4/9/9/9/4r4/9/4S4/9/4K4 b - 1');
    ok(!p.legalMoves().some(m => m.from === G9.cellOf('5g') && m.to !== G9.cellOf('5f')), 'a pinned silver can only move along the pin');
    const c = new Shogi('4k4/9/9/9/9/9/9/4l4/4K4 b - 1');
    ok(c.inCheck() && c.legalMoves().every(m => { c._do(m); const ok2 = !c.inCheck(1 - c.turn); c._undo(); return ok2; }), 'check by a lance, every answer escapes');
  }
  // notation
  {
    const s = new Session('shogi', null, 'pass');
    ['7g7f', '3c3d', '8h2b+', '3a2b', 'B*4e'].forEach(id => s.play(id));
    eq(s.sans.join(' '), 'P-7f P-3d Bx2b+ Sx2b B*4e', 'western shogi notation');
    const t = new Session('shogi', '4k4/9/9/9/9/9/9/9/3GKG3 b - 1', 'pass'); t.play('6i5h');
    eq(t.sans[0], 'G6i-5h', 'two golds that can reach 5h: the start square is named');
    const n = new Session('shogi', '4k4/9/9/9/4N4/9/9/9/4K4 b - 1', 'pass'); n.play('5e4c');
    eq(n.sans[0], 'N-4c=', 'a knight that could promote and does not gets "="');
    const restored = Session.restore(s.serialize());
    eq(restored && restored.pos.toString(), s.pos.toString(), 'a saved shogi game comes back');
  }
  // the shogi Basics: six lessons, Tier 1, each ending in situations, every position loads
  {
    Object.assign(globalThis, { Shogi });
    require(path.resolve(__dirname, '../../www/lessons-shogi.js'));
    const L6 = LESSONS.shogi;
    eq(L6.length, 20, 'twenty shogi lessons: the whole campaign');
    ok(L6.every((d, i) => d.id === 's' + String(i + 1).padStart(2, '0') && d.tier === (i < 6 ? 1 : i < 15 ? 2 : 3)), 'shogi lessons s01-s06 are Tier 1, s07-s15 Tier 2, s16-s20 Tier 3');
    ok(L6.slice(6, 15).every(d => d.steps.some(st => /^SITUATION/.test(st.part || '')) && d.steps.some(st => st.part === 'WARM-UP')), 'every shogi Tier 2 lesson has a warm-up and situations');
    const cs2 = campaignState('shogi', { s06: { stars: 1 } });
    ok(cs2.tiers[1].reached && cs2.nodes[6].open && !cs2.nodes[7].open && cs2.nodes[14].skip, 'shogi Tier 2: lesson 7 opens after the Basics; the boss can be skipped to');
    ok(campaignState('shogi', { s06: { stars: 1 }, s15: { stars: 2 } }).tiers[1].complete && L6[14].done, 'beating the shogi Tier 2 boss completes Tier 2');
    ok(L6.slice(0, 5).every(d => d.steps.some(st => /^SITUATION/.test(st.part || ''))), 'shogi lessons 1-5 have real-game situations');
    ok(L6[5].steps.some(st => st.game === 0), 'shogi lesson 6 is a real game against Pupil');
    const run6 = new LessonRun('shogi', L6[5]);
    while (run6.kind !== 'game') run6.next();
    ok(run6.session.mode === 'ai' && run6.side === 0 && run6.session.meta.level === 0, 'the shogi boss game: you play Sente against Pupil');
    // the handicap: Gote has no rook and no bishop
    ok(!/[rb]/.test(run6.session.pos.toString().split(' ')[0]) && run6.session.legal().length === 30, 'two-piece handicap: Gote without rook and bishop');
    ok(L6.every(d => d.steps.every(st => !st.fen || new Shogi(st.fen))), 'every shogi lesson position loads');
    ok(L6.slice(15).every(d => d.noHints) && L6[19].done && L6[16].steps.some(st => st.game === 2) && L6[19].steps.some(st => st.game === 2 && st.par), 'shogi Tier 3: no hints, two games against Knight, a final boss');
    const cs3 = campaignState('shogi', { s06: { stars: 1 }, s15: { stars: 1 } });
    ok(cs3.tiers[2].reached && cs3.nodes[15].open && cs3.nodes[19].skip, 'shogi Tier 3 opens after the Tier 2 boss; its boss can be skipped to');
    ok(campaignState('shogi', { s06: { stars: 1 }, s15: { stars: 1 }, s20: { stars: 1 } }).tiers[2].complete, 'beating the shogi final boss completes Tier 3');
    const run20 = new LessonRun('shogi', L6[19]);
    while (run20.kind !== 'game') run20.next();
    ok(run20.side === 0 && run20.session.meta.level === 2 && run20.session.pos.turn === 0, 'the shogi final game: Sente to move against Knight');
    // shogi prizes: boards from the tiers, piece styles from the computer levels
    ok(['kaya', 'sakura', 'ink', 'lacquer'].every(id => COSMETICS.shogiBoards.some(b => b.id === id)) && COSMETICS.shogiPieces.length === 15, 'four shogi boards, and all 15 piece styles to pick from');
    ok(cosmeticOpen('shogiBoards', 'kaya', {}) && !cosmeticOpen('shogiBoards', 'sakura', {}) && cosmeticOpen('shogiBoards', 'sakura', { s06: { stars: 1 } }), 'the first shogi prize board opens with the shogi Basics');
    ok(!cosmeticOpen('shogiBoards', 'sakura', { c06: { stars: 1 } }), 'chess lessons do not open shogi boards');
    const svB = SAVE.beaten; SAVE.beaten = { casual: true };
    ok(!cosmeticOpen('shogiPieces', 'cherry', {}), 'beating Squire at chess does not open the shogi Squire style');
    SAVE.beaten = { 'shogi.casual': true };
    ok(cosmeticOpen('shogiPieces', 'cherry', {}) && !cosmeticOpen('pieces', 'cartoony', {}), 'beating Squire at shogi opens Cherry Wood, not the chess Squire style');
    SAVE.beaten = svB;
    const cs = campaignState('shogi', {});
    ok(cs.nodes[0].open && !cs.nodes[1].open && cs.nodes[5].skip, 'shogi map: lesson 1 open, the boss can be skipped to');
    ok(campaignState('shogi', { s06: { stars: 1 } }).tiers[0].complete, 'beating the shogi boss completes its Tier 1');
  }
  // sennichite: four times the same position is a draw; endless check loses
  {
    const s = new Session('shogi', '4k4/9/9/9/9/9/9/9/R3K4 b - 1', 'pass');
    const loop = ['9i9h', '5a4a', '9h9i', '4a5a'];
    for (let i = 0; i < 3; i++) loop.forEach(id => s.play(id));
    ok(s.result && s.result.winner === null && s.result.reason === 'sennichite', 'fourfold repetition is a draw ' + JSON.stringify(s.result));
    const c = new Session('shogi', 'k8/9/9/9/9/9/9/9/1R2K4 b - 1', 'pass');
    const chk = ['8i9i', '9a8a', '9i8i', '8a9a'];
    for (let i = 0; i < 3; i++) chk.forEach(id => c.play(id));
    ok(c.result && c.result.winner === 1 && c.result.reason === 'perpetual', 'perpetual check loses ' + JSON.stringify(c.result));
  }
  // ---------------------------------------------------------------- the shogi computer player
  {
    const { Shogi } = require(path.resolve(__dirname, '../../www/shogi.js'));
    const { sp } = require(path.resolve(__dirname, '../../www/lessons-shogi.js'));
    const lv = i => CFG.aiLevels[i];
    // hash: the same after a move and its undo, different with a different hand, equal for transpositions
    const p = new Shogi(), h0 = p.hash();
    for (const m of p.legalMoves()) { p.aiDo(m); p.aiUndo(); }
    eq(p.hash(), h0, 'shogi hash unchanged after do/undo');
    const a = new Shogi(), b = new Shogi();
    ['7g7f', '3c3d', '2g2f'].forEach(id => a.make(a.parseMove(id)));
    ['2g2f', '3c3d', '7g7f'].forEach(id => b.make(b.parseMove(id)));
    eq(a.hash(), b.hash(), 'shogi hash: same position by another move order');
    ok(new Shogi(sp('K5i k5a', 'P')).hash() !== new Shogi(sp('K5i k5a')).hash(), 'shogi hash counts the hand');
    // the evaluation is the same from either side of a mirrored position, and pieces in hand count
    const e0 = new Shogi().evaluate(), e1 = new Shogi(Shogi.START.replace(' b ', ' w ')).evaluate();
    eq(e0, e1, 'shogi evaluation is symmetric at the start');
    ok(new Shogi(sp('K5i k5a', 'R')).evaluate() > 800, 'a rook in hand is worth a lot');
    ok(new Shogi(sp('K5i k5a +R5e')).evaluate() > new Shogi(sp('K5i k5a R5e')).evaluate(), 'a dragon beats a rook');
    // finds a drop mate in one at every level that doesn't blunder on purpose
    const mate = sp('k5a P5c K5i', 'G');
    for (const i of [2, 3]) {
      const s = aiThinkNow(new Shogi(mate), lv(i), [], () => 0.5);
      eq(s.best && new Shogi(mate).moveId(s.best), 'G*5b', `${lv(i).name} finds the head-gold drop mate`);
    }
    // takes a free rook
    const free = sp('k1a K9i S5h r5g');
    eq(new Shogi(free).moveId(aiThinkNow(new Shogi(free), lv(2), [], () => 0.5).best), '5h5g', 'Knight takes a hanging rook');
    const t0 = Date.now(), s3 = aiThinkNow(new Shogi(), lv(2), []);
    ok(s3.best && Date.now() - t0 < 3000, 'Knight answers the opening quickly ' + (Date.now() - t0) + 'ms');
    // a short game Knight vs Pupil, all moves legal, ends in a win for Knight
    const g = new Session('shogi', null, 'ai', { level: 0, human: 1 });
    let r = 0;
    while (!g.result && g.moves.length < 400) {
      const L = g.turn === 0 ? 2 : 0, st = aiThinkNow(new Shogi(g.pos.toString()), lv(L), g.pos.historyHashes(), () => ((r = (r * 9301 + 49297) % 233280) / 233280));
      const m = g.legal().find(x => g.pos.sameMove(x, st.best));
      if (!m) break;
      g.play(m);
    }
    ok(g.result && g.result.winner === 0, 'Knight (Sente) beats Pupil in a shogi game: ' + JSON.stringify(g.result) + ' after ' + g.moves.length);
  }
}

// ---------------------------------------------------------------- Hnefatafl (11 x 11 Copenhagen) and Brandubh (7 x 7)
{
  const { Hnefatafl, Brandubh } = require(path.resolve(__dirname, '../../www/tafl.js'));
  /** A position from a list like 'A d5, d e5, k f6' (cells by name) and the side to move ('a' or 'd'). */
  const tp = (V, list, turn = 'a') => {
    const G = V.grid, n = G.files, b = new Array(G.size).fill('');
    list.split(',').map(t => t.trim()).filter(Boolean).forEach(t => { const [ch, nm] = t.split(' '); b[G.cellOf(nm)] = ch; });
    const rows = [];
    for (let y = n - 1; y >= 0; y--) { let row = '', gap = 0; for (let x = 0; x < n; x++) { const ch = b[G.at(x, y)]; if (!ch) { gap++; continue; } if (gap) { row += gap; gap = 0; } row += ch; } rows.push(row + (gap || '')); }
    return new V(rows.join('/') + ' ' + turn);
  };
  const mv = (p, id) => { const m = p.parseMove(id); if (m) p.make(m); return m; };
  const h = new Hnefatafl(), bd = new Brandubh();
  eq(h.legalMoves().length, 116, 'Copenhagen: attackers have 116 opening moves');
  eq(bd.legalMoves().length, 40, 'Brandubh: attackers have 40 opening moves');
  eq(h.turn, 0, 'attackers move first');
  eq(new Hnefatafl(h.toString()).toString(), h.toString(), 'a tafl position reads back the same');
  ok(h.counts()[0] === 24 && h.counts()[1] === 13 && bd.counts()[0] === 8 && bd.counts()[1] === 5, '24 v 12 + king; 8 v 4 + king');
  // moving: like a rook; only the king stops on the throne or a corner; others may cross the empty throne
  let p = tp(Hnefatafl, 'd f2, k a6, A k11', 'd');
  ok(!p.parseMove('f2f6') && p.parseMove('f2f9'), 'a defender crosses the empty throne but may not stop on it');
  p = tp(Hnefatafl, 'A b1, k f6, d k11');
  ok(!p.parseMove('b1a1'), 'only the king may enter a corner');
  // custodial capture: the moving side sandwiches an enemy
  p = tp(Hnefatafl, 'A d1, d e5, A f5, k j9');
  let m = mv(p, 'd1d5');
  ok(m && m.caps.length === 1 && p.pieceAt(Hnefatafl.grid.cellOf('e5')) === '', 'a defender trapped between two attackers is taken');
  eq(new Hnefatafl(tp(Hnefatafl, 'A d1, d e5, A f5, k j9').toString()).san(tp(Hnefatafl, 'A d1, d e5, A f5, k j9').parseMove('d1d5')), 'd1-d5xe5', 'notation shows the capture');
  p = tp(Hnefatafl, 'A d5, A f5, d e1, k j9', 'd');
  m = mv(p, 'e1e5');
  ok(m && m.caps.length === 0 && p.pieceAt(Hnefatafl.grid.cellOf('e5')) === 'd', 'moving in between two enemies is safe');
  p = tp(Hnefatafl, 'd b1, A c3, k j9');
  m = mv(p, 'c3c1');
  ok(m && m.caps.length === 1, 'a corner counts as an enemy: a piece next to it can be taken');
  p = tp(Hnefatafl, 'd f7, A a8, k j9');
  m = mv(p, 'a8f8');
  ok(m && m.caps.length === 1, 'the empty throne is hostile to defenders');
  p = tp(Hnefatafl, 'A f7, k f6, d a8', 'd');
  m = mv(p, 'a8f8');
  ok(m && m.caps.length === 1, 'the king on his throne helps capture an attacker');
  p = tp(Hnefatafl, 'd c5, d d5, A b5, A d1, k j9');
  m = mv(p, 'd1d4');
  ok(m && m.caps.length === 0 && mv(tp(Hnefatafl, 'd c5, d d5, A b5, A g5, k j9'), 'g5e5').caps.length === 0, 'two defenders side by side are safe');
  p = tp(Hnefatafl, 'd c5, d e5, A b5, A f5, A d9, k j9');
  m = mv(p, 'd9d5');
  eq(m && m.caps.length, 2, 'one move can capture two pieces');
  // the king: four attackers (or three and the throne); never on the edge
  p = tp(Hnefatafl, 'k e4, A d4, A f4, A e3, A a5');
  m = mv(p, 'a5e5');
  ok(m && m.kingCap && p.result() && p.result().winner === 0 && p.result().reason === 'kingCaptured', 'four attackers capture the king');
  ok(p.pieceAt(Hnefatafl.grid.cellOf('e4')) === 'k', 'the captured king stays on the board to fall over');
  p = tp(Hnefatafl, 'k e4, A d4, A f4, A a5');
  m = mv(p, 'a5e5');
  ok(m && !m.kingCap && !p.result(), 'three attackers are not enough');
  p = tp(Hnefatafl, 'k f7, A e7, A g7, A a8');
  m = mv(p, 'a8f8');
  ok(m && m.kingCap, 'next to the empty throne: three attackers and the throne capture the king');
  p = tp(Hnefatafl, 'k a5, A a4, A b5, A c6');
  m = mv(p, 'c6a6');
  ok(m && !m.kingCap, 'a king on the edge cannot be captured');
  // escape
  p = tp(Hnefatafl, 'k a5, A k11', 'd');
  mv(p, 'a5a1');
  ok(p.result() && p.result().winner === 1 && p.result().reason === 'escape', 'the king in a corner wins for the defenders');
  // Brandubh: two attackers take the king, except on or next to the throne
  let q = tp(Brandubh, 'k b5, A a5, A c1');
  m = mv(q, 'c1c5');
  ok(m && m.kingCap, 'Brandubh: two attackers capture the king away from the throne');
  q = tp(Brandubh, 'k d5, A c5, A e1');
  m = mv(q, 'e1e5');
  ok(m && !m.kingCap, 'Brandubh: next to the throne, two are not enough');
  // repetition: the defenders lose; no moves: you lose
  const r = new Session('tafl', tp(Hnefatafl, 'k e5, d b2, A j9, A j3').toString(), 'pass');
  for (let i = 0; i < 2; i++) ['j9j8', 'e5e6', 'j8j9', 'e6e5'].forEach(id => r.play(id));
  ok(r.result && r.result.winner === 0 && r.result.reason === 'taflRepeat', 'the same position three times: defenders lose ' + JSON.stringify(r.result));
  q = tp(Brandubh, 'A a2, d b2, d a3, k g4');
  ok(q.result() && q.result().winner === 1 && q.result().reason === 'nomoves', 'no legal move loses');
  // sessions: ids with two-digit ranks, undo, save and restore
  const s = new Session('tafl', null, 'pass');
  ok(s.play('d1d3') && s.play('f4c4') && s.sans[1] === 'f4-c4', 'a tafl session plays moves by id');
  ok(s.play('a4a3') && s.play('f8f9'), 'more moves');
  const back = Session.restore(s.serialize());
  eq(back && back.pos.toString(), s.pos.toString(), 'a saved tafl game comes back');
  ok(s.undo() && s.moves.length === 3, 'undo');
  // the Hnefatafl Basics: six Tier 1 lessons on the 11 x 11 board, every position loads
  require(path.resolve(__dirname, '../../www/lessons-tafl.js'));
  const TL = LESSONS.tafl;
  ok(TL.length === 20 && TL.every((d, i) => d.id === 't' + String(i + 1).padStart(2, '0') && d.tier === (i < 6 ? 1 : i < 15 ? 2 : 3)), 'twenty Hnefatafl lessons: 6 in Tier 1, 9 in Tier 2, 5 in Tier 3');
  ok(TL.every(d => d.steps.every(st => !st.fen || new Hnefatafl(st.fen))), 'every Hnefatafl lesson position loads');
  ok(TL.slice(0, 6).every(d => d.steps.some(st => st.part === 'WARM-UP') && d.steps.some(st => /^SITUATION/.test(st.part || ''))), 'each Hnefatafl Basics lesson has a warm-up and situations');
  ok(TL.slice(6, 15).every(d => d.steps.some(st => /^SITUATION/.test(st.part || ''))) && TL[14].done, 'every Hnefatafl Tier 2 lesson has situations; the review set ends the tier');
  ok(TL.slice(15).every(d => d.noHints) && TL[19].done && TL[16].steps.some(st => st.game === 1 && st.side === 1) && TL[19].steps.some(st => st.game === 2 && st.par), 'Hnefatafl Tier 3: no hints, a game against Squire, a final boss against Knight');
  ok(campaignState('tafl', { t06: { stars: 1 } }).nodes[6].open && campaignState('tafl', { t06: { stars: 1 } }).nodes[14].skip, 'Hnefatafl Tier 2 opens after the Basics; its boss can be skipped to');
  ok(campaignState('tafl', { t06: { stars: 1 }, t15: { stars: 2 } }).tiers[1].complete && campaignState('tafl', { t06: { stars: 1 }, t15: { stars: 2 } }).nodes[15].open, 'beating the Hnefatafl Tier 2 boss completes Tier 2 and opens Tier 3');
  ok(campaignState('tafl', { t06: { stars: 1 }, t15: { stars: 1 }, t20: { stars: 1 } }).tiers[2].complete, 'beating the final boss completes Hnefatafl');
  const tc = campaignState('tafl', {});
  ok(tc.nodes[0].open && !tc.nodes[1].open && tc.nodes[5].skip, 'Hnefatafl map: lesson 1 open, the boss can be skipped to');
  ok(campaignState('tafl', { t06: { stars: 1 } }).tiers[0].complete, 'beating the Hnefatafl boss completes Tier 1');
  // 'win' steps: the king escaping counts for the defenders, a captured king for the attackers
  const esc = new LessonRun('tafl', TL[3]); esc.next();
  ok(esc.kind === 'move' && esc.side === 1 && esc.answer() && /^a5a(1|11)$/.test(esc.answer()), 'an escape step: the king runs to a corner');

  // the boss ends with a real game against Pupil: you defend, the computer attacks and opens
  const boss = new LessonRun('tafl', TL[5]);
  while (boss.kind !== 'game') boss.next();
  ok(boss.side === 1 && boss.session.mode === 'ai' && boss.session.meta.level === 0 && boss.session.meta.human === 1 && boss.session.turn === 0, 'the Hnefatafl boss game: you defend against Pupil, who moves first');
  ok(boss.i === TL[5].steps.length - 1, 'the game is the last step of the boss');

  // ------------------------------------------------ the full Copenhagen rules (11 x 11 only)
  { // shieldwall: a row along the edge, every piece with an enemy in front, closed at both ends
    let p = tp(Hnefatafl, 'd c1, d d1, d e1, A c2, A d2, A e2, A f1, A b5, k f6', 'a'); let m = mv(p, 'b5b1');
    ok(m && m.shield && m.caps.length === 3 && ['c1', 'd1', 'e1'].every(n => !p.pieceAt(Hnefatafl.grid.cellOf(n))), 'shieldwall: three defenders taken at once');
    p = tp(Hnefatafl, 'd c1, k d1, d e1, A c2, A d2, A e2, A f1, A b5', 'a'); m = mv(p, 'b5b1');
    ok(m && m.caps.length === 2 && !m.kingCap && p.pieceAt(Hnefatafl.grid.cellOf('d1')) === 'k' && !p.result(), 'shieldwall: the men beside the king fall, the king stays');
    p = tp(Hnefatafl, 'd b1, d c1, A b2, A c2, A d5, k f6', 'a'); m = mv(p, 'd5d1');
    ok(m && m.caps.length === 2, 'shieldwall: a corner closes one end');
    p = tp(Hnefatafl, 'd c1, d d1, d e1, A c2, A e2, A f1, A b5, k f6', 'a'); m = mv(p, 'b5b1');
    ok(m && !m.shield && m.caps.length === 0, 'no shieldwall when one piece has no enemy in front');
    p = tp(Hnefatafl, 'A c1, A d1, d c2, d d2, k e5, d b6, A h8', 'd'); m = mv(p, 'e5e1');
    ok(m && m.caps.length === 0 && mv(p, 'h8h7') && mv(p, 'b6b1') && p.stack[p.stack.length - 1].m.caps.length === 2, 'the defenders (with the king) can make a shieldwall too');
    p = tp(Brandubh, 'd b1, d c1, A b2, A c2, A d4, k e5', 'a');
    ok(!mv(p, 'd4d1') || p.stack[p.stack.length - 1].m.caps.length === 0, 'no shieldwalls in Brandubh');
  }
  { // edge fort: the king on the edge, able to move, inside defenders no one can ever capture
    const fort = 'k e1, d d1, d f1, d d2, d f2, d e3, d d3, d f3, A a6, A k6, A f9';
    let p = tp(Hnefatafl, fort, 'a'); const r = p.result();
    ok(p.fortWin() && r && r.winner === 1 && r.reason === 'fort', 'edge fort: the defenders win ' + JSON.stringify(r));
    eq(p.aiMoves().length, 0, 'and the computer sees the game is over');
    ok(!tp(Hnefatafl, fort.replace(', d d3', '').replace(', d f3', ''), 'a').fortWin(), 'no fort when a wall piece could still be captured (e3, from d3 and f3)');
    ok(!tp(Hnefatafl, fort.replace(', d d2', ''), 'a').fortWin(), 'no fort with a gap in the wall');
    ok(!tp(Hnefatafl, 'k e1, d d1, d f1, d e2, d d2, d f2, A a6', 'a').fortWin(), 'no fort when the king cannot move');
    ok(!tp(Hnefatafl, fort.replace('A f9', 'A e2'), 'a').fortWin(), 'no fort with an attacker inside');
    ok(!tp(Hnefatafl, 'k e5, d d5, d f5, d e4, d e6, A a6', 'a').fortWin(), 'no fort away from the edge');
    p = tp(Hnefatafl, fort.replace('d f3', 'd f4'), 'd'); ok(!p.result(), 'no fort yet'); mv(p, 'f4f3');
    ok(p.result() && p.result().reason === 'fort', 'closing the fort wins at once');
    ok(!tp(Brandubh, 'k d1, d c1, d e1, d c2, d e2, d d3, d c3, d e3, A a4', 'a').fortWin(), 'no edge forts in Brandubh');
  }
  { // encirclement: the attackers shut every defender away from the edge
    let p = tp(Hnefatafl, 'k f6, d f7, A f8, A e7, A g7, A e6, A g6, A f3', 'a');
    ok(!p.result(), 'not encircled yet (f5 is open)'); mv(p, 'f3f5');
    const r = p.result(); ok(r && r.winner === 0 && r.reason === 'encircled', 'encircled: the attackers win ' + JSON.stringify(r));
    eq(p.aiMoves().length, 0, 'and the computer sees the game is over');
    ok(!tp(Hnefatafl, 'k f6, d f7, A f8, A e7, A g7, A e6, A g6, A f5, d a3', 'd').encircled(), 'a defender outside the ring: not encircled');
    ok(!tp(Hnefatafl, 'k f6, d f7, A f8, A e7, A g7, A e6, A g6', 'd').encircled(), 'a gap in the ring: not encircled');
    ok(!new Hnefatafl().encircled() && !new Hnefatafl().fortWin(), 'the start is neither');
  }

  // ------------------------------------------------ the computer player
  const lvT = i => CFG.aiLevels[i];
  const think = (p, i, hist = [], rnd = () => 0.5) => { const before = p.toString(), hh = p.hash(); const s = aiThinkNow(p, lvT(i), hist, rnd); eq(p.toString(), before, 'tafl search leaves the position unchanged'); eq(p.hash(), hh, 'and its hash'); return s.best ? p.moveId(s.best) : null; };
  // hashes: the same position the same way round gives the same number; the side to move matters
  { const a = new Hnefatafl(), b = new Hnefatafl(); mv(a, 'd11d9'); mv(a, 'f8d8'); mv(b, 'd11d9'); mv(b, 'f8d8');
    eq(a.hash(), b.hash(), 'tafl hash: same position, same hash'); const c = new Hnefatafl(); ok(c.hash() !== new Hnefatafl(c.toString().replace(/ a$/, ' d')).hash(), 'tafl hash: side to move counts');
    eq(a.historyHashes().length, 2, 'tafl history hashes'); eq(a.historyHashes()[1], new Hnefatafl().hash(), 'the first history hash is the start'); }
  // over: no moves for the AI after an escape
  { const p = tp(Hnefatafl, 'k a11, A f5', 'a'); eq(p.aiMoves().length, 0, 'the king is home: the attackers have no moves to search'); }
  // Knight and Master take a one-move escape; Knight blocks a single road
  for (const i of [2, 3]) eq(think(tp(Hnefatafl, 'k a6, A a9, A c6, A f6, d e8', 'd'), i), 'a6a1', CFG.aiLevels[i].name + ' escapes with the king');
  { const p = tp(Hnefatafl, 'k a6, A a9, A c6, A b4, d e8, A f9', 'a'); mv(p, think(p, 2));
    ok(!p.legalMoves().some(m => m.p === 'k' && Hnefatafl.special[m.to] === 2), 'Knight blocks the king\'s last road'); }
  // the attackers take the king when they can
  eq(think(tp(Hnefatafl, 'k g4, A f4, A h4, A g3, A k5, A b9, d d8', 'a'), 2), 'k5g5', 'Knight takes the king');
  eq(think(tp(Brandubh, 'k c3, A b3, A e3, d g7', 'a'), 2), 'e3d3', 'Brandubh: Knight takes the king with two');
  // a whole Brandubh game, Knight against Pupil on both sides: Knight wins
  for (const kside of [0, 1]) {
    const g = new Session('brandubh', null, 'ai'); let r = 7, n = 0;
    while (!g.result && n++ < 200) {
      const L = g.turn === kside ? 2 : 0, st = aiThinkNow(new Brandubh(g.pos.toString()), lvT(L), g.pos.historyHashes(), () => ((r = (r * 9301 + 49297) % 233280) / 233280));
      ok(g.play(g.pos.moveId(st.best)), 'AI move is legal');
    }
    ok(g.result && g.result.winner === kside, `Brandubh: Knight (${kside ? 'defending' : 'attacking'}) beats Pupil (${g.result && g.result.reason})`);
  }
  // 11 x 11: Knight thinks in a sensible time from the start
  { const t0 = Date.now(); think(new Hnefatafl(), 2); ok(Date.now() - t0 < 3000, 'Knight answers on 11 x 11 within 3 s (' + (Date.now() - t0) + ' ms)'); }
  // wins against the computer: Hnefatafl piece styles, shared by both board sizes
  { const keep = JSON.stringify(SAVE.beaten); SAVE.beaten = {};
    eq((recordWin(1, 'tafl') || {}).id, 'amber', 'a first Hnefatafl win over Squire wins Amber & Jet');
    eq(recordWin(1, 'brandubh'), null, 'a Brandubh win over Squire after that wins nothing new');
    eq((recordWin(2, 'brandubh') || {}).id, 'iron', 'a first Brandubh win over Knight wins Iron & Silver');
    ok(SAVE.beaten['tafl.casual'] && SAVE.beaten['tafl.club'] && !SAVE.beaten.casual && !SAVE.beaten['brandubh.club'], 'remembered as tafl.<level>, not as a chess win');
    ok(cosmeticOpen('taflPieces', 'iron', {}) && !cosmeticOpen('taflPieces', 'dragon', {}) && !cosmeticOpen('pieces', 'cartoony', {}), 'Hnefatafl wins open the Hnefatafl styles only');
    ok(!cosmeticOpen('taflBoards', 'frost', {}) && cosmeticOpen('taflBoards', 'frost', { t01: { stars: 1 }, t02: { stars: 1 }, t03: { stars: 1 }, t04: { stars: 1 }, t05: { stars: 1 }, t06: { stars: 1 } }), 'Frost Birch opens with the Hnefatafl Basics');
    SAVE.beaten = JSON.parse(keep); }
}

// ---------------------------------------------------------------- Gliński's hex chess
{
  Object.assign(globalThis, require(path.resolve(__dirname, '../../www/glinski.js'))); // Glinski, glp (the lessons use glp)
  const GH = Glinski.grid, cell = n => GH.cellOf(n);
  const hx = (list, turn = 'w', ep = '-') => new Glinski(glp(list, turn, ep));
  const from = (p, n) => p.legalMoves().filter(m => m.from === cell(n)).map(m => p.moveId(m));
  const mvh = (p, id) => { const m = p.parseMove(id); if (m) p.make(m); return m; };
  // the start: 51 moves for White (the published count); deeper counts guard against changes
  const st = new Glinski();
  eq(st.toString(), Glinski.START, 'hex chess start round trip');
  eq(glp('Kg1 Qe1 Rc1 Ri1 Nd1 Nh1 Bf1 Bf2 Bf3 Pb1 Pc2 Pd3 Pe4 Pf5 Pg4 Ph3 Pi2 Pk1 kg10 qe10 rc8 ri8 nd9 nh9 bf9 bf10 bf11 pb7 pc7 pd7 pe7 pf7 pg7 ph7 pi7 pk7'), Glinski.START,
    'the start: Gliński\'s layout, three bishops on f1 f2 f3, nine pawns in a chevron');
  eq(perft(st, 1), 51, 'hex chess start: 51 moves');
  eq(perft(st, 2), 2586, 'hex chess start, two plies: 2586');
  // how each piece moves, from the centre of an empty board
  eq(from(hx('Rf6'), 'f6').length, 30, 'rook in the centre: 30 cells along six lines');
  eq(from(hx('Bf6'), 'f6').length, 12, 'bishop in the centre: 12 cells along six diagonals');
  ok(from(hx('Bf6'), 'f6').every(id => GH.colorOf(cell(id.slice(2))) === GH.colorOf(cell('f6'))), 'a bishop keeps its shade');
  eq(from(hx('Qf6'), 'f6').length, 42, 'queen in the centre: 42 cells');
  eq(from(hx('Nf6'), 'f6').length, 12, 'knight in the centre: 12 jumps');
  eq(from(hx('Nf6 Pf7 Pg6 Pg5 Pf5 Pe5 Pe6'), 'f6').length, 12, 'a knight jumps over its own pawns');
  eq(from(hx('Kf6'), 'f6').length, 12, 'king in the centre: 12 neighbours');
  eq(from(hx('Kd5 rf9'), 'd5').length, 10, 'a king never steps onto a guarded cell');
  // pawns
  eq(from(hx('Pf5'), 'f5').sort().join(' '), 'f5f6 f5f7', 'a pawn on a starting cell may step one or two');
  eq(from(hx('Pf6'), 'f6').join(' '), 'f6f7', 'elsewhere it steps one');
  eq(from(hx('Pf5 pf6'), 'f5').length, 0, 'a pawn is blocked by a piece in front');
  eq(from(hx('Pe4 pf5 pd4'), 'e4').sort().join(' '), 'e4d4 e4e5 e4e6 e4f5', 'a pawn captures forward to the side, on the two cells touching its front');
  eq(from(hx('pf7 Pe6 Pg6', 'b'), 'f7').sort().join(' '), 'f7e6 f7f5 f7f6 f7g6', 'Black\'s pawns mirror White\'s');
  { const p = hx('Pd5 pe7', 'b'); mvh(p, 'e7e5'); eq(GH.name(p.ep), 'e6', 'a double step leaves an en passant cell');
    const m = mvh(p, 'd5e6'); ok(m && m.kind === GL_EP && !p.pieceAt(cell('e5')), 'en passant takes the pawn that passed'); }
  { const p = hx('Pd5 pe7 kg10 Kg1', 'b'); mvh(p, 'e7e5'); mvh(p, 'g1g2'); mvh(p, 'g10g9'); ok(!from(p, 'd5').includes('d5e6'), 'en passant only straight away'); }
  eq(from(hx('Pc7'), 'c7').sort().join(' '), 'c7c8b c7c8n c7c8q c7c8r', 'a pawn promotes on the last cell of its file (c8 on file c)');
  eq(from(hx('Pf10'), 'f10').length, 4, 'and f11 on the long middle file');
  // endings
  { const p = hx('Ka2 Qe7 ka4'); mvh(p, 'e7c7'); const r = p.result(); ok(r && r.winner === 0 && r.reason === 'stalemate', 'stalemate is a win for the side that gives it'); }
  { const p = hx('Ke3 Ra2 ke1'); mvh(p, 'a2f2'); const r = p.result(); ok(r && r.winner === 0 && r.reason === 'checkmate', 'checkmate on the edge'); }
  ok(hx('Kg1 Nd4 kg10').result() && hx('Kg1 Nd4 kg10').result().reason === 'material', 'king and knight against a king: a draw');
  ok(!hx('Kg1 Bd4 kg10 bf9').result(), 'a bishop each: play on (a draw only with one minor piece in all)');
  ok(!hx('Kg1 Rd4 kg10').result(), 'king and rook against a king: play on');
  { const p = hx('Kg1 Rd4 kg10'); for (let i = 0; i < 2; i++) { mvh(p, 'd4d5'); mvh(p, 'g10g9'); mvh(p, 'd5d4'); mvh(p, 'g9g10'); }
    const r = p.result(); ok(r && r.reason === 'repetition', 'threefold repetition is a draw'); }
  { const p = new Glinski(glp('Kg1 Rd4 kg10').replace(' 0 1', ' 99 60')); mvh(p, 'd4d5'); const r = p.result(); ok(r && r.reason === 'fifty', 'the fifty-move rule'); }
  // a session: play, save, restore; and the computer answers
  { const s = new Session('glinski');
    for (const id of ['e4e5', 'e7e6', 'f5f6', 'f7f5']) s.play(id);
    const back = Session.restore(s.serialize());
    eq(back.pos.toString(), s.pos.toString(), 'a hex chess game saves and restores');
    const p = new Glinski(), h = p.hash(), m = p.aiMoves()[7]; p.aiDo(m); p.aiUndo();
    ok(p.hash() === h && p.toString() === Glinski.START, 'the computer\'s make and unmake leave the position as it was');
    const t0 = Date.now(), r = aiThinkNow(new Glinski(), CFG.aiLevels[3], []);
    ok(r.best && Date.now() - t0 < 4600, 'Master answers the hex chess opening within its 4 s budget (' + (Date.now() - t0) + ' ms)');
    const mate = aiThinkNow(hx('Ke3 Ra2 ke1'), CFG.aiLevels[0], [], () => 0.5);
    eq(new Glinski(glp('Ke3 Ra2 ke1')).moveId(mate.best), 'a2f2', 'even Pupil sees a mate in one'); }
  // the campaign
  require(path.resolve(__dirname, '../../www/lessons-glinski.js'));
  const GLL = LESSONS.glinski;
  ok(GLL.length >= 6 && GLL.every((d, i) => d.id === 'g' + String(i + 1).padStart(2, '0') && d.tier === (i < 6 ? 1 : i < 15 ? 2 : 3)), 'hex chess lessons are g01, g02 ... in their tiers');
  ok(GLL.every(d => d.steps.every(st => !st.fen || new Glinski(st.fen))), 'every hex chess lesson position loads');
  ok(GLL.slice(0, 6).every(d => d.steps.some(st => /^SITUATION/.test(st.part || '')) || d.steps.some(st => st.game !== undefined)), 'each hex chess Basics lesson ends in real-game situations or a game');
  { const boss = new LessonRun('glinski', GLL[5]); while (boss.kind !== 'game') boss.next();
    ok(boss.side === 0 && boss.session.meta.level === 0 && boss.session.pos.toString() === Glinski.START, 'the hex chess boss: a full game as White against Pupil'); }
  { const sm = new LessonRun('glinski', GLL[4]); while (sm.step.expect !== 'win') sm.next();
    sm.session.play('a5e9'); ok(sm.matches('a5e9') && sm.session.result.reason === 'stalemate', 'a lesson step can be won by stalemate'); }
  const hc = campaignState('glinski', {});
  ok(hc.nodes[0].open && !hc.nodes[1].open && hc.nodes[5].skip, 'hex chess map: lesson 1 open, the boss can be skipped to');
  ok(campaignState('glinski', { g06: { stars: 1 } }).tiers[0].complete, 'beating the hex chess boss completes Tier 1');
  // prizes: boards with the tiers; piece styles from beating the computer at hex chess
  ok(cosmeticOpen('glinskiBoards', 'emerald', {}) && !cosmeticOpen('glinskiBoards', 'marble', {}) && cosmeticOpen('glinskiBoards', 'marble', { g01: { stars: 1 }, g02: { stars: 1 }, g03: { stars: 1 }, g04: { stars: 1 }, g05: { stars: 1 }, g06: { stars: 1 } }), 'Grey Marble opens with the hex chess Basics');
  ok(!cosmeticOpen('glinskiBoards', 'marble', { c01: { stars: 1 }, c02: { stars: 1 }, c03: { stars: 1 }, c04: { stars: 1 }, c05: { stars: 1 }, c06: { stars: 1 } }), 'the chess Basics do not open hex boards');
  { const keep = JSON.stringify(SAVE.beaten); SAVE.beaten = {};
    eq((recordWin(1, 'glinski') || {}).id, 'marble', 'a first hex chess win over Squire wins Ivory & Onyx');
    eq((recordWin(1, 'chess') || {}).id, 'cartoony', 'a chess win over Squire still wins its own style (the games keep their wins apart)');
    ok(SAVE.beaten['glinski.casual'] && SAVE.beaten.casual, 'remembered as glinski.<level> and <level>');
    SAVE.beaten = JSON.parse(keep); }
  // Tiers 2 and 3
  eq(GLL.length, 20, 'hex chess has 20 lessons');
  ok(GLL.slice(6, 15).every(d => d.steps.some(st => /^SITUATION/.test(st.part || ''))), 'every hex chess Tier 2 lesson has real-game situations');
  ok(GLL.slice(15).every(d => d.noHints), 'hex chess Tier 3 gives no hints');
  ok(['g16', 'g17', 'g18', 'g20'].every(id => GLL.find(d => d.id === id).steps.some(st => st.game === 2 && st.par)), 'the hex chess Tier 3 games are against Knight, with a par');
  eq(GLL[14].done, 'TACTICS MASTERED!', 'the hex chess Tier 2 boss has its banner');
  eq(GLL[19].done, 'ACADEMY GRADUATE!', 'the last hex chess lesson has the graduation banner');
  { const all = {}; GLL.forEach(d => all[d.id] = { stars: 1 }); const st = campaignState('glinski', all);
    ok(st.tiers.every(t => t.complete), 'all 20 hex chess lessons complete all three tiers');
    ok(['marble', 'honey', 'neon'].every(id => cosmeticOpen('glinskiBoards', id, all)), 'every hex chess board opens with the campaign');
    const t1 = {}; GLL.slice(0, 6).forEach(d => t1[d.id] = { stars: 1 });
    ok(!cosmeticOpen('glinskiBoards', 'honey', t1) && !cosmeticOpen('glinskiBoards', 'neon', t1), 'Honeycomb and Neon Hive wait for Tiers 2 and 3'); }
  { const g = new LessonRun('glinski', GLL[19]); while (g.kind !== 'game') g.next();
    ok(g.side === 0 && g.session.meta.level === 2, 'the hex chess final game is against Knight'); }
}

// Stage 7 audit: every prize in every game can be won, and every game's campaign is full
for (const [list, items] of Object.entries(COSMETICS)) {
  ok(new Set(items.map(x => x.id)).size === items.length, `${list}: prize ids are unique`);
  ok(items.filter(x => x.tier === undefined && x.level === undefined && !x.stars).length === (items === PIECE_SETS ? 3 : 1), `${list}: ${items === PIECE_SETS ? 'three styles are' : 'exactly one prize is'} free from the start`);
  items.forEach(x => {
    if (x.tier !== undefined) ok(x.tier >= 0 && x.tier < CAMPAIGN.tiers.length, `${list}/${x.id}: its tier exists`);
    if (x.level !== undefined) ok(CFG.aiLevels.some(l => l.id === x.level), `${list}/${x.id}: its computer level exists`);
    if (x.stars) ok(x.stars <= 3 * CAMPAIGN.size, `${list}/${x.id}: its stars can be earned in one game's campaign`);
  });
}
// music: three tracks for each game, won with that game's own stars, and every one has a tune to play
{
  const MU = COSMETICS.music;
  for (const v of ['chess', 'shogi', 'tafl', 'glinski']) {
    const mine = MU.filter(m => m.game === v);
    ok(mine.map(m => m.mood).sort().join() === 'culture,jazzy,upbeat', `${v}: a jazzy, an upbeat and a culture track`);
    const pre = { chess: 'c', shogi: 's', tafl: 't', glinski: 'g' }[v], other = v === 'chess' ? 's' : 'c', all = {}, rival = {};
    LESSONS[v].forEach(d => all[d.id] = { stars: 3 });
    for (let i = 1; i <= 20; i++) rival[other + String(i).padStart(2, '0')] = { stars: 3 };
    ok(LESSONS[v].every(d => d.id[0] === pre) && gameStars(v, all) === 60, `${v}: its lessons hold 60 stars`);
    ok(mine.every(m => cosmeticOpen('music', m.id, all)), `${v}: all its tracks open with its own stars`);
    ok(mine.every(m => !cosmeticOpen('music', m.id, rival)), `${v}: another game's stars open none of its tracks`);
  }
  ok(gameStars('brandubh', { t01: { stars: 2 } }) === 2, 'Hnefatafl stars count on either board');
  ok(MU.length === 13 && MU.filter(m => !m.game).length === 1, '13 tracks: Study Hall free plus 12 to win');
  const TR = require(path.resolve(__dirname, '../../www/music.js')).TRACKS;
  ok(MU.every(m => TR[m.id] && typeof TR[m.id].play === 'function' && TR[m.id].chords.length === 4), 'every track in the list has a tune');
  ok(Object.keys(TR).every(id => MU.some(m => m.id === id)), 'every tune is in the list');
}
for (const v of ['chess', 'shogi', 'tafl', 'glinski']) {
  const L = LESSONS[v];
  ok(L && L.length === CAMPAIGN.size && new Set(L.map(d => d.id)).size === CAMPAIGN.size, `${v}: a full campaign of ${CAMPAIGN.size} lessons`);
  const all = {}; L.forEach(d => all[d.id] = { stars: 3 });
  ok(campaignState(v, all).tiers.every(t => t.complete), `${v}: finishing every lesson completes every tier`);
}
{ // LAN play: names and typed addresses (www/net.js)
  const N = require(path.resolve(__dirname, '../../www/net.js'));
  ok(N.lanCleanNick('  Arlo!! the <b>Great</b> ') === 'Arlo the bGr', 'a nickname keeps letters, numbers and spaces, 12 at most');
  ok(N.lanCleanNick('Zoë-2') === 'Zoë-2' && N.lanCleanNick(null) === '', 'accented letters stay; nothing gives an empty name');
  const a = N.lanParseAddr(' 192.168.1.20 '), b = N.lanParseAddr('10.0.0.5:47823');
  ok(a && a.addr === '192.168.1.20' && a.port === 47821, 'an address alone uses the game port');
  ok(b && b.port === 47823, 'an address can carry a port');
  ok(['192.168.1.256', '192.168.1', 'hello', '1.2.3.4:80', '1.2.3.4:99999', ''].every(x => N.lanParseAddr(x) === null), 'bad addresses and ports are refused');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
