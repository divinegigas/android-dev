// Draws Soulbreaker's launcher icon (original art: a blazing ball breaking a red brick over the angel's golden
// shield and the fire) at every Android density. Uses @napi-rs/canvas, since this cloud computer has no Chromium.
// Run from the game folder:  NODE_PATH=/opt/node-tools/node_modules node tools/make-icon.js
'use strict';
const { createCanvas } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path');
const RES = path.resolve(__dirname, '../android/app/src/main/res');
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const BG = '#2a0408';   // matches values/ic_launcher_background.xml

function drawIcon(N, mode) { // mode: 'square' | 'round' | 'fg' (adaptive foreground, transparent)
  const c = createCanvas(N, N);
  const x = c.getContext('2d');
  const bg = () => {
    const g = x.createLinearGradient(0, 0, 0, N);
    g.addColorStop(0, '#3a1430'); g.addColorStop(0.55, '#1a0610'); g.addColorStop(1, '#5a0c04');
    return g;
  };
  if (mode === 'round') { x.fillStyle = bg(); x.beginPath(); x.arc(N / 2, N / 2, N / 2, 0, Math.PI * 2); x.fill(); x.save(); x.clip(); }
  if (mode === 'square') { x.fillStyle = bg(); x.beginPath(); x.roundRect(0, 0, N, N, N * 0.18); x.fill(); x.save(); x.clip(); }
  if (mode === 'fg') x.save();
  // adaptive icons show the middle ~61%; legacy icons show it all
  const s = N * (mode === 'fg' ? 0.6 : 0.92);
  x.translate(N / 2, N / 2);
  const u = s / 100;            // the art below is drawn on a 100 x 100 grid centred on 0,0
  // fire along the bottom
  const fg = x.createLinearGradient(0, 18 * u, 0, 50 * u);
  fg.addColorStop(0, 'rgba(255,90,0,0)'); fg.addColorStop(0.5, 'rgba(255,110,10,0.9)'); fg.addColorStop(1, 'rgba(255,200,60,1)');
  x.fillStyle = fg;
  x.beginPath(); x.moveTo(-60 * u, 60 * u); x.lineTo(-60 * u, 40 * u);
  for (let i = 0; i < 8; i++) {
    const a = -60 + i * 15, h = [16, 26, 14, 30, 18, 24, 12, 22][i];
    x.quadraticCurveTo((a + 3) * u, (40 - h * 0.5) * u, (a + 7.5) * u, (40 - h) * u);
    x.quadraticCurveTo((a + 12) * u, (40 - h * 0.5) * u, (a + 15) * u, 40 * u);
  }
  x.lineTo(60 * u, 60 * u); x.closePath(); x.fill();
  // the red brick, cracking
  const bx = -30 * u, by = -34 * u, bw = 60 * u, bh = 22 * u;
  const bgr = x.createLinearGradient(0, by, 0, by + bh); bgr.addColorStop(0, '#ff6a55'); bgr.addColorStop(0.45, '#c8161e'); bgr.addColorStop(1, '#4e0306');
  x.fillStyle = bgr; x.beginPath(); x.roundRect(bx, by, bw, bh, 4 * u); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(bx + 2 * u, by + 2 * u, bw - 4 * u, bh * 0.35);
  x.strokeStyle = '#1a0000'; x.lineWidth = 2.4 * u; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(-4 * u, by + bh); x.lineTo(-8 * u, by + 13 * u); x.lineTo(-1 * u, by + 9 * u); x.lineTo(-6 * u, by); x.stroke();
  x.beginPath(); x.moveTo(-1 * u, by + 9 * u); x.lineTo(14 * u, by + 5 * u); x.stroke();
  // shards flying
  x.fillStyle = '#ff5a3a';
  for (const [px, py, r] of [[-38, -40, 4], [36, -42, 3.5], [-26, -46, 3], [30, -30, 2.5]]) {
    x.beginPath(); x.moveTo((px - r) * u, py * u); x.lineTo(px * u, (py - r) * u); x.lineTo((px + r) * u, (py + r * 0.6) * u); x.closePath(); x.fill();
  }
  // the golden shield with wings
  const sy = 18 * u;
  x.fillStyle = 'rgba(255,248,230,0.9)';
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
    x.beginPath(); x.ellipse(sd * (30 + i * 5) * u, (sy - 4 * u - i * 4 * u), (9 - i * 1.5) * u, 3 * u, sd * (-0.5 - i * 0.2), 0, Math.PI * 2); x.fill();
  }
  const sg = x.createLinearGradient(0, sy, 0, sy + 10 * u);
  sg.addColorStop(0, '#fffbe2'); sg.addColorStop(0.35, '#f3c850'); sg.addColorStop(0.75, '#a6700e'); sg.addColorStop(1, '#5a3600');
  x.fillStyle = sg; x.beginPath(); x.roundRect(-30 * u, sy, 60 * u, 10 * u, 5 * u); x.fill();
  // the ball: the brightest thing
  const ballY = -4 * u;
  const glow = x.createRadialGradient(0, ballY, 0, 0, ballY, 26 * u);
  glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.3, 'rgba(255,236,180,0.7)'); glow.addColorStop(1, 'rgba(255,160,40,0)');
  x.fillStyle = glow; x.beginPath(); x.arc(0, ballY, 26 * u, 0, Math.PI * 2); x.fill();
  // its trail coming up from the shield
  x.fillStyle = 'rgba(255,240,200,0.5)';
  x.beginPath(); x.moveTo(-3 * u, ballY); x.lineTo(3 * u, ballY); x.lineTo(1 * u, sy - 2 * u); x.lineTo(-1 * u, sy - 2 * u); x.closePath(); x.fill();
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(0, ballY, 7 * u, 0, Math.PI * 2); x.fill();
  x.restore();
  if (mode !== 'fg') {
    x.strokeStyle = '#d6a640'; x.lineWidth = N * 0.025;
    x.beginPath();
    if (mode === 'round') x.arc(N / 2, N / 2, N / 2 - x.lineWidth / 2, 0, Math.PI * 2);
    else x.roundRect(x.lineWidth / 2, x.lineWidth / 2, N - x.lineWidth, N - x.lineWidth, N * 0.17);
    x.stroke();
  }
  return c;
}

for (const [d, k] of Object.entries(DENS)) {
  const dir = path.join(RES, 'mipmap-' + d);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), drawIcon(Math.round(48 * k), 'square').toBuffer('image/png'));
  fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), drawIcon(Math.round(48 * k), 'round').toBuffer('image/png'));
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), drawIcon(Math.round(108 * k), 'fg').toBuffer('image/png'));
}
fs.writeFileSync(path.join(RES, 'values', 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
// a big preview for checking by eye
const prev = process.argv[2];
if (prev) fs.writeFileSync(prev, drawIcon(512, 'square').toBuffer('image/png'));
console.log('icons written to', RES);
