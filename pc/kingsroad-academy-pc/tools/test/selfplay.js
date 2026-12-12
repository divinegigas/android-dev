// Self-play playtest: plays many whole games of every variant through the real rules (Session) and the real
// computer player, looking for crashes, stalls and illegal states. No screen: this checks the rules and the AI.
// Run from the game folder: node tools/test/selfplay.js [random games per variant] [ai games per variant] [variants]
//   e.g. node tools/test/selfplay.js 200 6 chess,tafl
// Every random game checks, at every move:
//   - the position's text form loads back to the same position (same legal moves, same side to move)
//   - make + undo puts the position back exactly (text and hash)
//   - the game is over exactly when there are no legal moves, or a rule (draw, escape...) says so
//   - every legal move is playable through Session.play, and the notation for it is not empty
// Computer games (Pupil / Squire / Knight against each other, short thinking time) check that the computer
// always answers with a legal move and that games finish.
'use strict';
const path = require('path');
const WWW = path.resolve(__dirname, '../../www/');
for (const f of ['game.js', 'chess.js', 'shogi.js', 'tafl.js', 'glinski.js', 'ai.js']) {
  try { Object.assign(globalThis, require(WWW + '/' + f)); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
}

function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const CAP = { chess: 500, shogi: 600, tafl: 700, brandubh: 500, glinski: 600 };
const N = +process.argv[2] || 100, NAI = process.argv[3] !== undefined ? +process.argv[3] : 4;
const want = process.argv[4] ? process.argv[4].split(',') : Object.keys(VARIANTS);
// every ending the screen can name (REASONS in art.js)
const KNOWN_ENDINGS = (() => { const src = require('fs').readFileSync(WWW + '/art.js', 'utf8'); const m = /const REASONS = \{([\s\S]*?)\};/.exec(src); return [...m[1].matchAll(/(\w+):/g)].map(x => x[1]); })();
let failures = 0;
const fail = (v, g, msg) => { failures++; if (failures < 40) console.log(`FAIL ${v} game ${g}: ${msg}`); };

function randomGames(v) {
  const V = VARIANTS[v], reasons = {};
  let plies = 0, t0 = Date.now();
  for (let g = 0; g < N; g++) {
    const r = mulberry(7000 + g), s = new Session(v);
    try {
      while (!s.result && s.moves.length < CAP[v]) {
        const ms = s.legal();
        if (!ms.length) { fail(v, g, `no legal moves but no result at ply ${s.moves.length}: ${s.pos.toString()}`); break; }
        // text form round trip
        const txt = s.pos.toString(), copy = new V(txt);
        if (copy.toString() !== txt) fail(v, g, `toString round trip changed ${txt} -> ${copy.toString()}`);
        if (copy.turn !== s.pos.turn) fail(v, g, `round trip changed the side to move at ${txt}`);
        const ids = ms.map(m => s.pos.moveId(m)).sort().join(' ');
        const ids2 = copy.legalMoves().map(m => copy.moveId(m)).sort().join(' ');
        // (a loaded copy forgets the history, so moves that depend on repetition may differ: only compare when no repeats matter)
        if (ids !== ids2 && v !== 'shogi') fail(v, g, `round trip changed the legal moves at ${txt}`);
        // make + undo on every 7th move list, every move
        if (s.moves.length % 7 === 0 && s.pos.hash) {
          const h = s.pos.hash();
          for (const m of ms) {
            const n = s.pos.san(m);
            if (!n) fail(v, g, `empty notation for ${s.pos.moveId(m)} at ${txt}`);
            s.pos.make(m); s.pos.undo();
            if (s.pos.toString() !== txt || s.pos.hash() !== h) { fail(v, g, `make/undo of ${s.pos.moveId(m)} did not restore ${txt}`); break; }
          }
        }
        const m = ms[Math.floor(r() * ms.length)];
        if (!s.play(s.pos.moveId(m))) { fail(v, g, `Session refused its own legal move ${s.pos.moveId(m)} at ${txt}`); break; }
      }
      // over exactly when there are no moves (or a rule says so)
      if (s.result) {
        if (!KNOWN_ENDINGS.includes(s.result.reason)) fail(v, g, `ending reason the screen has no words for: ${s.result.reason}`);
        reasons[s.result.reason] = (reasons[s.result.reason] || 0) + 1;
        // a finished game restores from its save to the same result
        const back = Session.restore(s.serialize());
        if (!back || JSON.stringify(back.result) !== JSON.stringify(s.result)) fail(v, g, 'saved game did not restore to the same ending');
        // and undo reopens it
        s.undo(); if (s.result && s.moves.length) { /* a position can be over before the last move only by a bug */ fail(v, g, 'undo of the final move left the game over'); }
      } else reasons['(move cap ' + CAP[v] + ')'] = (reasons['(move cap ' + CAP[v] + ')'] || 0) + 1;
      plies += s.moves.length;
    } catch (e) { fail(v, g, 'crash: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); }
  }
  console.log(`${v.padEnd(9)} random x${N}: ${(plies / N).toFixed(0)} plies avg, ${((Date.now() - t0) / 1000).toFixed(1)} s, endings ${JSON.stringify(reasons)}`);
}

function aiGames(v) {
  if (!NAI) return;
  const V = VARIANTS[v], pairs = [['beginner', 'casual'], ['casual', 'club'], ['club', 'beginner']], reasons = {};
  let t0 = Date.now(), plies = 0, slow = 0;
  for (let g = 0; g < NAI; g++) {
    const [a, b] = pairs[g % pairs.length], r = mulberry(99 + g), s = new Session(v);
    const lv = id => Object.assign({}, CFG.aiLevels.find(l => l.id === id), { timeMs: 150 });
    try {
      while (!s.result && s.moves.length < CAP[v]) {
        const who = s.turn === g % 2 ? a : b, t = Date.now();
        const res = aiThinkNow(new V(s.pos.toString()), lv(who), s.pos.historyHashes ? s.pos.historyHashes() : [], r);
        if (Date.now() - t > 2000) slow++;
        if (!res.best) { fail(v, 'ai' + g, `computer found no move at ${s.pos.toString()}`); break; }
        const id = s.pos.moveId(res.best);
        if (!s.play(id)) { fail(v, 'ai' + g, `computer played an illegal move ${id} at ${s.pos.toString()}`); break; }
      }
      const why = s.result ? s.result.reason : '(move cap)';
      reasons[why] = (reasons[why] || 0) + 1; plies += s.moves.length;
    } catch (e) { fail(v, 'ai' + g, 'crash: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); }
  }
  console.log(`${v.padEnd(9)} computer x${NAI}: ${(plies / NAI).toFixed(0)} plies avg, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${slow} slow thinks, endings ${JSON.stringify(reasons)}`);
}

for (const v of want) { if (!VARIANTS[v]) { console.log('no variant ' + v); continue; } randomGames(v); aiGames(v); }
console.log(failures ? `${failures} FAILURES` : 'self-play: no problems found');
process.exit(failures ? 1 : 0);
