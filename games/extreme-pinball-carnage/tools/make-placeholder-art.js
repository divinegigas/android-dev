// Draws the Graveyard's placeholder art: one PNG per thing, so any one can be swapped for new art.
//   NODE_PATH=/opt/node-tools/node_modules node tools/make-placeholder-art.js
// Writes www/art/graveyard/*.png, the list www/art/graveyard/sprites.js (names, files, sizes,
// frames) and the plain-language list www/art/graveyard/ART-LIST.md.
// Finished art kept in art/custom/graveyard/ (same file names) is copied over the placeholders at the
// end, so running this again keeps it. Anything not in that folder is redrawn.
'use strict';
const fs = require('fs');
const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');

const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
const TABLES = require(path.join(www, 'table-graveyard.js'));
const table = TABLES.graveyard;
const outDir = path.join(www, 'art', 'graveyard');
fs.mkdirSync(outDir, { recursive: true });
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'Creepster.woff2'), 'Creepster');
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'Oswald.woff2'), 'Oswald');

const PI = Math.PI, SC = 2;           // art is drawn at 2 pixels per playfield unit
const C = {
  ooze: '#7dff3a', oozeDim: '#2f7a18', bone: '#efe6d0', boneDark: '#9c927c', lantern: '#ff8a1e',
  night2: '#2a1650', moon: '#e9f0ff', iron: '#2c2c36', stone: '#3b2d55', stone2: '#241935', skin: '#8fbf6a', blood: '#c0202a',
};
function rand(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// ---- the sprite list ------------------------------------------------------------------
const manifest = { scale: SC, backgrounds: {}, sprites: {}, decor: {} };
const listRows = [];
// A sprite: `frames` frames side by side, each w x h units (2w x 2h pixels). draw(c, frame) draws
// one frame with (0,0) at the frame's anchor point (centre unless `anchor` says otherwise).
function sprite(name, w, h, frames, what, draw, extra = {}) {
  const fw = w * SC, fh = h * SC;
  const cv = createCanvas(fw * frames, fh), c = cv.getContext('2d');
  const anchor = extra.anchor || [0.5, 0.5];
  for (let f = 0; f < frames; f++) {
    c.save(); c.beginPath(); c.rect(f * fw, 0, fw, fh); c.clip();
    c.translate(f * fw + fw * anchor[0], fh * anchor[1]); c.scale(SC, SC);
    draw(c, f); c.restore();
  }
  const file = name.replace(/_/g, '-') + '.png';
  fs.writeFileSync(path.join(outDir, file), cv.toBuffer('image/png'));
  manifest.sprites[name] = Object.assign({ file, frames, size: [w, h] }, extra.anchor ? { anchor } : {}, extra.fps ? { fps: extra.fps } : {});
  listRows.push(`| ${file} | ${fw * frames} x ${fh} | ${frames} | ${what} |`);
}

// ---- shared drawing helpers -----------------------------------------------------------
function tombstone(c, x, y, w, h, alpha, label = 'RIP', fill = C.stone) {
  c.save(); c.globalAlpha = alpha;
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(x - w / 2, y + h / 2); c.lineTo(x - w / 2, y - h / 2 + w / 2);
  c.arc(x, y - h / 2 + w / 2, w / 2, PI, 0); c.lineTo(x + w / 2, y + h / 2); c.closePath(); c.fill();
  c.strokeStyle = '#6c5b8d'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = '#1d1430'; c.font = `${w * 0.32}px Oswald`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(label, x, y);
  c.restore();
}
function ironFence(c, x0, x1, y, h) {
  c.save(); c.strokeStyle = '#06030c'; c.fillStyle = '#06030c'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.moveTo(x0, y - h * 0.7); c.lineTo(x1, y - h * 0.7); c.stroke();
  for (let x = x0; x <= x1; x += 11) {
    c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, y - h); c.stroke();
    c.beginPath(); c.moveTo(x - 3.5, y - h); c.lineTo(x, y - h - 8); c.lineTo(x + 3.5, y - h); c.closePath(); c.fill();
  }
  c.restore();
}
function deadTree(c, x, y, s, flip = 1) {
  c.save(); c.translate(x, y); c.scale(s * flip, s); c.strokeStyle = '#06030c'; c.lineCap = 'round';
  const br = (x0, y0, a, len, w, d) => {
    if (d === 0 || len < 4) return;
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    br(x1, y1, a - 0.45, len * 0.68, w * 0.65, d - 1); br(x1, y1, a + 0.38, len * 0.62, w * 0.6, d - 1);
  };
  br(0, 0, -PI / 2 - 0.05, 40, 7, 6); c.restore();
}
function batShape(c, x, y, s, open = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.moveTo(0, -3);
  c.quadraticCurveTo(-8, -10 * open, -20, -6 * open); c.lineTo(-16, -1); c.lineTo(-12, 2); c.lineTo(-7, 0); c.lineTo(-3, 4);
  c.lineTo(0, 2); c.lineTo(3, 4); c.lineTo(7, 0); c.lineTo(12, 2); c.lineTo(16, -1); c.lineTo(20, -6 * open);
  c.quadraticCurveTo(8, -10 * open, 0, -3); c.closePath(); c.fill();
  c.beginPath(); c.arc(0, -2, 3.2, 0, PI * 2); c.fill(); c.restore();
}
function eyeball(c, r, lookX, lookY, closed, veins = true) {
  const g = c.createRadialGradient(-r * 0.3, -r * 0.35, 1, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f0e6dc'); g.addColorStop(1, '#c9a9a0');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, PI * 2); c.fill();
  if (veins) {
    c.strokeStyle = 'rgba(200,30,40,0.55)'; c.lineWidth = Math.max(0.6, r * 0.05);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; c.beginPath(); c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.quadraticCurveTo(Math.cos(a + 0.3) * r * 0.7, Math.sin(a + 0.3) * r * 0.7, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); c.stroke(); }
  }
  if (closed) {
    c.fillStyle = '#5a3a5a'; c.beginPath(); c.arc(0, 0, r, 0, PI * 2); c.fill();
    c.strokeStyle = '#2a1430'; c.lineWidth = Math.max(1, r * 0.12); c.beginPath(); c.arc(0, -r * 0.3, r * 0.95, 0.3, PI - 0.3); c.stroke();
    c.lineWidth = 1;
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * r * 0.3, r * 0.6); c.lineTo(i * r * 0.38, r * 0.85); c.stroke(); }
    return;
  }
  const px = lookX * r * 0.35, py = lookY * r * 0.35;
  c.fillStyle = '#3aa83a'; c.beginPath(); c.arc(px, py, r * 0.48, 0, PI * 2); c.fill();
  c.fillStyle = '#0a0a0a'; c.beginPath(); c.arc(px, py, r * 0.24, 0, PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(px - r * 0.16, py - r * 0.18, r * 0.1, 0, PI * 2); c.fill();
}
function glow(c, r, color, a) {
  const g = c.createRadialGradient(0, 0, r * 0.3, 0, 0, r);
  g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, PI * 2); c.fill();
}

// ---- table geometry used by the backgrounds -------------------------------------------
// The backgrounds are painted as one tall picture of the whole table (540 x 2880 units), then cut
// into one PNG per zone, so the zones join up without a seam.
const TH = table.height;
const Z = Object.fromEntries(table.zones.map(z => [z.id, z]));
// every part on the tall table, with its zone's y0 added
function allParts() {
  const out = [];
  for (const z of table.zones) for (const p of (table.common || []).filter(c => !z.parts.some(p => p.id === c.id)).concat(z.parts)) out.push([p, z.y0 || 0]);
  return out;
}
function fieldPath(c) {
  const ch = Z.chapel.y0;
  c.beginPath();
  c.moveTo(10, TH); c.lineTo(10, 270);
  c.arc(255, 270, 245, PI, 2 * PI);
  c.lineTo(500, ch + 30); c.lineTo(452, ch + 97);
  c.arc(440, ch + 190, 94, Math.atan2(97 - 190, 452 - 440), 2 * PI);
  c.lineTo(534, TH); c.closePath();
}
function railLine(c, p, y0) {
  c.beginPath();
  if (p.type === 'arc') { c.arc(p.cx, p.cy + y0, p.radius, p.a0 * PI / 180, p.a1 * PI / 180); return; }
  c.moveTo(p.points[0][0], p.points[0][1] + y0); p.points.slice(1).forEach(q => c.lineTo(q[0], q[1] + y0));
}
function rails(c) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [p, y0] of allParts()) {
    if (p.type !== 'wall' && p.type !== 'arc') continue;
    if (p.layer) continue;                 // ramp rails are painted on the ramps picture, over the ball
    railLine(c, p, y0); c.strokeStyle = '#05030a'; c.lineWidth = p.r * 2 + 4; c.stroke();
    railLine(c, p, y0); c.strokeStyle = C.bone; c.lineWidth = p.r * 2; c.stroke();
    railLine(c, p, y0); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1; c.stroke();
  }
  // one-way gates: thin wire, so they read as something a ball can pass one way
  for (const [p, y0] of allParts()) if (p.type === 'gate') {
    railLine(c, p, y0); c.strokeStyle = 'rgba(5,3,10,0.8)'; c.lineWidth = p.r * 2 + 2; c.stroke();
    railLine(c, p, y0); c.strokeStyle = 'rgba(200,220,235,0.75)'; c.lineWidth = 2; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
  }
}
function rim(c) {
  c.lineWidth = 7; c.strokeStyle = '#0a0610'; fieldPath(c); c.stroke();
  c.lineWidth = 3; c.strokeStyle = C.boneDark; fieldPath(c); c.stroke();
}
function apron(c, y0, name) {
  const ag = c.createLinearGradient(0, y0 + 820, 0, y0 + 960);
  ag.addColorStop(0, 'rgba(5,2,10,0)'); ag.addColorStop(0.4, 'rgba(5,2,10,0.75)'); ag.addColorStop(1, 'rgba(5,2,10,0.95)');
  c.fillStyle = ag; c.fillRect(0, y0 + 820, 540, 140);
  c.font = '20px Creepster'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,138,30,0.55)';
  c.fillText(name, 255, y0 + 942);
}
// soft green glow along the outlanes and inlanes of one zone's flipper deck
function laneGlow(c, y0, crypt) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const ends = crypt ? 712 : 960;
  [[[32, 560], [32, ends]], [[478, 560], [478, ends]], [[73, 600], [73, 700], [130, 742]], [[437, 600], [437, 700], [380, 742]]].forEach(pts => {
    c.strokeStyle = 'rgba(125,255,58,0.10)'; c.lineWidth = 24;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1] + y0); pts.slice(1).forEach(p => c.lineTo(p[0], p[1] + y0)); c.stroke();
  });
}
// a dark band of fog where one zone gives way to the next, so the floors blend
function seam(c, y) {
  const g = c.createLinearGradient(0, y - 90, 0, y + 90);
  g.addColorStop(0, 'rgba(12,6,22,0)'); g.addColorStop(0.5, 'rgba(12,6,22,0.85)'); g.addColorStop(1, 'rgba(12,6,22,0)');
  c.fillStyle = g; c.fillRect(0, y - 90, 540, 180);
  const r = rand(Math.round(y));
  for (let i = 0; i < 9; i++) {
    const x = r() * 540, yy = y + (r() - 0.5) * 80, w = 70 + r() * 90;
    const m = c.createRadialGradient(x, yy, 0, x, yy, w); m.addColorStop(0, 'rgba(170,190,255,0.08)'); m.addColorStop(1, 'rgba(170,190,255,0)');
    c.fillStyle = m; c.fillRect(x - w, yy - w, w * 2, w * 2);
  }
}
function frameDeco(c, seed) {
  const fg = c.createLinearGradient(0, 0, 540, TH);
  fg.addColorStop(0, '#1d1230'); fg.addColorStop(1, '#0a0612');
  c.fillStyle = fg; c.fillRect(0, 0, 540, TH);
  const r = rand(seed);
  for (let i = 0; i < 780; i++) { c.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`; c.fillRect(r() * 540, r() * TH, 2 + r() * 6, 1 + r() * 3); }
}

// ---- the three floors, painted on one tall canvas ----------------------------------------------
function towerFloor(c) {
  const y0 = Z.tower.y0, z = Z.tower;
  const g = c.createLinearGradient(0, y0, 0, y0 + 960);
  g.addColorStop(0, '#1a0a1a'); g.addColorStop(0.4, '#3a1030'); g.addColorStop(1, '#1e1430');
  c.fillStyle = g; c.fillRect(0, y0, 540, 960);
  const mg = c.createRadialGradient(400, y0 + 120, 10, 400, y0 + 120, 120); mg.addColorStop(0, 'rgba(255,80,60,0.5)'); mg.addColorStop(1, 'rgba(255,80,60,0)');
  c.fillStyle = mg; c.fillRect(280, y0, 260, 260);
  c.fillStyle = '#d8503a'; c.beginPath(); c.arc(400, y0 + 120, 30, 0, PI * 2); c.fill();
  const r = rand(23);
  for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(20,10,30,${0.4 + r() * 0.4})`; c.beginPath(); c.ellipse(r() * 540, y0 + 60 + r() * 220, 60 + r() * 60, 14 + r() * 10, 0, 0, PI * 2); c.fill(); }
  c.strokeStyle = 'rgba(220,200,255,0.75)'; c.lineWidth = 2;
  for (const [x0, yy] of [[70, 40], [470, 300]]) { c.beginPath(); let x = x0, y = y0 + yy; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += 22 + r() * 14; c.lineTo(x, y); } c.stroke(); }
  c.fillStyle = 'rgba(10,4,14,0.75)'; c.beginPath(); c.moveTo(195, y0 + 330); c.quadraticCurveTo(200, y0 + 250, 255, y0 + 245); c.quadraticCurveTo(310, y0 + 250, 315, y0 + 330); c.lineTo(330, y0 + 350); c.lineTo(180, y0 + 350); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.2;
  for (let y = 420; y < 960; y += 40) { c.beginPath(); c.moveTo(0, y0 + y); c.lineTo(540, y0 + y); c.stroke(); }
  c.font = '24px Creepster'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const l of z.parts.filter(p => p.type === 'lane')) { c.fillStyle = 'rgba(239,230,208,0.4)'; c.fillText(l.label, l.x, y0 + l.y + 34); }
  laneGlow(c, y0, false);
  c.font = '40px Creepster'; c.fillStyle = 'rgba(255,90,60,0.5)'; c.fillText('THE BELL TOWER', 255, y0 + 610);
}
function chapelFloor(c) {
  const y0 = Z.chapel.y0;
  c.fillStyle = '#1e1430'; c.fillRect(0, y0, 540, 960);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.2;
  for (let y = 0, row = 0; y < 960; y += 44, row++) { c.beginPath(); c.moveTo(0, y0 + y); c.lineTo(540, y0 + y); c.stroke(); for (let x = (row % 2) * 32; x < 540; x += 64) { c.beginPath(); c.moveTo(x, y0 + y); c.lineTo(x, y0 + y + 44); c.stroke(); } }
  // the rose window, with an eye in the middle, behind the bell rope hole
  c.save(); c.translate(225, y0 + 250);
  const wg = c.createRadialGradient(0, 0, 10, 0, 0, 170); wg.addColorStop(0, 'rgba(180,120,255,0.35)'); wg.addColorStop(1, 'rgba(180,120,255,0)');
  c.fillStyle = wg; c.beginPath(); c.arc(0, 0, 170, 0, PI * 2); c.fill();
  const cols = ['#5a2a8a', '#2f7a18', '#b8501a', '#8a1a2a', '#2a4a8a', '#7a6a1a'];
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 12; i++) {
    const r0 = 30 + ring * 38, r1 = r0 + 36, a0 = i * PI / 6 + ring * 0.26, a1 = a0 + PI / 6;
    c.fillStyle = cols[(i + ring * 2) % cols.length]; c.globalAlpha = 0.4;
    c.beginPath(); c.arc(0, 0, r1, a0, a1); c.arc(0, 0, r0, a1, a0, true); c.closePath(); c.fill();
    c.globalAlpha = 1; c.strokeStyle = '#0a0612'; c.lineWidth = 3; c.stroke();
  }
  eyeball(c, 22, 0, 0.2, false);
  c.restore();
  for (const [x, y] of [[90, 640], [420, 640], [80, 540], [430, 540]]) {
    c.fillStyle = '#e8dcc0'; c.fillRect(x - 4, y0 + y - 24, 8, 24);
    const fg = c.createRadialGradient(x, y0 + y - 30, 1, x, y0 + y - 30, 16); fg.addColorStop(0, 'rgba(255,200,90,0.9)'); fg.addColorStop(1, 'rgba(255,138,30,0)');
    c.fillStyle = fg; c.beginPath(); c.arc(x, y0 + y - 30, 16, 0, PI * 2); c.fill();
  }
  c.fillStyle = 'rgba(10,5,20,0.5)';
  for (let y = 600; y < 760; y += 36) { c.fillRect(175, y0 + y, 60, 10); c.fillRect(275, y0 + y, 60, 10); }
  // the bell rope hole's label
  c.font = '11px Oswald'; c.fillStyle = 'rgba(239,230,208,0.6)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('BELL ROPE', 255, y0 + 196);
  // the rail from the shooter lane: a dark channel with chevrons
  c.save(); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 32; c.beginPath(); c.arc(440, y0 + 190, 77, PI, 2 * PI); c.stroke(); c.restore();
  laneGlow(c, y0, false);
  c.font = '44px Creepster'; c.fillStyle = 'rgba(125,255,58,0.45)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('THE CHAPEL', 255, y0 + 400);
}
function cryptFloor(c) {
  const y0 = Z.crypt.y0;
  const g = c.createLinearGradient(0, y0, 0, y0 + 960);
  g.addColorStop(0, '#1e1430'); g.addColorStop(0.3, C.night2); g.addColorStop(0.7, '#1a0f36'); g.addColorStop(1, '#0b0617');
  c.fillStyle = g; c.fillRect(0, y0, 540, 960);
  // moon, trees and fence behind the graves
  const mg = c.createRadialGradient(150, y0 + 110, 10, 150, y0 + 110, 110);
  mg.addColorStop(0, 'rgba(150,180,255,0.4)'); mg.addColorStop(1, 'rgba(150,180,255,0)');
  c.fillStyle = mg; c.fillRect(30, y0, 240, 230);
  c.fillStyle = C.moon; c.beginPath(); c.arc(150, y0 + 110, 30, 0, PI * 2); c.fill();
  c.fillStyle = 'rgba(160,175,215,0.45)'; [[138, 100, 7], [160, 121, 5], [161, 97, 4]].forEach(([x, y, rr]) => { c.beginPath(); c.arc(x, y0 + y, rr, 0, PI * 2); c.fill(); });
  deadTree(c, 40, y0 + 250, 1.0); deadTree(c, 470, y0 + 240, 0.9, -1);
  ironFence(c, 10, 130, y0 + 236, 26); ironFence(c, 380, 500, y0 + 236, 26);
  c.fillStyle = '#1b1038';
  c.beginPath(); c.moveTo(10, y0 + 250); c.quadraticCurveTo(140, y0 + 215, 270, y0 + 245); c.quadraticCurveTo(400, y0 + 275, 534, y0 + 230); c.lineTo(534, y0 + 960); c.lineTo(10, y0 + 960); c.closePath(); c.fill();
  const mud = c.createLinearGradient(0, y0 + 240, 0, y0 + 960); mud.addColorStop(0, 'rgba(40,22,30,0)'); mud.addColorStop(1, 'rgba(40,22,30,0.85)');
  c.fillStyle = mud; c.fillRect(0, y0 + 240, 540, 720);
  const rg = rand(19);
  for (let i = 0; i < 16; i++) { const x = 60 + rg() * 400, y = 420 + rg() * 280; if ((x > 80 && x < 150 && y > 580) || (x > 360 && x < 440 && y > 580)) continue; tombstone(c, x, y0 + y, 16 + rg() * 10, 22 + rg() * 12, 0.35); }
  const r = rand(7);
  for (let i = 0; i < 11; i++) {
    const x = r() * 540, y = y0 + 420 + r() * 300, w = 120 + r() * 160;
    const m = c.createRadialGradient(x, y, 0, x, y, w); m.addColorStop(0, 'rgba(170,190,255,0.09)'); m.addColorStop(1, 'rgba(170,190,255,0)');
    c.fillStyle = m; c.fillRect(x - w, y - w, w * 2, w * 2);
  }
  laneGlow(c, y0, true);
  // the G-R-A-V-E rollover letters
  c.font = '18px Creepster'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(239,230,208,0.45)';
  for (const r of Z.crypt.parts.filter(p => p.type === 'rollover')) c.fillText(r.label, r.x, y0 + r.y + 26);
  // the two chutes: dark troughs that curve in under the flippers
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const pts of [[[32, 690], [32, 730], [70, 764], [112, 790], [124, 830], [128, 960]], [[478, 690], [478, 730], [440, 764], [398, 790], [386, 830], [382, 960]]]) {
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 30;
    c.beginPath(); c.moveTo(pts[0][0], y0 + pts[0][1]); pts.slice(1).forEach(p => c.lineTo(p[0], y0 + p[1])); c.stroke();
    c.strokeStyle = 'rgba(192,32,42,0.25)'; c.lineWidth = 6; c.stroke();
  }
  c.restore();
  c.font = '9px Oswald'; c.fillStyle = 'rgba(255,138,30,0.75)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const x of [32, 478]) { c.save(); c.translate(x, y0 + 625); c.rotate(-PI / 2); c.fillText('NUDGE!', 0, 0); c.restore(); }
  // the dark behind the arch: the corners over the orbits that no ball reaches
  c.fillStyle = 'rgba(6,3,12,0.9)'; c.beginPath(); c.moveTo(10, y0); c.lineTo(10, y0 + 190);
  for (let a = 180; a <= 360; a += 6) c.lineTo(255 + 245 * Math.cos(a * PI / 180), y0 + 190 + 170 * Math.sin(a * PI / 180));
  c.lineTo(500, y0); c.closePath(); c.fill();
  // the orbit lanes: dark channels up both sides
  c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(10, y0 + 190, 42, 160); c.fillRect(458, y0 + 190, 42, 160);
  c.fillStyle = 'rgba(255,138,30,0.4)';
  for (const [x, dir] of [[31, 1], [479, 1]]) for (let y = 230; y < 330; y += 34) { c.beginPath(); c.moveTo(x - 9, y0 + y + 10); c.lineTo(x, y0 + y); c.lineTo(x + 9, y0 + y + 10); c.lineTo(x + 9, y0 + y + 15); c.lineTo(x, y0 + y + 5); c.lineTo(x - 9, y0 + y + 15); c.closePath(); c.fill(); }
  // the ramp mouths: a glowing arrow under each one
  for (const [id, col] of [['rampL', 'rgba(239,230,208,0.55)'], ['rampC', 'rgba(180,120,255,0.6)'], ['rampR', 'rgba(255,138,30,0.6)']]) {
    const g = Z.crypt.parts.find(p => p.id === id + 'In'); if (!g) continue;
    const [[ax, ay], [bx, by]] = g.points, mx = (ax + bx) / 2, my = (ay + by) / 2 + 30;
    const ang = Math.atan2(g.dir[1], g.dir[0]);
    c.save(); c.translate(mx, y0 + my); c.rotate(ang + PI / 2);
    const gl = c.createRadialGradient(0, 0, 2, 0, 0, 28); gl.addColorStop(0, col); gl.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(0, 0, 28, 0, PI * 2); c.fill();
    c.fillStyle = col; c.beginPath(); c.moveTo(0, -12); c.lineTo(10, 4); c.lineTo(4, 4); c.lineTo(4, 12); c.lineTo(-4, 12); c.lineTo(-4, 4); c.lineTo(-10, 4); c.closePath(); c.fill();
    c.restore();
  }
  // the zombie bank's sign, and the mission hole's plate
  c.font = '13px Oswald'; c.fillStyle = 'rgba(239,230,208,0.5)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '11px Oswald'; c.fillText('SPIN', 227, y0 + 468); c.fillText('ZOMBIES', 283, y0 + 468);
  c.save(); c.translate(227, y0 + 400); c.rotate(-PI / 2); c.fillStyle = 'rgba(190,130,255,0.7)'; c.fillText('TO THE CHAPEL', 0, 0); c.restore();
  { const h = Z.crypt.parts.find(p => p.id === 'cryptHole');
    c.fillStyle = 'rgba(80,70,100,0.7)'; roundRect(c, h.x - 26, y0 + h.y - 26, 52, 52, 8); c.fill();
    c.save(); c.translate(h.x + 34, y0 + h.y); c.rotate(PI / 2); c.font = '11px Oswald'; c.fillStyle = 'rgba(239,230,208,0.6)'; c.fillText('MISSIONS', 0, 0); c.restore(); }
  c.font = '40px Creepster'; c.fillStyle = 'rgba(125,255,58,0.45)'; c.textAlign = 'center'; c.fillText('THE CRYPT', 255, y0 + 620);
  apron(c, y0, 'EXTREME PINBALL CARNAGE');
}

{
  const tall = createCanvas(540 * SC, TH * SC), c = tall.getContext('2d');
  c.scale(SC, SC);
  frameDeco(c, 3);
  c.save(); fieldPath(c); c.clip();
  towerFloor(c); chapelFloor(c); cryptFloor(c);
  seam(c, Z.chapel.y0); seam(c, Z.crypt.y0);
  // the shooter lane: dark, with orange arrows pointing up
  const ch = Z.chapel.y0;
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(500, ch + 190, 34, TH - ch - 190);
  c.fillStyle = 'rgba(255,138,30,0.35)';
  for (let y = ch + 240; y < TH - 100; y += 46) { c.beginPath(); c.moveTo(508, y + 12); c.lineTo(517, y); c.lineTo(526, y + 12); c.lineTo(526, y + 18); c.lineTo(517, y + 6); c.lineTo(508, y + 18); c.closePath(); c.fill(); }
  c.restore();
  rim(c); rails(c);
  for (const z of table.zones) {
    const cv = createCanvas(540 * SC, 960 * SC), cc = cv.getContext('2d');
    cc.drawImage(tall, 0, z.y0 * SC, 540 * SC, 960 * SC, 0, 0, 540 * SC, 960 * SC);
    const file = `bg-${z.id}.png`;
    fs.writeFileSync(path.join(outDir, file), cv.toBuffer('image/png'));
    manifest.backgrounds[z.id] = file;
    listRows.push(`| ${file} | 1080 x 1920 | 1 | The ${z.name.toLowerCase()} part of the table floor (rails included); the three backgrounds join into one tall table, so keep their edges matching |`);
  }
}

// ---- the ramps: one transparent PNG per zone, drawn over the ball on the playfield -------------
// Each ramp is a see-through channel with wire rails along both sides and cross ties, coloured by ramp.
{
  const RC = { rampL: ['rgba(239,230,208,0.95)', 'rgba(239,230,208,0.13)'], rampR: ['rgba(255,138,30,0.95)', 'rgba(255,138,30,0.13)'], rampC: ['rgba(190,130,255,0.95)', 'rgba(150,90,230,0.16)'] };
  const tall = createCanvas(540 * SC, TH * SC), c = tall.getContext('2d');
  c.scale(SC, SC); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const z of table.zones) for (const id of Object.keys(RC)) {
    const A = z.parts.find(p => p.id === id + 'WallA'), B = z.parts.find(p => p.id === id + 'WallB');
    if (!A || !B) continue;
    const y0 = z.y0 || 0, [line, fill] = RC[id];
    const pa = A.points, pb = B.points;
    c.fillStyle = fill; c.beginPath(); pa.forEach(([x, y], i) => i ? c.lineTo(x, y0 + y) : c.moveTo(x, y0 + y));
    pb.slice().reverse().forEach(([x, y]) => c.lineTo(x, y0 + y)); c.closePath(); c.fill();
    // cross ties
    const n = Math.min(pa.length, pb.length);
    c.strokeStyle = 'rgba(20,14,30,0.55)'; c.lineWidth = 2;
    for (let i = 0; i < n; i++) { const [x1, y1] = pa[i], [x2, y2] = pb[Math.round(i * (pb.length - 1) / Math.max(1, n - 1))]; c.beginPath(); c.moveTo(x1, y0 + y1); c.lineTo(x2, y0 + y2); c.stroke(); }
    for (const pts of [pa, pb]) {
      const path = () => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y0 + y) : c.moveTo(x, y0 + y)); };
      path(); c.strokeStyle = 'rgba(5,3,10,0.8)'; c.lineWidth = 6; c.stroke();
      path(); c.strokeStyle = line; c.lineWidth = 3; c.stroke();
      path(); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.stroke();
    }
  }
  manifest.ramps = {};
  for (const z of table.zones) {
    const cv = createCanvas(540 * SC, 960 * SC), cc = cv.getContext('2d');
    cc.drawImage(tall, 0, z.y0 * SC, 540 * SC, 960 * SC, 0, 0, 540 * SC, 960 * SC);
    const file = `ramps-${z.id}.png`;
    fs.writeFileSync(path.join(outDir, file), cv.toBuffer('image/png'));
    manifest.ramps[z.id] = file;
    listRows.push(`| ${file} | 1080 x 1920 | 1 | The ramps over the ${z.name.toLowerCase()} (transparent except the ramps; drawn over a ball on the playfield and under a ball riding a ramp) |`);
  }
}

// ---- flippers, slingshots, bumpers -------------------------------------------------------
const flipper = (c, dir, glowOn) => {
  const len = 78, r0 = 12, r1 = 6.5;
  const phi = Math.acos((r0 - r1) / len), a = dir > 0 ? 0 : PI, tx = dir * len;
  c.beginPath(); c.arc(0, 0, r0, a + phi, a - phi + PI * 2); c.arc(tx, 0, r1, a - phi, a + phi); c.closePath();
  if (glowOn) { c.save(); c.shadowColor = C.lantern; c.shadowBlur = 10; c.fillStyle = 'rgba(255,138,30,0.4)'; c.fill(); c.restore(); }
  const g = c.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#cfc3a6');
  c.fillStyle = g; c.fill(); c.strokeStyle = glowOn ? '#ffb15a' : C.lantern; c.lineWidth = 3; c.stroke();
  c.strokeStyle = 'rgba(120,100,70,0.35)'; c.lineWidth = 1.2;
  for (let i = 1; i < 5; i++) { const x = dir * len * i / 5; c.beginPath(); c.moveTo(x, -4); c.lineTo(x, 4); c.stroke(); }
  c.fillStyle = '#3a2a1a'; c.beginPath(); c.arc(0, 0, 4, 0, PI * 2); c.fill();
};
sprite('flipper_left', 112, 44, 2, 'Left flipper, pointing right from its pivot. Frame 1: resting, 2: held up. The pivot sits 15% in from the left', (c, f) => flipper(c, 1, f === 1), { anchor: [0.15, 0.5] });
sprite('flipper_right', 112, 44, 2, 'Right flipper, pointing left from its pivot. Frame 1: resting, 2: held up. The pivot sits 15% in from the right', (c, f) => flipper(c, -1, f === 1), { anchor: [0.85, 0.5] });

for (const sl of table.common.filter(p => p.type === 'sling')) {
  const side = sl.points[0][0] < 255 ? 'left' : 'right';
  const xs = sl.points.map(p => p[0]), ys = sl.points.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const pts = sl.points.map(([x, y]) => [x - cx, y - cy]);
  sprite('sling_' + side, 80, 150, 2, `The ${side} slingshot (a gravestone slab with an ooze band). Frame 1: idle, 2: just hit`, (c, f) => {
    const hit = f === 1;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); c.lineTo(pts[1][0], pts[1][1]); c.lineTo(pts[2][0], pts[2][1]); c.closePath();
    c.fillStyle = C.stone2; c.fill(); c.lineWidth = sl.r * 2; c.lineJoin = 'round'; c.strokeStyle = '#1a1226'; c.stroke();
    const mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
    c.save(); c.translate(mx, my); eyeball(c, 6, side === 'left' ? 0.6 : -0.6, -0.3, false, false); c.restore();
    const f0 = pts[sl.face[0]], f1 = pts[sl.face[1]], other = pts[3 - sl.face[0] - sl.face[1]];
    let nx = -(f1[1] - f0[1]), ny = f1[0] - f0[0]; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
    if ((other[0] - f0[0]) * nx + (other[1] - f0[1]) * ny > 0) { nx = -nx; ny = -ny; }
    const bow = hit ? 8 : 0, mx2 = (f0[0] + f1[0]) / 2, my2 = (f0[1] + f1[1]) / 2;
    c.beginPath(); c.moveTo(f0[0], f0[1]); c.quadraticCurveTo(mx2 + nx * bow, my2 + ny * bow, f1[0], f1[1]);
    if (hit) { c.strokeStyle = 'rgba(125,255,58,0.5)'; c.lineWidth = sl.r * 2 + 10; c.lineCap = 'round'; c.stroke(); }
    c.strokeStyle = hit ? '#eaffd8' : C.ooze; c.lineWidth = sl.r * 2; c.lineCap = 'round'; c.stroke();
  });
}

sprite('cauldron', 66, 66, 4, 'Crypt pop bumper: a bubbling cauldron. Frames 1-2: bubbling, 3-4: just hit', (c, f) => {
  const hit = f >= 2, r = 28;
  if (hit) glow(c, 33, 'rgba(125,255,58,A)', f === 2 ? 0.7 : 0.4);
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(2.5, 3, r, 0, PI * 2); c.fill();
  const pg = c.createRadialGradient(-r * 0.4, -r * 0.5, 2, 0, 0, r); pg.addColorStop(0, '#6a6a78'); pg.addColorStop(0.6, C.iron); pg.addColorStop(1, '#0c0c12');
  c.fillStyle = pg; c.beginPath(); c.arc(0, 0, r, 0, PI * 2); c.fill();
  c.strokeStyle = hit ? '#eaffd8' : '#8a8a99'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r - 2, 0, PI * 2); c.stroke();
  const og = c.createRadialGradient(0, 0, 1, 0, 0, r * 0.7); og.addColorStop(0, hit ? '#f4ffe8' : '#b6ff7a'); og.addColorStop(1, hit ? C.ooze : C.oozeDim);
  c.fillStyle = og; c.beginPath(); c.arc(0, 0, r * 0.68, 0, PI * 2); c.fill();
  c.fillStyle = 'rgba(230,255,210,0.85)'; const rb = rand(11 + f * 7);
  for (let i = 0; i < 6; i++) { c.beginPath(); c.arc((rb() - 0.5) * 26, (rb() - 0.5) * 26, 1.5 + rb() * 3.5, 0, PI * 2); c.fill(); }
  c.save(); c.translate(f % 2 ? 5 : -4, f % 2 ? -3 : 4); eyeball(c, 5, 0.4, 0.4, false, false); c.restore();
}, { fps: 4 });

sprite('candle', 60, 70, 4, 'Chapel pop bumper: a skull with a candle on top. Frames 1-2: flame flickers, 3-4: just hit', (c, f) => {
  const hit = f >= 2;
  if (hit) glow(c, 34, 'rgba(255,170,60,A)', f === 2 ? 0.7 : 0.4);
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(2.5, 6, 25, 0, PI * 2); c.fill();
  c.fillStyle = '#3a2a4a'; c.beginPath(); c.arc(0, 4, 26, 0, PI * 2); c.fill();
  c.strokeStyle = hit ? '#ffd08a' : '#7a65a0'; c.lineWidth = 3; c.stroke();
  c.fillStyle = hit ? '#fffaf0' : C.bone; c.beginPath(); c.arc(0, 2, 15, 0, PI * 2); c.fill(); c.fillRect(-8, 12, 16, 8);
  c.fillStyle = '#1a0f2a'; c.beginPath(); c.arc(-6, 2, 4.5, 0, PI * 2); c.arc(6, 2, 4.5, 0, PI * 2); c.fill();
  c.beginPath(); c.moveTo(0, 8); c.lineTo(-2.5, 12); c.lineTo(2.5, 12); c.closePath(); c.fill();
  c.fillStyle = '#efe6d0'; c.fillRect(-4, -26, 8, 14);
  c.fillStyle = 'rgba(239,230,208,0.8)'; c.beginPath(); c.arc(-4, -14, 2, 0, PI * 2); c.fill();
  const fh = [12, 15, 20, 17][f];
  c.fillStyle = '#ffd08a'; c.beginPath(); c.moveTo(0, -26 - fh); c.quadraticCurveTo(6, -30, 0, -25); c.quadraticCurveTo(-6, -30, 0, -26 - fh); c.fill();
  c.fillStyle = '#fff4d0'; c.beginPath(); c.arc(0, -29, 2.5, 0, PI * 2); c.fill();
}, { fps: 6 });

sprite('bell', 60, 66, 4, 'Bell Tower pop bumper: a cracked iron bell. Frame 1: still, 2-3: swinging, 4: flash', (c, f) => {
  const swing = [0, -0.25, 0.25, 0][f];
  if (f === 3) glow(c, 34, 'rgba(255,90,60,A)', 0.7);
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(2.5, 5, 25, 0, PI * 2); c.fill();
  c.fillStyle = '#2a1a22'; c.beginPath(); c.arc(0, 2, 26, 0, PI * 2); c.fill(); c.strokeStyle = '#7a4a4a'; c.lineWidth = 3; c.stroke();
  c.save(); c.translate(0, -18); c.rotate(swing);
  const bg = c.createLinearGradient(-18, 0, 18, 0); bg.addColorStop(0, '#5a4a3a'); bg.addColorStop(0.4, f === 3 ? '#ffd08a' : '#b08a4a'); bg.addColorStop(1, '#3a2a1a');
  c.fillStyle = bg; c.beginPath(); c.moveTo(-6, 0); c.quadraticCurveTo(-14, 4, -16, 26); c.lineTo(-20, 32); c.lineTo(20, 32); c.lineTo(16, 26); c.quadraticCurveTo(14, 4, 6, 0); c.closePath(); c.fill();
  c.strokeStyle = '#1a0f0a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(4, 8); c.lineTo(8, 16); c.lineTo(5, 22); c.stroke();
  c.fillStyle = '#1a0f0a'; c.beginPath(); c.arc(0, 34, 4, 0, PI * 2); c.fill();
  c.restore();
}, { fps: 6 });

// ---- targets, holes, gates, lanes, posts ----------------------------------------------------
sprite('zombie_target', 44, 44, 2, 'Crypt drop target: a zombie facing left, toward the playfield. Frame 1: standing, 2: knocked into the mud', (c, f) => {
  if (f === 0) {
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(-2, 16, 10, 3, 0, 0, PI * 2); c.fill();
    c.fillStyle = '#5a3a7a'; roundRect(c, -7, -4, 14, 18, 4); c.fill();
    c.fillStyle = C.skin; c.beginPath(); c.arc(0, -10, 7, 0, PI * 2); c.fill();
    c.fillStyle = '#ff5a3a'; c.beginPath(); c.arc(-2.5, -11, 1.4, 0, PI * 2); c.arc(2, -11, 1.1, 0, PI * 2); c.fill();
    c.strokeStyle = C.skin; c.lineWidth = 3.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-4, -1); c.lineTo(-16, -3); c.moveTo(-4, 3); c.lineTo(-15, 2); c.stroke();
    c.fillStyle = '#2a1a10'; c.fillRect(-6, 14, 5, 4); c.fillRect(1, 14, 5, 4);
  } else {
    c.fillStyle = '#3a2614'; c.beginPath(); c.ellipse(0, 10, 12, 5, 0, 0, PI * 2); c.fill();
    c.strokeStyle = C.skin; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-2, 8); c.lineTo(-6, 0); c.lineTo(-9, -1); c.stroke();
  }
});
sprite('eye_target', 44, 44, 4, 'Chapel standup target: a big open eye. Frames 1-3: open, looking ahead, left and right; 4: closed (hit)', (c, f) => {
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(2, 3, 19, 0, PI * 2); c.fill();
  c.fillStyle = '#4a1a2a'; c.beginPath(); c.arc(0, 0, 20, 0, PI * 2); c.fill();
  eyeball(c, 17, [0, -0.8, 0.8, 0][f], 0.1, f === 3);
});
sprite('bone_cannon', 56, 56, 2, 'The Crypt\'s Bone Cannon: a scoop that fires the ball up into the Chapel. Frame 1: waiting, 2: loaded (holding the ball)', (c, f) => {
  if (f === 1) glow(c, 28, 'rgba(255,138,30,A)', 0.9);
  // crossed bones under a skull-mouthed barrel pointing up the table
  bone(c, -20, 16, 20, -4, 4); bone(c, 20, 16, -20, -4, 4);
  c.fillStyle = '#3a3448'; roundRect(c, -12, -26, 24, 34, 5); c.fill();
  c.fillStyle = '#5a5070'; c.fillRect(-14, -26, 28, 6);
  c.fillStyle = '#05020a'; c.beginPath(); c.arc(0, 0, 14, 0, PI * 2); c.fill();
  c.strokeStyle = f ? '#ffd08a' : '#7a6a90'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 15, 0, PI * 2); c.stroke();
  c.fillStyle = f ? '#ffd08a' : 'rgba(239,230,208,0.6)';
  c.beginPath(); c.moveTo(0, -22); c.lineTo(-6, -14); c.lineTo(6, -14); c.closePath(); c.fill();
});
sprite('tilt_button', 120, 46, 4, 'The TILT button on the apron. Frame 1: ready, 2: pressed, 3: danger (one more and you tilt), 4: tilted', (c, f) => {
  const col = [C.lantern, '#ffd08a', '#ff3a2a', '#5a4a5a'][f];
  c.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(c, -56, -19 + 3, 112, 40, 12); c.fill();
  const g = c.createLinearGradient(0, -20, 0, 20); g.addColorStop(0, f === 1 ? '#3a2410' : '#2a1838'); g.addColorStop(1, '#120a1c');
  c.fillStyle = g; roundRect(c, -56, -20 + (f === 1 ? 3 : 0), 112, 40, 12); c.fill();
  c.strokeStyle = col; c.lineWidth = 3; roundRect(c, -56, -20 + (f === 1 ? 3 : 0), 112, 40, 12); c.stroke();
  c.font = '24px Creepster'; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(f === 3 ? 'TILTED' : 'TILT', 0, 1 + (f === 1 ? 3 : 0));
});
sprite('spinner', 44, 14, 8, 'A spinning gate, seen from above, drawn along its line. Frames 1-8: one half-turn, from flat to edge-on and back', (c, f) => {
  const k = Math.abs(Math.cos(f / 8 * PI));            // how much of the plate faces up
  c.strokeStyle = '#9aa0ad'; c.lineWidth = 2; c.beginPath(); c.moveTo(-21, 0); c.lineTo(21, 0); c.stroke();
  c.fillStyle = '#05020a'; c.beginPath(); c.arc(-21, 0, 3, 0, PI * 2); c.arc(21, 0, 3, 0, PI * 2); c.fill();
  const h = 1 + 5.5 * k;
  const g = c.createLinearGradient(0, -h, 0, h); g.addColorStop(0, '#d8d0e8'); g.addColorStop(1, '#6a6080');
  c.fillStyle = g; roundRect(c, -17, -h, 34, h * 2, Math.min(2, h)); c.fill();
  if (k > 0.45) skull(c, 0, 0, 0.42 * k, 1);
});
sprite('wall_kicker', 40, 40, 2, 'A rubber bumper set into a wall (drawn facing right; the game mirrors it for the right wall). Frame 1: idle, 2: kicking', (c, f) => {
  if (f) glow(c, 20, 'rgba(255,138,30,A)', 0.8);
  c.fillStyle = '#2a1e3a'; c.beginPath(); c.arc(0, 0, 17, -PI / 2, PI / 2); c.closePath(); c.fill();
  c.fillStyle = f ? '#ffb060' : '#c03a2a'; c.beginPath(); c.arc(0, 0, 14, -PI / 2, PI / 2); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 10, -PI / 3, PI / 3); c.stroke();
  c.fillStyle = '#e6dcc4'; c.beginPath(); c.arc(4, 0, 3.2, 0, PI * 2); c.fill();
});
sprite('crypt_hole', 48, 48, 2, 'The Crypt\'s mission hole. Frame 1: dark, 2: lit (holding the ball)', (c, f) => {
  if (f === 1) glow(c, 24, 'rgba(255,138,30,A)', 0.8);
  c.fillStyle = C.boneDark; c.beginPath(); c.arc(0, 0, 18, 0, PI * 2); c.fill();
  const g = c.createRadialGradient(-3, -3, 1, 0, 0, 15); g.addColorStop(0, '#000'); g.addColorStop(1, '#2a1a3a');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 14, 0, PI * 2); c.fill();
  c.strokeStyle = f ? '#ffd08a' : '#5c4b7d'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 18, 0, PI * 2); c.stroke();
});
sprite('bell_rope', 48, 48, 2, 'The Chapel\'s bell rope hole. Frame 1: dark, 2: lit (it throws the ball up into the Bell Tower)', (c, f) => {
  if (f === 1) glow(c, 24, 'rgba(125,255,58,A)', 0.85);
  c.fillStyle = C.boneDark; c.beginPath(); c.arc(0, 0, 18, 0, PI * 2); c.fill();
  const g = c.createRadialGradient(-3, -3, 1, 0, 0, 15); g.addColorStop(0, '#000'); g.addColorStop(1, '#1a2a1a');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 14, 0, PI * 2); c.fill();
  // a little bell over the hole
  c.fillStyle = f ? '#eaffd8' : 'rgba(239,230,208,0.35)';
  c.beginPath(); c.moveTo(-7, 5); c.quadraticCurveTo(-7, -8, 0, -9); c.quadraticCurveTo(7, -8, 7, 5); c.closePath(); c.fill();
  c.beginPath(); c.arc(0, 7, 2.2, 0, PI * 2); c.fill();
  c.strokeStyle = f ? C.ooze : '#5c4b7d'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 18, 0, PI * 2); c.stroke();
});
sprite('lane_skull', 30, 30, 2, 'Bell Tower rollover lane light. Frame 1: off, 2: lit', (c, f) => {
  const on = f === 1;
  if (on) glow(c, 15, 'rgba(125,255,58,A)', 0.9);
  c.fillStyle = on ? '#eaffd8' : 'rgba(239,230,208,0.28)';
  c.beginPath(); c.arc(0, -2, 7, 0, PI * 2); c.fill(); c.fillRect(-4, 3, 8, 5);
  c.fillStyle = on ? '#1d5a0c' : '#1d1430'; c.beginPath(); c.arc(-2.6, -2, 2, 0, PI * 2); c.arc(2.6, -2, 2, 0, PI * 2); c.fill();
});
sprite('tombstone', 34, 44, 3, 'Rubber posts, drawn as tombstones (three looks: RIP, a cross, cracked)', (c, f) => {
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(2, 16, 14, 4, 0, 0, PI * 2); c.fill();
  tombstone(c, 0, 0, 26, 36, 1, ['RIP', '', ''][f], '#6a5a86');
  c.strokeStyle = C.oozeDim; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, 18); c.lineTo(13, 18); c.stroke();
  if (f === 1) { c.fillStyle = '#2a1d40'; c.fillRect(-2, -10, 4, 16); c.fillRect(-7, -5, 14, 4); }
  if (f === 2) { c.strokeStyle = '#1d1430'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-4, -12); c.lineTo(2, -2); c.lineTo(-2, 6); c.lineTo(4, 14); c.stroke(); }
  c.fillStyle = 'rgba(125,255,58,0.8)'; c.beginPath(); c.ellipse(-6 + f * 5, -14, 4, 2, 0, 0, PI * 2); c.fill();
});
sprite('kickback', 30, 30, 2, 'Left outlane kickback light (from the Kickback upgrade). Frame 1: off, 2: ready', (c, f) => {
  if (f) glow(c, 15, 'rgba(255,138,30,A)', 0.9);
  c.fillStyle = f ? C.lantern : 'rgba(255,138,30,0.25)';
  c.beginPath(); c.moveTo(0, -10); c.lineTo(8, 2); c.lineTo(3, 2); c.lineTo(3, 10); c.lineTo(-3, 10); c.lineTo(-3, 2); c.lineTo(-8, 2); c.closePath(); c.fill();
});
sprite('ballsave', 70, 22, 2, 'BALL SAVE light on the apron. Frame 1: off, 2: on', (c, f) => {
  c.fillStyle = f ? 'rgba(125,255,58,0.9)' : 'rgba(239,230,208,0.15)'; roundRect(c, -33, -9, 66, 18, 9); c.fill();
  c.fillStyle = f ? '#10240a' : 'rgba(239,230,208,0.4)'; c.font = '12px Oswald'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BALL SAVE', 0, 1);
});

// ---- enemies ----------------------------------------------------------------------------
sprite('bat', 56, 36, 4, 'Bat enemy, flapping (4 frames, looped)', (c, f) => {
  const open = [1, 0.4, -0.5, 0.4][f];
  c.fillStyle = '#1a1030'; batShape(c, 0, 4, 1.3, open);
  c.fillStyle = '#ff3a2a'; c.beginPath(); c.arc(-2.4, 1, 1.5, 0, PI * 2); c.arc(2.4, 1, 1.5, 0, PI * 2); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-2, 5); c.lineTo(-1, 8); c.lineTo(0, 5); c.moveTo(0, 5); c.lineTo(1, 8); c.lineTo(2, 5); c.fill();
}, { fps: 12 });
sprite('zombie', 40, 52, 4, 'Walking zombie enemy, facing right (flipped to walk left). 4 walk frames, looped', (c, f) => {
  const step = [0, 1, 0, -1][f];
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(0, 23, 13, 3.5, 0, 0, PI * 2); c.fill();
  c.strokeStyle = '#3a2a4a'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-3, 8); c.lineTo(-3 + step * 4, 22); c.moveTo(3, 8); c.lineTo(3 - step * 4, 22); c.stroke();
  c.fillStyle = '#4a6a3a'; roundRect(c, -8, -8, 16, 20, 4); c.fill();
  c.fillStyle = '#2a1a10'; c.fillRect(-8, 4, 16, 3);
  c.fillStyle = C.skin; c.beginPath(); c.arc(1, -15, 8, 0, PI * 2); c.fill();
  c.fillStyle = '#ff5a3a'; c.beginPath(); c.arc(4, -16, 1.6, 0, PI * 2); c.arc(-1, -16, 1.2, 0, PI * 2); c.fill();
  c.strokeStyle = '#3a1a10'; c.lineWidth = 1; c.beginPath(); c.moveTo(-1, -11); c.lineTo(6, -11); c.stroke();
  c.strokeStyle = C.skin; c.lineWidth = 4;
  c.beginPath(); c.moveTo(4, -4); c.lineTo(17, -6 + step); c.moveTo(4, 1); c.lineTo(16, 0 - step); c.stroke();
}, { fps: 6 });
sprite('witch', 70, 56, 4, 'Witch on a broomstick, flying right (flipped to fly left). 4 frames: cloak and broom flutter', (c, f) => {
  const bob = [0, -1.5, 0, 1.5][f];
  c.save(); c.translate(0, bob);
  c.strokeStyle = '#7a5a2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-26, 10); c.lineTo(24, 4); c.stroke();
  c.fillStyle = '#c89a4a'; c.beginPath(); c.moveTo(-26, 10); c.lineTo(-36, 3 + f); c.lineTo(-38, 10); c.lineTo(-36, 17 - f); c.closePath(); c.fill();
  c.fillStyle = '#1a0f2a'; c.beginPath(); c.moveTo(-14, 8); c.quadraticCurveTo(-22 - f * 2, -2, -12, -8); c.lineTo(6, -4); c.lineTo(8, 7); c.closePath(); c.fill();
  c.fillStyle = C.skin; c.beginPath(); c.arc(6, -10, 6, 0, PI * 2); c.fill();
  c.beginPath(); c.moveTo(11, -10); c.lineTo(16, -7); c.lineTo(11, -7); c.fill();
  c.fillStyle = '#ff3a2a'; c.beginPath(); c.arc(8, -11, 1.3, 0, PI * 2); c.fill();
  c.fillStyle = '#1a0f2a'; c.beginPath(); c.moveTo(-6, -14); c.lineTo(16, -14); c.lineTo(4, -32); c.lineTo(2, -22); c.closePath(); c.fill();
  c.fillStyle = '#5a2a8a'; c.fillRect(-2, -16, 14, 3);
  c.restore();
}, { fps: 8 });
sprite('lich', 110, 110, 4, 'The Bell Lich, the Bell Tower boss: a horned skull in a hood with green eyes. Frames 1-2: idle, 3: hurt, 4: enraged', (c, f) => {
  const hurt = f === 2, rage = f === 3;
  glow(c, 54, rage ? 'rgba(255,60,40,A)' : 'rgba(125,255,58,A)', f === 1 ? 0.5 : 0.35);
  c.fillStyle = '#140a1e'; c.beginPath(); c.moveTo(0, -48); c.quadraticCurveTo(42, -40, 44, 10); c.lineTo(36, 46); c.lineTo(-36, 46); c.lineTo(-44, 10); c.quadraticCurveTo(-42, -40, 0, -48); c.fill();
  c.strokeStyle = '#4a2a6a'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#d8ccb0';
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 18, -26); c.quadraticCurveTo(s * 46, -40, s * 40, -54); c.quadraticCurveTo(s * 36, -40, s * 12, -18); c.closePath(); c.fill(); }
  c.fillStyle = hurt ? '#ffffff' : C.bone; c.beginPath(); c.arc(0, -4, 24, 0, PI * 2); c.fill(); c.fillRect(-14, 14, 28, 14);
  c.fillStyle = '#0a0612'; c.beginPath(); c.arc(-10, -4, 7.5, 0, PI * 2); c.arc(10, -4, 7.5, 0, PI * 2); c.fill();
  c.fillStyle = rage ? '#ff3a2a' : C.ooze; c.beginPath(); c.arc(-10, -3, 3.2 + (f === 1 ? 0.8 : 0), 0, PI * 2); c.arc(10, -3, 3.2 + (f === 1 ? 0.8 : 0), 0, PI * 2); c.fill();
  c.fillStyle = '#0a0612'; c.beginPath(); c.moveTo(0, 6); c.lineTo(-4, 12); c.lineTo(4, 12); c.closePath(); c.fill();
  for (let i = -3; i <= 3; i++) c.fillRect(i * 4 - 1, 18, 2, 9);
  if (hurt) { c.strokeStyle = '#3a1a2a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(4, -26); c.lineTo(-2, -14); c.lineTo(5, -8); c.stroke(); }
  c.strokeStyle = '#9aa0ad'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 28); c.lineTo(0, 38); c.stroke();
  c.fillStyle = '#b08a4a'; c.beginPath(); c.moveTo(-6, 38); c.lineTo(6, 38); c.lineTo(8, 48); c.lineTo(-8, 48); c.closePath(); c.fill();
}, { fps: 3 });
sprite('poof', 70, 70, 6, 'An enemy bursting: green smoke and bones (6 frames, played once)', (c, f) => {
  const k = f / 5;
  c.globalAlpha = 1 - k * 0.8;
  const r = rand(5);
  for (let i = 0; i < 9; i++) { const a = i * 0.7, d = 4 + k * 16; c.fillStyle = i % 2 ? 'rgba(125,255,58,0.7)' : 'rgba(180,200,160,0.6)'; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, 5 + r() * 4 + k * 4, 0, PI * 2); c.fill(); }
  c.fillStyle = C.bone;
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4, d = 4 + k * 22; c.save(); c.translate(Math.cos(a) * d, Math.sin(a) * d); c.rotate(a + k * 4); c.fillRect(-5, -1.2, 10, 2.4); c.beginPath(); c.arc(-5, 0, 2, 0, PI * 2); c.arc(5, 0, 2, 0, PI * 2); c.fill(); c.restore(); }
}, { fps: 14 });
sprite('soul', 24, 24, 2, 'A soul (the currency for upgrades). 2 frames, flickering', (c, f) => {
  glow(c, 12, 'rgba(160,230,255,A)', 0.7);
  c.fillStyle = f ? '#e8fbff' : '#b8ecff';
  c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(7, -2, 5, 4); c.quadraticCurveTo(2, 9, 0, 6); c.quadraticCurveTo(-2, 9, -5, 4); c.quadraticCurveTo(-7, -2, 0, -9); c.fill();
  c.fillStyle = '#1a3a5a'; c.beginPath(); c.arc(-2, 0, 1.3, 0, PI * 2); c.arc(2, 0, 1.3, 0, PI * 2); c.fill();
}, { fps: 6 });

// ---- ball, plunger, slime, decor ------------------------------------------------------------
sprite('ball', 30, 30, 1, 'The steel ball', c => {
  const g = c.createRadialGradient(-4, -5, 1, 0, 0, 13);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#d5d9e3'); g.addColorStop(0.85, '#6b7080'); g.addColorStop(1, '#3a3d48');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 13, 0, PI * 2); c.fill();
});
sprite('ball_glow', 52, 52, 1, 'Green glow drawn under a fast ball', c => glow(c, 25, 'rgba(125,255,58,A)', 0.55));
sprite('plunger', 34, 68, 2, 'The plunger; its top edge is the face the ball sits on. Frame 1: resting, 2: pulled', (c, f) => {
  const h = 68, w = 34;
  c.strokeStyle = '#9aa0ad'; c.lineWidth = 2; c.beginPath();
  const coils = f ? 9 : 7; for (let i = 0; i <= coils * 2; i++) c.lineTo(i % 2 ? 9 : -9, 10 + (h - 12) * i / (coils * 2)); c.stroke();
  c.fillStyle = '#5c6170'; c.fillRect(-3, 0, 6, h);
  c.fillStyle = f ? '#ffb15a' : C.lantern; c.fillRect(-w / 2 + 3, 0, w - 6, 8);
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(-w / 2 + 3, 0, w - 6, 2);
}, { anchor: [0.5, 0] });
sprite('slime', 36, 120, 1, 'Flowing green slime: a tile that repeats top to bottom with no seam; the game scrolls it down the outlanes', c => {
  const r = rand(31), blobs = [];
  for (let i = 0; i < 14; i++) blobs.push([(r() - 0.5) * 18, (r() - 0.5) * 120, 4 + r() * 6]);
  c.fillStyle = 'rgba(80,200,40,0.3)'; c.fillRect(-9, -60, 18, 120);
  for (const dy of [-120, 0, 120]) for (const [x, y, rr] of blobs) {
    c.fillStyle = 'rgba(125,255,58,0.55)'; c.beginPath(); c.ellipse(x, y + dy, rr * 0.7, rr * 1.6, 0, 0, PI * 2); c.fill();
    c.fillStyle = 'rgba(220,255,200,0.6)'; c.beginPath(); c.arc(x - rr * 0.2, y + dy - rr * 0.5, rr * 0.25, 0, PI * 2); c.fill();
  }
});
sprite('eyeball', 24, 24, 4, 'Decor: an eyeball in the wall that looks around (ahead, left, right, blink)', (c, f) => {
  c.fillStyle = '#2a1430'; c.beginPath(); c.arc(0, 0, 11.5, 0, PI * 2); c.fill();
  eyeball(c, 10, [0, -0.9, 0.9, 0][f], 0.1, f === 3);
}, { fps: 1.5 });
sprite('gargoyle', 64, 64, 4, 'Decor: a stone gargoyle crouched on a ledge (anchored at its feet). Frame 1: wings folded, 2-4: wings spreading (looped slowly)', (c, f) => {
  c.translate(0, -31);
  const sp = [0, 0.6, 0.9, 0.75][f];
  c.fillStyle = '#5a5a62';
  for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 8, 6); c.lineTo(d * (14 + 16 * sp), -14 - 10 * sp); c.lineTo(d * (10 + 6 * sp), 10); c.closePath(); c.fill(); }
  c.fillStyle = '#6e6e78'; c.fillRect(-12, 0, 24, 20); c.beginPath(); c.arc(0, -4, 10, 0, PI * 2); c.fill();
  c.fillStyle = '#ff5a2a'; c.fillRect(-6, -7, 4, 3); c.fillRect(2, -7, 4, 3);
  c.fillStyle = '#44444c'; c.fillRect(-18, 20, 36, 10);
}, { fps: 2, anchor: [0.5, 1] });
sprite('crow', 48, 44, 2, 'Decor: a crow perched on a ledge (anchored at its feet). Frame 1: sitting, 2: cawing', (c, f) => {
  c.translate(0, -22);
  c.fillStyle = '#1a1622'; c.beginPath(); c.ellipse(0, 6, 14, 10, -0.3, 0, PI * 2); c.fill();
  c.beginPath(); c.arc(10, -6, 7, 0, PI * 2); c.fill();
  c.fillStyle = '#3a3a3a'; c.beginPath(); c.moveTo(16, -7); c.lineTo(24, f ? -10 : -6); c.lineTo(16, -3); c.closePath(); c.fill();
  c.fillStyle = '#ff3a2a'; c.fillRect(11, -8, 2, 2);
  c.strokeStyle = '#2a2420'; c.lineWidth = 2; c.beginPath(); c.moveTo(-2, 15); c.lineTo(-2, 22); c.moveTo(4, 15); c.lineTo(4, 22); c.stroke();
}, { fps: 1, anchor: [0.5, 1] });
sprite('lantern', 32, 60, 2, 'Decor: a hanging lantern (anchored at the top of its chain). Frame 1: green flame, 2: orange flame', (c, f) => {
  c.translate(0, 30);
  glow(c, 20, f ? 'rgba(255,138,30,A)' : 'rgba(125,255,58,A)', 0.4);
  c.strokeStyle = '#2a2a30'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -12); c.stroke();
  c.fillStyle = '#2a2a30'; c.fillRect(-10, -12, 20, 30);
  c.fillStyle = f ? '#ff9a3a' : '#7dff3a'; c.fillRect(-7, -8, 14, 22);
}, { anchor: [0.5, 0] });
sprite('grave_arm', 100, 100, 8, 'The Crypt\'s open grave, with a zombie arm bursting out: frame 1 at rest, 2-8 the arm rising and waving', (c, f) => {
  const rise = [0, 0.25, 0.55, 0.85, 1, 1, 0.9, 0.5][f], wave = [0, 0, 0, 0.1, -0.25, 0.25, -0.15, 0][f];
  c.scale(100 / 120, 100 / 120);
  tombstone(c, 0, -26, 34, 40, 1, f >= 3 ? 'BOO' : 'RIP');
  c.fillStyle = '#050208'; c.fillRect(-32, 0, 64, 24); c.strokeStyle = '#6b4a2a'; c.lineWidth = 3; c.strokeRect(-32, 0, 64, 24);
  c.fillStyle = 'rgba(125,255,58,0.3)'; c.fillRect(-28, 17, 56, 5);
  if (rise > 0) {
    c.save(); c.translate(0, 14); c.rotate(wave);
    const h = 44 * rise;
    c.fillStyle = C.skin; roundRect(c, -5, -h, 10, h, 4); c.fill();
    c.fillStyle = '#5a3a2a'; c.fillRect(-6, -h * 0.35, 12, h * 0.35);
    c.translate(0, -h); c.fillStyle = C.skin; c.beginPath(); c.arc(0, -3, 7, 0, PI * 2); c.fill();
    c.strokeStyle = C.skin; c.lineWidth = 3; c.lineCap = 'round';
    for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 2.5, -6); c.lineTo(k * 4, -14 - (k === 0 ? 3 : 0)); c.stroke(); }
    c.restore();
    c.fillStyle = '#6b4a2a';
    for (let k = 0; k < 6; k++) { const a = -PI / 2 + (k - 2.5) * 0.45, d = 18 + rise * 18; c.beginPath(); c.arc(Math.cos(a) * d, 8 + Math.sin(a) * d * 0.6, 2.2, 0, PI * 2); c.fill(); }
  }
});

// ---- ui -----------------------------------------------------------------------------------
sprite('logo', 380, 143, 1, 'The game logo', c => {
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '27px Creepster'; c.fillStyle = C.lantern; c.shadowColor = '#000'; c.shadowBlur = 5; c.fillText('EXTREME', 0, -40);
  c.font = '45px Creepster'; c.fillStyle = C.ooze; c.shadowColor = C.ooze; c.shadowBlur = 10; c.fillText('PINBALL', 0, -2);
  c.font = '36px Creepster'; c.fillStyle = '#ff3a2a'; c.shadowColor = '#000'; c.shadowBlur = 5; c.fillText('CARNAGE', 0, 40);
  c.shadowBlur = 0; c.fillStyle = C.ooze;
  [[-70, 16, 12], [-18, 16, 19], [64, 16, 9]].forEach(([x, y, l]) => { c.fillRect(x - 1.5, y, 3, l); c.beginPath(); c.arc(x, y + l, 2.6, 0, PI * 2); c.fill(); });
});
sprite('card', 400, 260, 1, 'Panel behind menus and messages (stretched to fit)', c => {
  c.fillStyle = 'rgba(10,5,20,0.92)'; roundRect(c, -198, -126, 396, 252, 14); c.fill();
  c.strokeStyle = C.lantern; c.lineWidth = 2.5; c.stroke();
  c.strokeStyle = 'rgba(255,138,30,0.3)'; c.lineWidth = 1; roundRect(c, -191, -119, 382, 238, 9); c.stroke();
  c.fillStyle = 'rgba(125,255,58,0.7)';
  for (const [x, l] of [[-150, 8], [-40, 13], [90, 6], [160, 10]]) { c.fillRect(x - 1.5, -126, 3, l); c.beginPath(); c.arc(x, -126 + l, 2.5, 0, PI * 2); c.fill(); }
});
sprite('button', 290, 60, 2, 'Menu button. Frame 1: normal, 2: pressed or highlighted', (c, f) => {
  const g = c.createLinearGradient(0, -30, 0, 30);
  g.addColorStop(0, f ? '#5a2a0a' : '#2a1846'); g.addColorStop(1, f ? '#3b1d0a' : '#160c28');
  c.fillStyle = g; roundRect(c, -142, -27, 284, 54, 12); c.fill();
  c.strokeStyle = f ? C.lantern : '#7a65a0'; c.lineWidth = 2.5; c.stroke();
});
sprite('banner', 400, 90, 1, 'Banner behind big messages (BALL LOST, MISSION COMPLETE...)', c => {
  c.fillStyle = 'rgba(10,5,20,0.88)'; roundRect(c, -197, -42, 394, 84, 12); c.fill();
  c.strokeStyle = C.ooze; c.lineWidth = 3; c.stroke();
});
sprite('topbar', 540, 150, 1, 'Top bar above the table on tall phones (stretched to the screen width)', c => {
  c.translate(-270, -75);
  const g = c.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, '#1d0f38'); g.addColorStop(1, '#0d0618');
  c.fillStyle = g; c.fillRect(0, 0, 540, 150);
  c.fillStyle = C.lantern; c.fillRect(0, 147, 540, 3);
  c.fillStyle = '#06030c';
  for (let x = 4; x < 540; x += 11) { c.fillRect(x, 132, 2, 15); c.beginPath(); c.moveTo(x - 2, 132); c.lineTo(x + 1, 126); c.lineTo(x + 4, 132); c.closePath(); c.fill(); }
  c.fillRect(0, 138, 540, 2);
});
sprite('upgrade_icons', 64, 64, 6, 'Upgrade icons, in order: Bone Flippers, Grave Ward, Kickback, Soul Surge, Heavy Hex, Bloody Bumpers', (c, f) => {
  c.fillStyle = '#1d1430'; c.beginPath(); c.arc(0, 0, 30, 0, PI * 2); c.fill(); c.strokeStyle = C.lantern; c.lineWidth = 2; c.stroke();
  c.save();
  if (f === 0) { c.rotate(-0.4); c.scale(0.5, 0.5); c.translate(-36, 0); flipper(c, 1, true); }
  if (f === 1) { c.fillStyle = C.ooze; c.beginPath(); c.moveTo(0, -20); c.lineTo(16, -12); c.lineTo(14, 8); c.lineTo(0, 20); c.lineTo(-14, 8); c.lineTo(-16, -12); c.closePath(); c.fill(); c.fillStyle = '#1d1430'; c.fillRect(-2, -12, 4, 22); c.fillRect(-9, -5, 18, 4); }
  if (f === 2) { c.fillStyle = C.lantern; c.beginPath(); c.moveTo(0, -20); c.lineTo(14, 0); c.lineTo(5, 0); c.lineTo(5, 18); c.lineTo(-5, 18); c.lineTo(-5, 0); c.lineTo(-14, 0); c.closePath(); c.fill(); }
  if (f === 3) { c.scale(1.6, 1.6); c.translate(-4, 0); for (const dx of [0, 7]) { c.save(); c.translate(dx, 0); c.fillStyle = '#b8ecff'; c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(7, -2, 5, 4); c.quadraticCurveTo(2, 9, 0, 6); c.quadraticCurveTo(-2, 9, -5, 4); c.quadraticCurveTo(-7, -2, 0, -9); c.fill(); c.restore(); } }
  if (f === 4) { c.strokeStyle = '#c070ff'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 5; i++) { const a = -PI / 2 + i * 4 * PI / 5; c.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); } c.stroke(); }
  if (f === 5) { c.fillStyle = C.blood; c.beginPath(); c.moveTo(0, -20); c.quadraticCurveTo(14, 0, 10, 10); c.arc(0, 8, 10, 0.2, PI - 0.2); c.quadraticCurveTo(-14, 0, 0, -20); c.fill(); }
  c.restore();
});

// ---- the art around each zone: one transparent PNG per zone, drawn over the floor --------------
// It sits along the walls, in the corners the ball can't reach, and across the top of each zone.
function frame(zoneId, what, draw) {
  const cv = createCanvas(540 * SC, 960 * SC), c = cv.getContext('2d');
  c.scale(SC, SC); draw(c);
  const file = `frame-${zoneId}.png`;
  fs.writeFileSync(path.join(outDir, file), cv.toBuffer('image/png'));
  manifest.frames = manifest.frames || {};
  manifest.frames[zoneId] = file;
  listRows.push(`| ${file} | 1080 x 1920 | 1 | ${what} (transparent except the art; drawn over that zone's floor, under everything that moves) |`);
}
function skull(c, x, y, s, a = 1) {
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= a;
  c.fillStyle = '#e6dcc4'; c.beginPath(); c.arc(0, -2, 8, PI, 0); c.lineTo(6, 6); c.lineTo(-6, 6); c.closePath(); c.fill();
  c.fillRect(-4, 5, 8, 4);
  c.fillStyle = '#1a1022'; c.beginPath(); c.arc(-3.2, -1, 2.4, 0, PI * 2); c.arc(3.2, -1, 2.4, 0, PI * 2); c.fill();
  c.beginPath(); c.moveTo(0, 2); c.lineTo(-1.3, 4.5); c.lineTo(1.3, 4.5); c.closePath(); c.fill();
  c.strokeStyle = '#1a1022'; c.lineWidth = 0.8; for (let i = -2; i <= 2; i += 2) { c.beginPath(); c.moveTo(i, 6.5); c.lineTo(i, 9); c.stroke(); }
  c.restore();
}
function bone(c, x1, y1, x2, y2, w) {
  c.save(); c.strokeStyle = '#d8ccb0'; c.lineCap = 'round'; c.lineWidth = w;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.fillStyle = '#d8ccb0';
  const a = Math.atan2(y2 - y1, x2 - x1), n = [Math.cos(a + PI / 2), Math.sin(a + PI / 2)];
  for (const [x, y] of [[x1, y1], [x2, y2]]) for (const k of [-1, 1]) { c.beginPath(); c.arc(x + n[0] * k * w * 0.55, y + n[1] * k * w * 0.55, w * 0.7, 0, PI * 2); c.fill(); }
  c.restore();
}
function pillar(c, x, y, w, h, tint = '#3b2d55') {
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, '#120a1c'); g.addColorStop(0.45, tint); g.addColorStop(1, '#0c0614');
  c.fillStyle = g; c.fillRect(x - w / 2, y, w, h);
  c.fillStyle = '#4a3c66'; c.fillRect(x - w / 2 - 3, y, w + 6, 6); c.fillRect(x - w / 2 - 3, y + h - 6, w + 6, 6);
  c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1;
  for (let yy = y + 16; yy < y + h - 8; yy += 18) { c.beginPath(); c.moveTo(x - w / 2, yy); c.lineTo(x + w / 2, yy); c.stroke(); }
}
function gargoyle(c, x, y, s, flip = 1) {
  c.save(); c.translate(x, y); c.scale(s * flip, s);
  c.fillStyle = '#2a2236';
  c.beginPath(); c.moveTo(-14, 18); c.lineTo(-10, 0); c.quadraticCurveTo(-8, -14, 2, -16); c.lineTo(10, -22); c.lineTo(9, -13);
  c.quadraticCurveTo(16, -8, 14, 2); c.lineTo(18, 6); c.lineTo(12, 8); c.lineTo(12, 18); c.closePath(); c.fill();
  // a wing
  c.beginPath(); c.moveTo(-8, -4); c.quadraticCurveTo(-30, -26, -34, -8); c.lineTo(-26, -10); c.lineTo(-24, 0); c.lineTo(-16, -4); c.closePath(); c.fill();
  c.fillStyle = '#ff8a1e'; c.beginPath(); c.arc(8, -10, 1.8, 0, PI * 2); c.fill();
  c.strokeStyle = '#4a3c66'; c.lineWidth = 1; c.beginPath(); c.moveTo(-14, 18); c.lineTo(12, 18); c.stroke();
  c.restore();
}
function candleStick(c, x, y, h = 20) {
  c.fillStyle = '#e8dcc0'; c.fillRect(x - 3, y - h, 6, h);
  c.fillStyle = 'rgba(200,190,170,0.8)'; c.fillRect(x - 5, y - 2, 10, 4);
  const fg = c.createRadialGradient(x, y - h - 5, 1, x, y - h - 5, 12); fg.addColorStop(0, 'rgba(255,200,90,0.95)'); fg.addColorStop(1, 'rgba(255,138,30,0)');
  c.fillStyle = fg; c.beginPath(); c.arc(x, y - h - 5, 12, 0, PI * 2); c.fill();
  c.fillStyle = '#fff3c0'; c.beginPath(); c.ellipse(x, y - h - 4, 2, 4, 0, 0, PI * 2); c.fill();
}
function chain(c, x, y0, y1) {
  c.save(); c.strokeStyle = '#6a6474'; c.lineWidth = 1.6;
  for (let y = y0, i = 0; y < y1; y += 7, i++) { c.beginPath(); if (i % 2) c.ellipse(x, y, 1.6, 4, 0, 0, PI * 2); else c.ellipse(x, y, 3.2, 4, 0, 0, PI * 2); c.stroke(); }
  c.restore();
}
function ivy(c, x, y0, y1, seed) {
  const r = rand(seed);
  c.save(); c.strokeStyle = '#1f4a14'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y0);
  for (let y = y0; y < y1; y += 10) c.lineTo(x + (r() - 0.5) * 6, y); c.stroke();
  for (let y = y0; y < y1; y += 14) { c.fillStyle = r() > 0.5 ? '#2f7a18' : '#235c12'; c.beginPath(); c.ellipse(x + (r() - 0.5) * 10, y, 4, 2.5, r() * PI, 0, PI * 2); c.fill(); }
  c.restore();
}
// a carved band across the top of a zone, with the zone's name on a small plaque in the corner
function zoneBand(c, name, tint) {
  const g = c.createLinearGradient(0, 0, 0, 26); g.addColorStop(0, 'rgba(8,4,14,0.85)'); g.addColorStop(1, 'rgba(8,4,14,0)');
  c.fillStyle = g; c.fillRect(0, 0, 540, 26);
  c.fillStyle = tint; c.fillRect(0, 0, 540, 3);
  for (let x = 18; x < 540; x += 36) { c.fillStyle = 'rgba(239,230,208,0.25)'; c.beginPath(); c.moveTo(x - 6, 3); c.lineTo(x, 11); c.lineTo(x + 6, 3); c.closePath(); c.fill(); }
}
function plaque(c, x, y, text, color) {
  c.fillStyle = 'rgba(20,12,30,0.9)'; roundRect(c, x - 46, y - 10, 92, 20, 4); c.fill();
  c.strokeStyle = color; c.lineWidth = 1.2; roundRect(c, x - 46, y - 10, 92, 20, 4); c.stroke();
  c.font = '11px Oswald'; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + 1);
}

frame('tower', 'Art around the Bell Tower: gargoyles and bells in the top corners, chains and ivy down the walls', c => {
  // the dark corners above the curved top rail
  for (const fl of [1, -1]) {
    c.save(); if (fl < 0) { c.translate(540, 0); c.scale(-1, 1); }
    c.fillStyle = 'rgba(10,6,16,0.92)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(150, 0); c.quadraticCurveTo(40, 40, 8, 200); c.lineTo(0, 200); c.closePath(); c.fill();
    c.fillStyle = '#241935'; for (let y = 8; y < 150; y += 20) for (let x = (y / 20 % 2) * 10; x < 100 - y * 0.6; x += 20) c.fillRect(x, y, 18, 18);
    c.restore();
  }
  gargoyle(c, 34, 66, 1.3, 1); gargoyle(c, 506, 66, 1.3, -1);
  // two bells hanging in the corners
  for (const x of [92, 448]) {
    chain(c, x, 0, 20);
    c.fillStyle = '#8a6a2a'; c.beginPath(); c.moveTo(x - 13, 40); c.quadraticCurveTo(x - 13, 18, x, 18); c.quadraticCurveTo(x + 13, 18, x + 13, 40); c.lineTo(x + 16, 44); c.lineTo(x - 16, 44); c.closePath(); c.fill();
    c.fillStyle = '#c9a24a'; c.fillRect(x - 13, 34, 26, 3);
  }
  ivy(c, 6, 260, 940, 31); ivy(c, 506, 280, 940, 37);
  chain(c, 6, 120, 250); chain(c, 534, 120, 250);
  plaque(c, 470, 948, 'BELL TOWER', 'rgba(255,90,60,0.85)');
});
frame('chapel', 'Art around the Chapel: stone pillars with candles down the walls, a gargoyle inside the rail\'s curve, a stained-glass band at the top', c => {
  zoneBand(c, 'THE CHAPEL', 'rgba(180,120,255,0.7)');
  // stained glass shards along the top band
  const cols = ['#5a2a8a', '#2f7a18', '#b8501a', '#8a1a2a', '#2a4a8a'];
  for (let x = 12, i = 0; x < 330; x += 22, i++) { c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.55; c.beginPath(); c.moveTo(x, 4); c.lineTo(x + 18, 4); c.lineTo(x + 9, 16); c.closePath(); c.fill(); }
  c.globalAlpha = 1;
  // candles on little ledges along the left wall
  for (const y of [120, 380, 620, 860]) { c.fillStyle = '#4a3c66'; c.fillRect(0, y, 14, 5); candleStick(c, 7, y, 14); }
  // inside the rail's curve and the corner under it: a gargoyle on a pillar
  pillar(c, 440, 214, 30, 40);
  gargoyle(c, 440, 196, 0.9, -1);
  c.save(); c.translate(440, 190); c.fillStyle = 'rgba(180,120,255,0.18)'; c.beginPath(); c.arc(0, 0, 52, PI, 2 * PI); c.fill(); c.restore();
  skull(c, 470, 274, 1.1, 0.8); skull(c, 420, 262, 0.9, 0.7);
  ivy(c, 506, 320, 950, 41);
  plaque(c, 470, 948, 'CHAPEL', 'rgba(180,120,255,0.9)');
});
frame('crypt', 'Art around the Crypt: bone columns down the walls, skull piles beside the chutes, an iron arch across the top', c => {
  zoneBand(c, 'THE CRYPT', 'rgba(125,255,58,0.6)');
  // skulls piled in the dark corners above the arch
  for (const [x, y, k] of [[30, 40, 1.2], [60, 58, 1.0], [24, 92, 0.9], [480, 40, 1.2], [450, 58, 1.0], [486, 92, 0.9]]) skull(c, x, y, k, 0.85);
  bone(c, 40, 120, 80, 80, 3); bone(c, 470, 120, 430, 80, 3);
  // bones stacked down the left wall
  for (let y = 90; y < 700; y += 46) { bone(c, 2, y, 12, y + 30, 3); skull(c, 7, y + 38, 0.55, 0.85); }
  // the dead corners under the chutes: piles of skulls and bones
  for (const fl of [1, -1]) {
    c.save(); if (fl < 0) { c.translate(510, 0); c.scale(-1, 1); }
    c.fillStyle = 'rgba(8,4,12,0.8)'; c.beginPath(); c.moveTo(10, 812); c.lineTo(96, 862); c.lineTo(100, 960); c.lineTo(10, 960); c.closePath(); c.fill();
    const r = rand(fl > 0 ? 51 : 53);
    for (let i = 0; i < 9; i++) { const x = 22 + r() * 64, y = 880 + r() * 70; if (y - 870 < (x - 10) * 0.55) continue; bone(c, x - 8, y + 4, x + 8, y - 2, 2.2); }
    skull(c, 34, 900, 1.2); skull(c, 58, 916, 1.0); skull(c, 28, 930, 0.9); skull(c, 72, 936, 1.1);
    candleStick(c, 46, 880, 16);
    c.restore();
  }
  plaque(c, 470, 70, 'THE CRYPT', 'rgba(125,255,58,0.85)');
});

// ---- where the decor eyeballs and the slime streams sit --------------------------------------
manifest.decor = {
  crypt:  [['eyeball', 40, 300], ['eyeball', 470, 140], ['eyeball', 255, 900]],
  chapel: [['eyeball', 40, 330], ['eyeball', 470, 380], ['eyeball', 120, 120], ['eyeball', 30, 840], ['eyeball', 480, 840]],
  // a 4th number pins the frame (a lantern's colour); without it the sprite loops
  tower:  [['lantern', 46, 370, 0], ['lantern', 464, 370, 1], ['gargoyle', 34, 884], ['gargoyle', 476, 884],
           ['crow', 165, 126], ['crow', 345, 126]],
};
manifest.slime = {
  crypt:  [[32, 560, 712], [478, 560, 712]],
  chapel: [[32, 560, 960], [478, 560, 960]],
  tower:  [[32, 560, 960], [478, 560, 960]],
};

// ---- write the lists ---------------------------------------------------------------------------
fs.writeFileSync(path.join(outDir, 'sprites.js'),
`/* The Graveyard's art list, written by tools/make-placeholder-art.js.
 * Every picture is its own PNG in this folder. A sprite with several frames has them side by side,
 * left to right, each the same size. 'size' is how big one frame is drawn on the table, in
 * playfield units; the PNG is drawn at ${SC} pixels per unit (so a 30 x 30 sprite is a 60 x 60 PNG).
 * 'anchor' (default: the middle) is the point of the frame that sits on the part's position.
 * 'fps' is how fast a looping sprite animates. 'decor' and 'slime' say where the wall eyeballs
 * and the slime streams sit in each zone (in that zone's own coordinates).
 * To swap in new art, replace a PNG with one of the same pixel size and frame count.
 * Everything between the first { and the last } is plain JSON.
 */
var ART = typeof ART !== 'undefined' ? ART : {};
ART.graveyard =
${JSON.stringify(manifest, null, 2)}
;
if (typeof module !== 'undefined' && module.exports) module.exports = ART;
`);
// finished art: copy it over the placeholders and list it
const customDir = path.join(root, 'art', 'custom', 'graveyard');
const custom = fs.existsSync(customDir) ? fs.readdirSync(customDir).filter(f => f.endsWith('.png')).sort() : [];
for (const f of custom) fs.copyFileSync(path.join(customDir, f), path.join(outDir, f));
const customNote = custom.length ? `
## Finished art in use

These files are the owner's art, kept in \`art/custom/graveyard/\` and copied over the placeholders whenever the
placeholder art is redrawn. Sprites came from the owner's sheets (cut and scaled by \`tools/art-sheets.js fit\`);
zone floors, frames and ramps from the owner's zone pictures (\`tools/art-sheets.js zone\`); the Bell Tower's bell,
gargoyle, crow and lantern from the owner's free-layout props sheet (\`tools/art-sheets.js cut\`, all of its drawings
are in \`art/custom/tower-props/\`, most not placed yet):
${custom.map(f => '\`' + f + '\`').join(', ')}.
Every other file here is still placeholder art.
` : '';
fs.writeFileSync(path.join(outDir, 'ART-LIST.md'),
`# Graveyard art list

Every picture the Graveyard table uses is its own PNG in this folder, so each one can be swapped on its own.
Frames sit side by side, left to right, each the same size. Keep the pixel size and frame count the same when
you replace a file, and use a transparent background (the three backgrounds are the only solid pictures).
Light comes from the top left, and parts are seen from a little above, like a real table.

| File | Pixel size (all frames) | Frames | What it is |
|---|---|---|---|
${listRows.join('\n')}

How big each sprite is drawn, its anchor point and its animation speed are in \`sprites.js\` in this folder,
along with where the wall eyeballs and the slime streams sit.
${customNote}`);
console.log('Wrote', Object.keys(manifest.sprites).length, 'sprites and', Object.keys(manifest.backgrounds).length, 'backgrounds to www/art/graveyard');
