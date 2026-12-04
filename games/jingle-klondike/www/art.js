'use strict';
// Jingle Klondike: everything you see, plus input and the main loop.
// Layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const PAL = {
  crimson: '#c8102e', blood: '#6a0010', gold: '#e8b850', goldLight: '#fff1b0', goldDark: '#8c5a10',
  ivory: '#fbf5e6', ivoryDark: '#e6d9bc', ink: '#16121a', redInk: '#c0102a', night: '#04100a',
};
const F_DISPLAY = '"New Rocker", "Cinzel", serif';
const F_SERIF = '"Cinzel", serif';
const F_UI = '"Oswald", "Roboto Condensed", sans-serif';
const BACK_NAMES = ['CRIMSON COAT', 'OBSIDIAN EDGE', 'YULE FIRE', 'GILDED STAR', 'NEON REINDEER'];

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
  screen: 'title',          // title | dealing | playing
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
const L = { W: 1, H: 1, u: 1, dpr: 1, safeTop: 0, safeBottom: 0, cw: 1, ch: 1, gap: 1, colX: [], hudTop: 0, topY: 0, tabY: 0, bottom: 0,
  downStep: new Array(7).fill(0), upStep: new Array(7).fill(0) };
let ART = null, BG = null;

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
  L.u = Math.min(L.W / 360, (L.H - L.safeTop - L.safeBottom) / 740);
  const u = L.u;
  L.gap = L.W * 0.014;
  L.cw = Math.floor((L.W - L.gap * 8) / 7);
  L.ch = Math.floor(L.cw * 1.42);
  for (let i = 0; i < 7; i++) L.colX[i] = L.gap + i * (L.cw + L.gap);
  L.hudTop = L.safeTop + 6 * u;
  L.topY = L.hudTop + 62 * u;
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
const festGrad = (c, top, bottom) => lin(c, 0, top, 0, bottom, [[0, '#ffffff'], [0.35, '#ff6a6a'], [0.7, '#d4102a'], [1, '#7a0012']]);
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
  starPath(c, cx, cy, rr, 5, 0.42); c.stroke();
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
const FX = { parts: [], pops: [], shake: 0, flash: 0, flashColor: '#fff4e0' };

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
function popup(text, x, y, color, size, life = 1.1, sub = null, tag = null) {
  if (tag) FX.pops = FX.pops.filter(p => p.tag !== tag);
  FX.pops.push({ text, x, y, color, size, life, max: life, sub, tag });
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
    p.life -= dt; p.y -= 40 * L.u * dt;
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

function drawPopups(c) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  for (const p of FX.pops) {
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

// falling snow (the win show whips it into a blizzard with emberBoost). Near flakes are bigger and faster;
// a few big ones are drawn as little six-armed crystals.
const EMBERS = Array.from({ length: 70 }, () => {
  const z = Math.random();
  return { x: Math.random(), y: Math.random(), sp: 0.025 + z * 0.06, ph: Math.random() * 6.28, sz: 0.5 + z * 1.9, rot: Math.random() * 6.28, crystal: z > 0.86 };
});
let emberBoost = 1;
function updateEmbers(dt) {
  for (const e of EMBERS) {
    e.y += e.sp * dt * emberBoost; e.ph += dt * (0.8 + e.sp * 10); e.rot += dt * 0.6;
    if (e.y > 1.02) { e.y = -0.02; e.x = Math.random(); }
  }
}
function drawEmbers(c) {
  const { W, H, u } = L, tfx = TABLES[SAVE.table] || TABLES.altar;
  for (const e of EMBERS) {
    const x = (e.x + 0.02 * Math.sin(e.ph)) * W, y = e.y * H, a = 0.35 + e.sz * 0.25;
    if (e.crystal) {
      c.save(); c.translate(x, y); c.rotate(e.rot);
      c.fillStyle = rgba(tfx.glow, 0.12); c.beginPath(); c.arc(0, 0, e.sz * u * 4, 0, Math.PI * 2); c.fill();
      snowflake(c, 0, 0, e.sz * u * 2.6, rgba(tfx.core, 0.9), 0.9 * u);
      c.restore();
    } else {
      c.fillStyle = rgba(tfx.core, a); c.beginPath(); c.arc(x, y, e.sz * u, 0, Math.PI * 2); c.fill();
    }
  }
}

// ================================================================== reindeer
// A reindeer seen from the side, facing right, centred on its body; s = body length.
// pose: 'stand', 'graze' (head down) or a number (gallop phase, for flying).
function reindeer(c, x, y, s, color, pose = 'stand') {
  c.save(); c.translate(x, y);
  c.fillStyle = color; c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round';
  const graze = pose === 'graze', run = typeof pose === 'number' ? pose : null;
  c.beginPath(); c.ellipse(0, 0, s * 0.5, s * 0.2, 0, 0, Math.PI * 2); c.fill();         // body
  c.beginPath(); c.ellipse(s * 0.32, -s * 0.06, s * 0.2, s * 0.17, 0, 0, Math.PI * 2); c.fill(); // chest
  // neck and head
  const hx = graze ? s * 0.62 : s * 0.6, hy = graze ? s * 0.35 : -s * 0.46;
  c.lineWidth = s * 0.16; c.beginPath(); c.moveTo(s * 0.36, -s * 0.08); c.lineTo(hx - s * 0.04, hy); c.stroke();
  c.save(); c.translate(hx, hy); c.rotate(graze ? 1.2 : 0.35);
  c.beginPath(); c.ellipse(s * 0.06, 0, s * 0.15, s * 0.075, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(-s * 0.06, -s * 0.04); c.lineTo(-s * 0.16, -s * 0.12); c.lineTo(-s * 0.03, -s * 0.08); c.fill(); // ear
  // antlers: two branching beams sweeping back
  c.lineWidth = s * 0.035;
  for (const [ox, sc] of [[0, 1], [s * 0.05, 0.85]]) {
    c.save(); c.translate(-s * 0.02 + ox, -s * 0.06); c.scale(sc, sc);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-s * 0.12, -s * 0.2, -s * 0.06, -s * 0.42);
    c.moveTo(-s * 0.07, -s * 0.14); c.lineTo(s * 0.06, -s * 0.24);
    c.moveTo(-s * 0.08, -s * 0.26); c.lineTo(-s * 0.2, -s * 0.36);
    c.moveTo(-s * 0.07, -s * 0.32); c.lineTo(s * 0.04, -s * 0.44);
    c.stroke(); c.restore();
  }
  c.restore();
  c.beginPath(); c.moveTo(-s * 0.48, -s * 0.08); c.lineTo(-s * 0.62, -s * 0.16); c.lineTo(-s * 0.5, 0); c.fill(); // tail
  // legs
  c.lineWidth = s * 0.07;
  const leg = (x0, a, knee) => {
    const l = s * 0.28, kx = x0 + Math.sin(a) * l, ky = s * 0.12 + Math.cos(a) * l;
    c.beginPath(); c.moveTo(x0, s * 0.1); c.lineTo(kx, ky); c.lineTo(kx + Math.sin(a + knee) * l, ky + Math.cos(a + knee) * l); c.stroke();
  };
  if (run === null) { for (const lx of [-0.34, -0.24, 0.26, 0.36]) leg(lx * s, 0, 0); }
  else {
    const sw = Math.sin(run) * 0.5;
    leg(-s * 0.32, -0.9 - sw, 0.9); leg(-s * 0.22, -0.7 - sw, 1.1); // back legs kick out behind
    leg(s * 0.3, 1.2 + sw, -1.6); leg(s * 0.4, 1.0 + sw, -1.3);     // front legs tucked forward
  }
  c.restore();
}

// Santa's sleigh and a team of reindeer gliding across the sky, glowing gold, leaving a sparkle trail.
const FLY = { start: -99, dur: 7, next: 4, dir: 1, y: 0.2 };
function flyStart(now) {
  if (now && S.now - FLY.start < FLY.dur) return;
  FLY.start = S.now; FLY.dir = Math.random() < 0.5 ? 1 : -1; FLY.y = 0.07 + Math.random() * 0.06;
  FLY.next = S.now + FLY.dur + 9 + Math.random() * 8;
}
function drawFlyover(c) {
  if ((S.screen === 'title' || S.screen === 'records') && S.now > FLY.next) flyStart();
  const p = (S.now - FLY.start) / FLY.dur;
  if (p < 0 || p > 1) return;
  const { W, H, u } = L, s = 30 * u, d = FLY.dir;
  const headX = d > 0 ? -60 * u + p * (W + 260 * u) : W + 60 * u - p * (W + 260 * u);
  const pathY = x => H * FLY.y + Math.sin((x / W) * Math.PI * 1.2 + 0.4) * 16 * u;
  const col = '#ffd98a';
  c.save(); if (S.screen === 'title' || S.screen === 'records') c.globalAlpha = 0.6;
  // sparkle trail
  for (let k = 0; k < 26; k++) {
    const tx = headX - d * (200 * u + k * 9 * u), ty = pathY(tx) + 10 * u + Math.sin(S.now * 9 + k) * 4 * u;
    const a = (1 - k / 26) * 0.8;
    starPath(c, tx, ty, (1 + (k % 3)) * 1.4 * u, 4, 0.3); c.fillStyle = rgba(k % 2 ? '#ffffff' : col, a); c.fill();
  }
  // sleigh
  const sx = headX - d * 180 * u, sy = pathY(sx);
  c.save(); c.translate(sx, sy); c.scale(d, 1); c.rotate(Math.cos((sx / W) * Math.PI * 1.2 + 0.4) * 0.15);
  c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 2 * u;
  c.beginPath(); c.moveTo(-24 * u, -4 * u); c.lineTo(14 * u, -4 * u); c.quadraticCurveTo(26 * u, -6 * u, 24 * u, -16 * u);
  c.lineTo(18 * u, -14 * u); c.lineTo(16 * u, 6 * u); c.lineTo(-20 * u, 6 * u); c.quadraticCurveTo(-28 * u, 4 * u, -24 * u, -4 * u); c.fill();
  c.beginPath(); c.moveTo(-26 * u, 12 * u); c.lineTo(22 * u, 12 * u); c.quadraticCurveTo(30 * u, 12 * u, 28 * u, 4 * u); c.stroke(); // runner
  c.beginPath(); c.arc(-12 * u, -12 * u, 9 * u, 0, Math.PI * 2); c.fill();   // sack
  c.beginPath(); c.arc(4 * u, -12 * u, 6 * u, 0, Math.PI * 2); c.fill();     // driver
  c.beginPath(); c.moveTo(0, -17 * u); c.lineTo(8 * u, -17 * u); c.lineTo(2 * u, -27 * u); c.fill(); // hat
  c.restore();
  // reins and four reindeer, two by two
  c.strokeStyle = rgba(col, 0.6); c.lineWidth = u;
  c.beginPath(); c.moveTo(sx + d * 20 * u, sy - 8 * u); c.lineTo(headX, pathY(headX) - 4 * u); c.stroke();
  for (let k = 3; k >= 0; k--) {
    const rx = headX - d * (k * 38 * u + (k % 2) * 4 * u), ry = pathY(rx) - (k % 2) * 8 * u;
    c.save(); c.translate(rx, ry); c.scale(d, 1);
    c.rotate(Math.cos((rx / W) * Math.PI * 1.2 + 0.4) * 0.15 * d);
    reindeer(c, 0, 0, s, k % 2 ? 'rgba(255,217,138,0.75)' : col, S.now * 10 + k * 1.3);
    c.restore();
  }
  c.restore();
}

// ================================================================== game flow
function startDealing() {
  const g = S.game;
  if (g && !S.win && !g.isWon && g.moves > 0) recordLoss(S.gameDiff);
  S.screen = 'dealing';
  S.dealingSince = S.now; flyStart(true);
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
    popup('+' + fmtNum(pts), tp.x + L.cw / 2, tp.y + L.ch * 0.6, mult >= 16 ? STYLE_COLORS[S.style.rank] : PAL.goldLight,
      (15 + Math.min(6, S.style.rank) * 2) * u, 0.8, mult > 1 ? '\u00D7' + mult : null, 'pts');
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
    popup('x' + combo + ' COMBO', L.W / 2, L.tabY + L.ch * 0.4, '#ffd84a', 24 * u, 0.9, null, 'combo');
  }
  if (rankUp !== null) {
    popup(STYLE_LETTERS[rankUp], L.W / 2, L.H * 0.42, STYLE_COLORS[rankUp], 76 * u, 1.2, STYLE_NAMES[rankUp], 'rank');
    FX.shake = Math.max(FX.shake, 4 + rankUp * 2);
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

// ================================================================== drawing
function draw() {
  const c = ctx;
  S.buttons = [];
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (BG) c.drawImage(BG, 0, 0); else { c.fillStyle = PAL.night; c.fillRect(0, 0, L.W, L.H); }
  drawEmbers(c);
  drawFlyover(c);
  if (S.screen === 'title') drawTitle(c);
  else if (S.screen === 'board') drawBoard(c);
  else if (S.screen === 'name') drawNameEntry(c);
  else if (S.screen === 'records') drawRecords(c);
  else if (S.screen === 'dealing') drawDealing(c);
  else drawGame(c);
  if (FX.flash > 0) { c.fillStyle = rgba(FX.flashColor, Math.min(1, FX.flash)); c.fillRect(0, 0, L.W, L.H); }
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
  forEachCard(g, (ref, idx, card) => {
    if (drag && drag.cards.includes(card)) return;
    if (hidden && hidden.has(card)) return;
    if (ref === 'stock' && idx < g.stock.length - 3) return;
    if (ref[0] === 'f' && !S.win && idx < g.found[+ref[1]].length - 2) return;
    const p = S.pos.get(card);
    if (!p) return;
    const t = targetFor(ref, idx);
    if (Math.abs(p.x - t.x) + Math.abs(p.y - t.y) > L.ch * 0.3) { flying.push(card); return; }
    drawCard(c, card, p.x, p.y, false);
  });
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
// points land, with the multiplier badge on its corner
function drawScorePlate(c, g, y) {
  const u = L.u, cx = L.W / 2, rank = S.style.rank, p = S.scorePulse || 0;
  const r = [cx - 62 * u, y, 124 * u, 40 * u];
  slantPath(c, r);
  c.fillStyle = lin(c, 0, y, 0, y + 40 * u, ['#2a0a10', '#0a0306']); c.fill();
  c.save();
  c.shadowBlur = (6 + 14 * p) * u; c.shadowColor = p > 0.05 ? STYLE_COLORS[rank] : PAL.gold;
  c.strokeStyle = p > 0.05 ? rgba(STYLE_COLORS[rank], 0.6 + 0.4 * p) : PAL.gold; c.lineWidth = (1.6 + 1.4 * p) * u; c.stroke();
  c.restore();
  c.textAlign = 'center'; c.font = `600 ${8 * u}px ${F_UI}`; c.fillStyle = 'rgba(232,184,80,0.8)';
  if ('letterSpacing' in c) c.letterSpacing = (3 * u) + 'px';
  c.fillText('SCORE', cx + 2 * u, y + 11 * u);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const txt = fmtNum(Math.floor(S.scoreShown || 0)), sc = 1 + 0.22 * p;
  c.save(); c.translate(cx, y + 33 * u); c.scale(sc, sc);
  c.font = `${21 * u}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = 4 * u; c.strokeStyle = '#000'; c.strokeText(txt, 0, 0);
  if (p > 0.05) { c.shadowBlur = 14 * u * p; c.shadowColor = STYLE_COLORS[rank]; }
  c.fillStyle = goldGrad(c, -18 * u, 0); c.fillText(txt, 0, 0);
  c.restore();
  // multiplier badge
  const m = '\u00D7' + S.style.mult, b = [cx + 42 * u, y + 28 * u, 40 * u, 16 * u];
  slantPath(c, b); c.fillStyle = STYLE_COLORS[rank]; c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 1.2 * u; c.stroke();
  c.font = `700 ${11 * u}px ${F_UI}`; c.fillStyle = '#120006';
  c.fillText(m, b[0] + b[2] / 2, b[1] + 12.5 * u);
}

function drawHud(c, g) {
  // HINT button along the bottom, with its price on it
  if (!S.win && !S.fail) {
    const u = L.u, bw = 150 * u, bh = 38 * u;
    button(c, 'hint', [L.W / 2 - bw / 2, L.H - L.safeBottom - bh - 8 * u, bw, bh], 'HINT  \u2022  \u22121 RANK', 13 * u,
      { enabled: !busy() && !S.hint }, useHint);
  }
  const u = L.u, y = L.hudTop, W = L.W;
  button(c, 'menu', [8 * u, y + 2 * u, 52 * u, 30 * u], 'MENU', 12 * u, {}, toTitle);
  button(c, 'undo', [62 * u, y + 2 * u, 52 * u, 30 * u], 'UNDO', 12 * u, { enabled: g.canUndo && !busy() }, undo);
  // time and moves on a slim line underneath
  c.textAlign = 'left'; c.font = `600 ${11 * u}px ${F_UI}`; c.fillStyle = 'rgba(255,255,255,0.8)';
  c.fillText(fmtTime(S.elapsed), 12 * u, y + 50 * u);
  const tw = c.measureText(fmtTime(S.elapsed)).width;
  c.fillStyle = 'rgba(232,184,80,0.7)';
  c.fillText('  \u2022  ' + g.moves + (g.moves === 1 ? ' MOVE' : ' MOVES'), 12 * u + tw, y + 50 * u);
  drawScorePlate(c, g, y);

  // style rank letter, bar and name on the right
  const rank = S.style.rank, rx = W - 8 * u;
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
  c.fillText(AUDIO.ready ? song.title : 'TAP FOR SOUND', rb[0] + 40 * u, rb[1] + 18 * u, rb[2] - 72 * u);
  const eq = SAVE.music && AUDIO.ready ? [0, 1, 2].map(k => 3 + 5 * Math.abs(Math.sin(S.now * (5 + k * 2.3) + k))) : [2, 2, 2];
  c.fillStyle = 'rgba(232,184,80,0.75)';
  eq.forEach((hgt, k) => c.fillRect(rb[0] + rb[2] - 26 * u + k * 4 * u, rb[1] + 21 * u - hgt * u, 3 * u, hgt * u));

  // title
  const flicker = 0.85 + 0.15 * Math.sin(S.now * 7) * Math.sin(S.now * 13);
  c.textAlign = 'center';
  c.font = `${64 * u}px ${F_DISPLAY}`;
  c.lineJoin = 'round'; c.lineWidth = 7 * u; c.strokeStyle = '#06210f';
  c.strokeText('JINGLE', W / 2, Y(98));
  c.shadowBlur = 22 * u * flicker; c.shadowColor = '#ffc860';
  c.fillStyle = festGrad(c, Y(48), Y(100));
  c.fillText('JINGLE', W / 2, Y(98));
  c.shadowBlur = 0;
  // a holly sprig on the title, and a twinkling star
  const tw = c.measureText('JINGLE').width;
  holly(c, W / 2 - tw / 2 - 4 * u, Y(52), 30 * u);
  starPath(c, W / 2 + tw / 2 + 2 * u, Y(54), (7 + 2 * Math.sin(S.now * 4)) * u, 4, 0.25);
  c.fillStyle = '#fff6d0'; c.fill();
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
  button(c, 'board', [W / 2 - 92 * u, by + 66 * u, 184 * u, 30 * u], 'THE NICE LIST  ▸', 13 * u, {}, () => openBoard());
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
  // a spinning holly wreath with a red bow
  c.save(); c.translate(cx, cy); c.rotate(t * 0.9);
  for (let k = 0; k < 14; k++) {
    const a = k * Math.PI * 2 / 14;
    hollyLeaf(c, r * 0.5 * Math.cos(a), r * 0.5 * Math.sin(a), r * 0.32, a + 1.9, k % 2 ? '#1d8a3c' : '#14702c');
  }
  for (let k = 0; k < 7; k++) {
    const a = (k + 0.5) * Math.PI * 2 / 7, x = r * 0.52 * Math.cos(a), y = r * 0.52 * Math.sin(a);
    for (const [dx, dy] of [[0, 0], [0.07, 0.04], [-0.02, 0.08]]) {
      c.fillStyle = '#e0142a'; c.beginPath(); c.arc(x + dx * r, y + dy * r, r * 0.05, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
  // the bow stays upright at the bottom
  c.save(); c.translate(cx, cy + r * 0.62); c.fillStyle = '#d4102a';
  for (const sg of [-1, 1]) {
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(sg * r * 0.3, -r * 0.22, sg * r * 0.26, r * 0.06); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0, 0); c.lineTo(sg * r * 0.1, r * 0.3); c.lineTo(sg * r * 0.18, r * 0.26); c.closePath(); c.fill();
  }
  c.fillStyle = PAL.gold; c.beginPath(); c.arc(0, 0, r * 0.06, 0, Math.PI * 2); c.fill();
  c.restore();
  holly(c, cx, cy, r * 0.3);
  for (let k = 0; k < 5; k++) {
    c.save(); c.translate(cx, cy + r * 2.6);
    c.rotate(((k - 2) * 12 + Math.sin(t * 6 + k) * 6) * Math.PI / 180);
    c.drawImage(back(S.back), -L.cw / 2, -r * 1.2);
    c.restore();
  }
  fancyText(c, S.diff.verified ? 'WRAPPING A WINNABLE DEAL' : 'SHUFFLING PURE CHAOS', cx, cy - r - 32 * u, 22 * u, PAL.crimson);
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

function button(c, id, r, text, size, { enabled = true, hot = false } = {}, fn) {
  const u = L.u, [x, y, w, h] = r;
  const pressed = S.pressed === id && enabled;
  if (hot) {
    const pulse = 0.5 + 0.5 * Math.sin(S.now * 5);
    c.save(); c.shadowBlur = (12 + 10 * pulse) * u; c.shadowColor = '#ff2a10';
    slantPath(c, r); c.fillStyle = '#000'; c.fill(); c.restore();
  }
  slantPath(c, r);
  c.fillStyle = hot ? lin(c, 0, y, 0, y + h, [pressed ? '#600010' : '#d01030', '#500008']) : lin(c, 0, y, 0, y + h, [pressed ? '#500010' : '#2a1a1e', '#0e080a']);
  c.fill();
  c.lineWidth = 1.6 * u; c.strokeStyle = !enabled ? 'rgba(232,184,80,0.25)' : hot ? PAL.goldLight : 'rgba(232,184,80,0.75)';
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
  const b = [...S.buttons].reverse().find(b => inRect(b.r, x, y));
  S.pressed = b ? b.id : null;
  if (!S.pressed && S.screen === 'playing' && !busy()) pickUp(x, y);
}

function onMove(x, y) {
  const T = S.touch;
  if (!T.down) return;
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
  if (S.screen === 'name' && Math.abs(y - T.downY) > 30 * L.u && Math.abs(y - T.downY) > Math.abs(x - T.downX)) {
    const oy = Math.max(0, (L.H - L.safeTop - L.safeBottom - 740 * L.u) / 2) + L.safeTop;
    for (let i = 0; i < 3; i++) { const r = nameSlotRect(i, v => oy + v * L.u); if (T.downX >= r[0] - 8 * L.u && T.downX <= r[0] + r[2] + 8 * L.u) { nameStep(i, y < T.downY ? 1 : -1); break; } }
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

function pickUp(x, y) {
  const g = S.game, { cw, ch } = L;
  const hit = p => x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch;
  if (hit(stockPos())) { S.touch.stock = true; return; }
  if (g.waste.length) {
    const i = g.waste.length - 1, p = targetFor('waste', i);
    if (hit(p)) return grab('waste', i, p, x, y);
  }
  for (let s = 0; s < 4; s++) {
    if (!g.found[s].length) continue;
    const p = foundationPos(s);
    if (hit(p)) return grab('f' + s, g.found[s].length - 1, p, x, y);
  }
  for (let c = 0; c < 7; c++) {
    if (x < L.colX[c] || x > L.colX[c] + cw) continue;
    for (let i = g.tab[c].length - 1; i >= 0; i--) {
      const p = tableauPos(c, i);
      if (y >= p.y && y <= p.y + ch) { if (i >= g.down[c]) grab('t' + c, i, p, x, y); return; }
    }
  }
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
cv.addEventListener('pointermove', e => { onMove(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointerup', e => { onUp(...pt(e)); e.preventDefault(); });
cv.addEventListener('pointercancel', () => { S.touch.down = false; S.drag = null; S.pressed = null; });
window.addEventListener('keydown', e => {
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
  altar: { name: 'CHRISTMAS EVE', glow: '#ffd27a', core: '#ffffff' },
  marble: { name: 'BLACK MARBLE', glow: '#e8b850', core: '#fff1b0' },
  embers: { name: 'FIRESIDE', glow: '#ff7a2a', core: '#fff0d0' },
  stained: { name: 'CATHEDRAL GLASS', glow: '#9ab0ff', core: '#ffffff' },
  neon: { name: 'NEON NOEL', glow: '#ff2bd6', core: '#ffffff' },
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
  g.addColorStop(0, '#14472c'); g.addColorStop(0.5, '#0a2416'); g.addColorStop(1, PAL.night);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // a faint gold snow crystal in a double ring
  c.strokeStyle = 'rgba(255,214,120,0.09)'; c.lineWidth = 2.5 * u;
  const cx = W / 2, cy = H * 0.58, r = W * 0.42;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(cx, cy, r * 0.9, 0, Math.PI * 2); c.stroke();
  snowflake(c, cx, cy, r * 0.82, 'rgba(255,214,120,0.08)', 3 * u);
  // a row of pines along the bottom and a few stars
  const R = mulberry32(17);
  for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(255,250,220,${0.15 + R() * 0.35})`; c.beginPath(); c.arc(R() * W, R() * H * 0.5, (0.4 + R() * 0.9) * u, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = 'rgba(2,10,6,0.55)';
  for (let x = -20 * u; x < W + 20 * u; x += (26 + R() * 22) * u) {
    const h = (50 + R() * 60) * u, w = h * 0.42;
    c.beginPath(); c.moveTo(x - w, H); c.lineTo(x, H - h); c.lineTo(x + w, H); c.closePath(); c.fill();
  }
  // a little herd of reindeer grazing among them
  for (const [x, sz, flip, pose] of [[0.14, 40, 1, 'stand'], [0.3, 32, 1, 'graze'], [0.7, 42, -1, 'stand'], [0.87, 30, -1, 'graze']]) {
    c.save(); c.translate(W * x, H - sz * 0.62 * u); c.scale(flip, 1);
    reindeer(c, 0, 0, sz * u, 'rgba(200,230,210,0.2)', pose);
    c.restore();
  }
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
  fancyText(c, 'THE NICE LIST', W / 2 + 34 * u, Y(36), 25 * u, PAL.crimson);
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

// ---- little Christmas shapes, shared by sleeves, tables and effects
function starPath(c, x, y, r, points = 5, inner = 0.45, rot = -Math.PI / 2) {
  c.beginPath();
  for (let k = 0; k < points * 2; k++) {
    const a = rot + k * Math.PI / points, rr = k % 2 ? r * inner : r;
    k ? c.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)) : c.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  c.closePath();
}
function snowflake(c, x, y, r, color, width) {
  c.save(); c.translate(x, y); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    c.rotate(Math.PI / 3);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r);
    c.moveTo(0, -r * 0.55); c.lineTo(-r * 0.22, -r * 0.75); c.moveTo(0, -r * 0.55); c.lineTo(r * 0.22, -r * 0.75);
    c.moveTo(0, -r * 0.3); c.lineTo(-r * 0.14, -r * 0.42); c.moveTo(0, -r * 0.3); c.lineTo(r * 0.14, -r * 0.42);
    c.stroke();
  }
  c.restore();
}
function hollyLeaf(c, x, y, len, ang, color) {
  c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = color;
  const w = len * 0.32;
  c.beginPath(); c.moveTo(0, 0);
  for (let k = 1; k <= 3; k++) c.quadraticCurveTo(len * (k - 0.5) / 3, -w * 0.4, len * k / 3, -w * (k === 3 ? 0 : 1));
  for (let k = 3; k >= 1; k--) c.quadraticCurveTo(len * (k - 0.5) / 3, w * 0.4, len * (k - 1) / 3, k === 1 ? 0 : w);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = len * 0.03; c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.95, 0); c.stroke();
  c.restore();
}
function holly(c, x, y, s) {
  hollyLeaf(c, x, y, s, -2.5, '#1d8a3c'); hollyLeaf(c, x, y, s, -0.6, '#16702f');
  for (const [dx, dy] of [[-0.08, 0.06], [0.08, 0.07], [0, -0.04]]) {
    c.fillStyle = '#e0142a'; c.beginPath(); c.arc(x + dx * s, y + dy * s, s * 0.12, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x + dx * s - s * 0.04, y + dy * s - s * 0.04, s * 0.035, 0, Math.PI * 2); c.fill();
  }
}
function bellShape(c, x, y, s, fill) {
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(x - s * 0.5, y + s * 0.42);
  c.quadraticCurveTo(x - s * 0.36, y + s * 0.3, x - s * 0.34, y - s * 0.05);
  c.bezierCurveTo(x - s * 0.32, y - s * 0.5, x + s * 0.32, y - s * 0.5, x + s * 0.34, y - s * 0.05);
  c.quadraticCurveTo(x + s * 0.36, y + s * 0.3, x + s * 0.5, y + s * 0.42);
  c.closePath(); c.fill();
  c.beginPath(); c.arc(x, y + s * 0.46, s * 0.1, 0, Math.PI * 2); c.fill();
}
function rays(c, cx, cy, n, len, color, width = 0.5) {
  c.fillStyle = color;
  for (let k = 0; k < n; k++) {
    const a = k * Math.PI * 2 / n, b = (k + width) * Math.PI * 2 / n;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + len * Math.cos(a), cy + len * Math.sin(a)); c.lineTo(cx + len * Math.cos(b), cy + len * Math.sin(b)); c.closePath(); c.fill();
  }
}
function dots(c, s, n, seed, color, rMax) {
  const R = mulberry32(seed); c.fillStyle = color;
  for (let k = 0; k < n; k++) { c.beginPath(); c.arc(R() * s, R() * s, s * rMax * (0.3 + R() * 0.7), 0, Math.PI * 2); c.fill(); }
}

const SLEEVE_MOTIF = {
  // two golden sleigh bells with a red bow, speeding past
  sleigh(c, s) {
    c.fillStyle = lin(c, 0, 0, s, s, ['#d4202c', '#5a0612']); c.fillRect(0, 0, s, s);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    for (const y of [0.22, 0.34, 0.6, 0.7]) c.fillRect(0, y * s, s * 0.35, s * 0.012);
    dots(c, s, 30, 3, 'rgba(255,255,255,0.7)', 0.008);
    for (const [x, y, r] of [[0.4, 0.5, 0.17], [0.62, 0.44, 0.15]]) {
      const g = c.createRadialGradient(x * s - r * s * 0.3, y * s - r * s * 0.3, 0, x * s, y * s, r * s);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.5, '#e8b850'); g.addColorStop(1, '#7a4a08');
      c.fillStyle = g; c.beginPath(); c.arc(x * s, y * s, r * s, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3a2004'; c.fillRect(x * s - r * s * 0.6, y * s + r * s * 0.15, r * s * 1.2, r * s * 0.12);
      c.beginPath(); c.arc(x * s, y * s + r * s * 0.5, r * s * 0.14, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#1d8a3c';
    for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.51, s * 0.28); c.quadraticCurveTo(s * (0.51 + sg * 0.14), s * 0.12, s * (0.51 + sg * 0.16), s * 0.3); c.closePath(); c.fill(); }
    c.beginPath(); c.arc(s * 0.51, s * 0.28, s * 0.035, 0, Math.PI * 2); c.fill();
  },
  // a holly sprig over a synthwave sun and a neon grid
  halls(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#12062a', '#4a0f5a', '#0c2a1a']); c.fillRect(0, 0, s, s);
    const sun = lin(c, 0, s * 0.18, 0, s * 0.62, ['#ffe06a', '#ff4fd8']);
    c.save(); c.beginPath(); c.arc(s * 0.5, s * 0.42, s * 0.24, 0, Math.PI * 2); c.clip();
    c.fillStyle = sun; c.fillRect(0, 0, s, s);
    c.fillStyle = '#2a0a3a'; for (let k = 0; k < 5; k++) c.fillRect(0, s * (0.46 + k * 0.045), s, s * 0.012 * (k + 1));
    c.restore();
    c.strokeStyle = '#39ff9a'; c.lineWidth = Math.max(1, s * 0.006);
    for (let k = 0; k < 6; k++) { const y = s * (0.62 + k * k * 0.009 + k * 0.01); c.beginPath(); c.moveTo(0, y); c.lineTo(s, y); c.stroke(); }
    for (let k = -6; k <= 6; k++) { c.beginPath(); c.moveTo(s * 0.5 + k * s * 0.03, s * 0.62); c.lineTo(s * 0.5 + k * s * 0.16, s); c.stroke(); }
    holly(c, s * 0.5, s * 0.3, s * 0.3);
  },
  // a great church bell in gold over storm-dark crimson
  rest(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#2a0408', '#0a0204']); c.fillRect(0, 0, s, s);
    rays(c, s * 0.5, s * 0.42, 18, s * 0.8, 'rgba(232,184,80,0.08)');
    c.fillStyle = '#e8b850'; c.fillRect(s * 0.2, s * 0.14, s * 0.6, s * 0.03);
    bellShape(c, s * 0.5, s * 0.42, s * 0.52, lin(c, 0, s * 0.16, 0, s * 0.7, ['#fff1b0', '#e8b850', '#7a4a08']));
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = s * 0.012;
    c.beginPath(); c.moveTo(s * 0.32, s * 0.5); c.quadraticCurveTo(s * 0.5, s * 0.54, s * 0.68, s * 0.5); c.stroke();
    holly(c, s * 0.5, s * 0.22, s * 0.16);
  },
  // art-deco gold sunburst with a big star: brass and swing
  joy(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#8a1020', '#3a0610']); c.fillRect(0, 0, s, s);
    rays(c, s * 0.5, s * 0.46, 24, s, 'rgba(255,214,110,0.22)');
    c.strokeStyle = '#e8b850'; c.lineWidth = s * 0.01;
    for (const r of [0.3, 0.34]) { c.beginPath(); c.arc(s * 0.5, s * 0.46, r * s, 0, Math.PI * 2); c.stroke(); }
    starPath(c, s * 0.5, s * 0.46, s * 0.24, 5, 0.42);
    c.fillStyle = lin(c, 0, s * 0.22, 0, s * 0.7, ['#fff6c8', '#e8b850', '#a06a10']); c.fill();
  },
  // a shining glass bauble on a midnight-blue night
  wish(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#0c1a44', '#1e3c88']); c.fillRect(0, 0, s, s);
    dots(c, s, 40, 9, 'rgba(255,255,255,0.75)', 0.008);
    c.strokeStyle = '#c9ced8'; c.lineWidth = s * 0.008; c.beginPath(); c.moveTo(s * 0.5, 0); c.lineTo(s * 0.5, s * 0.2); c.stroke();
    c.fillStyle = '#c9a040'; c.fillRect(s * 0.44, s * 0.19, s * 0.12, s * 0.07);
    const g = c.createRadialGradient(s * 0.42, s * 0.42, 0, s * 0.5, s * 0.5, s * 0.27);
    g.addColorStop(0, '#9ad0ff'); g.addColorStop(0.35, '#2a6fdb'); g.addColorStop(1, '#0a2050');
    c.fillStyle = g; c.beginPath(); c.arc(s * 0.5, s * 0.5, s * 0.25, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = s * 0.012;
    c.beginPath(); c.ellipse(s * 0.5, s * 0.5, s * 0.25, s * 0.07, 0, 0, Math.PI * 2); c.stroke();
    snowflake(c, s * 0.5, s * 0.5, s * 0.08, '#ffffff', s * 0.01);
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(s * 0.41, s * 0.4, s * 0.05, s * 0.025, -0.7, 0, Math.PI * 2); c.fill();
  },
  // a gold crown on two-tone ska checkerboard
  king(c, s) {
    const n = 8, q = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#f2f2f2'; c.fillRect(x * q, y * q, q + 1, q + 1); }
    c.fillStyle = 'rgba(122,43,214,0.55)'; c.fillRect(0, 0, s, s);
    c.fillStyle = lin(c, 0, s * 0.28, 0, s * 0.66, ['#fff1b0', '#e8b850', '#8c5a10']);
    c.beginPath(); c.moveTo(s * 0.24, s * 0.66); c.lineTo(s * 0.2, s * 0.32); c.lineTo(s * 0.36, s * 0.46); c.lineTo(s * 0.5, s * 0.26);
    c.lineTo(s * 0.64, s * 0.46); c.lineTo(s * 0.8, s * 0.32); c.lineTo(s * 0.76, s * 0.66); c.closePath(); c.fill();
    c.fillStyle = '#e0142a'; for (const x of [0.36, 0.5, 0.64]) { c.beginPath(); c.arc(x * s, s * 0.58, s * 0.03, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#ffffff'; for (const [x, y] of [[0.2, 0.32], [0.5, 0.26], [0.8, 0.32]]) { c.beginPath(); c.arc(x * s, y * s, s * 0.025, 0, Math.PI * 2); c.fill(); }
  },
  // a big snow crystal drifting down past a dusky window
  snowfall(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#2a3a6a', '#7fa8d8', '#e0d0e8']); c.fillRect(0, 0, s, s);
    dots(c, s, 50, 21, 'rgba(255,255,255,0.8)', 0.012);
    snowflake(c, s * 0.5, s * 0.42, s * 0.26, '#ffffff', s * 0.018);
    snowflake(c, s * 0.18, s * 0.2, s * 0.07, 'rgba(255,255,255,0.8)', s * 0.008);
    snowflake(c, s * 0.82, s * 0.66, s * 0.08, 'rgba(255,255,255,0.8)', s * 0.008);
    c.strokeStyle = 'rgba(40,30,50,0.5)'; c.lineWidth = s * 0.03; c.strokeRect(0, 0, s, s);
  },
  // a mirror ball throwing pink and silver light
  tinsel(c, s) {
    c.fillStyle = lin(c, 0, 0, s, s, ['#3a0620', '#120412']); c.fillRect(0, 0, s, s);
    rays(c, s * 0.5, s * 0.42, 16, s, 'rgba(255,61,127,0.16)', 0.3);
    c.save(); c.beginPath(); c.arc(s * 0.5, s * 0.42, s * 0.24, 0, Math.PI * 2); c.clip();
    const R = mulberry32(5), q = s * 0.04;
    for (let y = s * 0.18; y < s * 0.68; y += q) for (let x = s * 0.26; x < s * 0.76; x += q) {
      const v = 120 + Math.floor(R() * 135); c.fillStyle = R() < 0.08 ? '#ff7ab0' : `rgb(${v},${v},${v + 10})`; c.fillRect(x, y, q - 1, q - 1);
    }
    const sh = c.createRadialGradient(s * 0.42, s * 0.34, 0, s * 0.5, s * 0.42, s * 0.24);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.55)'); c.fillStyle = sh; c.fillRect(0, 0, s, s);
    c.restore();
    c.strokeStyle = '#c0c8d8'; c.lineWidth = s * 0.008; c.beginPath(); c.moveTo(s * 0.5, 0); c.lineTo(s * 0.5, s * 0.18); c.stroke();
    starPath(c, s * 0.38, s * 0.3, s * 0.05, 4, 0.25); c.fillStyle = '#fff'; c.fill();
  },
  // the North Star blazing over pines and cathedral spires
  northstar(c, s) {
    c.fillStyle = lin(c, 0, 0, 0, s, ['#050a24', '#1a2a6a']); c.fillRect(0, 0, s, s);
    dots(c, s, 40, 33, 'rgba(255,255,255,0.6)', 0.006);
    const g = c.createRadialGradient(s * 0.5, s * 0.3, 0, s * 0.5, s * 0.3, s * 0.4);
    g.addColorStop(0, 'rgba(255,240,180,0.6)'); g.addColorStop(1, 'rgba(255,240,180,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s);
    starPath(c, s * 0.5, s * 0.3, s * 0.2, 4, 0.18); c.fillStyle = '#fff6d0'; c.fill();
    starPath(c, s * 0.5, s * 0.3, s * 0.1, 4, 0.3, -Math.PI / 4); c.fill();
    c.fillStyle = '#04060f';
    for (const [x, w, h] of [[0.08, 0.14, 0.26], [0.22, 0.12, 0.2], [0.8, 0.14, 0.24], [0.93, 0.12, 0.18]]) {
      c.beginPath(); c.moveTo((x - w / 2) * s, s); c.lineTo(x * s, (1 - h) * s); c.lineTo((x + w / 2) * s, s); c.closePath(); c.fill();
    }
    c.beginPath(); c.moveTo(s * 0.34, s); c.lineTo(s * 0.34, s * 0.78); c.lineTo(s * 0.42, s * 0.7); c.lineTo(s * 0.5, s * 0.56);
    c.lineTo(s * 0.58, s * 0.7); c.lineTo(s * 0.66, s * 0.78); c.lineTo(s * 0.66, s); c.closePath(); c.fill();
    c.fillStyle = '#ffc860'; c.beginPath(); c.arc(s * 0.5, s * 0.74, s * 0.025, 0, Math.PI * 2); c.fill();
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
    c.fillText('NORTH POLE RECORDS', size / 2, size * 0.97);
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
const REC = { i: 0, pos: 0, disc: 'sleigh', angle: 0, arm: 1, swap: null };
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
  c.fillText(owned ? song.title : 'LOCKED RECORD', W / 2, Y(356), W - 24 * u);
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
  emberBoost = 5; flyStart(true);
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
    this.headline = pick(['SLEIGHED IT!', 'UNSTOPPABLE!', 'PURE CHRISTMAS MAGIC!', 'ABSOLUTE LEGEND!', 'MERRY & MIGHTY!']);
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
      c.globalAlpha = bt; c.fillText(name, cx, cy + h / 2 + 36 * u, L.W - 24 * u); c.globalAlpha = 1;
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
    const u = L.u, W = L.W;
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
      burst(W / 2, top + 258 * u, 30, [PAL.gold, PAL.goldLight, '#ffffff'], 260, 1.8, 200, 0.9);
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
window.JINGLE = {
  S, L, FX,
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  tap(x, y) { onDown(x, y); onUp(x, y); },
  drag(x0, y0, x1, y1) { onDown(x0, y0); onMove((x0 + x1) / 2, (y0 + y1) / 2); onMove(x1, y1); onUp(x1, y1); },
  startDealing, beginGame, startWin, checkFail, openBoard, closeBoard, openNameEntry, nameStep, confirmName, useHint, retryDeal, failUndo, undo, tapStock, toTitle, targetFor, openRecords, closeRecords, recStep,
};
