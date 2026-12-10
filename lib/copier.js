// Lector de la carpeta «FGX Copier» (Drive): ev_<canal>_<quién>.txt y hist_<canal>_<AAAA-MM>_<login>.csv. Solo lectura.
const fs = require('fs'), path = require('path');
const pad = n => String(n).padStart(2, '0');
// los eventos vienen en segundos «de reloj local del VPS»: se leen con los campos UTC para no mover la hora
const evTime = s => { if (!s) return ''; const d = new Date(s * 1000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const normT = s => { const m = /(\d{4})[.\-\/](\d{2})[.\-\/](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || '').trim()); return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}` : ''; };
const txt = f => { try { return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { return ''; } };
const num = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };

function parseEv(res, name, t, mt) {
  const m = /^ev_(\d+)_(.+)\.txt$/i.exec(name); if (!m) return;
  res.hb[m[1] + '|' + m[2]] = { m: mt || 0, st: 'RUN', t: 0 };   // latido: hora de modificación del archivo (reloj de Drive/servidor)
  for (const ln of t.split(/\r?\n/)) {
    const p = ln.split('|');
    if (p[0] === 'HB') { res.hb[m[1] + '|' + m[2]].st = p[2] === 'STOP' ? 'STOP' : 'RUN'; res.hb[m[1] + '|' + m[2]].t = +p[1] || 0; continue; }
    if (p[0] === 'FGXEV' && p.length >= 4) { const nm = p.slice(3).join('|'); res.names[m[1] + '|' + m[2]] = nm; if (m[2] === 'master') res.mothers[m[1]] = { ch: m[1], login: p[2], name: nm }; continue; }
    if (p[0] !== 'EV' || p.length < 8) continue;
    res.events.push({ ch: m[1], who: m[2], key: p[1], sev: /lotes incoherentes/i.test(p.slice(7).join('|')) ? 'I' : p[2], cnt: +p[3] || 1, t1: evTime(+p[4]), t2: evTime(+p[5]), tg: +p[6] || 0, txt: p.slice(7).join('|') });
  }
}
function parseHist(t, ch) {
  const lines = t.split(/\r?\n/).filter(l => l.trim()); if (lines.length < 2) return [];
  const h = lines[0].split(',').map(x => x.trim()), out = [];
  for (let i = 1; i < lines.length; i++) { const c = lines[i].split(','), o = { ch }; h.forEach((k, j) => { o[k] = (c[j] || '').trim(); }); out.push(o); }
  return out;
}
function build(rows) {
  const ops = {};
  for (const r of rows) {
    const k = r.ch + '|' + r.login + '|' + r.mother_ticket;
    const o = ops[k] || (ops[k] = { ch: r.ch, login: r.login, name: r.name, m: r.mother_ticket, r: r.recv_ticket, sym: r.symbol, type: r.type, lotsR: 0, lotsM: 0, pM: 0, pR: 0, delay: null, riskM: 0, riskR: 0, ea: '', tOpen: '', tClose: '', cPx: 0, pf: null, reason: '' });
    if (r.name) o.name = r.name;
    if (r.kind === 'O') { o.sym = r.symbol; o.type = r.type; o.lotsR = num(r.lots_recv); o.lotsM = num(r.lots_mother); o.pM = num(r.price_mother); o.pR = num(r.price_recv); o.delay = r.delay_ms === '' ? null : num(r.delay_ms); o.riskM = num(r.risk_mother); o.riskR = num(r.risk_recv); o.tOpen = normT(r.time_local); o.ea = String(r.ea || '').replace(/\./g, '_'); }
    else if (r.kind === 'C') { o.tClose = normT(r.time_local); o.cPx = num(r.close_price); o.pf = num(r.profit); o.reason = r.reason || ''; o.nodata = /sin datos/i.test(o.reason) || (/^\?/.test(o.reason) && !o.cPx); if (o.nodata) { o.pf = null; o.reason = o.reason.replace(/\(sin datos\)/i, '').replace(/^\?$/, ''); } if (!o.tOpen) { o.sym = r.symbol; o.type = r.type; o.lotsR = num(r.lots_recv); o.riskM = num(r.risk_mother); o.riskR = num(r.risk_recv); } }
  }
  return Object.values(ops).sort((a, b) => ((a.tClose || a.tOpen) < (b.tClose || b.tOpen) ? -1 : 1));
}
// operaciones de la cuenta madre por ticket, leídas de los EA_Trades_….csv (para comparar el P&L)
function motherTrades(dirs, logins) {
  const out = {};
  for (const d of dirs) {
    let fl = []; try { fl = fs.readdirSync(d).filter(f => /\.csv$/i.test(f)); } catch (e) { continue; }
    for (const f of fl) {
      const t = txt(path.join(d, f)), ls = t.split(/\r?\n/); if (!ls[0] || ls[0].indexOf('#ACCOUNT') !== 0) continue;
      const acc = ls[0].split(',')[2]; if (!logins.has(String(acc))) continue;
      const hi = ls.findIndex(l => /^Ticket,/i.test(l)); if (hi < 0) continue; const h = ls[hi].split(',').map(x => x.trim());
      const I = k => h.indexOf(k);
      for (let i = hi + 1; i < ls.length; i++) { const c = ls[i].split(','); if (c.length < h.length - 1) continue; const tk = c[I('Ticket')]; if (!tk) continue;
        out[acc + '|' + tk] = { ea: c[I('EA')] || '', lots: num(c[I('Lots')]), net: num(c[I('Profit')]) + num(c[I('Commission')]) + num(c[I('Swap')]), open: normT(c[I('OpenTime')]), close: normT(c[I('CloseTime')]) }; }
    }
  }
  return out;
}
function read(dir, extraDirs) {
  const res = { events: [], ops: [], names: {}, mothers: {}, hb: {}, files: 0, motherCsv: false };
  let files = []; try { files = fs.readdirSync(dir).filter(f => /^(ev|hist)_/i.test(f)); } catch (e) { return { ...res, error: e.message }; }
  res.files = files.length; let rows = [];
  for (const f of files) { const t = txt(path.join(dir, f)); if (/^ev_/i.test(f)) { let mt = 0; try { mt = fs.statSync(path.join(dir, f)).mtimeMs; } catch (e) { /* ok */ } parseEv(res, f, t, mt); } else { const hm = /^hist_(\d+)_/i.exec(f); rows = rows.concat(parseHist(t, hm ? hm[1] : '1')); } }
  res.ops = build(rows);
  const logins = new Set(Object.values(res.mothers).map(m => String(m.login)));
  if (logins.size) {
    const mt = motherTrades(extraDirs || [], logins);
    for (const o of res.ops) { const m = res.mothers[o.ch], r = m && mt[m.login + '|' + o.m]; if (!r) continue; res.motherCsv = true; o.mNet = r.net; o.mLots = r.lots; o.mEa = r.ea; if (!o.ea) { const x = [...r.ea.matchAll(/(\d+)_(\d+)_(\d+)/g)].pop(); if (x) o.ea = x[1] + '_' + x[2] + '_' + x[3]; } }
  }
  res.events.sort((a, b) => (a.t2 < b.t2 ? 1 : -1));
  return res;
}
module.exports = { read };
