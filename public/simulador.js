// public/simulador.js — 🧪 Simulador de exámenes (vista dentro de Rachas MT4 / MT5)
// Cuentas virtuales de examen: operaciones reales de Demo Real, reescaladas al riesgo elegido por EA.
// Se guardan en sim_mt4.json / sim_mt5.json (carpeta de Cuentas VPS en Drive) para que la app MV las lea.
function createSim(P, H) {
  const PL = P === 'mt5' ? 'mt5' : 'mt4', SF = P === 'mt5' ? '5' : '4';
  const E = s => esc(String(s == null ? '' : s));
  const S = { loaded: false, loading: false, accs: [], sel: '', canSave: true, file: '', err: '', form: null, addEa: null, msg: '' };
  const PRESETS = [
    ['FTMO 2-Step · Fase 1', 10, 5, 10, 4], ['FTMO 2-Step · Fase 2', 5, 5, 10, 4], ['FTMO 1-Step', 10, 3, 10, 4], ['Personalizada', 8, 5, 10, 0]
  ];
  const AUTO0 = { minProb: 70, minCoh: 60, minN: 20, maxEas: 3, risk: 1, exitDays: 30, cool: 14 };
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const nowS = () => today() + ' ' + pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
  const pdt = d => Date.parse(String(d).length > 10 ? String(d).replace(' ', 'T') : d + 'T00:00');
  const dayOf = t => String(t[0]).slice(0, 10);
  const usd = v => (v < 0 ? '-$' : '$') + f(Math.abs(Math.round(v)));
  const pc = (v, d) => (v >= 0 ? '+' : '') + f(v, d == null ? 2 : d) + ' %';
  const sid = id => E(String(id).replace(/_/g, '.'));
  const key = e => e.id + '|' + e.acc;
  const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const API = () => window.portAPI;

  /* ---------- guardado ---------- */
  async function load() {
    if (S.loading) return; S.loading = true;
    try {
      const [d] = await Promise.all([api('/api/sim/' + PL), API() ? API().load(PL) : null]);
      S.accs = d.accounts || []; S.canSave = d.canSave !== false; S.file = d.file || ''; S.err = '';
      if (!S.accs.some(a => a.id === S.sel)) S.sel = (S.accs[0] || {}).id || '';
    } catch (e) { S.err = e.message; }
    S.loading = false; S.loaded = true;
    if (autoAll()) save(true);
    H.repaint();
  }
  async function save(quiet) {
    try { await api('/api/sim/' + PL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accounts: S.accs }) }); S.err = ''; if (!quiet) S.msg = 'Guardado en Drive'; }
    catch (e) { S.err = e.message; }
    H.repaint();
  }

  /* ---------- motor: operaciones de demo reescaladas ---------- */
  const unitCache = {};
  function unit(id, acc) {
    const k = id + '|' + acc; if (unitCache[k] != null && unitCache[k].t === (S._tk || 0)) return unitCache[k].v;
    const t = API() ? API().trades(PL, id, 'dm', acc) : []; const l = t.filter(x => x[1] < 0);
    const v = l.length ? -l.reduce((s, x) => s + x[1], 0) / l.length : (API() ? API().riskDefault(PL, id) : 200);
    unitCache[k] = { t: S._tk || 0, v }; return v;
  }
  function entryTrades(a, e) {
    const t = API() ? API().trades(PL, e.id, 'dm', e.acc) : [], u = unit(e.id, e.acc), usdR = (e.risk || 1) / 100 * a.size;
    const f0 = e.from > a.start ? e.from : a.start;
    return t.filter(x => String(x[0]) >= f0 && (!e.to || (e.to.length > 10 ? String(x[0]) <= e.to : dayOf(x) <= e.to))).map(x => [String(x[0]), x[1] / u * usdR, key(e), x[3] || '', x[4] || '']);
  }
  function compute(a) {
    const all = []; (a.eas || []).forEach(e => entryTrades(a, e).forEach(x => all.push(x)));
    all.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    const R = a.rules, size = a.size, tgt = size * (1 + R.target / 100), ddT = size * (1 - R.ddTot / 100);
    let eq = size, peakDay = 0, minEq = size, maxDayLoss = 0, status = 'run', endDate = '', curDay = '', dayPnl = 0, dayMin = 0, ddDayNow = 0;
    const days = new Set(), pts = [[a.start + ' 00:00', size]], per = {}, ops = [];
    for (const x of all) {
      const d = x[0].slice(0, 10);
      if (d !== curDay) { curDay = d; dayPnl = 0; dayMin = 0; }
      eq += x[1]; dayPnl += x[1]; if (dayPnl < dayMin) dayMin = dayPnl;
      days.add(d); pts.push([x[0], eq]); per[x[2]] = (per[x[2]] || 0) + x[1]; ops.push(x);
      if (eq < minEq) minEq = eq;
      const dl = -dayMin / size * 100; if (dl > maxDayLoss) maxDayLoss = dl;
      if (dl >= R.ddDay || eq <= ddT) { status = 'fail'; endDate = d; break; }
      if (eq >= tgt && days.size >= (R.minDays || 0)) { status = 'pass'; endDate = d; break; }
    }
    // pérdida del día actual (sobre operaciones cerradas hoy)
    const td = today(); let tp = 0, tm = 0; ops.forEach(x => { if (x[0].slice(0, 10) === td) { tp += x[1]; if (tp < tm) tm = tp; } }); ddDayNow = -tm / size * 100;
    return { pts, eq, ret: (eq - size) / size * 100, prog: Math.max(0, (eq - size) / (tgt - size) * 100), ddTot: Math.max(0, (size - minEq) / size * 100), ddTotNow: Math.max(0, (size - eq) / size * 100), maxDayLoss, ddDayNow, days: days.size, status, endDate, per, ops };
  }
  const sc = {};
  function calc(a) { const k = a.id; if (!sc[k] || sc[k].v !== S._ver) sc[k] = { v: S._ver, r: compute(a) }; return sc[k].r; }
  const bump = () => { S._ver = (S._ver || 0) + 1; };

  /* ---------- modo automático ---------- */
  function cands(a, wantAll) {
    const d = H.data(); const items = (d && d.items) || [], act = new Set((a.eas || []).filter(e => !e.to).map(key));
    const au = Object.assign({}, AUTO0, a.auto || {});
    const out = items.map(it => {
      const t = API() ? API().trades(PL, it.id, 'dm', it.acc) : [], net = t.reduce((s, x) => s + x[1], 0), coh = H.coh(it);
      const last = (a.eas || []).filter(e => key(e) === key(it) && e.to).map(e => e.to).sort().pop() || '';
      const cool = last && (Date.parse(today()) - Date.parse(last.slice(0, 10))) / 86400000 < au.cool;
      const ok = it.risk >= au.minProb && it.cur > 0 && net > 0 && t.length >= au.minN && coh != null && coh >= au.minCoh && !cool;
      return { it, net, coh, n: t.length, ok, act: act.has(key(it)), cool };
    });
    return (wantAll ? out : out.filter(c => c.ok && !c.act)).sort((x, y) => y.it.risk - x.it.risk || (y.coh || 0) - (x.coh || 0));
  }
  function logEv(a, k, e, why, auto) { (a.log = a.log || []).push({ t: nowS(), k, id: e.id, acc: e.acc, risk: e.risk, why: why || '', auto: !!auto }); if (a.log.length > 300) a.log = a.log.slice(-300); }
  function autoOne(a) {
    if (a.mode !== 'auto' || calc(a).status !== 'run' || !H.data() || !API()) return false;
    const au = Object.assign({}, AUTO0, a.auto || {}), items = H.data().items || [], td = today(); let ch = false;
    (a.eas || []).filter(e => !e.to).forEach(e => {
      const it = items.find(x => x.id === e.id && x.acc === e.acc), days = (Date.parse(td) - Date.parse(e.from.slice(0, 10))) / 86400000;
      if (it && it.cur === 0 && e.from.slice(0, 10) < td) { e.to = nowS(); e.out = 'salió: recuperada'; logEv(a, 'out', e, 'recuperada', true); ch = true; }
      else if (days >= au.exitDays) { e.to = nowS(); e.out = 'salió: ' + au.exitDays + ' días sin recuperar'; logEv(a, 'out', e, au.exitDays + ' días sin recuperar', true); ch = true; }
    });
    const free = au.maxEas - (a.eas || []).filter(e => !e.to).length;
    if (free > 0) cands(a).slice(0, free).forEach(c => { const ne = { id: c.it.id, acc: c.it.acc, risk: au.risk, from: nowS(), to: '', why: 'entró por racha -' + c.it.cur + ', prob. ' + Math.round(c.it.risk) + ' %, coincidencia ' + c.coh + ' %' }; (a.eas = a.eas || []).push(ne); logEv(a, 'in', ne, ne.why.replace('entró por ', ''), true); ch = true; });
    if (ch) bump(); return ch;
  }
  function autoAll() { let ch = false; S.accs.forEach(a => { if (autoOne(a)) ch = true; }); return ch; }

  /* ---------- vista ---------- */
  function chart(a, r) {
    const W = 760, Hh = 230, size = a.size, tgt = size * (1 + a.rules.target / 100), ddl = size * (1 - a.rules.ddTot / 100);
    const t0 = Date.parse(r.pts[0][0].replace(' ', 'T')), t1 = Math.max(Date.parse(r.pts[r.pts.length - 1][0].replace(' ', 'T')), r.status === 'run' ? Date.now() : 0, t0 + 86400000 * 2);
    const vs = r.pts.map(p => p[1]).concat([tgt, ddl]), lo = Math.min(...vs) - size * 0.004, hi = Math.max(...vs) + size * 0.004;
    const X = t => (t - t0) / (t1 - t0) * W, Y = v => Hh - (v - lo) / (hi - lo) * Hh;
    const path = r.pts.map((p, i) => (i ? 'L' : 'M') + X(Date.parse(p[0].replace(' ', 'T'))).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ');
    let m = ''; (a.eas || []).forEach(e => { [[e.from, 'entra ' + String(e.id).replace(/_/g, '.')], [e.to, 'sale ' + String(e.id).replace(/_/g, '.')]].forEach(([d, l]) => { if (!d || d.slice(0, 10) <= a.start) return; const x = X(pdt(d)); if (x < 0 || x > W) return; m += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${Hh}" stroke="#e6b84a" stroke-dasharray="3 4" opacity=".7"><title>${E(l)} · ${d.slice(0, 16)}</title></line>`; }); });
    return `<div class="sim-chw" data-t0="${t0}" data-t1="${t1}" data-lo="${lo}" data-hi="${hi}"><svg class="sim-chsv" viewBox="0 0 ${W} ${Hh}" width="100%" height="${Hh}" preserveAspectRatio="none" style="background:rgba(0,0,0,.25);border-radius:10px">
      <line x1="0" x2="${W}" y1="${Y(tgt).toFixed(1)}" y2="${Y(tgt).toFixed(1)}" stroke="#2ee6a0" stroke-dasharray="6 5" opacity=".65"/><text x="6" y="${(Y(tgt) - 4).toFixed(1)}" fill="#2ee6a0" font-size="10">OBJETIVO ${f(tgt)}</text>
      <line x1="0" x2="${W}" y1="${Y(ddl).toFixed(1)}" y2="${Y(ddl).toFixed(1)}" stroke="#ff5d78" stroke-dasharray="6 5" opacity=".65"/><text x="6" y="${(Y(ddl) - 4).toFixed(1)}" fill="#ff5d78" font-size="10">LÍMITE DD ${f(ddl)}</text>
      <line x1="0" x2="${W}" y1="${Y(size).toFixed(1)}" y2="${Y(size).toFixed(1)}" stroke="#8b9bb2" stroke-dasharray="2 4" opacity=".4"/>${m}<path d="${path}" fill="none" stroke="#18b4ff" stroke-width="2"/></svg><div class="sim-cv" style="display:none"></div><div class="sim-cd" style="display:none"></div><div class="sim-ct" style="display:none"></div></div>`;
  }
  const zone = (v, lim) => { const p = v / lim; return p >= 0.8 ? '#ff5d78' : p >= 0.5 ? '#e6b84a' : '#2ee6a0'; };
  const stPill = r => r.status === 'pass' ? '<span class="pill" style="border-color:#2ee6a0;color:#2ee6a0">✔ APROBADA</span>' : r.status === 'fail' ? '<span class="pill" style="border-color:#ff5d78;color:#ff5d78">✖ SUSPENDIDA</span>' : '<span class="pill" style="border-color:#e6b84a;color:#e6b84a">EN CURSO</span>';
  const inp = (k, v, w, ty) => `<input class="sim-in" data-k="${k}" value="${E(v)}" style="width:${w || 70}px" ${ty ? 'type="' + ty + '"' : ''}>`;

  function html() { try { return html0(); } catch (e) { S.form = null; return '<div class="bn err">Error en el simulador: ' + E(e.message) + '</div>'; } }
  function html0() {
    if (!S.loaded) { load(); return '<div class="empty2">Cargando el simulador…</div>'; }
    let h = '';
    if (S.err) h += `<div class="bn err">${E(S.err)}</div>`;
    if (!S.canSave) h += '<div class="bn warn">No encuentro la carpeta de <b>Cuentas VPS</b> ni la de la Librería: las cuentas no se podrán guardar. Elige una en ⚙ Configuración.</div>';
    h += `<div class="dtabs">${S.accs.map(a => { const r = calc(a); return `<div class="dt ${a.id === S.sel ? 'on' : ''}" data-sel="${a.id}">${r.status === 'pass' ? '✔ ' : r.status === 'fail' ? '✖ ' : '🧪 '}${E(a.name)}</div>`; }).join('')}<div class="dt" data-newacc="1" style="color:var(--blue)">＋ Nueva cuenta</div></div>`;
    if (S.form) h += newForm();
    const a = S.accs.find(x => x.id === S.sel);
    if (!a) return h + (S.form ? '' : '<div class="empty" style="padding:30px">Aún no hay cuentas de simulación. Pulsa <b>＋ Nueva cuenta</b> para crear tu primer examen virtual.</div>');
    const r = calc(a), run = r.status === 'run', R = a.rules;
    h += noticeBox(a);
    h += `<div class="sim-wrap"><div class="sim-main">
      <div class="box" style="padding:14px"><div class="sim-hd"><div><b style="font-size:16px">${E(a.name)}</b> ${stPill(r)} <span class="d" style="color:var(--dim);font-size:12px">${a.mode === 'auto' ? '⚡ automática' : '✋ manual'} · desde ${a.start}${r.endDate ? ' · cerrada el ' + r.endDate : ''}</span></div>
      <div class="sim-btns"><button class="btn p" data-addea="1" ${run ? '' : 'disabled'}>＋ Añadir EA</button><button class="btn" data-restart="1">↺ Reiniciar</button><button class="btn" data-delacc="1">🗑</button></div></div>
      <div class="cards" style="grid-template-columns:repeat(6,1fr);margin:12px 0">
        <div class="card"><div class="k">Equity</div><div class="v" style="color:${r.ret >= 0 ? '#2ee6a0' : '#ff5d78'}">$ ${f(r.eq)}</div></div>
        <div class="card"><div class="k">Resultado</div><div class="v" style="color:${r.ret >= 0 ? '#2ee6a0' : '#ff5d78'}">${pc(r.ret)}</div></div>
        <div class="card"><div class="k">Objetivo ${R.target} %</div><div class="v">${f(Math.min(r.prog, 999), 0)} %</div><div class="rbar"><i style="width:${Math.min(r.prog, 100)}%;background:#2ee6a0"></i></div></div>
        <div class="card"><div class="k">DD diario (máx ${R.ddDay} %)</div><div class="v" style="color:${zone(r.ddDayNow, R.ddDay)}">${f(r.ddDayNow, 2)} %</div><div class="rbar"><i style="width:${Math.min(r.ddDayNow / R.ddDay * 100, 100)}%;background:${zone(r.ddDayNow, R.ddDay)}"></i></div></div>
        <div class="card"><div class="k">DD total (máx ${R.ddTot} %)</div><div class="v" style="color:${zone(r.ddTotNow, R.ddTot)}">${f(r.ddTotNow, 2)} %</div><div class="rbar"><i style="width:${Math.min(r.ddTotNow / R.ddTot * 100, 100)}%;background:${zone(r.ddTotNow, R.ddTot)}"></i></div></div>
        <div class="card"><div class="k">Días operados</div><div class="v">${r.days}<span style="font-size:12px;color:var(--dim)"> / mín ${R.minDays || 0}</span></div><div class="rbar"><i style="width:${R.minDays ? Math.min(r.days / R.minDays * 100, 100) : 100}%;background:#2ee6a0"></i></div></div></div>
      ${chart(a, r)}<div style="color:var(--dimmer);font-size:11px;margin-top:5px">┆ línea dorada = un EA entra o sale · verde = objetivo · rojo = límite de DD total</div></div>
      ${addEaBox(a)}
      <div class="box" style="margin-top:14px;padding:14px"><h4>EAs de esta cuenta</h4>${easTable(a, r, run)}</div>
      <div class="box" style="margin-top:14px;padding:14px"><h4>Últimas operaciones simuladas</h4>${opsTable(a, r)}</div>${logBox(a)}</div>
      <div class="sim-side">${rulesBox(a)}${a.mode === 'auto' ? autoBox(a) : ''}${candBox(a)}</div></div>`;
    if (S.msg) { h += `<div class="d" style="color:var(--dim);font-size:11px;margin-top:6px">${E(S.msg)}</div>`; S.msg = ''; }
    return h;
  }
  function newForm() {
    const x = S.form;
    return `<div class="box" style="padding:14px;margin-bottom:12px"><h4>Nueva cuenta de simulación</h4><div class="sim-row">
      <label>Nombre ${inp('nm', x.name, 170)}</label>
      <label>Plan <select class="sim-in" data-k="preset">${PRESETS.map((p, i) => `<option value="${i}" ${x.preset == i ? 'selected' : ''}>${E(p[0])}</option>`).join('')}</select></label>
      <label>Tamaño $ ${inp('size', x.size, 90)}</label>
      <label>Inicio ${inp('start', x.start, 110, 'date')}</label>
      <label>Modo <select class="sim-in" data-k="mode"><option value="manual" ${x.mode === 'manual' ? 'selected' : ''}>✋ Manual</option><option value="auto" ${x.mode === 'auto' ? 'selected' : ''}>⚡ Automático</option></select></label>
      <button class="btn p" data-mkacc="1">Crear</button><button class="btn" data-cancelform="1">Cancelar</button></div>
      <div style="color:var(--dimmer);font-size:11px;margin-top:8px">Las reglas de cada plan son valores por defecto y se pueden editar después: confírmalas en la web de la empresa.</div></div>`;
  }
  function addEaBox(a) {
    const x = S.addEa; if (!x) return '';
    const items = (H.data() && H.data().items) || [], act = new Set((a.eas || []).filter(e => !e.to).map(key));
    const L = items.filter(it => !act.has(key(it))).sort((p, q) => q.risk - p.risk);
    return `<div class="box" style="padding:14px;margin-top:14px"><h4>Añadir un EA a ${E(a.name)}</h4><div class="sim-row">
      <div><label style="display:block">Buscar EA</label><div class="sim-find"><span>🔍</span><input id="eaQ" class="sim-in" placeholder="número (2.22 o 222161), activo (NQ, oro)…" value="${E(x.q || '')}" autocomplete="off"><span class="sim-fx" id="eaQx" title="Borrar">✕</span></div><div class="sim-fcnt" id="eaCnt"></div><select class="sim-in sim-flist" data-k="eaSel" size="7" style="min-width:560px">${L.map(it => { const c = H.coh(it); return `<option value="${E(key(it))}" ${x.sel === key(it) ? 'selected' : ''}>${String(it.id).replace(/_/g, '.')} · ${E(it.acc)} · racha -${it.cur} · prob. ${Math.round(it.risk)} % · coinc. ${c == null ? '—' : c + ' %'}</option>`; }).join('')}</select></div>
      <label>Riesgo % ${inp('eaRisk', x.risk, 60)}</label><label>Entra el ${inp('eaFrom', x.from, 120, 'date')}</label>
      <button class="btn p" data-doadd="1">Añadir</button><button class="btn" data-canceladd="1">Cancelar</button></div></div>`;
  }
  function easTable(a, r, run) {
    const L = (a.eas || []).slice().sort((p, q) => (p.to ? 1 : 0) - (q.to ? 1 : 0) || (p.from < q.from ? 1 : -1));
    if (!L.length) return '<div class="empty" style="padding:18px">Todavía no hay EAs. ' + (a.mode === 'auto' ? 'Entrarán solos cuando cumplan las reglas.' : 'Pulsa «＋ Añadir EA».') + '</div>';
    const items = (H.data() && H.data().items) || [];
    return `<div class="rcw2"><table class="mt"><tr><th style="text-align:left">EA</th><th style="text-align:left">Cuenta demo</th><th>Riesgo</th><th>Entró</th><th>Salió</th><th>Aporta</th><th>Racha demo</th><th style="text-align:left">Motivo</th><th></th></tr>${L.map(e => {
      const it = items.find(x => x.id === e.id && x.acc === e.acc), p = r.per[key(e)] || 0;
      return `<tr style="${e.to ? 'opacity:.55' : ''}"><td style="text-align:left"><b>${sid(e.id)}</b>${gb(e.id)}</td><td style="text-align:left">${E(e.acc)}</td><td>${run && !e.to ? `<input class="sim-in" data-eartk="${E(key(e))}" value="${e.risk}" style="width:52px"> %` : e.risk + ' %'}</td><td>${e.from.slice(0, 10)}${e.from.length > 10 ? ' <span style="color:var(--dim);font-size:11px">' + e.from.slice(11, 16) + '</span>' : ''}${run && !e.to && e.from.slice(0, 10) === today() && e.from.length === 10 ? ` <button class="btn" data-now="${E(key(e))}" title="Entró hoy: pone la entrada en este momento y NO cuenta lo que ya había cerrado antes" style="padding:2px 7px;font-size:11px">⏱ ahora</button>` : ''}</td><td>${e.to ? e.to.slice(0, 10) : '<span class="pill" style="border-color:#2ee6a0;color:#2ee6a0">activo</span>'}</td><td style="color:${p >= 0 ? '#2ee6a0' : '#ff5d78'}">${usd(p)}</td><td>${it ? (it.cur ? '<span style="color:#ff5d78">-' + it.cur + '</span>' : '<span style="color:#e6b84a">recuperada</span>') : '—'}</td><td style="text-align:left;color:var(--dim);font-size:11.5px">${E(e.out || e.why || '')}</td><td>${run && !e.to ? `<button class="btn" data-out="${E(key(e))}" style="color:#ff5d78;border-color:#ff5d78">Sacar</button>` : run ? `<button class="btn" data-del="${(a.eas || []).indexOf(e)}" title="Borra este EA del historial de la cuenta y quita lo que aportó" style="padding:2px 8px;font-size:11px">🗑 borrar</button>` : ''}</td></tr>`;
    }).join('')}</table></div>`;
  }
  const gb = id => { const inL = H.libHas ? H.libHas(id) : false, d = P === 'mt5' ? window.demo5 : window.demo4;
    return `<button class="gbtn" data-gl="${E(id)}" ${inL ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${inL ? 'Ver la ficha en la Librería' : 'Este EA no está en la Librería'}">📚</button><button class="gbtn" data-gd="${E(id)}" ${d ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="Ver este EA en Demo real">📈</button>`; };
  const dirPill = d => d === 'L' ? '<span class="sim-dir l">▲ LARGO</span>' : d === 'S' ? '<span class="sim-dir s">▼ CORTO</span>' : '<span style="color:var(--dimmer)">—</span>';
  function opsTable(a, r) {
    const L = r.ops.slice(-12).reverse(); if (!L.length) return '<div class="empty" style="padding:14px">Aún no hay operaciones cerradas desde la entrada de los EAs.</div>';
    return `<div class="rcw2"><table class="mt"><tr><th style="text-align:left">Cierre</th><th style="text-align:left">EA</th><th style="text-align:left">Activo</th><th>Dirección</th><th>Resultado simulado</th></tr>${L.map(x => `<tr><td style="text-align:left">${E(x[0].slice(0, 16))}</td><td style="text-align:left">${sid(x[2].split('|')[0])}${gb(x[2].split('|')[0])}</td><td style="text-align:left"><b style="color:var(--blue)">${E(x[4] || '—')}</b></td><td>${dirPill(x[3])}</td><td style="color:${x[1] >= 0 ? '#2ee6a0' : '#ff5d78'}">${usd(x[1])}</td></tr>`).join('')}</table></div>`;
  }
  const seenKey = a => 'sim_seen_' + PL + '_' + a.id;
  const getSeen = a => { try { return localStorage.getItem(seenKey(a)) || ''; } catch (e) { return ''; } };
  const setSeen = a => { try { localStorage.setItem(seenKey(a), nowS()); } catch (e) { } };
  const evTxt = x => (x.k === 'in' ? '➕ Entra ' : '➖ Sale ') + '<b>' + sid(x.id) + '</b>' + (x.k === 'in' && x.risk ? ' (riesgo ' + x.risk + ' %)' : '') + ' · ' + E(x.why || '') + (x.auto ? ' · ⚡ auto' : ' · ✋ a mano');
  const dmy = t => String(t).slice(8, 10) + '/' + String(t).slice(5, 7) + '/' + String(t).slice(0, 4) + ' ' + String(t).slice(11, 16);
  function noticeBox(a) {
    const seen = getSeen(a), L = (a.log || []).filter(x => x.auto && x.t > seen); if (!L.length) return '';
    if (!seen) { setSeen(a); return ''; }
    return `<div class="bn warn" style="margin-bottom:12px"><b>⚡ El modo automático ha movido EAs en «${E(a.name)}»</b>${L.slice(-8).reverse().map(x => `<div style="margin-top:4px;font-size:12.5px">${dmy(x.t)} · ${evTxt(x)}</div>`).join('')}<div style="margin-top:8px"><button class="btn" data-seen="1">Entendido</button></div></div>`;
  }
  function logBox(a) {
    const L = (a.log || []).slice(-20).reverse();
    return `<div class="box" style="padding:14px;margin-top:14px"><h4>Historial de cambios</h4>${L.length ? L.map(x => `<div style="font-size:12.5px;padding:4px 0;border-top:1px solid rgba(255,255,255,.06)"><span style="color:var(--dim)">${dmy(x.t)}</span> · ${evTxt(x)}</div>`).join('') : '<div class="empty" style="padding:10px">Aún no hay cambios. Aquí verás cuándo entra o sale cada EA.</div>'}</div>`;
  }
  function rulesBox(a) {
    const R = a.rules;
    return `<div class="box" style="padding:14px"><h4>Reglas del examen <span style="color:var(--dimmer);font-weight:400;font-size:11px">(editables)</span></h4>
      <div class="sim-rule"><span>Tamaño de la cuenta $</span>${inp('r_size', a.size, 90)}</div>
      <div class="sim-rule"><span>Objetivo de beneficio %</span>${inp('r_target', R.target, 60)}</div>
      <div class="sim-rule"><span>DD diario máximo %</span>${inp('r_ddDay', R.ddDay, 60)}</div>
      <div class="sim-rule"><span>DD total máximo % (estático)</span>${inp('r_ddTot', R.ddTot, 60)}</div>
      <div class="sim-rule"><span>Días mínimos de trading</span>${inp('r_minDays', R.minDays, 60)}</div>
      <div class="sim-rule"><span>Modo</span><select class="sim-in" data-k="r_mode"><option value="manual" ${a.mode !== 'auto' ? 'selected' : ''}>✋ Manual</option><option value="auto" ${a.mode === 'auto' ? 'selected' : ''}>⚡ Automático</option></select></div>
      <div style="color:var(--dimmer);font-size:11px;margin-top:8px;line-height:1.45">El DD se calcula con operaciones cerradas, sobre el tamaño inicial. Puede diferir algo de lo que cuenta la empresa.</div></div>`;
  }
  function autoBox(a) {
    const u = Object.assign({}, AUTO0, a.auto || {});
    return `<div class="box" style="padding:14px;margin-top:14px"><h4>⚡ Reglas del modo automático</h4>
      <div class="sim-rule"><span>Probabilidad de racha mínima %</span>${inp('a_minProb', u.minProb, 60)}</div>
      <div class="sim-rule"><span>Coincidencia con el backtest mín. %</span>${inp('a_minCoh', u.minCoh, 60)}</div>
      <div class="sim-rule"><span>Operaciones mínimas en demo</span>${inp('a_minN', u.minN, 60)}</div>
      <div class="sim-rule"><span>Máximo de EAs a la vez</span>${inp('a_maxEas', u.maxEas, 60)}</div>
      <div class="sim-rule"><span>Riesgo con el que entran %</span>${inp('a_risk', u.risk, 60)}</div>
      <div class="sim-rule"><span>Salen tras X días sin recuperar</span>${inp('a_exitDays', u.exitDays, 60)}</div>
      <div class="sim-rule"><span>No repetir EA durante (días)</span>${inp('a_cool', u.cool, 60)}</div>
      <div style="color:var(--dimmer);font-size:11px;margin-top:8px;line-height:1.45">Entra un EA con demo en positivo, racha negativa y buena coincidencia con el backtest. Sale cuando recupera. Los cambios se deciden al abrir o refrescar la Library.</div></div>`;
  }
  function candBox(a) {
    const L = cands(a, true).slice(0, 8); if (!L.length) return '';
    return `<div class="box" style="padding:14px;margin-top:14px"><h4>Candidatos de Rachas</h4><table class="mt"><tr><th style="text-align:left">EA</th><th>Racha</th><th>Prob.</th><th>Coinc.</th><th></th></tr>${L.map(c => `<tr style="${c.act ? 'opacity:.5' : ''}"><td style="text-align:left"><b>${sid(c.it.id)}</b></td><td style="color:#ff5d78">${c.it.cur ? '-' + c.it.cur : '—'}</td><td>${Math.round(c.it.risk)} %</td><td>${c.coh == null ? '—' : c.coh + ' %'}</td><td>${c.act ? 'dentro' : c.ok ? `<button class="btn" data-cand="${E(key(c.it))}">＋</button>` : '<span style="color:var(--dimmer)">no cumple</span>'}</td></tr>`).join('')}</table></div>`;
  }

  /* ---------- eventos ---------- */
  function bind(el) {
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
    const cur = () => S.accs.find(x => x.id === S.sel);
    const done = () => { bump(); save(true); };
    const hov = () => {
      const w = $('.sim-chw'), a = cur(); if (!w || !a) return;
      const r = calc(a), svg = w.querySelector('.sim-chsv'), cv = w.querySelector('.sim-cv'), cd = w.querySelector('.sim-cd'), ct = w.querySelector('.sim-ct');
      const t0 = +w.dataset.t0, t1 = +w.dataset.t1, lo = +w.dataset.lo, hi = +w.dataset.hi;
      const P = r.pts.map(q => [Date.parse(String(q[0]).replace(' ', 'T')), q[1], q[0]]);
      const hide = () => { cv.style.display = cd.style.display = ct.style.display = 'none'; };
      svg.onmouseleave = hide;
      svg.onmousemove = ev => {
        const bb = svg.getBoundingClientRect(), fx = (ev.clientX - bb.left) / bb.width, t = t0 + fx * (t1 - t0);
        let k = 0; for (let i = 0; i < P.length; i++) { if (P[i][0] <= t) k = i; else break; }
        const q = P[k], x = (q[0] - t0) / (t1 - t0) * bb.width, y = bb.height - (q[1] - lo) / (hi - lo) * bb.height, ret = (q[1] - a.size) / a.size * 100;
        cv.style.cssText = `display:block;left:${x}px;top:0;height:${bb.height}px`;
        cd.style.cssText = `display:block;left:${x}px;top:${y}px`;
        ct.innerHTML = `<span class="d">${E(String(q[2]).slice(8, 10) + '/' + String(q[2]).slice(5, 7) + ' ' + String(q[2]).slice(11, 16))}</span><br><b>${f(q[1])} $</b> <span style="color:${ret >= 0 ? '#2ee6a0' : '#ff5d78'}">${pc(ret)}</span>`;
        ct.style.display = 'block';
        const tw = ct.offsetWidth, th = ct.offsetHeight, right = x + 14 + tw < bb.width;
        const below = y + 14 + th < bb.height, ty = below ? y + 14 : Math.max(2, y - th - 14);
        ct.style.left = (right ? x + 12 : Math.max(2, x - tw - 12)) + 'px'; ct.style.top = ty + 'px';
      };
    };
    hov();
    $$('[data-gl]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (!b.disabled && window.goFicha) window.goFicha(P, b.dataset.gl); });
    $$('[data-gd]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const d = P === 'mt5' ? window.demo5 : window.demo4; if (d && d.openEA) d.openEA(b.dataset.gd, ''); });
    $$('[data-seen]').forEach(x => x.onclick = () => { const a = cur(); if (a) { setSeen(a); H.repaint(); } });
    $$('[data-sel]').forEach(x => x.onclick = () => { S.sel = x.dataset.sel; S.addEa = null; H.repaint(); });
    $$('[data-newacc]').forEach(x => x.onclick = () => { S.form = { name: 'Examen ' + (S.accs.length + 1), preset: 0, size: 100000, start: today(), mode: 'manual' }; H.repaint(); });
    $$('[data-cancelform]').forEach(x => x.onclick = () => { S.form = null; H.repaint(); });
    $$('.sim-in[data-k]').forEach(i => { if (S.form && ['nm', 'preset', 'size', 'start', 'mode'].includes(i.dataset.k)) i.onchange = () => { const k = i.dataset.k; S.form[k === 'nm' ? 'name' : k] = i.value; }; });
    $$('[data-mkacc]').forEach(x => x.onclick = () => {
      const fm = S.form, p = PRESETS[+fm.preset] || PRESETS[3], size = Math.max(1000, +fm.size || 100000);
      const a = { id: uid(), name: String(fm.name || 'Examen').slice(0, 40), size, start: fm.start || today(), mode: fm.mode, rules: { target: p[1], ddDay: p[2], ddTot: p[3], minDays: p[4], plan: p[0] }, eas: [], auto: Object.assign({}, AUTO0) };
      S.accs.push(a); S.sel = a.id; S.form = null;
      try { if (a.mode === 'auto') autoOne(a); } catch (e) { S.err = 'La cuenta se creó, pero el modo automático falló: ' + e.message; }
      done();
    });
    $$('[data-delacc]').forEach(x => x.onclick = () => { const a = cur(); if (a && confirm('¿Borrar la cuenta «' + a.name + '» del simulador?')) { S.accs = S.accs.filter(y => y.id !== a.id); S.sel = (S.accs[0] || {}).id || ''; done(); } });
    $$('[data-restart]').forEach(x => x.onclick = () => {
      const a = cur(); if (!a || !confirm('Reiniciar «' + a.name + '»: la cuenta vuelve a empezar hoy con los EAs que están activos. ¿Seguro?')) return;
      const td = today(); a.start = td; a.eas = (a.eas || []).filter(e => !e.to).map(e => Object.assign({}, e, { from: nowS() })); done();
    });
    $$('[data-addea]').forEach(x => x.onclick = () => { S.addEa = { sel: '', risk: (cur().auto || AUTO0).risk || 1, from: today() }; H.repaint(); });
    $$('[data-canceladd]').forEach(x => x.onclick = () => { S.addEa = null; H.repaint(); });
    $$('.sim-in[data-k]').forEach(i => { if (S.addEa && ['eaSel', 'eaRisk', 'eaFrom'].includes(i.dataset.k)) i.onchange = () => { const k = i.dataset.k; if (k === 'eaSel') S.addEa.sel = i.value; if (k === 'eaRisk') S.addEa.risk = i.value; if (k === 'eaFrom') S.addEa.from = i.value; }; });
    (() => {   // buscador de EA (Añadir EA a mano)
      const q = $('#eaQ'), sel = $('[data-k="eaSel"]'), cnt = $('#eaCnt'); if (!q || !sel) return;
      const N = t => String(t).toLowerCase().replace(/[_\s]/g, '.'), D = t => N(t).replace(/\./g, ''), AL = { oro: 'xau', gold: 'xau', nasdaq: 'nq', petroleo: 'oil', 'petróleo': 'oil' };
      const all = [...sel.options].map(o => ({ o, t: N(o.text.split(' · racha')[0]), d: D(o.text.split(' · racha')[0]) }));
      const run = () => {
        let v = q.value.trim().toLowerCase(); S.addEa.q = q.value; v = AL[v] || v;
        const vn = N(v), vd = D(v); let n = 0, first = null;
        all.forEach(r => { const ok = !v || r.t.includes(vn) || (vd && /^[0-9.]+$/.test(v) && r.d.includes(vd)); r.o.hidden = !ok; r.o.disabled = !ok; if (ok) { n++; if (!first) first = r.o; } });
        if (first && (sel.selectedOptions[0] == null || sel.selectedOptions[0].hidden)) { sel.value = first.value; S.addEa.sel = first.value; }
        if (!first) { sel.selectedIndex = -1; S.addEa.sel = ''; }
        cnt.textContent = n + ' de ' + all.length + ' EAs' + (n ? '' : ' · ninguno coincide');
      };
      q.oninput = run; run();
      q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('[data-doadd]'); if (b) b.click(); } else if (e.key === 'ArrowDown') { e.preventDefault(); sel.focus(); } };
      $('#eaQx').onclick = () => { q.value = ''; run(); q.focus(); };
      sel.ondblclick = () => { const b = $('[data-doadd]'); if (b) b.click(); };
    })();
    $$('[data-doadd]').forEach(x => x.onclick = () => {
      const a = cur(), sel = $('[data-k="eaSel"]'), k = sel ? sel.value : S.addEa.sel; if (!a || !k) return;
      const [id, ...rest] = k.split('|'), acc = rest.join('|'), risk = Math.max(0.05, +String($('[data-k="eaRisk"]').value).replace(',', '.') || 1), from = $('[data-k="eaFrom"]').value || today(); if (from === today()) from = nowS();   // añadido hoy: solo cuentan las operaciones que cierren DESPUÉS de este momento
      (a.eas = a.eas || []).push({ id, acc, risk, from, to: '', why: 'añadido a mano' }); S.addEa = null; done();
    });
    $$('[data-cand]').forEach(x => x.onclick = () => {
      const a = cur(); if (!a) return; const [id, ...rest] = x.dataset.cand.split('|'), acc = rest.join('|'), it = ((H.data() || {}).items || []).find(i => i.id === id && i.acc === acc);
      const ne = { id, acc, risk: (a.auto || AUTO0).risk || 1, from: nowS(), to: '', why: it ? 'añadido desde candidatos (racha -' + it.cur + ', prob. ' + Math.round(it.risk) + ' %)' : 'añadido desde candidatos' }; (a.eas = a.eas || []).push(ne); logEv(a, 'in', ne, 'a mano', false); done();
    });
    $$('[data-out]').forEach(x => x.onclick = () => { const a = cur(), k = x.dataset.out; const e = a && (a.eas || []).find(y => key(y) === k && !y.to); if (e) { e.to = nowS(); e.out = 'sacado a mano'; logEv(a, 'out', e, 'a mano', false); done(); } });
    $$('[data-del]').forEach(b => b.onclick = () => { const a = cur(), e = a && (a.eas || [])[+b.dataset.del]; if (e && e.to && confirm('¿Borrar ' + String(e.id).replace(/_/g, '.') + ' del historial de «' + a.name + '»? Se quita también lo que aportó (' + usd(calc(a).per[key(e)] || 0) + ').')) { a.eas = a.eas.filter(y => y !== e); done(); } });
    $$('[data-now]').forEach(b => b.onclick = () => { const a = cur(), e = a && (a.eas || []).find(y => key(y) === b.dataset.now && !y.to); if (e) { e.from = nowS(); done(); } });
    $$('[data-eartk]').forEach(i => i.onchange = () => { const a = cur(), e = a && (a.eas || []).find(y => key(y) === i.dataset.eartk && !y.to); const v = +String(i.value).replace(',', '.'); if (e && v > 0) { e.risk = v; done(); } });
    $$('.sim-in[data-k^="r_"],.sim-in[data-k^="a_"]').forEach(i => i.onchange = () => {
      const a = cur(); if (!a) return; const k = i.dataset.k, raw = String(i.value).replace(',', '.'), v = +raw;
      if (k === 'r_mode') { a.mode = i.value; if (a.mode === 'auto' && !a.auto) a.auto = Object.assign({}, AUTO0); done(); return; }
      if (!(v >= 0) || raw === '') return;
      if (k === 'r_size') a.size = Math.max(1000, v); else if (k.startsWith('r_')) a.rules[k.slice(2)] = v; else { a.auto = Object.assign({}, AUTO0, a.auto || {}); a.auto[k.slice(2)] = v; }
      done();
    });
  }
  /* añadir un EA desde Rachas (Ranking): elige cuenta y riesgo */
  async function openAdd(it) {
    if (!S.loaded) { await load(); }
    const old = document.getElementById('simAddDlg'); if (old) old.remove();
    const run = S.accs.filter(a => calc(a).status === 'run'), c = H.coh(it), au = x => (x.auto || AUTO0).risk || 1;
    const ov = document.createElement('div'); ov.id = 'simAddDlg'; ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center';
    const head = `<b style="font-size:15px">🧪 Añadir ${String(it.id).replace(/_/g, '.')} al simulador</b><div style="color:var(--dim);font-size:12px;margin:6px 0 12px">${E(it.acc)} · racha ${it.cur ? '-' + it.cur : '—'} · prob. ${Math.round(it.risk)} % · coincidencia ${c == null ? '—' : c + ' %'}</div>`;
    if (!run.length) {
      ov.innerHTML = `<div class="box" style="padding:18px;max-width:420px">${head}<div style="font-size:13px;margin-bottom:12px">No tienes ninguna cuenta de simulación en curso. Crea una en la vista <b>🧪 Simulador</b> y vuelve a pulsar.</div><div style="text-align:right"><button class="btn" data-x="1">Cerrar</button></div></div>`;
    } else {
      ov.innerHTML = `<div class="box" style="padding:18px;min-width:380px">${head}<div class="sim-row"><label>Cuenta <select class="sim-in" id="sdA">${run.map(a => `<option value="${a.id}" ${a.id === S.sel ? 'selected' : ''}>${E(a.name)}${(a.eas || []).some(e => !e.to && key(e) === key(it)) ? ' (ya está)' : ''}</option>`).join('')}</select></label><label>Riesgo % <input class="sim-in" id="sdR" value="${au(run[0])}" style="width:60px"></label></div><div style="text-align:right;margin-top:14px;display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-x="1">Cancelar</button><button class="btn p" id="sdGo">Añadir</button></div></div>`;
    }
    document.body.appendChild(ov);
    ov.onclick = e => { if (e.target === ov || (e.target.dataset && e.target.dataset.x)) ov.remove(); };
    const go = ov.querySelector('#sdGo');
    if (go) go.onclick = () => {
      const a = S.accs.find(x => x.id === ov.querySelector('#sdA').value); if (!a) return;
      if ((a.eas || []).some(e => !e.to && key(e) === key(it))) { ov.remove(); S.sel = a.id; H.repaint(); return; }
      const risk = Math.max(0.05, +String(ov.querySelector('#sdR').value).replace(',', '.') || 1);
      (a.eas = a.eas || []).push({ id: it.id, acc: it.acc, risk, from: nowS(), to: '', why: 'añadido desde Ranking (racha ' + (it.cur ? '-' + it.cur : '—') + ', prob. ' + Math.round(it.risk) + ' %' + (c == null ? '' : ', coincidencia ' + c + ' %') + ')' });
      S.sel = a.id; bump(); save(true); ov.remove();
      if (window.toast) toast('Añadido a «' + a.name + '». Míralo en 🧪 Simulador.');
    };
  }
  return { html, bind, load, openAdd, invalidate: () => { bump(); S._tk = (S._tk || 0) + 1; }, autoAll: () => { if (S.loaded && autoAll()) save(true); }, state: S };
}
