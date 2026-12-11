// The puzzle checker: replays every chess, shogi, Hnefatafl and hex chess lesson step by step and checks it can be played as written.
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
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/tafl.js')));
require(path.resolve(__dirname, '../../www/lessons-tafl.js'));
const { winNow, forcedWin, forcedCapture } = require('./tafl-solver.js');
Object.assign(globalThis, require(path.resolve(__dirname, '../../www/glinski.js')));
require(path.resolve(__dirname, '../../www/lessons-glinski.js'));

const DEPTH = 5;          // plies the engine looks ahead for each root move (plus captures to the end)
const TOL = 60;           // centipawns: a move within this of the best counts as "as good"
const REPLY_TOL = 150;    // a reply this much worse than the best defence gets a warning
const only = process.argv.find(a => /^[cstg]\d\d$/.test(a));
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
const SHOGI_DEPTH = 4;    // shogi has far more moves per position: one ply less
const HEX_DEPTH = 4;      // hex chess too
/** The engine's scores for a lesson position, at the depth that suits its game. */
const engineScores = (variant, str, less = 0) => variant === 'shogi' ? scoreMoves(new Shogi(str), SHOGI_DEPTH - less)
  : variant === 'glinski' ? scoreMoves(new Glinski(str), HEX_DEPTH - less) : scoreMoves(new Chess(str), DEPTH - less);
const toCell = id => id.match(/[a-z]\d+|\d[a-i]/g).pop(); // where a move lands: 'e2e4' e4, 'f9f10q' f10, a drop 'P*5e' 5e

const fmt = v => Math.abs(v) > AI_MATE - 500 ? (v > 0 ? 'mate' : '-mate') : (v > 0 ? '+' : '') + v;

for (const [variant, def] of LESSONS.chess.map(d => ['chess', d]).concat(LESSONS.shogi.map(d => ['shogi', d]), LESSONS.tafl.map(d => ['tafl', d]), LESSONS.glinski.map(d => ['glinski', d]))) {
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
    for (const a of st.arrows || []) { const sq = a.match(/[a-z]\d+|\d[a-i]/g) || []; if (sq.length !== 2 || sq.some(q => V.grid.cellOf(q) < 0)) err(where, `bad arrow ${a}`); }
    // (Hnefatafl has no engine yet: its situations get the simpler check below)
    const tactics = variant !== 'tafl' && (def.tier >= 2 || /^SITUATION/.test(run.part || '')) && !st.free; // `free`: a teaching move, several would do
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
    if (variant === 'tafl' && !st.free) {
      // Hnefatafl (no engine scores here, so exact searches instead):
      //  - if the answer wins or captures, no other move may win, or capture as many, and be called wrong
      const effect = id => { const m = s.pos.parseMove(id); s.play(id); const w = !!s.result && s.result.winner === run.side; s.undo(); return w ? 100 : m.caps.length; };
      const okSet = new Set(answers), best = Math.min(...answers.map(effect));
      const shown = st.show ? new Set(st.show) : null, inShow = id => !shown || shown.has(id.match(/[a-z]\d+|\d[a-i]/g)[1]);
      if (best > 0) for (const m of s.legal()) { const id = s.pos.moveId(m); if (!okSet.has(id) && effect(id) >= best) err(where, `${id} ${best === 100 ? 'wins' : best > 1 ? `captures ${effect(id)}` : 'captures'} too but would be called wrong`); }
      //  - a quiet answer with a reply, before a step that wins or captures: the answer must force that, whatever
      //    the other side replies, and no other move may force it too and be called wrong
      const next = def.steps[run.i + 1];
      const goal = st.reply && next && !next.fen && next.expect ? (next.expect === 'win' ? 'win' : 'capture') : null;
      if (goal && best === 0) {
        const me = run.side;
        const forces = id => {
          s.play(id); const p = new V(s.pos.toString()); s.undo();
          if (p.result()) return false;
          if (goal === 'capture') return forcedCapture(p);
          return p.legalMoves().every(o => { p.make(o); const r = p.result(); const y = r ? r.winner === me : !!winNow(p); p.undo(); return y; });
        };
        for (const id of answers) if (!forces(id)) err(where, `${id} does not force a ${goal === 'win' ? 'win' : 'capture'} next move: the other side has a defence`);
        for (const m of s.legal()) { const id = s.pos.moveId(m); if (!okSet.has(id) && inShow(id) && effect(id) === 0 && forces(id)) err(where, `${id} also forces a ${goal} but would be called wrong`); }
      }
      //  - `guard`: after the answer the other side cannot win within two of its moves (and could, if you passed)
      if (st.guard) {
        const after = id => { s.play(id); const p = new V(s.pos.toString()); s.undo(); return p; };
        for (const id of answers) { const p = after(id); if (!p.result() && forcedWin(p, 2)) err(where, `after ${id} the other side still wins with ${p.moveId(forcedWin(p, 2))}`); }
        for (const m of s.legal()) {
          const id = s.pos.moveId(m); if (okSet.has(id) || !inShow(id)) continue;
          const p = after(id); if (!p.result() && !forcedWin(p, 2, true)) err(where, `${id} stops the threat too but would be called wrong`);
        }
        const pass = new V(s.pos.toString()); pass.passTurn();
        if (!forcedWin(pass, 2)) warn(where, 'guard: there was no threat to stop');
      }
    }
    if (tactics) {
      const scores = engineScores(variant, s.pos.toString());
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
        if (shown && !shown.has(toCell(x.id))) continue;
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
        const scores = engineScores(variant, s.pos.toString(), 1);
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
