// lib/restore.js
// Las versiones 0.2.x organizaban los archivos DENTRO de la carpeta de SQX (CSV SQX HISTORICOS): creaban subcarpetas,
// renombraban los CSV y guardaban capturas. Si otra app lee esa carpeta, deja de encontrar sus archivos.
// Esta herramienta lo deshace sin borrar nada:
//   1. Mueve a la carpeta de la Librería FGX las subcarpetas organizadas, library.json y las capturas sueltas.
//   2. Devuelve a la carpeta de SQX un CSV suelto por estrategia con su nombre original (3.6.503.csv).
const fs = require('fs');
const path = require('path');
const L = require('./library');

const IGNORE = n => n.startsWith('.') || n === '$RECYCLE.BIN' || n === 'System Volume Information';
const base = f => path.basename(f, path.extname(f));
const DATED = /^(\d+)[._](\d+)(?:[._](\d+))?__\d{4}-\d{2}-\d{2}$/;   // 2_51_576__2025-06-30

function countFgx(dir) {
  let csv = 0, img = 0;
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return { csv, img }; }
  for (const e of ents) {
    if (IGNORE(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const c = countFgx(p); csv += c.csv; img += c.img; }
    else if (path.extname(e.name).toLowerCase() === '.csv' && L.NUM.test(base(e.name))) csv++;
    else if (L.IMG.test(e.name)) img++;
  }
  return { csv, img };
}

// Qué habría que deshacer (no cambia nada)
function plan(src, lib) {
  const out = { needed: false, dirs: [], metaFile: false, looseImages: [], datedCsv: [], csv: 0, img: 0 };
  if (!src || !fs.existsSync(src)) return out;
  const libR = lib ? path.resolve(lib) : null;
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (IGNORE(e.name)) continue;
    const p = path.join(src, e.name);
    if (e.isDirectory()) {
      if (libR && path.resolve(p) === libR) continue;
      const c = countFgx(p);
      if (c.csv || c.img) { out.dirs.push({ name: e.name, csv: c.csv, img: c.img }); out.csv += c.csv; out.img += c.img; }
    } else if (e.name === L.META_FILE) out.metaFile = true;
    else if (L.IMG.test(e.name)) { out.looseImages.push(e.name); out.img++; }
    else if (path.extname(e.name).toLowerCase() === '.csv' && DATED.test(base(e.name))) out.datedCsv.push(e.name);
  }
  out.needed = out.dirs.length > 0 || out.metaFile || out.looseImages.length > 0 || out.datedCsv.length > 0;
  return out;
}

function moveFile(a, b) {
  fs.mkdirSync(path.dirname(b), { recursive: true });
  try { fs.renameSync(a, b); }
  catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(a, b); fs.unlinkSync(a); }
}
function mergeMove(from, to, log, st) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) mergeMove(a, b, log, st);
    else if (fs.existsSync(b)) { log.push(`CONFLICTO (se deja donde estaba): ${a}`); st.conflicts++; }
    else { moveFile(a, b); log.push(`MOVIDO  ${a}  ->  ${b}`); st.moved++; }
  }
  try { if (!fs.readdirSync(from).length) fs.rmdirSync(from); } catch (e) { /* queda */ }
}
const mime = f => ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(f).toLowerCase()] || 'image/png');

function apply(src, lib) {
  if (!src || !fs.existsSync(src)) throw new Error('No encuentro la carpeta de SQX.');
  if (!lib) throw new Error('Falta la carpeta de la Librería.');
  const srcR = path.resolve(src), libR = path.resolve(lib);
  if (libR === srcR || libR.startsWith(srcR + path.sep)) throw new Error('La carpeta de la Librería no puede estar dentro de la carpeta de SQX.');
  const log = [`Restauración ${new Date().toISOString()}`, `Carpeta de SQX: ${src}`, `Librería FGX:  ${lib}`, ''];
  const st = { moved: 0, conflicts: 0, restored: 0 };
  fs.mkdirSync(lib, { recursive: true });
  L.setSource(src);

  // 1) subcarpetas organizadas -> Librería
  const p = plan(src, lib);
  for (const d of p.dirs) mergeMove(path.join(src, d.name), path.join(lib, d.name), log, st);

  // 2) library.json (nombres personalizados y migraciones) -> Librería (se mezcla si ya había uno)
  const sm = path.join(src, L.META_FILE), lm = path.join(lib, L.META_FILE);
  if (fs.existsSync(sm)) {
    if (!fs.existsSync(lm)) { moveFile(sm, lm); log.push(`MOVIDO  ${sm}  ->  ${lm}`); st.moved++; }
    else {
      const a = JSON.parse(fs.readFileSync(sm, 'utf8')), b = JSON.parse(fs.readFileSync(lm, 'utf8'));
      fs.writeFileSync(lm, JSON.stringify({ names: { ...(a.names || {}), ...(b.names || {}) }, migrated: { ...(a.migrated || {}), ...(b.migrated || {}) } }, null, 2));
      fs.unlinkSync(sm); log.push(`FUSIONADO  ${sm}  con  ${lm}`);
    }
  }

  // 3) capturas sueltas en la carpeta de SQX (pegadas sobre CSV sueltos) -> junto a su estrategia en la Librería
  for (const name of p.looseImages) {
    const m = L.IMG.exec(name); if (!m) continue;
    const num = L.numKey(m); if (!num) continue; const type = m[5].toLowerCase(), file = path.join(src, name);
    try {
      if (!L.ensureInLib(lib, num)) throw new Error('sin CSV');
      const e = L.scan(lib).get(num), snaps = L.buildSnapshots(e, false).filter(x => !x.error);
      L.saveCapture(lib, num, snaps[0].date, type, { buffer: fs.readFileSync(file), originalname: name, mimetype: mime(name) });
      fs.unlinkSync(file); log.push(`CAPTURA ${name}  ->  Librería (${num})`); st.moved++;
    } catch (err) {
      const dest = path.join(lib, L.SIN_CLASIF, name); moveFile(file, dest); log.push(`CAPTURA ${name}  ->  ${dest} (sin CSV)`); st.moved++;
    }
  }

  // 3b) CSV sueltos con la fecha en el nombre (2_51_576__2025-06-30.csv) -> nombre original sin fecha (2.51.576.csv).
  //     Antes se guarda una copia en la Librería, así no se pierde nada.
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (!e.isFile() || path.extname(e.name).toLowerCase() !== '.csv') continue;
    const m = DATED.exec(base(e.name)); if (!m) continue;
    const num = L.numKey(m); if (!num) continue; const dest = path.join(src, num.replace(/_/g, '.') + '.csv');
    if (fs.existsSync(dest)) { log.push(`CONFLICTO (ya existe ${path.basename(dest)}, se deja ${e.name})`); st.conflicts++; continue; }
    L.ensureInLib(lib, num);
    fs.renameSync(path.join(src, e.name), dest); log.push(`RENOMBRADO  ${e.name}  ->  ${path.basename(dest)}`); st.restored++;
  }

  // 4) un CSV suelto por estrategia en la carpeta de SQX, con su nombre original (3.6.503.csv)
  const have = L.scanSource();
  for (const [num, e] of L.scan(lib)) {
    if (have.has(num)) continue;
    const snap = L.buildSnapshots(e, false).find(x => !x.error); if (!snap) continue;
    const dest = path.join(src, num.replace(/_/g, '.') + '.csv');
    if (fs.existsSync(dest)) { log.push(`YA EXISTE ${dest}`); continue; }
    fs.copyFileSync(snap.csv.file, dest); log.push(`CSV DEVUELTO  ${dest}`); st.restored++;
  }
  log.push('', `Resumen: ${st.moved} archivos movidos a la Librería · ${st.restored} CSV devueltos a la carpeta de SQX · ${st.conflicts} conflictos`);
  const logFile = path.join(lib, `restauracion-${new Date().toISOString().slice(0, 10)}.txt`);
  fs.writeFileSync(logFile, log.join('\n'));
  return { ...st, logFile, dirs: p.dirs.length };
}

module.exports = { plan, apply };

// Uso desde la línea de comandos: node lib/restore.js "<carpeta SQX>" "<carpeta Librería>" [--si]
if (require.main === module) {
  const [src, lib] = process.argv.slice(2).filter(x => !x.startsWith('--'));
  const yes = process.argv.includes('--si');
  if (!src || !lib) { console.log('Uso: node lib/restore.js "<carpeta SQX>" "<carpeta Librería>" [--si]'); process.exit(1); }
  const p = plan(src, lib);
  console.log(`\nCarpeta de SQX: ${src}\nLibrería FGX:   ${lib}\n`);
  if (!p.needed) { console.log('No hay nada que restaurar: la carpeta de SQX ya está como la dejaste.'); process.exit(0); }
  console.log(`Se moverán a la Librería: ${p.dirs.length} subcarpeta(s) (${p.csv} CSV, ${p.img} capturas)${p.metaFile ? ', library.json' : ''}${p.looseImages.length ? `, ${p.looseImages.length} captura(s) suelta(s)` : ''}.`);
  console.log('Y se devolverá a la carpeta de SQX un CSV suelto por estrategia con su nombre original.\nNo se borra nada.\n');
  const go = () => { const r = apply(src, lib); console.log(`Hecho: ${r.moved} movidos, ${r.restored} CSV devueltos, ${r.conflicts} conflictos.\nRegistro: ${r.logFile}`); };
  if (yes) go();
  else { const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout }); rl.question('¿Continuar? (S/N) ', a => { rl.close(); if (/^s/i.test(a.trim())) go(); else console.log('Cancelado.'); }); }
}
