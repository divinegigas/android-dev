// Physics and rules tests for Extreme Pinball Carnage (run with Node from the game folder):
//   node tools/test/rules-test.js
// The table is built on the owner's three painted panels (Dec 21): flipper feel, the plunger and the
// arch into the Chapel, drains, outlane nudge saves, tilt, nothing passing through anything, and the
// connected zones: the stairs, the Bone Cannon, the bell rope, the Tower orbit, jackpots, enemies,
// the boss, missions, ranks, souls and upgrades.
'use strict';
const path = require('path');
const www = path.join(__dirname, '..', '..', 'www');
global.Phys = require(path.join(www, 'physics.js'));
const TABLES = require(path.join(www, 'table-graveyard.js'));
const { CFG, Game } = require(path.join(www, 'game.js'));
const T = TABLES.graveyard;

let fails = 0, passes = 0;
function check(name, ok, info = '') {
  if (ok) { passes++; console.log('  ok   ' + name + (info ? '  (' + info + ')' : '')); }
  else { fails++; console.log('  FAIL ' + name + (info ? '  (' + info + ')' : '')); }
}
const FRAME = 1 / 60;
const CRYPT = 0, CHAPEL = 1, TOWER = 2;
// a game in play; `quiet` sends every enemy away so physics checks aren't knocked about
function fresh(quiet = true) {
  const g = new Game(T); g.state = 'play';
  if (quiet) for (const z of g.zones) for (const en of z.enemies) { en.alive = false; en.respawnAt = Infinity; }
  return g;
}
// put the ball at (x, y) in zone zi's own coordinates
function at(g, zi, x, y, vx = 0, vy = 0) {
  const b = g.ball; b.heldBy = null; b.x = x; b.y = g.zones[zi].y0 + y; b.vx = vx; b.vy = vy; b.layer = 0;
  for (const sc of g.world.saucers) if (sc.ball === b) sc.ball = null;
  g.zone = zi; g.lastPos = null;
  return b;
}
const local = (g, b = g.ball) => b.y - g.zones[g.zone].y0;
function run(g, seconds, each) {
  for (let t = 0; t < seconds; t += FRAME) { const ev = g.update(FRAME); if (each && each(g, t, ev) === false) break; }
}
const flip = (g, zi, id) => g.world.flippers.find(f => f.id === zi + '/' + id);
const zoneOf = (y) => y >= 1920 ? CRYPT : y >= 960 ? CHAPEL : TOWER;

// Is the ball on the table? Outside the outer walls, or in one of the painted areas off the playfield
// (dirt corners, the slime pool, the bone pit, the blood pools, the sky round the Tower's arch), it isn't.
function inPoly(x, y, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
const arcPts = (cx, cy, R, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); } return o; };
const OFF = {
  [CRYPT]: [[[75, 0], [240, 0], [240, 30], [80, 212], [75, 212]], [[303, 0], [466, 0], [466, 200], [303, 30]],
    [[22, 776], [218, 900], [218, 960], [22, 960]], [[270, 900], [466, 776], [466, 960], [270, 960]]],
  [CHAPEL]: [[[75, 0], [240, 0], [240, 28], [80, 200], [75, 200]], [[303, 0], [303, 12], [338, 48], [338, 183], ...arcPts(425, 215, 96, 200, 360, 16), [540, 215], [540, 0]],
    [[80, 756], [217, 895], [240, 960], [75, 960]], [[273, 893], [466, 776], [466, 960], [303, 960]]],
  [TOWER]: [[[78, 806], [219, 897], [240, 960], [73, 960]], [[272, 897], [465, 770], [465, 960], [303, 960]], [[470, 525], [540, 525], [540, 960], [470, 960]]],
};
function inside(g, b) {
  if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
  if (b.y < 0 || b.y > T.drainY + 40) return false;
  if (b.x < 22 + 3 + b.r - 2 || b.x > 521 - 6 - b.r + 2) return false;
  if (b.layer) return true;
  const zi = zoneOf(b.y), y = b.y - [1920, 960, 0][zi];
  if (OFF[zi].some(P => inPoly(b.x, y, P))) return false;
  if (zi === TOWER && y < 285) {
    const d = Math.hypot(b.x - 269.5, y - 285);
    if (d > 246 - b.r + 2) return false;                             // out under the sky
    if (d > 192.5 - b.r + 2.5 && d < 202.5 + b.r - 2.5) return false;   // inside the inner arch
  }
  return true;
}

console.log('Flippers');
{
  const g = fresh(); const f = flip(g, CRYPT, 'flipL');
  g.setFlipper('L', true);
  let t = 0;
  while (Math.abs(f.angle - f.up) > 1e-6 && t < 0.5) { g.world.run(1 / 480); t += 1 / 480; }
  check('a flipper turns 68 degrees in about 60 ms', t > 0.045 && t < 0.075, (t * 1000).toFixed(0) + ' ms');
  const left = g.world.flippers.filter(q => q.side === 'L');
  check('the left half raises every left flipper (5: one in each zone, plus the extra ones on the Chapel\'s and the Tower\'s left walls)', left.length === 5 && left.every(q => q.held));
  g.setFlipper('R', true);
  const right = g.world.flippers.filter(q => q.side === 'R');
  check('the right half raises every right flipper (4: one in each zone, plus the extra one on the Crypt\'s right wall)', right.length === 4 && right.every(q => q.held));
}
{
  const g = fresh(); g.setFlipper('L', true); run(g, 0.1);
  at(g, CRYPT, 205, 700);
  run(g, 2.5);
  const ly = local(g);
  check('a held flipper catches and cradles the ball', g.ball.alive && ly > 700 && ly < 800 && Math.hypot(g.ball.vx, g.ball.vy) < 30);
}
{
  // balls rolling down every inlane and outlane roll off the end of the lane guides: nothing sits still by a flipper
  let still = 0, n = 0;
  const lanes = { [CRYPT]: [84, 44, 405, 445], [CHAPEL]: [135, 97, 405, 445], [TOWER]: [96, 135, 405, 445] };
  for (const zi of [CRYPT, CHAPEL, TOWER]) for (const x of lanes[zi]) {
    const g = fresh(); at(g, zi, x, 600); n++;
    run(g, 3, (gg) => gg.state === 'play');
    if (g.state === 'play' && g.stillTime > 1) still++;
  }
  check('balls down every inlane and outlane roll on past the flippers (no resting spots)', still === 0, n + ' lanes, ' + still + ' stuck');
}

{
  // the extra flipper on each level: a ball rolling onto it can be flipped at that zone's target
  const want = [[CRYPT, 'flipUR', 'cannonIn', 'the Bone Cannon'], [CHAPEL, 'flipUL', 'eye', 'the eyes'], [TOWER, 'flipUL', 'enemyHit', 'the Bell Lich']];
  for (const [zi, id, type, name] of want) {
    let hits = 0, n = 0;
    for (let i = 0; i < 30; i++) {
      const g = fresh(); if (zi === TOWER) { const l = g.zones[TOWER].enemies.find(e => e.kind === 'boss'); l.alive = true; l.respawnAt = 0; }
      const f = flip(g, zi, id); const t = 0.1 + 0.85 * i / 29;
      const a = f.angle + (f.side === 'L' ? -Math.PI / 2 : Math.PI / 2), rr = f.r0 + (f.r1 - f.r0) * t + 13.5;
      at(g, zi, 0, 0); g.ball.x = f.px + (f.tipX - f.px) * t + Math.cos(a) * rr; g.ball.y = f.py + (f.tipY - f.py) * t + Math.sin(a) * rr;
      g.setFlipper(f.side, true); n++;
      let got = false; run(g, 2.5, (gg, tt, ev) => { if (ev.some(e => e.type === type && (type !== 'enemyHit' || e.kind === 'boss'))) got = true; if (tt > 0.3) gg.setFlipper(f.side, false); });
      if (got) hits++;
    }
    check(`${T.zones[zi].name}'s extra flipper can shoot ${name}`, hits >= 3, hits + ' of ' + n + ' shots');
  }
}

console.log('Plunger, the arch and drains');
{
  let good = 0, n = 0;
  for (let p = 0.05; p <= 1.001; p += 0.05) {
    const g = fresh(); run(g, 0.3);
    g.setPull(p); run(g, 0.2); g.release(); n++;
    let inChapel = false, backInLane = false;
    run(g, 2.5, (gg) => {
      const b = gg.ball;
      if (gg.zone === CHAPEL && b.x < 465 && local(gg) > 215) inChapel = true;
      if (inChapel && b.x > 475) backInLane = true;
    });
    if (inChapel && !backInLane) good++;
  }
  check('every plunger pull, soft to full, sends the ball up the shooter lane and over the arch into the Chapel', good === n, good + ' of ' + n);
}
{
  // a ball thrown up into the arch from the top lanes can't fall back down the shooter lane
  let snuck = 0;
  for (let x = 360; x <= 450; x += 15) {
    const g = fresh(); at(g, CHAPEL, x, 330, 150, -1400);
    run(g, 2, (gg) => { if (gg.ball.x > 475 && local(gg) > 240) { snuck++; return false; } });
  }
  check('the gate at the top of the shooter lane stops balls going back down it', snuck === 0, snuck + ' got in');
}
{
  const g = fresh(); at(g, CRYPT, 244, 600);
  let drained = false; run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'drain')) { drained = true; return false; } });
  check('a ball down the middle of the Crypt is lost', drained && g.state === 'lost');
}
{
  const g = fresh(); run(g, 0.3); g.setPull(1); run(g, 0.2); g.release(); run(g, 0.3);
  at(g, CRYPT, 244, 900, 0, 400);
  let saved = false; run(g, 1, (gg, t, ev) => { if (ev.some(e => e.type === 'ballSaved')) { saved = true; return false; } });
  check('a drain in the first seconds of a ball is saved: the ball goes back on the plunger', saved && g.ballWaiting() && g.state === 'play');
}

console.log('Outlanes, nudges and tilt');
// a ball dropped into a Crypt outlane; nudge (toward the table) after `delay` seconds.
// Saved = it hops over the outlane rail into the inlane and reaches that side's flipper.
function outlane(side, delay, bump = false) {
  const g = fresh(); g.ballSaveUntil = 0;
  at(g, CRYPT, side === 'L' ? 43 : 445, 560, 0, 150);
  let nudged = delay === null, inlane = false, flipper = false, slope = false;
  for (let t = 0; t < 3; t += FRAME) {
    if (!nudged && t >= delay) { if (bump) g.bump(); else g.nudge(side === 'L' ? 1 : -1); nudged = true; }
    const ev = g.update(FRAME);
    const b = g.ball, ly = local(g), x = side === 'L' ? b.x : 490 - b.x;
    if (ly > 740 && x < 120) slope = true;
    if (x > 66 && x < 102 && ly > 600 && ly < 740) inlane = true;
    if (inlane && x > 140 && x < 240 && ly > 760 && ly < 840) { flipper = true; break; }
    if (ev.some(e => e.type === 'drain')) break;
  }
  return { saved: inlane && flipper, slope };
}
for (const side of ['L', 'R']) {
  const r = outlane(side, null);
  check(`a ball down the ${side === 'L' ? 'left' : 'right'} outlane rolls down the slope and drains if nobody nudges`, !r.saved && r.slope);
  let win = 0, late = 0;
  for (let d = 0; d <= 0.8; d += 0.025) { const ok = outlane(side, d).saved; if (ok) win++; else if (d > 0.5) late++; }
  check(`a nudge at the right moment bounces it over the ${side === 'L' ? 'left' : 'right'} outlane rail onto its flipper; too late doesn't`, win >= 4 && late >= 8, (win * 25) + ' ms of 800 ms work');
}
check('pressing TILT at the right moment saves a ball from either outlane', outlane('L', 0.25, true).saved && outlane('R', 0.25, true).saved);
{
  // balls rolling down the inlanes never drop into an outlane
  let leaks = 0, n = 0;
  for (const side of ['L', 'R']) for (let x0 = 72; x0 <= 96; x0 += 8) for (let vy = 0; vy <= 900; vy += 300) for (let vx = -300; vx <= 300; vx += 300) {
    const g = fresh(); at(g, CRYPT, side === 'L' ? x0 : 490 - x0, 600, side === 'L' ? vx : -vx, vy); n++;
    run(g, 1.5, (gg) => {
      const b = gg.ball, x = side === 'L' ? b.x : 490 - b.x, ly = local(gg);
      if (x < 58 && ly > 600 && ly < 780) { leaks++; return false; }
      if (gg.state !== 'play') return false;
    });
  }
  check('balls rolling down the inlanes never drop into an outlane', leaks === 0, n + ' balls, ' + leaks + ' leaked');
}
{
  const g = fresh(); at(g, CRYPT, 244, 300, 0, 0);
  const vx = g.ball.vx, ev1 = g.nudge(1);
  check('a nudge bumps the ball sideways and up the table', ev1.some(e => e.type === 'nudge') && g.ball.vx > vx + 300 && g.ball.vy < -300);
  check('a second nudge straight away does nothing', g.nudge(1).length === 0);
  run(g, 0.4); g.nudge(-1); run(g, 0.4);
  const ev3 = g.nudge(0);
  check('the third nudge inside 10 seconds gives the tilt warning', ev3.some(e => e.type === 'tiltWarning') && !g.tilted);
  run(g, 0.4); g.ball.y = Math.min(g.ball.y, g.zones[CRYPT].y0 + 600);
  const ev4 = g.nudge(1);
  check('the fourth tilts the table: flippers dead, no points', ev4.some(e => e.type === 'tilt') && g.tilted && !g.setFlipper('L', true) && g.world.flippers.every(f => !f.held) && g.add(1000) === 0);
  g.ballSaveUntil = g.clock + 10;
  at(g, CRYPT, 244, 900, 0, 400);
  run(g, 1);
  check('a tilted ball is lost even inside ball save', g.state === 'lost');
  run(g, 2.5); if (g.state === 'shop') g.leaveShop();
  check('the next ball starts untilted', !g.tilted && g.tiltDanger() === 0);
}
{
  const g = fresh(); at(g, CRYPT, 244, 300);
  for (let k = 0; k < 2; k++) { g.nudge(1); run(g, 0.4); }
  run(g, CFG.tiltWindow + 0.5, (gg) => { at(gg, CRYPT, 244, 300); });
  const ev = g.nudge(1);
  check('nudges are forgotten after 10 seconds', !ev.some(e => e.type === 'tiltWarning') && g.tiltDanger() === 1);
}
{
  const g = fresh(); at(g, CRYPT, 43, 600, 0, 300);
  const e1 = g.bump();
  const g2 = fresh(); at(g2, CRYPT, 445, 600, 0, 300);
  const e2 = g2.bump();
  check('the TILT button bumps a ball on the left to the right, and on the right to the left', e1[0] && e1[0].dir === 1 && e2[0] && e2[0].dir === -1);
}

console.log('One connected table');
{
  const g = fresh(); at(g, CHAPEL, 260, 700, 0, 200);
  let down = false; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneDown' && e.to === CRYPT)) down = true; });
  check('a ball past the Chapel\'s flippers drains down the middle into the Crypt, still in play', down && g.state === 'play' && g.ball.alive && g.ballNum === 1);
}
{
  const g = fresh(); at(g, TOWER, 250, 780, 0, 300);
  let down = false; run(g, 1.5, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneDown' && e.to === CHAPEL)) down = true; });
  check('a ball past the Tower\'s flippers drains down the middle into the Chapel', down);
}
for (const [zi, name, to] of [[CRYPT, 'Chapel Stairs', CHAPEL], [CHAPEL, 'Tower Stairs', TOWER]]) {
  // a shot up the middle channel: onto the stairs, into the cannon, fired up through the next zone's drain past its flippers
  let ok = 0, n = 0, tops = [];
  for (const vy of [-1450, -1700, -2000]) for (const x of [255, 285]) {
    const g = fresh(); at(g, zi, x, 330, 0, vy); n++;
    let fired = false, made = false, top = 1e9, overFlippers = false;
    run(g, 3, (gg, t, ev) => {
      for (const e of ev) { if (e.type === 'cannonIn' && e.id === 'stairsCannon') fired = true; if (e.type === 'rampMade') made = true; }
      if (zoneOf(gg.ball.y) === to) { const ly = gg.ball.y - gg.zones[to].y0; top = Math.min(top, ly); if (made && ly < 700) overFlippers = true; }
    });
    if (fired && made && overFlippers && !g.ball.layer) ok++;
    tops.push(Math.round(top));
  }
  check(`a shot up the middle of ${T.zones[zi].name} climbs the ${name} and comes out above the next zone's flippers`, ok === n, ok + ' of ' + n + ', up to y ' + tops.join('/'));
  const g = fresh(); at(g, zi, 270, 330, 0, -700);
  let fired = false; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'cannonIn')) fired = true; });
  check(`...a weak one doesn't reach the stairs and stays in ${T.zones[zi].name}`, !fired && g.zone === zi && !g.ball.layer);
}
{
  // the Bone Cannon up the Crypt's left lane fires the ball up into the Chapel, out through the gap in its lane wall
  const g = fresh(); at(g, CRYPT, 90, 330, -300, -1300);
  let fired = false, gap = false;
  run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'cannonIn' && e.id === 'boneCannon')) fired = true; if (gg.zone === CHAPEL && gg.ball.x > 95 && local(gg) < 330) gap = true; });
  check('a shot up the Crypt\'s left lane drops into the Bone Cannon and is fired out into the Chapel', fired && gap && g.zone === CHAPEL);
}
{
  // a ball falling back down the left lane is caught by the Bone Cannon and fired back up
  const g = fresh(); at(g, CHAPEL, 47, 500, 0, 300);
  let fired = false, back = false;
  run(g, 4, (gg, t, ev) => { if (ev.some(e => e.type === 'cannonIn')) fired = true; if (fired && gg.zone === CHAPEL && gg.ball.x > 95) back = true; });
  check('a ball dropping down the left lane is fired back up into the Chapel by the Bone Cannon', fired && back);
}
{
  // a ball dropping down the Tower's left lane is turned out over the dirt and drains into the Chapel
  const g = fresh(); at(g, TOWER, 45, 600, 0, 100);
  let down = false; run(g, 2.5, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneDown' && e.to === CHAPEL)) down = true; });
  check('a ball falling back down the Tower\'s left lane drops into the Chapel down the middle', down && g.ball.x > 200);
}
{
  // a climb scores once, not every time the ball wobbles over the line
  const g = fresh(); let pts = 0;
  for (let k = 0; k < 3; k++) {
    at(g, CRYPT, 47, 40); g.zone = CRYPT;
    at(g, CHAPEL, 47, 900, 0, -100); g.zone = CRYPT;
    for (const e of g.update(FRAME)) if (e.type === 'zoneUp') pts += e.points;
  }
  check('climbing into a zone scores, but not again within a few seconds', pts === CFG.points.zoneUp, pts + ' points');
}

console.log('Targets, jackpots, the bell rope and the orbit');
{
  // the Crypt jackpot: knock down all three zombies on the right wall
  const g = fresh(); const z = g.zones[CRYPT];
  let jack = false;
  for (const sg of z.drops) {
    at(g, CRYPT, sg.ax - 60, (sg.ay + sg.by) / 2 - z.y0, 900, 0);
    run(g, 0.2, (gg, t, ev) => { if (ev.some(e => e.type === 'bankCleared')) jack = true; });
  }
  check('knocking down all 3 zombie targets pays the zombie jackpot', jack, z.drops.filter(d => d.down).length + ' down');
  run(g, CFG.bankResetTime + 0.3, (gg) => { at(gg, CRYPT, 300, 650); });
  check('...and the zombies stand back up', z.drops.every(d => !d.down));
}
{
  // the Chapel: close the three eyes, the bell rope lights, a shot into the gap in the left lane rings it
  const g = fresh(); const z = g.zones[CHAPEL];
  for (const c of z.eyes) { at(g, CHAPEL, c.x + 70, c.y - z.y0, -800, 0); run(g, 0.2); }
  check('hitting the three eyes closes them and lights the bell rope', z.eyes.every(c => c.closed) && z.ropeLit && !z.rope.off);
  at(g, CHAPEL, 130, 240, -900, -150);
  let rope = false, tower = false, orbit = false, reopened = false;
  run(g, 4, (gg, t, ev) => { for (const e of ev) { if (e.type === 'ropeIn') rope = true; if (e.type === 'zoneUp' && e.to === TOWER) tower = true; if (e.type === 'orbit') orbit = true; if (e.type === 'reset' && e.zone === CHAPEL) reopened = true; } });
  check('the lit bell rope catches a shot into the gap and throws it up the lane, round the Tower\'s orbit', rope && tower && orbit);
  check('...then the rope goes dark and the eyes open again', !z.ropeLit && z.rope.off && reopened);
  check('...and the orbit lights R, I and P: the multiplier goes up', g.multiplier === 2);
  const g2 = fresh(); at(g2, CRYPT, 90, 330, -300, -1300);
  const z2 = g2.zones[CHAPEL]; z2.ropeLit = true; z2.rope.off = false;
  let rope2 = false; run(g2, 4, (gg, t, ev) => { if (ev.some(e => e.type === 'ropeIn')) rope2 = true; });
  check('the lit bell rope also catches a ball fired up the lane by the Bone Cannon', rope2);
  const g3 = fresh(); at(g3, CHAPEL, 130, 240, -900, -150);
  let up = false; run(g3, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'ropeIn' || (e.type === 'zoneUp' && e.to === TOWER))) up = true; });
  check('the dark bell rope sends nobody up to the Tower', !up);
}
{
  // the Tower's orbit only runs one way: a shot up into the right side of the orbit bounces back
  const g = fresh(); at(g, TOWER, 480, 470, 0, -1400);
  let orbit = false, high = 1e9; run(g, 1.5, (gg, t, ev) => { if (ev.some(e => e.type === 'orbit' || e.type === 'lane')) orbit = true; high = Math.min(high, local(gg)); });
  check('the orbit\'s one-way gate turns back a shot up the right side', !orbit && high > 400, 'highest y ' + high.toFixed(0));
  const g2 = fresh(); at(g2, TOWER, 492, 420, 0, 400);
  run(g2, 2);
  check('...and a ball coming down the orbit passes it back into play', inside(g2, g2.ball) && g2.ball.x < 465);
}
{
  // the top lanes of each zone: H-E-X in the Chapel, G-R-A-V-E in the Crypt
  for (const [zi, group] of [[CHAPEL, 'hex'], [CRYPT, 'grave']]) {
    const g = fresh(); const out = [];
    for (const r of T.zones[zi].parts.filter(p => p.type === 'rollover')) { at(g, zi, r.x, r.y + 12, 0, -150); for (let i = 0; i < 15; i++) out.push(...g.update(FRAME)); }
    const done = out.find(e => e.type === 'setComplete' && e.group === group);
    check(`rolling over every ${group.toUpperCase()} letter pays its bonus and souls`, !!done && done.points > 0 && done.souls > 0);
  }
  const g2 = fresh(); for (const r of T.zones[CRYPT].parts.filter(p => p.type === 'rollover').slice(0, 2)) { at(g2, CRYPT, r.x, r.y + 12, 0, -150); run(g2, 0.25); }
  at(g2, CRYPT, 244, 900, 0, 500); g2.ballSaveUntil = 0; run(g2, 2.5); if (g2.state === 'shop') g2.leaveShop();
  check('lit GRAVE letters carry over to the next ball', Object.keys(g2.rolls.grave || {}).length === 2);
}
{
  const g = fresh(); const n = g.zones.map(z => g.world.circles.filter(c => c.kind === 'bumper' && c.zone === z.i).length);
  check('bumpers, wall bumpers included: 7 in each zone', n.join(',') === '7,7,7', n.join(', '));
  const kick = g.world.circles.filter(c => c.kicker);
  check('every zone has rubber bumpers set into its walls', [0, 1, 2].every(zi => kick.some(c => c.zone === zi)), kick.length + ' wall bumpers');
  const kc = g.world.circles.find(c => c.id === '0/kickL'); at(g, CRYPT, kc.x + 40, kc.y - g.zones[CRYPT].y0, -300, 0);
  let hit = false, vx = 0; run(g, 0.4, (gg, t, ev) => { if (!hit && ev.some(e => e.type === 'bumper' && e.id === 'kickL')) { hit = true; vx = gg.ball.vx; } });
  check('the Crypt\'s left wall bumper kicks the ball back toward the middle', hit && vx > 300, 'kicked at ' + Math.round(vx));
}
{
  // spinning gates: the Bone Cannon lane, the gap in the Chapel's lane, the Tower orbit
  const spins = {};
  const add = (gg, t, ev) => { for (const e of ev) if (e.type === 'spinner') spins[e.id] = (spins[e.id] || 0) + e.spins; };
  const g1 = fresh(); at(g1, CRYPT, 90, 330, -300, -1300); run(g1, 3, add);
  check('a Bone Cannon shot spins the gates in the Crypt\'s lane and in the Chapel\'s lane gap', spins.spinBone > 0 && spins.spinLane > 0, JSON.stringify(spins));
  const g2 = fresh(); at(g2, TOWER, 492, 250, 0, 300);
  let spun = 0, pts = 0; run(g2, 1, (gg, t, ev) => { for (const e of ev) if (e.type === 'spinner') { spun += e.spins; pts += e.points; } });
  check('a ball down the Tower orbit spins its gate and scores for every spin', spun > 0 && pts === spun * CFG.points.spin, spun + ' spins, ' + pts + ' points');
}

console.log('Enemies, boss, missions, ranks, souls');
{
  const g = fresh(false); const bat = g.zones[CRYPT].enemies.find(e => e.kind === 'bat');
  run(g, 0.05);
  const souls = g.souls;
  g.ball.heldBy = null; g.ball.x = bat.x; g.ball.y = bat.y + 30; g.ball.vx = 0; g.ball.vy = -900; g.zone = CRYPT;
  let killed = false; run(g, 0.2, (gg, t, ev) => { if (ev.some(e => e.type === 'enemyKill' && e.kind === 'bat')) killed = true; });
  check('a hard hit kills a bat and pays a soul', killed && !bat.alive && g.souls > souls);
  run(g, CFG.enemies.bat.respawn + 1, (gg) => { at(gg, CRYPT, 300, 700); });
  check('the bat comes back after a few seconds', bat.alive);
}
{
  const g = fresh(false); const zom = g.zones[CRYPT].enemies.find(e => e.kind === 'zombie');
  g.mods.hexDamage = 1; zom.lastDmg = -9;
  g.hitEnemy(zom, 900, []); check('a walking zombie takes 2 hits', zom.alive && zom.hp === 1);
  g.clock += 1; g.hitEnemy(zom, 900, []); check('...and dies on the second', !zom.alive);
  const z2 = g.zones[CRYPT].enemies.find(e => e.kind === 'zombie' && e !== zom); g.clock += 1;
  g.hitEnemy(z2, 60, []); check('a soft touch doesn\'t hurt an enemy', z2.hp === z2.maxHp);
}
{
  const g = fresh(false); const lich = g.zones[TOWER].enemies.find(e => e.kind === 'boss');
  const out = [];
  let hits = 0;
  while (lich.alive && hits < 20) { g.clock += 1; g.hitEnemy(lich, 900, out); hits++; }
  check('the Bell Lich takes ' + CFG.enemies.boss.hp + ' hits to slay', hits === CFG.enemies.boss.hp, hits + ' hits');
  check('slaying the Lich pays big, raises the rank and makes it tougher next time',
    out.some(e => e.type === 'bossDefeated') && g.rank === 1 && lich.maxHp === CFG.enemies.boss.hp + CFG.enemies.boss.hpGrow);
}
{
  // the Tower Stairs throw the ball at the Bell Lich in front of the rose window
  let hit = 0;
  for (let k = 0; k < 6; k++) {
    const g = fresh(false); for (const en of g.zones[TOWER].enemies) if (en.kind !== 'boss') { en.alive = false; en.respawnAt = Infinity; }
    run(g, 0.3 + k * 0.35); at(g, CHAPEL, 270, 330, 0, -1700);
    run(g, 3, (gg, t, ev) => { if (ev.some(e => (e.type === 'enemyHit' || e.type === 'mover') && e.kind !== 'bat' && gg.zone === TOWER)) { hit++; return false; } });
  }
  check('the Tower Stairs usually throw the ball at the Bell Lich', hit >= 3, hit + ' of 6');
}
{
  const g = fresh(false); run(g, 0.1);
  const where = g.zones.every(z => z.enemies.every(en => en.y >= z.y0 && en.y < z.y0 + 960));
  check('every enemy moves inside its own zone', where);
}
{
  // missions: the Crypt hole starts one; finishing it in time pays; two raise the rank
  const g = fresh(); const hole = g.world.saucers.find(q => q.id === '0/cryptHole');
  const shoot = () => { at(g, CRYPT, hole.x, hole.y - g.zones[CRYPT].y0 - 30, 0, 100); run(g, 0.4); };
  shoot();
  check('the Crypt hole starts the first mission', g.mission && g.mission.def.id === 'potion');
  const out = [];
  for (let i = 0; i < 12; i++) g.count('bumper:0', out);
  check('12 cauldron hits complete BREW THE POTION', !g.mission && out.some(e => e.type === 'missionComplete') && g.missionsDone === 1);
  run(g, 2.5, (gg) => { at(gg, CRYPT, 300, 650); }); shoot();
  check('the next hole shot starts the next mission', g.mission && g.mission.def.id === 'bats');
  g.count('kill:bat', out); g.count('kill:bat', out); g.count('kill:bat', out);
  check('two missions raise the rank to ' + CFG.ranks[1], g.rank === 1 && out.some(e => e.type === 'rankUp'));
  run(g, 2.5, (gg) => { at(gg, CRYPT, 300, 650); }); shoot();
  const m = g.mission; let failed = false;
  run(g, m.def.time + 1, (gg, t, ev) => { if (ev.some(e => e.type === 'missionFailed')) failed = true; at(gg, CRYPT, 300, 700); });
  check('a mission not finished in time fails', failed && !g.mission);
}
{
  // the STORM THE TOWER mission counts a climb into the Tower
  const g = fresh(); const out = [];
  g.mission = { def: CFG.missions.find(m => m.id === 'climb'), index: 4, got: 0, left: 60 };
  at(g, TOWER, 47, 900, 0, -300); g.zone = CHAPEL;
  out.push(...g.update(FRAME));
  check('getting the ball up to the Bell Tower completes STORM THE TOWER', out.some(e => e.type === 'missionComplete'));
}
{
  // between balls: the shop, upgrades and their effects
  const g = fresh(); g.souls = 40;
  at(g, CRYPT, 244, 900, 0, 500); g.ballSaveUntil = 0;
  run(g, 2.5);
  check('losing a ball (with balls left) opens the upgrade shop', g.state === 'shop' && g.shop.offers.length === 3);
  const before = g.cfg.flipperBounce;
  g.shop.offers[0] = CFG.upgrades.find(u => u.id === 'flippers');
  check('buying an upgrade spends souls and serves the next ball', g.buy(0) && g.souls === 30 && g.state === 'play' && g.ballNum === 2 && g.ballWaiting());
  check('Bone Flippers make the flippers hit harder', g.cfg.flipperBounce > before);
  at(g, CRYPT, 244, 900, 0, 500); g.ballSaveUntil = 0; run(g, 2.5);
  g.shop.offers[0] = CFG.upgrades.find(u => u.id === 'kickback');
  g.buy(0); run(g, 0.3);
  at(g, CRYPT, 43, 640, 0, 300); g.ballSaveUntil = 0;
  let fired = false; run(g, 0.5, (gg, t, ev) => { if (ev.some(e => e.type === 'kickbackFired')) fired = true; });
  check('the Kickback upgrade saves a ball from the left outlane', fired && g.ball.alive && local(g) < 700);
  at(g, CRYPT, 244, 900, 0, 500); g.ballSaveUntil = 0; run(g, 2.5);
  check('losing the last ball ends the game', g.state === 'over');
}
{
  const g = fresh(); g.cfg.flipperBounce += 1; g.mods.kickback = true; g.newGame();
  check('a new game starts without upgrades', g.cfg.flipperBounce === CFG.flipperBounce && !g.mods.kickback && g.souls === 0);
}

console.log('Nothing passes through anything');
for (let zi = 0; zi < 3; zi++) {
  let escapes = 0, shots = 0;
  for (let x = 40; x <= 480; x += 40) for (let y = 40; y <= 920; y += 80) for (let a = 0; a < 360; a += 45) {
    const g = fresh(false); const b = at(g, zi, x, y);
    if (!inside(g, b) || x > 455) continue;
    // skip starting spots inside a solid part
    if (g.world.circles.some(c => Math.hypot(c.x - b.x, c.y - b.y) < c.r + b.r)) continue;
    if (g.world.segs.some(s => !s.layer && (() => { const c = Phys.closest(b.x, b.y, s.ax, s.ay, s.bx, s.by); return Math.hypot(c.x - b.x, c.y - b.y) < s.r + b.r; })())) continue;
    b.vx = Math.cos(a * Math.PI / 180) * CFG.maxSpeed; b.vy = Math.sin(a * Math.PI / 180) * CFG.maxSpeed;
    shots++;
    let ok = true;
    run(g, 0.8, (gg, t) => {
      const fl = Math.floor(t * 12) % 2 === 0;
      gg.setFlipper('L', fl); gg.setFlipper('R', !fl);
      if (!gg.ball.alive || gg.state !== 'play') return false;
      if (!inside(gg, gg.ball)) { ok = false; return false; }
    });
    if (!ok) { escapes++; if (escapes < 4) console.log('    escaped in zone', zi, 'from', x, y, 'angle', a, 'at', g.ball.x.toFixed(1), g.ball.y.toFixed(1)); }
  }
  check(`full-speed balls fired around ${T.zones[zi].name} stay on the table`, escapes === 0, shots + ' shots');
}
{
  let through = 0, shots = 0;
  for (const [zi, id] of [[CRYPT, 'flipL'], [CRYPT, 'flipR'], [CRYPT, 'flipUR'], [CHAPEL, 'flipL'], [CHAPEL, 'flipR'], [CHAPEL, 'flipUL'], [TOWER, 'flipL'], [TOWER, 'flipR'], [TOWER, 'flipUL']]) for (let i = 0; i < 20; i++) {
    const g = fresh(); const f = flip(g, zi, id);
    const tt0 = 0.15 + 0.8 * (i / 20);
    g.ball.x = f.px + (f.tipX - f.px) * tt0; g.ball.y = f.py - 150; g.ball.vx = 0; g.ball.vy = CFG.maxSpeed; g.zone = zi;
    g.setFlipper(f.side, i % 2 === 0);
    shots++;
    let crossed = false;
    run(g, 0.25, (gg) => {
      const tt = (gg.ball.x - f.px) / (f.tipX - f.px);
      if (!gg.ball.layer && tt > 0.05 && tt < 0.95 && gg.ball.y > f.py + (f.tipY - f.py) * tt + 2 && gg.ball.y < f.py + 60) crossed = true;
    });
    if (crossed) through++;
  }
  check('full-speed balls never pass through a flipper', through === 0, shots + ' shots');
}
{
  // robot games: the ball always stays on the table, games end, nothing gets stuck for long
  let bad = 0, shoves = 0, games = 0, score = 0, chapel = 0, towers = 0, how = {};
  for (let k = 0; k < 12; k++) {
    const g = new Game(T); games++;
    let pullT = 0;
    for (let t = 0; t < 300 && g.state !== 'over'; t += FRAME) {
      if (g.state === 'shop') { if (!g.buy(k % 3)) g.leaveShop(); continue; }
      if (g.ballWaiting()) { pullT += FRAME; g.setPull(Math.min(1, pullT)); if (pullT > 0.3 + (k % 5) * 0.15) { g.release(); pullT = 0; } }
      const b = g.ball;
      if (b && b.alive && g.state === 'play') {
        const zi = zoneOf(b.y);
        const near = (side) => g.world.flippers.some(f => f.zone === zi && f.side === side && Math.hypot(b.x - f.px, b.y - f.py) < f.len + 30 && b.vy > 30 && b.y < f.py + 30);
        g.setFlipper('L', near('L')); g.setFlipper('R', near('R'));
      }
      const ev = g.update(FRAME);
      for (const e of ev) {
        if (e.type === 'shove') shoves++;
        if (e.type === 'zoneUp') { if (e.to === TOWER) towers++; else chapel++; }
        if (['cannonIn', 'ropeIn'].includes(e.type)) how[e.id] = (how[e.id] || 0) + 1;
      }
      const bb = g.ball;
      if (bb && bb.alive && g.state === 'play' && !g.ballWaiting() && !inside(g, bb)) { bad++; console.log('    off the table at', bb.x.toFixed(1), bb.y.toFixed(1)); break; }
    }
    score += g.score;
  }
  check('12 robot games: the ball always stays on the table and never sits still for long', bad === 0 && shoves <= 2,
    'average score ' + Math.round(score / games) + ', ' + chapel + ' climbs into the Chapel (launches included), ' + towers + ' into the Tower, ' + JSON.stringify(how) + ', ' + shoves + ' stuck-ball shoves');
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
