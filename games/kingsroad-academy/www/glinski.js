'use strict';
// Kingsroad Academy: the rules of Gliński's hexagonal chess (1936), on a board of 91 hexagons.
// Uses the shared core in game.js (HexGrid, VARIANTS) and chess.js's piece numbers (PAWN .. KING, BLACK).
//
// The rules, in short:
//   - Files a..l (no j), 11 of them; the middle file f is 11 cells long. Ranks count up from the bottom of each file.
//   - Three cell shades; each side has three bishops, one per shade.
//   - Rook: along the six straight lines (through the sides of a hexagon). Bishop: along the six diagonals (through
//     the corners, staying on one shade). Queen: both. King: one step in any of those twelve directions. No castling.
//   - Knight: two steps along a straight line, then one step to the side at 60 degrees (twelve targets); it jumps.
//   - Pawn: one cell straight forward (two from any of its side's pawn starting cells, if both are empty);
//     captures one cell forward at 60 degrees to either side; en passant after a two-cell move;
//     promotes on the last cell of its file (queen, rook, bishop or knight).
//   - Checkmate wins. Stalemate also wins, for the side that gives it (in tournaments it is worth 3/4 of a point).
//   - Draws: threefold repetition, fifty moves with no capture or pawn move, too little material.
//
// Positions are written file by file, a to l, each from the bottom up, '/' between files; digits count empty
// cells (they can be 10 or 11). Then the side to move (w/b), the en passant cell (or -), the 50-move counter and
// the move number. Example: the start is Glinski.START below.

const GH = new HexGrid(5);
const GL_FILES = 'abcdefghikl';
const GL_PIECES = ' pnbrqk';
const GL_NORMAL = 0, GL_DOUBLE = 1, GL_EP = 2;
const GL_FWD = [[0, 1], [0, -1]];                           // straight forward, for white and black
const GL_CAP = [[[1, 0], [-1, 1]], [[-1, 0], [1, -1]]];      // the two capture directions, for white and black
const GT = (() => {
  const t = { rays: [], knight: [], king: [], pawnCap: [[], []], pawnFrom: [[], []], fwd: [[], []], center: [], edge: [] };
  const all = GH.dirs.orth.concat(GH.dirs.diag); // 0..5 straight lines, 6..11 diagonals
  const knightDirs = [];
  const o = GH.dirs.orth;
  for (let i = 0; i < 6; i++) for (const j of [(i + 1) % 6, (i + 5) % 6]) knightDirs.push([2 * o[i][0] + o[j][0], 2 * o[i][1] + o[j][1]]);
  for (let c = 0; c < GH.size; c++) {
    t.rays[c] = all.map(d => GH.ray(c, d));
    t.knight[c] = knightDirs.map(d => GH.step(c, d)).filter(n => n >= 0);
    t.king[c] = all.map(d => GH.step(c, d)).filter(n => n >= 0);
    for (let s = 0; s < 2; s++) {
      t.pawnCap[s][c] = GL_CAP[s].map(d => GH.step(c, d)).filter(n => n >= 0);
      t.fwd[s][c] = GH.step(c, GL_FWD[s]);
    }
    const q = GH.q[c], r = GH.r[c];
    t.center[c] = 5 - Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); // 5 in the middle, 0 on the edge
  }
  for (let c = 0; c < GH.size; c++) for (let s = 0; s < 2; s++) t.pawnFrom[s][c] = t.pawnCap[1 - s][c]; // where a pawn of side s attacks c from
  return t;
})();
// the pawns' starting cells (a pawn on one of its own side's may move two cells)
const GL_PAWN_HOME = [new Set(['b1', 'c2', 'd3', 'e4', 'f5', 'g4', 'h3', 'i2', 'k1'].map(n => GH.cellOf(n))),
  new Set(['b7', 'c7', 'd7', 'e7', 'f7', 'g7', 'h7', 'i7', 'k7'].map(n => GH.cellOf(n)))];
// how far a pawn has come: cells moved forward from the start (for the evaluation)
const glAdvance = (c, s) => { let n = 0; for (let x = c; x >= 0 && !GL_PAWN_HOME[s].has(x); x = GH.step(x, GL_FWD[1 - s])) n++; return n; };

class Glinski {
  constructor(str) { this.load(str || Glinski.START); }

  // ------------------------------------------------------------ position strings
  load(str) {
    const parts = str.trim().split(/\s+/);
    const files = parts[0].split('/');
    if (files.length !== 11) throw new Error('bad position: ' + str);
    this.board = new Array(GH.size).fill(0);
    this.kings = [-1, -1];
    files.forEach((col, fi) => {
      const len = 11 - Math.abs(fi - 5);
      let k = 0;
      for (const tok of col.match(/\d+|[a-zA-Z]/g) || []) {
        if (/\d/.test(tok)) { k += +tok; continue; }
        const t = GL_PIECES.indexOf(tok.toLowerCase());
        if (t < 1 || k >= len) throw new Error('bad position: ' + str);
        const c = GH.cellOf(GL_FILES[fi] + (k + 1)), p = t | (tok === tok.toLowerCase() ? BLACK : 0);
        this.board[c] = p;
        if (t === KING) this.kings[sideOf(p)] = c;
        k++;
      }
      if (k > len) throw new Error('bad position: ' + str);
    });
    this.turn = parts[1] === 'b' ? 1 : 0;
    this.ep = parts[2] && parts[2] !== '-' ? GH.cellOf(parts[2]) : -1;
    this.half = parseInt(parts[3] || '0', 10) || 0;
    this.full = parseInt(parts[4] || '1', 10) || 1;
    this.stack = [];
    this.keys = [this.key()];
  }
  toString() {
    const cols = [];
    for (let fi = 0; fi < 11; fi++) {
      const len = 11 - Math.abs(fi - 5);
      let s = '', gap = 0;
      for (let k = 1; k <= len; k++) {
        const p = this.board[GH.cellOf(GL_FILES[fi] + k)];
        if (!p) { gap++; continue; }
        if (gap) { s += gap; gap = 0; }
        const ch = GL_PIECES[typeOf(p)];
        s += sideOf(p) ? ch : ch.toUpperCase();
      }
      cols.push(s + (gap || ''));
    }
    return `${cols.join('/')} ${this.turn ? 'b' : 'w'} ${this.ep >= 0 ? GH.name(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  key() {
    let ep = '';
    if (this.ep >= 0 && this.legalMoves().some(m => m.kind === GL_EP)) ep = this.ep;
    return this.board.join(',') + '|' + this.turn + '|' + ep;
  }

  // ------------------------------------------------------------ attacks
  attacked(cell, side) {
    if (cell < 0) return false;
    const b = this.board, add = side ? BLACK : 0;
    for (const c of GT.pawnFrom[side][cell]) if (b[c] === (PAWN | add)) return true;
    for (const c of GT.knight[cell]) if (b[c] === (KNIGHT | add)) return true;
    for (const c of GT.king[cell]) if (b[c] === (KING | add)) return true;
    const rays = GT.rays[cell];
    for (let d = 0; d < 12; d++) {
      const ray = rays[d];
      for (let i = 0; i < ray.length; i++) {
        const p = b[ray[i]];
        if (!p) continue;
        if (sideOf(p) === side) { const t = typeOf(p); if (t === QUEEN || (d < 6 ? t === ROOK : t === BISHOP)) return true; }
        break;
      }
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.kings[side], 1 - side); }

  // ------------------------------------------------------------ move generation
  pseudoMoves(capsOnly = false) {
    const out = [], b = this.board, me = this.turn, add = me ? BLACK : 0;
    const push = (from, to, p, kind = GL_NORMAL, cap = b[to], epCell = -1) => out.push({ from, to, p, cap, promo: 0, kind, epCell });
    const pawnTo = (from, to, p, cap) => {
      if (GT.fwd[me][to] < 0) for (const t of [QUEEN, ROOK, BISHOP, KNIGHT]) out.push({ from, to, p, cap, promo: t | add, kind: GL_NORMAL, epCell: -1 });
      else if (!capsOnly || cap) out.push({ from, to, p, cap, promo: 0, kind: GL_NORMAL, epCell: -1 });
    };
    for (let c = 0; c < GH.size; c++) {
      const p = b[c];
      if (!p || sideOf(p) !== me) continue;
      const t = typeOf(p);
      if (t === PAWN) {
        const one = GT.fwd[me][c];
        if (one >= 0 && !b[one]) {
          pawnTo(c, one, p, 0);
          const two = GT.fwd[me][one];
          if (!capsOnly && GL_PAWN_HOME[me].has(c) && two >= 0 && !b[two]) push(c, two, p, GL_DOUBLE, 0);
        }
        for (const to of GT.pawnCap[me][c]) {
          if (b[to] && sideOf(b[to]) !== me) pawnTo(c, to, p, b[to]);
          else if (to === this.ep) { const victim = GT.fwd[1 - me][to]; push(c, to, p, GL_EP, b[victim], victim); }
        }
      } else if (t === KNIGHT || t === KING) {
        for (const to of (t === KNIGHT ? GT.knight : GT.king)[c]) if (b[to] ? sideOf(b[to]) !== me : !capsOnly) push(c, to, p);
      } else {
        const rays = GT.rays[c], d0 = t === BISHOP ? 6 : 0, d1 = t === ROOK ? 6 : 12;
        for (let d = d0; d < d1; d++) {
          for (const to of rays[d]) {
            if (!b[to]) { if (!capsOnly) push(c, to, p); continue; }
            if (sideOf(b[to]) !== me) push(c, to, p);
            break;
          }
        }
      }
    }
    return out;
  }
  legalMoves() {
    const me = this.turn, out = [];
    for (const m of this.pseudoMoves()) {
      this._do(m);
      if (!this.attacked(this.kings[me], 1 - me)) out.push(m);
      this._undo();
    }
    return out;
  }

  // ------------------------------------------------------------ make / undo
  make(m) { this._do(m); this.keys.push(this.key()); }
  undo() { if (!this.stack.length) return false; this.keys.pop(); this._undo(); return true; }
  _do(m) {
    const b = this.board, me = sideOf(m.p);
    this.stack.push({ m, ep: this.ep, half: this.half, full: this.full });
    b[m.from] = 0;
    b[m.to] = m.promo || m.p;
    if (m.kind === GL_EP) b[m.epCell] = 0;
    if (typeOf(m.p) === KING) this.kings[me] = m.to;
    this.ep = m.kind === GL_DOUBLE ? GT.fwd[me][m.from] : -1;
    this.half = typeOf(m.p) === PAWN || m.cap ? 0 : this.half + 1;
    if (me === 1) this.full++;
    this.turn = 1 - me;
  }
  _undo() {
    const s = this.stack.pop(), m = s.m, b = this.board, me = sideOf(m.p);
    b[m.from] = m.p;
    b[m.to] = m.kind === GL_EP ? 0 : m.cap;
    if (m.kind === GL_EP) b[m.epCell] = m.cap;
    if (typeOf(m.p) === KING) this.kings[me] = m.from;
    this.ep = s.ep; this.half = s.half; this.full = s.full;
    this.turn = me;
  }

  // ------------------------------------------------------------ game over
  result() {
    if (this.kings[0] < 0 || this.kings[1] < 0) return null; // a lesson diagram without kings
    if (!this.legalMoves().length) return { winner: 1 - this.turn, reason: this.inCheck() ? 'checkmate' : 'stalemate' };
    if (this.insufficient()) return { winner: null, reason: 'material' };
    if (this.half >= 100) return { winner: null, reason: 'fifty' };
    const k = this.keys[this.keys.length - 1];
    if (this.keys.filter(x => x === k).length >= 3) return { winner: null, reason: 'repetition' };
    return null;
  }
  /** Nobody can ever mate: the kings alone, or a king and one bishop or knight against a bare king. */
  insufficient() {
    let minors = 0;
    for (let c = 0; c < GH.size; c++) {
      const t = typeOf(this.board[c]);
      if (!t || t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      minors++;
    }
    return minors <= 1;
  }

  // ------------------------------------------------------------ notation
  moveId(m) { return GH.name(m.from) + GH.name(m.to) + (m.promo ? GL_PIECES[typeOf(m.promo)] : ''); }
  parseMove(id) { return this.legalMoves().find(m => this.moveId(m) === id) || null; }
  /** Algebraic notation as in chess: 'Nf3', 'cxd5', 'f10=Q', 'Qe1#' (files never repeat a rank, so 'f' + rank names a cell). */
  san(m) {
    const t = typeOf(m.p), capture = m.cap || m.kind === GL_EP, to = GH.name(m.to), from = GH.name(m.from);
    let s;
    if (t === PAWN) s = (capture ? from[0] + 'x' : '') + to;
    else {
      const rivals = this.legalMoves().filter(o => o.to === m.to && o.p === m.p && o.from !== m.from);
      let dis = '';
      if (rivals.length) {
        if (!rivals.some(o => GH.name(o.from)[0] === from[0])) dis = from[0];
        else if (!rivals.some(o => GH.name(o.from).slice(1) === from.slice(1))) dis = from.slice(1);
        else dis = from;
      }
      s = 'NBRQK'[t - 2] + dis + (capture ? 'x' : '') + to;
    }
    if (m.promo) s += '=' + 'NBRQ'[typeOf(m.promo) - 2];
    this._do(m);
    if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
    this._undo();
    return s;
  }
  passTurn() { this.turn = 1 - this.turn; this.ep = -1; this.keys.push(this.key()); }
  pieceAt(c) { const p = this.board[c]; if (!p) return ''; const ch = GL_PIECES[typeOf(p)]; return sideOf(p) ? ch : ch.toUpperCase(); }

  // ------------------------------------------------------------ what the AI player needs (see ai.js)
  aiMoves() { return this.legalMoves(); }
  aiCaptures() {
    const me = this.turn, out = [];
    for (const m of this.pseudoMoves(true)) {
      if (!m.cap && !m.promo) continue;
      this._do(m);
      if (!this.attacked(this.kings[me], 1 - me)) out.push(m);
      this._undo();
    }
    return out;
  }
  aiDo(m) { this._do(m); }
  aiUndo() { this._undo(); }
  aiNull() { this.stack.push({ m: null, ep: this.ep, half: this.half, full: this.full }); this.ep = -1; this.turn = 1 - this.turn; }
  aiUnnull() { const s = this.stack.pop(); this.ep = s.ep; this.turn = 1 - this.turn; }
  aiNullOk() {
    const add = this.turn ? BLACK : 0;
    for (let c = 0; c < GH.size; c++) { const p = this.board[c]; if (p && (p & BLACK) === add && typeOf(p) > PAWN && typeOf(p) < KING) return true; }
    return false;
  }
  aiDrawn() { return this.half >= 100 || this.insufficient(); }
  /** No legal move: mated (sooner is worse), or stalemated, which in Gliński's rules is a loss too. */
  noMovesScore(ply) { return this.inCheck() ? -AI_MATE + ply : -AI_MATE / 2 + ply; }
  moveOrder(m) { return (m.cap ? GL_VALUE[typeOf(m.cap)] * 10 - GL_VALUE[typeOf(m.p)] / 10 : 0) + (m.promo ? GL_VALUE[typeOf(m.promo)] * 10 : 0); }
  moveKey(m) { return m.from * GH.size + m.to; }
  sameMove(a, b) { return a.from === b.from && a.to === b.to && a.promo === b.promo; }
  hash() {
    let h1 = this.turn ? 0x2545f491 : 0, h2 = this.turn ? 0x1b873593 : 0;
    const b = this.board;
    for (let c = 0; c < GH.size; c++) { const p = b[c]; if (p) { const i = p * GH.size + c; h1 ^= GLZ1[i]; h2 ^= GLZ2[i]; } }
    if (this.ep >= 0) { h1 ^= GLZ1[16 * GH.size + this.ep]; h2 ^= GLZ2[16 * GH.size + this.ep]; }
    return (h1 >>> 0) + (h2 & 0x1fffff) * 4294967296;
  }
  historyHashes() {
    const moves = this.stack.map(e => e.m), out = [];
    for (let i = moves.length - 1; i >= 0; i--) { this._undo(); out.push(this.hash()); }
    for (const m of moves) this._do(m);
    return out;
  }
  /** How good the position is for the side to move, in hundredths of a pawn: material, pieces near the middle,
   *  pawns that have moved up (more so in the endgame), a king that stays home until the endgame, and in won
   *  endgames: drive the lone king to the edge. */
  evaluate() {
    const b = this.board;
    let mg = 0, eg = 0, phase = 0, matW = 0, matB = 0;
    for (let c = 0; c < GH.size; c++) {
      const p = b[c];
      if (!p) continue;
      const t = typeOf(p), s = sideOf(p), sg = s ? -1 : 1, cen = GT.center[c];
      if (t === KING) {
        const home = s ? 10 - (GH.r[c] + 5) : GH.r[c] + 5; // rows up from its own edge
        mg += sg * (-8 * Math.max(0, home - 1 + Math.abs(GH.q[c]) / 2)); eg += sg * cen * 10;
        continue;
      }
      let v = GL_VALUE[t];
      if (s) matB += v; else matW += v;
      phase += GL_PHASE[t];
      if (t === PAWN) { const a = glAdvance(c, s); mg += sg * (v + a * 4 + cen * 2); eg += sg * (v + a * a * 3); continue; }
      const pos = t === KNIGHT ? cen * 8 : t === BISHOP ? cen * 4 : t === QUEEN ? cen * 2 : cen;
      mg += sg * (v + pos); eg += sg * (v + pos / 2);
    }
    phase = Math.min(28, phase);
    let score = (mg * phase + eg * (28 - phase)) / 28;
    if (phase <= 8 && Math.abs(matW - matB) >= 300) {
      const winner = matW > matB ? 0 : 1, lk = this.kings[1 - winner], wk = this.kings[winner];
      if (lk >= 0 && wk >= 0) {
        const dq = GH.q[lk] - GH.q[wk], dr = GH.r[lk] - GH.r[wk];
        const near = 10 - Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
        score += (winner === 0 ? 1 : -1) * (12 * (5 - GT.center[lk]) + 5 * near);
      }
    }
    score += this.turn === 0 ? 10 : -10;
    return Math.round(this.turn === 0 ? score : -score);
  }
}
const GL_VALUE = [0, 100, 300, 320, 500, 950, 0];
const GL_PHASE = [0, 0, 1, 1, 2, 4, 0];
const GLZ1 = new Int32Array(17 * 91), GLZ2 = new Int32Array(17 * 91);
{ let s = 0x6a09e667 | 0; const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s | 0; }; for (let i = 0; i < GLZ1.length; i++) { GLZ1[i] = r(); GLZ2[i] = r(); } }

Glinski.id = 'glinski';
Glinski.title = 'Hex Chess';
Glinski.grid = GH;
Glinski.START = '6/P5p/RP4pr/N1P3p1n/Q2P2p2q/BBB1P1p1bbb/K2P2p2k/N1P3p1n/RP4pr/P5p/6 w - 0 1';
Glinski.SIDES = ['White', 'Black'];
/** A position from a list of pieces, for lessons: glp('Kg1 Qe1 kg10 pf7') (capital = White, small = Black), then
 *  the side to move ('w' or 'b') and the en passant cell. Lesson diagrams may leave out the kings. */
function glp(list, turn = 'w', ep = '-') {
  const files = [];
  for (let fi = 0; fi < 11; fi++) files.push(new Array(11 - Math.abs(fi - 5)).fill(''));
  for (const t of list.split(/\s+/).filter(Boolean)) {
    const fi = GL_FILES.indexOf(t[1]), k = +t.slice(2) - 1;
    if (!GL_PIECES.includes(t[0].toLowerCase()) || fi < 0 || !(k >= 0 && k < files[fi].length)) throw new Error('bad piece ' + t);
    files[fi][k] = t[0];
  }
  const cols = files.map(f => f.map(x => x || '.').join('').replace(/\.+/g, m => m.length));
  return `${cols.join('/')} ${turn} ${ep} 0 1`;
}
VARIANTS.glinski = Glinski;

if (typeof module !== 'undefined') module.exports = { Glinski, GL_EP, GL_DOUBLE, glp };
