'use strict';
// Eldritch Sweeper: the rules. No drawing here (that's art.js) and no sound (audio.js).
//
// A board is a w x h grid of cells, index i = y * w + x. Some cells hide horrors.
// Revealed safe cells show a rune: how many horrors touch them. The player seals horrors with wards;
// tapping a horror releases it and costs sanity. A level is passed when every horror is sealed or released.

// ---------------------------------------------------------------- TUNING
const CFG = {
  revealStagger: 0.035,   // seconds between rings of a cascade reveal (looks like a ripple)
  genAttempts: 4000,      // random boards to try before giving up on a no-guess board
  playableLevels: 4,      // levels built so far (the Beach); the rest of the campaign comes in later steps
  saveKey: 'eldritch.v1',
  typeSpeed: 38,          // letters per second for story text
};

// The campaign (DESIGN.md §3). seals: 'plus1' = horrors + 1, 'exact' = horrors, 'minus1' = horrors − 1 (forced release).
const LEVELS = [
  { n: 1,  size: 5,  horrors: 2,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 2,  size: 5,  horrors: 3,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 3,  size: 6,  horrors: 4,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 4,  size: 6,  horrors: 5,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 5,  size: 7,  horrors: 6,  sanity: 2, seals: 'plus1',  backdrop: 'water' },
  { n: 6,  size: 7,  horrors: 8,  sanity: 2, seals: 'plus1',  backdrop: 'water' },
  { n: 7,  size: 8,  horrors: 9,  sanity: 2, seals: 'plus1',  backdrop: 'water' },
  { n: 8,  size: 8,  horrors: 11, sanity: 3, seals: 'exact',  backdrop: 'water' },
  { n: 9,  size: 9,  horrors: 13, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 10, size: 9,  horrors: 15, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 11, size: 10, horrors: 17, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 12, size: 10, horrors: 19, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 13, size: 11, horrors: 22, sanity: 3, seals: 'exact',  backdrop: 'space' },
  { n: 14, size: 11, horrors: 24, sanity: 3, seals: 'exact',  backdrop: 'space' },
  { n: 15, size: 12, horrors: 28, sanity: 4, seals: 'exact',  backdrop: 'space' },
  { n: 16, size: 12, horrors: 30, sanity: 4, seals: 'minus1', backdrop: 'space' },
  { n: 17, size: 13, horrors: 34, sanity: 4, seals: 'minus1', backdrop: 'void' },
  { n: 18, size: 13, horrors: 36, sanity: 4, seals: 'minus1', backdrop: 'void' },
  { n: 19, size: 14, horrors: 41, sanity: 4, seals: 'minus1', backdrop: 'void' },
  { n: 20, size: 14, horrors: 43, sanity: 4, seals: 'minus1', backdrop: 'void' },
];
const sealsFor = lv => lv.horrors + (lv.seals === 'plus1' ? 1 : lv.seals === 'minus1' ? -1 : 0);

const BACKDROPS = {
  beach: { name: 'THE SHORE',      line: 'The tide went out and did not come back.' },
  water: { name: 'THE DEEP',       line: 'Something beneath the waves knows your name.' },
  sky:   { name: 'THE SKY',        line: 'The clouds bend in directions that do not exist.' },
  space: { name: 'THE STARS',      line: 'The stars are not where they should be.' },
  void:  { name: 'PRISMATIC VOID', line: 'There is no "where" anymore. Only the seal.' },
};

// The intro (DESIGN.md §6): one idea per screen, tap to advance. `scene` picks the picture drawn behind it.
const STORY_INTRO = [
  { scene: 'storm',  text: '1926. A storm uncovers a stone vault on a forgotten shore.' },
  { scene: 'tablet', text: 'Your expedition breaks the outer door. Inside: tablets, carved with runes that glow in the dark.' },
  { scene: 'hale',   text: 'Professor Hale read them aloud. He has not spoken since.' },
  { scene: 'prison', text: 'The tablets describe a prison. Its seals are failing.' },
  { scene: 'eye',    text: 'You are the only one left who can read them.' },
  { scene: 'ward',   text: 'Find what hides beneath. Seal it away. Do not look too long.' },
];

// The archaeologist's journal: one short entry per level, shown on the level card before play.
// Short lines, one idea each (DESIGN.md §6). Edit freely: nothing else depends on the wording.
const JOURNAL = [
  { day: 'Day 1',  text: 'The vault floor is laid in stone tiles. Some of them are warm to the touch.' },
  { day: 'Day 3',  text: 'Hale sits at the tideline, staring out to sea. His lips move. No sound comes.' },
  { day: 'Day 4',  text: 'The porters left in the night. They took the lamps, but not the bread.' },
  { day: 'Day 6',  text: 'Wet footprints lead out of the vault. Too many toes. None of them lead in.' },
  { day: 'Day 9',  text: 'The tablets speak of a second door, under the water. I have hired a diving suit.' },
  { day: 'Day 11', text: 'On the seabed the stones are laid the same way. When I knock, something knocks back.' },
  { day: 'Day 12', text: 'The harbour folk will not meet my eye. One of them blinked sideways.' },
  { day: 'Day 14', text: 'Something vast sleeps beneath the reef. Its dreams leak into mine. I wake tasting salt.' },
  { day: 'Day 20', text: 'The tablets point upward now. I carry Hale up the cliff path. He weighs almost nothing.' },
  { day: 'Day 22', text: 'The clouds hold still while the wind howls. A shape moves through them like oil through water.' },
  { day: 'Day 23', text: 'Hale spoke today. One word. It was my name, said backwards.' },
  { day: 'Day 25', text: 'I no longer cast a shadow at noon. I have stopped checking.' },
  { day: 'Night ?', text: 'There is no day here. The tablets glow brighter than the stars.' },
  { day: 'Night ?', text: 'The stones meet at the wrong angles. Something lives in the corners, where the lines touch.' },
  { day: 'Night ?', text: 'I found my own handwriting on a tablet. I do not remember carving it.' },
  { day: 'Night ?', text: 'The tablets ask a price. One must go free so the rest stay bound. Now I know what Hale read.' },
  { day: '—',      text: 'Colours I have no names for. A voice announces each horror before it arrives.' },
  { day: '—',      text: 'Hale is gone. Where he sat, the stone is still warm.' },
  { day: '—',      text: 'I can hear the great one breathing. With every breath, the seals grow thinner.' },
  { day: 'Last entry', text: 'If you are reading this, the seals held. Or you are what they held.' },
];

// Horror types. Only the Deep One is in play so far; the others change the clue rules (DESIGN.md §5).
const HORROR_TYPES = {
  deepone: { name: 'Deep One', weight: 1 },
};

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];

// ---------------------------------------------------------------- random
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
const newSeed = () => (Math.random() * 4294967296) >>> 0;

// ---------------------------------------------------------------- grid helpers
function neighbors(w, h, i) {
  const x = i % w, y = (i / w) | 0, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
  }
  return out;
}

// ---------------------------------------------------------------- the board
// state per cell: 0 hidden, 1 revealed, 2 sealed, 3 released (a horror that got out)
const HIDDEN = 0, OPEN = 1, SEALED = 2, RELEASED = 3;

class Board {
  /** horrorCells: array of cell indices; seals: how many wards the player has. */
  constructor(w, h, horrorCells, seals, start = -1) {
    this.w = w; this.h = h; this.n = w * h; this.start = start;
    this.sealsMax = seals;
    this.nb = Array.from({ length: this.n }, (_, i) => neighbors(w, h, i));
    this.horrors = horrorCells.map(c => ({ cell: c, type: 'deepone' }));
    this.horrorAt = new Int16Array(this.n).fill(-1);
    this.horrors.forEach((hr, k) => { this.horrorAt[hr.cell] = k; });
    this.clue = new Int8Array(this.n);
    for (let i = 0; i < this.n; i++) {
      if (this.horrorAt[i] >= 0) { this.clue[i] = -1; continue; }
      let s = 0;
      for (const j of this.nb[i]) if (this.horrorAt[j] >= 0) s += HORROR_TYPES[this.horrors[this.horrorAt[j]].type].weight;
      this.clue[i] = s;
    }
    this.state = new Uint8Array(this.n);
  }
  get sealsUsed() { let s = 0; for (let i = 0; i < this.n; i++) if (this.state[i] === SEALED) s++; return s; }
  get sealsLeft() { return this.sealsMax - this.sealsUsed; }
  get released() { let s = 0; for (let i = 0; i < this.n; i++) if (this.state[i] === RELEASED) s++; return s; }
  /** The classic counter: horrors not yet accounted for by a seal or a release (can go negative with wrong seals). */
  get lurking() { return this.horrors.length - this.sealsUsed - this.released; }
  isHorror(i) { return this.horrorAt[i] >= 0; }

  /**
   * Reveal a hidden cell. Returns null (nothing happens), { kind: 'release', cell }, or
   * { kind: 'open', cells: [[cell, ring], ...] } in flood order (ring = distance from the tapped cell).
   */
  reveal(i) {
    if (this.state[i] !== HIDDEN) return null;
    if (this.isHorror(i)) { this.state[i] = RELEASED; return { kind: 'release', cell: i }; }
    const cells = [], q = [[i, 0]];
    this.state[i] = OPEN;
    while (q.length) {
      const [c, d] = q.shift();
      cells.push([c, d]);
      if (this.clue[c] !== 0) continue;
      for (const j of this.nb[c]) {
        if (this.state[j] !== HIDDEN || this.isHorror(j)) continue;
        this.state[j] = OPEN; q.push([j, d + 1]);
      }
    }
    return { kind: 'open', cells };
  }

  /** Put a seal on (or lift it off) a hidden cell. Returns 'sealed', 'lifted', 'empty' (no seals left) or null. */
  toggleSeal(i) {
    if (this.state[i] === SEALED) { this.state[i] = HIDDEN; return 'lifted'; }
    if (this.state[i] !== HIDDEN) return null;
    if (this.sealsLeft <= 0) return 'empty';
    this.state[i] = SEALED;
    return 'sealed';
  }

  /** Passed when every horror is sealed or released (revealing all safe cells is not enough). */
  isWon() { return this.horrors.every(hr => this.state[hr.cell] === SEALED || this.state[hr.cell] === RELEASED); }

  /** After a win: open every remaining safe cell. Returns them in a ripple order from `from`. */
  openRest(from) {
    const fx = from % this.w, fy = (from / this.w) | 0, out = [];
    for (let i = 0; i < this.n; i++) {
      if (this.isHorror(i) || this.state[i] === OPEN) continue;
      this.state[i] = OPEN;
      out.push([i, Math.max(Math.abs(i % this.w - fx), Math.abs(((i / this.w) | 0) - fy))]);
    }
    return out;
  }
}

// ---------------------------------------------------------------- solver
// Plays the board the way a careful human would, using only what's visible: a rune's count, the cells around it,
// and the total number of horrors. It never guesses. If it can find every horror, the board needs no guessing.
// Rules: (1) a rune whose count is already met clears its other neighbours; (2) a rune with exactly as many
// hidden neighbours as missing horrors marks them all; (3) subset rule between two runes; (4) the global count.
const Solver = {
  solve(board, start) {
    const { n, nb, clue } = board, H = board.horrors.length;
    const known = new Uint8Array(n); // 0 unknown, 1 safe and revealed, 2 known horror
    let horrorsFound = 0, stats = { simple: 0, subset: 0, global: 0 };
    const open = i => {
      if (known[i]) return;
      if (board.isHorror(i)) throw new Error('solver revealed a horror');
      const q = [i]; known[i] = 1;
      while (q.length) {
        const c = q.pop();
        if (clue[c] !== 0) continue;
        for (const j of nb[c]) if (!known[j]) { known[j] = 1; q.push(j); }
      }
    };
    const mark = i => { if (!known[i]) { known[i] = 2; horrorsFound++; } };
    if (board.isHorror(start)) return { solved: false, stats };
    open(start);

    for (let guard = 0; guard < 10000; guard++) {
      let progress = false;
      // collect constraints from revealed runes that still touch unknown cells
      const cons = [];
      for (let i = 0; i < n; i++) {
        if (known[i] !== 1 || clue[i] <= 0) continue;
        const unk = []; let found = 0;
        for (const j of nb[i]) { if (known[j] === 0) unk.push(j); else if (known[j] === 2) found++; }
        if (!unk.length) continue;
        const rem = clue[i] - found;
        if (rem === 0) { unk.forEach(open); progress = true; stats.simple++; }
        else if (rem === unk.length) { unk.forEach(mark); progress = true; stats.simple++; }
        else cons.push({ cells: unk, rem });
      }
      if (progress) continue;
      // subset rule: if A's hidden cells all sit inside B's, the leftover cells of B hold B.rem - A.rem horrors
      outer: for (let a = 0; a < cons.length; a++) {
        const A = cons[a], setA = new Set(A.cells);
        for (let b = 0; b < cons.length; b++) {
          if (a === b) continue;
          const B = cons[b];
          if (B.cells.length <= A.cells.length || !A.cells.every(c => B.cells.includes(c))) continue;
          const diff = B.cells.filter(c => !setA.has(c)), d = B.rem - A.rem;
          if (d === 0) { diff.forEach(open); progress = true; }
          else if (d === diff.length) { diff.forEach(mark); progress = true; }
          if (progress) { stats.subset++; break outer; }
        }
      }
      if (progress) continue;
      // global count: no horrors left -> everything hidden is safe; as many horrors as hidden cells -> all horrors
      const unknownAll = [];
      for (let i = 0; i < n; i++) if (!known[i]) unknownAll.push(i);
      if (!unknownAll.length) break;
      const remH = H - horrorsFound;
      if (remH === 0) { unknownAll.forEach(open); stats.global++; continue; }
      if (remH === unknownAll.length) { unknownAll.forEach(mark); stats.global++; continue; }
      break;
    }
    return { solved: horrorsFound === H, stats };
  },
};

// ---------------------------------------------------------------- generator
// Random boards, kept only when the solver clears them from the start cell without guessing.
// The start cell and its neighbours are always empty, so the first reveal opens a little clearing.
function generateBoard(w, h, count, seals, seed, attempts = CFG.genAttempts) {
  const rng = mulberry32(seed), n = w * h;
  let last = null;
  for (let a = 1; a <= attempts; a++) {
    // start somewhere away from the very edge when the board allows it
    const sx = w > 4 ? 1 + Math.floor(rng() * (w - 2)) : Math.floor(rng() * w);
    const sy = h > 4 ? 1 + Math.floor(rng() * (h - 2)) : Math.floor(rng() * h);
    const start = sy * w + sx;
    const banned = new Set([start, ...neighbors(w, h, start)]);
    const pool = [];
    for (let i = 0; i < n; i++) if (!banned.has(i)) pool.push(i);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const cells = pool.slice(0, count).sort((p, q) => p - q);
    const b = new Board(w, h, cells, seals, start);
    last = b;
    const r = Solver.solve(b, start);
    if (r.solved) { b.verified = true; b.attempts = a; b.stats = r.stats; return b; }
  }
  last.verified = false; last.attempts = attempts;
  return last;
}

// ---------------------------------------------------------------- campaign run
/** One attempt at a campaign level: the board, sanity left, and what happened. */
class Run {
  constructor(levelNo, seed = newSeed()) {
    this.lv = LEVELS[levelNo - 1];
    this.seed = seed;
    this.board = generateBoard(this.lv.size, this.lv.size, this.lv.horrors, sealsFor(this.lv), seed);
    this.sanity = this.lv.sanity;
    this.result = null; // null while playing, 'won' or 'lost'
  }
  /** Reveal a cell. Releases cost sanity and are written to the save straight away (no dodging by quitting). */
  reveal(i) {
    if (this.result) return null;
    const r = this.board.reveal(i);
    if (!r) return null;
    if (r.kind === 'release') {
      this.sanity--;
      recordRelease(this.board.horrors[this.board.horrorAt[i]].type);
      if (this.sanity <= 0) this.result = 'lost';
      else if (this.board.isWon()) this.result = 'won';
    }
    return r;
  }
  toggleSeal(i) {
    if (this.result) return null;
    const r = this.board.toggleSeal(i);
    if (r === 'sealed' && this.board.isWon()) this.result = 'won';
    return r;
  }
}

// ---------------------------------------------------------------- saves
const SAVE_DEFAULT = () => ({
  level: 1,            // the level you're on
  maxLevel: 1,         // the furthest level reached
  released: 0,         // every horror released in the campaign (failed attempts included)
  unsealedLog: [],     // the type of each released horror, for the recap
  complete: false,     // beat level 20 (unlocks Free Mode)
  endingsSeen: [],     // survives a campaign reset
  sound: true, vibe: true, // settings survive a reset too
});
const SAVE = (() => {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(CFG.saveKey)) || {}; } catch (e) { d = {}; }
  return Object.assign(SAVE_DEFAULT(), d);
})();
function saveNow() { try { localStorage.setItem(CFG.saveKey, JSON.stringify(SAVE)); } catch (e) { /* private mode */ } }
function recordRelease(type) { SAVE.released++; SAVE.unsealedLog.push(type); saveNow(); }
function levelPassed(n) {
  SAVE.level = Math.min(n + 1, LEVELS.length);
  SAVE.maxLevel = Math.max(SAVE.maxLevel, SAVE.level);
  if (n >= LEVELS.length) SAVE.complete = true;
  saveNow();
}
/** Reset Campaign: clears progress, keeps settings and the endings gallery. */
function resetCampaign() {
  const keep = { endingsSeen: SAVE.endingsSeen, sound: SAVE.sound, vibe: SAVE.vibe };
  Object.assign(SAVE, SAVE_DEFAULT(), keep);
  saveNow();
}
const hasProgress = () => SAVE.level > 1 || SAVE.released > 0;

if (typeof module !== 'undefined') {
  module.exports = { CFG, LEVELS, JOURNAL, STORY_INTRO, BACKDROPS, HORROR_TYPES, ROMAN, sealsFor, mulberry32, neighbors, Board, Solver, generateBoard, Run,
    HIDDEN, OPEN, SEALED, RELEASED, SAVE, saveNow, recordRelease, levelPassed, resetCampaign, hasProgress };
}
