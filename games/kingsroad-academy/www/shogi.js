'use strict';
// Kingsroad Academy: the rules of shogi (Japanese chess).
// Sente (side 0) moves first and sits at the bottom; Gote (side 1) at the top. A captured piece goes into your
// hand and can be dropped back onto any empty square as your own. Pieces may promote when they move into, out
// of or inside the far three ranks (and must when they could never move again). Every rule is here:
// drops, nifu (two pawns on a file), uchifuzume (no checkmate by dropping a pawn), forced promotion,
// sennichite (fourfold repetition is a draw, but the side giving perpetual check loses).
// Positions are read and written as SFEN; moves as USI ids ('7g7f', '8h2b+', 'P*5e').
// Uses the shared core in game.js (SquareGrid, VARIANTS), which loads first.

// Pieces are small numbers: kind 1..8 (pawn lance knight silver gold bishop rook king); promoted kinds add 8
// (9 tokin, 10 promoted lance, 11 promoted knight, 12 promoted silver, 14 horse, 15 dragon); Gote adds 16.
const SG_P = 1, SG_L = 2, SG_N = 3, SG_S = 4, SG_G = 5, SG_B = 6, SG_R = 7, SG_K = 8, SG_UP = 8, SG_GOTE = 16;
const sgKind = p => p & 15;
const sgSide = p => p >> 4;
const sgBase = k => (k > 8 ? k - 8 : k);
const sgCanPromote = k => k <= SG_R && k !== SG_G;
const SG_LETTERS = ' PLNSGBRK';
/** Rough value of each kind (for sorting the hand and, later, the computer). */
const SG_VALUE = [0, 1, 3, 4, 5, 6, 8, 10, 0, 6, 6, 6, 6, 0, 10, 12];

/** The 9 x 9 board with shogi names: files 9..1 from left to right (Sente's view), ranks a..i from top to bottom.
 *  Cells are numbered like every SquareGrid (x from the left, y from the bottom), only the names differ. */
class ShogiGrid extends SquareGrid {
  constructor() { super(9, 9); }
  name(c) { return (9 - this.x(c)) + 'abcdefghi'[8 - this.y(c)]; }
  cellOf(s) { const m = /^([1-9])([a-i])$/.exec(s || ''); return m ? this.at(9 - +m[1], 8 - 'abcdefghi'.indexOf(m[2])) : -1; }
  /** Shogi boards are one colour. */
  colorOf() { return 0; }
}
const G9 = new ShogiGrid();

// ------------------------------------------------------------ how each kind moves
// SG_T.steps[side][kind][cell]: cells one step away; SG_T.slides[side][kind]: ray directions (indices into SG_DIRS).
const SG_DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]; // 0..3 straight, 4..7 diagonal
const SG_T = (() => {
  const t = { steps: [[], []], slides: [[], []], rays: [], atkStep: [[], []], slideMask: [[], []] };
  for (let c = 0; c < 81; c++) t.rays[c] = SG_DIRS.map(d => G9.ray(c, d));
  for (let side = 0; side < 2; side++) {
    const f = side ? -1 : 1;
    const gold = [[-1, f], [0, f], [1, f], [-1, 0], [1, 0], [0, -f]];
    const king = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    const vec = {
      [SG_P]: [[0, f]], [SG_N]: [[-1, 2 * f], [1, 2 * f]], [SG_S]: [[-1, f], [0, f], [1, f], [-1, -f], [1, -f]],
      [SG_G]: gold, [SG_K]: king, [SG_P + SG_UP]: gold, [SG_L + SG_UP]: gold, [SG_N + SG_UP]: gold, [SG_S + SG_UP]: gold,
      [SG_B + SG_UP]: [[0, 1], [0, -1], [1, 0], [-1, 0]], [SG_R + SG_UP]: [[1, 1], [-1, 1], [1, -1], [-1, -1]],
    };
    const slide = { [SG_L]: [side ? 1 : 0], [SG_B]: [4, 5, 6, 7], [SG_R]: [0, 1, 2, 3], [SG_B + SG_UP]: [4, 5, 6, 7], [SG_R + SG_UP]: [0, 1, 2, 3] };
    for (let k = 1; k < 16; k++) {
      t.steps[side][k] = [];
      t.slides[side][k] = slide[k] || [];
      for (let c = 0; c < 81; c++) t.steps[side][k][c] = (vec[k] || []).map(d => G9.step(c, d)).filter(n => n >= 0);
    }
    // for attack tests: from a target cell, which neighbouring cells hold a stepping attacker of which kinds (bit mask)
    for (let c = 0; c < 81; c++) {
      const from = new Map();
      for (let k = 1; k < 16; k++) for (const d of vec[k] || []) {
        const src = G9.step(c, [-d[0], -d[1]]);
        if (src >= 0) from.set(src, (from.get(src) || 0) | (1 << k));
      }
      t.atkStep[side][c] = [...from.entries()];
    }
    // looking out from a cell along direction d, the first piece attacks it if it slides back along d
    for (let d = 0; d < 8; d++) {
      const back = SG_DIRS.findIndex(v => v[0] === -SG_DIRS[d][0] && v[1] === -SG_DIRS[d][1]);
      let mask = 0;
      for (let k = 1; k < 16; k++) if (t.slides[side][k].includes(back)) mask |= 1 << k;
      t.slideMask[side][d] = mask;
    }
  }
  return t;
})();
/** Is the far rank (or two) where a piece could never move again? Then it must promote / can't be dropped. */
const sgDeadEnd = (k, side, y) => {
  const r = side ? y : 8 - y; // ranks left in front of it
  return ((k === SG_P || k === SG_L) && r === 0) || (k === SG_N && r <= 1);
};
const sgZone = (side, y) => (side ? y <= 2 : y >= 6);

class Shogi {
  constructor(sfen) { this.load(sfen || Shogi.START); }

  // ------------------------------------------------------------ position strings (SFEN)
  load(sfen) {
    const parts = sfen.trim().split(/\s+/);
    const rows = parts[0].split('/');
    if (rows.length !== 9) throw new Error('bad SFEN: ' + sfen);
    this.board = new Array(81).fill(0);
    this.kings = [-1, -1];
    this.hand = [new Array(8).fill(0), new Array(8).fill(0)];
    rows.forEach((row, i) => {
      const y = 8 - i; let x = 0, up = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { x += +ch; continue; }
        if (ch === '+') { up = SG_UP; continue; }
        const k = SG_LETTERS.indexOf(ch.toUpperCase());
        if (k < 1 || x > 8) throw new Error('bad SFEN: ' + sfen);
        const p = (k + up) | (ch === ch.toLowerCase() ? SG_GOTE : 0);
        this.board[y * 9 + x] = p;
        if (k === SG_K) this.kings[sgSide(p)] = y * 9 + x;
        x++; up = 0;
      }
    });
    this.turn = parts[1] === 'w' ? 1 : 0;
    const hs = parts[2] && parts[2] !== '-' ? parts[2] : '';
    for (const m of hs.matchAll(/(\d*)([PLNSGBRplnsgbr])/g)) {
      const k = SG_LETTERS.indexOf(m[2].toUpperCase());
      this.hand[m[2] === m[2].toLowerCase() ? 1 : 0][k] += m[1] ? +m[1] : 1;
    }
    this.ply0 = Math.max(1, parseInt(parts[3] || '1', 10) || 1);
    this.stack = [];
    this.keys = [{ k: this.key(), mover: -1, check: false }];
  }
  toString() {
    const rows = [];
    for (let y = 8; y >= 0; y--) {
      let row = '', gap = 0;
      for (let x = 0; x < 9; x++) {
        const ch = this.pieceAt(y * 9 + x);
        if (!ch) { gap++; continue; }
        if (gap) { row += gap; gap = 0; }
        row += ch;
      }
      rows.push(row + (gap || ''));
    }
    let hs = '';
    for (const side of [0, 1]) for (const k of [SG_R, SG_B, SG_G, SG_S, SG_N, SG_L, SG_P]) {
      const n = this.hand[side][k]; if (!n) continue;
      const ch = SG_LETTERS[k]; hs += (n > 1 ? n : '') + (side ? ch.toLowerCase() : ch);
    }
    return `${rows.join('/')} ${this.turn ? 'w' : 'b'} ${hs || '-'} ${this.ply0 + this.stack.length}`;
  }
  /** What makes two positions "the same" for repetition: pieces, both hands, side to move. */
  key() { return this.board.join(',') + '|' + this.hand[0].join('') + '|' + this.hand[1].join('') + '|' + this.turn; }

  // ------------------------------------------------------------ attacks
  /** Is `cell` attacked by any piece of `side`? */
  attacked(cell, side) {
    if (cell < 0) return false; // no king on the board (a lesson diagram)
    const b = this.board;
    for (const [src, mask] of SG_T.atkStep[side][cell]) {
      const p = b[src];
      if (p && sgSide(p) === side && (mask >> sgKind(p)) & 1) return true;
    }
    const rays = SG_T.rays[cell], sm = SG_T.slideMask[side];
    for (let d = 0; d < 8; d++) {
      if (!sm[d]) continue;
      const ray = rays[d];
      for (let i = 0; i < ray.length; i++) {
        const p = b[ray[i]];
        if (!p) continue;
        if (sgSide(p) === side && (sm[d] >> sgKind(p)) & 1) return true;
        break;
      }
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.kings[side], 1 - side); }

  // ------------------------------------------------------------ move generation
  /** Every move that follows how the pieces move (board moves and drops), before the king-safety check. */
  pseudoMoves() {
    const out = [], b = this.board, me = this.turn;
    const add = (from, to, p, cap) => {
      const k = sgKind(p);
      if (sgCanPromote(k) && (sgZone(me, from / 9 | 0) || sgZone(me, to / 9 | 0))) {
        out.push({ from, to, p, cap, promo: true, drop: 0 });
        if (sgDeadEnd(k, me, to / 9 | 0)) return;
      }
      out.push({ from, to, p, cap, promo: false, drop: 0 });
    };
    for (let c = 0; c < 81; c++) {
      const p = b[c];
      if (!p || sgSide(p) !== me) continue;
      const k = sgKind(p);
      for (const to of SG_T.steps[me][k][c]) if (!b[to] || sgSide(b[to]) !== me) add(c, to, p, b[to]);
      for (const d of SG_T.slides[me][k]) {
        for (const to of SG_T.rays[c][d]) {
          if (!b[to]) { add(c, to, p, 0); continue; }
          if (sgSide(b[to]) !== me) add(c, to, p, b[to]);
          break;
        }
      }
    }
    // drops
    const hand = this.hand[me], add16 = me ? SG_GOTE : 0;
    let pawnFiles = 0;
    if (hand[SG_P]) for (let c = 0; c < 81; c++) if (b[c] === (SG_P | add16)) pawnFiles |= 1 << (c % 9);
    for (let k = SG_P; k <= SG_R; k++) {
      if (!hand[k]) continue;
      for (let c = 0; c < 81; c++) {
        if (b[c] || sgDeadEnd(k, me, c / 9 | 0)) continue;
        if (k === SG_P && (pawnFiles >> (c % 9)) & 1) continue; // nifu: never two unpromoted pawns on one file
        out.push({ from: -1, to: c, p: k | add16, cap: 0, promo: false, drop: k });
      }
    }
    return out;
  }
  /** Every legal move for the side to move. */
  legalMoves() {
    const me = this.turn, out = [];
    for (const m of this.pseudoMoves()) {
      this._do(m);
      let ok = !this.attacked(this.kings[me], 1 - me);
      // uchifuzume: a dropped pawn may give check, but not checkmate
      if (ok && m.drop === SG_P && this.inCheck() && !this.hasMove()) ok = false;
      this._undo();
      if (ok) out.push(m);
    }
    return out;
  }
  /** Does the side to move have any move that keeps its king safe? (Fast check, used for uchifuzume.) */
  hasMove() {
    const me = this.turn;
    for (const m of this.pseudoMoves()) {
      this._do(m);
      const ok = !this.attacked(this.kings[me], 1 - me);
      this._undo();
      if (ok) return true;
    }
    return false;
  }

  // ------------------------------------------------------------ make / undo
  make(m) {
    const mover = this.turn;
    this._do(m);
    this.keys.push({ k: this.key(), mover, check: this.inCheck() });
  }
  undo() { if (!this.stack.length) return false; this.keys.pop(); this._undo(); return true; }
  _do(m) {
    const b = this.board, me = this.turn;
    this.stack.push(m);
    if (m.drop) this.hand[me][m.drop]--;
    else b[m.from] = 0;
    b[m.to] = m.promo ? m.p + SG_UP : m.p;
    if (m.cap) this.hand[me][sgBase(sgKind(m.cap))]++;
    if (sgKind(m.p) === SG_K) this.kings[me] = m.to;
    if (m.cap && sgKind(m.cap) === SG_K) this.kings[1 - me] = -1;
    this.turn = 1 - me;
  }
  _undo() {
    const m = this.stack.pop(), b = this.board, me = 1 - this.turn;
    this.turn = me;
    if (m.cap) this.hand[me][sgBase(sgKind(m.cap))]--;
    b[m.to] = m.cap;
    if (m.drop) this.hand[me][m.drop]++;
    else b[m.from] = m.p;
    if (sgKind(m.p) === SG_K) this.kings[me] = m.from;
    if (m.cap && sgKind(m.cap) === SG_K) this.kings[1 - me] = m.to;
  }

  // ------------------------------------------------------------ game over
  /** null while the game goes on, otherwise { winner: 0 sente | 1 gote | null draw, reason }. */
  result() {
    if (this.kings[0] < 0 || this.kings[1] < 0) return null;
    if (!this.hasMove()) {
      // no legal move loses in shogi, in check or not (and a pawn-drop "mate" is already ruled out above)
      return { winner: 1 - this.turn, reason: this.inCheck() ? 'checkmate' : 'nomoves' };
    }
    // sennichite: the same position four times. A draw, unless one side gave check with every move of the cycle.
    const keys = this.keys, n = keys.length - 1, cur = keys[n].k;
    if (keys.filter(e => e.k === cur).length >= 4) {
      let j = n - 1; while (keys[j].k !== cur) j--;
      for (const side of [0, 1]) {
        const mine = keys.slice(j + 1).filter(e => e.mover === side);
        if (mine.length && mine.every(e => e.check)) return { winner: 1 - side, reason: 'perpetual' };
      }
      return { winner: null, reason: 'sennichite' };
    }
    return null;
  }

  // ------------------------------------------------------------ notation
  /** USI move id: from + to (+ '+' when promoting), or a drop 'P*5e'. */
  moveId(m) { return m.drop ? SG_LETTERS[m.drop] + '*' + G9.name(m.to) : G9.name(m.from) + G9.name(m.to) + (m.promo ? '+' : ''); }
  parseMove(id) { return this.legalMoves().find(m => this.moveId(m) === id) || null; }
  /** Western shogi notation: P-7f, Bx2b+ (promotes), N-7c= (could promote but doesn't), S*5e (drop),
   *  with the starting square when two of the same piece could go there (G6i-5h). */
  san(m) {
    const k = sgKind(m.p), letter = (k > 8 ? '+' : '') + SG_LETTERS[sgBase(k)];
    if (m.drop) return letter + '*' + G9.name(m.to);
    const rivals = this.legalMoves().filter(o => !o.drop && o.to === m.to && o.p === m.p && o.from !== m.from);
    let s = letter + (rivals.length ? G9.name(m.from) : '') + (m.cap ? 'x' : '-') + G9.name(m.to);
    if (m.promo) s += '+';
    else if (sgCanPromote(k) && (sgZone(this.turn, m.from / 9 | 0) || sgZone(this.turn, m.to / 9 | 0))) s += '=';
    return s;
  }
  /** Hands the move to the other side without a move (lessons where only one side plays). */
  passTurn() { this.turn = 1 - this.turn; this.keys.push({ k: this.key(), mover: -1, check: false }); }
  /** The piece on a cell as SFEN letters ('P' Sente pawn, '+r' Gote dragon, '' empty). */
  pieceAt(c) {
    const p = this.board[c]; if (!p) return '';
    const k = sgKind(p), ch = SG_LETTERS[sgBase(k)];
    return (k > 8 ? '+' : '') + (sgSide(p) ? ch.toLowerCase() : ch);
  }
  /** Pieces in a side's hand, most valuable first: [{ kind, n, ch }]. */
  handList(side) {
    const out = [];
    for (const k of [SG_R, SG_B, SG_G, SG_S, SG_N, SG_L, SG_P]) if (this.hand[side][k]) out.push({ kind: k, n: this.hand[side][k], ch: side ? SG_LETTERS[k].toLowerCase() : SG_LETTERS[k] });
    return out;
  }
  sameMove(a, b) { return a.from === b.from && a.to === b.to && a.promo === b.promo && a.drop === b.drop; }

  // ------------------------------------------------------------ what the AI player needs (see ai.js)
  aiMoves() { return this.legalMoves(); }
  /** Legal captures only, for the "quiet down" search at the end of each line (the promoting one when there's a choice). */
  aiCaptures() {
    const me = this.turn, out = [];
    for (const m of this.pseudoMoves()) {
      if (!m.cap) continue;
      if (!m.promo && sgCanPromote(sgKind(m.p)) && (sgZone(me, m.from / 9 | 0) || sgZone(me, m.to / 9 | 0))) continue;
      this._do(m);
      if (!this.attacked(this.kings[me], 1 - me)) out.push(m);
      this._undo();
    }
    return out;
  }
  aiDo(m) { this._do(m); }
  aiUndo() { this._undo(); }
  /** "Pass" a turn (the search's test for an overwhelming position). Shogi has no zugzwang worth fearing. */
  aiNull() { this.turn = 1 - this.turn; }
  aiUnnull() { this.turn = 1 - this.turn; }
  aiNullOk() { return true; }
  aiDrawn() { return false; }
  /** No legal move always loses in shogi. */
  noMovesScore(ply) { return -AI_MATE + ply; }
  /** Ordering hint: biggest capture with the smallest piece first; promotions next; then drops near the enemy king. */
  moveOrder(m) {
    let v = m.cap ? SG_EVAL[sgKind(m.cap)] * 10 - SG_EVAL[sgKind(m.p)] / 10 : 0;
    if (m.promo) v += (SG_EVAL[sgKind(m.p) + SG_UP] - SG_EVAL[sgKind(m.p)]) * 5;
    return v;
  }
  moveKey(m) { return m.drop ? 6561 + m.drop * 81 + m.to : m.from * 81 + m.to + (m.promo ? 13000 : 0); }
  /** A number that (almost certainly) differs for every different position: pieces, hands, side to move. */
  hash() {
    let h1 = this.turn ? 0x2545f491 : 0, h2 = this.turn ? 0x1b873593 : 0;
    const b = this.board;
    for (let c = 0; c < 81; c++) { const p = b[c]; if (p) { const i = p * 81 + c; h1 ^= SGZ1[i]; h2 ^= SGZ2[i]; } }
    for (let side = 0; side < 2; side++) for (let k = 1; k < 8; k++) {
      const n = this.hand[side][k]; if (!n) continue;
      const i = 32 * 81 + (side * 8 + k) * 19 + Math.min(n, 18); h1 ^= SGZ1[i]; h2 ^= SGZ2[i];
    }
    return (h1 >>> 0) + (h2 & 0x1fffff) * 4294967296;
  }
  /** Hashes of every earlier position of this game, so the search can see repetitions coming. */
  historyHashes() {
    const moves = this.stack.slice(), out = [];
    for (let i = moves.length - 1; i >= 0; i--) { this._undo(); out.push(this.hash()); }
    for (const m of moves) this._do(m);
    return out;
  }
  /** How good the position is for the side to move, in hundredths of a pawn.
   *  Material on the board and in hand, pieces moving up the board, and king safety: friendly generals
   *  around your king are good, enemy pieces (and pieces in the enemy's hand) near it are dangerous. */
  evaluate() {
    const b = this.board, kings = this.kings;
    let score = 0;
    const kx = [kings[0] % 9, kings[1] % 9], ky = [kings[0] / 9 | 0, kings[1] / 9 | 0];
    const near = [0, 0], defend = [0, 0]; // near[s]: enemy pressure on s's king; defend[s]: s's generals beside it
    for (let c = 0; c < 81; c++) {
      const p = b[c];
      if (!p) continue;
      const k = sgKind(p), side = sgSide(p), sign = side ? -1 : 1, x = c % 9, y = c / 9 | 0;
      if (k === SG_K) continue;
      const adv = side ? 8 - y : y; // ranks moved up from its own back rank (0..8)
      let v = SG_EVAL[k] + (SG_ADV[k] ? SG_ADV[k][adv] : 0);
      // distance to the enemy king and to its own king
      const ek = 1 - side;
      const de = Math.max(Math.abs(x - kx[ek]), Math.abs(y - ky[ek]));
      if (kings[ek] >= 0 && de <= 2) near[ek] += SG_ATK[k] * (de <= 1 ? 2 : 1);
      if (kings[side] >= 0 && (k === SG_G || k === SG_S || k > 8 && k < 13)) {
        const dk = Math.max(Math.abs(x - kx[side]), Math.abs(y - ky[side]));
        if (dk <= 1) defend[side] += 2; else if (dk === 2) defend[side] += 1;
      }
      score += sign * v;
    }
    for (let side = 0; side < 2; side++) {
      const sign = side ? -1 : 1, h = this.hand[side];
      let attackers = 0;
      for (let k = 1; k < 8; k++) if (h[k]) { score += sign * h[k] * SG_HAND[k]; attackers += h[k] * SG_ATK[k]; }
      // the danger to the OTHER king grows with what I hold in hand (drops attack from anywhere)
      near[1 - side] += attackers;
    }
    for (let side = 0; side < 2; side++) {
      if (kings[side] < 0) continue;
      const sign = side ? -1 : 1, ry = side ? 8 - ky[side] : ky[side];
      let safe = Math.min(defend[side], 6) * 18;
      safe -= Math.min(near[side] * near[side] * 2, 900); // pressure counts more and more as it piles up
      if (ry > 2) safe -= 25 * (ry - 2);              // a king wandering up the board
      safe -= kx[side] === 4 ? 12 : 0;                // a king left on the centre file
      score += sign * safe;
    }
    score += this.turn ? -15 : 15; // having the move
    return Math.round(this.turn ? -score : score);
  }
}

// ------------------------------------------------------------ evaluation tables (for the AI)
// Board value of each kind: pawn lance knight silver gold bishop rook (king), then the promoted kinds.
const SG_EVAL = [0, 100, 330, 380, 520, 560, 850, 1000, 0, 560, 560, 560, 560, 0, 1150, 1350];
// In hand a piece is a little more useful (it can be dropped anywhere)
const SG_HAND = [0, 115, 360, 410, 560, 600, 920, 1080];
// How much a piece threatens a king it stands near (or could be dropped near)
const SG_ATK = [0, 1, 2, 2, 3, 3, 3, 4, 0, 3, 3, 3, 3, 0, 4, 5];
// Bonus for moving up the board (index: ranks from its own back rank)
const SG_ADV = { [SG_P]: [0, 0, 0, 5, 10, 20, 30, 40, 0], [SG_S]: [0, 5, 12, 18, 22, 25, 22, 15, 10], [SG_N]: [0, 0, 5, 10, 15, 10, 0, -20, -30], [SG_L]: [5, 0, 0, 0, 0, 0, 0, 0, 0] };
// random numbers for hash(): piece * 81 + cell, then hand counts
const SGZ1 = new Int32Array(32 * 81 + 16 * 19), SGZ2 = new Int32Array(32 * 81 + 16 * 19);
(() => { let x = 0x9e3779b9 | 0; const r = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x; }; for (let i = 0; i < SGZ1.length; i++) { SGZ1[i] = r(); SGZ2[i] = r(); } })();

Shogi.id = 'shogi';
Shogi.title = 'Shogi';
Shogi.grid = G9;
Shogi.START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
Shogi.SIDES = ['Sente', 'Gote'];
VARIANTS.shogi = Shogi;

if (typeof module !== 'undefined') {
  module.exports = { Shogi, ShogiGrid, G9, SG_P, SG_L, SG_N, SG_S, SG_G, SG_B, SG_R, SG_K, SG_UP, SG_GOTE, sgKind, sgSide, sgBase, SG_VALUE };
}
