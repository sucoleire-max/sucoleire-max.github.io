// public/fondauto.js — «Elegir EAs para pasar el examen»: busca combinaciones de EAs y su riesgo con el simulador de Fondeos.
(function () {
  const T = () => window.fond._t, A = () => window.portAPI;
  const DEF = { obj: 'pass', wb: 40, minN: 3, maxN: 8, nolim: false, corr: 30, cand: 'all', dg: true, dpf: 1.1, dn: 20, cg: true, cmin: 60, dv: true, dh: true, rmin: 100, rmax: 500, rstep: 50, time: 60, mc: true, passMC: 90, nb: true, sh: true, shP: 40 };
  const AU = Object.assign({}, DEF, { res: null, run: false, stop: false, prog: null });
  try { const z = JSON.parse(localStorage.getItem('fgxFondAuto') || 'null'); if (z) Object.keys(DEF).forEach(k => { if (z[k] !== undefined && typeof z[k] === typeof DEF[k]) AU[k] = z[k]; }); } catch (e) { /* ok */ }
  const saveCfg = () => { try { const o = {}; Object.keys(DEF).forEach(k => { o[k] = AU[k]; }); localStorage.setItem('fgxFondAuto', JSON.stringify(o)); } catch (e) { /* ok */ } };
  const num = (v, d, lo, hi) => { v = Number(String(v).replace(',', '.').replace(/[^\d.\-]/g, '')); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

  const cmpX = () => window['cmp' + (T().F.p === 'mt5' ? 5 : 4)];
  const accOne = a => (a && !String(a).includes('|') ? a : '');   // la coincidencia se calcula para una cuenta o para todas
  function demoStat(t) {   // resumen de las operaciones de demo de un EA: nº, ganancia neta y profit factor
    let w = 0, l = 0; t.forEach(x => { if (x[1] > 0) w += x[1]; else l -= x[1]; });
    return { n: t.length, net: w - l, pf: l > 0 ? w / l : (w > 0 ? 99 : 0) };
  }
  /* ---------- datos: serie por EA por unidad de riesgo (ya con el modo realista) ---------- */
  function prep() {
    const { F } = T(), fav = window.favs && F.mode === 'fav' ? new Set(window.favs.useIds(F.p).map(i => String(i).replace(/\./g, '_'))) : null;   // «Favoritos»: solo los marcados; «Portafolios» y «Todos con datos»: todas las estrategias con datos
    const out = [], cx = cmpX(), ex = { dem: 0, cov: 0 };
    const mix = F.src === 'mix';
    A().strats(F.p, mix ? 'bt' : F.src, F.acc).forEach(s => {
      if (fav && !fav.has(s.id)) return;
      const t = A().trades(F.p, s.id, mix ? 'bt' : F.src, F.acc); if (t.length < 15) return;
      if (AU.dg) {   // filtro 1: que vaya bien ahora mismo en demo
        const d = demoStat(A().trades(F.p, s.id, 'demo', F.acc));
        if (d.n < AU.dn || d.net <= 0 || d.pf < AU.dpf) { ex.dem++; return; }
      }
      if ((AU.cg || mix) && cx) {   // filtro 2: que el demo se parezca al backtest («SQX + Demo»: siempre, con el mínimo de Fondeos)
        const ci = cx.info(s.id, accOne(F.acc));
        if (!ci || ci.cov * 100 < (mix ? T().F.cmin : AU.cmin)) { ex.cov++; return; }
      }
      const l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((a, x) => a + x[1], 0) / l.length : 0; if (aL <= 0) return;
      const u = t.map(x => { const v = x[1] / aL; return [x[0], F.rz.on ? (v > 0 ? v * (1 - F.rz.w / 100) : v * (1 + F.rz.l / 100)) : v]; }).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      const day = new Map(); u.forEach(x => { const d = Math.floor(Date.parse(x[0].slice(0, 10) + 'T00:00:00Z') / 864e5); day.set(d, (day.get(d) || 0) + x[1]); });
      out.push({ id: s.id, u, day, a: Math.min(...day.keys()), b: Math.max(...day.keys()), meta: A().meta(F.p, s.id) });
    });
    AU.excl = ex;
    return out;
  }
  function pear(A1, B1) {
    const lo = Math.max(A1.a, B1.a), hi = Math.min(A1.b, B1.b); if (hi - lo < 28) return 0;
    let k = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let d = lo; d <= hi; d++) { const w = (d + 4) % 7; if (w === 0 || w === 6) continue; const x = A1.day.get(d) || 0, y = B1.day.get(d) || 0; k++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    const vx = sxx - sx * sx / k, vy = syy - sy * sy / k; return k > 10 && vx > 0 && vy > 0 ? (sxy - sx * sy / k) / Math.sqrt(vx * vy) : 0;
  }

  /* ---------- evaluación de una combinación con el simulador (histórico mes a mes) ---------- */
  const merge = (a, b) => { const o = []; let i = 0, j = 0; while (i < a.length && j < b.length) o.push(a[i][0] <= b[j][0] ? a[i++] : b[j++]); while (i < a.length) o.push(a[i++]); while (j < b.length) o.push(b[j++]); return o; };
  const series = (E, r) => E.u.map(x => [x[0], x[1] * r]);
  function hist(trF) {   // inicios semanales independientes (más pruebas que un inicio al mes, mismas reglas)
    const { attempt, cal } = T(), tr = trF.map(x => [x[0].slice(0, 10), x[1]]);
    const res = { pass: 0, burn: 0, nc: 0, days: [] }; if (!tr.length) return res;
    const d0 = Date.parse(tr[0][0] + 'T00:00:00Z'), d1 = Date.parse(tr[tr.length - 1][0] + 'T00:00:00Z'); let i0 = 0;
    for (let d = d0; d <= d1; d += 7 * 864e5) {
      const k = new Date(d).toISOString().slice(0, 10); while (i0 < tr.length && tr[i0][0] < k) i0++; if (i0 >= tr.length) break;
      const r = attempt(i0 ? tr.slice(i0) : tr);
      if (r.outcome === 'pass') { res.pass++; res.days.push(cal(r.k0, r.kEnd)); } else if (r.outcome === 'burn') res.burn++; else res.nc++;
    }
    return res;
  }
  const stats = r => { const fin = r.pass + r.burn, pass = fin ? 100 * r.pass / fin : 0, burn = fin ? 100 * r.burn / fin : 0; return { pass, burn, fin, days: r.days.length ? r.days.reduce((a, b) => a + b, 0) / r.days.length : 0 }; };
  const scoreOf = st => { const w = Math.min(1, st.fin / 12); let s; if (AU.obj === 'bal') { const b = AU.wb / 100; s = st.pass * (1 - b) - st.burn * b; } else if (AU.obj === 'burn') s = -st.burn + 0.2 * st.pass; else s = st.pass - 0.05 * st.burn - 0.002 * st.days; return s * w - (1 - w) * 20; };

  // Prueba una combinación (EAs y riesgo) con sus operaciones de DEMO REAL: ganancia, drawdown y % de desafíos que aprobaría
  function demoCheck(o) {
    const { F } = T(), limP = Math.min(F.p1.m, F.p2.on ? F.p2.m : 1e9); let tr = null, miss = 0;
    o.m.forEach(x => {
      const t = A().trades(F.p, x.E.id, 'demo', F.acc); const ls = t.filter(y => y[1] < 0), aL = ls.length ? -ls.reduce((a, y) => a + y[1], 0) / ls.length : 0;
      if (!t.length || aL <= 0) { miss++; return; }
      const u = t.map(y => { const v = y[1] / aL * x.r; return [y[0], F.rz.on ? (v > 0 ? v * (1 - F.rz.w / 100) : v * (1 + F.rz.l / 100)) : v]; }).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      tr = tr ? merge(tr, u) : u;
    });
    if (!tr || !tr.length) return { ok: false, why: 'sin operaciones de demo con estos EAs', n: 0 };
    let eq = 0, pk = 0, dd = 0; tr.forEach(y => { eq += y[1]; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; });
    const ddP = 100 * dd / F.cap, st = stats(hist(tr)), why = [];
    if (eq <= 0) why.push('pierde $' + Math.round(-eq).toLocaleString('es-ES') + ' en demo');
    if (ddP > limP) why.push('DD en demo ' + ddP.toFixed(1) + '% (el límite del examen es ' + limP + '%)');
    if (miss) why.push(miss + ' EA(s) sin operaciones de demo');
    return { ok: !why.length, why: why.join('; '), net: eq, ddP, pass: st.pass, burn: st.burn, fin: st.fin, n: tr.length, miss };
  }

  /* ---------- búsqueda ---------- */
  async function search(onProg) {
    const { F } = T();
    if ((AU.cg || T().F.src === 'mix') && cmpX()) { try { await cmpX().ensure(); } catch (e) { /* sin coincidencia */ } }
    const cands0 = prep();
    if (cands0.length < 2) { const ex = AU.excl || { dem: 0, cov: 0 }; return { err: 'Quedan menos de 2 estrategias para buscar' + (ex.dem + ex.cov ? ` (los filtros de demo han dejado fuera ${ex.dem + ex.cov}: ${ex.dem} por no ir bien en demo y ${ex.cov} por coincidir poco con el backtest). Relaja los filtros de calidad o amplía las cuentas.` : '. Hacen falta al menos 2 EAs con 15 operaciones en esta fuente/cuenta.') }; }
    const t0 = Date.now(), limit = AU.time * 1000, maxN = AU.nolim ? 99 : Math.max(AU.minN, AU.maxN), minN = Math.min(AU.minN, maxN);
    const lv = []; for (let r = AU.rmin; r <= AU.rmax + 1e-9; r += AU.rstep) lv.push(Math.round(r)); if (!lv.length) lv.push(AU.rmin);
    const mid = lv[Math.floor((lv.length - 1) / 2)], pool = new Map(), cache = new Map(); let tested = 0, lastY = Date.now(), best = null;
    const tick = async () => { if (Date.now() - lastY > 40) { lastY = Date.now(); onProg({ tested, best, el: (Date.now() - t0) / 1000 }); await new Promise(r => setTimeout(r, 0)); } };
    const over = () => AU.stop || Date.now() - t0 > limit;
    const keyOf = m => m.map(x => x.E.id + '@' + x.r).sort().join('|');
    const evalM = m => {
      const k = keyOf(m); if (cache.has(k)) return cache.get(k);
      let tr = series(m[0].E, m[0].r); for (let i = 1; i < m.length; i++) tr = merge(tr, series(m[i].E, m[i].r));
      const raw = hist(tr), st = stats(raw), o = { m: m.map(x => ({ E: x.E, r: x.r })), st, sc: scoreOf(st), tr };
      cache.set(k, o); pool.set(k, o); tested++; if (!best || o.sc > best.sc) best = o; return o;
    };
    // singles → candidatos (máx. 60)
    let singles = cands0.map(E => ({ E, o: evalM([{ E, r: mid }]) })).sort((a, b) => b.o.sc - a.o.sc);
    const cands = singles.slice(0, 60).map(x => x.E);
    const cm = new Map(); const cr = (a, b) => { const k = a.id + '|' + b.id; if (!cm.has(k)) { const v = pear(a, b); cm.set(k, v); cm.set(b.id + '|' + a.id, v); } return cm.get(k); };
    const okCorr = (E, mem) => mem.every(x => cr(E, x.E) <= AU.corr / 100);
    const improve = async cur => {   // movimientos locales: riesgo ±paso, quitar, cambiar
      let ch = true;
      while (ch && !over()) {
        ch = false;
        for (let i = 0; i < cur.m.length && !over(); i++) {
          for (const dr of [-1, 1]) {
            const li = lv.indexOf(cur.m[i].r) + dr; if (li < 0 || li >= lv.length) continue;
            const m2 = cur.m.map((x, j) => (j === i ? { E: x.E, r: lv[li] } : x)), o = evalM(m2); await tick();
            if (o.sc > cur.sc + 1e-9) { cur = o; ch = true; }
          }
          if (cur.m.length > minN) { const o = evalM(cur.m.filter((_, j) => j !== i)); await tick(); if (o.sc > cur.sc + 1e-9) { cur = o; ch = true; break; } }
        }
      }
      return cur;
    };
    const grow = async start => {
      let cur = evalM([{ E: start, r: mid }]);
      while (cur.m.length < maxN && !over()) {
        let bestAdd = null;
        for (const E of cands) {
          if (cur.m.some(x => x.E.id === E.id) || !okCorr(E, cur.m)) continue;
          for (const r of [lv[0], mid, lv[lv.length - 1]].filter((v, i, a) => a.indexOf(v) === i)) { const o = evalM(cur.m.concat([{ E, r }])); await tick(); if (!bestAdd || o.sc > bestAdd.sc) bestAdd = o; if (over()) break; }
          if (over()) break;
        }
        if (!bestAdd) break;
        if (bestAdd.sc <= cur.sc + 1e-9 && cur.m.length >= minN) break;
        cur = bestAdd;
      }
      return improve(cur);
    };
    const starts = singles.slice(0, Math.min(12, singles.length)).map(x => x.E);
    for (const s of starts) { if (over()) break; await grow(s); }
    // reinicios aleatorios mientras quede tiempo
    let rr = 0; while (!over() && rr++ < 200) { const E = cands[Math.floor(Math.random() * cands.length)]; await grow(E); }
    // top por conjunto distinto de EAs y comprobación en dos mitades del tiempo
    const bySet = new Map(); [...pool.values()].filter(o => o.m.length >= minN).forEach(o => { const k = o.m.map(x => x.E.id).sort().join('|'); if (!bySet.has(k) || o.sc > bySet.get(k).sc) bySet.set(k, o); });
    let top = [...bySet.values()].sort((a, b) => b.sc - a.sc).slice(0, 14);
    top.forEach(o => {
      const ds = o.tr.map(x => x[0]); const a = Date.parse(ds[0].slice(0, 10)), b = Date.parse(ds[ds.length - 1].slice(0, 10)), mid2 = new Date((a + b) / 2).toISOString().slice(0, 10);
      const h1 = stats(hist(o.tr.filter(x => x[0].slice(0, 10) < mid2))), h2 = stats(hist(o.tr.filter(x => x[0].slice(0, 10) >= mid2)));
      const s1 = scoreOf(h1), s2 = scoreOf(h2), ok = h1.fin >= 2 && h2.fin >= 2;
      o.h = [h1, h2]; o.ok = ok; o.fin = ok ? (o.sc + Math.min(s1, s2)) / 2 : o.sc * 0.85;
      let sum = 0, n = 0; for (let i = 0; i < o.m.length; i++) for (let j = i + 1; j < o.m.length; j++) { sum += cr(o.m[i].E, o.m[j].E); n++; } o.cavg = n ? sum / n : null;
    });
    top = top.sort((a, b) => b.fin - a.fin).slice(0, 12);
    // ---- robustez: Monte Carlo con el límite del examen, sin el mejor EA y reparto del beneficio ----
    const mcx = window.mcarlo && window.mcarlo._t, limDD = Math.min(F.p1.m, F.p2.on ? F.p2.m : 1e9);
    for (let i = 0; i < top.length; i++) {
      onProg({ phase: 'mc', i: i + 1, n: top.length, tested, el: (Date.now() - t0) / 1000 }); await new Promise(r => setTimeout(r, 0));
      const o = top[i]; o.why = [];
      const nets = o.m.map(x => ({ id: x.E.id, n: x.E.u.reduce((a, u) => a + u[1], 0) * x.r })), pos = nets.reduce((a, x) => a + Math.max(0, x.n), 0), bestN = nets.reduce((a, x) => (x.n > a.n ? x : a), nets[0]);
      o.shMax = pos > 0 ? Math.max(0, bestN.n) / pos : 1; o.bestId = bestN.id;
      if (AU.mc && mcx && o.tr.length >= 30) { const q = mcx.evalMC(o.tr.map(x => x[1]), { cap: F.cap, limDD, sims: 1000 }); o.mcPct = q.passN / q.tot; o.mcDD = q.dd; if (o.mcPct * 100 < AU.passMC) o.why.push('Monte Carlo: supera ' + Math.round(o.mcPct * 100) + '% de las pruebas (pide ' + AU.passMC + '%)'); }
      if (AU.sh && o.m.length >= 3 && o.shMax * 100 > Math.max(AU.shP, 125 / o.m.length)) o.why.push(o.bestId + ' aporta el ' + Math.round(o.shMax * 100) + '% del beneficio (máx. ' + Math.round(Math.max(AU.shP, 125 / o.m.length)) + '%)');
      if (AU.nb && o.m.length > 1) { const rest = o.m.filter(x => x.E.id !== o.bestId); let tr = series(rest[0].E, rest[0].r); for (let k = 1; k < rest.length; k++) tr = merge(tr, series(rest[k].E, rest[k].r)); const st2 = stats(hist(tr)); o.nbPass = st2.pass; o.nbOk = st2.fin < 2 || st2.pass >= 0.5 * o.st.pass; if (!o.nbOk) o.why.push('Depende de ' + o.bestId + ': sin él solo aprobaría el ' + Math.round(st2.pass) + '%'); }
      if (!o.ok) o.why.push('Pocas pruebas en alguna mitad del tiempo');
      o.good = !o.why.length;
    }
    let hidDemo = 0;
    if (AU.dv) {   // filtro 3: cada combinación se prueba con sus operaciones de demo
      top.forEach(o => { o.dm = demoCheck(o); if (!o.dm.ok) o.why.push('Demo: ' + o.dm.why); o.good = !o.why.length; });
      if (AU.dh) { const n0 = top.length; top = top.filter(o => o.dm.ok); hidDemo = n0 - top.length; }
    }
    top = top.sort((a, b) => (b.good - a.good) || (b.fin - a.fin)).slice(0, 5);
    return { top, hidDemo, excl: AU.excl || { dem: 0, cov: 0 }, tested, nGood: top.filter(o => o.good).length, secs: (Date.now() - t0) / 1000, stopped: AU.stop, cands: cands.length, rules: JSON.stringify([F.p1, F.p2, F.cap, F.src, F.acc, F.cmin]) };
  }

  /* ---------- pantalla ---------- */
  const esc2 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const OBJ = [['pass', 'Máx. % aprobar'], ['bal', 'Equilibrio'], ['burn', 'Mín. quemar']];
  function mount() {
    const el = document.getElementById('fAuto'); if (!el) return; const { F } = T();
    const slider = (id, lab, v, lo, hi, st, fmt) => `<div class="hint" style="margin:12px 0 4px">${lab}: <b style="color:#18b4ff" id="${id}v">${fmt(v)}</b></div><input type="range" id="${id}" min="${lo}" max="${hi}" step="${st}" value="${v}" style="width:100%">`;
    el.innerHTML = `<div class="sec" style="margin-top:28px">🎯 Elegir EAs para pasar el examen</div>
    <div class="box"><div class="hint" style="margin-bottom:12px;line-height:1.55">Usa las reglas de arriba (capital, objetivo, DD diario y total, fases, modo realista) y los datos que tengas elegidos (${F.src === 'demo' ? 'Demo real' + (F.acc ? ' · ' + esc2(String(F.acc).split('|').join(', ')) : '') : F.src === 'mix' ? 'Backtest SQX con los EAs coherentes en demo (≥ ' + F.cmin + ' %)' : 'Backtest SQX'}). La app prueba combinaciones de EAs, con el riesgo de cada uno, y simula cada una desafío a desafío.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:22px">
        <div><div class="hint" style="margin-bottom:6px">Qué optimizar</div><div class="seg" id="auObj" style="margin:0">${OBJ.map(([k, l]) => `<div data-o="${k}" class="${AU.obj === k ? 'on' : ''}">${l}</div>`).join('')}</div>
          <div id="auWbW" style="${AU.obj === 'bal' ? '' : 'display:none'}">${slider('auWb', 'Peso de «quemar»', AU.wb, 0, 100, 5, v => v + '%')}</div>
          <div class="hint" style="margin-top:8px">${AU.obj === 'pass' ? 'Busca el mayor % de desafíos aprobados; entre iguales, el que menos quema.' : AU.obj === 'burn' ? 'Busca quemar lo menos posible, aunque apruebe algo menos.' : 'Mezcla de aprobar y no quemar según el peso.'}</div></div>
        <div><div class="hint" style="margin-bottom:6px">EAs por combinación</div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">Mín <input class="in" id="auMin" style="width:56px" value="${AU.minN}"> Máx <input class="in" id="auMax" style="width:56px" value="${AU.maxN}" ${AU.nolim ? 'disabled' : ''}> <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="auNo" ${AU.nolim ? 'checked' : ''}> sin límite</label></div>
          ${slider('auCr', 'Correlación máxima entre EAs', AU.corr, 0, 100, 5, v => v + '%')}
          <div class="hint" style="margin-top:10px">Candidatos: se elige arriba, con el selector de estrategias («⭐ Favoritos» busca solo entre ellos; con «Portafolios» o «Todos con datos», entre todas).</div></div>
        <div><div class="hint" style="margin-bottom:6px">Riesgo por EA (lo elige la app)</div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">Entre $ <input class="in" id="auRa" style="width:70px" value="${AU.rmin}"> y $ <input class="in" id="auRb" style="width:70px" value="${AU.rmax}"> paso $ <input class="in" id="auRs" style="width:56px" value="${AU.rstep}"></div>
          ${slider('auTm', 'Tiempo máximo de búsqueda', AU.time, 10, 300, 10, v => v + ' s')}<div class="hint" style="margin-top:6px">Más tiempo = más combinaciones probadas.</div></div>
        <div><div class="hint" style="margin-bottom:6px">Que los EAs vayan bien en demo</div>
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="auDg" ${AU.dg ? 'checked' : ''}> Solo EAs que ahora van bien en demo</label>
          ${AU.dg ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 4px 24px" class="hint">Ganancia positiva, profit factor mín. <input class="in" id="auDp" style="width:56px" value="${String(AU.dpf).replace('.', ',')}"> y al menos <input class="in" id="auDn" style="width:56px" value="${AU.dn}"> operaciones</div>` : ''}
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:10px 0 6px"><input type="checkbox" id="auCg" ${AU.cg || F.src === 'mix' ? 'checked' : ''} ${F.src === 'mix' ? 'disabled' : ''}> Que el demo se parezca al backtest</label>
          ${F.src === 'mix' ? `<div class="hint" style="margin:0 0 4px 24px">Modo «SQX + Demo»: siempre activo, con coincidencia mínima ${F.cmin} % (se cambia arriba, en «Estrategias a simular»).</div>` : AU.cg ? slider('auCm', 'Coincidencia mínima (SQX vs Demo)', AU.cmin, 30, 95, 5, v => v + '%') : ''}
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:10px 0 6px"><input type="checkbox" id="auDv" ${AU.dv ? 'checked' : ''}> Comprobar cada resultado en demo</label>
          ${AU.dv ? `<label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:0 0 4px 24px" class="hint"><input type="checkbox" id="auDh" ${AU.dh ? 'checked' : ''}> Ocultar las que fallan en demo</label>` : ''}
          <div class="hint" style="margin-top:8px">Los dos primeros filtran los candidatos antes de buscar. La comprobación se aplica a las mejores combinaciones al final.</div></div>
        <div><div class="hint" style="margin-bottom:6px">Pruebas de robustez (como en Robustos)</div>
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="auMc" ${AU.mc ? 'checked' : ''}> Pasar el Monte Carlo con el límite del examen (${F.p1.m}%${F.p2.on ? ' / ' + F.p2.m + '%' : ''})</label>
          ${AU.mc ? slider('auPm', 'Pruebas Monte Carlo que debe superar', AU.passMC, 50, 100, 5, v => v + '%') : ''}
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:10px 0 6px"><input type="checkbox" id="auNb" ${AU.nb ? 'checked' : ''}> Sigue funcionando sin el mejor EA</label>
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="auSh" ${AU.sh ? 'checked' : ''}> Ningún EA pone demasiado del beneficio</label>
          ${AU.sh ? slider('auSp', 'Peso máx. de un EA en el beneficio', AU.shP, 10, 100, 5, v => v + '%') : ''}
          <div class="hint" style="margin-top:8px">Se aplican a las mejores combinaciones al final. Las que no pasan se muestran igual, al final y con el motivo.</div></div>
      </div>
      <div style="margin-top:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn p" id="auGo" ${AU.run ? 'disabled' : ''}>🔍 Buscar mejores combinaciones</button><button class="btn" id="auStop" style="${AU.run ? '' : 'display:none'}">⏹ Parar</button><span class="hint" id="auProg"></span></div>
      <div id="auBar" style="height:4px;border-radius:3px;background:rgba(120,170,230,.15);margin-top:10px;overflow:hidden;${AU.run ? '' : 'display:none'}"><i id="auBarI" style="display:block;height:100%;width:0;background:linear-gradient(90deg,#18b4ff,#2ee6a0)"></i></div></div>
    <div id="auRes"></div>`;
    $('#auObj').onclick = e => { const d = e.target.closest('[data-o]'); if (!d) return; AU.obj = d.dataset.o; saveCfg(); mount(); };
    const sl = (id, k, fmt) => { const i = $('#' + id); if (!i) return; i.oninput = () => { AU[k] = Number(i.value); $('#' + id + 'v').textContent = fmt(AU[k]); }; i.onchange = saveCfg; };
    sl('auWb', 'wb', v => v + '%'); sl('auCr', 'corr', v => v + '%'); sl('auTm', 'time', v => v + ' s'); sl('auPm', 'passMC', v => v + '%'); sl('auSp', 'shP', v => v + '%');
    sl('auCm', 'cmin', v => v + '%');
    $('#auDg').onchange = e => { AU.dg = e.target.checked; saveCfg(); mount(); }; $('#auCg').onchange = e => { AU.cg = e.target.checked; saveCfg(); mount(); }; $('#auDv').onchange = e => { AU.dv = e.target.checked; saveCfg(); mount(); };
    if ($('#auDh')) $('#auDh').onchange = e => { AU.dh = e.target.checked; saveCfg(); };
    if ($('#auDp')) $('#auDp').onchange = e => { AU.dpf = Math.round(num(e.target.value, 1.1, 0.5, 5) * 100) / 100; saveCfg(); mount(); };
    if ($('#auDn')) $('#auDn').onchange = e => { AU.dn = Math.round(num(e.target.value, 20, 1, 500)); saveCfg(); mount(); };
    $('#auMc').onchange = e => { AU.mc = e.target.checked; saveCfg(); mount(); }; $('#auNb').onchange = e => { AU.nb = e.target.checked; saveCfg(); }; $('#auSh').onchange = e => { AU.sh = e.target.checked; saveCfg(); mount(); };
    $('#auMin').onchange = e => { AU.minN = Math.round(num(e.target.value, 3, 1, 30)); if (!AU.nolim && AU.maxN < AU.minN) AU.maxN = AU.minN; saveCfg(); mount(); };
    $('#auMax').onchange = e => { AU.maxN = Math.round(num(e.target.value, 8, 1, 30)); if (AU.maxN < AU.minN) AU.minN = AU.maxN; saveCfg(); mount(); };
    $('#auNo').onchange = e => { AU.nolim = e.target.checked; saveCfg(); mount(); };
    $('#auRa').onchange = e => { AU.rmin = Math.round(num(e.target.value, 100, 10, 5000)); if (AU.rmax < AU.rmin) AU.rmax = AU.rmin; saveCfg(); mount(); };
    $('#auRb').onchange = e => { AU.rmax = Math.round(num(e.target.value, 500, 10, 5000)); if (AU.rmax < AU.rmin) AU.rmin = AU.rmax; saveCfg(); mount(); };
    $('#auRs').onchange = e => { AU.rstep = Math.round(num(e.target.value, 50, 5, 2000)); saveCfg(); mount(); };
    $('#auStop').onclick = () => { AU.stop = true; };
    $('#auGo').onclick = run;
    renderRes();
  }
  async function run() {
    if (AU.run) return; AU.run = true; AU.stop = false; AU.res = null; mount();
    const bar = () => document.getElementById('auBarI'), pr = () => document.getElementById('auProg'), t0 = Date.now();
    try {
      const r = await search(p => { const b = bar(), q = pr(); if (p.phase === 'mc') { if (b) b.style.width = '100%'; if (q) q.textContent = `Comprobando la robustez de las mejores: ${p.i}/${p.n} · ${p.el.toFixed(0)} s`; return; } if (b) b.style.width = Math.min(100, 100 * p.el / AU.time) + '%'; if (q) q.textContent = `Probadas ${p.tested.toLocaleString('es-ES')} combinaciones · ${p.el.toFixed(0)} s` + (p.best ? ` · mejor hasta ahora: ${p.best.st.pass.toFixed(0)}% aprobar / ${p.best.st.burn.toFixed(0)}% quemar` : ''); });
      AU.res = r;
    } catch (e) { AU.res = { err: 'Error: ' + e.message }; }
    AU.run = false; mount(); if (window.sfx && AU.res) sfx.play(AU.res.err ? 'err' : (AU.res.top && AU.res.top.length ? 'win' : 'done'));
  }
  function renderRes() {
    const el = document.getElementById('auRes'); if (!el) return; const r = AU.res; if (!r) { el.innerHTML = ''; return; }
    if (r.err) { el.innerHTML = `<div class="box"><b class="gold">${esc2(r.err)}</b></div>`; return; }
    if (!r.top.length) { el.innerHTML = `<div class="box"><b class="gold">No he encontrado combinaciones con estos límites.</b><div class="hint" style="margin-top:6px">${r.hidDemo ? r.hidDemo + ' combinación(es) se han ocultado por fallar en demo: desmarca «Ocultar las que fallan en demo» para verlas, o relaja los filtros de demo. ' : ''}Prueba a subir la correlación máxima, bajar el mínimo de EAs o ampliar el rango de riesgo.</div></div>`; return; }
    const medal = i => (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1), { F } = T(), stale = r.rules !== JSON.stringify([F.p1, F.p2, F.cap, F.src, F.acc, F.cmin]);
    el.innerHTML = `<div class="box" style="margin-top:14px"><h4>🏆 Mejores combinaciones · ${AU.obj === 'pass' ? 'por % de aprobar' : AU.obj === 'burn' ? 'por menos quemadas' : 'equilibrio aprobar / quemar'}</h4>
      ${stale ? '<div class="note2" style="text-align:left;margin:0 0 10px">⚠ Cambiaste las reglas o los datos después de buscar. Pulsa «Buscar» otra vez para actualizar.</div>' : ''}
      <div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th>#</th><th style="text-align:left">EAs y riesgo por EA</th><th>EAs</th><th>✔ Aprobar</th><th>🔥 Quemar</th><th>Días medios</th><th>Corr. media</th><th title="Mismo cálculo en la primera y en la segunda mitad del tiempo">Estabilidad (1ª · 2ª mitad)</th><th>Monte Carlo</th><th>Sin el mejor EA</th><th>Mayor peso</th>${AU.dv ? '<th title="Ganancia, drawdown y % de desafíos que habría aprobado con las operaciones de Demo real">En demo</th>' : ''}<th style="text-align:left">Veredicto</th><th></th></tr>
      ${r.top.map((o, i) => `<tr style="${o.good ? '' : 'background:rgba(255,93,120,.05)'}"><td>${medal(i)}</td><td style="text-align:left;white-space:normal;min-width:260px">${o.m.slice().sort((a, b) => (a.E.id < b.E.id ? -1 : 1)).map(x => `<span class="chip" style="display:inline-flex;margin:2px 3px 2px 0;padding:3px 9px;font-size:12px" title="${esc2([x.E.meta.asset, x.E.meta.tf].filter(Boolean).join(' · '))}">${esc2(x.E.id)} · ${esc2([x.E.meta.asset, x.E.meta.tf].filter(Boolean).join(' '))}${({ long: ' · 🟢 Largo', short: ' · 🔴 Corto', longshort: ' · 🟡 Largo+Corto' })[x.E.meta.dir] || ''} · $${x.r}</span>`).join('')}</td><td>${o.m.length}</td>
        <td class="pos"><b>${o.st.pass.toFixed(0)}%</b><small style="display:block;color:var(--dimmer)">${o.st.fin} pruebas</small></td><td class="${o.st.burn > 15 ? 'neg' : o.st.burn > 0 ? 'gold' : 'pos'}">${o.st.burn.toFixed(0)}%</td><td>${o.st.days ? Math.round(o.st.days) : '—'}</td><td class="${o.cavg === null ? '' : o.cavg < .3 ? 'pos' : o.cavg > .6 ? 'neg' : ''}">${o.cavg === null ? '—' : Math.round(o.cavg * 100) + '%'}</td>
        <td>${o.ok ? `<span class="${o.h[0].pass >= 60 && o.h[1].pass >= 60 ? 'pos' : 'gold'}">${o.h[0].pass.toFixed(0)}% · ${o.h[1].pass.toFixed(0)}%</span>` : '<span class="hint" title="Pocas pruebas en alguna mitad">pocos datos</span>'}</td>
        <td>${o.mcPct === undefined ? '—' : `<b class="${o.mcPct * 100 >= AU.passMC ? 'pos' : 'neg'}">${Math.round(o.mcPct * 100)}%</b><small style="display:block;color:var(--dimmer)">DD 95%: ${Math.round(o.mcDD * 100 / F.cap)}%</small>`}</td>
        <td>${o.nbPass === undefined ? '—' : `<b class="${o.nbOk ? 'pos' : 'neg'}">${Math.round(o.nbPass)}%</b><small style="display:block;color:var(--dimmer)">sin ${esc2(o.bestId)}</small>`}</td>
        <td class="${o.shMax * 100 > AU.shP && o.m.length >= 3 ? 'neg' : ''}">${o.m.length > 1 ? Math.round(o.shMax * 100) + '%' : '—'}<small style="display:block;color:var(--dimmer)">${esc2(o.bestId || '')}</small></td>
        ${AU.dv ? `<td style="white-space:nowrap">${!o.dm || !o.dm.n ? '—' : `<b class="${o.dm.net > 0 ? 'pos' : 'neg'}">${o.dm.net >= 0 ? '+' : '−'}$${Math.abs(Math.round(o.dm.net)).toLocaleString('es-ES')}</b><small style="display:block;color:var(--dimmer)">DD ${o.dm.ddP.toFixed(1)}%${o.dm.fin >= 2 ? ' · aprobaría ' + Math.round(o.dm.pass) + '%' : ''}</small>`}</td>` : ''}
        <td style="text-align:left;white-space:normal;min-width:170px;font-size:12px">${o.good ? '<b class="pos">✔ Pasa las pruebas</b>' : `<b class="neg">✖ No pasa</b>${o.why.map(w => `<div style="color:var(--dimmer);margin-top:2px">· ${esc2(w)}</div>`).join('')}`}</td>
        <td style="white-space:nowrap"><button class="btn sm p" data-au="use" data-i="${i}">Usar</button> <button class="btn sm" data-au="save" data-i="${i}">💾 Portafolio</button> <button class="btn sm" data-au="mc" data-i="${i}">🎲 Monte Carlo</button><div style="margin-top:5px"><button class="btn sm" data-au="msqx" data-i="${i}">📊 Métricas SQX</button> <button class="btn sm" data-au="mdemo" data-i="${i}">📊 Métricas Demo real</button></div></td></tr>`).join('')}</table></div>
      ${r.excl && (r.excl.dem || r.excl.cov) ? `<div class="hint" style="margin:10px 4px 0;line-height:1.6">Filtros de demo: ${r.excl.dem} EAs fuera por no ir bien en demo y ${r.excl.cov} por coincidir poco con el backtest.</div>` : ''}
      ${r.hidDemo ? `<div class="hint" style="margin:6px 4px 0;line-height:1.6">${r.hidDemo} combinación(es) ocultas por fallar en demo. Desmarca «Ocultar las que fallan en demo» para verlas.</div>` : ''}
      <div class="hint" style="margin:10px 4px 0;line-height:1.6">Probadas ${r.tested.toLocaleString('es-ES')} combinaciones de ${r.cands} EAs en ${r.secs.toFixed(0)} s${r.stopped ? ' (parada a mano)' : ''}; ${r.nGood} de ${r.top.length} pasan las pruebas de robustez. Cada combinación se prueba empezando un desafío cada semana (mismas reglas que el simulador, pero con más pruebas que un inicio al mes), y el % es sobre los desafíos que terminan en pasar o quemar. «Usar» carga la combinación y sus riesgos en el simulador de arriba. Se elige con datos pasados: el % real puede ser menor. La columna de estabilidad repite el cálculo en las dos mitades del tiempo; si una mitad va mucho peor, esa combinación se penaliza.</div></div>`;
    el.querySelectorAll('[data-au]').forEach(b => b.onclick = () => act(b.dataset.au, r.top[+b.dataset.i], +b.dataset.i));
  }
  async function act(kind, o, i) {
    const { F } = T(), ids = o.m.map(x => x.E.id), risk = {}; o.m.forEach(x => { risk[x.E.id] = x.r; });
    const name = '🎯 Fondeo auto #' + (i + 1) + ' · ' + new Date().toLocaleDateString('es-ES');
    try {
      if (kind === 'msqx' || kind === 'mdemo') { A().metrics({ name, ids, risk }, kind === 'msqx' ? 'bt' : 'demo', { p: F.p, acc: F.acc, size: F.cap }); return; }
      if (kind === 'save') { await A().addSaved(F.p, { name, ids, risk, source: F.src === 'mix' ? 'bt' : F.src }); toast('✔ Guardado en Portafolios: ' + name); return; }
      const id = A().addWork(F.p, { name, ids, risk, source: F.src === 'mix' ? 'bt' : F.src });
      if (kind === 'mc') { if (window.mcarlo && window.mcarlo.use) window.mcarlo.use(F.p, id); go('mc'); return; }
      F.pid = id; F.risk = { ...risk }; F.res = null; window.fond.refresh(); const g = document.getElementById('fGo'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Cargada en el simulador: pulsa «SIMULAR MES A MES».');
    } catch (e) { toast('Error: ' + e.message); }
  }
  window.fondAuto = { mount };
})();
