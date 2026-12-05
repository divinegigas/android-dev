// Draws the launcher icon (original art) at every Android density, using the browser's canvas.
// The icon is a gold slot-reel window holding the Ra sun disk, drawn with the game's own symbol art from www/art.js.
// Run from the game folder: node tools/make-icon.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RES = path.resolve(__dirname, '../android/app/src/main/res');
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const art = fs.readFileSync(path.resolve(__dirname, '../www/art.js'), 'utf8');
const symbols = art.slice(art.indexOf('function shape('), art.indexOf('/** One symbol drawn'));

const drawFn = `
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
${symbols}
function drawIcon(N, mode) { // mode: 'square' | 'round' | 'fg' (adaptive foreground, transparent)
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d');
  const bg = () => { const g = x.createRadialGradient(N / 2, N * 0.4, 0, N / 2, N / 2, N * 0.75); g.addColorStop(0, '#2a4aa8'); g.addColorStop(0.6, '#10275e'); g.addColorStop(1, '#060c26'); x.fillStyle = g; };
  if (mode === 'round') { bg(); x.beginPath(); x.arc(N / 2, N / 2, N / 2, 0, TAU); x.fill(); }
  if (mode === 'square') { bg(); x.beginPath(); x.roundRect(0, 0, N, N, N * 0.18); x.fill(); }
  const s = N * (mode === 'fg' ? 0.52 : 0.78);
  x.save(); x.translate(N / 2, N / 2);
  // gold bezel
  x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = s * 0.06; x.shadowOffsetY = s * 0.03;
  x.beginPath(); x.roundRect(-s / 2, -s / 2, s, s, s * 0.14);
  x.fillStyle = lin(x, 0, -s / 2, 0, s / 2, ['#fff6c8', '#f6c64a', '#b07818', '#f9d76a', '#8a5a10']); x.fill();
  x.shadowBlur = 0; x.shadowOffsetY = 0;
  // the reel
  const r = s * 0.4;
  x.beginPath(); x.roundRect(-r, -r, r * 2, r * 2, s * 0.06);
  x.fillStyle = lin(x, 0, -r, 0, r, ['#5a3a1a', '#e9d6a6', '#fff6dc', '#e9d6a6', '#5a3a1a']); x.fill();
  x.lineWidth = s * 0.02; x.strokeStyle = '#5a3608'; x.stroke();
  x.save(); x.scale(r * 0.92, r * 0.92); SYMBOL_ART[7](x, ['#ff4a1e', '#fff2a0', '#6a0e00']); x.restore();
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
