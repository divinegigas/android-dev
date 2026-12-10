// The puzzle checker: replays every chess and shogi lesson step by step and checks it can be played as written.
//   - every fen loads; intro, expected, reply and solution moves are legal; goals are met within par
//   - a move that gives check (and isn't mate) has a scripted reply, so the other side never "passes" in check
// For tactics lessons (tier 2 and up), and the real-game SITUATIONS of Tier 1, the engine also checks each move
// (except teaching moves marked `free`):
//   - the expected move is the best move (or as good as it, within TOL)
//   - no move left out of `expect` is just as good (the player would be told "wrong" for a right idea); with
//     `show`, only moves to a glowing square count; a mate only counts as "as good" if it is just as fast
//   - the scripted reply is a sensible defence (warning only: a lesson may show a typical reply instead)
// Run from the game folder: node tools/test/puzzle-check.js [lessonId] [-v]
'use strict';
const path = require('path');
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/game.js')));
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/chess.js')));
const { AISearch } = require(path.resolve(__dirname, '../../www/ai.js'));
require(path.resolve(__dirname, '../../www/lessons-chess.js'));
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/shogi.js')));
require(path.resolve(__dirname, '../../www/lessons-shogi.js'));

const DEPTH = 5;          // plies the engine looks ahead for each root move (plus captures to the end)
const TOL = 60;           // centipawns: a move within this of the best counts as "as good"
const REPLY_TOL = 150;    // a reply this much worse than the best defence gets a warning
const only = process.argv.find(a => /^[cs]\d\d$/.test(a));
const verbose = process.argv.includes('-v');

let errors = 0, warnings = 0;
const err = (where, msg) => { errors++; console.log('ERROR', where, msg); };
const warn = (where, msg) => { warnings++; console.log('warn ', where, msg); };

/** Scores every legal move for the side to move (its own point of view). */
function scoreMoves(pos, depth) {
  const s = new AISearch(pos, { depth, timeMs: 1e9, margin: 0, blunder: 0 }, pos.historyHashes());
  s.path = [pos.hash()];
  const out = [];
  for (const m of pos.aiMoves()) {
    const id = pos.moveId(m);
    pos.aiDo(m); s.path.push(pos.hash());
    const g = s.search(depth - 1, -1e9, 1e9, 1); let r;
    do r = g.next(); while (!r.done);
    s.path.pop(); pos.aiUndo();
    out.push({ id, v: -r.value });
  }
  return out.sort((a, b) => b.v - a.v);
}
// Shogi has no engine yet: a small search that counts material (pieces on the board and in hand), two full plies
// (your move, the reply) and then captures until things go quiet. Enough to see a free piece, a recapture or a fork.
const SG_MATE = AI_MATE;
function sgEval(pos) {
  let v = 0;
  for (let c = 0; c < 81; c++) { const p = pos.board[c]; if (p) v += (sgSide(p) === pos.turn ? 1 : -1) * SG_VALUE[sgKind(p)]; }
  for (let k = 1; k < 8; k++) v += (pos.hand[pos.turn][k] - pos.hand[1 - pos.turn][k]) * SG_VALUE[k];
  return v * 100;
}
function sgSearch(pos, depth, a, b, ply) {
  const moves = pos.legalMoves();
  if (!moves.length) return -SG_MATE + ply;
  let best = -Infinity;
  if (depth <= 0) { best = sgEval(pos); if (best >= b) return best; if (best > a) a = best; }
  for (const m of moves) {
    if (depth <= 0 && !m.cap) continue;
    if (depth <= 0 && ply > 6) break;
    pos._do(m); const v = -sgSearch(pos, depth - 1, -b, -a, ply + 1); pos._undo();
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= b) break;
  }
  return best;
}
function scoreShogi(pos) {
  const out = [];
  for (const m of pos.legalMoves()) {
    const id = pos.moveId(m);
    pos._do(m); const v = -sgSearch(pos, 1, -1e9, 1e9, 1); pos._undo();
    out.push({ id, v });
  }
  return out.sort((x, y) => y.v - x.v);
}

const fmt = v => Math.abs(v) > AI_MATE - 500 ? (v > 0 ? 'mate' : '-mate') : (v > 0 ? '+' : '') + v;

for (const [variant, def] of LESSONS.chess.map(d => ['chess', d]).concat(LESSONS.shogi.map(d => ['shogi', d]))) {
  if (only && def.id !== only) continue;
  const V = VARIANTS[variant], run = new LessonRun(variant, def);
  let ok = true;
  while (!run.complete) {
    const st = run.step, where = `${def.id} step ${run.i + 1}:`, s = run.session;
    if (!st.say) err(where, 'no say text');
    if (run.kind === 'game') { run.next(); continue; }
    if (st.intro) {
      if (!s.legal().some(m => s.pos.moveId(m) === st.intro)) { err(where, `intro ${st.intro} is illegal`); ok = false; break; }
      s.play(st.intro); run.introDone();
    }
    for (const sq of st.show || []) if (V.grid.cellOf(sq) < 0) err(where, `bad square ${sq}`);
    if (st.showMoves && V.grid.cellOf(st.showMoves) < 0) err(where, `bad showMoves ${st.showMoves}`);
    for (const a of st.arrows || []) if (V.grid.cellOf(a.slice(0, 2)) < 0 || V.grid.cellOf(a.slice(2, 4)) < 0) err(where, `bad arrow ${a}`);
    const tactics = (def.tier >= 2 || /^SITUATION/.test(run.part || '')) && !st.free; // `free`: a teaching move, several would do
    if (run.kind === 'read') { run.next(); continue; }
    if (run.kind === 'goal') {
      for (const id of st.solution) {
        if (!s.legal().some(m => s.pos.moveId(m) === id)) { err(where, `solution move ${id} is illegal`); ok = false; break; }
        s.play(id); const r = run.played(id);
        if (r === 'done') break;
        if (!s.result) s.passTurn();
      }
      if (!run.stepDone) { err(where, 'solution does not reach the goal'); ok = false; break; }
      if (st.solution.length > st.par) err(where, 'solution is longer than par');
      run.next(); continue;
    }
    // a move step
    const e = st.expect;
    // a list may hold answers for several earlier choices (d4e5 or f4e5): at least one must be legal
    if (Array.isArray(e) && !e.some(id => s.legal().some(m => s.pos.moveId(m) === id))) err(where, `no expected move is legal (${e.join(' ')})`);
    const answers = s.legal().map(m => s.pos.moveId(m)).filter(id => { s.play(id); const y = run.matches(id); s.undo(); return y; });
    if (!answers.length) { err(where, 'no move completes this step'); ok = false; break; }
    if (tactics) {
      const scores = variant === 'shogi' ? scoreShogi(new Shogi(s.pos.toString())) : scoreMoves(new Chess(s.pos.toString()), DEPTH);
      const best = scores[0].v, okSet = new Set(answers);
      const worstAnswer = Math.min(...scores.filter(x => okSet.has(x.id)).map(x => x.v));
      if (verbose) console.log('     ', where, 'accepted:', answers.join(' '), '|', scores.slice(0, 5).map(x => `${x.id} ${fmt(x.v)}`).join(', '));
      // a mate is only as good as a mate just as fast; anything else within TOL counts as "as good"
      const mate = v => Math.abs(v) > AI_MATE - 500;
      const asGood = (v, ref) => mate(ref) ? v >= ref : v >= ref - TOL;
      if (!asGood(worstAnswer, best)) err(where, `an accepted move scores ${fmt(worstAnswer)} but ${scores[0].id} scores ${fmt(best)}`);
      // other moves just as good would be called wrong: a problem, unless the step's glowing squares point
      // the player somewhere else
      const shown = st.show ? new Set(st.show) : null;
      for (const x of scores) {
        if (okSet.has(x.id) || !asGood(x.v, best) || x.v <= 150) continue;
        if (shown && !shown.has(x.id.slice(2, 4))) continue;
        err(where, `${x.id} (${fmt(x.v)}) is as good as the answer but would be called wrong`);
      }
    }
    // every accepted move must work with the scripted reply
    for (const id of answers) {
      s.play(id);
      if (st.reply) {
        if (s.result) err(where, `after ${id} the game is over, but a reply is scripted`);
        else if (!s.legal().some(m => s.pos.moveId(m) === st.reply)) err(where, `reply ${st.reply} is illegal after ${id}`);
      } else if (!s.result && s.pos.inCheck()) err(where, `${id} gives check: it needs a scripted reply`);
      s.undo();
    }
    // play the main answer on
    const id = run.answer();
    s.play(id);
    if (run.played(id) !== 'done') { err(where, `answer ${id} not accepted`); ok = false; break; }
    if (st.reply && !s.result) {
      if (tactics) {
        const scores = variant === 'shogi' ? scoreShogi(new Shogi(s.pos.toString())) : scoreMoves(new Chess(s.pos.toString()), DEPTH - 1);
        const mine = scores.find(x => x.id === st.reply);
        if (verbose) console.log('      reply:', scores.slice(0, 4).map(x => `${x.id} ${fmt(x.v)}`).join(', '));
        if (mine && !st.typical && mine.v < scores[0].v - REPLY_TOL) warn(where, `reply ${st.reply} (${fmt(mine.v)}) is weaker than ${scores[0].id} (${fmt(scores[0].v)})`);
      }
      s.play(st.reply);
    } else if (!s.result) s.passTurn();
    run.next();
    if (!run.complete && !run.step.fen && s.result) { err(where, 'the game ended but the next step continues the position'); ok = false; break; }
  }
  console.log(ok ? 'ok   ' : 'FAIL ', def.id, def.title, `(${def.steps.length} steps)`);
}
console.log(errors ? `${errors} errors` : 'no errors', warnings ? `, ${warnings} warnings` : '');
process.exit(errors ? 1 : 0);
