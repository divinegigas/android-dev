// Renders songs offline (headless Chromium) to WAV files and prints loudness.
// Run: node tools/test/render-music.js <out folder> [seconds] [songId ...]
// Keep each song's RMS close to the others and the peak under 1.0.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const out = process.argv[2] || '.', secs = +(process.argv[3] || 40), ids = process.argv.slice(4);
  const b = await chromium.launch();
  const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html') + '#nosplash');
  const list = await pg.evaluate(() => SONGS.map(s => s.id));
  for (const id of ids.length ? ids : list) {
    const r = await pg.evaluate(async ([id, secs]) => {
      const rate = 44100, ctx = new OfflineAudioContext(2, rate * secs, rate);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.connect(ctx.destination);
      const p = new SongPlayer(ctx, comp, SONGS.find(s => s.id === id));
      p.start(0.05); p.tick(secs);
      const t0 = performance.now();
      const buf = await ctx.startRendering();
      const d = buf.getChannelData(0);
      let peak = 0, sum = 0;
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; }
      const pcm = new Int16Array(d.length);
      for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-1, Math.min(1, d[i])) * 32767;
      return { peak: peak.toFixed(3), rms: Math.sqrt(sum / d.length).toFixed(3), renderMs: Math.round(performance.now() - t0), pcm: Array.from(new Uint8Array(pcm.buffer)) };
    }, [id, secs]);
    const data = Buffer.from(r.pcm), hdr = Buffer.alloc(44);
    hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + data.length, 4); hdr.write('WAVEfmt ', 8); hdr.writeUInt32LE(16, 16);
    hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22); hdr.writeUInt32LE(44100, 24); hdr.writeUInt32LE(88200, 28);
    hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(data.length, 40);
    fs.writeFileSync(path.join(out, id + '.wav'), Buffer.concat([hdr, data]));
    console.log(`${id}: peak ${r.peak}  rms ${r.rms}  (rendered ${secs}s in ${r.renderMs}ms)`);
  }
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
