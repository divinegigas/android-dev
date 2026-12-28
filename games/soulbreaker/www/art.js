'use strict';
/* Soulbreaker: everything you see and touch. Screens, the painted (in code) backdrop of fire and clouds,
 * bricks, the angel's shield, the ball, effects, the scoreboard, input and the main loop.
 * Rules live in game.js, sounds in audio.js. Test hook: window.SOULBREAKER.
 * The layout is 360 x 740 units; u = CSS pixels per unit. */
(function () {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const W = CFG.W, H = CFG.H;
  const TAU = Math.PI * 2;
  const FONT_METAL = "'New Rocker', 'Cinzel', serif";
  const FONT_CLASSIC = "'Cinzel', serif";
  const FONT_PLAIN = "'Oswald', sans-serif";

  loadSave();
  let game = new Game();
  game.input.mode = SAVE.controls;
  let screen = 'title';        // title | play | pause | over | clear
  let dpr = 1, cssW = 360, cssH = 740, u = 1, ox = 0, oy = 0, S = 1;
  let vx0 = 0, vx1 = W, vy0 = 0, vy1 = H;   // the visible area in units (wider or taller than 360 x 740)
  let clock = 0;
  let last = 0;

  // ------------------------------------------------------------ effects state
  const fx = {
    parts: [], embers: [], shake: 0, flash: 0, flashColor: '255,255,255', redFlash: 0,
    slow: 0, scorePulse: 0, scoreShake: 0, comboPop: 0, erupt: 0, eruptX: W / 2,
    banner: null,           // { text, sub, color, t }
    trail: [], brickFlash: new Map(), shown: 0, results: null, firstServe: true,
  };

  // ------------------------------------------------------------ layout
  function cssInset(name) {
    try { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0; } catch (e) { return 0; }
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cssW = window.innerWidth; cssH = window.innerHeight;
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    if (cv.style) { cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px'; }
    const sat = cssInset('--sat'), sab = cssInset('--sab');
    u = Math.min(cssW / W, (cssH - sat - sab) / H);
    ox = (cssW - W * u) / 2;
    oy = sat + (cssH - sat - sab - H * u) / 2;
    S = u * dpr;
    vx0 = -ox / u; vx1 = (cssW - ox) / u; vy0 = -oy / u; vy1 = (cssH - oy) / u;
    buildSprites();
  }

  // ------------------------------------------------------------ pre-rendered sprites
  const SPR = {};
  function offscreen(wu, hu) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(wu * S)); c.height = Math.max(1, Math.ceil(hu * S));
    const g = c.getContext('2d'); g.scale(S, S);
    return [c, g];
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  const BRICK_COL = {
    R: { light: '#ff6a55', base: '#c8161e', dark: '#4e0306', edge: '#ffb09a', shard: ['#ff3b2f', '#ff8a5c', '#8e0b10'] },
    P: { light: '#d29bff', base: '#7a2bc8', dark: '#250845', edge: '#ecd2ff', shard: ['#a45cff', '#e0b8ff', '#4a1480'] },
    G: { light: '#fff3a8', base: '#d8a21c', dark: '#5c3c02', edge: '#fffbe0', shard: ['#ffd54a', '#fff6c2', '#a87508'] },
  };
  function drawBrick(g, type, hp, maxHp, w, h) {
    const c = BRICK_COL[type];
    const p = 1;
    const gr = g.createLinearGradient(0, p, 0, p + h);
    gr.addColorStop(0, c.light); gr.addColorStop(0.45, c.base); gr.addColorStop(1, c.dark);
    rr(g, p, p, w, h, 3); g.fillStyle = gr; g.fill();
    // glossy band
    g.save(); rr(g, p, p, w, h, 3); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(p, p, w, h * 0.38);
    g.restore();
    // bevel
    g.lineWidth = 0.8; g.strokeStyle = c.edge; g.globalAlpha = 0.7;
    g.beginPath(); g.moveTo(p + 2.5, p + 0.8); g.lineTo(p + w - 2.5, p + 0.8); g.stroke();
    g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1;
    rr(g, p + 0.5, p + 0.5, w - 1, h - 1, 3); g.stroke();
    const cx = p + w / 2, cy = p + h / 2;
    // emblems: purple gets a cross rune, gold an embossed ring with a diamond
    if (type === 'P') {
      g.strokeStyle = 'rgba(30,0,60,0.55)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx, cy - 5); g.lineTo(cx, cy + 5); g.moveTo(cx - 4, cy - 1.5); g.lineTo(cx + 4, cy - 1.5); g.stroke();
      g.strokeStyle = 'rgba(255,230,255,0.45)'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(cx + 0.6, cy - 5); g.lineTo(cx + 0.6, cy + 5); g.stroke();
    } else if (type === 'G') {
      g.strokeStyle = 'rgba(90,55,0,0.7)'; g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(cx, cy, 6.5, 4.2, 0, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,255,230,0.8)';
      g.beginPath(); g.moveTo(cx, cy - 2.8); g.lineTo(cx + 2.2, cy); g.lineTo(cx, cy + 2.8); g.lineTo(cx - 2.2, cy); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(120,80,0,0.6)'; g.lineWidth = 0.6;
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx + sx * 9, cy - 4); g.lineTo(cx + sx * 13, cy); g.lineTo(cx + sx * 9, cy + 4); g.stroke(); }
    }
    // cracks: one set per hit taken
    const dmg = maxHp - hp;
    if (dmg > 0) {
      g.save(); rr(g, p, p, w, h, 3); g.clip();
      g.strokeStyle = 'rgba(15,0,0,0.85)'; g.lineWidth = 1.1;
      const seeds = [[0.3, 0.2, 1], [0.7, 0.85, -1], [0.5, 0.1, 1]];
      for (let k = 0; k < dmg; k++) {
        const [sx, sy, dir] = seeds[k];
        let x = p + w * sx, y = p + h * sy;
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 4; s++) { x += dir * (3 + s); y += (s % 2 ? -2.5 : 4) * (sy < 0.5 ? 1 : -1); g.lineTo(x, y); }
        g.stroke();
        g.strokeStyle = 'rgba(255,230,200,0.35)'; g.lineWidth = 0.5; g.stroke();
        g.strokeStyle = 'rgba(15,0,0,0.85)'; g.lineWidth = 1.1;
      }
      g.restore();
    }
  }
  function buildSprites() {
    const B = CFG.brick;
    for (const t of Object.keys(CFG.types)) {
      const max = CFG.types[t].hp;
      for (let hp = 1; hp <= max; hp++) {
        const [c, g] = offscreen(B.w + 2, B.h + 2);
        drawBrick(g, t, hp, max, B.w, B.h);
        SPR['brick' + t + hp] = c;
      }
    }
    // soft glow (used for the ball, sparks and flashes)
    {
      const [c, g] = offscreen(64, 64);
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,240,200,0.55)');
      gr.addColorStop(0.6, 'rgba(255,190,90,0.14)'); gr.addColorStop(1, 'rgba(255,150,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      SPR.glow = c;
    }
    {
      const [c, g] = offscreen(64, 64);
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,200,120,0.9)'); gr.addColorStop(0.4, 'rgba(255,90,20,0.35)'); gr.addColorStop(1, 'rgba(200,20,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      SPR.fireGlow = c;
    }
    // clouds: three puffy blobs, lit gold from above
    SPR.clouds = [];
    for (let k = 0; k < 3; k++) {
      const [c, g] = offscreen(170, 70);
      const rnd = mulberry32(17 + k * 31);
      for (let i = 0; i < 14; i++) {
        const x = 25 + rnd() * 120, y = 30 + rnd() * 18 - Math.abs(x - 85) * 0.12, r = 14 + rnd() * 20;
        const gr = g.createRadialGradient(x, y - r * 0.4, r * 0.1, x, y, r);
        gr.addColorStop(0, 'rgba(255,250,235,0.95)'); gr.addColorStop(0.55, 'rgba(250,225,190,0.55)'); gr.addColorStop(1, 'rgba(230,190,160,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      SPR.clouds.push(c);
    }
    buildBackdrop();
  }
  // the still part of the backdrop, painted once per resize at screen size
  function buildBackdrop() {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const g = c.getContext('2d');
    g.setTransform(S, 0, 0, S, ox * dpr, oy * dpr);
    const gr = g.createLinearGradient(0, vy0, 0, vy1);
    const span = vy1 - vy0, at = (y) => clamp01((y - vy0) / span);
    gr.addColorStop(0, '#f3e3b6');
    gr.addColorStop(at(60), '#c9a774');
    gr.addColorStop(at(190), '#3b2340');
    gr.addColorStop(at(380), '#1a0b1f');
    gr.addColorStop(at(560), '#2a0a0c');
    gr.addColorStop(at(690), '#6e1606');
    gr.addColorStop(1, '#c2400a');
    g.fillStyle = gr; g.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
    // cathedral windows, faint, down the middle of the dark
    g.globalAlpha = 0.11;
    for (const [x, w] of [[60, 46], [180, 62], [300, 46]]) {
      const top = 230, h = 260;
      g.beginPath(); g.moveTo(x - w / 2, top + h); g.lineTo(x - w / 2, top + w * 0.5);
      g.quadraticCurveTo(x - w / 2, top, x, top - w * 0.35); g.quadraticCurveTo(x + w / 2, top, x + w / 2, top + w * 0.5);
      g.lineTo(x + w / 2, top + h); g.closePath();
      const wg = g.createLinearGradient(0, top, 0, top + h); wg.addColorStop(0, '#ffcf7a'); wg.addColorStop(1, '#7a1d10');
      g.fillStyle = wg; g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, top - w * 0.2); g.lineTo(x, top + h);
      for (let yy = top + 40; yy < top + h; yy += 48) { g.moveTo(x - w / 2, yy); g.lineTo(x + w / 2, yy); }
      g.stroke();
    }
    g.globalAlpha = 1;
    // vignette at the sides
    const vg = g.createLinearGradient(vx0, 0, vx1, 0);
    vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(0.18, 'rgba(0,0,0,0)'); vg.addColorStop(0.82, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg; g.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
    SPR.backdrop = c;
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // ------------------------------------------------------------ drawing: backdrop
  function drawSky() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(SPR.backdrop, 0, 0);
    setWorld();
    // light rays from heaven
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const a = -0.55 + i * 0.18 + Math.sin(clock * 0.15 + i) * 0.03;
      const alpha = 0.035 + 0.02 * Math.sin(clock * 0.7 + i * 1.7);
      ctx.fillStyle = `rgba(255,236,190,${alpha})`;
      ctx.beginPath(); ctx.moveTo(W / 2 - 10, vy0 - 20); ctx.lineTo(W / 2 + 10, vy0 - 20);
      ctx.lineTo(W / 2 + Math.sin(a + 0.05) * 700, vy0 + Math.cos(a) * 520);
      ctx.lineTo(W / 2 + Math.sin(a - 0.05) * 700, vy0 + Math.cos(a) * 520); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // drifting clouds along the top
    ctx.save();
    const rows = [[vy0 - 10, 0.7, 9], [72, 0.55, 14], [118, 0.32, 6]];
    rows.forEach(([y, alpha, speed], ri) => {
      ctx.globalAlpha = alpha;
      for (let k = 0; k < 4; k++) {
        const spanW = 560, x = ((k * 150 + ri * 70 + clock * speed) % spanW) - 160 + (vx0 < 0 ? vx0 : 0);
        const img = SPR.clouds[(k + ri) % 3];
        ctx.drawImage(img, x, y + Math.sin(clock * 0.4 + k) * 3, 170, 70);
      }
    });
    ctx.restore();
  }

  function drawFire() {
    const t = clock;
    const base = CFG.fireY - 8;
    const er = fx.erupt;
    ctx.save();
    // heat glow
    const gg = ctx.createLinearGradient(0, base - 90 - er * 120, 0, vy1);
    gg.addColorStop(0, 'rgba(255,60,0,0)'); gg.addColorStop(0.5, `rgba(255,80,10,${0.28 + er * 0.3})`); gg.addColorStop(1, 'rgba(255,170,40,0.75)');
    ctx.fillStyle = gg; ctx.fillRect(vx0, base - 90 - er * 120, vx1 - vx0, vy1 - base + 90 + er * 120);
    // molten floor: bright at the flames, sinking to dark red at the very bottom
    const mg = ctx.createLinearGradient(0, base, 0, Math.max(vy1, base + 60));
    mg.addColorStop(0, '#ff8a1c'); mg.addColorStop(0.35, '#d23a06'); mg.addColorStop(1, '#3a0602');
    ctx.fillStyle = mg; ctx.fillRect(vx0, base, vx1 - vx0, Math.max(vy1, base + 60) - base);
    // flame tongues, three layers back to front
    const layers = [
      { n: 15, h: 46, col0: 'rgba(170,20,0,0.85)', col1: 'rgba(255,80,0,0.0)', sp: 1.1, off: 0 },
      { n: 19, h: 34, col0: 'rgba(255,90,0,0.9)', col1: 'rgba(255,170,30,0.0)', sp: 1.7, off: 9 },
      { n: 24, h: 22, col0: 'rgba(255,215,90,0.95)', col1: 'rgba(255,240,170,0.0)', sp: 2.4, off: 17 },
    ];
    const x0 = vx0 - 10, x1 = vx1 + 10, wdt = x1 - x0;
    for (const L of layers) {
      const y0 = base + L.off;
      const gr = ctx.createLinearGradient(0, y0 - L.h * 2.2, 0, y0 + 26);
      gr.addColorStop(0, L.col1); gr.addColorStop(0.6, L.col0); gr.addColorStop(1, 'rgba(200,40,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      const step = wdt / L.n;
      for (let i = 0; i < L.n; i++) {
        const xa = x0 + i * step, xm = xa + step / 2, xb = xa + step;
        let h = L.h * (0.6 + 0.4 * Math.sin(t * L.sp * 2.3 + i * 1.9) + 0.25 * Math.sin(t * L.sp * 5.1 + i * 3.7));
        const d = Math.abs(xm - fx.eruptX);
        h += er * 170 * Math.exp(-d * d / 2500);
        const sway = Math.sin(t * L.sp * 1.7 + i) * step * 0.35;
        ctx.quadraticCurveTo(xa + step * 0.1, y0 - h * 0.5, xm + sway, y0 - h);
        ctx.quadraticCurveTo(xb - step * 0.1, y0 - h * 0.5, xb, y0);
      }
      ctx.lineTo(x1, y0 + 26); ctx.lineTo(x0, y0 + 26); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // embers
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const e of fx.embers) {
      const a = clamp01(e.life / e.max) * 0.9;
      ctx.globalAlpha = a;
      ctx.drawImage(SPR.fireGlow, e.x - e.s, e.y - e.s, e.s * 2, e.s * 2);
    }
    ctx.restore();
  }

  // the side walls and the gold bar under the scoreboard
  function drawFrame() {
    ctx.save();
    for (const [x0, x1] of [[vx0, CFG.wallL], [CFG.wallR, vx1]]) {
      const gr = ctx.createLinearGradient(x0, 0, x1, 0);
      const inner = x0 < W / 2 ? 1 : 0;
      gr.addColorStop(inner ? 0 : 1, '#0b0609'); gr.addColorStop(inner ? 1 : 0, '#2b1a1f');
      ctx.fillStyle = gr; ctx.fillRect(x0, CFG.wallTop - 6, x1 - x0, CFG.fireY - CFG.wallTop + 6);
      const xe = inner ? x1 : x0;
      const lg = ctx.createLinearGradient(0, CFG.wallTop, 0, CFG.fireY);
      lg.addColorStop(0, '#ffe8a0'); lg.addColorStop(0.6, '#b07a1a'); lg.addColorStop(1, 'rgba(255,110,20,0.9)');
      ctx.strokeStyle = lg; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(xe, CFG.wallTop); ctx.lineTo(xe, CFG.fireY + 10); ctx.stroke();
      // studs
      ctx.fillStyle = 'rgba(214,170,80,0.55)';
      for (let y = CFG.wallTop + 30; y < CFG.fireY - 10; y += 60) { ctx.beginPath(); ctx.arc((x0 + x1) / 2 + (inner ? 0.5 : -0.5), y, 1.6, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ drawing: the play
  function drawBricks() {
    const B = CFG.brick;
    for (const k of game.bricks) {
      if (!k.alive) continue;
      ctx.drawImage(SPR['brick' + k.type + k.hp], k.x - 1, k.y - 1, B.w + 2, B.h + 2);
      const f = fx.brickFlash.get(k.id);
      if (f > 0) { ctx.fillStyle = `rgba(255,255,255,${f * 0.8})`; rr(ctx, k.x, k.y, k.w, k.h, 3); ctx.fill(); }
    }
    // a faint gold sheen sliding across the gold bricks
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const sx = ((clock * 90) % 520) - 80;
    for (const k of game.bricks) {
      if (!k.alive || k.type !== 'G') continue;
      const d = k.x + k.w / 2 - sx;
      if (Math.abs(d) > 30) continue;
      ctx.globalAlpha = (1 - Math.abs(d) / 30) * 0.45;
      ctx.fillStyle = '#fff7d0'; rr(ctx, k.x, k.y, k.w, k.h, 3); ctx.fill();
    }
    ctx.restore();
  }

  function drawPaddle() {
    const p = game.paddle, x = p.x, y = CFG.paddleY, w = p.w, h = CFG.paddleH;
    ctx.save();
    // feathered wings tucked behind the shield
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(x + s * (w / 2 - 6), y + 3); ctx.scale(s, 1);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = `rgba(255,248,230,${0.85 - i * 0.15})`;
        ctx.beginPath(); ctx.ellipse(6 + i * 2.6, -3 - i * 2.2, 9 - i, 2.6, -0.5 - i * 0.18, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    // halo glow under the shield
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35;
    ctx.drawImage(SPR.glow, x - w * 0.7, y - 18, w * 1.4, 40);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // the shield bar
    const gr = ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#fffbe2'); gr.addColorStop(0.35, '#f3c850'); gr.addColorStop(0.7, '#a6700e'); gr.addColorStop(1, '#5a3600');
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + h * 0.55);
    ctx.quadraticCurveTo(x - w / 2, y, x - w / 2 + 8, y);
    ctx.lineTo(x + w / 2 - 8, y); ctx.quadraticCurveTo(x + w / 2, y, x + w / 2, y + h * 0.55);
    ctx.quadraticCurveTo(x + w / 2 - 4, y + h, x, y + h + 2);
    ctx.quadraticCurveTo(x - w / 2 + 4, y + h, x - w / 2, y + h * 0.55);
    ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,0,0.8)'; ctx.lineWidth = 1; ctx.stroke();
    // engraved lines and the gem
    ctx.strokeStyle = 'rgba(120,70,0,0.55)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 6, y + 4); ctx.lineTo(x + w / 2 - 6, y + 4); ctx.stroke();
    const gem = ctx.createRadialGradient(x - 1, y + 4, 0.5, x, y + 5, 5);
    gem.addColorStop(0, '#ffffff'); gem.addColorStop(0.5, '#8fd8ff'); gem.addColorStop(1, '#1f5fa8');
    ctx.fillStyle = gem; ctx.beginPath(); ctx.moveTo(x, y + 0.5); ctx.lineTo(x + 4.5, y + 5); ctx.lineTo(x, y + 10); ctx.lineTo(x - 4.5, y + 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawBall() {
    const b = game.ball;
    if (game.state === 'lost' || game.state === 'over') return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // trail
    for (let i = 0; i < fx.trail.length; i++) {
      const t = fx.trail[i], a = (i + 1) / fx.trail.length;
      ctx.globalAlpha = a * 0.35;
      const s = b.r * (1.2 + a * 1.6);
      ctx.drawImage(SPR.glow, t.x - s, t.y - s, s * 2, s * 2);
    }
    // glow: the ball is always the brightest thing on the table
    const pulse = 1 + 0.08 * Math.sin(clock * 12);
    ctx.globalAlpha = 0.95;
    const gs = b.r * 5 * pulse;
    ctx.drawImage(SPR.glow, b.x - gs, b.y - gs, gs * 2, gs * 2);
    ctx.restore();
    ctx.save();
    const gr = ctx.createRadialGradient(b.x - 1.6, b.y - 1.8, 0.5, b.x, b.y, b.r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.65, '#fffbe8'); gr.addColorStop(1, '#ffd36a');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.restore();
    // waiting on the shield: a ring that fills up to the auto launch
    if (game.state === 'serve') {
      const f = clamp01(game.serveTime / CFG.autoLaunch);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,240,190,0.25)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 7, 0, TAU); ctx.stroke();
      if (pointers.size === 0) {
        ctx.strokeStyle = 'rgba(255,240,190,0.9)';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 7, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawParts() {
    ctx.save();
    for (const p of fx.parts) {
      const a = clamp01(p.life / p.max);
      if (p.kind === 'shard') {
        ctx.globalAlpha = Math.min(1, a * 1.6);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.moveTo(-p.s, -p.s * 0.4); ctx.lineTo(p.s * 0.8, -p.s * 0.7); ctx.lineTo(p.s * 0.4, p.s * 0.8); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.s;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'ring') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = p.color; ctx.lineWidth = 2.5 * a + 0.5;
        const r = p.s + (1 - a) * p.grow;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'glow') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
        const s = p.s * (1.3 - a * 0.3);
        ctx.drawImage(SPR.glow, p.x - s, p.y - s, s * 2, s * 2);
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'text') {
        const pop = p.max - p.life < 0.12 ? 1 + (0.12 - (p.max - p.life)) * 5 : 1;
        ctx.globalAlpha = Math.min(1, a * 2.2);
        ctx.font = `${Math.round(p.s * pop)}px ${FONT_METAL}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,0,0,0.85)'; ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ drawing: scoreboard
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function drawHUD() {
    // the dark panel and the gold bar the ball bounces off
    ctx.save();
    const pg = ctx.createLinearGradient(0, vy0, 0, CFG.wallTop);
    pg.addColorStop(0, 'rgba(8,3,10,0.15)'); pg.addColorStop(0.55, 'rgba(12,4,14,0.72)'); pg.addColorStop(1, 'rgba(10,3,10,0.92)');
    ctx.fillStyle = pg; ctx.fillRect(vx0, vy0, vx1 - vx0, CFG.wallTop - vy0);
    const bar = ctx.createLinearGradient(0, CFG.wallTop - 7, 0, CFG.wallTop);
    bar.addColorStop(0, '#fff1b5'); bar.addColorStop(0.45, '#d9a531'); bar.addColorStop(1, '#6a4206');
    ctx.fillStyle = bar; ctx.fillRect(vx0, CFG.wallTop - 7, vx1 - vx0, 7);
    // a pointed arch in the middle of the bar
    ctx.beginPath(); ctx.moveTo(W / 2 - 46, CFG.wallTop - 7); ctx.quadraticCurveTo(W / 2 - 22, CFG.wallTop - 8, W / 2, CFG.wallTop - 15);
    ctx.quadraticCurveTo(W / 2 + 22, CFG.wallTop - 8, W / 2 + 46, CFG.wallTop - 7); ctx.closePath();
    ctx.fillStyle = bar; ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(70,40,0,0.8)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();

    // score: big, loud, top centre. Grows with the combo, slams and shakes on big hits
    const mult = game.mult;
    const grow = 1 + Math.min(mult - 1, 11) * 0.035;
    const pulse = 1 + fx.scorePulse * 0.28;
    const size = 38 * grow * pulse;
    const shx = fx.scoreShake ? (Math.random() - 0.5) * fx.scoreShake * 5 : 0;
    const shy = fx.scoreShake ? (Math.random() - 0.5) * fx.scoreShake * 5 : 0;
    const cx = W / 2 + shx, cy = 44 + shy;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${size.toFixed(1)}px ${FONT_METAL}`;
    const txt = fmt(fx.shown);
    const hot = Math.min(1, (mult - 1) / 8);
    const sg = ctx.createLinearGradient(0, cy - size / 2, 0, cy + size / 2);
    sg.addColorStop(0, '#fffbe6'); sg.addColorStop(0.5, hot > 0.5 ? '#ffb43a' : '#ffd864'); sg.addColorStop(1, hot > 0.5 ? '#ff4a12' : '#b97a12');
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(25,5,0,0.95)'; ctx.strokeText(txt, cx, cy);
    if (fx.scorePulse > 0.05) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fx.scorePulse * 0.6;
      ctx.drawImage(SPR.glow, cx - size * 2.2, cy - size * 0.9, size * 4.4, size * 1.8); ctx.restore();
    }
    ctx.fillStyle = sg; ctx.fillText(txt, cx, cy);
    ctx.restore();

    // combo multiplier under the score
    if (mult >= 2) {
      const ps = 1 + fx.comboPop * 0.6;
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const s = (13 + Math.min(mult, 12) * 0.9) * ps;
      ctx.font = `${s.toFixed(1)}px ${FONT_METAL}`;
      const label = '×' + mult + (mult >= CFG.comboMax ? ' MAX' : '');
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(clock * 14);
      ctx.drawImage(SPR.fireGlow, W / 2 - 40, 57, 80, 36);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,0,0,0.9)'; ctx.strokeText(label, W / 2, 75);
      ctx.fillStyle = mult >= 8 ? '#fff2c0' : mult >= 4 ? '#ffb02e' : '#ff7a3a';
      ctx.fillText(label, W / 2, 75);
      ctx.restore();
    } else if (SAVE.best > 0) {
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `600 9px ${FONT_PLAIN}`; ctx.fillStyle = 'rgba(255,230,170,0.55)';
      ctx.fillText('BEST ' + fmt(SAVE.best), W / 2, 74);
      ctx.restore();
    }

    // balls left: little lights on the left
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = `700 8px ${FONT_CLASSIC}`; ctx.fillStyle = 'rgba(255,225,160,0.75)';
    ctx.fillText('LIGHT', 16, 30);
    for (let i = 0; i < CFG.balls; i++) {
      const x = 22 + i * 17, y = 48;
      const on = i < game.balls;
      if (on) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7;
        ctx.drawImage(SPR.glow, x - 14, y - 14, 28, 28); ctx.restore();
        ctx.fillStyle = '#fffbea';
      } else ctx.fillStyle = 'rgba(80,40,30,0.8)';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
      if (!on) { ctx.strokeStyle = 'rgba(255,90,40,0.5)'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    ctx.restore();

    // pause button on the right
    const pb = PAUSE_BTN;
    ctx.save();
    ctx.fillStyle = 'rgba(20,8,14,0.8)'; ctx.strokeStyle = '#d6a640'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(pb.x + pb.w / 2, pb.y + pb.h / 2, 15, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(pb.x + pb.w / 2 - 6, pb.y + pb.h / 2 - 7, 4, 14); ctx.fillRect(pb.x + pb.w / 2 + 2, pb.y + pb.h / 2 - 7, 4, 14);
    ctx.restore();
  }
  const PAUSE_BTN = { x: 318, y: 26, w: 34, h: 34 };

  // ------------------------------------------------------------ buttons and panels
  let buttons = [];         // rebuilt every frame for the current screen
  let pressed = null;
  function button(id, x, y, w, h, label, fn, opt = {}) {
    buttons.push({ id, x, y, w, h, fn });
    const down = pressed === id;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); if (down) ctx.scale(0.95, 0.95);
    const big = opt.big;
    const gr = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    if (opt.dim) { gr.addColorStop(0, '#3a2830'); gr.addColorStop(1, '#1a0f14'); }
    else { gr.addColorStop(0, big ? '#8e1410' : '#4a1c22'); gr.addColorStop(1, big ? '#3a0503' : '#1d0a0e'); }
    ctx.beginPath();
    const ww = w / 2, hh = h / 2, c = Math.min(10, hh * 0.6);
    ctx.moveTo(-ww + c, -hh); ctx.lineTo(ww - c, -hh); ctx.lineTo(ww, 0); ctx.lineTo(ww - c, hh); ctx.lineTo(-ww + c, hh); ctx.lineTo(-ww, 0); ctx.closePath();
    ctx.fillStyle = gr; ctx.fill();
    const eg = ctx.createLinearGradient(0, -hh, 0, hh); eg.addColorStop(0, '#fff0b0'); eg.addColorStop(0.5, '#d59a2a'); eg.addColorStop(1, '#7a4a08');
    ctx.strokeStyle = opt.dim ? 'rgba(200,160,90,0.45)' : eg; ctx.lineWidth = big ? 2.4 : 1.6; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = big ? `${opt.size || 26}px ${FONT_METAL}` : `700 ${opt.size || 13}px ${FONT_CLASSIC}`;
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,0,0,0.9)'; ctx.strokeText(label, 0, 1);
    ctx.fillStyle = opt.dim ? 'rgba(255,230,190,0.6)' : '#ffe7a0'; ctx.fillText(label, 0, 1);
    if (opt.arrows) {
      for (const sx of [-1, 1]) {
        const ax = sx * (ww - 26);
        ctx.beginPath(); ctx.moveTo(ax + sx * 6, 0); ctx.lineTo(ax - sx * 2, -6); ctx.lineTo(ax - sx * 2, 6); ctx.closePath();
        ctx.fillStyle = '#e8b448'; ctx.fill();
      }
    }
    ctx.restore();
  }
  function panel(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(14,5,12,0.94)';
    ctx.beginPath(); ctx.moveTo(x, y + 26); ctx.quadraticCurveTo(x, y, x + w / 2, y - 12); ctx.quadraticCurveTo(x + w, y, x + w, y + 26);
    ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    const eg = ctx.createLinearGradient(0, y - 12, 0, y + h); eg.addColorStop(0, '#fff0b0'); eg.addColorStop(0.4, '#c88d22'); eg.addColorStop(1, '#6a3f06');
    ctx.strokeStyle = eg; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  function dim(a) { ctx.save(); ctx.fillStyle = `rgba(5,0,6,${a})`; ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0); ctx.restore(); }
  function text(str, x, y, size, font, color, opt = {}) {
    ctx.save(); ctx.textAlign = opt.align || 'center'; ctx.textBaseline = 'middle';
    const m = /^(\d{3}) (.*)$/.exec(font);
    ctx.font = m ? `${m[1]} ${size}px ${m[2]}` : `${size}px ${font}`;
    if (opt.stroke !== false) { ctx.lineJoin = 'round'; ctx.lineWidth = opt.lw || Math.max(2, size * 0.12); ctx.strokeStyle = opt.strokeColor || 'rgba(15,0,0,0.92)'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y); ctx.restore();
  }
  const SCHEMES = ['touch', 'hold', 'tilt'];
  const SCHEME_NAME = { touch: 'TOUCH', hold: 'HOLD', tilt: 'TILT' };
  function controlsLine(m = SAVE.controls) {
    if (m === 'touch') return 'THE SHIELD JUMPS TO YOUR FINGER';
    if (m === 'hold') return 'HOLD THE LEFT OR RIGHT SIDE TO MOVE';
    return tilt.seen ? 'LEAN THE PHONE TO MOVE • TAP TO LAUNCH' : 'LEAN THE PHONE TO MOVE (PHONE APP ONLY)';
  }
  function setControls(m) {
    SAVE.controls = m; game.input.mode = m; storeSave(); SOUND.click();
    if (m === 'tilt') { askTiltPermission(); tilt.zeroOnNext = false; }
  }
  function cycleControls(d = 1) { setControls(SCHEMES[(SCHEMES.indexOf(SAVE.controls) + d + SCHEMES.length) % SCHEMES.length]); }
  function toggle(key) {
    SAVE[key] = !SAVE[key]; storeSave();
    SOUND.click(); if (key === 'vibe') buzz(40);
  }

  // sliders: rebuilt every frame like buttons; dragging one sets its value from the finger's x
  let sliders = [];
  let dragging = null;     // { id, pointerId }
  function slider(id, x, y, w, label, value, min, max, set, fmtV) {
    const h = 34;
    sliders.push({ id, x, y, w, h, min, max, set });
    const f = clamp01((value - min) / (max - min));
    ctx.save();
    text(label, x, y + 6, 11, '700 ' + FONT_CLASSIC, 'rgba(255,225,170,0.9)', { align: 'left', lw: 3 });
    text(fmtV(value), x + w, y + 6, 13, FONT_METAL, '#ffe7a0', { align: 'right', lw: 3 });
    const ty = y + 24;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, x, ty - 3, w, 6, 3); ctx.fill();
    const tg = ctx.createLinearGradient(x, 0, x + w, 0); tg.addColorStop(0, '#8e1410'); tg.addColorStop(1, '#ffb02e');
    ctx.fillStyle = tg; rr(ctx, x, ty - 3, Math.max(6, w * f), 6, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(214,166,64,0.7)'; ctx.lineWidth = 1; rr(ctx, x, ty - 3, w, 6, 3); ctx.stroke();
    const kx = x + w * f, act = dragging && dragging.id === id;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = act ? 0.8 : 0.4;
    ctx.drawImage(SPR.glow, kx - 18, ty - 18, 36, 36); ctx.restore();
    const kg = ctx.createRadialGradient(kx - 2, ty - 2, 1, kx, ty, 9);
    kg.addColorStop(0, '#fffbe6'); kg.addColorStop(0.6, '#e8b448'); kg.addColorStop(1, '#7a4a08');
    ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(kx, ty, act ? 10 : 9, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2a1400'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  }
  function sliderAt(sl, x) {
    const f = clamp01((x - sl.x) / sl.w);
    sl.set(sl.min + f * (sl.max - sl.min));
  }

  // ------------------------------------------------------------ tilt (the phone's lean, from its motion sensor)
  const tilt = { seen: false, gamma: 0, raw: 0, zeroOnNext: false, asked: false };
  function askTiltPermission() {
    // iPhones ask first; Android just sends the readings
    try {
      const D = window.DeviceOrientationEvent;
      if (!tilt.asked && D && typeof D.requestPermission === 'function') { tilt.asked = true; D.requestPermission().catch(() => {}); }
    } catch (e) { /* not available */ }
  }
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    tilt.seen = true;
    tilt.raw = e.gamma;
    if (tilt.zeroOnNext) { tilt.zeroOnNext = false; SAVE.tiltZero = e.gamma; storeSave(); }
    tilt.gamma = e.gamma - SAVE.tiltZero;
  });
  function tiltNow() { return tiltAmount(tilt.gamma, SAVE.tiltSens); }
  // the little bar in OPTIONS that shows the lean live
  function drawTiltMeter(x, y, w) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, x, y, w, 12, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(214,166,64,0.6)'; ctx.lineWidth = 1; rr(ctx, x, y, w, 12, 6); ctx.stroke();
    if (tilt.seen) {
      ctx.fillStyle = 'rgba(255,230,160,0.35)'; ctx.fillRect(x + w / 2 - 0.5, y + 2, 1, 8);
      const v = tiltNow();
      const kx = x + w / 2 + v * (w / 2 - 6);
      ctx.fillStyle = Math.abs(v) >= 1 ? '#ffb02e' : '#fffbe6';
      ctx.beginPath(); ctx.arc(kx, y + 6, 5, 0, TAU); ctx.fill();
    } else {
      text('NO TILT SENSOR HERE', x + w / 2, y + 6, 8, '600 ' + FONT_PLAIN, 'rgba(255,220,180,0.8)', { stroke: false });
    }
    ctx.restore();
  }

  let optionsFrom = 'title';
  function openOptions(from) { optionsFrom = from; setScreen('options'); SOUND.click(); }
  function drawOptions() {
    dim(0.7);
    panel(28, 112, 304, 512);
    text('OPTIONS', W / 2, 136, 32, FONT_METAL, '#ffd864', { lw: 6 });
    text('CONTROLS', W / 2, 172, 11, '700 ' + FONT_CLASSIC, 'rgba(255,225,170,0.85)', { lw: 3 });
    SCHEMES.forEach((m, k) => {
      const on = SAVE.controls === m;
      button('sch-' + m, 44 + k * 92, 184, 88, 38, SCHEME_NAME[m], () => setControls(m), { size: 13, dim: !on });
    });
    text(controlsLine(), W / 2, 236, 9, '600 ' + FONT_PLAIN, 'rgba(255,235,200,0.85)', { lw: 3 });
    slider('tiltSens', 52, 256, 256, 'TILT SENSITIVITY', SAVE.tiltSens, 0.5, 2, (v) => { SAVE.tiltSens = Math.round(v * 20) / 20; }, (v) => v.toFixed(2) + '×');
    drawTiltMeter(52, 300, 180);
    button('tiltZero', 240, 292, 68, 28, 'CENTRE', () => { if (tilt.seen) { SAVE.tiltZero = tilt.raw; tilt.gamma = 0; storeSave(); buzz(30); } SOUND.click(); }, { size: 10, dim: !tilt.seen });
    text(tilt.seen ? 'HOLD THE PHONE HOW YOU PLAY, THEN TAP CENTRE' : 'TILT WORKS IN THE PHONE APP', W / 2, 332, 8, '600 ' + FONT_PLAIN, 'rgba(255,225,190,0.6)', { stroke: false });
    slider('volume', 52, 350, 256, 'SOUND', SAVE.volume, 0, 1, (v) => { setVolume(Math.round(v * 20) / 20); previewSound(); }, (v) => v <= 0 ? 'OFF' : Math.round(v * 100) + '%');
    text('MUSIC COMES IN A LATER STAGE', W / 2, 398, 8, '600 ' + FONT_PLAIN, 'rgba(255,225,190,0.5)', { stroke: false });
    button('vib', 52, 414, 256, 36, SAVE.vibe ? 'VIBRATION: ON' : 'VIBRATION: OFF', () => toggle('vibe'), { size: 12, dim: !SAVE.vibe });
    button('shk', 52, 460, 256, 36, SAVE.shake ? 'SCREEN SHAKE: ON' : 'SCREEN SHAKE: OFF', () => toggle('shake'), { size: 12, dim: !SAVE.shake });
    const pb = SAVE.playsBy || {};
    text(`RUNS PLAYED  •  TOUCH ${pb.touch || 0}   HOLD ${pb.hold || 0}   TILT ${pb.tilt || 0}`, W / 2, 516, 9, '600 ' + FONT_PLAIN, 'rgba(255,225,190,0.7)', { stroke: false });
    button('back', W / 2 - 90, 548, 180, 50, 'BACK', () => { storeSave(); SOUND.click(); setScreen(optionsFrom); }, { big: true, size: 22 });
  }
  let lastPreview = 0;
  function previewSound() { if (clock - lastPreview > 0.12) { lastPreview = clock; sfx('pop', 0.9, 1 + Math.random() * 0.3); } }

  function drawLogo(y) {
    const s = 50 + Math.sin(clock * 2) * 1.2;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.15 * Math.sin(clock * 3);
    ctx.drawImage(SPR.fireGlow, W / 2 - 190, y - 70, 380, 140);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.font = `${s}px ${FONT_METAL}`;
    const fit = Math.min(1, 328 / ctx.measureText('SOULBREAKER').width);
    ctx.translate(W / 2, y); ctx.scale(fit, fit); ctx.translate(-W / 2, -y);
    const g = ctx.createLinearGradient(0, y - s / 2, 0, y + s / 2);
    g.addColorStop(0, '#fffbe6'); g.addColorStop(0.4, '#ffd060'); g.addColorStop(0.75, '#ff6a18'); g.addColorStop(1, '#a81400');
    ctx.lineJoin = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = '#120204'; ctx.strokeText('SOULBREAKER', W / 2, y);
    ctx.lineWidth = 2; ctx.strokeStyle = '#ffe9a6'; ctx.strokeText('SOULBREAKER', W / 2, y);
    ctx.fillStyle = g; ctx.fillText('SOULBREAKER', W / 2, y);
    ctx.restore();
  }

  function drawTitle() {
    dim(0.45);
    drawLogo(232);
    text('SMASH  •  BURN  •  ASCEND', W / 2, 276, 12, '700 ' + FONT_CLASSIC, '#ffe2a0', { lw: 3 });
    button('play', W / 2 - 100, 330, 200, 64, 'PLAY', () => startRun(), { big: true, size: 32 });
    text('CONTROLS', W / 2, 428, 11, FONT_CLASSIC, 'rgba(255,225,170,0.8)', { lw: 3 });
    button('ctl', W / 2 - 100, 440, 200, 38, SCHEME_NAME[SAVE.controls], () => cycleControls(1), { size: 15, arrows: true });
    text(controlsLine(), W / 2, 492, 10, '600 ' + FONT_PLAIN, 'rgba(255,235,200,0.85)', { lw: 3 });
    button('opt', W / 2 - 70, 514, 140, 36, 'OPTIONS', () => openOptions('title'), { size: 13 });
    if (SAVE.best > 0) text('BEST  ' + fmt(SAVE.best), W / 2, 582, 16, FONT_METAL, '#ffd864', { lw: 4 });
    text('STAGE 2 PLAYTEST', W / 2, 612, 9, '600 ' + FONT_PLAIN, 'rgba(255,220,170,0.5)', { stroke: false });
  }

  function drawPause() {
    dim(0.62);
    panel(50, 220, 260, 260);
    text('PAUSED', W / 2, 246, 34, FONT_METAL, '#ffd864', { lw: 6 });
    button('resume', 75, 282, 210, 54, 'RESUME', () => setScreen('play'), { big: true, size: 24 });
    button('ctl', 75, 350, 210, 36, 'CONTROLS: ' + SCHEME_NAME[SAVE.controls], () => cycleControls(1), { size: 12 });
    text(controlsLine(), W / 2, 396, 9, '600 ' + FONT_PLAIN, 'rgba(255,235,200,0.8)', { lw: 3 });
    button('opt', 75, 410, 102, 36, 'OPTIONS', () => openOptions('pause'), { size: 11 });
    button('quit', 183, 410, 102, 36, 'QUIT', () => { game = newGame(); setScreen('title'); }, { size: 11, dim: true });
  }

  function drawResults() {
    const R = fx.results; if (!R) return;
    const t = clock - R.t0;
    dim(Math.min(0.7, t * 1.5));
    const won = R.won;
    // banner slam (a win also gets spinning rays of light behind it)
    const sl = Math.min(1, t / 0.28);
    const sc = 1 + (1 - sl) * 2.2;
    if (won) {
      ctx.save(); ctx.translate(W / 2, 214); ctx.rotate(clock * 0.2);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = sl;
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        ctx.fillStyle = `rgba(255,230,150,${0.10 + 0.05 * Math.sin(clock * 3 + i)})`;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -260); ctx.lineTo(14, -260); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    if (won) {
      text('CLEARED!', W / 2 + 0, 214, 54 * sc, FONT_METAL, '#fff0b0', { lw: 9, strokeColor: '#2a1400' });
      text('THE PIT IS EMPTY', W / 2, 258, 12, FONT_CLASSIC, 'rgba(255,240,200,0.95)', { lw: 3 });
    } else {
      const wob = t < 0.6 ? Math.sin(t * 60) * (0.6 - t) * 6 : 0;
      text('BURNED', W / 2 + wob, 206, 60 * sc, FONT_METAL, '#ff4a1c', { lw: 9, strokeColor: '#160000' });
      text('THE LIGHT BURNS OUT', W / 2, 252, 13, FONT_CLASSIC, 'rgba(255,200,170,0.95)', { lw: 3 });
    }
    if (t < 0.6) return;
    panel(40, 290, 280, won ? 238 : 206);
    let y = 316;
    const row = (label, val, col) => {
      text(label, 64, y, 12, `700 ` + FONT_CLASSIC, 'rgba(255,225,170,0.85)', { align: 'left', lw: 3 });
      text(val, 296, y, 15, FONT_METAL, col || '#ffe7a0', { align: 'right', lw: 4 }); y += 26;
    };
    row('BRICKS BROKEN', R.broken + ' / ' + R.total);
    row('BEST CHAIN', '×' + Math.min(CFG.comboMax, R.bestCombo + 0));
    if (won) row('SPARED LIGHT ×' + R.ballsLeft, '+' + fmt(R.bonus), '#bfe8ff');
    // total counts up
    const ct = clamp01((t - 0.9) / 1.2);
    const shown = Math.round(R.score * (1 - Math.pow(1 - ct, 3)));
    if (ct > 0 && ct < 1 && Math.floor(t * 30) !== R.tick) { R.tick = Math.floor(t * 30); sfx('wall', 0.35, 1.6); }
    if (ct >= 1 && !R.landed) { R.landed = true; SOUND.crack(); buzz(25); fx.shake = Math.max(fx.shake, 4); }
    y += 8;
    text('SCORE', W / 2, y, 11, `700 ` + FONT_CLASSIC, 'rgba(255,225,170,0.85)', { lw: 3 }); y += 30;
    const pop = R.landed ? 1 + Math.max(0, 0.25 - (t - 2.1)) * 1.2 : 1;
    text(fmt(shown), W / 2, y, 38 * pop, FONT_METAL, won ? '#ffe27a' : '#ffb07a', { lw: 7 }); y += 34;
    if (R.landed) {
      if (R.isBest) text('NEW BEST!', W / 2, y, 18 + Math.sin(clock * 8) * 1.5, FONT_METAL, '#9ff0ff', { lw: 5 });
      else text('BEST  ' + fmt(SAVE.best), W / 2, y, 13, FONT_METAL, 'rgba(255,225,170,0.8)', { lw: 4 });
    }
    if (t > 2.2) {
      const by = won ? 546 : 514;
      button('again', 52, by, 152, 54, 'PLAY AGAIN', () => startRun(), { big: true, size: 20 });
      button('menu', 212, by, 96, 54, 'MENU', () => { game = newGame(); setScreen('title'); }, { size: 13 });
    }
  }

  function drawServeHint() {
    if (game.state !== 'serve' || screen !== 'play') return;
    const a = fx.firstServe ? 0.95 : 0.6;
    const y = CFG.paddleY - 70;
    if (fx.firstServe) text(controlsLine(), W / 2, y - 18, 10, `600 ` + FONT_PLAIN, `rgba(255,235,200,${a})`, { lw: 3 });
    text(SAVE.controls === 'touch' ? 'LIFT YOUR FINGER TO LAUNCH' : SAVE.controls === 'hold' ? 'LET GO TO LAUNCH' : 'TAP TO LAUNCH', W / 2, y, 12, `700 ` + FONT_CLASSIC,
      `rgba(255,230,160,${a * (0.75 + 0.25 * Math.sin(clock * 5))})`, { lw: 3 });
  }

  function drawBanner() {
    const b = fx.banner; if (!b) return;
    const t = clock - b.t;
    if (t > b.dur) { fx.banner = null; return; }
    const sl = Math.min(1, t / 0.18), out = clamp01((b.dur - t) / 0.3);
    const sc = 1 + (1 - sl) * 1.6;
    ctx.save(); ctx.globalAlpha = out;
    text(b.text, W / 2, b.y, b.size * sc, FONT_METAL, b.color, { lw: 7 });
    if (b.sub) text(b.sub, W / 2, b.y + b.size * 0.75, 13, `700 ` + FONT_CLASSIC, 'rgba(255,230,200,0.95)', { lw: 3 });
    ctx.restore();
  }

  // ------------------------------------------------------------ effects
  function burst(x, y, type, n, power) {
    const cols = BRICK_COL[type].shard;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = (60 + Math.random() * 180) * power;
      fx.parts.push({ kind: 'shard', x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        g: 520, life: 0.6 + Math.random() * 0.5, max: 1.1, s: 2 + Math.random() * 3, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 20, color: cols[i % cols.length] });
    }
    for (let i = 0; i < n * 0.7; i++) {
      const a = Math.random() * TAU, sp = (120 + Math.random() * 260) * power;
      fx.parts.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 200, life: 0.25 + Math.random() * 0.25, max: 0.5, s: 1.2, color: type === 'G' ? '#fff2b0' : '#ffd0a0' });
    }
    fx.parts.push({ kind: 'glow', x, y, life: 0.25, max: 0.25, s: 26 * power });
    fx.parts.push({ kind: 'ring', x, y, life: 0.35, max: 0.35, s: 6, grow: 26 * power, color: BRICK_COL[type].edge });
  }
  function floatText(x, y, str, size, color) {
    fx.parts.push({ kind: 'text', x, y, vx: 0, vy: -42, g: 0, life: 0.9, max: 0.9, s: size, text: str, color });
  }
  function shake(m) { if (SAVE.shake) fx.shake = Math.max(fx.shake, m); }

  function handleEvents() {
    for (const e of game.events) {
      if (e.type === 'break') {
        const gold = e.brick.type === 'G';
        burst(e.x, e.y, e.brick.type, gold ? 16 : 10, gold ? 1.3 : 1);
        SOUND.brick(e.combo, gold);
        buzz(gold ? 35 : 18);
        fx.scorePulse = 1; fx.scoreShake = Math.min(1, 0.25 + e.mult * 0.08 + (gold ? 0.3 : 0));
        if (e.mult >= 2) fx.comboPop = 1;
        shake(gold ? 4 : 1.5 + Math.min(e.mult, 8) * 0.25);
        floatText(e.x, e.y - 6, '+' + e.pts, Math.min(22, 11 + e.mult * 0.9), e.mult >= 6 ? '#fff2c0' : e.mult >= 3 ? '#ffc04a' : '#ffe7b0');
        if (e.combo === 5 || e.combo === 8 || e.combo === CFG.comboMax - 1) {
          const words = { 5: 'RAMPAGE!', 8: 'SLAUGHTER!' };
          bannerOf(words[e.combo] || 'HOLY CARNAGE!', 330, e.combo >= 8 ? '#fff0b0' : '#ffb02e', 30);
        }
        if (e.last) {
          fx.slow = 1.4; fx.flash = 1; fx.flashColor = '255,248,220'; shake(10);
          for (let i = 0; i < 4; i++) burst(e.x, e.y, e.brick.type, 14, 1.8);
          fx.parts.push({ kind: 'glow', x: e.x, y: e.y, life: 1.2, max: 1.2, s: 200 });
          SOUND.clear(); buzz([40, 40, 40, 40, 220]);
        }
      } else if (e.type === 'crack') {
        fx.brickFlash.set(e.brick.id, 1);
        burst(e.x, e.y, e.brick.type, 4, 0.6);
        SOUND.crack(); buzz(12);
        fx.scorePulse = Math.max(fx.scorePulse, 0.4);
      } else if (e.type === 'paddle') {
        SOUND.paddle(e.off);
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, sp = 90 + Math.random() * 120;
          fx.parts.push({ kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 300, life: 0.3, max: 0.3, s: 1.2, color: '#fff6d0' });
        }
        if (e.combo >= 6) floatText(e.x, e.y - 22, e.combo + ' CHAIN', 14, '#9ff0ff');
      } else if (e.type === 'wall') {
        SOUND.wall();
      } else if (e.type === 'launch') {
        SOUND.launch(); fx.firstServe = false;
      } else if (e.type === 'lost') {
        fx.erupt = 1; fx.eruptX = e.x; fx.redFlash = 0.8; shake(12);
        SOUND.lost(); buzz([70, 50, 160]);
        for (let i = 0; i < 40; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2, sp = 120 + Math.random() * 320;
          fx.parts.push({ kind: 'spark', x: e.x, y: CFG.fireY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 380, life: 0.8, max: 0.8, s: 2, color: i % 2 ? '#ffb030' : '#ff4a10' });
        }
        if (e.ballsLeft > 0) bannerOf('LIGHT LOST', 420, '#ff5a2a', 40, e.ballsLeft === 1 ? 'LAST LIGHT' : e.ballsLeft + ' LEFT', 1.3);
      } else if (e.type === 'over') {
        SOUND.over();
        fx.pendingResults = 1.2;
      } else if (e.type === 'clear') {
        fx.pendingResults = 1.6;
      }
    }
    game.events.length = 0;
  }
  function bannerOf(text, y, color, size, sub, dur) { fx.banner = { text, y, color, size, sub, t: clock, dur: dur || 0.9 }; }

  function updateFx(dt) {
    fx.shake = Math.max(0, fx.shake - dt * 30);
    fx.flash = Math.max(0, fx.flash - dt * 1.6);
    fx.redFlash = Math.max(0, fx.redFlash - dt * 1.8);
    fx.scorePulse = Math.max(0, fx.scorePulse - dt * 4);
    fx.scoreShake = Math.max(0, fx.scoreShake - dt * 3);
    fx.comboPop = Math.max(0, fx.comboPop - dt * 5);
    fx.erupt = Math.max(0, fx.erupt - dt * 1.2);
    for (const [id, v] of fx.brickFlash) { const nv = v - dt * 6; if (nv <= 0) fx.brickFlash.delete(id); else fx.brickFlash.set(id, nv); }
    for (const p of fx.parts) {
      p.life -= dt;
      if (p.vx != null) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; }
      if (p.vr) p.rot += p.vr * dt;
    }
    fx.parts = fx.parts.filter(p => p.life > 0);
    if (fx.parts.length > 500) fx.parts.splice(0, fx.parts.length - 500);
    // embers drift up out of the fire
    if (Math.random() < dt * (14 + fx.erupt * 60)) fx.embers.push({ x: vx0 + Math.random() * (vx1 - vx0), y: CFG.fireY + 10, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 60, life: 2 + Math.random() * 2, max: 4, s: 2 + Math.random() * 3 });
    for (const e of fx.embers) { e.life -= dt; e.x += (e.vx + Math.sin(clock * 2 + e.y * 0.05) * 12) * dt; e.y += e.vy * dt; }
    fx.embers = fx.embers.filter(e => e.life > 0);
    // score display rolls up to the real score
    const target = (screen === 'clear' && fx.results) ? fx.results.score : game.score;
    if (fx.shown < target) fx.shown = Math.min(target, fx.shown + Math.max(1, (target - fx.shown) * Math.min(1, dt * 12)));
    else fx.shown = target;
    // ball trail
    if (game.state === 'play') { fx.trail.push({ x: game.ball.x, y: game.ball.y }); if (fx.trail.length > 10) fx.trail.shift(); }
    else fx.trail.length = 0;
    if (fx.pendingResults != null) {
      fx.pendingResults -= dt;
      if (fx.pendingResults <= 0) { fx.pendingResults = null; showResults(); }
    }
  }

  // ------------------------------------------------------------ screens
  function newGame() { const g = new Game(); g.input.mode = SAVE.controls; return g; }
  function setScreen(s) {
    screen = s; buttons = []; sliders = []; pressed = null; dragging = null;
    pointers.clear(); game.input.fingers = 0; game.input.dir = 0; game.input.targetX = null;
  }
  function startRun() {
    audioUnlock();
    game = newGame();
    fx.parts = []; fx.results = null; fx.shown = 0; fx.banner = null; fx.slow = 0; fx.pendingResults = null;
    fx.firstServe = true;
    setScreen('play');
    SOUND.click();
  }
  function showResults() {
    const won = game.state === 'clear';
    const isBest = recordRun(game);
    fx.results = { won, isBest, t0: clock, score: game.score, bonus: game.bonus, ballsLeft: game.balls, broken: game.broken,
      total: game.bricks.length, bestCombo: game.bestCombo, landed: false, tick: -1 };
    setScreen(won ? 'clear' : 'over');
  }

  // ------------------------------------------------------------ input
  const pointers = new Map();     // pointerId -> unit x
  const keys = new Set();
  const toUnits = (e) => [(e.clientX - ox) / u, (e.clientY - oy) / u];
  const hit = (bx, x, y) => x >= bx.x && x <= bx.x + bx.w && y >= bx.y && y <= bx.y + bx.h;
  function syncInput() {
    const inp = game.input;
    inp.fingers = pointers.size;
    const kd = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
    if (keys.size && kd !== 0) { inp.mode = 'hold'; inp.dir = kd; return; }
    inp.mode = SAVE.controls;
    inp.dir = 0;
    if (SAVE.controls === 'hold') {
      let l = false, r = false;
      for (const x of pointers.values()) { if (x < W / 2) l = true; else r = true; }
      inp.dir = (r ? 1 : 0) - (l ? 1 : 0);
    } else if (SAVE.controls === 'touch') {
      let lastX = null; for (const x of pointers.values()) lastX = x;
      if (lastX != null) inp.targetX = lastX;
    }
    // tilt: fingers don't steer; the lean is read every frame in tick()
  }
  function onDown(e) {
    audioUnlock();
    if (SAVE.controls === 'tilt') askTiltPermission();
    const [x, y] = toUnits(e);
    if (screen !== 'play') {
      const sl = sliders.find(b => x >= b.x - 10 && x <= b.x + b.w + 10 && y >= b.y && y <= b.y + b.h);
      if (sl) { dragging = { id: sl.id, pointerId: e.pointerId }; sliderAt(sl, x); return; }
      const b = buttons.find(b => hit(b, x, y));
      pressed = b ? b.id : null;
      return;
    }
    if (hit(PAUSE_BTN, x, y)) { pressed = 'pause'; return; }
    pointers.set(e.pointerId, x);
    if (cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    syncInput();
  }
  function onMove(e) {
    const [x] = toUnits(e);
    if (screen !== 'play') {
      if (dragging && dragging.pointerId === e.pointerId) { const sl = sliders.find(b => b.id === dragging.id); if (sl) sliderAt(sl, x); }
      return;
    }
    if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, x); syncInput(); }
    else if (e.pointerType === 'mouse' && SAVE.controls === 'touch' && !keys.size) { game.input.targetX = x; }
  }
  function onUp(e) {
    const [x, y] = toUnits(e);
    if (screen !== 'play') {
      if (dragging) { dragging = null; storeSave(); return; }
      const b = buttons.find(b => hit(b, x, y));
      if (b && b.id === pressed) b.fn();
      pressed = null; return;
    }
    if (pressed === 'pause') { pressed = null; if (hit(PAUSE_BTN, x, y)) { SOUND.click(); setScreen('pause'); } return; }
    const had = pointers.delete(e.pointerId);
    syncInput();
    if (had && pointers.size === 0 && game.state === 'serve') game.launch();
  }
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); onDown(e); });
  cv.addEventListener('pointermove', (e) => { e.preventDefault(); onMove(e); });
  cv.addEventListener('pointerup', (e) => { e.preventDefault(); onUp(e); });
  cv.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); syncInput(); });
  window.addEventListener('keydown', (e) => {
    audioUnlock();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Escape' || k === 'p') { if (screen === 'play') setScreen('pause'); else if (screen === 'pause') setScreen('play'); else if (screen === 'options') setScreen(optionsFrom); return; }
    if (k === ' ' || k === 'Enter') {
      if (screen === 'play') game.launch();
      else if (screen === 'title' || screen === 'over' || screen === 'clear') { if (screen === 'title' || (fx.results && clock - fx.results.t0 > 2.2)) startRun(); }
      e.preventDefault(); return;
    }
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(k)) { keys.add(k); if (screen === 'play') syncInput(); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.delete(k); if (screen === 'play') syncInput();
  });
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (screen === 'play') setScreen('pause'); if (AUDIO.ctx) AUDIO.ctx.suspend(); }
      else if (AUDIO.ctx) AUDIO.ctx.resume();
    });
  }

  // ------------------------------------------------------------ main loop
  function setWorld() {
    let sx = 0, sy = 0;
    if (fx.shake > 0) { sx = (Math.random() - 0.5) * fx.shake; sy = (Math.random() - 0.5) * fx.shake; }
    ctx.setTransform(S, 0, 0, S, (ox + sx * u) * dpr, (oy + sy * u) * dpr);
  }
  function draw() {
    buttons = []; sliders = [];
    setWorld();
    drawSky();
    drawBricks();
    drawFire();
    drawFrame();
    drawParts();
    if (screen !== 'title') { drawPaddle(); drawBall(); }
    drawHUD();
    drawServeHint();
    drawBanner();
    if (fx.flash > 0) { ctx.save(); ctx.globalAlpha = fx.flash * 0.7; ctx.fillStyle = `rgb(${fx.flashColor})`; ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0); ctx.restore(); }
    if (fx.redFlash > 0) {
      ctx.save(); const g = ctx.createLinearGradient(0, vy0, 0, vy1);
      g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,30,0,${fx.redFlash * 0.45})`);
      ctx.fillStyle = g; ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0); ctx.restore();
    }
    if (screen === 'title') drawTitle();
    else if (screen === 'pause') drawPause();
    else if (screen === 'options') drawOptions();
    else if (screen === 'over' || screen === 'clear') drawResults();
  }
  function tick(dt) {
    clock += dt;
    let gdt = dt;
    if (fx.slow > 0) { fx.slow -= dt; gdt = dt * 0.25; }
    if (screen === 'play') {
      if (game.input.mode === 'tilt') game.input.tilt = tiltNow();
      game.step(gdt);
      handleEvents();
    }
    updateFx(screen === 'play' ? gdt : dt);
  }
  function frame(ts) {
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60;
    last = ts;
    tick(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);

  // ------------------------------------------------------------ test hook
  window.SOULBREAKER = {
    get game() { return game; },
    get screen() { return screen; },
    get fx() { return fx; },
    get buttons() { return buttons.map(b => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h })); },
    start: startRun,
    // fast-forward n frames of dt seconds (runs the game, effects and drawing like real frames)
    step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) { tick(dt); } draw(); },
    // the same without drawing (fast, for long robot runs)
    run(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt); },
    press(id) { const b = buttons.find(b => b.id === id); if (b) { b.fn(); draw(); return true; } return false; },
    pause(on) { setScreen(on ? 'pause' : 'play'); draw(); },
    get sliders() { return sliders.map(b => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h })); },
    tilt,
    // pretend the phone leans this many degrees (what the motion sensor would send)
    setSens(v) { SAVE.tiltSens = v; },
    lean(deg) { tilt.seen = true; tilt.raw = deg; tilt.gamma = deg - SAVE.tiltZero; },
    toUnits: (cx, cy) => [(cx - ox) / u, (cy - oy) / u],
    toScreen: (x, y) => [ox + x * u, oy + y * u],
    draw,
  };
})();
