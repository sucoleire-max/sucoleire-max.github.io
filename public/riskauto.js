// public/riskauto.js — Riesgo automático: propone el riesgo por trade de cada EA de un portafolio, con mi opinión por EA.
// Reparte el riesgo según la calidad de cada EA (Ret/DD, deriva en demo, parecido con los demás) y lo escala hasta el mayor riesgo
// que PASA las pruebas de Monte Carlo (mismas pruebas y criterios que la pestaña Monte Carlo). Solo propone: nada cambia hasta pulsar «Aplicar».
(function () {
  const A = () => window.portAPI;
  const ST = { src: 'prudent', dd: 8, min: 50, max: 1000, step: 25 };
  try { const j = JSON.parse(localStorage.getItem('fgxRiskAuto') || 'null'); if (j) { if (['bt', 'demo', 'prudent', 'aggr'].includes(j.src)) ST.src = j.src; ['dd', 'min', 'max'].forEach(k => { if (j[k] > 0) ST[k] = +j[k]; }); } } catch (e) { /* ok */ }
  const saveSt = () => { try { localStorage.setItem('fgxRiskAuto', JSON.stringify({ src: ST.src, dd: ST.dd, min: ST.min, max: ST.max })); } catch (e) { /* ok */ } };
  const money = v => (v < 0 ? '-$' : '$') + f(Math.abs(v));
  const nid = id => String(id).replace(/_/g, '.');
  const tick = () => new Promise(r => setTimeout(r, 0));
  const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

  /* ---------- datos por EA: operaciones normalizadas a «pérdida media = 1» ---------- */
  function unitOf(plat, id, src, acc) {
    const t = A().trades(plat, id, src, acc); if (!t.length) return null;
    const l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((s, x) => s + x[1], 0) / l.length : 0, d = aL > 0 ? aL : A().riskDefault(plat, id);
    const u = t.map(x => [String(x[0]), x[1] / d]);
    let eq = 0, pk = 0, dd = 0, gp = 0, gl = 0; u.forEach(x => { eq += x[1]; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; if (x[1] > 0) gp += x[1]; else gl -= x[1]; });
    return { u, n: u.length, net: eq, ddR: dd, rdd: dd > 0 ? eq / dd : (eq > 0 ? 99 : 0), pf: gl > 0 ? gp / gl : (gp > 0 ? 99 : 0), aL: d };
  }
  // serie combinada ordenada por fecha: [fecha, índice del EA, valor unitario]
  function merged(units, idxs) {
    const out = []; idxs.forEach(i => { const U = units[i]; if (U) U.u.forEach(x => out.push([x[0], i, x[1]])); });
    out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); return out;
  }
  function stats(series, risk) {
    let eq = 0, pk = 0, dd = 0, w = 0; const day = {}; const pnl = new Float64Array(series.length);
    series.forEach((x, k) => { const v = x[2] * risk[x[1]]; pnl[k] = v; eq += v; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; if (v > 0) w++; const d = x[0].slice(0, 10); day[d] = (day[d] || 0) + v; });
    return { pnl, n: series.length, net: eq, dd, rdd: dd > 0 ? eq / dd : (eq > 0 ? 99 : 0), wr: series.length ? w / series.length : 0, worstDay: Math.min(0, ...Object.values(day)) };
  }

  /* ---------- cálculo ---------- */
  async function compute(ctx, onProg) {
    const plat = ctx.p, acc = ctx.acc, size = ctx.size, p = ctx.port, ids = p.ids.filter(id => A().trades(plat, id, 'bt', acc).length || A().trades(plat, id, 'demo', acc).length);
    if (!ids.length) throw new Error('Este portafolio no tiene operaciones.');
    const cur = id => (p.risk && p.risk[id] > 0 ? p.risk[id] : A().riskDefault(plat, id));
    const AG = ST.src === 'aggr', srcs = (ST.src === 'prudent' || AG) ? ['bt', 'demo'] : [ST.src];
    const U = {}; ['bt', 'demo'].forEach(s => { U[s] = ids.map(id => unitOf(plat, id, s, acc)); });
    // un EA «cuenta» en una fuente si tiene operaciones suficientes (demo: al menos 15)
    const has = (s, i) => U[s][i] && U[s][i].n >= (s === 'demo' ? 15 : 20);
    const per = ids.map((id, i) => {
      const used = srcs.filter(s => has(s, i)), ddR = used.length ? (AG ? v => v.reduce((a, b) => a + b, 0) / v.length : v => Math.max(...v))(used.map(s => U[s][i].ddR)) : (U[srcs[0]][i] ? U[srcs[0]][i].ddR : 1), rdd = used.length ? (AG ? v => v.reduce((a, b) => a + b, 0) / v.length : v => Math.min(...v))(used.map(s => U[s][i].rdd)) : 0;
      const b = srcs.includes('bt') ? U.bt[i] : null, d = srcs.includes('demo') ? U.demo[i] : null;
      return { id, i, used, ddR: Math.max(0.5, ddR), rdd, bt: b, dm: d, cur: cur(id), meta: A().meta(plat, id) || {} };
    });
    // correlación (se mide con el backtest si hay; si no, con la fuente elegida)
    const cs = srcs.includes('bt') ? 'bt' : srcs[0], cm = A().corr(plat, ids, cs, acc);
    per.forEach(e => {
      const k = cm.ids.indexOf(e.id); e.avgC = null; e.maxC = null; e.partner = null;
      if (k >= 0) { const r = cm.M[k].map((v, j) => ({ v, j })).filter(x => x.j !== k && x.v !== null); if (r.length) { e.avgC = r.reduce((s, x) => s + x.v, 0) / r.length; const m = r.reduce((a, b) => (b.v > a.v ? b : a)); e.maxC = m.v; e.partner = cm.ids[m.j]; } }
    });
    // pesos por calidad
    const m0 = med(per.map(e => e.rdd).filter(v => v > 0)) || 1;
    per.forEach(e => {
      let w = e.rdd > 0 ? Math.min(2.5, Math.max(0.3, e.rdd / m0)) : 0.3; e.flags = [];
      const pe = e.partner ? per.find(x => x.id === e.partner) : null;
      if (e.maxC !== null && e.maxC > 0.6 && pe && e.rdd <= pe.rdd) { w *= 0.6; e.flags.push('dupe'); }
      else if (e.avgC !== null && e.avgC < 0.3) { w *= 1.15; e.flags.push('div'); }
      if (e.dm && e.dm.n >= 20) {
        if (e.dm.net <= 0) { w *= AG ? 0.7 : 0.4; e.flags.push('dloss'); }
        else if (e.bt && e.dm.ddR > e.bt.ddR) { w *= AG ? 0.85 : 0.6; e.flags.push('ddrift'); }
      }
      if (e.used.length === 0 || (e.dm && e.dm.n < 20 && !e.bt)) e.flags.push('few');
      e.w = Math.min(3, Math.max(0.2, w)); e.t = e.w / e.ddR;
    });
    // series combinadas por fuente
    const all = per.map(e => e.i), SER = {}; srcs.forEach(s => { SER[s] = merged(U[s], all.filter(i => has(s, i))); });
    const active = srcs.filter(s => SER[s].length >= 20);
    if (!active.length) throw new Error('No hay operaciones suficientes para calcular.');
    const clip = v => Math.min(ST.max, Math.max(ST.min, Math.round(v / ST.step) * ST.step || ST.min));
    const riskAt = k => per.map(e => clip(k * e.t));
    const mc = (risk, sims) => {
      let ok = true, dd = 0, passN = 0, tot = 0; const T = window.mcarlo._t;
      let anyOk = false, bd = Infinity, bp = -1, bt = 0;
      active.forEach(s => { const st = stats(SER[s], risk), r = T.evalMC(st.pnl, { cap: size, limDD: ST.dd, sims }); if (r.lvl !== 'g') ok = false; else anyOk = true; dd = Math.max(dd, r.dd); passN += r.passN; tot += r.tot; bd = Math.min(bd, r.dd); if (r.passN > bp) { bp = r.passN; bt = r.tot; } });
      return { ok, dd, passN, tot };
    };
    const tmax = Math.max(...per.map(e => e.t)), tmin = Math.min(...per.map(e => e.t)), kmin = ST.min / tmax, kmax = ST.max / tmin;
    let kBest = kmin, passes = false;
    onProg('Probando el riesgo más bajo…'); await tick();
    if (mc(riskAt(kmin), 300).ok) {
      passes = true;
      if (mc(riskAt(kmax), 300).ok) kBest = kmax;
      else { let lo = Math.log(kmin), hi = Math.log(kmax); for (let it = 0; it < 11; it++) { onProg(`Buscando el mayor riesgo que pasa Monte Carlo… ${it + 1}/11`); await tick(); const mid = (lo + hi) / 2; if (mc(riskAt(Math.exp(mid)), 300).ok) lo = mid; else hi = mid; } kBest = Math.exp(lo); }
    }
    const sug = riskAt(kBest), curR = per.map(e => e.cur);
    onProg('Calculando el antes y el después…'); await tick();
    const fin = r => { const rows = active.map(s => { const st = stats(SER[s], r), q = mc(r, 1000); return { s, st, q }; }); const b = rows.find(x => x.s === 'bt') || rows[0], w = rows.slice().sort((x, y) => y.st.dd / size - x.st.dd / size)[0]; return { net: b.st.net, dd: b.st.dd, rdd: b.st.rdd, worstDay: Math.min(...rows.map(x => x.st.worstDay)), dd95: Math.max(...rows.map(x => x.q.dd)), passN: rows.reduce((a, x) => a + x.q.passN, 0), tot: rows.reduce((a, x) => a + x.q.tot, 0), ok: rows.every(x => x.q.ok), main: b.s }; };
    const before = fin(curR), after = fin(sug);
    per.forEach((e, k) => { e.sug = sug[k]; e.ch = e.cur > 0 ? e.sug / e.cur - 1 : 0; });
    const CV = {}; ['bt', 'demo'].forEach(s => { CV[s] = merged(U[s], all.filter(i => U[s][i])); });
    return { per, before, after, passes, active, srcs, AG, size, notes: { m0 }, CV, mcEval: (s, r, sims) => { const st = stats(CV[s], r), q = window.mcarlo._t.evalMC(st.pnl, { cap: size, limDD: ST.dd, sims }); return { st, q }; } };
  }

  /* ---------- opinión por EA ---------- */
  function opinion(e, passes, m0) {
    const dir = e.ch > 0.1 ? 'up' : e.ch < -0.1 ? 'down' : 'eq', R = [];
    const rr = f(e.rdd, 1);
    if (e.flags.includes('dloss')) R.push(`su demo está en pérdidas (${e.dm.n} trades)`);
    if (e.flags.includes('ddrift')) R.push(`su demo ya cae más (${f(e.dm.ddR, 1)} R) que su backtest (${f(e.bt.ddR, 1)} R)`);
    if (e.flags.includes('dupe')) R.push(`se parece ${Math.round(e.maxC * 100)}% a ${nid(e.partner)}: duplica riesgo`);
    if (e.flags.includes('div')) R.push(`poco parecido al resto (correl. ${Math.round(e.avgC * 100)}%)`);
    if (e.flags.includes('few')) R.push('pocas operaciones para fiarse');
    if (!R.length || (dir === 'up' && e.rdd > 0)) R.unshift(dir === 'down' ? `Ret/DD ${rr}, por debajo del resto (mediana ${f(m0, 1)})` : dir === 'eq' ? `Ret/DD ${rr}, en la media del portafolio` : e.rdd >= m0 * 1.3 ? `Ret/DD alto (${rr} frente a ${f(m0, 1)} del resto)` : `Ret/DD ${rr}`);
    if (!passes) return { dir, t: '<b style="color:#e6b84a">Mínimo</b> · ' + R.join(' · ') };
    const lab = dir === 'up' ? '<b style="color:#2ee6a0">Sube</b>' : dir === 'down' ? '<b style="color:#ff5d78">Baja</b>' : '<b style="color:#e6b84a">Mantén</b>';
    return { dir, t: lab + ' · ' + R.join(' · ') };
  }

  /* ---------- pantalla ---------- */
  function open(ctx) {
    const p = ctx.port, srcLab = { bt: '📚 Backtest SQX', demo: '🖥 Demo real', prudent: '⚖ El más prudente', aggr: '⚡ Más agresivo' };
    const shell = () => `<h3>🤖 Riesgo automático · ${esc(p.name)}</h3><div class="ms">Te propongo el riesgo por trade de cada EA y te doy mi opinión. Tú decides: <b>nada cambia</b> hasta que pulses «Aplicar».</div>
      <div class="box" style="margin-bottom:14px"><div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center">
        <span>Cuenta <b style="color:#fff">${money(ctx.size)}</b></span>
        <label>Objetivo: DD máx. (Monte Carlo) <input class="in" id="raDd" style="width:56px;padding:5px 8px" value="${ST.dd}"> %</label>
        <span>Datos:</span><span class="seg" id="raSrc" style="margin:0">${['bt', 'demo', 'prudent', 'aggr'].map(k => `<div data-s="${k}" class="${ST.src === k ? 'on' : ''}">${srcLab[k]}</div>`).join('')}</span>
        <label>Mín <input class="in" id="raMin" style="width:56px;padding:5px 8px" value="${ST.min}"> Máx <input class="in" id="raMax" style="width:62px;padding:5px 8px" value="${ST.max}"> $</label>
        <button class="btn p" id="raGo">🤖 Calcular</button></div></div><div id="raRes"><div class="empty2">Pulsa «Calcular». Tarda unos segundos porque pasa el Monte Carlo varias veces.</div></div>`;
    modal(shell(), 'wide');
    const num = s => Number(String(s).replace(',', '.').replace(/[^\d.]/g, ''));
    $$('#raSrc div').forEach(d => d.onclick = () => { const was = ST.src; ST.src = d.dataset.s; if (ST.src === 'aggr' && num($('#raDd').value) === 8) $('#raDd').value = 12; else if (was === 'aggr' && ST.src !== 'aggr' && num($('#raDd').value) === 12) $('#raDd').value = 8; saveSt(); $$('#raSrc div').forEach(x => x.classList.toggle('on', x === d)); });
    $('#raGo').onclick = async () => {
      const dd = num($('#raDd').value), mn = num($('#raMin').value), mx = num($('#raMax').value);
      if (dd > 0 && dd <= 50) ST.dd = dd; if (mn > 0) ST.min = mn; if (mx >= ST.min) ST.max = mx; saveSt();
      $('#raDd').value = ST.dd; $('#raMin').value = ST.min; $('#raMax').value = ST.max;
      const el = $('#raRes'); el.innerHTML = '<div class="ph" id="raProg">Calculando…</div>'; $('#raGo').disabled = true;
      try { const R = await compute(ctx, t => { const x = $('#raProg'); if (x) x.textContent = t; }); show(R); }
      catch (e) { el.innerHTML = `<div class="box"><b class="gold">${esc(e.message)}</b></div>`; }
      $('#raGo').disabled = false;
    };
    function show(R) {
      const { per, before, after } = R, c = x => (x >= 0 ? 'pos' : 'neg');
      const op = per.map(e => opinion(e, R.passes, R.notes.m0));
      const rows = per.map((e, k) => `<tr><td style="text-align:left;font-family:var(--mono);white-space:nowrap"><b>${esc(nid(e.id))}</b> <small style="color:var(--dimmer)">${esc([e.meta.asset, e.meta.tf].filter(Boolean).join(' · '))}</small></td><td>${money(e.cur)}</td><td><input class="in raS" data-k="${k}" style="width:76px;padding:4px 8px;text-align:right;border-color:${op[k].dir === 'up' ? '#2ee6a0' : op[k].dir === 'down' ? '#ff5d78' : 'var(--line2)'}" value="${e.sug}"> $</td><td style="color:${e.ch > 0.1 ? '#2ee6a0' : e.ch < -0.1 ? '#ff5d78' : '#8fa3bd'}" data-ch="${k}">${Math.abs(e.ch) < 0.01 ? '＝' : (e.ch > 0 ? '▲ +' : '▼ ') + Math.round(e.ch * 100) + '%'}</td><td style="text-align:left;font-size:12px;max-width:440px">${op[k].t}</td><td>${e.bt ? f(e.bt.rdd, 1) : '—'} <small style="color:var(--dimmer)">/</small> ${e.dm && e.dm.n >= 15 ? f(e.dm.rdd, 1) : '—'}</td></tr>`).join('');
      const cell = (a, b, fmt, good) => `<td>${fmt(a)}</td><td style="color:${good(a, b) ? 'var(--green)' : 'var(--text)'}">${fmt(b)}</td>`;
      const mcTxt = x => `${x.passN} / ${x.tot}`;
      const msg = R.passes && R.AG ? `Modo agresivo: con tu objetivo (DD ≤ ${ST.dd}% de ${money(R.size)}) este es el mayor riesgo que <b>pasa Monte Carlo en SQX y en Demo real a la vez</b>. Usa la media de las dos fuentes y compara demo contra backtest, con castigos suaves.` : R.passes ? `Con tu objetivo (DD ≤ ${ST.dd}% de ${money(R.size)}) este es el mayor riesgo que <b>pasa todas las pruebas de Monte Carlo</b>.` : `<span style="color:var(--gold)">⚠ Con el riesgo mínimo de $${ST.min} por EA ya no pasa todas las pruebas de Monte Carlo con un DD del ${ST.dd}%.</span> Te dejo el mínimo; prueba con un objetivo de DD más alto, o con menos EAs.`;
      $('#raRes').innerHTML = `<div class="hint" style="margin:0 0 10px;font-size:12.5px">${msg} Datos usados: ${R.active.map(s => srcLab[s]).join(' + ')}.</div>
        <div class="grid2" style="grid-template-columns:1.9fr 1fr"><div class="box"><h4>Riesgo por EA · actual → sugerido</h4><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th style="text-align:left">EA</th><th>Actual</th><th>Sugerido</th><th>Cambio</th><th style="text-align:left">Mi opinión</th><th title="Ret/DD de cada EA en backtest / demo">Ret/DD SQX / Demo</th></tr>${rows}</table></div><div class="hint" style="margin-top:8px;font-size:11.5px">Puedes cambiar a mano cualquier «Sugerido» antes de aplicar. El cuadro de la derecha no se recalcula con tus cambios: para ver cómo queda, pulsa «Probar en Monte Carlo».</div></div>
        <div class="box"><h4>🧪 Portafolio: antes → después</h4><table class="mt" style="text-align:center"><tr><th></th><th>Actual</th><th style="color:#2ee6a0">Sugerido</th></tr>
          <tr><td style="text-align:left">Net</td>${cell(before.net, after.net, v => money(v), (a, b) => b > a)}</tr><tr><td style="text-align:left">Max DD</td>${cell(before.dd, after.dd, v => '-' + money(v), (a, b) => b < a)}</tr><tr><td style="text-align:left">Ret/DD</td>${cell(before.rdd, after.rdd, v => f(v, 2), (a, b) => b > a)}</tr><tr><td style="text-align:left">DD Monte Carlo 95%</td>${cell(before.dd95, after.dd95, v => '-' + money(v), (a, b) => b < a)}</tr><tr><td style="text-align:left">Pruebas MC superadas</td><td>${mcTxt(before)}</td><td style="color:${after.ok ? 'var(--green)' : 'var(--gold)'}">${mcTxt(after)}</td></tr><tr><td style="text-align:left">Peor día</td>${cell(before.worstDay, after.worstDay, v => money(v), (a, b) => b > a)}</tr></table>
          <div class="hint" style="margin:10px 0;line-height:1.5;font-size:12px">Cifras con ${R.before.main === 'bt' ? 'el backtest' : 'la demo'}. «Pruebas MC superadas» cuenta los 4 criterios de las 4 pruebas (máximo 16 por fuente de datos).</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" id="raApply">✅ Aplicar al portafolio</button><button class="btn" id="raMc">🧪 Probar en Monte Carlo</button><button class="btn" id="raNew">💾 Guardar como portafolio nuevo</button></div></div></div>
        <div class="box" style="margin-top:14px" id="raCv"></div>`;
      const cur = () => { const o = {}; per.forEach((e, k) => { o[e.id] = e.sug; }); return o; };
      $$('#raRes .raS').forEach(i => i.onchange = () => { const k = +i.dataset.k, v = num(i.value); if (v > 0) { per[k].sug = Math.round(v); per[k].ch = per[k].cur > 0 ? per[k].sug / per[k].cur - 1 : 0; } i.value = per[k].sug; const ch = $(`[data-ch="${k}"]`), e = per[k]; if (ch) { ch.textContent = Math.abs(e.ch) < 0.01 ? '＝' : (e.ch > 0 ? '▲ +' : '▼ ') + Math.round(e.ch * 100) + '%'; ch.style.color = e.ch > 0.1 ? '#2ee6a0' : e.ch < -0.1 ? '#ff5d78' : '#8fa3bd'; } });
      let cvS = R.active.includes('bt') || !R.active.includes('demo') ? 'bt' : 'demo', cvT = 0;
      const eqPts = (series, risk) => { let e = 0; const o = [0]; series.forEach(x => { e += x[2] * risk[x[1]]; o.push(e); }); return o; };
      const drawCv = () => {
        const S = R.CV[cvS], box = $('#raCv'); if (!box) return;
        const tabs = `<span class="seg" id="raCvS" style="margin:0">${['bt', 'demo'].map(k => `<div data-v="${k}" class="${cvS === k ? 'on' : ''}">${k === 'bt' ? '📚 SQX recalculado' : '🖥 Demo real recalculada'}</div>`).join('')}</span>`;
        if (!S || S.length < 2) { box.innerHTML = `<h4>📈 Curva de equity con estos riesgos</h4>${tabs}<div class="empty2" style="margin-top:10px">No hay operaciones de esta fuente en este portafolio.</div>`; bindCv(); return; }
        const rs = per.map(e => e.sug), rc = per.map(e => e.cur), A0 = R.mcEval(cvS, rc, 500), A1 = R.mcEval(cvS, rs, 500);
        const y0 = eqPts(S, rc), y1 = eqPts(S, rs), W = 900, H = 240, pl = 58, pr = 10, pt = 10, pb = 20, n = y1.length - 1;
        const all = y0.concat(y1), mn = Math.min(0, ...all), mx = Math.max(...all), X = i => pl + (W - pl - pr) * i / n, Y = v => pt + (H - pt - pb) * (1 - (v - mn) / ((mx - mn) || 1));
        const path = a => { const st = Math.max(1, Math.floor(a.length / 600)); let d = ''; for (let i = 0; i < a.length; i += st) d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(a[i]).toFixed(1); return d + 'L' + X(n).toFixed(1) + ' ' + Y(a[n]).toFixed(1); };
        let grid = ''; for (let g = 0; g <= 4; g++) { const v = mn + (mx - mn) * g / 4; grid += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#223049" stroke-width="1"/><text x="${pl - 6}" y="${Y(v) + 4}" fill="#6f84a3" font-size="11" text-anchor="end">${money(Math.round(v))}</text>`; }
        const zero = `<line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#35476a" stroke-width="1"/>`;
        const row = (lab, a, b, fmt, good) => `<td style="text-align:left">${lab}</td><td style="color:#8fa3bd">${fmt(a)}</td><td style="color:${good(a, b) ? 'var(--green)' : 'var(--text)'}"><b>${fmt(b)}</b></td>`;
        const a = A0.st, b = A1.st, q0 = A0.q, q1 = A1.q;
        box.innerHTML = `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><h4 style="margin:0">📈 Curva de equity con estos riesgos</h4>${tabs}<small style="color:var(--dimmer)">${S.length} operaciones · se recalcula si cambias un «Sugerido»</small></div>
          <div class="grid2" style="grid-template-columns:1.8fr 1fr"><div><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">${grid}${zero}<path d="${path(y0)}" fill="none" stroke="#5b6b85" stroke-width="1.8" stroke-dasharray="5 4"/><path d="${path(y1)}" fill="none" stroke="#e6b84a" stroke-width="2.4"/></svg>
            <div style="font-size:12px;color:#8fa3bd;margin-top:4px"><span style="color:#5b6b85">- - -</span> riesgo actual &nbsp; <span style="color:#e6b84a">——</span> riesgo sugerido &nbsp; (eje: operaciones en orden de fecha)</div></div>
          <table class="mt" style="text-align:center"><tr><th></th><th>Actual</th><th style="color:#e6b84a">Sugerido</th></tr>
            <tr>${row('Net', a.net, b.net, money, (x, y) => y > x)}</tr><tr>${row('Max DD', a.dd, b.dd, v => '-' + money(v), (x, y) => y < x)}</tr><tr>${row('Ret/DD', a.rdd, b.rdd, v => f(v, 2), (x, y) => y > x)}</tr><tr>${row('DD Monte Carlo 95%', q0.dd, q1.dd, v => '-' + money(v), (x, y) => y < x)}</tr>
            <tr><td style="text-align:left">Pruebas MC</td><td style="color:#8fa3bd">${q0.passN} / ${q0.tot}</td><td style="color:${q1.lvl === 'g' ? 'var(--green)' : 'var(--gold)'}"><b>${q1.passN} / ${q1.tot}</b></td></tr><tr>${row('Peor día', a.worstDay, b.worstDay, money, (x, y) => y > x)}</tr></table></div>`;
        bindCv();
      };
      const bindCv = () => $$('#raCvS div').forEach(d => d.onclick = () => { cvS = d.dataset.v; drawCv(); });
      drawCv();
      $$('#raRes .raS').forEach(i => i.addEventListener('change', () => { clearTimeout(cvT); cvT = setTimeout(drawCv, 150); }));
      $('#raApply').onclick = () => { ctx.onApply(cur()); closeModal(); };
      $('#raNew').onclick = async () => { try { await ctx.onSaveNew(cur(), p.name + ' · riesgo auto'); closeModal(); } catch (e) { if (window.toast) toast('No se pudo guardar: ' + e.message); } };
      $('#raMc').onclick = () => { closeModal(); if (window.mcarlo && window.mcarlo.use) window.mcarlo.use(ctx.p, ctx.port.id, ST.src === 'demo' ? 'demo' : 'bt', cur()); go('mc'); };
    }
  }
  window.riskAuto = { open };
})();
