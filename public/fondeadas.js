/* FGX · Cuentas fondeadas sin operar. Toda cuenta cuyo nombre lleva «fondead…» se vigila:
   🟠 a los N días (por defecto 20) y 🔴 a los M días (por defecto 25) desde su última operación (abierta o cerrada). */
(function () {
  const SRC = [['demo4', () => window.demo4, 'Demo Real MT4'], ['demo5', () => window.demo5, 'Demo Real MT5'], ['vps', () => window.demoV, 'Cuentas VPS']];
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const th = () => ({ w: Math.max(1, Number(cfg.fondWarn) || 20), r: Math.max(1, Number(cfg.fondRed) || 25) });
  const skipList = () => String(cfg.fondSkip || '').split(',').map(s => norm(s).trim()).filter(Boolean);
  const isFunded = a => /fondead/.test(norm(a.name)) && !skipList().some(s => norm(a.name).includes(s));
  const pd = s => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null; };
  function lastAct(a) { let m = ''; for (const t of a.trades) { if (t[6] > m) m = t[6]; if (t[5] > m) m = t[5]; } return m; }
  function status(a) {
    if (!a || !a.trades || !a.trades.length || !isFunded(a)) return null;
    const last = lastAct(a), d = pd(last); if (!d) return null;
    const days = Math.max(0, Math.floor((Date.now() - d) / 864e5)), t = th();
    return { days, last, lvl: days >= t.r ? 2 : days >= t.w ? 1 : 0, w: t.w, r: t.r };
  }
  function list() {
    const out = [];
    for (const [tab, get, lbl] of SRC) {
      const inst = get(), dt = inst && inst.state && inst.state.data; if (!dt || !dt.accounts) continue;
      for (const a of dt.accounts) { const s = status(a); if (s) out.push({ name: a.name, tab, src: lbl, ...s }); }
    }
    return out.sort((x, y) => y.days - x.days);
  }
  const fdate = s => { const d = pd(s); return d ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : '—'; };
  const txt = s => (s.days === 0 ? 'operó hoy' : s.days === 1 ? '1 día sin operar' : s.days + ' días sin operar');
  const ico = s => (s.lvl === 2 ? '🔴' : s.lvl === 1 ? '🟠' : '🏦');
  const cls = s => (s.lvl === 2 ? 'r' : s.lvl === 1 ? 'w' : 'g');
  // línea para la tarjeta de la cuenta (resumen general)
  function chip(a) {
    const s = status(a); if (!s) return '';
    return `<div class="fon ${cls(s)}" title="Última operación: ${fdate(s.last)} · avisa a los ${s.w} y ${s.r} días">${ico(s)} Fondeada · ${s.lvl ? txt(s) : 'última operación hace ' + s.days + ' d'}</div>`;
  }
  // marca corta para la lista de cuentas de la izquierda
  function mini(a) {
    const s = status(a); if (!s || !s.lvl) return '';
    return ` · <span class="fonb ${cls(s)}">${ico(s)} ${s.days}d</span>`;
  }
  // cartel grande dentro de la cuenta
  function banner(a) {
    const s = status(a); if (!s || !s.lvl) return '';
    return `<div class="fonbn ${cls(s)}"><b>${ico(s)} Cuenta fondeada ${txt(s)}</b><span>Última operación: ${fdate(s.last)}. Las empresas suelen dar de baja la cuenta a los 30 días sin operar (avisa a los ${s.w} y ${s.r}).</span></div>`;
  }
  // ficha de Inicio
  function refresh() {
    const el = document.getElementById('tFon'); if (!el) return;
    const l = list(), bad = l.filter(x => x.lvl > 0), v = document.getElementById('tFonV'), s = document.getElementById('tFonS');
    if (!v || !s) return;
    if (!l.length) { v.textContent = '—'; v.className = 'v'; s.textContent = 'ninguna cuenta con «fondeada» en el nombre'; el.dataset.tab = ''; return; }
    if (bad.length) { v.textContent = bad.length + (bad.length === 1 ? ' aviso' : ' avisos'); v.className = 'v ' + (bad.some(x => x.lvl === 2) ? 'neg' : 'warnc'); s.textContent = bad.slice(0, 2).map(x => x.name + ' · ' + x.days + 'd').join(' · ') + (bad.length > 2 ? ' …' : ''); el.dataset.tab = bad[0].tab; el.dataset.acc = bad[0].name; }
    else { v.textContent = '✔ Al día'; v.className = 'v pos'; s.textContent = l.length + (l.length === 1 ? ' cuenta vigilada' : ' cuentas vigiladas') + ' · la más parada: ' + l[0].days + ' d'; el.dataset.tab = l[0].tab; el.dataset.acc = l[0].name; }
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('#tFon'); if (!t || !t.dataset.tab) return;
    const inst = (SRC.find(x => x[0] === t.dataset.tab) || [])[1]; const i = inst && inst(); if (!i) return;
    i.state.acc = t.dataset.acc; i.state.ea = null; i.state.tab = 1; go(t.dataset.tab);
  });
  window.fonda = { status, list, chip, mini, banner, refresh, isFunded };
  setInterval(refresh, 60000);
})();
