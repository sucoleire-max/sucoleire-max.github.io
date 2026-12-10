/* FGX · sonidos sintetizados (Web Audio, sin archivos). Sutiles, con volumen y silencio. */
(function () {
  const K = 'fgxSfx';
  let st = { on: true, vol: 0.35 };
  try { const s = JSON.parse(localStorage.getItem(K) || 'null'); if (s) st = { on: s.on !== false, vol: Math.min(1, Math.max(0, +s.vol >= 0 ? +s.vol : 0.35)) }; } catch (e) {}
  const persist = () => { try { localStorage.setItem(K, JSON.stringify(st)); } catch (e) {} };
  let ctx = null, last = {};
  function ac() {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { ctx = new A(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // una nota: campana suave (seno + armónico), ataque rápido y caída exponencial
  function note(c, out, f, t, d, g, type) {
    const o = c.createOscillator(), h = c.createOscillator(), e = c.createGain(), e2 = c.createGain();
    o.type = type || 'sine'; h.type = 'sine'; o.frequency.setValueAtTime(f, t); h.frequency.setValueAtTime(f * 2.01, t);
    e2.gain.value = 0.22; o.connect(e); h.connect(e2); e2.connect(e); e.connect(out);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t); h.start(t); o.stop(t + d + 0.05); h.stop(t + d + 0.05);
  }
  function slide(c, out, f1, f2, t, d, g) {
    const o = c.createOscillator(), e = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
    o.connect(e); e.connect(out); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + d); o.start(t); o.stop(t + d + 0.05);
  }
  const N = { C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568, D5: 587.33, A4: 440, E4: 329.63, G4: 392 };
  const S = {
    ok:   (c, o, t) => { note(c, o, N.E6, t, 0.32, 0.5); note(c, o, N.A5, t + 0.07, 0.45, 0.35); },                         // guardar: ding corto y cálido
    save: (c, o, t) => { note(c, o, N.C6, t, 0.30, 0.5); note(c, o, N.E6, t + 0.11, 0.30, 0.45); note(c, o, N.G6, t + 0.22, 0.55, 0.4); }, // copia / nuevo: dos-tres notas
    done: (c, o, t) => { note(c, o, N.C5, t, 0.7, 0.4); note(c, o, N.E5, t + 0.09, 0.7, 0.36); note(c, o, N.G5, t + 0.18, 0.7, 0.34); note(c, o, N.C6, t + 0.27, 1.0, 0.3); }, // cálculo terminado: acorde ascendente
    win:  (c, o, t) => { note(c, o, N.G5, t, 0.4, 0.45); note(c, o, N.C6, t + 0.1, 0.4, 0.45); note(c, o, N.E6, t + 0.2, 0.4, 0.45); note(c, o, N.G6, t + 0.3, 0.9, 0.4); note(c, o, N.C6 * 2, t + 0.3, 0.9, 0.12); }, // campanita de éxito
    err:  (c, o, t) => { note(c, o, N.A4 * 0.5, t, 0.28, 0.5, 'triangle'); note(c, o, N.E4 * 0.5, t + 0.13, 0.4, 0.45, 'triangle'); },   // grave y breve
    del:  (c, o, t) => { slide(c, o, 520, 190, t, 0.16, 0.45); },                                                                // pop descendente
    tick: (c, o, t) => { note(c, o, N.A5, t, 0.12, 0.3); }                                                                       // confirmación mínima
  };
  const MIN = { ok: 350, save: 350, done: 600, win: 600, err: 700, del: 150, tick: 120 };
  function play(name, force) {
    if (!force && !st.on) return;
    if (!S[name] || st.vol <= 0) return;
    const now = Date.now(); if (!force && last[name] && now - last[name] < MIN[name]) return; last[name] = now;
    const c = ac(); if (!c) return;
    const m = c.createGain(); m.gain.value = Math.pow(st.vol, 1.6) * 0.9;
    const comp = c.createDynamicsCompressor(); m.connect(comp); comp.connect(c.destination);
    try { S[name](c, m, c.currentTime + 0.01); } catch (e) {}
  }
  const api = { play, get on() { return st.on; }, get vol() { return st.vol; }, set(o) { if (o.on !== undefined) st.on = !!o.on; if (o.vol !== undefined) st.vol = Math.min(1, Math.max(0, +o.vol)); persist(); paint(); }, names: Object.keys(S) };
  window.sfx = api;

  // el audio solo se desbloquea tras el primer gesto del usuario
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => { if (st.on) ac(); }, { once: true, capture: true }));

  // botón 🔊 en la cabecera, con panel de volumen y prueba
  const LAB = [['ok', '💾 Guardar'], ['save', '📑 Copia / nuevo'], ['done', '✔ Cálculo terminado'], ['win', '🏆 Éxito'], ['err', '⚠ Error'], ['del', '🗑 Borrar']];
  function paint() {
    const b = document.getElementById('sfxBtn'); if (!b) return;
    b.textContent = !st.on || st.vol <= 0 ? '🔇' : st.vol < 0.4 ? '🔉' : '🔊'; b.classList.toggle('off', !st.on);
    const m = document.getElementById('sfxOn'); if (m) m.checked = st.on; const v = document.getElementById('sfxVol'); if (v && +v.value !== Math.round(st.vol * 100)) v.value = Math.round(st.vol * 100);
  }
  function build() {
    if (document.getElementById('sfxBtn')) return;
    const top = document.querySelector('.top'); if (!top) return;
    const w = document.createElement('div'); w.className = 'sfxw';
    w.innerHTML = `<button id="sfxBtn" class="sfxb" title="Sonidos de la app" aria-label="Sonidos">🔉</button>
      <div class="sfxp" id="sfxP" hidden><div class="sfxh">Sonidos</div>
        <label class="sfxr"><input type="checkbox" id="sfxOn"> Activados</label>
        <label class="sfxr">Volumen <input type="range" id="sfxVol" min="0" max="100" step="1"><span id="sfxVv"></span></label>
        <div class="sfxt">Probar:</div><div class="sfxg">${LAB.map(([k, l]) => `<button class="btn sm" data-sfx="${k}">${l}</button>`).join('')}</div>
        <div class="hint" style="margin-top:8px">Se guarda en este ordenador.</div></div>`;
    const sync = document.getElementById('sync'); if (sync && sync.parentNode === top) top.insertBefore(w, sync.nextSibling); else top.appendChild(w);
    const p = document.getElementById('sfxP'), vv = document.getElementById('sfxVv');
    document.getElementById('sfxBtn').onclick = e => { e.stopPropagation(); p.hidden = !p.hidden; };
    document.addEventListener('click', e => { if (!p.hidden && !w.contains(e.target)) p.hidden = true; });
    document.getElementById('sfxOn').onchange = e => { api.set({ on: e.target.checked }); if (e.target.checked) play('tick'); };
    const vol = document.getElementById('sfxVol'); let t = null;
    vol.oninput = () => { vv.textContent = vol.value + '%'; st.vol = vol.value / 100; persist(); paint(); clearTimeout(t); t = setTimeout(() => play('ok', true), 120); };
    p.querySelectorAll('[data-sfx]').forEach(b => b.onclick = () => play(b.dataset.sfx, true));
    vv.textContent = Math.round(st.vol * 100) + '%'; paint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
