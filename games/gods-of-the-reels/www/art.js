'use strict';
// Gods of the Reels: everything you see, plus input and the main loop.
// Layout works in device pixels; `u` is one design unit (the design is 360 x 740 units).
// Step 1: the match-3 engine on the whole 18 x 18 machine (camera, slot layer and the game loop come next).

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const F_TITLE = '"Cinzel Decorative", "Cinzel", serif';
const F_UI = '"Cinzel", serif';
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

// ================================================================== the Egypt machine (themes 2 and 3 come in step 6)
const THEME = {
  name: 'EGYPT',
  // per symbol: [base, light, dark]
  sym: [
    ['#22b573', '#9af5c4', '#08402a'], // 0 scarab
    ['#22c4e0', '#c0f6ff', '#08465a'], // 1 ankh
    ['#3a66f0', '#a8c0ff', '#0c1a5a'], // 2 eye of Horus
    ['#9450e8', '#dcbcff', '#2a0c55'], // 3 cat statue
    ['#f08a24', '#ffd8a4', '#6a2e06'], // 4 pyramid
    ['#ffc928', '#fff4b8', '#7a5000'], // 5 pharaoh mask
    ['#ff4a1e', '#fff2a0', '#6a0e00'], // 6 WILD: Ra sun disk
    ['#e02a6a', '#ffb6d4', '#56062a'], // 7 SCATTER: sarcophagus
  ],
  symNames: ['Scarab', 'Ankh', 'Eye of Horus', 'Cat Statue', 'Pyramid', 'Pharaoh Mask', 'Ra Sun Disk (WILD)', 'Sarcophagus (SCATTER)'],
  gold: '#f6c64a', goldLight: '#fff0b0', goldDark: '#7a4c08', lapis: '#10275e', lapisDark: '#071433', night: '#0a0a1e',
};

// ================================================================== state
const S = {
  game: null, now: 0,
  ph: null, phT: 0, queue: [],          // animation phases being played
  disp: 0,                               // the rolling score on screen
  sel: -1, drag: null, lastAct: 0, hint: null,
  particles: [], floaters: [], fx: [], banner: null, chainText: null,
  shake: 0, hype: 0, blockFx: new Array(9).fill(-10),
  buttons: [], pressed: null,
};

// ================================================================== layout
const L = { W: 1, H: 1, u: 1, dpr: 1, top: 0, cs: 18, bx: 0, by: 0, bw: 0 };
const Y = v => L.top + v * L.u;
let BG = null, CAB = null, BOARDBG = null, SPR = null, BULB = null;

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
  L.cs = Math.floor(19 * L.u);
  L.bw = L.cs * W;
  L.bx = Math.round((L.W - L.bw) / 2);
  L.by = Math.round(Y(124));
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
function goldGrad(c, y0, y1) { return lin(c, 0, y0, 0, y1, ['#fff6c8', '#f6c64a', '#b07818', '#f9d76a', '#8a5a10']); }
function text(c, s, x, y, size, opts = {}) {
  c.font = `${opts.weight || 700} ${Math.round(size)}px ${opts.font || F_UI}`;
  c.textAlign = opts.align || 'center'; c.textBaseline = 'middle';
  if (opts.stroke) { c.lineJoin = 'round'; c.lineWidth = opts.strokeW || size * 0.16; c.strokeStyle = opts.stroke; c.strokeText(s, x, y); }
  c.fillStyle = opts.fill || '#fff'; c.fillText(s, x, y);
}

// ================================================================== the symbols (drawn in a box from -1 to 1)
// Every symbol: a dark outline drawn first, the fill on top, then details. Each has its own colour and silhouette.
function shape(c, build, col, lw = 0.15) {
  c.beginPath(); build(c);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.lineWidth = lw; c.strokeStyle = col[2]; c.stroke();
  const g = c.createLinearGradient(-0.8, -0.9, 0.7, 0.9);
  g.addColorStop(0, col[1]); g.addColorStop(0.45, col[0]); g.addColorStop(1, col[2]);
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
  // 6 WILD: Ra's sun disk with blazing rays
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
  // 7 SCATTER: a painted sarcophagus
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

/** One symbol drawn into a new square canvas of n pixels. variant: 'plain' | 'power' | 'cross' | 'big' */
function symbolSprite(s, n, variant = 'plain') {
  const c = canvas(n, n), x = c.getContext('2d'), col = THEME.sym[s];
  x.translate(n / 2, n / 2);
  const r = n * (variant === 'big' ? 0.44 : 0.4);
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
  // soft shadow under the symbol
  x.save(); x.translate(0, n * 0.04); x.scale(r * 0.92, r * 0.92);
  x.globalAlpha = 0.35; x.filter = 'blur(' + Math.max(1, n * 0.03) + 'px)';
  x.beginPath(); x.ellipse(0, 0.1, 0.85, 0.85, 0, 0, TAU); x.fillStyle = '#000'; x.fill();
  x.restore();
  x.save(); x.scale(r, r);
  if (variant === 'power') x.scale(0.86, 0.86);
  SYMBOL_ART[s](x, col);
  x.restore();
  if (variant === 'cross') { // four gold arrowheads pointing out along the row and column
    for (let k = 0; k < 4; k++) {
      x.save(); x.rotate(k * Math.PI / 2); x.translate(n * 0.43, 0);
      x.beginPath(); x.moveTo(n * 0.07, 0); x.lineTo(-n * 0.05, -n * 0.08); x.lineTo(-n * 0.05, n * 0.08); x.closePath();
      x.fillStyle = '#fff6c0'; x.fill(); x.lineWidth = n * 0.025; x.strokeStyle = '#7a4c08'; x.stroke();
      x.restore();
    }
  }
  return c;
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
  SPR = { plain: [], power: [], cross: [], big: [], orb: orbSprite(n) };
  for (let s = 0; s < NSYM; s++) {
    SPR.plain.push(symbolSprite(s, n)); SPR.power.push(symbolSprite(s, n, 'power'));
    SPR.cross.push(symbolSprite(s, n, 'cross')); SPR.big.push(symbolSprite(s, cs * 2, 'big'));
  }
  SPR.aura = (() => { const c = canvas(n * 2, n * 2), x = c.getContext('2d'); const g = x.createRadialGradient(n, n, n * 0.3, n, n, n);
    g.addColorStop(0, 'rgba(255,240,180,0.0)'); g.addColorStop(0.55, 'rgba(255,220,120,0.55)'); g.addColorStop(1, 'rgba(255,160,40,0)'); x.fillStyle = g; x.fillRect(0, 0, n * 2, n * 2); return c; })();
  SPR.blockBg = blockBg(cs * 2);
  BG = backdrop(); BOARDBG = boardBg(); CAB = cabinet();
  BULB = [bulb(Math.round(9 * L.u), false), bulb(Math.round(9 * L.u), true)];
}
function backdrop() {
  const c = canvas(L.W, L.H), x = c.getContext('2d');
  x.fillStyle = lin(x, 0, 0, 0, L.H, ['#05051a', '#141040', '#3a1a50', '#8a3a3a', '#e08a3a']); x.fillRect(0, 0, L.W, L.H);
  for (let k = 0; k < 140; k++) { x.fillStyle = `rgba(255,240,220,${rand(0.2, 0.9) * (1 - k / 200)})`; const s = rand(0.5, 1.6) * L.dpr; x.fillRect(rand(0, L.W), rand(0, L.H * 0.6), s, s); }
  // dunes and distant pyramids
  const base = L.H * 0.9;
  x.fillStyle = '#2a1020';
  for (const [px, w, h] of [[0.12, 0.3, 0.16], [0.42, 0.22, 0.1], [0.82, 0.36, 0.2]]) { x.beginPath(); x.moveTo(L.W * (px - w / 2), base); x.lineTo(L.W * px, base - L.H * h); x.lineTo(L.W * (px + w / 2), base); x.fill(); }
  x.fillStyle = '#1a0816'; x.beginPath(); x.moveTo(0, base); for (let k = 0; k <= 10; k++) x.lineTo(L.W * k / 10, base - Math.sin(k * 1.3) * L.H * 0.015); x.lineTo(L.W, L.H); x.lineTo(0, L.H); x.fill();
  const vg = x.createRadialGradient(L.W / 2, L.H * 0.4, L.W * 0.2, L.W / 2, L.H * 0.4, L.H * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); x.fillStyle = vg; x.fillRect(0, 0, L.W, L.H);
  return c;
}
/** The 18 x 18 playfield: 9 lapis windows of cells with gold window frames (frames are only looks). */
function boardBg() {
  const cs = L.cs, c = canvas(L.bw, L.bw), x = c.getContext('2d');
  for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++) {
    const ox = wx * 6 * cs, oy = wy * 6 * cs, alt = (wx + wy) % 2;
    x.fillStyle = lin(x, 0, oy, 0, oy + 6 * cs, alt ? ['#16337a', '#0c1d4c'] : ['#1a2f6a', '#0e1a44']);
    x.fillRect(ox, oy, 6 * cs, 6 * cs);
    for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 6; gx++) {
      if ((gx + gy) % 2) { x.fillStyle = 'rgba(255,255,255,0.035)'; x.fillRect(ox + gx * cs, oy + gy * cs, cs, cs); }
      x.strokeStyle = 'rgba(0,0,20,0.35)'; x.lineWidth = 1; x.strokeRect(ox + gx * cs + 0.5, oy + gy * cs + 0.5, cs - 1, cs - 1);
    }
  }
  // window frames: thin gold lines with a dark edge
  const lw = Math.max(2, Math.round(cs * 0.1));
  for (let k = 1; k < 3; k++) {
    const p = k * 6 * cs;
    for (const [w, col] of [[lw + 2, 'rgba(0,0,0,0.55)'], [lw, '#e8b440'], [Math.max(1, lw / 3), '#fff2b8']]) {
      x.fillStyle = col; x.fillRect(p - w / 2, 0, w, L.bw); x.fillRect(0, p - w / 2, L.bw, w);
    }
  }
  return c;
}
/** A slot block's reel window: a gold bezel around a papyrus-coloured reel. */
function blockBg(n) {
  const c = canvas(n, n), x = c.getContext('2d'), b = n * 0.07;
  x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = n * 0.08;
  rrect(x, b * 0.4, b * 0.4, n - b * 0.8, n - b * 0.8, n * 0.1); x.fillStyle = goldGrad(x, 0, n); x.fill();
  x.shadowBlur = 0;
  rrect(x, b * 1.4, b * 1.4, n - b * 2.8, n - b * 2.8, n * 0.06);
  x.fillStyle = lin(x, 0, b, 0, n - b, ['#5a3a1a', '#e9d6a6', '#fff6dc', '#e9d6a6', '#5a3a1a']); x.fill();
  x.lineWidth = n * 0.02; x.strokeStyle = '#5a3608'; x.stroke();
  return c;
}
/** The cabinet: an ornate gold frame around the playfield, with sockets for the chasing lights. */
function cabinet() {
  const pad = Math.round(16 * L.u), w = L.bw + pad * 2, c = canvas(w, w), x = c.getContext('2d');
  x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 14 * L.u;
  rrect(x, 2, 2, w - 4, w - 4, 14 * L.u); x.fillStyle = goldGrad(x, 0, w); x.fill();
  x.shadowBlur = 0;
  rrect(x, pad * 0.3, pad * 0.3, w - pad * 0.6, w - pad * 0.6, 10 * L.u);
  x.fillStyle = lin(x, 0, 0, 0, w, ['#3a1a08', '#7a2a10', '#3a1a08']); x.fill();
  rrect(x, pad * 0.75, pad * 0.75, w - pad * 1.5, w - pad * 1.5, 4 * L.u); x.fillStyle = goldGrad(x, 0, w); x.fill();
  // little lapis-and-gold lozenges in the corners
  for (const [px, py] of [[pad / 2, pad / 2], [w - pad / 2, pad / 2], [pad / 2, w - pad / 2], [w - pad / 2, w - pad / 2]]) {
    x.save(); x.translate(px, py); x.rotate(Math.PI / 4);
    x.fillStyle = '#1d3aa8'; x.fillRect(-pad * 0.32, -pad * 0.32, pad * 0.64, pad * 0.64);
    x.strokeStyle = '#ffe9a0'; x.lineWidth = 2; x.strokeRect(-pad * 0.32, -pad * 0.32, pad * 0.64, pad * 0.64);
    x.restore();
  }
  c.pad = pad;
  // bulb positions along the middle of the red band
  const m = pad * 0.52, step = 20 * L.u, pts = [], len = w - 2 * m, cnt = Math.round(len / step);
  for (let k = 0; k < cnt; k++) pts.push([m + len * k / cnt, m]);
  for (let k = 0; k < cnt; k++) pts.push([w - m, m + len * k / cnt]);
  for (let k = 0; k < cnt; k++) pts.push([w - m - len * k / cnt, w - m]);
  for (let k = 0; k < cnt; k++) pts.push([m, w - m - len * k / cnt]);
  c.bulbs = pts.filter(p => Math.min(Math.abs(p[0] - m), Math.abs(p[0] - (w - m))) > pad * 0.4 || Math.min(Math.abs(p[1] - m), Math.abs(p[1] - (w - m))) > pad * 0.4);
  return c;
}
function bulb(n, on) {
  const c = canvas(n * 3, n * 3), x = c.getContext('2d'), m = n * 1.5;
  if (on) { const g = x.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(255,240,180,0.9)'); g.addColorStop(0.3, 'rgba(255,190,60,0.5)'); g.addColorStop(1, 'rgba(255,120,0,0)'); x.fillStyle = g; x.fillRect(0, 0, n * 3, n * 3); }
  x.beginPath(); x.arc(m, m, n * 0.36, 0, TAU);
  const g2 = x.createRadialGradient(m - n * 0.1, m - n * 0.1, 0, m, m, n * 0.36);
  if (on) { g2.addColorStop(0, '#ffffff'); g2.addColorStop(0.5, '#fff0a0'); g2.addColorStop(1, '#ff9a20'); }
  else { g2.addColorStop(0, '#a08050'); g2.addColorStop(1, '#3a2408'); }
  x.fillStyle = g2; x.fill();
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
function drawBlocks() {
  const b = S.game.board;
  for (let k = 0; k < 9; k++) {
    const i = BLOCK_CELLS[k][0], x = L.bx + cx(i) * L.cs, y = L.by + cy(i) * L.cs, n = L.cs * 2;
    const age = S.now - S.blockFx[k], hot = age < 0.6 ? 1 - age / 0.6 : 0;
    ctx.drawImage(SPR.blockBg, x, y, n, n);
    const bounce = hot ? 1 + 0.16 * Math.sin(age * 30) * hot : 1, m = n * 0.86 * bounce;
    ctx.save(); ctx.beginPath(); ctx.rect(x + n * 0.1, y + n * 0.1, n * 0.8, n * 0.8); ctx.clip();
    ctx.drawImage(SPR.big[b.blocks[k].sym], x + n / 2 - m / 2, y + n / 2 - m / 2 + (hot ? Math.sin(age * 40) * n * 0.03 * hot : 0), m, m);
    ctx.restore();
    if (hot) { // flash: the block was touched (it will mini re-spin in step 3)
      ctx.globalCompositeOperation = 'lighter';
      rrect(ctx, x + 2, y + 2, n - 4, n - 4, n * 0.1); ctx.fillStyle = `rgba(255,220,120,${0.55 * hot})`; ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}

// ================================================================== phases (the engine's results, played as animation)
const TICK = 0.045; // seconds per cell of falling
function startPhase(ph) {
  S.ph = ph; S.phT = 0;
  if (ph.kind === 'swap') { ph.dur = ph.ok ? 0.15 : 0.34; sfx('swap', 0.5, ph.ok ? 1 : 0.85); }
  else if (ph.kind === 'clear') beginClear(ph);
  else if (ph.kind === 'fall') {
    ph.dur = ph.ticks * TICK + 0.1;
    ph.moving = new Map(); for (const m of ph.moves) ph.moving.set(m.p.id, m);
  } else if (ph.kind === 'shuffle') {
    ph.dur = 1.0; sfx('shuffle', 0.7); buzz(30);
    if (ph.stuck) banner('NO MOVES', 'SHUFFLING THE MACHINE');
  }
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
    if (e.kind === 'power') { sfx('power', e.size > 1 ? 0.9 : 0.7, e.size > 1 ? 0.8 : 1); S.shake = Math.max(S.shake, (e.size > 1 ? 12 : 7) * L.u); buzz([30, 20, 40]); }
    if (e.kind === 'cross' || e.kind === 'bigcross') { sfx('cross', 0.6, e.kind === 'bigcross' ? 0.8 : 1); S.shake = Math.max(S.shake, 6 * L.u); buzz([25, 15, 25]); }
    if (e.kind === 'orb') { sfx('orb', 0.7); S.shake = Math.max(S.shake, 8 * L.u); buzz([20, 20, 20, 20, 60]); }
    if (e.kind === 'nova') { sfx('nova', 0.9); S.shake = Math.max(S.shake, 18 * L.u); buzz([60, 30, 120]); }
  }
  if (ph.combo) {
    const label = { 'orb': null, 'orb+orb': 'SUPERNOVA!', 'orb+power': 'POWER STORM!', 'orb+cross': 'CROSSFIRE STORM!', 'power+power': 'MEGA BLAST!', 'cross+cross': 'DOUBLE CROSS!', 'power+cross': 'GRAND CROSS!' }[ph.combo];
    if (label) floater(label, L.W / 2, L.by + L.bw * 0.42, '#fff2a0', 30, 1.4);
  }
  for (const c of ph.created) {
    const name = ['', 'POWER!', 'WILD ORB!', 'CROSS!'][c.p.sp];
    floater(name, cellX(c.i), cellY(c.i) - L.cs * 0.8, '#ffffff', 15, 1.0);
  }
  if (ph.created.length) setTimeout(() => sfx('special', 0.6), 120);
  if (ph.blocks.length) {
    ph.blocks.forEach(k => { S.blockFx[k] = S.now + 0.05; });
    sfx('block', 0.35, 1 + ph.blocks.length * 0.03);
  }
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
  else { S.lastAct = S.now; S.hint = null; }
}
const busy = () => !!S.ph || S.queue.length > 0;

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
  if (!ph) {
    const cells = S.game.board.cells;
    for (let i = 0; i < N; i++) if (cells[i]) drawPiece(cells[i], cellX(i), cellY(i), hintScale(i));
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
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * L.u, life: rand(0.35, 0.7), age: 0, col: col[k % col.length], size: rand(1.5, 3.5) * L.u });
  }
}
function coinShower(n) { // used for big moments
  for (let k = 0; k < n; k++) S.particles.push({ x: rand(L.bx, L.bx + L.bw), y: L.by - rand(10, 120) * L.u, vx: rand(-30, 30) * L.u, vy: rand(0, 80) * L.u, life: rand(1.2, 2), age: 0, col: '#ffd34a', size: rand(3, 5) * L.u, coin: true, spin: rand(0, TAU) });
}
function floater(s, x, y, col, size, life) { S.floaters.push({ s, x, y, col, size: size * L.u, life, t0: S.now }); }
function banner(s, sub) { S.banner = { s, sub, t0: S.now }; }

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
  ctx.save(); ctx.beginPath(); ctx.rect(L.bx, L.by, L.bw, L.bw); ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of S.fx) {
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
    if (p.coin) {
      ctx.globalCompositeOperation = 'source-over';
      const w = Math.abs(Math.cos(S.now * 9 + p.spin)) * p.size;
      ctx.fillStyle = rgba('#ffd34a', a); ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(0.5, w), p.size, 0, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
    } else { ctx.fillStyle = rgba(p.col, a); ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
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
      ctx.translate(L.W / 2, L.by + L.bw * 0.24); ctx.scale(pop, pop); ctx.rotate(Math.sin(age * 20) * 0.03);
      text(ctx, 'CASCADE', 0, -14 * L.u, 16 * L.u, { font: F_UI, weight: 900, fill: '#fff6d0', stroke: '#2a0a00' });
      text(ctx, '×' + CFG.chainMult[Math.min(n, CFG.chainMult.length) - 1], 0, 14 * L.u, (30 + Math.min(n, 8) * 3) * L.u, { font: F_TITLE, fill: cols[Math.min(n, cols.length - 1)], stroke: '#2a0a00' });
      ctx.restore();
    }
  }
  if (S.banner) {
    const age = S.now - S.banner.t0;
    if (age > 1.6) S.banner = null;
    else {
      const a = age < 0.2 ? age / 0.2 : age > 1.3 ? (1.6 - age) / 0.3 : 1, cy0 = L.by + L.bw / 2;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(10,6,30,0.8)'; ctx.fillRect(0, cy0 - 34 * L.u, L.W, 68 * L.u);
      ctx.fillStyle = goldGrad(ctx, cy0 - 34 * L.u, cy0 + 34 * L.u); ctx.fillRect(0, cy0 - 35 * L.u, L.W, 2 * L.u); ctx.fillRect(0, cy0 + 33 * L.u, L.W, 2 * L.u);
      text(ctx, S.banner.s, L.W / 2, cy0 - 8 * L.u, 26 * L.u, { font: F_TITLE, fill: '#ffe27a', stroke: '#2a0a00' });
      text(ctx, S.banner.sub, L.W / 2, cy0 + 18 * L.u, 11 * L.u, { fill: '#e8dcc0' });
      ctx.globalAlpha = 1;
    }
  }
}

// ================================================================== HUD and buttons
function button(id, label, x, y, w, h, on = true) {
  const pressed = S.pressed === id;
  ctx.save(); if (pressed) { ctx.translate(x + w / 2, y + h / 2); ctx.scale(0.95, 0.95); ctx.translate(-x - w / 2, -y - h / 2); }
  rrect(ctx, x, y, w, h, h * 0.3); ctx.fillStyle = goldGrad(ctx, y, y + h); ctx.fill();
  rrect(ctx, x + 2 * L.u, y + 2 * L.u, w - 4 * L.u, h - 4 * L.u, h * 0.26);
  ctx.fillStyle = on ? lin(ctx, 0, y, 0, y + h, ['#24418e', '#0e1d4c']) : lin(ctx, 0, y, 0, y + h, ['#3a3448', '#1c1828']); ctx.fill();
  text(ctx, label, x + w / 2, y + h / 2 + 1 * L.u, Math.min(10 * L.u, h * 0.4), { fill: on ? '#ffe9a0' : '#9a90a8' });
  ctx.restore();
  S.buttons.push({ id, r: [x, y, w, h] });
}
function drawHud() {
  const u = L.u, g = S.game;
  // title
  ctx.save(); ctx.shadowColor = 'rgba(255,170,40,0.6)'; ctx.shadowBlur = 12 * u;
  text(ctx, 'GODS OF THE REELS', L.W / 2, Y(26), 22 * u, { font: F_TITLE, fill: goldGrad(ctx, Y(14), Y(38)), stroke: '#3a1400', strokeW: 4 * u });
  ctx.restore();
  text(ctx, '— ' + THEME.name + ' —', L.W / 2, Y(48), 10 * u, { fill: '#e8c87a' });
  // score (rolls up, never snaps)
  const sx = L.W / 2, sy = Y(80);
  rrect(ctx, sx - 96 * u, sy - 20 * u, 192 * u, 40 * u, 10 * u); ctx.fillStyle = goldGrad(ctx, sy - 20 * u, sy + 20 * u); ctx.fill();
  rrect(ctx, sx - 93 * u, sy - 17 * u, 186 * u, 34 * u, 8 * u); ctx.fillStyle = '#0c0820'; ctx.fill();
  text(ctx, 'SCORE', sx, sy - 10 * u, 7 * u, { fill: '#c8b48a' });
  text(ctx, Math.round(S.disp).toLocaleString('en-US'), sx, sy + 5 * u, 19 * u, { font: F_UI, weight: 900, fill: '#ffe27a' });
  text(ctx, 'MOVES', sx - 128 * u, sy - 8 * u, 9 * u, { fill: '#c8b48a' });
  text(ctx, (g.moves).toString(), sx - 128 * u, sy + 8 * u, 15 * u, { fill: '#fff' });
  text(ctx, 'BEST', sx + 128 * u, sy - 8 * u, 9 * u, { fill: '#c8b48a' });
  text(ctx, Math.max(SAVE.best, g.score).toLocaleString('en-US'), sx + 128 * u, sy + 8 * u, 13 * u, { fill: '#fff' });
  // below the machine: what's what (step 1 test screen)
  const iy = L.by + L.bw + 30 * u;
  text(ctx, 'Swipe a symbol to swap it with a neighbour', L.W / 2, iy, 11 * u, { weight: 600, fill: '#f0e0c0' });
  const items = [['plain', 'MATCH 4', 'POWER', 'blasts 3×3'], ['cross', 'L / T SHAPE', 'CROSS', 'row + column'], ['orb', 'MATCH 5', 'WILD ORB', 'swap: clears a kind']];
  items.forEach((it, k) => {
    const x = L.W / 2 + (k - 1) * 116 * u, y = iy + 40 * u, n = 26 * u;
    const p = it[0] === 'orb' ? { sp: ORB, s: -1, id: 1 } : { sp: it[0] === 'cross' ? CROSS : POWER, s: 5 - k * 2, id: 2 };
    const save = L.cs; L.cs = n; drawPiece(p, x - 38 * u, y); L.cs = save;
    text(ctx, it[1], x + 10 * u, y - 11 * u, 8 * u, { fill: '#c8b48a', align: 'center' });
    text(ctx, it[2], x + 10 * u, y + 1 * u, 10.5 * u, { fill: '#ffe27a', weight: 900 });
    text(ctx, it[3], x + 10 * u, y + 13 * u, 7.5 * u, { fill: '#d8ccb8', weight: 400 });
  });
  text(ctx, 'Swap two specials together for a bigger blast.', L.W / 2, iy + 72 * u, 9 * u, { weight: 600, fill: '#d8ccb8' });
  text(ctx, 'The Ra sun disk is WILD: it matches anything.', L.W / 2, iy + 86 * u, 9 * u, { weight: 600, fill: '#d8ccb8' });
  // buttons
  const by = Y(640), bh = 38 * u, bw = 82 * u, gap = 6 * u, x0 = L.W / 2 - (bw * 4 + gap * 3) / 2;
  button('new', 'NEW BOARD', x0, by, bw, bh);
  button('gift', 'SPECIALS +', x0 + (bw + gap), by, bw, bh);
  button('sound', SAVE.sound ? 'SOUND ON' : 'SOUND OFF', x0 + (bw + gap) * 2, by, bw, bh, SAVE.sound);
  button('vibe', SAVE.vibe ? 'BUZZ ON' : 'BUZZ OFF', x0 + (bw + gap) * 3, by, bw, bh, SAVE.vibe);
  text(ctx, 'STEP 1 OF 6 · THE MATCH-3 ENGINE', L.W / 2, Y(712), 8.5 * u, { fill: 'rgba(232,200,122,0.7)' });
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
  // chasing lights: a running pattern, all flashing together when something big happens
  const hype = S.hype > S.now, n = CAB.bulbs.length, step = Math.floor(S.now * (hype ? 16 : 7)), bs = BULB[0].width;
  for (let k = 0; k < n; k++) {
    const [bx, by] = CAB.bulbs[k];
    const on = hype ? (k + step) % 2 === 0 : (k + step) % 5 === 0 || (k + step) % 5 === 1;
    ctx.drawImage(BULB[on ? 1 : 0], x0 + bx - bs / 2, y0 + by - bs / 2);
  }
}

// ================================================================== frame
function draw() {
  S.buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(BG, 0, 0);
  ctx.save();
  if (S.shake) ctx.translate(rand(-1, 1) * S.shake, rand(-1, 1) * S.shake);
  drawCabinet();
  ctx.drawImage(BOARDBG, L.bx, L.by);
  ctx.save(); ctx.beginPath(); ctx.rect(L.bx, L.by, L.bw, L.bw); ctx.clip();
  drawBlocks();
  drawPieces();
  drawHint(); drawSelection();
  ctx.restore();
  drawFx();
  ctx.restore();
  drawHud();
  drawText();
}
function update(dt) {
  S.now += dt;
  if (S.ph) { S.phT += dt; if (S.phT >= S.ph.dur) endPhase(); }
  const target = S.game.score;
  if (S.disp < target) S.disp = Math.min(target, S.disp + Math.max(dt * 60, (target - S.disp) * Math.min(1, dt * 5)));
  else S.disp = target;
  if (!busy() && !S.hint && S.now - S.lastAct > CFG.hintAfter) {
    const all = S.game.board.allMoves();
    S.hint = all.length ? all[(Math.random() * all.length) | 0] : null;
  }
  updateFx(dt);
}

// ================================================================== actions
function newGame(seed) {
  S.game = new Game(seed); S.disp = 0; S.ph = null; S.queue = []; S.sel = -1; S.hint = null; S.lastAct = S.now;
  S.particles = []; S.fx = []; S.floaters = [];
  coinShower(40); sfx('special', 0.5);
}
function trySwap(a, b) {
  if (busy() || a < 0 || b < 0 || !S.game.board.swappable(a, b)) return false;
  const r = S.game.move(a, b);
  S.sel = -1; S.hint = null; S.lastAct = S.now;
  if (!r.phases.length) return false;
  if (!r.ok) buzz(8);
  S.queue = r.phases.slice(1); startPhase(r.phases[0]);
  if (r.ok && S.game.score > SAVE.best) { SAVE.best = S.game.score; saveNow(); }
  if (r.chain >= 4) { coinShower(30 + r.chain * 10); }
  return r.ok;
}
/** Test helper: scatter some special symbols on the board so they can be tried right away. */
function giftSpecials() {
  if (busy()) return;
  const b = S.game.board, free = [];
  for (let i = 0; i < N; i++) if (b.cells[i] && !b.cells[i].sp) free.push(i);
  const kinds = [POWER, POWER, CROSS, CROSS, ORB, ORB];
  for (const sp of kinds) {
    const i = free.splice((Math.random() * free.length) | 0, 1)[0];
    b.cells[i] = sp === ORB ? b.piece(-1, ORB) : b.piece(b.cells[i].s === WILD ? 0 : b.cells[i].s, sp);
    S.blockFx.fill(-10); burst(cellX(i), cellY(i), b.cells[i]);
  }
  sfx('special', 0.6); buzz(20);
}

// ================================================================== input
function pt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * L.dpr, (e.clientY - r.top) * L.dpr]; }
const hitButton = (x, y) => S.buttons.find(b => x >= b.r[0] && y >= b.r[1] && x <= b.r[0] + b.r[2] && y <= b.r[1] + b.r[3]);
function onDown(x, y) {
  audioUnlock();
  const b = hitButton(x, y);
  if (b) { S.pressed = b.id; return; }
  const i = cellAt(x, y);
  if (i >= 0 && !isBlock(i) && !busy()) S.drag = { i, x, y };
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
  if (id === 'new') { if (!busy()) newGame(); }
  else if (id === 'gift') giftSpecials();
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
S.game = new Game();
window.addEventListener('resize', resize);
resize();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => build());
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; saveNow(); } });
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.GODS = {
  S, L, CFG,
  get game() { return S.game; },
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  swipe(a, b) { const p = this.cellCenter(a), q = this.cellCenter(b); onDown(p.x, p.y); onMove(q.x, q.y); onUp(q.x, q.y); },
  cellCenter(i) { return { x: cellX(i), y: cellY(i) }; },
  tapButton(id) { const b = S.buttons.find(b => b.id === id); if (!b) return false; onDown(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); onUp(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); return true; },
  busy, newGame, trySwap, giftSpecials,
  frozen: false,
};
