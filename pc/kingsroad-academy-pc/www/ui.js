'use strict';
// Kingsroad Academy: the menu look (everything except the board and the pieces, which keep their own skins).
// Bold and graphic: each game has ONE strong colour, used with black and white only. Layouts lean and slant
// (nothing is centred and square), headings are tilted, buttons are parallelograms, and big black silhouettes
// of the game's pieces drift in the background. Switching games wipes the screen over in a diagonal slash.
// Loaded after audio.js / music.js and before art.js; the functions here call art.js helpers at draw time.

const UI_INK = '#0b0b0d', UI_WHITE = '#ffffff';
const F_HEAD = '"Oswald", "Roboto Condensed", sans-serif';

/** One colour per game. `deep` is the same hue, darker (halftone and bands); `on` is text drawn on `main`. */
const THEMES = {
  chess: { id: 'chess', name: 'CHESS', main: '#ffc21a', deep: '#c78600', on: UI_INK, ready: true,
    sub: '8 × 8 · THE CLASSIC', blurb: 'Learn every piece, then outplay the academy.' },
  shogi: { id: 'shogi', name: 'SHOGI', main: '#ff2a48', deep: '#a5001c', on: UI_WHITE, ready: true,
    sub: '9 × 9 · CAPTURED PIECES COME BACK', blurb: 'Japanese chess. Take a piece, then drop it back in as your own.' },
  tafl: { id: 'tafl', name: 'HNEFATAFL', main: '#1e8cff', deep: '#0a4596', on: UI_WHITE, ready: true,
    sub: '11 × 11 · ESCAPE WITH THE KING', blurb: 'The Viking board game. One side protects the king, the other hunts him.' },
  hex: { id: 'hex', name: 'HEX CHESS', main: '#16cf7f', deep: '#05794a', on: UI_INK, ready: true,
    sub: '91 HEXES · SIX DIRECTIONS', blurb: 'Chess on a board of hexagons. Bishops come in three colours.' },
};
THEMES.brandubh = THEMES.tafl; // the 7 x 7 game wears Hnefatafl's colours
THEMES.glinski = THEMES.hex;   // the hex chess rules module is called glinski
const THEME_ORDER = ['chess', 'shogi', 'tafl', 'hex'];
/** The colour every menu uses right now: the game on the board, else the game picked on the title screen. */
const uiTheme = () => (S.screen === 'game' && S.session && THEMES[S.session.variant]) || THEMES[(S.car && THEME_ORDER[S.car.i]) || 'chess'];

// ------------------------------------------------------------------ shapes
/** A parallelogram: the box (x, y, w, h) with its top edge pushed right by `sk` (negative: left). */
function slant(c, x, y, w, h, sk) {
  c.beginPath(); c.moveTo(x + sk, y); c.lineTo(x + w + sk, y); c.lineTo(x + w - sk, y + h); c.lineTo(x - sk, y + h); c.closePath();
}
/** Text in the heading face, tilted by `ang` radians, with an optional hard offset shadow and outline. */
function headText(c, s, x, y, size, opts = {}) {
  c.save(); c.translate(x, y); if (opts.ang) c.rotate(opts.ang);
  c.font = `700 ${size}px ${F_HEAD}`; c.textAlign = opts.align || 'left'; c.textBaseline = 'middle';
  if ('letterSpacing' in c) c.letterSpacing = (opts.spacing || 0) + 'px';
  if (opts.shadow) { c.fillStyle = opts.shadow; c.fillText(s, (opts.sx || 0.06) * size, (opts.sy || 0.07) * size); }
  if (opts.stroke) { c.lineJoin = 'round'; c.lineWidth = opts.strokeW || size * 0.16; c.strokeStyle = opts.stroke; c.strokeText(s, 0, 0); }
  c.fillStyle = opts.color || UI_WHITE; c.fillText(s, 0, 0);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.restore();
}
/** A word in cut-out letters: each letter on its own tilted card, alternating black and white. */
function cutoutWord(c, word, x, y, size, seed, opts = {}) {
  const r = seeded(seed); let px = x;
  c.font = `700 ${size}px ${F_HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i], w = c.measureText(ch).width + size * 0.22, h = size * 1.12;
    const inv = (i + (opts.flip ? 1 : 0)) % 2 === 1, ang = (r() - 0.5) * 0.22, dy = (r() - 0.5) * size * 0.16;
    const sc = i === 0 ? 1.18 : 0.9 + r() * 0.18;
    c.save(); c.translate(px + w / 2, y + dy); c.rotate(ang); c.scale(sc, sc);
    c.fillStyle = UI_INK; c.fillRect(-w / 2 + size * 0.06, -h / 2 + size * 0.08, w, h); // hard shadow
    c.fillStyle = inv ? UI_WHITE : UI_INK; c.fillRect(-w / 2, -h / 2, w, h);
    if (!inv) { c.strokeStyle = UI_WHITE; c.lineWidth = size * 0.05; c.strokeRect(-w / 2 + size * 0.06, -h / 2 + size * 0.06, w - size * 0.12, h - size * 0.12); }
    c.fillStyle = inv ? UI_INK : UI_WHITE; c.fillText(ch, 0, size * 0.04);
    c.restore();
    px += w * sc * 0.93;
  }
  return px - x;
}

// ------------------------------------------------------------------ the background: colour, halftone, silhouettes
const UI_CACHE = { layers: {}, sil: {} };
function uiClearCache() { UI_CACHE.layers = {}; UI_CACHE.sil = {}; }

/** The still part of a theme's background: the colour, a darker diagonal band, halftone dots, thin stripes. */
function themeLayer(id) {
  const key = `${id}:${L.W}x${L.H}`;
  if (UI_CACHE.layers[key]) return UI_CACHE.layers[key];
  const T = THEMES[id], W = L.W, H = L.H, u = L.u, c = canvas(W, H), x = c.getContext('2d');
  x.fillStyle = T.main; x.fillRect(0, 0, W, H);
  // a broad darker band, corner to corner
  x.fillStyle = T.deep; x.beginPath(); x.moveTo(0, H * 0.52); x.lineTo(W, H * 0.18); x.lineTo(W, H * 0.44); x.lineTo(0, H * 0.86); x.closePath(); x.fill();
  // halftone dots, growing towards the top right and bottom left
  const step = 9 * u;
  x.fillStyle = rgba(T.deep, 1);
  for (let yy = 0; yy < H + step; yy += step) for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < W + step; xx += step) {
    const a = clamp(1 - (xx / W + (1 - yy / H) * 0.9) / 0.9, 0, 1), b = clamp((xx / W * 0.6 + yy / H) - 1.15, 0, 1);
    const rr = step * 0.42 * Math.max(a, b * 1.4);
    if (rr > 0.6) { x.beginPath(); x.arc(xx, yy, rr, 0, Math.PI * 2); x.fill(); }
  }
  // thin black speed stripes
  x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 2 * u;
  for (let i = 0; i < 5; i++) { const o = H * (0.58 + i * 0.035); x.beginPath(); x.moveTo(0, o); x.lineTo(W, o - H * 0.34); x.stroke(); }
  // a soft vignette keeps the edges dramatic
  const vg = x.createRadialGradient(W * 0.5, H * 0.45, H * 0.2, W * 0.5, H * 0.45, H * 0.85);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
  UI_CACHE.layers[key] = c;
  return c;
}

/** A solid black silhouette of one of a game's pieces, `size` device pixels tall. */
function silhouette(kind, size) {
  size = Math.max(8, Math.round(size));
  const key = kind + ':' + size;
  if (UI_CACHE.sil[key]) return UI_CACHE.sil[key];
  let c;
  if (/^chess:/.test(kind)) {
    const src = makePieceSprite(kind.slice(6), size, 'wood');
    c = canvas(src.width, src.height); const x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  } else {
    c = canvas(size, size); const x = c.getContext('2d'), s = size;
    x.fillStyle = '#000';
    if (kind === 'shogi' || kind === 'shogiK') { // the five-sided shogi piece, with a carved stroke
      const w = s * (kind === 'shogiK' ? 0.74 : 0.62), h = s * (kind === 'shogiK' ? 0.92 : 0.8), cx = s / 2, top = (s - h) / 2;
      x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + w * 0.4, top + h * 0.2); x.lineTo(cx + w / 2, top + h); x.lineTo(cx - w / 2, top + h); x.lineTo(cx - w * 0.4, top + h * 0.2); x.closePath(); x.fill();
      x.globalCompositeOperation = 'destination-out'; x.lineWidth = s * 0.035; x.lineCap = 'round';
      x.beginPath(); x.moveTo(cx - w * 0.18, top + h * 0.42); x.lineTo(cx + w * 0.18, top + h * 0.42); x.moveTo(cx, top + h * 0.3); x.lineTo(cx, top + h * 0.82);
      x.moveTo(cx - w * 0.2, top + h * 0.62); x.lineTo(cx + w * 0.2, top + h * 0.62); x.stroke();
    } else if (kind === 'tafl' || kind === 'taflK') { // a domed Viking playing piece; the king wears a horned helmet
      const k = kind === 'taflK', w = s * (k ? 0.56 : 0.5), base = s * 0.9, cx = s / 2;
      x.beginPath(); x.moveTo(cx - w * 0.6, base); x.lineTo(cx + w * 0.6, base); x.lineTo(cx + w * 0.46, base - s * 0.08); x.lineTo(cx - w * 0.46, base - s * 0.08); x.closePath(); x.fill();
      const dt = base - s * 0.08, dh = s * (k ? 0.42 : 0.5);
      x.beginPath(); x.moveTo(cx - w / 2, dt); x.bezierCurveTo(cx - w / 2, dt - dh * 1.2, cx + w / 2, dt - dh * 1.2, cx + w / 2, dt); x.closePath(); x.fill();
      if (k) {
        const ht = dt - dh * 0.9;
        x.beginPath(); x.ellipse(cx, ht + s * 0.02, w * 0.36, s * 0.13, 0, Math.PI, 0); x.fill();
        for (const d of [-1, 1]) { x.beginPath(); x.moveTo(cx + d * w * 0.3, ht); x.quadraticCurveTo(cx + d * w * 0.75, ht - s * 0.05, cx + d * w * 0.62, ht - s * 0.28); x.quadraticCurveTo(cx + d * w * 0.55, ht - s * 0.1, cx + d * w * 0.18, ht - s * 0.02); x.closePath(); x.fill(); }
      }
    } else if (kind === 'hex') { // a hexagon tile
      x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; x[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * s * 0.46, s / 2 + Math.sin(a) * s * 0.46); } x.closePath(); x.fill();
      x.globalCompositeOperation = 'destination-out';
      x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; x[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * s * 0.36, s / 2 + Math.sin(a) * s * 0.36); } x.closePath(); x.fill();
    }
  }
  UI_CACHE.sil[key] = c;
  return c;
}

/** Which silhouettes float behind each game, as [kind, x (0..1 of width), y (0..1 of height), size (units),
 *  tilt, darkness (0..1), drift speed]. Big dark ones in front, smaller pale ones behind. */
const SILHOUETTES = {
  chess: [['chess:n', 0.86, 0.3, 300, -0.18, 0.92, 0.6], ['chess:k', 0.08, 0.86, 260, 0.14, 0.9, 0.4], ['chess:q', 0.66, 0.92, 200, -0.1, 0.55, 0.8],
    ['chess:r', 0.2, 0.36, 120, 0.2, 0.3, 1.1], ['chess:b', 0.45, 0.14, 90, -0.3, 0.25, 1.4], ['chess:p', 0.95, 0.66, 110, 0.25, 0.35, 1.0]],
  shogi: [['shogiK', 0.86, 0.3, 290, 0.16, 0.92, 0.6], ['shogi', 0.06, 0.86, 240, -0.2, 0.9, 0.4], ['shogi', 0.68, 0.92, 180, 0.12, 0.55, 0.8],
    ['shogi', 0.2, 0.36, 110, -0.25, 0.3, 1.1], ['shogi', 0.47, 0.13, 80, 0.3, 0.25, 1.4], ['shogi', 0.95, 0.66, 100, -0.1, 0.35, 1.0]],
  tafl: [['taflK', 0.86, 0.3, 300, -0.1, 0.92, 0.6], ['tafl', 0.08, 0.86, 240, 0.12, 0.9, 0.4], ['tafl', 0.68, 0.92, 180, -0.16, 0.55, 0.8],
    ['tafl', 0.2, 0.36, 110, 0.2, 0.3, 1.1], ['taflK', 0.46, 0.13, 90, -0.25, 0.25, 1.4], ['tafl', 0.95, 0.66, 100, 0.2, 0.35, 1.0]],
  hex: [['chess:n', 0.86, 0.3, 280, -0.18, 0.92, 0.6], ['hex', 0.08, 0.86, 250, 0.1, 0.9, 0.4], ['hex', 0.68, 0.92, 170, 0.3, 0.55, 0.8],
    ['chess:b', 0.2, 0.36, 110, 0.2, 0.3, 1.1], ['hex', 0.46, 0.13, 80, -0.2, 0.25, 1.4], ['chess:p', 0.95, 0.66, 100, 0.25, 0.35, 1.0]],
};
function drawSilhouettes(c, id, shift = 0) {
  const u = L.u;
  for (const [kind, fx, fy, size, tilt, dark, speed] of SILHOUETTES[id]) {
    const img = silhouette(kind, size * u), t = S.now * 0.25 * speed;
    const x = fx * L.W + Math.sin(t + fx * 7) * 6 * u + shift * speed * 0.6, y = fy * L.H + Math.cos(t * 0.8 + fy * 5) * 8 * u;
    c.save(); c.globalAlpha = dark; c.translate(x, y); c.rotate(tilt + Math.sin(t * 0.7) * 0.03);
    c.drawImage(img, -img.width / 2, -img.height / 2); c.restore();
  }
}
/** The full menu background for a game: colour layer plus drifting silhouettes. */
function drawThemeBackground(c, id, shift = 0) {
  c.drawImage(themeLayer(id), 0, 0);
  drawSilhouettes(c, id, shift);
}

/** The diagonal "slash" wipe from one game's background to another's. k: 0..1, dir: +1 (from the right) / -1. */
function drawThemeWipe(c, fromId, toId, k, dir) {
  const W = L.W, H = L.H, u = L.u, sk = H * 0.32, e = easeInOut(k);
  drawThemeBackground(c, fromId, -dir * e * 60 * u);
  // the new colour sweeps in behind a black blade with a white edge
  const span = W + sk * 2, front = dir > 0 ? W + sk - e * span : -sk + e * span;
  const poly = (off) => {
    c.beginPath();
    if (dir > 0) { c.moveTo(front + off + sk, 0); c.lineTo(W + sk * 2, 0); c.lineTo(W + sk * 2, H); c.lineTo(front + off - sk, H); }
    else { c.moveTo(-sk * 2, 0); c.lineTo(front - off + sk, 0); c.lineTo(front - off - sk, H); c.lineTo(-sk * 2, H); }
    c.closePath();
  };
  c.save(); poly(0); c.clip(); drawThemeBackground(c, toId, dir * (1 - e) * 60 * u); c.restore();
  if (k < 1) {
    c.save(); c.fillStyle = UI_INK; poly(-26 * u * dir); c.fill(); c.restore();
    c.save(); poly(-30 * u * dir); c.clip(); c.fillStyle = UI_WHITE; poly(-26 * u * dir); c.fill(); c.restore();
    c.save(); c.fillStyle = THEMES[toId].main; poly(-8 * u * dir); c.globalAlpha = 0.9; c.fill(); c.restore();
    c.save(); poly(0); c.clip(); drawThemeBackground(c, toId, dir * (1 - e) * 60 * u); c.restore();
  }
}

// ------------------------------------------------------------------ buttons
/** A slanted menu button, registered for this frame like art.js's button(). opts: hot (white, the main
 *  action), sub (a small second line in the theme colour), disabled, enter (0..1 slide-in), align. */
function uiButton(c, id, r, label, size, opts, onTap) {
  const [x, y, w, h] = r, u = L.u, T = uiTheme(), sk = opts.sk !== undefined ? opts.sk : h * 0.22;
  const pressed = S.pressed === id && !opts.disabled, off = opts.disabled;
  const enter = opts.enter === undefined ? 1 : ease(opts.enter);
  // PC: a button under the mouse lifts up off its shadow (pcHover is in art-pc.js)
  const hov = !pressed && !off && typeof pcHover === 'function' && pcHover(r);
  c.save();
  c.translate((1 - enter) * -(x + w + 40 * u), 0);
  if (pressed) c.translate(3 * u, 3 * u);
  else if (hov) c.translate(-2 * u, -2 * u);
  // hard shadow, then the plate
  if (!pressed) { c.fillStyle = opts.accent ? UI_WHITE : opts.hot ? UI_INK : rgba('#000000', 0.45); slant(c, x + (hov ? 7 : 5) * u, y + (hov ? 7 : 5) * u, w, h, sk); c.fill(); }
  const plate = pressed ? (opts.accent ? UI_WHITE : T.main) : opts.accent ? T.main : opts.hot ? UI_WHITE : UI_INK;
  c.fillStyle = plate; slant(c, x, y, w, h, sk); c.fill();
  if (!opts.hot && !opts.accent && !pressed) { c.strokeStyle = off ? 'rgba(255,255,255,0.15)' : rgba(UI_WHITE, 0.9); c.lineWidth = 1.5 * u; slant(c, x + 4 * u, y + 4 * u, w - 8 * u, h - 8 * u, sk * 0.85); c.stroke(); }
  const ink = pressed ? (opts.accent ? UI_INK : T.on) : opts.accent ? T.on : opts.hot ? UI_INK : off ? 'rgba(255,255,255,0.3)' : UI_WHITE;
  const lx = opts.align === 'center' ? x + w / 2 : x + 18 * u + sk * 0.3, ly = opts.sub ? y + h * 0.4 : y + h / 2;
  headText(c, label, lx, ly + 1 * u, size, { color: ink, align: opts.align === 'center' ? 'center' : 'left', spacing: size * 0.04 });
  if (opts.sub) text(c, opts.sub, opts.align === 'center' ? x + w / 2 : lx + 1 * u, y + h * 0.78, 10 * u, { font: F_UI, weight: 600, align: opts.align === 'center' ? 'center' : 'left', color: pressed ? T.on : opts.hot ? T.deep : off ? 'rgba(255,255,255,0.3)' : T.main, spacing: 0.6 * u });
  c.restore();
  S.buttons.push({ id, r, fn: onTap, disabled: off });
}

/** A small black tag with white words, tilted: labels on top of the colour field. Returns its width. */
function uiTag(c, s, x, y, size, opts = {}) {
  c.save(); c.font = `700 ${size}px ${F_HEAD}`;
  if ('letterSpacing' in c) c.letterSpacing = size * 0.08 + 'px';
  const w = c.measureText(s).width + size * 1.1, h = size * 1.7;
  c.translate(x, y); c.rotate(opts.ang || 0);
  const bx = opts.align === 'right' ? -w : opts.align === 'center' ? -w / 2 : 0;
  c.fillStyle = opts.bg || UI_INK; slant(c, bx, -h / 2, w, h, h * 0.18); c.fill();
  c.fillStyle = opts.color || UI_WHITE; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(s, bx + w / 2 + size * 0.04, size * 0.04);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.restore();
  return w;
}

// ------------------------------------------------------------------ cards, headers and small parts
/** A slanted card. state: 'on' (white, theme-coloured hard shadow), 'off' (black, white inner line),
 *  'locked' (black, faded, hatched), 'accent' (theme colour, white shadow). */
function uiCard(c, x, y, w, h, state, sk) {
  const u = L.u, T = uiTheme();
  sk = sk === undefined ? Math.min(h * 0.12, 10 * u) : sk;
  const shadow = state === 'on' ? T.main : state === 'accent' ? UI_WHITE : 'rgba(0,0,0,0.45)';
  c.fillStyle = shadow; slant(c, x + 6 * u, y + 6 * u, w, h, sk); c.fill();
  c.fillStyle = state === 'on' ? UI_WHITE : state === 'accent' ? T.main : state === 'locked' ? '#18181c' : UI_INK;
  slant(c, x, y, w, h, sk); c.fill();
  if (state === 'off') { c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.5 * u; slant(c, x + 4 * u, y + 4 * u, w - 8 * u, h - 8 * u, sk * 0.8); c.stroke(); }
  if (state === 'locked') {
    c.save(); slant(c, x, y, w, h, sk); c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 6 * u;
    for (let d = -h; d < w + h; d += 16 * u) { c.beginPath(); c.moveTo(x + d, y + h); c.lineTo(x + d + h, y); c.stroke(); }
    c.restore();
  }
}
/** Ink for text on a card in that state: [main text, soft text]. */
function uiInk(state) {
  return state === 'on' ? [UI_INK, 'rgba(11,11,13,0.7)'] : state === 'accent' ? [uiTheme().on, rgba(uiTheme().on === UI_INK ? '#0b0b0d' : '#ffffff', 0.75)]
    : state === 'locked' ? ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.35)'] : [UI_WHITE, 'rgba(255,255,255,0.7)'];
}
/** A screen title: huge tilted words on a black slab, top left, with a tag under it. */
function uiHeader(c, title, sub, y, enterK = 1) {
  const u = L.u, T = uiTheme(), W = L.W, sz = 44 * u, e = ease(enterK);
  c.save(); c.translate(-(1 - e) * W * 0.6, 0);
  c.fillStyle = UI_INK; slant(c, -20 * u, y - sz * 0.62, W * 0.78, sz * 1.22, -sz * 0.16); c.fill();
  c.fillStyle = T.main; slant(c, -20 * u, y + sz * 0.6, W * 0.62, 4 * u, -2 * u); c.fill();
  headText(c, title, 96 * u, y, sz, { ang: -0.05, color: UI_WHITE, shadow: T.deep, spacing: 1 * u });
  if (sub) uiTag(c, sub, 100 * u, y + sz * 0.92, 10 * u, { ang: -0.05, bg: UI_WHITE, color: UI_INK });
  c.restore();
}
/** The ◂ back chip, top left. */
function uiBack(c, id, label, x, y, onTap) {
  const u = L.u, w = 70 * u, h = 30 * u, pr = S.pressed === id;
  c.save(); if (pr) c.translate(2 * u, 2 * u);
  c.fillStyle = 'rgba(0,0,0,0.45)'; slant(c, x + 3 * u, y + 3 * u, w, h, 5 * u); c.fill();
  c.fillStyle = pr ? uiTheme().main : UI_WHITE; slant(c, x, y, w, h, 5 * u); c.fill();
  headText(c, '◂ ' + label, x + w / 2, y + h / 2 + 1 * u, 13 * u, { align: 'center', color: UI_INK, spacing: 1 * u });
  c.restore();
  S.buttons.push({ id, r: [x - 6 * u, y - 6 * u, w + 12 * u, h + 12 * u], fn: onTap });
}
/** A white padlock with a black outline. */
function uiLock(c, x, y, s) {
  c.save(); c.translate(x, y);
  c.lineWidth = s * 0.32; c.strokeStyle = UI_INK; c.beginPath(); c.arc(0, -s * 0.3, s * 0.48, Math.PI, 0); c.stroke();
  c.lineWidth = s * 0.18; c.strokeStyle = UI_WHITE; c.beginPath(); c.arc(0, -s * 0.3, s * 0.48, Math.PI, 0); c.stroke();
  c.fillStyle = UI_INK; c.fillRect(-s * 0.82, -s * 0.38, s * 1.64, s * 1.3);
  c.fillStyle = UI_WHITE; c.fillRect(-s * 0.7, -s * 0.26, s * 1.4, s * 1.06);
  c.fillStyle = UI_INK; c.beginPath(); c.arc(0, s * 0.18, s * 0.16, 0, Math.PI * 2); c.fill(); c.fillRect(-s * 0.06, s * 0.2, s * 0.12, s * 0.36);
  c.restore();
}
/** A short message strip near the bottom (after a tap): black, slanted, with a coloured edge when good. */
function uiPop(c, pop) {
  if (!pop || S.now - pop.t0 > 2.6) return;
  const u = L.u, W = L.W, T = uiTheme(), a = Math.min(1, (2.6 - (S.now - pop.t0)) * 3, (S.now - pop.t0) * 8), y = L.H - L.safeBottom - 64 * u;
  c.save(); c.globalAlpha = a;
  c.font = `700 ${14 * u}px ${F_HEAD}`; const w = Math.min(W - 24 * u, c.measureText(pop.text).width + 44 * u);
  c.fillStyle = pop.good ? T.main : UI_WHITE; slant(c, W / 2 - w / 2 + 5 * u, y - 18 * u + 5 * u, w, 36 * u, 7 * u); c.fill();
  c.fillStyle = UI_INK; slant(c, W / 2 - w / 2, y - 18 * u, w, 36 * u, 7 * u); c.fill();
  headText(c, pop.text, W / 2, y + 1 * u, 14 * u, { align: 'center', color: UI_WHITE, spacing: 0.5 * u });
  c.restore();
}
/** Strength pips: n of 4 slanted bars filled. */
function uiPips(c, x, y, n, total, onColor, offColor) {
  const u = L.u;
  for (let k = 0; k < total; k++) { c.fillStyle = k < n ? onColor : offColor; slant(c, x + k * 13 * u, y - (5 + k * 2) * u, 9 * u, (10 + k * 4) * u, 2 * u); c.fill(); }
}

// ------------------------------------------------------------------ the play screens (board, lessons)
/** The background behind the board: mostly black so the board stands out, with the game's colour in
 *  slashes across the top and bottom, halftone dots, and big faint silhouettes tinted in the colour. */
function playLayer(id) {
  const key = `play:${id}:${L.W}x${L.H}`;
  if (UI_CACHE.layers[key]) return UI_CACHE.layers[key];
  const T = THEMES[id], W = L.W, H = L.H, u = L.u, c = canvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#121216'; x.fillRect(0, 0, W, H);
  // big faint silhouettes in the colour
  for (const [kind, fx, fy, size, tilt] of SILHOUETTES[id]) {
    const img = silhouette(kind, size * u), t = canvas(img.width, img.height), tx = t.getContext('2d');
    tx.drawImage(img, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = T.main; tx.fillRect(0, 0, t.width, t.height);
    x.save(); x.globalAlpha = 0.07; x.translate(fx * W, fy * H); x.rotate(tilt); x.drawImage(t, -t.width / 2, -t.height / 2); x.restore();
  }
  // halftone dots, thick in the corners
  const step = 9 * u; x.fillStyle = rgba(T.main, 0.16);
  for (let yy = 0; yy < H + step; yy += step) for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < W + step; xx += step) {
    const a = clamp(1 - (xx / W + yy / H * 1.6) / 0.7, 0, 1), b = clamp((1 - xx / W) * 0.6 + yy / H - 1.05, 0, 1);
    const rr = step * 0.45 * Math.max(a, b * 1.6);
    if (rr > 0.6) { x.beginPath(); x.arc(xx, yy, rr, 0, Math.PI * 2); x.fill(); }
  }
  // the colour slashes: one behind the top bar, one across the bottom corner
  const top = L.top !== undefined ? L.top : 0;
  x.fillStyle = T.main; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 0.72, 0); x.lineTo(W * 0.5, top + 46 * u); x.lineTo(0, top + 46 * u); x.closePath(); x.fill();
  x.fillStyle = T.deep; x.beginPath(); x.moveTo(W * 0.72, 0); x.lineTo(W * 0.8, 0); x.lineTo(W * 0.58, top + 46 * u); x.lineTo(W * 0.5, top + 46 * u); x.closePath(); x.fill();
  x.fillStyle = T.main; x.beginPath(); x.moveTo(W, H); x.lineTo(W * 0.35, H); x.lineTo(W, H - 120 * u); x.closePath(); x.fill();
  x.fillStyle = T.deep; x.beginPath(); x.moveTo(W * 0.35, H); x.lineTo(W * 0.27, H); x.lineTo(W, H - 136 * u); x.lineTo(W, H - 120 * u); x.closePath(); x.fill();
  // thin speed stripes
  x.strokeStyle = rgba(T.main, 0.2); x.lineWidth = 2 * u;
  for (let i = 0; i < 4; i++) { const o = H * (0.08 + i * 0.03); x.beginPath(); x.moveTo(W, o); x.lineTo(W * 0.6, o + H * 0.2); x.stroke(); }
  UI_CACHE.layers[key] = c;
  return c;
}

/** A small slanted chip (like the back chip) with any label. `dark`: black with white words. */
function uiChip(c, id, label, x, y, w, onTap, opts = {}) {
  const u = L.u, h = opts.h || 30 * u, pr = S.pressed === id && !opts.disabled, T = uiTheme();
  c.save(); if (pr) c.translate(2 * u, 2 * u);
  if (!pr) { c.fillStyle = opts.dark ? T.main : 'rgba(0,0,0,0.5)'; slant(c, x + 3 * u, y + 3 * u, w, h, 5 * u); c.fill(); }
  c.fillStyle = pr ? T.main : opts.dark ? UI_INK : UI_WHITE; slant(c, x, y, w, h, 5 * u); c.fill();
  headText(c, label, x + w / 2, y + h / 2 + 1 * u, opts.size || 13 * u, { align: 'center', color: pr ? T.on : opts.dark ? (opts.disabled ? 'rgba(255,255,255,0.3)' : UI_WHITE) : UI_INK, spacing: 1 * u });
  c.restore();
  S.buttons.push({ id, r: [x - 6 * u, y - 6 * u, w + 12 * u, h + 12 * u], fn: onTap, disabled: opts.disabled });
}

/** The big "show" word (COMPLETE, CHECKMATE...): heavy tilted letters that slam in one by one,
 *  each a little bigger or smaller, white with a black outline and a hard shadow in the colour.
 *  t: seconds since the show began (letters start at `delay`). */
function slamWord(c, word, cx, cy, size, t, opts = {}) {
  const u = L.u, T = uiTheme(), r = seeded(opts.seed || 3), delay = opts.delay || 0;
  c.save(); c.font = `700 ${size}px ${F_HEAD}`;
  const sizes = [...word].map((ch, i) => i === 0 ? 1.2 : 0.86 + r() * 0.24), tilts = [...word].map(() => (r() - 0.5) * 0.18);
  const ws = [...word].map((ch, i) => c.measureText(ch).width * sizes[i] * 0.98), total = ws.reduce((a, b) => a + b, 0);
  let x = cx - total / 2;
  for (let i = 0; i < word.length; i++) {
    const lt = clamp((t - delay - i * 0.05) / 0.16, 0, 1);
    if (lt > 0) {
      const sc = sizes[i] * (1 + 1.6 * (1 - ease(lt)));
      c.save(); c.translate(x + ws[i] / 2, cy + (i % 2 ? 2 : -2) * u); c.rotate((opts.ang || -0.06) + tilts[i]); c.scale(sc, sc); c.globalAlpha = lt;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = opts.shadow || T.main; c.fillText(word[i], size * 0.07, size * 0.08);
      c.lineJoin = 'round'; c.lineWidth = size * 0.14; c.strokeStyle = UI_INK; c.strokeText(word[i], 0, 0);
      c.fillStyle = opts.color || UI_WHITE; c.fillText(word[i], 0, 0);
      c.restore();
    }
    x += ws[i];
  }
  c.restore();
}

/** A broad diagonal band of colour swept across the screen behind a show (k: 0..1 to grow in). */
function showBand(c, cy, h, k, color, ang = -0.12) {
  const W = L.W, e = ease(k);
  c.save(); c.translate(W / 2, cy); c.rotate(ang);
  c.fillStyle = UI_INK; c.fillRect(-W, -h / 2 - h * 0.16, W * 2 * e, h * 1.32);
  c.fillStyle = color; c.fillRect(W - W * 2 * e, -h / 2, W * 2 * e, h);
  c.restore();
}

/** Slanted step pips for lesson progress: done (colour), current (white, pulsing), ahead (outline). */
function uiStepPips(c, cx, y, n, cur, doneTo) {
  const u = L.u, T = uiTheme(), gap = Math.min(24 * u, (L.bw - 40 * u) / n), w = gap - 6 * u, x0 = cx - (gap * n - 6 * u) / 2;
  for (let k = 0; k < n; k++) {
    const x = x0 + k * gap, isCur = k === cur, done = k < doneTo, h = (isCur ? 12 : 8) * u * (isCur ? 1 + 0.15 * Math.sin(S.now * 6) : 1);
    if (done || isCur) { c.fillStyle = UI_INK; slant(c, x + 2 * u, y - h / 2 + 2 * u, w, h, 2 * u); c.fill(); }
    c.fillStyle = done ? T.main : isCur ? UI_WHITE : 'rgba(255,255,255,0.08)'; slant(c, x, y - h / 2, w, h, 2 * u); c.fill();
    if (!done && !isCur) { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1 * u; slant(c, x, y - h / 2, w, h, 2 * u); c.stroke(); }
  }
}

/** A silhouette filled with one colour (white kings on black, and so on). */
function tintSil(kind, size, color) {
  const key = 'tint:' + kind + ':' + Math.round(size) + ':' + color;
  if (UI_CACHE.sil[key]) return UI_CACHE.sil[key];
  const img = silhouette(kind, size), c = canvas(img.width, img.height), x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return (UI_CACHE.sil[key] = c);
}
