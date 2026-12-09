'use strict';
// Kingsroad Academy: the rules of chess.
// Every rule the engine must get right: castling, en passant, promotion, check, checkmate, stalemate,
// the 50-move rule, threefold repetition and insufficient material. Positions are read and written as FEN.
// Uses the shared core in game.js (SquareGrid, VARIANTS), which loads first.

// Pieces are small numbers: type 1..6 (pawn knight bishop rook queen king); black pieces add 8.
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6, BLACK = 8;
const WHITE_SIDE = 0, BLACK_SIDE = 1;
const typeOf = p => p & 7;
const sideOf = p => p >> 3;
const PIECE_CHARS = ' pnbrqk';
// move kinds
const MV_NORMAL = 0, MV_DOUBLE = 1, MV_EP = 2, MV_CASTLE_K = 3, MV_CASTLE_Q = 4;
// castling rights bits
const CR_WK = 1, CR_WQ = 2, CR_BK = 4, CR_BQ = 8;

class Chess {
  constructor(fen) { this.load(fen || Chess.START); }

  // ------------------------------------------------------------ position strings (FEN)
  load(fen) {
    const parts = fen.trim().split(/\s+/);
    const rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('bad FEN: ' + fen);
    this.board = new Array(64).fill(0);
    this.kings = [-1, -1];
    rows.forEach((row, i) => {
      const y = 7 - i; let x = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { x += +ch; continue; }
        const t = PIECE_CHARS.indexOf(ch.toLowerCase());
        if (t < 1 || x > 7) throw new Error('bad FEN: ' + fen);
        const p = t | (ch === ch.toLowerCase() ? BLACK : 0);
        this.board[y * 8 + x] = p;
        if (t === KING) this.kings[sideOf(p)] = y * 8 + x;
        x++;
      }
    });
    this.turn = parts[1] === 'b' ? BLACK_SIDE : WHITE_SIDE;
    const cr = parts[2] || '-';
    this.castle = (cr.includes('K') ? CR_WK : 0) | (cr.includes('Q') ? CR_WQ : 0) | (cr.includes('k') ? CR_BK : 0) | (cr.includes('q') ? CR_BQ : 0);
    this.ep = parts[3] && parts[3] !== '-' ? G8.cellOf(parts[3]) : -1;
    this.half = parseInt(parts[4] || '0', 10) || 0;
    this.full = parseInt(parts[5] || '1', 10) || 1;
    this.stack = [];          // undo information, one entry per move made
    this.keys = [this.key()]; // repetition keys, one per position reached
  }
  toString() {
    const rows = [];
    for (let y = 7; y >= 0; y--) {
      let row = '', gap = 0;
      for (let x = 0; x < 8; x++) {
        const p = this.board[y * 8 + x];
        if (!p) { gap++; continue; }
        if (gap) { row += gap; gap = 0; }
        const ch = PIECE_CHARS[typeOf(p)];
        row += sideOf(p) ? ch : ch.toUpperCase();
      }
      rows.push(row + (gap || ''));
    }
    let cr = (this.castle & CR_WK ? 'K' : '') + (this.castle & CR_WQ ? 'Q' : '') + (this.castle & CR_BK ? 'k' : '') + (this.castle & CR_BQ ? 'q' : '');
    return `${rows.join('/')} ${this.turn ? 'b' : 'w'} ${cr || '-'} ${this.ep >= 0 ? G8.name(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  /** What makes two positions "the same" for threefold repetition: pieces, side to move, castling rights,
   *  and the en passant square only when an en passant capture is actually legal. */
  key() {
    let ep = '';
    if (this.ep >= 0 && this.legalMoves().some(m => m.kind === MV_EP)) ep = this.ep;
    return this.board.join(',') + '|' + this.turn + '|' + this.castle + '|' + ep;
  }

  // ------------------------------------------------------------ attacks
  /** Is `cell` attacked by any piece of `side`? */
  attacked(cell, side) {
    const b = this.board, add = side ? BLACK : 0;
    // pawns attack diagonally forward, so look one step "backward" from the cell
    for (const c of side ? T.pawnFromBlack[cell] : T.pawnFromWhite[cell]) if (b[c] === (PAWN | add)) return true;
    for (const c of T.knight[cell]) if (b[c] === (KNIGHT | add)) return true;
    for (const c of T.king[cell]) if (b[c] === (KING | add)) return true;
    const rays = T.rays[cell];
    for (let d = 0; d < 8; d++) {
      const ray = rays[d];
      for (let i = 0; i < ray.length; i++) {
        const p = b[ray[i]];
        if (!p) continue;
        if (sideOf(p) === side) {
          const t = typeOf(p);
          if (t === QUEEN || (d < 4 ? t === ROOK : t === BISHOP)) return true;
        }
        break;
      }
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.kings[side], 1 - side); }

  // ------------------------------------------------------------ move generation
  /** Every move that follows how the pieces move, before checking whether it leaves your king in check. */
  pseudoMoves() {
    const out = [], b = this.board, me = this.turn, add = me ? BLACK : 0;
    const push = (from, to, p, kind = MV_NORMAL, cap = b[to]) => out.push({ from, to, p, cap, promo: 0, kind });
    const pawnPush = (from, to, p, cap) => {
      const y = to >> 3;
      if (y === 7 || y === 0) for (const t of [QUEEN, ROOK, BISHOP, KNIGHT]) out.push({ from, to, p, cap, promo: t | add, kind: MV_NORMAL });
      else out.push({ from, to, p, cap, promo: 0, kind: MV_NORMAL });
    };
    for (let c = 0; c < 64; c++) {
      const p = b[c];
      if (!p || sideOf(p) !== me) continue;
      const t = typeOf(p);
      if (t === PAWN) {
        const dir = me ? -8 : 8, y = c >> 3, one = c + dir;
        if (one >= 0 && one < 64 && !b[one]) {
          pawnPush(c, one, p, 0);
          const two = one + dir;
          if (y === (me ? 6 : 1) && !b[two]) push(c, two, p, MV_DOUBLE, 0);
        }
        for (const to of me ? T.pawnCapBlack[c] : T.pawnCapWhite[c]) {
          if (b[to] && sideOf(b[to]) !== me) pawnPush(c, to, p, b[to]);
          else if (to === this.ep) push(c, to, p, MV_EP, PAWN | (me ? 0 : BLACK));
        }
      } else if (t === KNIGHT || t === KING) {
        for (const to of (t === KNIGHT ? T.knight : T.king)[c]) if (!b[to] || sideOf(b[to]) !== me) push(c, to, p);
        if (t === KING) this.castleMoves(c, p, out);
      } else {
        const rays = T.rays[c], d0 = t === BISHOP ? 4 : 0, d1 = t === ROOK ? 4 : 8;
        for (let d = d0; d < d1; d++) {
          for (const to of rays[d]) {
            if (!b[to]) { push(c, to, p); continue; }
            if (sideOf(b[to]) !== me) push(c, to, p);
            break;
          }
        }
      }
    }
    return out;
  }
  castleMoves(c, p, out) {
    const me = this.turn, b = this.board, home = me ? 60 : 4;
    if (c !== home) return;
    const opp = 1 - me;
    const can = (right, rook, between, path) =>
      (this.castle & right) && b[rook] === (ROOK | (me ? BLACK : 0)) && between.every(x => !b[x]) &&
      !this.attacked(home, opp) && path.every(x => !this.attacked(x, opp));
    if (can(me ? CR_BK : CR_WK, home + 3, [home + 1, home + 2], [home + 1, home + 2]))
      out.push({ from: home, to: home + 2, p, cap: 0, promo: 0, kind: MV_CASTLE_K });
    if (can(me ? CR_BQ : CR_WQ, home - 4, [home - 1, home - 2, home - 3], [home - 1, home - 2]))
      out.push({ from: home, to: home - 2, p, cap: 0, promo: 0, kind: MV_CASTLE_Q });
  }
  /** Every legal move for the side to move. */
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
    this.stack.push({ m, castle: this.castle, ep: this.ep, half: this.half, full: this.full });
    b[m.from] = 0;
    b[m.to] = m.promo || m.p;
    if (m.kind === MV_EP) b[m.to + (me ? 8 : -8)] = 0;
    else if (m.kind === MV_CASTLE_K) { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = 0; }
    else if (m.kind === MV_CASTLE_Q) { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = 0; }
    if (typeOf(m.p) === KING) this.kings[me] = m.to;
    this.castle &= CASTLE_KEEP[m.from] & CASTLE_KEEP[m.to];
    this.ep = m.kind === MV_DOUBLE ? (m.from + m.to) >> 1 : -1;
    this.half = typeOf(m.p) === PAWN || m.cap ? 0 : this.half + 1;
    if (me === BLACK_SIDE) this.full++;
    this.turn = 1 - me;
  }
  _undo() {
    const s = this.stack.pop(), m = s.m, b = this.board, me = sideOf(m.p);
    b[m.from] = m.p;
    b[m.to] = m.kind === MV_EP ? 0 : m.cap;
    if (m.kind === MV_EP) b[m.to + (me ? 8 : -8)] = m.cap;
    else if (m.kind === MV_CASTLE_K) { b[m.from + 3] = b[m.from + 1]; b[m.from + 1] = 0; }
    else if (m.kind === MV_CASTLE_Q) { b[m.from - 4] = b[m.from - 1]; b[m.from - 1] = 0; }
    if (typeOf(m.p) === KING) this.kings[me] = m.from;
    this.castle = s.castle; this.ep = s.ep; this.half = s.half; this.full = s.full;
    this.turn = me;
  }

  // ------------------------------------------------------------ game over
  /** null while the game goes on, otherwise { winner: 0 white | 1 black | null draw, reason }. */
  result() {
    if (!this.legalMoves().length) {
      return this.inCheck() ? { winner: 1 - this.turn, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
    }
    if (this.insufficient()) return { winner: null, reason: 'material' };
    if (this.half >= 100) return { winner: null, reason: 'fifty' };
    const k = this.keys[this.keys.length - 1];
    if (this.keys.filter(x => x === k).length >= 3) return { winner: null, reason: 'repetition' };
    return null;
  }
  /** Neither side can ever mate: kings alone, a single minor piece, or only bishops that all stand on one colour. */
  insufficient() {
    const minors = [], bishopColors = new Set();
    for (let c = 0; c < 64; c++) {
      const t = typeOf(this.board[c]);
      if (!t || t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      minors.push(t);
      if (t === BISHOP) bishopColors.add(G8.colorOf(c));
    }
    if (minors.length <= 1) return true;
    return minors.every(t => t === BISHOP) && bishopColors.size === 1;
  }

  // ------------------------------------------------------------ notation
  /** Move id: from + to + promotion letter ('e2e4', 'e7e8q'). Same as UCI. */
  moveId(m) { return G8.name(m.from) + G8.name(m.to) + (m.promo ? PIECE_CHARS[typeOf(m.promo)] : ''); }
  parseMove(id) { return this.legalMoves().find(m => this.moveId(m) === id) || null; }
  /** Standard algebraic notation for a legal move in this position ('Nf3', 'exd5', 'O-O', 'e8=Q#'). */
  san(m) {
    let s;
    const t = typeOf(m.p);
    if (m.kind === MV_CASTLE_K) s = 'O-O';
    else if (m.kind === MV_CASTLE_Q) s = 'O-O-O';
    else {
      const capture = m.cap || m.kind === MV_EP;
      if (t === PAWN) s = (capture ? G8.name(m.from)[0] + 'x' : '') + G8.name(m.to);
      else {
        const rivals = this.legalMoves().filter(o => o.to === m.to && o.p === m.p && o.from !== m.from);
        let dis = '';
        if (rivals.length) {
          const f = G8.name(m.from);
          if (!rivals.some(o => o.from % 8 === m.from % 8)) dis = f[0];
          else if (!rivals.some(o => o.from >> 3 === m.from >> 3)) dis = f[1];
          else dis = f;
        }
        s = 'NBRQK'[t - 2] + dis + (capture ? 'x' : '') + G8.name(m.to);
      }
      if (m.promo) s += '=' + 'NBRQ'[typeOf(m.promo) - 2];
    }
    this._do(m);
    if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
    this._undo();
    return s;
  }
  /** The piece on a cell as a letter ('P' white pawn, 'q' black queen, '' empty). */
  pieceAt(c) { const p = this.board[c]; if (!p) return ''; const ch = PIECE_CHARS[typeOf(p)]; return sideOf(p) ? ch : ch.toUpperCase(); }
}

// ------------------------------------------------------------ lookup tables (built once from the geometry)
const G8 = new SquareGrid(8, 8);
const T = (() => {
  const t = { rays: [], knight: [], king: [], pawnCapWhite: [], pawnCapBlack: [], pawnFromWhite: [], pawnFromBlack: [] };
  const all = G8.dirs.orth.concat(G8.dirs.diag); // 0..3 straight lines, 4..7 diagonals
  for (let c = 0; c < 64; c++) {
    t.rays[c] = all.map(d => G8.ray(c, d));
    t.knight[c] = G8.dirs.knight.map(d => G8.step(c, d)).filter(n => n >= 0);
    t.king[c] = all.map(d => G8.step(c, d)).filter(n => n >= 0);
    t.pawnCapWhite[c] = [[-1, 1], [1, 1]].map(d => G8.step(c, d)).filter(n => n >= 0);
    t.pawnCapBlack[c] = [[-1, -1], [1, -1]].map(d => G8.step(c, d)).filter(n => n >= 0);
    // where a pawn of that colour would have to stand to attack c
    t.pawnFromWhite[c] = t.pawnCapBlack[c];
    t.pawnFromBlack[c] = t.pawnCapWhite[c];
  }
  return t;
})();
// moving from or to these cells loses castling rights (king or rook moved or was captured)
const CASTLE_KEEP = new Array(64).fill(15);
CASTLE_KEEP[4] = ~(CR_WK | CR_WQ) & 15; CASTLE_KEEP[7] = ~CR_WK & 15; CASTLE_KEEP[0] = ~CR_WQ & 15;
CASTLE_KEEP[60] = ~(CR_BK | CR_BQ) & 15; CASTLE_KEEP[63] = ~CR_BK & 15; CASTLE_KEEP[56] = ~CR_BQ & 15;

Chess.id = 'chess';
Chess.title = 'Chess';
Chess.grid = G8;
Chess.START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
Chess.SIDES = ['White', 'Black'];
VARIANTS.chess = Chess;

if (typeof module !== 'undefined') {
  module.exports = { Chess, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, BLACK, typeOf, sideOf, MV_EP, MV_CASTLE_K, MV_CASTLE_Q, MV_DOUBLE };
}
