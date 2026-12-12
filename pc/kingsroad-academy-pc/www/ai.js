'use strict';
// Kingsroad Academy: the AI player. One search engine shared by every variant.
// Alpha-beta search with iterative deepening and a time limit: it looks 1 move ahead, then 2, then 3...
// until its time runs out, and plays the best move from the deepest search it finished.
//
// It thinks in short slices (CFG.aiSliceMs per animation frame) instead of on a background thread,
// so the board never freezes and it runs the same in a browser and on a phone. The top of the search
// tree is a generator that pauses between slices; the last few plies of each line run as plain fast code.
//
// A variant supplies (see chess.js): aiMoves() aiCaptures() aiDo(m) aiUndo() aiNull() aiUnnull() aiNullOk()
// aiDrawn() noMovesScore(ply) [repeatScore()] evaluate() inCheck() hash() historyHashes() moveOrder(m) moveKey(m) sameMove(a, b)

const AI_INF = 1e9;
const AI_SYNC_DEPTH = 2;    // subtrees this shallow run without pausing (they take a few milliseconds)
const TT_EXACT = 0, TT_LOWER = 1, TT_UPPER = 2;
const aiNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

class AISearch {
  /** pos: a private copy of the position. level: an entry of CFG.aiLevels. history: hashes of earlier positions. */
  constructor(pos, level, history = [], rand = Math.random) {
    this.pos = pos; this.lv = level; this.rand = rand;
    this.history = new Set(history);
    this.path = [];               // hashes along the line being searched (repetition = draw)
    this.tt = new Map();          // transposition table: positions already searched
    this.killers = [];            // per ply: quiet moves that caused a cutoff
    this.hist = new Map();        // history heuristic: quiet moves that tend to be good
    this.nodes = 0; this.stopped = false;
    this.best = null; this.bestScore = 0; this.depthDone = 0;
    this.t0 = aiNow(); this.sliceStart = this.t0; this.sliceMs = Infinity;
    this.done = false;
  }
  timeUp() { return aiNow() - this.t0 > this.lv.timeMs; }

  /** The whole think, as a generator: call next() once per frame until it's done; then read .best. */
  *run() {
    const moves = this.pos.aiMoves();
    this.path = [this.pos.hash()];
    if (!moves.length) { this.done = true; return; }
    this.best = moves[0];
    if (moves.length === 1) { this.done = true; return; }
    if (this.lv.blunder && this.rand() < this.lv.blunder) {
      this.best = moves[Math.floor(this.rand() * moves.length)];
      this.blundered = true; this.done = true; return;
    }
    if (this.lv.margin > 0) { yield* this.pickWithSlips(moves); this.done = true; return; }
    for (let depth = 1; depth <= this.lv.depth; depth++) {
      yield* this.rootSearch(moves, depth);
      if (this.stopped) break;
      this.depthDone = depth;
      if (Math.abs(this.bestScore) > AI_MATE - 200) break; // found a forced mate (or can't avoid one)
      if (this.timeUp()) break;
    }
    this.done = true;
  }

  /** Weak levels: score every move properly, then pick at random among the ones close to the best. */
  *pickWithSlips(moves) {
    const scored = [];
    for (const m of moves) {
      this.pos.aiDo(m); this.path.push(this.pos.hash());
      const s = -(yield* this.search(this.lv.depth - 1, -AI_INF, AI_INF, 1));
      this.path.pop(); this.pos.aiUndo();
      if (this.stopped) break;
      scored.push({ m, s });
    }
    if (!scored.length) return;
    const top = Math.max(...scored.map(x => x.s));
    // never "slip" out of a mate it can see, or into one
    const margin = Math.abs(top) > AI_MATE - 200 ? 0 : this.lv.margin;
    const ok = scored.filter(x => x.s >= top - margin && x.s > -AI_MATE + 200);
    const pick = (ok.length ? ok : scored.filter(x => x.s === top))[Math.floor(this.rand() * (ok.length || 1))];
    this.best = pick.m; this.bestScore = pick.s;
  }

  *rootSearch(moves, depth) {
    const pos = this.pos;
    // previous best first, then by the ordering hints
    const prev = this.best;
    moves.sort((a, b) => (pos.sameMove(b, prev) - pos.sameMove(a, prev)) || (pos.moveOrder(b) - pos.moveOrder(a)));
    let alpha = -AI_INF, bestM = null, bestS = -AI_INF;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      pos.aiDo(m); this.path.push(pos.hash());
      let s;
      if (i === 0) s = -(yield* this.search(depth - 1, -AI_INF, -alpha, 1));
      else {
        s = -(yield* this.search(depth - 1, -alpha - 1, -alpha, 1));
        if (s > alpha && !this.stopped) s = -(yield* this.search(depth - 1, -AI_INF, -alpha, 1));
      }
      this.path.pop(); pos.aiUndo();
      if (this.stopped) break;
      if (s > bestS) { bestS = s; bestM = m; if (s > alpha) alpha = s; }
    }
    // a half-finished depth still counts if it found something better than the previous best
    if (bestM && (!this.stopped || bestS > this.bestScore || !this.depthDone)) { this.best = bestM; this.bestScore = bestS; }
  }

  // ---------------------------------------------------------------- the tree
  /** Checks shared by both kinds of node. Returns a score to stop with, or the node's moves to search. */
  enter(depth, alpha, beta, ply) {
    const pos = this.pos;
    if ((++this.nodes & 1023) === 0 && this.timeUp()) this.stopped = true;
    if (this.stopped) return { cut: 0 };
    if (pos.aiDrawn()) return { cut: 0 };
    const h = pos.hash();
    // a position seen before in the game or in this line: a draw (or whatever the variant says repeating means)
    if (this.history.has(h) || this.path.indexOf(h) < this.path.length - 1) return { cut: pos.repeatScore ? pos.repeatScore() : 0 };
    const e = this.tt.get(h);
    if (e && e.depth >= depth) {
      let s = e.score;
      if (s > AI_MATE - 500) s -= ply; else if (s < -AI_MATE + 500) s += ply;
      if (e.flag === TT_EXACT || (e.flag === TT_LOWER && s >= beta) || (e.flag === TT_UPPER && s <= alpha)) return { cut: s };
    }
    const inCheck = pos.inCheck();
    if (inCheck) depth++; // look one move further when in check
    if (depth <= 0) return { cut: this.qs(alpha, beta, ply) };
    const moves = pos.aiMoves();
    if (!moves.length) return { cut: pos.noMovesScore(ply) };
    this.order(moves, e && e.move, ply);
    return { moves, h, inCheck, depth };
  }
  order(moves, ttMove, ply) {
    const pos = this.pos, k = this.killers[ply] || [];
    for (const m of moves) {
      let v = pos.moveOrder(m);
      if (ttMove && pos.sameMove(m, ttMove)) v = 1e9;
      else if (v > 0) v += 1e6;
      else if ((k[0] && pos.sameMove(m, k[0])) || (k[1] && pos.sameMove(m, k[1]))) v = 9e5;
      else v = this.hist.get(pos.moveKey(m)) || 0;
      m._o = v;
    }
    moves.sort((a, b) => b._o - a._o);
  }
  leave(h, depth, score, alpha0, beta, bestM, ply) {
    let s = score;
    if (s > AI_MATE - 500) s += ply; else if (s < -AI_MATE + 500) s -= ply;
    if (this.tt.size > 400000) this.tt.clear();
    this.tt.set(h, { depth, score: s, flag: score <= alpha0 ? TT_UPPER : score >= beta ? TT_LOWER : TT_EXACT, move: bestM });
  }
  cutoff(m, depth, ply) {
    if (m.cap || m.promo) return;
    const k = this.killers[ply] || (this.killers[ply] = []);
    if (!k[0] || !this.pos.sameMove(k[0], m)) { k[1] = k[0]; k[0] = m; }
    const key = this.pos.moveKey(m);
    this.hist.set(key, Math.min(8e5, (this.hist.get(key) || 0) + depth * depth));
  }
  /** Late move reductions: quiet moves sorted far down the list get a shallower first look;
   *  if one surprises (beats alpha), it's searched again at full depth. */
  reduce(n, m, i, depth) {
    if (i < 3 || depth < 3 || n.inCheck || m.cap || m.promo || m._o >= 9e5) return 0;
    return i >= 10 && depth >= 5 ? 2 : 1;
  }
  nullOk(n, depth, beta, ply) {
    return !n.inCheck && depth >= 3 && ply > 0 && beta < AI_MATE - 500 && beta > -AI_MATE + 500 && this.pos.aiNullOk() && this.pos.evaluate() >= beta;
  }

  /** Pausing node (deep remaining depth): yields when its time slice is used up. */
  *search(depth, alpha, beta, ply) {
    if (depth <= AI_SYNC_DEPTH) return this.ab(depth, alpha, beta, ply);
    if (aiNow() - this.sliceStart > this.sliceMs) yield;
    const n = this.enter(depth, alpha, beta, ply);
    if (n.cut !== undefined) return n.cut;
    depth = n.depth;
    const pos = this.pos, alpha0 = alpha;
    if (this.nullOk(n, depth, beta, ply)) {
      pos.aiNull();
      const s = -(yield* this.search(depth - 3, -beta, -beta + 1, ply + 1));
      pos.aiUnnull();
      if (this.stopped) return 0;
      if (s >= beta) return beta;
    }
    let best = -AI_INF, bestM = null;
    for (let i = 0; i < n.moves.length; i++) {
      const m = n.moves[i];
      pos.aiDo(m); this.path.push(pos.hash());
      let s;
      if (i === 0) s = -(yield* this.search(depth - 1, -beta, -alpha, ply + 1));
      else {
        const r = this.reduce(n, m, i, depth);
        s = -(yield* this.search(depth - 1 - r, -alpha - 1, -alpha, ply + 1));
        if (r && s > alpha && !this.stopped) s = -(yield* this.search(depth - 1, -alpha - 1, -alpha, ply + 1));
        if (s > alpha && s < beta && !this.stopped) s = -(yield* this.search(depth - 1, -beta, -alpha, ply + 1));
      }
      this.path.pop(); pos.aiUndo();
      if (this.stopped) return 0;
      if (s > best) { best = s; bestM = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) { this.cutoff(m, depth, ply); break; }
    }
    this.leave(n.h, depth, best, alpha0, beta, bestM, ply);
    return best;
  }

  /** Plain node (shallow remaining depth): the same search without pausing. */
  ab(depth, alpha, beta, ply) {
    const n = this.enter(depth, alpha, beta, ply);
    if (n.cut !== undefined) return n.cut;
    depth = n.depth;
    const pos = this.pos, alpha0 = alpha;
    if (this.nullOk(n, depth, beta, ply)) {
      pos.aiNull();
      const s = -this.ab(depth - 3, -beta, -beta + 1, ply + 1);
      pos.aiUnnull();
      if (this.stopped) return 0;
      if (s >= beta) return beta;
    }
    let best = -AI_INF, bestM = null;
    for (let i = 0; i < n.moves.length; i++) {
      const m = n.moves[i];
      pos.aiDo(m); this.path.push(pos.hash());
      let s;
      if (i === 0) s = -this.ab(depth - 1, -beta, -alpha, ply + 1);
      else {
        const r = this.reduce(n, m, i, depth);
        s = -this.ab(depth - 1 - r, -alpha - 1, -alpha, ply + 1);
        if (r && s > alpha && !this.stopped) s = -this.ab(depth - 1, -alpha - 1, -alpha, ply + 1);
        if (s > alpha && s < beta && !this.stopped) s = -this.ab(depth - 1, -beta, -alpha, ply + 1);
      }
      this.path.pop(); pos.aiUndo();
      if (this.stopped) return 0;
      if (s > best) { best = s; bestM = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) { this.cutoff(m, depth, ply); break; }
    }
    this.leave(n.h, depth, best, alpha0, beta, bestM, ply);
    return best;
  }

  /** Quiet-down search: at the end of a line, keep playing captures so it never stops mid-trade. */
  qs(alpha, beta, ply) {
    if ((++this.nodes & 1023) === 0 && this.timeUp()) this.stopped = true;
    if (this.stopped) return 0;
    const pos = this.pos, stand = pos.evaluate();
    if (stand >= beta || ply > 60) return stand;
    if (stand > alpha) alpha = stand;
    const caps = pos.aiCaptures();
    for (const m of caps) m._o = pos.moveOrder(m);
    caps.sort((a, b) => b._o - a._o);
    for (const m of caps) {
      pos.aiDo(m);
      const s = -this.qs(-beta, -alpha, ply + 1);
      pos.aiUndo();
      if (this.stopped) return 0;
      if (s >= beta) return s;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }
}

/** Thinks to the end in one go (for tests and tools). Returns the search, with .best set. */
function aiThinkNow(pos, level, history, rand) {
  const s = new AISearch(pos, level, history, rand), g = s.run();
  while (!g.next().done) { /* no slices in one go */ }
  return s;
}

if (typeof module !== 'undefined') module.exports = { AISearch, aiThinkNow };
