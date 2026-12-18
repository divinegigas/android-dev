'use strict';
// Gods of the Reels: the rules. No drawing here (that's art.js) and no sound (audio.js).
//
// The machine is a classic 5-reel slot, 3 rows of reels: 15 REELS (windows), each 2 cells wide and 3 tall,
// making one 10 x 9 match-3 board (cell index i = y * 15 + x). Every cell is a match-3 cell.
// Each reel has one big slot symbol, drawn as the picture behind its cells. Reel frames are only drawn:
// matching, swapping and gravity all work across them.
//
// The engine resolves a whole move instantly and returns a list of PHASES (swap, clear, fall, shuffle)
// that art.js replays as animation. Each phase carries a snapshot of the board from before it.

// ---------------------------------------------------------------- TUNING
const CFG = {
  saveKey: 'godsreels.v1',
  // Odds of each symbol appearing on a new match-3 cell (weights, not percentages):
  //            7 regular symbols: scarab, ankh, eye, cat, pyramid, mask, lotus     WILD  SCATTER
  cellOdds:   [16, 16, 15, 15, 14, 13, 13,                                        2,    0],
  // Odds of each symbol on a reel (the big picture behind each reel; the slot layer spins them in step 3)
  reelOdds:   [22, 20, 17, 14, 11, 7, 9,                                          4,    6],
  // Points for clearing one cell of each symbol (orb pieces score orbPoints)
  cellPoints: [10, 12, 15, 20, 25, 30, 28,                                        40,   40],
  orbPoints: 60,
  chainMult: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15],   // score multiplier for cascade 1, 2, 3, ... (last repeats)
  specialBonus: [0, 100, 400, 200],                // bonus for MAKING a special: none, POWER, ORB, CROSS
  hintAfter: 5,          // seconds without a move before the hint glows

  // ---- the slot layer
  respinMeter: 5,        // symbols cleared inside a reel to fill its meter: then that reel mini re-spins
  lockCharge: 3,         // matches of a reel's own symbol made inside it: then the reel LOCKS (held through the next full spin)
  // Paylines across the 5 reels: the row (0 top, 1 middle, 2 bottom) the line passes in each reel column, left to right.
  lines: [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
    [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 2, 1, 0, 1],
  ],
  // What a line pays for 3, 4 and 5 in a row from the left, per symbol (WILD substitutes for any; 3+ WILDs pay as WILD)
  pays: [
    [150, 400, 1200],    // scarab
    [200, 500, 1500],    // ankh
    [250, 700, 2000],    // eye of Horus
    [300, 900, 2500],    // cat statue
    [400, 1200, 4000],   // pyramid
    [600, 2000, 6000],   // pharaoh mask
    [500, 1500, 5000],   // sacred lotus
    [1000, 3000, 10000], // WILD: Ra sun disk
  ],
  freeSpinsFor: [0, 0, 0, 3, 4, 5], // free spins for 3, 4, 5+ SCATTER reels on the machine
  freeSpinRetrigger: false, // can free spins win more free spins? (off: keeps a round under about 7 minutes)
  freeSpinMult: 2,       // payline wins during free spins start multiplied by this ...
  runMultStep: 1,        // ... and every free spin that wins a line raises it (x2, x3, x4 ...) for the rest of the run
  // FREE SPIN RUN: won free spins play back to back by themselves (no moves in between, the board stays). Every winning
  // line drops a special onto the board at the reel where the line ends: 3 in a row POWER, 4 CROSS, 5 a WILD ORB;
  // a free spin that wins nothing still drops a POWER. Then you play your moves on a board full of specials.
  runGifts: [0, 0, 0, 1, 3, 2], // special per line length (POWER=1, ORB=2, CROSS=3)

  // ---- the game loop: SPIN gives you moves; run out of spins and moves and the game is over
  startSpins: 3,         // spins you start a game with
  // The spin decides your moves: movesBase, plus what every one of the 15 reels lands on (rarer = more), at least movesMin.
  // Moves are counted up on screen as each column stops. Unused moves are lost when you spin again.
  movesBase: 1,
  reelMoves: [0, 0, 0, 1, 1, 1, 1, 2, 1], // per symbol: scarab, ankh, eye, cat, pyramid, pharaoh, lotus, WILD, sarcophagus
  movesMin: 5,           // a dud spin still gives this many (averages about 8.5, usually 6 to 12)
  meterStart: 3000,      // match points needed to fill the spin meter the first time (fills give +1 SPIN)
  meterGrow: 2,          // each fill doubles the next one (3,000, 6,000, 12,000 ...), so spins dry up and the game ends
  bonusSpecial: 1,       // extra moves for making a special piece
  bonusCombo: 1,         // extra moves for swapping two specials together
  bonusChain: [0, 0, 0, 0, 1, 1, 2], // extra moves for a cascade of 1, 2, 3, ... (last repeats)
  fillTries: 400,        // attempts to deal a starting board with no matches and at least one move

  // ---- the Treasure of Ra (jackpot): every special you make adds to it; when it fills, pieces turn into specials
  jackpotWorth: [0, 1, 3, 2],  // what making a special adds: none, POWER, ORB, CROSS
  jackpotStart: 5,             // to fill it the first time
  jackpotGrow: 1.25,           // each payout makes the next one bigger
  jackpotGives: [1, 1, 1, 3, 3, 2], // the specials it creates: 3 POWER (1), 2 CROSS (3), 1 WILD ORB (2)
  jackpotPoints: 1500,         // points for filling it (x the number of times it has filled)
  risingSunPoints: 1000, // a whole reel column showing the Ra sun disk (3 WILD reels): RISING SUN! (x the run multiplier in a free spin run)
  jackpotFreeSpins: 3,   // a full Treasure of Ra also gives this many free spins: a FREE SPIN RUN straight after the lightning
  // ---- more ways to win free spins (besides 3+ SCATTER reels and the Treasure). 0 turns one off.
  // Not while a free spin run plays (same as scatters: CFG.freeSpinRetrigger). About how often, in a test of random play:
  chainFreeAt: 5,        // GODS' CHAIN: one move cascades this many times or more ... (about 1 game in 2)
  chainFreeSpins: 2,     // ... for this many free spins
  fiveFreeSpins: 1,      // FIVE OF A KIND: a line of 5 in a row (outside a free spin run) (about once a game)
  orbClashFreeSpins: 3,  // ORB CLASH: swap two WILD ORBS into each other (rare)

  // ---- each table's twist (same rules everywhere, plus one or two twists per table; Game.table says which table)
  // TEMPLE OF RA, the Cursed Sarcophagus: a sarcophagus that lands without winning free spins is SEALED. It stays on its
  // reel through spins (still counting towards free spins) until you break its seals by matching inside that reel.
  curseSeals: 3,         // matches inside the reel to open it
  curseMax: 1,           // most sealed at once (more makes free spins far too common)
  curseGifts: [55, 33, 12], // odds of what's inside: points, a special in that reel, +1 SPIN
  cursePoints: 1000,     // the points prize (x the number of sarcophagi opened this game, up to x5)
  // MOUNT OLYMPUS, Gods' Favour: before every spin you pick a god to bless it (free spin runs are not blessed)
  //   ZEUS: his thunderbolt strikes the reel where a WILD does the most good (it stays WILD until the next spin)
  //   POSEIDON: a tide of the symbol the reels landed on most: the board is dealt (and refills) with far more of it
  //   ATHENA: wisdom, plain and simple: extra moves
  favours: ['zeus', 'poseidon', 'athena'],
  zeusBolts: 2,          // Zeus: reels struck
  tideOdds: 3,           // Poseidon: that symbol's odds on the board are multiplied by this until the next spin
  athenaMoves: 2,        // Athena: extra moves
  // HALLS OF ASGARD, Frozen Reels: frost can freeze a reel as it lands. A frozen reel keeps its symbol (it never
  // re-spins) and holds an ICE PRIZE that grows with every move you make and doubles every spin it survives.
  // Each match touching the reel (inside it or right next to it) CRACKS the ice; the last crack SHATTERS it: the prize
  // pays and the reel re-spins. Ice still frozen when the game ends is lost (the gamble: break it now, or let it grow?)
  frostChance: 0.5,      // chance a regular spin freezes a reel
  frostMax: 1,           // most frozen at once
  frostStart: 1000,      // the prize when it freezes
  frostPerMove: 200,     // added for every move you make while it's frozen
  frostSpinMult: 2,      // the prize is multiplied by this each spin it survives ...
  frostCap: 20000,       // ... up to this
  frostHits: 3,          // cracks to shatter it (with 1 it broke within a few moves, for tiny prizes)
  // PALACE OF FOUR KINGS, the Four Kings: a Heavenly King guards each corner reel. When a spin lands a King on a corner,
  // he takes his THRONE: that reel keeps its King through spins and free spin runs (no meter, pips or WILD). When all
  // four thrones are taken, the FOUR KINGS AWAKEN: a big prize and free spins, then the thrones empty again.
  kingReels: [0, 4, 10, 14], // the four corner reels
  kingSym: 5,            // the Heavenly King
  kingOdds: 3,           // an empty throne lands its King this many times as often as a normal reel would
  kingsPoints: 8888,     // the prize when all four awaken (lucky eights)
  kingsFreeSpins: 2,     // ... and the free spins that come with it
  // SAKURA SHRINE, the Blossom Tree: a sakura tree beside the machine grows with every sakura blossom you clear. When it
  // is in FULL BLOOM a PETAL STORM sweeps the board: a prize, and specials dropped on blossoms. Then it starts again,
  // a little hungrier each time.
  bloomSym: 6,           // the sakura blossom
  bloomNeed: 20,         // blossoms cleared for the first full bloom ...
  bloomGrow: 1.5,        // ... and each next one needs this many times more
  bloomPoints: 2500,     // the PETAL STORM prize, x the number of blooms this game (up to x4)
  bloomGifts: [1, 1, 3], // the specials it drops on blossoms: 2 POWER, 1 CROSS
  // ATLANTIS, the Kraken's Grip: as a regular spin lands, the Kraken may wrap a tentacle round a reel, going for one on
  // a winning line if there is one. A GRIPPED reel can't pay: it breaks every line through it and counts as no scatter
  // or WILD. It holds its symbol through spins until you beat the tentacle back: every match touching the reel (inside
  // it or right next to it) is a hit, and the last hit drives the Kraken off: a prize, and the reel is free again with
  // its symbol, so a line it was holding hostage pays at last.
  krakenChance: 0.4,     // chance a regular spin brings the Kraken (only one reel gripped at a time)
  krakenMax: 1,          // most reels gripped at once
  krakenHits: 3,         // hits to drive it off
  krakenPoints: 1500,    // the prize, x the number of times you've driven it off this game (up to x4)

  // ---- REEL FRENZY: one move whose clears re-spin this many reels is a frenzy; each re-spun reel pays a bonus
  frenzyAt: 4,
  frenzyPerReel: 250,
  // big-win celebrations by the points one move (or spin) won: BIG WIN, MEGA WIN, EPIC WIN
  bigWinAt: [2500, 6000, 15000],
};

// ---------------------------------------------------------------- the machine's shape
const REEL_W = 2, REEL_H = 3, REELS_X = 5, REELS_Y = 3, NREELS = REELS_X * REELS_Y;
const W = REEL_W * REELS_X, H = REEL_H * REELS_Y, N = W * H;   // 10 x 9
const NREG = 7, NSYM = 9, WILD = 7, SCATTER = 8;   // symbols 0-6 are the regular ones
const GRIPPED = -1;     // what a reel in the Kraken's grip counts as on the paylines: nothing at all (Atlantis)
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
const LINE_TYPES = [...Array(NREG).keys(), SCATTER];

// ================================================================== the board
class Board {
  constructor(rng = Math.random, opts = {}) {
    this.rng = rng;
    this.nid = 1;
    this.cells = new Array(N).fill(null);
    // each reel: its symbol, its re-spin meter, its lock charge (pips), and whether it's locked or turned WILD
    this.reels = REEL_CELLS.map(() => ({ sym: pickWeighted(CFG.reelOdds, rng), meter: 0, charge: 0, locked: false, wild: false }));
    this.onClear = null; // the slot layer's hook: called after every clear, may return a 'reels' phase
    if (!opts.empty) this.deal();
  }
  piece(s, sp = SP_NONE) { return { id: this.nid++, s, sp }; }
  randomSym() {
    if (!(this.tide >= 0)) return pickWeighted(CFG.cellOdds, this.rng);
    return pickWeighted(CFG.cellOdds.map((v, s) => s === this.tide ? v * CFG.tideOdds : v), this.rng); // Poseidon's tide
  }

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
    for (const p of this.cells) if (p && p.sp !== ORB && p.s >= 0 && p.s < NREG) n[p.s]++;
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
      if (this.onClear) { const rp = this.onClear(ph); if (rp) phases.push(rp); }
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

// ================================================================== a game in progress: the match board + the slot layer
class Game {
  constructor(seed = (Math.random() * 1e9) | 0, table = 'egypt') {
    this.seed = seed; this.table = table;
    this.opened = 0;       // sarcophagi opened this game (Temple of Ra)
    this.pendingGifts = []; // specials won during a move, placed when it ends
    this.favour = null;    // the god blessing this spin (Mount Olympus)
    this.tide = -1;        // Poseidon's tide: the symbol the board is full of until the next spin
    this.kingsAwoken = 0;  // times the Four Kings awoke this game (Palace of Four Kings)
    this.bloom = 0; this.bloomTarget = CFG.bloomNeed; this.blooms = 0; // the Blossom Tree (Sakura Shrine)
    this.krakens = 0;      // times the Kraken was driven off this game (Atlantis)
    this.rng = mulberry32(seed);
    this.board = new Board(this.rng);
    this.board.onClear = ph => this.afterClear(ph);
    this.score = 0; this.moves = 0; this.bestChain = 0; this.specialsMade = 0;
    this.spins = 0; this.freeSpins = 0; this.spinFree = false; this.biggestWin = 0;
    this.spinsLeft = CFG.startSpins;  // regular spins in hand
    this.movesLeft = 0;               // moves left from the last spin (0 at the start: SPIN first)
    this.meter = 0; this.meterTarget = CFG.meterStart; this.meterFills = 0;
    this.stuck = false;               // no move left on the board: spin to deal a new one
    this.jackpot = 0; this.jackpotTarget = CFG.jackpotStart; this.jackpots = 0;
    this.frenzies = 0;
    this.over = false;
    this.paid = {};        // line -> 'symbol:count' already paid since the last full spin
    this.sunPaid = {};     // reel column -> true: its RISING SUN was paid (again only once the column breaks)
    this.lastScatter = 0;  // scatter reels already rewarded since the last full spin
    // the machine starts on a quiet set of reels (no line standing that was never paid)
    for (let k = 0; k < 200 && this.evalLines().length; k++) this.board.reels.forEach(r => { r.sym = this.rollReel(); });
  }
  /** A reel's new symbol. On the Palace table an empty corner throne lands its King more often. */
  rollReel(k = -1) {
    if (this.table === 'china' && CFG.kingReels.includes(k) && !this.board.reels[k].king) {
      const odds = CFG.reelOdds.slice(); odds[CFG.kingSym] *= CFG.kingOdds;
      return pickWeighted(odds, this.rng);
    }
    return pickWeighted(CFG.reelOdds, this.rng);
  }
  /** The symbol a reel counts as on the paylines (a reel in the Kraken's grip counts as nothing). */
  effSym(k) { const r = this.board.reels[k]; return r.grip > 0 ? GRIPPED : r.wild ? WILD : r.sym; }
  reelsSnapshot() { return this.board.reels.map(r => Object.assign({}, r)); }

  // ---------------------------------------------------------------- paylines
  /** The win on one line right now, or null: { line, sym, count, pay, reels }. */
  lineWin(li) {
    const L = CFG.lines[li], syms = L.map((row, col) => this.effSym(row * REELS_X + col));
    const pay = (t, n) => n >= 3 ? CFG.pays[t][Math.min(n, 5) - 3] : 0;
    let lead = 0; while (lead < 5 && syms[lead] === WILD) lead++;
    let best = lead >= 3 ? { sym: WILD, count: lead, pay: pay(WILD, lead) } : null;
    if (lead < 5 && syms[lead] !== SCATTER && syms[lead] !== GRIPPED) {
      const t = syms[lead]; let n = lead;
      while (n < 5 && (syms[n] === t || syms[n] === WILD)) n++;
      if (n >= 3 && (!best || pay(t, n) > best.pay)) best = { sym: t, count: n, pay: pay(t, n) };
    }
    if (!best) return null;
    best.line = li; best.reels = L.slice(0, best.count).map((row, col) => row * REELS_X + col);
    return best;
  }
  evalLines() { const out = []; CFG.lines.forEach((_, li) => { const w = this.lineWin(li); if (w) out.push(w); }); return out; }
  /** Lines with 2 in a row from the left whose 3rd reel could still change: the reel to chase. */
  nearMisses() {
    const out = [];
    CFG.lines.forEach((L, li) => {
      if (this.lineWin(li)) return;
      const s0 = this.effSym(L[0] * REELS_X), s1 = this.effSym(L[1] * REELS_X + 1);
      if (s0 === SCATTER || s1 === SCATTER || s0 === GRIPPED || s1 === GRIPPED) return;
      const t = s0 === WILD ? s1 : s0;
      if (!(s0 === t || s0 === WILD) || !(s1 === t || s1 === WILD)) return;
      const need = L[2] * REELS_X + 2, r = this.board.reels[need];
      if (!r.locked && !r.wild && !(r.grip > 0)) out.push({ line: li, sym: t, need });
    });
    return out;
  }
  /** Pays every line that is new (or better) since it was last paid. Returns the new wins. */
  payLines() {
    const wins = this.evalLines(), fresh = [], mult = this.spinFree ? (this.runMult || CFG.freeSpinMult) : 1;
    const standing = new Set(wins.map(w => w.line));
    for (const li of Object.keys(this.paid)) if (!standing.has(+li)) delete this.paid[li]; // broken lines can pay again
    for (const w of wins) {
      const key = w.sym + ':' + w.count;
      if (this.paid[w.line] === key) continue;
      this.paid[w.line] = key;
      w.mult = mult; w.pay *= mult;
      fresh.push(w);
    }
    return fresh;
  }
  /** RISING SUN: a reel column whose 3 reels all show the Ra sun disk (landed or turned WILD) pays a bonus, once. */
  risingSuns() {
    const cols = [];
    for (let c = 0; c < REELS_X; c++) {
      let full = true; for (let row = 0; row < REELS_Y; row++) if (this.effSym(row * REELS_X + c) !== WILD) full = false;
      if (!full) { delete this.sunPaid[c]; continue; }
      if (!this.sunPaid[c]) { this.sunPaid[c] = true; cols.push(c); }
    }
    const mult = this.spinFree ? (this.runMult || CFG.freeSpinMult) : 1;
    return { cols, points: cols.length * CFG.risingSunPoints * mult };
  }
  /** 3+ SCATTER reels give free spins (more scatters later in the same spin top it up). */
  checkScatter() {
    let n = 0; for (let k = 0; k < NREELS; k++) if (this.effSym(k) === SCATTER) n++;
    if (n < 3 || n <= this.lastScatter) return null;
    if (!CFG.freeSpinRetrigger && this.spinFree) return null; // no more free spins while playing free spins
    const award = CFG.freeSpinsFor[Math.min(n, 5)] - CFG.freeSpinsFor[Math.min(Math.max(this.lastScatter, 0), 5)];
    this.lastScatter = n;
    this.freeSpins += award;
    const reels = []; for (let k = 0; k < NREELS; k++) if (this.effSym(k) === SCATTER) reels.push(k);
    return { count: n, award, reels };
  }

  // ---------------------------------------------------------------- full spin
  /** Spins every reel (locked reels are held, then unlock) and deals a fresh match board. */
  /** Free spins are used first, then regular ones. */
  canSpin() { return !this.over && (this.freeSpins > 0 || this.spinsLeft > 0); }
  /** Mount Olympus asks you to pick a god before a (regular) spin. */
  needsFavour() { return this.table === 'olympus' && this.freeSpins === 0; }
  spin(favour) {
    if (!this.canSpin()) return null;
    const b = this.board, before = b.cells.slice();
    const free = this.freeSpins > 0;
    if (!this.needsFavour() || !CFG.favours.includes(favour)) favour = null;
    this.favour = favour; this.tide = b.tide = -1;
    if (free) this.freeSpins--; else this.spinsLeft--;
    this.spinFree = free; this.spins++;
    this.stuck = false;
    const reels = b.reels.map((r, k) => {
      const from = this.effSym(k), held = r.locked || r.curse > 0 || r.ice > 0 || !!r.king || r.grip > 0;
      r.wild = false; r.charge = 0; r.locked = false;
      if (!held) r.sym = this.rollReel(k);
      return { k, from: from === GRIPPED ? r.sym : from, to: r.sym, held, sealed: r.curse > 0, frozen: r.ice > 0, throne: !!r.king, gripped: r.grip > 0 };
    });
    if (favour === 'poseidon') this.tide = b.tide = this.tideSym();
    b.deal(); b.tide = -1; // the tide shapes the fresh board only (refills are normal, or cascades never end)
    // the moves this spin gives: each reel adds its symbol's moves
    const per = b.reels.map(r => CFG.reelMoves[r.sym]), sum = CFG.movesBase + per.reduce((a, v) => a + v, 0);
    this.movesLeft = this.movesGiven = Math.max(CFG.movesMin, sum);
    const moves = { base: CFG.movesBase, per, topUp: this.movesGiven - sum, total: this.movesGiven };
    this.paid = {}; this.sunPaid = {}; this.lastScatter = 0;
    const tease = this.teaseCols();
    const phases = [{ kind: 'spin', before, after: b.cells.slice(), reels, free, tease, moves, reelsAfter: this.reelsSnapshot(), favour }];
    if (favour) phases.push(this.blessing(favour));
    const kraken = this.krakenSpin(free); // the Kraken strikes as the reels land, before anything pays
    const wins = this.payLines(), scatter = this.checkScatter(), sun = this.risingSuns();
    const kings = this.kingsSpin(), kingsPoints = kings.awoken ? kings.awoken.points : 0;
    const points = wins.reduce((t, w) => t + w.pay, 0) + sun.points + kingsPoints;
    const seals = this.sealSarcophagi(scatter, b.reels.map((_, k) => k));
    const frost = this.frostSpin(free);
    if (wins.length || scatter || sun.cols.length || seals.sealed.length || frost.frozen.length || frost.grown.length || kings.crowned.length || kings.awoken || kraken.gripped.length) phases.push({ kind: 'reels', before: b.cells.slice(), respins: [], locks: [], wilds: [], charges: [], wins, scatter, points, suns: sun.cols, sunPoints: sun.points, sealed: seals.sealed, unsealed: seals.unsealed, frozen: frost.frozen, grown: frost.grown, crowned: kings.crowned, awoken: kings.awoken, kingsPoints, gripped: kraken.gripped, hostage: kraken.hostage, after: this.reelsSnapshot() });
    this.score += points; this.biggestWin = Math.max(this.biggestWin, points);
    const out = { phases, points, free, total: points };
    const bonus = this.bonusFreeSpins({ wins }); if (bonus) phases.push(bonus);
    if (this.freeSpins > 0) this.addRun(out);
    out.winTier = CFG.bigWinAt.filter(v => out.total >= v).length;
    this.biggestWin = Math.max(this.biggestWin, out.total);
    return out;
  }
  /** Which columns stop slowly to tease: a line already running into them, or 2+ scatters before them. */
  teaseCols() {
    const tease = [false, false, false, false, false];
    for (let c = 2; c < REELS_X; c++) {
      let sc = 0; for (let k = 0; k < NREELS; k++) if (k % REELS_X < c && this.effSym(k) === SCATTER) sc++;
      const running = CFG.lines.some(L => {
        const syms = L.slice(0, c).map((row, col) => this.effSym(row * REELS_X + col));
        if (syms.includes(SCATTER) || syms.includes(GRIPPED)) return false;
        const t = syms.find(x => x !== WILD); return syms.every(x => x === WILD || x === t);
      });
      tease[c] = running || sc >= 2;
    }
    return tease;
  }
  /** Plays the free spins won (if any) straight away and adds them to a spin's or move's result. */
  addRun(r) {
    const run = this.freeRun();
    r.phases.push(...run.phases); r.run = run.run; r.total = (r.total || 0) + run.run.total;
  }
  /**
   * FREE SPIN RUN: every free spin plays now, back to back. The board is not re-dealt: each spin's winning lines
   * (multiplied by the run multiplier, which grows with every winning spin) drop specials onto it.
   */
  freeRun() {
    const b = this.board, phases = [];
    let of = this.freeSpins;
    let mult = CFG.freeSpinMult, total = 0, made = 0, n = 0, best = 0;
    this.spinFree = true;
    while (this.freeSpins > 0) {
      this.freeSpins--; n++; this.spins++;
      const before = b.cells.slice();
      const reels = b.reels.map((r, k) => {
        const from = this.effSym(k), held = r.locked || r.curse > 0 || r.ice > 0 || !!r.king || r.grip > 0;
        r.wild = false; r.charge = 0; r.locked = false; r.meter = 0;
        if (!held) r.sym = this.rollReel(k);
        return { k, from: from === GRIPPED ? r.sym : from, to: r.sym, held, gripped: r.grip > 0 };
      });
      this.paid = {}; this.sunPaid = {}; this.lastScatter = 0; this.runMult = mult;
      const info = { n, of, mult };
      phases.push({ kind: 'spin', before, after: before, reels, free: true, keep: true, run: info, tease: this.teaseCols(), moves: null, reelsAfter: this.reelsSnapshot() });
      const wins = this.payLines(), sun = this.risingSuns(), kings = this.kingsSpin(), kingsPoints = kings.awoken ? kings.awoken.points : 0;
      if (kings.awoken) { of += kings.awoken.spins; info.of = of; }
      const points = wins.reduce((t, w) => t + w.pay, 0) + sun.points + kingsPoints;
      total += points; this.score += points; best = Math.max(best, points);
      if (wins.length || sun.cols.length || kings.crowned.length || kings.awoken) phases.push({ kind: 'reels', before: b.cells.slice(), respins: [], locks: [], wilds: [], charges: [], wins, scatter: null, points, suns: sun.cols, sunPoints: sun.points, crowned: kings.crowned, awoken: kings.awoken, kingsPoints, after: this.reelsSnapshot(), run: info });
      // the gifts: a special where each winning line ends (or a POWER somewhere if nothing won)
      const gifts = wins.length ? wins.map(w => ({ k: w.reels[w.reels.length - 1], sp: CFG.runGifts[Math.min(w.count, 5)] })) : [{ k: -1, sp: POWER }];
      const pre = b.cells.slice(), transforms = [];
      for (const gft of gifts) {
        const pool = (gft.k >= 0 ? REEL_CELLS[gft.k] : [...Array(N).keys()]).filter(i => b.cells[i] && !b.cells[i].sp && b.cells[i].s !== WILD && !transforms.some(t => t.i === i));
        if (!pool.length) continue;
        const i = pool[(this.rng() * pool.length) | 0];
        const p = gft.sp === ORB ? b.piece(-1, ORB) : b.piece(b.cells[i].s, gft.sp);
        b.cells[i] = p; transforms.push({ i, p, from: pre[i] }); made++;
      }
      if (transforms.length) phases.push({ kind: 'gift', before: pre, transforms, after: b.cells.slice(), run: info });
      if (wins.length) mult += CFG.runMultStep;
    }
    this.spinFree = false; this.runMult = 0;
    if (!b.findMove()) this.stuck = true;
    return { phases, run: { spins: n, total, specials: made, mult, best } };
  }

  // ---------------------------------------------------------------- Gods' Favour (Mount Olympus)
  /** Poseidon's tide: the regular symbol most of the reels landed on (ties: the rarer, richer one). */
  tideSym() {
    const n = new Array(NREG).fill(0); this.board.reels.forEach(r => { if (r.sym < NREG) n[r.sym]++; });
    let best = 0; for (let s = 1; s < NREG; s++) if (n[s] >= n[best]) best = s;
    return best;
  }
  /** Zeus: the reel where a WILD wins the most (a free reel, not a sarcophagus); if none wins, one in the middle column. */
  zeusReel(skip = []) {
    const reels = this.board.reels, value = () => this.evalLines().reduce((t, w) => t + w.pay, 0), base = value();
    let best = -1, bestV = base;
    for (let k = 0; k < NREELS; k++) {
      const r = reels[k]; if (skip.includes(k) || r.wild || r.sym === SCATTER || r.sym === WILD) continue;
      r.wild = true; const v = value(); r.wild = false;
      if (v > bestV || (v === bestV && best >= 0 && v > base && this.rng() < 0.5)) { best = k; bestV = v; }
    }
    if (best < 0) {
      const ok = k => !skip.includes(k) && !reels[k].wild && reels[k].sym !== SCATTER;
      const mid = [2, 7, 12].filter(ok), any = [...Array(NREELS).keys()].filter(ok), pool = mid.length ? mid : any;
      best = pool.length ? pool[(this.rng() * pool.length) | 0] : 7;
    }
    return best;
  }
  /** The god's blessing, right after the reels land (before the lines pay): a 'favour' phase. */
  blessing(god) {
    const ph = { kind: 'favour', god };
    if (god === 'zeus') {
      ph.ks = [];
      for (let n = 0; n < CFG.zeusBolts; n++) { const k = this.zeusReel(ph.ks), r = this.board.reels[k]; r.wild = true; r.meter = 0; r.charge = 0; ph.ks.push(k); }
    }
    else if (god === 'poseidon') { ph.sym = this.tide; ph.count = this.board.cells.filter(p => p && p.s === this.tide).length; }
    else if (god === 'athena') { this.movesLeft += CFG.athenaMoves; this.movesGiven += CFG.athenaMoves; ph.moves = CFG.athenaMoves; }
    ph.after = this.reelsSnapshot();
    return ph;
  }

  // ---------------------------------------------------------------- the Four Kings (Palace of Four Kings)
  /** After any spin lands: a King on an empty corner takes his throne; four thrones taken wake the Four Kings. */
  kingsSpin() {
    const out = { crowned: [], awoken: null }, reels = this.board.reels;
    if (this.table !== 'china') return out;
    for (const k of CFG.kingReels) {
      const r = reels[k];
      if (!r.king && !r.wild && r.sym === CFG.kingSym) { r.king = true; r.locked = false; r.meter = 0; r.charge = 0; out.crowned.push(k); }
    }
    if (CFG.kingReels.length && CFG.kingReels.every(k => reels[k].king)) {
      this.kingsAwoken++;
      CFG.kingReels.forEach(k => { reels[k].king = false; }); // the thrones empty (the reels spin again next time)
      this.freeSpins += CFG.kingsFreeSpins;
      out.awoken = { points: CFG.kingsPoints, spins: CFG.kingsFreeSpins, n: this.kingsAwoken };
    }
    return out;
  }
  /** How many thrones hold their King right now. */
  thrones() { return CFG.kingReels.filter(k => this.board.reels[k].king).length; }

  // ---------------------------------------------------------------- the Kraken's Grip (Atlantis)
  /** As a regular spin lands: the Kraken may grip a reel, going for one on a winning line (its win is held hostage). */
  krakenSpin(free) {
    const out = { gripped: [], hostage: 0 }, reels = this.board.reels;
    if (this.table !== 'atlantis' || free) return out;
    if (reels.filter(r => r.grip > 0).length >= CFG.krakenMax || this.rng() >= CFG.krakenChance) return out;
    const ok = k => { const r = reels[k]; return !(r.grip > 0) && !r.locked && !r.wild && r.sym < NREG; };
    const wins = this.evalLines();
    let pool = [...new Set(wins.flatMap(w => w.reels))].filter(ok); // a reel on a winning line, if there is one ...
    if (!pool.length) pool = [...Array(NREELS).keys()].filter(ok);  // ... or any plain reel
    if (!pool.length) return out;
    const k = pool[(this.rng() * pool.length) | 0], r = reels[k];
    out.hostage = wins.filter(w => w.reels.includes(k)).reduce((t, w) => t + w.pay, 0); // what it stopped paying
    r.grip = CFG.krakenHits; r.meter = 0; r.charge = 0; out.gripped.push(k);
    return out;
  }
  /** Gripped reels a clear touched (a matched cell inside the reel or right next to it) take a hit; the last frees it. */
  krakenHits(groups) {
    const hit = new Set(), reels = this.board.reels;
    for (const g of groups) for (const i of g.cells) for (const j of [i, ...around(i)]) { const k = reelOf(j); if (reels[k].grip > 0) hit.add(k); }
    const lashed = [], freed = [];
    for (const k of hit) { const r = reels[k]; r.grip--; if (r.grip <= 0) { r.grip = 0; freed.push(k); } else lashed.push(k); }
    return { lashed, freed };
  }
  /** How many hits the gripped reel still needs (0: no reel is gripped). */
  gripLeft() { const r = this.board.reels.find(r => r.grip > 0); return r ? r.grip : 0; }

  // ---------------------------------------------------------------- Frozen Reels (Halls of Asgard)
  /** After a regular spin lands: frozen reels that survived double their prize; frost may freeze a new reel. */
  frostSpin(free) {
    const out = { frozen: [], grown: [] }, reels = this.board.reels;
    if (this.table !== 'asgard' || free) return out;
    reels.forEach((r, k) => { if (r.ice > 0) { const from = r.ice; r.ice = Math.min(CFG.frostCap, Math.round(r.ice * CFG.frostSpinMult)); r.iceSpins = (r.iceSpins || 0) + 1; out.grown.push({ k, from, to: r.ice }); } });
    if (reels.filter(r => r.ice > 0).length < CFG.frostMax && this.rng() < CFG.frostChance) {
      const pool = []; reels.forEach((r, k) => { if (!(r.ice > 0) && !r.locked && !r.wild && !(r.curse > 0) && r.sym < NREG) pool.push(k); });
      if (pool.length) { const k = pool[(this.rng() * pool.length) | 0], r = reels[k]; r.ice = CFG.frostStart; r.iceSpins = 0; r.cracks = 0; r.meter = 0; r.charge = 0; out.frozen.push(k); }
    }
    return out;
  }
  /** Each move you make, every frozen reel's prize grows. */
  frostMove() {
    for (const r of this.board.reels) if (r.ice > 0) r.ice = Math.min(CFG.frostCap, r.ice + CFG.frostPerMove);
  }
  /** Frozen reels a clear touched: a matched cell inside the reel or right next to it. */
  frostHits(groups) {
    const hit = new Set(), reels = this.board.reels;
    for (const g of groups) for (const i of g.cells) for (const j of [i, ...around(i)]) { const k = reelOf(j); if (reels[k].ice > 0) hit.add(k); }
    this.cracked = [...hit];
    return this.cracked.filter(k => { const r = reels[k]; r.cracks = (r.cracks || 0) + 1; return r.cracks >= CFG.frostHits; });
  }

  // ---------------------------------------------------------------- the Cursed Sarcophagus (Temple of Ra)
  /** After reels land: free spins open every sealed sarcophagus; otherwise newly landed sarcophagi are sealed. */
  sealSarcophagi(scatter, landed) {
    const out = { sealed: [], unsealed: [] }, reels = this.board.reels;
    if (this.table !== 'egypt' || this.spinFree) return out;
    if (scatter) { reels.forEach((r, k) => { if (r.curse > 0) { r.curse = 0; out.unsealed.push(k); } }); return out; }
    let n = reels.filter(r => r.curse > 0).length;
    for (const k of landed) {
      const r = reels[k];
      if (n >= CFG.curseMax) break;
      if (r.sym === SCATTER && !r.wild && !(r.curse > 0)) { r.curse = CFG.curseSeals; r.locked = false; r.charge = 0; r.meter = 0; out.sealed.push(k); n++; }
    }
    return out;
  }
  /** A sarcophagus opens: points, a special in its reel (placed when the move ends) or +1 SPIN. */
  openSarcophagus(k) {
    this.opened++;
    const kind = ['points', 'special', 'spin'][pickWeighted(CFG.curseGifts, this.rng)];
    const o = { k, kind, points: 0 };
    if (kind === 'points') o.points = CFG.cursePoints * Math.min(5, this.opened); // (scored with the clear's reels phase)
    else if (kind === 'special') { o.sp = this.rng() < 0.5 ? POWER : CROSS; this.pendingGifts.push({ k, sp: o.sp }); }
    else { this.spinsLeft++; }
    return o;
  }
  /** Places specials won during a move (from opened sarcophagi) as a 'gift' phase. */
  giftPhase() {
    const b = this.board, pre = b.cells.slice(), transforms = [];
    for (const gft of this.pendingGifts) {
      const free = i => b.cells[i] && !b.cells[i].sp && b.cells[i].s !== WILD && !transforms.some(t => t.i === i);
      let pool = (gft.k >= 0 ? REEL_CELLS[gft.k] : [...Array(N).keys()]).filter(free);
      if (gft.k < 0 && gft.sym >= 0) { const pref = pool.filter(i => b.cells[i].s === gft.sym); if (pref.length) pool = pref; }
      if (!pool.length) continue;
      const i = pool[(this.rng() * pool.length) | 0], p = b.piece(b.cells[i].s, gft.sp);
      b.cells[i] = p; transforms.push({ i, p, from: pre[i] }); this.specialsMade++;
    }
    this.pendingGifts = [];
    return transforms.length ? { kind: 'gift', before: pre, transforms, after: b.cells.slice() } : null;
  }

  // ---------------------------------------------------------------- what a clear does to the reels
  /**
   * After every clear: matched WILD symbols turn their reel WILD; a match of a reel's own symbol inside it adds a
   * lock charge; every cleared symbol fills its reel's meter, and a full meter mini re-spins the reel.
   * Re-spins (and new wild reels) re-check the paylines. Always returns a 'reels' phase so art.js can update
   * meters and pips at the right moment.
   */
  afterClear(ph) {
    const b = this.board;
    const ev = { kind: 'reels', before: b.cells.slice(), respins: [], locks: [], wilds: [], charges: [], wins: [], scatter: null, points: 0 };
    for (const g of ph.groups) for (const i of g.cells) {
      const p = ph.before[i];
      if (p && p.s === WILD && p.sp !== ORB) { const k = reelOf(i), r = b.reels[k]; if (!r.wild && !r.curse && !r.ice && !r.king && !(r.grip > 0)) { r.wild = true; r.meter = 0; ev.wilds.push(k); } }
    }
    // the Cursed Sarcophagus: each match inside a sealed reel breaks a seal; the last one opens it (prize, then it re-spins)
    ev.seals = []; ev.opened = [];
    const openedNow = [];
    for (const g of ph.groups) for (const k of new Set(g.cells.map(reelOf))) {
      const r = b.reels[k]; if (!(r.curse > 0)) continue;
      r.curse--; ev.seals.push(k);
      if (r.curse === 0) openedNow.push(k);
    }
    for (const k of openedNow) ev.opened.push(this.openSarcophagus(k));
    // Frozen Reels: a match touching a frozen reel shatters it: its prize pays and the reel re-spins
    ev.shattered = this.frostHits(ph.groups).map(k => { const r = b.reels[k], o = { k, points: r.ice, spins: r.iceSpins || 0 }; r.ice = 0; r.iceSpins = 0; return o; });
    const thawed = ev.shattered.map(o => o.k); ev.cracked = this.cracked.filter(k => !thawed.includes(k));
    // the Kraken's Grip: each match touching the gripped reel is a hit; the last one drives the Kraken off (a prize, and
    // the reel is free with its symbol, so a line it held hostage can pay now)
    const kr = this.krakenHits(ph.groups); ev.lashed = kr.lashed;
    ev.freed = kr.freed.map(k => { this.krakens++; return { k, points: CFG.krakenPoints * Math.min(4, this.krakens) }; });
    thawed.push(...kr.freed);
    for (const g of ph.groups) {
      if (g.t === WILD) continue;
      for (const k of new Set(g.cells.map(reelOf))) {
        const r = b.reels[k];
        if (r.locked || r.wild || r.curse || r.ice || r.king || r.grip > 0 || thawed.includes(k) || r.sym !== g.t) continue;
        r.charge++; ev.charges.push(k);
        if (r.charge >= CFG.lockCharge) { r.charge = 0; r.locked = true; r.meter = 0; ev.locks.push(k); }
      }
    }
    const count = new Array(NREELS).fill(0);
    for (const c of ph.cleared) count[reelOf(c.i)]++;
    for (let k = 0; k < NREELS; k++) {
      const r = b.reels[k];
      if (!count[k] || r.locked || r.wild || r.curse || r.ice || r.king || r.grip > 0 || openedNow.includes(k) || thawed.includes(k)) continue;
      r.meter += count[k];
      if (r.meter >= CFG.respinMeter) { r.meter = 0; const from = r.sym; r.sym = this.rollReel(); ev.respins.push({ k, from, to: r.sym }); }
    }
    for (const o of [...ev.opened, ...ev.shattered]) { const r = b.reels[o.k], from = r.sym; r.sym = this.rollReel(); r.meter = 0; ev.respins.push({ k: o.k, from, to: r.sym }); }
    if (ev.respins.length || ev.wilds.length || ev.freed.length) {
      ev.wins = this.payLines(); ev.scatter = this.checkScatter();
      const sun = this.risingSuns(); ev.suns = sun.cols; ev.sunPoints = sun.points;
      ev.points = ev.wins.reduce((t, w) => t + w.pay, 0) + sun.points;
      this.biggestWin = Math.max(this.biggestWin, ev.points);
      const seals = this.sealSarcophagi(ev.scatter, ev.respins.map(x => x.k)); ev.sealed = seals.sealed; ev.unsealed = seals.unsealed;
    }
    for (const o of ev.opened) ev.points += o.points;
    for (const o of ev.shattered) ev.points += o.points;
    for (const o of ev.freed) ev.points += o.points;
    ev.bloom = this.growTree(ph); if (ev.bloom.full) ev.points += ev.bloom.full.points;
    ev.after = this.reelsSnapshot();
    return ev;
  }
  /** The Blossom Tree (Sakura Shrine): cleared blossoms make it grow; a full tree blooms into a PETAL STORM. */
  growTree(ph) {
    const out = { added: 0, full: null };
    if (this.table !== 'japan') return out;
    for (const c of ph.cleared) { const p = ph.before[c.i]; if (p && p.s === CFG.bloomSym) out.added++; }
    this.bloom += out.added;
    out.value = Math.min(this.bloom, this.bloomTarget); out.target = this.bloomTarget; // what the tree shows now
    if (this.bloom >= this.bloomTarget) {
      this.blooms++;
      this.bloom = 0; this.bloomTarget = Math.round(CFG.bloomNeed * Math.pow(CFG.bloomGrow, this.blooms));
      out.full = { n: this.blooms, points: CFG.bloomPoints * Math.min(4, this.blooms), gifts: CFG.bloomGifts.slice(), next: this.bloomTarget };
      for (const sp of CFG.bloomGifts) this.pendingGifts.push({ k: -1, sp, sym: CFG.bloomSym });
    }
    return out;
  }

  /**
   * Swap two cells (uses one move). Phases come back for art.js to play.
   * Match points fill the spin meter (a full meter = +1 SPIN). Specials, combos and long cascades give bonus moves.
   * A board with no move left is STUCK: the player has to spin. No moves and no spins left = game over.
   */
  move(a, b) {
    if (this.over || this.movesLeft <= 0 || this.stuck) return { ok: false, phases: [], points: 0, chain: 0, refused: true };
    const pa = this.board.cells[a], pb = this.board.cells[b];
    const ice = this.board.reels.map(x => x.ice);
    this.frostMove(); // the ice grows with every move you make (before the clears, so a shatter pays the grown prize)
    const r = this.board.swap(a, b);
    if (!r.ok) { this.board.reels.forEach((x, k) => { x.ice = ice[k]; }); return r; } // no move made: no growth
    this.moves++; this.movesLeft--; this.score += r.points;
    if (this.pendingGifts.length) { const gp = this.giftPhase(); if (gp) r.phases.push(gp); }
    this.bestChain = Math.max(this.bestChain, r.chain);
    let made = 0, matchPts = 0;
    for (const ph of r.phases) {
      if (ph.created) made += ph.created.length;
      if (ph.kind === 'clear') matchPts += ph.points || 0;
    }
    this.specialsMade += made;
    const combo = !!(pa && pb && (pa.sp === ORB || pb.sp === ORB || (pa.sp && pb.sp)));
    const bc = CFG.bonusChain, chainBonus = bc[Math.min(r.chain, bc.length) - 1] || 0;
    r.bonusMoves = made * CFG.bonusSpecial + (combo ? CFG.bonusCombo : 0) + chainBonus;
    this.movesLeft += r.bonusMoves;
    // the spin meter
    r.meterFrom = this.meter / this.meterTarget; r.spinsEarned = 0;
    this.meter += matchPts;
    while (this.meter >= this.meterTarget) {
      this.meter -= this.meterTarget; this.meterFills++; this.spinsLeft++; r.spinsEarned++;
      this.meterTarget = Math.round(CFG.meterStart * Math.pow(CFG.meterGrow, this.meterFills) / 50) * 50;
    }
    // REEL FRENZY: lots of reels re-spun by one move
    const respun = r.phases.reduce((n, ph) => n + (ph.kind === 'reels' ? ph.respins.length : 0), 0);
    r.respun = respun;
    if (respun >= CFG.frenzyAt) {
      const bonus = respun * CFG.frenzyPerReel * Math.max(1, r.chain);
      r.frenzy = { reels: respun, bonus }; this.score += bonus; this.frenzies++;
    }
    // the Treasure of Ra
    r.jackpotFrom = this.jackpot;
    for (const ph of r.phases) if (ph.created) for (const c of ph.created) this.jackpot += CFG.jackpotWorth[c.p.sp] || 0;
    if (this.jackpot >= this.jackpotTarget) { const jp = this.payJackpot(); r.phases.push(jp); r.jackpot = jp; this.freeSpins += CFG.jackpotFreeSpins; } // ... and its free spins run below
    r.total = r.points + (r.frenzy ? r.frenzy.bonus : 0) + (r.jackpot ? r.jackpot.points : 0);
    const moveWins = []; for (const ph of r.phases) if (ph.kind === 'reels' && ph.wins) moveWins.push(...ph.wins);
    const bonus = this.bonusFreeSpins({ chain: r.chain, orbs: !!(pa && pb && pa.sp === ORB && pb.sp === ORB), wins: moveWins });
    if (bonus) { r.phases.push(bonus); r.bonusFree = bonus; }
    if (this.freeSpins > 0 && !this.over) this.addRun(r); // free spins won by this move play straight away
    r.winTier = CFG.bigWinAt.filter(v => r.total >= v).length;
    this.biggestWin = Math.max(this.biggestWin, r.total);
    if (!this.board.findMove()) this.stuck = true;
    this.checkOver();
    return r;
  }
  /**
   * The other ways to win free spins (CFG.chainFree*, fiveFreeSpins, orbClashFreeSpins): adds them and returns a
   * 'bonusfs' phase naming what won them, or null. Never while a free spin run is playing.
   */
  bonusFreeSpins({ chain = 0, orbs = false, wins = [] }) {
    if (this.spinFree && !CFG.freeSpinRetrigger) return null;
    const triggers = [];
    if (orbs && CFG.orbClashFreeSpins > 0) triggers.push({ id: 'orbs', name: 'ORB CLASH', spins: CFG.orbClashFreeSpins });
    if (CFG.chainFreeSpins > 0 && chain >= CFG.chainFreeAt) triggers.push({ id: 'chain', name: "GODS' CHAIN", sub: chain + ' CASCADES', spins: CFG.chainFreeSpins });
    if (CFG.fiveFreeSpins > 0 && wins.some(w => w.count >= 5)) triggers.push({ id: 'five', name: 'FIVE OF A KIND', spins: CFG.fiveFreeSpins });
    if (!triggers.length) return null;
    const spins = triggers.reduce((t, x) => t + x.spins, 0);
    this.freeSpins += spins;
    return { kind: 'bonusfs', triggers, spins };
  }
  /** The jackpot fills: points, and pieces on the board turn into specials. Returns a 'jackpot' phase. */
  payJackpot() {
    const b = this.board, before = b.cells.slice();
    this.jackpot -= this.jackpotTarget; this.jackpots++;
    const points = CFG.jackpotPoints * this.jackpots;
    this.jackpotTarget = Math.round(CFG.jackpotStart * Math.pow(CFG.jackpotGrow, this.jackpots));
    this.jackpot = Math.min(this.jackpot, this.jackpotTarget - 1);
    // spread out: shuffle the plain cells, skip ones next to an already chosen cell
    const plain = []; for (let i = 0; i < N; i++) { const p = b.cells[i]; if (p && !p.sp && p.s !== WILD) plain.push(i); }
    for (let k = plain.length - 1; k > 0; k--) { const j = (this.rng() * (k + 1)) | 0; [plain[k], plain[j]] = [plain[j], plain[k]]; }
    const chosen = [];
    for (const i of plain) { if (chosen.length >= CFG.jackpotGives.length) break; if (!chosen.some(c => Math.abs(cx(c) - cx(i)) <= 1 && Math.abs(cy(c) - cy(i)) <= 1)) chosen.push(i); }
    for (const i of plain) { if (chosen.length >= CFG.jackpotGives.length) break; if (!chosen.includes(i)) chosen.push(i); }
    const transforms = chosen.map((i, k) => {
      const sp = CFG.jackpotGives[k], p = sp === ORB ? b.piece(-1, ORB) : b.piece(b.cells[i].s, sp);
      b.cells[i] = p; return { i, p, from: before[i] };
    });
    this.score += points;
    return { kind: 'jackpot', before, transforms, points, level: this.jackpots, next: this.jackpotTarget };
  }
  /** Moves you can still make before you must spin. */
  canMove() { return !this.over && !this.stuck && this.movesLeft > 0; }
  checkOver() { if (!this.canMove() && !this.canSpin()) this.over = true; return this.over; }

  // ---------------------------------------------------------------- saving a game in progress
  toSave() {
    const keys = ['seed', 'score', 'moves', 'bestChain', 'specialsMade', 'spins', 'freeSpins', 'spinFree', 'biggestWin',
      'paid', 'sunPaid', 'lastScatter', 'spinsLeft', 'movesLeft', 'meter', 'meterTarget', 'meterFills', 'stuck', 'over',
      'jackpot', 'jackpotTarget', 'jackpots', 'frenzies', 'table', 'opened', 'favour', 'tide', 'kingsAwoken', 'bloom', 'bloomTarget', 'blooms', 'krakens'];
    const o = {}; for (const k of keys) o[k] = this[k];
    o.cells = this.board.cells.map(p => p ? [p.s, p.sp] : null);
    o.reels = this.reelsSnapshot();
    o.rng = (Math.random() * 1e9) | 0;
    return o;
  }
  static load(o) {
    if (!o || !Array.isArray(o.cells) || o.cells.length !== N || !Array.isArray(o.reels) || o.reels.length !== NREELS) return null;
    const g = new Game(o.seed | 0);
    g.rng = mulberry32(o.rng | 0); g.board.rng = g.rng;
    for (const k of Object.keys(o)) if (k !== 'cells' && k !== 'reels' && k !== 'rng' && k in g) g[k] = o[k];
    g.board.cells = o.cells.map(c => c ? g.board.piece(c[0], c[1]) : g.board.piece(g.board.randomSym()));
    g.board.reels = o.reels.map(r => Object.assign({ sym: 0, meter: 0, charge: 0, locked: false, wild: false }, r));
    return g;
  }
}

// ================================================================== saves
// sound/vibe settings, the best score and biggest win per machine, and the game in progress (game.<machine>)
// ---------------------------------------------------------------- the tables (machines) and how they unlock
// Every table plays by the same rules; each has its own gods, symbols, colours and music (art.js / music.js).
// A table unlocks when your best score on the table before it reaches `score`.
// The SECRET table (Atlantis) is never shown until your best is at least SECRET_SCORE on every other table.
const TABLE_IDS = ['egypt', 'olympus', 'asgard', 'china', 'japan', 'atlantis'];
const SECRET_TABLE = 'atlantis', SECRET_SCORE = 100000;
const MAIN_TABLES = TABLE_IDS.filter(t => t !== SECRET_TABLE);
const UNLOCKS = { olympus: { after: 'egypt', score: 20000 }, asgard: { after: 'olympus', score: 30000 },
  china: { after: 'asgard', score: 40000 }, japan: { after: 'china', score: 50000 } };
// TESTING SWITCH: set it to true to open every table without scoring for it (the table screen then says
// TEST MODE). It is false for release builds, so tables unlock by score. Best scores keep counting either way.
const TEST_ALL_TABLES = false;
function tableUnlocked(id, bests, testAll = TEST_ALL_TABLES) {
  if (testAll) return true;
  if (id === SECRET_TABLE) return MAIN_TABLES.every(t => (bests[t] || 0) >= SECRET_SCORE);
  const u = UNLOCKS[id]; return !u || (bests[u.after] || 0) >= u.score;
}
/** The tables a new best score of `score` on table `id` unlocks (that weren't open before). Pass every best
 *  score (`bests`) to also catch the secret table, which needs SECRET_SCORE on all the others. Ignores the test switch. */
function newlyUnlocked(id, oldBest, score, bests = null) {
  const out = TABLE_IDS.filter(t => UNLOCKS[t] && UNLOCKS[t].after === id && oldBest < UNLOCKS[t].score && score >= UNLOCKS[t].score);
  if (bests && id !== SECRET_TABLE) {
    const before = Object.assign({}, bests, { [id]: oldBest }), after = Object.assign({}, bests, { [id]: Math.max(oldBest, score) });
    if (!tableUnlocked(SECRET_TABLE, before, false) && tableUnlocked(SECRET_TABLE, after, false)) out.push(SECRET_TABLE);
  }
  return out;
}
// ONE UNLOCK PER ROUND: scores EARN unlocks (tables above, a table's tunes and pixel art in art.js: CUSTOM_GOALS), but
// a finished round OPENS at most one of them, the next table first. What's earned and not open yet comes one round
// at a time after. Open tables are kept in SAVE.opened, a table's open extras in SAVE.got[table].
/** Is a table open to play? (Temple of Ra always is; the test switch opens them all.) */
function tableOpen(id, save = SAVE, testAll = TEST_ALL_TABLES) { return testAll || id === TABLE_IDS[0] || (save.opened || []).includes(id); }
/**
 * The one unlock a round that just ended on `table` opens, or null: { kind: 'table', id } or { kind: 'cust', table, what }.
 * Earned tables first (the one after this table, then any other, the secret one last), then this table's extras and
 * then other tables' (each in the order of its goal). custItems(table) lists a table's extras: [{ what, score }].
 */
function nextUnlock(table, save, custItems = () => []) {
  const opened = save.opened || [], bests = save.bests || {};
  const rank = t => UNLOCKS[t] && UNLOCKS[t].after === table ? 0 : t === SECRET_TABLE ? 2 : 1;
  const due = TABLE_IDS.filter(t => !tableOpen(t, save, false) && tableUnlocked(t, bests, false)).sort((a, b) => rank(a) - rank(b));
  if (due.length) return { kind: 'table', id: due[0] };
  for (const t of [table, ...TABLE_IDS.filter(x => x !== table)]) {
    if (!tableOpen(t, save, false)) continue;
    const got = (save.got || {})[t] || [];
    for (const c of custItems(t).slice().sort((a, b) => a.score - b.score)) if (!got.includes(c.what) && (bests[t] || 0) >= c.score) return { kind: 'cust', table: t, what: c.what };
  }
  return null;
}
function grantUnlock(save, u) {
  if (!u) return;
  if (u.kind === 'table') { save.opened = save.opened || []; if (!save.opened.includes(u.id)) save.opened.push(u.id); }
  else { save.got = save.got || {}; const g = save.got[u.table] = save.got[u.table] || []; if (!g.includes(u.what)) g.push(u.what); }
}

const SAVE_DEFAULT = () => ({ sound: true, music: true, vibe: true, bests: {}, biggest: {}, game: {}, table: 'egypt', seen: { egypt: true }, style: {}, tune: {}, custSeen: {}, opened: [], got: {}, tutorial: false });
const SAVE = (() => {
  let d = {};
  try { d = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(CFG.saveKey)) || '{}') || {}; } catch (e) { d = {}; }
  const s = Object.assign(SAVE_DEFAULT(), d);
  if (s.best) { s.bests.egypt = Math.max(s.bests.egypt || 0, s.best); delete s.best; } // older saves had one best
  if (!Array.isArray(d.opened)) s.opened = TABLE_IDS.filter(t => tableUnlocked(t, s.bests, false)); // older saves: keep the tables already won
  if (!('tutorial' in d) && Object.keys(s.bests).length) s.tutorial = true; // older saves have played already: no tutorial pop-up
  return s;
})();
function saveNow() { try { localStorage.setItem(CFG.saveKey, JSON.stringify(SAVE)); } catch (e) { /* private mode or Node */ } }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CFG, W, H, N, REEL_W, REEL_H, REELS_X, REELS_Y, NREELS, REEL_CELLS, NREG, NSYM, WILD, SCATTER, GRIPPED, SP_NONE, POWER, ORB, CROSS, SP_NAMES,
    cx, cy, at, reelOf, adjacent, around, mulberry32, pickWeighted, fits, Board, Game, SAVE, saveNow,
    TABLE_IDS, MAIN_TABLES, SECRET_TABLE, SECRET_SCORE, UNLOCKS, TEST_ALL_TABLES, tableUnlocked, newlyUnlocked, tableOpen, nextUnlock, grantUnlock };
}
