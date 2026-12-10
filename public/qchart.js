// public/qchart.js — gráfica «tipo Quant Analyzer 4» compartida (Comparativa y Track record).
// qchart.mount(el, cfg) → { destroy }.  cfg:
//   dates:[YYYY-MM-DD…]  series:[{id,name,color,v:[acumulado por fecha | null],base?,dash?,width?,hidden?}]
//   capital (para % y log) · marker:{date,label} · shadeAfter:bool · ddRef:{value,label} · worstDd:id
//   legend:'table'|'chips'|'none' · legendCols:[{h,fn(s)->html}] · zooms:[{label,from}] · title (nombre del PNG)
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const W = 900, L = 62, R = 14;
  const kfmt = v => { const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 10000 ? s + '$' + (a / 1000).toFixed(0) + 'k' : a >= 1000 ? s + '$' + (a / 1000).toFixed(1) + 'k' : s + '$' + Math.round(a); };
  const fmoney = v => (v < 0 ? '-$' : '$') + Number(Math.abs(v)).toLocaleString('es-ES', { maximumFractionDigits: 0 });
  const dmy = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
  const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  let uid = 0;

  function mount(el, cfg) {
    const id = 'qc' + (++uid), dates = cfg.dates || [], N = dates.length, cap = cfg.capital > 0 ? cfg.capital : 100000;
    const S = { sortK: cfg.rankKey || 0, sortD: 1, tab: 'eq', scale: 'usd', z: null, hov: null, focus: null, hid: {}, cross: -1 };
    (cfg.series || []).forEach(s => { if (s.hidden) S.hid[s.id] = true; });
    const ser = cfg.series || [];
    if (!N || !ser.length) { el.innerHTML = '<div class="hint">Sin operaciones.</div>'; return { destroy() { } }; }
    S.focus = ser.find(s => !S.hid[s.id]) ? ser.find(s => !S.hid[s.id]).id : ser[0].id;
    const vis = () => ser.filter(s => !S.hid[s.id]);
    // drawdown por serie (desde su base)
    ser.forEach(s => { let pk = s.base || 0, first = true; s.dd = s.v.map(v => { if (v === null || v === undefined) return null; if (first) { first = false; pk = Math.max(s.base || 0, 0 === s.base ? 0 : s.base || 0); } if (v > pk) pk = v; return v - pk; }); });
    // P&L diario por serie
    ser.forEach(s => { let prev = null; s.day = s.v.map(v => { if (v === null || v === undefined) { return null; } const d = prev === null ? (s.base !== undefined ? v - s.base : v) : v - prev; prev = v; return d; }); });
    const range = () => { const a = S.z ? S.z[0] : 0, b = S.z ? S.z[1] : N - 1; return [a, b]; };
    const mapY = (v, s) => (S.scale === 'pct' ? v / cap * 100 : v);
    const ylabel = v => (S.scale === 'pct' ? (v >= 0 ? '' : '-') + Math.abs(v).toFixed(1) + '%' : S.scale === 'log' ? kfmt(v) : kfmt(v));

    /* ---------- piezas ---------- */
    function eqSvg() {
      const [a, b] = range(), n = b - a + 1, H = 300, T = cfg.marker ? 26 : 14, B = 22;
      const vs = vis(); let mn = 0, mx = 0;
      vs.forEach(s => { for (let i = a; i <= b; i++) { const v = s.v[i]; if (v === null || v === undefined) continue; const y = S.scale === 'log' ? cap + v : mapY(v); if (y < mn) mn = y; if (y > mx) mx = y; } });
      if (S.scale === 'log') { mn = Math.max(1, Math.min(...vs.flatMap(s => s.v.slice(a, b + 1).filter(v => v !== null && v !== undefined).map(v => cap + v)), cap)); mx = Math.max(mx, mn * 1.01); }
      if (mx === mn) mx = mn + 1;
      const pad = (mx - mn) * 0.04; if (S.scale !== 'log') { mx += pad; if (mn < 0) mn -= pad; }
      const lg = S.scale === 'log', f1 = lg ? Math.log : (x => x), Y = v => { const yv = lg ? Math.log(Math.max(1e-9, cap + v)) : mapY(v), lo = lg ? Math.log(mn) : mn, hi = lg ? Math.log(mx) : mx; return T + (H - T - B) * (1 - (yv - lo) / (hi - lo)); };
      const X = i => L + (i - a) * (W - L - R) / Math.max(1, n - 1);
      let s = `<svg id="${id}-eq" viewBox="0 0 ${W} ${H}" style="width:100%;display:block;cursor:crosshair;user-select:none"><defs>${vs.map(q => `<linearGradient id="${id}g${esc2(q.id).replace(/\W/g, '')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${q.color}" stop-opacity=".30"/><stop offset="1" stop-color="${q.color}" stop-opacity="0"/></linearGradient>`).join('')}<clipPath id="${id}c"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath></defs>`;
      for (let q = 0; q <= 4; q++) {
        const t = q / 4, val = lg ? Math.exp(Math.log(mn) + (Math.log(mx) - Math.log(mn)) * t) - cap : (mn + (mx - mn) * t) * (S.scale === 'pct' ? cap / 100 : 1), yy = T + (H - T - B) * (1 - t);
        s += `<line x1="${L}" x2="${W - R}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="rgba(120,170,230,.10)"/><text x="${L - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#7d92ad" font-size="10.5" font-family="monospace">${S.scale === 'pct' ? ((mn + (mx - mn) * t) >= 0 ? '' : '-') + Math.abs(mn + (mx - mn) * t).toFixed(1) + '%' : kfmt(val)}</text>`;
      }
      const zy = Y(0); if (zy > T && zy < H - B) s += `<line x1="${L}" x2="${W - R}" y1="${zy.toFixed(1)}" y2="${zy.toFixed(1)}" stroke="rgba(255,255,255,.28)" stroke-dasharray="3 3"/>`;
      if (cfg.marker) { const mi = dates.findIndex(d => d >= cfg.marker.date); if (mi >= a && mi <= b && cfg.shadeAfter) s += `<rect x="${X(mi).toFixed(1)}" y="${T}" width="${(W - R - X(mi)).toFixed(1)}" height="${H - T - B}" fill="rgba(230,184,74,.05)"/>`; }
      s += `<g clip-path="url(#${id}c)">`;
      const many = vs.length > 6, hv = S.hov;
      // área de la serie en foco
      const fs = vs.find(q => q.id === S.focus) || vs[0];
      const path = (q) => { let d = '', pen = false; for (let i = a; i <= b; i++) { const v = q.v[i]; if (v === null || v === undefined) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; } return d; };
      if (fs && !many || (fs && hv === fs.id)) { let first = -1, last = -1; for (let i = a; i <= b; i++) if (fs.v[i] !== null && fs.v[i] !== undefined) { if (first < 0) first = i; last = i; } if (first >= 0 && last > first) { const base = Math.min(H - B, Math.max(T, Y(0))); s += `<path d="${path(fs)} L${X(last).toFixed(1)} ${base.toFixed(1)} L${X(first).toFixed(1)} ${base.toFixed(1)} Z" fill="url(#${id}g${esc2(fs.id).replace(/\W/g, '')})"/>`; } }
      vs.forEach(q => {
        const isF = q.id === S.focus, dim = hv && hv !== q.id, w = q.width || (hv === q.id ? 3.4 : isF ? (many ? 2.6 : 2.4) : many ? 1.3 : 2);
        s += `<path data-lid="${esc2(q.id)}" d="${path(q)}" fill="none" stroke="${q.color}" stroke-width="${w}" stroke-opacity="${dim ? .12 : (many && !isF && hv !== q.id ? .6 : 1)}" ${q.dash ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>`;
      });
      s += `<path id="${id}-halo" fill="none" stroke-linecap="round" stroke-linejoin="round" pointer-events="none" style="display:none"/></g>`;
      if (cfg.marker) { const mi = dates.findIndex(d => d >= cfg.marker.date); if (mi >= a && mi <= b) { const x = X(mi), lb = cfg.marker.label, lw = lb.length * 6 + 18; s += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${H - B}" stroke="#e6b84a" stroke-dasharray="4 4"/><rect x="${(Math.min(Math.max(x - lw / 2, L), W - R - lw)).toFixed(1)}" y="4" width="${lw}" height="17" rx="8" fill="#2a2412" stroke="#e6b84a"/><text x="${(Math.min(Math.max(x - lw / 2, L), W - R - lw) + lw / 2).toFixed(1)}" y="16" text-anchor="middle" fill="#e6b84a" font-size="10" font-family="monospace">${esc2(lb)}</text>`; } }
      if (cfg.worstDd) { const q = ser.find(x => x.id === cfg.worstDd); if (q && !S.hid[q.id]) { let wi = -1, wv = 0; for (let i = a; i <= b; i++) if (q.dd[i] !== null && q.dd[i] < wv) { wv = q.dd[i]; wi = i; } if (wi >= 0) { const x = X(wi), y = Y(q.v[wi]); s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#ff5d78" stroke="#0e1527" stroke-width="2"/><text x="${Math.min(x + 8, W - R - 58).toFixed(1)}" y="${(y + 16).toFixed(1)}" fill="#ff8da0" font-size="10" font-family="monospace">Peor DD</text>`; } } }
      const ticks = Math.min(8, Math.max(2, Math.floor(n / 25))), td = [];
      for (let k = 0; k <= ticks; k++) td.push(a + Math.round((n - 1) * k / ticks));
      td.forEach((i, k) => { const d = dates[i], lab = n > 400 ? MES[+d.slice(5, 7) - 1] + ' ' + d.slice(2, 4) : d.slice(8, 10) + '/' + d.slice(5, 7); s += `<text x="${X(i).toFixed(1)}" y="${H - 6}" fill="#7d92ad" font-size="10.5" font-family="monospace" text-anchor="${k === 0 ? 'start' : k === ticks ? 'end' : 'middle'}">${lab}</text>`; });
      s += `<line id="${id}-cx" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="rgba(255,255,255,.4)" stroke-dasharray="2 3" style="display:none"/><g id="${id}-cd"></g></svg>`;
      return { svg: s, X, Y, H, T, B, a, b, n };
    }
    function ddSvg(geo) {
      const { a, b, n } = geo, H = 120, vs = vis(); let mn = 0;
      vs.forEach(s => { for (let i = a; i <= b; i++) { const v = s.dd[i]; if (v !== null && v < mn) mn = v; } });
      if (cfg.ddRef && -cfg.ddRef.value < mn) mn = -cfg.ddRef.value; if (mn === 0) mn = -1;
      if (S.scale === 'pct') { /* eje en % */ }
      const Y = v => 8 + (H - 8 - 14) * (v / mn), X = i => L + (i - a) * (W - L - R) / Math.max(1, n - 1), many = vs.length > 6;
      let s = `<svg id="${id}-dd" viewBox="0 0 ${W} ${H}" style="width:100%;display:block;cursor:crosshair;user-select:none">`;
      for (let q = 0; q <= 2; q++) { const v = mn * q / 2, y = Y(v); s += `<line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(120,170,230,.10)"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#7d92ad" font-size="10.5" font-family="monospace">${q === 0 ? (S.scale === 'pct' ? '0%' : '$0') : S.scale === 'pct' ? (v / cap * 100).toFixed(1) + '%' : kfmt(v)}</text>`; }
      vs.forEach(q => {
        const isF = q.id === S.focus, dim = S.hov && S.hov !== q.id; if (many && !isF && S.hov !== q.id) return;
        let d = '', started = false, lastI = -1, firstI = -1;
        for (let i = a; i <= b; i++) { const v = q.dd[i]; if (v === null) continue; if (firstI < 0) firstI = i; lastI = i; d += (started ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); started = true; }
        if (firstI < 0) return;
        s += `<path d="${d} L${X(lastI).toFixed(1)} ${Y(0).toFixed(1)} L${X(firstI).toFixed(1)} ${Y(0).toFixed(1)} Z" fill="${q.color}" fill-opacity="${dim ? .03 : isF ? .22 : .09}" stroke="${q.color}" stroke-width="${isF ? 1.8 : 1}" stroke-opacity="${dim ? .12 : isF ? 1 : .65}"/>`;
      });
      if (cfg.ddRef) { const y = Y(-cfg.ddRef.value); s += `<line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#ff5d78" stroke-dasharray="3 4" stroke-opacity=".6"/><text x="${W - R - 4}" y="${(y - 4).toFixed(1)}" text-anchor="end" fill="#ff8da0" font-size="10" font-family="monospace">${esc2(cfg.ddRef.label)}</text>`; }
      return s + `<line id="${id}-cx2" x1="0" x2="0" y1="4" y2="${H - 4}" stroke="rgba(255,255,255,.4)" stroke-dasharray="2 3" style="display:none"/></svg>`;
    }
    function navSvg() {
      const H = 46, fs = vis().find(q => q.id === S.focus) || vis()[0] || ser[0], vals = fs.v.map(v => (v === null ? null : v)), nn = vals.filter(v => v !== null);
      let mn = Math.min(0, ...nn), mx = Math.max(1, ...nn); const X = i => L + i * (W - L - R) / Math.max(1, N - 1), Y = v => 4 + (H - 8) * (1 - (v - mn) / (mx - mn || 1));
      let d = ''; vals.forEach((v, i) => { if (v !== null) d += (d && vals[i - 1] !== null ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
      const [a, b] = range(), xa = X(a), xb = X(b);
      return `<svg id="${id}-nv" viewBox="0 0 ${W} ${H}" style="width:100%;display:block;margin-top:6px;user-select:none"><path d="${d}" fill="none" stroke="#7d92ad" stroke-width="1.2"/><rect x="${L}" y="2" width="${Math.max(0, xa - L).toFixed(1)}" height="${H - 4}" fill="rgba(2,4,10,.55)"/><rect x="${xb.toFixed(1)}" y="2" width="${Math.max(0, W - R - xb).toFixed(1)}" height="${H - 4}" fill="rgba(2,4,10,.55)"/><rect id="${id}-nb" x="${xa.toFixed(1)}" y="2" width="${Math.max(6, xb - xa).toFixed(1)}" height="${H - 4}" fill="rgba(24,180,255,.12)" stroke="#18b4ff" rx="4" style="cursor:grab"/><rect id="${id}-nl" x="${(xa - 3).toFixed(1)}" y="12" width="6" height="22" rx="3" fill="#18b4ff" style="cursor:ew-resize"/><rect id="${id}-nr" x="${(xb - 3).toFixed(1)}" y="12" width="6" height="22" rx="3" fill="#18b4ff" style="cursor:ew-resize"/></svg>`;
    }
    // meses y distribución de la serie en foco
    function monthSvg() {
      const [a, b] = range(), vs = vis(); if (!vs.length) return '<div class="hint">Nada que mostrar.</div>';
      const keys = []; for (let i = a; i <= b; i++) { const k = dates[i].slice(0, 7); if (keys[keys.length - 1] !== k) keys.push(k); }
      const by = s => { const m = {}; for (let i = a; i <= b; i++) { const d = s.day[i]; if (d === null || d === undefined) continue; const k = dates[i].slice(0, 7); m[k] = (m[k] || 0) + d; } return m; };
      if (vs.length > 1 && vs.length <= 40) {
        const rows = vs.map(s => ({ s, m: by(s) })), mx = Math.max(1, ...rows.flatMap(r => Object.values(r.m).map(Math.abs)));
        return `<div style="overflow:auto;max-height:420px"><table class="mt" style="text-align:center"><tr><th style="text-align:left">Portafolio</th>${keys.map(k => `<th>${MES[+k.slice(5) - 1]} ${k.slice(2, 4)}</th>`).join('')}</tr>${rows.map(r => `<tr><td style="text-align:left;white-space:nowrap"><i style="display:inline-block;width:12px;height:3px;border-radius:2px;background:${r.s.color};margin-right:7px"></i>${esc2(r.s.name)}</td>${keys.map(k => { const v = r.m[k]; if (v === undefined) return '<td style="color:var(--dimmer)">—</td>'; const al = Math.min(.55, Math.abs(v) / mx * .6 + .06); return `<td style="background:${v >= 0 ? `rgba(46,230,160,${al})` : `rgba(255,93,120,${al})`};color:#fff">${v >= 0 ? '+' : '-'}${Math.abs(Math.round(v)).toLocaleString('es-ES')}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
      }
      const s = vs[0], m = by(s), HH = 190, zero = 100, mxa = Math.max(1, ...keys.map(k => Math.abs(m[k] || 0))), bw = (W - L - R) / keys.length;
      let o = `<svg viewBox="0 0 ${W} ${HH}" style="width:100%"><line x1="${L}" x2="${W - R}" y1="${zero}" y2="${zero}" stroke="rgba(255,255,255,.25)"/>`;
      keys.forEach((k, i) => { const v = m[k] || 0, h = 78 * Math.abs(v) / mxa, c = v >= 0 ? '#2ee6a0' : '#ff5d78', x = L + i * bw + bw * .2; o += `<rect x="${x.toFixed(1)}" y="${(v >= 0 ? zero - h : zero).toFixed(1)}" width="${(bw * .6).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="3" fill="${c}"/>${keys.length <= 30 ? `<text x="${(x + bw * .3).toFixed(1)}" y="${(v >= 0 ? zero - h - 5 : zero + h + 13).toFixed(1)}" text-anchor="middle" fill="${c}" font-size="10" font-family="monospace">${(v >= 0 ? '+' : '-') + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(1) + 'k' : Math.round(Math.abs(v)))}</text>` : ''}<text x="${(x + bw * .3).toFixed(1)}" y="${HH - 6}" text-anchor="middle" fill="#7d92ad" font-size="10" font-family="monospace">${keys.length > 30 ? (k.slice(5) === '01' ? k.slice(2, 4) : '') : MES[+k.slice(5) - 1][0]}</text>`; });
      return o + '</svg>';
    }
    function distSvg() {
      const [a, b] = range(), s = vis().find(q => q.id === S.focus) || vis()[0]; if (!s) return '<div class="hint">Nada que mostrar.</div>';
      const arr = []; for (let i = a; i <= b; i++) { const d = s.day[i]; if (d !== null && d !== undefined && Math.abs(d) > 1e-9) arr.push(d); } if (arr.length < 3) return '<div class="hint">Muy pocas operaciones para una distribución.</div>';
      const mn = Math.min(...arr), mx = Math.max(...arr), nb = 21, st = (mx - mn) / nb || 1, bins = new Array(nb).fill(0); arr.forEach(v => { bins[Math.min(nb - 1, Math.floor((v - mn) / st))]++; });
      const HH = 190, mb = Math.max(...bins), bw = (W - L - R) / nb, avg = arr.reduce((x, y) => x + y, 0) / arr.length, sd = Math.sqrt(arr.reduce((x, y) => x + (y - avg) ** 2, 0) / arr.length);
      let o = `<svg viewBox="0 0 ${W} ${HH}" style="width:100%">`;
      bins.forEach((c, i) => { const h = 130 * c / mb, mid = mn + st * (i + .5), col = mid >= 0 ? '#2ee6a0' : '#ff5d78'; o += `<rect x="${(L + i * bw + 2).toFixed(1)}" y="${(HH - 36 - h).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${col}" fill-opacity=".8"><title>${fmoney(mn + st * i)} a ${fmoney(mn + st * (i + 1))}: ${c} días</title></rect>`; });
      const zx = L + (-mn / (mx - mn)) * (W - L - R); if (zx > L && zx < W - R) o += `<line x1="${zx.toFixed(1)}" x2="${zx.toFixed(1)}" y1="10" y2="${HH - 34}" stroke="rgba(255,255,255,.4)" stroke-dasharray="3 3"/>`;
      o += `<text x="${L}" y="${HH - 14}" fill="#7d92ad" font-size="10" font-family="monospace">${fmoney(mn)}</text><text x="${W - R}" y="${HH - 14}" text-anchor="end" fill="#7d92ad" font-size="10" font-family="monospace">${fmoney(mx)}</text><text x="${W / 2}" y="${HH - 14}" text-anchor="middle" fill="#8b9bb2" font-size="10.5" font-family="monospace">${arr.length} días con operaciones · media ${fmoney(avg)} · desv. ${fmoney(sd)}</text></svg>`;
      return o;
    }

    /* ---------- estructura ---------- */
    const tabsDef = [['eq', 'Equity'], ['dd', 'Drawdown'], ['mo', 'P&L mensual'], ['di', 'Distribución diaria']];
    const zooms = [['1M', 30], ['3M', 91], ['6M', 182], ['1A', 365]];
    function legendHtml() {
      if (cfg.legend === 'none') return '';
      if (cfg.legend === 'chips') return ser.map(s => `<span class="cpchip ${S.hid[s.id] ? '' : 'on'}" data-q="tg" data-id="${esc2(s.id)}" style="${S.hid[s.id] ? '' : `border-color:${s.color}88;color:${s.color}`}">${esc2(s.name)}</span>`).join('');
      const cols = cfg.legendCols || [], sk = S.sortK, sd = S.sortD, sv = x => { const c = cols[sk]; const v = c && c.sort ? c.sort(x) : 0; return v === null || v === undefined || isNaN(v) ? -Infinity : v; };
      const ranked = ser.filter(x => !x.noRank).sort((p, q) => (sv(q) - sv(p)) * sd), tail = ser.filter(x => x.noRank), order = ranked.concat(tail);
      const medal = i => (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1);
      return `<div class="qlg"><div class="qlh">RANKING · CHECK = MOSTRAR · NOMBRE = EN FOCO · PULSA UNA COLUMNA PARA ORDENAR</div><div class="qlt" id="${id}-lt"><table class="mt" style="text-align:center"><tr><th><input type="checkbox" data-q="all" ${ser.every(x => !S.hid[x.id]) ? 'checked' : ''} title="Mostrar / ocultar todas"></th><th>#</th><th style="text-align:left">Portafolio</th>${cols.map((c, k) => `<th ${c.sort ? `data-q="srt" data-k="${k}" style="cursor:pointer"` : ''}>${c.h}${c.sort && sk === k ? (sd > 0 ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr>${order.map((x, i) => `<tr data-q="row" data-id="${esc2(x.id)}" class="${S.hid[x.id] ? 'qoff' : ''} ${S.focus === x.id ? 'qfoc' : ''}"><td><input type="checkbox" data-q="tg" data-id="${esc2(x.id)}" ${S.hid[x.id] ? '' : 'checked'}></td><td>${x.noRank ? '' : medal(i)}</td><td style="text-align:left;cursor:pointer;min-width:110px;max-width:170px;white-space:normal;word-break:break-word;font-size:11px" data-q="fc" data-id="${esc2(x.id)}"><i style="display:inline-block;width:12px;height:3px;border-radius:2px;background:${x.color};margin-right:7px"></i>${esc2(x.name)}</td>${cols.map(c => `<td>${c.fn(x)}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
    }
    let geo = null;
    function render() {
      const [a, b] = range(), curZ = S.z ? S.z : null;
      const extra = (cfg.zooms || []);
      const tb = `<div class="qtb"><span class="qgrp">${tabsDef.map(([k, l]) => `<span class="cpchip ${S.tab === k ? 'on' : ''}" data-q="tab" data-v="${k}">${l}</span>`).join('')}</span>${S.tab === 'eq' || S.tab === 'dd' ? `<span class="qgrp"><span class="qlab">Escala</span>${[['usd', '$'], ['pct', '%'], ['log', 'Log']].map(([k, l]) => `<span class="cpchip ${S.scale === k ? 'on' : ''}" data-q="sc" data-v="${k}">${l}</span>`).join('')}</span>` : ''}<span class="qgrp"><span class="qlab">Zoom</span>${zooms.map(([l, d]) => `<span class="cpchip" data-q="zm" data-d="${d}">${l}</span>`).join('')}${extra.map(e => `<span class="cpchip" data-q="zf" data-f="${esc2(e.from)}">${esc2(e.label)}</span>`).join('')}<span class="cpchip ${S.z ? '' : 'on'}" data-q="zm" data-d="0">Todo</span></span>${cfg.legend === 'chips' ? `<span class="qgrp"><span class="qlab">Mostrar</span>${legendHtml()}</span>` : ''}<span class="qgrp" style="margin-left:auto"><span class="cpchip" data-q="png">⬇ PNG</span></span></div>`;
      let main = '';
      if (S.tab === 'eq') { geo = eqSvg(); main = `<div class="qwrap" id="${id}-w">${geo.svg}<div class="qtip" id="${id}-tip" style="display:none"></div></div><div class="qsub">DRAWDOWN</div>${ddSvg(geo)}${navSvg()}`; }
      else if (S.tab === 'dd') { geo = eqSvg(); const g2 = { a: geo.a, b: geo.b, n: geo.n }; geo = Object.assign(geo, { ddOnly: true }); main = `<div class="qwrap" id="${id}-w">${ddSvg(g2).replace('height:100%', '').replace(/viewBox="0 0 900 120"/, 'viewBox="0 0 900 120"')}</div>${navSvg()}`; geo.svg = ''; }
      else if (S.tab === 'mo') main = monthSvg();
      else main = distSvg();
      const body = cfg.legend === 'table' ? `<div class="qgrid"><div class="qmain">${main}</div>${legendHtml()}</div>` : main;
      el.innerHTML = `<div class="qc" id="${id}">${tb}${body}</div>`;
      wire();
    }
    function setZ(a, b) { if (a === null) { S.z = null; } else { a = Math.max(0, Math.min(a, N - 2)); b = Math.max(a + 1, Math.min(b, N - 1)); S.z = (a === 0 && b === N - 1) ? null : [a, b]; } render(); }
    function dayBack(days) { const last = dates[N - 1], t = new Date(Date.parse(last + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10); const i = dates.findIndex(d => d >= t); return i < 0 ? 0 : i; }
    function wire() {
      const root = document.getElementById(id); if (!root) return;
      root.querySelectorAll('[data-q="tab"]').forEach(x => x.onclick = () => { S.tab = x.dataset.v; render(); });
      root.querySelectorAll('[data-q="sc"]').forEach(x => x.onclick = () => { S.scale = x.dataset.v; render(); });
      root.querySelectorAll('[data-q="zm"]').forEach(x => x.onclick = () => { const d = +x.dataset.d; if (!d) setZ(null); else setZ(dayBack(d), N - 1); });
      root.querySelectorAll('[data-q="zf"]').forEach(x => x.onclick = () => { const i = dates.findIndex(d => d >= x.dataset.f); setZ(i < 0 ? 0 : i, N - 1); });
      root.querySelectorAll('[data-q="tg"]').forEach(x => x.onclick = ev => { ev.stopPropagation(); const k = x.dataset.id; S.hid[k] = !S.hid[k]; if (S.hid[S.focus]) { const f = ser.find(s => !S.hid[s.id]); if (f) S.focus = f.id; } render(); });
      root.querySelectorAll('[data-q="all"]').forEach(x => x.onclick = () => { const on = x.checked; ser.forEach(s => { S.hid[s.id] = !on; }); if (on) { /* focus se mantiene */ } render(); });
      root.querySelectorAll('[data-q="fc"]').forEach(x => x.onclick = () => { S.focus = x.dataset.id; S.hid[x.dataset.id] = false; render(); });
      root.querySelectorAll('tr[data-q="row"]').forEach(x => { x.onmouseenter = () => { if (S.hid[x.dataset.id]) return; setHov(x.dataset.id, true); }; x.onmouseleave = () => { setHov(null, true); }; });
      root.querySelectorAll('[data-q="srt"]').forEach(x => x.onclick = () => { const k = +x.dataset.k; if (S.sortK === k) S.sortD = -S.sortD; else { S.sortK = k; S.sortD = 1; } render(); });
      const png = root.querySelector('[data-q="png"]'); if (png) png.onclick = () => exportPng(root);
      // zoom por navegador
      const nb = document.getElementById(id + '-nb');
      if (nb) {
        const svg = document.getElementById(id + '-nv'), toI = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W; return Math.round(Math.max(0, Math.min(1, (x - L) / (W - L - R))) * (N - 1)); };
        const drag = mode => ev => { ev.preventDefault(); const [a0, b0] = range(), i0 = toI(ev); const mv = e2 => { const i = toI(e2), d = i - i0; if (mode === 'l') { const na = Math.min(a0 + d, b0 - 5); S.z = [Math.max(0, na), b0]; } else if (mode === 'r') { const nb2 = Math.max(b0 + d, a0 + 5); S.z = [a0, Math.min(N - 1, nb2)]; } else { const w = b0 - a0; let na = a0 + d; na = Math.max(0, Math.min(N - 1 - w, na)); S.z = [na, na + w]; } renderLive(); }; const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (S.z && S.z[0] === 0 && S.z[1] === N - 1) S.z = null; render(); }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); };
        nb.onmousedown = drag('m'); document.getElementById(id + '-nl').onmousedown = drag('l'); document.getElementById(id + '-nr').onmousedown = drag('r');
      }
      const eq = document.getElementById(id + '-eq'), dd = document.getElementById(id + '-dd');
      [eq, dd].forEach(sv => { if (!sv) return; sv.onmousemove = ev => cross(sv, ev); sv.onmouseleave = () => hideCross(); sv.ondblclick = () => setZ(null); sv.onmousedown = ev => selDrag(sv, ev); });
    }
    function renderLive() { // reajusta solo las gráficas mientras se arrastra el navegador
      const w = document.getElementById(id + '-w'); if (!w || S.tab !== 'eq') { return; }
      geo = eqSvg(); const keepTip = document.getElementById(id + '-tip');
      w.innerHTML = geo.svg + '<div class="qtip" id="' + id + '-tip" style="display:none"></div>';
      const ddEl = document.getElementById(id + '-dd'); if (ddEl) { ddEl.outerHTML = ddSvg(geo); }
      const nv = document.getElementById(id + '-nv'); if (nv) { const [a, b] = range(), X = i => L + i * (W - L - R) / Math.max(1, N - 1), xa = X(a), xb = X(b); const nb = document.getElementById(id + '-nb'); nb.setAttribute('x', xa); nb.setAttribute('width', Math.max(6, xb - xa)); document.getElementById(id + '-nl').setAttribute('x', xa - 3); document.getElementById(id + '-nr').setAttribute('x', xb - 3); }
      const eq = document.getElementById(id + '-eq'), dd = document.getElementById(id + '-dd'); [eq, dd].forEach(sv => { if (!sv) return; sv.onmousemove = ev => cross(sv, ev); sv.onmouseleave = () => hideCross(); sv.ondblclick = () => setZ(null); sv.onmousedown = ev => selDrag(sv, ev); });
    }
    function redrawLines() { if (S.tab === 'eq') renderLive(); }
    function setHov(hid, fromLeg) {
      if (S.hov === hid) return; S.hov = hid;
      const root = document.getElementById(id); if (!root) return;
      const many = vis().length > 6, halo = document.getElementById(id + '-halo');
      root.querySelectorAll('path[data-lid]').forEach(pa => {
        const q = ser.find(x => x.id === pa.getAttribute('data-lid')); if (!q) return;
        const isF = q.id === S.focus, on = hid === q.id, dim = hid && !on;
        pa.setAttribute('stroke-width', q.width || (on ? 3.6 : isF ? (many ? 2.6 : 2.4) : many ? 1.3 : 2));
        pa.setAttribute('stroke-opacity', dim ? .1 : (many && !isF && !on ? .6 : 1));
        if (on && halo) { pa.parentNode.appendChild(pa); halo.setAttribute('d', pa.getAttribute('d')); halo.setAttribute('stroke', q.color); halo.setAttribute('stroke-width', 9); halo.setAttribute('stroke-opacity', .28); halo.style.display = ''; pa.parentNode.insertBefore(halo, pa); }
      });
      if (!hid && halo) halo.style.display = 'none';
      root.querySelectorAll('tr[data-q="row"]').forEach(tr => { const on = tr.dataset.id === hid; tr.classList.toggle('qhov', on); if (on && !fromLeg) { const lt = document.getElementById(id + '-lt'); if (lt) { const t = tr.offsetTop - lt.clientHeight / 2 + tr.clientHeight / 2; lt.scrollTop = Math.max(0, t); } } });
    }
    function idxAt(sv, ev) { const r = sv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, [a, b] = range(); return Math.max(a, Math.min(b, a + Math.round((x - L) / (W - L - R) * (b - a)))); }
    function cross(sv, ev) {
      if (!geo || S.tab !== 'eq' && S.tab !== 'dd') return; const i = idxAt(sv, ev), [a, b] = range(), x = L + (i - a) * (W - L - R) / Math.max(1, b - a);
      const c1 = document.getElementById(id + '-cx'), c2 = document.getElementById(id + '-cx2'); [c1, c2].forEach(c => { if (c) { c.setAttribute('x1', x); c.setAttribute('x2', x); c.style.display = ''; } });
      const g = document.getElementById(id + '-cd'), tip = document.getElementById(id + '-tip'); if (!tip) return;
      if (S.tab === 'eq' && geo.Y) { const r0 = sv.getBoundingClientRect(), my = (ev.clientY - r0.top) / r0.height * geo.H; let best = null, bd = 22; vis().forEach(q => { const v = q.v[i]; if (v === null || v === undefined) return; const dy = Math.abs(geo.Y(v) - my); if (dy < bd) { bd = dy; best = q.id; } }); setHov(best, false); }
      const vs = vis().filter(s => s.v[i] !== null && s.v[i] !== undefined), isDd = S.tab === 'dd';
      const rows = vs.map(s => ({ s, val: isDd ? s.dd[i] : s.v[i] })).sort((p, q) => q.val - p.val), show = rows.slice(0, 9);
      if (g && geo.Y) { g.innerHTML = vs.length <= 12 ? vs.map(s => `<circle cx="${x.toFixed(1)}" cy="${geo.Y(s.v[i]).toFixed(1)}" r="4" fill="${s.color}" stroke="#0e1527" stroke-width="2"/>`).join('') : ''; }
      const fv = v => (S.scale === 'pct' ? (v / cap * 100).toFixed(2) + '%' : fmoney(v));
      tip.innerHTML = `<div class="qtd">${dmy(dates[i])}</div>${show.map(r => `<div class="qtr" style="${r.s.id === S.hov ? 'color:#fff;font-weight:bold' : ''}"><span><i style="background:${r.s.color}"></i>${esc2(r.s.name)}</span><b class="${r.val < 0 ? 'neg' : ''}">${fv(r.val)}</b></div>`).join('')}${rows.length > show.length ? `<div class="qtd">+${rows.length - show.length} más</div>` : ''}`;
      tip.style.display = '';
      const wr = document.getElementById(id + '-w').getBoundingClientRect(), left = (x / W) > .55; tip.style.left = left ? 'auto' : Math.min(x / W * wr.width + 14, wr.width - 230) + 'px'; tip.style.right = left ? (wr.width - x / W * wr.width + 14) + 'px' : 'auto'; tip.style.top = '36px';
    }
    function hideCross() { if (S.tab === 'eq') setHov(null, false); ['cx', 'cx2'].forEach(k => { const c = document.getElementById(id + '-' + k); if (c) c.style.display = 'none'; }); const t = document.getElementById(id + '-tip'); if (t) t.style.display = 'none'; const g = document.getElementById(id + '-cd'); if (g) g.innerHTML = ''; }
    function selDrag(sv, ev) {
      if (ev.button !== 0) return; const i0 = idxAt(sv, ev), r = sv.getBoundingClientRect(), x0 = ev.clientX; let moved = false;
      const mv = e2 => { if (Math.abs(e2.clientX - x0) > 6) moved = true; }; const up = e2 => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (!moved) return; const i1 = idxAt(sv, e2), a = Math.min(i0, i1), b = Math.max(i0, i1); if (b - a >= 3) setZ(a, b); };
      window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    }
    function exportPng(root) {
      const svgs = [...root.querySelectorAll('svg')].filter(s => s.id && !/-nv$/.test(s.id)); if (!svgs.length) { if (window.toast) toast('Esta pestaña no tiene gráfica para exportar.'); return; }
      const cv = document.createElement('canvas'), sc = 2; let hh = 0; const imgs = [];
      let pend = svgs.length;
      svgs.forEach((sv, k) => { const cl = sv.cloneNode(true); cl.setAttribute('xmlns', NS); cl.querySelectorAll('[style*="display:none"]').forEach(n => n.remove()); const vb = sv.viewBox.baseVal, im = new Image(); im.onload = () => { imgs[k] = { im, w: vb.width, h: vb.height }; if (--pend === 0) done(); }; im.onerror = () => { if (--pend === 0) done(); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(cl)); });
      function done() { const list = imgs.filter(Boolean); if (!list.length) return; const w = Math.max(...list.map(x => x.w)); hh = list.reduce((s, x) => s + x.h, 0) + 8; cv.width = w * sc; cv.height = hh * sc; const cx = cv.getContext('2d'); cx.fillStyle = '#0e1527'; cx.fillRect(0, 0, cv.width, cv.height); let y = 4; list.forEach(x => { cx.drawImage(x.im, 0, y * sc, x.w * sc, x.h * sc); y += x.h; }); const a = document.createElement('a'); a.download = (cfg.title || 'grafica').replace(/[^\w\-]+/g, '_') + '.png'; a.href = cv.toDataURL('image/png'); a.click(); }
    }
    render();
    return { destroy() { el.innerHTML = ''; } };
  }
  window.qchart = { mount };
})();
