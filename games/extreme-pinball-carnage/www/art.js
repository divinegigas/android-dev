/* Extreme Pinball Carnage: everything you see and touch.
 * Draws the tall Graveyard table from its art files (art/graveyard/*.png, listed in
 * art/graveyard/sprites.js), scrolls the view to the zone the ball is in, reads touch and keyboard
 * input (flippers, plunger, nudges), buzzes, runs the main loop, and exposes the test hook
 * window.PINBALL.
 * Swap any PNG for new art of the same size and the game picks it up with no code change.
 */
'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const TABLE_ID = 'graveyard';
  const table = TABLES[TABLE_ID];
  const ARTDEF = ART[TABLE_ID];
  const game = new Game(table);
  const FW = table.size[0], FH = table.size[1];     // the view shows one zone: 540 x 960 units

  const C = { ooze: '#7dff3a', bone: '#efe6d0', lantern: '#ff8a1e', soul: '#b8ecff', blood: '#ff3a2a', dim: '#b9a9d9' };

  // ---- settings --------------------------------------------------------------------------
  const SKEY = 'pinballcarnage.settings.v1';
  const settings = Object.assign({ sound: true, buzz: true }, (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch (e) { return {}; } })());
  function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } }
  Sfx.on = settings.sound;

  // ---- haptics -----------------------------------------------------------------------
  // The browser's on/off vibration for now; the first APK (stage 2) moves this to Android's
  // native vibration with real strength control, per the design doc.
  let lastBuzz = 0;
  function buzz(pattern) {
    if (!settings.buzz || !navigator.vibrate) return;
    const now = performance.now();
    if (now - lastBuzz < 15) return;
    lastBuzz = now;
    try { navigator.vibrate(pattern); } catch (e) { /* not allowed yet */ }
  }

  // ---- art files ------------------------------------------------------------------------
  const img = {};
  const loaded = new Set();
  const files = Object.entries(ARTDEF.backgrounds).map(([k, f]) => ['bg:' + k, f])
    .concat(Object.entries(ARTDEF.frames || {}).map(([k, f]) => ['frame:' + k, f]))
    .concat(Object.entries(ARTDEF.ramps || {}).map(([k, f]) => ['ramps:' + k, f]))
    .concat(Object.entries(ARTDEF.sprites).map(([k, d]) => [k, d.file]));
  const ready = () => loaded.size === files.length;
  function fileDone(k) { if (loaded.has(k)) return; loaded.add(k); if (ready()) prerender(); }
  function loadArt() {
    for (const [k, f] of files) {
      const im = new Image();
      img[k] = im;
      im.onload = () => fileDone(k);
      im.onerror = () => { im.failed = true; fileDone(k); };   // a missing picture just isn't drawn
      im.src = `art/${TABLE_ID}/${f}`;
    }
  }
  // Draw frame `frame` of sprite `name` at (x, y). o: { w, h, rot, flip, alpha, scale }
  function spr(name, frame, x, y, o = {}) {
    const d = ARTDEF.sprites[name], im = img[name];
    if (!d || !im || im.failed || !im.width) return;
    const fw = im.width / d.frames, fh = im.height;
    const f = ((frame | 0) % d.frames + d.frames) % d.frames;
    const k = o.scale || 1;
    const w = (o.w || d.size[0]) * k, h = (o.h || d.size[1]) * k;
    const [ax, ay] = d.anchor || [0.5, 0.5];
    ctx.save(); ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.flip) ctx.scale(-1, 1);
    if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
    ctx.drawImage(im, f * fw, 0, fw, fh, -w * ax, -h * ay, w, h);
    ctx.restore();
  }
  // A white copy of a sprite sheet (made once), for the white drop shadow behind the critters.
  const whites = {};
  function white(name) {
    const im = img[name];
    if (!im || im.failed || !im.width) return null;
    if (!whites[name]) {
      const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
      const c = cv.getContext('2d'); c.drawImage(im, 0, 0);
      c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
      whites[name] = cv;
    }
    return whites[name];
  }
  // a critter: its white drop shadow (down and to the right), then the critter itself
  function critter(name, frame, x, y, o) {
    const wim = white(name);
    if (wim) {
      const keep = img[name]; img[name] = wim;
      spr(name, frame, x + 2.5, y + 3.5, Object.assign({}, o, { alpha: (o.alpha === undefined ? 1 : o.alpha) * 0.75 }));
      img[name] = keep;
    }
    spr(name, frame, x, y, o);
  }
  // a looping sprite's frame from the clock
  const loopFrame = (name, t, offset = 0) => Math.floor(t * (ARTDEF.sprites[name].fps || 6) + offset);

  // ---- screen layout ----------------------------------------------------------------
  let W = 0, H = 0, dpr = 1, s = 1, ox = 0, oy = 0, barH = 0;
  const bgCv = {};
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = window.innerWidth, ch = window.innerHeight;
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    W = canvas.width = Math.round(cw * dpr);
    H = canvas.height = Math.round(ch * dpr);
    s = Math.min(W / FW, H / FH);
    const spare = H / s - FH;
    barH = spare >= 60 ? Math.min(spare, 150) : 0;
    ox = (W - FW * s) / 2;
    oy = (H - (FH + barH) * s) / 2 + barH * s;
    prerender();
  }
  // backgrounds are scaled once to the screen, so each frame is a plain copy
  function prerender() {
    if (!ready() || !W) return;
    for (const z of table.zones) {
      const im = img['bg:' + z.id];
      if (!im || im.failed) continue;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(FW * s); cv.height = Math.ceil(FH * s);
      const c = cv.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(im, 0, 0, cv.width, cv.height);
      bgCv[z.id] = cv;
    }
  }

  // ---- popups, banners, bursts ------------------------------------------------------------
  // popups and bursts sit in whole-table coordinates
  const popups = [];        // { x, y, text, color, t }
  function popup(x, y, text, color = C.ooze) { popups.push({ x, y, text, color, t: 0 }); if (popups.length > 14) popups.shift(); }
  const bursts = [];        // { x, y, t, big }
  const blood = [];         // flying drops: { x, y, vx, vy, r, t, life }
  const splats = [];        // splats left on the floor, fading: { x, y, t, blobs: [[dx, dy, r], ...] }
  // a critter bursts in blood: a spray of drops, and a splat on the floor that fades after a few seconds
  function gore(x, y, big) {
    const n = big ? 60 : 26, k = big ? 1.8 : 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (120 + Math.random() * 380) * k;
      blood.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (1.6 + Math.random() * 3.4) * (big ? 1.4 : 1), t: 0, life: 0.45 + Math.random() * 0.35 });
    }
    const blobs = [[0, 0, 11 * k]];
    for (let i = 0; i < (big ? 16 : 9); i++) { const a = Math.random() * Math.PI * 2, d = (6 + Math.random() * 22) * k; blobs.push([Math.cos(a) * d, Math.sin(a) * d, (2 + Math.random() * 6) * k]); }
    splats.push({ x, y, t: 0, blobs }); if (splats.length > 24) splats.shift();
    if (blood.length > 400) blood.splice(0, blood.length - 400);
  }
  let banner = null;
  const bannerQueue = [];
  function showBanner(text, sub = '', dur = 1.4, color = C.ooze) {
    const b = { text, sub, t: 0, dur, color };
    if (banner && banner.t < 0.5) bannerQueue.push(b); else banner = b;
  }
  let shake = 0;
  const zoneTop = (i) => game.zones[i].y0;
  let camY = zoneTop(game.zone);      // the table height at the top of the view

  // ---- input -----------------------------------------------------------------------
  const pointers = new Map();
  const keys = { L: false, R: false, pull: false };
  let keyPullAmt = 0, paused = false, pullShown = 0, overTime = 0;
  let menuButtons = [];

  function syncFlippers() {
    let L = keys.L, R = keys.R;
    for (const p of pointers.values()) { if (p.role === 'L') L = true; if (p.role === 'R') R = true; }
    if (paused || game.state === 'over' || game.state === 'shop') { L = false; R = false; }
    for (const [side, on] of [['L', L], ['R', R]]) {
      if (game.setFlipper(side, on) && on) { Sfx.play('flipper'); buzz(12); }
    }
  }
  // a nudge: dir +1 bumps the ball right, -1 left, 0 straight up the table
  function nudge(dir) {
    const ev = game.nudge(dir);
    if (ev.length) { shake = Math.max(shake, 0.35); nudgeKick = { dir, t: 0 }; }
    handle(ev);
  }
  let nudgeKick = null;
  function launch() {
    const p = game.release();
    if (p > 0) { Sfx.play('launch', p); buzz(20); }
  }
  // the TILT button sits on the apron, between and below the flippers
  const TILT_BTN = { x: 184, y: 900, w: 120, h: 46 };
  let tiltPressed = 0;
  function tiltBtnRect() { return { x: ox + TILT_BTN.x * s, y: oy + TILT_BTN.y * s, w: TILT_BTN.w * s, h: TILT_BTN.h * s }; }
  function nudgeBump() {
    const ev = game.bump();
    if (ev.length) { shake = Math.max(shake, 0.35); const n = ev.find(q => q.type === 'nudge'); nudgeKick = { dir: n ? n.dir : 0, t: 0 }; }
    handle(ev);
  }
  function pauseBtnRect() {
    const size = 40 * dpr;
    if (barH > 0) return { x: W - size - 8 * dpr, y: oy - barH * s + 8 * dpr, w: size, h: size };
    return { x: ox + 4 * dpr, y: oy + 4 * dpr, w: size, h: size };
  }
  function inRect(px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; }
  function setPaused(v) {
    paused = v;
    if (paused) { pointers.clear(); keys.L = keys.R = keys.pull = false; game.setPull(0); }
    syncFlippers();
  }
  function newGame() {
    game.newGame(false); trail.length = 0; popups.length = 0; bursts.length = 0; blood.length = 0; splats.length = 0; banner = null; bannerQueue.length = 0; camY = zoneTop(game.zone);
    Sfx.play('serve'); showBanner('BALL 1', 'GOOD LUCK, MORTAL');
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    Sfx.init();
    const px = e.clientX * dpr, py = e.clientY * dpr;
    if (paused || game.state === 'shop') {
      const b = menuButtons.find(m => inRect(px, py, m));
      if (b) b.act();
      return;
    }
    if (inRect(px, py, pauseBtnRect())) { setPaused(true); return; }
    if (game.state === 'play' && inRect(px, py, tiltBtnRect())) { tiltPressed = 0.15; nudgeBump(); return; }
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
    if (!p) return;
    if (p.role !== 'plunge') return;
    const pl = game.world.plunger, before = pl.pull;
    game.setPull((e.clientY - p.y0) / Math.max(80, window.innerHeight * 0.2));
    if (Math.abs(pl.pull - before) > 0.08) Sfx.play('pull');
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
  const KEY_NUDGE = { KeyX: 1, KeyN: -1, ArrowUp: 'bump', KeyB: 'bump', KeyT: 'bump' };   // 'bump' = the TILT button
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' || e.code === 'Escape') { if (game.state !== 'shop') setPaused(!paused); e.preventDefault(); return; }
    if (e.repeat) { if ([...KEY_L, ...KEY_R, ...KEY_PULL, ...Object.keys(KEY_NUDGE)].includes(e.code)) e.preventDefault(); return; }
    Sfx.init();
    if (paused) { if (KEY_PULL.includes(e.code)) setPaused(false); e.preventDefault(); return; }
    if (game.state === 'shop') {
      const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (n >= 0) buyUpgrade(n);
      else if (KEY_PULL.includes(e.code)) skipShop();
      e.preventDefault(); return;
    }
    if (game.state === 'over' && KEY_PULL.includes(e.code)) { if (overTime > 0.8) newGame(); e.preventDefault(); return; }
    if (KEY_L.includes(e.code)) { keys.L = true; syncFlippers(); e.preventDefault(); }
    else if (KEY_R.includes(e.code)) { keys.R = true; syncFlippers(); e.preventDefault(); }
    else if (KEY_PULL.includes(e.code)) { if (game.ballWaiting()) { keys.pull = true; keyPullAmt = 0; } e.preventDefault(); }
    else if (e.code in KEY_NUDGE) { if (KEY_NUDGE[e.code] === 'bump') { tiltPressed = 0.15; nudgeBump(); } else nudge(KEY_NUDGE[e.code]); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (KEY_L.includes(e.code)) { keys.L = false; syncFlippers(); }
    else if (KEY_R.includes(e.code)) { keys.R = false; syncFlippers(); }
    else if (KEY_PULL.includes(e.code) && keys.pull) { keys.pull = false; launch(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !paused && game.state !== 'shop') setPaused(true); });
  window.addEventListener('resize', resize);

  function buyUpgrade(i) {
    const u = game.shop && game.shop.offers[i];
    if (!u) return;
    if (game.buy(i)) { Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner(u.name, 'BALL ' + game.ballNum, 1.6); }
    else Sfx.play('reset');
  }
  function skipShop() { game.leaveShop(); Sfx.play('serve'); showBanner('BALL ' + game.ballNum, game.ballNum === game.cfg.ballsPerGame ? 'LAST BALL' : ''); }

  // ---- events from the game: sound, buzz, popups, banners ------------------------------------
  // a part of zone `zone`, with its position moved onto the whole table
  function partOf(zone, id) {
    const z = table.zones[zone]; if (!z) return null;
    const p = (table.common || []).filter(c => !z.parts.some(p => p.id === c.id)).concat(z.parts).find(q => q.id === id);
    return p && Object.assign({}, p, { y: (p.y || 0) + (z.y0 || 0) });
  }
  function handle(events) {
    for (const e of events) {
      const z = e.zone !== undefined && e.zone >= 0 ? e.zone : game.zone;
      const b = game.ball;
      switch (e.type) {
        case 'bumper': { const p = partOf(z, e.id); Sfx.play(p.look === 'bell' ? 'bell' : 'bumper'); buzz(25); popup(p.x, p.y - p.r - 6, '+' + e.points); break; }
        case 'spinner': { const k = z + '/' + e.id; const q = spinners[k] = spinners[k] || { phase: 0, vel: 0 }; q.vel = Math.min(60, q.vel + e.spins * 6); Sfx.play('spinner', e.spins); buzz(8); if (b) popup(b.x, b.y - 22, '+' + e.points, C.bone); break; }
        case 'rollover': { Sfx.play('lane'); buzz(6); const p = partOf(z, e.id); popup(p.x, p.y + 26, '+' + e.points, C.bone); break; }
        case 'setComplete': Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner(e.group.toUpperCase().split('').join('-'), '+' + e.points.toLocaleString('en-US') + '  +' + e.souls + ' SOULS', 1.8); break;
        case 'sling': Sfx.play('sling'); buzz(20); if (b) popup(b.x, b.y - 20, '+' + e.points, C.bone); break;
        case 'flipperHit': Sfx.play('flipperHit', e.speed); if (e.speed > 400) buzz(18); break;
        case 'post': Sfx.play('post', e.speed); break;
        case 'wall': Sfx.play('wall', e.speed); break;
        case 'drop': { Sfx.play('drop'); buzz(10); const sg = game.world.segs.find(q => q.id === e.gid); if (sg) popup(sg.ax - 34, (sg.ay + sg.by) / 2, '+' + e.points); break; }
        case 'eye': { Sfx.play('drop'); buzz(10); const p = partOf(z, e.id); popup(p.x, p.y - 30, '+' + e.points); break; }
        case 'bankCleared': Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner('ZOMBIE JACKPOT', '+' + e.points.toLocaleString('en-US') + '  +' + e.souls + ' SOULS', 2.0); break;
        case 'eyesClosed': Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner('THE BELL ROPE IS LIT', 'SHOOT THE GAP IN THE LEFT LANE', 2.2); break;
        case 'ropeIn': Sfx.play('bell'); buzz([30, 40, 30]); showBanner('RING THE BELL!', 'UP TO THE BELL TOWER', 1.4, C.lantern); { const p = partOf(z, e.id); popup(p.x, p.y - 30, '+' + e.points); } break;
        case 'reset': Sfx.play('reset'); break;
        case 'cannonIn': Sfx.play('saucerIn'); buzz([20, 30, 60]); if (e.id !== 'stairsScoop') showBanner(e.id === 'stairsCannon' ? 'UP THE STAIRS' : 'BONE CANNON', 'FIRE!', 0.9, C.lantern); { const p = partOf(z, e.id); popup(p.x, p.y - 30, '+' + e.points); } break;
        case 'rampMade': Sfx.play('lane'); buzz([10, 20, 30]); showBanner(e.name, '+' + e.points.toLocaleString('en-US'), 1.0); break;
        case 'rampCombo': Sfx.play('bigWin'); buzz([40, 60, 40]); showBanner('RAMP COMBO', '+' + e.points.toLocaleString('en-US'), 1.6, C.lantern); break;
        case 'orbit': Sfx.play('spinner'); buzz([10, 20, 10]); showBanner('ORBIT!', '+' + e.points.toLocaleString('en-US'), 0.9); break;
        case 'lane': { Sfx.play('lane'); buzz(6); const p = partOf(z, e.id); popup(p.x, p.y + 24, '+' + e.points, C.bone); break; }
        case 'lanesComplete': Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner('R.I.P.', 'ALL POINTS x' + e.multiplier + ' THIS BALL', 1.6); break;
        case 'kickbackFired': Sfx.play('saucerOut'); buzz(40); showBanner('KICKBACK!', '', 0.9, C.lantern); break;
        case 'saucerIn': { Sfx.play('saucerIn'); buzz(60); const p = partOf(z, e.id); popup(p.x, p.y - 30, '+' + e.points); break; }
        case 'saucerOut': Sfx.play(e.id === 'bellRope' || /Cannon$/.test(e.id) ? 'launch' : 'saucerOut', 0.8); buzz(/Cannon$/.test(e.id) ? 60 : 20); if (/Cannon$/.test(e.id)) shake = Math.max(shake, 0.5); break;
        case 'missionStart': Sfx.play('missionStart'); buzz([20, 40, 20]); showBanner(e.name, e.goal.toUpperCase() + ' IN ' + e.time + ' S', 2.2, C.lantern); break;
        case 'missionComplete': Sfx.play('bigWin'); buzz([40, 80, 40]); showBanner('MISSION COMPLETE', e.name + '  +' + e.points.toLocaleString('en-US'), 2.0); break;
        case 'missionFailed': Sfx.play('fail'); showBanner('MISSION FAILED', e.name, 1.4, C.blood); break;
        case 'rankUp': Sfx.play('rankUp'); buzz([40, 80, 40]); showBanner('RANK UP!', e.rank, 2.2, C.lantern); break;
        case 'zoneUp': Sfx.play('zoneUp'); buzz([15, 30, 15]); if (e.points) showBanner(e.name, table.zones[e.to].goal, 1.8); break;
        case 'zoneDown': Sfx.play('zoneDown'); break;
        case 'nudge': Sfx.play('shove'); buzz(35); break;
        case 'tiltWarning': Sfx.play('fail'); buzz([60, 60, 60]); showBanner('DANGER', 'ONE MORE NUDGE AND YOU TILT', 1.4, C.blood); break;
        case 'tilt': Sfx.play('drain'); buzz(300); shake = 1.2; showBanner('TILT', 'FLIPPERS ARE DEAD THIS BALL', 2.4, C.blood); break;
        case 'enemyHit': Sfx.play(e.kind === 'boss' ? 'bossHit' : 'enemyHit'); buzz(e.kind === 'boss' ? 40 : 18); popup(e.x, e.y - 30, '+' + e.points, C.bone); if (e.kind === 'boss') shake = 0.5; break;
        case 'enemyKill': Sfx.play('kill'); Sfx.play('splat'); buzz(30); bursts.push({ x: e.x, y: e.y, t: 0 }); gore(e.x, e.y, false); shake = Math.max(shake, 0.25); popup(e.x, e.y - 12, '+' + e.souls + ' SOUL' + (e.souls > 1 ? 'S' : ''), C.soul); break;
        case 'bossDefeated': Sfx.play('bossDown'); Sfx.play('splat', 1); buzz([80, 60, 80, 60, 150]); shake = 1.5; bursts.push({ x: e.x, y: e.y, t: 0, big: true }); gore(e.x, e.y, true);
          showBanner('THE LICH FALLS', '+' + e.points.toLocaleString('en-US') + '  +' + e.souls + ' SOULS', 2.6, C.lantern); break;
        case 'ballSaved': Sfx.play('serve'); buzz(40); showBanner('BALL SAVED', 'BACK ON THE PLUNGER', 1.4); break;
        case 'drain': Sfx.play('drain'); buzz(150); shake = 1; showBanner(e.last ? 'LAST BALL LOST' : 'BALL LOST', e.last ? '' : 'THE DEAD CLAIM ANOTHER', 1.2, C.blood); break;
        case 'shop': Sfx.play('shop'); break;
        case 'gameOver': Sfx.play('gameOver'); overTime = 0; break;
        case 'newBest': Sfx.play('newBest'); break;
        case 'shove': Sfx.play('shove'); break;
      }
    }
  }

  // ---- drawing one zone ------------------------------------------------------------------------
  // drawZone draws in the zone's own coordinates (0..540 x 0..960); things the physics keeps in
  // whole-table coordinates have the zone's y0 taken off.
  const trail = [];
  // spinning gates: a spin speed (frames a second) that slows down, and the frame it's on
  const spinners = {};
  function spinAll(dt) { for (const k in spinners) { const q = spinners[k]; q.phase = (q.phase + q.vel * dt) % 8; q.vel = Math.max(0, q.vel - dt * (8 + q.vel * 1.2)); } }
  const lit = (zone, id, dur) => { const t = game.hits[table.zones[zone].id + ':' + id]; return t === undefined ? 0 : Math.max(0, 1 - (game.world.time - t) / dur); };
  const tombFrame = (id) => [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 3;

  function drawZone(zi, t) {
    const Z = game.zones[zi], def = Z.def, w = game.world, y0 = Z.y0;
    const parts = (table.common || []).filter(c => !def.parts.some(p => p.id === c.id)).concat(def.parts);
    // blood splats on the floor (fading out after a few seconds)
    for (const sp of splats) {
      if (sp.y < y0 - 60 || sp.y > y0 + FH + 60) continue;
      const a = sp.t < 3 ? 0.8 : Math.max(0, 0.8 * (1 - (sp.t - 3) / 2));
      ctx.fillStyle = `rgba(110,0,0,${a.toFixed(2)})`;
      for (const [dx, dy, r] of sp.blobs) { ctx.beginPath(); ctx.arc(sp.x + dx, sp.y - y0 + dy, r, 0, Math.PI * 2); ctx.fill(); }
    }
    // flowing slime down the outlanes
    const tile = ARTDEF.sprites.slime;
    if (tile && img.slime && !img.slime.failed) {
      for (const [x, ya, yb] of ((ARTDEF.slime || {})[def.id] || [])) {
        ctx.save(); ctx.beginPath(); ctx.rect(x - tile.size[0] / 2, ya, tile.size[0], yb - ya); ctx.clip();
        const off = (t * 40) % tile.size[1];
        for (let y = ya - tile.size[1] + off; y < yb; y += tile.size[1]) spr('slime', 0, x, y + tile.size[1] / 2, { alpha: 0.75 });
        ctx.restore();
      }
    }
    // the zone's frame: the artwork around its edges (one PNG per zone, see ART-LIST.md)
    const fr = img['frame:' + def.id];
    if (fr && !fr.failed && fr.width) ctx.drawImage(fr, 0, 0, FW, FH);
    for (const [name, x, y, pin] of (ARTDEF.decor[def.id] || [])) spr(name, pin !== undefined ? pin : loopFrame(name, t, x * 0.13), x, y);
    if (def.id === 'crypt') {
      const dur = 1.6;
      const since = game.clock - game.toyTime;
      const f = since >= 0 && since < dur ? 1 + Math.min(6, Math.floor(since / dur * 7)) : 0;
      spr('grave_arm', f, 245, 668, { scale: 0.85 });
    }
    // lanes, holes, targets
    for (const p of parts) {
      if (p.type === 'lane') spr('lane_skull', game.lit[p.id] ? 1 : 0, p.x, p.y);
      if (p.type === 'rollover') spr('lane_skull', ((game.rolls || {})[p.group] || {})[p.id] ? 1 : 0, p.x, p.y);
      if (p.type === 'spinner') {
        const [[ax, ay], [bx, by]] = p.points, sp = spinners[zi + '/' + p.id];
        spr('spinner', sp ? Math.floor(sp.phase) : 0, (ax + bx) / 2, (ay + by) / 2, { rot: Math.atan2(by - ay, bx - ax), w: Math.hypot(bx - ax, by - ay) + 4 });
      }
      if (p.type === 'kicker') spr('wall_kicker', lit(zi, p.id, 0.15) > 0 ? 1 : 0, p.x, p.y, { flip: p.x > FW / 2 });
      if (p.type === 'saucer') {
        const sc = w.saucers.find(q => q.id === zi + '/' + p.id);
        if (p.cannon) spr('bone_cannon', sc && sc.ball ? 1 : 0, p.x, Math.max(p.y, 24));
        else if (p.lift) spr('bell_rope', sc && !sc.off ? 1 : 0, p.x, p.y, { scale: sc && !sc.off ? 1 + 0.08 * Math.sin(t * 8) : 1 });
        else spr('crypt_hole', (sc && sc.ball) || game.mission ? 1 : 0, p.x, p.y);
      }
      if (p.type === 'kickback' && game.mods.kickback) spr('kickback', game.kickbackReady ? 1 : 0, p.x, p.y);
      if (p.type === 'post' && !p.plain) spr('tombstone', tombFrame(p.id), p.x, p.y - 6, { scale: p.r / 12 * 0.9 });
    }
    // a zombie stands just in front of each drop target, facing the flippers
    for (const sg of Z.drops) spr('zombie_target', sg.down ? 1 : 0, (sg.ax + sg.bx) / 2 + sg.face.x * 12, (sg.ay + sg.by) / 2 - y0 + sg.face.y * 12,
      { rot: sg.face.x ? Math.atan2(sg.face.y, sg.face.x) - Math.PI : 0, scale: 0.9 });
    for (const c of Z.eyes) spr('eye_target', c.closed ? 3 : loopFrame('eye_target', t * 0.25, c.x * 0.1) % 3, c.x, c.y - y0, { scale: lit(zi, c.id.slice(c.id.indexOf('/') + 1), 0.2) > 0 ? 1.12 : 1 });
    // slingshots
    for (const p of parts.filter(q => q.type === 'sling')) {
      const xs = p.points.map(q => q[0]), ys = p.points.map(q => q[1]);
      spr(p.points[0][0] < FW / 2 ? 'sling_left' : 'sling_right', lit(zi, p.id, 0.14) > 0 ? 1 : 0,
        (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
    }
    // bumpers
    for (const p of parts.filter(q => q.type === 'bumper')) {
      const k = lit(zi, p.id, 0.22);
      const f = k > 0 ? (k > 0.5 ? (p.look === 'bell' ? 3 : 2) : (p.look === 'bell' ? 1 + Math.floor(t * 12) % 2 : 3)) : (p.look === 'bell' ? 0 : loopFrame(p.look, t, p.x * 0.05) % 2);
      spr(p.look, f, p.x, p.y, { scale: 1 - 0.05 * k });
    }
    // enemies
    for (const en of Z.enemies) {
      if (!en.alive) continue;
      const ex = en.x, ey = en.y - y0;
      const hurt = game.clock - en.hurtAt < 0.15;
      const born = Math.min(1, (game.clock - (en.bornAt || -9)) / 0.4);
      if (en.kind === 'boss') {
        const f = hurt ? 2 : en.hp <= en.maxHp / 3 ? 3 : loopFrame('lich', t) % 2;
        critter('lich', f, ex, ey, { scale: born, alpha: born });
        // health bar
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(ex - 40, ey - 66, 80, 8);
        ctx.fillStyle = en.hp <= en.maxHp / 3 ? C.blood : C.ooze; ctx.fillRect(ex - 39, ey - 65, 78 * Math.max(0, en.hp) / en.maxHp, 6);
      } else {
        const name = en.kind === 'zombie' ? 'zombie' : en.kind === 'witch' ? 'witch' : 'bat';
        const big = { bat: 1.25, witch: 1.3, zombie: 1.15 }[name];
        critter(name, loopFrame(name, t, en.phase * 3), ex, ey, { flip: en.dir < 0 && name !== 'bat', scale: born * big, alpha: hurt ? 0.5 + 0.5 * Math.sin(t * 60) : born });
        if (en.maxHp > 1 && en.hp < en.maxHp) { ctx.fillStyle = C.blood; ctx.fillRect(ex - 10, ey - en.r - 12, 20 * en.hp / en.maxHp, 3); }
      }
    }
    // plunger and ball-save light (Crypt)
    if (def.parts.some(p => p.type === 'plunger')) {
      const pl = w.plunger;
      spr('plunger', pl.pull > 0.05 ? 1 : 0, (pl.x0 + pl.x1) / 2, pl.y - y0 + pl.pull * pl.maxPull);
      spr('ballsave', game.ballSaveOn() ? 1 : 0, 244, 878, { alpha: game.ballSaveOn() ? 0.75 + 0.25 * Math.sin(t * 10) : 1 });
    }
    // flippers (dark when the table has tilted)
    for (const f of w.flippers) {
      if (f.zone !== zi) continue;
      const k = f.len / 78, o = { rot: f.side === 'L' ? f.angle : f.angle - Math.PI, scale: k, alpha: game.tilted ? 0.45 : 1 };
      spr(f.side === 'L' ? 'flipper_left' : 'flipper_right', f.held ? 1 : 0, f.px, f.py - y0, o);
    }
  }

  // the ball, bursts and popups, drawn over every zone in whole-table coordinates
  function drawBall(t, onRamp) {
    const b = game.ball;
    if (b && b.alive && !!b.layer === onRamp) {
      const up = onRamp ? 1.15 : 1;       // a ball up on a ramp is nearer the glass: bigger, with its shadow further off
      ctx.save(); if (up !== 1) { ctx.translate(b.x, b.y); ctx.scale(up, up); ctx.translate(-b.x, -b.y); }
      trail.push({ x: b.x, y: b.y }); if (trail.length > 6) trail.shift();
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 900) for (let i = 0; i < trail.length - 1; i++) {
        ctx.fillStyle = `rgba(190,255,160,${0.05 + i * 0.04})`;
        ctx.beginPath(); ctx.arc(trail[i].x, trail[i].y, b.r * (0.5 + i * 0.08), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(b.x + 3 * up * up, b.y + 4 * up * up, b.r, 0, Math.PI * 2); ctx.fill();
      spr('ball_glow', 0, b.x, b.y, { alpha: Math.min(1, 0.3 + sp / 2500) });
      spr('ball', 0, b.x, b.y, { alpha: b.heldBy ? 0.6 + 0.4 * Math.sin(t * 20) : 1 });
      ctx.restore();
    }
  }
  function drawFx() {
    for (const bu of bursts) spr('poof', Math.floor(bu.t * 14), bu.x, bu.y, { scale: bu.big ? 2.2 : 1, alpha: 0.6 });
    for (const d of blood) {
      const a = 1 - d.t / d.life;
      ctx.fillStyle = `rgba(${150 + Math.floor(70 * a)},0,0,${Math.max(0, a).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (0.6 + 0.4 * a), 0, Math.PI * 2); ctx.fill();
    }
    for (const p of popups) {
      ctx.globalAlpha = 1 - p.t / 0.8;
      ctx.font = font(19); ctx.fillStyle = p.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = '#000'; ctx.shadowBlur = 4; ctx.fillText(p.text, p.x, p.y - p.t * 40); ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  // ---- HUD -----------------------------------------------------------------------------------
  const font = (sz, w = 600) => `${w} ${sz}px Oswald, sans-serif`;
  function missionLine(x, y, width) {
    const m = game.mission;
    ctx.textBaseline = 'middle';
    if (m) {
      const k = Math.max(0, m.left / m.def.time);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y - 9, width, 18);
      ctx.fillStyle = k < 0.25 ? C.blood : C.lantern; ctx.fillRect(x, y - 9, width * k, 18);
      ctx.font = font(13); ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
      ctx.fillText(m.def.name + ': ' + m.def.goal.toUpperCase() + '  ' + (m.got) + '/' + m.def.need, x + 6, y + 1);
      ctx.textAlign = 'right'; ctx.fillText(Math.ceil(m.left) + 's', x + width - 6, y + 1);
    } else {
      ctx.font = font(12, 500); ctx.fillStyle = C.dim; ctx.textAlign = 'center';
      const z = game.zones[game.zone];
      const danger = game.tiltDanger();
      let goal = z.ropeLit ? 'THE BELL ROPE IS LIT: SHOOT THE GAP IN THE LEFT LANE' : z.def.goal;
      if (game.tilted) { goal = 'TILT'; ctx.fillStyle = C.blood; }
      else if (danger >= game.cfg.tiltWarnAt) { goal = 'DANGER: NO MORE NUDGES FOR A FEW SECONDS'; ctx.fillStyle = C.blood; }
      ctx.fillText(goal, x + width / 2, y + 1);
    }
  }
  function drawHUD(t) {
    const zoneName = game.zones[game.zone].def.name;
    const rank = game.cfg.ranks[game.rank];
    if (barH > 0) {
      ctx.setTransform(s, 0, 0, s, ox, oy - barH * s);
      spr('topbar', 0, FW / 2, barH / 2, { w: W / s + 4, h: barH });
      const k = Math.min(1, barH / 130);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.font = font(36 * Math.max(0.85, k)); ctx.fillStyle = C.bone; ctx.shadowColor = C.ooze; ctx.shadowBlur = 10;
      ctx.fillText(game.score.toLocaleString('en-US'), FW / 2, 30 * k + 6);
      ctx.shadowBlur = 0;
      ctx.font = font(14, 500); ctx.fillStyle = C.dim;
      ctx.fillText(zoneName + '  \u00b7  ' + rank + (game.multiplier > 1 ? '  \u00b7  x' + game.multiplier : ''), FW / 2, 62 * k + 6);
      ctx.textAlign = 'left'; ctx.font = font(15, 500);
      ctx.fillText('BALL ' + Math.min(game.ballNum, game.cfg.ballsPerGame) + '/' + game.cfg.ballsPerGame, 12, 18);
      spr('soul', loopFrame('soul', t), 20, 42);
      ctx.fillStyle = C.soul; ctx.fillText(String(game.souls), 34, 42);
      // which zone you're in: three stacked blocks
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === game.zone ? C.ooze : 'rgba(185,169,217,0.25)';
        ctx.fillRect(FW - 104, 40 - i * 10, 22, 7);
      }
      ctx.textAlign = 'right'; ctx.fillStyle = C.dim; ctx.font = font(11, 500); ctx.fillText('BEST ' + game.best.toLocaleString('en-US'), FW - 110, 30);
      missionLine(10, barH - 26 * Math.max(0.7, k), FW - 20);
    } else {
      // no room for a bar: score in the top corners, mission line on the apron
      ctx.setTransform(s, 0, 0, s, ox, oy);
      ctx.textBaseline = 'middle'; ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
      ctx.textAlign = 'right'; ctx.font = font(22); ctx.fillStyle = C.bone; ctx.fillText(game.score.toLocaleString('en-US'), FW - 8, 18);
      ctx.font = font(11, 500); ctx.fillStyle = C.dim;
      ctx.fillText('BALL ' + Math.min(game.ballNum, game.cfg.ballsPerGame) + '/' + game.cfg.ballsPerGame + '  ' + rank, FW - 8, 38);
      ctx.textAlign = 'left'; spr('soul', loopFrame('soul', t), 74, 22); ctx.font = font(16); ctx.fillStyle = C.soul; ctx.fillText(String(game.souls), 88, 23);
      ctx.shadowBlur = 0;
      missionLine(60, 878, FW - 120);
    }
    // the TILT button
    if (game.state === 'play' || game.state === 'ready') {
      ctx.setTransform(s, 0, 0, s, ox, oy);
      const danger = game.tilted || game.tiltDanger() >= game.cfg.tiltWarnAt;
      const f = game.tilted ? 3 : tiltPressed > 0 ? 1 : danger ? 2 : 0;
      spr('tilt_button', f, TILT_BTN.x + TILT_BTN.w / 2, TILT_BTN.y + TILT_BTN.h / 2);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const r = pauseBtnRect();
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8cde8';
    ctx.fillRect(r.x + r.w * 0.34, r.y + r.h * 0.3, r.w * 0.11, r.h * 0.4);
    ctx.fillRect(r.x + r.w * 0.55, r.y + r.h * 0.3, r.w * 0.11, r.h * 0.4);
  }

  // ---- overlays: hints, popups, banners, menus ---------------------------------------------------
  function card(x, y, w, h) { spr('card', 0, x + w / 2, y + h / 2, { w, h }); }
  function button(label, x, y, w, h, hot, act, sub) {
    spr('button', hot ? 1 : 0, x + w / 2, y + h / 2, { w, h });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = font(sub ? 18 : 21); ctx.fillStyle = C.bone; ctx.fillText(label, x + w / 2, y + h / 2 + (sub ? -8 : 1));
    if (sub) { ctx.font = font(12, 500); ctx.fillStyle = C.dim; ctx.fillText(sub, x + w / 2, y + h / 2 + 13); }
    menuButtons.push({ x: ox + x * s, y: oy + y * s, w: w * s, h: h * s, act });
  }
  function drawOverlays(t, dt) {
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    menuButtons = [];
    if (game.state === 'ready') {
      card(30, 262, 450, 330);
      spr('logo', 0, 255, 320, { scale: 0.62 });
      ctx.font = font(16);
      const lines = [['FLIPPERS', 'hold the left or right half of the screen'], ['LAUNCH', 'pull down on the right half, let go'],
        ['TILT', 'the button at the bottom bumps the table'], ['OUTLANES', 'bump a ball in an outlane back in'],
        ['CLIMB', 'the stairs up the middle take you up a level'], ['SOULS', 'kill monsters, spend souls between balls']];
      lines.forEach(([a, b], i) => {
        ctx.textAlign = 'right'; ctx.fillStyle = C.lantern; ctx.fillText(a, 140, 380 + i * 30);
        ctx.textAlign = 'left'; ctx.fillStyle = C.bone; ctx.fillText(b, 150, 380 + i * 30);
      });
      ctx.textAlign = 'center'; ctx.font = font(12, 500); ctx.fillStyle = C.dim;
      ctx.fillText('Keys: Z and M flip, hold SPACE to launch, T bumps (X / N to one side), P pauses', 255, 570);
    }
    const onPlungerZone = Math.abs(camY - zoneTop(game.zoneAt(table.serve[1]))) < 2;
    if (game.ballWaiting() && game.state !== 'over' && onPlungerZone) {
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
        ctx.font = font(15); ctx.textAlign = 'right';
        ctx.fillText('PULL DOWN', 494, 790); ctx.fillText('AND LET GO', 494, 808);
        ctx.globalAlpha = 1; ctx.textAlign = 'center';
      }
    }
    // banners
    if (banner) {
      banner.t += dt;
      if (banner.t > banner.dur) banner = bannerQueue.shift() || null;
      else {
        const k = Math.min(1, banner.t * 6), out = Math.max(0, (banner.t - banner.dur + 0.25) / 0.25);
        ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(255, 640); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
        spr('banner', 0, 0, 0, { w: 440, h: banner.sub ? 96 : 76 });
        ctx.font = '40px Creepster, Oswald, sans-serif'; ctx.fillStyle = banner.color;
        ctx.fillText(banner.text, 0, banner.sub ? -12 : -2);
        if (banner.sub) { ctx.font = font(15); ctx.fillStyle = C.bone; ctx.fillText(banner.sub.length > 52 ? banner.sub.slice(0, 50) + '...' : banner.sub, 0, 26); }
        ctx.restore();
      }
    }
    if (game.state === 'shop') drawShop(t);
    if (game.state === 'over') {
      overTime += dt;
      card(45, 320, 420, 260);
      ctx.font = '60px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.blood; ctx.fillText('GAME OVER', 255, 375);
      ctx.font = font(22); ctx.fillStyle = C.bone; ctx.fillText('SCORE ' + game.score.toLocaleString('en-US'), 255, 428);
      ctx.font = font(16, 500); ctx.fillStyle = C.lantern; ctx.fillText('RANK: ' + game.cfg.ranks[game.rank], 255, 458);
      const best = game.score > 0 && game.score >= game.best;
      ctx.fillStyle = best ? C.ooze : C.dim; ctx.font = font(18);
      ctx.fillText(best ? 'NEW BEST SCORE!' : 'BEST ' + game.best.toLocaleString('en-US'), 255, 492);
      if (overTime > 0.8) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4); ctx.fillStyle = C.lantern; ctx.fillText('TAP TO PLAY AGAIN', 255, 540); ctx.globalAlpha = 1; }
    }
  }
  function drawShop(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(5,2,12,0.7)'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    card(20, 150, 470, 640);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '40px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze; ctx.fillText('SPEND YOUR SOULS', 255, 200);
    spr('soul', loopFrame('soul', t), 215, 244, { scale: 1.3 });
    ctx.font = font(24); ctx.fillStyle = C.soul; ctx.textAlign = 'left'; ctx.fillText(game.souls + ' SOULS', 232, 245);
    ctx.textAlign = 'center'; ctx.font = font(13, 500); ctx.fillStyle = C.dim;
    ctx.fillText('Pick one upgrade for the rest of the game, or keep your souls for later', 255, 274);
    game.shop.offers.forEach((u, i) => {
      const y = 300 + i * 120, can = game.souls >= u.cost;
      ctx.globalAlpha = can ? 1 : 0.45;
      button('', 45, y, 420, 104, can, () => buyUpgrade(i));
      const iconIndex = game.cfg.upgrades.findIndex(q => q.id === u.id);
      spr('upgrade_icons', iconIndex, 95, y + 52, { scale: 1.1 });
      ctx.textAlign = 'left'; ctx.font = font(22); ctx.fillStyle = C.bone; ctx.fillText(u.name, 140, y + 34);
      ctx.font = font(14, 500); ctx.fillStyle = C.dim; ctx.fillText(u.text, 140, y + 62);
      ctx.textAlign = 'right'; ctx.font = font(20); ctx.fillStyle = can ? C.soul : C.blood; ctx.fillText(u.cost + '', 440, y + 34);
      spr('soul', 0, 452, y + 34, { scale: 0.7 });
      ctx.globalAlpha = 1;
    });
    button('KEEP MY SOULS', 110, 680, 290, 60, false, skipShop, 'NEXT BALL');
  }
  function drawPause() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(5,2,12,0.72)'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    menuButtons = [];
    card(80, 230, 350, 430);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '50px Creepster, Oswald, sans-serif'; ctx.fillStyle = C.ooze; ctx.fillText('PAUSED', 255, 290);
    button('RESUME', 110, 340, 290, 60, true, () => setPaused(false));
    button('SOUND: ' + (settings.sound ? 'ON' : 'OFF'), 110, 414, 290, 60, false, () => { settings.sound = !settings.sound; Sfx.on = settings.sound; saveSettings(); });
    button('BUZZ: ' + (settings.buzz ? 'ON' : 'OFF'), 110, 488, 290, 60, false, () => { settings.buzz = !settings.buzz; saveSettings(); if (settings.buzz) buzz(25); });
    button('NEW GAME', 110, 562, 290, 60, false, () => { setPaused(false); newGame(); });
  }

  // ---- the frame -------------------------------------------------------------------------------
  function draw(t, dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05020a'; ctx.fillRect(0, 0, W, H);
    if (!ready()) {
      ctx.fillStyle = C.ooze; ctx.font = `${24 * dpr}px Creepster, Oswald, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('DIGGING UP THE TABLE...', W / 2, H / 2);
      return;
    }
    // the camera: sits on the zone the ball is in, and scrolls when the ball changes zone
    camY += (zoneTop(game.zone) - camY) * Math.min(1, dt / Math.max(0.05, game.cfg.zoneScrollTime) * 4);
    if (Math.abs(zoneTop(game.zone) - camY) < 0.5) camY = zoneTop(game.zone);
    const sh = shake > 0 ? shake * 4 : 0;
    shake = Math.max(0, shake - dt * 3);
    let jx = sh ? (Math.random() - 0.5) * sh * s : 0, jy = sh ? (Math.random() - 0.5) * sh * s : 0;
    if (nudgeKick) { nudgeKick.t += dt; const k = Math.max(0, 1 - nudgeKick.t / 0.15); jx -= nudgeKick.dir * 6 * k * s; jy += (nudgeKick.dir ? 2 : 6) * k * s; if (k <= 0) nudgeKick = null; }
    const viewTop = oy - barH * s, viewH = (FH + barH) * s;
    for (let zi = 0; zi < game.zones.length; zi++) {
      const off = game.zones[zi].y0 - camY;          // where this zone's top sits in the view
      if (off >= FH || off + FH <= -barH) continue;
      const zy = oy + off * s + jy;
      const bg = bgCv[table.zones[zi].id];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save(); ctx.beginPath();
      const top = Math.max(viewTop, zy), bottom = Math.min(viewTop + viewH, zy + FH * s);
      ctx.rect(ox, top, FW * s, bottom - top); ctx.clip();
      if (bg) ctx.drawImage(bg, ox + jx, zy);
      ctx.setTransform(s, 0, 0, s, ox + jx, zy);
      drawZone(zi, t);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, viewTop, FW * s, viewH); ctx.clip();
    ctx.setTransform(s, 0, 0, s, ox + jx, oy - camY * s + jy);
    // the ball on the playfield, then the ramps over it, then a ball riding a ramp
    drawBall(t, false);
    for (const z of table.zones) {
      const rim = img['ramps:' + z.id];
      if (rim && !rim.failed && rim.width) ctx.drawImage(rim, 0, z.y0 || 0, FW, FH);
    }
    drawBall(t, true);
    drawFx();
    ctx.restore();
    for (let i = popups.length - 1; i >= 0; i--) { popups[i].t += dt; if (popups[i].t > 0.8) popups.splice(i, 1); }
    for (let i = bursts.length - 1; i >= 0; i--) { bursts[i].t += dt; if (bursts[i].t > 0.45) bursts.splice(i, 1); }
    for (let i = blood.length - 1; i >= 0; i--) { const d = blood[i]; d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - 4 * dt; d.vy *= 1 - 4 * dt; if (d.t > d.life) blood.splice(i, 1); }
    for (let i = splats.length - 1; i >= 0; i--) { splats[i].t += dt; if (splats[i].t > 5) splats.splice(i, 1); }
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
    tiltPressed = Math.max(0, tiltPressed - dt);
    spinAll(dt);
    draw(clock, dt);
    requestAnimationFrame(frame);
  }

  resize();
  loadArt();
  requestAnimationFrame(frame);

  // ---- test hook ----------------------------------------------------------------------
  window.PINBALL = {
    game, settings, ready,
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) { clock += dt; handle(game.update(dt)); if (i < n - 1) draw(clock, dt); } draw(clock, dt); },
    hold(side, on) { keys[side] = on; syncFlippers(); },
    pull(p) { game.setPull(p); },
    nudge(dir) { nudge(dir); },
    bump() { nudgeBump(); },
    tiltButton: () => tiltBtnRect(),
    release() { launch(); },
    pause(v) { setPaused(v); },
    buy(i) { buyUpgrade(i); },
    skipShop,
    newGame,
  };
})();
