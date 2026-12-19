'use strict';
// Gods of the Reels: everything you see, plus input and the main loop.
// Layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).
// The whole machine on one screen: 5 x 3 reels, each a 3 x 4 patch of a 15 x 12 match-3 board.
// Step 3: the slot layer (full spins, mini re-spins, paylines, locks, wild reels, free spins). Game loop comes next.

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

// The stylish look (same family as Kingsroad Academy): one tall condensed face, Oswald, for every word.
// Each table has ONE strong colour, used with black and white only; boxes and buttons lean (parallelograms),
// headings tilt, and big words get a black outline and a hard shadow in the table's colour.
const F_TITLE = '"Oswald", "Roboto Condensed", "Nunito", sans-serif';
const F_UI = F_TITLE;
const F_LOGO = F_TITLE;
const UI_INK = '#0b0b0d', UI_WHITE = '#ffffff';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIO = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${clamp(a, 0, 1)})`;
};

// ================================================================== the three tables (machines)
// Same rules everywhere; each table has its own symbols, colours, scenery, words and music. Olympus opens when you
// score 20,000 at the Temple of Ra, Asgard when you score 30,000 on Mount Olympus (the rules are in game.js: UNLOCKS).
const THEMES = {
  egypt: {
    id: 'egypt',   // saves (best score, game in progress) are kept per machine under this id
    name: 'EGYPT', table: 'TEMPLE OF RA', sub: 'EGYPT · 5×3 REELS · 10 LINES',
    preview: [[6, 2, 7, 2, 5], [3, 7, 8, 7, 4], [1, 4, 6, 3, 0]],
    // per symbol: [base, light, dark]
    sym: [
      ['#22b573', '#9af5c4', '#08402a'], // 0 scarab
      ['#22c4e0', '#c0f6ff', '#08465a'], // 1 ankh
      ['#3a66f0', '#a8c0ff', '#0c1a5a'], // 2 eye of Horus
      ['#9450e8', '#dcbcff', '#2a0c55'], // 3 cat statue
      ['#f08a24', '#ffd8a4', '#6a2e06'], // 4 pyramid
      ['#ffc928', '#fff4b8', '#7a5000'], // 5 pharaoh mask
      ['#e4eaf8', '#ffffff', '#3a4a7a'], // 6 sacred lotus
      ['#ff4a1e', '#fff2a0', '#6a0e00'], // 7 WILD: Ra sun disk
      ['#e02a6a', '#ffb6d4', '#56062a'], // 8 SCATTER: sarcophagus
    ],
    symNames: ['Scarab', 'Ankh', 'Eye of Horus', 'Cat Statue', 'Pyramid', 'Pharaoh Mask', 'Sacred Lotus', 'Ra Sun Disk (WILD)', 'Sarcophagus (SCATTER)'],
    wildWord: 'a Ra sun disk', scatterWord: 'sarcophagus', jackpot: 'TREASURE OF RA', column: 'RISING SUN!',
    twist: ['TABLE TWIST: THE CURSED SARCOPHAGUS', 'A sarcophagus with no free spins is SEALED and stays put.', 'Match in its reel 3× to break the seals: a prize inside!'],
    // the welcome screen's longer explanation of the twist (shown when you start a game at this table)
    intro: { name: 'THE CURSED SARCOPHAGUS', art: 'sarcophagus', lines: [
      'A sarcophagus that lands without free spins',
      'is SEALED and stays on its reel, spin after spin.',
      'Match inside its reel 3 times to break the seals.',
      'It bursts open: points, a special or +1 SPIN!'] },
    sky: ['#05051a', '#141040', '#3a1a50', '#8a3a3a', '#e08a3a'], hill: '#2a1020', ground: '#1a0816', scenery: 'pyramids',
    dawn: ['#2a0a40', '#a02a40', '#ff8a2a', '#ffd070'], burst: '#ffb020',
    board: ['#050c26', '#14317a', '#1a3f92'], band: ['#3a1a08', '#7a2a10', '#3a1a08'], gem: '#1d3aa8',
    card: ['#1e3a86', '#0a1236', '#160a2a'], tile: ['#0a1440', '#22408e'],
  },
  olympus: {
    id: 'olympus', name: 'OLYMPUS', table: 'MOUNT OLYMPUS', sub: 'GREECE · 5×3 REELS · 10 LINES',
    preview: [[5, 1, 7, 1, 6], [2, 7, 8, 7, 4], [0, 3, 6, 4, 5]],
    sym: [
      ['#5fae3a', '#d4f5a0', '#1c3e0c'], // 0 olive branch
      ['#2ac8c0', '#c4fff8', '#0a4a48'], // 1 lyre
      ['#4a78e8', '#bcd0ff', '#10205a'], // 2 owl
      ['#b05ae0', '#ecc8ff', '#3a0e5a'], // 3 amphora
      ['#e07a30', '#ffd0a0', '#5a2408'], // 4 bronze helmet
      ['#ffcc30', '#fff6c0', '#7a5200'], // 5 golden laurel
      ['#eef0f8', '#ffffff', '#5a6488'], // 6 marble column
      ['#ffe23a', '#ffffff', '#6a4a00'], // 7 WILD: lightning bolt
      ['#e0304a', '#ffb8c4', '#5a0618'], // 8 SCATTER: pomegranate
    ],
    symNames: ['Olive Branch', 'Lyre', 'Owl', 'Amphora', 'Bronze Helmet', 'Golden Laurel', 'Marble Column', 'Lightning Bolt (WILD)', 'Pomegranate (SCATTER)'],
    wildWord: 'a lightning bolt', scatterWord: 'pomegranate', jackpot: 'GIFTS OF OLYMPUS', column: 'THUNDERSTRIKE!',
    twist: ['TABLE TWIST: GODS\' FAVOUR', 'Before every spin, pick a god to bless it:', 'ZEUS 2 WILD reels · POSEIDON a tide of one symbol · ATHENA +2 moves'],
    intro: { name: 'GODS\' FAVOUR', art: 'favour', lines: [
      'Before every spin, choose a god to bless it:',
      'ZEUS: thunderbolts turn 2 reels WILD.',
      'POSEIDON: the board floods with one symbol.',
      'ATHENA: wisdom gives you +2 MOVES. Choose well!'] },
    sky: ['#0a1440', '#2a3a8a', '#7a5ab0', '#e08ab0', '#ffd0a0'], hill: '#2a2050', ground: '#181030', scenery: 'temple',
    dawn: ['#101a5a', '#4a3aa0', '#a070e0', '#f0e0ff'], burst: '#fff07a',
    board: ['#140a30', '#3a2a7a', '#4a3a92'], band: ['#0a1a4a', '#1e3a8a', '#0a1a4a'], gem: '#e8e8ff',
    card: ['#3a2a86', '#140a40', '#0a0a2a'], tile: ['#1a1040', '#4a3a9a'],
  },
  asgard: {
    id: 'asgard', name: 'ASGARD', table: 'HALLS OF ASGARD', sub: 'NORTHLANDS · 5×3 REELS · 10 LINES',
    preview: [[6, 1, 7, 1, 5], [3, 7, 8, 7, 4], [0, 2, 6, 4, 5]],
    sym: [
      ['#4aa070', '#bff0d0', '#123a24'], // 0 rune stone
      ['#40d0f0', '#e0fbff', '#0a4a60'], // 1 frost crystal
      ['#5a64e0', '#c0c6ff', '#12164a'], // 2 raven
      ['#a050d0', '#e4c0ff', '#34105a'], // 3 battle axe
      ['#d0702a', '#ffcc98', '#4a1e06'], // 4 round shield
      ['#f0c030', '#fff2b0', '#6a4a00'], // 5 winged helm
      ['#dce6f0', '#ffffff', '#4a5a70'], // 6 longship
      ['#7ac8ff', '#ffffff', '#102a5a'], // 7 WILD: storm hammer
      ['#e040a0', '#ffc0e8', '#500a3a'], // 8 SCATTER: Bifrost gem
    ],
    symNames: ['Rune Stone', 'Frost Crystal', 'Raven', 'Battle Axe', 'Round Shield', 'Winged Helm', 'Longship', 'Storm Hammer (WILD)', 'Bifrost Gem (SCATTER)'],
    wildWord: 'a storm hammer', scatterWord: 'Bifrost gem', jackpot: 'HOARD OF THE ALLFATHER', column: 'THUNDER ROLLS!',
    twist: ['TABLE TWIST: FROZEN REELS', 'Frost freezes a reel: its ICE PRIZE grows every move, ×2 every spin.', 'Match touching it 3× to crack the ice and SHATTER it: the prize pays!'],
    intro: { name: 'FROZEN REELS', art: 'frozen', lines: [
      'Frost can freeze a reel as it lands. Its ICE PRIZE',
      'grows with every move and DOUBLES every spin.',
      'Each match touching it cracks the ice: 3 shatter it.',
      'Smash it now, or let it grow? Leftover ice melts!'] },
    sky: ['#020812', '#06203a', '#0a4a5a', '#1a6a6a', '#2a3a5a'], hill: '#0e2030', ground: '#081420', scenery: 'mountains',
    dawn: ['#020a1a', '#0a3a5a', '#20a0a0', '#a0ffe0'], burst: '#7affe0',
    board: ['#04141c', '#0e3a4a', '#16506a'], band: ['#1a1a24', '#3a3a4a', '#1a1a24'], gem: '#40d0f0',
    card: ['#0e4a5a', '#06202e', '#0a0a1a'], tile: ['#06202a', '#1a5a6a'],
  },
  china: {
    id: 'china', name: 'CHINA', table: 'PALACE OF FOUR KINGS', sub: 'CHINA · 5×3 REELS · 10 LINES',
    preview: [[5, 2, 7, 3, 5], [4, 7, 8, 7, 5], [0, 1, 6, 4, 2]],
    sym: [
      ['#30b870', '#c0ffd8', '#0a4024'], // 0 jade disc
      ['#20b8c8', '#c8faff', '#06404a'], // 1 taiji
      ['#3a6ae0', '#b8ccff', '#0c1a52'], // 2 pipa (the King of the East)
      ['#a04ad8', '#e4c4ff', '#34105a'], // 3 pearl umbrella (the King of the North)
      ['#ff5a2a', '#ffc8a8', '#6a1404'], // 4 red lantern
      ['#ffc020', '#fff4b0', '#7a4a00'], // 5 a Heavenly King
      ['#eef2f8', '#ffffff', '#4a5a7a'], // 6 white crane
      ['#e8282a', '#ffd070', '#5a0404'], // 7 WILD: the dragon
      ['#ff3a7a', '#ffc0d8', '#5a0420'], // 8 SCATTER: lucky coins
    ],
    symNames: ['Jade Disc', 'Taiji', 'Pipa', 'Pearl Umbrella', 'Red Lantern', 'Heavenly King', 'White Crane', 'Golden Dragon (WILD)', 'Lucky Coins (SCATTER)'],
    wildWord: 'a dragon', scatterWord: 'lucky coin', jackpot: 'FORTUNE OF THE FOUR KINGS', column: 'DRAGON RISES!',
    twist: ['TABLE TWIST: THE FOUR KINGS', 'A Heavenly King landing on a corner reel takes his THRONE: that reel holds him.', 'Fill all 4 thrones: FOUR KINGS AWAKEN! +8,888 and 2 FREE SPINS.'],
    intro: { name: 'THE FOUR KINGS', art: 'kings', lines: [
      'A Heavenly King guards each corner reel.',
      'Land him on his corner and he takes his THRONE:',
      'that reel holds its King through every spin.',
      'Fill all 4 thrones: +8,888 and 2 FREE SPINS!'] },
    sky: ['#12020a', '#3a0814', '#7a1420', '#c04a20', '#ffb040'], hill: '#2a0810', ground: '#14040a', scenery: 'pagoda',
    dawn: ['#2a0410', '#8a1020', '#ff6a20', '#ffe080'], burst: '#ffd040',
    board: ['#200406', '#5a0a10', '#7a1418'], band: ['#3a2a04', '#0a5a30', '#3a2a04'], gem: '#30c870',
    card: ['#7a1018', '#3a040a', '#1a0206'], tile: ['#2a0408', '#6a1018'],
  },
  japan: {
    id: 'japan', name: 'JAPAN', table: 'SAKURA SHRINE', sub: 'JAPAN · 5×3 REELS · 10 LINES',
    preview: [[6, 3, 7, 3, 6], [5, 7, 8, 7, 4], [0, 1, 2, 5, 6]],
    sym: [
      ['#4ab048', '#c8f5b0', '#123a10'], // 0 bamboo
      ['#3ac0e0', '#d0f6ff', '#0a4a5a'], // 1 paper crane
      ['#4a5ae8', '#c0c8ff', '#10164a'], // 2 folding fan
      ['#a050e0', '#e8c8ff', '#34105a'], // 3 kitsune mask
      ['#f07a20', '#ffd4a0', '#5a2404'], // 4 koi
      ['#d8203a', '#ffa8b4', '#4a0410'], // 5 Oni mask
      ['#ffb8d0', '#fff0f6', '#8a3058'], // 6 sakura blossom
      ['#ff4a1a', '#ffe0a0', '#5a0e00'], // 7 WILD: torii gate
      ['#e040b0', '#ffc4ec', '#4a0a3a'], // 8 SCATTER: shrine bell
    ],
    symNames: ['Bamboo', 'Paper Crane', 'Folding Fan', 'Kitsune Mask', 'Koi', 'Oni Mask', 'Sakura Blossom', 'Torii Gate (WILD)', 'Shrine Bell (SCATTER)'],
    wildWord: 'a torii gate', scatterWord: 'shrine bell', jackpot: 'BLESSING OF THE KAMI', column: 'SAKURA STORM!',
    twist: ['TABLE TWIST: THE BLOSSOM TREE', 'Every sakura blossom you clear makes the tree beside the SPIN button grow.', 'FULL BLOOM: a PETAL STORM pays 2,500 (more each bloom) and drops 3 specials on blossoms!'],
    intro: { name: 'THE BLOSSOM TREE', art: 'tree', lines: [
      'A sakura tree grows beside the machine.',
      'Every sakura blossom you clear feeds it.',
      'In FULL BLOOM a PETAL STORM sweeps the board:',
      'points, and specials dropped on blossoms!'] },
    sky: ['#140a24', '#3a1a4a', '#8a3a6a', '#e07a9a', '#ffc8c0'], hill: '#2a1430', ground: '#160a1c', scenery: 'shrine',
    dawn: ['#2a0a30', '#a03a7a', '#ff8ab0', '#fff0f4'], burst: '#ffb8d8',
    board: ['#14061a', '#3a1440', '#4e1c54'], band: ['#1a0a0a', '#a02010', '#1a0a0a'], gem: '#ffb8d0',
    card: ['#6a2058', '#2a0a2a', '#140612'], tile: ['#24082a', '#5a205e'],
  },
  // ATLANTIS: the secret table. Hidden (not even a locked card) until your best is 100,000 on every other table.
  atlantis: {
    id: 'atlantis', name: 'ATLANTIS', table: 'ATLANTIS', sub: 'THE LOST CITY · 5×3 REELS · 10 LINES',
    preview: [[6, 3, 7, 3, 6], [5, 7, 8, 7, 4], [0, 1, 2, 5, 6]],
    sym: [
      ['#ff7a6a', '#ffd8d0', '#5a1a14'], // 0 scallop shell
      ['#28d0a0', '#c8fff0', '#08443a'], // 1 seahorse
      ['#a850e8', '#ecc8ff', '#38105a'], // 2 starfish
      ['#4aa0ff', '#d6eaff', '#0a2a5a'], // 3 jellyfish
      ['#f0c080', '#fff4e0', '#5a3410'], // 4 nautilus shell
      ['#ffc928', '#fff4b8', '#7a5000'], // 5 the Sea King's crown
      ['#30e8ff', '#e8fdff', '#06485a'], // 6 orichalcum crystal
      ['#ffd84a', '#fff8c8', '#6a4a00'], // 7 WILD: the trident of Atlantis
      ['#d8d0ff', '#ffffff', '#4a3a8a'], // 8 SCATTER: moon pearl
    ],
    symNames: ['Scallop Shell', 'Seahorse', 'Starfish', 'Jellyfish', 'Nautilus Shell', 'Sea King\'s Crown', 'Orichalcum Crystal', 'Trident (WILD)', 'Moon Pearl (SCATTER)'],
    wildWord: 'a trident', scatterWord: 'moon pearl', jackpot: 'TREASURE OF THE DEEP', column: 'TIDAL SURGE!',
    twist: ['TABLE TWIST: THE KRAKEN\'S GRIP', 'A tentacle can grab a reel as the spin lands: that reel can\'t pay.', 'Match touching it 3× to DRIVE IT OFF: a prize, and the reel pays again!'],
    intro: { name: 'THE KRAKEN\'S GRIP', art: 'kraken', lines: [
      'As the reels land, the Kraken may grab one.',
      'A GRIPPED reel can\'t pay: it breaks every line.',
      'Each match touching it beats the tentacle back.',
      '3 hits DRIVE IT OFF: a prize, and the win is yours!'] },
    sky: ['#020814', '#04203a', '#06506a', '#0a8a9a', '#a0fff0'], hill: '#04223a', ground: '#020e1c', scenery: 'atlantis',
    dawn: ['#010616', '#05305a', '#0a8aa0', '#c0fff4'], burst: '#40f0e0',
    board: ['#021020', '#06304a', '#0a4060'], band: ['#00101a', '#0a8090', '#00101a'], gem: '#40f0e0',
    card: ['#0a5a7a', '#04243a', '#02121e'], tile: ['#04202e', '#0a4a6a'],
  },
};
const TABLE_ORDER = ['egypt', 'olympus', 'asgard', 'china', 'japan', 'atlantis'];
// the stylish look: each table's one colour (main), the same hue darker (deep), and the ink to write on it (on)
const TABLE_COLOURS = {
  egypt: ['#ffc21a', '#c27a00', UI_INK], olympus: ['#8f5cff', '#4b1fb8', UI_WHITE], asgard: ['#27c6ff', '#0a6a9e', UI_INK],
  china: ['#ff2a3c', '#a3001a', UI_WHITE], japan: ['#ff4f9e', '#b0115f', UI_WHITE], atlantis: ['#12d6ae', '#037a62', UI_INK],
};
for (const id in TABLE_COLOURS) { const [m, d, o] = TABLE_COLOURS[id]; Object.assign(THEMES[id], { main: m, deep: d, on: o }); }
let THEME = THEMES.egypt;

// ================================================================== state
const S = {
  game: null, now: 0,
  ph: null, phT: 0, queue: [],          // animation phases being played
  disp: 0,                               // the rolling score on screen
  sel: -1, drag: null, lastAct: 0, hint: null,
  particles: [], floaters: [], fx: [], banner: null, chainText: null,
  shake: 0, hype: 0, reelFx: new Array(NREELS).fill(-10), hitFx: new Array(NREELS).fill(-10),
  splash: null,                          // a line win's big picture { sym, count, lines, pay, t0, dur }
  big: null, bigThen: null,              // the BIG WIN / REEL FRENZY takeover { r, t0, dur }
  jp: { val: 0, target: 1 }, jpFx: -10,  // the Treasure of Ra as shown (catches up as specials fly into it)
  flyers: [],                            // specials flying into the Treasure of Ra
  jpShow: null,                          // the jackpot opening { ph, t0, bolts }
  moveRespins: 0, frenzyUntil: 0, coinT: 0,
  build: null,                           // lines building up as a spin's reels land { runs: [{line, n}], upto }
  buttons: [], pressed: null,
  // the slot layer, as shown on screen
  rv: null,                              // what each reel shows (engine snapshot, updated as phases play)
  spinA: [],                             // per reel: a spin animation in progress { t0, dur, from, to, mini }
  meterShown: new Array(NREELS).fill(0), // meters fill smoothly
  pipFx: new Array(NREELS).fill(-10), lockFx: new Array(NREELS).fill(-10), sealFx: new Array(NREELS).fill(-10),
  iceFx: new Array(NREELS).fill(-10), iceGrowFx: new Array(NREELS).fill(-10), throneFx: new Array(NREELS).fill(-10), gripFx: new Array(NREELS).fill(-10), lashFx: new Array(NREELS).fill(-10), kingsWake: null, tree: null, treeFx: -10, storm: null, bolts: [], tideHit: {}, flash: 0, favFx: null, favShow: null, lastGod: null, // Gods' Favour (Mount Olympus)
  winShow: null,                         // payline wins being celebrated { wins, t0, points }
  timers: [],                            // things to do a little later { at, fn }
  overlay: null,                         // null | 'pays' | 'over'
  view: 'board',                         // the game's VIEW switch: 'board' (match-3 pieces) or 'reels' (just the slot reels)
  runGiftCells: [], sun: null,           // specials dropped by the free spin run so far (shown on the reels); RISING SUN show
  // the game loop, as shown on screen (catches up with the engine when the move's animation settles)
  hud: { moves: 0, spins: 0, meter: 0 }, meterDisp: 0, meterFx: -10, movesFx: -10, spinsFx: -10,
  confirm: null,                         // { id, t0 }: tap SPIN / NEW GAME again to confirm
  promptFx: -10, overT0: 0, overInfo: null,
};
function later(sec, fn) { S.timers.push({ at: S.now + sec, fn }); }

// ================================================================== layout
const L = { W: 1, H: 1, u: 1, dpr: 1, top: 0, cs: 18, bx: 0, by: 0, bw: 0, bh: 0 };
const Y = v => L.top + v * L.u;
let BG = null, CAB = null, BOARDBG = null, FRAMES = null, SPR = null, BULB = null;

function cssInset(name) { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0; }
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = document.body.clientWidth || window.innerWidth, h = document.body.clientHeight || window.innerHeight;
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  L.dpr = dpr; L.W = cv.width; L.H = cv.height;
  const st = cssInset('--sat') * dpr, sb = cssInset('--sab') * dpr, avail = L.H - st - sb;
  L.u = Math.min(L.W / 360, avail / 740);
  L.top = st + Math.max(0, (avail - 740 * L.u) / 2);
  L.cs = Math.floor(32.4 * L.u); // 10 cells across 324 units
  L.bw = L.cs * W; L.bh = L.cs * H;
  L.bx = Math.round((L.W - L.bw) / 2);
  L.by = Math.round(Y(134));
  build();
}
const cellX = i => L.bx + (cx(i) + 0.5) * L.cs;
const cellY = i => L.by + (cy(i) + 0.5) * L.cs;
function cellAt(x, y) {
  const gx = Math.floor((x - L.bx) / L.cs), gy = Math.floor((y - L.by) / L.cs);
  if (gx < 0 || gy < 0 || gx >= W || gy >= H) return -1;
  return gy * W + gx;
}

// ================================================================== drawing helpers
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function goldGrad(c, y0, y1) { return lin(c, 0, y0, 0, y1, ['#fffbe8', '#ffe27a', '#ffc23a', '#f59a1c', '#d8780c']); }
/** The canvas font string. Oswald goes from 200 to 700, so heavier asks are capped (no faux bold). */
function fontOf(size, opts = {}) {
  const f = opts.font || F_UI, w = Math.min(700, opts.weight || 700);
  return `${w} ${Math.round(size)}px ${f}`;
}
/** Text. With a stroke it gets the stylish treatment: a black outline and a hard offset shadow in the table's
 *  colour (black when the words are coloured themselves). Gold gradients become plain white: white, black and one
 *  colour is the whole palette. opts.shade picks the shadow colour; opts.spacing spreads the letters. */
function text(c, s, x, y, size, opts = {}) {
  c.font = fontOf(size, opts);
  c.textAlign = opts.align || 'center'; c.textBaseline = 'middle';
  const sp = opts.spacing !== undefined ? opts.spacing : opts.stroke ? size * 0.03 : 0, lsp = sp && 'letterSpacing' in c;
  if (lsp) c.letterSpacing = sp + 'px';
  let fill = opts.fill || UI_WHITE;
  if (opts.stroke) {
    if (typeof fill !== 'string') fill = UI_WHITE;
    const white = /^#f{3}(f{3})?$/i.test(fill), sw = opts.strokeW || size * 0.16, d = Math.max(1.5, size * 0.075);
    const shade = opts.shade || (white ? THEME.main : UI_INK);
    c.lineJoin = 'round'; c.lineWidth = sw;
    c.strokeStyle = shade; c.strokeText(s, x + d, y + d); c.fillStyle = shade; c.fillText(s, x + d, y + d); // hard shadow
    c.strokeStyle = UI_INK; c.strokeText(s, x, y);                                                       // outline
  } else if (opts.shadow !== false && size >= 7 * L.u) {
    c.fillStyle = 'rgba(11,11,13,0.75)'; const d = Math.max(1, size * 0.07); c.fillText(s, x + d * 0.6, y + d);
  }
  c.fillStyle = fill; c.fillText(s, x, y);
  if (lsp) c.letterSpacing = '0px';
}

// ================================================================== the stylish look: shapes and screens
/** A parallelogram: the box (x, y, w, h) with its top edge pushed right by `sk` (negative: left). */
function stSlant(c, x, y, w, h, sk) {
  c.beginPath(); c.moveTo(x + sk, y); c.lineTo(x + w + sk, y); c.lineTo(x + w - sk, y + h); c.lineTo(x - sk, y + h); c.closePath();
}
/** A heading: tilted words, white with a hard shadow (and optional outline). */
function stHead(c, s, x, y, size, opts = {}) {
  c.save(); c.translate(x, y); if (opts.ang) c.rotate(opts.ang);
  text(c, s, 0, 0, size, { font: F_TITLE, align: opts.align || 'left', fill: opts.color || UI_WHITE, stroke: opts.outline === false ? undefined : UI_INK,
    strokeW: opts.strokeW, shade: opts.shadow || THEME.deep, spacing: opts.spacing !== undefined ? opts.spacing : size * 0.03, shadow: false });
  c.restore();
}
/** A small tilted tag: words on a slanted plate. Returns its width. */
function stTag(c, s, x, y, size, opts = {}) {
  c.save(); c.font = fontOf(size); const sp = size * 0.08;
  if ('letterSpacing' in c) c.letterSpacing = sp + 'px';
  const w = c.measureText(s).width + size * 1.1, h = size * 1.7;
  c.translate(x, y); c.rotate(opts.ang || 0);
  const bx = opts.align === 'right' ? -w : opts.align === 'center' ? -w / 2 : 0;
  if (opts.drop) { c.fillStyle = opts.drop; stSlant(c, bx + size * 0.25, -h / 2 + size * 0.25, w, h, h * 0.18); c.fill(); }
  c.fillStyle = opts.bg || UI_INK; stSlant(c, bx, -h / 2, w, h, h * 0.18); c.fill();
  c.fillStyle = opts.color || UI_WHITE; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(s, bx + w / 2 + sp * 0.5, size * 0.04);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.restore();
  return w;
}
/** A word in cut-out letters: each letter on its own tilted card, black and white by turns (the logo). */
function stCutout(c, word, x, y, size, seed, opts = {}) {
  let st = seed * 9301 + 49297; const r = () => ((st = (st * 9301 + 49297) % 233280) / 233280);
  let px = x; c.font = fontOf(size); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i], w = c.measureText(ch).width + size * 0.22, h = size * 1.12;
    const inv = (i + (opts.flip ? 1 : 0)) % 2 === 1, ang = (r() - 0.5) * 0.22, dy = (r() - 0.5) * size * 0.16;
    const sc = i === 0 ? 1.18 : 0.9 + r() * 0.18;
    c.save(); c.translate(px + w / 2, y + dy); c.rotate(ang); c.scale(sc, sc);
    c.fillStyle = opts.drop || UI_INK; c.fillRect(-w / 2 + size * 0.07, -h / 2 + size * 0.09, w, h); // hard shadow
    c.fillStyle = inv ? UI_WHITE : UI_INK; c.fillRect(-w / 2, -h / 2, w, h);
    if (!inv) { c.strokeStyle = UI_WHITE; c.lineWidth = size * 0.05; c.strokeRect(-w / 2 + size * 0.06, -h / 2 + size * 0.06, w - size * 0.12, h - size * 0.12); }
    c.fillStyle = inv ? UI_INK : UI_WHITE; c.fillText(ch, 0, size * 0.04);
    c.restore();
    px += w * sc * 0.93;
  }
  return px - x;
}
const ST_CACHE = {};
/** The menu background of a table: its colour, a darker band corner to corner, halftone dots, speed stripes. */
function stLayer(id) {
  const key = id + ':' + artStyle(id) + ':' + L.W + 'x' + L.H;
  if (ST_CACHE[key]) return ST_CACHE[key];
  const T = THEMES[id], W = L.W, H = L.H, u = L.u, c = canvas(W, H), x = c.getContext('2d');
  x.fillStyle = T.main; x.fillRect(0, 0, W, H);
  x.fillStyle = T.deep; x.beginPath(); x.moveTo(0, H * 0.52); x.lineTo(W, H * 0.18); x.lineTo(W, H * 0.44); x.lineTo(0, H * 0.86); x.closePath(); x.fill();
  const step = 9 * u; x.fillStyle = T.deep;
  for (let yy = 0; yy < H + step; yy += step) for (let xx = Math.round(yy / step) % 2 ? step / 2 : 0; xx < W + step; xx += step) {
    const a = clamp(1 - (xx / W + (1 - yy / H) * 0.9) / 0.9, 0, 1), b = clamp((xx / W * 0.6 + yy / H) - 1.15, 0, 1);
    const rr = step * 0.42 * Math.max(a, b * 1.4);
    if (rr > 0.6) { x.beginPath(); x.arc(xx, yy, rr, 0, TAU); x.fill(); }
  }
  x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 2 * u;
  for (let i = 0; i < 5; i++) { const o = H * (0.58 + i * 0.035); x.beginPath(); x.moveTo(0, o); x.lineTo(W, o - H * 0.34); x.stroke(); }
  const vg = x.createRadialGradient(W * 0.5, H * 0.45, H * 0.2, W * 0.5, H * 0.45, H * 0.85);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
  return (ST_CACHE[key] = artStyle(id) === 'pixel' ? pixelate(c) : c);
}
/** Over the table's scenery while playing: a slash of its colour behind the header, one across the bottom corner,
 *  and halftone dots in the corners. */
function stPlayLayer(id) {
  const key = 'play:' + id + ':' + artStyle(id) + ':' + L.W + 'x' + L.H;
  if (ST_CACHE[key]) return ST_CACHE[key];
  const T = THEMES[id], W = L.W, H = L.H, u = L.u, c = canvas(W, H), x = c.getContext('2d'), top = L.top;
  x.fillStyle = 'rgba(8,8,12,0.35)'; x.fillRect(0, 0, W, H);
  const step = 9 * u; x.fillStyle = rgba(T.main, 0.22);
  for (let yy = 0; yy < H + step; yy += step) for (let xx = Math.round(yy / step) % 2 ? step / 2 : 0; xx < W + step; xx += step) {
    const a = clamp(1 - (xx / W + yy / H * 1.6) / 0.7, 0, 1), b = clamp((1 - xx / W) * 0.6 + yy / H - 1.05, 0, 1);
    const rr = step * 0.45 * Math.max(a, b * 1.6);
    if (rr > 0.6) { x.beginPath(); x.arc(xx, yy, rr, 0, TAU); x.fill(); }
  }
  x.fillStyle = T.main; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 0.74, 0); x.lineTo(W * 0.52, top + 44 * u); x.lineTo(0, top + 44 * u); x.closePath(); x.fill();
  x.fillStyle = T.deep; x.beginPath(); x.moveTo(W * 0.74, 0); x.lineTo(W * 0.82, 0); x.lineTo(W * 0.6, top + 44 * u); x.lineTo(W * 0.52, top + 44 * u); x.closePath(); x.fill();
  x.fillStyle = T.main; x.beginPath(); x.moveTo(W, H); x.lineTo(W * 0.35, H); x.lineTo(W, H - 120 * u); x.closePath(); x.fill();
  x.fillStyle = T.deep; x.beginPath(); x.moveTo(W * 0.35, H); x.lineTo(W * 0.27, H); x.lineTo(W, H - 136 * u); x.lineTo(W, H - 120 * u); x.closePath(); x.fill();
  x.strokeStyle = rgba(T.main, 0.3); x.lineWidth = 2 * u;
  for (let i = 0; i < 4; i++) { const o = H * (0.08 + i * 0.03); x.beginPath(); x.moveTo(W, o); x.lineTo(W * 0.6, o + H * 0.2); x.stroke(); }
  return (ST_CACHE[key] = artStyle(id) === 'pixel' ? pixelate(c) : c);
}
/** A broad diagonal band behind a big moment: black, then the colour sweeping across (k: 0..1 to grow in). */
function stBand(c, cy, h, k, color, ang = -0.1) {
  const W = L.W, e = ease(k);
  c.save(); c.translate(W / 2, cy); c.rotate(ang);
  c.fillStyle = UI_INK; c.fillRect(-W, -h / 2 - h * 0.16, W * 2 * e, h * 1.32);
  c.fillStyle = color; c.fillRect(W - W * 2 * e, -h / 2, W * 2 * e, h);
  c.restore();
}

// ================================================================== the symbols (drawn in a box from -1 to 1)
// Every symbol: a dark outline drawn first, the fill on top, then details. Each has its own colour and silhouette.
function shape(c, build, col, lw = 0.15) {
  c.beginPath(); build(c);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.lineWidth = lw * 0.6; c.strokeStyle = col[2]; c.stroke(); // a thinner outline than the old cartoon one
  // pillowy shading: lit from the top left, rolling off into the dark tone at the far edge
  const g = c.createRadialGradient(-0.38, -0.5, 0.04, -0.1, -0.1, 1.35);
  g.addColorStop(0, col[1]); g.addColorStop(0.42, col[0]); g.addColorStop(1, col[2]);
  c.fillStyle = g; c.fill();
}
function line(c, pts, w, col) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) c.lineTo(pts[k], pts[k + 1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
const ell = (c, x, y, rx, ry) => { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, 0, 0, TAU); };

const SYMBOL_ART = [
  // 0 scarab: a beetle holding up a little red sun
  (c, col) => {
    for (const sx of [-1, 1]) {
      line(c, [sx * 0.3, -0.1, sx * 0.72, -0.42, sx * 0.86, -0.3], 0.2, col[2]);
      line(c, [sx * 0.4, 0.15, sx * 0.88, 0.16], 0.2, col[2]);
      line(c, [sx * 0.34, 0.42, sx * 0.72, 0.72, sx * 0.86, 0.64], 0.2, col[2]);
    }
    c.beginPath(); ell(c, 0, -0.8, 0.18, 0.18); c.lineWidth = 0.12; c.strokeStyle = '#5a0800'; c.stroke();
    c.fillStyle = lin(c, 0, -0.98, 0, -0.62, ['#ffd27a', '#ff5a20', '#a01400']); c.fill();
    shape(c, c => { ell(c, 0, -0.48, 0.27, 0.2); }, col);
    shape(c, c => { ell(c, 0, 0.16, 0.5, 0.62); }, col);
    line(c, [0, -0.38, 0, 0.74], 0.07, col[2]);
    line(c, [-0.3, -0.22, -0.12, -0.32, 0.12, -0.32, 0.3, -0.22], 0.06, col[2]);
    c.beginPath(); c.ellipse(-0.2, 0.02, 0.08, 0.26, -0.15, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
  },
  // 1 ankh
  (c, col) => {
    shape(c, c => {
      ell(c, 0, -0.46, 0.34, 0.42);
      c.moveTo(-0.74, -0.14); c.lineTo(-0.12, -0.06); c.lineTo(0.12, -0.06); c.lineTo(0.74, -0.14); c.lineTo(0.74, 0.16); c.lineTo(0.12, 0.1); c.lineTo(-0.12, 0.1); c.lineTo(-0.74, 0.16); c.closePath();
      c.moveTo(-0.13, 0.05); c.lineTo(0.13, 0.05); c.lineTo(0.28, 0.94); c.lineTo(-0.28, 0.94); c.closePath();
    }, col);
    // the hole in the loop
    c.save(); c.globalCompositeOperation = 'destination-out';
    c.beginPath(); ell(c, 0, -0.46, 0.15, 0.25); c.fill(); c.restore();
    c.beginPath(); ell(c, 0, -0.46, 0.15, 0.25); c.lineWidth = 0.08; c.strokeStyle = col[2]; c.stroke();
    c.beginPath(); c.ellipse(-0.2, -0.6, 0.05, 0.14, 0.4, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
  },
  // 2 the Eye of Horus
  (c, col) => {
    shape(c, c => { c.moveTo(-0.9, -0.5); c.quadraticCurveTo(0, -0.98, 0.9, -0.56); c.lineTo(0.86, -0.4); c.quadraticCurveTo(0, -0.76, -0.86, -0.32); c.closePath(); }, col, 0.12);
    // the markings below
    line(c, [-0.18, 0.18, -0.26, 0.84], 0.3, col[2]); line(c, [-0.18, 0.18, -0.26, 0.84], 0.16, col[0]);
    c.beginPath(); c.moveTo(0.12, 0.2); c.quadraticCurveTo(0.62, 0.3, 0.6, 0.64); c.arc(0.44, 0.64, 0.16, 0, Math.PI * 1.3, false);
    c.lineWidth = 0.28; c.strokeStyle = col[2]; c.lineCap = 'round'; c.stroke(); c.lineWidth = 0.14; c.strokeStyle = col[0]; c.stroke();
    // the eye
    c.beginPath(); c.moveTo(-0.92, -0.02); c.quadraticCurveTo(-0.1, -0.62, 0.78, -0.08); c.quadraticCurveTo(0.1, 0.36, -0.92, -0.02); c.closePath();
    c.lineWidth = 0.16; c.strokeStyle = col[2]; c.stroke(); c.fillStyle = lin(c, 0, -0.5, 0, 0.3, ['#ffffff', '#dfe8ff']); c.fill();
    c.beginPath(); ell(c, -0.05, -0.1, 0.22, 0.22); c.fillStyle = '#0a0f2a'; c.fill();
    c.beginPath(); ell(c, 0.02, -0.18, 0.07, 0.07); c.fillStyle = '#fff'; c.fill();
    line(c, [0.78, -0.08, 0.96, -0.16], 0.12, col[2]);
  },
  // 3 a seated cat statue (front view) with a gold collar and earring
  (c, col) => {
    shape(c, c => {
      c.moveTo(-0.2, -0.3); c.bezierCurveTo(-0.48, -0.06, -0.62, 0.5, -0.56, 0.92); c.lineTo(0.56, 0.92); c.bezierCurveTo(0.62, 0.5, 0.48, -0.06, 0.2, -0.3); c.closePath();
      c.moveTo(-0.3, -0.56); c.lineTo(-0.34, -0.98); c.lineTo(-0.04, -0.76); c.lineTo(0.04, -0.76); c.lineTo(0.34, -0.98); c.lineTo(0.3, -0.56); c.closePath();
      ell(c, 0, -0.48, 0.31, 0.28);
    }, col);
    line(c, [-0.13, 0.32, -0.13, 0.9], 0.06, col[2]); line(c, [0.13, 0.32, 0.13, 0.9], 0.06, col[2]);
    c.beginPath(); c.moveTo(-0.24, -0.22); c.quadraticCurveTo(0, -0.06, 0.24, -0.22); c.lineWidth = 0.1; c.strokeStyle = '#ffd34a'; c.stroke();
    for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(sx * 0.12, -0.5, 0.07, 0.045, sx * 0.3, 0, TAU); c.fillStyle = '#7dff9a'; c.fill(); }
    c.beginPath(); c.moveTo(-0.05, -0.36); c.lineTo(0.05, -0.36); c.lineTo(0, -0.31); c.closePath(); c.fillStyle = col[2]; c.fill();
    c.beginPath(); c.arc(0.3, -0.66, 0.07, 0, TAU); c.lineWidth = 0.05; c.strokeStyle = '#ffd34a'; c.stroke();
    c.beginPath(); c.ellipse(-0.18, 0.1, 0.06, 0.2, 0.2, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fill();
  },
  // 4 a pyramid with a gold capstone
  (c, col) => {
    shape(c, c => { c.moveTo(0, -0.86); c.lineTo(0.95, 0.78); c.lineTo(-0.95, 0.78); c.closePath(); }, col);
    c.beginPath(); c.moveTo(0, -0.86); c.lineTo(0.95, 0.78); c.lineTo(0.2, 0.78); c.closePath(); c.fillStyle = 'rgba(80,20,0,0.35)'; c.fill();
    c.save(); c.beginPath(); c.moveTo(0, -0.86); c.lineTo(0.95, 0.78); c.lineTo(-0.95, 0.78); c.closePath(); c.clip();
    for (const yy of [-0.28, 0.06, 0.4]) line(c, [-1, yy, 1, yy], 0.04, rgba(col[2], 0.6));
    c.restore();
    c.beginPath(); c.moveTo(0, -0.86); c.lineTo(0.17, -0.57); c.lineTo(-0.17, -0.57); c.closePath();
    c.fillStyle = '#fffbe0'; c.fill(); c.lineWidth = 0.04; c.strokeStyle = col[2]; c.stroke();
  },
  // 5 a pharaoh's mask: striped headdress, face, beard and a broad collar
  (c, col) => {
    shape(c, c => { c.moveTo(-0.88, 0.62); c.lineTo(-0.6, -0.42); c.quadraticCurveTo(-0.54, -0.94, 0, -0.94); c.quadraticCurveTo(0.54, -0.94, 0.6, -0.42); c.lineTo(0.88, 0.62); c.closePath(); }, col);
    c.save(); c.beginPath(); c.moveTo(-0.88, 0.62); c.lineTo(-0.6, -0.42); c.quadraticCurveTo(-0.54, -0.94, 0, -0.94); c.quadraticCurveTo(0.54, -0.94, 0.6, -0.42); c.lineTo(0.88, 0.62); c.closePath(); c.clip();
    for (let yy = -0.8; yy < 0.7; yy += 0.2) line(c, [-1, yy, 1, yy + 0.05], 0.08, '#1d3aa8');
    c.restore();
    // collar
    c.beginPath(); c.moveTo(-0.66, 0.5); c.quadraticCurveTo(0, 1.16, 0.66, 0.5); c.quadraticCurveTo(0, 0.86, -0.66, 0.5); c.closePath();
    c.lineWidth = 0.1; c.strokeStyle = col[2]; c.stroke(); c.fillStyle = lin(c, 0, 0.5, 0, 0.95, ['#1d3aa8', '#e03a2a', '#ffd34a', '#1d3aa8']); c.fill();
    // face
    c.beginPath(); ell(c, 0, -0.2, 0.32, 0.42); c.lineWidth = 0.08; c.strokeStyle = col[2]; c.stroke();
    c.fillStyle = lin(c, 0, -0.6, 0, 0.2, ['#fff0a0', '#f0b838', '#c08018']); c.fill();
    // beard
    c.beginPath(); c.moveTo(-0.08, 0.2); c.lineTo(0.08, 0.2); c.lineTo(0.1, 0.62); c.quadraticCurveTo(0, 0.7, -0.1, 0.62); c.closePath();
    c.fillStyle = '#1d3aa8'; c.fill(); c.lineWidth = 0.05; c.strokeStyle = col[2]; c.stroke();
    // eyes, brows, the cobra on the brow
    for (const sx of [-1, 1]) {
      c.beginPath(); c.ellipse(sx * 0.13, -0.24, 0.09, 0.045, 0, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 0.04; c.strokeStyle = '#141414'; c.stroke();
      c.beginPath(); c.arc(sx * 0.13, -0.24, 0.035, 0, TAU); c.fillStyle = '#141414'; c.fill();
      line(c, [sx * 0.04, -0.34, sx * 0.24, -0.36], 0.05, '#1d3aa8');
    }
    c.beginPath(); c.moveTo(0, -0.66); c.quadraticCurveTo(0.1, -0.78, 0, -0.9); c.quadraticCurveTo(-0.1, -0.78, 0, -0.66); c.fillStyle = '#e03a2a'; c.fill();
  },
  // 6 a white sacred lotus: a fan of petals on a gold cup, over blue water
  (c, col) => {
    line(c, [-0.8, 0.86, -0.3, 0.8, 0.3, 0.92, 0.8, 0.84], 0.09, '#2a6ad0');
    line(c, [0, 0.5, 0, 0.84], 0.12, '#1f7a3a');
    const petal = (a, len, wid) => c => {
      const bx = 0, by = 0.46, dx = Math.sin(a), dy = -Math.cos(a), px = -dy, py = dx;
      const tx = bx + dx * len, ty = by + dy * len, mx = bx + dx * len * 0.5, my = by + dy * len * 0.5;
      c.moveTo(bx, by);
      c.quadraticCurveTo(mx + px * wid, my + py * wid, tx, ty);
      c.quadraticCurveTo(mx - px * wid, my - py * wid, bx, by); c.closePath();
    };
    for (const [a, len, wid] of [[-1.25, 0.86, 0.3], [1.25, 0.86, 0.3], [-0.62, 1.12, 0.34], [0.62, 1.12, 0.34], [0, 1.34, 0.36]]) {
      shape(c, petal(a, len, wid), col, 0.11);
      c.save(); c.beginPath(); petal(a, len, wid)(c); c.clip(); // pink blush at the tips
      const tx = Math.sin(a) * len, ty = 0.46 - Math.cos(a) * len;
      const g = c.createRadialGradient(tx, ty, 0, tx, ty, len * 0.6); g.addColorStop(0, 'rgba(255,120,190,0.75)'); g.addColorStop(1, 'rgba(255,120,190,0)');
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
      line(c, [Math.sin(a) * 0.12, 0.46 - Math.cos(a) * 0.12, Math.sin(a) * len * 0.75, 0.46 - Math.cos(a) * len * 0.75], 0.035, rgba(col[2], 0.5));
    }
    c.beginPath(); c.moveTo(-0.46, 0.36); c.quadraticCurveTo(0, 0.78, 0.46, 0.36); c.quadraticCurveTo(0, 0.5, -0.46, 0.36); c.closePath();
    c.fillStyle = lin(c, 0, 0.36, 0, 0.66, ['#fff0a0', '#e0a020', '#8a5a08']); c.fill(); c.lineWidth = 0.06; c.strokeStyle = '#5a3608'; c.stroke();
  },
  // 7 WILD: Ra's sun disk with blazing rays
  (c, col) => {
    for (let k = 0; k < 16; k++) {
      const a = k * TAU / 16, r1 = k % 2 ? 0.8 : 0.98, w = k % 2 ? 0.1 : 0.14;
      c.beginPath(); c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      c.lineTo(Math.cos(a + w) * 0.5, Math.sin(a + w) * 0.5); c.lineTo(Math.cos(a - w) * 0.5, Math.sin(a - w) * 0.5); c.closePath();
      c.fillStyle = k % 2 ? '#ffb020' : '#ffe27a'; c.fill(); c.lineWidth = 0.04; c.strokeStyle = '#8a3a00'; c.stroke();
    }
    c.beginPath(); ell(c, 0, 0, 0.58, 0.58); c.lineWidth = 0.14; c.strokeStyle = col[2]; c.stroke();
    const g = c.createRadialGradient(-0.15, -0.18, 0.02, 0, 0, 0.6);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#fff3a0'); g.addColorStop(0.6, '#ff7a1e'); g.addColorStop(1, '#c01800');
    c.fillStyle = g; c.fill();
    c.beginPath(); ell(c, 0, 0, 0.45, 0.45); c.lineWidth = 0.05; c.strokeStyle = 'rgba(255,240,180,0.8)'; c.stroke();
  },
  // 8 SCATTER: a painted sarcophagus
  (c, col) => {
    const out = c => { c.moveTo(0, -0.96); c.bezierCurveTo(0.34, -0.96, 0.44, -0.7, 0.4, -0.44); c.bezierCurveTo(0.5, -0.3, 0.52, -0.08, 0.44, 0.2); c.lineTo(0.3, 0.86); c.quadraticCurveTo(0, 1, -0.3, 0.86); c.lineTo(-0.44, 0.2); c.bezierCurveTo(-0.52, -0.08, -0.5, -0.3, -0.4, -0.44); c.bezierCurveTo(-0.44, -0.7, -0.34, -0.96, 0, -0.96); c.closePath(); };
    shape(c, out, col);
    c.save(); c.beginPath(); out(c); c.clip();
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) line(c, [sx * 0.24, -0.7 + k * 0.12, sx * 0.5, -0.62 + k * 0.12], 0.06, k % 2 ? '#1d3aa8' : '#ffd34a');
    for (const yy of [0.36, 0.54, 0.72]) line(c, [-0.6, yy, 0.6, yy], 0.06, '#ffd34a');
    c.restore();
    c.beginPath(); ell(c, 0, -0.56, 0.19, 0.24); c.fillStyle = lin(c, 0, -0.8, 0, -0.3, ['#fff0a0', '#e8a830']); c.fill(); c.lineWidth = 0.05; c.strokeStyle = col[2]; c.stroke();
    for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(sx * 0.08, -0.58, 0.05, 0.03, 0, 0, TAU); c.fillStyle = '#141414'; c.fill(); }
    line(c, [-0.3, -0.12, 0.26, 0.16], 0.12, '#ffd34a'); line(c, [0.3, -0.12, -0.26, 0.16], 0.12, '#ffd34a');
    line(c, [-0.3, -0.12, 0.26, 0.16], 0.04, col[2]);
  },
];

// ---- Mount Olympus
const OLYMPUS_ART = [
  // 0 an olive branch: a curving twig, silver-green leaves and two dark olives
  (c, col) => {
    c.beginPath(); c.moveTo(-0.7, 0.85); c.quadraticCurveTo(-0.1, 0.2, 0.55, -0.85); c.lineWidth = 0.16; c.strokeStyle = '#3a2a10'; c.lineCap = 'round'; c.stroke();
    c.lineWidth = 0.08; c.strokeStyle = '#8a6a30'; c.stroke();
    const leaf = (x, y, a, l) => c => { c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a - 0.5) * l * 0.6, y + Math.sin(a - 0.5) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); c.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.6, y + Math.sin(a + 0.5) * l * 0.6, x, y); c.closePath(); };
    for (const [x, y, a] of [[-0.48, 0.55, -2.6], [-0.36, 0.42, -0.4], [-0.16, 0.12, -2.5], [-0.02, -0.02, -0.3], [0.16, -0.28, -2.4], [0.28, -0.42, -0.2], [0.42, -0.64, -1.6]])
      shape(c, leaf(x, y, a, 0.5), col, 0.08);
    for (const [x, y] of [[0.02, 0.32], [0.3, 0.04]]) {
      c.beginPath(); ell(c, x, y, 0.15, 0.19); c.lineWidth = 0.07; c.strokeStyle = '#100820'; c.stroke();
      c.fillStyle = lin(c, x - 0.15, y - 0.2, x + 0.15, y + 0.2, ['#8a6ac0', '#3a1a5a', '#140820']); c.fill();
      c.beginPath(); ell(c, x - 0.05, y - 0.07, 0.04, 0.06); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill();
    }
  },
  // 1 a lyre: two curling horns, a crossbar and strings
  (c, col) => {
    shape(c, c => {
      c.moveTo(-0.34, 0.8); c.bezierCurveTo(-0.9, 0.5, -0.9, -0.3, -0.5, -0.62); c.quadraticCurveTo(-0.36, -0.86, -0.6, -0.92);
      c.lineTo(-0.44, -0.98); c.quadraticCurveTo(-0.12, -0.84, -0.32, -0.52); c.bezierCurveTo(-0.62, -0.2, -0.58, 0.4, -0.18, 0.62); c.closePath();
      c.moveTo(0.34, 0.8); c.bezierCurveTo(0.9, 0.5, 0.9, -0.3, 0.5, -0.62); c.quadraticCurveTo(0.36, -0.86, 0.6, -0.92);
      c.lineTo(0.44, -0.98); c.quadraticCurveTo(0.12, -0.84, 0.32, -0.52); c.bezierCurveTo(0.62, -0.2, 0.58, 0.4, 0.18, 0.62); c.closePath();
    }, col, 0.1);
    shape(c, c => { c.moveTo(-0.6, -0.5); c.lineTo(0.6, -0.5); c.lineTo(0.6, -0.36); c.lineTo(-0.6, -0.36); c.closePath(); }, ['#ffc928', '#fff4b8', '#7a5000'], 0.06);
    shape(c, c => { c.moveTo(-0.42, 0.6); c.lineTo(0.42, 0.6); c.quadraticCurveTo(0.4, 0.92, 0, 0.92); c.quadraticCurveTo(-0.4, 0.92, -0.42, 0.6); c.closePath(); }, ['#ffc928', '#fff4b8', '#7a5000'], 0.08);
    for (let k = -2; k <= 2; k++) line(c, [k * 0.1, -0.38, k * 0.12, 0.62], 0.035, '#fffbe0');
  },
  // 2 an owl: round body, big golden eyes, ear tufts
  (c, col) => {
    shape(c, c => {
      c.moveTo(-0.5, -0.5); c.lineTo(-0.62, -0.92); c.lineTo(-0.2, -0.66); c.quadraticCurveTo(0, -0.72, 0.2, -0.66); c.lineTo(0.62, -0.92); c.lineTo(0.5, -0.5);
      c.bezierCurveTo(0.84, -0.1, 0.8, 0.7, 0, 0.92); c.bezierCurveTo(-0.8, 0.7, -0.84, -0.1, -0.5, -0.5); c.closePath();
    }, col);
    c.beginPath(); ell(c, 0, 0.42, 0.36, 0.42); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fill();
    for (const [x, y] of [[-0.24, 0.3], [0.24, 0.3], [0, 0.48], [-0.16, 0.62], [0.16, 0.62]]) line(c, [x - 0.06, y, x, y + 0.06, x + 0.06, y], 0.04, rgba(col[2], 0.7));
    for (const sx of [-1, 1]) {
      c.beginPath(); ell(c, sx * 0.25, -0.3, 0.23, 0.23); c.fillStyle = '#fff4d0'; c.fill(); c.lineWidth = 0.06; c.strokeStyle = col[2]; c.stroke();
      c.beginPath(); ell(c, sx * 0.25, -0.3, 0.14, 0.14); c.fillStyle = lin(c, 0, -0.44, 0, -0.16, ['#ffe060', '#e08a10']); c.fill();
      c.beginPath(); ell(c, sx * 0.25, -0.3, 0.07, 0.07); c.fillStyle = '#0a0a14'; c.fill();
      c.beginPath(); ell(c, sx * 0.25 - 0.03, -0.34, 0.025, 0.025); c.fillStyle = '#fff'; c.fill();
    }
    c.beginPath(); c.moveTo(-0.07, -0.14); c.lineTo(0.07, -0.14); c.lineTo(0, 0.04); c.closePath(); c.fillStyle = '#f0a020'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#5a3000'; c.stroke();
  },
  // 3 an amphora: a two-handled jar with a black-figure band
  (c, col) => {
    const out = c => { c.moveTo(-0.22, -0.9); c.lineTo(0.22, -0.9); c.lineTo(0.18, -0.6); c.bezierCurveTo(0.7, -0.4, 0.72, 0.3, 0.26, 0.66); c.lineTo(0.34, 0.92); c.lineTo(-0.34, 0.92); c.lineTo(-0.26, 0.66); c.bezierCurveTo(-0.72, 0.3, -0.7, -0.4, -0.18, -0.6); c.closePath(); };
    for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 0.18, -0.74); c.bezierCurveTo(sx * 0.7, -0.8, sx * 0.7, -0.4, sx * 0.44, -0.3); c.lineWidth = 0.16; c.strokeStyle = col[2]; c.stroke(); c.lineWidth = 0.08; c.strokeStyle = col[0]; c.stroke(); }
    shape(c, out, col);
    c.save(); c.beginPath(); out(c); c.clip();
    c.fillStyle = '#1a0a14'; c.fillRect(-1, -0.18, 2, 0.4);
    line(c, [-1, -0.2, 1, -0.2], 0.05, '#ffd34a'); line(c, [-1, 0.24, 1, 0.24], 0.05, '#ffd34a');
    for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(k * 0.18 - 0.07, 0.16); c.lineTo(k * 0.18, -0.1); c.lineTo(k * 0.18 + 0.07, 0.16); c.fillStyle = col[0]; c.fill(); }
    line(c, [-1, 0.48, 1, 0.48], 0.04, rgba(col[2], 0.7));
    c.restore();
    c.beginPath(); c.ellipse(-0.3, -0.3, 0.06, 0.16, 0.3, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
  },
  // 4 a bronze helmet with a red horsehair crest
  (c, col) => {
    shape(c, c => { c.moveTo(-0.7, -0.4); c.bezierCurveTo(-0.6, -1.0, 0.6, -1.0, 0.86, -0.5); c.lineTo(0.8, -0.38); c.bezierCurveTo(0.4, -0.86, -0.4, -0.82, -0.56, -0.36); c.closePath(); }, ['#e03a2a', '#ffb0a0', '#5a0800'], 0.1);
    for (let k = 0; k < 7; k++) { const a = -2.6 + k * 0.32; line(c, [Math.cos(a) * 0.5, -0.42 + Math.sin(a) * 0.5, Math.cos(a) * 0.72, -0.42 + Math.sin(a) * 0.72], 0.04, '#7a1000'); }
    const helm = c => { c.moveTo(-0.6, 0.9); c.lineTo(-0.62, -0.1); c.bezierCurveTo(-0.6, -0.66, 0.6, -0.66, 0.62, -0.1); c.lineTo(0.6, 0.9); c.lineTo(0.2, 0.9); c.lineTo(0.12, 0.34); c.lineTo(0.08, 0.9); c.lineTo(-0.08, 0.9); c.lineTo(-0.12, 0.34); c.lineTo(-0.2, 0.9); c.closePath(); };
    shape(c, helm, col);
    // the eye slits, a T with the nose guard
    c.beginPath(); c.moveTo(-0.5, -0.02); c.quadraticCurveTo(-0.3, -0.12, -0.08, -0.02); c.lineTo(-0.1, 0.36); c.lineTo(-0.36, 0.2); c.quadraticCurveTo(-0.5, 0.14, -0.5, -0.02);
    c.moveTo(0.5, -0.02); c.quadraticCurveTo(0.3, -0.12, 0.08, -0.02); c.lineTo(0.1, 0.36); c.lineTo(0.36, 0.2); c.quadraticCurveTo(0.5, 0.14, 0.5, -0.02);
    c.fillStyle = '#140a04'; c.fill();
    line(c, [-0.56, -0.24, 0.56, -0.24], 0.05, rgba(col[1], 0.8));
    c.beginPath(); c.ellipse(-0.4, -0.36, 0.06, 0.14, 0.5, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill();
  },
  // 5 a golden laurel wreath with a ribbon
  (c, col) => {
    const leaf = (a, sx) => c => { const r = 0.66, x = Math.cos(a) * r * sx, y = Math.sin(a) * r, d = a + Math.PI / 2, l = 0.3, ox = Math.cos(d) * l * sx * 0.8 + Math.cos(a) * sx * 0.12, oy = Math.sin(d) * l * 0.8 + Math.sin(a) * 0.12;
      c.moveTo(x, y); c.quadraticCurveTo(x + ox * 0.5 - oy * 0.25, y + oy * 0.5 + ox * 0.25, x + ox, y + oy); c.quadraticCurveTo(x + ox * 0.5 + oy * 0.25, y + oy * 0.5 - ox * 0.25, x, y); c.closePath(); };
    for (const sx of [-1, 1]) {
      c.beginPath(); c.arc(0, 0, 0.66, sx > 0 ? -1.2 : Math.PI + 1.2, sx > 0 ? 1.4 : Math.PI - 1.4, sx < 0); c.lineWidth = 0.08; c.strokeStyle = col[2]; c.stroke();
      for (let k = 0; k < 7; k++) { const a = 1.3 - k * 0.38; shape(c, leaf(a, sx), col, 0.06); shape(c, leaf(a - 0.15, sx), col, 0.06); }
    }
    shape(c, c => { c.moveTo(0, 0.7); c.lineTo(-0.3, 0.98); c.lineTo(-0.16, 0.98); c.lineTo(0, 0.82); c.lineTo(0.16, 0.98); c.lineTo(0.3, 0.98); c.closePath(); ell(c, 0, 0.7, 0.12, 0.09); }, ['#e03a5a', '#ffb0c0', '#5a0818'], 0.05);
  },
  // 6 a marble column: capital, fluted shaft and base
  (c, col) => {
    shape(c, c => { c.moveTo(-0.7, -0.86); c.lineTo(0.7, -0.86); c.lineTo(0.7, -0.7); c.lineTo(-0.7, -0.7); c.closePath(); }, col, 0.08);
    for (const sx of [-1, 1]) { c.beginPath(); ell(c, sx * 0.52, -0.62, 0.16, 0.14); c.lineWidth = 0.06; c.strokeStyle = col[2]; c.stroke(); c.fillStyle = col[1]; c.fill(); c.beginPath(); ell(c, sx * 0.52, -0.62, 0.06, 0.05); c.fillStyle = col[2]; c.fill(); }
    shape(c, c => { c.moveTo(-0.4, -0.6); c.lineTo(0.4, -0.6); c.lineTo(0.34, 0.66); c.lineTo(-0.34, 0.66); c.closePath(); }, col, 0.08);
    for (let k = -2; k <= 2; k++) line(c, [k * 0.14, -0.52, k * 0.12, 0.6], 0.045, rgba(col[2], 0.45));
    shape(c, c => { c.moveTo(-0.52, 0.66); c.lineTo(0.52, 0.66); c.lineTo(0.62, 0.8); c.lineTo(0.62, 0.92); c.lineTo(-0.62, 0.92); c.lineTo(-0.62, 0.8); c.closePath(); }, col, 0.08);
    line(c, [-0.3, -0.5, -0.26, 0.5], 0.06, 'rgba(255,255,255,0.7)');
  },
  // 7 WILD: a lightning bolt crackling with light
  (c, col) => {
    const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 1); g.addColorStop(0, 'rgba(255,250,200,0.7)'); g.addColorStop(1, 'rgba(255,220,60,0)');
    c.fillStyle = g; c.beginPath(); ell(c, 0, 0, 0.98, 0.98); c.fill();
    for (const [x0, y0, x1, y1, x2, y2] of [[-0.3, -0.3, -0.7, -0.5, -0.9, -0.36], [0.2, 0.2, 0.62, 0.3, 0.86, 0.12], [0.1, -0.5, 0.5, -0.7, 0.66, -0.9]]) line(c, [x0, y0, x1, y1, x2, y2], 0.05, '#fff6a0');
    const bolt = c => { c.moveTo(0.2, -0.98); c.lineTo(-0.48, 0.12); c.lineTo(-0.06, 0.12); c.lineTo(-0.32, 0.98); c.lineTo(0.52, -0.22); c.lineTo(0.08, -0.22); c.lineTo(0.4, -0.98); c.closePath(); };
    c.beginPath(); bolt(c); c.lineJoin = 'round'; c.lineWidth = 0.16; c.strokeStyle = col[2]; c.stroke();
    c.fillStyle = lin(c, -0.4, -0.9, 0.4, 0.9, ['#ffffff', '#fff27a', '#ffc020', '#ff8a00']); c.fill();
    line(c, [0.24, -0.86, -0.3, 0.04], 0.06, 'rgba(255,255,255,0.85)');
  },
  // 8 SCATTER: a split pomegranate full of jewel seeds, with its crown
  (c, col) => {
    shape(c, c => { c.moveTo(-0.2, -0.62); c.lineTo(-0.28, -0.92); c.lineTo(-0.1, -0.76); c.lineTo(0, -0.96); c.lineTo(0.1, -0.76); c.lineTo(0.28, -0.92); c.lineTo(0.2, -0.62); c.closePath(); }, col, 0.08);
    shape(c, c => { ell(c, 0, 0.1, 0.84, 0.8); }, col);
    c.beginPath(); c.moveTo(-0.5, -0.1); c.quadraticCurveTo(0, -0.36, 0.5, -0.1); c.quadraticCurveTo(0.62, 0.4, 0.1, 0.7); c.quadraticCurveTo(-0.5, 0.6, -0.5, -0.1); c.closePath();
    c.fillStyle = '#fff0e0'; c.fill(); c.lineWidth = 0.06; c.strokeStyle = col[2]; c.stroke();
    for (let k = 0; k < 16; k++) { const x = -0.34 + (k % 4) * 0.2 + ((k >> 2) % 2) * 0.08, y = -0.06 + (k >> 2) * 0.17; if (x > 0.42) continue;
      c.beginPath(); ell(c, x, y, 0.08, 0.08); c.fillStyle = lin(c, x, y - 0.08, x, y + 0.08, ['#ffb0c0', '#e0103a', '#7a0018']); c.fill();
      c.beginPath(); ell(c, x - 0.025, y - 0.03, 0.022, 0.022); c.fillStyle = '#fff'; c.fill(); }
    c.beginPath(); c.ellipse(-0.5, -0.2, 0.07, 0.2, 0.4, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
  },
];

// ---- the Halls of Asgard
const ASGARD_ART = [
  // 0 a rune stone: a standing stone with a glowing carved rune
  (c, col) => {
    shape(c, c => { c.moveTo(-0.5, 0.92); c.lineTo(-0.62, -0.3); c.quadraticCurveTo(-0.6, -0.92, 0, -0.94); c.quadraticCurveTo(0.6, -0.92, 0.6, -0.3); c.lineTo(0.52, 0.92); c.closePath(); }, ['#8a9aa0', '#d8e4e8', '#2a3438']);
    c.beginPath(); c.moveTo(-0.3, -0.7); c.lineTo(-0.2, -0.5); c.moveTo(0.32, 0.3); c.lineTo(0.42, 0.6); c.lineWidth = 0.03; c.strokeStyle = 'rgba(20,30,30,0.6)'; c.stroke();
    const rune = [0, -0.62, 0, 0.62, 0, -0.62, 0.3, -0.36, 0, -0.1, 0.3, 0.16];
    line(c, rune, 0.24, rgba(col[0], 0.45)); line(c, rune, 0.13, col[0]); line(c, rune, 0.05, col[1]);
    c.beginPath(); c.ellipse(-0.36, -0.3, 0.06, 0.22, 0.1, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.3)'; c.fill();
  },
  // 1 a frost crystal: a six-armed ice star
  (c, col) => {
    for (let k = 0; k < 6; k++) {
      const a = k * TAU / 6 - Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
      shape(c, c => { c.moveTo(px * 0.13, py * 0.13); c.lineTo(dx * 0.82 + px * 0.1, dy * 0.82 + py * 0.1); c.lineTo(dx * 0.98, dy * 0.98); c.lineTo(dx * 0.82 - px * 0.1, dy * 0.82 - py * 0.1); c.lineTo(-px * 0.13, -py * 0.13); c.closePath(); }, col, 0.08);
      for (const t of [0.42, 0.64]) for (const sd of [-1, 1]) line(c, [dx * t, dy * t, dx * (t + 0.18) + px * sd * 0.2, dy * (t + 0.18) + py * sd * 0.2], 0.07, col[1]);
    }
    shape(c, c => { for (let k = 0; k < 6; k++) { const a = k * TAU / 6; c[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.26, Math.sin(a) * 0.26); } c.closePath(); }, col, 0.06);
    c.beginPath(); ell(c, -0.06, -0.06, 0.08, 0.08); c.fillStyle = '#fff'; c.fill();
  },
  // 2 a raven, wings half open
  (c, col) => {
    shape(c, c => {
      c.moveTo(0.62, -0.5); c.lineTo(0.98, -0.42); c.lineTo(0.62, -0.3);
      c.quadraticCurveTo(0.5, -0.1, 0.36, -0.06); c.lineTo(0.7, 0.1); c.lineTo(0.4, 0.2); c.lineTo(0.66, 0.4); c.lineTo(0.2, 0.36);
      c.quadraticCurveTo(0.0, 0.6, -0.3, 0.6); c.lineTo(-0.7, 0.92); c.lineTo(-0.56, 0.6); c.lineTo(-0.9, 0.66); c.quadraticCurveTo(-0.6, 0.3, -0.36, 0.2);
      c.lineTo(-0.94, -0.3); c.lineTo(-0.5, -0.24); c.lineTo(-0.84, -0.62); c.lineTo(-0.3, -0.36); c.lineTo(-0.5, -0.86); c.lineTo(-0.06, -0.3);
      c.quadraticCurveTo(0.1, -0.7, 0.4, -0.7); c.quadraticCurveTo(0.56, -0.68, 0.62, -0.5); c.closePath();
    }, col, 0.1);
    c.beginPath(); ell(c, 0.42, -0.5, 0.06, 0.06); c.fillStyle = '#ffe27a'; c.fill(); c.beginPath(); ell(c, 0.43, -0.5, 0.025, 0.025); c.fillStyle = '#000'; c.fill();
    line(c, [-0.4, -0.1, 0.1, 0.2], 0.04, rgba(col[1], 0.6)); line(c, [-0.5, 0.1, 0, 0.36], 0.04, rgba(col[1], 0.5));
  },
  // 3 a bearded battle axe
  (c, col) => {
    line(c, [-0.62, 0.9, 0.36, -0.9], 0.2, '#2a1406'); line(c, [-0.62, 0.9, 0.36, -0.9], 0.12, '#a0662a');
    for (const t of [0.2, 0.32, 0.44]) { const x = lerp(-0.62, 0.36, t), y = lerp(0.9, -0.9, t); line(c, [x - 0.08, y - 0.04, x + 0.08, y + 0.04], 0.05, '#4a2a10'); }
    shape(c, c => { c.moveTo(0.1, -0.62); c.quadraticCurveTo(0.5, -0.9, 0.86, -0.7); c.quadraticCurveTo(0.92, -0.1, 0.7, 0.28); c.quadraticCurveTo(0.46, 0.0, 0.28, -0.1); c.lineTo(0.3, -0.34); c.closePath(); }, col);
    c.beginPath(); c.moveTo(0.84, -0.66); c.quadraticCurveTo(0.9, -0.1, 0.7, 0.24); c.lineWidth = 0.06; c.strokeStyle = '#ffffff'; c.stroke();
    c.beginPath(); ell(c, 0.5, -0.36, 0.07, 0.07); c.fillStyle = col[2]; c.fill();
    shape(c, c => { c.moveTo(0.1, -0.62); c.lineTo(-0.08, -0.62); c.lineTo(-0.02, -0.3); c.lineTo(0.3, -0.34); c.closePath(); }, ['#8a8a9a', '#e0e0f0', '#2a2a3a'], 0.05);
  },
  // 4 a round shield: painted planks, an iron rim and a gold boss
  (c, col) => {
    shape(c, c => { ell(c, 0, 0, 0.92, 0.92); }, ['#6a6a7a', '#d0d0e0', '#1a1a24'], 0.1);
    c.beginPath(); ell(c, 0, 0, 0.8, 0.8); c.fillStyle = lin(c, -0.8, -0.8, 0.8, 0.8, [col[1], col[0], col[2]]); c.fill();
    c.save(); c.beginPath(); ell(c, 0, 0, 0.8, 0.8); c.clip();
    for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.8, k * Math.PI / 2, k * Math.PI / 2 + Math.PI / 4); c.closePath(); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fill(); }
    for (let k = -3; k <= 3; k++) line(c, [k * 0.23, -1, k * 0.23, 1], 0.03, rgba(col[2], 0.5));
    c.restore();
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12; c.beginPath(); ell(c, Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.04, 0.04); c.fillStyle = '#e0e0f0'; c.fill(); }
    c.beginPath(); ell(c, 0, 0, 0.28, 0.28); c.lineWidth = 0.08; c.strokeStyle = '#5a3a00'; c.stroke();
    c.fillStyle = lin(c, 0, -0.28, 0, 0.28, ['#fff6c0', '#f6c64a', '#8a5a10']); c.fill();
    c.beginPath(); ell(c, -0.08, -0.1, 0.07, 0.05); c.fillStyle = '#fff'; c.fill();
  },
  // 5 a winged helm
  (c, col) => {
    for (const sx of [-1, 1]) shape(c, c => {
      c.moveTo(sx * 0.42, -0.1); c.quadraticCurveTo(sx * 0.7, -0.6, sx * 0.98, -0.82); c.quadraticCurveTo(sx * 0.9, -0.5, sx * 0.94, -0.42); c.quadraticCurveTo(sx * 0.82, -0.36, sx * 0.88, -0.2);
      c.quadraticCurveTo(sx * 0.74, -0.16, sx * 0.78, -0.02); c.quadraticCurveTo(sx * 0.6, 0.04, sx * 0.46, 0.12); c.closePath();
    }, ['#eef2fa', '#ffffff', '#4a5a7a'], 0.07);
    shape(c, c => { c.moveTo(-0.5, 0.5); c.lineTo(-0.52, 0.0); c.bezierCurveTo(-0.5, -0.66, 0.5, -0.66, 0.52, 0.0); c.lineTo(0.5, 0.5); c.closePath(); }, col);
    line(c, [-0.54, 0.38, 0.54, 0.38], 0.12, col[2]); line(c, [-0.54, 0.38, 0.54, 0.38], 0.06, col[1]);
    line(c, [0, -0.5, 0, 0.38], 0.1, col[2]); line(c, [0, -0.5, 0, 0.38], 0.04, col[1]);
    shape(c, c => { c.moveTo(-0.1, 0.4); c.lineTo(0.1, 0.4); c.lineTo(0.06, 0.86); c.lineTo(-0.06, 0.86); c.closePath(); }, col, 0.06);
    c.beginPath(); c.ellipse(-0.28, -0.2, 0.06, 0.16, 0.4, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
  },
  // 6 a longship: a curved hull, a striped sail and a dragon prow
  (c, col) => {
    line(c, [-0.02, -0.92, -0.02, 0.4], 0.08, '#4a2a10');
    shape(c, c => { c.moveTo(-0.56, -0.8); c.lineTo(0.52, -0.8); c.quadraticCurveTo(0.6, -0.2, 0.5, 0.26); c.lineTo(-0.54, 0.26); c.quadraticCurveTo(-0.64, -0.2, -0.56, -0.8); c.closePath(); }, col, 0.08);
    c.save(); c.beginPath(); c.moveTo(-0.56, -0.8); c.lineTo(0.52, -0.8); c.quadraticCurveTo(0.6, -0.2, 0.5, 0.26); c.lineTo(-0.54, 0.26); c.quadraticCurveTo(-0.64, -0.2, -0.56, -0.8); c.clip();
    for (let k = -2; k <= 2; k += 2) c.fillStyle = '#d02a2a', c.fillRect(k * 0.18 - 0.09, -1, 0.18, 1.4);
    c.restore();
    shape(c, c => {
      c.moveTo(-0.92, -0.04); c.quadraticCurveTo(-0.96, 0.24, -0.76, 0.3); c.lineTo(0.76, 0.3); c.quadraticCurveTo(0.96, 0.24, 0.88, -0.24);
      c.quadraticCurveTo(0.98, -0.44, 0.82, -0.5); c.lineTo(0.72, -0.4); c.quadraticCurveTo(0.84, -0.3, 0.76, 0.1); c.quadraticCurveTo(0.6, 0.5, 0, 0.62);
      c.quadraticCurveTo(-0.6, 0.6, -0.92, -0.04); c.closePath();
    }, ['#b0703a', '#f0c890', '#3a1a06'], 0.08);
    for (let k = -3; k <= 3; k++) { c.beginPath(); ell(c, k * 0.2, 0.3, 0.08, 0.08); c.fillStyle = k % 2 ? '#ffd34a' : '#2a6ad0'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#1a0a00'; c.stroke(); }
    line(c, [-0.9, 0.82, -0.4, 0.76, 0.1, 0.86, 0.6, 0.78, 0.92, 0.84], 0.07, '#4ab0ff');
    c.beginPath(); ell(c, 0.82, -0.44, 0.03, 0.03); c.fillStyle = '#ffe27a'; c.fill();
  },
  // 7 WILD: the storm hammer, crackling with lightning
  (c, col) => {
    const g = c.createRadialGradient(0, -0.2, 0.1, 0, 0, 1); g.addColorStop(0, 'rgba(200,240,255,0.7)'); g.addColorStop(1, 'rgba(80,160,255,0)');
    c.fillStyle = g; c.beginPath(); ell(c, 0, 0, 0.98, 0.98); c.fill();
    line(c, [0, -0.2, 0, 0.84], 0.2, '#1a0a04'); line(c, [0, -0.2, 0, 0.84], 0.12, '#8a5a2a');
    for (const y of [0.2, 0.36, 0.52, 0.68]) line(c, [-0.07, y - 0.05, 0.07, y + 0.05], 0.05, '#3a2008');
    c.beginPath(); ell(c, 0, 0.9, 0.1, 0.08); c.fillStyle = '#c0c8d8'; c.fill();
    shape(c, c => { c.moveTo(-0.84, -0.78); c.lineTo(0.84, -0.78); c.lineTo(0.92, -0.62); c.lineTo(0.92, -0.18); c.lineTo(0.84, -0.04); c.lineTo(-0.84, -0.04); c.lineTo(-0.92, -0.18); c.lineTo(-0.92, -0.62); c.closePath(); }, ['#a8b8d0', '#ffffff', '#202a44']);
    line(c, [-0.84, -0.6, 0.84, -0.6], 0.04, 'rgba(255,255,255,0.8)');
    const knot = [-0.3, -0.42, 0, -0.62, 0.3, -0.42, 0, -0.22, -0.3, -0.42];
    line(c, knot, 0.07, col[2]); line(c, knot, 0.03, col[0]);
    for (const [x0, y0, x1, y1, x2, y2] of [[-0.92, -0.4, -0.98, -0.1, -0.8, 0.1], [0.92, -0.4, 1.0, -0.7, 0.8, -0.9], [0.2, 0.0, 0.5, 0.3, 0.4, 0.6]]) { line(c, [x0, y0, x1, y1, x2, y2], 0.08, rgba(col[0], 0.6)); line(c, [x0, y0, x1, y1, x2, y2], 0.03, '#ffffff'); }
  },
  // 8 SCATTER: the Bifrost gem, a faceted stone holding a rainbow
  (c, col) => {
    const out = c => { c.moveTo(-0.5, -0.66); c.lineTo(0.5, -0.66); c.lineTo(0.9, -0.2); c.lineTo(0, 0.94); c.lineTo(-0.9, -0.2); c.closePath(); };
    shape(c, out, col);
    c.save(); c.beginPath(); out(c); c.clip(); c.globalAlpha = 0.55;
    ['#ff3a3a', '#ffb020', '#fff04a', '#40e070', '#30c8ff', '#6a5cff'].forEach((h, k) => { c.fillStyle = h; c.fillRect(-1 + k * 0.34, -1, 0.34, 2); });
    c.restore();
    c.beginPath(); c.moveTo(-0.9, -0.2); c.lineTo(0.9, -0.2); c.moveTo(-0.5, -0.66); c.lineTo(-0.28, -0.2); c.lineTo(0, -0.66); c.lineTo(0.28, -0.2); c.lineTo(0.5, -0.66);
    c.moveTo(-0.28, -0.2); c.lineTo(0, 0.94); c.lineTo(0.28, -0.2); c.lineWidth = 0.04; c.strokeStyle = rgba(col[2], 0.8); c.stroke();
    c.beginPath(); c.moveTo(-0.4, -0.58); c.lineTo(-0.1, -0.58); c.lineTo(-0.3, -0.28); c.closePath(); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill();
  },
];
// ---- the Palace of the Four Kings (China)
const CHINA_ART = [
  // 0 a jade bi disc: a carved ring with a square hole
  (c, col) => {
    shape(c, c => { ell(c, 0, 0, 0.9, 0.9); }, col);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(-0.24, -0.24, 0.48, 0.48); c.restore();
    c.lineWidth = 0.08; c.strokeStyle = col[2]; c.strokeRect(-0.24, -0.24, 0.48, 0.48);
    c.beginPath(); ell(c, 0, 0, 0.66, 0.66); c.lineWidth = 0.05; c.strokeStyle = rgba(col[2], 0.7); c.stroke();
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12 + 0.26; c.beginPath(); ell(c, Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.055, 0.055); c.fillStyle = rgba(col[1], 0.9); c.fill(); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.1, a + 1, a + 5); c.lineWidth = 0.05; c.strokeStyle = col[2]; c.stroke(); }
    c.beginPath(); c.ellipse(-0.42, -0.48, 0.08, 0.2, 0.7, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill();
  },
  // 1 the taiji: dark and light swirling together, in a coloured rim
  (c, col) => {
    shape(c, c => { ell(c, 0, 0, 0.92, 0.92); }, col);
    c.beginPath(); ell(c, 0, 0, 0.74, 0.74); c.fillStyle = '#fbf6ea'; c.fill();
    c.beginPath(); c.arc(0, 0, 0.74, -Math.PI / 2, Math.PI / 2); c.arc(0, 0.37, 0.37, Math.PI / 2, -Math.PI / 2, true); c.arc(0, -0.37, 0.37, Math.PI / 2, -Math.PI / 2); c.closePath();
    c.fillStyle = '#141420'; c.fill();
    c.beginPath(); ell(c, 0, -0.37, 0.12, 0.12); c.fillStyle = '#fbf6ea'; c.fill();
    c.beginPath(); ell(c, 0, 0.37, 0.12, 0.12); c.fillStyle = '#141420'; c.fill();
    c.beginPath(); ell(c, 0, 0, 0.74, 0.74); c.lineWidth = 0.06; c.strokeStyle = col[2]; c.stroke();
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8; line(c, [Math.cos(a) * 0.8, Math.sin(a) * 0.8, Math.cos(a) * 0.88, Math.sin(a) * 0.88], 0.06, col[1]); }
  },
  // 2 the pipa: the lute of the King of the East
  (c, col) => {
    line(c, [0.1, -0.2, 0.62, -0.84], 0.16, col[2]); line(c, [0.1, -0.2, 0.62, -0.84], 0.09, '#a0662a');
    shape(c, c => { c.moveTo(0.56, -0.92); c.lineTo(0.82, -0.78); c.lineTo(0.7, -0.64); c.lineTo(0.5, -0.76); c.closePath(); }, col, 0.06);
    for (const [x, y] of [[0.5, -0.66], [0.6, -0.76], [0.42, -0.58]]) { c.beginPath(); ell(c, x + 0.08, y + 0.04, 0.05, 0.03); c.fillStyle = '#fff0c0'; c.fill(); }
    const body = c => { c.moveTo(0.06, -0.3); c.bezierCurveTo(0.5, -0.1, 0.36, 0.86, -0.34, 0.86); c.bezierCurveTo(-0.84, 0.82, -0.7, 0.1, -0.2, -0.22); c.quadraticCurveTo(-0.06, -0.34, 0.06, -0.3); c.closePath(); };
    shape(c, body, col);
    c.beginPath(); ell(c, -0.18, 0.34, 0.12, 0.08); c.fillStyle = col[2]; c.fill();
    line(c, [-0.34, 0.62, -0.1, 0.62], 0.06, '#ffd34a');
    for (let k = 0; k < 4; k++) line(c, [-0.3 + k * 0.06, 0.62, 0.12 + k * 0.03, -0.3 + k * 0.012], 0.02, '#fff8e0');
    c.beginPath(); c.ellipse(-0.42, 0.3, 0.06, 0.2, 0.4, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill();
  },
  // 3 the pearl umbrella of the King of the North
  (c, col) => {
    line(c, [0, -0.3, 0, 0.92], 0.12, '#3a1a06'); line(c, [0, -0.3, 0, 0.92], 0.06, '#c08a3a');
    shape(c, c => { c.moveTo(-0.92, 0.04); c.quadraticCurveTo(-0.8, -0.78, 0, -0.86); c.quadraticCurveTo(0.8, -0.78, 0.92, 0.04);
      for (let k = 4; k >= 0; k--) { const x0 = -0.92 + (k + 1) * 0.368, x1 = x0 - 0.368; c.quadraticCurveTo((x0 + x1) / 2, -0.12, x1, 0.04); } c.closePath(); }, col);
    for (const x of [-0.55, -0.18, 0.18, 0.55]) line(c, [0, -0.86, x, 0.0], 0.03, rgba(col[2], 0.6));
    line(c, [-0.8, -0.3, 0.8, -0.3], 0.05, '#ffd34a');
    for (let k = 0; k < 6; k++) { const x = -0.92 + k * 0.368; line(c, [x, 0.04, x, 0.3], 0.02, '#fff0c0'); c.beginPath(); ell(c, x, 0.34, 0.06, 0.06); c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 0.02; c.strokeStyle = col[2]; c.stroke(); }
    c.beginPath(); ell(c, 0, -0.92, 0.08, 0.08); c.fillStyle = '#ffd34a'; c.fill();
  },
  // 4 a red paper lantern with gold caps and a tassel
  (c, col) => {
    line(c, [0, -0.98, 0, -0.78], 0.05, '#5a3608');
    for (let k = 0; k < 5; k++) line(c, [-0.08 + k * 0.04, 0.72, -0.12 + k * 0.06, 0.98], 0.04, '#ff3a3a');
    shape(c, c => { ell(c, 0, -0.02, 0.8, 0.66); }, col);
    for (const r of [0.28, 0.56]) { c.beginPath(); c.ellipse(0, -0.02, r, 0.66, 0, -Math.PI / 2, Math.PI / 2); c.ellipse(0, -0.02, r, 0.66, 0, Math.PI / 2, Math.PI * 1.5); c.lineWidth = 0.035; c.strokeStyle = rgba(col[2], 0.6); c.stroke(); }
    for (const y of [-0.72, 0.6]) shape(c, c => { c.moveTo(-0.34, y); c.lineTo(0.34, y); c.lineTo(0.3, y + 0.14); c.lineTo(-0.3, y + 0.14); c.closePath(); }, ['#ffc928', '#fff4b8', '#7a5000'], 0.05);
    c.beginPath(); ell(c, 0, -0.02, 0.24, 0.24); c.fillStyle = '#ffd34a'; c.fill();
    line(c, [-0.12, -0.1, 0.12, -0.1], 0.05, col[2]); line(c, [0, -0.18, 0, 0.12], 0.05, col[2]); line(c, [-0.1, 0.08, 0.1, 0.08], 0.05, col[2]);
    c.beginPath(); c.ellipse(-0.46, -0.2, 0.07, 0.24, 0.2, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill();
  },
  // 5 a Heavenly King: a fierce guardian's face under a golden crown
  (c, col) => {
    shape(c, c => { c.moveTo(-0.7, -0.36); c.lineTo(-0.66, -0.7); c.lineTo(-0.4, -0.56); c.lineTo(-0.2, -0.98); c.lineTo(0, -0.66); c.lineTo(0.2, -0.98); c.lineTo(0.4, -0.56); c.lineTo(0.66, -0.7); c.lineTo(0.7, -0.36); c.closePath(); }, col, 0.08);
    c.beginPath(); ell(c, 0, -0.62, 0.1, 0.1); c.fillStyle = '#30c870'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#0a3a1a'; c.stroke();
    // the face
    c.beginPath(); c.moveTo(-0.6, -0.36); c.lineTo(0.6, -0.36); c.bezierCurveTo(0.66, 0.2, 0.46, 0.6, 0, 0.66); c.bezierCurveTo(-0.46, 0.6, -0.66, 0.2, -0.6, -0.36); c.closePath();
    c.fillStyle = lin(c, 0, -0.36, 0, 0.66, ['#ff8a5a', '#d02a1a', '#7a0a00']); c.fill(); c.lineWidth = 0.08; c.strokeStyle = '#3a0400'; c.stroke();
    // the beard, flaring like flames
    shape(c, c => { c.moveTo(-0.42, 0.36); c.quadraticCurveTo(-0.5, 0.86, -0.2, 0.98); c.lineTo(-0.1, 0.78); c.lineTo(0, 0.98); c.lineTo(0.1, 0.78); c.lineTo(0.2, 0.98); c.quadraticCurveTo(0.5, 0.86, 0.42, 0.36); c.quadraticCurveTo(0, 0.6, -0.42, 0.36); c.closePath(); }, ['#2a2a40', '#6a6a90', '#0a0a14'], 0.05);
    for (const sx of [-1, 1]) {
      line(c, [sx * 0.08, -0.16, sx * 0.44, -0.3], 0.1, '#141414');
      c.beginPath(); ell(c, sx * 0.24, -0.04, 0.13, 0.1); c.fillStyle = '#fffbe0'; c.fill(); c.lineWidth = 0.04; c.strokeStyle = '#141414'; c.stroke();
      c.beginPath(); ell(c, sx * 0.24, -0.04, 0.055, 0.055); c.fillStyle = '#141414'; c.fill();
    }
    c.beginPath(); c.moveTo(-0.24, 0.3); c.quadraticCurveTo(0, 0.18, 0.24, 0.3); c.quadraticCurveTo(0, 0.46, -0.24, 0.3); c.fillStyle = '#3a0400'; c.fill();
    line(c, [-0.14, 0.3, -0.1, 0.38], 0.04, '#fff'); line(c, [0.14, 0.3, 0.1, 0.38], 0.04, '#fff');
  },
  // 6 a white crane, wings raised
  (c, col) => {
    shape(c, c => { c.moveTo(-0.1, 0.1); c.quadraticCurveTo(-0.5, -0.4, -0.96, -0.5); c.quadraticCurveTo(-0.7, -0.2, -0.76, 0.02); c.quadraticCurveTo(-0.5, 0.04, -0.3, 0.28); c.closePath(); }, col, 0.08);
    line(c, [-0.96, -0.5, -0.8, -0.38, -0.76, 0.02], 0.08, '#141420');
    line(c, [0.0, 0.5, -0.12, 0.96], 0.04, '#3a2a2a'); line(c, [0.1, 0.5, 0.16, 0.96], 0.04, '#3a2a2a');
    shape(c, c => { c.moveTo(-0.36, 0.3); c.quadraticCurveTo(-0.1, 0.0, 0.34, 0.08); c.quadraticCurveTo(0.46, -0.3, 0.4, -0.62); c.lineTo(0.5, -0.64); c.quadraticCurveTo(0.6, -0.2, 0.46, 0.24); c.quadraticCurveTo(0.1, 0.62, -0.36, 0.3); c.closePath(); }, col, 0.08);
    shape(c, c => { c.moveTo(0.1, 0.1); c.quadraticCurveTo(0.5, -0.3, 0.96, -0.3); c.quadraticCurveTo(0.7, 0.0, 0.7, 0.2); c.quadraticCurveTo(0.4, 0.2, 0.2, 0.34); c.closePath(); }, col, 0.08);
    line(c, [0.96, -0.3, 0.8, -0.14, 0.7, 0.2], 0.08, '#141420');
    c.beginPath(); ell(c, 0.48, -0.68, 0.1, 0.08); c.fillStyle = '#e02a2a'; c.fill();
    c.beginPath(); c.moveTo(0.54, -0.64); c.lineTo(0.9, -0.56); c.lineTo(0.54, -0.56); c.closePath(); c.fillStyle = '#e0c060'; c.fill();
    c.beginPath(); ell(c, 0.5, -0.62, 0.025, 0.025); c.fillStyle = '#000'; c.fill();
  },
  // 7 WILD: a coiling dragon chasing its flaming pearl
  (c, col) => {
    const body = [-0.62, 0.86, -0.86, 0.36, -0.36, 0.12, 0.28, 0.4, 0.66, 0.08, 0.4, -0.34];
    const curve = () => { c.beginPath(); c.moveTo(body[0], body[1]); c.bezierCurveTo(body[2], body[3], body[4], body[5], -0.04, 0.3); c.bezierCurveTo(body[6], body[7] + 0.2, body[8] + 0.2, body[9], body[10], body[11]); };
    curve(); c.lineCap = 'round'; c.lineWidth = 0.4; c.strokeStyle = col[2]; c.stroke();
    curve(); c.lineWidth = 0.3; c.strokeStyle = col[0]; c.stroke();
    curve(); c.lineWidth = 0.1; c.setLineDash([0.07, 0.07]); c.strokeStyle = '#ffd34a'; c.stroke(); c.setLineDash([]);
    for (let k = 0; k < 6; k++) { const x = -0.8 + k * 0.26, y = 0.2 + Math.sin(k * 1.3) * 0.2; c.beginPath(); c.moveTo(x, y - 0.18); c.lineTo(x + 0.06, y - 0.3); c.lineTo(x + 0.12, y - 0.16); c.fillStyle = '#ffd34a'; c.fill(); }
    // the head
    shape(c, c => { c.moveTo(0.0, -0.36); c.quadraticCurveTo(0.1, -0.74, 0.46, -0.7); c.lineTo(0.8, -0.56); c.quadraticCurveTo(0.9, -0.44, 0.76, -0.36); c.lineTo(0.56, -0.34); c.lineTo(0.7, -0.2); c.quadraticCurveTo(0.4, -0.06, 0.2, -0.16); c.quadraticCurveTo(0.02, -0.14, 0.0, -0.36); c.closePath(); }, col, 0.1);
    line(c, [0.2, -0.64, 0.02, -0.96, -0.12, -0.9], 0.08, '#ffe27a'); line(c, [0.34, -0.68, 0.3, -0.98], 0.07, '#ffe27a');
    c.beginPath(); c.moveTo(0.76, -0.44); c.bezierCurveTo(0.96, -0.5, 0.96, -0.2, 0.86, -0.06); c.lineWidth = 0.035; c.strokeStyle = '#ffe27a'; c.stroke();
    c.beginPath(); c.moveTo(0.62, -0.3); c.bezierCurveTo(0.7, -0.04, 0.5, 0.0, 0.56, 0.18); c.stroke();
    c.beginPath(); ell(c, 0.4, -0.54, 0.07, 0.06); c.fillStyle = '#fff8a0'; c.fill(); c.beginPath(); ell(c, 0.42, -0.54, 0.03, 0.03); c.fillStyle = '#000'; c.fill();
    line(c, [0.58, -0.34, 0.66, -0.3], 0.03, '#fff');
    // the flaming pearl
    const g = c.createRadialGradient(-0.52, -0.52, 0, -0.52, -0.52, 0.3); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#ffe27a'); g.addColorStop(1, 'rgba(255,90,0,0)');
    c.fillStyle = g; c.beginPath(); ell(c, -0.52, -0.52, 0.3, 0.3); c.fill();
    c.beginPath(); ell(c, -0.52, -0.52, 0.13, 0.13); c.fillStyle = lin(c, 0, -0.65, 0, -0.39, ['#ffffff', '#c0e0ff']); c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#3a5a8a'; c.stroke();
  },
  // 8 SCATTER: a string of three lucky coins with a red tassel
  (c, col) => {
    line(c, [0, -0.98, 0, 0.6], 0.07, '#c01818');
    for (let k = 0; k < 6; k++) line(c, [-0.06 + k * 0.025, 0.66, -0.14 + k * 0.055, 0.98], 0.045, k % 2 ? '#ff3a3a' : '#c01818');
    shape(c, c => { c.moveTo(-0.1, 0.56); c.lineTo(0.1, 0.56); c.lineTo(0.08, 0.7); c.lineTo(-0.08, 0.7); c.closePath(); }, col, 0.04);
    for (const [x, y, r] of [[-0.34, -0.46, 0.4], [0.34, -0.1, 0.4], [-0.16, 0.24, 0.36]]) {
      c.beginPath(); ell(c, x, y, r, r); c.lineWidth = 0.08; c.strokeStyle = '#5a3a00'; c.stroke();
      c.fillStyle = lin(c, x - r, y - r, x + r, y + r, ['#fff6c0', '#ffc928', '#a06a00']); c.fill();
      c.beginPath(); ell(c, x, y, r * 0.78, r * 0.78); c.lineWidth = 0.03; c.strokeStyle = '#7a5000'; c.stroke();
      const h = r * 0.24; c.fillStyle = '#c01818'; c.fillRect(x - h, y - h, h * 2, h * 2); c.lineWidth = 0.03; c.strokeStyle = '#5a3a00'; c.strokeRect(x - h, y - h, h * 2, h * 2);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; c.fillStyle = '#7a5000'; c.fillRect(x + Math.cos(a) * r * 0.52 - 0.035, y + Math.sin(a) * r * 0.52 - 0.035, 0.07, 0.07); }
      c.beginPath(); c.ellipse(x - r * 0.45, y - r * 0.45, 0.04, 0.1, 0.7, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fill();
    }
  },
];

// ---- the Sakura Shrine (Japan)
const JAPAN_ART = [
  // 0 bamboo: three stalks with nodes and leaves
  (c, col) => {
    for (const [x, y0, w] of [[-0.42, -0.6, 0.2], [0.42, -0.84, 0.2], [0, -0.98, 0.24]]) {
      shape(c, c => { c.moveTo(x - w / 2, 0.96); c.lineTo(x - w / 2, y0); c.lineTo(x + w / 2, y0); c.lineTo(x + w / 2, 0.96); c.closePath(); }, col, 0.08);
      for (let y = y0 + 0.34; y < 0.9; y += 0.4) { line(c, [x - w / 2 - 0.02, y, x + w / 2 + 0.02, y], 0.06, col[2]); line(c, [x - w / 2, y - 0.04, x + w / 2, y - 0.04], 0.03, col[1]); }
      line(c, [x - w * 0.2, y0 + 0.06, x - w * 0.2, 0.9], 0.03, 'rgba(255,255,255,0.4)');
    }
    const leaf = (x, y, a) => c => { c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a - 0.3) * 0.3, y + Math.sin(a - 0.3) * 0.3, x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5); c.quadraticCurveTo(x + Math.cos(a + 0.3) * 0.3, y + Math.sin(a + 0.3) * 0.3, x, y); c.closePath(); };
    for (const [x, y, a] of [[-0.32, -0.26, -2.6], [-0.32, -0.26, -2.0], [0.52, -0.1, -0.5], [0.52, -0.1, 0.1], [0.1, -0.6, -0.6]]) shape(c, leaf(x, y, a), col, 0.05);
  },
  // 1 a paper crane (origami)
  (c, col) => {
    const tri = (p, f) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) c.lineTo(p[k], p[k + 1]); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 0.04; c.lineJoin = 'round'; c.strokeStyle = col[2]; c.stroke(); };
    tri([-0.1, 0.1, -0.86, -0.8, 0.1, -0.06], col[1]);
    tri([-0.1, 0.1, 0.1, -0.06, 0.3, 0.5, -0.3, 0.5], col[0]);
    tri([0.1, -0.06, 0.92, -0.6, 0.3, 0.5], rgba(col[2], 1));
    tri([0.1, -0.06, 0.92, -0.6, 0.36, 0.12], col[1]);
    tri([-0.3, 0.5, -0.9, 0.1, -0.62, 0.06, -0.12, 0.42], col[0]);
    tri([-0.9, 0.1, -0.98, 0.26, -0.78, 0.2], col[2]);
    tri([0.3, 0.5, 0.86, 0.2, 0.62, 0.62], col[0]);
    line(c, [-0.3, 0.5, 0.3, 0.5], 0.03, rgba(col[2], 0.7));
  },
  // 2 a folding fan with a wave painted on it
  (c, col) => {
    shape(c, c => { c.moveTo(0, 0.74); c.arc(0, 0.74, 1.4, -Math.PI * 0.82, -Math.PI * 0.18); c.lineTo(0, 0.74); c.closePath(); }, col, 0.08);
    c.save(); c.beginPath(); c.moveTo(0, 0.74); c.arc(0, 0.74, 1.4, -Math.PI * 0.82, -Math.PI * 0.18); c.closePath(); c.clip();
    c.beginPath(); ell(c, 0, 0.74, 0.52, 0.52); c.fillStyle = '#2a1a10'; c.fill();
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(-0.4 + k * 0.4, -0.2, 0.2, Math.PI, 0); c.lineWidth = 0.06; c.strokeStyle = '#ffffff'; c.stroke(); c.beginPath(); c.arc(-0.4 + k * 0.4, -0.2, 0.1, Math.PI, 0); c.lineWidth = 0.04; c.stroke(); }
    c.beginPath(); ell(c, 0.36, -0.46, 0.14, 0.14); c.fillStyle = '#e8302a'; c.fill();
    for (let k = 0; k <= 10; k++) { const a = -Math.PI * 0.82 + k * Math.PI * 0.064; line(c, [Math.cos(a) * 0.52, 0.74 + Math.sin(a) * 0.52, Math.cos(a) * 1.4, 0.74 + Math.sin(a) * 1.4], 0.025, rgba(col[2], 0.55)); }
    c.restore();
    c.beginPath(); ell(c, 0, 0.74, 0.08, 0.08); c.fillStyle = '#ffd34a'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#5a3608'; c.stroke();
  },
  // 3 a kitsune (fox) mask: white with painted markings
  (c, col) => {
    const face = c => { c.moveTo(0, 0.92); c.quadraticCurveTo(-0.24, 0.6, -0.6, 0.1); c.lineTo(-0.8, -0.96); c.lineTo(-0.3, -0.5); c.quadraticCurveTo(0, -0.6, 0.3, -0.5); c.lineTo(0.8, -0.96); c.lineTo(0.6, 0.1); c.quadraticCurveTo(0.24, 0.6, 0, 0.92); c.closePath(); };
    shape(c, face, ['#ffffff', '#ffffff', '#3a2a4a']);
    c.beginPath(); face(c); c.fillStyle = lin(c, 0, -1, 0, 1, ['rgba(255,255,255,0)', rgba(col[1], 0.25)]); c.fill();
    for (const sx of [-1, 1]) {
      c.beginPath(); c.moveTo(sx * 0.7, -0.8); c.lineTo(sx * 0.42, -0.52); c.lineTo(sx * 0.62, -0.2); c.closePath(); c.fillStyle = col[0]; c.fill();
      c.beginPath(); c.moveTo(sx * 0.12, -0.12); c.quadraticCurveTo(sx * 0.3, -0.26, sx * 0.5, -0.2); c.quadraticCurveTo(sx * 0.32, -0.04, sx * 0.12, -0.12); c.fillStyle = '#141420'; c.fill();
      line(c, [sx * 0.12, -0.14, sx * 0.54, -0.28], 0.05, '#e8302a');
      line(c, [sx * 0.2, 0.2, sx * 0.5, 0.1], 0.04, col[0]); line(c, [sx * 0.18, 0.3, sx * 0.46, 0.3], 0.04, col[0]);
    }
    c.beginPath(); c.moveTo(-0.12, -0.46); c.quadraticCurveTo(0, -0.3, 0.12, -0.46); c.quadraticCurveTo(0, -0.6, -0.12, -0.46); c.fillStyle = '#e8302a'; c.fill();
    c.beginPath(); ell(c, 0, 0.7, 0.08, 0.06); c.fillStyle = '#141420'; c.fill();
  },
  // 4 a koi carp, orange and white
  (c, col) => {
    shape(c, c => { c.moveTo(-0.54, 0.4); c.quadraticCurveTo(-0.96, 0.6, -0.92, 0.96); c.quadraticCurveTo(-0.6, 0.76, -0.4, 0.82); c.quadraticCurveTo(-0.5, 0.6, -0.4, 0.5); c.closePath(); }, col, 0.07);
    const body = c => { c.moveTo(-0.5, 0.5); c.bezierCurveTo(-0.3, 0.0, 0.0, -0.4, 0.4, -0.7); c.quadraticCurveTo(0.7, -0.86, 0.76, -0.56); c.bezierCurveTo(0.74, -0.2, 0.2, 0.3, -0.36, 0.6); c.closePath(); };
    shape(c, body, col);
    c.save(); c.beginPath(); body(c); c.clip();
    for (const [x, y, r] of [[0.2, -0.3, 0.22], [-0.2, 0.2, 0.16], [0.56, -0.66, 0.14]]) { c.beginPath(); ell(c, x, y, r, r * 0.8); c.fillStyle = '#ffffff'; c.fill(); }
    c.restore();
    for (const [x, y, a] of [[0.2, -0.12, 0.6], [-0.06, 0.06, 2.4]]) { c.beginPath(); c.ellipse(x, y, 0.2, 0.07, a, 0, TAU); c.fillStyle = rgba(col[1], 0.9); c.fill(); c.lineWidth = 0.03; c.strokeStyle = col[2]; c.stroke(); }
    c.beginPath(); ell(c, 0.6, -0.62, 0.05, 0.05); c.fillStyle = '#141414'; c.fill();
    line(c, [0.74, -0.5, 0.9, -0.36], 0.025, col[2]); line(c, [0.72, -0.46, 0.84, -0.26], 0.025, col[2]);
    for (const [x, y] of [[0.84, 0.2], [0.66, 0.46], [0.9, 0.62]]) { c.beginPath(); ell(c, x, y, 0.06, 0.06); c.lineWidth = 0.03; c.strokeStyle = 'rgba(200,240,255,0.8)'; c.stroke(); }
  },
  // 5 an Oni mask: red face, golden horns, fangs and wild white hair
  (c, col) => {
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) line(c, [sx * 0.5, -0.4 + k * 0.22, sx * (0.92 - k * 0.04), -0.5 + k * 0.32], 0.12, '#f0f0f8');
    for (const sx of [-1, 1]) shape(c, c => { c.moveTo(sx * 0.22, -0.56); c.quadraticCurveTo(sx * 0.34, -0.86, sx * 0.2, -0.98); c.quadraticCurveTo(sx * 0.56, -0.84, sx * 0.48, -0.46); c.closePath(); }, ['#ffc928', '#fff4b8', '#7a5000'], 0.06);
    shape(c, c => { c.moveTo(-0.56, -0.4); c.quadraticCurveTo(0, -0.8, 0.56, -0.4); c.bezierCurveTo(0.7, 0.2, 0.5, 0.86, 0, 0.88); c.bezierCurveTo(-0.5, 0.86, -0.7, 0.2, -0.56, -0.4); c.closePath(); }, col);
    for (const sx of [-1, 1]) {
      line(c, [sx * 0.06, -0.28, sx * 0.46, -0.4], 0.12, '#141414');
      c.beginPath(); c.moveTo(sx * 0.1, -0.16); c.quadraticCurveTo(sx * 0.3, -0.3, sx * 0.46, -0.16); c.quadraticCurveTo(sx * 0.3, -0.02, sx * 0.1, -0.16); c.fillStyle = '#ffe27a'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#141414'; c.stroke();
      c.beginPath(); ell(c, sx * 0.28, -0.16, 0.05, 0.05); c.fillStyle = '#141414'; c.fill();
    }
    c.beginPath(); c.moveTo(-0.36, 0.36); c.quadraticCurveTo(0, 0.2, 0.36, 0.36); c.quadraticCurveTo(0.3, 0.7, 0, 0.72); c.quadraticCurveTo(-0.3, 0.7, -0.36, 0.36); c.closePath(); c.fillStyle = '#3a0404'; c.fill();
    for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 0.22, 0.32); c.lineTo(sx * 0.3, 0.32); c.lineTo(sx * 0.24, 0.12); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.moveTo(sx * 0.14, 0.7); c.lineTo(sx * 0.24, 0.64); c.lineTo(sx * 0.18, 0.88); c.closePath(); c.fill(); }
    c.beginPath(); ell(c, 0, 0.12, 0.1, 0.07); c.fillStyle = rgba(col[2], 0.8); c.fill();
  },
  // 6 a sakura (cherry) blossom
  (c, col) => {
    for (let k = 0; k < 5; k++) {
      const a = k * TAU / 5 - Math.PI / 2;
      c.save(); c.rotate(a + Math.PI / 2);
      shape(c, c => { c.moveTo(0, -0.1); c.bezierCurveTo(-0.5, -0.3, -0.46, -0.9, -0.12, -0.94); c.lineTo(0, -0.82); c.lineTo(0.12, -0.94); c.bezierCurveTo(0.46, -0.9, 0.5, -0.3, 0, -0.1); c.closePath(); }, col, 0.07);
      const g = c.createRadialGradient(0, -0.1, 0, 0, -0.1, 0.5); g.addColorStop(0, 'rgba(255,80,150,0.8)'); g.addColorStop(1, 'rgba(255,80,150,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -0.1); c.bezierCurveTo(-0.5, -0.3, -0.46, -0.9, -0.12, -0.94); c.lineTo(0, -0.82); c.lineTo(0.12, -0.94); c.bezierCurveTo(0.46, -0.9, 0.5, -0.3, 0, -0.1); c.fill();
      line(c, [0, -0.14, 0, -0.42], 0.03, '#c0306a');
      c.beginPath(); ell(c, 0, -0.44, 0.04, 0.04); c.fillStyle = '#ffd34a'; c.fill();
      c.restore();
    }
    c.beginPath(); ell(c, 0, 0, 0.14, 0.14); c.fillStyle = '#ffd34a'; c.fill(); c.lineWidth = 0.04; c.strokeStyle = '#a0306a'; c.stroke();
  },
  // 7 WILD: a vermilion torii gate in a glow
  (c, col) => {
    const g = c.createRadialGradient(0, -0.1, 0.05, 0, 0, 1); g.addColorStop(0, 'rgba(255,240,200,0.75)'); g.addColorStop(1, 'rgba(255,120,60,0)');
    c.fillStyle = g; c.beginPath(); ell(c, 0, 0, 0.98, 0.98); c.fill();
    for (const sx of [-1, 1]) shape(c, c => { c.moveTo(sx * 0.5, -0.52); c.lineTo(sx * 0.66, 0.9); c.lineTo(sx * 0.48, 0.9); c.lineTo(sx * 0.36, -0.52); c.closePath(); }, col, 0.08);
    for (const sx of [-1, 1]) { c.fillStyle = '#1a1a1a'; c.fillRect(sx * 0.57 - 0.12, 0.78, 0.24, 0.14); }
    shape(c, c => { c.moveTo(-0.72, -0.4); c.lineTo(0.72, -0.4); c.lineTo(0.72, -0.28); c.lineTo(-0.72, -0.28); c.closePath(); }, col, 0.07);
    shape(c, c => { c.moveTo(-0.98, -0.86); c.quadraticCurveTo(0, -0.64, 0.98, -0.86); c.lineTo(0.9, -0.64); c.quadraticCurveTo(0, -0.5, -0.9, -0.64); c.closePath(); }, ['#2a1a1a', '#6a4a4a', '#0a0404'], 0.06);
    shape(c, c => { c.moveTo(-0.86, -0.64); c.quadraticCurveTo(0, -0.5, 0.86, -0.64); c.lineTo(0.82, -0.52); c.quadraticCurveTo(0, -0.42, -0.82, -0.52); c.closePath(); }, col, 0.05);
    shape(c, c => { c.moveTo(-0.12, -0.52); c.lineTo(0.12, -0.52); c.lineTo(0.12, -0.32); c.lineTo(-0.12, -0.32); c.closePath(); }, ['#ffc928', '#fff4b8', '#7a5000'], 0.04);
  },
  // 8 SCATTER: a golden shrine bell on a red-and-white rope
  (c, col) => {
    line(c, [0, -0.98, 0, -0.4], 0.12, '#c01818'); line(c, [0, -0.98, 0, -0.4], 0.05, '#ffffff');
    for (let k = 0; k < 5; k++) line(c, [-0.04 + k * 0.02, 0.62, -0.2 + k * 0.1, 0.98], 0.05, k % 2 ? '#ffffff' : '#e02a2a');
    shape(c, c => { ell(c, 0, 0.1, 0.62, 0.58); }, ['#ffc928', '#fff4b8', '#7a5000']);
    c.beginPath(); c.moveTo(-0.5, 0.2); c.quadraticCurveTo(0, 0.38, 0.5, 0.2); c.lineWidth = 0.05; c.strokeStyle = '#7a5000'; c.stroke();
    c.beginPath(); c.moveTo(-0.24, 0.36); c.lineTo(0.24, 0.36); c.lineTo(0.24, 0.42); c.lineTo(-0.24, 0.42); c.closePath(); c.fillStyle = '#3a2000'; c.fill();
    c.beginPath(); ell(c, 0, 0.5, 0.06, 0.06); c.fillStyle = '#3a2000'; c.fill();
    shape(c, c => { c.moveTo(-0.16, -0.52); c.lineTo(0.16, -0.52); c.lineTo(0.1, -0.4); c.lineTo(-0.1, -0.4); c.closePath(); }, col, 0.04);
    c.beginPath(); c.ellipse(-0.3, -0.12, 0.08, 0.2, 0.6, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.65)'; c.fill();
  },
];
const ATLANTIS_ART = [
  // 0 a scallop shell: a ridged fan with two little ears at the hinge
  (c, col) => {
    const P = (a, r) => [Math.cos(a) * r, 0.5 + Math.sin(a) * r], a0 = -Math.PI * 0.84, a1 = -Math.PI * 0.16, n = 7;
    const fan = c => {
      c.moveTo(-0.22, 0.66); c.lineTo(...P(a0, 1.04));
      for (let k = 0; k < n; k++) { const m = a0 + (a1 - a0) * (k + 0.5) / n, e = a0 + (a1 - a0) * (k + 1) / n; c.quadraticCurveTo(...P(m, 1.2), ...P(e, 1.04)); }
      c.lineTo(0.22, 0.66); c.closePath();
    };
    for (const sx of [-1, 1]) shape(c, c => { c.moveTo(sx * 0.14, 0.52); c.lineTo(sx * 0.46, 0.52); c.lineTo(sx * 0.4, 0.84); c.lineTo(sx * 0.14, 0.8); c.closePath(); }, col, 0.06);
    shape(c, fan, col);
    c.save(); c.beginPath(); fan(c); c.clip();
    for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; line(c, [0, 0.66, ...P(a, 1.1)], 0.05, rgba(col[2], 0.5)); }
    for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * (k + 0.5) / n; line(c, [0, 0.6, ...P(a, 1.0)], 0.04, rgba(col[1], 0.5)); }
    c.restore();
  },
  // 1 a seahorse: curled tail, little crest and a long snout
  (c, col) => {
    const body = c => {
      c.moveTo(-0.08, -0.74); c.quadraticCurveTo(0.12, -0.86, 0.24, -0.72); c.lineTo(0.66, -0.62); c.lineTo(0.66, -0.48); c.lineTo(0.24, -0.46);
      c.quadraticCurveTo(0.14, -0.3, 0.3, -0.1); c.bezierCurveTo(0.52, 0.12, 0.42, 0.46, 0.12, 0.5);
      c.bezierCurveTo(-0.14, 0.56, -0.1, 0.9, 0.16, 0.88); c.quadraticCurveTo(0.32, 0.84, 0.26, 0.7);
      c.quadraticCurveTo(0.2, 0.62, 0.1, 0.7); c.quadraticCurveTo(0.06, 0.62, 0.14, 0.62); c.bezierCurveTo(-0.34, 0.86, -0.34, 0.44, -0.22, 0.36);
      c.bezierCurveTo(-0.18, 0.1, -0.36, -0.2, -0.26, -0.42); c.quadraticCurveTo(-0.24, -0.66, -0.08, -0.74); c.closePath();
    };
    shape(c, c => { c.moveTo(-0.24, -0.3); c.quadraticCurveTo(-0.62, -0.16, -0.5, 0.1); c.quadraticCurveTo(-0.36, 0.02, -0.24, 0.06); c.closePath(); }, [col[1], '#ffffff', col[2]], 0.05);
    shape(c, body, col);
    for (const [x, y] of [[-0.06, -0.78], [0.06, -0.84], [0.16, -0.8]]) shape(c, c => { c.moveTo(x - 0.05, y + 0.06); c.lineTo(x, y - 0.12); c.lineTo(x + 0.05, y + 0.06); c.closePath(); }, col, 0.03);
    for (let k = 0; k < 5; k++) { const y = -0.12 + k * 0.12; line(c, [0.3 - k * 0.02, y, 0.42 - k * 0.04, y + 0.03], 0.035, rgba(col[2], 0.6)); }
    c.beginPath(); ell(c, 0.14, -0.6, 0.07, 0.07); c.fillStyle = '#ffffff'; c.fill(); c.beginPath(); ell(c, 0.15, -0.6, 0.035, 0.035); c.fillStyle = '#0a1a1a'; c.fill();
  },
  // 2 a starfish with dotted arms
  (c, col) => {
    const star = c => {
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + k * TAU / 5, b = a + TAU / 10, tip = [Math.cos(a) * 0.96, Math.sin(a) * 0.96 + 0.06], dip = [Math.cos(b) * 0.38, Math.sin(b) * 0.38 + 0.06];
        if (!k) c.moveTo(Math.cos(a - 0.12) * 0.9, Math.sin(a - 0.12) * 0.9 + 0.06);
        c.quadraticCurveTo(tip[0] * 1.08, tip[1] * 1.08, Math.cos(a + 0.12) * 0.9, Math.sin(a + 0.12) * 0.9 + 0.06);
        c.quadraticCurveTo(dip[0] * 0.9, dip[1] * 0.9, Math.cos(a + TAU / 5 - 0.12) * 0.9, Math.sin(a + TAU / 5 - 0.12) * 0.9 + 0.06);
      }
      c.closePath();
    };
    shape(c, star, col);
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + k * TAU / 5;
      line(c, [0, 0.06, Math.cos(a) * 0.74, Math.sin(a) * 0.74 + 0.06], 0.06, rgba(col[2], 0.45));
      for (let j = 1; j <= 3; j++) { c.beginPath(); ell(c, Math.cos(a) * j * 0.2, Math.sin(a) * j * 0.2 + 0.06, 0.045, 0.045); c.fillStyle = rgba(col[1], 0.9); c.fill(); }
    }
    c.beginPath(); ell(c, 0, 0.06, 0.1, 0.1); c.fillStyle = col[1]; c.fill();
  },
  // 3 a glowing jellyfish trailing wavy tentacles
  (c, col) => {
    const g = c.createRadialGradient(0, -0.2, 0.05, 0, -0.1, 0.95); g.addColorStop(0, rgba(col[1], 0.45)); g.addColorStop(1, rgba(col[0], 0));
    c.fillStyle = g; c.beginPath(); ell(c, 0, -0.1, 0.95, 0.95); c.fill();
    for (let k = 0; k < 5; k++) {
      const x0 = -0.5 + k * 0.25; c.beginPath(); c.moveTo(x0, 0.02);
      for (let j = 1; j <= 8; j++) c.lineTo(x0 + Math.sin(j * 1.1 + k) * 0.08, 0.02 + j * 0.11);
      c.lineWidth = k % 2 ? 0.05 : 0.07; c.strokeStyle = rgba(k % 2 ? col[1] : col[0], 0.85); c.lineCap = 'round'; c.stroke();
    }
    const dome = c => { c.moveTo(-0.76, 0.04); c.bezierCurveTo(-0.8, -0.9, 0.8, -0.9, 0.76, 0.04); for (let k = 0; k < 4; k++) { const x1 = 0.76 - (k + 1) * 0.38; c.quadraticCurveTo(x1 + 0.19, 0.18, x1, 0.04); } c.closePath(); };
    shape(c, dome, col);
    c.save(); c.beginPath(); dome(c); c.clip();
    for (const [x, y, r] of [[-0.3, -0.3, 0.12], [0.16, -0.42, 0.09], [0.36, -0.16, 0.08], [-0.04, -0.12, 0.1]]) { c.beginPath(); ell(c, x, y, r, r); c.fillStyle = rgba(col[1], 0.55); c.fill(); }
    c.restore();
    c.beginPath(); c.ellipse(-0.36, -0.46, 0.1, 0.2, 0.7, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill();
  },
  // 4 a nautilus shell: a striped spiral with a dark opening
  (c, col) => {
    const shell = c => { ell(c, 0.06, 0.04, 0.86, 0.8); };
    shape(c, shell, col);
    c.save(); c.beginPath(); shell(c); c.clip();
    for (let k = 0; k < 9; k++) { const a = -Math.PI * 0.9 + k * 0.33; c.beginPath(); c.moveTo(0.12, 0.08); c.quadraticCurveTo(0.12 + Math.cos(a + 0.4) * 0.6, 0.08 + Math.sin(a + 0.4) * 0.6, 0.12 + Math.cos(a) * 1.0, 0.08 + Math.sin(a) * 1.0); c.lineWidth = 0.1; c.strokeStyle = rgba('#a0501a', 0.55); c.stroke(); }
    c.restore();
    c.beginPath(); for (let t = 0; t <= 1; t += 0.02) { const a = t * TAU * 1.6, r = 0.05 + t * 0.62, x = 0.12 + Math.cos(a) * r, y = 0.08 + Math.sin(a) * r * 0.94; t ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.lineWidth = 0.05; c.strokeStyle = col[2]; c.stroke();
    c.beginPath(); c.ellipse(-0.56, 0.24, 0.24, 0.42, 0.3, 0, TAU); c.fillStyle = '#2a1408'; c.fill(); c.lineWidth = 0.05; c.strokeStyle = col[1]; c.stroke();
    c.beginPath(); c.ellipse(0.3, -0.4, 0.2, 0.08, -0.5, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill();
  },
  // 5 the Sea King's crown: wave-shaped points tipped with pearls, a band of sea gems
  (c, col) => {
    const pts = [[-0.8, 0.66], [-0.8, 0.12], [-0.94, -0.5], [-0.5, -0.06], [-0.32, -0.72], [-0.12, -0.12], [0, -0.92], [0.12, -0.12], [0.32, -0.72], [0.5, -0.06], [0.94, -0.5], [0.8, 0.12], [0.8, 0.66]];
    shape(c, c => { c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.closePath(); }, col);
    shape(c, c => { c.moveTo(-0.86, 0.3); c.lineTo(0.86, 0.3); c.lineTo(0.86, 0.72); c.lineTo(-0.86, 0.72); c.closePath(); }, col, 0.08);
    for (const [x, y] of [[-0.94, -0.5], [-0.32, -0.72], [0, -0.92], [0.32, -0.72], [0.94, -0.5]]) { c.beginPath(); ell(c, x, y, 0.1, 0.1); c.fillStyle = '#f4f0ff'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = '#6a5a8a'; c.stroke(); c.beginPath(); ell(c, x - 0.03, y - 0.03, 0.03, 0.03); c.fillStyle = '#ffffff'; c.fill(); }
    for (const [x, gc] of [[-0.52, '#ff5a8a'], [0, '#30e8ff'], [0.52, '#ff5a8a']]) { c.beginPath(); c.ellipse(x, 0.51, x ? 0.12 : 0.16, 0.13, 0, 0, TAU); c.fillStyle = gc; c.fill(); c.lineWidth = 0.04; c.strokeStyle = '#5a3a00'; c.stroke(); c.beginPath(); ell(c, x - 0.04, 0.46, 0.035, 0.035); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fill(); }
  },
  // 6 a glowing orichalcum crystal with two small ones beside it
  (c, col) => {
    const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 1); g.addColorStop(0, rgba(col[1], 0.55)); g.addColorStop(1, rgba(col[0], 0));
    c.fillStyle = g; c.beginPath(); ell(c, 0, 0, 0.98, 0.98); c.fill();
    const gem = (x, y, w, h) => c => { c.moveTo(x, y - h); c.lineTo(x + w, y - h * 0.55); c.lineTo(x + w, y + h * 0.6); c.lineTo(x, y + h); c.lineTo(x - w, y + h * 0.6); c.lineTo(x - w, y - h * 0.55); c.closePath(); };
    for (const sx of [-1, 1]) shape(c, gem(sx * 0.5, 0.36, 0.17, 0.48), col, 0.06);
    shape(c, gem(0, 0, 0.36, 0.94), col, 0.08);
    c.beginPath(); c.moveTo(0, -0.94); c.lineTo(-0.36, -0.52); c.lineTo(-0.36, 0.56); c.lineTo(0, 0.94); c.lineTo(-0.1, 0.5); c.lineTo(-0.1, -0.5); c.closePath(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fill();
    line(c, [0, -0.94, 0.1, -0.5, 0.1, 0.5, 0, 0.94], 0.03, rgba(col[2], 0.6));
    line(c, [-0.36, -0.52, -0.1, -0.5, 0.1, -0.5, 0.36, -0.52], 0.03, rgba(col[2], 0.5));
  },
  // 7 WILD: the golden trident of Atlantis, a sea gem at its heart, in a swirl of glowing water
  (c, col) => {
    const g = c.createRadialGradient(0, -0.2, 0.05, 0, 0, 1); g.addColorStop(0, 'rgba(220,255,250,0.75)'); g.addColorStop(1, 'rgba(40,220,230,0)');
    c.fillStyle = g; c.beginPath(); ell(c, 0, 0, 0.98, 0.98); c.fill();
    c.beginPath(); c.ellipse(0, 0.2, 0.86, 0.3, -0.2, 0.3, Math.PI * 1.7); c.lineWidth = 0.07; c.strokeStyle = 'rgba(120,250,240,0.75)'; c.stroke();
    shape(c, c => { c.moveTo(-0.07, -0.2); c.lineTo(0.07, -0.2); c.lineTo(0.07, 0.96); c.lineTo(-0.07, 0.96); c.closePath(); }, col, 0.06);
    shape(c, c => { c.moveTo(-0.6, -0.34); c.quadraticCurveTo(0, 0.08, 0.6, -0.34); c.lineTo(0.54, -0.18); c.quadraticCurveTo(0, 0.2, -0.54, -0.18); c.closePath(); }, col, 0.06);
    for (const sx of [-1, 1]) shape(c, c => { c.moveTo(sx * 0.5, -0.26); c.lineTo(sx * 0.64, -0.3); c.lineTo(sx * 0.64, -0.68); c.lineTo(sx * 0.76, -0.64); c.lineTo(sx * 0.58, -0.98); c.lineTo(sx * 0.42, -0.64); c.lineTo(sx * 0.52, -0.68); c.closePath(); }, col, 0.06);
    shape(c, c => { c.moveTo(-0.07, -0.08); c.lineTo(0.07, -0.08); c.lineTo(0.07, -0.68); c.lineTo(0.18, -0.64); c.lineTo(0, -0.99); c.lineTo(-0.18, -0.64); c.lineTo(-0.07, -0.68); c.closePath(); }, col, 0.06);
    c.beginPath(); ell(c, 0, -0.06, 0.13, 0.13); c.fillStyle = '#30e8ff'; c.fill(); c.lineWidth = 0.04; c.strokeStyle = '#6a4a00'; c.stroke();
    c.beginPath(); ell(c, -0.04, -0.1, 0.04, 0.04); c.fillStyle = '#ffffff'; c.fill();
    c.beginPath(); c.ellipse(0, 0.2, 0.86, 0.3, -0.2, -0.6, 0.3); c.lineWidth = 0.07; c.strokeStyle = 'rgba(120,250,240,0.9)'; c.stroke();
  },
  // 8 SCATTER: a moon pearl glowing in an open clam
  (c, col) => {
    const sh = ['#7a8ad8', '#d8e0ff', '#1a2050'];
    shape(c, c => { c.moveTo(-0.86, 0.04); c.bezierCurveTo(-0.8, -0.86, 0.8, -0.86, 0.86, 0.04); c.lineTo(0.6, 0.2); c.lineTo(-0.6, 0.2); c.closePath(); }, sh, 0.08);
    for (let k = 0; k < 6; k++) { const x = -0.6 + k * 0.24; line(c, [x * 0.4, 0.12, x * 1.2, -0.56 + Math.abs(x) * 0.5], 0.04, rgba(sh[2], 0.4)); }
    const g = c.createRadialGradient(0, 0.1, 0.05, 0, 0.1, 0.8); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(200,190,255,0)');
    c.fillStyle = g; c.beginPath(); ell(c, 0, 0.1, 0.8, 0.8); c.fill();
    shape(c, c => { c.moveTo(-0.94, 0.34); c.lineTo(0.94, 0.34); c.bezierCurveTo(0.86, 0.96, -0.86, 0.96, -0.94, 0.34); c.closePath(); }, sh, 0.08);
    for (let k = 0; k < 6; k++) { const x = -0.6 + k * 0.24; line(c, [x * 0.5, 0.4, x * 1.15, 0.86 - Math.abs(x) * 0.3], 0.04, rgba(sh[2], 0.4)); }
    const pg = c.createRadialGradient(-0.12, 0.02, 0.02, 0, 0.14, 0.42); pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.55, col[0]); pg.addColorStop(1, col[2]);
    c.beginPath(); ell(c, 0, 0.14, 0.4, 0.4); c.fillStyle = pg; c.fill(); c.lineWidth = 0.03; c.strokeStyle = col[2]; c.stroke();
    c.beginPath(); ell(c, -0.14, 0.0, 0.1, 0.07); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill();
  },
];
const ART = { egypt: SYMBOL_ART, olympus: OLYMPUS_ART, asgard: ASGARD_ART, china: CHINA_ART, japan: JAPAN_ART, atlantis: ATLANTIS_ART };

// Arlo's own symbols: pixel art in sprites/<table>/00.png .. 08.png, and the 3D look in sprites3d/<table>/ for the
// tables in ART_3D. Each table's drawn art above stands in until its pictures have loaded (or if one can't load), so
// the game always has a symbol to show. SYM_IMG[style][table][symbol].
const ART_3D = ['egypt', 'olympus', 'asgard', 'china', 'japan', 'atlantis'];
const SYM_IMG = { pixel: {}, '3d': {} };
/** What unlocks on each table's customize panel, by the best score on that table. Change the numbers here.
 *  Every table starts on its 3D art (pixel art where it has no 3D yet) and its first tune. */
const CUSTOM_GOALS = { tune2: 10000, pixel: 20000, tune3: 30000 };
const custOpen = (id, what) => TEST_ALL_TABLES || ((SAVE.got || {})[id] || []).includes(what); // opened one per round: nextUnlock in game.js
/** A table's extras and their goals, for nextUnlock (game.js): two tunes, and the pixel art where it has 3D art. */
const custItems = id => ['tune2', 'pixel', 'tune3'].filter(w => w !== 'pixel' || ART_3D.includes(id)).map(what => ({ what, score: CUSTOM_GOALS[what] }));
const tuneOpen = (id, k) => k === 0 || custOpen(id, 'tune' + (k + 1));
const pixelOpen = id => !ART_3D.includes(id) || custOpen(id, 'pixel');
/** How many of a table's unlocks are open (shown as NEW on its card until its panel is opened). */
const custCount = id => (tuneOpen(id, 1) ? 1 : 0) + (tuneOpen(id, 2) ? 1 : 0) + (ART_3D.includes(id) && pixelOpen(id) ? 1 : 0);
/** The art style a table shows: '3d', or 'pixel' once unlocked and picked (or where there's no 3D art yet). */
function artStyle(id) {
  if (!ART_3D.includes(id)) return 'pixel';
  return SAVE.style && SAVE.style[id] === 'pixel' && pixelOpen(id) ? 'pixel' : '3d';
}
/** Each table has three tunes: 0 is its first, 1 and 2 unlock. SAVE.tune[table] is the one picked. */
function tuneIndex(id) { const k = SAVE.tune && SAVE.tune[id]; return Number.isInteger(k) && k > 0 && k < 3 && tuneOpen(id, k) ? k : 0; }
const tuneId = (id, k) => k ? id + (k + 1) : id;
const tuneFor = id => tuneId(id, tuneIndex(id));
/** Redraws every symbol and background cache, after the art style changes. */
function redrawArt() {
  for (const k in HUGE) delete HUGE[k]; for (const k in TSPR) delete TSPR[k];
  if (SPR) build();
}
function loadSymbolArt() {
  if (typeof Image === 'undefined') return;
  let timer = 0;
  const loaded = () => { // once the pictures arrive, redraw every symbol cache with them
    clearTimeout(timer);
    timer = setTimeout(() => { for (const k in HUGE) delete HUGE[k]; for (const k in TSPR) delete TSPR[k]; if (SPR) build(); }, 80);
  };
  const load = (style, dir, id) => {
    SYM_IMG[style][id] = [];
    for (let s = 0; s < NSYM; s++) {
      const im = new Image(); im.onload = loaded; im.src = dir + '/' + id + '/' + String(s).padStart(2, '0') + '.png';
      SYM_IMG[style][id].push(im);
    }
  };
  for (const id of Object.keys(THEMES)) load('pixel', 'sprites', id);
  for (const id of ART_3D) load('3d', 'sprites3d', id);
}
/** Makes a background picture slightly blocky, to match the pixel-art symbols: shrunk, then blown back up unsmoothed. */
function pixelate(c, b = Math.max(2, Math.round(3 * L.u))) {
  const w = Math.max(1, Math.round(c.width / b)), h = Math.max(1, Math.round(c.height / b)), s = canvas(w, h), sx = s.getContext('2d');
  sx.imageSmoothingEnabled = true; sx.imageSmoothingQuality = 'high'; sx.drawImage(c, 0, 0, w, h);
  const x = c.getContext('2d'); x.save(); x.clearRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false;
  x.drawImage(s, 0, 0, c.width, c.height); x.restore();
  return c;
}
const symImage = s => {
  const ok = im => im && im.complete && im.naturalWidth > 0 ? im : null, a = SYM_IMG[artStyle(THEME.id)][THEME.id], p = SYM_IMG.pixel[THEME.id];
  return ok(a && a[s]) || ok(p && p[s]); // the pixel art stands in while the 3D art loads
};

/** One symbol drawn into a new square canvas of n pixels. variant: 'plain' | 'power' | 'cross' | 'big' */
function symbolSprite(s, n, variant = 'plain') {
  const c = canvas(n, n), x = c.getContext('2d'), col = THEME.sym[s], art = ART[THEME.id];
  x.translate(n / 2, n / 2);
  const r = n * (variant === 'big' ? 0.41 : 0.39); // a touch smaller: the piece's thickness shows under it
  if (variant === 'power') { // a hot glowing halo
    const g = x.createRadialGradient(0, 0, r * 0.3, 0, 0, n * 0.5);
    g.addColorStop(0, rgba(col[1], 0.95)); g.addColorStop(0.55, rgba(col[0], 0.6)); g.addColorStop(1, rgba(col[0], 0));
    x.fillStyle = g; x.fillRect(-n / 2, -n / 2, n, n);
  }
  if (variant === 'cross') { // a plus of light behind
    x.fillStyle = lin(x, -n / 2, 0, n / 2, 0, ['rgba(255,255,255,0)', 'rgba(255,250,220,0.85)', 'rgba(255,255,255,0)']);
    x.fillRect(-n / 2, -n * 0.1, n, n * 0.2);
    x.fillStyle = lin(x, 0, -n / 2, 0, n / 2, ['rgba(255,255,255,0)', 'rgba(255,250,220,0.85)', 'rgba(255,255,255,0)']);
    x.fillRect(-n * 0.1, -n / 2, n * 0.2, n);
  }
  const pic = symImage(s);
  if (pic) { // Arlo's picture: already shaded, so no gloss or added body; just a soft glow and a shadow under it
    const lay = canvas(n, n), lx = lay.getContext('2d'), m = r * 2 * (variant === 'power' ? 0.94 : 1.12);
    lx.imageSmoothingEnabled = true; lx.imageSmoothingQuality = 'high';
    lx.drawImage(pic, (n - m) / 2, (n - m) / 2, m, m);
    const blur = Math.max(1, n * 0.03);
    x.save(); x.globalAlpha = variant === 'big' ? 0.45 : 0.3; x.filter = 'blur(' + blur * 2 + 'px)';
    x.drawImage(tinted(lay, col[0]), -n / 2, -n / 2); x.restore();
    // a mild drop shadow down and to the right, nearly crisp so it suits the pixel art
    x.save(); x.globalAlpha = 0.42; x.filter = 'blur(' + Math.max(0.5, n * 0.008) + 'px)';
    x.drawImage(tinted(lay, '#000000'), -n / 2 + n * 0.04, -n / 2 + n * 0.05); x.restore();
    x.drawImage(lay, -n / 2, -n / 2);
    if (variant === 'cross') crossArrows(x, n);
    return c;
  }
  // the symbol on its own layer first, so it can be lit, glossed and outlined in its exact shape
  const lay = canvas(n, n), lx = lay.getContext('2d');
  lx.translate(n / 2, n / 2); lx.save(); lx.scale(r, r); if (variant === 'power') lx.scale(0.86, 0.86);
  art[s](lx, col);
  lx.restore();
  glossLayer(lay, n, col);
  // 3D: a solid body under the face (its thickness, seen from a little above), a thin dark edge, a coloured
  // glow and a contact shadow, so every symbol reads as a rendered game piece standing off the board
  const th = n * (variant === 'big' ? 0.035 : 0.05), edge = dilate(lay, Math.max(1, n * 0.014), shade(col[2], 0.45));
  const side = canvas(n, n), sx = side.getContext('2d'), dark = tinted(edge, shade(col[2], 0.75));
  for (let k = 1; k <= 8; k++) sx.drawImage(dark, 0, th * k / 8);
  sx.globalCompositeOperation = 'source-atop';
  sx.fillStyle = lin(sx, 0, 0, n, 0, ['rgba(0,0,0,0.35)', 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0.45)']); sx.fillRect(0, 0, n, n);
  const blur = Math.max(1, n * 0.03);
  x.save(); x.globalAlpha = variant === 'big' ? 0.5 : 0.35; x.filter = 'blur(' + blur * 2 + 'px)';
  x.drawImage(tinted(lay, col[0]), -n / 2, -n / 2); x.restore();
  x.save(); x.globalAlpha = 0.55; x.filter = 'blur(' + blur + 'px)';
  x.drawImage(tinted(edge, '#000000'), -n / 2, -n / 2 + th + n * 0.03); x.restore();
  x.drawImage(side, -n / 2, -n / 2);
  x.drawImage(edge, -n / 2, -n / 2);
  x.drawImage(lay, -n / 2, -n / 2);
  if (variant === 'cross') crossArrows(x, n);
  return c;
}
/** Four gold arrowheads pointing out along the row and column (the cross piece). x is centred. */
function crossArrows(x, n) {
  for (let k = 0; k < 4; k++) {
    x.save(); x.rotate(k * Math.PI / 2); x.translate(n * 0.43, 0);
    x.beginPath(); x.moveTo(n * 0.07, 0); x.lineTo(-n * 0.05, -n * 0.08); x.lineTo(-n * 0.05, n * 0.08); x.closePath();
    x.fillStyle = '#fff6c0'; x.fill(); x.lineWidth = n * 0.025; x.strokeStyle = '#7a4c08'; x.stroke();
    x.restore();
  }
}
/** A sprite layer grown outwards by rad pixels in one colour: the outline of a sticker. */
function dilate(src, rad, col) {
  const t = tinted(src, col), c = canvas(src.width, src.height), x = c.getContext('2d');
  for (let k = 0; k < 16; k++) { const a = k * TAU / 16; x.drawImage(t, Math.cos(a) * rad, Math.sin(a) * rad); x.drawImage(t, Math.cos(a) * rad * 0.5, Math.sin(a) * rad * 0.5); }
  x.drawImage(t, 0, 0);
  return c;
}
/** A copy of a sprite layer filled with one colour (for glows and shadows of its exact shape). */
function tinted(src, col) {
  const c = canvas(src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  return c;
}
/** Lights a symbol layer like a polished 3D game piece: a glossy highlight band over the top, a cool
 *  shade at the bottom and a bright rim along the top-left edge. Only touches pixels the symbol covers. */
function glossLayer(lay, n, col) {
  const x = lay.getContext('2d');
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop';
  // depth: the lower half sinks into shadow
  x.fillStyle = lin(x, 0, n * 0.35, 0, n * 0.95, ['rgba(0,0,30,0)', 'rgba(0,0,30,0.45)']); x.fillRect(0, 0, n, n);
  // the gloss: a soft-edged curved band of light over the top half
  x.beginPath(); x.ellipse(n * 0.44, n * 0.2, n * 0.5, n * 0.27, -0.25, 0, TAU);
  x.fillStyle = lin(x, 0, n * 0.0, 0, n * 0.47, ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.2)', 'rgba(255,255,255,0)']); x.fill();
  // a small hot specular spot
  const sp = x.createRadialGradient(n * 0.34, n * 0.26, 0, n * 0.34, n * 0.26, n * 0.13);
  sp.addColorStop(0, 'rgba(255,255,255,0.9)'); sp.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = sp; x.fillRect(0, 0, n, n);
  x.restore();
  // the bevel: the face's own edge, shifted and cut away, softened, gives a lit rim top-left and a shaded rim bottom-right
  const bev = Math.max(1, n * 0.045), soft = Math.max(0.5, n * 0.012);
  const hi = tinted(lay, '#ffffff'), hx = hi.getContext('2d'); hx.globalCompositeOperation = 'destination-out'; hx.drawImage(lay, bev, bev);
  const lo = tinted(lay, '#000018'), lo2 = lo.getContext('2d'); lo2.globalCompositeOperation = 'destination-out'; lo2.drawImage(lay, -bev, -bev);
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.filter = 'blur(' + soft + 'px)';
  x.globalAlpha = 0.5; x.drawImage(lo, 0, 0);
  x.globalAlpha = 0.75; x.drawImage(hi, 0, 0);
  x.restore();
  // and a crisp thin highlight right on the top-left edge
  const rim = tinted(lay, col[1]), rx = rim.getContext('2d'), o = Math.max(1, n * 0.015);
  rx.globalCompositeOperation = 'destination-out'; rx.drawImage(lay, o, o);
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.9; x.drawImage(rim, 0, 0); x.restore();
}
/** The WILD ORB: a spinning rainbow sphere. */
function orbSprite(n) {
  const c = canvas(n, n), x = c.getContext('2d'), r = n * 0.4;
  x.translate(n / 2, n / 2);
  const halo = x.createRadialGradient(0, 0, r * 0.5, 0, 0, n * 0.5);
  halo.addColorStop(0, 'rgba(255,255,255,0.7)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = halo; x.fillRect(-n / 2, -n / 2, n, n);
  x.beginPath(); x.arc(0, 0, r, 0, TAU);
  if (x.createConicGradient) {
    const g = x.createConicGradient(0, 0, 0);
    ['#ff3a3a', '#ffb020', '#fff04a', '#40e070', '#30c8ff', '#6a5cff', '#ff4ad0', '#ff3a3a'].forEach((s, k, a) => g.addColorStop(k / (a.length - 1), s));
    x.fillStyle = g;
  } else x.fillStyle = '#c070ff';
  x.fill();
  const sh = x.createRadialGradient(-r * 0.35, -r * 0.4, 0, 0, 0, r);
  sh.addColorStop(0, 'rgba(255,255,255,0.95)'); sh.addColorStop(0.35, 'rgba(255,255,255,0.15)'); sh.addColorStop(1, 'rgba(0,0,40,0.55)');
  x.fillStyle = sh; x.fill();
  x.lineWidth = n * 0.04; x.strokeStyle = '#fff8d0'; x.stroke();
  // a little four-point star sparkle
  x.beginPath(); for (let k = 0; k < 8; k++) { const a = k * TAU / 8, rr = k % 2 ? r * 0.12 : r * 0.5; x.lineTo(Math.cos(a) * rr + r * 0.1, Math.sin(a) * rr + r * 0.05); }
  x.closePath(); x.fillStyle = '#fff'; x.fill();
  return c;
}

// ================================================================== pre-rendered scenery
function build() {
  const cs = L.cs, n = cs;
  SPR = { plain: [], power: [], cross: [], orb: orbSprite(n) };
  for (let s = 0; s < NSYM; s++) {
    SPR.plain.push(symbolSprite(s, n)); SPR.power.push(symbolSprite(s, n, 'power'));
    SPR.cross.push(symbolSprite(s, n, 'cross'));
  }
  SPR.aura = (() => { const c = canvas(n * 2, n * 2), x = c.getContext('2d'); const g = x.createRadialGradient(n, n, n * 0.3, n, n, n);
    g.addColorStop(0, 'rgba(255,240,180,0.0)'); g.addColorStop(0.55, 'rgba(255,220,120,0.55)'); g.addColorStop(1, 'rgba(255,160,40,0)'); x.fillStyle = g; x.fillRect(0, 0, n * 2, n * 2); return c; })();
  SPR.reel = [];
  for (let s = 0; s < NSYM; s++) SPR.reel.push(symbolSprite(s, cs * REEL_W, 'big'));
  FRAMES = reelFrames();
  BG = backdrop(); BOARDBG = boardBg(); CAB = cabinet();
  BULB = [bulb(Math.round(9 * L.u), false), bulb(Math.round(9 * L.u), true)];
}
/** The far-off land for the backdrop, in silhouette (each table has its own). */
function scenery(x, base, w, h) {
  x.fillStyle = THEME.hill;
  if (THEME.scenery === 'pyramids') {
    for (const [px, pw, ph] of [[0.12, 0.3, 0.16], [0.42, 0.22, 0.1], [0.82, 0.36, 0.2]]) { x.beginPath(); x.moveTo(w * (px - pw / 2), base); x.lineTo(w * px, base - h * ph); x.lineTo(w * (px + pw / 2), base); x.fill(); }
  } else if (THEME.scenery === 'temple') {
    x.beginPath(); x.moveTo(w * -0.1, base); x.lineTo(w * 0.3, base - h * 0.2); x.lineTo(w * 0.42, base - h * 0.17); x.lineTo(w * 0.62, base - h * 0.26); x.lineTo(w * 1.1, base); x.fill();
    // the temple on the top: steps, columns and a roof
    const tx = w * 0.62, ty = base - h * 0.26, tw = w * 0.2, th = h * 0.06;
    x.fillRect(tx - tw / 2, ty - h * 0.008, tw, h * 0.01);
    for (let k = 0; k < 6; k++) x.fillRect(tx - tw * 0.44 + k * tw * 0.168, ty - th, tw * 0.05, th);
    x.fillRect(tx - tw * 0.5, ty - th - h * 0.008, tw, h * 0.01);
    x.beginPath(); x.moveTo(tx - tw * 0.54, ty - th - h * 0.008); x.lineTo(tx, ty - th - h * 0.035); x.lineTo(tx + tw * 0.54, ty - th - h * 0.008); x.fill();
  } else if (THEME.scenery === 'pagoda') {
    // misty karst peaks and a tiered pagoda
    for (const [px, pw, ph] of [[0.08, 0.16, 0.24], [0.26, 0.14, 0.16], [0.86, 0.18, 0.28], [0.7, 0.12, 0.14]]) {
      x.beginPath(); x.moveTo(w * (px - pw / 2), base); x.bezierCurveTo(w * (px - pw / 2), base - h * ph * 0.7, w * (px - pw * 0.3), base - h * ph, w * px, base - h * ph);
      x.bezierCurveTo(w * (px + pw * 0.3), base - h * ph, w * (px + pw / 2), base - h * ph * 0.7, w * (px + pw / 2), base); x.fill(); }
    const tx = w * 0.5, tiers = 5, tw = w * 0.18, th = h * 0.045;
    for (let k = 0; k < tiers; k++) {
      const y = base - k * th, ww = tw * (1 - k * 0.14);
      x.fillRect(tx - ww * 0.36, y - th, ww * 0.72, th);
      x.beginPath(); x.moveTo(tx - ww * 0.62, y - th * 0.85); x.quadraticCurveTo(tx - ww * 0.4, y - th * 0.95, tx - ww * 0.3, y - th * 1.25); x.lineTo(tx + ww * 0.3, y - th * 1.25); x.quadraticCurveTo(tx + ww * 0.4, y - th * 0.95, tx + ww * 0.62, y - th * 0.85); x.closePath(); x.fill();
    }
    x.fillRect(tx - w * 0.004, base - tiers * th - h * 0.05, w * 0.008, h * 0.05);
  } else if (THEME.scenery === 'shrine') {
    // a snowy cone mountain, a hill and a torii gate
    x.beginPath(); x.moveTo(w * 0.3, base); x.lineTo(w * 0.62, base - h * 0.26); x.lineTo(w * 0.68, base - h * 0.26); x.lineTo(w * 1.05, base); x.fill();
    x.fillStyle = 'rgba(255,240,250,0.6)'; x.beginPath(); x.moveTo(w * 0.62, base - h * 0.26); x.lineTo(w * 0.68, base - h * 0.26); x.lineTo(w * 0.72, base - h * 0.21); x.lineTo(w * 0.67, base - h * 0.22); x.lineTo(w * 0.64, base - h * 0.2); x.lineTo(w * 0.6, base - h * 0.22); x.lineTo(w * 0.57, base - h * 0.21); x.fill();
    x.fillStyle = THEME.hill;
    x.beginPath(); x.moveTo(-w * 0.1, base); x.quadraticCurveTo(w * 0.15, base - h * 0.12, w * 0.45, base); x.fill();
    const gx = w * 0.16, gy = base - h * 0.045, gw = w * 0.11, gh = h * 0.06;
    x.fillStyle = '#7a1a10';
    x.fillRect(gx - gw * 0.36, gy - gh, gw * 0.06, gh); x.fillRect(gx + gw * 0.3, gy - gh, gw * 0.06, gh);
    x.fillRect(gx - gw * 0.42, gy - gh * 0.78, gw * 0.84, gh * 0.07);
    x.beginPath(); x.moveTo(gx - gw * 0.56, gy - gh * 1.08); x.quadraticCurveTo(gx, gy - gh * 0.94, gx + gw * 0.56, gy - gh * 1.08); x.lineTo(gx + gw * 0.5, gy - gh * 0.94); x.quadraticCurveTo(gx, gy - gh * 0.86, gx - gw * 0.5, gy - gh * 0.94); x.closePath(); x.fill();
    x.fillStyle = THEME.hill;
  } else if (THEME.scenery === 'atlantis') {
    // the sunken city: domed halls, tall spires and a broken arch on the sea floor
    x.beginPath(); x.moveTo(-w * 0.1, base); x.quadraticCurveTo(w * 0.3, base - h * 0.05, w * 0.6, base - h * 0.02); x.quadraticCurveTo(w * 0.85, base - h * 0.06, w * 1.1, base); x.fill();
    const dome = (dx, dw, dh) => { x.fillRect(w * (dx - dw / 2), base - h * dh, w * dw, h * dh); x.beginPath(); x.ellipse(w * dx, base - h * dh, w * dw * 0.5, w * dw * 0.42, 0, Math.PI, 0); x.fill(); x.fillRect(w * dx - w * 0.003, base - h * dh - w * dw * 0.42 - h * 0.03, w * 0.006, h * 0.03); };
    const spire = (sx, sw, sh) => { x.beginPath(); x.moveTo(w * (sx - sw / 2), base); x.lineTo(w * (sx - sw * 0.3), base - h * sh * 0.85); x.lineTo(w * sx, base - h * sh); x.lineTo(w * (sx + sw * 0.3), base - h * sh * 0.85); x.lineTo(w * (sx + sw / 2), base); x.fill(); };
    spire(0.2, 0.05, 0.24); spire(0.78, 0.04, 0.2); spire(0.92, 0.035, 0.14); spire(0.34, 0.03, 0.15);
    dome(0.56, 0.2, 0.1); dome(0.08, 0.1, 0.06); dome(0.7, 0.08, 0.06);
    for (let k = 0; k < 5; k++) x.fillRect(w * (0.47 + k * 0.045), base - h * 0.1 - h * 0.02, w * 0.012, h * 0.02);
    x.beginPath(); x.moveTo(w * 0.86, base); x.lineTo(w * 0.86, base - h * 0.07); x.arc(w * 0.9, base - h * 0.07, w * 0.04, Math.PI, Math.PI * 1.55); x.lineTo(w * 0.905, base - h * 0.06); x.arc(w * 0.9, base - h * 0.07, w * 0.022, Math.PI * 1.6, Math.PI, true); x.lineTo(w * 0.878, base); x.fill();
  } else {
    const peaks = [[-0.05, 0], [0.12, 0.2], [0.24, 0.1], [0.4, 0.26], [0.56, 0.12], [0.72, 0.22], [0.88, 0.08], [1.05, 0.16]];
    x.beginPath(); x.moveTo(-0.1 * w, base); for (const [px, ph] of peaks) x.lineTo(w * px, base - h * ph); x.lineTo(w * 1.1, base); x.fill();
    x.fillStyle = 'rgba(220,240,255,0.55)'; // snow caps
    for (let i = 1; i < peaks.length - 1; i++) { const [px, ph] = peaks[i], d = h * 0.04; if (ph < 0.12) continue;
      x.beginPath(); x.moveTo(w * px, base - h * ph); x.lineTo(w * px + d * 0.9, base - h * ph + d); x.lineTo(w * px, base - h * ph + d * 0.7); x.lineTo(w * px - d * 0.9, base - h * ph + d); x.fill(); }
  }
}
function backdrop() {
  const c = canvas(L.W, L.H), x = c.getContext('2d');
  const D = THEME.dawn;
  x.fillStyle = lin(x, 0, 0, 0, L.H, [D[0], D[1], shade(D[2], 0.85), shade(D[2], 0.55)]); x.fillRect(0, 0, L.W, L.H);
  // big soft rays fanning out from behind the machine
  x.save(); x.translate(L.W / 2, L.H * 0.45); x.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 18; k++) { const a0 = k * TAU / 18, a1 = a0 + TAU / 36;
    x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, L.H, a0, a1); x.closePath(); x.fillStyle = 'rgba(255,255,255,0.05)'; x.fill(); }
  x.restore();
  // a big soft glow behind where the machine stands
  const gl = x.createRadialGradient(L.W / 2, L.H * 0.42, 0, L.W / 2, L.H * 0.42, L.H * 0.6);
  gl.addColorStop(0, rgba(THEME.burst, 0.22)); gl.addColorStop(0.5, rgba(THEME.burst, 0.07)); gl.addColorStop(1, rgba(THEME.burst, 0));
  x.globalCompositeOperation = 'lighter'; x.fillStyle = gl; x.fillRect(0, 0, L.W, L.H);
  // shafts of light falling from above
  for (let k = 0; k < 7; k++) {
    const a = -0.5 + k / 6, top = L.W / 2 + a * L.W * 0.25, spread = L.W * (0.06 + (k % 3) * 0.03);
    x.beginPath(); x.moveTo(top - spread * 0.2, -L.H * 0.05); x.lineTo(top + spread * 0.2, -L.H * 0.05);
    x.lineTo(top + a * L.W * 0.9 + spread, L.H * 0.85); x.lineTo(top + a * L.W * 0.9 - spread, L.H * 0.85); x.closePath();
    x.fillStyle = lin(x, 0, 0, 0, L.H * 0.85, ['rgba(255,245,220,0.07)', 'rgba(255,245,220,0.025)', 'rgba(255,245,220,0)']); x.fill();
  }
  // round, soft stars (a few with a little cross of light)
  for (let k = 0; k < 40; k++) {
    const sx = rand(0, L.W), sy = rand(0, L.H * 0.4), r = rand(0.4, 1.3) * L.dpr, a = rand(0.25, 0.9) * (1 - k / 170);
    x.beginPath(); x.arc(sx, sy, r, 0, TAU); x.fillStyle = `rgba(255,246,230,${a})`; x.fill();
    if (k % 17 === 0) { x.fillStyle = `rgba(255,246,230,${a * 0.5})`; x.fillRect(sx - r * 5, sy - r * 0.25, r * 10, r * 0.5); x.fillRect(sx - r * 0.25, sy - r * 5, r * 0.5, r * 10); }
  }
  // bokeh: big out-of-focus lights floating in front of the sky
  const bcols = [THEME.burst, THEME.sym[5][0], THEME.sym[1][0], '#ffffff'];
  for (let k = 0; k < 16; k++) {
    const bx = rand(0, L.W), by = rand(L.H * 0.05, L.H * 0.95), br = rand(0.03, 0.09) * L.W, col = bcols[k % bcols.length];
    const g = x.createRadialGradient(bx, by, br * 0.6, bx, by, br);
    g.addColorStop(0, rgba(col, rand(0.05, 0.1))); g.addColorStop(0.85, rgba(col, rand(0.06, 0.12))); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  if (THEME.id === 'asgard') { // the northern lights
    for (let k = 0; k < 3; k++) {
      const y0 = L.H * (0.12 + k * 0.08); x.globalCompositeOperation = 'lighter';
      x.beginPath(); x.moveTo(0, y0); for (let i = 0; i <= 20; i++) x.lineTo(L.W * i / 20, y0 + Math.sin(i * 0.7 + k * 2) * L.H * 0.04);
      for (let i = 20; i >= 0; i--) x.lineTo(L.W * i / 20, y0 + L.H * 0.12 + Math.sin(i * 0.5 + k) * L.H * 0.03);
      x.closePath(); x.fillStyle = lin(x, 0, y0, 0, y0 + L.H * 0.15, [k === 1 ? 'rgba(160,90,255,0.18)' : 'rgba(60,255,170,0.22)', 'rgba(40,200,160,0.05)', 'rgba(0,0,0,0)']); x.fill();
      x.globalCompositeOperation = 'source-over';
    }
  }
  if (THEME.id === 'olympus') { // soft clouds
    for (let k = 0; k < 7; k++) { const cx0 = L.W * ((k * 0.37) % 1), cy0 = L.H * (0.62 + (k % 3) * 0.06), r = L.W * (0.12 + (k % 2) * 0.06);
      x.fillStyle = 'rgba(255,220,240,0.10)'; for (let j = 0; j < 4; j++) { x.beginPath(); x.ellipse(cx0 + (j - 1.5) * r * 0.6, cy0 - (j % 2) * r * 0.2, r * 0.6, r * 0.32, 0, 0, TAU); x.fill(); } }
  }
  if (THEME.id === 'china') { // glowing lanterns floating up through the dusk
    for (let k = 0; k < 14; k++) { const lx = L.W * ((k * 0.383 + 0.1) % 1), ly = L.H * (0.08 + ((k * 0.271) % 1) * 0.5), r = L.W * (0.012 + (k % 3) * 0.006);
      const g = x.createRadialGradient(lx, ly, 0, lx, ly, r * 4); g.addColorStop(0, 'rgba(255,200,100,0.35)'); g.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = g; x.fillRect(lx - r * 4, ly - r * 4, r * 8, r * 8);
      x.fillStyle = 'rgba(255,150,60,0.85)'; x.beginPath(); x.ellipse(lx, ly, r, r * 1.3, 0, 0, TAU); x.fill(); }
  }
  if (THEME.id === 'atlantis') { // under the sea: wavering light from the surface and bubbles rising
    x.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 9; k++) { const cx0 = L.W * (0.05 + k * 0.115), wv = L.W * (0.03 + (k % 3) * 0.02);
      x.beginPath(); x.moveTo(cx0 - wv, 0); x.lineTo(cx0 + wv, 0); x.lineTo(cx0 + wv * 3 + L.W * 0.1 * Math.sin(k), L.H * 0.8); x.lineTo(cx0 - wv * 2 + L.W * 0.1 * Math.sin(k), L.H * 0.8); x.closePath();
      x.fillStyle = lin(x, 0, 0, 0, L.H * 0.8, ['rgba(140,255,240,0.10)', 'rgba(80,220,230,0.03)', 'rgba(0,0,0,0)']); x.fill(); }
    for (let k = 0; k < 18; k++) { const sx = L.W * ((k * 0.37 + 0.05) % 1), sy = L.H * 0.06 + (k % 4) * 6 * L.dpr; x.fillStyle = 'rgba(200,255,250,0.12)'; x.beginPath(); x.ellipse(sx, sy, L.W * 0.05, L.H * 0.006, 0, 0, TAU); x.fill(); }
    x.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 50; k++) { const bx = rand(0, L.W), by = rand(L.H * 0.05, L.H * 0.95), r = rand(1.5, 5) * L.dpr;
      x.beginPath(); x.arc(bx, by, r, 0, TAU); x.lineWidth = Math.max(1, r * 0.25); x.strokeStyle = `rgba(200,255,250,${rand(0.15, 0.4)})`; x.stroke();
      x.beginPath(); x.arc(bx - r * 0.35, by - r * 0.35, r * 0.25, 0, TAU); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fill(); }
  }
  if (THEME.id === 'japan') { // cherry petals drifting in the air
    for (let k = 0; k < 60; k++) { const px = rand(0, L.W), py = rand(0, L.H * 0.9), r = rand(2, 5) * L.dpr;
      x.save(); x.translate(px, py); x.rotate(rand(0, TAU)); x.fillStyle = `rgba(255,${rand(170, 210) | 0},220,${rand(0.3, 0.75)})`; x.beginPath(); x.ellipse(0, 0, r, r * 0.6, 0, 0, TAU); x.fill(); x.restore(); }
  }
  // the land on the horizon: pyramids, a temple on a mountain or snowy peaks
  const base = L.H * 0.9;
  // a far range first, faded into the haze, then the near one: depth instead of one flat cut-out
  x.save(); x.globalAlpha = 0.35; x.translate(L.W * 0.08, -L.H * 0.035); x.scale(1.05, 1); scenery(x, base, L.W, L.H); x.restore();
  x.fillStyle = lin(x, 0, base - L.H * 0.3, 0, base, [rgba(THEME.dawn[2], 0), rgba(THEME.dawn[2], 0.16)]); x.fillRect(0, base - L.H * 0.3, L.W, L.H * 0.3);
  scenery(x, base, L.W, L.H);
  x.fillStyle = THEME.ground; x.beginPath(); x.moveTo(0, base); for (let k = 0; k <= 10; k++) x.lineTo(L.W * k / 10, base - Math.sin(k * 1.3) * L.H * 0.015); x.lineTo(L.W, L.H); x.lineTo(0, L.H); x.fill();
  const vg = x.createRadialGradient(L.W / 2, L.H * 0.4, L.W * 0.2, L.W / 2, L.H * 0.4, L.H * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)'); x.fillStyle = vg; x.fillRect(0, 0, L.W, L.H);
  return artStyle(THEME.id) === 'pixel' ? pixelate(c) : c;
}
/** The 10 x 9 playfield: 15 bright rounded reel panels, each cell a soft rounded socket for its piece. */
function boardBg() {
  const cs = L.cs, c = canvas(L.bw, L.bh), x = c.getContext('2d'), rw = REEL_W * cs, rh = REEL_H * cs, B = THEME.board;
  const gap = Math.max(1, Math.round(cs * 0.05)), u = L.u;
  for (let k = 0; k < NREELS; k++) {
    const ox = (k % REELS_X) * rw, oy = ((k / REELS_X) | 0) * rh;
    rrect(x, ox + gap, oy + gap, rw - gap * 2, rh - gap * 2, cs * 0.3);
    x.fillStyle = lin(x, 0, oy, 0, oy + rh, [rgba(shade(B[1], 0.8), 0.92), rgba(shade(B[0], 0.9), 0.94), rgba(shade(B[1], 0.6), 0.92)]); x.fill();
    x.save(); rrect(x, ox + gap, oy + gap, rw - gap * 2, rh - gap * 2, cs * 0.3); x.clip();
    for (let gy = 0; gy < REEL_H; gy++) for (let gx = 0; gx < REEL_W; gx++) {
      const odd = (Math.round(ox / cs) + gx + Math.round(oy / cs) + gy) % 2, ins = cs * 0.08, sx = ox + gx * cs + ins, sy = oy + gy * cs + ins, sw = cs - ins * 2;
      rrect(x, sx, sy, sw, sw, cs * 0.24); x.fillStyle = odd ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)'; x.fill();
      x.fillStyle = lin(x, 0, sy, 0, sy + sw * 0.45, ['rgba(0,0,20,0.35)', 'rgba(0,0,20,0)']); x.fill();   // sunk in: shade at the top
    }
    x.fillStyle = lin(x, 0, oy, 0, oy + rh * 0.5, ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']); x.fillRect(ox, oy, rw, rh * 0.5); // a glassy sheen
    x.restore();
    rrect(x, ox + gap + 0.75 * u, oy + gap + 0.75 * u, rw - gap * 2 - 1.5 * u, rh - gap * 2 - 1.5 * u, cs * 0.3);
    x.lineWidth = 1 * u; x.strokeStyle = rgba(THEME.burst, 0.35); x.stroke();
  }
  return c;
}
/** Over the reel pictures: keeps the thin gaps between the rounded reel panels clean (frames are only looks). */
function reelFrames() {
  const cs = L.cs, c = canvas(L.bw, L.bh), x = c.getContext('2d'), gap = Math.max(1, Math.round(cs * 0.05)), col = shade(THEME.board[0], 0.7);
  // everything dark first, then each reel panel cut out: the reel pictures and spinning reels must show through
  x.fillStyle = col; x.fillRect(0, 0, L.bw, L.bh);
  x.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < NREELS; k++) { const ox = (k % REELS_X) * REEL_W * cs, oy = ((k / REELS_X) | 0) * REEL_H * cs; rrect(x, ox + gap, oy + gap, REEL_W * cs - gap * 2, REEL_H * cs - gap * 2, cs * 0.3); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  return c;
}
/** A round polished jewel (cabinet corners, frame crossings). */
function gem(x, px, py, r, col) {
  x.beginPath(); x.arc(px, py + r * 0.15, r * 1.12, 0, TAU); x.fillStyle = 'rgba(0,0,10,0.5)'; x.fill();
  x.beginPath(); x.arc(px, py, r * 1.08, 0, TAU); x.fillStyle = goldGrad(x, py - r, py + r); x.fill();
  const g = x.createRadialGradient(px - r * 0.3, py - r * 0.35, r * 0.05, px, py, r * 0.85);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, rgba(col, 1)); g.addColorStop(1, '#05030f');
  x.beginPath(); x.arc(px, py, r * 0.8, 0, TAU); x.fillStyle = g; x.fill();
  x.beginPath(); x.ellipse(px - r * 0.22, py - r * 0.35, r * 0.32, r * 0.16, -0.5, 0, TAU); x.fillStyle = 'rgba(255,255,255,0.75)'; x.fill();
}
/** The cabinet: a modern video slot frame: dark gunmetal with polished gold bevels and a groove that the LED strip
 *  runs in (the strip itself is lit live in drawCabinet). */
function cabinet() {
  const pad = Math.round(16 * L.u), w = L.bw + pad * 2, h = L.bh + pad * 2, c = canvas(w, h), x = c.getContext('2d'), u = L.u, R = 20 * u;
  x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 20 * u; x.shadowOffsetY = 8 * u;
  rrect(x, 3, 3, w - 6, h - 6, R); x.fillStyle = goldGrad(x, 0, h); x.fill();
  x.shadowBlur = 0; x.shadowOffsetY = 0; x.shadowColor = 'rgba(0,0,0,0)';
  // gunmetal body inside a thin gold bevel, brushed with a diagonal sheen
  rrect(x, 3 + 2.5 * u, 3 + 2.5 * u, w - 6 - 5 * u, h - 6 - 5 * u, R - 2.5 * u);
  x.fillStyle = lin(x, 0, 0, 0, h, ['#5a5f6e', '#262a34', '#14161c', '#2a2e38']); x.fill();
  x.save(); x.clip();
  x.fillStyle = lin(x, 0, 0, w, h, ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']); x.fillRect(0, 0, w, h);
  x.restore();
  // the LED groove
  const m = pad * 0.36;
  rrect(x, m, m, w - m * 2, h - m * 2, R - m + 3); x.lineWidth = 4 * u; x.strokeStyle = 'rgba(0,0,0,0.7)'; x.stroke();
  // the inner gold bevel around the playfield, and the dark well under it
  rrect(x, pad * 0.66, pad * 0.66, w - pad * 1.32, h - pad * 1.32, 10 * u); x.fillStyle = goldGrad(x, pad, h - pad); x.fill();
  rrect(x, pad * 0.66 + 2 * u, pad * 0.66 + 2 * u, w - pad * 1.32 - 4 * u, h - pad * 1.32 - 4 * u, 8 * u); x.fillStyle = shade(THEME.board[0], 0.55); x.fill();
  c.pad = pad; c.led = { m, R: R - m + 3 };
  // where the chase lights go when something big happens: along the LED groove, clear of the corners
  const step = 20 * L.u, pts = [];
  const sideLine = (x0, y0, x1, y1) => { const len = Math.hypot(x1 - x0, y1 - y0), cnt = Math.round(len / step); for (let k = 0; k < cnt; k++) pts.push([lerp(x0, x1, k / cnt), lerp(y0, y1, k / cnt)]); };
  sideLine(m, m, w - m, m); sideLine(w - m, m, w - m, h - m); sideLine(w - m, h - m, m, h - m); sideLine(m, h - m, m, m);
  c.bulbs = pts.filter(p => Math.hypot(Math.min(p[0], w - p[0]) - m, Math.min(p[1], h - p[1]) - m) > R * 0.7);
  return c;
}
/** A chase light: a little glass dome, or a bright LED with a wide soft bloom. */
function bulb(n, on) {
  const c = canvas(n * 3, n * 3), x = c.getContext('2d'), m = n * 1.5, r = n * 0.34;
  if (on) { const g = x.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(255,250,225,0.95)'); g.addColorStop(0.25, rgba(THEME.burst, 0.55)); g.addColorStop(1, rgba(THEME.burst, 0)); x.fillStyle = g; x.fillRect(0, 0, n * 3, n * 3); }
  x.beginPath(); x.arc(m, m + r * 0.12, r * 1.12, 0, TAU); x.fillStyle = 'rgba(0,0,0,0.45)'; x.fill();
  x.beginPath(); x.arc(m, m, r, 0, TAU);
  const g2 = x.createRadialGradient(m - r * 0.3, m - r * 0.35, 0, m, m, r);
  if (on) { g2.addColorStop(0, '#ffffff'); g2.addColorStop(0.55, '#fff6d0'); g2.addColorStop(1, rgba(THEME.burst, 1)); }
  else { g2.addColorStop(0, 'rgba(255,255,255,0.35)'); g2.addColorStop(0.3, 'rgba(90,70,60,0.9)'); g2.addColorStop(1, '#1a1008'); }
  x.fillStyle = g2; x.fill();
  x.beginPath(); x.ellipse(m - r * 0.3, m - r * 0.4, r * 0.32, r * 0.18, -0.6, 0, TAU); x.fillStyle = 'rgba(255,255,255,0.8)'; x.fill();
  return c;
}

// ================================================================== drawing pieces
function drawPiece(p, x, y, scale = 1, alpha = 1, rot = 0) {
  if (!p || alpha <= 0.01 || scale <= 0.01) return;
  const n = L.cs * scale;
  ctx.globalAlpha = alpha;
  if (p.sp === ORB) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(S.now * 1.6 + rot); ctx.drawImage(SPR.orb, -n / 2, -n / 2, n, n); ctx.restore();
  } else if (p.sp === POWER) {
    const k = 1 + 0.12 * Math.sin(S.now * 7 + p.id), a = n * 1.25 * k;
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(SPR.aura, x - a / 2, y - a / 2, a, a); ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(SPR.power[p.s], x - n / 2, y - n / 2, n, n);
  } else if (p.sp === CROSS) {
    ctx.drawImage(SPR.cross[p.s], x - n / 2, y - n / 2, n, n);
  } else if (rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(SPR.plain[p.s], -n / 2, -n / 2, n, n); ctx.restore();
  } else ctx.drawImage(SPR.plain[p.s], x - n / 2, y - n / 2, n, n);
  ctx.globalAlpha = 1;
}
// ================================================================== the reels (the slot layer)
const LINE_COLS = ['#ffe27a', '#ff7a5a', '#6affc0', '#6ac0ff', '#ff8ae0', '#c8ff6a', '#ffb84a', '#b49cff', '#5ff0f0', '#ff5a8a'];
const STRIP = [0, 3, 1, 5, 2, 7, 4, 6, 0, 2, 1, 4, 3, 5, 6, 1];
const reelX = k => L.bx + (k % REELS_X) * REEL_W * L.cs, reelY = k => L.by + ((k / REELS_X) | 0) * REEL_H * L.cs;
const reelCX = k => reelX(k) + REEL_W * L.cs / 2, reelCY = k => reelY(k) + REEL_H * L.cs / 2;
const easeBack = t => { t = clamp(t, 0, 1); const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
/** Is reel k turning right now (a full spin or a mini re-spin)? */
const reelSpinning = k => { const a = S.spinA[k]; return !!a && S.now >= a.t0 && S.now < a.t0 + a.dur; };
const reelMini = k => { const a = S.spinA[k]; return !!a && a.mini && S.now < a.t0 + a.dur + 0.1; };
const shownSym = k => { const a = S.spinA[k], r = S.rv[k]; if (a && S.now < a.t0) return a.from; return r.wild ? WILD : r.sym; };

/** Each reel's slot symbol, big behind its cells: dim while you play, bright while it spins and just after it lands. */
function drawReels() {
  const rw = REEL_W * L.cs, rh = REEL_H * L.cs, n = rw * 1.02;
  for (let k = 0; k < NREELS; k++) {
    const x = reelX(k), y = reelY(k), cxr = x + rw / 2, cyr = y + rh / 2, a = S.spinA[k];
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, rw, rh); ctx.clip();
    if (!reelFront(k)) { // (a turning reel is drawn in front of the pieces instead: drawReelsFront)
      const sym = shownSym(k), age = a ? S.now - (a.t0 + a.dur) : 9, landed = age >= 0 && age < 0.9 ? 1 - age / 0.9 : 0;
      const fx = S.now - S.reelFx[k], hot = fx >= 0 && fx < 0.6 ? 1 - fx / 0.6 : 0;
      const empty = S.ph && S.ph.kind === 'spin' && S.phT < S.ph.stops[k % REELS_X] + 0.35;
      const bounce = age >= 0 && age < 0.6 ? 1 + 0.08 * Math.sin(age * 22) * Math.exp(-age * 5) : 1;
      const m = n * bounce * (1 + 0.06 * hot);
      ctx.globalAlpha = empty || S.view === 'reels' ? 0.95 : clamp(0.46 + 0.5 * landed + 0.45 * hot, 0, 1);
      ctx.drawImage(SPR.reel[sym], cxr - m / 2, cyr - m / 2, m, m);
      if (S.rv[k].wild) { // a WILD reel blazes
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.12 * Math.sin(S.now * 5 + k);
        ctx.drawImage(SPR.aura, cxr - rw * 0.7, cyr - rw * 0.7, rw * 1.4, rw * 1.4);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  ctx.drawImage(FRAMES, L.bx, L.by);
}

/** How strongly a reel is shown IN FRONT of the pieces: 1 while it turns, fading out just after it lands. */
const FRONT_FADE = 0.5;
function reelFront(k) {
  const a = S.spinA[k]; if (!a) return 0;
  if (a.mini && S.now < a.t0) return 0;
  const age = S.now - Math.max(a.t0 + a.dur, a.hold || 0);
  return age < 0 ? 1 : age < FRONT_FADE ? 1 - ease(age / FRONT_FADE) : 0;
}
/** Turning reels, in front: the symbols behind fade under a dark veil while the reel picture spins over them. */
function drawReelsFront() {
  const rw = REEL_W * L.cs, rh = REEL_H * L.cs, n = rw * 1.02;
  for (let k = 0; k < NREELS; k++) {
    const v = reelFront(k); if (!v) continue;
    const x = reelX(k), y = reelY(k), cxr = x + rw / 2, cyr = y + rh / 2, a = S.spinA[k];
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, rw, rh); ctx.clip();
    ctx.fillStyle = 'rgba(8,5,18,' + (0.72 * v).toFixed(3) + ')'; ctx.fillRect(x, y, rw, rh);
    const t = S.now - a.t0;
    if (t < 0) { ctx.drawImage(SPR.reel[a.from], cxr - n / 2, cyr - n / 2, n, n); }
    else if (t < a.dur) {
      const land = Math.min(0.3, a.dur * 0.5), step = rh * 0.78;
      ctx.fillStyle = 'rgba(255,240,200,0.10)'; ctx.fillRect(x, y, rw, rh);
      if (t < a.dur - land) {
        const pos = t * (a.mini ? 11 : 9), base = Math.floor(pos), frac = pos - base;
        for (let j = -1; j <= 1; j++) {
          const sym = STRIP[(base - j + k * 3 + 64) % STRIP.length], yy = cyr + (j + frac) * step;
          ctx.globalAlpha = 0.9; ctx.drawImage(SPR.reel[sym], cxr - n / 2, yy - n * 0.65, n, n * 1.3); // stretched: motion blur
        }
      } else {
        const f = (t - (a.dur - land)) / land, yy = cyr - (1 - easeBack(f)) * step;
        ctx.globalAlpha = 0.8; ctx.drawImage(SPR.reel[STRIP[(k * 5) % STRIP.length]], cxr - n / 2, yy + step - n / 2, n, n);
        ctx.globalAlpha = 1; ctx.drawImage(SPR.reel[a.to], cxr - n / 2, yy - n / 2, n, n);
      }
    } else { // just landed: a little bounce, then it fades back behind the pieces
      const age = t - a.dur, hit = S.now - S.hitFx[k] < 0.6 ? 0.18 : 0.08, m = n * (1 + hit * Math.sin(age * 22) * Math.exp(-age * 5));
      ctx.globalAlpha = v; ctx.drawImage(SPR.reel[a.to], cxr - m / 2, cyr - m / 2, m, m);
    }
    const hf = S.now - S.hitFx[k];
    if (hf >= 0 && hf < 0.5) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.5 - hf) * 1.2; ctx.fillStyle = '#ffd890'; ctx.fillRect(x, y, rw, rh); ctx.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = 1; ctx.restore();
  }
}

/** A sealed sarcophagus reel (Temple of Ra): crossed chains, a purple glow and its unbroken wax seals. */
function drawSealed(k, x, y, rw, rh, left) {
  const u = L.u, sf = k >= 0 ? S.now - S.sealFx[k] : 9, jig = sf >= 0 && sf < 0.4 ? Math.sin(sf * 60) * 3 * u * (1 - sf / 0.4) : 0;
  ctx.save(); ctx.translate(jig, 0);
  ctx.fillStyle = 'rgba(50,0,60,0.28)'; ctx.fillRect(x, y, rw, rh);
  ctx.setLineDash([4.5 * u, 2.5 * u]); ctx.lineCap = 'round';
  for (const [a, b] of [[[x + 5 * u, y + 5 * u], [x + rw - 5 * u, y + rh - 5 * u]], [[x + rw - 5 * u, y + 5 * u], [x + 5 * u, y + rh - 5 * u]]]) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.lineWidth = 3.5 * u; ctx.strokeStyle = 'rgba(30,10,30,0.55)'; ctx.stroke(); ctx.lineWidth = 2 * u; ctx.strokeStyle = 'rgba(220,200,160,0.6)'; ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 3 * u; ctx.strokeStyle = `rgba(190,90,255,${0.65 + 0.3 * Math.sin(S.now * 4 + Math.max(0, k))})`; ctx.strokeRect(x + 2 * u, y + 2 * u, rw - 4 * u, rh - 4 * u);
  tag('SEALED', x + rw / 2, y + 8 * u, '#a040e0');
  for (let j = 0; j < CFG.curseSeals; j++) { // the wax seals: red while whole, cracked grey once broken
    const on = j < left, px = x + rw / 2 + (j - (CFG.curseSeals - 1) / 2) * 11 * u, py = y + rh - 8 * u, pop = !on && j === left && sf >= 0 && sf < 0.4 ? 1 + (1 - sf / 0.4) : 1;
    ctx.beginPath(); ctx.arc(px, py, 4 * u * pop, 0, TAU); ctx.fillStyle = on ? '#d01830' : 'rgba(80,70,80,0.7)'; ctx.fill();
    ctx.lineWidth = 1.2 * u; ctx.strokeStyle = on ? '#ffd34a' : 'rgba(200,200,200,0.4)'; ctx.stroke();
    if (!on) { ctx.beginPath(); ctx.moveTo(px - 3 * u, py - 3 * u); ctx.lineTo(px + 3 * u, py + 3 * u); ctx.stroke(); }
  }
  ctx.restore();
}
/** A frozen reel (Halls of Asgard): a sheet of ice over it, frost in the corners, cracks, and its growing ICE PRIZE. */
function drawFrozen(k, x, y, rw, rh, r) {
  const u = L.u, f = k >= 0 ? S.now - S.iceFx[k] : 9, jig = f >= 0 && f < 0.35 ? Math.sin(f * 70) * 3 * u * (1 - f / 0.35) : 0;
  ctx.save(); ctx.translate(jig, 0);
  ctx.fillStyle = lin(ctx, x, y, x + rw, y + rh, ['rgba(200,240,255,0.42)', 'rgba(120,190,240,0.22)', 'rgba(220,250,255,0.4)']); ctx.fillRect(x, y, rw, rh);
  // a glint sweeping across the ice
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, rw, rh); ctx.clip();
  const gx = x - rw + ((S.now * 0.35 + k * 0.17) % 1.4) * rw * 2.2;
  ctx.fillStyle = lin(ctx, gx, y, gx + rw * 0.5, y + rh * 0.3, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']);
  ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + rw * 0.3, y); ctx.lineTo(gx + rw * 0.3 + rh * 0.5, y + rh); ctx.lineTo(gx + rh * 0.5, y + rh); ctx.fill();
  // frost crystals growing in from the corners
  ctx.strokeStyle = 'rgba(240,252,255,0.85)'; ctx.lineWidth = 1.3 * u; ctx.lineCap = 'round';
  for (const [cx0, cy0, sx, sy] of [[x, y, 1, 1], [x + rw, y, -1, 1], [x, y + rh, 1, -1], [x + rw, y + rh, -1, -1]]) {
    for (let j = 0; j < 3; j++) { const a = (0.15 + j * 0.6) * Math.PI / 4, len = (14 - j * 2) * u;
      const ex = cx0 + sx * Math.cos(a) * len, ey = cy0 + sy * Math.sin(a) * len;
      ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx0 + (ex - cx0) * 0.55, cy0 + (ey - cy0) * 0.55); ctx.lineTo(cx0 + (ex - cx0) * 0.55 + sx * 4 * u, cy0 + (ey - cy0) * 0.55 - sy * 2 * u); ctx.stroke(); }
  }
  // cracks: one more jagged line for each crack
  const cracks = r.cracks || 0, ix = x + rw * 0.5, iy = y + rh * 0.42;
  if (cracks) { // a crack spreading out from one impact point: more rays, longer, with every crack
    const rays = [];
    for (let c = 0; c < cracks; c++) for (let j = 0; j < 3; j++) rays.push({ a: (c * 3 + j) * 2.4 + (Math.max(0, k) % 5) * 0.7, len: (0.3 + 0.12 * c) * rh });
    for (const [wd, col] of [[3.2, 'rgba(10,40,70,0.55)'], [1.5, 'rgba(255,255,255,0.95)']]) {
      ctx.lineWidth = wd * u; ctx.strokeStyle = col; ctx.lineJoin = 'round';
      for (const ray of rays) {
        ctx.beginPath(); ctx.moveTo(ix, iy);
        for (let j = 1; j <= 3; j++) { const f = j / 3, wob = (j < 3 ? (j % 2 ? 0.25 : -0.25) : 0); ctx.lineTo(ix + Math.cos(ray.a + wob) * ray.len * f, iy + Math.sin(ray.a + wob) * ray.len * f); }
        ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.arc(ix, iy, (2 + cracks) * u, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 3 * u; ctx.strokeStyle = `rgba(170,230,255,${0.7 + 0.3 * Math.sin(S.now * 3 + Math.max(0, k))})`; ctx.strokeRect(x + 2 * u, y + 2 * u, rw - 4 * u, rh - 4 * u);
  tag('FROZEN', x + rw / 2, y + 8 * u, '#2a8ad0');
  // the prize, at the bottom, with the cracks left as little ice pips
  const py = y + rh - 11 * u, label = '❄ ' + Math.round(r.ice).toLocaleString('en-US');
  const gf = S.now - (S.iceGrowFx[k] || -9), pop = gf >= 0 && gf < 0.35 ? 1 + 0.35 * (1 - gf / 0.35) : 1;
  ctx.save(); ctx.translate(x + rw / 2, py); ctx.scale(pop, pop);
  rrect(ctx, -rw / 2 + 5 * u, -8 * u, rw - 10 * u, 16 * u, 8 * u); ctx.fillStyle = 'rgba(6,30,60,0.85)'; ctx.fill(); ctx.lineWidth = 1 * u; ctx.strokeStyle = '#bfe8ff'; ctx.stroke();
  fitText(ctx, label, 0, 0.5 * u, 10 * u, rw - 16 * u, { font: F_UI, weight: 900, fill: '#e8f8ff' });
  ctx.restore();
  for (let j = 0; j < CFG.frostHits; j++) { const on = j >= cracks, px = x + rw / 2 + (j - (CFG.frostHits - 1) / 2) * 9 * u;
    ctx.beginPath(); ctx.moveTo(px, py - 14 * u); ctx.lineTo(px + 3 * u, py - 11 * u); ctx.lineTo(px, py - 8 * u); ctx.lineTo(px - 3 * u, py - 11 * u); ctx.closePath();
    ctx.fillStyle = on ? '#bfe8ff' : 'rgba(60,80,100,0.6)'; ctx.fill(); }
  ctx.restore();
}
// ---- the Kraken's Grip (Atlantis)
/** A tentacle along a cubic curve from p0 (thick) to p3 (thin): a dark rim, a purple body with a sheen, pale suckers. */
function tentacle(p0, p1, p2, p3, w0, w1, alpha = 1) {
  const u = L.u, n = 30, pts = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
    pts.push({ x: a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], y: a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1], r: (w0 + (w1 - w0) * t) / 2 });
  }
  ctx.save(); ctx.globalAlpha = alpha;
  for (const q of pts) { ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 1.6 * u, 0, TAU); ctx.fillStyle = '#16021e'; ctx.fill(); }
  for (const q of pts) { ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fillStyle = '#7a2470'; ctx.fill(); }
  for (const q of pts) { ctx.beginPath(); ctx.arc(q.x - q.r * 0.3, q.y - q.r * 0.35, q.r * 0.5, 0, TAU); ctx.fillStyle = 'rgba(240,140,210,0.32)'; ctx.fill(); }
  for (let j = 2; j < n - 1; j += 3) { // suckers down the inner side
    const q = pts[j], dx = pts[j + 1].x - pts[j - 1].x, dy = pts[j + 1].y - pts[j - 1].y, len = Math.hypot(dx, dy) || 1;
    const sx = q.x - dy / len * q.r * 0.5, sy = q.y + dx / len * q.r * 0.5, sr = Math.max(1, q.r * 0.34);
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fillStyle = '#f6c8e0'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, sr * 0.5, 0, TAU); ctx.fillStyle = '#a04880'; ctx.fill();
  }
  ctx.restore();
}
/** A reel in the Kraken's grip: the water goes dark, a tentacle wraps round it, and pips for the hits left. */
function drawGripped(k, x, y, rw, rh, r) {
  const u = L.u, f = S.now - S.gripFx[k], grab = f >= 0 && f < 0.5 ? ease(f / 0.5) : 1;
  const hf = S.now - S.lashFx[k], jig = hf >= 0 && hf < 0.35 ? Math.sin(hf * 60) * 4 * u * (1 - hf / 0.35) : 0;
  const sway = Math.sin(S.now * 1.7 + k) * 4 * u, hits = CFG.krakenHits, left = r.grip;
  ctx.save();
  ctx.fillStyle = `rgba(14,0,34,${0.45 * grab})`; ctx.fillRect(x, y, rw, rh);
  ctx.beginPath(); ctx.rect(x - 8 * u, y - 4 * u, rw + 16 * u, rh + 12 * u); ctx.clip();
  ctx.translate(jig, 0);
  // the tentacle rises from under the reel, crosses it and curls over the top; it shrinks back as it takes hits
  const thick = (10 + 6 * left / hits) * u, bx = x + rw * 0.82, by = y + rh + 8 * u;
  const ex = x + rw * 0.22 + sway, ey = y + rh * (0.16 + 0.1 * (1 - left / hits));
  tentacle([bx, by], [x - rw * 0.3, y + rh * 0.9], [x + rw * 1.25 + sway, y + rh * 0.3], [bx + (ex - bx) * grab, by + (ey - by) * grab], thick * grab, 3.5 * u);
  ctx.restore();
  ctx.lineWidth = 3 * u; ctx.strokeStyle = `rgba(208,64,138,${0.65 + 0.3 * Math.sin(S.now * 4 + k)})`; ctx.strokeRect(x + 2 * u, y + 2 * u, rw - 4 * u, rh - 4 * u);
  tag('GRIPPED', x + rw / 2, y + 8 * u, '#b0306a');
  for (let j = 0; j < hits; j++) { // the hits still needed: pink while the grip holds, dark once beaten back
    const on = j < left, px = x + rw / 2 + (j - (hits - 1) / 2) * 10 * u, py = y + rh - 8 * u;
    ctx.beginPath(); ctx.arc(px, py, 3.6 * u, 0, TAU); ctx.fillStyle = on ? '#ff6ab0' : 'rgba(40,20,50,0.75)'; ctx.fill();
    ctx.lineWidth = 1.2 * u; ctx.strokeStyle = on ? '#ffe0f0' : 'rgba(200,160,220,0.45)'; ctx.stroke();
  }
}

// ---- the Blossom Tree (Sakura Shrine)
/** The tree's shape: branches from a fixed seed, so it grows the same way every game. */
const TREE = (() => {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const branches = [], tips = [];
  (function grow(x, y, a, len, depth, from) {
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, id = branches.length;
    branches.push({ x, y, ex, ey, depth, w: Math.max(0.6, 4.2 - depth * 0.9) });
    if (depth >= 4) { tips.push({ x: ex, y: ey, b: id, r: rnd() }); return; }
    const n = depth === 0 ? 3 : 2;
    for (let k = 0; k < n; k++) grow(ex, ey, a + (k - (n - 1) / 2) * (0.55 + rnd() * 0.3) + (rnd() - 0.5) * 0.2, len * (0.68 + rnd() * 0.12), depth + 1, id);
  })(0, 0, -Math.PI / 2, 1, 0, -1);
  tips.sort((p, q) => p.r - q.r); // blossoms open in a scattered order
  return { branches, tips };
})();
/** Draws the tree, its base at (x, y), h tall; f = how grown (0 a sapling, 1 full bloom). */
function blossomTree(x, y, h, f, glow) {
  const u = L.u, sc = h * 0.32 * (0.55 + 0.45 * Math.min(1, f * 1.6)), depthShown = Math.min(4, 1 + f * 5), sway = Math.sin(S.now * 1.3) * 0.015;
  ctx.save();
  // the mound, and a little stone lantern-coloured glow when it's close
  if (glow > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glow * 0.55; ctx.drawImage(SPR.aura, x - h * 0.7, y - h * 1.15, h * 1.4, h * 1.4); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  ctx.beginPath(); ctx.ellipse(x, y, h * 0.34, h * 0.07, 0, 0, TAU); ctx.fillStyle = lin(ctx, 0, y - h * 0.07, 0, y + h * 0.07, ['#5a8a3a', '#2a4a1a']); ctx.fill();
  ctx.lineCap = 'round';
  for (const br of TREE.branches) {
    const vis = clamp(depthShown - br.depth, 0, 1); if (vis <= 0) continue;
    const k = 1 + sway * br.depth * 3, x0 = x + br.x * sc * k, y0 = y + br.y * sc, x1 = x0 + (br.ex - br.x) * sc * vis * k, y1 = y0 + (br.ey - br.y) * sc * vis;
    ctx.lineWidth = br.w * u * (0.6 + 0.4 * Math.min(1, f * 2)); ctx.strokeStyle = br.depth < 2 ? '#4a2a1a' : '#6a3a24';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  // blossoms open at the tips, one by one as it grows
  const open = f * TREE.tips.length, bs = 10 * u;
  TREE.tips.forEach((tp, n) => {
    const v = clamp(open - n, 0, 1); if (v <= 0) return;
    const k = 1 + sway * 12, px = x + tp.x * sc * k, py = y + tp.y * sc, s2 = bs * (0.5 + 0.5 * v) * (f >= 1 ? 1.15 + 0.08 * Math.sin(S.now * 5 + n) : 1);
    ctx.globalAlpha = v; ctx.drawImage(SPR.plain[CFG.bloomSym], px - s2 / 2, py - s2 / 2, s2, s2);
  });
  ctx.restore();
}
/** The tree beside the SPIN button (Sakura Shrine), with how many blossoms it still needs. */
function drawTreeHud() {
  const u = L.u, g = S.game; if (!g || g.table !== 'japan') return;
  if (!S.tree || S.tree.g !== g) S.tree = { g, v: g.bloom, t: g.bloomTarget, shown: g.bloom };
  const T = S.tree; T.shown = lerp(T.shown, T.v, 0.12);
  const x = 40 * u, y = L.by + L.bh + 122 * u, h = 80 * u, f = clamp(T.shown / T.t, 0, 1);
  const pf = S.now - S.treeFx, pop = pf >= 0 && pf < 0.4 ? 1 + 0.12 * Math.sin(pf / 0.4 * Math.PI) : 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop); ctx.translate(-x, -y);
  blossomTree(x, y, h, f, f > 0.75 ? 0.4 + 0.3 * Math.sin(S.now * 5) : 0);
  ctx.restore();
  text(ctx, Math.min(T.v, T.t) + ' / ' + T.t, x, y + 9 * u, 8.5 * u, { weight: 900, fill: '#ffd0e4', stroke: '#3a0a20', strokeW: 2.5 * u });
}
const STORM_DUR = 2.8;
/** FULL BLOOM: the tree flares, and a storm of petals sweeps across the machine. */
function showBloom(o) {
  S.storm = { t0: S.now, points: o.points, n: o.n };
  banner('FULL BLOOM!', 'PETAL STORM · +' + o.points.toLocaleString('en-US') + ' · ' + o.gifts.length + ' SPECIALS');
  sfx('jackpot', 0.7, 1.15); sfx('fire', 0.5, 1.4); later(0.4, () => sfx('bigwin', 0.55)); later(1.0, () => sfx('chime', 0.6)); buzz([40, 30, 40, 30, 160]); MUSIC.duck(STORM_DUR);
  S.hype = Math.max(S.hype, S.now + STORM_DUR); S.shake = Math.max(S.shake, 7 * L.u);
  const tx = 40 * L.u, ty = L.by + L.bh + 90 * L.u;
  sparkle(tx, ty, '#ffb8d0', 50); sparkle(tx, ty, '#ffffff', 24); later(0.6, () => coinShower(70));
}
function drawStorm() {
  const Z = S.storm; if (!Z) return;
  const u = L.u, a = S.now - Z.t0; if (a > STORM_DUR) { S.storm = null; return; }
  const fade = a > STORM_DUR - 0.5 ? (STORM_DUR - a) / 0.5 : clamp(a / 0.2, 0, 1);
  ctx.save(); ctx.globalAlpha = fade * 0.35; ctx.fillStyle = '#ff9ac8'; ctx.globalCompositeOperation = 'lighter'; ctx.fillRect(0, 0, L.W, L.H); ctx.restore();
  ctx.save(); ctx.globalAlpha = fade;
  for (let k = 0; k < 70; k++) { // petals blowing from the tree, up and across the machine
    const sp = 0.6 + ((k * 0.618) % 1) * 0.6, t = a * sp - (k % 10) * 0.05; if (t <= 0) continue;
    const px = -20 * u + ((t * 0.55 + k * 0.137) % 1.2) * (L.W + 40 * u), py = L.H * (0.78 - ((k * 0.377) % 1) * 0.7) - t * 60 * u + Math.sin(t * 4 + k) * 18 * u, n = (8 + (k % 4) * 4) * u;
    ctx.save(); ctx.translate(px, py); ctx.rotate(t * 3 + k); ctx.drawImage(SPR.plain[CFG.bloomSym], -n / 2, -n / 2, n, n); ctx.restore();
  }
  ctx.restore();
  const ta = clamp((a - 0.3) / 0.35, 0, 1); if (ta <= 0) return;
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(L.W / 2, L.by + 34 * u); const kk = easeBack(ta) * (1 + 0.04 * Math.sin(S.now * 8)); ctx.scale(kk, kk);
  fitText(ctx, 'FULL BLOOM!', 0, 0, 34 * u, L.W - 24 * u, { font: F_TITLE, fill: lin(ctx, 0, -18 * u, 0, 18 * u, ['#ffffff', '#ffb8d0', '#e0407a']), stroke: '#3a0a20', strokeW: 5 * u });
  text(ctx, 'PETAL STORM  +' + Z.points.toLocaleString('en-US'), 0, 30 * u, 16 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#3a0a20', strokeW: 4 * u });
  ctx.restore();
}

// ---- the Four Kings (Palace of Four Kings)
const KING_NAMES = { 0: 'NORTH', 4: 'EAST', 10: 'WEST', 14: 'SOUTH' };
/** A little golden crown (three points, a jewel on each). */
function crownIcon(x, y, s, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.moveTo(-s, s * 0.55); ctx.lineTo(-s, -s * 0.35); ctx.lineTo(-s * 0.5, s * 0.05); ctx.lineTo(0, -s * 0.6);
  ctx.lineTo(s * 0.5, s * 0.05); ctx.lineTo(s, -s * 0.35); ctx.lineTo(s, s * 0.55); ctx.closePath();
  ctx.fillStyle = goldGrad(ctx, -s * 0.6, s * 0.55); ctx.fill(); ctx.lineWidth = Math.max(1, s * 0.14); ctx.strokeStyle = '#6a2a00'; ctx.stroke();
  ctx.fillStyle = '#e8282a'; for (const [jx, jy] of [[-s, -s * 0.42], [0, -s * 0.68], [s, -s * 0.42]]) { ctx.beginPath(); ctx.arc(jx, jy, s * 0.17, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#30c870'; ctx.beginPath(); ctx.arc(0, s * 0.22, s * 0.16, 0, TAU); ctx.fill();
  ctx.restore();
}
/** A corner reel whose King sits on his throne: an imperial red-and-gold frame, his crown and his name. */
function drawThrone(k, x, y, rw, rh) {
  const u = L.u, f = S.now - S.throneFx[k], slam = f >= 0 && f < 0.45 ? 1 + 1.4 * (1 - ease(f / 0.45)) : 1, pulse = 0.75 + 0.25 * Math.sin(S.now * 3 + k);
  ctx.save();
  ctx.fillStyle = `rgba(255,180,40,${0.08 + 0.05 * pulse})`; ctx.fillRect(x, y, rw, rh);
  ctx.lineWidth = 4 * u; ctx.strokeStyle = `rgba(232,40,42,${0.9 * pulse})`; ctx.strokeRect(x + 3 * u, y + 3 * u, rw - 6 * u, rh - 6 * u);
  ctx.lineWidth = 2 * u; ctx.strokeStyle = '#ffd040'; ctx.strokeRect(x + 1.5 * u, y + 1.5 * u, rw - 3 * u, rh - 3 * u);
  ctx.fillStyle = '#ffd040'; for (const [qx, qy] of [[x, y], [x + rw, y], [x, y + rh], [x + rw, y + rh]]) ctx.fillRect(qx - 3.5 * u, qy - 3.5 * u, 7 * u, 7 * u);
  ctx.restore();
  crownIcon(x + rw / 2, y + 9 * u, 6.5 * u * slam);
  tag(KING_NAMES[k] + ' KING', x + rw / 2, y + rh - 9 * u, '#ffc020');
}
/** An empty throne on the Palace table: a faint crown in the reel's outer corner, waiting for its King. */
function emptyThrone(k, x, y, rw, rh) {
  const u = L.u, right = k % REELS_X === REELS_X - 1, bottom = k >= NREELS - REELS_X;
  crownIcon(right ? x + rw - 9 * u : x + 9 * u, bottom ? y + rh - 14 * u : y + 9 * u, 5 * u, 0.3 + 0.15 * Math.sin(S.now * 2 + k));
}
const KINGS_DUR = 2.9;
/** FOUR KINGS AWAKEN: beams of gold from the four corners meet in the middle, a huge crown, the prize. */
function showKingsWake(o) {
  S.kingsWake = { t0: S.now, points: o.points, spins: o.spins };
  banner('FOUR KINGS AWAKEN!', '+' + o.points.toLocaleString('en-US') + ' · ' + o.spins + ' FREE SPINS');
  sfx('jackpot', 0.8); sfx('fire', 0.8, 0.85); later(0.5, () => sfx('bigwin', 0.6)); later(1.1, () => sfx('bell', 0.6)); buzz([60, 40, 60, 40, 220]); MUSIC.duck(KINGS_DUR);
  S.hype = Math.max(S.hype, S.now + KINGS_DUR); S.shake = Math.max(S.shake, 10 * L.u);
  CFG.kingReels.forEach((k, n) => later(n * 0.12, () => { sparkle(reelCX(k), reelCY(k), '#ffd040', 30); sparkle(reelCX(k), reelCY(k), '#e8282a', 16); }));
  later(0.8, () => { coinShower(110); sparkle(L.bx + L.bw / 2, L.by + L.bh / 2, '#ffe27a', 60); });
}
function drawKingsWake() {
  const Z = S.kingsWake; if (!Z) return;
  const u = L.u, a = S.now - Z.t0; if (a > KINGS_DUR) { S.kingsWake = null; return; }
  const fade = a > KINGS_DUR - 0.4 ? (KINGS_DUR - a) / 0.4 : clamp(a / 0.2, 0, 1), mx = L.bx + L.bw / 2, my = L.by + L.bh / 2;
  ctx.save(); ctx.globalAlpha = fade;
  ctx.beginPath(); ctx.rect(L.bx, L.by, L.bw, L.bh); ctx.clip();
  ctx.fillStyle = 'rgba(20,2,6,0.55)'; ctx.fillRect(L.bx, L.by, L.bw, L.bh);
  // the four Kings on their corners, and beams of gold racing to the middle
  const reach = ease(clamp(a / 0.7, 0, 1));
  ctx.globalCompositeOperation = 'lighter';
  for (const k of CFG.kingReels) {
    const kx = reelCX(k), ky = reelCY(k), ex = kx + (mx - kx) * reach, ey = ky + (my - ky) * reach;
    for (const [wd, col] of [[14, 'rgba(232,40,42,0.35)'], [7, 'rgba(255,208,64,0.6)'], [2.5, 'rgba(255,255,230,0.95)']]) {
      ctx.lineWidth = wd * u * (1 + 0.15 * Math.sin(S.now * 20 + k)); ctx.strokeStyle = col; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.globalAlpha = fade * 0.7; ctx.drawImage(SPR.aura, kx - 50 * u, ky - 50 * u, 100 * u, 100 * u); ctx.globalAlpha = fade;
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const k of CFG.kingReels) { const n = REEL_W * L.cs; ctx.drawImage(SPR.reel[CFG.kingSym], reelCX(k) - n / 2, reelCY(k) - n / 2, n, n); crownIcon(reelCX(k), reelY(k) + 9 * u, 7 * u); }
  // where the beams meet: rays, then a huge crown
  const cf = clamp((a - 0.6) / 0.4, 0, 1);
  if (cf > 0) {
    sunburst(mx, my, (160 + 40 * cf) * u, S.now * 0.7, '#ffd040');
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade * (0.6 + 0.3 * Math.sin(S.now * 6)); ctx.drawImage(SPR.aura, mx - 110 * u, my - 110 * u, 220 * u, 220 * u); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
    crownIcon(mx, my - 6 * u, 34 * u * easeBack(cf) * (1 + 0.05 * Math.sin(S.now * 8)));
  }
  ctx.restore();
  const ta = clamp((a - 0.9) / 0.35, 0, 1); if (ta <= 0) return;
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(L.W / 2, L.by + 34 * u); const kk = easeBack(ta) * (1 + 0.04 * Math.sin(S.now * 8)); ctx.scale(kk, kk);
  fitText(ctx, 'FOUR KINGS AWAKEN!', 0, 0, 30 * u, L.W - 24 * u, { font: F_TITLE, fill: lin(ctx, 0, -16 * u, 0, 16 * u, ['#fff6c8', '#ffd040', '#e8282a']), stroke: '#2a0a00', strokeW: 5 * u });
  text(ctx, '+' + Z.points.toLocaleString('en-US') + '  ·  ' + Z.spins + ' FREE SPINS', 0, 30 * u, 16 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#2a0a00', strokeW: 4 * u });
  ctx.restore();
}
/** Over the pieces: meters, lock pips, locks, wild tags, the reel being chased, and payline wins. */
function drawReelOverlays() {
  const u = L.u, rw = REEL_W * L.cs, rh = REEL_H * L.cs, ph = S.ph;
  for (let k = 0; k < NREELS; k++) {
    const x = reelX(k), y = reelY(k), r = S.rv[k];
    // re-spin meter: segments along the bottom edge (the lock pips sit at its right end)
    const pips = !r.locked && !r.wild && !r.curse && !r.ice && !r.king && !(r.grip > 0) && r.sym < NREG, pipW = pips ? 23 * u : 0;
    const segs = CFG.respinMeter, gap = 1.5 * u, sw = (rw - 8 * u - pipW - gap * (segs - 1)) / segs, my = y + rh - 6 * u;
    S.meterShown[k] = lerp(S.meterShown[k], r.meter, 0.25);
    if (!r.locked && !r.wild && !r.curse && !r.ice && !r.king && !(r.grip > 0)) for (let j = 0; j < segs; j++) {
      const f = clamp(S.meterShown[k] - j, 0, 1), sx = x + 4 * u + j * (sw + gap);
      ctx.fillStyle = 'rgba(0,0,20,0.6)'; ctx.fillRect(sx, my, sw, 3.5 * u);
      if (f > 0) { ctx.fillStyle = r.meter >= segs - 2 ? `rgba(255,${200 + 55 * Math.sin(S.now * 10) | 0},120,1)` : '#ffd34a'; ctx.fillRect(sx, my, sw * f, 3.5 * u); }
    }
    // lock charge: 3 pips in the reel's colour (match the reel's own symbol inside it)
    if (pips) {
      const pf = S.now - S.pipFx[k], pop = pf >= 0 && pf < 0.4 ? 1 + 0.8 * (1 - pf / 0.4) : 1;
      for (let j = 0; j < CFG.lockCharge; j++) {
        const on = j < r.charge, px = x + rw - 21 * u + j * 7.5 * u, py = my + 1.75 * u, rad = 2.7 * u * (on && j === r.charge - 1 ? pop : 1);
        ctx.beginPath(); ctx.arc(px, py, rad, 0, TAU);
        ctx.fillStyle = on ? THEME.sym[r.sym][1] : 'rgba(0,0,20,0.55)'; ctx.fill();
        ctx.lineWidth = 1 * u; ctx.strokeStyle = on ? '#fff' : 'rgba(255,230,160,0.5)'; ctx.stroke();
      }
    }
    if (r.locked) { // gold border and a padlock
      const lf = S.now - S.lockFx[k], slam = lf >= 0 && lf < 0.4 ? 1 + 1.2 * (1 - ease(lf / 0.4)) : 1;
      ctx.lineWidth = 3 * u; ctx.strokeStyle = '#ffd34a'; ctx.strokeRect(x + 2 * u, y + 2 * u, rw - 4 * u, rh - 4 * u);
      padlock(x + rw / 2, y + 8 * u, 6.5 * u * slam);
    }
    if (r.wild) {
      ctx.lineWidth = 3 * u; ctx.strokeStyle = `rgba(255,${120 + 80 * Math.sin(S.now * 6 + k) | 0},40,0.95)`; ctx.strokeRect(x + 2 * u, y + 2 * u, rw - 4 * u, rh - 4 * u);
      tag('WILD', x + rw / 2, y + 8 * u, '#ff7a1e');
    }
    if (r.curse > 0) drawSealed(k, x, y, rw, rh, r.curse);
    if (r.ice > 0) drawFrozen(k, x, y, rw, rh, r);
    if (r.grip > 0) drawGripped(k, x, y, rw, rh, r);
    if (r.king) drawThrone(k, x, y, rw, rh);
    else if (THEME.id === 'china' && CFG.kingReels.includes(k) && !r.wild) emptyThrone(k, x, y, rw, rh);
    if (ph && ph.kind === 'spin' && ph.reels[k].held) { const hr = ph.reels[k]; tag(hr.sealed ? 'SEALED' : hr.frozen ? 'FROZEN' : hr.throne ? 'THRONE' : hr.gripped ? 'GRIPPED' : 'HELD', x + rw / 2, y + rh / 2, hr.sealed ? '#c070ff' : hr.frozen ? '#4ab8f0' : hr.throne ? '#ffc020' : hr.gripped ? '#d0408a' : '#ffd34a'); }
  }
  // lines building up as the spin's reels land: each alive line grows across the reels in its colour
  if (ph && ph.kind === 'spin' && S.build && S.build.upto >= 1) {
    for (const r of S.build.runs) {
      if (r.n <= S.build.upto && r.n < 3) continue; // a 2 in a row that died: gone
      const last = Math.min(r.n, S.build.upto + 1); if (last < 2) continue;
      const col = LINE_COLS[r.line], pts = CFG.lines[r.line].slice(0, last).map((row, c) => [reelCX(row * REELS_X + c), reelCY(row * REELS_X + c)]);
      const glow = 0.6 + 0.4 * Math.sin(S.now * 12);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const path = () => { ctx.beginPath(); pts.forEach(([px, py], j) => j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); };
      path(); ctx.lineWidth = 12 * u; ctx.strokeStyle = rgba(col, 0.25 * glow); ctx.stroke();
      path(); ctx.lineWidth = 4 * u; ctx.strokeStyle = col; ctx.stroke();
      for (const [px, py] of pts) { ctx.beginPath(); ctx.arc(px, py, 5 * u, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2 * u; ctx.strokeStyle = col; ctx.stroke(); }
      CFG.lines[r.line].slice(0, last).forEach((row, c) => { const k = row * REELS_X + c; ctx.lineWidth = 3 * u; ctx.strokeStyle = rgba(col, glow); rrect(ctx, reelX(k) + 2 * u, reelY(k) + 2 * u, rw - 4 * u, rh - 4 * u, 5 * u); ctx.stroke(); });
    }
  }
  // a column stopping slowly: something could be about to land
  if (ph && ph.kind === 'spin') for (let c = 2; c < REELS_X; c++) {
    if (!ph.tease[c] || S.phT < ph.stops[c - 1] || S.phT > ph.stops[c]) continue;
    const x = L.bx + c * rw, a = 0.5 + 0.5 * Math.sin(S.now * 14);
    ctx.lineWidth = 4 * u; ctx.strokeStyle = `rgba(255,220,90,${0.5 + 0.5 * a})`; ctx.strokeRect(x + 2 * u, L.by + 2 * u, rw - 4 * u, L.bh - 4 * u);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,200,80,${0.12 + 0.1 * a})`; ctx.fillRect(x, L.by, rw, L.bh); ctx.globalCompositeOperation = 'source-over';
  }
  // near misses (2 in a row on a line): the line glows faintly and the reel to chase pulses
  if (!busy() && !S.winShow) {
    const seen = new Set();
    for (const nm of S.game.nearMisses().slice(0, 4)) {
      const L5 = CFG.lines[nm.line], pts = L5.slice(0, 3).map((row, col) => [reelCX(row * REELS_X + col), reelCY(row * REELS_X + col)]);
      ctx.setLineDash([5 * u, 5 * u]); ctx.lineWidth = 2.5 * u; ctx.strokeStyle = rgba(LINE_COLS[nm.line], 0.45);
      ctx.beginPath(); pts.forEach(([px, py], j) => j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke(); ctx.setLineDash([]);
      if (seen.has(nm.need)) continue; seen.add(nm.need);
      const a = 0.5 + 0.5 * Math.sin(S.now * 4);
      ctx.lineWidth = 2.5 * u; ctx.strokeStyle = `rgba(255,236,150,${0.35 + 0.5 * a})`;
      ctx.setLineDash([4 * u, 3 * u]); ctx.strokeRect(reelX(nm.need) + 3 * u, reelY(nm.need) + 3 * u, rw - 6 * u, rh - 6 * u); ctx.setLineDash([]);
      if (S.view === 'reels') tag('WORK THIS REEL', reelCX(nm.need), reelY(nm.need) + rh - 12 * u, '#ffe27a');
    }
  }
  drawWins();
}
function padlock(x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.lineWidth = s * 0.28; ctx.strokeStyle = '#7a4c08'; ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.45, Math.PI, 0); ctx.stroke();
  ctx.lineWidth = s * 0.16; ctx.strokeStyle = '#fff0b0'; ctx.stroke();
  rrect(ctx, -s * 0.7, -s * 0.2, s * 1.4, s * 1.1, s * 0.2); ctx.fillStyle = goldGrad(ctx, -s * 0.2, s * 0.9); ctx.fill();
  ctx.lineWidth = s * 0.1; ctx.strokeStyle = '#7a4c08'; ctx.stroke();
  ctx.fillStyle = '#3a2000'; ctx.beginPath(); ctx.arc(0, s * 0.25, s * 0.16, 0, TAU); ctx.fill();
  ctx.restore();
}
function tag(label, x, y, col) {
  const u = L.u; ctx.font = `900 ${Math.round(8 * u)}px ${F_UI}`;
  const w = ctx.measureText(label).width + 8 * u;
  rrect(ctx, x - w / 2, y - 5 * u, w, 12 * u, 6 * u); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  rrect(ctx, x - w / 2, y - 6 * u, w, 12 * u, 6 * u); ctx.fillStyle = lin(ctx, 0, y - 6 * u, 0, y + 6 * u, ['#ffffff', col, shade(col, 0.8)]); ctx.fill();
  ctx.lineWidth = 1 * u; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
  text(ctx, label, x, y + 0.5 * u, 8 * u, { weight: 900, fill: '#1a0a14', shadow: false });
}
/** Winning paylines: drawn across the reels in the line's colour, the winning reels framed, the pay shown. */
function drawWins() {
  const W0 = S.winShow; if (!W0) return;
  const u = L.u, age = S.now - W0.t0, rw = REEL_W * L.cs, rh = REEL_H * L.cs;
  if (age > 3.2) { S.winShow = null; return; }
  const fade = age > 2.6 ? (3.2 - age) / 0.6 : 1;
  W0.wins.forEach((w, n) => {
    const f = clamp((age - n * 0.18) / 0.35, 0, 1); if (f <= 0) return;
    const col = LINE_COLS[w.line], pts = CFG.lines[w.line].map((row, c) => [reelCX(row * REELS_X + c), reelCY(row * REELS_X + c)]);
    const seg = f * (pts.length - 1), whole = Math.floor(seg);
    const path = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let j = 1; j <= whole; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      if (whole < pts.length - 1) { const fr = seg - whole; ctx.lineTo(lerp(pts[whole][0], pts[whole + 1][0], fr), lerp(pts[whole][1], pts[whole + 1][1], fr)); } };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalAlpha = fade;
    path(); ctx.lineWidth = 11 * u; ctx.strokeStyle = rgba(col, 0.3); ctx.stroke();
    path(); ctx.lineWidth = 5 * u; ctx.strokeStyle = col; ctx.stroke();
    path(); ctx.lineWidth = 1.6 * u; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    if (f >= 1) {
      const pulse = 0.6 + 0.4 * Math.sin(S.now * 10 + n);
      for (const k of w.reels) { ctx.lineWidth = 3.5 * u; ctx.strokeStyle = rgba(col, pulse); rrect(ctx, reelX(k) + 2 * u, reelY(k) + 2 * u, rw - 4 * u, rh - 4 * u, 5 * u); ctx.stroke(); }
      const k = w.reels[w.reels.length - 1];
      tag((w.count) + '× +' + w.pay.toLocaleString('en-US'), reelCX(k), reelY(k) + rh - 14 * u, col);
    }
    ctx.globalAlpha = 1;
  });
}

// ================================================================== phases (the engine's results, played as animation)
const TICK = 0.045; // seconds per cell of falling
function startPhase(ph) {
  S.ph = ph; S.phT = 0;
  if (ph.points > 0) S.scoreShown = (S.scoreShown || 0) + ph.points; // the score counts up as each win plays, not all at once
  if (ph.run) {
    if (!S.run) { S.run = Object.assign({}, ph.run); S.runGifts = 0; banner('FREE SPIN RUN', ph.run.of + ' SPINS IN A ROW · EVERY WIN DROPS A SPECIAL'); MUSIC.duck(0.5); }
    else if (ph.run.mult > S.run.mult) { // the multiplier climbs
      floater('×' + ph.run.mult + ' MULTIPLIER!', L.W / 2, L.by + L.bh * 0.5, '#ff9ad0', 28, 1.5);
      sfx('bell', 0.55); buzz([30, 30, 60]); sparkle(L.W / 2, L.by - 10 * L.u, '#ff6ac8', 30); S.runFx = S.now;
    }
    S.run = Object.assign({}, ph.run);
  }
  if (ph.kind === 'swap') { ph.dur = ph.ok ? 0.15 : 0.34; sfx('swap', 0.5, ph.ok ? 1 : 0.85); }
  else if (ph.kind === 'clear') beginClear(ph);
  else if (ph.kind === 'fall') {
    ph.dur = ph.ticks * TICK + 0.1;
    ph.moving = new Map(); for (const m of ph.moves) ph.moving.set(m.p.id, m);
  } else if (ph.kind === 'shuffle') {
    ph.dur = 1.0; sfx('shuffle', 0.7); buzz(30);
    if (ph.stuck) banner('NO MOVES', 'SHUFFLING THE MACHINE');
  } else if (ph.kind === 'spin') beginSpin(ph);
  else if (ph.kind === 'reels') beginReels(ph);
  else if (ph.kind === 'jackpot') beginJackpot(ph);
  else if (ph.kind === 'gift') beginGift(ph);
  else if (ph.kind === 'favour') beginFavour(ph);
  else if (ph.kind === 'bonusfs') beginBonusFs(ph);
}
/** Free spins won another way than scatters or the Treasure: GODS' CHAIN, FIVE OF A KIND, ORB CLASH. */
function beginBonusFs(ph) {
  ph.dur = 1.9;
  const names = ph.triggers.map(t => t.name).join(' + ');
  banner('+' + ph.spins + ' FREE SPIN' + (ph.spins > 1 ? 'S' : ''), names);
  sfx('jackpot', 0.65, 1.2); elemSfx(0.8); later(0.25, () => sfx('bell', 0.6, 1.1)); buzz([40, 30, 40, 30, 120]); MUSIC.duck(1.6);
  S.shake = Math.max(S.shake, 6 * L.u);
  ph.triggers.forEach((t, k) => later(0.15 + k * 0.3, () => {
    floater(t.name + (t.sub ? ' · ' + t.sub : '') + '!', L.W / 2, L.by + L.bh * (0.42 + k * 0.1), '#ffe27a', 18, 1.4);
    sparkle(L.W / 2, L.by + L.bh * (0.42 + k * 0.1), '#ffe27a', 36);
  }));
  coinShower(40);
}
/** A full spin: columns stop left to right; a column that could finish a line (or a scatter run) stops slowly. */
function beginSpin(ph) {
  const stops = []; let extra = 0;
  const quick = !!ph.run; // free spin runs roll faster
  for (let c = 0; c < REELS_X; c++) { if (ph.tease[c]) extra += quick ? 0.9 : 1.4; stops.push((quick ? 0.75 : 1.1) + c * (quick ? 0.3 : 0.42) + extra); }
  // after the last stop, every reel that gives moves is counted one at a time (MOVE_STEP apart), then the result
  const givers = ph.moves ? ph.moves.per.filter(v => v > 0).length : 0;
  ph.countAt = stops[REELS_X - 1] + 0.45;
  // a normal spin keeps the big reel symbols in front until its moves are counted; then the board deals in under them
  ph.dropAt = ph.moves ? ph.countAt + givers * MOVE_STEP + (ph.moves.topUp > 0 ? 0.6 : 0.1) + 0.45 : 0;
  ph.dur = ph.moves ? ph.dropAt + 0.75 : stops[REELS_X - 1] + 0.55; ph.nextTick = 0;
  ph.stops = stops;
  S.hype = Math.max(S.hype, S.now + ph.dur); // the cabinet lights chase the whole spin
  S.rv = ph.reelsAfter; S.winShow = null;
  S.spinA = ph.reels.map(r => r.held ? null : { t0: S.now + 0.12, dur: stops[r.k % REELS_X] - 0.12, from: r.from, to: r.to, hold: ph.run ? 1e9 : ph.moves ? S.now + ph.dropAt - 0.1 : 0 });
  sfx('lever', 0.7); buzz(25);
  // as each column lands: if a line is still alive through it, a brass stab that gets louder and longer
  // (dun ... duun ... duuun ... DUUUUN); each sarcophagus that lands rings a chime a step higher
  const runs = lineRuns(ph.reelsAfter);
  S.build = { runs, upto: -1 };
  let scat = 0;
  stops.forEach((st, c) => later(st, () => {
    if (S.ph !== ph) return;
    S.build.upto = c;
    sfx('stop', 0.6, 1 + c * 0.05); buzz(12);
    const alive = runs.filter(r => r.n > c);
    if (c >= 1 && alive.length) {
      sfx('dun' + c, 0.72 + c * 0.12); buzz(c >= 3 ? [40, 30, 90] : 20 + c * 12);
      S.shake = Math.max(S.shake, (2 + c * 2) * L.u);
      if (c >= 2) S.hype = Math.max(S.hype, S.now + 0.8 + c * 0.3);
      if (c === 4) MUSIC.duck(1.6);
      const lit = new Set(); alive.forEach(r => CFG.lines[r.line].slice(0, c + 1).forEach((row, col) => lit.add(row * REELS_X + col)));
      lit.forEach(k => { if (k % REELS_X === c) { S.hitFx[k] = S.now; sparkle(reelCX(k), reelCY(k), LINE_COLS[alive[0].line], 10 + c * 6); } else S.reelFx[k] = S.now; });
    }
    let n = 0;
    for (let row = 0; row < REELS_Y; row++) { const k = row * REELS_X + c; if (S.rv[k].sym === SCATTER && !S.rv[k].wild) { n++; scat++; S.hitFx[k] = S.now; sparkle(reelCX(k), reelCY(k), '#ff6ab0', 14); } }
    if (n) sfx('chime', 0.5 + 0.1 * scat, [1, 1.26, 1.5, 2, 2.52][Math.min(scat, 5) - 1]);
    if (c + 1 < REELS_X && ph.tease[c + 1]) sfx('tease', 0.45);
    // moves: once the last column lands, the reels that give moves light up one by one, left to right
    if (c === REELS_X - 1 && ph.moves) countMoves(ph);
  }));
}
const MOVE_STEP = 0.24; // seconds between reels as the moves are counted after a spin
/** After a spin: each reel that gives moves flashes and pops its green +N, and the MOVES counter ticks up. */
function countMoves(ph) {
  const order = [];
  for (let c = 0; c < REELS_X; c++) for (let row = 0; row < REELS_Y; row++) { const k = row * REELS_X + c; if (ph.moves.per[k] > 0) order.push(k); }
  order.forEach((k, n) => later(0.45 + n * MOVE_STEP, () => {
    if (S.ph !== ph) return;
    const v = ph.moves.per[k];
    S.hud.moves += v; S.movesFx = S.now; S.hitFx[k] = S.now;
    floater('+' + v, reelCX(k), reelCY(k) + 6 * L.u, '#8affc0', 20 + v * 6, 1.1);
    sparkle(reelCX(k), reelCY(k), '#8affc0', 8 + v * 4);
    sfx('coin', 0.45, 0.9 + n * 0.05); buzz(8);
  }));
  const end = 0.45 + order.length * MOVE_STEP;
  if (ph.moves.topUp > 0) later(end, () => { if (S.ph !== ph) return; S.hud.moves += ph.moves.topUp; S.movesFx = S.now; floater('+' + ph.moves.topUp + ' (MIN ' + CFG.movesMin + ')', L.W / 2 + 120 * L.u, Y(128), '#8affc0', 10, 1.2); sfx('charge', 0.4, 1.1); });
  later(end + (ph.moves.topUp > 0 ? 0.6 : 0.1), () => {
    if (S.ph !== ph) return; S.movesFx = S.now; sfx('charge', 0.5, 1.3);
    if (ph.moves.total >= 12 && !(S.lastSpin && S.lastSpin.points)) { banner(ph.moves.total + ' MOVES!', 'THE GODS ARE GENEROUS'); sfx('bell', 0.5); sparkle(L.W / 2 + 132 * L.u, Y(118), '#8affc0', 24); }
  });
}
/** For each payline: how many reels from the left match (WILD counts as anything; SCATTER breaks a line). */
function lineRuns(rv) {
  const eff = k => rv[k].grip > 0 ? GRIPPED : rv[k].wild ? WILD : rv[k].sym;
  const out = [];
  CFG.lines.forEach((L5, line) => {
    let t = -1, n = 0;
    for (let col = 0; col < REELS_X; col++) {
      const s2 = eff(L5[col] * REELS_X + col);
      if (s2 === SCATTER || s2 === GRIPPED) break;
      if (s2 !== WILD) { if (t < 0) t = s2; else if (s2 !== t) break; }
      n++;
    }
    if (n >= 2) out.push({ line, n });
  });
  return out;
}
const MINI_DUR = 1.0, MINI_GAP = 0.22; // a mini re-spin's length, and the gap between several starting
/** What a clear did to the reels: pips, wild reels, locks, mini re-spins, then any payline wins and free spins. */
function beginReels(ph) {
  let t = 0;
  if (ph.charges.length) { sfx('charge', 0.45, 1 + 0.1 * ph.charges.length); ph.charges.forEach(k => { S.pipFx[k] = S.now; }); buzz(10); }
  if (ph.wilds.length) {
    sfx('wildconv', 0.7); elemSfx(0.55, 1.1); buzz([20, 30, 40]); t = 0.55;
    ph.wilds.forEach(k => { S.reelFx[k] = S.now; floater('WILD REEL!', reelCX(k), reelCY(k), '#ffb84a', 13, 1.3); sparkle(reelCX(k), reelCY(k), '#ffb020', 26); });
  }
  if (ph.locks.length) {
    sfx('lock', 0.75); buzz([40, 30, 40]); t = Math.max(t, 0.55);
    ph.locks.forEach(k => { S.lockFx[k] = S.now; S.reelFx[k] = S.now; floater('LOCKED!', reelCX(k), reelCY(k), '#ffe27a', 13, 1.3); sparkle(reelCX(k), reelCY(k), '#ffd34a', 20); });
  }
  if (ph.seals && ph.seals.length) { sfx('lock', 0.45, 1.4); buzz(15); ph.seals.forEach(k => { S.sealFx[k] = S.now; sparkle(reelCX(k), reelY(k) + REEL_H * L.cs - 8 * L.u, '#ff5a6a', 10); }); }
  if (ph.opened && ph.opened.length) { // a sarcophagus bursts open: what's inside pops out, then its reel re-spins
    t = Math.max(t, 1.1);
    sfx('jackpot', 0.6); later(0.35, () => sfx('bigwin', 0.5)); buzz([50, 30, 50, 30, 150]); S.shake = Math.max(S.shake, 8 * L.u); MUSIC.duck(1.5);
    ph.opened.forEach(o => {
      const x = reelCX(o.k), y = reelCY(o.k); S.reelFx[o.k] = S.now; S.sealFx[o.k] = S.now;
      sparkle(x, y, '#c070ff', 40); sparkle(x, y, '#ffd34a', 30); coinShower(50);
      floater('SARCOPHAGUS OPENS!', x, y - L.cs * 1.2, '#e0a0ff', 14, 1.6);
      later(0.35, () => floater(o.kind === 'points' ? '+' + o.points.toLocaleString('en-US') : o.kind === 'spin' ? '+1 SPIN!' : (o.sp === CROSS ? 'A CROSS INSIDE!' : 'A POWER INSIDE!'), x, y, '#ffe27a', 20, 1.6));
    });
  }
  if (ph.sealed && ph.sealed.length) {
    t = Math.max(t, 0.6); sfx('lock', 0.7, 0.8); buzz([40, 40, 40]);
    ph.sealed.forEach(k => { S.sealFx[k] = S.now; floater('SEALED!', reelCX(k), reelCY(k), '#d090ff', 14, 1.4); sparkle(reelCX(k), reelCY(k), '#a040e0', 24); });
    S.sealTip = S.now;
  }
  if (ph.cracked && ph.cracked.length) { sfx('lock', 0.45, 1.9); buzz(15); ph.cracked.forEach(k => { S.iceFx[k] = S.now; sparkle(reelCX(k), reelCY(k), '#dff6ff', 12); floater('CRACK!', reelCX(k), reelCY(k) - L.cs * 0.6, '#bfe8ff', 11, 0.9); }); }
  if (ph.shattered && ph.shattered.length) { // the ice shatters: shards everywhere, the prize pays, then the reel re-spins
    t = Math.max(t, 1.1);
    sfx('jackpot', 0.55, 1.25); sfx('lock', 0.7, 2.2); later(0.3, () => sfx('bigwin', 0.5)); buzz([40, 20, 40, 20, 140]); S.shake = Math.max(S.shake, 9 * L.u); MUSIC.duck(1.4);
    ph.shattered.forEach(o => {
      const x = reelCX(o.k), y = reelCY(o.k); S.reelFx[o.k] = S.now; S.hitFx[o.k] = S.now;
      sparkle(x, y, '#dff6ff', 46); sparkle(x, y, '#6ac8ff', 30); sparkle(x, y, '#ffffff', 20); coinShower(30 + Math.min(80, o.points / 200));
      floater('SHATTERED!', x, y - L.cs * 1.2, '#bfe8ff', 15, 1.6);
      later(0.3, () => floater('+' + o.points.toLocaleString('en-US'), x, y, '#ffe27a', 22, 1.7));
    });
  }
  if (ph.frozen && ph.frozen.length) {
    t = Math.max(t, 0.7); sfx('lock', 0.6, 1.5); sfx('chime', 0.5, 0.75); buzz([30, 30, 30]);
    ph.frozen.forEach(k => { S.iceFx[k] = S.now; floater('FROZEN!', reelCX(k), reelCY(k), '#bfe8ff', 15, 1.4); sparkle(reelCX(k), reelCY(k), '#dff6ff', 30); sparkle(reelCX(k), reelCY(k), '#4ab8f0', 16); });
    S.frostTip = S.now;
  }
  if (ph.grown && ph.grown.length) {
    t = Math.max(t, 0.8); sfx('charge', 0.6, 1.4); later(0.15, () => sfx('coin', 0.5, 1.3)); buzz([20, 20, 40]);
    ph.grown.forEach(o => { S.iceGrowFx[o.k] = S.now; sparkle(reelCX(o.k), reelCY(o.k), '#bfe8ff', 24); floater('ICE ×' + CFG.frostSpinMult + '!', reelCX(o.k), reelCY(o.k) - L.cs * 0.5, '#bfe8ff', 16, 1.4); });
  }
  if (ph.gripped && ph.gripped.length) { // the Kraken grabs a reel as the spin lands
    t = Math.max(t, 1.0); sfx('lock', 0.8, 0.55); sfx('bubbles', 0.8, 0.8); later(0.12, () => sfx('mini', 0.5, 0.55)); buzz([60, 30, 100]); S.shake = Math.max(S.shake, 7 * L.u); MUSIC.duck(1.2);
    const held = ph.hostage || 0;
    ph.gripped.forEach(k => {
      S.gripFx[k] = S.now; sparkle(reelCX(k), reelCY(k), '#a040c0', 28); sparkle(reelCX(k), reelCY(k), '#40f0e0', 14);
      floater('THE KRAKEN STRIKES!', reelCX(k), reelCY(k) - L.cs * 0.8, '#ff8ac0', 14, 1.6);
      if (held) later(0.4, () => floater(held.toLocaleString('en-US') + ' HELD HOSTAGE!', reelCX(k), reelCY(k) + L.cs * 0.5, '#ffe27a', 11, 1.8));
    });
    S.gripTip = S.now;
  }
  if (ph.lashed && ph.lashed.length) { sfx('lock', 0.5, 1.4); sfx('bubbles', 0.45, 1.3); buzz(20); ph.lashed.forEach(k => { S.lashFx[k] = S.now; sparkle(reelCX(k), reelCY(k), '#ff8ac0', 14); floater('SMACK!', reelCX(k), reelCY(k) - L.cs * 0.6, '#ffb0d8', 12, 0.9); }); S.gripTip = S.now; }
  if (ph.freed && ph.freed.length) { // the last hit: the Kraken lets go and sinks away, the prize pays, the reel counts again
    t = Math.max(t, 1.1);
    sfx('jackpot', 0.55, 1.1); later(0.3, () => sfx('bigwin', 0.5)); buzz([40, 20, 40, 20, 140]); S.shake = Math.max(S.shake, 8 * L.u); MUSIC.duck(1.4);
    ph.freed.forEach(o => {
      const x = reelCX(o.k), y = reelCY(o.k); S.reelFx[o.k] = S.now; S.hitFx[o.k] = S.now; S.lashFx[o.k] = S.now;
      sparkle(x, y, '#40f0e0', 40); sparkle(x, y, '#ff8ac0', 26); sparkle(x, y, '#ffffff', 16); coinShower(40);
      floater('KRAKEN DRIVEN OFF!', x, y - L.cs * 1.2, '#7affe0', 14, 1.6);
      later(0.3, () => floater('+' + o.points.toLocaleString('en-US'), x, y, '#ffe27a', 22, 1.7));
    });
  }
  if (ph.crowned && ph.crowned.length) { // a King takes his throne on a corner reel
    t = Math.max(t, 0.6 + ph.crowned.length * 0.18); buzz([40, 30, 60]);
    ph.crowned.forEach((k, n) => later(n * 0.18, () => {
      sfx('lock', 0.7, 0.75); sfx('bell', 0.35, 1.3 + n * 0.1);
      S.throneFx[k] = S.now; S.reelFx[k] = S.now; S.shake = Math.max(S.shake, 4 * L.u);
      floater(KING_NAMES[k] + ' KING!', reelCX(k), reelCY(k), '#ffd040', 14, 1.5); sparkle(reelCX(k), reelCY(k), '#ffd040', 30); sparkle(reelCX(k), reelCY(k), '#e8282a', 14);
    }));
    S.kingTip = S.now;
  }
  if (ph.unsealed && ph.unsealed.length) ph.unsealed.forEach(k => { floater('UNSEALED!', reelCX(k), reelCY(k) + L.cs, '#e0a0ff', 11, 1.2); sparkle(reelCX(k), reelCY(k), '#c070ff', 20); });
  ph.respins.forEach((r, n) => {
    const d = t + n * MINI_GAP;
    S.spinA[r.k] = { t0: S.now + d, dur: MINI_DUR, from: r.from, to: r.to, mini: true };
    const count = ++S.moveRespins;
    later(d, () => {
      sfx('mini', 0.5 + Math.min(0.4, count * 0.05), 1 + Math.min(12, count - 1) * 0.06);
      if (count === CFG.frenzyAt) { // lots of reels re-spinning in one move: REEL FRENZY
        banner('REEL FRENZY!', 'EVERY RE-SPUN REEL PAYS ' + CFG.frenzyPerReel + ' × CASCADE');
        sfx('bell', 0.7); buzz([40, 30, 40, 30, 120]); S.frenzyUntil = S.now + 6; S.hype = Math.max(S.hype, S.now + 6);
        S.shake = Math.max(S.shake, 8 * L.u); coinShower(60);
      } else if (count > CFG.frenzyAt) { floater('FRENZY ×' + count, reelCX(r.k), reelCY(r.k) - L.cs, '#ff9ad0', 13, 1.0); }
    });
    later(d + MINI_DUR, () => {
      buzz(12); S.reelFx[r.k] = S.now;
      const w = ph.wins.filter(w => w.reels.includes(r.k)).reduce((m, w) => Math.max(m, w.count), 0);
      if (w) { sfx('dun' + Math.min(4, w - 1), 0.9); S.hitFx[r.k] = S.now; S.shake = Math.max(S.shake, (2 + w) * L.u); sparkle(reelCX(r.k), reelCY(r.k), '#ffe27a', 24); buzz([30, 20, 60]); }
      else if (r.to === SCATTER) { sfx('chime', 0.6); S.hitFx[r.k] = S.now; }
    });
  });
  if (ph.respins.length) t += MINI_DUR + (ph.respins.length - 1) * MINI_GAP + 0.15;
  S.rv = ph.after;
  if (ph.suns && ph.suns.length) { const sp = ph.sunPoints; later(t, () => showSun(ph.suns, sp)); t += SUN_DUR; }
  if (ph.wins.length) { later(t, () => showWins(ph.wins, ph.points - (ph.sunPoints || 0) - (ph.kingsPoints || 0) - (ph.bloom && ph.bloom.full ? ph.bloom.full.points : 0) - (ph.freed || []).reduce((n, o) => n + o.points, 0))); t += 3.1; }
  if (ph.awoken) { const o = ph.awoken; later(t, () => showKingsWake(o)); t += KINGS_DUR; }
  if (ph.bloom && ph.bloom.added && S.tree) { // cleared blossoms feed the tree beside the SPIN button
    const B = ph.bloom; S.tree.v = B.value; S.tree.t = B.target; S.treeFx = S.now; S.treeTip = S.now;
    sfx('chime', 0.35, 1.4 + Math.min(0.5, B.added * 0.05)); sparkle(40 * L.u, L.by + L.bh + 80 * L.u, '#ffb8d0', 6 + B.added * 2);
    floater('+' + B.added, 60 * L.u, L.by + L.bh + 56 * L.u, '#ffd0e4', 10, 0.8);
    if (B.full) { const o = B.full; later(t, () => showBloom(o)); later(t + STORM_DUR - 0.3, () => { if (S.tree) { S.tree.v = 0; S.tree.t = o.next; S.tree.shown = 0; } }); t += STORM_DUR; }
  }
  if (ph.scatter) { const sc = ph.scatter; later(t, () => showScatter(sc)); t += 1.9; }
  ph.dur = t;
}
const SUN_DUR = 2.8;
/** RISING SUN: a reel column full of Ra sun disks. The column becomes a dawn sky and a huge sun rises out of it. */
function showSun(cols, points) {
  S.sun = { cols, points, t0: S.now };
  sfx('jackpot', 0.8); sfx('fire', 0.8); later(0.9, () => sfx('bell', 0.6)); buzz([60, 40, 60, 40, 200]); MUSIC.duck(SUN_DUR);
  S.hype = Math.max(S.hype, S.now + SUN_DUR); S.shake = Math.max(S.shake, 8 * L.u);
  later(1.0, () => { coinShower(80); cols.forEach(c => sparkle(L.bx + (c + 0.5) * REEL_W * L.cs, L.by + L.bh * 0.4, THEME.burst, 40)); });
}
function drawSun() {
  const Z = S.sun; if (!Z) return;
  const u = L.u, a = S.now - Z.t0; if (a > SUN_DUR) { S.sun = null; return; }
  const fade = a > SUN_DUR - 0.4 ? (SUN_DUR - a) / 0.4 : clamp(a / 0.25, 0, 1), rw = REEL_W * L.cs;
  ctx.save(); ctx.globalAlpha = fade;
  ctx.beginPath(); ctx.rect(L.bx, L.by, L.bw, L.bh); ctx.clip();
  ctx.fillStyle = 'rgba(4,2,14,0.55)'; ctx.fillRect(L.bx, L.by, L.bw, L.bh);
  for (const c of Z.cols) {
    const x0 = L.bx + c * rw, cxs = x0 + rw / 2, rise = ease(clamp((a - 0.15) / 1.3, 0, 1));
    const sy = L.by + L.bh + 70 * u - rise * (L.bh * 0.6 + 70 * u);
    // the dawn sky over the column (spilling a little to each side)
    ctx.fillStyle = lin(ctx, 0, L.by, 0, L.by + L.bh, THEME.dawn);
    ctx.globalAlpha = fade * 0.95; ctx.fillRect(x0 - rw * 0.35, L.by, rw * 1.7, L.bh); ctx.globalAlpha = fade;
    // rays turning behind the sun, then the sun itself, big
    sunburst(cxs, sy, (220 + 60 * rise) * u, S.now * 0.6, THEME.burst);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade * (0.5 + 0.3 * Math.sin(S.now * 5));
    ctx.drawImage(SPR.aura, cxs - 130 * u, sy - 130 * u, 260 * u, 260 * u); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
    const n = (150 + 20 * Math.sin(S.now * 3)) * u * (0.8 + 0.2 * rise);
    ctx.drawImage(hugeSprite(WILD), cxs - n / 2, sy - n / 2, n, n);
    // the land against the dawn (pyramids, a temple, snowy peaks)
    ctx.save(); ctx.translate(x0 - rw * 0.35, 0); scenery(ctx, L.by + L.bh, rw * 1.7, L.bh * 0.5); ctx.restore();
    if (THEME.id === 'atlantis') { // TIDAL SURGE: bubbles and pearls rush up the column
      for (let k = 0; k < 46; k++) {
        const sp = 0.6 + (k * 0.37) % 0.6, py = L.by + L.bh - ((a * sp * L.bh * 1.1 + k * 47 * u) % (L.bh + 40 * u)) + 20 * u;
        const px = x0 - rw * 0.3 + ((k * 0.618) % 1) * rw * 1.6 + Math.sin(a * 4 + k) * 8 * u, r = (3 + (k % 4) * 2.5) * u;
        if (k % 7 === 0) { const n = r * 3.2; ctx.drawImage(SPR.plain[SCATTER], px - n / 2, py - n / 2, n, n); continue; }
        ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.lineWidth = Math.max(1, r * 0.3); ctx.strokeStyle = 'rgba(200,255,250,0.8)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(px - r * 0.35, py - r * 0.35, r * 0.28, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
      }
    }
    if (THEME.id === 'japan') { // SAKURA STORM: blossoms pour down the column
      for (let k = 0; k < 40; k++) {
        const sp = 0.5 + (k * 0.37) % 0.5, py = L.by + ((a * sp * L.bh * 0.9 + k * 53 * u) % (L.bh + 40 * u)) - 20 * u;
        const px = x0 - rw * 0.3 + ((k * 0.618) % 1) * rw * 1.6 + Math.sin(a * 3 + k) * 10 * u, n = (14 + (k % 3) * 6) * u;
        ctx.save(); ctx.translate(px, py); ctx.rotate(a * 2 + k); ctx.drawImage(SPR.plain[6], -n / 2, -n / 2, n, n); ctx.restore();
      }
    }
  }
  ctx.restore();
  // the title, over the top of the machine
  const ta = clamp((a - 0.6) / 0.35, 0, 1); if (ta <= 0) return;
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(L.W / 2, L.by + 34 * u); const k = easeBack(ta) * (1 + 0.04 * Math.sin(S.now * 8)); ctx.scale(k, k);
  fitText(ctx, THEME.column, 0, 0, 34 * u, L.W - 24 * u, { font: F_TITLE, fill: lin(ctx, 0, -18 * u, 0, 18 * u, ['#fff6c8', THEME.burst, '#c04010']), stroke: '#2a0a00', strokeW: 5 * u });
  text(ctx, '+' + Z.points.toLocaleString('en-US'), 0, 30 * u, 18 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#2a0a00', strokeW: 4 * u });
  ctx.restore();
}
/** During a free spin run the specials it drops sit on top of the reels (the board is under them) until the run ends. */
function drawRunGifts() {
  for (const c of S.runGiftCells) {
    const f = S.now - c.t, k = 1.35 + 0.7 * Math.max(0, 1 - f / 0.4) + 0.08 * Math.sin(S.now * 6 + c.i), x = cellX(c.i), y = cellY(c.i);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85; const n = L.cs * 2;
    ctx.drawImage(SPR.aura, x - n, y - n, n * 2, n * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(30,6,30,0.7)'; ctx.beginPath(); ctx.arc(x, y, L.cs * 0.78, 0, TAU); ctx.fill();
    ctx.lineWidth = 2.5 * L.u; ctx.strokeStyle = `rgba(255,140,220,${0.6 + 0.4 * Math.sin(S.now * 7 + c.i)})`; ctx.beginPath(); ctx.arc(x, y, L.cs * (0.8 + 0.06 * Math.sin(S.now * 7 + c.i)), 0, TAU); ctx.stroke();
    drawPiece(c.p, x, y, k);
  }
}
function showWins(wins, points) {
  S.winShow = { wins, t0: S.now, points };
  const big = points >= 2000 || wins.length > 1 || wins.some(w => w.count >= 4);
  sfx(big ? 'bigwin' : 'win', 0.7); buzz(big ? [50, 40, 50, 40, 140] : [40, 30, 70]);
  coinShower(big ? 90 : 40); S.hype = Math.max(S.hype, S.now + (big ? 3 : 2)); S.shake = Math.max(S.shake, (big ? 8 : 4) * L.u);
  wins.forEach(w => w.reels.forEach(k => { S.reelFx[k] = S.now; }));
  MUSIC.duck(big ? 2.4 : 1.4);
  // then the big picture: the winning symbol fills the machine, the bell rings and the coins pour out
  const top = wins.reduce((a, b) => b.pay > a.pay ? b : a);
  later(0.45, () => {
    S.splash = { sym: top.sym, count: top.count, lines: wins.length, pay: points, t0: S.now, dur: 2.5 };
    sfx('bell', 0.55); buzz([30, 20, 30, 20, 30]);
  });
}
/** The big picture for a line win: rays, the symbol huge, how many in a row, the pay counting up. */
function drawSplash() {
  const sp = S.splash; if (!sp) return;
  const u = L.u, a = S.now - sp.t0;
  if (a > sp.dur) { S.splash = null; return; }
  const fade = a > sp.dur - 0.35 ? (sp.dur - a) / 0.35 : 1, ap = clamp(a / 0.35, 0, 1);
  const cxs = L.W / 2, cys = L.by + L.bh * 0.45;
  ctx.save(); ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(6,3,16,0.62)'; ctx.fillRect(L.bx, L.by, L.bw, L.bh);
  sunburst(cxs, cys, 200 * u * ease(ap), S.now * 0.7, THEME.sym[sp.sym][0]);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7 * fade;
  ctx.drawImage(SPR.aura, cxs - 130 * u, cys - 130 * u, 260 * u, 260 * u);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
  const n = 150 * u * easeBack(ap) * (1 + 0.035 * Math.sin(S.now * 7));
  ctx.drawImage(hugeSprite(sp.sym), cxs - n / 2, cys - n / 2, n, n);
  const head = sp.lines > 1 ? sp.lines + ' LINES!' : sp.count + ' IN A ROW!';
  ctx.save(); ctx.translate(cxs, cys - 102 * u); const k = 0.6 + 0.4 * ease(clamp((a - 0.1) / 0.3, 0, 1)); ctx.scale(k, k);
  text(ctx, head, 0, 0, 26 * u, { font: F_TITLE, fill: goldGrad(ctx, -14 * u, 14 * u), stroke: '#2a0a00', strokeW: 4 * u });
  ctx.restore();
  text(ctx, THEME.symNames[sp.sym].replace(/ \(.*\)/, '').toUpperCase(), cxs, cys + 84 * u, 12 * u, { weight: 900, fill: '#fff6d0', stroke: '#2a0a00' });
  const shown = Math.round(sp.pay * ease(clamp((a - 0.3) / 1.2, 0, 1)));
  text(ctx, '+' + shown.toLocaleString('en-US'), cxs, cys + 114 * u, 30 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#2a0a00', strokeW: 4 * u });
  ctx.restore();
}
/** Rotating rays behind a big moment. */
function sunburst(x, y, r, rot, col) {
  if (r <= 1) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r); g.addColorStop(0, 'rgba(255,240,180,0.55)'); g.addColorStop(0.5, rgba(col, 0.28)); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  for (let k = 0; k < 16; k++) { const a0 = k * TAU / 16; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a0 + TAU / 32); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
const HUGE = {};
function hugeSprite(s) { const n = Math.round(150 * L.u); if (!HUGE[s] || HUGE[s].width !== n) HUGE[s] = symbolSprite(s, n, 'big'); return HUGE[s]; }
function showScatter(sc) {
  MUSIC.duck(2.6);
  banner('FREE SPINS!', '+' + sc.award + ' FREE SPINS · LINE WINS ×' + CFG.freeSpinMult);
  sfx('scatter', 0.8); elemSfx(0.7); buzz([60, 40, 60, 40, 200]);
  sc.reels.forEach(k => { S.reelFx[k] = S.now; sparkle(reelCX(k), reelCY(k), '#ff6ab0', 24); });
  coinShower(120); S.hype = Math.max(S.hype, S.now + 3.5); S.shake = Math.max(S.shake, 10 * L.u);
}
// ---------------------------------------------------------------- the Treasure of Ra
const jpPos = () => ({ x: L.W / 2, y: L.by + L.bh + 114 * L.u, w: 300 * L.u, h: 22 * L.u });
function updateFlyers() {
  const P = jpPos();
  S.flyers = S.flyers.filter(f => {
    if (S.now < f.t0 + f.dur) return true;
    S.jp.val += f.worth; S.jpFx = S.now; sfx('charge', 0.55, 1.2 + Math.min(1, S.jp.val / S.jp.target) * 0.6); buzz(15);
    sparkle(P.x - P.w / 2 + P.w * clamp(S.jp.val / S.jp.target, 0, 1), P.y, '#ffd34a', 14);
    if (S.jp.val >= S.jp.target) { S.jp.val = S.jp.target; floater('TREASURE FULL!', P.x, P.y - 26 * L.u, '#ffe27a', 15, 1.2); }
    return false;
  });
}
function drawFlyers() {
  const P = jpPos(), n = L.cs * 0.8;
  for (const f of S.flyers) {
    const t = (S.now - f.t0) / f.dur; if (t < 0) continue;
    const e = easeIO(t), x = lerp(f.x, P.x, e), y = lerp(f.y, P.y, e) - Math.sin(e * Math.PI) * 40 * L.u, n2 = L.cs * (1.1 + 0.4 * Math.sin(e * Math.PI));
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(SPR.aura, x - n2, y - n2, n2 * 2, n2 * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    drawPiece(f.p, x, y, 1.3 - 0.6 * e);
    if (Math.random() < 0.5) S.particles.push({ x, y, vx: rand(-40, 40) * L.u, vy: rand(-40, 40) * L.u, life: 0.4, age: 0, col: '#ffd34a', size: rand(1.5, 3) * L.u });
  }
}
/** The meter under the SPIN button: gold fills it as specials fly in. */
function drawJackpotMeter() {
  const u = L.u, P = jpPos(), x = P.x - P.w / 2, y = P.y - P.h / 2, f = clamp(S.jp.val / S.jp.target, 0, 1);
  const pf = S.now - S.jpFx, pop = pf >= 0 && pf < 0.3 ? 1 + 0.05 * (1 - pf / 0.3) : 1, full = f >= 1;
  ctx.save(); ctx.translate(P.x, P.y); ctx.scale(pop, pop); ctx.translate(-P.x, -P.y);
  if (full || S.jpShow) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(S.now * 10); ctx.drawImage(SPR.aura, P.x - P.w * 0.6, P.y - 60 * u, P.w * 1.2, 120 * u); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  rrect(ctx, x, y + 2 * u, P.w, P.h, P.h / 2); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  rrect(ctx, x, y, P.w, P.h, P.h / 2); ctx.fillStyle = lin(ctx, 0, y, 0, y + P.h, ['#ffe9a8', '#c98a20']); ctx.fill();
  rrect(ctx, x + 2 * u, y + 2 * u, P.w - 4 * u, P.h - 4 * u, P.h / 2 - 2 * u); ctx.fillStyle = lin(ctx, 0, y, 0, y + P.h, ['#05030c', '#1c1030']); ctx.fill();
  if (f > 0) {
    ctx.save(); rrect(ctx, x + 2 * u, y + 2 * u, P.w - 4 * u, P.h - 4 * u, P.h / 2 - 2 * u); ctx.clip();
    ctx.fillStyle = lin(ctx, x, 0, x + P.w, 0, ['#7a3a08', '#e0901a', '#ffd34a', '#fff3b0']); ctx.fillRect(x, y, (P.w) * f, P.h);
    const sh = ((S.now * 0.6) % 1.4 - 0.2) * P.w; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lin(ctx, x + sh - 30 * u, 0, x + sh + 30 * u, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']); ctx.fillRect(x, y, P.w * f, P.h);
    ctx.restore();
  }
  for (let k = 1; k < S.jp.target; k++) { const tx = x + P.w * k / S.jp.target; ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(tx - 0.5 * u, y + 4 * u, 1 * u, P.h - 8 * u); }
  ctx.drawImage(SPR.plain[WILD], x - 12 * u, P.y - 16 * u, 32 * u, 32 * u);
  text(ctx, THEME.jackpot + '  ·  ' + Math.min(S.jp.val, S.jp.target) + ' / ' + S.jp.target, P.x + 8 * u, P.y + 0.5 * u, 9 * u, { weight: 900, fill: f > 0.55 ? '#2a0a00' : '#ffe9a0' });
  ctx.restore();
}
/** The jackpot opens: the board darkens, Ra rises, and lightning turns pieces into specials one by one. */
/** A free spin's gifts: a special bursts onto the board where each winning line ended. */
function beginGift(ph) {
  const gap = 0.28, start = 0.15;
  ph.hitAt = ph.transforms.map((_, k) => start + k * gap);
  ph.dur = start + ph.transforms.length * gap + 0.45;
  ph.transforms.forEach((tr, k) => later(ph.hitAt[k], () => {
    if (S.ph !== ph) return;
    sfx('special', 0.55, 1 + k * 0.08); buzz(20); S.shake = Math.max(S.shake, 4 * L.u);
    sparkle(cellX(tr.i), cellY(tr.i), '#ff9ad0', 22); burst(cellX(tr.i), cellY(tr.i), tr.p);
    floater(tr.p.sp === ORB ? 'WILD ORB!' : tr.p.sp === CROSS ? 'CROSS!' : 'POWER!', cellX(tr.i), cellY(tr.i) - L.cs, '#ffd0ec', 12, 0.9);
    if (ph.run) { S.runGifts = (S.runGifts || 0) + 1; S.runGiftCells.push({ i: tr.i, p: tr.p, t: S.now }); }
  }));
}
function beginJackpot(ph) {
  // wait for the last special to land in the meter first
  const wait = S.flyers.reduce((m, f) => Math.max(m, f.t0 + f.dur - S.now), 0) + (S.flyers.length ? 0.35 : 0);
  const start = wait + 1.3, gap = 0.32;
  ph.dur = start + ph.transforms.length * gap + 1.4;
  ph.hitAt = ph.transforms.map((_, k) => start + k * gap);
  later(wait, () => {
    S.jp.val = S.jp.target; S.jpShow = { ph, t0: S.now, wait };
    sfx('jackpot', 0.9); sfx('zap', 0.8, 0.85); elemSfx(0.7); MUSIC.duck(ph.dur - wait); buzz([80, 40, 80, 40, 200]);
    S.hype = Math.max(S.hype, S.now + ph.dur - wait); S.shake = Math.max(S.shake, 10 * L.u);
  });
  ph.transforms.forEach((tr, k) => later(ph.hitAt[k], () => {
    sfx('zap', 0.8, rand(0.9, 1.15)); buzz([30, 20, 60]);
    S.shake = Math.max(S.shake, 9 * L.u); sparkle(cellX(tr.i), cellY(tr.i), '#fff3b0', 22); burst(cellX(tr.i), cellY(tr.i), tr.p);
  }));
  later(start + ph.transforms.length * gap + 0.2, () => {
    floater('+' + ph.points.toLocaleString('en-US'), L.W / 2, L.by + L.bh * 0.62, '#ffe27a', 30, 1.6);
    coinShower(120); sfx('bigwin', 0.7);
    S.jp = { val: S.game.jackpot, target: ph.next };
  });
}
function drawJackpotShow() {
  const J = S.jpShow; if (!J) return;
  const ph = J.ph, a = S.now - J.t0, u = L.u, pt = a + J.wait; // pt: time since the phase started
  if (pt > ph.dur) { S.jpShow = null; return; }
  const fade = pt > ph.dur - 0.5 ? (ph.dur - pt) / 0.5 : 1, sx = L.W / 2, sy = L.by - 6 * u;
  ctx.save(); ctx.globalAlpha = fade;
  ctx.fillStyle = `rgba(4,2,12,${0.45 * clamp(a / 0.4, 0, 1)})`; ctx.fillRect(L.bx, L.by, L.bw, L.bh);
  // Ra rises over the top of the machine
  const rise = ease(clamp(a / 0.9, 0, 1)), n = 96 * u * (1 + 0.05 * Math.sin(S.now * 6));
  sunburst(sx, sy, 170 * u * rise, S.now * 0.9, THEME.burst);
  ctx.drawImage(hugeSprite(WILD), sx - n / 2, sy - n / 2 + (1 - rise) * 60 * u, n, n);
  const ty = L.by + L.bh * 0.3, band = clamp((a - 0.2) / 0.3, 0, 1);
  ctx.fillStyle = `rgba(10,6,30,${0.8 * band})`; ctx.fillRect(0, ty - 28 * u, L.W, 66 * u);
  ctx.fillStyle = goldGrad(ctx, ty - 28 * u, ty + 38 * u); ctx.globalAlpha = band * fade; ctx.fillRect(0, ty - 29 * u, L.W, 2 * u); ctx.fillRect(0, ty + 37 * u, L.W, 2 * u); ctx.globalAlpha = fade;
  ctx.save(); ctx.translate(sx, ty); const k = 0.5 + 0.5 * ease(clamp((a - 0.3) / 0.4, 0, 1)); ctx.scale(k, k);
  fitText(ctx, THEME.jackpot + '!', 0, 0, 28 * u, L.W - 24 * u, { font: F_TITLE, fill: goldGrad(ctx, -16 * u, 16 * u), stroke: '#2a0a00', strokeW: 4 * u });
  text(ctx, 'LEVEL ' + ph.level + ' · ' + ph.transforms.length + ' SPECIALS + ' + CFG.jackpotFreeSpins + ' FREE SPINS', 0, 24 * u, 10 * u, { weight: 900, fill: '#fff6d0', stroke: '#2a0a00' });
  ctx.restore();
  // lightning to each piece as it turns
  ph.transforms.forEach((tr, k2) => {
    const bt = pt - ph.hitAt[k2]; if (bt < -0.05 || bt > 0.3) return;
    const x1 = cellX(tr.i), y1 = cellY(tr.i), seg = 9;
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, col] of [[9 * u, 'rgba(255,200,80,0.35)'], [3.5 * u, '#fff3b0'], [1.5 * u, '#ffffff']]) {
      ctx.beginPath(); ctx.moveTo(sx, sy);
      for (let j = 1; j < seg; j++) { const f = j / seg, jit = (Math.sin(j * 12.9 + k2 * 7.3 + Math.floor(S.now * 30)) * 14) * u; ctx.lineTo(lerp(sx, x1, f) + jit, lerp(sy, y1, f)); }
      ctx.lineTo(x1, y1); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    }
    ctx.globalAlpha = Math.max(0, 0.3 - bt) * 2.5 * fade; ctx.fillStyle = '#fff6d0'; ctx.fillRect(x1 - L.cs / 2, y1 - L.cs / 2, L.cs, L.cs);
    ctx.globalAlpha = fade; ctx.globalCompositeOperation = 'source-over';
  });
  ctx.restore();
}

// ---------------------------------------------------------------- BIG WIN / REEL FRENZY takeover
const TIER_NAMES = ['', 'BIG WIN', 'MEGA WIN', 'EPIC WIN'], TIER_COLS = ['#ffe27a', '#ffe27a', '#ff9ad0', '#9ae8ff'];
function startBigWin(r, then) {
  const tier = r.winTier || 0;
  S.big = { r, tier, t0: S.now, dur: 3.6 + tier * 0.6 + (r.frenzy ? 0.6 : 0) + (r.run ? 0.8 : 0) };
  S.bigThen = then; S.overlay = 'bigwin'; S.sel = -1;
  sfx('bell', 0.8); later(0.25, () => sfx(tier >= 2 ? 'bigwin' : 'win', 0.8)); elemSfx(0.6 + 0.1 * tier); if (tier >= 2) later(0.6, () => sfx('zap', 0.7, 0.9)); buzz([60, 40, 60, 40, 200]);
  MUSIC.duck(S.big.dur); coinShower(80 + tier * 50); S.hype = S.now + S.big.dur; S.shake = Math.max(S.shake, (6 + tier * 3) * L.u);
}
function endBigWin() {
  const then = S.bigThen; S.big = null; S.bigThen = null; if (S.overlay === 'bigwin') S.overlay = null;
  if (then) then();
}
function drawBigWin() {
  const B = S.big; if (!B) return;
  const u = L.u, a = S.now - B.t0, r = B.r, cxw = L.W / 2, cyw = Y(300);
  const fade = a > B.dur - 0.4 ? (B.dur - a) / 0.4 : 1, ap = clamp(a / 0.4, 0, 1), col = TIER_COLS[B.tier];
  ctx.save(); ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(4,2,14,0.78)'; ctx.fillRect(0, 0, L.W, L.H);
  sunburst(cxw, cyw, 330 * u * ease(ap), S.now * 0.5, col);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 * fade; ctx.drawImage(SPR.aura, cxw - 170 * u, cyw - 170 * u, 340 * u, 340 * u); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
  let y = cyw - 70 * u;
  if (r.frenzy) {
    ctx.save(); ctx.translate(cxw, y); const k = easeBack(ap) * (1 + 0.04 * Math.sin(S.now * 9)); ctx.scale(k, k); ctx.rotate(Math.sin(S.now * 3) * 0.03);
    text(ctx, 'REEL FRENZY!', 0, 0, 38 * u, { font: F_TITLE, fill: lin(ctx, 0, -20 * u, 0, 20 * u, ['#fff0f8', '#ff6ac8', '#a01870']), stroke: '#2a0010', strokeW: 5 * u });
    ctx.restore();
    text(ctx, r.frenzy.reels + ' REELS RE-SPUN  ·  +' + r.frenzy.bonus.toLocaleString('en-US') + ' BONUS', cxw, y + 30 * u, 11 * u, { weight: 900, fill: '#ffe0f0', stroke: '#2a0010' });
    y += 76 * u;
  }
  if (r.run) {
    ctx.save(); ctx.translate(cxw, y); const k = easeBack(ap) * (1 + 0.04 * Math.sin(S.now * 9)); ctx.scale(k, k);
    text(ctx, 'FREE SPIN RUN', 0, 0, 34 * u, { font: F_TITLE, fill: lin(ctx, 0, -20 * u, 0, 20 * u, ['#fff0f8', '#ff6ac8', '#a01870']), stroke: '#2a0010', strokeW: 5 * u });
    ctx.restore();
    text(ctx, r.run.spins + ' SPINS  ·  ' + r.run.specials + ' SPECIALS DROPPED  ·  ×' + r.run.mult, cxw, y + 28 * u, 11 * u, { weight: 900, fill: '#ffe0f0', stroke: '#2a0010' });
    y += 72 * u;
  }
  if (B.tier) {
    const ta = clamp((a - (r.frenzy || r.run ? 0.5 : 0)) / 0.4, 0, 1);
    ctx.save(); ctx.translate(cxw, y); const k = easeBack(ta) * (1 + 0.05 * Math.sin(S.now * 8)); ctx.scale(k, k);
    text(ctx, TIER_NAMES[B.tier], 0, 0, (40 + B.tier * 6) * u, { font: F_TITLE, fill: goldGrad(ctx, -24 * u, 24 * u), stroke: '#2a0a00', strokeW: 5 * u });
    ctx.restore(); y += 64 * u;
  } else y += 20 * u;
  const shown = Math.round(r.total * ease(clamp((a - 0.4) / Math.min(2.6, B.dur - 1.2), 0, 1)));
  text(ctx, shown.toLocaleString('en-US'), cxw, y, 44 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#2a0a00', strokeW: 5 * u });
  if (a > 1) text(ctx, r.run ? 'NOW USE YOUR SPECIALS!  ·  TAP' : 'TAP TO CONTINUE', cxw, y + 48 * u, 9 * u, { weight: 900, fill: `rgba(232,220,192,${0.5 + 0.4 * Math.sin(S.now * 4)})` });
  ctx.restore();
}

function sparkle(x, y, col, n) {
  for (let k = 0; k < n; k++) { const a = rand(0, TAU), v = rand(60, 260) * L.u; S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80 * L.u, life: rand(0.5, 1), age: 0, col: k % 3 ? col : '#fff6d0', size: rand(2, 4.5) * L.u }); }
}
function beginClear(ph) {
  const inGroup = new Set(); ph.groups.forEach(g => g.cells.forEach(i => inGroup.add(i)));
  ph.delay = new Map(); let maxD = 0;
  for (const c of ph.cleared) {
    let d = 0;
    if (!inGroup.has(c.i) && ph.effects.length) {
      d = 9;
      for (const e of ph.effects) {
        if (e.kind === 'orb' && e.cells) { const k = e.cells.indexOf(c.i); d = Math.min(d, k >= 0 ? 0.08 + k * 0.012 : Math.hypot(cx(c.i) - cx(e.at), cy(c.i) - cy(e.at)) * 0.02); }
        else d = Math.min(d, Math.hypot(cx(c.i) - cx(e.at), cy(c.i) - cy(e.at)) * 0.022);
      }
      if (ph.combo === 'orb+orb') d = Math.hypot(cx(c.i) - cx(ph.effects[0].at), cy(c.i) - cy(ph.effects[0].at)) * 0.03;
    }
    ph.delay.set(c.i, d); maxD = Math.max(maxD, d);
  }
  ph.dur = 0.26 + maxD + (ph.effects.length ? 0.12 : 0);
  ph.popped = new Set();
  const chain = ph.chain;
  // sound: the pop climbs two semitones per cascade
  sfx('pop', 0.55, Math.pow(2, Math.min(chain - 1, 12) * 2 / 12));
  buzz(chain > 1 ? 14 + chain * 4 : 12);
  const big = ph.cleared.length;
  if (big >= 12) S.shake = Math.max(S.shake, Math.min(14, big * 0.35) * L.u);
  S.hype = Math.max(S.hype, S.now + 0.4 + chain * 0.25 + (big >= 12 ? 0.6 : 0));
  for (const e of ph.effects) {
    S.fx.push(Object.assign({ t0: S.now }, e));
    if (e.kind === 'power') { sfx('power', e.size > 1 ? 0.9 : 0.7, e.size > 1 ? 0.8 : 1); elemSfx(e.size > 1 ? 0.75 : 0.5, rand(0.95, 1.15)); S.shake = Math.max(S.shake, (e.size > 1 ? 12 : 7) * L.u); buzz([30, 20, 40]); }
    if (e.kind === 'cross' || e.kind === 'bigcross') { sfx('cross', 0.6, e.kind === 'bigcross' ? 0.8 : 1); elemSfx(0.5, rand(1.05, 1.25)); S.shake = Math.max(S.shake, 6 * L.u); buzz([25, 15, 25]); }
    if (e.kind === 'orb') { sfx('orb', 0.7); elemSfx(0.7); S.shake = Math.max(S.shake, 8 * L.u); buzz([20, 20, 20, 20, 60]); }
    if (e.kind === 'nova') { sfx('nova', 0.9); sfx('zap', 0.85, 0.85); elemSfx(0.8, 0.85); S.shake = Math.max(S.shake, 18 * L.u); buzz([60, 30, 120]); }
  }
  if (ph.combo) {
    const label = { 'orb': null, 'orb+orb': 'SUPERNOVA!', 'orb+power': 'POWER STORM!', 'orb+cross': 'CROSSFIRE STORM!', 'power+power': 'MEGA BLAST!', 'cross+cross': 'DOUBLE CROSS!', 'power+cross': 'GRAND CROSS!' }[ph.combo];
    if (label) floater(label, L.W / 2, L.by + L.bh * 0.42, '#fff2a0', 30, 1.4);
  }
  for (const c of ph.created) {
    const name = ['', 'POWER!', 'WILD ORB!', 'CROSS!'][c.p.sp];
    floater(name, cellX(c.i), cellY(c.i) - L.cs * 0.8, '#ffffff', 15, 1.0);
  }
  if (ph.created.length) setTimeout(() => sfx('special', 0.6), 120);
  ph.created.forEach((c, n) => S.flyers.push({ p: c.p, x: cellX(c.i), y: cellY(c.i), t0: S.now + 0.35 + n * 0.12, dur: 0.75, worth: CFG.jackpotWorth[c.p.sp] || 0 }));
  // the reels this clear touched glow (in step 3 they will mini re-spin)
  ph.reels.forEach(k => { S.reelFx[k] = S.now + 0.05; });
  // points float up from the middle of the clear
  let sx = 0, sy = 0; for (const c of ph.cleared) { sx += cellX(c.i); sy += cellY(c.i); }
  if (big) floater('+' + ph.points.toLocaleString('en-US'), sx / big, sy / big, chain > 1 ? '#ffe27a' : '#ffffff', 14 + Math.min(10, chain * 2), 1.1);
  if (chain >= 2) S.chainText = { n: chain, t0: S.now };
}
function endPhase() {
  const ph = S.ph;
  if (ph.kind === 'fall') sfx('land', 0.3);
  S.ph = null;
  if (S.queue.length) startPhase(S.queue.shift());
  else { S.lastAct = S.now; S.hint = null; settled(); }
}
const busy = () => !!S.ph || S.queue.length > 0 || S.overlay === 'bigwin';

/** Where a falling piece is at time t (seconds into the fall). */
function fallPos(m, t) {
  const T = t / TICK, P = m.path;
  if (T <= P[0][0]) return [P[0][1], P[0][2], false];
  for (let k = 1; k < P.length; k++) {
    if (T <= P[k][0]) { const a = P[k - 1], b = P[k], f = (T - a[0]) / Math.max(1e-6, b[0] - a[0]); return [lerp(a[1], b[1], f), lerp(a[2], b[2], f), false]; }
  }
  const e = P[P.length - 1]; return [e[1], e[2], T - e[0]];
}

/** Draws the pieces as the current phase sees them. */
function drawPieces() {
  const ph = S.ph, cs = L.cs;
  const px = gx => L.bx + (gx + 0.5) * cs, py = gy => L.by + (gy + 0.5) * cs;
  const idle = S.game.canMove() || S.game.spins === 0 && !S.game.over ? 1 : 0.55;
  const dim = i => reelMini(reelOf(i)) ? 0.3 : (S.ph ? 1 : idle);
  if (!ph) {
    const cells = S.game.board.cells;
    for (let i = 0; i < N; i++) if (cells[i]) drawPiece(cells[i], cellX(i), cellY(i), hintScale(i), dim(i));
    return;
  }
  if (ph.kind === 'spin' && ph.keep) { for (let i = 0; i < N; i++) if (ph.before[i]) drawPiece(ph.before[i], cellX(i), cellY(i), 1, 0.8); return; }
  if (ph.kind === 'gift') {
    const turned = new Map(); ph.transforms.forEach((tr, k) => turned.set(tr.i, [tr, ph.hitAt[k]]));
    for (let i = 0; i < N; i++) {
      const tt = turned.get(i), p = ph.before[i]; if (!p) continue;
      if (!tt || S.phT < tt[1]) drawPiece(p, cellX(i), cellY(i));
      else { const f = S.phT - tt[1]; drawPiece(tt[0].p, cellX(i), cellY(i), 1 + 0.6 * Math.max(0, 1 - f / 0.4) * Math.sin(Math.min(1, f / 0.4) * Math.PI)); }
    }
    return;
  }
  if (ph.kind === 'spin') { // old symbols shrink away; each reel column's new symbols drop in as it stops
    const t = S.phT;
    if (t < 0.3) for (let i = 0; i < N; i++) if (ph.before[i]) drawPiece(ph.before[i], cellX(i), cellY(i), 1 - 0.8 * ease(t / 0.3), 1 - t / 0.3);
    for (let i = 0; i < N; i++) {
      const col = (cx(i) / REEL_W) | 0, st = (ph.dropAt ? ph.dropAt + col * 0.05 : ph.stops[col] + 0.08) + (H - 1 - cy(i)) * 0.018, f = (t - st) / 0.28;
      if (f <= 0) continue;
      drawPiece(ph.after[i], cellX(i), cellY(i) - (1 - ease(f)) * cs * 2.5, 1, clamp(f * 2, 0, 1));
    }
    return;
  }
  if (ph.kind === 'reels') { for (let i = 0; i < N; i++) if (ph.before[i]) drawPiece(ph.before[i], cellX(i), cellY(i), 1, dim(i)); return; }
  if (ph.kind === 'favour') { // a god's blessing: the board as it is (Poseidon's tide pieces bob as the wave passes)
    const cells = S.game.board.cells;
    for (let i = 0; i < N; i++) if (cells[i]) { const th = S.now - (S.tideHit[i] || -9); drawPiece(cells[i], cellX(i), cellY(i), th < 0.5 ? 1 + 0.3 * Math.sin(th / 0.5 * Math.PI) : 1); }
    return;
  }
  if (ph.kind === 'jackpot') {
    const turned = new Map(); ph.transforms.forEach((tr, k) => turned.set(tr.i, [tr, ph.hitAt[k]]));
    for (let i = 0; i < N; i++) {
      const tt = turned.get(i), p = ph.before[i]; if (!p) continue;
      if (!tt || S.phT < tt[1]) drawPiece(p, cellX(i), cellY(i), tt ? 1 + 0.08 * Math.sin(S.now * 20) : 1);
      else { const f = S.phT - tt[1]; drawPiece(tt[0].p, cellX(i), cellY(i), 1 + 0.5 * Math.max(0, 1 - f / 0.35) * Math.sin(Math.min(1, f / 0.35) * Math.PI) + (f > 0.35 ? 0 : 0.1)); }
    }
    return;
  }
  const t = S.phT, base = ph.before;
  if (ph.kind === 'swap') {
    const f = ph.ok ? easeIO(t / ph.dur) : (t < ph.dur / 2 ? easeIO(t / (ph.dur / 2)) : 1 - easeIO((t - ph.dur / 2) / (ph.dur / 2)));
    for (let i = 0; i < N; i++) if (base[i] && i !== ph.a && i !== ph.b) drawPiece(base[i], cellX(i), cellY(i));
    const ax = cellX(ph.a), ay = cellY(ph.a), bx2 = cellX(ph.b), by2 = cellY(ph.b);
    drawPiece(base[ph.b], lerp(bx2, ax, f), lerp(by2, ay, f), 1 + 0.08 * Math.sin(f * Math.PI));
    drawPiece(base[ph.a], lerp(ax, bx2, f), lerp(ay, by2, f), 1 + 0.18 * Math.sin(f * Math.PI));
    return;
  }
  if (ph.kind === 'clear') {
    const gone = new Map(); ph.cleared.forEach(c => gone.set(c.i, c));
    const conv = new Map(); (ph.converted || []).forEach(c => conv.set(c.i, c.p));
    for (let i = 0; i < N; i++) {
      const p = conv.get(i) || base[i];
      if (!p) continue;
      const c = gone.get(i);
      if (!c) { drawPiece(p, cellX(i), cellY(i)); continue; }
      const d = ph.delay.get(i) || 0, lt = (t - d) / 0.22;
      if (lt < 0) { drawPiece(p, cellX(i), cellY(i), 1 + (conv.has(i) ? 0.1 * Math.sin(S.now * 30) : 0)); continue; }
      if (!ph.popped.has(i)) { ph.popped.add(i); burst(cellX(i), cellY(i), p); }
      if (c.into !== undefined && c.into !== i) { // flies into the new special
        const f = ease(lt);
        drawPiece(p, lerp(cellX(i), cellX(c.into), f), lerp(cellY(i), cellY(c.into), f), 1 - 0.5 * f, 1 - f);
      } else {
        drawPiece(p, cellX(i), cellY(i), 1 + 0.35 * ease(lt), 1 - lt);
        if (lt < 0.5) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.5 - lt) * 1.4; ctx.drawImage(SPR.aura, cellX(i) - cs, cellY(i) - cs, cs * 2, cs * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      }
    }
    for (const c of ph.created) {
      const f = (t - 0.14) / 0.2;
      if (f > 0) drawPiece(c.p, cellX(c.i), cellY(c.i), 1 + 0.6 * Math.max(0, 1 - f) * Math.sin(Math.min(1, f) * Math.PI), Math.min(1, f * 2));
    }
    return;
  }
  if (ph.kind === 'fall') {
    for (let i = 0; i < N; i++) if (base[i] && !ph.moving.has(base[i].id)) drawPiece(base[i], cellX(i), cellY(i));
    for (const m of ph.moves) {
      const [gx, gy, landed] = fallPos(m, t);
      const sq = landed !== false && landed < 3 ? 1 - 0.1 * Math.sin(landed / 3 * Math.PI) : 1;
      drawPiece(m.p, px(gx), py(gy), sq);
    }
    return;
  }
  if (ph.kind === 'shuffle') {
    const f = t / ph.dur, src = f < 0.5 ? base : ph.after, k = f < 0.5 ? 1 - ease(f * 2) : ease((f - 0.5) * 2);
    for (let i = 0; i < N; i++) if (src[i]) drawPiece(src[i], cellX(i), cellY(i), Math.max(0.05, k), 1, (1 - k) * 3);
  }
}
function hintScale(i) {
  const h = S.hint;
  if (!h || (i !== h[0] && i !== h[1])) return i === S.sel ? 1.12 + 0.04 * Math.sin(S.now * 8) : 1;
  return 1 + 0.1 * Math.max(0, Math.sin(S.now * 6));
}

// ================================================================== particles, effects, text
function burst(x, y, p) {
  const col = p.sp === ORB ? ['#ff6a6a', '#fff04a', '#40e070', '#30c8ff', '#ff4ad0'] : [THEME.sym[p.s][0], THEME.sym[p.s][1], '#fff3b0'];
  const n = S.particles.length > 450 ? 2 : 7;
  for (let k = 0; k < n; k++) {
    const a = rand(0, TAU), v = rand(40, 200) * L.u;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * L.u, life: rand(0.35, 0.7), age: 0, col: col[k % col.length], size: rand(1.5, 3.5) * L.u, star: k === 0 });
  }
  if (S.fx.length < 60) S.fx.push({ kind: 'pop', x, y, col: col[1], t0: S.now }); // a soft ring of light where it popped
}
function coinShower(n) { // used for big moments
  for (let k = 0; k < n; k++) S.particles.push({ x: rand(L.bx, L.bx + L.bw), y: L.by - rand(10, 120) * L.u, vx: rand(-30, 30) * L.u, vy: rand(0, 80) * L.u, life: rand(1.2, 2), age: 0, col: '#ffd34a', size: rand(3, 5) * L.u, coin: true, spin: rand(0, TAU) });
}
function floater(s, x, y, col, size, life) { S.floaters.push({ s, x, y, col, size: size * L.u, life, t0: S.now }); }
function banner(s, sub) { S.banner = { s, sub, t0: S.now }; }
/** Each table's element, heard over its big moments: lightning (Olympus, Asgard), fire (Ra, the Four Kings' dragon,
 *  the oni), bubbles (Atlantis). Big hits also crack lightning everywhere (it's the gods' own sound). */
const ELEMENT = { egypt: 'fire', olympus: 'zap', asgard: 'zap', china: 'fire', japan: 'fire', atlantis: 'bubbles' };
function elemSfx(gain = 0.7, rate = 1) { sfx(ELEMENT[THEME.id] || 'zap', gain, rate); }

function updateFx(dt) {
  for (const p of S.particles) { p.age += dt; p.vy += 420 * L.u * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; }
  S.particles = S.particles.filter(p => p.age < p.life);
  S.floaters = S.floaters.filter(f => S.now - f.t0 < f.life);
  S.fx = S.fx.filter(e => S.now - e.t0 < 0.7);
  S.shake *= Math.pow(0.0015, dt);
  if (S.shake < 0.3) S.shake = 0;
}
function drawFx() {
  const cs = L.cs;
  ctx.save(); ctx.beginPath(); ctx.rect(L.bx, L.by, L.bw, L.bh); ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of S.fx) {
    if (e.kind === 'pop') {
      const f = clamp((S.now - e.t0) / 0.35, 0, 1); if (f >= 1) continue;
      ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(1, cs * (0.25 + 0.6 * ease(f))), 0, TAU);
      ctx.lineWidth = Math.max(1, cs * 0.14 * (1 - f)); ctx.strokeStyle = rgba(e.col, 0.8 * (1 - f)); ctx.stroke();
      continue;
    }
    const age = S.now - e.t0, x = cellX(e.at), y = cellY(e.at), col = e.s >= 0 && e.s < NSYM ? THEME.sym[e.s][1] : '#ffffff';
    if (e.kind === 'power' || e.kind === 'nova') {
      const f = clamp(age / 0.45, 0, 1), R = (e.kind === 'nova' ? L.bw : (e.size + 0.8) * cs * 1.6) * ease(f);
      ctx.beginPath(); ctx.arc(x, y, Math.max(1, R), 0, TAU); ctx.lineWidth = cs * 0.5 * (1 - f); ctx.strokeStyle = rgba('#fff0b0', 1 - f); ctx.stroke();
      if (f < 0.4) { ctx.fillStyle = rgba('#ffffff', 0.6 * (1 - f / 0.4)); ctx.beginPath(); ctx.arc(x, y, R * 0.8, 0, TAU); ctx.fill(); }
      if (e.kind === 'nova') { ctx.fillStyle = `rgba(255,250,220,${0.7 * (1 - f)})`; ctx.fillRect(0, 0, L.W, L.H); }
    } else if (e.kind === 'cross' || e.kind === 'bigcross') {
      const f = clamp(age / 0.45, 0, 1), wide = e.kind === 'bigcross' ? 3 : 1, w = cs * wide * (1 - f) * 0.95;
      const grow = ease(clamp(age / 0.12, 0, 1));
      ctx.fillStyle = rgba(col, 0.75 * (1 - f));
      ctx.fillRect(x - L.bw * grow, y - w / 2, L.bw * 2 * grow, w); ctx.fillRect(x - w / 2, y - L.bw * grow, w, L.bw * 2 * grow);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * (1 - f)})`;
      ctx.fillRect(x - L.bw * grow, y - w / 6, L.bw * 2 * grow, w / 3); ctx.fillRect(x - w / 6, y - L.bw * grow, w / 3, L.bw * 2 * grow);
    } else if (e.kind === 'orb' && e.cells) {
      const f = clamp(age / 0.55, 0, 1);
      ctx.strokeStyle = `rgba(220,240,255,${1 - f})`; ctx.lineWidth = Math.max(1, cs * 0.08);
      e.cells.forEach((j, k) => {
        if (age < 0.08 + k * 0.012) return;
        const tx = cellX(j), ty = cellY(j);
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let s = 1; s < 5; s++) ctx.lineTo(lerp(x, tx, s / 5) + rand(-1, 1) * cs * 0.4, lerp(y, ty, s / 5) + rand(-1, 1) * cs * 0.4);
        ctx.lineTo(tx, ty); ctx.stroke();
      });
    }
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of S.particles) {
    const a = 1 - p.age / p.life;
    if (p.coin) { // a spinning gold coin with a rim and a glint
      ctx.globalCompositeOperation = 'source-over';
      const w = Math.max(0.5, Math.abs(Math.cos(S.now * 9 + p.spin)) * p.size);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, w, p.size, 0, 0, TAU); ctx.fillStyle = rgba('#c07a10', a); ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x, p.y, w * 0.78, p.size * 0.78, 0, 0, TAU); ctx.fillStyle = rgba('#ffd34a', a); ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x - w * 0.25, p.y - p.size * 0.35, w * 0.3, p.size * 0.18, 0, 0, TAU); ctx.fillStyle = rgba('#fffbe0', a); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
    } else { // soft round sparks with a glow (and the odd four-point twinkle)
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 1.6, 0, TAU); ctx.fillStyle = rgba(p.col, a * 0.25); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, TAU); ctx.fillStyle = rgba(p.col, a); ctx.fill();
      if (p.star) { const r2 = p.size * 2.6 * a; ctx.fillStyle = rgba('#ffffff', a);
        ctx.beginPath(); ctx.moveTo(p.x, p.y - r2); ctx.lineTo(p.x + r2 * 0.18, p.y); ctx.lineTo(p.x, p.y + r2); ctx.lineTo(p.x - r2 * 0.18, p.y); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(p.x - r2, p.y); ctx.lineTo(p.x, p.y + r2 * 0.18); ctx.lineTo(p.x + r2, p.y); ctx.lineTo(p.x, p.y - r2 * 0.18); ctx.closePath(); ctx.fill(); }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawText() {
  for (const f of S.floaters) {
    const age = S.now - f.t0, k = age / f.life, pop = age < 0.15 ? 0.6 + age / 0.15 * 0.5 : 1.1 - Math.min(0.1, (age - 0.15));
    ctx.save(); ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    ctx.translate(f.x, f.y - age * 34 * L.u); ctx.scale(pop, pop);
    text(ctx, f.s, 0, 0, f.size, { font: F_TITLE, fill: f.col, stroke: '#2a0a00' });
    ctx.restore();
  }
  if (S.chainText) {
    const age = S.now - S.chainText.t0;
    if (age > 1.1) S.chainText = null;
    else {
      const n = S.chainText.n, pop = age < 0.18 ? ease(age / 0.18) * 1.25 : 1.25 - Math.min(0.25, (age - 0.18) * 0.8);
      const cols = ['#ffffff', '#ffffff', '#fff2a0', '#ffd34a', '#ffa030', '#ff6a3a', '#ff3a8a', '#c86aff'];
      ctx.save(); ctx.globalAlpha = age > 0.8 ? (1.1 - age) / 0.3 : 1;
      ctx.translate(L.W / 2, L.by + L.bh * 0.3); ctx.scale(pop, pop); ctx.rotate(Math.sin(age * 20) * 0.03);
      text(ctx, 'CASCADE', 0, -14 * L.u, 16 * L.u, { font: F_UI, weight: 900, fill: '#fff6d0', stroke: '#2a0a00' });
      text(ctx, '×' + CFG.chainMult[Math.min(n, CFG.chainMult.length) - 1], 0, 14 * L.u, (30 + Math.min(n, 8) * 3) * L.u, { font: F_TITLE, fill: cols[Math.min(n, cols.length - 1)], stroke: '#2a0a00' });
      ctx.restore();
    }
  }
  if (S.banner) {
    const age = S.now - S.banner.t0;
    if (age > 1.6) S.banner = null;
    else {
      const a = age < 0.2 ? age / 0.2 : age > 1.3 ? (1.6 - age) / 0.3 : 1, cy0 = L.by + L.bh / 2;
      ctx.globalAlpha = a;
      const slide = age < 0.2 ? (1 - ease(age / 0.2)) * L.W * 0.15 : 0;
      stBand(ctx, cy0, 62 * L.u, Math.min(1, age / 0.18), THEME.main, -0.08);
      ctx.save(); ctx.translate(L.W / 2 + slide, cy0 - 8 * L.u); ctx.rotate(-0.08);
      text(ctx, S.banner.s, 0, 0, 30 * L.u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, shade: UI_INK, strokeW: 4.5 * L.u, spacing: 1.5 * L.u });
      ctx.restore();
      stTag(ctx, S.banner.sub, L.W / 2, cy0 + 20 * L.u, 9 * L.u, { align: 'center', ang: -0.08, bg: UI_INK, color: UI_WHITE });
      ctx.globalAlpha = 1;
    }
  }
}

// ================================================================== HUD and buttons
// The 2018 UI kit: candy buttons (glossy body sitting on a darker lip, pressed = pushed down onto the lip)
// and glass panels (dark translucent card, lit top edge, soft drop shadow).
const CANDY = {
  orange: ['#ffb24a', '#ff6a1e', '#d8380a'], green: ['#8af27a', '#2ec85a', '#138a3a'], pink: ['#ff9ae0', '#f040b0', '#a8127a'],
  blue: ['#7ad0ff', '#2f8cf0', '#1a4fc0'], grey: ['#9a96a8', '#6a6678', '#45424f'], purple: ['#c8a0ff', '#8a52f0', '#5a24b8'],
};
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => clamp(Math.round(v * k), 0, 255); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join(''); }
/** A button plate: a slanted slab with a black outline and a hard shadow; pressed, it drops onto its shadow.
 *  CANDY.green is the main action (the table's colour), blue is a black chip, grey is switched off, any other set
 *  paints the plate in its middle colour. Returns how far it moved down. */
function candy(c, x, y, w, h, r, cols, pressed) {
  const u = L.u, sk = Math.min(h * 0.22, 12 * u), d = Math.max(3 * u, h * 0.09), dy = pressed ? d * 0.85 : 0;
  const role = cols === CANDY.green ? 'hot' : cols === CANDY.blue ? 'ink' : cols === CANDY.grey ? 'off' : 'col';
  const plate = role === 'hot' ? THEME.main : role === 'ink' ? UI_INK : role === 'off' ? '#27262d' : cols[1];
  if (!pressed) { c.fillStyle = role === 'ink' ? THEME.main : role === 'off' ? 'rgba(0,0,0,0.5)' : UI_INK; stSlant(c, x + d, y + d, w, h, sk); c.fill(); }
  c.fillStyle = plate; stSlant(c, x, y + dy, w, h, sk); c.fill();
  c.lineJoin = 'miter'; c.lineWidth = Math.max(1.5 * u, h * 0.05); c.strokeStyle = UI_INK; stSlant(c, x, y + dy, w, h, sk); c.stroke();
  const ins = Math.min(4 * u, h * 0.14);
  c.lineWidth = 1.2 * u; c.strokeStyle = role === 'hot' ? rgba(THEME.on, 0.45) : role === 'off' ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.8)';
  stSlant(c, x + ins, y + dy + ins, w - ins * 2, h - ins * 2, sk * 0.85); c.stroke();
  return dy;
}
/** A black slanted slab with a hard shadow in the table's colour and a thin white line inside. tint and edge are
 *  kept for callers: a grey tint means locked (no colour shadow). */
function panel(c, x, y, w, h, r, tint, edge) {
  const u = L.u, sk = Math.min(h * 0.1, 10 * u), locked = tint && tint[0] === '#34323e';
  c.fillStyle = locked ? 'rgba(0,0,0,0.45)' : THEME.main; stSlant(c, x + 6 * u, y + 6 * u, w, h, sk); c.fill();
  c.fillStyle = 'rgba(11,11,13,0.95)'; stSlant(c, x, y, w, h, sk); c.fill();
  c.strokeStyle = locked ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.85)'; c.lineWidth = 1.5 * u; stSlant(c, x + 4 * u, y + 4 * u, w - 8 * u, h - 8 * u, sk * 0.8); c.stroke();
}
/** A small slanted chip: white with black words when on, black with faded words when off, the colour when pressed. */
function button(id, label, x, y, w, h, on = true) {
  const u = L.u, pressed = S.pressed === id, sk = Math.min(5 * u, h * 0.18);
  ctx.save(); if (pressed) ctx.translate(2 * u, 2 * u);
  if (!pressed) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; stSlant(ctx, x + 3 * u, y + 3 * u, w, h, sk); ctx.fill(); }
  ctx.fillStyle = pressed ? THEME.main : on ? UI_WHITE : UI_INK; stSlant(ctx, x, y, w, h, sk); ctx.fill();
  if (!on && !pressed) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = u; stSlant(ctx, x + 3 * u, y + 3 * u, w - 6 * u, h - 6 * u, sk * 0.8); ctx.stroke(); }
  let fs = Math.min(11 * u, h * 0.4); ctx.font = fontOf(fs); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  const tw = ctx.measureText(label).width; if (tw > w - 8 * u) fs *= (w - 8 * u) / tw;
  text(ctx, label, x + w / 2, y + h / 2 + 0.5 * u, fs, { fill: pressed ? THEME.on : on ? UI_INK : 'rgba(255,255,255,0.55)', shadow: false });
  ctx.restore();
  S.buttons.push({ id, r: [x, y, w, h] });
}
function drawHud() {
  const u = L.u, g = S.game;
  // the header: the name tilted on a black slab, the table in a tag in its colour, the best score under it
  const best = Math.max(SAVE.bests[THEME.id] || 0, g.score);
  ctx.fillStyle = UI_INK; stSlant(ctx, -20 * u, Y(5), L.W * 0.7, 38 * u, -6 * u); ctx.fill();
  ctx.fillStyle = UI_WHITE; stSlant(ctx, -20 * u, Y(43), L.W * 0.58, 3 * u, -1 * u); ctx.fill();
  stHead(ctx, 'GODS OF THE REELS', 14 * u, Y(24), 22 * u, { ang: -0.04 });
  stTag(ctx, THEME.name, L.W - 12 * u, Y(20), 11 * u, { ang: -0.05, align: 'right', bg: UI_INK, color: UI_WHITE, drop: UI_WHITE });
  stTag(ctx, 'BEST ' + best.toLocaleString('en-US'), L.W - 14 * u, Y(45), 8.5 * u, { ang: -0.05, align: 'right', bg: UI_WHITE, color: UI_INK });
  // score (rolls up, never snaps): a slab of its own
  const sx = L.W / 2, sy = Y(80);
  ctx.fillStyle = THEME.main; stSlant(ctx, sx - 92 * u + 5 * u, sy - 20 * u + 5 * u, 184 * u, 40 * u, 7 * u); ctx.fill();
  ctx.fillStyle = UI_INK; stSlant(ctx, sx - 92 * u, sy - 20 * u, 184 * u, 40 * u, 7 * u); ctx.fill();
  ctx.strokeStyle = UI_WHITE; ctx.lineWidth = 1.5 * u; stSlant(ctx, sx - 88 * u, sy - 16 * u, 176 * u, 32 * u, 6 * u); ctx.stroke();
  stTag(ctx, 'SCORE', sx - 84 * u, sy - 20 * u, 7 * u, { ang: -0.06, bg: UI_WHITE, color: UI_INK });
  text(ctx, Math.round(S.disp).toLocaleString('en-US'), sx + 4 * u, sy + 2 * u, 21 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, strokeW: 3 * u });
  // SPINS left (left) and MOVES left (right): they pop when they change, MOVES glows red when nearly out
  // (during a spin MOVES counts up from 0 as each column lands)
  const pop = t0 => { const a = S.now - t0; return a >= 0 && a < 0.5 ? 1 + 0.35 * Math.sin(a / 0.5 * Math.PI) : 1; };
  const counter = (label, n, x, col, fx, warn) => {
    stTag(ctx, label, x, sy - 14 * u, 7 * u, { align: 'center', ang: -0.05, bg: warn ? '#ff3a3a' : UI_INK, color: UI_WHITE });
    ctx.save(); ctx.translate(x, sy + 7 * u); const k = pop(fx) * (warn ? 1 + 0.08 * Math.sin(S.now * 10) : 1); ctx.scale(k, k);
    text(ctx, String(n), 0, 0, 24 * u, { font: F_TITLE, fill: warn ? '#ff4a4a' : col, stroke: UI_INK, strokeW: 3.5 * u });
    ctx.restore();
  };
  const free = g.freeSpins > 0;
  counter(free ? 'SPINS +FREE' : 'SPINS', S.hud.spins + (free ? '+' + g.freeSpins : ''), sx - 132 * u, UI_WHITE, S.spinsFx, false);
  const counting = S.ph && S.ph.kind === 'spin';
  const outOf = g.spins > 0 && S.hud.moves <= 3 && !g.over && !counting;
  counter('MOVES', S.hud.moves, sx + 132 * u, counting ? THEME.main : UI_WHITE, S.movesFx, outOf);
  // the spin meter: match points fill it, a full meter is +1 SPIN
  const mx = sx - 96 * u, my = sy + 24 * u, mw = 192 * u, mh = 9 * u, f = clamp(S.meterDisp, 0, 1), flash = S.now - S.meterFx < 0.6;
  ctx.fillStyle = UI_INK; stSlant(ctx, mx, my, mw, mh, 2.5 * u); ctx.fill();
  if (f > 0.01) { ctx.fillStyle = flash ? UI_WHITE : THEME.main; stSlant(ctx, mx + 1.5 * u, my + 1.5 * u, Math.max(4 * u, (mw - 3 * u) * f), mh - 3 * u, 2 * u); ctx.fill(); }
  ctx.strokeStyle = UI_WHITE; ctx.lineWidth = 1 * u; stSlant(ctx, mx, my, mw, mh, 2.5 * u); ctx.stroke();
  text(ctx, flash ? '+1 SPIN!' : 'SPIN METER', sx, my + mh / 2 + 0.5 * u, 6.5 * u, { fill: f > 0.5 || flash ? (flash ? UI_INK : THEME.on) : UI_WHITE, shadow: false, spacing: 0.8 * u });
  // free spins: a ribbon on the cabinet
  // while a spin counts its moves: a green ribbon on the cabinet adds them up
  const cph = S.ph && S.ph.kind === 'spin' && S.ph.moves && S.phT >= S.ph.countAt - 0.2 && S.phT < S.ph.dropAt + 0.3 ? S.ph : null;
  if (cph) {
    const ry = L.by - 9 * u, label = 'THE REELS GIVE YOU  ' + S.hud.moves + '  MOVES', k = 1 + (S.now - S.movesFx < 0.2 ? 0.06 : 0);
    ctx.font = `900 ${Math.round(10 * u)}px ${F_UI}`; const w = ctx.measureText(label).width + 28 * u;
    ctx.save(); ctx.translate(L.W / 2, ry); ctx.scale(k, k);
    candy(ctx, -w / 2, -10 * u, w, 20 * u, 10 * u, CANDY.green, false);
    text(ctx, label, 0, 1 * u, 10 * u, { weight: 900, fill: '#eafff4' });
    ctx.restore();
  }
  if (S.run) {
    const ry = L.by - 9 * u, label = 'FREE SPIN ' + S.run.n + ' / ' + S.run.of + '  ·  WINS ×' + S.run.mult + '  ·  ' + (S.runGifts || 0) + ' SPECIALS';
    ctx.font = `900 ${Math.round(10 * u)}px ${F_UI}`; const w = ctx.measureText(label).width + 24 * u;
    candy(ctx, L.W / 2 - w / 2, ry - 10 * u, w, 20 * u, 10 * u, CANDY.pink, false);
    text(ctx, label, L.W / 2, ry + 1 * u, 10 * u, { weight: 900, fill: '#fff0f8' });
  }
  drawTreeHud();
  // the SPIN button
  const sy2 = L.by + L.bh + 64 * u, sw = 190 * u, sh = 56 * u, sx2 = L.W / 2 - sw / 2, can = !busy() && g.canSpin();
  const pressed = S.pressed === 'spin', needed = can && !g.canMove(), asking = S.confirm && S.confirm.id === 'spin';
  if (needed) { // nothing else to do: the button calls you
    const a = 0.35 + 0.25 * Math.sin(S.now * 6);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(SPR.aura, L.W / 2 - sw * 0.75, sy2 - sw * 0.75, sw * 1.5, sw * 1.5); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  ctx.save(); ctx.translate(L.W / 2, sy2); if (pressed) ctx.scale(0.95, 0.95); else if (can) { const k = 1 + (needed ? 0.05 : 0.015) * Math.sin(S.now * (needed ? 6 : 4)); ctx.scale(k, k); } ctx.translate(-L.W / 2, -sy2);
  if (can) { ctx.fillStyle = UI_WHITE; stSlant(ctx, sx2 - 5 * u, sy2 - sh / 2 - 5 * u, sw + 10 * u, sh + 10 * u, 14 * u); ctx.fill(); }
  const sdy = candy(ctx, sx2, sy2 - sh / 2, sw, sh, sh / 2, !can ? CANDY.grey : free ? CANDY.pink : CANDY.green, pressed);
  ctx.translate(0, sdy);
  const big = asking ? 'SURE?' : free ? 'FREE SPIN' : 'SPIN';
  const sub = asking ? 'TAP AGAIN · LOSE ' + S.hud.moves + ' MOVES' : free ? g.freeSpins + ' LEFT · WINS ×' + CFG.freeSpinMult : !g.canSpin() && !g.over ? 'NO SPINS LEFT' : g.over ? 'GAME OVER' : g.spinsLeft + ' LEFT';
  ctx.save(); ctx.translate(L.W / 2, sy2 - 5 * u); ctx.rotate(-0.04);
  text(ctx, big, 0, 0, (free ? 24 : 30) * u, { font: F_TITLE, fill: can ? UI_WHITE : '#8a8896', stroke: UI_INK, shade: can ? UI_INK : 'rgba(0,0,0,0)', strokeW: 4.5 * u, spacing: 2 * u });
  ctx.restore();
  stTag(ctx, sub, L.W / 2, sy2 + 16 * u, 7.5 * u, { align: 'center', ang: -0.04, bg: UI_INK, color: can ? UI_WHITE : '#a8a6b4' });
  ctx.restore();
  S.buttons.push({ id: 'spin', r: [sx2, sy2 - sh / 2, sw, sh] });
  // the VIEW switch: the match-3 board, or just the slot reels (to see which reels are worth working on)
  { const vw = 58 * u, vh = 21 * u, vx = Math.min(L.W - vw - 8 * u, L.W / 2 + sw / 2 + 16 * u), vy = sy2 - vh + 4 * u;
    button('view:board', 'BOARD', vx, vy, vw, vh, S.view !== 'reels');
    button('view:reels', 'REELS', vx, vy + vh + 4 * u, vw, vh, S.view === 'reels'); }
  // what to do now
  let prompt = 'Swipe to match · Lines pay 3, 4, 5 in a row from the left', loud = false;
  if (S.confirm && S.confirm.id === 'new') { prompt = 'TAP NEW GAME AGAIN TO START OVER'; loud = true; }
  else if (S.view === 'reels' && !busy()) { prompt = 'REEL VIEW · DASHED REELS ARE ONE AWAY FROM A LINE · TAP BOARD TO PLAY'; loud = true; }
  else if (S.ph && S.ph.kind === 'spin' && S.ph.moves && S.phT >= S.ph.countAt - 0.2 && S.phT < S.ph.dropAt) { prompt = 'MOVES: ' + CFG.movesBase + ' + EACH REEL\'S SYMBOL (+0 / +1 / +2 · SEE PAYS)'; loud = true; }
  else if (!busy() && !g.over) {
    if (g.spins === 0) { prompt = 'TAP SPIN TO START  ·  THE REELS GIVE YOU MOVES'; loud = true; }
    else if (g.stuck) { prompt = 'NO MOVES ON THE BOARD · SPIN!'; loud = true; }
    else if (g.movesLeft === 0) { prompt = 'OUT OF MOVES · SPIN!'; loud = true; }
    else if (g.favour && FAVOURS[g.favour] && !S.ph) { const F = FAVOURS[g.favour]; prompt = F.name + '\'S FAVOUR · ' + (g.favour === 'poseidon' && g.tide >= 0 ? 'A TIDE OF ' + THEME.symNames[g.tide].toUpperCase() : F.short); }
    else if (g.board.reels.some(r => r.ice > 0)) { const r = g.board.reels.find(r => r.ice > 0), left = CFG.frostHits - (r.cracks || 0); prompt = 'ICE PRIZE ' + Math.round(r.ice).toLocaleString('en-US') + ' · ' + (left > 1 ? left + ' MATCHES TOUCHING IT SHATTER IT' : 'ONE MORE CRACK SHATTERS IT!'); loud = S.now - (S.frostTip || -99) < 10; }
    else if (g.gripLeft() > 0) { const left = g.gripLeft(); prompt = 'KRAKEN\'S GRIP! ' + (left > 1 ? left + ' MATCHES TOUCHING IT DRIVE IT OFF' : 'ONE MORE HIT DRIVES IT OFF!'); loud = S.now - (S.gripTip || -99) < 10; }
    else if (g.table === 'atlantis' && g.spins <= 2) { prompt = 'BEWARE THE KRAKEN · A GRIPPED REEL CAN\'T PAY'; }
    else if (g.board.reels.some(r => r.curse > 0)) { prompt = 'SEALED! MATCH IN ITS REEL 3× TO OPEN IT'; loud = S.now - (S.sealTip || -99) < 10; }
    else if (g.table === 'japan' && (g.spins <= 2 || S.now - (S.treeTip || -99) < 6)) { prompt = 'CLEAR SAKURA BLOSSOMS TO GROW THE TREE · ' + Math.min(g.bloom, g.bloomTarget) + '/' + g.bloomTarget; loud = S.now - (S.treeTip || -99) < 1.5; }
    else if (g.table === 'china' && (g.thrones() > 0 || g.spins <= 2)) { const n = g.thrones(); prompt = n ? 'THRONES ' + n + '/4 · A KING ON ALL 4 CORNERS WAKES THEM' : 'A KING ON A CORNER REEL TAKES HIS THRONE'; loud = S.now - (S.kingTip || -99) < 8; }
  }
  const pf = S.now - S.promptFx, wob = pf < 0.4 ? Math.sin(pf * 50) * 4 * u * (1 - pf / 0.4) : 0;
  if (loud) {
    ctx.font = fontOf(11 * u); const pw = Math.min(L.W - 16 * u, ctx.measureText(prompt).width + 30 * u), py = L.by + L.bh + 26 * u;
    ctx.fillStyle = UI_INK; stSlant(ctx, L.W / 2 - pw / 2 + wob + 3 * u, py - 11 * u + 3 * u, pw, 22 * u, 5 * u); ctx.fill();
    ctx.fillStyle = THEME.main; stSlant(ctx, L.W / 2 - pw / 2 + wob, py - 11 * u, pw, 22 * u, 5 * u); ctx.fill();
    fitText(ctx, prompt, L.W / 2 + wob, py + 0.5 * u, 11 * u, pw - 16 * u, { fill: THEME.on, shadow: false, spacing: 0.4 * u });
  } else text(ctx, prompt, L.W / 2 + wob, L.by + L.bh + 26 * u, 9.5 * u, { weight: 500, fill: UI_WHITE });
  // how the reels work, in four lines
  const ry0 = sy2 + 86 * u, rules = [
    ['meter', 'Clear ' + CFG.respinMeter + ' symbols in a reel: it RE-SPINS'],
    ['pips', 'Match a reel\'s own symbol in it ' + CFG.lockCharge + '×: it LOCKS'],
    ['wild', 'Match ' + THEME.wildWord + ': its reel turns WILD'],
    ['scatter', '3+ ' + THEME.scatterWord + ' reels: FREE SPINS'],
  ];
  rules.forEach(([icon, s2], k) => {
    const y = ry0 + k * 17 * u, ix = L.W / 2 - 128 * u;
    if (icon === 'meter') { for (let j = 0; j < 6; j++) { ctx.fillStyle = j < 4 ? THEME.main : UI_INK; ctx.fillRect(ix - 13 * u + j * 4.5 * u, y - 2 * u, 3.5 * u, 4 * u); } }
    else if (icon === 'pips') { for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(ix - 8 * u + j * 8 * u, y, 2.8 * u, 0, TAU); ctx.fillStyle = j < 2 ? THEME.main : UI_INK; ctx.fill(); ctx.lineWidth = u; ctx.strokeStyle = '#fff'; ctx.stroke(); } }
    else ctx.drawImage(SPR.plain[icon === 'wild' ? WILD : SCATTER], ix - 9 * u, y - 9 * u, 18 * u, 18 * u);
    text(ctx, s2, ix + 18 * u, y + 0.5 * u, 10 * u, { weight: 500, fill: UI_WHITE, align: 'left' });
  });
  // small buttons
  const by = Y(652), bh = 32 * u, bw = 47 * u, gap = 4 * u, x0 = L.W / 2 - (bw * 7 + gap * 6) / 2;
  button('new', 'NEW GAME', x0, by, bw, bh);
  button('pays', 'PAYS', x0 + (bw + gap), by, bw, bh);
  button('help', 'HELP', x0 + (bw + gap) * 2, by, bw, bh);
  button('music', SAVE.music ? 'MUSIC ON' : 'MUSIC OFF', x0 + (bw + gap) * 3, by, bw, bh, SAVE.music);
  button('sound', SAVE.sound ? 'SOUND ON' : 'SOUND OFF', x0 + (bw + gap) * 4, by, bw, bh, SAVE.sound);
  button('vibe', SAVE.vibe ? 'BUZZ ON' : 'BUZZ OFF', x0 + (bw + gap) * 5, by, bw, bh, SAVE.vibe);
  button('tables', '‹ TABLES', x0 + (bw + gap) * 6, by, bw, bh);
  if (TEST_ALL_TABLES) text(ctx, 'TEST MODE: ALL TABLES OPEN', L.W / 2, Y(712), 8 * u, { fill: 'rgba(255,255,255,0.75)', spacing: 0.6 * u });
}
/** Game over: the final score counts up, a NEW BEST bursts, then your records and PLAY AGAIN. */
function drawGameOver() {
  const u = L.u, o = S.overInfo, t = S.now - S.overT0, cxm = L.W / 2;
  ctx.fillStyle = `rgba(6,4,16,${0.82 * clamp(t / 0.4, 0, 1)})`; ctx.fillRect(0, 0, L.W, L.H);
  const k = ease(t / 0.45), pw = 300 * u, ph = 430 * u, px = cxm - pw / 2, py = Y(150);
  ctx.save(); ctx.globalAlpha = clamp(t / 0.3, 0, 1); ctx.translate(cxm, py + ph / 2); ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); ctx.translate(-cxm, -py - ph / 2);
  panel(ctx, px, py, pw, ph, 22 * u, ['#2a2466', '#0c0a24']);
  // the title on a slash of the table's colour
  ctx.fillStyle = THEME.main; stSlant(ctx, px - 14 * u, py + 18 * u, pw * 0.92, 44 * u, -9 * u); ctx.fill();
  stHead(ctx, 'GAME OVER', px + 8 * u, py + 40 * u, 34 * u, { ang: -0.06, shadow: UI_INK });
  stTag(ctx, THEME.name, px + pw - 16 * u, py + 70 * u, 9 * u, { ang: -0.06, align: 'right', bg: UI_WHITE, color: UI_INK });
  // the final score rolls up
  const roll = o.score * ease(clamp((t - 0.4) / 1.2, 0, 1));
  stTag(ctx, 'FINAL SCORE', cxm, py + 98 * u, 8 * u, { align: 'center', ang: -0.05, bg: UI_WHITE, color: UI_INK });
  const done = t > 1.6, sc = done && t < 2.1 ? 1 + 0.18 * Math.sin((t - 1.6) / 0.5 * Math.PI) : 1;
  ctx.save(); ctx.translate(cxm, py + 128 * u); ctx.scale(sc, sc);
  text(ctx, Math.round(roll).toLocaleString('en-US'), 0, 0, 38 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, strokeW: 4 * u });
  ctx.restore();
  if (o.newBest && done) { // NEW BEST: a spinning ribbon
    const a = t - 1.6, s2 = a < 0.3 ? ease(a / 0.3) * 1.2 : 1.2 - Math.min(0.2, (a - 0.3) * 0.6);
    ctx.save(); ctx.translate(cxm, py + 166 * u); ctx.rotate(-0.06 + 0.03 * Math.sin(S.now * 5)); ctx.scale(s2, s2);
    candy(ctx, -82 * u, -15 * u, 164 * u, 30 * u, 15 * u, CANDY.pink, false);
    text(ctx, '★ NEW BEST! ★', 0, 1 * u, 16 * u, { font: F_TITLE, fill: '#ffffff', stroke: '#6a0a48', strokeW: 3 * u });
    ctx.restore();
  } else text(ctx, 'BEST  ' + o.best.toLocaleString('en-US'), cxm, py + 166 * u, 12 * u, { weight: 900, fill: '#ffffff' });
  // records and stats
  const rows = [
    ['BIGGEST WIN', o.biggest.toLocaleString('en-US')],
    ['MACHINE RECORD WIN', Math.max(o.biggest, SAVE.biggest[THEME.id] || 0).toLocaleString('en-US')],
    ['SPINS', String(o.spins)], ['MOVES', String(o.moves)], ['SPECIALS MADE', String(o.specials)], ['BEST CASCADE', '×' + (CFG.chainMult[Math.min(Math.max(o.chain, 1), CFG.chainMult.length) - 1])],
  ];
  rows.forEach(([a, b], n) => {
    const y = py + 204 * u + n * 22 * u, show = clamp((t - 0.6 - n * 0.12) / 0.25, 0, 1);
    ctx.globalAlpha = show;
    stSlant(ctx, px + 20 * u, y - 9 * u, pw - 40 * u, 18 * u, 3 * u); ctx.fillStyle = n === 0 ? rgba(THEME.main, 0.25) : n % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.09)'; ctx.fill();
    text(ctx, a, px + 30 * u, y, 10 * u, { weight: 500, fill: 'rgba(255,255,255,0.8)', align: 'left', spacing: 0.5 * u });
    text(ctx, b, px + pw - 30 * u, y, 13 * u, { fill: n === 0 ? THEME.main : UI_WHITE, align: 'right' });
  });
  ctx.globalAlpha = clamp(t / 0.3, 0, 1);
  ctx.restore();
  // PLAY AGAIN (after the count-up)
  if (t > 1.2) {
    const bw = 200 * u, bh = 50 * u, bx = cxm - bw / 2, by = py + ph - 68 * u, pressed = S.pressed === 'again', pulse = 1 + 0.03 * Math.sin(S.now * 5);
    ctx.save(); ctx.globalAlpha = clamp((t - 1.2) / 0.3, 0, 1); ctx.translate(cxm, by + bh / 2); ctx.scale(pressed ? 0.95 : pulse, pressed ? 0.95 : pulse); ctx.translate(-cxm, -by - bh / 2);
    const ady = candy(ctx, bx, by, bw, bh, bh / 2, CANDY.green, pressed);
    text(ctx, 'PLAY AGAIN', cxm, by + ady + bh / 2 + 1 * u, 21 * u, { font: F_TITLE, fill: '#ffffff', stroke: '#0a5a24', strokeW: 4 * u });
    ctx.restore();
    S.buttons.push({ id: 'again', r: [bx, by, bw, bh] });
  }
  drawUnlock(t);
}
/** The paytable: what each symbol pays, the 10 lines, and the specials. Tap anywhere to close. */
function drawPays() {
  const u = L.u, x0 = L.W / 2 - 172 * u, w = 344 * u, y0 = Y(18), h = 704 * u;
  ctx.fillStyle = 'rgba(4,2,14,0.86)'; ctx.fillRect(0, 0, L.W, L.H);
  panel(ctx, x0, y0, w, h, 18 * u, ['#1e2a66', '#0a0f2c']);
  text(ctx, 'PAYTABLE', L.W / 2, y0 + 24 * u, 22 * u, { font: F_TITLE, fill: goldGrad(ctx, y0 + 14 * u, y0 + 34 * u), stroke: '#3a1a00', strokeW: 3.5 * u });
  text(ctx, 'A line pays for 3, 4 or 5 in a row, starting from the left reel', L.W / 2, y0 + 44 * u, 8.5 * u, { weight: 600, fill: '#e8dcc0' });
  const order = [WILD, 5, 6, 4, 3, 2, 1, 0];
  order.forEach((sym, k) => {
    const col = k % 2, row = (k / 2) | 0, x = x0 + 14 * u + col * 166 * u, y = y0 + 66 * u + row * 38 * u;
    ctx.drawImage(SPR.plain[sym], x, y - 15 * u, 30 * u, 30 * u);
    const pays = CFG.pays[sym];
    text(ctx, THEME.symNames[sym].replace(' (WILD)', ''), x + 36 * u, y - 7 * u, 8.5 * u, { fill: sym === WILD ? '#ffb84a' : '#c8b48a', align: 'left' });
    text(ctx, '3: ' + pays[0] + '   4: ' + pays[1] + '   5: ' + pays[2], x + 36 * u, y + 7 * u, 8 * u, { weight: 600, fill: '#fff', align: 'left' });
    text(ctx, CFG.reelMoves[sym] ? '+' + CFG.reelMoves[sym] + ' MOVE' + (CFG.reelMoves[sym] > 1 ? 'S' : '') : '', x + 156 * u, y - 7 * u, 7.5 * u, { weight: 900, fill: '#8affc0', align: 'right' });
  });
  { const x = x0 + 14 * u + 83 * u, y = y0 + 66 * u + 4 * 38 * u;
    ctx.drawImage(SPR.plain[SCATTER], x, y - 15 * u, 30 * u, 30 * u);
    text(ctx, THEME.symNames[SCATTER] + '  ', x + 36 * u, y - 7 * u, 8.5 * u, { fill: '#ff8ac0', align: 'left' });
    text(ctx, '+' + CFG.reelMoves[SCATTER] + ' MOVE', x + 186 * u, y - 7 * u, 7.5 * u, { weight: 900, fill: '#8affc0', align: 'left' });
    text(ctx, '3: ' + CFG.freeSpinsFor[3] + ' · 4: ' + CFG.freeSpinsFor[4] + ' · 5+: ' + CFG.freeSpinsFor[5] + ' free spins', x + 36 * u, y + 7 * u, 8 * u, { weight: 600, fill: '#fff', align: 'left' }); }
  // the 10 lines
  const ly = y0 + 262 * u;
  text(ctx, 'THE 10 PAYLINES', L.W / 2, ly, 11 * u, { weight: 900, fill: '#ffe27a' });
  CFG.lines.forEach((Ln, li) => {
    const gx = x0 + 18 * u + (li % 5) * 64 * u, gy = ly + 14 * u + ((li / 5) | 0) * 50 * u, c = 10 * u;
    for (let r = 0; r < 3; r++) for (let q = 0; q < 5; q++) { ctx.fillStyle = Ln[q] === r ? LINE_COLS[li] : 'rgba(255,255,255,0.12)'; ctx.fillRect(gx + q * c, gy + r * c, c - 1.5 * u, c - 1.5 * u); }
    text(ctx, String(li + 1), gx + 25 * u, gy + 38 * u, 8 * u, { fill: '#c8b48a' });
  });
  // reel rules and specials
  const ty = y0 + 396 * u, lines2 = [
    ['THE REELS', '#ffe27a'],
    ['SPIN spins all 15 reels and deals a fresh board.', '#e8dcc0'],
    ['Clear ' + CFG.respinMeter + ' symbols in a reel: it re-spins (chase a line!).', '#e8dcc0'],
    ['Match a reel\'s own symbol in it ' + CFG.lockCharge + '×: it LOCKS (held next spin).', '#e8dcc0'],
    ['Match ' + THEME.wildWord + ': its reel is WILD until next spin.', '#e8dcc0'],
    ['3+ ' + THEME.scatterWord + ' reels: a FREE SPIN RUN that drops specials.', '#e8dcc0'],
    ['Also free spins: ' + CFG.chainFreeAt + '+ cascades · 5 in a row · ORB + ORB swap.', '#e8dcc0'],
    ['', ''],
    ['HOW YOU GET MOVES', '#ffe27a'],
    ['Every spin: ' + CFG.movesBase + ' move, plus the green +number of the symbol', '#8affc0'],
    ['each reel lands on (shown above), never fewer than ' + CFG.movesMin + '.', '#8affc0'],
    ['Bonus: +' + CFG.bonusSpecial + ' for each special you make, +' + CFG.bonusCombo + ' for swapping', '#8affc0'],
    ['two specials, +1 for a cascade of 5 or 6, +2 for 7+.', '#8affc0'],
    ['', ''],
    ['SPECIALS', '#ffe27a'],
    ['Match 4: POWER (blasts 3×3) · L or T: CROSS (row +', '#e8dcc0'],
    ['column) · Match 5: WILD ORB (swap it to clear a kind).', '#e8dcc0'],
    ['Swap two specials together for a bigger blast.', '#e8dcc0'],
  ];
  if (THEME.twist) { lines2.push(['', '']); THEME.twist.forEach((t2, k) => lines2.push([t2, k ? '#e0b8ff' : '#ffe27a'])); }
  const step = lines2.length > 21 ? 13 : lines2.length > 17 ? 13.6 : 15;
  lines2.forEach(([t2, col], k) => text(ctx, t2, L.W / 2, ty + k * step * u, (col === '#ffe27a' ? 11 : 9) * u, { weight: col === '#ffe27a' ? 900 : 600, fill: col }));
  text(ctx, 'TAP ANYWHERE TO CLOSE', L.W / 2, y0 + h - 16 * u, 9 * u, { weight: 900, fill: '#c8b48a' });
}
function drawHint() {
  const h = S.hint; if (!h) return;
  const a = 0.5 + 0.5 * Math.sin(S.now * 6);
  ctx.lineWidth = Math.max(2, L.cs * 0.12); ctx.strokeStyle = `rgba(255,240,170,${0.4 + 0.5 * a})`;
  for (const i of h) { rrect(ctx, L.bx + cx(i) * L.cs + 1, L.by + cy(i) * L.cs + 1, L.cs - 2, L.cs - 2, L.cs * 0.2); ctx.stroke(); }
}
function drawSelection() {
  if (S.sel < 0 || busy()) return;
  const i = S.sel, a = 0.6 + 0.4 * Math.sin(S.now * 9);
  ctx.lineWidth = Math.max(2, L.cs * 0.12); ctx.strokeStyle = `rgba(255,255,255,${a})`;
  rrect(ctx, L.bx + cx(i) * L.cs + 1, L.by + cy(i) * L.cs + 1, L.cs - 2, L.cs - 2, L.cs * 0.2); ctx.stroke();
}
function drawCabinet() {
  const pad = CAB.pad, x0 = L.bx - pad, y0 = L.by - pad;
  ctx.drawImage(CAB, x0, y0);
  // the LED strip: always softly lit in the table's colour, with bright pulses running round it
  const { m, R } = CAB.led, w = CAB.width, h = CAB.height, u = L.u, hype = S.hype > S.now;
  const per = 2 * (w + h - 4 * m), sp = hype ? 1.6 : 0.35;
  ctx.save(); ctx.translate(x0, y0); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  rrect(ctx, m, m, w - m * 2, h - m * 2, R);
  ctx.lineWidth = 3 * u; ctx.strokeStyle = rgba(THEME.burst, hype ? 0.55 : 0.32); ctx.stroke();
  ctx.setLineDash([per * 0.08, per * (hype ? 0.17 : 0.42)]); ctx.lineDashOffset = -S.now * per * sp;
  ctx.lineWidth = 6 * u; ctx.strokeStyle = rgba(THEME.burst, 0.35); ctx.stroke();
  ctx.lineWidth = 2 * u; ctx.strokeStyle = 'rgba(255,255,240,0.95)'; ctx.stroke();
  ctx.setLineDash([]); ctx.restore();
  // when something big happens, lights race round the frame too
  if (!hype) return;
  const n = CAB.bulbs.length, step = Math.floor(S.now * 16), bs = BULB[1].width;
  for (let k = 0; k < n; k++) {
    if ((k + step) % 2) continue;
    const [bx, by] = CAB.bulbs[k];
    ctx.drawImage(BULB[1], x0 + bx - bs / 2, y0 + by - bs / 2);
  }
}

// ================================================================== frame
function draw() {
  S.buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (S.screen === 'title') { drawTitleScreen(); return; }
  if (S.screen === 'tables') { drawTablesScreen(); return; }
  if (S.screen === 'intro') { drawIntro(); return; }
  if (S.screen === 'tutorial') { ctx.drawImage(stLayer(THEME.id), 0, 0); drawTutorial(); drawFx(); return; }
  ctx.drawImage(BG, 0, 0); ctx.drawImage(stPlayLayer(THEME.id), 0, 0);
  ctx.save();
  if (S.shake) ctx.translate(rand(-1, 1) * S.shake, rand(-1, 1) * S.shake);
  drawCabinet();
  ctx.drawImage(BOARDBG, L.bx, L.by);
  if (S.run) { ctx.fillStyle = `rgba(200,40,170,${0.16 + 0.05 * Math.sin(S.now * 2)})`; ctx.fillRect(L.bx, L.by, L.bw, L.bh); }
  ctx.save(); ctx.beginPath(); ctx.rect(L.bx, L.by, L.bw, L.bh); ctx.clip();
  drawReels();
  const reelView = S.view === 'reels';
  if (!reelView) drawPieces();
  if (S.spinA.some((a, k) => reelFront(k) > 0)) { drawReelsFront(); ctx.drawImage(FRAMES, L.bx, L.by); }
  if (!reelView) { drawRunGifts(); drawHint(); drawSelection(); }
  drawReelOverlays();
  drawTide();
  ctx.restore();
  drawBolts();
  if (S.overlay !== 'over' && S.overlay !== 'bigwin') drawFx();
  ctx.restore();
  drawHud();
  drawJackpotMeter();
  drawJackpotShow();
  drawSplash();
  drawSun();
  drawKingsWake();
  drawStorm();
  drawText();
  drawFlyers();
  if (S.overlay === 'bigwin') { S.buttons = [{ id: 'skipbig', r: [0, 0, L.W, L.H] }]; drawBigWin(); drawFx(); }
  if (S.overlay === 'pays') { S.buttons = [{ id: 'closepays', r: [0, 0, L.W, L.H] }]; drawPays(); }
  if (S.overlay === 'favour') { S.buttons = []; drawFavour(); }
  if (S.overlay === 'tutorial') { S.buttons = []; drawTutorial(); }
  if (S.overlay === 'over') { S.buttons = []; drawGameOver(); drawFx(); }
  if (S.screen === 'count') { S.buttons = []; drawCount(); }
}
function update(dt) {
  S.now += dt;
  if (S.screen === 'count') updateCount();
  if (S.timers.length) { const due = S.timers.filter(t => t.at <= S.now); S.timers = S.timers.filter(t => t.at > S.now); due.forEach(t => t.fn()); }
  if (S.ph) {
    S.phT += dt;
    // the reels click while they turn
    if (S.ph.kind === 'spin' && S.phT < S.ph.stops[REELS_X - 1] && S.phT >= S.ph.nextTick) { sfx('tick', 0.22, rand(0.9, 1.15)); S.ph.nextTick = S.phT + 0.075; }
    if (S.phT >= S.ph.dur) endPhase();
  }
  // the score shown follows the animation: a move's or spin's points (cascades, line wins, free spins, the treasure)
  // are added as each of their phases plays; once it all settles it matches the game's score exactly
  const playing = !!S.ph || S.queue.length > 0;
  if (!playing || S.scoreShown === undefined) S.scoreShown = S.game.score;
  const target = playing ? Math.min(S.game.score, S.scoreShown) : S.game.score;
  MUSIC.setMode(S.run || S.frenzyUntil > S.now ? 'free' : 'normal');
  updateFlyers();
  if (S.big && S.now - S.big.t0 > S.big.dur) endBigWin();
  // coins pour out while a win counts up
  const counting = (S.splash && S.now - S.splash.t0 > 0.3 && S.now - S.splash.t0 < 1.5) || (S.big && S.now - S.big.t0 > 0.4 && S.now - S.big.t0 < Math.min(3, S.big.dur - 0.8));
  if (counting && S.now > S.coinT) { sfx('coin', 0.3, rand(0.85, 1.3)); S.coinT = S.now + 0.055; }
  const mt = S.hud.meter; S.meterDisp += (mt - S.meterDisp) * Math.min(1, dt * 6);
  if (S.confirm && S.now - S.confirm.t0 > 3) S.confirm = null;
  if (S.disp < target) S.disp = Math.min(target, S.disp + Math.max(dt * 60, (target - S.disp) * Math.min(1, dt * 5)));
  else if (!playing || S.disp > S.game.score) S.disp = target; // never counts down mid-move (only a new game resets it)
  if (!busy() && !S.hint && S.game.canMove() && S.now - S.lastAct > CFG.hintAfter) {
    const all = S.game.board.allMoves();
    S.hint = all.length ? all[(Math.random() * all.length) | 0] : null;
  }
  updateFx(dt);
}

// ================================================================== title screen, table select, countdown
// S.screen: 'title' (logo + PLAY) -> 'tables' (choose a table; the 2nd and 3rd open with high scores) -> 'count'
// (3, 2, 1 over the blurred machine, the blur fading as it nears zero, then the first spin happens by itself) -> 'game'.
const COUNT_LEN = 3;
const TSPR = {};
/** Small symbol pictures of any table (for the table cards and the unlock show), drawn with that table's art. */
function themeSprites(id) {
  const n = Math.round(48 * L.u);
  if (!TSPR[id] || TSPR[id].n !== n) {
    const keep = THEME; THEME = THEMES[id];
    const arr = []; for (let s = 0; s < NSYM; s++) arr.push(symbolSprite(s, n));
    arr.huge = symbolSprite(WILD, Math.round(130 * L.u), 'big'); arr.n = n; TSPR[id] = arr;
    THEME = keep;
  }
  return TSPR[id];
}
/** A dark cut-out of a sprite (cached on it): the secret table's WILD before it is revealed. */
function silhouette(img) {
  if (img.sil) return img.sil;
  const c = canvas(img.width, img.height), x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#04263a'; x.fillRect(0, 0, c.width, c.height);
  return (img.sil = c);
}
/** Does this table have a game in progress? */
function tableSaved(id) {
  if (id === THEME.id && S.game) return S.game.spins > 0 && !S.game.over;
  const g = SAVE.game[id]; return !!(g && g.spins > 0 && !g.over);
}
function padlock(x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, -s * 0.25, s * 0.32, Math.PI, 0); ctx.lineWidth = s * 0.14; ctx.strokeStyle = '#2a1a08'; ctx.stroke(); ctx.lineWidth = s * 0.08; ctx.strokeStyle = '#d8d8e8'; ctx.stroke();
  rrect(ctx, -s * 0.5, -s * 0.25, s, s * 0.8, s * 0.12); ctx.fillStyle = goldGrad(ctx, -s * 0.25, s * 0.55); ctx.fill(); ctx.lineWidth = s * 0.05; ctx.strokeStyle = '#5a3608'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, s * 0.08, s * 0.1, 0, TAU); ctx.fillStyle = '#2a1a08'; ctx.fill(); ctx.fillRect(-s * 0.04, s * 0.1, s * 0.08, s * 0.2);
  ctx.restore();
}
/** Text that shrinks to fit a width. */
function fitText(c, str, x, y, size, maxW, opts) {
  c.font = fontOf(size, opts);
  const w = c.measureText(str).width; text(c, str, x, y, w > maxW ? size * maxW / w : size, opts);
}
/** One table on the table screen: open (PLAY / CONTINUE), brand new (NEW! glow) or locked (padlock and progress). */
function drawTableCard(id, i, y, h) {
  const u = L.u, t = S.now, T = THEMES[id], x = 18 * u, w = L.W - 36 * u, bid = 'table:' + id, pressed = S.pressed === bid;
  const open = tableOpen(id), fresh = open && !SAVE.seen[id], cur = id === THEME.id, spr = themeSprites(id);
  const lk = S.lockShake && S.lockShake.id === id ? S.now - S.lockShake.t0 : 9, shx = lk < 0.4 ? Math.sin(lk * 50) * 6 * u * (1 - lk / 0.4) : 0;
  ctx.save(); ctx.translate(shx, 0);
  const k = pressed ? 0.97 : 1 + (open ? 0.006 * Math.sin(t * 3 + i) : 0); ctx.translate(L.W / 2, y + h / 2); ctx.scale(k, k); ctx.translate(-L.W / 2, -y - h / 2);
  // the card: a slanted slab in the table's own colour (black and hatched when locked), the current one
  // with a white shadow, a brand new one flashing white
  const sk = 9 * u, fl = fresh && Math.sin(t * 6) > 0;
  ctx.fillStyle = !open ? 'rgba(0,0,0,0.5)' : cur || fl ? UI_WHITE : UI_INK; stSlant(ctx, x + 6 * u, y + 6 * u, w, h, sk); ctx.fill();
  ctx.fillStyle = open ? T.main : '#18181c'; stSlant(ctx, x, y, w, h, sk); ctx.fill();
  ctx.save(); stSlant(ctx, x, y, w, h, sk); ctx.clip();
  if (open) { // the deep colour in a slash behind the wild, halftone dots on the right
    ctx.fillStyle = T.deep; stSlant(ctx, x - 10 * u, y, 100 * u, h, 14 * u); ctx.fill();
    ctx.fillStyle = rgba(T.deep, 0.7);
    for (let yy = y + 4 * u; yy < y + h; yy += 7 * u) for (let xx = x + w - 70 * u + ((yy / (7 * u)) % 2 ? 3.5 * u : 0); xx < x + w; xx += 7 * u) {
      const rr = 2.6 * u * clamp((xx - (x + w - 70 * u)) / (70 * u), 0, 1); if (rr > 0.4) { ctx.beginPath(); ctx.arc(xx, yy, rr, 0, TAU); ctx.fill(); }
    }
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 6 * u;
    for (let d = -h; d < w + h; d += 16 * u) { ctx.beginPath(); ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); ctx.stroke(); }
  }
  ctx.restore();
  ctx.strokeStyle = UI_INK; ctx.lineWidth = 2 * u; stSlant(ctx, x, y, w, h, sk); ctx.stroke();
  // the table's wild symbol on the left, black rays turning behind it
  const wx = x + 44 * u, wy = y + h / 2 - 8 * u;
  if (open) { ctx.save(); stSlant(ctx, x, y, w, h, sk); ctx.clip(); titleRays(wx, wy, 70 * u, 12, 0.12, t * 0.3 + i); ctx.restore(); }
  ctx.globalAlpha = open ? 1 : 0.35; const wn = 64 * u * (open ? 1 + 0.04 * Math.sin(t * 2.5 + i) : 1); ctx.drawImage(spr.huge, wx - wn / 2, wy - wn / 2, wn, wn); ctx.globalAlpha = 1;
  // name, where it is, and a strip of its symbols
  const tx = x + 90 * u, tw2 = w - 98 * u, tcx = tx + tw2 / 2;
  fitText(ctx, T.table, tcx, y + 18 * u, 18 * u, tw2 - 8 * u, { font: F_TITLE, fill: open ? UI_WHITE : '#8a8a96', stroke: UI_INK, shade: UI_INK, strokeW: 3.5 * u });
  text(ctx, T.sub, tcx, y + 34 * u, 7.5 * u, { fill: open ? T.on : '#8a8a96', shadow: false, spacing: 0.5 * u });
  const ts = 26 * u, gap = 3 * u, gx = tcx - (ts * 5 + gap * 4) / 2, gy = y + 41 * u;
  for (let c = 0; c < 5; c++) {
    const qx = gx + c * (ts + gap); stSlant(ctx, qx, gy, ts, ts, 2 * u); ctx.fillStyle = UI_INK; ctx.fill();
    ctx.lineWidth = u; ctx.strokeStyle = open ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.12)'; ctx.stroke();
    const sym = T.preview[1][c], b = open ? Math.sin(t * 2 + c * 0.8 + i) * 1.2 * u : 0, n = ts * 0.88;
    ctx.globalAlpha = open ? 1 : 0.3; ctx.drawImage(spr[sym], qx + (ts - n) / 2, gy + (ts - n) / 2 + b, n, n); ctx.globalAlpha = 1;
  }
  if (open) {
    const best = SAVE.bests[id] || 0;
    stTag(ctx, best ? 'BEST ' + best.toLocaleString('en-US') : 'NO SCORE YET', wx, y + h - 13 * u, 7 * u, { align: 'center', ang: -0.05, bg: UI_INK, color: UI_WHITE });
  } else {
    padlock(wx, wy, 28 * u * (1 + (lk < 0.4 ? 0.15 * (1 - lk / 0.4) : 0)));
    const need = UNLOCKS[id], have = Math.min(SAVE.bests[need.after] || 0, need.score);
    stTag(ctx, 'LOCKED', wx, y + h - 13 * u, 8 * u, { align: 'center', ang: -0.05, bg: UI_WHITE, color: UI_INK });
    const bw = tw2 - 16 * u, bx = tcx - bw / 2, byy = y + h - 30 * u, bh = 13 * u;
    const earned = have >= need.score; // won, and opens at the end of your next round (one unlock per round)
    fitText(ctx, earned ? 'OPENS AFTER YOUR NEXT ROUND' : 'SCORE ' + need.score.toLocaleString('en-US') + ' AT ' + THEMES[need.after].table, tcx, byy - 7 * u, 7.5 * u, bw, { fill: earned ? '#ffe27a' : 'rgba(255,255,255,0.75)', shadow: false });
    stSlant(ctx, bx, byy, bw, bh, 3 * u); ctx.fillStyle = UI_INK; ctx.fill(); ctx.lineWidth = u; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.stroke();
    const f = have / need.score; if (f > 0) { stSlant(ctx, bx + 2 * u, byy + 2 * u, Math.max(4 * u, (bw - 4 * u) * f), bh - 4 * u, 2 * u); ctx.fillStyle = THEMES[need.after].main; ctx.fill(); }
    text(ctx, have.toLocaleString('en-US') + ' / ' + need.score.toLocaleString('en-US'), tcx, byy + bh / 2 + 0.5 * u, 7.5 * u, { fill: UI_WHITE, stroke: UI_INK, shade: UI_INK, strokeW: 2.5 * u });
  }
  if (fresh) { // NEW! badge
    ctx.save(); ctx.translate(x + 24 * u, y + 6 * u); ctx.rotate(-0.25 + 0.05 * Math.sin(t * 6)); const bk = 1 + 0.1 * Math.sin(t * 8); ctx.scale(bk, bk);
    ctx.fillStyle = UI_INK; stSlant(ctx, -22 * u + 3 * u, -10 * u + 3 * u, 44 * u, 20 * u, 4 * u); ctx.fill();
    ctx.fillStyle = UI_WHITE; stSlant(ctx, -22 * u, -10 * u, 44 * u, 20 * u, 4 * u); ctx.fill();
    text(ctx, 'NEW!', 0, 0.5 * u, 12 * u, { font: F_TITLE, fill: UI_INK, shadow: false, spacing: 1 * u });
    ctx.restore();
  }
  ctx.restore();
  if (open) {
    button('cust:' + id, 'CUSTOMIZE', x + w - 80 * u, y + h - 31 * u, 68 * u, 22 * u);
    if (custCount(id) > ((SAVE.custSeen || {})[id] || 0)) stTag(ctx, 'NEW!', x + w - 16 * u, y + h - 33 * u, 7 * u, { align: 'center', ang: -0.12, bg: UI_WHITE, color: UI_INK });
  }
  S.buttons.push({ id: bid, r: [x, y, w, h] });
  if (open) playPill(bid, tableSaved(id) ? 'CONTINUE' : 'PLAY', '', tcx - 26 * u, y + h - 19 * u, 104 * u, 26 * u);
}
let BLURC = null;
function playPill(id, label, sub, cxp, cyp, w, h) {
  const u = L.u, x = cxp - w / 2, y = cyp - h / 2, pressed = S.pressed === id, sk = Math.min(h * 0.24, 14 * u), d = Math.max(4 * u, h * 0.1);
  ctx.save(); ctx.translate(cxp, cyp); const k = pressed ? 1 : 1 + 0.025 * Math.sin(S.now * 5); ctx.scale(k, k); ctx.rotate(-0.03); ctx.translate(-cxp, -cyp);
  if (pressed) ctx.translate(d * 0.8, d * 0.8);
  else { ctx.fillStyle = UI_INK; stSlant(ctx, x + d, y + d, w, h, sk); ctx.fill(); }
  ctx.fillStyle = pressed ? THEME.main : UI_WHITE; stSlant(ctx, x, y, w, h, sk); ctx.fill();
  ctx.strokeStyle = pressed ? UI_INK : THEME.main; ctx.lineWidth = Math.max(1.5 * u, h * 0.05); stSlant(ctx, x + h * 0.1, y + h * 0.1, w - h * 0.2, h - h * 0.2, sk * 0.8); ctx.stroke();
  // a slash of light sweeping across
  ctx.save(); stSlant(ctx, x, y, w, h, sk); ctx.clip();
  const sx = x - w + ((S.now * 0.5) % 1.6) * w * 2; ctx.fillStyle = rgba(THEME.main, 0.35); stSlant(ctx, sx, y, w * 0.14, h, h * 0.5); ctx.fill(); ctx.restore();
  text(ctx, label, cxp, cyp - (sub ? 5 : 0) * u + 1 * u, h * 0.5, { font: F_TITLE, fill: pressed ? THEME.on : UI_INK, shadow: false, spacing: h * 0.04 });
  if (sub) text(ctx, sub, cxp, cyp + h * 0.3, 8 * u, { fill: UI_INK, shadow: false });
  ctx.restore();
  S.buttons.push({ id, r: [x, y, w, h] });
}
function titleRays(x, y, r, n, alpha, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = `rgba(11,11,13,${clamp(alpha * 2.2, 0, 0.5)})`;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = a0 + TAU / n / 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawTitleScreen() {
  const u = L.u, t = S.now;
  ctx.drawImage(stLayer(THEME.id), 0, 0);
  // symbols drifting up through the night
  for (let i = 0; i < 16; i++) {
    const sp = 18 + (i * 37) % 23, span = L.H + 120 * u, y = L.H + 60 * u - ((t * sp * u + i * 97 * u) % span);
    const x = ((i * 0.618) % 1) * L.W + Math.sin(t * 0.6 + i) * 14 * u, n = (26 + (i % 3) * 8) * u;
    ctx.globalAlpha = 0.18 + 0.12 * (i % 3); ctx.drawImage(SPR.plain[i % NSYM], x - n / 2, y - n / 2, n, n);
  }
  ctx.globalAlpha = 1;
  // the sun disk of Ra, rays turning behind it, the gods' symbols circling
  const sx = L.W / 2, sy = Y(390);
  titleRays(sx, sy, 330 * u, 18, 0.07, t * 0.12);
  titleRays(sx, sy, 220 * u, 12, 0.06, -t * 0.2);
  ctx.fillStyle = UI_INK; ctx.beginPath(); ctx.arc(sx + 6 * u, sy + 7 * u, 92 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = UI_WHITE; ctx.beginPath(); ctx.arc(sx, sy, 92 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = UI_INK; ctx.beginPath(); ctx.arc(sx, sy, 86 * u, 0, TAU); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = t * 0.35 + i / 7 * TAU, r = 118 * u, n = 40 * u, x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r * 0.42;
    if (Math.sin(a) < 0) { ctx.globalAlpha = 0.55; ctx.drawImage(SPR.plain[i], x - n * 0.4, y - n * 0.4, n * 0.8, n * 0.8); ctx.globalAlpha = 1; }
  }
  const hs = hugeSprite(WILD), k = 1 + 0.04 * Math.sin(t * 2.2), hn = 150 * u * k;
  ctx.drawImage(hs, sx - hn / 2, sy - hn / 2, hn, hn);
  for (let i = 0; i < 7; i++) {
    const a = t * 0.35 + i / 7 * TAU, r = 118 * u, n = 40 * u, x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r * 0.42;
    if (Math.sin(a) >= 0) ctx.drawImage(SPR.plain[i], x - n / 2, y - n / 2, n, n);
  }
  // the title: cut-out letters, leaning, the small words in tags
  const fl = Math.sin(t * 1.4) * 2 * u;
  stTag(ctx, 'SPIN · MATCH · BE A GOD', 18 * u, Y(70), 10 * u, { ang: -0.07, bg: UI_INK, color: UI_WHITE });
  ctx.save(); ctx.translate(20 * u, Y(132) + fl); ctx.rotate(-0.07); stCutout(ctx, 'GODS', 0, 0, 58 * u, 7); ctx.restore();
  stTag(ctx, 'OF THE', 150 * u, Y(186) + fl, 15 * u, { ang: -0.07, bg: UI_WHITE, color: UI_INK, drop: UI_INK });
  ctx.save(); ctx.translate(96 * u, Y(238) + fl); ctx.rotate(-0.07); stCutout(ctx, 'REELS', 0, 0, 58 * u, 11, { flip: true }); ctx.restore();
  playPill('play', 'PLAY', '', L.W / 2, Y(585), 210 * u, 70 * u);
  const best = SAVE.bests[THEME.id] || 0;
  if (best) stTag(ctx, 'BEST SCORE  ' + best.toLocaleString('en-US'), L.W / 2, Y(648), 11 * u, { align: 'center', ang: -0.04, bg: UI_INK, color: UI_WHITE });
  button('howto', 'HOW TO PLAY', L.W / 2 - 70 * u, Y(680), 140 * u, 32 * u);
  drawFx();
}
const glintAt = {};
function sparkleOnce(x, y) { const key = Math.round(x) + ',' + Math.round(y); if (glintAt[key] && S.now - glintAt[key] < 0.5) return; glintAt[key] = S.now; sparkle(x, y, '#fff6c8', 6); }
function drawTablesScreen() {
  const u = L.u, t = S.now;
  ctx.drawImage(stLayer(THEME.id), 0, 0);
  button('back', '‹ BACK', 14 * u, Y(18), 74 * u, 30 * u);
  ctx.fillStyle = UI_INK; stSlant(ctx, -20 * u, Y(62), L.W * 0.86, 40 * u, -7 * u); ctx.fill();
  ctx.fillStyle = UI_WHITE; stSlant(ctx, -20 * u, Y(101), L.W * 0.7, 3 * u, -1 * u); ctx.fill();
  stHead(ctx, 'CHOOSE YOUR TABLE', 16 * u, Y(82), 27 * u, { ang: -0.05 });
  if (TEST_ALL_TABLES) stTag(ctx, 'TEST MODE · ALL TABLES OPEN', L.W - 14 * u, Y(33), 8 * u, { align: 'right', ang: -0.05, bg: UI_INK, color: UI_WHITE });
  // the secret table isn't listed at all (not even locked) until it is open
  const list = TABLE_ORDER.filter(id => id !== SECRET_TABLE || tableOpen(id));
  const six = list.length > 5, top = six ? 100 : 106, step = six ? 104 : 124, ch = six ? 100 : 116;
  const rising = S.rise ? S.now - S.rise.t0 : 99;
  list.forEach((id, i) => {
    if (id !== SECRET_TABLE || rising > RISE_CARD) return drawTableCard(id, i, Y(top + i * step), ch * u);
    if (rising < RISE_CARD) return; // the Atlantis card surfaces from below as the reveal fades away
    ctx.save(); const k = ease((rising - RISE_CARD) / (RISE_DUR - RISE_CARD)); ctx.globalAlpha = k; ctx.translate(0, (1 - k) * 80 * u);
    drawTableCard(id, i, Y(top + i * step), ch * u); ctx.restore();
  });
  if (list.includes(SECRET_TABLE) && !S.rise && !riseSeen()) startRise();
  drawFx();
  if (S.rise) drawRise();
  else if (S.cust) drawCustomize(S.cust);
}
// ================================================================== customize a table (art style and music)
function drawCustomize(id) {
  const u = L.u, t = S.now, T = THEMES[id], x = 20 * u, w = L.W - 40 * u, y = Y(132), h = 452 * u, sk = 10 * u;
  S.buttons.length = 0; // while the panel is open, only its own buttons answer
  ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, L.W, L.H);
  ctx.fillStyle = UI_INK; stSlant(ctx, x + 7 * u, y + 7 * u, w, h, sk); ctx.fill();
  ctx.fillStyle = T.main; stSlant(ctx, x, y, w, h, sk); ctx.fill();
  ctx.save(); stSlant(ctx, x, y, w, h, sk); ctx.clip(); ctx.fillStyle = T.deep; stSlant(ctx, x - 20 * u, y, w + 40 * u, 58 * u, 0); ctx.fill(); ctx.restore();
  ctx.strokeStyle = UI_INK; ctx.lineWidth = 2.5 * u; stSlant(ctx, x, y, w, h, sk); ctx.stroke();
  const cxp = x + w / 2;
  fitText(ctx, T.table, cxp, y + 24 * u, 22 * u, w - 30 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, shade: UI_INK, strokeW: 4 * u });
  text(ctx, 'CUSTOMIZE THIS TABLE', cxp, y + 45 * u, 8 * u, { fill: T.on, shadow: false, spacing: 1 * u });
  // art style
  const style = artStyle(id), has3d = ART_3D.includes(id), pxOpen = pixelOpen(id), bw = (w - 44 * u) / 2, fmt = n => n.toLocaleString('en-US');
  stTag(ctx, 'ART STYLE', x + 16 * u, y + 74 * u, 9 * u, { align: 'left', ang: -0.04, bg: UI_INK, color: UI_WHITE });
  button('style:3d', has3d ? '3D' : '3D · NOT YET', x + 16 * u, y + 88 * u, bw, 34 * u, style === '3d');
  button('style:pixel', pxOpen ? 'PIXEL' : 'PIXEL · LOCKED', x + 28 * u + bw, y + 88 * u, bw, 34 * u, style === 'pixel');
  // a look at every symbol in the chosen style
  const px = x + 16 * u, py = y + 134 * u, pw = w - 32 * u, ph = 128 * u, spr = themeSprites(id);
  ctx.fillStyle = UI_INK; stSlant(ctx, px, py, pw, ph, 6 * u); ctx.fill();
  ctx.lineWidth = u; ctx.strokeStyle = 'rgba(255,255,255,0.4)'; stSlant(ctx, px, py, pw, ph, 6 * u); ctx.stroke();
  const n = 50 * u;
  for (let s = 0; s < NSYM; s++) {
    const row = s < 5 ? 0 : 1, cols = row ? 4 : 5, c = row ? s - 5 : s, sx = cxp + (c - (cols - 1) / 2) * (n + 6 * u), sy = py + 34 * u + row * 60 * u + Math.sin(t * 2 + s * 0.7) * 1.5 * u;
    ctx.drawImage(spr[s], sx - n / 2, sy - n / 2, n, n);
  }
  const artNote = !has3d ? '3D art for this table is still to come.' : !pxOpen ? 'Score ' + fmt(CUSTOM_GOALS.pixel) + ' on this table to unlock the pixel art.' : '';
  if (artNote) text(ctx, artNote, cxp, py + ph + 12 * u, 7.5 * u, { fill: UI_INK, weight: 800, shadow: false });
  // music: the table's three tunes, the second and third to unlock
  const view = S.custView || 0, vOpen = tuneOpen(id, view), goal = CUSTOM_GOALS['tune' + (view + 1)], playing = view === tuneIndex(id);
  stTag(ctx, 'MUSIC', x + 16 * u, y + 296 * u, 9 * u, { align: 'left', ang: -0.04, bg: UI_INK, color: UI_WHITE });
  const my = y + 310 * u, mh = 38 * u, aw = 40 * u;
  button('tune:-1', '‹', x + 16 * u, my, aw, mh);
  button('tune:1', '›', x + w - 16 * u - aw, my, aw, mh);
  const nx = x + 22 * u + aw, nw = w - 44 * u - aw * 2;
  ctx.fillStyle = UI_INK; stSlant(ctx, nx, my, nw, mh, 4 * u); ctx.fill();
  ctx.globalAlpha = vOpen ? 1 : 0.45;
  fitText(ctx, MUSIC.name(tuneId(id, view)), nx + nw / 2, my + 14 * u, 12 * u, nw - 12 * u, { font: F_TITLE, fill: UI_WHITE, shadow: false });
  ctx.globalAlpha = 1;
  text(ctx, 'TUNE ' + (view + 1) + ' OF 3' + (!vOpen ? ' · LOCKED' : playing ? ' · PICKED' : ''), nx + nw / 2, my + 29 * u, 7 * u, { fill: T.main, shadow: false, spacing: 0.5 * u });
  const musNote = !vOpen ? 'Score ' + fmt(goal) + ' on this table to unlock this tune.' : SAVE.music ? 'Playing it now, so you can hear it.' : 'Music is off. Turn it on in a game to hear it.';
  text(ctx, musNote, cxp, my + mh + 12 * u, 7.5 * u, { fill: UI_INK, weight: 800, shadow: false });
  playPill('custdone', 'DONE', '', cxp, y + h - 34 * u, 140 * u, 34 * u);
}

// ================================================================== HOW TO PLAY: the step-by-step tutorial
// It opens by itself before your first game (SAVE.tutorial false), and any time from HOW TO PLAY on the title screen
// or HELP in the game. Each step has a small live picture (tutPic) and two or three short sentences.
const TUT = [
  { t: 'A SLOT MACHINE AND A MATCH-3 GAME', pic: 'machine', s: ['The machine has 15 reels, each showing one big symbol.', 'On top of the reels sits a match-3 board. Matching on the board is how you change the reels.'] },
  { t: 'SPIN FOR MOVES', pic: 'spin', s: ['Tap SPIN: all 15 reels spin and the board is dealt fresh.', 'Each reel gives you moves for its symbol (the green +1 and +2 on PAYS). You start with 3 spins.'] },
  { t: 'SWIPE TO MATCH', pic: 'match', s: ['Swipe a piece into a neighbour to swap them. Line up 3 or more of a kind to clear them.', 'New pieces fall in. Every cascade scores more than the last.'] },
  { t: 'RE-SPIN A REEL', pic: 'respin', s: ['Clear ' + CFG.respinMeter + ' pieces inside one reel and that reel re-spins on its own.', 'That is how you chase the symbol you need.'] },
  { t: 'LINES PAY', pic: 'lines', s: ['3, 4 or 5 matching reels in a row from the left, on one of the 10 lines, pay out.', 'Dashed reels are one away from a line. Tap VIEW: REELS to see them clearly.'] },
  { t: 'LOCK IT OR MAKE IT WILD', pic: 'lockwild', s: ['Match a reel\'s own symbol inside it ' + CFG.lockCharge + ' times and it LOCKS: it stays through the next spin.', 'Match the wild symbol and its whole reel turns WILD.'] },
  { t: 'SPECIAL PIECES', pic: 'specials', s: ['Match 4 for a POWER piece, an L or T for a CROSS, 5 for a WILD ORB.', 'Swap two specials into each other for a bigger blast, and bonus moves.'] },
  { t: 'FREE SPINS', pic: 'free', s: ['3 or more scatter reels win free spins. So do ' + CFG.chainFreeAt + '+ cascades in one move, 5 in a row on a line, and two WILD ORBS swapped together.', 'Free spins play by themselves and drop specials on the board.'] },
  { t: 'THE TREASURE', pic: 'treasure', s: ['Every special you make fills the treasure meter under the SPIN button.', 'When it fills, lightning turns pieces into specials and you get free spins.'] },
  { t: 'KEEP SPINNING', pic: 'meter', s: ['Match points fill the spin meter under your score. Each time it fills: +1 SPIN.', 'Out of spins and moves? Game over. Unused moves are lost when you spin again.'] },
  { t: 'UNLOCK MORE', pic: 'unlock', s: ['High scores unlock the next table, new tunes and the pixel art, one unlock each round.', 'Every table also has its own twist, shown before you play it. Good luck!'] },
];
function tutOpen(from) { S.tut = { k: 0, from, t0: S.now }; if (from === 'game') { S.overlay = 'tutorial'; S.sel = -1; } else S.screen = 'tutorial'; sfx('pop', 0.5); }
function tutClose() {
  const from = S.tut ? S.tut.from : 'title'; S.tut = null; SAVE.tutorial = true; saveNow();
  if (from === 'game') S.overlay = null;
  else if (from === 'intro') startCount();
  else S.screen = 'title';
}
/** Wraps a sentence into lines no wider than maxW at this size and weight. */
function wrapLines(str, size, maxW, opts = {}) {
  ctx.font = fontOf(size, opts); const out = []; let line = '';
  for (const w of str.split(' ')) { const t2 = line ? line + ' ' + w : w; if (ctx.measureText(t2).width > maxW && line) { out.push(line); line = w; } else line = t2; }
  if (line) out.push(line); return out;
}
function drawTutorial() {
  const u = L.u, T = S.tut; if (!T) return;
  const step = TUT[T.k], x0 = L.W / 2 - 172 * u, w = 344 * u, y0 = Y(70), h = 640 * u, cxm = L.W / 2;
  ctx.fillStyle = 'rgba(4,2,14,0.82)'; ctx.fillRect(0, 0, L.W, L.H);
  panel(ctx, x0, y0, w, h, 18 * u, ['#1e2a66', '#0a0f2c']);
  stTag(ctx, 'HOW TO PLAY · ' + (T.k + 1) + ' / ' + TUT.length, cxm, y0 + 4 * u, 9 * u, { align: 'center', ang: -0.04, bg: UI_WHITE, color: UI_INK });
  fitText(ctx, step.t, cxm, y0 + 38 * u, 17 * u, w - 36 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, strokeW: 3.5 * u });
  // the picture
  const px = x0 + 22 * u, py = y0 + 62 * u, pw = w - 44 * u, ph = 250 * u;
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; stSlant(ctx, px, py, pw, ph, 6 * u); ctx.fill();
  ctx.save(); stSlant(ctx, px, py, pw, ph, 6 * u); ctx.clip(); tutPic(step.pic, px, py, pw, ph, S.now - T.t0); ctx.restore();
  // the words
  let ty = py + ph + 26 * u;
  step.s.forEach((sen, j) => {
    for (const ln of wrapLines(sen, 12 * u, w - 50 * u, { weight: j ? 600 : 800 })) { text(ctx, ln, cxm, ty, 12 * u, { weight: j ? 600 : 800, fill: j ? '#e8dcc0' : UI_WHITE }); ty += 17 * u; }
    ty += 9 * u;
  });
  // the dots and buttons
  const dy = y0 + h - 82 * u;
  TUT.forEach((_, j) => { ctx.beginPath(); ctx.arc(cxm + (j - (TUT.length - 1) / 2) * 13 * u, dy, (j === T.k ? 4.5 : 3) * u, 0, TAU); ctx.fillStyle = j === T.k ? THEME.main : 'rgba(255,255,255,0.35)'; ctx.fill(); });
  const last = T.k === TUT.length - 1, by = y0 + h - 46 * u;
  if (T.k > 0) button('tut:back', '‹ BACK', x0 + 18 * u, by - 15 * u, 78 * u, 30 * u);
  playPill('tut:next', last ? (T.from === 'intro' ? "LET'S PLAY" : 'DONE') : 'NEXT ›', '', x0 + w - 96 * u, by, 150 * u, 40 * u);
  if (!last) button('tut:skip', 'SKIP ›', x0 + w - 66 * u, y0 - 34 * u, 60 * u, 24 * u, false);
}
/** The little live pictures, drawn in the box (x, y, w, h); a is the time since the step opened. */
function tutPic(kind, x, y, w, h, a) {
  const u = L.u, cxm = x + w / 2, cym = y + h / 2, t = S.now, rs = 46 * u; // a reel tile's size
  const reelTile = (sym, rx, ry, n = rs, alpha = 1) => { ctx.globalAlpha = alpha; ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(rx - n / 2, ry - n * 0.75, n, n * 1.5); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = u; ctx.strokeRect(rx - n / 2, ry - n * 0.75, n, n * 1.5); ctx.drawImage(SPR.reel[sym], rx - n * 0.45, ry - n * 0.45, n * 0.9, n * 0.9); ctx.globalAlpha = 1; };
  const piece = (sym, px, py, n, sp = 0) => { const save = L.cs; L.cs = n; drawPiece({ s: sym, sp, id: sym }, px, py, 1, 1); L.cs = save; };
  const grid5 = (syms, ry0, hl) => syms.forEach((sym, k) => { const col = k % 5, row = (k / 5) | 0; reelTile(sym, cxm + (col - 2) * 54 * u, ry0 + row * 76 * u, rs, hl && !hl.includes(k) ? 0.35 : 1); });
  if (kind === 'machine') {
    // the reels on the left, the same reels with the match-3 board on top on the right
    const half = (ox, board) => { for (let k = 0; k < 15; k++) { const c = k % 5, r = (k / 5) | 0, sym = [0, 2, 5, 1, 3, 4, 7, 0, 6, 2, 1, 3, 8, 4, 0][k], n = 26 * u, rx = ox + (c - 2) * 28 * u, ry = y + 70 * u + r * 42 * u;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(rx - n / 2, ry - n * 0.75, n, n * 1.5); ctx.globalAlpha = board ? 0.35 : 1; ctx.drawImage(SPR.reel[sym], rx - n * 0.45, ry - n * 0.45, n * 0.9, n * 0.9); ctx.globalAlpha = 1;
      if (board) for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) piece((k * 3 + i * 5 + j * 2) % 7, rx - n / 4 + i * n / 2, ry - n / 2 + j * n / 2, n * 0.46); } };
    half(cxm - 78 * u, false); half(cxm + 78 * u, true);
    text(ctx, 'THE 15 REELS', cxm - 78 * u, y + h - 34 * u, 10 * u, { weight: 900, fill: '#ffe27a' });
    text(ctx, '+ THE BOARD ON TOP', cxm + 78 * u, y + h - 34 * u, 10 * u, { weight: 900, fill: '#ffe27a' });
  } else if (kind === 'spin') {
    const spinning = (a % 3) >= 1.8;
    for (let c = 0; c < 5; c++) { const sym = spinning ? STRIP[(Math.floor(t * 9) + c * 3) % STRIP.length] : [5, 7, 2, 6, 0][c]; reelTile(sym, cxm + (c - 2) * 54 * u, cym - 30 * u); if (!spinning && CFG.reelMoves[sym]) stTag(ctx, '+' + CFG.reelMoves[sym], cxm + (c - 2) * 54 * u, cym - 72 * u, 9 * u, { align: 'center', bg: '#2ad16a', color: UI_INK }); }
    ctx.save(); ctx.translate(cxm, cym + 72 * u); const k = 1 + 0.04 * Math.sin(t * 5); ctx.scale(k, k);
    candy(ctx, -70 * u, -20 * u, 140 * u, 40 * u, 20 * u, CANDY.green, false);
    text(ctx, 'SPIN', 0, -1 * u, 22 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, strokeW: 3.5 * u }); ctx.restore();
  } else if (kind === 'match') {
    const n = 40 * u, ph2 = (a % 3) / 3, swap = clamp((ph2 - 0.25) / 0.2, 0, 1), gone = ph2 > 0.6;
    const row = [2, 2, 4, 2, 5], x1 = cxm - 2 * 48 * u;
    row.forEach((sym, k) => {
      let px = x1 + k * 48 * u, sy = sym;
      if (k === 2) px += swap * 48 * u; if (k === 3) px -= swap * 48 * u;
      const match = gone && (k === 0 || k === 1 || k === 3);
      if (match) { const f = clamp((ph2 - 0.6) / 0.15, 0, 1); ctx.globalAlpha = 1 - f; piece(sy, px, cym - 20 * u, n * (1 + 0.4 * f)); ctx.globalAlpha = 1; }
      else piece(sy, px, cym - 20 * u, n);
    });
    if (ph2 < 0.45) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3 * u; const ax = x1 + 3 * 48 * u; ctx.beginPath(); ctx.moveTo(ax, cym + 20 * u); ctx.lineTo(ax - 48 * u, cym + 20 * u); ctx.stroke(); ctx.beginPath(); ctx.moveTo(ax - 48 * u, cym + 20 * u); ctx.lineTo(ax - 40 * u, cym + 14 * u); ctx.lineTo(ax - 40 * u, cym + 26 * u); ctx.fillStyle = '#ffe27a'; ctx.fill(); }
    if (gone) text(ctx, 'MATCH 3!', cxm, cym + 50 * u, 14 * u, { weight: 900, fill: '#ffe27a', stroke: UI_INK, strokeW: 3 * u });
  } else if (kind === 'respin') {
    const n = CFG.respinMeter, f = Math.floor((a * 2.2) % (n + 3)), full = f >= n;
    reelTile(full ? 7 : 1, cxm, cym - 14 * u, 80 * u);
    for (let j = 0; j < n; j++) { ctx.fillStyle = j < Math.min(f, n) ? THEME.main : UI_INK; ctx.fillRect(cxm - n * 9 * u / 2 + j * 9 * u, cym + 52 * u, 7 * u, 8 * u); }
    if (full) text(ctx, 'RE-SPIN!', cxm, cym - 86 * u, 16 * u, { weight: 900, fill: '#ffe27a', stroke: UI_INK, strokeW: 3 * u });
  } else if (kind === 'lines') {
    const syms = [3, 1, 0, 5, 2, 4, 3, 3, 6, 1, 0, 2, 7, 3, 5], ry0 = y + 50 * u;
    grid5(syms, ry0);
    const L5 = CFG.lines[0], pts = [[0, 1], [1, 1], [2, 1]].map(([c, r]) => [cxm + (c - 2) * 54 * u, ry0 + r * 76 * u]);
    ctx.strokeStyle = LINE_COLS[0]; ctx.lineWidth = 4 * u; ctx.beginPath(); pts.forEach(([px, py], j) => j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke();
    const p = 0.5 + 0.5 * Math.sin(t * 4); ctx.lineWidth = 2.5 * u; ctx.strokeStyle = `rgba(255,236,150,${0.4 + 0.5 * p})`; ctx.setLineDash([4 * u, 3 * u]);
    ctx.strokeRect(cxm + 54 * u * 1 - rs / 2, ry0 + 76 * u - rs * 0.75, rs, rs * 1.5); ctx.setLineDash([]);
    stTag(ctx, '3 IN A ROW!', cxm - 54 * u, ry0 + 76 * u + 42 * u, 9 * u, { align: 'center', bg: '#ffe27a', color: UI_INK });
    void L5;
  } else if (kind === 'lockwild') {
    reelTile(4, cxm - 62 * u, cym, 70 * u); padlock(cxm - 62 * u, cym - 70 * u, 14 * u);
    stTag(ctx, 'LOCKED', cxm - 62 * u, cym + 70 * u, 9 * u, { align: 'center', bg: '#ffd34a', color: UI_INK });
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 5); ctx.drawImage(SPR.aura, cxm + 62 * u - 60 * u, cym - 60 * u, 120 * u, 120 * u); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    reelTile(WILD, cxm + 62 * u, cym, 70 * u);
    stTag(ctx, 'WILD REEL', cxm + 62 * u, cym + 70 * u, 9 * u, { align: 'center', bg: '#ffb84a', color: UI_INK });
  } else if (kind === 'specials') {
    const n = 52 * u;
    [[POWER, 'POWER', 'MATCH 4'], [CROSS, 'CROSS', 'L OR T'], [ORB, 'WILD ORB', 'MATCH 5']].forEach(([sp, nm, how], k) => {
      const px = cxm + (k - 1) * 100 * u; piece(3, px, cym - 20 * u, n, sp);
      text(ctx, nm, px, cym + 30 * u, 11 * u, { weight: 900, fill: '#ffe27a' }); text(ctx, how, px, cym + 47 * u, 9 * u, { weight: 700, fill: '#e8dcc0' });
    });
  } else if (kind === 'free') {
    for (let c = 0; c < 3; c++) { const k = 1 + 0.06 * Math.sin(t * 6 + c); reelTile(SCATTER, cxm + (c - 1) * 70 * u, cym - 30 * u, 54 * u * k); }
    const label = ['3+ SCATTERS', CFG.chainFreeAt + '+ CASCADES', '5 IN A ROW', 'ORB + ORB'][Math.floor(a / 1.4) % 4];
    stTag(ctx, label + ' = FREE SPINS', cxm, cym + 62 * u, 11 * u, { align: 'center', bg: '#ff6ac8', color: UI_WHITE });
  } else if (kind === 'treasure') {
    const f = (a * 0.35) % 1.3, fill = Math.min(1, f);
    const bw = w - 60 * u, bx = cxm - bw / 2, byy = cym + 20 * u;
    ctx.drawImage(hugeSprite(WILD), cxm - 45 * u, cym - 95 * u, 90 * u, 90 * u);
    stSlant(ctx, bx, byy, bw, 18 * u, 4 * u); ctx.fillStyle = UI_INK; ctx.fill();
    stSlant(ctx, bx + 2 * u, byy + 2 * u, (bw - 4 * u) * fill, 14 * u, 3 * u); ctx.fillStyle = THEME.main; ctx.fill();
    text(ctx, THEME.jackpot || 'THE TREASURE', cxm, byy + 40 * u, 11 * u, { weight: 900, fill: '#ffe27a' });
    if (f >= 1) text(ctx, 'SPECIALS + FREE SPINS!', cxm, byy + 60 * u, 12 * u, { weight: 900, fill: UI_WHITE, stroke: UI_INK, strokeW: 3 * u });
  } else if (kind === 'meter') {
    const f = (a * 0.4) % 1.25, fill = Math.min(1, f), bw = w - 60 * u, bx = cxm - bw / 2, byy = cym;
    text(ctx, 'SPIN METER', cxm, byy - 22 * u, 11 * u, { weight: 900, fill: '#e8dcc0' });
    stSlant(ctx, bx, byy, bw, 18 * u, 4 * u); ctx.fillStyle = UI_INK; ctx.fill();
    stSlant(ctx, bx + 2 * u, byy + 2 * u, (bw - 4 * u) * fill, 14 * u, 3 * u); ctx.fillStyle = '#2ad16a'; ctx.fill();
    if (f >= 1) text(ctx, '+1 SPIN', cxm, byy + 48 * u, 22 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, strokeW: 3.5 * u });
  } else if (kind === 'unlock') {
    const ids = ['egypt', 'olympus', 'asgard'];
    ids.forEach((id, k) => { const spr = themeSprites(id), n = 64 * u, px = cxm + (k - 1) * 96 * u; ctx.globalAlpha = k === 0 ? 1 : 0.85; ctx.drawImage(k === 0 ? spr.huge : silhouette(spr.huge), px - n / 2, cym - 40 * u - n / 2, n, n); ctx.globalAlpha = 1; if (k) padlock(px, cym - 40 * u, 12 * u); });
    stTag(ctx, 'NEW TABLE', cxm - 96 * u, cym + 30 * u, 9 * u, { align: 'center', bg: '#ff8ae0', color: UI_INK });
    stTag(ctx, 'NEW TUNES', cxm, cym + 30 * u, 9 * u, { align: 'center', bg: '#ffe27a', color: UI_INK });
    stTag(ctx, 'PIXEL ART', cxm + 96 * u, cym + 30 * u, 9 * u, { align: 'center', bg: '#8affc0', color: UI_INK });
    text(ctx, 'ONE UNLOCK EACH ROUND', cxm, cym + 70 * u, 12 * u, { weight: 900, fill: UI_WHITE, stroke: UI_INK, strokeW: 3 * u });
  }
}
// ================================================================== the secret table rises (Atlantis)
// The first time the table screen shows Atlantis, the sea floods the screen and the lost city rises.
// In TEST MODE it plays once each time the page loads (so it can be watched again); otherwise once, ever.
const RISE_DUR = 5.4, RISE_CARD = 4.6;
let riseThisLoad = false;
function riseSeen() { return TEST_ALL_TABLES ? riseThisLoad : !!SAVE.seen.atlantisRose; }
function startRise() {
  S.rise = { t0: S.now }; riseThisLoad = true;
  const u = L.u; S.shake = Math.max(S.shake, 6 * u); sfx('lock', 0.7, 0.6); buzz([40, 60, 40, 60, 40]); MUSIC.duck(5);
  later(0.6, () => { S.shake = Math.max(S.shake, 9 * u); sfx('lock', 0.8, 0.5); });
  later(1.3, () => { sfx('special', 0.7, 0.7); buzz([30, 30, 30]); });
  later(2.4, () => {
    sfx('jackpot', 0.9); later(0.5, () => sfx('bigwin', 0.8)); buzz([80, 40, 80, 40, 300]);
    S.shake = Math.max(S.shake, 12 * u); S.hype = S.now + 3; coinShower(120);
    for (let k = 0; k < 6; k++) later(k * 0.12, () => sparkle(L.W * (0.15 + 0.14 * k), Y(300), k % 2 ? '#40f0e0' : '#ffe27a', 26));
  });
}
function finishRise() {
  if (!S.rise || S.now - S.rise.t0 < 2.6) return;
  if (S.now - S.rise.t0 < RISE_CARD) S.rise.t0 = S.now - RISE_CARD; // skip to the card surfacing
  SAVE.seen.atlantisRose = true; saveNow(); sfx('pop', 0.5);
}
function drawRise() {
  const u = L.u, a = S.now - S.rise.t0, cxm = L.W / 2, spr = themeSprites(SECRET_TABLE);
  if (a > RISE_DUR) { S.rise = null; SAVE.seen.atlantisRose = true; saveNow(); return; }
  const out = a > RISE_CARD ? 1 - clamp((a - RISE_CARD) / (RISE_DUR - RISE_CARD), 0, 1) : 1; // fades away as the card surfaces
  ctx.save(); ctx.globalAlpha = out;
  ctx.fillStyle = `rgba(1,6,16,${0.88 * clamp(a / 0.5, 0, 1)})`; ctx.fillRect(0, 0, L.W, L.H);
  // the sea floods up the screen
  const wy = L.H - ease(a / 1.6) * (L.H - Y(250));
  ctx.beginPath(); ctx.moveTo(0, L.H);
  for (let x = 0; x <= L.W; x += 6 * u) ctx.lineTo(x, wy + Math.sin(x / (30 * u) + a * 5) * 8 * u + Math.sin(x / (13 * u) - a * 7) * 3 * u);
  ctx.lineTo(L.W, L.H); ctx.closePath(); ctx.fillStyle = lin(ctx, 0, wy, 0, L.H, ['rgba(60,220,230,0.55)', 'rgba(8,70,110,0.75)', 'rgba(2,20,40,0.9)']); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 6; k++) { const x0 = L.W * (0.1 + k * 0.16) + Math.sin(a + k) * 10 * u; ctx.fillStyle = lin(ctx, 0, wy, 0, L.H, ['rgba(160,255,245,0.16)', 'rgba(160,255,245,0)']);
    ctx.beginPath(); ctx.moveTo(x0 - 10 * u, wy); ctx.lineTo(x0 + 10 * u, wy); ctx.lineTo(x0 + 40 * u, L.H); ctx.lineTo(x0 - 10 * u, L.H); ctx.closePath(); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  // bubbles rushing up
  for (let k = 0; k < 40; k++) {
    const sp = 120 + (k * 53) % 140, py = L.H + 20 * u - ((a * sp * u + k * 61 * u) % (L.H + 40 * u)), px = ((k * 0.618) % 1) * L.W + Math.sin(a * 3 + k) * 8 * u, r = (2 + (k % 5) * 1.6) * u;
    if (py < wy - 10 * u) continue;
    ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.lineWidth = Math.max(1, r * 0.3); ctx.strokeStyle = 'rgba(210,255,250,0.7)'; ctx.stroke();
  }
  // the trident rises out of the sea
  const ty = Y(300), ry = a < 1.1 ? L.H + 120 * u : lerp(L.H + 120 * u, ty, easeBack(clamp((a - 1.1) / 1.2, 0, 1)));
  if (a > 1.1) {
    titleRays(cxm, ry, 360 * u, 18, 0.08 * clamp((a - 1.6) / 0.6, 0, 1), a * 0.25);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = out * (0.5 + 0.2 * Math.sin(a * 5)); ctx.drawImage(SPR.aura, cxm - 140 * u, ry - 140 * u, 280 * u, 280 * u);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = out;
    const n = 170 * u * (1 + 0.04 * Math.sin(a * 3)); ctx.drawImage(spr.huge, cxm - n / 2, ry - n / 2, n, n);
  }
  // the words
  if (a > 1.9) text(ctx, '✦  A SECRET TABLE HAS RISEN  ✦', cxm, Y(150), 11 * u, { weight: 900, fill: '#c0fff4', stroke: '#02121e', strokeW: 3 * u });
  if (a > 2.4) {
    const k = easeBack(clamp((a - 2.4) / 0.4, 0, 1)) * (1 + 0.03 * Math.sin(a * 6));
    ctx.save(); ctx.translate(cxm, Y(450)); ctx.scale(k, k);
    text(ctx, 'ATLANTIS', 0, 0, 52 * u, { font: F_TITLE, fill: goldGrad(ctx, -26 * u, 26 * u), stroke: '#02202e', strokeW: 6 * u });
    text(ctx, 'THE LOST CITY', 0, 40 * u, 15 * u, { font: F_TITLE, fill: '#a0fff0', stroke: '#02202e', strokeW: 3 * u });
    ctx.restore();
    text(ctx, 'You conquered every table. The sea gives up its secret.', cxm, Y(520), 9.5 * u, { weight: 700, fill: '#e0fffa' });
  }
  if (a > 3.4 && a < RISE_CARD) text(ctx, 'TAP TO DIVE IN', cxm, Y(600), 13 * u, { font: F_TITLE, fill: `rgba(255,255,255,${0.6 + 0.4 * Math.sin(a * 5)})`, stroke: '#02202e', strokeW: 3 * u });
  ctx.restore();
  // while it plays, a tap anywhere skips ahead instead of pressing what's underneath
  S.buttons.length = 0; S.buttons.push({ id: 'rise', r: [0, 0, L.W, L.H] });
}
// ================================================================== Gods' Favour (Mount Olympus)
const FAVOURS = {
  zeus: { name: 'ZEUS', title: 'THUNDERBOLTS', col: '#ffe23a', ring: ['#fff6a0', '#d8a010', '#6a4a00'], short: 'WILD REELS',
    lines: () => [CFG.zeusBolts + ' reels struck WILD', 'right where they win most'] },
  poseidon: { name: 'POSEIDON', title: 'THE TIDE', col: '#4ae0f0', ring: ['#c0fbff', '#1aa0c0', '#063a5a'], short: 'A TIDE',
    lines: () => ['The board floods with the', 'symbol the reels show most'] },
  athena: { name: 'ATHENA', title: 'WISDOM', col: '#d0a8ff', ring: ['#f4e4ff', '#9a6ae0', '#34145a'], short: '+' + CFG.athenaMoves + ' MOVES',
    lines: () => ['+' + CFG.athenaMoves + ' MOVES', 'for this spin'] },
};
/** A god's medallion: a coloured coin with a gold rim and the god's sign (bolt, trident, owl), drawn in code. */
function godIcon(god, x, y, r) {
  const F = FAVOURS[god], u = r / 30;
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = goldGrad(ctx, -r, r); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, TAU);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 0.9); g.addColorStop(0, F.ring[0]); g.addColorStop(0.45, F.ring[1]); g.addColorStop(1, F.ring[2]);
  ctx.fillStyle = g; ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (god === 'zeus') {
    ctx.beginPath(); ctx.moveTo(4 * u, -22 * u); ctx.lineTo(-11 * u, 3 * u); ctx.lineTo(-1 * u, 3 * u); ctx.lineTo(-6 * u, 22 * u); ctx.lineTo(12 * u, -5 * u); ctx.lineTo(2 * u, -5 * u); ctx.lineTo(9 * u, -22 * u); ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, -22 * u, 0, 22 * u, ['#ffffff', '#fff27a', '#ffb800']); ctx.fill(); ctx.lineWidth = 2.2 * u; ctx.strokeStyle = '#4a2a00'; ctx.stroke();
  } else if (god === 'poseidon') {
    ctx.strokeStyle = '#06283a'; ctx.fillStyle = '#f2fdff';
    const prong = (px, top) => { ctx.beginPath(); ctx.moveTo(px, -4 * u); ctx.lineTo(px, top + 5 * u); ctx.lineTo(px - 3.5 * u, top + 7 * u); ctx.lineTo(px, top); ctx.lineTo(px + 3.5 * u, top + 7 * u); ctx.lineTo(px, top + 5 * u); };
    ctx.lineWidth = 6 * u; ctx.strokeStyle = '#06283a';
    ctx.beginPath(); ctx.moveTo(0, 23 * u); ctx.lineTo(0, -4 * u); ctx.moveTo(-11 * u, -4 * u); ctx.quadraticCurveTo(0, 4 * u, 11 * u, -4 * u); ctx.stroke();
    [-11, 0, 11].forEach(px => { prong(px * u, px ? -18 * u : -23 * u); ctx.stroke(); });
    ctx.lineWidth = 3 * u; ctx.strokeStyle = '#f2fdff';
    ctx.beginPath(); ctx.moveTo(0, 23 * u); ctx.lineTo(0, -4 * u); ctx.moveTo(-11 * u, -4 * u); ctx.quadraticCurveTo(0, 4 * u, 11 * u, -4 * u); ctx.stroke();
    [-11, 0, 11].forEach(px => { prong(px * u, px ? -18 * u : -23 * u); ctx.stroke(); });
  } else { // Athena's owl
    ctx.fillStyle = '#5a3a2a'; ctx.strokeStyle = '#1a0a08'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(-14 * u, -12 * u); ctx.lineTo(-11 * u, -21 * u); ctx.lineTo(-5 * u, -15 * u); ctx.lineTo(5 * u, -15 * u); ctx.lineTo(11 * u, -21 * u); ctx.lineTo(14 * u, -12 * u);
    ctx.bezierCurveTo(19 * u, 4 * u, 12 * u, 21 * u, 0, 21 * u); ctx.bezierCurveTo(-12 * u, 21 * u, -19 * u, 4 * u, -14 * u, -12 * u); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c8a07a'; ctx.beginPath(); ctx.ellipse(0, 9 * u, 8 * u, 10 * u, 0, 0, TAU); ctx.fill();
    for (const ex of [-6.5, 6.5]) {
      ctx.beginPath(); ctx.arc(ex * u, -6 * u, 6.2 * u, 0, TAU); ctx.fillStyle = '#fff6d0'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(ex * u, -6 * u, 3.4 * u, 0, TAU); ctx.fillStyle = '#ffb020'; ctx.fill();
      ctx.beginPath(); ctx.arc(ex * u, -6 * u, 1.8 * u, 0, TAU); ctx.fillStyle = '#100800'; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(-2.5 * u, -1 * u); ctx.lineTo(2.5 * u, -1 * u); ctx.lineTo(0, 4 * u); ctx.closePath(); ctx.fillStyle = '#ffc040'; ctx.fill();
  }
  ctx.restore();
}
/** Before a spin on Mount Olympus: three god cards; tap one to spin with their blessing. */
function drawFavour() {
  const u = L.u, a = S.now - (S.favT0 || 0), cxm = L.W / 2;
  ctx.fillStyle = `rgba(4,2,20,${Math.min(0.92, a * 4)})`; ctx.fillRect(0, 0, L.W, L.H);
  titleRays(cxm, Y(70), 380 * u, 18, 0.05, S.now * 0.1);
  text(ctx, 'CHOOSE YOUR FAVOUR', cxm, Y(64), 25 * u, { font: F_TITLE, fill: goldGrad(ctx, Y(52), Y(76)), stroke: '#1a0a00', strokeW: 4 * u });
  text(ctx, 'A GOD OF OLYMPUS BLESSES THIS SPIN', cxm, Y(90), 9.5 * u, { weight: 900, fill: '#e8c87a' });
  const ids = CFG.favours, h = 132 * u, gap = 16 * u, w = 320 * u, x = cxm - w / 2;
  ids.forEach((god, i) => {
    const F = FAVOURS[god], y = Y(116) + i * (h + gap), at = a - 0.08 - i * 0.09;
    S.buttons.push({ id: 'god:' + god, r: [x, y, w, h] });
    if (at < 0) return;
    const k = easeBack(Math.min(1, at / 0.32)), slide = (1 - Math.min(1, at / 0.32)) * (i % 2 ? 1 : -1) * 120 * u;
    const pressed = S.pressed === 'god:' + god, sc = pressed ? 0.96 : 1;
    ctx.save(); ctx.translate(cxm + slide, y + h / 2); ctx.scale(sc * (0.9 + 0.1 * k), sc * (0.9 + 0.1 * k)); ctx.translate(-cxm, -y - h / 2);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.12 * Math.sin(S.now * 3 + i * 2);
    ctx.drawImage(SPR.aura, x - 20 * u, y - 20 * u, w + 40 * u, h + 40 * u); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    panel(ctx, x, y, w, h, 18 * u, [F.ring[2], '#0e0a2a'], F.ring[0]);
    ctx.save(); rrect(ctx, x, y, w, h, 18 * u); ctx.clip(); titleRays(x + 66 * u, y + h / 2, 140 * u, 12, 0.06, S.now * 0.25 + i); ctx.restore();
    godIcon(god, x + 66 * u, y + h / 2, 46 * u * (1 + 0.03 * Math.sin(S.now * 3 + i)));
    const tx = x + 208 * u;
    fitText(ctx, F.name, tx, y + 32 * u, 26 * u, 190 * u, { font: F_TITLE, fill: goldGrad(ctx, y + 20 * u, y + 44 * u), stroke: '#1a0a00', strokeW: 4 * u });
    text(ctx, F.title, tx, y + 56 * u, 11 * u, { weight: 900, fill: F.col, stroke: '#0a0418', strokeW: 2.5 * u });
    F.lines().forEach((ln, n) => text(ctx, ln, tx, y + 82 * u + n * 18 * u, n ? 10 * u : 11.5 * u, { weight: n ? 700 : 900, fill: n ? '#e8dcc0' : '#ffffff' }));
    if (S.lastGod === god) text(ctx, 'LAST PICK', x + 66 * u, y + h - 12 * u, 7.5 * u, { weight: 900, fill: '#e8c87a' });
    ctx.restore();
  });
  button('favourno', 'NOT YET', cxm - 60 * u, Y(116) + 3 * (h + gap) + 4 * u, 120 * u, 34 * u);
}
/** The blessing, right after the reels land: Zeus's bolts, Poseidon's wave, Athena's moves. */
function beginFavour(ph) {
  const u = L.u, F = FAVOURS[ph.god]; S.favFx = { god: ph.god, t0: S.now, ph };
  if (ph.god === 'zeus') {
    banner('ZEUS STRIKES!', ph.ks.length + ' REELS TURN WILD'); sfx('thunder', 0.35, 0.7); S.shake = Math.max(S.shake, 4 * u);
    ph.ks.forEach((k, n) => later(1.3 + n * 0.45, () => { // after the banner, so every strike is seen
      if (S.ph !== ph) return;
      const pts = [], x1 = reelCX(k), y1 = reelCY(k); let x = x1 + rand(-40, 40) * u, y = Y(0);
      for (let j = 0; j <= 9; j++) { const f = j / 9; pts.push([x + (x1 - x) * f + (j && j < 9 ? rand(-14, 14) * u : 0), y + (y1 - y) * f]); }
      S.bolts.push({ pts, t0: S.now });
      const rv = S.rv.slice(); rv[k] = ph.after[k]; S.rv = rv;
      sfx('zap', 0.9); later(0.05, () => sfx('wildconv', 0.6)); buzz([60, 30, 90]);
      S.shake = Math.max(S.shake, 10 * u); S.flash = S.now; S.reelFx[k] = S.now; S.hitFx[k] = S.now;
      sparkle(x1, y1, '#fff27a', 36); sparkle(x1, y1, '#ffffff', 18);
      floater('WILD!', x1, y1, '#ffe23a', 18, 1.3);
    }));
    ph.dur = 1.3 + ph.ks.length * 0.45 + 0.7;
  } else if (ph.god === 'poseidon') {
    banner('POSEIDON\'S TIDE', 'THE BOARD FLOODS WITH ' + THEME.symNames[ph.sym].toUpperCase());
    sfx('shuffle', 0.7, 0.7); later(0.2, () => sfx('scatter', 0.45, 0.8)); buzz([30, 40, 30]);
    const b = S.game.board, cells = []; for (let i = 0; i < N; i++) if (b.cells[i] && b.cells[i].s === ph.sym) cells.push(i);
    cells.forEach(i => later(0.25 + (cy(i) / H) * 0.8, () => { if (S.ph === ph) { sparkle(cellX(i), cellY(i), F.col, 5); S.tideHit[i] = S.now; } }));
    later(1.1, () => { if (S.ph === ph) floater(ph.count + ' ' + THEME.symNames[ph.sym].toUpperCase() + 'S!', L.W / 2, L.by + L.bh * 0.5, F.col, 20, 1.3); });
    ph.dur = 1.9;
  } else {
    banner('ATHENA\'S WISDOM', '+' + ph.moves + ' MOVES FOR THIS SPIN');
    sfx('bell', 0.6); buzz([20, 20, 40]);
    later(0.35, () => {
      if (S.ph !== ph) return;
      S.hud.moves += ph.moves; S.movesFx = S.now; sfx('charge', 0.6, 1.3); sfx('coin', 0.5, 1.2);
      floater('+' + ph.moves + ' MOVES!', L.W / 2 + 120 * u, Y(128), '#8affc0', 18, 1.4);
      sparkle(L.W / 2 + 132 * u, Y(118), F.col, 30); sparkle(L.W / 2 + 132 * u, Y(118), '#8affc0', 20);
    });
    ph.dur = 1.3;
  }
  // the god's medallion rises over the board while the blessing plays
  S.favShow = { god: ph.god, t0: S.now, dur: ph.dur };
}
/** Zeus's lightning (with a white flash) and the god's medallion over the board. */
function drawBolts() {
  const u = L.u;
  if (S.flash && S.now - S.flash < 0.18) { ctx.fillStyle = `rgba(255,255,240,${0.5 * (1 - (S.now - S.flash) / 0.18)})`; ctx.fillRect(0, 0, L.W, L.H); }
  S.bolts = S.bolts.filter(b => S.now - b.t0 < 0.5);
  for (const b of S.bolts) {
    const f = 1 - (S.now - b.t0) / 0.5, fl = 0.6 + 0.4 * Math.sin((S.now - b.t0) * 80);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    [[16, `rgba(255,220,80,${0.25 * f})`], [7, `rgba(255,240,150,${0.7 * f * fl})`], [2.5, `rgba(255,255,255,${f})`]].forEach(([wd, col]) => {
      ctx.beginPath(); b.pts.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.lineWidth = wd * u; ctx.strokeStyle = col; ctx.stroke();
    });
    ctx.restore();
  }
  const fs = S.favShow; if (!fs) return;
  const a = S.now - fs.t0; if (a > fs.dur) { S.favShow = null; return; }
  const k = a < 0.3 ? easeBack(a / 0.3) : a > fs.dur - 0.25 ? (fs.dur - a) / 0.25 : 1;
  const x = L.W / 2, y = L.by - 6 * u;
  ctx.save(); ctx.globalAlpha = clamp(k, 0, 1);
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(SPR.aura, x - 60 * u, y - 60 * u, 120 * u, 120 * u); ctx.globalCompositeOperation = 'source-over';
  godIcon(fs.god, x, y, 30 * u * Math.max(0.01, k));
  ctx.restore();
}
/** Poseidon's wave: a band of sea washing down the board; the tide's symbols glow as it passes. */
function drawTide() {
  const fx = S.favFx; if (!fx || fx.god !== 'poseidon') return;
  const u = L.u, a = S.now - fx.t0; if (a > 1.6) return;
  const wy = L.by - 60 * u + (L.bh + 120 * u) * clamp((a - 0.15) / 1.0, 0, 1);
  const g = ctx.createLinearGradient(0, wy - 70 * u, 0, wy + 20 * u);
  g.addColorStop(0, 'rgba(40,200,240,0)'); g.addColorStop(0.75, 'rgba(60,210,250,0.45)'); g.addColorStop(0.92, 'rgba(220,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L.bx, wy - 70 * u);
  for (let x = 0; x <= L.bw; x += 8 * u) ctx.lineTo(L.bx + x, wy + Math.sin(x / (22 * u) + a * 8) * 6 * u);
  ctx.lineTo(L.bx + L.bw, wy - 70 * u); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  for (const i in S.tideHit) {
    const t = S.now - S.tideHit[i]; if (t > 1.2) continue;
    ctx.globalAlpha = 0.7 * (1 - t / 1.2); ctx.drawImage(SPR.aura, cellX(+i) - L.cs * 0.7, cellY(+i) - L.cs * 0.7, L.cs * 1.4, L.cs * 1.4);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

/** The welcome screen when you start a game at a table: its WILD, what's special about it, and PLAY. */
function drawIntro() {
  const u = L.u, t = S.now, a = t - (S.introT0 || 0), T = THEME, I = T.intro, cxm = L.W / 2;
  ctx.drawImage(stLayer(T.id), 0, 0);
  titleRays(cxm, Y(190), 420 * u, 20, 0.05, t * 0.1);
  button('back', '‹ TABLES', 14 * u, Y(18), 84 * u, 30 * u);
  const k = a < 0.35 ? easeBack(a / 0.35) : 1, x = 20 * u, w = L.W - 40 * u, y = Y(62), h = 620 * u;
  ctx.save(); ctx.translate(cxm, y + h / 2); ctx.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k); ctx.translate(-cxm, -y - h / 2); ctx.globalAlpha = clamp(a / 0.25, 0, 1);
  panel(ctx, x, y, w, h, 22 * u, [T.card[0], T.card[2]]);
  ctx.fillStyle = T.main; stSlant(ctx, x - 12 * u, y + 38 * u, w * 0.96, 38 * u, -8 * u); ctx.fill();
  stTag(ctx, 'WELCOME TO', x + 16 * u, y + 24 * u, 9 * u, { ang: -0.05, bg: UI_WHITE, color: UI_INK });
  ctx.save(); ctx.translate(cxm, y + 56 * u); ctx.rotate(-0.04); fitText(ctx, T.table, 0, 0, 30 * u, w - 34 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, shade: UI_INK, strokeW: 4.5 * u }); ctx.restore();
  text(ctx, T.sub, cxm, y + 88 * u, 9 * u, { fill: 'rgba(255,255,255,0.8)', shadow: false, spacing: 0.8 * u });
  // the table's WILD, big, rays turning behind it
  const wy = y + 160 * u;
  ctx.fillStyle = T.main; ctx.beginPath(); ctx.arc(cxm, wy, 64 * u, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cxm, wy, 64 * u, 0, TAU); ctx.clip(); titleRays(cxm, wy, 160 * u, 14, 0.12, t * 0.3); ctx.restore();
  ctx.strokeStyle = UI_WHITE; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(cxm, wy, 64 * u, 0, TAU); ctx.stroke();
  const wn = 112 * u * (1 + 0.04 * Math.sin(t * 2.4)); ctx.drawImage(hugeSprite(WILD), cxm - wn / 2, wy - wn / 2, wn, wn);
  let ty = y + 246 * u;
  if (I) {
    stTag(ctx, 'TABLE TWIST', cxm, ty, 9 * u, { align: 'center', ang: -0.05, bg: T.main, color: T.on, drop: UI_WHITE });
    fitText(ctx, I.name, cxm, ty + 24 * u, 20 * u, w - 30 * u, { font: F_TITLE, fill: goldGrad(ctx, ty + 12 * u, ty + 36 * u), stroke: '#1a0a00', strokeW: 3.5 * u });
    drawTwistArt(I.art, cxm, ty + 92 * u, 84 * u, a);
    I.lines.forEach((ln, n) => text(ctx, ln, cxm, ty + 156 * u + n * 17 * u, 11.5 * u, { weight: n === I.lines.length - 1 ? 700 : 400, fill: n === I.lines.length - 1 ? T.main : UI_WHITE }));
    ty += 156 * u + I.lines.length * 17 * u + 8 * u;
  } else {
    stTag(ctx, 'HOW IT PLAYS', cxm, ty, 9 * u, { align: 'center', ang: -0.05, bg: T.main, color: T.on, drop: UI_WHITE });
    const how = ['SPIN to land the reels and pay the 10 lines.', 'Then swap symbols to match 3 or more.', 'Clear ' + CFG.respinMeter + ' in a reel and it RE-SPINS.', 'Match a reel\'s own symbol ' + CFG.lockCharge + '× and it LOCKS.', 'Big lines, big cascades, big jackpots!'];
    how.forEach((ln, n) => text(ctx, ln, cxm, ty + 30 * u + n * 19 * u, 12 * u, { weight: n === how.length - 1 ? 700 : 400, fill: n === how.length - 1 ? T.main : UI_WHITE }));
    ty += 30 * u + how.length * 19 * u;
    rrect(ctx, x + 40 * u, ty, w - 80 * u, 34 * u, 10 * u); ctx.fillStyle = 'rgba(255,138,224,0.12)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,138,224,0.5)'; ctx.lineWidth = 1 * u; ctx.stroke();
    fitText(ctx, T.soon || 'THIS TABLE\'S OWN TWIST IS COMING SOON!', cxm, ty + 17 * u, 9.5 * u, w - 96 * u, { weight: 900, fill: '#ffc0ee' });
    ty += 50 * u;
  }
  // the basics, in the table's own words
  ctx.fillStyle = 'rgba(246,198,74,0.3)'; ctx.fillRect(x + 40 * u, ty, w - 80 * u, 1 * u);
  const basics = [[WILD, 'Match ' + T.wildWord + ': its reel turns WILD'], [SCATTER, '3+ ' + T.scatterWord + ' reels: a FREE SPIN RUN']];
  basics.forEach(([sym, ln], n) => {
    const by = ty + 18 * u + n * 24 * u; ctx.drawImage(SPR.plain[sym], x + 34 * u, by - 10 * u, 20 * u, 20 * u);
    text(ctx, ln, x + 62 * u, by + 0.5 * u, 10 * u, { weight: 700, fill: '#e8dcc0', align: 'left' });
  });
  ctx.globalAlpha = 1; ctx.restore();
  playPill('introgo', "LET'S PLAY", '', cxm, y + h - 44 * u, 210 * u, 54 * u);
  text(ctx, 'TAP PAYS IN THE GAME FOR ALL THE RULES', cxm, y + h + 18 * u, 8.5 * u, { weight: 700, fill: '#c8b48a' });
  drawFx();
}
/** A little looping picture of a table's twist, for the welcome screen. */
function drawTwistArt(kind, x, y, n, a) {
  const u = L.u;
  if (kind === 'frozen') { // a reel freezes, its prize climbs and doubles, three cracks, then it shatters
    const cyc = 6, f = a % cyc, s = n, bx = x - s * 0.62, by = y - s * 0.62, bw = s * 1.24;
    ctx.fillStyle = lin(ctx, 0, by, 0, by + bw, [THEME.tile[0], THEME.tile[1], THEME.tile[0]]); ctx.fillRect(bx, by, bw, bw);
    ctx.lineWidth = 2 * u; ctx.strokeStyle = '#e8b440'; ctx.strokeRect(bx, by, bw, bw);
    if (f < 4.6) {
      ctx.drawImage(SPR.reel[3], bx, by, bw, bw);
      const steps = [1000, 1200, 1400, 2800, 3000, 3200, 6400], val = steps[Math.min(steps.length - 1, Math.floor(f / 0.55))];
      const cr = f < 3.3 ? 0 : f < 3.8 ? 1 : f < 4.3 ? 2 : 3;
      if ([3.3, 3.8, 4.3].some(tt => f > tt && f < tt + 0.03)) sfx('lock', 0.3, 1.9);
      drawFrozen(-1, bx, by, bw, bw, { ice: val, cracks: Math.min(cr, CFG.frostHits - 1) });
      S.twistBurst = false;
    } else {
      const of = f - 4.6;
      if (!S.twistBurst) { S.twistBurst = true; sparkle(x, y, '#dff6ff', 34); sparkle(x, y, '#6ac8ff', 20); sfx('bigwin', 0.25); }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(1 - of / 1.4, 0, 1); ctx.drawImage(SPR.aura, x - s, y - s, s * 2, s * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.drawImage(SPR.reel[3], bx, by, bw, bw);
      text(ctx, 'SHATTERED! +6,400', x, y - s * 0.2 - of * 10 * u, 14 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#06203a', strokeW: 3 * u });
    }
    return;
  }
  if (kind === 'tree') { // the tree grows as blossoms are cleared, blooms, and a storm of petals blows away
    const cyc = 6, f = a % cyc, grow = clamp(f / 3.6, 0, 1), storm = f > 3.6;
    if ([0.9, 1.8, 2.7, 3.6].some(tt => f > tt && f < tt + 0.03)) sfx('chime', 0.25, 1.5);
    blossomTree(x, y + n * 0.55, n * 1.15, storm ? 1 : grow, storm ? 0.6 + 0.3 * Math.sin(a * 6) : 0);
    if (storm) {
      if (!S.twistBurst) { S.twistBurst = true; sparkle(x, y, '#ffb8d0', 34); sparkle(x, y, '#ffffff', 16); sfx('bigwin', 0.25); }
      const sf = f - 3.6;
      for (let k = 0; k < 14; k++) { const px = x + (k - 7) * 9 * u + sf * 40 * u, py = y - n * 0.2 + Math.sin(sf * 4 + k) * 14 * u - sf * 10 * u, m = 9 * u; ctx.save(); ctx.translate(px, py); ctx.rotate(sf * 3 + k); ctx.globalAlpha = clamp(1 - sf / 2.4, 0, 1); ctx.drawImage(SPR.plain[CFG.bloomSym], -m / 2, -m / 2, m, m); ctx.restore(); }
      text(ctx, 'FULL BLOOM! PETAL STORM', x, y - n * 0.58, 12 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#3a0a20', strokeW: 3 * u });
    } else S.twistBurst = false;
    return;
  }
  if (kind === 'kraken') { // a tentacle grabs a reel, three smacks beat it back, then it lets go with a prize
    const cyc = 5.4, f = a % cyc, s = n, bx = x - s * 0.5, by = y - s * 0.62, bw = s, bh = s * 1.24;
    ctx.fillStyle = lin(ctx, 0, by, 0, by + bh, [THEME.tile[0], THEME.tile[1], THEME.tile[0]]); ctx.fillRect(bx, by, bw, bh);
    ctx.drawImage(SPR.reel[5], bx + bw * 0.1, by + bh * 0.18, bw * 0.8, bw * 0.8);
    ctx.lineWidth = 2 * u; ctx.strokeStyle = '#40f0e0'; ctx.strokeRect(bx, by, bw, bh);
    const hits = f < 1.6 ? 0 : f < 2.4 ? 1 : f < 3.2 ? 2 : 3, gone = f >= 3.6, grab = clamp(f / 0.5, 0, 1) * (gone ? clamp(1 - (f - 3.6) / 0.4, 0, 1) : 1);
    if (grab > 0) {
      const sway = Math.sin(a * 1.7) * 3 * u, ex = bx + bw * 0.22 + sway, ey = by + bh * (0.16 + 0.04 * hits), sx0 = bx + bw * 0.82, sy0 = by + bh + 6 * u;
      ctx.fillStyle = `rgba(14,0,34,${0.4 * grab})`; ctx.fillRect(bx, by, bw, bh);
      tentacle([sx0, sy0], [bx - bw * 0.3, by + bh * 0.9], [bx + bw * 1.25 + sway, by + bh * 0.3], [sx0 + (ex - sx0) * grab, sy0 + (ey - sy0) * grab], (16 - hits * 2) * u * grab, 3.5 * u);
      if (!gone) for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(x + (j - 1) * 10 * u, by + bh - 8 * u, 3.6 * u, 0, TAU); ctx.fillStyle = j < 3 - hits ? '#ff6ab0' : 'rgba(40,20,50,0.75)'; ctx.fill(); }
    }
    if ([1.6, 2.4, 3.2].some(tt => f > tt && f < tt + 0.03)) { sfx('lock', 0.3, 1.4); sparkle(x, y, '#ff8ac0', 10); }
    if (f < 1.5 && f > 0.2) text(ctx, 'GRIPPED! IT CAN\'T PAY', x, by - 10 * u, 11 * u, { font: F_UI, weight: 900, fill: '#ff8ac0', stroke: '#1a0020', strokeW: 3 * u });
    else if (f >= 1.6 && f < 3.6) text(ctx, 'SMACK! ' + hits + '/3', x, by - 10 * u, 11 * u, { font: F_UI, weight: 900, fill: '#ffb0d8', stroke: '#1a0020', strokeW: 3 * u });
    if (gone) {
      if (!S.twistBurst) { S.twistBurst = true; sparkle(x, y, '#40f0e0', 34); sparkle(x, y, '#ffffff', 16); sfx('bigwin', 0.25); }
      text(ctx, 'DRIVEN OFF! +1,500', x, by - 10 * u, 12 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#1a0020', strokeW: 3 * u });
    } else S.twistBurst = false;
    return;
  }
  if (kind === 'kings') { // four corner reels: a King lands on each in turn, then the Four Kings awaken
    const cyc = 5.6, f = a % cyc, s = n * 0.5, dx = n * 0.72, dy = n * 0.5, spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    const crowned = Math.min(4, Math.floor(f / 0.8)), wake = f > 3.4;
    if (wake) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp((f - 3.4) / 0.3, 0, 1) * 0.6; ctx.drawImage(SPR.aura, x - n, y - n, n * 2, n * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    spots.forEach(([sx, sy], i) => {
      const bx = x + sx * dx - s / 2, by = y + sy * dy - s / 2, on = i < crowned;
      ctx.fillStyle = lin(ctx, 0, by, 0, by + s, [THEME.tile[0], THEME.tile[1], THEME.tile[0]]); ctx.fillRect(bx, by, s, s);
      ctx.drawImage(SPR.reel[on ? CFG.kingSym : [0, 4, 1, 6][i]], bx, by, s, s);
      ctx.lineWidth = (on ? 3 : 1.5) * u; ctx.strokeStyle = on ? '#ffd040' : 'rgba(232,180,64,0.5)'; ctx.strokeRect(bx, by, s, s);
      if (on) crownIcon(bx + s / 2, by + 2 * u, 6 * u); else crownIcon(bx + s / 2, by + 2 * u, 5 * u, 0.3);
      if (wake) { ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(255,208,64,0.8)'; ctx.beginPath(); ctx.moveTo(bx + s / 2, by + s / 2); ctx.lineTo(x, y); ctx.stroke(); }
    });
    if ([0.8, 1.6, 2.4, 3.2].some(tt => f > tt && f < tt + 0.03)) sfx('lock', 0.3, 0.8);
    if (wake) {
      if (!S.twistBurst) { S.twistBurst = true; sparkle(x, y, '#ffd040', 34); sparkle(x, y, '#e8282a', 18); sfx('bigwin', 0.25); }
      crownIcon(x, y, 12 * u * (1 + 0.08 * Math.sin(a * 8)));
      text(ctx, 'FOUR KINGS AWAKEN! +8,888', x, y + 26 * u, 12 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#2a0a00', strokeW: 3 * u });
    } else S.twistBurst = false;
    return;
  }
  if (kind === 'favour') { // the three gods, each taking a turn in the spotlight with their blessing
    const ids = CFG.favours, on = Math.floor(a / 1.6) % 3, f = (a % 1.6) / 1.6;
    ids.forEach((god, i) => {
      const gx = x + (i - 1) * 96 * u, lit = i === on, k = lit ? 1 + 0.18 * Math.sin(Math.min(1, f * 4) * Math.PI / 2) : 0.82;
      if (lit) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(SPR.aura, gx - 60 * u, y - 70 * u, 120 * u, 120 * u); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      ctx.globalAlpha = lit ? 1 : 0.55; godIcon(god, gx, y - 12 * u, 30 * u * k); ctx.globalAlpha = 1;
      text(ctx, FAVOURS[god].name, gx, y + 30 * u, 10 * u, { font: F_TITLE, fill: lit ? '#ffe27a' : '#a898c0', stroke: '#1a0a00', strokeW: 2.5 * u });
      if (lit) text(ctx, FAVOURS[god].short, gx, y + 46 * u, 8.5 * u, { weight: 900, fill: FAVOURS[god].col });
    });
    return;
  }
  if (kind === 'sarcophagus') { // seals crack one by one, then it bursts open with a prize
    const cyc = 5.5, f = a % cyc, left = f < 1.4 ? 3 : f < 2.2 ? 2 : f < 3.0 ? 1 : 0, open = f >= 3.0, of = f - 3.0;
    const s = n, bx = x - s * 0.62, by = y - s * 0.62, bw = s * 1.24;
    ctx.fillStyle = lin(ctx, 0, by, 0, by + bw, [THEME.tile[0], THEME.tile[1], THEME.tile[0]]); ctx.fillRect(bx, by, bw, bw);
    ctx.lineWidth = 2 * u; ctx.strokeStyle = '#e8b440'; ctx.strokeRect(bx, by, bw, bw);
    if (!open) {
      const jig = [1.4, 2.2, 3.0].some(tt => f > tt - 0.25 && f < tt) ? Math.sin(a * 60) * 2.5 * u : 0;
      ctx.drawImage(SPR.reel[SCATTER], bx + jig, by, bw, bw);
      drawSealed(-1, bx + jig, by, bw, bw, left);
    } else {
      const k = 1 + 0.25 * Math.sin(Math.min(1, of / 0.4) * Math.PI);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(1 - of / 2, 0, 1); ctx.drawImage(SPR.aura, x - s, y - s, s * 2, s * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.drawImage(SPR.reel[SCATTER], x - bw * k / 2, y - bw * k / 2, bw * k, bw * k);
      if (of < 0.1 && !S.twistBurst) { S.twistBurst = true; sparkle(x, y, '#c070ff', 26); sparkle(x, y, '#ffd34a', 18); sfx('bigwin', 0.25); }
      text(ctx, ['+1,000', 'A POWER INSIDE!', '+1 SPIN!'][Math.floor(a / cyc) % 3], x, y - s * 0.2 - of * 12 * u, 16 * u, { font: F_UI, weight: 900, fill: '#ffe27a', stroke: '#2a0a00', strokeW: 3 * u });
    }
    if (!open) S.twistBurst = false;
  }
}
/** Pick a table: count in 3, 2, 1 over the blurred machine, then spin by itself (or carry on a saved game). */
/** A fresh game: the table's welcome card first (LET'S PLAY then counts in). */
function showIntro() { S.screen = 'intro'; S.introT0 = S.now; S.overlay = null; sfx('special', 0.5); buzz(15); }
function startCount() { S.screen = 'count'; S.count = { t0: S.now, n: 0 }; S.sel = -1; S.hint = null; }
function updateCount() {
  const c = S.count, t = S.now - c.t0, n = Math.floor(t) + 1;
  if (n > c.n && n <= COUNT_LEN) { c.n = n; sfx('dun' + Math.min(4, n), 0.55 + n * 0.1); buzz(20 + n * 10); S.shake = Math.max(S.shake, n * 2 * L.u); }
  if (t >= COUNT_LEN) {
    S.screen = 'game'; S.count = null; S.lastAct = S.now;
    const g = S.game;
    if (g.spins === 0 || (!g.canMove() && g.canSpin())) doSpin(true);
    else banner('WELCOME BACK', 'YOUR GAME IS WHERE YOU LEFT IT');
  }
}
function drawCount() {
  const u = L.u, t = S.now - S.count.t0, k = clamp(1 - t / COUNT_LEN, 0, 1);
  // a light blur over the machine that clears as the count nears zero (drawn small and stretched back: cheap on phones)
  const sw = Math.max(1, Math.round(cv.width / 3)), sh = Math.max(1, Math.round(cv.height / 3));
  if (!BLURC || BLURC.width !== sw || BLURC.height !== sh) { BLURC = document.createElement('canvas'); BLURC.width = sw; BLURC.height = sh; }
  const b = BLURC.getContext('2d'); b.clearRect(0, 0, sw, sh); b.filter = 'blur(' + (2 + 3 * k).toFixed(1) + 'px)'; b.drawImage(cv, 0, 0, sw, sh); b.filter = 'none';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = k; ctx.drawImage(BLURC, 0, 0, cv.width, cv.height);
  ctx.globalAlpha = 1; ctx.fillStyle = `rgba(6,3,20,${0.45 * k})`; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
  const n = COUNT_LEN - Math.floor(t), f = t % 1;
  if (n < 1) return;
  const cyp = Y(330), pop = f < 0.18 ? 1.8 - f / 0.18 * 0.8 : 1 - (f - 0.18) * 0.08, a = f > 0.8 ? (1 - f) / 0.2 : 1;
  // a ring bursting out with each number
  ctx.save(); ctx.globalAlpha = (1 - f) * 0.8; ctx.lineWidth = (6 - f * 5) * u; ctx.strokeStyle = THEME.main;
  ctx.beginPath(); ctx.arc(L.W / 2, cyp, (50 + f * 110) * u, 0, TAU); ctx.stroke(); ctx.restore();
  stTag(ctx, THEME.table, L.W / 2, Y(194), 11 * u, { align: 'center', ang: -0.06, bg: UI_WHITE, color: UI_INK });
  stBand(ctx, Y(226), 30 * u, Math.min(1, t / 0.25), THEME.main, -0.06);
  ctx.save(); ctx.translate(L.W / 2, Y(226)); ctx.rotate(-0.06); text(ctx, 'GET READY', 0, 0, 20 * u, { font: F_TITLE, fill: UI_WHITE, stroke: UI_INK, shade: UI_INK, strokeW: 3.5 * u, spacing: 3 * u }); ctx.restore();
  ctx.save(); ctx.globalAlpha = a; ctx.translate(L.W / 2, cyp); ctx.scale(pop, pop);
  text(ctx, String(n), 0, 0, 120 * u, { font: F_TITLE, fill: goldGrad(ctx, -60 * u, 60 * u), stroke: '#3a1400', strokeW: 8 * u });
  ctx.restore();
}

// ================================================================== actions
function syncHud() { const g = S.game; S.hud = { moves: g.movesLeft, spins: g.spinsLeft, meter: g.meter / g.meterTarget }; S.jp = { val: g.jackpot, target: g.jackpotTarget }; }
/** Forget everything being shown (animations, effects, popups): used for a new game or a change of table. */
function clearShow() {
  S.ph = null; S.queue = []; S.sel = -1; S.hint = null; S.lastAct = S.now;
  S.particles = []; S.fx = []; S.floaters = []; S.timers = []; S.spinA = []; S.winShow = null; S.confirm = null; S.overlay = null;
  S.splash = null; S.big = null; S.bigThen = null; S.flyers = []; S.jpShow = null; S.moveRespins = 0; S.lastMove = null; S.lastSpin = null; S.run = null; S.runGifts = 0; S.runGiftCells = []; S.sun = null;
  S.banner = null; S.chainText = null; S.build = null; S.bolts = []; S.tideHit = {}; S.favFx = null; S.favShow = null; MUSIC.setMode('normal');
}
function newGame(seed, test) {
  clearShow();
  S.game = new Game(seed, THEME.id); S.disp = 0; S.scoreShown = 0;
  if (test) Object.assign(S.game, test); // tests: e.g. { spinsLeft: 99, movesLeft: 999 }
  S.rv = S.game.reelsSnapshot(); S.meterShown.fill(0); syncHud(); S.meterDisp = 0;
  saveGame();
  coinShower(40); sfx('special', 0.5);
}
/** Load the current table's game in progress (or start a fresh one). */
function loadGame() {
  clearShow();
  S.game = Game.load(SAVE.game[THEME.id]) || new Game(undefined, THEME.id);
  if (S.game.over) S.game = new Game(undefined, THEME.id);
  S.game.table = THEME.id;
  S.rv = S.game.reelsSnapshot(); syncHud(); S.meterDisp = S.hud.meter; S.disp = S.scoreShown = S.game.score; S.meterShown.fill(0);
}
/** Move to another table: its symbols, scenery and music, and its own game in progress. */
function setTheme(id) {
  if (!THEMES[id]) id = 'egypt';
  if (THEME.id !== id) {
    if (S.game) saveGame();
    THEME = THEMES[id];
    for (const k in HUGE) delete HUGE[k];
    build(); loadGame();
  }
  SAVE.table = id; saveNow(); MUSIC.setTheme(tuneFor(id));
}
/** The game in progress is kept in the save so leaving the app (or reloading) picks up where you were. */
function saveGame() {
  const g = S.game;
  if (g.over) { recordBest(); delete SAVE.game[THEME.id]; } else SAVE.game[THEME.id] = g.toSave();
  saveNow();
}
/** Puts the game's score and biggest win into the machine's records (once per game). */
function recordBest() {
  const g = S.game, id = THEME.id;
  if (g.rec) return g.rec;
  const prevBest = SAVE.bests[id] || 0, newBest = g.score > prevBest;
  if (newBest) SAVE.bests[id] = g.score;
  SAVE.biggest[id] = Math.max(SAVE.biggest[id] || 0, g.biggestWin);
  saveNow();
  return (g.rec = { prevBest, newBest });
}
/** A move (or spin) has finished playing: catch the HUD up, celebrate bonuses, save, and nag about what's next. */
function settled() {
  const r = S.lastMove || S.lastSpin; S.lastMove = null; S.lastSpin = null; S.moveRespins = 0;
  saveGame();
  S.run = null; S.runGifts = 0;
  if (r && (r.frenzy || r.winTier || r.run)) { startBigWin(r, () => afterSettle(r)); return; }
  afterSettle(r);
}
function afterSettle(r) {
  const g = S.game;
  if (r && r.run) { // the free spin run is over: the reels fade back and the specials it dropped light up on the board
    S.spinA.forEach(a => { if (a && a.hold) a.hold = S.now; });
    later(0.3, () => { S.runGiftCells.forEach(c => sparkle(cellX(c.i), cellY(c.i), '#ff9ad0', 16)); if (S.runGiftCells.length) sfx('special', 0.6, 1.2); S.runGiftCells = []; });
  }
  S.jp = { val: g.jackpot, target: g.jackpotTarget };
  if (r && r.ok) {
    if (r.bonusMoves > 0) { S.movesFx = S.now; floater('+' + r.bonusMoves + (r.bonusMoves > 1 ? ' MOVES' : ' MOVE'), L.W / 2 + 132 * L.u, Y(128), '#8affc0', 12, 1.0); sfx('charge', 0.5, 1.3); }
    if (r.spinsEarned > 0) {
      S.hud.meter = 1; S.meterFx = S.now;
      later(0.45, () => {
        S.hud.spins = g.spinsLeft; S.hud.meter = g.meter / g.meterTarget; S.meterDisp = 0; S.spinsFx = S.now;
        floater('+' + r.spinsEarned + ' SPIN' + (r.spinsEarned > 1 ? 'S' : '') + '!', L.W / 2, L.by + L.bh * 0.42, '#ffe27a', 30, 1.6);
        sparkle(L.W / 2 - 128 * L.u, Y(80), '#ffd34a', 30); sfx('bigwin', 0.5); buzz([30, 30, 60]); coinShower(30);
      });
    }
  }
  const spinsKept = S.hud.spins;
  syncHud(); if (r && r.spinsEarned > 0) { S.hud.spins = spinsKept; S.hud.meter = 1; }
  saveGame();
  if (g.over) {
    S.hint = null;
    later(r && r.spinsEarned ? 1.2 : 0.7, () => {
      if (S.game !== g || S.overlay === 'over') return;
      banner('OUT OF SPINS', 'THE GODS HAVE SPOKEN');
      sfx('lock', 0.6); buzz([60, 40, 120]);
      later(1.3, () => { if (S.game === g) showGameOver(); });
    });
  } else if (g.stuck) { banner('NO MOVES LEFT', 'SPIN FOR A FRESH BOARD'); sfx('bad', 0.5); buzz(30); }
  else if (r && r.ok && g.movesLeft === 0) { banner('OUT OF MOVES', 'SPIN FOR MORE'); sfx('bad', 0.4); }
  else if (r && r.ok && g.movesLeft <= 3) sfx('tick', 0.5, 0.7);
}
function showGameOver() {
  const g = S.game, rec = recordBest(), { prevBest, newBest } = rec;
  // one unlock per round, the next table first (game.js: nextUnlock); worked out once per game
  if (!('unlock' in rec)) { rec.unlock = nextUnlock(THEME.id, SAVE, custItems); grantUnlock(SAVE, rec.unlock); saveNow(); }
  const nu = rec.unlock, unlocked = nu && nu.kind === 'table' ? [nu.id] : [], extra = nu && nu.kind === 'cust' ? nu : null;
  S.overInfo = { score: g.score, best: Math.max(prevBest, g.score), prevBest, newBest, biggest: g.biggestWin, moves: g.moves, spins: g.spins, specials: g.specialsMade, chain: g.bestChain, unlocked, extra };
  S.overlay = 'over'; S.overT0 = S.now; S.sel = -1;
  saveGame();
  sfx('win', 0.6);
  if (newBest) later(1.6, () => { if (S.overlay !== 'over') return; sfx('bigwin', 0.8); buzz([50, 40, 50, 40, 200]); coinShower(140); S.hype = S.now + 3; S.shake = 8 * L.u; });
  if (extra) later(UNLOCK_AT, () => { // a new tune or the pixel art: a smaller fanfare
    if (S.overlay !== 'over') return;
    sfx('special', 0.8); later(0.3, () => sfx('bell', 0.7)); buzz([40, 30, 40, 30, 120]); coinShower(90); S.hype = S.now + 2;
  });
  if (unlocked.length) later(UNLOCK_AT, () => { // a whole new table opens: the biggest fanfare there is
    if (S.overlay !== 'over') return;
    sfx('jackpot', 0.9); later(0.5, () => sfx('bigwin', 0.8)); buzz([80, 40, 80, 40, 80, 40, 300]); MUSIC.duck(3);
    coinShower(220); S.hype = S.now + 4; S.shake = 12 * L.u;
    for (let k = 0; k < 6; k++) later(k * 0.15, () => sparkle(L.W * (0.15 + 0.14 * k), Y(80), k % 2 ? '#ff6ac8' : '#ffe27a', 30));
  });
}
const UNLOCK_AT = 2.4;
/** NEW UNLOCK: a table's new tune or its pixel art, over the game over panel. Tap it to open that table's CUSTOMIZE. */
function drawExtraUnlock(t, ex) {
  const a = t - UNLOCK_AT; if (a < 0) return;
  const u = L.u, T = THEMES[ex.table], cxm = L.W / 2, y = Y(14), h = 112 * u, w = 320 * u, x = cxm - w / 2;
  const k = a < 0.35 ? easeBack(a / 0.35) : 1 + 0.015 * Math.sin(S.now * 5);
  ctx.save(); ctx.translate(cxm, y + h / 2); ctx.scale(k, k); ctx.translate(-cxm, -y - h / 2);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 + 0.15 * Math.sin(S.now * 6);
  ctx.drawImage(SPR.aura, x - 24 * u, y - 24 * u, w + 48 * u, h + 48 * u); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  panel(ctx, x, y, w, h, 20 * u, [T.card[0], T.card[2]], '#ffe27a');
  const isTune = ex.what !== 'pixel', k2 = isTune ? +ex.what.slice(4) - 1 : 0;
  const title = isTune ? MUSIC.name(tuneId(ex.table, k2)) : 'PIXEL ART', sub = isTune ? 'A NEW TUNE FOR ' + T.table : 'A NEW LOOK FOR ' + T.table;
  const ix = x + 52 * u, iy = y + h / 2, n = 70 * u * (1 + 0.05 * Math.sin(S.now * 4));
  if (isTune) { // a music note, drawn (not every font has the ♪ sign)
    ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = UI_INK; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.ellipse(ix - 8 * u, iy + 16 * u, 11 * u, 8 * u, -0.4, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillRect(ix + 1 * u, iy - 26 * u, 4 * u, 42 * u); ctx.strokeRect(ix + 1 * u, iy - 26 * u, 4 * u, 42 * u);
    ctx.beginPath(); ctx.moveTo(ix + 5 * u, iy - 26 * u); ctx.quadraticCurveTo(ix + 22 * u, iy - 16 * u, ix + 16 * u, iy - 2 * u); ctx.quadraticCurveTo(ix + 16 * u, iy - 14 * u, ix + 5 * u, iy - 16 * u); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else { const im = SYM_IMG.pixel[ex.table] && SYM_IMG.pixel[ex.table][WILD]; if (im && im.complete && im.naturalWidth) ctx.drawImage(im, ix - n / 2, iy - n / 2, n, n); }
  const tcx = x + 196 * u;
  text(ctx, '★ NEW UNLOCK! ★', tcx, y + 22 * u, 11 * u, { weight: 900, fill: '#ffe27a', stroke: '#2a1a00', strokeW: 3 * u });
  fitText(ctx, title, tcx, y + 50 * u, 19 * u, 210 * u, { font: F_TITLE, fill: goldGrad(ctx, y + 38 * u, y + 62 * u), stroke: '#1a0a00', strokeW: 4 * u });
  fitText(ctx, sub, tcx, y + 72 * u, 7.5 * u, 210 * u, { weight: 900, fill: '#e8c87a' });
  text(ctx, 'TAP TO PICK IT IN CUSTOMIZE ›', tcx, y + 93 * u, 9 * u, { weight: 900, fill: '#ffffff', stroke: '#1a0a00', strokeW: 2.5 * u });
  ctx.restore();
  S.buttons.push({ id: 'gocust:' + ex.table, r: [x, y, w, h] });
}
/** NEW TABLE UNLOCKED: a banner over the game over panel with the new table's wild symbol. Tap it to go to the tables. */
function drawUnlock(t) {
  const o = S.overInfo; if (o.extra) return drawExtraUnlock(t, o.extra);
  if (!o.unlocked || !o.unlocked.length) return;
  const a = t - UNLOCK_AT; if (a < 0) return;
  const u = L.u, id = o.unlocked[0], T = THEMES[id], spr = themeSprites(id), cxm = L.W / 2, y = Y(14), h = 128 * u, w = 320 * u, x = cxm - w / 2;
  const k = a < 0.35 ? easeBack(a / 0.35) : 1 + 0.02 * Math.sin(S.now * 5);
  ctx.save(); ctx.translate(cxm, y + h / 2); ctx.scale(k, k); ctx.translate(-cxm, -y - h / 2);
  titleRays(x + 58 * u, y + h / 2, 200 * u, 16, 0.1, S.now * 0.5);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(S.now * 6);
  ctx.drawImage(SPR.aura, x - 30 * u, y - 30 * u, w + 60 * u, h + 60 * u); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  panel(ctx, x, y, w, h, 20 * u, [T.card[0], T.card[2]], '#ffb8f0');
  const wn = 100 * u * (1 + 0.06 * Math.sin(S.now * 4)), tcx = x + 202 * u;
  if (id === SECRET_TABLE) { // only a dark shape and a hint: the reveal waits on the table screen
    ctx.drawImage(silhouette(spr.huge), x + 58 * u - wn / 2, y + h / 2 - wn / 2, wn, wn);
    text(ctx, '★ THE SEA IS STIRRING… ★', tcx, y + 24 * u, 11 * u, { weight: 900, fill: '#80fff0', stroke: '#02121e', strokeW: 3 * u });
    text(ctx, '? ? ?', tcx, y + 56 * u, 26 * u, { font: F_TITLE, fill: goldGrad(ctx, y + 44 * u, y + 68 * u), stroke: '#1a0a00', strokeW: 4 * u });
    text(ctx, 'EVERY TABLE CONQUERED', tcx, y + 80 * u, 7.5 * u, { weight: 900, fill: '#e8c87a' });
    text(ctx, 'TAP TO SEE WHAT RISES ›', tcx, y + 104 * u, 10 * u, { weight: 900, fill: '#ffffff', stroke: '#1a0a00', strokeW: 2.5 * u });
    ctx.restore(); S.buttons.push({ id: 'tables', r: [x, y, w, h] }); return;
  }
  ctx.drawImage(spr.huge, x + 58 * u - wn / 2, y + h / 2 - wn / 2, wn, wn);
  text(ctx, '★ NEW TABLE UNLOCKED! ★', tcx, y + 24 * u, 11 * u, { weight: 900, fill: '#ff8ae0', stroke: '#2a0a20', strokeW: 3 * u });
  fitText(ctx, T.table, tcx, y + 56 * u, 21 * u, 220 * u, { font: F_TITLE, fill: goldGrad(ctx, y + 44 * u, y + 68 * u), stroke: '#1a0a00', strokeW: 4 * u });
  text(ctx, T.sub, tcx, y + 80 * u, 7.5 * u, { weight: 900, fill: '#e8c87a' });
  text(ctx, 'TAP TO GO THERE ›', tcx, y + 104 * u, 10 * u, { weight: 900, fill: '#ffffff', stroke: '#1a0a00', strokeW: 2.5 * u });
  ctx.restore();
  S.buttons.push({ id: 'tables', r: [x, y, w, h] });
}
function trySwap(a, b) {
  if (busy() || S.overlay || a < 0 || b < 0 || !S.game.board.swappable(a, b)) return false;
  const g = S.game;
  if (!g.canMove()) { S.sel = -1; S.promptFx = S.now; sfx('bad', 0.4); buzz(15); return false; }
  const r = g.move(a, b);
  S.sel = -1; S.hint = null; S.lastAct = S.now; S.confirm = null;
  if (!r.phases.length) return false;
  if (!r.ok) buzz(8);
  else { S.lastMove = r; S.hud.moves = g.movesLeft - r.bonusMoves; S.hud.meter = r.spinsEarned ? 1 : g.meter / g.meterTarget; }
  S.queue = r.phases.slice(1); startPhase(r.phases[0]);
  if (r.ok) g.board.reels.forEach((x, k) => { if (x.ice > 0) { S.iceGrowFx[k] = S.now; floater('+' + CFG.frostPerMove, reelCX(k) + L.cs * 0.6, reelY(k) + REEL_H * L.cs - 22 * L.u, '#bfe8ff', 9, 0.8); } });
  if (r.chain >= 4) { coinShower(30 + r.chain * 10); }
  return r.ok;
}
/** The big SPIN button: every reel spins and the board is dealt fresh. Spinning with moves left asks first. */
function doSpin(force, god) {
  const g = S.game;
  if (busy() || S.overlay) return false;
  if (!g.canSpin()) { S.promptFx = S.now; sfx('bad', 0.4); return false; }
  if (!force && g.canMove() && !(S.confirm && S.confirm.id === 'spin')) { S.confirm = { id: 'spin', t0: S.now }; sfx('tease', 0.3); buzz(10); return false; }
  S.confirm = null;
  if (g.needsFavour() && !FAVOURS[god]) { S.overlay = 'favour'; S.favT0 = S.now; S.sel = -1; S.hint = null; sfx('special', 0.5); buzz(15); return false; } // Mount Olympus: pick a god first
  const r = g.spin(god);
  S.sel = -1; S.hint = null; S.lastAct = S.now; S.winShow = null; S.lastMove = null;
  syncHud(); S.hud.moves = r.phases[0].moves.base; S.movesFx = S.now;
  S.lastSpin = r;
  S.queue = r.phases.slice(1); startPhase(r.phases[0]);
  saveGame();
  return true;
}

// ================================================================== input
function pt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * L.dpr, (e.clientY - r.top) * L.dpr]; }
const hitButton = (x, y) => S.buttons.find(b => x >= b.r[0] && y >= b.r[1] && x <= b.r[0] + b.r[2] && y <= b.r[1] + b.r[3]);
function onDown(x, y) {
  audioUnlock();
  const b = hitButton(x, y);
  if (b) { S.pressed = b.id; return; }
  if (S.overlay || S.screen !== 'game') return;
  const i = cellAt(x, y);
  if (i >= 0 && S.view === 'reels') { S.promptFx = S.now; return; } // reel view: look, don't touch (BOARD to play)
  if (i >= 0 && !busy()) S.drag = { i, x, y };
}
function onMove(x, y) {
  const d = S.drag; if (!d) return;
  const dx = x - d.x, dy = y - d.y;
  if (Math.hypot(dx, dy) < L.cs * 0.4) return;
  const tx = cx(d.i) + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0), ty = cy(d.i) + (Math.abs(dx) > Math.abs(dy) ? 0 : Math.sign(dy));
  S.drag = null;
  trySwap(d.i, at(tx, ty));
}
function onUp(x, y) {
  if (S.pressed) {
    const b = hitButton(x, y), id = S.pressed; S.pressed = null;
    if (b && b.id === id) pressButton(id);
    return;
  }
  const d = S.drag; S.drag = null;
  if (!d) return;
  // a tap without a swipe: select, then tap a neighbour to swap
  if (S.sel >= 0 && adjacent(S.sel, d.i)) { trySwap(S.sel, d.i); return; }
  S.sel = S.sel === d.i ? -1 : d.i;
  if (S.sel >= 0) sfx('land', 0.4, 1.5);
}
function pressButton(id) {
  if (id === 'play') { S.screen = 'tables'; sfx('special', 0.5); buzz(15); }
  else if (id === 'rise') finishRise();
  else if (id.startsWith('cust:')) {
    const tid = id.slice(5); if (!tableOpen(tid)) return;
    S.cust = tid; S.custView = tuneIndex(tid); SAVE.custSeen = SAVE.custSeen || {}; SAVE.custSeen[tid] = custCount(tid); saveNow();
    MUSIC.setTheme(tuneFor(tid)); sfx('pop', 0.5); buzz(15);
  }
  else if (id.startsWith('style:')) {
    const tid = S.cust, v = id.slice(6); if (!tid) return;
    if ((v === '3d' && !ART_3D.includes(tid)) || (v === 'pixel' && !pixelOpen(tid))) { sfx('bad', 0.4); buzz([30, 30]); return; }
    if (artStyle(tid) === v) return;
    SAVE.style = SAVE.style || {}; SAVE.style[tid] = v; saveNow(); redrawArt(); sfx('lever', 0.5); buzz(20);
  }
  else if (id.startsWith('tune:')) {
    const tid = S.cust; if (!tid) return;
    const k = ((S.custView || 0) + Number(id.slice(5)) + 3) % 3; S.custView = k;
    if (!tuneOpen(tid, k)) { sfx('bad', 0.3); return; } // a locked tune: shown, but not picked or played
    SAVE.tune = SAVE.tune || {}; if (k) SAVE.tune[tid] = k; else delete SAVE.tune[tid];
    saveNow(); MUSIC.setTheme(tuneId(tid, k)); sfx('pop', 0.4);
  }
  else if (id === 'custdone') { S.cust = null; MUSIC.setTheme(tuneFor(THEME.id)); sfx('pop', 0.5); }
  else if (id === 'introgo') { sfx('lever', 0.5); buzz(25); if (!SAVE.tutorial) tutOpen('intro'); else startCount(); } // the first game: HOW TO PLAY first
  else if (id === 'howto') tutOpen('title');
  else if (id === 'help') { if (!busy()) tutOpen('game'); }
  else if (id === 'tut:next') { if (S.tut.k < TUT.length - 1) { S.tut.k++; S.tut.t0 = S.now; sfx('pop', 0.4, 1.1); } else tutClose(); }
  else if (id === 'tut:back') { if (S.tut.k > 0) { S.tut.k--; S.tut.t0 = S.now; sfx('pop', 0.4, 0.9); } }
  else if (id === 'tut:skip') tutClose();
  else if (id === 'back') { S.screen = S.screen === 'intro' ? 'tables' : 'title'; sfx('pop', 0.5); }
  else if (id.startsWith('table:')) {
    const tid = id.slice(6);
    if (!tableOpen(tid)) { S.lockShake = { id: tid, t0: S.now }; sfx('bad', 0.5); buzz([30, 30, 30]); return; }
    SAVE.seen[tid] = true; setTheme(tid);
    if (S.game.over) newGame();
    if (S.game.spins === 0) showIntro(); // a new game: explain the table first
    else { sfx('lever', 0.5); buzz(25); startCount(); }
  }
  else if (id.startsWith('gocust:')) { pressButton('tables'); pressButton('cust:' + id.slice(7)); }
  else if (id === 'tables') { if (S.overlay === 'over' || !busy()) { if (!S.game.over) saveGame(); S.overlay = null; S.confirm = null; S.screen = 'tables'; sfx('pop', 0.5); } }
  else if (id === 'spin') doSpin();
  else if (id.startsWith('god:')) { if (S.overlay === 'favour') { S.overlay = null; S.lastGod = id.slice(4); sfx('lever', 0.5); doSpin(true, id.slice(4)); } }
  else if (id === 'favourno') { S.overlay = null; sfx('pop', 0.4); }
  else if (id === 'again') { if (S.overlay === 'over') { newGame(); showIntro(); } }
  else if (id === 'pays') S.overlay = 'pays';
  else if (id === 'view:board' || id === 'view:reels') { const v = id.slice(5); if (S.view !== v) { S.view = v; S.sel = -1; S.hint = null; sfx('pop', 0.5, v === 'reels' ? 0.9 : 1.1); buzz(12); } }
  else if (id === 'closepays') S.overlay = null;
  else if (id === 'skipbig') { if (S.big && S.now - S.big.t0 > 0.8) endBigWin(); }
  else if (id === 'new') {
    if (busy()) return;
    const g = S.game, started = g.spins > 0 && !g.over;
    if (started && !(S.confirm && S.confirm.id === 'new')) { S.confirm = { id: 'new', t0: S.now }; sfx('tease', 0.3); return; }
    S.confirm = null; if (started) recordBest(); newGame(); showIntro();
  }
  else if (id === 'music') { SAVE.music = !SAVE.music; saveNow(); MUSIC.sync(); }
  else if (id === 'sound') { SAVE.sound = !SAVE.sound; saveNow(); if (SAVE.sound) sfx('pop', 0.5); }
  else if (id === 'vibe') { SAVE.vibe = !SAVE.vibe; saveNow(); buzz(30); }
}
cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture && cv.setPointerCapture(e.pointerId); const [x, y] = pt(e); onDown(x, y); });
cv.addEventListener('pointermove', e => { const [x, y] = pt(e); onMove(x, y); });
cv.addEventListener('pointerup', e => { const [x, y] = pt(e); onUp(x, y); });
cv.addEventListener('pointercancel', () => { S.drag = null; S.pressed = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());

// ================================================================== main loop
let last = 0;
function frame(ts) {
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
  last = ts;
  if (!(window.GODS && window.GODS.frozen)) update(dt);
  draw();
  requestAnimationFrame(frame);
}
THEME = THEMES[THEMES[SAVE.table] && tableOpen(SAVE.table) ? SAVE.table : 'egypt'];
MUSIC.setTheme(tuneFor(THEME.id));
loadGame();
S.screen = 'title';
window.addEventListener('resize', resize);
resize();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => build());
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; saveGame(); } });
window.addEventListener('pagehide', () => saveGame());
loadSymbolArt();
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.GODS = {
  S, L, CFG,
  get game() { return S.game; },
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  swipe(a, b) { const p = this.cellCenter(a), q = this.cellCenter(b); onDown(p.x, p.y); onMove(q.x, q.y); onUp(q.x, q.y); },
  cellCenter(i) { return { x: cellX(i), y: cellY(i) }; },
  tapButton(id) { const b = S.buttons.find(b => b.id === id); if (!b) return false; onDown(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); onUp(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); return true; },
  newGame(seed, test) { S.screen = 'game'; S.count = null; newGame(seed, test); },
  startCount, setTheme, busy, trySwap, doSpin, showGameOver, saveGame, SAVE,
  /** Set the reels by hand (rows of 5 symbols, top to bottom) for tests. */
  setReels(rows) { rows.flat().forEach((sym, k) => Object.assign(S.game.board.reels[k], { sym, meter: 0, charge: 0, locked: false, wild: false })); S.game.paid = {}; S.game.lastScatter = 0; S.rv = S.game.reelsSnapshot(); },
  frozen: false,
};
