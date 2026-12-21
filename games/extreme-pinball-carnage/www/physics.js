/* Extreme Pinball Carnage: the pinball physics engine.
 *
 * A small, dedicated engine for one steel ball (or a few) on a fixed table. Everything
 * the ball can touch is one of four shapes:
 *   - segments  (walls, rails, guides, slingshot faces; a segment can have a thickness)
 *   - circles   (rubber posts and pop bumpers)
 *   - flippers  (tapered capsules turning around a pivot, moved by the player)
 *   - the plunger face at the bottom of the shooter lane
 * plus drop targets (segments that fall away when hit from the front), sensors the ball
 * rolls over (rollover lanes, spinners) and saucers that catch the ball and kick it out.
 *
 * Ramps: anything can sit on a `layer` (0 is the playfield; 1, 2, 3... are raised ramps). The
 * ball is on one layer at a time and only touches things on its own layer, so a ramp can pass
 * over the playfield and over another ramp. A ramp gate (sensor kind 'ramp', a line) moves the
 * ball from layer `from` to layer `to` when it crosses the line going along `dir`, and back
 * again if it crosses the other way (a weak shot rolling back out of the ramp's mouth); a gate with
 * `noBack` (the end of a ramp) only works one way.
 *
 * Why no ball ever passes through anything ("tunnelling"):
 *   - physics runs on its own fixed clock (CFG.physicsHz = 480 steps a second, 8 per 60 Hz frame);
 *   - the ball's speed is capped (CFG.maxSpeed), so per step it moves at most ~5.5 units,
 *     far less than its 13-unit radius;
 *   - a flipper turns at most ~0.03 radians per step, so its tip moves ~2.5 units per step.
 * A ball can therefore never jump past a wall or a flipper inside one step. The tests in
 * tools/test/physics-test.js fire balls at full speed from every angle to prove it.
 *
 * Plain JavaScript, no packages. Loads in the browser (global `Phys`) and in Node.
 */
'use strict';

const Phys = (() => {

  // Closest point to (px,py) on the segment a-b. Returns the point and t (0 at a, 1 at b).
  function closest(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return { x: ax + dx * t, y: ay + dy * t, t };
  }

  class World {
    constructor(cfg) {
      this.cfg = cfg;
      this.segs = [];       // {ax,ay,bx,by,r,e,kind,id,face?,oneway?}
      this.circles = [];    // {x,y,r,e,kind,id,kick?}
      this.flippers = [];   // see addFlipper
      this.plunger = null;  // {x0,x1,y,pull,maxPull}
      this.sensors = [];    // rollovers {kind:'lane',x,y,r} and spinners {kind:'spinner',ax,ay,bx,by}
      this.saucers = [];    // {x,y,r,hold,kick:{x,y},kickSpeed}
      this.movers = [];     // moving round things the game drives (enemies): {x,y,r,vx,vy,alive,id,e}
      this.balls = [];      // {x,y,vx,vy,r,alive,lastFlip,still}
      this.events = [];     // collected by the game each frame: {type, id, speed, ...}
      this.time = 0;
    }

    addSeg(s) { this.segs.push(Object.assign({ r: 0, e: this.cfg.wallBounce, kind: 'wall' }, s)); }
    addSensor(z) { this.sensors.push(Object.assign({ inside: false, side: 0 }, z)); }
    addSaucer(z) { this.saucers.push(Object.assign({ ball: null, until: 0, lastOut: -9 }, z)); }
    addCircle(c) { this.circles.push(Object.assign({ e: this.cfg.postBounce, kind: 'post', lastHit: -9 }, c)); }

    // A flipper: pivot (px,py), length, pivot radius r0, tip radius r1, rest and up angles
    // in radians (screen coordinates, y points down). The flipper turns from rest to up.
    addFlipper(f) {
      const fl = Object.assign({ held: false, omega: 0, lastHitSound: -9 }, f);
      fl.angle = fl.rest;
      fl.dir = Math.sign(fl.up - fl.rest);   // direction of the up-stroke
      fl.tipX = fl.px + Math.cos(fl.angle) * fl.len;
      fl.tipY = fl.py + Math.sin(fl.angle) * fl.len;
      this.flippers.push(fl);
      return fl;
    }

    addBall(x, y, vx = 0, vy = 0) {
      const b = { x, y, vx, vy, r: this.cfg.ballRadius, alive: true, lastFlip: -9, onPlunger: false, layer: 0 };
      this.balls.push(b);
      return b;
    }

    // Advance the world by `dt` seconds of real time on the fixed physics clock
    // (CFG.physicsHz steps per second). Leftover time carries over to the next frame.
    run(dt) {
      const h = 1 / this.cfg.physicsHz;
      this.acc = Math.min((this.acc || 0) + dt, h * this.cfg.maxStepsPerFrame);
      while (this.acc >= h) { this.substep(h); this.acc -= h; }
    }

    substep(h) {
      const cfg = this.cfg;
      this.time += h;

      // 1. Move the flippers first, so their speed this step is known.
      for (const f of this.flippers) {
        const target = f.held ? f.up : f.rest;
        const speed = (f.held ? cfg.flipperUpSpeed : cfg.flipperDownSpeed) * (f.speedScale || 1);
        const delta = target - f.angle;
        const maxStep = speed * h;
        let move;
        if (Math.abs(delta) <= maxStep) move = delta;
        else move = Math.sign(delta) * maxStep;
        f.angle += move;
        f.omega = move / h;
        f.tipX = f.px + Math.cos(f.angle) * f.len;
        f.tipY = f.py + Math.sin(f.angle) * f.len;
      }

      // 2. Move the balls, then push them out of anything they overlap.
      for (const b of this.balls) {
        if (!b.alive) continue;
        if (b.heldBy) { this.holdBall(b); continue; }
        b.vy += cfg.gravity * h;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > cfg.maxSpeed) { b.vx *= cfg.maxSpeed / sp; b.vy *= cfg.maxSpeed / sp; }
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.onPlunger = false;
        // Two passes so a ball wedged in a corner settles cleanly.
        const L = b.layer || 0;
        for (let pass = 0; pass < 2; pass++) {
          for (const s of this.segs) if ((s.layer || 0) === L) this.hitSeg(b, s);
          if (L === 0) {
            for (const c of this.circles) this.hitCircle(b, c);
            for (const f of this.flippers) this.hitFlipper(b, f);
            for (const m of this.movers) if (m.alive) this.hitMover(b, m);
            if (this.plunger) this.hitPlunger(b, this.plunger);
          }
        }
        for (const z of this.sensors) if (z.kind === 'ramp' || (z.layer || 0) === L) this.sense(b, z);
        for (const z of this.saucers) if ((z.layer || 0) === L) this.trySaucer(b, z);
      }
    }

    // Bounce the ball's velocity off a surface with normal n (pointing at the ball), where the
    // surface itself moves with velocity (svx, svy). Returns the speed the ball hit it at.
    bounce(b, nx, ny, e, svx = 0, svy = 0, friction = this.cfg.friction) {
      let rx = b.vx - svx, ry = b.vy - svy;
      const vn = rx * nx + ry * ny;
      if (vn >= 0) return 0;                 // already moving away
      // normal part: reflect with restitution (soft touches don't bounce, so balls settle)
      const ee = -vn < this.cfg.restSpeed ? 0 : e;
      rx -= (1 + ee) * vn * nx;
      ry -= (1 + ee) * vn * ny;
      // tangential part: a little friction
      const vt = rx * -ny + ry * nx;
      rx -= vt * friction * -ny;
      ry -= vt * friction * nx;
      b.vx = rx + svx;
      b.vy = ry + svy;
      return -vn;
    }

    hitSeg(b, s) {
      if (s.down || s.off) return;
      const c = closest(b.x, b.y, s.ax, s.ay, s.bx, s.by);
      let dx = b.x - c.x, dy = b.y - c.y;
      const min = b.r + s.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      // One-way gates only block a ball that is on their `oneway` side (a unit normal) and
      // moving toward the gate; a ball going the other way passes straight through.
      if (s.oneway && (((b.x - s.ax) * s.oneway.x + (b.y - s.ay) * s.oneway.y) < 0 ||
                       (b.vx * s.oneway.x + b.vy * s.oneway.y) > 0)) return;
      let d = Math.sqrt(d2);
      let nx, ny;
      if (d < 1e-6) {
        nx = s.oneway ? s.oneway.x : 0; ny = s.oneway ? s.oneway.y : -1; d = 0;
      } else { nx = dx / d; ny = dy / d; }
      b.x = c.x + nx * min;
      b.y = c.y + ny * min;
      const speed = this.bounce(b, nx, ny, s.e);
      if (s.kind === 'sling' && s.face) {
        // The kicking face of a slingshot: if the ball hits the face side, kick it out.
        const facing = nx * s.face.x + ny * s.face.y;
        if (facing > 0.6 && this.time - (s.lastHit || -9) > this.cfg.slingCooldown && speed > this.cfg.slingMinHit) {
          s.lastHit = this.time;
          const vn = b.vx * s.face.x + b.vy * s.face.y;
          const add = Math.max(0, this.cfg.slingKick - vn);
          b.vx += s.face.x * add; b.vy += s.face.y * add;
          this.events.push({ type: 'sling', id: s.id, speed });
          return;
        }
      }
      if (s.kind === 'drop') {
        // a drop target only falls when hit squarely from the front, hard enough
        if (nx * s.face.x + ny * s.face.y > 0.5 && speed > this.cfg.dropMinHit) {
          s.down = true;
          this.events.push({ type: 'drop', id: s.id, bank: s.bank, speed });
        } else if (speed > this.cfg.wallSoundSpeed) this.events.push({ type: 'wall', id: s.id, speed });
        return;
      }
      if (speed > this.cfg.wallSoundSpeed) this.events.push({ type: 'wall', id: s.id, speed });
    }

    // Rollover lanes fire when the ball rolls onto them; spinners fire when the ball crosses
    // their line, spinning more the faster it goes.
    sense(b, z) {
      if (z.kind === 'lane') {
        const inside = (b.x - z.x) ** 2 + (b.y - z.y) ** 2 < z.r * z.r;
        if (inside && !z.inside) this.events.push({ type: z.event || 'lane', id: z.id });
        z.inside = inside;
      } else if (z.kind === 'spinner') {
        const dx = z.bx - z.ax, dy = z.by - z.ay;
        const side = Math.sign((b.x - z.ax) * dy - (b.y - z.ay) * dx);
        const t = ((b.x - z.ax) * dx + (b.y - z.ay) * dy) / (dx * dx + dy * dy);
        if (z.side && side && side !== z.side && t > -0.05 && t < 1.05) {
          const speed = Math.hypot(b.vx, b.vy);
          this.events.push({ type: 'spinner', id: z.id, spins: Math.max(1, Math.round(speed / this.cfg.spinnerSpeedPerSpin)), speed });
        }
        if (side) z.side = side;
      } else if (z.kind === 'ramp') {
        // a ramp gate: crossing it along `dir` lifts the ball onto the ramp; back the other way drops it off
        const dx = z.bx - z.ax, dy = z.by - z.ay;
        const side = Math.sign((b.x - z.ax) * dy - (b.y - z.ay) * dx);
        const t = ((b.x - z.ax) * dx + (b.y - z.ay) * dy) / (dx * dx + dy * dy);
        if (z.side && side && side !== z.side && t > -0.1 && t < 1.1) {
          const along = b.vx * z.dir.x + b.vy * z.dir.y;
          if (along > 0 && (b.layer || 0) === z.from) { b.layer = z.to; this.events.push({ type: z.event || 'rampIn', id: z.id }); }
          else if (along < 0 && !z.noBack && (b.layer || 0) === z.to) { b.layer = z.from; this.events.push({ type: 'rampBack', id: z.id }); }
        }
        if (side) z.side = side;
      }
    }

    // A saucer swallows a ball that rolls over its middle, holds it, then kicks it out.
    trySaucer(b, z) {
      if (z.off || z.ball || this.time - z.lastOut < 0.6) return;
      const d2 = (b.x - z.x) ** 2 + (b.y - z.y) ** 2;
      if (d2 > z.r * z.r || (!z.cannon && !z.catchAny && Math.hypot(b.vx, b.vy) > this.cfg.saucerMaxSpeed)) return;   // a cannon (or a catchAny scoop) swallows a ball at any speed
      if (z.upOnly && b.vy > -20) return;        // a scoop that faces down the table: only a ball rolling up goes in
      z.ball = b; z.until = this.time + z.hold;
      b.heldBy = z; b.x = z.x; b.y = z.y; b.vx = 0; b.vy = 0;
      this.events.push({ type: 'saucerIn', id: z.id });
    }
    holdBall(b) {
      const z = b.heldBy;
      b.x = z.x; b.y = z.y; b.vx = 0; b.vy = 0;
      if (this.time < z.until) return;
      b.heldBy = null; z.ball = null; z.lastOut = this.time;
      b.vx = z.kick.x * z.kickSpeed; b.vy = z.kick.y * z.kickSpeed;
      if (z.kickLayer) b.layer = z.kickLayer;   // a scoop can fire the ball onto a ramp layer (the Chapel's bell rope)
      this.events.push({ type: 'saucerOut', id: z.id });
    }

    hitCircle(b, c) {
      let dx = b.x - c.x, dy = b.y - c.y;
      const min = b.r + c.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = dx / d, ny = dy / d;
      b.x = c.x + nx * min;
      b.y = c.y + ny * min;
      const speed = this.bounce(b, nx, ny, c.e);
      if (c.kind === 'eye') {
        // a standup target: it doesn't move or fall, it just reports a solid hit
        if (speed > this.cfg.eyeMinHit && this.time - c.lastHit > 0.2) { c.lastHit = this.time; this.events.push({ type: 'eye', id: c.id, speed }); }
        return;
      }
      if (c.kind === 'bumper') {
        // A pop bumper kicks the ball away hard, whatever speed it came in at.
        if (this.time - c.lastHit > this.cfg.bumperCooldown) {
          c.lastHit = this.time;
          const vn = b.vx * nx + b.vy * ny;
          const add = Math.max(0, this.cfg.bumperKick - vn);
          b.vx += nx * add; b.vy += ny * add;
          this.events.push({ type: 'bumper', id: c.id, speed });
        }
        return;
      }
      if (speed > this.cfg.wallSoundSpeed) this.events.push({ type: 'post', id: c.id, speed });
    }

    // A moving enemy: like a post, but it moves, so the ball picks up its speed too.
    hitMover(b, m) {
      const dx = b.x - m.x, dy = b.y - m.y;
      const min = b.r + m.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = dx / d, ny = dy / d;
      b.x = m.x + nx * min; b.y = m.y + ny * min;
      const speed = this.bounce(b, nx, ny, m.e !== undefined ? m.e : this.cfg.postBounce, m.vx || 0, m.vy || 0);
      if (m.kick) {
        const vn = b.vx * nx + b.vy * ny;
        if (vn < m.kick) { b.vx += nx * (m.kick - vn); b.vy += ny * (m.kick - vn); }
      }
      if (this.time - (m.lastHit || -9) > 0.08) { m.lastHit = this.time; this.events.push({ type: 'mover', id: m.id, speed }); }
    }

    hitFlipper(b, f) {
      const c = closest(b.x, b.y, f.px, f.py, f.tipX, f.tipY);
      const fr = f.r0 + (f.r1 - f.r0) * c.t;          // the flipper tapers to its tip
      let dx = b.x - c.x, dy = b.y - c.y;
      const min = b.r + fr;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      const d = Math.sqrt(d2) || 1e-6;
      const nx = dx / d, ny = dy / d;
      // contact point on the flipper's surface, and how fast that point is moving
      const cx = c.x + nx * fr, cy = c.y + ny * fr;
      const svx = -f.omega * (cy - f.py);
      const svy = f.omega * (cx - f.px);
      b.x = c.x + nx * min;
      b.y = c.y + ny * min;
      // a flipper that isn't swinging is dead rubber: the ball barely bounces, so it can be caught
      const e = Math.abs(f.omega) < 0.5 && this.cfg.flipperRestBounce !== undefined ? this.cfg.flipperRestBounce : this.cfg.flipperBounce;
      const speed = this.bounce(b, nx, ny, e, svx, svy, this.cfg.flipperFriction);
      b.lastFlip = this.time;
      if (speed > this.cfg.flipperThumpSpeed && this.time - f.lastHitSound > 0.08) {
        f.lastHitSound = this.time;
        this.events.push({ type: 'flipperHit', id: f.id, speed });
      }
    }

    // The plunger face is a flat floor across the shooter lane that sinks as it's pulled.
    hitPlunger(b, p) {
      if (b.x < p.x0 || b.x > p.x1) return;
      const top = p.y + p.pull * p.maxPull;
      if (b.y + b.r <= top || b.y > top + 40) return;
      b.y = top - b.r;
      if (b.vy > 0) b.vy = 0;
      b.vx *= 0.9;
      b.onPlunger = true;
    }
  }

  return { World, closest };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Phys;
