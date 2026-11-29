'use strict';
// Hellfire Klondike (PC version): everything you see, plus input and the main loop.
// Layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const PAL = {
  crimson: '#c8102e', blood: '#6a0010', gold: '#e8b850', goldLight: '#fff1b0', goldDark: '#8c5a10',
  ivory: '#fbf5e6', ivoryDark: '#e6d9bc', ink: '#16121a', redInk: '#c0102a', night: '#0a0507',
};
const F_DISPLAY = '"New Rocker", "Cinzel", serif';
const F_SERIF = '"Cinzel", serif';
const F_UI = '"Oswald", "Roboto Condensed", sans-serif';
const BACK_NAMES = ['CRIMSON COAT', 'OBSIDIAN EDGE', 'HELLFIRE', 'GILDED SIN', 'NEON DEMON'];

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const fmtNum = n => (n < 0 ? '\u2212' : '') + Math.abs(Math.round(n)).toLocaleString('en-US');
const fmtTime = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

// ================================================================== state
const S = {
  screen: (typeof location !== 'undefined' && /nosplash/.test(location.hash)) ? 'title' : 'splash', // splash | title | settings | dealing | playing | ...
  mouse: { x: 0, y: 0, on: false }, // where the mouse is (for hover highlights), on = over the window
  sliders: [], slide: null, splashOut: 0, titleIn: -10, setMsg: null,
  diff: DIFFS[clamp(SAVE.diff, 0, DIFFS.length - 1)],
  back: clamp(SAVE.back, 0, BACK_NAMES.length - 1),
  game: null, gameDiff: null, verified: true,
  elapsed: 0, timer: false,
  style: new StyleMeter(),
  auto: false, autoT: 0, fail: null, lastDeal: null,
  win: null,
  dealer: null, dealingSince: 0,
  now: 0,
  pos: new Map(),             // card -> {x, y} drawn position
  faceUp: new Array(52).fill(false),
  flipStart: new Array(52).fill(-10), flipToUp: new Array(52).fill(false),
  dealStart: -10, dealEnd: 0, dealSeq: new Array(52).fill(-1), dealTicks: 0,
  wiggle: new Map(),
  drag: null,                 // { from, index, cards, dx, dy, moved }
  touch: { x: 0, y: 0, downX: 0, downY: 0, down: false, stock: false },
  buttons: [], pressed: null,
};

// ================================================================== layout
const L = { W: 1, H: 1, u: 1, dpr: 1, offX: 0, wide: false, bx: 0, bw: 1, safeTop: 0, safeBottom: 0, cw: 1, ch: 1, gap: 1, colX: [], hudTop: 0, topY: 0, tabY: 0, bottom: 0,
  downStep: new Array(7).fill(0), upStep: new Array(7).fill(0) };
let ART = null, BG = null;
// PC sizing. Make UI_SCALE smaller to shrink the HUD, buttons and menus; make WIDE_FAN bigger to shrink the cards.
const UI_SCALE = 0.8;  // size of text, buttons and HUD (1 = phone proportions filling the window's height)
const WIDE_FAN = 2.6;  // tableau height kept free below the top card row, in card heights
const COMBO_NAMES = ['NICE', 'HOT STREAK', 'ON FIRE', 'INFERNAL', 'UNHOLY'];      // every 3 in a row: x3, x6, x9, x12, x15+
const COMBO_COLORS = ['#ffd84a', '#ffa030', '#ff6a1a', '#ff3040', '#ff40c0'];
const MENU_COL = 400;  // menus: width of the centre column, in design units (the phone design is 360)
const MENU_SCREENS = { title: true, board: true, name: true, records: true, settings: true }; // screens drawn in the column
const RESOLUTIONS = [[1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440]]; // window sizes offered in SETTINGS
// The desktop app (Electron, a later step) provides window.hellfireDesktop: { setWindowSize(w, h), setFullscreen(on),
// isFullscreen(), addToSteam() -> Promise<{ ok, message }> }. In a browser it's missing and those options say so.
const DESKTOP = (typeof window !== 'undefined' && window.hellfireDesktop) || null;
const PANEL_W = 480;  // wide screens: width of the results / dead end panel, in design units
const WIDE_GAP = 0.16; // wide screens: gap between columns, as a share of a card's width

function cssInset(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name);
  return parseFloat(v) || 0;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  // size to the page body (the web playtest viewer pads the page for the phone's safe areas)
  const w = document.body.clientWidth || window.innerWidth, h = document.body.clientHeight || window.innerHeight;
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  L.dpr = dpr; L.W = cv.width; L.H = cv.height;
  L.safeTop = cssInset('--sat') * dpr; L.safeBottom = cssInset('--sab') * dpr;
  L.u = Math.min(L.W / 360, (L.H - L.safeTop - L.safeBottom) / 740) * UI_SCALE;
  const u = L.u;
  // Phone (tall screen): the seven columns fill the width, exactly as always.
  // Wide screen (PC, tablet on its side): cards would be too tall to fit, so they're sized by the height
  // instead (HUD + top row + tableau with room for a fan + HINT strip), and the table sits centred.
  L.gap = L.W * 0.014;
  L.cw = Math.floor((L.W - L.gap * 8) / 7);
  const chFit = (L.H - L.safeTop - L.safeBottom - (6 + 72 + 20 + 58) * u) / (2 + WIDE_FAN);
  L.wide = L.cw * 1.42 > chFit;
  if (L.wide) { L.cw = Math.floor(chFit / 1.42); L.gap = Math.round(L.cw * WIDE_GAP); }
  L.ch = Math.floor(L.cw * 1.42);
  L.bw = L.wide ? L.cw * 7 + L.gap * 8 : L.W;      // table width
  L.bx = L.wide ? Math.round((L.W - L.bw) / 2) : 0; // table left edge
  for (let i = 0; i < 7; i++) L.colX[i] = L.bx + L.gap + i * (L.cw + L.gap);
  L.hudTop = L.safeTop + 6 * u;
  L.topY = L.hudTop + 72 * u; // PC: room for the bigger score plate
  L.tabY = L.topY + L.ch + 20 * u;
  L.bottom = L.H - L.safeBottom - 58 * u; // leaves room for the HINT button
  ART = makeArt(L.cw, L.ch);
  BG = makeBackground();
  if (S.win) S.win.resize();
  snapCards();
}

// ================================================================== card art
const SUIT_PATH = (() => {
  const heart = 'M0.5 0.95 C0.1 0.65 -0.05 0.35 0.2 0.15 C0.35 0.03 0.5 0.12 0.5 0.28 C0.5 0.12 0.65 0.03 0.8 0.15 C1.05 0.35 0.9 0.65 0.5 0.95 Z';
  const stem = 'M0.5 0.55 Q0.48 0.85 0.28 1 L0.72 1 Q0.52 0.85 0.5 0.55 Z';
  const spade = 'M0.5 0.02 C0.1 0.3 -0.05 0.5 0.15 0.68 C0.3 0.8 0.48 0.72 0.5 0.6 C0.52 0.72 0.7 0.8 0.85 0.68 C1.05 0.5 0.9 0.3 0.5 0.02 Z ' + stem;
  const diamond = 'M0.5 0 Q0.62 0.32 0.88 0.5 Q0.62 0.68 0.5 1 Q0.38 0.68 0.12 0.5 Q0.38 0.32 0.5 0 Z';
  const circ = (cx, cy, r) => `M${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} Z `;
  const club = circ(0.5, 0.26, 0.2) + circ(0.27, 0.56, 0.2) + circ(0.73, 0.56, 0.2) + circ(0.5, 0.5, 0.12) + stem;
  return [new Path2D(spade), new Path2D(heart), new Path2D(diamond), new Path2D(club)];
})();

function drawSuit(c, suit, cx, cy, size, fill, strokeW) {
  c.save();
  c.translate(cx - size / 2, cy - size / 2);
  c.scale(size, size);
  if (fill) { c.fillStyle = fill; c.fill(SUIT_PATH[suit]); }
  if (strokeW) { c.lineWidth = strokeW / size; c.stroke(SUIT_PATH[suit]); }
  c.restore();
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s));
  return g;
}
const goldGrad = (c, top, bottom) => lin(c, 0, top, 0, bottom, [[0, PAL.goldLight], [0.55, PAL.gold], [1, PAL.goldDark]]);
const fireGrad = (c, top, bottom) => lin(c, 0, top, 0, bottom, [[0, '#fff0c0'], [0.5, '#ff6a1a'], [1, '#b0001e']]);

function makeArt(w, h) {
  const art = { w, h, r: w * 0.09, faces: [], backs: [], glow: null };
  // soft red glow drawn under lifted cards (pre-rendered: shadowBlur every frame is slow on phones)
  const pad = Math.round(w * 0.35);
  const g = canvas(w + pad * 2, h + pad * 2), gc = g.getContext('2d');
  gc.shadowColor = 'rgba(255,32,48,0.75)'; gc.shadowBlur = pad * 0.7; gc.shadowOffsetY = pad * 0.12;
  gc.fillStyle = '#000'; rrect(gc, pad + 2, pad + 2, w - 4, h - 4, art.r); gc.fill();
  art.glow = g; art.glowPad = pad;
  return art;
}

function face(card) {
  return ART.faces[card] || (ART.faces[card] = renderFace(card, ART.w, ART.h, ART.r));
}
function back(i) {
  return ART.backs[i] || (ART.backs[i] = renderBack(i, ART.w, ART.h, ART.r));
}
// big versions for the unlock reveal (drawn at full size so they stay sharp)
const BIG = { w: 0, backs: [] };
function bigBack(i) {
  const w = Math.round(150 * L.u), h = Math.round(w * 1.42);
  if (BIG.w !== w) { BIG.w = w; BIG.backs = []; }
  return BIG.backs[i] || (BIG.backs[i] = renderBack(i, w, h, w * 0.09));
}

// a locked card: dark plate with a padlock
function drawLocked(c, x, y, w, h, alpha = 1) {
  c.save(); c.globalAlpha = alpha;
  rrect(c, x, y, w, h, w * 0.09);
  c.fillStyle = lin(c, 0, y, 0, y + h, ['#1c1014', '#080406']); c.fill();
  c.strokeStyle = 'rgba(232,184,80,0.35)'; c.lineWidth = Math.max(1, w * 0.02); c.stroke();
  const cx = x + w / 2, cy = y + h * 0.52, s = w * 0.26;
  c.strokeStyle = 'rgba(232,184,80,0.55)'; c.lineWidth = s * 0.22;
  c.beginPath(); c.arc(cx, cy - s * 0.35, s * 0.45, Math.PI, 0); c.stroke();
  c.fillStyle = 'rgba(232,184,80,0.55)';
  rrect(c, cx - s * 0.7, cy - s * 0.35, s * 1.4, s * 1.05, s * 0.15); c.fill();
  c.fillStyle = '#120a0c'; c.beginPath(); c.arc(cx, cy + s * 0.12, s * 0.16, 0, Math.PI * 2); c.fill();
  c.restore();
}

const ownedBacks = () => BACK_NAMES.map((_, i) => i).filter(i => isUnlocked('back:' + i));

function renderFace(card, w, h, r) {
  const cvs = canvas(w, h), c = cvs.getContext('2d');
  const suit = suitOf(card), rank = rankOf(card), red = isRed(card);
  rrect(c, 0.5, 0.5, w - 1, h - 1, r);
  c.fillStyle = lin(c, 0, 0, w * 0.3, h, [PAL.ivory, PAL.ivoryDark]); c.fill();
  c.strokeStyle = 'rgba(48,24,16,0.6)'; c.lineWidth = 1.2; c.stroke();
  const ins = w * 0.05;
  rrect(c, ins, ins, w - ins * 2, h - ins * 2, r * 0.6);
  c.strokeStyle = PAL.goldDark; c.lineWidth = w * 0.022; c.stroke();

  const ink = red ? PAL.redInk : PAL.ink;
  const label = RANK_LABEL[rank];
  // top-left index: big rank + suit on one strip so it reads when fanned
  c.fillStyle = ink;
  c.font = `900 ${h * 0.24}px ${F_SERIF}`;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.save();
  if (label.length > 1) { c.translate(w * 0.07, h * 0.225); c.scale(0.74, 1); c.fillText(label, 0, 0); }
  else c.fillText(label, w * 0.09, h * 0.225);
  c.restore();
  drawSuit(c, suit, w * 0.77, h * 0.15, h * 0.17, ink);
  // small mirrored index bottom-right
  c.save(); c.translate(w, h); c.rotate(Math.PI);
  c.font = `900 ${h * 0.13}px ${F_SERIF}`; c.fillText(label, w * 0.1, h * 0.16);
  c.restore();

  const cx = w / 2, cy = h * 0.62;
  if (rank >= 11) drawCourt(c, card, w, h);
  else if (rank === 1) {
    c.strokeStyle = PAL.goldDark; c.lineWidth = w * 0.03;
    c.beginPath(); c.arc(cx, cy, w * 0.34, 0, Math.PI * 2); c.stroke();
    c.lineWidth = w * 0.012;
    c.beginPath(); c.arc(cx, cy, w * 0.39, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      c.beginPath(); c.moveTo(cx + w * 0.39 * Math.cos(a), cy + w * 0.39 * Math.sin(a));
      c.lineTo(cx + w * 0.44 * Math.cos(a), cy + w * 0.44 * Math.sin(a)); c.stroke();
    }
    drawSuit(c, suit, cx, cy, w * 0.52, ink);
  } else {
    drawSuit(c, suit, cx, cy, h * 0.44, ink);
    drawSuit(c, suit, cx - h * 0.03, cy - h * 0.04, h * 0.2, 'rgba(255,255,255,0.19)');
  }
  return cvs;
}

function drawCourt(c, card, w, h) {
  const red = isRed(card);
  const x = w * 0.14, y = h * 0.31, pw = w * 0.72, ph = h * 0.59;
  rrect(c, x, y, pw, ph, w * 0.05);
  c.fillStyle = red ? lin(c, 0, y, 0, y + ph, ['#9e0a20', '#3a0008']) : lin(c, 0, y, 0, y + ph, ['#34303c', '#0b090d']);
  c.fill();
  c.save(); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.09)'; c.lineWidth = w * 0.03;
  for (let sx = x - ph; sx < x + pw; sx += w * 0.12) { c.beginPath(); c.moveTo(sx, y + ph); c.lineTo(sx + ph, y); c.stroke(); }
  c.restore();
  rrect(c, x, y, pw, ph, w * 0.05);
  c.strokeStyle = PAL.gold; c.lineWidth = w * 0.025; c.stroke();
  c.font = `900 ${h * 0.4}px ${F_SERIF}`; c.textAlign = 'center';
  c.fillStyle = goldGrad(c, h * 0.42, h * 0.78);
  c.fillText(RANK_LABEL[rankOf(card)], w / 2, h * 0.75);
  // crown / horns flourish
  const top = y + h * 0.035;
  c.fillStyle = PAL.gold;
  c.beginPath();
  c.moveTo(w * 0.32, top + h * 0.05); c.lineTo(w * 0.36, top); c.lineTo(w * 0.43, top + h * 0.03);
  c.lineTo(w * 0.5, top - h * 0.012); c.lineTo(w * 0.57, top + h * 0.03); c.lineTo(w * 0.64, top); c.lineTo(w * 0.68, top + h * 0.05);
  c.closePath(); c.fill();
  drawSuit(c, suitOf(card), w / 2, y + ph - h * 0.07, h * 0.09, red ? '#ffd0d0' : '#e0e0ea');
}

function renderBack(i, w, h, r) {
  const cvs = canvas(w, h), c = cvs.getContext('2d');
  c.save();
  rrect(c, 0.5, 0.5, w - 1, h - 1, r); c.clip();
  [backCrimson, backObsidian, backHellfire, backGilded, backNeon][i](c, w, h);
  c.restore();
  rrect(c, 0.5, 0.5, w - 1, h - 1, r);
  c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 1.5; c.stroke();
  return cvs;
}

function backBorder(c, w, h, color) {
  c.strokeStyle = color;
  c.lineWidth = w * 0.025; rrect(c, w * 0.06, w * 0.06, w - w * 0.12, h - w * 0.12, w * 0.05); c.stroke();
  c.lineWidth = w * 0.01; rrect(c, w * 0.1, w * 0.1, w - w * 0.2, h - w * 0.2, w * 0.03); c.stroke();
}

function backCrimson(c, w, h) {
  c.fillStyle = lin(c, 0, 0, w, h, ['#8a0016', '#2a0006']); c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(232,184,80,0.25)'; c.lineWidth = w * 0.012;
  for (let x = -h; x < w + h; x += w / 5) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x + h, h); c.moveTo(x, h); c.lineTo(x + h, 0); c.stroke();
  }
  backBorder(c, w, h, PAL.gold);
  const cx = w / 2, cy = h / 2;
  c.fillStyle = '#1a0004'; c.beginPath(); c.arc(cx, cy, w * 0.26, 0, Math.PI * 2); c.fill();
  c.strokeStyle = PAL.gold; c.lineWidth = w * 0.025; c.stroke();
  c.strokeStyle = PAL.gold;
  drawSuit(c, 1, cx, cy + w * 0.01, w * 0.3, PAL.crimson, w * 0.012);
}

function backObsidian(c, w, h) {
  c.fillStyle = lin(c, 0, 0, 0, h, ['#26262e', '#07070a']); c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(192,200,216,0.13)'; c.lineWidth = w * 0.06;
  for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-w * 0.2 + k * w * 0.18, h * 0.95); c.lineTo(w * 0.9 + k * w * 0.18, h * 0.05); c.stroke(); }
  backBorder(c, w, h, '#b8bec8');
  const cx = w / 2;
  c.beginPath();
  c.moveTo(cx - w * 0.06, h * 0.36); c.lineTo(cx + w * 0.06, h * 0.36); c.lineTo(cx + w * 0.045, h * 0.78);
  c.lineTo(cx, h * 0.87); c.lineTo(cx - w * 0.045, h * 0.78); c.closePath();
  c.fillStyle = lin(c, cx - w * 0.06, 0, cx + w * 0.06, 0, ['#f4f6fa', '#6a7080']); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = w * 0.008;
  c.beginPath(); c.moveTo(cx, h * 0.37); c.lineTo(cx, h * 0.82); c.stroke();
  c.beginPath();
  c.moveTo(cx - w * 0.3, h * 0.27); c.quadraticCurveTo(cx - w * 0.2, h * 0.37, cx, h * 0.355);
  c.quadraticCurveTo(cx + w * 0.2, h * 0.37, cx + w * 0.3, h * 0.27); c.quadraticCurveTo(cx + w * 0.18, h * 0.33, cx, h * 0.32);
  c.quadraticCurveTo(cx - w * 0.18, h * 0.33, cx - w * 0.3, h * 0.27); c.closePath();
  c.fillStyle = '#c9ced8'; c.fill();
  c.fillStyle = '#2b1a12'; c.fillRect(cx - w * 0.03, h * 0.18, w * 0.06, h * 0.15);
  c.fillStyle = '#c9ced8'; c.beginPath(); c.arc(cx, h * 0.165, w * 0.045, 0, Math.PI * 2); c.fill();
  c.fillStyle = PAL.crimson; c.beginPath(); c.arc(cx, h * 0.34, w * 0.03, 0, Math.PI * 2); c.fill();
}

function backHellfire(c, w, h) {
  c.fillStyle = lin(c, 0, 0, 0, h, [[0, '#140000'], [0.45, '#5a0800'], [0.8, '#c02000'], [1, '#ff7a00']]); c.fillRect(0, 0, w, h);
  const heights = [0.55, 0.35, 0.7, 0.42, 0.62, 0.3, 0.5];
  for (let layer = 0; layer < 2; layer++) {
    c.beginPath(); c.moveTo(0, h);
    const n = heights.length;
    for (let k = 0; k < n; k++) {
      const x0 = w * k / n, x1 = w * (k + 0.5) / n, x2 = w * (k + 1) / n;
      const peak = h * (1 - heights[(k + layer * 3) % n] * (layer === 0 ? 1 : 0.6));
      c.quadraticCurveTo(x0, h * 0.9, x1, peak); c.quadraticCurveTo(x2, h * 0.85, x2, h * 0.95);
    }
    c.lineTo(w, h); c.closePath();
    c.fillStyle = layer === 0 ? lin(c, 0, h * 0.3, 0, h, ['rgba(255,90,0,0.75)', '#ffb000']) : lin(c, 0, h * 0.3, 0, h, ['rgba(255,208,64,0.88)', '#fff4c0']);
    c.fill();
  }
  c.fillStyle = '#ffc060';
  const pts = [0.2, 0.2, 0.7, 0.15, 0.5, 0.32, 0.85, 0.4, 0.15, 0.45, 0.35, 0.1];
  for (let k = 0; k < pts.length; k += 2) { c.beginPath(); c.arc(w * pts[k], h * pts[k + 1], w * 0.018, 0, Math.PI * 2); c.fill(); }
  backBorder(c, w, h, '#ffb040');
}

function backGilded(c, w, h) {
  const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.7);
  g.addColorStop(0, '#231a0c'); g.addColorStop(1, '#050403');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;
  for (let k = 1; k <= 5; k++) {
    const dx = w * 0.08 * k, dy = h * 0.08 * k;
    c.strokeStyle = rgba(PAL.gold, (255 - k * 30) / 255); c.lineWidth = k % 2 === 0 ? w * 0.012 : w * 0.006;
    c.beginPath(); c.moveTo(cx, cy - dy); c.lineTo(cx + dx, cy); c.lineTo(cx, cy + dy); c.lineTo(cx - dx, cy); c.closePath(); c.stroke();
  }
  c.strokeStyle = PAL.gold; c.lineWidth = w * 0.02;
  const rr = w * 0.2;
  c.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + k * 4 * Math.PI / 5;
    const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
    k ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath(); c.stroke();
  c.beginPath(); c.arc(cx, cy, rr * 1.08, 0, Math.PI * 2); c.stroke();
  c.fillStyle = PAL.gold;
  for (const [x, y] of [[0.18, 0.14], [0.82, 0.14], [0.18, 0.86], [0.82, 0.86]]) { c.beginPath(); c.arc(w * x, h * y, w * 0.035, 0, Math.PI * 2); c.fill(); }
  backBorder(c, w, h, PAL.gold);
}

function backNeon(c, w, h) {
  c.fillStyle = lin(c, 0, 0, 0, h, ['#2a0040', '#07000e']); c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(0,229,255,0.2)'; c.lineWidth = w * 0.008;
  let y = h * 0.55, gy = h * 0.03;
  while (y < h) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); y += gy; gy *= 1.25; }
  for (let k = -6; k <= 6; k++) { c.beginPath(); c.moveTo(w / 2 + k * w * 0.06, h * 0.55); c.lineTo(w / 2 + k * w * 0.3, h); c.stroke(); }
  const cx = w / 2, cy = h * 0.45;
  const horns = new Path2D();
  horns.moveTo(cx - w * 0.12, cy + h * 0.02); horns.quadraticCurveTo(cx - w * 0.36, cy - h * 0.02, cx - w * 0.3, cy - h * 0.2);
  horns.moveTo(cx + w * 0.12, cy + h * 0.02); horns.quadraticCurveTo(cx + w * 0.36, cy - h * 0.02, cx + w * 0.3, cy - h * 0.2);
  c.lineCap = 'round';
  c.shadowBlur = w * 0.08; c.shadowColor = '#ff2bd6';
  c.strokeStyle = '#ff7af0'; c.lineWidth = w * 0.025; c.stroke(horns);
  c.shadowColor = '#00e5ff'; c.strokeStyle = '#9af6ff';
  c.beginPath(); c.arc(cx, cy + h * 0.06, w * 0.14, 0, Math.PI * 2); c.stroke();
  c.shadowBlur = 0;
  backBorder(c, w, h, '#ff4fe0');
}

// the background is the equipped table (see TABLES), painted once at full size
function makeBackground() {
  const { W, H, u } = L;
  const b = canvas(W, H);
  drawTable(b.getContext('2d'), SAVE.table, W, H, u);
  return b;
}

// ================================================================== effects
const FX = { parts: [], pops: [], rings: [], shake: 0, flash: 0, flashColor: '#fff4e0' }; // rings: rank-up shockwaves

function burst(x, y, n, colors, speed, size, gravity = 900, life = 0.9) {
  const u = L.u;
  for (let i = 0; i < n; i++) {
    if (FX.parts.length > 900) FX.parts.shift();
    const a = Math.random() * Math.PI * 2, v = speed * u * (0.25 + Math.random());
    const l = life * (0.5 + Math.random() * 0.7);
    FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, color: pick(colors), size: size * u * (0.5 + Math.random()), g: gravity * u });
  }
}
// A popup with a tag replaces any earlier popup with the same tag (so fast combos don't stack).
function popup(text, x, y, color, size, life = 1.1, sub = null, tag = null, look = null) {
  if (tag) FX.pops = FX.pops.filter(p => p.tag !== tag);
  FX.pops.push({ text, x, y, color, size, life, max: life, sub, tag, look });
}

function updateFx(dt) {
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i];
    p.life -= dt;
    if (p.life <= 0) { FX.parts.splice(i, 1); continue; }
    const d = 1 / (1 + 1.8 * dt);
    p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (let i = FX.pops.length - 1; i >= 0; i--) {
    const p = FX.pops[i];
    p.life -= dt; p.y -= (p.look === 'combo' || p.look === 'rank' ? 14 : 40) * L.u * dt;
    if (p.life <= 0) FX.pops.splice(i, 1);
  }
  FX.shake = Math.max(0, FX.shake - dt * FX.shake * 6 - dt);
  FX.flash = Math.max(0, FX.flash - dt * 2.2);
}

function drawParticles(c) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const p of FX.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    c.fillStyle = rgba(p.color, a * 0.3); c.beginPath(); c.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = rgba(p.color, a); c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// Big flashy popups: a COMBO slams in on a crimson banner, a rank-up letter blasts out with a shockwave,
// point popups glow in the style colour
function drawFancyPopup(c, p, t, a) {
  const u = L.u;
  // elastic pop: shoots past full size, then settles
  const pop = t < 0.1 ? 0.3 + 1.1 * (t / 0.1) : t < 0.22 ? 1.4 - 0.4 * ((t - 0.1) / 0.12) : 1;
  const sz = p.size * pop;
  c.save(); c.translate(p.x, p.y);
  if (p.look === 'combo') {
    c.rotate(-0.07);
    // banner that sweeps open behind the words
    c.font = `${sz}px ${F_DISPLAY}`;
    const tw = c.measureText(p.text).width, bw = (tw + sz * 1.6) * Math.min(1, t / 0.14), bh = sz * 1.05;
    c.globalAlpha = a;
    c.beginPath(); c.moveTo(-bw / 2 + bh * 0.3, -bh * 0.85); c.lineTo(bw / 2 + bh * 0.3, -bh * 0.85);
    c.lineTo(bw / 2 - bh * 0.3, bh * 0.2); c.lineTo(-bw / 2 - bh * 0.3, bh * 0.2); c.closePath();
    c.fillStyle = lin(c, 0, -bh * 0.85, 0, bh * 0.2, ['rgba(200,16,46,0.92)', 'rgba(70,0,10,0.92)']); c.fill();
    c.strokeStyle = PAL.gold; c.lineWidth = 2 * u; c.stroke();
    // words: dark outline, fire fill, hot glow
    c.lineJoin = 'round'; c.lineWidth = sz * 0.16; c.strokeStyle = '#1a0004'; c.strokeText(p.text, 0, 0);
    c.shadowBlur = sz * 0.5; c.shadowColor = '#ff6a1a';
    c.fillStyle = lin(c, 0, -sz * 0.75, 0, 0, [[0, '#fffbe0'], [0.45, '#ffd84a'], [1, '#ff5a1a']]); c.fillText(p.text, 0, 0);
    c.shadowBlur = 0;
    if (p.sub) {
      c.font = `700 ${sz * 0.3}px ${F_UI}`;
      if ('letterSpacing' in c) c.letterSpacing = (sz * 0.08) + 'px';
      c.lineWidth = sz * 0.07; c.strokeStyle = '#000'; c.strokeText(p.sub, 0, sz * 0.55);
      c.fillStyle = p.color; c.fillText(p.sub, 0, sz * 0.55);
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    }
  } else if (p.look === 'rank') {
    c.rotate(-0.05 + 0.05 * Math.min(1, t * 4));
    c.globalAlpha = a;
    c.font = `${sz}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = sz * 0.12; c.strokeStyle = '#120004'; c.strokeText(p.text, 0, 0);
    c.shadowBlur = sz * 0.45; c.shadowColor = p.color;
    c.fillStyle = lin(c, 0, -sz * 0.8, 0, 0, [[0, '#ffffff'], [0.4, p.color], [1, rgba(p.color, 0.85)]]); c.fillText(p.text, 0, 0);
    c.shadowBlur = 0;
    if (p.sub) {
      c.font = `700 ${sz * 0.2}px ${F_UI}`;
      if ('letterSpacing' in c) c.letterSpacing = (sz * 0.06) + 'px';
      c.lineWidth = sz * 0.05; c.strokeStyle = '#000'; c.strokeText('RANK UP  \u2022  ' + p.sub, 0, sz * 0.36);
      c.fillStyle = '#ffffff'; c.fillText('RANK UP  \u2022  ' + p.sub, 0, sz * 0.36);
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    }
  } else { // 'pts'
    c.globalAlpha = a;
    c.font = `${sz}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = sz * 0.16; c.strokeStyle = '#200006'; c.strokeText(p.text, 0, 0);
    c.shadowBlur = sz * 0.6; c.shadowColor = p.color;
    c.fillStyle = p.color; c.fillText(p.text, 0, 0);
    c.shadowBlur = 0;
    if (p.sub) { c.font = `700 ${sz * 0.42}px ${F_UI}`; c.fillStyle = '#ffffff'; c.fillText(p.sub, 0, sz * 0.55); }
  }
  c.restore();
}

function drawRings(c) {
  for (let i = FX.rings.length - 1; i >= 0; i--) {
    const r = FX.rings[i], t = (S.now - r.t0) / 0.7;
    if (t >= 1) { FX.rings.splice(i, 1); continue; }
    const e = 1 - Math.pow(1 - t, 3);
    c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = rgba(r.color, (1 - t) * 0.9); c.lineWidth = r.w * (1 - t * 0.7);
    c.beginPath(); c.arc(r.x, r.y, r.max * e, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = rgba('#ffffff', (1 - t) * 0.5); c.lineWidth = r.w * 0.3 * (1 - t);
    c.beginPath(); c.arc(r.x, r.y, r.max * e * 0.92, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
}

function drawPopups(c) {
  drawRings(c);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  for (const p of FX.pops) {
    if (p.look) { const t = 1 - p.life / p.max; drawFancyPopup(c, p, t, t > 0.7 ? (1 - t) / 0.3 : 1); continue; }
    const t = 1 - p.life / p.max;
    const punch = t < 0.15 ? 1.6 - t / 0.15 * 0.6 : 1;
    const a = t > 0.7 ? (1 - t) / 0.3 : 1;
    c.font = `${p.size * punch}px ${F_DISPLAY}`;
    c.lineJoin = 'round';
    c.lineWidth = p.size * 0.14; c.strokeStyle = rgba('#200006', a); c.strokeText(p.text, p.x, p.y);
    c.fillStyle = rgba(p.color, a); c.fillText(p.text, p.x, p.y);
    if (p.sub) { c.font = `600 ${p.size * 0.32}px ${F_UI}`; c.fillStyle = rgba('#ffffff', a); c.fillText(p.sub, p.x, p.y + p.size * 0.5); }
  }
}

const EMBERS = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), sp: 0.02 + Math.random() * 0.06, ph: Math.random() * 6.28, sz: 0.6 + Math.random() * 1.6 }));
let emberBoost = 1;
function updateEmbers(dt) {
  for (const e of EMBERS) {
    e.y -= e.sp * dt * emberBoost; e.ph += dt * 2;
    if (e.y < -0.02) { e.y = 1.02; e.x = Math.random(); }
  }
}
function drawEmbers(c) {
  const { W, H, u } = L, tfx = TABLES[SAVE.table] || TABLES.altar;
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const e of EMBERS) {
    const fl = 0.5 + 0.5 * Math.sin(e.ph * 1.7);
    const x = (e.x + 0.015 * Math.sin(e.ph)) * W, y = e.y * H;
    c.fillStyle = rgba(tfx.glow, 0.1 + 0.15 * fl); c.beginPath(); c.arc(x, y, e.sz * u * 3.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = rgba(tfx.core, 0.5 + 0.5 * fl); c.beginPath(); c.arc(x, y, e.sz * u, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// ================================================================== game flow
function startDealing() {
  const g = S.game;
  if (g && !S.win && !g.isWon && g.moves > 0) recordLoss(S.gameDiff);
  S.screen = 'dealing';
  S.dealingSince = S.now;
  S.dealer = new Dealer(S.diff);
  sfx('rank', 0.8);
}

function beginGame(deal) {
  const g = new Klondike(S.diff);
  g.deal(deal.order);
  S.game = g; S.gameDiff = S.diff; S.verified = deal.verified;
  recordPlayed(S.diff);
  S.elapsed = 0; S.timer = false;
  S.style.reset();
  S.auto = false; S.fail = null; S.win = null; S.hint = null; S.hints = 0; emberBoost = 1;
  S.lastDeal = deal;
  S.scoreShown = 0; S.scoreSeen = 0; S.scorePulse = 0;
  S.screen = 'playing';
  S.dealStart = S.now + 0.15;
  S.dealSeq.fill(-1);
  let k = 0;
  for (let row = 0; row < 7; row++) for (let col = row; col < 7; col++) S.dealSeq[g.tab[col][row]] = k++;
  S.dealEnd = S.dealStart + k * 0.045 + 0.35;
  S.dealTicks = 0;
  for (let col = 0; col < 7; col++) {
    const top = g.tab[col][g.tab[col].length - 1];
    S.flipStart[top] = S.dealStart + S.dealSeq[top] * 0.045 + 0.2; S.flipToUp[top] = true;
  }
  S.pos.clear();
  const sp = stockPos();
  for (const card of g.allCards()) S.pos.set(card, { x: sp.x, y: sp.y });
  syncFaceUp(false);
  if (S.diff.verified && !deal.verified) popup('UNVERIFIED DEAL', L.W / 2, L.H * 0.5, '#ffb040', 22 * L.u, 2.2, 'the solver ran out of time');
}

const busy = () => S.now < S.dealEnd || S.auto || !!S.win || !!S.fail;

function afterMove(from, to, r) {
  S.hint = null;
  const g = S.game, u = L.u;
  if (!S.timer) S.timer = true;
  // Style only for real progress: foundations, turned-up cards, and plays from the waste.
  // Shuffling a run between columns earns nothing (it would be free points forever).
  let base = 0;
  if (r.toFoundation) base = CFG.styleFoundation;
  else if (from === 'waste') base = CFG.styleMove;
  if (r.revealed) base += CFG.styleReveal;
  let rankUp = null;
  if (base > 0) rankUp = S.style.add(base);
  else if (from[0] === 'f') S.style.penalty(30);
  const combo = S.style.combo;
  // points: x2 per style rank (rank after this move's style, so ranking up pays off at once)
  const mult = S.style.mult, pts = g.scoreMove(to, r.cards, mult);
  if (pts > 0 && (r.toFoundation || mult >= 4)) {
    const tp = to[0] === 'f' ? foundationPos(+to[1]) : targetFor(to, g.pile(to).length - 1);
    popup('+' + fmtNum(pts), tp.x + L.cw / 2, tp.y + L.ch * 0.6, mult >= 4 ? STYLE_COLORS[S.style.rank] : PAL.goldLight,
      (20 + Math.min(6, S.style.rank) * 3) * u, 0.85, mult > 1 ? '\u00D7' + mult : null, 'pts', 'pts');
  }
  if (r.toFoundation) {
    const f = foundationPos(+to[1]);
    burst(f.x + L.cw / 2, f.y + L.ch / 2, 26, [PAL.gold, PAL.goldLight, '#ff7a1a'], 260, 1.8);
    sfx('found' + Math.min(Math.max(combo - 1, 0), 15), 0.9);
  } else sfx('place', 0.8);
  if (r.revealed) {
    const col = +from[1], idx = g.tab[col].length - 1;
    if (idx >= 0) { const p = tableauPos(col, idx); burst(p.x + L.cw / 2, p.y + L.ch / 2, 16, [PAL.crimson, '#ff4a4a', '#ffffff'], 200, 1.5); }
    sfx('flip', 0.7);
  }
  if (base > 0 && combo >= 3 && combo % 3 === 0) {
    const tier = Math.min(COMBO_NAMES.length - 1, combo / 3 - 1), cy = L.H * 0.7; // below the rank-up letter (0.42), so both fit
    popup('\u00D7' + combo + ' COMBO!', L.W / 2, cy, COMBO_COLORS[tier], (40 + tier * 5) * u, 1.15, COMBO_NAMES[tier], 'combo', 'combo');
    burst(L.W / 2, cy - 14 * u, 30 + tier * 12, ['#ffd84a', '#ff7a1a', PAL.crimson, '#ffffff'], 380 + tier * 60, 2, 300, 0.9);
    FX.shake = Math.max(FX.shake, 3 + tier * 1.5);
    if (tier >= 2) sfx('boom', 0.25 + 0.08 * tier);
  }
  if (rankUp !== null) {
    const ry = L.H * 0.42, rc = STYLE_COLORS[rankUp];
    popup(STYLE_LETTERS[rankUp], L.W / 2, ry, rc, (110 + rankUp * 6) * u, 1.4, STYLE_NAMES[rankUp], 'rank', 'rank');
    FX.rings.push({ x: L.W / 2, y: ry - 40 * u, t0: S.now, color: rc, max: 260 * u, w: 10 * u });
    burst(L.W / 2, ry - 40 * u, 70 + rankUp * 10, [rc, '#ffffff', PAL.gold], 650, 2.4, 250, 1.1);
    FX.flash = Math.max(FX.flash, 0.18 + rankUp * 0.03); FX.flashColor = rc;
    FX.shake = Math.max(FX.shake, 6 + rankUp * 2);
    sfx('rank', 0.9); buzz(30);
  } else buzz(8);

  if (g.isWon) { startWin(); return; }
  if (!S.auto && g.canAutoComplete()) {
    S.auto = true; S.autoT = 0.35;
    popup('CURTAIN CALL!', L.W / 2, L.H * 0.45, '#ff5a3a', 40 * u, 1.4);
    sfx('rank', 1);
  }
  checkFail();
}

// ---- dead end (no progress possible)
function checkFail() {
  const g = S.game;
  if (g && !g.isWon && !S.auto && !S.fail && !g.hasProgressMove()) {
    const secs = Math.floor(S.elapsed), pen = secs * CFG.scoreTimePenalty;
    S.fail = { start: S.now, sounded: false, cardPts: g.score, secs, timePen: pen, final: g.score - pen, counted: false };
    S.fail.board = recordScore({ score: S.fail.final, grade: 'F', diff: S.gameDiff.id, secs });
    S.timer = false;
  }
}
// leaving a dead end: it counts as a loss (breaks the streak) unless you undo
function failExit(then) {
  if (S.fail) recordLoss(S.gameDiff);
  S.fail = null;
  then();
}
function failUndo() {
  if (S.fail && S.fail.board) removeScore(S.fail.board.id); // you're still playing, so it doesn't count
  S.fail = null; S.timer = true;
  undo();
}
function retryDeal() {
  failExit(() => { const d = S.lastDeal; sfx('rank', 0.8); beginGame(d); });
}

function tapStock() {
  const g = S.game;
  const r = g.drawFromStock();
  S.hint = null;
  if (r === 'drew') { sfx('flip', 0.8); S.timer = true; }
  else if (r === 'recycled') { sfx('rank', 0.5); const sp = stockPos(); burst(sp.x + L.cw / 2, sp.y + L.ch / 2, 14, [PAL.crimson, PAL.gold], 160, 1.4, 0); }
  else { sfx('bad', 0.6); return; }
  buzz(6);
  checkFail();
}

function undo() {
  const g = S.game;
  if (!g || busy()) return;
  if (g.undo()) {
    S.hint = null;
    S.style.penalty(CFG.styleUndo);
    sfx('flip', 0.6);
    popup('LAME', L.W * 0.3, L.hudTop + 80 * L.u, '#8a8a96', 22 * L.u, 0.7);
  } else sfx('bad', 0.5);
}

function toTitle() {
  if (S.win) endWinShow();
  if (S.fail) failExit(() => { S.game = null; });
  S.auto = false;
  S.screen = 'title';
}

// ================================================================== positions
const stockPos = () => ({ x: L.colX[0], y: L.topY });
const foundationPos = i => ({ x: L.colX[3 + i], y: L.topY });

function computeSteps() {
  const g = S.game;
  if (!g) return;
  for (let c = 0; c < 7; c++) {
    const down = g.down[c], up = Math.max(0, g.tab[c].length - down - 1);
    let ds = L.ch * 0.13, us = L.ch * 0.28;
    const need = down * ds + up * us, avail = L.bottom - L.tabY - L.ch;
    if (need > avail && need > 0) { const k = avail / need; ds *= k; us *= k; }
    L.downStep[c] = ds; L.upStep[c] = us;
  }
}

function tableauPos(col, idx) {
  const down = S.game.down[col];
  const y = idx < down ? L.tabY + idx * L.downStep[col] : L.tabY + down * L.downStep[col] + (idx - down) * L.upStep[col];
  return { x: L.colX[col], y };
}

function targetFor(ref, idx) {
  const g = S.game, u = L.u;
  if (ref === 'stock') { const d = Math.min(Math.floor(idx / 8), 2); return { x: L.colX[0] - d * u, y: L.topY - d * u }; }
  if (ref === 'waste') {
    const n = g.waste.length, fan = Math.min(n, g.rules.draw === 3 ? 3 : 2);
    return { x: L.colX[1] + Math.max(0, idx - (n - fan)) * L.cw * 0.3, y: L.topY };
  }
  if (ref[0] === 'f') return foundationPos(+ref[1]);
  return tableauPos(+ref[1], idx);
}

function forEachCard(g, fn) {
  g.stock.forEach((c, i) => fn('stock', i, c));
  g.waste.forEach((c, i) => fn('waste', i, c));
  for (let s = 0; s < 4; s++) g.found[s].forEach((c, i) => fn('f' + s, i, c));
  for (let t = 0; t < 7; t++) g.tab[t].forEach((c, i) => fn('t' + t, i, c));
}

function snapCards() {
  if (!S.game) return;
  computeSteps();
  forEachCard(S.game, (ref, i, card) => S.pos.set(card, targetFor(ref, i)));
}

function syncFaceUp(animate) {
  const g = S.game;
  if (!g) return;
  forEachCard(g, (ref, i, card) => {
    const up = g.isFaceUp(ref, i);
    if (up !== S.faceUp[card]) {
      if (animate) { S.flipStart[card] = S.now; S.flipToUp[card] = up; }
      S.faceUp[card] = up;
    }
  });
}

// ================================================================== update
function update(dt) {
  S.now += dt;
  updateFx(dt);
  updateEmbers(dt);
  S.style.update(S.screen === 'playing' && !S.win ? dt : 0);
  if (S.screen === 'dealing' && S.dealer) {
    const d = S.dealer.step(8);
    if (d && S.now - S.dealingSince > 0.9) { S.dealer = null; beginGame(d); }
  }
  if (S.screen === 'records') updateRecords(dt);
  if (S.screen === 'splash' && S.splashOut && S.now - S.splashOut > 0.55) { S.screen = 'title'; S.titleIn = S.now; }
  if (typeof fireAmbience === 'function') fireAmbience(S.screen === 'splash' || !!MENU_SCREENS[S.screen]);
  if (S.screen !== 'playing' || !S.game) return;
  const g = S.game;
  if (S.timer && !S.win) S.elapsed += dt;

  if (S.auto) {
    if (S.style.maxRank === null) S.style.maxRank = Math.min(6, S.style.rank + 1); // the auto finish can only climb one rank
    S.autoT -= dt;
    if (S.autoT <= 0) {
      S.autoT = 0.075;
      const m = g.nextFoundationMove();
      if (!m) S.auto = false;
      else {
        const to = 'f' + suitOf(g.pile(m[0])[m[1]]);
        const r = g.move(m[0], m[1], to);
        if (r) { S.auto = !g.isWon; afterMove(m[0], to, r); } else S.auto = false;
      }
    }
  }

  if (S.now >= S.dealStart && S.now < S.dealEnd) {
    const k = Math.floor((S.now - S.dealStart) / 0.045);
    while (S.dealTicks <= k && S.dealTicks < 28) { if (S.dealTicks % 2 === 0) sfx('deal', 0.6); S.dealTicks++; }
  }

  syncFaceUp(S.now >= S.dealEnd);
  computeSteps();
  const k = 1 - Math.exp(-dt * 18);
  const sp = stockPos();
  const drag = S.drag && S.drag.moved ? S.drag : null;
  forEachCard(g, (ref, idx, card) => {
    let tx, ty;
    const di = drag ? drag.cards.indexOf(card) : -1;
    if (di >= 0) { tx = S.touch.x - drag.dx; ty = S.touch.y - drag.dy + di * L.ch * 0.28; }
    else if (S.dealSeq[card] >= 0 && S.now < S.dealStart + S.dealSeq[card] * 0.045) { tx = sp.x; ty = sp.y; }
    else { const t = targetFor(ref, idx); tx = t.x; ty = t.y; }
    const w = S.wiggle.get(card);
    if (w !== undefined) tx += Math.sin((S.now - w) * 40) * 6 * L.u * Math.max(0, 1 - (S.now - w) / 0.35);
    let p = S.pos.get(card);
    if (!p) { p = { x: tx, y: ty }; S.pos.set(card, p); }
    if (di >= 0) { p.x = tx; p.y = ty; } else { p.x += (tx - p.x) * k; p.y += (ty - p.y) * k; }
  });
  for (const [card, t] of S.wiggle) if (S.now - t > 0.4) S.wiggle.delete(card);
  if (S.win) S.win.update(dt);
  if (S.fail) updateFail(dt);
  if (S.hint && S.now - S.hint.start > 4) S.hint = null;
  // the score counter rolls up towards the real score and pulses when points land
  if (g.score > S.scoreSeen) S.scorePulse = 1;
  S.scoreSeen = g.score;
  if (S.scoreShown < g.score) S.scoreShown = Math.min(g.score, S.scoreShown + Math.max(1, (g.score - S.scoreShown) * Math.min(1, dt * 7)));
  else S.scoreShown = g.score; // undo: snap down
  S.scorePulse = Math.max(0, S.scorePulse - dt * 2.5);
}

// ================================================================== PC menus: centre column + wall of fire
// Menu screens (title, Hall of Infamy, name entry, Record Vault) are drawn in a phone-width column in the
// middle of the window, framed in gold, with flames rising up both sides of it.
function menuColumn() {
  const w = Math.min(L.W, Math.round(MENU_COL * L.u));
  return { x0: Math.round((L.W - w) / 2), w };
}

// Runs fn with the canvas shifted into the column and L.W set to the column's width, so the menu code
// draws exactly as it would on a phone; tap areas added meanwhile are shifted back to window coordinates.
function inMenuColumn(c, fn) {
  const m = menuColumn(), W0 = L.W, n = S.buttons.length;
  if (c) { c.save(); c.translate(m.x0, 0); c.beginPath(); c.rect(0, 0, m.w, L.H); c.clip(); } // the column edge acts like a phone's screen edge
  L.W = m.w; L.offX = m.x0;
  try { fn(); } finally {
    L.W = W0; L.offX = 0;
    if (c) c.restore();
  }
  for (let i = n; i < S.buttons.length; i++) { const r = S.buttons[i].r; S.buttons[i].r = [r[0] + m.x0, r[1], r[2], r[3]]; }
}

const FIRE = { sprites: null, sparks: [], last: 0, flare: 0 }; // flare: 1 = fire roars up (press Enter), fades back

// three soft flame shapes (outer red, orange, yellow core), drawn once and stretched every frame
function fireSprites() {
  if (FIRE.sprites) return FIRE.sprites;
  const make = (stops, blur) => {
    const w = 128, h = 320, cv2 = canvas(w, h), c = cv2.getContext('2d');
    if ('filter' in c) c.filter = `blur(${blur}px)`;
    c.beginPath();
    c.moveTo(w / 2, 14);
    c.bezierCurveTo(w * 0.62, h * 0.32, w * 0.9, h * 0.55, w * 0.86, h * 0.76);
    c.bezierCurveTo(w * 0.82, h * 0.94, w * 0.62, h - 10, w / 2, h - 10);
    c.bezierCurveTo(w * 0.38, h - 10, w * 0.18, h * 0.94, w * 0.14, h * 0.76);
    c.bezierCurveTo(w * 0.1, h * 0.55, w * 0.38, h * 0.32, w / 2, 14);
    const g = c.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    c.fillStyle = g; c.fill();
    return cv2;
  };
  FIRE.sprites = [
    make([[0, 'rgba(120,0,10,0)'], [0.35, 'rgba(170,10,20,0.55)'], [0.75, 'rgba(220,40,20,0.85)'], [1, 'rgba(255,80,20,0.9)']], 10),
    make([[0, 'rgba(255,90,0,0)'], [0.4, 'rgba(255,110,10,0.6)'], [1, 'rgba(255,170,40,0.95)']], 7),
    make([[0, 'rgba(255,230,120,0)'], [0.45, 'rgba(255,220,110,0.7)'], [1, 'rgba(255,250,210,1)']], 5),
  ];
  return FIRE.sprites;
}

function drawMenuFire(c, m = menuColumn(), pillar = true, floor = false) {
  const u = L.u, W = L.W, H = L.H, t = S.now;
  const dt = clamp(t - FIRE.last, 0, 0.05); FIRE.last = t;
  FIRE.flare = Math.max(0, FIRE.flare - dt * 0.55);
  const roar = 1 + 0.7 * FIRE.flare * FIRE.flare;
  const side = m.x0; // width of the space beside the column
  const spr = fireSprites();
  // floor glow: the room is lit from below
  const fg = c.createLinearGradient(0, H, 0, H * 0.35);
  fg.addColorStop(0, 'rgba(255,90,20,0.38)'); fg.addColorStop(0.4, 'rgba(180,20,20,0.16)'); fg.addColorStop(1, 'rgba(120,0,10,0)');
  c.fillStyle = fg; c.fillRect(0, H * 0.35, W, H * 0.65);
  drawEmbers(c);
  if (side > 4) {
    // flame tongues: tallest licking up the column, shrinking away from it; a dim back row for depth and a
    // bright front row, every tongue with its own height, spacing, flicker and sway
    const step = 34 * u, n = Math.ceil((side + step) / step);
    const hash = k => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const row of [0, 1]) { // 0 = back row, 1 = front row
      for (const dir of [-1, 1]) {
        const edge = dir < 0 ? m.x0 : m.x0 + m.w;
        for (let i = n - 1; i >= 0; i--) {
          const seed = i * 7.31 + (dir > 0 ? 3.7 : 0) + row * 19.3;
          const d = (i + (row ? 0.15 : 0.65) + (hash(seed) - 0.5) * 0.5) * step, x = edge + dir * d;
          const fall = 0.16 + 0.84 * Math.exp(-d / Math.max(1, side * 0.32));
          const flick = 0.78 + 0.14 * Math.sin(t * (4.6 + hash(seed + 1) * 3) + seed) + 0.08 * Math.sin(t * 12.3 + seed * 2.1);
          const h = H * (row ? 0.62 : 0.86) * fall * (0.6 + 0.4 * hash(seed + 2)) * flick * roar;
          const w = (row ? 60 : 84) * u * (0.7 + 0.3 * fall + 0.25 * hash(seed + 3));
          const sway = 0.18 * Math.sin(t * (1.6 + hash(seed + 4)) + seed) + 0.07 * Math.sin(t * 4.3 + seed * 1.3) - dir * 0.06 * fall;
          c.setTransform(1, 0, sway, 1, x, H + 10 * u);
          for (let k = row ? 0 : 0; k < (row ? 3 : 2); k++) {
            const sh = h * [1, 0.7, 0.4][k], sw = w * [1, 0.7, 0.45][k];
            c.globalAlpha = row ? [0.5, 0.5, 0.6][k] : [0.32, 0.22][k];
            c.drawImage(spr[k], -sw / 2, -sh, sw, sh);
          }
        }
      }
    }
    if (floor) { // a low bed of flames right across the bottom (the splash screen)
      const fs = 40 * u, fn = Math.ceil(W / fs) + 1;
      for (let i = 0; i < fn; i++) {
        const seed = i * 3.17 + 91, x = (i + (hash(seed) - 0.5) * 0.6) * fs;
        const flick = 0.75 + 0.18 * Math.sin(t * (5 + hash(seed + 1) * 3) + seed) + 0.07 * Math.sin(t * 13.1 + seed);
        const h = H * 0.2 * (0.55 + 0.45 * hash(seed + 2)) * flick * roar, w = 70 * u * (0.8 + 0.4 * hash(seed + 3));
        c.setTransform(1, 0, 0.14 * Math.sin(t * 1.7 + seed), 1, x, H + 10 * u);
        for (let k = 0; k < 3; k++) {
          const sh = h * [1, 0.7, 0.4][k], sw = w * [1, 0.7, 0.45][k];
          c.globalAlpha = [0.45, 0.45, 0.5][k];
          c.drawImage(spr[k], -sw / 2, -sh, sw, sh);
        }
      }
    }
    c.restore();
    // sparks flying up out of the fire
    for (let k = 0, n2 = Math.random() < dt * 60 * (1 + 6 * FIRE.flare) ? 1 + Math.floor(4 * FIRE.flare) : 0; k < n2; k++) {
      const dir = Math.random() < 0.5 ? -1 : 1, d = Math.pow(Math.random(), 1.8) * side;
      FIRE.sparks.push({ x: (dir < 0 ? m.x0 : m.x0 + m.w) + dir * d, y: H * rand(0.55, 1), vx: rand(-30, 30) * u, vy: -rand(90, 260) * u,
        life: rand(1, 2.4), age: 0, r: rand(0.8, 2.2) * u, ph: rand(0, 6) });
    }
  }
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = FIRE.sparks.length - 1; i >= 0; i--) {
    const p = FIRE.sparks[i];
    p.age += dt; p.x += (p.vx + Math.sin(t * 3 + p.ph) * 40 * u) * dt; p.y += p.vy * dt;
    if (p.age > p.life || p.y < -10) { FIRE.sparks.splice(i, 1); continue; }
    const a = 1 - p.age / p.life;
    c.fillStyle = `rgba(255,${Math.round(140 + 100 * a)},${Math.round(60 * a)},${a})`;
    c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
  }
  c.restore();
  if (side <= 4 || !pillar) return;
  // the column: a dark pillar with gold edges and a crimson heat glow on its sides
  const x0 = m.x0, x1 = m.x0 + m.w;
  c.fillStyle = 'rgba(8,2,4,0.8)'; c.fillRect(x0, 0, m.w, H);
  const inner = 26 * u;
  for (const [ex, dir] of [[x0, 1], [x1, -1]]) {
    const g = c.createLinearGradient(ex, 0, ex + dir * inner, 0);
    g.addColorStop(0, 'rgba(200,16,46,0.28)'); g.addColorStop(1, 'rgba(200,16,46,0)');
    c.fillStyle = g; c.fillRect(Math.min(ex, ex + dir * inner), 0, inner, H);
    const lg = c.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, 'rgba(232,184,80,0.15)'); lg.addColorStop(0.5, 'rgba(232,184,80,0.7)'); lg.addColorStop(1, 'rgba(255,200,90,1)');
    c.fillStyle = lg;
    c.fillRect(ex - (dir > 0 ? 2 * u : 0), 0, 2 * u, H);
    c.fillStyle = 'rgba(255,241,176,0.35)';
    c.fillRect(ex + dir * 5 * u - (dir > 0 ? 0 : 0.8 * u), 0, 0.8 * u, H);
  }
}

// ================================================================== PC: splash ("press Enter"), gear, settings
// the HELLFIRE / KLONDIKE logo, baseline of HELLFIRE at `by`, `s` = size of one design unit
function drawLogo(c, cx, by, s, slashW) {
  const flicker = 0.85 + 0.15 * Math.sin(S.now * 7) * Math.sin(S.now * 13);
  c.textAlign = 'center';
  c.font = `${64 * s}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = 7 * s; c.strokeStyle = '#2a0006';
  c.strokeText('HELLFIRE', cx, by);
  c.shadowBlur = 22 * s * flicker; c.shadowColor = '#ff2a10';
  c.fillStyle = fireGrad(c, by - 50 * s, by + 2 * s);
  c.fillText('HELLFIRE', cx, by);
  c.shadowBlur = 0;
  c.font = `700 ${17 * s}px ${F_SERIF}`;
  if ('letterSpacing' in c) c.letterSpacing = (10 * s) + 'px';
  c.fillStyle = goldGrad(c, by + 12 * s, by + 28 * s);
  c.fillText('KLONDIKE', cx + 5 * s, by + 27 * s);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.fillStyle = PAL.crimson;
  c.beginPath(); c.moveTo(cx - slashW * 0.32, by + 37 * s); c.lineTo(cx + slashW * 0.34, by + 34 * s); c.lineTo(cx + slashW * 0.32, by + 38 * s); c.closePath(); c.fill();
}

// The first screen: the room, a wall of fire either side of a huge logo, "PRESS ENTER TO PLAY".
function drawSplash(c) {
  const u = L.u, W = L.W, H = L.H, t = S.now;
  const out = S.splashOut ? clamp((t - S.splashOut) / 0.55, 0, 1) : 0;
  const s = u * 2.1, cy = H * 0.44;
  const gap = Math.min(W * 0.6, 330 * s); // the flames rise either side of the logo
  c.save();
  if (FX.shake > 0.05) c.translate((Math.random() - 0.5) * FX.shake * 2 * u, (Math.random() - 0.5) * FX.shake * 2 * u);
  drawMenuFire(c, { x0: Math.round((W - gap) / 2), w: Math.round(gap) }, false, true);
  const vg = c.createRadialGradient(W / 2, cy, 0, W / 2, cy, gap * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = vg; c.fillRect(0, 0, W, H);
  // logo: fades and settles in, then rushes at you when you press Enter
  const k = clamp((t - 0.15) / 1.1, 0, 1), ease = 1 - Math.pow(1 - k, 3);
  const zoom = (1.12 - 0.12 * ease) * (1 + 0.6 * out * out);
  c.save();
  c.globalAlpha = ease * (1 - out);
  c.translate(W / 2, cy); c.scale(zoom, zoom); c.translate(-W / 2, -cy);
  drawLogo(c, W / 2, cy + 6 * s, s, 300 * s);
  c.restore();
  if (!S.splashOut && t > 1.0) {
    const a = clamp((t - 1.0) / 0.5, 0, 1) * (0.55 + 0.45 * Math.sin(t * 4));
    c.textAlign = 'center';
    c.font = `${24 * u}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = 4 * u; c.strokeStyle = rgba('#000000', a);
    if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
    c.strokeText('PRESS ENTER TO PLAY', W / 2, cy + 120 * u);
    c.fillStyle = rgba(PAL.goldLight, a); c.fillText('PRESS ENTER TO PLAY', W / 2, cy + 120 * u);
    c.font = `500 ${11 * u}px ${F_UI}`; c.fillStyle = rgba('#ffffff', a * 0.55);
    c.fillText('OR CLICK ANYWHERE', W / 2, cy + 142 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  drawParticles(c);
  c.restore();
  drawPopups(c);
}

// Enter (or a click) on the splash: whoosh-BOOM, the fire roars up, sparks everywhere, into the main menu
function splashGo() {
  if (S.splashOut || S.screen !== 'splash') return;
  audioUnlock();
  S.splashOut = S.now;
  sfx('ignite', 0.9);
  if (typeof musicDuck === 'function') musicDuck(1.4);
  FIRE.flare = 1; FX.flash = 0.8; FX.flashColor = '#ffb040'; FX.shake = 12;
  burst(L.W / 2, L.H * 0.44, 140, [PAL.gold, PAL.goldLight, '#ff6a1a', PAL.crimson, '#ffffff'], 1100, 2.6, 380, 1.4);
}

// gear in the bottom-right corner of the main menu: opens SETTINGS
function drawGear(c, cx, cy, r, rot, col) {
  c.save(); c.translate(cx, cy); c.rotate(rot);
  c.beginPath();
  const teeth = 8;
  for (let i = 0; i < teeth * 2; i++) {
    const a = i * Math.PI / teeth, rr = i % 2 ? r * 0.76 : r;
    c.lineTo(Math.cos(a - 0.17) * rr, Math.sin(a - 0.17) * rr); c.lineTo(Math.cos(a + 0.17) * rr, Math.sin(a + 0.17) * rr);
  }
  c.closePath();
  c.moveTo(r * 0.34, 0); c.arc(0, 0, r * 0.34, 0, Math.PI * 2, true);
  c.fillStyle = col; c.fill('evenodd');
  c.restore();
}
function drawGearButton(c) {
  const u = L.u, r = 20 * u, cx = L.W - 44 * u, cy = L.H - L.safeBottom - 44 * u, R = r + 8 * u;
  const rect = [cx - R, cy - R, R * 2, R * 2];
  const hov = S.mouse.on && inRect(rect, S.mouse.x, S.mouse.y);
  S.gearSpin = (S.gearSpin || 0) + (hov ? 0.05 : 0.004);
  c.save();
  if (hov) { c.shadowBlur = 18 * u; c.shadowColor = '#ffb020'; }
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2);
  c.fillStyle = S.pressed === 'settings' ? '#4a0010' : 'rgba(10,3,5,0.85)'; c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = hov ? PAL.goldLight : 'rgba(232,184,80,0.65)'; c.lineWidth = 1.6 * u; c.stroke();
  c.restore();
  drawGear(c, cx, cy, r * 0.82, S.gearSpin, hov ? PAL.goldLight : PAL.gold);
  S.buttons.push({ id: 'settings', r: rect, fn: openSettings });
}

// desktop app only: QUIT in the bottom-left corner of the main menu (fullscreen has no close button)
function drawQuitButton(c) {
  const u = L.u;
  button(c, 'quit', [16 * u, L.H - L.safeBottom - 60 * u, 96 * u, 34 * u], 'QUIT', 14 * u, {}, () => { sfx('flip'); DESKTOP.quit(); });
}

// Library artwork for Add to Steam, drawn by the game itself: portrait and wide capsules, the big hero banner,
// a transparent logo and an icon. Returned as PNG data URLs for the desktop app to save into Steam's folder.
function steamArtwork() {
  const make = (w, h, fn) => { const cv2 = canvas(w, h); fn(cv2.getContext('2d'), w, h); return cv2.toDataURL('image/png'); };
  const spr = fireSprites();
  const fire = (c, w, h, height) => {
    c.save(); c.globalCompositeOperation = 'lighter';
    const n = Math.ceil(w / (h * 0.07)) + 1;
    for (let i = 0; i < n; i++) {
      const x = i * w / (n - 1), edge = Math.abs(x / w - 0.5) * 2;
      const fh = h * height * (0.55 + 0.45 * edge) * (0.7 + 0.3 * Math.abs(Math.sin(i * 2.7))), fw = h * 0.16;
      c.setTransform(1, 0, 0.12 * Math.sin(i * 1.9), 1, x, h);
      for (let k = 0; k < 3; k++) { c.globalAlpha = [0.55, 0.5, 0.55][k]; const m = [1, 0.7, 0.42][k]; c.drawImage(spr[k], -fw * m / 2, -fh * m, fw * m, fh * m); }
    }
    c.restore();
  };
  const room = (c, w, h) => {
    drawTable(c, 'altar', w, h, Math.min(w / 360, h / 740) * 1.4);
    const vg = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.65)');
    c.fillStyle = vg; c.fillRect(0, 0, w, h);
  };
  const aces = (c, cx, cy, ch, spread) => { // the four aces fanned out
    const cw = ch / 1.42;
    [0, 13, 26, 39].forEach((card, i) => {
      c.save(); c.translate(cx, cy + ch * 0.5); c.rotate((i - 1.5) * spread);
      c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = ch * 0.08;
      c.drawImage(renderFace(card, Math.round(cw), Math.round(ch), cw * 0.09), -cw / 2, -ch * 1.05, cw, ch); // drawn sharp at this size
      c.restore();
    });
  };
  return {
    portrait: make(600, 900, (c, w, h) => { room(c, w, h); fire(c, w, h, 0.42); aces(c, w / 2, h * 0.47, h * 0.3, 0.2); drawLogo(c, w / 2, h * 0.22, w / 340, w * 0.95); }),
    header: make(920, 430, (c, w, h) => { room(c, w, h); fire(c, w, h, 0.55); aces(c, w * 0.8, h * 0.42, h * 0.5, 0.18); drawLogo(c, w * 0.36, h * 0.52, w / 560, w * 0.6); }),
    hero: make(1920, 620, (c, w, h) => { room(c, w, h); fire(c, w, h, 0.7); aces(c, w * 0.78, h * 0.38, h * 0.55, 0.18); }),
    logo: make(1280, 480, (c, w, h) => drawLogo(c, w / 2, h * 0.62, w / 340, w * 0.95)),
    icon: make(256, 256, (c, w, h) => {
      c.fillStyle = '#1a0206'; c.fillRect(0, 0, w, h); fire(c, w, h, 0.8);
      c.save(); c.translate(w / 2, h * 0.55); c.rotate(-0.12); const ch = h * 0.72, cw = ch / 1.42;
      c.shadowColor = '#000'; c.shadowBlur = 16; c.drawImage(renderFace(0, Math.round(cw), Math.round(ch), cw * 0.09), -cw / 2, -ch / 2, cw, ch); c.restore();
    }),
  };
}

function openSettings() { S.screen = 'settings'; S.setMsg = null; sfx('flip'); }
function closeSettings() { S.screen = 'title'; sfx('flip'); }
function isFullscreen() {
  if (DESKTOP && DESKTOP.isFullscreen) return !!DESKTOP.isFullscreen();
  return typeof document !== 'undefined' && !!document.fullscreenElement;
}
function setFullscreen(on) {
  SAVE.fullscreen = on; saveNow(); sfx('flip');
  if (DESKTOP && DESKTOP.setFullscreen) { DESKTOP.setFullscreen(on); return; }
  const blocked = () => { S.setMsg = 'THE BROWSER BLOCKED FULLSCREEN HERE  •  TRY F11'; };
  try {
    const de = document.documentElement;
    const pr = on ? (de.requestFullscreen ? de.requestFullscreen() : (blocked(), null)) : (document.fullscreenElement ? document.exitFullscreen() : null);
    if (pr && pr.catch) pr.catch(blocked);
  } catch (e) { blocked(); }
}
function setResolution(i) {
  SAVE.res = RESOLUTIONS[clamp(i, 0, RESOLUTIONS.length - 1)].slice(); saveNow(); sfx('flip');
  if (DESKTOP && DESKTOP.setWindowSize && !isFullscreen()) DESKTOP.setWindowSize(SAVE.res[0], SAVE.res[1]);
}
function addToSteam() {
  if (!DESKTOP || !DESKTOP.addToSteam) { S.setMsg = 'WORKS IN THE DESKTOP APP  •  COMING WITH THE APP STEP'; sfx('bad', 0.4); return; }
  S.setMsg = 'ADDING TO STEAM…';
  let art = null;
  try { art = steamArtwork(); } catch (e) { art = {}; }
  Promise.resolve(DESKTOP.addToSteam(art)).then(r => {
    S.setMsg = (r && r.message) || (r && r.ok ? 'ADDED! RESTART STEAM TO SEE IT' : 'COULD NOT ADD TO STEAM');
    if (r && r.ok) { sfx('unlock', 0.7); burst(L.W / 2, L.H * 0.6, 60, [PAL.gold, PAL.goldLight, '#ffffff'], 500, 2, 300, 1); }
  }).catch(e => { S.setMsg = 'COULD NOT ADD TO STEAM: ' + String(e && e.message || e).toUpperCase().slice(0, 40); });
}

// a volume slider: name on the left, a gold-filled track, a knob you drag, the percentage on the right
function slider(c, id, name, y, v, set, done) {
  const u = L.u, W = L.W, x0 = 88 * u, w = W - 88 * u - 64 * u;
  const hot = S.slide === id || (S.mouse.on && inRect([x0 + L.offX - 10 * u, y - 16 * u, w + 20 * u, 32 * u], S.mouse.x, S.mouse.y));
  c.textAlign = 'left'; c.font = `600 ${14 * u}px ${F_UI}`; c.fillStyle = PAL.gold;
  c.fillText(name, 20 * u, y + 5 * u);
  rrect(c, x0, y - 4 * u, w, 8 * u, 4 * u); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fill();
  c.strokeStyle = 'rgba(232,184,80,0.4)'; c.lineWidth = u; c.stroke();
  if (v > 0) { rrect(c, x0, y - 4 * u, Math.max(8 * u, w * v), 8 * u, 4 * u); c.fillStyle = lin(c, x0, 0, x0 + w, 0, ['#6a0010', PAL.crimson, PAL.gold]); c.fill(); }
  const kx = x0 + w * v;
  c.save();
  if (hot) { c.shadowBlur = 14 * u; c.shadowColor = '#ffb020'; }
  c.beginPath(); c.arc(kx, y, (hot ? 11 : 9.5) * u, 0, Math.PI * 2);
  c.fillStyle = goldGrad(c, y - 10 * u, y + 10 * u); c.fill();
  c.restore();
  c.strokeStyle = '#2a0006'; c.lineWidth = 1.5 * u; c.stroke();
  c.textAlign = 'right'; c.font = `600 ${14 * u}px ${F_UI}`; c.fillStyle = v > 0 ? '#ffffff' : 'rgba(255,255,255,0.4)';
  c.fillText(v > 0 ? Math.round(v * 100) + '%' : 'OFF', W - 18 * u, y + 5 * u);
  S.sliders.push({ id, r: [x0 + L.offX, y - 16 * u, w, 32 * u], set, done });
}

function drawSettings(c) {
  const u = L.u, W = L.W;
  const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2) + L.safeTop;
  const Y = v => oy + v * u;
  button(c, 'setBack', [8 * u, Y(10), 76 * u, 30 * u], '◀ BACK', 12 * u, {}, closeSettings);
  fancyText(c, 'SETTINGS', W / 2 + 30 * u, Y(36), 26 * u, PAL.crimson);

  // display: windowed / fullscreen
  const full = isFullscreen();
  label(c, 'DISPLAY', Y(92));
  const bw = (W - 36 * u - 10 * u) / 2;
  button(c, 'dispWin', [18 * u, Y(102), bw, 44 * u], 'WINDOWED', 16 * u, { hot: !full }, () => setFullscreen(false));
  button(c, 'dispFull', [18 * u + bw + 10 * u, Y(102), bw, 44 * u], 'FULLSCREEN', 16 * u, { hot: full }, () => setFullscreen(true));

  // resolution (window size): only the desktop app can size its window
  label(c, 'RESOLUTION', Y(180));
  const ri = Math.max(0, RESOLUTIONS.findIndex(r => r[0] === SAVE.res[0] && r[1] === SAVE.res[1]));
  const canRes = !!(DESKTOP && DESKTOP.setWindowSize) && !full;
  button(c, 'resL', [18 * u, Y(190), 44 * u, 40 * u], '◀', 14 * u, { enabled: canRes && ri > 0 }, () => setResolution(ri - 1));
  button(c, 'resR', [W - 62 * u, Y(190), 44 * u, 40 * u], '▶', 14 * u, { enabled: canRes && ri < RESOLUTIONS.length - 1 }, () => setResolution(ri + 1));
  const res = canRes ? SAVE.res : [Math.round(window.innerWidth), Math.round(window.innerHeight)];
  c.textAlign = 'center'; c.font = `${22 * u}px ${F_DISPLAY}`; c.fillStyle = canRes ? '#ffffff' : 'rgba(255,255,255,0.45)';
  c.fillText(`${res[0]} × ${res[1]}`, W / 2, Y(218));
  c.font = `500 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillText(!DESKTOP ? 'IN A BROWSER THE GAME FILLS THE WINDOW  •  SIZES IN THE DESKTOP APP'
    : full ? "FULLSCREEN USES YOUR SCREEN'S OWN RESOLUTION" : 'SIZE OF THE GAME WINDOW', W / 2, Y(244));

  // audio
  label(c, 'AUDIO', Y(282));
  slider(c, 'musicVol', 'MUSIC', Y(312), SAVE.music ? SAVE.musicVol : 0,
    v => { SAVE.musicVol = v; SAVE.music = v > 0; musicApplyVolume(); }, () => saveNow());
  slider(c, 'sfxVol', 'SFX', Y(356), SAVE.sound ? SAVE.sfxVol : 0,
    v => { SAVE.sfxVol = v; SAVE.sound = v > 0; }, () => { saveNow(); sfx('place', 1); });

  // steam
  label(c, 'STEAM', Y(416));
  button(c, 'steam', [36 * u, Y(428), W - 72 * u, 54 * u], 'ADD TO STEAM', 24 * u, { hot: true }, addToSteam);
  c.textAlign = 'center'; c.font = `500 ${10.5 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fillText('PUTS HELLFIRE KLONDIKE IN YOUR STEAM LIBRARY WITH ITS OWN ARTWORK', W / 2, Y(504));
  c.fillText('CLOSE STEAM FIRST  •  OPEN IT AGAIN TO SEE THE GAME', W / 2, Y(519));
  if (S.setMsg) {
    c.font = `600 ${12 * u}px ${F_UI}`; c.fillStyle = rgba(PAL.goldLight, 0.7 + 0.3 * Math.sin(S.now * 6));
    c.fillText(S.setMsg, W / 2, Y(556));
  }
  c.font = `500 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.45)';
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText('ESC  •  BACK', W / 2, Y(700));
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  drawPopups(c);
}

// ================================================================== drawing
function draw() {
  const c = ctx;
  S.buttons = []; S.sliders = [];
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (BG) c.drawImage(BG, 0, 0); else { c.fillStyle = PAL.night; c.fillRect(0, 0, L.W, L.H); }
  if (S.screen === 'splash') drawSplash(c);
  else if (MENU_SCREENS[S.screen]) {
    drawMenuFire(c);
    inMenuColumn(c, () => {
      if (S.screen === 'title') drawTitle(c);
      else if (S.screen === 'board') drawBoard(c);
      else if (S.screen === 'name') drawNameEntry(c);
      else if (S.screen === 'settings') drawSettings(c);
      else drawRecords(c);
      // the menu column rises out of the flash after pressing Enter on the splash
      const k = clamp((S.now - S.titleIn) / 0.6, 0, 1);
      if (k < 1) { c.fillStyle = rgba('#0a0507', (1 - k) * (1 - k)); c.fillRect(0, 0, L.W, L.H); }
    });
    if (S.screen === 'title') { drawGearButton(c); if (DESKTOP && DESKTOP.quit) drawQuitButton(c); }
  } else {
    drawEmbers(c);
    if (S.screen === 'dealing') drawDealing(c);
    else drawGame(c);
  }
  if (FX.flash > 0) { c.fillStyle = rgba(FX.flashColor, Math.min(1, FX.flash)); c.fillRect(0, 0, L.W, L.H); }
  updateCursor();
}

// mouse pointer: a hand over anything clickable, a closed hand while dragging cards
function updateCursor() {
  const M = S.mouse;
  let cur = 'default';
  if (S.drag && S.drag.moved) cur = 'grabbing';
  else if (S.slide) cur = 'ew-resize';
  else if (M.on && (S.buttons.some(b => inRect(b.r, M.x, M.y)) || S.sliders.some(sl => inRect(sl.r, M.x, M.y)) ||
    S.screen === 'splash' || (S.screen === 'playing' && !busy() && hitCard(M.x, M.y)))) cur = 'pointer';
  if (cv.style.cursor !== cur) cv.style.cursor = cur;
}

function drawGame(c) {
  const g = S.game, u = L.u;
  if (!g) return;
  c.save();
  if (FX.shake > 0.05) c.translate((Math.random() - 0.5) * FX.shake * 2 * u, (Math.random() - 0.5) * FX.shake * 2 * u);
  drawSlots(c, g);
  const drag = S.drag && S.drag.moved ? S.drag : null;
  const flying = [];
  const hidden = S.win ? S.win.hidden : null;
  const hov = hoverInfo(g);
  forEachCard(g, (ref, idx, card) => {
    if (drag && drag.cards.includes(card)) return;
    if (hov && hov.cards.includes(card)) return; // drawn lifted, below
    if (hidden && hidden.has(card)) return;
    if (ref === 'stock' && idx < g.stock.length - 3) return;
    if (ref[0] === 'f' && !S.win && idx < g.found[+ref[1]].length - 2) return;
    const p = S.pos.get(card);
    if (!p) return;
    const t = targetFor(ref, idx);
    if (Math.abs(p.x - t.x) + Math.abs(p.y - t.y) > L.ch * 0.3) { flying.push(card); return; }
    drawCard(c, card, p.x, p.y, false);
  });
  if (hov) drawHover(c, hov);
  for (const card of flying) { const p = S.pos.get(card); drawCard(c, card, p.x, p.y, true); }
  if (drag) for (const card of drag.cards) { const p = S.pos.get(card); if (p) drawCard(c, card, p.x, p.y, true); }
  if (S.hint) drawHint(c);
  if (S.win) S.win.drawBehind(c);
  drawParticles(c);
  c.restore();
  drawHud(c, g);
  drawPopups(c);
  if (S.fail) drawFail(c);
  if (S.win) S.win.drawOverlay(c);
}

function drawSlots(c, g) {
  const { cw, ch, u } = L, r = ART.r;
  const slot = (x, y, color) => {
    rrect(c, x, y, cw, ch, r);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fill();
    c.strokeStyle = color; c.lineWidth = 1.5 * u; c.stroke();
  };
  slot(L.colX[0], L.topY, 'rgba(232,184,80,0.38)');
  if (!g.stock.length) {
    const cx = L.colX[0] + cw / 2, cy = L.topY + ch / 2, rr = cw * 0.25;
    c.lineWidth = 3 * u;
    if (g.canRecycle()) {
      c.strokeStyle = PAL.gold;
      c.beginPath(); c.arc(cx, cy, rr, -Math.PI / 3, Math.PI * 4 / 3 + Math.PI / 3); c.stroke();
      const ax = cx + rr * Math.cos(-Math.PI / 3), ay = cy + rr * Math.sin(-Math.PI / 3);
      c.fillStyle = PAL.gold;
      c.beginPath(); c.moveTo(ax + 6 * u, ay - 2 * u); c.lineTo(ax - 2 * u, ay - 7 * u); c.lineTo(ax - 3 * u, ay + 4 * u); c.closePath(); c.fill();
    } else {
      c.strokeStyle = 'rgba(200,16,46,0.5)';
      c.beginPath(); c.moveTo(cx - cw * 0.2, cy - cw * 0.2); c.lineTo(cx + cw * 0.2, cy + cw * 0.2);
      c.moveTo(cx + cw * 0.2, cy - cw * 0.2); c.lineTo(cx - cw * 0.2, cy + cw * 0.2); c.stroke();
    }
  }
  c.textAlign = 'center'; c.font = `500 ${10 * u}px ${F_UI}`;
  c.fillStyle = 'rgba(232,184,80,0.7)';
  c.fillText(g.rules.maxPasses === 0 ? '∞ PASSES' : `PASS ${g.pass}/${g.rules.maxPasses}`, L.colX[0] + cw / 2, L.topY + ch + 13 * u);
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.fillText('DRAW ' + g.rules.draw, L.colX[1] + cw / 2, L.topY + ch + 13 * u);
  for (let i = 0; i < 4; i++) {
    const p = foundationPos(i);
    slot(p.x, p.y, 'rgba(232,184,80,0.38)');
    drawSuit(c, i, p.x + cw / 2, p.y + ch / 2, cw * 0.55, 'rgba(232,184,80,0.19)');
  }
  for (let col = 0; col < 7; col++) {
    if (g.tab[col].length) continue;
    slot(L.colX[col], L.tabY, 'rgba(200,16,46,0.25)');
    c.font = `900 ${cw * 0.5}px ${F_SERIF}`; c.fillStyle = 'rgba(232,184,80,0.19)';
    c.fillText('K', L.colX[col] + cw / 2, L.tabY + ch * 0.62);
  }
}

function drawCard(c, card, x, y, lifted) {
  const fs = S.flipStart[card];
  let showUp = S.faceUp[card], sx = 1;
  const ft = (S.now - fs) / 0.22;
  if (S.now < fs) showUp = !S.flipToUp[card];
  else if (ft >= 0 && ft <= 1) {
    sx = Math.max(0.04, Math.abs(Math.cos(ft * Math.PI)));
    showUp = ft < 0.5 ? !S.flipToUp[card] : S.flipToUp[card];
  }
  if (lifted) c.drawImage(ART.glow, x - ART.glowPad, y - ART.glowPad);
  const img = showUp ? face(card) : back(S.back);
  if (sx < 0.999) {
    c.save();
    c.translate(x + L.cw / 2, y + L.ch / 2); c.scale(sx, 1.08 - 0.08 * sx);
    c.drawImage(img, -L.cw / 2, -L.ch / 2);
    c.restore();
  } else c.drawImage(img, x, y);
}

// Mouse hover: the card (or run of cards) under the pointer lifts up with a glowing gold outline.
// Gold and bright when it has somewhere to go (a click sends it there), pale when it doesn't.
function hoverInfo(g) {
  const M = S.mouse;
  if (!M.on || S.touch.down || busy() || S.screen !== 'playing' || S.hint) return null;
  const h = hitCard(M.x, M.y);
  if (!h) return null;
  const { ch } = L;
  if (h.ref === 'stock') {
    const p = stockPos();
    return { stock: true, cards: [], x: p.x, y0: p.y, y1: p.y + ch, good: g.stock.length > 0 || g.rules.maxPasses === 0 || g.pass < g.rules.maxPasses };
  }
  const pile = g.pile(h.ref), cards = pile.slice(h.index);
  for (const card of cards) { // don't lift cards that are still sliding into place
    const p = S.pos.get(card), t = targetFor(h.ref, pile.indexOf(card));
    if (!p || Math.abs(p.x - t.x) + Math.abs(p.y - t.y) > 2) return null;
  }
  const first = S.pos.get(cards[0]), last = S.pos.get(cards[cards.length - 1]);
  return { cards, x: first.x, y0: first.y, y1: last.y + ch, good: !!g.bestTarget(h.ref, h.index) };
}

function drawHover(c, hv) {
  const u = L.u, { cw } = L, lift = hv.stock ? 0 : 5 * u;
  const pulse = 0.75 + 0.25 * Math.sin(S.now * 6), pad = 2.5 * u;
  const r = [hv.x - pad, hv.y0 - lift - pad, cw + pad * 2, hv.y1 - hv.y0 + pad * 2];
  // warm glow under the lifted cards
  c.save();
  rrect(c, r[0], r[1], r[2], r[3], cw * 0.1);
  c.shadowColor = hv.good ? 'rgba(255,170,30,0.95)' : 'rgba(255,255,255,0.45)'; c.shadowBlur = (hv.good ? 30 : 12) * u * pulse;
  c.shadowOffsetY = 4 * u; c.fillStyle = '#000'; c.fill();
  c.restore();
  for (const card of hv.cards) { const p = S.pos.get(card); drawCard(c, card, p.x, p.y - lift, false); }
  // outline + a touch of light on top
  c.save();
  rrect(c, r[0], r[1], r[2], r[3], cw * 0.1);
  c.fillStyle = hv.good ? `rgba(255,225,150,${0.12 * pulse})` : 'rgba(255,255,255,0.04)'; c.fill();
  c.shadowColor = hv.good ? '#ffb020' : 'rgba(255,255,255,0.5)'; c.shadowBlur = (hv.good ? 16 : 6) * u;
  c.strokeStyle = hv.good ? rgba(PAL.goldLight, 0.95) : 'rgba(210,210,225,0.6)'; c.lineWidth = (hv.good ? 3.2 : 2) * u; c.stroke();
  c.restore();
}

// ---- HINT: costs a full style rank and the combo, then shows a good move
function useHint() {
  const g = S.game;
  if (!g || busy()) return;
  const h = g.hint();
  if (!h) { sfx('bad', 0.5); return; }
  S.hint = { h, start: S.now };
  S.hints = (S.hints || 0) + 1;
  const before = S.style.rank;
  S.style.dropRank();
  sfx('bad', 0.45); sfx('flip', 0.6); buzz([30, 40, 30]);
  FX.shake = Math.max(FX.shake, 6);
  popup(before > 0 ? '\u22121 RANK' : 'HINT', L.W / 2, L.H * 0.5, '#ff3a3a', 44 * L.u, 1.3,
    before > 0 ? STYLE_LETTERS[before] + ' \u2192 ' + STYLE_LETTERS[S.style.rank] : 'COMBO BROKEN', 'hint');
}

// pulsing gold outline on the cards to move, a dashed arrow, and a glow on where they go
function drawHint(c) {
  const g = S.game, h = S.hint.h, u = L.u, t = S.now - S.hint.start;
  const pulse = 0.55 + 0.45 * Math.sin(t * 9), fade = Math.min(1, (4 - t) * 2);
  const glowRect = (x, y, w, hh) => {
    rrect(c, x - 3 * u, y - 3 * u, w + 6 * u, hh + 6 * u, ART.r + 3 * u);
    c.strokeStyle = rgba(PAL.goldLight, pulse * fade); c.lineWidth = 3 * u; c.stroke();
  };
  c.save();
  c.shadowBlur = 16 * u; c.shadowColor = PAL.gold;
  if (h.stock) {
    const p = stockPos(); glowRect(p.x, p.y, L.cw, L.ch);
    c.restore();
    c.textAlign = 'center'; c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = rgba(PAL.goldLight, fade);
    c.fillText('TURN THE DECK', stockPos().x + L.cw / 2, L.topY - 6 * u);
    return;
  }
  const pile = g.pile(h.from), a = targetFor(h.from, h.index), last = targetFor(h.from, pile.length - 1);
  glowRect(a.x, a.y, L.cw, last.y - a.y + L.ch);
  const dst = g.pile(h.to);
  const b = h.to[0] === 'f' ? foundationPos(+h.to[1]) : dst.length ? targetFor(h.to, dst.length - 1) : { x: L.colX[+h.to[1]], y: L.tabY };
  const by = h.to[0] === 't' && dst.length ? b.y + L.upStep[+h.to[1]] : b.y;
  glowRect(b.x, by, L.cw, L.ch);
  // dashed arrow from the cards to their target
  const x0 = a.x + L.cw / 2, y0 = a.y + L.ch * 0.35, x1 = b.x + L.cw / 2, y1 = by + L.ch * 0.4;
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 40 * u;
  c.setLineDash([8 * u, 6 * u]); c.lineDashOffset = -t * 40 * u;
  c.strokeStyle = rgba(PAL.goldLight, fade); c.lineWidth = 3 * u; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
  c.setLineDash([]); c.lineCap = 'butt';
  const ang = Math.atan2(y1 - my, x1 - mx);
  c.fillStyle = rgba(PAL.goldLight, fade);
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - Math.cos(ang - 0.45) * 14 * u, y1 - Math.sin(ang - 0.45) * 14 * u);
  c.lineTo(x1 - Math.cos(ang + 0.45) * 14 * u, y1 - Math.sin(ang + 0.45) * 14 * u); c.closePath(); c.fill();
  c.restore();
}

// gold SCORE plate at the top centre: the number rolls up, pulses and glows in your rank colour when
// points land (sparks fly off it), with the multiplier badge on its corner; from rank B up, flames rise
// behind it, taller with every rank
function drawScorePlate(c, g, y) {
  const u = L.u, cx = L.W / 2, rank = S.style.rank, p = S.scorePulse || 0, rc = STYLE_COLORS[rank];
  const pw = 176 * u, ph = 54 * u, r = [cx - pw / 2, y, pw, ph];
  if (rank >= 2) { // flames behind the plate
    const spr = fireSprites(), n = 7, heat = (rank - 1) / 5;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * pw / (n - 1) * 1.3, seed = i * 5.3; // wider than the plate: they lick out the sides
      const edge = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2); // 0 middle .. 1 ends
      const h = ph * (0.7 + 0.5 * edge + 1.1 * heat) * (0.75 + 0.25 * Math.sin(S.now * (6 + i % 3) + seed)) * (1 + 0.5 * p);
      const w = 40 * u * (0.8 + 0.4 * heat);
      c.setTransform(1, 0, 0.15 * Math.sin(S.now * 2.3 + seed), 1, x, y + ph * 0.75);
      c.globalAlpha = 0.35 + 0.3 * heat; c.drawImage(spr[0], -w / 2, -h, w, h);
      c.globalAlpha = 0.3 + 0.3 * heat; c.drawImage(spr[1], -w * 0.35, -h * 0.7, w * 0.7, h * 0.7);
    }
    c.restore();
  }
  slantPath(c, r);
  c.fillStyle = lin(c, 0, y, 0, y + ph, ['#3a0c14', '#0a0306']); c.fill();
  // a sheen sweeps across every few seconds
  const sw = ((S.now * 0.45) % 1.6) - 0.3;
  if (sw >= 0 && sw <= 1) {
    c.save(); slantPath(c, r); c.clip();
    const sx = r[0] + pw * sw;
    c.fillStyle = lin(c, sx - 30 * u, 0, sx + 30 * u, 0, ['rgba(255,240,200,0)', 'rgba(255,240,200,0.16)', 'rgba(255,240,200,0)']);
    c.fillRect(r[0], y, pw, ph);
    c.restore();
  }
  c.save();
  c.shadowBlur = (8 + 20 * p + rank * 2) * u; c.shadowColor = p > 0.05 || rank >= 2 ? rc : PAL.gold;
  slantPath(c, r);
  c.strokeStyle = p > 0.05 ? rgba(rc, 0.6 + 0.4 * p) : rank >= 2 ? rgba(rc, 0.85) : PAL.gold; c.lineWidth = (2 + 1.8 * p) * u; c.stroke();
  c.restore();
  c.textAlign = 'center'; c.font = `600 ${9.5 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.85)';
  if ('letterSpacing' in c) c.letterSpacing = (4 * u) + 'px';
  c.fillText('SCORE', cx + 2 * u, y + 13 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const txt = fmtNum(Math.floor(S.scoreShown || 0)), sc = 1 + 0.3 * p;
  const jig = p > 0.3 ? (Math.random() - 0.5) * 3 * u * p : 0;
  c.save(); c.translate(cx + jig, y + 45 * u); c.scale(sc, sc);
  c.font = `${30 * u}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = 5 * u; c.strokeStyle = '#000'; c.strokeText(txt, 0, 0);
  if (p > 0.05) { c.shadowBlur = 20 * u * p; c.shadowColor = rc; }
  c.fillStyle = p > 0.4 ? lin(c, 0, -26 * u, 0, 0, ['#ffffff', rc]) : goldGrad(c, -26 * u, 0); c.fillText(txt, 0, 0);
  c.restore();
  // sparks fly off the plate when points land
  if (p > 0.97 && !S.scoreSparked) {
    S.scoreSparked = true;
    burst(cx, y + ph * 0.6, 18 + rank * 6, [rc, PAL.goldLight, '#ffffff'], 300 + rank * 40, 1.6, 500, 0.7);
  }
  if (p < 0.5) S.scoreSparked = false;
  // multiplier badge
  const m = '\u00D7' + S.style.mult, bp = 1 + 0.08 * Math.sin(S.now * (3 + rank)) * Math.min(1, rank), b = [cx + pw / 2 - 26 * u, y + ph - 12 * u, 54 * u * bp, 22 * u * bp];
  c.save();
  if (rank >= 2) { c.shadowBlur = 12 * u; c.shadowColor = rc; }
  slantPath(c, b); c.fillStyle = rc; c.fill();
  c.restore();
  slantPath(c, b); c.strokeStyle = '#000'; c.lineWidth = 1.4 * u; c.stroke();
  c.font = `700 ${14 * u * bp}px ${F_UI}`; c.fillStyle = '#120006';
  c.fillText(m, b[0] + b[2] / 2, b[1] + 16.5 * u * bp);
  drawComboMeter(c, cx - pw / 2 - 16 * u, y);
}

// live combo counter left of the score: "COMBO x5" burning hotter as it grows, with a fuse that burns
// down while the combo can still be kept going
function drawComboMeter(c, right, y) {
  const u = L.u, st = S.style, combo = st.combo, left = CFG.styleComboWindow - st.since;
  const alive = combo >= 2 && left > 0 && S.screen === 'playing' && !S.win;
  S.comboShow = clamp((S.comboShow || 0) + (alive ? 0.12 : -0.08), 0, 1);
  if (S.comboShow <= 0) return;
  if (alive) S.comboLast = combo;
  const n = S.comboLast || combo, tier = clamp(Math.floor(n / 3) - 1, -1, COMBO_NAMES.length - 1);
  const col = tier < 0 ? PAL.goldLight : COMBO_COLORS[tier], k = S.comboShow, e = 1 - Math.pow(1 - k, 3);
  const w = 96 * u, h = 44 * u, x = right - w, beat = 1 + 0.06 * Math.sin(S.now * (6 + n));
  c.save(); c.globalAlpha = k; c.translate(x + w / 2, y + 4 * u + h / 2); c.scale(e * beat, e * beat);
  if (tier >= 0) { // flames licking up behind the counter
    const spr = fireSprites();
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * w * 0.26, fh = h * (1 + 0.35 * tier) * (0.75 + 0.25 * Math.sin(S.now * (7 + i) + i * 2)), fw = 30 * u;
      c.globalAlpha = k * (0.35 + 0.1 * tier); c.drawImage(spr[1], fx - fw / 2, h * 0.45 - fh, fw, fh);
    }
    c.restore();
  }
  const r = [-w / 2, -h / 2, w, h];
  slantPath(c, r); c.fillStyle = 'rgba(14,2,6,0.92)'; c.fill();
  c.save(); c.shadowBlur = (6 + 4 * Math.max(0, tier)) * u; c.shadowColor = col;
  slantPath(c, r); c.strokeStyle = col; c.lineWidth = 1.8 * u; c.stroke(); c.restore();
  c.textAlign = 'center';
  c.font = `700 ${8.5 * u}px ${F_UI}`; c.fillStyle = rgba(col, 0.9);
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText('COMBO', 2 * u, -h / 2 + 12 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.font = `${24 * u}px ${F_DISPLAY}`; c.lineJoin = 'round'; c.lineWidth = 4 * u; c.strokeStyle = '#000';
  c.strokeText('\u00D7' + n, 0, h / 2 - 9 * u);
  c.fillStyle = lin(c, 0, -4 * u, 0, h / 2 - 9 * u, ['#ffffff', col]); c.fillText('\u00D7' + n, 0, h / 2 - 9 * u);
  // fuse: how long you have left to keep it going
  const f = alive ? clamp(left / CFG.styleComboWindow, 0, 1) : 0, fw2 = w * 0.78, fx0 = -fw2 / 2, fy = h / 2 + 5 * u;
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(fx0, fy, fw2, 3 * u);
  c.fillStyle = lin(c, fx0, 0, fx0 + fw2, 0, ['#6a0010', col]); c.fillRect(fx0, fy, fw2 * f, 3 * u);
  if (f > 0) { // the spark at the end of the fuse
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = rgba('#fff0b0', 0.7 + 0.3 * Math.random());
    c.beginPath(); c.arc(fx0 + fw2 * f, fy + 1.5 * u, (2.5 + Math.random() * 1.5) * u, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  c.restore();
}

function drawHud(c, g) {
  // HINT button along the bottom, with its price on it
  if (!S.win && !S.fail) {
    const u = L.u, bw = 150 * u, bh = 38 * u;
    button(c, 'hint', [L.W / 2 - bw / 2, L.H - L.safeBottom - bh - 8 * u, bw, bh], 'HINT  \u2022  \u22121 RANK', 13 * u,
      { enabled: !busy() && !S.hint }, useHint);
  }
  const u = L.u, y = L.hudTop, x0 = L.bx; // HUD lines up with the table's edges
  button(c, 'menu', [x0 + 8 * u, y + 2 * u, 52 * u, 30 * u], 'MENU', 12 * u, {}, toTitle);
  button(c, 'undo', [x0 + 62 * u, y + 2 * u, 52 * u, 30 * u], 'UNDO', 12 * u, { enabled: g.canUndo && !busy() }, undo);
  // time and moves on a slim line underneath
  c.textAlign = 'left'; c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.8)';
  c.fillText(fmtTime(S.elapsed), x0 + 12 * u, y + 50 * u);
  const tw = c.measureText(fmtTime(S.elapsed)).width;
  c.fillStyle = 'rgba(232,184,80,0.7)';
  c.fillText('  \u2022  ' + g.moves + (g.moves === 1 ? ' MOVE' : ' MOVES'), x0 + 12 * u + tw, y + 50 * u);
  drawScorePlate(c, g, y);

  // style rank letter, bar and name on the right
  const rank = S.style.rank, rx = x0 + L.bw - 8 * u;
  const pulse = 1 + 0.06 * Math.sin(S.now * (4 + rank * 2)) * (rank / 6 + 0.2);
  c.textAlign = 'right';
  c.font = `${(28 + rank * 2) * u * pulse}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = 4 * u; c.strokeStyle = '#200006';
  c.strokeText(STYLE_LETTERS[rank], rx, y + 32 * u);
  c.shadowBlur = 10 * u; c.shadowColor = STYLE_COLORS[rank];
  c.fillStyle = STYLE_COLORS[rank]; c.fillText(STYLE_LETTERS[rank], rx, y + 32 * u);
  c.shadowBlur = 0;
  const barR = rx, barL = barR - 92 * u;
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(barL, y + 38 * u, barR - barL, 5 * u);
  c.fillStyle = lin(c, barL, 0, barR, 0, ['#b0001e', STYLE_COLORS[rank]]);
  c.fillRect(barL, y + 38 * u, (barR - barL) * S.style.progress, 5 * u);
  c.font = `600 ${9.5 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.85)';
  if ('letterSpacing' in c) c.letterSpacing = (1.5 * u) + 'px';
  c.fillText(STYLE_NAMES[rank], barR, y + 53 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
}

// "DEAD END": the table goes dark and red, ash falls, the banner slams and cracks the glass,
// then a panel shows how far you got and offers UNDO / RETRY DEAL / NEW DEAL / MENU.
function updateFail(dt) {
  const f = S.fail, ft = S.now - f.start;
  if (ft > 0.55 && !f.sounded) {
    f.sounded = true;
    sfx('fail', 1); musicDuck(3.5); buzz([80, 60, 300]);
    FX.shake = 14;
  }
  if (ft > 0.4 && Math.random() < dt * 18) {
    const x = Math.random() * L.W;
    FX.parts.push({ x, y: -10, vx: rand(-20, 20) * L.u, vy: rand(30, 80) * L.u, life: 5, max: 5,
      color: pick(['#8a8a96', '#5a5a64', '#ff6a1a', '#c9ced8']), size: rand(0.8, 2) * L.u, g: 6 * L.u });
  }
}

function drawFail(c) {
  const u = L.u, W = L.W, H = L.H, ft = S.now - S.fail.start, g = S.game;
  if (ft < 0.4) return;
  const k = clamp((ft - 0.4) / 0.8, 0, 1);
  const vg = c.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.8);
  vg.addColorStop(0, `rgba(40,0,6,${0.55 * k})`); vg.addColorStop(1, `rgba(0,0,0,${0.92 * k})`);
  c.fillStyle = vg; c.fillRect(0, 0, W, H);
  drawParticles(c);
  // banner slam + cracks
  const by = H * 0.27;
  if (ft > 0.55) {
    const st = clamp((ft - 0.55) / 0.22, 0, 1), sc = 3.2 - 2.2 * st;
    if (st >= 1) {
      c.save(); c.strokeStyle = `rgba(255,200,200,${0.35 * clamp((ft - 0.77) * 3, 0, 1)})`; c.lineWidth = 1.5 * u;
      for (let i = 0; i < 9; i++) {
        let x = W / 2 + (i - 4) * 30 * u, y = by;
        c.beginPath(); c.moveTo(x, y);
        for (let s = 0; s < 6; s++) { x += Math.sin(i * 7.3 + s * 3.1) * 26 * u; y += (i % 2 ? 1 : -1) * (18 + (s * i) % 14) * u; c.lineTo(x, y); }
        c.stroke();
      }
      c.restore();
    }
    c.save(); c.translate(W / 2, by); c.rotate(3 * Math.PI / 180); c.scale(sc, sc); c.globalAlpha = st;
    c.fillStyle = 'rgba(20,0,4,0.92)';
    c.beginPath(); c.moveTo(-W * 0.55, -40 * u); c.lineTo(W * 0.55, -48 * u); c.lineTo(W * 0.55, 20 * u); c.lineTo(-W * 0.55, 28 * u); c.closePath(); c.fill();
    c.strokeStyle = PAL.crimson; c.lineWidth = 2 * u; c.stroke();
    c.textAlign = 'center'; c.font = `${52 * u}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = 7 * u; c.strokeStyle = '#000'; c.strokeText('DEAD END', 0, 0);
    c.shadowBlur = 18 * u; c.shadowColor = '#ff1030';
    c.fillStyle = lin(c, 0, -46 * u, 0, 0, ['#ffd0d0', '#ff3040', '#6a0010']); c.fillText('DEAD END', 0, 0);
    c.shadowBlur = 0;
    c.font = `600 ${13 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.75)';
    if ('letterSpacing' in c) c.letterSpacing = (4 * u) + 'px';
    c.fillText('NO LEGAL MOVES LEFT', 0, 18 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.restore();
  }
  // how far you got + choices
  if (ft > 1.3) {
    const pan = panelBegin(c), W = pan.W;
    const pt = clamp((ft - 1.3) / 0.4, 0, 1), ease = 1 - Math.pow(1 - pt, 3);
    const ph = 364 * u, top = L.H - L.safeBottom - (ph + 20 * u) * ease;
    rrect(c, 14 * u, top, W - 28 * u, ph, 12 * u);
    c.fillStyle = lin(c, 0, top, 0, top + ph, ['rgba(30,0,6,0.95)', 'rgba(8,2,4,0.98)']); c.fill();
    c.strokeStyle = PAL.crimson; c.lineWidth = 2 * u; c.stroke();
    const up = g.found.reduce((n, f) => n + f.length, 0);
    c.textAlign = 'center'; c.font = `600 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.75)';
    if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
    c.fillText(S.gameDiff.title + '  \u2022  THE DEAL BEAT YOU', W / 2, top + 28 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // progress bar: cards on the foundations
    const bx = 40 * u, bw = W - 80 * u, bh = 14 * u, byy = top + 46 * u;
    rrect(c, bx, byy, bw, bh, bh / 2); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fill();
    rrect(c, bx, byy, Math.max(bh, bw * up / 52 * ease), bh, bh / 2); c.fillStyle = lin(c, bx, 0, bx + bw, 0, ['#6a0010', PAL.crimson, PAL.gold]); c.fill();
    c.font = `${20 * u}px ${F_DISPLAY}`; c.fillStyle = '#fff';
    c.fillText(`${up} / 52 CARDS UP  \u2022  ${g.moves} ${g.moves === 1 ? 'MOVE' : 'MOVES'}`, W / 2, top + 90 * u);
    // the score you walk away with: no clear bonus, the clock still counts
    const f = S.fail, lt = clamp((ft - 1.6) / 0.3, 0, 1);
    c.globalAlpha = lt;
    [['CARD POINTS', '+' + fmtNum(f.cardPts), '#fff'], ['NO CLEAR BONUS', '+0', 'rgba(255,255,255,0.4)'],
      [`TIME ${fmtTime(f.secs)} \u00D7 ${CFG.scoreTimePenalty}`, '\u2212' + fmtNum(f.timePen), '#ff6a6a']].forEach(([k, v, col], i) => {
      const yy = top + (116 + i * 20) * u;
      c.textAlign = 'left'; c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.65)'; c.fillText(k, 40 * u, yy);
      c.textAlign = 'right'; c.font = `600 ${15 * u}px ${F_UI}`; c.fillStyle = col; c.fillText(v, W - 40 * u, yy);
    });
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(200,16,46,0.5)'; c.lineWidth = u;
    c.beginPath(); c.moveTo(40 * u, top + 164 * u); c.lineTo(W - 40 * u, top + 164 * u); c.stroke();
    const ct = clamp((ft - 1.9) / 1.0, 0, 1), shown = f.final * (1 - Math.pow(1 - ct, 3));
    if (ct >= 1 && !f.counted) { f.counted = true; sfx('place', 0.8); }
    c.textAlign = 'center'; c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.8)';
    if ('letterSpacing' in c) c.letterSpacing = (4 * u) + 'px';
    c.fillText('FINAL SCORE', W / 2, top + 182 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.font = `${36 * u}px ${F_DISPLAY}`; c.lineJoin = 'round'; c.lineWidth = 6 * u; c.strokeStyle = '#000';
    c.strokeText(fmtNum(shown), W / 2, top + 220 * u);
    c.fillStyle = f.final < 0 ? lin(c, 0, top + 188 * u, 0, top + 220 * u, ['#ffd0d0', '#ff3040']) : goldGrad(c, top + 188 * u, top + 220 * u);
    c.fillText(fmtNum(shown), W / 2, top + 220 * u);
    if (f.counted && f.board.place >= 0) {
      c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = '#a8b070';
      c.fillText(`#${f.board.place + 1} IN THE HALL OF INFAMY ... WITH AN F`, W / 2, top + 238 * u);
    }
    if (pt >= 1) {
      const half = W / 2 - 36 * u;
      if (f.board.place >= 0) {
        if (f.counted) {
          button(c, 'failUndo', [30 * u, top + 250 * u, W - 60 * u, 46 * u], 'UNDO  (TAKE IT BACK)', 16 * u, { enabled: g.canUndo }, failUndo);
          button(c, 'claim', [30 * u, top + 302 * u, W - 60 * u, 50 * u], 'ENTER YOUR NAME  ▸', 20 * u, { hot: true }, () => {
            const info = { id: f.board.id, place: f.board.place, score: f.final, grade: 'F', next: { retry: true } };
            failExit(() => { S.game = null; openNameEntry(info); });
          });
        }
      } else {
      button(c, 'failUndo', [30 * u, top + 250 * u, half, 46 * u], 'UNDO', 16 * u, { enabled: g.canUndo }, failUndo);
      button(c, 'failRetry', [W / 2 + 6 * u, top + 250 * u, half, 46 * u], 'RETRY DEAL', 16 * u, {}, retryDeal);
      button(c, 'failNew', [30 * u, top + 302 * u, half, 50 * u], 'NEW DEAL', 20 * u, { hot: true }, () => failExit(startDealing));
      button(c, 'failMenu', [W / 2 + 6 * u, top + 302 * u, half, 50 * u], 'MENU', 16 * u, {}, () => failExit(() => { S.game = null; S.screen = 'title'; }));
      }
    }
    panelEnd(c, pan);
  }
}

function drawTitle(c) {
  const u = L.u, W = L.W;
  const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2) + L.safeTop;
  const Y = v => oy + v * u;

  button(c, 'music', [W - 180 * u, Y(8), 84 * u, 28 * u], SAVE.music ? 'MUSIC ON' : 'MUSIC OFF', 11 * u, {}, () => {
    SAVE.music = !SAVE.music; saveNow(); musicApplyVolume();
  });
  button(c, 'sound', [W - 92 * u, Y(8), 82 * u, 28 * u], SAVE.sound ? 'SFX ON' : 'SFX OFF', 11 * u, {}, () => {
    SAVE.sound = !SAVE.sound; saveNow(); if (SAVE.sound) sfx('rank');
  });
  // now playing: a little record button that opens the Record Vault
  const song = SONGS.find(s => s.id === SAVE.track) || SONGS[0];
  const rb = [8 * u, Y(8), 168 * u, 28 * u];
  slantPath(c, rb);
  c.fillStyle = S.pressed === 'records' ? '#4a0010' : 'rgba(16,8,10,0.8)'; c.fill();
  c.strokeStyle = 'rgba(232,184,80,0.6)'; c.lineWidth = 1.2 * u; c.stroke();
  S.buttons.push({ id: 'records', r: rb, fn: openRecords });
  const dsk = discArt(song.id, Math.round(22 * u));
  c.save(); c.translate(rb[0] + 24 * u, rb[1] + 14 * u); c.rotate(SAVE.music && AUDIO.ready ? S.now * 3.5 : 0);
  c.drawImage(dsk, -dsk.width / 2, -dsk.height / 2); c.restore();
  c.textAlign = 'left'; c.font = `600 ${10.5 * u}px ${F_UI}`;
  c.fillStyle = SAVE.music ? PAL.gold : 'rgba(255,255,255,0.35)';
  c.fillText(AUDIO.ready ? song.title : 'TAP FOR SOUND', rb[0] + 40 * u, rb[1] + 18 * u);
  const eq = SAVE.music && AUDIO.ready ? [0, 1, 2].map(k => 3 + 5 * Math.abs(Math.sin(S.now * (5 + k * 2.3) + k))) : [2, 2, 2];
  c.fillStyle = 'rgba(232,184,80,0.75)';
  eq.forEach((hgt, k) => c.fillRect(rb[0] + rb[2] - 26 * u + k * 4 * u, rb[1] + 21 * u - hgt * u, 3 * u, hgt * u));

  // title
  const flicker = 0.85 + 0.15 * Math.sin(S.now * 7) * Math.sin(S.now * 13);
  c.textAlign = 'center';
  c.font = `${64 * u}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = 7 * u; c.strokeStyle = '#2a0006';
  c.strokeText('HELLFIRE', W / 2, Y(98));
  c.shadowBlur = 22 * u * flicker; c.shadowColor = '#ff2a10';
  c.fillStyle = fireGrad(c, Y(48), Y(100));
  c.fillText('HELLFIRE', W / 2, Y(98));
  c.shadowBlur = 0;
  c.font = `700 ${17 * u}px ${F_SERIF}`;
  if ('letterSpacing' in c) c.letterSpacing = (10 * u) + 'px';
  c.fillStyle = goldGrad(c, Y(110), Y(126));
  c.fillText('KLONDIKE', W / 2 + 5 * u, Y(125));
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.fillStyle = PAL.crimson;
  c.beginPath(); c.moveTo(W * 0.18, Y(135)); c.lineTo(W * 0.84, Y(132)); c.lineTo(W * 0.82, Y(136)); c.closePath(); c.fill();

  label(c, 'DIFFICULTY', Y(160));
  DIFFS.forEach((d, i) => {
    const top = Y(168 + i * 54);
    const r = [18 * u, top, W - 36 * u, 48 * u];
    const sel = d === S.diff;
    plate(c, r, sel, S.pressed === 'diff' + i);
    S.buttons.push({ id: 'diff' + i, r, fn: () => { S.diff = d; SAVE.diff = i; saveNow(); sfx('place'); } });
    c.textAlign = 'left';
    c.font = `900 ${19 * u}px ${F_SERIF}`;
    c.fillStyle = sel ? '#fff' : PAL.gold;
    if (sel) { c.shadowBlur = 10 * u; c.shadowColor = PAL.crimson; }
    c.fillText(d.title, r[0] + 26 * u, top + 23 * u);
    c.shadowBlur = 0;
    c.font = `500 ${11 * u}px ${F_UI}`; c.fillStyle = sel ? '#ffd0d0' : 'rgba(255,255,255,0.6)';
    c.fillText(d.blurb, r[0] + 26 * u, top + 39 * u);
    c.textAlign = 'right'; c.font = `900 ${15 * u}px ${F_SERIF}`;
    c.fillStyle = sel ? PAL.gold : 'rgba(232,184,80,0.5)';
    c.fillText(d.verified ? '✦'.repeat(i + 1) : '?', r[0] + r[2] - 22 * u, top + 30 * u);
  });

  // the look: DECK | TABLE tabs share one picker
  const tab = S.pickTab || 'deck';
  for (const [k, name, x] of [['deck', 'DECK', 22], ['table', 'TABLE', 92]]) {
    const r = [x * u, Y(442), 64 * u, 22 * u], on = tab === k;
    slantPath(c, r); c.fillStyle = on ? '#8a0016' : 'rgba(16,8,10,0.7)'; c.fill();
    c.strokeStyle = on ? PAL.gold : 'rgba(232,184,80,0.35)'; c.lineWidth = 1.2 * u; c.stroke();
    c.textAlign = 'center'; c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = on ? '#fff' : 'rgba(232,184,80,0.7)';
    if ('letterSpacing' in c) c.letterSpacing = (2 * u) + 'px';
    c.fillText(name, r[0] + r[2] / 2, r[1] + 15 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    S.buttons.push({ id: 'tab' + k, r, fn: () => { if (S.pickTab !== k) { S.pickTab = k; sfx('flip'); } } });
  }
  c.strokeStyle = 'rgba(232,184,80,0.3)'; c.lineWidth = u;
  c.beginPath(); c.moveTo(164 * u, Y(453)); c.lineTo(W - 22 * u, Y(453)); c.stroke();
  const pw = 66 * u, ph = pw * 1.42, px = W / 2 - pw / 2, py = Y(466);
  if (tab === 'table') drawTablePicker(c, px, py, pw, ph);
  else {
  // only decks you own can be picked; the side slots show your other decks, or padlocks
  const owned = ownedBacks(), oi = Math.max(0, owned.indexOf(S.back)), on = owned.length;
  const sw = pw * 0.7, sh = ph * 0.7, lx = px - sw - 22 * u, rx = px + pw + 22 * u, sy = py + (ph - sh) / 2;
  if (on > 1) {
    c.save(); c.globalAlpha = 0.35;
    c.drawImage(back(owned[(oi + on - 1) % on]), lx, sy, sw, sh);
    c.drawImage(back(owned[(oi + 1) % on]), rx, sy, sw, sh);
    c.restore();
  } else { drawLocked(c, lx, sy, sw, sh, 0.7); drawLocked(c, rx, sy, sw, sh, 0.7); }
  c.save(); c.shadowBlur = 18 * u; c.shadowColor = 'rgba(255,32,48,0.65)';
  c.drawImage(back(S.back), px, py, pw, ph);
  c.restore();
  const setBack = b => { if (b === S.back) return; S.back = b; SAVE.back = b; saveNow(); sfx('flip'); };
  if (on > 1) {
    button(c, 'backL', [14 * u, py + ph / 2 - 22 * u, 44 * u, 44 * u], '◀', 16 * u, {}, () => setBack(owned[(oi + on - 1) % on]));
    button(c, 'backR', [W - 58 * u, py + ph / 2 - 22 * u, 44 * u, 44 * u], '▶', 16 * u, {}, () => setBack(owned[(oi + 1) % on]));
    S.buttons.push({ id: 'backTap', r: [px, py, pw, ph], fn: () => setBack(owned[(oi + 1) % on]) });
  }
  c.textAlign = 'center'; c.font = `600 ${13 * u}px ${F_UI}`; c.fillStyle = PAL.gold;
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText(BACK_NAMES[S.back], W / 2, py + ph + 17 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const lockedBacks = lockedCount('back');
  c.font = `500 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillText(lockedBacks ? `${on} / ${BACK_NAMES.length} DECKS  •  WIN GAMES TO UNLOCK MORE` : 'ALL DECKS UNLOCKED', W / 2, py + ph + 31 * u);
  }

  // start / resume
  const g = S.game, canResume = g && !g.isWon && !S.win;
  const by = Y(604);
  if (canResume) {
    button(c, 'resume', [18 * u, by, W / 2 - 24 * u, 58 * u], 'RESUME', 20 * u, {}, () => { S.screen = 'playing'; });
    button(c, 'start', [W / 2 + 6 * u, by, W / 2 - 24 * u, 58 * u], 'NEW DEAL', 22 * u, { hot: true }, startDealing);
  } else {
    button(c, 'start', [36 * u, by, W - 72 * u, 58 * u], 'DEAL ME IN', 28 * u, { hot: true }, startDealing);
  }
  const st = stat(S.diff);
  c.textAlign = 'center'; c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.7)';
  button(c, 'board', [W / 2 - 92 * u, by + 66 * u, 184 * u, 30 * u], 'HALL OF INFAMY  ▸', 13 * u, {}, () => openBoard());
  c.textAlign = 'center'; c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.7)';
  c.fillText(`WINS ${st.won} / ${st.played}   •   BEST ${st.best ? fmtTime(st.best) : '--:--'}   •   STREAK ${st.streak}`, W / 2, by + 114 * u);
  // what the next win brings (the type is known, the item is a surprise)
  const nt = nextUnlockType();
  c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = nt ? rgba(PAL.goldLight, 0.6 + 0.3 * Math.sin(S.now * 3)) : 'rgba(255,255,255,0.4)';
  if ('letterSpacing' in c) c.letterSpacing = (2 * u) + 'px';
  c.fillText(nt === 'track' ? 'NEXT WIN UNLOCKS:  \u266A A NEW TRACK' : nt === 'back' ? 'NEXT WIN UNLOCKS:  \u2660 A NEW DECK'
    : nt === 'table' ? 'NEXT WIN UNLOCKS:  \u25C6 A NEW TABLE' : 'EVERYTHING UNLOCKED', W / 2, by + 132 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  drawPopups(c);
}

function drawDealing(c) {
  const u = L.u, cx = L.W / 2, cy = L.H * 0.45, t = S.now - S.dealingSince, r = 80 * u;
  c.lineWidth = 3 * u;
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = rgba(k === 1 ? PAL.gold : PAL.crimson, 0.4 + 0.3 * Math.sin(t * 4 + k));
    const rr = r * (1 - k * 0.22), rot = t * (1 + k * 0.7) * (k % 2 ? -1 : 1);
    c.beginPath(); c.arc(cx, cy, rr, rot, rot + Math.PI * 1.4); c.stroke();
  }
  c.save(); c.translate(cx, cy); c.rotate(t * 1.6);
  c.strokeStyle = PAL.gold; c.beginPath();
  for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 4 * Math.PI / 5; const x = r * 0.55 * Math.cos(a), y = r * 0.55 * Math.sin(a); k ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.closePath(); c.stroke(); c.restore();
  for (let k = 0; k < 5; k++) {
    c.save(); c.translate(cx, cy + r * 2.6);
    c.rotate(((k - 2) * 12 + Math.sin(t * 6 + k) * 6) * Math.PI / 180);
    c.drawImage(back(S.back), -L.cw / 2, -r * 1.2);
    c.restore();
  }
  fancyText(c, S.diff.verified ? 'SUMMONING A WINNABLE DEAL' : 'SHUFFLING PURE CHAOS', cx, cy - r - 32 * u, 22 * u, PAL.crimson);
  c.textAlign = 'center'; c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fillText(S.diff.title + '  •  ' + S.diff.blurb, cx, cy - r - 10 * u);
}

// ================================================================== UI helpers
function label(c, s, y) {
  const u = L.u;
  c.textAlign = 'left'; c.font = `600 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.7)';
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText(s, 22 * u, y);
  const w = c.measureText(s).width;
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.strokeStyle = 'rgba(232,184,80,0.3)'; c.lineWidth = u;
  c.beginPath(); c.moveTo(22 * u + w + 10 * u, y - 4 * u); c.lineTo(L.W - 22 * u, y - 4 * u); c.stroke();
}

function slantPath(c, [x, y, w, h]) {
  const s = h * 0.32;
  c.beginPath(); c.moveTo(x + s, y); c.lineTo(x + w, y); c.lineTo(x + w - s, y + h); c.lineTo(x, y + h); c.closePath();
}

function plate(c, r, sel, pressed) {
  const u = L.u, [x, y, w, h] = r;
  slantPath(c, r);
  c.fillStyle = pressed ? '#4a0010' : sel ? lin(c, x, 0, x + w, 0, ['#8a0016', '#2a0006']) : lin(c, x, 0, x + w, 0, ['rgba(32,20,24,0.88)', 'rgba(16,10,12,0.7)']);
  c.fill();
  c.lineWidth = (sel ? 2.2 : 1.2) * u; c.strokeStyle = sel ? PAL.gold : 'rgba(200,16,46,0.5)'; c.stroke();
  if (sel) {
    const s = h * 0.32;
    c.fillStyle = PAL.gold;
    c.beginPath(); c.moveTo(x + s + 2 * u, y + 2 * u); c.lineTo(x + s + 10 * u, y + 2 * u); c.lineTo(x + 10 * u, y + h - 2 * u); c.lineTo(x + 2 * u, y + h - 2 * u); c.closePath(); c.fill();
  }
}

// Bottom panels (results, dead end): full width on a phone; on a wide screen a phone-shaped panel
// centred on the table. Draw between panelBegin/panelEnd using the returned width W from x = 0.
function panelBegin(c) {
  const x0 = L.wide ? Math.round((L.W - Math.min(L.W, PANEL_W * L.u)) / 2) : 0;
  c.save(); c.translate(x0, 0); L.offX = x0;
  return { x0, W: L.W - 2 * x0, n: S.buttons.length };
}
function panelEnd(c, p) {
  c.restore(); L.offX = 0;
  for (let i = p.n; i < S.buttons.length; i++) { const r = S.buttons[i].r; S.buttons[i].r = [r[0] + p.x0, r[1], r[2], r[3]]; }
}

function button(c, id, r, text, size, { enabled = true, hot = false } = {}, fn) {
  const u = L.u, [x, y, w, h] = r;
  const pressed = S.pressed === id && enabled;
  const hov = enabled && !pressed && S.mouse.on && !S.touch.down && inRect(r, S.mouse.x - L.offX, S.mouse.y);
  if (hov) { // mouse over: a warm glow behind the button
    c.save(); c.shadowBlur = 16 * u; c.shadowColor = hot ? '#ffb020' : 'rgba(255,170,40,0.8)';
    slantPath(c, r); c.fillStyle = '#000'; c.fill(); c.restore();
  }
  if (hot) {
    const pulse = 0.5 + 0.5 * Math.sin(S.now * 5);
    c.save(); c.shadowBlur = (12 + 10 * pulse) * u; c.shadowColor = '#ff2a10';
    slantPath(c, r); c.fillStyle = '#000'; c.fill(); c.restore();
  }
  slantPath(c, r);
  c.fillStyle = hot ? lin(c, 0, y, 0, y + h, [pressed ? '#600010' : hov ? '#f02040' : '#d01030', '#500008']) : lin(c, 0, y, 0, y + h, [pressed ? '#500010' : hov ? '#4a2a22' : '#2a1a1e', '#0e080a']);
  c.fill();
  c.lineWidth = (hov ? 2.2 : 1.6) * u; c.strokeStyle = !enabled ? 'rgba(232,184,80,0.25)' : hot || hov ? PAL.goldLight : 'rgba(232,184,80,0.75)';
  c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = hot ? `${size}px ${F_DISPLAY}` : `600 ${size}px ${F_UI}`;
  c.fillStyle = !enabled ? 'rgba(255,255,255,0.3)' : hot ? '#fff' : PAL.gold;
  if (hot) { c.shadowBlur = 4 * u; c.shadowColor = '#000'; c.shadowOffsetY = 2 * u; }
  c.fillText(text, x + w / 2, y + h / 2 + size * 0.04);
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.textBaseline = 'alphabetic';
  if (enabled) S.buttons.push({ id, r, fn });
}

function fancyText(c, s, x, y, size, glowColor) {
  c.textAlign = 'center'; c.font = `${size}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = size * 0.14; c.strokeStyle = '#1a0004';
  c.strokeText(s, x, y);
  c.shadowBlur = size * 0.5; c.shadowColor = glowColor;
  c.fillStyle = goldGrad(c, y - size, y);
  c.fillText(s, x, y);
  c.shadowBlur = 0;
}

// ================================================================== input
const inRect = (r, x, y) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
const pt = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * L.dpr, (e.clientY - b.top) * L.dpr]; };

function onDown(x, y) {
  audioUnlock();
  const T = S.touch;
  T.x = T.downX = x; T.y = T.downY = y; T.down = true; T.stock = false;
  S.drag = null;
  const sl = S.sliders.find(sl => inRect(sl.r, x, y));
  if (sl) { S.slide = sl.id; sl.set(clamp((x - sl.r[0]) / sl.r[2], 0, 1)); return; }
  const b = [...S.buttons].reverse().find(b => inRect(b.r, x, y));
  S.pressed = b ? b.id : null;
  if (!S.pressed && S.screen === 'playing' && !busy()) pickUp(x, y);
}

function onMove(x, y) {
  const T = S.touch;
  if (!T.down) return;
  if (S.slide) { const sl = S.sliders.find(sl => sl.id === S.slide); if (sl) sl.set(clamp((x - sl.r[0]) / sl.r[2], 0, 1)); return; }
  T.x = x; T.y = y;
  const dist = Math.hypot(x - T.downX, y - T.downY);
  if (S.pressed && dist > 24 * L.u) {
    const b = S.buttons.find(b => b.id === S.pressed);
    if (b && !inRect(b.r, x, y)) S.pressed = null;
  }
  if (S.drag && !S.drag.moved && dist > 7 * L.u) { S.drag.moved = true; sfx('deal', 0.5); }
}

function onUp(x, y) {
  const T = S.touch;
  if (!T.down) return;
  T.down = false; T.x = x; T.y = y;
  const pid = S.pressed;
  S.pressed = null;
  if (S.slide) { const sl = S.sliders.find(sl => sl.id === S.slide); S.slide = null; if (sl && sl.done) sl.done(); return; }
  if (S.screen === 'splash') { splashGo(); return; }
  if (S.screen === 'name' && Math.abs(y - T.downY) > 30 * L.u && Math.abs(y - T.downY) > Math.abs(x - T.downX)) {
    const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * L.u) / 2) + L.safeTop;
    const mx = T.downX - menuColumn().x0; // the name slots live in the menu column
    inMenuColumn(null, () => {
      for (let i = 0; i < 3; i++) { const r = nameSlotRect(i, v => oy + v * L.u); if (mx >= r[0] - 8 * L.u && mx <= r[0] + r[2] + 8 * L.u) { nameStep(i, y < T.downY ? 1 : -1); break; } }
    });
    return;
  }
  if (S.screen === 'records' && Math.abs(x - T.downX) > 40 * L.u && Math.abs(x - T.downX) > Math.abs(y - T.downY)) {
    recStep(x < T.downX ? 1 : -1); // swipe through the sleeves
    return;
  }
  if (pid) {
    const b = S.buttons.find(b => b.id === pid && inRect(b.r, x, y));
    if (b) b.fn();
    return;
  }
  const drag = S.drag;
  S.drag = null;
  if (S.screen !== 'playing' || busy()) return;
  if (T.stock && Math.hypot(x - T.downX, y - T.downY) < 20 * L.u) { tapStock(); return; }
  if (!drag) return;
  if (drag.moved) drop(drag); else tapMove(drag);
}

// what's under (x, y): { ref: 'stock' }, a card you can pick up { ref, index, p }, or null
function hitCard(x, y) {
  const g = S.game, { cw, ch } = L;
  if (!g) return null;
  const hit = p => x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch;
  if (hit(stockPos())) return { ref: 'stock' };
  if (g.waste.length) {
    const i = g.waste.length - 1, p = targetFor('waste', i);
    if (hit(p)) return { ref: 'waste', index: i, p };
  }
  for (let s = 0; s < 4; s++) {
    if (!g.found[s].length) continue;
    const p = foundationPos(s);
    if (hit(p)) return { ref: 'f' + s, index: g.found[s].length - 1, p };
  }
  for (let c = 0; c < 7; c++) {
    if (x < L.colX[c] || x > L.colX[c] + cw) continue;
    for (let i = g.tab[c].length - 1; i >= 0; i--) {
      const p = tableauPos(c, i);
      if (y >= p.y && y <= p.y + ch) return i >= g.down[c] ? { ref: 't' + c, index: i, p } : null;
    }
  }
  return null;
}

function pickUp(x, y) {
  const h = hitCard(x, y);
  if (!h) return;
  if (h.ref === 'stock') { S.touch.stock = true; return; }
  grab(h.ref, h.index, h.p, x, y);
}

function grab(from, index, p, x, y) {
  const pile = S.game.pile(from);
  S.drag = { from, index, cards: pile.slice(index), dx: x - p.x, dy: y - p.y, moved: false };
}

function tapMove(drag) {
  const g = S.game;
  const to = g.bestTarget(drag.from, drag.index);
  const r = to && g.move(drag.from, drag.index, to);
  if (!r) return nope(drag);
  afterMove(drag.from, to, r);
}

function drop(drag) {
  const g = S.game, { cw, ch, gap } = L;
  const dx = S.touch.x - drag.dx, dy = S.touch.y - drag.dy;
  let best = null, bestArea = 0;
  const consider = (ref, zx, zy, zw, zh) => {
    if (!g.canMove(drag.from, drag.index, ref)) return;
    const l = Math.max(dx, zx), r = Math.min(dx + cw, zx + zw), t = Math.max(dy, zy), b = Math.min(dy + ch, zy + zh);
    if (r <= l || b <= t) return;
    const area = (r - l) * (b - t);
    if (area > bestArea) { bestArea = area; best = ref; }
  };
  for (let s = 0; s < 4; s++) { const p = foundationPos(s); consider('f' + s, p.x - gap, p.y - gap, cw + gap * 2, ch + gap * 2); }
  for (let c = 0; c < 7; c++) {
    const n = g.tab[c].length;
    const bottom = n ? tableauPos(c, n - 1).y + ch : L.tabY + ch;
    consider('t' + c, L.colX[c] - gap, L.tabY - gap * 2, cw + gap * 2, bottom + ch * 0.5 - L.tabY + gap * 2);
  }
  if (!best) {
    if (Math.hypot(S.touch.x - S.touch.downX, S.touch.y - S.touch.downY) > ch * 0.5) nope(drag); else tapMove(drag);
    return;
  }
  const r = g.move(drag.from, drag.index, best);
  if (!r) return nope(drag);
  afterMove(drag.from, best, r);
}

function nope(drag) {
  for (const card of drag.cards) S.wiggle.set(card, S.now);
  sfx('bad', 0.6);
  S.style.penalty(CFG.styleMiss);
}

cv.addEventListener('pointerdown', e => { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); onDown(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointermove', e => { const [x, y] = pt(e); S.mouse.x = x; S.mouse.y = y; S.mouse.on = e.pointerType === 'mouse'; onMove(x, y); e.preventDefault(); });
cv.addEventListener('pointerleave', () => { S.mouse.on = false; });
cv.addEventListener('pointerup', e => { onUp(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointercancel', () => { S.touch.down = false; S.drag = null; S.pressed = null; });
window.addEventListener('keydown', e => {
  if (S.screen === 'splash') { if (e.key === 'Enter' || e.key === ' ') splashGo(); return; }
  if (S.screen === 'settings' && e.key === 'Escape') { closeSettings(); return; }
  if (S.screen === 'name' && S.nameEntry) {
    if (/^[a-z0-9]$/i.test(e.key)) nameType(e.key);
    else if (e.key === 'Backspace' || e.key === 'ArrowLeft') S.nameEntry.slot = Math.max(0, S.nameEntry.slot - 1);
    else if (e.key === 'ArrowRight') S.nameEntry.slot = Math.min(2, S.nameEntry.slot + 1);
    else if (e.key === 'ArrowUp') nameStep(S.nameEntry.slot, 1);
    else if (e.key === 'ArrowDown') nameStep(S.nameEntry.slot, -1);
    else if (e.key === 'Enter') confirmName();
    return;
  }
  if (S.screen === 'records' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) recStep(e.key === 'ArrowRight' ? 1 : -1);
  if (e.key === 'Escape') { if (S.screen === 'records') closeRecords(); else if (S.screen === 'playing') toTitle(); else if (S.screen === 'dealing') S.screen = 'title'; }
  if ((e.key === 'z' || e.key === 'u') && S.screen === 'playing') undo();
  if (e.key === 'h' && S.screen === 'playing') useHint();
  if (e.key === ' ' && S.screen === 'playing' && !busy()) tapStock();
});

// ================================================================== tables (backgrounds)
// Each table paints the whole background once (cached) and sets the colour of the drifting particles.
const TABLES = {
  altar: { name: 'HELLFIRE ALTAR', glow: '#ff6a1a', core: '#ffc870' },
  marble: { name: 'BLACK MARBLE', glow: '#e8b850', core: '#fff1b0' },
  embers: { name: 'EMBER PIT', glow: '#ff3a0a', core: '#ffb040' },
  stained: { name: 'CATHEDRAL GLASS', glow: '#9ab0ff', core: '#ffffff' },
  neon: { name: 'NEON INFERNO', glow: '#ff2bd6', core: '#9af6ff' },
};
const TABLE_IDS = Object.keys(TABLES);
const ownedTables = () => TABLE_IDS.filter(id => isUnlocked('table:' + id));

function vignette(c, W, H, strength = 0.75) {
  const v = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.6, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${strength})`);
  c.fillStyle = v; c.fillRect(0, 0, W, H);
}

TABLES.altar.draw = (c, W, H, u) => {
  const g = c.createRadialGradient(W / 2, H * 0.3, 0, W / 2, H * 0.3, H * 0.85);
  g.addColorStop(0, '#3e0812'); g.addColorStop(0.5, '#1a0408'); g.addColorStop(1, PAL.night);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,48,64,0.08)'; c.lineWidth = 2.5 * u;
  const cx = W / 2, cy = H * 0.58, r = W * 0.42;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(cx, cy, r * 0.9, 0, Math.PI * 2); c.stroke();
  c.beginPath();
  for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 4 * Math.PI / 5; const x = cx + r * 0.9 * Math.cos(a), y = cy + r * 0.9 * Math.sin(a); k ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.closePath(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.04)'; c.lineWidth = 18 * u;
  c.beginPath(); c.moveTo(-W * 0.2, H * 0.35); c.lineTo(W * 1.2, H * 0.12); c.stroke();
  c.beginPath(); c.moveTo(-W * 0.2, H * 0.95); c.lineTo(W * 1.2, H * 0.62); c.stroke();
  vignette(c, W, H);
};

// polished black stone with gold and white veins
TABLES.marble.draw = (c, W, H, u) => {
  const R = mulberry32(7);
  const g = c.createRadialGradient(W * 0.4, H * 0.35, 0, W / 2, H / 2, H * 0.8);
  g.addColorStop(0, '#17151c'); g.addColorStop(1, '#030204');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // long, gently wandering veins running diagonally: faint smoky ones, then a few fine gold ones
  for (let k = 0; k < 18; k++) {
    const gold = k >= 12;
    c.strokeStyle = gold ? `rgba(232,184,80,${0.35 + R() * 0.35})` : `rgba(200,200,220,${0.03 + R() * 0.05})`;
    c.lineWidth = (gold ? 0.6 + R() * 1.0 : 4 + R() * 10) * u;
    let x = -W * 0.1 + R() * W * 0.6, y = R() * H;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      const nx = x + W * (0.15 + R() * 0.15), ny = y - H * (0.02 + R() * 0.08);
      c.quadraticCurveTo(x + (nx - x) / 2 + (R() - 0.5) * W * 0.12, y + (ny - y) / 2 + (R() - 0.5) * H * 0.06, nx, ny);
      x = nx; y = ny;
    }
    c.stroke();
  }
  // a polished sheen across the slab
  const sh = c.createLinearGradient(0, 0, W, H);
  sh.addColorStop(0.3, 'rgba(255,255,255,0)'); sh.addColorStop(0.45, 'rgba(255,255,255,0.05)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)');
  c.fillStyle = sh; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(232,184,80,0.45)'; c.lineWidth = 2 * u;
  c.strokeRect(6 * u, 6 * u, W - 12 * u, H - 12 * u);
  vignette(c, W, H, 0.7);
};

// charcoal with glowing cracks and hot spots
TABLES.embers.draw = (c, W, H, u) => {
  const R = mulberry32(11);
  c.fillStyle = lin(c, 0, 0, 0, H, ['#120807', '#1c0a06', '#0a0404']); c.fillRect(0, 0, W, H);
  for (let k = 0; k < 9; k++) {
    const x = R() * W, y = R() * H, r = (60 + R() * 120) * u;
    const hg = c.createRadialGradient(x, y, 0, x, y, r);
    hg.addColorStop(0, 'rgba(255,90,20,0.22)'); hg.addColorStop(1, 'rgba(255,40,0,0)');
    c.fillStyle = hg; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (let k = 0; k < 22; k++) {
    let x = R() * W, y = R() * H, a = R() * Math.PI * 2;
    const pts = [[x, y]];
    for (let s = 0; s < 8; s++) { a += (R() - 0.5) * 1.4; const l = (10 + R() * 40) * u; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); }
    for (const [w, col] of [[7, 'rgba(255,60,0,0.18)'], [3, 'rgba(255,120,20,0.55)'], [1.2, 'rgba(255,220,140,0.85)']]) {
      c.strokeStyle = col; c.lineWidth = w * u * (0.5 + R() * 0.6);
      c.beginPath(); pts.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py)); c.stroke();
    }
  }
  c.lineCap = 'butt';
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, 0, W, H);
  vignette(c, W, H, 0.8);
};

// dark stained glass with lead lines and a rose window
TABLES.stained.draw = (c, W, H, u) => {
  const R = mulberry32(3);
  const jewels = ['#7a0a1e', '#14286a', '#3e0f5a', '#0d4a2e', '#7a4a0a', '#5a0a3a'];
  c.fillStyle = '#05040a'; c.fillRect(0, 0, W, H);
  const cols = 7, rows = 14, cw = W / cols, rh = H / rows;
  const P = [];
  for (let j = 0; j <= rows; j++) { P.push([]); for (let i = 0; i <= cols; i++) P[j].push([i * cw + (i % cols ? (R() - 0.5) * cw * 0.5 : 0), j * rh + (j % rows ? (R() - 0.5) * rh * 0.5 : 0)]); }
  c.lineJoin = 'round';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const q = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]];
    c.beginPath(); q.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath();
    const col = jewels[Math.floor(R() * jewels.length)];
    const gg = c.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
    gg.addColorStop(0, col); gg.addColorStop(1, '#05040a');
    c.fillStyle = gg; c.fill();
    c.strokeStyle = '#050405'; c.lineWidth = 5 * u; c.stroke();
  }
  // rose window
  const cx = W / 2, cy = H * 0.58, r = W * 0.38;
  c.fillStyle = 'rgba(5,4,10,0.85)'; c.beginPath(); c.arc(cx, cy, r * 1.06, 0, Math.PI * 2); c.fill();
  for (let k = 0; k < 12; k++) {
    const a0 = k * Math.PI / 6, a1 = a0 + Math.PI / 6;
    c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a0, a1); c.closePath();
    c.fillStyle = k % 2 ? 'rgba(122,10,30,0.55)' : 'rgba(20,40,106,0.55)'; c.fill();
    c.strokeStyle = '#050405'; c.lineWidth = 4 * u; c.stroke();
  }
  for (const rr of [0.35, 0.7, 1]) { c.beginPath(); c.arc(cx, cy, r * rr, 0, Math.PI * 2); c.strokeStyle = 'rgba(232,184,80,0.5)'; c.lineWidth = 3 * u; c.stroke(); }
  c.fillStyle = 'rgba(232,184,80,0.6)'; c.beginPath(); c.arc(cx, cy, r * 0.12, 0, Math.PI * 2); c.fill();
  // light falling through the glass, then darkened so the cards stay readable
  const beam = c.createLinearGradient(0, 0, W * 0.6, H);
  beam.addColorStop(0, 'rgba(255,240,200,0.12)'); beam.addColorStop(1, 'rgba(255,240,200,0)');
  c.fillStyle = beam; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 0, W, H);
  vignette(c, W, H, 0.8);
};

// synthwave grid, neon tubes around the edge
TABLES.neon.draw = (c, W, H, u) => {
  const R = mulberry32(5);
  c.fillStyle = lin(c, 0, 0, 0, H, ['#0a0016', '#1a0030', '#05000c']); c.fillRect(0, 0, W, H);
  for (let k = 0; k < 70; k++) { c.fillStyle = `rgba(255,255,255,${0.2 + R() * 0.5})`; c.fillRect(R() * W, R() * H * 0.5, u * (0.5 + R()), u * (0.5 + R())); }
  const hy = H * 0.55;
  const sun = c.createLinearGradient(0, hy - W * 0.3, 0, hy);
  sun.addColorStop(0, 'rgba(255,225,74,0.35)'); sun.addColorStop(1, 'rgba(255,43,214,0.35)');
  c.fillStyle = sun; c.beginPath(); c.arc(W / 2, hy, W * 0.3, Math.PI, 0); c.fill();
  c.strokeStyle = 'rgba(255,43,214,0.45)'; c.lineWidth = 1.5 * u;
  let y = hy, gy = 6 * u;
  while (y < H) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); y += gy; gy *= 1.18; }
  for (let k = -12; k <= 12; k++) { c.beginPath(); c.moveTo(W / 2 + k * W * 0.04, hy); c.lineTo(W / 2 + k * W * 0.35, H); c.stroke(); }
  c.save();
  for (const [col, inset] of [['#00e5ff', 8], ['#ff2bd6', 15]]) {
    c.shadowBlur = 14 * u; c.shadowColor = col; c.strokeStyle = col; c.lineWidth = 2.5 * u;
    rrect(c, inset * u, inset * u, W - inset * 2 * u, H - inset * 2 * u, 18 * u); c.stroke();
  }
  c.restore();
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 0, W, H);
  vignette(c, W, H, 0.6);
};

function drawTable(c, id, W, H, u) { (TABLES[id] || TABLES.altar).draw(c, W, H, u); }
// small portrait previews for the picker and the unlock reveal
function tableThumb(id, w) {
  const h = Math.round(w * 1.42);
  return cached('table:' + id + ':' + w, () => {
    const cv2 = canvas(w, h), c = cv2.getContext('2d');
    drawTable(c, id, w, h, w / 120);
    c.strokeStyle = 'rgba(232,184,80,0.8)'; c.lineWidth = Math.max(1, w * 0.02); c.strokeRect(0.5, 0.5, w - 1, h - 1);
    return cv2;
  });
}
function setTable(id) {
  if (SAVE.table === id) return;
  SAVE.table = id; saveNow();
  BG = makeBackground();
}

// same layout as the deck picker, with table previews; picking one changes the room straight away
function drawTablePicker(c, px, py, pw, ph) {
  const u = L.u, W = L.W;
  const owned = ownedTables(), oi = Math.max(0, owned.indexOf(SAVE.table)), on = owned.length;
  const tw = Math.round(pw);
  const sw = pw * 0.7, sh = ph * 0.7, lx = px - sw - 22 * u, rx = px + pw + 22 * u, sy = py + (ph - sh) / 2;
  if (on > 1) {
    c.save(); c.globalAlpha = 0.45;
    c.drawImage(tableThumb(owned[(oi + on - 1) % on], tw), lx, sy, sw, sh);
    c.drawImage(tableThumb(owned[(oi + 1) % on], tw), rx, sy, sw, sh);
    c.restore();
  } else { drawLocked(c, lx, sy, sw, sh, 0.7); drawLocked(c, rx, sy, sw, sh, 0.7); }
  c.save(); c.shadowBlur = 18 * u; c.shadowColor = rgba((TABLES[SAVE.table] || TABLES.altar).glow, 0.7);
  c.drawImage(tableThumb(SAVE.table, tw), px, py, pw, ph);
  c.restore();
  const pick = id => { setTable(id); sfx('flip'); };
  if (on > 1) {
    button(c, 'tableL', [14 * u, py + ph / 2 - 22 * u, 44 * u, 44 * u], '◀', 16 * u, {}, () => pick(owned[(oi + on - 1) % on]));
    button(c, 'tableR', [W - 58 * u, py + ph / 2 - 22 * u, 44 * u, 44 * u], '▶', 16 * u, {}, () => pick(owned[(oi + 1) % on]));
    S.buttons.push({ id: 'tableTap', r: [px, py, pw, ph], fn: () => pick(owned[(oi + 1) % on]) });
  }
  c.textAlign = 'center'; c.font = `600 ${13 * u}px ${F_UI}`; c.fillStyle = PAL.gold;
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText((TABLES[SAVE.table] || TABLES.altar).name, W / 2, py + ph + 17 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const left = lockedCount('table');
  c.font = `500 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillText(left ? `${on} / ${TABLE_IDS.length} TABLES  •  WIN GAMES TO UNLOCK MORE` : 'ALL TABLES UNLOCKED', W / 2, py + ph + 31 * u);
}

// ================================================================== scoreboard (Hall of Infamy)
const PLACE_COLORS = ['#ffd84a', '#d8dce6', '#d08a4a'];
const fmtDate = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();

// a grade letter; 'F' is deliberately ugly: plain font, sickly swamp green, crooked, dripping
function drawGrade(c, grade, x, y, size) {
  c.save(); c.translate(x, y); c.textAlign = 'center'; c.lineJoin = 'round';
  if (grade === 'F') {
    c.rotate(-0.14);
    c.font = `700 ${size * 1.05}px ${F_UI}`;
    c.lineWidth = size * 0.1; c.strokeStyle = '#1c1f08'; c.strokeText('F', 0, 0);
    c.fillStyle = '#74802c'; c.fillText('F', 0, 0);
    for (const [dx, len] of [[-0.2, 0.32], [-0.05, 0.18], [0.16, 0.26]]) {
      c.beginPath(); c.moveTo(size * dx - size * 0.04, -size * 0.05); c.lineTo(size * dx - size * 0.03, size * len);
      c.arc(size * dx, size * len, size * 0.035, Math.PI, 0, true); c.lineTo(size * dx + size * 0.04, -size * 0.05); c.closePath(); c.fill();
    }
  } else {
    const idx = Math.max(0, STYLE_LETTERS.indexOf(grade));
    c.font = `${size * (grade.length > 2 ? 0.75 : grade.length > 1 ? 0.85 : 1)}px ${F_DISPLAY}`;
    c.lineWidth = size * 0.1; c.strokeStyle = '#200006'; c.strokeText(grade, 0, 0);
    c.fillStyle = STYLE_COLORS[idx]; c.fillText(grade, 0, 0);
  }
  c.restore();
}

function openBoard(highlightId = null) { S.boardHi = highlightId; S.boardFrom = S.now; S.screen = 'board'; sfx('flip'); }
function closeBoard() { S.screen = 'title'; S.boardDrop = null; S.boardNext = null; sfx('flip'); }

// ---- name entry: three arcade-style letters, then off to the Hall of Infamy for the drop
function openNameEntry(info) {
  const last = (SAVE.lastName || 'AAA').padEnd(3, 'A');
  S.nameEntry = { ...info, chars: [...last].map(ch => Math.max(0, NAME_CHARS.indexOf(ch))), slot: 0, start: S.now, bump: [0, 0, 0] };
  S.screen = 'name';
  sfx('rank', 0.8);
}
function nameStep(slot, dir) {
  const n = S.nameEntry, k = NAME_CHARS.length;
  n.slot = slot;
  n.chars[slot] = (n.chars[slot] + dir + k) % k;
  n.bump[slot] = dir;
  sfx('flip', 0.7); buzz(5);
}
function nameType(ch) {
  const n = S.nameEntry, i = NAME_CHARS.indexOf(ch.toUpperCase());
  if (i < 0) return;
  n.chars[n.slot] = i; n.bump[n.slot] = 1; sfx('flip', 0.7);
  n.slot = Math.min(2, n.slot + 1);
}
function confirmName() {
  const n = S.nameEntry;
  setScoreName(n.id, n.chars.map(i => NAME_CHARS[i]).join(''));
  S.nameEntry = null;
  S.boardDrop = { id: n.id, place: n.place, start: S.now + 0.35, fired: false };
  S.boardNext = n.next || {};
  sfx('unlock', 0.6);
  openBoard(n.id);
}
const nameSlotRect = (i, Y) => { const u = L.u; return [L.W / 2 + (i - 1) * 88 * u - 36 * u, Y(282), 72 * u, 100 * u]; };

function drawNameEntry(c) {
  const u = L.u, W = L.W, n = S.nameEntry, t = S.now - n.start;
  const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2) + L.safeTop;
  const Y = v => oy + v * u;
  const k = 1 - Math.pow(1 - clamp(t / 0.35, 0, 1), 3);
  c.save(); c.globalAlpha = k;
  fancyText(c, 'CLAIM YOUR SPOT', W / 2, Y(84) - (1 - k) * 40 * u, 32 * u, PAL.crimson);
  c.textAlign = 'center'; c.font = `600 ${12 * u}px ${F_UI}`; c.fillStyle = n.grade === 'F' ? '#a8b070' : 'rgba(232,184,80,0.85)';
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText(`#${n.place + 1} IN THE HALL OF INFAMY` + (n.grade === 'F' ? ' (WITH AN F)' : ''), W / 2, Y(112));
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  drawGrade(c, n.grade, W / 2, Y(188), 64 * u);
  c.font = `${32 * u}px ${F_DISPLAY}`; c.lineJoin = 'round'; c.lineWidth = 5 * u; c.strokeStyle = '#000';
  c.strokeText(fmtNum(n.score), W / 2, Y(236));
  c.fillStyle = n.score < 0 ? '#ff4a5a' : goldGrad(c, Y(208), Y(236)); c.fillText(fmtNum(n.score), W / 2, Y(236));
  c.restore();
  // the three letters
  for (let i = 0; i < 3; i++) {
    const r = nameSlotRect(i, Y), sel = n.slot === i;
    n.bump[i] *= 0.85;
    button(c, 'nUp' + i, [r[0] + 8 * u, r[1] - 44 * u, r[2] - 16 * u, 36 * u], '▲', 16 * u, {}, () => nameStep(i, 1));
    button(c, 'nDn' + i, [r[0] + 8 * u, r[1] + r[3] + 8 * u, r[2] - 16 * u, 36 * u], '▼', 16 * u, {}, () => nameStep(i, -1));
    rrect(c, r[0], r[1], r[2], r[3], 10 * u);
    c.fillStyle = lin(c, 0, r[1], 0, r[1] + r[3], ['#2a0a10', '#0a0306']); c.fill();
    c.save();
    if (sel) { c.shadowBlur = (14 + 8 * Math.sin(S.now * 6)) * u; c.shadowColor = PAL.crimson; }
    c.strokeStyle = sel ? PAL.goldLight : 'rgba(232,184,80,0.4)'; c.lineWidth = (sel ? 2.5 : 1.5) * u; c.stroke();
    c.restore();
    S.buttons.push({ id: 'nSlot' + i, r, fn: () => { n.slot = i; sfx('flip', 0.4); } });
    c.save(); c.translate(r[0] + r[2] / 2, r[1] + r[3] * 0.72 - n.bump[i] * 14 * u);
    c.textAlign = 'center'; c.font = `${64 * u}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = 6 * u; c.strokeStyle = '#000'; c.strokeText(NAME_CHARS[n.chars[i]], 0, 0);
    c.fillStyle = goldGrad(c, -50 * u, 0); c.fillText(NAME_CHARS[n.chars[i]], 0, 0);
    c.restore();
    if (sel) { c.fillStyle = PAL.crimson; c.fillRect(r[0] + 14 * u, r[1] + r[3] - 12 * u, r[2] - 28 * u, 4 * u); }
  }
  button(c, 'nDone', [W / 2 - 110 * u, Y(500), 220 * u, 58 * u], 'CARVE IT IN', 24 * u, { hot: true }, confirmName);
  c.textAlign = 'center'; c.font = `500 ${11 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillText('TAP ▲ ▼ OR SWIPE A LETTER UP AND DOWN', W / 2, Y(584));
}

function drawBoard(c) {
  const u = L.u, W = L.W;
  const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2) + L.safeTop;
  const Y = v => oy + v * u;
  button(c, 'boardBack', [8 * u, Y(10), 76 * u, 30 * u], '◀ BACK', 12 * u, {}, closeBoard);
  fancyText(c, 'HALL OF INFAMY', W / 2 + 34 * u, Y(36), 25 * u, PAL.crimson);
  c.textAlign = 'center'; c.font = `600 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.7)';
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText('TOP 10  •  WINS AND DEAD ENDS', W / 2, Y(62));
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const board = SAVE.board || [], drop = S.boardDrop;
  // the drop: the board first shows as it was, a gap opens, then the new row falls in and slams down
  const dt = drop ? S.now - drop.start : 99;
  const gap = drop ? 1 - Math.pow(1 - clamp((dt - 0.25) / 0.25, 0, 1), 3) : 1;
  const fall = drop ? clamp((dt - 0.6) / 0.35, 0, 1) : 1;
  if (drop && fall >= 1 && !drop.fired) {
    drop.fired = true;
    const ry = Y(76 + drop.place * 58);
    FX.shake = 16; FX.flash = 0.35; FX.flashColor = '#fff1b0';
    burst(W / 2, ry + 26 * u, 70, [PAL.gold, PAL.goldLight, PAL.crimson, '#ffffff'], 420, 2.2, 400, 1.1);
    sfx('boom', 0.8); sfx('rank', 0.9); buzz([60, 40, 120]);
  }
  c.save();
  if (FX.shake > 0.05) c.translate((Math.random() - 0.5) * FX.shake * 2 * u, (Math.random() - 0.5) * FX.shake * 2 * u);
  for (let i = 0; i < BOARD_SIZE; i++) {
    const e = board[i], t = S.now - S.boardFrom - i * 0.05;
    if (t < 0) continue;
    let ry = Y(76 + i * 58), scale = 1, rot = 0, alpha = 1;
    const slide = 1 - Math.pow(1 - clamp(t / 0.3, 0, 1), 3);
    if (drop && e) {
      if (i === drop.place) {
        if (fall <= 0) continue;
        const fe = fall * fall;                         // accelerate down like it's dropped
        ry = Y(-90) + (ry - Y(-90)) * fe; scale = 1.35 - 0.35 * fe; rot = (1 - fe) * -0.08;
        if (fall >= 1) scale = 1 + 0.06 * Math.exp(-(dt - 0.95) * 8) * Math.sin((dt - 0.95) * 30);
      } else if (i > drop.place) ry -= (1 - gap) * 58 * u; // rows below start one slot up, then move down
    }
    c.save(); c.globalAlpha = slide * alpha; c.translate((1 - slide) * W * 0.4, 0);
    if (scale !== 1 || rot) { c.translate(W / 2, ry + 26 * u); c.rotate(rot); c.scale(scale, scale); c.translate(-W / 2, -(ry + 26 * u)); }
    const r = [16 * u, ry, W - 32 * u, 52 * u], hi = e && e.id === S.boardHi;
    slantPath(c, r);
    c.fillStyle = !e ? 'rgba(16,8,10,0.45)' : e.grade === 'F' ? lin(c, r[0], 0, r[0] + r[2], 0, ['rgba(40,44,14,0.85)', 'rgba(16,10,8,0.8)'])
      : i < 3 ? lin(c, r[0], 0, r[0] + r[2], 0, [rgba(PLACE_COLORS[i], 0.28), 'rgba(16,8,10,0.85)']) : 'rgba(24,12,16,0.85)';
    c.fill();
    c.lineWidth = (hi ? 2.5 : 1.2) * u;
    c.strokeStyle = hi ? rgba(PAL.goldLight, 0.6 + 0.4 * Math.sin(S.now * 8)) : e && i < 3 ? rgba(PLACE_COLORS[i], 0.7) : 'rgba(232,184,80,0.25)';
    c.stroke();
    c.textAlign = 'center'; c.font = `${(i < 3 ? 24 : 18) * u}px ${F_DISPLAY}`;
    c.fillStyle = i < 3 ? PLACE_COLORS[i] : 'rgba(255,255,255,0.55)';
    c.fillText(String(i + 1), 40 * u, ry + 35 * u);
    if (!e) {
      c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillText('—  EMPTY  —', W / 2, ry + 32 * u);
      c.restore(); continue;
    }
    drawGrade(c, e.grade, 84 * u, ry + 38 * u, 32 * u);
    const d = DIFFS.find(x => x.id === e.diff);
    c.textAlign = 'left';
    c.font = `900 ${17 * u}px ${F_SERIF}`; c.fillStyle = e.grade === 'F' ? '#c8d090' : '#fff';
    if ('letterSpacing' in c) c.letterSpacing = (2 * u) + 'px';
    c.fillText(e.name || '???', 112 * u, ry + 24 * u);
    const nw = c.measureText(e.name || '???').width;
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.font = `700 ${10 * u}px ${F_SERIF}`; c.fillStyle = e.grade === 'F' ? '#a8b070' : PAL.gold;
    c.fillText(d ? d.title : e.diff, 112 * u + nw + 8 * u, ry + 23 * u);
    c.font = `500 ${10.5 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillText(`${fmtTime(e.secs)}  •  ${fmtDate(e.date)}${e.grade === 'F' ? '  •  DEAD END' : ''}`, 112 * u, ry + 41 * u);
    c.textAlign = 'right'; c.font = `${21 * u}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = 4 * u; c.strokeStyle = '#000'; c.strokeText(fmtNum(e.score), W - 30 * u, ry + 34 * u);
    c.fillStyle = e.score < 0 ? '#ff4a5a' : i === 0 ? goldGrad(c, ry + 16 * u, ry + 34 * u) : '#fff';
    c.fillText(fmtNum(e.score), W - 30 * u, ry + 34 * u);
    if (hi) { c.font = `700 ${8.5 * u}px ${F_UI}`; c.fillStyle = PAL.goldLight; c.fillText('NEW', W - 44 * u, ry + 46 * u); }
    c.restore();
  }
  c.restore();
  drawParticles(c);
  // #1: an extra slam
  if (drop && drop.place === 0 && dt > 1.1) {
    const st = clamp((dt - 1.1) / 0.22, 0, 1), sc = 2.8 - 1.8 * st, fade = clamp(3.6 - dt, 0, 1);
    if (fade > 0) {
      c.save(); c.translate(W / 2, Y(118)); c.rotate(-5 * Math.PI / 180); c.scale(sc, sc); c.globalAlpha = st * fade;
      c.fillStyle = 'rgba(176,0,30,0.92)';
      c.beginPath(); c.moveTo(-W * 0.45, -28 * u); c.lineTo(W * 0.45, -34 * u); c.lineTo(W * 0.45, 10 * u); c.lineTo(-W * 0.45, 14 * u); c.closePath(); c.fill();
      c.textAlign = 'center'; c.font = `${30 * u}px ${F_DISPLAY}`;
      c.lineJoin = 'round'; c.lineWidth = 6 * u; c.strokeStyle = '#000'; c.strokeText('NEW HIGH SCORE!', 0, 0);
      c.fillStyle = goldGrad(c, -26 * u, 0); c.fillText('NEW HIGH SCORE!', 0, 0);
      c.restore();
    }
  }
  const next = S.boardNext;
  if (next && (!drop || dt > 1.3)) {
    const by = Y(668), list = [['bNew', 'NEW DEAL', true, startDealing]];
    if (next.retry && S.lastDeal) list.push(['bRetry', 'RETRY DEAL', false, () => { sfx('rank', 0.8); beginGame(S.lastDeal); }]);
    list.push(['bMenu', 'MENU', false, closeBoard]);
    const bw = (W - 32 * u - (list.length - 1) * 8 * u) / list.length;
    list.forEach(([id, label, hot, fn], i) => button(c, id, [16 * u + i * (bw + 8 * u), by, bw, 50 * u], label, (hot ? 19 : 15) * u, { hot },
      () => { S.boardDrop = null; S.boardNext = null; fn(); }));
  } else if (!next) {
    c.textAlign = 'center'; c.font = `500 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.4)';
    c.fillText(board.length ? 'SCORES ARE KEPT ON THIS DEVICE' : 'NO RUNS YET • GO DEAL SOME CARDS', W / 2, Y(672));
  }
}

// ================================================================== record vault (music picker)
// Record sleeves and discs are drawn once per size and cached.
const REC_ART = new Map();
function cached(key, make) { if (!REC_ART.has(key)) REC_ART.set(key, make()); return REC_ART.get(key); }

const SLEEVE_MOTIF = {
  // crimson, a chrome blade and blood drips
  blood(c, s) {
    c.fillStyle = lin(c, 0, 0, s, s, ['#8a0016', '#22000a']); c.fillRect(0, 0, s, s);
    c.fillStyle = PAL.crimson;
    for (const [x, len] of [[0.12, 0.22], [0.3, 0.34], [0.55, 0.16], [0.78, 0.28], [0.9, 0.12]]) {
      c.beginPath(); c.moveTo(x * s - s * 0.03, 0); c.lineTo(x * s - s * 0.02, len * s);
      c.arc(x * s, len * s, s * 0.022, Math.PI, 0, true); c.lineTo(x * s + s * 0.03, 0); c.closePath(); c.fill();
    }
    c.save(); c.translate(s * 0.5, s * 0.48); c.rotate(-0.6);
    c.fillStyle = lin(c, -s * 0.05, 0, s * 0.05, 0, ['#ffffff', '#8a90a0']);
    c.beginPath(); c.moveTo(-s * 0.045, -s * 0.4); c.lineTo(s * 0.045, -s * 0.4); c.lineTo(s * 0.03, s * 0.3); c.lineTo(0, s * 0.4); c.lineTo(-s * 0.03, s * 0.3); c.closePath(); c.fill();
    c.fillStyle = '#c9ced8'; c.fillRect(-s * 0.16, -s * 0.42, s * 0.32, s * 0.035);
    c.restore();
  },
  // synthwave sun over a neon grid
  neon(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#1a0030', '#05000c']); c.fillRect(0, 0, s, s);
    const g = c.createLinearGradient(0, s * 0.18, 0, s * 0.56);
    g.addColorStop(0, '#ffe14a'); g.addColorStop(1, '#ff2bd6');
    c.fillStyle = g; c.beginPath(); c.arc(s / 2, s * 0.46, s * 0.26, Math.PI, 0); c.fill();
    c.fillStyle = '#12001f';
    for (let k = 0; k < 5; k++) c.fillRect(0, s * (0.33 + k * 0.026), s, s * (0.004 + k * 0.003));
    c.strokeStyle = 'rgba(0,229,255,0.7)'; c.lineWidth = s * 0.006;
    let y = s * 0.47, gy = s * 0.02;
    while (y < s) { c.beginPath(); c.moveTo(0, y); c.lineTo(s, y); c.stroke(); y += gy; gy *= 1.3; }
    for (let k = -8; k <= 8; k++) { c.beginPath(); c.moveTo(s / 2 + k * s * 0.03, s * 0.47); c.lineTo(s / 2 + k * s * 0.2, s); c.stroke(); }
  },
  // lightning and fire streaks
  gallop(c, s) {
    const g = c.createRadialGradient(s * 0.5, s * 0.55, 0, s * 0.5, s * 0.55, s * 0.75);
    g.addColorStop(0, '#ff9a20'); g.addColorStop(0.45, '#8a1800'); g.addColorStop(1, '#120200');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(255,220,120,0.35)'; c.lineWidth = s * 0.012;
    for (let k = 0; k < 9; k++) { const y = s * (0.15 + k * 0.08); c.beginPath(); c.moveTo(s * (0.05 + (k % 3) * 0.1), y); c.lineTo(s * (0.55 + (k % 4) * 0.1), y); c.stroke(); }
    c.fillStyle = '#fff1b0';
    for (const [x, sc] of [[0.35, 1], [0.66, 0.75]]) {
      c.save(); c.translate(s * x, s * 0.12); c.scale(sc, sc);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 0.12, 0); c.lineTo(s * 0.05, s * 0.22); c.lineTo(s * 0.14, s * 0.22);
      c.lineTo(-s * 0.04, s * 0.58); c.lineTo(s * 0.01, s * 0.3); c.lineTo(-s * 0.08, s * 0.3); c.closePath(); c.fill();
      c.restore();
    }
  },
  // hip-hop: a gold crown in purple smoke
  smoke(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#2a0a40', '#0a0412']); c.fillRect(0, 0, s, s);
    for (let k = 0; k < 7; k++) {
      c.strokeStyle = `rgba(190,140,255,${0.12 + k * 0.03})`; c.lineWidth = s * 0.03;
      c.beginPath(); const y = s * (0.75 - k * 0.07);
      c.moveTo(s * 0.1, y); c.bezierCurveTo(s * 0.35, y - s * 0.15, s * 0.6, y + s * 0.12, s * 0.9, y - s * 0.08); c.stroke();
    }
    c.save(); c.translate(s * 0.5, s * 0.42);
    c.fillStyle = lin(c, 0, -s * 0.15, 0, s * 0.12, ['#fff1b0', '#e8b850', '#8c5a10']);
    c.beginPath(); c.moveTo(-s * 0.22, s * 0.1); c.lineTo(-s * 0.25, -s * 0.12); c.lineTo(-s * 0.12, 0); c.lineTo(0, -s * 0.18);
    c.lineTo(s * 0.12, 0); c.lineTo(s * 0.25, -s * 0.12); c.lineTo(s * 0.22, s * 0.1); c.closePath(); c.fill();
    c.fillStyle = '#ff2b6a'; for (const x of [-0.13, 0, 0.13]) { c.beginPath(); c.arc(s * x, s * 0.05, s * 0.022, 0, Math.PI * 2); c.fill(); }
    c.restore();
  },
  // reggae: a burning sun setting over waves, palm silhouette
  tide(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s * 0.6, ['#2a0a08', '#c8301a', '#ffb020']); c.fillRect(0, 0, s, s * 0.6);
    c.fillStyle = '#ffe25a'; c.beginPath(); c.arc(s * 0.5, s * 0.55, s * 0.2, Math.PI, 0); c.fill();
    c.fillStyle = lin(c, 0, s * 0.55, 0, s, ['#0a5a4a', '#03201c']); c.fillRect(0, s * 0.55, s, s * 0.45);
    c.strokeStyle = 'rgba(255,220,120,0.5)'; c.lineWidth = s * 0.01;
    for (let k = 0; k < 6; k++) { const y = s * (0.6 + k * 0.035); c.beginPath(); for (let x = 0; x <= s; x += s / 20) c.lineTo(x, y + Math.sin(x / s * 20 + k) * s * 0.008); c.stroke(); }
    c.strokeStyle = '#050302'; c.lineWidth = s * 0.03; c.lineCap = 'round';
    c.beginPath(); c.moveTo(s * 0.16, s * 0.78); c.quadraticCurveTo(s * 0.2, s * 0.45, s * 0.26, s * 0.2); c.stroke();
    c.fillStyle = '#050302';
    for (const a of [-2.6, -2, -1.3, -0.6, 0.1]) { c.save(); c.translate(s * 0.26, s * 0.2); c.rotate(a); c.beginPath(); c.ellipse(s * 0.1, 0, s * 0.11, s * 0.025, 0.2, 0, Math.PI * 2); c.fill(); c.restore(); }
    c.lineCap = 'butt';
  },
  // country: two dusty roads crossing under a burnt sky, a signpost with horns
  crossroads(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, [[0, '#5a1a08'], [0.45, '#e0902a'], [0.46, '#7a4a20'], [1, '#2a1608']]); c.fillRect(0, 0, s, s);
    c.fillStyle = '#c9a070';
    c.beginPath(); c.moveTo(s * 0.47, s * 0.46); c.lineTo(s * 0.53, s * 0.46); c.lineTo(s * 0.8, s); c.lineTo(s * 0.2, s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0, s * 0.62); c.lineTo(s, s * 0.55); c.lineTo(s, s * 0.6); c.lineTo(0, s * 0.7); c.closePath(); c.fill();
    c.fillStyle = '#1a0a04';
    c.fillRect(s * 0.66, s * 0.2, s * 0.025, s * 0.42);
    c.fillRect(s * 0.56, s * 0.25, s * 0.24, s * 0.05); c.fillRect(s * 0.6, s * 0.34, s * 0.22, s * 0.05);
    c.beginPath(); c.moveTo(s * 0.655, s * 0.2); c.quadraticCurveTo(s * 0.62, s * 0.14, s * 0.64, s * 0.1); c.quadraticCurveTo(s * 0.655, s * 0.16, s * 0.672, s * 0.2); c.fill();
    c.beginPath(); c.moveTo(s * 0.672, s * 0.2); c.quadraticCurveTo(s * 0.71, s * 0.14, s * 0.69, s * 0.1); c.quadraticCurveTo(s * 0.68, s * 0.16, s * 0.69, s * 0.2); c.fill();
  },
  // country metal: a burning cowboy hat with horns
  hellbilly(c, s) {
    const g = c.createRadialGradient(s * 0.5, s * 0.7, 0, s * 0.5, s * 0.6, s * 0.7);
    g.addColorStop(0, '#ffcf3a'); g.addColorStop(0.35, '#ff5a1a'); g.addColorStop(1, '#1a0200');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.fillStyle = 'rgba(255,240,180,0.85)';
    for (let k = 0; k < 7; k++) { const x = s * (0.15 + k * 0.12); c.beginPath(); c.moveTo(x - s * 0.05, s * 0.75); c.quadraticCurveTo(x, s * (0.35 + (k % 3) * 0.06), x + s * 0.05, s * 0.75); c.fill(); }
    c.fillStyle = '#120806';
    c.beginPath(); c.ellipse(s * 0.5, s * 0.52, s * 0.36, s * 0.07, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(s * 0.32, s * 0.52); c.quadraticCurveTo(s * 0.3, s * 0.26, s * 0.42, s * 0.28); c.lineTo(s * 0.5, s * 0.33);
    c.lineTo(s * 0.58, s * 0.28); c.quadraticCurveTo(s * 0.7, s * 0.26, s * 0.68, s * 0.52); c.closePath(); c.fill();
    c.strokeStyle = '#f4ecd8'; c.lineWidth = s * 0.035; c.lineCap = 'round';
    c.beginPath(); c.moveTo(s * 0.34, s * 0.34); c.quadraticCurveTo(s * 0.2, s * 0.26, s * 0.22, s * 0.12); c.stroke();
    c.beginPath(); c.moveTo(s * 0.66, s * 0.34); c.quadraticCurveTo(s * 0.8, s * 0.26, s * 0.78, s * 0.12); c.stroke();
    c.lineCap = 'butt';
  },
  // jazz: a spotlight on velvet, a rose, piano keys along the bottom
  velvet(c, s) {
    c.fillStyle = lin(c, 0, 0, s, s, ['#101a50', '#04061a']); c.fillRect(0, 0, s, s);
    const sp = c.createRadialGradient(s * 0.5, s * 0.35, 0, s * 0.5, s * 0.35, s * 0.45);
    sp.addColorStop(0, 'rgba(255,230,170,0.45)'); sp.addColorStop(1, 'rgba(255,230,170,0)');
    c.fillStyle = sp; c.fillRect(0, 0, s, s);
    c.strokeStyle = '#2a7a3a'; c.lineWidth = s * 0.018;
    c.beginPath(); c.moveTo(s * 0.5, s * 0.36); c.quadraticCurveTo(s * 0.46, s * 0.5, s * 0.52, s * 0.66); c.stroke();
    c.fillStyle = '#c8102e';
    for (const [x, y, r] of [[0.5, 0.3, 0.07], [0.45, 0.33, 0.05], [0.55, 0.33, 0.05], [0.5, 0.36, 0.05]]) { c.beginPath(); c.arc(s * x, s * y, s * r, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#ff4060'; c.beginPath(); c.arc(s * 0.5, s * 0.3, s * 0.03, 0, Math.PI * 2); c.fill();
    const ky = s * 0.66, kh = s * 0.12, kw = s / 14;
    c.fillStyle = '#f4ecd8'; c.fillRect(0, ky, s, kh);
    c.fillStyle = '#05050a';
    for (let k = 0; k < 14; k++) { c.fillRect(k * kw, ky, 1, kh); if (k % 7 !== 2 && k % 7 !== 6) c.fillRect(k * kw + kw * 0.65, ky, kw * 0.6, kh * 0.6); }
  },
  // a gothic cathedral against a burning sky
  ash(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, [[0, '#2a2a30'], [0.55, '#5a2010'], [1, '#ff6a1a']]); c.fillRect(0, 0, s, s);
    c.fillStyle = '#0a0809';
    const base = s * 0.92;
    c.fillRect(s * 0.18, s * 0.5, s * 0.64, base - s * 0.5);
    const spire = (x, w, top) => { c.beginPath(); c.moveTo(x - w / 2, base); c.lineTo(x - w / 2, top + w); c.lineTo(x, top); c.lineTo(x + w / 2, top + w); c.lineTo(x + w / 2, base); c.closePath(); c.fill(); };
    spire(s * 0.5, s * 0.16, s * 0.12); spire(s * 0.26, s * 0.12, s * 0.32); spire(s * 0.74, s * 0.12, s * 0.32);
    c.fillStyle = '#ff8a2a';
    c.beginPath(); c.arc(s * 0.5, s * 0.5, s * 0.045, 0, Math.PI * 2); c.fill();
    for (const x of [0.36, 0.5, 0.64]) { c.beginPath(); c.moveTo(x * s - s * 0.025, s * 0.85); c.lineTo(x * s - s * 0.025, s * 0.7); c.arc(x * s, s * 0.7, s * 0.025, Math.PI, 0); c.lineTo(x * s + s * 0.025, s * 0.85); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(255,200,120,0.8)';
    for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(s * ((k * 0.37) % 1), s * (0.05 + ((k * 0.53) % 0.45)), s * 0.006, 0, Math.PI * 2); c.fill(); }
  },
};

function sleeveArt(id, size) {
  return cached('sleeve:' + id + ':' + size, () => {
    const song = SONGS.find(s => s.id === id), cvs = canvas(size, size), c = cvs.getContext('2d');
    SLEEVE_MOTIF[id](c, size);
    // worn edges + title band
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, size * 0.78, size, size * 0.22);
    c.textAlign = 'center'; c.font = `${size * 0.1}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = size * 0.02; c.strokeStyle = '#000';
    c.strokeText(song.title, size / 2, size * 0.9, size * 0.92);
    c.fillStyle = goldGrad(c, size * 0.8, size * 0.92); c.fillText(song.title, size / 2, size * 0.9, size * 0.92);
    c.font = `600 ${size * 0.045}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.7)';
    c.fillText('HELLFIRE RECORDS', size / 2, size * 0.97);
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = Math.max(1, size * 0.01); c.strokeRect(0.5, 0.5, size - 1, size - 1);
    return cvs;
  });
}

function discArt(id, size) {
  return cached('disc:' + id + ':' + size, () => {
    const song = SONGS.find(s => s.id === id), cvs = canvas(size, size), c = cvs.getContext('2d'), r = size / 2;
    c.translate(r, r);
    c.fillStyle = '#0c0b0d'; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    for (let k = 0.4; k < 0.98; k += 0.035) { c.strokeStyle = k % 0.07 < 0.035 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.5)'; c.lineWidth = Math.max(0.5, r * 0.012); c.beginPath(); c.arc(0, 0, r * k, 0, Math.PI * 2); c.stroke(); }
    const lg = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.36);
    lg.addColorStop(0, song.color2); lg.addColorStop(1, song.color);
    c.fillStyle = lg; c.beginPath(); c.arc(0, 0, r * 0.36, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.75)'; c.textAlign = 'center';
    c.font = `${r * 0.11}px ${F_DISPLAY}`; c.fillText(song.title, 0, -r * 0.1, r * 0.6);
    c.font = `600 ${r * 0.07}px ${F_UI}`; c.fillText('33⅓', 0, r * 0.2);
    c.fillStyle = '#0c0b0d'; c.beginPath(); c.arc(0, 0, r * 0.035, 0, Math.PI * 2); c.fill();
    return cvs;
  });
}

function drawLockedSleeve(c, x, y, s) {
  c.fillStyle = lin(c, 0, y, 0, y + s, ['#1c1014', '#080406']); c.fillRect(x, y, s, s);
  c.strokeStyle = 'rgba(232,184,80,0.3)'; c.lineWidth = Math.max(1, s * 0.012); c.strokeRect(x, y, s, s);
  drawLocked(c, x + s * 0.3, y + s * 0.12, s * 0.4, s * 0.56, 0.9);
  c.textAlign = 'center'; c.font = `${s * 0.11}px ${F_DISPLAY}`; c.fillStyle = 'rgba(232,184,80,0.5)';
  c.fillText('???', x + s / 2, y + s * 0.86);
}

// rec.i: centred sleeve; rec.pos: animated scroll position; rec.disc: record on the platter;
// rec.swap: a record change in progress (arm lifts, old record off, new one on, needle drops)
const REC = { i: 0, pos: 0, disc: 'blood', angle: 0, arm: 1, swap: null };
const recSong = () => SONGS[REC.i];
const recUnlocked = id => isUnlocked('track:' + id);

function openRecords() {
  REC.i = Math.max(0, SONGS.findIndex(s => s.id === SAVE.track));
  REC.pos = REC.i; REC.disc = SAVE.track; REC.swap = null; REC.arm = 1;
  S.screen = 'records';
  sfx('flip');
}

function closeRecords() {
  if (MUSIC.songId !== SAVE.track) musicStart(SAVE.track); // leaving without picking: back to your track
  S.screen = 'title';
  sfx('flip');
}

function recStep(dir) {
  const n = SONGS.length, i = clamp(REC.i + dir, 0, n - 1);
  if (i === REC.i) return;
  REC.i = i;
  sfx('flip', 0.7);
  const id = SONGS[i].id;
  if (recUnlocked(id) && id !== REC.disc) REC.swap = { from: REC.disc, to: id, t: 0, dropped: false };
}

function updateRecords(dt) {
  REC.pos += (REC.i - REC.pos) * (1 - Math.exp(-dt * 12));
  const sw = REC.swap;
  if (sw) {
    sw.t += dt;
    if (sw.t > 0.6 && REC.disc !== sw.to) REC.disc = sw.to;
    if (sw.t > 1.25 && !sw.dropped) { sw.dropped = true; sfx('needle', 0.8); musicStart(sw.to); }
    if (sw.t > 1.4) REC.swap = null;
  }
  const armDown = !REC.swap || REC.swap.t > 1.1;
  REC.arm += ((armDown ? 1 : 0) - REC.arm) * (1 - Math.exp(-dt * 10));
  if (REC.arm > 0.9 && SAVE.music && AUDIO.ready) REC.angle += dt * 3.5;
}

function drawRecords(c) {
  const u = L.u, W = L.W;
  const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * u) / 2) + L.safeTop;
  const Y = v => oy + v * u;
  button(c, 'recBack', [8 * u, Y(10), 76 * u, 30 * u], '◀ BACK', 12 * u, {}, closeRecords);
  fancyText(c, 'RECORD VAULT', W / 2 + 30 * u, Y(36), 26 * u, PAL.crimson);

  // ---- turntable
  const px = 20 * u, py = Y(56), pw = W - 40 * u, ph = 262 * u;
  rrect(c, px, py, pw, ph, 14 * u);
  c.fillStyle = lin(c, 0, py, 0, py + ph, ['#2a1a16', '#120a09']); c.fill();
  c.strokeStyle = 'rgba(232,184,80,0.55)'; c.lineWidth = 2 * u; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.04)'; c.lineWidth = 1;
  for (let k = 0; k < 14; k++) { c.beginPath(); c.moveTo(px, py + ph * (k + 0.5) / 14); c.lineTo(px + pw, py + ph * (k + 0.5) / 14 + 6 * u); c.stroke(); }
  const cx = px + 132 * u, cy = py + ph / 2, pr = 116 * u;
  c.fillStyle = '#1b1b1f'; c.beginPath(); c.arc(cx, cy, pr, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(201,206,216,0.5)'; c.lineWidth = 2 * u; c.stroke();
  for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24 + REC.angle; c.fillStyle = 'rgba(201,206,216,0.35)'; c.fillRect(cx + Math.cos(a) * (pr - 4 * u) - u, cy + Math.sin(a) * (pr - 4 * u) - u, 2 * u, 2 * u); }
  // the record (sliding off / on during a swap)
  const sw = REC.swap, dsz = Math.round(pr * 2 * 0.92);
  let dx = 0, dy = 0, ds = 1;
  if (sw && sw.t < 0.6) dx = clamp((sw.t - 0.25) / 0.35, 0, 1) ** 2 * W;
  else if (sw && sw.t < 1.0) { const k = 1 - (1 - clamp((sw.t - 0.6) / 0.4, 0, 1)) ** 3; dy = (1 - k) * 300 * u; ds = 0.6 + 0.4 * k; }
  const disc = discArt(REC.disc, dsz);
  c.save(); c.translate(cx + dx, cy + dy); c.scale(ds, ds); c.rotate(REC.angle);
  c.drawImage(disc, -dsz / 2, -dsz / 2); c.restore();
  // sheen that stays still while the record turns
  c.save(); c.translate(cx + dx, cy + dy); c.globalCompositeOperation = 'lighter';
  c.fillStyle = 'rgba(255,255,255,0.06)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, dsz / 2 * ds, -2.4, -1.9); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, dsz / 2 * ds, 0.75, 1.2); c.closePath(); c.fill(); c.restore();
  c.fillStyle = '#c9ced8'; c.beginPath(); c.arc(cx, cy, 4 * u, 0, Math.PI * 2); c.fill();
  // tonearm
  const ax = px + pw - 34 * u, ay = py + 34 * u;
  const restA = Math.PI * 0.5, playA = Math.PI * 0.5 + 0.62, a = restA + (playA - restA) * REC.arm;
  const len = 190 * u, hx = ax + Math.cos(a) * len, hy = ay + Math.sin(a) * len;
  c.fillStyle = '#2a2a30'; c.beginPath(); c.arc(ax, ay, 18 * u, 0, Math.PI * 2); c.fill();
  c.strokeStyle = PAL.gold; c.lineWidth = 2 * u; c.stroke();
  c.lineCap = 'round'; c.strokeStyle = '#d8dce6'; c.lineWidth = 5 * u;
  c.beginPath(); c.moveTo(ax, ay); c.lineTo(hx, hy); c.stroke(); c.lineCap = 'butt';
  c.save(); c.translate(hx, hy); c.rotate(a + 0.4);
  c.fillStyle = '#9aa0ac'; c.fillRect(-6 * u, -9 * u, 22 * u, 18 * u);
  c.fillStyle = PAL.crimson; c.fillRect(10 * u, -4 * u, 6 * u, 8 * u);
  c.restore();
  c.fillStyle = '#9aa0ac'; c.beginPath(); c.arc(ax, ay, 7 * u, 0, Math.PI * 2); c.fill();
  // power light + speed
  const on = SAVE.music && AUDIO.ready && REC.arm > 0.9;
  c.fillStyle = on ? '#ff3a3a' : '#401010'; c.beginPath(); c.arc(px + pw - 26 * u, py + ph - 22 * u, 5 * u, 0, Math.PI * 2); c.fill();
  c.textAlign = 'right'; c.font = `600 ${10 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.7)';
  c.fillText(on ? '33⅓ RPM' : SAVE.music ? 'STANDBY' : 'MUSIC OFF', px + pw - 38 * u, py + ph - 18 * u);

  // ---- info about the centred record
  const song = recSong(), owned = recUnlocked(song.id);
  c.textAlign = 'center';
  c.font = `${26 * u}px ${F_DISPLAY}`; c.fillStyle = owned ? '#fff' : 'rgba(255,255,255,0.35)';
  c.fillText(owned ? song.title : 'LOCKED RECORD', W / 2, Y(356));
  c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = owned ? 'rgba(232,184,80,0.85)' : 'rgba(255,255,255,0.45)';
  c.fillText(owned ? song.style : 'WIN GAMES TO UNLOCK MORE MUSIC', W / 2, Y(376));

  // ---- the sleeve row (swipe, tap the side sleeves or use the arrows)
  const rowY = Y(470);
  const order = SONGS.map((s, i) => i).sort((a, b) => Math.abs(b - REC.pos) - Math.abs(a - REC.pos));
  for (const i of order) {
    const off = i - REC.pos, ad = Math.abs(off);
    if (ad > 2.6) continue;
    const size = (136 - Math.min(1, ad) * 40 - Math.max(0, ad - 1) * 14) * u;
    const x = W / 2 + Math.sign(off) * (Math.min(1, ad) * 112 + Math.max(0, ad - 1) * 54) * u - size / 2;
    const y = rowY - size / 2;
    c.save(); c.globalAlpha = clamp(1.25 - ad * 0.45, 0.25, 1);
    if (recUnlocked(SONGS[i].id)) {
      if (ad < 0.5) { c.shadowBlur = 24 * u; c.shadowColor = rgba(SONGS[i].color, 0.8); }
      c.drawImage(sleeveArt(SONGS[i].id, Math.round(136 * u)), x, y, size, size);
    } else drawLockedSleeve(c, x, y, size);
    c.restore();
    if (SONGS[i].id === SAVE.track && recUnlocked(SONGS[i].id)) {
      c.fillStyle = PAL.crimson; c.fillRect(x, y - 4 * u, size, 4 * u);
    }
    if (ad > 0.5 && ad < 1.5) S.buttons.push({ id: 'sleeve' + i, r: [x, y, size, size], fn: () => recStep(Math.sign(off)) });
  }
  if (REC.i > 0) button(c, 'recL', [6 * u, rowY - 22 * u, 36 * u, 44 * u], '◀', 14 * u, {}, () => recStep(-1));
  if (REC.i < SONGS.length - 1) button(c, 'recR', [W - 42 * u, rowY - 22 * u, 36 * u, 44 * u], '▶', 14 * u, {}, () => recStep(1));

  // ---- pick it
  const by = Y(566);
  if (owned && song.id !== SAVE.track) {
    button(c, 'spin', [56 * u, by, W - 112 * u, 54 * u], 'SPIN IT', 26 * u, { hot: true }, () => {
      SAVE.track = song.id; saveNow(); sfx('rank'); buzz(20);
      if (MUSIC.songId !== song.id) musicStart(song.id);
      popup('NOW SPINNING', W / 2, Y(540), PAL.goldLight, 26 * u, 1.1, null, 'rec');
      burst(W / 2, rowY, 40, [PAL.gold, PAL.goldLight, song.color], 300, 2, 200, 1);
    });
  } else {
    c.textAlign = 'center'; c.font = `600 ${14 * u}px ${F_UI}`;
    if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
    c.fillStyle = owned ? PAL.gold : 'rgba(255,255,255,0.35)';
    c.fillText(owned ? '♪ NOW SPINNING ♪' : 'LOCKED', W / 2, by + 32 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  const have = SONGS.filter(s => recUnlocked(s.id)).length;
  c.textAlign = 'center'; c.font = `500 ${11 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillText(`${have} / ${SONGS.length} RECORDS` + (have < SONGS.length ? '  •  EVERY WIN UNLOCKS SOMETHING NEW' : '  •  COLLECTION COMPLETE'), W / 2, by + 84 * u);
  drawParticles(c);
  drawPopups(c);
}

// ================================================================== winning
function startWin() {
  S.timer = false; S.auto = false;
  const secs = Math.floor(S.elapsed);
  const isBest = recordWin(S.gameDiff, secs);
  S.win = new WinShow(secs, S.game.moves, isBest);
  emberBoost = 5;
  sfx('win', 1);
  musicDuck(5);
  buzz([60, 50, 60, 50, 60, 120, 260, 90, 120, 60, 420]);
}

function endWinShow() { S.win = null; emberBoost = 1; S.game = null; }

function grade(secs, peak) {
  let s = peak;
  if (secs < 150) s += 2; else if (secs < 300) s += 1; else if (secs > 720) s -= 1;
  if (S.gameDiff.id === 'legend' || S.gameDiff.id === 'inferno') s += 1;
  return clamp(s, 0, 6);
}

// The victory show: flash, shockwave, slammed banner, bouncing card cascade with
// trails, fireworks, then the results card.
class WinShow {
  constructor(secs, moves, isBest) {
    this.start = S.now; this.secs = secs; this.moves = moves; this.isBest = isBest;
    this.hidden = new Set();
    this.queue = [];
    for (let r = 13; r >= 1; r--) for (let s = 0; s < 4; s++) this.queue.push(s * 13 + r - 1);
    this.bouncers = [];
    this.launchT = 0.7; this.fireT = 0.25;
    this.gradeIdx = grade(secs, S.style.peak);
    this.headline = pick(['SINFULLY STYLISH!', 'UNSTOPPABLE!', 'PURE HELLFIRE!', 'ABSOLUTE LEGEND!', 'DEVILISHLY SMOOTH!']);
    // final score: card points (already x style rank) + difficulty bonus - time penalty; can go negative
    this.cardPts = S.game.score;
    this.bonus = S.gameDiff.bonus || 0;
    this.timePen = secs * CFG.scoreTimePenalty;
    this.final = this.cardPts + this.bonus - this.timePen;
    this.counted = false;
    // every win unlocks the next item; it's saved right away, then revealed after the results slide in
    this.unlock = grantNextUnlock();
    this.revealAt = 6.0; // after the final score has counted up
    this.board = recordScore({ score: this.final, grade: STYLE_LETTERS[this.gradeIdx], diff: S.gameDiff.id, secs });
    this.revealDone = !this.unlock;
    this.revealFx = 0; // which reveal effects have fired
    this.resize();
    FX.flash = 1.1; FX.flashColor = '#fff4e0'; FX.shake = 22;
    for (let k = 0; k < 4; k++) {
      const p = foundationPos(k);
      burst(p.x + L.cw / 2, p.y + L.ch / 2, 50, [PAL.gold, PAL.goldLight, PAL.crimson, '#ffffff'], 520, 2.4, 600, 1.3);
    }
  }

  // trails live in a half-resolution buffer so the per-frame fade stays cheap
  resize() { this.trail = canvas(L.W / 2, L.H / 2); this.tc = this.trail.getContext('2d'); }
  get t() { return S.now - this.start; }

  update(dt) {
    const u = L.u;
    this.launchT -= dt;
    if (this.launchT <= 0 && this.queue.length) {
      this.launchT = 0.085;
      const card = this.queue.shift();
      this.hidden.add(card);
      const p = foundationPos(suitOf(card));
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.bouncers.push({ card, x: p.x, y: p.y, vx: dir * rand(110, 370) * u, vy: -Math.random() * 520 * u });
      if (Math.random() < 0.33) sfx('found' + Math.floor(Math.random() * 16), 0.3);
    }
    const floor = L.H - L.safeBottom - L.ch, grav = 1500 * u, tc = this.tc;
    tc.globalCompositeOperation = 'destination-out';
    tc.fillStyle = 'rgba(0,0,0,0.06)'; tc.fillRect(0, 0, this.trail.width, this.trail.height);
    tc.globalCompositeOperation = 'source-over';
    for (let i = this.bouncers.length - 1; i >= 0; i--) {
      const b = this.bouncers[i];
      for (let s = 0; s < 3; s++) {
        const h = dt / 3;
        b.vy += grav * h; b.x += b.vx * h; b.y += b.vy * h;
        if (b.y > floor) {
          b.y = floor; b.vy = -Math.abs(b.vy) * 0.78;
          if (Math.abs(b.vy) < 120 * u) b.vy = -rand(380, 640) * u;
        }
        tc.drawImage(face(b.card), b.x / 2, b.y / 2, L.cw / 2, L.ch / 2);
      }
      if (b.x < -L.cw * 1.2 || b.x > L.W + L.cw * 0.2) this.bouncers.splice(i, 1);
    }
    if (this.unlock && !this.revealDone) {
      const rt = this.t - this.revealAt;
      if (rt > 0 && this.revealFx === 0) { this.revealFx = 1; sfx('rank', 0.9); }
      if (rt > 1.2 && this.revealFx === 1) {
        this.revealFx = 2;
        sfx('unlock', 1); sfx('boom', 0.6); buzz([40, 40, 120]);
        FX.flash = 0.45; FX.flashColor = '#fff1b0'; FX.shake = 10;
        burst(L.W / 2, L.H * 0.44, 90, [PAL.gold, PAL.goldLight, PAL.crimson, '#ffffff'], 560, 2.6, 300, 1.4);
        // a new track plays straight away (the needle drops as the record slides out)
        if (this.unlock.startsWith('track:')) { sfx('needle', 0.8); musicStart(this.unlock.split(':')[1]); }
      }
    }
    this.fireT -= dt;
    if (this.fireT <= 0) {
      this.fireT = this.t < 6 ? 0.32 : 0.8;
      const pals = [[PAL.gold, PAL.goldLight, '#ffffff'], [PAL.crimson, '#ff4a4a', '#ffc0c0'], ['#ff2bd6', '#00e5ff', '#ffffff'], ['#ff6a1a', '#ffd84a', PAL.crimson]];
      const x = L.W * rand(0.12, 0.88), y = L.H * rand(0.1, 0.48);
      burst(x, y, 70, pick(pals), 340, 2.0, 260, 1.6);
      burst(x, y, 18, ['#ffffff'], 120, 1.2, 100, 0.6);
      sfx('boom', rand(0.45, 0.75));
      if (this.t < 6 && Math.random() < 0.33) FX.shake = Math.max(FX.shake, 5);
    }
  }

  drawBehind(c) {
    c.drawImage(this.trail, 0, 0, L.W, L.H);
    for (const b of this.bouncers) c.drawImage(face(b.card), b.x, b.y);
  }

  drawOverlay(c) {
    const u = L.u, W = L.W, H = L.H, t = this.t;
    if (t < 1.2) {
      for (let k = 0; k < 3; k++) {
        const tt = t - k * 0.12;
        if (tt <= 0) continue;
        c.lineWidth = Math.max(1, 14 - tt * 10) * u;
        c.strokeStyle = rgba(k === 1 ? PAL.gold : PAL.crimson, 1 - tt / 1.2);
        c.beginPath(); c.arc(W / 2, H * 0.4, tt * Math.max(W, H) * 1.1, 0, Math.PI * 2); c.stroke();
      }
    }
    // slammed headline
    const slamT = Math.min(1, t / 0.35);
    const scale = slamT < 1 ? 3.5 - 2.5 * slamT : 1 + 0.12 * Math.exp(-(t - 0.35) * 6) * Math.sin((t - 0.35) * 30);
    const alpha = t < 3.2 ? 1 : clamp(1 - (t - 3.2) / 0.5, 0, 1);
    if (alpha > 0) {
      c.save();
      c.globalAlpha = alpha;
      c.translate(W / 2, H * 0.4); c.rotate(-6 * Math.PI / 180); c.scale(scale, scale);
      c.fillStyle = 'rgba(176,0,30,0.9)';
      c.beginPath(); c.moveTo(-W * 0.7, -44 * u); c.lineTo(W * 0.7, -56 * u); c.lineTo(W * 0.7, 22 * u); c.lineTo(-W * 0.7, 32 * u); c.closePath(); c.fill();
      c.textAlign = 'center'; c.font = `${54 * u}px ${F_DISPLAY}`;
      c.lineJoin = 'round'; c.lineWidth = 7 * u; c.strokeStyle = '#000';
      c.strokeText('VICTORY', 0, 0);
      c.shadowBlur = 16 * u; c.shadowColor = '#ff2a10';
      c.fillStyle = goldGrad(c, -48 * u, 0);
      c.fillText('VICTORY', 0, 0);
      c.shadowBlur = 0;
      c.font = `700 ${20 * u}px ${F_SERIF}`; c.fillStyle = '#fff';
      c.fillText(this.headline, 0, 26 * u);
      c.restore();
    }
    if (t > 3) this.drawResults(c, t);
    if (this.unlock && !this.revealDone && t > this.revealAt) this.drawReveal(c, t - this.revealAt);
  }

  // "NEW CARD BACK!": dim the screen, spin rays, flip the new deck in, slam the banner, offer EQUIP
  drawReveal(c, rt) {
    const u = L.u, W = L.W, H = L.H, cx = W / 2, cy = H * 0.44;
    const [type, rawId] = this.unlock.split(':'), id = type === 'back' ? +rawId : rawId;
    c.fillStyle = `rgba(4,0,2,${Math.min(0.88, rt * 3)})`; c.fillRect(0, 0, W, H);
    // light rays
    const rs = Math.min(1, rt / 0.6);
    c.save(); c.translate(cx, cy); c.rotate(rt * 0.35); c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 16; k++) {
      c.rotate(Math.PI / 8);
      c.fillStyle = k % 2 ? 'rgba(232,184,80,0.10)' : 'rgba(200,16,46,0.14)';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-40 * u * rs, -H * rs); c.lineTo(40 * u * rs, -H * rs); c.closePath(); c.fill();
    }
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 160 * u);
    halo.addColorStop(0, `rgba(255,160,60,${0.45 * rs})`); halo.addColorStop(1, 'rgba(255,60,0,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(0, 0, 160 * u, 0, Math.PI * 2); c.fill();
    c.restore();
    const p = Math.min(1, rt / 1.2), ease = 1 - Math.pow(1 - p, 3);
    const wobble = p >= 1 ? 1 + 0.08 * Math.exp(-(rt - 1.2) * 8) * Math.sin((rt - 1.2) * 30) : 1;
    let h, banner, name, sub, left, yes, onYes;
    if (type === 'back') {
      // the card flies up spinning (padlock side / deck side), then lands face up with a little wobble
      const img = bigBack(id), w = img.width; h = img.height;
      const sx = Math.cos(ease * Math.PI * 6), scale = (0.35 + 0.65 * ease) * wobble;
      c.save(); c.translate(cx, cy + (1 - ease) * H * 0.5); c.scale(Math.max(0.03, Math.abs(sx)) * scale, scale);
      if (sx >= 0) { c.shadowBlur = 30 * u; c.shadowColor = 'rgba(255,80,40,0.9)'; c.drawImage(img, -w / 2, -h / 2); }
      else drawLocked(c, -w / 2, -h / 2, w, h);
      c.restore();
      banner = 'NEW CARD BACK!'; name = BACK_NAMES[id]; left = lockedCount('back');
      sub = left ? `${left} MORE DECKS TO UNLOCK` : 'EVERY DECK UNLOCKED!';
      yes = 'EQUIP'; onYes = () => { S.back = id; SAVE.back = id; saveNow(); };
    } else if (type === 'table') {
      // the table flies in like a framed painting, spinning, then lands with a wobble
      const img = tableThumb(id, Math.round(150 * u)), w = img.width; h = img.height;
      const sx = Math.cos(ease * Math.PI * 4), scale = (0.35 + 0.65 * ease) * wobble;
      c.save(); c.translate(cx, cy + (1 - ease) * H * 0.5); c.scale(Math.max(0.03, Math.abs(sx)) * scale, scale);
      if (sx >= 0) {
        c.shadowBlur = 30 * u; c.shadowColor = rgba(TABLES[id].glow, 0.9);
        c.fillStyle = lin(c, 0, -h / 2, 0, h / 2, [PAL.goldLight, PAL.gold, PAL.goldDark]);
        c.fillRect(-w / 2 - 8 * u, -h / 2 - 8 * u, w + 16 * u, h + 16 * u);
        c.shadowBlur = 0; c.drawImage(img, -w / 2, -h / 2);
      } else drawLocked(c, -w / 2, -h / 2, w, h);
      c.restore();
      banner = 'NEW TABLE!'; name = TABLES[id].name; left = lockedCount('table');
      sub = left ? `${left} MORE TABLES TO UNLOCK` : 'EVERY TABLE UNLOCKED!';
      yes = 'EQUIP'; onYes = () => setTable(id);
    } else {
      // the sleeve flies up, then the record slides out of it, spinning
      const song = SONGS.find(s => s.id === id), size = Math.round(170 * u); h = size;
      const sl = sleeveArt(id, size), disc = discArt(id, Math.round(size * 0.96));
      const out = clamp((rt - 1.0) / 0.6, 0, 1), oe = 1 - Math.pow(1 - out, 3);
      const y = cy + (1 - ease) * H * 0.5, sc = (0.35 + 0.65 * ease) * wobble;
      c.save(); c.translate(cx - oe * size * 0.28, y); c.scale(sc, sc);
      c.save(); c.translate(oe * size * 0.56, 0); c.rotate(rt * 3.5);
      c.drawImage(disc, -disc.width / 2, -disc.height / 2); c.restore();
      c.shadowBlur = 30 * u; c.shadowColor = rgba(song.color, 0.9);
      c.drawImage(sl, -size / 2, -size / 2);
      c.restore();
      banner = 'NEW TRACK!'; name = song.title; left = lockedCount('track');
      sub = song.style + (left ? `  •  ${left} MORE` : '');
      yes = 'PLAY IT'; onYes = () => { SAVE.track = id; saveNow(); };
    }
    drawParticles(c);
    if (rt > 1.2) {
      const bt = Math.min(1, (rt - 1.2) / 0.25), bs = 2.6 - 1.6 * bt;
      c.save(); c.translate(cx, cy - h / 2 - 40 * u); c.rotate(-4 * Math.PI / 180); c.scale(bs, bs); c.globalAlpha = bt;
      c.fillStyle = 'rgba(176,0,30,0.92)';
      c.beginPath(); c.moveTo(-W * 0.48, -30 * u); c.lineTo(W * 0.48, -36 * u); c.lineTo(W * 0.48, 12 * u); c.lineTo(-W * 0.48, 16 * u); c.closePath(); c.fill();
      c.textAlign = 'center'; c.font = `${34 * u}px ${F_DISPLAY}`;
      c.lineJoin = 'round'; c.lineWidth = 6 * u; c.strokeStyle = '#000'; c.strokeText(banner, 0, 0);
      c.fillStyle = goldGrad(c, -30 * u, 0); c.fillText(banner, 0, 0);
      c.restore();
      c.textAlign = 'center'; c.font = `700 ${22 * u}px ${F_SERIF}`; c.fillStyle = '#fff';
      if ('letterSpacing' in c) c.letterSpacing = (4 * u) + 'px';
      c.globalAlpha = bt; c.fillText(name, cx, cy + h / 2 + 36 * u); c.globalAlpha = 1;
      if ('letterSpacing' in c) c.letterSpacing = '0px';
      c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText(sub, cx, cy + h / 2 + 56 * u);
    }
    if (rt > 1.7) {
      const by = cy + h / 2 + 76 * u;
      button(c, 'equip', [30 * u, by, W / 2 - 36 * u, 54 * u], yes, 22 * u, { hot: true }, () => {
        onYes(); sfx('rank'); this.revealDone = true;
      });
      button(c, 'keep', [W / 2 + 6 * u, by, W / 2 - 36 * u, 54 * u], 'KEEP CURRENT', 15 * u, {}, () => {
        this.revealDone = true; sfx('flip');
        if (type === 'track') musicStart(SAVE.track);
      });
    }
  }

  drawResults(c, t) {
    const u = L.u, pan = panelBegin(c), W = pan.W;
    const pt = Math.min(1, (t - 3) / 0.45), ease = 1 - Math.pow(1 - pt, 3);
    const ph = 380 * u, top = L.H - L.safeBottom - (ph + 20 * u) * ease;
    rrect(c, 14 * u, top, W - 28 * u, ph, 12 * u);
    c.fillStyle = lin(c, 0, top, 0, top + ph, ['rgba(32,0,8,0.94)', 'rgba(8,2,4,0.97)']); c.fill();
    c.strokeStyle = PAL.gold; c.lineWidth = 2 * u; c.stroke();
    c.textAlign = 'center';
    c.font = `600 ${13 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.75)';
    if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
    c.fillText(S.gameDiff.title + ' CLEARED', W / 2, top + 28 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // grade
    const gl = STYLE_LETTERS[this.gradeIdx], gp = 1 + 0.05 * Math.sin(S.now * 6);
    c.font = `${84 * u * gp}px ${F_DISPLAY}`;
    c.lineJoin = 'round'; c.lineWidth = 8 * u; c.strokeStyle = '#1a0004';
    c.strokeText(gl, W / 2, top + 104 * u);
    c.shadowBlur = 24 * u; c.shadowColor = STYLE_COLORS[this.gradeIdx];
    c.fillStyle = fireGrad(c, top + 40 * u, top + 104 * u);
    c.fillText(gl, W / 2, top + 104 * u);
    c.shadowBlur = 0;
    c.font = `600 ${13 * u}px ${F_UI}`; c.fillStyle = STYLE_COLORS[this.gradeIdx];
    if ('letterSpacing' in c) c.letterSpacing = (4 * u) + 'px';
    c.fillText(STYLE_NAMES[this.gradeIdx], W / 2, top + 126 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // the breakdown, one line at a time
    const lines = [
      ['CARD POINTS', '+' + fmtNum(this.cardPts), '#fff'],
      [S.gameDiff.title + ' BONUS', '+' + fmtNum(this.bonus), PAL.goldLight],
      [`TIME ${fmtTime(this.secs)} \u00D7 ${CFG.scoreTimePenalty}`, '\u2212' + fmtNum(this.timePen), '#ff6a6a'],
    ];
    lines.forEach(([k, v, col], i) => {
      const lt = clamp((t - 3.3 - i * 0.25) / 0.2, 0, 1);
      if (!lt) return;
      c.globalAlpha = lt;
      const y = top + (156 + i * 22) * u;
      c.textAlign = 'left'; c.font = `500 ${13 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.65)'; c.fillText(k, 40 * u, y);
      c.textAlign = 'right'; c.font = `600 ${16 * u}px ${F_UI}`; c.fillStyle = col; c.fillText(v, W - 40 * u, y);
      c.globalAlpha = 1;
    });
    c.strokeStyle = 'rgba(232,184,80,0.4)'; c.lineWidth = u;
    c.beginPath(); c.moveTo(40 * u, top + 210 * u); c.lineTo(W - 40 * u, top + 210 * u); c.stroke();
    // final score counts up, then pops
    const ct = clamp((t - 4.1) / 1.2, 0, 1), shown = this.final * (1 - Math.pow(1 - ct, 3));
    if (ct >= 1 && !this.counted) {
      this.counted = true;
      sfx('rank', 0.8);
      burst(pan.x0 + W / 2, top + 258 * u, 30, [PAL.gold, PAL.goldLight, '#ffffff'], 260, 1.8, 200, 0.9);
    }
    const pop = this.counted ? 1 + 0.12 * Math.exp(-(t - 5.3) * 6) : 1;
    c.textAlign = 'center'; c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.8)';
    if ('letterSpacing' in c) c.letterSpacing = (4 * u) + 'px';
    c.fillText('FINAL SCORE', W / 2, top + 228 * u);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.save(); c.translate(W / 2, top + 272 * u); c.scale(pop, pop);
    c.textAlign = 'center'; c.font = `${40 * u}px ${F_DISPLAY}`;
    c.lineWidth = 6 * u; c.strokeStyle = '#000'; c.strokeText(fmtNum(shown), 0, 0);
    c.fillStyle = this.final < 0 ? lin(c, 0, -36 * u, 0, 0, ['#ffd0d0', '#ff3040']) : goldGrad(c, -36 * u, 0);
    c.fillText(fmtNum(shown), 0, 0);
    c.restore();
    const st = stat(S.gameDiff);
    c.textAlign = 'center';
    const place = this.board.place;
    if (this.counted && place >= 0) {
      c.font = `${17 * u}px ${F_DISPLAY}`;
      c.fillStyle = rgba(place === 0 ? PAL.goldLight : '#ffffff', 0.65 + 0.35 * Math.sin(S.now * 10));
      c.fillText(place === 0 ? 'NEW HIGH SCORE!' : `#${place + 1} IN THE HALL OF INFAMY`, W / 2, top + 298 * u);
    } else if (this.isBest) {
      c.font = `${16 * u}px ${F_DISPLAY}`;
      c.fillStyle = rgba(PAL.goldLight, 0.6 + 0.4 * Math.sin(S.now * 10));
      c.fillText(`NEW BEST TIME!   \u2022   ${this.moves} MOVES`, W / 2, top + 298 * u);
    } else {
      c.font = `500 ${12 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText(`${this.moves} MOVES   \u2022   BEST ${fmtTime(st.best)}   \u2022   STREAK ${st.streak}`, W / 2, top + 298 * u);
    }
    if (pt >= 1 && this.revealDone && this.counted && this.board.place >= 0) {
      button(c, 'claim', [30 * u, top + 312 * u, W - 60 * u, 56 * u], 'ENTER YOUR NAME  ▸', 22 * u, { hot: true }, () => {
        const info = { id: this.board.id, place: this.board.place, score: this.final, grade: STYLE_LETTERS[this.gradeIdx], next: {} };
        endWinShow(); openNameEntry(info);
      });
    } else if (pt >= 1 && this.revealDone && this.board.place < 0) {
      button(c, 'again', [30 * u, top + 312 * u, W / 2 - 36 * u, 56 * u], 'DEAL AGAIN', 21 * u, { hot: true }, () => { endWinShow(); startDealing(); });
      button(c, 'wmenu', [W / 2 + 6 * u, top + 312 * u, W / 2 - 36 * u, 56 * u], 'MENU', 18 * u, {}, toTitle);
    }
    panelEnd(c, pan);
  }
}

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
resize();
// redraw card art once the bundled fonts arrive (canvas text can't use a font before it loads)
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { ART = makeArt(L.cw, L.ch); REC_ART.clear(); BIG.w = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden) last = 0; });
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.HELLFIRE = {
  S, L, FX,
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  tap(x, y) { onDown(x, y); onUp(x, y); },
  drag(x0, y0, x1, y1) { onDown(x0, y0); onMove((x0 + x1) / 2, (y0 + y1) / 2); onMove(x1, y1); onUp(x1, y1); },
  splashGo, openSettings, closeSettings, hitCard, steamArtwork,
  startDealing, beginGame, startWin, checkFail, openBoard, closeBoard, openNameEntry, nameStep, confirmName, useHint, retryDeal, failUndo, undo, tapStock, toTitle, targetFor, openRecords, closeRecords, recStep,
};
