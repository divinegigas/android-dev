'use strict';
// Gods of the Reels: the rules. No drawing here (that's art.js) and no sound (audio.js).
//
// The machine is a classic 5-reel slot, 3 rows of reels: 15 REELS (windows), each 3 cells wide and 4 tall,
// making one 15 x 12 match-3 board (cell index i = y * 15 + x). Every cell is a match-3 cell.
// Each reel has one big slot symbol, drawn as the picture behind its cells. Reel frames are only drawn:
// matching, swapping and gravity all work across them.
//
// The engine resolves a whole move instantly and returns a list of PHASES (swap, clear, fall, shuffle)
// that art.js replays as animation. Each phase carries a snapshot of the board from before it.

// ---------------------------------------------------------------- TUNING
const CFG = {
  saveKey: 'godsreels.v1',
  // Odds of each symbol appearing on a new match-3 cell (weights, not percentages):
  //            6 regular symbols, low -> high value       WILD  SCATTER
  cellOdds:   [20, 20, 18, 17, 15, 13,                     2,    0],
  // Odds of each symbol on a reel (the big picture behind each reel; the slot layer spins them in step 3)
  reelOdds:   [22, 20, 17, 14, 11, 8,                      4,    4],
  // Points for clearing one cell of each symbol (orb pieces score orbPoints)
  cellPoints: [10, 12, 15, 20, 25, 30,                     40,   40],
  orbPoints: 60,
  chainMult: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15],   // score multiplier for cascade 1, 2, 3, ... (last repeats)
  specialBonus: [0, 100, 400, 200],                // bonus for MAKING a special: none, POWER, ORB, CROSS
  hintAfter: 5,          // seconds without a move before the hint glows
  fillTries: 400,        // attempts to deal a starting board with no matches and at least one move
};

// ---------------------------------------------------------------- the machine's shape
const W = 15, H = 12, N = W * H;
const REEL_W = 3, REEL_H = 4, REELS_X = 5, REELS_Y = 3, NREELS = REELS_X * REELS_Y;
const NSYM = 8, WILD = 6, SCATTER = 7;              // symbols 0-5 are the regular ones, low -> high value
const SP_NONE = 0, POWER = 1, ORB = 2, CROSS = 3;   // special pieces
const SP_NAMES = ['', 'power', 'orb', 'cross'];

const cx = i => i % W, cy = i => (i / W) | 0;
const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : y * W + x;
/** Which reel (0-14, row by row) a cell belongs to. */
const reelOf = i => ((cy(i) / REEL_H) | 0) * REELS_X + ((cx(i) / REEL_W) | 0);
/** The cells of each reel. */
const REEL_CELLS = [];
for (let k = 0; k < NREELS; k++) {
  const cells = [], x0 = (k % REELS_X) * REEL_W, y0 = ((k / REELS_X) | 0) * REEL_H;
  for (let y = y0; y < y0 + REEL_H; y++) for (let x = x0; x < x0 + REEL_W; x++) cells.push(y * W + x);
  REEL_CELLS.push(cells);
}
const adjacent = (a, b) => Math.abs(cx(a) - cx(b)) + Math.abs(cy(a) - cy(b)) === 1;
/** Orthogonal neighbours of a cell, inside the board. */
function around(i) {
  const x = cx(i), y = cy(i), out = [];
  if (x > 0) out.push(i - 1); if (x < W - 1) out.push(i + 1);
  if (y > 0) out.push(i - W); if (y < H - 1) out.push(i + W);
  return out;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function pickWeighted(weights, rng) {
  let sum = 0; for (const w of weights) sum += w;
  let r = rng() * sum;
  for (let k = 0; k < weights.length; k++) { r -= weights[k]; if (r < 0) return k; }
  return weights.length - 1;
}

// A piece: { id, s: symbol 0-7 (orbs: -1), sp: special }. Pieces are never changed once made:
// turning one into a special makes a new piece, so phase snapshots stay true.
const isWildP = p => !!p && p.sp !== ORB && p.s === WILD;
/** Does piece p count as symbol t in a line? WILD counts as anything (except in orb lines). */
const fits = (p, t) => !!p && p.sp !== ORB && (p.s === t || p.s === WILD);
const LINE_TYPES = [0, 1, 2, 3, 4, 5, SCATTER];

// ================================================================== the board
class Board {
  constructor(rng = Math.random, opts = {}) {
    this.rng = rng;
    this.nid = 1;
    this.cells = new Array(N).fill(null);
    this.reels = REEL_CELLS.map(() => ({ sym: pickWeighted(CFG.reelOdds, rng) }));
    if (!opts.empty) this.deal();
  }
  piece(s, sp = SP_NONE) { return { id: this.nid++, s, sp }; }
  randomSym() { return pickWeighted(CFG.cellOdds, this.rng); }

  /** Fills every match-3 cell: no ready-made matches, at least one move. */
  deal() {
    for (let tries = 0; tries < CFG.fillTries; tries++) {
      for (let i = 0; i < N; i++) this.cells[i] = this.piece(this.randomSym());
      for (let k = 0; k < 60; k++) {
        const runs = this.findRuns();
        if (!runs.length) break;
        for (const r of runs) { const i = r.cells[(this.rng() * r.cells.length) | 0]; this.cells[i] = this.piece(this.randomSym()); }
      }
      if (!this.findRuns().length && this.findMove()) return;
    }
  }

  // ---------------------------------------------------------------- matching
  /** Every line of 3+ in the board: { t, dir: 'h'|'v', cells }. WILDs join any line; 3+ WILDs alone also match. */
  findRuns() {
    const runs = [];
    for (let dir = 0; dir < 2; dir++) {
      const lines = dir === 0 ? H : W, len = dir === 0 ? W : H;
      for (let line = 0; line < lines; line++) {
        const cellAt = k => dir === 0 ? line * W + k : k * W + line;
        for (const t of LINE_TYPES.concat([WILD])) {
          let seg = [];
          const flush = () => {
            if (seg.length >= 3 && (t === WILD || seg.some(i => this.cells[i].s === t))) runs.push({ t, dir: dir ? 'v' : 'h', cells: seg });
            seg = [];
          };
          for (let k = 0; k < len; k++) {
            const i = cellAt(k), p = this.cells[i];
            if (t === WILD ? isWildP(p) : fits(p, t)) seg.push(i); else flush();
          }
          flush();
        }
      }
    }
    // a line of only WILDs is already cleared by a symbol line that contains it
    const covered = new Set();
    runs.forEach(r => { if (r.t !== WILD) r.cells.forEach(i => covered.add(i)); });
    return runs.filter(r => r.t !== WILD || r.cells.some(i => !covered.has(i)));
  }

  /** Runs of the same symbol that share a cell join into one group (that's how L and T shapes are seen). */
  findGroups() {
    const runs = this.findRuns(), parent = runs.map((_, k) => k);
    const root = k => parent[k] === k ? k : (parent[k] = root(parent[k]));
    for (let a = 0; a < runs.length; a++) for (let b = a + 1; b < runs.length; b++) {
      if (runs[a].t === runs[b].t && runs[a].cells.some(i => runs[b].cells.includes(i))) parent[root(a)] = root(b);
    }
    const byRoot = new Map();
    runs.forEach((r, k) => { const g = byRoot.get(root(k)) || { t: r.t, runs: [], cells: new Set() }; g.runs.push(r); r.cells.forEach(i => g.cells.add(i)); byRoot.set(root(k), g); });
    const groups = [...byRoot.values()];
    for (const g of groups) {
      const maxLen = Math.max(...g.runs.map(r => r.cells.length));
      const hasH = g.runs.some(r => r.dir === 'h'), hasV = g.runs.some(r => r.dir === 'v');
      g.special = g.t === WILD ? SP_NONE : maxLen >= 5 ? ORB : (hasH && hasV) ? CROSS : maxLen === 4 ? POWER : SP_NONE;
    }
    return groups;
  }

  /** Is the piece at i part of a line right now? (fast local check used for move finding) */
  matchAt(i) {
    const p = this.cells[i];
    if (!p || p.sp === ORB) return false;
    const types = p.s === WILD ? LINE_TYPES.concat([WILD]) : [p.s];
    for (const t of types) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        let n = 1, hasT = p.s === t;
        for (const sg of [1, -1]) {
          let x = cx(i) + dx * sg, y = cy(i) + dy * sg;
          for (;;) {
            const j = at(x, y);
            if (j < 0) break;
            const q = this.cells[j];
            if (!(t === WILD ? isWildP(q) : fits(q, t))) break;
            if (q.s === t) hasT = true;
            n++; x += dx * sg; y += dy * sg;
          }
        }
        if (n >= 3 && (t === WILD || hasT)) return true;
      }
    }
    return false;
  }

  /** Could these two cells be swapped (neighbours, both holding a piece)? */
  swappable(a, b) {
    return a >= 0 && b >= 0 && a < N && b < N && adjacent(a, b) && !!this.cells[a] && !!this.cells[b];
  }
  /** Would swapping a and b do something? (make a line, or set off an orb / two specials) */
  swapWorks(a, b) {
    if (!this.swappable(a, b)) return false;
    const pa = this.cells[a], pb = this.cells[b];
    if (pa.sp === ORB || pb.sp === ORB || (pa.sp && pb.sp)) return true;
    this.cells[a] = pb; this.cells[b] = pa;
    const ok = this.matchAt(a) || this.matchAt(b);
    this.cells[a] = pa; this.cells[b] = pb;
    return ok;
  }
  /** The first move that works ([a, b]), or null when the board is stuck. */
  findMove() {
    for (let i = 0; i < N; i++) {
      if (!this.cells[i]) continue;
      if (cx(i) < W - 1 && this.swapWorks(i, i + 1)) return [i, i + 1];
      if (cy(i) < H - 1 && this.swapWorks(i, i + W)) return [i, i + W];
    }
    return null;
  }
  /** Every move that works (for the hint: art.js picks a good one). */
  allMoves() {
    const out = [];
    for (let i = 0; i < N; i++) {
      if (!this.cells[i]) continue;
      if (cx(i) < W - 1 && this.swapWorks(i, i + 1)) out.push([i, i + 1]);
      if (cy(i) < H - 1 && this.swapWorks(i, i + W)) out.push([i, i + W]);
    }
    return out;
  }

  // ---------------------------------------------------------------- what specials hit
  /** Cells a special covers when it goes off at cell i. */
  areaOf(sp, i, size = 1) {
    const out = [], x = cx(i), y = cy(i);
    if (sp === POWER) {
      for (let dy = -size; dy <= size; dy++) for (let dx = -size; dx <= size; dx++) { const j = at(x + dx, y + dy); if (j >= 0) out.push(j); }
    } else if (sp === CROSS) {
      for (let k = 0; k < W; k++) out.push(y * W + k);
      for (let k = 0; k < H; k++) if (k !== y) out.push(k * W + x);
    }
    return out;
  }
  /** Rows and columns (for crosses): every cell in rows ys and columns xs. */
  linesOf(xs, ys) {
    const out = new Set();
    for (const y of ys) if (y >= 0 && y < H) for (let k = 0; k < W; k++) out.add(y * W + k);
    for (const x of xs) if (x >= 0 && x < W) for (let k = 0; k < H; k++) out.add(k * W + x);
    return [...out];
  }
  /** The symbol an orb set off by a blast clears: the most common one on the board. */
  commonSym() {
    const n = new Array(NSYM).fill(0);
    for (const p of this.cells) if (p && p.sp !== ORB && p.s >= 0 && p.s < 6) n[p.s]++;
    return n.indexOf(Math.max(...n));
  }

  /**
   * Clears cells, setting off any specials among them (chain reactions), and records what was hit.
   * start: cells to clear; keep: cells not to clear. Records every reel a cleared cell sits in (ph.reels):
   * the slot layer (step 3) decides what touching a reel does.
   */
  blast(start, ph, keep = new Set()) {
    const queue = start.slice(), done = new Set(ph.cleared.map(c => c.i));
    const touch = new Set(ph.reels);
    while (queue.length) {
      const i = queue.shift();
      if (done.has(i) || keep.has(i)) continue;
      const p = this.cells[i];
      if (!p) continue;
      done.add(i);
      ph.cleared.push({ i, p });
      touch.add(reelOf(i));
      if (p.sp === POWER) { ph.effects.push({ kind: 'power', at: i, s: p.s, size: 1 }); queue.push(...this.areaOf(POWER, i)); }
      else if (p.sp === CROSS) { ph.effects.push({ kind: 'cross', at: i, s: p.s }); queue.push(...this.areaOf(CROSS, i)); }
      else if (p.sp === ORB) {
        const t = this.commonSym(), hit = [];
        for (let j = 0; j < N; j++) { const q = this.cells[j]; if (q && q.s === t && !done.has(j)) hit.push(j); }
        ph.effects.push({ kind: 'orb', at: i, s: t, cells: hit });
        queue.push(...hit);
      }
    }
    ph.reels = [...touch].sort((a, b) => a - b);
  }

  /** Points for a clear phase (chain multiplier included). */
  score(ph) {
    const mult = CFG.chainMult[Math.min(ph.chain, CFG.chainMult.length) - 1];
    let pts = 0;
    for (const c of ph.cleared) pts += c.p.sp === ORB ? CFG.orbPoints : CFG.cellPoints[c.p.s] || 0;
    for (const c of ph.created) pts += CFG.specialBonus[c.p.sp];
    return pts * mult;
  }

  /** One round of clearing: the lines on the board now (and any first move's combo effect). */
  clearPhase(chain, prefer = []) {
    const groups = this.findGroups();
    if (!groups.length) return null;
    const ph = { kind: 'clear', chain, before: this.cells.slice(), cleared: [], created: [], effects: [], reels: [], groups: [] };
    const keep = new Set(), make = [];
    for (const g of groups) {
      const cells = [...g.cells];
      ph.groups.push({ t: g.t, cells, special: g.special });
      if (!g.special) continue;
      // where the new special appears: the cell the player moved, else the corner of an L/T, else mid-line
      const free = i => !keep.has(i) && !this.cells[i].sp;
      let spot = prefer.find(i => g.cells.has(i) && free(i));
      if (spot === undefined && g.special === CROSS) {
        const h = g.runs.filter(r => r.dir === 'h'), v = g.runs.filter(r => r.dir === 'v');
        for (const a of h) for (const b of v) for (const i of a.cells) if (spot === undefined && b.cells.includes(i) && free(i)) spot = i;
      }
      if (spot === undefined) {
        const long = g.runs.reduce((a, b) => b.cells.length > a.cells.length ? b : a);
        const mid = long.cells[(long.cells.length / 2) | 0];
        spot = free(mid) ? mid : cells.find(free);
      }
      if (spot === undefined) continue;
      keep.add(spot);
      make.push({ i: spot, from: this.cells[spot], sp: g.special, s: g.special === ORB ? -1 : g.t, group: cells });
    }
    // matched cells clear; the pieces that become specials are used up too (they fly into the new special)
    for (const m of make) ph.cleared.push({ i: m.i, p: m.from, into: m.i });
    const start = [];
    for (const g of groups) for (const i of g.cells) if (!keep.has(i)) start.push(i);
    this.blast(start, ph, keep);
    for (const c of ph.cleared) this.cells[c.i] = null;
    for (const m of make) { const p = this.piece(m.s, m.sp); this.cells[m.i] = p; ph.created.push({ i: m.i, p, group: m.group }); }
    for (const c of ph.cleared) if (c.into === undefined) {
      const m = make.find(m => m.group.includes(c.i));
      if (m) c.into = m.i;
    }
    ph.points = this.score(ph);
    return ph;
  }

  /** The first clear of a move that swaps an orb or two specials together. */
  comboPhase(a, b) {
    const pa = this.cells[a], pb = this.cells[b]; // already swapped: pa is now at a, pb at b
    const ph = { kind: 'clear', chain: 1, combo: null, before: this.cells.slice(), cleared: [], created: [], effects: [], reels: [], groups: [] };
    const both = [a, b];
    const orbP = pa.sp === ORB ? pa : pb.sp === ORB ? pb : null;
    if (pa.sp === ORB && pb.sp === ORB) {
      ph.combo = 'orb+orb';
      const all = []; for (let i = 0; i < N; i++) if (this.cells[i]) all.push(i);
      ph.effects.push({ kind: 'nova', at: b });
      this.blast(both.concat(all), ph);
    } else if (orbP) {
      const orbAt = orbP === pa ? a : b, other = orbP === pa ? pb : pa, otherAt = orbP === pa ? b : a;
      const t = other.s, hit = [];
      for (let j = 0; j < N; j++) { const q = this.cells[j]; if (q && q.s === t && q.sp !== ORB && j !== otherAt) hit.push(j); }
      if (other.sp) {
        // orb + power / cross: every symbol of that kind becomes that special, then they all go off
        ph.combo = 'orb+' + SP_NAMES[other.sp];
        ph.converted = [];
        for (const j of hit) { const np = this.piece(t, other.sp); ph.converted.push({ i: j, p: np }); this.cells[j] = np; }
      } else ph.combo = 'orb';
      ph.effects.push({ kind: 'orb', at: orbAt, s: t, cells: hit.concat([otherAt]) });
      // the orb itself is used up without going off again
      ph.cleared.push({ i: orbAt, p: orbP });
      this.blast([otherAt].concat(hit), ph, new Set([orbAt]));
      ph.reels = [...new Set(ph.reels.concat([reelOf(orbAt)]))].sort((x, y) => x - y);
    } else {
      // two specials together: a bigger blast centred where the moved piece landed
      const kinds = [pa.sp, pb.sp].sort().join('+'), x = cx(b), y = cy(b);
      ph.cleared.push({ i: a, p: pa }, { i: b, p: pb });
      let area;
      if (kinds === POWER + '+' + POWER) { ph.combo = 'power+power'; area = this.areaOf(POWER, b, 2); ph.effects.push({ kind: 'power', at: b, s: pb.s, size: 2 }); }
      else if (kinds === CROSS + '+' + CROSS) { ph.combo = 'cross+cross'; area = this.linesOf([cx(a), x], [cy(a), y]); ph.effects.push({ kind: 'cross', at: a, s: pa.s }, { kind: 'cross', at: b, s: pb.s }); }
      else { ph.combo = 'power+cross'; area = this.linesOf([x - 1, x, x + 1], [y - 1, y, y + 1]); ph.effects.push({ kind: 'bigcross', at: b, s: pb.s }); }
      this.blast(area, ph, new Set(both));
      ph.reels = [...new Set(ph.reels.concat(both.map(reelOf)))].sort((x, y) => x - y);
    }
    for (const c of ph.cleared) this.cells[c.i] = null;
    ph.points = this.score(ph);
    return ph;
  }

  // ---------------------------------------------------------------- gravity
  /**
   * Symbols fall straight down, through the reel frames; new symbols enter at the top of the machine.
   * Returns a 'fall' phase: each moving piece with its path as [tick, x, y] samples (y = -1 is just above
   * the board). One tick = one cell of falling.
   */
  gravity() {
    const ph = { kind: 'fall', before: this.cells.slice(), moves: [], ticks: 0 };
    for (let x = 0; x < W; x++) {
      let dest = H - 1, spawned = 0;
      for (let y = H - 1; y >= 0; y--) {
        const i = y * W + x, p = this.cells[i];
        if (!p) continue;
        if (y !== dest) { this.cells[dest * W + x] = p; this.cells[i] = null; ph.moves.push({ p, path: [[0, x, y], [dest - y, x, dest]] }); }
        dest--;
      }
      // new symbols queue up above the board and fall in together
      for (; dest >= 0; dest--) {
        const p = this.piece(this.randomSym()), from = -1 - spawned++;
        this.cells[dest * W + x] = p;
        ph.moves.push({ p, path: [[0, x, from], [dest - from, x, dest]] });
      }
    }
    ph.ticks = ph.moves.reduce((m, mv) => Math.max(m, mv.path[1][0]), 0);
    return ph;
  }

  // ---------------------------------------------------------------- moves
  /**
   * The player swaps a and b. Returns { ok, phases, points, chain }.
   * A swap that makes nothing bounces back (ok false, one 'swap' phase with ok false).
   */
  swap(a, b) {
    if (!this.swappable(a, b)) return { ok: false, phases: [], points: 0, chain: 0 };
    const pa = this.cells[a], pb = this.cells[b];
    const swapPh = { kind: 'swap', a, b, before: this.cells.slice(), ok: true };
    if (!this.swapWorks(a, b)) { swapPh.ok = false; return { ok: false, phases: [swapPh], points: 0, chain: 0 }; }
    this.cells[a] = pb; this.cells[b] = pa;
    const phases = [swapPh];
    const combo = pa.sp === ORB || pb.sp === ORB || (pa.sp && pb.sp);
    let chain = 1, ph = combo ? this.comboPhase(a, b) : this.clearPhase(1, [b, a]);
    while (ph) {
      phases.push(ph);
      phases.push(this.gravity());
      ph = this.clearPhase(++chain);
    }
    const points = phases.reduce((s, p) => s + (p.points || 0), 0);
    return { ok: true, phases, points, chain: chain - 1 };
  }

  /** Re-deals the symbols in place (specials stay) until there are no lines and a move exists. */
  shuffle() {
    const ph = { kind: 'shuffle', before: this.cells.slice() };
    for (let tries = 0; tries < CFG.fillTries; tries++) {
      for (let i = 0; i < N; i++) { const p = this.cells[i]; if (p && !p.sp) this.cells[i] = this.piece(this.randomSym()); }
      for (let k = 0; k < 60; k++) {
        const runs = this.findRuns(); if (!runs.length) break;
        for (const r of runs) { const i = r.cells.find(j => !this.cells[j].sp); if (i !== undefined) this.cells[i] = this.piece(this.randomSym()); }
      }
      if (!this.findRuns().length && this.findMove()) break;
    }
    ph.after = this.cells.slice();
    return ph;
  }
}

// ================================================================== a game in progress (grows in later steps)
class Game {
  constructor(seed = (Math.random() * 1e9) | 0) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.board = new Board(this.rng);
    this.score = 0; this.moves = 0; this.bestChain = 0; this.specialsMade = 0;
  }
  /** Swap two cells. Phases come back for art.js to play; a stuck board shuffles itself at the end. */
  move(a, b) {
    const r = this.board.swap(a, b);
    if (r.ok) {
      this.moves++; this.score += r.points;
      this.bestChain = Math.max(this.bestChain, r.chain);
      for (const ph of r.phases) if (ph.created) this.specialsMade += ph.created.length;
      if (!this.board.findMove()) { const sh = this.board.shuffle(); sh.stuck = true; r.phases.push(sh); }
    }
    return r;
  }
}

// ================================================================== saves
const SAVE_DEFAULT = () => ({ sound: true, vibe: true, best: 0 });
const SAVE = (() => {
  let d = {};
  try { d = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(CFG.saveKey)) || '{}') || {}; } catch (e) { d = {}; }
  return Object.assign(SAVE_DEFAULT(), d);
})();
function saveNow() { try { localStorage.setItem(CFG.saveKey, JSON.stringify(SAVE)); } catch (e) { /* private mode or Node */ } }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CFG, W, H, N, REEL_W, REEL_H, REELS_X, REELS_Y, NREELS, REEL_CELLS, NSYM, WILD, SCATTER, SP_NONE, POWER, ORB, CROSS, SP_NAMES,
    cx, cy, at, reelOf, adjacent, around, mulberry32, pickWeighted, fits, Board, Game, SAVE, saveNow };
}
