// lib/demo.js — Demo Real: lee (SOLO LECTURA) los EA_Trades_*.csv que exporta el EA Exporter de MT4/MT5.
// Formato: [#ACCOUNT,nombre,número,divisa,...,balance,equity]  +  Ticket,EA,Magic,Symbol,Type,OpenTime,CloseTime,OpenPrice,ClosePrice,Lots,Profit,Commission,Swap,Comment
const fs = require('fs');
const path = require('path');

// El comentario de MT4 se corta a 31 caracteres: "WF_1_27_5" puede ser 1_27_595. Se resuelve contra los números conocidos (solo si hay una única opción).
function stratId(comment, known) {
  const s = String(comment || '').replace(/\[(sl|tp)\]\s*$/i, '').replace(/[.\s_\-]+$/, '').trim();
  const mm = /(\d+(?:[_ .\-]\d+)+)\s*$/.exec(s);
  if (!mm) return null;
  const g = mm[1].split(/[_ .\-]/);
  if (g.length < 3) {   // numeración MT5 de dos partes (0_680417): solo si ya existe en la Librería
    const id2 = g.join('_');
    return known && g.length === 2 && known.has(id2) ? { id: id2, exact: true } : null;
  }
  // candidatos: los 3 últimos números, o —si hay 4 o más— los 3 anteriores al último (que es el nº de copia: «…_5_17_193_1»)
  const cands = [g.slice(-3)]; if (g.length >= 4) cands.push(g.slice(-4, -1));
  const idOf = c => c.join('_');
  if (known) {
    for (const c of cands) if (known.has(idOf(c))) return { id: idOf(c), exact: true };
    // a veces el nombre del indicador acaba en dígitos pegados al número: «CCIPERIOD=22» + «1_29_453» → «221_29_453»; se prueba quitando dígitos de la izquierda
    for (const c of cands) for (let i = 1; i < c[0].length; i++) { const id = [c[0].slice(i), c[1], c[2]].join('_'); if (known.has(id)) return { id, exact: true }; }
    // el comentario de MT4 se corta a 31 caracteres: «WF_1_27_5» puede ser 1_27_595 (solo si hay una única opción)
    for (const c of cands) { const pre = `${c[0]}_${c[1]}_`, l = [...known].filter(k => k.startsWith(pre) && k.slice(pre.length).startsWith(c[2])); if (l.length === 1) return { id: l[0], exact: false, truncated: true }; }
  }
  const pick = cands.length > 1 && g[g.length - 1].length === 1 && g[g.length - 2].length >= 3 ? cands[1] : cands[0];
  return { id: idOf(pick), exact: false };
}

const dt = s => { const t = String(s || '').trim().replace(/\./g, '-'); return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(t) ? t.slice(0, 16) : null; };

function parseFile(file, known) {
  let txt = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  let lines = txt.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return null;
  const sep = lines[0].indexOf(';') > -1 ? ';' : ',';
  const base = path.basename(file).replace(/^EA_Trades_/i, '').replace(/\.csv$/i, '').replace(/_/g, ' ').trim();
  const acc = { file: path.basename(file), name: base, number: '', currency: '', balance: null, equity: null };
  if (lines[0].startsWith('#ACCOUNT')) {
    const p = lines[0].split(sep).map(x => x.trim());
    if (p[1]) acc.name = p[1]; acc.number = p[2] || ''; acc.currency = p[3] || '';
    const b = parseFloat(p[5]), e = parseFloat(p[6]); acc.balance = isNaN(b) ? null : b; acc.equity = isNaN(e) ? null : e;
    lines = lines.slice(1);
  }
  const hdr = lines[0].split(sep).map(h => h.replace(/"/g, '').trim().toLowerCase());
  const ix = n => hdr.indexOf(n);
  const I = { ea: ix('ea'), magic: ix('magic'), sym: ix('symbol'), type: ix('type'), open: ix('opentime'), close: ix('closetime'), lots: ix('lots'), pnl: ix('profit'), com: ix('commission'), swap: ix('swap'), cm: ix('comment') };
  if (I.close < 0 || I.pnl < 0) throw new Error('No encuentro las columnas CloseTime y Profit.');
  const trades = [];
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split(sep).map(x => x.replace(/"/g, '').trim());
    if (c.length < 10) continue;
    const close = dt(c[I.close]); if (!close) continue;
    const ea = c[I.ea] || (I.cm >= 0 ? c[I.cm] : '') || ('EA_' + c[I.magic]);
    const sid = stratId(ea, known) || stratId(I.cm >= 0 ? c[I.cm] : '', known);
    const pnl = (parseFloat(c[I.pnl]) || 0) + (I.com >= 0 ? parseFloat(c[I.com]) || 0 : 0) + (I.swap >= 0 ? parseFloat(c[I.swap]) || 0 : 0);
    trades.push([sid ? sid.id : ea, ea, c[I.magic] || '', c[I.sym] || '', (c[I.type] || '').toUpperCase(), dt(c[I.open]) || close, close, parseFloat(c[I.lots]) || 0, Math.round(pnl * 100) / 100, sid ? (sid.exact ? 1 : sid.truncated ? 2 : 3) : 0]);
  }
  trades.sort((a, b) => (a[6] < b[6] ? -1 : a[6] > b[6] ? 1 : 0));
  acc.trades = trades;
  return acc;
}

// Todas las cuentas de una carpeta
function readAccounts(dir, known) {
  const out = { dir, accounts: [], errors: [], ignored: 0 };
  let names; try { names = fs.readdirSync(dir); } catch (e) { out.errors.push({ file: dir, error: e.message }); return out; }
  for (const n of names.sort()) {
    const l = n.toLowerCase();
    if (!l.endsWith('.csv') && !l.includes('.csv')) { continue; }
    if (!l.startsWith('ea_trades_') || l.startsWith('magic_')) { out.ignored++; continue; }
    try { const a = parseFile(path.join(dir, n), known); if (a && a.trades.length) out.accounts.push(a); else out.errors.push({ file: n, error: 'Sin operaciones.' }); }
    catch (e) { out.errors.push({ file: n, error: e.message }); }
  }
  return out;
}
// CSV de un solo EA con el mismo formato del EA Exporter (cabecera #ACCOUNT + títulos + solo las filas de ese EA). Devuelve null si no hay filas.
function exportEA(file, id, known) {
  const txt = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return null;
  const sep = lines[0].indexOf(';') > -1 ? ';' : ',', out = [];
  let i0 = 0; if (lines[0].startsWith('#ACCOUNT')) { out.push(lines[0]); i0 = 1; }
  if (!lines[i0]) return null;
  out.push(lines[i0]);
  const hdr = lines[i0].split(sep).map(h => h.replace(/"/g, '').trim().toLowerCase());
  const ix = n => hdr.indexOf(n), I = { ea: ix('ea'), magic: ix('magic'), close: ix('closetime'), cm: ix('comment') };
  let n = 0;
  for (let i = i0 + 1; i < lines.length; i++) {
    const c = lines[i].split(sep).map(x => x.replace(/"/g, '').trim());
    if (c.length < 10 || !dt(c[I.close])) continue;
    const ea = c[I.ea] || (I.cm >= 0 ? c[I.cm] : '') || ('EA_' + c[I.magic]);
    const sid = stratId(ea, known) || stratId(I.cm >= 0 ? c[I.cm] : '', known);
    if ((sid ? sid.id : ea) === id) { out.push(lines[i]); n++; }
  }
  return n ? out.join('\r\n') + '\r\n' : null;
}

module.exports = { readAccounts, stratId, parseFile, exportEA };
