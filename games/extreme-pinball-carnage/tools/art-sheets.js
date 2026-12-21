// Art sheets: pack the Graveyard's PNGs into a few big sheets you can hand to an image model
// (to redraw them in a better style), then cut a returned sheet back into the game's PNGs.
//
//   NODE_PATH=/opt/node-tools/node_modules node tools/art-sheets.js make [outDir]
//     Writes the sheets, sheets.json (the grid, for the slicer) and SHEETS.md (a key you can read)
//     to outDir (default: art-sheets/ next to this game). Every sheet is a plain magenta (#FF00FF)
//     background with a fixed grid of equal cells; each frame of each sprite sits in the middle of
//     its own cell at its in-game pixel size. Nothing is written inside the cells. The zone pictures
//     (floors, frames around each zone, ramps) are one picture per file, 1080 x 1920.
//
//   NODE_PATH=/opt/node-tools/node_modules node tools/art-sheets.js slice <returned-sheet.png> [--sheets sheets.json] [--out dir]
//     Cuts a returned sheet back into the game's PNGs (default: straight into www/art/graveyard,
//     so back up anything you want to keep). The sheet can come back at another size: the grid is
//     scaled to fit. Each frame is cut from its cell, scaled back to its game size and put back into
//     its sprite strip. Background removal: if the returned picture has real transparency it is kept;
//     otherwise every pixel close to the magenta key colour becomes see-through, with a soft edge,
//     and the pink fringe left around the edges is toned down. Floors (bg-*.png) stay solid.
//
// Plain Node plus @napi-rs/canvas, the same as tools/make-placeholder-art.js. No other packages.
'use strict';
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const root = path.join(__dirname, '..');
const artDir = path.join(root, 'www', 'art', 'graveyard');
const ART = require(path.join(artDir, 'sprites.js')).graveyard;
const KEY = [255, 0, 255];
const GAP = 24;

// which sprites go on which sheet, and each sheet's cell size in pixels
const SHEETS = [
  { file: 'sheet-1-creatures.png', what: 'Monsters, the grave arm, the ball, slime and effects', cell: [240, 240], cols: 7,
    sprites: ['grave_arm', 'bat', 'slime', 'zombie', 'witch', 'lich', 'soul', 'ball', 'poof', 'ball_glow'] },
  { file: 'sheet-2-targets-bumpers.png', what: 'Bumpers, targets, holes and small table parts', cell: [160, 160], cols: 8,
    sprites: ['cauldron', 'candle', 'bell', 'zombie_target', 'eye_target', 'eyeball', 'tombstone', 'crypt_hole', 'bell_rope',
              'bone_cannon', 'wall_kicker', 'lane_skull', 'kickback', 'spinner', 'upgrade_icons'] },
  { file: 'sheet-3-flippers-long-parts.png', what: 'Flippers, slingshots, the plunger, the ball-save light and the TILT button', cell: [460, 310], cols: 4,
    sprites: ['flipper_left', 'flipper_right', 'sling_left', 'sling_right', 'plunger', 'ballsave', 'tilt_button'] },
  { file: 'sheet-4-menus.png', what: 'Logo, menu card, buttons and banner', cell: [820, 540], cols: 2,
    sprites: ['logo', 'card', 'button', 'banner'] },
  { file: 'sheet-5-topbar.png', what: 'The score bar across the top', cell: [1080, 300], cols: 1, sprites: ['topbar'] },
];

function framePx(name) {
  const d = ART.sprites[name];
  return [d.size[0] * ART.scale, d.size[1] * ART.scale];
}

async function make(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const out = { key: '#FF00FF', sheets: [] };
  const md = ['# Graveyard art sheets', '',
    'Each sheet is a flat magenta (#FF00FF) background with a grid of equal cells. Every frame of every sprite sits',
    'in the middle of its own cell, at the size the game draws it. Frames of one sprite sit side by side, left to',
    'right, in the order the game plays them. Keep every drawing inside its cell, at the same size and place, and',
    'keep the magenta background (or a transparent one) so the slicer can cut them back out.', '',
    'Cells are counted from the top left: row 1, column 1. Sizes are in pixels.', ''];
  for (const sh of SHEETS) {
    const [cw, ch] = sh.cell;
    // lay out: each sprite's frames stay together on one row
    const cells = []; let row = 0, col = 0;
    for (const name of sh.sprites) {
      const d = ART.sprites[name], [fw, fh] = framePx(name);
      if (fw > cw || fh > ch) throw new Error(`${name} (${fw}x${fh}) doesn't fit ${sh.file}'s ${cw}x${ch} cells`);
      if (col + d.frames > sh.cols && col > 0) { row++; col = 0; }
      for (let f = 0; f < d.frames; f++) {
        if (col >= sh.cols) { row++; col = 0; }
        const x = GAP + col * (cw + GAP), y = GAP + row * (ch + GAP);
        cells.push({ row: row + 1, col: col + 1, cell: [x, y, cw, ch], rect: [x + Math.round((cw - fw) / 2), y + Math.round((ch - fh) / 2), fw, fh],
                     sprite: name, file: d.file, frame: f + 1, frames: d.frames });
        col++;
      }
    }
    const rows = Math.max(...cells.map(c => c.row));
    const usedCols = Math.max(...cells.map(c => c.col));
    const W = GAP + usedCols * (cw + GAP), H = GAP + rows * (ch + GAP);
    if (W > 2048 || H > 2048) throw new Error(`${sh.file} is ${W}x${H}, over 2048`);
    const cv = createCanvas(W, H), c = cv.getContext('2d');
    c.fillStyle = '#FF00FF'; c.fillRect(0, 0, W, H);
    const imgs = {};
    for (const cl of cells) {
      imgs[cl.file] = imgs[cl.file] || await loadImage(path.join(artDir, cl.file));
      const im = imgs[cl.file], fw = im.width / cl.frames;
      c.drawImage(im, (cl.frame - 1) * fw, 0, fw, im.height, cl.rect[0], cl.rect[1], cl.rect[2], cl.rect[3]);
    }
    fs.writeFileSync(path.join(outDir, sh.file), cv.toBuffer('image/png'));
    out.sheets.push({ file: sh.file, size: [W, H], cells });
    md.push(`## ${sh.file} (${W} x ${H}): ${sh.what}`, '', '| Row | Columns | Game file | Frames | Each frame |', '|---|---|---|---|---|');
    for (const name of sh.sprites) {
      const cs = cells.filter(q => q.sprite === name), d = ART.sprites[name], [fw, fh] = framePx(name);
      const cols = cs.map(q => q.col), rowsOf = [...new Set(cs.map(q => q.row))];
      md.push(`| ${rowsOf.join(', ')} | ${Math.min(...cols)}-${Math.max(...cols)} | ${d.file} | ${d.frames} | ${fw} x ${fh} |`);
    }
    md.push('');
  }
  // the zone pictures: one per file, overlays on the magenta key
  md.push('## The zone pictures (one per file, 1080 x 1920)', '',
    'Floors are solid. Frames (the art around each zone) and ramps are see-through in the game, so here they sit on',
    'magenta: keep the magenta wherever the game should show through.', '', '| File | Game file | What |', '|---|---|---|');
  const zones = [];
  for (const [kind, list, solid, what] of [['floor', ART.backgrounds, true, 'the floor of the zone, rails included'],
                                           ['frame', ART.frames, false, 'the art around the zone\'s edges'],
                                           ['ramps', ART.ramps || {}, false, 'the ramps over the zone']]) {
    for (const [zid, file] of Object.entries(list)) {
      const im = await loadImage(path.join(artDir, file));
      const cv = createCanvas(im.width, im.height), c = cv.getContext('2d');
      if (!solid) { c.fillStyle = '#FF00FF'; c.fillRect(0, 0, im.width, im.height); }
      c.drawImage(im, 0, 0);
      const name = `zone-${zid}-${kind}.png`;
      fs.writeFileSync(path.join(outDir, name), cv.toBuffer('image/png'));
      zones.push({ file: name, target: file, size: [im.width, im.height], solid });
      md.push(`| ${name} | ${file} | ${what} |`);
    }
  }
  out.zones = zones;
  md.push('', 'To put new art back: `NODE_PATH=/opt/node-tools/node_modules node tools/art-sheets.js slice <the new sheet> --sheets sheets.json`.',
    'The new sheet can be any size as long as it keeps the same layout; it is scaled to fit the grid.');
  fs.writeFileSync(path.join(outDir, 'sheets.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(outDir, 'SHEETS.md'), md.join('\n') + '\n');
  console.log('Wrote', SHEETS.length, 'sheets and', zones.length, 'zone pictures to', outDir);
}

// make magenta see-through, with a soft edge, and tone down the pink fringe
function keyOut(data, hadAlpha) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const d = Math.hypot(r - KEY[0], g - KEY[1], b - KEY[2]);
    let a = Math.min(1, Math.max(0, (d - 70) / 90));
    if (hadAlpha) a = Math.min(a, data[i + 3] / 255);
    // despill: a pixel with more red and blue than green near the edge loses some of its pink
    if (a < 1) { const m = Math.min(r, b), lim = Math.max(g, m - (m - g) * a); data[i] = Math.min(r, lim + (r - m)); data[i + 2] = Math.min(b, lim + (b - m)); }
    data[i + 3] = Math.round(a * 255);
  }
}

async function slice(file, sheetsJson, outDir) {
  const spec = JSON.parse(fs.readFileSync(sheetsJson, 'utf8'));
  const base = path.basename(file);
  const im = await loadImage(file);
  const src = createCanvas(im.width, im.height), sc = src.getContext('2d');
  sc.drawImage(im, 0, 0);
  const all = sc.getImageData(0, 0, im.width, im.height);
  const hadAlpha = all.data.some((v, i) => i % 4 === 3 && v < 250);
  fs.mkdirSync(outDir, { recursive: true });
  // a zone picture?
  const zone = spec.zones.find(z => z.file === base) || spec.zones.find(z => base.includes(z.file.replace('.png', '')));
  if (zone) {
    const cv = createCanvas(zone.size[0], zone.size[1]), c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0, zone.size[0], zone.size[1]);
    if (!zone.solid) { const d = c.getImageData(0, 0, zone.size[0], zone.size[1]); keyOut(d.data, hadAlpha); c.putImageData(d, 0, 0); }
    fs.writeFileSync(path.join(outDir, zone.target), cv.toBuffer('image/png'));
    console.log('Wrote', zone.target);
    return;
  }
  const sheet = spec.sheets.find(s => s.file === base) || spec.sheets.find(s => base.includes(s.file.replace('.png', '')));
  if (!sheet) throw new Error(`${base} isn't one of the sheets in ${sheetsJson} (keep its file name)`);
  const kx = im.width / sheet.size[0], ky = im.height / sheet.size[1];
  const strips = {};
  for (const cl of sheet.cells) {
    const [x, y, w, h] = cl.rect;
    const s = strips[cl.file] = strips[cl.file] || { cv: createCanvas(w * cl.frames, h), w, h };
    const c = s.cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, x * kx, y * ky, w * kx, h * ky, (cl.frame - 1) * w, 0, w, h);
  }
  for (const [f, s] of Object.entries(strips)) {
    const c = s.cv.getContext('2d'), d = c.getImageData(0, 0, s.cv.width, s.cv.height);
    keyOut(d.data, hadAlpha); c.putImageData(d, 0, 0);
    fs.writeFileSync(path.join(outDir, f), s.cv.toBuffer('image/png'));
    console.log('Wrote', f);
  }
}

const [cmd, a1, ...rest] = process.argv.slice(2);
const opt = (k, dflt) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : dflt; };
if (cmd === 'make') make(a1 || path.join(root, 'art-sheets')).catch(e => { console.error(e.message); process.exit(1); });
else if (cmd === 'slice' && a1) slice(a1, opt('--sheets', path.join(root, 'art-sheets', 'sheets.json')), opt('--out', artDir)).catch(e => { console.error(e.message); process.exit(1); });
else { console.log('usage: art-sheets.js make [outDir] | slice <sheet.png> [--sheets sheets.json] [--out dir]'); process.exit(1); }
