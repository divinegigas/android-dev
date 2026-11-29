// Plays through the whole flow in headless Chromium and saves screenshots.
// Run: node tools/test/flow-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: +(process.env.VW || 1920), height: +(process.env.VH || 1080) }, deviceScaleFactor: +(process.env.DSF || 1) });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html') + '#nosplash');
  await pg.waitForTimeout(800);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  await shot('1_title');

  // pick INFERNO and the next card back by tapping, like a player
  const info = await pg.evaluate(() => {
    const { L, S } = HELLFIRE;
    const tapId = id => { const b = S.buttons.find(b => b.id === id); HELLFIRE.tap(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); HELLFIRE.step(1 / 60, 2); };
    // fresh save: only the first deck is owned, so there are no deck arrows yet
    const arrows = !!S.buttons.find(b => b.id === 'backR');
    tapId('diff3');
    return { diff: S.diff.id, back: S.back, unlocks: SAVE.unlocks.join(','), deckArrows: arrows };
  });
  console.log('picked', JSON.stringify(info));
  await pg.waitForTimeout(1500);
  console.log('music', JSON.stringify(await pg.evaluate(() => ({ ctx: AUDIO.ctx && AUDIO.ctx.state, song: MUSIC.songId, scheduledUpTo: MUSIC.player && +MUSIC.player.next.toFixed(2), now: AUDIO.ctx && +AUDIO.ctx.currentTime.toFixed(2) }))));
  await pg.waitForTimeout(300); await shot('2_title_picked');
  await pg.evaluate(() => { const b = HELLFIRE.S.buttons.find(b => b.id === 'start'); HELLFIRE.tap(b.r[0] + 5, b.r[1] + 5); });
  await pg.waitForTimeout(300); await shot('3_dealing');
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing', null, { timeout: 20000 });
  await pg.waitForTimeout(450); await shot('4_deal_animation');
  await pg.waitForTimeout(1500); await shot('5_table');

  // play: keep tapping the stock and tapping every tappable top card (tap-to-move)
  const played = await pg.evaluate(() => {
    const { S, L } = HELLFIRE, g = S.game;
    let moves = 0;
    for (let round = 0; round < 40; round++) {
      HELLFIRE.step(1 / 60, 30);
      let moved = false;
      for (let c = 0; c < 7 && !moved; c++) {
        for (let i = g.down[c]; i < g.tab[c].length; i++) {
          const t = g.bestTarget('t' + c, i);
          if (t && (t[0] === 'f' || i > 0 || g.down[c] > 0)) {
            const p = HELLFIRE.targetFor('t' + c, i); HELLFIRE.tap(p.x + L.cw / 2, p.y + 4); moves++; moved = true; break;
          }
        }
      }
      if (!moved && g.waste.length && g.bestTarget('waste', g.waste.length - 1)) {
        const p = HELLFIRE.targetFor('waste', g.waste.length - 1); HELLFIRE.tap(p.x + L.cw / 2, p.y + L.ch / 2); moves++; moved = true;
      }
      if (!moved) HELLFIRE.tap(L.colX[0] + L.cw / 2, L.topY + L.ch / 2);
    }
    // one real drag: drag the waste card somewhere it can't go and make sure nothing breaks
    if (g.waste.length) { const p = HELLFIRE.targetFor('waste', g.waste.length - 1); HELLFIRE.drag(p.x + 10, p.y + 10, L.W / 2, L.H * 0.8); }
    HELLFIRE.step(1 / 60, 20);
    return { moves, gameMoves: g.moves, style: S.style.total, rank: S.style.rank, found: g.found.map(f => f.length).join(',') };
  });
  console.log('played', JSON.stringify(played));
  await pg.waitForTimeout(600); await shot('6_mid_game');

  // mid-drag picture: hold a tableau run in the air
  await pg.evaluate(() => {
    const { S, L } = HELLFIRE, g = S.game;
    const c = g.tab.findIndex(col => col.length > 0);
    const i = g.down[c], p = HELLFIRE.targetFor('t' + c, i);
    S.touch.down = false;
    const x = p.x + L.cw / 2, y = p.y + 6;
    // simulate pointer down + move (no up) so the cards stay lifted
    HELLFIRE.S.drag = null;
    const ev = (type, X, Y) => document.getElementById('game').dispatchEvent(new PointerEvent(type, { clientX: X / L.dpr, clientY: Y / L.dpr, pointerId: 1, bubbles: true }));
    ev('pointerdown', x, y); ev('pointermove', x + 40 * L.u, y + 160 * L.u); ev('pointermove', x + 60 * L.u, y + 200 * L.u);
  });
  await pg.waitForTimeout(250); await shot('7_dragging');
  await pg.evaluate(() => { const { L } = HELLFIRE; document.getElementById('game').dispatchEvent(new PointerEvent('pointerup', { clientX: 1, clientY: 1, pointerId: 1, bubbles: true })); });

  // force the endgame: everything face up, nothing in stock -> auto-complete -> win show
  const end = await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game;
    g.stock = []; g.waste = []; g.found = [[], [], [], []];
    g.tab = [[], [], [], [], [], [], []];
    // lay each suit out as a descending face-up run so auto-complete can finish it
    const runs = [[], [], [], []];
    for (let s = 0; s < 4; s++) for (let r = 13; r >= 1; r--) runs[s].push(s * 13 + r - 1);
    g.tab[0] = runs[0]; g.tab[2] = runs[1]; g.tab[4] = runs[2]; g.tab[6] = runs[3];
    g.down = [0, 0, 0, 0, 0, 0, 0];
    S.elapsed = 143;
    // one last legal move kicks off auto-complete
    g.found[0] = [g.tab[0].pop()]; HELLFIRE.step(1 / 60, 1);
    const r = { toFoundation: true, revealed: false, cards: 1 };
    return 'ok';
  });
  await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game;
    // trigger the same path a real move takes
    S.auto = true; S.autoT = 0.2;
  });
  await pg.waitForTimeout(1200); await shot('8_auto_complete');
  await pg.waitForFunction(() => !!HELLFIRE.S.win, null, { timeout: 15000 });
  await pg.waitForTimeout(120); await shot('9_win_flash');
  await pg.waitForTimeout(450); await shot('10_win_slam');
  await pg.waitForTimeout(1600); await shot('11_win_cascade');
  await pg.waitForTimeout(1300); await shot('12_win_results');
  await pg.waitForTimeout(2300); await shot('12b_final_score');
  await pg.waitForTimeout(1200); await shot('13_unlock_spin');
  await pg.waitForTimeout(1300); await shot('14_unlock_reveal');
  const res = await pg.evaluate(() => ({ grade: HELLFIRE.S.win.gradeIdx, unlocked: HELLFIRE.S.win.unlock, unlocks: SAVE.unlocks.join(','),
    resultButtonsHidden: !HELLFIRE.S.buttons.find(b => b.id === 'again'), stats: JSON.parse(localStorage.getItem('hellfire-pc.v1')).stats }));
  console.log('win', JSON.stringify(res));
  await pg.evaluate(() => { const b = HELLFIRE.S.buttons.find(b => b.id === 'equip'); HELLFIRE.tap(b.r[0] + 5, b.r[1] + 5); });
  await pg.waitForTimeout(300); await shot('15_after_equip');
  console.log('equipped', await pg.evaluate(() => JSON.stringify({ track: SAVE.track, playing: MUSIC.songId, back: SAVE.back, again: !!HELLFIRE.S.buttons.find(b => b.id === 'again') })));
  // first run on an empty board: claim the spot, carve the initials, watch the drop, then back to the menu
  await pg.waitForFunction(() => HELLFIRE.S.buttons.some(b => b.id === 'claim'), null, { timeout: 10000 });
  await pg.evaluate(() => { const b = HELLFIRE.S.buttons.find(b => b.id === 'claim'); HELLFIRE.tap(b.r[0] + 5, b.r[1] + 5); });
  await pg.waitForTimeout(300);
  await pg.evaluate(() => HELLFIRE.confirmName());
  await pg.waitForTimeout(2200);
  await pg.evaluate(() => { const b = HELLFIRE.S.buttons.find(b => b.id === 'bMenu'); HELLFIRE.tap(b.r[0] + 5, b.r[1] + 5); });
  await pg.waitForTimeout(400); await shot('16_back_to_title');

  // record vault: open from the title tag, browse to a locked record, then swap records
  const tapId = id => pg.evaluate(id => { const b = HELLFIRE.S.buttons.find(b => b.id === id); HELLFIRE.tap(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); }, id);
  await tapId('records'); await pg.waitForTimeout(500); await shot('17_records');
  // centre a locked record, then go back to the first record (owned, not equipped) to see a swap
  await pg.evaluate(() => { const k = SONGS.findIndex(s => !isUnlocked('track:' + s.id)); while (REC.i < k) HELLFIRE.recStep(1); while (REC.i > k) HELLFIRE.recStep(-1); });
  await pg.waitForTimeout(600); await shot('18_records_locked');
  await pg.evaluate(() => { while (REC.i > 0) HELLFIRE.recStep(-1); }); await pg.waitForTimeout(450); await shot('19_records_swapping');
  await pg.waitForTimeout(1200); await shot('20_records_swapped');
  console.log('vault', await pg.evaluate(() => JSON.stringify({ centred: SONGS[REC.i].id, disc: REC.disc, playing: MUSIC.songId, saved: SAVE.track })));
  await tapId('spin'); await pg.waitForTimeout(300); await shot('21_records_spin_it');
  console.log('picked', await pg.evaluate(() => JSON.stringify({ saved: SAVE.track, playing: MUSIC.songId })));
  await tapId('recBack'); await pg.waitForTimeout(300);
  await shot('22_title_teaser');

  // every record unlocked: look at each sleeve and the new genres on the turntable
  await pg.evaluate(() => { for (const s of SONGS) if (!isUnlocked('track:' + s.id)) SAVE.unlocks.push('track:' + s.id); HELLFIRE.openRecords(); });
  for (const id of ['smoke', 'tide', 'crossroads', 'hellbilly', 'velvet']) {
    await pg.evaluate(id => { const k = SONGS.findIndex(s => s.id === id); while (REC.i < k) HELLFIRE.recStep(1); while (REC.i > k) HELLFIRE.recStep(-1); }, id);
    await pg.waitForTimeout(1600); await shot('23_vault_' + id);
  }
  console.log('genres', await pg.evaluate(() => JSON.stringify({ playing: MUSIC.songId, ctx: AUDIO.ctx.state })));
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
