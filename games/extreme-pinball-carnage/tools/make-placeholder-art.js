// Draws the placeholder art for a table into the five sprite sheets the game reads:
//   www/art/<table>/background.png, overlay.png, parts.png, toy.png, ui.png
// Run from the game folder (needs @napi-rs/canvas, which this cloud computer has):
//   NODE_PATH=/opt/node-tools/node_modules node tools/make-placeholder-art.js graveyard
// Final art replaces these files one by one with no code change (see www/art/sheets.js).
// Careful: running this again overwrites the sheets, final art included.
'use strict';
const fs = require('fs');
const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');

const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
const tableId = process.argv[2] || 'graveyard';
const TABLES = require(path.join(www, `table-${tableId}.js`));
const SHEETS = require(path.join(www, 'art', 'sheets.js'));
const table = TABLES[tableId];
const outDir = path.join(www, 'art', tableId);
fs.mkdirSync(outDir, { recursive: true });
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'Creepster.woff2'), 'Creepster');
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'Oswald.woff2'), 'Oswald');

const PI = Math.PI;
const C = {
  ooze: '#7dff3a', oozeDim: '#2f7a18', bone: '#efe6d0', boneDark: '#9c927c', lantern: '#ff8a1e',
  night2: '#2a1650', moon: '#e9f0ff', iron: '#2c2c36', stone: '#3b2d55', stone2: '#241935',
};
const parts = (type) => table.parts.filter(p => p.type === type);
const part = (id) => table.parts.find(p => p.id === id);
function rand(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }
function save(cv, name) { fs.writeFileSync(path.join(outDir, name), cv.toBuffer('image/png')); console.log('  wrote', path.join('www/art', tableId, name)); }
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function fieldPath(c) {
  const lw = part('leftWall'), arc = part('topArc'), rw = part('rightWall');
  c.beginPath();
  c.moveTo(lw.points[0][0], 960); c.lineTo(lw.points[1][0], lw.points[1][1]);
  c.arc(arc.cx, arc.cy, arc.radius, arc.a0 * PI / 180, arc.a1 * PI / 180);
  c.lineTo(rw.points[1][0], 960); c.closePath();
}
function tombstone(c, x, y, w, h, alpha, label = 'RIP') {
  c.save(); c.globalAlpha = alpha;
  c.fillStyle = C.stone;
  c.beginPath();
  c.moveTo(x - w / 2, y + h / 2); c.lineTo(x - w / 2, y - h / 2 + w / 2);
  c.arc(x, y - h / 2 + w / 2, w / 2, PI, 0);
  c.lineTo(x + w / 2, y + h / 2); c.closePath(); c.fill();
  c.strokeStyle = '#5c4b7d'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = '#1d1430';
  c.font = `${w * 0.32}px Oswald`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(label, x, y);
  c.restore();
}
function ironFence(c, x0, x1, y, h) {
  c.save();
  c.strokeStyle = '#06030c'; c.fillStyle = '#06030c'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.moveTo(x0, y - h * 0.7); c.lineTo(x1, y - h * 0.7); c.stroke();
  for (let x = x0; x <= x1; x += 11) {
    c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, y - h); c.stroke();
    c.beginPath(); c.moveTo(x - 3.5, y - h); c.lineTo(x, y - h - 8); c.lineTo(x + 3.5, y - h); c.closePath(); c.fill();
  }
  c.restore();
}
function deadTree(c, x, y, s, flip = 1) {
  c.save(); c.translate(x, y); c.scale(s * flip, s);
  c.strokeStyle = '#06030c'; c.lineCap = 'round';
  const br = (x0, y0, a, len, w, d) => {
    if (d === 0 || len < 4) return;
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    br(x1, y1, a - 0.45, len * 0.68, w * 0.65, d - 1);
    br(x1, y1, a + 0.38, len * 0.62, w * 0.6, d - 1);
  };
  br(0, 0, -PI / 2 - 0.05, 40, 7, 6);
  c.restore();
}
function bat(c, x, y, s, open = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath();
  c.moveTo(0, -3);
  c.quadraticCurveTo(-8, -10 * open, -20, -6 * open); c.lineTo(-16, -1); c.lineTo(-12, 2); c.lineTo(-7, 0); c.lineTo(-3, 4);
  c.lineTo(0, 2); c.lineTo(3, 4); c.lineTo(7, 0); c.lineTo(12, 2); c.lineTo(16, -1); c.lineTo(20, -6 * open);
  c.quadraticCurveTo(8, -10 * open, 0, -3);
  c.closePath(); c.fill();
  c.beginPath(); c.arc(0, -2, 3.2, 0, PI * 2); c.fill();
  c.restore();
}

// ------------------------------------------------------------------------------------
// background.png: the floor and everything that never moves or lights up
// ------------------------------------------------------------------------------------
function makeBackground() {
  const cv = createCanvas(1080, 1920), c = cv.getContext('2d');
  c.scale(2, 2);
  // the frame around the playfield: cemetery stone with a fence and dead trees in the corners
  const fg = c.createLinearGradient(0, 0, 540, 960);
  fg.addColorStop(0, '#1d1230'); fg.addColorStop(1, '#0a0612');
  c.fillStyle = fg; c.fillRect(0, 0, 540, 960);
  const r0 = rand(3);
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.02 + r0() * 0.03})`; c.fillRect(r0() * 540, r0() * 960, 2 + r0() * 6, 1 + r0() * 3); }
  c.fillStyle = 'rgba(140,170,255,0.08)'; c.beginPath(); c.arc(40, 40, 60, 0, PI * 2); c.fill();
  deadTree(c, 30, 150, 1.0); deadTree(c, 515, 140, 0.9, -1);
  ironFence(c, 0, 120, 120, 26); ironFence(c, 420, 540, 120, 26);
  c.fillStyle = '#06030c'; bat(c, 60, 50, 0.9); bat(c, 470, 60, 0.7); bat(c, 495, 35, 0.5);

  c.save();
  fieldPath(c); c.clip();
  const g = c.createLinearGradient(0, 0, 0, 960);
  g.addColorStop(0, '#2b1a5c'); g.addColorStop(0.35, C.night2); g.addColorStop(0.7, '#1a0f36'); g.addColorStop(1, '#0b0617');
  c.fillStyle = g; c.fillRect(0, 0, 540, 960);
  const r = rand(7);
  for (let i = 0; i < 110; i++) {
    c.globalAlpha = 0.25 + r() * 0.6; c.fillStyle = '#dfe6ff';
    const sz = r() * 1.6 + 0.4; c.fillRect(r() * 540, r() * 380, sz, sz);
  }
  c.globalAlpha = 1;
  // the moon, lit like everything else from the top left
  const mg = c.createRadialGradient(150, 105, 10, 150, 105, 110);
  mg.addColorStop(0, 'rgba(150,180,255,0.45)'); mg.addColorStop(1, 'rgba(150,180,255,0)');
  c.fillStyle = mg; c.fillRect(30, 0, 240, 230);
  c.fillStyle = C.moon; c.beginPath(); c.arc(150, 105, 36, 0, PI * 2); c.fill();
  c.fillStyle = 'rgba(160,175,215,0.45)';
  [[138, 95, 8], [160, 118, 6], [163, 92, 4], [140, 120, 4]].forEach(([x, y, rr]) => { c.beginPath(); c.arc(x, y, rr, 0, PI * 2); c.fill(); });
  c.fillStyle = '#0d0820'; bat(c, 182, 88, 0.8); bat(c, 120, 140, 0.55);
  // distant hill with a crooked chapel, behind the bumpers
  c.fillStyle = '#1b1038';
  c.beginPath(); c.moveTo(10, 215); c.quadraticCurveTo(140, 170, 270, 205); c.quadraticCurveTo(400, 240, 534, 190); c.lineTo(534, 260); c.lineTo(10, 260); c.closePath(); c.fill();
  c.fillStyle = '#140a2c'; c.fillRect(372, 160, 34, 50); c.beginPath(); c.moveTo(366, 162); c.lineTo(389, 128); c.lineTo(412, 162); c.closePath(); c.fill();
  c.fillRect(386, 112, 4, 18); c.fillRect(381, 118, 14, 3);
  c.fillStyle = 'rgba(255,170,60,0.55)'; c.fillRect(383, 176, 9, 12);
  // mist
  for (let i = 0; i < 11; i++) {
    const x = r() * 540, y = 420 + r() * 300, w = 120 + r() * 160;
    const m = c.createRadialGradient(x, y, 0, x, y, w);
    m.addColorStop(0, 'rgba(170,190,255,0.10)'); m.addColorStop(1, 'rgba(170,190,255,0)');
    c.fillStyle = m; c.fillRect(x - w, y - w, w * 2, w * 2);
  }
  // painted tombstones on the floor
  [[150, 478, 26, 34], [372, 520, 22, 30], [258, 548, 30, 38], [205, 628, 22, 28], [310, 632, 22, 28], [80, 590, 0, 0], [440, 300, 0, 0]]
    .forEach(([x, y, w, h]) => { if (w) tombstone(c, x, y, w, h, 0.55); });
  // RIP above the top lanes
  c.font = '26px Creepster'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const l of parts('lane')) { c.fillStyle = 'rgba(239,230,208,0.35)'; c.fillText(l.label || '', l.x, l.y + 30); }
  // table name
  c.save(); c.translate(255, 512); c.rotate(-0.05);
  c.font = '46px Creepster';
  c.shadowColor = C.ooze; c.shadowBlur = 16; c.fillStyle = 'rgba(125,255,58,0.55)';
  c.fillText('GRAVEYARD', 0, 0); c.restore();
  // ooze down the inlanes and outlanes
  c.lineCap = 'round'; c.lineJoin = 'round';
  [[[32, 560], [32, 860]], [[478, 560], [478, 860]], [[73, 600], [73, 700], [130, 742]], [[437, 600], [437, 700], [380, 742]]].forEach(pts => {
    c.strokeStyle = 'rgba(125,255,58,0.16)'; c.lineWidth = 22;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => c.lineTo(p[0], p[1])); c.stroke();
    c.strokeStyle = 'rgba(125,255,58,0.35)'; c.lineWidth = 3; c.setLineDash([6, 10]); c.stroke(); c.setLineDash([]);
  });
  // the zombie bank's mud patch and the saucer's crypt slab
  for (const b of parts('dropBank')) {
    const ys = b.targets.flat().map(p => p[1]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const mg2 = c.createLinearGradient(14, 0, 90, 0);
    mg2.addColorStop(0, 'rgba(60,40,20,0.9)'); mg2.addColorStop(1, 'rgba(60,40,20,0)');
    c.fillStyle = mg2; c.fillRect(13, y0 - 12, 80, y1 - y0 + 24);
    c.save(); c.translate(80, (y0 + y1) / 2); c.rotate(-PI / 2);
    c.font = '15px Oswald'; c.fillStyle = 'rgba(239,230,208,0.4)'; c.fillText('RAISE THE DEAD', 0, 0); c.restore();
  }
  for (const s of parts('saucer')) {
    c.fillStyle = 'rgba(80,70,100,0.7)'; roundRect(c, s.x - 30, s.y - 30, 60, 60, 8); c.fill();
    c.strokeStyle = 'rgba(239,230,208,0.25)'; c.lineWidth = 2; c.stroke();
    c.font = '11px Oswald'; c.fillStyle = 'rgba(239,230,208,0.55)'; c.fillText('CRYPT', s.x, s.y + 38);
  }
  for (const sp of parts('spinner')) {
    const [[ax, ay], [bx, by]] = sp.points;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(ax, ay - 10, bx - ax, 20);
  }
  // the open grave's dirt (the toy draws the grave and the arm on top)
  c.fillStyle = '#3a2614'; c.beginPath(); c.ellipse(255, 172, 56, 22, 0, 0, PI * 2); c.fill();
  // shooter lane
  const lane = table.shooterLane;
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(lane.x0, 150, lane.x1 - lane.x0, 810);
  c.fillStyle = 'rgba(255,138,30,0.35)';
  const mx = (lane.x0 + lane.x1) / 2 + 1;
  for (let y = 300; y < 860; y += 46) { c.beginPath(); c.moveTo(mx - 9, y + 12); c.lineTo(mx, y); c.lineTo(mx + 9, y + 12); c.lineTo(mx + 9, y + 18); c.lineTo(mx, y + 6); c.lineTo(mx - 9, y + 18); c.closePath(); c.fill(); }
  // apron below the flippers: thumb room
  const ag = c.createLinearGradient(0, 820, 0, 960);
  ag.addColorStop(0, 'rgba(5,2,10,0)'); ag.addColorStop(0.4, 'rgba(5,2,10,0.75)'); ag.addColorStop(1, 'rgba(5,2,10,0.95)');
  c.fillStyle = ag; c.fillRect(0, 820, 540, 140);
  c.font = '22px Creepster'; c.fillStyle = 'rgba(255,138,30,0.5)';
  c.fillText('EXTREME PINBALL CARNAGE', 255, 935);
  c.restore();

  // rim of the playfield
  c.lineWidth = 7; c.strokeStyle = '#0a0610'; fieldPath(c); c.stroke();
  c.lineWidth = 3; c.strokeStyle = C.boneDark; fieldPath(c); c.stroke();
  // rails, guides, lane dividers
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const p of table.parts) {
    if (p.type !== 'wall' || p.id === 'leftWall' || p.id === 'rightWall') continue;
    const line = () => { c.beginPath(); c.moveTo(p.points[0][0], p.points[0][1]); p.points.slice(1).forEach(q => c.lineTo(q[0], q[1])); };
    line(); c.strokeStyle = '#05030a'; c.lineWidth = p.r * 2 + 4; c.stroke();
    line(); c.strokeStyle = C.bone; c.lineWidth = p.r * 2; c.stroke();
    line(); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1; c.stroke();
  }
  // posts
  for (const p of parts('post')) {
    c.fillStyle = '#05030a'; c.beginPath(); c.arc(p.x + 1.5, p.y + 2, p.r + 1.5, 0, PI * 2); c.fill();
    const pg = c.createRadialGradient(p.x - p.r * 0.4, p.y - p.r * 0.4, 1, p.x, p.y, p.r);
    pg.addColorStop(0, '#fff8e6'); pg.addColorStop(1, C.boneDark);
    c.fillStyle = pg; c.beginPath(); c.arc(p.x, p.y, p.r, 0, PI * 2); c.fill();
    c.strokeStyle = C.oozeDim; c.lineWidth = 2; c.stroke();
  }
  // spinner brackets
  for (const sp of parts('spinner')) {
    for (const [x, y] of sp.points) { c.fillStyle = '#9aa0ad'; c.beginPath(); c.arc(x, y, 3.5, 0, PI * 2); c.fill(); }
    c.strokeStyle = '#9aa0ad'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sp.points[0][0], sp.points[0][1]); c.lineTo(sp.points[1][0], sp.points[1][1]); c.stroke();
  }
  save(cv, 'background.png');
}

// ------------------------------------------------------------------------------------
// overlay.png: drawn above the ball
// ------------------------------------------------------------------------------------
function makeOverlay() {
  const cv = createCanvas(1080, 1920), c = cv.getContext('2d');
  c.scale(2, 2);
  // the one-way gate's wire, and little lanterns on the lane dividers
  for (const p of parts('gate')) {
    c.strokeStyle = 'rgba(220,220,235,0.75)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(p.points[0][0], p.points[0][1]); c.lineTo(p.points[1][0], p.points[1][1]); c.stroke();
  }
  for (const p of table.parts.filter(q => q.id && q.id.startsWith('laneDiv'))) {
    const [x, y] = p.points[0];
    const lg = c.createRadialGradient(x, y - 2, 0, x, y - 2, 12);
    lg.addColorStop(0, 'rgba(255,170,60,0.8)'); lg.addColorStop(1, 'rgba(255,138,30,0)');
    c.fillStyle = lg; c.beginPath(); c.arc(x, y - 2, 12, 0, PI * 2); c.fill();
    c.fillStyle = '#2a1a10'; c.fillRect(x - 3, y - 6, 6, 8);
    c.fillStyle = '#ffd08a'; c.fillRect(x - 1.5, y - 4.5, 3, 4);
  }
  save(cv, 'overlay.png');
}

// ------------------------------------------------------------------------------------
// parts.png: 8 x 8 cells of 128 px
// ------------------------------------------------------------------------------------
function makeParts() {
  const cell = SHEETS.parts.cell;
  const cv = createCanvas(cell * 8, cell * 8), c = cv.getContext('2d');
  const where = {};
  SHEETS.parts.rows.forEach((row, ry) => row.forEach((name, cx) => { where[name] = [cx * cell, ry * cell]; }));
  // draw into a cell, in playfield units, with (0,0) at the cell's centre and `size` units across
  function inCell(name, size, fn) {
    const [x, y] = where[name];
    c.save(); c.beginPath(); c.rect(x, y, cell, cell); c.clip();
    c.translate(x + cell / 2, y + cell / 2); c.scale(cell / size, cell / size);
    fn(c); c.restore();
  }
  const D = SHEETS.draw;

  // flippers: drawn pointing right from the pivot (left ones) or left (right ones)
  const fl = part('flipL'), fd = D.flipper;
  const flipShape = (c2, dir, glow) => {
    const px = (dir > 0 ? fd.ax - 0.5 : 0.5 - fd.ax) * fd.w;
    const len = fd.len, r0 = fl.r0, r1 = fl.r1;
    const tx = px + dir * len;
    const phi = Math.acos((r0 - r1) / len);
    const a = dir > 0 ? 0 : PI;
    c2.beginPath();
    c2.arc(px, 0, r0, a + phi, a - phi + PI * 2);
    c2.arc(tx, 0, r1, a - phi, a + phi);
    c2.closePath();
    if (glow) { c2.save(); c2.shadowColor = C.lantern; c2.shadowBlur = 10; c2.fillStyle = 'rgba(255,138,30,0.4)'; c2.fill(); c2.restore(); }
    const g = c2.createLinearGradient(0, -14, 0, 14);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#cfc3a6');
    c2.fillStyle = g; c2.fill();
    c2.strokeStyle = glow ? '#ffb15a' : C.lantern; c2.lineWidth = 3; c2.stroke();
    // a bony knuckle pattern
    c2.strokeStyle = 'rgba(120,100,70,0.35)'; c2.lineWidth = 1.2;
    for (let i = 1; i < 5; i++) { const x = px + dir * len * i / 5; c2.beginPath(); c2.moveTo(x, -4); c2.lineTo(x, 4); c2.stroke(); }
    c2.fillStyle = '#3a2a1a'; c2.beginPath(); c2.arc(px, 0, 4, 0, PI * 2); c2.fill();
  };
  inCell('flipper_L_rest', fd.w, c2 => flipShape(c2, 1, false));
  inCell('flipper_L_up', fd.w, c2 => flipShape(c2, 1, true));
  inCell('flipper_R_rest', fd.w, c2 => flipShape(c2, -1, false));
  inCell('flipper_R_up', fd.w, c2 => flipShape(c2, -1, true));

  // slingshots: drawn around the centre of their triangle's box
  for (const sl of parts('sling')) {
    const side = sl.points[0][0] < 255 ? 'L' : 'R';
    const xs = sl.points.map(p => p[0]), ys = sl.points.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const pts = sl.points.map(([x, y]) => [x - cx, y - cy]);
    for (const hit of [false, true]) inCell(`sling_${side}_${hit ? 'hit' : 'idle'}`, D.sling.w, c2 => {
      c2.beginPath(); c2.moveTo(pts[0][0], pts[0][1]); c2.lineTo(pts[1][0], pts[1][1]); c2.lineTo(pts[2][0], pts[2][1]); c2.closePath();
      c2.fillStyle = C.stone2; c2.fill();
      c2.lineWidth = sl.r * 2; c2.lineJoin = 'round'; c2.strokeStyle = '#1a1226'; c2.stroke();
      // a little skull on the slingshot body
      const mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      c2.fillStyle = 'rgba(239,230,208,0.55)'; c2.beginPath(); c2.arc(mx, my - 2, 6, 0, PI * 2); c2.fill(); c2.fillRect(mx - 3.5, my + 2, 7, 5);
      c2.fillStyle = C.stone2; c2.beginPath(); c2.arc(mx - 2.3, my - 2, 1.6, 0, PI * 2); c2.arc(mx + 2.3, my - 2, 1.6, 0, PI * 2); c2.fill();
      const f0 = pts[sl.face[0]], f1 = pts[sl.face[1]];
      const other = pts[3 - sl.face[0] - sl.face[1]];
      let nx = -(f1[1] - f0[1]), ny = f1[0] - f0[0]; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      if ((other[0] - f0[0]) * nx + (other[1] - f0[1]) * ny > 0) { nx = -nx; ny = -ny; }
      const bow = hit ? 8 : 0, mx2 = (f0[0] + f1[0]) / 2, my2 = (f0[1] + f1[1]) / 2;
      c2.beginPath(); c2.moveTo(f0[0], f0[1]); c2.quadraticCurveTo(mx2 + nx * bow, my2 + ny * bow, f1[0], f1[1]);
      if (hit) { c2.strokeStyle = 'rgba(125,255,58,0.5)'; c2.lineWidth = sl.r * 2 + 10; c2.lineCap = 'round'; c2.stroke(); }
      c2.strokeStyle = hit ? '#eaffd8' : C.ooze; c2.lineWidth = sl.r * 2; c2.lineCap = 'round'; c2.stroke();
    });
  }

  // cauldron pop bumpers
  const cauldron = (c2, glow, flash, bubblePhase) => {
    const r = 28;
    if (glow > 0) {
      const gg = c2.createRadialGradient(0, 0, r * 0.6, 0, 0, 33);
      gg.addColorStop(0, `rgba(125,255,58,${0.6 * glow})`); gg.addColorStop(1, 'rgba(125,255,58,0)');
      c2.fillStyle = gg; c2.beginPath(); c2.arc(0, 0, 33, 0, PI * 2); c2.fill();
    }
    c2.fillStyle = 'rgba(0,0,0,0.55)'; c2.beginPath(); c2.arc(2.5, 3, r, 0, PI * 2); c2.fill();
    const pg = c2.createRadialGradient(-r * 0.4, -r * 0.5, 2, 0, 0, r);
    pg.addColorStop(0, '#6a6a78'); pg.addColorStop(0.6, C.iron); pg.addColorStop(1, '#0c0c12');
    c2.fillStyle = pg; c2.beginPath(); c2.arc(0, 0, r, 0, PI * 2); c2.fill();
    c2.strokeStyle = flash ? '#eaffd8' : '#8a8a99'; c2.lineWidth = 3; c2.beginPath(); c2.arc(0, 0, r - 2, 0, PI * 2); c2.stroke();
    const og = c2.createRadialGradient(0, 0, 1, 0, 0, r * 0.7);
    og.addColorStop(0, flash ? '#f4ffe8' : (glow > 0 ? '#d4ffb0' : '#b6ff7a')); og.addColorStop(1, flash || glow > 0 ? C.ooze : C.oozeDim);
    c2.fillStyle = og; c2.beginPath(); c2.arc(0, 0, r * 0.68, 0, PI * 2); c2.fill();
    c2.fillStyle = 'rgba(230,255,210,0.85)';
    const rb = rand(11 + bubblePhase);
    for (let i = 0; i < 6; i++) { c2.beginPath(); c2.arc((rb() - 0.5) * 26, (rb() - 0.5) * 26, 1.5 + rb() * 3 + bubblePhase, 0, PI * 2); c2.fill(); }
  };
  inCell('bumper_idle', D.bumper.w, c2 => cauldron(c2, 0, false, 0));
  inCell('bumper_lit', D.bumper.w, c2 => cauldron(c2, 0.7, false, 1));
  inCell('bumper_hit_1', D.bumper.w, c2 => cauldron(c2, 1, true, 2));
  inCell('bumper_hit_2', D.bumper.w, c2 => cauldron(c2, 0.8, true, 1));
  inCell('bumper_hit_3', D.bumper.w, c2 => cauldron(c2, 0.5, false, 0));

  // saucer: a hole into the crypt
  const hole = (c2, lit) => {
    if (lit) { const g = c2.createRadialGradient(0, 0, 10, 0, 0, 24); g.addColorStop(0, 'rgba(255,138,30,0.8)'); g.addColorStop(1, 'rgba(255,138,30,0)'); c2.fillStyle = g; c2.beginPath(); c2.arc(0, 0, 24, 0, PI * 2); c2.fill(); }
    c2.fillStyle = '#9c927c'; c2.beginPath(); c2.arc(0, 0, 18, 0, PI * 2); c2.fill();
    const g = c2.createRadialGradient(-3, -3, 1, 0, 0, 15); g.addColorStop(0, '#000'); g.addColorStop(1, '#2a1a3a');
    c2.fillStyle = g; c2.beginPath(); c2.arc(0, 0, 14, 0, PI * 2); c2.fill();
    c2.strokeStyle = lit ? '#ffd08a' : '#5c4b7d'; c2.lineWidth = 2; c2.beginPath(); c2.arc(0, 0, 18, 0, PI * 2); c2.stroke();
  };
  inCell('saucer', D.saucer.w, c2 => hole(c2, false));
  inCell('saucer_lit', D.saucer.w, c2 => hole(c2, true));

  // the bat spinner: 4 frames of a bat turning on its wire
  for (let i = 0; i < 4; i++) inCell('spinner_' + i, D.spinner.w, c2 => {
    const open = Math.cos(i * PI / 4);
    c2.fillStyle = '#1a1030'; c2.strokeStyle = '#b9a9d9'; c2.lineWidth = 0.8;
    c2.save(); c2.scale(1.5, 1.5 * Math.max(0.15, Math.abs(open))); bat(c2, 0, 2, 1, 1); c2.restore();
    c2.save(); c2.scale(1.5, 1.5 * Math.max(0.15, Math.abs(open))); c2.strokeStyle = 'rgba(185,169,217,0.8)'; c2.lineWidth = 0.6; c2.beginPath(); c2.moveTo(-20, -6); c2.lineTo(20, -6); c2.stroke(); c2.restore();
    c2.fillStyle = '#ff3a2a'; c2.beginPath(); c2.arc(-2, -1, 1.2, 0, PI * 2); c2.arc(2, -1, 1.2, 0, PI * 2); c2.fill();
  });

  // rollover lane lights: a skull insert
  const skull = (c2, on) => {
    if (on) { const g = c2.createRadialGradient(0, 0, 3, 0, 0, 15); g.addColorStop(0, 'rgba(125,255,58,0.9)'); g.addColorStop(1, 'rgba(125,255,58,0)'); c2.fillStyle = g; c2.beginPath(); c2.arc(0, 0, 15, 0, PI * 2); c2.fill(); }
    c2.fillStyle = on ? '#eaffd8' : 'rgba(239,230,208,0.28)';
    c2.beginPath(); c2.arc(0, -2, 7, 0, PI * 2); c2.fill(); c2.fillRect(-4, 3, 8, 5);
    c2.fillStyle = on ? '#1d5a0c' : '#1d1430';
    c2.beginPath(); c2.arc(-2.6, -2, 2, 0, PI * 2); c2.arc(2.6, -2, 2, 0, PI * 2); c2.fill();
  };
  inCell('lane_off', D.lane.w, c2 => skull(c2, false));
  inCell('lane_on', D.lane.w, c2 => skull(c2, true));

  // drop targets: five shambling zombies (and the mud they sink into)
  const shirts = ['#5a7a3a', '#7a3a3a', '#3a5a7a', '#7a6a3a', '#5a3a7a'];
  for (let i = 1; i <= 5; i++) {
    inCell(`drop_${i}_up`, D.drop.w, c2 => {
      c2.save(); c2.rotate(PI / 2 * 0); // standing, facing right toward the flippers' shots
      c2.fillStyle = 'rgba(0,0,0,0.45)'; c2.beginPath(); c2.ellipse(2, 16, 10, 3, 0, 0, PI * 2); c2.fill();
      c2.fillStyle = shirts[i - 1]; roundRect(c2, -7, -4, 14, 18, 4); c2.fill();                  // body
      c2.fillStyle = '#8fbf6a'; c2.beginPath(); c2.arc(0, -10, 7, 0, PI * 2); c2.fill();            // head
      c2.fillStyle = '#ff5a3a'; c2.beginPath(); c2.arc(2.5, -11, 1.4, 0, PI * 2); c2.arc(-2, -11, 1.1, 0, PI * 2); c2.fill();
      c2.strokeStyle = '#8fbf6a'; c2.lineWidth = 3.5; c2.lineCap = 'round';                       // arms out
      c2.beginPath(); c2.moveTo(4, -1); c2.lineTo(16, -3 + i % 2 * 2); c2.moveTo(4, 3); c2.lineTo(15, 2); c2.stroke();
      c2.fillStyle = '#2a1a10'; c2.fillRect(-6, 14, 5, 4); c2.fillRect(1, 14, 5, 4);
      c2.restore();
    });
    inCell(`drop_${i}_down`, D.drop.w, c2 => {
      c2.fillStyle = '#3a2614'; c2.beginPath(); c2.ellipse(0, 10, 12, 5, 0, 0, PI * 2); c2.fill();
      c2.strokeStyle = '#8fbf6a'; c2.lineWidth = 3; c2.lineCap = 'round';
      c2.beginPath(); c2.moveTo(2, 8); c2.lineTo(6, 0); c2.lineTo(9, -1); c2.stroke();
    });
  }

  // the ball and its glow
  inCell('ball', D.ball.w, c2 => {
    const g = c2.createRadialGradient(-4, -5, 1, 0, 0, 13);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#d5d9e3'); g.addColorStop(0.85, '#6b7080'); g.addColorStop(1, '#3a3d48');
    c2.fillStyle = g; c2.beginPath(); c2.arc(0, 0, 13, 0, PI * 2); c2.fill();
  });
  inCell('ball_glow', D.ball_glow.w, c2 => {
    const g = c2.createRadialGradient(0, 0, 10, 0, 0, 25); g.addColorStop(0, 'rgba(125,255,58,0.5)'); g.addColorStop(1, 'rgba(125,255,58,0)');
    c2.fillStyle = g; c2.beginPath(); c2.arc(0, 0, 25, 0, PI * 2); c2.fill();
  });

  // plunger (its top is the cell's top edge)
  const plunger = (c2, pulled) => {
    const h = D.plunger.h, w = D.plunger.w;
    c2.save(); c2.translate(0, -h / 2);
    c2.strokeStyle = '#9aa0ad'; c2.lineWidth = 2; c2.beginPath();
    const coils = pulled ? 9 : 7;
    for (let i = 0; i <= coils * 2; i++) c2.lineTo(i % 2 ? 9 : -9, 10 + (h - 12) * i / (coils * 2));
    c2.stroke();
    c2.fillStyle = '#5c6170'; c2.fillRect(-3, 0, 6, h);
    c2.fillStyle = pulled ? '#ffb15a' : C.lantern; c2.fillRect(-w / 2 + 3, 0, w - 6, 8);
    c2.fillStyle = 'rgba(255,255,255,0.5)'; c2.fillRect(-w / 2 + 3, 0, w - 6, 2);
    c2.restore();
  };
  inCell('plunger', D.plunger.h, c2 => plunger(c2, false));
  inCell('plunger_pulled', D.plunger.h, c2 => plunger(c2, true));

  // parts the Graveyard doesn't use yet: labelled placeholders, ready for later stages
  const label = (name, on, text) => inCell(name, 64, c2 => {
    c2.fillStyle = on ? 'rgba(125,255,58,0.85)' : 'rgba(239,230,208,0.25)';
    roundRect(c2, -24, -24, 48, 48, 8); c2.fill();
    c2.fillStyle = on ? '#10240a' : '#efe6d0'; c2.font = '9px Oswald'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    String(text).split('\n').forEach((t, i, a) => c2.fillText(t, 0, (i - (a.length - 1) / 2) * 11));
  });
  [['kickback_lit', true, 'KICK\nBACK'], ['standup_A_idle', false, 'STAND\nA'], ['standup_A_lit', true, 'STAND\nA'],
   ['standup_B_idle', false, 'STAND\nB'], ['standup_B_lit', true, 'STAND\nB'], ['standup_C_idle', false, 'STAND\nC'], ['standup_C_lit', true, 'STAND\nC'],
   ['lock_0', false, 'COFFIN\n0'], ['lock_1', true, 'COFFIN\n1'], ['lock_2', true, 'COFFIN\n2'], ['lock_3', true, 'COFFIN\n3'],
   ['ballsave_off', false, 'BALL\nSAVE'], ['ballsave_on', true, 'BALL\nSAVE'], ['arrow_off', false, 'ARROW'], ['arrow_on', true, 'ARROW'],
   ['star_off', false, 'STAR'], ['star_on', true, 'STAR'], ['x2_off', false, 'X2'], ['x2_on', true, 'X2'],
   ['extraball_off', false, 'EXTRA\nBALL'], ['extraball_on', true, 'EXTRA\nBALL']].forEach(a => label(...a));
  // extra_0..3: the witch on her broom (a moving target in a later mission); 4..7 spare
  for (let i = 0; i < 4; i++) inCell('extra_' + i, 64, c2 => {
    c2.save(); c2.translate(0, Math.sin(i * PI / 2) * 3);
    c2.strokeStyle = '#7a5a2a'; c2.lineWidth = 2.5; c2.beginPath(); c2.moveTo(-22, 6); c2.lineTo(18, 2); c2.stroke();
    c2.fillStyle = '#c89a4a'; c2.beginPath(); c2.moveTo(-22, 6); c2.lineTo(-30, 0 + i); c2.lineTo(-30, 12 - i); c2.closePath(); c2.fill();
    c2.fillStyle = '#1a0f2a'; c2.beginPath(); c2.moveTo(-6, 4); c2.lineTo(6, 3); c2.lineTo(2, -10); c2.closePath(); c2.fill();
    c2.fillStyle = '#8fbf6a'; c2.beginPath(); c2.arc(3, -12, 4, 0, PI * 2); c2.fill();
    c2.fillStyle = '#1a0f2a'; c2.beginPath(); c2.moveTo(-4, -14); c2.lineTo(10, -14); c2.lineTo(2, -28); c2.closePath(); c2.fill();
    c2.restore();
  });
  for (let i = 4; i < 8; i++) label('extra_' + i, false, 'SPARE\n' + i);
  save(cv, 'parts.png');
}

// ------------------------------------------------------------------------------------
// toy.png: the open grave, and a zombie arm bursting out of it (8 frames)
// ------------------------------------------------------------------------------------
function makeToy() {
  const cell = SHEETS.toy.cell, size = SHEETS.draw.toy.w;
  const cv = createCanvas(cell * 4, cell * 2), c = cv.getContext('2d');
  const rise = [0, 0.25, 0.55, 0.85, 1, 1, 0.9, 0.5];
  const wave = [0, 0, 0, 0.1, -0.25, 0.25, -0.15, 0];
  for (let f = 0; f < 8; f++) {
    const x = (f % 4) * cell, y = Math.floor(f / 4) * cell;
    c.save(); c.beginPath(); c.rect(x, y, cell, cell); c.clip();
    c.translate(x + cell / 2, y + cell / 2); c.scale(cell / size, cell / size);
    // headstone behind the grave
    tombstone(c, 0, -26, 34, 40, 1, f >= 3 ? 'BOO' : 'RIP');
    // the pit
    c.fillStyle = '#050208'; c.fillRect(-32, 0, 64, 24);
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 3; c.strokeRect(-32, 0, 64, 24);
    c.fillStyle = 'rgba(125,255,58,0.3)'; c.fillRect(-28, 17, 56, 5);
    // the arm
    if (rise[f] > 0) {
      c.save(); c.translate(0, 14); c.rotate(wave[f]);
      const h = 44 * rise[f];
      c.fillStyle = '#8fbf6a'; roundRect(c, -5, -h, 10, h, 4); c.fill();
      c.fillStyle = '#5a3a2a'; c.fillRect(-6, -h * 0.35, 12, h * 0.35);            // torn sleeve
      // hand with clawed fingers
      c.translate(0, -h);
      c.fillStyle = '#8fbf6a'; c.beginPath(); c.arc(0, -3, 7, 0, PI * 2); c.fill();
      c.strokeStyle = '#8fbf6a'; c.lineWidth = 3; c.lineCap = 'round';
      for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 2.5, -6); c.lineTo(k * 4, -14 - (k === 0 ? 3 : 0)); c.stroke(); }
      c.restore();
      // dirt flying
      c.fillStyle = '#6b4a2a';
      for (let k = 0; k < 6; k++) { const a = -PI / 2 + (k - 2.5) * 0.45; const d = 18 + rise[f] * 18; c.beginPath(); c.arc(Math.cos(a) * d, 8 + Math.sin(a) * d * 0.6, 2.2, 0, PI * 2); c.fill(); }
    }
    c.restore();
  }
  save(cv, 'toy.png');
}

// ------------------------------------------------------------------------------------
// ui.png: named rectangles
// ------------------------------------------------------------------------------------
function makeUI() {
  const cv = createCanvas(1024, 1024), c = cv.getContext('2d');
  const R = SHEETS.ui;
  const box = (name, fn) => { const [x, y, w, h] = R[name]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); fn(w, h); c.restore(); };
  box('logo', (w, h) => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '72px Creepster'; c.fillStyle = C.lantern; c.shadowColor = '#000'; c.shadowBlur = 12; c.fillText('EXTREME', w / 2, 90);
    c.font = '120px Creepster'; c.fillStyle = C.ooze; c.shadowColor = C.ooze; c.shadowBlur = 24; c.fillText('PINBALL', w / 2, 190);
    c.font = '96px Creepster'; c.fillStyle = '#ff3a2a'; c.shadowColor = '#000'; c.shadowBlur = 12; c.fillText('CARNAGE', w / 2, 300);
    // ooze drips
    c.shadowBlur = 0; c.fillStyle = C.ooze;
    [[330, 250, 30], [470, 250, 50], [690, 250, 24]].forEach(([x, y, l]) => { c.fillRect(x - 4, y, 8, l); c.beginPath(); c.arc(x, y + l, 7, 0, PI * 2); c.fill(); });
  });
  box('topbar_frame', (w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d0f38'); g.addColorStop(1, '#0d0618');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = C.lantern; c.fillRect(0, h - 6, w, 6);
    c.fillStyle = '#06030c';
    for (let x = 8; x < w; x += 22) { c.fillRect(x, h - 30, 4, 24); c.beginPath(); c.moveTo(x - 4, h - 30); c.lineTo(x + 2, h - 42); c.lineTo(x + 8, h - 30); c.closePath(); c.fill(); }
    c.fillRect(0, h - 22, w, 4);
  });
  box('mission_banner', (w, h) => {
    c.fillStyle = 'rgba(10,5,20,0.88)'; roundRect(c, 6, 6, w - 12, h - 12, 24); c.fill();
    c.strokeStyle = C.ooze; c.lineWidth = 6; c.stroke();
    c.fillStyle = C.ooze; [[120, 30], [300, 44], [760, 36], [900, 26]].forEach(([x, l]) => { c.fillRect(x - 5, h - 12, 10, l * 0); });
  });
  box('menu_card', (w, h) => {
    c.fillStyle = 'rgba(10,5,20,0.9)'; roundRect(c, 4, 4, w - 8, h - 8, 28); c.fill();
    c.strokeStyle = C.lantern; c.lineWidth = 5; c.stroke();
    c.strokeStyle = 'rgba(255,138,30,0.3)'; c.lineWidth = 2; roundRect(c, 18, 18, w - 36, h - 36, 18); c.stroke();
  });
  const btn = (pressed) => (w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, pressed ? '#5a2a0a' : '#2a1846'); g.addColorStop(1, pressed ? '#3b1d0a' : '#160c28');
    c.fillStyle = g; roundRect(c, 6, 6, w - 12, h - 12, 26); c.fill();
    c.strokeStyle = pressed ? C.lantern : '#7a65a0'; c.lineWidth = 5; c.stroke();
  };
  box('button', btn(false));
  box('button_pressed', btn(true));
  save(cv, 'ui.png');
}

console.log('Placeholder art for', tableId);
makeBackground(); makeOverlay(); makeParts(); makeToy(); makeUI();
