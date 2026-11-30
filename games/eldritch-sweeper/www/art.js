'use strict';
// Eldritch Sweeper: everything you see, plus input and the main loop.
// Layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const PAL = {
  night: '#05090d', slate: '#3c4a54', slateDark: '#1e272e', stone: '#5a646a',
  rune: '#7ff0dc', runeDeep: '#2fb8a6', mist: '#cfe6e0', bone: '#e8e2cf',
  blood: '#c01020', bloodDark: '#4a0008', sick: '#d8e890',
};
// rune colours for clue numbers 1-8: blues and greens (red is punctuation only)
const RUNE_COL = ['', '#7ff0dc', '#8cf08a', '#78c4ff', '#b49cff', '#5fe0f0', '#c8f070', '#e8f4ff', '#f0e2b0'];
const F_TITLE = '"Cinzel Decorative", "Cinzel", serif';
const F_CARVE = '"Cinzel", serif';
const F_JOURNAL = '"IM Fell English", Georgia, serif';

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const TAU = Math.PI * 2;

// ================================================================== state
const S = {
  screen: 'title',      // title | play
  overlay: null,        // null | 'intro' | 'won' | 'lost' | 'menu' | 'confirm' | 'tbc'
  run: null, mode: 'reveal',
  now: 0,
  openAt: null, sealAt: null, wiggleAt: null, // per-cell animation clocks
  chimes: [],           // scheduled rune chimes { t, rate }
  rel: null,            // release in progress { cell, t0, then }
  redTint: 0,
  winAt: -10, winFrom: 0, lostAt: -10, overlayAt: 0,
  press: null,          // finger resting on a tile { cell, t0, fired }
  hold: null,           // hold-to-confirm button { t0 }
  touch: { down: false, x: 0, y: 0, downX: 0, downY: 0 },
  buttons: [], pressed: null,
  lastReleased: 0,
};

// ================================================================== layout
const L = { W: 1, H: 1, u: 1, dpr: 1, safeTop: 0, safeBottom: 0, oy: 0, cs: 1, bx: 0, by: 0, frame: 0, size: 0 };
let BG = null, TILES = null, FRAME = null;
const Y = v => L.oy + v * L.u;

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
  L.oy = L.safeTop + Math.max(0, (avail - 740 * L.u) / 2);
  BG = makeBeach(L.W, L.H);
  layoutBoard();
}

/** Places the board (square, centred) and pre-renders tiles for its cell size. */
function layoutBoard() {
  const u = L.u, size = S.run ? S.run.board.w : 5;
  L.size = size;
  const side = Math.min(L.W - 22 * u, 500 * u);
  L.frame = Math.round(15 * u);
  L.cs = Math.floor((side - 2 * L.frame) / size);
  const inner = L.cs * size;
  L.bx = Math.round((L.W - inner) / 2);
  L.by = Math.round(Y(118) + (500 * u - inner) / 2 - 6 * u);
  TILES = makeTiles(L.cs);
  FRAME = makeFrame(inner, L.frame);
}
const cellXY = i => ({ x: L.bx + (i % L.size) * L.cs, y: L.by + ((i / L.size) | 0) * L.cs });
function cellAt(x, y) {
  const cx = Math.floor((x - L.bx) / L.cs), cy = Math.floor((y - L.by) / L.cs);
  if (cx < 0 || cy < 0 || cx >= L.size || cy >= L.size) return -1;
  return cy * L.size + cx;
}

// ================================================================== drawing helpers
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
function radial(c, x, y, r0, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function speckle(c, x, y, w, h, n, light = 0.07, dark = 0.12) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${Math.random() * light})` : `rgba(0,0,0,${Math.random() * dark})`;
    const s = Math.random() * 2.2 + 0.4;
    c.fillRect(x + Math.random() * w, y + Math.random() * h, s, s);
  }
}
function spaced(c, s, px) { if ('letterSpacing' in c) c.letterSpacing = px + 'px'; }

/** The ward: an original sigil (rings, eight ticks and five forked branches). */
function wardPath(c, r) {
  c.beginPath(); c.arc(0, 0, r, 0, TAU);
  c.moveTo(r * 0.8, 0); c.arc(0, 0, r * 0.8, 0, TAU);
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8 + TAU / 16;
    c.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + k * TAU / 5, ca = Math.cos(a), sa = Math.sin(a);
    c.moveTo(ca * r * 0.16, sa * r * 0.16); c.lineTo(ca * r * 0.64, sa * r * 0.64);
    for (const side of [-1, 1]) {
      const b = a + side * 0.62;
      c.moveTo(ca * r * 0.42, sa * r * 0.42); c.lineTo(ca * r * 0.42 + Math.cos(b) * r * 0.2, sa * r * 0.42 + Math.sin(b) * r * 0.2);
    }
    c.moveTo(ca * r * 0.64 + r * 0.06, sa * r * 0.64); c.arc(ca * r * 0.64, sa * r * 0.64, r * 0.06, 0, TAU);
  }
  c.moveTo(r * 0.16, 0); c.arc(0, 0, r * 0.16, 0, TAU);
}
function drawWard(c, x, y, r, color, glow, lw, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (glow) { c.shadowBlur = glow; c.shadowColor = color; }
  c.strokeStyle = color; c.lineWidth = lw;
  wardPath(c, r); c.stroke();
  c.shadowBlur = 0;
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = lw * 0.35;
  wardPath(c, r); c.stroke();
  c.restore();
}

/** A Deep One: fish-frog head, crest, gills, bulging eyes. s = head width. red = released. */
function drawDeepOne(c, x, y, s, red, eyeGlow = 1) {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100);
  c.lineJoin = 'round'; c.lineCap = 'round';
  // crest
  c.beginPath(); c.moveTo(-20, -36);
  [[-16, -60], [-9, -42], [-4, -66], [2, -44], [8, -64], [13, -42], [19, -56], [22, -34]].forEach(p => c.lineTo(p[0], p[1]));
  c.closePath();
  c.fillStyle = red ? '#5a0a10' : '#2a4a44'; c.fill();
  c.strokeStyle = red ? 'rgba(255,90,70,0.5)' : 'rgba(150,240,210,0.35)'; c.lineWidth = 2; c.stroke();
  // head
  c.beginPath();
  c.moveTo(0, -46);
  c.bezierCurveTo(28, -46, 38, -20, 42, 4);
  c.bezierCurveTo(48, 28, 34, 46, 0, 47);
  c.bezierCurveTo(-34, 46, -48, 28, -42, 4);
  c.bezierCurveTo(-38, -20, -28, -46, 0, -46);
  c.fillStyle = red ? lin(c, 0, -46, 0, 47, ['#6a1418', '#2a0408', '#120002']) : lin(c, 0, -46, 0, 47, ['#4a6e62', '#1e3a34', '#0a1612']);
  c.fill();
  c.strokeStyle = red ? 'rgba(255,80,60,0.75)' : 'rgba(160,250,220,0.5)'; c.lineWidth = 2.5; c.stroke();
  // scales on the dome
  c.strokeStyle = red ? 'rgba(255,120,100,0.22)' : 'rgba(180,255,230,0.18)'; c.lineWidth = 1.6;
  for (let r = 0; r < 3; r++) for (let k = -2 + (r % 2) * 0.5; k <= 2; k++) {
    c.beginPath(); c.arc(k * 11, -34 + r * 9, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }
  // gills
  c.strokeStyle = red ? 'rgba(255,60,50,0.6)' : 'rgba(120,220,190,0.45)'; c.lineWidth = 2.2;
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
    c.beginPath(); c.arc(sd * 40, 12 + k * 8, 7, sd > 0 ? 0.6 * Math.PI : -0.4 * Math.PI, sd > 0 ? 1.4 * Math.PI : 0.4 * Math.PI); c.stroke();
  }
  // a gaping, down-turned mouth with fangs top and bottom
  c.beginPath(); c.moveTo(-30, 30); c.quadraticCurveTo(0, 12, 30, 30);
  c.quadraticCurveTo(0, 44, -30, 30); c.fillStyle = red ? '#1a0000' : '#030606'; c.fill();
  c.strokeStyle = red ? 'rgba(255,80,60,0.5)' : 'rgba(160,250,220,0.3)'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = red ? '#f0c8b8' : '#e8e2cf';
  for (let k = -3; k <= 3; k++) {
    const tx = k * 7.6, top = 21 + (k / 3) ** 2 * 7.5, bot = 37.5 - (k / 3) ** 2 * 5, len = k % 2 ? 8 : 5;
    c.beginPath(); c.moveTo(tx - 2.3, top); c.lineTo(tx, top + len); c.lineTo(tx + 2.3, top); c.closePath(); c.fill();
    if (k > -3 && k < 3) { c.beginPath(); c.moveTo(tx + 1.5, bot); c.lineTo(tx + 3.8, bot - (k % 2 ? 4 : 6)); c.lineTo(tx + 6.1, bot); c.closePath(); c.fill(); }
  }
  // eyes
  const eye = red ? '#ff3a24' : PAL.sick;
  for (const sd of [-1, 1]) {
    c.fillStyle = radial(c, sd * 22, -4, 2, 22, [[0, rgba(eye, 0.55 * eyeGlow)], [1, rgba(eye, 0)]]);
    c.beginPath(); c.arc(sd * 22, -4, 22, 0, TAU); c.fill();
    c.beginPath(); c.arc(sd * 22, -4, 11.5, 0, TAU);
    c.fillStyle = radial(c, sd * 22 - 3, -7, 1, 12, [red ? '#ffd0a0' : '#fbffd8', eye, red ? '#7a0a04' : '#6a7a20']); c.fill();
    c.strokeStyle = '#050505'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#020202';
    c.beginPath(); c.ellipse(sd * 22, -4, 2.6, 9, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(sd * 22 - 4, -8, 2, 0, TAU); c.fill();
  }
  c.restore();
}

/** An eye for the sanity meter. state: 'open' | 'strained' | 'lost'. */
function drawEye(c, x, y, s, state, t) {
  c.save(); c.translate(x, y);
  const w = s, h = s * 0.5;
  c.beginPath();
  c.moveTo(-w / 2, 0); c.quadraticCurveTo(0, -h * 1.1, w / 2, 0); c.quadraticCurveTo(0, h * 1.1, -w / 2, 0); c.closePath();
  if (state === 'lost') {
    c.fillStyle = '#12060a'; c.fill();
    c.strokeStyle = 'rgba(200,30,40,0.8)'; c.lineWidth = s * 0.07; c.stroke();
    c.beginPath(); c.moveTo(-w * 0.42, 0); c.quadraticCurveTo(0, h * 0.5, w * 0.42, 0); c.stroke(); // shut
    c.fillStyle = PAL.blood;
    c.beginPath(); c.moveTo(w * 0.05, h * 0.25); c.quadraticCurveTo(w * 0.14, h * 0.8, w * 0.05, h * 1.1); c.quadraticCurveTo(-w * 0.04, h * 0.8, w * 0.05, h * 0.25); c.fill();
  } else {
    const strained = state === 'strained';
    c.fillStyle = strained ? '#e8d6c8' : '#dfe8e2'; c.fill();
    c.save(); c.clip();
    if (strained) { // bloodshot veins
      c.strokeStyle = 'rgba(200,20,30,0.7)'; c.lineWidth = s * 0.03;
      for (let k = 0; k < 6; k++) { const a = k * 1.1; c.beginPath(); c.moveTo(Math.cos(a) * w * 0.5, Math.sin(a) * h); c.lineTo(Math.cos(a) * w * 0.2, Math.sin(a) * h * 0.3); c.stroke(); }
    }
    const jx = strained ? Math.sin(t * 23) * s * 0.06 : Math.sin(t * 0.7) * s * 0.08;
    c.fillStyle = radial(c, jx, 0, 0, h * 0.7, strained ? ['#ff9070', '#b02010', '#300000'] : ['#c0fff0', '#2fb8a6', '#08302c']);
    c.beginPath(); c.arc(jx, 0, h * 0.68, 0, TAU); c.fill();
    c.fillStyle = '#020404'; c.beginPath(); c.ellipse(jx, 0, h * 0.16, h * 0.5, 0, 0, TAU); c.fill();
    c.restore();
    c.strokeStyle = strained ? 'rgba(255,90,80,0.9)' : 'rgba(127,240,220,0.9)'; c.lineWidth = s * 0.06; c.stroke();
  }
  c.restore();
}

// ================================================================== backdrop: the beach at night
function makeBeach(W, H) {
  const c = canvas(W, H), g = c.getContext('2d');
  const hz = H * 0.44; // horizon
  g.fillStyle = lin(g, 0, 0, 0, hz, ['#03060b', '#08121c', '#12262e', '#1e3a3c']); g.fillRect(0, 0, W, hz + 2);
  for (let i = 0; i < 140; i++) { // faint stars
    g.fillStyle = `rgba(210,240,230,${Math.random() * 0.5})`;
    g.fillRect(Math.random() * W, Math.random() * hz * 0.8, Math.random() < 0.1 ? 2 : 1, Math.random() < 0.1 ? 2 : 1);
  }
  // moon with a sickly halo
  const mx = W * 0.74, my = H * 0.15, mr = W * 0.075;
  g.fillStyle = radial(g, mx, my, mr, mr * 6, [[0, 'rgba(190,230,200,0.28)'], [0.3, 'rgba(120,180,160,0.08)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(0, 0, W, hz);
  g.fillStyle = radial(g, mx - mr * 0.3, my - mr * 0.3, 0, mr, ['#f4fbe8', '#cfe0c4', '#9ab8a4']);
  g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  g.fillStyle = 'rgba(80,110,100,0.25)';
  [[0.3, -0.2, 0.22], [-0.35, 0.25, 0.16], [0.1, 0.45, 0.12]].forEach(([dx, dy, r]) => { g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill(); });
  // clouds: long dark bands with moonlit edges
  for (let i = 0; i < 9; i++) {
    const cy = H * (0.06 + Math.random() * 0.3), cx = Math.random() * W, cw = W * (0.3 + Math.random() * 0.5), ch = H * (0.008 + Math.random() * 0.02);
    g.fillStyle = `rgba(4,10,14,${0.55 + Math.random() * 0.35})`;
    g.beginPath(); g.ellipse(cx, cy, cw / 2, ch, 0, 0, TAU); g.fill();
    g.fillStyle = `rgba(160,210,190,${0.05 + Math.random() * 0.08})`;
    g.beginPath(); g.ellipse(cx, cy - ch * 0.6, cw / 2.2, ch * 0.35, 0, 0, TAU); g.fill();
  }
  // the sea
  g.fillStyle = lin(g, 0, hz, 0, H * 0.64, ['#0e2228', '#081619', '#050d10']); g.fillRect(0, hz, W, H * 0.64 - hz);
  for (let i = 0; i < 220; i++) { // moonlight on the water
    const t = Math.random(), yy = hz + 2 + t * t * (H * 0.2);
    const spread = W * (0.02 + t * 0.14), xx = mx + (Math.random() - 0.5) * 2 * spread;
    g.fillStyle = `rgba(200,240,220,${(1 - t) * 0.35 * Math.random()})`;
    g.fillRect(xx, yy, W * (0.008 + Math.random() * 0.03) * (0.3 + t), Math.max(1, H * 0.0015));
  }
  // a crooked sea stack and a far reef on the horizon
  g.fillStyle = '#04090b';
  g.beginPath(); g.moveTo(W * 0.08, hz + 2); g.lineTo(W * 0.1, hz - H * 0.07); g.lineTo(W * 0.135, hz - H * 0.095);
  g.lineTo(W * 0.15, hz - H * 0.06); g.lineTo(W * 0.175, hz - H * 0.075); g.lineTo(W * 0.2, hz + 2); g.fill();
  g.fillRect(W * 0.42, hz - 2, W * 0.12, 3);
  // sand
  const sy = H * 0.62;
  g.fillStyle = lin(g, 0, sy, 0, H, ['#1d2420', '#121512', '#070807']);
  g.beginPath(); g.moveTo(0, sy + H * 0.01);
  for (let x = 0; x <= W; x += W / 20) g.lineTo(x, sy + Math.sin(x / W * 9) * H * 0.008);
  g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
  g.fillStyle = 'rgba(140,190,180,0.06)'; g.fillRect(0, sy, W, H * 0.03); // wet sheen
  speckle(g, 0, sy, W, H - sy, Math.round(W * H / 900), 0.05, 0.25);
  // foreground rocks
  g.fillStyle = '#030504';
  g.beginPath(); g.moveTo(0, H * 0.84); g.quadraticCurveTo(W * 0.12, H * 0.8, W * 0.2, H * 0.88); g.lineTo(W * 0.26, H); g.lineTo(0, H); g.fill();
  g.beginPath(); g.moveTo(W, H * 0.8); g.quadraticCurveTo(W * 0.86, H * 0.82, W * 0.82, H * 0.92); g.lineTo(W * 0.78, H); g.lineTo(W, H); g.fill();
  // vignette
  g.fillStyle = radial(g, W / 2, H * 0.45, Math.min(W, H) * 0.3, Math.max(W, H) * 0.75, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]);
  g.fillRect(0, 0, W, H);
  c.tide = sy;
  return c;
}

// drifting fog over the backdrop
const FOG = Array.from({ length: 9 }, () => ({ x: Math.random(), y: 0.25 + Math.random() * 0.6, s: 0.4 + Math.random() * 0.5, v: 0.004 + Math.random() * 0.01 }));
let FOGBLOB = null;
function drawFog(c, alpha = 1) {
  if (!FOGBLOB) {
    FOGBLOB = canvas(256, 256); const g = FOGBLOB.getContext('2d');
    g.fillStyle = radial(g, 128, 128, 0, 128, [[0, 'rgba(170,210,200,0.16)'], [0.6, 'rgba(150,190,180,0.06)'], [1, 'rgba(150,190,180,0)']]);
    g.fillRect(0, 0, 256, 256);
  }
  c.globalAlpha = alpha;
  for (const f of FOG) {
    const w = L.W * f.s * 1.6, h = w * 0.45;
    c.drawImage(FOGBLOB, ((f.x % 1.4) - 0.2) * L.W - w / 2, f.y * L.H - h / 2, w, h);
  }
  c.globalAlpha = 1;
}
function drawTide(c) {
  if (!BG) return;
  const y = BG.tide, t = S.now;
  for (let k = 0; k < 3; k++) {
    const a = 0.12 + 0.08 * Math.sin(t * 0.8 + k * 2);
    c.strokeStyle = `rgba(200,240,230,${a})`; c.lineWidth = Math.max(1, L.u * 1.2);
    c.beginPath();
    for (let x = 0; x <= L.W; x += L.W / 30) {
      const yy = y - L.u * (2 + k * 3) + Math.sin(x / L.W * 9) * L.H * 0.008 + Math.sin(x * 0.02 + t * (0.9 + k * 0.3)) * L.u * 1.5 + Math.sin(t * 0.5 + k) * L.u * 3;
      x ? c.lineTo(x, yy) : c.moveTo(x, yy);
    }
    c.stroke();
  }
}

// ================================================================== tiles
function makeTiles(cs) {
  const T = { hidden: [], open: null, rune: [], seal: null, deep: null, deepRed: null, released: null };
  const r = Math.max(2, cs * 0.1), p = Math.max(1, Math.round(cs * 0.035));
  for (let v = 0; v < 4; v++) {
    const c = canvas(cs, cs), g = c.getContext('2d');
    rrect(g, p, p, cs - 2 * p, cs - 2 * p, r);
    g.fillStyle = lin(g, 0, 0, cs, cs, ['#56666e', '#3a4850', '#232c33']); g.fill();
    g.save(); g.clip();
    if (v === 2 || v === 3) { g.fillStyle = radial(g, cs * (v === 2 ? 0.25 : 0.8), cs * 0.8, 0, cs * 0.6, ['rgba(80,150,110,0.22)', 'rgba(80,150,110,0)']); g.fillRect(0, 0, cs, cs); }
    speckle(g, 0, 0, cs, cs, Math.round(cs * cs / 22), 0.08, 0.16);
    // faint carved mark
    g.lineWidth = Math.max(1, cs * 0.035); g.lineCap = 'round';
    const mark = () => {
      g.beginPath();
      const m = cs / 2, k = cs * 0.16;
      if (v === 0) { for (let a = 0; a < 7; a += 0.2) { const rr = k * a / 7; g.lineTo(m + Math.cos(a * 2) * rr, m + Math.sin(a * 2) * rr); } }
      else if (v === 1) { g.moveTo(m, m - k); g.lineTo(m + k, m + k * 0.8); g.lineTo(m - k, m + k * 0.8); g.closePath(); }
      else if (v === 2) { g.moveTo(m - k, m); g.quadraticCurveTo(m, m - k, m + k, m); g.quadraticCurveTo(m, m + k, m - k, m); g.moveTo(m + k * 0.2, m); g.arc(m, m, k * 0.2, 0, TAU); }
      else { g.moveTo(m, m - k); g.lineTo(m, m + k); g.moveTo(m - k * 0.6, m - k * 0.3); g.lineTo(m + k * 0.6, m + k * 0.3); }
    };
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.save(); g.translate(p * 0.6, p * 0.6); mark(); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.32)'; mark(); g.stroke();
    // bevel
    g.lineWidth = Math.max(1, cs * 0.05);
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(p, cs - p - r); g.lineTo(p, p + r); g.quadraticCurveTo(p, p, p + r, p); g.lineTo(cs - p - r, p); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.moveTo(cs - p, p + r); g.lineTo(cs - p, cs - p - r); g.quadraticCurveTo(cs - p, cs - p, cs - p - r, cs - p); g.lineTo(p + r, cs - p); g.stroke();
    g.restore();
    rrect(g, p, p, cs - 2 * p, cs - 2 * p, r); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = Math.max(1, cs * 0.02); g.stroke();
    T.hidden.push(c);
  }
  { // opened: a recessed, darker hollow in the stone
    const c = canvas(cs, cs), g = c.getContext('2d');
    rrect(g, p, p, cs - 2 * p, cs - 2 * p, r);
    g.fillStyle = lin(g, 0, 0, 0, cs, ['#0e1418', '#151d22', '#19232a']); g.fill();
    g.save(); g.clip();
    speckle(g, 0, 0, cs, cs, Math.round(cs * cs / 40), 0.04, 0.1);
    g.fillStyle = lin(g, 0, 0, 0, cs * 0.25, ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']); g.fillRect(0, 0, cs, cs * 0.25);
    g.fillStyle = lin(g, 0, 0, cs * 0.2, 0, ['rgba(0,0,0,0.4)', 'rgba(0,0,0,0)']); g.fillRect(0, 0, cs * 0.2, cs);
    g.restore();
    g.strokeStyle = 'rgba(120,170,160,0.12)'; g.lineWidth = Math.max(1, cs * 0.02); rrect(g, p, p, cs - 2 * p, cs - 2 * p, r); g.stroke();
    T.open = c;
  }
  for (let n = 1; n <= 8; n++) { // glowing runes
    const c = canvas(cs, cs), g = c.getContext('2d'), col = RUNE_COL[n];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${Math.round(cs * 0.58)}px ${F_CARVE}`;
    g.strokeStyle = rgba(col, 0.16); g.lineWidth = Math.max(1, cs * 0.025);
    g.beginPath(); g.arc(cs / 2, cs / 2, cs * 0.34, 0, TAU); g.stroke();
    for (let k = 0; k < n; k++) { // a notch on the ring for each horror
      const a = -Math.PI / 2 + (k - (n - 1) / 2) * 0.32;
      g.fillStyle = rgba(col, 0.55);
      g.beginPath(); g.arc(cs / 2 + Math.cos(a) * cs * 0.34, cs / 2 + Math.sin(a) * cs * 0.34, Math.max(1, cs * 0.028), 0, TAU); g.fill();
    }
    g.shadowColor = col; g.shadowBlur = cs * 0.22;
    g.fillStyle = col; g.fillText(String(n), cs / 2, cs * 0.53);
    g.shadowBlur = cs * 0.06; g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = `900 ${Math.round(cs * 0.5)}px ${F_CARVE}`; g.fillText(String(n), cs / 2, cs * 0.53);
    g.font = `900 ${Math.round(cs * 0.58)}px ${F_CARVE}`; g.globalAlpha = 0.6; g.fillStyle = col; g.shadowBlur = 0; g.fillText(String(n), cs / 2, cs * 0.53);
    T.rune[n] = c;
  }
  { // seal: a dark stone disc with a glowing ward
    const c = canvas(cs, cs), g = c.getContext('2d');
    g.fillStyle = radial(g, cs / 2, cs / 2, cs * 0.1, cs * 0.5, [[0, 'rgba(127,240,220,0.35)'], [1, 'rgba(127,240,220,0)']]);
    g.fillRect(0, 0, cs, cs);
    g.fillStyle = radial(g, cs * 0.45, cs * 0.42, cs * 0.05, cs * 0.42, ['#3e4c52', '#1a2226', '#0a0e10']);
    g.beginPath(); g.arc(cs / 2, cs / 2, cs * 0.4, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = Math.max(1, cs * 0.03); g.stroke();
    drawWard(g, cs / 2, cs / 2, cs * 0.33, PAL.rune, cs * 0.12, Math.max(1.2, cs * 0.045));
    T.seal = c;
  }
  { // horrors
    const mk = red => { const c = canvas(cs, cs), g = c.getContext('2d'); drawDeepOne(g, cs / 2, cs * 0.56, cs * 0.66, red); return c; };
    T.deep = mk(false); T.deepRed = mk(true);
    const c = canvas(cs, cs), g = c.getContext('2d'); // a released tile: a scorched, cracked hole
    rrect(g, p, p, cs - 2 * p, cs - 2 * p, r);
    g.fillStyle = radial(g, cs / 2, cs / 2, 0, cs * 0.7, ['#3a0408', '#160204', '#080102']); g.fill();
    g.strokeStyle = 'rgba(255,40,30,0.55)'; g.lineWidth = Math.max(1, cs * 0.025);
    for (let k = 0; k < 6; k++) {
      let a = k * TAU / 6 + Math.random() * 0.5, x = cs / 2, y = cs / 2;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 4; s++) { a += (Math.random() - 0.5) * 0.8; x += Math.cos(a) * cs * 0.12; y += Math.sin(a) * cs * 0.12; g.lineTo(x, y); }
      g.stroke();
    }
    T.released = c;
  }
  // glow sprite for wins and highlights
  const gl = canvas(cs * 2, cs * 2), gg = gl.getContext('2d');
  gg.fillStyle = radial(gg, cs, cs, 0, cs, [[0, 'rgba(127,240,220,0.55)'], [0.5, 'rgba(127,240,220,0.15)'], [1, 'rgba(127,240,220,0)']]);
  gg.fillRect(0, 0, cs * 2, cs * 2);
  T.glow = gl;
  return T;
}

// ================================================================== the board's stone frame
function makeFrame(inner, F) {
  const pad = F * 2, size = inner + 2 * F + 2 * pad;
  const c = canvas(size, size), g = c.getContext('2d');
  const x0 = pad, y0 = pad, s = inner + 2 * F;
  // drop shadow
  g.save(); g.shadowBlur = F * 2; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowOffsetY = F * 0.5;
  rrect(g, x0, y0, s, s, F * 0.6); g.fillStyle = '#000'; g.fill(); g.restore();
  // carved stone
  rrect(g, x0, y0, s, s, F * 0.6);
  g.fillStyle = lin(g, x0, y0, x0 + s, y0 + s, ['#6c767a', '#4a5458', '#2c3438', '#3c4448']); g.fill();
  g.save(); g.clip();
  speckle(g, x0, y0, s, s, Math.round(s * s / 30), 0.1, 0.2);
  // cracks
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(1, F * 0.06);
  for (let k = 0; k < 7; k++) {
    let x = x0 + Math.random() * s, y = Math.random() < 0.5 ? y0 + Math.random() * F : y0 + s - Math.random() * F;
    g.beginPath(); g.moveTo(x, y);
    for (let q = 0; q < 4; q++) { x += (Math.random() - 0.5) * F * 1.2; y += (Math.random() - 0.5) * F * 0.6; g.lineTo(x, y); }
    g.stroke();
  }
  g.restore();
  // bevels
  g.lineWidth = Math.max(1, F * 0.12);
  g.strokeStyle = 'rgba(255,255,255,0.2)'; rrect(g, x0 + F * 0.12, y0 + F * 0.12, s - F * 0.24, s - F * 0.24, F * 0.5); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.65)'; rrect(g, x0, y0, s, s, F * 0.6); g.stroke();
  // carved groove with faint runes
  const gi = F * 0.5;
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = Math.max(1, F * 0.08);
  g.strokeRect(x0 + gi, y0 + gi, s - 2 * gi, s - 2 * gi);
  // the hollow the tiles sit in
  g.fillStyle = '#06090b'; g.fillRect(x0 + F - 2, y0 + F - 2, inner + 4, inner + 4);
  g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 2; g.strokeRect(x0 + F - 2, y0 + F - 2, inner + 4, inner + 4);
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.strokeRect(x0 + F + 1, y0 + F + 1, inner - 2, inner - 2);
  // corner medallions
  for (const [cx, cy] of [[x0 + F * 0.5, y0 + F * 0.5], [x0 + s - F * 0.5, y0 + F * 0.5], [x0 + F * 0.5, y0 + s - F * 0.5], [x0 + s - F * 0.5, y0 + s - F * 0.5]]) {
    g.fillStyle = radial(g, cx - F * 0.2, cy - F * 0.2, 0, F, ['#7a8488', '#3a4448', '#1a2024']);
    g.beginPath(); g.arc(cx, cy, F * 0.95, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = Math.max(1, F * 0.1); g.stroke();
    drawWard(g, cx, cy, F * 0.62, PAL.runeDeep, F * 0.5, Math.max(1, F * 0.09));
  }
  // small rune marks along each side
  const glyphs = ['ᚠ', 'ᛉ', 'ᚦ', 'ᛟ', 'ᛞ', 'ᚱ', 'ᛇ', 'ᛝ'];
  g.font = `${Math.round(F * 0.8)}px ${F_CARVE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(127,240,220,0.35)'; g.shadowColor = PAL.rune; g.shadowBlur = F * 0.4;
  for (let k = 1; k <= 3; k++) {
    const t = k / 4;
    g.fillText(glyphs[k % 8], x0 + s * t, y0 + F * 0.52);
    g.fillText(glyphs[(k + 3) % 8], x0 + s * t, y0 + s - F * 0.48);
    g.fillText(glyphs[(k + 5) % 8], x0 + F * 0.5, y0 + s * t);
    g.fillText(glyphs[(k + 1) % 8], x0 + s - F * 0.5, y0 + s * t);
  }
  g.shadowBlur = 0;
  c.pad = pad + F;
  return c;
}

// ================================================================== effects
const FX = { parts: [], pops: [], shake: 0, flash: 0, flashColor: '#ffffff' };
function burst(x, y, n, colors, speed, size, gravity = 300, life = 0.9, kind = 'dot') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
    FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.2, g: gravity, life: life * (0.6 + Math.random() * 0.6), t: 0,
      size: size * (0.5 + Math.random()), color: colors[(Math.random() * colors.length) | 0], kind });
  }
}
function popup(text, x, y, color, size, life = 1.3) { FX.pops.push({ text, x, y, color, size, life, t: 0 }); }
function updateFx(dt) {
  for (const p of FX.parts) { p.t += dt; p.vy += p.g * dt * L.u; p.x += p.vx * dt * L.u; p.y += p.vy * dt * L.u; p.vx *= 0.985; }
  FX.parts = FX.parts.filter(p => p.t < p.life);
  for (const p of FX.pops) p.t += dt;
  FX.pops = FX.pops.filter(p => p.t < p.life);
  FX.shake = Math.max(0, FX.shake - dt * 2.5);
  FX.flash = Math.max(0, FX.flash - dt * 2.2);
}
function drawParticles(c) {
  for (const p of FX.parts) {
    const a = 1 - p.t / p.life;
    c.globalAlpha = a; c.fillStyle = p.color;
    if (p.kind === 'dust') c.fillRect(p.x, p.y, p.size * L.u, p.size * L.u);
    else { c.beginPath(); c.arc(p.x, p.y, p.size * L.u * (0.4 + 0.6 * a), 0, TAU); c.fill(); }
  }
  c.globalAlpha = 1;
}
function drawPopups(c) {
  c.textAlign = 'center';
  for (const p of FX.pops) {
    const k = p.t / p.life, a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    const sc = k < 0.12 ? 0.6 + k / 0.12 * 0.5 : 1.1 - Math.min(0.1, (k - 0.12));
    c.globalAlpha = a;
    c.font = `700 ${p.size * sc}px ${F_CARVE}`;
    c.lineWidth = p.size * 0.16; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.lineJoin = 'round';
    c.strokeText(p.text, p.x, p.y - k * 30 * L.u);
    c.fillStyle = p.color; c.fillText(p.text, p.x, p.y - k * 30 * L.u);
  }
  c.globalAlpha = 1;
}
// motes of rune light that drift up
const MOTES = Array.from({ length: 30 }, () => ({ x: Math.random(), y: Math.random(), v: 0.01 + Math.random() * 0.03, ph: Math.random() * 6, s: 0.6 + Math.random() * 1.4 }));
function drawMotes(c, boost = 1) {
  for (const m of MOTES) {
    m.y -= m.v * 0.016 * boost; if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
    const a = (0.25 + 0.25 * Math.sin(S.now * 2 + m.ph)) * Math.min(1, boost);
    c.fillStyle = `rgba(127,240,220,${a})`;
    c.beginPath(); c.arc((m.x + Math.sin(S.now * 0.5 + m.ph) * 0.02) * L.W, m.y * L.H, m.s * L.u * 1.4, 0, TAU); c.fill();
  }
}

// ================================================================== flow
function startLevel(n) {
  S.run = new Run(n);
  const N = S.run.board.n;
  S.openAt = new Float32Array(N).fill(-1); S.sealAt = new Float32Array(N).fill(-10); S.wiggleAt = new Float32Array(N).fill(-10);
  S.chimes = []; S.rel = null; S.redTint = 0; S.winAt = -10; S.winShown = false; S.lostAt = -10; S.press = null; S.mode = 'reveal';
  layoutBoard();
  S.screen = 'play';
  const lv = S.run.lv, prev = LEVELS[n - 2];
  S.intro = { line: !prev || prev.backdrop !== lv.backdrop };
  openOverlay('intro');
  sfx('whoosh', 0.7);
  droneLevel(0.11);
}
function openOverlay(name) { S.overlay = name; S.overlayAt = S.now; S.hold = null; }
function dismissIntro() {
  S.overlay = null;
  const b = S.run.board;
  revealCell(b.start, true);
}
const busy = () => !!S.overlay || !!S.rel || S.winAt > 0 || S.lostAt > 0;

function revealCell(i, opening = false) {
  const run = S.run, r = run.reveal(i);
  if (!r) {
    if (run.board.state[i] === SEALED) { S.wiggleAt[i] = S.now; sfx('nope', 0.6); popup('HOLD TO LIFT A SEAL', L.W / 2, Y(632), PAL.mist, 13 * L.u, 1.4); }
    return;
  }
  if (r.kind === 'open') {
    let maxRing = 0;
    for (const [c, ring] of r.cells) {
      S.openAt[c] = S.now + ring * CFG.revealStagger;
      maxRing = Math.max(maxRing, ring);
    }
    sfx('tick', 0.9);
    const scale = [1, 1.19, 1.335, 1.5, 1.78, 2, 2.38, 2.67, 3];
    const rings = Math.min(maxRing, 8);
    if (r.cells.length > 1) for (let k = 0; k <= rings; k++) S.chimes.push({ t: S.now + k * CFG.revealStagger * Math.max(1, maxRing / 8), rate: scale[k] * 0.75, g: 0.22 });
    buzz(opening ? 30 : 12);
  } else startRelease(i);
}

function sealCell(i) {
  const r = S.run.toggleSeal(i);
  const p = cellXY(i), cx = p.x + L.cs / 2, cy = p.y + L.cs / 2;
  if (r === 'sealed') {
    S.sealAt[i] = S.now;
    sfx('seal', 1); buzz([35, 30, 60]);
    FX.shake = Math.max(FX.shake, 0.35);
    burst(cx, cy, 16, ['#8a9498', '#5a6468', '#c8d0cc'], 120, 2.2, 260, 0.6, 'dust');
    burst(cx, cy, 10, [PAL.rune, '#ffffff'], 90, 1.6, -20, 0.9);
    if (S.run.result === 'won') startWin(i, 0.45);
  } else if (r === 'lifted') {
    sfx('unseal', 0.8); buzz(15);
    burst(cx, cy, 8, ['#8a9498', '#5a6468'], 70, 1.6, 200, 0.5, 'dust');
  } else if (r === 'empty') {
    sfx('nope', 0.8); S.wiggleAt[i] = S.now;
    popup('NO SEALS LEFT', L.W / 2, Y(632), '#ff8a80', 15 * L.u);
  }
}

function startRelease(i) {
  S.rel = { cell: i, t0: S.now };
  S.lastReleased++;
  sfx('release', 1); buzz([90, 40, 200]);
  FX.flash = 1; FX.flashColor = '#ff1020'; FX.shake = 1.2;
  const p = cellXY(i);
  burst(p.x + L.cs / 2, p.y + L.cs / 2, 40, ['#ff2a20', '#a00010', '#ff8a60', '#200000'], 260, 2.6, 120, 1.2);
  popup('−1 SANITY', L.W / 2, Y(102), '#ff5a50', 20 * L.u, 1.6);
  droneLevel(0.2, 0.3);
}
const REL_LEN = 1.5;

function startWin(lastCell, delay = 0) {
  S.winAt = S.now + delay; S.winFrom = lastCell;
  levelPassed(S.run.lv.n);
}
function beginWinShow() {
  const b = S.run.board;
  for (const [c, ring] of b.openRest(S.winFrom)) S.openAt[c] = S.now + 0.1 + ring * 0.05;
  sfx('win', 0.9); buzz([40, 60, 40, 60, 120]);
  FX.flash = 0.6; FX.flashColor = PAL.rune;
  droneLevel(0.05, 2);
}
function startLost() {
  S.lostAt = S.now;
  sfx('lost', 1); buzz([200, 80, 400]);
  FX.shake = 1.5;
  droneLevel(0, 3);
  openOverlay('lost');
}
function nextLevel() {
  const n = S.run.lv.n;
  if (n >= CFG.playableLevels) { openOverlay('tbc'); sfx('whoosh', 0.6); return; }
  startLevel(n + 1);
}
function restartLevel() { startLevel(S.run.lv.n); }
function toTitle() { S.screen = 'title'; S.overlay = null; S.run = null; layoutBoard(); droneLevel(0.11); }
function continueCampaign() { startLevel(clamp(SAVE.level, 1, CFG.playableLevels)); }
function newCampaign() {
  if (hasProgress()) { openOverlay('confirm'); return; }
  resetCampaign(); startLevel(1);
}

// ================================================================== update
function update(dt) {
  S.now += dt;
  updateFx(dt);
  for (const f of FOG) f.x += f.v * dt;
  while (S.chimes.length && S.chimes[0].t <= S.now) { const ch = S.chimes.shift(); sfx('rune', ch.g, ch.rate); }
  if (S.screen !== 'play') return;
  const run = S.run;
  // long press seals
  const P = S.press;
  if (P && !P.fired && !busy() && S.now - P.t0 >= CFG.longPress) {
    P.fired = true;
    const st = run.board.state[P.cell];
    if (st === HIDDEN || st === SEALED) sealCell(P.cell);
  }
  // dust as tiles open
  for (let i = 0; i < run.board.n; i++) {
    const t = S.openAt[i];
    if (t > 0 && t <= S.now && t > S.now - dt) {
      const p = cellXY(i);
      burst(p.x + L.cs / 2, p.y + L.cs / 2, 5, ['#6a7478', '#4a5458'], 60, 1.6, 240, 0.45, 'dust');
      if (run.board.clue[i] > 0) burst(p.x + L.cs / 2, p.y + L.cs / 2, 3, [RUNE_COL[run.board.clue[i]]], 30, 1.2, -30, 0.7);
    }
  }
  if (S.rel && S.now - S.rel.t0 >= REL_LEN) {
    const relCell = S.rel.cell;
    S.rel = null; S.redTint = 1;
    droneLevel(run.sanity <= 1 ? 0.16 : 0.11, 2);
    if (run.result === 'lost') startLost();
    else if (run.result === 'won') startWin(relCell, 0.1);
  }
  S.redTint = Math.max(0, S.redTint - dt * 0.45);
  if (S.winAt > 0 && S.now >= S.winAt && !S.winShown) { S.winShown = true; beginWinShow(); }
  if (S.winAt > 0 && S.now >= S.winAt + 1.6 && S.overlay !== 'won' && S.overlay !== 'tbc') { openOverlay('won'); sfx('whoosh', 0.5); }
  if (S.winAt > 0 && S.now >= S.winAt) {
    if (Math.random() < dt * 30) burst(rand(0, L.W), rand(L.by, L.by + L.cs * L.size), 1, [PAL.rune, '#ffffff', '#8cf08a'], 30, 1.5, -60, 1.6);
  }
}

// ================================================================== draw
function draw() {
  S.buttons = [];
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(BG, 0, 0);
  drawTide(c);
  drawFog(c);
  if (S.screen === 'title') drawTitle(c);
  else drawPlay(c);
  drawParticles(c);
  drawPopups(c);
  if (FX.flash > 0) { c.fillStyle = rgba(FX.flashColor, FX.flash * 0.45); c.fillRect(0, 0, L.W, L.H); }
}

// ---------------------------------------------------------------- title
function drawTitle(c) {
  const u = L.u, W = L.W, cx = W / 2;
  drawMotes(c);
  // the ward behind the title, slowly turning
  const pulse = 0.5 + 0.5 * Math.sin(S.now * 1.3);
  c.globalAlpha = 0.28 + 0.12 * pulse;
  drawWard(c, cx, Y(205), 150 * u, PAL.runeDeep, 30 * u, 3 * u, S.now * 0.05);
  c.globalAlpha = 1;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  carvedTitle(c, 'ELDRITCH', cx, Y(196), 44 * u);
  carvedTitle(c, 'SWEEPER', cx, Y(252), 44 * u);
  c.font = `italic ${16 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.8);
  c.fillText('Find what hides beneath. Seal it away.', cx, Y(300));
  c.fillText('Do not look too long.', cx, Y(322));

  const bw = 250 * u, bx = cx - bw / 2;
  let y = 400;
  if (hasProgress()) {
    const lvl = clamp(SAVE.level, 1, LEVELS.length), ready = lvl <= CFG.playableLevels;
    if (ready) button(c, 'continue', [bx, Y(y), bw, 58 * u], 'CONTINUE', 22 * u, { hot: true, sub: 'LEVEL ' + ROMAN[lvl] + ' · ' + BACKDROPS[LEVELS[lvl - 1].backdrop].name }, continueCampaign);
    else button(c, 'continue', [bx, Y(y), bw, 58 * u], 'THE DEEP AWAITS', 18 * u, { enabled: false, sub: 'the next levels are still being carved' }, () => {});
    y += 74;
    button(c, 'new', [bx, Y(y), bw, 50 * u], 'NEW CAMPAIGN', 17 * u, {}, newCampaign);
  } else {
    button(c, 'new', [bx, Y(y), bw, 62 * u], 'BEGIN', 26 * u, { hot: true, sub: 'THE SHORE · 1926' }, newCampaign);
  }
  // settings toggles
  const tw = 118 * u;
  button(c, 'snd', [cx - tw - 6 * u, Y(600), tw, 40 * u], 'SOUND ' + (SAVE.sound ? 'ON' : 'OFF'), 13 * u, { dim: !SAVE.sound }, toggleSound);
  button(c, 'vib', [cx + 6 * u, Y(600), tw, 40 * u], 'BUZZ ' + (SAVE.vibe ? 'ON' : 'OFF'), 13 * u, { dim: !SAVE.vibe }, toggleVibe);
  c.font = `italic ${12 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.4)'; c.textAlign = 'center';
  c.fillText('a ward against what sleeps', cx, Y(700));
  if (S.overlay === 'confirm') drawConfirm(c);
}
function toggleSound() { SAVE.sound = !SAVE.sound; saveNow(); droneLevel(S.screen === 'play' ? 0.11 : 0.11, 0.3); }
function toggleVibe() { SAVE.vibe = !SAVE.vibe; saveNow(); buzz(30); }

function carvedTitle(c, s, x, y, size, font = F_TITLE) {
  c.font = `700 ${size}px ${font}`; c.textAlign = 'center';
  spaced(c, s, size * 0.06);
  c.lineJoin = 'round';
  c.lineWidth = size * 0.14; c.strokeStyle = 'rgba(0,0,0,0.9)'; c.strokeText(s, x, y + size * 0.04);
  c.fillStyle = lin(c, 0, y - size, 0, y, ['#9aa6a8', '#5a6468', '#2e363a']); c.fillText(s, x, y);
  c.shadowColor = PAL.rune; c.shadowBlur = size * 0.4;
  c.lineWidth = Math.max(1, size * 0.035); c.strokeStyle = rgba(PAL.rune, 0.8 + 0.2 * Math.sin(S.now * 2)); c.strokeText(s, x, y);
  c.shadowBlur = 0;
  spaced(c, s, 0);
}

// ---------------------------------------------------------------- buttons
function button(c, id, r, text, size, { enabled = true, hot = false, sub = null, dim = false } = {}, fn) {
  const u = L.u, [x, y, w, h] = r;
  const pressed = S.pressed === id && enabled;
  c.save();
  if (pressed) { c.translate(x + w / 2, y + h / 2); c.scale(0.96, 0.96); c.translate(-x - w / 2, -y - h / 2); }
  if (hot && enabled) { // pulsing rune glow around the slab
    const p = 0.5 + 0.5 * Math.sin(S.now * 3);
    c.fillStyle = radial(c, x + w / 2, y + h / 2, h * 0.3, w * 0.6, [[0, rgba(PAL.rune, 0.18 + 0.12 * p)], [1, rgba(PAL.rune, 0)]]);
    c.fillRect(x - w * 0.2, y - h, w * 1.4, h * 3);
  }
  rrect(c, x, y, w, h, 6 * u);
  c.fillStyle = lin(c, 0, y, 0, y + h, hot ? ['#56666c', '#2c383c', '#1a2226'] : ['#3a464c', '#222b30', '#141a1d']);
  c.fill();
  c.lineWidth = 1.5 * u; c.strokeStyle = 'rgba(0,0,0,0.8)'; c.stroke();
  rrect(c, x + 3 * u, y + 3 * u, w - 6 * u, h - 6 * u, 4 * u);
  c.strokeStyle = !enabled ? 'rgba(127,240,220,0.12)' : hot ? rgba(PAL.rune, 0.85) : 'rgba(127,240,220,0.35)'; c.lineWidth = 1.2 * u; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 ${size}px ${F_CARVE}`; spaced(c, text, size * 0.08);
  const ty = sub ? y + h * 0.4 : y + h / 2 + size * 0.04;
  c.fillStyle = !enabled ? 'rgba(207,230,224,0.35)' : dim ? 'rgba(207,230,224,0.5)' : hot ? '#effffb' : PAL.mist;
  if (hot && enabled) { c.shadowColor = PAL.rune; c.shadowBlur = 10 * u; }
  c.fillText(text, x + w / 2, ty);
  c.shadowBlur = 0; spaced(c, text, 0);
  if (sub) { c.font = `italic ${11.5 * u}px ${F_JOURNAL}`; c.fillStyle = enabled ? rgba(PAL.rune, 0.75) : 'rgba(207,230,224,0.3)'; c.fillText(sub, x + w / 2, y + h * 0.74); }
  c.textBaseline = 'alphabetic';
  c.restore();
  if (enabled) S.buttons.push({ id, r, fn });
}

// ---------------------------------------------------------------- play
function drawPlay(c) {
  const u = L.u, run = S.run, b = run.board;
  const sh = FX.shake * FX.shake * 9 * u;
  const ox = (Math.random() - 0.5) * sh, oy = (Math.random() - 0.5) * sh;
  c.save(); c.translate(ox, oy);
  drawHud(c);
  // frame and tiles
  const inner = L.cs * L.size;
  c.drawImage(FRAME, L.bx - FRAME.pad, L.by - FRAME.pad);
  for (let i = 0; i < b.n; i++) drawCell(c, i);
  // the finger charging a seal
  const P = S.press;
  if (P && !P.fired && !busy() && S.now - P.t0 > 0.1) {
    const st = b.state[P.cell];
    if (st === HIDDEN || st === SEALED) {
      const k = clamp((S.now - P.t0 - 0.1) / (CFG.longPress - 0.1), 0, 1), p = cellXY(P.cell);
      c.strokeStyle = rgba(PAL.rune, 0.9); c.lineWidth = 3 * u; c.lineCap = 'round';
      c.shadowColor = PAL.rune; c.shadowBlur = 8 * u;
      c.beginPath(); c.arc(p.x + L.cs / 2, p.y + L.cs / 2, L.cs * 0.42, -Math.PI / 2, -Math.PI / 2 + k * TAU); c.stroke();
      c.shadowBlur = 0;
    }
  }
  // red after a release
  if (S.redTint > 0 || S.rel) {
    const a = S.rel ? 0.5 : S.redTint * 0.5;
    c.fillStyle = `rgba(150,0,10,${a})`; c.fillRect(L.bx, L.by, inner, inner);
  }
  // the win wave of light across the board
  if (S.winAt > 0 && S.now >= S.winAt) {
    c.globalCompositeOperation = 'lighter';
    const fx = S.winFrom >= 0 ? S.winFrom % L.size : L.size / 2, fy = S.winFrom >= 0 ? (S.winFrom / L.size) | 0 : L.size / 2;
    for (let i = 0; i < b.n; i++) {
      const d = Math.hypot(i % L.size - fx, ((i / L.size) | 0) - fy), t = S.now - S.winAt - d * 0.06;
      if (t < 0 || t > 1.2) continue;
      const a = Math.sin(t / 1.2 * Math.PI), p = cellXY(i);
      c.globalAlpha = a; c.drawImage(TILES.glow, p.x - L.cs / 2, p.y - L.cs / 2);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  drawModeToggle(c);
  c.restore();
  drawMadness(c);
  if (S.rel) drawRelease(c);
  if (S.overlay === 'intro') drawIntro(c);
  else if (S.overlay === 'won') drawWon(c);
  else if (S.overlay === 'lost') drawLost(c);
  else if (S.overlay === 'menu') drawMenu(c);
  else if (S.overlay === 'tbc') drawTbc(c);
}

function drawCell(c, i) {
  const run = S.run, b = run.board, T = TILES, cs = L.cs;
  const { x, y } = cellXY(i);
  const st = b.state[i], showAll = S.lostAt > 0 && S.now - S.lostAt > 0.6;
  let dx = 0;
  const wg = S.now - S.wiggleAt[i];
  if (wg < 0.35) dx = Math.sin(wg * 50) * (1 - wg / 0.35) * cs * 0.08;
  const variant = (i * 7 + (i >> 2)) % 4;
  if (st === OPEN) {
    const t = S.now - S.openAt[i];
    if (S.openAt[i] > 0 && t < 0) { c.drawImage(T.hidden[variant], x, y); return; }
    c.drawImage(T.open, x, y);
    const n = b.clue[i];
    if (t < 0.22 && S.openAt[i] > 0) { // the slab sinks away
      const k = t / 0.22;
      c.globalAlpha = 1 - k;
      const s = cs * (1 - k * 0.35);
      c.drawImage(T.hidden[variant], x + (cs - s) / 2, y + (cs - s) / 2, s, s);
      c.globalAlpha = 1;
    }
    if (n > 0) {
      const k = S.openAt[i] > 0 ? clamp((t - 0.08) / 0.3, 0, 1) : 1;
      if (k > 0) {
        const sc = 1 + (1 - ease(k)) * 0.4;
        c.globalAlpha = k;
        const s = cs * sc;
        c.drawImage(T.rune[n], x + (cs - s) / 2, y + (cs - s) / 2, s, s);
        c.globalAlpha = 1;
      }
    }
    return;
  }
  if (st === RELEASED) {
    c.drawImage(T.released, x, y);
    const pulse = 0.75 + 0.25 * Math.sin(S.now * 4 + i);
    c.globalAlpha = pulse; c.drawImage(T.deepRed, x, y); c.globalAlpha = 1;
    return;
  }
  // hidden or sealed
  c.drawImage(T.hidden[variant], x + dx, y);
  if (st === SEALED) {
    const t = S.now - S.sealAt[i];
    let s = cs, a = 1;
    if (t < 0.18) { const k = t / 0.18; s = cs * (1.7 - 0.7 * k * k); a = k; }
    const wrong = showAll && !b.isHorror(i);
    c.globalAlpha = a;
    c.drawImage(T.seal, x + dx + (cs - s) / 2, y + (cs - s) / 2, s, s);
    c.globalAlpha = 1;
    if (t >= 0.18 && t < 0.6) { // shockwave ring
      const k = (t - 0.18) / 0.42;
      c.strokeStyle = rgba(PAL.rune, 1 - k); c.lineWidth = 3 * L.u * (1 - k);
      c.beginPath(); c.arc(x + cs / 2, y + cs / 2, cs * (0.4 + k * 0.7), 0, TAU); c.stroke();
    }
    if (wrong) { // a seal on empty stone
      c.strokeStyle = 'rgba(255,70,60,0.9)'; c.lineWidth = Math.max(2, cs * 0.06); c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + cs * 0.25, y + cs * 0.25); c.lineTo(x + cs * 0.75, y + cs * 0.75);
      c.moveTo(x + cs * 0.75, y + cs * 0.25); c.lineTo(x + cs * 0.25, y + cs * 0.75); c.stroke();
    }
  } else if (showAll && b.isHorror(i)) {
    const k = clamp((S.now - S.lostAt - 0.6 - (i % 7) * 0.08) / 0.4, 0, 1);
    c.globalAlpha = k; c.drawImage(T.open, x, y); c.drawImage(T.deep, x, y); c.globalAlpha = 1;
  }
}

function drawHud(c) {
  const u = L.u, run = S.run, b = run.board, cx = L.W / 2;
  // menu button: three carved lines
  const mr = [14 * u, Y(14), 44 * u, 44 * u];
  rrect(c, mr[0], mr[1], mr[2], mr[3], 6 * u);
  c.fillStyle = lin(c, 0, mr[1], 0, mr[1] + mr[3], ['#3a464c', '#1a2226']); c.fill();
  c.strokeStyle = 'rgba(127,240,220,0.35)'; c.lineWidth = 1.2 * u; c.stroke();
  c.strokeStyle = PAL.mist; c.lineWidth = 2.4 * u; c.lineCap = 'round';
  for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(mr[0] + 13 * u, mr[1] + 22 * u + k * 8 * u); c.lineTo(mr[0] + 31 * u, mr[1] + 22 * u + k * 8 * u); c.stroke(); }
  if (!busy()) S.buttons.push({ id: 'menu', r: mr, fn: () => { openOverlay('menu'); sfx('click'); } });
  // level name
  c.textAlign = 'center';
  c.font = `700 ${22 * u}px ${F_CARVE}`; c.fillStyle = PAL.bone; spaced(c, '', 3 * u);
  c.shadowColor = PAL.rune; c.shadowBlur = 10 * u;
  c.fillText('LEVEL  ' + ROMAN[run.lv.n], cx, Y(40));
  c.shadowBlur = 0; spaced(c, '', 0);
  c.font = `600 ${11 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = rgba(PAL.rune, 0.7);
  c.fillText(BACKDROPS[run.lv.backdrop].name, cx, Y(58)); spaced(c, '', 0);
  // three stat plaques
  const pw = 106 * u, ph = 40 * u, py = Y(70), gap = 8 * u, x0 = cx - pw * 1.5 - gap;
  const plaque = (x, label) => {
    rrect(c, x, py, pw, ph, 5 * u);
    c.fillStyle = lin(c, 0, py, 0, py + ph, ['#141c21', '#0a1014']); c.fill();
    c.strokeStyle = 'rgba(127,240,220,0.22)'; c.lineWidth = u; c.stroke();
    c.font = `600 ${8.5 * u}px ${F_CARVE}`; spaced(c, '', 2 * u); c.fillStyle = 'rgba(207,230,224,0.55)';
    c.fillText(label, x + pw / 2, py + 11 * u); spaced(c, '', 0);
  };
  // sanity: one eye per point
  plaque(x0, 'SANITY');
  const max = run.lv.sanity, es = Math.min(26 * u, (pw - 16 * u) / max);
  for (let k = 0; k < max; k++) {
    const st = k >= run.sanity ? 'lost' : run.sanity === 1 ? 'strained' : 'open';
    drawEye(c, x0 + pw / 2 + (k - (max - 1) / 2) * es, py + 27 * u, es * 0.86, st, S.now + k);
  }
  // lurking: horrors not yet accounted for
  plaque(x0 + pw + gap, 'LURKING');
  drawDeepOne(c, x0 + pw + gap + pw / 2 - 16 * u, py + 27 * u, 17 * u, false, 0.6);
  c.font = `900 ${19 * u}px ${F_CARVE}`; c.fillStyle = b.lurking < 0 ? '#ff8a80' : PAL.sick; c.textAlign = 'left';
  c.fillText(String(Math.max(0, b.lurking)), x0 + pw + gap + pw / 2 + 2 * u, py + 34 * u);
  // seals left
  plaque(x0 + 2 * (pw + gap), 'SEALS');
  c.textAlign = 'center';
  drawWard(c, x0 + 2 * (pw + gap) + pw / 2 - 16 * u, py + 26 * u, 8.5 * u, PAL.rune, 6 * u, 1.4 * u);
  c.font = `900 ${19 * u}px ${F_CARVE}`; c.fillStyle = b.sealsLeft ? PAL.rune : '#ff8a80'; c.textAlign = 'left';
  c.fillText(String(b.sealsLeft), x0 + 2 * (pw + gap) + pw / 2 + 2 * u, py + 34 * u);
  c.textAlign = 'center';
}

function drawModeToggle(c) {
  const u = L.u, w = Math.min(312 * u, L.W - 40 * u), h = 54 * u, x = (L.W - w) / 2, y = Y(648);
  rrect(c, x, y, w, h, 8 * u);
  c.fillStyle = 'rgba(8,14,18,0.82)'; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.9)'; c.lineWidth = 2 * u; c.stroke();
  const half = w / 2, sel = S.mode === 'reveal' ? 0 : 1;
  const sx = x + 4 * u + sel * half, sw = half - 8 * u;
  rrect(c, sx, y + 4 * u, sw, h - 8 * u, 6 * u);
  c.fillStyle = lin(c, 0, y, 0, y + h, ['#56666c', '#2c383c']); c.fill();
  c.strokeStyle = rgba(PAL.rune, 0.85); c.lineWidth = 1.4 * u; c.stroke();
  const label = (k, text) => {
    const lx = x + half * k + half / 2, on = k === sel;
    c.font = `700 ${15 * u}px ${F_CARVE}`; spaced(c, '', 2.5 * u); c.textAlign = 'left';
    const tw = c.measureText(text).width, ix = lx - (tw + 26 * u) / 2;
    c.fillStyle = on ? '#effffb' : 'rgba(207,230,224,0.45)';
    if (on) { c.shadowColor = PAL.rune; c.shadowBlur = 8 * u; }
    c.fillText(text, ix + 26 * u, y + h / 2 + 5.5 * u); c.shadowBlur = 0; spaced(c, '', 0);
    c.globalAlpha = on ? 1 : 0.45;
    if (k === 0) drawEye(c, ix + 9 * u, y + h / 2, 20 * u, 'open', S.now);
    else drawWard(c, ix + 9 * u, y + h / 2, 9 * u, PAL.rune, on ? 6 * u : 0, 1.4 * u);
    c.globalAlpha = 1;
  };
  label(0, 'REVEAL'); label(1, 'SEAL');
  if (!busy()) S.buttons.push({ id: 'mode', r: [x, y, w, h], fn: () => { S.mode = S.mode === 'reveal' ? 'seal' : 'reveal'; sfx('click'); buzz(10); } });
  c.textAlign = 'center'; c.font = `italic ${13 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.5)';
  c.fillText(S.mode === 'reveal' ? 'Tap to reveal · hold a tile to seal it' : 'Tap to seal or lift a seal', L.W / 2, y + h + 20 * u);
}

function drawMadness(c) {
  const run = S.run;
  let k = run.sanity <= 1 ? 0.55 + 0.25 * Math.sin(S.now * 2.2) : 0;
  if (S.lostAt > 0) k = Math.min(1.2, 0.6 + (S.now - S.lostAt) * 0.5);
  if (k <= 0) return;
  const W = L.W, H = L.H;
  c.fillStyle = radial(c, W / 2, H / 2, Math.min(W, H) * (0.45 - k * 0.12), Math.max(W, H) * 0.7, [[0, 'rgba(40,0,6,0)'], [0.6, `rgba(40,0,6,${0.45 * k})`], [1, `rgba(5,0,0,${0.9 * k})`]]);
  c.fillRect(0, 0, W, H);
  // ink tendrils creeping from the edges
  c.strokeStyle = `rgba(4,0,2,${0.85 * Math.min(1, k)})`; c.lineCap = 'round';
  for (let e = 0; e < 10; e++) {
    const side = e % 4, base = (e * 0.37) % 1, len = (0.08 + 0.05 * Math.sin(S.now * 0.9 + e)) * k;
    let x = side === 0 ? 0 : side === 1 ? W : base * W, y = side === 2 ? 0 : side === 3 ? H : base * H;
    const ang = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? Math.PI / 2 : -Math.PI / 2;
    c.lineWidth = 9 * L.u;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      const a = ang + Math.sin(S.now * 1.3 + e * 2 + s * 0.8) * 0.7;
      x += Math.cos(a) * Math.min(W, H) * len / 2; y += Math.sin(a) * Math.min(W, H) * len / 2;
      c.lineTo(x, y); c.lineWidth = 9 * L.u * (1 - s / 9);
    }
    c.stroke();
  }
}

// the release: the horror lunges at the screen, then sinks back into its tile
function drawRelease(c) {
  const u = L.u, t = S.now - S.rel.t0, p = cellXY(S.rel.cell);
  const tx = p.x + L.cs / 2, ty = p.y + L.cs / 2, bx = L.W / 2, by = L.H * 0.45;
  let k; // 0 = at the tile, 1 = filling the screen
  if (t < 0.12) k = ease(t / 0.12);
  else if (t < 0.85) k = 1;
  else k = 1 - ease((t - 0.85) / 0.5);
  const dark = t < 1.1 ? Math.min(1, t * 8) * 0.75 : Math.max(0, 0.75 - (t - 1.1) * 2);
  c.fillStyle = `rgba(10,0,0,${dark})`; c.fillRect(0, 0, L.W, L.H);
  c.fillStyle = radial(c, bx, by, 0, L.W * 0.7, [[0, `rgba(200,0,20,${0.55 * k})`], [1, 'rgba(0,0,0,0)']]);
  c.fillRect(0, 0, L.W, L.H);
  const jit = k > 0.9 ? 6 * u : 0;
  const x = tx + (bx - tx) * k + rand(-jit, jit), y = ty + (by - ty) * k + rand(-jit, jit);
  const s = L.cs * 0.66 + (L.W * 0.95 - L.cs * 0.66) * k * (1 + 0.04 * Math.sin(t * 40));
  drawDeepOne(c, x, y, s, true, 1.4);
  if (t > 0.15 && t < 0.85) {
    c.textAlign = 'center'; c.font = `700 ${34 * u}px ${F_TITLE}`;
    c.lineWidth = 6 * u; c.strokeStyle = '#000'; c.strokeText('RELEASED', L.W / 2 + rand(-2, 2) * u, Y(600));
    c.fillStyle = '#ff3a30'; c.fillText('RELEASED', L.W / 2 + rand(-2, 2) * u, Y(600));
  }
}

// ---------------------------------------------------------------- overlays
function veil(c, a) { c.fillStyle = `rgba(2,5,8,${a})`; c.fillRect(0, 0, L.W, L.H); }

function drawIntro(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt, run = S.run, lv = run.lv;
  veil(c, 0.82 * ease(t * 3));
  const a = ease((t - 0.1) * 2.5);
  c.globalAlpha = a;
  drawWard(c, cx, Y(250), 120 * u, PAL.runeDeep, 20 * u, 2 * u, S.now * 0.1);
  c.textAlign = 'center';
  c.font = `600 ${13 * u}px ${F_CARVE}`; spaced(c, '', 6 * u); c.fillStyle = rgba(PAL.rune, 0.8);
  c.fillText('LEVEL', cx, Y(196)); spaced(c, '', 0);
  carvedTitle(c, ROMAN[lv.n], cx, Y(276), 72 * u, F_CARVE);
  c.font = `700 ${18 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.bone;
  c.fillText(BACKDROPS[lv.backdrop].name, cx, Y(330)); spaced(c, '', 0);
  c.font = `${15 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.85);
  c.fillText(`${lv.size} × ${lv.size}  ·  ${lv.horrors} horrors  ·  ${sealsFor(lv)} seals`, cx, Y(362));
  // sanity line with eyes
  c.fillText('sanity', cx - 30 * u, Y(392));
  for (let k = 0; k < lv.sanity; k++) drawEye(c, cx + 14 * u + k * 26 * u, Y(387), 22 * u, 'open', S.now + k);
  if (S.intro.line) {
    const la = ease((t - 0.8) * 1.5);
    c.globalAlpha = a * la;
    c.font = `italic ${19 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
    wrapText(c, BACKDROPS[lv.backdrop].line, cx, Y(460), 300 * u, 26 * u);
  }
  c.globalAlpha = a * (0.5 + 0.5 * Math.sin(S.now * 3));
  c.font = `600 ${12 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.mist;
  c.fillText('TAP TO BEGIN', cx, Y(560)); spaced(c, '', 0);
  c.globalAlpha = 1;
  if (t > 0.35) S.buttons.push({ id: 'intro', r: [0, 0, L.W, L.H], fn: dismissIntro });
}

function wrapText(c, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '', lines = [];
  for (const w of words) { const tst = line ? line + ' ' + w : w; if (c.measureText(tst).width > maxW && line) { lines.push(line); line = w; } else line = tst; }
  lines.push(line);
  lines.forEach((l, k) => c.fillText(l, x, y + k * lh));
  return lines.length;
}

function drawWon(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt, run = S.run;
  veil(c, 0.78 * ease(t * 2));
  drawMotes(c, 2.5);
  // turning rays behind the word
  c.save(); c.translate(cx, Y(240)); c.rotate(S.now * 0.15);
  c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 12; k++) {
    c.rotate(TAU / 12);
    c.fillStyle = `rgba(127,240,220,${0.07 * ease(t * 2)})`;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(-24 * u, -340 * u); c.lineTo(24 * u, -340 * u); c.closePath(); c.fill();
  }
  c.restore(); c.globalCompositeOperation = 'source-over';
  const sc = t < 0.25 ? 1.6 - 0.6 * ease(t / 0.25) : 1;
  c.save(); c.translate(cx, Y(250)); c.scale(sc, sc); c.globalAlpha = ease(t * 4);
  drawWard(c, 0, -22 * u, 92 * u, PAL.rune, 30 * u, 3 * u, -S.now * 0.2);
  carvedTitle(c, 'SEALED', 0, 0, 58 * u);
  c.restore(); c.globalAlpha = 1;
  const a = ease((t - 0.35) * 3);
  c.globalAlpha = a; c.textAlign = 'center';
  const released = run.board.released;
  c.font = `italic ${18 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  c.fillText(released ? 'The seals hold. But something got out.' : 'Nothing escaped. The stone is quiet.', cx, Y(330));
  if (!released) {
    c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.rune;
    c.shadowColor = PAL.rune; c.shadowBlur = 10 * u; c.fillText('✦ FLAWLESS WARD ✦', cx, Y(364)); c.shadowBlur = 0; spaced(c, '', 0);
  } else {
    c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = '#ff7a70';
    c.fillText(released + (released === 1 ? ' HORROR RELEASED' : ' HORRORS RELEASED'), cx, Y(364)); spaced(c, '', 0);
  }
  c.font = `${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  c.fillText(`sanity ${run.sanity} / ${run.lv.sanity}`, cx, Y(392));
  c.globalAlpha = 1;
  if (t > 0.6) {
    const bw = 250 * u;
    button(c, 'next', [cx - bw / 2, Y(470), bw, 60 * u], 'DESCEND', 24 * u, { hot: true, sub: run.lv.n < CFG.playableLevels ? 'to level ' + ROMAN[run.lv.n + 1] : 'beyond the shore' }, nextLevel);
    button(c, 'wmenu', [cx - bw / 2, Y(546), bw, 46 * u], 'MAIN MENU', 15 * u, {}, toTitle);
  }
}

function drawLost(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt;
  if (t < 1.2) { // the screen tears
    for (let k = 0; k < 7; k++) {
      const yy = Math.random() * L.H, hh = rand(4, 30) * u;
      c.drawImage(cv, 0, yy, L.W, hh, rand(-30, 30) * u * (1.2 - t), yy, L.W, hh);
    }
  }
  veil(c, Math.min(0.7, t * 0.5));
  const a = ease((t - 0.5) * 2);
  c.globalAlpha = a; c.textAlign = 'center';
  const j = (1.6 - Math.min(1.5, t)) * 4 * u + 1.2 * u;
  c.font = `700 ${40 * u}px ${F_TITLE}`;
  for (const [line, yy] of [['YOUR MIND', 250], ['IS LOST', 298]]) {
    c.lineWidth = 7 * u; c.strokeStyle = '#000'; c.strokeText(line, cx, Y(yy));
    c.fillStyle = 'rgba(0,255,220,0.35)'; c.fillText(line, cx - j, Y(yy));
    c.fillStyle = '#d01020'; c.shadowColor = '#ff0010'; c.shadowBlur = 16 * u; c.fillText(line, cx + rand(-j, j) * 0.4, Y(yy)); c.shadowBlur = 0;
  }
  c.font = `italic ${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  c.fillText('What you released still walks.', cx, Y(346));
  c.fillText('It will be counted.', cx, Y(370));
  c.globalAlpha = 1;
  if (t > 1.4) {
    const bw = 250 * u;
    button(c, 'retry', [cx - bw / 2, Y(470), bw, 58 * u], 'TRY AGAIN', 22 * u, { hot: true, sub: 'level ' + ROMAN[S.run.lv.n] + ', a new board' }, restartLevel);
    button(c, 'lmenu', [cx - bw / 2, Y(544), bw, 46 * u], 'MAIN MENU', 15 * u, {}, toTitle);
  }
}

function drawMenu(c) {
  const u = L.u, cx = L.W / 2, bw = 240 * u;
  veil(c, 0.8);
  c.textAlign = 'center'; carvedTitle(c, 'PAUSED', cx, Y(200), 36 * u);
  c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  c.fillText('The horrors wait. They are patient.', cx, Y(232));
  button(c, 'resume', [cx - bw / 2, Y(280), bw, 54 * u], 'RESUME', 20 * u, { hot: true }, () => { S.overlay = null; sfx('click'); });
  button(c, 'mrestart', [cx - bw / 2, Y(348), bw, 46 * u], 'RESTART LEVEL', 15 * u, { sub: null }, restartLevel);
  button(c, 'msnd', [cx - bw / 2, Y(406), bw / 2 - 4 * u, 42 * u], 'SOUND ' + (SAVE.sound ? 'ON' : 'OFF'), 12 * u, { dim: !SAVE.sound }, toggleSound);
  button(c, 'mvib', [cx + 4 * u, Y(406), bw / 2 - 4 * u, 42 * u], 'BUZZ ' + (SAVE.vibe ? 'ON' : 'OFF'), 12 * u, { dim: !SAVE.vibe }, toggleVibe);
  button(c, 'mtitle', [cx - bw / 2, Y(462), bw, 46 * u], 'MAIN MENU', 15 * u, {}, toTitle);
  c.font = `italic ${12.5 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.45)';
  c.fillText('Horrors already released stay released.', cx, Y(540));
}

function drawConfirm(c) {
  const u = L.u, cx = L.W / 2, bw = 260 * u;
  S.buttons = []; // nothing underneath can be tapped
  veil(c, 0.95);
  c.textAlign = 'center';
  c.font = `700 ${22 * u}px ${F_TITLE}`; c.fillStyle = '#ff6a60';
  c.fillText('BREAK THE SEALS?', cx, Y(240));
  c.font = `italic ${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  c.fillText('The seals will be broken.', cx, Y(284));
  c.fillText('All progress will be lost.', cx, Y(308));
  // hold to confirm: fills over 1.2 s while the finger stays down
  const r = [cx - bw / 2, Y(360), bw, 60 * u];
  const k = S.hold ? clamp((S.now - S.hold.t0) / 1.2, 0, 1) : 0;
  rrect(c, r[0], r[1], r[2], r[3], 6 * u);
  c.fillStyle = '#1a0a0c'; c.fill();
  c.save(); rrect(c, r[0], r[1], r[2], r[3], 6 * u); c.clip();
  c.fillStyle = lin(c, 0, r[1], 0, r[1] + r[3], ['#a01020', '#500008']); c.fillRect(r[0], r[1], r[2] * k, r[3]);
  c.restore();
  rrect(c, r[0], r[1], r[2], r[3], 6 * u); c.strokeStyle = 'rgba(255,90,80,0.8)'; c.lineWidth = 1.5 * u; c.stroke();
  c.font = `700 ${17 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = '#fff0ee'; c.textBaseline = 'middle';
  c.fillText(S.hold ? 'KEEP HOLDING…' : 'HOLD TO BREAK', cx, r[1] + r[3] / 2); spaced(c, '', 0); c.textBaseline = 'alphabetic';
  S.buttons.push({ id: 'hold', r, fn: () => {}, hold: true });
  if (k >= 1 && S.hold && !S.hold.done) { S.hold.done = true; sfx('release', 0.6); buzz([60, 40, 120]); S.overlay = null; resetCampaign(); startLevel(1); return; }
  button(c, 'cancel', [cx - bw / 2, Y(440), bw, 46 * u], 'KEEP MY PROGRESS', 15 * u, {}, () => { S.overlay = null; sfx('click'); });
}

function drawTbc(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt;
  veil(c, 0.9 * ease(t * 2));
  c.globalAlpha = ease(t * 1.5); c.textAlign = 'center';
  carvedTitle(c, 'THE SHORE', cx, Y(220), 34 * u);
  carvedTitle(c, 'IS SEALED', cx, Y(262), 34 * u);
  c.font = `italic ${19 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  wrapText(c, 'Something beneath the waves knows your name.', cx, Y(330), 290 * u, 26 * u);
  c.font = `${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.6);
  c.fillText('The Deep is still being carved.', cx, Y(410));
  c.fillText(`Horrors released so far: ${SAVE.released}`, cx, Y(434));
  c.globalAlpha = 1;
  if (t > 0.8) button(c, 'tmenu', [cx - 125 * u, Y(500), 250 * u, 54 * u], 'MAIN MENU', 18 * u, { hot: true }, toTitle);
}

// ================================================================== input
const inRect = (r, x, y) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
const pt = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * L.dpr, (e.clientY - b.top) * L.dpr]; };

function onDown(x, y) {
  audioUnlock();
  const T = S.touch;
  T.x = T.downX = x; T.y = T.downY = y; T.down = true;
  S.press = null;
  const b = [...S.buttons].reverse().find(b => inRect(b.r, x, y));
  S.pressed = b ? b.id : null;
  if (b && b.hold) { S.hold = { t0: S.now }; buzz(20); }
  if (!S.pressed && S.screen === 'play' && !busy()) {
    const cell = cellAt(x, y);
    if (cell >= 0) S.press = { cell, t0: S.now, fired: false };
  }
}
function onMove(x, y) {
  const T = S.touch;
  if (!T.down) return;
  T.x = x; T.y = y;
  const dist = Math.hypot(x - T.downX, y - T.downY);
  if (S.press && dist > 12 * L.u) S.press = null; // a drag is never a tap
  if (S.pressed && dist > 24 * L.u) {
    const b = S.buttons.find(b => b.id === S.pressed);
    if (b && !inRect(b.r, x, y)) { S.pressed = null; S.hold = null; }
  }
}
function onUp(x, y) {
  const T = S.touch;
  if (!T.down) return;
  T.down = false;
  const pid = S.pressed; S.pressed = null;
  if (S.hold && !S.hold.done) S.hold = null;
  if (pid) {
    const b = S.buttons.find(b => b.id === pid && inRect(b.r, x, y));
    if (b && !b.hold) { if (pid !== 'intro' && pid !== 'mode' && pid !== 'menu') sfx('click'); b.fn(); }
    return;
  }
  const P = S.press; S.press = null;
  if (!P || P.fired || busy()) return;
  if (cellAt(x, y) !== P.cell) return;
  tapCell(P.cell);
}
function tapCell(i) {
  const st = S.run.board.state[i];
  if (S.mode === 'seal') { if (st === HIDDEN || st === SEALED) sealCell(i); }
  else revealCell(i);
}

cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture && cv.setPointerCapture(e.pointerId); const [x, y] = pt(e); onDown(x, y); });
cv.addEventListener('pointermove', e => { const [x, y] = pt(e); onMove(x, y); });
cv.addEventListener('pointerup', e => { const [x, y] = pt(e); onUp(x, y); });
cv.addEventListener('pointercancel', () => { S.touch.down = false; S.press = null; S.pressed = null; S.hold = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.screen === 'play') { if (S.overlay === 'menu') S.overlay = null; else if (!S.overlay) openOverlay('menu'); }
  if ((e.key === 's' || e.key === 'S') && S.screen === 'play' && !busy()) S.mode = S.mode === 'reveal' ? 'seal' : 'reveal';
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
resize();
// redraw rune art once the bundled fonts arrive (canvas text can't use a font before it loads)
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layoutBoard());
document.addEventListener('visibilitychange', () => { if (document.hidden) last = 0; });
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.ELDRITCH = {
  S, L, FX,
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  tap(x, y) { onDown(x, y); onUp(x, y); },
  hold(x, y, secs = 0.5) { onDown(x, y); for (let t = 0; t < secs; t += 1 / 60) update(1 / 60); onUp(x, y); },
  cellCenter(i) { const p = cellXY(i); return { x: p.x + L.cs / 2, y: p.y + L.cs / 2 }; },
  tapButton(id) { const b = S.buttons.find(b => b.id === id); if (!b) return false; onDown(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); onUp(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); return true; },
  startLevel, dismissIntro, toTitle, newCampaign, nextLevel, restartLevel,
};
