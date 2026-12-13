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
const L = { W: 1, H: 1, u: 1, dpr: 1, safeTop: 0, safeBottom: 0, z: 1, ox: 0, oy: 0, ce: 1, inner: 1, top: 0, cs: 1, bx: 0, by: 0, frame: 0, size: 0 };
let BGS = {}, BG = null, TILES = null, FRAME = null, SCARE = null;
const Y = v => L.top + v * L.u;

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
  L.top = L.safeTop + Math.max(0, (avail - 740 * L.u) / 2);
  BGS = {}; BG = backdrop('beach');
  layoutBoard();
}

/** Zoom the board view to z (1 = whole board), keeping the point (px, py) on screen still. */
function setZoom(z, px = L.bx + L.iw / 2, py = L.by + L.ih / 2) {
  z = clamp(z, 1, CFG.zoomMax);
  const bx = (px - L.bx - L.ox) / L.ce, by = (py - L.by - L.oy) / L.ce; // board position (in cells) under the point
  L.z = z; L.ce = L.cs * z;
  L.ox = px - L.bx - bx * L.ce; L.oy = py - L.by - by * L.ce;
  clampView();
  S.zoomAt = S.now;
}
function clampView() {
  L.ox = clamp(L.ox, L.iw - L.ce * L.cols, 0); L.oy = clamp(L.oy, L.ih - L.ce * L.rows, 0);
}
const zoomable = () => S.run && Math.max(S.run.board.w, S.run.board.h) >= CFG.zoomFrom;

/** Places the board (square, centred) and pre-renders tiles for its cell size. */
function layoutBoard() {
  const u = L.u, cols = S.run ? S.run.board.w : 5, rows = S.run ? S.run.board.h : 5;
  L.cols = cols; L.rows = rows; L.size = cols;
  const maxW = Math.min(L.W - 22 * u, 500 * u), maxH = 500 * u;
  L.frame = Math.round(15 * u);
  L.cs = Math.floor(Math.min((maxW - 2 * L.frame) / cols, (maxH - 2 * L.frame) / rows));
  L.iw = L.cs * cols; L.ih = L.cs * rows; L.inner = Math.max(L.iw, L.ih);
  L.z = 1; L.ox = 0; L.oy = 0; L.ce = L.cs;
  L.bx = Math.round((L.W - L.iw) / 2);
  L.by = Math.round(Y(118) + (500 * u - L.ih) / 2 - 6 * u);
  TILES = makeTiles(L.cs);
  TILES.size = L.cs;
  FRAME = pixelate(makeFrame(L.iw, L.ih, L.frame, S.run ? frameLevel(S.run.lv) : 1));
  SCARE = null;
}
/** How weathered the frame is: the campaign level, or the place for Free Mode and practice. */
const frameLevel = lv => lv.n || { beach: 1, water: 6, sky: 10, space: 14, void: 18 }[lv.backdrop] || 1;
const cellXY = i => ({ x: L.bx + L.ox + (i % L.cols) * L.ce, y: L.by + L.oy + ((i / L.cols) | 0) * L.ce });
function cellAt(x, y) {
  if (x < L.bx || y < L.by || x >= L.bx + L.iw || y >= L.by + L.ih) return -1;
  const cx = Math.floor((x - L.bx - L.ox) / L.ce), cy = Math.floor((y - L.by - L.oy) / L.ce);
  if (cx < 0 || cy < 0 || cx >= L.cols || cy >= L.rows) return -1;
  return cy * L.cols + cx;
}

// ================================================================== drawing helpers
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
// ---------------------------------------------------------------- pixel art look
// The horror art is pixel art, so the backgrounds and the board frame are made the same way: drawn as before, then
// shrunk to chunky pixels (PIX.size units each), their colours stepped down to a small set with an ordered dither,
// and blown back up with hard edges. Done once when each picture is made.
const PIX = { size: 1.8, levels: 12 };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function pixelSize() { return Math.max(2, Math.round(PIX.size * L.u)); }
function pixelate(src, P = pixelSize(), levels = PIX.levels) {
  try { return pixelateNow(src, P, levels); } catch (e) { return src; } // if anything goes wrong, keep the smooth picture
}
function pixelateNow(src, P, levels) {
  const w = Math.ceil(src.width / P), h = Math.ceil(src.height / P);
  const sm = canvas(w, h), sg = sm.getContext('2d');
  sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
  sg.drawImage(src, 0, 0, w, h);
  const img = sg.getImageData(0, 0, w, h), d = img.data, st = 255 / (levels - 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, t = BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47;
    for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.min(255, Math.max(0, Math.round(d[i + ch] / st + t) * st));
    const a = d[i + 3]; d[i + 3] = a < 24 ? 0 : a > 232 ? 255 : Math.round(a / 64 + t) * 64; // soft edges in a few hard steps
  }
  sg.putImageData(img, 0, 0);
  const out = canvas(src.width, src.height), og = out.getContext('2d');
  og.imageSmoothingEnabled = false; og.drawImage(sm, 0, 0, w * P, h * P);
  for (const k of Object.keys(src)) out[k] = src[k]; // keep extras such as a frame's pad
  return out;
}
/** A slab with corners cut in steps, all edges on the pixel grid. */
function pxSlab(c, x, y, w, h, P, steps = 2) {
  const k = steps * P;
  c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w - k, y);
  for (let q = 0; q < steps; q++) { c.lineTo(x + w - k + (q + 1) * P, y + q * P); c.lineTo(x + w - k + (q + 1) * P, y + (q + 1) * P); }
  c.lineTo(x + w, y + h - k);
  for (let q = 0; q < steps; q++) { c.lineTo(x + w - q * P, y + h - k + (q + 1) * P); c.lineTo(x + w - (q + 1) * P, y + h - k + (q + 1) * P); }
  c.lineTo(x + k, y + h);
  for (let q = 0; q < steps; q++) { c.lineTo(x + k - (q + 1) * P, y + h - q * P); c.lineTo(x + k - (q + 1) * P, y + h - (q + 1) * P); }
  c.lineTo(x, y + k);
  for (let q = 0; q < steps; q++) { c.lineTo(x + q * P, y + k - (q + 1) * P); c.lineTo(x + (q + 1) * P, y + k - (q + 1) * P); }
  c.closePath();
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

/** Draws UI text so it pops: a dark outline and drop shadow under it, then the fill (keeps any glow already set). */
function T(c, s, x, y) {
  const m = /([\d.]+)px/.exec(c.font), size = m ? +m[1] : 12 * L.u;
  const fill = c.fillStyle, glow = c.shadowBlur > 0 ? c.shadowColor : null, glowBlur = c.shadowBlur;
  c.save();
  c.lineJoin = 'round';
  c.shadowColor = 'rgba(0,0,0,0.95)'; c.shadowBlur = size * 0.45; c.shadowOffsetX = 0; c.shadowOffsetY = size * 0.13;
  c.lineWidth = Math.max(1.5, size * 0.14); c.strokeStyle = 'rgba(2,5,8,0.92)'; c.strokeText(s, x, y);
  c.shadowOffsetY = 0;
  if (glow) { c.shadowColor = glow; c.shadowBlur = glowBlur; } else c.shadowBlur = 0;
  c.fillStyle = fill; c.fillText(s, x, y);
  c.restore();
}

/** A soft dark pool behind text, so it reads cleanly over sigils and glows. */
function halo(c, x, y, rw, rh, a = 0.75) {
  c.save(); c.translate(x, y); c.scale(1, rh / rw);
  c.fillStyle = radial(c, 0, 0, 0, rw, [[0, `rgba(2,5,8,${a})`], [0.55, `rgba(2,5,8,${a * 0.7})`], [1, 'rgba(2,5,8,0)']]);
  c.beginPath(); c.arc(0, 0, rw, 0, TAU); c.fill();
  c.restore();
}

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

// The owner's horror art: PNGs beside the scripts, backgrounds cut out. Once a picture loads it replaces that
// horror's code-drawn stand-in everywhere; until then, or if the file is missing, the drawing stands in. Two copies
// are made once per picture: one with a soft sea-green rim so it reads on dark stone, one tinted and rimmed red
// for a released horror. Add a horror here when its art arrives.
const HORROR_ART = { deepone: 'deep-one.png', goo: 'great-old-one.png', shoggoth: 'shoggoth.png', angles: 'angles.png', herald: 'herald.png' };
// How a released horror looks. Most are rimmed and tinted red; the Thing in the Angles is red already, so when it's
// released it burns white-hot instead (a pale gold rim and a bright glow laid over it) and still reads as changed.
const RELEASED_LOOK = { angles: { rim: 'rgba(255,238,196,1)', tint: 'rgba(255,170,90,0.22)', op: 'lighter' } };
const ART = {};
for (const [type, file] of Object.entries(HORROR_ART)) {
  const img = new Image();
  img.onload = () => { try { ART[type] = artSprites(img, RELEASED_LOOK[type]); } catch (e) { delete ART[type]; } };
  img.src = file;
}
function artSprites(img, look) {
  const w = img.naturalWidth, h = img.naturalHeight, pad = Math.round(h * 0.05);
  const make = (rim, tint, op = 'source-atop') => {
    const c2 = canvas(w + pad * 2, h + pad * 2), g = c2.getContext('2d');
    g.shadowColor = rim; g.shadowBlur = pad * 0.8;
    g.drawImage(img, pad, pad); g.drawImage(img, pad, pad); // the rim glow, twice for strength
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    if (tint) {
      const t2 = canvas(w, h), tg = t2.getContext('2d');
      if (op === 'lighter') { // a glow added on top of the art itself, the shape of the art
        tg.fillStyle = tint; tg.fillRect(0, 0, w, h); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(img, 0, 0);
        g.drawImage(img, pad, pad); g.globalCompositeOperation = 'lighter';
      } else { tg.drawImage(img, 0, 0); tg.globalCompositeOperation = 'source-atop'; tg.fillStyle = tint; tg.fillRect(0, 0, w, h); }
      g.drawImage(t2, pad, pad);
    } else g.drawImage(img, pad, pad);
    return c2;
  };
  const rel = look ? make(look.rim, look.tint, look.op) : make('rgba(255,60,40,0.95)', 'rgba(190,10,20,0.42)');
  return { calm: make('rgba(150,240,210,0.9)'), red: rel, aspect: (w + pad * 2) / (h + pad * 2) };
}
// The jaws scare's teeth, drawn as chunky pixel art to sit with the owner's horror pictures: yellowed curved fangs
// of mixed sizes with dark outlines, set in purple-black gums with teal slime hanging between them. One strip per
// screen width, cached; the bottom jaw is the same kind of strip flipped (with its own teeth).
const JAW_GUM = 9, JAW_CACHE = {};
function jawStrip(W, top, near) {
  const key = W + ':' + top + ':' + near;
  if (JAW_CACHE[key]) return JAW_CACHE[key];
  const H = JAW_GUM + 30, R = mulberry32(top ? 6661 : 9133);
  const px = new Uint8ClampedArray(W * H * 4), id = new Int32Array(W * H), col = new Array(W * H); // id: 0 empty, 1 gum, 2 slime, 3+ a tooth
  const set = (x, y, k, rgb) => { if (x < 0 || y < 0 || x >= W || y >= H) return; id[y * W + x] = k; col[y * W + x] = rgb; };
  // gums: dark, fleshy and lumpy, like the insides of the mouths in the pictures
  const lipAt = [];
  for (let x = 0; x < W; x++) {
    const lip = JAW_GUM - 1 + Math.round(Math.sin(x * 0.31) * 0.9 + Math.sin(x * 0.13 + 1.3) * 0.8);
    lipAt[x] = lip;
    for (let y = 0; y <= lip; y++) {
      const hl = y === lip - 1 && (x * 5 + 3) % 7 < 4;
      set(x, y, 1, hl ? [138, 70, 92] : y >= lip - 2 ? [96, 40, 62] : y >= lip - 4 ? [62, 24, 44] : [34, 14, 28]);
    }
  }
  // teeth: separate curved fangs with outlines, mostly middling, a long one every few
  let x = 1, n = 3;
  while (x < W) {
    const fang = R() < 0.3, w = fang ? 6 + (R() * 3 | 0) : 4 + (R() * 3 | 0);
    const len = fang ? 17 + (R() * 9 | 0) : 7 + (R() * 6 | 0), lean = (R() - 0.5) * (fang ? 6 : 3);
    const root = lipAt[Math.min(W - 1, x + (w >> 1))] - 1;
    for (let y = 0; y < len; y++) {
      const f = y / len, half = (w / 2) * Math.pow(1 - f, 0.7), mid = x + w / 2 + lean * f * f;
      const x0 = Math.round(mid - half), x1 = Math.max(x0 + 1, Math.round(mid + half));
      for (let xx = x0; xx < x1; xx++) {
        const side = (xx - x0 + 0.5) / (x1 - x0);
        let rgb = f < 0.5 ? [238, 222, 176] : f < 0.8 ? [212, 182, 116] : [156, 116, 64];
        if (side > 0.62) rgb = [rgb[0] * 0.74 | 0, rgb[1] * 0.7 | 0, rgb[2] * 0.62 | 0];
        else if (side < 0.3 && f < 0.6) rgb = [252, 244, 214];
        if (near && f > 0.72) rgb = side > 0.62 ? [120, 10, 16] : [176, 22, 26];
        set(xx, root + y, n, rgb);
      }
    }
    n++; x += w + 1 + (R() < 0.3 ? 2 : 0);
  }
  // a few strands of teal slime hanging from the gums between teeth
  for (let k = 0; k < W / 14; k++) {
    const sx = R() * W | 0, sl = 3 + (R() * 8 | 0);
    for (let y = lipAt[sx]; y < lipAt[sx] + sl; y++) { if (id[y * W + sx] >= 3) break; set(sx, y, 2, y === lipAt[sx] + sl - 1 ? [150, 220, 190] : [64, 124, 112]); }
  }
  // dark outline wherever a tooth or slime meets anything else, so each fang stands apart
  const out = [16, 8, 14];
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const i = y * W + xx, k = id[i], o = i * 4;
    let edge = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = xx + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const m = id[ny * W + nx];
      if (m >= 2 && m !== k && (k < 2 || m < k)) edge = true; // empty/gum next to a tooth, or the seam between two teeth
    }
    const rgb = edge ? out : k ? col[i] : null;
    if (rgb) { px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; px[o + 3] = 255; }
  }
  const cv = canvas(W, H); cv.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0);
  return (JAW_CACHE[key] = cv);
}
/** A horror's art in an s-wide slot (s = the width its drawing uses). It breathes a little. */
function drawArt(c, type, x, y, s, red, t) {
  const A = ART[type], spr = red ? A.red : A.calm, hh = s * 1.3 * (1 + 0.015 * Math.sin(t * 2.2)), ww = hh * A.aspect;
  c.drawImage(spr, x - ww / 2, y - hh * 0.5, ww, hh);
}
/** A long horror's art (the two-tile Shoggoth) filling a w x h box; turned on its side when the box stands upright. */
function drawArtBox(c, type, x, y, w, h, red, t) {
  const A = ART[type], spr = red ? A.red : A.calm, horiz = w >= h;
  const L = horiz ? w : h, S2 = horiz ? h : w, b = 1 + 0.015 * Math.sin(t * 2.2);
  let ww = L * 1.12 * b, hh = ww / A.aspect;
  if (hh > S2 * 1.6) { hh = S2 * 1.6; ww = hh * A.aspect; }
  c.save(); c.translate(x, y); if (!horiz) c.rotate(-Math.PI / 2);
  c.drawImage(spr, -ww / 2, -hh / 2, ww, hh);
  c.restore();
}

// A horror's name scratched in red behind its picture: the letters are made of claw marks, with a few gouges that
// overshoot them. Made once per horror and size, then cached.
const SCRATCH = {};
// Horrors whose art is red themselves: their scratched name gets a thick black backing so it stands off the art.
const SCRATCH_DARK = { angles: true };
const SCRATCH_LINES = { deepone: ['DEEP', 'ONE'], goo: ['GREAT', 'OLD ONE'], shoggoth: ['SHOGGOTH'], angles: ['THING IN', 'THE ANGLES'], herald: ['HERALD'] };
function scratchName(type, w) {
  w = Math.max(40, Math.round(w));
  const key = type + ':' + w;
  if (SCRATCH[key]) return SCRATCH[key];
  const lines = SCRATCH_LINES[type] || [HORROR_TYPES[type].name.toUpperCase()];
  const font = px => `700 ${px}px ${F_TITLE}`;
  const m = canvas(4, 4).getContext('2d'); m.font = font(100);
  const widest = Math.max(...lines.map(l => m.measureText(l).width));
  const fs = Math.min(100 * w * 0.98 / widest, w * 0.42), lh = fs * 1.0, h = Math.ceil(lh * lines.length + fs * 0.6);
  const txt = canvas(w, h), tg = txt.getContext('2d');
  tg.font = font(fs); tg.textAlign = 'center'; tg.textBaseline = 'middle'; tg.fillStyle = '#fff';
  lines.forEach((l, k) => tg.fillText(l, w / 2, fs * 0.3 + lh * (k + 0.5)));
  const R = mulberry32(key.length * 7919 + type.charCodeAt(0) * 131 + w);
  const claw = (g, x0, y0, x1, y1, lw, col) => { // a jagged claw stroke
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0);
    for (let q = 1; q <= 4; q++) { const t = q / 4; g.lineTo(x0 + (x1 - x0) * t + (R() - 0.5) * lw * 2.5, y0 + (y1 - y0) * t); }
    g.stroke();
  };
  // the letters, filled with dense slanted claw marks
  const sc = canvas(w, h), g = sc.getContext('2d'); g.lineCap = 'round';
  for (let x = -h * 0.4; x < w + h * 0.2; x += fs * 0.05) {
    const lean = h * (0.22 + R() * 0.12), lw = fs * (0.03 + R() * 0.05);
    const col = R() < 0.15 ? '#ff5040' : R() < 0.55 ? '#c4101c' : '#86040c';
    claw(g, x + lean, -2, x + (R() - 0.5) * fs * 0.03, h + 2, lw, col);
  }
  g.globalCompositeOperation = 'destination-in'; g.drawImage(txt, 0, 0);
  // the finished name: a dark smear under the letters, the claw-mark letters, then gouges and drips over them
  const out = canvas(w, h), o = out.getContext('2d'); o.lineCap = 'round';
  const dark = SCRATCH_DARK[type];
  o.globalAlpha = dark ? 1 : 0.55; o.filter = 'none'; o.shadowColor = 'rgba(40,0,0,0.9)'; o.shadowBlur = fs * (dark ? 0.2 : 0.12);
  if (dark) for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; o.drawImage(txt, Math.cos(a) * fs * 0.07, Math.sin(a) * fs * 0.07); }
  else o.drawImage(txt, 0, 0);
  o.globalCompositeOperation = 'source-in'; o.fillStyle = dark ? 'rgba(6,0,2,0.95)' : 'rgba(30,0,2,0.8)'; o.fillRect(0, 0, w, h);
  o.globalCompositeOperation = 'source-over'; o.shadowBlur = 0; o.globalAlpha = 1;
  o.drawImage(sc, 0, 0);
  for (let k = 0; k < 3; k++) { // three gouges, like one swipe of a claw, overshooting the letters
    const x0 = w * (0.12 + R() * 0.2) + k * fs * 0.16, y0 = h * (0.02 + R() * 0.1);
    o.globalAlpha = 0.55 - k * 0.1; claw(o, x0, y0, x0 + w * 0.5, h * (0.9 + R() * 0.1), fs * 0.035, '#b00814');
  }
  o.globalAlpha = 0.8;
  for (let k = 0; k < Math.round(w / fs * 3); k++) { // drips running down from the letters
    const x = w * (0.08 + R() * 0.84), y = fs * 0.3 + lh * (((R() * lines.length) | 0) + 0.5) + fs * 0.25, len = fs * (0.15 + R() * 0.45);
    o.strokeStyle = '#8a0410'; o.lineWidth = fs * (0.025 + R() * 0.02);
    o.beginPath(); o.moveTo(x, y); o.lineTo(x + (R() - 0.5) * 2, y + len); o.stroke();
    o.fillStyle = '#8a0410'; o.beginPath(); o.arc(x, y + len, o.lineWidth * 0.9, 0, TAU); o.fill();
  }
  o.globalAlpha = 1;
  return (SCRATCH[key] = out);
}
/** Draws a horror's scratched name centred at (x, y), w wide, flickering faintly. */
function drawScratchName(c, type, x, y, w, alpha = 1) {
  if (!SCRATCH_LINES[type] || alpha <= 0) return;
  const img = scratchName(type, w);
  c.save(); c.globalAlpha *= alpha * (0.88 + 0.12 * Math.sin(S.now * 7 + type.length));
  c.translate(x, y); c.rotate(-0.05);
  c.drawImage(img, -img.width / 2, -img.height / 2);
  c.restore();
}

/**
 * A Deep One: a gaunt fish-skull face with mismatched milky eyes, a gaping maw of needle teeth, gill slashes,
 * and a beard of feelers. s = face width, red = released, t = time (feelers writhe), drawn in a 100-unit box.
 * Stand-in art, built so a painted sprite can replace it later.
 */
function drawDeepOne(c, x, y, s, red, eyeGlow = 1, t = 0) {
  if (ART.deepone) { drawArt(c, 'deepone', x, y, s, red, t); return; }
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const rim = red ? 'rgba(255,70,50,0.85)' : 'rgba(150,240,210,0.6)';
  // feelers hanging from the jaw (drawn first, behind the head)
  for (let k = 0; k < 7; k++) {
    const bx = -24 + k * 8, len = 26 + (k % 3) * 9 + (k === 3 ? 10 : 0);
    let px = bx, py = 40, w = 6.5;
    for (let sgm = 0; sgm < 8; sgm++) {
      const sw = Math.sin(t * 2.2 + k * 1.7 + sgm * 0.7) * (2 + sgm * 0.9);
      const nx = bx + sw + (k - 3) * sgm * 0.9, ny = 40 + (sgm + 1) * len / 8;
      c.strokeStyle = red ? (sgm % 2 ? '#3a0408' : '#4e0a10') : (sgm % 2 ? '#13241f' : '#1a302a');
      c.lineWidth = w; c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      px = nx; py = ny; w *= 0.8;
    }
  }
  // head: narrow ridged brow, sunken cheeks, a jaw that flares wide
  const head = new Path2D('M0 -60 C10 -60 18 -52 22 -44 C30 -36 34 -24 33 -10 C32 -2 38 6 44 16 C50 28 44 42 30 48 C18 53 -18 53 -30 48 C-44 42 -50 28 -44 16 C-38 6 -32 -2 -33 -10 C-34 -24 -30 -36 -22 -44 C-18 -52 -10 -60 0 -60 Z');
  c.fillStyle = red ? lin(c, -40, -60, 30, 50, ['#5a0c12', '#2a0306', '#0c0002']) : lin(c, -40, -60, 30, 50, ['#3e5c52', '#182e28', '#050c0a']);
  c.fill(head);
  c.save(); c.clip(head);
  // mottled, wet skin
  const spots = [[-20, -30, 5], [14, -40, 4], [26, -6, 6], [-28, 8, 5], [6, -22, 3], [-10, -46, 3], [32, 22, 4], [-36, 26, 4]];
  c.fillStyle = 'rgba(0,0,0,0.35)';
  for (const [sx, sy, r] of spots) { c.beginPath(); c.ellipse(sx, sy, r, r * 0.7, 0.4, 0, TAU); c.fill(); }
  c.strokeStyle = red ? 'rgba(255,150,130,0.25)' : 'rgba(200,255,235,0.22)'; c.lineWidth = 1.6;
  for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(-14 + k * 9, -50 + k * 3, 10, 1.15 * Math.PI, 1.5 * Math.PI); c.stroke(); } // wet glints
  // ridge down the brow
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -58); c.quadraticCurveTo(2, -40, 0, -26); c.stroke();
  // side shadow for a hard, cruel light
  c.fillStyle = lin(c, -50, 0, 50, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']); c.fillRect(-50, -60, 100, 120);
  c.restore();
  c.strokeStyle = rim; c.lineWidth = 2.2; c.stroke(head);
  // gill slashes, raw inside
  for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
    c.strokeStyle = red ? '#ff2a20' : '#7a1a1e'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(sd * (30 + k * 2.5), 4 + k * 7); c.quadraticCurveTo(sd * (37 + k * 2), 8 + k * 7, sd * (40 + k * 2), 14 + k * 7); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 1; c.stroke();
  }
  // the maw: wide open, a glow deep in the throat
  const maw = new Path2D('M-27 14 C-16 6 16 6 27 14 C31 26 22 44 0 47 C-22 44 -31 26 -27 14 Z');
  c.fillStyle = '#020000'; c.fill(maw);
  c.save(); c.clip(maw);
  c.fillStyle = radial(c, 0, 34, 0, 18, [red ? 'rgba(255,40,20,0.75)' : 'rgba(180,220,90,0.35)', 'rgba(0,0,0,0)']); c.fillRect(-30, 6, 60, 44);
  c.restore();
  c.fillStyle = red ? '#f4d8c8' : '#e2dcc4';
  for (let k = 0; k < 11; k++) { // needle teeth, top row hanging down, bottom row jutting up
    const f = k / 10, tx = -24 + f * 48;
    const top = 11 + Math.pow(Math.abs(f - 0.5) * 2, 2) * 6, lt = 9 + (k % 2) * 6 + (k === 2 || k === 8 ? 5 : 0);
    c.beginPath(); c.moveTo(tx - 1.8, top); c.lineTo(tx + 0.4, top + lt); c.lineTo(tx + 1.8, top); c.closePath(); c.fill();
    if (k > 0 && k < 10) {
      const bot = 44 - Math.pow(Math.abs(f - 0.5) * 2, 2) * 9, lb = 6 + (k % 2) * 5;
      c.beginPath(); c.moveTo(tx - 1.6, bot); c.lineTo(tx - 0.2, bot - lb); c.lineTo(tx + 1.6, bot); c.closePath(); c.fill();
    }
  }
  c.strokeStyle = rim; c.lineWidth = 1.6; c.stroke(maw);
  // slime drips off the jaw
  c.fillStyle = red ? 'rgba(200,30,30,0.8)' : 'rgba(170,220,150,0.55)';
  for (const [dx, dl] of [[-12, 9], [5, 13], [17, 7]]) {
    const ly = 46 + dl + Math.sin(t * 3 + dx) * 2;
    c.beginPath(); c.moveTo(dx - 1.6, 45); c.quadraticCurveTo(dx - 1.2, ly - 3, dx, ly); c.quadraticCurveTo(dx + 1.2, ly - 3, dx + 1.6, 45); c.fill();
    c.beginPath(); c.arc(dx, ly, 2, 0, TAU); c.fill();
  }
  // eyes: mismatched, milky, with pinprick pupils; a third, half-shut eye on the brow
  const eyes = [[-17, -14, 9.5, 0.2], [18, -10, 13, -0.15], [0, -38, 4.5, 0]];
  eyes.forEach(([ex, ey, er, tilt], k) => {
    const glow = red ? '#ff2a14' : PAL.sick;
    c.fillStyle = radial(c, ex, ey, 0, er * 2.4, [rgba(glow, 0.6 * eyeGlow), rgba(glow, 0)]);
    c.beginPath(); c.arc(ex, ey, er * 2.4, 0, TAU); c.fill();
    c.fillStyle = radial(c, ex, ey + 1, er * 0.8, er * 1.7, ['rgba(0,0,0,0.85)', 'rgba(0,0,0,0)']); c.beginPath(); c.arc(ex, ey + 1, er * 1.7, 0, TAU); c.fill(); // sunken socket
    c.save(); c.beginPath(); c.ellipse(ex, ey, er, k === 2 ? er * 0.45 : er * 0.85, tilt, 0, TAU); c.clip();
    c.fillStyle = radial(c, ex - er * 0.3, ey - er * 0.3, 0, er * 1.2, red ? ['#ffe0c0', '#ff5030', '#600800'] : ['#ffffff', '#d8e0b8', '#5a6a30']);
    c.fillRect(ex - er, ey - er, er * 2, er * 2);
    c.strokeStyle = red ? 'rgba(120,0,0,0.8)' : 'rgba(160,30,30,0.6)'; c.lineWidth = 0.8; // veins
    for (let v = 0; v < 5; v++) { const va = v * 1.3 + k; c.beginPath(); c.moveTo(ex + Math.cos(va) * er, ey + Math.sin(va) * er); c.lineTo(ex + Math.cos(va + 0.3) * er * 0.4, ey + Math.sin(va + 0.3) * er * 0.4); c.stroke(); }
    const look = Math.sin(t * 1.7 + k * 2) * er * 0.15;
    c.fillStyle = '#000'; c.beginPath(); c.arc(ex + look, ey + er * 0.05, Math.max(1, er * 0.17), 0, TAU); c.fill();
    c.restore();
    c.strokeStyle = red ? 'rgba(90,0,0,0.9)' : 'rgba(10,20,10,0.9)'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(ex, ey, er, k === 2 ? er * 0.45 : er * 0.85, tilt, 0, TAU); c.stroke();
  });
  c.restore();
}

// ---- the other horrors (all stand-in art, drawn in a 100-unit box centred on x, y; s = width) ----

/** A small glowing eye used by several horrors. */
function hEye(c, x, y, r, red, t = 0, k = 0) {
  const glow = red ? '#ff2a14' : PAL.sick;
  c.fillStyle = radial(c, x, y, 0, r * 2.2, [rgba(glow, 0.55), rgba(glow, 0)]); c.beginPath(); c.arc(x, y, r * 2.2, 0, TAU); c.fill();
  c.fillStyle = radial(c, x - r * 0.3, y - r * 0.3, 0, r * 1.2, red ? ['#ffe0c0', '#ff4020', '#500600'] : ['#ffffff', '#e0e8b0', '#4a5a20']);
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.ellipse(x + Math.sin(t * 1.6 + k) * r * 0.2, y, r * 0.22, r * 0.62, 0, 0, TAU); c.fill();
}

/** Great Old One: a heavy domed skull crowned with horns, a cluster of eyes, a beard of thick tentacles. */
function drawGoo(c, x, y, s, red, glow = 1, t = 0) {
  if (ART.goo) { drawArt(c, 'goo', x, y - s * 0.02, s, red, t); return; }
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineCap = 'round'; c.lineJoin = 'round';
  const skin = red ? ['#6a1018', '#300408', '#100002'] : ['#4a4a78', '#24264a', '#0a0a1c'], rim = red ? 'rgba(255,80,60,0.8)' : 'rgba(170,160,255,0.6)';
  // tentacle beard
  for (let k = 0; k < 6; k++) {
    let px = -22 + k * 8.8, py = 18, wdt = 9;
    for (let sg = 0; sg < 9; sg++) {
      const nx = -22 + k * 8.8 + Math.sin(t * 1.8 + k * 1.3 + sg * 0.6) * (1 + sg * 1.1) + (k - 2.5) * sg * 1.2, ny = 18 + (sg + 1) * (4.2 + (k % 2) * 0.8);
      c.strokeStyle = red ? (sg % 2 ? '#3a0408' : '#520a12') : (sg % 2 ? '#1c1e3a' : '#2a2c52'); c.lineWidth = wdt;
      c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      px = nx; py = ny; wdt *= 0.84;
    }
    c.fillStyle = red ? 'rgba(255,120,100,0.4)' : 'rgba(190,180,255,0.35)'; // suckers
    for (let q = 0; q < 3; q++) { c.beginPath(); c.arc(-22 + k * 8.8 + (k - 2.5) * q * 2, 26 + q * 8, 1.3, 0, TAU); c.fill(); }
  }
  // horns
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
    c.fillStyle = red ? '#2a0204' : '#14142a';
    c.beginPath(); c.moveTo(sd * (10 + k * 10), -34 + k * 6); c.quadraticCurveTo(sd * (18 + k * 14), -58 + k * 4, sd * (24 + k * 16), -66 + k * 10);
    c.quadraticCurveTo(sd * (18 + k * 10), -46 + k * 6, sd * (20 + k * 10), -30 + k * 6); c.closePath(); c.fill();
    c.strokeStyle = rim; c.lineWidth = 1.2; c.stroke();
  }
  // the head
  const head = new Path2D('M0 -46 C26 -46 42 -30 42 -8 C42 10 30 24 0 26 C-30 24 -42 10 -42 -8 C-42 -30 -26 -46 0 -46 Z');
  c.fillStyle = lin(c, -30, -46, 30, 26, skin); c.fill(head);
  c.save(); c.clip(head);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2; // folds
  for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(0, -10 + k * 4, 30 - k * 4, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); }
  c.fillStyle = lin(c, -42, 0, 42, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.5)']); c.fillRect(-50, -50, 100, 80);
  c.restore();
  c.strokeStyle = rim; c.lineWidth = 2.2; c.stroke(head);
  // a crown of eyes
  [[-18, -8, 6], [0, -14, 8.5], [18, -8, 6], [-28, 4, 3.5], [28, 4, 3.5], [-9, 6, 3], [9, 6, 3]].forEach(([ex, ey, r], k) => hEye(c, ex, ey, r * (0.8 + 0.2 * glow), red, t, k));
  c.restore();
}

/** Shoggoth: a heap of dark, oily protoplasm boiling with eyes and mouths. Fills a w x h box (two tiles on the board). */
function drawShoggoth(c, x, y, w, h, red, glow = 1, t = 0) {
  if (ART.shoggoth) { drawArtBox(c, 'shoggoth', x, y, w, h, red, t); return; }
  c.save(); c.translate(x, y);
  const m = Math.min(w, h), long = Math.max(w, h), horiz = w >= h;
  const blob = new Path2D();
  const N = 28;
  for (let k = 0; k <= N; k++) {
    const a = k / N * TAU, wob = 1 + 0.08 * Math.sin(a * 5 + t * 2.4) + 0.05 * Math.sin(a * 9 - t * 3.1);
    const px = Math.cos(a) * (w / 2) * 0.92 * wob, py = Math.sin(a) * (h / 2) * 0.88 * wob;
    k ? blob.lineTo(px, py) : blob.moveTo(px, py);
  }
  blob.closePath();
  c.fillStyle = radial(c, -w * 0.15, -h * 0.2, 0, long * 0.7, red ? ['#5a0a10', '#280206', '#0a0000'] : ['#28342e', '#0c1412', '#020403']);
  c.fill(blob);
  c.save(); c.clip(blob);
  // iridescent oily sheen
  c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) {
    const hue = red ? 0 : (140 + k * 50 + t * 20) % 360;
    c.strokeStyle = `hsla(${hue},70%,60%,0.12)`; c.lineWidth = m * 0.05;
    c.beginPath(); c.ellipse(Math.sin(t + k) * w * 0.1, -h * 0.1 + k * h * 0.08, w * (0.35 - k * 0.05), h * (0.25 - k * 0.04), 0.2 * k, Math.PI, TAU); c.stroke();
  }
  c.globalCompositeOperation = 'source-over';
  // mouths
  for (let k = 0; k < 2; k++) {
    const mx = (horiz ? (k ? 0.22 : -0.25) * w : 0.1 * w), my = (horiz ? 0.18 * h : (k ? 0.25 : -0.22) * h);
    c.fillStyle = '#000'; c.beginPath(); c.ellipse(mx, my, m * 0.14, m * 0.06 + m * 0.03 * Math.sin(t * 3 + k), 0, 0, TAU); c.fill();
    c.fillStyle = red ? '#f0c8b8' : '#ddd8c0';
    for (let q = -2; q <= 2; q++) { c.beginPath(); c.moveTo(mx + q * m * 0.05 - m * 0.015, my - m * 0.04); c.lineTo(mx + q * m * 0.05, my); c.lineTo(mx + q * m * 0.05 + m * 0.015, my - m * 0.04); c.fill(); }
  }
  c.restore();
  // eyes everywhere, of every size
  const eyes = [[-0.3, -0.2, 0.1], [0.05, -0.28, 0.13], [0.32, -0.12, 0.08], [-0.1, 0.02, 0.06], [0.2, 0.08, 0.05], [-0.36, 0.12, 0.05], [0.4, 0.22, 0.04], [-0.05, -0.05, 0.035], [0.12, -0.02, 0.03]];
  eyes.forEach(([ex, ey, r], k) => {
    const open = 0.5 + 0.5 * Math.sin(t * 1.3 + k * 2.1);
    if (open < 0.15) return;
    hEye(c, ex * w, ey * h, r * m * 1.1 * (0.85 + 0.15 * glow), red, t, k);
  });
  c.strokeStyle = red ? 'rgba(255,70,50,0.7)' : 'rgba(150,240,190,0.4)'; c.lineWidth = Math.max(1, m * 0.025); c.stroke(blob);
  c.restore();
}

/** Thing in the Angles: a lean shape made only of hard right angles and shards, with one slit of an eye. */
function drawAngles(c, x, y, s, red, glow = 1, t = 0) {
  if (ART.angles) { drawArt(c, 'angles', x, y, s, red, t); return; }
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineJoin = 'miter';
  const col = red ? '#ff3a28' : '#9ae8ff', dark = red ? '#200204' : '#060c14';
  // lines it moves along: straight up/down/left/right
  c.strokeStyle = rgba(col, 0.25 * glow); c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(-50, 0); c.lineTo(50, 0); c.moveTo(0, -50); c.lineTo(0, 50); c.stroke();
  // body: stacked shards
  const shards = [[[-30, 22], [0, -42], [6, 10]], [[30, 24], [-2, -38], [-8, 12]], [[-20, 40], [0, 6], [22, 38]], [[-42, -6], [-8, -10], [-16, 18]], [[42, -4], [10, -12], [16, 20]]];
  shards.forEach((tri, k) => {
    const j = Math.sin(t * 2 + k * 1.7) * 1.5;
    c.beginPath(); c.moveTo(tri[0][0] + j, tri[0][1]); c.lineTo(tri[1][0], tri[1][1] - j); c.lineTo(tri[2][0] - j, tri[2][1]); c.closePath();
    c.fillStyle = lin(c, tri[1][0], tri[1][1], tri[0][0], tri[0][1], red ? ['#5a0c10', dark] : ['#2a4660', dark]); c.fill();
    c.strokeStyle = rgba(col, 0.75); c.lineWidth = 1.6; c.stroke();
  });
  // limbs at right angles
  c.strokeStyle = rgba(col, 0.9); c.lineWidth = 2.4; c.lineCap = 'square';
  c.beginPath(); c.moveTo(-14, 18); c.lineTo(-34, 18); c.lineTo(-34, 40); c.moveTo(14, 18); c.lineTo(34, 18); c.lineTo(34, 40);
  c.moveTo(-10, -20); c.lineTo(-30, -20); c.lineTo(-30, -40); c.moveTo(10, -20); c.lineTo(30, -20); c.lineTo(30, -40); c.stroke();
  // the eye: a single horizontal slit
  c.fillStyle = radial(c, 0, -6, 0, 26, [rgba(col, 0.6 * glow), rgba(col, 0)]); c.fillRect(-30, -30, 60, 50);
  c.fillStyle = '#000'; c.beginPath(); c.moveTo(-16, -6); c.lineTo(0, -11); c.lineTo(16, -6); c.lineTo(0, -1); c.closePath(); c.fill();
  c.fillStyle = red ? '#ffd0a0' : '#ffffff'; c.beginPath(); c.moveTo(-12, -6); c.lineTo(0, -9); c.lineTo(12, -6); c.lineTo(0, -3); c.closePath(); c.fill();
  c.fillStyle = '#000'; c.fillRect(-1.2 + Math.sin(t * 1.5) * 4, -9, 2.4, 6);
  c.restore();
}

/** Herald: a hooded, robed figure with a smooth bone mask and a halo of spikes. Its message is never quite clear. */
function drawHerald(c, x, y, s, red, glow = 1, t = 0) {
  if (ART.herald) { drawArt(c, 'herald', x, y, s, red, t); return; }
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineJoin = 'round';
  const col = red ? '#ff4030' : '#c8a8ff';
  // halo of spikes, slowly turning
  c.save(); c.translate(0, -18); c.rotate(t * 0.3);
  c.fillStyle = rgba(col, 0.25 + 0.15 * glow);
  for (let k = 0; k < 14; k++) { c.rotate(TAU / 14); c.beginPath(); c.moveTo(-2.5, -30); c.lineTo(0, -52 - (k % 2) * 8); c.lineTo(2.5, -30); c.fill(); }
  c.strokeStyle = rgba(col, 0.7); c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.stroke();
  c.restore();
  // robes
  c.fillStyle = lin(c, 0, -30, 0, 52, red ? ['#4a0610', '#140002'] : ['#2c2244', '#0a0612']);
  c.beginPath(); c.moveTo(-14, -30); c.quadraticCurveTo(-36, 10, -40, 52); c.lineTo(40, 52); c.quadraticCurveTo(36, 10, 14, -30); c.closePath(); c.fill();
  c.strokeStyle = rgba(col, 0.5); c.lineWidth = 1.4; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.2;
  for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 5, -6); c.quadraticCurveTo(k * 10, 24, k * 14, 52); c.stroke(); }
  // hood
  c.fillStyle = red ? '#2a0206' : '#16102a';
  c.beginPath(); c.moveTo(0, -48); c.quadraticCurveTo(24, -44, 22, -14); c.lineTo(-22, -14); c.quadraticCurveTo(-24, -44, 0, -48); c.fill();
  // the mask: smooth, featureless but for one vertical mouth
  c.fillStyle = radial(c, -3, -32, 0, 18, red ? ['#ffd8c8', '#d08070', '#602018'] : ['#fffaf0', '#e0d8c8', '#8a8070']);
  c.beginPath(); c.ellipse(0, -30, 12, 15, 0, 0, TAU); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.ellipse(0, -24, 1.4, 5 + 1.5 * Math.sin(t * 4), 0, 0, TAU); c.fill();
  c.fillStyle = rgba(col, 0.6 * glow); // two pinpricks where eyes should be
  for (const sd of [-1, 1]) { c.beginPath(); c.arc(sd * 5, -34, 1.2, 0, TAU); c.fill(); }
  // hands holding a long horn
  c.strokeStyle = red ? '#e0a090' : '#d8c8a8'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-6, 6); c.quadraticCurveTo(20, 0, 34, -16); c.stroke();
  c.fillStyle = red ? '#e0a090' : '#d8c8a8'; c.beginPath(); c.moveTo(34, -16); c.lineTo(44, -26); c.lineTo(38, -12); c.closePath(); c.fill();
  c.restore();
}

/** Any horror by type, in an s-wide square (shoggoths squeeze into a squat blob). */
function drawHorror(c, type, x, y, s, red, glow = 1, t = 0) {
  if (type === 'goo') drawGoo(c, x, y + s * 0.02, s, red, glow, t);
  else if (type === 'shoggoth') drawShoggoth(c, x, y, s, s * 0.8, red, glow, t);
  else if (type === 'angles') drawAngles(c, x, y, s * 0.92, red, glow, t);
  else if (type === 'herald') drawHerald(c, x, y + s * 0.04, s * 0.9, red, glow, t);
  else drawDeepOne(c, x, y, s, red, glow, t);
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

/** The backdrop for a place, made once per screen size. */
function backdrop(id) {
  if (!BGS[id]) BGS[id] = pixelate((BACKDROP_ART[id] || makeBeach)(L.W, L.H));
  return BGS[id];
}
const currentBackdrop = () => S.screen === 'play' && S.run ? S.run.lv.backdrop : S.screen === 'recap' || S.screen === 'ending' ? 'void' : 'beach';

const BACKDROP_ART = {
  beach: makeBeach,
  // under the sea: light shafts from far above, sunken columns, kelp
  water(W, H) {
    const c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = lin(g, 0, 0, 0, H, ['#0d4450', '#06262e', '#031418', '#010608']); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 7; k++) { // light shafts
      const x = W * (0.1 + k * 0.14 + Math.random() * 0.05), sw = W * (0.03 + Math.random() * 0.06);
      g.fillStyle = lin(g, 0, 0, 0, H * 0.8, ['rgba(140,230,220,0.12)', 'rgba(140,230,220,0)']);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + sw, 0); g.lineTo(x + sw * 3 + W * 0.1, H * 0.8); g.lineTo(x + W * 0.1, H * 0.8); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(2,14,16,0.85)'; // sunken columns of the drowned city
    for (const [x, hh, wd] of [[0.08, 0.32, 0.06], [0.2, 0.22, 0.05], [0.78, 0.36, 0.07], [0.9, 0.2, 0.05]]) {
      g.fillRect(W * x, H - H * hh, W * wd, H * hh);
      g.fillRect(W * (x - 0.012), H - H * hh, W * (wd + 0.024), H * 0.015);
    }
    g.strokeStyle = 'rgba(2,12,10,0.95)'; g.lineCap = 'round'; // kelp
    for (let k = 0; k < 16; k++) {
      const x = Math.random() * W, len = H * (0.15 + Math.random() * 0.3);
      g.lineWidth = W * (0.008 + Math.random() * 0.01);
      g.beginPath(); g.moveTo(x, H);
      for (let t = 1; t <= 10; t++) g.lineTo(x + Math.sin(t * 0.9 + k) * W * 0.02, H - len * t / 10);
      g.stroke();
    }
    speckle(g, 0, 0, W, H, Math.round(W * H / 1500), 0.08, 0.1);
    g.fillStyle = radial(g, W / 2, H * 0.45, Math.min(W, H) * 0.3, Math.max(W, H) * 0.75, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.8)']]); g.fillRect(0, 0, W, H);
    return c;
  },
  // a bruised sky whose clouds coil around a point that isn't there
  sky(W, H) {
    const c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = lin(g, 0, 0, 0, H, ['#120c1e', '#2a2038', '#4a3a48', '#2a2228']); g.fillRect(0, 0, W, H);
    const vx = W * 0.62, vy = H * 0.2;
    for (let k = 0; k < 26; k++) { // cloud bands spiralling inward
      const r = Math.max(W, H) * (0.08 + k * 0.035), a0 = k * 0.7;
      g.strokeStyle = `rgba(${150 + k * 2},${130 + k},${150},${0.05 + Math.random() * 0.07})`;
      g.lineWidth = H * (0.008 + Math.random() * 0.02); g.lineCap = 'round';
      g.beginPath();
      for (let t = 0; t <= 1; t += 0.02) {
        const a = a0 + t * 2.4, rr = r * (1 - t * 0.25);
        const x = vx + Math.cos(a) * rr * 1.3, y = vy + Math.sin(a) * rr * 0.55;
        t ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = radial(g, vx, vy, 0, W * 0.08, ['#000', '#000', 'rgba(0,0,0,0)']); // the eye of it
    g.beginPath(); g.arc(vx, vy, W * 0.08, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(220,160,200,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(vx, vy, W * 0.05, 0, TAU); g.stroke();
    g.fillStyle = '#0a070e'; // cliff tops far below
    g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.86); g.lineTo(W * 0.18, H * 0.83); g.lineTo(W * 0.3, H * 0.88); g.lineTo(W * 0.55, H * 0.85); g.lineTo(W * 0.8, H * 0.9); g.lineTo(W, H * 0.84); g.lineTo(W, H); g.fill();
    g.fillStyle = radial(g, W / 2, H * 0.45, Math.min(W, H) * 0.3, Math.max(W, H) * 0.75, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]); g.fillRect(0, 0, W, H);
    return c;
  },
  // deep space: wrong stars, a sick nebula, a ringed planet, a constellation shaped like an eye
  space(W, H) {
    const c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#020306'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r, col] of [[0.3, 0.25, 0.5, 'rgba(60,140,130,0.16)'], [0.75, 0.6, 0.45, 'rgba(110,60,150,0.16)'], [0.5, 0.85, 0.4, 'rgba(40,90,140,0.12)']]) {
      g.fillStyle = radial(g, W * x, H * y, 0, W * r, [col, 'rgba(0,0,0,0)']); g.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < 500; i++) {
      const a = Math.random();
      g.fillStyle = `rgba(${200 + Math.random() * 55},${220 + Math.random() * 35},255,${a * a})`;
      const s2 = Math.random() < 0.05 ? 2.5 : 1.2; g.fillRect(Math.random() * W, Math.random() * H, s2, s2);
    }
    g.globalCompositeOperation = 'source-over';
    const ex = W * 0.25, ey = H * 0.13, er = W * 0.14; // the eye constellation
    const pts = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; pts.push([ex + Math.cos(a) * er, ey + Math.sin(a) * er * (k % 5 === 0 ? 0.1 : 0.45)]); }
    g.strokeStyle = 'rgba(180,230,255,0.25)'; g.lineWidth = 1;
    g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    pts.forEach(p => { g.fillStyle = '#e8f4ff'; g.beginPath(); g.arc(p[0], p[1], 2, 0, TAU); g.fill(); });
    g.fillStyle = '#e8f4ff'; g.beginPath(); g.arc(ex, ey, 3.5, 0, TAU); g.fill();
    const px = W * 0.85, py = H * 0.82, pr = W * 0.16; // a ringed planet
    g.fillStyle = radial(g, px - pr * 0.4, py - pr * 0.4, 0, pr * 1.2, ['#4a5a6a', '#1a222a', '#05080a']); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(160,200,210,0.4)'; g.lineWidth = W * 0.008; g.beginPath(); g.ellipse(px, py, pr * 1.7, pr * 0.35, -0.35, 0, TAU); g.stroke();
    g.fillStyle = radial(g, W / 2, H * 0.45, Math.min(W, H) * 0.35, Math.max(W, H) * 0.8, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.7)']]); g.fillRect(0, 0, W, H);
    return c;
  },
  // the prismatic void: colours with no names, shards of somewhere else
  void(W, H) {
    const c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#05030a'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 9; k++) {
      const hue = (k * 47) % 360, x = Math.random() * W, y = Math.random() * H;
      g.fillStyle = radial(g, x, y, 0, W * (0.3 + Math.random() * 0.4), [`hsla(${hue},70%,45%,0.16)`, `hsla(${hue},70%,30%,0)`]); g.fillRect(0, 0, W, H);
    }
    for (let k = 0; k < 40; k++) { // shards
      const x = Math.random() * W, y = Math.random() * H, r = W * (0.01 + Math.random() * 0.05), a = Math.random() * TAU, hue = Math.random() * 360;
      g.fillStyle = `hsla(${hue},80%,60%,0.08)`; g.strokeStyle = `hsla(${hue},90%,70%,0.3)`; g.lineWidth = 1;
      g.beginPath(); for (let q = 0; q < 3; q++) { const b = a + q * TAU / 3 + Math.random() * 0.6; g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r * 1.6); } g.closePath(); g.fill(); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = radial(g, W / 2, H * 0.45, Math.min(W, H) * 0.3, Math.max(W, H) * 0.8, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]); g.fillRect(0, 0, W, H);
    return c;
  },
};

// what moves over each backdrop
const BUBBLES = Array.from({ length: 30 }, () => ({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 1 + Math.random() * 3, ph: Math.random() * 6 }));
function drawAmbient(c, id, dt = 1 / 60) {
  const W = L.W, H = L.H, u = L.u;
  if (id === 'beach') { drawTide(c); drawFog(c); return; }
  if (id === 'water') {
    c.strokeStyle = 'rgba(190,250,240,0.35)'; c.lineWidth = Math.max(1, u);
    for (const b of BUBBLES) {
      b.y -= b.v * dt; if (b.y < -0.02) { b.y = 1.02; b.x = Math.random(); }
      c.beginPath(); c.arc((b.x + Math.sin(S.now * 1.5 + b.ph) * 0.01) * W, b.y * H, b.r * u, 0, TAU); c.stroke();
    }
    c.globalCompositeOperation = 'lighter'; // caustic shimmer
    c.fillStyle = `rgba(120,230,220,${0.03 + 0.02 * Math.sin(S.now * 0.8)})`; c.fillRect(0, 0, W, H * 0.3);
    c.globalCompositeOperation = 'source-over';
    return;
  }
  if (id === 'sky') { drawFog(c, 0.8); return; }
  if (id === 'space') {
    for (let k = 0; k < 24; k++) { // twinkles
      const x = ((k * 0.618034) % 1) * W, y = ((k * 0.414213 + 0.1) % 1) * H, a = Math.max(0, Math.sin(S.now * (0.7 + k % 5 * 0.3) + k * 2));
      c.fillStyle = `rgba(220,240,255,${a * 0.8})`; c.fillRect(x - u, y - 0.3 * u, 2 * u, 0.6 * u); c.fillRect(x - 0.3 * u, y - u, 0.6 * u, 2 * u);
    }
    return;
  }
  if (id === 'void') { // the colours drift
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const hue = (S.now * 20 + k * 120) % 360, x = W * (0.5 + 0.4 * Math.sin(S.now * 0.15 + k * 2)), y = H * (0.5 + 0.4 * Math.cos(S.now * 0.12 + k));
      c.fillStyle = radial(c, x, y, 0, W * 0.6, [`hsla(${hue},80%,50%,0.07)`, `hsla(${hue},80%,40%,0)`]); c.fillRect(0, 0, W, H);
    }
    c.globalCompositeOperation = 'source-over';
  }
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
  if (!BG || !BG.tide) return;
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
// ---------------------------------------------------------------- shaded pixel tiles
// Stone slabs drawn pixel by pixel on a small grid (the same pixel size as the backdrops), then blown up with hard
// edges: a black outline, two rows of light on the top and left, two of shadow on the bottom and right, a dithered
// face that darkens toward the lower right, chips, moss, and a carved mark with a lit lower edge.
const hex3 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const TILE_PAL = {
  stone: { line: '#070b0d', hi2: '#9aaeb2', hi1: '#71848b', face: ['#5c6d74', '#4c5c63', '#3e4c53', '#323e44'], lo1: '#273136', lo2: '#192125', moss: ['#4f7a5c', '#3c6249'] },
  hollow: { line: '#05080a', face: ['#1c272d', '#151e23', '#10171b', '#0b1013'], lip: '#030506', rim: '#2c4a46' },
  burnt: { line: '#050102', face: ['#5a0a0e', '#3c0509', '#260306', '#140103'], crack: '#ff4a32', ember: '#ffb070' },
};
function tileGrid(cs) { return Math.max(10, Math.round((L.cs || cs) / pixelSize())); } // fixed per board, so zooming only scales it
function pxTile(cs, paint) {
  const N = tileGrid(cs), sm = canvas(N, N), sg = sm.getContext('2d'), img = sg.createImageData(N, N), d = img.data;
  const put = (x, y, col, a = 255) => {
    if (x < 0 || y < 0 || x >= N || y >= N || !col) return;
    const i = (y * N + x) * 4, [r, g, b] = typeof col === 'string' ? hex3(col) : col;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
  };
  const get = (x, y) => { const i = (y * N + x) * 4; return d[i + 3] ? [d[i], d[i + 1], d[i + 2]] : null; };
  paint(N, put, get);
  sg.putImageData(img, 0, 0);
  const out = canvas(cs, cs), og = out.getContext('2d');
  og.imageSmoothingEnabled = false; og.drawImage(sm, 0, 0, cs, cs);
  return out;
}
const dith = (v, x, y) => v + BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5; // ordered dither for picking a shade
/** Pixels of a carved mark, drawn small and thresholded so it stays crisp. */
function markPixels(N, v) {
  const c = canvas(N, N), g = c.getContext('2d'), m = N / 2, k = N * 0.18;
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, N * 0.07); g.lineCap = 'round'; g.beginPath();
  if (v === 0) { for (let a = 0; a < 7; a += 0.2) { const rr = k * a / 7; g.lineTo(m + Math.cos(a * 2) * rr, m + Math.sin(a * 2) * rr); } }
  else if (v === 1) { g.moveTo(m, m - k); g.lineTo(m + k, m + k * 0.8); g.lineTo(m - k, m + k * 0.8); g.closePath(); }
  else if (v === 2) { g.moveTo(m - k, m); g.quadraticCurveTo(m, m - k, m + k, m); g.quadraticCurveTo(m, m + k, m - k, m); }
  else { g.moveTo(m, m - k); g.lineTo(m, m + k); g.moveTo(m - k * 0.6, m - k * 0.3); g.lineTo(m + k * 0.6, m + k * 0.3); }
  g.stroke();
  const a = g.getImageData(0, 0, N, N).data, set = new Set();
  for (let i = 0; i < N * N; i++) if (a[i * 4 + 3] > 110) set.add(i);
  return set;
}
function stoneTile(cs, v) {
  const P = TILE_PAL.stone, rnd = mulberry32(1013 + v * 7919);
  return pxTile(cs, (N, put, get) => {
    const cut = (x, y) => (x === 0 || x === N - 1) && (y === 0 || y === N - 1); // rounded corner: one pixel cut away
    const mossAt = v === 2 ? [0.2, 0.85] : v === 3 ? [0.85, 0.8] : null;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (cut(x, y)) continue;
      const e = Math.min(x, y, N - 1 - x, N - 1 - y);
      if (e === 0) { put(x, y, P.line); continue; }
      const top = Math.min(x, y), bot = Math.min(N - 1 - x, N - 1 - y);
      if (bot === 1) { put(x, y, P.lo2); continue; } // shadow on the bottom and right
      if (top === 1) { put(x, y, P.hi2); continue; } // light on the top and left
      if (bot === 2) { put(x, y, P.lo1); continue; }
      if (top === 2) { put(x, y, P.hi1); continue; }
      // the face: lit from the upper left, with a little noise, dithered into four shades
      let t = (x + y) / (2 * (N - 1)) * 3.4 - 0.1 + (rnd() - 0.5) * 0.35;
      let col = P.face[Math.max(0, Math.min(3, Math.floor(dith(t, x, y))))];
      if (mossAt) {
        const dx = x / N - mossAt[0], dy = y / N - mossAt[1], md = Math.sqrt(dx * dx + dy * dy);
        if (dith(1.9 - md * 4.5, x, y) > 1) col = P.moss[(x * 3 + y) % 3 ? 1 : 0];
      }
      put(x, y, col);
    }
    for (let k = 0; k < Math.round(N * N / 50); k++) { // chips: a dark pit with a lit pixel above it
      const x = 3 + Math.floor(rnd() * (N - 6)), y = 3 + Math.floor(rnd() * (N - 6));
      put(x, y, P.lo1); if (rnd() < 0.6) put(x, y - 1, P.hi1);
    }
    const mk = markPixels(N, v); // carved mark: dark groove, its lower right lip catching light
    mk.forEach(i => { const x = i % N, y = (i / N) | 0; put(x, y, P.lo2); });
    mk.forEach(i => { const x = i % N + 1, y = ((i / N) | 0) + 1; if (!mk.has(y * N + x) && x < N - 3 && y < N - 3) put(x, y, P.hi1); });
  });
}
function makeTiles(cs) {
  const T = { hidden: [], open: null, rune: [], seal: null, deep: null, deepRed: null, released: null };
  for (let v = 0; v < 4; v++) T.hidden.push(stoneTile(cs, v));
  { // opened: a sunken hollow, shadowed under the top and left lip, a faint teal rim on the far edges
    const P = TILE_PAL.hollow, rnd = mulberry32(4441);
    T.open = pxTile(cs, (N, put) => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if ((x === 0 || x === N - 1) && (y === 0 || y === N - 1)) continue;
        const e = Math.min(x, y, N - 1 - x, N - 1 - y);
        if (e === 0) { put(x, y, P.line); continue; }
        const top = Math.min(x, y), bot = Math.min(N - 1 - x, N - 1 - y);
        if (top <= 2 && top <= bot) { put(x, y, top === 1 ? P.lip : P.face[3]); continue; } // the lip's shadow
        if (bot === 1) { put(x, y, P.rim); continue; }
        const t = 3 - (x + y) / (2 * (N - 1)) * 2.4 + (rnd() - 0.5) * 0.6;
        put(x, y, P.face[Math.max(0, Math.min(3, Math.floor(dith(t, x, y))))]);
      }
    });
  }
  T.runes = new Map(); T.size = cs; // runes are filled in by runeArt()
  { // seal: a dark stone disc with a glowing ward
    const c = canvas(cs, cs), g = c.getContext('2d');
    g.fillStyle = radial(g, cs / 2, cs / 2, cs * 0.1, cs * 0.5, [[0, 'rgba(127,240,220,0.35)'], [1, 'rgba(127,240,220,0)']]);
    g.fillRect(0, 0, cs, cs);
    g.fillStyle = radial(g, cs * 0.45, cs * 0.42, cs * 0.05, cs * 0.42, ['#3e4c52', '#1a2226', '#0a0e10']);
    g.beginPath(); g.arc(cs / 2, cs / 2, cs * 0.4, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = Math.max(1, cs * 0.03); g.stroke();
    drawWard(g, cs / 2, cs / 2, cs * 0.33, PAL.rune, cs * 0.12, Math.max(1.2, cs * 0.045));
    T.seal = pixelate(c, Math.max(1, cs / tileGrid(cs)));
  }
  { // released: a scorched pit, darkest at the rim, glowing at the heart, split by red cracks with hot tips
    const P = TILE_PAL.burnt, rnd = mulberry32(((Math.random() * 1e9) | 0));
    T.released = pxTile(cs, (N, put, get) => {
      const m = (N - 1) / 2;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if ((x === 0 || x === N - 1) && (y === 0 || y === N - 1)) continue;
        if (Math.min(x, y, N - 1 - x, N - 1 - y) === 0) { put(x, y, P.line); continue; }
        const r = Math.hypot(x - m, y - m) / m;
        put(x, y, P.face[Math.max(0, Math.min(3, Math.floor(dith(r * 3.4, x, y))))]);
      }
      for (let k = 0; k < 6; k++) {
        let a = k * TAU / 6 + rnd() * 0.5, x = m, y = m;
        const len = N * (0.32 + rnd() * 0.12);
        for (let s = 0; s < len; s++) {
          a += (rnd() - 0.5) * 0.7; x += Math.cos(a); y += Math.sin(a);
          const px = Math.round(x), py = Math.round(y);
          if (Math.min(px, py, N - 1 - px, N - 1 - py) < 1) break;
          put(px, py, s > len - 2 ? P.ember : P.crack);
        }
      }
      put(Math.round(m), Math.round(m), P.ember);
    });
  }
  // glow sprite for wins and highlights
  const gl = canvas(cs * 2, cs * 2), gg = gl.getContext('2d');
  gg.fillStyle = radial(gg, cs, cs, 0, cs, [[0, 'rgba(127,240,220,0.55)'], [0.5, 'rgba(127,240,220,0.15)'], [1, 'rgba(127,240,220,0)']]);
  gg.fillRect(0, 0, cs * 2, cs * 2);
  T.glow = gl;
  return T;
}

// ================================================================== the board's stone frame
/** A glowing rune for a clue: "3", "11", or a Herald's blurred "2–3". Cached per tile size. */
function runeArt(T, label) {
  if (T.runes.has(label)) return T.runes.get(label);
  const cs = T.size, c = canvas(cs, cs), g = c.getContext('2d');
  const range = label.includes('–'), n = range ? 0 : +label;
  const col = range ? '#c8a8ff' : RUNE_COL[n] || '#ffe0a0';
  const big = range ? 0.34 : label.length > 1 ? 0.46 : 0.58;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = rgba(col, 0.16); g.lineWidth = Math.max(1, cs * 0.025);
  g.beginPath(); g.arc(cs / 2, cs / 2, cs * 0.34, 0, TAU); g.stroke();
  if (range) { // a herald's blur: a dashed, wavering ring
    g.setLineDash([cs * 0.05, cs * 0.05]); g.strokeStyle = rgba(col, 0.5);
    g.beginPath(); g.arc(cs / 2, cs / 2, cs * 0.42, 0, TAU); g.stroke(); g.setLineDash([]);
  } else for (let k = 0; k < Math.min(n, 12); k++) { // a notch on the ring for each point
    const a = -Math.PI / 2 + (k - (Math.min(n, 12) - 1) / 2) * (n > 8 ? 0.24 : 0.32);
    g.fillStyle = rgba(col, 0.55);
    g.beginPath(); g.arc(cs / 2 + Math.cos(a) * cs * 0.34, cs / 2 + Math.sin(a) * cs * 0.34, Math.max(1, cs * 0.028), 0, TAU); g.fill();
  }
  const f = sz => `900 ${Math.round(cs * sz)}px ${F_CARVE}`;
  g.font = f(big); g.shadowColor = col; g.shadowBlur = cs * 0.22; g.fillStyle = col; g.fillText(label, cs / 2, cs * 0.53);
  g.font = f(big * 0.86); g.shadowBlur = cs * 0.06; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(label, cs / 2, cs * 0.53);
  g.font = f(big); g.globalAlpha = 0.6; g.fillStyle = col; g.shadowBlur = 0; g.fillText(label, cs / 2, cs * 0.53);
  T.runes.set(label, c);
  return c;
}

function makeFrame(iw, ih, F, level = 1) {
  const age = (level - 1) / 19; // 0 = fresh carved stone (level 1), 1 = the Void
  const pad = F * 2;
  const c = canvas(iw + 2 * F + 2 * pad, ih + 2 * F + 2 * pad), g = c.getContext('2d');
  const x0 = pad, y0 = pad, sw = iw + 2 * F, sh = ih + 2 * F, s = Math.max(sw, sh);
  // drop shadow
  g.save(); g.shadowBlur = F * 2; g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowOffsetY = F * 0.5;
  rrect(g, x0, y0, sw, sh, F * 0.6); g.fillStyle = '#000'; g.fill(); g.restore();
  // carved stone
  rrect(g, x0, y0, sw, sh, F * 0.6);
  const tint = level >= 17 ? ['#4a4258', '#2a2236', '#140e1c', '#241c2e'] : level >= 13 ? ['#4a5468', '#2e3648', '#161c28', '#262e3c']
    : level >= 9 ? ['#5e5866', '#3e3846', '#24202a', '#34303a'] : level >= 5 ? ['#5a6e6c', '#3a4e4c', '#1e2c2c', '#2e3c3c'] : ['#6c767a', '#4a5458', '#2c3438', '#3c4448'];
  g.fillStyle = lin(g, x0, y0, x0 + sw, y0 + sh, tint); g.fill();
  g.save(); g.clip();
  speckle(g, x0, y0, sw, sh, Math.round(sw * sh / 30), 0.1, 0.2);
  // cracks
  // cracks: a few hairlines at first, splitting wider and glowing as the campaign goes on
  const cracks = 6 + Math.round(age * 40);
  for (let k = 0; k < cracks; k++) {
    const side = k % 4, along = Math.random() * (side < 2 ? sw : sh), deep = Math.random() * F;
    let x = side < 2 ? x0 + along : side === 2 ? x0 + deep : x0 + sw - deep;
    let y = side < 2 ? (side === 0 ? y0 + deep : y0 + sh - deep) : y0 + along;
    g.beginPath(); g.moveTo(x, y);
    for (let q = 0; q < 4 + Math.round(age * 4); q++) { x += (Math.random() - 0.5) * F * 1.4; y += (Math.random() - 0.5) * F * 1.4; g.lineTo(x, y); }
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = Math.max(1, F * (0.06 + age * 0.12)); g.stroke();
    if (age > 0.3 && k % 3 === 0) { g.strokeStyle = level >= 17 ? 'rgba(210,120,255,0.35)' : 'rgba(127,240,220,0.3)'; g.lineWidth = Math.max(1, F * 0.04); g.stroke(); }
  }
  if (age > 0.4) for (let k = 0; k < Math.round(age * 16); k++) { // chips knocked out of the edge
    const side = k % 4, along = Math.random() * (side < 2 ? sw : sh), r = F * (0.2 + Math.random() * 0.3);
    const x = side === 0 || side === 1 ? x0 + along : side === 2 ? x0 : x0 + sw, y = side === 2 || side === 3 ? y0 + along : side === 0 ? y0 : y0 + sh;
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.restore();
  // bevels
  g.lineWidth = Math.max(1, F * 0.12);
  g.strokeStyle = 'rgba(255,255,255,0.2)'; rrect(g, x0 + F * 0.12, y0 + F * 0.12, sw - F * 0.24, sh - F * 0.24, F * 0.5); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.65)'; rrect(g, x0, y0, sw, sh, F * 0.6); g.stroke();
  // carved groove with faint runes
  const gi = F * 0.5;
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = Math.max(1, F * 0.08);
  g.strokeRect(x0 + gi, y0 + gi, sw - 2 * gi, sh - 2 * gi);
  // the hollow the tiles sit in
  g.fillStyle = '#06090b'; g.fillRect(x0 + F - 2, y0 + F - 2, iw + 4, ih + 4);
  g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 2; g.strokeRect(x0 + F - 2, y0 + F - 2, iw + 4, ih + 4);
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.strokeRect(x0 + F + 1, y0 + F + 1, iw - 2, ih - 2);
  // corner medallions
  for (const [cx, cy] of [[x0 + F * 0.5, y0 + F * 0.5], [x0 + sw - F * 0.5, y0 + F * 0.5], [x0 + F * 0.5, y0 + sh - F * 0.5], [x0 + sw - F * 0.5, y0 + sh - F * 0.5]]) {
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
    g.fillText(glyphs[k % 8], x0 + sw * t, y0 + F * 0.52);
    g.fillText(glyphs[(k + 3) % 8], x0 + sw * t, y0 + sh - F * 0.48);
    g.fillText(glyphs[(k + 5) % 8], x0 + F * 0.5, y0 + sh * t);
    g.fillText(glyphs[(k + 1) % 8], x0 + sw - F * 0.5, y0 + sh * t);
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
  if (!SAVE.flash) { FX.shake = 0; FX.flash = 0; } // the flash & shake setting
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
    c.shadowColor = 'rgba(0,0,0,0.95)'; c.shadowBlur = p.size * 0.5; c.shadowOffsetY = p.size * 0.15;
    c.strokeText(p.text, p.x, p.y - k * 30 * L.u);
    c.shadowColor = p.color; c.shadowBlur = p.size * 0.6; c.shadowOffsetY = 0;
    c.fillStyle = p.color; c.fillText(p.text, p.x, p.y - k * 30 * L.u);
    c.shadowBlur = 0;
  }
  c.globalAlpha = 1;
}
// maggots for the game over: pale, segmented, wriggling as they crawl. A swarm of them.
// Each is stamped from a few pre-drawn wriggle poses (thousands of them have to stay fast on a phone).
const MAGGOTS = [], MAGGOT_MAX = 3200;
let MAGGOT_SPR = null;
function maggotSprites() {
  const u = L.u, len = 18 * u, frames = [];
  for (let f = 0; f < 8; f++) {
    const c2 = canvas(len * 1.5, len * 0.9), g = c2.getContext('2d'), wig = Math.sin(f / 8 * TAU) * 0.55;
    g.translate(c2.width / 2, c2.height / 2); g.lineCap = 'round';
    const x0 = -len / 2, x1 = len / 2, my = wig * len * 0.35;
    g.strokeStyle = '#2a2014'; g.lineWidth = len * 0.42; g.beginPath(); g.moveTo(x0, 0); g.quadraticCurveTo(0, my, x1, 0); g.stroke();
    const body = g.createLinearGradient(0, -len * 0.2, 0, len * 0.2); body.addColorStop(0, '#fff6e0'); body.addColorStop(0.5, '#e8dcc0'); body.addColorStop(1, '#b8a888');
    g.strokeStyle = body; g.lineWidth = len * 0.32; g.stroke();
    g.strokeStyle = 'rgba(110,80,50,0.55)'; g.lineWidth = Math.max(1, len * 0.04); // segments
    for (let q = 1; q < 6; q++) { const t = q / 6, sx = x0 + (x1 - x0) * t, sy = my * 2 * t * (1 - t); g.beginPath(); g.moveTo(sx, sy - len * 0.15); g.lineTo(sx, sy + len * 0.15); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(0, my * 0.5 - len * 0.07, len * 0.3, len * 0.04, 0, 0, TAU); g.fill(); // wet sheen
    g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(x1, 0, len * 0.08, 0, TAU); g.fill(); // head
    frames.push(pixelate(c2, Math.max(2, Math.round(1.25 * u)), 10)); // slightly pixely, to match the horror art
  }
  return frames;
}
function spawnMaggots(x, y, n, spread, inward = null) {
  for (let k = 0; k < n && MAGGOTS.length < MAGGOT_MAX; k++) {
    const a = inward == null ? Math.random() * TAU : inward + rand(-0.6, 0.6);
    MAGGOTS.push({ x: x + rand(-0.5, 0.5) * spread, y: y + rand(-0.5, 0.5) * spread, a, v: rand(10, 34), sz: rand(0.8, 1.45), ph: Math.random() * 8, t: 0, life: rand(3, 5.5), fall: inward == null ? 0 : -1 });
  }
}
function updateMaggots(dt) {
  const u = L.u;
  for (const m of MAGGOTS) {
    m.t += dt; m.a += Math.sin(m.t * 3 + m.ph) * dt * 1.5;
    if (m.fall >= 0) m.fall += dt * 26;
    m.x += Math.cos(m.a) * m.v * u * dt; m.y += (Math.sin(m.a) * m.v + Math.max(0, m.fall) * 0.3) * u * dt;
  }
  for (let k = MAGGOTS.length - 1; k >= 0; k--) if (MAGGOTS[k].t > MAGGOTS[k].life) MAGGOTS.splice(k, 1);
}
function drawMaggots(c, fade = 1) {
  if (!MAGGOTS.length || fade <= 0) return;
  if (!MAGGOT_SPR || MAGGOT_SPR.u !== L.u) { MAGGOT_SPR = maggotSprites(); MAGGOT_SPR.u = L.u; }
  const w = MAGGOT_SPR[0].width, h = MAGGOT_SPR[0].height;
  c.imageSmoothingEnabled = false;
  for (const m of MAGGOTS) {
    const f = MAGGOT_SPR[((m.t * 14 + m.ph) | 0) % 8], s2 = m.sz * (1 + 0.12 * Math.sin(m.t * 10 + m.ph));
    const ca = Math.cos(m.a) * s2, sa = Math.sin(m.a) * s2;
    c.globalAlpha = Math.min(1, (m.life - m.t) * 1.5, m.t * 6) * fade;
    c.setTransform(ca, sa, -sa, ca, m.x, m.y);
    c.drawImage(f, -w / 2, -h / 2);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.imageSmoothingEnabled = true;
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
function startLevel(n, lvDesc = null) {
  clearScreenFx();
  S.run = n === 0 ? new Run(0, undefined, lvDesc || PRACTICE) : new Run(n);
  if (n > 0 && SAVE.journalSeen < n) { SAVE.journalSeen = n; saveNow(); } // this level's journal entry is now in the Journal
  S.lastAct = S.now; S.hint = null;
  const N = S.run.board.n;
  S.openAt = new Float32Array(N).fill(-1); S.sealAt = new Float32Array(N).fill(-10); S.wiggleAt = new Float32Array(N).fill(-10);
  S.chimes = []; S.rel = null; S.redTint = 0; S.lostFill = null; MAGGOTS.length = 0; S.winAt = -10; S.winShown = false; S.wonOpened = false; S.unlockQueue = []; S.lostAt = -10; S.press = null; S.mode = 'reveal';
  layoutBoard();
  S.screen = 'play';
  const lv = S.run.lv, prev = LEVELS[n - 2];
  S.intro = { line: !lv.practice && !lv.free && (!prev || prev.backdrop !== lv.backdrop) };
  S.newType = newTypeAt(n);
  S.forcedShown = false;
  openOverlay(S.newType ? 'newtype' : 'intro');
  if (S.newType) { const nt = S.newType; later(0.4, () => horrorCry(nt, 0.85)); }
  sfx('whoosh', 0.7);
  droneLevel(0.11);
}
function openOverlay(name) { S.overlay = name; S.overlayAt = S.now; S.hold = null; }
function dismissIntro() { openOverlay('count'); S.countBeat = -1; }
const COUNT_BEAT = 0.6;
function startPlay() {
  S.overlay = null;
  const b = S.run.board;
  revealCell(b.start, true);
}
const busy = () => !!S.overlay || !!S.rel || S.winAt > 0 || S.lostAt > 0;

function revealCell(i, opening = false) {
  const run = S.run, r = run.reveal(i);
  if (!r) {
    if (run.board.state[i] === SEALED) { S.wiggleAt[i] = S.now; sfx('nope', 0.6); popup('SWITCH TO SEAL TO LIFT IT', L.W / 2, Y(632), PAL.mist, 13 * L.u, 1.4); }
    return;
  }
  if (r.kind === 'open') {
    let maxRing = 0;
    for (const [c, ring] of r.cells) {
      S.openAt[c] = S.now + ring * CFG.revealStagger;
      maxRing = Math.max(maxRing, ring);
    }
    sfx('tick', 0.9);
    if (!opening && r.cells.length >= 6) { const p = cellXY(i); popup(r.cells.length + ' STONES FALL', p.x + L.ce / 2, p.y, '#8cf08a', 15 * L.u, 1.1); }
    const scale = [1, 1.19, 1.335, 1.5, 1.78, 2, 2.38, 2.67, 3];
    const rings = Math.min(maxRing, 8);
    if (r.cells.length > 1) for (let k = 0; k <= rings; k++) S.chimes.push({ t: S.now + k * CFG.revealStagger * Math.max(1, maxRing / 8), rate: scale[k] * 0.75, g: 0.22 });
    buzz(opening ? 30 : 12);
  } else startRelease(i);
}

function sealCell(i) {
  const r = S.run.toggleSeal(i);
  const p = cellXY(i), cx = p.x + L.ce / 2, cy = p.y + L.ce / 2;
  if (r === 'sealed') {
    S.sealAt[i] = S.now;
    popup('SEALED', cx, cy - L.ce * 0.2, PAL.rune, 17 * L.u, 0.9);
    sfx('seal', 1); buzz([35, 30, 60]);
    FX.shake = Math.max(FX.shake, 0.35);
    burst(cx, cy, 16, ['#8a9498', '#5a6468', '#c8d0cc'], 120, 2.2, 260, 0.6, 'dust');
    burst(cx, cy, 10, [PAL.rune, '#ffffff'], 90, 1.6, -20, 0.9);
    if (S.run.result === 'won') startWin(i, 0.45);
    else forcedCheck();
  } else if (r === 'lifted') {
    sfx('unseal', 0.8); buzz(15);
    burst(cx, cy, 8, ['#8a9498', '#5a6468'], 70, 1.6, 200, 0.5, 'dust');
  } else if (r === 'empty') {
    sfx('nope', 0.8); S.wiggleAt[i] = S.now;
    popup('NO SEALS LEFT', L.W / 2, Y(632), '#ff8a80', 15 * L.u);
  }
}

const LATER = [];
function later(sec, fn) { LATER.push({ t: S.now + sec, fn }); }
function clearScreenFx() { LATER.length = 0; FX.pops.length = 0; }

function forcedCheck() {
  const run = S.run, b = run.board;
  if (run.lv.seals !== 'minus1' || S.forcedShown || b.sealsLeft > 0 || b.lurking !== 1) return;
  S.forcedShown = true;
  popup('THE SEALS ARE SPENT', L.W / 2, Y(600), '#ff8a80', 18 * L.u, 2.6);
  later(0.5, () => popup('ONE MUST GO FREE', L.W / 2, Y(630), '#ffd0c8', 15 * L.u, 2.4));
  sfx('drum', 0.8, 0.7); buzz([60, 80, 60]);
}

// The release sequence (DESIGN.md §7): 1. a jump scare from the pool, 2. a portal opens on the tile and swallows
// the board, 3. the board fades back in, tinted red, and settles. Scares come in two variations: Shaken (sanity
// left to spare) and Near Madness (the hit leaves 1 or 0). The SCARES setting tones it down (mild) or skips it (off).
const SCARE_POOL = ['lunge', 'eyes', 'jaws', 'static'];
const NEAR_WORDS = ['IT SEES YOU', 'LET US IN', 'YOU CANNOT SEAL US ALL', 'WE REMEMBER YOUR NAME', 'DO NOT LOOK'];
function startRelease(i) {
  const run = S.run, level = SAVE.scares;
  const near = run.sanity <= 1 || run.result === 'lost', final = run.result === 'lost';
  let style = SCARE_POOL[Math.floor(Math.random() * SCARE_POOL.length)];
  if (style === S.lastScare) style = SCARE_POOL[(SCARE_POOL.indexOf(style) + 1 + Math.floor(Math.random() * 3)) % SCARE_POOL.length]; // never twice in a row
  if (S.forceScare) style = S.forceScare; // test hook
  S.lastScare = style;
  const tScare = level === 'off' ? 0 : level === 'mild' ? 0.75 : near ? 1.55 : 1.15;
  const r = S.rel = { cell: i, t0: S.now, type: (run.board.horrorOf(i) || {}).type || 'deepone', style, near, final, level,
    word: NEAR_WORDS[Math.floor(Math.random() * NEAR_WORDS.length)], seed: Math.random() * 1000 };
  r.tScare = tScare;
  if (final) { r.tEnd = Math.max(0.35, tScare); }                 // the mind breaks: no portal, straight to the end
  else { r.tPortal = tScare; r.tGone = tScare + 1.0; r.tBack = r.tGone + 0.3; r.tEnd = r.tBack + 0.8; }
  S.lastReleased++;
  musicDuck(r.tEnd + 0.5, 0.12);
  buzz(near ? [120, 40, 260, 60, 120] : [90, 40, 200]);
  flashIt(1, '#ff1020'); FX.shake = level === 'off' ? 0.5 : near ? 1.6 : 1.2;
  const p = cellXY(i);
  burst(p.x + L.ce / 2, p.y + L.ce / 2, 40, ['#ff2a20', '#a00010', '#ff8a60', '#200000'], 260, 2.6, 120, 1.2);
  if (run.sacrifice) popup('THE PRICE IS PAID', L.W / 2, Y(102), '#ffb0a0', 18 * L.u, 1.8);
  else popup('−1 SANITY', L.W / 2, Y(102), '#ff5a50', 20 * L.u, 1.6);
  // the sounds of each stage
  sfx('release', level === 'off' ? 0.5 : 1);
  later(0.08, () => horrorCry(r.type, level === 'off' ? 0.5 : 0.9)); // each horror has its own cry
  if (level === 'full') sfx('screech', near ? 0.7 : 0.45);
  if (near && level !== 'off') { sfx('heart', 0.9); later(0.7, () => sfx('heart', 1)); }
  if (!final) {
    later(r.tPortal, () => { sfx('portal', 0.8); buzz([30, 30, 30, 30, 60]); });
    later(r.tBack, () => { sfx('back', 0.9); buzz(80); FX.shake = Math.max(FX.shake, 0.6); });
  }
  droneLevel(0.2, 0.3);
}
function flashIt(a, col) { FX.flash = a; FX.flashColor = col; }
const relPhase = () => {
  const r = S.rel; if (!r) return null;
  const t = S.now - r.t0;
  if (t < r.tScare) return 'scare';
  if (r.final) return 'end';
  if (t < r.tGone) return 'portal';
  if (t < r.tBack) return 'gone';
  return 'back';
};

function startWin(lastCell, delay = 0) {
  S.winAt = S.now + delay; S.winFrom = lastCell;
  const before = freeUnlocks();
  if (!S.run.lv.practice && !S.run.lv.free) levelPassed(S.run.lv.n);
  if (S.run.lv.free) { SAVE.freeWins = (SAVE.freeWins || 0) + 1; saveNow(); }
  const after = freeUnlocks();
  S.unlockQueue = after.filter(k => !before.includes(k)).concat(earnTracks().map(id => 'track:' + id));
  S.freeOpened = S.unlockQueue.length > 0;
}
function beginWinShow() {
  const b = S.run.board;
  for (const [c, ring] of b.openRest(S.winFrom)) S.openAt[c] = S.now + 0.1 + ring * 0.05;
  sfx('win', 0.9); buzz([40, 60, 40, 60, 120]);
  FX.flash = 0.6; FX.flashColor = PAL.rune;
  droneLevel(0.05, 2);
}
// Game over (DESIGN.md §7): the Near Madness scare has played; now the mind shreds (claw tears, torn slices),
// the hidden horrors show for a moment, then maggots spread evenly until they cover the whole screen, the swarm
// turns to TV static, and the picture clicks off like an old TV (squashed to a white line, then a dot that fades).
// YOUR MIND IS LOST comes up on the black screen. All times in seconds from the start of the game over.
const LOST = {
  show: 0.6,                     // the hidden horrors appear
  fill: 1.0, fillEnd: 2.5,       // maggots spread evenly over the screen until it's covered
  static: 3.1, staticEnd: 3.9,   // the swarm turns into TV static
  off: 4.4,                      // the old TV clicks off
  squash: 0.2, line: 0.24, dot: 0.55, // ... picture squashed to a line, the line shrinks to a dot, the dot fades
  text: 5.5, buttons: 6.3,
};
function startLost() {
  musicDuck(4.5, 0.05);
  S.lostAt = S.now;
  sfx('lost', 1); buzz([200, 80, 400]);
  FX.shake = 1.5;
  // the maggots arrive in a random order over an even, jittered grid, so the screen fills evenly
  MAGGOTS.length = 0;
  const g = 12 * L.u, cols = Math.ceil(L.W / g) + 1, rows = Math.ceil(L.H / g) + 1, spots = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) spots.push([(q + rand(-0.45, 0.45)) * g, (r + rand(-0.45, 0.45)) * g]);
  for (let k = spots.length - 1; k > 0; k--) { const j = (Math.random() * (k + 1)) | 0; [spots[k], spots[j]] = [spots[j], spots[k]]; }
  S.lostFill = { spots, done: 0 };
  S.staticFrames = null; // made on first use
  later(LOST.fill, () => { sfx('maggots', 0.9); buzz([20, 40, 20, 40, 20, 40, 20]); });
  later(LOST.static, () => { sfx('static', 0.55); buzz([15, 25, 15, 25, 15]); });
  later(LOST.off, () => { sfx('tvoff', 0.8); buzz([60]); });
  droneLevel(0, 3);
  openOverlay('lost');
}
function nextLevel() {
  const n = S.run.lv.n;
  if (n >= LEVELS.length) { startRecap(); return; }
  if (n >= CFG.playableLevels) { openOverlay('tbc'); sfx('whoosh', 0.6); return; }
  startLevel(n + 1);
}
function restartLevel() { if (S.run.lv.free) startFree(S.free); else startLevel(S.run.lv.n); }
// Try Again: the screen goes dark, one eye snaps open on a heartbeat, looks at you, shuts on a second heartbeat, and
// the new board fades in. The heartbeat sound thumps twice, BEAT2 apart; the eye swells on every thump, starts to
// close on the second heartbeat's first thump and is fully shut on its second.
const WAKE = { open: 0.12, wide: 0.3, shut: 0.64, shutEnd: 0.84, go: 0.88, end: 1.25 };
const BEAT2 = 0.2;
function tryAgain() {
  if (S.wake) return;
  S.wake = { t0: S.now, go: false };
  later(WAKE.open, () => sfx('heart', 0.55));
  later(WAKE.shut, () => sfx('heart', 0.6));
}
function updateWake() {
  const W = S.wake; if (!W) return;
  const k = S.now - W.t0;
  if (!W.go && k >= WAKE.go) { W.go = true; restartLevel(); }
  if (k >= WAKE.end) S.wake = null;
}
function drawWake(c) {
  const W = S.wake; if (!W) return;
  try { drawWakeEye(c, W); } catch (e) { S.wake = null; if (!W.go) restartLevel(); } // never leave the screen stuck dark
}
function drawWakeEye(c, W) {
  const u = L.u;
  const k = S.now - W.t0;
  const dark = k < WAKE.go ? 1 : 1 - ease((k - WAKE.go) / (WAKE.end - WAKE.go));
  c.fillStyle = `rgba(0,0,0,${dark})`; c.fillRect(0, 0, L.W, L.H);
  const open = k < WAKE.open ? 0 : k < WAKE.wide ? ease((k - WAKE.open) / (WAKE.wide - WAKE.open))
    : k < WAKE.shut ? 1 : 1 - clamp((k - WAKE.shut) / (WAKE.shutEnd - WAKE.shut), 0, 1);
  if (open <= 0.01) return;
  const cx = L.W / 2, cy = L.H * 0.45, ew = 120 * u, eh = 52 * u * open, dart = k > 0.4 ? Math.sin((k - 0.4) * 22) * 10 * u * Math.min(1, (k - 0.4) * 6) : 0;
  let thump = 0; // the eye swells a little on each thump of the heart
  for (const b of [WAKE.open, WAKE.open + BEAT2, WAKE.shut, WAKE.shut + BEAT2]) { const d = k - b; if (d >= 0 && d < 0.16) thump = Math.max(thump, Math.sin(d / 0.16 * Math.PI)); }
  c.save(); c.translate(cx, cy); c.scale(1 + 0.08 * thump, 1 + 0.08 * thump);
  c.fillStyle = radial(c, 0, 0, 0, ew * 1.6, [`rgba(216,232,144,${(0.18 + 0.14 * thump) * open})`, 'rgba(216,232,144,0)']);
  c.fillRect(-ew * 1.6, -ew * 1.6, ew * 3.2, ew * 3.2);
  const lid = new Path2D();
  lid.moveTo(-ew, 0); lid.quadraticCurveTo(0, -eh * 1.5, ew, 0); lid.quadraticCurveTo(0, eh * 1.5, -ew, 0); lid.closePath();
  c.save(); c.clip(lid);
  c.fillStyle = radial(c, 0, 0, 0, ew, ['#d8d0a0', '#a89a68', '#3a2a14']); c.fillRect(-ew, -eh * 1.5, ew * 2, eh * 3);
  c.strokeStyle = 'rgba(150,20,24,0.7)'; c.lineWidth = 1.4 * u; // veins creeping in from the corners
  for (let v = 0; v < 6; v++) { const sd = v < 3 ? -1 : 1, a = (v % 3 - 1) * 0.5; c.beginPath(); c.moveTo(sd * ew, a * 6 * u); c.quadraticCurveTo(sd * ew * 0.75, a * 22 * u, sd * ew * 0.55, a * 14 * u + Math.sin(v * 3) * 6 * u); c.stroke(); }
  const ir = 34 * u;
  c.fillStyle = radial(c, dart, 0, 0, ir, ['#f4ffb0', PAL.sick, '#4a5a10', '#101800']);
  c.beginPath(); c.arc(dart, 0, ir, 0, TAU); c.fill();
  const slit = ir * (0.42 - 0.26 * clamp((k - WAKE.wide) / 0.15, 0, 1)); // the pupil narrows as it finds you
  c.fillStyle = '#000'; c.beginPath(); c.ellipse(dart, 0, slit, ir * 0.88, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,240,0.7)'; c.beginPath(); c.arc(dart - ir * 0.35, -ir * 0.35, 4 * u, 0, TAU); c.fill();
  c.restore();
  c.strokeStyle = '#1a0a06'; c.lineWidth = 4 * u; c.stroke(lid);
  c.restore();
}

function toTitle() {
  clearScreenFx(); S.screen = 'title'; S.overlay = null; S.run = null; layoutBoard(); droneLevel(0.11); }
function continueCampaign() { startLevel(clamp(SAVE.level, 1, CFG.playableLevels)); }
// ================================================================== the intro story
function startStory(lines = STORY_INTRO, onEnd = null, title = null, replay = false) {
  clearScreenFx();
  S.screen = 'story'; S.overlay = null; S.run = null;
  S.story = { lines, onEnd, title, replay, i: 0, t0: S.now, typed: 0, bolt: null, nextBolt: S.now + 0.4 };
  sfx('whoosh', 0.6); droneLevel(0.14);
}
const storyLine = () => S.story.lines[S.story.i].text;
const storyShown = () => Math.floor(Math.max(0, S.now - S.story.t0 - 0.45) * CFG.typeSpeed);
function storyTap() {
  const st = S.story, line = storyLine();
  if (storyShown() < line.length) { st.t0 = S.now - 0.45 - line.length / CFG.typeSpeed; return; } // finish the line
  if (st.i + 1 < st.lines.length) { st.i++; st.t0 = S.now; st.typed = 0; sfx('whoosh', 0.45); buzz(10); }
  else endStory();
}
function endStory() { const st = S.story; if (st && st.onEnd) { st.onEnd(); return; } SAVE.introSeen = true; saveNow(); startLevel(1); }
function updateStory(dt) {
  const st = S.story, n = Math.min(storyShown(), storyLine().length);
  if (n > st.typed) { // a soft scratch of the pen for every few letters
    if (Math.floor(n / 2) > Math.floor(st.typed / 2) && storyLine()[n - 1] !== ' ') sfx('click', 0.18, rand(0.8, 1.3));
    st.typed = n;
  }
  const sc = st.lines[st.i].scene;
  if (sc === 'storm' && S.now >= st.nextBolt) { // lightning
    st.bolt = { t: S.now, x: rand(0.15, 0.85), seed: Math.random() * 1000 };
    st.nextBolt = S.now + rand(2.2, 4);
    FX.flash = 0.9; FX.flashColor = '#e8fff8';
    later(0.25, () => sfx('thunder', 0.9)); buzz([30, 40, 60]);
  }
  if (sc === 'prison' && Math.random() < dt * 1.5) FX.shake = Math.max(FX.shake, 0.25);
}

function drawStory(c) {
  const u = L.u, W = L.W, H = L.H, cx = W / 2, st = S.story, sc = st.lines[st.i].scene;
  const t = S.now - st.t0, fade = ease(t * 2.2);
  const sh = FX.shake * FX.shake * 8 * u;
  c.save(); c.translate(rand(-sh, sh), rand(-sh, sh));
  c.fillStyle = 'rgba(2,5,8,0.55)'; c.fillRect(0, 0, W, H);
  c.globalAlpha = fade;
  STORY_SCENES[sc](c, cx, Y(280), u, t);
  c.globalAlpha = 1;
  c.restore();
  // a dark band for the words
  c.fillStyle = lin(c, 0, Y(470), 0, Y(740), ['rgba(2,5,8,0)', 'rgba(2,5,8,0.88)', 'rgba(2,5,8,0.95)']);
  c.fillRect(0, Y(470), W, H - Y(470));
  // the line, typed out
  const line = storyLine(), n = Math.min(storyShown(), line.length);
  c.textAlign = 'center'; c.font = `italic ${22 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  const lines = wrapLines(c, line, 300 * u);
  let shown = n;
  lines.forEach((l, k) => { const part = l.slice(0, Math.max(0, shown)); shown -= l.length + 1; if (part) T(c, part, cx, Y(560) + k * 30 * u); });
  if (n >= line.length) { // waiting for a tap: a pulsing rune
    c.globalAlpha = 0.5 + 0.5 * Math.sin(S.now * 4);
    drawWard(c, cx, Y(560) + lines.length * 30 * u + 14 * u, 7 * u, PAL.rune, 6 * u, 1.4 * u, S.now);
    c.globalAlpha = 1;
  }
  // progress: one notch per screen
  for (let k = 0; k < st.lines.length; k++) {
    c.fillStyle = k === st.i ? PAL.rune : k < st.i ? rgba(PAL.rune, 0.45) : 'rgba(207,230,224,0.15)';
    c.beginPath(); c.arc(cx + (k - (st.lines.length - 1) / 2) * 16 * u, Y(706), (k === st.i ? 4 : 3) * u, 0, TAU); c.fill();
  }
  if (st.title) { // an ending's name, carved over the first screen
    c.globalAlpha = st.i === 0 ? ease((S.now - st.t0) * 1.2) : 0.35;
    c.textAlign = 'center'; c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 5 * u); c.fillStyle = rgba(PAL.rune, 0.9);
    T(c, st.title.roman, cx, Y(478)); spaced(c, '', 0);
    carvedTitle(c, st.title.name.toUpperCase(), cx, Y(512), 26 * u, F_CARVE);
    c.globalAlpha = 1;
  }
  S.buttons.push({ id: 'story', r: [0, 0, W, H], fn: storyTap });
  if (!st.title || st.replay) button(c, 'skip', [W - 96 * u, Y(14), 82 * u, 36 * u], 'SKIP', 13 * u, {}, endStory);
}
function wrapLines(c, text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) { const tst = line ? line + ' ' + w : w; if (c.measureText(tst).width > maxW && line) { out.push(line); line = w; } else line = tst; }
  out.push(line); return out;
}

// the picture behind each line of the intro (cx, cy = centre of the picture area)
const STORY_SCENES = {
  dawn(c, cx, cy, u, t) { // the sun comes up over a calm sea
    const rise = ease(t * 0.3);
    c.fillStyle = lin(c, 0, 0, 0, L.H, [`rgba(40,30,60,${0.6})`, `rgba(220,140,90,${0.35 * rise})`, 'rgba(10,20,30,0.6)']); c.fillRect(0, 0, L.W, L.H);
    const sy = cy + 80 * u - rise * 70 * u;
    c.fillStyle = radial(c, cx, sy, 0, 240 * u, [`rgba(255,210,150,${0.6 * rise})`, 'rgba(255,150,80,0)']); c.fillRect(0, 0, L.W, L.H);
    c.fillStyle = `rgba(255,236,200,${rise})`; c.beginPath(); c.arc(cx, sy, 40 * u, Math.PI, TAU); c.fill();
    c.fillStyle = '#0a1418'; c.fillRect(0, cy + 80 * u, L.W, L.H);
    for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(255,220,170,${0.25 * rise * (1 - k / 14)})`; c.fillRect(cx - (40 - k * 2) * u, cy + 84 * u + k * 6 * u, (80 - k * 4) * u, 2 * u); }
  },
  whispers(c, cx, cy, u, t) { // fog, a lighthouse, a ship's light going out
    drawFog(c, 1.2);
    c.fillStyle = '#04080a'; c.fillRect(cx + 60 * u, cy - 40 * u, 16 * u, 120 * u);
    const beam = S.now * 0.8;
    c.fillStyle = `rgba(255,240,200,${0.12 + 0.08 * Math.sin(beam)})`;
    c.beginPath(); c.moveTo(cx + 68 * u, cy - 34 * u); c.lineTo(cx + 68 * u + Math.cos(beam) * 400 * u, cy - 70 * u); c.lineTo(cx + 68 * u + Math.cos(beam) * 400 * u, cy); c.fill();
    const fade = clamp(1 - t / 3, 0, 1);
    c.fillStyle = `rgba(255,220,150,${fade})`; c.beginPath(); c.arc(cx - 90 * u, cy + 30 * u, 3 * u, 0, TAU); c.fill();
  },
  night(c, cx, cy, u, t) { // a city skyline whose windows go dark one by one
    c.fillStyle = '#02040a'; c.fillRect(0, 0, L.W, L.H);
    for (let k = 0; k < 14; k++) {
      const bx = (k / 14) * L.W, bh = (60 + ((k * 37) % 90)) * u, bw = L.W / 14 - 3 * u;
      c.fillStyle = '#060a12'; c.fillRect(bx, cy + 100 * u - bh, bw, bh + 200 * u);
      for (let q = 0; q < 8; q++) {
        const lit = ((k * 7 + q * 3) % 11) / 11 > t / 5;
        if (lit) { c.fillStyle = 'rgba(255,210,120,0.7)'; c.fillRect(bx + 4 * u + (q % 2) * bw * 0.5, cy + 100 * u - bh + 10 * u + Math.floor(q / 2) * 14 * u, 4 * u, 6 * u); }
      }
    }
  },
  hunger(c, cx, cy, u, t) { // a black mouth swallowing the stars
    c.fillStyle = '#000'; c.fillRect(0, 0, L.W, L.H);
    for (let k = 0; k < 60; k++) {
      const a = k * 2.4 + S.now * 0.05, r = ((k * 53) % 200 + 40) * u * (1 - clamp(t / 6, 0, 0.8));
      c.fillStyle = 'rgba(220,230,255,0.7)'; c.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.5 * u, 1.5 * u);
    }
    const grow = 40 * u + t * 25 * u;
    c.fillStyle = radial(c, cx, cy, grow * 0.6, grow * 1.6, ['#000', 'rgba(60,0,40,0.4)', 'rgba(0,0,0,0)']);
    c.beginPath(); c.arc(cx, cy, grow * 1.6, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(200,120,255,0.4)'; c.lineWidth = 2 * u; c.beginPath(); c.arc(cx, cy, grow, 0, TAU); c.stroke();
  },
  storm(c, cx, cy, u, t) {
    // storm clouds swallow the moon
    c.fillStyle = lin(c, 0, 0, 0, Y(330), ['rgba(3,6,8,0.97)', 'rgba(6,10,12,0.85)', 'rgba(6,10,12,0)']); c.fillRect(0, 0, L.W, Y(330));
    for (let k = 0; k < 6; k++) {
      const x = ((k * 0.23 + S.now * 0.01 * (1 + k % 3)) % 1.4 - 0.2) * L.W;
      c.fillStyle = 'rgba(14,22,26,0.9)'; c.beginPath(); c.ellipse(x, Y(60 + k * 30), 160 * u, 26 * u, 0, 0, TAU); c.fill();
    }
    // rain
    c.strokeStyle = 'rgba(180,220,210,0.25)'; c.lineWidth = 1.2 * u;
    c.beginPath();
    for (let k = 0; k < 90; k++) {
      const x = ((k * 97.3 + S.now * 260 * u * (0.8 + (k % 5) * 0.1)) % (L.W + 80 * u)) - 40 * u;
      const y = ((k * 53.1 + S.now * 900 * u) % (L.H + 40 * u)) - 20 * u;
      c.moveTo(x, y); c.lineTo(x - 6 * u, y + 22 * u);
    }
    c.stroke();
    // the vault: a stone doorway half buried in the sand
    const bolt = S.story.bolt, lit = bolt ? Math.max(0, 1 - (S.now - bolt.t) * 3) : 0;
    const vy = cy + 90 * u;
    c.fillStyle = lin(c, 0, vy - 150 * u, 0, vy, [lit > 0.1 ? '#6a7a7e' : '#2a3438', '#10161a']);
    c.beginPath(); c.moveTo(cx - 95 * u, vy); c.lineTo(cx - 70 * u, vy - 150 * u); c.lineTo(cx + 70 * u, vy - 150 * u); c.lineTo(cx + 95 * u, vy); c.closePath(); c.fill();
    c.fillStyle = '#010203';
    c.beginPath(); c.moveTo(cx - 40 * u, vy); c.lineTo(cx - 30 * u, vy - 105 * u); c.lineTo(cx + 30 * u, vy - 105 * u); c.lineTo(cx + 40 * u, vy); c.closePath(); c.fill();
    c.globalAlpha *= 0.5 + 0.3 * Math.sin(S.now * 2);
    drawWard(c, cx, vy - 128 * u, 14 * u, PAL.runeDeep, 10 * u, 1.6 * u);
    c.globalAlpha = 1;
    c.fillStyle = lin(c, 0, vy - 14 * u, 0, vy + 10 * u, ['rgba(10,13,12,0)', '#0a0d0c', 'rgba(10,13,12,0)']); // drifted sand
    c.beginPath(); c.ellipse(cx, vy, 160 * u, 16 * u, 0, 0, TAU); c.fill();
    // the bolt
    if (lit > 0) {
      const r = mulberry32(bolt.seed | 0);
      c.strokeStyle = `rgba(230,255,250,${lit})`; c.lineWidth = 3 * u; c.shadowColor = '#bffff0'; c.shadowBlur = 20 * u;
      c.beginPath(); let x = bolt.x * L.W, y = 0; c.moveTo(x, y);
      while (y < vy - 160 * u) { x += (r() - 0.5) * 60 * u; y += (20 + r() * 30) * u; c.lineTo(x, y); }
      c.stroke(); c.shadowBlur = 0;
    }
  },
  tablet(c, cx, cy, u, t) {
    c.fillStyle = radial(c, cx, cy, 0, 220 * u, [rgba(PAL.rune, 0.18), 'rgba(0,0,0,0)']); c.fillRect(0, 0, L.W, L.H);
    const w = 170 * u, h = 230 * u, x = cx - w / 2, y = cy - h / 2;
    c.save(); c.translate(cx, cy); c.rotate(-0.04); c.translate(-cx, -cy);
    rrect(c, x, y, w, h, 18 * u);
    c.fillStyle = lin(c, x, y, x + w, y + h, ['#5a6468', '#2e373b', '#161c1f']); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 3 * u; c.stroke();
    const glyphs = 'ᚠᛉᚦᛟᛞᚱᛇᛝᚷᛒᛗᛚᚹᛏᛃ';
    c.font = `${22 * u}px ${F_CARVE}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let row = 0; row < 6; row++) for (let col = 0; col < 5; col++) {
      const k = row * 5 + col, on = clamp((t * 14 - k) / 3, 0, 1); // the runes light up one by one
      if (!on) continue;
      const g = glyphs[(k * 7) % glyphs.length], flick = 0.75 + 0.25 * Math.sin(S.now * 3 + k);
      c.fillStyle = rgba(PAL.rune, on * flick); c.shadowColor = PAL.rune; c.shadowBlur = 12 * u;
      c.fillText(g, x + 30 * u + col * 27.5 * u, y + 35 * u + row * 32 * u);
    }
    c.shadowBlur = 0; c.textBaseline = 'alphabetic';
    c.restore();
  },
  hale(c, cx, cy, u, t) {
    // a seated figure seen from behind, facing a sea of black, lit only by a dying lantern
    const hy = cy + 40 * u, flick = 0.6 + 0.4 * Math.sin(S.now * 9) * Math.sin(S.now * 3.3);
    c.fillStyle = radial(c, cx + 60 * u, hy + 60 * u, 0, 200 * u, [`rgba(230,200,120,${0.22 * flick})`, 'rgba(0,0,0,0)']); c.fillRect(0, 0, L.W, L.H);
    c.strokeStyle = 'rgba(200,240,230,0.18)'; c.lineWidth = u; // the horizon
    c.beginPath(); c.moveTo(0, cy - 40 * u); c.lineTo(L.W, cy - 40 * u); c.stroke();
    // a rock to sit on
    c.fillStyle = '#05080a';
    c.beginPath(); c.moveTo(cx - 120 * u, hy + 130 * u); c.quadraticCurveTo(cx - 100 * u, hy + 60 * u, cx - 30 * u, hy + 58 * u);
    c.quadraticCurveTo(cx + 60 * u, hy + 54 * u, cx + 120 * u, hy + 130 * u); c.closePath(); c.fill();
    // Hale from behind: hunched, head bowed a little, a bowler hat, coat collar up
    c.fillStyle = '#010203';
    const fig = new Path2D();
    fig.moveTo(cx - 62 * u, hy + 64 * u);
    fig.bezierCurveTo(cx - 64 * u, hy + 10 * u, cx - 52 * u, hy - 22 * u, cx - 30 * u, hy - 30 * u); // left shoulder
    fig.lineTo(cx - 16 * u, hy - 44 * u); fig.lineTo(cx - 9 * u, hy - 52 * u);                       // collar, neck
    fig.lineTo(cx + 9 * u, hy - 52 * u); fig.lineTo(cx + 18 * u, hy - 42 * u);
    fig.lineTo(cx + 32 * u, hy - 28 * u);
    fig.bezierCurveTo(cx + 54 * u, hy - 20 * u, cx + 62 * u, hy + 14 * u, cx + 58 * u, hy + 64 * u); // right shoulder, a slump
    fig.closePath();
    c.fill(fig);
    c.beginPath(); c.ellipse(cx + 2 * u, hy - 66 * u, 17 * u, 19 * u, 0.12, 0, TAU); c.fill();  // head, tilted
    c.beginPath(); c.ellipse(cx + 3 * u, hy - 78 * u, 27 * u, 5 * u, 0.12, 0, TAU); c.fill();   // hat brim
    c.beginPath(); c.ellipse(cx + 3 * u, hy - 88 * u, 16 * u, 13 * u, 0.12, Math.PI, TAU); c.fill(); // hat crown
    c.fillRect(cx - 13 * u, hy - 89 * u, 32 * u, 11 * u);
    c.strokeStyle = `rgba(230,200,120,${0.45 * flick})`; c.lineWidth = 1.5 * u; // lantern light on his right side
    c.stroke(fig);
    c.save(); c.clip(fig); c.fillStyle = 'rgba(0,0,0,1)'; c.fillRect(cx - 70 * u, hy - 60 * u, 110 * u, 130 * u); c.restore();
    // the lantern
    c.fillStyle = `rgba(255,220,140,${0.8 * flick})`; c.shadowColor = '#ffd080'; c.shadowBlur = 20 * u;
    c.beginPath(); c.arc(cx + 92 * u, hy + 70 * u, 6 * u, 0, TAU); c.fill(); c.shadowBlur = 0;
    // something far out on the water, watching back
    if (t > 1.5) {
      c.globalAlpha *= clamp((t - 1.5) / 1.5, 0, 1) * (0.6 + 0.4 * Math.sin(S.now * 1.3));
      for (const dx of [-5, 5]) { c.fillStyle = PAL.sick; c.beginPath(); c.arc(cx - 110 * u + dx * u, cy - 44 * u, 1.8 * u, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
  },
  prison(c, cx, cy, u, t) {
    c.fillStyle = radial(c, cx, cy, 0, 200 * u, ['rgba(150,0,10,0.22)', 'rgba(0,0,0,0)']); c.fillRect(0, 0, L.W, L.H);
    drawWard(c, cx, cy, 120 * u, PAL.runeDeep, 18 * u, 3 * u, S.now * 0.05);
    // cracks spread through the ward and red light leaks out
    const grow = clamp(t / 2.5, 0, 1), r = mulberry32(7);
    c.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      let a = r() * TAU, x = cx + Math.cos(a) * 30 * u, y = cy + Math.sin(a) * 30 * u;
      const pts = [[x, y]];
      for (let s = 0; s < 6; s++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * 22 * u; y += Math.sin(a) * 22 * u; pts.push([x, y]); }
      const upto = Math.floor(grow * pts.length);
      if (upto < 2) continue;
      c.strokeStyle = 'rgba(255,40,30,0.9)'; c.lineWidth = 3 * u; c.shadowColor = '#ff1010'; c.shadowBlur = 14 * u;
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let s = 1; s < upto; s++) c.lineTo(pts[s][0], pts[s][1]); c.stroke();
      c.strokeStyle = '#000'; c.lineWidth = 1.2 * u; c.shadowBlur = 0; c.stroke();
    }
  },
  eye(c, cx, cy, u, t) {
    c.fillStyle = radial(c, cx, cy, 0, 230 * u, [rgba(PAL.rune, 0.12), 'rgba(0,0,0,0)']); c.fillRect(0, 0, L.W, L.H);
    const open = ease(t * 0.8);
    c.save(); c.translate(cx, cy); c.scale(1, Math.max(0.05, open));
    drawEye(c, 0, 0, 230 * u, 'open', S.now * 0.6);
    c.restore();
    // runes reflected across the eye
    c.globalAlpha *= 0.35 * open;
    c.font = `${16 * u}px ${F_CARVE}`; c.fillStyle = PAL.rune; c.textAlign = 'center';
    for (let k = 0; k < 5; k++) c.fillText('ᚠᛉᚦᛟᛞ'[k], cx - 40 * u + k * 20 * u, cy + 4 * u);
    c.globalAlpha = 1;
  },
  ward(c, cx, cy, u, t) {
    const p = 0.5 + 0.5 * Math.sin(S.now * 2);
    c.fillStyle = radial(c, cx, cy, 0, 260 * u, [rgba(PAL.rune, 0.22 + 0.1 * p), 'rgba(0,0,0,0)']); c.fillRect(0, 0, L.W, L.H);
    c.save(); c.translate(cx, cy); c.rotate(S.now * 0.12);
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 10; k++) { c.rotate(TAU / 10); c.fillStyle = 'rgba(127,240,220,0.05)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-20 * u, -300 * u); c.lineTo(20 * u, -300 * u); c.fill(); }
    c.restore(); c.globalCompositeOperation = 'source-over';
    const s = 1 + 0.25 * (1 - ease(t * 1.5));
    drawWard(c, cx, cy, 120 * u * s, PAL.rune, 26 * u, 3.5 * u, -S.now * 0.15);
  },
};

// ---- THE UNSEALED: every horror released this campaign, called out one by one
function startRecap() {
  clearScreenFx();
  S.screen = 'recap'; S.overlay = null; S.run = null;
  const log = SAVE.unsealedLog.slice(), groups = {};
  log.forEach(t => { groups[t] = (groups[t] || 0) + 1; });
  S.recap = { t0: S.now, log, groups, step: Math.min(0.35, 6 / Math.max(1, log.length)), called: 0 };
  sfx('whoosh', 0.8); droneLevel(0.16, 2);
}
const recapDone = () => S.now - S.recap.t0 > 1.2 + S.recap.log.length * S.recap.step + 0.8;
function recapTap() {
  if (!recapDone()) { S.recap.t0 = S.now - 1.2 - S.recap.log.length * S.recap.step - 0.8; return; }
  const e = endingFor(SAVE.released);
  startStory(e.lines.map(text => ({ scene: e.scene, text })), () => { endingSeen(e.id); toTitle(); }, { roman: e.roman, name: e.name });
}
function updateRecap() {
  const R = S.recap, k = Math.floor((S.now - R.t0 - 1.2) / R.step) + 1;
  while (R.called < Math.min(k, R.log.length)) { R.called++; sfx('drum', 0.35, 0.8 + (R.called % 5) * 0.08); }
}
function drawRecap(c) {
  const u = L.u, cx = L.W / 2, R = S.recap, t = S.now - R.t0;
  veil(c, 0.7);
  c.textAlign = 'center';
  c.globalAlpha = ease(t * 1.5);
  carvedTitle(c, 'THE UNSEALED', cx, Y(110), 34 * u);
  c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.8);
  T(c, 'Every horror that walks free because of you.', cx, Y(140));
  c.globalAlpha = 1;
  // one icon per release, grouped by type
  const shown = clamp(Math.floor((t - 1.2) / R.step) + 1, 0, R.log.length);
  const order = TYPE_IDS.filter(ty => R.groups[ty]);
  let idx = 0, y = 190;
  const per = 10, sz = 26 * u;
  for (const ty of order) {
    c.font = `700 ${12 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = rgba(PAL.bone, 0.8); c.textAlign = 'left';
    T(c, HORROR_TYPES[ty].name.toUpperCase() + '  ×' + R.groups[ty], 34 * u, Y(y)); spaced(c, '', 0);
    y += 22;
    for (let k = 0; k < R.groups[ty]; k++, idx++) {
      if (idx >= shown) continue;
      const col = k % per, row = Math.floor(k / per), x = 44 * u + col * 30 * u, yy = Y(y + row * 30);
      const pop = ease((t - 1.2 - idx * R.step) * 5);
      c.globalAlpha = pop;
      if (ty === 'shoggoth') drawShoggoth(c, x, yy, sz * pop, sz * 0.7 * pop, true, 1, S.now + idx);
      else drawHorror(c, ty, x, yy, sz * pop, true, 1, S.now + idx);
      c.globalAlpha = 1;
    }
    y += Math.ceil(R.groups[ty] / per) * 30 + 14;
  }
  // the total
  if (shown >= R.log.length) {
    const k = ease((t - 1.2 - R.log.length * R.step) * 2);
    c.globalAlpha = k; c.textAlign = 'center';
    carvedTitle(c, String(R.log.length), cx, Y(Math.max(y + 60, 560)), 64 * u, F_CARVE);
    c.font = `italic ${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
    T(c, R.log.length === 5 ? 'Five. The price, and not one more.' : R.log.length < 5 ? 'Fewer than the price. The tablets were wrong.' : 'released into the world', cx, Y(Math.max(y + 92, 592)));
    c.globalAlpha = (0.5 + 0.5 * Math.sin(S.now * 3)) * k;
    c.font = `600 ${11 * u}px ${F_CARVE}`; spaced(c, '', 2 * u); c.fillStyle = PAL.mist;
    T(c, 'TAP TO SEE WHAT BECAME OF THE WORLD', cx, Y(680)); spaced(c, '', 0);
    c.globalAlpha = 1;
  }
  S.buttons.push({ id: 'recap', r: [0, 0, L.W, L.H], fn: recapTap });
}

// ================================================================== HOW TO PLAY
// Seven short pages, each with a little animated board made of the real tiles, then a practice board.
/** Leave the walkthrough: HOW TO PLAY goes back to the title; a lesson goes wherever it was opened from. */
function tutDone() { const T0 = S.tut; if (T0 && T0.kind === 'lesson') { S.overlay = null; T0.onDone && T0.onDone(); } else toTitle(); }
/** A horror's lesson: what it does and how to beat it. Plays over whatever screen opened it. */
/** A horror's own cry (audio.js: cry_deepone, cry_goo, cry_shoggoth, cry_angles, cry_herald). */
function horrorCry(type, gain = 0.8) { sfx('cry_' + (type || 'deepone'), gain); }
function startLesson(type, onDone) {
  S.tut = { page: 0, t0: S.now, pages: HORROR_LESSONS[type], kind: 'lesson', type, onDone, fired: {} };
  openOverlay('lesson'); sfx('whoosh', 0.5); later(0.2, () => horrorCry(type, 0.7));
}
function startTutorial() { clearScreenFx(); S.screen = 'tutorial'; S.overlay = null; S.run = null; S.tut = { page: 0, t0: S.now }; sfx('whoosh', 0.5); }
function tutGo(d) {
  const p = S.tut.page + d, pages = S.tut.pages || TUT_PAGES;
  if (p < 0) return;
  if (p >= pages.length) { tutDone(); return; }
  S.tut.page = p; S.tut.t0 = S.now; S.tut.fired = {}; sfx('whoosh', 0.35); buzz(8);
}
let TUT_TILES = null;
function tutTiles(cs) { if (!TUT_TILES || TUT_TILES.size !== cs) { TUT_TILES = makeTiles(cs); TUT_TILES.size = cs; } return TUT_TILES; }

/**
 * A little board. cell(i) returns { st: 'h' hidden | 'o' open | 's' sealed | 'r' released, n: rune label,
 * ghost: show the horror faintly under the stone, mark: outline colour, slam: 0-1 seal landing }.
 */
function miniBoard(c, cx, cy, cols, rows, cs, cell) {
  const T = tutTiles(Math.round(cs)), x0 = cx - cols * cs / 2, y0 = cy - rows * cs / 2, u = L.u;
  rrect(c, x0 - 8 * u, y0 - 8 * u, cols * cs + 16 * u, rows * cs + 16 * u, 8 * u);
  c.fillStyle = lin(c, x0, y0, x0 + cols * cs, y0 + rows * cs, ['#5a6468', '#2c3438']); c.fill();
  c.fillStyle = '#06090b'; c.fillRect(x0 - 2, y0 - 2, cols * cs + 4, rows * cs + 4);
  for (let i = 0; i < cols * rows; i++) {
    const x = x0 + (i % cols) * cs, y = y0 + Math.floor(i / cols) * cs, d = cell(i) || {};
    const st = d.st || 'h';
    if (st === 'o') { c.drawImage(T.open, x, y, cs, cs); if (d.n) { c.globalAlpha = d.na == null ? 1 : d.na; c.drawImage(runeArt(T, String(d.n)), x, y, cs, cs); c.globalAlpha = 1; } }
    else if (st === 'r') { c.drawImage(T.released, x, y, cs, cs); drawHorror(c, d.gt || 'deepone', x + cs / 2, y + cs / 2, cs * 0.66, true, 1, S.now); }
    else {
      c.drawImage(T.hidden[(i * 7 + (i >> 2)) % 4], x, y, cs, cs);
      if (d.ghost) { c.globalAlpha = d.ghost * (0.6 + 0.4 * Math.sin(S.now * 3 + i)); drawHorror(c, d.gt || 'deepone', x + cs / 2, y + cs / 2, cs * 0.6, false, 1, S.now); c.globalAlpha = 1; }
      if (st === 's') {
        const k = d.slam == null ? 1 : clamp(d.slam, 0, 1), s2 = cs * (1.7 - 0.7 * ease(k));
        c.globalAlpha = k; c.drawImage(T.seal, x + (cs - s2) / 2, y + (cs - s2) / 2, s2, s2); c.globalAlpha = 1;
      }
    }
    if (d.mark) { c.strokeStyle = d.mark; c.lineWidth = 3 * u; c.shadowColor = d.mark; c.shadowBlur = 10 * u; rrect(c, x + 2 * u, y + 2 * u, cs - 4 * u, cs - 4 * u, 6 * u); c.stroke(); c.shadowBlur = 0; }
  }
  return { x0, y0, at: i => ({ x: x0 + (i % cols) * cs + cs / 2, y: y0 + Math.floor(i / cols) * cs + cs / 2 }) };
}
/** A fingertip: a soft dot that presses down with a ripple. k: 0 hovering .. 1 pressed */
function finger(c, x, y, k) {
  const u = L.u;
  if (k > 0) { c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; c.lineWidth = 2 * u; c.beginPath(); c.arc(x, y, (10 + 26 * k) * u, 0, TAU); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(x, y, 18 * u, 0, TAU); c.fill();
  c.fillStyle = `rgba(255,255,255,${0.55 + 0.3 * k})`; c.beginPath(); c.arc(x, y, (11 - 2 * k) * u, 0, TAU); c.fill();
}
const loop = (t, P) => t % P;
/** Rune numbers for a little board with Deep Ones at the given tiles (-1 on a horror). */
function clueGrid(W, H, horrors) {
  return [...Array(W * H).keys()].map(i => horrors.includes(i) ? -1 : neighbors(W, H, i).filter(j => horrors.includes(j)).length);
}
/** fire a sound once per loop of a page's animation */
function tutSfx(key, cond, name, g = 0.6) {
  const loopN = Math.floor((S.now - S.tut.t0) / (S.tut.period || 1e9)); // per page loop
  const f = S.tut.fired || (S.tut.fired = {}), id = S.tut.page + key + ':' + loopN;
  if (cond && !f[id]) { f[id] = 1; sfx(name, g); }
}

const TUT_PAGES = [
  { title: 'THE GOAL', period: 6,
    text: 'Horrors hide under the stones of this board. Your job is to find every one of them and SEAL it away before it gets out.',
    draw(c, cx, cy, u, t) {
      const H = [3, 7, 12], k = loop(t, 6);
      miniBoard(c, cx, cy, 5, 3, 54 * u, i => {
        const j = H.indexOf(i);
        if (j < 0) return { st: 'h' };
        const at = 2.2 + j * 0.8, sealed = k > at;
        tutSfx('s' + j, sealed, 'seal', 0.5);
        return { st: sealed ? 's' : 'h', ghost: sealed ? 0 : 0.45, slam: (k - at) / 0.2 };
      });
    } },
  { title: 'REVEAL A STONE', period: 6,
    text: 'Tap a stone to lift it. If it is safe, a glowing rune appears. Its number tells you how many horrors touch that stone: above, below, beside, and corner to corner.',
    draw(c, cx, cy, u, t) {
      const k = loop(t, 6), open = k > 1.1, ring = k > 2, show = k > 3;
      tutSfx('tap', open, 'tick', 0.8);
      const B = miniBoard(c, cx, cy, 3, 3, 64 * u, i => {
        if (i === 4) return open ? { st: 'o', n: 2, mark: ring ? PAL.rune : null } : { st: 'h' };
        return { st: 'h', mark: ring ? 'rgba(127,240,220,0.5)' : null, ghost: show && (i === 0 || i === 5) ? 0.9 : 0 };
      });
      if (k < 1.5) { const p = B.at(4); finger(c, p.x + 10 * u, p.y + 12 * u, clamp((k - 0.7) / 0.4, 0, 1)); }
      if (show) { c.textAlign = 'center'; c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.sick; T(c, '2 horrors touch it', cx, cy + 122 * u); }
    } },
  { title: 'EMPTY STONES', period: 6,
    text: 'A stone with no number has no horrors around it at all, so the stones around it open by themselves. One lucky tap can open a big patch.',
    draw(c, cx, cy, u, t) {
      // a 5x4 board with horrors in the right-hand column
      const W = 5, clues = clueGrid(5, 4, [4, 9]), k = loop(t, 6);
      const tapAt = 1, from = 10;
      tutSfx('tap', k > tapAt, 'tick', 0.8);
      const B = miniBoard(c, cx, cy, W, 4, 50 * u, i => {
        if (clues[i] < 0) return { st: 'h' };
        const d = Math.max(Math.abs(i % W - from % W), Math.abs(Math.floor(i / W) - Math.floor(from / W)));
        const at = tapAt + d * 0.18;
        return k > at ? { st: 'o', n: clues[i] || '', na: clamp((k - at) / 0.3, 0, 1) } : { st: 'h' };
      });
      if (k < tapAt + 0.4) { const p = B.at(from); finger(c, p.x + 8 * u, p.y + 10 * u, clamp((k - 0.6) / 0.4, 0, 1)); }
    } },
  { title: 'THINK IT THROUGH', period: 7,
    text: 'Look for a rune that touches exactly as many hidden stones as its number. This 1 touches only ONE hidden stone, so the horror must be under it.',
    draw(c, cx, cy, u, t) {
      const k = loop(t, 7), hi = k > 1, sure = k > 2.4, seal = k > 3.6;
      tutSfx('seal', seal, 'seal', 0.6);
      const B = miniBoard(c, cx, cy, 3, 3, 64 * u, i => {
        if (i === 2) return seal ? { st: 's', slam: (k - 3.6) / 0.2 } : { st: 'h', mark: sure ? '#ff8a70' : null };
        const n = clueGrid(3, 3, [2])[i];
        return { st: 'o', n: n || '', mark: hi && i === 1 ? PAL.rune : null };
      });
      if (sure && !seal) { const a = B.at(1), b = B.at(2); c.strokeStyle = '#ff8a70'; c.lineWidth = 3 * u; c.beginPath(); c.moveTo(a.x + 14 * u, a.y); c.lineTo(b.x - 18 * u, b.y); c.stroke(); c.beginPath(); c.moveTo(b.x - 18 * u, b.y); c.lineTo(b.x - 28 * u, b.y - 7 * u); c.lineTo(b.x - 28 * u, b.y + 7 * u); c.closePath(); c.fillStyle = '#ff8a70'; c.fill(); }
      if (seal) { c.textAlign = 'center'; c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.rune; T(c, 'Sealed, without ever guessing.', cx, cy + 122 * u); }
    } },
  { title: 'PLACE A SEAL', period: 7,
    text: 'To seal a stone, switch the toggle at the bottom to SEAL, then tap the stone. Tap it again to lift the seal if you change your mind. Seals are limited, so count them.',
    draw(c, cx, cy, u, t) {
      const k = loop(t, 7), sealMode = k > 1.2 && k < 6.2, sealed = k > 2.6 && k < 4.4;
      tutSfx('on', k > 2.6, 'seal', 0.6); tutSfx('off', k > 4.4, 'unseal', 0.6);
      const B = miniBoard(c, cx, cy - 40 * u, 3, 1, 70 * u, i => i === 1 && sealed ? { st: 's', slam: (k - 2.6) / 0.2 } : { st: 'h' });
      // a small copy of the toggle
      const w = 220 * u, h = 44 * u, x = cx - w / 2, y = cy + 40 * u;
      rrect(c, x, y, w, h, 7 * u); c.fillStyle = 'rgba(8,14,18,0.9)'; c.fill();
      rrect(c, x + 3 * u + (sealMode ? w / 2 : 0), y + 3 * u, w / 2 - 6 * u, h - 6 * u, 5 * u); c.fillStyle = lin(c, 0, y, 0, y + h, ['#56666c', '#2c383c']); c.fill();
      c.strokeStyle = rgba(PAL.rune, 0.85); c.lineWidth = 1.2 * u; c.stroke();
      c.font = `700 ${13 * u}px ${F_CARVE}`; c.textAlign = 'center';
      c.fillStyle = sealMode ? 'rgba(207,230,224,0.45)' : '#effffb'; T(c, 'REVEAL', x + w / 4, y + h / 2 + 5 * u);
      c.fillStyle = sealMode ? '#effffb' : 'rgba(207,230,224,0.45)'; T(c, 'SEAL', x + w * 3 / 4, y + h / 2 + 5 * u);
      // the finger: toggle, stone, stone again, toggle back
      const pts = [[0.4, x + w * 3 / 4, y + h / 2, 1.2], [1.9, B.at(1).x, B.at(1).y, 2.6], [3.7, B.at(1).x, B.at(1).y, 4.4], [5.5, x + w / 4, y + h / 2, 6.2]];
      const cur = pts.find(p => k >= p[0] && k < p[3] + 0.3);
      if (cur) finger(c, cur[1] + 8 * u, cur[2] + 10 * u, clamp((k - (cur[3] - 0.4)) / 0.4, 0, 1));
      c.font = `italic ${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.8);
      T(c, sealed ? 'SEALS left: 2' : 'SEALS left: 3', cx, cy + 112 * u);
    } },
  { title: 'DO NOT LET THEM OUT', period: 6,
    text: 'Tap a horror by mistake and it is RELEASED. It costs you an eye of sanity. Lose every eye and your mind is lost. Every horror you let out is remembered at the very end.',
    draw(c, cx, cy, u, t) {
      const k = loop(t, 6), out = k > 1.2;
      tutSfx('rel', out, 'release', 0.5);
      if (out && k < 1.3) { FX.flash = 0.5; FX.flashColor = '#ff1020'; }
      const B = miniBoard(c, cx, cy - 30 * u, 3, 1, 70 * u, i => i === 1 ? (out ? { st: 'r' } : { st: 'h' }) : { st: 'h' });
      if (!out) { const p = B.at(1); finger(c, p.x + 8 * u, p.y + 10 * u, clamp((k - 0.8) / 0.4, 0, 1)); }
      if (out && k < 2.6) { // the lunge
        const s2 = 70 * u + 130 * u * Math.sin(clamp((k - 1.2) / 1.4, 0, 1) * Math.PI);
        drawDeepOne(c, cx, cy - 30 * u, s2, true, 1.4, S.now);
      }
      c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone; c.textAlign = 'center';
      T(c, 'sanity', cx - 44 * u, cy + 66 * u);
      for (let e = 0; e < 2; e++) drawEye(c, cx + e * 34 * u, cy + 60 * u, 28 * u, out && e === 1 ? 'lost' : out ? 'strained' : 'open', S.now + e);
    } },
  { title: 'WINNING', period: 6,
    text: 'A level is won when every horror is sealed. You never need to guess: every board can be solved by thinking it through. When stuck, look for the easiest rune.',
    draw(c, cx, cy, u, t) {
      const k = loop(t, 6), H = [2, 9, 13];
      const clues = clueGrid(5, 3, H);
      miniBoard(c, cx, cy - 10 * u, 5, 3, 52 * u, i => H.includes(i) ? { st: 's' } : { st: 'o', n: clues[i] || '' });
      if (k > 1) { c.globalAlpha = ease((k - 1) * 2); carvedTitle(c, 'SEALED', cx, cy + 110 * u, 34 * u); c.globalAlpha = 1; }
      tutSfx('win', k > 1, 'rune', 0.5);
    } },
];

/** A little board laid out by the real rules, so the lesson's runes are always right. */
const LESSON_BOARDS = new Map();
function lessonBoard(W, H, specs, ro = {}) {
  const key = W + 'x' + H + JSON.stringify(specs) + JSON.stringify(ro);
  if (!LESSON_BOARDS.has(key)) LESSON_BOARDS.set(key, new Board(W, H, specs, 0, -1, ro));
  return LESSON_BOARDS.get(key);
}
const runeOf = (b, i) => b.isHorror(i) ? '' : (b.clue[i] > 0 || b.range[i]) ? b.label(i) : '';
function caption(c, text, x, y, col = PAL.sick) { c.textAlign = 'center'; c.font = `italic ${15 * L.u}px ${F_JOURNAL}`; c.fillStyle = col; T(c, text, x, y); }
function arrow(c, a, b, col) {
  const u = L.u, ang = Math.atan2(b.y - a.y, b.x - a.x), x1 = b.x - Math.cos(ang) * 20 * u, y1 = b.y - Math.sin(ang) * 20 * u;
  c.strokeStyle = col; c.lineWidth = 3 * u; c.beginPath(); c.moveTo(a.x + Math.cos(ang) * 16 * u, a.y + Math.sin(ang) * 16 * u); c.lineTo(x1, y1); c.stroke();
  c.fillStyle = col; c.beginPath(); c.moveTo(x1 + Math.cos(ang) * 10 * u, y1 + Math.sin(ang) * 10 * u); c.lineTo(x1 + Math.cos(ang + 2.4) * 10 * u, y1 + Math.sin(ang + 2.4) * 10 * u); c.lineTo(x1 + Math.cos(ang - 2.4) * 10 * u, y1 + Math.sin(ang - 2.4) * 10 * u); c.fill();
}
function crossOut(c, p, u) { c.strokeStyle = 'rgba(255,90,80,0.8)'; c.lineWidth = 3 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x - 12 * u, p.y - 12 * u); c.lineTo(p.x + 12 * u, p.y + 12 * u); c.moveTo(p.x + 12 * u, p.y - 12 * u); c.lineTo(p.x - 12 * u, p.y + 12 * u); c.stroke(); }
const RED = '#ff8a70';

// Each horror: what it does, then how to beat it. Three pages each, animated like HOW TO PLAY.
const HORROR_LESSONS = {
  goo: [
    { title: 'IT COUNTS TWICE', period: 6,
      text: 'A Great Old One weighs 2 on every rune around it. So a 2 can mean two Deep Ones, or just one Great Old One.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(3, 3, [{ type: 'goo', cells: [0] }]), k = loop(t, 6);
        miniBoard(c, cx, cy, 3, 3, 64 * u, i => i === 0 ? { st: 'h', gt: 'goo', ghost: 0.9 } : { st: 'o', n: runeOf(b, i), mark: k > 1.5 && i === 4 ? PAL.rune : null });
        if (k > 1.5) caption(c, 'one horror, but the rune says 2', cx, cy + 124 * u);
      } },
    { title: 'A NUMBER TOO BIG', period: 7,
      text: 'This 2 touches only ONE hidden stone. A Deep One there would make it a 1, so it must be a Great Old One. Seal it like any other horror.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(3, 3, [{ type: 'goo', cells: [2] }]), k = loop(t, 7), sure = k > 2.4, seal = k > 3.8;
        tutSfx('seal', seal, 'seal', 0.6);
        const B = miniBoard(c, cx, cy, 3, 3, 64 * u, i => i === 2 ? (seal ? { st: 's', slam: (k - 3.8) / 0.2 } : { st: 'h', mark: sure ? RED : null }) : { st: 'o', n: runeOf(b, i), mark: k > 1 && i === 5 ? PAL.rune : null });
        if (sure && !seal) arrow(c, B.at(5), B.at(2), RED);
        if (seal) caption(c, 'a Great Old One, sealed', cx, cy + 124 * u, PAL.rune);
      } },
    { title: 'KEEP COUNT', period: 6,
      text: 'The level card shows how many Great Old Ones are waiting. Once you have sealed them all, every horror left counts as 1 again.',
      draw(c, cx, cy, u, t) {
        const k = loop(t, 6), done = k > 2;
        drawHorror(c, 'deepone', cx - 70 * u, cy - 20 * u, 70 * u, false, 1, S.now);
        drawHorror(c, 'goo', cx + 60 * u, cy - 20 * u, 80 * u, false, 1, S.now);
        c.font = `700 ${22 * u}px ${F_CARVE}`; c.fillStyle = PAL.bone; c.textAlign = 'left';
        T(c, '×5', cx - 40 * u, cy + 30 * u); T(c, '×1', cx + 96 * u, cy + 30 * u);
        if (done) {
          const g = ease((k - 2) * 3);
          c.globalAlpha = g; drawWard(c, cx + 60 * u, cy - 20 * u, 48 * u, PAL.rune, 14 * u, 3 * u, S.now); c.globalAlpha = 1;
          tutSfx('done', true, 'seal', 0.5);
          caption(c, 'all found: the rest count 1', cx, cy + 90 * u, PAL.rune);
        }
      } },
  ],
  shoggoth: [
    { title: 'TWO TILES, ONE HORROR', period: 6,
      text: 'A Shoggoth fills two stones side by side. A rune touching it counts it only once, even if it touches both halves.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(4, 3, [{ type: 'shoggoth', cells: [5, 6] }]), k = loop(t, 6);
        const B = miniBoard(c, cx, cy, 4, 3, 58 * u, i => (i === 5 || i === 6) ? { st: 'h' } : { st: 'o', n: runeOf(b, i), mark: k > 1.5 && i === 1 ? PAL.rune : null });
        const a = B.at(5), z = B.at(6);
        c.globalAlpha = 0.85; drawShoggoth(c, (a.x + z.x) / 2, a.y, 110 * u, 50 * u, false, 1, S.now); c.globalAlpha = 1;
        if (k > 1.5) caption(c, 'it touches both halves, but counts 1', cx, cy + 116 * u);
      } },
    { title: 'ONE SEAL BINDS BOTH', period: 7,
      text: 'Seal either half and the whole Shoggoth is bound, for just one seal. But tap either half by mistake and all of it gets out.',
      draw(c, cx, cy, u, t) {
        const k = loop(t, 7), sealed = k > 1.6;
        tutSfx('seal', sealed, 'seal', 0.6);
        const B = miniBoard(c, cx, cy - 20 * u, 4, 1, 64 * u, i => (i === 1 || i === 2) ? (sealed ? { st: 's', slam: (k - 1.6) / 0.2 } : { st: 'h' }) : { st: 'h' });
        if (sealed) { const a = B.at(1), z = B.at(2); c.strokeStyle = rgba(PAL.rune, 0.8); c.lineWidth = 5 * u; c.setLineDash([6 * u, 5 * u]); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(z.x, z.y); c.stroke(); c.setLineDash([]); }
        else { const p = B.at(1); finger(c, p.x + 8 * u, p.y + 10 * u, clamp((k - 1.2) / 0.4, 0, 1)); }
        caption(c, sealed ? 'both halves bound · seals used: 1' : 'tap one half…', cx, cy + 70 * u, sealed ? PAL.rune : PAL.sick);
      } },
    { title: 'HOW TO BEAT IT', period: 6,
      text: 'Its halves always sit straight beside each other, never corner to corner. Find one half and the other is right next to it: above, below, left or right.',
      draw(c, cx, cy, u, t) {
        const k = loop(t, 6);
        const B = miniBoard(c, cx, cy, 3, 3, 64 * u, i => i === 4 ? { st: 'h', mark: RED } : { st: 'h', mark: k > 1.2 && i % 2 === 1 ? PAL.rune : null });
        if (k > 2.2) [0, 2, 6, 8].forEach(i => crossOut(c, B.at(i), u));
        if (k > 1.2) caption(c, 'the other half is in a glowing stone', cx, cy + 124 * u);
      } },
  ],
  angles: [
    { title: 'ONLY STRAIGHT LINES', period: 6,
      text: 'A Thing in the Angles is sensed only by the runes straight above, below, left and right of it. The runes on its corners count it as nothing.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(3, 3, [{ type: 'angles', cells: [4] }]), k = loop(t, 6);
        const B = miniBoard(c, cx, cy, 3, 3, 64 * u, i => i === 4 ? { st: 'h', gt: 'angles', ghost: 0.9 } : { st: 'o', n: runeOf(b, i), mark: k > 1.2 && i % 2 === 1 ? PAL.rune : null });
        if (k > 2.2) [0, 2, 6, 8].forEach(i => crossOut(c, B.at(i), u));
        if (k > 2.2) caption(c, 'the corners say 0', cx, cy + 124 * u);
      } },
    { title: 'THE STONE LEFT SHUT', period: 7,
      text: 'A blank stone opens every safe stone around it. If one corner stays shut beside a blank, it can only be a Thing in the Angles.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(3, 3, [{ type: 'angles', cells: [8] }]), k = loop(t, 7), tap = 0.9, sure = 3, seal = 4.2;
        tutSfx('tap', k > tap, 'tick', 0.8); tutSfx('seal', k > seal, 'seal', 0.6);
        const B = miniBoard(c, cx, cy, 3, 3, 64 * u, i => {
          if (i === 8) return k > seal ? { st: 's', slam: (k - seal) / 0.2 } : { st: 'h', mark: k > sure ? RED : null };
          const d = Math.max(i % 3, (i / 3) | 0), at = tap + d * 0.25;
          return k > at ? { st: 'o', n: runeOf(b, i), mark: k > sure && i === 4 ? PAL.rune : null } : { st: 'h' };
        });
        if (k < tap + 0.3) finger(c, B.at(0).x + 8 * u, B.at(0).y + 10 * u, clamp((k - 0.5) / 0.4, 0, 1));
        if (k > sure && k < seal) arrow(c, B.at(4), B.at(8), RED);
      } },
    { title: 'HOW TO BEAT IT', period: 6,
      text: 'When a rune is trying to find a Thing in the Angles, look straight out from it in four lines. Never along the corners.',
      draw(c, cx, cy, u, t) {
        const k = loop(t, 6);
        const B = miniBoard(c, cx, cy, 5, 5, 46 * u, i => i === 12 ? { st: 'o', n: 1, mark: PAL.rune } : { st: 'h', mark: k > 1 && (i % 5 === 2 || ((i / 5) | 0) === 2) && Math.abs(i % 5 - 2) + Math.abs(((i / 5) | 0) - 2) === 1 ? PAL.rune : null });
        if (k > 2) [6, 8, 16, 18].forEach(i => crossOut(c, B.at(i), u));
      } },
  ],
  herald: [
    { title: 'IT BLURS THE RUNES', period: 6,
      text: 'Every rune touching a Herald shows two numbers instead of one, like 1–2. One of the two is true. The Herald itself counts as 1.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(3, 3, [{ type: 'herald', cells: [4] }], { 0: 0, 1: 1, 2: 0, 3: 1, 5: 0, 6: 1, 7: 0, 8: 1 }), k = loop(t, 6);
        miniBoard(c, cx, cy, 3, 3, 64 * u, i => i === 4 ? { st: 'h', gt: 'herald', ghost: 0.9 } : { st: 'o', n: runeOf(b, i), mark: k > 1.5 ? 'rgba(200,168,255,0.8)' : null });
        if (k > 1.5) caption(c, 'the truth is 1 in every one of them', cx, cy + 124 * u, '#c8a8ff');
      } },
    { title: 'FOLLOW THE BLUR', period: 8,
      text: 'A blurred rune always has a Herald beside it, and a plain number never does. The Herald hides where all the blurred runes meet.',
      draw(c, cx, cy, u, t) {
        const b = lessonBoard(5, 3, [{ type: 'herald', cells: [7] }], { 1: 0, 2: 1, 3: 0, 6: 1, 8: 0, 11: 1, 12: 0, 13: 1 }), k = loop(t, 8), sure = 3.2, seal = 4.6;
        tutSfx('seal', k > seal, 'seal', 0.6);
        miniBoard(c, cx, cy, 5, 3, 54 * u, i => {
          if (i === 7) return k > seal ? { st: 's', slam: (k - seal) / 0.2 } : { st: 'h', mark: k > sure ? RED : null };
          const blurred = !!b.range[i];
          return { st: 'o', n: runeOf(b, i), mark: k > 1 && blurred ? 'rgba(200,168,255,0.8)' : k > 2 && !blurred ? 'rgba(127,240,220,0.35)' : null };
        });
        caption(c, k > sure ? 'where the blur meets' : k > 2 ? 'plain runes: no Herald beside them' : k > 1 ? 'the blurred runes' : '', cx, cy + 112 * u, '#c8a8ff');
      } },
    { title: 'READ IT TRUE', period: 6,
      text: 'Use the plain runes nearby to find out what is really there, then pick the true number from each blurred pair. Count the Herald as 1.',
      draw(c, cx, cy, u, t) {
        const k = loop(t, 6), pick = k > 2;
        c.textAlign = 'center'; c.font = `900 ${70 * u}px ${F_CARVE}`;
        c.fillStyle = '#c8a8ff'; c.globalAlpha = pick ? 0.3 : 1; T(c, '2', cx - 50 * u, cy + 20 * u); c.globalAlpha = 1;
        c.fillStyle = 'rgba(200,168,255,0.6)'; T(c, '–', cx, cy + 20 * u);
        c.fillStyle = pick ? '#ffffff' : '#c8a8ff'; if (pick) { c.shadowColor = '#c8a8ff'; c.shadowBlur = 20 * u; } T(c, '3', cx + 50 * u, cy + 20 * u); c.shadowBlur = 0;
        if (pick) { crossOut(c, { x: cx - 50 * u, y: cy - 4 * u }, u); caption(c, 'the plain runes say it must be 3', cx, cy + 90 * u, '#c8a8ff'); }
      } },
  ],
};

function drawTutorial(c) {
  const u = L.u, cx = L.W / 2, T0 = S.tut, pages = T0.pages || TUT_PAGES, page = pages[T0.page], t = S.now - T0.t0, lesson = T0.kind === 'lesson';
  T0.period = page.period;
  if (lesson) S.buttons = []; // nothing underneath can be tapped
  veil(c, lesson ? 0.95 : 0.72);
  const a = ease(t * 3);
  c.globalAlpha = a; c.textAlign = 'center';
  c.font = `600 ${12 * u}px ${F_CARVE}`; spaced(c, '', 5 * u); c.fillStyle = lesson ? '#ff9a8a' : rgba(PAL.rune, 0.8);
  T(c, lesson ? 'KNOW YOUR ENEMY' : 'HOW TO PLAY', cx, Y(52)); spaced(c, '', 0);
  c.font = `700 ${32 * u}px ${F_CARVE}`; // shrink long titles to fit
  const tsz = 32 * u * Math.min(1, (L.W - 40 * u) / (c.measureText(page.title).width * 1.08));
  carvedTitle(c, page.title, cx, Y(98), tsz, F_CARVE);
  page.draw(c, cx, Y(270), u, t);
  c.globalAlpha = a;
  c.font = `${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  wrapText(c, page.text, cx, Y(450), 312 * u, 24 * u);
  c.globalAlpha = 1;
  // page dots
  pages.forEach((_, k) => {
    c.fillStyle = k === T0.page ? PAL.rune : k < T0.page ? rgba(PAL.rune, 0.45) : 'rgba(207,230,224,0.18)';
    c.beginPath(); c.arc(cx + (k - (pages.length - 1) / 2) * 16 * u, Y(590), (k === T0.page ? 4 : 3) * u, 0, TAU); c.fill();
  });
  const last = T0.page === pages.length - 1, bw = 150 * u;
  if (last && lesson) {
    button(c, 'tback', [cx - bw - 6 * u, Y(624), bw, 50 * u], 'BACK', 15 * u, {}, () => tutGo(-1));
    button(c, 'tdone', [cx + 6 * u, Y(624), bw, 50 * u], 'GOT IT', 17 * u, { hot: true }, tutDone);
  } else if (last) {
    button(c, 'tpractice', [cx - 125 * u, Y(612), 250 * u, 54 * u], 'TRY A PRACTICE BOARD', 15 * u, { hot: true, sub: 'with hints · nothing is remembered' }, () => startLevel(0));
    button(c, 'tback', [cx - 125 * u, Y(676), 120 * u, 40 * u], 'BACK', 13 * u, {}, () => tutGo(-1));
    button(c, 'tdone', [cx + 5 * u, Y(676), 120 * u, 40 * u], 'DONE', 13 * u, {}, toTitle);
  } else {
    if (T0.page > 0) button(c, 'tback', [cx - bw - 6 * u, Y(624), bw, 50 * u], 'BACK', 15 * u, {}, () => tutGo(-1));
    button(c, 'tnext', T0.page > 0 ? [cx + 6 * u, Y(624), bw, 50 * u] : [cx - bw / 2, Y(624), bw, 50 * u], 'NEXT', 17 * u, { hot: true }, () => tutGo(1));
  }
  button(c, 'tclose', [L.W - 58 * u, Y(14), 44 * u, 44 * u], '✕', 18 * u, {}, tutDone);
}

// ================================================================== THE JOURNAL (story viewer)
function openJournal(tab = 'opening') { clearScreenFx(); S.screen = 'journal'; S.overlay = null; S.run = null; S.jv = { tab, scroll: 0, t0: S.now }; sfx('whoosh', 0.4); }
function replayStory(lines, title, tab) { startStory(lines, () => openJournal(tab), title, true); }
function drawJournal(c) {
  const u = L.u, cx = L.W / 2, J = S.jv, t = S.now - J.t0;
  veil(c, 0.74);
  c.textAlign = 'center';
  carvedTitle(c, 'THE JOURNAL', cx - 14 * u, Y(62), 27 * u);
  button(c, 'jclose', [L.W - 58 * u, Y(14), 44 * u, 44 * u], '✕', 18 * u, {}, toTitle);
  // tabs
  const tabs = [['opening', 'OPENING'], ['entries', 'ENTRIES'], ['horrors', 'HORRORS'], ['endings', 'ENDINGS']], tw = (L.W - 32 * u) / 4;
  tabs.forEach(([id, label], k) => {
    const r = [16 * u + k * tw + 2 * u, Y(84), tw - 4 * u, 38 * u], on = J.tab === id;
    rrect(c, r[0], r[1], r[2], r[3], 6 * u);
    c.fillStyle = on ? lin(c, 0, r[1], 0, r[1] + r[3], ['#56666c', '#2c383c']) : 'rgba(8,14,18,0.8)'; c.fill();
    c.strokeStyle = on ? rgba(PAL.rune, 0.9) : 'rgba(127,240,220,0.25)'; c.lineWidth = 1.2 * u; c.stroke();
    c.font = `700 ${11 * u}px ${F_CARVE}`; spaced(c, '', 1 * u); c.fillStyle = on ? '#effffb' : 'rgba(207,230,224,0.55)'; c.textBaseline = 'middle';
    T(c, label, r[0] + r[2] / 2, r[1] + r[3] / 2 + u); spaced(c, '', 0); c.textBaseline = 'alphabetic';
    S.buttons.push({ id: 'tab_' + id, r, fn: () => { if (J.tab !== id) { J.tab = id; J.scroll = 0; J.t0 = S.now; sfx('click'); } } });
  });
  if (J.tab === 'opening') drawJournalOpening(c, u, cx, t);
  else if (J.tab === 'entries') drawJournalEntries(c, u, cx);
  else if (J.tab === 'horrors') drawJournalHorrors(c, u, cx);
  else drawJournalEndings(c, u, cx, t);
  if (S.overlay === 'lesson') drawTutorial(c);
}
function drawJournalOpening(c, u, cx, t) {
  // a window onto the tablet scene
  const r = [cx - 150 * u, Y(140), 300 * u, 260 * u];
  c.save(); rrect(c, r[0], r[1], r[2], r[3], 10 * u); c.clip();
  c.fillStyle = '#05090d'; c.fillRect(r[0], r[1], r[2], r[3]);
  STORY_SCENES.tablet(c, cx, r[1] + r[3] / 2, u * 0.85, t + 3);
  c.restore();
  rrect(c, r[0], r[1], r[2], r[3], 10 * u); c.strokeStyle = 'rgba(127,240,220,0.4)'; c.lineWidth = 1.5 * u; c.stroke();
  c.textAlign = 'center'; c.font = `italic ${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  wrapText(c, '“' + STORY_INTRO[0].text + '”', cx, Y(436), 300 * u, 23 * u);
  c.font = `${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  T(c, 'The storm, the vault, the tablets, Professor Hale.', cx, Y(492));
  button(c, 'jplay', [cx - 125 * u, Y(530), 250 * u, 58 * u], 'PLAY THE OPENING', 17 * u, { hot: true, sub: 'six screens · tap to advance' }, () => replayStory(STORY_INTRO, null, 'opening'));
}
// the entries, as a scrolling list grouped by place; ones not reached yet are sealed
function journalItems() {
  const out = [];
  LEVELS.forEach((lv, k) => {
    const open = lv.n <= SAVE.journalSeen, prev = LEVELS[k - 1];
    if (!prev || prev.backdrop !== lv.backdrop) out.push({ kind: 'place', lv, open, h: open ? 70 : 44 });
    out.push({ kind: 'entry', lv, open, h: open ? 104 : 54 });
  });
  return out;
}
function drawJournalEntries(c, u, cx) {
  const found = Math.min(SAVE.journalSeen, LEVELS.length);
  c.textAlign = 'center'; c.font = `italic ${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.75);
  T(c, `${found} of ${LEVELS.length} entries found`, cx, Y(146));
  const top = Y(160), bottom = Y(706), items = journalItems();
  const total = items.reduce((s2, it) => s2 + it.h * u, 0);
  S.jv.max = Math.max(0, total - (bottom - top) + 20 * u);
  S.jv.scroll = clamp(S.jv.scroll, 0, S.jv.max);
  c.save(); c.beginPath(); c.rect(0, top, L.W, bottom - top); c.clip();
  let y = top - S.jv.scroll;
  const cw = Math.min(L.W - 32 * u, 330 * u), x0 = cx - cw / 2;
  for (const it of items) {
    const h = it.h * u;
    if (y + h > top - 10 && y < bottom + 10) {
      if (it.kind === 'place') {
        c.textAlign = 'center'; c.font = `700 ${15 * u}px ${F_CARVE}`; spaced(c, '', 4 * u);
        c.fillStyle = it.open ? PAL.rune : 'rgba(207,230,224,0.3)'; T(c, it.open ? BACKDROPS[it.lv.backdrop].name : '? ? ?', cx, y + 26 * u); spaced(c, '', 0);
        if (it.open) { c.font = `italic ${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.bone, 0.85); T(c, BACKDROPS[it.lv.backdrop].line, cx, y + 50 * u); }
      } else {
        const ch = h - 8 * u;
        rrect(c, x0, y, cw, ch, 8 * u);
        c.fillStyle = it.open ? lin(c, 0, y, 0, y + ch, ['rgba(40,50,52,0.92)', 'rgba(20,26,28,0.92)']) : 'rgba(12,16,18,0.75)'; c.fill();
        c.strokeStyle = it.open ? 'rgba(127,240,220,0.3)' : 'rgba(127,240,220,0.1)'; c.lineWidth = u; c.stroke();
        c.textAlign = 'left'; c.font = `700 ${11 * u}px ${F_CARVE}`; spaced(c, '', 2 * u);
        c.fillStyle = it.open ? rgba(PAL.rune, 0.85) : 'rgba(207,230,224,0.3)';
        T(c, 'LEVEL ' + ROMAN[it.lv.n] + (it.open ? '  ·  ' + JOURNAL[it.lv.n - 1].day.toUpperCase() : ''), x0 + 14 * u, y + 20 * u); spaced(c, '', 0);
        if (it.open) {
          c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
          wrapLines(c, JOURNAL[it.lv.n - 1].text, cw - 28 * u).forEach((ln, k) => T(c, ln, x0 + 14 * u, y + 44 * u + k * 20 * u));
        } else {
          c.font = `italic ${14 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.35)';
          T(c, 'Sealed. Reach this level to read it.', x0 + 14 * u, y + 40 * u);
          c.globalAlpha = 0.35; drawWard(c, x0 + cw - 24 * u, y + ch / 2, 12 * u, PAL.runeDeep, 0, 1.2 * u); c.globalAlpha = 1;
        }
      }
    }
    y += h;
  }
  c.restore();
  if (S.jv.max > 0) { // a thin scroll bar
    const barH = (bottom - top) * (bottom - top) / (total + 20 * u), by = top + (bottom - top - barH) * (S.jv.scroll / S.jv.max);
    c.fillStyle = 'rgba(127,240,220,0.3)'; rrect(c, L.W - 8 * u, by, 3 * u, barH, 1.5 * u); c.fill();
  }
}
// every horror met so far, with its rule; tap one for its lesson
function drawJournalHorrors(c, u, cx) {
  c.textAlign = 'center'; c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  T(c, 'Tap a horror to learn how to beat it.', cx, Y(150));
  const cw = Math.min(L.W - 32 * u, 330 * u), x0 = cx - cw / 2, ch = 96 * u;
  TYPE_IDS.forEach((t, k) => {
    const ty = HORROR_TYPES[t], met = ty.level <= Math.max(1, SAVE.journalSeen), y = Y(166) + k * (ch + 8 * u);
    rrect(c, x0, y, cw, ch, 8 * u);
    c.fillStyle = met ? lin(c, 0, y, 0, y + ch, ['rgba(40,50,52,0.92)', 'rgba(20,26,28,0.92)']) : 'rgba(12,16,18,0.75)'; c.fill();
    c.strokeStyle = met ? 'rgba(127,240,220,0.35)' : 'rgba(127,240,220,0.1)'; c.lineWidth = u; c.stroke();
    if (met) {
      if (t === 'shoggoth') drawShoggoth(c, x0 + 46 * u, y + ch / 2, 70 * u, 44 * u, false, 1, S.now + k);
      else drawHorror(c, t, x0 + 46 * u, y + ch / 2, 58 * u, false, 1, S.now + k);
      c.textAlign = 'left'; c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 1.5 * u); c.fillStyle = PAL.bone;
      T(c, ty.name.toUpperCase(), x0 + 90 * u, y + 26 * u); spaced(c, '', 0);
      c.font = `italic ${13 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.85);
      wrapLines(c, ty.rule, cw - 100 * u).slice(0, 3).forEach((ln, j) => T(c, ln, x0 + 90 * u, y + 44 * u + j * 15 * u));
      c.textAlign = 'right'; c.font = `700 ${10 * u}px ${F_CARVE}`; spaced(c, '', 1.5 * u); c.fillStyle = rgba(PAL.rune, 0.8);
      T(c, t === 'deepone' ? 'HOW TO PLAY ›' : 'LESSON ›', x0 + cw - 12 * u, y + ch - 10 * u); spaced(c, '', 0);
      S.buttons.push({ id: 'h_' + t, r: [x0, y, cw, ch], fn: () => { if (t === 'deepone') { startTutorial(); horrorCry('deepone', 0.7); } else startLesson(t, () => {}); } });
    } else {
      c.globalAlpha = 0.35; drawWard(c, x0 + 46 * u, y + ch / 2, 22 * u, PAL.runeDeep, 0, 1.4 * u); c.globalAlpha = 1;
      c.textAlign = 'left'; c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = 'rgba(207,230,224,0.3)';
      T(c, '? ? ?', x0 + 90 * u, y + 40 * u); spaced(c, '', 0);
      c.font = `italic ${13 * u}px ${F_JOURNAL}`; T(c, 'You will meet it on level ' + ROMAN[ty.level] + '.', x0 + 90 * u, y + 62 * u);
    }
  });
}

function drawJournalEndings(c, u, cx, t) {
  c.textAlign = 'center'; c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  wrapText(c, 'There are four endings. What you let loose decides which one you see.', cx, Y(150), 300 * u, 20 * u);
  c.font = `700 ${12 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = PAL.rune;
  T(c, `${SAVE.endingsSeen.length} OF ${ENDINGS.length} SEEN`, cx, Y(200)); spaced(c, '', 0);
  const tw = 150 * u, th = 200 * u, gap = 12 * u;
  ENDINGS.forEach((e, k) => {
    const x = cx + (k % 2 ? gap / 2 : -gap / 2 - tw), y = Y(220) + Math.floor(k / 2) * (th + gap), seen = SAVE.endingsSeen.includes(e.id);
    // a stone tablet; once seen, it is broken open and glowing
    c.save();
    c.beginPath(); c.moveTo(x + 10 * u, y); c.lineTo(x + tw - 10 * u, y); c.quadraticCurveTo(x + tw, y, x + tw, y + 14 * u); c.lineTo(x + tw, y + th); c.lineTo(x, y + th); c.lineTo(x, y + 14 * u); c.quadraticCurveTo(x, y, x + 10 * u, y); c.closePath();
    c.fillStyle = lin(c, x, y, x + tw, y + th, seen ? ['#4a5a5e', '#283236', '#141a1d'] : ['#2e3438', '#1a1e21', '#0c0f11']); c.fill();
    c.strokeStyle = seen ? 'rgba(127,240,220,0.6)' : 'rgba(0,0,0,0.8)'; c.lineWidth = 1.5 * u; c.stroke();
    c.clip();
    if (seen) {
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = radial(c, x + tw / 2, y + th * 0.4, 0, tw * 0.8, [rgba(PAL.rune, 0.25 + 0.1 * Math.sin(S.now * 2 + k)), 'rgba(0,0,0,0)']); c.fillRect(x, y, tw, th);
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = rgba(PAL.rune, 0.7); c.lineWidth = 1.5 * u; // the crack it broke along
      c.beginPath(); c.moveTo(x + tw * 0.55, y); c.lineTo(x + tw * 0.45, y + th * 0.3); c.lineTo(x + tw * 0.6, y + th * 0.55); c.lineTo(x + tw * 0.4, y + th); c.stroke();
    } else {
      c.strokeStyle = '#3e3834'; c.lineWidth = 3 * u; c.setLineDash([6 * u, 3 * u]); // chains
      c.beginPath(); c.moveTo(x, y + th * 0.2); c.lineTo(x + tw, y + th * 0.8); c.moveTo(x, y + th * 0.8); c.lineTo(x + tw, y + th * 0.2); c.stroke(); c.setLineDash([]);
    }
    c.restore();
    c.textAlign = 'center';
    carvedTitle(c, e.roman, x + tw / 2, y + 62 * u, 34 * u, F_CARVE);
    c.font = `700 ${13 * u}px ${F_CARVE}`; c.fillStyle = seen ? PAL.bone : 'rgba(207,230,224,0.35)';
    if (seen) wrapLines(c, e.name.toUpperCase(), tw - 16 * u).forEach((ln, j) => T(c, ln, x + tw / 2, y + 104 * u + j * 18 * u));
    else T(c, '? ? ?', x + tw / 2, y + 108 * u);
    c.font = `italic ${12.5 * u}px ${F_JOURNAL}`; c.fillStyle = seen ? rgba(PAL.rune, 0.85) : 'rgba(207,230,224,0.35)';
    T(c, seen ? 'tap to replay' : 'not yet seen', x + tw / 2, y + th - 18 * u);
    if (seen) S.buttons.push({ id: 'end_' + e.id, r: [x, y, tw, th], fn: () => replayStory(e.lines.map(text => ({ scene: e.scene, text })), { roman: e.roman, name: e.name }, 'endings') });
  });
}

// ================================================================== FREE MODE setup
function openFreeSetup() {
  clearScreenFx(); S.screen = 'freesetup'; S.overlay = null; S.run = null;
  S.free = Object.assign(FREE_DEFAULT(), SAVE.freeLast || {});
  S.free.types = S.free.types.filter(freeTypeOpen);
  if (S.free.backdrop !== 'match' && !freePlaceOpen(S.free.backdrop)) S.free.backdrop = 'match';
  sfx('whoosh', 0.4);
}
const SEAL_OPTS = [['plus1', 'one spare'], ['exact', 'exact'], ['minus1', 'one short']];
const PLACE_OPTS = ['match', 'beach', 'water', 'sky', 'space', 'void'];
function freeStep(key, d) {
  const f = S.free;
  if (key === 'w') f.w = clamp(f.w + d, 5, 20);
  else if (key === 'h') f.h = clamp(f.h + d, 5, 20);
  else if (key === 'preset') { const k = FREE_PRESETS.findIndex(p => p.id === f.preset); const nk = (k + d + FREE_PRESETS.length) % FREE_PRESETS.length; if (FREE_PRESETS[nk].id === 'custom') f.horrors = freeHorrors(f); f.preset = FREE_PRESETS[nk].id; }
  else if (key === 'horrors') { f.horrors = clamp(freeHorrors(f) + d, 1, freeMaxHorrors(f)); f.preset = 'custom'; }
  else if (key === 'sanity') f.sanity = clamp(f.sanity + d, 1, 5);
  else if (key === 'seals') { const k = SEAL_OPTS.findIndex(o => o[0] === f.seals); f.seals = SEAL_OPTS[clamp(k + d, 0, 2)][0]; }
  else if (key === 'place') { const opts = PLACE_OPTS.filter(o => o === 'match' || freePlaceOpen(o)), k = opts.indexOf(f.backdrop); f.backdrop = opts[(k + d + opts.length) % opts.length]; }
  else if (key === 'noguess') f.noGuess = !f.noGuess;
  if (f.preset === 'custom') f.horrors = clamp(f.horrors, 1, freeMaxHorrors(f));
  sfx('click', 0.7); buzz(6);
}
function toggleFreeType(t) {
  const f = S.free;
  if (!freeTypeOpen(t)) { sfx('nope', 0.7); popup('NOT YET MET · LEVEL ' + ROMAN[HORROR_TYPES[t].level], L.W / 2, Y(570), '#ffb0a0', 13 * L.u, 1.4); return; }
  if (t === 'deepone') { popup('DEEP ONES ARE ALWAYS HERE', L.W / 2, Y(520), PAL.mist, 13 * L.u, 1.2); return; }
  f.types = f.types.includes(t) ? f.types.filter(x => x !== t) : [...f.types, t];
  sfx('click', 0.7);
}
function drawFreeSetup(c) {
  const u = L.u, cx = L.W / 2, f = S.free;
  veil(c, 0.76);
  c.textAlign = 'center';
  carvedTitle(c, 'FREE MODE', cx - 10 * u, Y(62), 29 * u);
  c.font = `italic ${13.5 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  T(c, 'Nothing here touches the campaign.', cx, Y(86));
  button(c, 'fclose', [L.W - 58 * u, Y(14), 44 * u, 44 * u], '✕', 18 * u, {}, toTitle);
  const preset = FREE_PRESETS.find(p => p.id === f.preset);
  const rows = [
    ['w', 'WIDTH', String(f.w)], ['h', 'HEIGHT', String(f.h)],
    ['preset', 'DIFFICULTY', preset.name + (preset.density ? ` ${Math.round(preset.density * 100)}%` : '')],
    ['horrors', 'HORRORS', String(freeHorrors(f))], ['sanity', 'SANITY', String(f.sanity)],
    ['seals', 'SEALS', SEAL_OPTS.find(o => o[0] === f.seals)[1]],
    ['place', 'PLACE', f.backdrop === 'match' ? 'match difficulty' : BACKDROPS[f.backdrop].name.toLowerCase()],
    ['noguess', 'NO GUESSING', f.noGuess ? 'on' : 'off'],
  ];
  const lx = 24 * u, sw = 196 * u, sx = L.W - 20 * u - sw;
  rows.forEach(([key, label, val], k) => {
    const y = Y(104 + k * 44);
    c.textAlign = 'left'; c.font = `700 ${12.5 * u}px ${F_CARVE}`; spaced(c, '', 2 * u); c.fillStyle = PAL.mist;
    T(c, label, lx, y + 25 * u); spaced(c, '', 0);
    rrect(c, sx, y + 4 * u, sw, 34 * u, 6 * u); c.fillStyle = 'rgba(8,14,18,0.85)'; c.fill();
    c.strokeStyle = 'rgba(127,240,220,0.3)'; c.lineWidth = u; c.stroke();
    c.textAlign = 'center'; c.font = `${15 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
    T(c, val, sx + sw / 2, y + 26 * u);
    if (key === 'noguess') { S.buttons.push({ id: 'f_noguess', r: [sx, y + 4 * u, sw, 34 * u], fn: () => freeStep('noguess', 1) }); return; }
    c.font = `700 ${20 * u}px ${F_CARVE}`; c.fillStyle = PAL.rune;
    T(c, '‹', sx + 18 * u, y + 28 * u); T(c, '›', sx + sw - 18 * u, y + 28 * u);
    S.buttons.push({ id: 'f_' + key + '_dn', r: [sx, y + 4 * u, 44 * u, 34 * u], fn: () => freeStep(key, -1) });
    S.buttons.push({ id: 'f_' + key + '_up', r: [sx + sw - 44 * u, y + 4 * u, 44 * u, 34 * u], fn: () => freeStep(key, 1) });
  });
  // which horrors are in play
  c.textAlign = 'center'; c.font = `700 ${12 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = PAL.mist;
  T(c, 'HORRORS IN PLAY', cx, Y(470)); spaced(c, '', 0);
  const bw2 = 62 * u, gx0 = cx - bw2 * 2.5;
  TYPE_IDS.forEach((t, k) => {
    const met = freeTypeOpen(t), on = met && f.types.includes(t), x = gx0 + k * bw2, y = Y(480);
    rrect(c, x + 3 * u, y, bw2 - 6 * u, 70 * u, 8 * u);
    c.fillStyle = on ? 'rgba(40,60,60,0.9)' : 'rgba(8,12,14,0.8)'; c.fill();
    c.strokeStyle = on ? rgba(PAL.rune, 0.85) : 'rgba(127,240,220,0.15)'; c.lineWidth = 1.3 * u; c.stroke();
    c.globalAlpha = on ? 1 : 0.35;
    if (t === 'shoggoth') drawShoggoth(c, x + bw2 / 2, y + 28 * u, 44 * u, 26 * u, false, 0.8, S.now + k);
    else drawHorror(c, t, x + bw2 / 2, y + 28 * u, 34 * u, false, 0.8, S.now + k);
    c.font = `700 ${8.5 * u}px ${F_CARVE}`; c.fillStyle = PAL.bone;
    T(c, { deepone: 'DEEP ONE', goo: 'OLD ONE', shoggoth: 'SHOGGOTH', angles: 'ANGLES', herald: 'HERALD' }[t], x + bw2 / 2, y + 62 * u);
    c.globalAlpha = 1;
    if (!met) { // a horror not met yet: a sealed slot
      c.fillStyle = 'rgba(4,6,8,0.75)'; rrect(c, x + 3 * u, y, bw2 - 6 * u, 70 * u, 8 * u); c.fill();
      drawWard(c, x + bw2 / 2, y + 28 * u, 12 * u, 'rgba(255,120,100,0.5)', 0, 1.2 * u);
      c.font = `700 ${8.5 * u}px ${F_CARVE}`; c.fillStyle = 'rgba(207,230,224,0.4)'; T(c, 'LEVEL ' + ROMAN[HORROR_TYPES[t].level], x + bw2 / 2, y + 62 * u);
    }
    S.buttons.push({ id: 'ft_' + t, r: [x, y, bw2, 70 * u], fn: () => toggleFreeType(t) });
  });
  // the summary and BEGIN
  c.font = `italic ${16 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone; c.textAlign = 'center';
  T(c, freeSummary(f), cx, Y(580));
  button(c, 'fbegin', [cx - 125 * u, Y(600), 250 * u, 58 * u], 'BEGIN', 24 * u, { hot: true, sub: BACKDROPS[freeBackdrop(f)].name.toLowerCase() + (f.noGuess ? ' · no guessing' : '') }, () => startFree(f));
}
function startFree(f) {
  SAVE.freeLast = JSON.parse(JSON.stringify(f)); saveNow();
  S.free = f;
  if (f.noGuess) { // finding a fair board can take a moment: say so, then work
    clearScreenFx(); S.screen = 'summon'; S.overlay = null; S.run = null; S.summonAt = S.now;
    later(0.12, () => startLevel(0, freeLevel(f)));
  } else startLevel(0, freeLevel(f));
}
function drawSummon(c) {
  const u = L.u, cx = L.W / 2;
  veil(c, 0.8);
  drawWard(c, cx, Y(300), 90 * u, PAL.rune, 24 * u, 3 * u, S.now * 2);
  c.textAlign = 'center'; c.font = `700 ${15 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.mist;
  T(c, 'SUMMONING A FAIR BOARD', cx, Y(440)); spaced(c, '', 0);
  c.font = `italic ${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  T(c, 'one that can be solved without guessing', cx, Y(466));
}

// ================================================================== UNLOCKED! (new things for Free Mode)
/** Everything Free Mode currently offers, as keys: 'mode', 'type:goo', 'place:water'... */
/** Picks the track and how many layers play, from where you are and how you're doing. */
function musicUpdate() {
  if (!AUDIO.ctx) return;
  let id, level = 2;
  const unlockKey = S.overlay === 'unlock' && S.unlockQueue && S.unlockQueue[S.unlockIdx];
  if (unlockKey && unlockKey.startsWith('track:') && S.now - S.overlayAt > UNLOCK_SNAP) { id = unlockKey.slice(6); level = 4; } // a new track plays on its card
  else if (S.screen === 'musicroom') { id = S.mroom.playing || trackFor('beach'); level = 4; }
  else if (S.screen === 'play' && S.run) {
    const place = S.run.lv.backdrop;
    id = trackFor(place); level = PLACE_LEVEL[place] || 2;
    if (S.run.sanity <= 1 || S.lostAt > 0) level = Math.min(4, level + 1); // madness thickens the music
  } else if (S.screen === 'recap' || (S.screen === 'story' && S.story && S.story.title)) { id = trackUnlocked('unsealed') ? 'unsealed' : trackFor('void'); level = 4; }
  else id = trackFor('beach');
  musicPlay(id, level);
}

function freeUnlocks() {
  if (!freeOpen()) return [];
  return ['mode', ...TYPE_IDS.filter(t => t !== 'deepone' && freeTypeOpen(t)).map(t => 'type:' + t),
    ...['water', 'sky', 'space', 'void'].filter(freePlaceOpen).map(p => 'place:' + p)];
}
/** Leaving a win screen: show any unlock cards first, then carry on. */
function afterUnlocks(then) {
  if (!S.unlockQueue || !S.unlockQueue.length) { then(); return; }
  S.afterUnlock = then; S.unlockIdx = 0; startUnlockCard();
}
function startUnlockCard() {
  openOverlay('unlock'); S.unlockSnapped = false;
  sfx('drum', 0.6, 0.7); buzz(30);
}
function updateUnlock() { // the chains break
  if (S.overlay !== 'unlock' || S.unlockSnapped || S.now - S.overlayAt < UNLOCK_SNAP) return;
  S.unlockSnapped = true;
  const cx = L.W / 2, cy = Y(270);
  sfx('unlock', 1); buzz([40, 30, 80, 30, 160]);
  { const inf = unlockInfo(S.unlockQueue[S.unlockIdx]); if (inf && inf.type) later(0.35, () => horrorCry(inf.type, 0.8)); }
  flashIt(0.9, '#fff4d0'); FX.shake = 1;
  burst(cx, cy, 40, ['#8a9498', '#5a6468', '#c8d0cc'], 320, 3, 500, 1.2, 'dust');
  burst(cx, cy, 50, ['#ffe0a0', '#ffffff', PAL.rune, '#ffb040'], 260, 2.2, -40, 1.8);
}
function unlockTap() {
  if (S.now - S.overlayAt < 1.1) { S.overlayAt = S.now - 1.1; return; } // hurry the reveal along
  S.unlockIdx++;
  if (S.unlockIdx < S.unlockQueue.length) { startUnlockCard(); return; }
  S.unlockQueue = []; S.overlay = null; const then = S.afterUnlock; S.afterUnlock = null; then();
}
const UNLOCK_SNAP = 0.75;
function unlockInfo(key) {
  if (key === 'mode') return { kicker: 'A DOOR OPENS', name: 'FREE MODE', line: 'Build your own boards: any size, any difficulty, any horrors you have met. Find it on the title screen.' };
  const [kind, id] = key.split(':');
  if (kind === 'type') return { kicker: 'NEW IN FREE MODE', name: HORROR_TYPES[id].name.toUpperCase(), line: 'This horror can now walk your Free Mode boards.', type: id };
  if (kind === 'track') { const sg = songById(id); return { kicker: 'NEW MUSIC', name: sg.title.toUpperCase(), line: sg.style + '. Choose it any time in Settings, Music Room.', track: id }; }
  return { kicker: 'NEW IN FREE MODE', name: BACKDROPS[id].name, line: 'You can now play Free Mode in this place.', place: id };
}
function drawUnlock(c) {
  const u = L.u, cx = L.W / 2, cy = Y(270), t = S.now - S.overlayAt, key = S.unlockQueue[S.unlockIdx], info = unlockInfo(key);
  const snapped = t >= UNLOCK_SNAP;
  veil(c, 0.9);
  // rays of gold and rune light, turning
  if (snapped) {
    const k = ease((t - UNLOCK_SNAP) * 2);
    c.save(); c.translate(cx, cy); c.rotate(S.now * 0.25); c.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 16; r++) { c.rotate(TAU / 16); c.fillStyle = r % 2 ? `rgba(255,200,110,${0.09 * k})` : `rgba(127,240,220,${0.07 * k})`; c.beginPath(); c.moveTo(0, 0); c.lineTo(-30 * u, -420 * u); c.lineTo(30 * u, -420 * u); c.fill(); }
    c.restore(); c.globalCompositeOperation = 'source-over';
    c.fillStyle = radial(c, cx, cy, 0, 180 * u, [`rgba(255,220,150,${0.35 * k})`, 'rgba(0,0,0,0)']); c.fillRect(0, 0, L.W, L.H);
    drawMotes(c, 3);
  }
  if (!snapped) { // a chained tablet, straining
    const shake = (t / UNLOCK_SNAP) * 6 * u, jx = rand(-shake, shake), jy = rand(-shake, shake);
    c.save(); c.translate(cx + jx, cy + jy);
    rrect(c, -85 * u, -110 * u, 170 * u, 220 * u, 16 * u);
    c.fillStyle = lin(c, 0, -110 * u, 0, 110 * u, ['#4a5458', '#262e32', '#12171a']); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 2 * u; c.stroke();
    c.globalAlpha = 0.5 + 0.5 * (t / UNLOCK_SNAP); drawWard(c, 0, 0, 50 * u, '#ffd080', 20 * u * (t / UNLOCK_SNAP), 2.5 * u, t * 2); c.globalAlpha = 1;
    c.strokeStyle = '#5a524c'; c.lineWidth = 7 * u; c.setLineDash([12 * u, 6 * u]);
    c.beginPath(); c.moveTo(-130 * u, -90 * u); c.lineTo(130 * u, 90 * u); c.moveTo(-130 * u, 90 * u); c.lineTo(130 * u, -90 * u); c.stroke(); c.setLineDash([]);
    c.restore();
    for (let k = 0; k < 4; k++) { // cracks of light spreading through it
      if (t < k * 0.15) continue;
      c.strokeStyle = 'rgba(255,230,170,0.9)'; c.lineWidth = 2 * u;
      const a = k * 1.7 + 0.4; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 60 * u, cy + Math.sin(a) * 80 * u); c.lineTo(cx + Math.cos(a + 0.4) * 90 * u, cy + Math.sin(a + 0.4) * 100 * u); c.stroke();
    }
  } else {
    // what was behind the seal rises into the light
    const k = ease((t - UNLOCK_SNAP) * 1.8), bob = Math.sin(S.now * 2) * 4 * u, y = cy + (1 - k) * 40 * u + bob;
    c.globalAlpha = k;
    if (info.type) drawScratchName(c, info.type, cx, y - 6 * u, 330 * u, 0.9);
    if (info.type === 'shoggoth') drawShoggoth(c, cx, y, 250 * u, 150 * u, false, 1.3, S.now);
    else if (info.type) drawHorror(c, info.type, cx, y, 200 * u, false, 1.3, S.now);
    else if (info.track) { // a dark record turning, its label a ward, notes rising off it
      const R = 95 * u;
      c.save(); c.translate(cx, y); c.rotate(S.now * 1.4);
      c.fillStyle = radial(c, 0, 0, R * 0.2, R, ['#1a1a20', '#0a0a0e', '#020203']); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = u;
      for (let g = 0.42; g < 0.97; g += 0.06) { c.beginPath(); c.arc(0, 0, R * g, 0, TAU); c.stroke(); }
      c.fillStyle = radial(c, 0, 0, 0, R * 0.36, ['#ffe0a0', '#b07010']); c.beginPath(); c.arc(0, 0, R * 0.34, 0, TAU); c.fill();
      drawWard(c, 0, 0, R * 0.26, '#3a1a04', 0, 2 * u);
      c.restore();
      c.strokeStyle = '#e8c070'; c.lineWidth = 3 * u; c.shadowColor = '#ffb040'; c.shadowBlur = 14 * u; c.beginPath(); c.arc(cx, y, R + 4 * u, 0, TAU); c.stroke(); c.shadowBlur = 0;
      c.font = `${26 * u}px ${F_CARVE}`; c.textAlign = 'center';
      for (let q = 0; q < 6; q++) {
        const ph = (S.now * 0.35 + q / 6) % 1, nx = cx + Math.sin(q * 2.1 + S.now) * (R + 30 * u), ny = y + R - ph * (R * 2.6);
        c.globalAlpha = k * Math.sin(ph * Math.PI); c.fillStyle = q % 2 ? '#ffe0a0' : PAL.rune; c.fillText(q % 2 ? '♪' : '♫', nx, ny);
      }
      c.globalAlpha = k;
    }
    else if (info.place) { // a window onto the place, in a gold frame
      const w = 250 * u, h = 170 * u, bg = backdrop(info.place);
      c.save(); rrect(c, cx - w / 2, y - h / 2, w, h, 12 * u); c.clip();
      c.drawImage(bg, bg.width * 0.1, bg.height * 0.05, bg.width * 0.8, bg.height * 0.55, cx - w / 2, y - h / 2, w, h);
      c.restore();
      rrect(c, cx - w / 2, y - h / 2, w, h, 12 * u); c.strokeStyle = '#e8c070'; c.lineWidth = 4 * u; c.shadowColor = '#ffb040'; c.shadowBlur = 16 * u; c.stroke(); c.shadowBlur = 0;
    } else { // Free Mode: the stone door swings open, light pouring out
      const open = ease((t - UNLOCK_SNAP) * 1.2), dw = 70 * u, dh = 180 * u;
      c.fillStyle = radial(c, cx, y, 0, 120 * u, ['#fff4d0', '#ffd080', 'rgba(255,180,80,0)']); c.fillRect(cx - dw, y - dh / 2, dw * 2, dh);
      for (const sd of [-1, 1]) { // two stone halves sliding apart, evenly
        const wd = dw * (1 - open * 0.6), x0 = sd < 0 ? cx - open * dw * 0.9 - wd : cx + open * dw * 0.9;
        c.fillStyle = lin(c, 0, y - dh / 2, 0, y + dh / 2, ['#56666c', '#2c383c']);
        c.fillRect(x0, y - dh / 2, wd, dh);
      }
      c.strokeStyle = '#e8c070'; c.lineWidth = 4 * u; c.strokeRect(cx - dw - 6 * u, y - dh / 2 - 6 * u, dw * 2 + 12 * u, dh + 12 * u);
    }
    c.globalAlpha = 1;
  }
  // the words: UNLOCKED punches in, gold
  const tk = clamp((t - UNLOCK_SNAP) / 0.25, 0, 1);
  if (tk > 0) {
    const sc = 2.2 - 1.2 * ease(tk);
    c.save(); c.translate(cx, Y(470)); c.scale(sc, sc); c.globalAlpha = tk;
    c.textAlign = 'center'; c.font = `700 ${46 * u}px ${F_TITLE}`;
    c.lineJoin = 'round'; c.lineWidth = 8 * u; c.strokeStyle = '#1a0e04'; c.strokeText('UNLOCKED', 0, 0);
    c.fillStyle = lin(c, 0, -40 * u, 0, 0, ['#fff4c8', '#ffd070', '#b07010']); c.shadowColor = '#ffb040'; c.shadowBlur = 24 * u; c.fillText('UNLOCKED', 0, 0); c.shadowBlur = 0;
    c.restore(); c.globalAlpha = 1;
    const a2 = ease((t - UNLOCK_SNAP - 0.3) * 2.5);
    c.globalAlpha = a2; c.textAlign = 'center';
    c.font = `700 ${12 * u}px ${F_CARVE}`; spaced(c, '', 5 * u); c.fillStyle = rgba(PAL.rune, 0.9); T(c, info.kicker, cx, Y(500)); spaced(c, '', 0);
    carvedTitle(c, info.name, cx, Y(542), (info.name.length > 14 ? 24 : 32) * u, F_CARVE);
    c.font = `italic ${16 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
    wrapText(c, info.line, cx, Y(578), 300 * u, 21 * u);
    c.globalAlpha = a2 * (0.5 + 0.5 * Math.sin(S.now * 3));
    c.font = `600 ${12 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.mist;
    T(c, S.unlockQueue.length > 1 ? `TAP TO CONTINUE · ${S.unlockIdx + 1} OF ${S.unlockQueue.length}` : 'TAP TO CONTINUE', cx, Y(680)); spaced(c, '', 0);
    c.globalAlpha = 1;
  }
  S.buttons.push({ id: 'unlock', r: [0, 0, L.W, L.H], fn: unlockTap });
}

// ================================================================== THE MUSIC ROOM
function openMusicRoom() { clearScreenFx(); S.screen = 'musicroom'; S.overlay = null; S.run = null; S.mroom = { playing: null, t0: S.now }; sfx('whoosh', 0.4); }
function chooseTrack(id) {
  SAVE.track = id; saveNow();
  S.mroom.playing = id === 'auto' ? null : id;
  sfx('click'); buzz(10);
}
function drawMusicRoom(c) {
  const u = L.u, cx = L.W / 2;
  veil(c, 0.8);
  c.textAlign = 'center'; carvedTitle(c, 'MUSIC ROOM', cx - 12 * u, Y(62), 28 * u);
  c.font = `italic ${13.5 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  T(c, 'Tap a track to play it everywhere.', cx, Y(86));
  button(c, 'mclose', [L.W - 58 * u, Y(14), 44 * u, 44 * u], '✕', 18 * u, {}, toTitle);
  const rows = [{ id: 'auto', title: 'Match the place', style: 'each place plays its own track' }, ...SONGS];
  const rw = Math.min(L.W - 28 * u, 336 * u), x0 = cx - rw / 2, rh = 54 * u;
  rows.forEach((r, k) => {
    const y = Y(100) + k * (rh + 4 * u), song = r.id !== 'auto' ? r : null, open = !song || trackUnlocked(r.id), chosen = (SAVE.track || 'auto') === r.id;
    rrect(c, x0, y, rw, rh, 8 * u);
    c.fillStyle = chosen ? lin(c, 0, y, 0, y + rh, ['rgba(70,60,30,0.95)', 'rgba(36,30,16,0.95)']) : open ? 'rgba(20,28,30,0.9)' : 'rgba(8,10,12,0.75)'; c.fill();
    c.strokeStyle = chosen ? '#e8c070' : open ? 'rgba(127,240,220,0.3)' : 'rgba(127,240,220,0.08)'; c.lineWidth = (chosen ? 2 : 1) * u; c.stroke();
    // a little record, turning when this is what plays
    const rx = x0 + 28 * u, ry = y + rh / 2, spin = chosen || (MUSIC.songId === r.id && S.mroom.playing === r.id);
    c.save(); c.translate(rx, ry); if (spin) c.rotate(S.now * 2);
    c.fillStyle = open ? '#0a0a0e' : '#060608'; c.beginPath(); c.arc(0, 0, 18 * u, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = u; for (const g of [8, 12, 15]) { c.beginPath(); c.arc(0, 0, g * u, 0, TAU); c.stroke(); }
    c.fillStyle = !open ? '#2a2a2a' : chosen ? '#e8c070' : PAL.runeDeep; c.beginPath(); c.arc(0, 0, 6 * u, 0, TAU); c.fill();
    c.fillStyle = '#000'; c.fillRect(-1.5 * u, -6 * u, 3 * u, 3 * u);
    c.restore();
    c.textAlign = 'left';
    c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 1.5 * u); c.fillStyle = open ? (chosen ? '#fff0c8' : PAL.bone) : 'rgba(207,230,224,0.3)';
    T(c, open ? r.title.toUpperCase() : '? ? ?', x0 + 56 * u, y + 23 * u); spaced(c, '', 0);
    c.font = `italic ${12.5 * u}px ${F_JOURNAL}`; c.fillStyle = open ? rgba(PAL.mist, 0.75) : 'rgba(255,170,150,0.55)';
    const how = song && !open ? 'Locked · ' + trackHow(song) + (song.unlock.freeWins ? ` (${Math.min(SAVE.freeWins || 0, song.unlock.freeWins)} of ${song.unlock.freeWins})` : '') : r.style;
    T(c, how, x0 + 56 * u, y + 41 * u);
    if (chosen) { c.textAlign = 'right'; c.font = `700 ${10 * u}px ${F_CARVE}`; spaced(c, '', 1.5 * u); c.fillStyle = '#e8c070'; T(c, 'PLAYING', x0 + rw - 12 * u, y + 23 * u); spaced(c, '', 0); }
    if (open) S.buttons.push({ id: 'trk_' + r.id, r: [x0, y, rw, rh], fn: () => chooseTrack(r.id) });
  });
}

function newCampaign() {
  if (hasProgress()) { openOverlay('confirm'); return; }
  resetCampaign(); startStory();
}

// ================================================================== update
function update(dt) {
  S.now += dt;
  for (let k = LATER.length - 1; k >= 0; k--) if (LATER[k].t <= S.now) LATER.splice(k, 1)[0].fn();
  updateWake();
  updateFx(dt);
  for (const f of FOG) f.x += f.v * dt;
  while (S.chimes.length && S.chimes[0].t <= S.now) { const ch = S.chimes.shift(); sfx('rune', ch.g, ch.rate); }
  if (S.screen === 'story') updateStory(dt);
  if (S.screen === 'recap') updateRecap();
  updateUnlock();
  musicUpdate();
  if (S.screen === 'play' && S.run && S.run.lv.practice && !busy() && !S.hint && S.now - (S.lastAct || 0) > CFG.hintAfter) S.hint = findHint(S.run.board);
  if (S.screen === 'play' && TILES && Math.abs(TILES.size - Math.round(L.ce)) > 1 && S.now - (S.zoomAt || 0) > 0.2 && !S.pinch) {
    const sz = Math.round(L.ce); TILES = makeTiles(sz); TILES.size = sz;
  }
  if (S.screen !== 'play') return;
  const run = S.run;
  if (S.overlay === 'count') { // 3 · 2 · 1 · then the stone opens
    const beat = Math.floor((S.now - S.overlayAt) / COUNT_BEAT);
    if (beat !== S.countBeat) {
      S.countBeat = beat;
      if (beat < 3) { sfx('drum', 0.9, 1 + beat * 0.12); buzz(25); FX.shake = Math.max(FX.shake, 0.25); }
      else { startPlay(); FX.flash = 0.35; FX.flashColor = PAL.rune; }
    }
  }
  // dust as tiles open
  for (let i = 0; i < run.board.n; i++) {
    const t = S.openAt[i];
    if (t > 0 && t <= S.now && t > S.now - dt) {
      const p = cellXY(i);
      burst(p.x + L.ce / 2, p.y + L.ce / 2, 5, ['#6a7478', '#4a5458'], 60, 1.6, 240, 0.45, 'dust');
      if (run.board.clue[i] > 0) burst(p.x + L.ce / 2, p.y + L.ce / 2, 3, [RUNE_COL[run.board.clue[i]]], 30, 1.2, -30, 0.7);
    }
  }
  if (S.rel && S.now - S.rel.t0 >= S.rel.tEnd) {
    const relCell = S.rel.cell;
    S.rel = null; S.redTint = 1;
    droneLevel(run.sanity <= 1 ? 0.16 : 0.11, 2);
    if (run.result === 'lost') startLost();
    else if (run.result === 'won') startWin(relCell, 0.1);
  }
  S.redTint = Math.max(0, S.redTint - dt * 0.45);
  if (S.lostFill && S.overlay === 'lost') { // the maggots spread evenly until they cover the screen
    const f = S.lostFill, p = clamp((S.now - S.lostAt - LOST.fill) / (LOST.fillEnd - LOST.fill), 0, 1);
    const want = Math.round(f.spots.length * (p * p * (3 - 2 * p)));
    for (; f.done < want; f.done++) {
      const [x, y] = f.spots[f.done];
      MAGGOTS.push({ x, y, a: Math.random() * TAU, v: rand(0, 4), sz: rand(0.95, 1.45), ph: Math.random() * 8, t: 0, life: 1e9, fall: -1 });
    }
  }
  updateMaggots(dt);
  if (S.winAt > 0 && S.now >= S.winAt && !S.winShown) { S.winShown = true; beginWinShow(); }
  if (S.winAt > 0 && S.now >= S.winAt + 1.6 && !S.wonOpened) { S.wonOpened = true; openOverlay('won'); sfx('whoosh', 0.5); }
  if (S.winAt > 0 && S.now >= S.winAt) {
    if (Math.random() < dt * 30) burst(rand(0, L.W), rand(L.by, L.by + L.ih), 1, [PAL.rune, '#ffffff', '#8cf08a'], 30, 1.5, -60, 1.6);
  }
}

// ================================================================== draw
function draw() {
  S.buttons = [];
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const bgId = currentBackdrop();
  BG = backdrop(bgId);
  c.drawImage(BG, 0, 0);
  drawAmbient(c, bgId);
  if (S.screen === 'title') drawTitle(c);
  else if (S.screen === 'story') drawStory(c);
  else if (S.screen === 'recap') drawRecap(c);
  else if (S.screen === 'tutorial') drawTutorial(c);
  else if (S.screen === 'journal') drawJournal(c);
  else if (S.screen === 'freesetup') drawFreeSetup(c);
  else if (S.screen === 'summon') drawSummon(c);
  else if (S.screen === 'musicroom') drawMusicRoom(c);
  else drawPlay(c);
  drawParticles(c);
  drawPopups(c);
  if (FX.flash > 0) { c.fillStyle = rgba(FX.flashColor, FX.flash * 0.45); c.fillRect(0, 0, L.W, L.H); }
  drawWake(c);
}

// ---------------------------------------------------------------- title
function drawTitle(c) {
  const u = L.u, W = L.W, cx = W / 2;
  drawMotes(c);
  // the ward behind the title, slowly turning
  const pulse = 0.5 + 0.5 * Math.sin(S.now * 1.3);
  c.globalAlpha = 0.16 + 0.07 * pulse;
  drawWard(c, cx, Y(205), 150 * u, PAL.runeDeep, 10 * u, 2.5 * u, S.now * 0.05);
  c.globalAlpha = 1;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.globalAlpha = 1;
  halo(c, cx, Y(212), 190 * u, 82 * u, 0.7);
  carvedTitle(c, 'ELDRITCH', cx, Y(196), 44 * u);
  carvedTitle(c, 'SWEEPER', cx, Y(252), 44 * u);
  c.font = `italic ${16 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.8);
  T(c, 'Find what hides beneath. Seal it away.', cx, Y(388));
  T(c, 'Do not look too long.', cx, Y(410));

  const bw = 250 * u, bx = cx - bw / 2;
  let y = 452;
  if (SAVE.complete) {
    c.font = `700 ${13 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.rune; c.textAlign = 'center';
    T(c, 'THE CAMPAIGN IS OVER', cx, Y(y - 2)); spaced(c, '', 0);
    c.font = `italic ${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.75);
    T(c, `Endings seen: ${SAVE.endingsSeen.length} of ${ENDINGS.length}`, cx, Y(y + 20));
    button(c, 'new', [bx, Y(y + 40), bw, 58 * u], 'NEW CAMPAIGN', 20 * u, { hot: true, sub: 'break the seals and begin again' }, newCampaign);
    y += 104;
  } else if (hasProgress()) {
    const lvl = clamp(SAVE.level, 1, LEVELS.length), ready = lvl <= CFG.playableLevels;
    if (ready) button(c, 'continue', [bx, Y(y), bw, 58 * u], 'CONTINUE', 22 * u, { hot: true, sub: 'LEVEL ' + ROMAN[lvl] + ' · ' + BACKDROPS[LEVELS[lvl - 1].backdrop].name }, continueCampaign);
    else button(c, 'continue', [bx, Y(y), bw, 58 * u], 'THE DEEP AWAITS', 18 * u, { enabled: false, sub: 'the next levels are still being carved' }, () => {});
    y += 70;
    button(c, 'new', [bx, Y(y), bw, 46 * u], 'NEW CAMPAIGN', 16 * u, {}, newCampaign);
    y += 58;
  } else {
    button(c, 'new', [bx, Y(y), bw, 62 * u], 'BEGIN', 26 * u, { hot: true, sub: 'THE SHORE · 1926' }, newCampaign);
    y += 74;
  }
  const hw = bw / 2 - 4 * u;
  button(c, 'howto', [bx, Y(y), hw, 38 * u], 'HOW TO PLAY', 12.5 * u, {}, startTutorial);
  button(c, 'journal', [bx + bw - hw, Y(y), hw, 38 * u], 'THE JOURNAL', 12.5 * u, {}, () => openJournal());
  freeDoor(c, [bx, Y(y + 48), bw, 46 * u]);
  gearButton(c);
  c.font = `italic ${12 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.4)'; c.textAlign = 'center';
  T(c, 'a ward against what sleeps', cx, Y(728));
  if (S.overlay === 'settings') drawSettings(c);
  if (S.overlay === 'confirm') drawConfirm(c);
}
function toggleMusic() { SAVE.music = !SAVE.music; saveNow(); musicApplyVolume(); droneLevel(0.11, 0.3); }
function toggleSound() { SAVE.sound = !SAVE.sound; saveNow(); droneLevel(S.screen === 'play' ? 0.11 : 0.11, 0.3); }
function cycleScares() { const o = ['full', 'mild', 'off']; SAVE.scares = o[(o.indexOf(SAVE.scares) + 1) % 3]; saveNow(); }
function toggleFlash() { SAVE.flash = !SAVE.flash; saveNow(); }
// the gear (top right of the title) opens the settings
function gearButton(c) {
  const u = L.u, r = [L.W - 58 * u, Y(14), 44 * u, 44 * u], cx = r[0] + 22 * u, cy = r[1] + 22 * u;
  rrect(c, r[0], r[1], r[2], r[3], 6 * u);
  c.fillStyle = lin(c, 0, r[1], 0, r[1] + r[3], ['#3a464c', '#1a2226']); c.fill();
  c.strokeStyle = 'rgba(127,240,220,0.35)'; c.lineWidth = 1.2 * u; c.stroke();
  c.fillStyle = PAL.mist; c.beginPath();
  for (let k = 0; k < 16; k++) { const a = k * TAU / 16 + S.now * 0.2, rr = (k % 2 ? 9 : 12) * u; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  c.closePath(); c.fill();
  c.fillStyle = '#1a2226'; c.beginPath(); c.arc(cx, cy, 4.5 * u, 0, TAU); c.fill();
  if (!S.overlay) S.buttons.push({ id: 'gear', r, fn: () => { openOverlay('settings'); } });
}
function drawSettings(c) {
  const u = L.u, cx = L.W / 2, bw = 260 * u;
  S.buttons = [];
  veil(c, 0.95);
  c.textAlign = 'center'; carvedTitle(c, 'SETTINGS', cx, Y(150), 34 * u);
  const row = (id, y, text, sub, dim, fn) => button(c, id, [cx - bw / 2, Y(y), bw, 52 * u], text, 15 * u, { dim, sub }, fn);
  row('snd', 186, 'SOUND ' + (SAVE.sound ? 'ON' : 'OFF'), 'all sound', !SAVE.sound, toggleSound);
  row('mus', 246, 'MUSIC ' + (SAVE.music ? 'ON' : 'OFF'), 'the background music', !SAVE.music, toggleMusic);
  row('vib', 306, 'BUZZ ' + (SAVE.vibe ? 'ON' : 'OFF'), 'the phone vibrates on seals and scares', !SAVE.vibe, toggleVibe);
  row('scr', 366, 'SCARES ' + SAVE.scares.toUpperCase(), { full: 'the full jump scares', mild: 'smaller, gentler scares', off: 'no jump scares at all' }[SAVE.scares], SAVE.scares !== 'full', cycleScares);
  row('fls', 426, 'FLASH ' + (SAVE.flash ? 'ON' : 'OFF'), 'screen flashes, shakes and flicker', !SAVE.flash, toggleFlash);
  button(c, 'mroom', [cx - bw / 2, Y(494), bw, 52 * u], 'MUSIC ROOM', 16 * u, { hot: true, sub: `${(SAVE.tracks || []).length} of ${SONGS.length} tracks earned` }, openMusicRoom);
  button(c, 'sdone', [cx - 90 * u, Y(566), 180 * u, 46 * u], 'DONE', 17 * u, {}, () => { S.overlay = null; });
}

// the Free Mode door: sealed with chains until the campaign reaches level V
function freeDoor(c, r) {
  const u = L.u, [x, y, w, h] = r, open = freeOpen();
  if (open) { button(c, 'free', r, 'FREE MODE', 17 * u, { sub: 'build your own board' }, openFreeSetup); return; }
  rrect(c, x, y, w, h, 6 * u);
  c.fillStyle = lin(c, 0, y, 0, y + h, ['#2a3236', '#141a1d']); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 1.5 * u; c.stroke();
  c.save(); rrect(c, x, y, w, h, 6 * u); c.clip();
  c.strokeStyle = '#4a4440'; c.lineWidth = 3.5 * u; c.setLineDash([7 * u, 4 * u]); // chains across the door
  c.beginPath(); c.moveTo(x, y + 6 * u); c.lineTo(x + w, y + h - 6 * u); c.moveTo(x, y + h - 6 * u); c.lineTo(x + w, y + 6 * u); c.stroke();
  c.setLineDash([]); c.restore();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${15 * u}px ${F_CARVE}`; spaced(c, '', 2 * u);
  c.fillStyle = 'rgba(207,230,224,0.45)'; T(c, 'FREE MODE', x + w / 2, y + h * 0.38); spaced(c, '', 0);
  c.font = `italic ${11 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(255,170,150,0.7)'; T(c, 'sealed · reach level ' + ROMAN[CFG.freeUnlockAt] + ' to open it', x + w / 2, y + h * 0.74);
  c.textBaseline = 'alphabetic';
  drawWard(c, x + 26 * u, y + h / 2, 13 * u, 'rgba(255,120,100,0.6)', 0, 1.2 * u); drawWard(c, x + w - 26 * u, y + h / 2, 13 * u, 'rgba(255,120,100,0.6)', 0, 1.2 * u); // the locks
  S.buttons.push({ id: 'free', r, fn: () => { sfx('nope', 0.8); popup('THE DOOR IS SEALED', L.W / 2, y + h + 34 * u, '#ffb0a0', 15 * L.u, 1.4); } });
}

function toggleVibe() { SAVE.vibe = !SAVE.vibe; saveNow(); buzz(30); }

function carvedTitle(c, s, x, y, size, font = F_TITLE) {
  c.font = `700 ${size}px ${font}`; c.textAlign = 'center';
  spaced(c, s, size * 0.06);
  c.lineJoin = 'round';
  c.shadowColor = 'rgba(0,0,0,0.95)'; c.shadowBlur = size * 0.35; c.shadowOffsetY = size * 0.1;
  c.lineWidth = size * 0.14; c.strokeStyle = 'rgba(0,0,0,0.9)'; c.strokeText(s, x, y + size * 0.04);
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.fillStyle = lin(c, 0, y - size, 0, y, ['#9aa6a8', '#5a6468', '#2e363a']); c.fillText(s, x, y);
  c.shadowColor = PAL.rune; c.shadowBlur = size * 0.4;
  c.lineWidth = Math.max(1, size * 0.035); c.strokeStyle = rgba(PAL.rune, 0.8 + 0.2 * Math.sin(S.now * 2)); c.strokeText(s, x, y);
  c.shadowBlur = 0;
  spaced(c, s, 0);
}

// ---------------------------------------------------------------- buttons
/** A button's face, one pixel per art pixel: colour bands that run diagonally from the top-left corner to the
 *  bottom-right one, blended with an ordered dither. Cached, since buttons are drawn every frame. */
const BTN_FACES = new Map();
function buttonFace(w, h, band) {
  const key = w + 'x' + h + band[0];
  let f = BTN_FACES.get(key);
  if (f) return f;
  f = canvas(w, h); const g = f.getContext('2d'), img = g.createImageData(w, h), d = img.data, cols = band.map(hex3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = (x + y) / (w + h - 1) * cols.length, k = Math.max(0, Math.min(cols.length - 1, Math.floor(dith(t, x, y)))), i = (y * w + x) * 4;
    d[i] = cols[k][0]; d[i + 1] = cols[k][1]; d[i + 2] = cols[k][2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  if (BTN_FACES.size > 60) BTN_FACES.clear();
  BTN_FACES.set(key, f);
  return f;
}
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
  { // a pixel-art stone slab: hard outline, banded colour, a light top edge, a dark bottom edge, a stepped rune border
    const P = Math.max(2, Math.round(1.1 * u)), sx = Math.round(x / P) * P, sy = Math.round(y / P) * P;
    const sw = Math.round(w / P) * P, sh = Math.round(h / P) * P;
    const band = hot ? ['#5a6a70', '#3a484e', '#28343a', '#1a2428'] : ['#3e4a50', '#2c363c', '#20282d', '#151b1f'];
    pxSlab(c, sx, sy, sw, sh, P, 2); c.fillStyle = '#05080a'; c.fill();
    c.save(); pxSlab(c, sx + P, sy + P, sw - 2 * P, sh - 2 * P, P, 1); c.clip();
    c.imageSmoothingEnabled = false; // the face: light in the top-left corner, dark in the bottom-right, dithered
    c.drawImage(buttonFace(Math.round(sw / P), Math.round(sh / P), band), sx, sy, sw, sh);
    c.imageSmoothingEnabled = true;
    c.fillStyle = hot ? 'rgba(220,255,245,0.45)' : 'rgba(200,230,225,0.22)'; c.fillRect(sx, sy + P, sw, P); c.fillRect(sx + P, sy, P, sh);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(sx, sy + sh - 2 * P, sw, P); c.fillRect(sx + sw - 2 * P, sy, P, sh);
    c.restore();
    c.fillStyle = !enabled ? 'rgba(127,240,220,0.12)' : hot ? rgba(PAL.rune, 0.85) : 'rgba(127,240,220,0.35)';
    const ix = sx + 3 * P, iy = sy + 3 * P, iw = sw - 6 * P, ih = sh - 6 * P;
    c.fillRect(ix + P, iy, iw - 2 * P, P); c.fillRect(ix + P, iy + ih - P, iw - 2 * P, P);
    c.fillRect(ix, iy + P, P, ih - 2 * P); c.fillRect(ix + iw - P, iy + P, P, ih - 2 * P);
  }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 ${size}px ${F_CARVE}`; spaced(c, text, size * 0.08);
  const ty = sub ? y + h * 0.4 : y + h / 2 + size * 0.04;
  c.fillStyle = !enabled ? 'rgba(207,230,224,0.35)' : dim ? 'rgba(207,230,224,0.5)' : hot ? '#effffb' : PAL.mist;
  if (hot && enabled) { c.shadowColor = PAL.rune; c.shadowBlur = 10 * u; }
  T(c, text, x + w / 2, ty);
  c.shadowBlur = 0; spaced(c, text, 0);
  if (sub) { c.font = `italic ${11.5 * u}px ${F_JOURNAL}`; c.fillStyle = enabled ? rgba(PAL.rune, 0.75) : 'rgba(207,230,224,0.3)'; T(c, sub, x + w / 2, y + h * 0.74); }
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
  const inner = L.inner;
  if (S.run.lv.n >= 17) drawFrameTentacles(c, S.run.lv.n);
  const ph = relPhase();
  if (ph === 'portal' || ph === 'gone') { drawSwallow(c, ph); drawModeToggle(c); c.restore(); drawMadness(c); drawRelease(c); return; }
  let backK = 1;
  if (ph === 'back') { // fading back in, red, settling
    backK = ease((S.now - S.rel.t0 - S.rel.tBack) / (S.rel.tEnd - S.rel.tBack));
    const cx0 = L.bx + L.iw / 2, cy0 = L.by + L.ih / 2, sc = 1.08 - 0.08 * backK + Math.sin(backK * 9) * 0.01 * (1 - backK);
    c.save(); c.globalAlpha = backK; c.translate(cx0, cy0); c.scale(sc, sc); c.translate(-cx0, -cy0);
  }
  c.drawImage(FRAME, Math.round(L.bx - FRAME.pad), Math.round(L.by - FRAME.pad));
  c.save(); c.beginPath(); c.rect(L.bx, L.by, L.iw, L.ih); c.clip();
  c.imageSmoothingEnabled = false; // keep the pixel tiles sharp while zooming
  for (let i = 0; i < b.n; i++) drawCell(c, i);
  c.imageSmoothingEnabled = true;
  drawHorrorLayer(c);
  // red after a release
  if (S.redTint > 0 || S.rel) {
    const a = S.rel ? (ph === 'back' ? 0.65 : 0.5) : S.redTint * 0.5;
    c.fillStyle = `rgba(150,0,10,${a})`; c.fillRect(L.bx, L.by, L.iw, L.ih);
  }
  // the win wave of light across the board
  if (S.winAt > 0 && S.now >= S.winAt) {
    c.globalCompositeOperation = 'lighter';
    const fx = S.winFrom >= 0 ? S.winFrom % L.cols : L.cols / 2, fy = S.winFrom >= 0 ? (S.winFrom / L.cols) | 0 : L.rows / 2;
    for (let i = 0; i < b.n; i++) {
      const d = Math.hypot(i % L.cols - fx, ((i / L.cols) | 0) - fy), t = S.now - S.winAt - d * 0.06;
      if (t < 0 || t > 1.2) continue;
      const a = Math.sin(t / 1.2 * Math.PI), p = cellXY(i);
      c.globalAlpha = a; c.drawImage(TILES.glow, p.x - L.ce / 2, p.y - L.ce / 2, L.ce * 2, L.ce * 2);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  c.restore(); // board clip
  if (ph === 'back') c.restore();
  if (S.run.lv.practice) drawHint(c);
  if (zoomable()) drawZoomButton(c);
  drawModeToggle(c);
  c.restore();
  drawMadness(c);
  if (S.rel && relPhase() === 'scare') drawRelease(c);
  if (S.overlay === 'newtype') drawNewType(c);
  else if (S.overlay === 'intro') drawIntro(c);
  else if (S.overlay === 'count') drawCount(c);
  else if (S.overlay === 'won') drawWon(c);
  else if (S.overlay === 'lost') drawLost(c);
  else if (S.overlay === 'menu') drawMenu(c);
  else if (S.overlay === 'tbc') drawTbc(c);
  else if (S.overlay === 'unlock') drawUnlock(c);
  else if (S.overlay === 'lesson') drawTutorial(c);
}

function drawCell(c, i) {
  const run = S.run, b = run.board, T = TILES, cs = L.ce;
  const { x, y } = cellXY(i);
  if (x + cs < L.bx || y + cs < L.by || x > L.bx + L.iw || y > L.by + L.ih) return; // off screen when zoomed
  const st = b.state[i];
  let dx = 0;
  const wg = S.now - S.wiggleAt[i];
  if (wg < 0.35) dx = Math.sin(wg * 50) * (1 - wg / 0.35) * cs * 0.08;
  const variant = (i * 7 + (i >> 2)) % 4;
  if (st === OPEN) {
    const t = S.now - S.openAt[i];
    if (S.openAt[i] > 0 && t < 0) { c.drawImage(T.hidden[variant], x, y, cs, cs); return; }
    c.drawImage(T.open, x, y, cs, cs);
    if (t < 0.22 && S.openAt[i] > 0) { // the slab sinks away
      const k = t / 0.22, s2 = cs * (1 - k * 0.35);
      c.globalAlpha = 1 - k;
      c.drawImage(T.hidden[variant], x + (cs - s2) / 2, y + (cs - s2) / 2, s2, s2);
      c.globalAlpha = 1;
    }
    if (b.clue[i] > 0 || b.range[i]) {
      const k = S.openAt[i] > 0 ? clamp((t - 0.08) / 0.3, 0, 1) : 1;
      if (k > 0) {
        const s2 = cs * (1 + (1 - ease(k)) * 0.4);
        c.globalAlpha = k;
        c.drawImage(runeArt(T, b.label(i)), x + (cs - s2) / 2, y + (cs - s2) / 2, s2, s2);
        c.globalAlpha = 1;
      }
    }
    return;
  }
  if (st === RELEASED) { c.drawImage(T.released, x, y, cs, cs); return; } // the horror itself is drawn on top later
  // hidden or sealed
  c.drawImage(T.hidden[variant], x + dx, y, cs, cs);
  if (st === SEALED) {
    const t = S.now - S.sealAt[i];
    let s2 = cs, a = 1;
    if (t < 0.18) { const k = t / 0.18; s2 = cs * (1.7 - 0.7 * k * k); a = k; }
    const wrong = S.lostAt > 0 && S.now - S.lostAt > 0.6 && !b.isHorror(i);
    c.globalAlpha = a * (b.anchor[i] ? 1 : 0.7); // a shoggoth's second tile is bound by the same seal
    c.drawImage(T.seal, x + dx + (cs - s2) / 2, y + (cs - s2) / 2, s2, s2);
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
  }
}

/** Horrors drawn over the tiles: released ones (red, writhing), shoggoth seal chains, and everything on a loss. */
function drawHorrorLayer(c) {
  const b = S.run.board, cs = L.ce, showAll = S.lostAt > 0 && S.now - S.lostAt > LOST.show;
  b.horrors.forEach((hr, k) => {
    const st = b.state[hr.cells[0]];
    const ps = hr.cells.map(cellXY);
    const x0 = Math.min(...ps.map(p => p.x)), y0 = Math.min(...ps.map(p => p.y));
    const w = Math.max(...ps.map(p => p.x)) - x0 + cs, h = Math.max(...ps.map(p => p.y)) - y0 + cs;
    if (hr.cells.length > 1 && st === SEALED) { // the chain between a shoggoth's two seals
      c.strokeStyle = rgba(PAL.rune, 0.6 + 0.2 * Math.sin(S.now * 3)); c.lineWidth = Math.max(2, cs * 0.08); c.lineCap = 'round';
      c.setLineDash([cs * 0.08, cs * 0.06]);
      c.beginPath(); c.moveTo(ps[0].x + cs / 2, ps[0].y + cs / 2); c.lineTo(ps[1].x + cs / 2, ps[1].y + cs / 2); c.stroke();
      c.setLineDash([]);
    }
    let alpha = 0, red = false;
    if (st === RELEASED) { alpha = 0.78 + 0.22 * Math.sin(S.now * 4 + k); red = true; }
    else if (showAll && st !== SEALED) alpha = clamp((S.now - S.lostAt - LOST.show - (k % 7) * 0.04) / 0.3, 0, 1);
    if (!alpha) return;
    c.globalAlpha = alpha;
    if (st !== RELEASED) hr.cells.forEach((cc, j) => c.drawImage(TILES.open, ps[j].x, ps[j].y, cs, cs));
    if (hr.type === 'shoggoth') drawShoggoth(c, x0 + w / 2, y0 + h / 2, w * 0.96, h * 0.96, red, 1, S.now + k);
    else drawHorror(c, hr.type, x0 + cs / 2, y0 + cs / 2, cs * 0.66, red, 1, S.now + k);
    c.globalAlpha = 1;
  });
}

// the Void's frame: tentacles reach out from behind the stone, more of them each level
const TENT = Array.from({ length: 22 }, (_, k) => ({ side: k % 4, at: ((k * 0.618) % 0.9) + 0.05, len: 0.6 + ((k * 0.37) % 1) * 0.8, ph: k * 1.7, w: 0.7 + (k % 3) * 0.25 }));
function drawFrameTentacles(c, level) {
  const u = L.u, F = L.frame, sw = L.iw + 2 * F, sh = L.ih + 2 * F, x0 = L.bx - F, y0 = L.by - F;
  const count = 8 + (level - 17) * 4;
  c.lineCap = 'round';
  TENT.slice(0, count).forEach(t => {
    const nx = t.side === 2 ? -1 : t.side === 3 ? 1 : 0, ny = t.side === 0 ? -1 : t.side === 1 ? 1 : 0;
    let x = t.side < 2 ? x0 + sw * t.at : t.side === 2 ? x0 + F * 0.5 : x0 + sw - F * 0.5;
    let y = t.side >= 2 ? y0 + sh * t.at : t.side === 0 ? y0 + F * 0.5 : y0 + sh - F * 0.5;
    const L2 = 34 * u * t.len, segs = 10;
    let wdt = 9 * u * t.w;
    for (let k = 0; k < segs; k++) {
      const sw = Math.sin(S.now * 1.6 + t.ph + k * 0.6) * (0.4 + k * 0.12);
      const nx2 = x + (nx + ny * sw) * L2 / segs, ny2 = y + (ny - nx * sw) * L2 / segs;
      c.strokeStyle = k % 2 ? '#1a0e26' : '#241434'; c.lineWidth = wdt;
      c.beginPath(); c.moveTo(x, y); c.lineTo(nx2, ny2); c.stroke();
      if (k % 2 === 0 && k > 1) { c.fillStyle = 'rgba(210,150,255,0.35)'; c.beginPath(); c.arc(nx2, ny2, wdt * 0.18, 0, TAU); c.fill(); }
      x = nx2; y = ny2; wdt *= 0.82;
    }
  });
}

// the magnifier: steps the board through 1x, middle and close zoom
/** A stone the visible runes already decide (assuming the seals so far are right), for practice hints. */
function findHint(b) {
  for (let i = 0; i < b.n; i++) {
    if (b.state[i] !== OPEN || b.clue[i] <= 0) continue;
    const hidden = b.nb[i].filter(j => b.state[j] === HIDDEN), sealed = b.nb[i].filter(j => b.state[j] === SEALED).length;
    if (!hidden.length) continue;
    if (b.clue[i] - sealed === hidden.length) return { cell: hidden[0], rune: i, kind: 'horror' };
    if (b.clue[i] === sealed) return { cell: hidden[0], rune: i, kind: 'safe' };
  }
  // two runes together: if one rune's hidden stones all sit inside another's, the leftover stones are decided
  const info = [];
  for (let i = 0; i < b.n; i++) {
    if (b.state[i] !== OPEN || b.clue[i] <= 0) continue;
    const hidden = b.nb[i].filter(j => b.state[j] === HIDDEN);
    if (hidden.length) info.push({ i, hidden, rem: b.clue[i] - b.nb[i].filter(j => b.state[j] === SEALED).length });
  }
  for (const A of info) for (const B of info) {
    if (A === B || A.hidden.length >= B.hidden.length || !A.hidden.every(j => B.hidden.includes(j))) continue;
    const rest = B.hidden.filter(j => !A.hidden.includes(j)), d = B.rem - A.rem;
    if (d === 0) return { cell: rest[0], rune: B.i, rune2: A.i, kind: 'safe' };
    if (d === rest.length) return { cell: rest[0], rune: B.i, rune2: A.i, kind: 'horror' };
  }
  if (b.lurking === 0) { const h = [...Array(b.n).keys()].find(i => b.state[i] === HIDDEN); if (h !== undefined) return { cell: h, rune: -1, kind: 'safe' }; }
  return null;
}
function drawHint(c) {
  const H = S.hint, u = L.u;
  if (!H || S.run.board.state[H.cell] !== HIDDEN) return;
  const p = cellXY(H.cell), cs = L.ce, pulse = 0.5 + 0.5 * Math.sin(S.now * 5);
  const col = H.kind === 'horror' ? '#ff8a70' : '#8cf08a';
  for (const ri of [H.rune, H.rune2]) { if (ri == null || ri < 0) continue; const r = cellXY(ri); c.strokeStyle = rgba(PAL.rune, 0.7); c.lineWidth = 2 * u; rrect(c, r.x + 3 * u, r.y + 3 * u, cs - 6 * u, cs - 6 * u, 6 * u); c.stroke(); }
  c.strokeStyle = rgba(col, 0.6 + 0.4 * pulse); c.lineWidth = (3 + 2 * pulse) * u; c.shadowColor = col; c.shadowBlur = 12 * u;
  rrect(c, p.x + 2 * u, p.y + 2 * u, cs - 4 * u, cs - 4 * u, 7 * u); c.stroke(); c.shadowBlur = 0;
  c.textAlign = 'center'; c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = col;
  const msg = H.rune2 != null ? (H.kind === 'horror'
      ? 'Compare the two lit runes: together they leave only this stone for a horror. Switch to SEAL and tap it.'
      : 'Compare the two lit runes: together they show this stone is safe. Reveal it.')
    : H.kind === 'horror'
    ? (H.rune >= 0 ? 'Its rune counts exactly that many hidden stones. A horror hides here: switch to SEAL and tap it.' : 'A horror hides here: seal it.')
    : (H.rune >= 0 ? 'That rune\'s horrors are all sealed, so this stone is safe. Reveal it.' : 'Every horror is sealed. This stone is safe.');
  wrapText(c, msg, L.W / 2, Y(612), 320 * u, 19 * u);
}

function drawZoomButton(c) {
  const u = L.u, r = [L.W - 58 * u, Y(14), 44 * u, 44 * u];
  rrect(c, r[0], r[1], r[2], r[3], 6 * u);
  c.fillStyle = lin(c, 0, r[1], 0, r[1] + r[3], ['#3a464c', '#1a2226']); c.fill();
  c.strokeStyle = L.z > 1.01 ? rgba(PAL.rune, 0.9) : 'rgba(127,240,220,0.35)'; c.lineWidth = 1.2 * u; c.stroke();
  const cx = r[0] + 19 * u, cy = r[1] + 19 * u;
  c.strokeStyle = PAL.mist; c.lineWidth = 2.4 * u; c.lineCap = 'round';
  c.beginPath(); c.arc(cx, cy, 9 * u, 0, TAU); c.moveTo(cx + 7 * u, cy + 7 * u); c.lineTo(cx + 15 * u, cy + 15 * u);
  c.moveTo(cx - 4.5 * u, cy); c.lineTo(cx + 4.5 * u, cy);
  if (L.z < 1.01) { c.moveTo(cx, cy - 4.5 * u); c.lineTo(cx, cy + 4.5 * u); }
  c.stroke();
  if (!busy()) S.buttons.push({ id: 'zoom', r, fn: () => {
    const steps = [1, 1.7, CFG.zoomMax], k = steps.findIndex(z => z > L.z + 0.05);
    setZoom(k < 0 ? 1 : steps[k]); sfx('click'); buzz(8);
  } });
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
  T(c, run.lv.practice ? 'PRACTICE' : run.lv.free ? 'FREE MODE' : 'LEVEL  ' + ROMAN[run.lv.n], cx, Y(40));
  c.shadowBlur = 0; spaced(c, '', 0);
  c.font = `600 ${11 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = rgba(PAL.rune, 0.7);
  T(c, BACKDROPS[run.lv.backdrop].name, cx, Y(58)); spaced(c, '', 0);
  // three stat plaques
  const pw = 106 * u, ph = 40 * u, py = Y(70), gap = 8 * u, x0 = cx - pw * 1.5 - gap;
  const plaque = (x, label) => {
    rrect(c, x, py, pw, ph, 5 * u);
    c.fillStyle = lin(c, 0, py, 0, py + ph, ['#141c21', '#0a1014']); c.fill();
    c.strokeStyle = 'rgba(127,240,220,0.22)'; c.lineWidth = u; c.stroke();
    c.font = `600 ${8.5 * u}px ${F_CARVE}`; spaced(c, '', 2 * u); c.fillStyle = 'rgba(207,230,224,0.55)';
    T(c, label, x + pw / 2, py + 11 * u); spaced(c, '', 0);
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
  drawDeepOne(c, x0 + pw + gap + pw / 2 - 16 * u, py + 25 * u, 15 * u, false, 0.8, S.now);
  bumpNum(c, 'lurk', Math.max(0, b.lurking), x0 + pw + gap + pw / 2 + 12 * u, py + 27 * u, 20 * u, b.lurking < 0 ? '#ff8a80' : PAL.sick);
  // seals left
  plaque(x0 + 2 * (pw + gap), 'SEALS');
  c.textAlign = 'center';
  drawWard(c, x0 + 2 * (pw + gap) + pw / 2 - 16 * u, py + 26 * u, 8.5 * u, PAL.rune, 6 * u, 1.4 * u);
  bumpNum(c, 'seals', b.sealsLeft, x0 + 2 * (pw + gap) + pw / 2 + 12 * u, py + 27 * u, 20 * u, b.sealsLeft ? PAL.rune : '#ff8a80');
  c.textAlign = 'center';
}

// a HUD number that punches up in size and flashes whenever it changes
const BUMP = {};
function bumpNum(c, key, v, x, y, size, col) {
  const B = BUMP[key] || (BUMP[key] = { v, t: -10 });
  if (B.v !== v) { B.v = v; B.t = S.now; }
  const k = clamp((S.now - B.t) / 0.4, 0, 1), sc = 1 + 0.6 * (1 - ease(k));
  c.save(); c.translate(x, y); c.scale(sc, sc);
  c.font = `900 ${size}px ${F_CARVE}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = k < 1 ? '#ffffff' : col; c.shadowColor = col; c.shadowBlur = size * (0.4 + (1 - k));
  T(c, String(v), 0, size * 0.05);
  c.restore();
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
    T(c, text, ix + 26 * u, y + h / 2 + 5.5 * u); c.shadowBlur = 0; spaced(c, '', 0);
    c.globalAlpha = on ? 1 : 0.45;
    if (k === 0) drawEye(c, ix + 9 * u, y + h / 2, 20 * u, 'open', S.now);
    else drawWard(c, ix + 9 * u, y + h / 2, 9 * u, PAL.rune, on ? 6 * u : 0, 1.4 * u);
    c.globalAlpha = 1;
  };
  label(0, 'REVEAL'); label(1, 'SEAL');
  if (!busy()) S.buttons.push({ id: 'mode', r: [x, y, w, h], fn: () => { S.mode = S.mode === 'reveal' ? 'seal' : 'reveal'; sfx('click'); buzz(10); } });
  c.textAlign = 'center'; c.font = `italic ${13 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.5)';
  T(c, S.mode === 'reveal' ? 'Tap a stone to reveal what lies beneath' : 'Tap to place a seal · tap a seal to lift it', L.W / 2, y + h + 20 * u);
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

// the release: the horror lunges at the screen, glitching and flickering, then sinks back into its tile
function scareSprites(type) {
  const size = Math.round(Math.min(L.W * 1.05, L.H * 0.7)), mk = () => canvas(size, size * 1.25);
  const base = mk(), g = base.getContext('2d');
  const nm = scratchName(type, size * 0.98); g.save(); g.translate(size / 2, size * 0.52); g.rotate(-0.05); g.drawImage(nm, -nm.width / 2, -nm.height / 2); g.restore();
  if (type === 'shoggoth') drawShoggoth(g, size / 2, size * 0.55, size * 0.98, size * 0.8, true, 1.6, 0.7);
  else drawHorror(g, type, size / 2, size * 0.5, size * 0.92, true, 1.6, 0.7);
  const tint = col => { const c2 = mk(), g2 = c2.getContext('2d'); g2.drawImage(base, 0, 0); g2.globalCompositeOperation = 'source-atop'; g2.fillStyle = col; g2.fillRect(0, 0, c2.width, c2.height); return c2; };
  return { size, base, cyan: tint('rgba(0,255,230,0.9)'), red: tint('rgba(255,0,30,0.9)') };
}
/** The board as a picture (frame and tiles), for the portal to tear apart. */
function snapshotBoard() {
  const pad = FRAME.pad, c2 = canvas(L.iw + 2 * pad, L.ih + 2 * pad), g = c2.getContext('2d');
  g.translate(-(L.bx - pad), -(L.by - pad));
  g.drawImage(FRAME, L.bx - pad, L.by - pad);
  g.save(); g.beginPath(); g.rect(L.bx, L.by, L.iw, L.ih); g.clip();
  for (let i = 0; i < S.run.board.n; i++) drawCell(g, i);
  drawHorrorLayer(g);
  g.fillStyle = 'rgba(150,0,10,0.35)'; g.fillRect(L.bx, L.by, L.iw, L.ih);
  g.restore();
  c2.ox = L.bx - pad; c2.oy = L.by - pad;
  return c2;
}

/** The portal swallows the board: pieces spiral into it, nearest first; then only the dark is left. */
function drawSwallow(c, ph) {
  const r = S.rel, u = L.u, p = cellXY(r.cell), px = p.x + L.ce / 2, py = p.y + L.ce / 2;
  if (!r.snap) r.snap = snapshotBoard();
  const snap = r.snap, k = clamp((S.now - r.t0 - r.tPortal) / (r.tGone - r.tPortal), 0, 1);
  const maxR = Math.max(L.iw, L.ih) * 0.42;
  if (ph === 'portal') {
    const G = 12, pw = snap.width / G, phh = snap.height / G, maxD = Math.hypot(snap.width, snap.height);
    for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
      const x = snap.ox + (gx + 0.5) * pw, y = snap.oy + (gy + 0.5) * phh;
      const d = Math.hypot(x - px, y - py) / maxD, start = d * 0.55;
      const q = clamp((k - start) / 0.45, 0, 1);
      if (q >= 1) continue;
      const qe = q * q, ang = qe * 3.2 + d * 2;
      const dx = x - px, dy = y - py, ca = Math.cos(ang * qe), sa = Math.sin(ang * qe);
      const nx = px + (dx * ca - dy * sa) * (1 - qe), ny = py + (dx * sa + dy * ca) * (1 - qe);
      const sc = 1 - qe;
      c.save(); c.translate(nx, ny); c.rotate(ang * qe); c.scale(sc, sc);
      c.drawImage(snap, gx * pw, gy * phh, pw + 1, phh + 1, -pw / 2, -phh / 2, pw + 1, phh + 1);
      c.restore();
    }
  }
  const rad = ph === 'portal' ? maxR * ease(k * 1.6) : maxR * (1 - ease((S.now - r.t0 - r.tGone) / (r.tBack - r.tGone)));
  drawPortal(c, px, py, rad, S.now - r.t0);
}
function drawPortal(c, x, y, rad, t) {
  if (rad <= 1) return;
  const u = L.u;
  c.save();
  c.fillStyle = radial(c, x, y, 0, rad * 1.6, ['rgba(0,0,0,1)', 'rgba(0,0,0,0.95)', 'rgba(60,0,30,0.5)', 'rgba(0,0,0,0)']);
  c.beginPath(); c.arc(x, y, rad * 1.6, 0, TAU); c.fill();
  c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (let arm = 0; arm < 6; arm++) { // spiral arms, turning inward
    const a0 = arm * TAU / 6 + t * 3.2;
    c.strokeStyle = arm % 2 ? 'rgba(220,30,60,0.55)' : 'rgba(150,60,255,0.45)'; c.lineWidth = (6 - arm % 3) * u;
    c.beginPath();
    for (let s2 = 0; s2 <= 1; s2 += 0.04) { const rr = rad * (1.4 - s2 * 1.3), a = a0 + s2 * 4.5; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; s2 ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
  }
  for (let k = 0; k < 40; k++) { // sparks pulled in
    const ph = (t * 1.2 + k * 0.137) % 1, a = k * 2.399 + t * 2, rr = rad * 1.5 * (1 - ph);
    c.fillStyle = `rgba(255,${120 + (k % 3) * 40},${150 + (k % 2) * 80},${ph})`;
    c.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 2 * u, 2 * u);
  }
  c.strokeStyle = 'rgba(255,60,80,0.8)'; c.lineWidth = 2.5 * u; c.shadowColor = '#ff2040'; c.shadowBlur = 18 * u;
  c.beginPath(); c.arc(x, y, rad * (1 + 0.04 * Math.sin(t * 20)), 0, TAU); c.stroke();
  c.restore();
}

function scareSprites(type) {
  const size = Math.round(Math.min(L.W * 1.05, L.H * 0.7)), mk = () => canvas(size, size * 1.25);
  const base = mk(), g = base.getContext('2d');
  const nm = scratchName(type, size * 0.98); g.save(); g.translate(size / 2, size * 0.52); g.rotate(-0.05); g.drawImage(nm, -nm.width / 2, -nm.height / 2); g.restore();
  if (type === 'shoggoth') drawShoggoth(g, size / 2, size * 0.55, size * 0.98, size * 0.8, true, 1.6, 0.7);
  else drawHorror(g, type, size / 2, size * 0.5, size * 0.92, true, 1.6, 0.7);
  const tint = col => { const c2 = mk(), g2 = c2.getContext('2d'); g2.drawImage(base, 0, 0); g2.globalCompositeOperation = 'source-atop'; g2.fillStyle = col; g2.fillRect(0, 0, c2.width, c2.height); return c2; };
  return { size, base, cyan: tint('rgba(0,255,230,0.9)'), red: tint('rgba(255,0,30,0.9)') };
}
/** Draws the horror sprite centred at (x, y), `scale` = fraction of the full sprite, with an optional colour split. */
function scareFace(c, x, y, scale, split = 0, torn = 0) {
  const w = SCARE.base.width * scale, h = SCARE.base.height * scale, x0 = x - w / 2, y0 = y - h * 0.4;
  if (split) {
    c.globalAlpha = 0.55; c.globalCompositeOperation = 'lighter';
    c.drawImage(SCARE.cyan, x0 - split, y0, w, h); c.drawImage(SCARE.red, x0 + split, y0 + split * 0.3, w, h);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  }
  c.drawImage(SCARE.base, x0, y0, w, h);
  for (let s2 = 0; s2 < torn; s2++) { // torn slices
    const sy = y0 + Math.random() * h, sh = rand(4, 22) * L.u, off = rand(-28, 28) * L.u;
    c.drawImage(SCARE.base, 0, (sy - y0) / scale, SCARE.base.width, sh / scale, x0 + off, sy, w, sh);
  }
}
function grain(c, k) {
  const u = L.u;
  c.fillStyle = `rgba(0,0,0,${0.25 * k})`;
  for (let yy = (S.now * 300) % (6 * u); yy < L.H; yy += 6 * u) c.fillRect(0, yy, L.W, 2 * u);
  for (let n = 0; n < 160; n++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.3)'; c.fillRect(Math.random() * L.W, Math.random() * L.H, 2 * u, 2 * u); }
}

/** The jump scare (k: 0..1 through it). Four styles; Near Madness is longer, redder and says something. */
function drawRelease(c) {
  const r = S.rel, u = L.u, t = S.now - r.t0;
  if (t >= r.tScare) return;
  if (!SCARE || SCARE.type !== r.type) { SCARE = scareSprites(r.type); SCARE.type = r.type; }
  const k = t / r.tScare, near = r.near, mild = r.level === 'mild', fl = SAVE.flash && !mild;
  const p = cellXY(r.cell), tx = p.x + L.ce / 2, ty = p.y + L.ce / 2, cx = L.W / 2, cy = L.H * 0.47;
  const full = SCARE.size * 0.92, tile = L.ce * 0.66 / full, big = mild ? 0.55 : 1;
  const inOut = k < 0.12 ? ease(k / 0.12) : k < 0.78 ? 1 : 1 - ease((k - 0.78) / 0.22);
  // darkness and a red bloom
  c.fillStyle = `rgba(6,0,0,${0.85 * Math.min(1, k * 10) * (k < 0.85 ? 1 : (1 - k) / 0.15)})`; c.fillRect(0, 0, L.W, L.H);
  c.fillStyle = radial(c, cx, cy, 0, L.W * 0.8, [[0, `rgba(220,0,20,${(near ? 0.75 : 0.55) * inOut})`], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, 0, L.W, L.H);
  const flick = fl && inOut > 0.9 && Math.random() < (near ? 0.25 : 0.15);
  const jit = fl && inOut > 0.9 ? (near ? 14 : 8) * u : 0;
  const jx = rand(-jit, jit), jy = rand(-jit, jit);
  if (r.style === 'eyes' && !mild) {
    // the dark is full of eyes, all turning to you... then it is right there
    const R = mulberry32(r.seed | 0), n = near ? 46 : 30;
    for (let e = 0; e < n; e++) {
      const ex = R() * L.W, ey = R() * L.H, er = (6 + R() * 16) * u, at = R() * 0.45;
      const open = clamp((k - at) / 0.08, 0, 1) * (k < 0.55 ? 1 : 1 - clamp((k - 0.55) / 0.05, 0, 1));
      if (open <= 0) continue;
      c.save(); c.translate(ex, ey); c.scale(1, open);
      hEye(c, 0, 0, er, near, S.now * 3, e); c.restore();
    }
    if (k > 0.55 && !flick) { const z = ease((k - 0.55) / 0.08); scareFace(c, cx + jx, cy + jy, (tile + (1 - tile) * z) * big * (1 + 0.05 * Math.sin(t * 40)), fl ? 10 * u : 0, fl ? 3 : 0); if (k < 0.6) flashIt(near ? 0.9 : 0.6, '#ffffff'); }
  } else if (r.style === 'jaws' && !mild) {
    // it is behind the eyes; teeth close over the screen from above and below
    if (!flick) scareFace(c, cx + jx, cy + jy * 0.3, big * (0.75 + 0.1 * inOut), fl ? 6 * u : 0, 0);
    const close = ease(clamp((k - 0.2) / 0.7, 0, 1)) * (near ? 0.97 : 0.62), gap = L.H * 0.5 * (1 - close);
    const pix = 4 * u;
    for (const top of [true, false]) {
      const edge = top ? cy - gap : cy + gap, jaw = jawStrip(Math.ceil(L.W / pix) + 2, top, near);
      const gum = JAW_GUM * pix;
      c.fillStyle = '#0a0508'; c.fillRect(0, top ? 0 : edge + gum, L.W, top ? Math.max(0, edge - gum) : Math.max(0, L.H - edge - gum));
      c.save(); c.imageSmoothingEnabled = false;
      c.translate(-pix, edge);
      if (!top) c.scale(1, -1);
      c.drawImage(jaw, 0, -gum, jaw.width * pix, jaw.height * pix);
      c.restore();
    }
  } else if (r.style === 'static' && !mild) {
    // the screen fills with static and it flickers in, everywhere, then everywhere at once
    for (let n = 0; n < 900; n++) { const g2 = Math.random() * 255 | 0; c.fillStyle = `rgba(${g2},${near ? g2 * 0.4 | 0 : g2},${near ? g2 * 0.4 | 0 : g2},0.35)`; c.fillRect(Math.random() * L.W, Math.random() * L.H, 3 * u, 3 * u); }
    if (k < 0.55) {
      const gN = 3, cw = L.W / gN, chh = L.H / gN;
      for (let gx = 0; gx < gN; gx++) for (let gy = 0; gy < gN; gy++) if (Math.random() < 0.45) scareFace(c, cw * (gx + 0.5), chh * (gy + 0.45), 0.3, 4 * u, 0);
    } else if (!flick) scareFace(c, cx + jx, cy + jy, big * (1 + 0.06 * Math.sin(t * 50)), fl ? 14 * u : 0, fl ? 5 : 0);
    if (near && fl && Math.random() < 0.15) { c.globalCompositeOperation = 'difference'; c.fillStyle = '#fff'; c.fillRect(0, 0, L.W, L.H); c.globalCompositeOperation = 'source-over'; }
  } else {
    // the lunge: from the tile straight at your face (also the mild scare, smaller and steadier)
    const sc = (tile + (1 - tile) * inOut) * big * (1 + (mild ? 0 : 0.05 * Math.sin(t * 38)));
    if (!flick) scareFace(c, tx + (cx - tx) * inOut + jx, ty + (cy - ty) * inOut + jy, sc, fl ? inOut * (6 + 10 * Math.random()) * u : 0, fl && inOut > 0.9 ? 4 : 0);
  }
  if (inOut > 0.5 && fl) grain(c, inOut);
  if (near && !mild) { // Near Madness: a pulsing red edge and the words it puts in your head
    c.fillStyle = radial(c, cx, cy, Math.min(L.W, L.H) * 0.25, Math.max(L.W, L.H) * 0.7, [[0, 'rgba(0,0,0,0)'], [1, `rgba(120,0,0,${0.5 + 0.3 * Math.sin(t * 9)})`]]);
    c.fillRect(0, 0, L.W, L.H);
    if (k > 0.3 && k < 0.85) {
      c.save(); c.translate(cx + rand(-3, 3) * u, Y(150)); c.rotate(-0.06 + Math.sin(t * 7) * 0.03);
      c.textAlign = 'center'; c.font = `italic ${30 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(200,10,20,0.9)';
      const fit = Math.min(1, L.W * 0.88 / c.measureText(r.word).width); c.scale(fit, fit);
      c.shadowColor = '#000'; c.shadowBlur = 8 * u; c.fillText(r.word, 0, 0); c.shadowBlur = 0; c.restore();
    }
  }
  if (k > 0.1 && k < 0.8) {
    c.textAlign = 'center'; c.font = `700 ${40 * u}px ${F_TITLE}`;
    const jx2 = rand(-3, 3) * u;
    c.lineWidth = 8 * u; c.strokeStyle = '#000'; c.lineJoin = 'round'; c.strokeText('RELEASED', L.W / 2 + jx2, Y(640));
    c.fillStyle = 'rgba(0,255,220,0.4)'; c.fillText('RELEASED', L.W / 2 + jx2 - 4 * u, Y(640));
    c.fillStyle = '#ff2a20'; c.shadowColor = '#ff0010'; c.shadowBlur = 20 * u; c.fillText('RELEASED', L.W / 2 + jx2, Y(640)); c.shadowBlur = 0;
  }
}

// ---------------------------------------------------------------- overlays
function veil(c, a) { c.fillStyle = `rgba(2,5,8,${a})`; c.fillRect(0, 0, L.W, L.H); }

function drawNewType(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt, ty = HORROR_TYPES[S.newType];
  veil(c, 0.94 * ease(t * 3));
  const a = ease((t - 0.15) * 2);
  c.globalAlpha = a; c.textAlign = 'center';
  c.font = `600 ${13 * u}px ${F_CARVE}`; spaced(c, '', 6 * u); c.fillStyle = '#ff7a70';
  T(c, 'A NEW HORROR', cx, Y(110)); spaced(c, '', 0);
  // the horror rises out of the dark
  const rise = ease((t - 0.3) * 1.2), s2 = 200 * u;
  c.fillStyle = radial(c, cx, Y(250), 0, 170 * u, [rgba(PAL.rune, 0.18 * rise), 'rgba(0,0,0,0)']); c.fillRect(0, Y(80), L.W, 340 * u);
  drawScratchName(c, S.newType, cx, Y(250), 340 * u, a * rise * 0.9);
  c.globalAlpha = a * rise;
  if (S.newType === 'shoggoth') drawShoggoth(c, cx, Y(260) + (1 - rise) * 30 * u, 260 * u, 150 * u, false, 1.2, S.now);
  else drawHorror(c, S.newType, cx, Y(255) + (1 - rise) * 30 * u, s2, false, 1.2, S.now);
  c.globalAlpha = a;
  carvedTitle(c, ty.name.toUpperCase(), cx, Y(420), (ty.name.length > 14 ? 26 : 34) * u, F_CARVE);
  c.font = `600 ${16 * u}px ${F_CARVE}`; c.fillStyle = PAL.bone;
  wrapText(c, ty.rule, cx, Y(462), 300 * u, 22 * u);
  c.globalAlpha = a * ease((t - 1) * 1.5);
  c.font = `italic ${16 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.85);
  wrapText(c, '“' + ty.flavour + '”', cx, Y(552), 290 * u, 22 * u);
  c.globalAlpha = 1;
  if (t > 0.6) {
    const bw = 150 * u;
    button(c, 'lesson', [cx - bw - 6 * u, Y(624), bw, 54 * u], 'SHOW ME HOW', 14 * u, { hot: true, sub: 'a short lesson' }, () => startLesson(S.newType, () => openOverlay('intro')));
    button(c, 'newtype', [cx + 6 * u, Y(624), bw, 54 * u], "I'LL MANAGE", 14 * u, { sub: 'straight to the level' }, () => { openOverlay('intro'); sfx('whoosh', 0.5); });
  }
}

function drawIntro(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt, run = S.run, lv = run.lv;
  veil(c, 0.92 * ease(t * 3));
  const a = ease((t - 0.1) * 2.5);
  c.globalAlpha = a;
  c.globalAlpha = a * 0.35;
  drawWard(c, cx, Y(232), 74 * u, PAL.runeDeep, 8 * u, 2 * u, S.now * 0.1);
  c.globalAlpha = a;
  halo(c, cx, Y(250), 70 * u, 50 * u, 0.8);
  c.textAlign = 'center';
  c.font = `600 ${13 * u}px ${F_CARVE}`; spaced(c, '', 6 * u); c.fillStyle = rgba(PAL.rune, 0.8);
  if (!lv.practice && !lv.free) T(c, 'LEVEL', cx, Y(140));
  spaced(c, '', 0);
  if (lv.practice) carvedTitle(c, 'PRACTICE', cx, Y(266), 40 * u, F_CARVE);
  else if (lv.free) carvedTitle(c, 'FREE', cx, Y(270), 54 * u, F_CARVE);
  else carvedTitle(c, ROMAN[lv.n], cx, Y(276), 72 * u, F_CARVE);
  c.font = `700 ${18 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.bone;
  if (lv.practice) { spaced(c, '', 2 * u); c.font = `700 ${14 * u}px ${F_CARVE}`; }
  T(c, lv.practice ? 'NOTHING HERE IS REMEMBERED' : BACKDROPS[lv.backdrop].name, cx, Y(348)); spaced(c, '', 0);
  c.font = `${15 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.85);
  T(c, `${run.board.w} × ${run.board.h}  ·  ${lv.horrors} horrors  ·  ${sealsFor(lv)} seals`, cx, Y(382));
  let yy = 382;
  if (lv.seals === 'minus1') { // the forced sacrifice
    yy += 24; c.font = `700 ${11.5 * u}px ${F_CARVE}`; spaced(c, '', 2 * u); c.fillStyle = '#ff7a70';
    T(c, 'ONE SEAL SHORT · ONE MUST GO FREE', cx, Y(yy)); spaced(c, '', 0);
  }
  // which horrors wait here
  if (lv.free) { // Free Mode: say whether the board promises no guessing
    yy += 22; c.font = `italic ${13.5 * u}px ${F_JOURNAL}`;
    c.fillStyle = lv.noGuess && run.board.verified ? PAL.rune : '#ffb0a0';
    T(c, lv.noGuess ? (run.board.verified ? 'A fair board: no guessing needed.' : 'No fair board found in time. This one may need a guess.') : 'A wild board: you may have to guess.', cx, Y(yy));
  }
  const mix = Object.entries(lv.mix || mixFor(lv)).filter(([, k]) => k > 0);
  if (mix.length > 1) {
    yy += 42;
    const step = 62 * u, x0 = cx - (mix.length - 1) * step / 2;
    c.font = `700 ${13 * u}px ${F_CARVE}`;
    mix.forEach(([type, k], j) => {
      const x = x0 + j * step;
      if (type === 'shoggoth') drawShoggoth(c, x - 6 * u, Y(yy), 34 * u, 20 * u, false, 0.8, S.now + j);
      else drawHorror(c, type, x - 6 * u, Y(yy), 24 * u, false, 0.8, S.now + j);
      c.fillStyle = PAL.bone; c.textAlign = 'left'; T(c, '×' + k, x + 10 * u, Y(yy + 6)); c.textAlign = 'center';
    });
  }
  // sanity line with eyes
  yy += mix.length > 1 ? 38 : 30;
  c.font = `${15 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.85);
  T(c, 'sanity', cx - 30 * u, Y(yy));
  for (let k = 0; k < lv.sanity; k++) drawEye(c, cx + 14 * u + k * 26 * u, Y(yy - 5), 22 * u, 'open', S.now + k);
  // the backdrop's line (first level of a new place), then today's journal entry
  let jy = yy + 58;
  if (S.intro.line) {
    c.globalAlpha = a * ease((t - 0.6) * 1.5);
    c.font = `italic ${19 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
    jy += 26 * wrapText(c, BACKDROPS[lv.backdrop].line, cx, Y(jy), 300 * u, 25 * u) + 22;
  }
  const entry = JOURNAL[lv.n - 1];
  if (entry) {
    c.globalAlpha = a * ease((t - (S.intro.line ? 1.2 : 0.6)) * 1.5);
    c.strokeStyle = rgba(PAL.rune, 0.35); c.lineWidth = u;
    c.beginPath(); c.moveTo(cx - 120 * u, Y(jy - 22)); c.lineTo(cx - 58 * u, Y(jy - 22)); c.moveTo(cx + 58 * u, Y(jy - 22)); c.lineTo(cx + 120 * u, Y(jy - 22)); c.stroke();
    c.font = `600 ${10.5 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = rgba(PAL.rune, 0.85);
    T(c, entry.day.toUpperCase(), cx, Y(jy - 18)); spaced(c, '', 0);
    c.font = `italic ${16 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.92);
    jy += 6 + 22 * wrapText(c, entry.text, cx, Y(jy + 6), 290 * u, 22 * u);
  }
  c.globalAlpha = a * (0.5 + 0.5 * Math.sin(S.now * 3));
  c.font = `600 ${12 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.mist;
  T(c, 'TAP TO BEGIN', cx, Y(Math.max(640, jy + 20))); spaced(c, '', 0);
  c.globalAlpha = 1;
  if (t > 0.35) S.buttons.push({ id: 'intro', r: [0, 0, L.W, L.H], fn: dismissIntro });
}

function drawCount(c) {
  const u = L.u, cx = L.W / 2, cy = L.by + L.ih / 2, t = S.now - S.overlayAt;
  const beat = Math.min(2, Math.floor(t / COUNT_BEAT)), k = (t - beat * COUNT_BEAT) / COUNT_BEAT;
  veil(c, 0.55 * (1 - clamp((t - 1.5) / 0.3, 0, 1)));
  const sc = k < 0.15 ? 2.2 - 1.2 * ease(k / 0.15) : 1 - 0.08 * (k - 0.15);
  const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
  c.globalAlpha = a;
  c.strokeStyle = rgba(PAL.rune, 0.9 * (1 - k)); c.lineWidth = 4 * u * (1 - k);
  c.beginPath(); c.arc(cx, cy, (70 + 140 * ease(k)) * u, 0, TAU); c.stroke();
  drawWard(c, cx, cy, 92 * u, PAL.runeDeep, 24 * u, 2.5 * u, S.now * 0.6);
  c.save(); c.translate(cx, cy); c.scale(sc, sc);
  carvedTitle(c, String(3 - beat), 0, 40 * u, 120 * u, F_CARVE);
  c.restore();
  c.globalAlpha = 1;
  c.textAlign = 'center'; c.font = `600 ${13 * u}px ${F_CARVE}`; spaced(c, '', 6 * u); c.fillStyle = PAL.mist;
  T(c, 'STEADY YOUR HAND', cx, L.by + L.ih + 46 * u); spaced(c, '', 0);
}

function wrapText(c, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '', lines = [];
  for (const w of words) { const tst = line ? line + ' ' + w : w; if (c.measureText(tst).width > maxW && line) { lines.push(line); line = w; } else line = tst; }
  lines.push(line);
  lines.forEach((l, k) => T(c, l, x, y + k * lh));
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
  c.globalAlpha *= 0.4;
  drawWard(c, 0, -22 * u, 100 * u, PAL.rune, 12 * u, 2.5 * u, -S.now * 0.2);
  c.globalAlpha = ease(t * 4);
  halo(c, 0, -20 * u, 175 * u, 58 * u, 0.8);
  carvedTitle(c, 'SEALED', 0, 0, 58 * u);
  c.restore(); c.globalAlpha = 1;
  const a = ease((t - 0.35) * 3);
  c.globalAlpha = a; c.textAlign = 'center';
  const released = run.board.released;
  c.font = `italic ${18 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  T(c, run.sacrifice && released === 1 ? 'The price is paid. One walks free.' : released ? 'The seals hold. But something got out.' : 'Nothing escaped. The stone is quiet.', cx, Y(372));
  if (!released) {
    c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 4 * u); c.fillStyle = PAL.rune;
    c.shadowColor = PAL.rune; c.shadowBlur = 10 * u; T(c, '✦ FLAWLESS WARD ✦', cx, Y(404)); c.shadowBlur = 0; spaced(c, '', 0);
  } else {
    c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = '#ff7a70';
    T(c, released + (released === 1 ? ' HORROR RELEASED' : ' HORRORS RELEASED'), cx, Y(404)); spaced(c, '', 0);
  }
  c.font = `${14 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  T(c, `sanity ${run.sanity} / ${run.lv.sanity}`, cx, Y(430));
  if (S.freeOpened) { // something new waits behind the next button
    const p = 0.6 + 0.4 * Math.sin(S.now * 4);
    c.font = `700 ${14 * u}px ${F_CARVE}`; spaced(c, '', 3 * u); c.fillStyle = '#ffe0a0';
    c.shadowColor = '#ffb040'; c.shadowBlur = 14 * u * p;
    T(c, S.unlockQueue.includes('mode') ? '✦ FREE MODE IS NOW OPEN ✦' : S.unlockQueue.every(k => k.startsWith('track:')) ? '✦ NEW MUSIC ✦' : '✦ NEW IN FREE MODE ✦', cx, Y(460)); c.shadowBlur = 0; spaced(c, '', 0);
  }
  c.globalAlpha = 1;
  if (t > 0.6) {
    const bw = 250 * u;
    if (run.lv.free) {
      button(c, 'next', [cx - bw / 2, Y(486), bw, 60 * u], 'PLAY AGAIN', 22 * u, { hot: true, sub: freeSummary(S.free) + ' · boards won: ' + SAVE.freeWins }, () => afterUnlocks(restartLevel));
      button(c, 'wmenu', [cx - bw / 2, Y(560), bw / 2 - 4 * u, 46 * u], 'SETTINGS', 14 * u, {}, () => afterUnlocks(openFreeSetup));
      button(c, 'wmenu2', [cx + 4 * u, Y(560), bw / 2 - 4 * u, 46 * u], 'MENU', 14 * u, {}, () => afterUnlocks(toTitle));
      return;
    }
    if (run.lv.practice) {
      button(c, 'next', [cx - bw / 2, Y(486), bw, 60 * u], 'PLAY AGAIN', 22 * u, { hot: true, sub: 'a new practice board' }, restartLevel);
      button(c, 'wmenu', [cx - bw / 2, Y(560), bw, 46 * u], 'I AM READY', 15 * u, {}, toTitle);
      return;
    }
    button(c, 'next', [cx - bw / 2, Y(486), bw, 60 * u], 'DESCEND', 24 * u, { hot: true, sub: run.lv.n < LEVELS.length ? 'to level ' + ROMAN[run.lv.n + 1] : 'the last seal closes' }, () => afterUnlocks(nextLevel));
    button(c, 'wmenu', [cx - bw / 2, Y(560), bw, 46 * u], 'MAIN MENU', 15 * u, {}, () => afterUnlocks(toTitle));
  }
}

// TV static: a few frames of random grey snow, drawn chunky and stretched, with scanlines and a rolling band.
function staticFrames() {
  const px = Math.max(2, 2.5 * L.u), w = Math.ceil(L.W / px), h = Math.ceil(L.H / px), frames = [];
  for (let f = 0; f < 4; f++) {
    const c2 = canvas(w, h), g = c2.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let i = 0; i < w * h; i++) { const v = (Math.random() * 255) | 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); frames.push(c2);
  }
  frames.key = L.W + 'x' + L.H;
  return frames;
}
/** Static over a box (x0..x1, y0..y1) at alpha a; bright lifts it toward white (the old TV dying). */
function drawStatic(c, x0, x1, y0, y1, a, bright) {
  if (!S.staticFrames || S.staticFrames.key !== L.W + 'x' + L.H) S.staticFrames = staticFrames();
  const f = S.staticFrames[(Math.random() * 4) | 0], u = L.u, dim = SAVE.flash ? 1 : 0.55;
  c.save(); c.globalAlpha = a * dim; c.imageSmoothingEnabled = false;
  c.drawImage(f, (Math.random() * 4) | 0, (Math.random() * 4) | 0, f.width - 4, f.height - 4, x0, y0, x1 - x0, y1 - y0);
  c.imageSmoothingEnabled = true;
  c.globalAlpha = a * 0.35;  c.fillStyle = '#000'; // scanlines
  for (let y = y0; y < y1; y += 3 * u) c.fillRect(x0, y, x1 - x0, 1.2 * u);
  const band = y0 + ((S.now * 0.6) % 1) * (y1 - y0); // a slow rolling brighter band
  c.globalAlpha = a * 0.12 * dim; c.fillStyle = '#fff'; c.fillRect(x0, band, x1 - x0, 40 * u);
  if (bright > 0) { c.globalAlpha = bright * (SAVE.flash ? 0.9 : 0.35); c.fillStyle = '#fff'; c.fillRect(x0, y0, x1 - x0, y1 - y0); }
  c.restore();
}
/** The old TV clicking off: the picture squashes to a bright line, the line shrinks to a dot, the dot fades. */
function drawTvOff(c, t) {
  const u = L.u, cx = L.W / 2, cy = L.H / 2, glow = SAVE.flash ? '#ffffff' : '#b8c4c8';
  c.fillStyle = '#000'; c.fillRect(0, 0, L.W, L.H);
  if (t < LOST.squash) {                                    // squash: tall picture -> thin line, getting brighter
    const p = t / LOST.squash, h = Math.max(2 * u, L.H * Math.pow(1 - p, 2.2));
    drawStatic(c, 0, L.W, cy - h / 2, cy + h / 2, 1, p);
  } else if (t < LOST.squash + LOST.line) {                 // the line pulls in to the middle
    const p = (t - LOST.squash) / LOST.line, w = L.W * Math.pow(1 - p, 1.8) + 4 * u, h = 2.5 * u * (1 - p * 0.4);
    c.fillStyle = glow; c.shadowColor = glow; c.shadowBlur = 14 * u;
    c.fillRect(cx - w / 2, cy - h / 2, w, h); c.shadowBlur = 0;
  } else {                                                  // the last dot, fading
    const p = clamp((t - LOST.squash - LOST.line) / LOST.dot, 0, 1);
    if (p < 1) {
      const r = (3.5 - 2 * p) * u, gr = c.createRadialGradient(cx, cy, 0, cx, cy, r * 5);
      gr.addColorStop(0, glow); gr.addColorStop(0.2, SAVE.flash ? 'rgba(220,240,255,0.7)' : 'rgba(180,190,195,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = 1 - p * p; c.fillStyle = gr; c.fillRect(cx - r * 5, cy - r * 5, r * 10, r * 10); c.globalAlpha = 1;
    }
  }
}
function drawLost(c) {
  const u = L.u, cx = L.W / 2, t = S.now - S.overlayAt;
  // the mind shreds: torn slices and three claw rips across the screen
  if (t < 1.4 && SAVE.flash) {
    for (let k = 0; k < 8; k++) {
      const yy = Math.random() * L.H, hh = rand(4, 34) * u;
      c.drawImage(cv, 0, yy, L.W, hh, rand(-40, 40) * u * (1.4 - t), yy, L.W, hh);
    }
  }
  if (t < 2.2) {
    const rip = ease(clamp(t / 0.35, 0, 1)), fade = 1 - clamp((t - 1.4) / 0.8, 0, 1);
    for (let k = 0; k < 3; k++) {
      const x0 = L.W * (0.15 + k * 0.28), y0 = L.H * 0.12, x1 = x0 + L.W * 0.32, y1 = L.H * 0.12 + L.H * 0.7 * rip;
      c.globalAlpha = fade;
      c.strokeStyle = '#000'; c.lineWidth = (14 - k * 2) * u; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + (x1 - x0) * 0.3, (y0 + y1) / 2, x0 + (x1 - x0) * rip, y1); c.stroke();
      c.strokeStyle = 'rgba(200,0,20,0.85)'; c.lineWidth = (4 - k * 0.6) * u; c.stroke();
    }
    c.globalAlpha = 1;
  }
  veil(c, clamp((t - LOST.fill) / (LOST.fillEnd - LOST.fill), 0, 1) * 0.9);
  const sp = clamp((t - LOST.static) / (LOST.staticEnd - LOST.static), 0, 1); // maggots -> static
  if (t < LOST.off) {
    if (sp >= 1) { c.fillStyle = '#000'; c.fillRect(0, 0, L.W, L.H); }
    drawMaggots(c, 1 - sp * sp);
    if (sp > 0) drawStatic(c, 0, L.W, 0, L.H, sp * (0.75 + 0.25 * Math.random()), 0);
  } else drawTvOff(c, t - LOST.off);
  const a = ease((t - LOST.text) * 2);
  c.globalAlpha = a; c.textAlign = 'center';
  const j = (1.6 - Math.min(1.5, Math.max(0, t - LOST.text))) * 4 * u + 1.2 * u;
  c.font = `700 ${40 * u}px ${F_TITLE}`;
  for (const [line, yy] of [['YOUR MIND', 250], ['IS LOST', 298]]) {
    c.lineWidth = 7 * u; c.strokeStyle = '#000'; c.strokeText(line, cx, Y(yy));
    c.fillStyle = 'rgba(0,255,220,0.35)'; c.fillText(line, cx - j, Y(yy));
    c.fillStyle = '#d01020'; c.shadowColor = '#ff0010'; c.shadowBlur = 16 * u; c.fillText(line, cx + rand(-j, j) * 0.4, Y(yy)); c.shadowBlur = 0;
  }
  c.font = `italic ${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  const free = S.run.lv.practice || S.run.lv.free;
  T(c, S.run.lv.practice ? 'Only practice. Nothing was remembered.' : S.run.lv.free ? 'Free Mode. Nothing was remembered.' : 'What you released still walks.', cx, Y(346));
  if (!free) T(c, 'It will be counted.', cx, Y(370));
  c.globalAlpha = 1;
  if (t > LOST.buttons) {
    const bw = 250 * u;
    button(c, 'retry', [cx - bw / 2, Y(470), bw, 58 * u], 'TRY AGAIN', 22 * u, { hot: true, sub: S.run.lv.practice ? 'a new practice board' : S.run.lv.free ? freeSummary(S.free) : 'level ' + ROMAN[S.run.lv.n] + ', a new board' }, tryAgain);
    if (S.run.lv.free) { button(c, 'lmenu', [cx - bw / 2, Y(544), bw / 2 - 4 * u, 46 * u], 'SETTINGS', 14 * u, {}, openFreeSetup); button(c, 'lmenu2', [cx + 4 * u, Y(544), bw / 2 - 4 * u, 46 * u], 'MENU', 14 * u, {}, toTitle); }
    else button(c, 'lmenu', [cx - bw / 2, Y(544), bw, 46 * u], 'MAIN MENU', 15 * u, {}, toTitle);
  }
}
function drawMenu(c) {
  const u = L.u, cx = L.W / 2, bw = 240 * u;
  veil(c, 0.8);
  c.textAlign = 'center'; carvedTitle(c, 'PAUSED', cx, Y(200), 36 * u);
  c.font = `italic ${15 * u}px ${F_JOURNAL}`; c.fillStyle = rgba(PAL.mist, 0.7);
  T(c, 'The horrors wait. They are patient.', cx, Y(232));
  button(c, 'resume', [cx - bw / 2, Y(280), bw, 54 * u], 'RESUME', 20 * u, { hot: true }, () => { S.overlay = null; sfx('click'); });
  button(c, 'mrestart', [cx - bw / 2, Y(348), bw, 46 * u], 'RESTART LEVEL', 15 * u, { sub: null }, restartLevel);
  button(c, 'msnd', [cx - bw / 2, Y(406), bw / 2 - 4 * u, 42 * u], 'SOUND ' + (SAVE.sound ? 'ON' : 'OFF'), 12 * u, { dim: !SAVE.sound }, toggleSound);
  button(c, 'mvib', [cx + 4 * u, Y(406), bw / 2 - 4 * u, 42 * u], 'BUZZ ' + (SAVE.vibe ? 'ON' : 'OFF'), 12 * u, { dim: !SAVE.vibe }, toggleVibe);
  button(c, 'mscr', [cx - bw / 2, Y(456), bw / 2 - 4 * u, 42 * u], 'SCARES ' + SAVE.scares.toUpperCase(), 12 * u, { dim: SAVE.scares !== 'full' }, cycleScares);
  button(c, 'mfls', [cx + 4 * u, Y(456), bw / 2 - 4 * u, 42 * u], 'FLASH ' + (SAVE.flash ? 'ON' : 'OFF'), 12 * u, { dim: !SAVE.flash }, toggleFlash);
  button(c, 'mtitle', [cx - bw / 2, Y(512), bw, 46 * u], 'MAIN MENU', 15 * u, {}, toTitle);
  c.font = `italic ${12.5 * u}px ${F_JOURNAL}`; c.fillStyle = 'rgba(207,230,224,0.45)';
  T(c, 'Horrors already released stay released.', cx, Y(590));
}

function drawConfirm(c) {
  const u = L.u, cx = L.W / 2, bw = 260 * u;
  S.buttons = []; // nothing underneath can be tapped
  veil(c, 0.95);
  c.textAlign = 'center';
  c.font = `700 ${22 * u}px ${F_TITLE}`; c.fillStyle = '#ff6a60';
  T(c, 'BREAK THE SEALS?', cx, Y(240));
  c.font = `italic ${17 * u}px ${F_JOURNAL}`; c.fillStyle = PAL.bone;
  T(c, 'The seals will be broken.', cx, Y(284));
  T(c, 'All progress will be lost.', cx, Y(308));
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
  T(c, S.hold ? 'KEEP HOLDING…' : 'HOLD TO BREAK', cx, r[1] + r[3] / 2); spaced(c, '', 0); c.textBaseline = 'alphabetic';
  S.buttons.push({ id: 'hold', r, fn: () => {}, hold: true });
  if (k >= 1 && S.hold && !S.hold.done) { S.hold.done = true; sfx('release', 0.6); buzz([60, 40, 120]); S.overlay = null; resetCampaign(); startStory(); return; }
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
  T(c, 'The Deep is still being carved.', cx, Y(410));
  T(c, `Horrors released so far: ${SAVE.released}`, cx, Y(434));
  c.globalAlpha = 1;
  if (t > 0.8) button(c, 'tmenu', [cx - 125 * u, Y(500), 250 * u, 54 * u], 'MAIN MENU', 18 * u, { hot: true }, toTitle);
}

// ================================================================== input
const inRect = (r, x, y) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
const pt = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * L.dpr, (e.clientY - b.top) * L.dpr]; };

function onDown(x, y) {
  audioUnlock();
  if (S.wake) return; // the eye is open: wait
  const T = S.touch;
  T.x = T.downX = x; T.y = T.downY = y; T.down = true;
  S.press = null; S.panning = false;
  const b = [...S.buttons].reverse().find(b => inRect(b.r, x, y));
  S.pressed = b ? b.id : null;
  if (b && b.hold) { S.hold = { t0: S.now }; buzz(20); }
  if (!S.pressed && S.screen === 'play' && !busy()) {
    const cell = cellAt(x, y);
    if (cell >= 0) S.press = { cell, t0: S.now };
  }
}
function onMove(x, y) {
  const T = S.touch;
  if (!T.down) return;
  const px = T.x, py = T.y;
  T.x = x; T.y = y;
  const dist = Math.hypot(x - T.downX, y - T.downY);
  if (S.screen === 'journal' && S.jv.tab === 'entries' && (S.panning || dist > 10 * L.u)) {
    S.panning = true; S.pressed = null;
    S.jv.scroll = clamp(S.jv.scroll - (y - py), 0, S.jv.max || 0);
    return;
  }
  // a drag across a zoomed board pans it (and is never a tap)
  if (S.screen === 'play' && !S.pressed && L.z > 1.01 && (S.panning || dist > 12 * L.u)) {
    S.panning = true; S.press = null;
    L.ox += x - px; L.oy += y - py; clampView();
    return;
  }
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
  if (S.panning) { S.panning = false; S.press = null; return; }
  if (pid) {
    const b = S.buttons.find(b => b.id === pid && inRect(b.r, x, y));
    if (b && !b.hold) { if (pid !== 'intro' && pid !== 'mode' && pid !== 'menu') sfx('click'); b.fn(); }
    return;
  }
  const P = S.press; S.press = null;
  if (!P || busy()) return;
  if (cellAt(x, y) !== P.cell) return;
  tapCell(P.cell);
}
function tapCell(i) {
  S.lastAct = S.now; S.hint = null;
  const st = S.run.board.state[i];
  if (S.mode === 'seal') { if (st === HIDDEN || st === SEALED) sealCell(i); }
  else revealCell(i);
}

// two fingers pinch-zoom the board; one finger taps, or pans a zoomed board
const PTR = new Map();
function pinchInfo() { const [a, b] = [...PTR.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 }; }
function pinchStart() {
  const p = pinchInfo();
  S.pinch = { d0: p.d, z0: L.z, mx: p.mx, my: p.my };
  S.touch.down = false; S.press = null; S.pressed = null; S.panning = false;
}
function pinchMove() {
  const p = pinchInfo(), P = S.pinch;
  setZoom(P.z0 * p.d / Math.max(1, P.d0), p.mx, p.my);
  L.ox += p.mx - P.mx; L.oy += p.my - P.my; clampView();
  P.mx = p.mx; P.my = p.my;
}
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
  const [x, y] = pt(e); PTR.set(e.pointerId, [x, y]);
  if (PTR.size === 2 && S.screen === 'play' && zoomable() && !busy()) { pinchStart(); return; }
  if (PTR.size === 1) onDown(x, y);
});
cv.addEventListener('pointermove', e => {
  const [x, y] = pt(e);
  if (PTR.has(e.pointerId)) PTR.set(e.pointerId, [x, y]);
  if (S.pinch) { if (PTR.size === 2) pinchMove(); return; }
  onMove(x, y);
});
const ptrEnd = e => {
  const [x, y] = pt(e); PTR.delete(e.pointerId);
  if (S.pinch) { if (!PTR.size) S.pinch = null; return; }
  if (e.type === 'pointercancel') { S.touch.down = false; S.press = null; S.pressed = null; S.hold = null; S.panning = false; return; }
  onUp(x, y);
};
cv.addEventListener('pointerup', ptrEnd);
cv.addEventListener('pointercancel', ptrEnd);
cv.addEventListener('wheel', e => { // desktop: scroll to zoom (or scroll the journal)
  if (S.screen === 'journal' && S.jv.tab === 'entries') { e.preventDefault(); S.jv.scroll = clamp(S.jv.scroll + e.deltaY, 0, S.jv.max || 0); return; }
  if (S.screen !== 'play' || !zoomable()) return;
  e.preventDefault(); const [x, y] = pt(e);
  setZoom(L.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), x, y);
}, { passive: false });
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
  try { // one bad frame must never freeze the game on a dark screen
    if (!(window.ELDRITCH && window.ELDRITCH.frozen)) update(dt);
    draw();
  } catch (e) { if (window.console) console.error(e); }
  requestAnimationFrame(frame);
}
window.addEventListener('resize', resize);
resize();
earnTracks(); // the first track, and any earned under an older save
// redraw rune art once the bundled fonts arrive (canvas text can't use a font before it loads)
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layoutBoard());
document.addEventListener('visibilitychange', () => { if (document.hidden) last = 0; });
requestAnimationFrame(frame);

// Test hook for headless runs: step the game without real time passing.
window.ELDRITCH = {
  S, L, FX,
  step(dt, n = 1) { for (let i = 0; i < n; i++) update(dt); draw(); },
  tap(x, y) { onDown(x, y); onUp(x, y); },
  cellCenter(i) { const p = cellXY(i); return { x: p.x + L.ce / 2, y: p.y + L.ce / 2 }; },
  tapButton(id) { const b = S.buttons.find(b => b.id === id); if (!b) return false; onDown(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); onUp(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); return true; },
  unlockTap, afterUnlocks, openMusicRoom, chooseTrack, musicUpdate, startLevel, dismissIntro, startStory, storyTap, setZoom, startRecap, recapTap, startTutorial, tutGo, startRelease, relPhase, openJournal, openFreeSetup, startFree, freeStep, toTitle, newCampaign, nextLevel, restartLevel,
};
