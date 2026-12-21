// Physics and rules tests for Extreme Pinball Carnage (run with Node from the game folder):
//   node tools/test/rules-test.js
// Flipper feel, the plunger and the rail into the Chapel, drains, the outlane chutes and nudge
// saves, tilt, nothing passing through anything, and the Graveyard's connected zones: climbing and
// falling, jackpots, the bell rope, enemies, the boss, missions, ranks, souls and upgrades.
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
  const b = g.ball; b.heldBy = null; b.x = x; b.y = g.zones[zi].y0 + y; b.vx = vx; b.vy = vy;
  for (const sc of g.world.saucers) if (sc.ball === b) sc.ball = null;
  g.zone = zi; g.lastPos = null;
  return b;
}
const local = (g, b = g.ball) => b.y - g.zones[g.zone].y0;
function run(g, seconds, each) {
  for (let t = 0; t < seconds; t += FRAME) { const ev = g.update(FRAME); if (each && each(g, t, ev) === false) break; }
}
const flip = (g, zi, id) => g.world.flippers.find(f => f.id === zi + '/' + id);
// Is the ball inside the table's outer walls (and out of the shooter lane)?
function inside(g, b) {
  if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
  // the curved rail from the shooter lane into the Chapel counts as on the table
  const ch = T.zones[1].y0, rd = Math.hypot(b.x - 440, b.y - ch - 190);
  if (b.y < ch + 190 && rd > 60 && rd < 94) return true;
  if (b.x > 500 && b.x < 534 && b.y > ch + 150) return true;
  if (b.x < 10 + 3 + b.r - 1.5 || b.x > 500 - 2 - b.r + 1.5) return false;
  if (b.y < 270) { const d = Math.hypot(b.x - 255, b.y - 270); if (d > 245 - 3 - b.r + 1.5) return false; }
  // the Crypt's arch: on the playfield the ball stays under it (the gap at the top centre leads into the Chapel)
  const cy = b.y - T.zones[0].y0;
  if (!b.layer && cy > -20 && cy < 190 && Math.abs(b.x - 255) > 88 && ((b.x - 255) / 245) ** 2 + ((cy - 190) / 170) ** 2 > 1.02) return false;
  return b.y > 0 && b.y < T.drainY + 40;
}

console.log('Flippers');
{
  const g = fresh(); const f = flip(g, CRYPT, 'flipL');
  g.setFlipper('L', true);
  let t = 0;
  while (Math.abs(f.angle - f.up) > 1e-6 && t < 0.5) { g.world.run(1 / 480); t += 1 / 480; }
  check('a flipper turns 68 degrees in about 60 ms', t > 0.045 && t < 0.075, (t * 1000).toFixed(0) + ' ms');
  const left = g.world.flippers.filter(q => q.side === 'L');
  check('the left half raises every left flipper (3: one in each zone)', left.length === 3 && left.every(q => q.held));
  g.setFlipper('R', true);
  const right = g.world.flippers.filter(q => q.side === 'R');
  check('the right half raises every right flipper (5: one in the Crypt and the Tower, three in the Chapel)', right.length === 5 && right.every(q => q.held));
}
{
  // a ball down the left inlane can be flipped up a ramp (or the stairs, or round an orbit)
  const got = new Set();
  for (let delay = 0.6; delay <= 1.1; delay += 0.01) {
    const g = fresh(); for (const d of g.zones[CRYPT].drops) d.down = true; g.zones[CRYPT].resetAt = 1e9;
    at(g, CRYPT, 75, 600);
    let fired = false;
    run(g, 3, (gg, t, ev) => { if (!fired && t > delay) { gg.setFlipper('L', true); fired = true; } if (t > delay + 0.3) gg.setFlipper('L', false);
      for (const e of ev) { if (e.type === 'rampMade') got.add(e.id); if (e.type === 'zoneUp') got.add('stairs'); if (e.type === 'spinner' && e.id === 'spinGhoul') got.add('Ghoul Lane'); if (e.type === 'drop') got.add('Grave Lane'); } });
  }
  check('a ball down the inlane can be flipped up a ramp and a centre lane', got.size >= 2, [...got].join(', '));
}
{
  const g = fresh(); g.setFlipper('L', true); run(g, 0.1);
  at(g, CRYPT, 215, 700);
  run(g, 2.5);
  const ly = local(g);
  check('a held flipper catches and cradles the ball', g.ball.alive && ly > 700 && ly < 790 && Math.hypot(g.ball.vx, g.ball.vy) < 30);
}
{
  // the Coffin Ramp (the Bone Ramp came out in round 13): a good shot rides over the table and drops into the far inlane
  const mouth = (id) => { const g0 = T.zones[CRYPT].parts.find(p => p.id === id + 'In'); const [[ax, ay], [bx, by]] = g0.points; return { x: (ax + bx) / 2, y: (ay + by) / 2, d: g0.dir }; };
  for (const [id, out, name, sideX] of [['rampR', 'rampROut', 'Coffin Ramp', 75]]) {
    const m = mouth(id), l = Math.hypot(m.d[0], m.d[1]);
    const g = fresh(); at(g, CRYPT, m.x, m.y + 30, m.d[0] / l * 1500, m.d[1] / l * 1500);
    let made = false, overTop = false, where = null;
    run(g, 2.5, (gg, t, ev) => { if (gg.ball.layer && local(gg) < 200) overTop = true; if (ev.some(e => e.type === 'rampMade' && e.id === out)) { made = true; where = { x: gg.ball.x }; }
      if (made && local(gg) > 600) return false; });
    check(`a good shot up the ${name} rides over the table and drops into the ${sideX > 255 ? 'right' : 'left'} inlane`, made && overTop && Math.abs(where.x - sideX) < 15 && !g.ball.layer, made ? 'out at x ' + where.x.toFixed(0) : 'not made');
    const g2 = fresh(); at(g2, CRYPT, m.x, m.y + 30, m.d[0] / l * 600, m.d[1] / l * 600);
    let onRamp = false, made2 = false;
    run(g2, 2, (gg, t, ev) => { if (gg.ball.layer) onRamp = true; if (ev.some(e => e.type === 'rampMade')) made2 = true; });
    check(`...a weak one rolls back out of its mouth onto the playfield`, onRamp && !made2 && !g2.ball.layer && local(g2) > 450);
  }
}

console.log('Plunger, the rail and drains');
{
  let good = 0, n = 0;
  for (let p = 0.05; p <= 1.001; p += 0.05) {
    const g = fresh(); run(g, 0.3);
    g.setPull(p); run(g, 0.2); g.release(); n++;
    let inChapel = false, backInLane = false;
    run(g, 2.5, (gg) => {
      const b = gg.ball;
      if (gg.zone === CHAPEL && b.x < 480 && local(gg) > 200) inChapel = true;
      if (inChapel && b.x > 502) backInLane = true;
    });
    if (inChapel && !backInLane) good++;
  }
  check('every plunger pull, soft to full, sends the ball round the rail into the Chapel', good === n, good + ' of ' + n);
}
{
  // a ball thrown up into the mouth of the rail from below can't climb back into the shooter lane
  let snuck = 0;
  for (let x = 348; x <= 378; x += 6) {
    const g = fresh(); at(g, CHAPEL, x, 300, 0, -1600);
    run(g, 1.5, (gg) => { if (gg.ball.x > 502) { snuck++; return false; } });
  }
  check('the rail\'s one-way gate stops balls going back up into the shooter lane', snuck === 0, snuck + ' got in');
}
{
  const g = fresh(); at(g, CRYPT, 255, 600);
  let drained = false; run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'drain')) { drained = true; return false; } });
  check('a ball down the middle of the Crypt is lost', drained && g.state === 'lost');
}
{
  const g = fresh(); run(g, 0.3); g.setPull(1); run(g, 0.2); g.release(); run(g, 0.3);
  at(g, CRYPT, 255, 900, 0, 400);
  let saved = false; run(g, 1, (gg, t, ev) => { if (ev.some(e => e.type === 'ballSaved')) { saved = true; return false; } });
  check('a drain in the first seconds of a ball is saved: the ball goes back on the plunger', saved && g.ballWaiting() && g.state === 'play');
}

console.log('Outlane chutes, nudges and tilt');
// a ball dropped into a Crypt outlane; nudge (toward the table) after `delay` seconds.
// Saved = it comes out of the chute into the inlane and reaches that side's flipper.
function chute(side, delay, holdFlipper = false, vy = 150) {
  const g = fresh(); g.ballSaveUntil = 0;
  at(g, CRYPT, side === 'L' ? 32 : 478, 515, 0, vy);
  let nudged = delay === null, chuteSeen = false, inlane = false, flipper = false;
  for (let t = 0; t < 3; t += FRAME) {
    if (!nudged && t >= delay) { g.nudge(side === 'L' ? 1 : -1); nudged = true; }
    if (holdFlipper) g.setFlipper(side, true);
    const ev = g.update(FRAME);
    const b = g.ball, ly = local(g), x = side === 'L' ? b.x : 510 - b.x;
    if (ly > 740 && x < 130) chuteSeen = true;
    if (x > 60 && x < 92 && ly > 590 && ly < 720) inlane = true;
    if (inlane && x > 150 && x < 240 && ly > 730 && ly < 800) { flipper = true; break; }
    if (ev.some(e => e.type === 'drain')) break;
  }
  return { saved: inlane && flipper, chuteSeen, g };
}
for (const side of ['L', 'R']) {
  const r = chute(side, null);
  check(`a ball down the ${side === 'L' ? 'left' : 'right'} outlane rolls down its chute and drains if nobody nudges`, !r.saved && r.chuteSeen);
  let win = 0, late = 0;
  for (let d = 0; d <= 0.8; d += 0.025) { const ok = chute(side, d).saved; if (ok) win++; else if (d > 0.5) late++; }
  check(`a nudge at the right moment bounces it out of the ${side === 'L' ? 'left' : 'right'} chute, down the inlane onto its flipper; too late doesn't`, win >= 4 && late >= 8, (win * 25) + ' ms of 800 ms work');
}
{
  // with the flipper held up, a saved ball rolls onto the dead rubber and stays on the table for a moment
  const r = chute('L', 0.3, true);
  check('a saved ball reaches the held flipper', r.saved);
}
{
  // balls rolling down the inlanes never drop into a chute
  let leaks = 0, n = 0;
  for (const side of ['L', 'R']) for (let x0 = 62; x0 <= 86; x0 += 8) for (let vy = 0; vy <= 900; vy += 300) for (let vx = -300; vx <= 300; vx += 300) {
    const g = fresh(); at(g, CRYPT, side === 'L' ? x0 : 510 - x0, 600, side === 'L' ? vx : -vx, vy); n++;
    run(g, 1.5, (gg) => {
      const b = gg.ball, ly = local(gg);
      const inChute = side === 'L' ? (b.x < 50 && ly > 600) || (ly > 760 && b.x < 128 && ly < 820) : (b.x > 460 && ly > 600) || (ly > 760 && b.x > 382 && ly < 820);
      if (inChute) { leaks++; return false; }
      if (gg.state !== 'play') return false;
    });
  }
  check('balls rolling down the inlanes never drop into a chute', leaks === 0, n + ' balls, ' + leaks + ' leaked');
}
{
  const g = fresh(); at(g, CRYPT, 255, 300, 0, 0);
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
  at(g, CRYPT, 255, 900, 0, 400);
  run(g, 1);
  check('a tilted ball is lost even inside ball save', g.state === 'lost');
  run(g, 2.5); if (g.state === 'shop') g.leaveShop();
  check('the next ball starts untilted', !g.tilted && g.tiltDanger() === 0);
}
{
  const g = fresh(); at(g, CRYPT, 255, 300);
  for (let k = 0; k < 2; k++) { g.nudge(1); run(g, 0.4); }
  run(g, CFG.tiltWindow + 0.5, (gg) => { at(gg, CRYPT, 255, 300); });
  const ev = g.nudge(1);
  check('nudges are forgotten after 10 seconds', !ev.some(e => e.type === 'tiltWarning') && g.tiltDanger() === 1);
}

console.log('One connected table');
{
  const g = fresh(); at(g, CHAPEL, 255, 860, 0, 300);
  let down = false; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneDown' && e.to === CRYPT)) down = true; });
  check('a ball past the Chapel\'s flippers falls into the Crypt, still in play', down && g.state === 'play' && g.ball.alive && g.ballNum === 1);
}
{
  const g = fresh(); at(g, TOWER, 255, 860, 0, 300);
  let down = false; run(g, 1.5, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneDown' && e.to === CHAPEL)) down = true; });
  check('a ball past the Tower\'s flippers falls into the Chapel', down && g.zone === CHAPEL);
}
{
  // the right orbit: a hard shot goes round under the arch and comes back down the left lane into play
  { const g = fresh(); at(g, CRYPT, 340, 560, 862, -1693);
    let across = false, back = false;
    run(g, 2.5, (gg) => { const ly = local(gg); if (gg.zone === CRYPT && ly < 60) across = true; if (across && ly > 450 && gg.ball.x > 60 && gg.ball.x < 450) back = true; });
    check('a hard shot up the right orbit goes round under the arch and back down the left lane into play', across && back); }
  // the left lane only lets balls out now: a shot up it bounces off its one-way gate and stays in the Crypt
  { const g = fresh(); at(g, CRYPT, 230, 640, -1196, -1476);
    let up = false, top = 999; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneUp')) up = true; if (gg.zone === CRYPT && gg.ball.x < 60) top = Math.min(top, local(gg)); });
    check('a shot up the Crypt\'s left lane bounces off its one-way gate (the lane only lets the orbit back out)', !up && top > 280, 'highest y in the lane ' + top.toFixed(0)); }
  // the Chapel Stairs go up the middle: up the Ghoul Lane, through the Bone Cannon and over into the Chapel
  { const g = fresh(); at(g, CRYPT, 227, 520, 0, -1700);
    let fired = false, chapel = false, ly2 = 0, top = 999;
    run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'cannonIn')) fired = true; if (gg.zone === CHAPEL && !gg.ball.layer) { chapel = true; ly2 = ly2 || local(gg); top = Math.min(top, local(gg)); } });
    check('a shot up the Ghoul Lane climbs the Chapel Stairs through the Bone Cannon into the middle of the Chapel', fired && chapel && g.zone === CHAPEL && top > 100, 'off the stairs at Chapel y ' + ly2.toFixed(0) + ', up to y ' + top.toFixed(0)); }
  // the middle: the Ghoul Lane spins its gate; the Grave Lane is blocked by its zombies until they're down
  { const g = fresh(); at(g, CRYPT, 227, 520, 0, -1700);
    let spins = 0; run(g, 1, (gg, t, ev) => { for (const e of ev) if (e.type === 'spinner' && e.id === 'spinGhoul') spins += e.spins; });
    check('a shot up the Ghoul Lane spins its gate', spins > 1, spins + ' spins');
    const g2 = fresh(); at(g2, CRYPT, 283, 520, 0, -1700);
    let top = 999; run(g2, 0.6, (gg) => { top = Math.min(top, local(gg)); });
    check('the first zombie stops a shot up the Grave Lane', top > 400 && g2.zones[CRYPT].drops.filter(d => d.down).length === 1, 'highest y ' + top.toFixed(0)); }
  const g3 = fresh(); at(g3, CHAPEL, 255, 860, 0, 300);
  let fell = false; run(g3, 2, (gg) => { if (gg.zone === CRYPT && local(gg) > 60) { fell = true; return false; } });
  check('a ball dropping out of the Chapel falls through the gap in the Crypt\'s arch', fell);
}
{
  // a climb scores once, not every time the ball wobbles over the line
  const g = fresh(); let pts = 0;
  for (let k = 0; k < 3; k++) {
    at(g, CRYPT, 255, 40); g.zone = CRYPT;
    at(g, CHAPEL, 32, 900, 0, -100); g.zone = CRYPT;
    for (const e of g.update(FRAME)) if (e.type === 'zoneUp') pts += e.points;
  }
  check('climbing into a zone scores, but not again within a few seconds', pts === CFG.points.zoneUp, pts + ' points');
}
{
  // the Crypt jackpot: knock down all three zombies
  const g = fresh(); const z = g.zones[CRYPT];
  let jack = false;
  for (const sg of z.drops) {
    at(g, CRYPT, (sg.ax + sg.bx) / 2, (sg.ay + sg.by) / 2 - z.y0 + 40, 0, -900);
    run(g, 0.2, (gg, t, ev) => { if (ev.some(e => e.type === 'bankCleared')) jack = true; });
  }
  check('knocking down all 3 zombie targets pays the zombie jackpot', jack, z.drops.filter(d => d.down).length + ' down');
  run(g, CFG.bankResetTime + 0.3, (gg) => { at(gg, CRYPT, 300, 650); });
  check('...and the zombies stand back up', z.drops.every(d => !d.down));
}
{
  // the Chapel: close the three eyes, the bell rope lights, the rope throws the ball up into the Tower
  const g = fresh(); const z = g.zones[CHAPEL];
  for (const c of z.eyes) { at(g, CHAPEL, c.x, c.y - z.y0 + 60, 0, -800); run(g, 0.2); }
  check('hitting the three eyes closes them and lights the bell rope', z.eyes.every(c => c.closed) && z.ropeLit && !z.rope.off);
  at(g, CHAPEL, z.rope.x, z.rope.y - z.y0 + 90, 0, -1200);   // the rope is in the left lane now: shoot up the lane
  let rope = false, tower = false, top = 1e9, reopened = false;
  run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'ropeIn')) rope = true; if (ev.some(e => e.type === 'zoneUp' && e.to === TOWER)) tower = true; if (ev.some(e => e.type === 'reset' && e.zone === CHAPEL)) reopened = true; top = Math.min(top, gg.ball.y); });
  check('the lit bell rope catches the ball and throws it up into the Bell Tower', rope && tower, 'reached Tower y ' + top.toFixed(0));
  check('...then the rope goes dark and the eyes open again', !z.ropeLit && z.rope.off && reopened);
  const g2 = fresh(); const z2 = g2.zones[CHAPEL];
  at(g2, CHAPEL, z2.rope.x, z2.rope.y - z2.y0 + 90, 0, -1200);
  let caught = false; run(g2, 1, (gg, t, ev) => { if (ev.some(e => e.type === 'ropeIn')) caught = true; });
  check('the unlit bell rope lets a ball up the left lane go on past it', !caught);
}
{
  // the STORM THE TOWER mission counts a climb into the Tower
  const g = fresh(); const out = [];
  g.mission = { def: CFG.missions.find(m => m.id === 'climb'), index: 4, got: 0, left: 60 };
  at(g, TOWER, 32, 900, 0, -300); g.zone = CHAPEL;
  out.push(...g.update(FRAME));
  check('getting the ball up to the Bell Tower completes STORM THE TOWER', out.some(e => e.type === 'missionComplete'));
}

{
  // the Bell Tower's orbit: up one side, round the top, out the other side and back into play
  let loops = 0, back = 0;
  for (const side of ['L', 'R']) for (const vy of [-1400, -1600, -1900]) {
    const g = fresh(); at(g, TOWER, side === 'L' ? 32 : 478, 520, 0, vy);
    let orbit = false;
    run(g, 2.5, (gg, t, ev) => { if (ev.some(e => e.type === 'orbit')) orbit = true; });
    if (orbit) loops++;
    if (orbit && g.zone === TOWER || (orbit && g.ball.x > 60 && g.ball.x < 450)) back++;
  }
  check('a hard shot up either side of the Bell Tower goes all the way round its orbit', loops === 6, loops + ' of 6');
  check('...and the orbit lets the ball back out into play instead of trapping it', back === 6, back + ' of 6');
  const g = fresh(); at(g, TOWER, 32, 520, 0, -1600);
  run(g, 2.5);
  check('one orbit lights R, I and P: the multiplier goes up', g.multiplier === 2);
}
{
  // the Bone Cannon: a scoop on the Chapel Stairs (up the middle) fires a slow ball on up into the Chapel
  let ok = 0;
  for (const vy of [-450, -600, -750]) {
    const g = fresh(); const b = at(g, CRYPT, 229, 292, 0, vy); b.layer = 3;
    let fired = false, inChapel = false;
    run(g, 2.5, (gg, t, ev) => { if (ev.some(e => e.type === 'cannonIn')) fired = true; if (gg.zone === CHAPEL) inChapel = true; });
    if (fired && inChapel) ok++;
  }
  check('a slow ball on the stairs drops into the Bone Cannon and is fired up into the Chapel', ok === 3, ok + ' of 3');
  const g3 = fresh(); const b3 = at(g3, CRYPT, 241, 150, 0, 300); b3.layer = 3;
  let caught = false; run(g3, 1, (gg, t, ev) => { if (ev.some(e => e.type === 'cannonIn')) caught = true; if (local(gg) > 330) return false; });
  check('a ball rolling back down the stairs over the Bone Cannon rolls on past it', !caught);
}
{
  const g = fresh(); const n = g.zones.map(z => g.world.circles.filter(c => c.kind === 'bumper' && c.zone === z.i).length);
  check('bumpers, wall bumpers included: 5 in the Crypt, 8 in the Chapel, 6 in the Bell Tower', n.join(',') === '5,8,6', n.join(', '));
  const kick = g.world.circles.filter(c => c.kicker);
  check('every zone has a rubber bumper set into a wall', [0, 1, 2].every(zi => kick.some(c => c.zone === zi)), kick.length + ' wall bumpers');
}
{
  // a wall bumper kicks a ball back off the wall
  const g = fresh(); const kc = g.world.circles.find(c => c.id === '0/kickOL'); at(g, CRYPT, kc.x + 40, kc.y - g.zones[CRYPT].y0, -300, 0);
  let hit = false, vx = 0; run(g, 0.4, (gg, t, ev) => { if (!hit && ev.some(e => e.type === 'bumper' && e.id === 'kickOL')) { hit = true; vx = gg.ball.vx; } });
  check('the Crypt\'s left wall bumper kicks the ball back toward the middle', hit && vx > 300, 'kicked at ' + Math.round(vx));
}
{
  // spinning gates: in the cannon lane, at the top of the Chapel, in the Tower orbit
  const spins = {};
  const g1 = fresh(); at(g1, CHAPEL, 35, 20, 0, 300);
  run(g1, 1, (gg, t, ev) => { for (const e of ev) if (e.type === 'spinner') spins[e.id] = (spins[e.id] || 0) + e.spins; });
  check('balls spin the gate in the Chapel\'s left lane', spins.spinLaneL > 0, JSON.stringify(spins));
  // unlit, the Chapel's left lane doesn't go up to the Tower: its roof turns the ball over the top and back into the Chapel
  { const g = fresh(); at(g, CHAPEL, 30, 350, 0, -1800);
    let up = false, top = false, over = false; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneUp')) up = true; if (gg.zone === CHAPEL && local(gg) < 80) top = true; if (top && gg.ball.x > 200 && local(gg) > 150) over = true; });
    check('with the bell rope dark, a shot up the Chapel\'s left lane goes over the top and comes back down into the Chapel', top && over && !up && g.zone === CHAPEL); }
  const g2 = fresh(); at(g2, TOWER, 478, 520, 0, -1600);
  let spun = 0, pts = 0; run(g2, 2, (gg, t, ev) => { for (const e of ev) if (e.type === 'spinner') { spun += e.spins; pts += e.points; } });
  check('an orbit shot spins the Bell Tower\'s gate and scores for every spin', spun > 2 && pts === spun * CFG.points.spin, spun + ' spins, ' + pts + ' points');
}
{
  // G-R-A-V-E: roll over all five at the top of the Crypt
  const g = fresh(); const out = [];
  for (const r of T.zones[CRYPT].parts.filter(p => p.type === 'rollover')) { at(g, CRYPT, r.x, r.y + 12, 0, -150); for (let i = 0; i < 15; i++) out.push(...g.update(FRAME)); }
  const done = out.find(e => e.type === 'setComplete');
  check('rolling over G, R, A, V and E pays the GRAVE bonus and souls', !!done && done.points > 0 && done.souls > 0 && g.souls >= CFG.souls.setComplete);
  const g2 = fresh(); for (const r of T.zones[CRYPT].parts.filter(p => p.type === 'rollover').slice(0, 2)) { at(g2, CRYPT, r.x, r.y + 12, 0, -150); run(g2, 0.25); }
  at(g2, CRYPT, 255, 900, 0, 500); g2.ballSaveUntil = 0; run(g2, 2.5); if (g2.state === 'shop') g2.leaveShop();
  check('lit GRAVE letters carry over to the next ball', Object.keys(g2.rolls.grave || {}).length === 2);
}
{
  // the TILT button bumps the ball toward the middle of the table
  const g = fresh(); at(g, CRYPT, 32, 600, 0, 300);
  const e1 = g.bump();
  const g2 = fresh(); at(g2, CRYPT, 478, 600, 0, 300);
  const e2 = g2.bump();
  check('the TILT button bumps a ball on the left to the right, and on the right to the left', e1[0] && e1[0].dir === 1 && e2[0] && e2[0].dir === -1);
  let saved = 0;
  for (const side of ['L', 'R']) {
    const g3 = fresh(); g3.ballSaveUntil = 0; at(g3, CRYPT, side === 'L' ? 32 : 478, 515, 0, 150);
    let pressed = false;
    let reached = false;
    run(g3, 3, (gg, t) => { if (!pressed && t >= 0.3) { gg.bump(); pressed = true; } const b = gg.ball, x = side === 'L' ? b.x : 510 - b.x, ly = local(gg); if (x > 150 && x < 240 && ly > 730 && ly < 800) { reached = true; return false; } if (gg.state !== 'play') return false; });
    if (reached) saved++;
  }
  check('pressing TILT at the right moment saves a ball from either chute', saved === 2, saved + ' of 2');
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
  // the enemies are where the layout puts them on the tall table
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
  // between balls: the shop, upgrades and their effects
  const g = fresh(); g.souls = 40;
  at(g, CRYPT, 255, 900, 0, 500); g.ballSaveUntil = 0;
  run(g, 2.5);
  check('losing a ball (with balls left) opens the upgrade shop', g.state === 'shop' && g.shop.offers.length === 3);
  const before = g.cfg.flipperBounce;
  g.shop.offers[0] = CFG.upgrades.find(u => u.id === 'flippers');
  check('buying an upgrade spends souls and serves the next ball', g.buy(0) && g.souls === 30 && g.state === 'play' && g.ballNum === 2 && g.ballWaiting());
  check('Bone Flippers make the flippers hit harder', g.cfg.flipperBounce > before);
  at(g, CRYPT, 255, 900, 0, 500); g.ballSaveUntil = 0; run(g, 2.5);
  g.shop.offers[0] = CFG.upgrades.find(u => u.id === 'kickback');
  g.buy(0); run(g, 0.3);
  at(g, CRYPT, 32, 640, 0, 300); g.ballSaveUntil = 0;
  let fired = false; run(g, 0.5, (gg, t, ev) => { if (ev.some(e => e.type === 'kickbackFired')) fired = true; });
  check('the Kickback upgrade saves a ball from the left outlane', fired && g.ball.alive && local(g) < 700);
  at(g, CRYPT, 255, 900, 0, 500); g.ballSaveUntil = 0; run(g, 2.5);
  check('losing the last ball ends the game', g.state === 'over');
}
{
  // a newGame resets upgrades
  const g = fresh(); g.cfg.flipperBounce += 1; g.mods.kickback = true; g.newGame();
  check('a new game starts without upgrades', g.cfg.flipperBounce === CFG.flipperBounce && !g.mods.kickback && g.souls === 0);
}

console.log('Nothing passes through anything');
for (let zi = 0; zi < 3; zi++) {
  let escapes = 0, shots = 0;
  for (let x = 40; x <= 480; x += 40) for (let y = 40; y <= 920; y += 80) for (let a = 0; a < 360; a += 45) {
    const g = fresh(false); const b = at(g, zi, x, y);
    if (!inside(g, b)) continue;
    // skip starting spots inside a solid part
    if (g.world.circles.some(c => Math.hypot(c.x - b.x, c.y - b.y) < c.r + b.r)) continue;
    if (g.world.segs.some(s => { const c = Phys.closest(b.x, b.y, s.ax, s.ay, s.bx, s.by); return Math.hypot(c.x - b.x, c.y - b.y) < s.r + b.r; })) continue;
    if (zi === CHAPEL && b.x > 370 && y < 310) continue;                     // inside the rail
    if (zi === CHAPEL && (b.x < 60 || b.x > 450) && y >= 440) continue;     // the Chapel's closed-off outlanes
    if (zi === CHAPEL && y > 690 && (b.x < 150 || b.x > 360)) continue;     // under the Chapel's inlane guides
    if (zi === CHAPEL && y > 795 && (b.x < 150 + (y - 801) * 0.24 + 16 || b.x > 361 - (y - 801) * 0.24 - 16)) continue;   // outside the drain funnel
    if (zi === CRYPT && y > 700 && (b.x < 150 || b.x > 360)) continue;      // under the chutes
    if (zi === CRYPT && (b.x < 60 || b.x > 450) && y > 330 && y < 460) continue;   // under the orbit deflectors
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
  for (const [zi, id] of [[CRYPT, 'flipL'], [CRYPT, 'flipR'], [CHAPEL, 'flipUR'], [TOWER, 'flipR']]) for (let i = 0; i < 30; i++) {
    const g = fresh(); const f = flip(g, zi, id);
    const tt0 = 0.15 + 0.8 * (i / 30);
    g.ball.x = f.px + (f.tipX - f.px) * tt0; g.ball.y = f.py - 150; g.ball.vx = 0; g.ball.vy = CFG.maxSpeed; g.zone = zi;
    g.setFlipper(f.side, i % 2 === 0);
    shots++;
    let crossed = false;
    run(g, 0.25, (gg) => {
      const tt = (gg.ball.x - f.px) / (f.tipX - f.px);
      if (tt > 0.05 && tt < 0.95 && gg.ball.y > f.py + (f.tipY - f.py) * tt + 2 && gg.ball.y < f.py + 60) crossed = true;
    });
    if (crossed) through++;
  }
  check('full-speed balls never pass through a flipper', through === 0, shots + ' shots');
}
{
  // robot games: the ball always stays on the table, games end, nothing gets stuck for long
  let bad = 0, shoves = 0, games = 0, score = 0, towers = 0, ropes = 0, ramps = 0;
  for (let k = 0; k < 20; k++) {
    const g = new Game(T); games++;
    let pullT = 0;
    for (let t = 0; t < 400 && g.state !== 'over'; t += FRAME) {
      if (g.state === 'shop') { if (!g.buy(k % 3)) g.leaveShop(); continue; }
      if (g.ballWaiting()) { pullT += FRAME; g.setPull(Math.min(1, pullT)); if (pullT > 0.3 + (k % 5) * 0.15) { g.release(); pullT = 0; } }
      const b = g.ball;
      if (b && b.alive && g.state === 'play') {
        const ly = local(g);
        g.setFlipper('L', ly > 700 && ly < 840 && b.x < 255 && b.vy > 30);
        g.setFlipper('R', ((ly > 700 && ly < 840 && b.x > 255 && b.x < 470) || (g.zone === CHAPEL && b.x > 300 && b.x < 390 && ly > 200 && ly < 270)) && b.vy > 30);
      }
      const ev = g.update(FRAME);
      for (const e of ev) { if (e.type === 'shove') shoves++; if (e.type === 'zoneUp' && e.to === TOWER) towers++; if (e.type === 'ropeIn') ropes++; if (e.type === 'rampMade') ramps++; }
      const bb = g.ball;
      if (bb && bb.alive && g.state === 'play' && !g.ballWaiting() && bb.x < 500 && !inside(g, bb)) { bad++; console.log('    off the table in zone', g.zone, bb.x.toFixed(1), bb.y.toFixed(1)); break; }
    }
    score += g.score;
  }
  check('20 robot games: the ball always stays on the table', bad === 0, 'average score ' + Math.round(score / games) + ', ' + towers + ' trips to the Tower, ' + ropes + ' bell ropes, ' + ramps + ' ramps, ' + shoves + ' stuck-ball shoves');
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
