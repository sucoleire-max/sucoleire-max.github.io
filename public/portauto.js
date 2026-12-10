// public/portauto.js — «Portafolios robustos a largo plazo»: combina Backtest SQX + Demo real, busca EAs y riesgo por EA
// dentro de los límites (DD, correlación, peso por EA/activo), y pasa las mejores por Monte Carlo completo.
(function () {
  const P = () => window.portAPI;
  const DEF = { w: 50, bad: 'discard', minOps: 30, minMon: 3, minN: 4, maxN: 8, dd: 10, corr: 30, share: 25, asset: 40, rmin: 100, rmax: 500, rstep: 50, pass: 90, halves: true, nobest: true, time: 180, cand: 'all', ds: true, dg: true, dpf: 1.1, cg: true, cmin: 60, dv: true, dh: false };
  const LP = Object.assign({}, DEF, { res: null, run: false, stop: false });
  try { const z = JSON.parse(localStorage.getItem('fgxLP') || 'null'); if (z) Object.keys(DEF).forEach(k => { if (z[k] !== undefined && typeof z[k] === typeof DEF[k]) LP[k] = z[k]; }); } catch (e) { /* ok */ }
  const saveCfg = () => { try { const o = {}; Object.keys(DEF).forEach(k => { o[k] = LP[k]; }); localStorage.setItem('fgxLP', JSON.stringify(o)); } catch (e) { /* ok */ } };
  const num = (v, d, lo, hi) => { v = Number(String(v).replace(',', '.').replace(/[^\d.\-]/g, '')); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  const esc2 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tsOf = d => { let t = Date.parse(String(d).replace(' ', 'T')); if (!isFinite(t)) t = Date.parse(String(d).slice(0, 10) + 'T00:00:00'); return t; };
  const DAYMS = 864e5;
  const cmpX = ctx => window['cmp' + (ctx.p === 'mt5' ? 5 : 4)];
  const accOne = a => (a && !String(a).includes('|') ? a : '');   // la coincidencia se calcula para una cuenta o para todas
  function demoStat(rows) { let w = 0, l = 0, n = 0; (rows || []).forEach(x => { n++; if (x[1] > 0) w += x[1]; else l -= x[1]; }); return { n, net: w - l, pf: l > 0 ? w / l : (w > 0 ? 99 : 0) }; }

  /* ---------- series por EA (en unidades de «pérdida media» = 1R; luego × riesgo $) ---------- */
  function ser(rows) {
    if (!rows || !rows.length) return null;
    const a = rows.map(x => [tsOf(x[0]), x[1]]).filter(x => isFinite(x[0])).sort((p, q) => p[0] - q[0]); if (!a.length) return null;
    let sl = 0, nl = 0; a.forEach(x => { if (x[1] < 0) { sl -= x[1]; nl++; } }); if (!nl) return null;
    const aL = sl / nl, t = new Float64Array(a.length), v = new Float64Array(a.length); let net = 0;
    a.forEach((x, i) => { t[i] = x[0]; v[i] = x[1] / aL; net += v[i]; });
    const day = new Map(); let da = Infinity, db = -Infinity;
    for (let i = 0; i < a.length; i++) { const d = Math.floor(t[i] / DAYMS); day.set(d, (day.get(d) || 0) + v[i]); if (d < da) da = d; if (d > db) db = d; }
    return { t, v, n: a.length, aL, net, months: (t[a.length - 1] - t[0]) / (30.44 * DAYMS), day, a: da, b: db };
  }
  function pear(A1, B1) {
    const lo = Math.max(A1.a, B1.a), hi = Math.min(A1.b, B1.b); if (hi - lo < 28) return 0;
    let k = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let d = lo; d <= hi; d++) { const w = (d + 4) % 7; if (w === 0 || w === 6) continue; const x = A1.day.get(d) || 0, y = B1.day.get(d) || 0; k++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    const vx = sxx - sx * sx / k, vy = syy - sy * sy / k; return k > 10 && vx > 0 && vy > 0 ? (sxy - sx * sy / k) / Math.sqrt(vx * vy) : 0;
  }
  const scaleS = (s, r) => ({ t: s.t, v: Float64Array.from(s.v, x => x * r) });
  function mergeS(a, s, r) {
    const na = a.t.length, nb = s.t.length, T = new Float64Array(na + nb), V = new Float64Array(na + nb); let i = 0, j = 0, k = 0;
    while (i < na && j < nb) { if (a.t[i] <= s.t[j]) { T[k] = a.t[i]; V[k++] = a.v[i++]; } else { T[k] = s.t[j]; V[k++] = s.v[j++] * r; } }
    while (i < na) { T[k] = a.t[i]; V[k++] = a.v[i++]; } while (j < nb) { T[k] = s.t[j]; V[k++] = s.v[j++] * r; }
    return { t: T, v: V };
  }
  const merged = (m, key) => { let cur = null; for (const x of m) { const s = x.E[key]; if (!s) continue; cur = cur ? mergeS(cur, s, x.r) : scaleS(s, x.r); } return cur; };
  function stat(sr) {
    const n = sr.t.length; if (!n) return null; const mid = (sr.t[0] + sr.t[n - 1]) / 2;
    let eq = 0, pk = 0, dd = 0, e1 = 0, p1 = 0, d1 = 0, e2 = 0, p2 = 0, d2 = 0;
    for (let i = 0; i < n; i++) {
      const v = sr.v[i]; eq += v; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq;
      if (sr.t[i] < mid) { e1 += v; if (e1 > p1) p1 = e1; if (p1 - e1 > d1) d1 = p1 - e1; } else { e2 += v; if (e2 > p2) p2 = e2; if (p2 - e2 > d2) d2 = p2 - e2; }
    }
    return { net: eq, dd, n, h: [{ net: e1, dd: d1 }, { net: e2, dd: d2 }] };
  }
  const rdOf = s => Math.max(-50, Math.min(50, s.dd > 0 ? s.net / s.dd : (s.net > 0 ? 50 : 0)));

  /* ---------- candidatos: descartes y avisos ---------- */
  function prep(ctx) {
    const disc = [], cands = [], ex = { poco: 0, dem: 0, cov: 0 }, cx = cmpX(ctx), FV = window.favs && window.favs.only && window.favs.only(ctx.p) ? new Set(window.favs.useIds(ctx.p)) : null;
    ctx.ids().forEach(id => {
      if (FV && !FV.has(ctx.norm(id))) return;
      const sb = ser(ctx.raw(id, 'bt')), sd = ser(ctx.raw(id, 'demo')), meta = ctx.meta(id), warn = [];
      if (ctx.acc && !sd) { disc.push({ id, why: 'No tiene operaciones en las cuentas elegidas (' + ctx.acc.split('|').join(', ') + ')' }); return; }
      const bt = sb && sb.n >= 30 ? sb : null;
      if (bt && bt.net <= 0) { disc.push({ id, why: 'Profit negativo en el backtest' }); return; }
      const j = ctx.judge(id), bad = !j.ok;
      if (bad && LP.bad === 'discard') { disc.push({ id, why: j.why, bad: true }); return; }
      const poco = !sd || sd.n < LP.minOps || sd.months < LP.minMon, dm = poco ? null : sd;
      if (poco && LP.ds) { ex.poco++; disc.push({ id, why: 'Demo insuficiente: ' + (!sd ? 'sin operaciones' : sd.n + ' operaciones y ' + sd.months.toFixed(1).replace('.', ',') + ' meses') + ' (mínimo ' + LP.minOps + ' operaciones y ' + LP.minMon + ' meses)' }); return; }
      if (!poco && LP.dg) { const d = demoStat(ctx.raw(id, 'demo')); if (d.net <= 0 || d.pf < LP.dpf) { ex.dem++; disc.push({ id, why: 'No va bien ahora en demo: ' + (d.net <= 0 ? 'pierde dinero' : 'profit factor ' + d.pf.toFixed(2).replace('.', ',') + ' < ' + String(LP.dpf).replace('.', ',')) }); return; } }
      if (!poco && LP.cg && cx) { const ci = cx.info(id, accOne(ctx.acc)); if (!ci || ci.cov * 100 < LP.cmin) { ex.cov++; disc.push({ id, why: 'El demo no se parece al backtest (coincidencia ' + (ci ? Math.round(ci.cov * 100) + '%' : 'sin datos') + ' < ' + LP.cmin + '%)' }); return; } }
      if (!bt && !dm) { disc.push({ id, why: 'Pocos datos en el backtest y en Demo' }); return; }
      if (poco) warn.push(!sd ? 'sin demo' : 'pocos datos (' + sd.n + ' ops, ' + sd.months.toFixed(1).replace('.', ',') + ' meses)');
      if (bad) warn.push('va mal en demo');
      cands.push({ id, asset: meta.asset || id, tf: meta.tf, dir: meta.dir, bt, dm, prim: bt || dm, warn, poco, bad });
    });
    return { cands, disc, ex };
  }

  /* ---------- búsqueda ---------- */
  async function search(ctx, onProg) {
    if (LP.cg) { const cx0 = cmpX(ctx); if (cx0 && cx0.ensure) { try { await cx0.ensure(); } catch (e) { /* sin coincidencia */ } } }
    const { cands: c0, disc, ex } = prep(ctx);
    if (c0.length < LP.minN) return { err: `Solo hay ${c0.length} estrategias válidas tras los descartes (hacen falta al menos ${LP.minN}).` + (ex.poco + ex.dem + ex.cov ? ` Los filtros de demo han quitado ${ex.poco + ex.dem + ex.cov}: prueba a bajar el mínimo de operaciones/meses, el profit factor o la coincidencia, o desmarca «Exigir demo suficiente».` : ''), disc };
    const t0 = Date.now(), limit = LP.time * 1000, lim = ctx.size * LP.dd / 100 * 0.65, minN = Math.min(LP.minN, LP.maxN), maxN = Math.max(LP.minN, LP.maxN), corrMax = LP.corr / 100;
    const lv = []; for (let r = LP.rmin; r <= LP.rmax + 1e-9; r += LP.rstep) lv.push(Math.round(r)); if (!lv.length) lv.push(LP.rmin);
    const mid = lv[Math.floor((lv.length - 1) / 2)], nAssets = new Set(c0.map(x => x.asset)).size, assetEff = Math.max(LP.asset / 100, Math.min(1, 1 / nAssets + 0.05));
    const cm = new Map(), cr = (a, b) => { const k = a.id + '|' + b.id; if (!cm.has(k)) { const v = pear(a.prim, b.prim); cm.set(k, v); cm.set(b.id + '|' + a.id, v); } return cm.get(k); };
    const cache = new Map(), pool = new Map(); let tested = 0, lastY = Date.now(), best = null;
    const over = () => LP.stop || Date.now() - t0 > limit;
    const tick = async () => { if (Date.now() - lastY > 40) { lastY = Date.now(); onProg({ phase: 'search', tested, best, el: (Date.now() - t0) / 1000 }); await new Promise(r => setTimeout(r, 0)); } };
    const keyOf = m => m.map(x => x.E.id + '@' + x.r).sort().join('|');
    function evalM(m) {
      const k = keyOf(m); if (cache.has(k)) return cache.get(k);
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) if (cr(m[i].E, m[j].E) > corrMax) { cache.set(k, null); return null; }
      const sb = merged(m, 'bt'), sd = merged(m, 'dm'), tb = sb && stat(sb), td = sd && stat(sd); if (!tb && !td) { cache.set(k, null); return null; }
      let wb = tb ? LP.w : 0, wd = td ? 100 - LP.w : 0; if (wb + wd === 0) { wb = tb ? 1 : 0; wd = td ? 1 : 0; }
      const rd = ((tb ? wb * rdOf(tb) : 0) + (td ? wd * rdOf(td) : 0)) / (wb + wd), ddf = Math.max(tb ? tb.dd : 0, td ? td.dd : 0) / lim, len = m.length;
      const key = tb ? 'bt' : 'dm', pt = tb || td; let shMax = 0;
      m.forEach(x => { const s = x.E[key], n = s ? s.net * x.r : 0, sh = pt.net > 0 ? n / pt.net : 1; if (sh > shMax) shMax = sh; });
      const grp = new Map(); let tot = 0; m.forEach(x => { grp.set(x.E.asset, (grp.get(x.E.asset) || 0) + x.r); tot += x.r; }); const aMax = Math.max(...grp.values()) / tot;
      const shEff = Math.max(LP.share / 100, 1.25 / len), full = len >= minN;
      const halvesOk = [tb, td].filter(Boolean).every(s => s.h[0].net > 0 && s.h[1].net > 0);
      const pen = 20 * (Math.max(0, ddf - 1) + (full ? Math.max(0, shMax / shEff - 1) + Math.max(0, aMax / assetEff - 1) : 0));
      const base = rd * (0.6 + 0.4 * Math.min(1, ddf)) * (LP.halves && !halvesOk ? 0.4 : 1);
      const o = { m: m.map(x => ({ E: x.E, r: x.r })), sc: base - pen, rd, ddf, shMax, aMax, halvesOk, feas: pen === 0 && full && len <= maxN, tb, td };
      cache.set(k, o); tested++; if (!best || (o.feas && (!best.feas || o.sc > best.sc)) || (!best.feas && o.sc > best.sc)) best = o;
      if (o.feas) pool.set(k, o);
      return o;
    }
    const singles = c0.map(E => ({ E, o: evalM([{ E, r: lv[0] }]) })).filter(x => x.o && x.o.ddf <= 1).sort((a, b) => b.o.sc - a.o.sc);
    singles.forEach((x, i) => { x.rank = i; });
    c0.filter(E => !singles.some(x => x.E === E)).forEach(E => disc.push({ id: E.id, why: 'No encaja con las correlaciones o por sí sola supera el DD máximo con el riesgo mínimo' }));
    const cands = singles.slice(0, 40).map(x => x.E);
    if (cands.length < minN) return { err: `Solo ${cands.length} estrategias utilizables con estos límites (correlación, DD). Prueba a subir la correlación máxima o el DD.`, disc };
    const okC = (E, m) => m.every(x => cr(E, x.E) <= corrMax);
    const improve = async cur => {
      let ch = true;
      while (ch && !over()) {
        ch = false;
        for (let i = 0; i < cur.m.length && !over(); i++) {
          for (const dr of [-1, 1]) {
            const li = lv.indexOf(cur.m[i].r) + dr; if (li < 0 || li >= lv.length) continue;
            const o = evalM(cur.m.map((x, j) => (j === i ? { E: x.E, r: lv[li] } : x))); await tick(); if (o && o.sc > cur.sc + 1e-9) { cur = o; ch = true; }
          }
          if (cur.m.length > minN) { const o = evalM(cur.m.filter((_, j) => j !== i)); await tick(); if (o && o.sc > cur.sc + 1e-9) { cur = o; ch = true; break; } }
          for (let q = 0; q < 6 && !over(); q++) {
            const E = cands[Math.floor(Math.random() * cands.length)]; if (cur.m.some(x => x.E.id === E.id)) continue;
            const o = evalM(cur.m.map((x, j) => (j === i ? { E, r: x.r } : x))); await tick(); if (o && o.sc > cur.sc + 1e-9) { cur = o; ch = true; break; }
          }
        }
      }
      return cur;
    };
    const grow = async (start, samp) => {
      let cur = evalM([{ E: start, r: mid }]) || evalM([{ E: start, r: lv[0] }]); if (!cur) return;
      while (cur.m.length < maxN && !over()) {
        let ba = null;
        for (const E of cands) {
          if (cur.m.some(x => x.E.id === E.id) || !okC(E, cur.m) || Math.random() > samp) continue;
          for (const r of [lv[0], mid, lv[lv.length - 1]].filter((v, i, a) => a.indexOf(v) === i)) { const o = evalM(cur.m.concat([{ E, r }])); await tick(); if (o && (!ba || o.sc > ba.sc)) ba = o; if (over()) break; }
          if (over()) break;
        }
        if (!ba) break; if (ba.sc <= cur.sc + 1e-9 && cur.m.length >= minN) break; cur = ba;
      }
      if (cur.m.length >= minN) await improve(cur);
    };
    for (const s of cands.slice(0, 10)) { if (over()) break; await grow(s, 1); }
    let rr = 0; while (!over() && rr++ < 500) await grow(cands[Math.floor(Math.random() * cands.length)], 0.6);
    // mejores conjuntos distintos de EAs
    const bySet = new Map(); [...pool.values()].forEach(o => { const k = o.m.map(x => x.E.id).sort().join('|'); if (!bySet.has(k) || o.sc > bySet.get(k).sc) bySet.set(k, o); });
    const quick = [...bySet.values()].sort((a, b) => b.sc - a.sc), top = quick.slice(0, 15);
    // ---- análisis de robustez + Monte Carlo completo de los mejores ----
    const mcx = window.mcarlo && window.mcarlo._t, out = []; let pOver = 0, pTot = 0; for (let a = 0; a < cands.length; a++) for (let b = a + 1; b < cands.length; b++) { pTot++; if (cr(cands[a], cands[b]) > corrMax) pOver++; }
    const rdQ = m => { const sb = merged(m, 'bt'), sd = merged(m, 'dm'), tb = sb && stat(sb), td = sd && stat(sd); if (!tb && !td) return 0; let wb = tb ? LP.w : 0, wd = td ? 100 - LP.w : 0; if (wb + wd === 0) { wb = tb ? 1 : 0; wd = td ? 1 : 0; } return ((tb ? wb * rdOf(tb) : 0) + (td ? wd * rdOf(td) : 0)) / (wb + wd); };
    for (let i = 0; i < top.length; i++) {
      onProg({ phase: 'mc', i: i + 1, n: top.length, tested, el: (Date.now() - t0) / 1000 }); await new Promise(r => setTimeout(r, 0));
      const o = top[i], m = o.m, sb = merged(m, 'bt'), sd = merged(m, 'dm'), pr = sb || sd, key = sb ? 'bt' : 'dm';
      // sin el mejor EA
      let bestId = null, bn = -Infinity; m.forEach(x => { const s = x.E[key], n = s ? s.net * x.r : 0; if (n > bn) { bn = n; bestId = x.E.id; } });
      const rdNo = m.length > 1 ? rdQ(m.filter(x => x.E.id !== bestId)) : 0, nbOk = rdNo >= 0.5 * o.rd;
      // meses
      const mon = new Map(); for (let k = 0; k < pr.t.length; k++) { const d = new Date(pr.t[k]), kk = d.getFullYear() * 12 + d.getMonth(); mon.set(kk, (mon.get(kk) || 0) + pr.v[k]); }
      const ks = [...mon.keys()].sort((a, b) => a - b); let worst = 0, run = 0, streak = 0;
      for (let k = ks[0]; k <= ks[ks.length - 1]; k++) { const v = mon.get(k) || 0; if (v < worst) worst = v; if (v < 0) { run++; if (run > streak) streak = run; } else run = 0; }
      let passN = 0, tot = 0, dd95 = 0, mcOk = false, dpct = null;
      if (mcx) {
        const r1 = mcx.evalMC(sb ? sb.v : sd.v, { cap: ctx.size, limDD: LP.dd, sims: 1000 }); passN += r1.passN; tot += r1.tot; dd95 = Math.max(dd95, r1.dd); mcOk = true;
        if (sb && sd && sd.t.length >= 50) { await new Promise(r => setTimeout(r, 0)); const r2 = mcx.evalMC(sd.v, { cap: ctx.size, limDD: LP.dd, sims: 1000 }); passN += r2.passN; tot += r2.tot; dd95 = Math.max(dd95, r2.dd); dpct = r2.tot ? r2.passN / r2.tot : null; }
        else if (LP.dv && sd && sd.t.length >= 50) { await new Promise(r => setTimeout(r, 0)); const r3 = mcx.evalMC(sd.v, { cap: ctx.size, limDD: LP.dd, sims: 1000 }); dpct = r3.tot ? r3.passN / r3.tot : null; }
      }
      const tdm = sd && stat(sd), dmc = !LP.dv ? null : !tdm ? { ok: false, why: 'sin demo' } : (() => { const ddP = 100 * tdm.dd / ctx.size, ok = tdm.net > 0 && ddP <= LP.dd; return { ok, net: tdm.net, ddP, pass: dpct, why: tdm.net <= 0 ? 'pierde en demo' : ddP > LP.dd ? 'DD demo ' + ddP.toFixed(1).replace('.', ',') + '% > ' + LP.dd + '%' : '' }; })();
      let cavg = 0, cn = 0; for (let a = 0; a < m.length; a++) for (let b = a + 1; b < m.length; b++) { cavg += cr(m[a].E, m[b].E); cn++; }
      const pct = tot ? passN / tot : 0, h = (st => st ? st.h.map(x => (x.dd > 0 ? x.net / x.dd : null)) : null)(o.tb || o.td);
      const warns = []; m.forEach(x => x.E.warn.forEach(w => warns.push(x.E.id + ': ' + w)));
      const dsc = [sb && stat(sb), sd && stat(sd)].filter(Boolean); const ddHist = Math.max(...dsc.map(s => s.dd));
      out.push({ o, m, pct, mcOk, dd95, ddHist, rd: o.rd, rdB: o.tb ? rdOf(o.tb) : null, rdD: o.td ? rdOf(o.td) : null, h, halvesOk: o.halvesOk, nb: { id: bestId, rd: rdNo, ok: nbOk }, cavg: cn ? cavg / cn : null, streak, warns, key, mon: { worst, ks: ks.length }, scMon: pr, dmc });
      // peor mes en $ (unidades × riesgo ya aplicado: pr está en $)
      const mm = out[out.length - 1]; mm.worstMonth = worst; mm.fin = o.sc * (nbOk || !LP.nobest ? 1 : 0.85) * (tot ? pct : 1); mm.pass = mcOk ? pct * 100 >= LP.pass : true; delete mm.scMon; delete mm.o.tb; delete mm.o.td;
    }
    let hidDemo = 0, outF = out; if (LP.dv && LP.dh) { outF = out.filter(x => !x.dmc || x.dmc.ok); hidDemo = out.length - outF.length; }
    outF.sort((a, b) => (b.pass - a.pass) || (b.fin - a.fin));
    return { ex, hidDemo, top: outF.slice(0, 5), tested, quick: quick.length, passed: outF.filter(x => x.pass).length, secs: (Date.now() - t0) / 1000, stopped: LP.stop, cands: cands.length, disc, nCand: c0.length, pOver, pTot, assetEff, nAssets, key: JSON.stringify([ctx.p, ctx.acc, ctx.size, !!(window.favs && window.favs.only(ctx.p)), window.favs ? window.favs.useIds(ctx.p).join() : '']) };
  }

  /* ---------- pantalla ---------- */
  function mount() {
    const el = document.getElementById('lpRoot'); if (!el || !P()) return; const ctx = P().lpCtx();
    const sl = (id, lab, v, lo, hi, st, fmt) => `<div class="hint" style="margin:12px 0 4px">${lab}: <b style="color:#18b4ff" id="${id}v">${fmt(v)}</b></div><input type="range" id="${id}" min="${lo}" max="${hi}" step="${st}" value="${v}" style="width:100%">`;
    const nin = (id, v, w) => `<input class="in" id="${id}" style="width:${w || 56}px" value="${v}">`;
    el.innerHTML = `<div class="sec">🛡 Portafolios robustos a largo plazo · ${ctx.p.toUpperCase()}</div>
    <div class="lead">La app puntúa cada EA con su backtest SQX y su Demo real, busca combinaciones y riesgo por EA dentro de tus límites, y pasa las mejores por Monte Carlo completo. Solo entran en el top las que superan las pruebas.</div>
    <div class="box"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:24px">
      <div><div class="hint" style="margin-bottom:4px"><b>SQX vs Demo</b></div>${sl('lpW', 'Peso: SQX / Demo', LP.w, 0, 100, 5, v => `SQX ${v}% · Demo ${100 - v}%`)}
        <div class="hint" style="margin:14px 0 4px">EA que va muy mal en Demo</div><select class="in" id="lpBad" style="width:auto"><option value="discard" ${LP.bad === 'discard' ? 'selected' : ''}>Descartarlo</option><option value="warn" ${LP.bad === 'warn' ? 'selected' : ''}>Solo avisar ⚠</option></select>
        <div class="hint" style="margin-top:12px;line-height:1.9">Pocos datos: menos de ${nin('lpMo', LP.minOps, 50)} operaciones o ${nin('lpMm', LP.minMon, 40)} meses → ${LP.ds ? 'se descarta (casilla «Exigir demo suficiente»)' : 'entra con aviso ⚠ y se puntúa solo con SQX'}.</div></div>
      <div><div class="hint" style="margin-bottom:6px"><b>Que los EAs vayan bien en demo</b></div>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="lpDs" ${LP.ds ? 'checked' : ''}> <b class="gold">Exigir demo suficiente</b></label>
        <div class="hint" style="margin:0 0 8px;line-height:1.5">Marcada: los EAs nuevos, sin demo suficiente (mínimos de la izquierda), quedan fuera. Desmarcada: entran con ⚠ y los filtros de abajo solo se aplican a los que sí tienen demo.</div>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0;flex-wrap:wrap"><input type="checkbox" id="lpDg" ${LP.dg ? 'checked' : ''}> Solo EAs que ahora van bien en demo (ganan y profit factor ≥ ${nin('lpDp', String(LP.dpf).replace('.', ','), 44)})</label>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0;flex-wrap:wrap"><input type="checkbox" id="lpCg" ${LP.cg ? 'checked' : ''}> Que el demo se parezca al backtest (coincidencia ≥ ${nin('lpCm', LP.cmin, 44)}%)</label>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="lpDv" ${LP.dv ? 'checked' : ''}> Comprobar cada portafolio resultante en demo</label>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0 6px 22px"><input type="checkbox" id="lpDh" ${LP.dh ? 'checked' : ''}> Ocultar los que no pasen en demo</label></div>
      <div><div class="hint" style="margin-bottom:4px"><b>Límites del portafolio</b></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">EAs entre ${nin('lpNa', LP.minN, 46)} y ${nin('lpNb', LP.maxN, 46)}</div>
        ${sl('lpDd', 'DD máximo (histórico y peor caso Monte Carlo 95%) · ' + 'cuenta ' + money(ctx.size), LP.dd, 1, 30, 0.5, v => v + '% = ' + money(ctx.size * v / 100))}
        ${sl('lpCr', 'Correlación máxima entre EAs', LP.corr, 0, 100, 5, v => v + '%')}
        ${sl('lpSh', 'Peso máx. de un EA en el beneficio', LP.share, 10, 100, 5, v => v + '%')}
        ${sl('lpAs', 'Máx. riesgo por activo', LP.asset, 20, 100, 5, v => v + '%')}</div>
      <div><div class="hint" style="margin-bottom:4px"><b>Riesgo por EA</b> (lo elige la app)</div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">Entre $ ${nin('lpRa', LP.rmin, 64)} y $ ${nin('lpRb', LP.rmax, 64)} paso $ ${nin('lpRs', LP.rstep, 52)}</div>
        <div class="hint" style="margin:14px 0 4px"><b>Monte Carlo automático</b></div><div class="hint" style="line-height:1.7">☑ Orden aleatorio · ☑ Saltar 10% · ☑ Bloques de pérdidas · ☑ Degradar ventaja 30% · 1.000 sims · confianza 95%</div>
        ${sl('lpPs', 'Debe superar el', LP.pass, 50, 100, 5, v => v + '% de las pruebas')}</div>
      <div><div class="hint" style="margin-bottom:6px"><b>Comprobaciones de robustez</b></div>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="lpHv" ${LP.halves ? 'checked' : ''}> Bueno en la 1ª y en la 2ª mitad del tiempo</label>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer;margin:6px 0"><input type="checkbox" id="lpNbk" ${LP.nobest ? 'checked' : ''}> Sigue funcionando sin el mejor EA</label>
        <div class="hint" style="margin:6px 0">Siempre se muestra el peor mes y los meses seguidos en pérdida.</div>
        <div class="hint" style="margin-top:10px">Candidatos: se elige arriba, en la barra («Todos con datos» / «⭐ Solo favoritos»).</div>
        ${sl('lpTm', 'Tiempo máximo de búsqueda', LP.time, 30, 900, 30, v => v + ' s')}<div class="hint" style="margin-top:6px">Más tiempo = mejores combinaciones.</div></div>
    </div>
    <div style="margin-top:18px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn p" id="lpGo" ${LP.run ? 'disabled' : ''}>🔍 Buscar portafolios robustos</button><button class="btn" id="lpStop" style="${LP.run ? '' : 'display:none'}">⏹ Parar</button><span class="hint" id="lpProg"></span></div>
    <div id="lpBar" style="height:4px;border-radius:3px;background:rgba(120,170,230,.15);margin-top:10px;overflow:hidden;${LP.run ? '' : 'display:none'}"><i id="lpBarI" style="display:block;height:100%;width:0;background:linear-gradient(90deg,#18b4ff,#2ee6a0)"></i></div></div>
    <div id="lpRes"></div>`;
    const $$$ = id => document.getElementById(id);
    const slide = (id, k, fmt) => { const i = $$$(id); i.oninput = () => { LP[k] = Number(i.value); $$$(id + 'v').textContent = fmt(LP[k]); }; i.onchange = saveCfg; };
    slide('lpW', 'w', v => `SQX ${v}% · Demo ${100 - v}%`); slide('lpDd', 'dd', v => v + '% = ' + money(ctx.size * v / 100)); slide('lpCr', 'corr', v => v + '%'); slide('lpSh', 'share', v => v + '%'); slide('lpAs', 'asset', v => v + '%'); slide('lpPs', 'pass', v => v + '% de las pruebas'); slide('lpTm', 'time', v => v + ' s');
    $$$('lpBad').onchange = e => { LP.bad = e.target.value; saveCfg(); };
    $$$('lpMo').onchange = e => { LP.minOps = Math.round(num(e.target.value, 30, 1, 5000)); saveCfg(); mount(); };
    $$$('lpMm').onchange = e => { LP.minMon = num(e.target.value, 3, 0, 120); saveCfg(); mount(); };
    $$$('lpNa').onchange = e => { LP.minN = Math.round(num(e.target.value, 4, 1, 30)); if (LP.maxN < LP.minN) LP.maxN = LP.minN; saveCfg(); mount(); };
    $$$('lpNb').onchange = e => { LP.maxN = Math.round(num(e.target.value, 8, 1, 30)); if (LP.maxN < LP.minN) LP.minN = LP.maxN; saveCfg(); mount(); };
    $$$('lpRa').onchange = e => { LP.rmin = Math.round(num(e.target.value, 100, 10, 5000)); if (LP.rmax < LP.rmin) LP.rmax = LP.rmin; saveCfg(); mount(); };
    $$$('lpRb').onchange = e => { LP.rmax = Math.round(num(e.target.value, 500, 10, 5000)); if (LP.rmax < LP.rmin) LP.rmin = LP.rmax; saveCfg(); mount(); };
    $$$('lpRs').onchange = e => { LP.rstep = Math.round(num(e.target.value, 50, 5, 2000)); saveCfg(); mount(); };
    $$$('lpDs').onchange = e => { LP.ds = e.target.checked; saveCfg(); mount(); };
    $$$('lpDg').onchange = e => { LP.dg = e.target.checked; saveCfg(); };
    $$$('lpCg').onchange = e => { LP.cg = e.target.checked; saveCfg(); };
    $$$('lpDv').onchange = e => { LP.dv = e.target.checked; saveCfg(); };
    $$$('lpDh').onchange = e => { LP.dh = e.target.checked; saveCfg(); };
    $$$('lpDp').onchange = e => { LP.dpf = num(e.target.value, DEF.dpf, 0.5, 5); e.target.value = String(LP.dpf).replace('.', ','); saveCfg(); };
    $$$('lpCm').onchange = e => { LP.cmin = num(e.target.value, DEF.cmin, 0, 100); e.target.value = LP.cmin; saveCfg(); };
    $$$('lpHv').onchange = e => { LP.halves = e.target.checked; saveCfg(); };
    $$$('lpNbk').onchange = e => { LP.nobest = e.target.checked; saveCfg(); };
    $$$('lpStop').onclick = () => { LP.stop = true; };
    $$$('lpGo').onclick = run;
    renderRes();
  }
  async function run() {
    if (LP.run) return; const ctx = P().lpCtx(); LP.run = true; LP.stop = false; LP.res = null; mount();
    const bar = () => document.getElementById('lpBarI'), pr = () => document.getElementById('lpProg');
    try {
      LP.res = await search(ctx, p => {
        const b = bar(), q = pr();
        if (p.phase === 'search') { if (b) b.style.width = Math.min(95, 95 * p.el / LP.time) + '%'; if (q) q.textContent = `Buscando… ${p.tested.toLocaleString('es-ES')} combinaciones · ${p.el.toFixed(0)} s` + (p.best && p.best.feas ? ` · mejor Ret/DD hasta ahora: ${p.best.rd.toFixed(1).replace('.', ',')}` : ''); }
        else { if (b) b.style.width = (95 + 5 * p.i / p.n) + '%'; if (q) q.textContent = `Monte Carlo completo ${p.i} / ${p.n} · ${p.tested.toLocaleString('es-ES')} combinaciones probadas`; }
      });
    } catch (e) { LP.res = { err: 'Error: ' + e.message, disc: [] }; }
    LP.run = false; mount(); if (window.sfx && LP.res) sfx.play(LP.res.err ? 'err' : (LP.res.top && LP.res.top.length ? 'win' : 'done'));
  }
  const dirTag = d => (d === 'long' ? ' · 🟢 Largo' : d === 'short' ? ' · 🔴 Corto' : d === 'longshort' ? ' · 🟡 Largo+Corto' : '');
  const fp = (v, d) => (isFinite(v) ? v.toFixed(d === undefined ? 1 : d).replace('.', ',') : '—');
  function renderRes() {
    const el = document.getElementById('lpRes'); if (!el) return; const r = LP.res; if (!r) { el.innerHTML = ''; return; }
    const ctx = P().lpCtx(), discH = () => { const bad = (r.disc || []).filter(d => d.bad), oth = (r.disc || []).filter(d => !d.bad); return (bad.length || oth.length) ? `Descartados${bad.length ? ' por ir muy mal en Demo: <b>' + bad.map(d => esc2(d.id)).join(', ') + '</b>' : ''}${oth.length ? (bad.length ? '. Otros descartes: ' : ': ') + oth.map(d => `<span title="${esc2(d.why)}"><b>${esc2(d.id)}</b></span>`).join(', ') + ' (pasa el ratón para ver el motivo)' : ''}. ` : ''; };
    if (r.err) { el.innerHTML = `<div class="box"><b class="gold">${esc2(r.err)}</b><div class="hint" style="margin-top:8px;line-height:1.6">${discH()}</div></div>`; return; }
    const stale = r.key !== JSON.stringify([ctx.p, ctx.acc, ctx.size, !!(window.favs && window.favs.only(ctx.p)), window.favs ? window.favs.useIds(ctx.p).join() : '']);
    if (!r.top.length) { el.innerHTML = `<div class="box"><b class="gold">No he encontrado combinaciones que cumplan los límites.</b><div class="hint" style="margin-top:6px;line-height:1.6">Probadas ${r.tested.toLocaleString('es-ES')} combinaciones de ${r.cands} EAs${r.pTot ? '; ' + Math.round(100 * r.pOver / r.pTot) + '% de las parejas superan la correlación máxima del ' + LP.corr + '%' : ''}. Prueba a subir el DD máximo o la correlación máxima, bajar el mínimo de EAs, ampliar el peso por EA/activo o dar más tiempo.</div><div class="hint" style="margin-top:8px">${discH()}</div></div>`; return; }
    const medal = i => (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1);
    el.innerHTML = `<div class="box" style="margin-top:14px"><h4>🏆 Mejores portafolios robustos</h4>
      ${stale ? '<div class="note2" style="text-align:left;margin:0 0 10px">⚠ Cambiaste la cuenta o los datos después de buscar. Pulsa «Buscar» otra vez para actualizar.</div>' : ''}
      ${r.passed ? '' : '<div class="note2" style="text-align:left;margin:0 0 10px;color:var(--gold)">⚠ Ninguna combinación supera el ' + LP.pass + '% de las pruebas de Monte Carlo. Te enseño las mejores que ha encontrado; úsalas con cuidado.</div>'}
      <div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th>#</th><th style="text-align:left">EAs y riesgo por EA</th><th>EAs</th><th title="Peor drawdown con confianza 95% en Monte Carlo (% de la cuenta)">DD máx. (MC 95%)</th><th>Ret/DD</th><th>Pruebas MC</th><th>Corr. media</th><th>Ret/DD 1ª · 2ª mitad</th>${LP.dv ? '<th title="Cómo se habría comportado este portafolio con tus operaciones reales de demo (con el riesgo por EA indicado)">En demo</th>' : ''}<th></th></tr>
      ${r.top.map((x, i) => { const ddp = 100 * x.dd95 / ctx.size, w = []; if (!x.pass) w.push('no supera el ' + LP.pass + '% de las pruebas MC'); if (x.warns.length) w.push(x.warns.length + ' aviso(s) de datos'); if (LP.nobest && !x.nb.ok) w.push('depende de ' + x.nb.id + ' (sin él, Ret/DD ' + fp(x.nb.rd) + ')'); if (LP.halves && !x.halvesOk) w.push('una de las mitades no es rentable'); if (x.dmc && !x.dmc.ok) w.push('en demo: ' + x.dmc.why);
        return `<tr><td>${medal(i)}</td><td style="text-align:left;white-space:normal;min-width:300px">${x.m.slice().sort((a, b) => (a.E.id < b.E.id ? -1 : 1)).map(y => `<span class="chip" style="display:inline-flex;margin:2px 3px 2px 0;padding:3px 9px;font-size:12px${y.E.warn.length ? ';border-color:rgba(230,184,74,.6);color:var(--gold)' : ''}" title="${esc2([y.E.asset, y.E.tf].filter(Boolean).join(' · ') + (y.E.warn.length ? ' — ⚠ ' + y.E.warn.join(', ') : ''))}">${y.E.warn.length ? '⚠ ' : ''}${esc2(y.E.id)} · ${esc2([y.E.asset, y.E.tf].filter(Boolean).join(' '))}${dirTag(y.E.dir)} · $${y.r}</span>`).join('')}
          ${w.length ? '<div style="font-size:11.5px;color:var(--gold);margin-top:3px">⚠ ' + esc2(w.join(' · ')) + '</div>' : ''}
          <div class="hint" style="font-size:11.5px;margin-top:3px">Peor mes ${fp(100 * x.worstMonth / ctx.size)}% · hasta ${x.streak} meses seguidos en pérdida · DD histórico ${fp(100 * x.ddHist / ctx.size)}%</div></td>
          <td>${x.m.length}</td><td class="${ddp <= LP.dd ? 'neg' : 'neg'}">-${fp(ddp)}%</td><td class="gold"><b>${fp(x.rd)}</b></td><td class="${x.pass ? 'pos' : 'gold'}"><b>${fp(100 * x.pct, 0)}%</b></td><td class="${x.cavg < .3 ? 'pos' : x.cavg > .6 ? 'neg' : ''}">${fp(100 * x.cavg, 0)}%</td>
          <td class="${x.halvesOk ? 'pos' : 'gold'}">${x.h ? x.h.map(v => (v === null ? '—' : fp(v))).join(' · ') : '—'}</td>
          ${LP.dv ? (x.dmc && x.dmc.net !== undefined ? `<td style="white-space:nowrap;font-size:12.5px"><b class="${x.dmc.ok ? 'pos' : 'neg'}">${x.dmc.ok ? '✔' : '✘'} ${x.dmc.net >= 0 ? '+' : '-'}$${Math.abs(Math.round(x.dmc.net)).toLocaleString('es-ES')}</b><div class="hint" style="font-size:11.5px">DD ${fp(x.dmc.ddP)}%${x.dmc.pass !== null && x.dmc.pass !== undefined ? ' · pasaría ' + fp(100 * x.dmc.pass, 0) + '%' : ''}</div></td>` : '<td class="gold">' + (x.dmc ? esc2(x.dmc.why) : '—') + '</td>') : ''}
          <td style="white-space:nowrap"><button class="btn sm p" data-lp="use" data-i="${i}">Usar</button> <button class="btn sm" data-lp="save" data-i="${i}">💾 Portafolio</button> <button class="btn sm" data-lp="mc" data-i="${i}">🎲 Monte Carlo</button><div style="margin-top:5px"><button class="btn sm" data-lp="msqx" data-i="${i}">📊 Métricas SQX</button> <button class="btn sm" data-lp="mdemo" data-i="${i}">📊 Métricas Demo real</button></div></td></tr>`; }).join('')}</table></div>
      <div class="hint" style="margin:10px 4px 0;line-height:1.6">Probadas ${r.tested.toLocaleString('es-ES')} combinaciones de ${r.cands} EAs · ${r.quick} pasaron los límites · ${r.passed} pasaron Monte Carlo completo · ${r.secs.toFixed(0)} s${r.stopped ? ' (parada a mano)' : ''}. ${r.ex && r.ex.poco + r.ex.dem + r.ex.cov ? 'Filtros de demo: ' + [r.ex.poco ? r.ex.poco + ' sin demo suficiente' : '', r.ex.dem ? r.ex.dem + ' que no van bien en demo' : '', r.ex.cov ? r.ex.cov + ' con poca coincidencia SQX/demo' : ''].filter(Boolean).join(', ') + ' (descartados). ' : ''}${r.hidDemo ? r.hidDemo + ' portafolio(s) ocultos por no pasar en demo. ' : ''}${discH()}${r.assetEff > LP.asset / 100 + 1e-9 ? 'Con ' + (r.nAssets === 1 ? 'un solo activo' : 'solo ' + r.nAssets + ' activos distintos') + ', el tope por activo se subió a ' + Math.round(100 * r.assetEff) + '%. ' : ''}Con pocos EAs el tope de peso por EA se sube a 1,25 / nº de EAs. «Usar» abre el portafolio en el espacio de trabajo de Manuales; «Monte Carlo» abre el detalle completo con los datos de Backtest SQX. El DD histórico se busca con un 35% de margen sobre el límite para que el peor caso de Monte Carlo también quepa. Se elige con datos pasados: el resultado real puede ser peor.</div></div>`;
    el.querySelectorAll('[data-lp]').forEach(b => b.onclick = () => act(b.dataset.lp, r.top[+b.dataset.i], +b.dataset.i));
  }
  async function act(kind, x, i) {
    const ctx = P().lpCtx(), ids = x.m.map(y => y.E.id), risk = {}; x.m.forEach(y => { risk[y.E.id] = y.r; });
    const name = '🛡 Robusto LP #' + (i + 1) + ' · ' + new Date().toLocaleDateString('es-ES'), src = x.m.some(y => y.E.bt) ? 'bt' : 'demo';
    try {
      if (kind === 'msqx' || kind === 'mdemo') { P().metrics({ name, ids, risk }, kind === 'msqx' ? 'bt' : 'demo'); return; }
      if (kind === 'save') { await P().addSaved(ctx.p, { name, ids, risk, source: src }); toast('✔ Guardado en Portafolios: ' + name); return; }
      const id = P().addWork(ctx.p, { name, ids, risk, source: src });
      if (kind === 'mc') { if (window.mcarlo && window.mcarlo.use) window.mcarlo.use(ctx.p, id, src); go('mc'); return; }
      P().openWork(id); toast('Portafolio cargado en el espacio de trabajo (Manuales).');
    } catch (e) { toast('Error: ' + e.message); }
  }
  window.portLP = { mount, _t: { search, prep, LP } };
})();
