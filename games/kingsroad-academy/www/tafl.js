'use strict';
// Kingsroad Academy: the rules of Hnefatafl, the Viking board game, in two sizes:
//   'tafl'      Copenhagen Hnefatafl, 11 x 11: 24 attackers against 12 defenders and their king
//   'brandubh'  Brandubh, 7 x 7: a quick game, 8 attackers against 4 defenders and the king
// Attackers (side 0) move first. Every piece moves like a chess rook. Only the king may stop on the throne (the
// centre) and the four corners; any piece may pass over the empty throne. A piece is captured when the moving
// side traps it between two of its pieces in a straight line (the king helps); the corners, and the throne
// (for defenders only while it is empty), count as hostile too. Captures only happen to the piece you move next to.
// Defenders win when the king reaches a corner. Attackers win by capturing the king:
//   Hnefatafl  attackers on all four sides (or three and the throne); a king on the board's edge is safe;
//   Brandubh   two attackers, like any piece, except on or next to the throne, where it takes four.
// A side with no legal move loses. The same position three times: the defenders lose (they may not stall).
// The full Copenhagen rules on 11 x 11 (Brandubh keeps its simple rules):
//   Shieldwall  a row of two or more pieces along the edge, each with an enemy in front of it, is captured all
//               at once when the mover closes both ends of the row (a corner can close one end; the king is
//               never taken this way, but his men beside him are)
//   Edge fort   defenders win when the king is on the edge, can move, and sits in a fort of defenders that
//               the attackers can never break
//   Encircled   attackers win when they surround every defender, so none of them can ever reach the edge
// Positions are written like FEN rows (top rank first, digits for gaps, 'A' attacker, 'd' defender, 'k' king)
// then 'a' or 'd' for the side to move. Moves are ids 'd1d4' (from, to).
// Uses the shared core in game.js (SquareGrid, VARIANTS), which loads first.

const TAFL_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function makeTaflClass(id, title, size, start, kingRule) {
  const G = new SquareGrid(size, size);
  const mid = Math.floor(size / 2), THRONE = G.at(mid, mid);
  const CORNERS = [G.at(0, 0), G.at(size - 1, 0), G.at(0, size - 1), G.at(size - 1, size - 1)];
  const special = new Uint8Array(G.size); // 1 throne, 2 corner
  special[THRONE] = 1; for (const c of CORNERS) special[c] = 2;
  const nbr = []; // nbr[cell][d] = neighbouring cell or -1
  for (let c = 0; c < G.size; c++) nbr[c] = TAFL_DIRS.map(d => G.step(c, d));
  const sideOfCh = ch => (ch === 'A' ? 0 : 1);
  const full = kingRule === 'four'; // Copenhagen: shieldwalls, edge forts, encirclement
  // for each cell on the edge: the direction pointing into the board (-1 off the edge; corners count as none)
  const inward = new Int8Array(G.size).fill(-1), onEdge = new Uint8Array(G.size);
  for (let c = 0; c < G.size; c++) {
    const x = c % size, y = (c / size) | 0;
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) onEdge[c] = 1;
    if (special[c] === 2) continue;
    inward[c] = x === 0 ? 0 : x === size - 1 ? 1 : y === 0 ? 2 : y === size - 1 ? 3 : -1;
  }
  // the cells a knight's move from each corner: attackers there guard the corner (an AI hint)
  const GUARDS = [];
  for (const [cx, cy] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]])
    for (const [dx, dy] of [[1, 2], [2, 1]]) GUARDS.push(G.at(cx ? cx - dx : dx, cy ? cy - dy : dy));

  class Tafl {
    constructor(str) { this.load(str || Tafl.START); }
    load(str) {
      const parts = str.trim().split(/\s+/), rows = parts[0].split('/');
      if (rows.length !== size) throw new Error('bad position: ' + str);
      this.board = new Array(G.size).fill('');
      this.kings = [-1, -1];
      rows.forEach((row, i) => {
        const y = size - 1 - i; let x = 0;
        for (const t of row.match(/\d+|[Adk]/g) || []) {
          if (/\d/.test(t)) { x += +t; continue; }
          if (x >= size) throw new Error('bad position: ' + str);
          this.board[G.at(x, y)] = t;
          if (t === 'k') this.kings = [G.at(x, y), G.at(x, y)];
          x++;
        }
        if (x !== size) throw new Error('bad position: ' + str);
      });
      this.turn = parts[1] === 'd' ? 1 : 0;
      this.kingTaken = false;
      this.stack = [];
      this.keys = [this.key()];
    }
    toString() {
      const rows = [];
      for (let y = size - 1; y >= 0; y--) {
        let row = '', gap = 0;
        for (let x = 0; x < size; x++) {
          const ch = this.board[G.at(x, y)];
          if (!ch) { gap++; continue; }
          if (gap) { row += gap; gap = 0; }
          row += ch;
        }
        rows.push(row + (gap || ''));
      }
      return rows.join('/') + ' ' + (this.turn ? 'd' : 'a');
    }
    key() { return this.board.join(',') + '|' + this.turn; }
    pieceAt(c) { return this.board[c] || ''; }
    /** Hnefatafl has no check; the screen asks. */
    inCheck() { return false; }

    // ------------------------------------------------------------ moves
    /** Every move: { from, to, p, caps: [cells captured] }. Captures are worked out here so the screen can show them. */
    legalMoves() {
      if (this.kingTaken) return []; // (lesson positions may have no king at all)
      const out = [], b = this.board;
      for (let from = 0; from < G.size; from++) {
        const p = b[from];
        if (!p || sideOfCh(p) !== this.turn) continue;
        for (let d = 0; d < 4; d++) {
          for (let to = nbr[from][d]; to >= 0; to = nbr[to][d]) {
            if (b[to]) break;
            if (special[to] && p !== 'k') { if (special[to] === 1) continue; break; } // pass over the empty throne
            const caps = this.capturesFor(from, to, p), ki = caps.indexOf(this.kings[1]), shield = !!caps.shield;
            if (ki >= 0) caps.splice(ki, 1); // a captured king stays on the board (and falls over): the game is won
            const m = { from, to, p, caps, kingCap: ki >= 0 };
            if (shield) m.shield = true;
            out.push(m);
          }
        }
      }
      return out;
    }
    hasMove() { return this.legalMoves().length > 0; }
    /** Is cell c (next to a piece of side `victim`) hostile to it: an enemy piece, a corner, or the throne? */
    hostile(c, victim, b) {
      if (c < 0) return false;
      const q = b[c];
      if (q) return sideOfCh(q) !== victim;
      if (special[c] === 2) return true;
      if (special[c] === 1) return true; // empty throne: hostile to everyone
      return false;
    }
    /** The cells a piece moving from -> to would capture. */
    capturesFor(from, to, p) {
      const b = this.board, me = sideOfCh(p), caps = [];
      b[from] = ''; b[to] = p;
      for (let d = 0; d < 4; d++) {
        const n = nbr[to][d]; if (n < 0) continue;
        const q = b[n]; if (!q || sideOfCh(q) === me) continue;
        if (q === 'k') { if (this.kingTrapped(n, b)) caps.push(n); continue; }
        const far = nbr[n][d];
        if (this.hostile(far, sideOfCh(q), b)) caps.push(n);
      }
      if (full) for (const c of this.shieldCaps(to, me, b)) if (!caps.includes(c)) { caps.push(c); caps.shield = true; }
      b[to] = ''; b[from] = p;
      return caps;
    }
    /** Shieldwall: the mover (on the edge at `to`) closes one end of a row of enemies along the edge. */
    shieldCaps(to, me, b) {
      const out = [], inn = inward[to];
      if (inn < 0) return out;
      for (const a of inn < 2 ? [2, 3] : [0, 1]) {
        const row = [];
        let n = nbr[to][a];
        while (n >= 0 && b[n] && sideOfCh(b[n]) !== me) { row.push(n); n = nbr[n][a]; }
        if (row.length < 2 || n < 0) continue;
        if (!((b[n] && sideOfCh(b[n]) === me) || (!b[n] && special[n] === 2))) continue; // the far end is closed
        if (!row.every(r => { const fr = nbr[r][inn]; return fr >= 0 && b[fr] && sideOfCh(b[fr]) === me; })) continue;
        for (const r of row) if (b[r] !== 'k') out.push(r);
      }
      return out;
    }
    /** Edge fort: the king on the edge, able to move, walled in by defenders no attacker can ever capture. */
    fortWin() {
      const b = this.board, k = this.kings[1];
      if (!full || k < 0 || this.kingTaken || !onEdge[k]) return false;
      const inR = new Uint8Array(G.size), inW = new Uint8Array(G.size), R = [k], W = [];
      inR[k] = 1;
      for (let i = 0; i < R.length; i++) {
        for (let d = 0; d < 4; d++) {
          const n = nbr[R[i]][d];
          if (n < 0 || inR[n] || inW[n]) continue;
          if (!b[n]) { if (special[n] === 2) return false; inR[n] = 1; R.push(n); }
          else if (b[n] === 'A') return false;
          else { inW[n] = 1; W.push(n); }
        }
      }
      if (R.length < 2 || !W.length) return false; // the king must be able to move
      // Which defenders can never be captured? Start with all of them and strike out any that could be: one
      // with an open line (both sides hostile or reachable), or on the edge with its front open (a shieldwall).
      // "Safe" sides: off the board, the fort's inside (not the throne or a corner), or a defender still standing.
      const keep = new Uint8Array(G.size);
      for (let c = 0; c < G.size; c++) if (b[c] === 'd') keep[c] = 1;
      const safe = n => n < 0 || keep[n] || (inR[n] && !special[n]);
      for (let changed = true; changed;) {
        changed = false;
        for (let c = 0; c < G.size; c++) {
          if (!keep[c]) continue;
          const ok = (safe(nbr[c][0]) || safe(nbr[c][1])) && (safe(nbr[c][2]) || safe(nbr[c][3])) && (inward[c] < 0 || !onEdge[c] || safe(nbr[c][inward[c]]));
          if (!ok) { keep[c] = 0; changed = true; }
        }
      }
      return W.every(w => keep[w]);
    }
    /** Encircled: no defender (nor the king) can ever reach the edge, past the attackers. */
    encircled() {
      const b = this.board;
      if (!full) return false;
      const seen = new Uint8Array(G.size), q = [];
      for (let c = 0; c < G.size; c++) if (b[c] && b[c] !== 'A') { if (onEdge[c]) return false; seen[c] = 1; q.push(c); }
      if (!q.length) return false;
      for (let i = 0; i < q.length; i++) {
        for (let d = 0; d < 4; d++) {
          const n = nbr[q[i]][d];
          if (n < 0 || seen[n] || b[n] === 'A') continue;
          if (onEdge[n]) return false;
          seen[n] = 1; q.push(n);
        }
      }
      return true;
    }
    /** After an attacker's move next to it: is the king captured? */
    kingTrapped(k, b) {
      const hostileK = c => c >= 0 && (b[c] === 'A' || (special[c] === 1 && !b[c]));
      if (kingRule === 'four') return nbr[k].every(hostileK); // off the board (an edge) never counts
      // Brandubh: four round the throne, two (in a line) elsewhere
      const nearThrone = k === THRONE || nbr[k].includes(THRONE);
      if (nearThrone) return nbr[k].every(hostileK);
      return [[0, 1], [2, 3]].some(([d1, d2]) => {
        const a = nbr[k][d1], c = nbr[k][d2];
        const h = x => x >= 0 && (b[x] === 'A' || special[x] === 2);
        return h(a) && h(c);
      });
    }
    make(m) { this._do(m); this.keys.push(this.key()); return true; }
    undo() { if (!this.stack.length) return false; this.keys.pop(); this._undo(); return true; }
    _do(m) {
      const b = this.board, capP = m.caps.map(c => b[c]);
      b[m.from] = ''; b[m.to] = m.p;
      for (const c of m.caps) b[c] = '';
      const k0 = this.kings[1];
      if (m.p === 'k') this.kings = [m.to, m.to];
      if (m.kingCap) this.kingTaken = true;
      this.stack.push({ m, capP, k0 });
      this.turn = 1 - this.turn;
    }
    _undo() {
      const { m, capP, k0 } = this.stack.pop(), b = this.board;
      b[m.to] = ''; b[m.from] = m.p;
      m.caps.forEach((c, i) => { b[c] = capP[i]; });
      this.kings = [k0, k0];
      if (m.kingCap) this.kingTaken = false;
      this.turn = 1 - this.turn;
    }
    result() {
      if (this.kingTaken) return { winner: 0, reason: 'kingCaptured' };
      if (this.kings[1] < 0) return null;
      if (special[this.kings[1]] === 2) return { winner: 1, reason: 'escape' };
      // (checked after the move that makes them: a fort after the defenders' move, a ring after the attackers')
      if (this.turn === 0 && this.fortWin()) return { winner: 1, reason: 'fort' };
      if (this.turn === 1 && this.encircled()) return { winner: 0, reason: 'encircled' };
      if (!this.hasMove()) return { winner: 1 - this.turn, reason: 'nomoves' };
      const cur = this.keys[this.keys.length - 1];
      if (this.keys.filter(k => k === cur).length >= 3) return { winner: 0, reason: 'taflRepeat' };
      return null;
    }

    // ------------------------------------------------------------ notation
    moveId(m) { return G.name(m.from) + G.name(m.to); }
    parseMove(id) { return this.legalMoves().find(m => this.moveId(m) === id) || null; }
    /** 'd1-d4', with the captured cells: 'd1-d4xd5'. */
    san(m) { return G.name(m.from) + '-' + G.name(m.to) + m.caps.map(c => 'x' + G.name(c)).join('') + (m.kingCap ? '#' : ''); }
    sameMove(a, b) { return a.from === b.from && a.to === b.to; }
    /** Hands the move to the other side without a move (lessons where only one side plays). */
    passTurn() { this.turn = 1 - this.turn; this.keys.push(this.key()); }
    /** How many pieces of each side are on the board: [attackers, defenders (with the king)]. */
    counts() { let a = 0, d = 0; for (const ch of this.board) if (ch === 'A') a++; else if (ch) d++; return [a, d]; }

    // ------------------------------------------------------------ what the AI player needs (see ai.js)
    /** Over (king taken or home in a corner): no moves, so the side to move has lost. */
    aiMoves() {
      if (this.kings[1] >= 0 && special[this.kings[1]] === 2) return [];
      if (this.turn === 0 ? this.fortWin() : this.encircled()) return [];
      const ms = this.legalMoves();
      for (const m of ms) m.cap = m.kingCap || m.caps.length > 0 || (m.p === 'k' && special[m.to] === 2);
      return ms;
    }
    /** Captures and escapes, for the "quiet down" search at the end of each line. */
    aiCaptures() { return this.aiMoves().filter(m => m.cap); }
    aiDo(m) { this._do(m); }
    aiUndo() { this._undo(); }
    aiNull() { this.turn = 1 - this.turn; }
    aiUnnull() { this.turn = 1 - this.turn; }
    aiNullOk() { return true; }
    aiDrawn() { return false; }
    noMovesScore(ply) { return -AI_MATE + ply; }
    /** A repeated position counts against the defenders (three times and they lose). */
    repeatScore() { return this.turn === 1 ? -1500 : 1500; }
    moveOrder(m) {
      if (m.kingCap || (m.p === 'k' && special[m.to] === 2)) return 100000;
      return m.caps.length * 1000;
    }
    moveKey(m) { return m.from * G.size + m.to; }
    hash() {
      let h1 = this.turn ? 0x2545f491 : 0, h2 = this.turn ? 0x1b873593 : 0;
      if (this.kingTaken) { h1 ^= 0x5bd1e995; h2 ^= 0x27d4eb2f; }
      const b = this.board;
      for (let c = 0; c < G.size; c++) {
        const p = b[c]; if (!p) continue;
        const i = (p === 'A' ? 0 : p === 'd' ? 1 : 2) * 121 + c; h1 ^= TFZ1[i]; h2 ^= TFZ2[i];
      }
      return (h1 >>> 0) + (h2 & 0x1fffff) * 4294967296;
    }
    historyHashes() {
      const moves = this.stack.slice(), out = [];
      for (let i = moves.length - 1; i >= 0; i--) { this._undo(); out.push(this.hash()); }
      for (const e of moves) this._do(e.m);
      return out;
    }
    /** How good the position is for the side to move (an attacker is worth about 100, a defender 200).
     *  Material; the king's open roads to the corners (now, and in two moves); attackers round the king;
     *  attackers guarding the corners; the king's distance from the nearest corner. */
    evaluate() {
      const b = this.board, k = this.kings[1];
      let a = 0, d = 0;
      for (let c = 0; c < G.size; c++) { const p = b[c]; if (p === 'A') a++; else if (p === 'd') d++; }
      let D = d * 200 - a * 100;
      if (k >= 0 && !this.kingTaken) {
        // where the king can go, and which corners it could reach from there
        let direct = 0, mob = 0;
        const corners2 = new Set();
        for (let dir = 0; dir < 4; dir++) {
          for (let t = nbr[k][dir]; t >= 0 && !b[t]; t = nbr[t][dir]) {
            mob++;
            if (special[t] === 2) { direct++; break; }
            for (let d2 = 0; d2 < 4; d2++) {
              if ((d2 >> 1) === (dir >> 1)) continue; // only turn the corner
              let u = nbr[t][d2];
              while (u >= 0 && !b[u] && special[u] !== 2) u = nbr[u][d2];
              if (u >= 0 && !b[u] && special[u] === 2) corners2.add(u);
            }
          }
        }
        if (direct) D += this.turn === 1 ? 5000 : (direct >= 2 ? 3000 : 300);
        D += Math.min(corners2.size, 4) * 70 + mob * 3;
        let adj = 0;
        for (let dir = 0; dir < 4; dir++) {
          const n = nbr[k][dir];
          if (n >= 0 && (b[n] === 'A' || (special[n] === 1 && !b[n]))) adj++;
        }
        D -= kingRule === 'four' ? [0, 15, 50, 160, 400][adj] : adj * 60;
        const kx = k % size, ky = (k / size) | 0;
        const dist = Math.min(kx, size - 1 - kx) + Math.min(ky, size - 1 - ky);
        D -= dist * 6;
      }
      for (const c of GUARDS) if (b[c] === 'A') D -= 25;
      return this.turn === 1 ? D : -D;
    }
  }
  Tafl.id = id; Tafl.title = title; Tafl.grid = G; Tafl.START = start;
  Tafl.THRONE = THRONE; Tafl.CORNERS = CORNERS; Tafl.special = special;
  return Tafl;
}

const Hnefatafl = makeTaflClass('tafl', 'Hnefatafl', 11,
  '3AAAAA3/5A5/11/A4d4A/A3ddd3A/AA1ddkdd1AA/A3ddd3A/A4d4A/11/5A5/3AAAAA3 a', 'four');
const Brandubh = makeTaflClass('brandubh', 'Brandubh', 7,
  '3A3/3A3/3d3/AAdkdAA/3d3/3A3/3A3 a', 'brandubh');
VARIANTS.tafl = Hnefatafl;
VARIANTS.brandubh = Brandubh;
// random numbers for hash(): piece type * 121 + cell
const TFZ1 = new Int32Array(3 * 121), TFZ2 = new Int32Array(3 * 121);
(() => { let x = 0x7f4a7c15 | 0; const r = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x; }; for (let i = 0; i < TFZ1.length; i++) { TFZ1[i] = r(); TFZ2[i] = r(); } })();
const isTaflId = v => v === 'tafl' || v === 'brandubh';

if (typeof module !== 'undefined') module.exports = { Hnefatafl, Brandubh, isTaflId };
