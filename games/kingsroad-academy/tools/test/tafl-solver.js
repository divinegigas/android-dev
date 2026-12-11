// Small exact searches for Hnefatafl puzzles (used by puzzle-check.js, and handy when writing a lesson).
// They work on a Tafl position object (VARIANTS.tafl) and leave it as they found it.
//   winNow(pos)          a move that wins on the spot for the side to move, or null
//   forcedWin(pos, n)    a move after which the side to move wins within n of its own moves whatever the other
//                        side does, or null (n = 1 is winNow)
//   forcedCapture(pos)   true if, whatever the side to move does, the OTHER side can then capture something (or win)
//   threats(pos)         after a pass: what the side NOT to move could do next (wins and captures), for explaining
// Run it to look at a position:  node tools/test/tafl-solver.js "kf6 Ae5 ..." a|d
'use strict';

const wonBy = (pos, side) => { const r = pos.result(); return r ? (r.winner === side ? 1 : -1) : 0; };

function winNow(pos, fast) {
  const me = pos.turn;
  for (const m of fast ? quick(pos) : pos.legalMoves()) {
    pos.make(m); const w = wonBy(pos, me) > 0; pos.undo();
    if (w) return m;
  }
  return null;
}

// fast: only the moves that can win at once by escape or king capture (edge forts and rings are not looked for)
function quick(pos) {
  const k = pos.kings[1], n = Math.round(Math.sqrt(pos.board.length));
  if (pos.turn === 1) return pos.legalMoves().filter(m => m.p === 'k');
  return pos.legalMoves().filter(m => Math.abs((m.to % n) - (k % n)) + Math.abs(((m.to / n) | 0) - ((k / n) | 0)) === 1);
}

/** Can the side to move force a win within n of its own moves? Returns the first move that does, or null.
 *  fast: the last move only looks for escapes and king captures (see quick). */
function forcedWin(pos, n, fast) {
  const me = pos.turn, moves = pos.legalMoves();
  // king moves and moves next to the king first: they are the ones that usually win
  for (const m of moves) {
    pos.make(m);
    let ok = wonBy(pos, me);
    if (ok === 0 && n > 1) ok = pos.legalMoves().every(o => {
      pos.make(o); const r = wonBy(pos, me); const y = r > 0 || (r === 0 && !!(n - 1 === 1 && fast ? winNow(pos, true) : forcedWin(pos, n - 1, fast))); pos.undo(); return y;
    }) ? 1 : 0;
    pos.undo();
    if (ok > 0) return m;
  }
  return null;
}

/** After any move of the side to move, can the other side then capture something (or win) at once? */
function forcedCapture(pos) {
  const them = 1 - pos.turn;
  return pos.legalMoves().every(o => {
    pos.make(o);
    const r = pos.result();
    const y = r ? r.winner === them : pos.legalMoves().some(m => {
      if (m.caps.length) return true;
      pos.make(m); const w = wonBy(pos, them) > 0; pos.undo(); return w;
    });
    pos.undo();
    return y;
  });
}

/** Moves after which the other side cannot force a win within two of its moves (fast check). */
function guards(pos) {
  const out = [];
  for (const m of pos.legalMoves()) { pos.make(m); if (!pos.result() && !forcedWin(pos, 2, true)) out.push(pos.moveId(m)); pos.undo(); }
  return out;
}

module.exports = { winNow, forcedWin, forcedCapture, guards };

if (require.main === module) {
  const path = require('path');
  Object.assign(globalThis, require(path.resolve(__dirname, '../../www/game.js')));
  Object.assign(globalThis, require(path.resolve(__dirname, '../../www/chess.js')));
  Object.assign(globalThis, require(path.resolve(__dirname, '../../www/tafl.js')));
  const { tf } = require(path.resolve(__dirname, '../../www/lessons-tafl.js'));
  const pos = new VARIANTS.tafl(tf(process.argv[2], process.argv[3] || 'a'));
  const me = pos.turn;
  console.log(pos.toString());
  const wins = [], caps = [];
  for (const m of pos.legalMoves()) {
    pos.make(m); const r = pos.result(); pos.undo();
    if (r && r.winner === me) wins.push(pos.moveId(m) + ' (' + r.reason + ')');
    else if (m.caps.length) caps.push(pos.san(m));
  }
  console.log('wins now:', wins.join(' ') || '-');
  console.log('captures:', caps.join(' ') || '-');
  const f2 = [];
  for (const m of pos.legalMoves()) {
    pos.make(m);
    if (!pos.result()) {
      const ok = pos.legalMoves().every(o => { pos.make(o); const r = pos.result(); const y = r ? r.winner === me : !!winNow(pos); pos.undo(); return y; });
      if (ok) f2.push(pos.moveId(m));
    }
    pos.undo();
  }
  console.log('forced win in 2:', f2.join(' ') || '-');
  if (process.argv.includes('-g')) console.log('guards (stop a win in 2):', guards(pos).join(' ') || '-');
  // the other side's threats if we passed
  pos.passTurn();
  const tw = [], tc = [], them = pos.turn;
  for (const m of pos.legalMoves()) { pos.make(m); const r = pos.result(); pos.undo(); if (r && r.winner === them) tw.push(pos.moveId(m)); else if (m.caps.length) tc.push(pos.san(m)); }
  console.log('their threats if you pass: wins', tw.join(' ') || '-', '| captures', tc.join(' ') || '-');
}
