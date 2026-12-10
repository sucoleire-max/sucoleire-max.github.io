// public/arbol.js — «Árbol» de estrategias: activo → tipo → dirección → timeframe, con huecos y prioridades.
// Cuenta lo que hay en la Librería y lo que va bien en Demo real (las que pierden no cuentan).
(function () {
  const E = s => esc(String(s == null ? '' : s));
  const DIRS = [['long', '🟢 Largo', 'Largos'], ['short', '🔴 Corto', 'Cortos'], ['longshort', '🟡 L+C', 'Largos y Cortos']], DIRX = { '': ['⚪ Sin dir.', 'Sin dirección'] };
  const dirLab = d => (DIRS.find(x => x[0] === d) || [d, DIRX[''][0]])[1], dirTxt = d => (DIRS.find(x => x[0] === d) || [d, '', DIRX[''][1]])[2];
  const TFO = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];
  const SIN = 'Sin tipo';
  const A = { plat: 'mt4', view: 'tree', asset: null, tf: 'Todos', loaded: false, busy: false, D: {}, seg: null, err: '' };
  try { const z = JSON.parse(localStorage.getItem('fgxArbol') || 'null'); if (z) { if (['mt4', 'mt5', 'both'].includes(z.plat)) A.plat = z.plat; if (['tree', 'cards'].includes(z.view)) A.view = z.view; } } catch (e) { /* ok */ }
  const savePrefs = () => { try { localStorage.setItem('fgxArbol', JSON.stringify({ plat: A.plat, view: A.view })); } catch (e) { /* ok */ } };
  const plats = () => (A.plat === 'both' ? ['mt4', 'mt5'] : [A.plat]);
  const pre = p => (p === 'mt5' ? '/api/mt5' : '/api');
  const norm = s => String(s || '').replace(/[._ ]/g, '_');
  const tfNorm = t => { const s = String(t || '').toUpperCase().trim(); if (!s || s === '—') return '—'; let m = /^(M1|M5|M15|M30|H1|H4|D1)$/.exec(s); if (m) return m[1]; m = /^(\d{1,2})\s?M/.exec(s); if (m) return 'M' + m[1]; m = /^(\d{1,2})\s?H/.exec(s); if (m) return 'H' + m[1]; return s; };
  const tfSort = (a, b) => { const i = TFO.indexOf(a), j = TFO.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || (a < b ? -1 : 1); };

  /* ---------- tipo sugerido a partir de los indicadores de Seguimiento ---------- */
  const SET = {
    Ruptura: 'HIGHEST LOWEST HIGHESTINRANGE LOWESTINRANGE SESSIONHIGH SESSIONLOW HIGHD LOWD HIGHW LOWW HIGHM LOWM BIGGESTRANGE BOLLINGERBANDS BBRANGE KELTNERCHANEL KELTNERCHANNEL MTKELTNERCHANEL DONCHIAN HIGH LOW BBWIDHRATIO',
    'Acción del precio': 'HEIKENASHICLOSE HEIKENASHIHIGH HEIKENASHILOW HEIKENASHIOPEN OPEN CLOSE ASK BID OPEND OPENW OPENM CLOSED CLOSEW SMALLESTRANGE TRUERANGE FRACTAL BARDAYOFWEEKIS',
    Retroceso: 'RSI STOCHASTIC CCI LAGUERRERSI QQE FIBO PIVOTS ROC WILLIAMSPR BEARSPOWER BULLSPOWER REFLEX'
  };
  const SETS = Object.fromEntries(Object.entries(SET).map(([k, v]) => [k, new Set(v.split(' '))]));
  function suggest(entry, price, note) {
    const sc = { Ruptura: 0, 'Acción del precio': 0, Retroceso: 0 };
    const add = (txt, w) => String(txt || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).forEach(t => { for (const k of Object.keys(SETS)) if (SETS[k].has(t)) sc[k] += w; });
    add(entry, 2); add(price, 1); if (/RETROCES/i.test(note || '')) sc.Retroceso += 3;
    const r = Object.entries(sc).sort((a, b) => b[1] - a[1]); return r[0][1] >= 2 && r[0][1] > r[1][1] ? r[0][0] : '';
  }
  async function loadSeg() {
    A.seg = {}; try {
      const d = await api('/api/seguimiento'); if (!d || !d.data) return;
      d.data.sheets.forEach(sh => { const ie = sh.cols.findIndex(c => /entry/i.test(c)), ip = sh.cols.findIndex(c => /price/i.test(c)), inn = sh.cols.findIndex(c => /^nombre/i.test(c)); if (inn < 0) return;
        sh.rows.forEach(r => { const m = /(\d+)[._ ](\d+)[._ ](\d+)/.exec(r.v[inn] || ''); if (!m) return; const t = suggest(ie >= 0 ? r.v[ie] : '', ip >= 0 ? r.v[ip] : '', sh.note); if (t) A.seg[`${m[1]}_${m[2]}_${m[3]}`] = t; }); });
    } catch (e) { /* sin Seguimiento */ }
  }

  /* ---------- carga ---------- */
  async function loadPlat(p) {
    try { const [d, c] = await Promise.all([api(pre(p) + '/arbol-data'), api(pre(p) + '/arbol-cfg')]); A.D[p] = { list: d.list || [], cfg: c, err: '' }; }
    catch (e) { A.D[p] = { list: [], cfg: A.D[p] ? A.D[p].cfg : null, err: e.message }; }
  }
  async function enter() {
    const el = document.getElementById('arbolmain'); if (!el) return;
    if (!A.loaded) el.innerHTML = '<div class="empty2">Cargando el árbol…</div>';
    A.busy = true; await Promise.all([loadPlat('mt4'), loadPlat('mt5'), loadSeg()]); A.busy = false; A.loaded = true; paint();
  }
  const cfgOf = () => { const c = (A.D[plats()[0]] || {}).cfg || {}; return { goal: c.goal || 5, goals: c.goals || {}, types: c.types || ['Ruptura', 'Acción del precio', 'Retroceso'], cfg: c.cfg || { minTrades: 20, minDays: 60, countProb: true, countNoDemo: true } }; };
  async function putCfg(p) { const c = A.D[p] && A.D[p].cfg; if (!c) return; try { await api(pre(p) + '/arbol-cfg', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ types: c.types, tipos: c.tipos, goal: c.goal, goals: c.goals, cfg: c.cfg }) }); } catch (e) { toast('No se pudo guardar: ' + e.message); } }
  function shared(fn) { plats().forEach(p => { const c = A.D[p] && A.D[p].cfg; if (c) { fn(c); putCfg(p); } }); paint(); }

  /* ---------- estados y datos ---------- */
  function stateOf(e, K) {
    if (!e.dm) return { s: 'sindemo', why: e.inLib ? 'En la Librería, todavía sin demo' : '' };
    if (e.dm.n < K.minTrades || e.dm.days < K.minDays) return { s: 'prueba', why: `Solo ${e.dm.n} operaciones y ${e.dm.days} días en demo (pide ${K.minTrades} y ${K.minDays})` };
    if (e.dm.net <= 0) return { s: 'mal', why: `Pierde ${e.dm.net < 0 ? '−' : ''}$${Math.abs(e.dm.net).toLocaleString('es-ES')} en demo` };
    if (e.bt && e.bt.ddR > 0 && e.dm.curR > e.bt.ddR) return { s: 'mal', why: `Caída actual ${e.dm.curR.toFixed(1)}R, más que el máximo del backtest (${e.bt.ddR.toFixed(1)}R)` };
    return { s: 'bien', why: `Gana +$${e.dm.net.toLocaleString('es-ES')} en demo` };
  }
  const counts = (s, K) => s === 'bien' || (s === 'prueba' && K.countProb) || (s === 'sindemo' && K.countNoDemo);
  function items() {
    const out = [];
    plats().forEach(p => {
      const D = A.D[p]; if (!D) return; const C = D.cfg || {}, K = { minTrades: 20, minDays: 60, countProb: true, countNoDemo: true, ...(C.cfg || {}) }, T = C.tipos || {};
      D.list.forEach(e => {
        const st = stateOf(e, K), man = T[e.id], sug = A.seg && A.seg[norm(e.id)] || '';
        const type = man ? (man === '-' ? '' : man) : sug;
        out.push({ k: p + ':' + e.id, p, id: e.id, asset: e.asset || '—', tf: tfNorm(e.tf), dir: e.dir || '', inLib: e.inLib, bt: e.bt, dm: e.dm, st: st.s, why: st.why, counted: counts(st.s, K), type, auto: !man && !!sug });
      });
    });
    return out;
  }
  const goalOf = (asset, C) => C.goals[asset] || C.goal;

  /* ---------- prioridades ---------- */
  function priorities(all, C) {
    const cn = all.filter(x => x.counted), assets = [...new Set(all.map(x => x.asset))].filter(a => a !== '—'), out = [];
    const tfUse = {}; cn.forEach(x => { if (x.tf !== '—') tfUse[x.tf] = (tfUse[x.tf] || 0) + 1; });
    const tfs = Object.keys(tfUse).sort(tfSort);
    assets.forEach(a => {
      const g = goalOf(a, C), mine = cn.filter(x => x.asset === a), tot = mine.length;
      [['long', 'Largos'], ['short', 'Cortos']].forEach(([d, lab]) => {
        const nd = mine.filter(x => x.dir === d).length;
        if (!nd) out.push({ miss: g, tot, title: `${a} · ${lab}`, sub: `Sin ninguna estrategia ${d === 'long' ? 'larga' : 'corta'}`, f: { asset: a, dir: d } });
        else tfs.forEach(t => { const n = mine.filter(x => x.dir === d && x.tf === t).length; if (n < g && mine.some(x => x.tf === t)) out.push({ miss: g - n, tot, title: `${a} · ${lab} ${t}`, sub: `${n} de ${g}`, f: { asset: a, dir: d, tf: t } }); });
      });
      C.types.forEach(t => { if (!mine.some(x => x.type === t)) out.push({ miss: g, tot, title: `${a} · ${t}`, sub: 'Ninguna de este tipo', f: { asset: a, type: t } }); });
    });
    out.sort((a, b) => b.miss - a.miss || a.tot - b.tot); const seen = new Set(), r = [];
    out.forEach(x => { if (!seen.has(x.title) && r.length < 8) { seen.add(x.title); r.push(x); } }); return r;
  }

  /* ---------- pintar ---------- */
  const col = (n, g) => (n >= g ? '#2ee6a0' : n === 0 ? '#ff5d78' : n >= Math.ceil(g / 2) ? '#e6b84a' : '#ff8a5d');
  const cls = (n, g) => (n >= g ? 'g' : n === 0 ? 'e' : n >= Math.ceil(g / 2) ? 'y' : 'r');
  function ring(n, g, c) { const r = 17, C2 = 2 * Math.PI * r, p = Math.min(1, g ? n / g : 0); return `<svg width="46" height="46"><circle cx="23" cy="23" r="${r}" fill="none" stroke="#ffffff14" stroke-width="5"/><circle cx="23" cy="23" r="${r}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(C2 * p).toFixed(1)} ${C2.toFixed(1)}" transform="rotate(-90 23 23)"/></svg>`; }
  function paint() {
    const el = document.getElementById('arbolmain'); if (!el) return;
    const C = cfgOf(), all = items(), shown = A.tf === 'Todos' ? all : all.filter(x => (x.type || SIN) === A.tf), cn = shown.filter(x => x.counted);
    const errs = plats().map(p => A.D[p] && A.D[p].err).filter(Boolean);
    const nb = all.filter(x => x.st === 'bien').length, np = all.filter(x => x.st === 'prueba').length, nm = all.filter(x => x.st === 'mal').length, ns = all.filter(x => x.st === 'sindemo').length;
    const tfOpts = ['Todos', ...C.types, SIN];
    el.innerHTML = `<div class="sec">🌳 Árbol de estrategias <span class="hint" style="margin-left:12px;text-transform:none;letter-spacing:0">Librería + Demo real · lo que pierde en demo no cuenta</span><button class="btn sm ltBtn" title="Luces RGB: encender / apagar">💡</button></div>
      <div class="arT">
        <span class="seg" id="arP" style="margin:0">${[['mt4', 'MT4'], ['mt5', 'MT5'], ['both', 'Ambas']].map(([k, l]) => `<div data-p="${k}" class="${A.plat === k ? 'on' : ''}">${l}</div>`).join('')}</span>
        <span class="seg" id="arV" style="margin:0"><div data-v="tree" class="${A.view === 'tree' ? 'on' : ''}">🌳 Árbol</div><div data-v="cards" class="${A.view === 'cards' ? 'on' : ''}">▦ Tarjetas</div></span>
        <span class="arC">Objetivo por casilla <input class="in" id="arG" value="${C.goal}" style="width:54px"></span>
        <span class="arC">Tipo <select class="in" id="arF" style="width:auto;padding:4px 8px">${tfOpts.map(t => `<option ${t === A.tf ? 'selected' : ''}>${E(t)}</option>`).join('')}</select></span>
        <button class="btn sm" id="arTy">＋ Tipo</button><button class="btn sm" id="arSet">⚙ Criterios de demo</button>
      </div>
      ${errs.length ? `<div class="note2" style="text-align:left;margin:0 0 12px">⚠ ${E(errs[0])}</div>` : ''}
      <div class="arK"><div><b>${all.filter(x => x.counted).length}</b><small>cuentan</small></div><div><b class="pos">${nb}</b><small>✅ van bien</small></div><div><b class="gold">${np}</b><small>🟡 en prueba${C.cfg.countProb ? '' : ' (no cuentan)'}</small></div><div><b class="neg">${nm}</b><small>❌ pierden (no cuentan)</small></div><div><b>${ns}</b><small>solo Librería${C.cfg.countNoDemo ? '' : ' (no cuentan)'}</small></div></div>
      <div id="arPri"></div><div id="arBody"></div>`;
    $('#arP').onclick = e => { const d = e.target.closest('[data-p]'); if (!d) return; A.plat = d.dataset.p; A.asset = null; savePrefs(); paint(); };
    $('#arV').onclick = e => { const d = e.target.closest('[data-v]'); if (!d) return; A.view = d.dataset.v; savePrefs(); paint(); };
    $('#arG').onchange = e => { const v = Math.round(Number(String(e.target.value).replace(/[^\d.]/g, ''))); if (v > 0) shared(c => { c.goal = Math.min(99, v); }); else paint(); };
    $('#arF').onchange = e => { A.tf = e.target.value; paint(); };
    $('#arTy').onclick = () => { const n = (window.prompt('Nombre del nuevo tipo de estrategia (por ejemplo: Tendencia, Rango, Ruptura de sesión):') || '').trim(); if (n) shared(c => { c.types = c.types || []; if (!c.types.includes(n)) c.types.push(n); }); };
    $('#arSet').onclick = () => openCrit(C);
    // prioridades
    const pr = priorities(all, C);
    $('#arPri').innerHTML = pr.length ? `<div class="arPri"><div class="pt">🎯 DÓNDE CONCENTRARTE · PARA LA PRÓXIMA CAMPAÑA</div>${pr.map((x, i) => `<div class="pr" data-pi="${i}"><i>${i + 1}</i><b>${E(x.title)}<small>${E(x.sub)}</small></b><span>faltan ${x.miss}</span></div>`).join('')}</div>` : (cn.length ? '<div class="arPri ok">✔ Todo cubierto con el objetivo actual.</div>' : '');
    $$('#arPri [data-pi]').forEach(d => d.onclick = () => openList(pr[+d.dataset.pi].f, all));
    if (!all.length) { $('#arBody').innerHTML = '<div class="box"><b class="gold">No hay estrategias que mostrar.</b><div class="hint" style="margin-top:6px">Comprueba que la Librería y la carpeta de Demo real de la plataforma elegida están configuradas en ⚙.</div></div>'; return; }
    if (A.view === 'tree') tree(shown, C, all); else cards(shown, C, all);
  }

  /* ---------- vista tarjetas ---------- */
  function cards(shown, C, all) {
    const cn = shown.filter(x => x.counted), assets = [...new Set(shown.map(x => x.asset))].sort((a, b) => cn.filter(x => x.asset === b).length - cn.filter(x => x.asset === a).length || (a < b ? -1 : 1));
    const tfs = [...new Set(shown.filter(x => x.tf !== '—').map(x => x.tf))]; ['M15', 'H1'].forEach(t => { if (!tfs.includes(t)) tfs.push(t); }); tfs.sort(tfSort);
    $('#arBody').innerHTML = `<div class="arGrid">${assets.map(a => {
      const mine = cn.filter(x => x.asset === a), g = goalOf(a, C), tot = mine.length;
      const chips = C.types.concat(shown.some(x => x.asset === a && !x.type) ? [SIN] : []).map(t => { const n = mine.filter(x => (x.type || SIN) === t).length; return `<span class="tp ${n === 0 ? 'z' : ''}" data-at="${E(a)}|${E(t)}">${E(t)} <b>${n}</b></span>`; }).join('');
      const rows = DIRS.map(([d, lab]) => `<tr><th>${lab}</th>${tfs.map(t => { const n = mine.filter(x => x.dir === d && x.tf === t).length; return `<td class="${cls(n, g)}" data-c="${E(a)}|${d}|${t}">${n}</td>`; }).join('')}</tr>`).join('');
      const other = mine.filter(x => !DIRS.some(d => d[0] === x.dir) || x.tf === '—').length;
      return `<div class="arCard"><div class="h"><b>${E(a)}</b><span>${tot} cuentan</span><label title="Objetivo de este activo (vacío = el general)">objetivo <input class="in arGo" data-a="${E(a)}" value="${C.goals[a] || ''}" placeholder="${C.goal}" style="width:42px;padding:2px 6px"></label></div><div class="chips">${chips}</div><table><tr><th></th>${tfs.map(t => `<th>${E(t)}</th>`).join('')}</tr>${rows}</table>${other ? `<div class="hint" style="margin-top:6px">${other} sin timeframe o dirección clara</div>` : ''}</div>`;
    }).join('')}</div><div class="hint" style="margin:10px 2px">Cada casilla cuenta estrategias que no pierden en demo (Librería + Demo real). <span style="color:#ff5d78">■</span> vacía · <span style="color:#ff8a5d">■</span> poco · <span style="color:#e6b84a">■</span> a medias · <span style="color:#2ee6a0">■</span> objetivo cumplido. Pulsa una casilla o un tipo para ver sus EAs.</div>`;
    $$('#arBody [data-c]').forEach(d => d.onclick = () => { const [a, dr, t] = d.dataset.c.split('|'); openList({ asset: a, dir: dr, tf: t }, all); });
    $$('#arBody [data-at]').forEach(d => d.onclick = () => { const [a, t] = d.dataset.at.split('|'); openList({ asset: a, type: t }, all); });
    $$('#arBody .arGo').forEach(i => i.onchange = () => { const a = i.dataset.a, v = Math.round(Number(String(i.value).replace(/[^\d.]/g, ''))); shared(c => { c.goals = c.goals || {}; if (v > 0) c.goals[a] = Math.min(99, v); else delete c.goals[a]; }); });
  }

  /* ---------- vista árbol ---------- */
  function tree(shown, C, all) {
    const cn = shown.filter(x => x.counted), assets = [...new Set(shown.map(x => x.asset))].sort((a, b) => cn.filter(x => x.asset === b).length - cn.filter(x => x.asset === a).length || (a < b ? -1 : 1));
    if (!A.asset || !assets.includes(A.asset)) A.asset = assets[0];
    const AX = 300, AW = 200, AH = 84, TX = 600, TW = 210, TH = 84, LX = 900, LW = 250, LH = 32, W = 1190;
    const ay = assets.map((a, i) => 96 + i * 100), nodes = [], links = [];
    const root = { x: 40, y: 0, w: 190, h: 92 };
    const mine = shown.filter(x => x.asset === A.asset), mc = mine.filter(x => x.counted), g = goalOf(A.asset, C);
    const types = C.types.concat(mine.some(x => !x.type) ? [SIN] : []);
    let y = 96; const grp = types.map(t => {
      const its = mine.filter(x => (x.type || SIN) === t), keys = [...new Set(its.map(x => x.dir + '|' + x.tf))].sort((a, b) => { const [da, ta] = a.split('|'), [db, tb] = b.split('|'); return DIRS.findIndex(d => d[0] === da) - DIRS.findIndex(d => d[0] === db) || tfSort(ta, tb); });
      const h = Math.max(keys.length * 40, TH + 8), off = (h - keys.length * 40) / 2, o = { t, its, keys, y0: y + off, h, cy: y + h / 2 }; y += h + 14; return o;
    });
    const H = Math.max(96 + assets.length * 100, y) + 24; root.y = Math.max(100, (96 + ay[assets.length - 1] + AH) / 2 - root.h / 2);
    const cv = (x1, y1, x2, y2, c, op, w) => { const m = (x1 + x2) / 2; return `<path d="M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}" fill="none" stroke="${c}" stroke-opacity="${op}" stroke-width="${w}"/>`; };
    let svg = '', html = '';
    const rcx = root.x + root.w, rcy = root.y + root.h / 2;
    assets.forEach((a, i) => { const n = cn.filter(x => x.asset === a).length, gg = goalOf(a, C), sel = a === A.asset, c = col(n, gg * 3 > 0 ? Math.max(gg, 1) : 1);
      svg += cv(rcx, rcy, AX, ay[i] + AH / 2, 'url(#arGl)', sel ? .9 : .3, sel ? 3 : 2);
      html += `<div class="arN ${sel ? 'sel' : ''}" data-as="${E(a)}" style="left:${AX}px;top:${ay[i]}px;width:${AW}px;height:${AH}px;border-color:${sel ? '#2ee6a0cc' : '#ffffff22'}"><div class="rg">${ring(n, Math.max(gg * 3, 1), '#18b4ff')}<span>${n}</span></div><div><b>${E(a)}</b><small>${shown.filter(x => x.asset === a).length} estrategias</small></div></div>`; });
    const ai = assets.indexOf(A.asset), acy = ay[ai] + AH / 2;
    grp.forEach(o => { const n = o.its.filter(x => x.counted).length, c = col(n, g), ty = o.cy - TH / 2;
      svg += cv(AX + AW, acy, TX, ty + TH / 2, c, .7, 2.5);
      html += `<div class="arN t" data-ty="${E(o.t)}" style="left:${TX}px;top:${ty}px;width:${TW}px;height:${TH}px;border-color:${c}88"><div class="rg">${ring(n, g, c)}<span style="color:${c}">${n}</span></div><div><b>${E(o.t)}</b><small>${A.asset} · ${o.its.length} EAs</small></div></div>`;
      o.keys.forEach((k, i) => { const [d, t] = k.split('|'), nn = o.its.filter(x => x.dir === d && x.tf === t && x.counted).length, cc = col(nn, g), yy = o.y0 + i * 40;
        svg += cv(TX + TW, ty + TH / 2, LX, yy + LH / 2, cc, .6, 1.8);
        html += `<div class="arL" data-lf="${E(o.t)}|${d}|${E(t)}" style="left:${LX}px;top:${yy}px;width:${LW}px;height:${LH}px;border-color:${cc}66"><span>${dirLab(d)} · ${E(t)}</span><b style="background:${cc}22;color:${cc}">${nn}<i>/${g}</i></b></div>`; });
      if (!o.keys.length) html += `<div class="arL emp0" style="left:${LX}px;top:${o.cy - LH / 2}px;width:${LW}px;height:${LH}px"><span>Ninguna estrategia de este tipo</span></div>`; });
    html = `<div class="arRoot" style="left:${root.x}px;top:${root.y}px;width:${root.w}px;height:${root.h}px"><small>MIS ESTRATEGIAS</small><b>${cn.length}</b><em>cuentan · Librería + Demo ✅</em></div>` + html;
    const hd = [[40, 'TOTAL'], [AX, 'ACTIVO'], [TX, 'TIPO'], [LX, 'DIRECCIÓN · TIMEFRAME']].map(([x, t]) => `<div class="arH" style="left:${x}px">${t}</div>`).join('');
    $('#arBody').innerHTML = `<div class="arTW"><div class="arTree" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}" style="position:absolute;left:0;top:0"><defs><linearGradient id="arGl" x1="0" x2="1"><stop offset="0" stop-color="#18b4ff"/><stop offset="1" stop-color="#2ee6a0"/></linearGradient></defs>${svg}</svg>${hd}${html}</div></div>
      <div class="hint" style="margin:8px 2px">Pulsa un activo para abrir sus tipos. Pulsa un tipo o una hoja para ver sus EAs, con 📚 (Librería) y 📈 (Demo real). El anillo del activo se llena hasta ${g * 3} estrategias (3 casillas de objetivo); el de los tipos, hasta el objetivo (${g}).</div>`;
    $$('#arBody [data-as]').forEach(d => d.onclick = () => { A.asset = d.dataset.as; paint(); });
    $$('#arBody [data-ty]').forEach(d => d.onclick = () => openList({ asset: A.asset, type: d.dataset.ty }, all));
    $$('#arBody [data-lf]').forEach(d => d.onclick = () => { const [t, dr, tf] = d.dataset.lf.split('|'); openList({ asset: A.asset, type: t, dir: dr, tf }, all); });
  }

  /* ---------- lista de EAs ---------- */
  const STB = { bien: ['✅', 'pos', 'Va bien'], prueba: ['🟡', 'gold', 'En prueba'], mal: ['❌', 'neg', 'Pierde'], sindemo: ['📚', '', 'Solo Librería'] };
  function openList(f, all) {
    const C = cfgOf(); let its = all.filter(x => x.asset === f.asset && (!f.dir || x.dir === f.dir) && (!f.tf || x.tf === f.tf) && (!f.type || (x.type || SIN) === f.type));
    its.sort((a, b) => (b.counted - a.counted) || ((b.dm ? b.dm.net : -1e9) - (a.dm ? a.dm.net : -1e9)));
    const ttl = [f.asset, f.type, f.dir !== undefined && f.dir ? dirLab(f.dir) : '', f.tf].filter(Boolean).join(' · ');
    const typeOpts = x => ['', ...C.types].map(t => `<option value="${E(t)}" ${(x.type || '') === t ? 'selected' : ''}>${t || SIN}</option>`).join('') + '<option value="__new">＋ Nuevo tipo…</option>';
    modal(`<h3>🌳 ${E(ttl)}</h3><div class="ms">${its.length} estrategias · ${its.filter(x => x.counted).length} cuentan (✅ van bien, 🟡 en prueba y 📚 solo Librería, según tus criterios) · ❌ las que pierden no cuentan</div>
      <div style="overflow:auto;max-height:62vh"><table class="mt" style="text-align:left"><tr><th>EA</th><th>Estado en demo</th><th>Activo · TF · Dir.</th><th>Tipo</th><th></th></tr>
      ${its.map(x => { const s = STB[x.st]; return `<tr><td style="font-family:var(--mono);white-space:nowrap">${E(x.id)}${A.plat === 'both' ? `<small style="display:block;color:var(--dimmer)">${x.p.toUpperCase()}</small>` : ''}</td>
        <td><b class="${s[1]}">${s[0]} ${s[2]}</b><small style="display:block;color:var(--dimmer);max-width:300px;white-space:normal">${E(x.why)}${x.dm ? ` · ${x.dm.n} op.` : ''}</small></td>
        <td style="white-space:nowrap">${E(x.asset)} · ${E(x.tf)}<small style="display:block;color:var(--dimmer)">${dirLab(x.dir)}${x.inLib ? '' : ' · solo demo'}</small></td>
        <td><select class="in arTs" data-k="${E(x.k)}" style="width:auto;padding:3px 6px">${typeOpts(x)}</select>${x.auto ? '<small style="display:block;color:var(--dimmer)">sugerido</small>' : ''}</td>
        <td style="white-space:nowrap"><button class="gbtn" data-al="${E(x.k)}" ${x.inLib ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${x.inLib ? 'Ver la ficha en la Librería' : 'Este EA no está en la Librería'}">📚</button><button class="gbtn" data-ad="${E(x.k)}" ${x.dm ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${x.dm ? 'Ver este EA en Demo Real (sus métricas)' : 'Este EA no tiene operaciones en demo'}">📈</button></td></tr>`; }).join('')}</table></div>`, 'wide');
    const byK = Object.fromEntries(its.map(x => [x.k, x]));
    $$('#mp .arTs').forEach(s => s.onchange = () => {
      const x = byK[s.dataset.k]; let v = s.value;
      if (v === '__new') { v = (window.prompt('Nombre del nuevo tipo:') || '').trim(); if (!v) { s.value = x.type || ''; return; } shared2(x.p, c => { c.types = c.types || []; if (!c.types.includes(v)) c.types.push(v); }); }
      shared2(x.p, c => { c.tipos = c.tipos || {}; c.tipos[x.id] = v || '-'; }); paint(); openList(f, items());
    });
    $$('#mp [data-al]:not([disabled])').forEach(b => b.onclick = () => { const x = byK[b.dataset.al]; closeModal(); if (window.goFicha) window.goFicha(x.p, x.id); });
    $$('#mp [data-ad]:not([disabled])').forEach(b => b.onclick = () => { const x = byK[b.dataset.ad], d = x.p === 'mt5' ? window.demo5 : window.demo4; closeModal(); if (!d || !d.openEA) { toast('Demo Real no está configurado para ' + x.p.toUpperCase()); return; } d.openEA(x.id, ''); });
  }
  function shared2(p, fn) { const c = A.D[p] && A.D[p].cfg; if (!c) return; fn(c); putCfg(p); }

  /* ---------- criterios de demo ---------- */
  function openCrit(C) {
    const K = C.cfg;
    modal(`<h3>⚙ Criterios para contar una estrategia</h3><div class="ms">Cada EA con operaciones en demo recibe un estado. Los ❌ nunca cuentan.</div>
      <div style="display:grid;gap:12px;margin-top:10px">
        <div><b class="pos">✅ Va bien</b><div class="hint">Gana en neto en demo y su caída actual no supera el máximo de su backtest (medido en R, así no depende del lote).</div></div>
        <div><b class="gold">🟡 En prueba</b><div class="hint">Menos de <input class="in" id="kT" value="${K.minTrades}" style="width:56px"> operaciones o menos de <input class="in" id="kD" value="${K.minDays}" style="width:56px"> días en demo: todavía no se puede juzgar.</div></div>
        <div><b class="neg">❌ Pierde</b><div class="hint">Pierde en neto en demo o su caída actual es mayor que el máximo del backtest. No cuenta.</div></div>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="kP" ${K.countProb ? 'checked' : ''}> Contar las 🟡 en prueba</label>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="kN" ${K.countNoDemo ? 'checked' : ''}> Contar las que están en la Librería y todavía no tienen demo</label>
        <div style="text-align:right"><button class="btn p" id="kOk">Guardar</button></div></div>`);
    $('#kOk').onclick = () => { const t = Math.round(Number($('#kT').value)) || 20, d = Math.round(Number($('#kD').value)) || 60, p = $('#kP').checked, n = $('#kN').checked; closeModal(); shared(c => { c.cfg = { minTrades: t, minDays: d, countProb: p, countNoDemo: n }; }); };
  }

  window.arbol = { enter, _t: { A, suggest, stateOf, priorities, items } };
})();
