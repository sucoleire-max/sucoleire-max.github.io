// server.js — FGX Strategy Library v0.16.0 (MT4 + MT5)
// Dos carpetas:
//   sqxDir = CSV SQX HISTORICOS  -> carpeta compartida con la app móvil. La app solo escribe ahí UN archivo por estrategia
//                                   (<id>.csv, el más reciente, sin fecha) al subir un CSV; nunca renombra ni mueve nada
//   libDir = Librería FGX        -> donde la app copia, organiza y guarda capturas (por defecto "FGX LIBRERIA", al lado)
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const lib = require('./lib/library');
const segauto = require('./lib/segauto');
const restore = require('./lib/restore');
const demo = require('./lib/demo');
const magics = require('./lib/magics');
const { analyzeCsv } = require('./lib/parse');

const app = express();
const PORT = process.env.PORT || 3000;
const CFG = process.env.FGX_CONFIG || path.join(__dirname, 'config.json');

const readCfg = () => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { return {}; } };
const writeCfg = c => fs.writeFileSync(CFG, JSON.stringify(c, null, 2));
const clean = s => String(s || '').trim().replace(/^["']|["']$/g, '').trim();
// Plataforma de la petición actual: 'mt4' (por defecto) o 'mt5'. Cada una tiene sus PROPIAS carpetas.
// Los manejadores son síncronos, y `wrap` fija la plataforma al empezar cada uno, así que no se mezclan.
let PLAT = 'mt4';
const K = { mt4: { sqx: 'sqxDir', lib: 'libDir', share: 'shareCsv', libName: 'FGX LIBRERIA' }, mt5: { sqx: 'sqxDir5', lib: 'libDir5', share: 'shareCsv5', libName: 'FGX LIBRERIA MT5' } };
const sqxOf = (p, c = readCfg()) => clean(c[K[p].sqx]) || null;
const libOf = (p, c = readCfg()) => {
  const l = clean(c[K[p].lib]); if (l) return l;
  const s = sqxOf(p, c); return s ? path.join(path.dirname(s.replace(/[\\/]+$/, '')), K[p].libName) : null;
};
const sqxRoot = () => sqxOf(PLAT);
const libRoot = () => libOf(PLAT);
const other = p => (p === 'mt4' ? 'mt5' : 'mt4');
const legacyDir = () => { const d = clean(readCfg().dataDir) || './data'; return path.isAbsolute(d) ? d : path.join(__dirname, d); };
const inside = (child, parent) => { const c = path.resolve(child), p = path.resolve(parent); return c === p || c.startsWith(p + path.sep); };

function needRoot(res) {
  const r = sqxRoot();
  if (!r) { res.status(400).json({ error: 'Aún no has elegido la carpeta de tus CSV de SQX. Hazlo en ⚙ Configuración.', code: 'NO_ROOT' }); return null; }
  if (!fs.existsSync(r)) { res.status(400).json({ error: 'No encuentro la carpeta de tus CSV de SQX (¿Drive está sincronizado?): ' + r, code: 'ROOT_MISSING' }); return null; }
  return r;
}
// src = carpeta de SQX (solo lectura) · lib = Librería (se crea al escribir)
function ctx(res, write) {
  const src = needRoot(res); if (!src) return null;
  const l = libRoot();
  const o = other(PLAT), os = sqxOf(o), ol = libOf(o);
  for (const [mine, label] of [[src, 'de SQX'], [l, 'de la Librería']]) for (const theirs of [os, ol]) {
    if (mine && theirs && (inside(mine, theirs) || inside(theirs, mine))) { res.status(400).json({ error: `La carpeta ${label} de ${PLAT.toUpperCase()} se solapa con una carpeta de ${o.toUpperCase()}. MT4 y MT5 tienen que usar carpetas distintas. Cámbialo en ⚙ Configuración.`, code: 'PLAT_OVERLAP' }); return null; }
  }
  if (inside(l, src)) { res.status(400).json({ error: 'La carpeta de la Librería no puede estar dentro de la carpeta de SQX. Cámbiala en ⚙ Configuración.', code: 'LIB_INSIDE' }); return null; }
  if (write) fs.mkdirSync(l, { recursive: true });
  return { src, lib: l };
}
const shareOn = () => readCfg()[K[PLAT].share] !== false;   // por defecto activado
function share(num, buf, date) {
  if (!shareOn()) return { shared: false, reason: 'desactivado' };
  try { return lib.shareLatest(num, buf, date); } catch (e) { return { shared: false, reason: 'error', error: e.message }; }
}
const wrap = fn => (req, res) => { try { PLAT = req.plat || 'mt4'; lib.setSource(sqxRoot()); fn(req, res); } catch (e) { console.error(e); res.status(400).json({ error: e.message || 'Error' }); } };

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 80 * 1024 * 1024 } });
const fields = upload.fields([{ name: 'csv', maxCount: 1 }, { name: 'overview', maxCount: 1 }, { name: 'equity', maxCount: 1 }]);

app.use('/api/seguimiento', express.json({ limit: '25mb' }));
app.use('/api/notes', express.json({ limit: '12mb' }));
app.use('/api/plan-fondeo', express.json({ limit: '1mb' }));
app.use('/api/sim', express.json({ limit: '2mb' }));
app.use(express.json());
// /api/mt5/... usa las mismas rutas que /api/... pero con las carpetas de MT5
app.use((req, res, next) => { if (/^\/api\/mt5\//.test(req.url)) { req.plat = 'mt5'; req.url = req.url.replace(/^\/api\/mt5/, '/api'); } next(); });
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- configuración ---------- */
const demoDirOf = (p = PLAT) => clean(readCfg()[p === 'mt5' ? 'demoDir5' : 'demoDir']) || '';
const platInfo = p => {
  const c = readCfg(), r = sqxOf(p, c), l = libOf(p, c);
  return { sqxDir: r || '', sqxExists: !!(r && fs.existsSync(r)), libDir: l || '', libExists: !!(l && fs.existsSync(l)), shareCsv: c[K[p].share] !== false };
};
app.get('/api/config', wrap((req, res) => {
  const m4 = platInfo('mt4'), ld = legacyDir();
  const lg = lib.legacyScan(ld, m4.libDir);
  const rp = m4.sqxExists && m4.libDir ? restore.plan(m4.sqxDir, m4.libDir) : { needed: false };
  res.json({ ...m4, legacyDir: ld, legacyFound: lg.indexFound, legacyCount: lg.items.length, restoreNeeded: !!rp.needed, mt5: platInfo('mt5'), demoDir: demoDirOf('mt4'), demoExists: !!(demoDirOf('mt4') && fs.existsSync(demoDirOf('mt4'))), demoDir5: demoDirOf('mt5'), demoExists5: !!(demoDirOf('mt5') && fs.existsSync(demoDirOf('mt5'))), vpsDir: clean(readCfg().vpsDir) || '', vpsExists: !!(clean(readCfg().vpsDir) && fs.existsSync(clean(readCfg().vpsDir))), demoAlertDays: Number(readCfg().demoAlertDays) || 7, fondWarn: Number(readCfg().fondWarn) || 20, fondRed: Number(readCfg().fondRed) || 25, fondSkip: String(readCfg().fondSkip || ''), copDir: clean(readCfg().copDir) || '', copExists: !!(clean(readCfg().copDir) && fs.existsSync(clean(readCfg().copDir))), segDir: clean(readCfg().segDir) || '', segExists: !!(clean(readCfg().segDir) && fs.existsSync(clean(readCfg().segDir))) });
}));
app.post('/api/config', wrap((req, res) => {
  const b = req.body, c = readCfg(), n = { ...c };
  if (!clean(b.sqxDir) && !clean(b.sqxDir5)) return res.status(400).json({ error: 'Escribe la ruta de la carpeta de tus CSV de SQX (MT4, MT5 o las dos).' });
  for (const [p, dir, ld, sh] of [['mt4', clean(b.sqxDir), b.libDir, b.shareCsv], ['mt5', clean(b.sqxDir5), b.libDir5, b.shareCsv5]]) {
    const k = K[p], tag = p.toUpperCase();
    if (!dir) { delete n[k.sqx]; delete n[k.lib]; continue; }
    if (!fs.existsSync(dir)) return res.status(409).json({ error: `La carpeta de CSV de SQX de ${tag} no existe: ${dir}`, code: 'NOT_FOUND' });
    if (!fs.statSync(dir).isDirectory()) return res.status(400).json({ error: `La ruta de ${tag} no es una carpeta.` });
    n[k.sqx] = dir;
    if (ld !== undefined) {
      const l = clean(ld);
      if (l) { if (inside(l, dir)) return res.status(400).json({ error: `La Librería de ${tag} no puede estar dentro de su carpeta de SQX.` }); n[k.lib] = l; } else delete n[k.lib];
    }
    if (sh !== undefined) n[k.share] = !!sh;
  }
  // MT4 y MT5 no pueden compartir ni anidar carpetas
  const A = [sqxOf('mt4', n), libOf('mt4', n)].filter(Boolean), B = [sqxOf('mt5', n), libOf('mt5', n)].filter(Boolean);
  for (const x of A) for (const y of B) if (inside(x, y) || inside(y, x)) return res.status(400).json({ error: `Las carpetas de MT4 y MT5 tienen que ser distintas y no estar una dentro de otra:\n${x}\n${y}` });
  for (const [key, tag] of [['demoDir', 'MT4'], ['demoDir5', 'MT5']]) {
    if (b[key] === undefined) continue;
    const d = clean(b[key]);
    if (!d) delete n[key];
    else {
      if (!fs.existsSync(d)) return res.status(409).json({ error: `La carpeta de Demo Real ${tag} no existe: ${d}`, code: 'NOT_FOUND' });
      if (!fs.statSync(d).isDirectory()) return res.status(400).json({ error: `La ruta de Demo Real ${tag} no es una carpeta.` });
      n[key] = d;
    }
  }
  { // Demo MT4 y Demo MT5 tampoco comparten carpeta
    const a = clean(n.demoDir), c5 = clean(n.demoDir5);
    if (a && c5 && (inside(a, c5) || inside(c5, a))) return res.status(400).json({ error: `Las carpetas de Demo Real MT4 y MT5 tienen que ser distintas y no estar una dentro de otra:\n${a}\n${c5}` });
  }
  if (b.vpsDir !== undefined) {
    const d = clean(b.vpsDir);
    if (!d) delete n.vpsDir;
    else {
      if (!fs.existsSync(d)) return res.status(409).json({ error: `La carpeta de Cuentas VPS no existe: ${d}`, code: 'NOT_FOUND' });
      if (!fs.statSync(d).isDirectory()) return res.status(400).json({ error: 'La ruta de Cuentas VPS no es una carpeta.' });
      n.vpsDir = d;
    }
  }
  if (b.copDir !== undefined) {
    const d = clean(b.copDir);
    if (!d) delete n.copDir;
    else {
      if (!fs.existsSync(d)) return res.status(409).json({ error: `La carpeta del Copiador no existe: ${d}`, code: 'NOT_FOUND' });
      if (!fs.statSync(d).isDirectory()) return res.status(400).json({ error: 'La ruta del Copiador no es una carpeta.' });
      n.copDir = d;
    }
  }
  if (b.segDir !== undefined) {
    const d = clean(b.segDir);
    if (!d) delete n.segDir;
    else {
      if (!fs.existsSync(d)) return res.status(409).json({ error: `La carpeta de Seguimiento no existe: ${d}`, code: 'NOT_FOUND' });
      if (!fs.statSync(d).isDirectory()) return res.status(400).json({ error: 'La ruta de Seguimiento no es una carpeta.' });
      n.segDir = d;
    }
  }
  if (b.fondWarn !== undefined) n.fondWarn = Math.max(1, Math.min(365, parseInt(b.fondWarn, 10) || 20));
  if (b.fondRed !== undefined) n.fondRed = Math.max(1, Math.min(365, parseInt(b.fondRed, 10) || 25));
  if (b.fondSkip !== undefined) n.fondSkip = String(b.fondSkip || '').slice(0, 400);
  if (b.demoAlertDays !== undefined) n.demoAlertDays = Math.max(1, Math.min(365, parseInt(b.demoAlertDays, 10) || 7));
  if (b.dataDir !== undefined && clean(b.dataDir)) n.dataDir = clean(b.dataDir);
  writeCfg(n);
  res.json({ ok: true });
}));

/* ---------- restaurar la carpeta de SQX ---------- */
app.get('/api/restore/plan', wrap((req, res) => { if (PLAT !== 'mt4') return res.status(404).json({ error: 'No aplica a MT5.' }); const c = ctx(res); if (!c) return; res.json(restore.plan(c.src, c.lib)); }));
app.post('/api/restore/apply', wrap((req, res) => { if (PLAT !== 'mt4') return res.status(404).json({ error: 'No aplica a MT5.' }); const c = ctx(res, true); if (!c) return; res.json(restore.apply(c.src, c.lib)); }));

/* ---------- Librería ---------- */
app.get('/api/library', wrap((req, res) => { const c = ctx(res); if (!c) return; res.json(lib.list(c.lib)); }));
app.get('/api/library/diagnose', wrap((req, res) => { const r = needRoot(res); if (!r) return; res.json(lib.diagnose(r)); }));
app.get('/api/library/:num', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const s = lib.get(c.lib, req.params.num);
  if (!s) return res.status(404).json({ error: 'Estrategia no encontrada.' });
  res.json(s);
}));
app.get('/api/library/:num/img/:date/:type', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const p = lib.imagePath(c.lib, req.params.num, req.params.date, req.params.type);
  if (!p) return res.status(404).end();
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.resolve(p));
}));

// Descarga del CSV de un snapshot (copia exacta del archivo que guarda la Librería)
app.get('/api/library/:num/csv/:date', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const p = lib.csvPath(c.lib, req.params.num, req.params.date);
  if (!p || !fs.existsSync(p)) return res.status(404).json({ error: 'No encuentro el CSV de ese snapshot.' });
  res.download(path.resolve(p), `${req.params.num}__${req.params.date}.csv`);
}));

// Lee el CSV antes de guardar: sugiere activo/dirección y avisa si el número ya existe en la Librería
app.post('/api/library/inspect', fields, wrap((req, res) => {
  if (!req.files || !req.files.csv) return res.status(400).json({ error: 'Falta el CSV.' });
  const a = analyzeCsv(req.files.csv[0].buffer.toString('utf8'));
  const out = { symbol: a.symbol, asset: lib.assetFromSymbol(a.symbol), direction: a.direction, trades: a.metrics.totalTrades, dateFrom: a.metrics.dateFrom.slice(0, 10), dateTo: a.metrics.dateTo.slice(0, 10) };
  const m = /^(\d+)[._](\d+)(?:[._](\d+))?/.exec(path.basename(req.body.filename || '', '.csv'));
  out.numFromName = m ? (lib.numKey(m) || '') : '';
  const r = sqxRoot(), l = libRoot(), num = lib.normNum(req.body.num) || out.numFromName;
  if (r && l && fs.existsSync(r) && num) {
    const ex = lib.get(l, num);
    if (ex && !ex.source) out.existing = { name: ex.name, asset: ex.asset, timeframe: ex.timeframe, direction: ex.direction, bl: ex.bl, sameDate: ex.snapshots.some(s => s.date === out.dateTo) };
  }
  res.json(out);
}));

// Nueva estrategia (o nuevo snapshot si el número ya está en la Librería)
app.post('/api/library', fields, wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  if (!req.files || !req.files.csv) return res.status(400).json({ error: 'Falta el CSV.' });
  const b = req.body;
  const out = lib.saveSnapshot(c.lib, {
    num: clean(b.num), csvBuf: req.files.csv[0].buffer,
    overview: req.files.overview && req.files.overview[0], equity: req.files.equity && req.files.equity[0],
    loc: { asset: clean(b.asset), timeframe: clean(b.timeframe), direction: b.direction, bl: clean(b.bl) }
  });
  if (!out.existed && clean(b.name)) lib.setName(c.lib, out.num, clean(b.name));
  out.shared = share(out.num, req.files.csv[0].buffer, out.date);
  res.json(out);
}));
// Nuevo snapshot en una estrategia existente
app.post('/api/library/:num/snapshots', fields, wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  if (!req.files || !req.files.csv) return res.status(400).json({ error: 'Falta el CSV.' });
  if (!lib.ensureInLib(c.lib, req.params.num)) return res.status(404).json({ error: 'Estrategia no encontrada.' });
  const out = lib.saveSnapshot(c.lib, { num: req.params.num, csvBuf: req.files.csv[0].buffer, overview: req.files.overview && req.files.overview[0], equity: req.files.equity && req.files.equity[0] });
  out.shared = share(out.num, req.files.csv[0].buffer, out.date);
  res.json(out);
}));
// El CSV de la carpeta de SQX tiene datos más recientes: se añade a la Librería como snapshot
app.post('/api/library/:num/adopt-newer', wrap((req, res) => { const c = ctx(res, true); if (!c) return; res.json(lib.adoptNewer(c.lib, req.params.num)); }));
// Captura suelta (Overview o Equity)
app.post('/api/library/:num/captures', upload.single('image'), wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  res.json(lib.saveCapture(c.lib, req.params.num, req.body.date, req.body.type, req.file));
}));
// Clasificar varias estrategias de golpe (mismo activo, timeframe, dirección y BL)
app.post('/api/library/bulk-classify', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  const b = req.body, nums = (b.nums || []).map(x => String(x));
  if (!nums.length) return res.status(400).json({ error: 'No hay estrategias seleccionadas.' });
  if (!clean(b.asset) || !clean(b.timeframe)) return res.status(400).json({ error: 'Faltan el activo y el timeframe.' });
  res.json(lib.bulkMove(c.lib, nums, { asset: clean(b.asset), timeframe: clean(b.timeframe), direction: b.direction || 'auto', bl: clean(b.bl) }));
}));
// Editar: nombre y/o ubicación (si cambia la ubicación se mueven los archivos DENTRO de la Librería)
app.patch('/api/library/:num', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  const num = req.params.num, b = req.body;
  const cur = lib.get(c.lib, num); if (!cur) return res.status(404).json({ error: 'Estrategia no encontrada.' });
  let moved = 0;
  if (b.asset !== undefined || b.timeframe !== undefined || b.direction !== undefined || b.bl !== undefined) {
    const loc = { asset: clean(b.asset !== undefined ? b.asset : cur.asset), timeframe: clean(b.timeframe !== undefined ? b.timeframe : cur.timeframe), direction: b.direction || cur.direction, bl: clean(b.bl !== undefined ? b.bl : cur.bl) };
    moved = lib.moveStrategy(c.lib, num, loc).moved;
  }
  if (b.name !== undefined) lib.setName(c.lib, num, b.name);
  res.json({ ok: true, moved });
}));

/* ---------- Demo Real MT4 / MT5 (solo lectura) ---------- */
function demoRead(res) {
  const tag = PLAT.toUpperCase(), d = demoDirOf();
  if (!d) { res.status(400).json({ error: `Aún no has elegido la carpeta de Demo Real ${tag}. Hazlo en ⚙ Configuración.`, code: 'NO_DEMO' }); return null; }
  if (!fs.existsSync(d)) { res.status(400).json({ error: `No encuentro la carpeta de Demo Real ${tag} (¿Drive está sincronizado?): ` + d, code: 'DEMO_MISSING' }); return null; }
  const r = demo.readAccounts(d, new Set(lib.scanSource().keys()));
  r.alertDays = Number(readCfg().demoAlertDays) || 7;
  return r;
}
app.get('/api/demo', wrap((req, res) => { const r = demoRead(res); if (r) res.json(r); }));
// Descarga del CSV de un EA de una cuenta de Demo Real (mismo formato que el EA Exporter)
app.get('/api/demo/csv', wrap((req, res) => {
  const d = demoDirOf(); if (!d || !fs.existsSync(d)) return res.status(400).json({ error: 'No encuentro la carpeta de Demo Real.' });
  const file = path.basename(String(req.query.file || '')), ea = String(req.query.ea || '');
  if (!/^ea_trades_.*\.csv/i.test(file) || !ea) return res.status(400).json({ error: 'Petición no válida.' });
  const full = path.join(d, file); if (!fs.existsSync(full)) return res.status(404).json({ error: 'No encuentro el archivo de la cuenta.' });
  const txt = demo.exportEA(full, ea, new Set(lib.scanSource().keys()));
  if (!txt) return res.status(404).json({ error: 'Ese EA no tiene operaciones en esta cuenta.' });
  const acc = file.replace(/^EA_Trades_/i, '').replace(/\.csv.*$/i, '').replace(/[^\w\-()]+/g, '_');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="EA_${ea.replace(/[^\w]/g, '.')}_${acc}.csv"`);
  res.send(txt);
}));
// Registro de magics (Demo Real): se acumula en registro_magics.json dentro de la carpeta de la Librería de la plataforma. Nunca borra nada.
app.get('/api/magics', wrap((req, res) => {
  const r = demoRead(res); if (!r) return;
  const dir = libRoot(), today = new Date().toISOString().slice(0, 10);
  const reg = dir && fs.existsSync(dir) ? magics.load(dir) : { version: 1, items: [] };
  const changed = magics.merge(reg, magics.build(r.accounts), today);
  let saved = false, warn = '';
  if (dir && fs.existsSync(dir)) { if (changed || !fs.existsSync(path.join(dir, magics.FILE))) { try { magics.save(dir, reg); saved = true; } catch (e) { warn = 'No he podido guardar el registro: ' + e.message; } } else saved = true; }
  else warn = 'Aún no hay carpeta de la Librería ' + PLAT.toUpperCase() + ': el registro se ve pero no se guarda.';
  res.json({ items: reg.items, accounts: r.accounts.map(a => a.name), file: dir ? path.join(dir, magics.FILE) : '', saved, warn, today, alertDays: Number(readCfg().demoAlertDays) || 7 });
}));

// Cuentas VPS (solo lectura): otra carpeta de Drive con los EA_Trades_*.csv del VPS. Sirve para MT4 y MT5 a la vez.
// Rachas: racha actual en Demo real frente a la peor racha del backtest (SQX) de cada EA, por cuenta
const runsOf = (p) => { const r = []; let c = 0; for (const v of p) { if (v < 0) c++; else { if (c) r.push(c); c = 0; } } if (c) r.push(c); return r; };
const trailLoss = (p) => { let c = 0, l = 0; for (let i = p.length - 1; i >= 0 && p[i] < 0; i--) { c++; l += p[i]; } return { c, l }; };
const monthsOf = (rows) => { const m = {}; for (const [d, v] of rows) { const k = String(d).slice(0, 7); m[k] = (m[k] || 0) + v; } return Object.keys(m).sort().map(k => m[k]); };
app.get('/api/rachas', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const bt = lib.tradeSeries(c.lib), d = demoDirOf();
  if (!d || !fs.existsSync(d)) return res.json({ configured: false, items: [], nodata: [], accounts: [] });
  const sq = {};
  for (const [id, v] of Object.entries(bt)) {
    const rows = (v.t || []).slice().sort((a, b) => (a[0] < b[0] ? -1 : 1)), p = rows.map(x => x[1]), r = runsOf(p), mm = monthsOf(rows), mr = runsOf(mm);
    if (!p.length) continue;
    sq[id] = { max: r.length ? Math.max(...r) : 0, avg: r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0, maxM: mr.length ? Math.max(...mr) : 0, n: p.length, asset: v.asset || '', tf: String(v.tf || '').toUpperCase(), dir: v.direction || '' };
  }
  const known = new Set(lib.scanSource().keys()), r = demo.readAccounts(d, known), items = [], nodata = new Set();
  for (const a of r.accounts) {
    const by = {};
    for (const t of a.trades) (by[t[0]] = by[t[0]] || []).push([t[6], t[8]]);
    for (const [id, rows0] of Object.entries(by)) {
      const q = sq[id]; if (!q) { nodata.add(id); continue; }
      const rows = rows0.sort((x, y) => (x[0] < y[0] ? -1 : 1)), p = rows.map(x => x[1]), tl = trailLoss(p), mm = monthsOf(rows), tm = trailLoss(mm);
      const pT = q.max > 0 ? tl.c / q.max * 100 : 0, pM = q.maxM > 0 ? tm.c / q.maxM * 100 : 0;
      items.push({ id, acc: a.name, asset: q.asset, tf: q.tf, dir: q.dir, cur: tl.c, curM: tm.c, loss: Math.round(tl.l * 100) / 100, last: rows[rows.length - 1][0], n: p.length, sq: { max: q.max, avg: Math.round(q.avg * 100) / 100, maxM: q.maxM, n: q.n }, pT, pM, risk: Math.max(pT, pM) });
    }
  }
  res.json({ configured: true, items, nodata: [...nodata], accounts: r.accounts.map(a => a.name) });
}));
const copier = require('./lib/copier');
app.get('/api/copier', wrap((req, res) => {
  const c = readCfg(), d = clean(c.copDir);
  if (!d) return res.json({ configured: false });
  if (!fs.existsSync(d)) return res.json({ configured: true, exists: false, dir: d });
  const extra = [clean(c.vpsDir), clean(c.demoDir), clean(c.demoDir5)].filter(x => x && fs.existsSync(x));
  res.json({ configured: true, exists: true, dir: d, now: new Date().toISOString(), ...copier.read(d, extra) });
}));
app.get('/api/vps', wrap((req, res) => {
  const c = readCfg(), d = clean(c.vpsDir);
  if (!d) return res.status(400).json({ error: 'Aún no has elegido la carpeta de Cuentas VPS. Hazlo en ⚙ Configuración.', code: 'NO_DEMO' });
  if (!fs.existsSync(d)) return res.status(400).json({ error: 'No encuentro la carpeta de Cuentas VPS (¿Drive está sincronizado?): ' + d, code: 'DEMO_MISSING' });
  const known = new Set();
  try { for (const p of ['mt4', 'mt5']) { const s = sqxOf(p, c); if (s && fs.existsSync(s)) { lib.setSource(s); lib.scanSource().forEach((v, k) => known.add(k)); } } } finally { lib.setSource(sqxRoot()); }
  const r = demo.readAccounts(d, known);
  r.alertDays = Number(c.demoAlertDays) || 7;
  res.json(r);
}));

// Grupos de Cuentas VPS (Madres / Fondeadas / Examen / Capital propio) y "Mi vista": un solo archivo pequeño dentro de la carpeta de Cuentas VPS.
// No toca ningún CSV. Si se borra, solo hay que volver a clasificar.
const VGFILE = 'grupos_vps.json', VGKEYS = ['madres', 'fondeadas', 'examen', 'propio', 'darwins'];
function vpsGroupsPath() { const c = readCfg(), d = clean(c.vpsDir); return d && fs.existsSync(d) ? path.join(d, VGFILE) : ''; }
app.get('/api/vps-groups', wrap((req, res) => {
  const f = vpsGroupsPath(); let j = {};
  if (f) { try { j = JSON.parse(fs.readFileSync(f, 'utf8')) || {}; } catch (e) { j = {}; } }
  res.json({ assign: j.assign || {}, kw: j.kw || {}, view: Array.isArray(j.view) ? j.view : [], file: f, canSave: !!f });
}));
app.put('/api/vps-groups', wrap((req, res) => {
  const f = vpsGroupsPath(); if (!f) return res.status(400).json({ error: 'No encuentro la carpeta de Cuentas VPS: no puedo guardar los grupos.' });
  const b = req.body || {}, assign = {}, kw = {}, view = [];
  Object.entries(b.assign && typeof b.assign === 'object' ? b.assign : {}).slice(0, 500).forEach(([k, v]) => { if (VGKEYS.includes(v)) assign[String(k).slice(0, 160)] = v; });
  VGKEYS.forEach(k => { const v = b.kw && b.kw[k]; if (typeof v === 'string' && v.trim()) kw[k] = v.trim().slice(0, 120); });
  (Array.isArray(b.view) ? b.view : []).slice(0, 500).forEach(n => { n = String(n).slice(0, 160); if (n && !view.includes(n)) view.push(n); });
  const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify({ version: 1, assign, kw, view }, null, 2)); fs.renameSync(tmp, f);
  res.json({ ok: true, assign, kw, view });
}));

// Comparativa SQX vs Demo: beneficios por trade del backtest (Librería de la plataforma) + trades demo de todas sus cuentas, por estrategia
app.get('/api/compare', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const bt = lib.tradeSeries(c.lib), r = demoRead(res); if (!r) return;
  const dm = {};
  for (const a of r.accounts) for (const t of a.trades) { if (t[9] === 0 || t[9] === 3 && !bt[t[0]]) continue; (dm[t[0]] = dm[t[0]] || []).push([t[6], t[8], a.name]); }
  Object.values(dm).forEach(v => v.sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  res.json({ bt, dm, accounts: r.accounts.map(a => a.name), errors: r.errors });
}));



/* ---------- Seguimiento de sistemas (hojas editables; carpeta propia: seguimiento.json + copias/) ---------- */
const segRoot = () => { const d = clean(readCfg().segDir); return d && fs.existsSync(d) && fs.statSync(d).isDirectory() ? d : ''; };
const segFile = d => path.join(d, 'seguimiento.json'), segCop = d => path.join(d, 'copias');
const segSeed = () => path.join(__dirname, 'seed', 'seguimiento_inicial.json');
const today = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
function segMtime(d) { try { return Math.round(fs.statSync(segFile(d)).mtimeMs); } catch (e) { return 0; } }
function segBackup(d, tag) {
  const f = segFile(d); if (!fs.existsSync(f)) return;
  const cd = segCop(d); fs.mkdirSync(cd, { recursive: true });
  const name = tag ? `seguimiento_${tag}.json` : `seguimiento_${today()}.json`;
  if (!tag && fs.existsSync(path.join(cd, name))) return;
  fs.copyFileSync(f, path.join(cd, name));
  const all = fs.readdirSync(cd).filter(x => /^seguimiento_\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort();
  all.slice(0, Math.max(0, all.length - 30)).forEach(x => { try { fs.unlinkSync(path.join(cd, x)); } catch (e) { /* ok */ } });
}
function segValid(o) { return o && typeof o === 'object' && Array.isArray(o.sheets) && o.sheets.every(h => h && typeof h.name === 'string' && Array.isArray(h.cols) && Array.isArray(h.rows)); }
function segWrite(d, data) { const f = segFile(d), tmp = f + '.tmp'; segBackup(d); fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, f); return segMtime(d); }
app.get('/api/seguimiento', wrap((req, res) => {
  const d = segRoot(); if (!d) return res.json({ configured: !!clean(readCfg().segDir), dir: clean(readCfg().segDir) || '', data: null });
  let data = null; try { data = JSON.parse(fs.readFileSync(segFile(d), 'utf8')); } catch (e) { data = null; }
  res.json({ configured: true, dir: d, data: segValid(data) ? data : null, mtime: segMtime(d), seed: !data && fs.existsSync(segSeed()) });
}));
app.put('/api/seguimiento', wrap((req, res) => {
  const d = segRoot(); if (!d) return res.status(409).json({ error: 'Elige primero la carpeta de Seguimiento en ⚙.', code: 'NO_DIR' });
  const b = req.body || {}; if (!segValid(b.data)) return res.status(400).json({ error: 'Datos de Seguimiento no válidos.' });
  const cur = segMtime(d);
  if (cur && b.baseMtime !== undefined && Math.abs(cur - Number(b.baseMtime)) > 1 && !b.force) return res.status(409).json({ error: 'El archivo de Seguimiento cambió desde fuera (otro ordenador o Drive).', code: 'CHANGED', mtime: cur });
  res.json({ ok: true, mtime: segWrite(d, b.data) });
}));
app.post('/api/seguimiento/seed', wrap((req, res) => {
  const d = segRoot(); if (!d) return res.status(409).json({ error: 'Elige primero la carpeta de Seguimiento en ⚙.', code: 'NO_DIR' });
  if (fs.existsSync(segFile(d))) return res.status(409).json({ error: 'Ya hay datos de Seguimiento en esa carpeta; no los piso.', code: 'EXISTS' });
  const data = JSON.parse(fs.readFileSync(segSeed(), 'utf8')); res.json({ ok: true, mtime: segWrite(d, data), data });
}));
/* ---- Apuntar un EA en Seguimiento al guardarlo (filas automáticas desde el CSV; nunca se borra ni se pisa nada sin preguntar) ---- */
const segMapFile = d => path.join(d, 'seguimiento_mapa.json');
const readSegMap = d => { try { const j = JSON.parse(fs.readFileSync(segMapFile(d), 'utf8')); return j && j.map ? j : { version: 1, map: {} }; } catch (e) { return { version: 1, map: {} }; } };
const segTemplate = ['Parameters', 'Entry Indicadores', 'Price Indicadores', 'Nombre', 'El mejor WF', 'Fecha future', 'Avg.Trade Mes', 'Ret/DD Original', 'Ret/DD Opti.', 'SQN', 'Ratio (RR)', 'E.Chart', 'MAX DD', 'Comentarios'];
const segPlatOf = h => (h.plat || 'mt4');
const colOf = (h, name) => h.cols.findIndex(c => String(c).trim().toLowerCase() === name.toLowerCase());
const rowNum = (h, r) => { const i = colOf(h, 'Nombre'); return i < 0 ? '' : segauto.dotted(r.v[i]); };
function segEaInfo(b) {
  PLAT = b.plat === 'mt5' ? 'mt5' : 'mt4'; lib.setSource(sqxRoot());
  const c = ctx({ status: () => ({ json: x => { throw new Error(x.error); } }) }); if (!c) throw new Error('Falta la carpeta de la Librería.');
  const ea = lib.get(c.lib, String(b.num)); if (!ea) throw new Error('Estrategia no encontrada.');
  const snap = ea.snapshots.find(x => x.date === b.date) || ea.snapshots[0];
  const csvFile = lib.csvPath(c.lib, ea.num, snap.date); if (!csvFile) throw new Error('No encuentro el CSV de esa estrategia.');
  const met = segauto.segMetrics(fs.readFileSync(csvFile, 'utf8'));
  const folder = ea.classified ? [ea.asset, ea.timeframe, lib.DIR_FOLDER[ea.direction] || ea.direction, ea.bl].filter(Boolean) : [];
  return { ea, snap, met, key: folder.length ? PLAT + '|' + folder.join('/').toUpperCase() : '', folder };
}
app.post('/api/seguimiento/plan', wrap((req, res) => {
  const b = req.body || {}, d = segRoot();
  if (!d) return res.json({ configured: false });
  let data = null; try { data = JSON.parse(fs.readFileSync(segFile(d), 'utf8')); } catch (e) { data = null; }
  if (!segValid(data)) return res.json({ configured: true, noData: true });
  const i = segEaInfo(b), plat = PLAT, sheets = data.sheets.filter(h => segPlatOf(h) === plat);
  const mp = readSegMap(d).map[i.key], mapped = mp ? sheets.find(h => h.id === mp.id) || sheets.find(h => h.name === mp.name) : null;
  const n = segauto.dotted(i.ea.num), dups = [];
  sheets.forEach(h => h.rows.forEach((r, ri) => { if (n && rowNum(h, r) === n) dups.push({ sheetId: h.id, sheetName: h.name, group: h.group || 'Sin grupo', row: ri, inMapped: !!mapped && mapped.id === h.id, vals: Object.fromEntries(['Avg.Trade Mes', 'Ret/DD Original', 'SQN', 'MAX DD'].map(k => [k, colOf(h, k) >= 0 ? r.v[colOf(h, k)] : ''])) }); }));
  const groups = [...new Set(sheets.map(h => h.group || 'Sin grupo'))];
  res.json({
    configured: true, num: i.ea.num, name: i.ea.name, date: i.snap.date, key: i.key, folder: i.folder.join(' / '),
    mapped: mapped ? { id: mapped.id, name: mapped.name, group: mapped.group || 'Sin grupo' } : null,
    suggest: { group: segauto.guessGroup(i.ea.asset || i.ea.assetSuggestion, groups), sheet: [i.ea.asset, i.ea.bl].filter(Boolean).join(' ') || i.ea.name },
    dups, groups, sheets: sheets.map(h => ({ id: h.id, name: h.name, group: h.group || 'Sin grupo' })),
    metrics: { trades: i.met.trades, avgTradeMes: i.met.avgTradeMes, retDD: i.met.retDD, sqn: i.met.sqn, rr: i.met.rr, maxDD: i.met.maxDD, ops: i.met.trades, echart: i.met.echart }
  });
}));
app.post('/api/seguimiento/apply', wrap((req, res) => {
  const b = req.body || {}, d = segRoot(); if (!d) return res.status(409).json({ error: 'Elige primero la carpeta de Seguimiento en ⚙.', code: 'NO_DIR' });
  let data = null; try { data = JSON.parse(fs.readFileSync(segFile(d), 'utf8')); } catch (e) { data = null; }
  if (!segValid(data)) return res.status(409).json({ error: 'Todavía no hay datos de Seguimiento en esa carpeta. Ábrela primero en la pestaña Seguimiento.', code: 'NO_DATA' });
  const i = segEaInfo(b), plat = PLAT;
  const setCells = (h, row) => { Object.entries(i.met.cells).forEach(([k, v]) => { const ci = colOf(h, k); if (ci >= 0) row.v[ci] = v; }); const ni = colOf(h, 'Nombre'); if (ni >= 0) row.v[ni] = segauto.dotted(i.ea.num); };
  const bak = () => { const tag = 'antes_auto_' + today(); if (!fs.existsSync(path.join(segCop(d), `seguimiento_${tag}.json`))) segBackup(d, tag); };
  let target, row, action = b.mode;
  if (action === 'skip') return res.json({ ok: true, skipped: true });
  if (action === 'update') {
    const h = data.sheets.find(x => x.id === b.dupSheetId && segPlatOf(x) === plat), r = h && h.rows[b.dupRow];
    if (!h || !r || rowNum(h, r) !== segauto.dotted(i.ea.num)) return res.status(409).json({ error: 'La fila cambió desde que la vi; no toco nada. Vuelve a intentarlo.', code: 'STALE' });
    bak(); while (r.v.length < h.cols.length) r.v.push(''); setCells(h, r); h.upd = today();
    return res.json({ ok: true, mtime: segWrite(d, data), sheet: h.name, sheetId: h.id, row: b.dupRow, group: h.group || 'Sin grupo', updated: true });
  }
  if (action !== 'new') return res.status(400).json({ error: 'Acción no válida.' });
  if (b.sheetId) { target = data.sheets.find(x => x.id === b.sheetId && segPlatOf(x) === plat); if (!target) return res.status(404).json({ error: 'No encuentro esa hoja.' }); }
  else {
    const name = String((b.newSheet || {}).name || '').trim(), group = String((b.newSheet || {}).group || '').trim() || 'General';
    if (!name) return res.status(400).json({ error: 'Escribe el nombre de la hoja.' });
    if (data.sheets.some(x => segPlatOf(x) === plat && x.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: `Ya existe una hoja llamada «${name}».`, code: 'SHEET_EXISTS' });
    const ref = data.sheets.find(x => segPlatOf(x) === plat && colOf(x, 'Nombre') >= 0);
    target = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, group, plat, note: '', color: '', cols: ref ? [...ref.cols] : [...segTemplate], rows: [], upd: today() };
    bak(); data.sheets.push(target);
  }
  bak();
  const n = target.cols.length, blank = r => !r.v.some(x => String(x).trim());
  row = { v: new Array(n).fill('') }; setCells(target, row);
  row.bg = {}; Object.keys(i.met.cells).concat(['Nombre']).forEach(k => { const ci = colOf(target, k); if (ci >= 0) row.bg[ci] = '#18b4ff'; });
  const free = target.rows.findIndex(blank); let at; if (free >= 0 && free === target.rows.length - 1) { target.rows[free] = row; at = free; } else { target.rows.push(row); at = target.rows.length - 1; }
  target.upd = today();
  if (b.remember && i.key) { const m = readSegMap(d); m.map[i.key] = { id: target.id, name: target.name, group: target.group || 'Sin grupo' }; fs.writeFileSync(segMapFile(d), JSON.stringify(m, null, 1)); }
  res.json({ ok: true, mtime: segWrite(d, data), sheet: target.name, sheetId: target.id, row: at, group: target.group || 'Sin grupo', created: !b.sheetId });
}));
app.post('/api/seguimiento/find', wrap((req, res) => {
  const b = req.body || {}, d = segRoot(); if (!d) return res.json({ configured: false, rows: [], preferred: null });
  let data = null; try { data = JSON.parse(fs.readFileSync(segFile(d), 'utf8')); } catch (e) { data = null; }
  if (!segValid(data)) return res.json({ configured: true, rows: [], preferred: null });
  PLAT = b.plat === 'mt5' ? 'mt5' : 'mt4';
  const n = segauto.dotted(b.num), sheets = data.sheets.filter(h => segPlatOf(h) === PLAT), rows = [];
  sheets.forEach(h => h.rows.forEach((r, ri) => { if (n && rowNum(h, r) === n) rows.push({ sheetId: h.id, sheetName: h.name, group: h.group || 'Sin grupo', row: ri }); }));
  const folder = [b.asset, b.timeframe, lib.DIR_FOLDER[b.direction] || b.direction, b.bl].filter(Boolean), key = folder.length === 4 ? PLAT + '|' + folder.join('/').toUpperCase() : '';
  const mp = key ? readSegMap(d).map[key] : null;
  const preferred = mp ? rows.find(r => r.sheetId === mp.id) || null : null;
  res.json({ configured: true, rows, preferred });
}));
app.get('/api/seguimiento/backups', wrap((req, res) => {
  const d = segRoot(); if (!d) return res.json({ list: [] });
  let list = []; try { list = fs.readdirSync(segCop(d)).filter(x => /^seguimiento_.*\.json$/.test(x)).map(x => { const st = fs.statSync(path.join(segCop(d), x)); let n = 0, h = 0; try { const j = JSON.parse(fs.readFileSync(path.join(segCop(d), x), 'utf8')); h = j.sheets.length; n = j.sheets.reduce((a, s) => a + s.rows.length, 0); } catch (e) { /* ok */ } return { name: x, size: st.size, sheets: h, rows: n, mtime: Math.round(st.mtimeMs) }; }).sort((a, b) => (a.name < b.name ? 1 : -1)); } catch (e) { /* sin copias */ }
  res.json({ list });
}));
app.post('/api/seguimiento/restore', wrap((req, res) => {
  const d = segRoot(); if (!d) return res.status(409).json({ error: 'Elige primero la carpeta de Seguimiento en ⚙.', code: 'NO_DIR' });
  const name = String((req.body || {}).name || ''); if (!/^seguimiento_[\w.-]+\.json$/.test(name)) return res.status(400).json({ error: 'Nombre de copia no válido.' });
  const f = path.join(segCop(d), name); if (!fs.existsSync(f)) return res.status(404).json({ error: 'No encuentro esa copia.' });
  const data = JSON.parse(fs.readFileSync(f, 'utf8')); if (!segValid(data)) return res.status(400).json({ error: 'La copia no es válida.' });
  segBackup(d, 'antes_de_restaurar'); const tmp = segFile(d) + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, segFile(d));
  res.json({ ok: true, mtime: segMtime(d), data });
}));

/* exportar a .xlsx (sin dependencias: se arma el zip a mano) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const zlib = require('zlib'), parts = [], cen = []; let off = 0;
  for (const [name, str] of files) {
    const nb = Buffer.from(name), raw = Buffer.from(str, 'utf8'), def = zlib.deflateRawSync(raw), crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0x21000000 >>> 0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(def.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nb.length, 26);
    parts.push(h, nb, def);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0x21000000 >>> 0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(def.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    cen.push(c, nb); off += 30 + nb.length + def.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const colL = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
function segXlsx(data) {
  const rgba = h => 'FF' + String(h || '').replace('#', '').toUpperCase();
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FF0B1626"/></patternFill></fill>'];
  const fonts = ['<font><sz val="10"/><name val="Calibri"/></font>', '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>', '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"><alignment wrapText="1" vertical="center"/></xf>'];
  const fmap = new Map(), fomap = new Map(), xmap = new Map();
  const fillId = c => { if (!c) return 0; if (!fmap.has(c)) { fmap.set(c, fills.length); fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="${rgba(mixDark(c))}"/></patternFill></fill>`); } return fmap.get(c); };
  const fontId = c => { if (!c) return 0; if (!fomap.has(c)) { fomap.set(c, fonts.length); fonts.push(`<font><sz val="10"/><color rgb="${rgba(c)}"/><name val="Calibri"/></font>`); } return fomap.get(c); };
  const mixDark = c => { const n = parseInt(c.replace('#', ''), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, k = 0.28; const m = (x, y) => Math.round(x * k + y * (1 - k)); return '#' + [m(r, 255), m(g, 255), m(b, 255)].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const xf = (bg, fg) => { const key = (bg || '') + '|' + (fg || ''); if (!xmap.has(key)) { xmap.set(key, xfs.length); xfs.push(`<xf numFmtId="0" fontId="${fontId(fg)}" fillId="${fillId(bg)}" borderId="0" applyFont="1" applyFill="1"><alignment wrapText="1" vertical="top"/></xf>`); } return xmap.get(key); };
  const sheetsXml = data.sheets.map(h => {
    const rows = [`<row r="1" ht="30" customHeight="1">${h.cols.map((c, i) => `<c r="${colL(i)}1" s="1" t="inlineStr"><is><t>${xe(c)}</t></is></c>`).join('')}</row>`];
    h.rows.forEach((r, ri) => {
      const cells = h.cols.map((_, i) => { const v = (r.v && r.v[i]) || '', bg = (r.bg && (r.bg[i] || r.bg.r)) || '', fg = (r.fg && (r.fg[i] || r.fg.r)) || ''; const s = xf(bg, fg), ref = colL(i) + (ri + 2); const num = v !== '' && /^-?\d+([.,]\d+)?$/.test(v) && !/^0\d/.test(v) && v.length < 12; return num ? `<c r="${ref}" s="${s}"><v>${v.replace(',', '.')}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`; }).join('');
      rows.push(`<row r="${ri + 2}">${cells}</row>`);
    });
    const cw = h.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${/coment/i.test(c) ? 70 : /param/i.test(c) ? 38 : /entry|price|e\.chart/i.test(c) ? 26 : 14}" customWidth="1"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cw}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
  });
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs></styleSheet>`;
  const names = data.sheets.map((h, i) => { let n = String(h.name).replace(/[\[\]\*\?\/\\:]/g, ' ').trim().slice(0, 31) || 'Hoja'; return n; }), seen = new Set();
  const uniq = names.map(n => { let k = n, i = 2; while (seen.has(k.toLowerCase())) k = n.slice(0, 28) + ' ' + i++; seen.add(k.toLowerCase()); return k; });
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${uniq.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${uniq.map((n, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${uniq.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${uniq.map((n, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  const root = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  return zipStore([['[Content_Types].xml', ct], ['_rels/.rels', root], ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ['xl/styles.xml', styles], ...sheetsXml.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, x])]);
}
app.post('/api/seguimiento/export', wrap((req, res) => {
  const data = (req.body || {}).data; if (!segValid(data)) return res.status(400).json({ error: 'Datos no válidos.' });
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="Seguimiento_de_Sistemas.xlsx"' }); res.send(segXlsx(data));
}));

/* ---------- Favoritos (por plataforma, se guardan en la carpeta de la Librería: favoritos.json) ---------- */
const favFile = l => path.join(l, 'favoritos.json');
function readFavs(l) { try { const j = JSON.parse(fs.readFileSync(favFile(l), 'utf8')); return Array.isArray(j.favs) ? j : { favs: [] }; } catch (e) { return { favs: [] }; } }
app.get('/api/favorites', wrap((req, res) => { const l = libRoot(); res.json(l ? readFavs(l) : { favs: [] }); }));
app.put('/api/favorites', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  const list = Array.isArray(req.body.favs) ? req.body.favs : null;
  if (!list) return res.status(400).json({ error: 'Datos de favoritos no válidos.' });
  const seen = new Set(), favs = [];
  for (const x of list.slice(0, 500)) { const k = String((x && x.k) || '').slice(0, 80), v = x && x.s === 'vps'; if (!k || seen.has(k + (v ? '|v' : ''))) continue; seen.add(k + (v ? '|v' : '')); const o = { k, acc: String((x && x.acc) || '').slice(0, 120) }; if (v) o.s = 'vps'; favs.push(o); }
  const f = favFile(c.lib), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, favs }, null, 2)); fs.renameSync(tmp, f);
  res.json({ ok: true, favs });
}));

/* ---------- Notas (block de notas: notas.json, una sola lista para MT4 y MT5; vive en la carpeta de la Librería MT4, o MT5 si no hay MT4) ---------- */
const notesFile = () => { const l = libOf('mt4') || libOf('mt5'); return l ? path.join(l, 'notas.json') : null; };
function readNotes() { const f = notesFile(); if (!f) return null; try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(j.notes) ? j.notes : []; } catch (e) { return []; } }
const cleanNote = x => {
  if (!x || typeof x !== 'object') return null; const id = String(x.id || '').slice(0, 40); if (!id) return null;
  const links = (Array.isArray(x.links) ? x.links : []).slice(0, 30).map(l => ({ t: l && l.t === 'pf' ? 'pf' : 'ea', id: String((l && l.id) || '').slice(0, 120), p: (l && l.p === 'mt5') ? 'mt5' : 'mt4', n: String((l && l.n) || '').slice(0, 160) })).filter(l => l.id);
  return { id, title: String(x.title || '').slice(0, 200), text: String(x.text || '').slice(0, 200000), tags: (Array.isArray(x.tags) ? x.tags : []).slice(0, 20).map(t => String(t).trim().slice(0, 40)).filter(Boolean), pin: !!x.pin, links, created: +x.created || Date.now(), updated: +x.updated || Date.now() };
};
app.get('/api/notes', wrap((req, res) => { const n = readNotes(); if (n === null) return res.json({ notes: [], noLib: true }); res.json({ notes: n }); }));
app.put('/api/notes', wrap((req, res) => {
  const f = notesFile(); if (!f) return res.status(400).json({ error: 'Configura primero una carpeta de Librería (⚙ Configuración): las notas se guardan allí.' });
  const inc = (Array.isArray(req.body.notes) ? req.body.notes : []).slice(0, 3000).map(cleanNote).filter(Boolean), del = new Set((Array.isArray(req.body.deleted) ? req.body.deleted : []).map(String));
  const cur = readNotes() || [], byId = new Map(cur.map(n => [n.id, n]));   // se mezcla con lo que haya en disco: gana la más reciente (otro ordenador puede haber escrito)
  inc.forEach(n => { const o = byId.get(n.id); if (!o || n.updated >= o.updated) byId.set(n.id, n); });
  del.forEach(id => byId.delete(id));
  const notes = [...byId.values()], tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, notes }, null, 2)); fs.renameSync(tmp, f);
  res.json({ ok: true, notes });
}));

/* ---------- Portafolios favoritos (por plataforma: favoritos_portafolios.json) ---------- */
const pfavFile = l => path.join(l, 'favoritos_portafolios.json');
function readPFavs(l) { try { const j = JSON.parse(fs.readFileSync(pfavFile(l), 'utf8')); return Array.isArray(j.favs) ? j : { favs: [] }; } catch (e) { return { favs: [] }; } }
app.get('/api/portfolio-favorites', wrap((req, res) => { const l = libRoot(); res.json(l ? readPFavs(l) : { favs: [] }); }));
app.put('/api/portfolio-favorites', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  const list = Array.isArray(req.body.favs) ? req.body.favs : null;
  if (!list) return res.status(400).json({ error: 'Datos de favoritos no válidos.' });
  const seen = new Set(), favs = [];
  for (const x of list.slice(0, 200)) { const k = String((x && x.k) || '').slice(0, 80); if (!k || seen.has(k)) continue; seen.add(k); favs.push({ k }); }
  const f = pfavFile(c.lib), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, favs }, null, 2)); fs.renameSync(tmp, f);
  res.json({ ok: true, favs });
}));

/* ---------- Portafolios (manuales) ---------- */
const portFile = l => path.join(l, 'portafolios.json');
function readPorts(l) { try { const j = JSON.parse(fs.readFileSync(portFile(l), 'utf8')); return Array.isArray(j.portfolios) ? j : { portfolios: [] }; } catch (e) { return { portfolios: [] }; } }
const num0 = (v, d, lo, hi) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
function cleanRisk(o) { const r = {}; if (o && typeof o === 'object') Object.entries(o).slice(0, 500).forEach(([k, v]) => { v = Number(v); if (v > 0 && v < 1e7) r[String(k).slice(0, 60)] = v; }); return r; }
app.get('/api/portfolios', wrap((req, res) => { const l = libRoot(); res.json(l ? readPorts(l) : { portfolios: [] }); }));
app.put('/api/portfolios', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  const list = Array.isArray(req.body.portfolios) ? req.body.portfolios : null;
  if (!list) return res.status(400).json({ error: 'Datos de portafolios no válidos.' });
  const clean2 = list.slice(0, 200).map(p => ({ id: String(p.id || '').slice(0, 40), name: String(p.name || 'Portafolio').slice(0, 80), ids: (Array.isArray(p.ids) ? p.ids : []).map(x => String(x).slice(0, 60)).slice(0, 500), source: p.source === 'bt' ? 'bt' : 'demo', risk: cleanRisk(p.risk), created: p.created || Date.now() }));
  const st = req.body.settings || {}, settings = { ddPct: num0(st.ddPct, 10, 0.5, 100), maxN: num0(st.maxN, 0, 0, 500), risk: num0(st.risk, 200, 1, 1e7), corr: num0(st.corr, 70, 0, 100), over: cleanRisk(st.over), covOn: st.covOn !== false, covMin: num0(st.covMin, 50, 5, 95), covN: num0(st.covN, 30, 5, 1000), covMode: st.covMode === 'drop' ? 'drop' : 'mark' };
  const f = portFile(c.lib), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, portfolios: clean2, settings }, null, 2)); fs.renameSync(tmp, f);
  res.json({ ok: true, portfolios: clean2, settings });
}));
/* ---------- Simulador de exámenes (Rachas → 🧪 Simulador). Fichero sim_mt4.json / sim_mt5.json en la carpeta de Cuentas VPS (Drive, para que la app MV lo lea); si no hay, en la Librería ---------- */
const simDir = p => { const c = readCfg(), v = clean(c.vpsDir); if (v && fs.existsSync(v)) return v; const l = libOf(p, c); return l && fs.existsSync(l) ? l : ''; };
const simFile = p => { const d = simDir(p); return d ? path.join(d, p === 'mt5' ? 'sim_mt5.json' : 'sim_mt4.json') : ''; };
app.get('/api/sim/:plat', wrap((req, res) => {
  const p = req.params.plat === 'mt5' ? 'mt5' : 'mt4', f = simFile(p);
  if (!f) return res.json({ accounts: [], canSave: false, file: '' });
  let j = {}; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { /* aún no existe */ }
  res.json({ accounts: Array.isArray(j.accounts) ? j.accounts : [], canSave: true, file: f });
}));
app.put('/api/sim/:plat', wrap((req, res) => {
  const p = req.params.plat === 'mt5' ? 'mt5' : 'mt4', f = simFile(p);
  if (!f) return res.status(400).json({ error: 'No encuentro la carpeta de Cuentas VPS ni la de la Librería: no puedo guardar el simulador.' });
  const a = req.body && req.body.accounts; if (!Array.isArray(a)) return res.status(400).json({ error: 'Datos del simulador no válidos.' });
  const txt = JSON.stringify({ version: 1, plat: p, updated: new Date().toISOString(), accounts: a.slice(0, 60) });
  if (txt.length > 1500000) return res.status(400).json({ error: 'El simulador es demasiado grande.' });
  const tmp = f + '.tmp'; fs.writeFileSync(tmp, txt); fs.renameSync(tmp, f);
  res.json({ ok: true, file: f });
}));
/* ---------- Plan de cuentas de fondeo (Fondeos → ★ Plan de cuentas): reglas editadas, portafolio asignado, costes, estados. Fichero: plan_fondeos.json en la Librería MT4 ---------- */
const planFile = l => path.join(l, 'plan_fondeos.json');
function readPlan(l) { try { const j = JSON.parse(fs.readFileSync(planFile(l), 'utf8')); return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; } }
app.get('/api/plan-fondeo', wrap((req, res) => { const l = libOf('mt4'); const ok = !!(l && fs.existsSync(l)); const j = ok ? readPlan(l) : {}; res.json({ plan: j.plan || null, canSave: ok }); }));
app.put('/api/plan-fondeo', wrap((req, res) => {
  const l = libOf('mt4'); if (!l || !fs.existsSync(l)) return res.status(400).json({ error: 'No encuentro la carpeta de la Librería MT4: no puedo guardar el plan.' });
  const p = req.body && req.body.plan; if (!p || typeof p !== 'object') return res.status(400).json({ error: 'Plan no válido.' });
  const txt = JSON.stringify({ version: 1, plan: p }); if (txt.length > 400000) return res.status(400).json({ error: 'El plan es demasiado grande.' });
  const f = planFile(l), tmp = f + '.tmp'; fs.writeFileSync(tmp, txt); fs.renameSync(tmp, f);
  res.json({ ok: true });
}));
/* ---------- Seguimiento (track record) de portafolios: fecha de inicio, congelación y versiones. Fichero aparte: seguimiento.json ---------- */
const trackFile = l => path.join(l, 'seguimiento.json');
function readTrack(l) { try { const j = JSON.parse(fs.readFileSync(trackFile(l), 'utf8')); return j && typeof j.tracks === 'object' && j.tracks ? j : { tracks: {} }; } catch (e) { return { tracks: {} }; } }
const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
app.get('/api/tracking', wrap((req, res) => { const l = libRoot(); res.json(l ? readTrack(l) : { tracks: {} }); }));
app.put('/api/tracking', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return;
  const src = req.body && req.body.tracks; if (!src || typeof src !== 'object') return res.status(400).json({ error: 'Datos de seguimiento no válidos.' });
  const tracks = {};
  Object.entries(src).slice(0, 200).forEach(([id, t]) => {
    if (!t || typeof t !== 'object') return;
    const o = {}; if (isDay(t.from)) o.from = t.from;
    o.versions = (Array.isArray(t.versions) ? t.versions : []).slice(0, 60).filter(v => v && isDay(v.from)).map(v => ({ from: v.from, ids: (Array.isArray(v.ids) ? v.ids : []).map(x => String(x).slice(0, 60)).slice(0, 500), risk: cleanRisk(v.risk), at: Number(v.at) || Date.now() }));
    tracks[String(id).slice(0, 40)] = o;
  });
  const f = trackFile(c.lib), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, tracks }, null, 2)); fs.renameSync(tmp, f);
  res.json({ ok: true, tracks });
}));
// Operaciones con fecha por estrategia (backtest + demo de todas las cuentas)
app.get('/api/portfolio-data', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const bt = lib.tradeSeries(c.lib), out = {}, um = {}, ensure = id => out[id] = out[id] || { asset: '', tf: '', dir: '', bl: '', bt: [], dm: [] };
  for (const [id, v] of Object.entries(bt)) { const o = ensure(id); o.asset = v.asset; o.tf = v.tf; o.dir = v.direction; o.bl = v.bl; o.bt = v.t; }
  let accounts = [], errors = [], accInfo = [];
  const d = demoDirOf();
  if (d && fs.existsSync(d)) {
    const r = demo.readAccounts(d, new Set(lib.scanSource().keys()));
    accounts = r.accounts.map(a => a.name); errors = r.errors || [];
    accInfo = r.accounts.map(a => ({ name: a.name, n: a.trades.length, last: a.trades.length ? a.trades[a.trades.length - 1][6] : '', eas: new Set(a.trades.map(t => t[0])).size }));
    // los EAs marcados con ★ en Demo Real entran siempre, aunque no estén identificados en la Librería (sin backtest)
    const fl = libRoot(), fv = new Set(fl ? readFavs(fl).favs.filter(x => x.s !== 'vps').map(x => String(x.k).replace(/_/g, '.')) : []);
    for (const a of r.accounts) for (const t of a.trades) { if ((t[9] === 0 || t[9] === 3 && !bt[t[0]]) && !fv.has(String(t[0]).replace(/_/g, '.'))) { const k = t[9] === 0 ? t[1] + '|' + t[2] : t[0], u = um[k] = um[k] || { ea: t[9] === 0 ? t[1] : t[0], magic: t[2], sym: t[3], n: 0, accs: new Set(), first: t[6], last: t[6], noLib: t[9] === 3 }; u.n++; u.accs.add(a.name); if (t[6] < u.first) u.first = t[6]; if (t[6] > u.last) u.last = t[6]; continue; } ensure(t[0]).dm.push([t[6], t[8], a.name, /^buy/i.test(String(t[4])) ? 'L' : /^sell/i.test(String(t[4])) ? 'S' : '', t[3] || '']); }
  }
  Object.values(out).forEach(o => o.dm.sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  res.json({ strategies: out, accounts, errors, hasDemo: !!d, accInfo, unmatched: Object.values(um).sort((a, b) => b.n - a.n).slice(0, 60).map(u => ({ ...u, accs: [...u.accs] })) });
}));


/* ---------- Árbol de estrategias (por plataforma): activo → tipo → dirección → timeframe ---------- */
const arbolFile = l => path.join(l, 'arbol.json');
const ARBOL_DEF = { version: 1, types: ['Ruptura', 'Acción del precio', 'Retroceso'], tipos: {}, goal: 5, goals: {}, cfg: { minTrades: 20, minDays: 60, countProb: true, countNoDemo: true } };
function readArbol(l) { try { const j = JSON.parse(fs.readFileSync(arbolFile(l), 'utf8')); return { ...ARBOL_DEF, ...j, cfg: { ...ARBOL_DEF.cfg, ...(j.cfg || {}) } }; } catch (e) { return JSON.parse(JSON.stringify(ARBOL_DEF)); } }
app.get('/api/arbol-cfg', wrap((req, res) => { const l = libRoot(); res.json(l ? readArbol(l) : JSON.parse(JSON.stringify(ARBOL_DEF))); }));
app.put('/api/arbol-cfg', wrap((req, res) => {
  const c = ctx(res, true); if (!c) return; const b = req.body || {}, o = readArbol(c.lib);
  if (Array.isArray(b.types)) o.types = [...new Set(b.types.map(x => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 30);
  if (b.tipos && typeof b.tipos === 'object') { o.tipos = {}; for (const [k, v] of Object.entries(b.tipos).slice(0, 5000)) { const t = String(v || '').trim().slice(0, 40); if (t) o.tipos[String(k).slice(0, 80)] = t; } }
  if (Number(b.goal) > 0) o.goal = Math.min(99, Math.round(Number(b.goal)));
  if (b.goals && typeof b.goals === 'object') { o.goals = {}; for (const [k, v] of Object.entries(b.goals)) if (Number(v) > 0) o.goals[String(k).slice(0, 40)] = Math.min(99, Math.round(Number(v))); }
  if (b.cfg && typeof b.cfg === 'object') o.cfg = { minTrades: Math.max(1, Math.min(1000, Math.round(Number(b.cfg.minTrades) || 20))), minDays: Math.max(1, Math.min(1000, Math.round(Number(b.cfg.minDays) || 60))), countProb: b.cfg.countProb !== false, countNoDemo: b.cfg.countNoDemo !== false };
  const f = arbolFile(c.lib), tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o, null, 2)); fs.renameSync(tmp, f); res.json({ ok: true, ...o });
}));
const canonAsset = a => { const s = String(a || '').toUpperCase().trim(); if (!s) return ''; if (/^(ORO|XAU|GOLD)/.test(s)) return 'ORO'; if (/^(NQ|NAS|NASDAQ|USTEC|US100)/.test(s)) return 'NQ'; if (/^(DAX|GER|DE40|DE30)/.test(s)) return 'DAX'; if (/^(SP|SPX|US500)/.test(s)) return 'SP500'; if (/^(US30|DJ30|DOW)/.test(s)) return 'US30'; return lib.assetFromSymbol(s) || s; };
const tfFromText = t => { const s = String(t || '').toUpperCase(); let m = /(?:^|[^A-Z0-9])(M1|M5|M15|M30|H1|H4|D1)(?![A-Z0-9])/.exec(s); if (m) return m[1]; m = /(?:^|\D)(1|5|15|30)\s?M(?![A-Z])/.exec(s); if (m) return 'M' + m[1]; m = /(?:^|\D)(1|4)\s?H(?![A-Z])/.exec(s); if (m) return 'H' + m[1]; return ''; };
const ddOf = a => { let e = 0, pk = 0, dd = 0; for (const x of a) { e += x; if (e > pk) pk = e; if (pk - e > dd) dd = pk - e; } return { net: e, dd, cur: pk - e }; };
const avgLossOf = a => { const l = a.filter(x => x < 0); return l.length ? -l.reduce((x, y) => x + y, 0) / l.length : 0; };
app.get('/api/arbol-data', wrap((req, res) => {
  const c = ctx(res); if (!c) return;
  const bt = lib.tradeSeries(c.lib), known = new Set(lib.scanSource().keys()), out = {};
  const ensure = id => out[id] = out[id] || { id, asset: '', tf: '', dir: '', inLib: false, bt: null, dm: null };
  for (const [id, v] of Object.entries(bt)) { const o = ensure(id); o.inLib = true; o.asset = canonAsset(v.asset); o.tf = String(v.tf || '').toUpperCase(); o.dir = v.direction || ''; const p = v.p || [], d = ddOf(p); o.bt = { n: p.length, net: Math.round(d.net), dd: Math.round(d.dd), ddR: avgLossOf(p) > 0 ? d.dd / avgLossOf(p) : 0 }; }
  for (const id of known) { const o = ensure(id); o.inLib = true; }
  const d = demoDirOf(); let accounts = [];
  if (d && fs.existsSync(d)) {
    const r = demo.readAccounts(d, known), by = {};
    accounts = r.accounts.map(a => a.name);
    for (const a of r.accounts) for (const t of a.trades) { const k = t[0], x = by[k] = by[k] || { p: [], dts: [], sym: new Set(), ty: new Set(), accs: new Set(), ea: t[1], tf: '' }; x.p.push(t[8]); x.dts.push(t[6]); x.sym.add(t[3]); x.ty.add(/^buy/i.test(String(t[4])) ? 'L' : /^sell/i.test(String(t[4])) ? 'S' : ''); x.accs.add(a.name); if (!x.tf) x.tf = tfFromText(t[1]) || tfFromText(a.name); }
    for (const [k, x] of Object.entries(by)) {
      const idx = x.dts.map((_, i) => i).sort((i, j) => (x.dts[i] < x.dts[j] ? -1 : 1)), p = idx.map(i => x.p[i]), ds = idx.map(i => x.dts[i]), g = ddOf(p), al = avgLossOf(p), o = ensure(k);
      const days = Math.max(1, Math.round((Date.parse(ds[ds.length - 1].slice(0, 10)) - Date.parse(ds[0].slice(0, 10))) / 864e5) + 1);
      o.dm = { n: p.length, net: Math.round(g.net), dd: Math.round(g.dd), cur: Math.round(g.cur), curR: al > 0 ? g.cur / al : 0, ddR: al > 0 ? g.dd / al : 0, days, first: ds[0].slice(0, 10), last: ds[ds.length - 1].slice(0, 10), accs: [...x.accs] };
      if (!o.asset) o.asset = canonAsset([...x.sym][0]);
      if (!o.tf) o.tf = x.tf;
      if (!o.dir) { const ty = [...x.ty].filter(Boolean); o.dir = ty.length > 1 ? 'longshort' : ty[0] === 'L' ? 'long' : ty[0] === 'S' ? 'short' : ''; }
    }
  }
  const list = Object.values(out).map(o => ({ ...o, asset: o.asset || '—', tf: o.tf || '—', dir: o.dir || '' }));
  res.json({ list, accounts, hasDemo: !!d });
}));

/* ---------- importar la versión anterior ---------- */
app.get('/api/legacy', wrap((req, res) => { if (PLAT !== 'mt4') return res.status(404).json({ error: 'No aplica a MT5.' }); const c = ctx(res); if (!c) return; res.json(lib.legacyScan(legacyDir(), c.lib)); }));
app.post('/api/legacy/migrate', wrap((req, res) => {
  if (PLAT !== 'mt4') return res.status(404).json({ error: 'No aplica a MT5.' });
  const c = ctx(res, true); if (!c) return;
  const b = req.body;
  res.json(lib.legacyMigrate(legacyDir(), c.lib, { id: b.id, num: clean(b.num), asset: clean(b.asset), timeframe: clean(b.timeframe), direction: b.direction, bl: clean(b.bl) }));
}));

app.listen(PORT, () => {
  console.log(`\n  FGX Strategy Library v0.45.5 en http://localhost:${PORT}`);
  for (const p of ['mt4', 'mt5']) { console.log(`  ${p.toUpperCase()} · CSV de SQX (compartida con la app móvil): ${sqxOf(p) || '(sin configurar)'}`); console.log(`  ${p.toUpperCase()} · Librería FGX: ${libOf(p) || '(sin configurar)'}`); }
  console.log('');
});
