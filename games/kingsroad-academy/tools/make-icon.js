// Draws the launcher icon (original art) at every Android density, using the game's own piece painter.
// Run from the game folder: node tools/make-icon.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RES = path.resolve(__dirname, '../android/app/src/main/res');
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

// runs inside the game page, so makePieceSprite() from art.js is available
function drawIcon(N, mode) { // mode: 'square' | 'round' | 'fg' (adaptive foreground, transparent)
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d');
  const bg = () => {
    const g = x.createRadialGradient(N / 2, N * 0.4, 0, N / 2, N / 2, N * 0.75);
    g.addColorStop(0, '#6a3a1c'); g.addColorStop(0.6, '#3a1a0c'); g.addColorStop(1, '#160a04');
    x.fillStyle = g;
  };
  if (mode === 'round') { bg(); x.beginPath(); x.arc(N / 2, N / 2, N / 2, 0, 7); x.fill(); }
  if (mode === 'square') { bg(); x.beginPath(); x.roundRect(0, 0, N, N, N * 0.18); x.fill(); }
  // adaptive icons crop to the middle ~61%; legacy icons show ~80%
  const s = N * (mode === 'fg' ? 0.56 : 0.8);
  x.save(); x.translate(N / 2, N / 2);
  // warm glow
  const gl = x.createRadialGradient(0, 0, 0, 0, 0, s * 0.6);
  gl.addColorStop(0, 'rgba(255,200,110,0.5)'); gl.addColorStop(1, 'rgba(255,200,110,0)');
  x.fillStyle = gl; x.fillRect(-s, -s, s * 2, s * 2);
  // gold ring
  x.beginPath(); x.arc(0, 0, s * 0.46, 0, 7);
  const rg = x.createLinearGradient(0, -s / 2, 0, s / 2);
  rg.addColorStop(0, '#fff6d6'); rg.addColorStop(0.5, '#d9a440'); rg.addColorStop(1, '#8a5a18');
  x.lineWidth = s * 0.045; x.strokeStyle = rg; x.stroke();
  x.beginPath(); x.arc(0, 0, s * 0.43, 0, 7);
  const ig = x.createRadialGradient(0, -s * 0.1, 0, 0, 0, s * 0.45);
  ig.addColorStop(0, '#7a2a18'); ig.addColorStop(1, '#2a0a06');
  x.fillStyle = ig; x.fill();
  // the king, in boxwood
  const k = s * 0.78;
  x.drawImage(makePieceSprite('K', Math.round(k)), -k / 2, -k / 2 - s * 0.02, k, k);
  x.restore();
  return c;
}

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.goto('file://' + path.resolve(__dirname, '../www/index.html'));
  await pg.waitForTimeout(300);
  await pg.addScriptTag({ content: drawIcon.toString() });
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
