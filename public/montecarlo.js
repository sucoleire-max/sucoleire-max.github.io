// public/montecarlo.js — Pruebas de Monte Carlo de robustez para portafolios y estrategias (MT4 / MT5).
// Trabaja sobre la lista de operaciones (Demo real o Backtest SQX), sin repetir backtests:
//  · Orden de trades  — baraja el orden (el neto no cambia, el drawdown sí).
//  · Saltar trades    — omite al azar un % de operaciones (fallos de plataforma/conexión).
//  · Bloques          — remuestrea bloques consecutivos de trades (conserva rachas / regímenes).
//  · Degradar ejecución — empeora al azar el resultado de un % de trades (slippage/spread variable, aproximado en $).
// Niveles de confianza como en SQX: «Beneficio con 95%» = valor que solo el 5% de las simulaciones empeora.
(function () {
  const A = () => window.portAPI;
  const K = 60; // puntos de la curva para el abanico
  const M = { p: 'mt4', obj: 'port', src: 'demo', acc: '', pid: '', sid: '', cap: 100000, risk: 200, sims: 1000,
    tests: { order: true, skip: true, block: true, degrade: true }, skipP: 10, blockN: 5, degP: 30, degMax: 10,
    limDD: 10, minProf: 90, maxRuin: 5, conf: 95, res: null, tab: 'order', rank: null, rk: {}, t: null };
  try {
    const s = JSON.parse(localStorage.getItem('fgxMc') || '{}');
    ['cap', 'sims', 'skipP', 'blockN', 'degP', 'degMax', 'limDD', 'minProf', 'maxRuin', 'conf', 'src', 'obj'].forEach(k => { if (s[k] !== undefined) M[k] = s[k]; });
    if (s.tests) Object.assign(M.tests, s.tests);
  } catch (e) { /* sin almacenamiento */ }
  const save = () => { try { localStorage.setItem('fgxMc', JSON.stringify({ cap: M.cap, sims: M.sims, skipP: M.skipP, blockN: M.blockN, degP: M.degP, degMax: M.degMax, limDD: M.limDD, minProf: M.minProf, maxRuin: M.maxRuin, conf: M.conf, src: M.src, obj: M.obj, tests: M.tests })); } catch (e) { /* ok */ } };
  const mulb = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const num = v => Number(String(v).replace(',', '.').replace(/[^\d.]/g, ''));
  const PN = () => M.p.toUpperCase();
  const TESTS = [
    ['order', '🔀 Orden de trades', 'Baraja el orden de las operaciones'],
    ['skip', '⏭ Saltar trades', 'Omite al azar un % de operaciones'],
    ['block', '🧱 Bloques', 'Remuestrea bloques consecutivos de trades'],
    ['degrade', '📉 Degradar ejecución', 'Empeora al azar un % de operaciones (slippage / spread)']
  ];
  const tname = k => (TESTS.find(t => t[0] === k) || [0, k])[1];
  const LV = { g: ['🟢 ROBUSTA', 'var(--green)'], y: ['🟡 JUSTA', 'var(--gold)'], r: ['🔴 FRÁGIL', 'var(--red)'] };

  /* ---------- operaciones ---------- */
  const scaleBy = (t, risk) => { const l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((s, x) => s + x[1], 0) / l.length : 0, m = aL > 0 && risk > 0 ? risk / aL : 1; return t.map(x => [x[0], x[1] * m]); };
  const sortT = a => a.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  function stratTrades(id, risk) { return sortT(scaleBy(A().trades(M.p, id, M.src, M.acc), risk)); }
  const riskOf = (p, id) => { const o = M.rk[p.id] && M.rk[p.id][id]; return o > 0 ? o : (p.risk && p.risk[id] > 0 ? p.risk[id] : A().riskDefault(M.p, id)); };
  function portTrades(p) {
    const out = [];
    p.ids.forEach(id => { scaleBy(A().trades(M.p, id, M.src, M.acc), riskOf(p, id)).forEach(x => out.push(x)); });
    return sortT(out);
  }
  const curP = () => A().ports(M.p).find(x => x.id === M.pid);
  function current() {
    if (M.obj === 'port') { const p = curP(); return p ? { label: p.name, tr: portTrades(p), extra: p.ids.length + ' estrategias' } : null; }
    if (!M.sid) return null;
    return { label: M.sid, tr: stratTrades(M.sid, M.risk), extra: 'riesgo $' + f(M.risk) + ' por trade' };
  }

  /* ---------- motor de simulación ---------- */
  const ONE = [1]; let DSZ = null; // nº de trades de cada día (para el peor día); null = cada trade cuenta como un día
  const daySizes = tr => { const o = []; let last = null; tr.forEach(x => { const d = String(x[0]).slice(0, 10); if (d === last) o[o.length - 1]++; else { o.push(1); last = d; } }); return o; };
  function pass(buf, m, cv, base) { // estadísticas de una secuencia; rellena la curva muestreada
    let eq = 0, pk = 0, dd = 0, gw = 0, gl = 0, wn = 0, cur = 0, mx = 0, j = 0, wd = 0, ds = 0, dc = 0, di = 0; const sz = DSZ || ONE, ns = sz.length;
    if (cv) cv[base] = 0;
    for (let i = 0; i < m; i++) {
      const v = buf[i]; eq += v; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq;
      if (v > 0) { gw += v; wn++; cur = 0; } else if (v < 0) { gl -= v; cur++; if (cur > mx) mx = cur; }
      ds += v; if (++dc >= sz[di]) { if (ds < wd) wd = ds; ds = 0; dc = 0; if (++di >= ns) di = 0; }
      if (cv) while (j < K && Math.floor((j + 1) * m / K) <= i + 1) { j++; cv[base + j] = eq; }
    }
    if (dc > 0 && ds < wd) wd = ds;
    if (cv) while (j < K) { j++; cv[base + j] = eq; }
    return { net: eq, dd, pf: gl > 0 ? Math.min(99, gw / gl) : (gw > 0 ? 99 : 0), wr: m ? 100 * wn / m : 0, st: mx, wd: -wd };
  }
  function runTest(kind, pnl, N, seed) {
    const n = pnl.length, rnd = mulb(seed), buf = new Float64Array(n), cv = new Float32Array(N * (K + 1));
    const R = { wd: new Float64Array(N), net: new Float64Array(N), dd: new Float64Array(N), pf: new Float64Array(N), wr: new Float64Array(N), st: new Float64Array(N) };
    let aL = 0, nl = 0; pnl.forEach(v => { if (v < 0) { aL -= v; nl++; } }); aL = nl ? aL / nl : 0;
    const B = Math.max(2, Math.min(50, M.blockN | 0)), nb = Math.ceil(n / B);
    for (let s = 0; s < N; s++) {
      let m = n;
      if (kind === 'order') { buf.set(pnl); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = buf[i]; buf[i] = buf[j]; buf[j] = t; } }
      else if (kind === 'skip') { m = 0; const p = M.skipP / 100; for (let i = 0; i < n; i++) if (rnd() >= p) buf[m++] = pnl[i]; }
      else if (kind === 'block') { m = 0; while (m < n) { const st = Math.floor(rnd() * nb) * B; for (let i = st; i < st + B && i < n && m < n; i++) buf[m++] = pnl[i]; } }
      else { const p = M.degP / 100, mx = M.degMax / 100 * aL; for (let i = 0; i < n; i++) { let v = pnl[i]; if (rnd() < p) v -= rnd() * mx; buf[i] = v; } }
      const r = pass(buf, m, cv, s * (K + 1));
      R.net[s] = r.net; R.wd[s] = r.wd; R.dd[s] = r.dd; R.pf[s] = r.pf; R.wr[s] = r.wr; R.st[s] = r.st;
    }
    return { R, cv };
  }
  const pctl = (sorted, q) => { const n = sorted.length; if (!n) return 0; const x = (n - 1) * q / 100, a = Math.floor(x), b = Math.min(n - 1, a + 1); return sorted[a] + (sorted[b] - sorted[a]) * (x - a); };
  const METRICS = [
    ['net', 'Beneficio neto', 1, v => money(v)],
    ['dd', 'Max drawdown ($)', -1, v => money(v)],
    ['ddp', 'Max drawdown (% capital)', -1, v => f(v, 2) + '%'],
    ['wd', 'Peor día ($)', -1, v => money(v)],
    ['wdp', 'Peor día (% capital)', -1, v => f(v, 2) + '%'],
    ['rd', 'Ret / DD', 1, v => f(v, 2)],
    ['pf', 'Profit factor', 1, v => f(v, 2)],
    ['wr', 'Win rate', 1, v => f(v, 1) + '%'],
    ['st', 'Racha perdedora máx. (trades)', -1, v => f(v, 0)]
  ];
  function summarize(kind, run, orig, N) {
    const cap = M.cap, lim = M.limDD / 100 * cap, R = run.R;
    const arr = { wd: R.wd, wdp: Float64Array.from(R.wd, v => 100 * v / cap), net: R.net, dd: R.dd, pf: R.pf, wr: R.wr, st: R.st, ddp: Float64Array.from(R.dd, v => 100 * v / cap), rd: Float64Array.from(R.net, (v, i) => R.dd[i] > 0 ? Math.max(-999, Math.min(999, v / R.dd[i])) : (v > 0 ? 999 : 0)) };
    const o = { wd: orig.wd, wdp: 100 * orig.wd / cap, net: orig.net, dd: orig.dd, pf: orig.pf, wr: orig.wr, st: orig.st, ddp: 100 * orig.dd / cap, rd: orig.dd > 0 ? orig.net / orig.dd : (orig.net > 0 ? 999 : 0) };
    const S = {}; METRICS.forEach(([k, , dir]) => { const s = Float64Array.from(arr[k]).sort(); S[k] = { s, o: o[k], dir, med: pctl(s, 50), worst: dir > 0 ? s[0] : s[s.length - 1], at: c => pctl(s, dir > 0 ? 100 - c : c) }; });
    let prof = 0, ruin = 0, ddBetter = 0; for (let i = 0; i < N; i++) { if (R.net[i] > 0) prof++; if (R.dd[i] > lim) ruin++; if (R.dd[i] >= orig.dd) ddBetter++; }
    // abanico de equity
    const fan = { p5: [], p25: [], p50: [], p75: [], p95: [] };
    for (let j = 0; j <= K; j++) { const c = new Float32Array(N); for (let s = 0; s < N; s++) c[s] = run.cv[s * (K + 1) + j]; c.sort(); fan.p5.push(pctl(c, 5)); fan.p25.push(pctl(c, 25)); fan.p50.push(pctl(c, 50)); fan.p75.push(pctl(c, 75)); fan.p95.push(pctl(c, 95)); }
    return { kind, S, N, profPct: 100 * prof / N, ruinPct: 100 * ruin / N, ddBetter: 100 * ddBetter / N, ddRaw: R.dd, fan, lim };
  }
  function verdict(sm) {
    const c = M.conf, crit = [
      { ok: sm.profPct >= M.minProf, t: `Simulaciones rentables: ${f(sm.profPct, 1)}% (mín. ${M.minProf}%)` },
      { ok: sm.S.net.at(c) > 0, t: `Beneficio con ${c}% de confianza: ${money(sm.S.net.at(c))} (debe ser > 0)` },
      { ok: sm.S.dd.at(c) <= sm.lim, t: `Drawdown con ${c}%: ${money(sm.S.dd.at(c))} (límite ${money(sm.lim)})` },
      { ok: sm.ruinPct <= M.maxRuin, t: `Prob. de tocar el límite: ${f(sm.ruinPct, 1)}% (máx. ${M.maxRuin}%)` }
    ], n = crit.filter(x => x.ok).length;
    return { crit, lvl: n === 4 ? 'g' : n === 3 ? 'y' : 'r', n };
  }
  const worstLvl = ls => (ls.includes('r') ? 'r' : ls.includes('y') ? 'y' : 'g');
  function runAll(pnl, N) {
    const orig = pass(Float64Array.from(pnl), pnl.length, null, 0), out = [];
    TESTS.forEach(([k], i) => { if (!M.tests[k]) return; const sm = summarize(k, runTest(k, pnl, N, 101 + i * 7), orig, N); sm.v = verdict(sm); out.push(sm); });
    return { orig, tests: out, lvl: worstLvl(out.map(t => t.v.lvl)) };
  }

  /* ---------- gráficos ---------- */
  function fanSvg(sm, origCurve) {
    const W = 780, H = 270, L = 70, R = 14, T = 12, Bt = 26, fan = sm.fan;
    let lo = Math.min(0, ...fan.p5, ...origCurve), hi = Math.max(...fan.p95, ...origCurve); if (hi === lo) hi = lo + 1;
    const X = j => L + (W - L - R) * j / K, Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - Bt);
    const band = (a, b) => 'M' + a.map((v, j) => X(j).toFixed(1) + ',' + Y(v).toFixed(1)).join('L') + 'L' + b.map((v, j) => [X(K - j), Y(b[K - j])]).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
    const line = a => 'M' + a.map((v, j) => X(j).toFixed(1) + ',' + Y(v).toFixed(1)).join('L');
    let g = ''; for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(120,170,230,.10)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" fill="#6c7d95" font-size="11" font-family="IBM Plex Mono,monospace">${money(Math.round(v))}</text>`; }
    const zero = lo < 0 && hi > 0 ? `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(255,255,255,.22)" stroke-dasharray="3 4"/>` : '';
    return `<svg class="ch" viewBox="0 0 ${W} ${H}">${g}${zero}<path d="${band(fan.p5, fan.p95)}" fill="rgba(24,180,255,.12)"/><path d="${band(fan.p25, fan.p75)}" fill="rgba(24,180,255,.24)"/><path d="${line(fan.p50)}" fill="none" stroke="#18b4ff" stroke-width="2"/><path d="${line(origCurve)}" fill="none" stroke="#e6b84a" stroke-width="1.8" stroke-dasharray="5 3"/><text x="${L}" y="${H - 6}" fill="#6c7d95" font-size="10.5">inicio</text><text x="${W - R}" y="${H - 6}" text-anchor="end" fill="#6c7d95" font-size="10.5">fin (sobre la duración de cada simulación)</text></svg>`;
  }
  // hover del abanico: línea vertical + valores de la mediana, las bandas y la curva original en ese punto
  function fanHover(svg, sm, oc) {
    if (!svg) return;
    const W = 780, H = 270, L = 70, R = 14, T = 12, Bt = 26, fan = sm.fan, NS = 'http://www.w3.org/2000/svg';
    let lo = Math.min(0, ...fan.p5, ...oc), hi = Math.max(...fan.p95, ...oc); if (hi === lo) hi = lo + 1;
    const X = j => L + (W - L - R) * j / K, Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - Bt);
    const g = document.createElementNS(NS, 'g'); g.setAttribute('pointer-events', 'none'); g.style.display = 'none'; svg.appendChild(g);
    const ov = document.createElementNS(NS, 'rect'); ov.setAttribute('x', L); ov.setAttribute('y', T); ov.setAttribute('width', W - L - R); ov.setAttribute('height', H - T - Bt); ov.setAttribute('fill', 'transparent'); svg.appendChild(ov); svg.style.cursor = 'crosshair';
    ov.addEventListener('mousemove', ev => {
      const r = svg.getBoundingClientRect(); if (!r.width) return;
      const px = (ev.clientX - r.left) / r.width * W, j = Math.max(0, Math.min(K, Math.round((px - L) / (W - L - R) * K))), x = X(j);
      const rows = [['Mediana', money(Math.round(fan.p50[j])), '#18b4ff'], ['P25 – P75', money(Math.round(fan.p25[j])) + ' → ' + money(Math.round(fan.p75[j])), '#6fc8ff'], ['P5 – P95', money(Math.round(fan.p5[j])) + ' → ' + money(Math.round(fan.p95[j])), '#9fd8ff'], ['Original', money(Math.round(oc[j])), '#e6b84a']];
      let h = `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${H - Bt}" stroke="#e6b84a" stroke-dasharray="4 4" stroke-width="1.3"/>`;
      [[fan.p50[j], '#18b4ff'], [oc[j], '#e6b84a']].forEach(([v, c]) => { h += `<circle cx="${x.toFixed(1)}" cy="${Y(v).toFixed(1)}" r="8" fill="${c}" fill-opacity=".2"/><circle cx="${x.toFixed(1)}" cy="${Y(v).toFixed(1)}" r="4" fill="${c}" stroke="#0b0f1c" stroke-width="1.5"/>`; });
      const wb = 240, hb = 28 + rows.length * 19 + 8, left = x > W * .55, bx = left ? x - wb - 14 : x + 14, by = T + 8;
      h += `<rect x="${bx.toFixed(1)}" y="${by}" width="${wb}" height="${hb}" rx="9" fill="#0b0f1c" fill-opacity=".96" stroke="#e6b84a" stroke-opacity=".7"/><text x="${(bx + 13).toFixed(1)}" y="${by + 19}" fill="#e6ecff" font-size="11.5" font-family="IBM Plex Mono,monospace">${j === 0 ? 'Inicio' : 'Punto ' + Math.round(100 * j / K) + '% del recorrido'}</text>`;
      rows.forEach((q, k) => { const yy = by + 40 + k * 19; h += `<circle cx="${(bx + 17).toFixed(1)}" cy="${yy - 4}" r="4" fill="${q[2]}"/><text x="${(bx + 28).toFixed(1)}" y="${yy}" fill="#8b95b5" font-size="11" font-family="IBM Plex Mono,monospace">${q[0]}</text><text x="${(bx + wb - 12).toFixed(1)}" y="${yy}" text-anchor="end" fill="#e6ecff" font-size="11.5" font-family="IBM Plex Mono,monospace">${q[1]}</text>`; });
      g.innerHTML = h; g.style.display = '';
    });
    ov.addEventListener('mouseleave', () => { g.style.display = 'none'; });
  }
  function histSvg(sm, origDD) {
    const W = 520, H = 230, L = 40, R = 12, T = 14, Bt = 34, a = sm.ddRaw, n = a.length, lim = sm.lim;
    let mx = Math.max(lim * 1.15, origDD * 1.05); for (let i = 0; i < n; i++) if (a[i] > mx) mx = a[i]; if (mx <= 0) mx = 1;
    const nb = 24, bins = new Array(nb).fill(0); for (let i = 0; i < n; i++) bins[Math.min(nb - 1, Math.floor(a[i] / mx * nb))]++;
    const top = Math.max(...bins) || 1, bw = (W - L - R) / nb, Y = v => T + (1 - v / top) * (H - T - Bt), X = v => L + (W - L - R) * v / mx;
    const bars = bins.map((v, i) => { const mid = (i + .5) * mx / nb, c = mid > lim ? '#ff5d78' : '#18b4ff'; return `<rect x="${(L + i * bw + bw * .12).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${(bw * .76).toFixed(1)}" height="${(H - Bt - Y(v)).toFixed(1)}" rx="2" fill="${c}" opacity=".8"/>`; }).join('');
    return `<svg class="ch" viewBox="0 0 ${W} ${H}"><line x1="${L}" x2="${W - R}" y1="${H - Bt}" y2="${H - Bt}" stroke="rgba(120,170,230,.2)"/>${bars}
      <line x1="${X(lim)}" x2="${X(lim)}" y1="${T}" y2="${H - Bt}" stroke="#ff5d78" stroke-dasharray="4 3"/><text x="${X(lim)}" y="${H - 18}" text-anchor="middle" fill="#ff5d78" font-size="10.5">límite ${money(lim)}</text>
      <line x1="${X(origDD)}" x2="${X(origDD)}" y1="${T}" y2="${H - Bt}" stroke="#e6b84a" stroke-dasharray="4 3"/><text x="${X(origDD)}" y="${H - 4}" text-anchor="middle" fill="#e6b84a" font-size="10.5">original ${money(origDD)}</text>
      <text x="${L}" y="${H - 4}" fill="#6c7d95" font-size="10.5">$0</text><text x="${W - R}" y="${H - 4}" text-anchor="end" fill="#6c7d95" font-size="10.5">${money(Math.round(mx))}</text></svg>`;
  }

  /* ---------- pantalla ---------- */
  function shell() {
    const L = A().ports(M.p), accs = A().accounts(M.p), ss = A().strats(M.p, M.src, M.acc);
    if (!L.find(x => x.id === M.pid)) M.pid = L.length ? L[0].id : '';
    if (!ss.find(x => x.id === M.sid)) M.sid = ss.length ? ss[0].id : '';
    const ck = (k, lab, ex) => `<label class="mcck"><input type="checkbox" data-t="${k}" ${M.tests[k] ? 'checked' : ''}><span><b>${lab}</b>${ex || ''}</span></label>`;
    const nin = (id, v, w) => `<input class="in mcn" id="${id}" value="${v}" style="width:${w || 58}px">`;
    $('#mcmain').innerHTML = `
      <div class="seg" id="mPlat"><div data-p="mt4" class="${M.p === 'mt4' ? 'on' : ''}">MT4</div><div data-p="mt5" class="${M.p === 'mt5' ? 'on' : ''}">MT5</div></div>
      <div class="sec">🎲 Prueba de Monte Carlo · ${PN()}</div>
      <div class="lead">Elige un portafolio o una estrategia y la app lanza miles de simulaciones sobre sus operaciones para ver si el resultado aguanta cuando cambian el orden, se pierden trades o la ejecución empeora. Al final te da un semáforo de robustez con los criterios que tú fijes.</div>
      <div class="f2">
        <div class="box"><h4>🎯 Qué probar</h4>
          <div class="seg" id="mObj" style="margin:0 0 12px"><div data-o="port" class="${M.obj === 'port' ? 'on' : ''}">💼 Portafolio</div><div data-o="strat" class="${M.obj === 'strat' ? 'on' : ''}">⚙ Estrategia</div></div>
          ${M.obj === 'port'
    ? `<select class="in" id="mSel">${L.length ? L.map(x => `<option value="${esc(x.id)}" ${x.id === M.pid ? 'selected' : ''}>${esc(x.name)} (${x.ids.length} estrategias${x.saved ? '' : ' · sin guardar'})</option>`).join('') : '<option value="">— No hay portafolios en ' + PN() + ' —</option>'}</select>`
    : `<select class="in" id="mSel">${ss.length ? ss.map(x => `<option value="${esc(x.id)}" ${x.id === M.sid ? 'selected' : ''}>${esc(x.id)}${x.asset ? ' · ' + esc(x.asset) : ''}${x.tf ? ' ' + esc(x.tf) : ''} · ${x.n} trades</option>`).join('') : '<option value="">— Sin estrategias con datos —</option>'}</select>
       <label class="fl" style="margin-top:10px">⚖ Riesgo por trade ($)</label><input class="in" id="mRisk" value="${M.risk}" style="width:110px">`}
          <div class="dfilter" style="margin:12px 0 0;gap:10px"><span class="seg" id="mSrc" style="margin:0"><div data-s="demo" class="${M.src === 'demo' ? 'on' : ''}">Demo real</div><div data-s="bt" class="${M.src === 'bt' ? 'on' : ''}">Backtest SQX</div></span>
            <span style="${M.src === 'demo' ? '' : 'display:none'}">Cuenta: <select id="mAcc" class="in" style="width:auto;padding:5px 8px"><option value="">Todas</option>${accs.map(a => `<option ${a === M.acc ? 'selected' : ''} value="${esc(a)}">${esc(a)}</option>`).join('')}</select></span></div>
          <label class="fl" style="margin-top:12px">Capital de la cuenta ($)</label><input class="in" id="mCap" value="${M.cap}" style="width:130px">
          <div class="hint" id="mInfo" style="margin-top:8px;font-size:12px"></div></div>
        <div class="box"><h4>🧪 Pruebas y simulaciones</h4>
          ${ck('order', '🔀 Orden de trades', '<small>baraja el orden de las operaciones</small>')}
          ${ck('skip', '⏭ Saltar trades', `<small>omite el ${nin('mSkip', M.skipP, 46)} % de las operaciones al azar</small>`)}
          ${ck('block', '🧱 Bloques', `<small>bloques de ${nin('mBlk', M.blockN, 46)} trades seguidos (2–50)</small>`)}
          ${ck('degrade', '📉 Degradar ejecución', `<small>empeora el ${nin('mDgP', M.degP, 46)} % de trades hasta un ${nin('mDgM', M.degMax, 46)} % de la pérdida media</small>`)}
          <label class="fl" style="margin-top:12px">🎲 Simulaciones por prueba: <b class="blue" id="mSv">${f(M.sims)}</b></label><input type="range" min="100" max="5000" step="100" value="${M.sims}" id="mS"><div class="hint">SQX recomienda 100 como mínimo y 500 o más para estadísticas fiables. Semilla fija: mismos datos, mismo resultado.</div></div>
      </div>
      ${M.obj === 'port' ? '<div class="box" id="mRiskBox"><h4>⚖ Riesgo por trade de cada estrategia ($)</h4><div class="hint" style="margin:-6px 0 12px;font-size:12px">Parte del riesgo que ya trae el portafolio. Cámbialo estrategia a estrategia para ver cómo afecta al Monte Carlo; si ya hay resultado, se recalcula solo al cambiar. No modifica el portafolio guardado.</div><div id="mRisk2"></div></div>' : ''}
      <div class="box"><h4>🚦 Criterios de robustez (semáforo)</h4>
        <div class="mccrit">
          <label>Límite de drawdown (% del capital) ${nin('mLim', M.limDD, 54)}</label>
          <label>Confianza ${'<select id="mConf" class="in" style="width:auto;padding:5px 8px">' + [80, 90, 95, 99].map(c => `<option ${c === M.conf ? 'selected' : ''}>${c}</option>`).join('') + '</select>'} %</label>
          <label>Mín. simulaciones rentables ${nin('mMinP', M.minProf, 54)} %</label>
          <label>Máx. prob. de tocar el límite ${nin('mMaxR', M.maxRuin, 54)} %</label></div>
        <div class="hint" style="margin-top:10px;line-height:1.6">Una prueba sale 🟢 si cumple los 4 criterios: (1) suficientes simulaciones rentables, (2) beneficio &gt; 0 con la confianza elegida, (3) drawdown con esa confianza dentro del límite, (4) probabilidad de tocar el límite por debajo del máximo. 3 de 4 es 🟡 y menos es 🔴.</div></div>
      <button class="bigbtn" id="mGo">🎲 LANZAR MONTE CARLO</button>
      ${M.obj === 'strat' ? '<div style="text-align:center;margin-top:10px"><button class="btn" id="mAll">📋 Pasar TODAS las estrategias y hacer ranking</button></div>' : ''}
      <div id="mRes" style="margin-top:26px"></div>`;
    const reset = () => { M.res = null; M.rank = null; renderInfo(); renderRes(); };
    $$('#mPlat div').forEach(d => d.onclick = async () => { M.p = d.dataset.p; M.pid = ''; M.sid = ''; M.acc = ''; reset(); await enter(); });
    $$('#mObj div').forEach(d => d.onclick = () => { M.obj = d.dataset.o; save(); M.res = null; M.rank = null; shell(); });
    $$('#mSrc div').forEach(d => d.onclick = () => { M.src = d.dataset.s; save(); M.res = null; M.rank = null; shell(); });
    const ma = $('#mAcc'); if (ma) ma.onchange = () => { M.acc = ma.value; M.res = null; M.rank = null; shell(); };
    $('#mSel').onchange = e => { if (M.obj === 'port') { M.pid = e.target.value; renderRisk2(); } else M.sid = e.target.value; reset(); };
    const mr = $('#mRisk'); if (mr) mr.onchange = e => { const v = num(e.target.value); if (v > 0) M.risk = v; e.target.value = M.risk; reset(); };
    $('#mCap').onchange = e => { const v = num(e.target.value); if (v > 0) M.cap = v; e.target.value = M.cap; save(); reset(); };
    $$('input[data-t]').forEach(i => i.onchange = () => { M.tests[i.dataset.t] = i.checked; save(); M.res = null; M.rank = null; renderRes(); });
    const bind = (id, k, lo, hi) => { const el = $(id); el.onchange = () => { let v = num(el.value); if (!(v >= lo)) v = M[k]; M[k] = Math.min(hi, v); el.value = M[k]; save(); M.res = null; M.rank = null; renderRes(); }; };
    bind('#mSkip', 'skipP', 1, 90); bind('#mBlk', 'blockN', 2, 50); bind('#mDgP', 'degP', 1, 100); bind('#mDgM', 'degMax', 1, 200);
    bind('#mLim', 'limDD', 0.5, 100); bind('#mMinP', 'minProf', 1, 100); bind('#mMaxR', 'maxRuin', 0, 100);
    $('#mConf').onchange = e => { M.conf = Number(e.target.value); save(); M.res = null; M.rank = null; renderRes(); };
    $('#mS').oninput = e => { M.sims = Number(e.target.value); $('#mSv').textContent = f(M.sims); save(); };
    $('#mGo').onclick = go;
    const al = $('#mAll'); if (al) al.onclick = rankAll;
    renderInfo(); renderRisk2(); renderRes();
  }
  const again = () => { renderInfo(); if (M.res) { clearTimeout(M.t); M.t = setTimeout(() => go(true), 350); } };
  function rowNote(p, id) {
    const r = riskOf(p, id), t = A().trades(M.p, id, M.src, M.acc), net = scaleBy(t, r).reduce((a, x) => a + x[1], 0), m = A().meta(M.p, id), orig = p.risk && p.risk[id] > 0 ? p.risk[id] : A().riskDefault(M.p, id);
    return `${esc([m.asset, m.tf].filter(Boolean).join(' · '))} · ${t.length} trades · neto <span style="color:${net >= 0 ? 'var(--green)' : 'var(--red)'}">${money(net)}</span>${r !== orig ? ' · <span style="color:var(--gold)">era $' + f(orig) + '</span>' : ''}`;
  }
  function renderRisk2() {
    const el = $('#mRisk2'); if (!el) return; const p = curP();
    if (!p) { el.innerHTML = '<div class="empty2">Sin portafolio.</div>'; return; }
    const ov = M.rk[p.id] = M.rk[p.id] || {};
    const rows = p.ids.map(id => {
      const r = riskOf(p, id);
      return `<div class="risk" style="display:flex;align-items:center;gap:14px;padding:8px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0;font-family:var(--mono);font-size:12.5px">${esc(id)}<small data-sm="${esc(id)}" style="display:block;color:var(--dimmer);font-family:var(--sans)">${rowNote(p, id)}</small></div>
        <input type="range" data-rs="${esc(id)}" style="width:190px;margin:0" min="50" max="2000" step="50" value="${Math.min(2000, Math.max(50, r))}"><input class="in" data-rn="${esc(id)}" style="width:84px;padding:5px 8px;text-align:right" value="${r}"></div>`;
    }).join('') || '<div class="empty2">El portafolio está vacío.</div>';
    el.innerHTML = rows + `<div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap"><span class="hint" style="margin:0">Todas a $</span><input class="in" id="mAllV" style="width:84px;padding:5px 8px;text-align:right" value="${p.ids.length ? riskOf(p, p.ids[0]) : 200}"><button class="btn" id="mAllB">Aplicar a todas</button><button class="btn" id="mRst">↺ Volver al riesgo del portafolio</button></div>`;
    // se actualizan los controles de su propia fila (sin buscar por el nombre del EA)
    const set = (id, v, run = true, row) => {
      ov[id] = v; if (run) again(); else renderInfo();
      if (row) { const sl = row.querySelector('[data-rs]'), nb = row.querySelector('[data-rn]'), sm = row.querySelector('[data-sm]'); if (sl) sl.value = Math.min(2000, Math.max(50, v)); if (nb) nb.value = v; if (sm) sm.innerHTML = rowNote(p, id); }
    };
    $$('#mRisk2 [data-rs]').forEach(i => { i.oninput = () => { set(i.dataset.rs, Number(i.value), false, i.closest('.risk')); }; i.onchange = () => { again(); }; });
    $$('#mRisk2 [data-rn]').forEach(i => i.onchange = () => { const v = num(i.value); if (v > 0) set(i.dataset.rn, v, true, i.closest('.risk')); else i.value = riskOf(p, i.dataset.rn); });
    $('#mAllB').onclick = () => { const v = num($('#mAllV').value); if (!(v > 0)) return; p.ids.forEach(id => { ov[id] = v; }); renderRisk2(); again(); };
    $('#mRst').onclick = () => { M.rk[p.id] = {}; renderRisk2(); again(); };
  }
  function renderRisk2Light(id, v) { const sl = $(`[data-rs="${CSS.escape(id)}"]`), nb = $(`[data-rn="${CSS.escape(id)}"]`); if (sl) sl.value = Math.min(2000, Math.max(50, v)); if (nb) nb.value = v; }
  function renderInfo() {
    const el = $('#mInfo'); if (!el) return; const c = current();
    if (!c) { el.textContent = M.obj === 'port' ? 'Crea y guarda un portafolio en la pestaña Portafolios.' : 'No hay estrategias con datos en esta fuente.'; return; }
    el.textContent = `${c.extra} · ${c.tr.length} trades ${M.src === 'demo' ? 'de demo' : 'de backtest'}${c.tr.length ? ' · ' + dm(c.tr[0][0].slice(0, 10)) + ' → ' + dm(c.tr[c.tr.length - 1][0].slice(0, 10)) : ''}`;
  }
  function go(keep) {
    const c = current(), el = $('#mRes');
    if (!c || c.tr.length < 20) { el.innerHTML = '<div class="box"><b class="gold">No hay suficientes operaciones.</b><div class="hint" style="margin-top:6px">Hacen falta al menos 20 trades. Revisa la fuente (Demo / Backtest), la cuenta o el portafolio.</div></div>'; return; }
    if (!TESTS.some(([k]) => M.tests[k])) { el.innerHTML = '<div class="box"><b class="gold">Marca al menos una prueba.</b></div>'; return; }
    if (keep === true && M.res && !M.rank) { el.style.minHeight = el.offsetHeight + 'px'; el.style.opacity = '.5'; el.insertAdjacentHTML('afterbegin', '<div class="ph" id="mBusy" style="position:sticky;top:8px;z-index:5">↻ Recalculando con el nuevo riesgo…</div>'); } else el.innerHTML = '<div class="ph">Simulando…</div>';
    M.rank = null;
    setTimeout(() => {
      try {
        DSZ = daySizes(c.tr); const pnl = Float64Array.from(c.tr, x => x[1]), r = runAll(pnl, M.sims);
        const oc = []; { const buf = pnl, m = pnl.length; let eq = 0, j = 0; oc.push(0); for (let i = 0; i < m; i++) { eq += buf[i]; while (j < K && Math.floor((j + 1) * m / K) <= i + 1) { j++; oc.push(eq); } } while (oc.length < K + 1) oc.push(eq); }
        M.res = { ...r, label: c.label, extra: c.extra, n: pnl.length, oc, N: M.sims, from: c.tr[0][0].slice(0, 10), to: c.tr[c.tr.length - 1][0].slice(0, 10) };
        if (!M.res.tests.find(t => t.kind === M.tab)) M.tab = M.res.tests[0].kind;
      } catch (e) { M.res = null; toast('Error: ' + e.message); }
      el.style.minHeight = ''; el.style.opacity = '';
      renderRes();
    }, 40);
  }
  const ctxt = { g: 'Aguanta bien: cumple los criterios en todas las pruebas.', y: 'Justa: en alguna prueba falla un criterio. Revisa cuál.', r: 'Frágil: en alguna prueba falla más de un criterio.' };
  function renderRes() {
    const el = $('#mRes'); if (!el) return;
    if (M.rank) { renderRank(el); return; }
    const r = M.res; if (!r) { el.innerHTML = ''; return; }
    const lvl = r.lvl, ban = lvl === 'g' ? ['✅ PASA LA PRUEBA', 'var(--green)', 'rgba(46,230,160,.18)'] : lvl === 'y' ? ['⚠️ DUDOSA', 'var(--gold)', 'rgba(230,184,74,.18)'] : ['❌ NO PASA', 'var(--red)', 'rgba(255,93,120,.18)'];
    const c = M.conf, o = r.orig, cap = M.cap, lim = M.limDD / 100 * cap;
    const origOk = o.net > 0 && o.dd <= lim;
    const cards = [['BENEFICIO ORIGINAL', money(o.net), `${f(r.n)} trades · ${dm(r.from)} → ${dm(r.to)}`, o.net >= 0 ? 'var(--green)' : 'var(--red)'], ['DRAWDOWN ORIGINAL', money(o.dd), `${f(100 * o.dd / cap, 2)}% del capital · límite ${money(lim)}`, o.dd <= lim ? 'var(--green)' : 'var(--red)'], ['PEOR DÍA ORIGINAL', money(-o.wd), `${f(100 * o.wd / cap, 2)}% del capital`, o.wd > 0 ? 'var(--red)' : 'var(--gold)'], ['RET / DD ORIGINAL', f(o.dd > 0 ? o.net / o.dd : 0, 2), 'Beneficio ÷ drawdown', 'var(--gold)'], ['PROFIT FACTOR', f(o.pf, 2), `Win rate ${f(o.wr, 1)}%`, ''], ['SIMULACIONES', f(r.N), `por prueba · ${r.tests.length} pruebas`, 'var(--blue)'], ['CONFIANZA', c + '%', 'solo el ' + (100 - c) + '% de simulaciones es peor', '']];
    const rows = r.tests.map(t => {
      const cr = t.v.crit, cell = (i, txt) => `<td style="color:${cr[i].ok ? 'var(--green)' : 'var(--red)'}" title="${esc(cr[i].t)}">${txt} ${cr[i].ok ? '✓' : '✗'}</td>`;
      return `<tr class="mcrow" data-t="${t.kind}" style="cursor:pointer"><td style="text-align:left;color:#fff">${tname(t.kind)}</td>${cell(0, f(t.profPct, 1) + '%')}${cell(1, money(t.S.net.at(c)))}${cell(2, money(t.S.dd.at(c)) + ' <small>(' + f(t.S.ddp.at(c), 1) + '%)</small>')}<td>${f(t.S.rd.at(c), 2)}</td>${cell(3, f(t.ruinPct, 1) + '%')}<td style="text-align:left;color:${LV[t.v.lvl][1]};font-weight:600">${LV[t.v.lvl][0]}</td></tr>`;
    }).join('');
    const sm = r.tests.find(t => t.kind === M.tab) || r.tests[0];
    el.innerHTML = `<div class="mcban" style="border-color:${ban[1]};box-shadow:0 0 30px ${ban[2]}"><div class="mcv" style="color:${ban[1]}">${ban[0]}</div><div><b>${esc(r.label)}</b> · ${esc(r.extra)}<div class="hint" style="margin-top:3px">${ctxt[lvl]}${origOk ? '' : ' <span style="color:var(--gold)">Ojo: ya el resultado original no cumple (beneficio &gt; 0 y drawdown dentro del límite).</span>'}</div></div></div>
      <div class="k11" style="grid-template-columns:repeat(7,1fr)">${cards.map(k => `<div class="card"><div class="k">${k[0]}</div><div class="v" style="${k[3] ? 'color:' + k[3] : ''}">${k[1]}</div><div class="s">${k[2]}</div></div>`).join('')}</div>
      <div class="box"><h4>🚦 Resumen por prueba · confianza ${c}%</h4><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th style="text-align:left">Prueba</th><th>Simul. rentables</th><th>Beneficio (${c}%)</th><th>Drawdown (${c}%)</th><th>Ret/DD (${c}%)</th><th>Prob. tocar límite</th><th style="text-align:left">Veredicto</th></tr>${rows}</table></div>
        <div class="hint" style="margin-top:8px">Pulsa una fila para ver el detalle de esa prueba. Pasa el ratón por una celda para ver su criterio.</div></div>
      <div class="seg" id="mTabs" style="margin:6px 0 14px">${r.tests.map(t => `<div data-t="${t.kind}" class="${t.kind === sm.kind ? 'on' : ''}">${tname(t.kind)}</div>`).join('')}</div>
      <div id="mDet"></div>
      <div class="box"><h4>📖 Cómo leerlo</h4><div class="hint" style="line-height:1.7;font-size:12.5px">
        <b>Confianza ${c}%</b>: el valor que solo el ${100 - c}% de las simulaciones empeora (igual que en SQX). Con drawdown, mayor es peor; con beneficio, menor es peor.<br>
        <b>Orden de trades</b>: el beneficio es el mismo, cambia el drawdown. Si el drawdown original es mucho mejor que el de la mayoría de simulaciones, el resultado dependió de la suerte del orden.<br>
        <b>Saltar trades</b>: ¿sigue siendo rentable si pierdes operaciones por fallos de plataforma o conexión?<br>
        <b>Bloques</b>: mantiene las rachas (regímenes) y las recombina; es más exigente que barajar trade a trade.<br>
        <b>Degradar ejecución</b>: aproximación de slippage/spread variable. SQX lo calcula sobre el rango de precio de cada trade; aquí solo hay resultados en $, así que se usa un % de la pérdida media.<br>
        <b>Límites del método</b>: trabaja con los trades que ya existen; no detecta sobreajuste de parámetros ni de datos (para eso están en SQX «Randomize Strategy Parameters» y «Randomize History Data», que repiten el backtest). Barajar asume trades independientes y las pérdidas reales se agrupan, así que trata el resultado como un mínimo del riesgo real.</div></div>`;
    $$('#mTabs div, .mcrow').forEach(d => d.onclick = () => { M.tab = d.dataset.t; renderRes(); if (d.classList.contains('mcrow')) $('#mTabs').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    renderDet(sm, r);
  }
  function renderDet(sm, r) {
    const c = M.conf, v = sm.v, lvl = LV[v.lvl];
    const tr = METRICS.map(([k, nm, dir, fm]) => { const s = sm.S[k]; return `<tr><td style="text-align:left;color:#fff">${nm}</td><td style="color:var(--gold)">${fm(s.o)}</td><td>${fm(s.med)}</td>${[80, 90, 95, 99].map(q => `<td${q === c ? ' style="background:rgba(24,180,255,.10);color:#fff"' : ''}>${fm(s.at(q))}</td>`).join('')}<td style="color:var(--dimmer)">${fm(s.worst)}</td></tr>`; }).join('');
    const descr = { order: 'Se baraja el orden de las operaciones. El beneficio neto es siempre el mismo; lo que cambia es el drawdown.', skip: `Se omite al azar el ${M.skipP}% de las operaciones en cada simulación.`, block: `Se recombinan bloques de ${M.blockN} trades seguidos, con reemplazo, hasta completar la historia.`, degrade: `Al ${M.degP}% de las operaciones se les resta al azar hasta el ${M.degMax}% de la pérdida media.` }[sm.kind];
    $('#mDet').innerHTML = `<div class="box"><h4>${tname(sm.kind)} · <span style="color:${lvl[1]}">${lvl[0]}</span></h4><div class="hint" style="margin:-4px 0 12px;font-size:12.5px">${descr} ${f(sm.N)} simulaciones.</div>
      <div class="mccrits">${v.crit.map(x => `<div style="color:${x.ok ? 'var(--green)' : 'var(--red)'}">${x.ok ? '✓' : '✗'} ${esc(x.t)}</div>`).join('')}</div>
      <div class="hint" style="margin:10px 0 0">Tu drawdown original (${money(sm.S.dd.o)}) es mejor que el <b style="color:#fff">${f(sm.ddBetter, 1)}%</b> de las simulaciones${sm.ddBetter > 85 ? ' <span style="color:var(--gold)">· el orden original fue más afortunado que la mayoría</span>' : ''}.</div></div>
      <div class="grid2" style="grid-template-columns:1.5fr 1fr"><div class="box"><h4>📈 Abanico de equity</h4>${fanSvg(sm, r.oc)}<div class="hint" style="margin-top:6px;font-size:11.5px"><span style="color:#18b4ff">━</span> mediana · banda oscura P25–P75 · banda clara P5–P95 · <span style="color:var(--gold)">╌</span> original · pasa el ratón para ver los valores</div></div>
        <div class="box"><h4>📊 Distribución del drawdown</h4>${histSvg(sm, sm.S.dd.o)}<div class="hint" style="margin-top:6px;font-size:11.5px">Rojo = simulaciones que superan tu límite de ${money(sm.lim)}.</div></div></div>
      <div class="box"><h4>📋 Todas las métricas · percentiles</h4><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th style="text-align:left">Métrica</th><th style="color:var(--gold)">Original</th><th>Mediana</th><th>Conf. 80%</th><th>Conf. 90%</th><th>Conf. 95%</th><th>Conf. 99%</th><th>Peor caso</th></tr>${tr}</table></div>
        <div class="hint" style="margin-top:8px;font-size:12px">«Conf. X%» = valor que solo el ${'(100 − X)'}% de las simulaciones empeora. Para el drawdown y las rachas se toma el extremo alto; para el resto, el bajo.</div></div>`;
    fanHover($('#mDet svg.ch'), sm, r.oc);
  }

  /* ---------- ranking de todas las estrategias ---------- */
  async function rankAll() {
    const el = $('#mRes'), list = A().strats(M.p, M.src, M.acc).filter(x => x.n >= 30);
    if (!list.length) { el.innerHTML = '<div class="box"><b class="gold">No hay estrategias con al menos 30 trades en esta fuente.</b></div>'; return; }
    if (!TESTS.some(([k]) => M.tests[k])) { el.innerHTML = '<div class="box"><b class="gold">Marca al menos una prueba.</b></div>'; return; }
    M.res = null; const N = Math.min(M.sims, 300), out = [];
    for (let i = 0; i < list.length; i++) {
      el.innerHTML = `<div class="ph">Pasando estrategias… ${i + 1} / ${list.length} (${N} simulaciones por prueba)</div>`;
      await new Promise(rs => setTimeout(rs, 0));
      try {
        DSZ = null; const tr = stratTrades(list[i].id, M.risk), pnl = Float64Array.from(tr, x => x[1]), r = runAll(pnl, N), c = M.conf;
        out.push({ id: list[i].id, asset: list[i].asset, tf: list[i].tf, n: pnl.length, lvl: r.lvl, net: r.orig.net, dd: r.orig.dd, prof: Math.min(...r.tests.map(t => t.profPct)), ruin: Math.max(...r.tests.map(t => t.ruinPct)), ddc: Math.max(...r.tests.map(t => t.S.dd.at(c))), netc: Math.min(...r.tests.map(t => t.S.net.at(c))) });
      } catch (e) { /* se omite */ }
    }
    const o = { g: 0, y: 1, r: 2 }; out.sort((a, b) => o[a.lvl] - o[b.lvl] || a.ruin - b.ruin || b.netc - a.netc);
    M.rank = { rows: out, N }; renderRes();
  }
  function renderRank(el) {
    const { rows, N } = M.rank, c = M.conf, cnt = l => rows.filter(x => x.lvl === l).length;
    el.innerHTML = `<div class="resh">📋 Ranking de robustez · ${rows.length} estrategias · ${PN()} · ${M.src === 'demo' ? 'Demo real' : 'Backtest SQX'}</div>
      <div class="k11"><div class="card"><div class="k">🟢 ROBUSTAS</div><div class="v" style="color:var(--green)">${cnt('g')}</div><div class="s">cumplen los 4 criterios en todas las pruebas</div></div><div class="card"><div class="k">🟡 JUSTAS</div><div class="v" style="color:var(--gold)">${cnt('y')}</div><div class="s">fallan un criterio en alguna prueba</div></div><div class="card"><div class="k">🔴 FRÁGILES</div><div class="v" style="color:var(--red)">${cnt('r')}</div><div class="s">fallan más de uno</div></div><div class="card"><div class="k">SIMULACIONES</div><div class="v" style="color:var(--blue)">${f(N)}</div><div class="s">por prueba y estrategia</div></div></div>
      <div class="box"><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th style="text-align:left">Estrategia</th><th>Trades</th><th>Beneficio</th><th>DD original</th><th>Peor % rentables</th><th>Peor beneficio (${c}%)</th><th>Peor DD (${c}%)</th><th>Máx. prob. límite</th><th style="text-align:left">Veredicto</th></tr>
      ${rows.map(x => `<tr class="mcrk" data-id="${esc(x.id)}" style="cursor:pointer"><td style="text-align:left;font-family:var(--mono);color:#fff">${esc(x.id)}<small style="display:block;color:var(--dimmer);font-family:var(--sans)">${esc([x.asset, x.tf].filter(Boolean).join(' · '))}</small></td><td>${f(x.n)}</td><td style="color:${x.net >= 0 ? 'var(--green)' : 'var(--red)'}">${money(x.net)}</td><td>${money(x.dd)}</td><td>${f(x.prof, 1)}%</td><td style="color:${x.netc > 0 ? 'var(--green)' : 'var(--red)'}">${money(x.netc)}</td><td>${money(x.ddc)}</td><td>${f(x.ruin, 1)}%</td><td style="text-align:left;color:${LV[x.lvl][1]};font-weight:600">${LV[x.lvl][0]}</td></tr>`).join('')}</table></div>
      <div class="hint" style="margin-top:8px;line-height:1.6">Se usan los mismos criterios y pruebas que arriba, con ${f(N)} simulaciones por prueba para ir rápido. Pulsa una estrategia para ver su prueba completa. El veredicto es el peor de las pruebas marcadas.</div></div>`;
    $$('.mcrk').forEach(t => t.onclick = () => { M.sid = t.dataset.id; M.rank = null; shell(); go(); $('#mRes').scrollIntoView({ behavior: 'smooth' }); });
  }

  async function enter() {
    if (!$('#mcmain') || !A()) return;
    $('#mcmain').innerHTML = '<div class="empty2">Cargando portafolios…</div>';
    try { await A().load(M.p, true); } catch (e) { /* se muestra vacío */ }
    shell();
  }
  // Evaluación en bloque para el constructor de portafolios robustos: mismas pruebas y criterios, sin tocar la pantalla
  function evalMC(pnl, o) {
    const keep = { cap: M.cap, limDD: M.limDD, conf: M.conf, minProf: M.minProf, maxRuin: M.maxRuin, skipP: M.skipP, blockN: M.blockN, degP: M.degP, degMax: M.degMax, tests: { ...M.tests } };
    try {
      Object.assign(M, { cap: o.cap, limDD: o.limDD, conf: o.conf || 95, minProf: 90, maxRuin: 5, skipP: 10, blockN: 5, degP: 30, degMax: 10, tests: { order: true, skip: true, block: true, degrade: true } });
      DSZ = null; const r = runAll(Float64Array.from(pnl), o.sims || 1000);
      return { passN: r.tests.reduce((a, t) => a + t.v.n, 0), tot: r.tests.length * 4, dd: Math.max(...r.tests.map(t => t.S.dd.at(M.conf))), lvl: r.lvl, tests: r.tests.map(t => ({ kind: t.kind, n: t.v.n, lvl: t.v.lvl })) };
    } finally { Object.assign(M, keep); }
  }
  window.mcarlo = { enter, use(p, pid, src, risk) { M.p = p; M.pid = pid; M.obj = 'port'; if (src === 'bt' || src === 'demo') M.src = src; if (risk) M.rk[pid] = { ...risk }; M.res = null; M.rank = null; }, _t: { evalMC } };
})();
