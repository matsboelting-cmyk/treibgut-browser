// Fotohelfer: pic.scene(name) stellt eine Szene, danach Bildschirmfoto machen
window.pic = (() => { const go = (s, dt = 1 / 30) => { for (let i = 0; i < s / dt; i++) tg.step(dt); }, set = (x, z, yaw, pitch, d) => { Object.assign(tg.P, { x, z, y: tg.World.height(x, z), vx: 0, vz: 0 }); tg.P.ry = yaw; tg.view(yaw, pitch, d); };
  function isle(r) { tg.S.round = r; tg.setup(true); if (tg.mode !== 'play') { tg.play(); } tg.freeze = true; tg.mode = 'play'; document.getElementById('toasts').textContent = ''; }
  function part(f, type) { const p = tg.plan, u = tg.Boats.full(p), c = n => Math.round(n * f); Object.assign(tg.S.boat, { rahmen: c(p.rahmen), seil: c(p.seil), schwimmer: u.schwimmer.slice(0, c(p.schwimmer)), deck: u.deck.slice(0, c(p.deck)), segel: f >= 1 ? 1 : 0 }); tg.boat.set(tg.S.boat, p, type === undefined ? tg.Boats.typeOf(tg.S.round) : type, tg.S.lv.motor || 0); }
  return { go, set, isle, part, show() { tg.step(1 / 60); tg.render(); } }; })();
