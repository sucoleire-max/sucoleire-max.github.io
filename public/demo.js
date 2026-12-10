// public/demo.js — Demo Real MT4 / MT5: cuentas demo/real leídas de los EA_Trades_*.csv (solo lectura)
function createDemo(P) {
  const V = P === 'vps';   // Cuentas VPS: misma vista, otra carpeta de Drive
  const SF = P === 'mt5' ? '5' : V ? 'v' : '', PN = P === 'mt5' ? 'MT5' : V ? 'VPS' : 'MT4', API = P === 'mt5' ? '/api/mt5/demo' : V ? '/api/vps' : '/api/demo';
  const LBL = V ? 'Cuentas VPS' : 'Demo Real ' + PN;
  const TILE = P === 'mt5' ? ['#t4', '#t4s', '#cnt4'] : V ? ['#t9', '#t9s', '#cnt9'] : ['#t3', '#t3s', '#cnt3'];
  const S = { loaded: false, data: null, error: null, acc: null, ea: null, tab: 1, from: null, to: null, period: 2 };
  const MESN = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const COLORS = ['#18b4ff', '#2ee6a0', '#e6b84a', '#ff5d78', '#b48cff', '#48cae4', '#ff8c42', '#00f5c4', '#f72585', '#79c0ff', '#d29922', '#7209b7'];
  const D = s => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(s); return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); };
  const sg = (v, d = 0) => (v >= 0 ? '+' : '') + f(v, d);
  const usd = (v, d = 0) => (v < 0 ? '-$' : '+$') + f(Math.abs(v), d);
  const cls = v => (v >= 0 ? 'pos' : 'neg');
  const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  // ----- Grupos de cuentas (solo Cuentas VPS): Madres · Fondeadas · Examen · Capital propio · Sin clasificar · Mi vista -----
  const GR = [['madres', 'Madres'], ['fondeadas', 'Fondeadas'], ['examen', 'Examen'], ['propio', 'Capital propio'], ['darwins', 'Darwins']];
  const KW0 = { madres: 'madre', fondeadas: 'fondead', examen: 'examen', propio: 'propio', darwins: 'darwin' };
  const nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const G = { assign: {}, kw: {}, view: [], canSave: true, kwOpen: false, edit: false, err: '' };
  try { S.grp = localStorage.getItem('tm_vgrp') || 'todas'; } catch (e) { S.grp = 'todas'; }
  const kwOf = k => String(G.kw[k] || KW0[k]).split(',').map(x => nz(x).trim()).filter(Boolean);
  // Lo que elegiste a mano manda; si no, la palabra clave del nombre (madre > examen > fondeada > propio); si no, sin clasificar
  function grpOf(a) {
    const m = G.assign[a.name]; if (m && GR.some(g => g[0] === m)) return m;
    const n = nz(a.name);
    for (const k of ['madres', 'examen', 'fondeadas', 'propio', 'darwins']) if (kwOf(k).some(w => n.includes(w))) return k;
    return 'sin';
  }
  const grpLabel = k => (GR.find(g => g[0] === k) || [0, 'Sin clasificar'])[1];
  function visAcc(d) {
    if (!V || S.grp === 'todas') return d.accounts;
    if (S.grp === 'vista') return G.edit || !d.accounts.some(a => G.view.includes(a.name)) ? d.accounts : d.accounts.filter(a => G.view.includes(a.name));
    return d.accounts.filter(a => grpOf(a) === S.grp);
  }
  async function gSave() {
    try {
      const r = await fetch('/api/vps-groups', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assign: G.assign, kw: G.kw, view: G.view }) });
      const j = await r.json().catch(() => ({})); G.err = r.ok ? '' : (j.error || 'No he podido guardar los grupos.'); G.canSave = r.ok;
    } catch (e) { G.err = 'No he podido guardar los grupos.'; }
    if (G.err) main();
  }
  function gbar(d) {
    const cnt = k => d.accounts.filter(a => grpOf(a) === k).length, nSin = cnt('sin');
    const tab = (k, l, n) => `<div class="vtab ${S.grp === k ? 'on' : ''}" data-g="${k}">${l}${n !== undefined ? ` <span>${n}</span>` : ''}</div>`;
    return `<div class="vsub">${tab('todas', 'Todas', d.accounts.length)}${GR.map(([k, l]) => tab(k, l, cnt(k))).join('')}${nSin || S.grp === 'sin' ? tab('sin', 'Sin clasificar', nSin) : ''}${tab('vista', '⭐ Mi vista', G.view.filter(n => d.accounts.some(a => a.name === n)).length)}<div class="vtab vcfg" id="vKw" title="Palabras clave para clasificar solas las cuentas nuevas">⚙</div></div>
    ${G.kwOpen ? `<div class="vkw"><b>Palabras clave</b> <small>(separadas por coma; sin importar mayúsculas ni tildes)</small>${GR.map(([k, l]) => `<label>${l}<input class="in" data-kw="${k}" value="${esc(G.kw[k] || KW0[k])}"></label>`).join('')}<button class="btn sm p" id="vKwS">Guardar</button></div>` : ''}
    ${S.grp === 'vista' ? `<div class="vkw" style="margin-top:-6px"><span>${G.edit || !G.view.length ? 'Marca las cuentas que quieras ver juntas y pulsa Listo.' : 'Mostrando solo las cuentas de tu vista.'}</span><button class="btn sm" id="vEd">${G.edit || !G.view.length ? 'Listo' : '✎ Elegir cuentas'}</button></div>` : ''}
    ${G.err ? `<div class="bn warn">${esc(G.err)}</div>` : ''}`;
  }
  // Control de cada ficha: desplegable de grupo, o casilla en Mi vista
  function gctl(a) {
    if (!V) return '';
    if (S.grp === 'vista' && (G.edit || !G.view.length)) return `<div class="dgc vchk ${G.view.includes(a.name) ? 'on' : ''}" data-chk="${esc(a.name)}" title="Ver esta cuenta en Mi vista">${G.view.includes(a.name) ? '✓' : ''}</div>`;
    const cur = G.assign[a.name] || '', g = grpOf(a);
    return `<div class="dgc vsel ${g === 'sin' ? 'warn' : ''}"><select data-sel="${esc(a.name)}" title="Grupo de esta cuenta"><option value="" ${cur ? '' : 'selected'}>Auto · ${esc(grpLabel(g))}</option>${GR.map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  }

  // ----- métricas (mismas fórmulas que el Demo Dashboard) -----
  /* mini-curva de equity (P&L acumulado) para la tarjeta de cuenta */
  function eqSpark(a) {
    const tr = a.trades; if (!tr.length) return '<div class="deqn">sin trades</div>';
    let c = 0; let v = [0]; tr.forEach(t => v.push(c += t[8]));
    if (v.length > 140) { const st = (v.length - 1) / 139, o = []; for (let i = 0; i < 140; i++) o.push(v[Math.round(i * st)]); v = o; }
    const W = 300, H = 64, mn = Math.min(...v), mx = Math.max(...v), rg = (mx - mn) || 1;
    const pts = v.map((y, i) => [(i / (v.length - 1)) * W, H - 4 - ((y - mn) / rg) * (H - 10)]);
    const line = pts.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '), col = c >= 0 ? '#22d37a' : '#ff4d5e', id = 'eg' + Math.random().toString(36).slice(2, 8);
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="deqs"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><polygon points="0,${H} ${line} ${W},${H}" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function metrics(tr) {
    const p = tr.map(t => t[8]), n = p.length, net = p.reduce((s, v) => s + v, 0);
    const win = p.filter(v => v > 0), los = p.filter(v => v <= 0);
    const gp = win.reduce((s, v) => s + v, 0), gl = Math.abs(los.reduce((s, v) => s + v, 0));
    let bal = 0, peak = 0, dd = 0; p.forEach(v => { bal += v; if (bal > peak) peak = bal; if (peak - bal > dd) dd = peak - bal; });
    const wr = n ? win.length / n : 0, pf = gl > 0 ? gp / gl : Infinity, rdd = dd > 0 ? net / dd : 0, avg = n ? net / n : 0;
    const vr = n ? p.reduce((s, v) => s + (v - avg) * (v - avg), 0) / n : 0, sqn = vr > 0 ? (avg / Math.sqrt(vr)) * Math.sqrt(n) : 0;
    const byMonth = {}; tr.forEach(t => { const k = t[6].slice(0, 7); byMonth[k] = (byMonth[k] || 0) + t[8]; });
    const first = D(tr[0][6]), last = D(tr[n - 1][6]);
    const nm = (last.getFullYear() - first.getFullYear()) * 12 + last.getMonth() - first.getMonth() + 1;
    const lg = tr.filter(t => t[4] === 'BUY'), st = tr.filter(t => t[4] === 'SELL');
    const score = Math.min(100, Math.max(0, Math.round((rdd > 0 ? Math.min(rdd * 4, 40) : 0) + (wr >= .5 ? 20 : wr * 40) + (pf >= 1 ? Math.min((pf - 1) * 15, 20) : 0) + (sqn >= 1 ? Math.min(sqn * 5, 20) : 0))));
    return { n, net, wr, pf, dd, rdd, sqn, byMonth, avgMonth: n / nm, score, last, days: Math.floor((Date.now() - last) / 864e5),
      lc: lg.length, lp: lg.reduce((s, t) => s + t[8], 0), sc: st.length, sp: st.reduce((s, t) => s + t[8], 0) };
  }
  function prep(a, i) {
    a.color = COLORS[i % COLORS.length];
    const g = {}; a.trades.forEach(t => (g[t[0]] = g[t[0]] || []).push(t));
    a.eas = Object.entries(g).map(([id, tr]) => {
      const m = metrics(tr); const magics = [...new Set(tr.map(t => t[2]))];
      return { id, name: tr[tr.length - 1][1], symbol: tr[0][3], magics, partial: tr.some(t => t[9] === 3), m, trades: tr };
    }).sort((x, y) => y.m.score - x.m.score);
    a.m = metrics(a.trades);
    a.alerts = a.eas.filter(e => e.m.days > S.data.alertDays);
    return a;
  }

  // ----- gráficos -----
  function bars(el, labels, vals) {
    const W = 420, H = 270, L = 52, Bt = 24, Tp = 12; const mx = Math.max(...vals.map(Math.abs), 1), n = vals.length;
    const Y0 = Tp + (H - Tp - Bt) / 2, k = (H - Tp - Bt) / 2 / mx, bw = (W - L - 10) / n;
    let g = `<line x1="${L}" x2="${W - 8}" y1="${Y0}" y2="${Y0}" stroke="rgba(120,170,230,.25)"/>`;
    vals.forEach((v, i) => {
      const h = Math.abs(v) * k, x = L + i * bw + bw * .15, y = v >= 0 ? Y0 - h : Y0;
      g += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${Math.max(h, 1).toFixed(1)}" rx="2" fill="${v >= 0 ? 'rgba(46,230,160,.75)' : 'rgba(255,93,120,.75)'}"><title>${labels[i]}: ${sg(v)}</title></rect>`;
      if (n <= 14 || i % Math.ceil(n / 12) === 0) g += `<text x="${(x + bw * .35).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#6c7d95" font-size="9.5" font-family="IBM Plex Mono,monospace">${labels[i]}</text>`;
    });
    g += `<text x="${L - 8}" y="${Tp + 8}" text-anchor="end" fill="#6c7d95" font-size="10" font-family="IBM Plex Mono,monospace">$${f(mx)}</text><text x="${L - 8}" y="${H - Bt}" text-anchor="end" fill="#6c7d95" font-size="10" font-family="IBM Plex Mono,monospace">-$${f(mx)}</text>`;
    el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.innerHTML = g;
  }

  // ----- carga -----
  async function load() {
    S.error = null;
    try {
      const d = await api(API); S.data = d;
      d.accounts.forEach(prep);
      if (V) { try { const g = await api('/api/vps-groups'); G.assign = g.assign || {}; G.kw = g.kw || {}; G.view = g.view || []; G.canSave = !!g.canSave; } catch (e) { /* sin grupos guardados */ } }
      S.loaded = true;
      const t = $(TILE[0]), ts = $(TILE[1]), tot = d.accounts.reduce((s, a) => s + a.m.net, 0);
      if (t) { t.textContent = d.accounts.length ? usd(tot) : '—'; t.className = 'v ' + (d.accounts.length ? cls(tot) : ''); }
      if (ts) ts.textContent = 'profit total · ' + d.accounts.length + (d.accounts.length === 1 ? ' cuenta' : ' cuentas');
      const c = $(TILE[2]); if (c) c.textContent = d.accounts.length;
      if (S.acc && !d.accounts.some(a => a.name === S.acc)) S.acc = null;
      resolve();
    } catch (e) { S.data = null; S.error = e; S.loaded = true; }
    paint();
    if (window.fonda) window.fonda.refresh();
    if (window.onDemoLoaded) window.onDemoLoaded(P);
  }

  // abrir un EA concreto (desde SQX vs Demo): elige la cuenta preferida o, si no, la que más trades tiene de ese EA
  function resolve() {
    if (!S.pend || !S.data) return;
    const { id, pref } = S.pend; S.pend = null;
    const l = S.data.accounts.filter(a => a.eas.some(e => e.id === id)); if (!l.length) return;
    const n = (l.find(a => a.name === pref) || l.slice().sort((x, y) => y.eas.find(e => e.id === id).m.n - x.eas.find(e => e.id === id).m.n)[0]).name;
    S.acc = n; S.ea = id; S.tab = 1; if (window.favs) window.favs.ea.reset();
  }
  function openEA(id, pref) { S.pend = { id, pref }; resolve(); go(P === 'mt5' ? 'demo5' : V ? 'vps' : 'demo4'); }

  // ----- pintado -----
  function paint() { side(); main(); }
  function side() {
    const el = $('#dside' + SF); if (!el) return;
    const d = S.data;
    let h = `<div class="newb"><button class="btn p" id="dRef${SF}">↻ Actualizar</button></div><div class="legend">${V ? 'Cuentas VPS' : 'Cuentas · Demo Real ' + PN}</div>`;
    if (d && d.accounts.length) {
      h += `<div class="tr l0 ${S.acc ? '' : 'sel'}" id="dHome${SF}" style="cursor:pointer">🏠 Resumen general</div>`;
      h += visAcc(d).map(a => `<div class="dacc ${S.acc === a.name ? 'sel' : ''}" data-a="${esc(a.name)}"><i style="background:${a.color}"></i><div><b>${esc(a.name)}</b><small>${a.eas.length} EAs · ${f(a.trades.length)} trades${a.alerts.length ? ` · <span class="neg">⚠ ${a.alerts.length}</span>` : ''}${window.fonda ? window.fonda.mini(a) : ''}</small></div></div>`).join('');
    }
    el.innerHTML = h;
    $('#dRef' + SF).onclick = load;
    if ($('#dHome' + SF)) $('#dHome' + SF).onclick = () => { S.acc = null; S.ea = null; S.day = null; paint(); };
    $$('#dside' + SF + ' .dacc').forEach(x => x.onclick = () => { S.acc = x.dataset.a; S.ea = null; S.day = null; S.tab = 1; paint(); });
  }
  const box = (k, v, c, x) => `<div class="card ${x || ''}"><div class="k">${k}</div><div class="v ${c || ''}">${v}</div></div>`;
  function main() {
    const el = $('#dmain' + SF); if (!el) return;
    if (!S.loaded) { el.innerHTML = `<div class="empty"><h3>${LBL}</h3>Cargando…</div>`; return; }
    if (S.error) {
      const nd = S.error.code === 'NO_DEMO';
      el.innerHTML = `<div class="empty"><h3>${nd ? 'Elige la carpeta de ' + LBL : 'No puedo leer ' + LBL}</h3>${nd ? 'Es la carpeta de Drive donde están los archivos <b>EA_Trades_…csv</b> de tus cuentas' + (V ? ' del VPS' : '') + ' (por ejemplo <b>' + (V ? 'Csv VPS' : P === 'mt5' ? 'Csv demo pc MT5' : 'Csv demo pc') + '</b>). La app solo los <b>lee</b>: nunca los modifica.' : esc(S.error.message)}<br><br><button class="btn p" id="dCfg${SF}">⚙ Configuración</button> <button class="btn" id="dRt${SF}">↻ Reintentar</button></div>`;
      $('#dCfg' + SF).onclick = () => openConfig(); $('#dRt' + SF).onclick = load; return;
    }
    const d = S.data;
    if (!d.accounts.length) { el.innerHTML = `<div class="empty"><h3>No hay cuentas en la carpeta</h3>Busco archivos que se llamen <b>EA_Trades_…csv</b> en:<br><span style="font-family:var(--mono);font-size:12px">${esc(d.dir)}</span>${d.errors.length ? `<div class="bn err" style="text-align:left;margin-top:14px">${d.errors.map(e => `<b>${esc(e.file)}</b>: ${esc(e.error)}`).join('<br>')}</div>` : ''}</div>`; return; }
    const a = d.accounts.find(x => x.name === S.acc);
    el.innerHTML = a ? detail(a) : overview(d);
    bind(a);
  }

  /* ===== Cuentas VPS: vista igual que la app móvil (P&L de hoy, tarjetas de cuenta, Rendimiento · Mensual EAs · Operaciones) ===== */
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const todayStr = () => dayStr(new Date());
  const dayPnlOf = (tr, ds) => tr.reduce((s, t) => (t[6].slice(0, 10) === ds ? s + t[8] : s), 0);
  const money0 = (v, d = 0) => (v < 0 ? '-$' : '$') + f(Math.abs(v), d);
  const mvBox = (l, v, c) => `<div class="mvm"><div class="l">${l}</div><div class="v ${c || ''}">${v}</div></div>`;
  const mvChip = (t, c) => `<span class="mvchip ${c || ''}">${t}</span>`;
 function detailV(a) {
    const m = a.m, head = `<div class="hd"><div><div class="title">${esc(a.name)}</div><div class="subrow">${a.number ? `<span class="pill">Cuenta ${esc(a.number)}</span>` : ''}<span class="pill">${a.eas.length} EAs</span><span class="pill">${f(a.trades.length)} trades</span><span class="pill">${esc(a.file)}</span></div></div></div>
    <div class="dtabs">${[[1, '📊 Rendimiento'], [2, '📅 Mensual EAs'], [3, '📋 Operaciones']].map(([k, l]) => `<div class="dt ${S.tab === k ? 'on' : ''}" data-t="${k}">${l}</div>`).join('')}</div>`;
    if (S.tab === 2) return head + mensualV(a);
    if (S.tab === 3) return head + ops(a);
    const dd = dayPnlOf(a.trades, todayStr());
    return head + (window.fonda ? window.fonda.banner(a) : '') + `<div class="mvhero ${m.net < 0 ? 'neg' : ''}"><div class="mvrow" style="align-items:center"><div class="l">Equity (P&amp;L acumulado)</div>${mvChip(f(m.n) + ' trades', 'b')}</div><div class="big ${cls(m.net)}">${usd(m.net)}</div><svg class="ch" id="dEq${SF}"></svg></div>
      <div class="mvg6">${mvBox('Balance', a.balance != null ? money0(a.balance) : '—')}${mvBox('Equity', a.equity != null ? money0(a.equity) : '—')}${mvBox('P&L hoy', usd(dd, 2), cls(dd))}${mvBox('Max DD', '-$' + f(m.dd), 'neg')}${mvBox('Ret / DD', f(m.rdd, 2), 'gold')}${mvBox('Win rate', f(m.wr * 100, 1) + '%', m.wr >= .5 ? 'pos' : 'neg')}</div>
      <div class="mvsec">Ranking EAs</div><div class="mvlist">${a.eas.map((e, i) => `<div class="mvea eaR" data-ea="${esc(e.id)}"><span class="rk rk${i < 3 ? i + 1 : 0}">${i + 1}</span><div class="mi"><div class="t" title="${esc(e.name)}">${window.favs ? window.favs.starHtml(P, e.id, a.name) : ''}${libBtn(e.id)}${sid(e)}</div><div class="tg2"><span class="mvtag b">${esc(e.symbol || '—')}</span><span class="mvtag">${e.m.n} trades</span><span class="mvtag">WR ${f(e.m.wr * 100, 0)}%</span>${e.m.days > S.data.alertDays ? `<span class="mvtag r">⚠ ${e.m.days}d sin operar</span>` : ''}</div></div><b class="${cls(e.m.net)}">${usd(e.m.net)}</b></div>`).join('')}</div>`;
  }
  function mvMonths(byMonth, all, cols, base) {
    const pc = v => (base > 0 ? (v >= 0 ? '+' : '') + f(v / base * 100, 2) + '%' : '');
    const years = {}; all.forEach(k => { (years[k.slice(0, 4)] = years[k.slice(0, 4)] || []).push(k); });
    return Object.keys(years).sort().map(y => { const tot = years[y].reduce((s, k) => s + (byMonth[k] || 0), 0);
      return `<div class="mvyr"><span>${y}</span><span class="${cls(tot)}">${usd(tot)}${base > 0 ? ' · ' + pc(tot) : ''}</span></div><div class="mvmc${cols === 12 ? ' m12' : ''}">${years[y].map(k => { const v = byMonth[k], l = MESN[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
        return v == null ? `<div class="c"><div class="ml">${l}</div><div class="mv dim">—</div></div>` : `<div class="c"><div class="ml">${l}</div><div class="mv ${cls(v)}">${v >= 0 ? '+' : ''}${Math.round(v)}</div>${base > 0 ? `<div class="mp ${cls(v)}">${pc(v)}</div>` : ''}</div>`; }).join('')}</div>`; }).join('');
  }
  function mensualV(a) {
    const all = [...new Set(a.eas.flatMap(e => Object.keys(e.m.byMonth)))].sort();
    if (!all.length) return '<div class="empty"><h3>Sin datos mensuales</h3></div>';
    const bm = a.m.byMonth || {}, yrs = [...new Set([...all, ...Object.keys(bm)].map(k => k.slice(0, 4)))].sort(), full = yrs.flatMap(y => MESN.map((_, i) => y + '-' + String(i + 1).padStart(2, '0'))), atot = Object.values(bm).reduce((s, v) => s + v, 0);
    const base = a.balance != null ? a.balance - atot : 0;   // capital inicial estimado = balance actual − P&L acumulado
    const acc = `<div class="mvcard mvacc"><div class="mvrow" style="align-items:center;margin-bottom:6px"><div class="nm" style="font-size:15px">📊 Cuenta entera · ${esc(a.name)}</div><b class="${cls(atot)}" style="font-size:16px">${usd(atot)}${base > 0 ? ' · ' + (atot >= 0 ? '+' : '') + f(atot / base * 100, 2) + '%' : ''}</b></div>${mvMonths(bm, full, 12, base)}<div class="note" style="font-size:11px;margin-top:8px">Suma de todas las operaciones de la cuenta · incluye también los EAs que ya no están${base > 0 ? ' · % sobre el capital inicial estimado ' + money0(base) + ' (balance actual − P&L acumulado)' : ''}</div></div>`;
    return acc + `<div class="mvmgrid">${a.eas.map(e => { const tot = Object.values(e.m.byMonth).reduce((s, v) => s + v, 0);
      return `<div class="mvcard eaR" data-ea="${esc(e.id)}"><div class="mvrow" style="align-items:center;margin-bottom:6px"><div class="nm" style="font-size:13px">${sid(e)}</div><b class="${cls(tot)}">${usd(tot)}</b></div>${mvMonths(e.m.byMonth, all)}</div>`; }).join('')}</div>`;
  }
  // botones por EA: 📚 ficha en la Librería · 🖥 Demo real
  const LB = { m4: null, m5: null, busy: false };
  function libLoad() {
    if (LB.busy || (LB.m4 && LB.m5)) return; LB.busy = true;
    const g = u => fetch(u).then(r => r.ok ? r.json() : []).then(l => new Set((Array.isArray(l) ? l : []).filter(x => !x.error).map(x => String(x.num).replace(/\./g, '_')))).catch(() => new Set());
    Promise.all([g('/api/library'), g('/api/mt5/library')]).then(([a, b]) => { LB.m4 = a; LB.m5 = b; LB.busy = false; if (S.loaded) paint(); });
  }
  const libPlat = id => LB.m4 && LB.m4.has(id) ? 'mt4' : LB.m5 && LB.m5.has(id) ? 'mt5' : null;
  function eaBtns(id, full) {
    libLoad(); const lp = libPlat(id), loaded = !!LB.m4;
    const a = `<button class="gbtn" data-gl="${esc(id)}" ${lp ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${lp ? 'Ver la ficha en la Librería' : loaded ? 'Este EA no está en la Librería' : 'Leyendo la Librería…'}">📚${full ? ' Librería' : ''}</button>`;
    const b = `<button class="gbtn" data-gd="${esc(id)}" title="Ver este EA en Demo real">🖥${full ? ' Demo real' : ''}</button>`;
    return a + b;
  }
  const dlBtn = id => (V ? '' : `<button class="gbtn" data-dl="${esc(id)}" title="Descargar el CSV de este EA en esta cuenta (formato EA Exporter)">⬇</button>`);
  const libBtn = id => eaBtns(id, false).replace(/<button class="gbtn" data-gd=.*?<\/button>/, '');
  function opsV(a) {
    const ts = todayStr(), day = S.day || ts, [y, mo, dd] = day.split('-').map(Number), dt = new Date(y, mo - 1, dd);
    const list = a.trades.filter(t => t[6].slice(0, 10) === day).sort((x, z) => (x[6] < z[6] ? -1 : 1)), tot = list.reduce((s, t) => s + t[8], 0);
    return `<div class="mvdn"><button data-dn="-1">‹</button><div class="mvdd">${DIAS[dt.getDay()]} ${dd} ${MESN[mo - 1]} ${y}${day === ts ? ' · hoy' : ''}</div><button data-dn="1" ${day >= ts ? 'disabled' : ''}>›</button></div>
      <div class="mvtot"><span>${list.length} operaciones</span><b class="${cls(tot)}">${usd(tot, 2)}</b></div>
      ${list.length ? `<div class="mvopl">${list.map(t => { const buy = t[4].indexOf('BUY') === 0; return `<div class="mvop eaR" data-ea="${esc(t[0])}"><div class="r1"><span class="tm">${t[6].slice(11, 16)}</span><span class="mvtag ${buy ? 'g' : 'r'}">${buy ? 'BUY' : 'SELL'}</span><span class="mvtag b">${esc(t[3] || '—')}</span><b class="${cls(t[8])}" style="margin-left:auto">${t[8] >= 0 ? '+' : ''}${f(t[8], 2)}</b></div><div class="en">${esc(t[1])} ›</div><div class="eab">${eaBtns(t[0], true)}</div></div>`; }).join('')}</div>` : '<div class="empty" style="padding:26px">Sin operaciones este día</div>'}`;
  }
  function overview(d) {
    const ts = todayStr(), now = new Date(), A = visAcc(d);
    const net = A.reduce((s, a) => s + a.m.net, 0), al = A.reduce((s, a) => s + a.alerts.length, 0), ne = A.reduce((s, a) => s + a.eas.length, 0);
    const day = A.reduce((s, a) => s + dayPnlOf(a.trades, ts), 0), nToday = A.reduce((s, a) => s + a.trades.filter(t => t[6].slice(0, 10) === ts).length, 0);
    const hoy = `<div class="card hero ${cls(day)}"><div class="k">P&amp;L de hoy · ${V && S.grp !== 'todas' ? (S.grp === 'vista' ? 'mi vista' : S.grp === 'sin' ? 'sin clasificar' : grpLabel(S.grp).toLowerCase()) : 'todas'}</div><div class="v ${cls(day)}">${usd(day, 2)}</div><div class="hs">${DIAS[now.getDay()]} ${now.getDate()} ${MESN[now.getMonth()]} ${now.getFullYear()} · ${nToday} operaciones</div></div>`;
    return `<div class="hd"><div><div class="title">${V ? 'Cuentas VPS' : 'Resumen general · ' + LBL}</div><div class="subrow"><span class="pill">${esc(d.dir)}</span>${!V && window.mg ? '<button class="btn sm" id="dMg' + SF + '" style="margin-left:6px">🔖 Registro de magics</button>' : ''}</div></div></div>
    ${V ? gbar(d) : ''}<div class="cards" style="grid-template-columns:1.5fr repeat(4,1fr)">${hoy}${box('Net total', usd(net), cls(net))}${box('Cuentas', A.length)}${box('EAs', ne)}${box('Alertas', al, al ? 'neg' : 'pos')}</div>
    <div class="dgrid">${!A.length ? `<div class="empty" style="grid-column:1/-1;padding:30px">${S.grp === 'vista' ? 'Mi vista está vacía.' : 'No hay cuentas en este grupo.'}</div>` : ''}${A.map(a => { const dd = dayPnlOf(a.trades, ts); return `<div class="dcard" data-a="${esc(a.name)}" style="--ac:${a.color}"><div class="bar" style="background:${a.color}"></div>${gctl(a)}
      <div class="dch"><div class="dcn"><i class="dot" style="background:${a.color};color:${a.color}"></i><div><div class="dn">${esc(a.name)}</div><div class="df">${esc(a.file)} · ${f(a.trades.length)} trades · ${a.eas.length} EAs</div></div></div>
      <div class="dhero"><small>Net P&amp;L</small><b class="${cls(a.m.net)}">${usd(a.m.net)}</b></div></div>
      <div class="deqrow"><div class="deqsq"><div class="deqh"><span>Equity</span><span>${f(a.trades.length)} trades</span></div>${eqSpark(a)}</div><div class="dbal"><span>Balance</span><b>${a.balance != null ? money0(a.balance) : '—'}</b><span class="s2">Equity</span><b class="e">${a.equity != null ? money0(a.equity) : '—'}</b></div></div>
      <div class="dm3"><div class="dhoy ${dd > 0 ? 'p' : dd < 0 ? 'n' : ''}"><span>Hoy</span><b class="${dd ? cls(dd) : ""}">${usd(dd)}</b></div><div><span>Max DD</span><b class="neg">$${f(a.m.dd)}</b></div><div><span>Ret/DD</span><b style="color:var(--gold)">${f(a.m.rdd, 2)}</b></div><div><span>Win rate</span><b class="${a.m.wr >= .5 ? 'pos' : 'neg'}">${f(a.m.wr * 100, 1)}%</b></div></div>
      ${window.fonda ? window.fonda.chip(a) : ''}${a.alerts.length ? `<div class="dalp" title="${a.alerts.map(e => esc(e.id.replace(/_/g, '.')) + ' · ' + e.m.days + 'd').join('  ·  ')}">⚠ ${a.alerts.length} EAs sin operar</div>` : '<div class="dokp">✔ Todas las estrategias operando</div>'}</div>`; }).join('')}</div>
    ${d.errors.length ? `<div class="bn warn">${d.errors.map(e => `<b>${esc(e.file)}</b>: ${esc(e.error)}`).join('<br>')}</div>` : ''}`;
  }
  const sid = e => esc(e.id.replace(/_/g, '.'));
  function detail(a) {
    if (S.ea && !a.eas.some(e => e.id === S.ea)) S.ea = null;
    if (S.ea && window.favs) return window.favs.ea.html(P, a.name, S.ea);
    if (V) return detailV(a);
    const m = a.m;
    const head = `<div class="hd"><div><div class="title">${esc(a.name)}</div><div class="subrow">${a.number ? `<span class="pill">Cuenta ${esc(a.number)}</span>` : ''}${a.balance != null ? `<span class="pill">Balance ${esc(a.currency)} ${f(a.balance, 2)}</span>` : ''}<span class="pill">${a.eas.length} EAs</span><span class="pill">${f(a.trades.length)} trades</span><span class="pill">${esc(a.file)}</span></div></div></div>
    <div class="dtabs"><div class="dt ${S.tab === 1 ? 'on' : ''}" data-t="1">📊 Rendimiento</div><div class="dt ${S.tab === 2 ? 'on' : ''}" data-t="2">📅 Operaciones</div>${window.mg ? `<div class="dt ${S.tab === 3 ? 'on' : ''}" data-t="3">🔖 Registro de magics</div>` : ''}</div>`;
    return head + (S.tab === 3 && window.mg ? window.mg.html(P, a) : S.tab === 1 ? perf(a) : ops(a));
  }
  function perf(a) {
    const m = a.m, al = (window.fonda ? window.fonda.banner(a) : '') + (a.alerts.length ? `<div class="dalert"><div class="dah"><b>⚠ ${a.alerts.length} ${a.alerts.length === 1 ? 'EA lleva' : 'EAs llevan'} más de ${S.data.alertDays} días sin operar</b></div><div class="dac">${a.alerts.map(e => `<span class="ach"><b>${sid(e)}</b>${e.m.days}d</span>`).join('')}</div></div>` : '');
    const years = [...new Set(a.eas.flatMap(e => Object.keys(e.m.byMonth).map(k => k.slice(0, 4))))].sort();
    const allM = [...new Set(a.eas.flatMap(e => Object.keys(e.m.byMonth)))].sort();
    const th = years.map(y => allM.filter(k => k.startsWith(y)).map(k => `<th>${MESN[+k.slice(5) - 1]} ${y}</th>`).join('') + `<th class="ycol">${y}</th>`).join('');
    const mrows = a.eas.map(e => { let gt = 0; return `<tr class="eaR" data-ea="${esc(e.id)}"><td style="white-space:nowrap;text-align:left">${window.favs ? window.favs.starHtml(P, e.id, a.name) : ''}${libBtn(e.id)}${dlBtn(e.id)}${sid(e)}</td>${years.map(y => { let yt = 0; const c = allM.filter(k => k.startsWith(y)).map(k => { const v = e.m.byMonth[k]; if (v == null) return '<td style="color:var(--dimmer)">—</td>'; yt += v; gt += v; return `<td class="${cls(v)}">${sg(v)}</td>`; }).join(''); return c + `<td class="ycol ${cls(yt)}"><b>${sg(yt)}</b></td>`; }).join('')}<td class="tcol ${cls(gt)}"><b>${sg(gt)}</b></td></tr>`; }).join('');
    return `${al}<div class="cards">${box('Net P&amp;L', usd(m.net), cls(m.net), 'hero ' + cls(m.net))}${box('Max DD', '$' + f(m.dd), 'neg')}${box('Ret / DD', f(m.rdd, 2))}${box('Win rate', f(m.wr * 100, 1) + '%')}${box('EAs', a.eas.length)}${box('Trades', f(m.n))}</div>
    <div class="grid2"><div class="box"><h4>Equity acumulada</h4><svg class="ch" id="dEq${SF}"></svg></div><div class="box"><h4>P&amp;L mensual</h4><svg class="ch" id="dMo${SF}"></svg></div></div>
    <div class="box"><h4>🏆 Ranking de EAs</h4><div style="overflow-x:auto"><table class="mt"><tr><th>#</th><th style="text-align:left">Estrategia</th><th>Activo</th><th>Score</th><th>Net P&amp;L</th><th>Trades</th><th>WR</th><th>PF</th><th>Max DD</th><th>Ret/DD</th><th>SQN</th><th>Avg/mes</th><th>Long</th><th>Short</th><th>Último</th><th>Estado</th></tr>
    ${a.eas.map((e, i) => { const x = e.m, al = x.days > S.data.alertDays; return `<tr class="eaR" data-ea="${esc(e.id)}"><td><span class="rk rk${i < 3 ? i + 1 : 0}">${i + 1}</span></td><td title="${esc(e.name)}${e.magics.length > 1 ? ' · ' + e.magics.length + ' magics' : ''}" style="white-space:nowrap;text-align:left">${window.favs ? window.favs.starHtml(P, e.id, a.name) : ''}${libBtn(e.id)}${dlBtn(e.id)}${sid(e)}${e.partial ? ' <span class="pill w" title="No he podido identificar el número completo">?</span>' : ''}</td><td>${esc(e.symbol)}</td><td><b class="${x.score >= 60 ? 'pos' : x.score >= 35 ? '' : 'neg'}">${x.score}</b></td><td class="${cls(x.net)}">${sg(x.net, 2)}</td><td>${x.n}</td><td class="${x.wr >= .5 ? 'pos' : 'neg'}">${f(x.wr * 100, 1)}%</td><td>${isFinite(x.pf) ? f(x.pf, 2) : '∞'}</td><td class="neg">$${f(x.dd)}</td><td>${f(x.rdd, 2)}</td><td>${f(x.sqn, 2)}</td><td>${f(x.avgMonth, 1)}</td><td>${x.lc} · <span class="${cls(x.lp)}">${sg(x.lp)}</span></td><td>${x.sc} · <span class="${cls(x.sp)}">${sg(x.sp)}</span></td><td>${dm(dayStr(x.last))}</td><td>${al ? `<span class="neg">⚠ ${x.days}d</span>` : '<span class="pos">✔ OK</span>'}</td></tr>`; }).join('')}</table></div></div>
    <div class="box"><h4>📅 Rendimiento mensual por EA</h4><div style="overflow-x:auto"><table class="mt"><tr><th>EA</th>${th}<th class="tcol">Total</th></tr>${mrows}</table></div></div>`;
  }
  function range(p) {
    const n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    if (p === 1) return [t0, n]; if (p === 2) return [new Date(n.getFullYear(), n.getMonth(), 1), n];
    if (p === 3) return [new Date(+t0 - 6 * 864e5), n]; return [new Date(+t0 - 29 * 864e5), n];
  }
  function ops(a) {
    let [fr, to] = S.period ? range(S.period) : [S.from, S.to];
    const fs = dayStr(fr), ts = dayStr(to);
    const fl = a.trades.filter(t => t[6].slice(0, 10) >= fs && t[6].slice(0, 10) <= ts);
    const p = fl.map(t => t[8]), tot = p.reduce((s, v) => s + v, 0), w = p.filter(v => v > 0).length;
    const sorted = [...fl].sort((x, y) => (x[6] < y[6] ? 1 : -1)), LIM = 600;
    let rows = '', cur = '', dp = 0; const flush = () => { if (cur) rows += `<tr><td colspan="4" style="color:var(--dimmer)">Total ${dm(cur)}</td><td class="${cls(dp)}"><b>${sg(dp, 0)}</b></td><td></td></tr>`; };
    sorted.slice(0, LIM).forEach(t => { const dd = t[6].slice(0, 10); if (dd !== cur) { flush(); cur = dd; dp = 0; rows += `<tr><td colspan="6" style="color:var(--blue);background:rgba(24,180,255,.06);font-weight:700">📅 ${dm(dd)}</td></tr>`; } dp += t[8]; rows += `<tr><td style="white-space:nowrap">${esc(t[0].replace(/_/g, '.'))} ${eaBtns(t[0])}</td><td>${esc(t[3])}</td><td>${t[4]}</td><td>${t[6].slice(11)}</td><td class="${cls(t[8])}">${sg(t[8], 2)}</td><td>${t[8] > 0 ? '<span class="pos">TP</span>' : '<span class="neg">SL</span>'}</td></tr>`; });
    flush();
    const g = {}; fl.forEach(t => { const e = g[t[0]] = g[t[0]] || { id: t[0], n: 0, w: 0, p: 0 }; e.n++; if (t[8] > 0) e.w++; e.p += t[8]; });
    const rk = Object.values(g).sort((x, y) => y.p - x.p), mx = Math.max(...rk.map(e => Math.abs(e.p)), 1);
    return `<div class="dfilter"><span>Desde</span>${dateInp('oF' + SF, fs)}<span>Hasta</span>${dateInp('oT' + SF, ts)}
      <span style="margin-left:auto"></span>${[[1, 'Hoy'], [2, 'Este mes'], [3, '7 días'], [4, '30 días']].map(([k, l]) => `<button class="btn sm ${S.period === k ? 'p' : ''}" data-p="${k}">${l}</button>`).join('')}<button class="btn sm" id="oGo${SF}">🔍 Filtrar</button></div>
    <div class="cards">${box('P&amp;L total', usd(tot), cls(tot), 'hero ' + cls(tot))}${box('Trades', fl.length)}${box('Win rate', f(fl.length ? w / fl.length * 100 : 0, 1) + '%')}${box('Mejor', p.length ? '+$' + f(Math.max(...p)) : '—', 'pos')}${box('Peor', p.length ? '-$' + f(Math.abs(Math.min(...p))) : '—', 'neg')}${box('EAs activos', rk.length)}</div>
    <div class="grid2" style="grid-template-columns:1.4fr 1fr"><div class="box"><h4>📋 Trades del periodo <small style="font-weight:400;color:var(--dimmer)">${fl.length > LIM ? `(últimos ${LIM} de ${f(fl.length)})` : ''}</small></h4><div style="max-height:520px;overflow:auto"><table class="mt"><tr><th>EA</th><th>Activo</th><th>Tipo</th><th>Hora</th><th>P&amp;L</th><th></th></tr>${rows}</table></div></div>
    <div class="box"><h4>🏆 Ranking EAs · periodo</h4><table class="mt"><tr><th>#</th><th>EA</th><th>T</th><th>WR</th><th>P&amp;L</th><th></th></tr>${rk.map((e, i) => `<tr><td><span class="rk rk${i < 3 ? i + 1 : 0}">${i + 1}</span></td><td style="white-space:nowrap">${esc(e.id.replace(/_/g, '.'))} ${eaBtns(e.id)}</td><td>${e.n}</td><td>${f(e.w / e.n * 100)}%</td><td class="${cls(e.p)}">${sg(e.p)}</td><td><div class="rb"><i style="width:${Math.abs(e.p) / mx * 100}%;background:${e.p >= 0 ? 'var(--green)' : 'var(--red)'}"></i></div></td></tr>`).join('')}</table></div></div>`;
  }
  function bind(a) {
    $$('#dmain' + SF + ' .dcard').forEach(x => x.onclick = ev => { if (ev.target.closest('.dgc')) return; S.acc = x.dataset.a; S.ea = null; S.day = null; S.tab = 1; paint(); });
    if (V) {
      $$('#dmain' + SF + ' .vtab[data-g]').forEach(x => x.onclick = () => { S.grp = x.dataset.g; G.edit = S.grp === 'vista' && !G.view.length; try { localStorage.setItem('tm_vgrp', S.grp); } catch (e) { /* ok */ } main(); side(); });
      const ve = $('#vEd'); if (ve) ve.onclick = () => { G.edit = !(G.edit || !G.view.length); main(); side(); };
      const kb = $('#vKw'); if (kb) kb.onclick = () => { G.kwOpen = !G.kwOpen; main(); };
      const ks = $('#vKwS'); if (ks) ks.onclick = () => { $$('#dmain' + SF + ' [data-kw]').forEach(i => { const v = i.value.trim(); if (v && v !== KW0[i.dataset.kw]) G.kw[i.dataset.kw] = v; else delete G.kw[i.dataset.kw]; }); G.kwOpen = false; gSave(); main(); side(); };
      $$('#dmain' + SF + ' [data-sel]').forEach(x => { x.onclick = ev => ev.stopPropagation(); x.onchange = () => { if (x.value) G.assign[x.dataset.sel] = x.value; else delete G.assign[x.dataset.sel]; gSave(); main(); side(); }; });
      $$('#dmain' + SF + ' [data-chk]').forEach(x => x.onclick = ev => { ev.stopPropagation(); const n = x.dataset.chk, i = G.view.indexOf(n); if (i >= 0) G.view.splice(i, 1); else G.view.push(n); gSave(); main(); side(); });
    }
    const mgb = $('#dMg' + SF); if (mgb) mgb.onclick = () => { if (!S.data || !S.data.accounts.length) return; window.mg.openAll(P); S.acc = S.data.accounts[0].name; S.ea = null; S.tab = 3; paint(); };
    if (!a) return;
    if (S.ea && window.favs) { window.favs.ea.bind($('#dmain' + SF), P, a.name, S.ea, () => main(), () => { S.ea = null; S.day = null; main(); const m = $('#dmain' + SF); if (m) m.scrollTop = 0; }); return; }
    $$('#dmain' + SF + ' .eaR').forEach(r => r.onclick = () => { S.ea = r.dataset.ea; window.favs && window.favs.ea.reset(); main(); const m = $('#dmain' + SF); if (m) m.scrollTop = 0; });
    $$('#dmain' + SF + ' [data-gl]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (b.disabled) return; const p = libPlat(b.dataset.gl); if (p && window.goFicha) window.goFicha(p, b.dataset.gl); });
    $$('#dmain' + SF + ' [data-dl]').forEach(b => b.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); const u = (P === 'mt5' ? '/api/mt5' : '/api') + '/demo/csv?file=' + encodeURIComponent(a.file) + '&ea=' + encodeURIComponent(b.dataset.dl); const l = document.createElement('a'); l.href = u; l.download = ''; document.body.appendChild(l); l.click(); l.remove(); });
    $$('#dmain' + SF + ' [data-gd]').forEach(b => b.onclick = ev => { ev.stopPropagation(); S.ea = b.dataset.gd; window.favs && window.favs.ea.reset(); main(); const m = $('#dmain' + SF); if (m) m.scrollTop = 0; });
    $$('#dmain' + SF + ' .dt').forEach(x => x.onclick = () => { S.tab = +x.dataset.t; main(); });
    if (!V && S.tab === 3 && window.mg) { window.mg.bind($('#dmain' + SF), P, a); return; }
    if (V) {
      if (S.tab === 1) lineChart($('#dEq' + SF), (() => { let c = 0; const e = [0]; a.trades.forEach(t => e.push(c += t[8])); return e; })(), { dates: [null, ...a.trades.map(t => t[6])] });
      if (S.tab === 3) {
        $$('[data-p]').forEach(b => b.onclick = () => { S.period = +b.dataset.p; main(); });
        $('#oGo' + SF).onclick = () => { const d1 = readD($('#oF' + SF).value), d2 = readD($('#oT' + SF).value); if (!d1 || !d2) { if (window.toast) toast('Escribe las fechas como DD/MM/AAAA.'); return; } S.from = new Date(d1 + 'T00:00'); S.to = new Date(d2 + 'T23:59'); S.period = 0; main(); };
        return;
      }
      $$('#dmain' + SF + ' [data-dn]').forEach(b => b.onclick = () => { const [y, m, dd] = (S.day || todayStr()).split('-').map(Number), n = new Date(y, m - 1, dd + (+b.dataset.dn)); S.day = dayStr(n) > todayStr() ? todayStr() : dayStr(n); main(); });
      return;
    }
    if (S.tab === 1) {
      const sorted = a.trades; let c = 0; const eq = [0]; sorted.forEach(t => eq.push(c += t[8]));
      lineChart($('#dEq' + SF), eq, { dates: [null, ...sorted.map(t => t[6])] });
      const mm = {}; sorted.forEach(t => { const k = t[6].slice(0, 7); mm[k] = (mm[k] || 0) + t[8]; });
      const ks = Object.keys(mm).sort().slice(-24); bars($('#dMo' + SF), ks.map(k => MESN[+k.slice(5) - 1] + ' ' + k.slice(0, 4)), ks.map(k => mm[k]));
    } else {
      $$('[data-p]').forEach(b => b.onclick = () => { S.period = +b.dataset.p; main(); });
      $('#oGo' + SF).onclick = () => { const d1 = readD($('#oF' + SF).value), d2 = readD($('#oT' + SF).value); if (!d1 || !d2) { if (window.toast) toast('Escribe las fechas como DD/MM/AAAA.'); return; } S.from = new Date(d1 + 'T00:00'); S.to = new Date(d2 + 'T23:59'); S.period = 0; main(); };
    }
  }
  // ¿tiene este EA operaciones en Demo real? → null si aún no se han leído los datos
  function info(id) {
    if (!S.loaded || !S.data) return null;
    const k = String(id).replace(/\./g, '_'), acc = [];
    let n = 0, first = null, last = null;
    S.data.accounts.forEach(a => { const e = a.eas.find(x => x.id === k); if (e) { acc.push(a.name); n += e.m.n; const f = e.trades[0][6], l = e.trades[e.trades.length - 1][6]; if (!first || f < first) first = f; if (!last || l > last) last = l; } });
    const months = first ? Math.max(1, (new Date(last.slice(0, 10)) - new Date(first.slice(0, 10))) / 2629800000) : 0;
    return { accounts: acc, n, first, last, months };
  }
  return { openEA, info, boot: () => load(), repaint: () => { if (S.loaded) paint(); }, enter: () => { if (!S.loaded) paint(); load(); }, state: S };
}
window.demo4 = createDemo('mt4'); window.demo5 = createDemo('mt5'); window.demoV = createDemo('vps');
