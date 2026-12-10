// public/seguimiento.js — «Seguimiento» de sistemas: hojas tipo Excel, editables, con colores a mano.
// Se guarda en Drive, en una carpeta propia (seguimiento.json + copias/), elegida en ⚙.
(function () {
  const TEMPLATE = ['Parameters', 'Entry Indicadores', 'Price Indicadores', 'Nombre', 'El mejor WF', 'Fecha future', 'Avg.Trade Mes', 'Ret/DD Original', 'Ret/DD Opti.', 'SQN', 'Ratio (RR)', 'E.Chart', 'MAX DD', 'Comentarios'];
  const PAL = [['#18b4ff', 'Azul'], ['#2ee6a0', 'Verde'], ['#e6b84a', 'Dorado'], ['#ff9a3c', 'Naranja'], ['#ff5d78', 'Rojo'], ['#a97bff', 'Morado'], ['#8a97ab', 'Gris']];
  const S = { loaded: false, cfg: { configured: false, dir: '', seed: false }, data: null, mtime: 0, g: null, sid: null, sel: null, anchor: null, rowSel: false, dirty: false, conflict: false, saveT: null, stat: '', busy: false };
  const E = s => esc(String(s == null ? '' : s));
  const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const todayIso = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  const rgb = h => { const n = parseInt(String(h).replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const bgCss = h => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},.22)`; };
  const pn = v => { v = String(v == null ? '' : v).trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(v) ? parseFloat(v) : null; };
  const colIdx = (sh, re) => sh.cols.findIndex(c => re.test(c));
  const sheetOf = id => S.data && S.data.sheets.find(x => x.id === id);
  const PL = () => S.plat || 'mt4';
  const PS = () => S.data.sheets.filter(s => (s.plat || 'mt4') === PL());
  const groups = () => [...new Set(PS().map(s => s.group || 'Sin grupo'))];
  const sheetsOf = g => PS().filter(s => (s.group || 'Sin grupo') === g);
  const cur = () => (S.g === '*' ? null : sheetOf(S.sid));
  const rowEmpty = r => !r.v.some(x => String(x).trim());
  const SQN_C = v => { const x = pn(v); if (x === null) return ''; return x < 1.6 ? '#ff5d78' : x < 2 ? '#ff9a3c' : x < 2.5 ? '#e6b84a' : x < 3 ? '#7be0a0' : '#2ee6a0'; };

  /* ---------- carga y guardado ---------- */
  async function load() {
    try {
      const d = await api('/api/seguimiento');
      S.cfg = { configured: !!d.configured, dir: d.dir || '', seed: !!d.seed }; S.data = d.data || null; S.mtime = d.mtime || 0; S.conflict = false; S.dirty = false; S.stat = '';
    } catch (e) { S.cfg = { configured: false, dir: '', seed: false, err: e.message }; S.data = null; }
    S.loaded = true; fixSel();
  }
  function fixSel() {
    if (!S.data) return; const gs = groups();
    if (S.g !== '*' && !gs.includes(S.g)) S.g = gs[0] || '*';
    if (S.g !== '*') { const l = sheetsOf(S.g); if (!l.find(x => x.id === S.sid)) S.sid = l.length ? l[0].id : null; }
  }
  const setStat = (t, bad) => { S.stat = t; const el = document.getElementById('segStat'); if (el) { el.textContent = t; el.style.color = bad ? 'var(--red)' : t.startsWith('✔') ? 'var(--green)' : 'var(--dimmer)'; } };
  function touch(sh) { S.dirty = true; S.data.updated = todayIso(); if (sh) sh.upd = todayIso(); setStat('● sin guardar…'); clearTimeout(S.saveT); S.saveT = setTimeout(() => save(), 700); }
  async function save(force) {
    clearTimeout(S.saveT); if (!S.data || S.busy) { if (S.busy) S.saveT = setTimeout(() => save(force), 500); return; }
    S.busy = true; setStat('guardando…');
    try {
      const r = await api('/api/seguimiento', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: S.data, baseMtime: S.mtime, force: !!force }) });
      S.mtime = r.mtime; S.dirty = false; S.conflict = false; setStat('✔ guardado en Drive'); banner();
    } catch (e) {
      if (e.code === 'CHANGED') { S.conflict = true; setStat('⚠ el archivo cambió fuera', true); banner(); } else setStat('⚠ no se pudo guardar: ' + e.message, true);
    }
    S.busy = false;
  }
  window.addEventListener('pagehide', () => { if (S.dirty && S.data && !S.conflict) { try { fetch('/api/seguimiento', { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: S.data, baseMtime: S.mtime }) }); } catch (e) { /* ok */ } } });
  try { const q = localStorage.getItem('fgxSegPlat'); if (q === 'mt4' || q === 'mt5') S.plat = q; } catch (e) { /* ok */ }
  function banner() {
    const el = document.getElementById('segBan'); if (!el) return;
    el.innerHTML = S.conflict ? `<div class="bn err" style="margin:0 0 14px"><b>El archivo de Seguimiento cambió desde fuera</b> (otro ordenador o Drive terminó de sincronizar). Para no pisar nada, no he guardado.<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm p" id="segReload">Cargar la versión de Drive</button><button class="btn sm" id="segForce">Guardar la mía encima</button></div></div>` : '';
    const a = document.getElementById('segReload'), b = document.getElementById('segForce');
    if (a) a.onclick = async () => { await load(); shell(); toast('Cargada la versión de Drive.'); };
    if (b) b.onclick = () => { if (confirm('Se sobrescribe la versión de Drive con la que tienes aquí.\n\nSe guarda una copia del archivo actual en «copias» por si acaso. ¿Seguimos?')) save(true); };
  }

  /* ---------- pantalla ---------- */
  async function enter() {
    const el = $('#segmain'); if (!el) return;
    if (!S.loaded) el.innerHTML = '<div class="empty2">Cargando Seguimiento…</div>';
    if (!S.dirty) await load();
    if (!S.g) S.g = S.data ? groups()[0] || '*' : '*'; fixSel(); shell();
    if (S.pending) { const pd = S.pending; S.pending = null; focusRow(pd.id, pd.row); }
  }
  // Salta a una fila concreta: abre su grupo y hoja, la resalta y deja el cursor en la primera celda para escribir
  function focusRow(id, row) {
    const h = sheetOf(id); if (!h) return;
    const pl = h.plat || 'mt4'; if (PL() !== pl) { S.plat = pl; try { localStorage.setItem('fgxSegPlat', pl); } catch (e) { /* ok */ } }
    S.g = h.group || 'Sin grupo'; S.sid = h.id; S.sel = null; S.anchor = null; fixSel(); shell();
    const td = document.querySelector(`#segT td[data-r="${row}"][data-c="0"]`); if (!td) return;
    td.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { td.focus({ preventScroll: true }); } catch (e) { td.focus(); }
    const tr = td.parentElement; tr.classList.add('flashrow'); setTimeout(() => tr.classList.remove('flashrow'), 3000);
  }
  function goTo(id, row) { S.pending = { id, row }; }
  function empty(html) { $('#segmain').innerHTML = `<div class="sec">📒 Seguimiento de sistemas</div>${html}`; }
  function shell() {
    const el = $('#segmain'); if (!el) return;
    if (!S.cfg.configured) {
      empty(`<div class="box"><b class="gold">Falta elegir la carpeta de Seguimiento.</b><div class="hint" style="margin:8px 0 14px;line-height:1.6">Crea una carpeta nueva en tu Drive, solo para esto (por ejemplo «FGX Seguimiento»), y pega su ruta en ⚙ → «Seguimiento de sistemas». Ahí se guardan tus hojas y las copias diarias, separadas de todo lo demás.${S.cfg.err ? '<br><span style="color:var(--red)">' + E(S.cfg.err) + '</span>' : ''}</div><button class="btn p" id="segCfg">⚙ Abrir configuración</button></div>`);
      $('#segCfg').onclick = () => $('#gear').click(); return;
    }
    if (!S.cfg.dir) { empty('<div class="box"><b class="gold">No encuentro la carpeta de Seguimiento.</b></div>'); return; }
    if (!S.data) {
      empty(`<div class="box"><b>Carpeta lista:</b> <span style="font-family:var(--mono);font-size:12.5px">${E(S.cfg.dir)}</span><div class="hint" style="margin:10px 0 14px;line-height:1.6">Todavía no hay hojas guardadas en ella.</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">${S.cfg.seed ? '<button class="btn p" id="segSeed">📥 Importar mis sistemas del Excel (217 sistemas · 19 hojas)</button>' : ''}<button class="btn" id="segNew0">📄 Empezar vacío</button></div></div>`);
      const a = $('#segSeed'); if (a) a.onclick = async () => { a.disabled = true; a.textContent = 'Importando…'; try { const r = await api('/api/seguimiento/seed', { method: 'POST' }); S.data = r.data; S.mtime = r.mtime; S.g = groups()[0]; fixSel(); shell(); toast('✔ Importados tus sistemas. Ya se guardan solos en Drive.'); } catch (e) { toast('Error: ' + e.message); a.disabled = false; } };
      $('#segNew0').onclick = async () => { S.data = { version: 1, updated: todayIso(), sheets: [newSheet('Mi primera hoja', 'General', '', 'template')] }; S.g = 'General'; S.sid = S.data.sheets[0].id; touch(S.data.sheets[0]); shell(); };
      return;
    }
    const cnt = p => S.data.sheets.filter(s => (s.plat || 'mt4') === p).reduce((a, s) => a + s.rows.filter(r => !rowEmpty(r)).length, 0);
    const bar = `<div class="plat" id="segP">${['mt4', 'mt5'].map(p => `<div data-p="${p}" class="${PL() === p ? 'on' : ''}">SISTEMAS ${p.toUpperCase()} <b>${cnt(p)}</b></div>`).join('')}</div>`;
    const bindP = () => $$('#segP div').forEach(d => d.onclick = () => { if (d.dataset.p === PL()) return; S.plat = d.dataset.p; try { localStorage.setItem('fgxSegPlat', S.plat); } catch (e) { /* ok */ } S.g = groups()[0] || '*'; S.sel = null; S.anchor = null; S.sid = null; fixSel(); shell(); });
    if (!PS().length) {
      el.innerHTML = `<div class="sec">📒 Seguimiento de sistemas <span class="hint" id="segStat" style="margin-left:12px;text-transform:none;letter-spacing:0">${E(S.stat)}</span><button class="btn sm ltBtn" title="Luces RGB: encender / apagar">💡</button></div><div id="segBan"></div>${bar}<div class="box" style="text-align:center;padding:50px 20px"><div style="font-size:40px">📋</div><b style="display:block;font-size:16px;margin:8px 0">Aún no hay sistemas ${PL().toUpperCase()}</b><div class="hint" style="margin-bottom:16px">Crea tu primer grupo y hoja con las columnas de siempre.</div><button class="btn p" id="segNew1">＋ Nueva hoja ${PL().toUpperCase()}</button></div>`;
      bindP(); banner(); $('#segNew1').onclick = sheetForm; return;
    }
    const gs = groups(), all = PS().reduce((a, s) => a + s.rows.filter(r => !rowEmpty(r)).length, 0);
    el.innerHTML = `<div class="sec">📒 Seguimiento de sistemas <span class="hint" id="segStat" style="margin-left:12px;text-transform:none;letter-spacing:0">${E(S.stat)}</span><button class="btn sm ltBtn" title="Luces RGB: encender / apagar">💡</button></div><div id="segBan"></div>${bar}
      <div class="seg" id="segG" style="margin-bottom:12px"><div data-g="*" class="${S.g === '*' ? 'on' : ''}">Todos <small style="opacity:.6">${all}</small></div>${gs.map(g => `<div data-g="${E(g)}" class="${g === S.g ? 'on' : ''}">${E(g)} <small style="opacity:.6">${sheetsOf(g).reduce((a, s) => a + s.rows.filter(r => !rowEmpty(r)).length, 0)}</small></div>`).join('')}</div>
      <div id="segSheets"></div><div id="segHead"></div><div id="segKpi"></div><div id="segTool"></div><div id="segTblW"></div><div id="segLeg"></div>`;
    $$('#segG div').forEach(d => d.onclick = () => { S.g = d.dataset.g; S.sel = null; S.anchor = null; fixSel(); shell(); });
    bindP(); banner(); renderSheets(); renderHead(); renderKpi(); renderTool(); renderTable(); renderLegend();
  }
  function renderSheets() {
    const el = $('#segSheets'); if (!el) return;
    if (S.g === '*') { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="sheets">${sheetsOf(S.g).map(s => `<div class="sh ${s.id === S.sid ? 'on' : ''}" data-s="${s.id}">${s.color ? `<i class="sdot" style="background:${s.color}"></i>` : ''}${E(s.name)}<small style="opacity:.55;margin-left:6px">${s.rows.filter(r => !rowEmpty(r)).length}</small></div>`).join('')}<div class="sh plus" id="segAdd">＋ Nueva hoja</div></div>`;
    $$('#segSheets .sh[data-s]').forEach(d => d.onclick = () => { S.sid = d.dataset.s; S.sel = null; S.anchor = null; renderSheets(); renderHead(); renderKpi(); renderTool(); renderTable(); renderLegend(); });
    $('#segAdd').onclick = () => sheetForm();
  }
  function renderHead() {
    const el = $('#segHead'); if (!el) return; const sh = cur();
    if (!sh) { el.innerHTML = '<div class="hint" style="margin:0 0 12px">Vista de todos los sistemas, de solo lectura. Para escribir, elige un grupo y una hoja.</div>'; return; }
    el.innerHTML = `<div style="display:flex;align-items:center;gap:12px;margin:0 0 12px;flex-wrap:wrap"><h4 style="margin:0;font-size:16px;color:#fff">${E(sh.name)}</h4>${sh.note ? `<span class="hint">${E(sh.note)}</span>` : ''}<button class="btn sm" id="segMenu" style="margin-left:auto">⋯ Opciones de la hoja</button></div>`;
    $('#segMenu').onclick = e => menu(e.currentTarget, [['✏ Renombrar hoja', renameSheet], ['🏷 Cambiar grupo / nota', moveGroup], ['⧉ Duplicar hoja', dupSheet], ['← Mover a la izquierda', () => moveSheet(-1)], ['→ Mover a la derecha', () => moveSheet(1)], ['🎨 Color de la etiqueta', colorSheet], ['＋ Añadir columna', addCol], ['✎ Renombrar columna', renameCol], ['− Quitar columna', delCol], ['🗑 Borrar hoja', delSheet, true]]);
  }
  function stats(rows, cols, names) {
    const iN = cols.findIndex(c => /^nombre$/i.test(c)), iS = cols.findIndex(c => /^sqn$/i.test(c)), iR = cols.findIndex(c => /ret\/dd opti/i.test(c)); let n = 0, best = null, bn = '', rs = 0, rc = 0;
    rows.forEach(r => { if (rowEmpty(r)) return; n++; const v = iS >= 0 ? pn(r.v[iS]) : null; if (v !== null && (best === null || v > best)) { best = v; bn = iN >= 0 ? r.v[iN] : ''; } const q = iR >= 0 ? pn(r.v[iR]) : null; if (q !== null) { rs += q; rc++; } });
    return { n, best, bn, avg: rc ? rs / rc : null };
  }
  function renderKpi() {
    const el = $('#segKpi'); if (!el) return; const sh = cur(); let n, best, bn, avg, upd;
    if (sh) { ({ n, best, bn, avg } = stats(sh.rows, sh.cols)); upd = sh.upd || S.data.updated; } else { n = 0; let bs = null, a = 0, ac = 0; PS().forEach(s => { const q = stats(s.rows, s.cols); n += q.n; if (q.best !== null && (bs === null || q.best > bs.best)) bs = { best: q.best, bn: q.bn }; if (q.avg !== null) { a += q.avg * q.n; ac += q.n; } }); best = bs ? bs.best : null; bn = bs ? bs.bn : ''; avg = ac ? a / ac : null; upd = S.data.updated; }
    el.innerHTML = `<div class="kp"><div class="card"><div class="k">SISTEMAS</div><div class="v">${n}</div><div class="s">${sh ? 'en esta hoja' : 'en todas las hojas'}</div></div><div class="card"><div class="k">MEJOR SQN</div><div class="v" style="color:${best === null ? 'inherit' : SQN_C(best)}">${best === null ? '—' : f(best, 2)}</div><div class="s">${E(bn || '')}</div></div><div class="card"><div class="k">RET/DD OPTI. PROMEDIO</div><div class="v" style="color:var(--gold)">${avg === null ? '—' : f(avg, 1)}</div><div class="s">de ${n} sistemas</div></div><div class="card"><div class="k">ACTUALIZADO</div><div class="v" style="font-size:20px">${upd ? dm(upd) : '—'}</div><div class="s" id="segSt2">${S.dirty ? 'sin guardar…' : 'guardado en Drive ✔'}</div></div></div>`;
  }
  function renderTool() {
    const el = $('#segTool'); if (!el) return; const sh = cur();
    if (!sh) { el.innerHTML = '<div class="tb"><button class="btn sm" id="segExp">⬇ Exportar Excel</button><button class="btn sm" id="segBk">🕘 Copias</button></div>'; }
    else el.innerHTML = `<div class="tb"><button class="btn sm" id="segAddR">＋ Fila</button><button class="btn sm" id="segUp" title="Subir la fila seleccionada">↑</button><button class="btn sm" id="segDn" title="Bajar la fila seleccionada">↓</button><button class="btn sm" id="segDel" title="Borrar las filas seleccionadas">🗑 Fila</button>
      <span class="paint" id="segPaint"><span class="hint">Fondo</span>${PAL.map(([c, n]) => `<i class="sw" data-k="bg" data-c="${c}" title="Fondo ${n}" style="background:${c}"></i>`).join('')}<i class="sw clr" data-k="bg" data-c="" title="Quitar fondo">✕</i><span class="hint" style="margin-left:8px">Texto</span>${PAL.map(([c, n]) => `<i class="sw tx" data-k="fg" data-c="${c}" title="Texto ${n}" style="color:${c}">A</i>`).join('')}<i class="sw clr" data-k="fg" data-c="" title="Quitar color de texto">✕</i></span>
      <span style="margin-left:auto;display:flex;gap:8px"><button class="btn sm" id="segExp">⬇ Exportar Excel</button><button class="btn sm" id="segBk">🕘 Copias</button></span></div>
      <div class="hint" style="margin:-4px 0 10px">Escribe en cualquier celda · Enter baja · Tab avanza · Alt+Enter salto de línea · Ctrl+V pega filas desde Excel · clic en el nº de fila para elegirla · Shift+clic para varias celdas</div>`;
    const x = $('#segExp'); if (x) x.onclick = exportXlsx; const b = $('#segBk'); if (b) b.onclick = backups;
    if (!sh) return;
    $('#segAddR').onclick = () => addRow(); $('#segUp').onclick = () => moveRows(-1); $('#segDn').onclick = () => moveRows(1); $('#segDel').onclick = delRows;
    $$('#segPaint .sw').forEach(i => { i.onmousedown = e => { e.preventDefault(); paint(i.dataset.k, i.dataset.c); }; });
  }

  /* ---------- tabla ---------- */
  const COLW = h => (/coment/i.test(h) ? 430 : /^parameters$/i.test(h) ? 270 : /entry/i.test(h) ? 200 : /price/i.test(h) ? 150 : /e\.chart/i.test(h) ? 230 : /^nombre$/i.test(h) ? 100 : /fecha/i.test(h) ? 100 : 82);
  function tdHtml(sh, r, c, real) {
    const row = real ? sh.rows[r] : null, v = row ? row.v[c] : '', st = styleOf(sh, row, c);
    return `<td contenteditable="true" spellcheck="false" data-r="${r}" data-c="${c}" style="${st}">${E(v)}</td>`;
  }
  function styleOf(sh, row, c) {
    if (!row) return ''; let bg = (row.bg && (row.bg[c] || row.bg.r)) || '', fg = (row.fg && (row.fg[c] || row.fg.r)) || '';
    if (!fg && /^sqn$/i.test(sh.cols[c])) { const q = SQN_C(row.v[c]); if (q) fg = q + ';font-weight:700'; }
    return (bg ? `background:${bgCss(bg)};` : '') + (fg ? `color:${fg};` : '');
  }
  function trHtml(sh, r) {
    const real = r < sh.rows.length && true, row = sh.rows[r];
    return `<tr data-r="${r}" class="${row ? '' : 'emp'}"><td class="rn" data-rn="${r}">${r + 1}</td>${sh.cols.map((_, c) => tdHtml(sh, r, c, !!row)).join('')}</tr>`;
  }
  function renderTable(keep) {
    const el = $('#segTblW'); if (!el) return; const sh = cur(); let sc = null; const old = el.querySelector('.stw'); if (old && keep) sc = [old.scrollLeft, old.scrollTop];
    if (!sh) { renderAllRows(el); return; }
    const n = sh.rows.length + 3;
    el.innerHTML = `<div class="box stw" style="padding:0"><table class="st" id="segT"><thead><tr><th class="rn">#</th>${sh.cols.map((c, i) => `<th data-h="${i}" style="min-width:${COLW(c)}px" title="Doble clic para renombrar">${E(c)}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: n }, (_, r) => trHtml(sh, r)).join('')}</tbody></table></div>`;
    const w = el.querySelector('.stw'); if (sc) { w.scrollLeft = sc[0]; w.scrollTop = sc[1]; }
    bindTable(sh); applySel();
  }
  function renderAllRows(el) {
    const names = []; PS().forEach(s => s.cols.forEach(c => { if (!names.includes(c)) names.push(c); }));
    let body = ''; PS().forEach(s => s.rows.forEach((r, ri) => { if (rowEmpty(r)) return; body += `<tr><td class="rn" style="white-space:nowrap">${E(s.group || '')}</td><td style="white-space:nowrap;color:var(--blue)">${E(s.name)}</td>${names.map(nm => { const c = s.cols.indexOf(nm); return `<td style="${c >= 0 ? styleOf(s, r, c) : ''}">${c >= 0 ? E(r.v[c]) : ''}</td>`; }).join('')}</tr>`; }));
    el.innerHTML = `<div class="box stw" style="padding:0"><table class="st"><thead><tr><th>Grupo</th><th>Hoja</th>${names.map(c => `<th style="min-width:${COLW(c)}px">${E(c)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  const cellAt = (r, c) => document.querySelector(`#segT td[data-r="${r}"][data-c="${c}"]`);
  const focusCell = (r, c) => { const td = cellAt(r, c); if (td) { td.focus(); const s = window.getSelection(), g = document.createRange(); g.selectNodeContents(td); g.collapse(false); s.removeAllRanges(); s.addRange(g); } };
  function realize(sh, r) {   // convierte filas fantasma en filas reales hasta la r y mantiene 3 fantasma debajo
    let ch = false; while (sh.rows.length <= r) { sh.rows.push({ v: sh.cols.map(() => '') }); ch = true; }
    if (!ch) return; const tb = document.querySelector('#segT tbody'); if (!tb) return;
    tb.querySelectorAll('tr.emp').forEach(tr => { if (+tr.dataset.r < sh.rows.length) tr.classList.remove('emp'); });
    let last = tb.querySelectorAll('tr').length; while (last < sh.rows.length + 3) { tb.insertAdjacentHTML('beforeend', trHtml(sh, last)); last++; }
  }
  function setVal(sh, r, c, val) {
    if (r >= sh.rows.length) { if (!val) return false; realize(sh, r); }
    const row = sh.rows[r]; if (row.v[c] === val) return false; row.v[c] = val; touch(sh); return true;
  }
  const txt = td => td.innerText.replace(/\n$/, '');
  function bindTable(sh) {
    const t = $('#segT'); if (!t) return;
    t.addEventListener('input', e => { const td = e.target.closest('td[data-c]'); if (!td) return; setVal(sh, +td.dataset.r, +td.dataset.c, txt(td)); });
    t.addEventListener('focusin', e => { const td = e.target.closest('td[data-c]'); if (!td) return; if (!S.shiftPick) { S.sel = { r0: +td.dataset.r, c0: +td.dataset.c, r1: +td.dataset.r, c1: +td.dataset.c }; S.anchor = { r: +td.dataset.r, c: +td.dataset.c }; S.rowSel = false; applySel(); } });
    t.addEventListener('focusout', e => { const td = e.target.closest('td[data-c]'); if (!td) return; const r = +td.dataset.r, c = +td.dataset.c, row = sh.rows[r]; if (row) { td.setAttribute('style', styleOf(sh, row, c)); } renderKpi(); renderSheetsCounts(); });
    t.addEventListener('mousedown', e => {
      const rn = e.target.closest('td.rn[data-rn]');
      if (rn) { e.preventDefault(); const r = +rn.dataset.rn; if (e.shiftKey && S.anchor) { S.sel = { r0: Math.min(S.anchor.r, r), r1: Math.max(S.anchor.r, r), c0: 0, c1: sh.cols.length - 1 }; } else { S.anchor = { r, c: 0 }; S.sel = { r0: r, r1: r, c0: 0, c1: sh.cols.length - 1 }; } S.rowSel = true; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); applySel(); return; }
      const td = e.target.closest('td[data-c]'); if (td && e.shiftKey && S.anchor) { e.preventDefault(); const r = +td.dataset.r, c = +td.dataset.c; S.sel = { r0: Math.min(S.anchor.r, r), r1: Math.max(S.anchor.r, r), c0: Math.min(S.anchor.c, c), c1: Math.max(S.anchor.c, c) }; S.rowSel = false; applySel(); }
    });
    t.addEventListener('keydown', e => {
      const td = e.target.closest('td[data-c]'); if (!td) return; const r = +td.dataset.r, c = +td.dataset.c;
      if (e.key === 'Enter') { e.preventDefault(); if (e.altKey) { document.execCommand('insertText', false, '\n'); return; } const nr = e.shiftKey ? Math.max(0, r - 1) : r + 1; if (cellAt(nr, c)) focusCell(nr, c); else td.blur(); }
      else if (e.key === 'Escape') { td.blur(); }
    });
    t.addEventListener('paste', e => {
      const td = e.target.closest('td[data-c]'); if (!td) return; e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text/plain'); if (!text) return;
      const m = parseTsv(text);
      if (m.length === 1 && m[0].length === 1) { document.execCommand('insertText', false, m[0][0]); return; }
      const r0 = +td.dataset.r, c0 = +td.dataset.c; let n = 0;
      m.forEach((line, i) => line.forEach((v, j) => { if (c0 + j < sh.cols.length) { if (r0 + i >= sh.rows.length) realize(sh, r0 + i); sh.rows[r0 + i].v[c0 + j] = v; n++; } }));
      touch(sh); renderTable(true); renderKpi(); renderSheetsCounts(); toast(`Pegadas ${m.length} filas.`);
    });
    t.addEventListener('copy', e => {
      const s = S.sel; if (!s || (s.r0 === s.r1 && s.c0 === s.c1)) return; const lines = [];
      for (let r = s.r0; r <= s.r1; r++) { const row = sh.rows[r]; lines.push(sh.cols.slice(s.c0, s.c1 + 1).map((_, j) => csvCell(row ? row.v[s.c0 + j] : '')).join('\t')); }
      e.clipboardData.setData('text/plain', lines.join('\n')); e.preventDefault();
    });
    t.querySelectorAll('th[data-h]').forEach(h => h.ondblclick = () => renameCol(+h.dataset.h));
  }
  const csvCell = v => { v = String(v == null ? '' : v); return /[\t\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  function parseTsv(s) {
    s = s.replace(/\r\n?/g, '\n'); if (s.endsWith('\n')) s = s.slice(0, -1);
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"' && cur === '') q = true;
      else if (ch === '\t') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    row.push(cur); rows.push(row); return rows;
  }
  function renderSheetsCounts() { const sh = cur(); if (!sh) return; const d = document.querySelector(`#segSheets .sh[data-s="${sh.id}"] small`); if (d) d.textContent = sh.rows.filter(r => !rowEmpty(r)).length; const st = $('#segSt2'); if (st) st.textContent = S.dirty ? 'sin guardar…' : 'guardado en Drive ✔'; }
  function applySel() {
    $$('#segT .selc').forEach(x => x.classList.remove('selc')); $$('#segT td.rn.on').forEach(x => x.classList.remove('on')); const s = S.sel; if (!s) return;
    for (let r = s.r0; r <= s.r1; r++) { const rn = document.querySelector(`#segT td.rn[data-rn="${r}"]`); if (rn && S.rowSel) rn.classList.add('on'); for (let c = s.c0; c <= s.c1; c++) { const td = cellAt(r, c); if (td && (s.r0 !== s.r1 || s.c0 !== s.c1 || S.rowSel)) td.classList.add('selc'); } }
  }

  /* ---------- acciones de filas y colores ---------- */
  function paint(kind, color) {
    const sh = cur(), s = S.sel; if (!sh || !s) { toast('Primero elige una celda, varias celdas o una fila (clic en su número).'); return; }
    const full = S.rowSel || (s.c0 === 0 && s.c1 === sh.cols.length - 1 && s.r0 !== s.r1);
    for (let r = s.r0; r <= s.r1; r++) {
      const row = sh.rows[r]; if (!row) continue; row[kind] = row[kind] || {};
      if (full) { if (color) row[kind].r = color; else delete row[kind].r; for (let c = 0; c < sh.cols.length; c++) delete row[kind][c]; }
      else {
        if (!color && row[kind].r) { const rc = row[kind].r; delete row[kind].r; for (let c = 0; c < sh.cols.length; c++) if (!row[kind][c]) row[kind][c] = rc; }
        for (let c = s.c0; c <= s.c1; c++) { if (color) row[kind][c] = color; else delete row[kind][c]; }
      }
      if (!Object.keys(row[kind]).filter(k => row[kind][k]).length) delete row[kind]; else Object.keys(row[kind]).forEach(k => { if (!row[kind][k]) delete row[kind][k]; });
      const tr = document.querySelector(`#segT tr[data-r="${r}"]`); if (tr) sh.cols.forEach((_, c) => { const td = cellAt(r, c); if (td) td.setAttribute('style', styleOf(sh, row, c)); });
    }
    touch(sh); applySel();
  }
  const selRows = () => { const s = S.sel; return s ? [s.r0, Math.min(s.r1, (cur() ? cur().rows.length : 0) - 1)] : null; };
  function addRow() { const sh = cur(); if (!sh) return; const at = S.sel ? Math.min(S.sel.r1 + 1, sh.rows.length) : sh.rows.length; sh.rows.splice(at, 0, { v: sh.cols.map(() => '') }); S.sel = { r0: at, r1: at, c0: 0, c1: sh.cols.length - 1 }; S.anchor = { r: at, c: 0 }; S.rowSel = true; touch(sh); renderTable(true); renderKpi(); renderSheetsCounts(); }
  function moveRows(d) {
    const sh = cur(), rr = selRows(); if (!sh || !rr || rr[1] < rr[0]) { toast('Elige primero una fila (clic en su número).'); return; } const [a, b] = rr;
    if (d < 0 && a === 0 || d > 0 && b >= sh.rows.length - 1) return;
    const blk = sh.rows.splice(a, b - a + 1); sh.rows.splice(a + d, 0, ...blk); S.sel = { ...S.sel, r0: S.sel.r0 + d, r1: S.sel.r1 + d }; S.anchor = { r: S.sel.r0, c: 0 }; touch(sh); renderTable(true);
  }
  function delRows() {
    const sh = cur(), rr = selRows(); if (!sh || !rr || rr[1] < rr[0]) { toast('Elige primero una fila (clic en su número).'); return; } const [a, b] = rr, k = b - a + 1;
    const filled = sh.rows.slice(a, b + 1).filter(r => !rowEmpty(r)).length;
    if (filled && !confirm(`¿Borrar ${k === 1 ? 'esta fila' : k + ' filas'}${filled ? ' (' + filled + ' con datos)' : ''}?\n\nSe guarda una copia diaria en «copias» por si te arrepientes.`)) return;
    sh.rows.splice(a, k); S.sel = null; S.anchor = null; touch(sh); renderTable(true); renderKpi(); renderSheetsCounts(); renderSheets();
  }

  /* ---------- hojas ---------- */
  function newSheet(name, group, note, tpl, from) {
    const base = { id: uid(), name, group, plat: PL(), note: note || '', color: '', cols: [...TEMPLATE], rows: [], upd: todayIso() };
    if (tpl === 'blank') base.cols = ['Columna 1', 'Columna 2', 'Columna 3', 'Columna 4', 'Columna 5'];
    if (tpl === 'copy' && from) { base.cols = [...from.cols]; base.rows = JSON.parse(JSON.stringify(from.rows)); }
    return base;
  }
  function ask(title, fields, ok) {
    modal(`<h3>${E(title)}</h3>${fields.map((f2, i) => `<div class="row"><label class="fl">${E(f2.label)}</label>${f2.type === 'select' ? `<select class="in" id="ask${i}">${f2.options.map(o => `<option value="${E(o[0])}" ${o[0] === f2.value ? 'selected' : ''}>${E(o[1])}</option>`).join('')}</select>` : `<input class="in" id="ask${i}" value="${E(f2.value || '')}" ${f2.list ? `list="askl${i}"` : ''} placeholder="${E(f2.ph || '')}">${f2.list ? `<datalist id="askl${i}">${f2.list.map(o => `<option value="${E(o)}">`).join('')}</datalist>` : ''}`}${f2.hint ? `<div class="hint">${f2.hint}</div>` : ''}</div>`).join('')}<div style="display:flex;gap:10px;margin-top:16px"><button class="btn p" id="askOk">Aceptar</button><button class="btn" id="askNo">Cancelar</button></div>`, 'narrow');
    const go2 = () => { const v = fields.map((_, i) => $('#ask' + i).value); if (ok(v) !== false) closeModal(); };
    $('#askOk').onclick = go2; $('#askNo').onclick = closeModal; const f0 = $('#ask0'); if (f0) { f0.focus(); f0.onkeydown = e => { if (e.key === 'Enter') go2(); }; }
  }
  function sheetForm() {
    const gs = groups();
    ask('＋ Nueva hoja', [{ label: 'Nombre de la hoja', ph: 'Ej.: NASDAQ M15 Largos' }, { label: 'Grupo (elige uno o escribe uno nuevo)', value: S.g !== '*' ? S.g : '', list: gs }, { label: 'Nota (opcional)', ph: 'Ej.: TIMEFRAME 15 MIN · DIRECCIÓN LARGOS' }, { label: 'Empezar con', type: 'select', value: 'template', options: [['template', 'Mis columnas de siempre (14)'], ['blank', 'Hoja en blanco (5 columnas)'], ...S.data.sheets.map(s => [s.id, 'Copia de «' + s.name + '»' + ((s.plat || 'mt4') !== PL() ? ' (' + (s.plat || 'mt4').toUpperCase() + ')' : '')])] }], v => {
      const name = v[0].trim(), group = v[1].trim() || 'General'; if (!name) { toast('Escribe un nombre.'); return false; }
      const from = sheetOf(v[3]), sh = newSheet(name, group, v[2].trim(), from ? 'copy' : v[3], from); S.data.sheets.push(sh); S.g = group; S.sid = sh.id; touch(sh); shell();
    });
  }
  function renameSheet() { const sh = cur(); ask('✏ Renombrar hoja', [{ label: 'Nombre', value: sh.name }], v => { if (!v[0].trim()) return false; sh.name = v[0].trim(); touch(sh); renderSheets(); renderHead(); }); }
  function moveGroup() { const sh = cur(); ask('🏷 Grupo y nota', [{ label: 'Grupo', value: sh.group, list: groups() }, { label: 'Nota', value: sh.note }], v => { sh.group = v[0].trim() || 'General'; sh.note = v[1].trim(); touch(sh); S.g = sh.group; shell(); }); }
  function dupSheet() { const sh = cur(), c = JSON.parse(JSON.stringify(sh)); c.id = uid(); c.name = sh.name + ' (copia)'; const i = S.data.sheets.indexOf(sh); S.data.sheets.splice(i + 1, 0, c); S.sid = c.id; touch(c); shell(); toast('Hoja duplicada.'); }
  function moveSheet(d) { const sh = cur(), l = S.data.sheets, grp = sheetsOf(S.g), gi = grp.indexOf(sh), o = grp[gi + d]; if (!o) return; const a = l.indexOf(sh), b = l.indexOf(o); l[a] = o; l[b] = sh; touch(sh); renderSheets(); }
  function colorSheet() { ask('🎨 Color de la etiqueta', [{ label: 'Color', type: 'select', value: cur().color || '', options: [['', 'Sin color'], ...PAL.map(p => [p[0], p[1]])] }], v => { cur().color = v[0]; touch(cur()); renderSheets(); }); }
  function delSheet() {
    const sh = cur(), n = sh.rows.filter(r => !rowEmpty(r)).length;
    if (!confirm(`¿Borrar la hoja «${sh.name}»${n ? ' con ' + n + ' sistemas' : ''}?\n\nSe guarda una copia diaria en «copias» por si te arrepientes.`)) return;
    S.data.sheets = S.data.sheets.filter(x => x !== sh); S.sid = null; touch(); fixSel(); shell();
  }
  function addCol() { const sh = cur(); ask('＋ Añadir columna', [{ label: 'Nombre de la columna' }], v => { if (!v[0].trim()) return false; sh.cols.push(v[0].trim()); sh.rows.forEach(r => r.v.push('')); touch(sh); renderTable(true); }); }
  function renameCol(i) {
    const sh = cur(); if (!sh) return;
    const go3 = k => ask('✎ Renombrar columna', [{ label: 'Nuevo nombre', value: sh.cols[k] }], v => { if (!v[0].trim()) return false; sh.cols[k] = v[0].trim(); touch(sh); renderTable(true); renderKpi(); });
    if (i !== undefined) return go3(i);
    ask('✎ Renombrar columna', [{ label: 'Columna', type: 'select', value: '0', options: sh.cols.map((c, k) => [String(k), c]) }], v => { setTimeout(() => go3(+v[0]), 0); });
  }
  function delCol() {
    const sh = cur(); ask('− Quitar columna', [{ label: 'Columna', type: 'select', value: String(sh.cols.length - 1), options: sh.cols.map((c, k) => [String(k), c]) }], v => {
      const k = +v[0], n = sh.rows.filter(r => String(r.v[k] || '').trim()).length;
      if (sh.cols.length <= 1) { toast('La hoja necesita al menos una columna.'); return false; }
      if (!confirm(`¿Quitar la columna «${sh.cols[k]}»${n ? ' (tiene ' + n + ' celdas con datos)' : ''}?`)) return false;
      sh.cols.splice(k, 1); sh.rows.forEach(r => { r.v.splice(k, 1); if (r.bg || r.fg) ['bg', 'fg'].forEach(q => { if (!r[q]) return; const o = {}; Object.keys(r[q]).forEach(x => { if (x === 'r') o.r = r[q].r; else if (+x < k) o[x] = r[q][x]; else if (+x > k) o[+x - 1] = r[q][x]; }); r[q] = o; }); }); S.sel = null; touch(sh); renderTable(true);
    });
  }
  function menu(anchor, items) {
    document.getElementById('segPop') && document.getElementById('segPop').remove(); const m = document.createElement('div'); m.id = 'segPop'; m.className = 'segpop';
    m.innerHTML = items.map((it, i) => `<div data-i="${i}" style="${it[2] ? 'color:var(--red)' : ''}">${it[0]}</div>`).join(''); document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(); m.style.top = r.bottom + 6 + 'px'; m.style.left = Math.max(8, Math.min(window.innerWidth - 230, r.right - 220)) + 'px';
    m.onclick = e => { const d = e.target.closest('[data-i]'); if (!d) return; m.remove(); items[+d.dataset.i][1](); };
    setTimeout(() => { const off = ev => { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', off, true); } }; document.addEventListener('mousedown', off, true); }, 0);
  }

  /* ---------- exportar, copias, leyenda ---------- */
  async function exportXlsx() {
    try {
      const r = await fetch('/api/seguimiento/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: Object.assign({}, S.data, { sheets: PS() }) }) });
      if (!r.ok) throw new Error('Error ' + r.status); const b = await r.blob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'Seguimiento_de_Sistemas_' + PL().toUpperCase() + '.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { toast('No se pudo exportar: ' + e.message); }
  }
  async function backups() {
    modal('<h3>🕘 Copias de Seguimiento</h3><div class="ms">Cargando…</div>', 'narrow');
    try {
      const d = await api('/api/seguimiento/backups');
      $('#mp').innerHTML = `<div class="mx" id="mxx">✕</div><h3>🕘 Copias de Seguimiento</h3><div class="ms">La app guarda una copia al día (las últimas 30) y otra antes de restaurar. Restaurar no borra nada: antes se guarda el estado actual.</div>${d.list.length ? d.list.map(x => `<div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)"><div style="flex:1"><b style="font-family:var(--mono);font-size:12.5px">${E(x.name.replace(/^seguimiento_|\.json$/g, ''))}</b><small style="display:block;color:var(--dimmer)">${x.sheets} hojas · ${x.rows} filas · ${Math.round(x.size / 1024)} KB</small></div><button class="btn sm" data-bk="${E(x.name)}">Restaurar</button></div>`).join('') : '<div class="empty2">Aún no hay copias. Se crea la primera al guardar mañana (o al siguiente cambio de día).</div>'}`;
      $('#mxx').onclick = closeModal;
      $$('#mp [data-bk]').forEach(b => b.onclick = async () => { if (!confirm('Se vuelve a la copia «' + b.dataset.bk + '». Antes se guarda el estado actual. ¿Seguimos?')) return; try { const r = await api('/api/seguimiento/restore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: b.dataset.bk }) }); S.data = r.data; S.mtime = r.mtime; S.dirty = false; S.conflict = false; fixSel(); closeModal(); shell(); toast('✔ Copia restaurada.'); } catch (e) { toast('Error: ' + e.message); } });
    } catch (e) { $('#mp').innerHTML = `<div class="mx" id="mxx">✕</div><h3>🕘 Copias</h3><div class="ms">${E(e.message)}</div>`; $('#mxx').onclick = closeModal; }
  }
  function renderLegend() {
    const el = $('#segLeg'); if (!el) return;
    el.innerHTML = `<div class="lg hint" style="margin-top:12px"><span style="color:#ff5d78">● &lt;1,6 Pobre</span><span style="color:#ff9a3c">● 1,6–2 Regular</span><span style="color:#e6b84a">● 2–2,5 Bueno</span><span style="color:#7be0a0">● 2,5–3 Muy bueno</span><span style="color:#2ee6a0">● &gt;3 Excelente</span></div>
      <details style="margin-top:8px"><summary class="hint" style="cursor:pointer">📖 Leyenda de E.Chart y MAX DD (de tu Excel original)</summary><div class="hint" style="margin-top:8px;line-height:1.8"><b style="color:#fff">E.Chart (Original vs Optimizada)</b> · <span style="color:var(--green)">Excelente</span>: diferencia clara entre original y optimizada · <span style="color:var(--gold)">Medio</span>: bear en adelante · <span style="color:var(--red)">Malo</span>: no hay clara diferencia.<br><b style="color:#fff">MAX DD</b> · <span style="color:var(--green)">Excelente</span>: menor a bear market · <span style="color:var(--gold)">Medio</span>: en bear market · <span style="color:var(--red)">Malo</span>: cercano.</div></details>`;
  }

  window.seg = { enter, goTo, _t: { S, parseTsv } };
})();
