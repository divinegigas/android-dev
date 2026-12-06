// Draws the launcher icon (original art) at every Android density, using the browser's canvas.
// Run from the game folder: node tools/make-icon.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RES = path.resolve(__dirname, '../android/app/src/main/res');
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const drawFn = `
function drawIcon(N, mode) { // mode: 'square' | 'round' | 'fg' (adaptive foreground, transparent) | 'bg'
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d');
  const bg = () => {
    const g = x.createRadialGradient(N / 2, N * 0.42, 0, N / 2, N / 2, N * 0.72);
    g.addColorStop(0, '#1d6a3c'); g.addColorStop(0.55, '#0a2a16'); g.addColorStop(1, '#04100a');
    x.fillStyle = g;
  };
  if (mode === 'round') { bg(); x.beginPath(); x.arc(N / 2, N / 2, N / 2, 0, 7); x.fill(); }
  if (mode === 'square') { bg(); x.beginPath(); x.roundRect(0, 0, N, N, N * 0.18); x.fill(); }
  if (mode === 'bg') { bg(); x.fillRect(0, 0, N, N); return c; }
  // adaptive icons crop to the middle ~61%; legacy icons show ~80%
  const s = N * (mode === 'fg' ? 0.5 : 0.74);
  x.save(); x.translate(N / 2, N / 2);
  // warm gold glow behind the card
  const fg = x.createRadialGradient(0, s * 0.2, 0, 0, s * 0.2, s * 0.75);
  fg.addColorStop(0, 'rgba(255,214,120,0.75)'); fg.addColorStop(1, 'rgba(255,200,80,0)');
  x.fillStyle = fg; x.fillRect(-s, -s, s * 2, s * 2);
  x.rotate(-12 * Math.PI / 180);
  const w = s * 0.62, h = s * 0.88;
  x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = s * 0.06; x.shadowOffsetY = s * 0.03;
  x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, w * 0.1);
  const cg = x.createLinearGradient(0, -h / 2, 0, h / 2); cg.addColorStop(0, '#c8102e'); cg.addColorStop(1, '#5a0010');
  x.fillStyle = cg; x.fill(); x.shadowBlur = 0; x.shadowOffsetY = 0;
  x.lineWidth = w * 0.06; x.strokeStyle = '#e8b850'; x.stroke();
  x.beginPath(); x.roundRect(-w / 2 + w * 0.1, -h / 2 + w * 0.1, w - w * 0.2, h - w * 0.2, w * 0.05);
  x.lineWidth = w * 0.02; x.stroke();
  // gold star
  const r = w * 0.36;
  x.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; x.lineTo(rr * Math.cos(a), rr * Math.sin(a)); }
  x.closePath();
  const gg = x.createLinearGradient(0, -r, 0, r); gg.addColorStop(0, '#fff1b0'); gg.addColorStop(0.55, '#e8b850'); gg.addColorStop(1, '#8c5a10');
  x.fillStyle = gg; x.fill(); x.lineWidth = w * 0.025; x.strokeStyle = '#3a0008'; x.stroke();
  // holly sprig on the top corner
  const leaf = (ang, col) => {
    x.save(); x.translate(-w * 0.34, -h * 0.4); x.rotate(ang); x.fillStyle = col;
    const L = w * 0.42, W2 = L * 0.32; x.beginPath(); x.moveTo(0, 0);
    for (let k = 1; k <= 3; k++) x.quadraticCurveTo(L * (k - 0.5) / 3, -W2 * 0.4, L * k / 3, -W2 * (k === 3 ? 0 : 1));
    for (let k = 3; k >= 1; k--) x.quadraticCurveTo(L * (k - 0.5) / 3, W2 * 0.4, L * (k - 1) / 3, k === 1 ? 0 : W2);
    x.fill(); x.restore();
  };
  leaf(0.1, '#1d8a3c'); leaf(1.4, '#16702f');
  for (const [dx, dy] of [[-0.02, 0.02], [0.06, -0.03], [0.03, 0.07]]) {
    x.fillStyle = '#e0142a'; x.beginPath(); x.arc(-w * 0.34 + dx * w, -h * 0.4 + dy * w, w * 0.07, 0, 7); x.fill();
  }
  x.restore();
  return c;
}`;

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.setContent('<html><body></body></html>');
  await pg.addScriptTag({ content: drawFn });
  const png = async (N, mode, file) => {
    const url = await pg.evaluate(([N, mode]) => drawIcon(N, mode).toDataURL('image/png'), [N, mode]);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  };
  for (const [d, k] of Object.entries(DENS)) {
    await png(Math.round(48 * k), 'square', `${RES}/mipmap-${d}/ic_launcher.png`);
    await png(Math.round(48 * k), 'round', `${RES}/mipmap-${d}/ic_launcher_round.png`);
    await png(Math.round(108 * k), 'fg', `${RES}/mipmap-${d}/ic_launcher_foreground.png`);
  }
  await png(512, 'square', path.resolve(__dirname, '../icon-512.png'));
  await b.close();
  console.log('icons written');
})();
