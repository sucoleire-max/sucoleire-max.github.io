// lib/segauto.js — datos automáticos para una fila de Seguimiento, calculados desde el CSV de SQX.
// Avg.Trade Mes = nº de trades / meses del periodo (días/30,4375) · Ret/DD = profit / max DD ·
// SQN = √n · media / desviación (muestral) · Ratio (RR) = ganancia media / pérdida media · MAX DD en $ sobre el balance.
const { parseCsv } = require('./parse');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY = 86400000, MONTH = 30.4375;
const r2 = n => Math.round(n * 100) / 100;
const fmtD = d => MES[d.getMonth()] + ' ' + d.getFullYear();
const fmtDur = days => { if (days < 45) { const d = Math.max(1, Math.round(days)); return d + (d === 1 ? ' día' : ' días'); } const m = Math.round(days / MONTH); return m + (m === 1 ? ' mes' : ' meses'); };
const num = v => (Number.isFinite(v) ? String(r2(v)) : '');

function segMetrics(csvText) {
  const { trades } = parseCsv(csvText);
  const n = trades.length, first = trades[0], last = trades[n - 1];
  const start = first.balance - (isNaN(first.profit) ? 0 : first.profit), total = last.balance - start;
  const p = trades.map(t => (isNaN(t.profit) ? 0 : t.profit)), mean = p.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(p.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const w = p.filter(x => x > 0), l = p.filter(x => x < 0);
  const rr = w.length && l.length ? (w.reduce((a, b) => a + b, 0) / w.length) / Math.abs(l.reduce((a, b) => a + b, 0) / l.length) : null;
  const t0 = first.openTime || first.closeTime, months = Math.max((last.closeTime - t0) / DAY / MONTH, 1);
  // Drawdown: el episodio más profundo (de un máximo hasta recuperarlo) y el mayor tiempo sin nuevo máximo
  let peak = start, peakT = t0, cur = 0, best = null, stag = null, maxDD = 0, maxDDYear = null;
  const closeEp = (to, open) => { if (cur > 0 && (!best || cur > best.dd)) best = { dd: cur, from: peakT, to, open }; };
  const gap = (to, open) => { const d = (to - peakT) / DAY; if (!stag || d > stag.days) stag = { from: peakT, to, days: d, open }; };
  for (const t of trades) {
    if (t.balance > peak) { closeEp(t.closeTime, false); gap(t.closeTime, false); peak = t.balance; peakT = t.closeTime; cur = 0; }
    else { const d = peak - t.balance; if (d > cur) cur = d; }
    if (peak - t.balance > maxDD) { maxDD = peak - t.balance; maxDDYear = new Date(t.closeTime).getFullYear(); }
  }
  closeEp(last.closeTime, true); gap(last.closeTime, true);
  const ep = (label, o) => `${label}: ${fmtD(o.from)} → ${fmtD(o.to)} (${fmtDur((o.to - o.from) / DAY)})${o.open ? ' · sin recuperar' : ''}`;
  const ddDur = best ? ep('Max DD duración', best) : 'Max DD duración: sin drawdown';
  const stagTxt = stag ? ep('Estancamiento', stag) : 'Estancamiento: —';
  return {
    trades: n, from: first.closeTime, to: last.closeTime,
    avgTradeMes: Math.round(n / months * 100) / 100, retDD: maxDD > 0 ? r2(total / maxDD) : null, sqn: sd > 0 ? r2(Math.sqrt(n) * mean / sd) : null,
    rr: rr == null ? null : r2(rr), maxDD: r2(maxDD), maxDDYear, echart: ddDur + '\n' + stagTxt,
    cells: { 'Avg.Trade Mes': String(Math.round(n / months * 100) / 100), 'Ret/DD Original': maxDD > 0 ? num(total / maxDD) : '', 'SQN': sd > 0 ? num(Math.sqrt(n) * mean / sd) : '', 'Ratio (RR)': rr == null ? '' : num(rr), 'E.Chart': ddDur + '\n' + stagTxt, 'MAX DD': String(Math.round(maxDD)) + (maxDDYear ? ' (' + maxDDYear + ')' : '') }
  };
}

// Número de EA como aparece en la hoja: 2_25_209 / 2.25.209 -> 2.25.209
const dotted = s => { const t = String(s == null ? '' : s), m = /(\d+)[._](\d+)[._](\d+)/.exec(t); if (m) return `${m[1]}.${m[2]}.${m[3]}`; const m2 = /(?<![\d._])(\d+)[._](\d{5,})(?![\d._])/.exec(t); return m2 ? `${m2[1]}.${m2[2]}` : ''; };   // 2.25.209 (SQX) o 0.680417 (MT5)

const GROUP_HINTS = [[/^(ORO|XAU)/i, ['XAU', 'ORO']], [/^(NQ|NASDAQ|US100)/i, ['NASDAQ', 'NQ', 'US100']], [/^DAX/i, ['DAX']], [/^US30/i, ['US30']], [/^BTC/i, ['BTC']], [/^(PLATA|XAG)/i, ['PLATA', 'XAG']], [/^SP500|^US500/i, ['SP500', 'US500']]];
function guessGroup(asset, groups) {
  const a = String(asset || '').trim();
  for (const [re, keys] of GROUP_HINTS) if (re.test(a)) { for (const k of keys) { const g = groups.find(x => x.toUpperCase().includes(k)); if (g) return g; } return ({ ORO: 'XAUUSD (ORO)', XAU: 'XAUUSD (ORO)' })[(a.match(/^(ORO|XAU)/i) || [''])[0].toUpperCase()] || (keys[0] === 'NASDAQ' ? 'NASDAQ' : keys[0]); }
  const w = a.split(/\s+/)[0] || 'General'; return groups.find(x => x.toUpperCase().includes(w.toUpperCase())) || w;
}
module.exports = { segMetrics, dotted, guessGroup, fmtD };
