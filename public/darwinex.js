/* FGX · Darwinex — optimizador de portafolio para una cuenta Darwinex (varios EAs = un solo DARWIN).
   El motor de riesgo de Darwinex reescala el riesgo total al VaR objetivo (≤6,5 %/mes); aquí solo importa
   el reparto relativo entre EAs y que la curva YA normalizada sea estable. Es una APROXIMACIÓN: Darwinex no publica su fórmula exacta. */
(function () {
  'use strict';
  const A = () => window.portAPI;
  const KEY = 'fgxDw';
  const D = { p: 'mt4', src: 'bt', cmin: 60, acc: '', mode: 'rating', minW: 5, maxW: 35, kmin: 4, kmax: 8, minTr: 30, base: '', sel: null, res: null, run: false, stop: false, prog: '', poolOpen: false, name: '', cap: 100000, noRisk: 'raw', sqxRisk: 200 };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) ['p', 'src', 'cmin', 'mode', 'minW', 'maxW', 'kmin', 'kmax', 'minTr', 'cap', 'noRisk', 'sqxRisk'].forEach(k => { if (s[k] !== undefined) D[k] = s[k]; }); } catch (e) { /* sin almacenamiento */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ p: D.p, src: D.src, mode: D.mode, minW: D.minW, maxW: D.maxW, kmin: D.kmin, kmax: D.kmax, minTr: D.minTr, cmin: D.cmin, cap: D.cap, noRisk: D.noRisk, sqxRisk: D.sqxRisk })); } catch (e) { /* ok */ } };
  const yieldUi = () => new Promise(r => setTimeout(r, 0));
  const rs = () => (D.src === 'mix' ? 'bt' : D.src);   // «SQX + Demo» simula con el backtest
  const cmpX = () => window['cmp' + (D.p === 'mt5' ? 5 : 4)];
  const accOne = a => (a && !String(a).includes('|') ? a : '');
  // «SQX + Demo»: solo EAs con demo real cuya coincidencia SQX vs Demo llega al mínimo
  function mixInfo() {
    const cx = cmpX(), withDemo = A().strats(D.p, 'demo', D.acc).map(x => x.id), ok = new Set();
    if (cx) withDemo.forEach(id => { const ci = cx.info(id, accOne(D.acc)); if (ci && ci.cov * 100 >= D.cmin) ok.add(id); });
    return { ok, nDemo: withDemo.length, nLib: A().strats(D.p, 'bt', '').length, ready: !!(cx && cx.state && cx.state.data) };
  }
  const norm = id => String(id).replace(/\./g, '_');

  /* ---------- calendario: solo días laborables; sábado/domingo pasan al lunes ---------- */
  const dayIdx = s => { const n = Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000) - 4, w = Math.floor(n / 7), dw = n - w * 7; return w * 5 + (dw < 5 ? dw : 5); };
  const idxDate = i => { const w = Math.floor(i / 5), dw = i - w * 5; return new Date((w * 7 + dw + 4) * 86400000).toISOString().slice(0, 10); };

  /* ---------- parámetros del motor (aproximación al Risk Engine de Darwinex) ---------- */
  const VW = 45, MAXW = 126, VMAX = 6.5, VMIN = 3.25, CAPSC = 10, Z95 = 1.645, SQ21 = Math.sqrt(21);

  /* ---------- datos: una serie diaria densa por EA ---------- */
  function buildData(p, src, acc, ids) {
    const info = {}; let lo = Infinity, hi = -Infinity;
    ids.forEach(id => {
      const tr = A().trades(p, id, src, acc) || []; if (!tr.length) return;
      const ix = tr.map(t => dayIdx(t[0])), a = Math.min(...ix), b = Math.max(...ix);
      let ls = 0, ln = 0; tr.forEach(t => { if (t[1] < 0) { ls -= t[1]; ln++; } });
      info[id] = { tr, ix, first: a, last: b, nT: tr.length, avgL: ln ? ls / ln : 0 };
      if (a < lo) lo = a; if (b > hi) hi = b;
    });
    const have = Object.keys(info); if (!have.length) return null;
    const n = hi - lo + 1, eas = {};
    have.forEach(id => {
      const o = info[id], arr = new Float64Array(n); o.tr.forEach((t, k) => { arr[o.ix[k] - lo] += t[1]; });
      const f0 = o.first - lo; let s = 0, s2 = 0, c = n - f0; for (let i = f0; i < n; i++) { s += arr[i]; s2 += arr[i] * arr[i]; }
      const mu = c ? s / c : 0, sd = Math.sqrt(Math.max(0, c ? s2 / c - mu * mu : 0));
      eas[id] = { arr, first: f0, nT: o.nT, avgL: o.avgL, sd: sd || 1e-9, net: s };
    });
    const mk = new Int32Array(n); for (let i = 0; i < n; i++) { const d = idxDate(lo + i); mk[i] = +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1); }
    return { lo, n, eas, mk };
  }
  // ventana de medida: empieza cuando el 60 % de los EAs núcleo ya operaba (y ya hay 45 días para calcular el VaR)
  function windowOf(ds, core) {
    const fs = core.filter(id => ds.eas[id]).map(id => ds.eas[id].first).sort((a, b) => a - b); if (!fs.length) return VW;
    const k = Math.max(0, Math.ceil(0.6 * fs.length) - 1);
    return Math.min(ds.n - 30, Math.max(VW + 1, fs[k] + VW));
  }

  /* ---------- motor + métricas ---------- */
  const buf = { P: null, S1: null, S2: null, V: null, T: null, dq: null };
  function engine(ds, ids, m, w0, full) {
    const n = ds.n, CAP = D.cap; if (!buf.P || buf.P.length < n + 1) { buf.P = new Float64Array(n + 1); buf.S1 = new Float64Array(n + 1); buf.S2 = new Float64Array(n + 1); buf.V = new Float64Array(n + 1); buf.T = new Float64Array(n + 1); buf.dq = new Int32Array(n + 1); }
    const P = buf.P, S1 = buf.S1, S2 = buf.S2, V = buf.V, T = buf.T, dq = buf.dq;
    P.fill(0, 0, n); ids.forEach((id, j) => { const a = ds.eas[id]; if (!a || !m[j]) return; const mj = m[j], arr = a.arr; for (let i = a.first; i < n; i++) P[i] += mj * arr[i]; });
    S1[0] = 0; S2[0] = 0; for (let i = 0; i < n; i++) { const r = P[i] / CAP; S1[i + 1] = S1[i] + r; S2[i + 1] = S2[i] + r * r; }
    // VaR rodante (45 días) y objetivo (VaR actual / máximo de 6 meses × 6,5 %, entre 3,25 y 6,5)
    let h = 0, tl = 0;
    for (let i = 0; i < n; i++) {
      if (i < VW - 1) { V[i] = 0; T[i] = 0; continue; }
      const s1 = S1[i + 1] - S1[i + 1 - VW], s2 = S2[i + 1] - S2[i + 1 - VW], mu = s1 / VW, sd = Math.sqrt(Math.max(0, s2 / VW - mu * mu));
      const v = Z95 * sd * SQ21 * 100; V[i] = v;
      while (tl > h && V[dq[tl - 1]] <= v) tl--; dq[tl++] = i; while (dq[h] <= i - MAXW) h++;
      const mx = V[dq[h]]; T[i] = mx > 1e-9 ? Math.min(VMAX, Math.max(VMIN, VMAX * v / mx)) : VMAX;
    }
    // curva DARWIN: la escala del día t se fija con el VaR conocido al cierre de t-1
    let idx = 100, pk = 100, dd = 0, cnt = 0, pos = 0, worst = 0, mcur = -1, mstart = 100, bad = 0;
    const curve = full ? new Float64Array(n - w0) : null, raw = full ? new Float64Array(n - w0) : null, simple = full ? new Float64Array(n - w0) : null; let rc = 0, sc2 = 0;
    const vs = []; let lastV = 0;
    for (let i = w0; i < n; i++) {
      const vp = V[i - 1], sc = vp > 1e-9 ? Math.min(CAPSC, T[i - 1] / vp) : 0;
      if (ds.mk[i] !== mcur) { if (mcur >= 0) { const r = idx / mstart - 1; cnt++; if (r >= 0) pos++; if (r < worst) worst = r; if (r <= -0.03) bad++; vs.push(lastV); if (full) (engine.months = engine.months || {})[mcur] = r; } mcur = ds.mk[i]; mstart = idx; }
      idx *= 1 + sc * P[i] / CAP; if (idx > pk) pk = idx; const d = 1 - idx / pk; if (d > dd) dd = d; lastV = V[i];
      if (full) { curve[i - w0] = idx; rc += P[i]; raw[i - w0] = rc; sc2 += sc * P[i]; simple[i - w0] = sc2; }
    }
    // mes en curso (incompleto) no cuenta para pos/peor; sí cuenta para la curva
    const nd = n - w0, yrs = Math.max(0.25, nd / 260), tot = idx / 100 - 1, ann = Math.pow(Math.max(1e-6, idx / 100), 1 / yrs) - 1;
    const calmar = ann * 100 / Math.max(0.5, dd * 100);
    // estabilidad del VaR (Rs 0-10): cambios graduales del VaR mensual, con más peso a los meses recientes
    const vm = vs.slice(-12).filter(x => x > 1e-9); let num = 0, den = 0; for (let k = 1; k < vm.length; k++) { num += k * Math.abs(Math.log(vm[k] / vm[k - 1])); den += k; }
    const Rs = vm.length < 3 ? 5 : 10 * Math.exp(-2.5 * (num / den));
    const posR = cnt ? pos / cnt : 0;
    const score = 100 * (0.5 * Math.max(-1, Math.min(1, calmar / 4)) + 0.25 * Rs / 10 + 0.25 * posR);
    let vsum = 0, vmx = 0; const v0 = Math.max(w0, n - MAXW); for (let i = v0; i < n; i++) { vsum += V[i]; if (V[i] > vmx) vmx = V[i]; }
    const out = { tot, ann, dd, calmar, Rs, posR, pos, cnt, worst, bad, score, nd, w0, vNow: V[n - 1], vAvg: vsum / Math.max(1, n - v0), vMax: vmx, tNow: T[n - 1] };
    if (full) { out.curve = curve; out.simple = simple; out.raw = raw; out.V = Array.from(V.subarray(w0, n)); out.T = Array.from(T.subarray(w0, n)); out.months = engine.months || {}; engine.months = {}; }
    return out;
  }
  engine.months = {};
  const objOf = (r, mode) => (mode === 'ret' ? r.calmar : r.score + 0.001 * r.calmar);
  // pesos de riesgo → multiplicadores de lote (el riesgo total medio queda como el de los lotes base)
  const mOf = (ds, ids, w) => { const sd = ids.map(id => ds.eas[id].sd), sum = sd.reduce((a, b) => a + b, 0); return ids.map((id, j) => w[j] / sd[j] * sum); };
  const wOf = (ds, ids, m) => { const c = ids.map((id, j) => m[j] * ds.eas[id].sd), s = c.reduce((a, b) => a + b, 0) || 1; return c.map(x => x / s); };
  const eqW = k => Array.from({ length: k }, () => 1 / k);

  /* ---------- optimizador ---------- */
  async function optimize(ds, cands, w0) {
    const mode = D.mode, kMax = Math.min(D.kmax, Math.floor(100 / D.minW), cands.length), kMin = Math.min(kMax, Math.max(D.kmin, Math.ceil(100 / D.maxW)));
    const minW = D.minW / 100, maxW = D.maxW / 100; let evals = 0;
    const F = (ids, w) => { evals++; return objOf(engine(ds, ids, mOf(ds, ids, w), w0, false), mode); };
    const tick = async msg => { D.prog = msg; paintProg(); await yieldUi(); };
    // 1) selección hacia delante con pesos iguales
    let cur = [], byK = {};
    for (let s = 1; s <= kMax; s++) {
      let bi = null, bv = -Infinity;
      for (const c of cands) { if (cur.includes(c)) continue; if (D.stop) return null; const v = F([...cur, c], eqW(cur.length + 1)); if (v > bv) { bv = v; bi = c; } if (evals % 40 === 0) await tick(`Eligiendo EAs: ${s}/${kMax}`); }
      cur = [...cur, bi]; byK[s] = { ids: [...cur], v: bv };
    }
    let bk = kMin; for (let k = kMin; k <= kMax; k++) if (byK[k] && byK[k].v > byK[bk].v + 1e-9) bk = k;
    let ids = byK[bk].ids, w = eqW(ids.length), best = F(ids, w);
    // 2) intercambios: sustituye un EA por otro si mejora
    for (let pass = 0; pass < 2; pass++) {
      let imp = false;
      for (let i = 0; i < ids.length; i++) for (const c of cands) {
        if (ids.includes(c)) continue; if (D.stop) return null;
        const t = [...ids]; t[i] = c; const v = F(t, w); if (v > best + 1e-9) { best = v; ids = t; imp = true; }
        if (evals % 40 === 0) await tick('Probando cambios de EAs…');
      }
      if (!imp) break;
    }
    // 3) reparto de pesos (solo si no es «riesgo igualado»): traspasos entre pares con paso decreciente
    if (mode !== 'eq' && ids.length > 1) {
      // punto de partida alternativo: reparto con lote base ×1 (pesos ∝ volatilidad de cada EA), recortado a los límites
      const sd = ids.map(id => ds.eas[id].sd), ss = sd.reduce((a, b) => a + b, 0); let wl = sd.map(x => Math.min(maxW, Math.max(minW, x / ss))); const sl = wl.reduce((a, b) => a + b, 0); wl = wl.map(x => x / sl);
      if (wl.every(x => x >= minW - 1e-9 && x <= maxW + 1e-9)) { const v = F(ids, wl); if (v > best + 1e-9) { best = v; w = wl; } }
      for (const step of [0.05, 0.025, 0.0125]) {
        for (let pass = 0; pass < 12; pass++) {
          let imp = false;
          for (let a = 0; a < ids.length; a++) for (let b = 0; b < ids.length; b++) {
            if (a === b || w[a] + step > maxW + 1e-9 || w[b] - step < minW - 1e-9) continue; if (D.stop) return null;
            const t = [...w]; t[a] += step; t[b] -= step; const v = F(ids, t); if (v > best + 1e-9) { best = v; w = t; imp = true; }
            if (evals % 40 === 0) await tick(`Afinando el reparto (paso ${(step * 100).toFixed(1)} %)…`);
          }
          if (!imp) break;
        }
      }
    }
    return { ids, w, evals };
  }

  /* ---------- estado de datos ---------- */
  const cache = { ds: null, key: '' };
  const poolList = () => {
    const f = (window.favs && window.favs.useIds) ? new Set(window.favs.useIds(D.p).map(norm)) : new Set();
    const mx = D.src === 'mix' ? mixInfo().ok : null;
    return A().strats(D.p, rs(), D.src === 'demo' ? D.acc : '').filter(s => s.n >= D.minTr && (!mx || mx.has(s.id))).map(s => ({ ...s, fav: f.has(norm(s.id)) }));
  };
  const accOf = () => (D.src === 'demo' ? D.acc : '');
  function selSet() {
    const L = poolList(); if (!D.sel || D.sel.p !== D.p + D.src) { const fv = L.filter(x => x.fav); D.sel = { p: D.p + D.src, s: new Set((fv.length >= 4 ? fv : L).map(x => x.id)) }; }
    return D.sel.s;
  }
  const baseOpts = () => A().ports(D.p).map(x => ({ id: x.id, name: x.name, ids: x.ids, risk: x.risk || {} }));
  const baseOf = () => (D.base ? baseOpts().find(x => x.id === D.base) : null);

  // multiplicador de cada EA: su riesgo guardado; si no tiene, o los lotes de los datos (×1, como salen de SQX) o el riesgo por defecto de la app
  const mRisk = (ds, id, risk) => { const al = ds.eas[id].avgL, rk = risk && Number(risk[id]) > 0 ? Number(risk[id]) : (D.noRisk === 'def' ? A().riskDefault(D.p, id) : 0); return rk > 0 && al > 0 ? rk / al : 1; };
  // deja el riesgo total por operación como el de referencia (los EAs sin riesgo guardado): el VaR en % queda comparable con el de «antes»
  const rescaleRef = (ds, ids, m) => { const a = ids.reduce((t, id, j) => t + m[j] * ds.eas[id].avgL, 0), b = ids.reduce((t, id) => t + mRisk(ds, id, null) * ds.eas[id].avgL, 0); return a > 0 ? m.map(x => x * b / a) : m; };

  /* ---------- evaluación completa de un reparto ---------- */
  function evalRes(ds, ids, m, w0) {
    const r = engine(ds, ids, m, w0, true); return { ids, m: [...m], r, w: wOf(ds, ids, m) };
  }
  function baseline(ds, w0, ids, src) {
    const b = baseOf();
    if (b) { const bi = b.ids.filter(id => ds.eas[id]); if (!bi.length) return null; const bm = bi.map(id => mRisk(ds, id, b.risk)); return { label: 'tu portafolio «' + b.name + '»', r: engine(ds, bi, bm, w0, false), ids: bi, m: bm }; }
    const m0 = ids.map(id => mRisk(ds, id, null)); return { label: D.noRisk === 'def' ? 'el riesgo por defecto de la app en cada EA, mismos EAs' : 'los lotes de los datos (×1, como salen de SQX), mismos EAs', r: engine(ds, ids, m0, w0, false), ids, m: m0 };
  }

  /* ---------- pantalla ---------- */
  const el = () => document.getElementById('dwmain');
  const SRC = [['bt', 'SQX Backtest'], ['demo', 'Demo Real'], ['mix', 'SQX + Demo Real']];
  const MODES = [['ret', 'Máx Ret/DD', 'La mejor relación ganancia/drawdown de la curva ya normalizada.'], ['eq', 'Riesgo igualado', 'Cada EA aporta el mismo riesgo: lo que más estabiliza el VaR.'], ['rating', 'Estabilidad rating', 'Busca meses regulares, sin meses malos y sin saltos de VaR (lo más parecido a lo que premia la asignación).']];
  function shell() {
    const m = el(); if (!m) return;
    const c = A().accounts(D.p) || [], L = poolList(), sel = selSet(), nSel = L.filter(x => sel.has(x.id)).length;
    m.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px"><div class="seg" id="dwPlat" style="margin:0"><div data-p="mt4" class="${D.p === 'mt4' ? 'on' : ''}">MT4</div><div data-p="mt5" class="${D.p === 'mt5' ? 'on' : ''}">MT5</div></div><h2 style="font-size:19px">🎯 Darwinex · optimizador de portafolio</h2></div>
      <div class="lead" style="margin-bottom:14px;max-width:1000px">Varios EAs en una misma cuenta = un solo DARWIN. Darwinex reescala el riesgo total al VaR objetivo (máx. 6,5 % mensual): <b>importa el reparto entre EAs</b> y que la curva ya normalizada sea estable, no el riesgo total. Una cuenta Darwinex es de una sola plataforma: no se mezclan EAs de MT4 y MT5.</div>
      <div class="box">
        <div style="display:flex;gap:22px;flex-wrap:wrap;align-items:flex-end">
          <div><div class="dwl">Datos</div><div class="seg" id="dwSrc" style="margin:0">${SRC.map(([k, l]) => `<div data-s="${k}" class="${D.src === k ? 'on' : ''}">${l}</div>`).join('')}</div>${D.src !== 'bt' ? `<select class="in" id="dwAcc" style="margin-left:8px;padding:6px"><option value="">Todas las cuentas</option>${c.map(a => `<option ${a === D.acc ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}</div>
          <div><div class="dwl">Objetivo</div><div class="seg" id="dwMode" style="margin:0">${MODES.map(([k, l, t]) => `<div data-m="${k}" title="${esc(t)}" class="${D.mode === k ? 'on' : ''}">${l}</div>`).join('')}</div></div>
          <div><div class="dwl">Peso mín. / máx. por EA</div><input class="in dwn" id="dwMinW" value="${D.minW}"> – <input class="in dwn" id="dwMaxW" value="${D.maxW}"> %</div>
          <div><div class="dwl">Nº de EAs</div><input class="in dwn" id="dwKmin" value="${D.kmin}"> – <input class="in dwn" id="dwKmax" value="${D.kmax}"></div>
          <div><div class="dwl">Mín. operaciones</div><input class="in dwn" id="dwMinTr" value="${D.minTr}"></div>
          <div><div class="dwl" title="Tamaño de la cuenta Darwinex: el VaR en % depende de él">Tamaño de cuenta</div><input class="in" id="dwCap" value="${D.cap}" style="width:100px"></div>
          <div style="margin-left:auto;display:flex;gap:8px;align-items:center"><span id="dwProg"></span><button class="btn" id="dwEval" title="Evalúa los EAs seleccionados tal cual, con los lotes de los datos o el riesgo por defecto (según lo elegido)">📊 Evaluar selección</button><button class="btn p" id="dwOpt">⚡ Optimizar</button></div>
        </div>
        <div id="dwMix" style="${D.src === 'mix' ? '' : 'display:none'};margin-top:12px"><div class="hint" id="dwMixI" style="line-height:1.6"></div><div class="hint" style="margin:10px 0 4px">Coincidencia mínima (SQX vs Demo): <b style="color:#18b4ff" id="dwCminV">${D.cmin}%</b></div><input type="range" id="dwCmin" min="30" max="95" step="5" value="${D.cmin}" style="width:100%;max-width:340px"></div>
        <div style="margin-top:12px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;color:var(--dim);font-size:12.5px">
          <span>Candidatos: <b style="color:var(--text)">${nSel}</b> de ${L.length} EAs con datos${L.some(x => x.fav) ? ' (por defecto, tus favoritos)' : ''}</span>
          <button class="btn sm" id="dwPoolT">${D.poolOpen ? '▾ Ocultar lista' : '▸ Elegir EAs'}</button>
          <span>Comparar con: <select class="in" id="dwBase" style="padding:5px"><option value="">los mismos EAs sin tocar sus lotes</option>${baseOpts().map(b => `<option value="${esc(b.id)}" ${b.id === D.base ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></span>
          <span title="Para los EAs de un portafolio que no tienen riesgo guardado">Sin riesgo guardado, usar: <select class="in" id="dwNr" style="padding:5px"><option value="raw" ${D.noRisk === 'raw' ? 'selected' : ''}>lotes de los datos (como SQX)</option><option value="def" ${D.noRisk === 'def' ? 'selected' : ''}>riesgo por defecto de la app</option></select>${D.noRisk === 'raw' ? ` · riesgo SQX por EA: <input class="in" id="dwSq" value="${D.sqxRisk}" style="width:64px;padding:5px;text-align:center" title="Riesgo en $ con el que operas cada EA tal como sale de SQX"> $` : ''}</span>
          ${D.base ? '<button class="btn sm" id="dwLoad" title="Carga ese portafolio en la tabla para editar su riesgo por EA">📥 Cargar en la tabla</button>' : ''}
        </div>
        ${D.poolOpen ? `<div style="margin-top:12px"><div style="display:flex;gap:8px;margin-bottom:8px"><button class="btn sm" id="dwSelFav">★ Favoritos</button><button class="btn sm" id="dwSelAll">Todos</button><button class="btn sm" id="dwSelNone">Ninguno</button></div>
          <div class="chips dwpool">${L.map(x => `<span class="dwc ${sel.has(x.id) ? 'on' : ''}" data-id="${esc(x.id)}">${x.fav ? '★ ' : ''}${esc(x.id)}<small style="color:var(--dimmer)"> ${esc([x.asset, x.tf].filter(Boolean).join(' '))}</small></span>`).join('') || '<div class="empty2">No hay EAs con tantas operaciones.</div>'}</div></div>` : ''}
      </div>
      <div id="dwOut">${D.res ? '' : '<div class="empty2">Elige datos y objetivo y pulsa «⚡ Optimizar», o «📊 Evaluar selección» para ver cómo quedaría tal cual.</div>'}</div>`;
    bind(); mixLine(); if (D.res) paintRes(); paintProg();
  }
  function mixLine() {
    const e = document.getElementById('dwMixI'); if (!e || D.src !== 'mix') return; const m = mixInfo();
    e.innerHTML = !m.ready ? 'Calculando la coincidencia SQX vs Demo…' : `✔ Simula con el <b>backtest de SQX</b>, solo con los EAs que tienen <b>demo real</b> y coincidencia ≥ ${D.cmin} %: <b style="color:#2ee6a0">${m.ok.size}</b> EAs cumplen, de ${m.nDemo} con demo y ${m.nLib} en la Librería${m.nDemo - m.ok.size > 0 ? ` <span style="color:var(--dimmer)">(${m.nDemo - m.ok.size} con demo quedan fuera por coincidencia baja)</span>` : ''}.`;
  }
  function paintProg() { const p = document.getElementById('dwProg'); if (!p) return; p.innerHTML = D.run ? `<span class="pill b">⏳ ${esc(D.prog || 'Calculando…')}</span> <button class="btn" id="dwStop">⏹ Parar</button>` : ''; const s = document.getElementById('dwStop'); if (s) s.onclick = () => { D.stop = true; }; const o = document.getElementById('dwOpt'); if (o) o.disabled = D.run; }
  const num = (id, lo, hi, d) => { const v = Number(String(document.getElementById(id).value).replace(',', '.')); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  function bind() {
    const q = id => document.getElementById(id);
    document.querySelectorAll('#dwPlat [data-p]').forEach(b => b.onclick = async () => { D.p = b.dataset.p; D.sel = null; D.res = null; D.base = ''; D.acc = ''; persist(); await A().load(D.p, true).catch(() => 0); shell(); });
    document.querySelectorAll('#dwSrc [data-s]').forEach(b => b.onclick = async () => { D.src = b.dataset.s; D.sel = null; D.res = null; persist(); if (D.src === 'mix' && cmpX() && cmpX().ensure) { try { await cmpX().ensure(); } catch (e) { /* sin coincidencia */ } } shell(); });
    const cm = q('dwCmin'); if (cm) { cm.oninput = () => { D.cmin = +cm.value; q('dwCminV').textContent = D.cmin + '%'; mixLine(); }; cm.onchange = () => { persist(); try { localStorage.setItem('fgxFondCmin', D.cmin); } catch (e) { /* ok */ } D.sel = null; D.res = null; shell(); }; }
    if (q('dwAcc')) q('dwAcc').onchange = e => { D.acc = e.target.value; D.sel = null; D.res = null; shell(); };
    document.querySelectorAll('#dwMode [data-m]').forEach(b => b.onclick = () => { D.mode = b.dataset.m; persist(); shell(); });
    const rd = () => { D.minW = num('dwMinW', 1, 50, 5); D.maxW = Math.max(D.minW, num('dwMaxW', 5, 100, 35)); D.kmin = Math.round(num('dwKmin', 1, 20, 4)); D.kmax = Math.max(D.kmin, Math.round(num('dwKmax', 1, 20, 8))); D.minTr = Math.round(num('dwMinTr', 5, 1000, 30)); D.cap = Math.round(num('dwCap', 1000, 1e9, 100000)); persist(); };
    ['dwMinW', 'dwMaxW', 'dwKmin', 'dwKmax', 'dwMinTr', 'dwCap'].forEach(i => { q(i).onchange = () => { const old = D.minTr, oc = D.cap; rd(); if (old !== D.minTr) D.sel = null; if (oc !== D.cap) D.res = null; shell(); }; });
    q('dwPoolT').onclick = () => { D.poolOpen = !D.poolOpen; shell(); };
    if (q('dwSq')) q('dwSq').onchange = e => { const v = Number(String(e.target.value).replace(',', '.')); if (v > 0) { D.sqxRisk = v; persist(); } shell(); };
    q('dwNr').onchange = e => { D.noRisk = e.target.value; persist(); D.res = null; shell(); };
    q('dwBase').onchange = e => { D.base = e.target.value; if (D.res) rebase(); shell(); };
    if (q('dwLoad')) q('dwLoad').onclick = loadBase;
    if (D.poolOpen) {
      document.querySelectorAll('.dwpool .dwc').forEach(c => c.onclick = () => { const s = selSet(); const id = c.dataset.id; if (s.has(id)) s.delete(id); else s.add(id); shell(); });
      q('dwSelFav').onclick = () => { const L = poolList(); D.sel = { p: D.p + D.src, s: new Set(L.filter(x => x.fav).map(x => x.id)) }; shell(); };
      q('dwSelAll').onclick = () => { D.sel = { p: D.p + D.src, s: new Set(poolList().map(x => x.id)) }; shell(); };
      q('dwSelNone').onclick = () => { D.sel = { p: D.p + D.src, s: new Set() }; shell(); };
    }
    q('dwOpt').onclick = run; q('dwEval').onclick = evalSel;
  }

  /* ---------- acciones ---------- */
  const chosen = () => { const s = selSet(); return poolList().filter(x => s.has(x.id)).map(x => x.id); };
  async function run() {
    if (D.run) return; const cands = chosen(); if (cands.length < 2) { toast('Elige al menos 2 EAs candidatos.'); return; }
    const b = baseOf(); D.run = true; D.stop = false; D.prog = 'Preparando datos…'; paintProg(); await yieldUi();
    try {
      const all = [...new Set([...cands, ...(b ? b.ids : [])])], ds = buildData(D.p, rs(), accOf(), all); if (!ds) throw new Error('Sin operaciones');
      const core = cands.filter(id => ds.eas[id]), w0 = windowOf(ds, core), t0 = performance.now();
      const o = await optimize(ds, core, w0);
      if (!o) { toast('Optimización detenida.'); }
      else { D.res = mk(ds, o.ids, rescaleRef(ds, o.ids, mOf(ds, o.ids, o.w)), w0); D.res.evals = o.evals; D.res.secs = (performance.now() - t0) / 1000; D.res.opt = true; if (window.sfx) sfx.play('win'); }
    } catch (e) { toast('⚠ ' + e.message); }
    D.run = false; D.prog = ''; shell();
  }
  function mk(ds, ids, m, w0) { const x = evalRes(ds, ids, m, w0); x.ds = ds; x.w0 = w0; x.base = baseline(ds, w0, ids); x.src = rs(); x.mode = D.mode; x.disp = D.noRisk === 'raw' ? 'sqx' : 'avg'; return x; }
  function evalSel() {
    const ids = chosen(); if (!ids.length) { toast('Elige algún EA.'); return; }
    const b = baseOf(), ds = buildData(D.p, rs(), accOf(), [...new Set([...ids, ...(b ? b.ids : [])])]); if (!ds) { toast('Sin operaciones.'); return; }
    const core = ids.filter(id => ds.eas[id]), w0 = windowOf(ds, core); D.res = mk(ds, core, core.map(id => mRisk(ds, id, null)), w0); shell(); if (window.sfx) sfx.play('done');
  }
  function loadBase() {
    const b = baseOf(); if (!b) return; const ds = buildData(D.p, rs(), accOf(), b.ids); if (!ds) { toast('Ese portafolio no tiene operaciones con estos datos.'); return; }
    const ids = b.ids.filter(id => ds.eas[id]), m = ids.map(id => mRisk(ds, id, b.risk));
    D.res = mk(ds, ids, m, windowOf(ds, ids)); D.res.name0 = b.name; if (ids.every(id => Number(b.risk[id]) > 0)) D.res.disp = 'avg'; shell();
  }
  function rebase() { const r = D.res; if (!r) return; r.base = baseline(r.ds, r.w0, r.ids); }
  function recalc() { const r = D.res, x = mk(r.ds, r.ids, r.m, r.w0); x.opt = false; x.name0 = r.name0; x.edited = true; x.disp = r.disp; x.m0 = r.m0; x.sc = r.sc; D.res = x; paintRes(); }

  /* ---------- resultado ---------- */
  const pct = (v, d) => (isFinite(v) ? f(v * 100, d === undefined ? 1 : d) + ' %' : '—');
  const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  function paintRes() {
    const o = document.getElementById('dwOut'); if (!o || !D.res) return; const R = D.res, r = R.r, b = R.base && R.base.r, ds = R.ds;
    const kp = (l, v, s, c, tip) => `<div class="card" title="${esc(tip || '')}"><div class="k">${l}</div><div class="v" style="font-size:22px;color:${c}">${v}</div><div class="hint" style="margin-top:2px">${s}</div></div>`;
    const bt = x => (b ? 'antes: ' + x : '');
    const rows = R.ids.map((id, j) => {
      const e = ds.eas[id], meta = A().meta(D.p, id) || {}, risk = R.disp === 'sqx' ? R.m[j] * D.sqxRisk : R.m[j] * e.avgL;
      return `<tr><td style="font-family:var(--mono);white-space:nowrap;text-align:left">${esc(id)}${window.goFicha ? `<button class="gbtn" data-gl="${esc(id)}" title="Ver la ficha en la Librería">📚</button>` : ''}</td><td style="text-align:left;font-size:12px">${esc([meta.asset, meta.tf].filter(Boolean).join(' · ') || '—')}</td>
        <td style="text-align:right;color:var(--blue);font-weight:700">${f(R.w[j] * 100, 0)} %</td><td style="width:130px"><div class="dwbar"><i style="width:${Math.min(100, R.w[j] * 100 * 2.6)}%"></i></div></td>
        <td style="text-align:right;white-space:nowrap"><input class="in dwrk" data-j="${j}" value="${f(risk, 0).replace(/\./g, '')}" title="Riesgo por operación ($ de pérdida media). Edítalo y se recalcula."> $</td><td style="text-align:right;font-family:var(--mono);color:var(--gold);font-weight:700">×${f(R.m[j], 2)}</td></tr>`;
    }).join('');
    const nm = D.name || ('Darwinex ' + (R.opt ? ({ ret: 'Ret/DD', eq: 'Riesgo igual', rating: 'Estabilidad' })[R.mode] + ' ' : '') + D.p.toUpperCase() + ' ' + new Date().toISOString().slice(0, 10));
    o.innerHTML = `
      <div class="cards" style="grid-template-columns:repeat(5,1fr);margin-bottom:14px">
        ${kp('Ret/DD anual tipo DARWIN', f(r.calmar, 2), bt(b ? f(b.calmar, 2) : ''), r.calmar >= (b ? b.calmar : 0) ? 'var(--green)' : 'var(--gold)', 'Retorno anualizado dividido por el drawdown máximo de la curva ya normalizada')}
        ${kp('Puntuación estimada', f(r.score, 0), bt(b ? f(b.score, 0) : '') || 'proxy 0–100', 'var(--blue)', 'Proxy propio (50 % Ret/DD, 25 % estabilidad del VaR, 25 % meses positivos). NO es el rating real de Darwinex: sirve para comparar portafolios entre sí.')}
        ${kp('Estabilidad del VaR', f(r.Rs, 1) + ' / 10', bt(b ? f(b.Rs, 1) + ' / 10' : ''), r.Rs >= 7 ? 'var(--green)' : 'var(--gold)', 'Proxy del atributo Risk Stability de Darwinex: premia que el VaR mensual cambie poco y de forma gradual')}
        ${kp('Peor mes', pct(r.worst), bt(b ? pct(b.worst) : ''), 'var(--gold)')}
        ${kp('Meses positivos', f(r.posR * 100, 0) + ' %', `${r.pos} de ${r.cnt}` + (b ? ' · antes: ' + f(b.posR * 100, 0) + ' %' : ''), 'var(--text)')}
      </div>
      ${varCards(r, b, R)}
      <div class="hint" style="margin:-4px 0 12px">«Antes» = ${esc(R.base ? R.base.label : '')}. Ventana medida: ${idxDate(ds.lo + R.w0)} → ${idxDate(ds.lo + ds.n - 1)} (${f(r.nd, 0)} días laborables).${R.opt ? ` Probé ${f(R.evals, 0)} combinaciones en ${f(R.secs, 1)} s.` : ''}</div>
      <div style="display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:start" class="dwgrid">
        <div><div class="box"><h4>Curva bruta vs. tipo DARWIN (ya normalizada) · retorno acumulado sin reinvertir</h4><div id="dwChart"></div></div>
          <div class="box"><h4>VaR mensual (95 %) en el tiempo</h4><div id="dwVar"></div></div></div>
        <div><div class="box"><h4>${R.opt ? 'Reparto óptimo entre EAs' : R.edited ? 'Tu reparto (editado)' : 'Reparto actual'}</h4>
          <table class="mt" style="width:100%"><tr><th style="text-align:left">EA</th><th style="text-align:left">Activo</th><th style="text-align:right">Peso riesgo</th><th></th><th style="text-align:right" title="${R.disp === 'sqx' ? 'Riesgo por EA en la escala de SQX: ×1 = ' + D.sqxRisk + ' $, como lo operas' : 'Pérdida media por operación'}">Riesgo/op.${R.disp === 'sqx' ? ' (SQX)' : ''}</th><th style="text-align:right">Lote</th></tr>${rows}</table>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:10px 12px;background:rgba(24,180,255,.06);border:1px solid var(--line);border-radius:10px">
            <b style="font-size:12.5px">Escalar todos los riesgos ×</b><input class="in" id="dwScV" value="${f(R.scIn || 0.5, 2)}" style="width:64px;padding:5px;text-align:center"><button class="btn sm" id="dwScGo">Aplicar</button>
            ${[0.5, 0.63, 0.8, 1.25].map(k => `<button class="btn sm" data-sck="${k}">×${f(k, 2)}</button>`).join('')}${R.m0 ? `<button class="btn sm" id="dwScRs" title="Vuelve a los riesgos de antes de escalar">↺ Restaurar</button><span class="hint">escala aplicada: <b style="color:var(--gold)">×${f(R.sc || 1, 2)}</b></span>` : ''}
          </div>
          <div class="hint" style="margin-top:10px">Peso = parte del riesgo de cada EA. «Riesgo/op.» = ${R.disp === 'sqx' ? `el riesgo en la escala de SQX: ×1 son tus ${D.sqxRisk} $ por EA, tal como los operas` : 'pérdida media por operación (como en Portafolios y Fondeos)'}; edítalo para probar tus propios repartos (por ejemplo 300 / 100 / 600) y se recalcula al momento. «Lote» = multiplicador sobre el lote de los datos (SQX o demo).</div>
          <div class="hint" style="margin-top:10px">Al guardar, los riesgos se pasan a la convención de la app (pérdida media por operación): el portafolio se comporta igual en el resto de pestañas, aunque allí los números se vean distintos.</div>
          <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap;align-items:center"><input class="in" id="dwName" value="${esc(nm)}" style="flex:1;min-width:220px"><button class="btn p" id="dwSave">💾 Guardar como portafolio</button></div></div></div>
      </div>
      <div class="box"><h4>Mes a mes del DARWIN simulado <span class="hint" style="font-weight:400"> · ⚠ meses de −3 % o peor</span></h4><div style="overflow-x:auto" id="dwMon"></div></div>
      <div class="hint" style="margin-top:4px;line-height:1.6">⚠ <b>Aproximación.</b> Darwinex no publica su fórmula exacta. Aquí se imita el motor así: VaR a 1 mes (95 %) con los últimos 45 días, objetivo entre 3,25 % y 6,5 % según el máximo de 6 meses, y escala limitada a ×${CAPSC}. No tengo la duración de cada operación, así que no aplico los topes de D-Leverage. Sirve para <b>comparar portafolios entre sí</b>, no para predecir el rating exacto. Además, optimizar y medir sobre los mismos datos favorece el sobreajuste: desconfía de mejoras pequeñas. Cuando tengas tu primer DARWIN real, se puede calibrar.</div>`;
    // gráfica
    const N = ds.n - R.w0, dates = Array.from({ length: N }, (_, i) => idxDate(ds.lo + R.w0 + i));
    window.qchart.mount(document.getElementById('dwChart'), { dates, series: [{ id: 'd', name: 'Tipo DARWIN', color: '#18b4ff', v: Array.from(r.simple) }, { id: 'r', name: 'Bruta (sin motor)', color: '#8b9bb2', v: Array.from(r.raw), dash: true }], capital: D.cap, legend: 'chips', title: 'darwinex_' + D.p });
    const pb = [...document.querySelectorAll('#dwChart .qtb *')].find(x => x.children.length === 0 && x.textContent.trim() === '%'); if (pb) pb.click();
    document.getElementById('dwVar').innerHTML = varSvg(r);
    document.getElementById('dwMon').innerHTML = monTable(ds, r);
    o.querySelectorAll('.dwrk').forEach(i => i.onchange = () => { const j = +i.dataset.j, id = R.ids[j], v = Number(String(i.value).replace(/\./g, '').replace(',', '.')); if (!(v > 0) || !(ds.eas[id].avgL > 0)) { toast('Riesgo no válido.'); paintRes(); return; } R.m[j] = R.disp === 'sqx' ? v / D.sqxRisk : v / ds.eas[id].avgL; R.m0 = null; R.sc = 1; recalc(); });
    const scale = k => { if (!(k > 0)) { toast('Escala no válida.'); return; } if (!R.m0) R.m0 = [...R.m]; R.sc = (R.sc || 1) * k; R.m = R.m.map(x => x * k); R.scIn = k; recalc(); };
    const scV = document.getElementById('dwScV'); document.getElementById('dwScGo').onclick = () => scale(Number(String(scV.value).replace(',', '.')));
    o.querySelectorAll('[data-sck]').forEach(b => b.onclick = () => scale(+b.dataset.sck));
    if (document.getElementById('dwScRs')) document.getElementById('dwScRs').onclick = () => { R.m = [...R.m0]; R.m0 = null; R.sc = 1; recalc(); };
    o.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => window.goFicha(D.p, b.dataset.gl));
    document.getElementById('dwName').oninput = e => { D.name = e.target.value; };
    document.getElementById('dwSave').onclick = async () => {
      const name = (document.getElementById('dwName').value || '').trim(); if (!name) { toast('Pon un nombre.'); return; }
      const risk = {}; R.ids.forEach((id, j) => { risk[id] = Math.round(R.m[j] * ds.eas[id].avgL); });
      try { await A().addSaved(D.p, { name, ids: [...R.ids], risk, source: R.src }); toast('✔ Guardado como «' + name + '» en Portafolios (' + D.p.toUpperCase() + ').'); D.name = ''; } catch (e) { toast('⚠ No se pudo guardar: ' + e.message); }
    };
  }
  // tarjetas de VaR: de la estrategia hoy (sobre la cuenta indicada), media de 6 meses y objetivo del motor; con el cociente frente a «antes»
  function varCards(r, b, R) {
    const ratio = b && b.vNow > 1e-9 ? r.vNow / b.vNow : null, big = ratio !== null && (ratio > 1.3 || ratio < 0.7), c = big ? 'var(--gold)' : 'var(--text)';
    const kp = (l, v, sub, col, tip) => `<div class="card" title="${esc(tip || '')}"><div class="k">${l}</div><div class="v" style="font-size:20px;color:${col}">${v}</div><div class="hint" style="margin-top:2px">${sub}</div></div>`;
    const warn = ratio === null ? '' : big ? `<div class="hint" style="margin:-6px 0 12px;color:var(--gold)">⚠ El VaR de la estrategia hoy es <b>×${f(ratio, 2)}</b> el de «antes» (${ratio > 1 ? 'más' : 'menos'} de un 30 % de diferencia): el motor lo reescalará con retraso. Conviene cambiar en fases o igualar el riesgo total.</div>` : `<div class="hint" style="margin:-6px 0 12px;color:var(--green)">✔ El VaR de la estrategia hoy es ×${f(ratio, 2)} el de «antes»: cambio suave para el motor.</div>`;
    return `<div class="cards" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">
      ${kp('VaR estrategia hoy', f(r.vNow, 2) + ' %', b ? 'antes: ' + f(b.vNow, 2) + ' %' + (ratio !== null ? ' · ×' + f(ratio, 2) : '') : '', c, 'VaR mensual (95 %) de la estrategia con los últimos 45 días, sobre una cuenta de ' + D.cap.toLocaleString('es-ES') + '. Depende del tamaño de cuenta indicado.')}
      ${kp('VaR medio 6 meses', f(r.vAvg, 2) + ' %', b ? 'antes: ' + f(b.vAvg, 2) + ' %' : '', 'var(--text)', 'Media del VaR de la estrategia en los últimos 6 meses de la ventana')}
      ${kp('VaR máximo 6 meses', f(r.vMax, 2) + ' %', b ? 'antes: ' + f(b.vMax, 2) + ' %' : '', 'var(--text)', 'El motor compara el VaR actual con este máximo para fijar su objetivo')}
      ${kp('Objetivo del motor hoy', f(r.tNow, 2) + ' %', 'entre 3,25 y 6,5 %', 'var(--blue)', 'VaR objetivo al que el motor reescala el DARWIN (simulado con este portafolio todo el tiempo)')}
    </div>${warn}`;
  }
  function varSvg(r) {
    const W = 760, H = 230, L = 40, n = r.V.length, mx = Math.max(7, ...r.V), x = i => L + i * (W - L - 10) / Math.max(1, n - 1), y = v => H - 26 - v / mx * (H - 46), step = Math.max(1, Math.floor(n / 320));
    const path = a => { let t = ''; for (let i = 0; i < n; i += step) t += (t ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(a[i]).toFixed(1); return t; };
    const ticks = [0, 3.25, 6.5, Math.ceil(mx / 2) * 2].filter((v, i, a2) => a2.indexOf(v) === i).map(v => `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(120,170,230,.12)"/><text x="4" y="${y(v) + 4}" fill="#8b9bb2" font-size="11">${f(v, v % 1 ? 2 : 0)} %</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:rgba(4,9,18,.6);border-radius:10px">${ticks}<line x1="${L}" x2="${W - 10}" y1="${y(6.5)}" y2="${y(6.5)}" stroke="#e6b84a" stroke-dasharray="4 4"/><path d="${path(r.V)}" fill="none" stroke="#8b9bb2" stroke-width="1.4"/><path d="${path(r.T)}" fill="none" stroke="#2ee6a0" stroke-width="2.2"/>
      <g font-size="12"><line x1="${L + 10}" x2="${L + 34}" y1="14" y2="14" stroke="#8b9bb2" stroke-width="2"/><text x="${L + 40}" y="18" fill="#c3cfdd">VaR de la estrategia (45 días)</text><line x1="${L + 250}" x2="${L + 274}" y1="14" y2="14" stroke="#2ee6a0" stroke-width="2.4"/><text x="${L + 280}" y="18" fill="#c3cfdd">VaR objetivo del motor (3,25 – 6,5 %)</text></g></svg>`;
  }
  function monTable(ds, r) {
    const by = {}, ks = Object.keys(r.months).map(Number).sort((a, b) => a - b); ks.forEach(k => { const y = Math.floor(k / 12); (by[y] = by[y] || {})[k % 12] = r.months[k]; });
    const cell = v => { if (v === undefined) return '<td style="color:var(--dimmer);text-align:center">—</td>'; const bg = v >= 0 ? `rgba(46,230,160,${Math.min(.5, .1 + v * 4).toFixed(2)})` : `rgba(255,93,120,${Math.min(.6, .2 + Math.abs(v) * 6).toFixed(2)})`; return `<td style="background:${bg};text-align:center;font-family:var(--mono);font-size:12px">${v >= 0 ? '+' : ''}${f(v * 100, 1)}%${v <= -0.03 ? ' ⚠' : ''}</td>`; };
    return `<table class="mt" style="width:100%"><tr><th></th>${MES.map(m => `<th style="text-align:center">${m}</th>`).join('')}<th style="text-align:center;border-left:2px solid var(--line)">Total año</th></tr>${Object.keys(by).sort().map(y => {
      const vs = Object.values(by[y]), tot = vs.reduce((p, v) => p * (1 + v), 1) - 1, cur = +y === new Date().getFullYear();
      const bg = tot >= 0 ? `rgba(46,230,160,${Math.min(.55, .15 + tot * 1.5).toFixed(2)})` : `rgba(255,93,120,${Math.min(.6, .2 + Math.abs(tot) * 2).toFixed(2)})`;
      return `<tr><td><b>${y}</b></td>${MES.map((m, i) => cell(by[y][i])).join('')}<td style="background:${bg};text-align:center;font-family:var(--mono);font-size:12.5px;font-weight:700;border-left:2px solid var(--line)" title="Meses encadenados (interés compuesto)${cur ? ' · año en curso, aún sin terminar' : ''}">${tot >= 0 ? '+' : ''}${f(tot * 100, 1)}%${cur ? ' <small style="font-weight:400;opacity:.7">en curso</small>' : ''}</td></tr>`;
    }).join('')}</table>`;
  }

  /* ---------- entrada ---------- */
  async function enter() {
    const m = el(); if (!m || !A()) return;
    if (!m.innerHTML.trim()) m.innerHTML = '<div class="empty2">Cargando…</div>';
    try { await A().load(D.p, !D.res); if (D.src === 'mix' && cmpX() && cmpX().ensure) await cmpX().ensure(); } catch (e) { /* vacío */ }
    shell();
  }
  window.dw = { enter, state: D, _t: { engine, buildData, windowOf, optimize, mOf, wOf, D } };
})();
