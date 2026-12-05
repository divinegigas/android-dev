// Renders every track offline (all layers on) and prints peak and RMS loudness.
// Keep peak under 1.0 and RMS around 0.08-0.14 so the music sits under the sound effects.
// Run: node tools/test/render-music.js [seconds] [layers 1-4]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const secs = +(process.argv[2] || 16), level = +(process.argv[3] || 4);
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(500);
  const res = await pg.evaluate(async ([secs, level]) => {
    const out = [];
    for (const song of SONGS) {
      const sr = 22050, oc = new OfflineAudioContext(2, sr * secs, sr);
      const p = new MusicPlayer(oc, oc.destination, song);
      p.out.gain.cancelScheduledValues(0); p.out.gain.value = p.vol;
      p.level = level; p.start(0.05); p.tick(secs);
      const buf = await oc.startRendering(), d = buf.getChannelData(0);
      let peak = 0, sum = 0;
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; }
      out.push({ id: song.id, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(3) });
    }
    return out;
  }, [secs, level]);
  res.forEach(r => console.log(r.id.padEnd(10), 'peak', String(r.peak).padEnd(6), 'rms', r.rms, r.peak >= 1 ? '  << CLIPS' : ''));
  await b.close();
  if (res.some(r => r.peak >= 1 || !(r.rms > 0.01))) process.exit(1);
})();
