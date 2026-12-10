// public/fondeos.js — Simulador de fondeo (prueba de prop firm), mes a mes + Monte Carlo.
// Reglas simuladas (un desafío tras otro, nunca dos a la vez; solo operaciones cerradas):
//  · El día 1 de cada mes empieza un desafío (Fase 1) y sigue sin límite de tiempo hasta que se supera o se quema.
//  · Fase 1 superada → la Fase 2 empieza AL DÍA SIGUIENTE (las operaciones que queden ese día no cuentan), con cuenta nueva.
//  · Fase 2 superada → el siguiente desafío empieza el día 1 del mes siguiente.
//  · Quemada (en cualquier fase) → el siguiente desafío empieza el día 1 del mes siguiente.
//  · Objetivo: balance >= capital × (1 + objetivo%). Quemada: pérdida del día (desde el balance al empezar el día) > DD diario% × capital, o capital − balance > DD total% × capital.
//  · «En curso»: se acaban los datos con el desafío sin superar ni quemar.
(function () {
  document.addEventListener('click', e => { const d = document.getElementById('fAccD'); if (d && d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const d = document.getElementById('fAccD'); if (d) d.open = false; } });
  const F = { p: 'mt4', src: 'demo', acc: '', pid: '', cap: 100000, sims: 200, span: 3, p1: { t: 10, d: 5, m: 10 }, p2: { on: true, t: 5, d: 5, m: 10 }, risk: {}, ro: {}, res: null, rz: { on: true, mg: 80, mode: 'burn', w: 10, l: 10 } };
  try { const s = localStorage.getItem('fgxPortSrc'); if (s === 'bt' || s === 'demo') F.src = s; } catch (e) { /* ok */ }
  F.view = 'sim'; try { if (localStorage.getItem('fgxFondView') === 'plan') F.view = 'plan'; } catch (e) { /* ok */ }
  F.mode = 'port'; try { const m = localStorage.getItem('fgxFondMode'); if (m === 'port' || m === 'fav' || m === 'all' || m === 'saved' || m === 'pick') F.mode = m; } catch (e) { /* ok */ }
  try { const z = JSON.parse(localStorage.getItem('fgxFondRz') || 'null'); if (z && typeof z === 'object') { const n = (v, d, lo, hi) => (isFinite(v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d); Object.assign(F.rz, { on: z.on !== false, mg: n(z.mg, 80, 50, 100), mode: z.mode === 'warn' ? 'warn' : 'burn', w: n(z.w, 10, 0, 30), l: n(z.l, 10, 0, 30) }); } } catch (e) { /* ok */ }
  const saveRz = () => { try { localStorage.setItem('fgxFondRz', JSON.stringify(F.rz)); } catch (e) { /* ok */ } };
  const A = () => window.portAPI;
  // Modo «Elegir EAs»: los EAs marcados a mano (por plataforma); el riesgo de cada uno vive en F.risk
  F.pick = { mt4: [], mt5: [] }; F.pq = '';
  try { const z = JSON.parse(localStorage.getItem('fgxFondPick') || 'null'); if (z) { F.pick.mt4 = (z.mt4 || []).slice(); F.pick.mt5 = (z.mt5 || []).slice(); } } catch (e) { /* ok */ }
  const savePick = () => { try { localStorage.setItem('fgxFondPick', JSON.stringify(F.pick)); } catch (e) { /* ok */ } };
  F.cmin = 60; try { const v = +localStorage.getItem('fgxFondCmin'); if (v >= 30 && v <= 95) F.cmin = v; if (localStorage.getItem('fgxFondSrc') === 'mix') F.src = 'mix'; } catch (e) { /* ok */ }
  const rs = () => (F.src === 'mix' ? 'bt' : F.src);   // «SQX + Demo» simula con el backtest
  const cmpX = () => window['cmp' + (F.p === 'mt5' ? 5 : 4)];
  const accOne = a => (a && !String(a).includes('|') ? a : '');
  // «SQX + Demo»: EAs con demo real cuya coincidencia SQX vs Demo llega al mínimo
  function mixInfo() {
    const cx = cmpX(), withDemo = A().strats(F.p, 'demo', F.acc).map(x => x.id), ok = new Set();
    if (cx) withDemo.forEach(id => { const ci = cx.info(id, accOne(F.acc)); if (ci && ci.cov * 100 >= F.cmin) ok.add(id); });
    return { ok, nDemo: withDemo.length, nLib: A().strats(F.p, 'bt', '').length, ready: !!(cx && cx.state && cx.state.data) };
  }
  const mixOk = id => (F.src !== 'mix' || mixInfo().ok.has(id));
  const mulb = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // Modo «Portafolios»: el portafolio elegido. Modos «Favoritos» / «Todos con datos»: un portafolio virtual con esas estrategias (con datos en la fuente y cuentas elegidas)
  function virtP() {
    const mx = F.src === 'mix' ? mixInfo().ok : null, have = new Set(A().strats(F.p, rs(), F.acc).map(x => x.id).filter(i => !mx || mx.has(i)));
    const ids = F.mode === 'pick' ? [...have].filter(i => F.pick[F.p].includes(i)) : F.mode === 'fav' ? (window.favs && window.favs.useIds ? window.favs.useIds(F.p) : []).map(i => String(i).replace(/\./g, '_')).filter(i => have.has(i)) : [...have];
    return { id: '__' + F.mode, name: F.mode === 'pick' ? 'EAs elegidos' : F.mode === 'fav' ? 'Favoritos' : 'Todos con datos', ids, risk: {}, saved: true, virtual: true };
  }
  const curP = () => (F.mode === 'port' || F.mode === 'saved' ? A().ports(F.p).find(x => x.id === F.pid) : virtP());

  /* ---------- operaciones escaladas por el riesgo ---------- */
  function scaled(p, rk, mult) {
    const out = [];
    p.ids.forEach(id => {
      const t = A().trades(F.p, id, rs(), F.acc); if (!t.length) return;
      const l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((s, x) => s + x[1], 0) / l.length : 0, r = ((rk || F.risk)[id] > 0 ? (rk || F.risk)[id] : A().riskDefault(F.p, id)) * (mult || 1), m = aL > 0 ? r / aL : 1;
      t.forEach(x => { const v = x[1] * m; out.push([x[0], F.rz.on ? (v > 0 ? v * (1 - F.rz.w / 100) : v * (1 + F.rz.l / 100)) : v]); });   // modo realista: slippage y comisiones
    });
    out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return out;
  }

  /* ---------- un intento (cuenta nueva) ---------- */
  function attempt(tr) { // tr: [[claveDia, pnl]] en orden
    const cap = F.cap, ph = F.p2.on ? [F.p1, F.p2] : [F.p1], rows = [];
    let phase = 0, bal = cap, dayStart = cap, cur = null, n = 0, outcome = 'nc', days = new Set(), pdays = new Set(), i = 0, sk = null, k0 = null, kEnd = null, skipD = null, mf = 0, soft = false;
    const mg = F.rz.on ? F.rz.mg / 100 : 1, mgBurn = F.rz.on && F.rz.mode === 'burn';
    for (; i < tr.length; i++) {
      const [d, v] = tr[i], P = ph[phase], tgt = P.t / 100 * cap;
      if (d === skipD) continue; // la fase siguiente empieza al día siguiente
      if (k0 === null) k0 = d; if (sk === null) sk = d;
      if (d !== cur) { cur = d; dayStart = bal; }
      days.add(d); pdays.add(d); bal += v; n++; kEnd = d;
      const fd = (dayStart - bal) / (P.d / 100 * cap), ft = (cap - bal) / (P.m / 100 * cap), fx = Math.max(fd, ft); if (fx > mf) mf = fx;
      const real = fd > 1 || ft > 1;
      if (real || (mgBurn && fx > mg)) { rows.push({ phase: phase + 1, pnl: bal - cap, target: tgt, n, res: 'burn', soft: !real, near: mf, sk, ek: d, dys: pdays.size }); outcome = 'burn'; soft = !real; break; }
      if (bal - cap >= tgt) {
        const last = phase === ph.length - 1; rows.push({ phase: phase + 1, pnl: bal - cap, target: tgt, n, res: last ? 'pass' : 'next', near: mf, sk, ek: d, dys: pdays.size });
        if (last) { outcome = 'pass'; break; }
        phase++; bal = cap; dayStart = cap; n = 0; pdays = new Set(); sk = null; skipD = d; mf = 0;
      }
    }
    if (outcome === 'nc' && tr.length) rows.push({ phase: phase + 1, pnl: bal - cap, target: ph[phase].t / 100 * cap, n, res: 'nc', near: mf, sk: sk || kEnd, ek: kEnd, dys: pdays.size });
    return { rows, outcome, soft, days: days.size, k0, kEnd };
  }
  const cal = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5 + 1;   // días naturales entre dos fechas AAAA-MM-DD (incluidos)
  const addM = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12) + 1; return y + '-' + String(m).padStart(2, '0'); };

  /* ---------- simulación ---------- */
  function simulate(pa, o) {
    o = o || {}; const p = pa || curP(); if (!p) return null; const sims = o.sims === undefined ? F.sims : o.sims;
    const tr = scaled(p, o.rk, o.mult); if (!tr.length) return { empty: true };
    const byM = {}; tr.forEach(t => { (byM[t[0].slice(0, 7)] = byM[t[0].slice(0, 7)] || []).push([t[0].slice(0, 10), t[1]]); });
    const months = Object.keys(byM).sort(), hist = [], H = { att: 0, pass: 0, burn: 0, soft: 0, edge: 0, nc: 0, mp: [], f1: [], f2: [] };
    const allTr = tr.map(t => [t[0].slice(0, 10), t[1]]);
    let startKey = months[0], guard = 0;
    while (startKey && guard++ < 1200) {
      const t = allTr.filter(x => x[0] >= startKey + '-01'); if (!t.length) break;
      const r = attempt(t); H.att++;
      if (r.outcome === 'pass') { H.pass++; H.mp.push(cal(r.k0, r.kEnd) / 30.44); r.rows.forEach(x => { if (x.phase === 1) H.f1.push(cal(x.sk, x.ek) / 30.44); else H.f2.push(cal(x.sk, x.ek) / 30.44); }); } else if (r.outcome === 'burn') { H.burn++; if (r.soft) H.soft++; } else H.nc++;
      if (F.rz.on) r.rows.forEach(x => { if (x.res !== 'burn' && x.near > F.rz.mg / 100) H.edge++; });
      r.rows.forEach(x => hist.push({ month: startKey, ...x, dd: cal(x.sk, x.ek) }));
      if (r.outcome === 'nc') break;
      startKey = addM(r.kEnd.slice(0, 7), 1); // siguiente desafío: día 1 del mes siguiente al final de este
    }
    // Monte Carlo: se remuestrean días completos de operativa
    const dayMap = {}; tr.forEach(t => { (dayMap[t[0].slice(0, 10)] = dayMap[t[0].slice(0, 10)] || []).push(t[1]); });
    const days = Object.values(dayMap), cnt = months.map(m => new Set(byM[m].map(x => x[0])).size).sort((a, b) => a - b), D = Math.max(1, cnt[Math.floor((cnt.length - 1) / 2)]), M = Math.max(1, Math.min(months.length, 36));
    const rnd = mulb(11), nets = [], MC = { pass: 0, burn: 0, mp: [], f1: [], f2: [], pos: 0 };
    for (let s = 0; s < sims; s++) {
      let net = 0;
      const t = []; for (let j = 0; j < D * M; j++) { const d = days[Math.floor(rnd() * days.length)]; d.forEach(v => { t.push([j, v]); net += v; }); }
      let b = 0, g = 0;
      while (b < M && g++ < 400) {
        let i0 = 0; while (i0 < t.length && t[i0][0] < b * D) i0++;
        const tt = i0 ? t.slice(i0) : t; if (!tt.length) break;
        const r = attempt(tt);
        if (r.outcome === 'pass') { MC.pass++; MC.mp.push(r.days / D); r.rows.forEach(x => (x.phase === 1 ? MC.f1 : MC.f2).push(x.dys / D)); } else if (r.outcome === 'burn') MC.burn++;
        if (r.outcome === 'nc') break;
        b = Math.floor(r.kEnd / D) + 1; // siguiente desafío: el mes siguiente
      }
      nets.push(net); if (net > 0) MC.pos++;
    }
    let eq = 0, pk = 0, mdd = 0; const curve = [0], dates = [null], dayPnl = {}; tr.forEach(t => { eq += t[1]; curve.push(eq); dates.push(t[0]); if (eq > pk) pk = eq; if (pk - eq > mdd) mdd = pk - eq; dayPnl[t[0].slice(0, 10)] = (dayPnl[t[0].slice(0, 10)] || 0) + t[1]; });
    const worstDay = Math.min(0, ...Object.values(dayPnl));
    const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const cm = o.quick ? { avg: null } : A().corr(F.p, p.ids, rs(), F.acc);
    return { hist, H, mdd, worstDay, cm, months: months.length, MC, nets, curve, dates, net: eq, M, D, mcPass: MC.pass / Math.max(1, sims), mcBurn: MC.burn / Math.max(1, sims), mcNet: avg(nets), mcPos: 100 * MC.pos / Math.max(1, sims), hmp: avg(H.mp), hf1: avg(H.f1), hf2: avg(H.f2), mmp: avg(MC.mp), mf1: avg(MC.f1), mf2: avg(MC.f2) };
  }

  /* ---------- pantalla ---------- */
  const PN = () => F.p.toUpperCase();
  function shell() {
    const viewSeg = () => `<div class="seg" id="fView"><div data-v="sim" class="${F.view === 'sim' ? 'on' : ''}">🧪 Simulador</div><div data-v="plan" class="${F.view === 'plan' ? 'on' : ''}">★ Plan de cuentas</div></div>`;
    const bindView = () => $$('#fView [data-v]').forEach(d => d.onclick = () => { F.view = d.dataset.v; try { localStorage.setItem('fgxFondView', F.view); } catch (e) { /* ok */ } shell(); });
    if (F.view === 'plan' && window.planFond) { $('#fmain').innerHTML = viewSeg() + '<div id="planMain"></div>'; bindView(); window.planFond.mount(); return; }
    const L = A().ports(F.p), accs = A().accounts(F.p);
    if (F.mode === 'fav' && window.favs && window.favs.setOnly) window.favs.setOnly(F.p, true);   // el panel de exclusiones de favoritos depende de este interruptor
    if (!L.find(x => x.id === F.pid)) { F.pid = L.length ? L[0].id : ''; F.risk = {}; }
    $('#fmain').innerHTML = `
      ${viewSeg()}<div class="seg" id="fPlat"><div data-p="mt4" class="${F.p === 'mt4' ? 'on' : ''}">MT4</div><div data-p="mt5" class="${F.p === 'mt5' ? 'on' : ''}">MT5</div></div>
      <div class="sec">🏦 Simulador de cuenta fondeada · ${PN()}</div>
      <div class="lead">Elige qué estrategias simular (un portafolio, tus favoritos o todas las que tengan datos) y configura las fases. La app simula los desafíos uno tras otro: el día 1 del mes empieza la Fase 1 y sigue hasta que se supera o se quema. Si pasa la Fase 1, la Fase 2 empieza al día siguiente. Si pasa la Fase 2 o se quema, el siguiente desafío empieza el día 1 del mes siguiente.</div>
      <div class="f2">
        <div class="box"><h4>💼 Estrategias a simular</h4>
          <div class="dfilter" style="margin:0 0 12px;gap:10px"><span class="seg" id="fSrc" style="margin:0"><div data-s="demo" class="${F.src === 'demo' ? 'on' : ''}">Demo real</div><div data-s="bt" class="${F.src === 'bt' ? 'on' : ''}">Backtest SQX</div><div data-s="mix" class="${F.src === 'mix' ? 'on' : ''}" title="Simula con el backtest de SQX, solo con los EAs que tienen demo y coherencia SQX vs Demo suficiente">SQX + Demo</div></span></div>
          <div id="fMix" style="${F.src === 'mix' ? '' : 'display:none'};margin:0 0 12px"><div class="hint" id="fMixI" style="line-height:1.6"></div><div class="hint" style="margin:10px 0 4px">Coincidencia mínima (SQX vs Demo): <b style="color:#18b4ff" id="fCminV">${F.cmin}%</b></div><input type="range" id="fCmin" min="30" max="95" step="5" value="${F.cmin}" style="width:100%;max-width:340px"></div>
          <label class="fl" style="margin-bottom:6px">¿Qué estrategias simular?</label>
          <div class="dfilter" style="margin:0;gap:10px"><span class="seg" id="fMode" style="margin:0"><div data-m="port" class="${F.mode === 'port' ? 'on' : ''}">💼 Portafolios</div><div data-m="fav" class="${F.mode === 'fav' ? 'on' : ''}">⭐ Favoritos (${window.favs && window.favs.idsOf ? window.favs.idsOf(F.p).length : 0})</div><div data-m="all" class="${F.mode === 'all' ? 'on' : ''}">Todos con datos</div><div data-m="pick" class="${F.mode === 'pick' ? 'on' : ''}">🔎 Elegir EAs (${F.pick[F.p].length})</div><div data-m="saved" class="${F.mode === 'saved' ? 'on' : ''}">📚 Todos mis guardados (${L.filter(x => x.saved).length})</div></span></div>
          <div style="margin-top:12px;${F.mode === 'port' ? '' : 'display:none'}"><select class="in" id="fSel">${L.length ? L.map(x => `<option value="${esc(x.id)}" ${x.id === F.pid ? 'selected' : ''}>${esc(x.name)} (${x.ids.length} estrategias${x.saved ? '' : ' · sin guardar'})</option>`).join('') : '<option value="">— No hay portafolios en ' + PN() + ' —</option>'}</select></div>
          <div style="margin-top:12px"><span style="${F.src === 'demo' || F.src === 'mix' ? '' : 'display:none'}">Cuentas de demo: <details id="fAccD" style="display:inline-block;position:relative;vertical-align:middle"><summary class="in" style="cursor:pointer;list-style:none;padding:5px 10px;min-width:150px">${F.acc ? esc(String(F.acc).split('|').join(', ')) : 'Todas las cuentas'} ▾</summary><div style="position:absolute;z-index:30;margin-top:4px;background:#0a1424;border:1px solid var(--line2,rgba(120,170,230,.3));border-radius:10px;padding:8px 12px;min-width:210px;max-height:260px;overflow:auto;box-shadow:0 8px 24px rgba(0,0,0,.5)"><label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="checkbox" id="fAccAll" ${F.acc ? '' : 'checked'}> <b>Todas</b></label>${accs.map(a => `<label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="checkbox" class="fAccC" value="${esc(a)}" ${F.acc && F.acc.split('|').includes(a) ? 'checked' : ''}> ${esc(a)}</label>`).join('')}<div style="text-align:right;margin-top:6px"><button type="button" class="btn sm p" id="fAccOk">Listo</button></div></div></details></span></div>
          ${F.mode === 'pick' ? '<div id="fPick" class="fpick"></div>' : ''}
          ${F.mode === 'fav' && window.favs && window.favs.panel ? '<div style="margin-top:10px">' + window.favs.panel(F.p) + '</div>' : ''}<div class="hint" id="fInfo" style="margin-top:8px;font-size:12px"></div></div>
        <div class="box"><h4>💰 Capital y Monte Carlo</h4>
          <label class="fl">Capital de la cuenta ($)</label><input class="in" id="fCap" value="${F.cap}">
          <label class="fl" style="margin-top:10px">🎲 Simulaciones Monte Carlo: <b class="blue" id="fMcv">${F.sims}</b></label><input type="range" min="50" max="1000" step="50" value="${F.sims}" id="fMc"></div>
      </div>
      <div class="f2">
        <div class="box ph1"><h4>🎯 Fase 1 — Desafío</h4>
          <label class="fl">Objetivo ganancia: <b class="pos" id="a1">${F.p1.t}%</b></label><input type="range" min="1" max="30" step="0.5" value="${F.p1.t}" data-k="p1.t" data-l="a1">
          <label class="fl" style="margin-top:12px">Max DD diario: <b class="neg" id="a2">${F.p1.d}%</b></label><input type="range" min="1" max="20" step="0.5" value="${F.p1.d}" data-k="p1.d" data-l="a2">
          <label class="fl" style="margin-top:12px">Max DD total: <b class="neg" id="a3">${F.p1.m}%</b></label><input type="range" min="1" max="30" step="0.5" value="${F.p1.m}" data-k="p1.m" data-l="a3"></div>
        <div class="box ph2"><h4>🏆 Fase 2 — Verificación</h4>
          <label class="fl" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fP2" ${F.p2.on ? 'checked' : ''} style="accent-color:var(--gold)"> Activar Fase 2</label>
          <label class="fl" style="margin-top:8px">Objetivo ganancia: <b class="gold" id="b1">${F.p2.t}%</b></label><input type="range" min="1" max="20" step="0.5" value="${F.p2.t}" data-k="p2.t" data-l="b1">
          <label class="fl" style="margin-top:12px">Max DD diario: <b class="neg" id="b2">${F.p2.d}%</b></label><input type="range" min="1" max="20" step="0.5" value="${F.p2.d}" data-k="p2.d" data-l="b2">
          <label class="fl" style="margin-top:12px">Max DD total: <b class="neg" id="b3">${F.p2.m}%</b></label><input type="range" min="1" max="30" step="0.5" value="${F.p2.m}" data-k="p2.m" data-l="b3"></div>
      </div>
      <div class="box"><details id="fRiskD" ${(F.ro[F.mode] === undefined ? F.mode === 'port' || F.mode === 'pick' : F.ro[F.mode]) ? 'open' : ''}><summary style="cursor:pointer;list-style:none"><h4 style="display:inline-block;margin:0">⚖ Riesgo por trade por estrategia ($) <span class="hint" id="fRiskN" style="font-weight:400"></span></h4></summary><div class="hint" style="margin:10px 0 12px;font-size:12px">Ajusta el riesgo individual de cada estrategia. Afecta al DD y al profit simulados. Parte del riesgo del portafolio (o de tu riesgo por defecto).</div><div id="fRisk" style="max-height:420px;overflow-y:auto"></div></details></div>
      <div class="box"><h4>🧪 Realismo (modo estrés)</h4>
        <label class="fl" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="zOn" ${F.rz.on ? 'checked' : ''} style="accent-color:var(--gold)"> Activar modo realista</label>
        <div class="hint" style="margin:6px 0 12px;font-size:12px;line-height:1.55">El simulador solo ve operaciones cerradas y sin costes. Este modo lo acerca a una cuenta real: recorta ganancias y alarga pérdidas (slippage, spreads, comisiones) y deja un <b>margen de seguridad</b> frente al drawdown, porque una prop firm mide el equity con las operaciones abiertas en negativo.</div>
        <div class="f2" style="margin:0">
          <div><label class="fl">Margen de seguridad: <b class="gold" id="zMgv">${F.rz.mg}%</b> del límite de DD</label><input type="range" min="50" max="100" step="5" value="${F.rz.mg}" id="zMg"><label class="fl" style="margin-top:10px">Si lo supera</label><select id="zMo" class="in" style="width:auto"><option value="burn" ${F.rz.mode === 'burn' ? 'selected' : ''}>Contarla como quemada</option><option value="warn" ${F.rz.mode === 'warn' ? 'selected' : ''}>Solo avisar con ⚠</option></select></div>
          <div><label class="fl">Ganancias recortadas: <b class="blue" id="zWv">${F.rz.w}%</b></label><input type="range" min="0" max="30" step="1" value="${F.rz.w}" id="zW"><label class="fl" style="margin-top:10px">Pérdidas alargadas: <b class="neg" id="zLv">${F.rz.l}%</b></label><input type="range" min="0" max="30" step="1" value="${F.rz.l}" id="zL"></div>
        </div></div>
      <button class="bigbtn" id="fGo">📅 SIMULAR MES A MES</button>
      <div id="fRes" style="margin-top:26px"></div>
      <div id="fAuto"></div>`;
    bindView();
    $$('#fPlat div').forEach(d => d.onclick = async () => { F.p = d.dataset.p; F.pid = ''; F.acc = ''; F.res = null; await enter(); });
    if (window.favs && window.favs.bindPanel) window.favs.bindPanel(F.p, () => { F.res = null; shell(); });
    $$('#fMode div').forEach(d => d.onclick = () => {
      F.mode = d.dataset.m; try { localStorage.setItem('fgxFondMode', F.mode); } catch (e) { /* ok */ }
      if (window.favs && window.favs.setOnly && F.mode !== 'port') window.favs.setOnly(F.p, F.mode === 'fav');   // «Favoritos» = solo marcados; «Todos» = sin filtro (lo comparten los demás generadores)
      F.res = null; F.risk = {}; shell();
    });
    $$('#fSrc div').forEach(d => d.onclick = async () => { F.src = d.dataset.s; F.res = null; try { localStorage.setItem('fgxFondSrc', F.src); } catch (e) { /* ok */ } if (F.src === 'mix' && cmpX() && cmpX().ensure) { const mi = $('#fMixI'); try { await cmpX().ensure(); } catch (e) { /* sin coincidencia */ } } shell(); });
    const cm = $('#fCmin'); if (cm) { cm.oninput = () => { F.cmin = +cm.value; $('#fCminV').textContent = F.cmin + '%'; mixLine(); }; cm.onchange = () => { try { localStorage.setItem('fgxFondCmin', F.cmin); } catch (e) { /* ok */ } F.res = null; if (F.mode !== 'port') shell(); else { renderInfo(); mountBottom(); } }; }
    mixLine();
    const setAcc = v => { F.acc = v; F.res = null; const sm = $('#fAccD summary'); if (sm) sm.textContent = (v ? v.split('|').join(', ') : 'Todas las cuentas') + ' ▾'; const al = $('#fAccAll'); if (al) al.checked = !v; $$('.fAccC').forEach(x => { x.checked = !!v && v.split('|').includes(x.value); }); renderInfo(); renderRisk(); renderRes(); };
    $$('.fAccC').forEach(c => c.onchange = () => setAcc($$('.fAccC').filter(x => x.checked).map(x => x.value).join('|')));
    const fao = $('#fAccOk'); if (fao) fao.onclick = () => { const d = $('#fAccD'); if (d) d.open = false; };
    const faa = $('#fAccAll'); if (faa) faa.onchange = () => setAcc('');
    $('#fSel').onchange = e => { F.pid = e.target.value; F.risk = {}; F.res = null; renderInfo(); renderRisk(); renderRes(); };
    $('#fCap').onchange = e => { const v = Number(String(e.target.value).replace(/[^\d.]/g, '')); if (v > 0) F.cap = v; e.target.value = F.cap; };
    $('#fMc').oninput = e => { F.sims = Number(e.target.value); $('#fMcv').textContent = F.sims; };
    $$('input[data-k]').forEach(i => i.oninput = () => { const [a, b] = i.dataset.k.split('.'); F[a][b] = Number(i.value); $('#' + i.dataset.l).textContent = i.value + '%'; });
    $('#fP2').onchange = e => { F.p2.on = e.target.checked; };
    const zch = () => { saveRz(); F.res = null; renderInfo(); renderRes(); };
    $('#zOn').onchange = e => { F.rz.on = e.target.checked; zch(); };
    $('#zMg').oninput = e => { F.rz.mg = Number(e.target.value); $('#zMgv').textContent = F.rz.mg + '%'; }; $('#zMg').onchange = zch;
    $('#zMo').onchange = e => { F.rz.mode = e.target.value; zch(); };
    $('#zW').oninput = e => { F.rz.w = Number(e.target.value); $('#zWv').textContent = F.rz.w + '%'; }; $('#zW').onchange = zch;
    $('#zL').oninput = e => { F.rz.l = Number(e.target.value); $('#zLv').textContent = F.rz.l + '%'; }; $('#zL').onchange = zch;
    $('#fGo').onclick = () => { $('#fRes').innerHTML = '<div class="ph">Simulando…</div>'; setTimeout(() => { try { F.res = simulate(); } catch (e) { F.res = null; toast('Error: ' + e.message); } renderRes(); }, 40); };
    if (F.mode === 'pick') paintPick();
    renderInfo(); renderRisk(); renderRes();
    mountBottom();
  }
  function mountBottom() {
    if (F.mode === 'saved') { const rb = $('#fRiskD'); if (rb && rb.closest('.box')) rb.closest('.box').style.display = 'none'; const g = $('#fGo'); if (g) g.style.display = 'none'; const r = $('#fRes'); if (r) r.style.display = 'none'; const sel = $('#fSel'); if (sel && sel.parentNode) sel.parentNode.style.display = 'none'; if (window.fondAll) window.fondAll.mount(); }
    else if (window.fondAuto) window.fondAuto.mount();
  }
  // Lista de todos los EAs con datos: buscador, casillas y riesgo ($) de los elegidos
  function paintPick() {
    const el = $('#fPick'); if (!el) return;
    const mx = F.src === 'mix' ? mixInfo().ok : null, all = A().strats(F.p, rs(), F.acc).filter(x => !mx || mx.has(x.id)), sel = F.pick[F.p];
    const q = F.pq.trim().toLowerCase().replace(/\./g, '_'), nm = x => { const m = A().meta(F.p, x.id) || {}; return [x.id, m.asset || x.asset, m.tf || x.tf, m.direction || m.dir || ''].join(' ').toLowerCase(); };
    const vis = all.filter(x => !q || q.split(/\s+/).every(w => nm(x).includes(w)));
    const d = F.p === 'mt5' ? window.demo5 : window.demo4;
    const chips = sel.filter(i => all.some(x => x.id === i)).map(i => `<span class="fpchip" data-pc="${esc(i)}">${esc(String(i).replace(/_/g, '.'))} ✕</span>`).join('');
    el.innerHTML = `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input class="in" id="fPq" placeholder="Buscar EA, activo o timeframe…" value="${esc(F.pq)}" style="width:320px;max-width:100%"><span class="hint">Mostrando ${vis.length} de ${all.length} EAs</span><span style="margin-left:auto;display:flex;gap:14px"><a href="#" class="fplnk" id="fPall">Marcar visibles</a><a href="#" class="fplnk" id="fPnone">Quitar todos</a></span></div>
      <div class="hint" style="margin:4px 0 8px">Elegidos (${sel.filter(i => all.some(x => x.id === i)).length}): ${chips || '<i>ninguno todavía — marca los que quieras simular</i>'}</div>
      <div class="fplist">${vis.map(x => { const on = sel.includes(x.id), m = A().meta(F.p, x.id) || {}, r = F.risk[x.id] > 0 ? F.risk[x.id] : A().riskDefault(F.p, x.id);
        return `<div class="fprow ${on ? 'on' : ''}"><label style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer"><input type="checkbox" data-pk="${esc(x.id)}" ${on ? 'checked' : ''}><b style="font-family:var(--mono)">${esc(String(x.id).replace(/_/g, '.'))}</b><small style="color:var(--dimmer);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc([m.asset || x.asset, m.tf || x.tf].filter(Boolean).join(' · '))} · ${x.n} trades</small></label>
        <button class="gbtn" data-pgl="${esc(x.id)}" title="Ver la ficha en la Librería">📚</button><button class="gbtn" data-pgd="${esc(x.id)}" ${d ? '' : 'disabled style="opacity:.35"'} title="Ver este EA en Demo real">🖥</button>
        ${on ? `<span class="fprisk">$<input class="in" data-pr="${esc(x.id)}" value="${r}"></span>` : ''}</div>`; }).join('') || '<div class="empty2">Ningún EA coincide con la búsqueda.</div>'}</div>`;
    const upd = () => { F.res = null; savePick(); const b = $('#fMode [data-m=pick]'); if (b) b.textContent = '🔎 Elegir EAs (' + sel.length + ')'; paintPick(); renderInfo(); renderRisk(); renderRes(); };
    const q0 = $('#fPq'); q0.oninput = () => { F.pq = q0.value; const pos = q0.selectionStart; paintPick(); const n = $('#fPq'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('#fPick [data-pk]').forEach(c => c.onchange = () => { const i = sel.indexOf(c.dataset.pk); if (c.checked && i < 0) sel.push(c.dataset.pk); else if (!c.checked && i >= 0) sel.splice(i, 1); upd(); });
    $$('#fPick [data-pc]').forEach(c => c.onclick = () => { const i = sel.indexOf(c.dataset.pc); if (i >= 0) sel.splice(i, 1); upd(); });
    $('#fPall').onclick = e => { e.preventDefault(); vis.forEach(x => { if (!sel.includes(x.id)) sel.push(x.id); }); upd(); };
    $('#fPnone').onclick = e => { e.preventDefault(); sel.length = 0; upd(); };
    $$('#fPick [data-pr]').forEach(i => { i.onclick = ev => ev.stopPropagation(); i.onchange = () => { const v = Number(String(i.value).replace(/[^\d.]/g, '')); if (v > 0) { F.risk[i.dataset.pr] = v; F.res = null; renderInfo(); renderRisk(); } else i.value = F.risk[i.dataset.pr] > 0 ? F.risk[i.dataset.pr] : A().riskDefault(F.p, i.dataset.pr); }; });
    $$('#fPick [data-pgl]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (window.goFicha) window.goFicha(F.p, b.dataset.pgl); });
    $$('#fPick [data-pgd]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (d && d.openEA) d.openEA(b.dataset.pgd, ''); });
  }
  function mixLine() {
    const el = $('#fMixI'); if (!el || F.src !== 'mix') return; const m = mixInfo();
    el.innerHTML = !m.ready ? 'Calculando la coincidencia SQX vs Demo…' : `✔ Simula con el <b>backtest de SQX</b>, solo con los EAs que tienen <b>demo real</b> y coincidencia ≥ ${F.cmin} %: <b style="color:#2ee6a0">${m.ok.size}</b> EAs cumplen, de ${m.nDemo} con demo y ${m.nLib} en la Librería${m.nDemo - m.ok.size > 0 ? ` <span style="color:var(--dimmer)">(${m.nDemo - m.ok.size} con demo quedan fuera por coincidencia baja)</span>` : ''}.`;
  }
  function renderInfo() {
    const p = curP(), el = $('#fInfo'); if (!el) return;
    if (!p) { el.textContent = 'Crea y guarda un portafolio en la pestaña Portafolios.'; return; }
    const tr = scaled(p); el.textContent = `${p.ids.length} estrategias · ${tr.length} trades ${F.src === 'demo' ? 'de demo' : F.src === 'mix' ? 'de backtest (SQX + Demo)' : 'de backtest'}${tr.length ? ' · ' + dm(tr[0][0].slice(0, 10)) + ' → ' + dm(tr[tr.length - 1][0].slice(0, 10)) : ''}`;
  }
  function renderRisk() {
    const p = curP(), el = $('#fRisk'); if (!el) return;
    const dd = $('#fRiskD'), nn = $('#fRiskN'), lab = () => { if (nn) nn.textContent = p ? '· ' + p.ids.length + ' EAs ' + (dd && dd.open ? '' : '(pulsa para ajustar)') : ''; };
    if (dd) dd.ontoggle = () => { F.ro[F.mode] = dd.open; lab(); };
    lab();
    if (!p) { el.innerHTML = '<div class="empty2">Sin portafolio.</div>'; return; }
    el.innerHTML = p.ids.map(id => {
      const t = A().trades(F.p, id, rs(), F.acc), l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((s, x) => s + x[1], 0) / l.length : 0, r = F.risk[id] > 0 ? F.risk[id] : (p.risk && p.risk[id] > 0 ? p.risk[id] : A().riskDefault(F.p, id)), m = A().meta(F.p, id);
      F.risk[id] = r;
      return `<div class="risk" style="display:flex;align-items:center;gap:14px;padding:8px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0;font-family:var(--mono);font-size:12.5px">${esc(id)}<small style="display:block;color:var(--dimmer);font-family:var(--sans)">${esc([m.asset, m.tf].filter(Boolean).join(' · '))} · ${t.length ? 'Pérdida media base ' + money(aL) + ' · x' + f(aL > 0 ? r / aL : 1, 1) : 'sin datos'}</small></div>
        <input type="range" data-rs="${esc(id)}" style="width:170px;margin:0" min="50" max="2000" step="50" value="${Math.min(2000, Math.max(50, r))}"><input class="in" data-rn="${esc(id)}" style="width:84px;padding:5px 8px;text-align:right" value="${r}"></div>`;
    }).join('') || '<div class="empty2">El portafolio está vacío.</div>';
    const set = (id, v) => { F.risk[id] = v; F.res = null; renderInfo(); const pi = $(`#fPick [data-pr="${CSS.escape(id)}"]`); if (pi) pi.value = v; const sl = $(`[data-rs="${CSS.escape(id)}"]`), nb = $(`[data-rn="${CSS.escape(id)}"]`); if (sl) sl.value = Math.min(2000, Math.max(50, v)); if (nb) nb.value = v; };
    $$('#fRisk [data-rs]').forEach(i => i.oninput = () => set(i.dataset.rs, Number(i.value)));
    $$('#fRisk [data-rn]').forEach(i => i.onchange = () => { const v = Number(String(i.value).replace(/[^\d.]/g, '')); if (v > 0) set(i.dataset.rn, v); else i.value = F.risk[i.dataset.rn]; });
    if (p.ids.length) {   // guardar estos riesgos como un portafolio nuevo (el original no se toca)
      const foot = document.createElement('div'); foot.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)';
      foot.innerHTML = `<input class="in" id="fSvName" style="flex:1;min-width:220px;max-width:420px" value="${esc(p.name.replace(/ · riesgo propio$/, '') + ' · riesgo propio')}"><button class="btn p" id="fSvCopy">💾 Guardar como copia</button><span class="hint">Guarda un portafolio nuevo en Portafolios con estos riesgos. El original no se toca.</span>`;
      el.appendChild(foot);
      $('#fSvCopy').onclick = async () => {
        const name = ($('#fSvName').value || '').trim(); if (!name) { toast('Pon un nombre para la copia.'); return; }
        const risk = {}; p.ids.forEach(id => { risk[id] = F.risk[id] > 0 ? F.risk[id] : A().riskDefault(F.p, id); });
        try { await A().addSaved(F.p, { name, ids: p.ids, risk, source: p.source || rs() }); toast('✔ Guardada como «' + name + '» en Portafolios'); shell(); } catch (e) { toast('No se pudo guardar: ' + e.message); }
      };
    }
  }
  const RESX = { burnsoft: ['⚠️ QUEMADA (margen)', 'var(--red)'] };
  const RES = { pass: ['✅ PASA', 'var(--green)'], next: ['➡️ F2', '#4aa8ff'], burn: ['❌ QUEMADA', 'var(--red)'], nc: ['⏳ EN CURSO', 'var(--dim)'] };
  function renderRes() {
    const el = $('#fRes'); if (!el) return; const r = F.res;
    if (!r) { el.innerHTML = ''; return; }
    if (r.empty) { el.innerHTML = '<div class="box"><b class="gold">No hay operaciones con estos datos.</b><div class="hint" style="margin-top:6px">Revisa la fuente (Demo / Backtest) o la cuenta.</div></div>'; return; }
    const cards = [['DESAFÍOS INICIADOS', f(r.H.att), 'Uno tras otro, el día 1 del mes', ''], ['PASADAS', f(r.H.pass), F.p2.on ? 'Fases 1 y 2 completadas' : 'Desafío superado', 'var(--green)'], ['QUEMADAS', f(r.H.burn), F.rz.on && r.H.soft ? `${r.H.soft} por margen de seguridad` : 'Cuentas perdidas', 'var(--red)'], ...(F.rz.on ? [['AL BORDE DEL LÍMITE', f(r.H.edge), `Fases superadas pasando del ${F.rz.mg}% del DD`, 'var(--gold)']] : []), ['EN CURSO', f(r.H.nc), 'Sin terminar al acabar los datos', 'var(--dim)'],
      ['BENEFICIO DIRECTO', (r.net >= 0 ? '+ ' : '- ') + money(Math.abs(r.net)).replace('-', ''), 'Net histórico del portafolio', r.net >= 0 ? 'var(--green)' : 'var(--red)'], ['% RENTABLE MC', f(r.mcPos, 1) + '%', 'Sims con beneficio', 'var(--green)'],
      ['NET MC MEDIO', (r.mcNet >= 0 ? '+ ' : '- ') + money(Math.abs(r.mcNet)).replace('-', ''), `Media de ${F.sims} sims · ${r.M} meses`, r.mcNet >= 0 ? 'var(--green)' : 'var(--red)'], ['PASADAS MC MEDIA', f(r.mcPass, 1), 'Por simulación', '#4aa8ff'], ['QUEMADAS MC MEDIA', f(r.mcBurn, 1), 'Por simulación', '#ff9a4a'],
      ['MAX DD HISTÓRICO', money(-r.mdd), `${f(100 * r.mdd / F.cap, 1)}% del capital · límite total F1 ${F.p1.m}%`, r.mdd > F.p1.m / 100 * F.cap ? 'var(--red)' : 'var(--gold)'], ['PEOR DÍA', money(r.worstDay), `${f(100 * -r.worstDay / F.cap, 1)}% del capital · límite diario F1 ${F.p1.d}%`, r.worstDay < -F.p1.d / 100 * F.cap ? 'var(--red)' : 'var(--gold)'],
      ['CORRELACIÓN MEDIA', r.cm.avg === null ? '—' : f(100 * r.cm.avg, 0) + '%', 'P&L diario entre estrategias', r.cm.avg === null ? 'var(--dim)' : r.cm.avg > 0.6 ? 'var(--red)' : r.cm.avg > 0.3 ? 'var(--gold)' : 'var(--green)'], ['CORRELACIÓN MÁXIMA', r.cm.max ? f(100 * r.cm.max.v, 0) + '%' : '—', r.cm.max ? r.cm.max.a + ' · ' + r.cm.max.b : 'Hacen falta 2+ estrategias', r.cm.max ? (r.cm.max.v > 0.6 ? 'var(--red)' : r.cm.max.v > 0.3 ? 'var(--gold)' : 'var(--green)') : 'var(--dim)'],
      ['MESES MEDIOS PARA PASAR', r.H.mp.length ? f(r.hmp, 1) : '—', r.H.mp.length ? (F.p2.on ? `F1 ${f(r.hf1, 1)} + F2 ${f(r.hf2, 1)} meses · histórico` : 'Desde el inicio · histórico') : 'Ninguna prueba superada', 'var(--green)'], ['MESES MEDIOS (MC)', r.MC.mp.length ? f(r.mmp, 1) : '—', r.MC.mp.length ? (F.p2.on ? `F1 ${f(r.mf1, 1)} + F2 ${f(r.mf2, 1)} meses · Monte Carlo` : 'Desde el inicio · Monte Carlo') : 'Ninguna prueba superada', '#4aa8ff']];
    const rows = r.hist.map(x => { const q = x.res === 'burn', c = RES[x.res][1], [y, m] = x.month.split('-');
      return `<tr style="${q ? 'background:rgba(255,93,120,.06)' : ''}"><td style="color:#fff">${MES[+m - 1]} ${y}<small style="display:block;color:var(--dimmer);font-size:10px">${x.sk ? dm(x.sk) + ' → ' + dm(x.ek) : ''}</small></td><td style="text-align:left">Fase ${x.phase}</td><td style="color:${x.pnl >= 0 ? (q ? 'var(--red)' : '#4aa8ff') : 'var(--red)'}">${x.pnl >= 0 ? '+' : ''}${f(x.pnl, 2)}</td><td style="color:var(--dimmer)">$${f(x.target)}</td><td>${x.n}</td><td style="color:var(--dimmer)">${f(x.dd)}</td><td style="text-align:left;color:${c}">${x.soft ? RESX.burnsoft[0] : RES[x.res][0]}${F.rz.on && !q && x.res !== 'nc' && x.near > F.rz.mg / 100 ? ` <span title="Llegó al ${f(x.near * 100, 0)}% del límite de DD" style="color:var(--gold)">⚠ ${f(x.near * 100, 0)}%</span>` : ''}</td><td style="width:160px"><div class="pb"><i style="width:${Math.min(100, Math.abs(x.pnl) / x.target * 100)}%;background:${c}"></i></div></td></tr>`; }).join('');
    el.innerHTML = `<div class="resh">📅 Desafíos uno tras otro — ${r.months} meses de datos</div>
      <div class="k11">${cards.map(k => `<div class="card"><div class="k">${k[0]}</div><div class="v" style="${k[3] ? 'color:' + k[3] : ''}">${k[1]}</div><div class="s">${k[2]}</div></div>`).join('')}</div>
      <div class="grid2" style="grid-template-columns:1.2fr 1fr"><div class="box"><h4>📈 Equity acumulada — histórico</h4><svg class="ch" id="fCh1"></svg></div><div class="box"><h4>🎲 Distribución Net Profit MC</h4><svg class="ch" id="fCh2"></svg></div></div>
      <div class="box"><h4>🔗 Correlación entre estrategias</h4>${A().corrHtml(r.cm)}</div>
      <div class="box"><h4>📅 Detalle de cada desafío</h4><div style="overflow:auto;max-height:520px"><table><tr><th>Inicio</th><th style="text-align:left">Fase</th><th>P&amp;L</th><th>Objetivo</th><th>Trades</th><th>Días</th><th style="text-align:left">Resultado</th><th>Barra</th></tr>${rows}</table></div>
      <div class="hint" style="margin-top:10px;line-height:1.6">Un solo desafío a la vez: empieza el día 1 del mes y sigue sin límite de tiempo hasta que se supera o se quema. Si pasa la Fase 1, la Fase 2 empieza al día siguiente (las operaciones que queden ese día no cuentan). Si pasa la Fase 2 o se quema, el siguiente desafío espera al día 1 del mes siguiente. Se quema si pierde más del DD diario (desde el balance a primera hora del día) o del DD total (desde el capital). «En curso» = el último desafío no ha terminado cuando acaban los datos. Con el modo realista activo las ganancias se recortan un ${F.rz.w}% y las pérdidas se alargan un ${F.rz.l}%, y el margen de seguridad es el ${F.rz.mg}% del límite de DD (${F.rz.mode === 'burn' ? 'si se supera, cuenta como quemada' : 'si se supera, solo se avisa'}). Los backtests de SQX son optimistas; el Monte Carlo remuestrea días completos de operativa (${r.D} días por mes, ${r.M} meses por simulación) y repite el mismo calendario.</div></div>`;
    lineChart($('#fCh1'), r.curve.map(v => v + F.cap), { dates: r.dates, bal: true });
    hist($('#fCh2'), r.nets);
  }
  function hist(el, vals) {
    const W = 760, H = 270, L = 40, R = 10, Tp = 12, Bt = 30, n = 15, mn = Math.min(...vals), mx = Math.max(...vals), w = (mx - mn) / n || 1, bins = new Array(n).fill(0);
    vals.forEach(v => { bins[Math.min(n - 1, Math.floor((v - mn) / w))]++; });
    const top = Math.max(...bins), bw = (W - L - R) / n, Y = v => Tp + (1 - v / top) * (H - Tp - Bt); el.setAttribute('viewBox', `0 0 ${W} ${H}`);
    el.innerHTML = [0, .5, 1].map(q => `<line x1="${L}" x2="${W - R}" y1="${Y(top * q)}" y2="${Y(top * q)}" stroke="rgba(120,170,230,.10)"/><text x="${L - 8}" y="${Y(top * q) + 4}" text-anchor="end" fill="#6c7d95" font-size="11" font-family="IBM Plex Mono,monospace">${Math.round(top * q)}</text>`).join('')
      + bins.map((v, i) => { const neg = mn + (i + .5) * w < 0, c = neg ? '#ff5d78' : '#18b4ff'; return `<rect x="${(L + i * bw + bw * .14).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${(bw * .72).toFixed(1)}" height="${(H - Bt - Y(v)).toFixed(1)}" rx="3" fill="${c}" opacity=".85"/>${i % 2 === 0 ? `<text x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="#6c7d95" font-size="9.5" font-family="IBM Plex Mono,monospace">${f((mn + (i + .5) * w) / 1000, 0)}k</text>` : ''}`; }).join('');
  }
  async function enter() {
    if (!$('#fmain') || !A()) return;
    $('#fmain').innerHTML = '<div class="empty2">Cargando portafolios…</div>';
    try { await A().load(F.p, true); } catch (e) { /* se muestra vacío */ }
    shell();
  }
  window.fond = { enter, refresh: shell, edit: (id, risk) => { F.mode = 'port'; try { localStorage.setItem('fgxFondMode', 'port'); } catch (e) { /* ok */ } F.pid = id; F.risk = risk || {}; F.res = null; shell(); window.scrollTo(0, 0); }, _t: { simulate, F, attempt, cal, addM } };
})();
