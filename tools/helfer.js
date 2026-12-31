/* Misst, wie lange Helfer untaetig herumstehen: await helfer(insel, namen, sekunden, startstunde) */
window.helfer = async (rd, crew, sec = 300, hour = 4.3) => {
  Object.assign(tg.S, { round: rd, day: 1, isl: {}, boat: {}, crew: crew.slice() }); tg.setup(true); tg.mode = 'play'; tg.freeze = true;
  const y = tg.cur.yard, N = () => tg.X.npcs.filter(n => n.saved), H = Math.hypot; tg.P.x = y[0] + 4; tg.P.z = y[1] + 4; tg.S.hour = hour;
  const st = {}, out = { insel: rd + 1, helfer: N().map(n => n.d.n).join(), schlafen: 0, laengste: 0, wobei: '', fertig: 0 }; let pr = {};
  for (let t = 0; t < sec; t++) {
    bot.run(1); if (tg.mode !== 'play') tg.mode = 'play'; tg.S.water = tg.S.food = 100;
    const nacht = tg.S.hour > 21 || tg.S.hour < 5.1; if (nacht) out.schlafen = Math.max(out.schlafen, N().filter(n => n.act === 2).length);
    for (const n of N()) { const p = pr[n.d.n]; if (p && !nacht) { if (n.act === 1 || H(n.x - p[0], n.z - p[1]) > .15) st[n.d.n] = 0; else { st[n.d.n] = (st[n.d.n] || 0) + 1; if (st[n.d.n] > out.laengste) { out.laengste = st[n.d.n]; out.wobei = n.d.n + ' ' + n.st + ' Teile ' + (tg.S.isl.parts || 0) + ' ' + tg.S.hour.toFixed(1) + ' Uhr'; } } } pr[n.d.n] = [n.x, n.z]; }
    if (!out.fertig && tg.ready && tg.ready()) out.fertig = t; if (t % 15 === 0) await new Promise(r => setTimeout(r, 4));
  }
  out.teile = tg.S.isl.parts || 0; out.ende = tg.S.hour.toFixed(1); return out;
};
