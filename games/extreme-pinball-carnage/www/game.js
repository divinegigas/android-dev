/* Extreme Pinball Carnage: the game (no drawing here).
 *
 * Stage 1 of the design doc's build order: the physics sandbox. One table (Graveyard),
 * flippers, plunger, pop bumpers, slingshots and the drain, with a simple score and
 * 3 balls a game. Missions, ranks, multiball, ball save and the 3-letter high score
 * table come in stage 3.
 *
 * All the numbers to tweak are in CFG below.
 */
'use strict';

const CFG = {
  // ---- physics clock --------------------------------------------------------------
  physicsHz: 480,          // physics steps per second (8 per 60 fps frame); the doc asks for 240-480
  maxStepsPerFrame: 24,    // after a hiccup, catch up at most this many steps (3 frames)

  // ---- the ball ---------------------------------------------------------------------
  ballRadius: 13,          // units (the playfield is 540 x 960)
  gravity: 1250,           // units/s^2 down the table: feels like a real table tilted ~6.5 degrees
  maxSpeed: 2600,          // units/s; keeps the ball readable (and under ~5.5 units per step)
  restSpeed: 30,           // hits slower than this don't bounce, so the ball can settle and roll

  // ---- surfaces -----------------------------------------------------------------------
  wallBounce: 0.35,        // metal rails and guides (0 = dead, 1 = superball)
  postBounce: 0.6,         // rubber posts
  friction: 0.0015,        // share of sliding speed lost per contact step on walls
  wallSoundSpeed: 260,     // hits faster than this make a sound

  // ---- flippers: the feel ------------------------------------------------------------
  flipperUpSpeed: 15.2,    // radians/s going up: 52 degrees in ~60 ms (the doc's target)
  flipperDownSpeed: 13,    // radians/s falling back
  flipperBounce: 0.42,     // how much the ball bounces off a flipper
  flipperFriction: 0.003,  // grip of the flipper rubber; higher = more spin control, less roll
  flipperThumpSpeed: 220,  // ball hits harder than this give a thump (sound + buzz)

  // ---- pop bumpers and slingshots ----------------------------------------------------
  bumperKick: 980,         // units/s the ball leaves a pop bumper at, at least
  bumperCooldown: 0.05,    // s before the same bumper can kick again
  slingKick: 820,          // units/s the ball leaves a slingshot's face at, at least
  slingMinHit: 50,         // a ball just rolling along the face doesn't fire it
  slingCooldown: 0.12,

  // ---- drop targets, spinner, saucer ---------------------------------------------------
  dropMinHit: 140,         // units/s: a softer touch than this doesn't knock a zombie down
  spinnerSpeedPerSpin: 120, // the bat spins once per this much ball speed as it passes
  saucerMaxSpeed: 950,     // a ball faster than this skips over the saucer

  // ---- plunger ------------------------------------------------------------------------
  launchMin: 900,          // launch speed with the tiniest pull (falls back down the lane)
  launchMax: 2350,         // launch speed with a full pull
  keyPullTime: 0.9,        // s holding the launch key to reach a full pull

  // ---- the game -------------------------------------------------------------------
  ballsPerGame: 3,
  drainPause: 1.3,         // s between a drain and the next ball
  stuckTime: 4,            // s of a ball sitting still (not held on a flipper) before a little shove
  points: { bumper: 100, sling: 10, post: 5, drop: 250, bankCleared: 2500, lane: 50, lanesComplete: 1000,
            spinner: 25 /* per spin */, saucerIn: 750 },
  maxMultiplier: 5,        // lighting all the top lanes raises the bonus multiplier, up to this
  saveKey: 'pinballcarnage.v1',
};

const DEG = Math.PI / 180;

// Turn a table layout (table-*.js) into a physics world.
function buildWorld(table, cfg) {
  const w = new Phys.World(cfg);
  for (const p of table.parts) {
    if (p.type === 'wall' || p.type === 'gate') {
      for (let i = 0; i + 1 < p.points.length; i++) {
        const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
        const s = { ax, ay, bx, by, r: p.r || 0, id: p.id };
        if (p.type === 'gate') s.oneway = { x: p.blocks[0], y: p.blocks[1] };
        w.addSeg(s);
      }
    } else if (p.type === 'arc') {
      const n = p.segments || 24;
      for (let i = 0; i < n; i++) {
        const a = (p.a0 + (p.a1 - p.a0) * i / n) * DEG, b = (p.a0 + (p.a1 - p.a0) * (i + 1) / n) * DEG;
        w.addSeg({ ax: p.cx + Math.cos(a) * p.radius, ay: p.cy + Math.sin(a) * p.radius,
                   bx: p.cx + Math.cos(b) * p.radius, by: p.cy + Math.sin(b) * p.radius, r: p.r || 0, id: p.id });
      }
    } else if (p.type === 'sling') {
      const pts = p.points;
      const [fa, fb] = p.face;
      const other = pts[3 - fa - fb];
      // the face's outward normal points away from the triangle's third corner
      let nx = -(pts[fb][1] - pts[fa][1]), ny = pts[fb][0] - pts[fa][0];
      const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      if ((other[0] - pts[fa][0]) * nx + (other[1] - pts[fa][1]) * ny > 0) { nx = -nx; ny = -ny; }
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        const isFace = (i === fa && j === fb) || (i === fb && j === fa);
        const s = { ax: pts[i][0], ay: pts[i][1], bx: pts[j][0], by: pts[j][1], r: p.r || 0, id: p.id };
        if (isFace) { s.kind = 'sling'; s.face = { x: nx, y: ny }; s.e = cfg.postBounce; }
        w.addSeg(s);
      }
    } else if (p.type === 'post') {
      w.addCircle({ x: p.x, y: p.y, r: p.r, id: p.id, e: p.bounce !== undefined ? p.bounce : cfg.postBounce });
    } else if (p.type === 'bumper') {
      w.addCircle({ x: p.x, y: p.y, r: p.r, id: p.id, kind: 'bumper', e: 0.5 });
    } else if (p.type === 'flipper') {
      w.addFlipper({ id: p.id, side: p.side, px: p.px, py: p.py, len: p.len, r0: p.r0, r1: p.r1,
                     rest: p.rest * DEG, up: p.up * DEG });
    } else if (p.type === 'lane') {
      w.addSensor({ kind: 'lane', id: p.id, x: p.x, y: p.y, r: p.r });
    } else if (p.type === 'spinner') {
      const [[ax, ay], [bx, by]] = p.points;
      w.addSensor({ kind: 'spinner', id: p.id, ax, ay, bx, by });
    } else if (p.type === 'saucer') {
      w.addSaucer({ id: p.id, x: p.x, y: p.y, r: p.r, hold: p.hold, kick: { x: p.kick[0], y: p.kick[1] }, kickSpeed: p.kickSpeed });
    } else if (p.type === 'dropBank') {
      p.targets.forEach(([[ax, ay], [bx, by]], i) => {
        w.addSeg({ ax, ay, bx, by, r: p.r, id: p.id + ':' + i, bank: p.id, kind: 'drop', face: { x: p.face[0], y: p.face[1] }, e: cfg.postBounce });
      });
    } else if (p.type === 'plunger') {
      w.plunger = { x0: p.x0, x1: p.x1, y: p.y, maxPull: p.maxPull, pull: 0 };
    }
  }
  return w;
}

class Game {
  constructor(table, cfg = CFG) {
    this.table = table;
    this.cfg = cfg;
    this.world = buildWorld(table, cfg);
    this.flip = { L: this.world.flippers.filter(f => f.side === 'L'), R: this.world.flippers.filter(f => f.side === 'R') };
    this.best = this.loadBest();
    this.state = 'ready';     // ready (before the first launch) | play | lost (between balls) | over
    this.score = 0;
    this.ballNum = 1;
    this.ball = null;
    this.timer = 0;
    this.stillTime = 0;
    this.lastPos = null;
    this.hits = {};            // id -> time of last hit, for the art
    this.laneIds = table.parts.filter(p => p.type === 'lane').map(p => p.id);
    this.lit = {};             // lane id -> true when lit
    this.multiplier = 1;
    this.banks = {};           // bank id -> { segs, resetAt }
    for (const sg of this.world.segs) if (sg.kind === 'drop') {
      const b = this.banks[sg.bank] || (this.banks[sg.bank] = { segs: [], resetAt: 0, delay: (table.parts.find(p => p.id === sg.bank) || {}).resetDelay || 1 });
      b.segs.push(sg);
    }
    this.spin = {};            // spinner id -> spins still to show
    this.toyTime = -9;         // when the theme toy last went off
    this.newGame(true);
  }

  newGame(first = false) {
    this.score = 0;
    for (const b of Object.values(this.banks)) { b.segs.forEach(sg => { sg.down = false; }); b.resetAt = 0; }
    this.ballNum = 1;
    this.state = first ? 'ready' : 'play';
    this.serve();
  }

  serve() {
    this.world.balls.length = 0;
    const [x, y] = this.table.serve;
    this.ball = this.world.addBall(x, y);
    if (this.world.plunger) this.world.plunger.pull = 0;
    this.stillTime = 0;
    this.multiplier = 1;
    this.lit = {};
  }

  // Is the ball sitting in the shooter lane waiting to be launched?
  ballWaiting() {
    const b = this.ball, lane = this.table.shooterLane;
    return !!b && b.alive && b.x > lane.x0 && b.x < lane.x1 && b.y > lane.waitAbove;
  }

  setFlipper(side, held) {
    let changed = false;
    for (const f of this.flip[side]) { if (f.held !== held) changed = true; f.held = held; }
    // like a real table, pressing a flipper moves the lit top lanes along (lane change)
    if (changed && held && this.laneIds.length > 1 && this.state === 'play') {
      const ids = this.laneIds, on = ids.map(id => !!this.lit[id]);
      const n = ids.length;
      ids.forEach((id, i) => { this.lit[id] = side === 'L' ? on[(i + 1) % n] : on[(i - 1 + n) % n]; });
    }
    return changed;
  }

  // Plunger pull, 0..1 (only while the ball waits in the lane).
  setPull(p) {
    if (!this.world.plunger) return;
    this.world.plunger.pull = this.ballWaiting() ? Math.max(0, Math.min(1, p)) : 0;
  }

  // Let go of the plunger. Returns the launch power used (0 if nothing launched).
  release() {
    const pl = this.world.plunger;
    if (!pl) return 0;
    const p = pl.pull;
    pl.pull = 0;
    const b = this.ball;
    if (p < 0.04 || !this.ballWaiting()) return 0;
    b.vy = -(this.cfg.launchMin + (this.cfg.launchMax - this.cfg.launchMin) * p);
    b.vx = 0;
    if (this.state === 'ready') this.state = 'play';
    return p;
  }

  // Advance the game by dt seconds. Returns the events of this frame for sound, buzz and art.
  update(dt) {
    const out = [];
    if (this.state === 'over') return out;
    if (this.state === 'lost') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.ballNum++;
        if (this.ballNum > this.cfg.ballsPerGame) {
          this.state = 'over';
          if (this.score > this.best) { this.best = this.score; this.saveBest(); out.push({ type: 'newBest' }); }
          out.push({ type: 'gameOver' });
          return out;
        }
        this.state = 'play';
        this.serve();
        out.push({ type: 'serve' });
      }
      return out;
    }

    const w = this.world;
    w.run(dt);
    const extra = [];
    for (const e of w.events) {
      this.hits[e.id] = w.time;
      let pts = this.cfg.points[e.type] || 0;
      if (e.type === 'spinner') { pts *= e.spins; this.spin[e.id] = (this.spin[e.id] || 0) + e.spins; }
      if (e.type === 'lane') {
        this.lit[e.id] = true;
        if (this.laneIds.every(id => this.lit[id])) {
          this.lit = {};
          this.multiplier = Math.min(this.cfg.maxMultiplier, this.multiplier + 1);
          extra.push({ type: 'lanesComplete', multiplier: this.multiplier, points: this.cfg.points.lanesComplete });
          this.score += this.cfg.points.lanesComplete;
        }
      }
      if (e.type === 'drop') {
        const bank = this.banks[e.bank];
        if (bank && bank.segs.every(sg => sg.down) && !bank.resetAt) {
          bank.resetAt = w.time + bank.delay;
          this.toyTime = w.time;
          extra.push({ type: 'bankCleared', id: e.bank, points: this.cfg.points.bankCleared });
          this.score += this.cfg.points.bankCleared;
        }
      }
      if (e.type === 'saucerOut') this.toyTime = w.time;
      if (pts) { this.score += pts; e.points = pts; }
      out.push(e);
    }
    w.events.length = 0;
    out.push(...extra);
    // cleared banks pop back up after a moment
    for (const [id, bank] of Object.entries(this.banks)) {
      if (bank.resetAt && w.time >= bank.resetAt) { bank.resetAt = 0; bank.segs.forEach(sg => { sg.down = false; }); out.push({ type: 'bankReset', id }); }
    }

    const b = this.ball;
    if (b && b.alive) {
      // drained
      if (b.y > this.table.drainY) {
        b.alive = false;
        this.state = 'lost';
        this.timer = this.cfg.drainPause;
        out.push({ type: 'drain', last: this.ballNum >= this.cfg.ballsPerGame });
        return out;
      }
      // a ball resting somewhere it can't get out of gets a little shove
      const moved = this.lastPos ? Math.hypot(b.x - this.lastPos.x, b.y - this.lastPos.y) : 99;
      const onHeldFlipper = w.time - b.lastFlip < 0.1 && (this.flip.L.some(f => f.held) || this.flip.R.some(f => f.held));
      if (moved < 0.5 * dt * 60 && !this.ballWaiting() && !onHeldFlipper && !b.heldBy) this.stillTime += dt;
      else this.stillTime = 0;
      if (this.stillTime > this.cfg.stuckTime) {
        this.stillTime = 0;
        b.vy = -500; b.vx = (Math.random() - 0.5) * 300;
        out.push({ type: 'shove' });
      }
      this.lastPos = { x: b.x, y: b.y };
    }
    return out;
  }

  loadBest() {
    try { const s = JSON.parse(localStorage.getItem(this.cfg.saveKey)); return (s && s.best) || 0; } catch (e) { return 0; }
  }
  saveBest() {
    try { localStorage.setItem(this.cfg.saveKey, JSON.stringify({ best: this.best })); } catch (e) { /* private mode */ }
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { CFG, Game, buildWorld };
