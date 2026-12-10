'use strict';
// Kingsroad Academy: how Hnefatafl looks. A Viking board of pale ash squares carved into a dark, iron-bound
// frame with a blue inlay; the throne (centre) and the four escape corners are dark, with a carved knot.
// Pieces are round domed playing pieces, like the glass and bone ones found in Viking graves:
//   'A' attackers   dark iron-blue glass
//   'd' defenders   pale bone
//   'k' the king    a taller bone piece wearing a golden horned helmet
// Loaded before art.js; everything here runs at draw time and uses art.js helpers (canvas, seeded).

const TAFL_CHARS = ['A', 'd', 'k'];
const TAFL_NAMES = { A: 'ATTACKER', d: 'DEFENDER', k: 'KING' };

/** The board for a tafl variant (VARIANTS.tafl or .brandubh), squares `sq` px, frame `fr`. */
function drawTaflBoard(V, orient, bw, fr, sq, dpr) {
  const G = V.grid, N = G.files, n = sq * N;
  const c = canvas(bw, bw), x = c.getContext('2d');
  // frame: dark stained wood with iron corner plates and a blue inlay line
  const fg = x.createLinearGradient(0, 0, bw, bw);
  fg.addColorStop(0, '#3a2a1e'); fg.addColorStop(0.5, '#221710'); fg.addColorStop(1, '#120c08');
  x.fillStyle = fg; x.fillRect(0, 0, bw, bw);
  const r = seeded(77);
  for (let i = 0; i < 30; i++) {
    x.strokeStyle = `rgba(255,220,170,${0.02 + r() * 0.04})`; x.lineWidth = (0.5 + r()) * dpr;
    const Y = r() * bw; x.beginPath(); x.moveTo(0, Y); x.bezierCurveTo(bw * 0.3, Y + (r() - 0.5) * 8 * dpr, bw * 0.7, Y + (r() - 0.5) * 8 * dpr, bw, Y); x.stroke();
  }
  // squares: pale ash, alternating a touch, each with a carved edge
  for (let cell = 0; cell < G.size; cell++) {
    let cx = cell % N, cy = Math.floor(cell / N);
    if (orient) { cx = N - 1 - cx; cy = N - 1 - cy; }
    const X = fr + cx * sq, Y = fr + (N - 1 - cy) * sq, sp = V.special[cell];
    if (sp) {
      const g = x.createLinearGradient(X, Y, X + sq, Y + sq);
      g.addColorStop(0, '#2f5d8c'); g.addColorStop(1, '#173556');
      x.fillStyle = g; x.fillRect(X, Y, sq, sq);
      // a carved knot: a ring with a cross through it (a sun cross on the throne, a ring on the corners)
      x.strokeStyle = 'rgba(200,230,255,0.75)'; x.lineWidth = Math.max(1, sq * 0.06);
      x.beginPath(); x.arc(X + sq / 2, Y + sq / 2, sq * 0.26, 0, Math.PI * 2); x.stroke();
      if (sp === 1) {
        x.beginPath(); x.moveTo(X + sq * 0.16, Y + sq / 2); x.lineTo(X + sq * 0.84, Y + sq / 2);
        x.moveTo(X + sq / 2, Y + sq * 0.16); x.lineTo(X + sq / 2, Y + sq * 0.84); x.stroke();
      } else {
        x.fillStyle = 'rgba(200,230,255,0.75)'; x.beginPath(); x.arc(X + sq / 2, Y + sq / 2, sq * 0.08, 0, Math.PI * 2); x.fill();
      }
    } else {
      const light = (cx + cy) % 2 === 0;
      x.fillStyle = light ? '#ead9b8' : '#dcc69c'; x.fillRect(X, Y, sq, sq);
      // a few grain lines
      x.strokeStyle = 'rgba(120,80,40,0.12)'; x.lineWidth = Math.max(0.6, sq * 0.02);
      for (let k = 0; k < 3; k++) { const yy = Y + sq * (0.2 + 0.3 * k + r() * 0.1); x.beginPath(); x.moveTo(X, yy); x.quadraticCurveTo(X + sq / 2, yy + (r() - 0.5) * sq * 0.15, X + sq, yy); x.stroke(); }
    }
    // carved edge: dark bottom-right, light top-left
    x.fillStyle = 'rgba(60,35,15,0.35)'; x.fillRect(X, Y + sq - Math.max(1, sq * 0.04), sq, Math.max(1, sq * 0.04)); x.fillRect(X + sq - Math.max(1, sq * 0.04), Y, Math.max(1, sq * 0.04), sq);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(X, Y, sq, Math.max(1, sq * 0.03)); x.fillRect(X, Y, Math.max(1, sq * 0.03), sq);
  }
  // the inlay around the squares
  x.strokeStyle = '#1e8cff'; x.lineWidth = 2 * dpr; x.strokeRect(fr - 2.5 * dpr, fr - 2.5 * dpr, n + 5 * dpr, n + 5 * dpr);
  x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 1 * dpr; x.strokeRect(fr - 0.5 * dpr, fr - 0.5 * dpr, n + 1 * dpr, n + 1 * dpr);
  // coordinates: letters along the bottom, numbers up the left
  x.font = `700 ${Math.round(fr * 0.58)}px ${F_DISPLAY}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(220,235,255,0.8)';
  for (let i = 0; i < N; i++) {
    const file = 'abcdefghijk'[orient ? N - 1 - i : i], rank = String(orient ? i + 1 : N - i);
    x.fillText(file, fr + sq * i + sq / 2, bw - fr / 2 + 0.5);
    x.fillText(rank, fr / 2, fr + sq * i + sq / 2 + 0.5);
  }
  return c;
}

/** One domed piece, `size` px square. */
function makeTaflSprite(ch, size) {
  const c = canvas(size, size), x = c.getContext('2d'), s = size, cx = s / 2;
  const king = ch === 'k', dark = ch === 'A';
  const rad = s * (king ? 0.36 : 0.34), cy = s * (king ? 0.56 : 0.55);
  // the base: a flat ring under the dome
  x.fillStyle = dark ? '#06101c' : '#6b5232';
  x.beginPath(); x.ellipse(cx, cy + rad * 0.42, rad * 1.02, rad * 0.42, 0, 0, Math.PI * 2); x.fill();
  // the dome
  const g = x.createRadialGradient(cx - rad * 0.35, cy - rad * 0.45, rad * 0.1, cx, cy, rad * 1.15);
  if (dark) { g.addColorStop(0, '#9fd2ff'); g.addColorStop(0.25, '#2b78c8'); g.addColorStop(0.7, '#0c2e5a'); g.addColorStop(1, '#040c18'); }
  else { g.addColorStop(0, '#fffaf0'); g.addColorStop(0.35, '#f1e3c4'); g.addColorStop(0.8, '#c9ac78'); g.addColorStop(1, '#8a6a3c'); }
  x.fillStyle = g;
  x.beginPath(); x.ellipse(cx, cy, rad, rad * (king ? 0.98 : 0.86), 0, Math.PI, 0); x.ellipse(cx, cy, rad, rad * 0.42, 0, 0, Math.PI); x.fill();
  x.strokeStyle = dark ? 'rgba(0,0,0,0.7)' : 'rgba(70,45,20,0.7)'; x.lineWidth = Math.max(1, s * 0.025); x.stroke();
  // a carved mark on top: a little rune-like cross on attackers, a dot ring on defenders
  x.strokeStyle = dark ? 'rgba(170,215,255,0.55)' : 'rgba(110,75,35,0.55)'; x.lineWidth = Math.max(1, s * 0.03);
  if (dark) {
    x.beginPath(); x.moveTo(cx - rad * 0.32, cy - rad * 0.2); x.lineTo(cx + rad * 0.32, cy - rad * 0.2);
    x.moveTo(cx, cy - rad * 0.5); x.lineTo(cx, cy + rad * 0.1); x.stroke();
  } else if (!king) {
    x.beginPath(); x.ellipse(cx, cy - rad * 0.15, rad * 0.32, rad * 0.22, 0, 0, Math.PI * 2); x.stroke();
  }
  // a shine
  x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.ellipse(cx - rad * 0.38, cy - rad * 0.48, rad * 0.22, rad * 0.11, -0.6, 0, Math.PI * 2); x.fill();
  if (king) {
    // a golden horned helmet on top
    const hy = cy - rad * 0.72, gold = x.createLinearGradient(0, hy - rad * 0.5, 0, hy + rad * 0.3);
    gold.addColorStop(0, '#fff3b0'); gold.addColorStop(0.5, '#f0b429'); gold.addColorStop(1, '#a86a00');
    x.fillStyle = gold; x.strokeStyle = '#4a2a00'; x.lineWidth = Math.max(1, s * 0.022);
    // horns
    for (const dir of [-1, 1]) {
      x.beginPath();
      x.moveTo(cx + dir * rad * 0.35, hy + rad * 0.05);
      x.quadraticCurveTo(cx + dir * rad * 0.95, hy - rad * 0.05, cx + dir * rad * 0.82, hy - rad * 0.62);
      x.quadraticCurveTo(cx + dir * rad * 0.72, hy - rad * 0.2, cx + dir * rad * 0.3, hy - rad * 0.18);
      x.closePath(); x.fill(); x.stroke();
    }
    // the cap
    x.beginPath(); x.ellipse(cx, hy, rad * 0.42, rad * 0.36, 0, Math.PI, 0); x.lineTo(cx + rad * 0.46, hy + rad * 0.08); x.lineTo(cx - rad * 0.46, hy + rad * 0.08); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(cx - rad * 0.14, hy - rad * 0.18, rad * 0.1, rad * 0.06, -0.5, 0, Math.PI * 2); x.fill();
  }
  return c;
}
