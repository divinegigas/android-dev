'use strict';
// Kingsroad Academy PC: the parts only the PC version has. Loaded last (after art.js and art-lan.js).
//  - A wide window: the phone layout stands in a column in the middle (art.js resize() works out L.offX and the
//    column width L.W), and the space either side is filled with the game's colour, halftone dots, huge black
//    piece silhouettes and the game's name (pcSides). It fades to the next game's colours when you switch.
//  - Mouse: a hand pointer over anything you can click, menu buttons lift under the pointer (ui.js), the mouse
//    wheel scrolls the campaign map and the move list.
//  - SETTINGS (the gear chip on the title screen): windowed / fullscreen, window size, sound and music, ADD TO
//    STEAM and QUIT.
//  - The desktop app (desktop/main.js + preload.js) gives the page window.kingsroadDesktop:
//      isFullscreen(), setFullscreen(on), setWindowSize(w, h), quit(), addToSteam(art) -> Promise<{ ok, message }>
//    and window.KingsroadLanDesktop (LAN play, the same shape as the Android plugin; see net.js).
//    In a browser both are missing and the settings say what needs the app.

const DESKTOP = (typeof window !== 'undefined' && window.kingsroadDesktop) || null;
const RESOLUTIONS = [[1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440]]; // window sizes offered
S.mouse = { x: -1, y: -1, on: false };
S.pcSide = { id: null, from: null, t0: -9 };

// ------------------------------------------------------------------ the sides of a wide window
const PC_SIDES = { key: '', layers: {} };
/** The picture either side of the column for one game: built once per window size. */
function pcSideLayer(id) {
  const key = `${L.fullW}x${L.H}:${L.offX}`;
  if (PC_SIDES.key !== key) { PC_SIDES.key = key; PC_SIDES.layers = {}; }
  if (PC_SIDES.layers[id]) return PC_SIDES.layers[id];
  const T = THEMES[id], Wf = L.fullW, H = L.H, ox = L.offX, cw = L.W, u = L.u;
  const c = canvas(Wf, H), x = c.getContext('2d');
  x.fillStyle = '#0e0e11'; x.fillRect(0, 0, Wf, H);
  // a broad band of the game's colour, corner to corner, with a darker band and a white edge under it
  const band = (y0, y1, th) => { x.beginPath(); x.moveTo(0, y0); x.lineTo(Wf, y1); x.lineTo(Wf, y1 + th); x.lineTo(0, y0 + th); x.closePath(); };
  x.fillStyle = T.main; band(H * 0.5, H * 0.08, H * 0.3); x.fill();
  x.fillStyle = T.deep; band(H * 0.8, H * 0.38, H * 0.07); x.fill();
  x.fillStyle = UI_WHITE; band(H * 0.87, H * 0.45, Math.max(2, 3 * u)); x.fill();
  // halftone dots in the colour, growing towards the outer edges
  const step = 12 * u; x.fillStyle = T.main;
  for (let yy = 0; yy < H + step; yy += step) {
    for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < Wf + step; xx += step) {
      const d = xx < ox ? 1 - xx / ox : xx > ox + cw ? (xx - ox - cw) / (Wf - ox - cw) : 0;
      const r = step * 0.42 * clamp(d * 1.2 - 0.15, 0, 1) * (0.55 + 0.45 * (yy / H));
      if (r > 0.4) { x.beginPath(); x.arc(xx, yy, r, 0, Math.PI * 2); x.fill(); }
    }
  }
  if (ox > 40 * u) {
    // huge black silhouettes of the game's pieces, one each side
    const kinds = (SILHOUETTES[id] || SILHOUETTES.chess).map(s => s[0]);
    const big = Math.min(ox * 1.1, H * 0.62);
    [[kinds[0], ox * 0.42, H * 0.56, -0.16], [kinds[1], Wf - ox * 0.42, H * 0.42, 0.14]].forEach(([kind, sx, sy, tilt]) => {
      const img = silhouette(kind, big);
      x.save(); x.translate(sx, sy); x.rotate(tilt); x.globalAlpha = 0.85; x.drawImage(img, -img.width / 2, -img.height / 2); x.restore();
    });
    // the game's name running up the left side, the academy's down the right, as outlines
    const name = (s, sx, ang) => {
      x.save(); x.translate(sx, H / 2); x.rotate(ang);
      let size = Math.min(ox * 0.34, 150 * u);
      x.font = `700 ${size}px ${F_HEAD}`;
      const w = x.measureText(s).width; if (w > H * 0.92) { size *= H * 0.92 / w; x.font = `700 ${size}px ${F_HEAD}`; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      if ('letterSpacing' in x) x.letterSpacing = size * 0.06 + 'px';
      x.lineWidth = Math.max(1.5, size * 0.03); x.strokeStyle = 'rgba(255,255,255,0.32)'; x.strokeText(s, 0, 0);
      x.restore();
    };
    name(T.name, ox * 0.14, -Math.PI / 2);
    name('KINGSROAD ACADEMY', Wf - ox * 0.14, Math.PI / 2);
  }
  // darker towards the outer edges
  const vg = x.createLinearGradient(0, 0, Wf, 0);
  vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(ox / Wf * 0.9, 'rgba(0,0,0,0)');
  vg.addColorStop(1 - ox / Wf * 0.9, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  x.fillStyle = vg; x.fillRect(0, 0, Wf, H);
  // the column's edges: a hard black shadow, a thick black bar and a thin white line
  x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(ox - 22 * u, 0, 22 * u, H); x.fillRect(ox + cw, 0, 22 * u, H);
  x.fillStyle = UI_INK; x.fillRect(ox - 8 * u, 0, 8 * u, H); x.fillRect(ox + cw, 0, 8 * u, H);
  x.fillStyle = UI_WHITE; x.fillRect(ox - 11 * u, 0, 2 * u, H); x.fillRect(ox + cw + 9 * u, 0, 2 * u, H);
  PC_SIDES.layers[id] = c;
  return c;
}

/** Paints the sides (whole window, before the column is drawn). Fades to the new game's colours on a switch. */
function pcDrawSides(c) {
  if (!(L.offX > 0)) return;
  const id = (S.screen === 'title' && S.car) ? THEME_ORDER[S.car.i] : uiTheme().id, P = S.pcSide;
  const fam = THEMES[id] ? THEMES[id].id : 'chess';
  if (P.id !== fam) { P.from = P.id; P.id = fam; P.t0 = S.now; }
  const k = P.from ? clamp((S.now - P.t0) / 0.35, 0, 1) : 1;
  if (k < 1) c.drawImage(pcSideLayer(P.from), 0, 0);
  c.save(); c.globalAlpha = k; c.drawImage(pcSideLayer(P.id), 0, 0); c.restore();
}

// ------------------------------------------------------------------ mouse
const pcInRect = (r, px, py) => px >= r[0] && px <= r[0] + r[2] && py >= r[1] && py <= r[1] + r[3];
/** Is the mouse over this rectangle (column coordinates)? Used by ui.js to lift buttons. */
function pcHover(r) { return !!(S.mouse.on && !S.touch.down && pcInRect(r, S.mouse.x, S.mouse.y)); }
// buttons that only catch taps behind a panel don't count as "something to click"
const PC_PASSIVE = /(_bg|_close_bg|^v_)$|^v_/;
/** A hand over anything clickable (buttons, and the board when it's your move), else the normal arrow. */
function pcUpdateCursor() {
  const M = S.mouse;
  let cur = 'default';
  if (S.drag && S.drag.moved) cur = 'grabbing';
  else if (M.on) {
    const b = hitButton(M.x, M.y);
    if (b && !b.disabled && !PC_PASSIVE.test(b.id)) cur = 'pointer';
    else if (S.screen === 'game' && L.grid && cellAt(M.x, M.y) >= 0 && typeof humanTurn === 'function' && humanTurn() && !S.over) cur = 'pointer';
  }
  if (cv.style.cursor !== cur) cv.style.cursor = cur;
}
cv.addEventListener('pointermove', e => { const [x, y] = pt(e); S.mouse.x = x; S.mouse.y = y; S.mouse.on = e.pointerType === 'mouse' || e.pointerType === undefined; });
cv.addEventListener('pointerleave', () => { S.mouse.on = false; });
/** The mouse wheel scrolls the campaign map and the move list. */
function pcWheel(dy) {
  const d = dy * (L.dpr || 1);
  if (S.list) { S.list.scroll = Math.max(0, S.list.scroll + d); return true; } // drawMoveList clamps the end
  if (S.screen === 'map' && S.map && !S.map.reward) { S.map.scroll = clamp(S.map.scroll + d, 0, mapLayout().maxScroll); return true; }
  return false;
}
cv.addEventListener('wheel', e => { if (pcWheel(e.deltaY || 0) && e.preventDefault) e.preventDefault(); }, { passive: false });

// ------------------------------------------------------------------ settings
function pcOpenSettings() { S.screen = 'settings'; S.pcSet = { t0: S.now }; S.pcMsg = null; S.setup = null; S.pick = null; sfx('click'); }
function pcCloseSettings() { S.screen = 'title'; S.pcMsg = null; sfx('tick'); }
function pcIsFullscreen() {
  if (DESKTOP && DESKTOP.isFullscreen) return !!DESKTOP.isFullscreen();
  return typeof document !== 'undefined' && !!document.fullscreenElement;
}
function pcSetFullscreen(on) {
  SAVE.fullscreen = !!on; saveNow(); sfx('tick');
  if (DESKTOP && DESKTOP.setFullscreen) { DESKTOP.setFullscreen(!!on); return; }
  const blocked = () => { S.pcMsg = 'THE BROWSER BLOCKED FULLSCREEN HERE · TRY F11'; };
  try {
    const de = document.documentElement;
    const pr = on ? (de.requestFullscreen ? de.requestFullscreen() : (blocked(), null)) : (document.fullscreenElement && document.exitFullscreen ? document.exitFullscreen() : null);
    if (pr && pr.catch) pr.catch(blocked);
  } catch (e) { blocked(); }
}
function pcResIndex() { return Math.max(0, RESOLUTIONS.findIndex(r => SAVE.res && r[0] === SAVE.res[0] && r[1] === SAVE.res[1])); }
function pcSetResolution(i) {
  SAVE.res = RESOLUTIONS[clamp(i, 0, RESOLUTIONS.length - 1)].slice(); saveNow(); sfx('tick');
  if (DESKTOP && DESKTOP.setWindowSize && !pcIsFullscreen()) DESKTOP.setWindowSize(SAVE.res[0], SAVE.res[1]);
}
function pcAddToSteam() {
  if (!DESKTOP || !DESKTOP.addToSteam) { S.pcMsg = 'ADD TO STEAM WORKS IN THE DESKTOP APP'; sfx('nope', 0.5); return; }
  S.pcMsg = 'ADDING TO STEAM…';
  let art = {};
  try { art = pcSteamArtwork(); } catch (e) { art = {}; }
  Promise.resolve(DESKTOP.addToSteam(art)).then(r => {
    S.pcMsg = (r && r.message) || (r && r.ok ? 'ADDED! OPEN STEAM TO SEE IT' : 'COULD NOT ADD TO STEAM');
    if (r && r.ok) sfx('fanfare', 0.6);
    else sfx('nope', 0.5);
  }).catch(e => { S.pcMsg = 'COULD NOT ADD TO STEAM: ' + String(e && e.message || e).toUpperCase().slice(0, 40); });
}
function pcQuit() { if (DESKTOP && DESKTOP.quit) { sfx('click'); DESKTOP.quit(); } }

function pcDrawSettings(c) {
  const u = L.u, W = L.W, H = L.H, T = uiTheme(), St = S.pcSet || (S.pcSet = { t0: S.now });
  const top = L.safeTop + Math.max(0, (H - L.safeTop - L.safeBottom - 740 * u) / 2);
  drawThemeBackground(c, T.id);
  uiHeader(c, 'SETTINGS', DESKTOP ? 'PC VERSION' : 'PC VERSION · IN A BROWSER', top + 50 * u, (S.now - St.t0) / 0.3);
  uiBack(c, 'set_back', 'MENU', 12 * u, top + 10 * u, pcCloseSettings);
  const appear = i => ease((S.now - St.t0 - i * 0.05) / 0.28);
  const x0 = 18 * u, fw = W - 36 * u;
  let y = top + 122 * u;
  const label = (s, i) => { c.save(); c.globalAlpha = appear(i); uiTag(c, s, x0, y, 11 * u, { ang: -0.04, bg: UI_WHITE, color: UI_INK }); c.restore(); y += 18 * u; };

  // display: windowed or fullscreen
  label('DISPLAY', 0);
  const full = pcIsFullscreen(), bw = (fw - 12 * u) / 2;
  uiButton(c, 'set_windowed', [x0, y, bw, 44 * u], 'WINDOWED', 18 * u, { hot: !full, enter: appear(1) }, () => pcSetFullscreen(false));
  uiButton(c, 'set_full', [x0 + bw + 12 * u, y, bw, 44 * u], 'FULLSCREEN', 18 * u, { hot: full, enter: appear(1) }, () => pcSetFullscreen(true));
  y += 62 * u;

  // window size: only the desktop app can size its window
  label('WINDOW SIZE', 2);
  const ri = pcResIndex(), canRes = !!(DESKTOP && DESKTOP.setWindowSize) && !full;
  uiChip(c, 'set_res_down', '◂', x0, y + 4 * u, 44 * u, () => pcSetResolution(ri - 1), { dark: true, disabled: !canRes || ri <= 0 });
  uiChip(c, 'set_res_up', '▸', x0 + fw - 50 * u, y + 4 * u, 44 * u, () => pcSetResolution(ri + 1), { dark: true, disabled: !canRes || ri >= RESOLUTIONS.length - 1 });
  const res = canRes ? SAVE.res : [Math.round(window.innerWidth || 0), Math.round(window.innerHeight || 0)];
  headText(c, `${res[0]} × ${res[1]}`, x0 + fw / 2, y + 19 * u, 24 * u, { align: 'center', color: canRes ? UI_WHITE : 'rgba(255,255,255,0.5)', spacing: 1 * u, shadow: canRes ? UI_INK : null });
  y += 44 * u;
  text(c, !DESKTOP ? 'IN A BROWSER THE GAME FILLS THE WINDOW' : full ? "FULLSCREEN USES YOUR SCREEN'S OWN SIZE" : 'F11 SWITCHES FULLSCREEN ANY TIME',
    x0 + fw / 2, y, 10 * u, { font: F_UI, weight: 600, color: T.on === UI_INK ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.75)', spacing: 0.8 * u });
  y += 22 * u;

  // sound
  label('SOUND', 3);
  [['sound', 'SOUND'], ['music', 'MUSIC']].forEach(([key, name], i) => {
    uiButton(c, 'set_pc_' + key, [x0 + i * (bw + 12 * u), y, bw, 44 * u], `${name} ${SAVE[key] ? 'ON' : 'OFF'}`, 18 * u, { hot: SAVE[key], enter: appear(4) }, () => {
      SAVE[key] = !SAVE[key]; saveNow(); sfx('click');
      if (key === 'music') { audioUnlock(); musicApply(); }
    });
  });
  y += 62 * u;

  // steam
  label('STEAM', 5);
  uiButton(c, 'set_steam', [x0, y, fw, 56 * u], 'ADD TO STEAM', 23 * u, { hot: true, sub: 'PUTS THE GAME IN YOUR LIBRARY, WITH ITS OWN ARTWORK', enter: appear(6) }, pcAddToSteam);
  y += 66 * u;
  text(c, 'CLOSE STEAM FIRST · OPEN IT AGAIN TO SEE THE GAME', x0 + fw / 2, y, 10 * u, { font: F_UI, weight: 600, color: T.on === UI_INK ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.75)', spacing: 0.8 * u });
  y += 20 * u;
  if (S.pcMsg) {
    uiCard(c, x0, y, fw, 40 * u, 'off', 6 * u);
    headText(c, S.pcMsg, x0 + fw / 2, y + 20 * u, 13 * u, { align: 'center', color: rgba('#ffffff', 0.75 + 0.25 * Math.sin(S.now * 6)), spacing: 0.5 * u });
  }
  // quit (the desktop app only: fullscreen has no close button)
  if (DESKTOP && DESKTOP.quit) uiButton(c, 'set_quit', [x0, top + 640 * u, 150 * u, 40 * u], 'QUIT GAME', 17 * u, { enter: appear(8) }, pcQuit);
  headText(c, 'ESC · BACK', W - 18 * u, top + 664 * u, 11 * u, { align: 'right', color: T.on === UI_INK ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.6)', spacing: 2 * u });
}

// ------------------------------------------------------------------ Steam library artwork
/** KINGSROAD in cut-out letters with an ACADEMY tag, centred on (cx, cy), about `width` wide. */
function pcLogo(c, cx, cy, width) {
  const probe = canvas(8, 8).getContext('2d');
  const w100 = cutoutWord(probe, 'KINGSROAD', 0, 0, 100, 7) || 520;
  const size = 100 * width / w100;
  c.save(); c.translate(cx - width / 2, cy); c.rotate(-0.06);
  cutoutWord(c, 'KINGSROAD', 0, 0, size, 7);
  uiTag(c, 'ACADEMY', width * 0.46, size * 1.02, size * 0.36, { bg: UI_WHITE, color: UI_INK });
  c.restore();
}
/** The four games' kings: chess, shogi, Hnefatafl and a hex chess knight, drawn sharp at this size. */
function pcCoverPieces(n) {
  return [makePieceSprite('K', n, 'wood'), makeShogiSprite('K', n, true), makeTaflSprite('k', n), makePieceSprite('n', n, 'wood')];
}
/** A piece with a hard black shadow, like the menus. */
function pcPiece(c, img, x, y, s, tilt) {
  c.save(); c.translate(x, y); c.rotate(tilt);
  const sh = canvas(img.width, img.height), sx = sh.getContext('2d');
  sx.drawImage(img, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = UI_INK; sx.fillRect(0, 0, sh.width, sh.height);
  c.drawImage(sh, -s / 2 + s * 0.06, -s / 2 + s * 0.06, s, s);
  c.drawImage(img, -s / 2, -s / 2, s, s);
  c.restore();
}
/** Four slanted bands in the games' colours, side by side (wide) or stacked (tall), with halftone dots. */
function pcBands(c, w, h, tall) {
  const ids = THEME_ORDER, n = ids.length;
  c.fillStyle = UI_INK; c.fillRect(0, 0, w, h);
  ids.forEach((id, i) => {
    const T = THEMES[id];
    c.beginPath();
    if (!tall) { const sk = h * 0.16, a = i * w / n, b = (i + 1) * w / n; c.moveTo(a + sk, 0); c.lineTo(b + sk, 0); c.lineTo(b - sk, h); c.lineTo(a - sk, h); }
    else { const sk = w * 0.08, a = i * h / n, b = (i + 1) * h / n; c.moveTo(0, a + sk); c.lineTo(w, a - sk); c.lineTo(w, b - sk); c.lineTo(0, b + sk); }
    c.closePath(); c.fillStyle = T.main; c.fill();
  });
  // black slashes with a white line between the bands
  c.lineCap = 'butt';
  for (let i = 1; i < n; i++) {
    c.beginPath();
    if (!tall) { const sk = h * 0.16, a = i * w / n; c.moveTo(a + sk, 0); c.lineTo(a - sk, h); }
    else { const sk = w * 0.08, a = i * h / n; c.moveTo(0, a + sk); c.lineTo(w, a - sk); }
    c.strokeStyle = UI_INK; c.lineWidth = Math.min(w, h) * 0.05; c.stroke();
    c.strokeStyle = UI_WHITE; c.lineWidth = Math.min(w, h) * 0.008; c.stroke();
  }
  // halftone dots, thicker towards the bottom
  const step = Math.min(w, h) * 0.035; c.fillStyle = 'rgba(0,0,0,0.22)';
  for (let yy = 0; yy < h + step; yy += step) for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < w + step; xx += step) {
    const r = step * 0.42 * clamp(yy / h * 1.3 - 0.25, 0, 1);
    if (r > 0.4) { c.beginPath(); c.arc(xx, yy, r, 0, Math.PI * 2); c.fill(); }
  }
}
/** Library artwork for Add to Steam, drawn by the game itself, as PNG data URLs: portrait and wide capsules,
 *  the big hero banner, a transparent logo and an icon. */
function pcSteamArtwork() {
  const make = (w, h, fn) => { const cv2 = canvas(w, h); fn(cv2.getContext('2d'), w, h); return cv2.toDataURL('image/png'); };
  const wide = (c, w, h, pieceK, logo) => {
    pcBands(c, w, h, false);
    const s = h * pieceK, P = pcCoverPieces(Math.round(s));
    P.forEach((img, i) => pcPiece(c, img, (i + 0.5) * w / 4, h * (logo ? 0.66 : 0.55), s, (i % 2 ? 0.1 : -0.1)));
    if (logo) pcLogo(c, w / 2, h * 0.2, w * 0.62);
  };
  return {
    portrait: make(600, 900, (c, w, h) => {
      pcBands(c, w, h, true);
      const s = w * 0.34, P = pcCoverPieces(Math.round(s));
      P.forEach((img, i) => pcPiece(c, img, i % 2 ? w * 0.72 : w * 0.28, h * (0.42 + i * 0.15), s, (i % 2 ? 0.12 : -0.12)));
      c.fillStyle = UI_INK; slant(c, -20, h * 0.06, w + 40, h * 0.2, -14); c.fill();
      pcLogo(c, w / 2, h * 0.14, w * 0.86);
    }),
    header: make(920, 430, (c, w, h) => wide(c, w, h, 0.5, true)),
    hero: make(1920, 620, (c, w, h) => wide(c, w, h, 0.62, false)),
    logo: make(1280, 480, (c, w, h) => pcLogo(c, w / 2, h * 0.38, w * 0.9)),
    icon: make(256, 256, (c, w, h) => {
      c.fillStyle = THEMES.chess.main; c.fillRect(0, 0, w, h);
      c.fillStyle = UI_INK; slant(c, -20, h * 0.62, w + 40, h * 0.5, -20); c.fill();
      pcPiece(c, makePieceSprite('K', 200, 'wood'), w / 2, h * 0.5, 200, -0.08);
    }),
  };
}

// ------------------------------------------------------------------ test hook
Object.assign(window.KINGSROAD, { pcOpenSettings, pcCloseSettings, pcSteamArtwork, pcWheel, pcUpdateCursor, pcSideLayer, RESOLUTIONS, DESKTOP });
