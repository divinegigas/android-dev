'use strict';
// Eldritch Sweeper: the rules. No drawing here (that's art.js) and no sound (audio.js).
//
// A board is a w x h grid of cells, index i = y * w + x. Some cells hide horrors.
// Revealed safe cells show a rune: how many horrors touch them. The player seals horrors with wards;
// tapping a horror releases it and costs sanity. A level is passed when every horror is sealed or released.

// ---------------------------------------------------------------- TUNING
const CFG = {
  revealStagger: 0.035,   // seconds between rings of a cascade reveal (looks like a ripple)
  genAttempts: 400,       // random boards to try before giving up on a no-guess board
  genRepairs: 120,
  patchMax: 16,           // largest patch of uncertain tiles the solver will weigh all at once         // times a stuck board may move one horror before it's thrown away
  playableLevels: 20,     // levels open to play
  saveKey: 'eldritch.v1',
  typeSpeed: 38,
  freeUnlockAt: 5,        // Free Mode opens when the campaign reaches this level
  freeGenMs: 4000,        // Free Mode: how long to look for a no-guess board before dealing one that may need a guess
  hintAfter: 5,           // seconds of stillness on the practice board before a hint appears
  zoomFrom: 9,            // boards this wide or wider get the zoom button and pinch zoom
  zoomMax: 2.6,           // closest zoom          // letters per second for story text
};

// The campaign (DESIGN.md §3, eased on levels 6-18 on Dec 12: fewer horrors, a spare seal where each new horror
// arrives (8, 9, 13), one more sanity on 6-7, so density climbs smoothly to level 19). seals: 'plus1' = horrors + 1, 'exact' = horrors, 'minus1' = horrors − 1 (forced release).
const LEVELS = [
  { n: 1,  size: 5,  horrors: 2,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 2,  size: 5,  horrors: 3,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 3,  size: 6,  horrors: 4,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 4,  size: 6,  horrors: 5,  sanity: 2, seals: 'plus1',  backdrop: 'beach' },
  { n: 5,  size: 7,  horrors: 6,  sanity: 2, seals: 'plus1',  backdrop: 'water' },
  { n: 6,  size: 7,  horrors: 7,  sanity: 3, seals: 'plus1',  backdrop: 'water' },
  { n: 7,  size: 8,  horrors: 8,  sanity: 3, seals: 'plus1',  backdrop: 'water' },
  { n: 8,  size: 8,  horrors: 9,  sanity: 3, seals: 'plus1',  backdrop: 'water' },
  { n: 9,  size: 9,  horrors: 11, sanity: 3, seals: 'plus1',  backdrop: 'sky' },
  { n: 10, size: 9,  horrors: 12, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 11, size: 10, horrors: 15, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 12, size: 10, horrors: 17, sanity: 3, seals: 'exact',  backdrop: 'sky' },
  { n: 13, size: 11, horrors: 19, sanity: 3, seals: 'plus1',  backdrop: 'space' },
  { n: 14, size: 11, horrors: 21, sanity: 3, seals: 'exact',  backdrop: 'space' },
  { n: 15, size: 12, horrors: 25, sanity: 4, seals: 'exact',  backdrop: 'space' },
  { n: 16, size: 12, horrors: 27, sanity: 4, seals: 'minus1', backdrop: 'space' },
  { n: 17, size: 13, horrors: 30, sanity: 4, seals: 'minus1', backdrop: 'void' },
  { n: 18, size: 13, horrors: 33, sanity: 4, seals: 'minus1', backdrop: 'void' },
  { n: 19, size: 14, horrors: 41, sanity: 4, seals: 'minus1', backdrop: 'void' },
  { n: 20, size: 14, horrors: 43, sanity: 4, seals: 'minus1', backdrop: 'void' },
];
// The practice board from HOW TO PLAY: small, gentle, and nothing on it is remembered.
const PRACTICE = { n: 0, size: 5, horrors: 3, sanity: 3, seals: 'plus1', backdrop: 'beach', practice: true };
// ---------------------------------------------------------------- Free Mode (DESIGN.md §4)
// Unlocked by finishing the campaign. Nothing here touches the campaign or the endings.
const FREE_PRESETS = [
  { id: 'initiate', name: 'Initiate', density: 0.10 },
  { id: 'scholar', name: 'Scholar', density: 0.15 },
  { id: 'archaeologist', name: 'Archaeologist', density: 0.20 },
  { id: 'madman', name: 'Madman', density: 0.25 },
  { id: 'custom', name: 'Custom', density: null },
];
const FREE_DEFAULT = () => ({ w: 10, h: 10, preset: 'scholar', horrors: 15, sanity: 3, seals: 'exact', types: ['deepone'], backdrop: 'match', noGuess: false });
const freeMaxHorrors = f => Math.max(1, Math.floor(f.w * f.h * 0.35));
/** How many horrors the settings ask for (presets work it out from the board size). */
function freeHorrors(f) {
  const p = FREE_PRESETS.find(x => x.id === f.preset);
  const n = p && p.density ? Math.round(f.w * f.h * p.density) : f.horrors;
  return clamp(n, 1, freeMaxHorrors(f));
}
/** The place to play in: chosen, or matched to how dense the board is. */
/** The furthest the campaign has reached (everything is open once it's finished). */
const freeReached = () => SAVE.complete ? LEVELS.length : Math.max(1, SAVE.maxLevel || 1);
const freeOpen = () => freeReached() >= CFG.freeUnlockAt;
/** Free Mode only offers horrors and places already met in the campaign. */
const freeTypeOpen = t => HORROR_TYPES[t].level <= freeReached();
const freePlaceOpen = id => LEVELS.find(lv => lv.backdrop === id).n <= freeReached();
function freeBackdrop(f) {
  if (f.backdrop !== 'match') return freePlaceOpen(f.backdrop) ? f.backdrop : 'beach';
  const d = freeHorrors(f) / (f.w * f.h), order = ['beach', 'water', 'sky', 'space', 'void'];
  let k = d < 0.12 ? 0 : d < 0.17 ? 1 : d < 0.21 ? 2 : d < 0.24 ? 3 : 4;
  while (k > 0 && !freePlaceOpen(order[k])) k--; // the closest place already reached
  return order[k];
}
/** Deep Ones plus the chosen special types, which share about a quarter of the horrors (Heralds at most 2). */
function freeMix(f) {
  const n = freeHorrors(f), specials = f.types.filter(t => t !== 'deepone' && freeTypeOpen(t));
  const m = { deepone: n };
  if (!specials.length || n < 2) return m;
  let share = Math.max(specials.length, Math.round(n * 0.25));
  share = Math.min(share, n - 1);
  specials.forEach((t, k) => { m[t] = Math.floor(share / specials.length) + (k < share % specials.length ? 1 : 0); });
  if (m.herald > 2) m.herald = 2;
  m.deepone = n - specials.reduce((a, t) => a + m[t], 0);
  return m;
}
/** A level description the rest of the game can play (like LEVELS entries). */
function freeLevel(f) {
  return { n: 0, free: true, w: f.w, h: f.h, size: Math.max(f.w, f.h), horrors: freeHorrors(f), sanity: f.sanity,
    seals: f.seals === 'plus1' ? 'plus1' : f.seals === 'minus1' ? 'minus1' : 'exact', backdrop: freeBackdrop(f), mix: freeMix(f), noGuess: f.noGuess };
}
const freeSummary = f => `${f.w}×${f.h} · ${freeHorrors(f)} horrors · ${f.sanity} sanity`;
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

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

// The four endings (DESIGN.md §6), chosen by how many horrors were released over the whole campaign
// (failed attempts included). The thresholds are never shown to the player.
const ENDINGS = [
  { id: 'dawn', roman: 'I', name: 'The Quiet Dawn', max: 5, scene: 'dawn', lines: [
    'The last seal closes. The runes go dark.',
    'Five horrors walk the world. That was the price. You alone will carry their names.',
    'The sun rises on a world that will never know how close it came.',
    'They will never know what was given for their peace.' ] },
  { id: 'whispers', roman: 'II', name: 'Whispers', max: 15, scene: 'whispers', lines: [
    'The great one sleeps.',
    'But ships vanish without a trace. Small towns go quiet.',
    'The world calls it misfortune. You know better.',
    'You keep the tablets close, and you do not sleep.' ] },
  { id: 'night', roman: 'III', name: 'The Long Night', max: 30, scene: 'night', lines: [
    'The seal holds. The world does not.',
    'Cities fall silent one by one. The survivors huddle in the light.',
    'Humanity endures, but it will never again be unafraid of the dark.' ] },
  { id: 'nothing', roman: 'IV', name: 'Nothing Remains', max: Infinity, scene: 'hunger', lines: [
    'The great one is sealed. It no longer matters.',
    'What you released devours the world. Then the stars. Then the dark between them.',
    'No one is left to remember the seal, or the one who made it.',
    'There is only the void, and it is hungry still.' ] },
];
const endingFor = released => ENDINGS.find(e => released <= e.max);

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

// Horror types (DESIGN.md §5). Each changes how runes count it, and the solver models every one.
//   deepone  counts 1 on the 8 runes around it
//   goo      Great Old One: counts 2
//   shoggoth fills 2 side-by-side tiles; counted once by each rune touching either tile; one seal covers both
//   angles   Thing in the Angles: only the 4 runes straight above/below/left/right see it (never diagonals)
//   herald   counts 1, but every rune touching it shows a range (e.g. "2–3") instead of an exact number
const HORROR_TYPES = {
  deepone:  { name: 'Deep One',            level: 1,  rule: 'Counts as 1 on the runes around it.',
              flavour: 'They came up out of the surf at low tide, wet and patient.' },
  goo:      { name: 'Great Old One',       level: 5,  rule: 'Counts as 2 on the runes around it.',
              flavour: 'It is not large. It is heavy, the way a drowned bell is heavy.' },
  shoggoth: { name: 'Shoggoth',            level: 9,  rule: 'Fills two tiles side by side. Each rune counts it once. One seal binds both.',
              flavour: 'A mass of eyes that forms and unforms. It is always in two places at once.' },
  angles:   { name: 'Thing in the Angles', level: 13, rule: 'Only runes directly above, below, left or right of it can sense it. Never the diagonals.',
              flavour: 'It moves only along straight lines. The corners are where it waits.' },
  herald:   { name: 'Herald',              level: 17, rule: 'Counts as 1, but runes beside it blur into a range, like "2–3".',
              flavour: 'It speaks before the others arrive. Nothing it says can be trusted.' },
};
const TYPE_IDS = Object.keys(HORROR_TYPES);
// special horrors per level; the rest are Deep Ones (specials stay at or under ~25%)
const MIX = {
  5: { goo: 1 }, 6: { goo: 2 }, 7: { goo: 2 }, 8: { goo: 3 },
  9: { goo: 2, shoggoth: 1 }, 10: { goo: 2, shoggoth: 2 }, 11: { goo: 3, shoggoth: 2 }, 12: { goo: 3, shoggoth: 2 },
  13: { goo: 2, shoggoth: 2, angles: 1 }, 14: { goo: 2, shoggoth: 2, angles: 2 }, 15: { goo: 3, shoggoth: 2, angles: 2 }, 16: { goo: 3, shoggoth: 2, angles: 3 },
  17: { goo: 3, shoggoth: 2, angles: 2, herald: 1 }, 18: { goo: 3, shoggoth: 3, angles: 2, herald: 1 },
  19: { goo: 3, shoggoth: 3, angles: 3, herald: 2 }, 20: { goo: 3, shoggoth: 3, angles: 3, herald: 2 },
};
/** How many of each type a level has, e.g. { deepone: 4, goo: 2 }. */
function mixFor(lv) {
  const m = Object.assign({}, MIX[lv.n] || {});
  const special = Object.values(m).reduce((a, b) => a + b, 0);
  return Object.assign({ deepone: lv.horrors - special }, m);
}
/** The type introduced on this level, if any (it gets an introduction screen). */
const newTypeAt = n => TYPE_IDS.find(t => HORROR_TYPES[t].level === n && t !== 'deepone') || null;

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

// ---------------------------------------------------------------- cell values
// What a hidden cell holds, as a small number (the solver reasons over these):
// 0 nothing, 1 Deep One, 2 Great Old One, 3 Thing in the Angles, 4 Herald,
// 5-8 half of a Shoggoth whose other half is up / right / down / left of it.
const V_NONE = 0, V_DEEP = 1, V_GOO = 2, V_ANG = 3, V_HER = 4, V_SU = 5, V_SR = 6, V_SD = 7, V_SL = 8;
const S_DIR = { 5: [0, -1], 6: [1, 0], 7: [0, 1], 8: [-1, 0] };
const S_OPP = { 5: 7, 6: 8, 7: 5, 8: 6 };
const isS = v => v >= 5;
const TYPE_OF_V = ['', 'deepone', 'goo', 'angles', 'herald', 'shoggoth', 'shoggoth', 'shoggoth', 'shoggoth'];
const VALUES_OF_TYPE = { deepone: [1], goo: [2], angles: [3], herald: [4], shoggoth: [5, 6, 7, 8] };
/** The cell a shoggoth half at i (value v) is joined to, or -1 off the board. */
function partnerOf(w, h, i, v) {
  const [dx, dy] = S_DIR[v], x = i % w + dx, y = ((i / w) | 0) + dy;
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}
const adj8 = (w, a, b) => a !== b && Math.abs(a % w - b % w) <= 1 && Math.abs(((a / w) | 0) - ((b / w) | 0)) <= 1;
const adj4 = (w, a, b) => adj8(w, a, b) && (a % w === b % w || ((a / w) | 0) === ((b / w) | 0));
/** How much the horror part at p (value v) adds to the rune at c. Shoggoths are counted once, by one of their halves. */
function contrib(w, h, v, p, c) {
  if (v === V_NONE || !adj8(w, p, c)) return 0;
  if (v === V_GOO) return 2;
  if (v === V_ANG) return adj4(w, p, c) ? 1 : 0;
  if (isS(v)) {
    if (v === V_SR || v === V_SD) return 1;            // the "first" half always counts when it touches
    const q = partnerOf(w, h, p, v);                   // the second half only counts if the first doesn't touch
    return q >= 0 && adj8(w, q, c) ? 0 : 1;
  }
  return 1; // Deep One, Herald
}

// ---------------------------------------------------------------- the board
// state per cell: 0 hidden, 1 revealed, 2 sealed, 3 released (a horror that got out)
const HIDDEN = 0, OPEN = 1, SEALED = 2, RELEASED = 3;

class Board {
  /**
   * specs: the horrors, [{ type, cells: [c] or [c, c2] }] (or plain cell numbers for Deep Ones).
   * seals: how many wards the player has. rangeOff: { cell: 0 or 1 } how a herald's blurred range sits around the truth.
   */
  constructor(w, h, specs, seals, start = -1, rangeOff = {}) {
    this.w = w; this.h = h; this.n = w * h; this.start = start; this.sealsMax = seals;
    this.nb = Array.from({ length: this.n }, (_, i) => neighbors(w, h, i));
    this.horrors = specs.map(sp => typeof sp === 'number' ? { type: 'deepone', cells: [sp] } : { type: sp.type, cells: sp.cells.slice() });
    this.horrorAt = new Int16Array(this.n).fill(-1);
    this.val = new Uint8Array(this.n);
    this.horrors.forEach((hr, k) => {
      hr.cells.forEach(c => { this.horrorAt[c] = k; });
      if (hr.type === 'shoggoth') {
        const [a, b] = hr.cells, dx = b % w - a % w, dy = ((b / w) | 0) - ((a / w) | 0);
        this.val[a] = dx === 1 ? V_SR : dx === -1 ? V_SL : dy === 1 ? V_SD : V_SU;
        this.val[b] = S_OPP[this.val[a]];
      } else this.val[hr.cells[0]] = VALUES_OF_TYPE[hr.type][0];
    });
    this.rangeOff = rangeOff;
    this.clue = new Int8Array(this.n);
    this.range = new Array(this.n).fill(null); // [lo, hi] for runes next to a Herald
    for (let i = 0; i < this.n; i++) {
      if (this.horrorAt[i] >= 0) { this.clue[i] = -1; continue; }
      let s = 0, herald = false;
      for (const j of this.nb[i]) { s += contrib(w, h, this.val[j], j, i); if (this.val[j] === V_HER) herald = true; }
      this.clue[i] = s;
      if (herald) { const lo = Math.max(0, s - (rangeOff[i] || 0)); this.range[i] = [lo, lo + 1]; }
    }
    this.state = new Uint8Array(this.n);
    this.anchor = new Uint8Array(this.n); // 1 where the player put a seal down
  }
  /** What the rune shows: "3" or "2–3". */
  label(i) { return this.range[i] ? this.range[i][0] + '–' + this.range[i][1] : String(this.clue[i]); }
  get sealsUsed() { let s = 0; for (let i = 0; i < this.n; i++) s += this.anchor[i]; return s; }
  get sealsLeft() { return this.sealsMax - this.sealsUsed; }
  get releasedHorrors() { return this.horrors.filter(hr => this.state[hr.cells[0]] === RELEASED).length; }
  get released() { return this.releasedHorrors; }
  /** The classic counter: horrors not yet accounted for by a seal or a release (can go negative with wrong seals). */
  get lurking() { return this.horrors.length - this.sealsUsed - this.releasedHorrors; }
  isHorror(i) { return this.horrorAt[i] >= 0; }
  horrorOf(i) { return this.horrorAt[i] >= 0 ? this.horrors[this.horrorAt[i]] : null; }
  /** The other tile of a shoggoth (or -1). */
  twin(i) { const hr = this.horrorOf(i); return hr && hr.cells.length > 1 ? hr.cells.find(c => c !== i) : -1; }
  typeCounts() { const m = {}; for (const hr of this.horrors) m[hr.type] = (m[hr.type] || 0) + 1; return m; }

  /**
   * Reveal a hidden cell. Returns null (nothing happens), { kind: 'release', cell, horror } or
   * { kind: 'open', cells: [[cell, ring], ...] } in flood order (ring = distance from the tapped cell).
   */
  reveal(i) {
    if (this.state[i] !== HIDDEN) return null;
    if (this.isHorror(i)) {
      const hr = this.horrorOf(i);
      hr.cells.forEach(c => { this.state[c] = RELEASED; this.anchor[c] = 0; });
      return { kind: 'release', cell: i, horror: hr };
    }
    const cells = [], q = [[i, 0]];
    this.state[i] = OPEN;
    while (q.length) {
      const [c, d] = q.shift();
      cells.push([c, d]);
      if (this.clue[c] !== 0 || this.range[c]) continue;
      for (const j of this.nb[c]) {
        if (this.state[j] !== HIDDEN || this.isHorror(j)) continue;
        this.state[j] = OPEN; q.push([j, d + 1]);
      }
    }
    return { kind: 'open', cells };
  }

  /** Put a seal on (or lift it off) a hidden cell. A seal on a Shoggoth binds both its tiles. Returns 'sealed', 'lifted', 'empty' or null. */
  toggleSeal(i) {
    if (this.state[i] === SEALED) {
      const t = this.twin(i), a = this.anchor[i] ? i : t;
      if (a < 0 || !this.anchor[a]) return null;
      this.anchor[a] = 0;
      this.state[a] = HIDDEN;
      const t2 = this.twin(a);
      if (t2 >= 0 && this.state[t2] === SEALED && !this.anchor[t2]) this.state[t2] = HIDDEN;
      return 'lifted';
    }
    if (this.state[i] !== HIDDEN) return null;
    if (this.sealsLeft <= 0) return 'empty';
    this.anchor[i] = 1; this.state[i] = SEALED;
    const t = this.twin(i);
    if (t >= 0 && this.state[t] === HIDDEN) this.state[t] = SEALED;
    return 'sealed';
  }

  /** Passed when every horror is sealed or released (revealing all safe cells is not enough). */
  isWon() { return this.horrors.every(hr => hr.cells.every(c => this.state[c] === SEALED || this.state[c] === RELEASED)); }

  /** After a win: open every remaining safe cell. Returns them in a ripple order from `from`. */
  openRest(from) {
    const fx = from % this.w, fy = (from / this.w) | 0, out = [];
    for (let i = 0; i < this.n; i++) {
      if (this.isHorror(i) || this.state[i] === OPEN) continue;
      this.state[i] = OPEN; this.anchor[i] = 0;
      out.push([i, Math.max(Math.abs(i % this.w - fx), Math.abs(((i / this.w) | 0) - fy))]);
    }
    return out;
  }
}

// ---------------------------------------------------------------- solver
// Plays the board the way a perfect, careful player would, using only what's visible: each rune (exact or a range),
// which horror types are on this board and how many, and the tiles already revealed. It never guesses.
// Every hidden tile has a set of things it could still be (nothing, Deep One, Great Old One, ...). For each group of
// tiles that share runes, it tries every arrangement that fits all the runes and keeps only what all of them agree
// on: a tile that is empty in every arrangement is safe; a tile that holds something in every one is a horror.
// A board is "no-guess" when this finds every horror starting from the safe start tile.
const Solver = {
  nodeLimit: 20000, // arrangements tried per window before giving up on it
  solve(board, start, types = null) {
    const { w, h, n, nb } = board;
    types = types || Object.keys(board.typeCounts());
    let allowed = 1; // bit 0 = nothing
    for (const t of types) for (const v of VALUES_OF_TYPE[t]) allowed |= 1 << v;
    const dom = new Uint16Array(n), revealed = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let d = allowed;
      for (const v of [5, 6, 7, 8]) if ((d >> v & 1) && partnerOf(w, h, i, v) < 0) d &= ~(1 << v);
      dom[i] = d;
    }
    const totalCells = board.horrors.reduce((s, hr) => s + hr.cells.length, 0);
    const stats = { passes: 0, nodes: 0 };
    const pop = d => { let c = 0; while (d) { c += d & 1; d >>= 1; } return c; };
    const single = d => d && !(d & (d - 1));
    const valOf = d => 31 - Math.clz32(d);
    const open = i => {
      if (revealed[i]) return;
      if (board.isHorror(i)) throw new Error('solver revealed a horror');
      const q = [i];
      revealed[i] = 1; dom[i] = 1;
      while (q.length) {
        const c = q.pop();
        if (!board.range[c]) for (const j of nb[c]) dom[j] &= ~(1 << V_HER); // an exact rune has no Herald beside it
        if (board.clue[c] !== 0 || board.range[c]) continue;
        // the game opens every safe neighbour of an exact 0; a tile it leaves shut is a Thing in the Angles on a diagonal
        for (const j of nb[c]) {
          if (revealed[j]) continue;
          if (board.isHorror(j)) { dom[j] &= ~1; continue; }
          revealed[j] = 1; dom[j] = 1; q.push(j);
        }
      }
    };
    // shoggoth halves need a matching half next door
    const arc = () => {
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < n; i++) {
          if (revealed[i]) continue;
          for (const v of [5, 6, 7, 8]) {
            if (!(dom[i] >> v & 1)) continue;
            const q = partnerOf(w, h, i, v);
            if (q < 0 || revealed[q] || !(dom[q] >> S_OPP[v] & 1)) { dom[i] &= ~(1 << v); changed = true; }
          }
          if (!dom[i]) throw new Error('solver: empty domain');
        }
      }
    };
    if (board.isHorror(start)) return { solved: false, stats };
    open(start);

    for (let pass = 0; pass < 400; pass++) {
      stats.passes++;
      arc();
      // safe tiles found last pass: open them
      let opened = false;
      for (let i = 0; i < n; i++) if (!revealed[i] && dom[i] === 1) { open(i); opened = true; }
      if (opened) continue;
      // the global count: once every horror tile is known, the rest is safe
      let knownCells = 0, unknown = [];
      for (let i = 0; i < n; i++) if (!revealed[i]) { if (dom[i] & 1) unknown.push(i); else knownCells++; }
      if (!unknown.length) break;
      if (knownCells === totalCells) { unknown.forEach(open); continue; }
      if (knownCells + unknown.length === totalCells) { unknown.forEach(i => { dom[i] &= ~1; }); continue; }

      // once every horror of a type is found, no other tile can be one
      const counts = board.typeCounts();
      let narrowed = false;
      for (const t of types) {
        const vs = VALUES_OF_TYPE[t];
        let known = 0;
        for (let i = 0; i < n; i++) if (!revealed[i] && single(dom[i]) && vs.includes(valOf(dom[i]))) known++;
        if (t === 'shoggoth') known /= 2;
        if (known < (counts[t] || 0)) continue;
        let mask = 0; for (const v of vs) mask |= 1 << v;
        for (let i = 0; i < n; i++) if (!revealed[i] && !single(dom[i]) && (dom[i] & mask)) { dom[i] &= ~mask; narrowed = true; }
      }
      if (narrowed) continue;

      // runes that still touch an uncertain tile, and those tiles
      const runes = [], uvars = [];
      for (let c = 0; c < n; c++) {
        if (!revealed[c] || board.clue[c] < 0) continue;
        const vs = nb[c].filter(j => !revealed[j] && !single(dom[j]));
        if (vs.length) { runes.push(c); uvars.push(vs); }
      }
      // reason like a careful player: one rune at a time, then pairs of runes that share tiles
      const tryWindow = (rs, vs) => {
        const res = this.enumerate(board, vs, rs, dom, revealed, stats);
        if (!res) return false;
        let ch = false;
        for (const [cell, mask] of res) if ((dom[cell] & mask) !== dom[cell]) { dom[cell] &= mask; ch = true; }
        return ch;
      };
      let progress = false;
      for (let k = 0; k < runes.length; k++) if (tryWindow([runes[k]], uvars[k])) progress = true;
      if (progress) continue;
      for (let a = 0; a < runes.length && !progress; a++) {
        for (let b = a + 1; b < runes.length; b++) {
          const ca = runes[a], cb = runes[b];
          if (Math.abs(ca % w - cb % w) > 2 || Math.abs(((ca / w) | 0) - ((cb / w) | 0)) > 2) continue;
          if (!uvars[a].some(v => uvars[b].includes(v))) continue;
          const vs = [...new Set([...uvars[a], ...uvars[b]])];
          if (tryWindow([ca, cb], vs)) { progress = true; break; }
        }
      }
      if (progress) continue;
      // last resort: a whole patch of linked runes at once (only small patches, as a sharp player might)
      const parent = runes.map((_, k) => k);
      const find = x => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
      const owner = new Map();
      uvars.forEach((vs, k) => vs.forEach(v => { if (owner.has(v)) parent[find(k)] = find(owner.get(v)); else owner.set(v, k); }));
      const patches = new Map();
      runes.forEach((_, k) => { const r = find(k); if (!patches.has(r)) patches.set(r, []); patches.get(r).push(k); });
      for (const ks of patches.values()) {
        if (ks.length < 3) continue;
        const vs = [...new Set(ks.flatMap(k => uvars[k]))];
        if (vs.length > CFG.patchMax) continue;
        if (tryWindow(ks.map(k => runes[k]), vs)) progress = true;
      }
      if (!progress) break;
    }
    // where it got stuck: uncertain tiles beside a rune, and uncertain tiles deeper in
    const edge = [], deep = [];
    for (let i = 0; i < n; i++) {
      if (revealed[i] || !(dom[i] & 1)) continue;
      (nb[i].some(j => revealed[j]) ? edge : deep).push(i);
    }
    return { solved: edge.length + deep.length === 0, stats, edge, deep };
  },

  /** Tries every arrangement of one group. Returns Map(cell -> mask of values seen in valid arrangements), or null. */
  enumerate(board, vars, runes, dom, revealed, stats) {
    const { w, h, nb } = board;
    const varSet = new Set(vars);
    // fixed part of each rune (tiles whose content is already certain) and bounds
    const R = runes.map(c => {
      let fixed = 0, herald = false;
      for (const j of nb[c]) {
        if (revealed[j] || varSet.has(j)) continue;
        const d = dom[j], v = 31 - Math.clz32(d);
        fixed += contrib(w, h, v, j, c); if (v === V_HER) herald = true;
      }
      const rg = board.range[c];
      return { c, lo: (rg ? rg[0] : board.clue[c]) - fixed, hi: (rg ? rg[1] : board.clue[c]) - fixed, needH: !!rg && !herald, sum: 0, vars: nb[c].filter(j => varSet.has(j)) };
    });
    const runesOf = new Map(vars.map(v => [v, []]));
    R.forEach((r, k) => r.vars.forEach(v => runesOf.get(v).push(k)));
    const order = vars.slice().sort((a, b) => runesOf.get(b).length - runesOf.get(a).length);
    const VALS = new Map(vars.map(v => { const out = []; for (let k = 0; k <= 8; k++) if (dom[v] >> k & 1) out.push(k); return [v, out]; }));
    const values = v => VALS.get(v);
    const MAXC = new Map();
    for (const v of vars) for (const k of runesOf.get(v)) MAXC.set(v * 64 + k, Math.max(...values(v).map(x => contrib(w, h, x, v, R[k].c))));
    const maxC = (v, k) => MAXC.get(v * 64 + k);
    const remMax = R.map((r, k) => r.vars.reduce((s, v) => s + maxC(v, k), 0));
    const hCount = R.map(() => 0), hLeft = R.map(r => r.vars.filter(v => dom[v] >> V_HER & 1).length);
    const val = new Map(), seen = new Map(vars.map(v => [v, 0]));
    const outside = new Map(); // tiles outside the group touched by shoggoth claims: cell -> mask seen
    let nodes = 0, found = 0, aborted = false;

    const check = () => {
      // shoggoth halves must pair up; halves pointing outside the group claim that tile
      const claim = new Map();
      for (const [p, v] of val) {
        if (!isS(v)) continue;
        const q = partnerOf(w, h, p, v);
        if (varSet.has(q)) { if (val.get(q) !== S_OPP[v]) return false; }
        else {
          if (!(dom[q] >> S_OPP[v] & 1)) return false;
          if (claim.has(q) && claim.get(q) !== S_OPP[v]) return false;
          claim.set(q, S_OPP[v]);
        }
      }
      // tiles just outside: what can they still be, given this arrangement?
      const touched = new Map();
      for (const p of vars) for (const v of [5, 6, 7, 8]) {
        const q = partnerOf(w, h, p, v);
        if (q < 0 || varSet.has(q) || revealed[q] || touched.has(q)) continue;
        let m;
        if (claim.has(q)) m = 1 << claim.get(q);
        else {
          m = dom[q];
          for (const u of [5, 6, 7, 8]) { // q can't be half a shoggoth whose other half is a group tile that isn't its match
            if (!(m >> u & 1)) continue;
            const r = partnerOf(w, h, q, u);
            if (varSet.has(r) && val.get(r) !== S_OPP[u]) m &= ~(1 << u);
          }
        }
        if (!m) return false;
        touched.set(q, m);
      }
      for (const [q, m] of touched) outside.set(q, (outside.get(q) || 0) | m);
      return true;
    };

    const go = idx => {
      if (aborted) return;
      if (++nodes > Solver.nodeLimit) { aborted = true; return; }
      if (idx === order.length) {
        if (!check()) return;
        found++;
        for (const [p, v] of val) seen.set(p, seen.get(p) | (1 << v));
        return;
      }
      const p = order[idx], rs = runesOf.get(p);
      for (const v of values(p)) {
        // quick shoggoth consistency with tiles already placed
        if (isS(v)) { const q = partnerOf(w, h, p, v); if (val.has(q) && val.get(q) !== S_OPP[v]) continue; }
        let bad = false;
        for (const [q, u] of val) if (isS(u) && partnerOf(w, h, q, u) === p && v !== S_OPP[u]) { bad = true; break; }
        if (bad) continue;
        let ok = true;
        for (const k of rs) {
          const r = R[k], c = contrib(w, h, v, p, r.c), m = maxC(p, k);
          r.sum += c; remMax[k] -= m;
          if (dom[p] >> V_HER & 1) hLeft[k]--;
          if (v === V_HER) hCount[k]++;
          if (r.sum > r.hi || r.sum + remMax[k] < r.lo || (r.needH && !hCount[k] && !hLeft[k])) ok = false;
        }
        if (ok) { val.set(p, v); go(idx + 1); val.delete(p); }
        for (const k of rs) {
          const r = R[k];
          r.sum -= contrib(w, h, v, p, r.c); remMax[k] += maxC(p, k);
          if (dom[p] >> V_HER & 1) hLeft[k]++;
          if (v === V_HER) hCount[k]--;
        }
        if (aborted) return;
      }
    };
    go(0);
    stats.nodes += nodes;
    if (aborted || !found) return null;
    const res = new Map(seen);
    for (const [q, m] of outside) res.set(q, m);
    return res;
  },
};

// ---------------------------------------------------------------- generator
// Random boards, kept only when the solver clears them from the start tile without guessing.
// The start tile and its neighbours are always empty, so the first reveal opens a little clearing.
function placeHorrors(w, h, mix, rng) {
  const n = w * h;
  const sx = w > 4 ? 1 + Math.floor(rng() * (w - 2)) : Math.floor(rng() * w);
  const sy = h > 4 ? 1 + Math.floor(rng() * (h - 2)) : Math.floor(rng() * h);
  const start = sy * w + sx;
  const used = new Uint8Array(n);
  used[start] = 1; neighbors(w, h, start).forEach(j => { used[j] = 1; });
  const free = () => { const f = []; for (let i = 0; i < n; i++) if (!used[i]) f.push(i); return f; };
  const specs = [];
  for (let k = 0; k < (mix.shoggoth || 0); k++) { // shoggoths first: they need two tiles
    for (let t = 0; t < 200; t++) {
      const f = free(), a = f[Math.floor(rng() * f.length)], v = 5 + Math.floor(rng() * 4), b = partnerOf(w, h, a, v);
      if (b < 0 || used[b]) continue;
      used[a] = used[b] = 1; specs.push({ type: 'shoggoth', cells: [a, b] }); break;
    }
  }
  for (const type of ['goo', 'angles', 'herald', 'deepone']) {
    for (let k = 0; k < (mix[type] || 0); k++) {
      const f = free(); if (!f.length) break;
      const a = f[Math.floor(rng() * f.length)];
      used[a] = 1; specs.push({ type, cells: [a] });
    }
  }
  return { specs, start };
}
function generateBoard(w, h, mix, seals, seed, attempts = CFG.genAttempts, deadline = Infinity) {
  if (typeof mix === 'number') mix = { deepone: mix };
  const rng = mulberry32(seed);
  const types = Object.keys(mix).filter(t => mix[t] > 0);
  const n = w * h;
  const build = (specs, start, rangeOff) => {
    const b = new Board(w, h, specs, seals, start, rangeOff);
    const used = {}; for (let i = 0; i < n; i++) if (b.range[i]) used[i] = rangeOff[i];
    b.rangeOff = used;
    return b;
  };
  let last = null, solves = 0;
  for (let a = 1; a <= attempts; a++) {
    if (Date.now() > deadline && last) break; // out of time: hand back the last board, unverified
    const { specs, start } = placeHorrors(w, h, mix, rng);
    const rangeOff = {};
    for (let i = 0; i < n; i++) rangeOff[i] = rng() < 0.5 ? 0 : 1;
    const startZone = new Set([start, ...neighbors(w, h, start)]);
    // solve; when stuck, move a horror that's causing the doubt somewhere else and try again.
    // A move is kept only if it leaves fewer tiles in doubt (hill-climbing), otherwise it's undone.
    let best = Infinity, saved = null;
    for (let fix = 0; fix <= CFG.genRepairs; fix++) {
      const b = build(specs, start, rangeOff);
      last = b;
      const r = Solver.solve(b, start, types);
      solves++;
      if (Date.now() > deadline) break;
      if (r.solved) { b.verified = true; b.attempts = a; b.solves = solves; b.stats = r.stats; return b; }
      const doubt = r.edge.length + r.deep.length;
      if (doubt <= best) { best = doubt; saved = specs.map(sp => sp.cells.slice()); }
      else { specs.forEach((sp, k) => { sp.cells = saved[k].slice(); }); }
      const cur = doubt <= best ? r : null;
      const b2 = cur ? b : build(specs, start, rangeOff);
      const r2 = cur || Solver.solve(b2, start, types);
      const culprits = r2.edge.filter(c => b2.isHorror(c));
      if (!culprits.length) break;
      const taken = new Set(); specs.forEach(sp => sp.cells.forEach(c => taken.add(c)));
      const edgeSet = new Set(r2.edge);
      let spots = r2.deep.filter(c => !taken.has(c) && !startZone.has(c));
      if (!spots.length || rng() < 0.3) spots = [];
      if (!spots.length) for (let i = 0; i < n; i++) if (!taken.has(i) && !startZone.has(i) && !edgeSet.has(i)) spots.push(i);
      if (!spots.length) break;
      const k = b2.horrorAt[culprits[Math.floor(rng() * culprits.length)]], sp = specs[k];
      if (sp.type === 'shoggoth') {
        const pairs = [];
        for (const c of spots) for (const v of [6, 7]) { const q = partnerOf(w, h, c, v); if (q >= 0 && !taken.has(q) && !startZone.has(q)) pairs.push([c, q]); }
        if (!pairs.length) continue;
        sp.cells = pairs[Math.floor(rng() * pairs.length)];
      } else sp.cells = [spots[Math.floor(rng() * spots.length)]];
    }
  }
  last.verified = false; last.attempts = attempts; last.solves = solves;
  return last;
}

// ---------------------------------------------------------------- seeds
// Campaign boards are made ahead of time by tools/make-seeds.js (seeds.js) and dealt with one of 8 rotations/mirrors.
/** A board as plain data: { s: size, st: start, hz: [[type, cell, cell2?]...], ro: { cell: 0|1 } }. */
function boardToSeed(b) {
  return { s: b.w, st: b.start, hz: b.horrors.map(hr => [hr.type, ...hr.cells]), ro: b.rangeOff };
}
function boardFromSeed(sd, seals, sym = 0) {
  const N = sd.s;
  const tf = c => { // one of the 8 symmetries of a square
    let x = c % N, y = (c / N) | 0;
    if (sym & 4) [x, y] = [y, x];
    if (sym & 1) x = N - 1 - x;
    if (sym & 2) y = N - 1 - y;
    return y * N + x;
  };
  const specs = sd.hz.map(([type, ...cells]) => ({ type, cells: cells.map(tf) }));
  const ro = {}; for (const k in sd.ro) ro[tf(+k)] = sd.ro[k];
  return new Board(N, N, specs, seals, tf(sd.st), ro);
}

// ---------------------------------------------------------------- campaign run
/** One attempt at a campaign level: the board, sanity left, and what happened. */
class Run {
  constructor(levelNo, seed = newSeed(), lv = null) {
    this.lv = lv || LEVELS[levelNo - 1];
    this.seed = seed;
    const pool = !this.lv.practice && typeof SEEDS !== 'undefined' && SEEDS[levelNo];
    const rng = mulberry32(seed);
    const w = this.lv.w || this.lv.size, h = this.lv.h || this.lv.size, mix = this.lv.mix || mixFor(this.lv);
    if (pool && pool.length) this.board = boardFromSeed(pool[Math.floor(rng() * pool.length)], sealsFor(this.lv), Math.floor(rng() * 8));
    else if (this.lv.free && !this.lv.noGuess) { // Free Mode without the no-guess promise: any random board
      const { specs, start } = placeHorrors(w, h, mix, rng);
      const ro = {}; for (let i = 0; i < w * h; i++) ro[i] = rng() < 0.5 ? 0 : 1;
      this.board = new Board(w, h, specs, sealsFor(this.lv), start, ro);
      this.board.verified = false;
    } else this.board = generateBoard(w, h, mix, sealsFor(this.lv), seed, CFG.genAttempts, this.lv.free ? Date.now() + CFG.freeGenMs : Infinity);
    this.sanity = this.lv.sanity;
    this.result = null; // null while playing, 'won' or 'lost'
    this.sacrifice = false;
  }
  /**
   * Reveal a cell. Releases cost sanity and are written to the save straight away (no dodging by quitting).
   * The one exception: a release that finishes the level (the forced sacrifice on levels 16-20) is the price
   * of the seal, not a mistake, so it costs no sanity. It still counts toward the ending.
   */
  reveal(i) {
    if (this.result) return null;
    const r = this.board.reveal(i);
    if (!r) return null;
    if (r.kind === 'release') {
      if (!this.lv.practice && !this.lv.free) recordRelease(r.horror.type); // practice and Free Mode releases are forgotten
      const done = this.board.isWon();
      if (done && this.lv.seals === 'minus1' && this.board.sealsLeft <= 0) { this.result = 'won'; this.sacrifice = true; }
      else {
        this.sanity--;
        if (this.sanity <= 0) this.result = 'lost';
        else if (done) this.result = 'won';
      }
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
  scares: 'full',      // jump scares: 'full', 'mild' or 'off'
  music: true,         // background music
  track: 'auto',       // 'auto' = each place's own track, or a chosen track id
  tracks: ['tide'],    // music earned so far (kept through a reset)
  freeWins: 0,         // Free Mode boards won (some music is earned this way)
  journalSeen: 0,      // the furthest level whose journal entry has been read (kept through a reset)
  freeLast: null,      // last Free Mode settings
  flash: true,         // screen flashes and shakes
});
const SAVE = (() => {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(CFG.saveKey)) || {}; } catch (e) { d = {}; }
  const out = Object.assign(SAVE_DEFAULT(), d);
  out.journalSeen = Math.max(out.journalSeen || 0, out.complete ? LEVELS.length : (out.maxLevel || 1));
  return out;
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
  const keep = { endingsSeen: SAVE.endingsSeen, sound: SAVE.sound, vibe: SAVE.vibe, scares: SAVE.scares, flash: SAVE.flash, journalSeen: SAVE.journalSeen, freeLast: SAVE.freeLast,
    music: SAVE.music, track: SAVE.track, tracks: SAVE.tracks, freeWins: SAVE.freeWins };
  Object.assign(SAVE, SAVE_DEFAULT(), keep);
  saveNow();
}
const hasProgress = () => SAVE.level > 1 || SAVE.released > 0 || SAVE.complete;
/** The campaign is over: remember the ending (the gallery survives a reset). */
function endingSeen(id) { if (!SAVE.endingsSeen.includes(id)) SAVE.endingsSeen.push(id); SAVE.complete = true; saveNow(); }

if (typeof module !== 'undefined') {
  if (typeof SEEDS === 'undefined') { try { global.SEEDS = require('./seeds.js'); } catch (e) { global.SEEDS = {}; } }
  module.exports = { freeReached, freeOpen, freeTypeOpen, freePlaceOpen, FREE_PRESETS, FREE_DEFAULT, freeHorrors, freeMix, freeLevel, freeBackdrop, freeSummary, freeMaxHorrors, PRACTICE, ENDINGS, endingFor, endingSeen, HORROR_TYPES, TYPE_IDS, MIX, mixFor, newTypeAt, contrib, partnerOf, boardToSeed, boardFromSeed, placeHorrors, V_NONE, V_DEEP, V_GOO, V_ANG, V_HER, CFG, LEVELS, JOURNAL, STORY_INTRO, BACKDROPS, HORROR_TYPES, ROMAN, sealsFor, mulberry32, neighbors, Board, Solver, generateBoard, Run,
    HIDDEN, OPEN, SEALED, RELEASED, SAVE, saveNow, recordRelease, levelPassed, resetCampaign, hasProgress };
}
