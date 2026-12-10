// public/rachas.js — «Rachas» MT4 / MT5: racha actual de cada EA en Demo real frente a su peor racha en el backtest (SQX)
function createRachas(P) {
  const SF = P === 'mt5' ? '5' : '4', PN = P === 'mt5' ? 'MT5' : 'MT4', API = P === 'mt5' ? '/api/mt5/rachas' : '/api/rachas', BADGE = '#cntr' + SF, VIEW = 'rach' + SF;
  const E = s => esc(String(s == null ? '' : s));
  const S = { loaded: false, busy: false, data: null, err: '', view: 'cards', acc: '', filt: 'all', sort: 'risk', dir: 'desc', q: '', lib: null };
  try { const z = JSON.parse(localStorage.getItem('fgxRach' + SF) || 'null'); if (z) { ['view', 'filt', 'sort', 'dir'].forEach(k => { if (z[k]) S[k] = z[k]; }); } } catch (e) { /* ok */ }
  const save = () => { try { localStorage.setItem('fgxRach' + SF, JSON.stringify({ view: S.view, filt: S.filt, sort: S.sort, dir: S.dir })); } catch (e) { /* ok */ } };
  const VIEWS = [['cards', 'Tarjetas'], ['rank', 'Ranking'], ['acc', 'Por cuenta'], ['sim', '🧪 Simulador']];
  const SIM = createSim(P, { libHas: id => { libLoad(); return !!(S.lib && S.lib.has(id)); }, data: () => S.data, coh: it => cohOf(it), repaint: () => { if (document.getElementById('v-' + VIEW).classList.contains('on')) paint(); } });
  const SORTS = [['risk', 'Probabilidad'], ['cur', 'Racha actual'], ['loss', 'Pérdida de la racha'], ['coh', 'Coincidencia']];
  // Coincidencia demo ↔ backtest: el mismo % de «SQX vs Demo» (null si no hay datos comparables)
  const cx = () => (P === 'mt5' ? window.cmp5 : window.cmp4);
  const cohOf = it => { try { const c = cx(), ci = c && c.info ? c.info(it.id, it.acc) : null; return ci ? Math.round(ci.cov * 100) : null; } catch (e) { return null; } };
  const cohLv = v => (v >= 70 ? { c: '#2ee6a0', t: 'Coherente con el backtest', d: 'La demo se comporta como el backtest' } : v >= 50 ? { c: '#e6b84a', t: 'Algo desviado del backtest', d: 'La demo se separa algo del backtest' } : { c: '#ff5d78', t: 'Poco coherente', d: 'La demo ya no se parece al backtest' });
  function cohBox(it) {
    const v = cohOf(it); if (v === null) return `<div class="rcoh" style="opacity:.6"><div class="rcr">—</div><div><b>Coincidencia con el backtest</b><small>Aún sin datos comparables en SQX vs Demo</small></div></div>`;
    const l = cohLv(v);
    return `<div class="rcoh" style="--cc:${l.c}"><div class="rcr" style="background:conic-gradient(${l.c} 0 ${v}%,rgba(120,170,230,.16) 0)"><span style="color:${l.c}">${v}%</span></div><div><b style="color:${l.c}">${l.t}</b><small>${l.d}</small></div></div>`;
  }
  const lvl = p => (p >= 85 ? { c: '#ff5d78', t: '🔥 ¡Toca!', k: 'r' } : p >= 50 ? { c: '#e6b84a', t: '⚠ ' + Math.round(p) + '%', k: 'a' } : { c: '#2ee6a0', t: '✅ Normal', k: 'g' });
  const sid = id => E(String(id).replace(/_/g, '.'));
  const usd = v => (v < 0 ? '-$' : '$') + f(Math.abs(v));
  const dirTxt = d => ({ long: 'largos', short: 'cortos', longshort: 'largos y cortos' }[d] || '');
  function gauge(p, c) { const r = 24, C = 2 * Math.PI * r, d = C * Math.min(p, 100) / 100; return `<svg width="62" height="62" viewBox="0 0 62 62"><circle cx="31" cy="31" r="${r}" fill="none" stroke="rgba(120,170,230,.16)" stroke-width="6"/><circle cx="31" cy="31" r="${r}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${d.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 31 31)"/><text x="31" y="36" fill="#fff" font-size="14" font-weight="800" text-anchor="middle">${Math.round(p)}%</text></svg>`; }
  const bar = (p, c) => `<div class="rbar"><i style="width:${Math.min(p, 100)}%;background:${c}"></i></div>`;

  async function load(quiet) {
    if (S.busy) return; S.busy = true;
    try { S.data = await api(API); S.err = ''; } catch (e) { S.err = e.message; }
    try { const c = cx(); if (c && c.ensure) await c.ensure(); } catch (e) { /* sin coincidencia */ }
    S.busy = false; S.loaded = true; SIM.invalidate(); SIM.autoAll(); badge(); if (document.getElementById('v-' + VIEW).classList.contains('on')) paint();
  }
  function libLoad() {
    if (S.lib) return; S.lib = new Set(); const pre = P === 'mt5' ? '/api/mt5' : '/api';
    fetch(pre + '/library').then(r => r.ok ? r.json() : []).then(l => { S.lib = new Set((Array.isArray(l) ? l : []).filter(x => !x.error).map(x => String(x.num).replace(/\./g, '_'))); S.libOk = true; if (document.getElementById('v-' + VIEW).classList.contains('on')) paint(); }).catch(() => { });
  }
  function badge() {
    const b = document.querySelector(BADGE); if (!b) return;
    const n = S.data && S.data.items ? S.data.items.filter(x => x.risk >= 85).length : 0;
    b.textContent = n; b.style.display = n ? '' : 'none';
  }
  function btns(it) {
    libLoad(); const d = P === 'mt5' ? window.demo5 : window.demo4, inLib = S.lib && S.lib.has(it.id);
    return `<button class="gbtn" data-gl="${E(it.id)}" ${inLib ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${inLib ? 'Ver la ficha en la Librería' : S.libOk ? 'Este EA no está en la Librería' : 'Leyendo la Librería…'}">📚</button><button class="gbtn" data-gd="${E(it.id)}" ${d ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="Ver este EA en Demo real">🖥</button>`;
  }
  const list = () => {
    let L = (S.data.items || []).slice(); const q = S.q.trim().toLowerCase().replace(/\./g, '_');
    if (S.acc && S.view === 'acc') L = L.filter(x => x.acc === S.acc);
    if (S.filt === 'racha') L = L.filter(x => x.risk >= 50);
    if (q) L = L.filter(x => (x.id + ' ' + x.acc + ' ' + x.asset + ' ' + x.tf).toLowerCase().indexOf(q) >= 0);
    const key = { risk: x => x.risk, cur: x => x.cur, loss: x => -x.loss, coh: x => { const v = cohOf(x); return v === null ? -1 : v; } }[S.sort] || (x => x.risk), m = S.dir === 'desc' ? -1 : 1;
    return L.sort((a, b) => m * (key(a) - key(b)) || b.risk - a.risk);
  };
  function card(it) {
    const lv = lvl(it.risk), lm = lvl(it.pM), pT = it.pT;
    return `<div class="rc" style="--c1:${lv.c};--c2:${lv.c};--c3:${lv.c}"><div class="rhd">${gauge(it.risk, lv.c)}<div style="flex:1;min-width:0"><div class="rsub">${E(it.acc)}</div><div class="rnm">${sid(it.id)} ${btns(it)}</div><div class="rsub">${E([it.asset, it.tf, dirTxt(it.dir)].filter(Boolean).join(' · '))}</div></div><span class="rt" style="color:${lv.c};border-color:${lv.c}66">${lv.t}</span></div>
    <div class="rl"><span>Trades seguidos en negativo</span><b style="color:${lvl(pT).c}">${it.cur} / ${it.sq.max}</b></div>${bar(pT, lvl(pT).c)}
    <div class="rl"><span>Meses seguidos en negativo</span><b style="color:${lm.c}">${it.curM} / ${it.sq.maxM}</b></div>${bar(it.pM, lm.c)}
    <div class="rg"><div><small>Actual</small><b class="${it.cur ? 'neg' : ''}">${it.cur}</b></div><div><small>Máx. SQX</small><b>${it.sq.max}</b></div><div><small>Media</small><b>${f(it.sq.avg, 1)}</b></div><div><small>Pérdida racha</small><b class="${it.loss ? 'neg' : ''}">${it.loss ? usd(it.loss) : '—'}</b></div></div>${cohBox(it)}</div>`;
  }
  function table(L) {
    const ar = k => (S.sort === k ? (S.dir === 'desc' ? '▼ ' : '▲ ') : '');
    return `<div class="rcw2"><table class="mt"><tr><th>#</th><th style="text-align:left">EA</th><th style="text-align:left">Cuenta</th><th>Activo</th><th class="rth" data-th="cur" title="Ordenar por esta columna" style="cursor:pointer">${ar('cur')}Racha actual</th><th>Máx. SQX</th><th>Meses</th><th class="rth" data-th="loss" title="Ordenar por esta columna" style="cursor:pointer">${ar('loss')}Pérdida racha</th><th class="rth" data-th="risk" title="Ordenar por esta columna" style="cursor:pointer">${ar('risk')}Prob.</th><th class="rth" data-th="coh" title="Ordenar por esta columna" style="cursor:pointer">${ar('coh')}Coincid.</th><th>Estado</th><th>Simular</th></tr>${L.map((it, i) => { const lv = lvl(it.risk); return `<tr><td><span class="rk rk${i < 3 ? i + 1 : 0}">${i + 1}</span></td><td style="text-align:left;white-space:nowrap">${sid(it.id)} ${btns(it)}</td><td style="text-align:left">${E(it.acc)}</td><td>${E([it.asset, it.tf].filter(Boolean).join(' '))}</td><td class="${it.cur ? 'neg' : ''}">${it.cur}</td><td>${it.sq.max}</td><td>${it.curM} / ${it.sq.maxM}</td><td class="${it.loss ? 'neg' : ''}">${it.loss ? usd(it.loss) : '—'}</td><td><b style="color:${lv.c}">${Math.round(it.risk)}%</b></td><td>${(() => { const v = cohOf(it); return v === null ? '—' : `<b style="color:${cohLv(v).c}">${v}%</b>`; })()}</td><td><span style="color:${lv.c};font-weight:700">${lv.t}</span></td><td><button class="gbtn" data-sim="${E(it.id + '|' + it.acc)}" title="Añadir este EA a una cuenta del simulador">＋🧪</button></td></tr>`; }).join('')}</table></div>`;
  }
  function body() {
    const all = S.data.items || [], hot = all.filter(x => x.risk >= 85).length, warn = all.filter(x => x.risk >= 50 && x.risk < 85).length, ok = all.length - hot - warn;
    const cards = `<div class="cards rcw" style="grid-template-columns:repeat(5,1fr)"><div class="card"><div class="k">Con datos</div><div class="v">${f(all.length)}</div></div><div class="card" style="--c1:#ff5d78;--c2:#ff5d78;--c3:#ff5d78"><div class="k">🔥 Cerca del máximo</div><div class="v neg">${hot}</div></div><div class="card" style="--c1:#e6b84a;--c2:#e6b84a;--c3:#e6b84a"><div class="k">⚠ En racha</div><div class="v" style="color:#e6b84a">${warn}</div></div><div class="card" style="--c1:#2ee6a0;--c2:#2ee6a0;--c3:#2ee6a0"><div class="k">✅ Normal</div><div class="v pos">${ok}</div></div><div class="card"><div class="k">Sin SQX</div><div class="v" title="${E((S.data.nodata || []).map(x => x.replace(/_/g, '.')).join(', '))}">${(S.data.nodata || []).length}</div></div></div>`;
    const accs = S.data.accounts || [];
    const fl = `<div class="cpfl"><span>Orden</span>${SORTS.map(([k, l]) => `<span class="cpchip ${S.sort === k ? 'on' : ''}" data-so="${k}">${l}</span>`).join('')}<span class="cpchip on" data-dir="1" title="Cambiar el sentido del orden">${S.dir === 'desc' ? 'Mayor primero ▾' : 'Menor primero ▴'}</span><span style="margin-left:12px">Mostrar</span><span class="cpchip ${S.filt === 'all' ? 'on' : ''}" data-fi="all">Todos</span><span class="cpchip ${S.filt === 'racha' ? 'on' : ''}" data-fi="racha">Solo en racha</span><span style="margin-left:auto"></span><input class="in" id="rQ${SF}" placeholder="Buscar EA, cuenta o activo…" value="${E(S.q)}" style="width:310px;max-width:310px"><span class="cpchip" data-ref="1">⟳ Actualizar</span></div>`;
    let accBar = '';
    if (S.view === 'acc') { if (!S.acc || accs.indexOf(S.acc) < 0) S.acc = accs[0] || ''; accBar = `<div class="cpfl"><span>Cuenta</span>${accs.map(a => `<span class="cpchip ${S.acc === a ? 'on' : ''}" data-ac="${E(a)}">${E(a)}</span>`).join('')}</div>`; }
    const L = list();
    const main = !L.length ? '<div class="empty" style="padding:30px">No hay EAs con estos filtros</div>' : S.view === 'rank' ? table(L) : `<div class="rgrid rcw">${L.map(card).join('')}</div>`;
    return cards + accBar + fl + main;
  }
  function paint() {
    const el = document.getElementById('rmain' + SF); if (!el) return; const keep = el.scrollTop;
    let b;
    if (!S.loaded) b = '<div class="empty2">Calculando rachas…</div>';
    else if (S.err) b = `<div class="bn err">${E(S.err)}</div>`;
    else if (!S.data.configured) b = `<div class="bn warn">Elige la carpeta de <b>Demo Real ${PN}</b> y la de la <b>Librería ${PN}</b> en ⚙ Configuración para ver las rachas. <button class="btn p" id="rCfg${SF}" style="margin-left:8px">⚙ Abrir configuración</button></div>`;
    else b = S.view === 'sim' ? SIM.html() : body();
    el.innerHTML = `<div class="hd"><div><div class="title">Rachas ${PN}</div><div class="subrow"><span class="pill">Racha actual de cada EA en Demo real ${PN} frente a su peor racha en el backtest de SQX</span></div></div></div>
    <div class="dtabs">${VIEWS.map(([k, l]) => `<div class="dt ${S.view === k ? 'on' : ''}" data-v="${k}">${l}</div>`).join('')}</div>${b}`;
    el.scrollTop = keep; bind(el);
  }
  function bind(el) {
    el.querySelectorAll('.dt[data-v]').forEach(x => x.onclick = () => { S.view = x.dataset.v; save(); paint(); });
    if (S.view === 'sim' && S.loaded && !S.err && S.data && S.data.configured) SIM.bind(el);
    el.querySelectorAll('[data-th]').forEach(x => x.onclick = () => { const k = x.dataset.th; if (S.sort === k) S.dir = S.dir === 'desc' ? 'asc' : 'desc'; else { S.sort = k; S.dir = 'desc'; } save(); paint(); });
    el.querySelectorAll('[data-sim]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const [id, ...r] = b.dataset.sim.split('|'), acc = r.join('|'), it = ((S.data && S.data.items) || []).find(x => x.id === id && x.acc === acc); if (it) SIM.openAdd(it); });
    el.querySelectorAll('[data-so]').forEach(x => x.onclick = () => { S.sort = x.dataset.so; save(); paint(); });
    el.querySelectorAll('[data-dir]').forEach(x => x.onclick = () => { S.dir = S.dir === 'desc' ? 'asc' : 'desc'; save(); paint(); });
    el.querySelectorAll('[data-fi]').forEach(x => x.onclick = () => { S.filt = x.dataset.fi; save(); paint(); });
    el.querySelectorAll('[data-ac]').forEach(x => x.onclick = () => { S.acc = x.dataset.ac; paint(); });
    el.querySelectorAll('[data-ref]').forEach(x => x.onclick = () => load());
    const cf = el.querySelector('#rCfg' + SF); if (cf) cf.onclick = () => openConfig();
    const q = el.querySelector('#rQ' + SF); if (q) q.oninput = () => { S.q = q.value; clearTimeout(bind._t); bind._t = setTimeout(() => { paint(); const n = document.getElementById('rQ' + SF); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
    el.querySelectorAll('[data-gl]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (!b.disabled && window.goFicha) window.goFicha(P, b.dataset.gl); });
    el.querySelectorAll('[data-gd]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const d = P === 'mt5' ? window.demo5 : window.demo4; if (d && d.openEA) d.openEA(b.dataset.gd, ''); });
  }
  let timer = null;
  return {
    boot: () => load(true),
    enter: () => { paint(); load(true); clearInterval(timer); timer = setInterval(() => { if (document.getElementById('v-' + VIEW).classList.contains('on')) load(true); else clearInterval(timer); }, 60000); },
    state: S
  };
}
window.rachas4 = createRachas('mt4'); window.rachas5 = createRachas('mt5');
