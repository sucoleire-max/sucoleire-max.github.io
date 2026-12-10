// lib/magics.js — Registro de magics: qué EA usa qué magic en cada cuenta de Demo Real. Se acumula y NUNCA borra nada.
// Se guarda en la carpeta de la Librería de la plataforma (Drive): registro_magics.json
const fs = require('fs');
const path = require('path');
const FILE = 'registro_magics.json';
const day = s => String(s || '').slice(0, 10);

// Lo que dicen ahora los CSV: por cuenta → EA → magic
function build(accounts) {
  const out = {};
  for (const a of accounts) for (const t of a.trades) {
    // t = [id, ea, magic, symbol, type, open, close, lots, pnl, flag]
    const id = t[0], mg = String(t[2] || '').trim(); if (!id || !mg) continue;
    const k = a.name + '|' + id;
    const it = out[k] || (out[k] = { k, acc: a.name, num: a.number || '', id, name: t[1] || '', sym: t[3] || '', first: day(t[5] || t[6]), last: day(t[6]), n: 0, magics: {} });
    const o = day(t[5] || t[6]), c = day(t[6]);
    if (o < it.first) it.first = o; if (c > it.last) it.last = c; it.n++; if (t[3]) it.sym = t[3];
    if (c >= it.last && t[1]) it.name = t[1];
    const m = it.magics[mg] || (it.magics[mg] = { m: mg, first: o, last: c, n: 0 });
    if (o < m.first) m.first = o; if (c > m.last) m.last = c; m.n++;
  }
  return out;
}

function load(dir) {
  try { const j = JSON.parse(fs.readFileSync(path.join(dir, FILE), 'utf8')); if (j && Array.isArray(j.items)) return j; } catch (e) { /* aún no existe */ }
  return { version: 1, items: [] };
}

// Mezcla lo leído con lo guardado. Nada se borra: si algo ya no está en los CSV se conserva con sus fechas.
function merge(reg, built, today) {
  const by = new Map(reg.items.map(i => [i.k, i])); let changed = false;
  for (const b of Object.values(built)) {
    const old = by.get(b.k);
    if (!old) { by.set(b.k, { k: b.k, acc: b.acc, num: b.num, id: b.id, name: b.name, sym: b.sym, first: b.first, last: b.last, n: b.n, magics: Object.values(b.magics), seen: today }); changed = true; continue; }
    const before = JSON.stringify(old);
    if (b.num) old.num = b.num; if (b.name) old.name = b.name; if (b.sym) old.sym = b.sym;
    if (b.first < old.first) old.first = b.first; if (b.last > old.last) old.last = b.last; if (b.n > old.n) old.n = b.n;
    for (const m of Object.values(b.magics)) {
      const om = old.magics.find(x => x.m === m.m);
      if (!om) old.magics.push({ ...m });
      else { if (m.first < om.first) om.first = m.first; if (m.last > om.last) om.last = m.last; if (m.n > om.n) om.n = m.n; }
    }
    old.seen = today;
    if (JSON.stringify(old) !== before) changed = true;
  }
  reg.items = [...by.values()].sort((x, y) => (x.acc + x.id < y.acc + y.id ? -1 : 1));
  return changed;
}

function save(dir, reg) {
  const f = path.join(dir, FILE), tmp = f + '.tmp';
  if (fs.existsSync(f)) { try { fs.copyFileSync(f, f + '.bak'); } catch (e) { /* sin copia */ } }
  fs.writeFileSync(tmp, JSON.stringify(reg, null, 1)); fs.renameSync(tmp, f);
}

module.exports = { build, load, merge, save, FILE };
