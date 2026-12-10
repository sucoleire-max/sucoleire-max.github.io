// public/favs.js — Favoritos: los EAs que marcas con ★ en Demo Real (MT4 + MT5), cada uno una sola vez.
// Los números son los de la cuenta ESCOGIDA (donde lo marcaste); las demás cuentas solo sirven para comparar, no se suman.
// Se guardan en Drive, en la carpeta de la Librería de cada plataforma (favoritos.json).
(function () {
  const S = { favs: [], pfv: { mt4: [], mt5: [] }, sec: 'ea', pl: 'mt4', psrc: 'demo', loaded: false, sel: null, tab: 'res', period: 0, bt: {}, saveT: {}, psaveT: {} };
  try { const v = JSON.parse(localStorage.getItem('fgxFavView') || 'null'); if (v) { if (v.sec === 'pf') S.sec = 'pf'; if (v.pl === 'mt5') S.pl = 'mt5'; if (v.psrc === 'bt') S.psrc = 'bt'; } } catch (e) { /* ok */ }
  const saveView = () => { try { localStorage.setItem('fgxFavView', JSON.stringify({ sec: S.sec, pl: S.pl, psrc: S.psrc })); } catch (e) { /* ok */ } };   // favs: [{p, id, acc}]
  const MESN = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const basePl = p => (p === 'mt5' ? 'mt5' : 'mt4');   // los favoritos de VPS se guardan junto a los de MT4
  const PAPI = p => (p === 'mt5' ? '/api/mt5/portfolio-favorites' : '/api/portfolio-favorites');
  const API = p => (basePl(p) === 'mt5' ? '/api/mt5/favorites' : '/api/favorites');
  const DEMO = p => (p === 'mt5' ? window.demo5 : p === 'vps' ? window.demoV : window.demo4);
  const PNAME = p => (p === 'mt5' ? 'MT5' : p === 'vps' ? 'VPS' : 'MT4');
  const PLONG = p => (p === 'vps' ? 'Cuentas VPS' : 'Demo Real ' + PNAME(p));
  const sg = (v, d = 0) => (v >= 0 ? '+' : '') + f(v, d);
  const usd = (v, d = 0) => (v < 0 ? '-$' : '+$') + f(Math.abs(v), d);
  const cls = v => (v >= 0 ? 'pos' : 'neg');
  const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const sidTxt = id => esc(String(id).replace(/_/g, '.'));
  const find = (p, id) => S.favs.find(x => x.p === p && x.id === id);

  /* ---------- guardado en Drive ---------- */
  async function load() {
    for (const p of ['mt4', 'mt5']) {
      try { const d = await api(API(p)); S.favs = S.favs.filter(x => basePl(x.p) !== p).concat((d.favs || []).filter(x => x.s !== 'vps' || p === 'mt4').map(x => ({ p: x.s === 'vps' ? 'vps' : p, id: x.k, acc: x.acc || '' }))); } catch (e) { /* plataforma sin configurar */ }
    }
    for (const p of ['mt4', 'mt5']) { try { const d = await api(PAPI(p)); S.pfv[p] = (d.favs || []).map(x => x.k); } catch (e) { /* se queda como está */ } }
    S.loaded = true; count();
  }
  function save(p) {
    p = basePl(p); clearTimeout(S.saveT[p]);
    S.saveT[p] = setTimeout(async () => {
      try { await api(API(p), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ favs: S.favs.filter(x => basePl(x.p) === p).map(x => (x.p === 'vps' ? { k: x.id, acc: x.acc, s: 'vps' } : { k: x.id, acc: x.acc })) }) }); }
      catch (e) { if (window.toast) toast('⚠ No se pudieron guardar los favoritos de ' + PNAME(p) + ' / VPS: ' + e.message); }
    }, 300);
  }
  function count() { const c = $('#cntf'); if (c) c.textContent = S.favs.length + S.pfv.mt4.length + S.pfv.mt5.length; }
  function pfSave(p) {
    clearTimeout(S.psaveT[p]);
    S.psaveT[p] = setTimeout(async () => { try { await api(PAPI(p), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ favs: S.pfv[p].map(k => ({ k })) }) }); } catch (e) { if (window.toast) toast('⚠ No se pudieron guardar los portafolios favoritos de ' + PNAME(p) + ': ' + e.message); } }, 300);
  }
  const pfHas = (p, id) => (S.pfv[p] || []).includes(id);
  function pfToggle(p, id) { const l = S.pfv[p] = S.pfv[p] || []; const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); count(); pfSave(p); }
  const pfStar = (p, id) => { const on = pfHas(p, id); return `<button class="fstar${on ? ' on' : ''}" data-pfstar="1" data-p="${p}" data-id="${esc(id)}" title="${on ? 'Quitar de favoritos' : 'Añadir a favoritos de portafolios'}">${on ? '★' : '☆'}</button>`; };
  function toggle(p, id, acc) {
    const x = find(p, id);
    if (x) S.favs = S.favs.filter(y => y !== x); else S.favs.push({ p, id, acc: acc || '' });
    count(); save(p);
  }
  const starHtml = (p, id, acc) => { const on = !!find(p, id); return `<button class="fstar${on ? ' on' : ''}" data-fstar="1" data-p="${p}" data-id="${esc(id)}" data-acc="${esc(acc || '')}" title="${on ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${on ? '★' : '☆'}</button>`; };

  /* ---------- datos de cada favorito ---------- */
  function inst(p, id) {
    const d = DEMO(p), out = []; if (!d || !d.state.data) return out;
    d.state.data.accounts.forEach(a => { const e = a.eas.find(x => x.id === id); if (e) out.push({ p, a, e }); });
    return out;
  }
  function group(fv) {
    const list = inst(fv.p, fv.id); if (!list.length) return null;
    const prim = list.find(i => i.a.name === fv.acc) || list.slice().sort((x, y) => y.e.m.n - x.e.m.n)[0];
    return { fv, key: fv.p + '|' + fv.id, p: fv.p, id: fv.id, list, prim, e: prim.e, m: prim.e.m };
  }
  const todayPnl = tr => { const t = dayStr(new Date()); return tr.reduce((s, x) => (x[6].slice(0, 10) === t ? s + x[8] : s), 0); };
  const spark = (pts, color) => {
    if (pts.length < 2) return '';
    const step = Math.max(1, Math.ceil(pts.length / 140)), v = []; for (let i = 0; i < pts.length; i += step) v.push(pts[i]); v.push(pts[pts.length - 1]);
    let mn = Math.min(...v), mx = Math.max(...v); if (mx === mn) mx = mn + 1;
    const d = v.map((x, i) => (i ? 'L' : 'M') + (i * 320 / (v.length - 1)).toFixed(1) + ' ' + (4 + 36 * (1 - (x - mn) / (mx - mn))).toFixed(1)).join(' ');
    return `<svg viewBox="0 0 320 44" preserveAspectRatio="none" style="display:block;width:100%;height:46px"><path d="${d} L320 44 L0 44Z" fill="${color}" opacity=".14"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke" style="filter:drop-shadow(0 0 3px ${color})"/></svg>`;
  };
  const eqOf = tr => { let c = 0; const e = [0]; tr.forEach(t => e.push(c += t[8])); return e; };
  const dirOf = m => (m.lc && m.sc ? 'L+C' : m.sc ? 'CORTO' : 'LARGO');
  const tag = (t, c) => `<span class="ftag ${c || ''}">${t}</span>`;
  const chip = (t, c) => `<span class="fchip ${c || ''}">${t}</span>`;
  const box = (k, v, c, x) => `<div class="card ${x || ''}"><div class="k">${k}</div><div class="v ${c || ''}">${v}</div></div>`;

  /* ---------- racha frente al backtest de SQX (a partir de portfolio-data) ---------- */
  async function loadBt(p) {
    if (S.bt[p] !== undefined) return;
    S.bt[p] = null;
    try { const d = await api(p === 'mt5' ? '/api/mt5/portfolio-data' : '/api/portfolio-data'); S.bt[p] = d.strategies || {}; } catch (e) { S.bt[p] = null; }
  }
  function btStats(p, id) {
    const pl = (p === 'vps' ? ['mt4', 'mt5'] : [p]).find(q => S.bt[q] && S.bt[q][id] && (S.bt[q][id].bt || []).length); if (!pl) return null;
    const st = S.bt[pl][id], k = 'k' + id; S.bt[pl][k] = S.bt[pl][k] || (() => {
      let run = 0, mx = 0; const runs = []; st.bt.forEach(t => { if (t[1] < 0) run++; else { if (run) runs.push(run); run = 0; } if (run > mx) mx = run; }); if (run) runs.push(run);
      const bm = {}; st.bt.forEach(t => { const m = String(t[0]).slice(0, 7); bm[m] = (bm[m] || 0) + t[1]; });
      let mr = 0, mm = 0; Object.keys(bm).sort().forEach(m => { if (bm[m] < 0) { mr++; if (mr > mm) mm = mr; } else mr = 0; });
      return { maxStreak: mx, avgStreak: runs.length ? runs.reduce((a, b) => a + b, 0) / runs.length : 0, maxMonthStreak: mm };
    })();
    return S.bt[pl][k];
  }
  const trailNeg = a => { let n = 0; for (let i = a.length - 1; i >= 0; i--) { if (a[i] < 0) n++; else break; } return n; };
  function streakOf(e, sq) {
    const cur = trailNeg(e.trades.map(t => t[8])), bm = e.m.byMonth, curM = trailNeg(Object.keys(bm).sort().map(k => bm[k]));
    const p = sq.maxStreak > 0 ? cur / sq.maxStreak * 100 : 0, pm = sq.maxMonthStreak > 0 ? curM / sq.maxMonthStreak * 100 : 0;
    return { cur, curM, p, pm };
  }
  const level = p => (p >= 85 ? { c: '#ff5d78', t: '🔥 ¡Toca!', k: 'r' } : p >= 50 ? { c: '#e6b84a', t: '⚠️ ' + Math.round(p) + '%', k: 'a' } : { c: '#2ee6a0', t: '✅ Normal', k: 'g' });
  const bar = (p, c) => `<div class="ddbar" style="height:6px"><i style="width:${Math.min(100, Math.max(0, p))}%;background:linear-gradient(90deg,${c}88,${c})"></i></div>`;

  /* ---------- pantalla: lista ---------- */
  function tbar() {
    const ne = pl => S.favs.filter(x => basePl(x.p) === pl).length, np = pl => (S.pfv[pl] || []).length, n = pl => (S.sec === 'pf' ? np(pl) : ne(pl));
    return `<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:4px 0 16px">
      <div class="seg" id="fSec"><div data-s="ea" class="${S.sec === 'ea' ? 'on' : ''}">🤖 EAs <small>${ne('mt4') + ne('mt5')}</small></div><div data-s="pf" class="${S.sec === 'pf' ? 'on' : ''}">📁 Portafolios <small>${np('mt4') + np('mt5')}</small></div></div>
      <div class="seg" id="fPl"><div data-p="mt4" class="${S.pl === 'mt4' ? 'on' : ''}">MT4 <small>${n('mt4')}</small></div><div data-p="mt5" class="${S.pl === 'mt5' ? 'on' : ''}">MT5 <small>${n('mt5')}</small></div></div>
      ${S.sec === 'pf' ? `<div class="seg" id="fPs"><div data-s="bt" class="${S.psrc === 'bt' ? 'on' : ''}">📚 Backtest SQX</div><div data-s="demo" class="${S.psrc === 'demo' ? 'on' : ''}">🖥 Demo real</div></div><button class="btn p" id="fCmp">⚖ Comparar favoritos</button>` : ''}</div>`;
  }
  function bindTbar() {
    $$('#fSec div').forEach(d => d.onclick = () => { S.sec = d.dataset.s; saveView(); paint(); });
    $$('#fPl div').forEach(d => d.onclick = () => { S.pl = d.dataset.p; saveView(); paint(); });
    $$('#fPs div').forEach(d => d.onclick = () => { S.psrc = d.dataset.s; saveView(); paint(); });
    if ($('#fRef')) $('#fRef').onclick = refresh;
  }
  /* ---------- portafolios favoritos ---------- */
  function pfData(p, pf, src) {
    const A = window.portAPI, out = [];
    pf.ids.forEach(id => {
      const t = A.trades(p, id, src, ''); if (!t.length) return;
      const l = t.filter(x => x[1] < 0), aL = l.length ? -l.reduce((a, x) => a + x[1], 0) / l.length : 0;
      const r = pf.risk && pf.risk[id] > 0 ? pf.risk[id] : A.riskDefault(p, id), m = aL > 0 ? r / aL : 1;
      t.forEach(x => out.push([x[0], x[1] * m]));
    });
    out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    let eq = 0, pk = 0, dd = 0, w = 0; const curve = [0];
    out.forEach(t => { eq += t[1]; curve.push(eq); if (eq > pk) pk = eq; if (pk - eq > dd) dd = pk - eq; if (t[1] > 0) w++; });
    return { n: out.length, net: eq, dd, rdd: dd > 0 ? eq / dd : (eq > 0 ? 99 : 0), wr: out.length ? w / out.length : 0, curve };
  }
  function pfCard(r) {
    const m = r.m, col = m.net < 0 ? '#ff5d78' : '#2ee6a0', assets = [...new Set(r.p.ids.map(id => (window.portAPI.meta(S.pl, id) || {}).asset).filter(Boolean))].slice(0, 4).join(' · ');
    return `<div class="fcard favc" data-pk="${esc(r.p.id)}" title="Abrir su Track record"><div class="fh"><div style="min-width:0"><div class="fn" title="${esc(r.p.name)}">${esc(r.p.name)}</div><div class="fsub">${esc(assets || '—')}</div>
      <div style="margin-top:7px">${tag(PNAME(S.pl), 'b')}${tag(r.p.ids.length + ' EAs')}${tag(S.psrc === 'bt' ? 'SQX' : 'DEMO REAL', S.psrc === 'bt' ? '' : 'g')}</div></div>
      <div class="fr"><small>Net</small><b class="${cls(m.net)}">${usd(m.net)}</b><small style="margin-top:6px">Ret/DD</small><b style="color:var(--gold)">${m.n ? f(m.rdd, 2) : '—'}</b></div>${pfStar(S.pl, r.p.id)}</div>
      <div style="margin:12px 0 8px">${m.n > 1 ? spark(m.curve, col) : '<div class="hint" style="height:46px;display:flex;align-items:center">Sin operaciones con estos datos</div>'}</div>
      <div class="fm4"><div><span>Win rate</span><b class="${m.wr >= .5 ? 'pos' : 'neg'}">${f(m.wr * 100, 0)}%</b></div><div><span>Ret/DD</span><b style="color:var(--gold)">${m.n ? f(m.rdd, 2) : '—'}</b></div><div><span>Max DD</span><b class="neg">$${f(m.dd)}</b></div><div><span>Trades</span><b>${f(m.n)}</b></div></div></div>`;
  }
  async function paintPF(el, head, force) {
    const pl = S.pl, key = S.sec + pl; el.innerHTML = head + tbar() + '<div class="empty"><h3>Cargando portafolios…</h3></div>'; bindTbar();
    try { await window.portAPI.load(pl, !!force); } catch (e) { /* se muestra vacío */ }
    if (S.sec !== 'pf' || S.pl !== pl || !$('#favmain')) return;
    const saved = window.portAPI.ports(pl).filter(x => x.saved), ids = S.pfv[pl] || [];
    const rows = saved.filter(x => ids.includes(x.id)).map(p => ({ p, m: pfData(pl, p, S.psrc) })), gone = ids.filter(id => !saved.some(x => x.id === id));
    const net = rows.reduce((a, r) => a + r.m.net, 0), best = rows.slice().sort((a, b) => b.m.rdd - a.m.rdd)[0];
    let body;
    if (!ids.length) body = `<div class="empty"><h3>Aún no tienes portafolios favoritos en ${PNAME(pl)}</h3>Pulsa la estrella <b>☆</b> de un portafolio guardado en <b>Portafolios</b>, en la <b>Comparativa</b> o en su <b>Track record</b>. Aparecerá aquí con sus números de Backtest SQX o de Demo real, y podrás compararlos entre sí.</div>`;
    else body = `<div class="cards" style="grid-template-columns:repeat(3,1fr)">${box('Portafolios favoritos', rows.length, 'gold')}${box('Net suma (' + (S.psrc === 'bt' ? 'SQX' : 'Demo real') + ')', usd(net), cls(net))}${box('Mejor Ret/DD', best ? esc(best.p.name) + ' · ' + f(best.m.rdd, 2) : '—', '')}</div>
      <div class="fgrid">${rows.sort((a, b) => b.m.rdd - a.m.rdd).map(pfCard).join('')}</div>
      ${gone.length ? `<div class="bn warn">Portafolios favoritos que ya no existen en ${PNAME(pl)} (¿borrados?): ${gone.map(id => `<b>${esc(id)}</b> ${pfStar(pl, id)}`).join(' &nbsp; ')}</div>` : ''}`;
    el.innerHTML = head + tbar() + body; bindTbar();
    $('#fRef').onclick = () => paintPF(el, head, true);
    $$('#favmain [data-pk]').forEach(c => c.onclick = () => window.pcmp && window.pcmp.openTrack(pl, c.dataset.pk, S.psrc));
    if ($('#fCmp')) $('#fCmp').onclick = () => { const q = rows.map(r => r.p.id); if (q.length < 2) { if (window.toast) toast('Marca al menos 2 portafolios favoritos en ' + PNAME(pl) + ' para compararlos.'); return; } window.pcmp.openCompare(pl, q, S.psrc); };
  }

  /* ---------- pantalla: lista ---------- */
  function paint() {
    const el = $('#favmain'); if (!el) return;
    const g = S.favs.map(group), all = g.filter(Boolean);
    if (S.sel) { const it = all.find(x => x.key === S.sel); if (it) { el.innerHTML = detail(it); bindDetail(it, el, S, paint, () => { S.sel = null; paint(); }); return; } S.sel = null; }
    const fl = S.favs.filter(x => basePl(x.p) === S.pl), gl = fl.map(group), missing = fl.filter((x, i) => !gl[i]), items = gl.filter(Boolean);
    const isPf = S.sec === 'pf', nShown = isPf ? (S.pfv[S.pl] || []).length : fl.length;
    const head = `<div class="hd"><div><div class="title">★ Favoritos</div><div class="subrow"><span class="pill">${nShown} ${isPf ? (nShown === 1 ? 'portafolio' : 'portafolios') : (nShown === 1 ? 'EA' : 'EAs')} · ${PNAME(S.pl)}</span><span class="pill">${isPf ? 'Números de ' + (S.psrc === 'bt' ? 'Backtest SQX' : 'Demo real') + ' · riesgo de cada portafolio' : 'Números de la cuenta escogida · las demás solo comparan'}</span></div></div><div class="btns"><button class="btn p" id="fRef">↻ Actualizar</button></div></div>`;
    if (isPf) { paintPF(el, head); return; }
    if (!fl.length) { el.innerHTML = head + tbar() + `<div class="empty"><h3>Aún no tienes EAs favoritos en ${PNAME(S.pl)}</h3>Pulsa la estrella <b>☆</b> de cualquier EA en <b>Demo Real ${PNAME(S.pl)}</b>${S.pl === 'mt4' ? ' o <b>Cuentas VPS</b>' : ''} (tabla «Ranking de EAs» o ficha del EA). Aparecerá aquí una sola vez, con todos sus datos, su curva de equity y la comparativa con las otras cuentas donde corre.</div>`; bindTbar(); return; }
    items.forEach(x => { x.day = todayPnl(x.e.trades); });
    const tot = items.reduce((s, x) => s + x.day, 0), net = items.reduce((s, x) => s + x.m.net, 0);
    items.sort((a, b) => b.m.net - a.m.net);
    const al = items.filter(x => x.m.days > ((DEMO(x.p).state.data || {}).alertDays || 7)).length;
    el.innerHTML = head + tbar() + `<div class="cards" style="grid-template-columns:repeat(4,1fr)">${box('P&amp;L de hoy', usd(tot, 2), cls(tot), 'hero ' + cls(tot))}${box('Net total (cuentas escogidas)', usd(net), cls(net))}${box('EAs favoritos', items.length, 'gold')}${box('Sin operar', al, al ? 'neg' : 'pos')}</div>
      <div class="fgrid">${items.map(card).join('')}</div>
      ${missing.length ? `<div class="bn warn">Sin datos ahora mismo (¿cuenta no cargada o EA ya no aparece?): ${missing.map(x => `<b>${PNAME(x.p)} · ${sidTxt(x.id)}</b> ${starHtml(x.p, x.id, x.acc)}`).join(' &nbsp; ')}</div>` : ''}`;
    bindTbar();
    $$('#favmain .fcard').forEach(c => c.onclick = () => { S.sel = c.dataset.k; S.tab = 'res'; S.period = 0; paint(); $('#favmain').scrollTop = 0; });
  }
  const libBtn = (x, full) => { const ok = !!btStats(x.p, x.id); return `<button class="gbtn" data-fl="${esc(basePl(x.p) + '|' + x.id)}" ${ok ? '' : 'disabled style="opacity:.35;cursor:not-allowed"'} title="${ok ? 'Ver la ficha en la Librería' : 'Este EA no está en la Librería'}">📚${full ? ' Librería' : ''}</button>`; };
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-fl]'); if (!b || !b.closest('#v-favs,#v-demo4,#v-demo5,#v-vps')) return; ev.stopPropagation(); ev.preventDefault(); if (b.disabled) return; const [p, ...r] = b.dataset.fl.split('|'); if (window.goFicha) window.goFicha(p, r.join('|')); }, true);
  function card(x) {
    const m = x.m, e = x.e, col = m.net < 0 ? '#ff5d78' : '#2ee6a0', sq = btStats(x.p, x.id);
    const al = m.days > ((DEMO(x.p).state.data || {}).alertDays || 7);
    let rc = ''; if (sq) { const lv = level(streakOf(e, sq).p); rc = chip('Racha ' + lv.t, lv.k); }
    return `<div class="fcard favc" data-k="${esc(x.key)}">
      <div class="fh"><div style="min-width:0"><div class="fn" title="${esc(e.name)}">${sidTxt(x.id)}</div><div class="fsub">${esc(e.name)}</div>
        <div style="margin-top:7px">${tag(PNAME(x.p), 'b')}${tag(esc(e.symbol || '—'))}${tag(dirOf(m), dirOf(m) === 'LARGO' ? 'g' : dirOf(m) === 'CORTO' ? 'r' : 'a')}</div></div>
        <div class="fr"><small>Hoy</small><b class="${cls(x.day)}">${usd(x.day)}</b><small style="margin-top:6px">Net</small><b class="${cls(m.net)}">${usd(m.net)}</b></div>${starHtml(x.p, x.id, x.prim.a.name)}</div>
      <div style="margin:12px 0 8px">${spark(eqOf(e.trades), col)}</div>
      <div class="fm4"><div><span>Win rate</span><b class="${m.wr >= .5 ? 'pos' : 'neg'}">${f(m.wr * 100, 0)}%</b></div><div><span>Ret/DD</span><b style="color:var(--gold)">${f(m.rdd, 2)}</b></div><div><span>Max DD</span><b class="neg">$${f(m.dd)}</b></div><div><span>Sin op.</span><b class="${al ? 'neg' : 'pos'}">${m.days > 9000 ? '—' : m.days + 'd'}</b></div></div>
      <div class="fchips">${libBtn(x, true)}${chip('🖥 ' + esc(x.prim.a.name), 'b')}${x.list.length > 1 ? chip('+' + (x.list.length - 1) + (x.list.length === 2 ? ' cuenta más' : ' cuentas más')) : ''}${chip(m.n + ' trades')}${rc}</div></div>`;
  }

  /* ---------- pantalla: ficha ---------- */
  function detail(x, st) {
    st = st || S;
    const m = x.m, e = x.e, pf = isFinite(m.pf) ? f(m.pf, 2) : '∞';
    const head = `<div class="hd"><div><div style="margin-bottom:12px"><button class="btn" id="fBack">${x.acc ? '← ' + esc(x.prim.a.name) : '← Favoritos'}</button></div><div class="title" title="${esc(e.name)}">${sidTxt(x.id)}</div>
      <div class="subrow">${tag(PNAME(x.p), 'b')}${tag(esc(e.symbol || '—'))}${tag(dirOf(m))}<span class="pill b">🖥 ${esc(x.prim.a.name)}${x.list.length > 1 ? ' · +' + (x.list.length - 1) + ' más' : ''}</span><span class="pill">${esc(e.name)}</span></div></div><div class="btns">${libBtn(x, true)}${starHtml(x.p, x.id, x.prim.a.name)}</div></div>
      <div class="dtabs">${(x.acc ? [['res', '📊 Stats'], ['mon', '📅 Mensual'], ['ops', '📋 Operaciones']] : [['res', '📊 Resumen'], ['cmp', '⚖ Comparar'], ['mon', '📅 Mensual'], ['ops', '📋 Operaciones']]).map(([k, l]) => `<div class="dt ${st.tab === k ? 'on' : ''}" data-ft="${k}">${l}</div>`).join('')}</div>`;
    if (st.tab === 'res') {
      const day = todayPnl(e.trades), sq = btStats(x.p, x.id);
      let rk = ''; if (sq) {
        const r = streakOf(e, sq), lv = level(r.p), lm = level(r.pm);
        rk = `<div class="box"><h4>🎯 Racha frente al backtest de SQX · ${esc(x.prim.a.name)}</h4><div class="fstreak"><div><div class="row2"><span>Trades seguidos en negativo</span><b style="color:${lv.c}">${r.cur} / ${sq.maxStreak} · ${lv.t}</b></div>${bar(r.p, lv.c)}</div>
          <div><div class="row2"><span>Meses seguidos en negativo</span><b style="color:${lm.c}">${r.curM} / ${sq.maxMonthStreak} · ${lm.t}</b></div>${bar(r.pm, lm.c)}</div></div>
          <div class="cards" style="grid-template-columns:repeat(4,1fr);margin:14px 0 0">${box('Racha actual', r.cur, r.cur ? 'neg' : 'pos')}${box('Máx. histórica', sq.maxStreak)}${box('Media hist.', f(sq.avgStreak, 1))}${box('% completado', Math.round(r.p) + '%', lv.k)}</div></div>`;
      } else rk = `<div class="box"><h4>🎯 Racha frente al backtest de SQX</h4><div class="hint">No hay backtest de esta estrategia en la Librería, así que no puedo calcular la racha.</div></div>`;
      return head + `<div class="cards" style="grid-template-columns:repeat(6,1fr)">${box('Net P&amp;L · ' + esc(x.prim.a.name), usd(m.net), cls(m.net), 'hero ' + cls(m.net))}${box('Hoy', usd(day, 2), cls(day))}${box('Max DD', '$' + f(m.dd), 'neg')}${box('Ret / DD', f(m.rdd, 2), 'gold')}${box('Win rate', f(m.wr * 100, 1) + '%', m.wr >= .5 ? 'pos' : 'neg')}${box('Prof. factor', pf)}</div>
        <div class="cards" style="grid-template-columns:repeat(6,1fr)">${box('Trades', f(m.n))}${box('Días sin op.', m.days > 9000 ? '—' : m.days, m.days > ((DEMO(x.p).state.data || {}).alertDays || 7) ? 'neg' : 'pos')}${box('SQN', f(m.sqn, 2))}${box('Largos', m.lc + ' · ' + sg(m.lp))}${box('Cortos', m.sc + ' · ' + sg(m.sp))}${box('Otras cuentas', x.list.length - 1, 'gold')}</div>
        <div class="grid2"><div class="box"><h4>Equity acumulada · ${esc(x.prim.a.name)}</h4><svg class="ch" id="fEq"></svg></div>
        <div class="box"><h4>🖥 Dónde corre <small style="font-weight:400;color:var(--dimmer)">(solo informativo, no suma)</small></h4>${x.acc ? `<button class="btn ${find(x.p, x.id) ? '' : 'p'}" id="fSee" style="width:100%;margin-bottom:10px">${find(x.p, x.id) ? '⭐ Ver en las ' + x.list.length + ' cuentas · Comparar' : '☆ Añadir a favoritos y ver en las ' + x.list.length + ' cuentas'}</button>` : ''}${x.list.slice().sort((a, b) => b.e.m.net - a.e.m.net).map(i => `<div class="fwhere ${i === x.prim ? 'base' : ''}"><div><b>${esc(i.a.name)}</b>${i === x.prim ? ' <span class="fchip a">⭐ escogida</span>' : ''}<small>${i.e.m.n} trades · WR ${f(i.e.m.wr * 100, 0)}%</small></div><span class="${cls(i.e.m.net)}">${usd(i.e.m.net)}</span></div>`).join('')}</div></div>${rk}`;
    }
    if (st.tab === 'cmp') {
      const n = x.list.length, avg = i => (i.e.m.n ? i.e.m.net / i.e.m.n : 0), mAvg = avg(x.prim), alertD = (DEMO(x.p).state.data || {}).alertDays || 7;
      const sorted = x.list.slice().sort((a, b) => (a === x.prim ? -1 : b === x.prim ? 1 : avg(b) - avg(a)));
      const cards = sorted.map(i => {
        const q = i.e.m, col = q.net < 0 ? '#ff5d78' : '#2ee6a0', d = q.wr * 100 - x.m.wr * 100, isP = i === x.prim; let fl = '';
        if (isP) fl += chip('⭐ Escogida', 'a');
        else {
          if (Math.abs(d) >= 8) fl += chip((d > 0 ? '▲ ' : '▼ ') + 'WR ' + (d > 0 ? '+' : '') + f(d, 0) + ' pts', d > 0 ? 'g' : 'r');
          if (q.days > alertD && x.m.days <= alertD) fl += chip('⚠ sin operar ' + q.days + 'd (la escogida sí)', 'r');
          if (x.m.days > alertD && q.days <= alertD) fl += chip('▲ esta sí opera (la escogida no)', 'g');
          if (mAvg > 0 && avg(i) < mAvg * .5) fl += chip('▼ media/trade baja', 'r'); else if (mAvg > 0 && avg(i) > mAvg * 1.5) fl += chip('▲ media/trade alta', 'g');
        }
        const sq = btStats(x.p, x.id); if (sq) { const lv = level(streakOf(i.e, sq).p); fl += chip('Racha ' + streakOf(i.e, sq).cur + '/' + sq.maxStreak + ' ' + lv.t, lv.k); }
        const first = i.e.trades[0] ? dm(i.e.trades[0][6]) : '—';
        return `<div class="fcard ${isP ? 'favc' : ''}" style="cursor:default"><div class="fh"><div style="min-width:0"><div class="fn" style="font-size:15px">${esc(i.a.name)}</div><div class="fsub">${q.n} trades · desde ${first}</div></div>
          <div class="fr"><small>Hoy</small><b class="${cls(todayPnl(i.e.trades))}">${usd(todayPnl(i.e.trades))}</b><small style="margin-top:6px">Net</small><b class="${cls(q.net)}">${usd(q.net)}</b></div></div>
          <div style="margin:12px 0 8px">${spark(eqOf(i.e.trades), col)}</div>
          <div class="fm4" style="grid-template-columns:repeat(3,1fr)"><div><span>Win rate</span><b class="${q.wr >= .5 ? 'pos' : 'neg'}">${f(q.wr * 100, 1)}%</b></div><div><span>Prof. factor</span><b>${isFinite(q.pf) ? f(q.pf, 2) : '∞'}</b></div><div><span>Ret/DD</span><b style="color:var(--gold)">${f(q.rdd, 2)}</b></div>
          <div><span>Media/trade</span><b class="${cls(avg(i))}">${usd(avg(i), 2)}</b></div><div><span>Max DD</span><b class="neg">$${f(q.dd)}</b></div><div><span>Sin op.</span><b class="${q.days > alertD ? 'neg' : 'pos'}">${q.days > 9000 ? '—' : q.days + 'd'}</b></div></div>
          <div class="fchips">${fl}${isP ? '' : `<button class="btn sm" data-base="${esc(i.a.name)}">⭐ Usar como base</button>`}</div></div>`;
      }).join('');
      return head + (n < 2 ? `<div class="bn warn">Este EA solo está en una cuenta: no hay con qué compararlo.</div>` : `<div class="lead">Cada cuenta frente a la escogida (<b>${esc(x.prim.a.name)}</b>): win rate, media por trade, actividad y racha. Los números de arriba (Net, curva…) son siempre los de la cuenta escogida.</div>`) + `<div class="fgrid">${cards}</div>`;
    }
    if (st.tab === 'mon') {
      const L = x.acc ? [x.prim] : x.list, all = [...new Set(L.flatMap(i => Object.keys(i.e.m.byMonth)))].sort(), years = [...new Set(all.map(k => k.slice(0, 4)))];
      const th = years.map(y => all.filter(k => k.startsWith(y)).map(k => `<th>${MESN[+k.slice(5) - 1]} ${y}</th>`).join('') + `<th class="ycol">${y}</th>`).join('');
      const rows = L.slice().sort((a, b) => (a === x.prim ? -1 : b === x.prim ? 1 : 0)).map(i => { let gt = 0;
        const c = years.map(y => { let yt = 0; const cells = all.filter(k => k.startsWith(y)).map(k => { const v = i.e.m.byMonth[k]; if (v == null) return '<td style="color:var(--dimmer)">—</td>'; yt += v; return `<td class="${cls(v)}">${sg(v)}</td>`; }).join(''); gt += yt; return cells + `<td class="${cls(yt)}" style="font-weight:700">${sg(yt)}</td>`; }).join('');
        return `<tr class="${i === x.prim ? 'base' : ''}"><td style="white-space:nowrap">${i === x.prim ? '⭐ ' : ''}${esc(i.a.name)}</td>${c}<td class="${cls(gt)}" style="font-weight:700">${sg(gt)}</td></tr>`; }).join('');
      return head + `<div class="box"><h4>📅 Rendimiento mensual · ${x.acc ? esc(x.prim.a.name) : 'cada cuenta donde corre'}</h4><div style="overflow-x:auto"><table class="mt"><tr><th>Cuenta</th>${th}<th class="tcol">Total</th></tr>${rows}</table></div></div>`;
    }
    /* operaciones de la cuenta escogida */
    const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const from = st.period === 1 ? dayStr(t0) : st.period === 2 ? dayStr(new Date(+t0 - 6 * 864e5)) : st.period === 3 ? dayStr(new Date(+t0 - 29 * 864e5)) : '0000-00-00';
    const fl = e.trades.filter(t => t[6].slice(0, 10) >= from), p = fl.map(t => t[8]), tot = p.reduce((s, v) => s + v, 0), w = p.filter(v => v > 0).length, LIM = 500;
    const sorted = fl.slice().sort((a, b) => (a[6] < b[6] ? 1 : -1)).slice(0, LIM);
    let rows = '', cur = '', dp = 0; const flush = () => { if (cur) rows += `<tr><td colspan="4" style="color:var(--dimmer)">Total ${dm(cur)}</td><td class="${cls(dp)}"><b>${sg(dp, 2)}</b></td></tr>`; };
    sorted.forEach(t => { const d = t[6].slice(0, 10); if (d !== cur) { flush(); cur = d; dp = 0; rows += `<tr><td colspan="5" style="color:var(--blue);background:rgba(24,180,255,.06);font-weight:700">📅 ${dm(d)}</td></tr>`; } dp += t[8]; rows += `<tr><td>${t[6].slice(11, 16)}</td><td class="${t[4] === 'BUY' ? 'pos' : 'neg'}">${t[4]}</td><td>${esc(t[3])}</td><td>${t[7]}</td><td class="${cls(t[8])}">${sg(t[8], 2)}</td></tr>`; });
    flush();
    return head + `<div class="dfilter"><span>Operaciones de <b>${esc(x.prim.a.name)}</b></span><span style="margin-left:auto"></span>${[[1, 'Hoy'], [2, '7 días'], [3, '30 días'], [0, 'Todo']].map(([k, l]) => `<button class="btn sm ${st.period === k ? 'p' : ''}" data-fp="${k}">${l}</button>`).join('')}</div>
      <div class="cards" style="grid-template-columns:repeat(4,1fr)">${box('P&amp;L del periodo', usd(tot, 2), cls(tot), 'hero ' + cls(tot))}${box('Trades', fl.length)}${box('Win rate', f(fl.length ? w / fl.length * 100 : 0, 1) + '%')}${box('Mejor / peor', p.length ? '+$' + f(Math.max(...p)) + ' / ' + (Math.min(...p) < 0 ? '-$' : '$') + f(Math.abs(Math.min(...p))) : '—')}</div>
      <div class="box"><h4>📋 Trades ${fl.length > LIM ? `<small style="font-weight:400;color:var(--dimmer)">(últimos ${LIM} de ${f(fl.length)})</small>` : ''}</h4><div style="max-height:560px;overflow:auto"><table class="mt"><tr><th>Hora</th><th>Tipo</th><th>Símbolo</th><th>Lotes</th><th>P&amp;L</th></tr>${rows || '<tr><td colspan="5" style="text-align:center;color:var(--dimmer)">Sin operaciones en este periodo</td></tr>'}</table></div></div>`;
  }
  function bindDetail(x, root, st, again, back) {
    const q = sel => root.querySelector(sel), qa = sel => [...root.querySelectorAll(sel)];
    q('#fBack').onclick = back;
    qa('[data-ft]').forEach(b => b.onclick = () => { st.tab = b.dataset.ft; st.period = 0; again(); });
    qa('[data-fp]').forEach(b => b.onclick = () => { st.period = +b.dataset.fp; again(); });
    qa('[data-base]').forEach(b => b.onclick = () => { const fv = find(x.p, x.id); if (fv) { fv.acc = b.dataset.base; save(x.p); } st.tab = 'res'; again(); if (window.toast) toast('⭐ Base cambiada a ' + b.dataset.base); });
    if (q('#fSee')) q('#fSee').onclick = () => openFav(x.p, x.id, x.prim.a.name);
    if (st.tab === 'res') lineChart(q('#fEq'), eqOf(x.e.trades), { dates: [null, ...x.e.trades.map(t => t[6])] });
  }
  // abre la ficha del EA en Favoritos (si aún no lo es, lo añade con esa cuenta como base)
  function openFav(p, id, acc) {
    if (!find(p, id)) { toggle(p, id, acc); for (const q of ['mt4', 'mt5', 'vps']) { const d = DEMO(q); if (d && d.repaint) d.repaint(); } }
    S.sel = p + '|' + id; S.tab = 'res'; S.period = 0; S.sec = 'ea'; S.pl = basePl(p); saveView();
    go('favs');
  }
  // ficha de un EA dentro de una cuenta (Demo Real / VPS): igual que la app móvil — Stats · Mensual · Operaciones
  const Z = { tab: 'res', period: 0 };
  function eaCtx(p, accName, id) {
    const list = inst(p, id), prim = list.find(i => i.a.name === accName); if (!prim) return null;
    return { p, id, list, prim, e: prim.e, m: prim.e.m, acc: true };
  }
  const ea = {
    reset: () => { Z.tab = 'res'; Z.period = 0; },
    html: (p, acc, id) => { const x = eaCtx(p, acc, id); return x ? detail(x, Z) : ''; },
    bind: (el, p, acc, id, again, back) => {
      const x = eaCtx(p, acc, id); if (!x) return; bindDetail(x, el, Z, again, back);
      if (S.bt.mt4 === undefined || S.bt.mt5 === undefined) Promise.all([loadBt('mt4'), loadBt('mt5')]).then(again);   // la racha necesita el backtest
    }
  };

  /* ---------- carga y navegación ---------- */
  async function refresh() { const b = $('#fRef'); if (b) b.textContent = 'Cargando…'; await ensure(true); paint(); }
  async function ensure(force) {
    const jobs = []; if (force) S.bt = {};
    for (const p of ['mt4', 'mt5', 'vps']) { const d = DEMO(p); if (d && (force || !d.state.loaded)) jobs.push(d.boot()); }
    jobs.push(load(), loadBt('mt4'), loadBt('mt5'));
    await Promise.all(jobs.map(j => Promise.resolve(j).catch(() => 0)));
  }
  async function enter() { if (!S.loaded) { const el = $('#favmain'); if (el) el.innerHTML = '<div class="empty"><h3>Favoritos</h3>Cargando…</div>'; } await ensure(true); paint(); }
  function boot() { load(); }

  // las estrellas funcionan en cualquier pantalla (Demo Real, Favoritos…)
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-fstar]'); if (!b) return;
    ev.stopPropagation(); ev.preventDefault();
    toggle(b.dataset.p, b.dataset.id, b.dataset.acc);
    for (const p of ['mt4', 'mt5', 'vps']) { const d = DEMO(p); if (d && d.repaint) d.repaint(); }
    if ($('#v-favs') && $('#v-favs').classList.contains('on')) paint();
  }, true);

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-pfstar]'); if (!b) return;
    ev.stopPropagation(); ev.preventDefault();
    const p = b.dataset.p, id = b.dataset.id; pfToggle(p, id);
    const on = pfHas(p, id);
    $$('[data-pfstar]').forEach(x => { if (x.dataset.p === p && x.dataset.id === id) { x.classList.toggle('on', on); x.textContent = on ? '★' : '☆'; x.title = on ? 'Quitar de favoritos' : 'Añadir a favoritos de portafolios'; } });
    if ($('#v-favs') && $('#v-favs').classList.contains('on')) paint();
  }, true);

  const norm = id => String(id).replace(/_/g, '.');
  // ids (normalizados) de los favoritos de una plataforma de la Librería: MT4 incluye los de Cuentas VPS
  const idsOf = pl => [...new Set(S.favs.filter(x => basePl(x.p) === pl).map(x => norm(x.id)))];
  /* interruptor global «Candidatos: Todos / Solo favoritos» (uno por plataforma, compartido por todos los generadores) */
  const FO = (() => { try { return JSON.parse(localStorage.getItem('fgxFavOnly') || '{}') || {}; } catch (e) { return {}; } })();
  const only = pl => !!FO[basePl(pl)], setOnly = (pl, v) => { FO[basePl(pl)] = !!v; try { localStorage.setItem('fgxFavOnly', JSON.stringify(FO)); } catch (e) { /* ok */ } };
  const EX = (() => { try { return JSON.parse(localStorage.getItem('fgxFavExcl') || '{}') || {}; } catch (e) { return {}; } })();
  const exSet = pl => new Set(EX[basePl(pl)] || []);
  const saveEx = () => { try { localStorage.setItem('fgxFavExcl', JSON.stringify(EX)); } catch (e) { /* ok */ } };
  const setEx = (pl, set) => { EX[basePl(pl)] = [...set]; saveEx(); };
  // favoritos que realmente entran en los generadores: todos, o solo los marcados si el interruptor está en «Solo favoritos»
  const FX = (() => { try { return JSON.parse(localStorage.getItem('fgxFavFacet') || '{}') || {}; } catch (e) { return {}; } })();
  const fSel = (pl, k) => { const a = (FX[basePl(pl)] || {})[k]; return a ? new Set(a) : null; };
  const fSet = (pl, k, set) => { const b = basePl(pl); FX[b] = FX[b] || {}; if (set) FX[b][k] = [...set]; else delete FX[b][k]; try { localStorage.setItem('fgxFavFacet', JSON.stringify(FX)); } catch (e) { /* ok */ } };
  const passF = (pl, x, skip) => ['dir', 'tf', 'asset'].every(k => { if (k === skip) return true; const s = fSel(pl, k); return !s || s.has(x[k]); });
  const useIds = pl => only(pl) ? idsOf(pl).filter(i => !exSet(pl).has(i)) : idsOf(pl);
  const finfo = (pl, id) => { const M = k => (window.portAPI && window.portAPI.meta ? window.portAPI.meta(pl, k) : null) || {}, m = M(id).asset ? M(id) : M(String(id).replace(/\./g, '_')), d = String(m.dir || '').toLowerCase(); return { asset: m.asset || 'Sin dato', tf: m.tf || 'Sin dato', dir: d === 'long' ? 'Largo' : d === 'short' ? 'Corto' : (d === 'longshort' || d === 'both') ? 'Long+Short' : 'Sin dato' }; };
  const panel = pl => {
    const ids = idsOf(pl); if (!only(pl) || !ids.length) return '';
    const ex = exSet(pl), I = ids.map(id => ({ id, ...finfo(pl, id) })), inc = I.filter(x => !ex.has(x.id)).length;
    const facet = (k, lab) => { const vals = [...new Set(I.map(x => x[k]))].sort(); if (vals.length < 2 && vals[0] !== 'Sin dato') return vals.length ? `<span style="margin-right:14px">${lab}: ${vals.map(v => chipF(k, v)).join('')}</span>` : ''; return `<span style="margin-right:14px">${lab}: ${vals.map(v => chipF(k, v)).join('')}</span>`; };
    const chipF = (k, v) => { const g = I.filter(x => x[k] === v), sel = fSel(pl, k), on = !sel || sel.has(v), vis = g.filter(x => passF(pl, x, k)), n = vis.filter(x => !ex.has(x.id)).length; return `<span class="fxchip ${on ? 'on' : ''}" data-fx="${esc(k)}" data-v="${esc(v)}" title="${n} incluidos con los otros filtros (${g.length} en total)">${esc(v)} (${vis.length})</span>`; };
    return `<div class="box favsel" id="favSel" style="margin:0 0 14px;border-color:rgba(76,195,255,.4)"><h4>🎯 Elegir entre mis favoritos · <span style="color:var(--blue,#4cc3ff)">${inc} de ${I.length} seleccionados</span></h4>
      <div style="line-height:2.1">${facet('dir', 'Dirección')}${facet('tf', 'Timeframe')}${facet('asset', 'Activo')}</div>
      <div class="hint" style="margin:6px 0">Los botones marcan o quitan grupos enteros; puedes cambiar cualquier EA suelto abajo.</div>
      <div style="max-height:220px;overflow:auto"><table class="mt" style="text-align:left"><tr><th></th><th style="text-align:left">EA</th><th style="text-align:left">Activo</th><th style="text-align:left">TF</th><th style="text-align:left">Dirección</th></tr>${I.map(x => `<tr style="${ex.has(x.id) ? 'opacity:.45' : ''}"><td><input type="checkbox" data-fe="${esc(x.id)}" ${ex.has(x.id) ? '' : 'checked'}></td><td style="font-family:var(--mono)"><b>${esc(x.id)}</b></td><td>${esc(x.asset)}</td><td>${esc(x.tf)}</td><td>${esc(x.dir)}</td></tr>`).join('')}</table></div>
      <div style="margin-top:8px;display:flex;gap:8px"><button class="btn sm" data-fa="all">Marcar todos</button><button class="btn sm" data-fa="none">Ninguno</button><button class="btn sm" data-fa="inv">Invertir</button></div>
      ${inc < 2 ? '<div class="hint neg" style="margin-top:8px"><b>Con menos de 2 favoritos no se puede armar un portafolio.</b></div>' : ''}</div>`;
  };
  const bindPanel = (pl, cb) => {
    const ids = idsOf(pl), I = ids.map(id => ({ id, ...finfo(pl, id) }));
    document.querySelectorAll('#favSel [data-fe]').forEach(c => c.onchange = () => { const ex = exSet(pl); if (c.checked) ex.delete(c.dataset.fe); else ex.add(c.dataset.fe); setEx(pl, ex); cb(); });
    document.querySelectorAll('#favSel [data-fx]').forEach(c => c.onclick = () => { const k = c.dataset.fx, v = c.dataset.v, all = [...new Set(I.map(x => x[k]))]; let sel = fSel(pl, k) || new Set(all); if (sel.has(v)) sel.delete(v); else sel.add(v); fSet(pl, k, sel.size === all.length ? null : sel); const ex = new Set(); I.forEach(x => { if (!passF(pl, x)) ex.add(x.id); }); setEx(pl, ex); cb(); });
    document.querySelectorAll('#favSel [data-fa]').forEach(b => b.onclick = () => { const ex = exSet(pl), a = b.dataset.fa; if (a === 'all') { ex.clear(); ['dir', 'tf', 'asset'].forEach(k => fSet(pl, k, null)); } else if (a === 'none') ids.forEach(i => ex.add(i)); else ids.forEach(i => { if (ex.has(i)) ex.delete(i); else ex.add(i); }); setEx(pl, ex); cb(); });
  };
  const foChip = pl => `<span>Candidatos: <span class="seg" data-favonly style="margin:0"><div data-fo="0" class="${only(pl) ? '' : 'on'}">Todos con datos</div><div data-fo="1" class="${only(pl) ? 'on' : ''}">⭐ Solo favoritos (${only(pl) && useIds(pl).length < idsOf(pl).length ? useIds(pl).length + ' de ' + idsOf(pl).length : idsOf(pl).length})</div></span></span>`;
  const bindChip = (pl, cb) => document.querySelectorAll('[data-favonly] div').forEach(d => d.onclick = () => { setOnly(pl, d.dataset.fo === '1'); cb(); });
  window.favs = { boot, enter, starHtml, pfStar, ea, idsOf, only, setOnly, chip: foChip, bindChip, useIds, panel, bindPanel, isFav: (p, id) => !!find(p, id) };
})();
