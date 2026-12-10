// restaurar.js — devuelve la carpeta de SQX a como estaba (por si la app no abre). Lee las rutas de config.json.
const fs = require('fs'), path = require('path'), readline = require('readline');
const R = require('./lib/restore');
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')); } catch (e) { /* sin config */ }
const clean = s => String(s || '').trim().replace(/^["']|["']$/g, '').trim();
const src = clean(cfg.sqxDir);
const lib = clean(cfg.libDir) || (src ? path.join(path.dirname(src.replace(/[\\/]+$/, '')), 'FGX LIBRERIA') : '');
if (!src) { console.log('\nNo encuentro la carpeta de SQX en config.json. Abre la app, ve a Configuración y guárdala.'); process.exit(1); }
const p = R.plan(src, lib);
console.log(`\nCarpeta de SQX: ${src}\nLibrería FGX:   ${lib}\n`);
if (!p.needed) { console.log('No hay nada que restaurar: la carpeta de SQX ya está como la dejaste.'); process.exit(0); }
console.log(`Se moverán a la Librería: ${p.dirs.length} subcarpeta(s) (${p.csv} CSV, ${p.img} capturas)${p.metaFile ? ', library.json' : ''}${p.looseImages.length ? `, ${p.looseImages.length} captura(s) suelta(s)` : ''}.`);
console.log('Y se devolverá a la carpeta de SQX un CSV suelto por estrategia con su nombre original.\nNo se borra nada.\n');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('¿Continuar? (S/N) ', a => {
  rl.close();
  if (!/^s/i.test(a.trim())) return console.log('Cancelado.');
  const r = R.apply(src, lib);
  console.log(`\nHecho: ${r.moved} archivos movidos, ${r.restored} CSV devueltos, ${r.conflicts} conflictos.\nRegistro: ${r.logFile}`);
});
