// public/fondall.js — Fondeos · «Todos mis guardados»: pasa cada portafolio guardado por el desafío,
// con un multiplicador de riesgo por portafolio y un optimizador (máx. % de aprobar con un tope de quemar).
(function () {
  const T = () => window.fond._t, A = () => window.portAPI;
  const AL = { sel: null, mult: {}, res: {}, risk: {}, open: new Set(), optm: {}, run: false, stop: false, maxBurn: 40, sort: 'pass', prog: '' };
  try { const v = +localStorage.getItem('fgxFondAllBurn'); if (v >= 5 && v <= 90) AL.maxBurn = v; } catch (e) { /* ok */ }
  const yieldUi = () => new Promise(r => setTimeout(r, 0));
  const list = () => A().ports(T().F.p).filter(x => x.saved);
  const baseRisk = p => { const o = {}; p.ids.forEach(id => { o[id] = p.risk && p.risk[id] > 0 ? p.risk[id] : A().riskDefault(T().F.p, id); }); return o; };
  const mulTxt = m => '×' + (Math.round(m * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const riskAt = (p, m) => { const b = baseRisk(p), o = {}; Object.keys(b).forEach(id => { o[id] = Math.max(10, Math.round(b[id] * m / 10) * 10); }); return o; };

  // una prueba de un portafolio con un multiplicador (histórico desafío a desafío; con MC solo si se pide)
  function evalOne(p, m, sims, custom) {
    const r = T().simulate(p, { rk: custom || riskAt(p, m), mult: 1, sims: sims || 0, quick: true });
    if (!r || r.empty) return { empty: true };
    const att = r.H.att || 1;
    return { custom: !!custom, pass: 100 * r.H.pass / att, burn: 100 * r.H.burn / att, att: r.H.att, days: r.hmp, mc: sims ? 100 * r.mcPass / Math.max(1, (r.M || 1)) : null, net: r.net, mdd: r.mdd, m, mcRaw: sims ? r : null };
  }
  async function runAll(only) {
    if (AL.run) return; AL.run = true; AL.stop = false;
    const L = list().filter(p => AL.sel.has(p.id) && (!only || only.includes(p.id)));
    let k = 0;
    for (const p of L) {
      if (AL.stop) break; k++; AL.prog = `Probando ${k}/${L.length}: ${p.name}`; paintProg();
      await yieldUi();
      try { AL.res[p.id] = evalOne(p, AL.mult[p.id] || 1, 0, AL.risk[p.id]); } catch (e) { AL.res[p.id] = { err: e.message }; }
    }
    const was = AL.stop; AL.run = false; AL.prog = ''; mount(); if (!was && window.sfx) sfx.play('done');
  }
  async function optimize(ids) {
    if (AL.run) return; AL.run = true; AL.stop = false;
    const L = list().filter(p => ids.includes(p.id)), grid = []; for (let m = 0.3; m <= 4.001; m += 0.1) grid.push(Math.round(m * 10) / 10);
    let k = 0;
    for (const p of L) {
      if (AL.stop) break; k++; let best = null, fall = null;
      for (const m of grid) {
        if (AL.stop) break; AL.prog = `Optimizando ${k}/${L.length}: ${p.name} · ${mulTxt(m)}`; paintProg(); await yieldUi();
        const r = evalOne(p, m, 0); if (r.empty) { best = null; break; }
        if (r.burn <= AL.maxBurn && (!best || r.pass > best.pass + 1e-9)) best = r;   // sube el riesgo mientras mejora aprobar sin pasarse del tope
        if (!fall || (r.pass - r.burn) > (fall.pass - fall.burn) + 1e-9) fall = r;
      }
      const w = best || fall; if (w) { AL.mult[p.id] = w.m; AL.optm[p.id] = w.m; delete AL.risk[p.id]; AL.res[p.id] = w; AL.res[p.id].capped = !best; if (L.length === 1) AL.open.add(p.id); }
    }
    const was = AL.stop; AL.run = false; AL.prog = ''; mount(); if (!was && window.sfx) sfx.play('done');
  }
  function paintProg() { const el = document.getElementById('faProg'); if (el) el.innerHTML = AL.prog ? `<span class="pill b">⏳ ${esc(AL.prog)}</span> <button class="btn" id="faStop">⏹ Parar</button>` : ''; const s = document.getElementById('faStop'); if (s) s.onclick = () => { AL.stop = true; }; }

  async function saveCopy(id) {
    const p = list().find(x => x.id === id); if (!p) return;
    const m = AL.mult[id] || 1, cu = AL.risk[id], name = p.name + (cu ? ' · riesgo propio' : ' · riesgo ' + mulTxt(m));
    try { await A().addSaved(T().F.p, { name, ids: p.ids, risk: cu ? { ...cu } : riskAt(p, m), source: p.source }); toast('✔ Guardada como copia: «' + name + '»'); window.fond.refresh(); } catch (e) { toast('No se pudo guardar: ' + e.message); }
  }

  // fila desplegada: riesgo de cada EA del portafolio (editable) y su resultado al momento
  function detail(p, r, ok) {
    const F = T().F, m = AL.mult[p.id] || 1, cu = AL.risk[p.id], cur = cu || riskAt(p, m), base = baseRisk(p), id0 = esc(p.id);
    const eas = p.ids.map(id => { const meta = A().meta(F.p, id) || {}, v = cur[id], o = base[id];
      return `<div class="ea" style="display:flex;align-items:center;gap:12px;padding:6px 0;border-bottom:1px solid var(--line);flex-wrap:wrap"><div style="flex:1;min-width:160px;font-family:var(--mono);font-size:12.5px">${esc(id)}<small style="display:block;color:var(--dimmer)">${esc([meta.asset, meta.tf].filter(Boolean).join(' · '))}</small></div>
        <span class="hint" style="width:120px">guardado: $${f(o, 0)}</span><span style="color:var(--blue)">→</span>
        <input type="range" data-ar="${id0}|${esc(id)}" style="width:170px;margin:0" min="50" max="2000" step="50" value="${Math.min(2000, Math.max(50, v))}"><input class="in" data-an="${id0}|${esc(id)}" style="width:84px;padding:5px 8px;text-align:right;color:#e6b84a;font-weight:700" value="${v}"> $</div>`; }).join('');
    const res = ok ? `Con estos riesgos: ✔ Aprobar <b class="pos">${f(r.pass, 0)}%</b> · 🔥 Quemar <b class="neg">${f(r.burn, 0)}%</b> · Meses medios <b>${r.days ? f(r.days, 1) : '—'}</b> · ${r.att} desafíos` : 'Pulsa «▶ Probar» u «⚡ Optimizar» para ver el resultado con estos riesgos.';
    const optTxt = AL.optm[p.id] ? 'optimizado (' + mulTxt(AL.optm[p.id]) + ')' : 'originales';
    return `<tr><td colspan="10" style="padding:0 6px 10px"><div style="background:#0a1222;border:1px solid rgba(24,180,255,.35);border-radius:10px;padding:12px 16px;text-align:left">
      <div class="hint" style="font-size:10px;letter-spacing:1px;margin-bottom:4px">RIESGO POR TRADE DE CADA EA · CAMBIA CUALQUIERA Y SE RECALCULA AL MOMENTO</div>${eas}
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:10px;padding:8px 10px;background:rgba(14,21,39,.9);border-radius:8px"><span>${res}</span><span style="flex:1"></span><button class="btn" data-ab="${id0}">↺ Volver a ${optTxt}</button><button class="btn p" data-fc="${id0}">💾 Guardar copia con estos riesgos</button></div></div></td></tr>`;
  }
  function recalc(id) { const p = list().find(x => x.id === id); if (!p) return; try { AL.res[id] = evalOne(p, AL.mult[id] || 1, 0, AL.risk[id]); } catch (e) { AL.res[id] = { err: e.message }; } mount(); }
  function mount() {
    const el = document.getElementById('fAuto'); if (!el) return; const F = T().F, L = list();
    const key0 = JSON.stringify([F.p, F.p1, F.p2, F.cap, F.src, F.acc, F.rz, F.cmin]);
    if (AL.key !== undefined && AL.key !== key0) { if (JSON.parse(AL.key)[0] !== F.p) { AL.sel = null; AL.mult = {}; AL.risk = {}; AL.open = new Set(); AL.optm = {}; } AL.res = {}; }   // las reglas o los datos cambiaron: los resultados ya no valen
    AL.key = key0;
    if (!AL.sel) AL.sel = new Set(L.map(x => x.id));
    const rows = L.map(p => ({ p, r: AL.res[p.id] })), key = AL.sort;
    rows.sort((a, b) => { const A1 = a.r && !a.r.empty && !a.r.err ? a.r : null, B1 = b.r && !b.r.empty && !b.r.err ? b.r : null; if (!A1 || !B1) return (B1 ? 1 : 0) - (A1 ? 1 : 0); return key === 'burn' ? A1.burn - B1.burn : key === 'days' ? (A1.days || 99) - (B1.days || 99) : (B1.pass - A1.pass) || (A1.burn - B1.burn); });
    const th = (k, l, t) => `<th data-fs="${k}" style="cursor:pointer" title="${t || 'Ordenar'}">${l}${AL.sort === k ? ' ▼' : ''}</th>`;
    const body = rows.map(({ p, r }) => {
      const m = AL.mult[p.id] || 1, ok = r && !r.empty && !r.err;
      const op = AL.open.has(p.id), cu = AL.risk[p.id];
      return `<tr ${op ? 'style="background:rgba(24,180,255,.07)"' : ''}><td data-fx="${esc(p.id)}" style="cursor:pointer;color:var(--blue);font-size:15px" title="Ver y cambiar el riesgo de cada EA">${op ? '▾' : '▸'}</td><td><input type="checkbox" data-fk="${esc(p.id)}" ${AL.sel.has(p.id) ? 'checked' : ''}></td><td style="text-align:left"><b>${esc(p.name)}</b></td><td>${p.ids.length}</td>
        <td style="white-space:nowrap">${cu ? '<span class="pill" style="color:#e6b84a;border-color:#e6b84a88" title="Has cambiado el riesgo de algún EA a mano">✎ propio</span>' : `<input class="in" data-fm="${esc(p.id)}" style="width:62px;padding:3px 6px;text-align:right;color:#e6b84a;font-weight:700" value="${mulTxt(m).replace('×', '').trim()}"> ×`}</td>
        <td>${!r ? '<span style="color:var(--dimmer)">—</span>' : r.err ? '<span class="neg">error</span>' : r.empty ? '<span style="color:var(--dimmer)">sin datos</span>' : `<b class="pos">${f(r.pass, 0)}%</b>`}</td>
        <td>${ok ? `<b class="neg">${f(r.burn, 0)}%</b>${r.capped ? ' <span title="Ningún multiplicador cumple el tope de quemar: se muestra el mejor equilibrio" style="color:var(--gold)">⚠</span>' : ''}` : '—'}</td>
        <td>${ok ? (r.days ? f(r.days, 1) + ' m' : '—') : '—'}</td><td>${ok ? r.att : '—'}</td>
        <td style="white-space:nowrap"><button class="btn" data-fe="${esc(p.id)}" title="Abre este portafolio en el simulador completo">✏ Simulador</button> <button class="btn" data-fo="${esc(p.id)}">⚡ Optimizar</button> <button class="btn" data-fc="${esc(p.id)}" ${ok && (m !== 1 || cu) ? '' : 'disabled style="opacity:.4"'} title="Guarda una copia con el multiplicador aplicado (el original no cambia)">💾 Guardar copia</button></td></tr>${op ? detail(p, r, ok) : ''}`;
    }).join('');
    const nSel = [...AL.sel].filter(id => L.some(x => x.id === id)).length;
    el.innerHTML = `<div class="sec" style="margin-top:28px">📚 Todos mis guardados · ${F.p.toUpperCase()}</div>
    <div class="box"><div class="hint" style="margin-bottom:12px;line-height:1.55">Pasa cada portafolio guardado por el desafío con las reglas de arriba (capital, fases, modo realista) y los datos elegidos (${F.src === 'demo' ? 'Demo real' : F.src === 'mix' ? 'Backtest SQX con EAs coherentes en demo' : 'Backtest SQX'}). El <b>multiplicador</b> escala el riesgo de todos los EAs de un portafolio a la vez; <b>⚡ Optimizar</b> busca el que más sube el % de aprobar sin pasarse del tope de quemar. Tus portafolios no se modifican: para conservar un resultado usa «💾 Guardar copia».</div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
        <button class="btn p" id="faRun" ${AL.run ? 'disabled' : ''}>▶ Probar ${nSel === L.length ? 'todos' : 'seleccionados (' + nSel + ')'}</button>
        <button class="btn" id="faOpt" ${AL.run ? 'disabled' : ''}>⚡ Optimizar ${nSel === L.length ? 'todos' : 'seleccionados'}</button>
        <button class="btn" id="faAll">☑ Todos</button><button class="btn" id="faNone">☐ Ninguno</button><button class="btn" id="faRst" title="Vuelve todos los multiplicadores a ×1,0">↺ Riesgos originales</button>
        <span id="faProg"></span></div>
      <div class="hint" style="margin:0 0 4px">Quemar máximo que acepto al optimizar: <b style="color:#e6b84a" id="faBv">${AL.maxBurn}%</b></div><input type="range" id="faBurn" min="5" max="90" step="5" value="${AL.maxBurn}" style="width:100%;max-width:340px;margin-bottom:12px">
      ${L.length ? `<div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th></th><th></th><th style="text-align:left">Portafolio</th><th>EAs</th><th title="Multiplicador del riesgo de todos sus EAs">Riesgo</th>${th('pass', '✔ Aprobar', 'Desafíos superados / iniciados (histórico, uno tras otro)')}${th('burn', '🔥 Quemar')}${th('days', 'Meses medios', 'Meses medios para pasar')}<th>Desafíos</th><th></th></tr>${body}</table></div>
      <div class="hint" style="margin-top:10px;line-height:1.6">Aprobar / Quemar: de los desafíos que empiezan cada mes con los datos históricos. Subir el riesgo aprueba antes pero quema más: mira siempre las dos columnas. ⚠ = ningún multiplicador respeta el tope de quemar.</div>` : '<div class="empty2">No tienes portafolios guardados en ' + F.p.toUpperCase() + '. Guárdalos en la pestaña Portafolios.</div>'}</div>`;
    paintProg();
    const $$$ = s => [...el.querySelectorAll(s)];
    $$$('[data-fk]').forEach(c => c.onchange = () => { if (c.checked) AL.sel.add(c.dataset.fk); else AL.sel.delete(c.dataset.fk); mount(); });
    $$$('[data-fs]').forEach(h => h.onclick = () => { AL.sort = h.dataset.fs; mount(); });
    $$$('[data-fm]').forEach(i => i.onchange = () => { const v = Number(String(i.value).replace(',', '.').replace(/[^\d.]/g, '')); const id = i.dataset.fm; if (v > 0 && v <= 10) { AL.mult[id] = v; delete AL.risk[id]; const p = list().find(x => x.id === id); if (p) { try { AL.res[id] = evalOne(p, v, 0); } catch (e) { /* ok */ } } } mount(); });
    $$$('[data-fx]').forEach(c => c.onclick = () => { const id = c.dataset.fx; if (AL.open.has(id)) AL.open.delete(id); else AL.open.add(id); mount(); });
    const setR = (key, v) => { const [pid, ea] = key.split('|'), p = list().find(x => x.id === pid); if (!p) return; if (!AL.risk[pid]) AL.risk[pid] = riskAt(p, AL.mult[pid] || 1); AL.risk[pid][ea] = v; };
    $$$('[data-ar]').forEach(i => { i.oninput = () => { const n = el.querySelector('[data-an="' + CSS.escape(i.dataset.ar) + '"]'); if (n) n.value = i.value; }; i.onchange = () => { setR(i.dataset.ar, Number(i.value)); recalc(i.dataset.ar.split('|')[0]); }; });
    $$$('[data-an]').forEach(i => i.onchange = () => { const v = Number(String(i.value).replace(/[^\d.]/g, '')); if (v > 0) { setR(i.dataset.an, v); recalc(i.dataset.an.split('|')[0]); } else mount(); });
    $$$('[data-ab]').forEach(b => b.onclick = () => { const id = b.dataset.ab; delete AL.risk[id]; AL.mult[id] = AL.optm[id] || 1; recalc(id); });
    $$$('[data-fe]').forEach(b => b.onclick = () => { const p = list().find(x => x.id === b.dataset.fe); if (p) window.fond.edit(p.id, AL.risk[p.id] || riskAt(p, AL.mult[p.id] || 1)); });
    $$$('[data-fo]').forEach(b => b.onclick = () => optimize([b.dataset.fo]));
    $$$('[data-fc]').forEach(b => b.onclick = () => saveCopy(b.dataset.fc));
    $('#faRun').onclick = () => runAll([...AL.sel]);
    $('#faOpt').onclick = () => optimize([...AL.sel]);
    $('#faAll').onclick = () => { AL.sel = new Set(L.map(x => x.id)); mount(); };
    $('#faNone').onclick = () => { AL.sel = new Set(); mount(); };
    $('#faRst').onclick = () => { AL.mult = {}; AL.res = {}; AL.risk = {}; AL.optm = {}; mount(); };
    const bs = $('#faBurn'); bs.oninput = () => { AL.maxBurn = +bs.value; $('#faBv').textContent = AL.maxBurn + '%'; }; bs.onchange = () => { try { localStorage.setItem('fgxFondAllBurn', AL.maxBurn); } catch (e) { /* ok */ } };
  }
  window.fondAll = { mount, state: AL, reset: () => { AL.sel = null; AL.res = {}; AL.mult = {}; } };
})();
