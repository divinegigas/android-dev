'use strict';
// Kingsroad Academy: everything you see, plus input and the main loop.
// The layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).
// PC version: in a wide window the layout stands in a column PC_COL units wide in the middle of the window
// (L.offX from the left edge); art-pc.js paints the sides and has the PC-only parts.
// Skin: Classic Wood (warm maple and walnut board, turned boxwood and ebony pieces).

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const F_DISPLAY = '"Cinzel", "Times New Roman", serif';
const F_UI = '"Oswald", "Roboto Condensed", sans-serif';
const PAL = {
  gold: '#e3b55a', goldLight: '#fff0c2', goldDark: '#8a5a18', cream: '#f6e6c4',
  night: '#120a06', red: '#d8432f', green: '#7fbf6a',
};
// Classic Wood skin: the colours the board view reads (later skins swap this object)
const SKIN = {
  id: 'wood', name: 'Classic Wood',
  bgTop: '#2a1a10', bgBottom: '#0d0705',
  frame: ['#5a2c14', '#3a1a0a', '#24100a'],
  light: '#e8c792', lightGrain: '#c99d62',
  dark: '#9a6136', darkGrain: '#6e3e1e',
  inlay: '#d9a948',
  coord: 'rgba(255,226,170,0.7)',
  last: 'rgba(255,200,60,0.34)',
  select: 'rgba(255,214,90,0.55)',
  dot: 'rgba(40,20,8,0.32)',
  check: '#ff3a20',
  pieces: null, // set from PIECE_STYLES below
};

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SIDE_NAMES = ['WHITE', 'BLACK'];
const REASONS = { checkmate: 'Checkmate', stalemate: 'Stalemate', fifty: 'Fifty-move rule', repetition: 'Threefold repetition', material: 'Insufficient material',
  nomoves: 'No legal move left', perpetual: 'Perpetual check loses', sennichite: 'Same position four times',
  kingCaptured: 'The king is surrounded', escape: 'The king reached a corner', taflRepeat: 'Same position three times: defenders lose',
  fort: 'The king is safe in an edge fort', encircled: 'The defenders are encircled', nomoves: 'No legal move left' };
/** Hnefatafl endings that aren't an escape or a captured king: why the game ended, in plain words. */
function taflWhy(r) {
  const loser = r.winner === null ? '' : ['attackers', 'defenders'][1 - r.winner];
  return {
    fort: 'The king is on the edge, walled in by defenders that can never be captured. The attackers can\'t break in, so the defenders win.',
    encircled: 'The attackers have shut every defender inside a ring. The king can never reach the edge, so the attackers win.',
    nomoves: `The ${loser} have no legal move left, and a side that can't move loses.`,
    taflRepeat: 'The same position came up three times. The defenders may not stall forever, so they lose.',
  }[r.reason] || null;
}
/** Side names on the plates, the move list and the result, for the game on the board. */
const sideNames = () => L.vid === 'shogi' ? ['SENTE', 'GOTE'] : isTafl() ? ['ATTACKERS', 'DEFENDERS'] : SIDE_NAMES;
const isShogi = () => L.vid === 'shogi';
/** Hnefatafl, either size (11 x 11 'tafl' or 7 x 7 'brandubh'). */
const isTafl = () => L.vid === 'tafl' || L.vid === 'brandubh';

// ================================================================== state
const S = {
  screen: 'title',          // title | game
  session: null, slot: 'chess.pass',
  orient: 0,                // 0 = white at the bottom, 1 = black at the bottom
  flip: null,               // { t0, to } while the board turns around
  autoFlipAt: 0,
  sel: -1, targets: [],     // selected cell and its legal moves
  drag: null,               // { from, x, y, moved }
  anims: [], fades: [],     // sliding pieces and vanishing captured pieces
  promo: null,              // { moves, from, to } while the promotion picker is open
  over: null,               // the game-over show
  toast: null,              // { text, t0, color }
  shake: 0,
  fx: [],                   // particles
  now: 0,
  buttons: [], pressed: null,
  touch: { x: 0, y: 0, down: false },
  menuMsg: null,
};

// ================================================================== layout
const PC_COL = 400; // width of the middle column on a wide screen, in design units (the phone design is 360)
const L = { vid: 'chess', grid: null, W: 1, H: 1, fullW: 1, offX: 0, u: 1, dpr: 1, safeTop: 0, safeBottom: 0, sq: 1, frame: 1, bx: 0, by: 0, bw: 1, top: 0, plateTop: 0, plateBot: 0, ticker: 0, btnY: 0 };
let ART = null, BG = null;

function cssInset(name) { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0; }

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = document.body.clientWidth || window.innerWidth, h = document.body.clientHeight || window.innerHeight;
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  L.dpr = dpr; L.fullW = cv.width; L.H = cv.height;
  L.safeTop = cssInset('--sat') * dpr; L.safeBottom = cssInset('--sab') * dpr;
  const avail = L.H - L.safeTop - L.safeBottom;
  // a window wider than the column: everything below lays out in the column, offset by L.offX
  L.W = Math.min(L.fullW, Math.round(avail * PC_COL / 740)); L.offX = Math.round((L.fullW - L.W) / 2);
  L.u = Math.min(L.W / 360, avail / 740);
  const u = L.u;
  // the board: as wide as the screen allows (up to 352 units), frame around the squares
  const G = L.grid = VARIANTS[L.vid].grid;
  L.frame = Math.round(13 * u);
  L.sq = Math.floor((Math.min(L.W - 8 * u, 352 * u) - 2 * L.frame) / G.files);
  L.bw = L.sq * G.files + 2 * L.frame;
  // stack: top bar 46, plate 52, board, plate 52, ticker 30, buttons 58
  const stack = 46 * u + 52 * u + L.bw + 52 * u + 30 * u + 58 * u;
  const y0 = L.safeTop + Math.max(4 * u, (avail - stack) * 0.4);
  L.top = y0;
  L.plateTop = y0 + 46 * u;
  L.by = L.plateTop + 52 * u;
  L.bx = Math.round((L.W - L.bw) / 2);
  L.plateBot = L.by + L.bw;
  L.ticker = L.plateBot + 52 * u;
  L.btnY = L.ticker + 30 * u;
  ART = makeArt();
  BG = makeBackground();
  uiClearCache();
}

/** Lays the screen out for a game's board (chess 8 x 8, shogi 9 x 9) and redraws the art when it changes. */
function useVariant(id) { if (L.vid !== id) { L.vid = id; resize(); } }

// board cell <-> screen. The squares start at (bx + frame, by + frame).
function cellRect(c, orient = S.orient) {
  if (L.grid.kind === 'hex') { // hex chess: a square of side sq around the hexagon's centre
    const [x, y] = hexCellXY(L.grid, c, L.bw, L.sq, orient);
    return [L.bx + x - L.sq / 2, L.by + y - L.sq / 2, L.sq, L.sq];
  }
  const F = L.grid.files, R = L.grid.ranks;
  let x = c % F, y = Math.floor(c / F);
  if (orient) { x = F - 1 - x; y = R - 1 - y; }
  return [L.bx + L.frame + x * L.sq, L.by + L.frame + (R - 1 - y) * L.sq, L.sq, L.sq];
}
function cellCenter(c) { const r = cellRect(c); return [r[0] + r[2] / 2, r[1] + r[3] / 2]; }
/** Fills one cell with a colour: the square, or the hexagon on the hex board. */
function fillCell(c, cell, style) {
  const r = cellRect(cell); c.fillStyle = style;
  if (L.grid.kind === 'hex') { hexPath(c, r[0] + r[2] / 2, r[1] + r[3] / 2, L.sq / Math.sqrt(3)); c.fill(); }
  else c.fillRect(r[0], r[1], r[2], r[3]);
}
function cellAt(px, py) {
  if (L.grid.kind === 'hex') { // the nearest hexagon centre, if the point is inside that hexagon
    let best = -1, bd = Infinity;
    for (let c = 0; c < L.grid.size; c++) { const [x, y] = cellCenter(c), d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = c; } }
    return bd <= (L.sq * 0.58) ** 2 ? best : -1;
  }
  const x = Math.floor((px - L.bx - L.frame) / L.sq), yy = Math.floor((py - L.by - L.frame) / L.sq);
  const F = L.grid.files, R = L.grid.ranks;
  if (x < 0 || x >= F || yy < 0 || yy >= R) return -1;
  let fx = x, fy = R - 1 - yy;
  if (S.orient) { fx = F - 1 - fx; fy = R - 1 - fy; }
  return fy * F + fx;
}

// ================================================================== art: pieces
// Turned-wood pieces drawn as lathe profiles: [half-width, y] pairs from the foot up, in a 100 x 100 box.
const PROFILES = {
  p: { body: [[30, 93], [30, 87], [25, 84], [21, 82], [21, 79], [16, 76], [12, 68], [10, 58], [18, 55], [18, 51], [9, 49], [7, 48]], head: [50, 37, 13], grooves: [84, 79, 53] },
  r: { body: [[33, 93], [33, 87], [28, 84], [24, 82], [24, 78], [19, 75], [17, 60], [17, 46], [20, 42], [25, 38], [25, 13]],
    top: [[25, 13], [25, 9], [16, 9], [16, 16], [6, 16], [6, 9], [-6, 9], [-6, 16], [-16, 16], [-16, 9], [-25, 9], [-25, 13]], grooves: [84, 78, 42, 30] },
  b: { body: [[31, 93], [31, 87], [26, 84], [21, 82], [21, 79], [16, 76], [12, 64], [11, 56], [19, 53], [19, 49], [11, 47], [15, 42], [17, 34], [15, 26], [10, 19], [3, 15]], ball: [50, 11, 4.5], grooves: [84, 79, 51], slit: true },
  q: { body: [[32, 93], [32, 87], [27, 84], [22, 82], [22, 79], [17, 76], [13, 62], [11, 50], [19, 47], [19, 43], [12, 41], [16, 33], [22, 23]],
    top: [[22, 23], [24, 17], [16, 22], [11, 14], [5, 21], [0, 12], [-5, 21], [-11, 14], [-16, 22], [-24, 17], [-22, 23]],
    balls: [[74, 16, 3.6], [61, 13, 3.4], [50, 10, 3.8], [39, 13, 3.4], [26, 16, 3.6]], grooves: [84, 79, 45, 30] },
  k: { body: [[33, 93], [33, 87], [28, 84], [23, 82], [23, 79], [17, 76], [13, 60], [12, 47], [20, 44], [20, 40], [13, 38], [17, 30], [20, 22], [18, 18]],
    top: [[18, 18], [10, 15], [0, 14], [-10, 15], [-18, 18]], cross: true, grooves: [84, 79, 42, 25] },
  n: { base: [[31, 93], [31, 87], [26, 84], [22, 82], [22, 78]], grooves: [84, 80] },
};

function lathePath(x, prof, extraTop) {
  // right side from the foot up, across the top, then the left side back down
  const pts = prof.map(([w, y]) => [50 + w, y]);
  const top = extraTop ? extraTop.map(([w, y]) => [50 + w, y]) : [[50, prof[prof.length - 1][1]]];
  const left = prof.slice().reverse().map(([w, y]) => [50 - w, y]);
  const all = pts.concat(top).concat(left);
  x.beginPath();
  x.moveTo(all[0][0], all[0][1]);
  // smooth the side profiles a little, keep the top crisp
  const side = (list) => {
    for (let i = 1; i < list.length; i++) {
      const [px, py] = list[i - 1], [cx, cy] = list[i];
      if (i < list.length - 1) x.quadraticCurveTo(cx, cy, (cx + list[i + 1][0]) / 2, (cy + list[i + 1][1]) / 2);
      else x.lineTo(cx, cy);
    }
  };
  side(pts);
  top.forEach(p => x.lineTo(p[0], p[1]));
  x.lineTo(left[0][0], left[0][1]);
  side(left);
  x.closePath();
}

// Piece sets (COSMETICS.pieces in game.js). Each side: gradient `stops` (colours, or [position, colour] pairs for
// hard cartoon edges), outline `line`, `groove`, `shine`, optional `rim` (helps dark pieces on dark squares).
// Set-wide options: chunky (wider, rounder), eyes (cartoon eyes), veins (marble), vertical (chrome reflections
// run top to bottom), lineW (outline width), eye/nostril colours via `feature`.
const PIECE_STYLES = {
  wood: {
    white: { stops: ['#7a4a1f', '#d9ad6e', '#fbe9c4', '#f2d49e', '#c99254', '#6a3e18'], line: '#4a2a10', groove: 'rgba(110,60,20,0.55)', shine: 'rgba(255,255,240,0.55)', feature: '#2a160a' },
    black: { stops: ['#080302', '#3a2012', '#6b3d22', '#4c2a17', '#21110a', '#050201'], line: '#000000', groove: 'rgba(0,0,0,0.6)', shine: 'rgba(255,210,160,0.32)', rim: 'rgba(255,214,160,0.45)', feature: '#d8b88a' },
  },
  cartoony: {
    chunky: 1.13, eyes: true, lineW: 3.4, grooves: false,
    white: { stops: [[0, '#fff8e6'], [0.62, '#fff8e6'], [0.62, '#ffd98a'], [1, '#ffd98a']], line: '#3a1c4a', groove: 'rgba(58,28,74,0.4)', shine: 'rgba(255,255,255,0.7)', feature: '#3a1c4a' },
    black: { stops: [[0, '#6a4cc8'], [0.62, '#6a4cc8'], [0.62, '#46309a'], [1, '#46309a']], line: '#1c0e30', groove: 'rgba(20,8,40,0.5)', shine: 'rgba(200,180,255,0.6)', rim: 'rgba(255,255,255,0.55)', feature: '#ffffff' },
  },
  marble: {
    veins: true,
    white: { stops: ['#b8b2a8', '#ece8e0', '#fffefa', '#f4f1ea', '#d6d0c4', '#a49e92'], line: '#5a554c', groove: 'rgba(90,85,76,0.45)', shine: 'rgba(255,255,255,0.8)', vein: 'rgba(120,115,105,0.45)', feature: '#3a3630' },
    black: { stops: ['#050507', '#1e1e24', '#3c3c46', '#2a2a32', '#121216', '#020203'], line: '#000000', groove: 'rgba(0,0,0,0.6)', shine: 'rgba(220,230,255,0.45)', rim: 'rgba(210,220,240,0.45)', vein: 'rgba(200,190,160,0.35)', feature: '#d8d8e0' },
  },
  royal: {
    white: { stops: ['#7a4a08', '#e0a82a', '#fff1b0', '#f6cf5a', '#b77a12', '#5a3404'], line: '#5a3404', groove: 'rgba(120,70,0,0.55)', shine: 'rgba(255,255,230,0.75)', feature: '#4a2a04' },
    black: { stops: ['#0a0418', '#2a1450', '#4a2a80', '#321a60', '#180a30', '#06020e'], line: '#e3b55a', groove: 'rgba(227,181,90,0.7)', shine: 'rgba(220,200,255,0.35)', rim: 'rgba(255,214,120,0.6)', feature: '#f0c96a' },
  },
  cgi: {
    vertical: true, lineW: 1.2,
    white: { stops: [[0, '#ffffff'], [0.3, '#bfd6f2'], [0.46, '#5a6e8c'], [0.5, '#1e2638'], [0.56, '#c8b088'], [0.75, '#fff6e6'], [1, '#8a8a96']], line: '#2a3448', groove: 'rgba(30,40,60,0.5)', shine: 'rgba(255,255,255,0.9)', feature: '#1e2638' },
    black: { stops: [[0, '#ff8a9a'], [0.3, '#d01838'], [0.46, '#7a0018'], [0.5, '#30000a'], [0.56, '#a0102a'], [0.75, '#ff5a72'], [1, '#40000c']], line: '#200006', groove: 'rgba(40,0,10,0.6)', shine: 'rgba(255,230,235,0.8)', rim: 'rgba(255,200,210,0.5)', feature: '#ffe0e6' },
  },
};

SKIN.pieces = PIECE_STYLES.wood;

// ------------------------------------------------------------------ every piece style in every game's shapes
// Each style is designed for one game (PIECE_STYLES here, SHOGI_PIECE_STYLES, TAFL_PIECE_STYLES). To use it in the
// other games, its colours are read into a palette (a light side, a dark side, an ink) and re-cut for each game.
function toRgb(c) {
  if (c[0] === '#') { let h = c.slice(1); if (h.length === 3) h = h.split('').map(d => d + d).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  return c.match(/[\d.]+/g).slice(0, 3).map(Number); // 'r,g,b', rgb() or rgba()
}
const rgbHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mixC = (a, b, t) => { const A = toRgb(a), B = toRgb(b); return rgbHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lumC = c => { const [r, g, b] = toRgb(c); return 0.299 * r + 0.587 * g + 0.114 * b; };
const rgbaC = (c, a) => `rgba(${toRgb(c).map(Math.round).join(',')},${a})`;
const rgbList = c => toRgb(c).map(Math.round).join(',');
/** A style's colours as { light, dark, ink }: each side { hi, mid, deep, rim, line, feature }. */
function lookPalette(id) {
  const C = PIECE_STYLES[id], Sg = SHOGI_PIECE_STYLES[id], Tf = TAFL_PIECE_STYLES[id];
  if (C) {
    const side = q => {
      const cols = q.stops.map(v => Array.isArray(v) ? v[1] : v).sort((a, b) => lumC(b) - lumC(a)), n = cols.length;
      return { hi: cols[0], mid: cols[Math.floor(n / 3)], deep: cols[Math.floor(2 * n / 3)], rim: cols[n - 1], line: q.line, feature: q.feature };
    };
    return { light: side(C.white), dark: side(C.black), ink: C.white.feature };
  }
  if (Sg) {
    // shogi pieces are one colour; the other side is made from the ink (or the wood, if the ink is the light one)
    const face = { hi: Sg.face[0], mid: Sg.face[1], deep: Sg.face[2], rim: Sg.edge, line: Sg.line, feature: Sg.ink };
    const ramp = (b, feature) => ({ hi: mixC(b, '#ffffff', 0.22), mid: b, deep: mixC(b, '#000000', 0.35), rim: mixC(b, '#000000', 0.65), line: lumC(b) > 128 ? mixC(b, '#000000', 0.7) : '#000000', feature });
    if (lumC(Sg.face[1]) >= lumC(Sg.ink)) return { light: face, dark: ramp(mixC(Sg.ink, Sg.face[1], 0.22), Sg.face[0]), ink: Sg.ink, promo: Sg.promo };
    return { light: ramp(Sg.ink, Sg.face[2]), dark: face, ink: Sg.ink, promo: Sg.promo };
  }
  if (Tf) {
    const side = q => ({ hi: q.dome[0], mid: q.dome[1], deep: q.dome[2], rim: q.dome[3], line: rgbHex(toRgb(q.line)), feature: rgbHex(toRgb(q.mark)) });
    return { light: side(Tf.d), dark: side(Tf.A), ink: Tf.A.dome[2], helm: Tf.helm };
  }
  return null;
}
const LOOKS = { chess: {}, shogi: {}, tafl: {} };
/** A style as chess (and hex chess) pieces. */
function chessLook(id) {
  if (PIECE_STYLES[id]) return PIECE_STYLES[id];
  if (LOOKS.chess[id]) return LOOKS.chess[id];
  const P = lookPalette(id);
  if (!P) return PIECE_STYLES.wood;
  const side = (q, dark) => ({ stops: [q.rim, q.mid, q.hi, q.mid, q.deep, q.rim], line: q.line, groove: rgbaC(dark ? '#000000' : q.rim, 0.5),
    shine: dark ? rgbaC(q.hi, 0.45) : 'rgba(255,255,255,0.6)', rim: dark ? rgbaC(mixC(q.hi, '#ffffff', 0.4), 0.5) : undefined, feature: q.feature });
  return (LOOKS.chess[id] = { white: side(P.light, false), black: side(P.dark, true) });
}
/** A style as shogi pieces. */
function shogiLook(id) {
  if (SHOGI_PIECE_STYLES[id]) return SHOGI_PIECE_STYLES[id];
  if (LOOKS.shogi[id]) return LOOKS.shogi[id];
  const P = lookPalette(id);
  if (!P) return SHOGI_PIECE_STYLES.boxwood;
  const q = P.light;
  return (LOOKS.shogi[id] = { face: [q.hi, q.mid, q.deep], edge: q.rim, line: mixC(q.rim, '#000000', 0.4), ink: P.ink, promo: P.promo || '#c8102e' });
}
/** A style as Hnefatafl pieces: the dark side are the raiders, the light side the defenders. */
function taflLook(id) {
  if (TAFL_PIECE_STYLES[id]) return TAFL_PIECE_STYLES[id];
  if (LOOKS.tafl[id]) return LOOKS.tafl[id];
  const P = lookPalette(id);
  if (!P) return TAFL_PIECE_STYLES.glass;
  const side = q => ({ dome: [q.hi, q.mid, q.deep, q.rim], base: mixC(q.rim, '#000000', 0.4), line: rgbList(mixC(q.line, '#000000', 0.3)), mark: rgbList(q.feature) });
  return (LOOKS.tafl[id] = { A: side(P.dark), d: side(P.light), helm: P.helm || ['#fff3b0', '#f0b429', '#a86a00'] });
}
/** Any piece style id, or the game's free one. */
const pieceSetId = (id, vid) => (PIECE_SETS.some(p => p.id === id) ? id : PIECE_DEFAULT[vid] || 'wood');

const KNIGHT_PATH = 'M73 79 C76 62 72 46 63 37 C69 30 66 17 57 11 L55 3 L49 11 C38 12 26 22 18 37 C15 43 18 49 26 48 C33 47 38 45 45 44 C38 53 30 64 28 79 Z';

function drawPiece(x, type, side, style = SKIN.pieces) {
  const P = style[side ? 'black' : 'white'], prof = PROFILES[type];
  const fillGrad = () => {
    const g = style.vertical ? x.createLinearGradient(0, 4, 0, 96) : x.createLinearGradient(14, 0, 86, 0);
    P.stops.forEach((c, i) => Array.isArray(c) ? g.addColorStop(c[0], c[1]) : g.addColorStop(i / (P.stops.length - 1), c));
    return g;
  };
  if (style.chunky) { // wider and rounder, standing on the same foot line
    x.save(); x.translate(50, 93); x.scale(style.chunky, 1.02); x.translate(-50, -93);
  }
  // build the silhouette as one path list so fill, grain and outline share it
  const shapes = [];
  if (type === 'n') {
    shapes.push(xx => lathePath(xx, prof.base));
    shapes.push(xx => { xx.beginPath(); const p = new Path2D(KNIGHT_PATH); xx._p = p; });
  } else {
    shapes.push(xx => lathePath(xx, prof.body, prof.top));
    if (prof.head) shapes.push(xx => { xx.beginPath(); xx.arc(prof.head[0], prof.head[1], prof.head[2], 0, Math.PI * 2); });
    if (prof.ball) shapes.push(xx => { xx.beginPath(); xx.arc(prof.ball[0], prof.ball[1], prof.ball[2], 0, Math.PI * 2); });
    if (prof.balls) prof.balls.forEach(b => shapes.push(xx => { xx.beginPath(); xx.arc(b[0], b[1], b[2], 0, Math.PI * 2); }));
    if (prof.cross) shapes.push(xx => { xx.beginPath(); [[46.5, 0.5], [53.5, 0.5], [53.5, 4], [59, 4], [59, 10.5], [53.5, 10.5], [53.5, 15.5], [46.5, 15.5], [46.5, 10.5], [41, 10.5], [41, 4], [46.5, 4]].forEach(([a, b], i) => i ? xx.lineTo(a, b) : xx.moveTo(a, b)); xx.closePath(); });
  }
  const fillShape = (fn, style) => {
    fn(x);
    if (x._p) { x.fillStyle = style; x.fill(x._p); } else { x.fillStyle = style; x.fill(); }
  };
  const strokeShape = (fn) => { fn(x); if (x._p) x.stroke(x._p); else x.stroke(); x._p = null; };
  // dark pieces get a faint warm rim so they read on the dark squares
  if (P.rim) {
    x.lineWidth = 5; x.strokeStyle = P.rim; x.lineJoin = 'round';
    shapes.forEach(fn => strokeShape(fn));
  }
  // body
  shapes.forEach(fn => { fillShape(fn, fillGrad()); x._p = null; });
  // grooves: thin dark line with a bright line under it, drawn across the width at that height
  const widthAt = y => {
    const body = type === 'n' ? prof.base : prof.body;
    for (let i = 1; i < body.length; i++) {
      const [w0, y0] = body[i - 1], [w1, y1] = body[i];
      if ((y <= y0 && y >= y1)) return w0 + (w1 - w0) * ((y0 - y) / (y0 - y1 || 1));
    }
    return 0;
  };
  (style.grooves === false ? [] : prof.grooves || []).forEach(gy => {
    const w = widthAt(gy) - 1.5;
    if (w <= 0) return;
    x.lineWidth = 1.2; x.strokeStyle = P.groove;
    x.beginPath(); x.moveTo(50 - w, gy); x.quadraticCurveTo(50, gy + 1.6, 50 + w, gy); x.stroke();
    x.strokeStyle = rgba('#ffffff', side ? 0.08 : 0.25);
    x.beginPath(); x.moveTo(50 - w, gy + 1.3); x.quadraticCurveTo(50, gy + 2.9, 50 + w, gy + 1.3); x.stroke();
  });
  // knight details: mane ridges, eye, nostril, mouth
  if (type === 'n') {
    x.save();
    x.clip(new Path2D(KNIGHT_PATH));
    x.lineWidth = 1.4; x.strokeStyle = P.groove;
    for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(60 + k * 2.2, 14 + k * 9); x.quadraticCurveTo(70 + k, 20 + k * 9, 66 + k * 1.6, 26 + k * 9); x.stroke(); }
    x.restore();
    x.fillStyle = P.feature;
    if (!style.eyes) { x.beginPath(); x.ellipse(41, 24, 3.2, 2.2, -0.5, 0, Math.PI * 2); x.fill(); }
    x.beginPath(); x.ellipse(23, 42, 1.8, 1.4, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = P.feature; x.globalAlpha = 0.6; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(28, 47); x.quadraticCurveTo(33, 44, 37, 45); x.stroke();
    x.globalAlpha = 1;
  }
  // bishop's mitre slit
  if (prof.slit) {
    x.strokeStyle = side ? 'rgba(0,0,0,0.85)' : P.line; x.lineWidth = 2.2; x.lineCap = 'round';
    x.beginPath(); x.moveTo(57, 25); x.lineTo(47, 36); x.stroke();
    x.strokeStyle = rgba('#ffffff', side ? 0.15 : 0.35); x.lineWidth = 0.8;
    x.beginPath(); x.moveTo(58.5, 26.5); x.lineTo(48.5, 37.5); x.stroke();
  }
  // shine: a soft vertical highlight on the left of every turned part
  x.save();
  x.globalCompositeOperation = 'source-atop';
  if (style.veins) { // marble: a few wandering veins
    const r = seeded(type.charCodeAt(0) * 31 + side * 7);
    x.strokeStyle = P.vein; x.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      x.lineWidth = 0.5 + r() * 1.1;
      let vx = 15 + r() * 70, vy = r() * 95;
      x.beginPath(); x.moveTo(vx, vy);
      for (let j = 0; j < 5; j++) { const nx = vx + (r() - 0.3) * 22, ny = vy + (r() - 0.5) * 22; x.quadraticCurveTo(vx + (r() - 0.5) * 14, vy + (r() - 0.5) * 14, nx, ny); vx = nx; vy = ny; }
      x.stroke();
    }
  }
  const sh = x.createLinearGradient(30, 0, 50, 0);
  sh.addColorStop(0, rgba('#ffffff', 0)); sh.addColorStop(0.55, P.shine); sh.addColorStop(1, rgba('#ffffff', 0));
  x.fillStyle = sh; x.fillRect(30, 0, 20, 100);
  // a little shade toward the foot
  const ft = x.createLinearGradient(0, 70, 0, 95);
  ft.addColorStop(0, 'rgba(0,0,0,0)'); ft.addColorStop(1, 'rgba(0,0,0,0.25)');
  x.fillStyle = ft; x.fillRect(0, 70, 100, 30);
  x.restore();
  // outline
  x.lineWidth = style.lineW || 1.6; x.strokeStyle = P.line; x.lineJoin = 'round';
  shapes.forEach(fn => strokeShape(fn));
  if (style.chunky) x.restore();
  if (style.eyes) drawEyes(x, type, P, style);
}
/** Cartoon eyes: two big ovals with pupils glancing to one side and a glint. */
const EYE_Y = { p: 37, r: 30, b: 33, q: 36, k: 33, n: 22 };
function drawEyes(x, type, P, style) {
  const y = EYE_Y[type], cx = type === 'n' ? 38 : 50, gap = type === 'n' ? 5 : 6.2, rw = type === 'p' ? 4.6 : 4.8, rh = rw * 1.3;
  for (const s of type === 'n' ? [-1, 0.4] : [-1, 1]) {
    const ex = cx + s * gap;
    x.fillStyle = '#ffffff'; x.strokeStyle = P.line; x.lineWidth = 1.6;
    x.beginPath(); x.ellipse(ex, y, rw, rh, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = '#1a0c24'; x.beginPath(); x.ellipse(ex - 1.3, y + 0.8, rw * 0.52, rh * 0.55, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(ex - 2.2, y - 1.2, 1.2, 0, Math.PI * 2); x.fill();
  }
  if (type !== 'n') { // a small smile
    x.strokeStyle = P.line; x.lineWidth = 1.5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(46.5, y + rh + 3); x.quadraticCurveTo(50, y + rh + 5.5, 53.5, y + rh + 3); x.stroke();
  }
}

function makePieceSprite(letter, size, styleId) {
  const side = letter === letter.toLowerCase() ? 1 : 0, type = letter.toLowerCase();
  const c = canvas(size, size), x = c.getContext('2d');
  x.scale(size / 100, size / 100);
  x.translate(2.5, 2); x.scale(0.95, 0.95); // a little breathing room in the square
  drawPiece(x, type, side, chessLook(styleId || (L.vid === 'glinski' ? HEX_PIECES_ID : PIECES_ID)));
  return c;
}
let PIECES_ID = 'wood', HEX_PIECES_ID = 'wood';
/** Puts a piece style on for chess and redraws every piece sprite. */
function setPieces(id) {
  id = pieceSetId(id, 'chess');
  PIECES_ID = id; SAVE.pieces = id; saveNow();
  SKIN.pieces = chessLook(id);
  for (const k in PREVIEWS) delete PREVIEWS[k];
  for (const k in BIGCACHE) delete BIGCACHE[k];
  if (ART) ART = makeArt();
}
/** A sprite in any set, cached (for menus and the unlock show). */
const SET_SPRITES = {};
function setSprite(styleId, letter, size) {
  const k = styleId + letter + size;
  return SET_SPRITES[k] || (SET_SPRITES[k] = makePieceSprite(letter, size, styleId));
}

function makeShadow(size) {
  const c = canvas(size, size * 0.5), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size * 0.25, 0, size / 2, size * 0.25, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(0.6, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.scale(1, 0.5); x.fillRect(0, 0, size, size);
  return c;
}

// ================================================================== art: board
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function woodSquare(x, X, Y, w, h, base, grain, seed, vertical) {
  const r = seeded(seed);
  x.fillStyle = base; x.fillRect(X, Y, w, h);
  x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
  // soft tonal wash
  const g = x.createLinearGradient(X, Y, X + w, Y + h);
  g.addColorStop(0, 'rgba(255,240,210,0.10)'); g.addColorStop(1, 'rgba(60,30,10,0.10)');
  x.fillStyle = g; x.fillRect(X, Y, w, h);
  // grain lines
  const n = 9 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    x.strokeStyle = rgba(grain, 0.12 + r() * 0.22);
    x.lineWidth = Math.max(0.6, w * (0.006 + r() * 0.02));
    const off = r(), amp = w * (0.006 + r() * 0.025), freq = 0.6 + r() * 1.6, ph = r() * 6;
    x.beginPath();
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const a = (vertical ? X : Y) + off * (vertical ? w : h) + Math.sin(t * Math.PI * freq + ph) * amp;
      const b = (vertical ? Y : X) + t * (vertical ? h : w);
      if (vertical) (k ? x.lineTo(a, b) : x.moveTo(a, b)); else (k ? x.lineTo(b, a) : x.moveTo(b, a));
    }
    x.stroke();
  }
  // an occasional knot
  if (r() < 0.18) {
    const kx = X + w * (0.2 + r() * 0.6), ky = Y + h * (0.2 + r() * 0.6);
    for (let k = 3; k > 0; k--) { x.strokeStyle = rgba(grain, 0.18); x.lineWidth = 0.8; x.beginPath(); x.ellipse(kx, ky, w * 0.03 * k, w * 0.015 * k, 0.3, 0, Math.PI * 2); x.stroke(); }
  }
  x.restore();
}

// ------------------------------------------------------------------ board styles (COSMETICS.boards in game.js)
// Each style: `marks` (highlight colours the game reads through SKIN), `frame(x, bw, fr, dpr)`,
// `square(x, X, Y, sq, light, cell)` and `coord` (frame letters). Boards are drawn once to a canvas per size.
const BOARD_STYLES = {
  wood: {
    marks: { last: 'rgba(255,200,60,0.34)', select: 'rgba(255,214,90,0.55)', dot: 'rgba(40,20,8,0.32)', check: '#ff3a20' },
    coord: 'rgba(255,226,170,0.7)', inlay: '#d9a948',
    frame(x, bw, fr, dpr) {
      const fg = x.createLinearGradient(0, 0, bw, bw);
      fg.addColorStop(0, '#5a2c14'); fg.addColorStop(0.5, '#3a1a0a'); fg.addColorStop(1, '#24100a');
      x.fillStyle = fg; x.beginPath(); x.roundRect(0, 0, bw, bw, fr * 0.5); x.fill();
      for (let i = 0; i < 40; i++) {
        const r = seeded(i * 77 + 3);
        x.strokeStyle = `rgba(0,0,0,${0.08 + r() * 0.1})`; x.lineWidth = 1 * dpr;
        const t = r() * fr * 0.9;
        x.beginPath(); x.moveTo(0, t + r()); x.lineTo(bw, t); x.stroke();
        x.beginPath(); x.moveTo(0, bw - t); x.lineTo(bw, bw - t - r()); x.stroke();
      }
      x.strokeStyle = 'rgba(255,220,170,0.25)'; x.lineWidth = 1.5 * dpr;
      x.beginPath(); x.roundRect(1 * dpr, 1 * dpr, bw - 2 * dpr, bw - 2 * dpr, fr * 0.5); x.stroke();
    },
    square(x, X, Y, sq, light, cell) {
      woodSquare(x, X, Y, sq, sq, light ? '#e8c792' : '#9a6136', light ? '#c99d62' : '#6e3e1e', cell * 131 + 7, (cell % 2) === 0);
    },
  },
  candy: {
    marks: { last: 'rgba(255,236,90,0.55)', select: 'rgba(255,255,255,0.6)', dot: 'rgba(70,20,90,0.38)', check: '#ff2a50' },
    coord: '#ffffff', inlay: '#3a1450',
    frame(x, bw, fr, dpr) {
      // purple frosting with sprinkles, a thick cartoon outline
      x.fillStyle = '#8a3fc0'; x.beginPath(); x.roundRect(0, 0, bw, bw, fr * 0.9); x.fill();
      const g = x.createLinearGradient(0, 0, 0, bw); g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.2)');
      x.fillStyle = g; x.fill();
      const r = seeded(42), cols = ['#ffe14d', '#5ee6ff', '#ff7ab6', '#ffffff', '#7dff9a'];
      for (let i = 0; i < 90; i++) {
        const px = r() * bw, py = r() * bw;
        if (px > fr * 0.85 && px < bw - fr * 0.85 && py > fr * 0.85 && py < bw - fr * 0.85) continue;
        x.save(); x.translate(px, py); x.rotate(r() * Math.PI);
        x.fillStyle = cols[i % cols.length]; x.beginPath(); x.roundRect(-fr * 0.14, -fr * 0.045, fr * 0.28, fr * 0.09, fr * 0.045); x.fill();
        x.restore();
      }
      x.lineWidth = 3 * dpr; x.strokeStyle = '#3a1450'; x.beginPath(); x.roundRect(1.5 * dpr, 1.5 * dpr, bw - 3 * dpr, bw - 3 * dpr, fr * 0.9); x.stroke();
    },
    square(x, X, Y, sq, light, cell) {
      x.fillStyle = light ? '#bfe9ff' : '#ff9cc6'; x.fillRect(X, Y, sq, sq);
      // a soft inner bevel and a glossy bubble highlight, like a sweet
      const g = x.createLinearGradient(X, Y, X, Y + sq);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(80,0,60,0.18)');
      x.fillStyle = g; x.fillRect(X, Y, sq, sq);
      x.fillStyle = 'rgba(255,255,255,0.55)';
      x.beginPath(); x.ellipse(X + sq * 0.3, Y + sq * 0.22, sq * 0.16, sq * 0.07, -0.5, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(X + sq * 0.52, Y + sq * 0.15, sq * 0.035, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(58,20,80,0.55)'; x.lineWidth = Math.max(1, sq * 0.03); x.strokeRect(X + 0.5, Y + 0.5, sq - 1, sq - 1);
    },
  },
  neon: {
    marks: { last: 'rgba(255,60,220,0.35)', select: 'rgba(0,255,255,0.35)', dot: 'rgba(0,255,255,0.55)', check: '#ff2050' },
    coord: '#7ff8ff', inlay: '#ff4fd8',
    frame(x, bw, fr, dpr) {
      x.fillStyle = '#07051a'; x.beginPath(); x.roundRect(0, 0, bw, bw, fr * 0.5); x.fill();
      // glowing tubes: magenta outside, cyan inside (drawn once, so the blur is fine)
      const tube = (inset, color, w) => {
        x.save(); x.shadowColor = color; x.shadowBlur = 10 * dpr; x.strokeStyle = color; x.lineWidth = w;
        x.beginPath(); x.roundRect(inset, inset, bw - inset * 2, bw - inset * 2, fr * 0.4); x.stroke(); x.stroke();
        x.shadowBlur = 0; x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = w * 0.35; x.stroke(); x.restore();
      };
      tube(fr * 0.18, '#ff4fd8', 2.5 * dpr);
      tube(fr * 0.78, '#2ff3ff', 2 * dpr);
    },
    square(x, X, Y, sq, light, cell) {
      x.fillStyle = light ? '#3b2f8f' : '#160f3d'; x.fillRect(X, Y, sq, sq);
      const g = x.createRadialGradient(X + sq / 2, Y + sq / 2, sq * 0.1, X + sq / 2, Y + sq / 2, sq * 0.75);
      g.addColorStop(0, light ? 'rgba(140,110,255,0.35)' : 'rgba(80,40,160,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
      x.fillStyle = g; x.fillRect(X, Y, sq, sq);
      // scanlines
      x.fillStyle = 'rgba(0,0,0,0.16)';
      for (let k = 0; k < sq; k += Math.max(2, sq / 16)) x.fillRect(X, Y + k, sq, Math.max(1, sq / 40));
      x.strokeStyle = light ? 'rgba(47,243,255,0.5)' : 'rgba(255,79,216,0.35)'; x.lineWidth = Math.max(1, sq * 0.025);
      x.strokeRect(X + 1, Y + 1, sq - 2, sq - 2);
    },
  },
  chrome: {
    marks: { last: 'rgba(255,230,40,0.4)', select: 'rgba(80,255,140,0.45)', dot: 'rgba(10,20,60,0.4)', check: '#ff2020' },
    coord: '#0c1a3a', inlay: '#ffffff',
    frame(x, bw, fr, dpr) {
      // classic chrome: bright sky, a hard dark horizon band, warm ground
      const g = x.createLinearGradient(0, 0, 0, bw);
      g.addColorStop(0, '#f4f8ff'); g.addColorStop(0.08, '#9fb6d8'); g.addColorStop(0.1, '#2a3550'); g.addColorStop(0.16, '#c9b38f');
      g.addColorStop(0.5, '#eef2f8'); g.addColorStop(0.84, '#c9b38f'); g.addColorStop(0.9, '#2a3550'); g.addColorStop(0.92, '#9fb6d8'); g.addColorStop(1, '#f4f8ff');
      x.fillStyle = g; x.beginPath(); x.roundRect(0, 0, bw, bw, fr * 0.35); x.fill();
      const h = x.createLinearGradient(0, 0, bw, 0);
      h.addColorStop(0, 'rgba(255,255,255,0.5)'); h.addColorStop(0.08, 'rgba(255,255,255,0)'); h.addColorStop(0.92, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,30,0.35)');
      x.fillStyle = h; x.fill();
      x.lineWidth = 1.5 * dpr; x.strokeStyle = '#ffffff'; x.stroke();
    },
    square(x, X, Y, sq, light, cell) {
      // glossy tiles with a bevel and a sky reflection
      const g = x.createLinearGradient(X, Y, X + sq, Y + sq);
      if (light) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#d8e2ee'); g.addColorStop(0.5, '#aab8cc'); g.addColorStop(1, '#e8eef6'); }
      else { g.addColorStop(0, '#5f8cff'); g.addColorStop(0.45, '#1f3c9a'); g.addColorStop(0.5, '#0c1a5a'); g.addColorStop(1, '#2a56d0'); }
      x.fillStyle = g; x.fillRect(X, Y, sq, sq);
      const b = Math.max(1.5, sq * 0.06);
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + sq, Y); x.lineTo(X + sq - b, Y + b); x.lineTo(X + b, Y + b); x.lineTo(X + b, Y + sq - b); x.lineTo(X, Y + sq); x.closePath(); x.fill();
      x.fillStyle = 'rgba(0,0,40,0.35)'; x.beginPath(); x.moveTo(X + sq, Y + sq); x.lineTo(X, Y + sq); x.lineTo(X + b, Y + sq - b); x.lineTo(X + sq - b, Y + sq - b); x.lineTo(X + sq - b, Y + b); x.lineTo(X + sq, Y); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.ellipse(X + sq * 0.35, Y + sq * 0.3, sq * 0.28, sq * 0.1, -0.6, 0, Math.PI * 2); x.fill();
    },
  },
};
let BOARD_ID = 'wood';
/** Draws a board (frame, squares, inlay, coordinates) of `bw` pixels with frame `fr` and squares `sq`. */
function drawBoardImage(style, orient, bw, fr, sq, dpr, coords) {
  const c = canvas(bw, bw), x = c.getContext('2d'), B = BOARD_STYLES[style];
  B.frame(x, bw, fr, dpr);
  for (let cell = 0; cell < 64; cell++) {
    let cx = cell % 8, cy = cell >> 3;
    if (orient) { cx = 7 - cx; cy = 7 - cy; }
    const light = ((cell % 8) + (cell >> 3)) % 2 === 1;
    B.square(x, fr + cx * sq, fr + (7 - cy) * sq, sq, light, cell);
  }
  x.strokeStyle = B.inlay; x.lineWidth = 1.6 * dpr;
  x.strokeRect(fr - 2 * dpr, fr - 2 * dpr, sq * 8 + 4 * dpr, sq * 8 + 4 * dpr);
  x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1 * dpr;
  x.strokeRect(fr - 0.5 * dpr, fr - 0.5 * dpr, sq * 8 + 1 * dpr, sq * 8 + 1 * dpr);
  if (coords) {
    x.font = `700 ${Math.round(fr * 0.62)}px ${F_DISPLAY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const file = 'abcdefgh'[orient ? 7 - i : i], rank = String(orient ? i + 1 : 8 - i);
      for (const [t, tx, ty] of [[file, fr + sq * i + sq / 2, bw - fr / 2 + 0.5], [rank, fr / 2, fr + sq * i + sq / 2 + 0.5]]) {
        if (style === 'candy') { x.lineWidth = 2.5 * dpr; x.strokeStyle = '#3a1450'; x.strokeText(t, tx, ty); }
        x.fillStyle = B.coord; x.fillText(t, tx, ty);
      }
    }
  }
  return c;
}
function makeBoard(orient) {
  if (L.vid === 'glinski') return drawHexBoard(VARIANTS.glinski, orient, L.bw, L.frame, L.sq, L.dpr);
  if (isTafl()) return drawTaflBoard(VARIANTS[L.vid], orient, L.bw, L.frame, L.sq, L.dpr);
  return L.vid === 'shogi' ? drawShogiBoard(orient, L.bw, L.frame, L.sq, L.dpr) : drawBoardImage(BOARD_ID, orient, L.bw, L.frame, L.sq, L.dpr, true);
}
/** Small boards for the style menu, with a few pieces standing on them. Cached per size. */
const PREVIEWS = {};
function boardPreview(style, size) {
  const key = style + size;
  if (PREVIEWS[key]) return PREVIEWS[key];
  const fr = Math.round(size * 0.045), sq = Math.floor((size - fr * 2) / 8), bw = sq * 8 + fr * 2;
  const c = drawBoardImage(style, 0, bw, fr, sq, L.dpr, false), x = c.getContext('2d');
  const put = (ch, name) => { const file = name.charCodeAt(0) - 97, rank = +name[1]; x.drawImage(makePieceSprite(ch, sq, PIECES_ID), fr + file * sq, fr + (8 - rank) * sq); };
  [['r', 'a8'], ['k', 'e8'], ['p', 'd6'], ['n', 'f6'], ['P', 'e4'], ['N', 'c3'], ['Q', 'd1'], ['K', 'g1'], ['R', 'f1']].forEach(([ch, n]) => put(ch, n));
  return (PREVIEWS[key] = c);
}
/** Puts a board on and redraws it. */
function setBoard(id) {
  if (!BOARD_STYLES[id]) id = 'wood';
  BOARD_ID = id; SAVE.board = id; saveNow();
  Object.assign(SKIN, BOARD_STYLES[id].marks);
  if (ART) ART.board = [makeBoard(0), makeBoard(1)];
}

/** Shogi prizes: put a board or a piece style on and redraw. */
function setShogiBoard(id) {
  if (!SHOGI_BOARDS[id]) id = 'kaya';
  SHOGI_BOARD_ID = id; SAVE.shogiBoard = id; saveNow();
  if (ART && isShogi()) ART.board = [makeBoard(0), makeBoard(1)];
}
function setShogiPieces(id) {
  id = pieceSetId(id, 'shogi');
  SHOGI_PIECES_ID = id; SAVE.shogiPieces = id; saveNow();
  for (const k in BIGCACHE) delete BIGCACHE[k];
  for (const k in PREVIEWS) delete PREVIEWS[k];
  if (ART) ART = makeArt();
}
/** Hnefatafl prizes: put a board or a piece style on and redraw (both board sizes share them). */
function setTaflBoard(id) {
  if (!TAFL_BOARDS[id]) id = 'ash';
  TAFL_BOARD_ID = id; SAVE.taflBoard = id; saveNow();
  for (const k in PREVIEWS) if (k.startsWith('tf')) delete PREVIEWS[k];
  if (ART && isTafl()) ART.board = [makeBoard(0), makeBoard(1)];
}
function setTaflPieces(id) {
  id = pieceSetId(id, 'tafl');
  TAFL_PIECES_ID = id; SAVE.taflPieces = id; saveNow();
  for (const k in BIGCACHE) delete BIGCACHE[k];
  for (const k in PREVIEWS) delete PREVIEWS[k];
  if (ART) ART = makeArt();
}
function setHexBoard(id) {
  if (!HEX_BOARDS[id]) id = 'emerald';
  HEX_BOARD_ID = id; SAVE.glinskiBoard = id; saveNow();
  if (ART && L.vid === 'glinski') ART.board = [makeBoard(0), makeBoard(1)];
}
/** Hex chess pieces: any style, kept apart from the chess one. */
function setHexPieces(id) {
  id = pieceSetId(id, 'glinski');
  HEX_PIECES_ID = id; SAVE.glinskiPieces = id; saveNow();
  for (const k in BIGCACHE) delete BIGCACHE[k];
  for (const k in PREVIEWS) delete PREVIEWS[k];
  if (ART) ART = makeArt();
}
function hxPreview(style, size) { const k = 'hx' + style + size + HEX_PIECES_ID; return PREVIEWS[k] || (PREVIEWS[k] = hexBoardPreview(style, size)); }
function tfPreview(style, size) { const k = 'tf' + style + size + TAFL_PIECES_ID; return PREVIEWS[k] || (PREVIEWS[k] = taflBoardPreview(style, size)); }
function tfSprite(style, ch, size) { const k = 'tfp' + style + ch + size; return PREVIEWS[k] || (PREVIEWS[k] = makeTaflSprite(ch, size, style)); }
/** Each game's prizes in one place: which COSMETICS lists, what's equipped, how to equip, and the menu pictures.
 *  (Brandubh uses Hnefatafl's.) */
const PRIZES = {
  chess: { boards: 'boards', pieces: 'pieces', board: () => BOARD_ID, piece: () => PIECES_ID, setBoard: id => setBoard(id), setPieces: id => setPieces(id),
    boardImg: (id, s) => boardPreview(id, s), lineup: (id, ps) => [setSprite(id, 'K', ps), setSprite(id, 'q', ps), setSprite(id, 'N', ps)] },
  shogi: { boards: 'shogiBoards', pieces: 'shogiPieces', board: () => SHOGI_BOARD_ID, piece: () => SHOGI_PIECES_ID, setBoard: id => setShogiBoard(id), setPieces: id => setShogiPieces(id),
    boardImg: (id, s) => sgPreview(id, s), lineup: (id, ps) => ['K', 'G', '+R'].map(ch => sgSprite(id, ch, ps)) },
  tafl: { boards: 'taflBoards', pieces: 'taflPieces', board: () => TAFL_BOARD_ID, piece: () => TAFL_PIECES_ID, setBoard: id => setTaflBoard(id), setPieces: id => setTaflPieces(id),
    boardImg: (id, s) => tfPreview(id, s), lineup: (id, ps) => ['k', 'd', 'A'].map(ch => tfSprite(id, ch, ps)) },
  glinski: { boards: 'glinskiBoards', pieces: 'glinskiPieces', board: () => HEX_BOARD_ID, piece: () => HEX_PIECES_ID, setBoard: id => setHexBoard(id), setPieces: id => setHexPieces(id),
    boardImg: (id, s) => hxPreview(id, s), lineup: (id, ps) => [setSprite(id, 'K', ps), setSprite(id, 'q', ps), setSprite(id, 'N', ps)] },
};
const prizeOf = vid => PRIZES[prizeVariant(vid)] || PRIZES.chess;
/** Cached shogi pictures for menus: a board preview, or one piece in a given style. */
function sgPreview(style, size) { const k = 'sg' + style + size + SHOGI_PIECES_ID; return PREVIEWS[k] || (PREVIEWS[k] = shogiBoardPreview(style, size)); }
function sgSprite(style, ch, size) { const k = 'sgp' + style + ch + size + (SAVE.shogiKanji ? 'k' : ''); return PREVIEWS[k] || (PREVIEWS[k] = makeShogiSprite(ch, size, SAVE.shogiKanji, style)); }

function makeBackground() {
  const c = canvas(L.W, L.H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, L.H);
  g.addColorStop(0, SKIN.bgTop); g.addColorStop(1, SKIN.bgBottom);
  x.fillStyle = g; x.fillRect(0, 0, L.W, L.H);
  // faint wall panelling
  const r = seeded(9);
  for (let i = 0; i < 70; i++) {
    x.strokeStyle = `rgba(255,200,140,${0.015 + r() * 0.025})`; x.lineWidth = (1 + r() * 2) * L.dpr;
    const X = r() * L.W; x.beginPath(); x.moveTo(X, 0); x.bezierCurveTo(X + rand(-20, 20), L.H * 0.3, X + rand(-20, 20), L.H * 0.7, X + rand(-10, 10), L.H); x.stroke();
  }
  // warm lamp glow from above and a vignette
  const lg = x.createRadialGradient(L.W / 2, L.H * 0.3, 0, L.W / 2, L.H * 0.3, L.H * 0.7);
  lg.addColorStop(0, 'rgba(255,190,110,0.16)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
  x.fillStyle = lg; x.fillRect(0, 0, L.W, L.H);
  const vg = x.createRadialGradient(L.W / 2, L.H / 2, L.H * 0.25, L.W / 2, L.H / 2, L.H * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  x.fillStyle = vg; x.fillRect(0, 0, L.W, L.H);
  return c;
}

function makeArt() {
  const sq = L.sq, A = { pieces: {}, small: {}, big: {}, board: [makeBoard(0), makeBoard(1)], shadow: makeShadow(sq) };
  const shogi = L.vid === 'shogi', tafl = isTafl(), make = shogi ? makeShogiSprite : tafl ? makeTaflSprite : makePieceSprite;
  for (const ch of shogi ? SHOGI_CHARS : tafl ? TAFL_CHARS : 'PNBRQKpnbrqk'.split('')) {
    A.pieces[ch] = make(ch, sq);
    A.small[ch] = make(ch, Math.round((shogi ? 28 : 18) * L.u));
    A.big[ch] = make(ch, Math.round(64 * L.u));
  }
  if (tafl) { A.big.K = A.big.A; A.big.N = A.big.k; } // the plates show an attacker and the king
  A.crest = makePieceSprite('K', Math.round(110 * L.u), 'wood'); // the academy crest stays wooden
  return A;
}

// ================================================================== drawing helpers
function text(c, s, x, y, size, opts = {}) {
  c.font = `${opts.weight || 700} ${size}px ${opts.font || F_DISPLAY}`;
  c.textAlign = opts.align || 'center'; c.textBaseline = opts.base || 'middle';
  if (opts.spacing && 'letterSpacing' in c) c.letterSpacing = opts.spacing + 'px';
  if (opts.shadow) { c.fillStyle = opts.shadow; c.fillText(s, x, y + size * 0.06); }
  c.fillStyle = opts.color || PAL.cream; c.fillText(s, x, y);
  if (opts.spacing && 'letterSpacing' in c) c.letterSpacing = '0px';
}
function goldFill(c, y0, y1) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#fff6d6'); g.addColorStop(0.45, '#f0c96a'); g.addColorStop(0.55, '#c8902e'); g.addColorStop(1, '#fff0b8');
  return g;
}
function woodPanel(c, x, y, w, h, r, opts = {}) {
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, opts.top || '#4a2614'); g.addColorStop(1, opts.bottom || '#2a140a');
  c.fillStyle = g; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  c.lineWidth = Math.max(1, L.u * (opts.lw || 1.2)); c.strokeStyle = opts.edge || 'rgba(227,181,90,0.55)'; c.stroke();
}

/** A tappable button, registered for this frame: the slanted menu style from ui.js, centred.
 *  opts.hot: the main action (the game's colour); opts.on: a chosen option (white). */
function button(c, id, r, label, size, opts, onTap) {
  uiButton(c, id, r, label, size, { accent: opts.hot && !opts.disabled, hot: opts.on && !opts.disabled, disabled: opts.disabled, sub: opts.sub, align: 'center', sk: r[3] * 0.18 }, onTap);
}

// ================================================================== game flow
const isAI = () => S.session && S.session.mode === 'ai';
/** Two phones on one wifi (art-lan.js): meta.me is my side, meta.opp the other player. */
const isLan = () => S.session && S.session.mode === 'lan';
/** My side when I'm playing someone (the computer or a LAN player), else -1. */
const youSide = () => (isAI() ? S.session.meta.human : isLan() ? S.session.meta.me : -1);
const aiSide = () => 1 - S.session.meta.human;
const aiLevel = () => CFG.aiLevels[clamp(S.session.meta.level | 0, 0, CFG.aiLevels.length - 1)];
/** Whose turn it is to touch the board: everyone's in pass & play, only yours against the computer. */
const humanTurn = () => (isLan() ? S.session.turn === S.session.meta.me && !S.lanGone : !isAI() || S.session.turn === S.session.meta.human);
/** Names on the plates and in the result: WHITE / BLACK, or YOU / COMPUTER. */
const sideName = side => isAI() ? (side === S.session.meta.human ? 'YOU' : 'COMPUTER') : isLan() ? (side === S.session.meta.me ? 'YOU' : lanOpp()) : sideNames()[side];

function startGame(session) {
  S.session = session || new Session('chess', null, 'pass');
  useVariant(S.session.variant);
  S.slot = S.session.variant + '.' + S.session.mode;
  S.screen = 'game'; S.setup = null; S.pick = null; S.ai = null; S.review = null; S.list = null; S.lesson = null;
  S.sel = -1; S.targets = []; S.drag = null; S.anims = []; S.fades = []; S.promo = null; S.over = null; S.fx = []; S.toast = null;
  // (against the computer you sit on your side; Hnefatafl looks the same from both, so it stays put)
  S.orient = youSide() >= 0 ? (isTaflId(S.session.variant) ? 0 : youSide()) : SAVE.autoFlip ? S.session.turn : 0; S.flip = null; S.autoFlipAt = 0;
  if (S.session.result) beginOver(true);
  else maybeStartAI();
}
function toTitle() {
  if (S.session && !S.lesson && S.screen === 'game' && !isLan()) storeGame(S.slot, S.session);
  if (S.lan) { lanAskClose(); lanStop(); S.lan = null; }
  if (isTafl()) useVariant('chess'); // the title screen draws with chess pieces
  S.screen = 'title'; S.over = null; S.promo = null; S.ai = null; S.lesson = null;
  S.car.enterT0 = S.now; S.car.drag = null;
}
/** A fresh game with the same settings as the current one (pass & play, or the same computer level and side). */
function newGame() {
  const old = S.session;
  if (old && old.mode === 'lan') { lanAskAgain(); return; }
  if (old && old.mode === 'ai') { startAIGame(old.meta.level, old.meta.pick, old.variant); return; }
  startPass(old ? old.variant : 'chess');
}
/** A fresh pass & play game of chess, shogi or Hnefatafl (either size). */
function startPass(vid) { storeGame(vid + '.pass', null); startGame(new Session(vid, null, 'pass')); sfx('castle', 0.8); }
/** Shogi: switch the pieces between learner icons and kanji. */
function toggleKanji() {
  SAVE.shogiKanji = !SAVE.shogiKanji; saveNow();
  for (const k in BIGCACHE) delete BIGCACHE[k];
  for (const k in PREVIEWS) delete PREVIEWS[k];
  if (ART) ART = makeArt();
  sfx('slash', 0.5); buzz(15);
}
/** side: 0 white (sente, attackers), 1 black (gote, defenders), 2 random. vid: 'chess', 'shogi', 'tafl' or 'brandubh'. */
function startAIGame(level, side, vid = 'chess') {
  const human = side === 2 ? (Math.random() < 0.5 ? 0 : 1) : side;
  storeGame(vid + '.ai', null);
  startGame(new Session(vid, null, 'ai', { level, human, pick: side }));
  sfx('castle', 0.8);
}

// ================================================================== the computer's turn
// The search runs a slice per frame (CFG.aiSliceMs); when it's done and the pieces have stopped moving,
// its move goes through the same commitMove() as a tap.
function maybeStartAI() {
  const s = S.session;
  if (!isAI() || s.result || s.turn !== aiSide() || S.ai) return;
  const pos = new VARIANTS[s.variant](s.pos.toString());
  const search = new AISearch(pos, aiLevel(), s.pos.historyHashes());
  search.sliceMs = CFG.aiSliceMs;
  S.ai = { search, gen: search.run(), t0: S.now, session: s };
}
function updateAI() {
  const a = S.ai;
  if (!a) return;
  if (a.session !== S.session || S.screen !== 'game') { S.ai = null; return; }
  if (!a.search.done) {
    a.search.sliceStart = aiNow();
    a.gen.next();
    return;
  }
  if (S.now - a.t0 < CFG.aiMinThink || S.anims.length || S.flip || S.review || S.list) return;
  S.ai = null;
  const best = a.search.best, s = S.session;
  const m = best && s.legal().find(x => s.pos.sameMove(x, best));
  if (m) commitMove(m);
}

/** cell >= 0: a piece on the board. Shogi: -100 - kind is a piece in your hand, ready to drop. */
function select(cell) {
  const s = S.session;
  S.sel = cell;
  S.targets = cell >= 0 ? s.legal().filter(m => !m.drop && m.from === cell) : cell <= -100 ? s.legal().filter(m => m.drop === -100 - cell) : [];
}
/** Shogi: tap a piece in your hand to pick it up (tap again to put it back). */
function pickHand(kind) {
  if (S.sel === -100 - kind) { select(-1); sfx('tick', 0.5); return; }
  select(-100 - kind); sfx('tick', 0.8); buzz(8);
}

/** Plays a move from the touch player. Opens the promotion picker when a pawn reaches the far rank. */
function tryMove(from, to, dropPx) {
  const s = S.session;
  const moves = s.legal().filter(m => (from <= -100 ? m.drop === -100 - from : !m.drop && m.from === from) && m.to === to);
  if (!moves.length) return false;
  if (moves.length > 1) { S.promo = { moves, from, to, t0: S.now, dropPx }; return true; }
  commitMove(moves[0], dropPx);
  return true;
}

/** Where a move captures, and what (looked up before the move is made). */
function captureOf(pos, m) {
  if (m.caps) return [m.caps.length ? m.caps[0] : -1, m.caps.length ? pos.pieceAt(m.caps[0]) : '', m.caps.slice(1).map(c => [c, pos.pieceAt(c)])];
  const cell = m.kind === MV_EP ? m.to + (sideOf(m.p) ? 8 : -8) : (m.cap ? m.to : -1);
  return [cell, cell >= 0 ? pos.pieceAt(cell) : ''];
}
/** Slides the moved piece (and the rook when castling) and fades out a captured piece. `after` is the position
 *  once the move is made. Returns the slide time. */
function queueAnims(m, capCell, capPiece, after, dropPx, more = []) {
  const dur = dropPx ? 0.09 : CFG.moveAnim;
  // a shogi drop flies in from the hand
  const fromPx = dropPx || (m.drop ? handSlotXY(sgSide(m.p), after.handList(sgSide(m.p)).length) : undefined);
  S.anims.push({ piece: after.pieceAt(m.to), from: m.from, to: m.to, fromPx, t0: S.now, dur });
  if (m.kind === MV_CASTLE_K || m.kind === MV_CASTLE_Q) {
    const k = m.kind === MV_CASTLE_K, rf = k ? m.from + 3 : m.from - 4, rt = k ? m.from + 1 : m.from - 1;
    S.anims.push({ piece: after.pieceAt(rt), from: rf, to: rt, t0: S.now + 0.08, dur: CFG.moveAnim });
  }
  if (capPiece && L.vid === 'shogi') {
    // a captured shogi piece flies into the taker's hand, turning to face the other way
    const side = sgSide(m.p), base = capPiece.replace('+', '').toUpperCase(), ch = side ? base.toLowerCase() : base;
    const idx = after.handList(side).findIndex(h => h.ch === ch);
    S.fades.push({ piece: capPiece, cell: capCell, t0: S.now + dur * 0.6, toPx: handSlotXY(side, idx), handCh: ch });
  } else if (capPiece) S.fades.push({ piece: capPiece, cell: capCell, t0: S.now + dur * 0.7 });
  more.forEach(([cell, piece], i) => S.fades.push({ piece, cell, t0: S.now + dur * 0.7 + (i + 1) * 0.08 }));
  return dur;
}
function moveSound(m, capPiece) {
  if (m.kind === MV_CASTLE_K || m.kind === MV_CASTLE_Q) sfx('castle');
  else if (capPiece) sfx('capture');
  else sfx('move');
}

function commitMove(m, dropPx) {
  const s = S.session, pos = s.pos;
  const [capCell, capPiece, moreCaps] = captureOf(pos, m);
  const rec = s.play(m);
  if (!rec) return;
  const dur = queueAnims(m, capCell, capPiece, pos, dropPx, moreCaps);
  select(-1); S.drag = null; S.promo = null;
  // sound, feel, effects
  const check = s.pos.inCheck();
  moveSound(m, capPiece);
  if (capPiece && !(m.kind === MV_CASTLE_K || m.kind === MV_CASTLE_Q)) { buzz(18); burst(cellCenter(capCell), 14, ['#e8c792', '#9a6136', '#fff0c2'], 1); }
  for (const [c2] of moreCaps || []) burst(cellCenter(c2), 14, ['#e8c792', '#1e8cff', '#fff0c2'], 1);
  if (m.shield) { showToast('SHIELDWALL!', '#7cc4ff'); S.shake = 0.3; buzz([25, 40, 25]); }
  else if (moreCaps && moreCaps.length) showToast(moreCaps.length === 1 ? 'DOUBLE CAPTURE!' : 'TRIPLE CAPTURE!', '#7cc4ff');
  if (s.result && s.result.reason === 'fort') { showToast('EDGE FORT!', PAL.goldLight); burst(cellCenter(s.pos.kings[1]), 40, ['#fff3b0', '#f0b429', '#1e8cff', '#ffffff'], 1.6); }
  if (s.result && s.result.reason === 'encircled') { showToast('ENCIRCLED!', '#7cc4ff'); S.shake = 0.35; buzz([30, 50, 30]); }
  if (s.result && s.result.reason === 'taflRepeat') showToast('REPEATED!', '#ff8a6a');
  if (m.kingCap) { S.shake = 0.35; buzz([30, 50, 30]); }
  if (s.result && s.result.reason === 'escape') burst(cellCenter(m.to), 40, ['#fff3b0', '#f0b429', '#1e8cff', '#ffffff'], 1.6);
  if (m.promo) { sfx('promote', 0.9, 0.05); burst(cellCenter(m.to), 30, ['#fff0c2', '#e3b55a', '#ffffff'], 1.4); showToast('PROMOTED!', PAL.goldLight); }
  if (m.drop) { sfx('tick', 0.8); burst(cellCenter(m.to), 12, ['#fff0c2', uiTheme().main, '#ffffff'], 0.8); }
  // a wrong lesson move is about to slide back: no CHECK! fanfare for it
  const wrongLesson = S.lesson && !S.lesson.replying && S.lesson.run.kind === 'move' && !S.lesson.run.matches(s.moves[s.moves.length - 1]);
  if (check && !s.result && !wrongLesson) { sfx('check', 1, 0.08); buzz([20, 40, 20]); showToast('CHECK!', '#ff8a6a'); S.shake = 0.25; }
  if (S.lesson && S.lesson.run.kind === 'game') {
    S.lesson.hint = null;
    if (s.result) beginOver(false); else maybeStartAI();
    return;
  }
  if (S.lesson) { if (!S.lesson.replying) lessonMoved(m, s.moves[s.moves.length - 1]); return; }
  if (s.mode === 'lan') lanMoved(s); else storeGame(S.slot, s);
  if (s.result) beginOver(false);
  else if (SAVE.autoFlip && s.mode === 'pass') S.autoFlipAt = S.now + CFG.autoFlipDelay + dur;
  maybeStartAI();
}

function undoMove() {
  const s = S.session;
  if (!s || !s.moves.length || s.mode === 'lan' || (S.lesson && S.lesson.run.kind !== 'game')) { sfx('nope'); return; }
  if (S.lesson) { S.lesson.run.slips++; S.lesson.hint = null; }
  // against the computer: stop its thinking and take back to your own turn (your move and its reply)
  S.ai = null; S.review = null; S.list = null;
  s.undo();
  if (isAI() && s.turn !== s.meta.human && s.moves.length) s.undo();
  S.over = null; S.anims = []; S.fades = []; select(-1); S.promo = null; S.fx = [];
  sfx('move', 0.6);
  if (!S.lesson) storeGame(S.slot, s);
  if (SAVE.autoFlip && s.mode === 'pass') S.autoFlipAt = S.now + 0.15;
  maybeStartAI();
}
/** Lesson game lost or drawn: back to the starting position. */
function lessonGameRetry() {
  const run = S.lesson.run;
  S.ai = null; S.over = null; S.review = null; S.list = null;
  run.restartStep(); S.session = run.session; S.anims = []; S.fades = []; S.fx = []; select(-1); S.lesson.hint = null;
  sfx('castle', 0.8);
}

// ================================================================== lessons (the runner's rules are LessonRun in game.js)
/** Lessons belong to a game: vid defaults to the lesson or map you came from. */
function startLesson(idx, vid) {
  vid = vid || (S.lesson && S.lesson.run.variant) || (S.map && S.map.vid) || 'chess';
  useVariant(vid);
  const run = new LessonRun(vid, LESSONS[vid][idx]);
  S.lesson = { run, idx, phase: 'read', msg: null, hint: null, done: null, stepT0: S.now };
  S.screen = 'game'; S.setup = null; S.ai = null; S.review = null; S.list = null; S.over = null; S.promo = null;
  S.fx = []; S.toast = null; S.orient = 0; S.flip = null; S.autoFlipAt = 0;
  enterLessonStep(true);
  sfx('castle', 0.8);
}
function enterLessonStep(fresh) {
  const Ls = S.lesson, run = Ls.run;
  if (fresh) { S.session = run.session; S.anims = []; S.fades = []; }
  select(-1); S.drag = null; S.over = null;
  Ls.phase = run.kind === 'read' ? 'read' : 'play';
  Ls.stepT0 = S.now; Ls.msg = null; Ls.hint = null;
  if (run.intro) { // the other side moves first (en passant)
    Ls.phase = 'reply';
    const s = S.session;
    setTimeoutFx(0.9, () => {
      if (S.lesson !== Ls || S.session !== s || !run.intro) return;
      const m = s.legal().find(x => s.pos.moveId(x) === run.intro);
      Ls.replying = true; commitMove(m); Ls.replying = false;
      run.introDone(); Ls.phase = 'play';
    });
  }
  if (run.kind === 'game') { sfx('castle', 0.8); maybeStartAI(); }
  // a new real-game situation gets announced
  const own = run.step.part;
  if (own && /^SITUATION/.test(own)) { showToast(own.replace(/ OF \d+$/, ''), PAL.goldLight); sfx('tick'); }
}
function advanceLesson() {
  const run = S.lesson.run, fresh = run.next();
  if (run.complete) finishLesson(); else enterLessonStep(fresh);
}
/** The player's move in a lesson: right, wrong (slides back), or progress toward a goal. */
function lessonMoved(m, id) {
  const Ls = S.lesson, run = Ls.run, s = S.session;
  Ls.hint = null;
  const r = run.played(id);
  if (r === 'wrong') {
    Ls.phase = 'wrong';
    Ls.msg = { text: run.step.wrong || (run.step.show ? 'Not quite. Aim for the glowing square.' : 'Not that one. Have another go.'), bad: true, t0: S.now };
    sfx('nope', 0.7); buzz(40);
    setTimeoutFx(0.6, () => {
      if (S.lesson !== Ls || S.session !== s) return;
      const piece = s.pos.pieceAt(m.to);
      s.undo();
      if (m.drop) { S.anims = []; S.fades = [{ piece, cell: m.to, t0: S.now }]; } // a drop fades back into the hand
      else { S.anims = [{ piece, from: m.to, to: m.from, t0: S.now, dur: 0.2 }]; S.fades = []; }
      Ls.phase = 'play';
    });
    return;
  }
  const finish = () => {
    if (r === 'done') {
      Ls.phase = 'good'; Ls.msg = { text: run.step.good || 'Well done!', t0: S.now };
      sfx('good', 0.9, 0.12); buzz(25);
      if (s.result && s.result.reason === 'checkmate') { showToast('CHECKMATE!', PAL.goldLight); sfx('promote', 0.8, 0.05); S.shake = 0.25; }
      if (s.result && ['escape', 'kingCaptured', 'fort', 'encircled'].includes(s.result.reason)) { showToast({ escape: 'ESCAPED!', kingCaptured: 'KING TAKEN!', fort: 'EDGE FORT!', encircled: 'ENCIRCLED!' }[s.result.reason], PAL.goldLight); sfx('promote', 0.8, 0.05); S.shake = 0.25; }
      burst(cellCenter(m.to), 28, ['#fff0c2', '#e3b55a', '#ffffff'], 1.2);
      setTimeoutFx(CFG.lessonStepPause, () => { if (S.lesson === Ls) advanceLesson(); });
    } else {
      Ls.phase = 'play';
      if (run.step.par && run.stepMoves === run.step.par) Ls.msg = { text: `That's ${run.step.par} moves already. Keep going, or tap RESTART to try a shorter way.`, bad: true, t0: S.now };
    }
  };
  const reply = run.reply();
  if (reply) {
    Ls.phase = 'reply';
    setTimeoutFx(CFG.lessonReplyDelay, () => {
      if (S.lesson !== Ls || S.session !== s) return;
      const rm = s.legal().find(x => s.pos.moveId(x) === reply);
      Ls.replying = true; commitMove(rm); Ls.replying = false;
      finish();
    });
  } else { if (!s.result) s.passTurn(); finish(); }
}
function lessonHint() {
  const Ls = S.lesson, run = Ls.run;
  if (Ls.phase !== 'play' || run.noHints) return;
  if (run.kind === 'game') {
    const s = S.session;
    if (s.result || !humanTurn() || Ls.hint) { sfx('nope'); return; }
    const found = aiThinkNow(new VARIANTS[s.variant](s.pos.toString()), CFG.lessonHintLevel, s.pos.historyHashes()).best;
    const m = found && s.legal().find(x => s.pos.sameMove(x, found));
    if (!m) return;
    run.slips++;
    const [hf, ht] = moveCells(s.pos.moveId(m));
    Ls.hint = { from: hf, to: ht, t0: S.now };
    if (m.drop || m.promo) Ls.msg = { text: m.drop ? `Try dropping the ${SHOGI_NAMES[SG_LETTERS[m.drop]].toLowerCase()} from your hand on ${G9.name(m.to)}.` : 'Try this move, and promote.', t0: S.now, hint: true };
    showToast(m.drop ? 'DROP THE ' + SHOGI_NAMES[SG_LETTERS[m.drop]].toUpperCase() : m.promo ? 'TRY THIS · PROMOTE' : 'TRY THIS', PAL.goldLight); sfx('tick');
    return;
  }
  const id = run.hint();
  if (S.session !== run.session) { S.session = run.session; S.anims = []; S.fades = []; select(-1); }
  const [from, to] = moveCells(id);
  Ls.hint = { from, to, t0: S.now };
  const text = from < 0 ? `Hint: drop the ${SHOGI_NAMES[id[0]].toLowerCase()} from your hand on ${L.grid.name(to)}.`
    : `Hint: move the piece on ${L.grid.name(from)} to ${L.grid.name(to)}${id.endsWith('+') ? ', and promote it' : ''}.`;
  Ls.msg = { text, t0: S.now, hint: true };
  sfx('tick');
}
function lessonRestart() {
  const Ls = S.lesson;
  if (Ls.phase !== 'play' && Ls.phase !== 'wrong') return;
  Ls.run.restartStep();
  S.session = Ls.run.session; S.anims = []; S.fades = []; select(-1);
  Ls.msg = null; Ls.hint = null; Ls.phase = 'play';
  sfx('whoosh', 0.6);
}
function finishLesson() {
  const Ls = S.lesson, run = Ls.run, id = run.def.id;
  if (run.kind === 'game') run.gameWon(Math.ceil(S.session.moves.length / 2));
  const prev = (SAVE.lessons[id] || {}).stars || 0;
  const was = COSMETICS.music.filter(m => cosmeticOpen('music', m.id, SAVE.lessons)).map(m => m.id);
  SAVE.lessons[id] = { stars: Math.max(prev, run.stars) }; saveNow();
  Ls.phase = 'done'; S.over = null; S.ai = null; S.review = null; S.list = null;
  // a music track these stars just won, if any
  const track = COSMETICS.music.find(m => !was.includes(m.id) && cosmeticOpen('music', m.id, SAVE.lessons)) || null;
  Ls.done = { t0: S.now + 0.4, stars: run.stars, track };
  if (track) setTimeoutFx(3.2, () => { sfx('promote', 0.7); buzz(30); });
  setTimeoutFx(0.4, () => { sfx('fanfare', 0.9); buzz([40, 60, 40, 60, 160]); for (let k = 0; k < 3; k++) setTimeoutFx(k * 0.3, () => confetti(70)); });
  for (let k = 0; k < run.stars; k++) setTimeoutFx(1.6 + k * 0.38, () => { sfx('star' + k); buzz(30); const p = starPos(k); burst(p, 22, ['#fff0c2', '#ffd27a', '#ffffff'], 1.1); });
}

// ================================================================== the campaign map
// A winding path down through the three tiers. Tap a lesson for its card; the Basics boss can be challenged early.
const MAP_ROW = 86, MAP_BANNER = 96, MAP_BOSS = 104; // heights in units
/** Campaign rewards are remembered per game (chess keeps its original keys). */
const rewardKey = (vid, k) => (vid === 'chess' ? '' : vid + '.') + 'tier' + (k + 1);
/** What beating each tier's boss means, per game. */
const TIER_BOSS = { shogi: ['Pass the drops and checkmate test'] }; // where a game's boss differs from CAMPAIGN's
const tierBoss = (k, vid) => (TIER_BOSS[vid] || [])[k] || CAMPAIGN.tiers[k].boss;
function openMap(focus, vid) {
  vid = vid || (S.lesson && S.lesson.run.variant) || (S.map && S.map.vid) || 'chess';
  if (THEME_ORDER.indexOf(vid) >= 0) S.car.i = THEME_ORDER.indexOf(vid);
  S.screen = 'map'; S.lesson = null; S.over = null; S.ai = null; S.review = null; S.list = null; S.promo = null; S.setup = null; S.pick = null;
  S.toast = null; S.anims = []; S.fades = [];
  const st = campaignState(vid, SAVE.lessons);
  S.map = { vid, scroll: 0, drag: null, sel: -1, selT0: 0, reward: null, t0: S.now };
  const lay = mapLayout();
  const fi = focus !== undefined ? focus : st.current >= 0 ? st.current : 0;
  S.map.scroll = clamp(lay.nodes[fi].y - lay.viewH * 0.45, 0, lay.maxScroll);
  // a tier finished for the first time: its reward ceremony
  st.tiers.forEach((t, k) => {
    const key = rewardKey(vid, k);
    if (t.complete && !SAVE.rewards[key] && !S.map.reward) {
      SAVE.rewards[key] = true; saveNow();
      S.map.reward = { tier: k, t0: S.now + 0.3 };
      setTimeoutFx(0.3, () => { sfx('fanfare', 1); buzz([40, 60, 40, 60, 200]); for (let i = 0; i < 4; i++) setTimeoutFx(i * 0.3, () => confetti(80)); });
      setTimeoutFx(1.9, () => { sfx('star2'); burst([L.W / 2, L.H * 0.42], 40, [uiTheme().main, '#ffffff', UI_INK], 1.6); });
    }
  });
}
/** Node and banner positions in content space (y measured from the top of the scrolling area). */
function mapLayout() {
  const u = L.u, W = L.W, top = L.safeTop + 64 * u, bottom = L.H - L.safeBottom;
  const viewH = bottom - top;
  const nodes = [], banners = [];
  let y = 10 * u, j = 0;
  CAMPAIGN.tiers.forEach((t, k) => {
    banners.push({ k, y }); y += MAP_BANNER * u;
    for (let i = t.from; i <= t.to; i++) {
      const boss = i === t.to;
      if (boss) y += 14 * u;
      const x = boss ? W / 2 : W / 2 + Math.sin(j * 1.05 + 0.6) * Math.min(96 * u, W * 0.26);
      nodes.push({ i, x, y: y + (boss ? 40 : 34) * u, r: (boss ? 34 : 24) * u });
      y += (boss ? MAP_BOSS + 20 : MAP_ROW) * u; j++;
    }
    y += 10 * u;
  });
  return { top, viewH, nodes, banners, height: y, maxScroll: Math.max(0, y - viewH + 170 * u) };
}
function mapStarTotal(st) { return st.nodes.reduce((a, n) => a + n.stars, 0); }

function drawMap(c) {
  const u = L.u, W = L.W, M = S.map, T = uiTheme(), st = campaignState(M.vid, SAVE.lessons), lay = mapLayout();
  M.scroll = clamp(M.scroll, 0, lay.maxScroll);
  const top = lay.top, sy = y => top + y - M.scroll; // content y -> screen y
  drawThemeBackground(c, T.id);
  // tap anywhere empty to close the card
  S.buttons.push({ id: 'map_bg', r: [0, top, W, lay.viewH], fn: () => { if (M.sel >= 0) { M.sel = -1; sfx('tick', 0.5); } } });
  c.save(); c.beginPath(); c.rect(0, top, W, lay.viewH); c.clip();
  // the road between lessons: solid black where you've been, dashed ahead
  for (let n = 1; n < lay.nodes.length; n++) {
    const a = lay.nodes[n - 1], b = lay.nodes[n], walked = st.nodes[n - 1].done && (st.nodes[n].done || st.nodes[n].open);
    const ay = sy(a.y), by = sy(b.y);
    if (by < top - 60 * u || ay > top + lay.viewH + 60 * u) continue;
    const mx = (a.x + b.x) / 2 + (b.x > a.x ? -1 : 1) * 20 * u, my = (ay + by) / 2;
    c.beginPath(); c.moveTo(a.x, ay); c.quadraticCurveTo(mx, my, b.x, by);
    if (walked) { c.setLineDash([]); c.lineWidth = 7 * u; c.strokeStyle = UI_INK; c.stroke(); c.lineWidth = 2 * u; c.strokeStyle = UI_WHITE; }
    else { c.setLineDash([4 * u, 8 * u]); c.lineWidth = 4 * u; c.strokeStyle = 'rgba(11,11,13,0.45)'; }
    c.lineCap = 'butt'; c.stroke();
  }
  c.setLineDash([]);
  // tier banners: black slabs with the tier number in a colour tag
  for (const b of lay.banners) {
    const y = sy(b.y) + 8 * u, t = CAMPAIGN.tiers[b.k], ts = st.tiers[b.k];
    if (y > top + lay.viewH || y + MAP_BANNER * u < top) continue;
    const bw = Math.min(W - 32 * u, 326 * u), bx = W / 2 - bw / 2 - 2 * u, bh = 68 * u;
    uiCard(c, bx, y, bw, bh, ts.reached ? 'off' : 'locked', 8 * u);
    const tierStars = st.nodes.filter(n => n.tier === b.k).reduce((a, n) => a + n.stars, 0), max = (t.to - t.from + 1) * 3;
    uiTag(c, `TIER ${t.n}`, bx + 14 * u, y, 11 * u, { ang: -0.05, bg: ts.reached ? T.main : '#3a3a42', color: ts.reached ? T.on : UI_WHITE });
    headText(c, t.name.toUpperCase(), bx + 20 * u, y + 32 * u, 22 * u, { ang: -0.03, color: ts.reached ? UI_WHITE : 'rgba(255,255,255,0.4)', shadow: ts.reached ? T.deep : null, spacing: 0.5 * u });
    text(c, t.desc, bx + 20 * u, y + 54 * u, 11 * u, { align: 'left', font: F_UI, weight: 500, color: ts.reached ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.35)' });
    if (ts.complete) uiTag(c, 'COMPLETE ✓', bx + bw - 10 * u, y + 20 * u, 10 * u, { align: 'right', ang: -0.05, bg: UI_WHITE, color: UI_INK });
    else if (ts.reached) headText(c, `★ ${tierStars} / ${max}`, bx + bw - 14 * u, y + 20 * u, 14 * u, { align: 'right', color: T.main, spacing: 0.5 * u });
    else {
      uiLock(c, bx + bw - 24 * u, y + 20 * u, 9 * u);
      text(c, `Beat the Tier ${t.n - 1} boss`, bx + bw - 14 * u, y + 40 * u, 10 * u, { align: 'right', font: F_UI, weight: 500, color: 'rgba(255,255,255,0.45)' });
    }
  }
  // lessons
  for (const p of lay.nodes) {
    const n = st.nodes[p.i], y = sy(p.y);
    if (y < top - 80 * u || y > top + lay.viewH + 80 * u) continue;
    drawMapNode(c, p.x, y, p.r, n, p.i === st.current, M.sel === p.i);
    if (y > top && y < top + lay.viewH) S.buttons.push({ id: 'node' + p.i, r: [p.x - p.r - 8 * u, y - p.r - 8 * u, (p.r + 8 * u) * 2, (p.r + 8 * u) * 2 + 16 * u], fn: () => selectNode(p.i) });
    // label beside the node (or under the boss): white words with a black outline read on colour and silhouettes alike
    const def = n.def, name = def ? def.title.toUpperCase() : 'COMING SOON';
    c.save(); c.globalAlpha = n.open || n.done ? 1 : def ? 0.6 : 0.45;
    if (n.boss) {
      headText(c, (def ? 'BOSS · ' : '') + name, W / 2, y + p.r + 24 * u, 15 * u, { align: 'center', color: UI_WHITE, stroke: UI_INK, strokeW: 5 * u, spacing: 1 * u });
      if (n.skip) {
        const pulse = 0.5 + 0.5 * Math.sin(S.now * 4);
        c.save(); c.translate(W / 2, y + p.r + 48 * u); c.scale(1 + 0.05 * pulse, 1 + 0.05 * pulse);
        uiTag(c, 'SKIP AHEAD?', 0, 0, 11 * u, { align: 'center', ang: -0.04, bg: UI_INK, color: pulse > 0.5 ? UI_WHITE : T.main });
        c.restore();
      } else if (n.done) drawStarRow(c, W / 2, y + p.r + 46 * u, n.stars, 7 * u);
    } else {
      const right = p.x < W / 2 + 10 * u, lx = right ? p.x + p.r + 14 * u : p.x - p.r - 14 * u;
      uiTag(c, `LESSON ${p.i + 1}`, lx, y - 11 * u, 8.5 * u, { align: right ? 'left' : 'right', ang: -0.05, bg: UI_INK, color: n.open || n.done ? T.main : UI_WHITE });
      headText(c, name, lx, y + 8 * u, 15 * u, { align: right ? 'left' : 'right', ang: -0.03, color: UI_WHITE, stroke: UI_INK, strokeW: 5 * u, spacing: 0.4 * u });
      if (n.done) drawStarRow(c, right ? lx + 21 * u : lx - 21 * u, y + 28 * u, n.stars, 6.5 * u);
    }
    c.restore();
  }
  c.restore();
  // header: a black slab cut on a slant, with the title and your star count
  const hb = top;
  c.fillStyle = UI_INK; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, hb - 14 * u); c.lineTo(0, hb - 2 * u); c.closePath(); c.fill();
  c.strokeStyle = UI_WHITE; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(0, hb + 3 * u); c.lineTo(W, hb - 9 * u); c.stroke();
  uiBack(c, 'map_menu', 'MENU', 12 * u, L.safeTop + 12 * u, () => { sfx('click'); toTitle(); });
  headText(c, 'CAMPAIGN', 96 * u, L.safeTop + 26 * u, 27 * u, { ang: -0.05, color: UI_WHITE, shadow: T.deep, spacing: 1 * u });
  uiTag(c, THEMES[M.vid].name, 100 * u, L.safeTop + 50 * u, 9 * u, { ang: -0.05, bg: T.main, color: T.on });
  drawStar(c, W - 76 * u, L.safeTop + 22 * u, 10 * u, true, true);
  headText(c, `${mapStarTotal(st)}`, W - 60 * u, L.safeTop + 22 * u, 19 * u, { color: UI_WHITE });
  text(c, `/ ${Math.min(CAMPAIGN.size, (LESSONS[M.vid] || []).length) * 3}`, W - 60 * u, L.safeTop + 39 * u, 9.5 * u, { align: 'left', font: F_UI, weight: 600, color: T.main });
  if (M.sel >= 0) drawNodeCard(c, st);
  if (M.reward) drawTierReward(c);
}
function drawStarRow(c, x, y, n, r, dark) {
  for (let k = 0; k < 3; k++) drawStar(c, x + (k - 1) * r * 2.4, y, r, k < n, dark);
}
function drawMapNode(c, x, y, r, n, current, sel) {
  const u = L.u, T = uiTheme(), pulse = 0.5 + 0.5 * Math.sin(S.now * 4);
  if (n.boss) {
    // a big tilted diamond with the king's silhouette
    const s = r * 1.12, open = n.open || n.done;
    c.save(); c.translate(x, y); c.rotate(Math.PI / 4 - 0.12);
    if (sel || current) { c.fillStyle = UI_WHITE; c.globalAlpha = sel ? 1 : 0.5 + 0.5 * pulse; c.fillRect(-s - 6 * u, -s - 6 * u, s * 2 + 12 * u, s * 2 + 12 * u); c.globalAlpha = 1; }
    c.fillStyle = UI_INK; c.fillRect(-s + 6 * u, -s + 6 * u, s * 2, s * 2);
    c.fillStyle = n.done ? UI_WHITE : open ? UI_INK : '#2a2a30'; c.fillRect(-s, -s, s * 2, s * 2);
    c.strokeStyle = n.done ? UI_INK : open ? UI_WHITE : 'rgba(255,255,255,0.25)'; c.lineWidth = 2 * u; c.strokeRect(-s + 5 * u, -s + 5 * u, s * 2 - 10 * u, s * 2 - 10 * u);
    c.restore();
    const ks = r * 1.5, img = tintSil(mapSil(S.map.vid), ks, n.done ? UI_INK : open ? T.main : '#55555e');
    c.drawImage(img, x - img.width / 2, y - img.height / 2 - 2 * u);
    if (!n.open) uiLock(c, x + r * 0.85, y + r * 0.7, 9 * u);
    if (n.done) { c.fillStyle = T.main; slant(c, x + r * 0.55, y + r * 0.45, 22 * u, 20 * u, 3 * u); c.fill(); headText(c, '✓', x + r * 0.55 + 11 * u, y + r * 0.45 + 11 * u, 14 * u, { align: 'center', color: T.on }); }
    return;
  }
  const bounce = current ? Math.abs(Math.sin(S.now * 3)) * 4 * u : 0;
  y -= bounce;
  const s = r * 0.92, open = n.open || n.done;
  c.save(); c.translate(x, y); c.rotate(-0.12);
  if (sel) { c.fillStyle = UI_WHITE; slant(c, -s - 5 * u, -s - 5 * u, s * 2 + 10 * u, s * 2 + 10 * u, 4 * u); c.fill(); }
  else if (current) { const g = (6 + 4 * pulse) * u; c.strokeStyle = UI_WHITE; c.lineWidth = 3 * u; slant(c, -s - g, -s - g, s * 2 + g * 2, s * 2 + g * 2, 4 * u); c.stroke(); }
  if (n.def) { c.fillStyle = UI_INK; slant(c, -s + 5 * u, -s + 5 * u, s * 2, s * 2, 4 * u); c.fill(); }
  if (!n.def) { c.setLineDash([4 * u, 4 * u]); c.strokeStyle = 'rgba(11,11,13,0.55)'; c.lineWidth = 2.5 * u; slant(c, -s, -s, s * 2, s * 2, 4 * u); c.stroke(); c.setLineDash([]); }
  else {
    c.fillStyle = n.done ? UI_WHITE : open ? UI_INK : '#2a2a30'; slant(c, -s, -s, s * 2, s * 2, 4 * u); c.fill();
    if (open && !n.done) { c.strokeStyle = UI_WHITE; c.lineWidth = 1.5 * u; slant(c, -s + 4 * u, -s + 4 * u, s * 2 - 8 * u, s * 2 - 8 * u, 3 * u); c.stroke(); }
  }
  c.restore();
  if (n.def && !open) uiLock(c, x, y, 8 * u);
  else headText(c, n.def ? String(n.i + 1) : '?', x, y + 1 * u, 21 * u, { align: 'center', ang: -0.12, color: n.done ? UI_INK : n.def ? (current ? T.main : UI_WHITE) : 'rgba(11,11,13,0.5)' });
}
function drawLock(c, x, y, s) { uiLock(c, x, y, s); }
function selectNode(i) {
  const M = S.map;
  if (M.sel === i) { M.sel = -1; sfx('tick', 0.5); return; }
  M.sel = i; M.selT0 = S.now; sfx('click');
  // keep the chosen lesson above the card
  const lay = mapLayout(), p = lay.nodes[i], sy = lay.top + p.y - M.scroll, cardTop = L.H - L.safeBottom - 190 * L.u;
  if (sy + p.r + 40 * L.u > cardTop) M.scroll = clamp(M.scroll + sy + p.r + 40 * L.u - cardTop, 0, lay.maxScroll);
}
/** The card that slides up for the chosen lesson: what it is, your stars, and PLAY (or why it's locked). */
function drawNodeCard(c, st) {
  const u = L.u, W = L.W, M = S.map, T = uiTheme(), n = st.nodes[M.sel], def = n.def, t = CAMPAIGN.tiers[n.tier];
  const ch = 184 * u, slide = 1 - ease((S.now - M.selT0) / 0.25);
  const x = 14 * u, w = W - 30 * u, y = L.H - L.safeBottom - ch - 12 * u + slide * (ch + 30 * u);
  S.buttons.push({ id: 'card_bg', r: [x, y, w, ch], fn: null }); // taps on the card don't close it
  uiCard(c, x, y, w, ch, 'off', 10 * u);
  let kicker = `TIER ${t.n} · LESSON ${n.i + 1}`;
  if (n.boss) kicker = `TIER ${t.n} BOSS · LESSON ${n.i + 1}`;
  uiTag(c, kicker, x + 18 * u, y, 10 * u, { ang: -0.04, bg: n.skip ? UI_WHITE : T.main, color: n.skip ? UI_INK : T.on });
  const title = def ? def.title.toUpperCase() : 'COMING SOON';
  c.font = `700 ${28 * u}px ${F_HEAD}`;
  const tsz = Math.min(28 * u, 28 * u * (w - 44 * u) / c.measureText(title).width);
  headText(c, title, x + 22 * u, y + 40 * u, tsz, { ang: -0.03, color: UI_WHITE, shadow: T.deep, spacing: 0.5 * u });
  let line = def ? def.subtitle : 'This lesson is still being written.';
  const boss = tierBoss(n.tier, M.vid);
  if (n.skip) line = `${n.tier === 0 ? 'Already know how the pieces move? Skip the Basics' : `Feeling sure of yourself? Skip ahead`}: ${boss[0].toLowerCase() + boss.slice(1)} to complete Tier ${t.n}. The lessons stay open.`;
  else if (def && !n.open) {
    const ts = st.tiers[n.tier];
    line = ts.reached ? `Finish lesson ${n.i} to open this one.` : `Complete Tier ${t.n - 1} to open this tier.`;
    if (ts.reached && n.tier === 0) line += ` Or skip ahead: challenge the boss, lesson ${t.to + 1}.`;
  }
  c.font = `500 ${12.5 * u}px ${F_UI}`;
  const lines = wrapLines(c, line, w - 44 * u).slice(0, 3);
  lines.forEach((ln, i) => text(c, ln, x + 22 * u, y + 68 * u + i * 16 * u, 12.5 * u, { align: 'left', font: F_UI, weight: 500, color: 'rgba(255,255,255,0.8)' }));
  if (def && n.open && !n.skip) drawStarRow(c, x + w - 52 * u, y + 40 * u, n.stars, 8 * u, true);
  const by = y + ch - 64 * u;
  if (n.open) {
    const label = n.skip ? 'CHALLENGE THE BOSS' : n.done ? '↺ PLAY AGAIN' : n.boss ? 'FACE THE BOSS' : 'PLAY  ▸';
    button(c, 'card_play', [x + 20 * u, by, w - 44 * u, 48 * u], label, 20 * u, { hot: true }, () => startLesson(n.i));
  } else button(c, 'card_play', [x + 20 * u, by, w - 44 * u, 48 * u], def ? 'LOCKED' : 'COMING SOON', 18 * u, { disabled: true }, null);
}
/** The king silhouette a game's campaign map uses. */
const mapSil = vid => vid === 'shogi' ? 'shogiK' : vid === 'tafl' ? 'taflK' : 'chess:k';
/** A tier finished for the first time: big banner, the shield, and what it unlocked. */
function drawTierReward(c) {
  const u = L.u, W = L.W, T = uiTheme(), R = S.map.reward, t = S.now - R.t0, tier0 = CAMPAIGN.tiers[R.tier];
  // each game's tiers unlock its own boards
  const PZ = PRIZES[prizeVariant(S.map.vid)], boards = PZ ? COSMETICS[PZ.boards] : [];
  const tier = S.map.vid === 'chess' ? tier0 : Object.assign({}, tier0, { reward: (boards.find(b => b.tier === R.tier) || {}).id || null });
  if (t < 0) return;
  S.buttons.push({ id: 'reward_bg', r: [0, 0, W, L.H], fn: null });
  const fade = ease(t / 0.3), cy = L.H * 0.42;
  c.fillStyle = `rgba(11,11,13,${0.9 * fade})`; c.fillRect(0, 0, W, L.H);
  // colour slashes sweep across behind the emblem and the word
  showBand(c, cy - 120 * u, 150 * u, (t - 0.05) / 0.35, T.main, -0.16);
  showBand(c, cy + 18 * u, 70 * u, (t - 0.5) / 0.3, UI_WHITE, 0.05);
  // the emblem drops in: a tilted black diamond holding the king
  const st = ease((t - 0.2) / 0.45), sc = 1.8 - 0.8 * st;
  if (st > 0) {
    c.save(); c.globalAlpha = st; c.translate(W / 2, cy - 124 * u); c.scale(sc, sc);
    c.save(); c.rotate(Math.PI / 4 + Math.sin(S.now * 1.5) * 0.04);
    const s = 56 * u;
    c.fillStyle = UI_WHITE; c.fillRect(-s - 7 * u, -s - 7 * u, s * 2 + 14 * u, s * 2 + 14 * u);
    c.fillStyle = UI_INK; c.fillRect(-s, -s, s * 2, s * 2);
    c.restore();
    const img = tintSil(mapSil(S.map.vid), 96 * u, T.main); c.drawImage(img, -img.width / 2, -img.height / 2 - 2 * u);
    c.restore();
  }
  c.globalAlpha = ease((t - 0.5) / 0.3);
  uiTag(c, `TIER ${tier.n}`, W / 2, cy - 46 * u, 14 * u, { align: 'center', ang: -0.05, bg: UI_INK, color: UI_WHITE });
  c.globalAlpha = 1;
  slamWord(c, 'COMPLETE', W / 2, cy + 16 * u, 54 * u, t, { delay: 0.7, shadow: T.main });
  const a2 = ease((t - 1.6) / 0.4);
  if (a2 > 0) {
    c.globalAlpha = a2;
    headText(c, `${tier.name.toUpperCase()} MASTERED`, W / 2, cy + 70 * u, 17 * u, { align: 'center', ang: -0.03, color: T.main, spacing: 2 * u });
    let y = cy + 116 * u;
    if (tier.reward) {
      const bw = 290 * u, bx = W / 2 - bw / 2;
      uiCard(c, bx, y - 26 * u, bw, 58 * u, 'on', 8 * u);
      const bd = boards.find(b => b.id === tier.reward), ps = 46 * u;
      c.drawImage(PZ.boardImg(bd.id, Math.round(ps)), bx + 12 * u, y - 20 * u, ps, ps);
      uiTag(c, 'NEW BOARD UNLOCKED', bx + 70 * u, y - 10 * u, 9 * u, { ang: -0.04, bg: UI_INK, color: T.main });
      headText(c, bd.name.toUpperCase(), bx + 72 * u, y + 14 * u, 18 * u, { color: UI_INK, spacing: 0.5 * u });
      y += 50 * u;
    }
    const next = CAMPAIGN.tiers[R.tier + 1];
    if (next) headText(c, (LESSONS[S.map.vid] || [])[next.from] ? `TIER ${next.n} · ${next.name.toUpperCase()} IS OPEN` : `TIER ${next.n} LESSONS COMING SOON`, W / 2, y + 8 * u, 13 * u, { align: 'center', color: UI_WHITE, spacing: 1.5 * u });
    c.globalAlpha = 1;
  }
  if (t > 2.2) {
    const bd = tier.reward && boards.find(b => b.id === tier.reward);
    if (bd) {
      button(c, 'reward_use', [W / 2 - 150 * u, cy + 196 * u, 300 * u, 50 * u], 'USE IT NOW', 20 * u, { hot: true }, () => { PZ.setBoard(bd.id); S.map.reward = null; sfx('promote'); });
      button(c, 'reward_ok', [W / 2 - 100 * u, cy + 258 * u, 200 * u, 38 * u], 'MAYBE LATER', 14 * u, {}, () => { S.map.reward = null; sfx('click'); });
    } else button(c, 'reward_ok', [W / 2 - 120 * u, cy + 190 * u, 240 * u, 50 * u], 'ONWARD  ▸', 20 * u, { hot: true }, () => { S.map.reward = null; sfx('click'); });
  }
}

// ================================================================== the style menu: boards, pieces, music
function openStyle(vid = 'chess') { S.screen = 'style'; S.style = { tab: 'boards', vid, t0: S.now, openT0: S.now, pop: null }; sfx('click'); sfx('slash', 0.6); }
const STYLE_TABS = [['boards', 'BOARDS'], ['pieces', 'PIECES'], ['music', 'MUSIC']];
function drawStyle(c) {
  const u = L.u, W = L.W, St = S.style, T = uiTheme(), lessons = SAVE.lessons;
  const top = L.safeTop + Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2);
  drawThemeBackground(c, T.id);
  uiHeader(c, 'STYLE', 'MAKE THE ACADEMY YOURS', top + 50 * u, (S.now - St.openT0) / 0.3);
  uiBack(c, 'style_menu', 'MENU', 12 * u, top + 10 * u, () => { sfx('click'); toTitle(); });
  // tabs: slanted, the open one white
  const tw = 104 * u, ty = top + 108 * u;
  STYLE_TABS.forEach(([id, label], i) => {
    const x = 20 * u + i * (tw + 6 * u), on = St.tab === id, pr = S.pressed === 'tab_' + id;
    c.save(); if (pr) c.translate(2 * u, 2 * u);
    uiCard(c, x, ty, tw, 36 * u, on ? 'on' : 'off', 7 * u);
    headText(c, label, x + tw / 2, ty + 18 * u, 17 * u, { align: 'center', color: on ? UI_INK : UI_WHITE, spacing: 1.5 * u });
    c.restore();
    S.buttons.push({ id: 'tab_' + id, r: [x, ty, tw, 36 * u], fn: () => { if (St.tab !== id) { St.tab = id; St.t0 = S.now; sfx('tick'); } } });
  });
  const PZ = prizeOf(St.vid), sg = St.vid === 'shogi', kind = St.tab === 'music' ? 'music' : PZ[St.tab];
  const y0 = ty + 56 * u, items = COSMETICS[kind];
  const appear = i => ease((S.now - St.t0 - i * 0.06) / 0.28);
  const status = (txt, x, y, state, good) => text(c, txt, x, y, 10 * u, { align: 'left', font: F_UI, weight: 700, color: good ? (state === 'on' ? T.deep : T.main) : uiInk(state)[1], spacing: 1 * u });
  if (St.tab === 'boards') {
    // 2 x 2 cards, each with a live preview, the right column dropped a little (a stagger, not a grid)
    const cw = Math.min(158 * u, (W - 44 * u) / 2), ch = cw + 50 * u;
    items.forEach((b, i) => {
      const col = i % 2, x = 18 * u + col * (cw + 14 * u), y = y0 + Math.floor(i / 2) * (ch + 14 * u) + col * 18 * u;
      const on = PZ.board() === b.id, open = cosmeticOpen(kind, b.id, lessons), state = on ? 'on' : open ? 'off' : 'locked', a = appear(i);
      c.save(); c.globalAlpha = a; c.translate((1 - a) * 50 * u, 0);
      uiCard(c, x, y, cw, ch, state, 6 * u);
      const ps = cw - 22 * u, img = PZ.boardImg(b.id, Math.round(ps));
      c.save(); if (!open) c.globalAlpha *= 0.3;
      c.drawImage(img, x + 11 * u, y + 11 * u, ps, ps);
      c.restore();
      if (!open) uiLock(c, x + cw / 2, y + 11 * u + ps / 2, 16 * u);
      if (on) { // a glint sweeping across the equipped board
        c.save(); c.beginPath(); c.rect(x + 11 * u, y + 11 * u, ps, ps); c.clip();
        const sx = x + ((S.now * 0.6) % 2.2 - 0.6) * ps, g = c.createLinearGradient(sx - 30 * u, 0, sx + 30 * u, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(x, y, cw, ps + 22 * u); c.restore();
      }
      headText(c, b.name.toUpperCase(), x + 12 * u, y + ps + 24 * u, (b.name.length > 12 ? 13 : 15) * u, { color: uiInk(state)[0], spacing: 0.5 * u });
      status(on ? 'EQUIPPED ✓' : open ? 'TAP TO USE' : `BEAT THE TIER ${b.tier + 1} BOSS`, x + 12 * u, y + ps + 41 * u, state, on || open);
      c.restore();
      S.buttons.push({ id: 'board_' + b.id, r: [x, y, cw, ch], fn: () => {
        if (!open) { St.pop = { text: `Beat the Tier ${b.tier + 1} boss to unlock ${b.name}.`, t0: S.now }; sfx('nope', 0.6); return; }
        if (on) return;
        PZ.setBoard(b.id);
        sfx('promote', 0.8); sfx('slash', 0.5); buzz(25);
        burst([x + cw / 2, y + 11 * u + ps / 2], 30, ['#ffffff', T.main, '#0b0b0d'], 1.2);
        St.pop = { text: `${b.name} equipped!`, t0: S.now, good: true };
      } });
    });
  } else if (St.tab === 'pieces') {
    // every style works in every game: one row per game it's won at (this game first), each card drawn in this game's shapes
    const games = ['chess', 'shogi', 'tafl', 'glinski'], here = prizeVariant(St.vid);
    games.sort((g1, g2) => (g1 === here ? -1 : g2 === here ? 1 : 0));
    const GAME_NAME = { chess: 'CHESS', shogi: 'SHOGI', tafl: 'HNEFATAFL', glinski: 'HEX CHESS' };
    const gap = 7 * u, cw = (W - 28 * u - 3 * gap) / 4, ch = 96 * u, rowH = ch + 24 * u;
    let n = 0;
    games.forEach((g, row) => {
      const ry = y0 + row * rowH;
      const list = PIECE_SETS.filter(p => (p.game ? p.game === g : p.home === g && g !== 'glinski'));
      headText(c, g === here ? `WON AT ${GAME_NAME[g]} · THIS GAME` : `WON AT ${GAME_NAME[g]}`, 16 * u, ry + 7 * u, 11 * u, { color: g === here ? T.main : UI_WHITE, spacing: 1.2 * u });
      list.forEach((it, j) => {
        const x = 14 * u + j * (cw + gap), y = ry + 18 * u, i = n++;
        const open = cosmeticOpen(kind, it.id, lessons), on = PZ.piece() === it.id, state = on ? 'on' : open ? 'off' : 'locked', a = appear(i);
        const lv = it.level && CFG.aiLevels.find(l => l.id === it.level), [ink] = uiInk(state);
        c.save(); c.globalAlpha = a; c.translate(0, (1 - a) * 30 * u);
        uiCard(c, x, y, cw, ch, state, 6 * u);
        // a little line-up in this game's shapes
        const ps = Math.round(cw * 0.46), step = (cw - 8 * u - ps) / 2;
        c.save(); if (!open) c.globalAlpha *= 0.3;
        PZ.lineup(it.id, ps).forEach((img, k) => c.drawImage(img, x + 4 * u + k * step, y + 6 * u, ps, ps));
        c.restore();
        if (!open) uiLock(c, x + cw / 2, y + 6 * u + ps / 2, 10 * u);
        const nm = it.name.toUpperCase(), fs = Math.min(11.5 * u, (cw - 10 * u) / (nm.length * 0.6));
        headText(c, nm, x + 6 * u, y + ps + 18 * u, fs, { color: ink, spacing: 0.3 * u });
        status(on ? 'ON ✓' : open ? 'TAP TO USE' : `BEAT ${lv.name.toUpperCase()}`, x + 6 * u, y + ps + 34 * u, state, on || open);
        c.restore();
        S.buttons.push({ id: 'pieces_' + it.id, r: [x, y, cw, ch], fn: () => {
          if (!open) { St.pop = { text: `Beat ${lv.name} at ${GAME_NAME[it.game][0] + GAME_NAME[it.game].slice(1).toLowerCase()} (VS COMPUTER) to win ${it.name}.`, t0: S.now }; sfx('nope', 0.6); return; }
          if (on) return;
          PZ.setPieces(it.id);
          sfx('promote', 0.8); sfx('slash', 0.5); buzz(25);
          burst([x + cw / 2, y + ch / 2], 26, ['#ffffff', T.main, '#0b0b0d'], 1.1);
          St.pop = { text: `${it.name} pieces equipped!`, t0: S.now, good: true };
        } });
      });
    });
    const ty2 = y0 + games.length * rowH;
    if (sg) {
      uiButton(c, 'kanji', [30 * u, ty2 + 2 * u, 250 * u, 40 * u], SAVE.shogiKanji ? 'FACES: KANJI' : 'FACES: LEARNER ICONS', 16 * u, { align: 'center', sub: 'TAP TO SWITCH' }, toggleKanji);
    } else uiTag(c, 'BEAT SQUIRE, KNIGHT AND MASTER IN EACH GAME TO WIN ITS STYLES', 18 * u, ty2 + 10 * u, 9 * u, { ang: -0.03 });
  } else {
    // music: Study Hall on top, then a row per game (this game first) of the three tracks its stars win; tap to play
    const games = ['chess', 'shogi', 'tafl', 'glinski'], here = prizeVariant(St.vid);
    games.sort((g1, g2) => (g1 === here ? -1 : g2 === here ? 1 : 0));
    const GAME_NAME = { chess: 'CHESS', shogi: 'SHOGI', tafl: 'HNEFATAFL', glinski: 'HEX CHESS' };
    const gameName = g => GAME_NAME[g][0] + GAME_NAME[g].slice(1).toLowerCase();
    const MOOD = { jazzy: 'JAZZY', upbeat: 'UPBEAT', culture: 'FROM ITS WORLD' };
    let n = 0;
    const card = (it, x, y, cw, ch, wide) => {
      const open = cosmeticOpen('music', it.id, lessons), sel = SAVE.track === it.id, playing = sel && SAVE.music && MUSIC.track === it.id;
      const state = sel ? 'on' : open ? 'off' : 'locked', [ink, soft] = uiInk(state), a = appear(n++);
      const have = it.game ? gameStars(it.game, lessons) : 0;
      c.save(); c.globalAlpha = a; c.translate(0, (1 - a) * 30 * u);
      uiCard(c, x, y, cw, ch, state, 6 * u);
      const is = wide ? 34 * u : 26 * u, ix = x + 8 * u + is / 2, iy = wide ? y + ch / 2 : y + 8 * u + is / 2;
      c.fillStyle = sel ? UI_INK : T.main; slant(c, ix - is / 2, iy - is / 2, is, is, 4 * u); c.fill();
      if (playing) { // a little dancing equalizer
        for (let k = 0; k < 4; k++) {
          const h = (is * 0.18 + is * 0.4 * Math.abs(Math.sin(S.now * (3 + k * 1.3) + k * 1.7)));
          c.fillStyle = k % 2 ? UI_WHITE : T.main; c.fillRect(ix - is * 0.32 + k * is * 0.17, iy + is * 0.3 - h, is * 0.12, h);
        }
      } else if (open) headText(c, '♪', ix, iy + 1 * u, is * 0.6, { align: 'center', color: sel ? T.main : UI_INK });
      else uiLock(c, ix, iy, is * 0.38);
      const nm = it.name.toUpperCase();
      if (wide) {
        const tx = x + 16 * u + is;
        headText(c, nm, tx, y + 19 * u, 16 * u, { color: ink, spacing: 0.5 * u });
        status(playing ? 'NOW PLAYING · FREE' : sel ? 'SELECTED · MUSIC IS OFF' : 'TAP TO PLAY · FREE', tx, y + 37 * u, state, true);
      } else {
        text(c, MOOD[it.mood], x + 14 * u + is, iy, 8.5 * u, { align: 'left', font: F_UI, weight: 800, color: soft, spacing: 0.8 * u });
        const fs = Math.min(12 * u, (cw - 12 * u) / (nm.length * 0.6));
        headText(c, nm, x + 7 * u, y + is + 24 * u, fs, { color: ink, spacing: 0.3 * u });
        status(playing ? 'NOW PLAYING' : sel ? 'MUSIC IS OFF' : open ? 'TAP TO PLAY' : `★ ${have} / ${it.stars}`, x + 7 * u, y + is + 41 * u, state, sel || open);
      }
      c.restore();
      S.buttons.push({ id: 'track_' + it.id, r: [x, y, cw, ch], fn: () => {
        if (!open) { St.pop = { text: `Earn ${it.stars} stars in the ${gameName(it.game)} lessons to unlock ${it.name}. You have ${have}.`, t0: S.now }; sfx('nope', 0.6); return; }
        if (playing) return;
        SAVE.track = it.id; SAVE.music = true; saveNow(); audioUnlock(); musicApply(); sfx('click');
        St.pop = { text: `Now playing: ${it.name}`, t0: S.now, good: true };
      } });
    };
    card(items.find(m => !m.game), 14 * u, y0, W - 28 * u, 48 * u, true);
    const gap = 7 * u, cw = (W - 28 * u - 2 * gap) / 3, ch = 82 * u, rowH = ch + 22 * u, r0 = y0 + 58 * u;
    games.forEach((g, row) => {
      const ry = r0 + row * rowH;
      headText(c, `${GAME_NAME[g]} · ★ ${gameStars(g, lessons)}${g === here ? ' · THIS GAME' : ''}`, 16 * u, ry + 7 * u, 11 * u, { color: g === here ? T.main : UI_WHITE, spacing: 1.2 * u });
      items.filter(m => m.game === g).forEach((it, j) => card(it, 14 * u + j * (cw + gap), ry + 16 * u, cw, ch, false));
    });
    const by = r0 + games.length * rowH + 4 * u;
    uiButton(c, 'music_toggle', [40 * u, by, 190 * u, 44 * u], SAVE.music ? 'MUSIC ON' : 'MUSIC OFF', 19 * u, { hot: SAVE.music, align: 'center' }, () => {
      SAVE.music = !SAVE.music; saveNow(); audioUnlock(); musicApply(); sfx('click');
    });
    uiTag(c, "EARN STARS IN A GAME'S LESSONS TO WIN ITS TRACKS · THEY PLAY EVERYWHERE", 18 * u, by + 62 * u, 8.5 * u, { ang: -0.03 });
  }
  uiPop(c, St.pop);
}

// ================================================================== looking back: the move list and review
// S.review = { ply, pos }: the board shows the game after `ply` moves (a separate copy; the live game goes on).
const viewPos = () => S.review ? S.review.pos : S.session.pos;
const viewMoves = () => S.review ? S.session.moves.slice(0, S.review.ply) : S.session.moves;

function openReview(ply) {
  const s = S.session, prev = S.review;
  ply = clamp(ply, 0, s.moves.length);
  const pos = new VARIANTS[s.variant](s.start);
  for (let i = 0; i < ply; i++) pos.aiDo(pos.parseMove(s.moves[i]));
  S.review = { ply, pos };
  select(-1); S.drag = null; S.promo = null; S.anims = []; S.fades = [];
  // one step forward: play the move out on the board
  if (prev && ply === prev.ply + 1) {
    const m = prev.pos.parseMove(s.moves[ply - 1]), [capCell, capPiece] = captureOf(prev.pos, m);
    queueAnims(m, capCell, capPiece, pos);
    moveSound(m, capPiece);
  } else sfx('tick', 0.7);
}
function closeReview() { if (!S.review) return; S.review = null; S.anims = []; S.fades = []; sfx('click'); }
function stepReview(d) {
  const n = S.session.moves.length;
  const from = S.review ? S.review.ply : n;
  if (from + d < 0 || from + d > n) { sfx('nope', 0.5); return; }
  openReview(from + d);
}
function openMoveList() {
  if (!S.session.moves.length) { sfx('nope', 0.5); return; }
  S.list = { t0: S.now, scroll: Infinity, drag: null };
  sfx('click');
}

const LIST_ROW = 34;
function listRect() {
  const u = L.u, top = L.plateTop + 2 * u;
  return { x: L.bx, y: top, w: L.bw, h: L.btnY - top - 4 * u, head: 64 * u };
}
function drawMoveList(c) {
  const u = L.u, s = S.session, T = uiTheme(), R = listRect(), t = ease((S.now - S.list.t0) / 0.22);
  c.fillStyle = `rgba(11,11,13,${0.6 * t})`; c.fillRect(0, 0, L.W, L.H);
  S.buttons.push({ id: 'list_bg', r: [0, 0, L.W, L.H], fn: () => { S.list = null; sfx('tick'); } });
  c.save(); c.globalAlpha = t; c.translate((1 - t) * 60 * u, 0);
  uiCard(c, R.x, R.y, R.w, R.h, 'off', 8 * u);
  S.buttons.push({ id: 'list_panel', r: [R.x, R.y, R.w, R.h], fn: null });
  headText(c, 'MOVES', R.x + R.w / 2, R.y + 25 * u, 24 * u, { align: 'center', ang: -0.04, color: UI_WHITE, shadow: T.deep, spacing: 2 * u });
  uiChip(c, 'list_x', '✕', R.x + R.w - 48 * u, R.y + 10 * u, 34 * u, () => { S.list = null; sfx('tick'); });
  uiChip(c, 'list_start', '⏮ START', R.x + 14 * u, R.y + 10 * u, 74 * u, () => { openReview(0); S.list = null; }, { size: 11 * u });
  // the rows: move number, White's move, Black's move (scrolls by dragging)
  const vy = R.y + R.head, vh = R.h - R.head - 10 * u, rowH = LIST_ROW * u;
  const rows = Math.ceil(s.sans.length / 2);
  const maxScroll = Math.max(0, rows * rowH - vh);
  S.list.scroll = clamp(S.list.scroll, 0, maxScroll);
  const cur = S.review ? S.review.ply - 1 : s.sans.length - 1;
  const colW = (R.w - 64 * u) / 2;
  uiTag(c, sideNames()[0], R.x + 62 * u, R.y + 54 * u, 9 * u, { bg: UI_WHITE, color: UI_INK });
  uiTag(c, sideNames()[1], R.x + 62 * u + colW, R.y + 54 * u, 9 * u, { bg: T.main, color: T.on });
  c.save(); c.beginPath(); c.rect(R.x, vy, R.w, vh); c.clip();
  for (let r = 0; r < rows; r++) {
    const y = vy + r * rowH - S.list.scroll;
    if (y + rowH < vy || y > vy + vh) continue;
    if (r % 2 === 0) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(R.x + 8 * u, y, R.w - 16 * u, rowH); }
    headText(c, (r + 1) + '.', R.x + 48 * u, y + rowH / 2, 14 * u, { align: 'right', color: T.main });
    for (let k = 0; k < 2; k++) {
      const i = r * 2 + k;
      if (i >= s.sans.length) break;
      const x = R.x + 56 * u + k * colW, on = i === cur, id = 'mv' + i;
      const pressed = S.pressed === id;
      if (on || pressed) { c.fillStyle = on ? T.main : 'rgba(255,255,255,0.16)'; slant(c, x + 2 * u, y + 4 * u, colW - 12 * u, rowH - 8 * u, 4 * u); c.fill(); }
      text(c, s.sans[i], x + 12 * u, y + rowH / 2 + 0.5 * u, 15 * u, { align: 'left', font: F_UI, weight: on ? 700 : 500, color: on ? T.on : UI_WHITE });
      // only rows inside the visible window can be tapped
      const top = Math.max(y + 3 * u, vy), bot = Math.min(y + rowH - 3 * u, vy + vh);
      if (bot > top) S.buttons.push({ id, r: [x, top, colW - 8 * u, bot - top], fn: () => { openReview(i + 1); S.list = null; } });
    }
  }
  c.restore();
  // scroll hints: fades at the cut edges
  if (S.list.scroll > 0) { const g = c.createLinearGradient(0, vy, 0, vy + 18 * u); g.addColorStop(0, 'rgba(11,11,13,0.95)'); g.addColorStop(1, 'rgba(11,11,13,0)'); c.fillStyle = g; c.fillRect(R.x + 6 * u, vy, R.w - 12 * u, 18 * u); }
  if (S.list.scroll < maxScroll) { const g = c.createLinearGradient(0, vy + vh - 18 * u, 0, vy + vh); g.addColorStop(0, 'rgba(11,11,13,0)'); g.addColorStop(1, 'rgba(11,11,13,0.95)'); c.fillStyle = g; c.fillRect(R.x + 6 * u, vy + vh - 18 * u, R.w - 12 * u, 18 * u); }
  c.restore();
}

function flipBoard() {
  if (S.flip) return;
  S.flip = { t0: S.now, to: 1 - S.orient, swapped: false };
  sfx('whoosh', 0.7);
}

function showToast(t, color) { S.toast = { text: t, t0: S.now, color }; }

// ================================================================== game over show
function beginOver(instant) {
  const r = S.session.result;
  S.over = {
    r, t0: S.now + (instant ? -5 : CFG.overDelay), shown: true, played: instant,
    lost: youSide() >= 0 && r.winner !== null && r.winner !== youSide(),
    king: S.session.pos.kings[r.winner === null ? 0 : 1 - r.winner],
  };
  // a first win against a computer level wins its piece set
  // (a lesson ending played from a made-up position doesn't count: only full games from the start)
  if (isAI() && r.winner !== null && r.winner === S.session.meta.human && (!S.lesson || S.session.start === VARIANTS[S.session.variant].START)) S.over.unlock = recordWin(S.session.meta.level | 0, S.session.variant);
  if (S.over.unlock) setTimeoutFx((instant ? 0 : CFG.overDelay) + 2.2, () => { sfx('star2'); buzz([30, 40, 30]); });
}
function updateOver(dt) {
  const o = S.over;
  if (!o) return;
  const t = S.now - o.t0;
  if (!o.played && t >= 0) {
    o.played = true;
    if (o.lost) { sfx('drawChord'); buzz(120); }
    else if (o.r.winner !== null) {
      sfx('fanfare'); buzz([40, 60, 40, 60, 160]);
      for (let k = 0; k < 3; k++) setTimeoutFx(k * 0.35, () => confetti(90));
    } else { sfx('drawChord'); buzz(60); confetti(30, true); }
  }
  if (o.r.winner !== null && !o.lost && t > 0 && t < 4 && Math.random() < dt * 6) {
    burst([rand(0.15, 0.85) * L.W, rand(0.2, 0.5) * L.H], 24, [uiTheme().main, '#ffffff', uiTheme().deep], 1.6);
  }
}
const TIMERS = [];
function setTimeoutFx(sec, fn) { TIMERS.push({ at: S.now + sec, fn }); }

function burst([x, y], n, colors, power = 1) {
  const u = L.u;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = rand(60, 260) * u * power;
    S.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60 * u, life: rand(0.5, 1.1), age: 0, size: rand(1.5, 3.5) * u, color: colors[i % colors.length] });
  }
}
function confetti(n, calm) {
  const u = L.u, T = uiTheme(), colors = calm ? ['#d8d8de', '#8a8a94', '#ffffff'] : [T.main, '#ffffff', UI_INK, T.deep, T.main, '#ffffff'];
  for (let i = 0; i < n; i++) {
    S.fx.push({ kind: 'leaf', x: rand(0, L.W), y: rand(-L.H * 0.3, -10 * u), vx: rand(-40, 40) * u, vy: rand(80, 200) * u, life: 6, age: 0,
      size: rand(4, 9) * u, color: colors[i % colors.length], rot: rand(0, 6), vr: rand(-8, 8), wob: rand(0, 6) });
  }
}

// ================================================================== update
function update(dt) {
  S.now += dt;
  for (let i = TIMERS.length - 1; i >= 0; i--) if (S.now >= TIMERS[i].at) { const t = TIMERS.splice(i, 1)[0]; t.fn(); }
  S.anims = S.anims.filter(a => S.now - a.t0 < a.dur);
  S.fades = S.fades.filter(f => S.now - f.t0 < CFG.captureFade);
  S.shake = Math.max(0, S.shake - dt);
  if (S.flip) {
    const t = (S.now - S.flip.t0) / CFG.flipAnim;
    if (t >= 0.5 && !S.flip.swapped) { S.orient = S.flip.to; S.flip.swapped = true; }
    if (t >= 1) S.flip = null;
  }
  if (S.autoFlipAt && S.now >= S.autoFlipAt && !S.anims.length) {
    S.autoFlipAt = 0;
    if (S.session && S.orient !== S.session.turn && !S.session.result) flipBoard();
  }
  updateAI();
  updateOver(dt);
  const g = 520 * L.u;
  S.fx = S.fx.filter(p => {
    p.age += dt;
    if (p.kind === 'spark') { p.vy += g * dt; p.vx *= 0.98; }
    else { p.vy = Math.min(p.vy + g * 0.15 * dt, 220 * L.u); p.vx += Math.sin(S.now * 3 + p.wob) * 30 * L.u * dt; p.rot += p.vr * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    return p.age < p.life && p.y < L.H + 40 * L.u;
  });
}

// ================================================================== draw
function draw() {
  S.buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // PC: the sides of a wide window, then everything else in the column (clipped to it)
  const col = L.offX > 0;
  if (col) pcDrawSides(ctx);
  ctx.setTransform(1, 0, 0, 1, L.offX, 0);
  if (col) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, L.H); ctx.clip(); }
  if (S.screen === 'title') { drawTitle(ctx); if (S.setup) drawSetup(ctx); if (S.pick) drawPick(ctx); }
  else if (S.screen === 'map') drawMap(ctx);
  else if (S.screen === 'style') drawStyle(ctx);
  else if (S.screen === 'lan') drawLan(ctx);
  else if (S.screen === 'settings') pcDrawSettings(ctx);
  else { ctx.drawImage(playLayer(uiTheme().id), 0, 0); drawGame(ctx); }
  drawFx(ctx);
  if (col) ctx.restore();
  pcUpdateCursor();
}

function drawFx(c) {
  for (const p of S.fx) {
    const a = 1 - p.age / p.life;
    if (p.kind === 'spark') {
      c.fillStyle = rgba(p.color, a); c.beginPath(); c.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2); c.fill();
    } else {
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.rot * 1.7));
      c.fillStyle = rgba(p.color, Math.min(1, a * 3)); c.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
      c.restore();
    }
  }
}

// ------------------------------------------------------------------ title screen: the game carousel
// One game at a time fills the screen in its own colour. Swipe (or tap the arrows) to slash across to the next.
S.car = { i: 0, from: 0, t0: -9, dir: 1, enterT0: 0, drag: null };
const CAR_WIPE = 0.55; // seconds for the slash between games
function carSwitch(dir) {
  const C = S.car;
  if (S.now - C.t0 < CAR_WIPE * 0.6) return;
  C.from = C.i; C.i = (C.i + dir + THEME_ORDER.length) % THEME_ORDER.length; C.dir = dir; C.t0 = S.now; C.enterT0 = S.now + CAR_WIPE * 0.45;
  S.menuMsg = null;
  sfx('slash', 0.9); sfx('whoosh', 0.5, 0.05); buzz(12);
}

function drawTitle(c) {
  const u = L.u, W = L.W, C = S.car, T = THEMES[THEME_ORDER[C.i]];
  const top = L.safeTop + Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2);
  const k = (S.now - C.t0) / CAR_WIPE, drag = C.drag && C.drag.moved ? C.drag.dx : 0;
  // background: the game's colour, with the slash wipe while switching
  if (k < 1) drawThemeWipe(c, THEME_ORDER[C.from], T.id, k, C.dir);
  else drawThemeBackground(c, T.id, drag * 0.3);
  const enter = t => clamp((S.now - C.enterT0 - t) / 0.28, 0, 1);

  // the logo, top left, in cut-out letters
  c.save(); c.translate(16 * u, top + 52 * u); c.rotate(-0.07);
  const lw = cutoutWord(c, 'KINGSROAD', 0, 0, 30 * u, 7);
  c.restore();
  uiTag(c, 'ACADEMY', 16 * u + lw * 0.42, top + 84 * u, 13 * u, { ang: -0.07, bg: UI_WHITE, color: UI_INK });

  // the game card: a huge tilted name, its rules in a tag, the page bars and arrows
  const slide = (1 - ease(enter(0))) * C.dir * 120 * u + drag;
  const ny = top + 182 * u;
  c.save(); c.translate(slide, 0); c.globalAlpha = clamp(enter(0) * 1.6, 0, 1);
  const nsz = (T.name.length > 7 ? 52 : 74) * u;
  // a black slab behind the name
  c.fillStyle = UI_INK; slant(c, -20 * u, ny - nsz * 0.62, W * 0.86, nsz * 1.2, -nsz * 0.18); c.fill();
  c.fillStyle = T.main; slant(c, -20 * u, ny + nsz * 0.58, W * 0.7, 5 * u, -2 * u); c.fill();
  headText(c, T.name, 22 * u, ny, nsz, { ang: -0.06, color: UI_WHITE, shadow: T.deep, sx: 0.05, sy: 0.06, spacing: 1 * u });
  uiTag(c, T.sub, 26 * u, ny + nsz * 0.95, 11 * u, { ang: -0.06, bg: UI_WHITE, color: UI_INK });
  c.font = `700 ${12 * u}px ${F_HEAD}`;
  wrapLines(c, T.blurb, W * 0.8).forEach((ln, j) => headText(c, ln, 28 * u + j * 1 * u, ny + nsz * 0.95 + (24 + j * 16) * u - j * 1 * u, 12 * u, { ang: -0.06, color: T.on, spacing: 0.3 * u }));
  c.restore();
  // page bars
  const py = top + 330 * u;
  THEME_ORDER.forEach((id, j) => {
    const on = j === C.i, x = W - 30 * u - (THEME_ORDER.length - 1 - j) * 26 * u;
    c.fillStyle = on ? UI_WHITE : UI_INK; slant(c, x, py - (on ? 6 : 4) * u, 20 * u, (on ? 12 : 8) * u, 3 * u); c.fill();
    c.strokeStyle = on ? UI_INK : UI_WHITE; c.lineWidth = 1.5 * u; slant(c, x, py - (on ? 6 : 4) * u, 20 * u, (on ? 12 : 8) * u, 3 * u); c.stroke();
  });
  // arrows
  const arrow = (id, x, dir) => {
    const y = py, s = 14 * u, pr = S.pressed === id;
    c.save(); c.translate(x + (pr ? dir * 3 * u : 0), y);
    c.fillStyle = UI_INK; c.beginPath(); c.moveTo(dir * s, 0); c.lineTo(-dir * s * 0.6, -s); c.lineTo(-dir * s * 0.6, s); c.closePath(); c.fill();
    c.fillStyle = UI_WHITE; c.beginPath(); c.moveTo(dir * s * 0.55, 0); c.lineTo(-dir * s * 0.25, -s * 0.5); c.lineTo(-dir * s * 0.25, s * 0.5); c.closePath(); c.fill();
    c.restore();
    S.buttons.push({ id, r: [x - 22 * u, y - 22 * u, 44 * u, 44 * u], fn: () => carSwitch(dir) });
  };
  arrow('car_prev', 26 * u, -1); arrow('car_next', 74 * u, 1);
  headText(c, 'SWIPE', 100 * u, py + 1 * u, 11 * u, { color: T.on, spacing: 2 * u });

  // the menu: a staircase of slanted bars, leaning right
  let y = top + 372 * u, i = 0;
  const bw = 262 * u, x0 = 18 * u, stepX = 14 * u;
  let bh = 48 * u, gapY = 8 * u; // (six bars, with CONTINUE, sit a little closer)
  const item = (id, label, sub, fn, hot) => {
    uiButton(c, id, [x0 + i * stepX, y, bw, bh], label, (bh < 46 * u ? 20 : 21) * u, { sub, hot, enter: enter(0.05 + i * 0.05) }, fn);
    y += bh + gapY; i++;
  };
  if (T.ready) {
    // the saved game of THIS game (chess or shogi), the last one played first
    const fam = k2 => ({ brandubh: 'tafl', glinski: 'hex' }[k2.split('.')[0]] || k2.split('.')[0]);
    const mine = Object.keys(SAVE.games).filter(k2 => SAVE.games[k2] && fam(k2) === T.id);
    const slot = mine.includes(SAVE.lastSlot) ? SAVE.lastSlot : mine[0];
    const saved = slot && SAVE.games[slot];
    if (saved) { bh = 42 * u; gapY = 6 * u; }
    const cst = campaignState('chess', SAVE.lessons), cur = cst.current >= 0 ? LESSONS.chess[cst.current] : null;
    if (saved) {
      const lvName = saved.mode === 'ai' ? (CFG.aiLevels[saved.meta && saved.meta.level] || CFG.aiLevels[0]).name.toUpperCase() : '';
      const where = (saved.v === 'brandubh' ? 'BRANDUBH · ' : '') + (saved.mode === 'ai' ? `VS ${lvName}` : 'PASS & PLAY');
      item('continue', 'CONTINUE', `${where} · MOVE ${Math.floor(saved.moves.length / 2) + 1}`, () => {
        const s2 = loadGame(slot);
        if (s2) { startGame(s2); sfx('castle', 0.8); } else { storeGame(slot, null); sfx('nope'); }
      }, true);
    }
    if (T.id === 'tafl') {
      const tst = campaignState('tafl', SAVE.lessons), tcur = tst.current >= 0 ? LESSONS.tafl[tst.current] : null;
      item('camp', 'CAMPAIGN', `★ ${mapStarTotal(tst)} / ${CAMPAIGN.size * 3}${tcur ? ` · NEXT: ${tcur.title.toUpperCase()}` : ''}`, () => openMap(undefined, 'tafl'), !saved);
      item('ai', 'VS COMPUTER', 'FOUR LEVELS · WIN NEW PIECE STYLES', () => { S.setup = { t0: S.now, level: SAVE.taflAiLevel, side: SAVE.taflAiSide, board: SAVE.taflAiBoard, vid: 'tafl' }; sfx('click'); });
      item('pass', 'PASS & PLAY', 'TWO PLAYERS · CHOOSE 11 × 11 OR 7 × 7', () => openPick('tafl'));
      item('lan', 'LAN PLAY', 'PHONE OR PC ON THE SAME NETWORK', () => openLan('tafl'));
      item('style', 'STYLE', 'BOARDS · PIECES · MUSIC', () => openStyle('tafl'));
    } else if (T.id === 'hex') {
      const hst = campaignState('glinski', SAVE.lessons), hcur = hst.current >= 0 ? LESSONS.glinski[hst.current] : null;
      item('camp', 'CAMPAIGN', `★ ${mapStarTotal(hst)} / ${CAMPAIGN.size * 3}${hcur ? ` · NEXT: ${hcur.title.toUpperCase()}` : ''}`, () => openMap(undefined, 'glinski'), !saved);
      item('ai', 'VS COMPUTER', 'FOUR LEVELS · WINS COUNT FOR CHESS SETS', () => { S.setup = { t0: S.now, level: SAVE.glinskiAiLevel, side: SAVE.glinskiAiSide, vid: 'glinski' }; sfx('click'); });
      item('pass', 'PASS & PLAY', 'TWO PLAYERS, ONE SCREEN', () => startPass('glinski'));
      item('lan', 'LAN PLAY', 'PHONE OR PC ON THE SAME NETWORK', () => openLan('hex'));
      item('style', 'STYLE', 'BOARDS · PIECES · MUSIC', () => openStyle('glinski'));
    } else if (T.id === 'shogi') {
      const sst = campaignState('shogi', SAVE.lessons), scur = sst.current >= 0 ? LESSONS.shogi[sst.current] : null;
      item('camp', 'CAMPAIGN', `★ ${mapStarTotal(sst)} / ${CAMPAIGN.size * 3}${scur ? ` · NEXT: ${scur.title.toUpperCase()}` : ''}`, () => openMap(undefined, 'shogi'), !saved);
      item('ai', 'VS COMPUTER', 'FOUR LEVELS · WIN NEW PIECE STYLES', () => { S.setup = { t0: S.now, level: SAVE.shogiAiLevel, side: SAVE.shogiAiSide, vid: 'shogi' }; sfx('click'); });
      item('pass', 'PASS & PLAY', 'TWO PLAYERS, ONE SCREEN', () => startPass('shogi'));
      item('lan', 'LAN PLAY', 'PHONE OR PC ON THE SAME NETWORK', () => openLan('shogi'));
      item('style', 'STYLE', 'BOARDS · PIECES · MUSIC', () => openStyle('shogi'));
    } else {
      item('camp', 'CAMPAIGN', `★ ${mapStarTotal(cst)} / ${CAMPAIGN.size * 3}${cur ? ` · NEXT: ${cur.title.toUpperCase()}` : ''}`, () => openMap(undefined, 'chess'), !saved);
      item('ai', 'VS COMPUTER', 'FOUR LEVELS · WIN NEW PIECE SETS', () => { S.setup = { t0: S.now, level: SAVE.aiLevel, side: SAVE.aiSide, vid: 'chess' }; sfx('click'); });
      item('pass', 'PASS & PLAY', 'TWO PLAYERS, ONE SCREEN', () => startPass('chess'));
      item('lan', 'LAN PLAY', 'PHONE OR PC ON THE SAME NETWORK', () => openLan('chess'));
      item('style', 'STYLE', 'BOARDS · PIECES · MUSIC', () => openStyle('chess'));
    }
  } else {
    // not built yet: a stamp across the menu area
    const sy = y + 70 * u, e = ease(enter(0.08));
    c.save(); c.translate(W * 0.52, sy); c.rotate(-0.12); c.scale(0.6 + 0.4 * e, 0.6 + 0.4 * e); c.globalAlpha = e;
    c.fillStyle = UI_INK; slant(c, -150 * u, -40 * u, 300 * u, 80 * u, -10 * u); c.fill();
    c.strokeStyle = T.main; c.lineWidth = 3 * u; slant(c, -142 * u, -32 * u, 284 * u, 64 * u, -8 * u); c.stroke();
    headText(c, 'COMING SOON', 0, -4 * u, 36 * u, { align: 'center', color: UI_WHITE, spacing: 2 * u });
    c.restore();
    c.save(); c.globalAlpha = e; headText(c, 'This game arrives in a later stage.', W * 0.52, sy + 62 * u, 13 * u, { align: 'center', ang: -0.12, color: T.on }); c.restore();
    S.buttons.push({ id: 'v_' + T.id, r: [W * 0.52 - 150 * u, sy - 40 * u, 300 * u, 80 * u], fn: () => { sfx('nope'); buzz(30); } });
  }

  // settings: small chips along the bottom, leaning (PC: no BUZZ; the last chip opens SETTINGS)
  const sy = top + 694 * u, sw = 76 * u;
  { const x = 14 * u + 3 * (sw + 8 * u), id = 'set_pc', pr = S.pressed === id, sw2 = W - x - 14 * u;
    c.save(); if (pr) c.translate(2 * u, 2 * u);
    c.fillStyle = rgba('#000000', 0.4); slant(c, x + 3 * u, sy + 3 * u, sw2, 30 * u, 6 * u); c.fill();
    c.fillStyle = pr ? T.main : UI_INK; slant(c, x, sy, sw2, 30 * u, 6 * u); c.fill();
    c.strokeStyle = T.main; c.lineWidth = 1.5 * u; slant(c, x + 3 * u, sy + 3 * u, sw2 - 6 * u, 24 * u, 5 * u); c.stroke();
    headText(c, '⚙ SETTINGS', x + sw2 / 2, sy + 15 * u, 12 * u, { align: 'center', color: pr ? T.on : UI_WHITE, spacing: 1 * u });
    c.restore();
    S.buttons.push({ id, r: [x, sy, sw2, 30 * u], fn: pcOpenSettings }); }
  if (typeof DESKTOP !== 'undefined' && DESKTOP && DESKTOP.quit) uiChip(c, 'quit', 'QUIT', W - 86 * u, top + 16 * u, 70 * u, pcQuit, { dark: true });
  [['sound', 'SOUND'], ['music', 'MUSIC'], ['autoFlip', 'FLIP']].forEach(([key, label], j) => {
    const x = 14 * u + j * (sw + 8 * u), on = SAVE[key], id = 'set_' + key, pr = S.pressed === id;
    c.save(); if (pr) c.translate(2 * u, 2 * u);
    c.fillStyle = rgba('#000000', 0.4); slant(c, x + 3 * u, sy + 3 * u, sw, 30 * u, 6 * u); c.fill();
    c.fillStyle = on ? UI_WHITE : UI_INK; slant(c, x, sy, sw, 30 * u, 6 * u); c.fill();
    headText(c, label, x + 10 * u, sy + 15 * u, 12 * u, { color: on ? UI_INK : 'rgba(255,255,255,0.55)', spacing: 1 * u });
    headText(c, on ? 'ON' : 'OFF', x + sw - 10 * u, sy + 15 * u, 10 * u, { align: 'right', color: on ? T.deep : 'rgba(255,255,255,0.4)' });
    c.restore();
    S.buttons.push({ id, r: [x, sy, sw, 30 * u], fn: () => {
      SAVE[key] = !SAVE[key]; saveNow(); sfx('click'); if (key === 'vibe') buzz(30);
      if (key === 'music') { audioUnlock(); musicApply(); }
    } });
  });
}

// ------------------------------------------------------------------ vs computer: pick a side and a level
function drawSetup(c) {
  const u = L.u, W = L.W, H = L.H, st = S.setup, T = uiTheme(), k = (S.now - st.t0) / 0.32, e = ease(k);
  const top = L.safeTop + Math.max(0, (H - L.safeTop - L.safeBottom - 740 * u) / 2) + 14 * u;
  c.fillStyle = `rgba(0,0,0,${0.5 * e})`; c.fillRect(0, 0, W, H);
  // tapping outside the panel closes it (registered first, so the panel's buttons sit on top)
  S.buttons.push({ id: 'setup_close_bg', r: [0, 0, W, H], fn: () => { S.setup = null; sfx('tick'); } });
  // a black panel slashes in from the right, with a stripe of the game's colour on its edge
  const sk = -H * 0.03, px = 24 * u + (1 - e) * W;
  c.fillStyle = T.main; slant(c, px - 10 * u, -10 * u, W * 1.2, H + 20 * u, sk); c.fill();
  c.fillStyle = UI_WHITE; slant(c, px - 4 * u, -10 * u, W * 1.2, H + 20 * u, sk); c.fill();
  c.fillStyle = UI_INK; slant(c, px, -10 * u, W * 1.2, H + 20 * u, sk); c.fill();
  S.buttons.push({ id: 'setup_panel', r: [px, 0, W, H], fn: null });
  c.save(); c.translate((1 - e) * W, 0);
  const lx = 32 * u, in_ = t => ease((S.now - st.t0 - 0.12 - t) / 0.25);
  // the heading: VS in the game's colour, COMPUTER in white
  headText(c, 'VS', lx, top + 32 * u, 50 * u, { ang: -0.06, color: T.main, shadow: UI_WHITE, sx: 0.04, sy: 0.05 });
  headText(c, 'COMPUTER', lx + 62 * u, top + 30 * u, 34 * u, { ang: -0.06, color: UI_WHITE, spacing: 1 * u });
  const xid = 'setup_x', xp = S.pressed === xid, xx = W - 52 * u, xy = top + 10 * u;
  c.fillStyle = xp ? T.main : UI_WHITE; slant(c, xx, xy, 36 * u, 32 * u, 5 * u); c.fill();
  headText(c, '✕', xx + 18 * u, xy + 16 * u, 16 * u, { align: 'center', color: UI_INK });
  S.buttons.push({ id: xid, r: [xx - 6 * u, xy - 6 * u, 48 * u, 44 * u], fn: () => { S.setup = null; sfx('tick'); } });
  // side
  uiTag(c, 'YOU PLAY', lx, top + 84 * u, 11 * u, { ang: -0.04, bg: T.main, color: T.on });
  const sw = 92 * u, sgap = 12 * u, sy = top + 102 * u, sh = 88 * u;
  const sgS = st.vid === 'shogi', tfS = st.vid === 'tafl';
  // the two kings: a shogi Gote king points down the board, at you. Hnefatafl: an attacker, and the king
  const king = (side, x, y, s) => {
    if (tfS) { c.drawImage(taflBig(side ? 'k' : 'A'), x, y, s, s); return; }
    if (!sgS) { c.drawImage(ART.big[side ? 'k' : 'K'], x, y, s, s); return; }
    if (!side) { c.drawImage(shogiBig('K'), x, y, s, s); return; }
    c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(Math.PI); c.drawImage(shogiBig('k'), -s / 2, -s / 2, s, s); c.restore();
  };
  (tfS ? ['ATTACK', 'DEFEND', 'RANDOM'] : sgS ? ['SENTE', 'GOTE', 'RANDOM'] : ['WHITE', 'BLACK', 'RANDOM']).forEach((name, i) => {
    const x = lx + i * (sw + sgap), on = st.side === i, pr = S.pressed === 'side' + i, a = in_(i * 0.04);
    c.save(); c.globalAlpha = a; c.translate((1 - a) * 40 * u + (pr ? 2 * u : 0), pr ? 2 * u : 0);
    const state = on ? 'on' : 'off'; uiCard(c, x, sy, sw, sh, state, 8 * u);
    const ks = 52 * u;
    if (i < 2) king(i, x + (sw - ks) / 2, sy + 4 * u, ks);
    else { king(0, x + sw / 2 - ks * 0.78, sy + 6 * u, ks * 0.85); king(1, x + sw / 2 - ks * 0.08, sy + 6 * u, ks * 0.85); }
    headText(c, name, x + sw / 2, sy + sh - 15 * u, 14 * u, { align: 'center', color: uiInk(state)[0], spacing: 1.5 * u });
    c.restore();
    S.buttons.push({ id: 'side' + i, r: [x, sy, sw, sh], fn: () => { st.side = i; sfx('tick'); } });
  });
  // Hnefatafl: which board
  if (tfS) {
    uiTag(c, 'BOARD', lx, top + 214 * u, 11 * u, { ang: -0.04, bg: T.main, color: T.on });
    const bw2 = (W - lx - 30 * u - 12 * u) / 2;
    BOARD_PICKS.tafl.forEach((bp, i) => {
      const x = lx + i * (bw2 + 12 * u), y = top + 232 * u, on = st.board === bp.v, id = 'board_' + bp.v, pr = S.pressed === id, a = in_(0.08 + i * 0.04);
      const state = on ? 'on' : 'off', [ink, soft] = uiInk(state);
      c.save(); c.globalAlpha = a; c.translate((1 - a) * 40 * u + (pr ? 2 * u : 0), pr ? 2 * u : 0);
      uiCard(c, x, y, bw2, 48 * u, state, 7 * u);
      headText(c, bp.size, x + 14 * u, y + 18 * u, 17 * u, { color: ink, spacing: 1 * u });
      text(c, bp.time, x + 14 * u, y + 36 * u, 9.5 * u, { align: 'left', font: F_UI, weight: 600, color: soft, spacing: 0.8 * u });
      c.restore();
      S.buttons.push({ id, r: [x, y, bw2, 48 * u], fn: () => { st.board = bp.v; sfx('tick'); } });
    });
  }
  // level: a staircase of bars
  const lvTop = top + (tfS ? 318 : 240) * u, lstep = (tfS ? 66 : 75) * u;
  uiTag(c, 'OPPONENT', lx, lvTop - 18 * u, 11 * u, { ang: -0.04, bg: T.main, color: T.on });
  const lh = (tfS ? 62 : 66) * u;
  CFG.aiLevels.forEach((lv, i) => {
    const x = lx - 8 * u + i * 6 * u, w = W - x - 30 * u, y = lvTop + i * lstep, on = st.level === i, pr = S.pressed === 'level' + i;
    const a = in_(0.12 + i * 0.05), state = on ? 'on' : 'off', [ink, soft] = uiInk(state);
    c.save(); c.globalAlpha = a; c.translate((1 - a) * 60 * u + (pr ? 2 * u : 0), pr ? 2 * u : 0);
    uiCard(c, x, y, w, lh, state, 8 * u);
    headText(c, lv.name.toUpperCase(), x + 18 * u, y + 19 * u, 21 * u, { color: ink, spacing: 1 * u });
    text(c, lv.desc, x + 18 * u, y + 38 * u, 11 * u, { align: 'left', font: F_UI, weight: 500, color: soft });
    // the boss challenge: beat this level once to win a piece set
    const pzv = prizeVariant(st.vid || 'chess'), set = PIECE_SETS.find(p => p.game === pzv && p.level === lv.id), won = SAVE.beaten[beatenKey(pzv, lv.id)];
    if (set) text(c, won ? `✓ BEATEN · ${set.name.toUpperCase()} PIECES WON` : `BEAT IT TO WIN ${set.name.toUpperCase()} PIECES`, x + 18 * u, y + (tfS ? 52 : 54) * u, 9.5 * u,
      { align: 'left', font: F_UI, weight: 600, color: on ? T.deep : T.main, spacing: 0.8 * u });
    uiPips(c, x + w - 66 * u, y + 22 * u, i + 1, 4, on ? UI_INK : T.main, on ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.18)');
    c.restore();
    S.buttons.push({ id: 'level' + i, r: [x, y, w, lh], fn: () => { st.level = i; sfx('tick'); } });
  });
  uiButton(c, 'start_ai', [lx + 30 * u, top + (tfS ? 592 : 552) * u, W - lx - 70 * u, 58 * u], 'PLAY  ▶', 28 * u, { accent: true, align: 'center', enter: in_(0.35) }, () => {
    if (sgS) { SAVE.shogiAiLevel = st.level; SAVE.shogiAiSide = st.side; }
    else if (tfS) { SAVE.taflAiLevel = st.level; SAVE.taflAiSide = st.side; SAVE.taflAiBoard = st.board; }
    else if (st.vid === 'glinski') { SAVE.glinskiAiLevel = st.level; SAVE.glinskiAiSide = st.side; }
    else { SAVE.aiLevel = st.level; SAVE.aiSide = st.side; }
    saveNow();
    startAIGame(st.level, st.side, tfS ? st.board : st.vid || 'chess');
  });
  c.restore();
}
/** PASS & PLAY with a choice of boards: a panel like the VS COMPUTER one, one big card per board. */
const BOARD_PICKS = {
  tafl: [
    { v: 'tafl', name: 'HNEFATAFL', size: '11 × 11', desc: '24 attackers against 12 defenders and the king. The full Viking game.', time: 'LONG GAME' },
    { v: 'brandubh', name: 'BRANDUBH', size: '7 × 7', desc: '8 attackers against 4 defenders and the king. Quick, and a good place to start.', time: 'QUICK GAME' },
  ],
};
function openPick(vid) { S.pick = { t0: S.now, vid }; sfx('click'); }
/** A small picture of a board in its starting position (Hnefatafl sizes). */
function startPreview(v, size) {
  const k = 'start' + v + size;
  if (PREVIEWS[k]) return PREVIEWS[k];
  const V = VARIANTS[v], N = V.grid.files, fr = Math.round(size * 0.04), sq = Math.floor((size - fr * 2) / N), bw = sq * N + fr * 2;
  const c = drawTaflBoard(V, 0, bw, fr, sq, L.dpr), x = c.getContext('2d'), pos = new V();
  for (let cell = 0; cell < V.grid.size; cell++) {
    const ch = pos.pieceAt(cell); if (!ch) continue;
    x.drawImage(makeTaflSprite(ch, sq), fr + (cell % N) * sq, fr + (N - 1 - Math.floor(cell / N)) * sq);
  }
  return (PREVIEWS[k] = c);
}
function drawPick(c) {
  const u = L.u, W = L.W, H = L.H, st = S.pick, T = uiTheme(), e = ease((S.now - st.t0) / 0.32);
  const top = L.safeTop + Math.max(0, (H - L.safeTop - L.safeBottom - 740 * u) / 2) + 14 * u;
  const close = () => { S.pick = null; sfx('tick'); };
  c.fillStyle = `rgba(0,0,0,${0.5 * e})`; c.fillRect(0, 0, W, H);
  S.buttons.push({ id: 'pick_close_bg', r: [0, 0, W, H], fn: close });
  const sk = -H * 0.03, px = 24 * u + (1 - e) * W;
  c.fillStyle = T.main; slant(c, px - 10 * u, -10 * u, W * 1.2, H + 20 * u, sk); c.fill();
  c.fillStyle = UI_WHITE; slant(c, px - 4 * u, -10 * u, W * 1.2, H + 20 * u, sk); c.fill();
  c.fillStyle = UI_INK; slant(c, px, -10 * u, W * 1.2, H + 20 * u, sk); c.fill();
  S.buttons.push({ id: 'pick_panel', r: [px, 0, W, H], fn: null });
  c.save(); c.translate((1 - e) * W, 0);
  const lx = 32 * u, in_ = t => ease((S.now - st.t0 - 0.12 - t) / 0.25);
  headText(c, 'PASS', lx, top + 32 * u, 46 * u, { ang: -0.06, color: T.main, shadow: UI_WHITE, sx: 0.04, sy: 0.05 });
  headText(c, '& PLAY', lx + 112 * u, top + 28 * u, 34 * u, { ang: -0.06, color: UI_WHITE, spacing: 1 * u });
  const xid = 'pick_x', xp = S.pressed === xid, xx = W - 52 * u, xy = top + 10 * u;
  c.fillStyle = xp ? T.main : UI_WHITE; slant(c, xx, xy, 36 * u, 32 * u, 5 * u); c.fill();
  headText(c, '✕', xx + 18 * u, xy + 16 * u, 16 * u, { align: 'center', color: UI_INK });
  S.buttons.push({ id: xid, r: [xx - 6 * u, xy - 6 * u, 48 * u, 44 * u], fn: close });
  uiTag(c, 'CHOOSE A BOARD · TWO PLAYERS, ONE SCREEN', lx, top + 84 * u, 11 * u, { ang: -0.04, bg: T.main, color: T.on });
  const ch = 230 * u;
  (BOARD_PICKS[st.vid] || []).forEach((o, i) => {
    const x = lx - 8 * u + i * 8 * u, w = W - x - 30 * u, y = top + 106 * u + i * (ch + 18 * u), id = 'pick_' + o.v, pr = S.pressed === id, a = in_(i * 0.08);
    const state = i === 0 ? 'on' : 'off', [ink, soft] = uiInk(state);
    c.save(); c.globalAlpha = a; c.translate((1 - a) * 60 * u + (pr ? 2 * u : 0), pr ? 2 * u : 0);
    uiCard(c, x, y, w, ch, state, 8 * u);
    const ps = 150 * u;
    c.drawImage(startPreview(o.v, Math.round(ps)), x + 16 * u, y + 16 * u, ps, ps);
    headText(c, o.size, x + 16 * u + ps / 2, y + ch - 30 * u, 22 * u, { align: 'center', color: ink, spacing: 1 * u });
    const tx = x + ps + 30 * u, tw = w - ps - 42 * u;
    headText(c, o.name, tx, y + 30 * u, 22 * u, { color: ink, spacing: 1 * u });
    uiTag(c, o.time, tx, y + 58 * u, 9.5 * u, { ang: -0.04, bg: i === 0 ? UI_INK : T.main, color: i === 0 ? UI_WHITE : T.on });
    wrapText(c, o.desc, tx, y + 86 * u, tw, 15 * u, 11.5 * u, soft);
    headText(c, 'PLAY ▶', tx, y + ch - 30 * u, 18 * u, { color: i === 0 ? T.main : UI_WHITE, spacing: 1 * u });
    c.restore();
    S.buttons.push({ id, r: [x, y, w, ch], fn: () => { S.pick = null; startPass(o.v); } });
  });
  c.restore();
}
/** Plain text wrapped into lines of at most `w` px, `lh` apart. */
function wrapText(c, s, x, y, w, lh, size, color) {
  c.font = `500 ${size}px ${F_UI}`;
  let line = '', yy = y;
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (c.measureText(t).width > w && line) { text(c, line, x, yy, size, { align: 'left', font: F_UI, weight: 500, color }); line = word; yy += lh; }
    else line = t;
  }
  if (line) text(c, line, x, yy, size, { align: 'left', font: F_UI, weight: 500, color });
}
function crown(c, x, y, r, filled, on) {
  c.beginPath();
  c.moveTo(x - r, y + r * 0.7); c.lineTo(x - r, y - r * 0.5); c.lineTo(x - r * 0.5, y); c.lineTo(x, y - r * 0.8);
  c.lineTo(x + r * 0.5, y); c.lineTo(x + r, y - r * 0.5); c.lineTo(x + r, y + r * 0.7); c.closePath();
  if (filled) { c.fillStyle = on ? PAL.gold : 'rgba(227,181,90,0.75)'; c.fill(); }
  else { c.lineWidth = 1 * L.u; c.strokeStyle = 'rgba(227,181,90,0.35)'; c.stroke(); }
}

function shield(c, x, y, r) {
  const u = L.u;
  c.save();
  const path = () => {
    c.beginPath();
    c.moveTo(x - r, y - r * 0.9);
    c.quadraticCurveTo(x, y - r * 1.15, x + r, y - r * 0.9);
    c.lineTo(x + r * 0.95, y + r * 0.2);
    c.quadraticCurveTo(x + r * 0.8, y + r * 0.85, x, y + r * 1.2);
    c.quadraticCurveTo(x - r * 0.8, y + r * 0.85, x - r * 0.95, y + r * 0.2);
    c.closePath();
  };
  path();
  const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, '#6a1e14'); g.addColorStop(1, '#2a0a06');
  c.fillStyle = g; c.fill();
  c.lineWidth = 5 * u; c.strokeStyle = goldFill(c, y - r, y + r); c.stroke();
  c.lineWidth = 1 * u; c.strokeStyle = 'rgba(255,240,200,0.5)';
  c.save(); c.translate(x, y); c.scale(0.86, 0.86); c.translate(-x, -y); path(); c.stroke(); c.restore();
  // light sweep
  c.save(); path(); c.clip();
  const sx = x - r * 2 + ((S.now * 0.5) % 3) * r * 2;
  const sg = c.createLinearGradient(sx - 20 * u, 0, sx + 20 * u, 0);
  sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,240,200,0.25)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sg; c.fillRect(x - r, y - r * 1.2, r * 2, r * 2.5);
  c.restore();
  c.restore();
}

function variantIcon(c, id, x, y, on) {
  const u = L.u, a = on ? 1 : 0.4;
  c.save(); c.globalAlpha = a;
  if (id === 'chess') {
    c.drawImage(ART.big.N, x - 26 * u, y - 26 * u, 52 * u, 52 * u);
  } else if (id === 'shogi') {
    // a wedge-shaped tile
    c.fillStyle = '#e8c792'; c.strokeStyle = '#5a2e14'; c.lineWidth = 1.5 * u;
    c.beginPath(); c.moveTo(x, y - 20 * u); c.lineTo(x + 13 * u, y - 12 * u); c.lineTo(x + 16 * u, y + 18 * u); c.lineTo(x - 16 * u, y + 18 * u); c.lineTo(x - 13 * u, y - 12 * u); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#3a1a08'; c.beginPath(); c.arc(x, y + 2 * u, 5 * u, 0, Math.PI * 2); c.fill();
  } else if (id === 'tafl') {
    // a 5 x 5 grid with marked corners and the king in the middle
    const s = 7 * u;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const corner = (i === 0 || i === 4) && (j === 0 || j === 4);
      c.fillStyle = corner ? '#c84a2a' : (i + j) % 2 ? '#9a6136' : '#e8c792';
      c.fillRect(x - 2.5 * s + i * s, y - 2.5 * s + j * s, s - 0.5 * u, s - 0.5 * u);
    }
    c.fillStyle = '#fff0c2'; c.beginPath(); c.arc(x, y, 3.2 * u, 0, Math.PI * 2); c.fill();
  } else {
    // three hexes in three shades
    const hex = (hx, hy, r, col) => { c.fillStyle = col; c.beginPath(); for (let k = 0; k < 6; k++) { const ang = k * Math.PI / 3; c.lineTo(hx + r * Math.cos(ang), hy + r * Math.sin(ang)); } c.closePath(); c.fill(); c.strokeStyle = '#3a1a08'; c.lineWidth = 1 * u; c.stroke(); };
    const r = 9 * u;
    hex(x, y - r * 0.9, r, '#e8c792'); hex(x - r * 1.5, y + r * 0.0, r, '#c2905a'); hex(x + r * 1.5, y, r, '#9a6136'); hex(x, y + r * 0.9, r, '#c2905a');
  }
  c.restore();
}

// ------------------------------------------------------------------ game screen
function drawGame(c) {
  const u = L.u, W = L.W, s = S.session, T = uiTheme();
  // top bar: the back chip and the title sit on the colour slash
  const Ls = S.lesson;
  if (Ls) uiChip(c, 'menu', '◂ MAP', 10 * u, L.top + 8 * u, 70 * u, () => { sfx('click'); openMap(Ls.idx); });
  else if (isLan()) uiChip(c, 'menu', '◂ LOBBY', 10 * u, L.top + 8 * u, 78 * u, () => { sfx('click'); lanToLobby(); });
  else uiChip(c, 'menu', '◂ MENU', 10 * u, L.top + 8 * u, 70 * u, () => { sfx('click'); toTitle(); });
  if (!Ls) uiChip(c, 'flip', 'FLIP ⟲', W - 82 * u, L.top + 8 * u, 70 * u, flipBoard, { dark: true });
  if (!Ls && isShogi()) uiChip(c, 'kanji', SAVE.shogiKanji ? 'ICONS' : '漢 KANJI', W - 164 * u, L.top + 8 * u, 74 * u, toggleKanji, { dark: true });
  headText(c, Ls ? 'LESSON ' + (Ls.idx + 1) : VARIANTS[s.variant].title.toUpperCase(), 94 * u, L.top + 15 * u, 21 * u, { ang: -0.05, color: T.on, spacing: 1 * u });
  uiTag(c, Ls ? Ls.run.def.title.toUpperCase() + (Ls.run.kind === 'game' && Ls.run.step.par ? ` · MOVE ${Math.ceil((s.moves.length + 1) / 2)} · PAR ${Ls.run.step.par}` : '') : isAI() ? 'VS COMPUTER · ' + aiLevel().name.toUpperCase() : isLan() ? 'LAN · VS ' + lanOpp() : 'PASS & PLAY', (isLan() ? 104 : 96) * u, L.top + 35 * u, 8.5 * u, { ang: -0.05, bg: UI_INK, color: UI_WHITE });

  // board (squashes through the middle while it turns around)
  let squash = 1;
  if (S.flip) squash = Math.max(0.02, Math.abs(Math.cos(Math.PI * clamp((S.now - S.flip.t0) / CFG.flipAnim, 0, 1))));
  const sh = S.shake > 0 ? Math.sin(S.now * 70) * 3 * u * (S.shake / 0.25) : 0;
  c.save();
  c.translate(sh, 0);
  const midY = L.by + L.bw / 2;
  c.translate(0, midY); c.scale(1, squash); c.translate(0, -midY);
  // board shadow: a hard offset block in the game's colour
  c.fillStyle = T.main; c.fillRect(L.bx + 6 * u, L.by + 6 * u, L.bw, L.bw);
  c.drawImage(ART.board[S.orient], L.bx, L.by);
  drawBoardMarks(c);
  drawPieces(c);
  if (S.review) {
    c.lineWidth = 3 * u; c.strokeStyle = rgba(T.main, 0.6 + 0.35 * Math.sin(S.now * 4));
    c.strokeRect(L.bx - 3 * u, L.by - 3 * u, L.bw + 6 * u, L.bw + 6 * u);
  }
  c.restore();

  if (Ls && Ls.run.kind !== 'game') { drawLessonUI(c); drawToast(c); if (S.promo) drawPromo(c); if (Ls.phase === 'done') drawLessonDone(c); return; }
  // plates: the side at the bottom of the board sits below it
  drawPlate(c, 1 - S.orient, L.plateTop + 2 * u, squash);
  drawPlate(c, S.orient, L.plateBot + 8 * u, squash);
  drawTicker(c);
  // buttons
  const by = L.btnY + 4 * u, gap = 10 * u;
  // the ticker opens the move list too
  if (s.moves.length) S.buttons.push({ id: 'ticker', r: [L.bx, L.ticker, L.bw, 30 * u], fn: openMoveList });
  if (S.review) {
    const n = s.moves.length;
    button(c, 'rev_prev', [W / 2 - 170 * u, by, 66 * u, 44 * u], '◀', 18 * u, { disabled: S.review.ply === 0 }, () => stepReview(-1));
    button(c, 'rev_next', [W / 2 - 94 * u, by, 66 * u, 44 * u], '▶', 18 * u, { disabled: S.review.ply === n }, () => stepReview(1));
    button(c, 'rev_back', [W / 2 - 18 * u, by, 184 * u, 44 * u], 'BACK TO GAME', 16 * u, { hot: true }, closeReview);
  } else {
    const bw = (Math.min(W - 24 * u, 336 * u) - 2 * gap) / 3, bx = W / 2 - (bw * 3 + gap * 2) / 2 - 2 * u;
    button(c, 'undo', [bx, by, bw, 44 * u], '↶ UNDO', 15 * u, { disabled: !s.moves.length || !!s.result || isLan() }, undoMove);
    button(c, 'moves', [bx + bw + gap, by, bw, 44 * u], '☰ MOVES', 15 * u, { disabled: !s.moves.length }, openMoveList);
    if (Ls) button(c, 'l_hint', [bx + 2 * (bw + gap), by, bw, 44 * u], Ls.run.noHints ? 'NO HINTS' : 'HINT', 15 * u, { disabled: Ls.run.noHints || !!s.result || !humanTurn() || !!Ls.hint || !!S.ai }, lessonHint);
    else if (isLan()) button(c, 'new', [bx + 2 * (bw + gap), by, bw, 44 * u], 'LEAVE', 15 * u, { on: !!S.confirmNew }, () => {
      if (!s.result && !S.lanGone && !S.confirmNew) { S.confirmNew = S.now; sfx('tick'); return; }
      S.confirmNew = 0; lanToLobby();
    });
    else button(c, 'new', [bx + 2 * (bw + gap), by, bw, 44 * u], 'NEW GAME', 15 * u, { on: !!S.confirmNew }, () => {
      if (s.moves.length && !s.result && !S.confirmNew) { S.confirmNew = S.now; sfx('tick'); return; }
      S.confirmNew = 0; newGame();
    });
  }
  if (S.confirmNew && S.now - S.confirmNew < 2.5) {
    uiTag(c, isLan() ? 'TAP LEAVE AGAIN TO LEAVE THE GAME' : 'TAP NEW GAME AGAIN TO START OVER', W / 2, L.btnY + 66 * u, 9.5 * u, { align: 'center', ang: -0.03, bg: T.main, color: T.on });
  } else S.confirmNew = 0;
  if (isLan() && S.lanGone && !S.over) uiTag(c, S.lanGone === 'left' ? `${lanOpp()} LEFT · TAP LOBBY TO GO BACK` : `LOST TOUCH WITH ${lanOpp()}`, W / 2, L.btnY + 66 * u, 9.5 * u, { align: 'center', ang: -0.03, bg: '#ff8a6a', color: UI_INK });

  drawToast(c);
  if (S.promo) drawPromo(c);
  if (S.over && !S.review) drawOver(c);
  if (S.list) drawMoveList(c);
  if (Ls && Ls.phase === 'done') drawLessonDone(c);
}

// ------------------------------------------------------------------ lesson screen
function wrapLines(c, str, maxW) {
  const out = []; let line = '';
  for (const w of str.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function drawLessonMarks(c) {
  const Ls = S.lesson, st = Ls.run.step, u = L.u, pulse = 0.5 + 0.5 * Math.sin(S.now * 5);
  // glowing target squares
  if (Ls.phase !== 'done') for (const name of st.show || []) {
    const r = cellRect(L.grid.cellOf(name)), x = r[0] + r[2] / 2, y = r[1] + r[3] / 2;
    const g = c.createRadialGradient(x, y, 0, x, y, L.sq * 0.75);
    g.addColorStop(0, `rgba(255,236,150,${0.75 + 0.2 * pulse})`); g.addColorStop(0.6, `rgba(255,200,70,${0.45 + 0.2 * pulse})`); g.addColorStop(1, 'rgba(255,190,60,0.15)');
    c.fillStyle = g; c.fillRect(r[0], r[1], r[2], r[3]);
    c.lineWidth = 3 * u; c.strokeStyle = `rgba(255,250,220,${0.7 + 0.3 * pulse})`;
    c.strokeRect(r[0] + 1.5 * u, r[1] + 1.5 * u, r[2] - 3 * u, r[3] - 3 * u);
  }
  // a piece showing off its moves: the dots appear one by one
  if (st.showMoves && Ls.phase === 'read') {
    const from = L.grid.cellOf(st.showMoves), pos = S.session.pos;
    fillCell(c, from, SKIN.select);
    const seen = new Set(); let i = 0;
    for (const m of pos.legalMoves()) {
      if (m.from !== from || seen.has(m.to)) continue; seen.add(m.to);
      const [x, y] = cellCenter(m.to), a = clamp((S.now - Ls.stepT0) * 4 - i++ * 0.15, 0, 1);
      c.globalAlpha = a;
      if (m.cap) { c.strokeStyle = SKIN.dot; c.lineWidth = L.sq * 0.09; c.beginPath(); c.arc(x, y, L.sq * 0.44, 0, Math.PI * 2); c.stroke(); }
      else { c.fillStyle = SKIN.dot; c.beginPath(); c.arc(x, y, L.sq * 0.15 * (0.6 + 0.4 * a), 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1;
    }
  }
  // explaining arrows (lines of attack): they draw themselves in, one after another
  if (st.arrows && Ls.phase !== 'done') st.arrows.forEach((a, i) => {
    const k = clamp((S.now - Ls.stepT0) * 2.5 - i * 0.5, 0, 1);
    const [f, t] = a.match(/[a-z]\d+|\d[a-i]/g) || []; // squares like 'c11' have two digits
    if (k > 0) drawArrow(c, L.grid.cellOf(f), L.grid.cellOf(t), `rgba(255,120,90,${0.55 + 0.15 * pulse})`, k);
  });
  // hint: the piece and its destination glow, with an arrow between them
  if (Ls.hint) {
    const h = Ls.hint;
    for (const cell of [h.from, h.to]) { if (cell < 0) continue; fillCell(c, cell, `rgba(255,255,230,${0.2 + 0.25 * pulse})`); }
    if (h.from >= 0) drawArrow(c, h.from, h.to, `rgba(255,236,170,${0.7 + 0.3 * pulse})`, 1);
  }
}
/** An arrow from cell to cell; `k` (0..1) draws it partway, for the grow-in. */
function drawArrow(c, from, to, color, k) {
  const [x0, y0] = cellCenter(from), [x1, y1] = cellCenter(to);
  const ang = Math.atan2(y1 - y0, x1 - x0), len = (Math.hypot(x1 - x0, y1 - y0) - L.sq * 0.3) * ease(k);
  c.save(); c.translate(x0, y0); c.rotate(ang);
  c.strokeStyle = color; c.lineWidth = L.sq * 0.14; c.lineCap = 'round';
  c.beginPath(); c.moveTo(L.sq * 0.25, 0); c.lineTo(Math.max(L.sq * 0.25, len - L.sq * 0.2), 0); c.stroke();
  c.fillStyle = color; c.beginPath(); c.moveTo(len + L.sq * 0.12, 0); c.lineTo(len - L.sq * 0.3, -L.sq * 0.25); c.lineTo(len - L.sq * 0.3, L.sq * 0.25); c.closePath(); c.fill();
  c.restore();
}
function drawLessonUI(c) {
  const Ls = S.lesson, run = Ls.run, u = L.u, W = L.W, T = uiTheme(), n = run.def.steps.length;
  // progress: a tag with the part, then one slanted pip per step
  const done = Ls.phase === 'done';
  uiTag(c, run.part || `STEP ${Math.min(run.i + 1, n)} OF ${n}`, W / 2, L.plateTop + 12 * u, 10 * u, { align: 'center', ang: -0.03, bg: T.main, color: T.on });
  uiStepPips(c, W / 2, L.plateTop + 36 * u, n, done ? -1 : run.i, done ? n : run.i + (Ls.phase === 'good' ? 1 : 0));
  if (done) return;
  // the instruction card (or the latest feedback): white like a speech box; the colour when right, black when wrong
  const cx = L.bx + 2 * u, cy = L.plateBot + 8 * u, cw = L.bw - 8 * u, ch = L.btnY - cy - 6 * u;
  const m0 = Ls.msg, msg = m0 && (Ls.phase === 'good' || Ls.phase === 'wrong' || m0.hint || S.now - m0.t0 < 3) ? m0 : null;
  const good = msg && !msg.bad && !msg.hint, bad = msg && msg.bad;
  const pop = msg ? 1 + 0.06 * Math.max(0, 1 - (S.now - msg.t0) * 6) : 1, sk = 6 * u;
  c.save(); c.translate(cx + cw / 2, cy + ch / 2); c.scale(pop, pop); c.translate(-cx - cw / 2, -cy - ch / 2);
  c.fillStyle = good ? UI_WHITE : bad ? '#ff2a48' : T.main; slant(c, cx + 6 * u, cy + 6 * u, cw, ch, sk); c.fill();
  c.fillStyle = good ? T.main : bad ? UI_INK : UI_WHITE; slant(c, cx, cy, cw, ch, sk); c.fill();
  const ink = good ? T.on : bad ? UI_WHITE : UI_INK;
  const str = msg ? msg.text : run.step.say, icon = good ? '✓' : bad ? '✗' : msg && msg.hint ? '?' : '';
  const tx = cx + (icon ? 50 : 18) * u, tw = cw - (icon ? 64 : 34) * u;
  if (icon) {
    c.fillStyle = bad ? '#ff2a48' : UI_INK; slant(c, cx + 12 * u, cy + ch / 2 - 15 * u, 28 * u, 30 * u, 4 * u); c.fill();
    headText(c, icon, cx + 26 * u, cy + ch / 2 + 1 * u, 18 * u, { align: 'center', color: UI_WHITE });
  }
  let size = 15 * u, lines;
  for (;;) { c.font = `500 ${size}px ${F_UI}`; lines = wrapLines(c, str, tw); if (lines.length * size * 1.25 <= ch - 10 * u || size < 11 * u) break; size -= 0.5 * u; }
  const lh = size * 1.25, ty = cy + ch / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((ln, i) => text(c, ln, tx, ty + i * lh, size, { align: 'left', font: F_UI, weight: 500, color: ink }));
  c.restore();
  // shogi: your hand, between the card and the buttons, whenever you hold something
  const hy = lessonHandY();
  if (hy !== null) {
    const x = L.bx + 2 * u, w = L.bw - 8 * u, h = 40 * u;
    c.fillStyle = 'rgba(0,0,0,0.5)'; slant(c, x + 5 * u, hy + 5 * u, w, h, 6 * u); c.fill();
    c.fillStyle = UI_INK; slant(c, x, hy, w, h, 6 * u); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1 * u; slant(c, x + 3 * u, hy + 3 * u, w - 6 * u, h - 6 * u, 5 * u); c.stroke();
    headText(c, 'YOUR HAND', x + 16 * u, hy + 15 * u, 14 * u, { color: UI_WHITE, spacing: 1 * u });
    text(c, Ls.phase === 'play' ? 'TAP TO DROP' : '', x + 16 * u, hy + 30 * u, 8.5 * u, { align: 'left', font: F_UI, weight: 700, color: T.main, spacing: 1 * u });
    drawHand(c, run.side, x, hy, w, h, Ls.phase === 'play', UI_WHITE);
  }
  // buttons
  const by = L.btnY + 4 * u + (hy !== null ? 46 * u : 0);
  if (Ls.phase === 'read') {
    const ready = S.now - Ls.stepT0 > 0.35; // no accidental double-tap skipping
    button(c, 'l_continue', [W / 2 - 150 * u, by, 300 * u, 46 * u], 'CONTINUE  ▸', 20 * u, { hot: true }, () => { if (!ready) return; sfx('click'); advanceLesson(); });
  } else if (Ls.phase === 'play' || Ls.phase === 'wrong' || Ls.phase === 'reply') {
    const bw = 150 * u, gap = 12 * u, busy = Ls.phase !== 'play', goal = run.kind === 'goal';
    // HINT alone for single moves; HINT + RESTART when the step takes several moves
    button(c, 'l_hint', goal ? [W / 2 - bw - gap / 2, by, bw, 44 * u] : [W / 2 - bw / 2, by, bw, 44 * u], run.noHints ? 'NO HINTS' : 'HINT', 16 * u, { disabled: run.noHints || busy || !!Ls.hint }, lessonHint);
    if (goal) button(c, 'l_restart', [W / 2 + gap / 2, by, bw, 44 * u], '↺ RESTART', 16 * u, { disabled: busy || !run.stepMoves }, lessonRestart);
  } else if (Ls.phase === 'good') {
    headText(c, 'NEXT STEP COMING UP…', W / 2, by + 22 * u, 13 * u, { align: 'center', ang: -0.03, color: T.main, spacing: 1.5 * u });
  }
}
function starPos(k) { const u = L.u, cy = L.by + L.bw * 0.2; return [L.W / 2 + (k - 1) * 72 * u, cy + 70 * u + (k === 1 ? -12 : 0) * u]; }
function drawStar(c, x, y, r, fill, dark) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath();
  c.lineWidth = Math.max(1.5 * L.u, r * 0.16); c.lineJoin = 'round';
  // light screens: white stars with black outlines; dark screens: stars in the game's colour, outlined white
  if (fill) { c.fillStyle = dark ? uiTheme().main : UI_WHITE; c.fill(); c.strokeStyle = dark ? UI_WHITE : UI_INK; c.stroke(); }
  else { c.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(11,11,13,0.35)'; c.fill(); c.strokeStyle = dark ? 'rgba(255,255,255,0.3)' : 'rgba(11,11,13,0.55)'; c.stroke(); }
}
function drawLessonDone(c) {
  const Ls = S.lesson, d = Ls.done, u = L.u, W = L.W, T = uiTheme(), t = S.now - d.t0;
  if (t < 0) return;
  const fade = ease(t / 0.4), cy = L.by + L.bw * 0.2;
  c.fillStyle = `rgba(11,11,13,${0.85 * fade})`; c.fillRect(0, 0, W, L.H);
  // a slash of colour sweeps in behind the word
  showBand(c, cy, 96 * u, (t - 0.05) / 0.3, T.main, -0.1);
  c.globalAlpha = ease((t - 0.1) / 0.3);
  uiTag(c, `LESSON ${Ls.idx + 1}`, W / 2 - 40 * u, cy - 50 * u, 14 * u, { align: 'center', ang: -0.1, bg: UI_WHITE, color: UI_INK });
  c.globalAlpha = 1;
  slamWord(c, 'COMPLETE', W / 2, cy + 2 * u, 52 * u, t, { delay: 0.3, shadow: UI_INK, ang: -0.1 });
  // stars pop in one by one
  for (let k = 0; k < 3; k++) {
    const [sx, sy] = starPos(k), st = t - 1.2 - k * 0.38, on = k < d.stars;
    if (t < 1.0) continue;
    if (st < 0 || !on) { drawStar(c, sx, sy + 12 * u, 26 * u, false, true); continue; }
    drawStar(c, sx, sy + 12 * u, 26 * u * (1 + 0.8 * Math.max(0, 1 - st * 4)), true, true);
  }
  const at = ease((t - 2.4) / 0.4);
  if (at > 0) {
    c.globalAlpha = at;
    const slips = Ls.run.slips;
    headText(c, Ls.run.def.done || Ls.run.def.title.toUpperCase() + ' LEARNED', W / 2, cy + 132 * u, 17 * u, { align: 'center', ang: -0.03, color: T.main, spacing: 1.5 * u });
    text(c, slips ? `${slips} slip${slips > 1 ? 's' : ''} (${Ls.run.kind === 'game' ? (Ls.run.step.par ? 'undos, or over par' : 'hints and undos') : 'wrong moves, hints, long ways round'}). Replay for more stars.` : 'Flawless: not a single slip!', W / 2, cy + 154 * u, 11.5 * u, { font: F_UI, weight: 500, color: 'rgba(255,255,255,0.75)' });
    c.globalAlpha = 1;
  }
  if (d.track && t > 3.2) { // a new track won: a tag that slams in above the word
    c.globalAlpha = ease((t - 3.2) / 0.3);
    uiTag(c, `♪ NEW TRACK WON: ${d.track.name.toUpperCase()}`, W / 2, cy - 96 * u, 11 * u, { align: 'center', ang: -0.05, bg: T.main, color: UI_INK });
    c.globalAlpha = 1;
  }
  if (t > 2.6) {
    // next: the lesson after this one if it's open, else (a tier just finished, or nothing written yet) the map
    const vid = Ls.run.variant, by = cy + 178 * u, cst = campaignState(vid, SAVE.lessons), tierDone = cst.tiers.some((t, k) => t.complete && !SAVE.rewards[rewardKey(vid, k)]);
    const nx = cst.nodes[Ls.idx + 1], hasNext = !tierDone && nx && nx.open && !nx.skip;
    if (hasNext) button(c, 'l_next', [W / 2 - 150 * u, by, 300 * u, 52 * u], `NEXT: LESSON ${nx.i + 1}  ▸`, 20 * u, { hot: true }, () => startLesson(nx.i));
    else button(c, 'l_next', [W / 2 - 150 * u, by, 300 * u, 52 * u], tierDone ? 'TIER COMPLETE  ▸' : 'TO THE MAP  ▸', 20 * u, { hot: true }, () => { sfx('click'); openMap(Ls.idx); });
    button(c, 'l_replay', [W / 2 - 150 * u, by + 64 * u, 142 * u, 42 * u], '↺ REPLAY', 15 * u, {}, () => startLesson(Ls.idx));
    button(c, 'l_menu', [W / 2 + 8 * u, by + 64 * u, 142 * u, 42 * u], 'MAP', 15 * u, {}, () => { sfx('click'); openMap(Ls.idx); });
  }
}

function drawBoardMarks(c) {
  const s = S.session, u = L.u, moves = viewMoves();
  // last move
  if (moves.length) {
    for (const cell of moveCells(moves[moves.length - 1])) {
      if (cell < 0) continue;
      fillCell(c, cell, SKIN.last);
    }
  }
  // king in check: a red glow under it
  const pos = viewPos();
  if (pos.inCheck() && !(S.over && !S.review && S.over.r.reason === 'checkmate' && S.now > S.over.t0 + 0.4)) {
    const [x, y] = cellCenter(pos.kings[pos.turn]);
    const pulse = 0.75 + 0.25 * Math.sin(S.now * 8);
    const g = c.createRadialGradient(x, y, 0, x, y, L.sq * 0.75);
    g.addColorStop(0, rgba(SKIN.check, 0.85 * pulse)); g.addColorStop(0.5, rgba(SKIN.check, 0.45 * pulse)); g.addColorStop(1, rgba(SKIN.check, 0));
    c.fillStyle = g; c.fillRect(x - L.sq, y - L.sq, L.sq * 2, L.sq * 2);
  }
  if (S.lesson) drawLessonMarks(c);
  // selection and where it can go
  if (S.sel >= 0 || S.sel <= -100) {
    if (S.sel >= 0) fillCell(c, S.sel, SKIN.select);
    const seen = new Set();
    for (const m of S.targets) {
      if (seen.has(m.to)) continue; seen.add(m.to);
      const [x, y] = cellCenter(m.to);
      const hover = S.drag && S.drag.moved && cellAt(S.drag.x, S.drag.y) === m.to;
      if (hover) fillCell(c, m.to, 'rgba(255,240,200,0.35)');
      if (m.cap) {
        c.strokeStyle = SKIN.dot; c.lineWidth = L.sq * 0.09;
        c.beginPath(); c.arc(x, y, L.sq * 0.44, 0, Math.PI * 2); c.stroke();
      } else {
        c.fillStyle = SKIN.dot; c.beginPath(); c.arc(x, y, L.sq * 0.15, 0, Math.PI * 2); c.fill();
      }
    }
  }
}

function drawPieces(c) {
  const pos = viewPos(), sq = L.sq;
  const hidden = new Set(S.anims.map(a => a.to));
  if (S.drag && S.drag.moved) hidden.add(S.drag.from);
  if (S.promo) hidden.add(S.promo.from);
  const over = S.review ? null : S.over, toppleT = over && (over.r.reason === 'checkmate' || over.r.reason === 'kingCaptured') ? clamp((S.now - over.t0 - 0.1) / 0.7, 0, 1) : 0;
  const flat = isShogi();
  const drawAt = (ch, x, y, scale = 1, shadow = 0.75) => {
    const w = sq * scale;
    if (!flat) { c.globalAlpha = shadow; c.drawImage(ART.shadow, x - w * 0.42, y + w * 0.28, w * 0.84, w * 0.3); c.globalAlpha = 1; }
    blitPiece(c, ART.pieces[ch], ch, x, y, w);
  };
  for (let cell = 0; cell < L.grid.size; cell++) {
    const ch = pos.pieceAt(cell);
    if (!ch || hidden.has(cell)) continue;
    const [x, y] = cellCenter(cell);
    if (toppleT > 0 && cell === over.king) {
      // the beaten king topples over
      const ang = easeInOut(toppleT) * (Math.PI / 2 - 0.15) * (S.orient ? -1 : 1) * ((cell % L.grid.files) < L.grid.files / 2 ? -1 : 1);
      c.save(); c.translate(x, y + sq * 0.38); c.rotate(ang); c.translate(-x, -y - sq * 0.38);
      drawAt(ch, x, y, 1, 0.75 * (1 - toppleT));
      c.restore();
      continue;
    }
    drawAt(ch, x, y);
  }
  // captured pieces fading out with a little hop
  for (const f of S.fades) {
    if (f.toPx) { // shogi: into the hand
      const t = easeInOut((S.now - f.t0) / 0.45); if (S.now < f.t0) { const [x, y] = cellCenter(f.cell); drawAt(f.piece, x, y); continue; }
      const [x0, y0] = cellCenter(f.cell), [x1, y1] = f.toPx, w = sq * (1 + 0.3 * Math.sin(Math.PI * t)) * (1 - t) + 28 * L.u * t;
      const ch = t < 0.5 ? f.piece : f.handCh;
      c.save(); c.translate(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * sq * 0.8);
      c.rotate((t < 0.5 ? t : t - 1) * Math.PI); blitPiece(c, ART.pieces[ch], ch, 0, 0, w); c.restore();
      continue;
    }
    const t = clamp((S.now - f.t0) / CFG.captureFade, 0, 1);
    const [x, y] = cellCenter(f.cell);
    c.globalAlpha = 1 - t; c.drawImage(ART.pieces[f.piece], x - sq / 2 * (1 + t * 0.3), y - sq / 2 * (1 + t * 0.3) - t * sq * 0.3, sq * (1 + t * 0.3), sq * (1 + t * 0.3)); c.globalAlpha = 1;
  }
  // sliding pieces
  for (const a of S.anims) {
    const t = ease((S.now - a.t0) / a.dur);
    if (t <= 0 && a.fromPx === undefined) { const [x, y] = cellCenter(a.from); drawAt(a.piece, x, y); continue; }
    const [x0, y0] = a.fromPx || cellCenter(a.from), [x1, y1] = cellCenter(a.to);
    const lift = Math.sin(Math.PI * t) * 0.12;
    drawAt(a.piece, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - lift * sq, 1 + lift, 0.75 - lift);
  }
  // the piece you're dragging, lifted
  if (S.drag && S.drag.moved) {
    const ch = pos.pieceAt(S.drag.from);
    if (ch) drawAt(ch, S.drag.x, S.drag.y - sq * 0.35, CFG.dragLift, 0.5);
  }
}

/** A piece sprite centred on (x, y), w wide. Shogi pieces point away from their owner, so the far side's are turned. */
function blitPiece(c, sp, ch, x, y, w) {
  if (L.vid === 'shogi' && (ch !== ch.toUpperCase() ? 1 : 0) !== S.orient) {
    c.save(); c.translate(x, y); c.rotate(Math.PI); c.drawImage(sp, -w / 2, -w / 2, w, w); c.restore();
  } else c.drawImage(sp, x - w / 2, y - w / 2, w, w);
}
/** The cells a move id touches: [from, to] ('e2e4', '7g7f'); a shogi drop ('P*5e') has from -1. */
const moveCells = id => {
  if (id[1] === '*') return [-1, L.grid.cellOf(id.slice(2, 4))];
  const m = /^([a-z]\d+|\d[a-i])([a-z]\d+|\d[a-i])/.exec(id); // 'e2e4', '7g7f+', hnefatafl 'a4a11'
  return m ? [L.grid.cellOf(m[1]), L.grid.cellOf(m[2])] : [-1, -1];
};

// ------------------------------------------------------------------ shogi: the hand (pieces you've captured, ready to drop)
/** Centre of hand slot `idx` on a side's plate. */
/** Shogi lessons show your hand as a row under the instruction card (null: not now). */
function lessonHandY() {
  const Ls = S.lesson;
  if (!Ls || !isShogi() || Ls.run.kind === 'game' || Ls.phase === 'done') return null;
  return viewPos().handList(Ls.run.side).length ? L.btnY + 2 * L.u : null;
}
function handSlotXY(side, idx) {
  const u = L.u, ly = S.lesson && side === S.lesson.run.side ? lessonHandY() : null;
  const y = ly !== null ? ly : side === S.orient ? L.plateBot + 8 * u : L.plateTop + 2 * u;
  return [L.bx + 2 * u + 132 * u + Math.max(0, idx) * 31 * u, y + 20 * u];
}
function drawHand(c, side, x, y, w, h, live, ink) {
  const u = L.u, T = uiTheme(), pos = viewPos(), list = pos.handList(side), ss = 28 * u;
  const can = live && side === pos.turn && humanTurn() && !S.review && !S.promo && !S.over && !(S.lesson && S.lesson.phase !== 'play');
  if (!list.length) { text(c, 'NO PIECES IN HAND', x + w - 14 * u, y + h / 2, 9 * u, { align: 'right', font: F_UI, weight: 600, color: rgba(ink, 0.35), spacing: 1 * u }); return; }
  list.forEach((hp, i) => {
    const [cx, cy] = handSlotXY(side, i), on = S.sel === -100 - hp.kind && side === pos.turn;
    if (on) { c.fillStyle = T.main; slant(c, cx - 15 * u, y + 2 * u, 30 * u, h - 4 * u, 3 * u); c.fill(); }
    else if (can) { c.strokeStyle = rgba(ink, 0.25); c.lineWidth = 1 * u; slant(c, cx - 14 * u, y + 4 * u, 28 * u, h - 8 * u, 3 * u); c.stroke(); }
    blitPiece(c, ART.small[hp.ch], hp.ch, cx, cy + (on ? -3 * u : 0), ss);
    if (hp.n > 1) {
      c.fillStyle = on ? UI_WHITE : T.main; c.beginPath(); c.arc(cx + 11 * u, cy + 12 * u, 7 * u, 0, Math.PI * 2); c.fill();
      headText(c, String(hp.n), cx + 11 * u, cy + 12.5 * u, 10 * u, { align: 'center', color: on ? UI_INK : T.on });
    }
    if (can) S.buttons.push({ id: 'hand' + side + hp.kind, r: [cx - 15 * u, y, 30 * u, h], fn: () => pickHand(hp.kind) });
  });
}
/** Shogi promotion: two big choices, the promoted piece and the piece as it is. */
function drawShogiPromo(c, p, x, y, w) {
  const u = L.u, T = uiTheme(), ch = S.session.pos.pieceAt(p.from), cw = 128 * u;
  const yes = p.moves.find(m => m.promo), no = p.moves.find(m => !m.promo);
  [['promo_yes', '+' + ch, 'PROMOTE', yes], ['promo_no', ch, 'KEEP IT', no]].forEach(([id, pc, label, m], i) => {
    const cx = x + (w - 2 * cw - 12 * u) / 2 + i * (cw + 12 * u), cy = y + 30 * u, pressed = S.pressed === id;
    c.fillStyle = pressed ? T.main : i === 0 ? UI_WHITE : '#2c2c34'; slant(c, cx, cy, cw, 98 * u, 5 * u); c.fill();
    c.drawImage(ART.big[pc.replace(/[a-z]/, l => l.toUpperCase())], cx + cw / 2 - 30 * u, cy + 2 * u, 60 * u, 60 * u);
    const col = pressed ? T.on : i === 0 ? UI_INK : UI_WHITE;
    headText(c, label, cx + cw / 2, cy + 72 * u, 15 * u, { align: 'center', color: col, spacing: 1 * u });
    text(c, SHOGI_NAMES[pc.toUpperCase()], cx + cw / 2, cy + 88 * u, 9 * u, { font: F_UI, weight: 600, color: rgba(col, 0.6), spacing: 1 * u });
    S.buttons.push({ id, r: [cx, cy, cw, 98 * u], fn: () => commitMove(m, p.dropPx) });
  });
}

function capturedBy(side) {
  // pieces this side has taken during the game, most valuable first
  const out = viewPos().stack.map(e => e.m.cap).filter(p => p && sideOf(p) !== side)
    .map(p => { const ch = ' pnbrqk'[typeOf(p)]; return side ? ch.toUpperCase() : ch; });
  return out.sort((a, b) => VALUE[b.toLowerCase()] - VALUE[a.toLowerCase()]);
}
function material(side) {
  const pos = viewPos(); let v = 0;
  for (let c = 0; c < 64; c++) { const ch = pos.pieceAt(c); if (!ch) continue; const w = VALUE[ch.toLowerCase()]; v += (ch === ch.toUpperCase()) === (side === 0) ? w : -w; }
  return v;
}

function drawPlate(c, side, y, squash) {
  const u = L.u, s = S.session, T = uiTheme(), x = L.bx + 2 * u, w = L.bw - 8 * u, h = 40 * u, sk = 6 * u;
  // while looking back, the plates describe that moment of the game
  const vp = viewPos(), result = S.review ? null : s.result;
  const toMove = !result && vp.turn === side, inCheck = toMove && vp.inCheck();
  const won = result && result.winner === side;
  // the side to move gets a white plate with a pulsing hard shadow; the winner turns the game's colour
  const pulse = 0.5 + 0.5 * Math.sin(S.now * 4), off = (toMove ? 4 + 3 * pulse : 5) * u;
  c.fillStyle = inCheck ? '#ff2a48' : won ? UI_WHITE : toMove ? T.main : 'rgba(0,0,0,0.5)'; slant(c, x + off, y + off, w, h, sk); c.fill();
  c.fillStyle = won ? T.main : toMove ? UI_WHITE : UI_INK; slant(c, x, y, w, h, sk); c.fill();
  if (!toMove && !won) { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1 * u; slant(c, x + 3 * u, y + 3 * u, w - 6 * u, h - 6 * u, sk * 0.8); c.stroke(); }
  const ink = won ? T.on : toMove ? UI_INK : UI_WHITE;
  // king badge
  const ks = 30 * u;
  c.drawImage(ART.big[side ? 'k' : 'K'], x + 10 * u, y + (h - ks) / 2 - 1 * u, ks, ks);
  headText(c, sideName(side), x + 46 * u, y + 14 * u, 15 * u, { color: ink, spacing: 1 * u });
  const thinking = isAI() && toMove && side === aiSide() && !S.review;
  const extra = won ? 'WINNER' : result ? (result.winner === null ? 'DRAW' : '') : inCheck ? 'IN CHECK!'
    : thinking ? 'THINKING' + '.'.repeat(1 + Math.floor(S.now * 3) % 3) : toMove ? (isLan() ? (side === S.session.meta.me ? 'YOUR MOVE' : 'THEIR MOVE') : isAI() ? 'YOUR MOVE' : 'TO MOVE') : '';
  // the computer's plate always says which level it is
  const status = isAI() && side === aiSide() ? aiLevel().name.toUpperCase() + (extra ? ' · ' + extra : '') : extra;
  text(c, status, x + 46 * u, y + 30 * u, 9.5 * u, { align: 'left', font: F_UI, weight: 700, color: inCheck ? '#e0102e' : won ? T.on : toMove ? 'rgba(11,11,13,0.6)' : 'rgba(255,255,255,0.6)', spacing: 1 * u });
  if (isShogi()) { drawHand(c, side, x, y, w, h, toMove && !result, ink); return; }
  if (isTafl()) { // how many enemy pieces this side has taken
    const V = VARIANTS[s.variant], n0 = new V(s.start).counts(), n1 = vp.counts(), taken = n0[1 - side] - n1[1 - side];
    if (taken > 0) {
      const ss = 20 * u, ch = side ? 'A' : 'd';
      headText(c, '× ' + taken, x + w - 12 * u, y + h / 2, 15 * u, { align: 'right', color: toMove ? UI_INK : won ? T.on : T.main });
      c.drawImage(ART.small[ch], x + w - 50 * u - ss, y + (h - ss) / 2, ss, ss);
    }
    return;
  }
  // pieces this side has taken, and the material lead
  const caps = capturedBy(side), ss = 17 * u;
  let cx = x + w - 12 * u;
  const lead = material(side);
  if (lead > 0) { headText(c, '+' + lead, cx, y + h / 2, 14 * u, { align: 'right', color: toMove ? UI_INK : won ? T.on : T.main }); cx -= 24 * u; }
  const maxW = w - 134 * u;
  const step = Math.min(ss * 0.62, caps.length > 1 ? maxW / caps.length : ss);
  for (let i = caps.length - 1; i >= 0; i--) {
    c.drawImage(ART.small[caps[i]], cx - ss, y + (h - ss) / 2, ss, ss);
    cx -= step;
  }
}

function drawTicker(c) {
  const u = L.u, s = S.session, T = uiTheme(), y = L.ticker + 17 * u;
  if (S.review) {
    const p = S.review.ply, n = s.moves.length;
    const label = p === 0 ? 'Start position' : `${Math.ceil(p / 2)}.${p % 2 ? '' : '..'} ${s.sans[p - 1]}`;
    const tw = uiTag(c, 'LOOKING BACK', L.bx + 6 * u, y, 10 * u, { ang: -0.04, bg: T.main, color: T.on });
    text(c, `${label} · move ${p} of ${n}`, L.bx + tw + 16 * u, y, 12 * u, { align: 'left', font: F_UI, weight: 600, color: UI_WHITE, spacing: 0.3 * u });
    return;
  }
  if (!s.sans.length && isTafl()) { text(c, youSide() >= 0 ? (youSide() ? 'You defend: get the king to a corner. The attackers open.' : 'You attack: trap the king. Tap a piece, then where it goes.') : 'Attackers move first. Defenders: get the king to a corner.', L.W / 2, y, 11.5 * u, { font: F_UI, weight: 500, color: 'rgba(255,255,255,0.65)' }); return; }
  if (!s.sans.length && isShogi()) { text(c, 'Sente (bottom) moves first. Tap a piece, then where it goes.', L.W / 2, y, 11.5 * u, { font: F_UI, weight: 500, color: 'rgba(255,255,255,0.65)' }); return; }
  if (!s.sans.length) { text(c, youSide() >= 0 ? (youSide() ? `You play Black. ${isLan() ? lanOpp() : 'The computer'} opens.` : 'You play White. Tap a piece, then where it goes.') : 'White moves first. Tap a piece, then tap where it goes.', L.W / 2, y, 11.5 * u, { font: F_UI, weight: 500, color: 'rgba(255,255,255,0.65)' }); return; }
  // the last few moves, newest on the right in a colour chip
  const parts = [];
  const from = Math.max(0, s.sans.length - CFG.moveListShown);
  for (let i = from - (from % 2); i < s.sans.length; i++) {
    if (i % 2 === 0) parts.push({ t: (i / 2 + 1) + '.', num: true });
    parts.push({ t: s.sans[i], last: i === s.sans.length - 1 });
  }
  c.font = `600 ${13 * u}px ${F_UI}`;
  let total = 0; const gap = 6 * u;
  for (const p of parts) { p.w = c.measureText(p.t).width; total += p.w + gap + (p.last ? 10 * u : 0); }
  let x = Math.max(L.bx + 6 * u, L.W / 2 - total / 2);
  for (const p of parts) {
    if (p.last) { c.fillStyle = T.main; slant(c, x - 2 * u, y - 10 * u, p.w + 12 * u, 20 * u, 3 * u); c.fill(); x += 4 * u; }
    text(c, p.t, x, y, 13 * u, { align: 'left', font: F_UI, weight: 600, color: p.num ? rgba(T.main, 0.7) : p.last ? T.on : 'rgba(255,255,255,0.85)' });
    x += p.w + gap + (p.last ? 6 * u : 0);
  }
}

function drawToast(c) {
  const t = S.toast;
  if (!t) return;
  const age = S.now - t.t0;
  if (age > CFG.checkToast) { S.toast = null; return; }
  const u = L.u, T = uiTheme(), a = Math.min(1, (CFG.checkToast - age) * 4), sc = 1 + 0.6 * Math.max(0, 1 - age * 8);
  const hot = t.color !== PAL.goldLight, shadow = hot ? '#ff2a48' : T.main;
  // a black slab slams in, tilted, with a hard shadow (red for check)
  c.save(); c.translate(L.W / 2 + (1 - ease(age / 0.12)) * 60 * u, L.by + L.bw / 2); c.rotate(-0.08); c.scale(sc, sc); c.globalAlpha = a;
  c.font = `700 ${34 * u}px ${F_HEAD}`;
  const pw = Math.max(170 * u, c.measureText(t.text).width + 56 * u), ph = 58 * u;
  c.fillStyle = shadow; slant(c, -pw / 2 + 8 * u, -ph / 2 + 8 * u, pw, ph, 10 * u); c.fill();
  c.fillStyle = UI_INK; slant(c, -pw / 2, -ph / 2, pw, ph, 10 * u); c.fill();
  c.strokeStyle = UI_WHITE; c.lineWidth = 2 * u; slant(c, -pw / 2 + 5 * u, -ph / 2 + 5 * u, pw - 10 * u, ph - 10 * u, 8 * u); c.stroke();
  headText(c, t.text, 0, 2 * u, 34 * u, { align: 'center', color: UI_WHITE, shadow, sx: 0.05, sy: 0.06, spacing: 1.5 * u });
  c.restore();
}

function drawPromo(c) {
  const u = L.u, p = S.promo, side = S.session.turn, T = uiTheme();
  const t = ease((S.now - p.t0) / 0.2);
  c.fillStyle = `rgba(11,11,13,${0.6 * t})`; c.fillRect(0, 0, L.W, L.H);
  const w = 300 * u, h = 140 * u, x = (L.W - w) / 2, y = L.by + L.bw / 2 - h / 2;
  c.save(); c.translate((1 - t) * 60 * u, 0); c.globalAlpha = t;
  uiCard(c, x, y, w, h, 'off', 8 * u);
  uiTag(c, isShogi() ? 'PROMOTE?' : 'PROMOTE TO', x + 16 * u, y, 12 * u, { ang: -0.04, bg: T.main, color: T.on });
  // tapping anywhere else cancels (registered first so the piece buttons sit on top of it)
  S.buttons.push({ id: 'promo_cancel', r: [0, 0, L.W, L.H], fn: () => { S.promo = null; select(-1); sfx('tick'); } });
  if (isShogi()) { drawShogiPromo(c, p, x, y, w); c.restore(); return; }
  const order = ['q', 'r', 'b', 'n'], cw = 66 * u;
  order.forEach((t2, i) => {
    const ch = side ? t2 : t2.toUpperCase(), cx = x + 20 * u + i * (cw + 2 * u), cy = y + 34 * u;
    const m = p.moves.find(mm => typeOf(mm.promo) === ' pnbrqk'.indexOf(t2));
    const id = 'promo_' + t2, pressed = S.pressed === id;
    c.fillStyle = pressed ? T.main : side ? UI_WHITE : '#2c2c34'; slant(c, cx, cy, cw - 6 * u, 90 * u, 4 * u); c.fill();
    c.drawImage(ART.big[ch], cx + (cw - 6 * u - 58 * u) / 2, cy + 6 * u, 58 * u, 58 * u);
    headText(c, { q: 'QUEEN', r: 'ROOK', b: 'BISHOP', n: 'KNIGHT' }[t2], cx + (cw - 6 * u) / 2, cy + 76 * u, 11 * u, { align: 'center', color: pressed ? T.on : side ? UI_INK : UI_WHITE, spacing: 0.5 * u });
    S.buttons.push({ id, r: [cx, cy, cw - 2 * u, 90 * u], fn: () => commitMove(m, p.dropPx) });
  });
  c.restore();
}

function drawOver(c) {
  const o = S.over, u = L.u, W = L.W, T = uiTheme(), t = S.now - o.t0;
  if (t < 0 || !o.shown) {
    if (!o.shown) button(c, 'show', [W / 2 - 80 * u, L.btnY + 54 * u, 160 * u, 30 * u], 'SHOW RESULT', 13 * u, { hot: true }, () => { o.shown = true; o.t0 = S.now - 1.2; sfx('click'); });
    return;
  }
  const win = o.r.winner !== null && !o.lost;
  const fade = ease(t / 0.4);
  c.fillStyle = `rgba(11,11,13,${0.78 * fade})`; c.fillRect(0, 0, W, L.H);
  const cy = L.by + L.bw * 0.42;
  // slashes of colour sweep across (grey when you lost)
  const band = win ? T.main : o.lost ? '#6e6e78' : '#b8b8c2';
  showBand(c, cy - 4 * u, 104 * u, (t - 0.05) / 0.3, band, -0.1);
  if (win) showBand(c, cy - 120 * u, 26 * u, (t - 0.2) / 0.3, UI_WHITE, 0.14);
  // the winner's king, big, rising in
  const kt = ease((t - 0.1) / 0.6);
  if (win) {
    const ch = o.r.winner ? 'k' : isTafl() ? 'A' : 'K', ks = 120 * u * (0.6 + 0.4 * kt); // (shogi kings stand upright here)
    c.globalAlpha = kt;
    c.drawImage(makeBigCached(ch), W / 2 - ks / 2, cy - 166 * u + (1 - kt) * 30 * u, ks, ks);
    c.globalAlpha = 1;
  }
  const why = isTafl() ? taflWhy(o.r) : L.vid === 'glinski' && o.r.reason === 'stalemate'
    ? `${SIDE_NAMES[1 - o.r.winner][0] + SIDE_NAMES[1 - o.r.winner].slice(1).toLowerCase()} has no legal move but isn't in check. In hex chess that's stalemate, and it's a win for the side that gave it.` : null;
  // banner word: letters slam in one by one
  const word = { checkmate: 'CHECKMATE', stalemate: 'STALEMATE', nomoves: 'NO MOVES', perpetual: 'PERPETUAL', kingCaptured: 'KING TAKEN', escape: 'ESCAPED!', taflRepeat: 'REPEATED', fort: 'EDGE FORT', encircled: 'ENCIRCLED' }[o.r.reason] || 'DRAW';
  slamWord(c, word, W / 2, cy - 4 * u, (word.length > 6 ? 54 : 68) * u, t, { delay: 0.25, ang: -0.1, shadow: UI_INK, color: win ? UI_WHITE : '#e4e4ea' });
  // subtitle
  const st = ease((t - 0.25 - word.length * 0.05 - 0.1) / 0.4);
  if (st > 0) {
    c.globalAlpha = st;
    const sub = o.lost ? (isLan() ? `${lanOpp()} WINS` : 'THE COMPUTER WINS') : win ? (youSide() >= 0 ? 'YOU WIN!' : `${sideNames()[o.r.winner]} ${isTafl() ? 'WIN' : 'WINS'}`) : o.r.reason === 'stalemate' ? `${sideName(S.session.turn)} ${youSide() === S.session.turn ? 'HAVE' : 'HAS'} NO MOVE · DRAW` : REASONS[o.r.reason].toUpperCase();
    uiTag(c, sub, W / 2, cy + 68 * u, (sub.length > 18 ? 13 : 17) * u, { align: 'center', ang: -0.04, bg: win ? UI_WHITE : UI_INK, color: win ? UI_INK : UI_WHITE });
    const nm = Math.ceil(S.session.moves.length / 2);
    text(c, `${nm} move${nm === 1 ? '' : 's'}`, W / 2, cy + 96 * u, 12 * u, { font: F_UI, weight: 600, color: 'rgba(255,255,255,0.7)', spacing: 1 * u });
    // why it ended, when it wasn't an escape or a captured king
    if (why) {
      c.fillStyle = 'rgba(10,10,16,0.82)'; slant(c, W / 2 - 160 * u, cy + 110 * u, 320 * u, 46 * u, 6 * u); c.fill();
      wrapText(c, why, W / 2 - 146 * u, cy + 124 * u, 292 * u, 15 * u, 11.5 * u, UI_WHITE);
    }
    c.globalAlpha = 1;
  }
  // buttons
  if (t > 1.2) {
    const bw = 144 * u, by = cy + (why ? 168 : 116) * u;
    if (S.lesson && win) button(c, 'l_collect', [W / 2 - bw - 6 * u, by, bw, 48 * u], 'FINISH ★', 19 * u, { hot: true }, finishLesson);
    else if (S.lesson) button(c, 'l_retry', [W / 2 - bw - 6 * u, by, bw, 48 * u], 'TRY AGAIN', 19 * u, { hot: true }, lessonGameRetry);
    else if (isLan()) lanRematchButton(c, [W / 2 - bw - 6 * u, by, bw, 48 * u]);
    else button(c, 'rematch', [W / 2 - bw - 6 * u, by, bw, 48 * u], 'REMATCH', 19 * u, { hot: true }, newGame);
    if (S.lesson) button(c, 'omenu', [W / 2 + 6 * u, by, bw, 48 * u], 'MAP', 19 * u, {}, () => { sfx('click'); openMap(S.lesson.idx); });
    else if (isLan()) button(c, 'omenu', [W / 2 + 6 * u, by, bw, 48 * u], 'LOBBY', 19 * u, {}, () => { sfx('click'); lanToLobby(); });
    else button(c, 'omenu', [W / 2 + 6 * u, by, bw, 48 * u], 'MENU', 19 * u, {}, () => { sfx('click'); toTitle(); });
    button(c, 'review', [W / 2 - 84 * u, by + 60 * u, 168 * u, 34 * u], 'SEE THE BOARD', 13 * u, {}, () => { o.shown = false; sfx('click'); });
  }
  if (o.unlock && t > 2.2) drawUnlock(c, o, cy + 222 * u, t - 2.2);
}
/** The piece set a first win earns: its king and queen, the name, and USE IT NOW. */
function drawUnlock(c, o, y, t) {
  const u = L.u, W = L.W, T = uiTheme(), set = o.unlock, a = ease(t / 0.4), pw = 320 * u, ph = 96 * u, x = W / 2 - pw / 2;
  const pop = 1 + 0.25 * Math.max(0, 1 - t * 4);
  c.save(); c.globalAlpha = a; c.translate(W / 2, y + ph / 2); c.scale(pop, pop); c.translate(-W / 2, -y - ph / 2);
  uiCard(c, x, y, pw, ph, 'on', 8 * u);
  const ps = 58 * u;
  const PZ = prizeOf(set.game);
  const two = set.game === 'chess' || set.game === 'glinski' ? [setSprite(set.id, 'Q', Math.round(ps)), setSprite(set.id, 'k', Math.round(ps))] : PZ.lineup(set.id, Math.round(ps)).slice(0, 2);
  c.drawImage(two[0], x + 10 * u, y + 8 * u, ps, ps);
  c.drawImage(two[1], x + 42 * u, y + 8 * u, ps, ps);
  uiTag(c, 'NEW PIECES WON', x + 112 * u, y + 16 * u, 9.5 * u, { ang: -0.04, bg: UI_INK, color: T.main });
  headText(c, set.name.toUpperCase(), x + 114 * u, y + 40 * u, 19 * u, { color: UI_INK, spacing: 0.5 * u });
  c.restore();
  uiTag(c, 'NEW!', x - 4 * u, y - 2 * u, 11 * u, { ang: -0.2, bg: T.main, color: T.on });
  if (t > 0.3) {
    if (PZ.piece() === set.id) headText(c, 'EQUIPPED ✓', x + 114 * u, y + 72 * u, 13 * u, { color: UI_INK, spacing: 1 * u });
    else button(c, 'unlock_use', [x + 112 * u, y + 56 * u, pw - 128 * u, 32 * u], 'USE IT NOW', 14 * u, { hot: true }, () => { PZ.setPieces(set.id); sfx('promote'); burst([W / 2, y + ph / 2], 30, [T.main, '#ffffff', UI_INK], 1.3); });
  }
}
const BIGCACHE = {};
/** A big shogi piece for menus (any screen, whatever board is showing). */
function shogiBig(ch) {
  const n = Math.round(120 * L.u), k = 'menu.shogi' + ch + (SAVE.shogiKanji ? 'kj' : '');
  if (!BIGCACHE[k] || BIGCACHE[k].width !== n) BIGCACHE[k] = makeShogiSprite(ch, n);
  return BIGCACHE[k];
}
/** A big Hnefatafl piece for menus. */
function taflBig(ch) {
  const n = Math.round(120 * L.u), k = 'menu.tafl' + ch;
  if (!BIGCACHE[k] || BIGCACHE[k].width !== n) BIGCACHE[k] = makeTaflSprite(ch, n);
  return BIGCACHE[k];
}
function makeBigCached(ch) {
  const n = Math.round(120 * L.u);
  const k = L.vid + ch;
  if (!BIGCACHE[k] || BIGCACHE[k].width !== n) BIGCACHE[k] = isShogi() ? makeShogiSprite(ch, n) : isTafl() ? makeTaflSprite(ch, n) : makePieceSprite(ch, n);
  return BIGCACHE[k];
}

// ================================================================== input
function hitButton(x, y) {
  for (let i = S.buttons.length - 1; i >= 0; i--) {
    const b = S.buttons[i], [bx, by, bw, bh] = b.r;
    if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) return b;
  }
  return null;
}

function onDown(x, y) {
  audioUnlock();
  S.touch = { x, y, down: true };
  const b = hitButton(x, y);
  // the move list scrolls by dragging (a drag cancels the tap on a row)
  if (S.list) { const R = listRect(); if (x >= R.x && x <= R.x + R.w && y >= R.y + R.head && y <= R.y + R.h) S.list.drag = { y0: y, s0: S.list.scroll, moved: false }; }
  if (S.screen === 'map' && !S.map.reward && !(b && /^(card|map_menu)/.test(b.id))) S.map.drag = { y0: y, s0: S.map.scroll, moved: false };
  if (S.screen === 'title' && !S.setup && !S.pick) S.car.drag = { x0: x, y0: y, dx: 0, moved: false };
  if (b) { S.pressed = b.id; return; }
  if (S.screen !== 'game' || S.flip || S.review) return;
  if (S.lesson && S.lesson.phase !== 'play') return;
  const s = S.session;
  if (s.result || S.promo || !humanTurn()) return;
  const cell = cellAt(x, y);
  if (cell < 0) { select(-1); return; }
  // a legal target of the selected piece: move there
  if (S.sel !== -1 && S.targets.some(m => m.to === cell)) { tryMove(S.sel, cell); return; }
  const ch = s.pos.pieceAt(cell);
  if (ch && (ch === ch.toLowerCase() ? 1 : 0) === s.turn) {
    if (S.sel !== cell) sfx('tick', 0.7);
    select(cell);
    S.drag = { from: cell, x, y, x0: x, y0: y, moved: false };
    return;
  }
  if (ch && S.sel < 0) { sfx('nope', 0.6); }
  select(-1);
}
function onMove(x, y) {
  S.touch.x = x; S.touch.y = y;
  const cd = S.screen === 'title' && S.car.drag;
  if (cd) {
    cd.dx = x - cd.x0;
    if (!cd.moved && Math.abs(cd.dx) > 12 * L.u && Math.abs(cd.dx) > Math.abs(y - cd.y0)) { cd.moved = true; S.pressed = null; }
    if (cd.moved) return;
  }
  const md = S.screen === 'map' && S.map.drag;
  if (md) {
    if (!md.moved && Math.abs(y - md.y0) > 8 * L.u) { md.moved = true; S.pressed = null; }
    if (md.moved) S.map.scroll = Math.max(0, md.s0 - (y - md.y0));
    return;
  }
  const ld = S.list && S.list.drag;
  if (ld) {
    if (!ld.moved && Math.abs(y - ld.y0) > 8 * L.u) { ld.moved = true; S.pressed = null; }
    if (ld.moved) S.list.scroll = Math.max(0, ld.s0 - (y - ld.y0));
    return;
  }
  const d = S.drag;
  if (!d) return;
  d.x = x; d.y = y;
  if (!d.moved && Math.hypot(x - d.x0, y - d.y0) > L.sq * 0.2) d.moved = true;
}
function onUp(x, y) {
  S.touch.down = false;
  if (S.list && S.list.drag) { const moved = S.list.drag.moved; S.list.drag = null; if (moved) return; }
  if (S.screen === 'map' && S.map.drag) { const moved = S.map.drag.moved; S.map.drag = null; if (moved) return; }
  if (S.car.drag) {
    const cd = S.car.drag; S.car.drag = null;
    if (cd.moved) { if (Math.abs(cd.dx) > 40 * L.u) carSwitch(cd.dx < 0 ? 1 : -1); return; }
  }
  if (S.pressed) {
    const b = hitButton(x, y), id = S.pressed;
    S.pressed = null;
    if (b && b.id === id && !b.disabled && b.fn) b.fn();
    return;
  }
  const d = S.drag;
  S.drag = null;
  if (!d || !d.moved) return; // a tap: keep the piece selected
  const cell = cellAt(x, y);
  if (cell >= 0 && cell !== d.from && tryMove(d.from, cell, [x, y - L.sq * 0.35])) return;
  if (cell !== d.from && cell >= 0) sfx('nope', 0.6);
  // dropped somewhere it can't go: it slides back
  S.anims.push({ piece: S.session.pos.pieceAt(d.from), from: d.from, to: d.from, fromPx: [x, y - L.sq * 0.35], t0: S.now, dur: 0.12 });
}

// pointer position in column coordinates (the column starts L.offX from the window's left edge)
const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * L.dpr - L.offX, (e.clientY - r.top) * L.dpr]; };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); onDown(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointermove', e => { onMove(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointerup', e => { onUp(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointercancel', () => { S.touch.down = false; S.drag = null; S.pressed = null; });
/** Back (Android's back button, and Esc on a keyboard): closes the top layer, or goes up one screen. Returns false
 *  only on the bare title screen, where Android then leaves the app. */
function goBack() {
  if (S.screen === 'title') {
    if (S.pick) { S.pick = null; sfx('tick'); return true; }
    if (S.setup) { S.setup = null; sfx('tick'); return true; }
    return false;
  }
  if (S.screen === 'lan') return lanBack();
  if (S.screen === 'settings') { pcCloseSettings(); return true; }
  if (S.screen === 'style') { if (S.style && S.style.pop) S.style.pop = null; else toTitle(); sfx('tick'); return true; }
  if (S.screen === 'map') { if (S.map.reward) S.map.reward = null; else if (S.map.sel >= 0) S.map.sel = -1; else toTitle(); sfx('tick'); return true; }
  if (S.screen === 'game') {
    if (S.list) { S.list = null; sfx('tick'); return true; }
    if (S.review) { closeReview(); return true; }
    if (S.promo) { S.promo = null; select(-1); sfx('tick'); return true; }
    sfx('click');
    if (S.lesson) openMap(S.lesson.idx); else if (isLan()) lanToLobby(); else toTitle();
    return true;
  }
  toTitle(); return true;
}
{ // Android's back button (the @capacitor/app plugin; absent in a browser)
  const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (capApp && capApp.addListener) capApp.addListener('backButton', () => { if (!goBack()) capApp.exitApp(); });
}
window.addEventListener('keydown', e => {
  if (S.screen === 'title' && !S.setup && !S.pick && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { carSwitch(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if (e.key === 'Escape') { goBack(); return; }
  if (S.screen !== 'game') return;
  if (e.key === 'ArrowLeft') stepReview(-1);
  else if (e.key === 'ArrowRight') { if (S.review && S.review.ply === S.session.moves.length) closeReview(); else stepReview(1); }
  else if (e.key === 'm') { if (S.list) S.list = null; else openMoveList(); }
  else if (S.review) return;
  else if (e.key === 'z' || e.key === 'Backspace') undoMove();
  else if (e.key === 'f') flipBoard();
});

// ================================================================== main loop
let last = 0;
function frame(ts) {
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
  last = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
window.addEventListener('resize', resize);
{ // the saved board, if it's still unlocked
  const b = cosmeticOpen('boards', SAVE.board, SAVE.lessons) ? SAVE.board : 'wood';
  BOARD_ID = b; Object.assign(SKIN, BOARD_STYLES[b].marks);
}
{ // the saved piece set, if it's still unlocked
  const p = cosmeticOpen('pieces', SAVE.pieces, SAVE.lessons) ? SAVE.pieces : 'wood';
  PIECES_ID = p; SKIN.pieces = chessLook(p);
  HEX_PIECES_ID = cosmeticOpen('glinskiPieces', SAVE.glinskiPieces, SAVE.lessons) ? SAVE.glinskiPieces : 'wood';
}
{ // the saved shogi board and piece style, if still unlocked
  SHOGI_BOARD_ID = cosmeticOpen('shogiBoards', SAVE.shogiBoard, SAVE.lessons) ? SAVE.shogiBoard : 'kaya';
  SHOGI_PIECES_ID = cosmeticOpen('shogiPieces', SAVE.shogiPieces, SAVE.lessons) ? SAVE.shogiPieces : 'boxwood';
}
{ // the saved Hnefatafl board and piece style, if still unlocked
  TAFL_BOARD_ID = cosmeticOpen('taflBoards', SAVE.taflBoard, SAVE.lessons) ? SAVE.taflBoard : 'ash';
  HEX_BOARD_ID = cosmeticOpen('glinskiBoards', SAVE.glinskiBoard, SAVE.lessons) ? SAVE.glinskiBoard : 'emerald';
  TAFL_PIECES_ID = cosmeticOpen('taflPieces', SAVE.taflPieces, SAVE.lessons) ? SAVE.taflPieces : 'glass';
}
resize();
// the board coordinates use the display font: redraw once the fonts arrive
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { ART = makeArt(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; if (S.session && S.screen === 'game' && !S.lesson && !isLan()) storeGame(S.slot, S.session); } });
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.KINGSROAD = {
  back: goBack,
  S, L, CFG,
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  tap(x, y) { onDown(x, y); onUp(x, y); },
  drag(x0, y0, x1, y1) { onDown(x0, y0); onMove((x0 + x1) / 2, (y0 + y1) / 2); onMove(x1, y1); onUp(x1, y1); },
  cellCenter: name => cellCenter(L.grid.cellOf(name)), cellAt: (x, y) => cellAt(x, y),
  tapCell(name) { const [x, y] = cellCenter(L.grid.cellOf(name)); this.tap(x, y); },
  /** 'e2e4' / '7g7f' / '8h2b+' (taps PROMOTE or KEEP when asked) / 'P*5e' (taps the hand piece, then the square). */
  move(id) {
    if (id[1] === '*') { draw(); this.button('hand' + S.session.turn + ' PLNSGBR'.indexOf(id[0])); this.tapCell(id.slice(2, 4)); return; }
    const [f, t] = moveCells(id); this.tapCell(L.grid.name(f)); this.tapCell(L.grid.name(t));
    if (S.promo && isShogi()) { draw(); this.button(id.endsWith('+') ? 'promo_yes' : 'promo_no'); }
    else if (S.promo && /[qrbn]$/.test(id)) { draw(); this.button('promo_' + id.slice(-1)); } // chess and hex chess: pick the piece
  },
  startPass, toggleKanji,
  button(id) { draw(); const b = S.buttons.find(b => b.id === id); if (!b) return false; this.tap(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); draw(); return true; },
  startGame, newGame, toTitle, carSwitch, openMap, mapLayout, openStyle, setBoard, setPieces, setHexPieces, isTafl, openPick, setShogiBoard, setShogiPieces, setTaflBoard, setTaflPieces, setHexBoard, toggleKanji, flipBoard, undoMove, startAIGame, startLesson, advanceLesson, lessonHint, lessonRestart, commitMove, beginOver, openReview, closeReview, stepReview, openMoveList, listRect,
};
