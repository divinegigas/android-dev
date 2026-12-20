/* Extreme Pinball Carnage: the game (no drawing here).
 *
 * The Graveyard is three stacked zones (Crypt, Chapel, Bell Tower), each a playfield with its
 * own flippers. Clear a zone's goal to open the gate at its top and climb; drain in a higher
 * zone and you drop a zone; drain in the Crypt and the ball is lost. Enemies (bats, walking
 * zombies, the witch, the Bell Lich) move around and take hits. The Crypt's hole starts timed
 * missions that raise your rank. Enemies and goals give souls, which buy one upgrade between balls.
 *
 * All the numbers to tweak are in CFG below.
 */
'use strict';

const CFG = {
  // ---- physics clock --------------------------------------------------------------
  physicsHz: 480,          // physics steps per second (8 per 60 fps frame); the doc asks for 240-480
  maxStepsPerFrame: 24,    // after a hiccup, catch up at most this many steps (3 frames)

  // ---- the ball ---------------------------------------------------------------------
  ballRadius: 13,          // units (each zone is 540 x 960)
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
  flipperBounce: 0.42,     // how much the ball bounces off a flipper (the Bone Flippers upgrade raises it)
  flipperFriction: 0.003,  // grip of the flipper rubber
  flipperThumpSpeed: 220,  // ball hits harder than this give a thump (sound + buzz)

  // ---- bumpers, slingshots, targets ----------------------------------------------------
  bumperKick: 980,         // units/s the ball leaves a pop bumper at, at least
  bumperCooldown: 0.05,
  slingKick: 820,
  slingMinHit: 50,
  slingCooldown: 0.12,
  dropMinHit: 140,         // a softer touch than this doesn't knock a zombie target down
  eyeMinHit: 120,          // ...or close an eye
  spinnerSpeedPerSpin: 120,
  saucerMaxSpeed: 950,     // a ball faster than this skips over a saucer

  // ---- plunger ------------------------------------------------------------------------
  launchMin: 900,
  launchMax: 2350,
  keyPullTime: 0.9,

  // ---- zones --------------------------------------------------------------------------
  zoneMoveTime: 0.7,       // s the view takes to scroll to the next zone
  arriveHold: 0.5,         // s a ball arriving from below waits before it's kicked into play

  // ---- enemies ------------------------------------------------------------------------
  // r: size, hp: hits to kill, souls and points when killed, respawn: seconds until it's back
  enemies: {
    bat:    { r: 13, hp: 1, souls: 1,  points: 1000,  hitPoints: 250,  respawn: 4, bounce: 0.75, kick: 300 },
    zombie: { r: 16, hp: 2, souls: 2,  points: 1500,  hitPoints: 250,  respawn: 6, bounce: 0.6,  kick: 350 },
    witch:  { r: 18, hp: 2, souls: 3,  points: 2500,  hitPoints: 500,  respawn: 7, bounce: 0.7,  kick: 400 },
    boss:   { r: 40, hp: 8, souls: 15, points: 50000, hitPoints: 2000, respawn: 8, bounce: 0.6,  kick: 550, hpGrow: 4 },
  },
  enemyMinHit: 160,        // a ball slower than this just bumps an enemy
  bossMinHit: 260,
  enemyHitCooldown: 0.25,

  // ---- scoring and souls ----------------------------------------------------------------
  points: { bumper: 100, sling: 10, post: 5, drop: 500, bankCleared: 5000, eye: 750, eyesClosed: 5000,
            lane: 50, lanesComplete: 2000, saucerIn: 750, zoneUp: 2500, rankUp: 10000 },
  souls: { drop: 1, eye: 1, bankCleared: 3, eyesClosed: 3, mission: 5, rankUp: 3, saucerIn: 1 },
  maxMultiplier: 5,        // lighting the Bell Tower's R.I.P. lanes multiplies all points this ball, up to this

  // ---- missions (started at the Crypt hole) and ranks ---------------------------------------
  missionsPerRank: 2,
  missions: [
    { id: 'potion', name: 'BREW THE POTION',  goal: 'Hit the cauldrons 12 times',       count: 'bumper:0',   need: 12, time: 30 },
    { id: 'bats',   name: 'BAT SWARM',        goal: 'Kill 3 bats',                     count: 'kill:bat',   need: 3,  time: 45 },
    { id: 'raise',  name: 'RAISE THE DEAD',   goal: 'Knock down all 5 zombie targets', count: 'bankCleared', need: 1, time: 40 },
    { id: 'ghouls', name: 'GHOUL GRINDER',    goal: 'Smash 2 walking zombies',         count: 'kill:zombie', need: 2, time: 45 },
    { id: 'climb',  name: 'CLIMB THE CHAPEL', goal: 'Ride the gate up to the Chapel',  count: 'enter:1',    need: 1,  time: 60 },
    { id: 'witch',  name: 'WITCH HUNT',       goal: 'Hit the witch 3 times',           count: 'hit:witch',  need: 3,  time: 60 },
    { id: 'eyes',   name: 'EYES OF THE DEAD', goal: 'Close all 3 eyes in the Chapel',  count: 'eyesClosed', need: 1,  time: 60 },
    { id: 'lich',   name: 'SLAY THE LICH',    goal: 'Hit the Bell Lich 4 times',       count: 'hit:boss',   need: 4,  time: 75 },
  ],
  missionPoints: 5000,     // times the mission's number
  ranks: ['TRESPASSER', 'LANTERN BEARER', 'GRAVEDIGGER', 'GHOUL HUNTER', 'HEX BREAKER', 'UNDERTAKER',
          'NECROMANCER', 'LICH LORD', 'LORD OF THE GRAVE'],

  // ---- upgrades bought with souls between balls ---------------------------------------
  upgrades: [
    { id: 'flippers', name: 'BONE FLIPPERS',  text: 'Your flippers hit harder',          cost: 10, max: 3 },
    { id: 'ward',     name: 'GRAVE WARD',     text: 'Ball save for 20 s on the next ball', cost: 6,  max: 99 },
    { id: 'kickback', name: 'KICKBACK',       text: 'Saves the left outlane once a ball', cost: 12, max: 1 },
    { id: 'surge',    name: 'SOUL SURGE',     text: 'Double souls from now on',          cost: 12, max: 1 },
    { id: 'hex',      name: 'HEAVY HEX',      text: 'Enemies take double damage',        cost: 10, max: 1 },
    { id: 'blood',    name: 'BLOODY BUMPERS', text: 'Bumpers kick harder, score double', cost: 8,  max: 2 },
  ],
  shopOffers: 3,

  // ---- the game -------------------------------------------------------------------
  ballsPerGame: 3,
  ballSaveTime: 8,         // s at the start of each ball when a drain gives the ball back
  drainPause: 1.3,
  stuckTime: 4,
  saveKey: 'pinballcarnage.v1',
};

const DEG = Math.PI / 180;

// Turn one zone's layout (plus the table's common parts) into a physics world.
function buildWorld(table, zone, cfg) {
  const w = new Phys.World(cfg);
  for (const p of (table.common || []).concat(zone.parts)) {
    if (p.type === 'wall' || p.type === 'gate' || p.type === 'rampGate') {
      for (let i = 0; i + 1 < p.points.length; i++) {
        const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
        const s = { ax, ay, bx, by, r: p.r || 0, id: p.id };
        if (p.type === 'gate') s.oneway = { x: p.blocks[0], y: p.blocks[1] };
        if (p.type === 'rampGate') s.rampGate = true;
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
    } else if (p.type === 'eye') {
      w.addCircle({ x: p.x, y: p.y, r: p.r, id: p.id, kind: 'eye', e: 0.55 });
    } else if (p.type === 'flipper') {
      w.addFlipper({ id: p.id, side: p.side, px: p.px, py: p.py, len: p.len, r0: p.r0, r1: p.r1,
                     rest: p.rest * DEG, up: p.up * DEG });
    } else if (p.type === 'lane') {
      w.addSensor({ kind: 'lane', id: p.id, x: p.x, y: p.y, r: p.r });
    } else if (p.type === 'ramp' || p.type === 'kickback') {
      w.addSensor({ kind: 'lane', event: p.type, id: p.id, x: p.x, y: p.y, r: p.r });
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
    this.cfg = Object.assign({}, cfg);        // upgrades change this game's copy only
    this.zones = table.zones.map((def, i) => {
      const world = buildWorld(table, def, this.cfg);
      const z = { i, def, world, enemies: [], rampOpen: false };
      for (const e of def.enemies || []) {
        const k = this.cfg.enemies[e.kind];
        const en = Object.assign({ zone: i, r: k.r, hp: k.hp, maxHp: k.hp, alive: true, x: e.cx || e.x0, y: e.cy || e.y,
          vx: 0, vy: 0, e: k.bounce, kick: k.kick, hurtAt: -9, lastDmg: -9, respawnAt: 0, dir: 1 }, e);
        z.enemies.push(en);
        world.movers.push(en);
      }
      z.gates = world.segs.filter(s => s.rampGate);
      z.drops = world.segs.filter(s => s.kind === 'drop');
      z.eyes = world.circles.filter(c => c.kind === 'eye');
      return z;
    });
    this.best = this.loadBest();
    this.clock = 0;
    this.newGame(true);
  }

  get world() { return this.zones[this.zone].world; }

  newGame(first = false) {
    this.cfg = Object.assign({}, CFG);
    for (const z of this.zones) { this.setCfg(z.world); z.rampOpen = false; z.drops.forEach(d => { d.down = false; }); z.eyes.forEach(e => { e.closed = false; }); }
    for (const z of this.zones) for (const en of z.enemies) { en.alive = true; en.hp = en.maxHp = this.cfg.enemies[en.kind].hp; }
    this.score = 0;
    this.ballNum = 1;
    this.souls = 0;
    this.rank = 0;
    this.missionsDone = 0;
    this.nextMission = 0;
    this.mission = null;
    this.bossKills = 0;
    this.mods = { kickback: false, soulMult: 1, hexDamage: 1, bumperScore: 1 };
    this.bought = {};
    this.nextBallSave = 0;
    this.hits = {};
    this.toyTime = -9;
    this.shop = null;
    this.state = first ? 'ready' : 'play';
    this.serve();
  }
  setCfg(world) { world.cfg = this.cfg; }

  // Put a fresh ball on the Crypt's plunger.
  serve() {
    for (const z of this.zones) z.world.balls.length = 0;
    this.zone = 0;
    this.move = null;
    const [x, y] = this.table.serve;
    this.ball = this.world.addBall(x, y);
    if (this.world.plunger) this.world.plunger.pull = 0;
    this.stillTime = 0;
    this.lastPos = null;
    this.multiplier = 1;
    this.lit = {};
    this.kickbackReady = this.mods.kickback;
    this.ballSaveLen = this.nextBallSave || this.cfg.ballSaveTime;
    this.nextBallSave = 0;
    this.ballSaveUntil = 0;        // starts when the ball is launched
  }

  ballWaiting() {
    const b = this.ball, lane = this.table.shooterLane;
    return this.zone === 0 && !this.move && !!b && b.alive && b.x > lane.x0 && b.x < lane.x1 && b.y > lane.waitAbove;
  }
  ballSaveOn() { return this.clock < this.ballSaveUntil; }

  setFlipper(side, held) {
    let changed = false;
    for (const z of this.zones) for (const f of z.world.flippers) if (f.side === side) { if (f.held !== held) changed = true; f.held = held; }
    // lane change: a flipper press moves the Bell Tower's lit lanes along
    const laneIds = this.laneIds();
    if (changed && held && laneIds.length > 1 && this.state === 'play') {
      const on = laneIds.map(id => !!this.lit[id]), n = laneIds.length;
      laneIds.forEach((id, i) => { this.lit[id] = side === 'L' ? on[(i + 1) % n] : on[(i - 1 + n) % n]; });
    }
    return changed;
  }
  laneIds() { return this.zones[this.zone].def.parts.filter(p => p.type === 'lane').map(p => p.id); }

  setPull(p) {
    const pl = this.zones[0].world.plunger;
    if (pl) pl.pull = this.ballWaiting() ? Math.max(0, Math.min(1, p)) : 0;
  }
  release() {
    const pl = this.zones[0].world.plunger;
    if (!pl) return 0;
    const p = pl.pull;
    pl.pull = 0;
    if (p < 0.04 || !this.ballWaiting()) return 0;
    this.ball.vy = -(this.cfg.launchMin + (this.cfg.launchMax - this.cfg.launchMin) * p);
    this.ball.vx = 0;
    if (this.state === 'ready') this.state = 'play';
    if (!this.ballSaveUntil) this.ballSaveUntil = this.clock + this.ballSaveLen;
    return p;
  }

  // ---- scoring helpers ----------------------------------------------------------------
  add(points) { const p = Math.round(points * this.multiplier); this.score += p; return p; }
  addSouls(n) { const s = n * this.mods.soulMult; this.souls += s; return s; }
  count(key, out, n = 1) {
    const m = this.mission;
    if (!m || m.def.count !== key) return;
    m.got += n;
    if (m.got >= m.def.need) {
      const pts = this.add(this.cfg.missionPoints * (m.index + 1));
      const souls = this.addSouls(this.cfg.souls.mission);
      this.missionsDone++;
      this.mission = null;
      out.push({ type: 'missionComplete', name: m.def.name, points: pts, souls });
      if (this.missionsDone % this.cfg.missionsPerRank === 0) this.rankUp(out);
    }
  }
  rankUp(out) {
    if (this.rank >= this.cfg.ranks.length - 1) return;
    this.rank++;
    const pts = this.add(this.cfg.points.rankUp * this.rank);
    this.addSouls(this.cfg.souls.rankUp);
    out.push({ type: 'rankUp', rank: this.cfg.ranks[this.rank], points: pts });
  }

  // ---- moving between zones -------------------------------------------------------------
  startMove(to, out) {
    const from = this.zone;
    this.world.balls.length = 0;
    this.move = { from, to, t: 0 };
    this.state = 'move';
    out.push({ type: to > from ? 'zoneUp' : 'zoneDown', from, to, name: this.zones[to].def.name });
  }
  finishMove(out) {
    const { from, to } = this.move;
    this.move = null;
    this.zone = to;
    this.state = 'play';
    const def = this.zones[to].def;
    if (to > from) {
      const [x, y, dx, dy, sp] = def.arrive;
      this.ball = this.world.addBall(x, y);
      this.ball.heldBy = { x, y, until: this.world.time + this.cfg.arriveHold, kick: { x: dx, y: dy }, kickSpeed: sp, ball: this.ball, lastOut: 0 };
      this.count('enter:' + to, out);
    } else {
      const [x, y, vx, vy] = def.dropIn;
      this.ball = this.world.addBall(x, y, vx, vy);
    }
    this.stillTime = 0; this.lastPos = null;
  }

  // ---- enemies ------------------------------------------------------------------------
  moveEnemies(dt) {
    const t = this.clock;
    for (const z of this.zones) for (const en of z.enemies) {
      if (!en.alive) {
        if (t >= en.respawnAt && !this.overlapsBall(z, en)) { en.alive = true; en.hp = en.maxHp; en.bornAt = t; }
        else continue;
      }
      const ox = en.x, oy = en.y;
      const w = (en.speed || 1) * 2, ph = en.phase || 0;
      if (en.kind === 'zombie') {
        const L = en.x1 - en.x0, d = ((t * en.speed + ph * L) % (2 * L) + 2 * L) % (2 * L);
        en.x = en.x0 + (d < L ? d : 2 * L - d); en.y = en.y; en.dir = d < L ? 1 : -1;
      } else if (en.kind === 'bat') {
        en.x = en.cx + en.ax * Math.sin(w * t + ph); en.y = en.cy + en.ay * Math.sin(2 * (w * t + ph));
      } else if (en.kind === 'witch') {
        en.x = en.cx + en.ax * Math.sin(w * t + ph); en.y = en.cy + en.ay * Math.sin(3 * (w * t + ph));
      } else if (en.kind === 'boss') {
        en.x = en.cx + en.ax * Math.sin(w * t + ph); en.y = en.cy + en.ay * Math.sin(2.3 * (w * t + ph));
      }
      if (en.kind !== 'zombie') en.dir = en.x >= ox ? 1 : -1;
      en.vx = dt > 0 ? (en.x - ox) / dt : 0; en.vy = dt > 0 ? (en.y - oy) / dt : 0;
    }
  }
  overlapsBall(z, en) {
    const b = this.ball;
    return z.i === this.zone && b && b.alive && Math.hypot(b.x - en.x, b.y - en.y) < b.r + en.r + 10;
  }
  hitEnemy(en, speed, out) {
    const k = this.cfg.enemies[en.kind];
    const min = en.kind === 'boss' ? this.cfg.bossMinHit : this.cfg.enemyMinHit;
    if (speed < min || this.clock - en.lastDmg < this.cfg.enemyHitCooldown) return;
    en.lastDmg = this.clock; en.hurtAt = this.clock;
    en.hp -= this.mods.hexDamage;
    out.push({ type: 'enemyHit', id: en.id, kind: en.kind, x: en.x, y: en.y, points: this.add(k.hitPoints), hp: Math.max(0, en.hp), maxHp: en.maxHp });
    this.count('hit:' + en.kind, out);
    if (en.hp > 0) return;
    en.alive = false;
    en.respawnAt = this.clock + k.respawn;
    const souls = this.addSouls(k.souls);
    if (en.kind === 'boss') {
      this.bossKills++;
      en.maxHp = k.hp + k.hpGrow * this.bossKills;
      out.push({ type: 'bossDefeated', id: en.id, x: en.x, y: en.y, points: this.add(k.points * this.bossKills), souls });
      this.rankUp(out);
    } else {
      out.push({ type: 'enemyKill', id: en.id, kind: en.kind, x: en.x, y: en.y, points: this.add(k.points), souls });
    }
    this.count('kill:' + en.kind, out);
  }

  // ---- the main update: returns this frame's events for sound, buzz and art -----------------
  update(dt) {
    const out = [];
    if (this.state === 'over' || this.state === 'shop') return out;
    this.clock += dt;
    if (this.state === 'lost') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.ballNum >= this.cfg.ballsPerGame) {
          this.state = 'over';
          if (this.score > this.best) { this.best = this.score; this.saveBest(); out.push({ type: 'newBest' }); }
          out.push({ type: 'gameOver' });
        } else {
          this.openShop();
          out.push({ type: 'shop' });
        }
      }
      return out;
    }
    this.moveEnemies(dt);
    if (this.state === 'move') {
      this.move.t += dt;
      if (this.move.t >= this.cfg.zoneMoveTime) this.finishMove(out);
      return out;
    }

    // mission clock
    if (this.mission) {
      this.mission.left -= dt;
      if (this.mission.left <= 0) { out.push({ type: 'missionFailed', name: this.mission.def.name }); this.mission = null; }
    }

    const z = this.zones[this.zone], w = z.world;
    w.run(dt);
    for (const e of w.events) {
      this.hits[z.def.id + ':' + e.id] = w.time;
      this.handleEvent(z, e, out);
    }
    w.events.length = 0;
    if (this.move) return out;

    const b = this.ball;
    if (b && b.alive) {
      if (b.y > this.table.drainY) { this.drain(out); return out; }
      const moved = this.lastPos ? Math.hypot(b.x - this.lastPos.x, b.y - this.lastPos.y) : 99;
      const onHeldFlipper = w.time - b.lastFlip < 0.1 && w.flippers.some(f => f.held);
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

  handleEvent(z, e, out) {
    const P = this.cfg.points;
    e.zone = z.i;
    switch (e.type) {
      case 'bumper': e.points = this.add(P.bumper * this.mods.bumperScore); this.count('bumper:' + z.i, out); break;
      case 'sling': e.points = this.add(P.sling); break;
      case 'post': e.points = this.add(P.post); break;
      case 'drop': {
        e.points = this.add(P.drop); this.addSouls(this.cfg.souls.drop);
        if (z.drops.every(d => d.down) && !z.rampOpen) {
          z.rampOpen = true; z.gates.forEach(g => { g.off = true; });
          this.toyTime = this.clock;
          out.push({ type: 'bankCleared', zone: z.i, points: this.add(P.bankCleared), souls: this.addSouls(this.cfg.souls.bankCleared) });
          this.count('bankCleared', out);
        }
        break;
      }
      case 'eye': {
        const eye = z.eyes.find(c => c.id === e.id);
        if (!eye || eye.closed) { e.type = 'post'; break; }
        eye.closed = true;
        e.points = this.add(P.eye); this.addSouls(this.cfg.souls.eye);
        if (z.eyes.every(c => c.closed) && !z.rampOpen) {
          z.rampOpen = true; z.gates.forEach(g => { g.off = true; });
          out.push({ type: 'eyesClosed', zone: z.i, points: this.add(P.eyesClosed), souls: this.addSouls(this.cfg.souls.eyesClosed) });
          this.count('eyesClosed', out);
        }
        break;
      }
      case 'ramp':
        if (z.rampOpen && this.zone < this.zones.length - 1) {
          // the climb uses up the open gate: the goal resets behind you
          z.rampOpen = false; z.gates.forEach(g => { g.off = false; });
          z.drops.forEach(d => { d.down = false; }); z.eyes.forEach(c => { c.closed = false; });
          out.push(e);
          e.points = this.add(P.zoneUp);
          this.startMove(this.zone + 1, out);
          return;
        }
        return;
      case 'lane': {
        e.points = this.add(P.lane);
        this.lit[e.id] = true;
        const ids = this.laneIds();
        if (ids.length && ids.every(id => this.lit[id])) {
          this.lit = {};
          this.multiplier = Math.min(this.cfg.maxMultiplier, this.multiplier + 1);
          out.push({ type: 'lanesComplete', multiplier: this.multiplier, points: this.add(P.lanesComplete) });
        }
        break;
      }
      case 'kickback':
        if (this.kickbackReady && this.ball) {
          this.kickbackReady = false;
          this.ball.vx = 0; this.ball.vy = -1750;
          out.push({ type: 'kickbackFired' });
        }
        return;
      case 'saucerIn': {
        e.points = this.add(P.saucerIn); this.addSouls(this.cfg.souls.saucerIn);
        this.toyTime = this.clock;
        if (!this.mission) {
          const index = this.nextMission % this.cfg.missions.length;
          const def = this.cfg.missions[index];
          this.nextMission++;
          this.mission = { def, index, got: 0, left: def.time };
          out.push({ type: 'missionStart', name: def.name, goal: def.goal, time: def.time });
        }
        break;
      }
      case 'mover': {
        const en = z.enemies.find(q => q.id === e.id);
        if (en) this.hitEnemy(en, e.speed, out);
        return;
      }
    }
    out.push(e);
  }

  drain(out) {
    const b = this.ball;
    if (this.zone > 0) { this.startMove(this.zone - 1, out); return; }
    if (this.ballSaveOn()) {
      // ball save: the ball goes back on the plunger, same ball
      this.world.balls.length = 0;
      const [x, y] = this.table.serve;
      this.ball = this.world.addBall(x, y);
      this.ballSaveUntil = this.clock + 0.001;      // used up; the next launch doesn't restart it
      out.push({ type: 'ballSaved' });
      return;
    }
    b.alive = false;
    if (this.mission) { out.push({ type: 'missionFailed', name: this.mission.def.name }); this.mission = null; }
    this.state = 'lost';
    this.timer = this.cfg.drainPause;
    out.push({ type: 'drain', last: this.ballNum >= this.cfg.ballsPerGame });
  }

  // ---- the upgrade shop between balls ----------------------------------------------------
  openShop() {
    const pool = this.cfg.upgrades.filter(u => (this.bought[u.id] || 0) < u.max);
    const offers = [];
    while (offers.length < this.cfg.shopOffers && pool.length) offers.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    this.shop = { offers };
    this.state = 'shop';
  }
  buy(i) {
    if (this.state !== 'shop') return false;
    const u = this.shop.offers[i];
    if (!u || this.souls < u.cost) return false;
    this.souls -= u.cost;
    this.bought[u.id] = (this.bought[u.id] || 0) + 1;
    if (u.id === 'flippers') this.cfg.flipperBounce += 0.08;
    if (u.id === 'ward') this.nextBallSave = 20;
    if (u.id === 'kickback') this.mods.kickback = true;
    if (u.id === 'surge') this.mods.soulMult = 2;
    if (u.id === 'hex') this.mods.hexDamage = 2;
    if (u.id === 'blood') { this.cfg.bumperKick *= 1.15; this.mods.bumperScore *= 2; }
    this.leaveShop();
    return true;
  }
  leaveShop() {
    if (this.state !== 'shop') return;
    this.shop = null;
    this.ballNum++;
    this.state = 'play';
    this.serve();
  }

  loadBest() {
    try { const s = JSON.parse(localStorage.getItem(this.cfg.saveKey)); return (s && s.best) || 0; } catch (e) { return 0; }
  }
  saveBest() {
    try { localStorage.setItem(this.cfg.saveKey, JSON.stringify({ best: this.best })); } catch (e) { /* private mode */ }
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { CFG, Game, buildWorld };
