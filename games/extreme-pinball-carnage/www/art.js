/* Extreme Pinball Carnage: everything you see and touch.
 * Placeholder Graveyard art drawn in code, touch and keyboard input, haptics, the main loop,
 * and the test hook window.PINBALL. The final art (stage 4) swaps in sprite sheets.
 */
'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const table = TABLES.graveyard;
  const game = new Game(table);
  const FW = table.size[0], FH = table.size[1];

  // ---- palette (from the design doc) ----------------------------------------------------
  const C = {
    night: '#170c30', night2: '#2a1650', moon: '#e9f0ff', moonGlow: 'rgba(150,180,255,',
    ooze: '#7dff3a', oozeDim: '#2f7a18', bone: '#efe6d0', boneDark: '#9c927c', lantern: '#ff8a1e',
    stone: '#0d0716', stone2: '#241935', iron: '#2c2c36',
  };

  // ---- settings --------------------------------------------------------------------------
  const SKEY = 'pinballcarnage.settings.v1';
  const settings = Object.assign({ sound: true, buzz: true }, (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch (e) { return {}; } })());
  function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } }
  Sfx.on = settings.sound;

  // ---- haptics -----------------------------------------------------------------------
  // Stage 1 uses the browser's on/off vibration. Stage 2 (the first APK) moves this to
  // Android's native vibration with real strength control, per the design doc's table.
  let lastBuzz = 0;
  function buzz(pattern) {
    if (!settings.buzz || !navigator.vibrate) return;
    const now = performance.now();
    if (now - lastBuzz < 15) return;           // at most one buzz every 15 ms
    lastBuzz = now;
    try { navigator.vibrate(pattern); } catch (e) { /* not allowed yet */ }
  }

  // ---- screen layout ----------------------------------------------------------------
  let W = 0, H = 0, dpr = 1, s = 1, ox = 0, oy = 0, barH = 0, bg = null;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = window.innerWidth, ch = window.innerHeight;
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    W = canvas.width = Math.round(cw * dpr);
    H = canvas.height = Math.round(ch * dpr);
    s = Math.min(W / FW, H / FH);
    const spare = H / s - FH;                    // units of height left over (taller phones)
    barH = spare >= 60 ? Math.min(spare, 150) : 0;
    ox = (W - FW * s) / 2;
    oy = (H - (FH + barH) * s) / 2 + barH * s;
    bg = renderStatic();
  }

  // ---- shapes ------------------------------------------------------------------------
  function fieldPath(c) {
    c.beginPath();
    c.moveTo(10, 980); c.lineTo(10, 270);
    c.arc(272, 270, 262, Math.PI, Math.PI * 2);
    c.lineTo(534, 980); c.closePath();
  }
  function part(id) { return table.parts.find(p => p.id === id); }
  function rand(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }

  function tombstone(c, x, y, w, h, alpha) {
    c.save(); c.globalAlpha = alpha;
    c.fillStyle = '#3b2d55';
    c.beginPath();
    c.moveTo(x - w / 2, y + h / 2); c.lineTo(x - w / 2, y - h / 2 + w / 2);
    c.arc(x, y - h / 2 + w / 2, w / 2, Math.PI, 0);
    c.lineTo(x + w / 2, y + h / 2); c.closePath(); c.fill();
    c.strokeStyle = '#5c4b7d'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = '#1d1430';
    c.font = `700 ${w * 0.32}px Oswald, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('RIP', x, y);
    c.restore();
  }

  // Everything that never moves, drawn once per resize into an offscreen canvas.
  function renderStatic() {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(FW * s); cv.height = Math.ceil(FH * s);
    const c = cv.getContext('2d');
    c.setTransform(s, 0, 0, s, 0, 0);

    // frame around the playfield
    const fg = c.createLinearGradient(0, 0, FW, FH);
    fg.addColorStop(0, '#1b1129'); fg.addColorStop(1, '#0a0612');
    c.fillStyle = fg; c.fillRect(0, 0, FW, FH);

    c.save();
    fieldPath(c); c.clip();
    // floor: midnight sky fading to dark earth
    const g = c.createLinearGradient(0, 0, 0, FH);
    g.addColorStop(0, '#2b1a5c'); g.addColorStop(0.35, C.night2); g.addColorStop(0.7, '#1a0f36'); g.addColorStop(1, '#0b0617');
    c.fillStyle = g; c.fillRect(0, 0, FW, FH);
    // stars
    const r = rand(7);
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = 0.25 + r() * 0.6; c.fillStyle = '#dfe6ff';
      const sz = r() * 1.6 + 0.4; c.fillRect(r() * FW, r() * 380, sz, sz);
    }
    c.globalAlpha = 1;
    // the moon, top left, lit like everything else from the top left
    const mg = c.createRadialGradient(150, 105, 10, 150, 105, 110);
    mg.addColorStop(0, C.moonGlow + '0.45)'); mg.addColorStop(1, C.moonGlow + '0)');
    c.fillStyle = mg; c.fillRect(30, 0, 240, 230);
    c.fillStyle = C.moon; c.beginPath(); c.arc(150, 105, 36, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(160,175,215,0.45)';
    [[138, 95, 8], [160, 118, 6], [163, 92, 4], [140, 120, 4]].forEach(([x, y, rr]) => { c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill(); });
    // mist bands
    for (let i = 0; i < 9; i++) {
      const x = r() * FW, y = 430 + r() * 260, w = 120 + r() * 160;
      const m = c.createRadialGradient(x, y, 0, x, y, w);
      m.addColorStop(0, 'rgba(170,190,255,0.10)'); m.addColorStop(1, 'rgba(170,190,255,0)');
      c.fillStyle = m; c.fillRect(x - w, y - w, w * 2, w * 2);
    }
    // painted tombstones on the floor (flat art, not things the ball hits)
    [[150, 470, 26, 34], [365, 462, 24, 32], [258, 540, 30, 38], [205, 625, 22, 28], [310, 628, 22, 28], [70, 470, 20, 26], [440, 480, 20, 26]]
      .forEach(([x, y, w, h]) => tombstone(c, x, y, w, h, 0.55));
    // the open grave, upper middle (home of the zombie arm toy in a later stage)
    c.save(); c.translate(255, 185);
    c.fillStyle = '#3a2614'; c.beginPath(); c.ellipse(0, 6, 52, 22, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#050208'; c.fillRect(-34, -8, 68, 26);
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 3; c.strokeRect(-34, -8, 68, 26);
    c.fillStyle = 'rgba(125,255,58,0.25)'; c.fillRect(-30, 10, 60, 6);
    c.restore();
    // table name
    c.save(); c.translate(255, 512); c.rotate(-0.05);
    c.font = '46px Creepster, Oswald, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = C.ooze; c.shadowBlur = 16; c.fillStyle = 'rgba(125,255,58,0.55)';
    c.fillText('GRAVEYARD', 0, 0); c.restore();
    // green ooze running down the inlanes and outlanes, with arrow inserts
    c.lineCap = 'round';
    [[[32, 560], [32, 860]], [[478, 560], [478, 860]], [[73, 600], [73, 700], [130, 742]], [[437, 600], [437, 700], [380, 742]]].forEach(pts => {
      c.strokeStyle = 'rgba(125,255,58,0.16)'; c.lineWidth = 22;
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => c.lineTo(p[0], p[1])); c.stroke();
      c.strokeStyle = 'rgba(125,255,58,0.35)'; c.lineWidth = 3; c.setLineDash([6, 10]); c.stroke(); c.setLineDash([]);
    });
    // shooter lane
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(500, 150, 34, 810);
    c.fillStyle = 'rgba(255,138,30,0.35)';
    for (let y = 300; y < 860; y += 46) { c.beginPath(); c.moveTo(508, y + 12); c.lineTo(517, y); c.lineTo(526, y + 12); c.lineTo(526, y + 18); c.lineTo(517, y + 6); c.lineTo(508, y + 18); c.closePath(); c.fill(); }
    // apron below the flippers: thumb room
    const ag = c.createLinearGradient(0, 820, 0, FH);
    ag.addColorStop(0, 'rgba(5,2,10,0)'); ag.addColorStop(0.4, 'rgba(5,2,10,0.75)'); ag.addColorStop(1, 'rgba(5,2,10,0.95)');
    c.fillStyle = ag; c.fillRect(0, 820, FW, FH - 820);
    c.font = '22px Creepster, Oswald, sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,138,30,0.5)';
    c.fillText('EXTREME PINBALL CARNAGE', 255, 935);
    c.restore();

    // rim of the playfield
    c.lineWidth = 7; c.strokeStyle = '#0a0610'; fieldPath(c); c.stroke();
    c.lineWidth = 3; c.strokeStyle = C.boneDark; fieldPath(c); c.stroke();

    // rails and guides
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const p of table.parts) {
      if (p.type !== 'wall' && p.type !== 'gate') continue;
      if (p.id === 'leftWall' || p.id === 'rightWall') continue;
      const line = () => { c.beginPath(); c.moveTo(p.points[0][0], p.points[0][1]); p.points.slice(1).forEach(q => c.lineTo(q[0], q[1])); };
      if (p.type === 'gate') { line(); c.strokeStyle = 'rgba(220,220,235,0.6)'; c.lineWidth = 2; c.stroke(); continue; }
      line(); c.strokeStyle = '#05030a'; c.lineWidth = p.r * 2 + 4; c.stroke();
      line(); c.strokeStyle = C.bone; c.lineWidth = p.r * 2; c.stroke();
      line(); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1; c.stroke();
    }
    // static posts
    for (const p of table.parts) {
      if (p.type !== 'post') continue;
      c.fillStyle = '#05030a'; c.beginPath(); c.arc(p.x + 1.5, p.y + 2, p.r + 1.5, 0, Math.PI * 2); c.fill();
      const pg = c.createRadialGradient(p.x - p.r * 0.4, p.y - p.r * 0.4, 1, p.x, p.y, p.r);
      pg.addColorStop(0, '#fff8e6'); pg.addColorStop(1, C.boneDark);
      c.fillStyle = pg; c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = C.oozeDim; c.lineWidth = 2; c.stroke();
    }
    return cv;
  }

  // ---- moving parts ------------------------------------------------------------------
  const now = () => game.world.time;
  function lit(id, dur) { const t = game.hits[id]; return t === undefined ? 0 : Math.max(0, 1 - (now() - t) / dur); }

  function drawSling(p) {
    const k = lit(p.id, 0.14);
    const [a, b, c2] = p.points;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c2[0], c2[1]); ctx.closePath();
    ctx.fillStyle = C.stone2; ctx.fill();
    ctx.lineWidth = p.r * 2; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1a1226'; ctx.stroke();
    // the kicking face: green ooze rubber
    const f0 = p.points[p.face[0]], f1 = p.points[p.face[1]];
    // when hit, the rubber bows outward
    const mx = (f0[0] + f1[0]) / 2, my = (f0[1] + f1[1]) / 2;
    let nx = -(f1[1] - f0[1]), ny = f1[0] - f0[0]; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
    if ((b[0] - f0[0]) * nx + (b[1] - f0[1]) * ny > 0) { nx = -nx; ny = -ny; }
    const bow = k * 8;
    ctx.beginPath(); ctx.moveTo(f0[0], f0[1]); ctx.quadraticCurveTo(mx + nx * bow, my + ny * bow, f1[0], f1[1]);
    ctx.strokeStyle = k > 0 ? '#eaffd8' : C.ooze; ctx.lineWidth = p.r * 2; ctx.lineCap = 'round'; ctx.stroke();
    if (k > 0) { ctx.strokeStyle = `rgba(125,255,58,${0.5 * k})`; ctx.lineWidth = p.r * 2 + 12 * k; ctx.stroke(); }
  }

  function drawBumper(p, t) {
    const k = lit(p.id, 0.18);
    // glow when hit
    if (k > 0) {
      const gg = ctx.createRadialGradient(p.x, p.y, p.r * 0.6, p.x, p.y, p.r * (1.6 + k));
      gg.addColorStop(0, `rgba(125,255,58,${0.55 * k})`); gg.addColorStop(1, 'rgba(125,255,58,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 + k), 0, Math.PI * 2); ctx.fill();
    }
    const r = p.r * (1 - 0.06 * k);
    // shadow, iron pot, rim
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(p.x + 3, p.y + 4, r, 0, Math.PI * 2); ctx.fill();
    const pg = ctx.createRadialGradient(p.x - r * 0.4, p.y - r * 0.5, 2, p.x, p.y, r);
    pg.addColorStop(0, '#6a6a78'); pg.addColorStop(0.6, C.iron); pg.addColorStop(1, '#0c0c12');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = k > 0 ? '#eaffd8' : '#8a8a99'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r - 2, 0, Math.PI * 2); ctx.stroke();
    // bubbling ooze on top
    const og = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 0.7);
    og.addColorStop(0, k > 0 ? '#f4ffe8' : '#b6ff7a'); og.addColorStop(1, k > 0 ? C.ooze : C.oozeDim);
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.68, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(230,255,210,0.8)';
    for (let i = 0; i < 4; i++) {
      const ph = (t * (0.9 + i * 0.23) + i * 0.37 + p.x * 0.01) % 1;
      const a = i * 1.7 + p.y * 0.02;
      const rr = r * 0.4 * (0.3 + 0.7 * ((i * 0.61) % 1));
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 1.5 + ph * 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function flipperOutline(f) {
    const ang = f.angle, ca = Math.cos(ang), sa = Math.sin(ang);
    const tx = f.px + ca * f.len, ty = f.py + sa * f.len;
    // outer tangents of the pivot circle and the tip circle
    const d = f.len, dr = f.r0 - f.r1;
    const phi = Math.acos(Math.max(-1, Math.min(1, dr / d)));
    ctx.beginPath();
    ctx.arc(f.px, f.py, f.r0, ang + phi, ang - phi + Math.PI * 2, false);
    ctx.arc(tx, ty, f.r1, ang - phi, ang + phi, false);
    ctx.closePath();
  }
  function drawFlipper(f) {
    ctx.save(); ctx.translate(2.5, 3.5); flipperOutline(f); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill(); ctx.restore();
    flipperOutline(f);
    const g = ctx.createLinearGradient(f.px, f.py - 14, f.px, f.py + 14);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#cfc3a6');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = C.lantern; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(f.px, f.py, 4, 0, Math.PI * 2); ctx.fill();
  }

  function drawPlunger() {
    const pl = game.world.plunger; if (!pl) return;
    const top = pl.y + pl.pull * pl.maxPull;
    const cx = (pl.x0 + pl.x1) / 2;
    // spring
    ctx.strokeStyle = '#9aa0ad'; ctx.lineWidth = 2; ctx.beginPath();
    const coils = 7, y0 = top + 8, y1 = 958;
    for (let i = 0; i <= coils * 2; i++) { const y = y0 + (y1 - y0) * i / (coils * 2); ctx.lineTo(cx + (i % 2 ? 9 : -9), y); }
    ctx.stroke();
    ctx.fillStyle = '#5c6170'; ctx.fillRect(cx - 3, top, 6, 960 - top);
    ctx.fillStyle = C.lantern; ctx.fillRect(pl.x0 + 1, top, pl.x1 - pl.x0 - 2, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(pl.x0 + 1, top, pl.x1 - pl.x0 - 2, 2);
  }

  const trail = [];
  function drawBall(b) {
    if (!b || !b.alive) return;
    trail.push({ x: b.x, y: b.y }); if (trail.length > 6) trail.shift();
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 900) for (let i = 0; i < trail.length - 1; i++) {
      ctx.fillStyle = `rgba(190,255,160,${0.05 + i * 0.04})`;
      ctx.beginPath(); ctx.arc(trail[i].x, trail[i].y, b.r * (0.5 + i * 0.08), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(b.x + 3, b.y + 4, b.r, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(b.x - 4, b.y - 5, 1, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#d5d9e3'); g.addColorStop(0.85, '#6b7080'); g.addColorStop(1, '#3a3d48');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(125,255,58,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  }

  // ---- floating score popups and messages --------------------------------------------
  const popups = [];
  function popup(x, y, text, color = C.ooze) { popups.push({ x, y, text, color, t: 0 }); if (popups.length > 12) popups.shift(); }
  let banner = null;   // {text, sub, t, dur}
  function showBanner(text, sub = '', dur = 1.4) { banner = { text, sub, t: 0, dur }; }
  let shake = 0;

  // ---- input -----------------------------------------------------------------------
  const pointers = new Map();   // pointerId -> { role: 'L' | 'R' | 'plunge', y0 }
  const keys = { L: false, R: false, pull: false };
  let keyPullAmt = 0;
  let paused = false;
  let pullShown = 0;

  function syncFlippers() {
    let L = keys.L, R = keys.R;
    for (const p of pointers.values()) { if (p.role === 'L') L = true; if (p.role === 'R') R = true; }
    if (paused || game.state === 'over') { L = false; R = false; }
    for (const [side, on] of [['L', L], ['R', R]]) {
      if (game.setFlipper(side, on) && on) { Sfx.play('flipper'); buzz(12); }
    }
  }
  function launch() {
    const p = game.release();
    if (p > 0) { Sfx.play('launch', p); buzz(20); }
  }

  // screen rectangles (device pixels) of the pause button and the pause menu buttons
  function pauseBtnRect() {
    const size = 44 * dpr;
    if (barH > 0) return { x: W - size - 8 * dpr, y: oy - barH * s + (barH * s - size) / 2, w: size, h: size };
    return { x: ox + 4 * dpr, y: oy + 4 * dpr, w: size, h: size };
  }
  function inRect(px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; }
  let menuButtons = [];

  function setPaused(v) {
    paused = v;
    if (paused) { pointers.clear(); keys.L = keys.R = keys.pull = false; game.setPull(0); }
    syncFlippers();
  }
  function newGame() { game.newGame(false); trail.length = 0; popups.length = 0; Sfx.play('serve'); showBanner('BALL 1', 'GOOD LUCK, MORTAL'); }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    Sfx.init();
    const px = e.clientX * dpr, py = e.clientY * dpr;
    if (paused) {
      const b = menuButtons.find(m => inRect(px, py, m));
      if (b) b.act();
      return;
    }
    if (inRect(px, py, pauseBtnRect())) { setPaused(true); return; }
    if (game.state === 'over') { if (overTime > 0.8) newGame(); return; }
    const side = e.clientX < window.innerWidth / 2 ? 'L' : 'R';
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    if (side === 'R' && game.ballWaiting() && ![...pointers.values()].some(p => p.role === 'plunge')) {
      pointers.set(e.pointerId, { role: 'plunge', y0: e.clientY });
    } else {
      pointers.set(e.pointerId, { role: side });
    }
    syncFlippers();
  }, { passive: false });

  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p || p.role !== 'plunge') return;
    const pull = (e.clientY - p.y0) / Math.max(80, window.innerHeight * 0.2);
    const before = game.world.plunger.pull;
    game.setPull(pull);
    if (Math.abs(game.world.plunger.pull - before) > 0.08) Sfx.play('pull');
  });

  function endPointer(e, cancelled) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (p.role === 'plunge') { if (cancelled) game.setPull(0); else launch(); }
    syncFlippers();
  }
  canvas.addEventListener('pointerup', (e) => endPointer(e, false));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const KEY_L = ['KeyZ', 'ArrowLeft', 'ShiftLeft', 'KeyA'];
  const KEY_R = ['KeyM', 'Slash', 'ArrowRight', 'ShiftRight', 'KeyL'];
  const KEY_PULL = ['Space', 'ArrowDown', 'Enter'];
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' || e.code === 'Escape') { setPaused(!paused); e.preventDefault(); return; }
    if (e.repeat) { if ([...KEY_L, ...KEY_R, ...KEY_PULL].includes(e.code)) e.preventDefault(); return; }
    Sfx.init();
    if (paused) { if (KEY_PULL.includes(e.code)) setPaused(false); e.preventDefault(); return; }
    if (game.state === 'over' && KEY_PULL.includes(e.code)) { if (overTime > 0.8) newGame(); e.preventDefault(); return; }
    if (KEY_L.includes(e.code)) { keys.L = true; syncFlippers(); e.preventDefault(); }
    else if (KEY_R.includes(e.code)) { keys.R = true; syncFlippers(); e.preventDefault(); }
    else if (KEY_PULL.includes(e.code)) { if (game.ballWaiting()) { keys.pull = true; keyPullAmt = 0; } e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (KEY_L.includes(e.code)) { keys.L = false; syncFlippers(); }
    else if (KEY_R.includes(e.code)) { keys.R = false; syncFlippers(); }
    else if (KEY_PULL.includes(e.code) && keys.pull) { keys.pull = false; launch(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) setPaused(true); });
  window.addEventListener('resize', resize);

  // ---- events from the game: sound, buzz, popups ----------------------------------------
  let overTime = 0;
  function handle(events) {
    for (const e of events) {
      switch (e.type) {
        case 'bumper': {
          const p = part(e.id); Sfx.play('bumper'); buzz(25);
          popup(p.x, p.y - p.r - 6, '+' + e.points); break;
        }
        case 'sling': Sfx.play('sling'); buzz(20); if (game.ball) popup(game.ball.x, game.ball.y - 20, '+' + e.points, C.bone); break;
        case 'flipperHit': Sfx.play('flipperHit', e.speed); if (e.speed > 400) buzz(18); break;
        case 'post': Sfx.play('post', e.speed); break;
        case 'wall': Sfx.play('wall', e.speed); break;
        case 'drain':
          Sfx.play('drain'); buzz(150); shake = 1;
          showBanner(e.last ? 'LAST BALL LOST' : 'BALL LOST', e.last ? '' : 'THE DEAD CLAIM ANOTHER', 1.2);
          break;
        case 'serve': Sfx.play('serve'); showBanner('BALL ' + game.ballNum, game.ballNum === game.cfg.ballsPerGame ? 'LAST BALL' : ''); break;
        case 'gameOver': Sfx.play('gameOver'); overTime = 0; break;
        case 'newBest': Sfx.play('newBest'); break;
        case 'shove': Sfx.play('shove'); break;
      }
    }
  }

  // ---- drawing the frame -----------------------------------------------------------------
  function drawHUD(t) {
    const font = (sz, f = 'Oswald', w = 600) => `${w} ${sz}px ${f}, sans-serif`;
    if (barH > 0) {
      // the top bar above the playfield (taller phones)
      ctx.setTransform(s, 0, 0, s, ox, oy - barH * s);
      const g = ctx.createLinearGradient(0, 0, 0, barH);
      g.addColorStop(0, '#1d0f38'); g.addColorStop(1, '#0d0618');
      ctx.fillStyle = g; ctx.fillRect(-ox / s, 0, W / s, barH);
      ctx.fillStyle = C.lantern; ctx.fillRect(-ox / s, barH - 3, W / s, 3);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const cy = barH / 2;
      ctx.font = '20px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.lantern;
      ctx.fillText('EXTREME PINBALL CARNAGE', FW / 2, cy - 38 * Math.min(1, barH / 120));
      ctx.font = font(46); ctx.fillStyle = C.bone;
      ctx.shadowColor = C.ooze; ctx.shadowBlur = 10;
      ctx.fillText(game.score.toLocaleString('en-US'), FW / 2, cy + 6);
      ctx.shadowBlur = 0;
      ctx.font = font(17, 'Oswald', 500); ctx.fillStyle = '#b9a9d9';
      ctx.textAlign = 'left'; ctx.fillText('BALL ' + Math.min(game.ballNum, game.cfg.ballsPerGame) + ' / ' + game.cfg.ballsPerGame, 16, cy + 40 * Math.min(1, barH / 120));
      ctx.textAlign = 'right'; ctx.fillText('BEST ' + game.best.toLocaleString('en-US'), FW - 16, cy + 40 * Math.min(1, barH / 120));
    } else {
      // no room for a bar: the score sits on the playfield, under the moon
      ctx.setTransform(s, 0, 0, s, ox, oy);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(30); ctx.fillStyle = 'rgba(239,230,208,0.85)';
      ctx.fillText(game.score.toLocaleString('en-US'), 330, 92);
      ctx.font = font(13, 'Oswald', 500); ctx.fillStyle = 'rgba(185,169,217,0.85)';
      ctx.fillText('BALL ' + Math.min(game.ballNum, game.cfg.ballsPerGame) + '/' + game.cfg.ballsPerGame + '   BEST ' + game.best.toLocaleString('en-US'), 330, 116);
    }
    // pause button
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const r = pauseBtnRect();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8cde8';
    ctx.fillRect(r.x + r.w * 0.34, r.y + r.h * 0.3, r.w * 0.11, r.h * 0.4);
    ctx.fillRect(r.x + r.w * 0.55, r.y + r.h * 0.3, r.w * 0.11, r.h * 0.4);
  }

  function card(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,5,20,0.86)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 14) : ctx.rect(x, y, w, h); ctx.fill();
    ctx.strokeStyle = C.lantern; ctx.lineWidth = 2; ctx.stroke();
  }

  function drawOverlays(t, dt) {
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // how to play, until the first launch
    if (game.state === 'ready') {
      card(40, 205, 430, 225);
      ctx.font = '30px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze; ctx.fillText('HOW TO PLAY', 255, 236);
      ctx.font = '600 17px Oswald, sans-serif'; ctx.fillStyle = C.bone;
      const lines = [
        ['LEFT FLIPPER', 'hold the left half of the screen'],
        ['RIGHT FLIPPER', 'hold the right half'],
        ['LAUNCH', 'pull down on the right half, let go'],
      ];
      lines.forEach(([a, b], i) => {
        ctx.textAlign = 'right'; ctx.fillStyle = C.lantern; ctx.fillText(a, 190, 278 + i * 34);
        ctx.textAlign = 'left'; ctx.fillStyle = C.bone; ctx.fillText(b, 202, 278 + i * 34);
      });
      ctx.textAlign = 'center'; ctx.font = '500 13px Oswald, sans-serif'; ctx.fillStyle = '#b9a9d9';
      ctx.fillText('Keys: Z or LEFT ARROW, M or RIGHT ARROW, hold SPACE and let go to launch, P to pause', 255, 395);
    }
    // a pull-down hint and power meter by the shooter lane
    if (game.ballWaiting() && game.state !== 'over') {
      const pull = game.world.plunger.pull;
      pullShown += (pull - pullShown) * Math.min(1, dt * 20);
      if (pull > 0.01) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(478, 700, 14, 150);
        const pg = ctx.createLinearGradient(0, 850, 0, 700);
        pg.addColorStop(0, C.ooze); pg.addColorStop(0.7, C.lantern); pg.addColorStop(1, '#ff3030');
        ctx.fillStyle = pg; ctx.fillRect(480, 848 - 146 * pullShown, 10, 146 * pullShown);
      } else if (game.state === 'ready' || game.state === 'play') {
        const bob = Math.sin(t * 5) * 6;
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5);
        ctx.fillStyle = C.lantern;
        ctx.beginPath(); ctx.moveTo(517, 836 + bob); ctx.lineTo(506, 820 + bob); ctx.lineTo(528, 820 + bob); ctx.closePath(); ctx.fill();
        ctx.font = '600 15px Oswald, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText('PULL DOWN', 494, 790); ctx.fillText('AND LET GO', 494, 808);
        ctx.globalAlpha = 1; ctx.textAlign = 'center';
      }
    }
    // score popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i]; p.t += dt;
      if (p.t > 0.7) { popups.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - p.t / 0.7;
      ctx.font = '600 20px Oswald, sans-serif'; ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - p.t * 40);
    }
    ctx.globalAlpha = 1;
    // banners
    if (banner) {
      banner.t += dt;
      if (banner.t > banner.dur) banner = null;
      else {
        const k = Math.min(1, banner.t * 6), out = Math.max(0, (banner.t - banner.dur + 0.25) / 0.25);
        ctx.globalAlpha = 1 - out;
        ctx.save(); ctx.translate(255, 600); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
        ctx.font = '54px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze;
        ctx.shadowColor = '#000'; ctx.shadowBlur = 12;
        ctx.fillText(banner.text, 0, 0);
        if (banner.sub) { ctx.font = '600 18px Oswald, sans-serif'; ctx.fillStyle = C.bone; ctx.fillText(banner.sub, 0, 42); }
        ctx.restore(); ctx.globalAlpha = 1;
      }
    }
    // game over
    if (game.state === 'over') {
      overTime += dt;
      card(55, 330, 400, 230);
      ctx.font = '62px Creepster, Oswald, sans-serif'; ctx.fillStyle = '#ff4a3a'; ctx.fillText('GAME OVER', 255, 385);
      ctx.font = '600 22px Oswald, sans-serif'; ctx.fillStyle = C.bone;
      ctx.fillText('SCORE ' + game.score.toLocaleString('en-US'), 255, 440);
      ctx.fillStyle = game.score > 0 && game.score >= game.best ? C.ooze : '#b9a9d9';
      ctx.fillText(game.score > 0 && game.score >= game.best ? 'NEW BEST SCORE!' : 'BEST ' + game.best.toLocaleString('en-US'), 255, 472);
      if (overTime > 0.8) {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
        ctx.font = '600 18px Oswald, sans-serif'; ctx.fillStyle = C.lantern; ctx.fillText('TAP TO PLAY AGAIN', 255, 520);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawPause() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(5,2,12,0.72)'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    card(80, 250, 350, 400);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '50px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze; ctx.fillText('PAUSED', 255, 300);
    const items = [
      ['RESUME', () => setPaused(false)],
      ['SOUND: ' + (settings.sound ? 'ON' : 'OFF'), () => { settings.sound = !settings.sound; Sfx.on = settings.sound; saveSettings(); }],
      ['BUZZ: ' + (settings.buzz ? 'ON' : 'OFF'), () => { settings.buzz = !settings.buzz; saveSettings(); if (settings.buzz) buzz(25); }],
      ['NEW GAME', () => { setPaused(false); newGame(); }],
    ];
    menuButtons = items.map(([label, act], i) => {
      const y = 350 + i * 70;
      ctx.fillStyle = i === 0 ? '#3b1d0a' : '#1d1430';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(120, y, 270, 52, 10) : ctx.rect(120, y, 270, 52); ctx.fill();
      ctx.strokeStyle = i === 0 ? C.lantern : '#5c4b7d'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '600 22px Oswald, sans-serif'; ctx.fillStyle = C.bone; ctx.fillText(label, 255, y + 27);
      return { x: ox + 120 * s, y: oy + y * s, w: 270 * s, h: 52 * s, act };
    });
  }

  function draw(t, dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05020a'; ctx.fillRect(0, 0, W, H);
    // a little shake when a ball drains
    const sh = shake > 0 ? shake * 4 : 0;
    shake = Math.max(0, shake - dt * 3);
    const jx = sh ? (Math.random() - 0.5) * sh * s : 0, jy = sh ? (Math.random() - 0.5) * sh * s : 0;
    ctx.drawImage(bg, ox + jx, oy + jy);
    ctx.setTransform(s, 0, 0, s, ox + jx, oy + jy);
    // which side is held: a faint glow at the edge of the playfield
    for (const f of game.world.flippers) {
      if (!f.held) continue;
      const x = f.side === 'L' ? 10 : 500;
      const gg = ctx.createLinearGradient(f.side === 'L' ? 10 : 500, 0, f.side === 'L' ? 40 : 470, 0);
      gg.addColorStop(0, 'rgba(255,138,30,0.18)'); gg.addColorStop(1, 'rgba(255,138,30,0)');
      ctx.fillStyle = gg; ctx.fillRect(f.side === 'L' ? x : x - 30, 820, 30, 140);
    }
    for (const p of table.parts) if (p.type === 'sling') drawSling(p);
    for (const p of table.parts) if (p.type === 'bumper') drawBumper(p, t);
    drawPlunger();
    for (const f of game.world.flippers) drawFlipper(f);
    drawBall(game.ball);
    drawHUD(t);
    drawOverlays(t, dt);
    if (paused) drawPause();
  }

  // ---- main loop -----------------------------------------------------------------------
  let last = performance.now(), clock = 0;
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs; clock += dt;
    if (!paused) {
      if (keys.pull && game.ballWaiting()) {
        keyPullAmt = Math.min(1, keyPullAmt + dt / game.cfg.keyPullTime);
        game.setPull(keyPullAmt);
      }
      handle(game.update(dt));
    }
    draw(clock, dt);
    requestAnimationFrame(frame);
  }

  resize();
  // redraw the static art once fonts arrive, so painted text uses the right faces
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { bg = renderStatic(); });
  requestAnimationFrame(frame);

  // ---- test hook ----------------------------------------------------------------------
  window.PINBALL = {
    game, settings,
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) handle(game.update(dt)); draw(clock, dt); },
    hold(side, on) { keys[side] = on; syncFlippers(); },
    pull(p) { game.setPull(p); },
    release() { launch(); },
    pause(v) { setPaused(v); },
    newGame,
  };
})();
