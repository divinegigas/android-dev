/* Extreme Pinball Carnage: the game (no drawing here).
 *
 * The Graveyard is one tall table with three zones stacked on it (Crypt at the bottom, Chapel in
 * the middle, Bell Tower on top), each with its own flippers. The plunger shoots the ball into the
 * Chapel. Shoot up a side lane or through a higher zone's flippers to climb; get past a zone's
 * flippers and the ball falls into the zone below; only the Crypt can lose the ball, and its two
 * outlane chutes can be saved with a nudge. Nudge too often and the table tilts. Enemies (bats,
 * walking zombies, the witch, the Bell Lich) move around and take hits. The Crypt's hole starts
 * timed missions that raise your rank. Enemies and jackpots give souls, which buy one upgrade
 * between balls.
 *
 * All the numbers to tweak are in CFG below.
 */
'use strict';

const CFG = {
  // ---- physics clock --------------------------------------------------------------
  physicsHz: 480,          // physics steps per second (8 per 60 fps frame); the doc asks for 240-480
  maxStepsPerFrame: 24,    // after a hiccup, catch up at most this many steps (3 frames)

  // ---- the ball ---------------------------------------------------------------------
  ballRadius: 13,          // units (the table is 540 wide, each zone 960 tall)
  gravity: 1250,           // units/s^2 down the table: feels like a real table tilted ~6.5 degrees
  maxSpeed: 2600,          // units/s; keeps the ball readable (and under ~5.5 units per step)
  restSpeed: 30,           // hits slower than this don't bounce, so the ball can settle and roll

  // ---- surfaces -----------------------------------------------------------------------
  wallBounce: 0.35,        // metal rails and guides (0 = dead, 1 = superball)
  postBounce: 0.6,         // rubber posts
  friction: 0.0015,        // share of sliding speed lost per contact step on walls
  wallSoundSpeed: 260,     // hits faster than this make a sound

  // ---- flippers: the feel ------------------------------------------------------------
  flipperUpSpeed: 19.8,    // radians/s going up: 68 degrees in ~60 ms (the doc's target speed)
  flipperDownSpeed: 13,    // radians/s falling back
  flipperRefLength: 74,    // a flipper this long turns at the speeds above; a shorter one turns faster, so every tip hits as hard
  flipperBounce: 0.42,     // how much the ball bounces off a flipper (the Bone Flippers upgrade raises it)
  flipperRestBounce: 0.12, // ...off a flipper that's standing still (held up or down): dead rubber, easy to catch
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
  launchMin: 2300,         // even a soft pull gets the ball round the rail into the Chapel
  launchMax: 2600,
  keyPullTime: 0.9,

  // ---- nudging and tilt -------------------------------------------------------------------
  nudgeSide: 360,          // units/s a nudge pushes the ball sideways
  nudgeUp: 360,            // ...and up the table
  nudgeCooldown: 0.35,     // s before the next nudge does anything
  tiltWindow: 10,          // s nudges are remembered for
  tiltWarnAt: 3,           // this many nudges inside the window: TILT WARNING
  tiltAt: 4,               // this many: TILT (flippers die until the ball drains)

  // ---- zones and jackpots -------------------------------------------------------------------
  zoneScrollTime: 0.3,     // s the view takes to scroll to the ball's zone
  bankResetTime: 1.5,      // s after the zombie jackpot before the targets stand back up
  eyesResetTime: 2,        // s after the bell rope before the eyes open again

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
            lane: 50, lanesComplete: 2000, saucerIn: 750, zoneUp: 2500, rope: 2500, cannon: 1000, orbit: 1500, ramp: 2500, rampCombo: 5000, spin: 100, rollover: 250, setComplete: 7500, rankUp: 10000 },
  souls: { drop: 1, eye: 1, bankCleared: 3, eyesClosed: 3, mission: 5, rankUp: 3, saucerIn: 1, setComplete: 2 },
  maxMultiplier: 5,        // lighting the Bell Tower's R.I.P. lanes multiplies all points this ball, up to this
  rampComboTime: 5,       // s: a second ramp inside this pays the combo
  zoneUpGap: 4,            // s before climbing into the same zone scores again

  // ---- missions (started at the Crypt hole) and ranks ---------------------------------------
  missionsPerRank: 2,
  missions: [
    { id: 'potion', name: 'BREW THE POTION',  goal: 'Hit the cauldrons 12 times',       count: 'bumper:0',   need: 12, time: 30 },
    { id: 'bats',   name: 'BAT SWARM',        goal: 'Kill 3 bats',                     count: 'kill:bat',   need: 3,  time: 45 },
    { id: 'ramps',  name: 'STAIR RUSH',       goal: 'Climb the stairs 2 times',        count: 'ramp',       need: 2,  time: 60 },
    { id: 'raise',  name: 'RAISE THE DEAD',   goal: 'Knock down all 3 zombie targets', count: 'bankCleared', need: 1, time: 40 },
    { id: 'ghouls', name: 'GHOUL GRINDER',    goal: 'Smash 2 walking zombies',         count: 'kill:zombie', need: 2, time: 45 },
    { id: 'climb',  name: 'STORM THE TOWER',  goal: 'Get the ball up to the Bell Tower', count: 'enter:2',   need: 1,  time: 60 },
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

// Which zone a part's id belongs to: physics ids are "zone/part" (zone is its index).
function splitId(gid) {
  const k = String(gid).indexOf('/');
  return k < 0 ? [-1, String(gid)] : [Number(gid.slice(0, k)), gid.slice(k + 1)];
}

// Turn the whole table (every zone's parts, moved to its place on the tall table) into one
// physics world.
function buildWorld(table, cfg) {
  const w = new Phys.World(cfg);
  table.zones.forEach((zone, zi) => {
    const y0 = zone.y0 || 0;
    const gid = (id) => zi + '/' + id;
    // the table's common parts (flippers, slingshots) go in every zone, unless the zone has its own part with the same id
    for (const p of (table.common || []).filter(c => !zone.parts.some(p => p.id === c.id)).concat(zone.parts)) {
      if (p.type === 'wall' || p.type === 'gate') {
        for (let i = 0; i + 1 < p.points.length; i++) {
          const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
          const s = { ax, ay: ay + y0, bx, by: by + y0, r: p.r || 0, id: gid(p.id), zone: zi };
          if (p.type === 'gate') s.oneway = { x: p.blocks[0], y: p.blocks[1] };
          if (p.layer) s.layer = p.layer;
          w.addSeg(s);
        }
      } else if (p.type === 'arc') {
        const n = p.segments || 24;
        for (let i = 0; i < n; i++) {
          const a = (p.a0 + (p.a1 - p.a0) * i / n) * DEG, b = (p.a0 + (p.a1 - p.a0) * (i + 1) / n) * DEG;
          w.addSeg({ ax: p.cx + Math.cos(a) * p.radius, ay: y0 + p.cy + Math.sin(a) * p.radius,
                     bx: p.cx + Math.cos(b) * p.radius, by: y0 + p.cy + Math.sin(b) * p.radius, r: p.r || 0, id: gid(p.id), zone: zi });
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
          const s = { ax: pts[i][0], ay: pts[i][1] + y0, bx: pts[j][0], by: pts[j][1] + y0, r: p.r || 0, id: gid(p.id), zone: zi };
          if (isFace) { s.kind = 'sling'; s.face = { x: nx, y: ny }; s.e = cfg.postBounce; }
          w.addSeg(s);
        }
      } else if (p.type === 'post') {
        w.addCircle({ x: p.x, y: p.y + y0, r: p.r, id: gid(p.id), zone: zi, e: p.bounce !== undefined ? p.bounce : cfg.postBounce });
      } else if (p.type === 'bumper') {
        w.addCircle({ x: p.x, y: p.y + y0, r: p.r, id: gid(p.id), zone: zi, kind: 'bumper', e: 0.5 });
      } else if (p.type === 'kicker') {
        w.addCircle({ x: p.x, y: p.y + y0, r: p.r, id: gid(p.id), zone: zi, kind: 'bumper', kicker: true, e: 0.5 });
      } else if (p.type === 'eye') {
        w.addCircle({ x: p.x, y: p.y + y0, r: p.r, id: gid(p.id), zone: zi, kind: 'eye', e: 0.55 });
      } else if (p.type === 'flipper') {
        w.addFlipper({ id: gid(p.id), zone: zi, side: p.side, px: p.px, py: p.py + y0, len: p.len, r0: p.r0, r1: p.r1,
                       rest: p.rest * DEG, up: p.up * DEG, speedScale: cfg.flipperRefLength / p.len });
      } else if (p.type === 'lane') {
        w.addSensor({ kind: 'lane', id: gid(p.id), zone: zi, x: p.x, y: p.y + y0, r: p.r });
      } else if (p.type === 'rollover') {
        w.addSensor({ kind: 'lane', event: 'rollover', group: p.group, id: gid(p.id), zone: zi, x: p.x, y: p.y + y0, r: p.r });
      } else if (p.type === 'kickback') {
        w.addSensor({ kind: 'lane', event: p.type, id: gid(p.id), zone: zi, x: p.x, y: p.y + y0, r: p.r });
      } else if (p.type === 'spinner') {
        const [[ax, ay], [bx, by]] = p.points;
        w.addSensor({ kind: 'spinner', id: gid(p.id), zone: zi, ax, ay: ay + y0, bx, by: by + y0 });
      } else if (p.type === 'saucer') {
        w.addSaucer({ id: gid(p.id), zone: zi, x: p.x, y: p.y + y0, r: p.r, hold: p.hold, kick: { x: p.kick[0], y: p.kick[1] },
                      kickSpeed: p.kickSpeed, lift: !!p.lift, off: !!p.lift, upOnly: !!p.upOnly, cannon: !!p.cannon, catchAny: !!p.catchAny, kickLayer: p.kickLayer || 0, layer: p.layer || 0 });
      } else if (p.type === 'rampGate') {
        // where a ball gets onto (or off) a ramp: see physics.js
        const [[ax, ay], [bx, by]] = p.points;
        const l = Math.hypot(p.dir[0], p.dir[1]);
        w.addSensor({ kind: 'ramp', id: gid(p.id), zone: zi, ax, ay: ay + y0, bx, by: by + y0, dir: { x: p.dir[0] / l, y: p.dir[1] / l },
                      from: p.from || 0, to: p.to || 0, event: p.made ? 'rampMade' : 'rampIn', noBack: !!(p.made || p.oneWay), name: p.name });
      } else if (p.type === 'dropBank') {
        p.targets.forEach(([[ax, ay], [bx, by]], i) => {
          w.addSeg({ ax, ay: ay + y0, bx, by: by + y0, r: p.r, id: gid(p.id + ':' + i), zone: zi, bank: p.id, kind: 'drop',
                     face: { x: p.face[0], y: p.face[1] }, e: cfg.postBounce });
        });
      } else if (p.type === 'plunger') {
        w.plunger = { x0: p.x0, x1: p.x1, y: p.y + y0, maxPull: p.maxPull, pull: 0 };
      }
    }
  });
  return w;
}

class Game {
  constructor(table, cfg = CFG) {
    this.table = table;
    this.cfg = Object.assign({}, cfg);        // upgrades change this game's copy only
    this.world = buildWorld(table, this.cfg);
    const w = this.world;
    this.zones = table.zones.map((def, i) => {
      const y0 = def.y0 || 0;
      const z = { i, def, y0, world: w, enemies: [], resetAt: 0, ropeLit: false };
      for (const e of def.enemies || []) {
        const k = this.cfg.enemies[e.kind];
        const en = Object.assign({}, e, { id: i + '/' + e.id, pid: e.id, zone: i, r: k.r, hp: k.hp, maxHp: k.hp, alive: true,
          vx: 0, vy: 0, e: k.bounce, kick: k.kick, hurtAt: -9, lastDmg: -9, respawnAt: 0, dir: 1 });
        if (en.cy !== undefined) en.cy += y0;
        if (en.y !== undefined) en.y += y0;
        en.x = e.cx !== undefined ? e.cx : e.x0;
        if (en.y === undefined) en.y = en.cy;
        z.enemies.push(en);
        w.movers.push(en);
      }
      z.drops = w.segs.filter(s => s.kind === 'drop' && s.zone === i);
      z.eyes = w.circles.filter(c => c.kind === 'eye' && c.zone === i);
      z.rope = w.saucers.find(q => q.lift && q.zone === i) || null;
      return z;
    });
    this.towerZone = this.zones.findIndex(z => z.def.parts.some(p => p.type === 'lane'));
    this.best = this.loadBest();
    this.clock = 0;
    this.newGame(true);
  }

  // which zone a height on the table is in
  zoneAt(y) {
    for (const z of this.zones) if (y >= z.y0 && y < z.y0 + this.table.size[1]) return z.i;
    return y < 0 ? this.zones.reduce((a, z) => z.y0 < this.zones[a].y0 ? z.i : a, 0) : 0;
  }

  newGame(first = false) {
    this.cfg = Object.assign({}, CFG);
    this.world.cfg = this.cfg;
    for (const z of this.zones) {
      z.drops.forEach(d => { d.down = false; }); z.eyes.forEach(e => { e.closed = false; });
      z.resetAt = 0; z.ropeLit = false; if (z.rope) z.rope.off = true;
      for (const en of z.enemies) { en.alive = true; en.hp = en.maxHp = this.cfg.enemies[en.kind].hp; }
    }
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
    this.rolls = {};              // lit rollovers by set, kept from ball to ball
    this.toyTime = -9;
    this.shop = null;
    this.state = first ? 'ready' : 'play';
    this.serve();
  }

  // Put a fresh ball on the plunger at the bottom of the shooter lane.
  serve() {
    const w = this.world;
    w.balls.length = 0;
    for (const sc of w.saucers) sc.ball = null;
    const [x, y] = this.table.serve;
    this.ball = w.addBall(x, y);
    if (w.plunger) w.plunger.pull = 0;
    this.zone = this.zoneAt(y);
    this.enteredAt = {};
    this.stillTime = 0;
    this.lastPos = null;
    this.multiplier = 1;
    this.lit = {};
    this.kickbackReady = this.mods.kickback;
    this.ballSaveLen = this.nextBallSave || this.cfg.ballSaveTime;
    this.nextBallSave = 0;
    this.ballSaveUntil = 0;        // starts when the ball is launched
    this.nudges = [];
    this.lastNudge = -9;
    this.tilted = false;
    this.warned = false;
    for (const f of w.flippers) f.held = false;
  }

  ballWaiting() {
    const b = this.ball, lane = this.table.shooterLane;
    return !!b && b.alive && b.x > lane.x0 && b.x < lane.x1 && b.y > lane.waitAbove;
  }
  ballSaveOn() { return !this.tilted && this.clock < this.ballSaveUntil; }

  setFlipper(side, held) {
    if (this.tilted) held = false;
    let changed = false;
    for (const f of this.world.flippers) if (f.side === side) { if (f.held !== held) changed = true; f.held = held; }
    // lane change: a flipper press moves the Bell Tower's lit lanes along
    const laneIds = this.laneIds();
    if (changed && held && laneIds.length > 1 && this.state === 'play') {
      const on = laneIds.map(id => !!this.lit[id]), n = laneIds.length;
      laneIds.forEach((id, i) => { this.lit[id] = side === 'L' ? on[(i + 1) % n] : on[(i - 1 + n) % n]; });
    }
    return changed;
  }
  laneIds() { return this.towerZone < 0 ? [] : this.zones[this.towerZone].def.parts.filter(p => p.type === 'lane').map(p => p.id); }

  setPull(p) {
    const pl = this.world.plunger;
    if (pl) pl.pull = this.ballWaiting() ? Math.max(0, Math.min(1, p)) : 0;
  }
  release() {
    const pl = this.world.plunger;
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

  // ---- nudging: bump the table. dir +1 pushes the ball right, -1 left, 0 straight up the table.
  // Returns this nudge's events (nudge, tiltWarning, tilt).
  nudge(dir) {
    const out = [];
    const b = this.ball;
    if (this.state !== 'play' || this.tilted || !b || !b.alive || this.ballWaiting()) return out;
    if (this.clock - this.lastNudge < this.cfg.nudgeCooldown) return out;
    this.lastNudge = this.clock;
    this.nudges = this.nudges.filter(t => this.clock - t < this.cfg.tiltWindow);
    this.nudges.push(this.clock);
    if (!b.heldBy) {
      b.vx += dir * this.cfg.nudgeSide;
      b.vy -= this.cfg.nudgeUp;
    }
    out.push({ type: 'nudge', dir });
    const n = this.nudges.length;
    if (n >= this.cfg.tiltAt) {
      this.tilted = true;
      for (const f of this.world.flippers) f.held = false;
      this.kickbackReady = false;
      out.push({ type: 'tilt' });
    } else if (n >= this.cfg.tiltWarnAt) {
      out.push({ type: 'tiltWarning' });
    }
    return out;
  }
  // the on-screen TILT button: bump the table so the ball goes toward the middle of the table
  bump() { const b = this.ball; return this.nudge(!b ? 0 : b.x < this.table.size[0] / 2 - 15 ? 1 : b.x > this.table.size[0] / 2 + 15 ? -1 : 0); }
  tiltDanger() { return this.nudges.filter(t => this.clock - t < this.cfg.tiltWindow).length; }

  // ---- scoring helpers ----------------------------------------------------------------
  add(points) { if (this.tilted) return 0; const p = Math.round(points * this.multiplier); this.score += p; return p; }
  addSouls(n) { if (this.tilted) return 0; const s = n * this.mods.soulMult; this.souls += s; return s; }
  count(key, out, n = 1) {
    const m = this.mission;
    if (!m || m.def.count !== key || this.tilted) return;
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

  // ---- following the ball from zone to zone ------------------------------------------------
  trackZone(out) {
    const b = this.ball;
    if (!b || !b.alive) return;
    const h = this.table.zoneHysteresis || 0, cur = this.zones[this.zone];
    const top = cur.y0 - h, bottom = cur.y0 + this.table.size[1] + h;
    if (b.y >= top && b.y < bottom) return;
    const to = this.zoneAt(b.y), from = this.zone;
    if (to === from) return;
    this.zone = to;
    if (this.zones[to].y0 < this.zones[from].y0) {
      const fresh = this.clock - (this.enteredAt[to] || -99) > this.cfg.zoneUpGap;
      this.enteredAt[to] = this.clock;
      out.push({ type: 'zoneUp', from, to, name: this.zones[to].def.name, points: fresh ? this.add(this.cfg.points.zoneUp) : 0 });
      this.count('enter:' + to, out);
    } else {
      out.push({ type: 'zoneDown', from, to, name: this.zones[to].def.name });
    }
  }

  // ---- enemies ------------------------------------------------------------------------
  moveEnemies(dt) {
    const t = this.clock;
    for (const z of this.zones) for (const en of z.enemies) {
      if (!en.alive) {
        if (t >= en.respawnAt && !this.overlapsBall(en)) { en.alive = true; en.hp = en.maxHp; en.bornAt = t; }
        else continue;
      }
      const ox = en.x, oy = en.y;
      const w = (en.speed || 1) * 2, ph = en.phase || 0;
      if (en.kind === 'zombie') {
        const L = en.x1 - en.x0, d = ((t * en.speed + ph * L) % (2 * L) + 2 * L) % (2 * L);
        en.x = en.x0 + (d < L ? d : 2 * L - d); en.dir = d < L ? 1 : -1;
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
  overlapsBall(en) {
    const b = this.ball;
    return b && b.alive && Math.hypot(b.x - en.x, b.y - en.y) < b.r + en.r + 10;
  }
  hitEnemy(en, speed, out) {
    const k = this.cfg.enemies[en.kind];
    const min = en.kind === 'boss' ? this.cfg.bossMinHit : this.cfg.enemyMinHit;
    if (speed < min || this.clock - en.lastDmg < this.cfg.enemyHitCooldown || this.tilted) return;
    en.lastDmg = this.clock; en.hurtAt = this.clock;
    en.hp -= this.mods.hexDamage;
    out.push({ type: 'enemyHit', id: en.pid, zone: en.zone, kind: en.kind, x: en.x, y: en.y, points: this.add(k.hitPoints), hp: Math.max(0, en.hp), maxHp: en.maxHp });
    this.count('hit:' + en.kind, out);
    if (en.hp > 0) return;
    en.alive = false;
    en.respawnAt = this.clock + k.respawn;
    const souls = this.addSouls(k.souls);
    if (en.kind === 'boss') {
      this.bossKills++;
      en.maxHp = k.hp + k.hpGrow * this.bossKills;
      out.push({ type: 'bossDefeated', id: en.pid, zone: en.zone, x: en.x, y: en.y, points: this.add(k.points * this.bossKills), souls });
      this.rankUp(out);
    } else {
      out.push({ type: 'enemyKill', id: en.pid, zone: en.zone, kind: en.kind, x: en.x, y: en.y, points: this.add(k.points), souls });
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

    // mission clock
    if (this.mission) {
      this.mission.left -= dt;
      if (this.mission.left <= 0) { out.push({ type: 'missionFailed', name: this.mission.def.name }); this.mission = null; }
    }
    // jackpot targets standing back up
    for (const z of this.zones) if (z.resetAt && this.clock >= z.resetAt) {
      z.resetAt = 0;
      z.drops.forEach(d => { d.down = false; }); z.eyes.forEach(c => { c.closed = false; });
      out.push({ type: 'reset', zone: z.i });
    }

    const w = this.world;
    w.run(dt);
    for (const e of w.events) {
      const [zi, pid] = splitId(e.id);
      e.gid = e.id; e.id = pid; e.zone = zi;
      if (zi >= 0) this.hits[this.zones[zi].def.id + ':' + pid] = w.time;
      this.handleEvent(this.zones[zi] || this.zones[this.zone], e, out);
    }
    w.events.length = 0;

    const b = this.ball;
    if (b && b.alive) {
      if (b.y > this.table.drainY) { this.drain(out); return out; }
      this.trackZone(out);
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
    switch (e.type) {
      case 'bumper': e.points = this.add(P.bumper * this.mods.bumperScore); this.count('bumper:' + z.i, out); break;
      case 'sling': e.points = this.add(P.sling); break;
      case 'spinner': e.points = this.add(P.spin * e.spins); break;
      case 'rollover': {
        // a set of rollovers (the Crypt's G-R-A-V-E): light them all for the set bonus
        e.points = this.add(P.rollover);
        const sensor = this.world.sensors.find(q => q.id === e.gid);
        const group = sensor ? sensor.group : '';
        this.rolls = this.rolls || {};
        const set = this.rolls[group] = this.rolls[group] || {};
        set[e.id] = true;
        const ids = this.world.sensors.filter(q => q.group === group).map(q => splitId(q.id)[1]);
        if (ids.every(id => set[id])) {
          this.rolls[group] = {};
          out.push(e);
          out.push({ type: 'setComplete', group, zone: z.i, points: this.add(P.setComplete), souls: this.addSouls(this.cfg.souls.setComplete) });
          return;
        }
        break;
      }
      case 'post': e.points = this.add(P.post); break;
      case 'drop': {
        e.points = this.add(P.drop); this.addSouls(this.cfg.souls.drop);
        if (z.drops.every(d => d.down) && !z.resetAt) {
          z.resetAt = this.clock + this.cfg.bankResetTime;
          this.toyTime = this.clock;
          out.push(e);
          out.push({ type: 'bankCleared', zone: z.i, points: this.add(P.bankCleared), souls: this.addSouls(this.cfg.souls.bankCleared) });
          this.count('bankCleared', out);
          return;
        }
        break;
      }
      case 'eye': {
        const eye = z.eyes.find(c => c.id === e.gid);
        if (!eye || eye.closed) { e.type = 'post'; break; }
        eye.closed = true;
        e.points = this.add(P.eye); this.addSouls(this.cfg.souls.eye);
        if (z.eyes.every(c => c.closed) && !z.ropeLit) {
          z.ropeLit = true; if (z.rope) z.rope.off = false;
          out.push(e);
          out.push({ type: 'eyesClosed', zone: z.i, points: this.add(P.eyesClosed), souls: this.addSouls(this.cfg.souls.eyesClosed) });
          this.count('eyesClosed', out);
          return;
        }
        break;
      }
      case 'lane': {
        e.points = this.add(P.lane);
        // a full orbit: in one side of the Tower's orbit and out the other inside 1.5 s
        const ids0 = this.laneIds(), first = ids0[0], last = ids0[ids0.length - 1];
        this.laneAt = this.laneAt || {};
        this.laneAt[e.id] = this.clock;
        if ((e.id === first || e.id === last) && ids0.length > 1) {
          const other = e.id === first ? last : first;
          if (this.clock - (this.laneAt[other] || -9) < 1.5) {
            this.laneAt[other] = -9;
            out.push({ type: 'orbit', zone: z.i, points: this.add(P.orbit) });
          }
        }
        this.lit[e.id] = true;
        const ids = this.laneIds();
        if (ids.length && ids.every(id => this.lit[id])) {
          this.lit = {};
          this.multiplier = Math.min(this.cfg.maxMultiplier, this.multiplier + 1);
          out.push(e);
          out.push({ type: 'lanesComplete', multiplier: this.multiplier, points: this.add(P.lanesComplete) });
          return;
        }
        break;
      }
      case 'rampIn': case 'rampBack': return;      // on or off a ramp's mouth: nothing to score yet
      case 'rampMade': {
        // the ball rode a ramp all the way: two ramps inside a few seconds is a combo
        const sensor = this.world.sensors.find(q => q.id === e.gid);
        e.name = sensor && sensor.name || 'RAMP';
        e.points = this.add(P.ramp);
        this.count('ramp', out);
        if (this.clock - (this.lastRamp || -9) < this.cfg.rampComboTime) {
          out.push(e);
          out.push({ type: 'rampCombo', zone: z.i, points: this.add(P.rampCombo) });
          this.lastRamp = -9;
          return;
        }
        this.lastRamp = this.clock;
        break;
      }
      case 'kickback':
        if (this.kickbackReady && this.ball && !this.tilted) {
          this.kickbackReady = false;
          this.ball.vx = 0; this.ball.vy = -1750;
          out.push({ type: 'kickbackFired' });
        }
        return;
      case 'saucerIn': {
        const sc = this.world.saucers.find(q => q.id === e.gid);
        if (sc && sc.cannon) {
          // the Bone Cannon: a scoop that fires the ball straight up the table into the Chapel
          e.type = 'cannonIn';
          e.points = this.add(P.cannon);
          break;
        }
        if (sc && sc.lift) {
          // the bell rope: rings, then throws the ball straight up into the Bell Tower
          e.type = 'ropeIn';
          e.points = this.add(P.rope);
          z.ropeLit = false; sc.off = true;
          z.resetAt = this.clock + this.cfg.eyesResetTime;
          break;
        }
        e.points = this.add(P.saucerIn); this.addSouls(this.cfg.souls.saucerIn);
        this.toyTime = this.clock;
        if (!this.mission && !this.tilted) {
          const index = this.nextMission % this.cfg.missions.length;
          const def = this.cfg.missions[index];
          this.nextMission++;
          this.mission = { def, index, got: 0, left: def.time };
          out.push(e);
          out.push({ type: 'missionStart', name: def.name, goal: def.goal, time: def.time });
          return;
        }
        break;
      }
      case 'mover': {
        const en = z.enemies.find(q => q.id === e.gid);
        if (en) this.hitEnemy(en, e.speed, out);
        return;
      }
    }
    out.push(e);
  }

  drain(out) {
    const b = this.ball;
    if (this.ballSaveOn()) {
      // ball save: the ball goes back on the plunger, same ball
      this.world.balls.length = 0;
      const [x, y] = this.table.serve;
      this.ball = this.world.addBall(x, y);
      this.zone = this.zoneAt(y);
      this.ballSaveUntil = this.clock + 0.001;      // used up; the next launch doesn't restart it
      out.push({ type: 'ballSaved' });
      return;
    }
    b.alive = false;
    if (this.mission) { out.push({ type: 'missionFailed', name: this.mission.def.name }); this.mission = null; }
    this.state = 'lost';
    this.timer = this.cfg.drainPause;
    out.push({ type: 'drain', last: this.ballNum >= this.cfg.ballsPerGame, tilted: this.tilted });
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

if (typeof module !== 'undefined' && module.exports) module.exports = { CFG, Game, buildWorld, splitId };
