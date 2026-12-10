// public/copier.js — «Copiador»: seguimiento del copiador MT4 → MT5 (lee la carpeta FGX Copier de Drive, solo lectura)
(function () {
  const E = s => esc(String(s == null ? '' : s));
  const S = { data: null, loaded: false, busy: false, err: '', tab: 'res', range: 'mes', ch: '', rx: '', reason: '', q: '', sev: '', open: null, lib: null };
  try { const z = JSON.parse(localStorage.getItem('fgxCop') || 'null'); if (z) { if (z.range) S.range = z.range; if (z.tab) S.tab = z.tab; } } catch (e) { /* ok */ }
  const save = () => { try { localStorage.setItem('fgxCop', JSON.stringify({ range: S.range, tab: S.tab })); } catch (e) { /* ok */ } };
  let seen = new Set(); try { seen = new Set(JSON.parse(localStorage.getItem('fgxCopSeen') || '[]')); } catch (e) { /* ok */ }
  const saveSeen = () => { try { localStorage.setItem('fgxCopSeen', JSON.stringify([...seen].slice(-800))); } catch (e) { /* ok */ } };
  // Latido (v0.40): umbral en minutos sin latido para dar un receptor/madre por caído (el copiador escribe uno por minuto; Drive tarda un poco en sincronizar)
  S.hbMin = 4; S.hbOff = false; try { const z = JSON.parse(localStorage.getItem('fgxCopHb') || 'null'); if (z) { if (z.min) S.hbMin = z.min; S.hbOff = !!z.off; } } catch (e) { /* ok */ }
  const saveHb = () => { try { localStorage.setItem('fgxCopHb', JSON.stringify({ min: S.hbMin, off: S.hbOff })); } catch (e) { /* ok */ } };
  const TABS = [['res', 'Resumen'], ['cos', 'Coste de copiar'], ['cal', 'Calidad'], ['seg', 'Seguimiento'], ['av', 'Avisos']];
  const RANGES = [['hoy', 'Hoy'], ['sem', '7 días'], ['mes', 'Este mes'], ['todo', 'Todo']];
  const D = s => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):?(\d{2})?/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null; };
  const hm = s => (s || '').slice(11, 19), dmh = s => (s ? dm(s.slice(0, 10)) + ' ' + s.slice(11, 16) : '—');
  const usd = (v, d = 0) => (v < 0 ? '-$' : v > 0 ? '+$' : '$') + f(Math.abs(v), d);
  const cl = v => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
  const REASON = { MADRE: 'Cierre de la madre', SL: 'Stop Loss', TP: 'Take Profit', STOPOUT: 'Stop out', MANUAL: 'Manual' };

  /* ---------- datos ---------- */
  async function load(quiet) {
    if (S.busy) return; S.busy = true; if (!quiet && !S.loaded) paint();
    try { S.data = await api('/api/copier'); S.t0 = Date.now(); S.err = ''; } catch (e) { S.err = e.message; }
    S.busy = false; S.loaded = true; badge(); if (document.getElementById('v-cop').classList.contains('on')) paint();
  }
  function libLoad() {
    if (S.lib) return; S.lib = { m4: null, m5: null };
    const g = u => fetch(u).then(r => r.ok ? r.json() : []).then(l => new Set((Array.isArray(l) ? l : []).filter(x => !x.error).map(x => String(x.num).replace(/\./g, '_')))).catch(() => new Set());
    Promise.all([g('/api/library'), g('/api/mt5/library')]).then(([a, b]) => { S.lib.m4 = a; S.lib.m5 = b; if (document.getElementById('v-cop').classList.contains('on')) paint(); });
  }
  const libPlat = id => S.lib && S.lib.m4 && S.lib.m4.has(id) ? 'mt4' : S.lib && S.lib.m5 && S.lib.m5.has(id) ? 'mt5' : null;
  const demoOf = id => { for (const d of [window.demo4, window.demo5, window.demoV]) { const i = d && d.info && d.info(id); if (i && i.n) return d; } return null; };
  function eaBtns(id) {
    if (!id) return ''; libLoad(); const lp = libPlat(id), dd = demoOf(id), ok = !!(S.lib && S.lib.m4);
    return `<button class="gbtn" data-gl="${E(id)}" ${lp ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${lp ? 'Ver la ficha en la Librería' : ok ? 'Este EA no está en la Librería' : 'Leyendo la Librería…'}">📚</button><button class="gbtn" data-gd="${E(id)}" ${dd ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${dd ? 'Ver este EA en Demo real' : 'Este EA no tiene operaciones en Demo real'}">🖥</button>`;
  }
  const rxKey = o => o.ch + '|' + o.login;
  const rxName = (ch, login) => (S.data.names || {})[ch + '|' + login] || login;
  const inRange = s => {
    const d = D(s); if (!d) return false; const n = new Date(), r = S.range; if (r === 'todo') return true;
    if (r === 'hoy') return d.toDateString() === n.toDateString(); if (r === 'sem') return n - d < 7 * 864e5;
    return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
  };
  const opT = o => o.tClose || o.tOpen;
  const opsAll = () => (S.data.ops || []).filter(o => !S.ch || o.ch === S.ch);
  const evAll = () => (S.data.events || []).filter(e => !S.ch || e.ch === S.ch);
  const channels = () => { const c = new Set(Object.keys(S.data.mothers || {})); (S.data.ops || []).forEach(o => c.add(o.ch)); Object.keys(S.data.names || {}).forEach(k => c.add(k.split('|')[0])); return [...c].filter(Boolean).sort((a, b) => (+a - +b) || (a < b ? -1 : 1)); };
  const ops = () => opsAll().filter(o => inRange(opT(o)) && (!S.rx || rxKey(o) === S.rx));
  const adverse = o => (o.pM && o.pR ? (/BUY/i.test(o.type) ? o.pR - o.pM : o.pM - o.pR) : null);
  // La copia se dimensiona por riesgo en dólares, no por lotes (cada broker tiene otro valor por punto): la madre se escala por la razón de riesgos
  const mScale = o => (o.riskM > 0 && o.riskR > 0 ? o.riskR / o.riskM : (o.mLots > 0 && o.lotsR > 0 ? o.lotsR / o.mLots : 0));
  const costOf = o => (o.pf != null && o.mNet != null && mScale(o) > 0 ? o.pf - o.mNet * mScale(o) : null);
  const sameRisk = o => !(o.riskM > 0) || Math.abs(o.riskR - o.riskM) <= o.riskM * 0.05;
  const avg = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
  const receivers = () => {
    const m = {}; opsAll().forEach(o => { m[rxKey(o)] = { key: rxKey(o), ch: o.ch, login: o.login, name: rxName(o.ch, o.login) }; });
    Object.keys(S.data.names || {}).forEach(k => { const [ch, w] = k.split('|'); if (w !== 'master' && !m[k]) m[k] = { key: k, ch, login: w, name: S.data.names[k] }; });
    return Object.values(m).filter(r => !S.ch || r.ch === S.ch).sort((a, b) => (a.ch + a.name < b.ch + b.name ? -1 : 1));
  };
  const evOpen = e => !seen.has(e.key + '@' + e.t2);
  // minutos desde el último latido de «canal|quién» (null si ese archivo no trae latido: copiador antiguo)
  const hbAge = (ch, who) => { const h = (S.data.hb || {})[ch + '|' + who], n = S.data.now ? Date.parse(S.data.now) : 0; if (!h || !h.m || !h.t || !n) return null; return Math.max(0, (n - h.m + (Date.now() - (S.t0 || Date.now()))) / 60000); };
  const ago = m => (m < 90 ? Math.round(m) + ' min' : m < 2880 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d');
  function motherStatus(ch) {
    if (S.hbOff) return null; const h = (S.data.hb || {})[ch + '|master']; if (!h || !h.t) return null; const a = hbAge(ch, 'master');
    if (h.st === 'STOP') return ['er', 'Madre parada hace ' + ago(a == null ? 0 : a)];
    return a != null && a > S.hbMin ? ['er', 'Madre sin datos hace ' + ago(a)] : null;
  }
  function rxStatus(r) {
    if (!S.hbOff) {
      const ms = motherStatus(r.ch); if (ms) return ms;
      const h = (S.data.hb || {})[r.ch + '|' + r.login];
      if (h && h.t) { const a = hbAge(r.ch, r.login); if (h.st === 'STOP') return ['er', 'Terminal cerrada hace ' + ago(a == null ? 0 : a)]; if (a != null && a > S.hbMin) return ['er', 'Sin latido hace ' + ago(a)]; }
    }
    const evs = evAll().filter(e => e.who === r.login || e.key.indexOf('DOWN_' + r.login + '_') === 0 || e.key.indexOf('UP_' + r.login + '_') === 0);
    const du = evs.filter(e => /^(DOWN|UP)_/.test(e.key)).sort((a, b) => (a.t2 < b.t2 ? 1 : -1))[0];
    if (du && /^DOWN_/.test(du.key)) return ['er', 'Sin latido'];
    const n = new Date(), rec = evs.filter(e => e.sev !== 'I' && !/^DOWN_/.test(e.key) && evOpen(e) && D(e.t2) && n - D(e.t2) < 3600e3);
    return rec.length ? ['wa', 'Avisos recientes'] : ['ok', 'En línea'];
  }
  function badge() {
    const b = document.getElementById('cntc'); if (!b) return;
    const n = S.data && S.data.events ? S.data.events.filter(e => e.sev !== 'I' && evOpen(e)).length : 0;
    b.textContent = n; b.style.display = n ? '' : 'none';
  }

  /* ---------- gráficos ---------- */
  function lineSvg(series, cols, h) {
    const W = 1300, all = series.flatMap(s => s.map(p => p[1])); if (!all.length) return '<div class="empty" style="padding:30px">Sin datos en este periodo</div>';
    let mn = Math.min(...all, 0), mx = Math.max(...all, 0); if (mx === mn) mx = mn + 1;
    const ts = series.flatMap(s => s.map(p => p[0])), t0 = Math.min(...ts), t1 = Math.max(...ts) || t0 + 1, X = t => 44 + (W - 54) * (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)), Y = v => 10 + (h - 30) * (1 - (v - mn) / (mx - mn));
    let o = `<svg viewBox="0 0 ${W} ${h}" style="width:100%;height:${h}px">`;
    for (let i = 0; i < 5; i++) { const y = 10 + (h - 30) * i / 4; o += `<line x1="44" x2="${W - 8}" y1="${y}" y2="${y}" stroke="rgba(120,170,230,.1)"/><text x="38" y="${y + 3}" fill="#55657d" font-size="9" text-anchor="end">${f(mx - (mx - mn) * i / 4)}</text>`; }
    o += `<line x1="44" x2="${W - 8}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(210,225,245,.3)" stroke-dasharray="3 4"/>`;
    series.forEach((s, i) => { if (s.length) o += `<polyline points="${s.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${cols[i % cols.length]}" stroke-width="2"/>`; });
    const dl = t => { const d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1); };
    return o + `<text x="44" y="${h - 4}" fill="#55657d" font-size="9">${dl(t0)}</text><text x="${W - 8}" y="${h - 4}" fill="#55657d" font-size="9" text-anchor="end">${dl(t1)}</text></svg>`;
  }
  function barSvg(vals, labs, col, h, W0) {
    const W = W0 || 1300, n = vals.length, mx = Math.max(...vals, 1), bw = (W - 50) / n; let o = `<svg viewBox="0 0 ${W} ${h}" style="width:100%;height:${h}px">`;
    vals.forEach((v, i) => { const bh = (h - 34) * v / mx; o += `<rect x="${(44 + i * bw + 3).toFixed(1)}" y="${(h - 22 - bh).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${Math.max(bh, 0.1).toFixed(1)}" rx="3" fill="${col}" opacity="0.85"><title>${E(labs[i])}: ${v}</title></rect><text x="${(44 + i * bw + bw / 2).toFixed(1)}" y="${h - 8}" fill="#55657d" font-size="9" text-anchor="middle">${E(labs[i])}</text>${v ? `<text x="${(44 + i * bw + bw / 2).toFixed(1)}" y="${(h - 26 - bh).toFixed(1)}" fill="#8b9bb2" font-size="9" text-anchor="middle">${v}</text>` : ''}`; });
    return o + '</svg>';
  }
  const COLS = ['#18b4ff', '#2ee6a0', '#e6b84a', '#ff5d78', '#b48cff', '#48cae4'];
  const card = (k, v, c, s) => `<div class="card"><div class="k">${k}</div><div class="v ${c || ''}">${v}</div><div class="cps">${s || ''}</div></div>`;

  /* ---------- pestañas ---------- */
  function filters(withRx) {
    const rs = receivers();
    const cs = channels(), chips = cs.length > 1 ? `<span>Canal</span><span class="cpchip ${S.ch ? '' : 'on'}" data-c="">Todos</span>${cs.map(c => { const m = (S.data.mothers || {})[c]; return `<span class="cpchip ${S.ch === c ? 'on' : ''}" data-c="${E(c)}" title="${m ? E(m.name) : ''}">Canal ${E(c)}${m ? ' · ' + E(m.name) : ''}</span>`; }).join('')}<span style="margin-left:14px"></span>` : '';
    return `<div class="cpfl">${chips}<span>Periodo</span>${RANGES.map(([k, l]) => `<span class="cpchip ${S.range === k ? 'on' : ''}" data-r="${k}">${l}</span>`).join('')}${withRx && rs.length > 1 ? `<span style="margin-left:14px">Receptor</span><span class="cpchip ${S.rx ? '' : 'on'}" data-x="">Todos</span>${rs.map(r => `<span class="cpchip ${S.rx === r.key ? 'on' : ''}" data-x="${E(r.key)}">${E(r.name)}</span>`).join('')}` : ''}<span style="margin-left:auto"></span><span class="cpchip" id="cpRef" title="Releer la carpeta">⟳ Actualizar</span></div>`;
  }
  function vRes() {
    const rs = receivers(), L = ops(), dl = L.map(o => o.delay).filter(v => v != null && v > 0), cs = L.map(costOf).filter(v => v != null);
    const rk = L.filter(o => o.riskM > 0), same = rk.length ? rk.filter(sameRisk).length / rk.length * 100 : null;
    const opAll = opsAll().filter(o => !o.tClose && (!S.rx || rxKey(o) === S.rx)), open = opAll.length, avs = evAll().filter(e => e.sev !== 'I' && evOpen(e));
    const cost = cs.length ? cs.reduce((s, v) => s + v, 0) : null;
    const cards = `<div class="cards" style="grid-template-columns:repeat(5,1fr)">${card('Copias · periodo', f(L.length), '', open + ' abiertas ahora' + (L.filter(o => !o.tClose && o.mNet != null).length ? ' · ⚠ ' + L.filter(o => !o.tClose && o.mNet != null).length + ' con la madre cerrada' : '') + (L.filter(o => o.nodata).length ? ' · ' + L.filter(o => o.nodata).length + ' sin datos' : ''))}${card('Retraso medio', dl.length ? f(avg(dl)) + ' ms' : '—', dl.length && avg(dl) < 300 ? 'pos' : '', dl.length ? 'máx ' + f(Math.max(...dl)) + ' ms' : '')}${card('Riesgo igual', same == null ? '—' : f(same, 1) + '%', same == null ? '' : same >= 95 ? 'pos' : 'neg', rk.length ? (rk.length - rk.filter(sameRisk).length) + ' con desvío' : '')}${card('Avisos sin ver', f(avs.length), avs.length ? 'neg' : 'pos', avs.filter(e => e.sev === 'E').length + ' críticos')}${card('Coste de copiar', cost == null ? '—' : usd(cost), cost == null ? '' : cl(cost), cost == null ? 'falta el CSV de la madre (Cuentas VPS)' : 'frente a la madre · ' + cs.length + ' operaciones')}</div>`;
    const flowFor = ch => {
      const mo = (S.data.mothers || {})[ch], rs2 = receivers().filter(r => r.ch === ch), lastOp = opsAll().filter(o => o.ch === ch).slice(-1)[0];
      const nodeH = 76, H = Math.max(rs2.length * nodeH, 110), mid = H / 2;
      const paths = rs2.map((r, i) => { const y = i * nodeH + nodeH / 2, st = rxStatus(r)[0], c = st === 'ok' ? '#2ee6a0' : st === 'wa' ? '#ffb02e' : '#ff5d78'; return `<path d="M0 ${mid} C130 ${mid} 170 ${y} 300 ${y}" fill="none" stroke="${c}" stroke-width="2" ${st === 'ok' ? '' : 'stroke-dasharray="6 5"'}/>`; }).join('');
      return `<div class="box"><h4>Canal ${E(ch)} · madre → receptores</h4><div class="cpflow"><div class="cpnode"><small>MADRE · canal ${E(ch)}</small><b>${mo ? E(mo.name) : 'Madre'}</b><small>${mo ? 'cuenta ' + E(mo.login) + '<br>' : ''}${lastOp ? 'última copia ' + dmh(opT(lastOp)) : 'sin copias todavía'}</small></div><svg viewBox="0 0 300 ${H}" style="width:100%;height:${H}px" preserveAspectRatio="none">${paths}</svg><div>${rs2.map(r => {
        const st = rxStatus(r), mine = opsAll().filter(o => rxKey(o) === r.key), lo = mine.filter(o => inRange(opT(o))), d2 = lo.map(o => o.delay).filter(v => v > 0), op = mine.filter(o => !o.tClose).length, rr = lo.filter(o => o.riskM > 0);
        return `<div class="cprx ${st[0]}" style="height:${nodeH - 12}px"><div class="t"><span><i class="cpst ${st[0]}"></i>${E(r.name)}</span><span class="cpm">${st[1]}</span></div><div class="s"><span>${op} abiertas</span><span>${lo.length} copias</span><span>retraso ${d2.length ? f(avg(d2)) + ' ms' : '—'}</span><span>riesgo igual ${rr.length ? f(rr.filter(sameRisk).length / rr.length * 100) + '%' : '—'}</span></div></div>`;
      }).join('') || '<div class="empty" style="padding:20px">Sin receptores todavía</div>'}</div></div></div>`;
    };
    const flows = (S.ch ? [S.ch] : channels()).map(flowFor).join('') || '<div class="box"><div class="empty" style="padding:20px">Sin madres ni receptores todavía</div></div>';
    const opn = opAll.slice().sort((a, b) => ((b.tOpen || '') < (a.tOpen || '') ? -1 : 1));
    const cls = L.filter(o => o.tClose).sort((a, b) => (a.tClose < b.tClose ? 1 : -1)), nw = new Date(), hoy = nw.getFullYear() + '-' + String(nw.getMonth() + 1).padStart(2, '0') + '-' + String(nw.getDate()).padStart(2, '0');
    const nHoy = cls.filter(o => String(o.tClose).slice(0, 10) === hoy).length, tl = cls.slice(0, Math.max(12, nHoy));
    const hbBar = `<div class="box" style="padding:8px 14px;font-size:12px;color:#8ea0ba">💓 Latido: la línea se pone roja si pasan <input type="number" min="2" max="1440" value="${S.hbMin}" style="width:56px" onchange="window._cpHb(+this.value,null)"> min sin señal de la madre o del receptor (el copiador escribe uno por minuto). <label style="margin-left:12px;cursor:pointer"><input type="checkbox" ${S.hbOff ? 'checked' : ''} onchange="window._cpHb(null,this.checked)"> Silenciar (fin de semana / mercado cerrado)</label></div>`;
    return filters(false) + cards + hbBar + `${flows}${opn.length ? `<div class="box"><h4>Abiertas ahora · ${opn.length}</h4>${tbl(opn)}</div>` : ''}<div class="box"><h4>Últimas copias cerradas${nHoy ? ' · hoy ' + nHoy : ''}</h4>${tbl(tl)}</div>`;
  }
  window._cpHb = (m, off) => { if (m != null && m >= 2) S.hbMin = m; if (off != null) S.hbOff = off; saveHb(); paint(); };
  function tbl(L, detail) {
    if (!L.length) return '<div class="empty" style="padding:26px">Sin copias en este periodo</div>';
    return `<div style="overflow-x:auto"><table class="mt"><tr><th style="text-align:left">Hora</th><th style="text-align:left">EA</th><th>Símbolo</th><th>Tipo</th><th style="text-align:left">Receptor</th><th>Retraso</th><th>Riesgo M/R</th><th>P&amp;L copia</th><th>Estado</th></tr>${L.map(o => `<tr class="${detail ? 'cprow' : ''}" data-k="${E(o.ch + '|' + o.login + '|' + o.m)}"><td style="text-align:left;color:var(--dim);font-weight:400">${dmh(opT(o))}</td><td style="text-align:left;white-space:nowrap">${E((o.ea || '—').replace(/_/g, '.'))} ${eaBtns(o.ea)}</td><td>${E(o.sym)}</td><td>${E(o.type)}</td><td style="text-align:left">${E(rxName(o.ch, o.login))}</td><td>${o.delay != null ? f(o.delay) + ' ms' : '—'}</td><td class="${sameRisk(o) ? '' : 'neg'}">${o.riskM ? f(o.riskM) + ' / ' + f(o.riskR) : '—'}</td><td class="${cl(o.pf)}">${o.pf != null ? usd(o.pf, 2) : '—'}</td><td>${o.tClose ? (o.nodata ? '<span class="neg" title="El receptor no pudo leer el cierre real: no cuenta en el coste">⚠ Sin datos</span>' : '<span style="color:var(--dim)">' + E(REASON[o.reason] || o.reason || 'Cerrada') + '</span>') : (o.mNet != null ? '<span class="neg" title="La madre ya cerró y la copia sigue abierta">⚠ Abierta · madre cerrada</span>' : '<span class="cpopen">Abierta</span>')}</td></tr>${detail && S.open === o.ch + '|' + o.login + '|' + o.m ? `<tr><td colspan="9" style="padding:0">${det(o)}</td></tr>` : ''}`).join('')}</table></div>`;
  }
  function det(o) {
    const a = adverse(o), c = costOf(o), side = (t, rows) => `<div class="cpdet"><h5>${t}</h5>${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    return `<div class="cpdw">${side('MADRE', [['Ticket', '#' + E(o.m)], ['Apertura', dmh(o.tOpen)], ['Precio apertura', o.pM ? f(o.pM, 2) : '—'], ['Lotes', o.lotsM ? f(o.lotsM, 2) : '—'], ['Riesgo', o.riskM ? '$' + f(o.riskM) : '—'], ['P&L neto', o.mNet != null ? usd(o.mNet, 2) : 'sin CSV de la madre']])}${side('COPIA · ' + E(rxName(o.ch, o.login)), [['Ticket', '#' + E(o.r)], ['Apertura', dmh(o.tOpen)], ['Precio apertura', o.pR ? f(o.pR, 2) : '—'], ['Lotes', f(o.lotsR, 2)], ['Riesgo', o.riskR ? '$' + f(o.riskR) : '—'], ['P&L', o.pf != null ? usd(o.pf, 2) : (o.nodata ? 'sin datos (el receptor no leyó el cierre)' : o.mNet != null ? '<span class="neg">⚠ abierta, la madre ya cerró</span>' : 'abierta')]])}${side('DIFERENCIA', [['Retraso', o.delay != null ? f(o.delay) + ' ms' : '—'], ['Slippage', a == null ? '—' : (a > 0 ? '+' : '') + f(a, 2) + ' pts' + (a > 0 ? ' (en contra)' : a < 0 ? ' (a favor)' : '')], ['Riesgo', o.riskM ? (sameRisk(o) ? 'igual' : '<span class="neg">distinto</span>') : '—'], ['Coste vs madre', c == null ? '—' : '<span class="' + cl(c) + '">' + usd(c, 2) + '</span>'], ['Cierre', o.tClose ? dmh(o.tClose) + ' · ' + E(REASON[o.reason] || o.reason) : 'abierta']])}</div>`;
  }
  function vCos() {
    const L = ops(), rs = receivers().filter(r => !S.rx || r.key === S.rx), hasM = L.some(o => costOf(o) != null);
    if (!hasM) return filters(true) + `<div class="box"><div class="bn warn">Para calcular el coste de copiar hace falta el CSV de la cuenta madre en la carpeta de <b>Cuentas VPS</b> (el EA_Trades_… cuyo número de cuenta coincide con el de la madre${Object.values(S.data.mothers || {}).length ? ': <b>' + E(Object.values(S.data.mothers).map(m => m.login).join(', ')) + '</b>' : ''}).</div></div>`;
    const rows = rs.map(r => {
      const m = L.filter(o => rxKey(o) === r.key), cs = m.map(costOf).filter(v => v != null), ad = m.map(adverse).filter(v => v != null), dl = m.map(o => o.delay).filter(v => v > 0), pc = m.filter(o => o.pf != null && o.mNet != null && mScale(o) > 0);
      const pm = pc.reduce((s, o) => s + o.mNet * mScale(o), 0), pr = pc.reduce((s, o) => s + o.pf, 0), cost = cs.reduce((s, v) => s + v, 0);
      const rk = m.filter(o => o.riskM > 0);
      return { r, n: m.length, ad: avg(ad), dl: avg(dl), cost, pm, pr, risk: rk.length ? rk.filter(sameRisk).length / rk.length * 100 : null, nc: cs.length };
    });
    const totC = rows.reduce((s, x) => s + x.cost, 0), best = rows.filter(x => x.nc).sort((a, b) => b.cost - a.cost)[0], worst = rows.filter(x => x.nc).sort((a, b) => a.cost - b.cost)[0], adAll = avg(L.map(adverse).filter(v => v != null));
    const cards = `<div class="cards" style="grid-template-columns:repeat(4,1fr)">${card('Coste total de copiar', usd(totC), cl(totC), 'periodo · ' + rows.length + ' receptores')}${card('Slippage medio', adAll == null ? '—' : (adAll > 0 ? '+' : '') + f(adAll, 2) + ' pts', adAll > 0 ? 'neg' : 'pos', 'precio copia − madre (+ en contra)')}${card('Mejor receptor', best ? E(best.r.name) : '—', 'pos', best ? usd(best.cost) + ' vs madre' : '')}${card('Peor receptor', worst ? E(worst.r.name) : '—', 'neg', worst ? usd(worst.cost) + ' vs madre' : '')}</div>`;
    let chart = '', leg = '';
    const cl2 = (o) => D(o.tClose); 
    if (S.rx) {
      const m = L.filter(o => o.pf != null && o.mNet != null && mScale(o) > 0 && o.tClose).sort((a, b) => (a.tClose < b.tClose ? -1 : 1)); let a = 0, b = 0;
      const sm = m.map(o => [+cl2(o), (a += o.mNet * mScale(o))]), sc = m.map(o => [+cl2(o), (b += o.pf)]);
      chart = `<div class="box"><h4>Equity: madre (al mismo riesgo) vs copia</h4>${lineSvg([sm, sc], ['#e8eef7', '#18b4ff'], 230)}<div class="cpleg"><span><i style="background:#e8eef7"></i>Madre al mismo riesgo</span><span><i style="background:#18b4ff"></i>Copia</span></div></div>`;
    } else {
      const ser = rows.map(x => { let c = 0; return L.filter(o => rxKey(o) === x.r.key && costOf(o) != null && o.tClose).sort((p, q) => (p.tClose < q.tClose ? -1 : 1)).map(o => [+cl2(o), (c += costOf(o))]); });
      chart = `<div class="box"><h4>Coste de copiar acumulado ($) por receptor</h4>${lineSvg(ser, COLS, 230)}<div class="cpleg">${rows.map((x, i) => `<span><i style="background:${COLS[i % COLS.length]}"></i>${E(x.r.name)}</span>`).join('')}</div></div>`;
    }
    const t = `<div class="box"><h4>Coste de copiar por receptor</h4><div style="overflow-x:auto"><table class="mt"><tr><th style="text-align:left">Receptor</th><th>Copias</th><th>Slippage medio</th><th>Retraso medio</th><th>Riesgo igual</th><th>P&amp;L madre (mismo riesgo)</th><th>P&amp;L copia</th><th>Coste</th></tr>${rows.map(x => `<tr><td style="text-align:left">${E(x.r.name)}</td><td>${x.n}</td><td>${x.ad == null ? '—' : (x.ad > 0 ? '+' : '') + f(x.ad, 2) + ' pts'}</td><td>${x.dl == null ? '—' : f(x.dl) + ' ms'}</td><td>${x.risk == null ? '—' : f(x.risk) + '%'}</td><td class="${cl(x.pm)}">${usd(x.pm)}</td><td class="${cl(x.pr)}">${usd(x.pr)}</td><td class="${cl(x.cost)}"><b>${usd(x.cost)}</b></td></tr>`).join('')}</table></div><div class="cps" style="margin-top:8px">Coste = P&amp;L de la copia − P&amp;L de la madre escalado al mismo riesgo en dólares que la copia (incluye slippage, comisiones y swaps). Solo operaciones cerradas con datos de la madre.</div></div>`;
    return filters(true) + cards + chart + t;
  }
  function vCal() {
    const L = ops(), dl = L.map(o => o.delay).filter(v => v != null && v > 0), B = [50, 75, 100, 125, 150, 200, 300, 500], labs = ['<50', ...B.slice(1).map(v => '<' + v), '500+'];
    const cnt = new Array(B.length + 1).fill(0); dl.forEach(v => { let i = B.findIndex(b => v < b); if (i < 0) i = B.length; cnt[i]++; });
    const g = {}; L.forEach(o => { const k = o.ea || ''; if (!k) return; const x = g[k] = g[k] || { id: k, n: 0, dl: [], ad: [], c: 0, nc: 0 }; x.n++; if (o.delay > 0) x.dl.push(o.delay); const a = adverse(o); if (a != null) x.ad.push(a); const c = costOf(o); if (c != null) { x.c += c; x.nc++; } });
    const rk = Object.values(g).sort((a, b) => (avg(b.dl) || 0) - (avg(a.dl) || 0)).slice(0, 10);
    const rs = receivers().map(r => { const m = L.filter(o => rxKey(o) === r.key), d = m.map(o => o.delay).filter(v => v > 0).sort((a, b) => a - b), rr = m.filter(o => o.riskM > 0); return { r, n: m.length, a: avg(d), p95: d.length ? d[Math.floor(d.length * 0.95)] : null, mx: d.length ? d[d.length - 1] : null, ri: rr.length ? rr.filter(sameRisk).length / rr.length * 100 : null }; });
    // cortes de la madre: «Madre sin señal» (STALE_…) y «Emisor ocupado» (LAG_…), por día del último corte
    const cut = {}; evAll().filter(e => e.who === 'master' && /^(STALE|LAG)/.test(e.key) || /sin señal|Emisor ocupado/i.test(e.txt || '')).forEach(e => { const d = e.t2.slice(0, 10); cut[d] = (cut[d] || 0) + (e.cnt || 1); });
    const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); days.push([k, cut[k] || 0]); }
    return filters(true) + `<div class="grid2" style="grid-template-columns:1.2fr 1fr"><div class="box"><h4>Distribución del retraso (ms)</h4>${dl.length ? barSvg(cnt, labs, '#18b4ff', 210, 640) : '<div class="empty" style="padding:30px">Sin datos de retraso</div>'}</div>
    <div class="box"><h4>EAs con más retraso</h4>${rk.length ? `<table class="mt"><tr><th style="text-align:left">EA</th><th>Copias</th><th>Retraso</th><th>Slippage</th><th>Coste</th></tr>${rk.map(x => `<tr><td style="text-align:left;white-space:nowrap">${E(x.id.replace(/_/g, '.'))} ${eaBtns(x.id)}</td><td>${x.n}</td><td>${x.dl.length ? f(avg(x.dl)) + ' ms' : '—'}</td><td>${x.ad.length ? f(avg(x.ad), 2) + ' pts' : '—'}</td><td class="${cl(x.c)}">${x.nc ? usd(x.c) : '—'}</td></tr>`).join('')}</table>` : '<div class="empty" style="padding:30px">Sin datos</div>'}</div></div>
    <div class="box"><h4>Por receptor</h4><table class="mt"><tr><th style="text-align:left">Receptor</th><th>Copias</th><th>Retraso medio</th><th>Retraso p95</th><th>Retraso máx</th><th>Riesgo igual</th></tr>${rs.map(x => `<tr><td style="text-align:left">${E(x.r.name)}</td><td>${x.n}</td><td>${x.a == null ? '—' : f(x.a) + ' ms'}</td><td>${x.p95 == null ? '—' : f(x.p95) + ' ms'}</td><td>${x.mx == null ? '—' : f(x.mx) + ' ms'}</td><td>${x.ri == null ? '—' : f(x.ri) + '%'}</td></tr>`).join('')}</table></div>
    <div class="box"><h4>Cortes de la madre por día · últimos 14 días</h4>${barSvg(days.map(d => d[1]), days.map(d => d[0].slice(8)), '#ffb02e', 150)}<div class="cps">«Madre sin señal» + «Emisor ocupado». Sirve para ver cuándo se queda parada la MT4 madre.</div></div>`;
  }
  function vSeg() {
    let L = ops().slice().sort((a, b) => (opT(a) < opT(b) ? 1 : -1)); const q = S.q.trim().toLowerCase().replace(/\./g, '_');
    if (S.reason) L = L.filter(o => (S.reason === 'ABIERTA' ? !o.tClose : o.reason === S.reason));
    if (q) L = L.filter(o => (o.ea + ' ' + o.sym + ' ' + o.m + ' ' + o.r).toLowerCase().indexOf(q) >= 0);
    const tot = L.length, show = L.slice(0, 300), chips = [['', 'Todos'], ['ABIERTA', 'Abiertas'], ['MADRE', 'Cierre madre'], ['SL', 'SL'], ['TP', 'TP'], ['STOPOUT', 'Stop out'], ['MANUAL', 'Manual']];
    return filters(true) + `<div class="cpfl"><span>Estado</span>${chips.map(([k, l]) => `<span class="cpchip ${S.reason === k ? 'on' : ''}" data-s="${k}">${l}</span>`).join('')}<span style="margin-left:auto"></span><input class="in" id="cpQ" placeholder="Buscar EA, símbolo o ticket…" value="${E(S.q)}" style="width:320px;max-width:320px"></div><div class="box"><h4>Seguimiento operación a operación <small style="font-weight:400;color:var(--dimmer)">${tot > 300 ? '(últimas 300 de ' + f(tot) + ')' : f(tot) + ' copias'} · pulsa una fila para ver madre y copia</small></h4>${tbl(show, true)}</div>`;
  }
  function vAv() {
    let L = evAll().filter(e => (!S.sev || e.sev === S.sev)); const n = new Date(); const nOld = L.filter(e => !evOpen(e) && D(e.t2) && n - D(e.t2) > 864e5).length; if (!S.showOld) L = L.filter(e => evOpen(e) || !D(e.t2) || n - D(e.t2) <= 864e5);
    if (S.rx) { const lg = S.rx.split('|')[1]; L = L.filter(e => e.who === lg || e.key.indexOf('_' + lg + '_') > 0 || e.key.endsWith('_' + lg)); }
    const sv = { E: ['e', 'Crítico'], W: ['w', 'Aviso'], I: ['i', 'Info'] };
    return filters(true) + `<div class="cpfl"><span>Gravedad</span>${[['', 'Todas'], ['E', 'Críticos'], ['W', 'Avisos'], ['I', 'Info']].map(([k, l]) => `<span class="cpchip ${S.sev === k ? 'on' : ''}" data-v="${k}">${l}</span>`).join('')}<span style="margin-left:auto"></span>${nOld || S.showOld ? `<span class="cpchip ${S.showOld ? 'on' : ''}" id="cpOld">${S.showOld ? 'Ocultar vistos de más de 1 día' : 'Mostrar ' + nOld + ' vistos antiguos'}</span>` : ''}<span class="cpchip" id="cpAll">✔ Marcar todo como visto</span></div>
    <div class="box"><h4>Avisos</h4>${L.length ? `<div style="overflow-x:auto"><table class="mt"><tr><th style="text-align:left">Último</th><th>Gravedad</th><th style="text-align:left">Cuenta</th><th style="text-align:left">Aviso</th><th>Veces</th><th>Telegram</th><th></th></tr>${L.slice(0, 400).map(e => { const s = sv[e.sev] || sv.W, vis = seen.has(e.key + '@' + e.t2), who = e.who === 'master' ? ((S.data.names || {})[e.ch + '|master'] || 'Madre') : rxName(e.ch, e.who); return `<tr style="${vis ? 'opacity:.5' : ''}"><td style="text-align:left;color:var(--dim);font-weight:400;white-space:nowrap">${dmh(e.t2)}</td><td><span class="cpsev ${s[0]}">${s[1]}</span></td><td style="text-align:left">${E(who)}</td><td style="text-align:left;font-weight:400">${E(e.txt)}</td><td>${e.cnt > 1 ? f(e.cnt) : '1'}</td><td>${e.tg ? '✔' : ''}</td><td>${vis ? '' : `<button class="btn sm" data-seen="${E(e.key + '@' + e.t2)}">Visto</button>`}</td></tr>`; }).join('')}</table></div>` : '<div class="empty" style="padding:26px">Sin avisos 🎉</div>'}</div>`;
  }

  /* ---------- pintar ---------- */
  function paint() {
    const el = document.getElementById('copmain'); if (!el) return;
    const keep = el.scrollTop;
    let body;
    if (!S.loaded) body = '<div class="empty2">Leyendo la carpeta del Copiador…</div>';
    else if (S.err) body = `<div class="bn err">${E(S.err)}</div>`;
    else if (!S.data.configured) body = `<div class="bn warn">Elige la carpeta <b>FGX Copier</b> de Drive en ⚙ Configuración → Copiador (la que enlaza <b>Enlazar_Drive.bat</b>, con los archivos ev_… y hist_…). <button class="btn p" id="cpCfg" style="margin-left:8px">⚙ Abrir configuración</button></div>`;
    else if (!S.data.exists) body = `<div class="bn err">No encuentro la carpeta del Copiador: <b>${E(S.data.dir)}</b>. Revisa la ruta en ⚙ Configuración.</div>`;
    else if (!S.data.files) body = `<div class="bn warn">La carpeta está vacía todavía (${E(S.data.dir)}). Cuando el copiador escriba sus primeros archivos ev_… y hist_… aparecerán aquí.</div>`;
    else body = ({ res: vRes, cos: vCos, cal: vCal, seg: vSeg, av: vAv }[S.tab] || vRes)();
    const ms = S.data && S.data.mothers ? Object.keys(S.data.mothers).length : 0, rn = S.data && S.data.ops ? receivers().length : 0;
    const nAv = S.data && S.data.events ? S.data.events.filter(e => e.sev !== 'I' && evOpen(e)).length : 0;
    el.innerHTML = `<div class="hd"><div><div class="title">Copiador</div><div class="subrow">${S.data && S.data.exists ? `<span class="pill">${ms} ${ms === 1 ? 'madre' : 'madres'} · ${rn} receptores</span><span class="pill">${f(S.data.files || 0)} archivos</span><span class="pill">${E(S.data.dir)}</span>` : ''}</div></div></div>
    <div class="dtabs">${TABS.map(([k, l]) => `<div class="dt ${S.tab === k ? 'on' : ''}" data-t="${k}">${l}${k === 'av' && nAv ? ` <span class="cpbd">${nAv}</span>` : ''}</div>`).join('')}</div>${body}`;
    el.scrollTop = keep; bind(el);
  }
  function bind(el) {
    el.querySelectorAll('.dt').forEach(x => x.onclick = () => { S.tab = x.dataset.t; save(); paint(); });
    el.querySelectorAll('[data-r]').forEach(x => x.onclick = () => { S.range = x.dataset.r; save(); paint(); });
    el.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { S.ch = x.dataset.c; S.rx = ''; S.open = null; paint(); });
    el.querySelectorAll('[data-x]').forEach(x => x.onclick = () => { S.rx = x.dataset.x; S.open = null; paint(); });
    el.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { S.reason = x.dataset.s; paint(); });
    el.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { S.sev = x.dataset.v; paint(); });
    el.querySelectorAll('[data-seen]').forEach(x => x.onclick = () => { seen.add(x.dataset.seen); saveSeen(); badge(); paint(); });
    const old = el.querySelector('#cpOld'); if (old) old.onclick = () => { S.showOld = !S.showOld; paint(); };
    const all = el.querySelector('#cpAll'); if (all) all.onclick = () => { (S.data.events || []).forEach(e => seen.add(e.key + '@' + e.t2)); saveSeen(); badge(); paint(); };
    const rf = el.querySelector('#cpRef'); if (rf) rf.onclick = () => load();
    const cf = el.querySelector('#cpCfg'); if (cf) cf.onclick = () => openConfig();
    const q = el.querySelector('#cpQ'); if (q) q.oninput = () => { S.q = q.value; clearTimeout(bind._t); bind._t = setTimeout(() => { paint(); const n = document.getElementById('cpQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
    el.querySelectorAll('.cprow').forEach(r => r.onclick = ev => { if (ev.target.closest('button')) return; S.open = S.open === r.dataset.k ? null : r.dataset.k; paint(); });
    el.querySelectorAll('[data-gl]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (b.disabled) return; const p = libPlat(b.dataset.gl); if (p && window.goFicha) window.goFicha(p, b.dataset.gl); });
    el.querySelectorAll('[data-gd]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (b.disabled) return; const d = demoOf(b.dataset.gd); if (d && d.openEA) d.openEA(b.dataset.gd, ''); });
  }
  let timer = null;
  const api2 = {
    boot: () => { load(true); },
    enter: () => { paint(); load(true); clearInterval(timer); timer = setInterval(() => { if (document.getElementById('v-cop').classList.contains('on')) load(true); else clearInterval(timer); }, 30000); },
    state: S
  };
  window.cop = api2;
})();
