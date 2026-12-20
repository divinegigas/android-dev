/* Extreme Pinball Carnage: everything you see and touch.
 * Draws the table from its five sprite sheets (art/<table>/*.png, laid out in art/sheets.js),
 * reads touch and keyboard input, buzzes, runs the main loop, and exposes the test hook
 * window.PINBALL. Swap a sheet for new art and the game picks it up with no code change.
 */
'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const table = TABLES.graveyard;
  const game = new Game(table);
  const FW = table.size[0], FH = table.size[1];
  const TABLE_ID = 'graveyard';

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


  // ---- sprite sheets -----------------------------------------------------------------
  const img = {};
  const loaded = new Set();
  const SHEET_NAMES = ['background', 'overlay', 'parts', 'toy', 'ui'];
  const ready = () => loaded.size === SHEET_NAMES.length;
  function sheetDone(n) { if (loaded.has(n)) return; loaded.add(n); if (ready()) prerender(); }
  function loadSheets() {
    for (const n of SHEET_NAMES) {
      const im = new Image();
      img[n] = im;
      im.onload = () => sheetDone(n);
      im.onerror = () => { im.failed = true; sheetDone(n); };   // a missing sheet just isn't drawn
      im.src = `art/${TABLE_ID}/${n}.png`;
    }
  }
  const CELL = {};
  SHEETS.parts.rows.forEach((row, ry) => row.forEach((n, cx) => { CELL[n] = [cx * SHEETS.parts.cell, ry * SHEETS.parts.cell]; }));
  const D = SHEETS.draw;

  // a cell of parts.png, drawn w x h units at (x, y), turned by rot, anchored at (ax, ay) of the cell
  function sprite(name, x, y, w, h, rot = 0, ax = 0.5, ay = 0.5, alpha = 1) {
    const c = CELL[name];
    if (!c || img.parts.failed) return;
    const n = SHEETS.parts.cell;
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(img.parts, c[0], c[1], n, n, -w * ax, -h * ay, w, h);
    ctx.restore();
  }
  function ui(name, x, y, w, h, alpha = 1) {
    const r = SHEETS.ui[name];
    if (!r || img.ui.failed) return;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(img.ui, r[0], r[1], r[2], r[3], x, y, w, h);
    ctx.globalAlpha = 1;
  }

  // ---- screen layout ----------------------------------------------------------------
  let W = 0, H = 0, dpr = 1, s = 1, ox = 0, oy = 0, barH = 0, bgCv = null, ovCv = null;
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
    prerender();
  }
  // the background and overlay are scaled once to the screen, so each frame is a plain copy
  function prerender() {
    if (!ready() || !W) return;
    const make = (im) => {
      if (im.failed) return null;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(FW * s); cv.height = Math.ceil(FH * s);
      const c = cv.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(im, 0, 0, cv.width, cv.height);
      return cv;
    };
    bgCv = make(img.background); ovCv = make(img.overlay);
  }
  function part(id) { return table.parts.find(p => p.id === id); }

  // ---- moving and lighting parts -------------------------------------------------------
  const now = () => game.world.time;
  function lit(id, dur) { const t = game.hits[id]; return t === undefined ? 0 : Math.max(0, 1 - (now() - t) / dur); }
  const slings = table.parts.filter(p => p.type === 'sling').map(p => {
    const xs = p.points.map(q => q[0]), ys = p.points.map(q => q[1]);
    return { id: p.id, side: p.points[0][0] < FW / 2 ? 'L' : 'R', x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  });

  function drawFlipper(f) {
    const d = D.flipper, k = f.len / d.len;
    if (f.side === 'L') sprite(f.held ? 'flipper_L_up' : 'flipper_L_rest', f.px, f.py, d.w * k, d.h * k, f.angle, d.ax, d.ay);
    else sprite(f.held ? 'flipper_R_up' : 'flipper_R_rest', f.px, f.py, d.w * k, d.h * k, f.angle - Math.PI, 1 - d.ax, d.ay);
  }
  function drawBumper(p) {
    const k = lit(p.id, 0.2);
    const name = k > 0.66 ? 'bumper_hit_1' : k > 0.33 ? 'bumper_hit_2' : k > 0 ? 'bumper_hit_3' : 'bumper_idle';
    sprite(name, p.x, p.y, D.bumper.w * (1 - 0.05 * k), D.bumper.h * (1 - 0.05 * k));
  }
  const spinAngle = {};
  function drawSpinner(p, dt) {
    const left = game.spin[p.id] || 0;
    if (left > 0) {
      const step = Math.min(left, dt * 18);            // spins shown per second
      game.spin[p.id] = left - step;
      spinAngle[p.id] = (spinAngle[p.id] || 0) + step * 4;
    }
    const [[ax, ay], [bx, by]] = p.points;
    sprite('spinner_' + (Math.floor(spinAngle[p.id] || 0) % 4), (ax + bx) / 2, (ay + by) / 2, D.spinner.w, D.spinner.h);
  }
  let lanesFlash = -9;
  function drawLanes() {
    const flash = now() - lanesFlash < 1.2;
    for (const p of table.parts) {
      if (p.type !== 'lane') continue;
      const on = flash ? Math.floor((now() - lanesFlash) * 8) % 2 === 0 : !!game.lit[p.id];
      sprite(on ? 'lane_on' : 'lane_off', p.x, p.y, D.lane.w, D.lane.h);
    }
  }
  function drawDrops() {
    for (const sg of game.world.segs) {
      if (sg.kind !== 'drop') continue;
      const i = +sg.id.split(':')[1] + 1;
      const dx = (D.drop.dx || 0) * sg.face.x, dy = (D.drop.dx || 0) * sg.face.y;
      sprite(`drop_${i}_${sg.down ? 'down' : 'up'}`, (sg.ax + sg.bx) / 2 + dx, (sg.ay + sg.by) / 2 + dy, D.drop.w, D.drop.h);
    }
  }
  function drawSaucers() {
    for (const z of game.world.saucers) sprite(z.ball || lit(z.id, 0.6) > 0 ? 'saucer_lit' : 'saucer', z.x, z.y, D.saucer.w, D.saucer.h);
  }
  function drawToy() {
    if (img.toy.failed) return;
    const t = now() - game.toyTime, dur = 1.6;
    const f = t >= 0 && t < dur ? 1 + Math.min(6, Math.floor(t / dur * 7)) : 0;
    const n = SHEETS.toy.cell, sx = (f % SHEETS.toy.cols) * n, sy = Math.floor(f / SHEETS.toy.cols) * n;
    const size = 100;
    ctx.drawImage(img.toy, sx, sy, n, n, 255 - size / 2, 168 - size / 2, size, size);
  }
  function drawPlunger() {
    const pl = game.world.plunger; if (!pl) return;
    const top = pl.y + pl.pull * pl.maxPull;
    sprite(pl.pull > 0.05 ? 'plunger_pulled' : 'plunger', (pl.x0 + pl.x1) / 2, top, D.plunger.w, D.plunger.h, 0, 0.5, 0);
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
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(b.x + 3, b.y + 4, b.r, 0, Math.PI * 2); ctx.fill();
    sprite('ball_glow', b.x, b.y, D.ball_glow.w, D.ball_glow.h, 0, 0.5, 0.5, Math.min(1, 0.35 + sp / 2500));
    sprite('ball', b.x, b.y, D.ball.w, D.ball.h);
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
        case 'drop': { Sfx.play('drop'); buzz(10); const sg = game.world.segs.find(q => q.id === e.id); if (sg) popup((sg.ax + sg.bx) / 2 + 30, (sg.ay + sg.by) / 2, '+' + e.points); break; }
        case 'bankCleared': Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner('RAISE THE DEAD', '+' + e.points.toLocaleString('en-US'), 1.6); break;
        case 'lane': { Sfx.play('lane'); buzz(6); const p = part(e.id); popup(p.x, p.y + 22, '+' + e.points, C.bone); break; }
        case 'lanesComplete': lanesFlash = now(); Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner('R.I.P.', 'BONUS x' + e.multiplier + '  +' + e.points, 1.4); break;
        case 'spinner': { Sfx.play('spinner', e.spins); const p = part(e.id); popup((p.points[0][0] + p.points[1][0]) / 2, p.points[0][1] - 24, '+' + e.points, C.bone); break; }
        case 'saucerIn': { Sfx.play('saucerIn'); buzz(60); const p = part(e.id); popup(p.x, p.y - 30, '+' + e.points); break; }
        case 'saucerOut': Sfx.play('saucerOut'); buzz(20); break;
        case 'bankReset': Sfx.play('reset'); break;
      }
    }
  }


  // ---- drawing the frame -----------------------------------------------------------------
  function drawHUD(t) {
    const font = (sz, w = 600) => `${w} ${sz}px Oswald, sans-serif`;
    const mult = game.multiplier > 1 ? '   BONUS x' + game.multiplier : '';
    if (barH > 0) {
      // the top bar above the playfield (taller phones)
      ctx.setTransform(s, 0, 0, s, ox, oy - barH * s);
      ui('topbar_frame', -ox / s, 0, W / s, barH);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      const k = Math.min(1, barH / 120);
      const lw = 190 * k, lh = lw * 384 / 1024;
      ui('logo', FW / 2 - lw / 2, 4, lw, lh);
      ctx.font = font(40 * Math.max(0.8, k)); ctx.fillStyle = C.bone;
      ctx.shadowColor = C.ooze; ctx.shadowBlur = 10;
      ctx.fillText(game.score.toLocaleString('en-US'), FW / 2, lh + 8 + 20 * k);
      ctx.shadowBlur = 0;
      ctx.font = font(16, 500); ctx.fillStyle = '#b9a9d9';
      ctx.textAlign = 'left'; ctx.fillText('BALL ' + Math.min(game.ballNum, game.cfg.ballsPerGame) + ' / ' + game.cfg.ballsPerGame + mult, 14, barH - 40 * k);
      ctx.textAlign = 'right'; ctx.fillText('BEST ' + game.best.toLocaleString('en-US'), FW - 14, barH - 40 * k);
    } else {
      // no room for a bar: the score sits on the playfield, under the moon
      ctx.setTransform(s, 0, 0, s, ox, oy);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(28); ctx.fillStyle = 'rgba(239,230,208,0.9)';
      ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
      ctx.fillText(game.score.toLocaleString('en-US'), 105, 300);
      ctx.font = font(12, 500); ctx.fillStyle = 'rgba(205,190,235,0.95)';
      ctx.fillText('BALL ' + Math.min(game.ballNum, game.cfg.ballsPerGame) + '/' + game.cfg.ballsPerGame + mult + '   BEST ' + game.best.toLocaleString('en-US'), 105, 324);
      ctx.shadowBlur = 0;
    }
    // pause button
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const r = pauseBtnRect();
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8cde8';
    ctx.fillRect(r.x + r.w * 0.34, r.y + r.h * 0.3, r.w * 0.11, r.h * 0.4);
    ctx.fillRect(r.x + r.w * 0.55, r.y + r.h * 0.3, r.w * 0.11, r.h * 0.4);
  }

  function card(x, y, w, h) { ui('menu_card', x, y, w, h); }

  function drawOverlays(t, dt) {
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // how to play, until the first launch
    if (game.state === 'ready') {
      card(36, 300, 438, 250);
      ui('logo', 175, 312, 160, 60);
      ctx.font = '600 17px Oswald, sans-serif';
      const lines = [
        ['LEFT FLIPPERS', 'hold the left half of the screen'],
        ['RIGHT FLIPPERS', 'hold the right half'],
        ['LAUNCH', 'pull down on the right half, let go'],
      ];
      lines.forEach(([a, b], i) => {
        ctx.textAlign = 'right'; ctx.fillStyle = C.lantern; ctx.fillText(a, 196, 398 + i * 34);
        ctx.textAlign = 'left'; ctx.fillStyle = C.bone; ctx.fillText(b, 208, 398 + i * 34);
      });
      ctx.textAlign = 'center'; ctx.font = '500 13px Oswald, sans-serif'; ctx.fillStyle = '#b9a9d9';
      ctx.fillText('Keys: Z or LEFT ARROW, M or RIGHT ARROW, hold SPACE and let go to launch, P to pause', 255, 510);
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
      } else {
        const bob = Math.sin(t * 5) * 6;
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5);
        ctx.fillStyle = C.lantern;
        ctx.beginPath(); ctx.moveTo(518, 836 + bob); ctx.lineTo(507, 820 + bob); ctx.lineTo(529, 820 + bob); ctx.closePath(); ctx.fill();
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
      ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
      ctx.fillText(p.text, p.x, p.y - p.t * 40);
      ctx.shadowBlur = 0;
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
        ui('mission_banner', -200, -46, 400, banner.sub ? 104 : 80, 1 - out);
        ctx.globalAlpha = 1 - out;
        ctx.font = '46px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze;
        ctx.fillText(banner.text, 0, banner.sub ? -10 : -6);
        if (banner.sub) { ctx.font = '600 17px Oswald, sans-serif'; ctx.fillStyle = C.bone; ctx.fillText(banner.sub, 0, 30); }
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
      const best = game.score > 0 && game.score >= game.best;
      ctx.fillStyle = best ? C.ooze : '#b9a9d9';
      ctx.fillText(best ? 'NEW BEST SCORE!' : 'BEST ' + game.best.toLocaleString('en-US'), 255, 472);
      if (overTime > 0.8) {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
        ctx.font = '600 18px Oswald, sans-serif'; ctx.fillStyle = C.lantern; ctx.fillText('TAP TO PLAY AGAIN', 255, 520);
        ctx.globalAlpha = 1;
      }
    }
  }

  let pressedBtn = -1;
  function drawPause() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(5,2,12,0.72)'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    card(80, 230, 350, 430);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '50px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze; ctx.fillText('PAUSED', 255, 290);
    const items = [
      ['RESUME', () => setPaused(false)],
      ['SOUND: ' + (settings.sound ? 'ON' : 'OFF'), () => { settings.sound = !settings.sound; Sfx.on = settings.sound; saveSettings(); }],
      ['BUZZ: ' + (settings.buzz ? 'ON' : 'OFF'), () => { settings.buzz = !settings.buzz; saveSettings(); if (settings.buzz) buzz(25); }],
      ['NEW GAME', () => { setPaused(false); newGame(); }],
    ];
    menuButtons = items.map(([label, act], i) => {
      const y = 340 + i * 74;
      ui(i === pressedBtn || i === 0 ? 'button_pressed' : 'button', 110, y, 290, 60);
      ctx.font = '600 22px Oswald, sans-serif'; ctx.fillStyle = C.bone; ctx.fillText(label, 255, y + 31);
      return { x: ox + 110 * s, y: oy + y * s, w: 290 * s, h: 60 * s, act };
    });
  }

  function draw(t, dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05020a'; ctx.fillRect(0, 0, W, H);
    if (!ready()) {
      ctx.fillStyle = '#7dff3a'; ctx.font = `${24 * dpr}px Creepster, Oswald, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('DIGGING UP THE TABLE...', W / 2, H / 2);
      return;
    }
    // a little shake when a ball drains
    const sh = shake > 0 ? shake * 4 : 0;
    shake = Math.max(0, shake - dt * 3);
    const jx = sh ? (Math.random() - 0.5) * sh * s : 0, jy = sh ? (Math.random() - 0.5) * sh * s : 0;
    if (bgCv) ctx.drawImage(bgCv, ox + jx, oy + jy);
    ctx.setTransform(s, 0, 0, s, ox + jx, oy + jy);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, FW, FH); ctx.clip();
    drawToy();
    drawLanes();
    drawSaucers();
    for (const p of table.parts) if (p.type === 'spinner') drawSpinner(p, dt);
    drawDrops();
    for (const sl of slings) sprite(`sling_${sl.side}_${lit(sl.id, 0.14) > 0 ? 'hit' : 'idle'}`, sl.x, sl.y, D.sling.w, D.sling.h);
    for (const p of table.parts) if (p.type === 'bumper') drawBumper(p);
    drawPlunger();
    for (const f of game.world.flippers) drawFlipper(f);
    drawBall(game.ball);
    ctx.restore();
    if (ovCv) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ovCv, ox + jx, oy + jy); }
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
  loadSheets();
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
    ready,
  };
})();
