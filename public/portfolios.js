// public/portfolios.js — Portafolios manuales (MT4 / MT5 separados). Datos a elegir: Demo real o Backtest SQX.
// Los portafolios se guardan en Drive (portafolios.json dentro de la carpeta de la Librería de cada plataforma).
(function () {
  // el desplegable de cuentas se cierra al pulsar fuera o con Esc
  document.addEventListener('click', e => { const d = document.getElementById('pAccD'); if (d && d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const d = document.getElementById('pAccD'); if (d) d.open = false; } });
  const accOk = (acc, t) => !acc || String(acc).split('|').includes(t[2]), accTxt = acc => String(acc || '').split('|').join(', '), accOne = acc => (acc && !String(acc).includes('|') ? acc : '');
  const S = { p: 'mt4', mode: 'man', src: 'demo', dir: ['long', 'short', 'both'], acc: '', size: 100000, q: '', active: null, cache: {}, mc: {}, saveT: null, auto: null };
  try { const v = Number(localStorage.getItem('fgxPortSize')); if (v > 0) S.size = v; const s = localStorage.getItem('fgxPortSrc'); if (s === 'bt' || s === 'demo') S.src = s; const dr = JSON.parse(localStorage.getItem('fgxPortDir2') || 'null'); if (Array.isArray(dr) && dr.length && dr.every(x => ['long', 'short', 'both'].includes(x))) S.dir = dr; } catch (e) { /* sin almacenamiento */ }
  const base = p => (p === 'mt5' ? '/api/mt5' : '/api');
  const C = () => S.cache[S.p];
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- operaciones y métricas ---------- */
  function trades(id) {
    const st = C().data.strategies[id]; if (!st) return [];
    if (S.src === 'bt') return st.bt || [];
    return (st.dm || []).filter(t => accOk(S.acc, t));
  }
  const avgL = id => { const k = 'L|' + S.p + S.src + S.acc + '|' + id; if (S.mc[k] !== undefined) return S.mc[k]; const l = trades(id).filter(t => t[1] < 0); return (S.mc[k] = l.length ? -l.reduce((a, t) => a + t[1], 0) / l.length : 0); };
  const mult = (id, risk) => { const r = risk && Number(risk[id]), a = avgL(id); return r > 0 && a > 0 ? r / a : 1; };
  function calc(ids, risk) {
    const tr = []; let used = 0;
    ids.forEach(i => { const t = trades(i), m = mult(i, risk); if (t.length) used++; t.forEach(x => tr.push(m === 1 ? x : [x[0], x[1] * m])); });
    tr.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    let eq = 0, pk = 0, dd = 0, w = 0, l = 0, wn = 0; const curve = [0], dates = [null], mon = {};
    tr.forEach(t => {
      const v = t[1]; eq += v; curve.push(eq); dates.push(t[0]); if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq;
      if (v > 0) { w += v; wn++; } else l += v;
      const m = t[0].slice(0, 7), d = t[0].slice(0, 10), o = mon[m] = mon[m] || { p: 0, n: 0, w: 0, days: {} };
      o.p += v; o.n++; if (v > 0) o.w++; o.days[d] = (o.days[d] || 0) + v;
    });
    return { n: tr.length, net: eq, dd, wr: tr.length ? 100 * wn / tr.length : 0, pf: l ? w / Math.abs(l) : 0, curve, dates, mon, used, from: tr.length ? tr[0][0].slice(0, 10) : '', to: tr.length ? tr[tr.length - 1][0].slice(0, 10) : '' };
  }

  /* ---------- correlación entre estrategias (P&L diario, días laborables, ventana común de cada pareja) ---------- */
  const dayIdx = d => Math.floor(Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 864e5);
  function corrMatrix(ids, get) {
    const ser = ids.map(id => { const m = new Map(); let a = Infinity, b = -Infinity; get(id).forEach(t => { const d = dayIdx(t[0]); m.set(d, (m.get(d) || 0) + t[1]); if (d < a) a = d; if (d > b) b = d; }); return { m, a, b }; });
    const n = ids.length, M = ids.map(() => new Array(n).fill(null)); let sum = 0, cnt = 0, mx = null;
    for (let i = 0; i < n; i++) {
      M[i][i] = 1;
      for (let j = i + 1; j < n; j++) {
        const A = ser[i], B = ser[j], lo = Math.max(A.a, B.a), hi = Math.min(A.b, B.b); let r = null;
        if (isFinite(lo) && isFinite(hi) && hi - lo >= 28) {
          let k = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
          for (let d = lo; d <= hi; d++) { const w = (d + 4) % 7; if (w === 0 || w === 6) continue; const x = A.m.get(d) || 0, y = B.m.get(d) || 0; k++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
          const vx = sxx - sx * sx / k, vy = syy - sy * sy / k; if (k > 10 && vx > 0 && vy > 0) r = (sxy - sx * sy / k) / Math.sqrt(vx * vy);
        }
        M[i][j] = M[j][i] = r;
        if (r !== null) { sum += r; cnt++; if (!mx || r > mx.v) mx = { v: r, a: ids[i], b: ids[j] }; }
      }
    }
    return { ids, M, avg: cnt ? sum / cnt : null, max: mx, pairs: cnt };
  }
  const corrColor = r => (r === null ? 'transparent' : r > 0.6 ? 'rgba(255,93,120,.55)' : r > 0.3 ? 'rgba(230,184,74,.42)' : 'rgba(46,230,160,.26)');
  const corrCls = r => (r === null ? 'var(--dim)' : r > 0.6 ? 'var(--red)' : r > 0.3 ? 'var(--gold)' : 'var(--green)');
  const pc = r => (r === null ? '—' : Math.round(r * 100) + '%');
  const corrSummary = C => (C.avg === null ? '' : `Correl. media <b style="color:${corrCls(C.avg)}">${pc(C.avg)}</b> · máx <b style="color:${corrCls(C.max.v)}" title="${esc(C.max.a)} y ${esc(C.max.b)}">${pc(C.max.v)}</b>`);
  // aviso cuando un EA del portafolio no tiene operaciones de demo: explica por qué y enseña lo que la app no reconoce
  function noDemoBox(p) {
    if (S.src !== 'demo') return '';
    const miss = p.ids.filter(id => !trades(id).length); if (!miss.length) return '';
    const um = (C().data && C().data.unmatched) || [], uid = id => String(id).replace(/_/g, '.');
    const hint = id => { const [a, b, c] = String(id).split(/[_.]/), re = new RegExp('(^|\\D)' + a + '\\D{1,3}' + b + '\\D{1,3}' + c + '(\\D|$)'); const h = um.filter(u => re.test(u.ea) || re.test(String(u.magic))); return h.length ? ` → <b class="gold">posible: «${esc(h[0].ea)}»</b> (${h[0].n} ops, ${esc(h[0].accs.join(', '))})` : ''; };
    const ai = (C().data && C().data.accInfo) || [], rows = um.slice(0, 12).map(u => `<tr><td style="text-align:left;font-family:var(--mono)">${esc(u.ea)}</td><td>${esc(u.magic || '—')}</td><td>${esc(u.sym || '')}</td><td>${u.n}</td><td style="text-align:left">${esc(u.accs.join(', '))}</td><td>${esc(String(u.first).slice(0, 10))} → ${esc(String(u.last).slice(0, 10))}</td></tr>`).join('');
    return `<div class="box" style="margin:0 0 14px;border-color:rgba(230,184,74,.5)"><b class="gold">⚠ ${miss.length} de ${p.ids.length} EAs no tienen operaciones de Demo real${S.acc ? ' en ' + esc(accTxt(S.acc)) : ''}.</b>
      <div class="hint" style="margin:6px 0;line-height:1.6">${miss.map(id => `<span style="font-family:var(--mono)">${esc(id)}</span>${hint(id)}`).join('<br>')}</div>
      <div class="hint" style="line-height:1.6;margin-bottom:6px"><b>Cuentas de demo que lee la app (${ai.length}):</b> ${ai.length ? ai.map(a => `<span style="white-space:nowrap">${esc(a.name)} <small>(${a.n} ops · ${a.eas} EAs · última ${esc(String(a.last).slice(0, 10))})</small></span>`).join(' · ') : 'ninguna'}.<br>${miss.length === 1 ? 'Ese EA' : 'Esos EAs'} no ${miss.length === 1 ? 'aparece' : 'aparecen'} en ninguna de esas cuentas: o corre${miss.length === 1 ? '' : 'n'} en otra cuenta cuyo CSV no está en la carpeta de Demo real, o todavía no ha${miss.length === 1 ? '' : 'n'} cerrado operaciones.</div>
      <div class="hint" style="line-height:1.6">La app une cada operación de demo con su EA por el <b>número del EA en el nombre o el comentario</b> (por ejemplo <span style="font-family:var(--mono)">2_17_260</span>). ${S.acc ? 'Prueba también con «Todas las cuentas». ' : ''}${um.length ? '' : 'No hay operaciones sin reconocer.'}</div>
      ${um.length ? `<details style="margin-top:6px"><summary class="hint" style="cursor:pointer">Ver las ${um.length} operaciones de demo que la app <b>no reconoce</b> (EAs que no están en tu Librería, por ejemplo)</summary><div style="overflow-x:auto;max-height:200px;overflow-y:auto;margin-top:6px"><table class="mt" style="text-align:center"><tr><th style="text-align:left">Nombre / comentario</th><th>Magic</th><th>Símbolo</th><th>Ops</th><th style="text-align:left">Cuentas</th><th>Fechas</th></tr>${rows}</table></div></details>` : ''}</div>`;
  }
  function corrHtml(C, lab) {
    if (C.ids.length < 2) return '<div class="hint">Hacen falta al menos 2 estrategias con datos.</div>';
    const sm = i => (lab ? `<small style="display:block;font-family:var(--sans);font-weight:400;color:var(--dimmer);font-size:9.5px">${lab(i)}</small>` : ''), th = i => `<th style="font-family:var(--mono);font-size:10px;white-space:nowrap">${esc(i)}${sm(i)}</th>`;
    return `<div style="overflow:auto"><table class="mt" style="text-align:center"><tr><th></th>${C.ids.map(th).join('')}</tr>${C.ids.map((a, i) => `<tr><td style="font-family:var(--mono);font-size:10.5px;text-align:left;white-space:nowrap">${esc(a)}${sm(a)}</td>${C.ids.map((b, j) => i === j ? '<td style="color:var(--dimmer)">·</td>' : `<td style="background:${corrColor(C.M[i][j])};font-family:var(--mono);font-size:11.5px;color:#fff" title="${esc(a)} · ${esc(b)}">${pc(C.M[i][j])}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="hint" style="margin-top:8px;line-height:1.6">Correlación del P&amp;L diario entre cada pareja de estrategias. <b style="color:var(--green)">Verde &lt; 30%</b> (entran en días distintos) · <b style="color:var(--gold)">ámbar 30–60%</b> · <b style="color:var(--red)">rojo &gt; 60%</b> (se mueven a la vez). Cerca de 0% es lo ideal para diversificar.</div>`;
  }
  const corrFor = ids => { const use = ids.filter(i => trades(i).length), k = 'C|' + S.p + S.src + S.acc + '|' + use.join(','); return S.mc[k] || (S.mc[k] = corrMatrix(use, trades)); };
  /* ---------- filtro de dirección: Todos · Solo Long · Solo Short · Long + Short (bidireccionales) ---------- */
  const DIRS = [['long', 'Solo Long'], ['short', 'Solo Short'], ['both', 'Long + Short']];
  const dirActive = d => Array.isArray(d) && d.length > 0 && d.length < 3;
  const dirLbl = d => (Array.isArray(d) ? d : []).map(k => (DIRS.find(x => x[0] === k) || [0, k])[1]).join(' + ');
  const dirOk = id => {
    if (!dirActive(S.dir)) return true;
    const st = C().data && C().data.strategies[id], d = st && st.dir;
    const k = d === 'long' ? 'long' : d === 'short' ? 'short' : d === 'longshort' ? 'both' : '';
    return !!k && S.dir.includes(k);
  };
  const dirName = () => dirLbl(S.dir);
  const one = id => { const k = S.p + S.src + S.acc + '|' + id; return S.mc[k] || (S.mc[k] = calc([id])); };
  const clearMc = () => { S.mc = {}; };

  /* ---------- carga y guardado ---------- */
  async function load(p, force) {
    if (S.cache[p] && !force) return S.cache[p];
    const o = { data: null, ports: [], work: (S.cache[p] && S.cache[p].work) || [], err: null, settings: {} };
    try {
      const [d, pl] = await Promise.all([api(base(p) + '/portfolio-data'), api(base(p) + '/portfolios')]);
      o.data = d; o.ports = pl.portfolios || []; o.settings = pl.settings || {};
    } catch (e) { o.err = e.message; try { const pl2 = await api(base(p) + '/portfolios'); o.ports = pl2.portfolios || []; o.settings = pl2.settings || {}; } catch (e2) { /* sin lista */ } }
    S.cache[p] = o; return o;
  }
  function save() {
    clearTimeout(S.saveT); setStat('guardando…');
    const p = S.p;
    S.saveT = setTimeout(async () => {
      try { await api(base(p) + '/portfolios', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ portfolios: S.cache[p].ports, settings: S.cache[p].settings }) }); setStat('✔ guardado en Drive'); tiles(); }
      catch (e) { setStat('⚠ no se pudo guardar: ' + e.message, true); }
    }, 350);
  }
  function setStat(t, bad) { const el = $('#pStat'); if (el) { el.textContent = t; el.style.color = bad ? 'var(--red)' : 'var(--dimmer)'; } }

  /* ---------- pantalla ---------- */
  const PN = () => S.p.toUpperCase();
  function shell() {
    const c = C();
    const accs = (c.data && c.data.accounts) || [];
    $('#pmain').innerHTML = `
      <div class="seg" id="pPlat"><div data-p="mt4" class="${S.p === 'mt4' ? 'on' : ''}">MT4</div><div data-p="mt5" class="${S.p === 'mt5' ? 'on' : ''}">MT5</div></div>
      <div class="seg" id="pMode" style="margin-left:10px"><div data-md="auto" class="${S.mode === 'auto' ? 'on' : ''}">⚙ Constructor automático</div><div data-md="lp" class="${S.mode === 'lp' ? 'on' : ''}">🛡 Robustos largo plazo</div><div data-md="man" class="${S.mode === 'man' ? 'on' : ''}">✋ Manuales</div></div>
      <div class="dfilter" style="gap:14px">
        <span>Datos:</span>
        ${S.mode === 'lp' ? '<span class="hint">este modo usa Backtest SQX y Demo real a la vez</span>' : ''}<span class="seg" id="pSrc" style="margin:0;${S.mode === 'lp' ? 'display:none' : ''}"><div data-s="demo" class="${S.src === 'demo' ? 'on' : ''}">Demo real</div><div data-s="bt" class="${S.src === 'bt' ? 'on' : ''}">Backtest SQX</div></span>
        <span>Dirección: <span class="seg" id="pDir" style="margin:0"><div data-dr="all" class="${!dirActive(S.dir) ? 'on' : ''}">Todos</div>${DIRS.map(([k, l]) => `<div data-dr="${k}" class="${dirActive(S.dir) && S.dir.includes(k) ? 'on' : ''}">${l}</div>`).join('')}</span><span class="hint" style="margin-left:6px">puedes marcar varias</span></span>
        <span id="pAccW" style="${S.src === 'demo' || S.mode === 'lp' ? '' : 'display:none'}">Cuentas: <details id="pAccD" style="display:inline-block;position:relative;vertical-align:middle"><summary class="in" style="cursor:pointer;list-style:none;padding:5px 10px;min-width:150px">${S.acc ? esc(accTxt(S.acc)) : 'Todas las cuentas'} ▾</summary><div style="position:absolute;z-index:30;margin-top:4px;background:#0a1424;border:1px solid var(--line2,rgba(120,170,230,.3));border-radius:10px;padding:8px 12px;min-width:210px;max-height:260px;overflow:auto;box-shadow:0 8px 24px rgba(0,0,0,.5)"><label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="checkbox" id="pAccAll" ${S.acc ? '' : 'checked'}> <b>Todas</b></label>${accs.map(a => `<label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="checkbox" class="pAccC" value="${esc(a)}" ${S.acc && S.acc.split('|').includes(a) ? 'checked' : ''}> ${esc(a)}</label>`).join('')}<div style="text-align:right;margin-top:6px"><button type="button" class="btn sm p" id="pAccOk">Listo</button></div></div></details></span>
        ${S.mode !== 'man' && window.favs && window.favs.chip ? window.favs.chip(S.p) : ''}
        <span>Tamaño de cuenta: <input id="pSize" class="in" style="width:110px;padding:5px 8px" value="${S.size}"></span>
        <span style="margin-left:auto" id="pStat" class="hint"></span>
      </div>
      ${c.err ? `<div class="box" style="border-color:rgba(255,90,100,.4)"><b style="color:var(--red)">No puedo leer los datos.</b><div class="hint" style="margin-top:6px">${esc(c.err)}</div></div>` : ''}
      ${c.data && S.src === 'demo' && !c.data.hasDemo ? `<div class="box"><b class="gold">Todavía no hay carpeta de Demo Real ${PN()}.</b><div class="hint" style="margin-top:6px">Configúrala en ⚙ o cambia los datos a «Backtest SQX».</div></div>` : ''}
      ${S.mode !== 'man' && window.favs && window.favs.panel ? window.favs.panel(S.p) : ''}
      <div id="pBody"></div>`;
    $$('#pPlat div').forEach(d => d.onclick = () => switchPlat(d.dataset.p));
    $$('#pMode div').forEach(d => d.onclick = () => { S.mode = d.dataset.md; shell(); });
    $$('#pDir div').forEach(d => d.onclick = () => {
      const k = d.dataset.dr;
      if (k === 'all') S.dir = ['long', 'short', 'both'];
      else { const cur = dirActive(S.dir) ? S.dir.slice() : []; const i = cur.indexOf(k); if (i >= 0) cur.splice(i, 1); else cur.push(k); S.dir = cur.length && cur.length < 3 ? cur : ['long', 'short', 'both']; if (!cur.length) S.dir = ['long', 'short', 'both']; }
      try { localStorage.setItem('fgxPortDir2', JSON.stringify(S.dir)); } catch (e) { /* ok */ } S.auto = null; shell(); });
    if (window.favs && window.favs.bindChip) { window.favs.bindChip(S.p, () => { S.auto = null; shell(); }); window.favs.bindPanel(S.p, () => { S.auto = null; shell(); }); }
    $$('#pSrc div').forEach(d => d.onclick = () => { S.src = d.dataset.s; try { localStorage.setItem('fgxPortSrc', S.src); } catch (e) { /* ok */ } clearMc(); S.auto = null; shell(); });
    const setAcc = v => { S.acc = v; clearMc(); S.auto = null; const sm = $('#pAccD summary'); if (sm) sm.textContent = (v ? accTxt(v) : 'Todas las cuentas') + ' ▾'; const al = $('#pAccAll'); if (al) al.checked = !v; $$('.pAccC').forEach(x => { x.checked = !!v && v.split('|').includes(x.value); }); renderAll(); };
    $$('.pAccC').forEach(c => c.onchange = () => setAcc($$('.pAccC').filter(x => x.checked).map(x => x.value).join('|')));
    const ok = $('#pAccOk'); if (ok) ok.onclick = () => { const d = $('#pAccD'); if (d) d.open = false; };
    const pa = $('#pAccAll'); if (pa) pa.onchange = () => setAcc('');
    $('#pSize').onchange = e => { const v = Number(String(e.target.value).replace(/[^\d.]/g, '')); if (v > 0) { S.size = v; try { localStorage.setItem('fgxPortSize', v); } catch (x) { /* ok */ } } e.target.value = S.size; if (S.mode === 'auto') renderAuto(); else if (S.mode === 'lp' && window.portLP) window.portLP.mount(); };
    if (S.mode === 'auto') bodyAuto(); else if (S.mode === 'lp') bodyLp(); else bodyMan();
    renderAll();
  }
  function availOpen() { try { return localStorage.getItem('fgxPortAvail') === '1'; } catch (e) { return false; } }
  function bodyMan() {
    $('#pBody').innerHTML = `<div class="sec">✋ Portafolios manuales · ${PN()}</div>
      <div class="lead">Arrastra las estrategias a un portafolio del espacio de trabajo (o pulsa «+»). Pulsa «💾 Guardar» para guardarlo en Drive; lo que no guardes no se conserva. Los guardados se cargan desde la lista de abajo. Cada portafolio pertenece a ${PN()}.</div>
      <div class="mgrid"><div><div class="sec" id="pAvTg" style="margin-top:0;cursor:pointer;user-select:none" title="Pulsa para plegar o desplegar la lista"><span id="pAvAr" style="color:var(--blue);margin-right:6px">${availOpen() ? '▾' : '▸'}</span>Estrategias disponibles <span class="pill b" id="pAvN" style="margin-left:6px;text-transform:none;letter-spacing:0">…</span></div><div id="pAvWrap" style="${availOpen() ? '' : 'display:none'}"><div class="search" style="padding:0 0 10px"><input id="pQ" placeholder="Buscar estrategia…" value="${esc(S.q)}"></div><div id="pAvail"></div></div></div>
      <div><div class="sec" style="margin-top:0">Espacio de trabajo <button class="btn p" id="pNew" style="margin-left:6px">➕ Nuevo portafolio</button></div><div id="pPorts"></div></div></div>
      <div class="sec" style="margin-top:26px">💾 Guardados en Drive · ${PN()}</div><div id="pSaved"></div>`;
    $('#pQ').oninput = e => { S.q = e.target.value; renderAvail(); };
    $('#pAvTg').onclick = () => { const o = !availOpen(); try { localStorage.setItem('fgxPortAvail', o ? '1' : '0'); } catch (e) { /* ok */ } $('#pAvWrap').style.display = o ? '' : 'none'; $('#pAvAr').textContent = o ? '▾' : '▸'; };
    $('#pNew').onclick = () => { const l = C().work; const p = { id: uid(), name: 'Portafolio ' + (l.length + 1 + C().ports.length), ids: [], source: S.src, risk: {}, created: Date.now(), dirty: true }; l.push(p); S.active = p.id; renderPorts(); };
  }
  const judged = id => { const k = 'J|' + S.p + S.acc + '|' + id; return S.mc[k] || (S.mc[k] = judge(id)); };
  const warnOf = id => { const j = judged(id); if (j.ok) return null; return { short: /backtest/.test(j.why) ? 'Por debajo del backtest' : 'Más de 1 año en demo con pérdidas', why: j.why }; };
  const where = id => C().work.filter(p => p.ids.includes(id)).map(p => p.name);
  function bodyLp() { $('#pBody').innerHTML = '<div id="lpRoot"></div>'; if (window.portLP) window.portLP.mount(); }
  function renderAll() { if (S.mode === 'lp') { if (window.portLP) window.portLP.mount(); } else if (S.mode === 'auto') renderAuto(); else { renderAvail(); renderPorts(); renderSaved(); } }
  function renderAvail() {
    const c = C(), el = $('#pAvail'); if (!el) return;
    if (!c.data) { el.innerHTML = '<div class="empty2">Sin datos.</div>'; return; }
    const q = S.q.toLowerCase().trim();
    const all = Object.keys(c.data.strategies).filter(i => !q || i.toLowerCase().includes(q) || (c.data.strategies[i].asset || '').toLowerCase().includes(q));
    const ids = all.filter(dirOk), hid = all.length - ids.length;
    const note = !dirActive(S.dir) ? '' : `<div class="hint" style="margin:0 0 9px;color:var(--blue)">Filtro de dirección: <b>${dirName()}</b> · ${hid} estrategias ocultas${hid ? ' (otra dirección o sin dirección conocida en la Librería)' : ''}</div>`;
    const nEl = $('#pAvN'); if (nEl) nEl.textContent = ids.length + ' EAs';
    const rows = ids.map(i => ({ i, m: one(i), s: c.data.strategies[i] }));
    rows.sort((a, b) => (b.m.n > 0) - (a.m.n > 0) || ((b.m.dd ? b.m.net / b.m.dd : -1e9) - (a.m.dd ? a.m.net / a.m.dd : -1e9)));
    el.innerHTML = note + rows.map(({ i, m, s }) => {
      const w = where(i), no = !m.n, wn = warnOf(i), dirIc = s.dir === 'long' ? '🟢' : s.dir === 'short' ? '🔴' : s.dir ? '🟡' : '';
      return `<div class="eali" draggable="true" data-id="${esc(i)}" style="${w.length || no ? 'opacity:.5;' : ''}${wn ? 'border-color:rgba(255,93,120,.45);' : ''}" title="${w.length ? 'Ya está en: ' + esc(w.join(', ')) : ''}">
        <div class="t"><span style="font-family:var(--mono)">${esc(i)}</span><small>${esc([s.asset, s.tf, dirIc].filter(Boolean).join(' · ') || '—')} · ${no ? 'sin datos' : money(m.net) + ' · Ret/DD ' + (m.dd ? f(m.net / m.dd, 1) : '—')}</small>${wn ? `<small style="color:var(--red)" title="${esc(wn.why)}">⚠ ${esc(wn.short)}</small>` : ''}</div>
        <span class="pm" data-add="${esc(i)}" style="cursor:pointer" title="Añadir al portafolio activo">+</span></div>`;
    }).join('') || '<div class="empty2">No hay estrategias con ese filtro.</div>';
    $$('#pAvail .eali').forEach(e => e.addEventListener('dragstart', ev => ev.dataTransfer.setData('text/plain', e.dataset.id)));
    $$('#pAvail [data-add]').forEach(b => b.onclick = () => {
      const l = C().work; if (!l.length) { $('#pNew').click(); }
      const p = C().work.find(x => x.id === S.active) || C().work[0]; addTo(p, b.dataset.add);
    });
  }
  function addTo(p, id) { if (!id || p.ids.includes(id)) return; p.ids.push(id); p.dirty = true; S.active = p.id; renderAll(); }
  function renderPorts() {
    const c = C(), el = $('#pPorts'); if (!el) return;
    if (!S.active && c.work.length) S.active = c.work[0].id;
    el.innerHTML = c.work.map((p, i) => {
      const m = calc(p.ids, p.risk), act = p.id === S.active;
      return `<div class="mport" data-i="${i}" style="${act ? 'border-color:rgba(24,180,255,.6);box-shadow:0 0 22px rgba(24,150,255,.15)' : ''}">
        <div class="hh"><input class="pname" value="${esc(p.name)}" data-n="${i}" title="${esc(p.name)}" style="min-width:200px"><span class="hint" style="white-space:nowrap;color:${isSaved(p) && !p.dirty ? 'var(--green)' : 'var(--gold)'}">${isSaved(p) && !p.dirty ? '✔ guardado' : '● sin guardar'}</span><button class="btn p" data-sv="${i}">💾 Guardar</button>${isSaved(p) ? `<button class="btn" data-sc="${i}" title="Guarda una copia con otro nombre sin tocar el guardado original">📑 Guardar como nuevo</button>` : ''}<button class="btn" data-m="${i}">📊 Métricas</button><button class="btn" data-ar="${i}" title="Riesgo automático: te propongo el riesgo de cada EA">🤖 Riesgo</button><button class="btn" data-x="${i}" title="Quitar del espacio de trabajo">🗑</button></div>
        <div class="drop" data-d="${i}">${p.ids.length ? p.ids.map(id => { const st = c.data && c.data.strategies[id], no = !trades(id).length; return `<div class="chip" style="${no ? 'opacity:.55' : ''}"><span style="font-family:var(--mono)">${esc(id)}</span>${goBtns(id)}${st && st.asset ? `<small style="color:var(--dimmer)">${esc(st.asset)}${st.tf ? ' ' + esc(st.tf) : ''}${dirTag(st.dir)}</small>` : ''}${no ? '<small class="gold">sin datos</small>' : ''}${warnOf(id) ? `<small style="color:var(--red)" title="${esc(warnOf(id).why)}">⚠ ${esc(warnOf(id).short)}</small>` : ''}<i data-r="${i}|${esc(id)}">✕</i></div>`; }).join('') : 'Arrastra aquí las estrategias'}</div>
        ${p.ids.length ? `<div class="live">Net <b class="${m.net >= 0 ? 'pos' : 'neg'}">${money(m.net)}</b> · Max DD <b class="neg">${money(-m.dd)}</b> · Ret/DD <b class="gold">${m.dd ? f(m.net / m.dd, 2) : '—'}</b> · ${f(m.n)} trades · ${m.used}/${p.ids.length} con datos${p.ids.length > 1 && corrFor(p.ids).avg !== null ? '<br>🔗 ' + corrSummary(corrFor(p.ids)) : ''}</div>` : ''}</div>`;
    }).join('') || '<div class="empty2">Espacio de trabajo vacío. Pulsa «➕ Nuevo portafolio» o carga uno de «Guardados».</div>';
    $$('#pPorts .mport').forEach(card => card.addEventListener('click', e => { if (e.target.closest('button,input,i')) return; const p = C().work[+card.dataset.i]; if (p && S.active !== p.id) { S.active = p.id; renderPorts(); } }));
    $$('#pPorts .drop').forEach(d => { d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over'); d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); addTo(C().work[+d.dataset.d], e.dataTransfer.getData('text/plain')); }; });
    $$('#pPorts [data-r]').forEach(x => x.onclick = () => { const [i, id] = x.dataset.r.split('|'); const p = C().work[+i]; p.ids = p.ids.filter(z => z !== id); p.dirty = true; renderAll(); });
    $$('#pPorts [data-x]').forEach(x => x.onclick = () => { const p = C().work[+x.dataset.x]; if (!confirm(`¿Quitar «${p.name}» del espacio de trabajo?` + (isSaved(p) ? '\n\nSigue guardado en «Guardados»; ahí puedes cargarlo o borrarlo.' : '\n\nNo está guardado: se perderá.'))) return; C().work.splice(+x.dataset.x, 1); if (window.sfx) sfx.play('del'); if (S.active === p.id) S.active = null; renderAll(); });
    $$('#pPorts .pname').forEach(inp => inp.onchange = () => { const p = C().work[+inp.dataset.n]; p.name = inp.value.trim() || 'Portafolio'; p.dirty = true; renderAll(); });
    $$('#pPorts [data-sv]').forEach(b => b.onclick = () => saveOne(C().work[+b.dataset.sv]));
    $$('#pPorts [data-sc]').forEach(b => b.onclick = () => saveAsNew(C().work[+b.dataset.sc]));
    $$('#pPorts [data-m]').forEach(b => b.onclick = () => metrics(C().work[+b.dataset.m]));
    $$('#pPorts [data-ar]').forEach(b => b.onclick = () => autoRisk(C().work[+b.dataset.ar]));
  }

  const isSaved = p => C().ports.some(x => x.id === p.id);
  // Riesgo automático: propone el riesgo por EA (riskauto.js). Aplicar = pasa al espacio de trabajo con el riesgo nuevo, sin guardar
  function autoRisk(p) {
    if (!p || !p.ids.length) { toast('El portafolio está vacío.'); return; }
    window.riskAuto.open({ p: S.p, size: S.size, acc: S.acc, src: S.src, port: p,
      onApply: risk => { let w = C().work.find(x => x.id === p.id); if (!w) { w = { id: p.id, name: p.name, ids: [...p.ids], source: p.source, risk: {}, created: p.created, dirty: false }; C().work.push(w); } w.risk = { ...risk }; w.dirty = true; S.active = w.id; renderPorts(); renderSaved(); toast('✔ Riesgo aplicado a «' + w.name + '». Pulsa 💾 Guardar para dejarlo fijo.'); },
      onSaveNew: async (risk, name) => { await window.portAPI.addSaved(S.p, { name, ids: [...p.ids], source: p.source, risk }); renderSaved(); toast('✔ Guardado como «' + name + '».'); } });
  }
  // Guardar como nuevo: crea otro portafolio guardado con los EAs/riesgos actuales; el original de «Guardados» no se toca
  function saveAsNew(p) {
    const base = p.name.replace(/\s+copia(\s\d+)?$/i, ''); let nm = base + ' copia', n = 2; while (C().ports.some(x => x.name === nm)) nm = base + ' copia ' + n++;
    const name = (prompt('Nombre del nuevo portafolio (el original «' + p.name + '» no se modifica):', nm) || '').trim(); if (!name) return;
    const orig = C().ports.find(x => x.id === p.id), o = { id: uid(), name, ids: [...p.ids], source: S.src, risk: { ...(p.risk || {}) }, created: Date.now() };
    C().ports.push(o); p.id = o.id; p.name = name; p.created = o.created; p.dirty = false; S.active = o.id;
    save(); renderPorts(); renderSaved(); toast(`✔ Guardado como nuevo «${name}». El original «${orig ? orig.name : ''}» queda como estaba.`);
  }
  function saveOne(p) {
    const o = { id: p.id, name: p.name, ids: [...p.ids], source: S.src, risk: { ...(p.risk || {}) }, created: p.created || Date.now() };
    const i = C().ports.findIndex(x => x.id === p.id); if (i >= 0) C().ports[i] = o; else C().ports.push(o);
    p.dirty = false; save(); renderPorts(); renderSaved(); toast(`✔ «${p.name}» guardado en Drive.`);
  }
  function renderSaved() {
    const el = $('#pSaved'); if (!el) return;
    const l = C().ports;
    el.innerHTML = l.length ? l.map((p, i) => { const m = calc(p.ids, p.risk), on = C().work.some(w => w.id === p.id);
      return `<div class="mport" style="padding:12px 16px"><div class="hh" style="margin:0"><div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px">${window.favs && window.favs.pfStar ? window.favs.pfStar(S.p, p.id) : ''}<input class="pname" data-sn="${i}" value="${esc(p.name)}" title="${esc(p.name)} · pulsa para editar el nombre" style="font-size:14.5px;width:100%;min-width:260px;text-overflow:ellipsis"></div>${on ? '<small class="hint" style="display:block">· en el espacio de trabajo</small>' : ''}<div class="live" style="text-align:left;margin:4px 0 0">${p.ids.length} estrategias · Net <b class="${m.net >= 0 ? 'pos' : 'neg'}">${money(m.net)}</b> · Max DD <b class="neg">${money(-m.dd)}</b> · Ret/DD <b class="gold">${m.dd ? f(m.net / m.dd, 2) : '—'}</b></div></div>
        <button class="btn p" data-ld="${i}">📂 Cargar</button><button class="btn" data-sm="${i}">📊</button><button class="btn" data-sa="${i}" title="Riesgo automático: te propongo el riesgo de cada EA">🤖</button><button class="btn" data-sd="${i}" title="Borrar de Drive">🗑</button></div></div>`; }).join('') : '<div class="empty2">Aún no has guardado ningún portafolio.</div>';
    $$('#pSaved [data-ld]').forEach(b => b.onclick = () => { const p = C().ports[+b.dataset.ld], w = C().work.find(x => x.id === p.id); if (w) S.active = w.id; else { C().work.push({ id: p.id, name: p.name, ids: [...p.ids], source: p.source, risk: { ...(p.risk || {}) }, created: p.created, dirty: false }); S.active = p.id; } renderPorts(); renderSaved(); });
    $$('#pSaved [data-sn]').forEach(inp => inp.onchange = () => {
      const p = C().ports[+inp.dataset.sn], nm = inp.value.trim() || p.name; inp.value = nm; if (nm === p.name) return;
      p.name = nm; const w = C().work.find(x => x.id === p.id); if (w) w.name = nm;
      save(); renderPorts(); toast('✔ Nombre actualizado.');
    });
    $$('#pSaved [data-sm]').forEach(b => b.onclick = () => metrics(C().ports[+b.dataset.sm]));
    $$('#pSaved [data-sa]').forEach(b => b.onclick = () => autoRisk(C().ports[+b.dataset.sa]));
    $$('#pSaved [data-sd]').forEach(b => b.onclick = () => { const p = C().ports[+b.dataset.sd]; if (!confirm(`¿Borrar «${p.name}» de Drive para siempre?`)) return; C().ports.splice(+b.dataset.sd, 1); if (window.sfx) sfx.play('del'); save(); renderPorts(); renderSaved(); });
  }

  /* ---------- ventana de métricas ---------- */
  function metrics(p, src, o) {   // o: {p, acc, size} para abrirlo con otra plataforma/cuentas/capital (p. ej. desde Fondeos)
    const prev = { src: S.src, p: S.p, acc: S.acc, size: S.size }; if (src) S.src = src; if (o) { if (o.p) S.p = o.p; if (o.acc !== undefined) S.acc = o.acc; if (o.size) S.size = o.size; }
    try { metricsIn(p, src, o); } finally { S.src = prev.src; S.p = prev.p; S.acc = prev.acc; S.size = prev.size; }
  }
  function metricsIn(p, src, o) {
    const m = calc(p.ids, p.risk); if (!m.n) {
      if (S.src === 'demo') { modal(`<h3>${esc(p.name)}</h3><div class="ms">${esc(PN())} · ${p.ids.length} estrategias (0 con datos) · Demo real${S.acc ? ' · ' + esc(accTxt(S.acc)) : ' · todas las cuentas'}</div><div class="box" style="margin:0 0 14px"><b class="gold">Ninguno de sus EAs tiene operaciones en Demo real, así que no hay nada que calcular.</b></div>${noDemoBox(p)}<div class="chips" style="margin:0 0 6px">${p.ids.map(id => { const x = C().data.strategies[id] || {}; return `<span>${esc(id)}${x.asset ? ' · ' + esc(x.asset) : ''}${x.tf ? ' ' + esc(x.tf) : ''}</span>`; }).join('')}</div>`, 'wide'); return; }
      toast('Este portafolio no tiene operaciones en estos datos.'); return; }
    const labOf = id => { const z = (C().data && C().data.strategies[id]) || {}; return esc(([z.asset, z.tf].filter(Boolean).join(' ') + dirTag(z.dir)).replace(/^ · /, '')); };
    const keys = Object.keys(m.mon).sort(), mv = keys.map(k => m.mon[k].p), sz = S.size;
    const mx = Math.max(1, ...mv.map(Math.abs));
    const rows = keys.map(k => {
      const o = m.mon[k], [y, mm] = k.split('-'), worst = Math.min(...Object.values(o.days)), v = o.p;
      return `<tr><td>${MES[+mm - 1]} ${y.slice(2)}</td><td class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${f(v, 2)}</td><td class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${f(100 * v / sz, 2)}%</td><td>${o.n}</td><td>${Math.round(100 * o.w / o.n)}%</td><td class="neg">${worst < 0 ? money(worst) : '—'}</td><td style="width:140px"><div style="height:8px;border-radius:4px;width:${Math.max(3, 100 * Math.abs(v) / mx)}%;background:${v >= 0 ? 'var(--green)' : 'var(--red)'};opacity:.8"></div></td></tr>`;
    }).join('');
    const k = (a, b, c) => `<div><small>${a}</small><b class="${c || ''}">${b}</b></div>`;
    const days = Object.values(m.mon).flatMap(o => Object.values(o.days)), worstDay = Math.min(0, ...days);
    modal(`<h3>${esc(p.name)}</h3><div class="ms">${esc(PN())} · ${p.ids.length} estrategias (${m.used} con datos) · ${S.src === 'demo' ? 'Demo real' + (S.acc ? ' · ' + esc(accTxt(S.acc)) : ' · todas las cuentas') : 'Backtest SQX'} · ${dm(m.from)} → ${dm(m.to)}</div>
      ${noDemoBox(p)}
      <div class="chips" style="margin:0 0 14px">${p.ids.map(id => { const s = C().data.strategies[id] || {}; return `<span>${esc(id)}${s.asset ? ' · ' + esc(s.asset) : ''}${s.tf ? ' ' + esc(s.tf) : ''}${dirTag(s.dir)}${goBtns(id)}</span>`; }).join('')}</div>
      <div class="k8">${k('Net profit', money(m.net), m.net >= 0 ? 'pos' : 'neg')}${k('Max DD', money(-m.dd), 'neg')}${k('Ret/DD', m.dd ? f(m.net / m.dd, 2) : '—', 'gold')}${k('Trades', f(m.n))}${k('Win rate', f(m.wr, 1) + '%')}${k('Profit factor', f(m.pf, 2))}${k('Retorno', f(100 * m.net / sz, 1) + '%', m.net >= 0 ? 'pos' : 'neg')}${k('Cuenta', money(sz))}</div>
      <svg class="ch" id="pEq"></svg>
      <div class="sec" style="margin-top:22px">📅 Rendimiento mensual del portafolio</div>
      <div class="k8">${k('Meses +', mv.filter(v => v > 0).length, 'pos')}${k('Meses −', mv.filter(v => v < 0).length, 'neg')}${k('Mejor mes', money(Math.max(...mv)), 'pos')}${k('Peor mes', money(Math.min(...mv)), 'neg')}</div>
      <div style="overflow-x:auto"><table class="mt"><tr><th>Mes</th><th>P&amp;L $</th><th>P&amp;L %</th><th>Trades</th><th>Win rate</th><th>Peor día</th><th></th></tr>${rows}
      <tr><td class="gold"><b>TOTAL</b></td><td class="${m.net >= 0 ? 'pos' : 'neg'}"><b>${m.net >= 0 ? '+' : ''}${f(m.net, 2)}</b></td><td><b>${f(100 * m.net / sz, 2)}%</b></td><td><b>${m.n}</b></td><td></td><td class="neg">${worstDay < 0 ? money(worstDay) : '—'}</td><td></td></tr></table></div>
      <div class="sec" style="margin-top:24px">🔗 Correlación entre estrategias</div>
      ${(() => { const C = corrFor(p.ids); return (C.avg !== null ? `<div class="live" style="text-align:left;margin:-4px 0 10px">${corrSummary(C)} · máx entre <span style="font-family:var(--mono)">${esc(C.max.a)}</span> y <span style="font-family:var(--mono)">${esc(C.max.b)}</span></div>` : '') + corrHtml(C, labOf); })()}
      <div class="sec" style="margin-top:24px">⚖ Riesgo por trade de cada estrategia ($)</div>
      <div class="hint" style="margin:-6px 0 12px">Déjalo vacío para usar el resultado real tal cual. Si pones un riesgo, los beneficios de esa estrategia se escalan para que su pérdida media base valga ese importe.</div>
      ${p.ids.filter(i => avgL(i) > 0).map(i => `<div class="risk" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--line)"><div style="font-family:var(--mono);font-size:12.5px">${esc(i)}<small style="display:block;color:var(--dimmer);font-family:var(--sans)">${labOf(i)} · Pérdida media base ${money(avgL(i))}${p.risk && p.risk[i] ? ' · x' + f(mult(i, p.risk), 2) : ''}</small></div><span><input class="in" data-rk="${esc(i)}" style="width:96px;padding:5px 8px" placeholder="real" value="${p.risk && p.risk[i] ? p.risk[i] : ''}"> $</span></div>`).join('')}
      <div class="hint" style="margin-top:12px">Equity y Max DD calculados sobre operaciones cerradas. El % es sobre el tamaño de cuenta indicado.</div>`, 'wide');
    $$('[data-rk]').forEach(inp => inp.onchange = () => {
      p.risk = p.risk || {}; const v = Number(String(inp.value).replace(/[^\d.]/g, ''));
      if (v > 0) p.risk[inp.dataset.rk] = v; else delete p.risk[inp.dataset.rk];
      if (C().ports.includes(p)) save(); else if (C().work.includes(p)) p.dirty = true; if (S.mode === 'man') { renderPorts(); renderSaved(); }
      metrics(p, src, o);
    });
    lineChart($('#pEq'), m.curve.map(v => v + sz), { dates: m.dates, bal: true });
  }


  /* ---------- constructor automático ---------- */
  const DAY = 864e5, tsOf = d => Date.parse(String(d).replace(' ', 'T'));
  const cfgA = () => { const st = C().settings = C().settings || {}; if (!(st.ddPct > 0)) st.ddPct = 10; if (st.maxN === undefined) st.maxN = 0; if (st.corr === undefined) st.corr = 70; if (!(st.risk > 0)) st.risk = 200; st.over = st.over || {}; if (st.covOn === undefined) st.covOn = true; if (!(st.covMin > 0)) st.covMin = 50; if (!(st.covN > 0)) st.covN = 30; if (st.covMode !== 'drop') st.covMode = 'mark'; if (st.favOnly === undefined) st.favOnly = false;
    if (st.demS === undefined) st.demS = true; if (st.demG === undefined) st.demG = true; if (!(st.demPf > 0)) st.demPf = 1.1; if (!(st.demN > 0)) st.demN = 20; if (st.cohG === undefined) st.cohG = true; if (!(st.cohMin > 0)) st.cohMin = 60; if (st.demV === undefined) st.demV = true; if (st.demH === undefined) st.demH = false; return st; };
  const riskFor = id => { const st = cfgA(); return st.over[id] > 0 ? st.over[id] : st.risk; };
  const mulb = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const demoRows = id => { const st = C().data.strategies[id]; return ((st && st.dm) || []).filter(t => accOk(S.acc, t)); };
  const Rof = p => { const l = p.filter(x => x <= 0), a = l.length ? -l.reduce((s, v) => s + v, 0) / l.length : 1; return p.map(x => x / (a || 1)); };
  // Mismo criterio que «SQX vs Demo»: percentil del neto demo (en R) dentro de 1.500 simulaciones del backtest
  function judge(id) {
    const st = C().data.strategies[id], dm = demoRows(id);
    if (!st || !(st.bt || []).length || dm.length < 5) return { ok: true, noDemo: true };
    const btR = Rof(st.bt.map(x => x[1])), dmR = Rof(dm.map(x => x[1])), net = dmR.reduce((a, v) => a + v, 0), N = dm.length, rnd = mulb(7); let below = 0;
    for (let s = 0; s < 1500; s++) { let eq = 0; for (let i = 0; i < N; i++) eq += btR[Math.floor(rnd() * btR.length)]; if (eq <= net) below++; }
    const pct = below / 1500;
    if (pct < 0.05) return { ok: false, why: 'Por debajo del backtest (percentil ' + f(pct * 100, 1) + ')' };
    const first = tsOf(dm[0][0]), pnl = dm.reduce((a, x) => a + x[1], 0);
    if (Date.now() - first >= 365 * DAY && pnl <= 0) return { ok: false, why: 'Más de 1 año en demo y con profit negativo (' + money(pnl) + ')' };
    return { ok: true, pct };
  }
  const series = id => { const m = mult(id, { [id]: riskFor(id) }); return trades(id).map(t => [tsOf(t[0]), t[1] * m]).sort((a, b) => a[0] - b[0]); };
  const stats = a => { let eq = 0, pk = 0, dd = 0; for (const t of a) { eq += t[1]; if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; } return { net: eq, dd }; };
  function merge(a, b) { const o = new Array(a.length + b.length); let i = 0, j = 0, k = 0; while (i < a.length && j < b.length) o[k++] = a[i][0] <= b[j][0] ? a[i++] : b[j++]; while (i < a.length) o[k++] = a[i++]; while (j < b.length) o[k++] = b[j++]; return o; }
  // botones por EA: 📚 ficha en la Librería · 📈 EA en Demo Real (métricas)
  const dirTag = d => (d === 'long' ? ' · 🟢 Largo' : d === 'short' ? ' · 🔴 Corto' : d === 'longshort' ? ' · 🟡 Largo+Corto' : '');
  const goBtns = id => `<button class="gbtn" data-gl="${esc(id)}" title="Ver la ficha en la Librería">📚</button><button class="gbtn" data-gd="${esc(id)}" title="Ver este EA en Demo Real (sus métricas)">📈</button>`;
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-gl],[data-gd]'); if (!b || !b.closest('#v-port,#mo')) return;
    ev.stopPropagation(); ev.preventDefault();
    if (b.closest('#mo') && typeof closeModal === 'function') closeModal();
    if (b.dataset.gl) { if (window.goFicha) window.goFicha(S.p, b.dataset.gl); return; }
    const d = S.p === 'mt5' ? window.demo5 : window.demo4;
    if (!d || !d.openEA) { toast('Demo Real no está configurado para ' + PN()); return; }
    d.openEA(b.dataset.gd, S.src === 'demo' ? accOne(S.acc) : '');
  }, true);
  const normId = id => String(id).replace(/_/g, '.');
  const favSet = () => new Set(window.favs && window.favs.useIds ? window.favs.useIds(S.p) : []);
  function build() {
    const c = C(), st = cfgA(), cmpX = window['cmp' + (S.p === 'mt5' ? 5 : 4)], limit = S.size * st.ddPct / 100, disc = [], cand = []; let dirHid = 0, favHid = 0; const ex = { poco: 0, dem: 0, coh: 0 }; const FV = window.favs.only(S.p) ? favSet() : null;
    Object.keys(c.data.strategies).forEach(id => {
      if (FV && !FV.has(normId(id))) { favHid++; return; }
      if (!dirOk(id)) { dirHid++; if (FV) disc.push({ id, why: 'Fuera del filtro de dirección' }); return; }
      if (trades(id).length < 5) { if (FV) disc.push({ id, why: 'Solo ' + trades(id).length + ' operaciones en los datos elegidos (' + (S.src === 'demo' ? 'Demo real' + (S.acc ? ', cuenta(s) ' + accTxt(S.acc) : '') : 'Backtest') + '); hacen falta al menos 5' }); return; }
      {   // filtros de calidad en demo (los mismos de Fondeos y Robustos)
        const dr = demoRows(id), poco = dr.length < st.demN;
        if (poco && st.demS) { ex.poco++; disc.push({ id, why: 'Demo insuficiente: ' + dr.length + ' operaciones (mínimo ' + st.demN + ')' }); return; }
        if (!poco && st.demG) { let w = 0, l = 0; dr.forEach(x => { if (x[1] > 0) w += x[1]; else l -= x[1]; }); const pf = l > 0 ? w / l : (w > 0 ? 99 : 0); if (w - l <= 0 || pf < st.demPf) { ex.dem++; disc.push({ id, why: 'No va bien ahora en demo: ' + (w - l <= 0 ? 'pierde dinero' : 'profit factor ' + f(pf, 2) + ' < ' + f(st.demPf, 2)) }); return; } }
        if (!poco && st.cohG && cmpX) { const ci = cmpX.info(id, accOne(S.acc)); if (!ci || ci.cov * 100 < st.cohMin) { ex.coh++; disc.push({ id, why: 'El demo no se parece al backtest (coincidencia ' + (ci ? Math.round(ci.cov * 100) + '%' : 'sin datos') + ' < ' + st.cohMin + '%)' }); return; } }
      }
      const j = judge(id); if (!j.ok) { disc.push({ id, why: j.why }); return; }
      const sr = series(id), s = stats(sr);
      if (s.net <= 0) { disc.push({ id, why: 'Profit negativo en los datos elegidos' }); return; }
      if (s.dd > limit) { disc.push({ id, why: 'Por sí sola supera el Max DD (' + money(s.dd) + ')' }); return; }
      // coincidencia con el backtest (la de SQX vs Demo): baja Y el demo rinde menos por trade → se marca (o se descarta). Si el demo rinde más, nunca se toca.
      let warn;
      const ci = st.covOn && cmpX ? cmpX.info(id, accOne(S.acc)) : null;
      if (ci && ci.n >= st.covN && ci.cov < st.covMin / 100 && ci.ratio < 0.85) {
        if (st.covMode === 'drop') { disc.push({ id, why: 'Coincidencia ' + Math.round(ci.cov * 100) + '% con el backtest y el demo rinde menos por trade' }); return; }
        warn = Math.round(ci.cov * 100);
      }
      cand.push({ id, sr, ratio: s.net / (s.dd || 1), noDemo: !!j.noDemo, warn });
    });
    if (FV) { const have = new Set(Object.keys(c.data.strategies).map(normId)); FV.forEach(x => { if (!have.has(x)) disc.push({ id: x, why: 'No está en la Librería ' + PN() + ' ni operaciones en las cuentas de Demo Real leídas' }); }); }
    cand.sort((a, b) => b.ratio - a.ratio);
    const warnOf = {}; cand.forEach(x => { if (x.warn !== undefined) warnOf[x.id] = x.warn; });
    const cm = corrMatrix(cand.map(x => x.id), trades), cix = {}; cand.forEach((x, i) => { cix[x.id] = i; });
    const lim = st.corr >= 100 ? null : st.corr / 100, tooCorr = (id, ids) => lim !== null && ids.some(o => { const r = cm.M[cix[id]][cix[o]]; return r !== null && r > lim; });
    const maxN = st.maxN > 0 ? st.maxN : 999, seen = new Set(), out = [];
    cand.slice(0, 12).forEach(seed => {
      let cur = seed.sr, ids = [seed.id], cs = stats(cur), best = cs.net / (cs.dd || 1);
      while (ids.length < maxN) {
        let pick = null;
        for (const x of cand) {
          if (ids.includes(x.id) || tooCorr(x.id, ids)) continue;
          const m = merge(cur, x.sr), s = stats(m); if (s.dd > limit || s.net <= cs.net) continue;
          const r = s.net / (s.dd || 1); if (!pick || r > pick.r) pick = { x, m, s, r };
        }
        if (!pick || pick.r < 0.7 * Math.max(best, cs.net / (cs.dd || 1))) break;
        ids.push(pick.x.id); cur = pick.m; cs = pick.s; best = Math.max(best, pick.r);
      }
      const key = [...ids].sort().join('|'); if (seen.has(key)) return; seen.add(key);
      const risk = {}; ids.forEach(i => { risk[i] = riskFor(i); });
      const wr = ids.filter(i => warnOf[i] !== undefined).map(i => ({ id: i, cov: warnOf[i] }));
      out.push({ ids, risk, warns: wr, net: cs.net, dd: cs.dd, ratio: cs.net / (cs.dd || 1), corr: corrMatrix(ids, trades) });
    });
    out.sort((a, b) => b.ratio - a.ratio);
    if (st.demV) out.forEach(r => {   // comprobación en demo: con las operaciones reales de demo y el mismo riesgo por EA
      let tr = []; r.ids.forEach(i => { const m = mult(i, r.risk); demoRows(i).forEach(x => tr.push([tsOf(x[0]), x[1] * m])); });
      if (!tr.length) { r.dmc = { ok: false, why: 'sin demo' }; return; }
      tr.sort((a, b) => a[0] - b[0]); const q = stats(tr), ok = q.net > 0 && q.dd <= limit;
      r.dmc = { ok, net: q.net, dd: q.dd, why: q.net <= 0 ? 'pierde en demo' : q.dd > limit ? 'DD demo ' + money(q.dd) + ' > ' + money(limit) : '' };
    });
    let hidDemo = 0; if (st.demV && st.demH) { const n0 = out.length; for (let k = out.length - 1; k >= 0; k--) if (out[k].dmc && !out[k].dmc.ok) out.splice(k, 1); hidDemo = n0 - out.length; }
    S.auto = { ex, hidDemo, res: out.slice(0, 15).map((r, i) => ({ ...r, name: 'Auto ' + (i + 1) })), nwarn: Object.keys(warnOf).length, disc, cand: cand.length, limit, at: Date.now(), dir: S.dir.slice(), dirHid, favOnly: !!FV, favHid, favN: FV ? FV.size : 0 };
  }
  function bodyAuto() {
    const st = cfgA();
    $('#pBody').innerHTML = `<div class="sec">⚙ Constructor automático · ${PN()}</div>
      <div class="box"><h4>⭐ Origen de las estrategias</h4>
        <label class="fl" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="aFav" ${window.favs.only(S.p) ? 'checked' : ''}> Construir solo con mis <b>favoritos</b> de ${PN()}</label>
        <div class="hint" id="aFavN" style="margin-top:6px"></div></div>
      <div class="box"><h4>⚙ Configuración</h4>
        <div class="cfg">
          <div><label class="fl">📉 Max DD del portafolio (<b id="aDdp">${st.ddPct}</b>% = <b class="neg" id="aDdu"></b>)</label><input type="range" min="1" max="50" step="0.5" value="${st.ddPct}" id="aDd"></div>
          <div><label class="fl">🔢 Máx. estrategias por portafolio: <b class="blue" id="aNv"></b></label><input type="range" min="1" max="20" value="${st.maxN > 0 ? st.maxN : 20}" id="aN"><div class="hint">20 = ilimitado: mete todas las que caben en el DD</div></div>
          <div><label class="fl">🔗 Correlación máxima entre estrategias: <b class="blue" id="aCv"></b></label><input type="range" min="10" max="100" step="5" value="${st.corr}" id="aC"><div class="hint">100% = sin límite. Evita juntar EAs que entran en los mismos días</div></div>
          <div><label class="fl">⚖ Riesgo por trade por defecto ($)</label><input class="in" id="aRisk" value="${st.risk}"><div class="hint">Cada estrategia se escala para que su pérdida media base valga este importe</div></div>
        </div>
        <details style="margin-top:14px"><summary style="cursor:pointer;color:var(--blue);font-size:13px">⚖ Riesgo individual por estrategia (opcional) · <span id="aOvN"></span></summary><div id="aOver" style="margin-top:10px"></div></details>
      </div>
      <div class="box"><h4>🛡 Descarte automático</h4><div class="hint" style="font-size:12.5px;line-height:1.6">Se descartan las estrategias que en SQX vs Demo quedan <b>«Por debajo del backtest»</b> (percentil &lt; 5) y las que llevan <b>1 año o más en demo con profit negativo</b>. Aparte, la coincidencia con el backtest (caja de abajo) marca o descarta las que no se parecen y rinden peor. Las que aún no tienen demo suficiente (menos de 5 trades) no se descartan, se marcan «sin demo».</div></div>
      <div class="box"><h4>📐 Coincidencia con el backtest</h4>
        <div class="cfg">
          <div><label class="fl"><input type="checkbox" id="aCo" ${st.covOn ? 'checked' : ''}> Usar la coincidencia de SQX vs Demo</label><div class="hint">Solo actúa si la coincidencia es baja <b>y</b> el demo rinde <b>menos</b> por trade que el backtest (▼). Si rinde más, nunca se toca.</div></div>
          <div><label class="fl">Coincidencia mínima: <b class="blue" id="aCoV"></b></label><input type="range" min="10" max="90" step="5" value="${st.covMin}" id="aCm"></div>
          <div><label class="fl">Qué hacer con las que quedan por debajo</label><select id="aCmo" class="in" style="width:auto"><option value="mark" ${st.covMode === 'mark' ? 'selected' : ''}>Solo marcarlas ⚠ (siguen dentro)</option><option value="drop" ${st.covMode === 'drop' ? 'selected' : ''}>Descartarlas</option></select></div>
          <div><label class="fl">Mínimo de trades en demo para aplicarlo</label><input class="in" id="aCn" value="${st.covN}" style="max-width:110px"><div class="hint">Con pocos trades la coincidencia es ruido: por debajo de este número no se toca.</div></div>
        </div></div>
      <div class="box"><h4>✅ Que los EAs vayan bien en demo</h4>
        <div class="cfg">
          <div><label class="fl"><input type="checkbox" id="aDs" ${st.demS ? 'checked' : ''}> <b class="gold">Exigir demo suficiente</b></label><div class="hint">Marcada: los EAs recién sacados, con menos operaciones en demo que el mínimo, quedan fuera. Desmarcada: entran, y los dos filtros siguientes solo se aplican a los que sí tienen demo suficiente.</div></div>
          <div><label class="fl">Mínimo de operaciones en demo</label><input class="in" id="aDn" value="${st.demN}" style="max-width:110px"></div>
          <div><label class="fl"><input type="checkbox" id="aDg" ${st.demG ? 'checked' : ''}> Solo EAs que ahora van bien en demo</label><div class="hint">Ganan dinero y su profit factor es al menos <input class="in" id="aDp" value="${String(st.demPf).replace('.', ',')}" style="width:56px;padding:3px 6px"></div></div>
          <div><label class="fl"><input type="checkbox" id="aCg" ${st.cohG ? 'checked' : ''}> Que el demo se parezca al backtest</label><div class="hint">Coincidencia SQX vs Demo de al menos <input class="in" id="aCgm" value="${st.cohMin}" style="width:56px;padding:3px 6px"> %</div></div>
          <div><label class="fl"><input type="checkbox" id="aDv" ${st.demV ? 'checked' : ''}> Comprobar cada portafolio resultante en demo</label><label class="fl" style="margin-top:6px"><input type="checkbox" id="aDh" ${st.demH ? 'checked' : ''}> Ocultar los que no pasen en demo</label></div>
        </div></div>
      <button class="bigbtn" id="aGo">💼 CONSTRUIR PORTAFOLIOS</button>
      <div id="aRes" style="margin-top:22px"></div>`;
    const upd = () => { $('#aDdp').textContent = st.ddPct; $('#aDdu').textContent = money(S.size * st.ddPct / 100); $('#aNv').textContent = st.maxN > 0 ? st.maxN : 'Ilimitado'; $('#aCv').textContent = st.corr >= 100 ? 'Sin límite' : st.corr + '%'; $('#aOvN').textContent = Object.keys(st.over).length + ' personalizadas'; $('#aCoV').textContent = st.covMin + '%'; };
    const favInfo = () => { const FV = favSet(), ids = Object.keys((C().data && C().data.strategies) || {}), have = ids.filter(i => FV.has(normId(i))).length; $('#aFavN').innerHTML = FV.size ? `Tienes <b class="gold">${FV.size}</b> favoritos; <b>${have}</b> tienen operaciones en los datos leídos.${have < FV.size ? ' Los demás no tienen operaciones en las cuentas de Demo Real leídas.' : ''}${window.favs.only(S.p) && have < 2 ? ' <b class="neg">Con menos de 2 no se puede armar un portafolio.</b>' : ''}` : 'Aún no tienes favoritos en esta plataforma: márcalos con ★ en Demo Real o Cuentas VPS.'; };
    $('#aFav').onchange = e => { window.favs.setOnly(S.p, e.target.checked); S.auto = null; shell(); };
    favInfo();
    $('#aDs').onchange = e => { st.demS = e.target.checked; save(); };
    $('#aDg').onchange = e => { st.demG = e.target.checked; save(); };
    $('#aCg').onchange = e => { st.cohG = e.target.checked; save(); };
    $('#aDv').onchange = e => { st.demV = e.target.checked; save(); };
    $('#aDh').onchange = e => { st.demH = e.target.checked; save(); };
    $('#aDn').onchange = e => { const v = Number(String(e.target.value).replace(/[^\d]/g, '')); if (v > 0) st.demN = v; e.target.value = st.demN; save(); };
    $('#aDp').onchange = e => { const v = Number(String(e.target.value).replace(',', '.').replace(/[^\d.]/g, '')); if (v > 0) st.demPf = v; e.target.value = String(st.demPf).replace('.', ','); save(); };
    $('#aCgm').onchange = e => { const v = Number(String(e.target.value).replace(/[^\d]/g, '')); if (v > 0 && v <= 100) st.cohMin = v; e.target.value = st.cohMin; save(); };
    $('#aCo').onchange = e => { st.covOn = e.target.checked; save(); };
    $('#aCm').oninput = e => { st.covMin = Number(e.target.value); upd(); };
    $('#aCm').onchange = save;
    $('#aCmo').onchange = e => { st.covMode = e.target.value; save(); };
    $('#aCn').onchange = e => { const v = Number(String(e.target.value).replace(/[^\d]/g, '')); if (v > 0) st.covN = v; e.target.value = st.covN; save(); };
    $('#aDd').oninput = e => { st.ddPct = Number(e.target.value); upd(); };
    $('#aDd').onchange = save;
    $('#aN').oninput = e => { const v = Number(e.target.value); st.maxN = v >= 20 ? 0 : v; upd(); };
    $('#aN').onchange = save;
    $('#aC').oninput = e => { st.corr = Number(e.target.value); upd(); };
    $('#aC').onchange = save;
    $('#aRisk').onchange = e => { const v = Number(String(e.target.value).replace(/[^\d.]/g, '')); if (v > 0) st.risk = v; e.target.value = st.risk; renderOver(); save(); };
    $('#aGo').onclick = async () => { $('#aGo').textContent = 'CALCULANDO…'; try { const cx = window['cmp' + (S.p === 'mt5' ? 5 : 4)]; if ((st.covOn || st.cohG) && cx) await cx.ensure(); } catch (e) { /* sin coincidencia */ } setTimeout(() => { try { build(); } catch (e) { toast('Error: ' + e.message); } $('#aGo').textContent = '💼 CONSTRUIR PORTAFOLIOS'; renderAuto(); }, 30); };
    upd(); renderOver();
  }
  function renderOver() {
    const el = $('#aOver'), c = C(), st = cfgA(); if (!el || !c.data) return;
    const ids = Object.keys(c.data.strategies).filter(i => trades(i).length).sort();
    el.innerHTML = ids.map(i => { const s = c.data.strategies[i]; return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--line)"><span style="font-family:var(--mono);font-size:12.5px">${esc(i)} <small style="color:var(--dimmer);font-family:var(--sans)">${esc([s.asset, s.tf].filter(Boolean).join(' · '))}</small></span><span><input class="in" data-ov="${esc(i)}" style="width:90px;padding:5px 8px" placeholder="${st.risk}" value="${st.over[i] || ''}"> $</span></div>`; }).join('') || '<div class="hint">Sin estrategias con datos.</div>';
    $$('#aOver [data-ov]').forEach(inp => inp.onchange = () => { const v = Number(String(inp.value).replace(/[^\d.]/g, '')); if (v > 0) st.over[inp.dataset.ov] = v; else delete st.over[inp.dataset.ov]; $('#aOvN').textContent = Object.keys(st.over).length + ' personalizadas'; save(); });
  }
  function renderAuto() {
    const el = $('#aRes'); if (!el) return;
    const a = S.auto; if (!a) { el.innerHTML = ''; return; }
    const ddu = $('#aDdu'); if (ddu) ddu.textContent = money(S.size * cfgA().ddPct / 100);
    if (!a.res.length) { el.innerHTML = `<div class="box"><b class="gold">No he podido construir ningún portafolio.</b><div class="hint" style="margin-top:6px">${a.favOnly ? 'Modo solo favoritos: ' + a.favN + ' favoritos. ' : ''}${a.cand} estrategias válidas tras el descarte${dirActive(a.dir) ? ' con la dirección «' + dirLbl(a.dir) + '» (' + a.dirHid + ' quedaron fuera del filtro)' : ''}. Prueba a subir el Max DD, cambiar la dirección o revisa los datos elegidos.</div></div>` + discHtml(a); return; }
    el.innerHTML = `<div class="note2">${a.favOnly ? '<b style="color:var(--gold)">⭐ solo favoritos</b> (' + a.favN + ') · ' : ''}${a.res.length} portafolios · ${a.cand} estrategias candidatas · ${a.disc.length} descartadas${a.nwarn ? ` · <b style="color:var(--gold)">⚠ ${a.nwarn} con coincidencia baja</b>` : ''}${a.ex && a.ex.poco + a.ex.dem + a.ex.coh ? ' · filtros demo: ' + [a.ex.poco ? a.ex.poco + ' sin demo suficiente' : '', a.ex.dem ? a.ex.dem + ' que no van bien' : '', a.ex.coh ? a.ex.coh + ' con poca coincidencia' : ''].filter(Boolean).join(', ') : ''}${a.hidDemo ? ' · ' + a.hidDemo + ' portafolio(s) ocultos por no pasar en demo' : ''} · Max DD ${money(a.limit)}${dirActive(a.dir) ? ` · dirección: <b style="color:var(--blue)">${dirLbl(a.dir)}</b> (${a.dirHid} fuera del filtro)` : ''}</div>
      <div class="sec">🏆 Ranking de portafolios</div>
      <div class="pgrid">${a.res.map((r, i) => { const pct = 100 * r.dd / a.limit; return `<div class="pc" style="border-top:2px solid var(--blue);cursor:default"><h5 style="color:var(--blue);display:flex;align-items:center;gap:8px">#${i + 1} <input class="pname aname" data-an="${i}" value="${esc(r.name)}" title="Pulsa para editar el nombre antes de guardar" maxlength="60"></h5>
        <div class="mini"><div><small>NET</small><b class="${r.net >= 0 ? 'pos' : 'neg'}">${money(r.net)}</b></div><div><small>RET/DD</small><b class="gold">${f(r.ratio, 2)}</b></div><div><small>ESTRAT.</small><b class="blue">${r.ids.length}</b></div></div>
        <div class="ddt">DD ${money(r.dd)} / ${money(a.limit)} (${f(pct, 0)}%)</div><div class="ddbar"><i style="width:${Math.min(100, pct)}%"></i></div>
        ${r.dmc ? (r.dmc.net !== undefined ? `<div class="ddt" style="margin-top:8px"><b class="${r.dmc.ok ? 'pos' : 'neg'}">${r.dmc.ok ? '✔' : '✘'} En demo: ${money(r.dmc.net)}</b> · DD ${money(r.dmc.dd)} (${f(100 * r.dmc.dd / a.limit, 0)}% del límite)${r.dmc.ok ? '' : ' · ' + esc(r.dmc.why)}</div>` : `<div class="ddt" style="margin-top:8px;color:var(--gold)">En demo: ${esc(r.dmc.why)}</div>`) : ''}
        ${r.corr && r.corr.avg !== null ? `<div class="ddt" style="margin-top:8px">🔗 ${corrSummary(r.corr)}</div>` : ''}
        ${r.warns && r.warns.length ? `<div class="ddt" style="margin-top:8px;color:var(--gold)">⚠ Coincidencia baja con el backtest y demo peor: ${r.warns.map(w => esc(w.id) + ' (' + w.cov + '%)').join(', ')}</div>` : ''}<div class="chips" style="margin:10px 0">${r.ids.map(id => { const s = C().data.strategies[id] || {}, w = (r.warns || []).find(x => x.id === id); return `<span title="Riesgo $${r.risk[id]}${w ? ' · coincidencia ' + w.cov + '% con el backtest' : ''}"${w ? ' style="border-color:rgba(230,184,74,.6);color:var(--gold)"' : ''}>${w ? '⚠ ' : ''}${esc(id)}${s.asset ? ' · ' + esc(s.asset) : ''}${s.tf ? ' ' + esc(s.tf) : ''}${dirTag(s.dir)}${goBtns(id)}</span>`; }).join('')}</div>
        <div class="btns"><button class="btn" data-am="${i}">📊 Métricas</button><button class="btn p" data-as="${i}">💾 Guardar</button></div></div>`; }).join('')}</div>` + discHtml(a);
    $$('#aRes .aname').forEach(inp => inp.onchange = () => { const r = a.res[+inp.dataset.an]; r.name = inp.value.trim() || ('Auto ' + (+inp.dataset.an + 1)); r.custom = true; inp.value = r.name; });
    $$('#aRes [data-am]').forEach(b => b.onclick = () => metrics(a.res[+b.dataset.am]));
    $$('#aRes [data-as]').forEach(b => b.onclick = () => {
      const r = a.res[+b.dataset.as]; C().ports.push({ id: uid(), name: r.custom ? r.name : r.name + ' · ' + new Date().toLocaleDateString('es-ES'), ids: [...r.ids], source: S.src, risk: { ...r.risk }, created: Date.now() });
      b.textContent = '✔ Guardado'; b.disabled = true; save(); toast('Guardado en Portafolios manuales.');
    });
  }
  const discHtml = a => a.disc.length ? `<div class="sec" style="margin-top:26px">🛡 Estrategias descartadas (${a.disc.length})</div><div class="box" style="padding:8px 14px">${a.disc.map(d => `<div style="display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid var(--line);font-size:12.5px"><span style="font-family:var(--mono)">${esc(d.id)}</span><span style="color:var(--gold);text-align:right">${esc(d.why)}</span></div>`).join('')}</div>` : '';

  /* ---------- navegación ---------- */
  async function switchPlat(p) { S.p = p; S.acc = ''; S.active = null; S.auto = null; clearMc(); await enter(); }
  async function enter() {
    if (!$('#pmain')) return;
    if (!S.cache[S.p]) $('#pmain').innerHTML = '<div class="empty2">Cargando portafolios…</div>';
    await load(S.p, true); clearMc(); shell(); renderAll(); setStat('');
  }
  async function tiles() {
    try {
      const out = {};
      for (const p of ['mt4', 'mt5']) { const o = await load(p); out[p] = o.ports.length; }
      const t = $('#t7'); if (t) t.textContent = out.mt4 + out.mt5;
      const s = $('#t7s'); if (s) s.textContent = `MT4: ${out.mt4} · MT5: ${out.mt5}`;
    } catch (e) { /* tile sin datos */ }
  }
  // API para Fondeos: portafolios (guardados + espacio de trabajo) y operaciones de cada estrategia
  const rawTrades = (p, id, src, acc) => { const c = S.cache[p], st = c && c.data && c.data.strategies[id]; if (!st) return []; return src === 'bt' ? (st.bt || []) : (st.dm || []).filter(t => accOk(acc, t)); };
  window.portAPI = {
    load,
    ports(p) { const c = S.cache[p]; if (!c) return []; const out = c.ports.map(x => ({ ...x, saved: true })); (c.work || []).forEach(w => { if (!out.some(x => x.id === w.id)) out.push({ ...w, saved: false }); else Object.assign(out.find(x => x.id === w.id), { ids: [...w.ids], risk: { ...(w.risk || {}) } }); }); return out; },
    accounts(p) { const c = S.cache[p]; return (c && c.data && c.data.accounts) || []; },
    trades: rawTrades,
    strats(p, src, acc) { const c = S.cache[p]; if (!c || !c.data) return []; return Object.keys(c.data.strategies).map(id => { const st = c.data.strategies[id]; return { id, asset: st.asset, tf: st.tf, n: rawTrades(p, id, src, acc).length }; }).filter(x => x.n > 0).sort((a, b) => (a.id < b.id ? -1 : 1)); },
    meta(p, id) { const c = S.cache[p], st = c && c.data && c.data.strategies[id]; return st ? { asset: st.asset, tf: st.tf, dir: st.dir } : {}; },
    riskDefault(p, id) { const st = (S.cache[p] && S.cache[p].settings) || {}; return (st.over && st.over[id] > 0 ? st.over[id] : st.risk > 0 ? st.risk : 200); },
    addWork(p, o) { const c = S.cache[p]; if (!c) return null; const x = { id: uid(), name: o.name, ids: [...o.ids], source: o.source || 'demo', risk: { ...(o.risk || {}) }, created: Date.now(), dirty: true }; c.work.push(x); return x.id; },
    async addSaved(p, o) { const c = S.cache[p]; if (!c) throw new Error('Portafolios no cargados'); const x = { id: uid(), name: o.name, ids: [...o.ids], source: o.source || 'demo', risk: { ...(o.risk || {}) }, created: Date.now() }; c.ports.push(x); await api(base(p) + '/portfolios', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ portfolios: c.ports, settings: c.settings }) }); return x.id; },
    corr(p, ids, src, acc) { return corrMatrix(ids.filter(i => rawTrades(p, i, src, acc).length), id => rawTrades(p, id, src, acc)); },
    corrHtml, corrSummary,
    src: () => S.src,
    lpCtx() { const c = C(); return { p: S.p, size: S.size, acc: S.acc, ids: () => Object.keys((c.data && c.data.strategies) || {}).filter(dirOk), raw: (id, src) => rawTrades(S.p, id, src, S.acc), judge, meta: id => { const st = c.data.strategies[id] || {}; return { asset: st.asset, tf: st.tf, dir: st.dir }; }, norm: normId }; },
    metrics(p, src, o) { metrics(p, src, o); },
    openWork(id) { S.mode = 'man'; S.active = id; shell(); }
  };
  window.port = { enter, boot: tiles };
})();
