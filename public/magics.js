/* FGX · Registro de magics (pestaña dentro de Demo Real MT4 / MT5).
   Una fila por EA y cuenta con su magic, activo, fechas y estado. El histórico se guarda aparte
   (registro_magics.json en la carpeta de la Librería) y nunca se borra: un EA que cambia de magic conserva el anterior. */
(function () {
  const ST = {};   // por plataforma: { data, busy, err, all, st, q, lib }
  const S = P => ST[P] || (ST[P] = { data: null, busy: false, err: '', all: false, st: '', q: '', lib: null });
  const API = P => (P === 'mt5' ? '/api/mt5/magics' : '/api/magics');
  const HOST = P => (P === 'mt5' ? window.demo5 : window.demo4);
  const pd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const fd = s => { const d = pd(s); return d ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : '—'; };
  const INACT = 30;   // días sin operar para marcar un EA como «Inactivo» en el registro

  function loadLib(P, s) {
    if (s.lib) return;
    s.lib = {};
    Promise.all([fetch('/api/library'), fetch('/api/mt5/library')].map(p => p.then(r => (r.ok ? r.json() : [])).catch(() => []))).then(([a, b]) => {
      [a, b].forEach(l => (Array.isArray(l) ? l : []).forEach(x => { if (x && !x.error && x.num) s.lib[String(x.num).replace(/\./g, '_')] = { asset: x.asset || '', tf: x.timeframe || '', dir: x.direction || '' }; }));
      repaint(P);
    });
  }
  function repaint(P) { const h = HOST(P); if (h && h.state && h.state.tab === 3) h.repaint(); }
  async function load(P, force) {
    const s = S(P); if (s.busy || (s.data && !force)) return; s.busy = true; s.err = '';
    try { const r = await fetch(API(P)); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Error'); s.data = j; }
    catch (e) { s.err = e.message || String(e); }
    s.busy = false; repaint(P);
  }

  // filas ya calculadas
  function rows(P) {
    const s = S(P), d = s.data; if (!d) return [];
    const now = pd(d.today) || new Date();
    const byMagic = {};   // acc|magic → ids distintos que lo usan
    d.items.forEach(i => i.magics.forEach(m => { const k = i.acc + '|' + m.m; (byMagic[k] = byMagic[k] || new Set()).add(i.id); }));
    return d.items.map(i => {
      const ms = i.magics.slice().sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : b.n - a.n)), cur = ms[0], old = ms.slice(1);
      const days = Math.max(0, Math.floor((now - (pd(i.last) || now)) / 864e5)), gone = i.seen !== d.today;
      const clash = []; ms.forEach(m => (byMagic[i.acc + '|' + m.m] || new Set()).forEach(o => { if (o !== i.id && !clash.includes(o)) clash.push(o); }));
      const lb = s.lib && s.lib[i.id] || null;
      return { ...i, cur, old, days, gone, clash, changed: ms.length > 1, inactive: gone || days > INACT, asset: (lb && lb.asset) || i.sym || '', tf: (lb && lb.tf) || '', inLib: !!lb };
    });
  }
  const status = r => (r.clash.length ? ['r', 'Choque'] : r.changed ? ['w', 'Cambió de magic'] : r.gone ? ['', 'Ya no está en los CSV'] : r.inactive ? ['', 'Inactivo · ' + r.days + ' días'] : ['g', 'Activo']);

  function html(P, a) {
    const s = S(P); loadLib(P, s); if (!s.data && !s.busy && !s.err) load(P);
    const head = `<div class="box" style="padding:30px;text-align:center;color:var(--dim)">`;
    if (s.err) return head + `⚠ ${esc(s.err)}<br><button class="btn" data-mgref style="margin-top:10px">Reintentar</button></div>`;
    if (!s.data) return head + 'Leyendo los magics de las cuentas…</div>';
    let L = rows(P); if (!s.all) L = L.filter(r => r.acc === a.name);
    const nAll = L.length, nCl = L.filter(r => r.clash.length).length, nCh = L.filter(r => r.changed).length;
    const q = s.q.trim().toLowerCase();
    const show = L.filter(r => (s.st === 'act' ? !r.inactive : s.st === 'ina' ? r.inactive : s.st === 'avi' ? (r.clash.length || r.changed) : true) && (!q || (r.id.replace(/_/g, '.') + ' ' + r.name + ' ' + r.asset + ' ' + r.acc + ' ' + r.cur.m + ' ' + r.old.map(o => o.m).join(' ')).toLowerCase().includes(q)));
    const seg = (key, cur, opts) => `<div class="seg" style="margin:0">${opts.map(([v, l]) => `<div class="${cur === v ? 'on' : ''}" data-mg-${key}="${v}">${l}</div>`).join('')}</div>`;
    const bar = `<div class="box"><div style="display:flex;gap:22px;flex-wrap:wrap;align-items:flex-end">
      <div><div class="lbl">Ver</div>${seg('ver', s.all ? 'all' : 'one', [['one', 'Esta cuenta'], ['all', 'Todas las cuentas']])}</div>
      <div><div class="lbl">Estado</div>${seg('st', s.st, [['', 'Todos'], ['act', 'Activos'], ['ina', 'Inactivos'], ['avi', 'Con aviso']])}</div>
      <div><div class="lbl">Buscar</div><input class="in" id="mgQ" value="${esc(s.q)}" placeholder="EA, activo o magic…" style="min-width:210px"></div>
      <span style="margin-left:auto"></span><button class="btn" data-mgref title="Releer los CSV">⟳ Actualizar</button><button class="btn" id="mgExp">⬇ Exportar CSV</button></div>
      <div style="margin-top:12px;color:var(--dim);font-size:12px">${s.data.saved ? 'Guardado en <b style="color:var(--text)">' + esc(s.data.file) + '</b>' : '<span style="color:var(--gold)">⚠ ' + esc(s.data.warn || 'No se guarda') + '</span>'} · <b style="color:var(--text)">${f(nAll)} ${nAll === 1 ? 'EA registrado' : 'EAs registrados'}</b>${nCl ? ` · <span style="color:#ff5d78">${nCl} ${nCl === 1 ? 'choque' : 'choques'}</span>` : ''}${nCh ? ` · <span style="color:#ffb02e">${nCh} ${nCh === 1 ? 'cambio de magic' : 'cambios de magic'}</span>` : ''}</div></div>`;
    const tr = show.map(r => {
      const [c, t] = status(r), bg = r.clash.length ? 'background:rgba(255,93,120,.07)' : r.changed ? 'background:rgba(255,176,46,.06)' : '';
      const hist = (r.clash.length ? `<span class="mgold" style="color:#ff8da0">mismo magic que ${esc(r.clash.slice(0, 3).map(x => x.replace(/_/g, '.')).join(', '))}${r.clash.length > 3 ? ' y ' + (r.clash.length - 3) + ' más' : ''}</span>` : '') + (r.old.length ? `<span class="mgold">${r.old.map(o => 'antes: ' + esc(o.m) + ' · ' + fd(o.first) + ' → ' + fd(o.last)).join('<br>')}</span>` : '');
      return `<tr class="mgr" style="${bg}${r.inactive && !r.clash.length && !r.changed ? ';opacity:.7' : ''}"><td style="text-align:left;white-space:nowrap"><b>${esc(r.id.replace(/_/g, '.'))}</b>${r.inLib ? ' <span class="mgchip">📚</span>' : ''}</td><td style="text-align:left;white-space:nowrap">${esc(r.asset || '—')}${r.tf ? ' · ' + esc(r.tf) : ''}</td><td style="text-align:left"><span class="mgm">${esc(r.cur.m)}</span>${hist}</td><td style="text-align:left"><span class="mgchip ${c}">${esc(t)}</span></td>${s.all ? `<td style="text-align:left">${esc(r.acc)}</td>` : ''}<td>${fd(r.first)}</td><td>${fd(r.last)}</td><td style="text-align:right">${f(r.n)}</td></tr>`;
    }).join('');
    const table = show.length ? `<div class="box" style="padding:6px 14px 12px"><div style="overflow-x:auto"><table class="mt mgt"><tr><th style="text-align:left">EA</th><th style="text-align:left">Activo · TF</th><th style="text-align:left">Magic</th><th style="text-align:left">Estado</th>${s.all ? '<th style="text-align:left">Cuenta</th>' : ''}<th>Primera op.</th><th>Última op.</th><th style="text-align:right">Ops</th></tr>${tr}</table></div><div style="margin-top:10px;color:var(--dim);font-size:12px">Nunca se borra nada: si una cuenta o un CSV desaparece, el EA y su magic siguen en el registro (como «Ya no está en los CSV»). «Inactivo» = más de ${INACT} días sin operar.</div></div>` : `<div class="box"><div class="empty" style="padding:26px">${nAll ? 'Ningún EA con ese filtro' : 'Esta cuenta aún no tiene operaciones con magic'}</div></div>`;
    return `<div id="mgwrap">${bar}${table}</div>`;
  }

  function csv(P, a) {
    const s = S(P); let L = rows(P); if (!s.all) L = L.filter(r => r.acc === a.name);
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const out = [['Cuenta', 'Número de cuenta', 'EA', 'Nombre', 'Activo', 'TF', 'Magic actual', 'Magics anteriores', 'Primera op.', 'Última op.', 'Ops', 'Estado'].map(q).join(';')];
    L.forEach(r => out.push([r.acc, r.num, r.id.replace(/_/g, '.'), r.name, r.asset, r.tf, r.cur.m, r.old.map(o => o.m + ' (' + fd(o.first) + '-' + fd(o.last) + ')').join(' | '), fd(r.first), fd(r.last), r.n, (r.clash.length ? 'Choque con ' + r.clash.map(x => x.replace(/_/g, '.')).join(' / ') : status(r)[1])].map(q).join(';')));
    const blob = new Blob(['﻿' + out.join('\r\n')], { type: 'text/csv;charset=utf-8' }), u = URL.createObjectURL(blob), x = document.createElement('a');
    x.href = u; x.download = 'registro_magics_' + P.toUpperCase() + '_' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(x); x.click(); setTimeout(() => { URL.revokeObjectURL(u); x.remove(); }, 500);
  }

  function bind(el, P, a) {
    const s = S(P), h = HOST(P);
    el.querySelectorAll('[data-mg-ver]').forEach(x => x.onclick = () => { s.all = x.dataset.mgVer === 'all'; h.repaint(); });
    el.querySelectorAll('[data-mg-st]').forEach(x => x.onclick = () => { s.st = x.dataset.mgSt; h.repaint(); });
    el.querySelectorAll('[data-mgref]').forEach(x => x.onclick = () => { s.data = null; load(P, true); h.repaint(); });
    const e = el.querySelector('#mgExp'); if (e) e.onclick = () => csv(P, a);
    const q = el.querySelector('#mgQ'); if (q) q.oninput = () => { s.q = q.value; clearTimeout(bind._t); bind._t = setTimeout(() => { h.repaint(); const n = document.getElementById('mgQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
  }
  window.mg = { html, bind, load, rows, state: S, openAll: P => { S(P).all = true; } };
})();
