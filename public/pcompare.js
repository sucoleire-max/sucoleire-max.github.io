// public/pcompare.js — Comparativa de portafolios: ranking, parecido (EAs y curvas), «casi iguales», comparar 2–10 y combinado.
// Solo LEE los portafolios guardados (window.portAPI); no modifica Portafolios, Fondeos ni Monte Carlo.
(function () {
  const S = { p: 'mt4', src: 'demo', acc: '', common: true, thr: 85, w: { rdd: 35, fond: 30, div: 20, stab: 15 }, sort: { k: 'score', d: -1 }, sel: [], cmp: null, fcache: {}, M: null, view: 'rank', trSrc: 'demo', ov: false, zoom: null, tr: null, sim: {}, T: { mt4: { tracks: {} }, mt5: { tracks: {} } }, memo: {}, tsave: null };
  try { const s = localStorage.getItem('fgxPortSrc'); if (s === 'bt' || s === 'demo') S.src = s; } catch (e) { /* ok */ }
  try { const j = JSON.parse(localStorage.getItem('fgxPcmpW') || 'null'); if (j && typeof j === 'object') ['rdd', 'fond', 'div', 'stab'].forEach(k => { if (isFinite(j[k]) && j[k] >= 0) S.w[k] = +j[k]; }); const t = Number(localStorage.getItem('fgxPcmpThr')); if (t >= 50 && t <= 100) S.thr = t; if (localStorage.getItem('fgxPcmpCommon') === '0') S.common = false; } catch (e) { /* ok */ }
  try { if (localStorage.getItem('fgxTrSrc') === 'bt') S.trSrc = 'bt'; } catch (e) { /* ok */ }
  const A = () => window.portAPI;
  const money = v => (v < 0 ? '-$' : '$') + f(Math.abs(v));
  const sgm = v => (v >= 0 ? '+' : '-') + f(Math.abs(v));
  const cls = v => (v >= 0 ? 'pos' : 'neg');
  const nid = id => String(id).replace(/_/g, '.');
  const PN = () => S.p.toUpperCase();
  const COL = ['#18b4ff', '#2ee6a0', '#e6b84a', '#b78bff', '#ff8a4c', '#4ce0e0', '#f06fb0', '#9ad84a', '#7a8cff', '#d4d4d4'], MAXSEL = 30;
  function colOf(i) { return i < COL.length ? COL[i] : `hsl(${(i * 47 + 20) % 360} 72% 62%)`; }
  function ltr(i) { return i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + i % 26); }
  const dayIdx = d => Math.floor(Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 864e5);
  const save = () => { try { localStorage.setItem('fgxPcmpW', JSON.stringify(S.w)); localStorage.setItem('fgxPcmpThr', S.thr); localStorage.setItem('fgxPcmpCommon', S.common ? '1' : '0'); } catch (e) { /* ok */ } };

  /* ---------- operaciones escaladas por el riesgo (igual que Portafolios y Fondeos) ---------- */
  function scaled(p) {
    const out = [];
    p.ids.forEach(id => {
      const t = A().trades(S.p, id, S.src, S.acc); if (!t.length) return;
      const l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((s, x) => s + x[1], 0) / l.length : 0;
      const r = p.risk && p.risk[id] > 0 ? p.risk[id] : A().riskDefault(S.p, id), m = aL > 0 ? r / aL : 1;
      t.forEach(x => out.push([x[0], x[1] * m, id]));
    });
    out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return out;
  }
  function metrics(tr, ids) {
    let eq = 0, pk = 0, dd = 0, w = 0, gp = 0, gl = 0; const day = {}, mon = {}, per = {};
    tr.forEach(t => { const v = t[1]; eq += v; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; if (v > 0) { w++; gp += v; } else gl -= v; const d = t[0].slice(0, 10); day[d] = (day[d] || 0) + v; mon[d.slice(0, 7)] = (mon[d.slice(0, 7)] || 0) + v; per[t[2]] = (per[t[2]] || 0) + v; });
    const mv = Object.values(mon), pos = Object.values(per).filter(v => v > 0).reduce((a, b) => a + b, 0), top = Object.values(per).length ? Math.max(...Object.values(per)) : 0;
    return {
      n: tr.length, net: eq, dd, rdd: dd > 0 ? eq / dd : (eq > 0 ? 99 : 0), wr: tr.length ? 100 * w / tr.length : 0, pf: gl > 0 ? gp / gl : (gp > 0 ? 99 : 0),
      worstDay: Math.min(0, ...Object.values(day), 0), worstMon: mv.length ? Math.min(0, ...mv) : 0, mPos: mv.filter(v => v > 0).length, mTot: mv.length, mon, day,
      conc: pos > 0 ? 100 * top / pos : 100, per, from: tr.length ? tr[0][0].slice(0, 10) : null, to: tr.length ? tr[tr.length - 1][0].slice(0, 10) : null
    };
  }

  /* ---------- seguimiento (track record): solo Demo real, de todas las cuentas ---------- */
  const base = p => (p === 'mt5' ? '/api/mt5' : '/api');
  const pad2 = n => String(n).padStart(2, '0');
  const dayOf = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const todayStr = () => dayOf(Date.now());
  const trk = () => S.T[S.p].tracks;
  const acctSize = () => { try { const v = Number(localStorage.getItem('fgxPortSize')); if (v > 0) return v; } catch (e) { /* ok */ } return 100000; };
  async function loadTrack(p) { try { const d = await api(base(p) + '/tracking'); S.T[p] = { tracks: d.tracks || {} }; } catch (e) { S.T[p] = S.T[p] || { tracks: {} }; } }
  function saveTrack() {
    clearTimeout(S.tsave); const p = S.p;
    S.tsave = setTimeout(async () => { try { await api(base(p) + '/tracking', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tracks: S.T[p].tracks }) }); } catch (e) { if (window.toast) toast('⚠ No se pudo guardar el seguimiento: ' + e.message); } }, 300);
  }
  const avgLoss = id => { const k = S.p + '|' + id; if (S.memo[k] === undefined) { const l = A().trades(S.p, id, 'demo', '').filter(x => x[1] < 0); S.memo[k] = l.length ? -l.reduce((a, x) => a + x[1], 0) / l.length : 0; } return S.memo[k]; };
  const effRisk = (risk, id) => (risk && risk[id] > 0 ? risk[id] : A().riskDefault(S.p, id));
  function scaledId(id, r, from, to) {
    const aL = avgLoss(id), m = aL > 0 ? r / aL : 1;
    return A().trades(S.p, id, 'demo', '').filter(t => { const d = t[0].slice(0, 10); return d >= from && d < to; }).map(t => [t[0], t[1] * m, id, t[3] || '']);
  }
  function segsOf(pf) {
    const e = trk()[pf.id] || {}, start = e.from || dayOf(pf.created || Date.now()), vs = e.versions || [];
    if (!vs.length) return { start, frozen: false, segs: [{ from: start, to: '9999-99-99', ids: [...pf.ids], risk: pf.risk || {} }] };
    return { start, frozen: true, segs: vs.map((v, i) => ({ from: i ? v.from : start, to: vs[i + 1] ? vs[i + 1].from : '9999-99-99', ids: v.ids, risk: v.risk || {} })) };
  }
  const sortTr = a => a.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  function trackOf(pf, ov) {
    const g = segsOf(pf), after = [], before = [], first = g.segs[0];
    g.segs.forEach(sg => sg.ids.forEach(id => { const r = ov && ov[id] > 0 ? ov[id] : effRisk(sg.risk, id); scaledId(id, r, sg.from, sg.to).forEach(t => after.push(t)); }));
    first.ids.forEach(id => { const r = ov && ov[id] > 0 ? ov[id] : effRisk(first.risk, id); scaledId(id, r, '0000-00-00', first.from).forEach(t => before.push(t)); });
    sortTr(after); sortTr(before);
    const days = Math.max(0, Math.round((Date.parse(todayStr()) - Date.parse(g.start)) / 864e5));
    return { ...g, after, before, ma: metrics(after), mb: metrics(before), days };
  }
  const avgLossBT = id => { const k = S.p + '|bt|' + id; if (S.memo[k] === undefined) { const l = A().trades(S.p, id, 'bt', '').filter(x => x[1] < 0); S.memo[k] = l.length ? -l.reduce((a, x) => a + x[1], 0) / l.length : 0; } return S.memo[k]; };
  // Track del backtest de SQX: las operaciones del backtest de cada EA con el riesgo del portafolio (versión actual)
  function trackBT(pf, ov) {
    const g = segsOf(pf), last = g.segs[g.segs.length - 1], after = [];
    last.ids.forEach(id => { const r = ov && ov[id] > 0 ? ov[id] : effRisk(last.risk, id), aL = avgLossBT(id), m = aL > 0 ? r / aL : 1; A().trades(S.p, id, 'bt', '').forEach(t => after.push([t[0], t[1] * m, id, t[3] || ''])); });
    sortTr(after);
    const start = after.length ? after[0][0].slice(0, 10) : todayStr(), days = Math.max(0, Math.round((Date.parse(todayStr()) - Date.parse(start)) / 864e5));
    return { ...g, start, after, before: [], ma: metrics(after), mb: metrics([]), days };
  }
  const soon = tk => tk.days < 14 || tk.ma.n < 10;

  /* ---------- Fondeos: reutiliza el simulador sin tocar su pantalla (se restaura su estado) ---------- */
  function fondeos(p) {
    const T = window.fond && window.fond._t; if (!T) return null;
    const key = [S.p, S.src, S.acc, p.id, p.ids.join(','), JSON.stringify(p.risk || {}), JSON.stringify(T.F.rz), T.F.cap, JSON.stringify(T.F.p1), JSON.stringify(T.F.p2)].join('|');
    if (S.fcache[key] !== undefined) return S.fcache[key];
    const F = T.F, bak = { p: F.p, src: F.src, acc: F.acc, pid: F.pid, risk: F.risk, sims: F.sims }; let res = null;
    try {
      F.p = S.p; F.src = S.src; F.acc = S.acc; F.pid = p.id; F.risk = p.risk || {}; F.sims = 0;
      const r = T.simulate(); if (r && r.H && r.H.att) res = { pass: 100 * r.H.pass / r.H.att, burn: 100 * r.H.burn / r.H.att, att: r.H.att };
    } catch (e) { res = null; } finally { Object.assign(F, bak); }
    return (S.fcache[key] = res);
  }

  /* ---------- parecido ---------- */
  function vec(tr, lo, hi) { const m = new Map(); tr.forEach(t => { const d = dayIdx(t[0]); m.set(d, (m.get(d) || 0) + t[1]); }); const out = []; for (let d = lo; d <= hi; d++) { const w = (d + 4) % 7; if (w === 0 || w === 6) continue; out.push(m.get(d) || 0); } return out; }
  function pearson(x, y) { const k = x.length; if (k < 10) return null; let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; for (let i = 0; i < k; i++) { sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; syy += y[i] * y[i]; sxy += x[i] * y[i]; } const vx = sxx - sx * sx / k, vy = syy - sy * sy / k; return vx > 0 && vy > 0 ? (sxy - sx * sy / k) / Math.sqrt(vx * vy) : null; }

  function compute() {
    const all = A().ports(S.p).filter(x => x.saved);
    const rows = all.map(p => ({ p, tr: scaled(p) })).filter(r => r.tr.length);
    const skipped = all.length - rows.length;
    let lo = null, hi = null, commonOk = false;
    if (rows.length) {
      const s = rows.map(r => r.tr[0][0].slice(0, 10)).sort().pop(), e = rows.map(r => r.tr[r.tr.length - 1][0].slice(0, 10)).sort()[0];
      if (s <= e) { commonOk = true; if (S.common) { lo = s; hi = e; } }
    }
    rows.forEach(r => { r.use = lo ? r.tr.filter(t => { const d = t[0].slice(0, 10); return d >= lo && d <= hi; }) : r.tr; r.m = metrics(r.use, r.p.ids); r.ids = new Set(r.p.ids.map(nid)); r.name = r.p.name || 'Portafolio'; });
    const valid = rows.filter(r => r.use.length >= 5);
    // diversificación interna (correlación media entre sus EAs)
    valid.forEach(r => { try { const c = A().corr(S.p, r.p.ids, S.src, S.acc); r.cavg = c ? c.avg : null; } catch (e) { r.cavg = null; } r.fd = fondeos(r.p); try { r.tk = trackOf(r.p); } catch (e) { r.tk = null; } });
    // matrices
    const n = valid.length, d0 = valid.length ? Math.min(...valid.map(r => dayIdx(r.use[0][0]))) : 0, d1 = valid.length ? Math.max(...valid.map(r => dayIdx(r.use[r.use.length - 1][0]))) : 0;
    valid.forEach(r => { r.vec = vec(r.use, d0, d1); });
    const C = valid.map(() => new Array(n).fill(null)), J = valid.map(() => new Array(n).fill(0));
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
      const inter = [...valid[i].ids].filter(x => valid[j].ids.has(x)).length, uni = new Set([...valid[i].ids, ...valid[j].ids]).size;
      J[i][j] = J[j][i] = uni ? inter / uni : 0; C[i][j] = C[j][i] = i === j ? 1 : pearson(valid[i].vec, valid[j].vec);
    }
    // score
    const mm = (arr, v) => { const a = Math.min(...arr), b = Math.max(...arr); return b > a ? 100 * (v - a) / (b - a) : 50; };
    const rd = valid.map(r => r.m.rdd);
    valid.forEach(r => {
      r.sRdd = mm(rd, r.m.rdd); r.sFond = r.fd ? r.fd.pass : 0; r.sDiv = r.cavg === null ? 0 : Math.max(0, Math.min(100, (1 - r.cavg) * 100));
      r.sStab = 0.5 * (r.m.mTot ? 100 * r.m.mPos / r.m.mTot : 0) + 0.5 * (100 - r.m.conc);
      const W = S.w, tw = W.rdd + W.fond + W.div + W.stab || 1; r.score = Math.round((r.sRdd * W.rdd + r.sFond * W.fond + r.sDiv * W.div + r.sStab * W.stab) / tw);
    });
    // casi iguales: por orden de score, cada portafolio se queda si no se parece (directamente) a otro ya elegido; si no, es «casi igual» a ese
    const near = (i, j) => (C[i][j] !== null && C[i][j] >= S.thr / 100) || J[i][j] >= S.thr / 100;
    const order = valid.map((_, i) => i).sort((x, y) => valid[y].score - valid[x].score), kept = [], gl = [];
    order.forEach(i => { const k = kept.find(j => near(i, j)); if (k === undefined) { kept.push(i); gl.push([i]); valid[i].best = true; valid[i].bestOf = i; valid[i].grp = null; } else { gl.find(g => g[0] === k).push(i); valid[i].best = false; valid[i].bestOf = k; } });
    gl.forEach(g => { if (g.length > 1) g.forEach(i => { valid[i].grp = g; }); });
    return { valid, rows, skipped, C, J, groups: gl, lo, hi, commonOk };
  }

  /* ---------- pantalla ---------- */
  const heat = v => `rgba(${Math.round(60 + 195 * v)},${Math.round(200 - 150 * v)},${Math.round(120 - 60 * v)},.78)`;
  function matrix(M, names, pct) {
    return `<div style="overflow:auto"><table class="mt" style="text-align:center"><tr><th></th>${names.map(n => `<th style="white-space:nowrap">${esc(n)}</th>`).join('')}</tr>${names.map((a, i) => `<tr><td style="text-align:left;white-space:nowrap"><b>${esc(a)}</b></td>${names.map((b, j) => { if (i === j) return '<td style="color:var(--dimmer)">·</td>'; const v = M[i][j]; if (v === null) return '<td style="color:var(--dimmer)" title="Pocos datos en común">—</td>'; const c = Math.max(0, Math.min(1, v)); return `<td style="background:${heat(c)};color:#fff;font-family:var(--mono);font-size:12px" title="${esc(a)} · ${esc(b)}">${Math.round(v * 100)}%</td>`; }).join('')}</tr>`).join('')}</table></div>`;
  }
  const colDefs = [['name', 'Portafolio'], ['nea', 'EAs'], ['net', 'Net'], ['dd', 'Max DD'], ['rdd', 'Ret/DD'], ['wr', 'WR'], ['pf', 'PF'], ['cavg', 'Corr. media', 'Correlación media entre sus EAs'], ['conc', 'Concentr.', '% del beneficio que aporta su mejor EA'], ['fp', 'Fondeos ✔/🔥', 'Aprueba / quema en el simulador de Fondeos (todo el histórico)'], ['score', 'Score'], ['tnet', 'Net desde creación', 'Operaciones reales de Demo real desde que se creó (o desde la fecha de seguimiento)'], ['trdd', 'Ret/DD desde creación']];
  const val = (r, k) => ({ name: r.name.toLowerCase(), nea: r.p.ids.length, net: r.m.net, dd: -r.m.dd, rdd: r.m.rdd, wr: r.m.wr, pf: r.m.pf, cavg: r.cavg === null ? 9 : -r.cavg, conc: -r.m.conc, fp: r.fd ? r.fd.pass - r.fd.burn : -999, score: r.score, tnet: r.tk ? r.tk.ma.net : -1e12, trdd: r.tk ? r.tk.ma.rdd : -1e12 }[k]);

  const refresh = () => (S.view === 'track' ? renderTrack() : render());
  function render() {
    const el = $('#qmain'); if (!el) return;
    if (S.view === 'track') { renderTrack(); return; }
    const D = S.M = compute(), V = D.valid, accs = A().accounts(S.p) || [];
    S.sel = S.sel.filter(id => V.some(r => r.p.id === id));
    const head = `<div class="hd"><div><div class="title">Comparativa de portafolios</div><div class="subrow"><span class="pill">${D.rows.length + D.skipped} guardados · ${PN()}</span>${D.lo ? `<span class="pill b">Periodo común: ${dm(D.lo)} → ${dm(D.hi)}</span>` : ''}</div></div></div>
    <div class="seg" id="qPlat"><div data-p="mt4" class="${S.p === 'mt4' ? 'on' : ''}">MT4</div><div data-p="mt5" class="${S.p === 'mt5' ? 'on' : ''}">MT5</div></div>
    <div class="dfilter" style="gap:14px;margin-top:10px"><span>Datos:</span><span class="seg" id="qSrc" style="margin:0"><div data-s="demo" class="${S.src === 'demo' ? 'on' : ''}">Demo real</div><div data-s="bt" class="${S.src === 'bt' ? 'on' : ''}">Backtest SQX</div></span>
      <span id="qAccW" style="${S.src === 'demo' ? '' : 'display:none'}">Cuenta: <select id="qAcc" class="in" style="width:auto;padding:5px 8px"><option value="">Todas</option>${accs.map(a => `<option ${a === S.acc ? 'selected' : ''} value="${esc(a)}">${esc(a)}</option>`).join('')}</select></span>
      <label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="Recorta todos al periodo en el que TODOS tienen datos, para que la comparación sea justa"><input type="checkbox" id="qCom" ${S.common ? 'checked' : ''}> Comparar en el periodo común</label>
      <span>Casi iguales desde: <input id="qThr" class="in" style="width:62px;padding:5px 8px" value="${S.thr}"> %</span></div>`;
    if (!V.length) { el.innerHTML = head + `<div class="empty2" style="margin-top:20px">${D.rows.length + D.skipped ? 'Ningún portafolio guardado tiene suficientes operaciones con estos datos (mínimo 5).' : 'Aún no tienes portafolios guardados en ' + PN() + '. Créalos en <b>Portafolios</b> y pulsa 💾 Guardar.'}</div>`; bindTop(el); return; }
    const sorted = V.slice().sort((a, b) => { const x = val(a, S.sort.k), y = val(b, S.sort.k); return (x < y ? -1 : x > y ? 1 : 0) * S.sort.d; });
    const multi = D.groups.filter(g => g.length > 1);
    const alert = multi.length ? `<div class="note2" style="margin:14px 0;text-align:left">⚠ <b>${multi.reduce((s, g) => s + g.length, 0)} portafolios casi iguales</b> en ${multi.length} ${multi.length === 1 ? 'grupo' : 'grupos'}: ${multi.map(g => g.map(i => '<b>' + esc(V[i].name) + '</b>').join(', ') + ' (quédate con <b>' + esc(V[g[0]].name) + '</b>)').join(' · ')}.</div>` : (V.length > 1 ? `<div class="note2" style="margin:14px 0;text-align:left;color:var(--green)">✔ Ningún portafolio es casi igual a otro (umbral ${S.thr}%).</div>` : '');
    const th = colDefs.map(([k, l, t]) => `<th ${k === 'name' ? 'style="text-align:left"' : ''} data-sk="${k}" style="cursor:pointer;${k === 'name' ? 'text-align:left' : ''}" title="${esc(t || 'Ordenar por ' + l)}">${l}${S.sort.k === k ? (S.sort.d < 0 ? ' ▼' : ' ▲') : ''}</th>`).join('');
    const medal = i => (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1);
    const tr = sorted.map((r, i) => {
      const m = r.m, g = r.grp && !r.best ? ` <span class="pill w" style="margin-left:6px" title="Casi igual a ${esc(V[r.bestOf].name)}">≈ ${esc(V[r.bestOf].name)}</span>` : '';
      return `<tr><td><input type="checkbox" data-sel="${esc(r.p.id)}" ${S.sel.includes(r.p.id) ? 'checked' : ''}></td><td>${S.sort.k === 'score' && S.sort.d < 0 ? medal(i) : i + 1}</td><td style="text-align:left;white-space:nowrap">${star(r.p.id)}<b>${esc(r.name)}</b>${g}</td><td>${r.p.ids.length}</td><td class="${cls(m.net)}">${money(m.net)}</td><td class="neg">-${money(m.dd)}</td><td style="color:var(--gold)"><b>${f(m.rdd, 2)}</b></td><td>${f(m.wr, 0)}%</td><td>${f(m.pf, 2)}</td><td class="${r.cavg === null ? '' : r.cavg < .3 ? 'pos' : r.cavg > .6 ? 'neg' : ''}">${r.cavg === null ? '—' : Math.round(r.cavg * 100) + '%'}</td><td class="${m.conc < 40 ? 'pos' : m.conc >= 70 ? 'neg' : ''}">${f(m.conc, 0)}%</td><td>${r.fd ? `<span class="pos">${f(r.fd.pass, 0)}%</span> / <span class="neg">${f(r.fd.burn, 0)}%</span>` : '—'}</td><td><b style="color:${r.score >= 75 ? '#2ee6a0' : r.score >= 55 ? '#e6b84a' : '#ff5d78'}">${r.score}</b></td>${r.tk ? `<td style="border-left:1px solid var(--line2)" class="${r.tk.ma.n ? cls(r.tk.ma.net) : ''}">${r.tk.ma.n ? money(r.tk.ma.net) : '—'}${soon(r.tk) ? ' <small title="Aún es pronto: pocos días o pocas operaciones desde la creación">⏳</small>' : ''}</td><td style="color:var(--gold)">${r.tk.ma.n ? f(r.tk.ma.rdd, 2) : '—'}</td><td><small>${r.tk.days} d · ${r.tk.ma.n} tr${r.tk.frozen ? ' 🔒' : ''}</small></td>` : '<td>—</td><td>—</td><td>—</td>'}<td><button class="btn" data-tr="${esc(r.p.id)}" style="padding:3px 9px;font-size:11px;white-space:nowrap">📈 Track record</button></td></tr>`;
    }).join('');
    const names = V.map(r => r.name);
    const wI = (k, l) => `<label style="display:flex;gap:6px;align-items:center">${l} <input class="in" data-w="${k}" style="width:56px;padding:4px 6px" value="${S.w[k]}"> %</label>`;
    el.innerHTML = head + alert + `<div class="sec">🏆 Ranking</div>
    <div class="box" style="padding:6px 10px"><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th></th><th>#</th>${th}<th>Seguimiento</th><th></th></tr>${tr}</table></div>
      <div class="hint" style="margin:10px 4px 4px">Score = Ret/DD ${S.w.rdd}% · Fondeos ${S.w.fond}% · Diversificación ${S.w.div}% · Estabilidad ${S.w.stab}% &nbsp;|&nbsp; Marca de 2 a ${MAXSEL} y pulsa <b>Comparar</b>. Todos con el riesgo de cada portafolio y${D.lo ? ' en el periodo común' : ' con todo su histórico'}. Fondeos usa todo el histórico.</div>
      <details style="margin:6px 4px"><summary style="cursor:pointer;color:var(--blue);font-size:13px">⚙ Ajustar pesos del score</summary><div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px">${wI('rdd', 'Ret/DD')}${wI('fond', 'Fondeos (% aprobados)')}${wI('div', 'Diversificación (1 − corr. media)')}${wI('stab', 'Estabilidad (meses + y concentración)')}</div></details>
      <div style="padding:8px 4px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn" id="qAll">☑ Seleccionar todo</button><button class="btn" id="qNone">☐ Deseleccionar todo</button><span class="pill b">Seleccionados <b id="qN2">${S.sel.length}</b> / ${MAXSEL}</span><button class="btn p" id="qGo">⚖ Comparar seleccionados (<span id="qN">${S.sel.length}</span>)</button> <span class="hint" id="qMsg"></span></div></div>
    ${V.length > 1 ? `<div class="sec" style="margin-top:24px">🔗 Parecido entre portafolios</div>
    <div class="grid2"><div class="box"><h4>📈 Correlación de las curvas (P&amp;L diario)</h4><div class="hint" style="margin-bottom:8px">La medida real de diversificación: rojo = ganan y pierden los mismos días</div>${matrix(D.C, names)}</div>
    <div class="box"><h4>🧩 EAs en común</h4><div class="hint" style="margin-bottom:8px">% de EAs compartidos entre los dos portafolios</div>${matrix(D.J, names)}</div></div>
    <div class="box"><h4>🧬 Grupos «casi iguales» (≥ ${S.thr}%)</h4><div style="display:flex;gap:12px;flex-wrap:wrap">${D.groups.map(g => g.length > 1 ? `<div class="chip" style="border-color:rgba(230,184,74,.6)"><b>Grupo</b> ${g.map((i, k) => esc(V[i].name) + (k === 0 ? ' ⭐' : '')).join(' · ')} <small class="gold">quédate con ${esc(V[g[0]].name)} (score ${V[g[0]].score})</small></div>` : `<div class="chip">${esc(V[g[0]].name)} <small>único${V[g[0]].cavg !== null && V[g[0]].cavg === Math.min(...V.map(x => (x.cavg === null ? 9 : x.cavg))) ? ' · el más diversificado' : ''}</small></div>`).join('')}</div></div>` : ''}
    <div id="qCmp"></div>`;
    bindTop(el);
    $$('#qmain [data-sk]').forEach(h => h.onclick = () => { const k = h.dataset.sk; S.sort = { k, d: S.sort.k === k ? -S.sort.d : (k === 'name' || k === 'nea' ? 1 : -1) }; render(); });
    $$('#qmain [data-sel]').forEach(c => c.onchange = () => { const id = c.dataset.sel; if (c.checked) { if (S.sel.length >= MAXSEL) { c.checked = false; $('#qMsg').textContent = 'Máximo ' + MAXSEL + ' portafolios a la vez.'; return; } S.sel.push(id); } else S.sel = S.sel.filter(x => x !== id); $('#qN').textContent = S.sel.length; $('#qN2').textContent = S.sel.length; $('#qMsg').textContent = ''; });
    const syncSel = () => { $$('#qmain [data-sel]').forEach(c => { c.checked = S.sel.includes(c.dataset.sel); }); $('#qN').textContent = S.sel.length; $('#qN2').textContent = S.sel.length; };
    $('#qAll').onclick = () => { const ids = sorted.map(r => r.p.id); S.sel = ids.slice(0, MAXSEL); syncSel(); $('#qMsg').textContent = ids.length > MAXSEL ? 'Hay ' + ids.length + ' portafolios: se marcaron los ' + MAXSEL + ' primeros del orden actual (máximo ' + MAXSEL + ').' : ''; };
    $('#qNone').onclick = () => { S.sel = []; syncSel(); $('#qMsg').textContent = ''; };
    $$('#qmain [data-w]').forEach(i => i.onchange = () => { const v = Number(String(i.value).replace(/[^\d.]/g, '')); if (isFinite(v)) S.w[i.dataset.w] = v; save(); render(); });
    $$('#qmain [data-tr]').forEach(b => b.onclick = () => { S.view = 'track'; S.tr = b.dataset.tr; S.sim = {}; refresh(); window.scrollTo(0, 0); });
    $('#qGo').onclick = () => { if (S.sel.length < 2) { $('#qMsg').textContent = 'Marca al menos 2 portafolios.'; return; } S.cmp = S.sel.slice(); drawCmp(); $('#qCmp').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if (S.cmp && S.cmp.every(id => V.some(r => r.p.id === id)) && S.cmp.length >= 2) drawCmp(); else S.cmp = null;
  }
  function bindTop(el) {
    $$('#qPlat div').forEach(d => d.onclick = async () => { S.p = d.dataset.p; S.sel = []; S.cmp = null; S.acc = ''; S.view = 'rank'; await enter(); });
    $$('#qSrc div').forEach(d => d.onclick = () => { S.src = d.dataset.s; try { localStorage.setItem('fgxPortSrc', S.src); } catch (e) { /* ok */ } S.cmp = null; render(); });
    const a = $('#qAcc'); if (a) a.onchange = () => { S.acc = a.value; S.cmp = null; render(); };
    const c = $('#qCom'); if (c) c.onchange = () => { S.common = c.checked; save(); render(); };
    const t = $('#qThr'); if (t) t.onchange = () => { const v = Number(String(t.value).replace(/[^\d.]/g, '')); if (v >= 50 && v <= 100) S.thr = v; save(); render(); };
  }

  /* ---------- comparar 2–4 ---------- */
  function curveSvg(series, dates, hl) {
    const W = 900, H = 300, L = 62, R = 14, T = 14, B = 26; let mn = 0, mx = 0; series.forEach(s => s.v.forEach(x => { if (x < mn) mn = x; if (x > mx) mx = x; })); if (mx === mn) mx = mn + 1;
    const X = i => L + i * (W - L - R) / Math.max(1, dates.length - 1), Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
    let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto"${window.hvReg({ W, H, L, R, Tp: T, Bt: B, n: dates.length, X, Yv: Y, series, dates, base: 0 })}>`;
    for (let q = 0; q <= 4; q++) { const v = mn + (mx - mn) * q / 4; s += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(120,170,230,.12)"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" fill="#7d92ad" font-size="11" font-family="monospace">${money(v)}</text>`; }
    if (mn < 0) s += `<line x1="${L}" x2="${W - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 3"/>`;
    s += `<text x="${L}" y="${H - 6}" fill="#7d92ad" font-size="11" font-family="monospace">${dm(dates[0])}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" fill="#7d92ad" font-size="11" font-family="monospace">${dm(dates[dates.length - 1])}</text>`;
    series.forEach(se => { s += `<path d="${se.v.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ')}" fill="none" stroke="${se.c}" stroke-width="${hl ? (se.n === hl ? 3.6 : 1.6) : (se.dash ? 3 : 2)}" ${hl && se.n !== hl ? 'stroke-opacity=".25"' : ''} ${se.dash ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>`; });
    return s + '</svg>';
  }
  function drawCmp() {
    const el = $('#qCmp'), D = S.M; if (!el || !D) return;
    const R = S.cmp.map(id => D.valid.find(r => r.p.id === id)).filter(Boolean); if (R.length < 2) { el.innerHTML = ''; return; }
    // combinado: unión de EAs (los repetidos cuentan una vez; manda el riesgo del primero que lo tiene)
    const ids = [], risk = {}; R.forEach(r => r.p.ids.forEach(id => { if (!ids.includes(id)) { ids.push(id); if (r.p.risk && r.p.risk[id] > 0) risk[id] = r.p.risk[id]; } }));
    let ctr = scaled({ ids, risk }); if (D.lo) ctr = ctr.filter(t => { const d = t[0].slice(0, 10); return d >= D.lo && d <= D.hi; });
    const cm = metrics(ctr, ids), best = R.reduce((a, r) => (r.m.rdd > a ? r.m.rdd : a), 0), gain = best > 0 ? 100 * (cm.rdd / best - 1) : 0, bestDD = Math.min(...R.map(r => r.m.dd));
    // curvas sobre las fechas con operaciones (de cualquiera)
    const dset = new Set(); R.forEach(r => r.use.forEach(t => dset.add(t[0].slice(0, 10)))); ctr.forEach(t => dset.add(t[0].slice(0, 10)));
    const dates = [...dset].sort();
    const curve = tr => { const by = {}; tr.forEach(t => { const d = t[0].slice(0, 10); by[d] = (by[d] || 0) + t[1]; }); let e = 0; return dates.map(d => (e += by[d] || 0)); };
    const series = R.map((r, i) => ({ n: r.name, c: colOf(i), v: curve(r.use) })); series.push({ n: 'Combinado', c: '#ff7ad9', v: curve(ctr), dash: true });
    const qser = series.map((x, i) => ({ id: x.n, name: x.n, color: x.c, v: x.v, dash: x.dash, m: i < R.length ? R[i].m : cm, score: i < R.length ? R[i].score : null, noRank: i >= R.length }));
    const months = [...new Set(R.flatMap(r => Object.keys(r.m.mon)))].sort();
    const row = (l, fn) => `<tr><td style="text-align:left">${l}</td>${R.map(fn).join('')}</tr>`;
    const heads = R.map((r, i) => `<th style="color:${colOf(i)}">${esc(r.name)}</th>`).join('');
    // EAs: pertenencia
    const allIds = []; R.forEach(r => r.p.ids.forEach(id => { if (!allIds.includes(id)) allIds.push(id); }));
    const eaChips = allIds.map(id => { const in_ = R.map((r, i) => (r.p.ids.includes(id) ? ltr(i) : null)).filter(Boolean), shared = in_.length > 1, meta = A().meta(S.p, id) || {};
      return `<span style="${shared ? 'border-color:rgba(24,180,255,.7)' : ''}">${esc(id)}${meta.asset ? ' · ' + esc(meta.asset) : ''} <i style="font-style:normal;opacity:.65">${shared ? in_.join('·') : 'solo ' + in_[0]}</i><button class="gbtn" data-ql="${esc(id)}" title="Ver la ficha en la Librería">📚</button><button class="gbtn" data-qd="${esc(id)}" title="Ver este EA en Demo Real">📈</button></span>`; }).join('');
    const pairTxt = (() => { const o = []; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = D.valid.indexOf(R[i]), b = D.valid.indexOf(R[j]), c = D.C[a][b]; o.push(`${esc(R[i].name)} y ${esc(R[j].name)}: corr. ${c === null ? '—' : Math.round(c * 100) + '%'}, ${Math.round(D.J[a][b] * 100)}% EAs en común`); } return o.join(' · '); })();
    el.innerHTML = `<div class="sec" style="margin-top:28px">⚖ Comparando: ${R.map(r => esc(r.name)).join(' · ')}</div>
    <div class="box"><h4>Curvas de equity (riesgo de cada portafolio${D.lo ? ', periodo común' : ''}) · ${R.length} portafolios</h4><div id="qChart"></div></div>
    <div class="grid2" style="grid-template-columns:1fr">    <div class="box"><h4>🧪 ¿Y si los juntas?</h4><div class="cards" style="grid-template-columns:1fr 1fr;gap:8px"><div class="card"><div class="k">Net combinado</div><div class="v ${cls(cm.net)}" style="font-size:18px">${money(cm.net)}</div></div><div class="card"><div class="k">Max DD combinado</div><div class="v neg" style="font-size:18px">-${money(cm.dd)}</div></div><div class="card"><div class="k">Ret/DD</div><div class="v" style="font-size:18px;color:var(--gold)">${f(cm.rdd, 2)}</div></div><div class="card"><div class="k">Ret/DD vs el mejor</div><div class="v ${cls(gain)}" style="font-size:18px">${gain >= 0 ? '+' : ''}${f(gain, 0)}%</div></div></div>
    <div class="hint" style="margin-top:10px;line-height:1.6">Unión de ${ids.length} EAs distintos (los repetidos cuentan una vez). El DD combinado es ${cm.dd < bestDD ? '<b class="pos">menor</b>' : '<b class="neg">mayor</b>'} que el menor DD individual (${money(bestDD)}): ${cm.dd < bestDD ? 'sí se diversifican.' : 'juntarlos no baja el DD.'}<br>${pairTxt}</div></div></div>
    <div class="grid2"><div class="box"><h4>📊 Métricas lado a lado</h4><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th></th>${heads}</tr>
      ${row('Net', r => `<td class="${cls(r.m.net)}">${money(r.m.net)}</td>`)}${row('Max DD', r => `<td class="neg">-${money(r.m.dd)}</td>`)}${row('Ret/DD', r => `<td style="color:var(--gold)">${f(r.m.rdd, 2)}</td>`)}${row('Win rate', r => `<td>${f(r.m.wr, 0)}%</td>`)}${row('Profit factor', r => `<td>${f(r.m.pf, 2)}</td>`)}${row('Peor día', r => `<td class="neg">${money(r.m.worstDay)}</td>`)}${row('Peor mes', r => `<td class="neg">${money(r.m.worstMon)}</td>`)}${row('Meses positivos', r => `<td>${r.m.mPos} / ${r.m.mTot}</td>`)}${row('Concentración', r => `<td>${f(r.m.conc, 0)}%</td>`)}${row('Fondeos ✔/🔥', r => `<td>${r.fd ? `<span class="pos">${f(r.fd.pass, 0)}%</span> / <span class="neg">${f(r.fd.burn, 0)}%</span>` : '—'}</td>`)}${row('Score', r => `<td><b>${r.score}</b></td>`)}</table></div></div>
    <div class="box"><h4>📅 P&amp;L mensual lado a lado</h4><div style="overflow:auto;max-height:420px"><table class="mt" style="text-align:center"><tr><th>Mes</th>${heads}</tr>${months.map(mo => `<tr><td style="text-align:left"><b>${mnum(mo)}</b></td>${R.map(r => { const v = r.m.mon[mo]; return v === undefined ? '<td style="color:var(--dimmer)">—</td>' : `<td class="${cls(v)}">${sgm(v)}</td>`; }).join('')}</tr>`).join('')}</table></div></div></div>
    <div class="box"><h4>🧩 Qué EAs tiene cada uno</h4><div class="chips">${eaChips}</div><div class="hint">${R.map((r, i) => `<b style="color:${colOf(i)}">${ltr(i)}</b> = ${esc(r.name)}`).join(' · ')} · azul = compartidos</div></div>`;
    window.qchart.mount($('#qChart'), { dates, series: qser, capital: acctSize(), legend: 'table', rankKey: 0, title: 'comparativa_' + S.p, legendCols: [{ h: 'Score', sort: x => x.score, fn: x => (x.score === null || x.score === undefined ? '—' : `<b>${x.score}</b>`) }, { h: 'Ret/DD', sort: x => x.m.rdd, fn: x => `<b style="color:var(--gold)">${f(x.m.rdd, 2)}</b>` }, { h: 'Net', sort: x => x.m.net, fn: x => `<span class="${cls(x.m.net)}">${money(x.m.net)}</span>` }, { h: 'Max DD', sort: x => -x.m.dd, fn: x => `<span class="neg">-${money(x.m.dd)}</span>` }] });
  }
  // botones 📚 / 📈 de la comparativa
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ql],[data-qd]'); if (!b || !b.closest('#v-pcmp')) return;
    ev.stopPropagation(); ev.preventDefault();
    if (b.dataset.ql) { if (window.goFicha) window.goFicha(S.p, b.dataset.ql); return; }
    const d = S.p === 'mt5' ? window.demo5 : window.demo4; if (!d || !d.openEA) { if (window.toast) toast('Demo Real no está configurado para ' + PN()); return; }
    d.openEA(b.dataset.qd, S.view === 'track' ? '' : (S.src === 'demo' ? S.acc : ''));
  }, true);

  /* ---------- vista Track record ---------- */
  function trCurve(before, after, simAfter, startDay, dem) {
    const all = sortTr(before.concat(after)), allS = simAfter ? sortTr(simAfter.slice()) : null;
    const dset = new Set(); all.forEach(t => dset.add(t[0].slice(0, 10))); if (allS) allS.forEach(t => dset.add(t[0].slice(0, 10)));
    if (dem) dem.forEach(t => dset.add(t[0].slice(0, 10))); dset.add(startDay); const dates = [...dset].sort();
    const cum = tr => { const by = {}; tr.forEach(t => { const d = t[0].slice(0, 10); by[d] = (by[d] || 0) + t[1]; }); let e = 0; return dates.map(d => (e += by[d] || 0)); };
    const o = cum(all); let d = null;
    if (dem && dem.length && all.length) { const le = dates.indexOf(all[all.length - 1][0].slice(0, 10)); for (let k = le + 1; k < o.length; k++) o[k] = null; }   // el backtest acaba donde acaba
    if (dem && dem.length) { const dc = cum(dem), d0 = dem.reduce((m, t) => (t[0].slice(0, 10) < m ? t[0].slice(0, 10) : m), '9999'), i = dates.indexOf(d0), off = i > 0 ? o[i - 1] : 0; d = dc.map((v, k) => (k < i ? null : v + off)); }
    return { dates, o, s: allS ? cum(allS) : null, d, i0: dates.indexOf(startDay) };
  }
  function trSvg(C, startDay, noStart, zoom) {
    const W = 820, H = 260, L = 52, R = 10, T = 14, B = 24, N = C.dates.length;
    // tramo visible (zoom): índices za..zb
    let za = 0, zb = N - 1;
    if (zoom) { const a = C.dates.findIndex(d => d >= zoom.a), bi = C.dates.length - 1 - [...C.dates].reverse().findIndex(d => d <= zoom.b); if (a >= 0 && bi > a) { za = a; zb = bi; } }
    const zoomed = za > 0 || zb < N - 1, n = zb - za + 1;
    let mn = zoomed ? Infinity : 0, mx = zoomed ? -Infinity : 0;
    [C.o, C.s, C.d].forEach(a => a && a.slice(za, zb + 1).forEach(v => { if (v !== null && v < mn) mn = v; if (v !== null && v > mx) mx = v; })); if (!isFinite(mn)) { mn = 0; mx = 1; } if (mx === mn) mx = mn + 1;
    if (zoomed) { const pd = (mx - mn) * .06; mn -= pd; mx += pd; }
    const X = i => L + (i - za) * (W - L - R) / Math.max(1, n - 1), Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
    const kf = v => (Math.abs(v) >= 1000 ? (v < 0 ? '-' : '') + '$' + f(Math.abs(v) / 1000, 1) + 'k' : money(v));
    const pts = (a, i, j) => { i = Math.max(i, za); j = Math.min(j, zb); return a.slice(i, j + 1).map((v, k) => (k ? 'L' : 'M') + X(i + k).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' '); };
    let oEnd = N - 1; while (oEnd > 0 && C.o[oEnd] === null) oEnd--; const zbo = Math.min(zb, oEnd);
    const base = H - B, i0 = Math.max(C.i0, za), xs = X(i0), sl = a => (a ? a.slice(za, zb + 1) : a);
    let s = `<svg viewBox="0 0 ${W} ${H}" id="trChart" data-za="${za}" data-zb="${zb}" style="width:100%;height:auto;display:block;cursor:crosshair;user-select:none"${window.hvReg({ W, H, L, R, Tp: T, Bt: B, n, X: k => X(k + za), Yv: Y, dates: C.dates.slice(za, zb + 1), series: [{ n: C.s ? 'Original' : (C.d ? 'Backtest SQX' : 'Equity'), c: '#18b4ff', v: sl(C.o) }].concat(C.d ? [{ n: 'Demo real', c: '#e6b84a', v: sl(C.d) }] : []).concat(C.s ? [{ n: 'Simulado', c: '#ff7ad9', v: sl(C.s) }] : []) })}><defs><linearGradient id="trg1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#18b4ff" stop-opacity=".35"/><stop offset="1" stop-color="#18b4ff" stop-opacity="0"/></linearGradient><clipPath id="trclip"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath></defs>`;
    for (let q = 0; q <= 3; q++) { const v = mn + (mx - mn) * q / 3; s += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(120,170,230,.10)"/><text x="${L - 8}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" fill="#6f86a3" font-size="9" font-family="monospace">${kf(v)}</text>`; }
    s += '<g clip-path="url(#trclip)">';
    if (C.i0 > za) s += `<path d="${pts(C.o, 0, C.i0)} L${xs.toFixed(1)} ${base} L${L} ${base} Z" fill="rgba(120,140,170,.10)"/><path d="${pts(C.o, 0, C.i0)}" fill="none" stroke="#6f86a3" stroke-width="1.6" stroke-linejoin="round"/>`;
    if (zbo > i0) s += `<rect x="${xs.toFixed(1)}" y="${T}" width="${(W - R - xs).toFixed(1)}" height="${H - T - B}" fill="rgba(24,180,255,.05)"/><path d="${pts(C.o, i0, zbo)} L${X(zbo).toFixed(1)} ${base} L${xs.toFixed(1)} ${base} Z" fill="url(#trg1)"/><path d="${pts(C.o, i0, zbo)}" fill="none" stroke="#18b4ff" stroke-width="2.2" stroke-linejoin="round"/>`;
    if (C.s && n > 1) s += `<path d="${pts(C.s, 0, N - 1)}" fill="none" stroke="#ff7ad9" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/>`;
    if (C.d) { const seg = []; let first = null; C.d.forEach((v, i) => { if (v !== null && i >= za && i <= zb) { if (first === null) first = [i, v]; seg.push((seg.length ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)); } }); s += `<path d="${seg.join(' ')}" fill="none" stroke="#e6b84a" stroke-width="2.6" stroke-linejoin="round"/>`; if (first) s += `<circle cx="${X(first[0]).toFixed(1)}" cy="${Y(first[1]).toFixed(1)}" r="4" fill="#e6b84a" stroke="#0b0f1c" stroke-width="1.5"/>`; }
    s += '</g>';
    const ends = `<text x="${L}" y="${H - 7}" fill="#6f86a3" font-size="9" font-family="monospace">${dm(C.dates[za])}</text><text x="${W - R}" y="${H - 7}" text-anchor="end" fill="#6f86a3" font-size="9" font-family="monospace">${dm(C.dates[zb])}</text>`;
    if (noStart || C.i0 < za || C.i0 > zb) return s + ends + '</svg>';
    const lbl = 'Inicio ' + dm(startDay), lw = lbl.length * 5.8 + 16, lx = Math.min(Math.max(xs, L + lw / 2), W - R - lw / 2);
    s += `<line x1="${xs.toFixed(1)}" x2="${xs.toFixed(1)}" y1="${T + 14}" y2="${base}" stroke="#e6b84a" stroke-dasharray="4 4"/><rect x="${(lx - lw / 2).toFixed(1)}" y="${T - 2}" width="${lw.toFixed(1)}" height="16" rx="8" fill="#2a2412" stroke="#e6b84a"/><text x="${lx.toFixed(1)}" y="${T + 9}" text-anchor="middle" fill="#e6b84a" font-size="9" font-family="monospace">${lbl}</text>`;
    return s + ends + '</svg>';
  }
  // controles de zoom: botones de tramo + arrastrar sobre la gráfica
  function zoomBar(C, zoom, demoFrom) {
    const last = C.dates[C.dates.length - 1], back = d => { const t = new Date(Date.parse(last + 'T00:00:00Z') - d * 864e5).toISOString().slice(0, 10); return C.dates.find(x => x >= t) || C.dates[0]; };
    const presets = [['Todo', null], ...(demoFrom ? [['Solo Demo real', demoFrom]] : []), ['1 año', back(365)], ['6 meses', back(182)], ['3 meses', back(91)], ['1 mes', back(30)]];
    const on = k => (k === null ? !zoom : zoom && zoom.a === presets.find(p => p[0] === k)[1]);
    return `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:2px 0 8px"><span class="hint">🔍 Acercar:</span>${presets.map(([l, a]) => `<button class="btn sm ${!zoom && a === null || (zoom && a && zoom.a === a && zoom.b === last) ? 'p' : ''}" data-zp="${a || ''}">${l}</button>`).join('')}<span class="hint" style="margin-left:6px">o arrastra sobre la gráfica · doble clic para quitar el zoom</span>${zoom ? `<span class="pill b" style="margin-left:auto">${dm(zoom.a)} → ${dm(zoom.b)}</span>` : ''}</div>`;
  }
  function barsSvg(months) {
    const W = 900, H = 160, L = 62, R = 14, T = 12, B = 38; if (!months.length) return '';
    const mx = Math.max(1, ...months.map(m => Math.abs(m.pnl))), zero = T + (H - T - B) / 2, bw = (W - L - R) / months.length;
    let s = `<svg viewBox="0 0 ${W} ${H}" style="width:62%;max-height:110px;height:auto;display:block;margin:0 auto"><line x1="${L}" x2="${W - R}" y1="${zero}" y2="${zero}" stroke="rgba(255,255,255,.25)"/>`;
    months.forEach((m, i) => { const h = (H - T - B) / 2 * Math.abs(m.pnl) / mx, x = L + i * bw + bw * .18, c = m.pnl >= 0 ? '#2ee6a0' : '#ff5d78'; s += `<rect x="${x.toFixed(1)}" y="${(m.pnl >= 0 ? zero - h : zero).toFixed(1)}" width="${(bw * .64).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="3" fill="${c}" ${m.open ? 'fill-opacity=".55"' : ''}/><text x="${(x + bw * .32).toFixed(1)}" y="${H - 22}" text-anchor="middle" fill="#7d92ad" font-size="11" font-family="monospace">${months.length > 24 ? '' : m.k.slice(5)}</text>${i === 0 || m.k.slice(5) === '01' ? `<text x="${(x + bw * .32).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#9db0c8" font-size="11" font-family="monospace">${m.k.slice(0, 4)}</text>` : ''}`; });
    return s + '</svg>';
  }
  function renderTrack() {
    const el = $('#qmain'); if (!el) return;
    const pf = A().ports(S.p).find(x => x.id === S.tr && x.saved);
    if (!pf) { S.view = 'rank'; render(); return; }
    const sim = S.sim[pf.id] || (S.sim[pf.id] = {}), bt = S.trSrc === 'bt', tk = bt ? trackBT(pf) : trackOf(pf), g = segsOf(pf), last = g.segs[g.segs.length - 1];
    const eff = id => effRisk(last.risk, id), edited = Object.keys(sim).length > 0, tks = edited ? (bt ? trackBT(pf, sim) : trackOf(pf, sim)) : null, tkV = tks || tk;
    S.full = S.full || {}; const full = bt || !!S.full[pf.id], fAll0 = sortTr(tk.before.concat(tk.after)), fAll = tks ? sortTr(tks.before.concat(tks.after)) : fAll0, firstDay = fAll.length ? fAll[0][0].slice(0, 10) : null;
    const vAll = full ? fAll : tkV.after, ma = full ? metrics(fAll) : tkV.ma, maO = tks ? (full ? metrics(fAll0) : tk.ma) : ma, vStart = full && firstDay ? firstDay : tk.start, size = acctSize(), today = todayStr(), curM = today.slice(0, 7);
    // EAs presentes en el seguimiento
    const ids = []; g.segs.forEach(sg => sg.ids.forEach(id => { if (!ids.includes(id)) ids.push(id); }));
    // mes a mes
    const mm = {}; vAll.forEach(t => { const d = t[0].slice(0, 10), k = d.slice(0, 7), o = mm[k] = mm[k] || { pnl: 0, n: 0, w: 0, l: 0, s: 0, days: {}, per: {} }; o.pnl += t[1]; o.n++; if (t[3] === 'L') o.l++; else if (t[3] === 'S') o.s++; if (t[1] > 0) o.w++; o.days[d] = (o.days[d] || 0) + t[1]; o.per[t[2]] = (o.per[t[2]] || 0) + t[1]; });
    const months = []; { let [y, m] = vStart.slice(0, 7).split('-').map(Number); const [y1, m1] = curM.split('-').map(Number); while (y < y1 || (y === y1 && m <= m1)) { const k = y + '-' + pad2(m), o = mm[k] || { pnl: 0, n: 0, w: 0, l: 0, s: 0, days: {}, per: {} }; months.push({ k, ...o, worst: Math.min(0, ...Object.values(o.days)), open: k === curM }); m++; if (m > 12) { m = 1; y++; } } }
    const tot = { pnl: ma.net, n: ma.n, w: ma.wr, worst: ma.worstDay };
    const yearsOf = [...new Set(months.map(m => m.k.slice(0, 4)))];
    const agg = ms => { const days = {}, per = {}; let pnl = 0, n = 0, w = 0, l = 0, s = 0; ms.forEach(m => { pnl += m.pnl; n += m.n; w += m.w; l += m.l; s += m.s; Object.entries(m.days).forEach(([d, v]) => { days[d] = (days[d] || 0) + v; }); Object.entries(m.per).forEach(([k, v]) => { per[k] = (per[k] || 0) + v; }); }); return { pnl, n, w, l, s, worst: Math.min(0, ...Object.values(days)), per }; };
    const ls = (k, n) => (n ? `<td>${k} <small style="color:var(--dimmer)">${f(100 * k / n, 0)}%</small></td>` : '<td>—</td>');
    const monthRows = byEA => { let out = ''; const cellEA = (v, b) => (v === undefined ? '<td style="color:var(--dimmer)">—</td>' : `<td class="${cls(v)}">${b ? '<b>' + sgm(v) + '</b>' : sgm(v)}</td>`);
      const line = (label, m, tot) => (byEA
        ? `<tr ${tot ? 'style="border-top:1px solid var(--line2);background:rgba(24,180,255,.06)"' : ''}><td style="text-align:left">${label}</td>${ids.map(i => cellEA(m.per[i], tot)).join('')}<td class="${m.n ? cls(m.pnl) : ''}">${m.n ? (tot ? '<b>' : '') + sgm(m.pnl) + (tot ? '</b>' : '') : '—'}</td></tr>`
        : `<tr ${tot ? 'style="border-top:1px solid var(--line2);background:rgba(24,180,255,.06)"' : ''}><td style="text-align:left">${label}</td><td class="${m.n ? cls(m.pnl) : ''}">${m.n ? (tot ? '<b>' : '') + sgm(m.pnl) + (tot ? '</b>' : '') : '—'}</td><td class="${m.n ? cls(m.pnl) : ''}">${m.n ? f(100 * m.pnl / size, 2) + '%' : '—'}</td><td>${m.n}</td>${ls(m.l, m.n)}${ls(m.s, m.n)}<td>${m.n ? f(100 * m.w / m.n, 0) + '%' : '—'}</td><td class="${m.n ? 'neg' : ''}">${m.n ? money(m.worst) : '—'}</td></tr>`);
      yearsOf.forEach(y => { const ms = months.filter(m => m.k.startsWith(y)); ms.forEach(m => { out += line(`<b>${mnum(m.k)}</b>${m.open ? ' <small class="gold">en curso</small>' : ''}`, m, false); }); out += line(`<b>Total ${y}</b>`, agg(ms), true); });
      if (yearsOf.length > 1) out += line('<b>TOTAL</b>', agg(months), true); return out; };
    // curva
    const dem = bt && S.ov ? (() => { const d = trackOf(pf, edited ? sim : undefined); return d.before.concat(d.after); })() : null;
    const C = trCurve(tk.before, tk.after, tks ? tks.before.concat(tks.after) : null, tk.start, dem);
    if (S.zoomKey !== pf.id + '|' + S.trSrc) { S.zoom = null; S.zoomKey = pf.id + '|' + S.trSrc; }
    const zm = S.zoom && S.zoom.a >= C.dates[0] && S.zoom.b <= C.dates[C.dates.length - 1] ? S.zoom : null;
    const demoFrom = C.d ? C.dates[C.d.findIndex(v => v !== null)] : null;
    const pfOf = id => { const l = vAll.filter(t => t[2] === id); let gp = 0, gl = 0; l.forEach(t => (t[1] > 0 ? (gp += t[1]) : (gl -= t[1]))); return { n: l.length, pf: gl > 0 ? gp / gl : gp > 0 ? 99 : 0 }; };
    const mism = g.frozen && (new Set(pf.ids).size !== new Set(last.ids).size || pf.ids.some(i => !last.ids.includes(i)));
    const vers = g.segs.map((sg, i) => `<span class="chip"><b>v${i + 1}</b> desde ${dm(sg.from)} <small>${sg.ids.length} EAs</small></span>`).join('');
    const minNew = dm(last.from);
    const headCard = (k, v, c, x) => `<div class="card ${x || ''}"><div class="k">${k}</div><div class="v ${c || ''}" style="${x ? '' : 'font-size:20px'}">${v}</div></div>`;
    const dif = (a, b, fmt, good) => `<td class="${good ? 'pos' : 'neg'}">${fmt(b)}</td>`;
    el.innerHTML = `<div style="margin-bottom:10px"><button class="btn" id="qBack">← Volver a la comparativa</button></div>
    <div class="hd"><div><div class="title">${star(pf.id)} Track record · ${esc(pf.name)}</div><div class="subrow"><span class="seg" id="qTs" style="margin:0 6px 0 0"><div data-s="demo" class="${bt ? '' : 'on'}">🖥 Demo real</div><div data-s="bt" class="${bt ? 'on' : ''}">📚 Track SQX</div></span>${bt ? '<span class="pill b">Backtest SQX · riesgos del portafolio</span>' : '<span class="pill b">Solo Demo real · todas las cuentas</span>'}${bt ? '' : g.frozen ? `<span class="pill g">🔒 Congelado · v${g.segs.length} desde ${dm(last.from)}</span>` : '<span class="pill w" title="Sin congelar: sigue los cambios que hagas al portafolio en Portafolios">🔓 Sin congelar</span>'}${bt ? `<span class="pill">Backtest desde ${dm(tk.start)}</span>` : `<span class="pill">Seguimiento desde <input type="text" class="dti" inputmode="numeric" maxlength="10" placeholder="DD/MM/AAAA" id="qFrom" value="${dm(tk.start)}" style="background:transparent;border:0;color:inherit;font:inherit;width:92px;text-align:center"></span>`}${edited ? '<span class="pill" style="border-color:#ff7ad9;color:#ff9be4;background:rgba(255,122,217,.10)">🧪 SIMULADO</span>' : ''}<span class="pill ${!bt && soon(tk) ? 'w' : ''}">${tk.days} días · ${ma.n} trades${!bt && soon(tk) ? ' · ⏳ aún es pronto' : ''}</span></div></div></div>
    ${edited ? `<div id="qSimBan" style="margin:0 0 12px;padding:12px 16px;border:1px solid #ff7ad9;border-radius:12px;background:rgba(255,122,217,.08);box-shadow:0 0 22px rgba(255,122,217,.14);display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:260px;line-height:1.55"><b style="color:#ff9be4">🧪 MODO SIMULADO</b> · Todos los números de esta página están recalculados con otros riesgos <b>desde la primera operación</b>. Nada está guardado.<div style="font-size:12px;color:var(--dim);margin-top:3px">${Object.entries(sim).map(([id, v]) => `<span style="font-family:var(--mono)">${esc(id)}</span>: $${f(eff(id), 0)} → <b style="color:#ff9be4">$${f(v, 0)}</b>`).join(' &nbsp;·&nbsp; ')}</div></div><button class="btn" id="qResetSim2">↺ Volver al original</button></div>` : ''}
    <div style="margin:0 0 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${bt ? `<button class="btn ${S.ov ? 'p' : ''}" id="qOv">${S.ov ? '✔ Demo real encima del backtest' : '➕ Ver Demo real encima del backtest'}</button><span class="hint">${S.ov ? 'La línea dorada es la demo real desde que empezó el seguimiento, colocada sobre el backtest en ese día.' : 'Muestra si la demo va como prometía el backtest.'}</span>` : ''}<button class="btn ${full ? 'p' : ''}" id="qFull" style="${bt ? 'display:none' : ''}">${full ? '✔ Viendo desde las primeras operaciones' : '⏮ Ver desde las primeras operaciones'}</button>${full && !bt ? (firstDay ? `<span class="hint">Primera operación: <b>${dm(firstDay)}</b> · el seguimiento real empieza el <b style="color:#e6b84a">${dm(tk.start)}</b> (línea amarilla). Es solo una vista: no cambia tu fecha guardada.</span>` : '<span class="hint">Aún no hay operaciones.</span>') : ''}</div>
    ${bt ? '<div class="note2" style="margin:0 0 14px;text-align:left">Lo que <b>habría hecho este portafolio en el backtest de SQX</b>, con las operaciones de cada EA y el riesgo del portafolio. Es todo historia de backtest: no hay fecha de inicio real.</div>' : ''}<div class="note2" style="margin:0 0 14px;text-align:left;${bt ? 'display:none' : ''}">Lo que habría hecho este portafolio <b>desde que lo creaste</b>, con las operaciones reales ya cerradas de cada EA en Demo real y el riesgo del portafolio. Antes de esa fecha es solo histórico: elegiste esos EAs sabiendo que iban bien.</div>
    ${mism && !bt ? `<div class="bn warn" style="margin-bottom:12px">Has cambiado los EAs del portafolio en <b>Portafolios</b>. El seguimiento sigue con la composición congelada (${last.ids.length} EAs). <button class="btn" id="qNewComp" style="margin-left:8px">🔒 Congelar la nueva composición desde hoy</button></div>` : ''}
    <div class="cards" style="grid-template-columns:repeat(6,1fr)">${headCard(full ? 'Net desde 1ª operación' : 'Net desde inicio', ma.n ? money(ma.net) : '—', ma.n ? cls(ma.net) : '', 'hero ' + (ma.net >= 0 ? 'pos' : 'neg'))}${headCard('Max DD', ma.n ? '-' + money(ma.dd) : '—', 'neg')}${headCard('Ret/DD', ma.n ? f(ma.rdd, 2) : '—', '')}${headCard('Win rate', ma.n ? f(ma.wr, 0) + '%' : '—', '')}${headCard('Peor día', ma.n ? money(ma.worstDay) : '—', 'neg')}${bt ? headCard('Periodo SQX', ma.n ? dm(tk.start) + ' → ' + dm(ma.to) : '—', '') : headCard(full ? 'Seguimiento real' : 'Antes del inicio', full ? (tkV.ma.n ? 'Net ' + sgm(tkV.ma.net) : '—') : (tkV.mb.n ? 'Ret/DD ' + f(tkV.mb.rdd, 2) : '—'), '')}</div>
    ${ma.n ? '' : bt ? '<div class="empty2" style="margin-bottom:14px">Este portafolio no tiene operaciones de backtest en la Librería (¿EAs sin backtest cargado?).</div>' : `<div class="empty2" style="margin-bottom:14px">Todavía no hay operaciones cerradas desde el ${dm(tk.start)}. Aparecerán solas cuando los EAs cierren trades en Demo real.</div>`}
    <div class="grid2 trg"><div class="box"><h4>Curva de equity</h4><div id="qTrQ"></div></div>
    <div class="box"><h4>🧪 Original frente a simulación</h4>${edited ? `<table class="mt" style="text-align:center"><tr><th></th><th>Original</th><th style="color:#ff7ad9">Simulado</th></tr>
      <tr><td style="text-align:left">Net</td><td class="${cls(maO.net)}">${money(maO.net)}</td><td class="${cls(ma.net)}">${money(ma.net)}</td></tr><tr><td style="text-align:left">Max DD</td><td class="neg">-${money(maO.dd)}</td><td class="neg">-${money(ma.dd)}</td></tr><tr><td style="text-align:left">Ret/DD</td><td style="color:var(--gold)">${f(maO.rdd, 2)}</td><td style="color:var(--gold)">${f(ma.rdd, 2)}</td></tr><tr><td style="text-align:left">Peor día</td><td class="neg">${money(maO.worstDay)}</td><td class="neg">${money(ma.worstDay)}</td></tr></table>
      <div class="hint" style="margin:10px 0;line-height:1.5">Toda la página está recalculada con esos riesgos <b>desde la primera operación</b> («¿y si hubiera usado esto?»). Al guardar la versión, valen <b>desde la fecha que elijas</b>; lo anterior no cambia.</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${bt ? '' : `<span class="hint">Desde:</span>${dateInp('qVerDate', today)}<button class="btn p" id="qSaveVer">💾 Guardar como versión nueva</button>`}<button class="btn" id="qResetSim">↺ Volver al original</button></div>` : '<div class="hint" style="line-height:1.6">Cambia el riesgo de un EA en la tabla de abajo y verás aquí cómo habría ido con ese riesgo, frente al original. Nada se guarda hasta que pulses «Guardar como versión nueva».</div>'}
      <div style="margin-top:12px;display:${bt ? 'none' : 'flex'};gap:8px;flex-wrap:wrap">${g.frozen ? '<button class="btn" id="qUnfreeze">🔓 Descongelar</button>' : '<button class="btn p" id="qFreeze">🔒 Congelar composición</button>'}</div>
      <div class="hint" style="margin-top:8px;line-height:1.5;${bt ? 'display:none' : ''}">${g.frozen ? 'Congelado: aunque cambies EAs o riesgos en Portafolios, este seguimiento mantiene su receta. Versiones:' : 'Congelar fija ahora qué EAs y qué riesgos tiene, para que cambios futuros en Portafolios no alteren este track record.'}</div>${g.frozen ? `<div class="chips" style="margin-top:6px">${vers}</div>` : ''}</div></div>
    <div class="box"><h4>📅 Mes a mes ${full ? 'desde la primera operación' : 'desde el inicio'}</h4><div style="margin:4px 0 10px">${barsSvg(months)}</div><div style="overflow:auto"><table class="mt" style="text-align:center;max-width:1000px;margin:0 auto"><tr><th style="text-align:left">Mes</th><th>P&amp;L</th><th>% cuenta</th><th>Trades</th><th>Largos</th><th>Cortos</th><th>Win rate</th><th>Peor día</th></tr>${monthRows(false)}</table></div>
      <div class="hint" style="margin-top:6px">% sobre una cuenta de ${money(size)} (el tamaño de Portafolios). Solo operaciones cerradas. Cada año acaba con su fila de total.${(() => { const u = vAll.filter(t => t[3] !== 'L' && t[3] !== 'S').length; return u ? ` ${u} operaciones sin tipo (compra/venta) no entran en Largos/Cortos.` : ''; })()}</div>
      <details style="margin-top:10px"><summary style="cursor:pointer;color:var(--blue);font-size:13px">🔎 Ver el detalle mes a mes por EA</summary><div style="overflow:auto;margin-top:8px"><table class="mt" style="text-align:center"><tr><th style="text-align:left">Mes</th>${ids.map(i => `<th style="font-family:var(--mono);font-size:10px;white-space:nowrap">${esc(i)}</th>`).join('')}<th>Total</th></tr>${monthRows(true)}</table></div></details></div>
    <div class="box"><h4>🧩 EAs del portafolio · edita el riesgo para simular</h4><div style="overflow-x:auto"><table class="mt" style="text-align:center"><tr><th style="text-align:left">EA</th><th>Riesgo por trade</th><th>Net ${full ? 'total' : 'desde inicio'}</th><th>Net antes</th><th>Trades (desde)</th><th>PF</th><th></th></tr>
      ${ids.map(id => { const meta = A().meta(S.p, id) || {}, ps = pfOf(id), nd = ma.per[id] || 0, na = tkV.mb.per[id] || 0, cur = sim[id] > 0 ? sim[id] : eff(id); return `<tr><td style="text-align:left;white-space:nowrap"><b>${esc(id)}</b> <small style="color:var(--dimmer)">${esc([meta.asset, meta.tf].filter(Boolean).join(' · '))}</small></td><td><input class="in" data-rk="${esc(id)}" style="width:80px;padding:4px 8px;text-align:right;${sim[id] > 0 ? 'border-color:#ff7ad9' : ''}" value="${f(cur, 0).replace(/\./g, '')}"> $ <small style="color:var(--dimmer)">(${sim[id] > 0 ? 'orig. ' + f(eff(id), 0) : 'actual'})</small></td><td class="${ps.n ? cls(nd) : ''}">${ps.n ? sgm(nd) : '—'}</td><td class="${tkV.mb.per[id] !== undefined ? cls(na) : ''}">${tkV.mb.per[id] !== undefined ? sgm(na) : '—'}</td><td>${ps.n}</td><td>${ps.n ? f(ps.pf, 2) : '—'}</td><td><button class="gbtn" data-ql="${esc(id)}" title="Ver la ficha en la Librería">📚</button><button class="gbtn" data-qd="${esc(id)}" title="Ver este EA en Demo Real">📈</button></td></tr>`; }).join('')}</table></div>
      <div class="hint" style="margin-top:8px">Un EA que lleva pérdidas desde que lo incluiste, y antes iba muy bien, es justo lo que este seguimiento te enseña. El riesgo se aplica como en Portafolios y Fondeos.</div></div>`;
    // eventos
    $('#qFull').onclick = () => { S.full[pf.id] = !full; renderTrack(); };
    $$('#qTs div').forEach(d => d.onclick = () => { S.trSrc = d.dataset.s; try { localStorage.setItem('fgxTrSrc', S.trSrc); } catch (e) { /* ok */ } renderTrack(); });
    if ($('#qOv')) $('#qOv').onclick = () => { S.ov = !S.ov; renderTrack(); };
    if (C.dates.length > 1) {
      const fv = a => { const k = a ? a.find(v => v !== null) : null; return k === undefined ? null : k; };
      const sr = [{ id: 'o', name: edited ? 'Original' : (bt ? 'Backtest SQX' : 'Histórico + seguimiento'), color: '#18b4ff', v: C.o }];
      if (C.d) sr.push({ id: 'd', name: 'Demo real', color: '#e6b84a', v: C.d, base: fv(C.d) });
      if (C.s) sr.push({ id: 's', name: 'Simulación con mis riesgos', color: '#ff7ad9', v: C.s, dash: true });
      const zf = []; if (demoFrom) zf.push({ label: 'Solo Demo real', from: demoFrom });
      window.qchart.mount($('#qTrQ'), { dates: C.dates, series: sr, capital: size, legend: 'chips', zooms: zf, marker: bt ? null : { date: tk.start, label: 'Inicio ' + dm(tk.start) }, shadeAfter: !bt, worstDd: 'o', title: 'track_' + pf.name });
    } else $('#qTrQ').innerHTML = '<div class="hint">Sin operaciones.</div>';
    $('#qBack').onclick = () => { S.view = 'rank'; render(); window.scrollTo(0, 0); };
    const upd = fn => { const t = trk(), e = t[pf.id] = t[pf.id] || { versions: [] }; fn(e); saveTrack(); renderTrack(); };
    const fullRisk = (ids2, risk, ov) => { const o = {}; ids2.forEach(id => { o[id] = ov && ov[id] > 0 ? ov[id] : effRisk(risk, id); }); return o; };
    if ($('#qFrom')) $('#qFrom').onchange = ev => { const v = readD(ev.target.value); if (!v || v > today) { ev.target.value = dm(tk.start); if (ev.target.value) toast('Fecha no válida: usa DD/MM/AAAA y que no sea futura.'); return; } const vs = (trk()[pf.id] || {}).versions || []; if (vs[1] && v >= vs[1].from) { toast('La fecha de inicio debe ser anterior a la versión 2 (' + dm(vs[1].from) + ').'); ev.target.value = dm(tk.start); return; } upd(e => { e.from = v; if (e.versions && e.versions[0]) e.versions[0].from = v; }); };
    if ($('#qFreeze')) $('#qFreeze').onclick = () => upd(e => { e.from = tk.start; e.versions = [{ from: tk.start, ids: [...pf.ids], risk: fullRisk(pf.ids, pf.risk), at: Date.now() }]; });
    if ($('#qUnfreeze')) $('#qUnfreeze').onclick = () => { if (confirm('¿Descongelar? El seguimiento volverá a seguir los cambios del portafolio y se perderán las versiones guardadas.')) upd(e => { e.versions = []; }); };
    if ($('#qNewComp')) $('#qNewComp').onclick = () => upd(e => { if (last.from >= today) { toast('Ya hay una versión que empieza hoy. Elige otra fecha o cámbiala primero.'); return; } e.versions.push({ from: today, ids: [...pf.ids], risk: fullRisk(pf.ids, pf.risk), at: Date.now() }); });
    $$('#qmain [data-rk]').forEach(i => i.onchange = () => { const v = Number(String(i.value).replace(/[^\d.]/g, '')), id = i.dataset.rk; if (v > 0 && Math.round(v) !== Math.round(eff(id))) sim[id] = v; else delete sim[id]; renderTrack(); });
    $$('#qResetSim,#qResetSim2').forEach(b => { b.onclick = () => { S.sim[pf.id] = {}; renderTrack(); }; });
    if ($('#qSaveVer')) $('#qSaveVer').onclick = () => {
      const d = readD($('#qVerDate').value); if (!d || d > today) { toast('Elige una fecha válida (hasta hoy).'); return; }
      if (d <= last.from) { toast('La nueva versión debe empezar después del ' + dm(last.from) + '.'); return; }
      const ids2 = [...last.ids]; upd(e => { if (!e.versions || !e.versions.length) e.versions = [{ from: tk.start, ids: [...pf.ids], risk: fullRisk(pf.ids, pf.risk), at: Date.now() }]; e.from = tk.start; e.versions.push({ from: d, ids: ids2, risk: fullRisk(ids2, last.risk, sim), at: Date.now() }); S.sim[pf.id] = {}; });
      toast('✔ Versión guardada: vale desde el ' + dm(d) + '.');
    };
  }

  async function enter() {
    if (!$('#qmain') || !A()) return;
    $('#qmain').innerHTML = '<div class="empty2">Cargando portafolios…</div>';
    S.memo = {}; try { await A().load(S.p, true); } catch (e) { /* se muestra vacío */ }
    await loadTrack(S.p);
    try { refresh(); } catch (e) { $('#qmain').innerHTML = `<div class="empty2">No he podido calcular la comparativa: ${esc(e.message)}</div>`; }
  }
  const star = id => (window.favs && window.favs.pfStar ? window.favs.pfStar(S.p, id) : '');
  window.pcmp = { enter, _t: { S, compute },
    openTrack(p, id, src) { if (src === 'bt' || src === 'demo') { S.trSrc = src; try { localStorage.setItem('fgxTrSrc', src); } catch (e) { /* ok */ } } S.p = p; S.view = 'track'; S.tr = id; S.sim = {}; S.cmp = null; S.sel = []; go('pcmp'); },
    openCompare(p, ids, src) { S.p = p; if (src === 'bt' || src === 'demo') S.src = src; S.acc = ''; S.view = 'rank'; S.tr = null; S.sel = ids.slice(0, MAXSEL); S.cmp = S.sel.length >= 2 ? S.sel.slice() : null; go('pcmp'); } };
})();
