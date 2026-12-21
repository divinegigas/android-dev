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
//   NODE_PATH=/opt/node-tools/node_modules node tools/art-sheets.js zone <picture> --as <bg-crypt.png> [--out dir]
//     A redrawn zone picture (floor, frame or ramps) in any size and format: scaled to 1080 x 1920 and
//     saved under the game's file name. Frames and ramps get the magenta keyed out (with the pink
//     fringe toned down); floors (bg-*.png) stay solid.
//
//   NODE_PATH=/opt/node-tools/node_modules node tools/art-sheets.js cut <free-layout-sheet> --out dir
//     A sheet with no grid (props drawn anywhere on magenta): keys out the magenta and saves each
//     separate drawing as its own PNG (prop-01.png, prop-02.png, ... left to right, top to bottom),
//     plus cut.json with where each one sat on the sheet. Rename the ones you use.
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


// Fit: for a redrawn sheet that keeps the grid but draws things at its own size inside each cell.
// For each cell, find the drawing (everything that isn't the magenta key), cut it out, and scale it
// (keeping its shape) to fill the box the current game picture uses inside that frame, centred there,
// so it lines up with the game the way the old picture did (a flipper's round end stays on the pivot).
// JPG edges: pixels within 2 of the cut-out keep a pink cast from the magenta they were blended with.
// Take the pink out of them (red and blue above green) and fade them by how pink they were.
function edgeDespill(d, w, h) {
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] < 128)
    for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(w - 1, x + 2); xx++) near[yy * w + xx] = 1;
  for (let i = 0; i < w * h; i++) {
    if (!near[i]) continue;
    const o = i * 4, r = d[o], g = d[o + 1], b = d[o + 2];
    const m = Math.min(r, b) - g;
    if (m <= 0) continue;
    d[o] = r - m * 0.85; d[o + 2] = b - m * 0.85;
    d[o + 3] = Math.round(d[o + 3] * Math.max(0, 1 - m / 160));
  }
}

async function fit(file, sheetsJson, sheetName, outDir) {
  const spec = JSON.parse(fs.readFileSync(sheetsJson, 'utf8'));
  const sheet = spec.sheets.find(s => s.file === sheetName);
  if (!sheet) throw new Error(`no sheet ${sheetName} in ${sheetsJson}`);
  const im = await loadImage(file);
  const src = createCanvas(im.width, im.height), sc = src.getContext('2d');
  sc.drawImage(im, 0, 0);
  const all = sc.getImageData(0, 0, im.width, im.height);
  keyOut(all.data, false);
  edgeDespill(all.data, im.width, im.height);
  const keyed = createCanvas(im.width, im.height); keyed.getContext('2d').putImageData(all, 0, 0);
  const kx = im.width / sheet.size[0], ky = im.height / sheet.size[1];
  const olds = {}, strips = {};
  const report = [];
  for (const cl of sheet.cells) {
    // the drawing's box inside this cell
    const [cx, cy, cw, ch] = cl.cell.map((v, i) => Math.round(v * (i % 2 ? ky : kx)));
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = cy + 2; y < cy + ch - 2; y++) for (let x = cx + 2; x < cx + cw - 2; x++) {
      if (all.data[(y * im.width + x) * 4 + 3] > 150) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const [fw, fh] = [cl.rect[2], cl.rect[3]];
    if (!olds[cl.file]) { const o = await loadImage(path.join(artDir, cl.file)); const ov = createCanvas(o.width, o.height); ov.getContext('2d').drawImage(o, 0, 0); olds[cl.file] = ov.getContext('2d').getImageData(0, 0, o.width, o.height); }
    const od = olds[cl.file], ofx = (cl.frame - 1) * fw;
    // the old picture's box in this frame
    let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (od.data[(y * od.width + ofx + x) * 4 + 3] > 128) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    if (bx1 < 0) { bx0 = 0; by0 = 0; bx1 = fw - 1; by1 = fh - 1; }
    const s = strips[cl.file] = strips[cl.file] || createCanvas(fw * cl.frames, fh);
    if (x1 < 0) { report.push(`${cl.sprite} frame ${cl.frame}: empty cell, left blank`); continue; }
    // a little margin so soft edges and glows survive
    const m = 3; x0 = Math.max(cx, x0 - m); y0 = Math.max(cy, y0 - m); x1 = Math.min(cx + cw - 1, x1 + m); y1 = Math.min(cy + ch - 1, y1 + m);
    if (cl.sprite === 'slime') {          // a tile that repeats down the outlanes: use the middle of the pillar, edge to edge
      const sw = x1 - x0 + 1, sh = y1 - y0 + 1, c = s.getContext('2d'); c.imageSmoothingQuality = 'high';
      c.drawImage(keyed, x0 + sw * 0.27, y0 + sh * 0.2, sw * 0.46, sh * 0.5, ofx, 0, fw, fh);
      report.push('slime: middle of the pillar, stretched to the tile'); continue;
    }
    const sw = x1 - x0 + 1, sh = y1 - y0 + 1, bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
    const k = Math.min(bw / sw, bh / sh);
    const dw = sw * k, dh = sh * k, dx = ofx + bx0 + (bw - dw) / 2, dy = by0 + (bh - dh) / 2;
    const c = s.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(keyed, x0, y0, sw, sh, dx, dy, dw, dh);
    report.push(`${cl.sprite} frame ${cl.frame}: ${sw}x${sh} -> ${Math.round(dw)}x${Math.round(dh)}`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  for (const [f, cv] of Object.entries(strips)) { fs.writeFileSync(path.join(outDir, f), cv.toBuffer('image/png')); console.log('Wrote', f); }
  if (process.env.FIT_REPORT) console.log(report.join('\n'));
}

async function zonePic(file, as, outDir) {
  if (!as) throw new Error('say which file it replaces: --as bg-crypt.png (or frame-..., ramps-...)');
  const im = await loadImage(file);
  const cv = createCanvas(1080, 1920), c = cv.getContext('2d');
  c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, 1080, 1920);
  if (!/^bg-/.test(as)) {
    const d = c.getImageData(0, 0, 1080, 1920);
    const hadAlpha = d.data.some((v, i) => i % 4 === 3 && v < 250);
    keyOut(d.data, hadAlpha); if (!hadAlpha) edgeDespill(d.data, 1080, 1920); c.putImageData(d, 0, 0);
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, as), cv.toBuffer('image/png'));
  console.log('Wrote', path.join(outDir, as));
}

async function cut(file, outDir) {
  const im = await loadImage(file);
  const W = im.width, H = im.height;
  const src = createCanvas(W, H), sc = src.getContext('2d');
  sc.drawImage(im, 0, 0);
  const all = sc.getImageData(0, 0, W, H);
  keyOut(all.data, false); edgeDespill(all.data, W, H);
  const keyed = createCanvas(W, H); keyed.getContext('2d').putImageData(all, 0, 0);
  // solid pixels, grown by a few pixels so a drawing's loose bits (a flame, a drip) stay with it
  const R = Math.max(3, Math.round(W / 150)), solid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (all.data[(y * W + x) * 4 + 3] > 150)
    for (let yy = Math.max(0, y - R); yy <= Math.min(H - 1, y + R); yy++) for (let xx = Math.max(0, x - R); xx <= Math.min(W - 1, x + R); xx++) solid[yy * W + xx] = 1;
  const seen = new Uint8Array(W * H), boxes = [];
  for (let i = 0; i < W * H; i++) {
    if (!solid[i] || seen[i]) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0; const st = [i]; seen[i] = 1;
    while (st.length) {
      const j = st.pop(), x = j % W, y = (j / W) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [j - 1, j + 1, j - W, j + W]) if (k >= 0 && k < W * H && solid[k] && !seen[k] && Math.abs((k % W) - x) <= 1) { seen[k] = 1; st.push(k); }
    }
    if (n > (W * H) / 4000) boxes.push([x0, y0, x1, y1]);
  }
  // reading order: rows (by the top edge, with some slack), then left to right
  const rowH = H / 40;
  boxes.sort((a, b) => Math.round(a[1] / rowH) - Math.round(b[1] / rowH) || a[0] - b[0]);
  fs.mkdirSync(outDir, { recursive: true });
  const list = boxes.map(([x0, y0, x1, y1], i) => {
    const name = `prop-${String(i + 1).padStart(2, '0')}.png`, w = x1 - x0 + 1, h = y1 - y0 + 1;
    const cv = createCanvas(w, h); cv.getContext('2d').drawImage(keyed, x0, y0, w, h, 0, 0, w, h);
    fs.writeFileSync(path.join(outDir, name), cv.toBuffer('image/png'));
    return { file: name, rect: [x0, y0, w, h] };
  });
  fs.writeFileSync(path.join(outDir, 'cut.json'), JSON.stringify({ sheet: path.basename(file), size: [W, H], props: list }, null, 1) + '\n');
  console.log('Cut', list.length, 'drawings into', outDir);
}

const [cmd, a1, ...rest] = process.argv.slice(2);
const opt = (k, dflt) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : dflt; };
if (cmd === 'make') make(a1 || path.join(root, 'art-sheets')).catch(e => { console.error(e.message); process.exit(1); });
else if (cmd === 'slice' && a1) slice(a1, opt('--sheets', path.join(root, 'art-sheets', 'sheets.json')), opt('--out', artDir)).catch(e => { console.error(e.message); process.exit(1); });
else if (cmd === 'zone' && a1) zonePic(a1, opt('--as'), opt('--out', artDir)).catch(e => { console.error(e.message); process.exit(1); });
else if (cmd === 'cut' && a1) cut(a1, opt('--out', path.join(root, 'art', 'custom', 'props'))).catch(e => { console.error(e.message); process.exit(1); });
else if (cmd === 'fit' && a1) fit(a1, opt('--sheets', path.join(root, 'art-sheets', 'sheets.json')), opt('--as'), opt('--out', artDir)).catch(e => { console.error(e.message); process.exit(1); });
else { console.log('usage: art-sheets.js make [outDir] | slice <sheet.png> [--sheets sheets.json] [--out dir] | fit <sheet.png> --as <sheet name> [--sheets sheets.json] [--out dir]'); process.exit(1); }
