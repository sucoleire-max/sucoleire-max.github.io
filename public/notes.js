// public/notes.js — Block de notas: pestaña «Notas» + botón flotante 📝 para apuntar rápido desde cualquier pestaña.
// Se guarda solo en notas.json (carpeta de la Librería, Drive). Una sola lista para MT4 y MT5.
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const N = { notes: [], sel: null, q: '', tag: '', loaded: false, noLib: false, st: 'ok', saveT: null, del: [], opts: null };
  const uid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ago = t => { const d = Date.now() - t, m = Math.floor(d / 60000); if (m < 1) return 'ahora'; if (m < 60) return 'hace ' + m + ' min'; const h = Math.floor(m / 60); if (h < 24) return 'hace ' + h + ' h'; const dt = new Date(t); return dt.getDate() + '/' + (dt.getMonth() + 1) + '/' + String(dt.getFullYear()).slice(2); };
  const sorted = () => N.notes.slice().sort((a, b) => (b.pin - a.pin) || (b.updated - a.updated));
  const cur = () => N.notes.find(n => n.id === N.sel) || null;
  const title = n => n.title.trim() || (n.text.trim().split('\n')[0] || '').slice(0, 60) || 'Sin título';

  /* ---------- guardado ---------- */
  function setSt(s) { N.st = s; const e = $('#ntSt'); if (e) e.innerHTML = stTxt(); }
  const stTxt = () => (N.st === 'saving' ? '<span style="color:var(--gold)">⏳ Guardando…</span>' : N.st === 'err' ? '<span class="neg">⚠ No se pudo guardar</span>' : '<span class="pos">✔ Guardado</span>');
  function queue() { setSt('saving'); clearTimeout(N.saveT); N.saveT = setTimeout(flush, 600); }
  function flush() { clearTimeout(N.saveT); N.saveT = null; const p = doFlush(); N.flight = p; p.then(() => { if (N.flight === p) N.flight = null; }); return p; }
  async function doFlush() {
    const del = N.del.slice();
    try {
      const r = await fetch('/api/notes', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notes: N.notes, deleted: del }) }), j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
      N.del = N.del.filter(x => !del.includes(x)); if (!N.saveT) setSt('ok');
      if (Array.isArray(j.notes)) { const ids = new Set(N.notes.map(n => n.id)); j.notes.forEach(n => { if (!ids.has(n.id) && !N.del.includes(n.id)) N.notes.push(n); }); }   // notas que llegaron desde otro ordenador
    } catch (e) { setSt('err'); if (window.toast) toast('⚠ Notas: ' + e.message); }
  }
  async function load(force) {
    if (N.loaded && !force) return;
    if (N.flight) { try { await N.flight; } catch (e) { /* ya avisado */ } }
    try {
      const j = await (await fetch('/api/notes')).json(), disk = (j.notes || []).map(n => ({ pin: false, tags: [], links: [], text: '', title: '', ...n }));
      if (!N.loaded) N.notes = disk;
      else { const by = new Map(N.notes.map(n => [n.id, n])); disk.forEach(d => { const l = by.get(d.id); if (!l) { if (!N.del.includes(d.id)) N.notes.push(d); } else if (d.updated > l.updated) Object.assign(l, d); }); }   // se mezcla: nunca se pierde lo escrito aquí
      N.noLib = !!j.noLib; N.loaded = true;
    } catch (e) { N.loaded = true; }
    if (!N.sel || !cur()) N.sel = sorted()[0] ? sorted()[0].id : null;
  }
  async function options() {
    if (N.opts) return N.opts; const o = [];
    for (const p of ['mt4', 'mt5']) {
      const pre = p === 'mt5' ? '/api/mt5' : '/api';
      try { const l = await (await fetch(pre + '/library')).json(); (Array.isArray(l) ? l : []).forEach(x => { if (!x.error && x.num) o.push({ t: 'ea', p, id: String(x.num).replace(/\./g, '_'), n: '', label: '📚 ' + String(x.num).replace(/_/g, '.') + ' · ' + p.toUpperCase() }); }); } catch (e) { /* sin librería */ }
      try { const j = await (await fetch(pre + '/portfolios')).json(); (j.portfolios || []).forEach(x => o.push({ t: 'pf', p, id: x.id, n: x.name, label: '💼 ' + x.name + ' · ' + p.toUpperCase() })); } catch (e) { /* sin portafolios */ }
    }
    N.opts = o; return o;
  }

  /* ---------- operaciones ---------- */
  function add(init) { const n = { id: uid(), title: '', text: '', tags: [], pin: false, links: [], created: Date.now(), updated: Date.now(), ...(init || {}) }; N.notes.push(n); N.sel = n.id; queue(); return n; }
  function touch(n) { n.updated = Date.now(); queue(); }
  function remove(id) { N.notes = N.notes.filter(n => n.id !== id); N.del.push(id); if (N.sel === id) N.sel = sorted()[0] ? sorted()[0].id : null; queue(); }

  /* ---------- pantalla ---------- */
  function allTags() { const m = {}; N.notes.forEach(n => n.tags.forEach(t => { m[t] = (m[t] || 0) + 1; })); return Object.keys(m).sort((a, b) => m[b] - m[a]); }
  function filtered() { const q = N.q.toLowerCase().trim(); return sorted().filter(n => (!N.tag || n.tags.includes(N.tag)) && (!q || (n.title + ' ' + n.text + ' ' + n.tags.join(' ') + ' ' + n.links.map(l => l.id + ' ' + l.n).join(' ')).toLowerCase().includes(q))); }
  function paint() {
    const el = $('#nmain'); if (!el) return;
    if (!N.loaded) { el.innerHTML = '<div class="empty"><h3>Notas</h3>Cargando…</div>'; return; }
    const tags = allTags(), list = filtered(), n = cur();
    el.innerHTML = `<div class="hd"><div><div class="title">📝 Notas</div><div class="subrow"><span class="pill b">${N.notes.length} ${N.notes.length === 1 ? 'nota' : 'notas'}</span><span class="pill">Se guardan solas en la carpeta de la Librería (Drive)</span><span id="ntSt">${stTxt()}</span></div></div></div>
    ${N.noLib ? '<div class="bn warn" style="margin-bottom:12px">No hay carpeta de Librería configurada: las notas no se podrán guardar. Elígela en ⚙ Configuración.</div>' : ''}
    <div class="ntgrid"><div class="box ntl"><div style="display:flex;gap:8px"><button class="btn p" id="ntNew">➕ Nueva nota</button></div>
      <input class="in" id="ntQ" placeholder="🔍 Buscar en notas…" value="${esc(N.q)}" style="margin:10px 0">
      <div class="ntags"><span class="cpchip ${N.tag ? '' : 'on'}" data-tg="">Todas</span>${tags.map(t => `<span class="cpchip ${N.tag === t ? 'on' : ''}" data-tg="${esc(t)}">${esc(t)}</span>`).join('')}</div>
      <div id="ntList">${list.map(x => `<div class="ntn ${x.id === N.sel ? 'sel' : ''}" data-id="${esc(x.id)}"><b>${x.pin ? '<span class="gold">📌</span> ' : ''}${esc(title(x))}</b><small>${esc(x.tags.join(' · '))}${x.tags.length ? ' · ' : ''}${ago(x.updated)}</small></div>`).join('') || '<div class="hint" style="padding:10px">' + (N.notes.length ? 'Ninguna nota coincide.' : 'Todavía no hay notas. Pulsa «Nueva nota».') + '</div>'}</div></div>
      <div class="box nte">${n ? editor(n) : '<div class="empty2">Elige una nota o crea una nueva.</div>'}</div></div>`;
    bind();
  }
  function editor(n) {
    return `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input class="in" id="ntT" placeholder="Título" value="${esc(n.title)}" style="flex:1;min-width:200px;font-size:17px;font-weight:600"><button class="btn ${n.pin ? 'p' : ''}" id="ntPin">📌 ${n.pin ? 'Fijada' : 'Fijar'}</button><button class="btn" id="ntDel">🗑 Borrar</button></div>
      <div class="ntags" style="margin-bottom:10px">${n.tags.map((t, i) => `<span class="cpchip on" data-rt="${i}" title="Quitar etiqueta">${esc(t)} ✕</span>`).join('')}<input class="in" id="ntTag" placeholder="+ etiqueta" list="ntTagL" style="width:130px;padding:3px 10px"><datalist id="ntTagL">${allTags().map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      <div class="hint" style="font-size:10px;letter-spacing:1px;margin-bottom:6px">🔗 ENLACES A LA APP (opcional)</div>
      <div class="ntags" style="margin-bottom:10px">${n.links.map((l, i) => `<span class="cpchip on ntlk" data-ol="${i}" title="Abrir">${l.t === 'pf' ? '💼 ' + esc(l.n || l.id) : '📚 ' + esc(l.id.replace(/_/g, '.'))} <small>${l.p.toUpperCase()}</small> <b data-rl="${i}" title="Quitar enlace">✕</b></span>`).join('')}<input class="in" id="ntLk" placeholder="+ vincular EA o portafolio…" list="ntLkL" style="width:240px;padding:3px 10px"><datalist id="ntLkL"></datalist></div>
      <textarea class="in" id="ntX" placeholder="Escribe aquí…" style="width:100%;min-height:380px;line-height:1.7;resize:vertical">${esc(n.text)}</textarea>
      <div class="hint" style="margin-top:6px">Creada ${ago(n.created)} · modificada ${ago(n.updated)}</div>`;
  }
  function bind() {
    $('#ntNew').onclick = () => { add(); paint(); const t = $('#ntT'); if (t) t.focus(); };
    $('#ntQ').oninput = e => { N.q = e.target.value; const f = $('#ntQ'); paintList(); if (f) f.focus(); };
    $$('#nmain [data-tg]').forEach(c => c.onclick = () => { N.tag = c.dataset.tg; paint(); });
    bindList(); const n = cur(); if (!n) return;
    $('#ntT').oninput = e => { n.title = e.target.value; touch(n); paintList(); };
    $('#ntX').oninput = e => { n.text = e.target.value; touch(n); paintList(); };
    $('#ntPin').onclick = () => { n.pin = !n.pin; touch(n); paint(); };
    $('#ntDel').onclick = () => { if (confirm('¿Borrar la nota «' + title(n) + '»?\n\nNo se puede deshacer.')) { remove(n.id); if (window.sfx) sfx.play('del'); paint(); } };
    $$('#nmain [data-rt]').forEach(c => c.onclick = () => { n.tags.splice(+c.dataset.rt, 1); touch(n); paint(); });
    const tg = $('#ntTag'); const addTag = () => { const v = tg.value.trim(); if (v && !n.tags.includes(v)) { n.tags.push(v); touch(n); paint(); const t2 = $('#ntTag'); if (t2) t2.focus(); } };
    tg.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }; tg.onchange = addTag;
    $$('#nmain [data-rl]').forEach(c => c.onclick = e => { e.stopPropagation(); n.links.splice(+c.dataset.rl, 1); touch(n); paint(); });
    $$('#nmain [data-ol]').forEach(c => c.onclick = () => { const l = n.links[+c.dataset.ol]; if (!l) return; if (l.t === 'ea') { if (window.goFicha) window.goFicha(l.p, l.id); } else { if (window.go) window.go('port'); else document.querySelector('.tab[data-v=port]').click(); if (window.toast) toast('Portafolio «' + (l.n || l.id) + '» (' + l.p.toUpperCase() + '): búscalo en «Guardados en Drive».'); } });
    const lk = $('#ntLk'); options().then(o => { const dl = $('#ntLkL'); if (dl) dl.innerHTML = o.map(x => `<option value="${esc(x.label)}">`).join(''); });
    const addLk = () => { const v = lk.value.trim(), o = (N.opts || []).find(x => x.label === v) || (N.opts || []).find(x => x.t === 'ea' && x.id.replace(/_/g, '.') === v.replace(/^📚\s*/, '').split(' ')[0]); if (!o) { if (v && window.toast) toast('No encuentro «' + v + '»: elígelo de la lista.'); return; } if (!n.links.some(l => l.t === o.t && l.id === o.id && l.p === o.p)) { n.links.push({ t: o.t, p: o.p, id: o.id, n: o.n }); touch(n); } paint(); };
    lk.onchange = addLk; lk.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addLk(); } };
  }
  function bindList() { $$('#ntList .ntn').forEach(c => c.onclick = () => { N.sel = c.dataset.id; paint(); }); }
  function paintList() {
    const l = $('#ntList'); if (!l) return; const list = filtered();
    l.innerHTML = list.map(x => `<div class="ntn ${x.id === N.sel ? 'sel' : ''}" data-id="${esc(x.id)}"><b>${x.pin ? '<span class="gold">📌</span> ' : ''}${esc(title(x))}</b><small>${esc(x.tags.join(' · '))}${x.tags.length ? ' · ' : ''}${ago(x.updated)}</small></div>`).join('') || '<div class="hint" style="padding:10px">Ninguna nota coincide.</div>';
    bindList();
  }

  /* ---------- botón flotante + nota rápida ---------- */
  function fab() {
    if ($('#ntFab')) return;
    const b = document.createElement('button'); b.id = 'ntFab'; b.title = 'Nota rápida'; b.textContent = '📝'; document.body.appendChild(b);
    const d = document.createElement('div'); d.id = 'ntDraw'; d.style.display = 'none';
    d.innerHTML = `<div class="ntdh"><b>📝 Nota rápida</b><span style="flex:1"></span><button class="btn" id="ntDx" title="Cerrar (Esc)">✕</button></div>
      <input class="in" id="ntQt" placeholder="Título (opcional)" style="margin-bottom:8px"><textarea class="in" id="ntQx" placeholder="Apunta aquí…" style="width:100%;height:170px;resize:vertical;line-height:1.6"></textarea>
      <div style="display:flex;gap:8px;margin-top:10px;align-items:center"><button class="btn p" id="ntQs">💾 Guardar nota</button><button class="btn" id="ntQo">Abrir Notas</button><span class="hint" id="ntQm"></span></div>`;
    document.body.appendChild(d);
    const open = () => { d.style.display = ''; b.style.display = 'none'; const t = $('#ntQx'); if (t) t.focus(); load().then(() => {}); }, close = () => { d.style.display = 'none'; b.style.display = ''; sync(); };
    b.onclick = open; $('#ntDx').onclick = close;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && d.style.display !== 'none') close(); });
    $('#ntQs').onclick = async () => { const t = $('#ntQt').value.trim(), x = $('#ntQx').value.trim(); if (!t && !x) { $('#ntQm').textContent = 'Escribe algo primero.'; return; } await load(); add({ title: t, text: x, tags: ['Rápida'] }); $('#ntQt').value = ''; $('#ntQx').value = ''; $('#ntQm').innerHTML = '<span class="pos">✔ Guardada en Notas</span>'; setTimeout(() => { const m = $('#ntQm'); if (m) m.textContent = ''; }, 2500); };
    $('#ntQo').onclick = () => { close(); const t = document.querySelector('.tab[data-v=notes]'); if (t) t.click(); };
    window.addEventListener('beforeunload', () => { if (N.saveT) flush(); });
    sync();
  }
  function sync() { const b = $('#ntFab'), d = $('#ntDraw'); if (!b) return; const onNotes = $('#v-notes') && $('#v-notes').classList.contains('on'); if (onNotes) { b.style.display = 'none'; if (d) d.style.display = 'none'; } else if (!d || d.style.display === 'none') b.style.display = ''; }
  new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });

  window.notes = { boot: () => { fab(); }, enter: async () => { paint(); if (N.saveT) await flush(); await load(true); paint(); sync(); }, state: N };
})();
