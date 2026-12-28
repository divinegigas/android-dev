'use strict';
// Soulbreaker: the rules. Ball and paddle physics, bricks, combo scoring, balls, saves.
// No drawing here (that's art.js). Loads in Node too, so tools/test can play it headless.

// ------------------------------------------------------------------ TUNING
// Every gameplay number lives here. Units: the screen is 360 x 740 units (art.js scales it to the phone).
const CFG = {
  W: 360, H: 740,
  wallL: 8, wallR: 352,       // inner edges of the side walls
  wallTop: 100,               // underside of the gold bar under the scoreboard
  fireY: 694,                 // the ball is lost once its top sinks below this line (into the fire)

  paddleY: 636,               // top of the angel's shield
  paddleW: 70, paddleH: 12,
  touchFollow: 40,            // touch: how fast the shield jumps to your finger (higher = snappier)
  touchMaxSpeed: 2400,        // touch: top speed in units per second
  holdSpeed: 430,             // hold: top speed in units per second
  holdAccel: 3200,            // hold: how fast it gets to top speed
  holdBrake: 9000,            // hold: how fast it stops when you let go
  tiltSpeed: 560,             // tilt: top speed when the phone is leaned all the way
  tiltDeadDeg: 2,             // tilt: leaning less than this does nothing (so it sits still when held level)
  tiltMaxDeg: 22,             // tilt: leaning this far (at sensitivity 1) gives top speed; higher sensitivity needs less
  tiltAccel: 4200, tiltBrake: 7000,

  ballR: 6,
  ballSpeed: 350,             // starting speed, units per second
  ballSpeedPerBrick: 2.5,     // added for every brick broken this level
  ballSpeedMax: 520,
  maxBounceDeg: 62,           // a hit on the very edge of the shield sends the ball this far from straight up
  minVyFrac: 0.30,            // the ball never flies flatter than this (share of its speed going up or down)
  launchSpreadDeg: 18,        // serve: random lean left or right, up to this much
  autoLaunch: 3.0,            // serve: launches by itself after this many seconds with no finger down
  stuckTime: 7,               // seconds without touching a brick or the shield before the ball gets a nudge

  balls: 3,                   // lives for the run (the doc's guess)
  lostPause: 1.3,             // seconds of "light lost" before the next serve

  brick: { cols: 10, w: 32, h: 16, gapX: 2, gapY: 3, top: 140 },
  types: {
    R: { hp: 1, pts: 10, name: 'basic' },   // red
    P: { hp: 2, pts: 25, name: 'tough' },   // purple, cracks after the first hit
    G: { hp: 3, pts: 60, name: 'heavy' },   // gold, worth the most
  },
  hitPts: 5,                  // a hit that cracks a brick without breaking it
  comboMax: 12,               // the multiplier stops climbing here
  bonusPerBall: 1500,         // clearing the level: every ball you still hold is worth this
  substep: 1 / 240,           // physics step (keeps the ball from skipping through bricks)
};

// The one level of stage 1: a gothic gate. R red, P purple, G gold, . empty.
const LEVEL_1 = [
  '....GG....',
  '...GPPG...',
  '..PRRRRP..',
  '.PRRGGRRP.',
  '.RRR..RRR.',
  'PRRR..RRRP',
  'PPRRRRRRPP',
  'RRPRRRRPRR',
];

// ------------------------------------------------------------------ helpers
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DEG = Math.PI / 180;

function buildBricks(map) {
  const B = CFG.brick;
  const total = B.cols * B.w + (B.cols - 1) * B.gapX;
  const left = (CFG.W - total) / 2;
  const bricks = [];
  map.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const t = row[c];
      if (!CFG.types[t]) continue;
      bricks.push({
        id: bricks.length, type: t, row: r, col: c,
        x: left + c * (B.w + B.gapX), y: B.top + r * (B.h + B.gapY), w: B.w, h: B.h,
        hp: CFG.types[t].hp, maxHp: CFG.types[t].hp, alive: true,
      });
    }
  });
  return bricks;
}

// tilt: how far the phone leans left (-) or right (+), in degrees, turned into -1 .. 1 (sens 0.5 .. 2)
function tiltAmount(deg, sens = 1) {
  const range = CFG.tiltMaxDeg / sens;
  const a = Math.abs(deg) - CFG.tiltDeadDeg;
  if (a <= 0) return 0;
  return Math.sign(deg) * Math.min(1, a / (range - CFG.tiltDeadDeg));
}

// ------------------------------------------------------------------ the game
class Game {
  constructor(opts = {}) {
    this.seed = opts.seed != null ? opts.seed : (Date.now() & 0xffffffff);
    this.rng = mulberry32(this.seed);
    this.level = opts.level || LEVEL_1;
    this.reset();
  }

  reset() {
    this.bricks = buildBricks(this.level);
    this.score = 0;
    this.balls = CFG.balls;
    this.combo = 0;            // bricks broken since the ball last touched the shield
    this.bestCombo = 0;
    this.broken = 0;
    this.time = 0;             // seconds of play
    this.events = [];          // things that happened, for sound and effects (art.js empties it)
    this.paddle = { x: CFG.W / 2, vx: 0, w: CFG.paddleW };
    this.input = { mode: 'touch', targetX: null, dir: 0, tilt: 0, fingers: 0 };
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, r: CFG.ballR };
    this.stuck = 0;
    this.bonus = 0;
    this.serve();
  }

  get bricksLeft() { let n = 0; for (const b of this.bricks) if (b.alive) n++; return n; }
  get mult() { return Math.min(CFG.comboMax, 1 + this.combo); }
  get speed() { return Math.min(CFG.ballSpeedMax, CFG.ballSpeed + CFG.ballSpeedPerBrick * this.broken); }

  serve() {
    this.state = 'serve';
    this.serveTime = 0;
    this.combo = 0;
    this.stuck = 0;
    this.stickBall();
  }

  stickBall() {
    const b = this.ball;
    b.x = this.paddle.x; b.y = CFG.paddleY - b.r - 0.5; b.vx = 0; b.vy = 0;
  }

  launch() {
    if (this.state !== 'serve') return false;
    const spread = CFG.launchSpreadDeg * DEG;
    let a = (this.rng() * 2 - 1) * spread;
    if (Math.abs(a) < 4 * DEG) a = (a < 0 ? -1 : 1) * 4 * DEG;   // never perfectly straight up
    const s = this.speed;
    this.ball.vx = Math.sin(a) * s;
    this.ball.vy = -Math.cos(a) * s;
    this.state = 'play';
    this.events.push({ type: 'launch' });
    return true;
  }

  // ---- the shield
  movePaddle(dt) {
    const p = this.paddle, inp = this.input;
    const half = p.w / 2;
    const lo = CFG.wallL + half, hi = CFG.wallR - half;
    const old = p.x;
    if (inp.mode === 'hold' || inp.mode === 'tilt') {
      const tilt = inp.mode === 'tilt';
      const want = tilt ? clamp(inp.tilt || 0, -1, 1) * CFG.tiltSpeed : inp.dir * CFG.holdSpeed;
      const braking = Math.abs(want) < 1 || (p.vx !== 0 && (Math.sign(want) !== Math.sign(p.vx) || Math.abs(want) < Math.abs(p.vx)));
      const dv = want - p.vx;
      const mx = (braking ? (tilt ? CFG.tiltBrake : CFG.holdBrake) : (tilt ? CFG.tiltAccel : CFG.holdAccel)) * dt;
      p.vx += clamp(dv, -mx, mx);
      if (Math.abs(want) < 1 && Math.abs(p.vx) < 30) p.vx = 0;
      p.x += p.vx * dt;
    } else if (inp.targetX != null) {
      const k = 1 - Math.exp(-CFG.touchFollow * dt);
      let step = (clamp(inp.targetX, lo, hi) - p.x) * k;
      const mx = CFG.touchMaxSpeed * dt;
      p.x += clamp(step, -mx, mx);
    }
    p.x = clamp(p.x, lo, hi);
    if ((p.x === lo && p.vx < 0) || (p.x === hi && p.vx > 0)) p.vx = 0;
    if (inp.mode === 'touch') p.vx = dt > 0 ? (p.x - old) / dt : 0;
  }

  // ---- one frame
  step(dt) {
    if (this.state === 'over' || this.state === 'clear') return;
    if (this.state === 'lost') {
      this.lostTimer -= dt;
      this.movePaddle(dt);
      if (this.lostTimer <= 0) this.serve();
      return;
    }
    this.time += dt;
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(CFG.substep, left);
      left -= h;
      this.movePaddle(h);
      if (this.state === 'serve') {
        this.stickBall();
        this.serveTime += h;
        if (this.input.fingers === 0 && this.serveTime >= CFG.autoLaunch) this.launch();
        continue;
      }
      if (this.state !== 'play') break;
      this.physics(h);
    }
  }

  physics(h) {
    const b = this.ball;
    b.x += b.vx * h;
    b.y += b.vy * h;
    this.stuck += h;

    // side walls and the top bar
    if (b.x - b.r < CFG.wallL) { b.x = CFG.wallL + b.r; if (b.vx < 0) { b.vx = -b.vx; this.events.push({ type: 'wall', x: b.x, y: b.y }); } }
    if (b.x + b.r > CFG.wallR) { b.x = CFG.wallR - b.r; if (b.vx > 0) { b.vx = -b.vx; this.events.push({ type: 'wall', x: b.x, y: b.y }); } }
    if (b.y - b.r < CFG.wallTop) { b.y = CFG.wallTop + b.r; if (b.vy < 0) { b.vy = -b.vy; this.events.push({ type: 'wall', x: b.x, y: b.y }); } }

    // bricks: the deepest overlap first, and only ones the ball is moving into
    let hitAny = false;
    for (let pass = 0; pass < 2; pass++) {
      let best = null, bestPen = 0, bnx = 0, bny = 0;
      for (const k of this.bricks) {
        if (!k.alive) continue;
        if (b.x + b.r < k.x || b.x - b.r > k.x + k.w || b.y + b.r < k.y || b.y - b.r > k.y + k.h) continue;
        const cx = clamp(b.x, k.x, k.x + k.w), cy = clamp(b.y, k.y, k.y + k.h);
        let dx = b.x - cx, dy = b.y - cy;
        const d2 = dx * dx + dy * dy;
        let nx, ny, pen;
        if (d2 > 0) {
          const d = Math.sqrt(d2);
          if (d >= b.r) continue;
          nx = dx / d; ny = dy / d; pen = b.r - d;
        } else {
          // centre inside the brick (only at extreme speed): push out the shortest way
          const l = b.x - k.x, r = k.x + k.w - b.x, t = b.y - k.y, bo = k.y + k.h - b.y;
          const m = Math.min(l, r, t, bo);
          if (m === l) { nx = -1; ny = 0; } else if (m === r) { nx = 1; ny = 0; } else if (m === t) { nx = 0; ny = -1; } else { nx = 0; ny = 1; }
          pen = m + b.r;
        }
        if (pen > bestPen) { best = k; bestPen = pen; bnx = nx; bny = ny; }
      }
      if (!best) break;
      const vn = b.vx * bnx + b.vy * bny;
      b.x += bnx * bestPen; b.y += bny * bestPen;
      if (vn < 0) {
        b.vx -= 2 * vn * bnx; b.vy -= 2 * vn * bny;
        this.hitBrick(best);
        hitAny = true;
        this.fixAngle();
      }
    }
    if (hitAny) this.stuck = 0;

    // the shield
    const p = this.paddle;
    const top = CFG.paddleY, half = p.w / 2;
    if (b.vy > 0 && b.y + b.r >= top && b.y - b.r <= top + CFG.paddleH && b.y <= top + CFG.paddleH * 0.6 &&
        b.x >= p.x - half - b.r * 0.8 && b.x <= p.x + half + b.r * 0.8) {
      const off = clamp((b.x - p.x) / (half + b.r * 0.5), -1, 1);
      const a = off * CFG.maxBounceDeg * DEG;
      const s = this.speed;
      b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s;
      b.y = top - b.r;
      this.fixAngle();
      const combo = this.combo;
      this.combo = 0;
      this.stuck = 0;
      this.events.push({ type: 'paddle', x: b.x, y: top, off, combo });
    }

    // too long without touching anything: lean the ball a little more upright to break the loop
    if (this.stuck > CFG.stuckTime) {
      this.stuck = 0;
      const s = Math.hypot(b.vx, b.vy) || 1;
      const sx = b.vx < 0 ? -1 : 1, sy = b.vy < 0 ? -1 : 1;
      const fx = clamp(Math.abs(b.vx) / s * 0.6 + (this.rng() - 0.5) * 0.15, 0.05, 0.9);
      b.vx = sx * fx * s; b.vy = sy * Math.sqrt(1 - fx * fx) * s;
      this.fixAngle();
      this.events.push({ type: 'nudge' });
    }

    // into the fire
    if (b.y - b.r > CFG.fireY) this.loseBall();
  }

  // keep the speed right and the angle away from flat
  fixAngle() {
    const b = this.ball, s = this.speed;
    let sp = Math.hypot(b.vx, b.vy) || 1;
    let vx = b.vx / sp, vy = b.vy / sp;
    if (Math.abs(vy) < CFG.minVyFrac) {
      vy = (vy < 0 ? -1 : 1) * CFG.minVyFrac;
      vx = (vx < 0 ? -1 : 1) * Math.sqrt(1 - vy * vy);
    }
    b.vx = vx * s; b.vy = vy * s;
  }

  hitBrick(k) {
    k.hp--;
    const t = CFG.types[k.type];
    if (k.hp > 0) {
      const pts = CFG.hitPts * this.mult;
      this.score += pts;
      this.events.push({ type: 'crack', brick: k, pts, mult: this.mult, x: k.x + k.w / 2, y: k.y + k.h / 2 });
      return;
    }
    k.alive = false;
    const mult = this.mult;
    const pts = t.pts * mult;
    this.score += pts;
    this.combo++;
    this.broken++;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const last = this.bricksLeft === 0;
    this.events.push({ type: 'break', brick: k, pts, mult, combo: this.combo, last, x: k.x + k.w / 2, y: k.y + k.h / 2 });
    if (last) this.clearLevel();
  }

  loseBall() {
    this.balls--;
    const combo = this.combo;
    this.combo = 0;
    this.events.push({ type: 'lost', x: this.ball.x, ballsLeft: this.balls, combo });
    this.ball.vx = 0; this.ball.vy = 0;
    if (this.balls <= 0) {
      this.state = 'over';
      this.events.push({ type: 'over', score: this.score });
    } else {
      this.state = 'lost';
      this.lostTimer = CFG.lostPause;
    }
  }

  clearLevel() {
    this.state = 'clear';
    this.bonus = this.balls * CFG.bonusPerBall;
    this.brickScore = this.score;
    this.score += this.bonus;
    this.events.push({ type: 'clear', score: this.score, bonus: this.bonus });
  }
}

// ------------------------------------------------------------------ saves
const SAVE_KEY = 'soulbreaker.v1';
const SAVE = { best: 0, plays: 0, clears: 0, controls: 'touch', sound: true, volume: 0.8, vibe: true, shake: true, tiltSens: 1, tiltZero: 0, playsBy: {} };
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && typeof s === 'object') Object.assign(SAVE, s);
  } catch (e) { /* no storage */ }
  if (!['touch', 'hold', 'tilt'].includes(SAVE.controls)) SAVE.controls = 'touch';
  SAVE.volume = clamp(Number(SAVE.volume), 0, 1); if (!isFinite(SAVE.volume)) SAVE.volume = 0.8;
  SAVE.tiltSens = clamp(Number(SAVE.tiltSens) || 1, 0.5, 2);
  SAVE.tiltZero = clamp(Number(SAVE.tiltZero) || 0, -45, 45);
  if (!SAVE.playsBy || typeof SAVE.playsBy !== 'object') SAVE.playsBy = {};
  SAVE.sound = SAVE.volume > 0;
}
function storeSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* no storage */ }
}
// record a finished run; true when it's a new best
function recordRun(game) {
  SAVE.plays++;
  SAVE.playsBy[SAVE.controls] = (SAVE.playsBy[SAVE.controls] || 0) + 1;
  if (game.state === 'clear') SAVE.clears++;
  const isBest = game.score > SAVE.best;
  if (isBest) SAVE.best = game.score;
  storeSave();
  return isBest;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CFG, LEVEL_1, Game, SAVE, loadSave, storeSave, recordRun, buildBricks, mulberry32, tiltAmount };
}
