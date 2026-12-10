// lib/parse.js
// Parsea el CSV de tradelist (SQX "List of trades" o MT4 statement exportado a CSV)
// y calcula todo lo necesario para mostrar la ficha de la estrategia sin
// depender del HTML de SQX (que como vimos, a veces exporta el run equivocado).

function detectDelimiter(firstLine) {
  const semi = (firstLine.match(/;/g) || []).length;
  const comma = (firstLine.match(/,/g) || []).length;
  return semi >= comma ? ';' : ',';
}

function normalizeHeader(h) {
  return h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Intenta parsear varios formatos de fecha habituales en SQX/MT4:
// "2015.01.05 07:49:00", "2015.01.05", "05/01/2015 07:49"
function parseDate(str) {
  if (!str) return null;
  str = str.trim();
  let m = str.match(/^(\d{4})\.(\d{2})\.(\d{2})[ T]?(\d{2}:\d{2}(:\d{2})?)?/);
  if (m) {
    const time = m[4] || '00:00:00';
    return new Date(`${m[1]}-${m[2]}-${m[3]}T${time}`);
  }
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;
  return null;
}

function parseNumber(str) {
  if (str === undefined || str === null || str === '') return NaN;
  // Quita separadores de miles tipo espacio, deja el punto como decimal
  return parseFloat(String(str).replace(/\s/g, '').replace(',', '.'));
}

function parseCsv(content) {
  const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) throw new Error('El CSV está vacío o no tiene filas de datos');
  const delim = detectDelimiter(lines[0]);
  const rawHeaders = lines[0].split(delim).map(h => h.replace(/^"|"$/g, ''));
  const headers = rawHeaders.map(normalizeHeader);

  const idx = {
    symbol: headers.findIndex(h => h === 'symbol'),
    type: headers.findIndex(h => h === 'type'),
    openTime: headers.findIndex(h => h.includes('opentime')),
    closeTime: headers.findIndex(h => h.includes('closetime')),
    profit: headers.findIndex(h => h.includes('profitloss') || h === 'profit'),
    balance: headers.findIndex(h => h === 'balance'),
    sampleType: headers.findIndex(h => h.includes('sampletype')),
  };

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delim).map(c => c.replace(/^"|"$/g, ''));
    if (cols.length < 2) continue;
    rows.push(cols);
  }

  const trades = rows.map(cols => ({
    symbol: idx.symbol >= 0 ? cols[idx.symbol] : '',
    type: idx.type >= 0 ? cols[idx.type] : '',
    openTime: idx.openTime >= 0 ? parseDate(cols[idx.openTime]) : null,
    closeTime: idx.closeTime >= 0 ? parseDate(cols[idx.closeTime]) : null,
    profit: idx.profit >= 0 ? parseNumber(cols[idx.profit]) : NaN,
    balance: idx.balance >= 0 ? parseNumber(cols[idx.balance]) : NaN,
    sampleType: idx.sampleType >= 0 ? cols[idx.sampleType] : '',
  })).filter(t => t.closeTime && !isNaN(t.balance));

  if (trades.length === 0) {
    throw new Error('No se pudo leer ninguna operación válida del CSV. Revisa que tenga las columnas Close time y Balance.');
  }

  trades.sort((a, b) => a.closeTime - b.closeTime);

  return { trades, symbol: trades[0].symbol || '' };
}

function detectDirection(trades) {
  const types = new Set(trades.map(t => (t.type || '').trim().toLowerCase()));
  const hasBuy = [...types].some(t => t.includes('buy'));
  const hasSell = [...types].some(t => t.includes('sell'));
  if (hasBuy && hasSell) return 'longshort';
  if (hasBuy) return 'long';
  if (hasSell) return 'short';
  return 'longshort';
}

function computeMetrics(trades) {
  const first = trades[0];
  const last = trades[trades.length - 1];
  const startBalance = first.balance - (isNaN(first.profit) ? 0 : first.profit);
  const endBalance = last.balance;
  const totalProfit = endBalance - startBalance;

  const wins = trades.filter(t => t.profit > 0);
  const losses = trades.filter(t => t.profit < 0);
  const grossProfit = wins.reduce((s, t) => s + t.profit, 0);
  const grossLoss = losses.reduce((s, t) => s + t.profit, 0);
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const profitFactor = grossLoss !== 0 ? Math.abs(grossProfit / grossLoss) : null;

  // Drawdown máximo sobre la curva de balance
  let peak = startBalance;
  let maxDD = 0;
  for (const t of trades) {
    if (t.balance > peak) peak = t.balance;
    const dd = peak - t.balance;
    if (dd > maxDD) maxDD = dd;
  }

  return {
    totalTrades: trades.length,
    startBalance: round2(startBalance),
    endBalance: round2(endBalance),
    totalProfit: round2(totalProfit),
    grossProfit: round2(grossProfit),
    grossLoss: round2(grossLoss),
    winRate: round2(winRate),
    profitFactor: profitFactor !== null ? round2(profitFactor) : null,
    maxDrawdown: round2(maxDD),
    dateFrom: first.closeTime.toISOString(),
    dateTo: last.closeTime.toISOString(),
  };
}

function round2(n) { return Math.round(n * 100) / 100; }

function computeEquityCurve(trades, maxPoints = 150) {
  const startBalance = trades[0].balance - (isNaN(trades[0].profit) ? 0 : trades[0].profit);
  const balances = [startBalance, ...trades.map(t => t.balance)];
  const step = Math.max(1, Math.floor(balances.length / maxPoints));
  const sampled = [];
  for (let i = 0; i < balances.length; i += step) sampled.push(balances[i]);
  if (sampled[sampled.length - 1] !== balances[balances.length - 1]) {
    sampled.push(balances[balances.length - 1]);
  }
  return sampled.map(round2);
}

function computeMonthlyPerformance(trades) {
  const monthly = {}; // { '2024': [12 numbers] }
  for (const t of trades) {
    if (!t.closeTime || isNaN(t.profit)) continue;
    const y = t.closeTime.getFullYear();
    const m = t.closeTime.getMonth(); // 0-11
    if (!monthly[y]) monthly[y] = new Array(12).fill(0);
    monthly[y][m] += t.profit;
  }
  const years = Object.keys(monthly).sort((a, b) => b - a); // más reciente primero
  return years.map(y => ({
    year: y,
    months: monthly[y].map(round2),
    ytd: round2(monthly[y].reduce((s, v) => s + v, 0)),
  }));
}

// Función principal: recibe el contenido del CSV como texto y devuelve
// todo lo necesario para guardar el snapshot.
function analyzeCsv(content) {
  const { trades, symbol } = parseCsv(content);
  const metrics = computeMetrics(trades);
  const direction = detectDirection(trades);
  const equityCurve = computeEquityCurve(trades);
  const monthly = computeMonthlyPerformance(trades);
  return { symbol, direction, metrics, equityCurve, monthly };
}

module.exports = { analyzeCsv, parseCsv };
