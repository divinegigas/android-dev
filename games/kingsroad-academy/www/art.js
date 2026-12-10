'use strict';
// Kingsroad Academy: everything you see, plus input and the main loop.
// The layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).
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
const REASONS = { checkmate: 'Checkmate', stalemate: 'Stalemate', fifty: 'Fifty-move rule', repetition: 'Threefold repetition', material: 'Insufficient material' };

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
const L = { W: 1, H: 1, u: 1, dpr: 1, safeTop: 0, safeBottom: 0, sq: 1, frame: 1, bx: 0, by: 0, bw: 1, top: 0, plateTop: 0, plateBot: 0, ticker: 0, btnY: 0 };
let ART = null, BG = null;

function cssInset(name) { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0; }

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = document.body.clientWidth || window.innerWidth, h = document.body.clientHeight || window.innerHeight;
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  L.dpr = dpr; L.W = cv.width; L.H = cv.height;
  L.safeTop = cssInset('--sat') * dpr; L.safeBottom = cssInset('--sab') * dpr;
  const avail = L.H - L.safeTop - L.safeBottom;
  L.u = Math.min(L.W / 360, avail / 740);
  const u = L.u;
  // the board: as wide as the screen allows (up to 352 units), frame around the squares
  L.frame = Math.round(13 * u);
  L.sq = Math.floor((Math.min(L.W - 8 * u, 352 * u) - 2 * L.frame) / 8);
  L.bw = L.sq * 8 + 2 * L.frame;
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

// board cell <-> screen. The squares start at (bx + frame, by + frame).
function cellRect(c, orient = S.orient) {
  let x = c % 8, y = c >> 3;
  if (orient) { x = 7 - x; y = 7 - y; }
  return [L.bx + L.frame + x * L.sq, L.by + L.frame + (7 - y) * L.sq, L.sq, L.sq];
}
function cellCenter(c) { const r = cellRect(c); return [r[0] + r[2] / 2, r[1] + r[3] / 2]; }
function cellAt(px, py) {
  const x = Math.floor((px - L.bx - L.frame) / L.sq), yy = Math.floor((py - L.by - L.frame) / L.sq);
  if (x < 0 || x > 7 || yy < 0 || yy > 7) return -1;
  let fx = x, fy = 7 - yy;
  if (S.orient) { fx = 7 - fx; fy = 7 - fy; }
  return fy * 8 + fx;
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
  drawPiece(x, type, side, styleId ? PIECE_STYLES[styleId] : SKIN.pieces);
  return c;
}
let PIECES_ID = 'wood';
/** Puts a piece set on and redraws every piece sprite. */
function setPieces(id) {
  if (!PIECE_STYLES[id]) id = 'wood';
  PIECES_ID = id; SAVE.pieces = id; saveNow();
  SKIN.pieces = PIECE_STYLES[id];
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
function makeBoard(orient) { return drawBoardImage(BOARD_ID, orient, L.bw, L.frame, L.sq, L.dpr, true); }
/** Small boards for the style menu, with a few pieces standing on them. Cached per size. */
const PREVIEWS = {};
function boardPreview(style, size) {
  const key = style + size;
  if (PREVIEWS[key]) return PREVIEWS[key];
  const fr = Math.round(size * 0.045), sq = Math.floor((size - fr * 2) / 8), bw = sq * 8 + fr * 2;
  const c = drawBoardImage(style, 0, bw, fr, sq, L.dpr, false), x = c.getContext('2d');
  const put = (ch, name) => { const file = name.charCodeAt(0) - 97, rank = +name[1]; x.drawImage(makePieceSprite(ch, sq), fr + file * sq, fr + (8 - rank) * sq); };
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
  for (const ch of 'PNBRQKpnbrqk') {
    A.pieces[ch] = makePieceSprite(ch, sq);
    A.small[ch] = makePieceSprite(ch, Math.round(18 * L.u));
    A.big[ch] = makePieceSprite(ch, Math.round(64 * L.u));
  }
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

/** A tappable button, registered for this frame. */
function button(c, id, r, label, size, opts, onTap) {
  const [x, y, w, h] = r, u = L.u;
  const pressed = S.pressed === id, off = opts.disabled;
  c.save();
  if (pressed && !off) { c.translate(x + w / 2, y + h / 2); c.scale(0.96, 0.96); c.translate(-x - w / 2, -y - h / 2); }
  if (opts.hot && !off) {
    const g = c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#f6d27a'); g.addColorStop(0.5, '#d9a440'); g.addColorStop(1, '#a8701e');
    c.fillStyle = g; c.beginPath(); c.roundRect(x, y, w, h, h * 0.22); c.fill();
    c.lineWidth = 1.5 * u; c.strokeStyle = '#fff1c4'; c.stroke();
    text(c, label, x + w / 2, y + h / 2 + 1, size, { color: '#3a1c06', shadow: 'rgba(255,240,200,0.6)', spacing: size * 0.06 });
  } else {
    woodPanel(c, x, y, w, h, h * 0.22, { edge: off ? 'rgba(227,181,90,0.2)' : opts.on ? PAL.gold : 'rgba(227,181,90,0.55)', lw: opts.on ? 2 : 1.2 });
    text(c, label, x + w / 2, y + h / 2 + 1, size, { color: off ? 'rgba(246,230,196,0.35)' : opts.on ? PAL.goldLight : PAL.cream, spacing: size * 0.05 });
  }
  if (opts.sub) text(c, opts.sub, x + w / 2, y + h - 8 * u, 9 * u, { font: F_UI, weight: 500, color: off ? 'rgba(246,230,196,0.35)' : 'rgba(246,230,196,0.7)' });
  c.restore();
  S.buttons.push({ id, r, fn: onTap, disabled: off });
}

// ================================================================== game flow
const isAI = () => S.session && S.session.mode === 'ai';
const aiSide = () => 1 - S.session.meta.human;
const aiLevel = () => CFG.aiLevels[clamp(S.session.meta.level | 0, 0, CFG.aiLevels.length - 1)];
/** Whose turn it is to touch the board: everyone's in pass & play, only yours against the computer. */
const humanTurn = () => !isAI() || S.session.turn === S.session.meta.human;
/** Names on the plates and in the result: WHITE / BLACK, or YOU / COMPUTER. */
const sideName = side => isAI() ? (side === S.session.meta.human ? 'YOU' : 'COMPUTER') : SIDE_NAMES[side];

function startGame(session) {
  S.session = session || new Session('chess', null, 'pass');
  S.slot = S.session.variant + '.' + S.session.mode;
  S.screen = 'game'; S.setup = null; S.ai = null; S.review = null; S.list = null; S.lesson = null;
  S.sel = -1; S.targets = []; S.drag = null; S.anims = []; S.fades = []; S.promo = null; S.over = null; S.fx = []; S.toast = null;
  S.orient = isAI() ? S.session.meta.human : SAVE.autoFlip ? S.session.turn : 0; S.flip = null; S.autoFlipAt = 0;
  if (S.session.result) beginOver(true);
  else maybeStartAI();
}
function toTitle() {
  if (S.session && !S.lesson && S.screen === 'game') storeGame(S.slot, S.session);
  S.screen = 'title'; S.over = null; S.promo = null; S.ai = null; S.lesson = null;
  S.car.enterT0 = S.now; S.car.drag = null;
}
/** A fresh game with the same settings as the current one (pass & play, or the same computer level and side). */
function newGame() {
  const old = S.session;
  if (old && old.mode === 'ai') { startAIGame(old.meta.level, old.meta.pick); return; }
  storeGame('chess.pass', null); startGame(new Session('chess', null, 'pass')); sfx('castle', 0.8);
}
/** side: 0 white, 1 black, 2 random. */
function startAIGame(level, side) {
  const human = side === 2 ? (Math.random() < 0.5 ? 0 : 1) : side;
  storeGame('chess.ai', null);
  startGame(new Session('chess', null, 'ai', { level, human, pick: side }));
  sfx('castle', 0.8);
}

// ================================================================== the computer's turn
// The search runs a slice per frame (CFG.aiSliceMs); when it's done and the pieces have stopped moving,
// its move goes through the same commitMove() as a tap.
function maybeStartAI() {
  const s = S.session;
  if (!isAI() || s.result || s.turn !== aiSide() || S.ai) return;
  const pos = new Chess(s.pos.toString());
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

function select(cell) {
  const s = S.session;
  S.sel = cell;
  S.targets = cell >= 0 ? s.legal().filter(m => m.from === cell) : [];
}

/** Plays a move from the touch player. Opens the promotion picker when a pawn reaches the far rank. */
function tryMove(from, to, dropPx) {
  const s = S.session;
  const moves = s.legal().filter(m => m.from === from && m.to === to);
  if (!moves.length) return false;
  if (moves.length > 1) { S.promo = { moves, from, to, t0: S.now, dropPx }; return true; }
  commitMove(moves[0], dropPx);
  return true;
}

/** Where a move captures, and what (looked up before the move is made). */
function captureOf(pos, m) {
  const cell = m.kind === MV_EP ? m.to + (sideOf(m.p) ? 8 : -8) : (m.cap ? m.to : -1);
  return [cell, cell >= 0 ? pos.pieceAt(cell) : ''];
}
/** Slides the moved piece (and the rook when castling) and fades out a captured piece. `after` is the position
 *  once the move is made. Returns the slide time. */
function queueAnims(m, capCell, capPiece, after, dropPx) {
  const dur = dropPx ? 0.09 : CFG.moveAnim;
  S.anims.push({ piece: after.pieceAt(m.to), from: m.from, to: m.to, fromPx: dropPx, t0: S.now, dur });
  if (m.kind === MV_CASTLE_K || m.kind === MV_CASTLE_Q) {
    const k = m.kind === MV_CASTLE_K, rf = k ? m.from + 3 : m.from - 4, rt = k ? m.from + 1 : m.from - 1;
    S.anims.push({ piece: after.pieceAt(rt), from: rf, to: rt, t0: S.now + 0.08, dur: CFG.moveAnim });
  }
  if (capPiece) S.fades.push({ piece: capPiece, cell: capCell, t0: S.now + dur * 0.7 });
  return dur;
}
function moveSound(m, capPiece) {
  if (m.kind === MV_CASTLE_K || m.kind === MV_CASTLE_Q) sfx('castle');
  else if (capPiece) sfx('capture');
  else sfx('move');
}

function commitMove(m, dropPx) {
  const s = S.session, pos = s.pos;
  const [capCell, capPiece] = captureOf(pos, m);
  const rec = s.play(m);
  if (!rec) return;
  const dur = queueAnims(m, capCell, capPiece, pos, dropPx);
  select(-1); S.drag = null; S.promo = null;
  // sound, feel, effects
  const check = /[+#]$/.test(rec.san);
  moveSound(m, capPiece);
  if (capPiece && !(m.kind === MV_CASTLE_K || m.kind === MV_CASTLE_Q)) { buzz(18); burst(cellCenter(capCell), 14, ['#e8c792', '#9a6136', '#fff0c2'], 1); }
  if (m.promo) { sfx('promote', 0.9, 0.05); burst(cellCenter(m.to), 30, ['#fff0c2', '#e3b55a', '#ffffff'], 1.4); showToast('PROMOTED!', PAL.goldLight); }
  // a wrong lesson move is about to slide back: no CHECK! fanfare for it
  const wrongLesson = S.lesson && !S.lesson.replying && S.lesson.run.kind === 'move' && !S.lesson.run.matches(s.moves[s.moves.length - 1]);
  if (check && !s.result && !wrongLesson) { sfx('check', 1, 0.08); buzz([20, 40, 20]); showToast('CHECK!', '#ff8a6a'); S.shake = 0.25; }
  if (S.lesson && S.lesson.run.kind === 'game') {
    S.lesson.hint = null;
    if (s.result) beginOver(false); else maybeStartAI();
    return;
  }
  if (S.lesson) { if (!S.lesson.replying) lessonMoved(m, s.moves[s.moves.length - 1]); return; }
  storeGame(S.slot, s);
  if (s.result) beginOver(false);
  else if (SAVE.autoFlip && s.mode === 'pass') S.autoFlipAt = S.now + CFG.autoFlipDelay + dur;
  maybeStartAI();
}

function undoMove() {
  const s = S.session;
  if (!s || !s.moves.length || (S.lesson && S.lesson.run.kind !== 'game')) { sfx('nope'); return; }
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
function startLesson(idx) {
  const run = new LessonRun('chess', LESSONS.chess[idx]);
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
      S.anims = [{ piece, from: m.to, to: m.from, t0: S.now, dur: 0.2 }]; S.fades = [];
      Ls.phase = 'play';
    });
    return;
  }
  const finish = () => {
    if (r === 'done') {
      Ls.phase = 'good'; Ls.msg = { text: run.step.good || 'Well done!', t0: S.now };
      sfx('good', 0.9, 0.12); buzz(25);
      if (s.result && s.result.reason === 'checkmate') { showToast('CHECKMATE!', PAL.goldLight); sfx('promote', 0.8, 0.05); S.shake = 0.25; }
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
  if (Ls.phase !== 'play') return;
  if (run.kind === 'game') {
    const s = S.session;
    if (s.result || !humanTurn() || Ls.hint) { sfx('nope'); return; }
    const found = aiThinkNow(new Chess(s.pos.toString()), CFG.lessonHintLevel, s.pos.historyHashes()).best;
    const m = found && s.legal().find(x => s.pos.sameMove(x, found));
    if (!m) return;
    run.slips++;
    Ls.hint = { from: m.from, to: m.to, t0: S.now };
    showToast('TRY THIS', PAL.goldLight); sfx('tick');
    return;
  }
  const id = run.hint();
  if (S.session !== run.session) { S.session = run.session; S.anims = []; S.fades = []; select(-1); }
  const G = Chess.grid, from = G.cellOf(id.slice(0, 2)), to = G.cellOf(id.slice(2, 4));
  Ls.hint = { from, to, t0: S.now };
  Ls.msg = { text: `Hint: move the piece on ${id.slice(0, 2)} to ${id.slice(2, 4)}.`, t0: S.now, hint: true };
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
  const prev = (SAVE.lessons[id] || {}).stars || 0;
  SAVE.lessons[id] = { stars: Math.max(prev, run.stars) }; saveNow();
  Ls.phase = 'done'; S.over = null; S.ai = null; S.review = null; S.list = null;
  Ls.done = { t0: S.now + 0.4, stars: run.stars };
  setTimeoutFx(0.4, () => { sfx('fanfare', 0.9); buzz([40, 60, 40, 60, 160]); for (let k = 0; k < 3; k++) setTimeoutFx(k * 0.3, () => confetti(70)); });
  for (let k = 0; k < run.stars; k++) setTimeoutFx(1.6 + k * 0.38, () => { sfx('star' + k); buzz(30); const p = starPos(k); burst(p, 22, ['#fff0c2', '#ffd27a', '#ffffff'], 1.1); });
}

// ================================================================== the campaign map
// A winding path down through the three tiers. Tap a lesson for its card; the Basics boss can be challenged early.
const MAP_ROW = 86, MAP_BANNER = 96, MAP_BOSS = 104; // heights in units
function openMap(focus) {
  S.screen = 'map'; S.lesson = null; S.over = null; S.ai = null; S.review = null; S.list = null; S.promo = null; S.setup = null;
  S.toast = null; S.anims = []; S.fades = [];
  const st = campaignState('chess', SAVE.lessons);
  S.map = { scroll: 0, drag: null, sel: -1, selT0: 0, reward: null, t0: S.now };
  const lay = mapLayout();
  const fi = focus !== undefined ? focus : st.current >= 0 ? st.current : 0;
  S.map.scroll = clamp(lay.nodes[fi].y - lay.viewH * 0.45, 0, lay.maxScroll);
  // a tier finished for the first time: its reward ceremony
  st.tiers.forEach((t, k) => {
    const key = 'tier' + (k + 1);
    if (t.complete && !SAVE.rewards[key] && !S.map.reward) {
      SAVE.rewards[key] = true; saveNow();
      S.map.reward = { tier: k, t0: S.now + 0.3 };
      setTimeoutFx(0.3, () => { sfx('fanfare', 1); buzz([40, 60, 40, 60, 200]); for (let i = 0; i < 4; i++) setTimeoutFx(i * 0.3, () => confetti(80)); });
      setTimeoutFx(1.9, () => { sfx('star2'); burst([L.W / 2, L.H * 0.42], 40, ['#fff0c2', '#ffd27a', '#ffffff'], 1.6); });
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
  const u = L.u, W = L.W, M = S.map, st = campaignState('chess', SAVE.lessons), lay = mapLayout();
  M.scroll = clamp(M.scroll, 0, lay.maxScroll);
  const top = lay.top, sy = y => top + y - M.scroll; // content y -> screen y
  // tap anywhere empty to close the card
  S.buttons.push({ id: 'map_bg', r: [0, top, W, lay.viewH], fn: () => { if (M.sel >= 0) { M.sel = -1; sfx('tick', 0.5); } } });
  c.save(); c.beginPath(); c.rect(0, top, W, lay.viewH); c.clip();
  // the path between lessons: gold where you've been, dashed ahead
  for (let n = 1; n < lay.nodes.length; n++) {
    const a = lay.nodes[n - 1], b = lay.nodes[n], walked = st.nodes[n - 1].done && (st.nodes[n].done || st.nodes[n].open);
    const ay = sy(a.y), by = sy(b.y);
    if (by < top - 60 * u || ay > top + lay.viewH + 60 * u) continue;
    const mx = (a.x + b.x) / 2 + (b.x > a.x ? -1 : 1) * 20 * u, my = (ay + by) / 2;
    c.beginPath(); c.moveTo(a.x, ay); c.quadraticCurveTo(mx, my, b.x, by);
    if (walked) { c.setLineDash([]); c.lineWidth = 5 * u; c.strokeStyle = 'rgba(227,181,90,0.75)'; }
    else { c.setLineDash([3 * u, 7 * u]); c.lineWidth = 4 * u; c.strokeStyle = 'rgba(227,181,90,0.28)'; }
    c.lineCap = 'round'; c.stroke();
  }
  c.setLineDash([]);
  // tier banners
  for (const b of lay.banners) {
    const y = sy(b.y), t = CAMPAIGN.tiers[b.k], ts = st.tiers[b.k];
    if (y > top + lay.viewH || y + MAP_BANNER * u < top) continue;
    const bw = Math.min(W - 24 * u, 330 * u), bx = W / 2 - bw / 2, bh = 70 * u;
    woodPanel(c, bx, y, bw, bh, 12 * u, { edge: ts.complete ? PAL.gold : ts.reached ? 'rgba(227,181,90,0.6)' : 'rgba(227,181,90,0.25)', lw: ts.complete ? 2 : 1.2,
      top: ts.reached ? '#5a2e16' : '#2e180c', bottom: ts.reached ? '#2a140a' : '#1a0d06' });
    const tierStars = st.nodes.filter(n => n.tier === b.k).reduce((a, n) => a + n.stars, 0), max = (t.to - t.from + 1) * 3;
    text(c, `TIER ${t.n}`, bx + 16 * u, y + 18 * u, 10 * u, { align: 'left', font: F_UI, weight: 600, color: 'rgba(227,181,90,0.85)', spacing: 2 * u });
    text(c, t.name.toUpperCase(), bx + 16 * u, y + 39 * u, 19 * u, { align: 'left', color: ts.reached ? PAL.goldLight : 'rgba(246,230,196,0.4)', spacing: 1.5 * u });
    text(c, t.desc, bx + 16 * u, y + 58 * u, 11 * u, { align: 'left', font: F_UI, weight: 500, color: ts.reached ? 'rgba(246,230,196,0.7)' : 'rgba(246,230,196,0.35)' });
    const right = ts.complete ? 'COMPLETE ✓' : ts.reached ? `★ ${tierStars} / ${max}` : '🔒 LOCKED';
    text(c, right, bx + bw - 14 * u, y + 20 * u, 11 * u, { align: 'right', font: F_UI, weight: 600, color: ts.complete ? '#bfe08a' : ts.reached ? PAL.gold : 'rgba(246,230,196,0.4)', spacing: 1 * u });
    if (!ts.reached) text(c, `Beat the Tier ${t.n - 1} boss`, bx + bw - 14 * u, y + 40 * u, 10 * u, { align: 'right', font: F_UI, weight: 500, color: 'rgba(246,230,196,0.4)' });
  }
  // lessons
  for (const p of lay.nodes) {
    const n = st.nodes[p.i], y = sy(p.y);
    if (y < top - 80 * u || y > top + lay.viewH + 80 * u) continue;
    drawMapNode(c, p.x, y, p.r, n, p.i === st.current, M.sel === p.i);
    if (y > top && y < top + lay.viewH) S.buttons.push({ id: 'node' + p.i, r: [p.x - p.r - 8 * u, y - p.r - 8 * u, (p.r + 8 * u) * 2, (p.r + 8 * u) * 2 + 16 * u], fn: () => selectNode(p.i) });
    // label beside the node (or under the boss)
    const def = n.def, name = def ? def.title.toUpperCase() : 'COMING SOON';
    const dim = n.open ? 1 : def ? 0.45 : 0.3;
    if (n.boss) {
      text(c, (def ? 'BOSS · ' : '') + name, W / 2, y + p.r + 22 * u, 13 * u, { color: `rgba(255,240,194,${dim})`, spacing: 2 * u });
      if (n.skip) {
        const pulse = 0.5 + 0.5 * Math.sin(S.now * 4);
        c.fillStyle = `rgba(200,60,30,${0.75 + 0.25 * pulse})`; c.beginPath(); c.roundRect(W / 2 - 56 * u, y + p.r + 34 * u, 112 * u, 20 * u, 10 * u); c.fill();
        text(c, 'SKIP AHEAD?', W / 2, y + p.r + 44.5 * u, 10 * u, { font: F_UI, weight: 600, color: '#fff0e0', spacing: 1.5 * u });
      } else if (n.done) drawStarRow(c, W / 2, y + p.r + 42 * u, n.stars, 7 * u);
    } else {
      const right = p.x < W / 2 + 10 * u, lx = right ? p.x + p.r + 12 * u : p.x - p.r - 12 * u;
      text(c, `LESSON ${p.i + 1}`, lx, y - 9 * u, 9.5 * u, { align: right ? 'left' : 'right', font: F_UI, weight: 600, color: `rgba(227,181,90,${0.85 * dim})`, spacing: 1.5 * u });
      text(c, name, lx, y + 8 * u, 13 * u, { align: right ? 'left' : 'right', color: `rgba(246,230,196,${dim})`, spacing: 0.5 * u });
      if (n.done) drawStarRow(c, right ? lx + 21 * u : lx - 21 * u, y + 26 * u, n.stars, 6 * u);
    }
  }
  c.restore();
  // fades at the top and bottom of the scrolling area
  const fg = c.createLinearGradient(0, top, 0, top + 24 * u); fg.addColorStop(0, 'rgba(18,9,4,0.9)'); fg.addColorStop(1, 'rgba(18,9,4,0)');
  c.fillStyle = fg; c.fillRect(0, top, W, 24 * u);
  // header
  button(c, 'map_menu', [10 * u, L.safeTop + 12 * u, 74 * u, 34 * u], '◂ MENU', 13 * u, {}, () => { sfx('click'); toTitle(); });
  text(c, 'CAMPAIGN', W / 2, L.safeTop + 24 * u, 17 * u, { color: PAL.goldLight, spacing: 3 * u });
  text(c, 'CHESS', W / 2, L.safeTop + 42 * u, 9.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.65)', spacing: 2 * u });
  drawStar(c, W - 66 * u, L.safeTop + 29 * u, 9 * u, true);
  text(c, `${mapStarTotal(st)}`, W - 52 * u, L.safeTop + 30 * u, 15 * u, { align: 'left', font: F_UI, weight: 600, color: PAL.goldLight });
  text(c, `/ ${CAMPAIGN.size * 3}`, W - 52 * u, L.safeTop + 46 * u, 9 * u, { align: 'left', font: F_UI, weight: 500, color: 'rgba(246,230,196,0.55)' });
  if (M.sel >= 0) drawNodeCard(c, st);
  if (M.reward) drawTierReward(c);
}
function drawStarRow(c, x, y, n, r) {
  for (let k = 0; k < 3; k++) drawStar(c, x + (k - 1) * r * 2.4, y, r, k < n);
}
function drawMapNode(c, x, y, r, n, current, sel) {
  const u = L.u, pulse = 0.5 + 0.5 * Math.sin(S.now * 4);
  if (current || sel) { // a warm glow under the lesson to play next
    const g = c.createRadialGradient(x, y, r * 0.5, x, y, r * 2.2);
    g.addColorStop(0, `rgba(255,210,110,${sel ? 0.55 : 0.3 + 0.25 * pulse})`); g.addColorStop(1, 'rgba(255,210,110,0)');
    c.fillStyle = g; c.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
  }
  if (n.boss) {
    c.save(); if (!n.open && !n.done) c.globalAlpha = 0.45;
    shield(c, x, y - 2 * u, r * 0.95);
    const ks = r * 1.45; c.drawImage(ART.crest, x - ks / 2, y - ks / 2 - 4 * u, ks, ks);
    c.restore();
    if (!n.open) drawLock(c, x + r * 0.7, y + r * 0.6, 9 * u);
    if (n.done) { c.fillStyle = '#9fd060'; c.beginPath(); c.arc(x + r * 0.75, y + r * 0.65, 10 * u, 0, Math.PI * 2); c.fill(); text(c, '✓', x + r * 0.75, y + r * 0.65 + 0.5 * u, 12 * u, { font: F_UI, weight: 700, color: '#1a0c04' }); }
    return;
  }
  const bounce = current ? Math.abs(Math.sin(S.now * 3)) * 3 * u : 0;
  y -= bounce;
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(x, y + r + bounce + 2 * u, r * 0.8, 4 * u, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (n.done) c.fillStyle = goldFill(c, y - r, y + r);
  else if (n.open) { const g = c.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#7a4220'); g.addColorStop(1, '#3a1c0c'); c.fillStyle = g; }
  else c.fillStyle = '#24130a';
  c.fill();
  c.lineWidth = (n.open || n.done ? 3 : 1.5) * u; c.strokeStyle = n.done ? '#fff6d6' : n.open ? PAL.gold : 'rgba(227,181,90,0.3)';
  if (!n.def) c.setLineDash([3 * u, 4 * u]);
  c.stroke(); c.setLineDash([]);
  if (n.def && !n.open) drawLock(c, x, y, 8 * u);
  else text(c, n.def ? String(n.i + 1) : '?', x, y + 1 * u, 18 * u, { color: n.done ? '#3a1c06' : n.def ? PAL.goldLight : 'rgba(246,230,196,0.3)' });
}
function drawLock(c, x, y, s) {
  c.save(); c.strokeStyle = 'rgba(227,181,90,0.7)'; c.fillStyle = 'rgba(227,181,90,0.7)'; c.lineWidth = s * 0.28;
  c.beginPath(); c.arc(x, y - s * 0.25, s * 0.5, Math.PI, 0); c.stroke();
  c.beginPath(); c.roundRect(x - s * 0.75, y - s * 0.25, s * 1.5, s * 1.1, s * 0.2); c.fill();
  c.restore();
}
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
  const u = L.u, W = L.W, M = S.map, n = st.nodes[M.sel], def = n.def, t = CAMPAIGN.tiers[n.tier];
  const ch = 184 * u, slide = 1 - ease((S.now - M.selT0) / 0.25);
  const x = 10 * u, w = W - 20 * u, y = L.H - L.safeBottom - ch - 8 * u + slide * (ch + 20 * u);
  S.buttons.push({ id: 'card_bg', r: [x, y, w, ch], fn: null }); // taps on the card don't close it
  woodPanel(c, x, y, w, ch, 16 * u, { edge: n.skip ? '#ff8a6a' : PAL.gold, lw: 2, top: '#5a2e16', bottom: '#24100a' });
  const cx = W / 2;
  let kicker = `TIER ${t.n} · LESSON ${n.i + 1}`;
  if (n.boss) kicker = `TIER ${t.n} BOSS · LESSON ${n.i + 1}`;
  text(c, kicker, cx, y + 20 * u, 10 * u, { font: F_UI, weight: 600, color: n.skip ? '#ffb89a' : 'rgba(227,181,90,0.9)', spacing: 2 * u });
  text(c, def ? def.title.toUpperCase() : 'COMING SOON', cx, y + 46 * u, 22 * u, { color: PAL.goldLight, spacing: 1.5 * u });
  let line = def ? def.subtitle : 'This lesson is still being written.', line2 = '';
  if (n.skip) { line = 'Already know how the pieces move? Skip the Basics:'; line2 = `${t.boss[0].toLowerCase() + t.boss.slice(1)} to complete Tier ${t.n}. The lessons stay open.`; }
  else if (def && !n.open) {
    const ts = st.tiers[n.tier];
    line = ts.reached ? `Finish lesson ${n.i} to open this one.` : `Complete Tier ${t.n - 1} to open this tier.`;
    line2 = ts.reached && n.tier === 0 ? `Or skip ahead: challenge the boss, lesson ${t.to + 1}.` : '';
  }
  text(c, line, cx, y + 72 * u, 12.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.8)' });
  if (line2) text(c, line2, cx, y + 90 * u, 12.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.8)' });
  else if (def && n.open) drawStarRow(c, cx, y + 96 * u, n.stars, 10 * u);
  const by = y + ch - 66 * u;
  if (n.open) {
    const label = n.skip ? 'CHALLENGE THE BOSS' : n.done ? '↺ PLAY AGAIN' : n.boss ? 'FACE THE BOSS' : 'PLAY  ▸';
    button(c, 'card_play', [cx - 140 * u, by, 280 * u, 50 * u], label, 17 * u, { hot: true }, () => startLesson(n.i));
  } else button(c, 'card_play', [cx - 140 * u, by, 280 * u, 50 * u], def ? '🔒 LOCKED' : 'COMING SOON', 16 * u, { disabled: true }, null);
}
/** A tier finished for the first time: big banner, the shield, and what it unlocked. */
function drawTierReward(c) {
  const u = L.u, W = L.W, R = S.map.reward, t = S.now - R.t0, tier = CAMPAIGN.tiers[R.tier];
  if (t < 0) return;
  S.buttons.push({ id: 'reward_bg', r: [0, 0, W, L.H], fn: null });
  const fade = ease(t / 0.4), cy = L.H * 0.42;
  c.fillStyle = `rgba(8,4,2,${0.85 * fade})`; c.fillRect(0, 0, W, L.H);
  c.save(); c.translate(W / 2, cy - 40 * u); c.rotate(S.now * 0.3); c.globalAlpha = fade;
  for (let i = 0; i < 20; i++) {
    c.rotate(Math.PI / 10);
    const rg = c.createLinearGradient(0, 0, 0, -L.H * 0.7);
    rg.addColorStop(0, 'rgba(255,214,120,0.34)'); rg.addColorStop(1, 'rgba(255,214,120,0)');
    c.fillStyle = rg; c.beginPath(); c.moveTo(0, 0); c.lineTo(-W * 0.07, -L.H * 0.7); c.lineTo(W * 0.07, -L.H * 0.7); c.closePath(); c.fill();
  }
  c.restore();
  // the shield drops in
  const st = ease((t - 0.2) / 0.5), sc = 0.4 + 0.6 * st;
  c.save(); c.globalAlpha = st; c.translate(W / 2, cy - 130 * u); c.scale(sc, sc);
  shield(c, 0, 0, 62 * u); const ks = ART.crest.width; c.drawImage(ART.crest, -ks / 2, -ks / 2 - 2 * u);
  c.restore();
  c.globalAlpha = ease((t - 0.5) / 0.4);
  text(c, `TIER ${tier.n}`, W / 2, cy - 22 * u, 16 * u, { color: PAL.cream, spacing: 8 * u, shadow: 'rgba(0,0,0,0.6)' });
  c.globalAlpha = 1;
  const word = 'COMPLETE', size = 42 * u;
  c.save(); c.font = `900 ${size}px ${F_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  let x = W / 2 - c.measureText(word).width / 2;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i], cw = c.measureText(ch).width, lt = clamp((t - 0.7 - i * 0.06) / 0.18, 0, 1);
    if (lt > 0) {
      const s2 = 1 + 1.4 * (1 - ease(lt));
      c.save(); c.translate(x + cw / 2, cy + 18 * u); c.scale(s2, s2); c.globalAlpha = lt;
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(ch, 0, 4 * u); c.fillStyle = goldFill(c, -size / 2, size / 2); c.fillText(ch, 0, 0);
      c.restore();
    }
    x += cw;
  }
  c.restore();
  const a2 = ease((t - 1.6) / 0.4);
  if (a2 > 0) {
    c.globalAlpha = a2;
    text(c, `${tier.name.toUpperCase()} MASTERED`, W / 2, cy + 58 * u, 15 * u, { color: PAL.goldLight, spacing: 3 * u, shadow: 'rgba(0,0,0,0.6)' });
    let y = cy + 92 * u;
    if (tier.reward) {
      const pulse = 0.5 + 0.5 * Math.sin(S.now * 4), bw = 290 * u;
      woodPanel(c, W / 2 - bw / 2, y - 22 * u, bw, 54 * u, 12 * u, { edge: `rgba(255,214,120,${0.6 + 0.4 * pulse})`, lw: 2 });
      const bd = COSMETICS.boards.find(b => b.id === tier.reward), ps = 46 * u;
      c.drawImage(boardPreview(bd.id, Math.round(ps)), W / 2 - bw / 2 + 8 * u, y - 18 * u, ps, ps);
      text(c, 'NEW BOARD UNLOCKED', W / 2 + 26 * u, y - 6 * u, 10 * u, { font: F_UI, weight: 600, color: PAL.gold, spacing: 2 * u });
      text(c, bd.name.toUpperCase(), W / 2 + 26 * u, y + 14 * u, 15 * u, { color: PAL.goldLight, spacing: 1 * u });
      y += 50 * u;
    }
    const next = CAMPAIGN.tiers[R.tier + 1];
    if (next) text(c, `TIER ${next.n} · ${next.name.toUpperCase()} IS OPEN`, W / 2, y + 6 * u, 12 * u, { font: F_UI, weight: 600, color: '#bfe08a', spacing: 1.5 * u });
    c.globalAlpha = 1;
  }
  if (t > 2.2) {
    const bd = tier.reward && COSMETICS.boards.find(b => b.id === tier.reward);
    if (bd) {
      button(c, 'reward_use', [W / 2 - 150 * u, cy + 180 * u, 300 * u, 50 * u], 'USE IT NOW', 18 * u, { hot: true }, () => { setBoard(bd.id); S.map.reward = null; sfx('promote'); });
      button(c, 'reward_ok', [W / 2 - 100 * u, cy + 240 * u, 200 * u, 38 * u], 'MAYBE LATER', 13 * u, {}, () => { S.map.reward = null; sfx('click'); });
    } else button(c, 'reward_ok', [W / 2 - 120 * u, cy + 190 * u, 240 * u, 50 * u], 'ONWARD  ▸', 18 * u, { hot: true }, () => { S.map.reward = null; sfx('click'); });
  }
}

// ================================================================== the style menu: boards, pieces, music
function openStyle() { S.screen = 'style'; S.style = { tab: 'boards', t0: S.now, pop: null }; sfx('click'); }
const STYLE_TABS = [['boards', 'BOARDS'], ['pieces', 'PIECES'], ['music', 'MUSIC']];
function drawStyle(c) {
  const u = L.u, W = L.W, St = S.style, top = L.safeTop;
  button(c, 'style_menu', [10 * u, top + 12 * u, 74 * u, 34 * u], '◂ MENU', 13 * u, {}, () => { sfx('click'); toTitle(); });
  text(c, 'STYLE', W / 2, top + 24 * u, 17 * u, { color: PAL.goldLight, spacing: 4 * u });
  text(c, 'MAKE THE ACADEMY YOURS', W / 2, top + 42 * u, 9.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.65)', spacing: 2 * u });
  // tabs
  const tw = Math.min(110 * u, (W - 30 * u) / 3), tx = W / 2 - tw * 1.5, ty = top + 62 * u;
  STYLE_TABS.forEach(([id, label], i) => button(c, 'tab_' + id, [tx + i * tw + 3 * u, ty, tw - 6 * u, 36 * u], label, 13 * u,
    { on: St.tab === id, hot: St.tab === id }, () => { if (St.tab !== id) { St.tab = id; St.t0 = S.now; sfx('tick'); } }));
  const y0 = ty + 52 * u, lessons = SAVE.lessons;
  const items = COSMETICS[St.tab];
  if (St.tab === 'boards') {
    // 2 x 2 cards, each with a live preview
    const cw = Math.min(166 * u, (W - 30 * u) / 2), ch = cw + 52 * u, gx = W / 2 - cw - 5 * u;
    items.forEach((b, i) => {
      const x = gx + (i % 2) * (cw + 10 * u), y = y0 + Math.floor(i / 2) * (ch + 10 * u), on = BOARD_ID === b.id, open = cosmeticOpen('boards', b.id, lessons);
      const appear = ease((S.now - St.t0 - i * 0.06) / 0.3);
      c.save(); c.globalAlpha = appear; c.translate(0, (1 - appear) * 20 * u);
      woodPanel(c, x, y, cw, ch, 12 * u, { edge: on ? PAL.gold : 'rgba(227,181,90,0.45)', lw: on ? 2.5 : 1.2, top: on ? '#5a2e16' : '#3e2010', bottom: '#1e0e06' });
      const ps = cw - 20 * u, img = boardPreview(b.id, Math.round(ps));
      c.save(); if (!open) c.globalAlpha *= 0.35;
      c.drawImage(img, x + 10 * u, y + 10 * u, ps, ps);
      c.restore();
      if (!open) { drawLock(c, x + cw / 2, y + 10 * u + ps / 2, 20 * u); }
      if (on) { // a glint sweeping across the equipped board
        c.save(); c.beginPath(); c.rect(x + 10 * u, y + 10 * u, ps, ps); c.clip();
        const sx = x + ((S.now * 0.6) % 2.2 - 0.6) * ps, g = c.createLinearGradient(sx - 30 * u, 0, sx + 30 * u, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(x, y, cw, ps + 20 * u); c.restore();
      }
      text(c, b.name.toUpperCase(), x + cw / 2, y + ps + 26 * u, (b.name.length > 12 ? 11.5 : 13) * u, { color: open ? PAL.goldLight : 'rgba(246,230,196,0.5)', spacing: 1 * u });
      const status = on ? 'EQUIPPED ✓' : open ? 'TAP TO USE' : `🔒 BEAT THE TIER ${b.tier + 1} BOSS`;
      text(c, status, x + cw / 2, y + ps + 46 * u, 10 * u, { font: F_UI, weight: 600, color: on ? '#bfe08a' : open ? PAL.gold : 'rgba(246,230,196,0.45)', spacing: 1 * u });
      c.restore();
      S.buttons.push({ id: 'board_' + b.id, r: [x, y, cw, ch], fn: () => {
        if (!open) { St.pop = { text: `Beat the Tier ${b.tier + 1} boss to unlock ${b.name}.`, t0: S.now }; sfx('nope', 0.6); return; }
        if (on) return;
        setBoard(b.id); sfx('promote', 0.8); buzz(25);
        burst([x + cw / 2, y + 10 * u + ps / 2], 30, ['#fff0c2', '#e3b55a', '#ffffff'], 1.2);
        St.pop = { text: `${b.name} equipped!`, t0: S.now, good: true };
      } });
    });
  } else if (St.tab === 'pieces') {
    // piece sets: each won by beating a computer level once
    const cw = Math.min(330 * u, W - 24 * u), ch = 84 * u, x = W / 2 - cw / 2;
    items.forEach((it, i) => {
      const y = y0 + i * (ch + 8 * u), open = cosmeticOpen('pieces', it.id, lessons), on = PIECES_ID === it.id;
      const lv = it.level && CFG.aiLevels.find(l => l.id === it.level);
      const appear = ease((S.now - St.t0 - i * 0.05) / 0.3);
      c.save(); c.globalAlpha = appear; c.translate(0, (1 - appear) * 20 * u);
      woodPanel(c, x, y, cw, ch, 12 * u, { edge: on ? PAL.gold : 'rgba(227,181,90,0.4)', lw: on ? 2.5 : 1.2, top: on ? '#5a2e16' : '#3a1e0e', bottom: '#1e0e06' });
      // a little line-up: white king, black queen, white knight
      const ps = Math.round(52 * u);
      c.save(); if (!open) c.globalAlpha *= 0.3;
      c.drawImage(setSprite(it.id, 'K', ps), x + 4 * u, y + 14 * u, ps, ps);
      c.drawImage(setSprite(it.id, 'q', ps), x + 34 * u, y + 14 * u, ps, ps);
      c.drawImage(setSprite(it.id, 'N', ps), x + 64 * u, y + 14 * u, ps, ps);
      c.restore();
      if (!open) drawLock(c, x + 60 * u, y + ch / 2, 14 * u);
      const tx = x + 124 * u;
      text(c, it.name.toUpperCase(), tx, y + 24 * u, 14 * u, { align: 'left', color: open ? PAL.goldLight : 'rgba(246,230,196,0.55)', spacing: 1 * u });
      text(c, it.desc, tx, y + 44 * u, 11 * u, { align: 'left', font: F_UI, weight: 500, color: open ? 'rgba(246,230,196,0.75)' : 'rgba(246,230,196,0.45)' });
      const status = on ? 'EQUIPPED ✓' : open ? 'TAP TO USE' : `🔒 BEAT ${lv.name.toUpperCase()} (VS COMPUTER)`;
      text(c, status, tx, y + 64 * u, 10 * u, { align: 'left', font: F_UI, weight: 600, color: on ? '#bfe08a' : open ? PAL.gold : 'rgba(227,181,90,0.6)', spacing: 1 * u });
      c.restore();
      S.buttons.push({ id: 'pieces_' + it.id, r: [x, y, cw, ch], fn: () => {
        if (!open) { St.pop = { text: `Beat ${lv.name} in VS COMPUTER to win these.`, t0: S.now }; sfx('nope', 0.6); return; }
        if (on) return;
        setPieces(it.id); sfx('promote', 0.8); buzz(25);
        burst([x + 60 * u, y + ch / 2], 26, ['#fff0c2', '#e3b55a', '#ffffff'], 1.1);
        St.pop = { text: `${it.name} pieces equipped!`, t0: S.now, good: true };
      } });
    });
    text(c, 'Each computer level you beat for the first time wins a new set.', W / 2, y0 + items.length * (ch + 8 * u) + 12 * u, 11 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.55)' });
  } else {
    // music: tap a track to play it; more unlock with stars
    const cw = Math.min(330 * u, W - 24 * u), ch = 84 * u, x = W / 2 - cw / 2, have = starTotal(lessons);
    items.forEach((it, i) => {
      const y = y0 + i * (ch + 10 * u), open = cosmeticOpen('music', it.id, lessons), sel = SAVE.track === it.id, playing = sel && SAVE.music && MUSIC.track === it.id;
      const appear = ease((S.now - St.t0 - i * 0.06) / 0.3);
      c.save(); c.globalAlpha = appear; c.translate(0, (1 - appear) * 20 * u);
      woodPanel(c, x, y, cw, ch, 12 * u, { edge: sel ? PAL.gold : 'rgba(227,181,90,0.4)', lw: sel ? 2.5 : 1.2, top: sel ? '#5a2e16' : '#3a1e0e', bottom: '#1e0e06' });
      const ix = x + 44 * u, iy = y + ch / 2;
      c.fillStyle = sel ? 'rgba(227,181,90,0.3)' : 'rgba(227,181,90,0.14)'; c.beginPath(); c.arc(ix, iy, 27 * u, 0, Math.PI * 2); c.fill();
      if (playing) { // a little dancing equalizer
        for (let k = 0; k < 5; k++) {
          const h = (8 + 14 * Math.abs(Math.sin(S.now * (3 + k * 1.3) + k * 1.7))) * u;
          c.fillStyle = k % 2 ? PAL.goldLight : PAL.gold; c.fillRect(ix - 15 * u + k * 6.5 * u, iy + 11 * u - h, 4.5 * u, h);
        }
      } else if (open) text(c, '♪', ix, iy + 1 * u, 30 * u, { font: F_UI, color: sel ? PAL.goldLight : 'rgba(227,181,90,0.7)' });
      else drawLock(c, ix, iy, 13 * u);
      text(c, it.name.toUpperCase(), x + 88 * u, y + 26 * u, 15 * u, { align: 'left', color: open ? PAL.goldLight : 'rgba(246,230,196,0.5)', spacing: 1 * u });
      text(c, it.desc, x + 88 * u, y + 46 * u, 11.5 * u, { align: 'left', font: F_UI, weight: 500, color: open ? 'rgba(246,230,196,0.75)' : 'rgba(246,230,196,0.45)' });
      const status = playing ? 'NOW PLAYING' : sel ? 'SELECTED · MUSIC IS OFF' : open ? 'TAP TO PLAY' : `🔒 ${it.stars} STARS TO UNLOCK · YOU HAVE ${have}`;
      text(c, status, x + 88 * u, y + 66 * u, 10 * u, { align: 'left', font: F_UI, weight: 600, color: playing ? '#bfe08a' : open ? PAL.gold : 'rgba(227,181,90,0.55)', spacing: 1 * u });
      c.restore();
      S.buttons.push({ id: 'track_' + it.id, r: [x, y, cw, ch], fn: () => {
        if (!open) { St.pop = { text: `Collect ${it.stars} stars to unlock ${it.name}.`, t0: S.now }; sfx('nope', 0.6); return; }
        if (playing) return;
        SAVE.track = it.id; SAVE.music = true; saveNow(); audioUnlock(); musicApply(); sfx('click');
        St.pop = { text: `Now playing: ${it.name}`, t0: S.now, good: true };
      } });
    });
    const by = y0 + items.length * (ch + 10 * u) + 8 * u;
    button(c, 'music_toggle', [W / 2 - 90 * u, by, 180 * u, 40 * u], SAVE.music ? 'MUSIC ON' : 'MUSIC OFF', 14 * u, { on: SAVE.music }, () => {
      SAVE.music = !SAVE.music; saveNow(); audioUnlock(); musicApply(); sfx('click');
    });
    text(c, 'Earn stars in the campaign to unlock more tracks.', W / 2, by + 60 * u, 11 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.55)' });
  }
  // a short message after a tap
  if (St.pop && S.now - St.pop.t0 < 2.6) {
    const a = Math.min(1, (2.6 - (S.now - St.pop.t0)) * 3), py = L.H - L.safeBottom - 60 * u;
    c.globalAlpha = a;
    c.font = `500 ${13 * u}px ${F_UI}`; const pw = Math.min(W - 20 * u, c.measureText(St.pop.text).width + 40 * u);
    woodPanel(c, W / 2 - pw / 2, py - 20 * u, pw, 40 * u, 20 * u, { edge: St.pop.good ? '#bfe08a' : 'rgba(227,181,90,0.6)', lw: 1.5 });
    text(c, St.pop.text, W / 2, py, 13 * u, { font: F_UI, weight: 500, color: PAL.cream });
    c.globalAlpha = 1;
  }
}

// ================================================================== looking back: the move list and review
// S.review = { ply, pos }: the board shows the game after `ply` moves (a separate copy; the live game goes on).
const viewPos = () => S.review ? S.review.pos : S.session.pos;
const viewMoves = () => S.review ? S.session.moves.slice(0, S.review.ply) : S.session.moves;

function openReview(ply) {
  const s = S.session, prev = S.review;
  ply = clamp(ply, 0, s.moves.length);
  const pos = new Chess(s.start);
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
  const u = L.u, s = S.session, R = listRect(), t = ease((S.now - S.list.t0) / 0.22);
  c.fillStyle = `rgba(8,4,2,${0.55 * t})`; c.fillRect(0, 0, L.W, L.H);
  S.buttons.push({ id: 'list_bg', r: [0, 0, L.W, L.H], fn: () => { S.list = null; sfx('tick'); } });
  c.save(); c.globalAlpha = t; c.translate(0, (1 - t) * 40 * u);
  woodPanel(c, R.x, R.y, R.w, R.h, 14 * u, { edge: PAL.gold, lw: 2, top: '#4a2614', bottom: '#23110a' });
  S.buttons.push({ id: 'list_panel', r: [R.x, R.y, R.w, R.h], fn: null });
  text(c, 'MOVES', R.x + R.w / 2, R.y + 24 * u, 18 * u, { color: PAL.goldLight, spacing: 3 * u });
  button(c, 'list_x', [R.x + R.w - 44 * u, R.y + 8 * u, 34 * u, 32 * u], '✕', 15 * u, {}, () => { S.list = null; sfx('tick'); });
  button(c, 'list_start', [R.x + 10 * u, R.y + 8 * u, 74 * u, 32 * u], '⏮ START', 11 * u, {}, () => { openReview(0); S.list = null; });
  // the rows: move number, White's move, Black's move (scrolls by dragging)
  const vy = R.y + R.head, vh = R.h - R.head - 10 * u, rowH = LIST_ROW * u;
  const rows = Math.ceil(s.sans.length / 2);
  const maxScroll = Math.max(0, rows * rowH - vh);
  S.list.scroll = clamp(S.list.scroll, 0, maxScroll);
  const cur = S.review ? S.review.ply - 1 : s.sans.length - 1;
  const colW = (R.w - 64 * u) / 2;
  text(c, 'WHITE', R.x + 56 * u + 10 * u, R.y + 54 * u, 10 * u, { align: 'left', font: F_UI, weight: 600, color: 'rgba(227,181,90,0.75)', spacing: 1.5 * u });
  text(c, 'BLACK', R.x + 56 * u + colW + 10 * u, R.y + 54 * u, 10 * u, { align: 'left', font: F_UI, weight: 600, color: 'rgba(227,181,90,0.75)', spacing: 1.5 * u });
  c.save(); c.beginPath(); c.rect(R.x, vy, R.w, vh); c.clip();
  for (let r = 0; r < rows; r++) {
    const y = vy + r * rowH - S.list.scroll;
    if (y + rowH < vy || y > vy + vh) continue;
    if (r % 2 === 0) { c.fillStyle = 'rgba(255,220,160,0.04)'; c.fillRect(R.x + 8 * u, y, R.w - 16 * u, rowH); }
    text(c, (r + 1) + '.', R.x + 46 * u, y + rowH / 2, 13 * u, { align: 'right', font: F_UI, weight: 500, color: 'rgba(227,181,90,0.7)' });
    for (let k = 0; k < 2; k++) {
      const i = r * 2 + k;
      if (i >= s.sans.length) break;
      const x = R.x + 56 * u + k * colW, on = i === cur, id = 'mv' + i;
      const pressed = S.pressed === id;
      c.fillStyle = on ? 'rgba(255,214,120,0.28)' : pressed ? 'rgba(255,214,120,0.14)' : 'rgba(0,0,0,0)';
      c.beginPath(); c.roundRect(x, y + 3 * u, colW - 8 * u, rowH - 6 * u, 7 * u); c.fill();
      if (on) { c.lineWidth = 1.5 * u; c.strokeStyle = PAL.gold; c.stroke(); }
      text(c, s.sans[i], x + 10 * u, y + rowH / 2 + 0.5 * u, 15 * u, { align: 'left', font: F_UI, weight: 500, color: on ? PAL.goldLight : PAL.cream });
      // only rows inside the visible window can be tapped
      const top = Math.max(y + 3 * u, vy), bot = Math.min(y + rowH - 3 * u, vy + vh);
      if (bot > top) S.buttons.push({ id, r: [x, top, colW - 8 * u, bot - top], fn: () => { openReview(i + 1); S.list = null; } });
    }
  }
  c.restore();
  // scroll hints: fades at the cut edges
  if (S.list.scroll > 0) { const g = c.createLinearGradient(0, vy, 0, vy + 18 * u); g.addColorStop(0, 'rgba(30,14,6,0.9)'); g.addColorStop(1, 'rgba(30,14,6,0)'); c.fillStyle = g; c.fillRect(R.x + 2 * u, vy, R.w - 4 * u, 18 * u); }
  if (S.list.scroll < maxScroll) { const g = c.createLinearGradient(0, vy + vh - 18 * u, 0, vy + vh); g.addColorStop(0, 'rgba(30,14,6,0)'); g.addColorStop(1, 'rgba(30,14,6,0.9)'); c.fillStyle = g; c.fillRect(R.x + 2 * u, vy + vh - 18 * u, R.w - 4 * u, 18 * u); }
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
    lost: isAI() && r.winner !== null && r.winner !== S.session.meta.human,
    king: S.session.pos.kings[r.winner === null ? 0 : 1 - r.winner],
  };
  // a first win against a computer level wins its piece set
  if (isAI() && r.winner !== null && r.winner === S.session.meta.human) S.over.unlock = recordWin(S.session.meta.level | 0);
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
    burst([rand(0.15, 0.85) * L.W, rand(0.2, 0.5) * L.H], 24, ['#fff0c2', '#e3b55a', '#ffd27a', '#ffffff'], 1.6);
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
  const u = L.u, colors = calm ? ['#e8dcc4', '#bba98a', '#ffffff'] : ['#f6d27a', '#e3b55a', '#fff0c2', '#9a6136', '#c84a2a', '#ffffff'];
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
  ctx.drawImage(BG, 0, 0);
  if (S.screen === 'title') { drawTitle(ctx); if (S.setup) drawSetup(ctx); }
  else if (S.screen === 'map') drawMap(ctx);
  else if (S.screen === 'style') drawStyle(ctx);
  else drawGame(ctx);
  drawFx(ctx);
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
  const bw = 262 * u, bh = 48 * u, x0 = 18 * u, stepX = 14 * u;
  const item = (id, label, sub, fn, hot) => {
    uiButton(c, id, [x0 + i * stepX, y, bw, bh], label, 21 * u, { sub, hot, enter: enter(0.05 + i * 0.05) }, fn);
    y += bh + 8 * u; i++;
  };
  if (T.ready) {
    const slot = SAVE.games[SAVE.lastSlot] ? SAVE.lastSlot : Object.keys(SAVE.games).find(k2 => SAVE.games[k2]);
    const saved = slot && SAVE.games[slot];
    const cst = campaignState('chess', SAVE.lessons), cur = cst.current >= 0 ? LESSONS.chess[cst.current] : null;
    if (saved) {
      const lvName = saved.mode === 'ai' ? (CFG.aiLevels[saved.meta && saved.meta.level] || CFG.aiLevels[0]).name.toUpperCase() : '';
      const where = saved.mode === 'ai' ? `VS ${lvName}` : 'PASS & PLAY';
      item('continue', 'CONTINUE', `${where} · MOVE ${Math.floor(saved.moves.length / 2) + 1}`, () => {
        const s2 = loadGame(slot);
        if (s2) { startGame(s2); sfx('castle', 0.8); } else { storeGame(slot, null); sfx('nope'); }
      }, true);
    }
    item('camp', 'CAMPAIGN', `★ ${mapStarTotal(cst)} / ${CAMPAIGN.size * 3}${cur ? ` · NEXT: ${cur.title.toUpperCase()}` : ''}`, () => openMap(), !saved);
    item('ai', 'VS COMPUTER', 'FOUR LEVELS · WIN NEW PIECE SETS', () => { S.setup = { t0: S.now, level: SAVE.aiLevel, side: SAVE.aiSide }; sfx('click'); });
    item('pass', 'PASS & PLAY', 'TWO PLAYERS, ONE PHONE', () => { storeGame('chess.pass', null); startGame(new Session('chess', null, 'pass')); sfx('castle', 0.8); });
    item('style', 'STYLE', 'BOARDS · PIECES · MUSIC', openStyle);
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

  // settings: four small chips along the bottom, leaning
  const sy = top + 694 * u, sw = 76 * u;
  [['sound', 'SOUND'], ['music', 'MUSIC'], ['vibe', 'BUZZ'], ['autoFlip', 'FLIP']].forEach(([key, label], j) => {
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
  const u = L.u, W = L.W, st = S.setup, t = ease((S.now - st.t0) / 0.25);
  c.fillStyle = `rgba(8,4,2,${0.7 * t})`; c.fillRect(0, 0, W, L.H);
  // tapping outside the panel closes it (registered first, so the panel's buttons sit on top)
  S.buttons.push({ id: 'setup_close_bg', r: [0, 0, W, L.H], fn: () => { S.setup = null; sfx('tick'); } });
  const pw = 336 * u, ph = 584 * u, px = (W - pw) / 2, py = L.safeTop + Math.max(10 * u, (L.H - L.safeTop - L.safeBottom - ph) / 2);
  c.save(); c.globalAlpha = t; c.translate(0, (1 - t) * 30 * u);
  woodPanel(c, px, py, pw, ph, 16 * u, { edge: PAL.gold, lw: 2, top: '#4e2814', bottom: '#24100a' });
  S.buttons.push({ id: 'setup_panel', r: [px, py, pw, ph], fn: null });
  text(c, 'VS COMPUTER', W / 2, py + 30 * u, 22 * u, { color: PAL.goldLight, spacing: 3 * u, shadow: 'rgba(0,0,0,0.5)' });
  button(c, 'setup_x', [px + pw - 44 * u, py + 10 * u, 34 * u, 34 * u], '✕', 15 * u, {}, () => { S.setup = null; sfx('tick'); });
  // side
  text(c, 'YOU PLAY', W / 2, py + 64 * u, 11 * u, { font: F_UI, weight: 600, color: 'rgba(227,181,90,0.8)', spacing: 2 * u });
  const sw = 96 * u, sgap = 10 * u, sx = W / 2 - (sw * 3 + sgap * 2) / 2, sy = py + 76 * u, sh = 92 * u;
  ['WHITE', 'BLACK', 'RANDOM'].forEach((name, i) => {
    const x = sx + i * (sw + sgap), on = st.side === i, pressed = S.pressed === 'side' + i;
    c.save();
    if (pressed) { c.translate(x + sw / 2, sy + sh / 2); c.scale(0.96, 0.96); c.translate(-x - sw / 2, -sy - sh / 2); }
    c.fillStyle = on ? 'rgba(255,214,120,0.16)' : 'rgba(0,0,0,0.25)';
    c.beginPath(); c.roundRect(x, sy, sw, sh, 10 * u); c.fill();
    c.lineWidth = (on ? 2 : 1) * u; c.strokeStyle = on ? PAL.gold : 'rgba(227,181,90,0.3)'; c.stroke();
    const ks = 54 * u;
    if (i < 2) c.drawImage(ART.big[i ? 'k' : 'K'], x + (sw - ks) / 2, sy + 6 * u, ks, ks);
    else { c.drawImage(ART.big.K, x + sw / 2 - ks * 0.78, sy + 8 * u, ks * 0.85, ks * 0.85); c.drawImage(ART.big.k, x + sw / 2 - ks * 0.08, sy + 8 * u, ks * 0.85, ks * 0.85); }
    text(c, name, x + sw / 2, sy + sh - 16 * u, 12 * u, { color: on ? PAL.goldLight : PAL.cream, spacing: 1 * u });
    c.restore();
    S.buttons.push({ id: 'side' + i, r: [x, sy, sw, sh], fn: () => { st.side = i; sfx('tick'); } });
  });
  // level
  text(c, 'OPPONENT', W / 2, py + 192 * u, 11 * u, { font: F_UI, weight: 600, color: 'rgba(227,181,90,0.8)', spacing: 2 * u });
  const lw = pw - 36 * u, lx = px + 18 * u, lh = 64 * u;
  CFG.aiLevels.forEach((lv, i) => {
    const y = py + 204 * u + i * (lh + 8 * u), on = st.level === i, pressed = S.pressed === 'level' + i;
    c.save();
    if (pressed) { c.translate(lx + lw / 2, y + lh / 2); c.scale(0.97, 0.97); c.translate(-lx - lw / 2, -y - lh / 2); }
    c.fillStyle = on ? 'rgba(255,214,120,0.16)' : 'rgba(0,0,0,0.25)';
    c.beginPath(); c.roundRect(lx, y, lw, lh, 10 * u); c.fill();
    c.lineWidth = (on ? 2 : 1) * u; c.strokeStyle = on ? PAL.gold : 'rgba(227,181,90,0.3)'; c.stroke();
    text(c, lv.name.toUpperCase(), lx + 16 * u, y + 20 * u, 16 * u, { align: 'left', color: on ? PAL.goldLight : PAL.cream, spacing: 1 * u });
    text(c, lv.desc, lx + 16 * u, y + 38 * u, 11 * u, { align: 'left', font: F_UI, weight: 500, color: 'rgba(246,230,196,0.7)' });
    // the boss challenge: beat this level once to win a piece set
    const set = COSMETICS.pieces.find(p => p.level === lv.id), won = SAVE.beaten[lv.id];
    if (set) text(c, won ? `✓ BEATEN · ${set.name.toUpperCase()} PIECES WON` : `BEAT ${lv.name.toUpperCase()} TO WIN ${set.name.toUpperCase()} PIECES`, lx + 16 * u, y + 53 * u, 9 * u,
      { align: 'left', font: F_UI, weight: 600, color: won ? '#bfe08a' : 'rgba(227,181,90,0.75)', spacing: 0.8 * u });
    // strength: a row of little crowns (filled up to this level)
    for (let k = 0; k < 4; k++) crown(c, lx + lw - 86 * u + k * 19 * u, y + lh / 2, 7 * u, k <= i, on);
    c.restore();
    S.buttons.push({ id: 'level' + i, r: [lx, y, lw, lh], fn: () => { st.level = i; sfx('tick'); } });
  });
  button(c, 'start_ai', [px + 18 * u, py + ph - 72 * u, pw - 36 * u, 54 * u], 'PLAY', 22 * u, { hot: true }, () => {
    SAVE.aiLevel = st.level; SAVE.aiSide = st.side; saveNow();
    startAIGame(st.level, st.side);
  });
  c.restore();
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
  const u = L.u, W = L.W, s = S.session;
  // top bar
  const Ls = S.lesson;
  if (Ls) button(c, 'menu', [10 * u, L.top + 4 * u, 74 * u, 34 * u], '◂ MAP', 13 * u, {}, () => { sfx('click'); openMap(Ls.idx); });
  else button(c, 'menu', [10 * u, L.top + 4 * u, 74 * u, 34 * u], '◂ MENU', 13 * u, {}, () => { sfx('click'); toTitle(); });
  if (!Ls) button(c, 'flip', [W - 84 * u, L.top + 4 * u, 74 * u, 34 * u], 'FLIP ⟲', 13 * u, {}, flipBoard);
  text(c, Ls ? 'LESSON ' + (Ls.idx + 1) : 'CHESS', W / 2, L.top + 15 * u, 16 * u, { color: PAL.goldLight, spacing: 3 * u });
  if (Ls) text(c, Ls.run.def.title.toUpperCase(), W / 2, L.top + 31 * u, 9.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.65)', spacing: 1.5 * u });
  else text(c, isAI() ? 'VS COMPUTER · ' + aiLevel().name.toUpperCase() : 'PASS & PLAY', W / 2, L.top + 31 * u, 9.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.65)', spacing: 1.5 * u });

  // board (squashes through the middle while it turns around)
  let squash = 1;
  if (S.flip) squash = Math.max(0.02, Math.abs(Math.cos(Math.PI * clamp((S.now - S.flip.t0) / CFG.flipAnim, 0, 1))));
  const sh = S.shake > 0 ? Math.sin(S.now * 70) * 3 * u * (S.shake / 0.25) : 0;
  c.save();
  c.translate(sh, 0);
  const midY = L.by + L.bw / 2;
  c.translate(0, midY); c.scale(1, squash); c.translate(0, -midY);
  // board shadow
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.roundRect(L.bx + 4 * u, L.by + 8 * u, L.bw, L.bw, L.frame * 0.6); c.fill();
  c.drawImage(ART.board[S.orient], L.bx, L.by);
  drawBoardMarks(c);
  drawPieces(c);
  if (S.review) {
    c.lineWidth = 3 * u; c.strokeStyle = rgba(PAL.gold, 0.55 + 0.3 * Math.sin(S.now * 4));
    c.beginPath(); c.roundRect(L.bx - 2 * u, L.by - 2 * u, L.bw + 4 * u, L.bw + 4 * u, L.frame * 0.6); c.stroke();
  }
  c.restore();

  if (Ls && Ls.run.kind !== 'game') { drawLessonUI(c); drawToast(c); if (S.promo) drawPromo(c); if (Ls.phase === 'done') drawLessonDone(c); return; }
  // plates: the side at the bottom of the board sits below it
  drawPlate(c, 1 - S.orient, L.plateTop + 4 * u, squash);
  drawPlate(c, S.orient, L.plateBot + 6 * u, squash);
  drawTicker(c);
  // buttons
  const by = L.btnY + 4 * u, gap = 8 * u;
  // the ticker opens the move list too
  if (s.moves.length) S.buttons.push({ id: 'ticker', r: [L.bx, L.ticker, L.bw, 30 * u], fn: openMoveList });
  if (S.review) {
    const n = s.moves.length;
    button(c, 'rev_prev', [W / 2 - 170 * u, by, 70 * u, 44 * u], '◀', 18 * u, { disabled: S.review.ply === 0 }, () => stepReview(-1));
    button(c, 'rev_next', [W / 2 - 92 * u, by, 70 * u, 44 * u], '▶', 18 * u, { disabled: S.review.ply === n }, () => stepReview(1));
    button(c, 'rev_back', [W / 2 - 14 * u, by, 184 * u, 44 * u], 'BACK TO GAME', 15 * u, { hot: true }, closeReview);
  } else {
    const bw = (Math.min(W - 16 * u, 344 * u) - 2 * gap) / 3, bx = W / 2 - (bw * 3 + gap * 2) / 2;
    button(c, 'undo', [bx, by, bw, 44 * u], '↶ UNDO', 14 * u, { disabled: !s.moves.length || !!s.result }, undoMove);
    button(c, 'moves', [bx + bw + gap, by, bw, 44 * u], '☰ MOVES', 14 * u, { disabled: !s.moves.length }, openMoveList);
    if (Ls) button(c, 'l_hint', [bx + 2 * (bw + gap), by, bw, 44 * u], 'HINT', 14 * u, { disabled: !!s.result || !humanTurn() || !!Ls.hint || !!S.ai }, lessonHint);
    else button(c, 'new', [bx + 2 * (bw + gap), by, bw, 44 * u], 'NEW GAME', 14 * u, {}, () => {
      if (s.moves.length && !s.result && !S.confirmNew) { S.confirmNew = S.now; sfx('tick'); return; }
      S.confirmNew = 0; newGame();
    });
  }
  if (S.confirmNew && S.now - S.confirmNew < 2.5) {
    text(c, 'Tap NEW GAME again to start over', W / 2, L.btnY + 60 * u, 11 * u, { font: F_UI, weight: 500, color: PAL.goldLight });
  } else S.confirmNew = 0;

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
    const r = cellRect(Chess.grid.cellOf(name)), x = r[0] + r[2] / 2, y = r[1] + r[3] / 2;
    const g = c.createRadialGradient(x, y, 0, x, y, L.sq * 0.75);
    g.addColorStop(0, `rgba(255,236,150,${0.75 + 0.2 * pulse})`); g.addColorStop(0.6, `rgba(255,200,70,${0.45 + 0.2 * pulse})`); g.addColorStop(1, 'rgba(255,190,60,0.15)');
    c.fillStyle = g; c.fillRect(r[0], r[1], r[2], r[3]);
    c.lineWidth = 3 * u; c.strokeStyle = `rgba(255,250,220,${0.7 + 0.3 * pulse})`;
    c.strokeRect(r[0] + 1.5 * u, r[1] + 1.5 * u, r[2] - 3 * u, r[3] - 3 * u);
  }
  // a piece showing off its moves: the dots appear one by one
  if (st.showMoves && Ls.phase === 'read') {
    const from = Chess.grid.cellOf(st.showMoves), pos = S.session.pos;
    const r = cellRect(from); c.fillStyle = SKIN.select; c.fillRect(r[0], r[1], r[2], r[3]);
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
    if (k > 0) drawArrow(c, Chess.grid.cellOf(a.slice(0, 2)), Chess.grid.cellOf(a.slice(2, 4)), `rgba(255,120,90,${0.55 + 0.15 * pulse})`, k);
  });
  // hint: the piece and its destination glow, with an arrow between them
  if (Ls.hint) {
    const h = Ls.hint;
    for (const cell of [h.from, h.to]) { const r = cellRect(cell); c.fillStyle = `rgba(255,255,230,${0.2 + 0.25 * pulse})`; c.fillRect(r[0], r[1], r[2], r[3]); }
    drawArrow(c, h.from, h.to, `rgba(255,236,170,${0.7 + 0.3 * pulse})`, 1);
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
  const Ls = S.lesson, run = Ls.run, u = L.u, W = L.W, n = run.def.steps.length;
  // progress: one gem per step
  const py = L.plateTop + 30 * u, gap = Math.min(28 * u, (L.bw - 40 * u) / n), gx = W / 2 - gap * (n - 1) / 2;
  text(c, run.part || `STEP ${Math.min(run.i + 1, n)} OF ${n}`, W / 2, L.plateTop + 10 * u, 10 * u, { font: F_UI, weight: 600, color: 'rgba(227,181,90,0.85)', spacing: 2 * u });
  c.strokeStyle = 'rgba(227,181,90,0.35)'; c.lineWidth = 2 * u;
  c.beginPath(); c.moveTo(gx, py); c.lineTo(gx + gap * (n - 1), py); c.stroke();
  for (let k = 0; k < n; k++) {
    const cur = k === run.i && Ls.phase !== 'done', done = k < run.i || Ls.phase === 'done' || (k === run.i && Ls.phase === 'good');
    const r = (cur ? 6.5 : 5) * u * (cur ? 1 + 0.12 * Math.sin(S.now * 5) : 1);
    c.save(); c.translate(gx + k * gap, py); c.rotate(Math.PI / 4);
    c.fillStyle = done ? PAL.gold : cur ? '#7a4a20' : '#3a2010';
    c.fillRect(-r, -r, r * 2, r * 2);
    c.lineWidth = 1.5 * u; c.strokeStyle = cur || done ? PAL.goldLight : 'rgba(227,181,90,0.4)'; c.strokeRect(-r, -r, r * 2, r * 2);
    c.restore();
  }
  if (Ls.phase === 'done') return;
  // the instruction card (or the latest feedback)
  const cx = L.bx, cy = L.plateBot + 6 * u, cw = L.bw, ch = L.btnY - cy - 2 * u;
  const m0 = Ls.msg, msg = m0 && (Ls.phase === 'good' || Ls.phase === 'wrong' || m0.hint || S.now - m0.t0 < 3) ? m0 : null;
  const good = msg && !msg.bad && !msg.hint, bad = msg && msg.bad;
  const pop = msg ? 1 + 0.06 * Math.max(0, 1 - (S.now - msg.t0) * 6) : 1;
  c.save(); c.translate(cx + cw / 2, cy + ch / 2); c.scale(pop, pop); c.translate(-cx - cw / 2, -cy - ch / 2);
  woodPanel(c, cx, cy, cw, ch, 12 * u, { edge: good ? '#bfe08a' : bad ? '#ff8a6a' : 'rgba(227,181,90,0.6)', lw: msg ? 2 : 1.2,
    top: good ? '#3e4a1c' : bad ? '#4a1e12' : '#4a2614', bottom: good ? '#1f2a0e' : bad ? '#260c06' : '#2a140a' });
  const str = msg ? msg.text : run.step.say, icon = good ? '✓' : bad ? '✗' : msg && msg.hint ? '?' : '';
  const tx = cx + (icon ? 48 : 16) * u, tw = cw - (icon ? 62 : 32) * u;
  if (icon) {
    c.fillStyle = good ? '#9fd060' : bad ? '#ff8a6a' : PAL.gold;
    c.beginPath(); c.arc(cx + 25 * u, cy + ch / 2, 14 * u, 0, Math.PI * 2); c.fill();
    text(c, icon, cx + 25 * u, cy + ch / 2 + 1 * u, 17 * u, { font: F_UI, weight: 700, color: '#1a0c04' });
  }
  let size = 15 * u, lines;
  for (;;) { c.font = `500 ${size}px ${F_UI}`; lines = wrapLines(c, str, tw); if (lines.length * size * 1.25 <= ch - 10 * u || size < 11 * u) break; size -= 0.5 * u; }
  const lh = size * 1.25, ty = cy + ch / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((ln, i) => text(c, ln, tx, ty + i * lh, size, { align: 'left', font: F_UI, weight: 500, color: good ? '#e8f5c8' : bad ? '#ffd8c8' : PAL.cream }));
  c.restore();
  // buttons
  const by = L.btnY + 4 * u;
  if (Ls.phase === 'read') {
    const ready = S.now - Ls.stepT0 > 0.35; // no accidental double-tap skipping
    button(c, 'l_continue', [W / 2 - 150 * u, by, 300 * u, 46 * u], 'CONTINUE  ▸', 18 * u, { hot: true }, () => { if (!ready) return; sfx('click'); advanceLesson(); });
  } else if (Ls.phase === 'play' || Ls.phase === 'wrong' || Ls.phase === 'reply') {
    const bw = 150 * u, gap = 10 * u, busy = Ls.phase !== 'play', goal = run.kind === 'goal';
    // HINT alone for single moves; HINT + RESTART when the step takes several moves
    button(c, 'l_hint', goal ? [W / 2 - bw - gap / 2, by, bw, 44 * u] : [W / 2 - bw / 2, by, bw, 44 * u], 'HINT', 15 * u, { disabled: busy || !!Ls.hint, sub: '' }, lessonHint);
    if (goal) button(c, 'l_restart', [W / 2 + gap / 2, by, bw, 44 * u], '↺ RESTART', 15 * u, { disabled: busy || !run.stepMoves }, lessonRestart);
  } else if (Ls.phase === 'good') {
    text(c, 'Next step coming up…', W / 2, by + 22 * u, 12 * u, { font: F_UI, weight: 500, color: 'rgba(227,181,90,0.7)', spacing: 1 * u });
  }
}
function starPos(k) { const u = L.u, cy = L.by + L.bw * 0.2; return [L.W / 2 + (k - 1) * 72 * u, cy + 70 * u + (k === 1 ? -12 : 0) * u]; }
function drawStar(c, x, y, r, fill) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath();
  c.lineWidth = 2 * L.u; c.lineJoin = 'round';
  if (fill) { c.fillStyle = goldFill(c, y - r, y + r); c.fill(); c.strokeStyle = '#fff6d6'; c.stroke(); }
  else { c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill(); c.strokeStyle = 'rgba(227,181,90,0.45)'; c.stroke(); }
}
function drawLessonDone(c) {
  const Ls = S.lesson, d = Ls.done, u = L.u, W = L.W, t = S.now - d.t0;
  if (t < 0) return;
  const fade = ease(t / 0.5), cy = L.by + L.bw * 0.2;
  c.fillStyle = `rgba(8,4,2,${0.72 * fade})`; c.fillRect(0, 0, W, L.H);
  // turning rays behind the stars
  c.save(); c.translate(W / 2, cy + 64 * u); c.rotate(S.now * 0.25); c.globalAlpha = fade;
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8);
    const rg = c.createLinearGradient(0, 0, 0, -W * 0.9);
    rg.addColorStop(0, 'rgba(255,214,120,0.3)'); rg.addColorStop(1, 'rgba(255,214,120,0)');
    c.fillStyle = rg; c.beginPath(); c.moveTo(0, 0); c.lineTo(-W * 0.08, -W * 0.9); c.lineTo(W * 0.08, -W * 0.9); c.closePath(); c.fill();
  }
  c.restore();
  c.globalAlpha = ease((t - 0.1) / 0.4);
  text(c, `LESSON ${Ls.idx + 1}`, W / 2, cy - 34 * u, 16 * u, { color: PAL.cream, spacing: 6 * u, shadow: 'rgba(0,0,0,0.6)' });
  c.globalAlpha = 1;
  // COMPLETE: the letters slam in one by one
  const word = 'COMPLETE', size = 40 * u;
  c.save(); c.font = `900 ${size}px ${F_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  let x = W / 2 - c.measureText(word).width / 2;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i], cw = c.measureText(ch).width, lt = clamp((t - 0.3 - i * 0.06) / 0.18, 0, 1);
    if (lt > 0) {
      const sc = 1 + 1.4 * (1 - ease(lt));
      c.save(); c.translate(x + cw / 2, cy); c.scale(sc, sc); c.globalAlpha = lt;
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(ch, 0, 4 * u);
      c.fillStyle = goldFill(c, -size / 2, size / 2); c.fillText(ch, 0, 0);
      c.restore();
    }
    x += cw;
  }
  c.restore();
  // stars pop in one by one
  for (let k = 0; k < 3; k++) {
    const [sx, sy] = starPos(k), st = t - 1.2 - k * 0.38, on = k < d.stars;
    if (t < 1.0) continue;
    if (st < 0 || !on) { drawStar(c, sx, sy, 26 * u, false); continue; }
    drawStar(c, sx, sy, 26 * u * (1 + 0.8 * Math.max(0, 1 - st * 4)), true);
  }
  const at = ease((t - 2.4) / 0.4);
  if (at > 0) {
    c.globalAlpha = at;
    const slips = Ls.run.slips;
    text(c, Ls.run.def.done || Ls.run.def.title.toUpperCase() + ' LEARNED', W / 2, cy + 122 * u, 15 * u, { color: PAL.goldLight, spacing: 3 * u, shadow: 'rgba(0,0,0,0.6)' });
    text(c, slips ? `${slips} slip${slips > 1 ? 's' : ''} (${Ls.run.kind === 'game' ? 'hints and undos' : 'wrong moves, hints, long ways round'}). Replay for more stars.` : 'Flawless: not a single slip!', W / 2, cy + 144 * u, 11.5 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.75)' });
    c.globalAlpha = 1;
  }
  if (t > 2.6) {
    // next: the lesson after this one if it's open, else (a tier just finished, or nothing written yet) the map
    const by = cy + 170 * u, cst = campaignState('chess', SAVE.lessons), tierDone = cst.tiers.some((t, k) => t.complete && !SAVE.rewards['tier' + (k + 1)]);
    const nx = cst.nodes[Ls.idx + 1], hasNext = !tierDone && nx && nx.open && !nx.skip;
    if (hasNext) button(c, 'l_next', [W / 2 - 150 * u, by, 300 * u, 52 * u], `NEXT: LESSON ${nx.i + 1}`, 17 * u, { hot: true }, () => startLesson(nx.i));
    else button(c, 'l_next', [W / 2 - 150 * u, by, 300 * u, 52 * u], tierDone ? 'TIER COMPLETE  ▸' : 'TO THE MAP  ▸', 17 * u, { hot: true }, () => { sfx('click'); openMap(Ls.idx); });
    button(c, 'l_replay', [W / 2 - 150 * u, by + 62 * u, 145 * u, 42 * u], '↺ REPLAY', 14 * u, {}, () => startLesson(Ls.idx));
    button(c, 'l_menu', [W / 2 + 5 * u, by + 62 * u, 145 * u, 42 * u], 'MAP', 14 * u, {}, () => { sfx('click'); openMap(Ls.idx); });
  }
}

function drawBoardMarks(c) {
  const s = S.session, u = L.u, moves = viewMoves();
  // last move
  if (moves.length) {
    const id = moves[moves.length - 1], G = Chess.grid;
    for (const cell of [G.cellOf(id.slice(0, 2)), G.cellOf(id.slice(2, 4))]) {
      const r = cellRect(cell); c.fillStyle = SKIN.last; c.fillRect(r[0], r[1], r[2], r[3]);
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
  if (S.sel >= 0) {
    const r = cellRect(S.sel); c.fillStyle = SKIN.select; c.fillRect(r[0], r[1], r[2], r[3]);
    const seen = new Set();
    for (const m of S.targets) {
      if (seen.has(m.to)) continue; seen.add(m.to);
      const [x, y] = cellCenter(m.to);
      const hover = S.drag && S.drag.moved && cellAt(S.drag.x, S.drag.y) === m.to;
      if (hover) { const rr = cellRect(m.to); c.fillStyle = 'rgba(255,240,200,0.35)'; c.fillRect(rr[0], rr[1], rr[2], rr[3]); }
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
  const over = S.review ? null : S.over, toppleT = over && over.r.reason === 'checkmate' ? clamp((S.now - over.t0 - 0.1) / 0.7, 0, 1) : 0;
  const drawAt = (ch, x, y, scale = 1, shadow = 0.75) => {
    const sp = ART.pieces[ch], w = sq * scale;
    c.globalAlpha = shadow; c.drawImage(ART.shadow, x - w * 0.42, y + w * 0.28, w * 0.84, w * 0.3); c.globalAlpha = 1;
    c.drawImage(sp, x - w / 2, y - w / 2, w, w);
  };
  for (let cell = 0; cell < 64; cell++) {
    const ch = pos.pieceAt(cell);
    if (!ch || hidden.has(cell)) continue;
    const [x, y] = cellCenter(cell);
    if (toppleT > 0 && cell === over.king) {
      // the beaten king topples over
      const ang = easeInOut(toppleT) * (Math.PI / 2 - 0.15) * (S.orient ? -1 : 1) * ((cell % 8) < 4 ? -1 : 1);
      c.save(); c.translate(x, y + sq * 0.38); c.rotate(ang); c.translate(-x, -y - sq * 0.38);
      drawAt(ch, x, y, 1, 0.75 * (1 - toppleT));
      c.restore();
      continue;
    }
    drawAt(ch, x, y);
  }
  // captured pieces fading out with a little hop
  for (const f of S.fades) {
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
  const u = L.u, s = S.session, x = L.bx, w = L.bw, h = 40 * u;
  // while looking back, the plates describe that moment of the game
  const vp = viewPos(), result = S.review ? null : s.result;
  const toMove = !result && vp.turn === side, inCheck = toMove && vp.inCheck();
  const won = result && result.winner === side;
  if (toMove || won) {
    const pulse = 0.5 + 0.5 * Math.sin(S.now * 4);
    c.save(); c.shadowColor = inCheck ? '#ff5030' : PAL.gold; c.shadowBlur = (8 + 8 * pulse) * u;
    c.fillStyle = 'rgba(0,0,0,0.01)'; c.beginPath(); c.roundRect(x, y, w, h, 10 * u); c.fill(); c.restore();
  }
  woodPanel(c, x, y, w, h, 10 * u, { edge: inCheck ? '#ff7050' : toMove || won ? PAL.gold : 'rgba(227,181,90,0.3)', lw: toMove ? 2 : 1 });
  // king badge
  const ks = 30 * u;
  c.drawImage(ART.big[side ? 'k' : 'K'], x + 8 * u, y + (h - ks) / 2 - 1 * u, ks, ks);
  text(c, sideName(side), x + 44 * u, y + 14 * u, 13 * u, { align: 'left', color: toMove || won ? PAL.goldLight : PAL.cream, spacing: 1.5 * u });
  const thinking = isAI() && toMove && side === aiSide() && !S.review;
  const extra = won ? 'WINNER' : result ? (result.winner === null ? 'DRAW' : '') : inCheck ? 'IN CHECK!'
    : thinking ? 'THINKING' + '.'.repeat(1 + Math.floor(S.now * 3) % 3) : toMove ? (isAI() ? 'YOUR MOVE' : 'TO MOVE') : '';
  // the computer's plate always says which level it is
  const status = isAI() && side === aiSide() ? aiLevel().name.toUpperCase() + (extra ? ' · ' + extra : '') : extra;
  text(c, status, x + 44 * u, y + 29 * u, 9.5 * u, { align: 'left', font: F_UI, weight: 600, color: inCheck ? '#ff9a7a' : 'rgba(246,230,196,0.7)', spacing: 1 * u });
  // pieces this side has taken, and the material lead
  const caps = capturedBy(side), ss = 17 * u;
  let cx = x + w - 10 * u;
  const lead = material(side);
  if (lead > 0) { text(c, '+' + lead, cx, y + h / 2, 12 * u, { align: 'right', font: F_UI, weight: 600, color: PAL.goldLight }); cx -= 22 * u; }
  const maxW = w - 130 * u;
  const step = Math.min(ss * 0.62, caps.length > 1 ? maxW / caps.length : ss);
  for (let i = caps.length - 1; i >= 0; i--) {
    c.drawImage(ART.small[caps[i]], cx - ss, y + (h - ss) / 2, ss, ss);
    cx -= step;
  }
}

function drawTicker(c) {
  const u = L.u, s = S.session, y = L.ticker + 15 * u;
  if (S.review) {
    const p = S.review.ply, n = s.moves.length;
    const label = p === 0 ? 'Start position' : `${Math.ceil(p / 2)}.${p % 2 ? '' : '..'} ${s.sans[p - 1]}`;
    text(c, `LOOKING BACK · ${label} · move ${p} of ${n}`, L.W / 2, y, 12 * u, { font: F_UI, weight: 600, color: PAL.goldLight, spacing: 0.5 * u });
    return;
  }
  if (!s.sans.length) { text(c, isAI() ? (s.meta.human ? 'You play Black. The computer opens.' : 'You play White. Tap a piece, then where it goes.') : 'White moves first. Tap a piece, then tap where it goes.', L.W / 2, y, 11 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.6)' }); return; }
  // the last few moves, newest on the right
  const parts = [];
  const from = Math.max(0, s.sans.length - CFG.moveListShown);
  for (let i = from - (from % 2); i < s.sans.length; i++) {
    if (i % 2 === 0) parts.push({ t: (i / 2 + 1) + '.', num: true });
    parts.push({ t: s.sans[i], last: i === s.sans.length - 1 });
  }
  c.font = `500 ${12.5 * u}px ${F_UI}`;
  let total = 0; const gap = 5 * u;
  for (const p of parts) { p.w = c.measureText(p.t).width; total += p.w + gap; }
  let x = Math.max(L.bx + 6 * u, L.W / 2 - total / 2);
  for (const p of parts) {
    text(c, p.t, x, y, 12.5 * u, { align: 'left', font: F_UI, weight: 500, color: p.num ? 'rgba(227,181,90,0.6)' : p.last ? PAL.goldLight : 'rgba(246,230,196,0.8)' });
    x += p.w + gap;
  }
}

function drawToast(c) {
  const t = S.toast;
  if (!t) return;
  const age = S.now - t.t0;
  if (age > CFG.checkToast) { S.toast = null; return; }
  const u = L.u, a = Math.min(1, (CFG.checkToast - age) * 4), sc = 1 + 0.6 * Math.max(0, 1 - age * 8);
  const y = L.by + L.bw / 2;
  c.save(); c.translate(L.W / 2, y); c.scale(sc, sc); c.globalAlpha = a;
  c.font = `900 ${30 * u}px ${F_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const pw = Math.max(180 * u, c.measureText(t.text).width + 50 * u);
  c.fillStyle = 'rgba(20,8,4,0.6)'; c.beginPath(); c.roundRect(-pw / 2, -26 * u, pw, 52 * u, 26 * u); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillText(t.text, 0, 3 * u);
  c.fillStyle = t.color; c.fillText(t.text, 0, 0);
  c.restore();
}

function drawPromo(c) {
  const u = L.u, p = S.promo, side = S.session.turn;
  const t = ease((S.now - p.t0) / 0.2);
  c.fillStyle = `rgba(10,5,2,${0.55 * t})`; c.fillRect(0, 0, L.W, L.H);
  const w = 300 * u, h = 132 * u, x = (L.W - w) / 2, y = L.by + L.bw / 2 - h / 2;
  c.save(); c.translate(L.W / 2, y + h / 2); c.scale(0.8 + 0.2 * t, 0.8 + 0.2 * t); c.translate(-L.W / 2, -y - h / 2); c.globalAlpha = t;
  woodPanel(c, x, y, w, h, 14 * u, { edge: PAL.gold, lw: 2 });
  text(c, 'PROMOTE TO', L.W / 2, y + 20 * u, 14 * u, { color: PAL.goldLight, spacing: 3 * u });
  // tapping anywhere else cancels (registered first so the piece buttons sit on top of it)
  S.buttons.push({ id: 'promo_cancel', r: [0, 0, L.W, L.H], fn: () => { S.promo = null; select(-1); sfx('tick'); } });
  const order = ['q', 'r', 'b', 'n'], cw = 66 * u;
  order.forEach((t2, i) => {
    const ch = side ? t2 : t2.toUpperCase(), cx = x + 18 * u + i * (cw + 2 * u), cy = y + 38 * u;
    const m = p.moves.find(mm => typeOf(mm.promo) === ' pnbrqk'.indexOf(t2));
    const id = 'promo_' + t2, pressed = S.pressed === id;
    c.fillStyle = pressed ? 'rgba(255,220,140,0.3)' : 'rgba(255,220,140,0.08)';
    c.beginPath(); c.roundRect(cx, cy, cw - 2 * u, 82 * u, 10 * u); c.fill();
    c.drawImage(ART.big[ch], cx + (cw - 2 * u - 60 * u) / 2, cy + 4 * u, 60 * u, 60 * u);
    text(c, { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t2], cx + (cw - 2 * u) / 2, cy + 72 * u, 10 * u, { font: F_UI, weight: 500 });
    S.buttons.push({ id, r: [cx, cy, cw - 2 * u, 82 * u], fn: () => commitMove(m, p.dropPx) });
  });
  c.restore();
}

function drawOver(c) {
  const o = S.over, u = L.u, W = L.W, t = S.now - o.t0;
  if (t < 0 || !o.shown) {
    if (!o.shown) button(c, 'show', [W / 2 - 80 * u, L.btnY + 52 * u, 160 * u, 30 * u], 'SHOW RESULT', 12 * u, {}, () => { o.shown = true; o.t0 = S.now - 1.2; sfx('click'); });
    return;
  }
  const win = o.r.winner !== null && !o.lost;
  const fade = ease(t / 0.5);
  c.fillStyle = `rgba(8,4,2,${0.62 * fade})`; c.fillRect(0, 0, W, L.H);
  const cy = L.by + L.bw * 0.42;
  // rotating rays behind the banner
  c.save(); c.translate(W / 2, cy); c.rotate(S.now * 0.25); c.globalAlpha = fade * (win ? 1 : 0.5);
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8);
    const rg = c.createLinearGradient(0, 0, 0, -W);
    rg.addColorStop(0, win ? 'rgba(255,214,120,0.35)' : 'rgba(220,220,230,0.18)'); rg.addColorStop(1, 'rgba(255,214,120,0)');
    c.fillStyle = rg; c.beginPath(); c.moveTo(0, 0); c.lineTo(-W * 0.09, -W); c.lineTo(W * 0.09, -W); c.closePath(); c.fill();
  }
  c.restore();
  // the winner's king, big, rising in
  const kt = ease((t - 0.1) / 0.6);
  if (win) {
    const ch = o.r.winner ? 'k' : 'K', ks = 120 * u * (0.6 + 0.4 * kt);
    c.globalAlpha = kt;
    c.drawImage(makeBigCached(ch), W / 2 - ks / 2, cy - 150 * u + (1 - kt) * 30 * u, ks, ks);
    c.globalAlpha = 1;
  }
  // banner word, letters slam in one by one
  const word = o.r.reason === 'checkmate' ? 'CHECKMATE' : o.r.reason === 'stalemate' ? 'STALEMATE' : 'DRAW';
  const size = (word.length > 6 ? 40 : 50) * u;
  c.save();
  c.font = `900 ${size}px ${F_DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const total = c.measureText(word).width;
  let x = W / 2 - total / 2;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i], cw = c.measureText(ch).width;
    const lt = clamp((t - 0.25 - i * 0.06) / 0.18, 0, 1);
    if (lt > 0) {
      const sc = 1 + 1.4 * (1 - ease(lt));
      c.save(); c.translate(x + cw / 2, cy); c.scale(sc, sc); c.globalAlpha = lt;
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(ch, 0, 4 * u);
      c.fillStyle = win ? goldFill(c, -size / 2, size / 2) : '#e8e2d6'; c.fillText(ch, 0, 0);
      c.restore();
    }
    x += cw;
  }
  c.restore();
  // subtitle
  const st = ease((t - 0.25 - word.length * 0.06 - 0.1) / 0.4);
  if (st > 0) {
    c.globalAlpha = st;
    const sub = o.lost ? 'THE COMPUTER WINS' : win ? (isAI() ? 'YOU WIN!' : `${SIDE_NAMES[o.r.winner]} WINS`) : o.r.reason === 'stalemate' ? `${sideName(S.session.turn)} ${isAI() && S.session.turn === S.session.meta.human ? 'HAVE' : 'HAS'} NO MOVE · DRAW` : REASONS[o.r.reason].toUpperCase();
    text(c, sub, W / 2, cy + 42 * u, (sub.length > 18 ? 14 : 18) * u, { color: win ? PAL.goldLight : PAL.cream, spacing: 4 * u, shadow: 'rgba(0,0,0,0.6)' });
    const nm = Math.ceil(S.session.moves.length / 2);
    text(c, `${nm} move${nm === 1 ? '' : 's'}`, W / 2, cy + 66 * u, 12 * u, { font: F_UI, weight: 500, color: 'rgba(246,230,196,0.65)' });
    c.globalAlpha = 1;
  }
  // buttons
  if (t > 1.2) {
    const bw = 140 * u, by = cy + 96 * u;
    if (S.lesson && win) button(c, 'l_collect', [W / 2 - bw - 6 * u, by, bw, 48 * u], 'FINISH ★', 17 * u, { hot: true }, finishLesson);
    else if (S.lesson) button(c, 'l_retry', [W / 2 - bw - 6 * u, by, bw, 48 * u], 'TRY AGAIN', 17 * u, { hot: true }, lessonGameRetry);
    else button(c, 'rematch', [W / 2 - bw - 6 * u, by, bw, 48 * u], 'REMATCH', 17 * u, { hot: true }, newGame);
    if (S.lesson) button(c, 'omenu', [W / 2 + 6 * u, by, bw, 48 * u], 'MAP', 17 * u, {}, () => { sfx('click'); openMap(S.lesson.idx); });
    else button(c, 'omenu', [W / 2 + 6 * u, by, bw, 48 * u], 'MENU', 17 * u, {}, () => { sfx('click'); toTitle(); });
    button(c, 'review', [W / 2 - 80 * u, by + 58 * u, 160 * u, 34 * u], 'SEE THE BOARD', 12 * u, {}, () => { o.shown = false; sfx('click'); });
  }
  if (o.unlock && t > 2.2) drawUnlock(c, o, cy + 200 * u, t - 2.2);
}
/** The piece set a first win earns: its king and queen, the name, and USE IT NOW. */
function drawUnlock(c, o, y, t) {
  const u = L.u, W = L.W, set = o.unlock, a = ease(t / 0.4), pw = 320 * u, ph = 96 * u, x = W / 2 - pw / 2;
  const pop = 1 + 0.25 * Math.max(0, 1 - t * 4), pulse = 0.5 + 0.5 * Math.sin(S.now * 4);
  c.save(); c.globalAlpha = a; c.translate(W / 2, y + ph / 2); c.scale(pop, pop); c.translate(-W / 2, -y - ph / 2);
  woodPanel(c, x, y, pw, ph, 14 * u, { edge: `rgba(255,214,120,${0.6 + 0.4 * pulse})`, lw: 2.5, top: '#5a2e16', bottom: '#24100a' });
  const ps = 58 * u;
  c.drawImage(setSprite(set.id, 'Q', Math.round(ps)), x + 8 * u, y + 6 * u, ps, ps);
  c.drawImage(setSprite(set.id, 'k', Math.round(ps)), x + 40 * u, y + 6 * u, ps, ps);
  text(c, 'NEW PIECES WON', x + 112 * u, y + 20 * u, 10 * u, { align: 'left', font: F_UI, weight: 600, color: PAL.gold, spacing: 2 * u });
  text(c, set.name.toUpperCase(), x + 112 * u, y + 42 * u, 17 * u, { align: 'left', color: PAL.goldLight, spacing: 1 * u });
  c.restore();
  if (t > 0.3) {
    if (PIECES_ID === set.id) text(c, 'EQUIPPED ✓', W / 2 + 50 * u, y + 74 * u, 12 * u, { font: F_UI, weight: 600, color: '#bfe08a', spacing: 1 * u });
    else button(c, 'unlock_use', [x + 112 * u, y + 56 * u, pw - 124 * u, 32 * u], 'USE IT NOW', 13 * u, { hot: true }, () => { setPieces(set.id); sfx('promote'); burst([W / 2, y + ph / 2], 30, ['#fff0c2', '#e3b55a', '#ffffff'], 1.3); });
  }
}
const BIGCACHE = {};
function makeBigCached(ch) {
  const n = Math.round(120 * L.u);
  if (!BIGCACHE[ch] || BIGCACHE[ch].width !== n) BIGCACHE[ch] = makePieceSprite(ch, n);
  return BIGCACHE[ch];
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
  if (S.screen === 'title' && !S.setup) S.car.drag = { x0: x, y0: y, dx: 0, moved: false };
  if (b) { S.pressed = b.id; return; }
  if (S.screen !== 'game' || S.flip || S.review) return;
  if (S.lesson && S.lesson.phase !== 'play') return;
  const s = S.session;
  if (s.result || S.promo || !humanTurn()) return;
  const cell = cellAt(x, y);
  if (cell < 0) { select(-1); return; }
  // a legal target of the selected piece: move there
  if (S.sel >= 0 && S.targets.some(m => m.to === cell)) { tryMove(S.sel, cell); return; }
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

const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * L.dpr, (e.clientY - r.top) * L.dpr]; };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); onDown(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointermove', e => { onMove(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointerup', e => { onUp(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointercancel', () => { S.touch.down = false; S.drag = null; S.pressed = null; });
window.addEventListener('keydown', e => {
  if (S.screen === 'title' && !S.setup && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { carSwitch(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if (S.screen === 'style' && e.key === 'Escape') toTitle();
  if (S.screen === 'map' && e.key === 'Escape') { if (S.map.reward) S.map.reward = null; else if (S.map.sel >= 0) S.map.sel = -1; else toTitle(); }
  if (S.screen !== 'game') return;
  if (e.key === 'ArrowLeft') stepReview(-1);
  else if (e.key === 'ArrowRight') { if (S.review && S.review.ply === S.session.moves.length) closeReview(); else stepReview(1); }
  else if (e.key === 'm') { if (S.list) S.list = null; else openMoveList(); }
  else if (S.review && e.key === 'Escape') closeReview();
  else if (S.list && e.key === 'Escape') S.list = null;
  else if (S.review) return;
  else if (e.key === 'z' || e.key === 'Backspace') undoMove();
  else if (e.key === 'f') flipBoard();
  else if (e.key === 'Escape') { if (S.promo) { S.promo = null; select(-1); } else toTitle(); }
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
  PIECES_ID = p; SKIN.pieces = PIECE_STYLES[p];
}
resize();
// the board coordinates use the display font: redraw once the fonts arrive
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { ART = makeArt(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; if (S.session && S.screen === 'game' && !S.lesson) storeGame(S.slot, S.session); } });
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.KINGSROAD = {
  S, L, CFG,
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  tap(x, y) { onDown(x, y); onUp(x, y); },
  drag(x0, y0, x1, y1) { onDown(x0, y0); onMove((x0 + x1) / 2, (y0 + y1) / 2); onMove(x1, y1); onUp(x1, y1); },
  cellCenter: name => cellCenter(Chess.grid.cellOf(name)),
  tapCell(name) { const [x, y] = cellCenter(Chess.grid.cellOf(name)); this.tap(x, y); },
  move(id) { this.tapCell(id.slice(0, 2)); this.tapCell(id.slice(2, 4)); },
  button(id) { draw(); const b = S.buttons.find(b => b.id === id); if (!b) return false; this.tap(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); draw(); return true; },
  startGame, newGame, toTitle, carSwitch, openMap, mapLayout, openStyle, setBoard, setPieces, flipBoard, undoMove, startAIGame, startLesson, advanceLesson, lessonHint, lessonRestart, commitMove, beginOver, openReview, closeReview, stepReview, openMoveList, listRect,
};
