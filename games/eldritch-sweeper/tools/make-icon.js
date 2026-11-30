// Draws the launcher icon (original art) at every Android density, using the browser's canvas.
// Run from the game folder: node tools/make-icon.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RES = path.resolve(__dirname, '../android/app/src/main/res');
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const drawFn = `
function wardPath(x, r) { // the game's ward sigil (same shape as wardPath in art.js)
  const TAU = Math.PI * 2;
  x.beginPath(); x.arc(0, 0, r, 0, TAU);
  x.moveTo(r * 0.8, 0); x.arc(0, 0, r * 0.8, 0, TAU);
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + TAU / 16; x.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + k * TAU / 5, ca = Math.cos(a), sa = Math.sin(a);
    x.moveTo(ca * r * 0.16, sa * r * 0.16); x.lineTo(ca * r * 0.64, sa * r * 0.64);
    for (const sd of [-1, 1]) { const b = a + sd * 0.62; x.moveTo(ca * r * 0.42, sa * r * 0.42); x.lineTo(ca * r * 0.42 + Math.cos(b) * r * 0.2, sa * r * 0.42 + Math.sin(b) * r * 0.2); }
    x.moveTo(ca * r * 0.64 + r * 0.06, sa * r * 0.64); x.arc(ca * r * 0.64, sa * r * 0.64, r * 0.06, 0, TAU);
  }
  x.moveTo(r * 0.16, 0); x.arc(0, 0, r * 0.16, 0, TAU);
}
function drawIcon(N, mode) { // mode: 'square' | 'round' | 'fg' (adaptive foreground, transparent) | 'bg'
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d');
  const bg = () => {
    const g = x.createRadialGradient(N / 2, N * 0.42, 0, N / 2, N / 2, N * 0.72);
    g.addColorStop(0, '#1e4a48'); g.addColorStop(0.55, '#0e2226'); g.addColorStop(1, '#05090d');
    x.fillStyle = g;
  };
  if (mode === 'round') { bg(); x.beginPath(); x.arc(N / 2, N / 2, N / 2, 0, 7); x.fill(); }
  if (mode === 'square') { bg(); x.beginPath(); x.roundRect(0, 0, N, N, N * 0.18); x.fill(); }
  if (mode === 'bg') { bg(); x.fillRect(0, 0, N, N); return c; }
  const s = N * (mode === 'fg' ? 0.5 : 0.74); // adaptive icons crop to the middle ~61%
  x.save(); x.translate(N / 2, N / 2);
  // a carved slate tile
  const w = s * 0.86;
  x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = s * 0.08; x.shadowOffsetY = s * 0.04;
  x.beginPath(); x.roundRect(-w / 2, -w / 2, w, w, w * 0.12);
  const tg = x.createLinearGradient(-w / 2, -w / 2, w / 2, w / 2); tg.addColorStop(0, '#6a7a80'); tg.addColorStop(0.5, '#3a4850'); tg.addColorStop(1, '#1c242a');
  x.fillStyle = tg; x.fill(); x.shadowBlur = 0; x.shadowOffsetY = 0;
  x.lineWidth = w * 0.03; x.strokeStyle = 'rgba(255,255,255,0.18)'; x.stroke();
  // the glowing ward
  x.lineCap = 'round';
  x.shadowColor = '#7ff0dc'; x.shadowBlur = s * 0.12;
  x.strokeStyle = '#7ff0dc'; x.lineWidth = s * 0.045; wardPath(x, w * 0.36); x.stroke();
  x.shadowBlur = 0; x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = s * 0.015; wardPath(x, w * 0.36); x.stroke();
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
