'use strict';
// Hellfire Klondike: the rules. No drawing here (that's art.js) and no sound (audio.js).
//
// Cards are small ints: id = suit * 13 + rank - 1.
// suit 0 = spades, 1 = hearts, 2 = diamonds, 3 = clubs; rank 1 = ace .. 13 = king.

// ---------------------------------------------------------------- TUNING
const CFG = {
  // Style meter: points needed for D, C, B, A, S, SS, SSS (and the cap).
  styleThresholds: [0, 60, 140, 240, 360, 500, 660, 840],
  styleFoundation: 34,   // points for a card to a foundation
  styleMove: 12,         // points for a tableau / waste move
  styleReveal: 24,       // bonus for turning a face-down card up
  styleUndo: 60,         // points lost on undo
  styleMiss: 8,          // points lost on an illegal drop
  styleComboWindow: 3,   // seconds between good moves to keep a combo
  styleIdleDelay: 1.5,   // seconds before the meter starts draining
  // Score: every style rank doubles these (D x1 ... SSS x64). Each card only scores each kind once.
  scoreColumn: 1,        // a card moved onto a column
  scoreFoundation: 10,   // a card put up on a foundation
  scoreTimePenalty: 5,   // points taken off per second when you win
  // Penalties come off the score (times the difficulty's scoreMult) and undo does NOT give them back.
  scoreHintPenalty: 500, // using HINT (it also drops a style rank)
  scoreMissPenalty: 25,  // a "no match": tapping a card with nowhere to go, or an illegal drop
  // Everything a win can unlock ('back:N' = card back N, 'track:id' = music track). Tables join later.
  // "Random but fair": wins take turns between the types in unlockTypes, and pick a random item of that type.
  unlockPool: [
    'back:1', 'back:2', 'back:3', 'back:4',
    'track:neon', 'track:gallop', 'track:ash', 'track:smoke', 'track:tide', 'track:crossroads', 'track:hellbilly', 'track:velvet',
    'table:marble', 'table:embers', 'table:stained', 'table:neon',
  ],
  unlockTypes: ['track', 'back', 'table'],
  startUnlocked: ['back:0', 'track:blood', 'table:altar'],
  solverNodeLimit: 60000,  // states the solver may try per shuffle before giving up on it
  dealTimeBudget: 12000,   // ms to find a winnable deal before falling back to an unverified one
  dealPickBudget: 3000,    // ms to spend looking for a harder deal once one winnable deal is in hand
};

const SUIT_GLYPH = ['♠', '♥', '♦', '♣'];
const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const suitOf = c => (c / 13) | 0;
const rankOf = c => (c % 13) + 1;
const isRed = c => { const s = suitOf(c); return s === 1 || s === 2; };

// ---------------------------------------------------------------- difficulties
// maxPasses 0 = unlimited trips through the stock.
// stack: how much the deal is tilted (1 = low cards always on top, 0 = fair, negative = against you).
// pickHardest: find this many winnable deals and hand out the one the solver found hardest.
// scoreMult: every card point (and penalty) is worth this much on this difficulty, on top of the style rank.
const DIFFS = [
  { id: 'rookie',  title: 'ROOKIE',     blurb: 'Draw 1 • Unlimited passes • Winnable deal', draw: 1, maxPasses: 0, verified: true, bonus: 1000, scoreMult: 0.5, stack: 0.6, pickHardest: 1 },
  { id: 'hunter',  title: 'HUNTER',     blurb: 'Draw 1 • 3 passes • Winnable deal',         draw: 1, maxPasses: 3, verified: true, bonus: 2500, scoreMult: 1, stack: 0.3, pickHardest: 1 },
  { id: 'legend',  title: 'LEGEND',     blurb: 'Draw 3 • Unlimited passes • Winnable deal', draw: 3, maxPasses: 0, verified: true, bonus: 5000, scoreMult: 3, stack: 0, pickHardest: 2 },
  { id: 'inferno', title: 'INFERNO',    blurb: 'Draw 3 • 3 passes • Winnable deal',         draw: 3, maxPasses: 3, verified: true, bonus: 10000, scoreMult: 6, stack: -0.12, pickHardest: 3 },
  { id: 'chaos',   title: 'TRUE CHAOS', blurb: 'Draw 1 • Pure random shuffle, no promises',      draw: 1, maxPasses: 0, verified: false, bonus: 7500, scoreMult: 6 },
];

// ---------------------------------------------------------------- random
// Seeded PRNG for solver-checked deals; crypto for True Chaos.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function cryptoRandom() {
  const b = new Uint32Array(1);
  (globalThis.crypto || require('crypto').webcrypto).getRandomValues(b);
  return b[0] / 4294967296;
}
function shuffled(rand) {
  const d = [];
  for (let i = 0; i < 52; i++) d.push(i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = d[i]; d[i] = d[j]; d[j] = t;
  }
  return d;
}

// ---------------------------------------------------------------- the game
// Pile refs are strings: 'stock', 'waste', 'f0'..'f3', 't0'..'t6'.
// Foundation index == suit, so each foundation builds one suit A..K.
class Klondike {
  constructor(rules) {
    this.rules = rules; // { draw, maxPasses }
    this.stock = []; this.waste = [];
    this.found = [[], [], [], []];
    this.tab = [[], [], [], [], [], [], []];
    this.down = [0, 0, 0, 0, 0, 0, 0]; // face-down cards at the bottom of each column
    this.pass = 1; this.moves = 0;
    this.history = [];
  }

  deal(order) {
    this.stock = []; this.waste = []; this.found = [[], [], [], []];
    this.tab = [[], [], [], [], [], [], []];
    this.history = []; this.pass = 1; this.moves = 0;
    this.score = 0; this.lost = 0; this.creditCol = new Array(52).fill(0); this.creditFound = new Array(52).fill(0);
    let k = 0;
    for (let row = 0; row < 7; row++) for (let col = row; col < 7; col++) this.tab[col].push(order[k++]);
    for (let c = 0; c < 7; c++) this.down[c] = c;
    for (let i = 51; i >= k; i--) this.stock.push(order[i]); // first remaining card ends on top
  }

  pile(ref) {
    if (ref === 'stock') return this.stock;
    if (ref === 'waste') return this.waste;
    return ref[0] === 'f' ? this.found[+ref[1]] : this.tab[+ref[1]];
  }
  isFaceUp(ref, i) {
    if (ref === 'stock') return false;
    if (ref[0] === 't') return i >= this.down[+ref[1]];
    return true;
  }
  get isWon() { return this.found.every(f => f.length === 13); }
  get canUndo() { return this.history.length > 0; }

  canRecycle() {
    return this.stock.length === 0 && this.waste.length > 0 &&
      (this.rules.maxPasses === 0 || this.pass < this.rules.maxPasses);
  }

  /** 'drew' | 'recycled' | 'nothing' */
  drawFromStock() {
    if (this.stock.length) {
      this.save();
      const n = Math.min(this.rules.draw, this.stock.length);
      for (let i = 0; i < n; i++) this.waste.push(this.stock.pop());
      this.moves++;
      return 'drew';
    }
    if (this.canRecycle()) {
      this.save();
      for (let i = this.waste.length - 1; i >= 0; i--) this.stock.push(this.waste[i]);
      this.waste = [];
      this.pass++; this.moves++;
      return 'recycled';
    }
    return 'nothing';
  }

  canPickUp(from, i) {
    const p = this.pile(from);
    if (i < 0 || i >= p.length || from === 'stock') return false;
    if (from[0] === 't') return i >= this.down[+from[1]]; // a face-up run is always a valid sequence
    return i === p.length - 1;
  }

  canMove(from, i, to) {
    if (from === to || !this.canPickUp(from, i)) return false;
    const src = this.pile(from), card = src[i], count = src.length - i;
    if (to[0] === 'f') {
      const s = +to[1];
      return count === 1 && suitOf(card) === s && rankOf(card) === this.found[s].length + 1;
    }
    if (to[0] === 't') {
      const dst = this.tab[+to[1]];
      if (!dst.length) return rankOf(card) === 13;
      const top = dst[dst.length - 1];
      return isRed(top) !== isRed(card) && rankOf(top) === rankOf(card) + 1;
    }
    return false;
  }

  /** Returns { toFoundation, revealed, cards } or null. */
  move(from, i, to) {
    if (!this.canMove(from, i, to)) return null;
    this.save();
    const src = this.pile(from), dst = this.pile(to);
    const moving = src.splice(i);
    dst.push(...moving);
    let revealed = false;
    if (from[0] === 't') {
      const c = +from[1];
      if (this.down[c] > 0 && this.down[c] >= src.length) { this.down[c] = src.length - 1; revealed = true; }
      if (!src.length) this.down[c] = 0;
    }
    this.moves++;
    return { toFoundation: to[0] === 'f', revealed, cards: moving.length };
  }

  /** Best destination for tap-to-move: foundation, then a non-empty column, then an empty one. */
  bestTarget(from, i) {
    if (!this.canPickUp(from, i)) return null;
    const card = this.pile(from)[i];
    if (from[0] !== 'f') {
      const f = 'f' + suitOf(card);
      if (this.canMove(from, i, f)) return f;
    }
    let empty = null;
    for (let c = 0; c < 7; c++) {
      const t = 't' + c;
      if (!this.canMove(from, i, t)) continue;
      if (!this.tab[c].length) {
        if (from[0] === 't' && i === 0) continue; // don't hop a king between empty columns
        if (!empty) empty = t;
      } else return t;
    }
    return empty;
  }

  canAutoComplete() {
    return !this.isWon && !this.stock.length && !this.waste.length && this.down.every(d => d === 0);
  }

  /** Lowest card that can go up to its foundation: [ref, index] or null. */
  nextFoundationMove() {
    let best = null, bestRank = 99;
    const sources = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 'waste'];
    for (const s of sources) {
      const p = this.pile(s);
      if (!p.length) continue;
      const c = p[p.length - 1];
      if (rankOf(c) < bestRank && this.canMove(s, p.length - 1, 'f' + suitOf(c))) { best = [s, p.length - 1]; bestRank = rankOf(c); }
    }
    return best;
  }

  /** Any move that is real progress left? (Stock turns count.) */
  hasAnyMove() {
    if (this.stock.length || this.canRecycle()) return true;
    if (this.waste.length && this.bestTarget('waste', this.waste.length - 1)) return true;
    for (let c = 0; c < 7; c++) {
      for (let i = this.down[c]; i < this.tab[c].length; i++) {
        const t = this.bestTarget('t' + c, i);
        if (t && (t[0] === 'f' || i > 0)) return true; // shuffling a whole column around isn't progress
      }
    }
    return false;
  }

  /**
   * Is there any move left that makes real progress? Used for the "DEAD END" fail state.
   * Counts: a card to a foundation, turning a face-down card up, freeing a card that can then go up,
   * emptying a column while a king waits for it, and any card the stock can still deal you that has
   * a place to go (following the real draw-1 / draw-3 order and the passes left).
   * Shuffling a run back and forth between columns doesn't count.
   */
  hasProgressMove() {
    const canFound = c => this.found[suitOf(c)].length === rankOf(c) - 1;
    const fitsSomewhere = c => {
      if (canFound(c)) return true;
      return this.tab.some(col => col.length ? (isRed(col[col.length - 1]) !== isRed(c) && rankOf(col[col.length - 1]) === rankOf(c) + 1) : rankOf(c) === 13);
    };
    // a king that could use an empty column: face up above other cards, or still in the stock / waste
    const kingWaiting = () => this.tab.some((col, c) => col.some((x, i) => i > 0 && i >= this.down[c] && rankOf(x) === 13)) ||
      this.stock.some(x => rankOf(x) === 13) || this.waste.some(x => rankOf(x) === 13);
    for (let c = 0; c < 7; c++) {
      const col = this.tab[c];
      for (let i = this.down[c]; i < col.length; i++) {
        if (i === col.length - 1 && canFound(col[i])) return true;
        for (let t = 0; t < 7; t++) {
          if (!this.canMove('t' + c, i, 't' + t)) continue;
          if (i === this.down[c] && this.down[c] > 0) return true;                // turns a card up
          if (i > this.down[c] && canFound(col[i - 1])) return true;              // frees a card for a foundation
          if (i === 0 && this.tab[t].length && kingWaiting()) return true;         // empties a column for a king
        }
      }
    }
    // walk through the stock exactly as the player could, looking for a playable card
    let stock = this.stock.slice(), waste = this.waste.slice(), pass = this.pass;
    const total = stock.length + waste.length;
    const maxSteps = total * (this.rules.maxPasses === 0 ? 2 : Math.max(1, this.rules.maxPasses - pass + 1)) + 2;
    for (let n = 0; n <= maxSteps; n++) {
      if (waste.length && fitsSomewhere(waste[waste.length - 1])) return true;
      if (stock.length) { const k = Math.min(this.rules.draw, stock.length); for (let j = 0; j < k; j++) waste.push(stock.pop()); }
      else if (waste.length && (this.rules.maxPasses === 0 || pass < this.rules.maxPasses)) { stock = waste.reverse(); waste = []; pass++; }
      else break;
    }
    return false;
  }

  /**
   * A good next move for the HINT button: { from, index, to } or { stock: true } to turn the deck, or null.
   * Priority: a foundation play that also turns a card over, then moves that turn face-down cards up (deepest
   * pile first), other foundation plays, plays from the waste, moves that free a card for a foundation.
   */
  hint() {
    let best = null;
    const consider = (from, i, to, score) => {
      if ((!best || score > best.score) && this.canMove(from, i, to)) best = { from, index: i, to, score };
    };
    const canFound = c => this.found[suitOf(c)].length === rankOf(c) - 1;
    for (let c = 0; c < 7; c++) {
      const col = this.tab[c], d = this.down[c];
      if (!col.length) continue;
      const top = col.length - 1;
      consider('t' + c, top, 'f' + suitOf(col[top]), top === d && d > 0 ? 100 + d : 70);
      for (let i = d; i < col.length; i++) {
        for (let t = 0; t < 7; t++) {
          if (t === c) continue;
          if (i === d && d > 0) consider('t' + c, i, 't' + t, 60 + d);                 // turns a card up
          else if (i > d && canFound(col[i - 1])) consider('t' + c, i, 't' + t, 45);   // frees a card for a foundation
        }
      }
    }
    if (this.waste.length) {
      const w = this.waste.length - 1, card = this.waste[w];
      consider('waste', w, 'f' + suitOf(card), 80);
      for (let t = 0; t < 7; t++) consider('waste', w, 't' + t, this.tab[t].length ? 50 : 40);
    }
    if (best) return best;
    if (this.stock.length || this.canRecycle()) return { stock: true };
    return null;
  }

  /**
   * Points for a move that just happened (call right after move()): each card moved onto a column scores
   * CFG.scoreColumn once, each card put up scores CFG.scoreFoundation once, times `mult`
   * (2 ^ style rank x the difficulty's scoreMult), rounded.
   * Stored in the game state, so undo takes the points back too.
   */
  scoreMove(to, cards, mult) {
    const pile = this.pile(to), moved = pile.slice(pile.length - cards);
    let pts = 0;
    for (const card of moved) {
      if (to[0] === 'f' && !this.creditFound[card]) { this.creditFound[card] = 1; pts += CFG.scoreFoundation; }
      if (to[0] === 't' && !this.creditCol[card]) { this.creditCol[card] = 1; pts += CFG.scoreColumn; }
    }
    const got = Math.round(pts * mult);
    this.score += got;
    return got;
  }

  /** Takes points off for a hint or a miss. Undo doesn't give these back (see undo()). */
  losePoints(p) { this.score -= p; this.lost += p; return p; }

  undo() {
    const s = this.history.pop();
    if (!s) return false;
    const lost = this.lost;
    Object.assign(this, JSON.parse(s));
    // penalties since that snapshot stay paid
    this.score -= lost - this.lost; this.lost = lost;
    return true;
  }

  save() {
    this.history.push(JSON.stringify({
      stock: this.stock, waste: this.waste, found: this.found, tab: this.tab,
      down: this.down, pass: this.pass, moves: this.moves,
      score: this.score, lost: this.lost, creditCol: this.creditCol, creditFound: this.creditFound,
    }));
    if (this.history.length > 500) this.history.shift();
  }

  allCards() { return [...this.stock, ...this.waste, ...this.found.flat(), ...this.tab.flat()]; }
}

// ---------------------------------------------------------------- solver
// Depth-first search on compact states, used to prove a deal can be won under the
// chosen rules before the player sees it. It runs in slices (run(nodes)) so the
// dealing animation keeps playing while it thinks.
//
// Steps: [kind, a, b, c]; kind 0 tab(a)->found, 1 waste->found, 2 tab(a)[b..]->tab(c),
// 3 waste->tab(a), 4 draw, 5 recycle.
class Solver {
  constructor(draw, maxPasses, nodeLimit) {
    this.draw = draw; this.maxPasses = maxPasses; this.nodeLimit = nodeLimit;
  }

  start(order) {
    const tab = [[], [], [], [], [], [], []];
    let k = 0;
    for (let row = 0; row < 7; row++) for (let col = row; col < 7; col++) tab[col].push(order[k++]);
    const stock = [];
    for (let i = 51; i >= k; i--) stock.push(order[i]);
    this.nodes = 0; this.seen = new Set(); this.stack = []; this.result = null; this.solution = null;
    this.visit({ tab, down: [0, 1, 2, 3, 4, 5, 6], stock, waste: [], found: [0, 0, 0, 0], pass: 1 }, null);
  }

  /** Works through up to n states. Returns 'solved' | 'unsolvable' | 'gaveup', or null if not done yet. */
  run(n) {
    while (!this.result && n-- > 0) {
      const top = this.stack[this.stack.length - 1];
      if (!top) { this.result = 'unsolvable'; break; }
      if (top.i >= top.succ.length) { this.stack.pop(); continue; }
      const [next, step] = top.succ[top.i++];
      this.visit(next, step);
    }
    return this.result;
  }

  solve(order) { this.start(order); while (!this.run(1e9)); return this.result; }

  visit(s0, step) {
    if (++this.nodes > this.nodeLimit) { this.result = 'gaveup'; return; }
    const forced = [];
    const s = this.applySafe(s0, forced);
    if (this.won(s)) {
      const sol = [];
      for (const f of this.stack) { if (f.step) sol.push(f.step); sol.push(...f.forced); }
      if (step) sol.push(step);
      sol.push(...forced);
      this.solution = sol; this.result = 'solved';
      return;
    }
    const key = this.key(s);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.stack.push({ succ: this.successors(s), i: 0, step, forced });
  }

  won(s) {
    if (s.found.every(f => f === 13)) return true;
    // all face up, nothing in stock/waste: always finishable
    return !s.stock.length && !s.waste.length && s.down.every(d => d === 0);
  }

  canFound(s, c) { return s.found[suitOf(c)] === rankOf(c) - 1; }
  fits(c, onto) { return isRed(c) !== isRed(onto) && rankOf(onto) === rankOf(c) + 1; }

  isSafe(s, c) {
    const r = rankOf(c);
    if (s.found[suitOf(c)] !== r - 1) return false;
    if (r <= 2) return true;
    const opp = isRed(c) ? [0, 3] : [1, 2];
    return s.found[opp[0]] >= r - 1 && s.found[opp[1]] >= r - 1;
  }

  applySafe(start, forced) {
    let s = start, changed = true;
    while (changed) {
      changed = false;
      for (let c = 0; c < 7; c++) {
        const col = s.tab[c];
        if (col.length && this.isSafe(s, col[col.length - 1])) { s = this.tabToFound(s, c); forced.push([0, c]); changed = true; }
      }
      if (s.waste.length && this.isSafe(s, s.waste[s.waste.length - 1])) { s = this.wasteToFound(s); forced.push([1]); changed = true; }
    }
    return s;
  }

  successors(s) {
    const out = [];
    // 1. foundation moves
    for (let c = 0; c < 7; c++) {
      const col = s.tab[c];
      if (col.length && this.canFound(s, col[col.length - 1])) out.push([this.tabToFound(s, c), [0, c]]);
    }
    if (s.waste.length && this.canFound(s, s.waste[s.waste.length - 1])) out.push([this.wasteToFound(s), [1]]);
    // 2. tableau to tableau
    for (let c = 0; c < 7; c++) {
      const col = s.tab[c];
      if (!col.length) continue;
      const first = s.down[c];
      for (let t = 0; t < 7; t++) {
        if (t === c) continue;
        const dst = s.tab[t];
        const head = col[first];
        if (!dst.length) {
          if (rankOf(head) === 13 && first > 0) out.push([this.tabToTab(s, c, first, t), [2, c, first, t]]);
        } else if (this.fits(head, dst[dst.length - 1])) {
          out.push([this.tabToTab(s, c, first, t), [2, c, first, t]]);
        }
        // part of a run, only to free a card that can then go to its foundation
        if (dst.length) {
          for (let i = first + 1; i < col.length; i++) {
            if (this.fits(col[i], dst[dst.length - 1]) && this.canFound(s, col[i - 1])) out.push([this.tabToTab(s, c, i, t), [2, c, i, t]]);
          }
        }
      }
    }
    // 3. waste to tableau
    if (s.waste.length) {
      const w = s.waste[s.waste.length - 1];
      let emptyDone = false;
      for (let t = 0; t < 7; t++) {
        const dst = s.tab[t];
        if (!dst.length) { if (rankOf(w) === 13 && !emptyDone) { out.push([this.wasteToTab(s, t), [3, t]]); emptyDone = true; } }
        else if (this.fits(w, dst[dst.length - 1])) out.push([this.wasteToTab(s, t), [3, t]]);
      }
    }
    // 4. turn the stock
    if (s.stock.length) out.push([this.drawSt(s), [4]]);
    else if (s.waste.length && (this.maxPasses === 0 || s.pass < this.maxPasses)) out.push([this.recycle(s), [5]]);
    return out;
  }

  fixDown(down, c, len) { if (down[c] > 0 && down[c] >= len) down[c] = len - 1; }

  tabToFound(s, c) {
    const card = s.tab[c][s.tab[c].length - 1];
    const tab = s.tab.slice(); tab[c] = tab[c].slice(0, -1);
    const down = s.down.slice(); this.fixDown(down, c, tab[c].length);
    const found = s.found.slice(); found[suitOf(card)]++;
    return { tab, down, stock: s.stock, waste: s.waste, found, pass: s.pass };
  }
  wasteToFound(s) {
    const card = s.waste[s.waste.length - 1];
    const found = s.found.slice(); found[suitOf(card)]++;
    return { tab: s.tab, down: s.down, stock: s.stock, waste: s.waste.slice(0, -1), found, pass: s.pass };
  }
  tabToTab(s, c, i, t) {
    const tab = s.tab.slice();
    tab[c] = s.tab[c].slice(0, i);
    tab[t] = s.tab[t].concat(s.tab[c].slice(i));
    const down = s.down.slice(); this.fixDown(down, c, tab[c].length);
    return { tab, down, stock: s.stock, waste: s.waste, found: s.found, pass: s.pass };
  }
  wasteToTab(s, t) {
    const tab = s.tab.slice(); tab[t] = s.tab[t].concat([s.waste[s.waste.length - 1]]);
    return { tab, down: s.down, stock: s.stock, waste: s.waste.slice(0, -1), found: s.found, pass: s.pass };
  }
  drawSt(s) {
    const n = Math.min(this.draw, s.stock.length);
    const stock = s.stock.slice(0, s.stock.length - n), waste = s.waste.slice();
    for (let j = 0; j < n; j++) waste.push(s.stock[s.stock.length - 1 - j]);
    return { tab: s.tab, down: s.down, stock, waste, found: s.found, pass: s.pass };
  }
  recycle(s) {
    return { tab: s.tab, down: s.down, stock: s.waste.slice().reverse(), waste: [], found: s.found, pass: s.pass + 1 };
  }

  key(s) {
    const cols = s.tab.map((col, c) => String.fromCharCode(97 + s.down[c]) + String.fromCharCode(...col.map(x => 48 + x)));
    cols.sort(); // column order doesn't matter
    return String.fromCharCode(...s.found.map(f => 65 + f)) + cols.join('|') + '|' +
      String.fromCharCode(...s.stock.map(x => 48 + x)) + '/' + String.fromCharCode(...s.waste.map(x => 48 + x)) +
      (this.maxPasses ? '#' + s.pass : '');
  }
}

// ---------------------------------------------------------------- stacked deals
// How easy each spot in the deal is to reach: the 7 face-up column tops are best, then the stock in the order you
// draw it, then face-down cards (the more cards on top of them, the worse).
const DEAL_ACCESS = (() => {
  const acc = new Array(52);
  let k = 0;
  for (let row = 0; row < 7; row++) for (let col = row; col < 7; col++) acc[k++] = row === col ? 0 : 30 + (col - row) * 6;
  for (let i = 0; k < 52; i++, k++) acc[k] = 4 + i; // order[28] is the first card you draw
  return acc;
})();
const DEAL_SPOTS = [...Array(52).keys()].sort((a, b) => DEAL_ACCESS[a] - DEAL_ACCESS[b]);

/** A shuffle tilted by `bias`: positive puts low cards in easy spots and kings deep; negative does the opposite. */
function stackedOrder(rand, bias) {
  const cards = [...Array(52).keys()].map(c => ({ c, key: rand() * (1 - Math.abs(bias)) + bias * (rankOf(c) - 1) / 12 }));
  cards.sort((a, b) => a.key - b.key);
  const order = new Array(52);
  DEAL_SPOTS.forEach((spot, i) => { order[spot] = cards[i].c; });
  return order;
}

// ---------------------------------------------------------------- dealer
// Finds a deal for a difficulty, a slice at a time: call step(ms) every frame until it returns a deal.
class Dealer {
  constructor(diff) {
    this.diff = diff;
    this.attempts = 0;
    this.started = Date.now();
    this.rand = mulberry32(Math.floor(cryptoRandom() * 4294967296));
    this.solver = new Solver(diff.draw, diff.maxPasses, CFG.solverNodeLimit);
    this.order = null;
    this.deal = null;
    this.found = []; // winnable deals so far: { order, nodes }
    if (!diff.verified) this.deal = { order: shuffled(cryptoRandom), verified: false, attempts: 1 };
  }

  hardest() {
    const best = this.found.reduce((a, b) => (b.nodes > a.nodes ? b : a));
    return (this.deal = { order: best.order, verified: true, attempts: this.attempts, nodes: best.nodes });
  }

  step(ms) {
    if (this.deal) return this.deal;
    const end = Date.now() + ms, want = this.diff.pickHardest || 1, stack = this.diff.stack || 0;
    while (Date.now() < end) {
      if (!this.order) {
        this.order = stack ? stackedOrder(this.rand, stack) : shuffled(this.rand);
        this.attempts++; this.solver.start(this.order);
      }
      const r = this.solver.run(2000);
      if (r === 'solved') {
        this.found.push({ order: this.order, nodes: this.solver.nodes });
        this.order = null;
        if (this.found.length >= want) return this.hardest();
      } else if (r) this.order = null; // unsolvable or gave up: next shuffle
      const spent = Date.now() - this.started;
      if (this.found.length && spent > CFG.dealPickBudget) return this.hardest(); // don't keep the player waiting
      if (spent > CFG.dealTimeBudget) {
        return (this.deal = { order: this.order || shuffled(this.rand), verified: false, attempts: this.attempts });
      }
    }
    return null;
  }

  /** Blocking version (tests). */
  finish() { let d; while (!(d = this.step(1000))); return d; }
}

// ---------------------------------------------------------------- style meter
const STYLE_LETTERS = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
const STYLE_NAMES = ['DREARY', 'CLASSY', 'BRASH', 'AWESOME', 'STYLISH', 'SHOWSTOPPER', 'SINFUL STYLE'];
const STYLE_COLORS = ['#8a8a96', '#6fb3ff', '#6bff9a', '#ffd84a', '#ff8a1a', '#ff3a3a', '#ff2bd6'];

class StyleMeter {
  constructor() { this.reset(); }
  reset() { this.points = 0; this.total = 0; this.peak = 0; this.combo = 0; this.since = 99; this.maxRank = null; }
  /** Score multiplier: every rank doubles (D x1, C x2 ... SSS x64). */
  get mult() { return Math.pow(2, this.rank); }
  get rank() { const T = CFG.styleThresholds; let r = 0; while (r < 6 && this.points >= T[r + 1]) r++; return r; }
  get progress() { const T = CFG.styleThresholds, r = this.rank; return Math.min(1, Math.max(0, (this.points - T[r]) / (T[r + 1] - T[r]))); }
  /** Returns the new rank if this ranked you up, else null. */
  add(base) {
    const before = this.rank;
    this.combo = this.since < CFG.styleComboWindow ? this.combo + 1 : 1;
    this.since = 0;
    const gained = base * (1 + 0.15 * Math.min(10, this.combo - 1));
    this.points = Math.min(CFG.styleThresholds[7], this.points + gained);
    // auto-complete may only climb one rank: hold the meter just under the next threshold above the cap
    if (this.maxRank !== null && this.maxRank < 6) this.points = Math.min(this.points, CFG.styleThresholds[this.maxRank + 1] - 0.01);
    this.total += Math.round(gained * (1 + this.rank));
    const after = this.rank;
    if (after > this.peak) this.peak = after;
    return after > before ? after : null;
  }
  penalty(p) { this.points = Math.max(0, this.points - p); this.combo = 0; }
  /** Harsh: down to the bottom of the rank below (or empty at D), combo broken. */
  dropRank() { const r = this.rank; this.points = r > 0 ? CFG.styleThresholds[r - 1] : 0; this.combo = 0; this.since = 99; }
  update(dt) {
    this.since += dt;
    if (this.since > CFG.styleIdleDelay) this.points = Math.max(0, this.points - (5 + this.rank * 4) * dt);
  }
}

// ---------------------------------------------------------------- saved settings + stats
const SAVE_KEY = 'hellfire.v1';
const SAVE = (() => {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { d = {}; }
  d.diff = d.diff | 0; d.back = d.back | 0; if (d.sound === undefined) d.sound = true; if (d.vibe === undefined) d.vibe = true;
  if (d.music === undefined) d.music = true;
  d.track = d.track || 'blood';
  d.stats = d.stats || {};
  d.board = Array.isArray(d.board) ? d.board : [];
  d.unlocks = Array.isArray(d.unlocks) ? d.unlocks : [];
  for (const k of CFG.startUnlocked) if (!d.unlocks.includes(k)) d.unlocks.push(k);
  if (!d.unlocks.includes('back:' + d.back)) d.back = 0; // equipped something that's locked: fall back to the default
  if (!d.unlocks.includes('track:' + d.track)) d.track = 'blood';
  d.table = d.table || 'altar';
  if (!d.unlocks.includes('table:' + d.table)) d.table = 'altar';
  return d;
})();
function saveNow() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* private mode */ } }
function stat(diff) { return (SAVE.stats[diff.id] = SAVE.stats[diff.id] || { played: 0, won: 0, best: 0, streak: 0 }); }
function recordPlayed(diff) { stat(diff).played++; saveNow(); }
function recordLoss(diff) { stat(diff).streak = 0; saveNow(); }
/** Returns true on a new best time. */
function recordWin(diff, secs) {
  const s = stat(diff);
  const best = !s.best || secs < s.best;
  s.won++; s.streak++; if (best) s.best = secs;
  saveNow();
  return best;
}

// ---------------------------------------------------------------- scoreboard
// One top 10 across every difficulty: wins (grade D..SSS) and dead ends (grade 'F').
const BOARD_SIZE = 10;
/** Adds a run; returns its place (0 = top) or -1 if it didn't make the board. */
function recordScore(entry) {
  const e = { id: Date.now() + Math.random(), date: Date.now(), name: '???', ...entry };
  SAVE.board = (SAVE.board || []).concat(e).sort((a, b) => b.score - a.score || a.date - b.date).slice(0, BOARD_SIZE);
  saveNow();
  return { place: SAVE.board.findIndex(x => x.id === e.id), id: e.id };
}
/** Puts your 3-letter initials on a run (and remembers them for next time). */
const NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function setScoreName(id, name) {
  name = String(name).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, 'A');
  const e = (SAVE.board || []).find(x => x.id === id);
  if (e) e.name = name;
  SAVE.lastName = name; saveNow();
  return name;
}
/** Takes a run back off the board (a dead end you undid). */
function removeScore(id) {
  SAVE.board = (SAVE.board || []).filter(x => x.id !== id);
  saveNow();
}

// ---------------------------------------------------------------- unlocks
const isUnlocked = key => SAVE.unlocks.includes(key);
const lockedOf = type => CFG.unlockPool.filter(k => k.startsWith(type + ':') && !isUnlocked(k));
const lockedCount = type => lockedOf(type).length;
/** The type the next win will unlock: the next type in turn after the last one, skipping types with nothing left. */
function nextUnlockType() {
  const T = CFG.unlockTypes, last = T.indexOf(SAVE.lastUnlockType);
  for (let k = 1; k <= T.length; k++) {
    const type = T[(last + k + T.length) % T.length];
    if (lockedCount(type)) return type;
  }
  return null;
}
const nextUnlock = nextUnlockType;
/** Unlocks a random item of the next type and returns its key ('track:tide'), or null when everything is unlocked. */
function grantNextUnlock(rand = Math.random) {
  const type = nextUnlockType();
  if (!type) return null;
  const pool = lockedOf(type), k = pool[Math.floor(rand() * pool.length)];
  SAVE.unlocks.push(k); SAVE.lastUnlockType = type; saveNow();
  return k;
}

if (typeof module !== 'undefined') {
  module.exports = { setScoreName, NAME_CHARS, recordScore, removeScore, BOARD_SIZE, stackedOrder, DEAL_ACCESS, SAVE, isUnlocked, nextUnlock, nextUnlockType, grantNextUnlock, lockedCount, CFG, DIFFS, Klondike, Solver, Dealer, StyleMeter, shuffled, mulberry32, suitOf, rankOf, isRed };
}
