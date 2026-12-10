// public/app.js — FGX Strategy Library v0.3.3 (Librería MT4 + Librería MT5)
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = (n, d = 0) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
const money = n => (n < 0 ? '-$' : '$') + f(Math.abs(n));
// Fechas: SIEMPRE DD/MM/AAAA (con hora: DD/MM/AAAA HH:MM). Internamente se guardan como AAAA-MM-DD.
const dm = s => (s && /^\d{4}-\d{2}-\d{2}/.test(String(s)) ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4) : (s || ''));
const dmt = s => (s && /^\d{4}-\d{2}-\d{2}/.test(String(s)) ? dm(s) + (String(s).length >= 16 ? ' ' + String(s).slice(11, 16) : '') : (s || ''));
const mlab = k => MES[+String(k).slice(5, 7) - 1] + ' ' + String(k).slice(0, 4);            // 'Ago 2025'
const mnum = k => String(k).slice(5, 7) + '/' + String(k).slice(0, 4);                       // '08/2025'
// Campo de fecha de texto DD/MM/AAAA (no depende del idioma del navegador)
const dateInp = (id, iso, extra = '') => `<input type="text" inputmode="numeric" maxlength="10" placeholder="DD/MM/AAAA" class="in dti" id="${id}" value="${dm(iso)}" ${extra} style="width:112px;text-align:center;padding:5px 8px">`;
const readD = v => { const m = String(v || '').trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/); if (!m) return null; const d = +m[1], mo = +m[2], y = +m[3]; const t = new Date(y, mo - 1, d); if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d) return null; return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0'); };
document.addEventListener('input', e => { const t = e.target; if (!t.classList || !t.classList.contains('dti')) return; let v = t.value.replace(/[^\d]/g, '').slice(0, 8); if (v.length > 4) v = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4); else if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); t.value = v; });
const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIR = { long: ['🟢', 'Solo Largos'], short: ['🔴', 'Solo Cortos'], longshort: ['🟡', 'Largos + Cortos'] };
const SIN = 'Sin clasificar';

let cfg = { sqxDir: '', sqxExists: false, legacyCount: 0, mt5: { sqxDir: '', sqxExists: false } };
let P = 'mt4';                                             // plataforma activa: 'mt4' | 'mt5'
const A = () => (P === 'mt5' ? '/api/mt5' : '/api');       // MT5 usa sus propias carpetas en el servidor
const pc = () => (P === 'mt5' ? cfg.mt5 : cfg);            // configuración de la plataforma activa
const PN = () => (P === 'mt5' ? 'MT5' : 'MT4');
const SFX = () => (P === 'mt5' ? '5' : '');
const SQXNAME = () => (P === 'mt5' ? 'CSV SQX HISTORICOS MT5' : 'CSV SQX HISTORICOS');
const picked = new Set();
let imgV = Date.now(), list = [], bad = [], sel = null, selDate = null, ficha = null, libError = null;
let open = new Set(), seen = new Set();
function loadSets() {
  try { open = new Set(JSON.parse(localStorage.getItem('fgxOpen' + SFX()) || 'null') || []); seen = new Set(JSON.parse(localStorage.getItem('fgxSeen' + SFX()) || '[]')); } catch (e) { open = new Set(); seen = new Set(); }
}
loadSets();

async function api(url, opt) {
  const r = await fetch(url, opt); let d = null;
  try { d = await r.json(); } catch (e) { /* sin cuerpo */ }
  if (!r.ok) { const e = new Error((d && d.error) || 'Error ' + r.status); e.code = d && d.code; e.status = r.status; throw e; }
  return d;
}

/* ---------- navegación ---------- */
function go(v) {
  const view = v === 'lib5' ? 'lib' : v;
  $$('.tab').forEach(t => t.classList.toggle('on', t.dataset.v === v)); $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + view));
  if (v === 'lib' || v === 'lib5') setPlat(v === 'lib5' ? 'mt5' : 'mt4');
  if (v === 'demo4' && window.demo4) window.demo4.enter();
  if (v === 'demo5' && window.demo5) window.demo5.enter();
  if (v === 'vps' && window.demoV) window.demoV.enter();
  if (v === 'cmp4' && window.cmp4) window.cmp4.enter();
  if (v === 'cmp5' && window.cmp5) window.cmp5.enter();
  if (v === 'favs' && window.favs) window.favs.enter();
  if (v === 'port' && window.port) window.port.enter();
  if (v === 'pcmp' && window.pcmp) window.pcmp.enter();
  if (v === 'fond' && window.fond) window.fond.enter();
  if (v === 'dw' && window.dw) window.dw.enter();
  if (v === 'mc' && window.mcarlo) window.mcarlo.enter();
  if (v === 'seg' && window.seg) window.seg.enter();
  if (v === 'arbol' && window.arbol) window.arbol.enter();
  if (v === 'cop' && window.cop) window.cop.enter();
  if (v === 'notes' && window.notes) window.notes.enter();
  if (v === 'rach4' && window.rachas4) window.rachas4.enter();
  if (v === 'rach5' && window.rachas5) window.rachas5.enter();
}
// desde la comparativa: abrir la ficha de la estrategia en la Librería de esa plataforma
let pendingSel = null;
window.goFicha = (p, num) => { if ((p === 'mt5' ? 'mt5' : 'mt4') === P) { go(p === 'mt5' ? 'lib5' : 'lib'); select(num); } else { pendingSel = num; go(p === 'mt5' ? 'lib5' : 'lib'); } };
function setPlat(p) {
  if (p === P) return;
  P = p; picked.clear(); sel = null; selDate = null; ficha = null; list = []; bad = []; libError = null; loadSets(); $('#q').value = '';
  $('#legend').textContent = 'Librería ' + PN() + ' · ordenado por Ret/DD';
  renderAll(); paintSync(); loadLibrary();
}
$$('.tab[data-v]').forEach(t => t.onclick = () => go(t.dataset.v));
$$('.tile[data-go]').forEach(t => t.onclick = () => go(t.dataset.go));

/* ---------- gráfico (el mismo del diseño) ---------- */
function nice(x) { const e = Math.pow(10, Math.floor(Math.log10(x))), n = x / e; return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * e; }
/* ---------- cursor sobre las curvas de equity: línea, punto, ganancia y fecha ---------- */
const MESC = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fdate = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${+m[3]} ${MESC[+m[2] - 1]} ${m[1]}` : ''; };
const fdate2 = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
/* o: {W,H,L,R,Tp,Bt, n, X(i), Y(i), gain(i) -> ganancia acumulada, bal(i) opcional, dates[i] opcional, approx, unit:'trade'|'punto'} */
function eqHover(el, o) {
  if (!el || o.n < 2) return;
  const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'g'); g.setAttribute('pointer-events', 'none'); g.style.display = 'none'; el.appendChild(g);
  const ov = document.createElementNS(NS, 'rect'); ov.setAttribute('x', o.L); ov.setAttribute('y', o.Tp); ov.setAttribute('width', o.W - o.L - o.R); ov.setAttribute('height', o.H - o.Tp - o.Bt); ov.setAttribute('fill', 'transparent'); ov.style.cursor = 'crosshair'; el.appendChild(ov);
  const sg = o.fmt || (v => (v >= 0 ? '+' : '−') + '$' + f(Math.abs(v), 0));
  const show = ev => {
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const px = (ev.clientX - r.left) / r.width * o.W; let i = Math.round((px - o.L) / (o.W - o.L - o.R) * (o.n - 1)); i = Math.max(0, Math.min(o.n - 1, i));
    if (o.series) return showMulti(i);
    const x = o.X(i), y = o.Y(i), gain = o.gain(i), d = o.dates && o.dates[i], isD = !!fdate(d);
    let step = i ? gain - o.gain(i - 1) : 0, day = null;
    if (isD && i) { const k = d.slice(0, 10); let a = i; while (a > 0 && (o.dates[a - 1] || '').slice(0, 10) === k) a--; let b = i; while (b < o.n - 1 && (o.dates[b + 1] || '').slice(0, 10) === k) b++; day = o.gain(b) - o.gain(a - 1); }
    const lines = [['GANANCIA ACUMULADA', null], [sg(gain), gain >= 0 ? '#2ee6a0' : '#ff5d78']];
    const t3 = i === 0 ? 'Inicio' : isD ? '📅 ' + fdate(d) : o.approx ? '📅 ' + o.approx(i) : (o.unit || 'Operación') + ' nº ' + i;
    lines.push([t3, '#e6ecff']);
    if (i && isD) lines.push([`Ese día ${sg(day)} · trade ${sg(step)}`, '#8b95b5']); else if (i) lines.push([`Esa operación ${sg(step)}`, '#8b95b5']);
    if (o.bal) lines.push(['Balance $' + f(o.bal(i), 0), '#8b95b5']);
    const wbox = 214, hbox = 20 + lines.length * 19 + 14, left = x > o.W * .55, bx = left ? x - wbox - 14 : x + 14, by = Math.max(o.Tp + 2, Math.min(o.H - o.Bt - hbox - 2, y - hbox / 2));
    let h = `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${o.Tp}" y2="${o.H - o.Bt}" stroke="#e6b84a" stroke-dasharray="4 4" stroke-width="1.3"/><line x1="${o.L}" x2="${o.W - o.R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e6b84a" stroke-opacity=".3" stroke-dasharray="2 5"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#e6b84a" fill-opacity=".2"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#e6b84a" stroke="#0b0f1c" stroke-width="2"/>`;
    h += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${wbox}" height="${hbox}" rx="9" fill="#0b0f1c" fill-opacity=".96" stroke="#e6b84a" stroke-opacity=".7"/>`;
    lines.forEach((l, k) => { h += `<text x="${(bx + 13).toFixed(1)}" y="${(by + 22 + k * 19 + (k === 1 ? 6 : k > 1 ? 11 : 0)).toFixed(1)}" fill="${l[1] || '#8b95b5'}" font-size="${k === 1 ? 20 : k === 0 ? 10 : 11.5}" font-weight="${k === 1 ? 800 : 500}" font-family="${k === 1 ? 'IBM Plex Mono,monospace' : 'inherit'}">${l[0]}</text>`; });
    g.innerHTML = h; g.style.display = '';
  };
  const showMulti = i => {
    const x = o.X(i), d = o.dates && o.dates[i], ss = o.series.filter(q => q.v[i] !== undefined && q.v[i] !== null);
    const head = i === 0 ? 'Inicio' : fdate(d) ? '📅 ' + fdate(d) : (o.unit || 'Punto') + ' nº ' + i;
    const hbox = 28 + ss.length * 19 + 6, wbox = 224, left = x > o.W * .55, bx = left ? x - wbox - 14 : x + 14, by = o.Tp + 6;
    let h = `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${o.Tp}" y2="${o.H - o.Bt}" stroke="#e6b84a" stroke-dasharray="4 4" stroke-width="1.3"/>`;
    ss.forEach(q => { const y = o.Yv(q.v[i]); h += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="${q.c}" fill-opacity=".2"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${q.c}" stroke="#0b0f1c" stroke-width="2"/>`; });
    h += `<rect x="${bx.toFixed(1)}" y="${by}" width="${wbox}" height="${hbox}" rx="9" fill="#0b0f1c" fill-opacity=".96" stroke="#e6b84a" stroke-opacity=".7"/><text x="${(bx + 13).toFixed(1)}" y="${by + 19}" fill="#e6ecff" font-size="12" font-weight="700">${head}</text>`;
    ss.forEach((q, k) => { const v = q.v[i] - (o.base || 0); h += `<circle cx="${(bx + 17).toFixed(1)}" cy="${by + 34 + k * 19}" r="4" fill="${q.c}"/><text x="${(bx + 28).toFixed(1)}" y="${by + 38 + k * 19}" fill="#8b95b5" font-size="11">${String(q.n).replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 17)}</text><text x="${(bx + wbox - 12).toFixed(1)}" y="${by + 38 + k * 19}" fill="${v >= 0 ? '#2ee6a0' : '#ff5d78'}" font-size="12.5" font-weight="700" text-anchor="end" font-family="IBM Plex Mono,monospace">${sg(v)}</text>`; });
    g.innerHTML = h; g.style.display = '';
  };
  ov.addEventListener('mousemove', show); ov.addEventListener('mouseleave', () => { g.style.display = 'none'; });
  ov.addEventListener('touchmove', e => { if (e.touches[0]) show(e.touches[0]); }, { passive: true });
}
/* las curvas que se dibujan como texto SVG declaran data-hv="clave" y se enganchan solas */
window.__hv = window.__hv || {}; let hvN = 0;
window.hvReg = o => { const k = 'h' + (++hvN); window.__hv[k] = o; if (hvN > 400) delete window.__hv['h' + (hvN - 400)]; return ` data-hv="${k}"`; };
const hvScan = () => document.querySelectorAll('svg[data-hv]:not([data-hvd])').forEach(sv => { sv.setAttribute('data-hvd', '1'); const o = window.__hv[sv.dataset.hv]; if (o) eqHover(sv, o); });
new MutationObserver(hvScan).observe(document.body, { childList: true, subtree: true });
window.eqHover = eqHover; window.fdate = fdate; window.fdate2 = fdate2;
function lineChart(el, vals, opt) {
  if (!el || vals.length < 2) return;
  const W = 760, H = 270, L = 64, R = 14, Tp = 12, Bt = 12; let mn = Math.min(...vals), mx = Math.max(...vals); if (mn === mx) { mn -= 1; mx += 1; }
  const st = nice((mx - mn) / 5), lo = Math.floor(mn / st) * st, hi = Math.ceil(mx / st) * st;
  const X = i => L + i / (vals.length - 1) * (W - L - R), Y = v => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - Bt); let g = '';
  for (let v = lo; v <= hi + st * 1e-6; v += st) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(120,170,230,.10)"/><text x="${L - 9}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" fill="#6c7d95" font-size="11" font-family="IBM Plex Mono,monospace">$${f(v)}</text>`;
  const pts = vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.innerHTML = `<defs><linearGradient id="gq" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#18b4ff" stop-opacity=".34"/><stop offset="1" stop-color="#18b4ff" stop-opacity="0"/></linearGradient></defs>${g}<polygon points="${X(0).toFixed(1)},${H - Bt} ${pts} ${X(vals.length - 1).toFixed(1)},${H - Bt}" fill="url(#gq)"/><polyline points="${pts}" fill="none" stroke="#18b4ff" stroke-width="2.2" stroke-linejoin="round" style="filter:drop-shadow(0 0 5px #18b4ffaa)"/>`;
  opt = opt || {}; let approx = null;
  if (opt.from && opt.to && !opt.dates) { const a = Date.parse(String(opt.from).slice(0, 10)), b = Date.parse(String(opt.to).slice(0, 10)); if (a && b) approx = i => { const d = new Date(a + (b - a) * i / (vals.length - 1)); return '≈ ' + MESC[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' (aprox.)'; }; }
  eqHover(el, { W, H, L, R, Tp, Bt, n: vals.length, X, Y: i => Y(vals[i]), gain: i => vals[i] - vals[0], bal: opt.bal ? i => vals[i] : null, dates: opt.dates, approx, unit: opt.unit });
}

/* ---------- configuración y estado ---------- */
async function loadConfig() { cfg = await api('/api/config'); cfg.mt5 = cfg.mt5 || { sqxDir: '', sqxExists: false }; paintSync(); }
function paintLegacy() {
  const b = $('#legb'); if (!b) return;
  if (P === 'mt4' && cfg.sqxExists && cfg.restoreNeeded) { b.innerHTML = `<div class="bn err" style="margin:0 14px 12px;font-size:12px"><b>Hay archivos organizados dentro de tu carpeta de SQX.</b> Otras apps pueden dejar de encontrar sus CSV.<br><button class="btn p" id="rsl" style="margin-top:8px;width:100%">Restaurar la carpeta</button></div>`; $('#rsl').onclick = openRestore; return; }
  if (P === 'mt4' && cfg.sqxExists && cfg.legacyCount) { b.innerHTML = `<div class="bn warn" style="margin:0 14px 12px;font-size:12px">Tienes <b>${cfg.legacyCount}</b> estrategia(s) de la app anterior con sus capturas.<br><button class="btn p" id="mgb" style="margin-top:8px;width:100%">Importarlas a la Librería</button></div>`; $('#mgb').onclick = openLegacy; }
  else b.innerHTML = '';
}
function paintSync() {
  paintLegacy();
  const s = $('#sync'), t = $('#syncT');
  const c = pc();
  if (!c.sqxDir) { s.className = 'sync warn'; t.textContent = PN() + ' · sin configurar'; s.title = 'Elige la carpeta de la Librería ' + PN(); return; }
  const name = c.sqxDir.replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  s.className = 'sync' + (c.sqxExists ? '' : ' bad'); t.textContent = c.sqxExists ? PN() + ' · ' + name : PN() + ' · carpeta no disponible'; s.title = c.sqxDir;
}
$('#sync').onclick = $('#gear').onclick = () => openConfig();




/* ---------- clasificar varias de golpe ---------- */
function paintSel() {
  const b = $('#selbar'); if (!b) return;
  if (!picked.size) { b.innerHTML = ''; return; }
  b.innerHTML = `<div class="bn ok"><b>${picked.size}</b> seleccionada(s)<button class="btn p" id="bkB">Clasificar…</button><button class="btn" id="bkX">Quitar</button></div>`;
  $('#bkB').onclick = formBulk; $('#bkX').onclick = () => { picked.clear(); renderTree(); paintSel(); };
}
function formBulk() {
  const nums = [...picked], items = nums.map(n => list.find(s => s.num === n)).filter(Boolean);
  const assets = [...new Set(items.map(s => s.asset || s.assetSuggestion).filter(Boolean))], tfs = [...new Set(items.map(s => s.timeframe).filter(Boolean))], bls = [...new Set(items.map(s => s.bl).filter(Boolean))];
  modal(`<h3>Clasificar ${nums.length} estrategias</h3><div class="ms">Todas irán al mismo sitio del árbol. Se crean las carpetas que falten.</div>
  <div class="chips">${nums.map(n => `<span>${esc(n)}</span>`).join('')}</div>
  ${locRows({ asset: assets.length === 1 ? assets[0] : '', timeframe: tfs.length === 1 ? tfs[0] : '', direction: 'auto', bl: bls.length === 1 ? bls[0] : '' })}
  <div class="bn ok">Tu carpeta de SQX no se toca: se trabaja con copias dentro de la Librería FGX.</div>
  <div class="err" id="er"></div><div class="acts"><button class="btn" id="cn">Cancelar</button><button class="btn p" id="sv">Clasificar ${nums.length}</button></div>`);
  $('#fd').insertAdjacentHTML('afterbegin', '<option value="auto" selected>Según el CSV de cada una</option>'); $('#fd').value = 'auto';
  $('#cn').onclick = closeModal;
  $('#sv').onclick = async () => {
    $('#sv').disabled = true; $('#sv').textContent = 'Clasificando…';
    try {
      const r = await api(A() + '/library/bulk-classify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nums, asset: $('#fa').value, timeframe: $('#ft').value, direction: $('#fd').value, bl: $('#fb').value }) });
      const bad = r.filter(x => !x.ok), ok = r.length - bad.length;
      r.filter(x => x.ok).forEach(x => picked.delete(x.num));
      closeModal(); await loadLibrary();
      if (bad.length) { modal(`<h3>${ok} clasificadas · ${bad.length} con problema</h3><div class="bn err">${bad.map(x => `<b>${esc(x.num)}</b>: ${esc(x.error)}`).join('<br>')}</div><div class="ms">Las que fallaron siguen seleccionadas.</div><div class="acts"><button class="btn p" id="cn">Entendido</button></div>`); $('#cn').onclick = closeModal; }
      else toast(`✔ ${ok} estrategias clasificadas.`);
    } catch (e) { $('#er').textContent = e.message; $('#sv').disabled = false; $('#sv').textContent = `Clasificar ${nums.length}`; }
  };
}

/* ---------- avisos breves ---------- */
let toastT = null;
function toast(msg) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  try { if (window.sfx) { const m = String(msg); if (m.startsWith('⚠')) sfx.play('err'); else if (m.startsWith('✔')) sfx.play(/copia|como «|nuevo/i.test(m) ? 'save' : /Nombre actualizado/.test(m) ? 'tick' : 'ok'); } } catch (e) {}
  t.textContent = msg; t.classList.remove('act'); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 6500);
}
function toastBtn(msg, label, fn) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span><button class="btn p sm" id="toastB">${esc(label)}</button>`; t.classList.add('on', 'act');
  const hide = () => { t.classList.remove('on', 'act'); };
  $('#toastB').onclick = () => { hide(); fn(); };
  clearTimeout(toastT); toastT = setTimeout(hide, 20000);
}
function shareToast(r) {
  const s = (r && r.shared) || {};
  if (s.shared) toast(s.unchanged ? `✔ Guardada. ${s.file} ya estaba al día en tu carpeta de SQX.` : `✔ Guardada en la Librería. Copia para tu app móvil: ${s.file}`);
  else if (s.reason === 'mas-reciente') toast(`Guardada en la Librería. ${s.file}, en tu carpeta de SQX, ya tiene datos más recientes: no se ha tocado.`);
  else if (s.reason === 'error') toast('Guardada en la Librería, pero no pude escribir en tu carpeta de SQX: ' + s.error);
  else toast('✔ Guardada en la Librería.');
}


/* ---------- apuntar un EA en Seguimiento (filas automáticas desde el CSV) ---------- */
const segGoRow = (id, row) => { if (window.seg && window.seg.goTo) window.seg.goTo(id, row); go('seg'); };
const segPost = (u, b) => api(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
async function segAuto(num, date, manual) {
  let p;
  try { p = await segPost('/api/seguimiento/plan', { plat: P, num, date }); }
  catch (e) { if (manual) toast('Seguimiento: ' + e.message); return; }
  if (!p.configured) { if (manual) toast('Elige la carpeta de Seguimiento en ⚙ Configuración para poder apuntar los sistemas.'); return; }
  if (p.noData) { if (manual) toast('Abre una vez la pestaña Seguimiento para que cree sus datos y vuelve a intentarlo.'); return; }
  const apply = async body => {
    try {
      const r = await segPost('/api/seguimiento/apply', Object.assign({ plat: P, num: p.num, date: p.date }, body)); closeModal();
      if (r.skipped) return;
      toastBtn(r.updated ? `✔ Actualizadas las celdas automáticas en Seguimiento · «${r.sheet}».` : `✔ Apuntado en Seguimiento · ${r.group} › «${r.sheet}»${r.created ? ' (hoja nueva)' : ''}.`, 'Ir a la fila →', () => segGoRow(r.sheetId, r.row));
    } catch (e) { const er = $('#sgEr'); if (er) er.textContent = e.message; else toast('Seguimiento: ' + e.message); }
  };
  const head = `EA <b>${esc(p.num.replace(/_/g, '.'))}</b>${p.folder ? ` · carpeta <b>${esc(p.folder)}</b>` : ''}`;
  const dest = () => { if (p.mapped) return apply({ mode: 'new', sheetId: p.mapped.id }); folderDlg(); };
  const folderDlg = () => {
    const opts = p.sheets.map(h => `<option value="${esc(h.id)}">${esc(h.group)} › ${esc(h.name)}</option>`).join('');
    modal(`<h3>📋 Apuntar en Seguimiento</h3><div class="ms">${head}<br>${p.folder ? 'Esta carpeta todavía no está enlazada a ninguna hoja.' : 'Este EA no está en una carpeta clasificada; elige dónde apuntarlo.'}</div>
    <div class="row sgo on" data-m="new"><label style="cursor:pointer"><input type="radio" name="sgm" value="new" checked> <b>Crear hoja nueva</b></label>
      <div style="margin-top:10px"><label class="fl">Grupo</label><input class="in" id="sgG" list="sgGl" value="${esc(p.suggest.group)}"><datalist id="sgGl">${p.groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
      <div style="margin-top:10px"><label class="fl">Hoja</label><input class="in" id="sgS" value="${esc(p.suggest.sheet)}"></div></div>
    <div class="row sgo" data-m="use"><label style="cursor:pointer"><input type="radio" name="sgm" value="use"> <b>Usar una hoja que ya tengo</b></label>
      <div style="margin-top:10px"><select class="in" id="sgU">${opts}</select></div></div>
    <div class="row sgo" data-m="skip"><label style="cursor:pointer"><input type="radio" name="sgm" value="skip"> <b>No apuntar este EA</b></label></div>
    ${p.key ? '<div class="hint"><label style="cursor:pointer"><input type="checkbox" id="sgR" checked> Recordar: los próximos EAs de esta carpeta irán a esa hoja</label></div>' : ''}
    <div class="err" id="sgEr"></div><div class="acts"><button class="btn" id="sgNo">Cancelar</button><button class="btn p" id="sgOk">Apuntar</button></div>`);
    const m = () => (document.querySelector('input[name=sgm]:checked') || {}).value;
    document.querySelectorAll('.sgo').forEach(d => { d.style.cssText = 'border:1px solid var(--line);border-radius:10px;padding:12px 14px'; });
    const paint = () => document.querySelectorAll('.sgo').forEach(d => { d.style.borderColor = d.dataset.m === m() ? 'rgba(24,150,255,.7)' : ''; d.style.background = d.dataset.m === m() ? 'rgba(24,150,255,.08)' : ''; });
    document.querySelectorAll('input[name=sgm]').forEach(i => i.onchange = paint); paint();
    $('#sgNo').onclick = closeModal;
    $('#sgOk').onclick = () => {
      const rem = !!($('#sgR') && $('#sgR').checked);
      if (m() === 'skip') return closeModal();
      if (m() === 'use') return apply({ mode: 'new', sheetId: $('#sgU').value, remember: rem });
      const name = $('#sgS').value.trim(); if (!name) { $('#sgEr').textContent = 'Escribe el nombre de la hoja.'; return; }
      apply({ mode: 'new', newSheet: { group: $('#sgG').value.trim(), name }, remember: rem });
    };
  };
  const dupDlg = () => {
    const d0 = p.dups.findIndex(x => x.inMapped), pre = d0 >= 0 ? 'same' : 'other', sel = Math.max(d0, 0), m = p.metrics;
    const rows = p.dups.map((d, i) => `<tr><td>${i === sel ? '' : ''}Fila actual · ${esc(d.group)} › ${esc(d.sheetName)}</td><td>${esc(d.vals['Avg.Trade Mes'])}</td><td>${esc(d.vals['Ret/DD Original'])}</td><td>${esc(d.vals['SQN'])}</td></tr>`).join('');
    modal(`<h3>⚠ Ya existe el EA ${esc(p.num.replace(/_/g, '.'))}</h3><div class="ms">Hay ${p.dups.length === 1 ? 'una fila' : p.dups.length + ' filas'} con ese número en Seguimiento. No se toca nada hasta que elijas.</div>
    <div style="overflow-x:auto"><table class="mt" style="margin-bottom:14px"><tr><th></th><th>Avg.Trade Mes</th><th>Ret/DD</th><th>SQN</th></tr>${rows}<tr><td><b>EA nuevo</b> · ${esc(p.folder || '')}</td><td>${esc(m.avgTradeMes)}</td><td>${esc(m.retDD)}</td><td>${esc(m.sqn)}</td></tr></table></div>
    <div class="row sgo" data-m="same"><label style="cursor:pointer"><input type="radio" name="sgd" value="same" ${pre === 'same' ? 'checked' : ''}> <b>Es el mismo EA</b></label><div class="hint" style="margin-top:4px">Actualizo solo las celdas automáticas. Tus celdas no se tocan.</div>${p.dups.length > 1 ? `<select class="in" id="sgDs" style="margin-top:8px">${p.dups.map((d, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(d.group)} › ${esc(d.sheetName)}</option>`).join('')}</select>` : ''}</div>
    <div class="row sgo" data-m="other"><label style="cursor:pointer"><input type="radio" name="sgd" value="other" ${pre === 'other' ? 'checked' : ''}> <b>Es otro EA con el mismo número</b></label><div class="hint" style="margin-top:4px">Creo una fila nueva. La antigua se queda como está.</div></div>
    <div class="row sgo" data-m="skip"><label style="cursor:pointer"><input type="radio" name="sgd" value="skip"> <b>Cancelar</b></label></div>
    <div class="hint">Antes de cualquier cambio se guarda una copia en la carpeta «copias» de Seguimiento.</div>
    <div class="err" id="sgEr"></div><div class="acts"><button class="btn" id="sgNo">Cancelar</button><button class="btn p" id="sgOk">Continuar</button></div>`);
    const m2 = () => (document.querySelector('input[name=sgd]:checked') || {}).value;
    document.querySelectorAll('.sgo').forEach(d => { d.style.cssText = 'border:1px solid var(--line);border-radius:10px;padding:12px 14px'; });
    const paint = () => document.querySelectorAll('.sgo').forEach(d => { d.style.borderColor = d.dataset.m === m2() ? 'rgba(24,150,255,.7)' : ''; d.style.background = d.dataset.m === m2() ? 'rgba(24,150,255,.08)' : ''; });
    document.querySelectorAll('input[name=sgd]').forEach(i => i.onchange = paint); paint();
    $('#sgNo').onclick = closeModal;
    $('#sgOk').onclick = () => {
      if (m2() === 'skip') return closeModal();
      if (m2() === 'other') return dest();
      const d = p.dups[$('#sgDs') ? +$('#sgDs').value : sel]; apply({ mode: 'update', dupSheetId: d.sheetId, dupRow: d.row });
    };
  };
  if (p.dups.length) dupDlg(); else dest();
}

/* ---------- diagnóstico ---------- */
function diagHtml(d) {
  const ex = Object.entries(d.exts).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, n]) => `${esc(k)} ×${n}`).join(' · ');
  let h = `<div class="bn ${d.validCount && !d.errorCount ? 'ok' : 'warn'}"><b>Esto es lo que veo en la carpeta</b><br>${esc(d.root)}<br>${f(d.totalFiles)} archivos (${ex || 'ninguno'}) · ${f(d.csvCount)} CSV · <b>${f(d.validCount)}</b> con nombre válido (tipo 2.10.549.csv o 0.680417.csv)</div>`;
  if (!d.totalFiles) h += `<div class="bn warn">La carpeta está vacía. Si en el Explorador ves archivos, Drive aún no los ha sincronizado en este ordenador (o la ruta es otra).</div>`;
  else if (!d.csvCount) h += `<div class="bn warn">Hay archivos pero ninguno es .csv. ¿Los CSV están en otra carpeta?</div>`;
  else if (!d.validCount) h += `<div class="bn warn">Hay ${f(d.csvCount)} CSV pero ninguno se llama como <b>2.10.549.csv</b> (tres números separados por punto o guion bajo; en MT5, dos: 0.680417). Algunos de los que veo:<br><span style="font-family:var(--mono);font-size:11.5px">${d.ignored.slice(0, 8).map(esc).join('<br>')}</span></div>`;
  else if (d.ignoredCount) h += `<div class="bn warn">${f(d.ignoredCount)} CSV se ignoran por no llamarse como 2.10.549.csv. Por ejemplo:<br><span style="font-family:var(--mono);font-size:11.5px">${d.ignored.slice(0, 6).map(esc).join('<br>')}</span></div>`;
  if (d.errorCount) h += `<div class="bn err"><b>No he podido leer ${f(d.errorCount)} CSV</b> (el nombre es válido pero el contenido o el acceso falla):<br><span style="font-family:var(--mono);font-size:11.5px">${d.errors.slice(0, 6).map(e => esc(e.name) + ' → ' + esc(e.error)).join('<br>')}</span></div>`;
  return h;
}
async function showDiag(box) {
  box.innerHTML = '<div class="hint">Mirando la carpeta…</div>';
  try { box.innerHTML = diagHtml(await api(A() + '/library/diagnose')); } catch (e) { box.innerHTML = `<div class="bn err">${esc(e.message)}</div>`; }
}

/* ---------- carga de la Librería ---------- */
async function loadLibrary(keepSel) {
  libError = null;
  try { await loadConfig(); } catch (e) { /* ignora */ }
  if (!pc().sqxDir) { list = []; renderAll(); await refreshCounts(); return; }
  try { const all = await api(A() + '/library'); list = all.filter(x => !x.error); bad = all.filter(x => x.error); }
  catch (e) { list = []; bad = []; libError = e; }
  // los grupos que aparecen por primera vez (carpetas nuevas) salen desplegados
  let changed = false; list.forEach(s => groupKeys(s).forEach(k => { if (!seen.has(k)) { seen.add(k); open.add(k); changed = true; } }));
  if (changed) { persistOpen(); localStorage.setItem('fgxSeen' + SFX(), JSON.stringify([...seen])); }
  [...picked].forEach(n => { if (!list.some(s => s.num === n)) picked.delete(n); });
  setCount(P, list.length); refreshCounts();
  if (keepSel && sel && list.some(s => s.num === sel)) await select(sel, selDate, true); else { sel = null; ficha = null; }
  renderAll();
  if (pendingSel) { const n = pendingSel; pendingSel = null; if (list.some(s => s.num === n)) await select(n); }
}
const persistOpen = () => localStorage.setItem('fgxOpen' + SFX(), JSON.stringify([...open]));
const counts = { mt4: null, mt5: null };
function setCount(p, n) { counts[p] = n; const e = $(p === 'mt5' ? '#cnt5' : '#cnt'), t = $(p === 'mt5' ? '#t5l' : '#t1'); if (e) e.textContent = n == null ? '–' : n; if (t) t.textContent = n == null ? '—' : n; }
// cuenta las estrategias de la otra plataforma (solo lectura) para las pestañas y el Inicio
async function refreshCounts() {
  const o = P === 'mt4' ? 'mt5' : 'mt4', c = o === 'mt5' ? cfg.mt5 : cfg;
  if (!c || !c.sqxDir || !c.sqxExists) { setCount(o, c && c.sqxDir ? null : 0); return; }
  try { const all = await api((o === 'mt5' ? '/api/mt5' : '/api') + '/library'); setCount(o, all.filter(x => !x.error).length); } catch (e) { setCount(o, null); }
}
function groupKeys(s) {
  if (!s.classified) return [SIN];
  const a = s.asset, t = a + '|' + s.timeframe, d = t + '|' + s.direction, b = d + '|' + s.bl;
  return [a, t, d, b];
}

/* ---------- árbol ---------- */
function renderTree() {
  const q = ($('#q').value || '').toLowerCase().trim();
  const items = list.filter(s => !q || s.num.includes(q) || (s.name || '').toLowerCase().includes(q) || (s.asset || '').toLowerCase().includes(q) || (s.bl || '').toLowerCase().includes(q));
  const force = !!q;
  const badH = bad.length ? `<div class="bn err" style="margin:0 14px 10px;font-size:11.5px" title="${esc(bad.map(b => b.num + ': ' + b.error).join('\n'))}">⚠ No he podido leer ${bad.length} archivo(s): ${bad.slice(0, 4).map(b => esc(b.num)).join(', ')}${bad.length > 4 ? '…' : ''}. <a href="#" id="dgl" style="color:var(--blue)">Ver motivo</a></div>` : '';
  if (!items.length) { $('#tree').innerHTML = badH + `<div style="padding:16px;color:var(--dimmer);font-size:12.5px;line-height:1.6">${q ? 'Sin resultados.' : pc().sqxDir ? 'La Librería ' + PN() + ' está vacía.' : ''}</div>`; return; }
  const sec = items.filter(s => !s.classified), cls = items.filter(s => s.classified);
  const tree = {};
  cls.forEach(s => { const a = (tree[s.asset] = tree[s.asset] || {}), t = (a[s.timeframe] = a[s.timeframe] || {}), d = (t[s.direction] = t[s.direction] || {}); (d[s.bl] = d[s.bl] || []).push(s); });
  const nat = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  const row = (cls_, label, key, isOpen) => `<div class="tr ${cls_}" data-k="${esc(key)}"><span class="c">${isOpen ? '▾' : '▸'}</span>${label}</div>`;
  const leaf = s => `<div class="tr l4 ${s.num === sel ? 'sel' : ''}" data-n="${esc(s.num)}" title="${esc(s.name)}"><input type="checkbox" class="pk" data-n="${esc(s.num)}" ${picked.has(s.num) ? 'checked' : ''} title="Seleccionar">${esc(s.num)}${s.name !== s.num ? `<span style="color:var(--dimmer);font-family:var(--sans);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:90px"> ${esc(s.name)}</span>` : ''}<span class="r">${f(s.latest.retDD, 1)}</span></div>`;
  const byRet = (a, b) => b.latest.retDD - a.latest.retDD;
  let h = '';
  if (sec.length) { const o = force || open.has(SIN); h += row('l0', '📥 ' + SIN + ' <a class="sa" id="selAll">seleccionar todas</a>', SIN, o); if (o) sec.sort(byRet).forEach(s => h += leaf(s)); }
  Object.keys(tree).sort(nat).forEach(a => {
    const oa = force || open.has(a); h += row('l0', esc(a), a, oa); if (!oa) return;
    Object.keys(tree[a]).sort(nat).forEach(t => {
      const kt = a + '|' + t, ot = force || open.has(kt); h += row('l1', esc(t), kt, ot); if (!ot) return;
      Object.keys(tree[a][t]).forEach(d => {
        const kd = kt + '|' + d, od = force || open.has(kd); h += row('l2', (DIR[d] ? DIR[d][0] + ' ' + DIR[d][1] : esc(d)), kd, od); if (!od) return;
        Object.keys(tree[a][t][d]).sort(nat).forEach(b => {
          const kb = kd + '|' + b, ob = force || open.has(kb); h += row('l3', '📁 ' + esc(b), kb, ob); if (!ob) return;
          tree[a][t][d][b].sort(byRet).forEach(s => h += leaf(s));
        });
      });
    });
  });
  $('#tree').innerHTML = badH + h;
  if ($('#dgl')) $('#dgl').onclick = ev => { ev.preventDefault(); openConfig(true); };
  $$('#tree .tr[data-k]').forEach(el => el.onclick = () => { const k = el.dataset.k; open.has(k) ? open.delete(k) : open.add(k); persistOpen(); renderTree(); });
  $$('#tree .l4').forEach(el => el.onclick = () => select(el.dataset.n));
  $$('#tree .pk').forEach(cb => { cb.onclick = ev => ev.stopPropagation(); cb.onchange = () => { cb.checked ? picked.add(cb.dataset.n) : picked.delete(cb.dataset.n); paintSel(); }; });
  if ($('#selAll')) $('#selAll').onclick = ev => { ev.stopPropagation(); sec.forEach(s => picked.add(s.num)); renderTree(); paintSel(); };
}
$('#q').oninput = renderTree;

/* ---------- ficha ---------- */
async function select(num, date, quiet) {
  try { ficha = await api(A() + '/library/' + encodeURIComponent(num)); sel = num; selDate = (date && ficha.snapshots.some(s => s.date === date)) ? date : (ficha.snapshots[0] || {}).date; }
  catch (e) { ficha = null; sel = null; if (!quiet) alert(e.message); }
  if (!quiet) { if (ficha) groupKeys(ficha).forEach(k => open.add(k)); persistOpen(); renderTree(); renderFicha(); }
}
// botón «Ver en Demo real»: apagado si el EA no tiene operaciones identificadas en Demo real
function demoBtn(s) {
  const d = P === 'mt5' ? window.demo5 : window.demo4, hasCfg = P === 'mt5' ? !!cfg.demoDir5 : !!cfg.demoDir;
  if (!hasCfg || !d || !d.info) return '';
  const i = d.info(s.num);
  if (!i) return '<button class="btn" id="goDemo" title="Leyendo Demo real…" disabled style="opacity:.5">🖥 Demo real…</button>';
  if (!i.n) return '<button class="btn" id="goDemo" disabled style="opacity:.45" title="No hay operaciones de este EA identificadas en Demo real ' + PN() + '. Si debería haberlas, revisa que el comentario de las operaciones lleve su número (' + esc(String(s.num).replace(/\./g, '_')) + ').">🖥 Sin operaciones en demo</button>';
  const m = i.months < 1.5 ? 'menos de 2 meses' : Math.round(i.months) + ' meses';
  return '<button class="btn" id="goDemo" title="Abre este EA en Demo real">🖥 Ver en Demo real →</button><span class="hint" style="align-self:center">' + m + ' de demo · ' + i.n + ' ops · ' + i.accounts.length + (i.accounts.length === 1 ? ' cuenta' : ' cuentas') + '</span>';
}
window.onDemoLoaded = p => { if (p === P && typeof ficha !== 'undefined' && ficha && document.getElementById('goDemo') !== undefined) { try { renderFicha(); } catch (e) { /* ok */ } } };
function renderFicha() {
  const el = $('#ficha');
  if (!pc().sqxDir) { el.innerHTML = `<div class="empty"><h3>Elige la carpeta de tu Librería ${PN()}</h3>Es la carpeta de Drive donde guardas tus CSV de SQX de ${PN()} (por ejemplo <b>${SQXNAME()}</b>). La app solo la <b>lee</b>: nunca la modifica. Solo hay que decírselo una vez en este ordenador.<br><br><button class="btn p" id="goCfg">⚙ Configuración</button></div>`; $('#goCfg').onclick = () => openConfig(); return; }
  if (libError) { el.innerHTML = `<div class="empty"><h3>No puedo leer la Librería</h3>${esc(libError.message)}<br><br><button class="btn" id="goCfg">⚙ Configuración</button> <button class="btn p" id="retry">↻ Reintentar</button></div>`; $('#goCfg').onclick = () => openConfig(); $('#retry').onclick = () => loadLibrary(); return; }
  if (!ficha && !list.length) { el.innerHTML = `<div class="empty" style="max-width:720px;text-align:left"><h3 style="text-align:center">Tu Librería ${PN()} está vacía</h3><div id="dg"></div><div style="text-align:center;margin-top:18px"><button class="btn p" id="nb2">+ Nueva estrategia</button> <button class="btn" id="rt2">↻ Volver a mirar</button></div></div>`; showDiag($('#dg')); $('#nb2').onclick = formNew; $('#rt2').onclick = () => loadLibrary(); return; }
  if (!ficha) { el.innerHTML = list.length ? `<div class="empty"><h3>Librería</h3>Elige una estrategia del árbol de la izquierda.</div>` : `<div class="empty"><h3>Tu Librería ${PN()} está vacía</h3>Pulsa <b>+ Nueva estrategia</b> y sube el CSV de SQX (y, si quieres, las dos capturas). La app guarda una copia organizada en la Librería FGX.<br><br>Los CSV sueltos de tu carpeta de SQX aparecen arriba del árbol en <b>📥 Sin clasificar</b>.</div>`; return; }
  const s = ficha, snap = s.snapshots.find(x => x.date === selDate) || s.snapshots[0], m = snap.metrics, dir = DIR[s.direction] || ['', s.direction];
  const retdd = m.maxDrawdown > 0 ? m.totalProfit / m.maxDrawdown : 0, img = t => `${A()}/library/${encodeURIComponent(s.num)}/img/${snap.date}/${t}?v=${imgV}`;
  const mon = (snap.monthly || []).map(r => `<tr><td>${r.year}</td>${r.months.map(v => `<td class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v === 0 ? '0' : f(v)}</td>`).join('')}<td class="${r.ytd >= 0 ? 'pos' : 'neg'}"><b>${f(r.ytd)}</b></td></tr>`).join('');
  const banners = (s.source ? `<div class="bn ok">📄 Esta estrategia está solo en tu carpeta de SQX ${PN()}. Si pulsas <b>✎ Editar</b> o le añades una captura, la app hace una <b>copia</b> en la Librería y trabaja con esa copia (el archivo original no se toca).</div>` : (s.classified ? '' : `<div class="bn warn">Esta estrategia aún no tiene activo, timeframe, dirección y BL. Pulsa <b>✎ Editar</b> para asignarlos: la app la ordenará dentro de la Librería.</div>`)) + (s.newerSource ? `<div class="bn warn">Tu carpeta de SQX tiene datos <b>más recientes</b> de esta estrategia (hasta ${dm(s.newerSource.date)}, ${f(s.newerSource.trades)} trades). <button class="btn p" id="nwB" style="margin-left:8px">Añadir como snapshot</button></div>` : '') + (s.warnings || []).map(w => `<div class="bn warn">⚠ ${esc(w)}</div>`).join('');
  const shot = (t, title) => {
    const has = snap['has' + (t === 'overview' ? 'Overview' : 'Equity')];
    return `<div class="box"><h4 style="display:flex;justify-content:space-between;align-items:center"><span>${title}</span><label class="btn sm">📁 ${has ? 'Reemplazar' : 'Elegir archivo'}<input type="file" accept="image/*" data-up="${t}" hidden></label></h4>${has ? `<img class="shot" src="${img(t)}">` : ''}
    <div class="cz" tabindex="0" data-t="${t}"><span class="nr">${has ? 'Para reemplazarla: haz clic aquí y pulsa <b>Ctrl+V</b> con la nueva captura, o arrastra una imagen.' : 'Sin captura. Haz clic aquí y pulsa <b>Ctrl+V</b> para pegar la que acabas de recortar (Win+Shift+S), o arrastra el archivo.'}</span><span class="rd">✔ Listo: pulsa <b>Ctrl+V</b> para pegar la captura del portapapeles</span></div></div>`;
  };
  el.innerHTML = `
  <div class="hd"><div><div class="title">${esc(s.name)}</div>
   <div class="subrow">${s.name !== s.num ? `<span class="pill">${esc(s.num)}</span>` : ''}<span class="pill">${esc(s.asset || 'sin activo')} · ${esc(s.timeframe || 'sin timeframe')}</span><span class="pill">${dm(m.dateFrom.slice(0, 10))} → ${dm(m.dateTo.slice(0, 10))}</span><span class="pill ${s.direction === 'long' ? 'g' : ''}">${dir[0]} ${dir[1]}</span><span class="pill">📁 ${esc(s.bl || 'sin BL')}</span></div></div>
   <div class="btns">${demoBtn(s)}<a class="btn" id="csvB" href="${A()}/library/${encodeURIComponent(s.num)}/csv/${snap.date}" download title="Descargar el CSV de este snapshot">⬇ CSV</a><button class="btn" id="sgB" title="Apuntar este EA en la pestaña Seguimiento">📋 Seguimiento</button><button class="btn" id="edB">✎ Editar</button><button class="btn p" id="snB">+ Añadir snapshot</button></div></div>
  ${banners}
  <div class="cards">
   <div class="card"><div class="k">Total profit</div><div class="v ${m.totalProfit >= 0 ? 'pos' : 'neg'}">${money(m.totalProfit)}</div></div>
   <div class="card"><div class="k">Nº trades</div><div class="v">${f(m.totalTrades)}</div></div>
   <div class="card"><div class="k">Win rate</div><div class="v">${f(m.winRate, 1)}%</div></div>
   <div class="card"><div class="k">Profit factor</div><div class="v">${m.profitFactor == null ? '—' : f(m.profitFactor, 2)}</div></div>
   <div class="card"><div class="k">Max drawdown</div><div class="v neg">${money(m.maxDrawdown)}</div></div>
   <div class="card"><div class="k">Ret / DD</div><div class="v">${f(retdd, 2)}</div></div></div>
  <div class="grid2"><div class="box"><h4>Equity curve · calculada desde el CSV</h4><svg class="ch" id="eqs"></svg></div>
   <div class="box"><h4>Snapshots</h4>${s.snapshots.map(x => `<div class="snap ${x.date === snap.date ? 'on' : ''}" data-d="${x.date}" style="cursor:pointer"><span>${dm(x.metrics.dateFrom.slice(0, 10))} → ${dm(x.metrics.dateTo.slice(0, 10))}</span><small>${f(x.metrics.totalTrades)} trades</small></div>`).join('')}<div class="add" id="snB2">+ Añadir datos más recientes</div></div></div>
  ${shot('overview', 'Captura Overview — combo WF seleccionado')}${shot('equity', 'Captura Equity Chart de SQX')}
  <div class="box"><h4>Rendimiento mensual ($)</h4><div style="overflow-x:auto"><table class="mt"><tr><th>Año</th>${MES.map(x => `<th>${x}</th>`).join('')}<th>YTD</th></tr>${mon}</table></div></div>`;
  lineChart($('#eqs'), snap.equityCurve || [], { from: snap.metrics.dateFrom, to: snap.metrics.dateTo, bal: true });
  if ($('#nwB')) $('#nwB').onclick = async () => { try { const r = await api(A() + '/library/' + encodeURIComponent(s.num) + '/adopt-newer', { method: 'POST' }); await loadLibrary(); await select(s.num, r.date); } catch (e) { alert(e.message); } };
  { const b = $('#goDemo'); if (b && !b.disabled) b.onclick = () => { const d = P === 'mt5' ? window.demo5 : window.demo4; if (d && d.openEA) d.openEA(String(s.num).replace(/\./g, '_'), ''); }; }
  $('#sgB').onclick = () => segAuto(s.num, snap.date, true);
  segPost('/api/seguimiento/find', { plat: P, num: s.num, asset: s.asset, timeframe: s.timeframe, direction: s.direction, bl: s.bl }).then(f => {
    const b = $('#sgB'); if (!f.preferred || !b || !ficha || ficha.num !== s.num) return;
    b.textContent = '📋 Ver en Seguimiento'; b.title = 'Ir a la fila de este EA en Seguimiento'; b.onclick = () => segGoRow(f.preferred.sheetId, f.preferred.row);
  }).catch(() => { /* sin Seguimiento: el botón se queda como está */ }); $('#edB').onclick = () => formEdit(s); $('#snB').onclick = $('#snB2').onclick = () => formSnapshot(s);
  $$('.snap[data-d]').forEach(x => x.onclick = () => { selDate = x.dataset.d; renderFicha(); });
  $$('.cz').forEach(z => {
    z.onclick = () => z.focus();
    z.onpaste = ev => { const it = [...((ev.clipboardData && ev.clipboardData.items) || [])].find(i => i.type.startsWith('image/')); if (it) { ev.preventDefault(); uploadCapture(z.dataset.t, it.getAsFile()); } else z.querySelector('.nr').textContent = 'El portapapeles no tiene ninguna imagen. Haz la captura con Win+Shift+S y vuelve a pulsar Ctrl+V.'; };
    z.ondragover = ev => { ev.preventDefault(); z.classList.add('over'); }; z.ondragleave = () => z.classList.remove('over');
    z.ondrop = ev => { ev.preventDefault(); z.classList.remove('over'); const fl = [...ev.dataTransfer.files].find(x => x.type.startsWith('image/')); if (fl) uploadCapture(z.dataset.t, fl); };
  });
  $$('input[data-up]').forEach(i => i.onchange = () => { if (i.files[0]) uploadCapture(i.dataset.up, i.files[0]); });
  $$('.shot').forEach(i => i.onclick = () => { $('#lbi').src = i.src; $('#lb').classList.add('on'); });
}

async function uploadCapture(type, file) {
  const fd = new FormData(); fd.append('type', type); fd.append('date', selDate || ''); fd.append('image', file, file.name || 'captura.png');
  try { await api(A() + '/library/' + encodeURIComponent(ficha.num) + '/captures', { method: 'POST', body: fd }); imgV = Date.now(); await select(ficha.num, selDate); }
  catch (e) { alert(e.message); }
}
$('#lb').onclick = () => $('#lb').classList.remove('on');

function renderAll() { renderTree(); renderFicha(); paintSel(); }

/* ---------- ventanas ---------- */
function modal(html, cls) { $('#mp').className = 'mp frm ' + (cls || 'narrow'); $('#mp').innerHTML = `<div class="mx" id="mxx">✕</div>${html}`; $('#mo').classList.add('on'); $('#mxx').onclick = closeModal; $('#mo').scrollTop = 0; }
function closeModal() { $('#mo').classList.remove('on'); }
$('#mo').onclick = e => { if (e.target.id === 'mo') closeModal(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); $('#lb').classList.remove('on'); } });

const TFS = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'];
const dirSel = (id, v) => `<select class="in" id="${id}">${Object.entries(DIR).map(([k, d]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${d[0]} ${d[1]}</option>`).join('')}</select>`;
const fileRows = () => `<div class="two row"><div><label class="fl">Captura Overview (opcional)</label><input type="file" id="fo" accept="image/*"></div><div><label class="fl">Captura Equity Chart (opcional)</label><input type="file" id="fe" accept="image/*"></div></div>`;
const locRows = (v = {}) => `<div class="two row"><div><label class="fl">Activo</label><input class="in" id="fa" value="${esc(v.asset || '')}" placeholder="ej. ORO"></div><div><label class="fl">Timeframe</label><input class="in" id="ft" list="tfs" value="${esc(v.timeframe || '')}" placeholder="ej. H1"><datalist id="tfs">${TFS.map(t => `<option value="${t}">`).join('')}</datalist></div></div>
<div class="two row"><div><label class="fl">Dirección</label>${dirSel('fd', v.direction || 'long')}</div><div><label class="fl">BL</label><input class="in" id="fb" value="${esc(v.bl || '')}" placeholder="ej. BL1"></div></div>`;

function inspectInfo(box, d, snapMode) {
  let h = `<div class="bn ok">${f(d.trades)} trades · ${dm(d.dateFrom)} → ${dm(d.dateTo)} · ${d.symbol || 'sin símbolo'}</div>`;
  if (snapMode) { if (d.existing && d.existing.sameDate) h += `<div class="bn warn">Ya hay un snapshot con esa fecha: se reemplazará.</div>`; box.innerHTML = h; return; }
  if (d.existing) h += `<div class="bn warn">Esta estrategia ya existe (<b>${esc(d.existing.asset || '—')} · ${esc(d.existing.timeframe || '—')} · ${esc((DIR[d.existing.direction] || ['', ''])[1])} · ${esc(d.existing.bl || '—')}</b>). El CSV se añadirá como un snapshot nuevo, en la misma carpeta.${d.existing.sameDate ? ' <b>Ya hay un snapshot con esa fecha: se reemplazará.</b>' : ''}</div>`;
  box.innerHTML = h;
}

function formNew() {
  if (!pc().sqxDir || !pc().sqxExists) { openConfig(); return; }
  modal(`<h3>Nueva estrategia · ${PN()}</h3><div class="ms">Sube el CSV de SQX y, si quieres, las dos capturas. FGX lo guarda organizado en la Librería y, si está activado en ⚙ Configuración, deja también la copia suelta (por ejemplo 2.51.576.csv) en tu carpeta de SQX para la app móvil.</div>
  <div class="row"><label class="fl">CSV de la estrategia (obligatorio)</label><input type="file" id="fc" accept=".csv"></div><div id="insp"></div>
  <div class="two row"><div><label class="fl">Número de estrategia</label><input class="in" id="fn" placeholder="ej. 2.10.549 o 0.680417"><div class="hint">Si el archivo se llama 2.10.549.csv, 2_10_549.csv o 0.680417.csv (MT5) lo detecto solo.</div></div><div><label class="fl">Nombre (opcional)</label><input class="in" id="fm" placeholder="ej. BL1 ORO largos"></div></div>
  <div id="locBox">${locRows()}</div>${fileRows()}
  <div class="err" id="er"></div><div class="acts"><button class="btn" id="cn">Cancelar</button><button class="btn p" id="sv">Guardar</button></div>`);
  let t = null;
  const check = async () => {
    const file = $('#fc').files[0]; if (!file) return;
    const fd = new FormData(); fd.append('csv', file); fd.append('filename', file.name); fd.append('num', $('#fn').value.trim());
    try {
      const d = await api(A() + '/library/inspect', { method: 'POST', body: fd });
      if (!$('#fn').value.trim() && d.numFromName) $('#fn').value = d.numFromName;
      if (!$('#fa').value.trim()) $('#fa').value = d.asset || '';
      if (!d.existing) $('#fd').value = d.direction;
      inspectInfo($('#insp'), d); $('#er').textContent = '';
      ['fa', 'ft', 'fd', 'fb'].forEach(i => $('#' + i).disabled = !!d.existing);
      if (d.existing) { $('#fa').value = d.existing.asset || ''; $('#ft').value = d.existing.timeframe || ''; $('#fd').value = d.existing.direction; $('#fb').value = d.existing.bl || ''; }
    } catch (e) { $('#insp').innerHTML = `<div class="bn err">${esc(e.message)}</div>`; }
  };
  $('#fc').onchange = check; $('#fn').oninput = () => { clearTimeout(t); t = setTimeout(check, 450); };
  $('#cn').onclick = closeModal;
  $('#sv').onclick = async () => {
    const file = $('#fc').files[0]; if (!file) { $('#er').textContent = 'Falta el CSV.'; return; }
    const fd = new FormData(); fd.append('csv', file);
    [['num', 'fn'], ['name', 'fm'], ['asset', 'fa'], ['timeframe', 'ft'], ['direction', 'fd'], ['bl', 'fb']].forEach(([k, i]) => fd.append(k, $('#' + i).value));
    if ($('#fo').files[0]) fd.append('overview', $('#fo').files[0]); if ($('#fe').files[0]) fd.append('equity', $('#fe').files[0]);
    $('#sv').disabled = true; $('#sv').textContent = 'Guardando…';
    try { const r = await api(A() + '/library', { method: 'POST', body: fd }); closeModal(); await loadLibrary(); await select(r.num, r.date); shareToast(r); if (!r.existed) segAuto(r.num, r.date, false); }
    catch (e) { $('#er').textContent = e.message; $('#sv').disabled = false; $('#sv').textContent = 'Guardar'; }
  };
}
$('#newBtn').onclick = formNew;

function formSnapshot(s) {
  modal(`<h3>Añadir snapshot</h3><div class="ms">${esc(s.name)} · ${esc(s.asset || '')} ${esc(s.timeframe || '')}. Sube el CSV actualizado; la fecha se lee del último trade.</div>
  <div class="row"><label class="fl">CSV actualizado</label><input type="file" id="fc" accept=".csv"></div><div id="insp"></div>${fileRows()}
  <div class="err" id="er"></div><div class="acts"><button class="btn" id="cn">Cancelar</button><button class="btn p" id="sv">Guardar</button></div>`);
  $('#fc').onchange = async () => {
    const file = $('#fc').files[0]; if (!file) return; const fd = new FormData(); fd.append('csv', file); fd.append('filename', 'x'); fd.append('num', s.num);
    try { const d = await api(A() + '/library/inspect', { method: 'POST', body: fd }); inspectInfo($('#insp'), d, true); } catch (e) { $('#insp').innerHTML = `<div class="bn err">${esc(e.message)}</div>`; }
  };
  $('#cn').onclick = closeModal;
  $('#sv').onclick = async () => {
    const file = $('#fc').files[0]; if (!file) { $('#er').textContent = 'Falta el CSV.'; return; }
    const fd = new FormData(); fd.append('csv', file); if ($('#fo').files[0]) fd.append('overview', $('#fo').files[0]); if ($('#fe').files[0]) fd.append('equity', $('#fe').files[0]);
    $('#sv').disabled = true; $('#sv').textContent = 'Guardando…';
    try { const r = await api(A() + '/library/' + encodeURIComponent(s.num) + '/snapshots', { method: 'POST', body: fd }); closeModal(); await loadLibrary(); await select(s.num, r.date); shareToast(r); }
    catch (e) { $('#er').textContent = e.message; $('#sv').disabled = false; $('#sv').textContent = 'Guardar'; }
  };
}

function formEdit(s) {
  const guess = s.asset || s.assetSuggestion || '';
  modal(`<h3>Editar estrategia</h3><div class="ms">${esc(s.num)}${s.classified ? '' : ' · fuera de la estructura de carpetas'}</div>
  <div class="row"><label class="fl">Nombre</label><input class="in" id="fm" value="${esc(s.name === s.num ? '' : s.name)}" placeholder="${esc(s.num)}"></div>${locRows({ asset: guess, timeframe: s.timeframe, direction: s.direction, bl: s.bl })}
  <div class="bn ok">Si cambias el activo, el timeframe, la dirección o el BL, la app <b>mueve los archivos dentro de la Librería FGX</b>. Tu carpeta de SQX no se toca.</div>
  <div class="err" id="er"></div><div class="acts"><button class="btn" id="cn">Cancelar</button><button class="btn p" id="sv">Guardar cambios</button></div>`);
  $('#cn').onclick = closeModal;
  $('#sv').onclick = async () => {
    const body = { name: $('#fm').value, asset: $('#fa').value, timeframe: $('#ft').value, direction: $('#fd').value, bl: $('#fb').value };
    $('#sv').disabled = true;
    try { await api(A() + '/library/' + encodeURIComponent(s.num), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); closeModal(); await loadLibrary(); await select(s.num, selDate); }
    catch (e) { $('#er').textContent = e.message; $('#sv').disabled = false; }
  };
}

/* ---------- configuración y migración ---------- */
function platBlock(p) {
  const c = p === 'mt5' ? cfg.mt5 : cfg, t = p === 'mt5' ? 'MT5' : 'MT4', x = p === 'mt5' ? '5' : '', sq = p === 'mt5' ? 'CSV SQX HISTORICOS MT5' : 'CSV SQX HISTORICOS', lb = p === 'mt5' ? 'FGX LIBRERIA MT5' : 'FGX LIBRERIA';
  return `<div class="cfgblk"><div class="cfgh">${t}</div>
  <div class="row"><label class="fl">1 · Tus CSV de SQX ${t} (${sq}) — la lee también tu app móvil</label><input class="in" id="cp${x}" value="${esc(c.sqxDir)}" placeholder="G:/Mi unidad/${sq}"><div class="hint">La app lee de aquí. Solo <b>escribe un archivo por estrategia</b> (el CSV más reciente, sin fecha, p. ej. 2.51.576.csv) cuando subes un CSV desde FGX. <b>Nunca renombra ni mueve</b> nada, ni deja capturas ni subcarpetas.</div></div>
  <div>${c.sqxDir ? (c.sqxExists ? `<div class="bn ok" style="margin-bottom:10px">Carpeta encontrada.</div>` : `<div class="bn err" style="margin-bottom:10px">No encuentro esa carpeta. ¿Drive está sincronizado y la letra de unidad es la correcta?</div>`) : ''}</div>
  <div class="row"><label class="fl">2 · Librería FGX ${t} — aquí la app copia, organiza (ORO / H1 / LARGOS / BL1…) y guarda las capturas</label><input class="in" id="cl${x}" value="${esc(c.libDir)}" placeholder="G:/Mi unidad/${lb}"><div class="hint">Tiene que ser otra carpeta, <b>fuera</b> de la de SQX${p === 'mt5' ? ' y distinta de las de MT4' : ''}. Si la dejas como está, se usa la que ves (se crea sola al guardar algo).</div></div>
  <div class="row"><label class="fl" style="display:flex;gap:9px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="csh${x}" ${c.shareCsv === false ? '' : 'checked'} style="margin-top:3px;accent-color:var(--blue)"><span>Al subir un CSV en FGX, dejar también la copia suelta (<b>2.51.576.csv</b>) en la carpeta de SQX ${t}, para que la lea tu app móvil. El CSV anterior se conserva en el histórico de la Librería.</span></label></div></div>`;
}
function openConfig(diag) {
  modal(`<h3>⚙ Configuración</h3><div class="ms">Esta configuración es de este ordenador. En el otro PC se hace igual, con las mismas carpetas de Drive. <b>MT4 y MT5 usan carpetas distintas</b> y nunca se mezclan.</div>
  ${cfg.restoreNeeded ? `<div class="bn err"><b>Hay archivos organizados por la app dentro de tu carpeta de CSV de SQX (MT4).</b> Si otra app lee esa carpeta, puede dejar de encontrar sus archivos. <button class="btn p" id="rsb" style="margin-left:8px">Restaurar la carpeta</button></div>` : ''}
  ${platBlock('mt4')}${platBlock('mt5')}
  <div class="cfgblk"><div class="cfgh">DEMO REAL MT4</div><div class="row"><label class="fl">Carpeta con los EA_Trades_….csv de tus cuentas MT4 (por ejemplo Csv demo pc)</label><input class="in" id="dd" value="${esc(cfg.demoDir || '')}" placeholder="G:/Mi unidad/Csv demo pc"><div class="hint">La app solo <b>lee</b> estos archivos: nunca los modifica ni los mueve. ${cfg.demoDir ? (cfg.demoExists ? '<span style="color:var(--green)">Carpeta encontrada.</span>' : '<span style="color:var(--red)">No encuentro esa carpeta.</span>') : ''}</div></div></div>
  <div class="cfgblk"><div class="cfgh">DEMO REAL MT5</div><div class="row"><label class="fl">Carpeta con los EA_Trades_….csv de tus cuentas MT5 (por ejemplo Csv demo pc MT5)</label><input class="in" id="dd5" value="${esc(cfg.demoDir5 || '')}" placeholder="G:/Mi unidad/Csv demo pc MT5"><div class="hint">Distinta de la de MT4. Solo lectura. ${cfg.demoDir5 ? (cfg.demoExists5 ? '<span style="color:var(--green)">Carpeta encontrada.</span>' : '<span style="color:var(--red)">No encuentro esa carpeta.</span>') : ''}</div></div></div>
  <div class="cfgblk"><div class="cfgh">CUENTAS VPS</div><div class="row"><label class="fl">Carpeta con los EA_Trades_….csv de las cuentas de tu VPS (MT4 y MT5, por ejemplo Csv VPS)</label><input class="in" id="dv" value="${esc(cfg.vpsDir || '')}" placeholder="G:/Mi unidad/Csv VPS"><div class="hint">Otra carpeta de Drive, distinta de las de Demo Real. Solo lectura. ${cfg.vpsDir ? (cfg.vpsExists ? '<span style="color:var(--green)">Carpeta encontrada.</span>' : '<span style="color:var(--red)">No encuentro esa carpeta.</span>') : ''}</div></div></div>
  <div class="cfgblk"><div class="cfgh">COPIADOR</div><div class="row"><label class="fl">Carpeta «FGX Copier» de Drive (la que enlaza Enlazar_Drive.bat, con los ev_… y hist_…)</label><input class="in" id="dcop" value="${esc(cfg.copDir || '')}" placeholder="G:/Mi unidad/FGX Copier"><div class="hint">Solo lectura. Para comparar el P&amp;L con la madre se usa la carpeta de Cuentas VPS. ${cfg.copDir ? (cfg.copExists ? '<span style="color:var(--green)">Carpeta encontrada.</span>' : '<span style="color:var(--red)">No encuentro esa carpeta.</span>') : ''}</div></div></div>
  <div class="cfgblk"><div class="cfgh">SEGUIMIENTO DE SISTEMAS</div><div class="row"><label class="fl">Carpeta nueva solo para Seguimiento (dentro de tu Drive, aparte de todo lo demás). La app guarda ahí seguimiento.json y una subcarpeta «copias» con copias diarias.</label><input class="in" id="cseg" value="${esc(cfg.segDir || '')}" placeholder="G:/Mi unidad/FGX Seguimiento"><div class="hint">Crea la carpeta primero en Drive y pega aquí su ruta. En el otro ordenador se elige igual. ${cfg.segDir ? (cfg.segExists ? '<span style="color:var(--green)">Carpeta encontrada.</span>' : '<span style="color:var(--red)">No encuentro esa carpeta.</span>') : ''}</div></div></div>
  <div class="row"><label class="fl">Días sin operar para marcar una alerta (Demo Real y Cuentas VPS)</label><input class="in" id="da" type="number" min="1" max="365" value="${cfg.demoAlertDays || 7}" style="max-width:110px"></div>
  <div class="row"><label class="fl">Cuentas fondeadas (las que llevan «fondeada» en el nombre): avisar a los <input class="in" id="fw" type="number" min="1" max="365" value="${cfg.fondWarn || 20}" style="max-width:80px;display:inline-block"> días sin operar (naranja) y a los <input class="in" id="fr" type="number" min="1" max="365" value="${cfg.fondRed || 25}" style="max-width:80px;display:inline-block"> (rojo)</label><input class="in" id="fs" value="${esc(cfg.fondSkip || '')}" placeholder="Cuentas a no vigilar, separadas por coma (por ejemplo: COPY FONDEADAS)"><div class="hint">La mayoría de empresas dan de baja la cuenta a los 30 días sin operar. Cuenta desde la última operación abierta o cerrada.</div></div>
  <div class="row" style="margin-top:6px"><label class="fl">Carpeta de datos de la app anterior (solo MT4 · para importar sus estrategias y capturas)</label><input class="in" id="cd" value="${esc(cfg.legacyDir || '')}"><div class="hint">${cfg.legacyFound ? `Encontrada: ${cfg.legacyCount ? `<b>${cfg.legacyCount}</b> estrategia(s) por importar.` : 'no queda nada por importar.'}` : 'No encuentro ahí datos de la app anterior (data/strategies.json). Si tus capturas antiguas están en otra carpeta, pon aquí su ruta.'}</div></div>
  ${cfg.legacyCount ? (cfg.sqxExists ? `<div class="bn warn">Tienes <b>${cfg.legacyCount}</b> estrategia(s) de la versión anterior sin importar. <button class="btn" id="mg" style="margin-left:8px">Importar a la Librería MT4</button></div>` : `<div class="bn warn">Tienes <b>${cfg.legacyCount}</b> estrategia(s) de la versión anterior. Primero elige las carpetas y guarda; después podrás importarlas.</div>`) : ''}
  <div id="dgc"></div><div class="err" id="er"></div><div class="acts">${pc().sqxExists ? `<button class="btn" id="dgb">🔍 Diagnóstico ${PN()}</button>` : ''}<button class="btn" id="cn">Cerrar</button><button class="btn p" id="sv">Guardar</button></div>`, 'wide');
  $('#cn').onclick = closeModal;
  if ($('#dgb')) $('#dgb').onclick = () => showDiag($('#dgc'));
  if (diag && pc().sqxExists) showDiag($('#dgc'));
  if ($('#mg')) $('#mg').onclick = () => { if (P !== 'mt4') go('lib'); openLegacy(); };
  if ($('#rsb')) $('#rsb').onclick = () => { if (P !== 'mt4') go('lib'); openRestore(); };
  $('#sv').onclick = async () => {
    try {
      await api('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sqxDir: $('#cp').value, libDir: $('#cl').value, shareCsv: $('#csh').checked, sqxDir5: $('#cp5').value, libDir5: $('#cl5').value, shareCsv5: $('#csh5').checked, dataDir: $('#cd').value, demoDir: $('#dd').value, demoDir5: $('#dd5').value, vpsDir: $('#dv').value, copDir: $('#dcop').value, segDir: $('#cseg').value, demoAlertDays: $('#da').value, fondWarn: $('#fw').value, fondRed: $('#fr').value, fondSkip: $('#fs').value }) });
      closeModal(); await loadLibrary(); bootTabs();
    } catch (e) { $('#er').textContent = e.message; }
  };
}

/* ---------- restaurar la carpeta de SQX ---------- */
async function openRestore() {
  let p = null; try { p = await api('/api/restore/plan'); } catch (e) { alert(e.message); return; }
  if (!p.needed) { modal(`<h3>Restaurar la carpeta de SQX</h3><div class="bn ok">No hay nada que restaurar: la carpeta ya está como la dejaste.</div><div class="acts"><button class="btn" id="cn">Cerrar</button></div>`); $('#cn').onclick = closeModal; return; }
  modal(`<h3>Restaurar la carpeta de SQX</h3><div class="ms">Las versiones anteriores organizaban archivos <b>dentro</b> de tu carpeta de SQX. Esto lo deshace <b>sin borrar nada</b>.</div>
  <div class="bn warn"><b>Se moverá a la Librería FGX:</b><br>${p.dirs.map(d => `📁 ${esc(d.name)} (${d.csv} CSV · ${d.img} capturas)`).join('<br>')}${p.metaFile ? '<br>📄 library.json (tus nombres y datos de importación)' : ''}${p.looseImages.length ? `<br>🖼 ${p.looseImages.length} captura(s) suelta(s)` : ''}${(p.datedCsv || []).length ? `<br>📄 ${p.datedCsv.length} CSV con fecha en el nombre (se renombran a su nombre original; antes se guarda una copia)` : ''}</div>
  <div class="bn ok"><b>Y se devolverá a tu carpeta de SQX</b> un CSV suelto por estrategia con su nombre original (por ejemplo 3.6.503.csv), como lo tenías.<br>Se guarda un registro con todo lo que se mueve.</div>
  <div class="err" id="er" style="color:var(--dim)"></div><div class="acts"><button class="btn" id="cn">Cancelar</button><button class="btn p" id="go">Restaurar ahora</button></div>`);
  $('#cn').onclick = closeModal;
  $('#go').onclick = async () => {
    $('#go').disabled = true; $('#go').textContent = 'Restaurando…';
    try {
      const r = await api('/api/restore/apply', { method: 'POST' });
      modal(`<h3>✔ Carpeta restaurada</h3><div class="bn ok">Movidos a la Librería: <b>${r.moved}</b> archivos · CSV devueltos a tu carpeta de SQX: <b>${r.restored}</b>${r.conflicts ? ` · conflictos (se dejaron donde estaban): <b>${r.conflicts}</b>` : ''}.<br><span style="font-family:var(--mono);font-size:11px">Registro: ${esc(r.logFile)}</span></div><div class="acts"><button class="btn p" id="cn">Cerrar</button></div>`);
      $('#cn').onclick = async () => { closeModal(); await loadLibrary(); };
    } catch (e) { $('#er').style.color = 'var(--red)'; $('#er').textContent = e.message; $('#go').disabled = false; $('#go').textContent = 'Restaurar ahora'; }
  };
}

async function openLegacy() {
  let lg = { items: [] }; try { lg = await api('/api/legacy'); } catch (e) { /* vacío */ }
  const rows = lg.items || [];
  const body = r => `<tr data-id="${r.id}"><td><b style="color:#fff">${esc(r.name)}</b><div class="hint">${r.snapshots} snapshot(s)${r.orphan ? ' · <span style="color:var(--gold)">no figuraba en el índice, pero tiene sus datos</span>' : ''}</div></td><td><input class="in" data-f="num" value="${esc(r.guessNum)}" placeholder="2.10.549" style="width:104px">${r.matched ? `<div class="hint" style="color:var(--green)">✔ su CSV coincide con el de tu carpeta</div>${r.nameNum && r.nameNum !== r.guessNum ? `<div class="hint" style="color:var(--gold)">⚠ el nombre decía ${esc(r.nameNum)}; por contenido es ${esc(r.guessNum)}</div>` : ''}` : ''}</td><td><input class="in" data-f="asset" value="${esc(r.asset)}" style="width:76px"></td><td><input class="in" data-f="timeframe" value="${esc(r.timeframe)}" placeholder="H1" style="width:66px"></td><td>${dirSel('d' + r.id, r.direction).replace('<select', '<select data-f="direction"')}</td><td><input class="in" data-f="bl" value="${esc(r.bl)}" style="width:76px"></td><td><button class="btn p" data-go>Importar</button><div class="err" style="margin:4px 0 0;font-size:11px"></div></td></tr>`;
  const info = `<div class="bn ${rows.length ? 'warn' : 'ok'}">En <b>${esc(lg.dataDir || '')}</b> veo: <b>${lg.indexCount || 0}</b> estrategia(s) en el índice · <b>${lg.foldersCount || 0}</b> carpeta(s) con datos · <b>${lg.migratedCount || 0}</b> ya importada(s)${lg.noDataCount ? ` · ${lg.noDataCount} sin CSV` : ''}.<br><b>${rows.length}</b> por importar${lg.orphanCount ? ` (de ellas ${lg.orphanCount} que no figuraban en el índice pero conservan sus datos y capturas)` : ''}.</div>`;
  modal(`<h3>Importar de la app anterior</h3><div class="ms">Cada una necesita su <b>número de estrategia</b> (tipo 2.10.549). Se copian con sus capturas a la Librería FGX; las antiguas y tu carpeta de SQX no se tocan.</div>${info}
  ${rows.length ? `<div class="two row" style="align-items:end"><div><label class="fl">Timeframe por defecto (si a alguna le falta)</label><input class="in" id="dtf" value="H1" style="max-width:120px"></div><div style="text-align:right"><button class="btn p" id="bulk">Importar todas las que tienen número</button></div></div>
  <div style="overflow-x:auto"><table class="lgt"><tr><th>Estrategia antigua</th><th>Número</th><th>Activo</th><th>TF</th><th>Dirección</th><th>BL</th><th></th></tr>${rows.map(body).join('')}</table></div><div class="err" id="bs" style="color:var(--dim)"></div>` : ''}
  <div class="acts"><button class="btn" id="cn">Cerrar</button></div>`, 'wide');
  $('#cn').onclick = async () => { closeModal(); await loadLibrary(); };
  const doRow = async (tr, defTf) => {
    const v = k => tr.querySelector(`[data-f="${k}"]`).value, er = tr.querySelector('.err'), btn = tr.querySelector('[data-go]'); er.textContent = '';
    const tf = v('timeframe').trim() || defTf;
    try {
      await api('/api/legacy/migrate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: tr.dataset.id, num: v('num'), asset: v('asset'), timeframe: tf, direction: v('direction'), bl: v('bl') }) });
      tr.style.opacity = .4; btn.textContent = '✓ Hecho'; btn.disabled = true; tr.dataset.done = '1'; return true;
    } catch (e) { er.textContent = e.message; return false; }
  };
  $$('tr[data-id]').forEach(tr => tr.querySelector('[data-go]').onclick = async () => { await doRow(tr, $('#dtf').value.trim()); await loadConfig(); paintLegacy(); });
  if ($('#bulk')) $('#bulk').onclick = async () => {
    const defTf = $('#dtf').value.trim(); let ok = 0, skip = 0, fail = 0; $('#bulk').disabled = true;
    for (const tr of $$('tr[data-id]')) {
      if (tr.dataset.done) continue;
      const num = tr.querySelector('[data-f="num"]').value.trim(), asset = tr.querySelector('[data-f="asset"]').value.trim();
      if (!num || !asset) { skip++; continue; }
      $('#bs').textContent = `Importando… ${ok + fail + 1}`; (await doRow(tr, defTf)) ? ok++ : fail++;
    }
    await loadConfig(); paintLegacy(); $('#bulk').disabled = false;
    $('#bs').style.color = fail ? 'var(--red)' : 'var(--green)';
    $('#bs').textContent = `Importadas ${ok}${skip ? ` · saltadas ${skip} (les falta número o activo: rellénalo y pulsa Importar en su fila)` : ''}${fail ? ` · con error ${fail} (mira el mensaje de su fila)` : ''}.`;
  };
}

/* ---------- arranque ---------- */
(async () => { await loadLibrary(); bootTabs(); if (!cfg.sqxDir && !cfg.mt5.sqxDir) openConfig(); })();

// carga en segundo plano los resúmenes de Inicio (profit total y coincidencia)
function bootTabs() {
  if (window.port) window.port.boot();
  if (window.favs) window.favs.boot();
  if (window.notes) window.notes.boot();
  if (cfg.demoDir && window.rachas4) window.rachas4.boot();
  if (cfg.demoDir5 && window.rachas5) window.rachas5.boot();
  if (cfg.demoDir && window.demo4) { window.demo4.boot(); if (cfg.sqxDir && window.cmp4) window.cmp4.boot(); }
  if (cfg.vpsDir && window.demoV) window.demoV.boot();
  if (cfg.copDir && window.cop) window.cop.boot();
  if (cfg.demoDir5 && window.demo5) { window.demo5.boot(); if (cfg.mt5 && cfg.mt5.sqxDir && window.cmp5) window.cmp5.boot(); }
}

/* ---------- pestañas: flechas ‹ › y rueda del ratón ---------- */
(() => {
  const tabs = $('#tabs'), L = $('#tl'), R = $('#tr'); if (!tabs) return;
  const upd = () => { const o = tabs.scrollWidth > tabs.clientWidth + 2; L.classList.toggle('on', o && tabs.scrollLeft > 2); R.classList.toggle('on', o && tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 2); };
  L.onclick = () => tabs.scrollBy({ left: -Math.max(160, tabs.clientWidth * .6), behavior: 'smooth' });
  R.onclick = () => tabs.scrollBy({ left: Math.max(160, tabs.clientWidth * .6), behavior: 'smooth' });
  tabs.addEventListener('scroll', upd, { passive: true });
  tabs.addEventListener('wheel', e => { if (tabs.scrollWidth > tabs.clientWidth) { e.preventDefault(); tabs.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY); } }, { passive: false });
  // arrastrar con el ratón: pulsas en la barra y estiras hacia el lado (con un poco de inercia)
  { let down = false, moved = false, sx = 0, sl = 0, lx = 0, lt = 0, v = 0, raf = 0;
    tabs.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0 || tabs.scrollWidth <= tabs.clientWidth) return; down = true; moved = false; sx = lx = e.clientX; sl = tabs.scrollLeft; lt = performance.now(); v = 0; cancelAnimationFrame(raf); tabs.style.scrollBehavior = 'auto'; });
    window.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - sx; if (!moved && Math.abs(dx) > 5) { moved = true; tabs.classList.add('drag'); } if (!moved) return; tabs.scrollLeft = sl - dx; const n = performance.now(); v = (lx - e.clientX) / Math.max(1, n - lt); lx = e.clientX; lt = n; });
    const end = () => { if (!down) return; down = false; tabs.classList.remove('drag'); if (!moved) { tabs.style.scrollBehavior = ''; return; } const step = () => { if (Math.abs(v) < 0.02) { tabs.style.scrollBehavior = ''; return; } tabs.scrollLeft += v * 16; v *= 0.93; raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    tabs.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    tabs.addEventListener('dragstart', e => e.preventDefault()); }
  window.addEventListener('resize', upd);
  // la pestaña activa siempre a la vista
  const show = () => { const t = tabs.querySelector('.tab.on'); if (t) { const l = t.offsetLeft, r = l + t.offsetWidth; if (l < tabs.scrollLeft) tabs.scrollTo({ left: l - 30, behavior: 'smooth' }); else if (r > tabs.scrollLeft + tabs.clientWidth) tabs.scrollTo({ left: r - tabs.clientWidth + 30, behavior: 'smooth' }); } };
  new MutationObserver(() => { show(); setTimeout(upd, 350); }).observe(tabs, { attributes: true, subtree: true, attributeFilter: ['class'] });
  setTimeout(upd, 300); setTimeout(upd, 1500);
})();

/* ---------- barra lateral izquierda ajustable (Librería y Demo Real) ---------- */
(() => {
  const KEY = 'fgxSideW', MIN = 210, MAX = 600;
  let w = 0; try { w = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { /* sin almacenamiento */ }
  const sides = $$('.view > .side');
  const apply = x => { x = Math.max(MIN, Math.min(MAX, x)); sides.forEach(s => { s.style.width = x + 'px'; s.style.minWidth = x + 'px'; }); return x; };
  if (w) apply(w);
  sides.forEach(side => {
    const h = document.createElement('div'); h.className = 'rzh'; h.title = 'Arrastra para cambiar el ancho (doble clic: restablecer)'; side.after(h);
    h.onmousedown = e => {
      e.preventDefault(); const x0 = e.clientX, w0 = side.offsetWidth; h.classList.add('drag'); document.body.classList.add('resizing');
      const mv = ev => { w = apply(w0 + ev.clientX - x0); };
      const up = () => { h.classList.remove('drag'); document.body.classList.remove('resizing'); document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); try { localStorage.setItem(KEY, String(w)); } catch (e) { /* ok */ } };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    };
    h.ondblclick = () => { sides.forEach(s => { s.style.width = ''; s.style.minWidth = ''; }); w = 0; try { localStorage.removeItem(KEY); } catch (e) { /* ok */ } };
  });
})();

/* ---------- luces RGB (Seguimiento y Árbol): interruptor 💡 ---------- */
(function () {
  const get = () => { try { return localStorage.getItem('fgxLights') !== '0'; } catch (e) { return true; } };
  const apply = on => document.body.classList.toggle('nolights', !on);
  apply(get());
  document.addEventListener('click', e => { const b = e.target.closest('.ltBtn'); if (!b) return; const on = !get(); try { localStorage.setItem('fgxLights', on ? '1' : '0'); } catch (x) { /* ok */ } apply(on); toast(on ? '💡 Luces RGB encendidas' : '💡 Luces RGB apagadas'); });
})();

/* ---------- luces: cercanía del ratón (--p, --mx, --my) y desfase del láser (--o) ---------- */
(function () {
  const SEL = '#v-arbol .arRoot,#v-arbol .arN,#v-arbol .arL,#v-arbol .arCard,#v-arbol .arPri,#v-seg .plat div.on,#v-seg .sheets .sh.on,#v-seg #segTblW,#v-cop .cpnode,#v-cop .cprx,#v-cop .card,#v-cop .cpdet,.rcw .rc,.rcw .card';
  let mx = -1e4, my = -1e4, busy = false, last = [];
  const R = 170;
  function run() {
    busy = false;
    if (document.body.classList.contains('nolights')) return;
    const now = [];
    document.querySelectorAll(SEL).forEach(el => {
      const r = el.getBoundingClientRect();
      if (!r.width || r.bottom < -R || r.top > innerHeight + R) return;
      if (!el.dataset.lo) { el.dataset.lo = '1'; el.style.setProperty('--o', Math.floor(Math.random() * 360) + 'deg'); }
      const dx = Math.max(r.left - mx, 0, mx - r.right), dy = Math.max(r.top - my, 0, my - r.bottom);
      const d = Math.hypot(dx, dy), p = Math.max(0, 1 - d / R);
      if (p > 0 || el._p) {
        el.style.setProperty('--p', p.toFixed(3));
        el._p = p > 0;
      }
    });
  }
  document.addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; if (!busy) { busy = true; requestAnimationFrame(run); } }, { passive: true });
  document.addEventListener('mouseleave', () => { mx = my = -1e4; if (!busy) { busy = true; requestAnimationFrame(run); } });
})();
