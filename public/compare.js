// public/compare.js — SQX vs Demo (MT4 / MT5): ¿se parece el demo real al backtest?
// Mismas fórmulas del diseño aprobado: resultados en R, banda Monte Carlo (1.500 sims, semilla fija) y coincidencia = media de 7 ratios mín/máx.
function createCompare(P) {
  const SF = P === 'mt5' ? '5' : '4', PN = P === 'mt5' ? 'MT5' : 'MT4', API = P === 'mt5' ? '/api/mt5/compare' : '/api/compare';
  const TILE = P === 'mt5' ? ['#t6', '#t6s'] : ['#t5', '#t5s'];
  const ORD = [['cov-d', 'Coincidencia: mayor → menor', (a, b) => b.cov - a.cov], ['cov-a', 'Coincidencia: menor → mayor', (a, b) => a.cov - b.cov], ['pct-a', 'Resultado vs backtest: peor → mejor', (a, b) => a.pct - b.pct], ['pct-d', 'Resultado vs backtest: mejor → peor', (a, b) => b.pct - a.pct]];
  let ord0 = 'cov-d'; try { const q = localStorage.getItem('fgxCmpOrd' + (P === 'mt5' ? '5' : '4')); if (ORD.some(o => o[0] === q)) ord0 = q; } catch (e) { /* ok */ }
  const S = { loaded: false, data: null, error: null, sel: null, acc: '', cache: {}, ord: ord0 };
  const MIN = 5, SIMS = 1500;
  const mulb = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function rs(p) {
    const n = p.length, w = p.filter(x => x > 0), l = p.filter(x => x <= 0), gp = w.reduce((s, v) => s + v, 0), gl = Math.abs(l.reduce((s, v) => s + v, 0));
    const avgW = w.length ? gp / w.length : 0, avgL = l.length ? gl / l.length : 1; let eq = 0, pk = 0, dd = 0, st = 0, ms = 0; const R = p.map(x => x / avgL), curve = [0];
    p.forEach((x, i) => { eq += R[i]; curve.push(eq); pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); if (x <= 0) { st++; ms = Math.max(ms, st); } else st = 0; });
    return { n, wr: w.length / n, pf: gl ? gp / gl : 99, payout: avgL ? avgW / avgL : 0, expR: eq / n, netR: eq, ddR: dd, maxLose: ms, R, curve };
  }
  const monthsOf = (a, b) => Math.max(1, (new Date(b) - new Date(a)) / 864e5 / 30.44);
  const q = (a, p) => { a.sort((x, y) => x - y); return a[Math.floor(p * (a.length - 1))]; };
  const medn = a => { const b = [...a].sort((x, y) => x - y); return b[Math.floor((b.length - 1) / 2)]; };
  const smf = (a, b) => (a > 0 && b > 0) ? Math.min(a, b) / Math.max(a, b) : 0;
  function simulate(R, N, band) {
    const rnd = mulb(7), M = []; if (band) for (let i = 0; i <= N; i++) M.push([]);
    const fin = [], ddA = [], stA = [];
    for (let s = 0; s < SIMS; s++) {
      let eq = 0, pk = 0, dd = 0, st = 0, ms = 0; if (band) M[0].push(0);
      for (let i = 1; i <= N; i++) { const r = R[Math.floor(rnd() * R.length)]; eq += r; if (band) M[i].push(eq); if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; if (r <= 0) { st++; if (st > ms) ms = st; } else st = 0; }
      fin.push(eq); ddA.push(dd); stA.push(ms);
    }
    return { fin, ddA, stA, M };
  }
  function cmpData(id, acc) {
    if (acc === undefined) acc = S.acc;
    const key = id + '|' + acc; if (S.cache[key]) return S.cache[key];
    const B = S.data.bt[id], rows = (S.data.dm[id] || []).filter(t => !acc || t[2] === acc);
    if (!B || rows.length < MIN) return null;
    const bt = rs(B.p), dm = rs(rows.map(t => t[1])), N = dm.n, sm = simulate(bt.R, N, false);
    const pct = sm.fin.filter(v => v <= dm.netR).length / SIMS, v = pct < 0.05 ? 'lo' : pct > 0.95 ? 'hi' : 'ok';
    const da = rows[0][0].slice(0, 10), db = rows[rows.length - 1][0].slice(0, 10), mb = monthsOf(B.a, B.b), md = monthsOf(da, db);
    const se = Math.sqrt(bt.wr * (1 - bt.wr) / N), z = se > 0 ? (dm.wr - bt.wr) / se : 0;
    const ddE = medn(sm.ddA), stE = medn(sm.stA);
    const sims = [smf(bt.n / mb, dm.n / md), smf(bt.wr, dm.wr), smf(bt.pf, dm.pf), smf(bt.payout, dm.payout), smf(bt.expR, dm.expR), smf(ddE, dm.ddR), smf(stE, dm.maxLose)];
    const cov = sims.reduce((s, x) => s + x, 0) / sims.length, ratio = bt.expR > 0 ? dm.expR / bt.expR : 0;
    const lo = [], hi = [];
    return S.cache[key] = { id, bt, dm, pct, v, mb, md, z, ddE, stE, sims, cov, ratio, da, db, ba: B.a, bb: B.b, lastLo: null, band: null, fin: sm.fin };
  }
  function bandOf(c) {
    if (c.band) return c.band;
    const sm = simulate(c.bt.R, c.dm.n, true);
    return c.band = { lo: sm.M.map(a => q(a, .05)), hi: sm.M.map(a => q(a, .95)), med: sm.M.map(a => q(a, .5)) };
  }

  async function load() {
    S.error = null; S.cache = {};
    try {
      S.data = await api(API); S.loaded = true;
      const all = ids().map(i => cmpData(i)).filter(Boolean);
      const t = $(TILE[0]), s = $(TILE[1]);
      if (t) { const m = all.length ? all.reduce((a, d) => a + d.cov, 0) / all.length : null; t.textContent = m == null ? '—' : Math.round(m * 100) + '%'; t.className = 'v ' + (m == null ? '' : m >= .8 ? 'pos' : m >= .6 ? '' : 'neg'); }
      if (s) s.textContent = 'coincidencia media · ' + all.length + ' comparables';
      if (!S.sel || !all.some(d => d.id === S.sel)) S.sel = null;
    } catch (e) { S.data = null; S.error = e; S.loaded = true; }
    paint();
  }
  const ids = () => S.data ? Object.keys(S.data.bt).filter(i => (S.data.dm[i] || []).length) : [];
  const pf2 = x => f(x, 2), pc = x => f(x * 100, 1) + '%', r0 = v => f(Math.round(v) || 0, 0);
  const cvc = x => x >= .8 ? 'g' : x >= .6 ? 'y' : 'r', arw = r => r > 1.15 ? '▲' : r < 0.85 ? '▼' : '≈';
  const VT = { ok: ['Coherente', 'ok'], lo: ['Por debajo del backtest', 'lo'], hi: ['Por encima del backtest', 'hi'] };
  const idt = i => esc(i.replace(/_/g, '.'));
  const dirT = d => (DIR[d] ? DIR[d][0] + ' ' + DIR[d][1] : '');
  const metaOf = id => { const b = S.data.bt[id] || {}; return { asset: b.asset || '', tf: b.tf || '', dir: b.direction || '' }; };
  const ring = x => { const R = 40, C = 2 * Math.PI * R, col = x >= .8 ? '#2ee6a0' : x >= .6 ? '#e6b84a' : '#ff5d78'; return `<svg width="104" height="104" viewBox="0 0 104 104"><circle cx="52" cy="52" r="${R}" fill="none" stroke="rgba(120,170,230,.15)" stroke-width="9"/><circle cx="52" cy="52" r="${R}" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(C * x).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 52 52)" style="filter:drop-shadow(0 0 7px ${col}aa)"/><text x="52" y="59" text-anchor="middle" fill="#fff" font-size="23" font-weight="700" font-family="IBM Plex Mono,monospace">${Math.round(x * 100)}%</text></svg>`; };

  function envChart(el, c) {
    const b = bandOf(c), W = 760, H = 300, L = 52, R_ = 14, Tp = 14, Bt = 26, N = c.dm.n;
    const all = [...b.lo, ...b.hi, ...c.dm.curve]; let mn = Math.min(...all), mx = Math.max(...all);
    const st = nice((mx - mn) / 5), lo = Math.floor(mn / st) * st, hi = Math.ceil(mx / st) * st;
    const X = i => L + i / N * (W - L - R_), Y = v => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - Bt); let g = '';
    for (let v = lo; v <= hi + st * 1e-6; v += st) g += `<line x1="${L}" x2="${W - R_}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${Math.abs(v) < 1e-9 ? 'rgba(160,190,230,.35)' : 'rgba(120,170,230,.10)'}"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" fill="#6c7d95" font-size="11" font-family="IBM Plex Mono,monospace">${f(v)}R</text>`;
    [0, .25, .5, .75, 1].forEach(t => { const i = Math.round(t * N); g += `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#6c7d95" font-size="10.5" font-family="IBM Plex Mono,monospace">${i}</text>`; });
    const P = a => a.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
    el.setAttribute('viewBox', `0 0 ${W} ${H}`);
    el.innerHTML = g + `<polygon points="${P(b.hi)} ${b.lo.map((v, i) => [X(i), Y(v)]).reverse().map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="rgba(24,180,255,.14)" stroke="rgba(24,180,255,.35)" stroke-width="1"/>
    <polyline points="${P(b.med)}" fill="none" stroke="rgba(120,200,255,.6)" stroke-width="1.5" stroke-dasharray="5 4"/>
    <polyline points="${P(c.dm.curve)}" fill="none" stroke="#e6b84a" stroke-width="2.6" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(230,184,74,.8))"/>
    <g font-size="11" font-family="Outfit,sans-serif"><rect x="${L + 10}" y="${Tp + 6}" width="12" height="8" fill="rgba(24,180,255,.3)"/><text x="${L + 27}" y="${Tp + 14}" fill="#8b9bb2">Banda del backtest (90% central)</text><line x1="${L + 10}" x2="${L + 22}" y1="${Tp + 27}" y2="${Tp + 27}" stroke="#e6b84a" stroke-width="2.6"/><text x="${L + 27}" y="${Tp + 31}" fill="#8b9bb2">Demo real</text></g>`;
    if (window.eqHover) eqHover(el, { W, H, L, R: R_, Tp, Bt, n: c.dm.curve.length, X, Yv: Y, series: [{ n: 'Demo real', c: '#e6b84a', v: c.dm.curve }, { n: 'Mediana backtest', c: '#78c8ff', v: b.med }], fmt: v => (v >= 0 ? '+' : '−') + f(Math.abs(v), 2) + 'R', unit: 'Trade' });
  }

  function paint() {
    const el = $('#cmain' + SF); if (!el) return;
    if (!S.loaded) { el.innerHTML = `<div class="empty"><h3>SQX vs Demo ${PN}</h3>Calculando…</div>`; return; }
    if (S.error) {
      const nd = S.error.code === 'NO_DEMO' || S.error.code === 'NO_ROOT';
      el.innerHTML = `<div class="empty"><h3>${nd ? 'Faltan carpetas para comparar' : 'No puedo comparar'}</h3>${nd ? `Para comparar SQX con el demo necesito la carpeta de <b>CSV de SQX ${PN}</b> y la de <b>Demo Real ${PN}</b>. Se eligen en ⚙ Configuración.` : esc(S.error.message)}<br><br><button class="btn p" id="cCfg${SF}">⚙ Configuración</button> <button class="btn" id="cRt${SF}">↻ Reintentar</button></div>`;
      $('#cCfg' + SF).onclick = () => openConfig(); $('#cRt' + SF).onclick = load; return;
    }
    const all = ids().map(i => cmpData(i)).filter(Boolean), skipped = ids().length - all.length;
    if (!all.length) { el.innerHTML = `<div class="empty"><h3>Nada que comparar todavía</h3>Hace falta que una estrategia esté en la Librería ${PN} <b>y</b> tenga al menos ${MIN} trades en tus cuentas de Demo Real ${PN}. Se emparejan por el número de estrategia (por ejemplo 3.6.503).${skipped ? `<br><br>Estrategias con muy pocos trades en el demo: ${skipped}.` : ''}<br><br><button class="btn" id="cRt${SF}">↻ Volver a mirar</button></div>`; $('#cRt' + SF).onclick = load; return; }
    if (!S.sel || !all.some(d => d.id === S.sel)) S.sel = [...all].sort((a, b) => a.pct - b.pct)[0].id;
    const cnt = v => all.filter(d => d.v === v).length, srt = [...all].sort((ORD.find(o => o[0] === S.ord) || ORD[0])[2]), meanCov = all.reduce((s, d) => s + d.cov, 0) / all.length;
    const c = cmpData(S.sel), vt = VT[c.v];
    const dfx = (a, b, k) => k === 'pts' ? (b - a >= 0 ? '+' : '−') + f(Math.abs(b - a) * 100, 1) + ' pts' : (b - a >= 0 ? '+' : '−') + f(Math.abs(b - a), 2);
    const S_ = c.sims, rowsM = [['Trades', f(c.bt.n), f(c.dm.n), '', null], ['Trades / mes', f(c.bt.n / c.mb, 1), f(c.dm.n / c.md, 1), dfx(c.bt.n / c.mb, c.dm.n / c.md), S_[0]], ['Win rate', pc(c.bt.wr), pc(c.dm.wr), dfx(c.bt.wr, c.dm.wr, 'pts'), S_[1]], ['Profit factor', pf2(c.bt.pf), pf2(c.dm.pf), dfx(c.bt.pf, c.dm.pf), S_[2]], ['Payout (ganancia media / pérdida media)', pf2(c.bt.payout), pf2(c.dm.payout), dfx(c.bt.payout, c.dm.payout), S_[3]], ['Expectancy (R por trade)', pf2(c.bt.expR), pf2(c.dm.expR), dfx(c.bt.expR, c.dm.expR), S_[4]], [`Max drawdown (R) · esperado con ${c.dm.n} trades`, f(c.ddE, 1), f(c.dm.ddR, 1), dfx(c.ddE, c.dm.ddR), S_[5]], [`Racha perdedora máx. · esperada con ${c.dm.n} trades`, c.stE, c.dm.maxLose, (c.dm.maxLose - c.stE >= 0 ? '+' : '−') + Math.abs(c.dm.maxLose - c.stE), S_[6]]];
    const accSel = S.data.accounts.length > 1 ? `<span class="pill">Cuenta <select id="cAcc${SF}" class="in" style="width:auto;padding:2px 8px;margin-left:6px"><option value="">Todas</option>${S.data.accounts.map(a => `<option ${a === S.acc ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></span>` : '';
    el.innerHTML = `
    <div class="hd"><div><div class="title">SQX vs Demo ${PN}</div><div class="subrow"><span class="pill">Se emparejan por nº de estrategia</span><span class="pill b">${all.length} comparables</span><span class="pill">Resultados en R: se anula la diferencia de lote</span>${accSel}</div></div><div class="btns"><button class="btn" id="cRf${SF}">↻ Actualizar</button></div></div>
    <div class="cards" style="grid-template-columns:repeat(5,1fr)"><div class="card"><div class="k">Comparables</div><div class="v">${all.length}</div></div><div class="card"><div class="k">Coherentes con el backtest</div><div class="v pos">${cnt('ok')}</div></div><div class="card"><div class="k">Por debajo del backtest</div><div class="v neg">${cnt('lo')}</div></div><div class="card"><div class="k">Por encima del backtest</div><div class="v" style="color:#4aa8ff">${cnt('hi')}</div></div><div class="card"><div class="k">Coincidencia media</div><div class="v"><span class="cv ${cvc(meanCov)}" style="font-size:18px">${Math.round(meanCov * 100)}%</span></div></div></div>
    <div class="box"><h4 style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span>Resumen de coherencia · ordenado por ${esc((ORD.find(o => o[0] === S.ord) || ORD[0])[1].toLowerCase())}</span><span style="font-weight:400;font-size:12px;color:var(--dim)">Ordenar por <select id="cOrd${SF}" class="in" style="width:auto;padding:4px 10px;margin-left:6px">${ORD.map(o => `<option value="${o[0]}" ${o[0] === S.ord ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></span></h4><div style="overflow-x:auto"><table class="mt" id="cmpt${SF}"><tr><th>Estrategia</th><th style="text-align:left">Activo</th><th style="text-align:left">TF</th><th style="text-align:left">Dirección</th><th>Trades demo</th><th>Win % backtest</th><th>Win % demo</th><th>PF backtest</th><th>PF demo</th><th>Exp. R backtest</th><th>Exp. R demo</th><th>Demo (R)</th><th>Percentil</th><th>Coincidencia</th><th style="text-align:left">Veredicto</th></tr>
    ${srt.map(d => `<tr class="clk ${d.id === S.sel ? 'selr' : ''}" data-id="${d.id}" style="cursor:pointer"><td>${idt(d.id)}</td><td style="text-align:left">${esc(metaOf(d.id).asset) || '—'}</td><td style="text-align:left">${esc(metaOf(d.id).tf) || '—'}</td><td style="text-align:left;white-space:nowrap">${dirT(metaOf(d.id).dir) || '—'}</td><td>${d.dm.n}${d.dm.n < 60 ? ' <span title="Pocos trades: la comparación es poco fiable" style="color:var(--gold)">⚠</span>' : ''}</td><td>${pc(d.bt.wr)}</td><td style="color:${Math.abs(d.z) > 2 ? 'var(--gold)' : 'var(--text)'}">${pc(d.dm.wr)}</td><td>${pf2(d.bt.pf)}</td><td>${pf2(d.dm.pf)}</td><td>${pf2(d.bt.expR)}</td><td>${pf2(d.dm.expR)}</td><td class="${d.dm.netR >= 0 ? 'pos' : 'neg'}">${(d.dm.netR >= 0 ? '+' : '') + f(d.dm.netR, 1)}</td><td>${f(d.pct * 100, 0)}</td><td><span class="cv ${cvc(d.cov)}">${Math.round(d.cov * 100)}%</span> <span title="${arw(d.ratio) === '▲' ? 'El demo rinde más por trade que el backtest' : arw(d.ratio) === '▼' ? 'El demo rinde menos por trade que el backtest' : 'Rendimiento por trade similar'}" style="color:${arw(d.ratio) === '▲' ? '#4aa8ff' : arw(d.ratio) === '▼' ? 'var(--red)' : 'var(--dimmer)'};font-size:11px">${arw(d.ratio)}</span></td><td style="text-align:left"><span class="vd ${VT[d.v][1]}">${VT[d.v][0]}</span></td></tr>`).join('')}</table></div>
    <div class="note" style="margin-top:12px"><b>Coincidencia</b>: cuánto se parece el demo al backtest (media de 7 métricas con el mismo peso; 100% = idéntico). ▲ ▼ indican si el demo rinde más o menos por trade. Un demo mucho mejor también baja la coincidencia. <b>Percentil</b>: en cuántas de 1.500 simulaciones del backtest (con tantos trades como el demo) el resultado fue peor o igual que el del demo. Por debajo de 5 o por encima de 95 es una desviación poco habitual.${skipped ? ` Sin comparar por tener menos de ${MIN} trades en el demo: ${skipped}.` : ''}</div></div>
    <div class="box"><h4 style="display:flex;justify-content:space-between;align-items:center"><span>Detalle · ${idt(c.id)}</span><span class="vd ${vt[1]}">${vt[0]}</span></h4>
    <div class="subrow" style="margin:-4px 0 16px"><span class="pill b">${esc(metaOf(c.id).asset) || 'sin activo'} · ${esc(metaOf(c.id).tf) || 'sin timeframe'}</span><span class="pill ${metaOf(c.id).dir === 'long' ? 'g' : ''}">${dirT(metaOf(c.id).dir) || 'sin dirección'}</span><span class="pill">Backtest ${dm(c.ba)} → ${dm(c.bb)}</span><span class="pill">Demo ${dm(c.da)} → ${dm(c.db)}</span><span class="pill b" id="cSee${SF}" style="cursor:pointer">Ver ficha en la Librería ${PN} →</span><span class="pill b" id="cDem${SF}" style="cursor:pointer">Ver en Demo Real ${PN} →</span></div>
    <div style="display:flex;align-items:center;gap:22px;background:rgba(14,26,46,.6);border:1px solid var(--line);border-radius:12px;padding:14px 20px;margin-bottom:18px">${ring(c.cov)}<div><div style="font-family:var(--wide);font-size:9px;letter-spacing:.2em;color:var(--dim);margin-bottom:6px">COINCIDENCIA GENERAL</div><div style="font-size:15px;font-weight:600">El demo se parece un <span class="cv ${cvc(c.cov)}">${Math.round(c.cov * 100)}%</span> al backtest</div><div class="note" style="margin-top:6px">Media de la coincidencia de las 7 métricas de la tabla. ${arw(c.ratio) === '▲' ? 'El demo rinde más por trade que el backtest (' : arw(c.ratio) === '▼' ? 'El demo rinde menos por trade que el backtest (' : 'Rendimiento por trade similar ('}${f(c.ratio * 100, 0)}% de la expectancy).</div></div></div>
    <div class="grid2" style="grid-template-columns:1.35fr 1fr"><div><svg class="ch" id="cch${SF}"></svg><div class="note">Eje horizontal: nº de trade. R = pérdida media de cada serie. La banda es el 90% central de 1.500 simulaciones del backtest con ${c.dm.n} trades (supone trades independientes, así que no recoge rachas de mercado).</div></div>
    <div><table class="mt"><tr><th>Métrica</th><th>Backtest</th><th>Demo</th><th>Dif.</th><th>Coincid.</th></tr>${rowsM.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td style="color:#fff">${r[2]}</td><td style="color:var(--dim)">${r[3]}</td><td>${r[4] == null ? '' : `<span class="cv ${cvc(r[4])}">${Math.round(r[4] * 100)}%</span>`}</td></tr>`).join('')}</table>
    <div class="note" style="margin-top:12px">Win rate del demo a ${f(Math.abs(c.z), 1)} desviaciones del backtest (con ${c.dm.n} trades, hasta ±2 es normal).</div></div></div></div>`;
    envChart($('#cch' + SF), c);
    $$('#cmpt' + SF + ' tr.clk').forEach(r => r.onclick = () => { S.sel = r.dataset.id; paint(); });
    $('#cSee' + SF).onclick = () => window.goFicha && window.goFicha(P, c.id);
    $('#cDem' + SF).onclick = () => { const d = P === 'mt5' ? window.demo5 : window.demo4; if (d && d.openEA) d.openEA(c.id, S.acc); };
    $('#cRf' + SF).onclick = load;
    $('#cOrd' + SF).onchange = e => { S.ord = e.target.value; try { localStorage.setItem('fgxCmpOrd' + SF, S.ord); } catch (x) { /* ok */ } paint(); };
    if ($('#cAcc' + SF)) $('#cAcc' + SF).onchange = e => { S.acc = e.target.value; S.sel = null; paint(); };
  }
  // para el constructor automático: coincidencia con el backtest de una estrategia (null si no es comparable)
  const info = (id, acc) => { if (!S.data) return null; const c = cmpData(id, acc); return c ? { cov: c.cov, ratio: c.ratio, n: c.dm.n, v: c.v } : null; };
  return { boot: () => setTimeout(load, 900), enter: () => { if (!S.loaded) paint(); load(); }, state: S, info, ensure: async () => { if (!S.loaded || !S.data) await load(); } };
}
window.cmp4 = createCompare('mt4'); window.cmp5 = createCompare('mt5');
