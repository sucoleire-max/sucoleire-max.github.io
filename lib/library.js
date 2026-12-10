// lib/library.js
// DOS carpetas distintas:
//  - SRC (CSV SQX HISTORICOS): SOLO LECTURA. CSV sueltos con el número de la estrategia (3.6.503.csv). La app nunca escribe ahí:
//    otras apps pueden leer esa carpeta y esperan los nombres originales.
//  - LIB (Librería FGX): carpeta propia donde la app copia, organiza y guarda capturas, con esta estructura:
//   <raíz>/<ACTIVO>/<TIMEFRAME>/<LARGOS|CORTOS|LARGOS+CORTOS>/<BL>/
//        2_10_549__2026-06-26.csv
//        2_10_549__2026-06-26_overview.png
//        2_10_549__2026-06-26_equity.png
// El número de estrategia (2_10_549) es la identidad: mismo número = misma estrategia.
// Cada CSV con fecha distinta es un snapshot. La fecha del snapshot sale del último trade del CSV.
const fs = require('fs');
const path = require('path');
const { analyzeCsv, parseCsv } = require('./parse');

const DIR_FOLDER = { long: 'LARGOS', short: 'CORTOS', longshort: 'LARGOS+CORTOS' };
const NO_BL = 'Sin BL';
// El número de estrategia admite punto o guion bajo: 2.10.549 o 2_10_549 (se guarda siempre como 2_10_549)
// Numeración MT5 / Strategy Tester: de dos partes (0.680417 -> 0_680417). La 2.ª parte debe tener 5 o más dígitos para no confundirla con un número mal escrito.
const NUMPAT = '(\\d+)[._](\\d+)(?:[._](\\d+))?';
const numKey = m => (m[3] !== undefined ? `${m[1]}_${m[2]}_${m[3]}` : (m[2].length >= 5 ? `${m[1]}_${m[2]}` : null));
const NUM = new RegExp('^' + NUMPAT + '(?:__(\\d{4}-\\d{2}-\\d{2}))?$');
const IMG = new RegExp('^' + NUMPAT + '(?:__(\\d{4}-\\d{2}-\\d{2}))?_(overview|equity)\\.(png|jpe?g|webp|gif)$', 'i');
const normNum = s => { const m = /^\s*(\d+)[._ ](\d+)(?:[._ ](\d+))?\s*$/.exec(String(s || '')); return m ? numKey(m) : null; };
const META_FILE = 'library.json';

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[\s_]+/g, ' ').trim();
function dirFromFolder(name) {
  const n = norm(name);
  if (['LARGOS', 'LARGO', 'LONG', 'LONGS'].includes(n)) return 'long';
  if (['CORTOS', 'CORTO', 'SHORT', 'SHORTS'].includes(n)) return 'short';
  if (['LARGOS+CORTOS', 'LARGOS Y CORTOS', 'LARGOS CORTOS', 'L+S', 'LS', 'LONG+SHORT', 'AMBOS'].includes(n)) return 'longshort';
  return null;
}
const san = s => String(s || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');

// Sugerencia de nombre de activo a partir del símbolo del CSV
function assetFromSymbol(sym) {
  const s = String(sym || '').toUpperCase();
  if (/XAU|GOLD/.test(s)) return 'ORO';
  if (/NAS|USTEC|NQ|US100/.test(s)) return 'NQ';
  if (/GER|DE40|DE30|DAX/.test(s)) return 'DAX';
  if (/SPX|US500|SP500/.test(s)) return 'SP500';
  if (/US30|DJ30|DOW/.test(s)) return 'US30';
  return s.split('_')[0] || '';
}

/* ---------- metadatos compartidos (nombres personalizados, migraciones) ---------- */
function readMeta(root) {
  try { const m = JSON.parse(fs.readFileSync(path.join(root, META_FILE), 'utf8')); return { names: m.names || {}, migrated: m.migrated || {} }; }
  catch (e) { return { names: {}, migrated: {} }; }
}
function writeMeta(root, meta) { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(path.join(root, META_FILE), JSON.stringify(meta, null, 2)); }

/* ---------- análisis con caché (por archivo, fecha y tamaño) ---------- */
const cache = new Map();
function analyze(file) {
  const st = fs.statSync(file), sig = st.mtimeMs + ':' + st.size, c = cache.get(file);
  if (c && c.sig === sig) return c.a;
  const a = analyzeCsv(fs.readFileSync(file, 'utf8'));
  cache.set(file, { sig, a });
  return a;
}

/* ---------- escaneo de la carpeta ---------- */
function walk(dir, rel, out) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    if (e.name.startsWith('.') || e.name === '$RECYCLE.BIN' || e.name === 'System Volume Information') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, [...rel, e.name], out); else out.push({ file: p, name: e.name, rel });
  }
}
function scan(root) {
  const files = []; walk(root, [], files);
  const map = new Map();
  const get = num => { if (!map.has(num)) map.set(num, { num, snaps: new Map() }); return map.get(num); };
  const snap = (e, key) => { if (!e.snaps.has(key)) e.snaps.set(key, {}); return e.snaps.get(key); };
  for (const f of files) {
    const ext = path.extname(f.name).toLowerCase();
    if (ext === '.csv') {
      const m = NUM.exec(path.basename(f.name, path.extname(f.name)));
      if (m && numKey(m)) snap(get(numKey(m)), m[4] || '').csv = f;
    } else {
      const m = IMG.exec(f.name);
      if (m && numKey(m)) snap(get(numKey(m)), m[4] || '')[m[5].toLowerCase()] = f;
    }
  }
  return map;
}


/* ---------- carpeta de origen (SOLO LECTURA) ---------- */
const SIN_CLASIF = 'Sin clasificar';
let SRC = null;
const setSource = p => { SRC = p || null; };
// CSV sueltos en la raíz de la carpeta de origen: 3.6.503.csv / 3_6_503.csv
function scanSource() {
  const out = new Map();
  if (!SRC || !fs.existsSync(SRC)) return out;
  let ents; try { ents = fs.readdirSync(SRC, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of ents) {
    if (!e.isFile() || path.extname(e.name).toLowerCase() !== '.csv') continue;
    const m = NUM.exec(path.basename(e.name, path.extname(e.name))); if (!m || !numKey(m)) continue;
    const num = numKey(m), file = path.join(SRC, e.name), prev = out.get(num);
    if (!prev || fs.statSync(file).mtimeMs > fs.statSync(prev.file).mtimeMs) out.set(num, { file, name: e.name, rel: [] });
  }
  return out;
}
// Librería + estrategias que solo están en la carpeta de origen
function entries(root) {
  const lib = scan(root), src = scanSource(), all = new Map(lib);
  for (const [num, f] of src) if (!all.has(num)) all.set(num, { num, snaps: new Map([['', { csv: f }]]), source: true });
  return { all, lib, src };
}
// Copia (no mueve) el CSV de origen a la Librería, en "Sin clasificar", para poder trabajar con él
function adopt(root, num) {
  const s = scanSource().get(num); if (!s) throw new Error('No encuentro ese CSV en tu carpeta de SQX.');
  const buf = fs.readFileSync(s.file), a = analyzeCsv(buf.toString('utf8'));
  const dir = path.join(root, SIN_CLASIF); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${num}__${a.metrics.dateTo.slice(0, 10)}.csv`), buf);
  return dir;
}
function ensureInLib(root, num) {
  const e = scan(root).get(num); if (e) return e;
  if (!scanSource().has(num)) return null;
  adopt(root, num); return scan(root).get(num);
}

function locOf(rel) {
  const direction = rel[2] ? dirFromFolder(rel[2]) : null;
  return { asset: rel[0] || null, timeframe: rel[1] || null, direction, bl: rel[3] || null, classified: rel.length >= 4 && !!direction };
}

function buildSnapshots(entry, full) {
  const out = [];
  for (const [key, s] of entry.snaps) {
    if (!s.csv) continue;
    try {
      const a = analyze(s.csv.file);
      const o = { date: a.metrics.dateTo.slice(0, 10), key, csv: s.csv, overview: s.overview || null, equity: s.equity || null, direction: a.direction, symbol: a.symbol, metrics: a.metrics };
      if (full) { o.equityCurve = a.equityCurve; o.monthly = a.monthly; }
      out.push(o);
    } catch (e) { out.push({ date: null, key, csv: s.csv, error: e.message }); }
  }
  // si hay dos con la misma fecha de último trade, se queda el más reciente (por fecha de modificación)
  const byDate = new Map();
  for (const o of out) {
    const k = o.date || 'err:' + o.key;
    const prev = byDate.get(k);
    if (!prev || fs.statSync(o.csv.file).mtimeMs > fs.statSync(prev.csv.file).mtimeMs) byDate.set(k, o);
  }
  return [...byDate.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function summarize(entry, meta, full) {
  const snaps = buildSnapshots(entry, full);
  const good = snaps.filter(s => !s.error);
  if (!good.length) return { num: entry.num, name: meta.names[entry.num] || entry.num, error: snaps[0] && snaps[0].error, snapshots: [] };
  const latest = good[0], rel = (latest.csv.rel[0] === SIN_CLASIF ? [] : latest.csv.rel), loc = locOf(rel);
  const warnings = [];
  const dirs = new Set(snaps.map(s => path.dirname(s.csv.file)));
  if (dirs.size > 1) warnings.push('Hay CSV de esta estrategia en varias carpetas. Se muestra la ubicación del más reciente.');
  if (loc.direction && latest.direction !== loc.direction)
    warnings.push(`La carpeta dice ${DIR_FOLDER[loc.direction]} pero el CSV tiene operaciones ${latest.direction === 'long' ? 'solo largas' : latest.direction === 'short' ? 'solo cortas' : 'largas y cortas'}.`);
  const m = latest.metrics;
  const out = {
    num: entry.num, name: meta.names[entry.num] || entry.num,
    asset: loc.asset, timeframe: loc.timeframe, direction: loc.direction || latest.direction, directionCsv: latest.direction, bl: loc.bl,
    classified: loc.classified, source: !!entry.source, symbol: latest.symbol, assetSuggestion: assetFromSymbol(latest.symbol), warnings,
    latest: { totalProfit: m.totalProfit, totalTrades: m.totalTrades, winRate: m.winRate, profitFactor: m.profitFactor, maxDrawdown: m.maxDrawdown, retDD: m.maxDrawdown > 0 ? Math.round(m.totalProfit / m.maxDrawdown * 100) / 100 : 0, dateFrom: m.dateFrom, dateTo: m.dateTo },
    snapshots: good.map(s => {
      const o = { date: s.date, hasOverview: !!s.overview, hasEquity: !!s.equity, metrics: s.metrics };
      if (full) { o.equityCurve = s.equityCurve; o.monthly = s.monthly; }
      return o;
    })
  };
  return out;
}

function withNewer(out, srcMap) {
  const sf = srcMap.get(out.num);
  if (out.source || !sf || !out.latest) return out;
  try { const m = analyze(sf.file).metrics, d = m.dateTo.slice(0, 10); if (d > out.latest.dateTo.slice(0, 10)) out.newerSource = { date: d, trades: m.totalTrades, file: sf.name }; } catch (e) { /* se ignora */ }
  return out;
}
function list(root) {
  const meta = readMeta(root), { all, src } = entries(root);
  return [...all.values()].map(e => withNewer(summarize(e, meta, false), src)).sort((a, b) => a.num.localeCompare(b.num, undefined, { numeric: true }));
}
function get(root, num) {
  const { all, src } = entries(root), e = all.get(num);
  if (!e) return null;
  return withNewer(summarize(e, readMeta(root), true), src);
}
function imagePath(root, num, date, type) {
  const e = scan(root).get(num); if (!e) return null;
  const s = buildSnapshots(e, false).find(x => x.date === date); if (!s) return null;
  const f = s[type === 'overview' ? 'overview' : 'equity'];
  return f ? f.file : null;
}
function csvPath(root, num, date) {
  const e = entries(root).all.get(num); if (!e) return null;
  const s = buildSnapshots(e, false).find(x => x.date === date);
  return s && s.csv ? s.csv.file : null;
}
// Añade a la Librería el CSV de origen cuando tiene datos más recientes (como snapshot nuevo)
function adoptNewer(root, num) {
  const s = scanSource().get(num); if (!s) throw new Error('No encuentro ese CSV en tu carpeta de SQX.');
  if (!ensureInLib(root, num)) throw new Error('Estrategia no encontrada.');
  return saveSnapshot(root, { num, csvBuf: fs.readFileSync(s.file) });
}

/* ---------- escritura ---------- */
const extOf = f => {
  if (!f) return 'png';
  const mt = (f.mimetype || '').toLowerCase();
  if (mt.includes('png')) return 'png';
  if (mt.includes('webp')) return 'webp';
  if (mt.includes('gif')) return 'gif';
  if (mt.includes('jp')) return 'jpg';
  const e = path.extname(f.originalname || '').slice(1).toLowerCase();
  return ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(e) ? e : 'png';
};
function targetDir(root, loc) {
  const parts = [san(loc.asset), san(loc.timeframe), DIR_FOLDER[loc.direction], san(loc.bl) || NO_BL];
  if (!parts[0] || !parts[1]) throw new Error('Faltan el activo y el timeframe.');
  if (!parts[2]) throw new Error('La dirección no es válida.');
  return path.join(root, ...parts);
}

// Guarda un snapshot (csv + capturas). Si la estrategia ya existe, lo deja junto a los demás.
function saveSnapshot(root, { num, csvBuf, overview, equity, loc }) {
  num = normNum(num);
  if (!num) throw new Error('El número de estrategia debe tener el formato 2_10_549 (o 2.10.549), o el de MT5: 0.680417.');
  const a = analyzeCsv(csvBuf.toString('utf8'));
  const date = a.metrics.dateTo.slice(0, 10);
  const existing = scan(root).get(num);
  let dir, existed = false, replaced = false;
  if (existing && buildSnapshots(existing, false).some(s => !s.error)) {
    existed = true;
    dir = path.dirname(buildSnapshots(existing, false).find(s => !s.error).csv.file);
  } else {
    if (!loc) throw new Error('Faltan los datos de ubicación.');
    dir = targetDir(root, loc);
  }
  fs.mkdirSync(dir, { recursive: true });
  const base = `${num}__${date}`;
  const csvFile = path.join(dir, base + '.csv');
  replaced = fs.existsSync(csvFile);
  fs.writeFileSync(csvFile, csvBuf);
  const putImg = (f, type) => {
    if (!f) return;
    for (const old of fs.readdirSync(dir)) if (old.startsWith(`${base}_${type}.`)) fs.unlinkSync(path.join(dir, old));
    fs.writeFileSync(path.join(dir, `${base}_${type}.${extOf(f)}`), f.buffer);
  };
  putImg(overview, 'overview'); putImg(equity, 'equity');
  if (existing) {   // mismo periodo guardado con otro nombre: se sustituye, conservando sus capturas si no llegan nuevas
    for (const sn of buildSnapshots(existing, false)) {
      if (sn.error || sn.date !== date || path.resolve(sn.csv.file) === path.resolve(csvFile)) continue;
      replaced = true; fs.unlinkSync(sn.csv.file);
      for (const [t, f] of [['overview', sn.overview], ['equity', sn.equity]]) {
        if (!f || !fs.existsSync(f.file)) continue;
        const dest = path.join(dir, `${base}_${t}${path.extname(f.file)}`);
        if (fs.existsSync(dest)) fs.unlinkSync(f.file); else fs.renameSync(f.file, dest);
      }
    }
  }
  return { num, date, dir, existed, replaced, symbol: a.symbol, direction: a.direction, trades: a.metrics.totalTrades };
}


// Guarda (o reemplaza) una captura suelta de un snapshot. Usa el mismo nombre base que su CSV,
// así queda emparejada aunque el archivo todavía esté suelto (3.6.503.csv -> 3.6.503_overview.png).
function saveCapture(root, num, date, type, file) {
  if (!['overview', 'equity'].includes(type)) throw new Error('Tipo de captura no válido.');
  if (!file || !/^image\//.test(file.mimetype || '')) throw new Error('Eso no parece una imagen.');
  const e = ensureInLib(root, num); if (!e) throw new Error('Estrategia no encontrada.');
  const snaps = buildSnapshots(e, false).filter(x => !x.error);
  const s = snaps.find(x => x.date === date) || snaps[0];
  if (!s) throw new Error('Esta estrategia no tiene ningún CSV legible.');
  const dir = path.dirname(s.csv.file), base = path.basename(s.csv.file, path.extname(s.csv.file));
  for (const old of fs.readdirSync(dir)) if (old.startsWith(`${base}_${type}.`)) fs.unlinkSync(path.join(dir, old));
  const dest = path.join(dir, `${base}_${type}.${extOf(file)}`);
  fs.writeFileSync(dest, file.buffer);
  return { ok: true, file: path.basename(dest), date: s.date };
}


// Deja el CSV MÁS RECIENTE de la estrategia en la carpeta compartida (la que lee la app móvil): <id>.csv, sin fecha.
// Reglas: si ya hay un archivo suelto de esa estrategia (con puntos o con guion bajo) se actualiza ESE, con su mismo nombre;
// si no hay, se crea con puntos (2.51.576.csv). Nunca sobrescribe uno con datos más recientes. No toca ningún otro archivo.
function shareLatest(num, csvBuf, date) {
  if (!SRC || !fs.existsSync(SRC)) return { shared: false, reason: 'sin-carpeta' };
  const cur = scanSource().get(num);
  let dest;
  if (cur) {
    try { if (analyze(cur.file).metrics.dateTo.slice(0, 10) > date) return { shared: false, reason: 'mas-reciente', file: cur.name }; } catch (e) { /* ilegible: se sustituye */ }
    dest = cur.file;
  } else dest = path.join(SRC, num.replace(/_/g, '.') + '.csv');
  if (fs.existsSync(dest) && Buffer.compare(fs.readFileSync(dest), csvBuf) === 0) return { shared: true, file: path.basename(dest), unchanged: true };
  const tmp = path.join(SRC, '.fgx-' + process.pid + '-' + Date.now() + '.tmp');   // escritura atómica: la app móvil nunca ve un archivo a medias
  fs.writeFileSync(tmp, csvBuf); fs.renameSync(tmp, dest);
  return { shared: true, file: path.basename(dest), created: !cur };
}

function removeEmptyDirs(root, dirs) {
  for (let d of dirs) {
    while (d && d !== root && d.startsWith(root)) {
      try { if (fs.readdirSync(d).length) break; fs.rmdirSync(d); } catch (e) { break; }
      d = path.dirname(d);
    }
  }
}

// Mueve todos los archivos de una estrategia a otra ubicación (asset/timeframe/dirección/BL)
// y los deja con el nombre estándar: <número>__<fecha>.csv y _overview / _equity.
function moveStrategy(root, num, loc) {
  const e = ensureInLib(root, num); if (!e) throw new Error('Estrategia no encontrada.');
  const dir = targetDir(root, loc);
  const moves = [], oldDirs = new Set(), used = new Set();
  for (const s of e.snaps.values()) {
    if (!s.csv) continue;
    let base = null;
    try { base = `${num}__${analyze(s.csv.file).metrics.dateTo.slice(0, 10)}`; } catch (err) { /* CSV ilegible: se conserva su nombre */ }
    if (base && used.has(base)) base = null; // dos CSV con la misma fecha: el segundo conserva su nombre
    if (base) used.add(base);
    for (const [f, suffix] of [[s.csv, ''], [s.overview, '_overview'], [s.equity, '_equity']]) {
      if (!f) continue;
      const ext = path.extname(f.name).toLowerCase();
      const dest = path.join(dir, base ? base + suffix + ext : f.name);
      if (path.resolve(dest) === path.resolve(f.file)) continue;
      if (fs.existsSync(dest) || moves.some(m => m[1] === dest)) throw new Error('Ya existe un archivo con ese nombre en el destino: ' + dest);
      moves.push([f.file, dest]); oldDirs.add(path.dirname(f.file));
    }
  }
  if (!moves.length) return { moved: 0 };
  fs.mkdirSync(dir, { recursive: true });
  for (const [from, to] of moves) fs.renameSync(from, to);
  removeEmptyDirs(root, oldDirs);
  return { moved: moves.length, dir };
}


// Clasifica varias estrategias a la vez en la misma ubicación. direction = 'auto' toma la de cada CSV.
// Cada una se procesa por separado: si alguna falla, las demás se hacen igualmente y se informa de cuál falló y por qué.
function bulkMove(root, nums, base) {
  return nums.map(num => {
    try {
      const g = get(root, num); if (!g) throw new Error('Estrategia no encontrada.');
      const direction = base.direction === 'auto' ? g.directionCsv : base.direction;
      moveStrategy(root, num, { asset: base.asset, timeframe: base.timeframe, direction, bl: base.bl });
      return { num, ok: true, direction };
    } catch (e) { return { num, ok: false, error: e.message }; }
  });
}

function setName(root, num, name) {
  const meta = readMeta(root); name = (name || '').trim();
  if (!name || name === num) delete meta.names[num]; else meta.names[num] = name;
  writeMeta(root, meta);
}

/* ---------- migración de la versión anterior (data/strategies.json + data/strategies/<id>/...) ---------- */
// Mira el índice Y las carpetas reales: si el índice perdió entradas (dos PCs sincronizando por Drive),
// las carpetas "huérfanas" con sus capturas se pueden importar igualmente.

// Nombres de la app anterior, p. ej. "(BL2-WF-6.25-ST 2.84.509)": de ahí salen el número (el último x.y.z) y el BL.
const cleanName = n => String(n || '').replace(/^\s*\(+/, '').replace(/\)+\s*$/, '').replace(/\s+/g, ' ').trim();
const numFromName = n => { const t = String(n || ''), m = t.match(/\d+[._]\d+[._]\d+/g); if (m) return normNum(m[m.length - 1]) || ''; const m2 = t.match(/(?<![\d._])\d+[._]\d{5,}(?![\d._])/g); return m2 ? normNum(m2[m2.length - 1]) || '' : ''; };
const blFromName = n => { const m = /\bBL\s*-?\s*(\d+)/i.exec(String(n || '')); return m ? 'BL' + m[1] : ''; };
function legacyScan(dataDir, root) {
  const empty = { dataDir, indexFound: false, indexCount: 0, migratedCount: 0, foldersCount: 0, orphanCount: 0, noDataCount: 0, items: [] };
  try {
    const stratDir = path.join(dataDir, 'strategies'), idx = path.join(dataDir, 'strategies.json');
    const index = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')) : [];
    const folders = fs.existsSync(stratDir) ? fs.readdirSync(stratDir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [];
    if (!index.length && !folders.length) return { ...empty, indexFound: fs.existsSync(idx) };
    const done = root ? readMeta(root).migrated : {};
    const fp = new Map();   // huella de los CSV (Librería + carpeta de origen): nº de trades + balance final
    for (const [num, e] of entries(root).all) for (const sn of buildSnapshots(e, false)) if (!sn.error) fp.set(`${sn.metrics.totalTrades}|${sn.metrics.endBalance}`, num);
    const byId = new Map(index.map(x => [x.id, x]));
    const ids = [...new Set([...index.map(x => x.id), ...folders])];
    const out = { ...empty, indexFound: true, indexCount: index.length, foldersCount: folders.length, items: [] };
    for (const id of ids) {
      if (done[id]) { out.migratedCount++; continue; }
      const entry = byId.get(id), orphan = !entry;
      const sd = path.join(stratDir, id, 'snapshots');
      const dates = fs.existsSync(sd) ? fs.readdirSync(sd).filter(d => fs.existsSync(path.join(sd, d, 'trades.csv'))).sort() : [];
      if (orphan) out.orphanCount++;
      if (!dates.length) { out.noDataCount++; continue; }
      let matchNum = '', an = null;
      for (const d of dates.slice().reverse()) {
        try { an = analyzeCsv(fs.readFileSync(path.join(sd, d, 'trades.csv'), 'utf8')); matchNum = fp.get(`${an.metrics.totalTrades}|${an.metrics.endBalance}`) || ''; } catch (e) { an = null; }
        if (matchNum) break;
      }
      out.items.push({
        id, orphan, snapshots: dates.length,
        name: entry ? cleanName(entry.name) : `(sin nombre) ${id}`,
        asset: entry ? entry.asset : (an ? assetFromSymbol(an.symbol) : ''),
        timeframe: entry ? entry.timeframe : '',
        direction: entry ? entry.direction : (an ? an.direction : 'long'),
        bl: entry ? (blFromName(entry.name) || entry.remesa || '') : '',
        guessNum: matchNum || (entry ? numFromName(entry.name) : ''), matched: !!matchNum, nameNum: entry ? numFromName(entry.name) : ''
      });
    }
    return out;
  } catch (e) { return empty; }
}
const legacyList = (dataDir, root) => legacyScan(dataDir, root).items;
function legacyMigrate(dataDir, root, { id, num, asset, timeframe, direction, bl }) {
  num = normNum(num);
  if (!num) throw new Error('Escribe el número de estrategia, por ejemplo 2_10_549 o 2.10.549.');
  if (!String(asset || '').trim() || !String(timeframe || '').trim()) throw new Error('Faltan el activo y el timeframe.');
  const sd = path.join(dataDir, 'strategies', id, 'snapshots');
  if (!fs.existsSync(sd)) throw new Error('No encuentro los datos antiguos de esa estrategia.');
  let idx = null;
  try { idx = JSON.parse(fs.readFileSync(path.join(dataDir, 'strategies.json'), 'utf8')).find(x => x.id === id); } catch (e) { /* sin índice */ }
  let n = 0;
  for (const d of fs.readdirSync(sd)) {
    const p = path.join(sd, d), csv = path.join(p, 'trades.csv');
    if (!fs.existsSync(csv)) continue;
    const img = type => { const f = fs.readdirSync(p).find(x => x.toLowerCase().startsWith(type + '.')); return f ? { buffer: fs.readFileSync(path.join(p, f)), originalname: f, mimetype: '' } : null; };
    saveSnapshot(root, { num, csvBuf: fs.readFileSync(csv), overview: img('overview'), equity: img('equitychart'), loc: { asset, timeframe, direction, bl } });
    n++;
  }
  if (!n) throw new Error('Esa estrategia antigua no tiene ningún CSV.');
  // Si ya estaba suelta en la carpeta (sin clasificar), la colocamos en su sitio: activo / timeframe / dirección / BL
  const st = scan(root).get(num), first = st && buildSnapshots(st, false).find(x => !x.error);
  if (first && !locOf(first.csv.rel).classified) moveStrategy(root, num, { asset, timeframe, direction, bl });
  const meta = readMeta(root);
  meta.migrated[id] = num;
  if (idx && idx.name) {
    let nm = cleanName(idx.name); const was = numFromName(idx.name);
    if (was && was !== num) nm = nm.replace(new RegExp(was.split('_').join('[._]')), num.replace(/_/g, '.'));   // corrige el número mal escrito en el nombre
    meta.names[num] = nm;
  }
  writeMeta(root, meta);
  return { num, snapshots: n };
}

/* ---------- diagnóstico: qué ve la app en la carpeta ---------- */
function diagnose(root) {
  const files = []; walk(root, [], files);
  const exts = {};
  files.forEach(f => { const e = (path.extname(f.name).toLowerCase() || '(sin extensión)'); exts[e] = (exts[e] || 0) + 1; });
  const csvs = files.filter(f => path.extname(f.name).toLowerCase() === '.csv');
  const valid = [], ignored = [];
  csvs.forEach(f => { const m = NUM.exec(path.basename(f.name, path.extname(f.name))); (m && numKey(m) ? valid : ignored).push(f); });
  const errors = [];
  valid.forEach(f => { try { analyze(f.file); } catch (e) { errors.push({ name: f.name, error: e.message }); } });
  const show = f => [...f.rel, f.name].join('/');
  return { root, totalFiles: files.length, exts, csvCount: csvs.length, validCount: valid.length, ignoredCount: ignored.length, ignored: ignored.slice(0, 20).map(show), errorCount: errors.length, errors: errors.slice(0, 20) };
}


// Beneficios por trade (en orden) del último snapshot de cada estrategia: base de la comparativa SQX vs Demo
const fmtLocal = d => { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
function tradeSeries(root) {
  const out = {};
  let all; try { all = entries(root).all; } catch (e) { return out; }
  for (const [num, entry] of all) {
    try {
      const snaps = buildSnapshots(entry, false).filter(s => !s.error);
      if (!snaps.length) continue;
      const s = snaps[0], tr = parseCsv(fs.readFileSync(s.csv.file, 'utf8')).trades.filter(x => !isNaN(x.profit)), t = tr.map(x => x.profit);
      if (t.length) {
        const rel = s.csv.rel[0] === SIN_CLASIF ? [] : s.csv.rel, loc = locOf(rel);
        out[num] = { p: t, t: tr.map(x => [fmtLocal(x.closeTime), Math.round(x.profit * 100) / 100]), a: s.metrics.dateFrom.slice(0, 10), b: s.metrics.dateTo.slice(0, 10), asset: loc.asset || assetFromSymbol(s.symbol) || '', direction: loc.direction || s.direction || '', tf: loc.timeframe || '', bl: loc.bl || '' };
      }
    } catch (e) { /* esa estrategia no se compara */ }
  }
  return out;
}
module.exports = { numKey, assetFromSymbol, tradeSeries, bulkMove, shareLatest, setSource, scanSource, entries, ensureInLib, adopt, adoptNewer, NUM, IMG, META_FILE, SIN_CLASIF, buildSnapshots, legacyScan, saveCapture, normNum, diagnose, list, get, imagePath, csvPath, saveSnapshot, moveStrategy, setName, legacyList, legacyMigrate, assetFromSymbol, dirFromFolder, DIR_FOLDER, NO_BL, scan, analyze };
