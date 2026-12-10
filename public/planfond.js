// public/planfond.js — Fondeos · ★ Plan de cuentas · parte 1: «Plan por empresa».
// Cada empresa tiene sus cuentas (exámenes y fondeadas): nombre editable, programa/tamaño/coste, portafolio asignado, P(pasar) o riesgo de quemar,
// (backtest y «ajustada por demo»), estado y avisos de reglas. Se guarda en plan_fondeos.json (Librería MT4).
// Las reglas vienen de webs de terceros (jun–nov 2026): TODO se puede editar y hay que verificarlo en la web oficial antes de comprar.
(function () {
  const T = () => window.fond._t, A = () => window.portAPI;
  const K = (...a) => a.join('|');
  /* ---------- Reglas de fábrica ---------- */
  const SZ = [5000, 10000, 25000, 50000, 100000, 200000];
  const FIRMS = [
    { id: 'ftmo', split: 80, nw: 'Fondeada Standard: sin abrir/cerrar ±2 min de noticias importantes', name: 'FTMO', plats: 'MT4 · MT5 · cTrader · TradingView', mt: ['mt4', 'mt5'], wk: 1, modes: ['Standard', 'Swing'], web: 'ftmo.com',
      progs: [
        { id: '2s', name: '2-Step', ph: [{ t: 10, d: 5, m: 10 }, { t: 5, d: 5, m: 10 }], dd: 'Estático (desde el balance inicial). Diario desde el balance de medianoche', days: 'Mín. 4 días por fase', sizes: [10000, 25000, 50000, 100000, 200000] },
        { id: '1s', name: '1-Step', ph: [{ t: 10, d: 3, m: 10 }], dd: 'Trailing al cierre del día. Regla del mejor día ≤ 50 % del beneficio', days: 'Sin mínimo de días', sizes: [10000, 25000, 50000, 100000, 200000] }],
      rules: [
        ['obj', 'Objetivo / DD', '2-Step: Challenge 10 %, Verificación 5 %. DD diario 5 % y DD total 10 %, ambos sobre el capital inicial (el diario incluye comisiones y swaps). 1-Step (feb 2026): objetivo 10 %, DD diario 3 %, DD total 10 % trailing al cierre del día.'],
        ['dias', 'Días y tiempo', '2-Step: mínimo 4 días de trading por fase; sin límite de tiempo. 1-Step: sin mínimo de días.'],
        ['fin', 'Fin de semana', 'Evaluación sin restricción. Fondeada Standard: hay que cerrar antes de cualquier parada de mercado > 2 h (fin de semana). Fondeada Swing: sin restricción (Swing solo existe en 2-Step).'],
        ['not', 'Noticias', 'Evaluación sin restricción. Fondeada Standard: no abrir ni cerrar los instrumentos afectados ±2 min de las noticias importantes (también SL/TP). Swing: sin restricción.'],
        ['ea', 'EAs', 'Permitidos si la operativa es realista y replicable en real. Límite de 200 órdenes a la vez y 2.000 peticiones al día. EAs hiperactivos pueden prohibirse. Confirma por escrito el uso de EAs de terceros y VPS.'],
        ['cop', 'Copy trading', 'No encontrado en las fuentes: confirma en el FAQ / «Forbidden Trading Practices» de FTMO que copiar de una madre a tus cuentas está permitido.'],
        ['lev', 'Apalancamiento', 'No encontrado en las fuentes (verificar).'],
        ['pro', 'Prohibido', 'Reglas de «Prohibited Trading Practices»: FTMO puede descalificar o retener premios por prácticas fuera de los límites numéricos (lista exacta: verificar en la web).'],
        ['rep', 'Reparto y pagos', '2-Step: 80 % → 90 % con escalado (+25 % de balance, hasta 2 M$); 1-Step: 90 %. Cuota del 2-Step devuelta con el primer pago. Primer pago ≥ 14 días tras el primer día fondeado; mínimo 20 $ banco / 50 $ cripto.'],
        ['pre', 'Precio', 'No encontrado en las fuentes: ponlo a mano en «Coste».']] },
    { id: 'fn', split: 80, nw: 'Fondeada: solo cuenta el 40 % del beneficio logrado ±5 min de noticias', name: 'FundedNext', plats: 'MT4 · MT5 · cTrader · Match-Trader', mt: ['mt4', 'mt5'], web: 'fundednext.com',
      progs: [
        { id: 'st2', name: 'Stellar 2-Step', ph: [{ t: 8, d: 5, m: 10 }, { t: 5, d: 5, m: 10 }], dd: 'Basado en balance (DD total 10 %)', days: 'Mín. 5 días por fase', sizes: [10000, 25000, 50000, 100000, 200000] },
        { id: 'st1', name: 'Stellar 1-Step', ph: [{ t: 10, d: 3, m: 6 }], dd: 'Basado en balance (DD total 6 %)', days: 'Mín. 2 días', sizes: [10000, 25000, 50000, 100000, 200000] },
        { id: 'lite', name: 'Stellar Lite', ph: [{ t: 8, d: 4, m: 8 }, { t: 4, d: 4, m: 8 }], dd: 'Basado en balance (DD total 8 %)', days: 'Mín. 5 días por fase', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 'inst', name: 'Instant', ph: [], dd: 'Trailing 6 %, sin DD diario', days: 'Sin objetivo', sizes: [2000, 5000, 10000, 20000] }],
      rules: [
        ['obj', 'Objetivo / DD', '2-Step 8 % / 5 %, diario 5 %, total 10 %. 1-Step 10 %, diario 3 %, total 6 %. Lite 8 % / 4 %, diario 4 %, total 8 %. Instant: sin objetivo ni DD diario, trailing 6 %.'],
        ['dias', 'Días y tiempo', 'Sin límite de tiempo. Mínimo de días: 2-Step y Lite 5 por fase, 1-Step 2. Inactividad 60 días. Hiperactividad: ≥ 200 operaciones al día.'],
        ['fin', 'Fin de semana', 'Se puede mantener fin de semana y noche en todos los programas.'],
        ['not', 'Noticias', 'Permitido. En fondeada solo cuenta el 40 % del beneficio que se obtenga ±5 min de noticias de alto impacto.'],
        ['ea', 'EAs', 'Solo en MT4/MT5. Cuota extra por EA; cada EA debe ser una estrategia distinta; máx. 300.000 $ por estrategia de EA. Prohibidos EAs de Telegram/WhatsApp y los de la lista de baneados; prohibido HFT, scalping de ticks, grid, arbitraje y latencia. Una fuente dice que cuentas ≥ 50K deben operarse a mano: CONFIRMAR.'],
        ['cop', 'Copy trading', 'Solo entre tus propias cuentas de desafío (tope 300.000 $, una sola madre). Prohibido si interviene una cuenta fondeada.'],
        ['pro', 'Prohibido', 'Quick Strike (operaciones < 30 s con ≥ 30 % del beneficio), HFT, arbitraje, tick scalping, grid. Riesgo máx. 3 % por operación (regla de riesgo).'],
        ['rep', 'Reparto y pagos', '80 % hasta 95 % (Instant 70–80 %). Primer pago a los 21 días, luego cada 14 (1-Step: 5 días hábiles). Cuota devuelta con el 1.er pago (2-Step) o el 3.º (resto). Mínimo 20 $. KYC en 30 días.'],
        ['pre', 'Precio', 'No encontrado en las fuentes: ponlo a mano en «Coste».']] },
    { id: 'wsf', split: 80, nw: 'Fondeada: sin abrir/cerrar ±4 min de noticias de carpeta roja', name: 'Wall Street Funded', plats: 'MT5 · cTrader · MatchTrader · DXTrade', mt: ['mt5'], web: 'wallstreetfunded.com',
      progs: [
        { id: 'cla', name: 'Classic (2 fases)', ph: [{ t: 8, d: 5, m: 8 }, { t: 5, d: 5, m: 8 }], dd: 'Estático', days: 'Sin mínimo (4 días rentables ≥ 0,5 % antes del pago)', sizes: [2500, 5000, 10000, 25000, 50000, 100000], prices: { 10000: 87 } },
        { id: 'rap', name: 'Rapid (1 fase)', ph: [{ t: 10, d: 4, m: 6 }], dd: 'Estático 6 %', days: 'Sin mínimo', sizes: [2500, 5000, 10000, 25000, 50000, 100000], prices: { 10000: 95 } },
        { id: 'ult', name: 'Ultra (2 fases)', ph: [{ t: 10, d: 5, m: 10 }, { t: 5, d: 5, m: 10 }], dd: 'Estático 10 %', days: 'Sin mínimo', sizes: [2500, 5000, 10000, 25000, 50000, 100000], prices: { 10000: 79 } },
        { id: 'ins', name: 'Instant', ph: [], dd: 'Trailing 5–6 %', days: 'Sin objetivo', sizes: [2500, 5000, 10000, 25000] }],
      rules: [
        ['obj', 'Objetivo / DD', 'Rapid 10 %, diario 4 %, DD 6 % estático. Classic 8 % / 5 %, diario 5 %, DD 8 %. Ultra 10 % / 5 %, diario 5 %, DD 10 % estático. Elite 6 %/6 % sin diario. Instant: Pro 3 %/5 % trailing, Standard 3 %/6 % trailing. (Precios del ejemplo: cuenta de 10K.)'],
        ['dias', 'Días y tiempo', 'Sin mínimo de días ni límite de tiempo, pero 4 días rentables (≥ 0,5 %) antes del primer pago. Inactividad 30 días.'],
        ['fin', 'Fin de semana', 'No encontrado con claridad (una fuente dice que se permite swing): verificar.'],
        ['not', 'Noticias', 'Fondeada: no abrir ni cerrar ±4 min de noticias de carpeta roja.'],
        ['ea', 'EAs', 'Permitidos (sin estrategias prohibidas). Stop loss obligatorio en 2 min; duración mínima por operación 60 s.'],
        ['cop', 'Copy trading', 'En general prohibido (copiar a mano entre tus cuentas de distinto tamaño sí vale en evaluación). Hedging prohibido.'],
        ['lev', 'Apalancamiento', 'Forex 30:1 (1-Step/Instant) o 50:1 (2-Step); índices 10:1 / 20:1.'],
        ['rep', 'Reparto y pagos', '80 % (hasta 90 %). Primer pago a los 30 días (1-Step) o 15 (2-Step/Instant), luego cada 10/5 días; mínimo 100 $. Consistencia 15 % del mejor día en Instant fondeada.'],
        ['pre', 'Precio', 'Ejemplo 10K: Rapid 95 $, Classic 87 $, Ultra 79 $. Resto: «Coste» a mano.']] },
    { id: 'ttp', split: 80, name: 'The Trading Pit', plats: 'CFD: sin confirmar · Futuros: NinjaTrader, Tradovate, Rithmic…', mt: ['mt5'], web: 'thetradingpit.com', verifPlat: 1,
      progs: [
        { id: 'c1', name: 'CFD Prime 1 fase', ph: [{ t: 10, d: 3, m: 6 }], dd: 'Estático 6 %', days: 'Mín. 3 días', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 'c2', name: 'CFD Prime 2 fases', ph: [{ t: 10, d: 5, m: 10 }, { t: 5, d: 5, m: 10 }], dd: 'Estático 10 % (50K–100K: 4 % / 8 %)', days: 'Mín. 3 días', sizes: [5000, 10000, 20000, 50000, 100000] },
        { id: 'ci', name: 'CFD Instant', ph: [], dd: 'Diario 3 %, total 6 %', days: 'Sin objetivo', sizes: [5000, 10000, 25000, 50000] }],
      rules: [
        ['obj', 'Objetivo / DD', 'CFD 1 fase: 10 %, diario 3 %, DD 6 %. 2 fases: 10 % / 5 %, diario 5 %, DD 10 % (50K–100K: 4 % y 8 %). Instant 3 % / 6 %. Futuros Prime: 50K/100K/150K, objetivo 3.000/6.000/9.000 $, DD trailing fin de día 2.000/3.000/4.500 $, ventana 30 días.'],
        ['dias', 'Días y tiempo', 'CFD: mínimo 3 días. Futuros: 3 días de trading distintos por fase.'],
        ['fin', 'Fin de semana', 'No encontrado: verificar.'],
        ['not', 'Noticias', 'No encontrado: verificar.'],
        ['ea', 'EAs', 'Permitidos EAs propios en futuros (sin EAs manipuladores). En CFD: plataformas y EAs sin confirmar.'],
        ['cop', 'Copy trading', 'Prohibido el trading coordinado/copiado y copiar desde fuera en CFD. Prohibido: arbitraje, HFT, gap trading, posiciones opuestas conectadas.'],
        ['con', 'Consistencia', 'CFD: una jornada ≥ 40 % del objetivo sube el objetivo. Instant: mejor día ≤ 30 % para retirar. Futuros: 40 % de consistencia en el desafío.'],
        ['rep', 'Reparto y pagos', '80 %. 1 fase de 100K/200K: test de 50 % en fase de ganancias.'],
        ['pre', 'Precio / apalancamiento', 'No encontrado en las fuentes: «Coste» a mano.']] },
    { id: 'orion', split: 80, nw: 'Fondeada (Nova/Standard/Select): sin operar ±2 min de noticias', name: 'Orion Funded', plats: 'MT5 · Match-Trader', mt: ['mt5'], web: 'orionfunded.com',
      progs: [
        { id: 'std', name: 'Standard (2 pasos)', ph: [{ t: 6, d: 3, m: 6 }, { t: 6, d: 3, m: 6 }], dd: 'Estático', days: 'Mín. 4 días por fase', sizes: [5000, 10000, 25000, 50000, 100000, 200000], prices: { 100000: 629 } },
        { id: 'lite', name: 'Lite (1 paso)', ph: [{ t: 10, d: 3, m: 6 }], dd: 'Fuentes contradictorias (6 % diario / 3 % total): verifica', days: 'Sin mínimo', sizes: [5000, 10000, 25000, 50000, 100000, 200000], prices: { 100000: 449 } },
        { id: 'sel', name: 'Select (3 pasos)', ph: [{ t: 5, d: 5, m: 5 }, { t: 5, d: 5, m: 5 }], dd: 'Estático 5 % (simulo solo 2 de las 3 fases)', days: 'Mín. 4 días por fase', sizes: [5000, 10000, 25000, 50000, 100000, 200000], prices: { 100000: 409 } },
        { id: 'nov', name: 'Nova (1 fase)', ph: [{ t: 4, d: 8, m: 8 }], dd: 'Trailing con bloqueo, 8 % (sin DD diario)', days: 'Sin mínimo', sizes: [5000, 10000, 25000, 50000, 100000, 200000], prices: { 100000: 669 } },
        { id: 'zer', name: 'Zero (instant)', ph: [], dd: 'Trailing con bloqueo; diario 3 %, total 6 %', days: 'Sin objetivo', sizes: [5000, 10000, 25000, 50000, 100000], prices: { 100000: 1149 } }],
      rules: [
        ['obj', 'Objetivo / DD', 'Zero (instant) 3 % / 6 %. Nova 1 fase 4 %, DD 8 %, sin diario. Lite 1 paso 10 %. Standard 2 pasos 6 % + 6 %, diario 3 %, total 6 % estático. Select 3 pasos 5 % + 5 % + 5 %, 5 % / 5 %.'],
        ['dias', 'Días y tiempo', 'Sin límite de tiempo. Mínimo 4 días por fase en Standard/Swing/Select; ninguno en Zero/Nova.'],
        ['fin', 'Fin de semana', 'Se permite mantener fin de semana en todos los programas.'],
        ['not', 'Noticias', 'Evaluación permitido. Fondeada Nova/Standard/Select: sin operaciones ±2 min; Swing sin restricción; Zero: 50 % del reparto si es ±5 min. Prohibido usar las noticias como estrategia.'],
        ['ea', 'EAs', 'Permitidos.'],
        ['cop', 'Copy trading', 'Copy trading y trading coordinado entre varias cuentas: prohibido.'],
        ['con', 'Consistencia', 'Mejor día ≤ 30 % en 1 paso y 2 pasos (una fuente no lo menciona: verificar).'],
        ['lev', 'Apalancamiento', 'Máximo 1:100.'],
        ['rep', 'Reparto y pagos', '80 %. Pagos quincenales con garantía de 48 h.'],
        ['pre', 'Precio', 'Precios de 100K en «Coste» (Lite 449, Standard 629, Select 409, Nova 669, Zero 1.149); otros tamaños a mano.']] },
    { id: 'atmos', split: 80, nw: 'Fondeada: sin operar ±2 min de noticias de alto impacto', name: 'Atmos Funded', plats: 'MT4 · MT5 (broker Taurex)', mt: ['mt4', 'mt5'], web: 'atmosfunded.com', apr: 1,
      progs: [
        { id: 's1', name: '1-Step', ph: [{ t: 10, d: 3, m: 6 }], dd: 'Trailing 6 %', days: 'Mín. 3 días', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 's2', name: '2-Step', ph: [{ t: 10, d: 5, m: 10 }, { t: 5, d: 5, m: 10 }], dd: 'Estático 10 %', days: 'Sin dato', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 'p1', name: '1-Step Plus', ph: [{ t: 6, d: 3, m: 3 }], dd: 'Trailing 3 % (con consistencia)', days: 'Sin dato', sizes: [10000, 25000, 50000, 100000, 150000] },
        { id: 'ins', name: 'Instant', ph: [], dd: 'Trailing 5 %, diario 3 %', days: 'Sin objetivo', sizes: [5000, 10000, 25000, 50000, 100000] }],
      rules: [
        ['obj', 'Objetivo / DD', '1-Step: 10 %, diario 3 %, DD 6 % trailing. 2-Step: 10 % / 5 %, diario 5 %, DD 10 % estático. 1-Step Plus: 6 %, DD 3 % trailing. Instant: sin objetivo, diario 3 %, DD 5 % trailing. El DD diario se reinicia a las 17:00 (Nueva York). Límite de riesgo 1 % por símbolo y día (según FAQ).'],
        ['dias', 'Días y tiempo', '1-Step: 3 días mínimos, sin límite de tiempo. Resto: sin dato claro.'],
        ['fin', 'Fin de semana', 'Se permite mantener fin de semana.'],
        ['not', 'Noticias', 'Evaluación permitido. Fondeada: no operar ±2 min de noticias de alto impacto.'],
        ['ea', 'EAs', 'Permitidos, pero solo con aprobación previa del soporte. Prohibido: HFT, scalping de ticks, arbitraje de latencia, martingala, grid y cambiar de estrategia sin aprobación.'],
        ['cop', 'Copy trading', 'Fuentes contradictorias (permitido en cuentas personales de algunos planes / prohibido «copy trading o compartir cuenta»): consulta con soporte.'],
        ['con', 'Consistencia', 'Aplica a 1-Step Plus e Instant (otros: no aclarado).'],
        ['lev', 'Apalancamiento', 'Forex 1:30, metales e índices 1:10, petróleo 1:5.'],
        ['rep', 'Reparto y pagos', 'Hasta 90 %. Pagos cada 14 días, mínimo 100 $. Escalado cada 3 meses.'],
        ['pre', 'Precio', 'Con cupón: 1-Step 43 $ (5K) – 749 $ (200K); 2-Step 59 $ – 889 $; Plus 37 $ (10K) – 175 $ (150K); Instant 75 $ (5K) – 649 $ (100K). «Coste» a mano.']] },
    { id: 'up', split: 90, name: 'Upcomers', plats: 'MT5 · cTrader · TradeLocker · Match-Trader · Volumetrica', mt: ['mt5'], web: 'upcomers.com',
      progs: [
        { id: 'ody', name: 'Odyssey (2 pasos)', ph: [{ t: 6, d: 4, m: 6 }, { t: 6, d: 4, m: 6 }], dd: 'Trailing 6 %, sin consistencia', days: 'Sin dato', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 'thu', name: 'Thunderbolt (1 paso)', ph: [{ t: 5, d: 3, m: 6 }], dd: 'Trailing 6 %', days: 'Sin dato', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 'pho', name: 'Phoenix (estático)', ph: [{ t: 8, d: 3, m: 6 }], dd: 'Estático', days: 'Sin dato (revisar)', sizes: [5000, 10000, 25000, 50000, 100000, 200000] },
        { id: 'ins', name: 'Instant', ph: [], dd: 'Trailing 3 % / 6 %', days: 'Sin objetivo', sizes: [5000, 10000, 25000, 50000] }],
      rules: [
        ['obj', 'Objetivo / DD', 'Muchos programas: diario 3 %, total 6 % trailing. Odyssey 2 pasos 6 % + 6 % (4 % / 6 %). Thunderbolt 1 paso 5 % (Turbo 4 %). Horizon 9 %. Phoenix estático. Pérdida máx. por operación 1,5–3 %. (La fuente es contradictoria: verifica programa a programa.)'],
        ['dias', 'Días y tiempo', 'Inactividad 35 días. Mejor día ≤ 20 % en bastantes programas.'],
        ['fin', 'Fin de semana', 'Se permite mantener fin de semana y noche.'],
        ['not', 'Noticias', 'Permitido (sin straddling ni explotar gaps).'],
        ['ea', 'EAs', 'Permitidos EAs/bots personales o únicos (gestores de riesgo y calculadoras de lote también). Prohibidos los bots distribuidos masivamente. VPN/VPS desaconsejados.'],
        ['cop', 'Copy trading', 'Solo entre tus propias cuentas de Upcomers.'],
        ['pro', 'Prohibido', 'HFT, tick scalping (operaciones < 2 min de media se marcan), grid, martingala, hedging, arbitraje.'],
        ['lev', 'Apalancamiento', 'Forex 1:100, resto 1:30.'],
        ['rep', 'Reparto y pagos', '80–100 % (90 % de base). Pago mín. 45 $ en CFD, ≥ 1 % de beneficio. Escalado +35 %.'],
        ['pre', 'Precio', 'No encontrado: «Coste» a mano.']] }
  ];
  const STAT = { act: ['Activa', 'g'], buy: ['Por comprar', 'b'], wait: ['En espera de oferta', 'w'], pause: ['Pausada', ''], burnt: ['Quemada', 'r'], done: ['Superada', 'g'] };
  const TYPE = { ex1: 'Examen · fase 1', ex2: 'Examen · fase 2', fund: 'Fondeada' };

  /* ---------- Estado (se guarda en el servidor; copia en el navegador) ---------- */
  const S = { loaded: false, canSave: true, firm: {}, hold: { mt4: {}, mt5: {} }, sub: 'firms', rp: 'mt4', add: '', open: new Set(), openEA: new Set(), res: {}, saving: '', cmpWait: false };
  const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const bigSize = pr => (pr.sizes.includes(100000) ? 100000 : pr.sizes[0]);
  const newAcct = (fm, type, name) => { const pr = fm.progs[0]; return { id: uid(), name: name || '', type, prog: pr.id, size: bigSize(pr), cost: '', status: type === 'fund' ? 'act' : 'buy', port: '', note: '', split: fm.split || 80, first: '', paid: '', mode: 'Standard' }; };
  const fs_ = id => {
    const fm = FIRMS.find(x => x.id === id); let st = S.firm[id];
    if (!st) st = S.firm[id] = {};
    if (!st.accts) {   // primera vez (o plan de la versión anterior)
      st.accts = [];
      if (st.port) { const a = newAcct(fm, 'ex1', fm.name + ' 1'); Object.assign(a, { prog: st.prog || a.prog, size: st.size || a.size, cost: st.cost || '', status: st.status || a.status, port: st.port, note: st.note || '' }); st.accts.push(a); }
      else if (id === 'ftmo') { st.accts.push(newAcct(fm, 'fund', 'FTMO 295'), newAcct(fm, 'fund', 'FTMO 883'), newAcct(fm, 'ex1', 'FTMO examen')); }
      ['prog', 'size', 'cost', 'status', 'port'].forEach(k => delete st[k]); st.ov = {};
    }
    st.ov = st.ov || {}; st.txt = st.txt || {}; return st;
  };
  async function loadPlan() {
    if (S.loaded) return; let p = null;
    try { const r = await api('/api/plan-fondeo'); p = r.plan; S.canSave = !!r.canSave; } catch (e) { S.canSave = false; }
    if (!p) { try { p = JSON.parse(localStorage.getItem('fgxPlanFond') || 'null'); } catch (e) { p = null; } }
    if (p && typeof p === 'object') { S.firm = p.firm || {}; S.hold = { mt4: (p.hold && p.hold.mt4) || {}, mt5: (p.hold && p.hold.mt5) || {} }; }
    S.loaded = true;
  }
  let svT = null;
  function save() {
    const plan = { firm: S.firm, hold: S.hold };
    try { localStorage.setItem('fgxPlanFond', JSON.stringify(plan)); } catch (e) { /* ok */ }
    S.saving = 'guardando…'; paintSave(); clearTimeout(svT);
    svT = setTimeout(async () => { try { await api('/api/plan-fondeo', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan }) }); S.saving = '✔ guardado'; } catch (e) { S.saving = '⚠ solo en este navegador: ' + e.message; } paintSave(); }, 500);
  }
  const paintSave = () => { const e = document.getElementById('plSave'); if (e) e.textContent = S.saving; };

  /* ---------- Reglas efectivas ---------- */
  const progOf = (fm, a) => fm.progs.find(p => p.id === a.prog) || fm.progs[0];
  const phasesOf = (fm, st, pr) => pr.ph.map((p, i) => { const g = k => { const v = st.ov[pr.id + ':' + k + i]; return v != null ? v : p[k]; }; return { t: g('t'), d: g('d'), m: g('m') }; });
  function rulesOf(fm, st, a) {   // fases que se simulan para esta cuenta
    const ph = phasesOf(fm, st, progOf(fm, a)); if (!ph.length) return [];
    if (a.type === 'fund') { const l = ph[ph.length - 1]; return [{ t: 1000, d: l.d, m: l.m }]; }   // fondeada: sin objetivo; solo interesa si se quema
    if (a.type === 'ex2' && ph.length > 1) return ph.slice(1);
    return ph;
  }
  const priceOf = (fm, a) => { const pr = progOf(fm, a); return pr.prices && pr.prices[a.size] ? pr.prices[a.size] : 0; };
  const costOf = (fm, a) => (a.cost !== '' && a.cost != null && isFinite(a.cost) ? +a.cost : priceOf(fm, a));

  /* ---------- Portafolio asignado ---------- */
  function resolve(val) {
    if (!val) return null; const [k, p, id] = val.split(':'); if (p !== 'mt4' && p !== 'mt5') return null;
    const have = new Set(A().strats(p, 'bt', '').map(x => x.id)); let name, ids, risk = {};
    if (k === 'p') { const x = A().ports(p).find(q => q.id === id); if (!x) return null; name = x.name; ids = x.ids.slice(); risk = x.risk || {}; }
    else if (k === 'f') { name = '⭐ Favoritos ' + p.toUpperCase(); ids = (window.favs && window.favs.useIds ? window.favs.useIds(p) : []).map(i => String(i).replace(/\./g, '_')); }
    else if (k === 'k') { name = '🔎 Elegir EAs ' + p.toUpperCase(); try { const z = JSON.parse(localStorage.getItem('fgxFondPick') || 'null'); ids = ((z && z[p]) || []).slice(); } catch (e) { ids = []; } }
    else return null;
    const sinBt = ids.filter(i => !have.has(i)); ids = ids.filter(i => have.has(i));
    const rk = {}; ids.forEach(i => { rk[i] = risk[i] > 0 ? risk[i] : A().riskDefault(p, i); });
    return { p, name, ids, rk, sinBt, obj: { id: '__plan', name, ids, risk: rk, saved: true, virtual: true } };
  }
  function resolveA(a) {   // portafolio de la cuenta: el asignado, o los EAs de prueba (🧪) si los has tocado en «Reparto de EAs»
    const base = resolve(a.port); if (!a.ovr || !Array.isArray(a.ovr.ids)) return base;
    const p = a.ovr.p, have = new Set(A().strats(p, 'bt', '').map(x => x.id)), sinBt = a.ovr.ids.filter(i => !have.has(i)), ids = a.ovr.ids.filter(i => have.has(i));
    const br = base && base.p === p ? base.rk : {}, rk = {}; ids.forEach(i => { rk[i] = br[i] > 0 ? br[i] : A().riskDefault(p, i); });
    const name = (base ? base.name : 'EAs sueltos') + ' · prueba';
    return { p, name, ids, rk, sinBt, test: true, obj: { id: '__plan', name, ids, risk: rk, saved: true, virtual: true } };
  }
  function adjFactor(po) {   // coherencia demo vs backtest de los EAs del portafolio
    const cx = window['cmp' + (po.p === 'mt5' ? 5 : 4)]; if (!cx || !cx.state || !cx.state.data) return { wait: true };
    let s = 0, n = 0; po.ids.forEach(id => { const ci = cx.info(id, ''); if (ci) { s += 1 + ci.cov * (Math.min(1.2, Math.max(0, ci.ratio)) - 1); n++; } });
    return n ? { f: s / n, n, tot: po.ids.length } : { none: true, tot: po.ids.length };
  }

  /* ---------- Cálculo por cuenta ---------- */
  function evalAcct(fm, a) {
    const st = fs_(fm.id), po = resolveA(a); if (!po) return null;
    const ph = rulesOf(fm, st, a); if (!ph.length) return { po, nosim: true };
    if (!po.ids.length) return { po, empty: true };
    const t = T(), F = t.F, keep = { p: F.p, src: F.src, acc: F.acc, cap: F.cap, p1: F.p1, p2: F.p2 };
    try {
      F.p = po.p; F.src = 'bt'; F.acc = ''; F.cap = +a.size; F.p1 = { ...ph[0] }; F.p2 = ph[1] ? { on: true, ...ph[1] } : { on: false, t: 0, d: 5, m: 10 };
      const r = t.simulate(po.obj, { rk: po.rk, mult: 1, sims: 0, quick: true });
      if (!r || r.empty) return { po, empty: true };
      const att = r.H.att || 1, cap = +a.size;
      return { po, pass: 100 * r.H.pass / att, burn: 100 * r.H.burn / att, att: r.H.att, months: r.hmp, worst: -r.worstDay / cap * 100, mdd: r.mdd / cap * 100, ph };
    } catch (e) { return { po, err: e.message }; }
    finally { Object.assign(F, keep); }
  }
  function warns(fm, st, a, ev) {
    const w = [], po = ev && ev.po; if (!po) return w; const ph = rulesOf(fm, st, a);
    if (!fm.mt.includes(po.p)) w.push(['r', `${fm.name} no admite ${po.p.toUpperCase()} (solo ${fm.mt.map(x => x.toUpperCase()).join(' y ')}): este portafolio no se puede usar ahí sin portar los EAs.`]);
    if (fm.verifPlat) w.push(['w', 'Plataformas de CFD sin confirmar en esta empresa: pregunta antes de comprar.']);
    if (po.sinBt.length) w.push(['w', `${po.sinBt.length} EA(s) del portafolio no tienen backtest cargado y no entran en el cálculo.`]);
    if (fm.apr) w.push(['w', 'Atmos exige aprobación previa del soporte para usar EAs: pídela antes de comprar.']);
    if (fm.modes && a.mode === 'Swing' && a.prog !== '2s') w.push(['w', 'La modalidad Swing de FTMO solo existe en el 2-Step: revisa el programa de esta cuenta.']);
    const swing = a.mode === 'Swing';
    if (fm.wk && a.type === 'fund' && !swing) { const hold = po.ids.filter(i => S.hold[po.p][i]); if (hold.length) w.push(['r', `En ${fm.name} la fondeada Standard no puede dejar posiciones el fin de semana. Aguantan: ${hold.map(i => i.replace(/_/g, '.')).join(', ')} → añade cierre forzado el viernes (o usa Swing en el 2-Step).`]); }
    if (fm.nw && a.type === 'fund' && !swing) w.push(['w', fm.nw + ': revisa los EAs que operan en esas horas.']);
    if (ph[0] && ev.worst != null && ev.worst > ph[0].d) w.push(['r', `El peor día del histórico (−${f(ev.worst, 1)} %) habría superado el DD diario (${ph[0].d} %).`]);
    if (ph[0] && ev.mdd != null && ev.mdd > ph[0].m) w.push(['r', `La caída máxima del histórico (−${f(ev.mdd, 1)} %) supera el DD total (${ph[0].m} %): baja el riesgo.`]);
    return w;
  }

  /* ---------- Pantalla ---------- */
  const portOpts = sel => {
    const g = p => { const L = A().ports(p).filter(x => x.saved).map(x => `<option value="p:${p}:${esc(x.id)}" ${sel === 'p:' + p + ':' + x.id ? 'selected' : ''}>${esc(x.name)} (${x.ids.length})</option>`).join('');
      return `<optgroup label="${p.toUpperCase()}">${L}<option value="f:${p}" ${sel === 'f:' + p ? 'selected' : ''}>⭐ Favoritos ${p.toUpperCase()}</option><option value="k:${p}" ${sel === 'k:' + p ? 'selected' : ''}>🔎 Elegir EAs ${p.toUpperCase()}</option></optgroup>`; };
    return `<option value="">— sin asignar —</option>${g('mt4')}${g('mt5')}`;
  };
  const col = v => (v >= 60 ? 'green' : v >= 35 ? 'gold' : 'red');
  const colB = v => (v <= 15 ? 'green' : v <= 40 ? 'gold' : 'red');
  const big = (v, c) => `<b style="color:var(--${c});font-size:15px">${f(v, 0)}%</b>`;
  function probCells(a, ev) {
    let pb = '<span style="color:var(--dimmer)">—</span>', pa = pb; const po = ev && ev.po, fund = a.type === 'fund';
    if (po && ev.nosim) { pb = '<span class="hint">sin objetivo: no se simula</span>'; pa = pb; }
    else if (po && ev.empty) { pb = '<span class="hint">sin datos de backtest</span>'; pa = pb; }
    else if (po && ev.err) pb = '<span class="neg">error</span>';
    else if (po && ev.pass != null) {
      const af = adjFactor(po), v0 = fund ? ev.burn : ev.pass, c0 = fund ? colB(v0) : col(v0);
      pb = `${big(v0, c0)}<div class="hint">${fund ? 'meses de inicio en que se quema' : '🔥 ' + f(ev.burn, 0) + '%'} · ${ev.att} intentos</div>`;
      if (af.wait) pa = '<span class="hint">calculando coherencia…</span>';
      else if (af.none) pa = '<span class="pill">sin demo</span><div class="hint">no se ajusta</div>';
      else { const v = fund ? Math.max(0, Math.min(100, v0 * (2 - af.f))) : Math.max(0, Math.min(100, v0 * af.f)); pa = `${big(v, fund ? colB(v) : col(v))}<div class="hint" title="Factor medio ${f(af.f, 2)} (coincidencia y rendimiento relativo demo/backtest de cada EA)">×${f(af.f, 2)} · ${af.n}/${af.tot} EAs con demo</div>`; }
    }
    return [pb, pa];
  }
  const sel = (k, opts, cur, w) => `<select class="in" data-k="${k}" style="padding:5px 8px;font-size:12px;${w ? 'width:' + w : ''}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  function acctRow(fm, st, a) {
    const pr = progOf(fm, a), ev = S.res[a.id], po = ev && ev.po, ws = warns(fm, st, a, ev), fund = a.type === 'fund', [pb, pa] = probCells(a, ev), cost = costOf(fm, a), open = S.openEA.has(a.id), s2 = STAT[a.status] || STAT.buy;
    const szs = pr.sizes.map(z => [z, f(z / 1000, z % 1000 ? 1 : 0) + 'K']);
    const common = `<td style="text-align:left;min-width:150px"><input class="in" data-k="name" value="${esc(a.name)}" placeholder="Nombre de la cuenta" style="padding:5px 8px;font-size:13px;font-weight:600"></td>`;
    const progTd = `<td style="min-width:170px">${sel('prog', fm.progs.map(p => [p.id, p.name]), a.prog)}${fm.modes ? `<div style="margin-top:4px">${sel('mode', fm.modes.map(m => [m, (fund ? 'Fondeada ' : 'Cuenta ') + m]), a.mode || 'Standard')}</div>` : ''}<div style="margin-top:4px;display:flex;gap:6px">${sel('size', szs, a.size, '78px')}<input class="in" data-k="cost" placeholder="${priceOf(fm, a) ? priceOf(fm, a) + ' $ web' : 'Coste $'}" value="${esc(a.cost)}" style="padding:5px 8px;font-size:12px;text-align:right;width:90px"></div></td>`;
    const portTd = `<td style="text-align:left;min-width:210px"><select class="in" data-k="port" style="padding:5px 8px;font-size:12px">${portOpts(a.port)}</select><div class="hint" style="margin-top:4px">${po ? po.ids.length + ' EAs' : ''}${a.ovr ? ' · <span class="pill w" title="Has cambiado los EAs de esta cuenta en «Reparto de EAs»; el portafolio guardado no se ha tocado">🧪 prueba</span> <button class="btn sm" data-noovr="1" title="Volver al portafolio guardado">↺</button>' : ''}</div></td>`;
    const stTd = `<td style="min-width:120px">${sel('status', Object.entries(STAT).map(([k, v]) => [k, v[0]]), a.status)}<div style="margin-top:5px"><span class="pill ${s2[1]}">${s2[0]}</span>${cost ? ` <span class="hint">${f(cost, 0)} $</span>` : ''}</div></td>`;
    const act = `<td style="white-space:nowrap"><button class="btn sm" data-tg="ea" title="EAs del portafolio, 📚 🖥 y fin de semana">${open ? '▾' : '▸'} EAs</button> <button class="btn sm" data-del="1" title="Quitar esta cuenta del plan">✕</button></td>`;
    let tds;
    if (fund) tds = `${common}${progTd}${portTd}<td>${pb}</td><td>${pa}</td>${stTd}<td style="min-width:200px;text-align:left"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><label class="hint">Reparto<input class="in" data-k="split" value="${esc(a.split)}" style="width:52px;padding:4px 6px;text-align:right;margin-left:4px"> %</label><label class="hint">1.er pago<input class="in" data-k="first" placeholder="DD/MM/AAAA" value="${esc(a.first)}" style="width:96px;padding:4px 6px;margin-left:4px"></label><label class="hint">Cobrado $<input class="in" data-k="paid" value="${esc(a.paid)}" style="width:76px;padding:4px 6px;text-align:right;margin-left:4px"></label></div></td>${act}`;
    else tds = `${common}<td style="min-width:130px">${sel('type', [['ex1', 'Fase 1'], ['ex2', 'Fase 2']], a.type)}</td>${progTd}${portTd}<td>${pb}</td><td>${pa}</td>${stTd}${act}`;
    const n = fund ? 9 : 9;
    return `<tr data-aid="${a.id}">${tds}</tr>${ws.length ? `<tr><td colspan="${n}" style="padding:0 6px 6px;text-align:left">${ws.map(([c, t]) => `<div class="note2" style="margin:4px 0;text-align:left;color:var(--${c === 'r' ? 'red' : 'gold'})">⚠ ${esc(t)}</div>`).join('')}</td></tr>` : ''}${open ? `<tr><td colspan="${n}" style="padding:0 6px 10px">${eaDetail(a, ev)}</td></tr>` : ''}`;
  }
  function eaDetail(a, ev) {
    const po = ev && ev.po; if (!po) return '<div class="hint" style="text-align:left;padding:6px">Asigna un portafolio para ver sus EAs.</div>';
    const d = po.p === 'mt5' ? window.demo5 : window.demo4;
    return `<div style="background:#0a1222;border:1px solid rgba(24,180,255,.35);border-radius:10px;padding:12px 16px;text-align:left"><div class="hint" style="font-size:10px;letter-spacing:1px;margin-bottom:4px">EAs DEL PORTAFOLIO · MARCA LOS QUE AGUANTAN EL FIN DE SEMANA</div>${po.ids.map(id => { const m = A().meta(po.p, id) || {}, hold = !!S.hold[po.p][id]; return `<div style="display:flex;align-items:center;gap:10px;padding:5px 0;border-bottom:1px solid var(--line);flex-wrap:wrap"><b style="font-family:var(--mono);font-size:12.5px;min-width:130px">${esc(id.replace(/_/g, '.'))}</b><small style="color:var(--dimmer);flex:1;min-width:110px">${esc([m.asset, m.tf].filter(Boolean).join(' · '))}</small>
      <label style="font-size:12px;cursor:pointer"><input type="checkbox" data-hold="${po.p}|${esc(id)}" ${hold ? 'checked' : ''}> aguanta fin de semana</label>
      <button class="gbtn" data-gl="${po.p}|${esc(id)}" title="Ver la ficha en la Librería">📚</button><button class="gbtn" data-gd="${po.p}|${esc(id)}" ${d ? '' : 'disabled style="opacity:.35"'} title="Ver este EA en Demo real">🖥</button></div>`; }).join('')}</div>`;
  }
  function rulesDetail(fm, st) {
    const nums = fm.progs.filter(p => p.ph.length).map(pr => phasesOf(fm, st, pr).map((p, i) => { const inp = (k, l) => `<label class="hint" style="display:inline-flex;align-items:center;gap:4px">${l}<input class="in" data-ov="${pr.id}|${k}${i}" value="${p[k]}" style="width:60px;padding:4px 6px;text-align:right"> %</label>`;
      return `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:4px 0"><b style="min-width:190px;font-size:12.5px">${esc(pr.name)} · fase ${i + 1}</b>${inp('t', 'Objetivo')}${inp('d', 'DD diario')}${inp('m', 'DD total')}</div>`; }).join('')).join('');
    const txt = fm.rules.map(([k, l, t]) => { const v = st.txt[k] != null ? st.txt[k] : t, ed = st.txt[k] != null && st.txt[k] !== t;
      return `<div style="display:flex;gap:10px;align-items:flex-start;padding:5px 0;border-bottom:1px solid var(--line)"><b style="min-width:118px;font-size:12px;color:var(--dim)">${esc(l)}${ed ? ' <span style="color:var(--gold)" title="Editado por ti">✎</span>' : ''}</b><textarea class="in" data-tx="${k}" rows="${Math.max(2, Math.ceil(v.length / 95))}" style="flex:1;font-family:var(--sans);font-size:12.5px;line-height:1.45;padding:6px 9px;resize:vertical">${esc(v)}</textarea></div>`; }).join('');
    return `<div style="background:#0a1222;border:1px solid rgba(24,180,255,.35);border-radius:10px;padding:12px 16px;text-align:left;margin-top:10px">
      <div class="hint" style="font-size:10px;letter-spacing:1px;margin-bottom:4px">REGLAS DE LA SIMULACIÓN · ${esc(fm.name)} (editables; la simulación usa estas cifras. En fondeadas solo cuentan los DD)</div>${nums || '<div class="hint">Ningún programa simulable.</div>'}
      <div class="hint" style="font-size:10px;letter-spacing:1px;margin:14px 0 4px">TODAS LAS REGLAS (texto editable)</div>${txt}
      <div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><input class="in" data-note="1" placeholder="Notas tuyas de la empresa (cupón, fecha de la oferta…)" value="${esc(st.note || '')}" style="flex:1;min-width:240px"><button class="btn" data-reset="1" title="Quita todos los cambios que hayas hecho a las reglas de esta empresa">↺ Reglas de fábrica</button></div>
      <div class="hint" style="margin-top:8px;line-height:1.55">Reglas recogidas de webs de terceros (${esc(fm.web)}, jun–nov 2026). <b>Verifícalas en la web oficial antes de comprar</b>. La simulación aplica objetivo, DD diario (desde el balance a primera hora del día) y DD total estático; no simula DD trailing, días mínimos, consistencia ni noticias.</div></div>`;
  }
  function firmBox(fm) {
    const st = fs_(fm.id), ex = st.accts.filter(a => a.type !== 'fund'), fu = st.accts.filter(a => a.type === 'fund');
    const cost = st.accts.filter(a => a.status !== 'wait').reduce((s, a) => s + costOf(fm, a), 0), paid = fu.reduce((s, a) => s + (+a.paid || 0), 0), open = S.open.has(fm.id);
    const th = (t, ex2) => `<th ${ex2 || ''}>${t}</th>`;
    const tEx = ex.length ? `<div class="hint" style="font-size:10px;letter-spacing:1px;margin:10px 0 4px">EXÁMENES (${ex.length})</div><div style="overflow-x:auto"><table class="mt" style="text-align:center;min-width:1050px"><tr>${th('Nombre', 'style="text-align:left"')}${th('Fase')}${th('Programa · tamaño · coste')}${th('Portafolio', 'style="text-align:left"')}${th('P(pasar)<br>backtest', 'title="Probabilidad de pasar con el backtest de SQX"')}${th('P(pasar)<br>ajustada por demo', 'title="P(pasar) × factor de coherencia demo/backtest"')}${th('Estado')}${th('')}</tr>${ex.map(a => acctRow(fm, st, a)).join('')}</table></div>` : '';
    const tFu = fu.length ? `<div class="hint" style="font-size:10px;letter-spacing:1px;margin:14px 0 4px">FONDEADAS (${fu.length})</div><div style="overflow-x:auto"><table class="mt" style="text-align:center;min-width:1150px"><tr>${th('Nombre', 'style="text-align:left"')}${th('Programa · tamaño · coste')}${th('Portafolio', 'style="text-align:left"')}${th('Riesgo de quemar<br>backtest', 'title="De los meses en que podría empezar, en cuántos se quemaría la cuenta con los DD de la empresa"')}${th('Riesgo de quemar<br>ajustado por demo')}${th('Estado')}${th('Cobros', 'style="text-align:left"')}${th('')}</tr>${fu.map(a => acctRow(fm, st, a)).join('')}</table></div>` : '';
    return `<div class="box" data-fid="${fm.id}"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><b style="font-size:16px">${esc(fm.name)}</b><div class="hint" style="margin-top:2px">${esc(fm.plats)}</div></div>
      <span class="pill">${ex.length} ${ex.length === 1 ? 'examen' : 'exámenes'}</span><span class="pill g">${fu.length} ${fu.length === 1 ? 'fondeada' : 'fondeadas'}</span>${cost ? `<span class="pill">coste ${f(cost, 0)} $</span>` : ''}${paid ? `<span class="pill g">cobrado ${f(paid, 0)} $</span>` : ''}
      <button class="btn sm" data-add="ex1">+ Examen</button><button class="btn sm" data-add="fund">+ Fondeada</button><button class="btn sm" data-tg="rules">${open ? '▾' : '▸'} Reglas</button></div>
      ${tEx}${tFu}${st.accts.length ? '' : '<div class="hint" style="margin-top:10px">Sin cuentas todavía: añade un examen o una fondeada.</div>'}${open ? rulesDetail(fm, st) : ''}</div>`;
  }
  function summary() {
    const all = FIRMS.flatMap(fm => fs_(fm.id).accts.map(a => ({ fm, a })));
    const cnt = k => all.filter(x => x.a.status === k).length, ex = all.filter(x => x.a.type !== 'fund').length, fu = all.length - ex;
    const cost = all.filter(x => x.a.status !== 'wait').reduce((s, x) => s + costOf(x.fm, x.a), 0), paid = all.reduce((s, x) => s + (x.a.type === 'fund' ? (+x.a.paid || 0) : 0), 0), used = new Set();
    all.forEach(x => { const po = resolveA(x.a); if (po) po.ids.forEach(i => used.add(po.p + ':' + i)); });
    return `<b>${all.length}</b> cuentas (<b>${ex}</b> exámenes · <b class="pos">${fu}</b> fondeadas) · <b class="pos">${cnt('act')}</b> activas · <b style="color:var(--blue)">${cnt('buy')}</b> por comprar · <b style="color:var(--gold)">${cnt('wait')}</b> en espera de oferta · coste (sin las en espera) <b>${f(cost, 0)} $</b> · cobrado <b class="pos">${f(paid, 0)} $</b> · neto <b style="color:var(--${paid - cost >= 0 ? 'green' : 'red'})">${f(paid - cost, 0)} $</b> · <b>${used.size}</b> EAs distintos usados`;
  }
  async function compute() {
    for (const fm of FIRMS) for (const a of fs_(fm.id).accts) { await new Promise(r => setTimeout(r, 0)); try { S.res[a.id] = evalAcct(fm, a); } catch (e) { S.res[a.id] = { err: e.message }; } }
  }
  function paint() {
    const el = document.getElementById('planMain'); if (!el) return;
    const y = window.scrollY;
    el.innerHTML = `<div class="sec">★ Plan de cuentas · ${S.sub === 'reparto' ? 'Reparto de EAs' : S.sub === 'cuentas' ? 'Mis cuentas' : 'Plan por empresa'}</div>
      <div class="lead">Cada empresa tiene sus cuentas: exámenes (con la probabilidad de pasar) y fondeadas (con el riesgo de quemarlas y los cobros). Pon el nombre que quieras (se puede cambiar siempre), el portafolio que la lleva y su estado. Todo se guarda solo.</div>
      <div class="seg" id="plSub" style="margin-bottom:14px"><div data-sub="firms" class="${S.sub === 'firms' ? 'on' : ''}">1 · Plan por empresa</div><div data-sub="reparto" class="${S.sub === 'reparto' ? 'on' : ''}">2 · Reparto de EAs</div><div data-sub="cuentas" class="${S.sub === 'cuentas' ? 'on' : ''}">3 · Mis cuentas</div></div>
      <div class="box"><div style="font-size:13px;line-height:1.7">${summary()}</div><div class="hint" style="margin-top:6px"><span id="plSave">${esc(S.saving)}</span>${S.canSave ? '' : ' · ⚠ no encuentro la carpeta de la Librería MT4: se guarda solo en este navegador'}</div></div>
      ${S.sub === 'reparto' ? repartoView() : S.sub === 'cuentas' ? cuentasView() : FIRMS.map(firmBox).join('')}
      <div class="hint" style="margin:0 0 10px;line-height:1.6"><b>P(pasar)</b>: de los exámenes que empiezan cada mes con el histórico del portafolio (riesgo guardado de cada EA y modo realista de Fondeos). <b>Riesgo de quemar</b> (fondeadas): en cuántos de esos meses de inicio se superarían los DD de la empresa. <b>Ajustada por demo</b>: la cifra corregida por lo bien que cada EA se parece a su backtest en demo real; sin demo no se ajusta. Es una estimación, no una garantía.</div>`;
    el.querySelectorAll('#plSub [data-sub]').forEach(d => d.onclick = () => { S.sub = d.dataset.sub; paint(); });
    if (S.sub === 'reparto') bindReparto(el); else if (S.sub === 'cuentas') bindCuentas(el); else bind(el);
    window.scrollTo(0, y);
  }
  const firmOf = n => FIRMS.find(x => x.id === n.closest('[data-fid]').dataset.fid);
  function bind(el) {
    const upd = async recalc => { save(); if (recalc) await compute(); paint(); };
    el.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => { const fm = firmOf(b), st = fs_(fm.id), n = st.accts.filter(a => (a.type === 'fund') === (b.dataset.add === 'fund')).length + 1; st.accts.push(newAcct(fm, b.dataset.add, fm.name + (b.dataset.add === 'fund' ? ' fondeada ' : ' examen ') + n)); await upd(false); });
    el.querySelectorAll('tr[data-aid]').forEach(tr => {
      const fm = firmOf(tr), st = fs_(fm.id), a = st.accts.find(x => x.id === tr.dataset.aid); if (!a) return;
      tr.querySelectorAll('[data-k]').forEach(i => i.onchange = async () => {
        const k = i.dataset.k; let v = i.value;
        if (k === 'prog') { a.prog = v; const pr = progOf(fm, a); if (!pr.sizes.includes(+a.size)) a.size = bigSize(pr); a.cost = ''; }
        else if (k === 'size') a.size = +v;
        else if (k === 'cost' || k === 'paid' || k === 'split') { v = String(v).replace(',', '.').replace(/[^\d.]/g, ''); a[k] = v; }
        else a[k] = v;
        await upd(['prog', 'size', 'port', 'type'].includes(k));
      });
      tr.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { if (S.openEA.has(a.id)) S.openEA.delete(a.id); else S.openEA.add(a.id); paint(); });
      tr.querySelectorAll('[data-noovr]').forEach(b => b.onclick = async () => { a.ovr = null; await upd(true); });
      tr.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('¿Quitar «' + (a.name || 'esta cuenta') + '» del plan?')) return; st.accts = st.accts.filter(x => x.id !== a.id); delete S.res[a.id]; await upd(false); });
    });
    el.querySelectorAll('[data-tg="rules"]').forEach(b => b.onclick = () => { const id = firmOf(b).id; if (S.open.has(id)) S.open.delete(id); else S.open.add(id); paint(); });
    el.querySelectorAll('[data-ov]').forEach(i => i.onchange = async () => { const fm = firmOf(i), st = fs_(fm.id), v = +String(i.value).replace(',', '.'); if (!(v > 0 && v <= 100)) { paint(); return; } const [p, k] = i.dataset.ov.split('|'); st.ov[p + ':' + k] = v; await upd(true); });
    el.querySelectorAll('[data-tx]').forEach(t => t.onchange = () => { const fm = firmOf(t); fs_(fm.id).txt[t.dataset.tx] = t.value; save(); });
    el.querySelectorAll('[data-note]').forEach(t => t.onchange = () => { fs_(firmOf(t).id).note = t.value; save(); });
    el.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => { const fm = firmOf(b), st = fs_(fm.id); st.ov = {}; st.txt = {}; await upd(true); toast('Reglas de ' + fm.name + ' restauradas'); });
    el.querySelectorAll('[data-hold]').forEach(c => c.onchange = async () => { const [p, id] = c.dataset.hold.split('|'); if (c.checked) S.hold[p][id] = true; else delete S.hold[p][id]; await upd(false); });
    el.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => { const [p, id] = b.dataset.gl.split('|'); if (window.goFicha) window.goFicha(p, id); });
    el.querySelectorAll('[data-gd]').forEach(b => b.onclick = () => { const [p, id] = b.dataset.gd.split('|'), d = p === 'mt5' ? window.demo5 : window.demo4; if (d && d.openEA) d.openEA(id, ''); });
  }
  /* ---------- 2 · Reparto de EAs: EA × cuenta ---------- */
  const allAccts = () => FIRMS.flatMap(fm => fs_(fm.id).accts.map(a => ({ fm, a })));
  function colsOf(p) {   // cuentas que pueden llevar EAs de esta plataforma
    return allAccts().filter(({ fm, a }) => { if (!fm.mt.includes(p)) return false; const po = resolveA(a); return !po || po.p === p; });
  }
  function dayPnl(p, ids) { const m = new Map(); ids.forEach(id => A().trades(p, id, 'bt', '').forEach(t => { const d = String(t[0]).slice(0, 10); m.set(d, (m.get(d) || 0) + t[1]); })); return m; }
  function pearson(x, y) { const days = new Set([...x.keys(), ...y.keys()]); const n = days.size; if (n < 20) return null; let sx = 0, sy = 0; days.forEach(d => { sx += x.get(d) || 0; sy += y.get(d) || 0; }); const mx = sx / n, my = sy / n; let c = 0, vx = 0, vy = 0; days.forEach(d => { const a = (x.get(d) || 0) - mx, b = (y.get(d) || 0) - my; c += a * b; vx += a * a; vy += b * b; }); return vx && vy ? c / Math.sqrt(vx * vy) : null; }
  function eaCoh(p, id) {
    const cx = window['cmp' + (p === 'mt5' ? 5 : 4)]; if (!cx || !cx.state || !cx.state.data) return ['<span class="hint">…</span>', null];
    const ci = cx.info(id, ''); if (!ci) return ['<span class="pill">sin demo</span>', null];
    const g = 1 + ci.cov * (Math.min(1.2, Math.max(0, ci.ratio)) - 1);
    return [`<span class="pill ${g >= .9 ? 'g' : g >= .7 ? 'w' : 'r'}" title="Coincidencia ${f(ci.cov * 100, 0)} % · rendimiento demo/backtest ${f(ci.ratio, 2)}">×${f(g, 2)}</span>`, g];
  }
  function repartoView() {
    const p = S.rp, cols = colsOf(p), other = allAccts().length - cols.length;
    const sets = cols.map(c => { const po = resolveA(c.a); return new Set(po ? po.ids : []); });
    const used = new Set(); sets.forEach(x => x.forEach(i => used.add(i)));
    ((S.extra && S.extra[p]) || new Set()).forEach(i => used.add(i));
    const ids = [...used].sort(), allIds = A().strats(p, 'bt', '').map(x => x.id).filter(i => !used.has(i)).sort();
    const head = cols.map(({ fm, a }, j) => { const ev = S.res[a.id], fund = a.type === 'fund', [pb, pa] = probCells(a, ev);
      return `<th style="min-width:120px;vertical-align:top" data-aid="${a.id}"><div style="font-size:12px;color:var(--text)"><b>${esc(a.name || fm.name)}</b></div><div class="hint">${fund ? 'fondeada' : 'examen'} · ${esc(fm.name)}</div>${a.ovr ? `<div style="margin-top:3px"><span class="pill w">🧪 prueba</span></div>` : ''}</th>`; }).join('');
    const rows = ids.map(id => { const m = A().meta(p, id) || {}, [coh] = eaCoh(p, id), n = sets.filter(x => x.has(id)).length;
      return `<tr data-ea="${esc(id)}"><td style="text-align:left;white-space:nowrap"><b style="font-family:var(--mono);font-size:12.5px">${esc(id.replace(/_/g, '.'))}</b> <small style="color:var(--dimmer)">${esc([m.asset, m.tf].filter(Boolean).join(' · '))}</small></td><td>${coh}</td><td><span class="pill ${n > 3 ? 'r' : n > 1 ? 'w' : ''}" title="En cuántas cuentas está">${n}</span></td>
        <td style="white-space:nowrap"><button class="gbtn" data-gl="${p}|${esc(id)}" title="Ver la ficha en la Librería">📚</button> <button class="gbtn" data-gd="${p}|${esc(id)}" title="Ver este EA en Demo real">🖥</button></td>
        ${cols.map(({ a }, j) => `<td><input type="checkbox" data-cell="${a.id}|${esc(id)}" ${sets[j].has(id) ? 'checked' : ''}></td>`).join('')}</tr>`; }).join('');
    const foot = `<tr style="border-top:2px solid var(--line)"><td style="text-align:left"><b>EAs</b></td><td></td><td></td><td></td>${cols.map(({ a }, j) => `<td><b>${sets[j].size}</b></td>`).join('')}</tr>
      <tr><td style="text-align:left"><b>P(pasar) / riesgo de quemar</b><div class="hint">backtest</div></td><td></td><td></td><td></td>${cols.map(({ a }) => `<td>${probCells(a, S.res[a.id])[0]}</td>`).join('')}</tr>
      <tr><td style="text-align:left"><b>Ajustada por demo</b></td><td></td><td></td><td></td>${cols.map(({ a }) => `<td>${probCells(a, S.res[a.id])[1]}</td>`).join('')}</tr>
      <tr><td></td><td></td><td></td><td></td>${cols.map(({ a }) => `<td>${a.ovr ? `<button class="btn sm" data-savep="${a.id}" title="Guardar estos EAs como portafolio nuevo y asignarlo a la cuenta">💾 guardar</button><br><button class="btn sm" data-noovr="${a.id}" style="margin-top:4px" title="Volver al portafolio guardado">↺ deshacer</button>` : ''}</td>`).join('')}</tr>`;
    // correlación entre cuentas (P&L diario del backtest, sin escalar)
    const ser = cols.map((c, j) => dayPnl(p, [...sets[j]])), n = cols.length;
    const corr = n > 1 ? `<div class="hint" style="font-size:10px;letter-spacing:1px;margin:16px 0 4px">CORRELACIÓN ENTRE CUENTAS (P&amp;L diario del backtest · cuanto más baja, más diversificado)</div><table class="mt" style="text-align:center"><tr><th></th>${cols.map(({ a }) => `<th style="font-size:11px">${esc(a.name)}</th>`).join('')}</tr>${cols.map((c, i) => `<tr><td style="text-align:left"><b>${esc(c.a.name)}</b></td>${cols.map((d, j) => { if (i === j) return '<td style="color:var(--dimmer)">—</td>'; const r = pearson(ser[i], ser[j]); const cl = r == null ? 'dimmer' : r > .7 ? 'red' : r > .4 ? 'gold' : 'green'; return `<td style="color:var(--${cl});font-weight:700" title="${r != null && r > .7 ? 'Casi lo mismo: caerán a la vez' : ''}">${r == null ? '—' : f(r, 2)}</td>`; }).join('')}</tr>`).join('')}</table>` : '';
    const dup = ids.filter(id => sets.filter(x => x.has(id)).length >= 4).map(id => id.replace(/_/g, '.'));
    const fnw = cols.some(({ fm }) => fm.id === 'fn') ? ['FundedNext: cada EA debe ser una estrategia distinta; no repitas el mismo EA entre sus cuentas.'] : [];
    const av = [...(dup.length ? [`${dup.join(', ')} está(n) en 4 o más cuentas: si falla, caen todas a la vez.`] : []), ...fnw];
    return `<div class="seg" id="rpPlat" style="margin-bottom:12px"><div data-rp="mt4" class="${p === 'mt4' ? 'on' : ''}">MT4</div><div data-rp="mt5" class="${p === 'mt5' ? 'on' : ''}">MT5</div></div>
      <div class="box" style="overflow-x:auto"><div class="lead" style="margin-bottom:10px">Marca qué EAs operan en cada cuenta. Si cambias algo, esa cuenta pasa a <b>🧪 prueba</b>: el portafolio guardado no se toca y los números se recalculan al momento. Si te gusta, «💾 guardar» lo convierte en un portafolio nuevo; si no, «↺ deshacer». ${other > 0 ? `<span class="hint">(${other} cuenta(s) no salen aquí: su portafolio es de la otra plataforma o la empresa no admite ${p.toUpperCase()}.)</span>` : ''}</div>
      ${cols.length ? `<table class="mt" style="text-align:center;min-width:${520 + cols.length * 120}px"><tr><th style="text-align:left">EA</th><th title="Coherencia demo vs backtest (1 = igual)">Coherencia</th><th title="En cuántas cuentas está">Cuentas</th><th></th>${head}</tr>${rows}${foot}</table>
      <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="hint">Añadir un EA a la tabla:</span><select class="in" id="rpAdd" style="max-width:300px;padding:5px 8px;font-size:12px"><option value="">— elige un EA de ${p.toUpperCase()} —</option>${allIds.slice(0, 1500).map(i => `<option value="${esc(i)}">${esc(i.replace(/_/g, '.'))}</option>`).join('')}</select><span class="hint">Aparece con todas las casillas vacías; márcalo en la cuenta que quieras.</span></div>` : '<div class="empty2">No hay cuentas para esta plataforma: añádelas en «1 · Plan por empresa».</div>'}
      ${av.map(t => `<div class="note2" style="margin:8px 0 0;text-align:left;color:var(--gold)">⚠ ${esc(t)}</div>`).join('')}${corr}</div>`;
  }
  function bindReparto(el) {
    const p = S.rp, cols = colsOf(p), byId = id => cols.find(c => c.a.id === id);
    const upd = async (aid) => { const c = byId(aid); if (c) S.res[aid] = evalAcct(c.fm, c.a); save(); paint(); };
    el.querySelectorAll('[data-rp]').forEach(d => d.onclick = () => { S.rp = d.dataset.rp; paint(); });
    el.querySelectorAll('[data-cell]').forEach(c => c.onchange = async () => {
      const [aid, id] = c.dataset.cell.split('|'), x = byId(aid); if (!x) return; const a = x.a;
      if (!a.ovr) { const base = resolveA(a); a.ovr = { p, ids: base ? base.ids.slice() : [] }; }
      const s = new Set(a.ovr.ids); if (c.checked) s.add(id); else s.delete(id); a.ovr.ids = [...s]; await upd(aid);
    });
    el.querySelectorAll('[data-noovr]').forEach(b => { if (b.closest('tr[data-aid]')) return; b.onclick = async () => { const x = byId(b.dataset.noovr); if (x) { x.a.ovr = null; await upd(x.a.id); } }; });
    el.querySelectorAll('[data-savep]').forEach(b => b.onclick = async () => {
      const x = byId(b.dataset.savep); if (!x) return; const po = resolveA(x.a); if (!po || !po.ids.length) return;
      const name = prompt('Nombre del portafolio nuevo:', (x.a.name || x.fm.name) + ' reparto'); if (!name) return;
      try { const nid = await A().addSaved(po.p, { name, ids: po.ids, source: 'bt', risk: po.rk }); x.a.port = 'p:' + po.p + ':' + nid; x.a.ovr = null; await upd(x.a.id); toast('Portafolio «' + name + '» guardado y asignado'); }
      catch (e) { toast('No se pudo guardar: ' + e.message); }
    });
    const add = el.querySelector('#rpAdd'); if (add) add.onchange = () => { if (!add.value) return; S.extra = S.extra || {}; (S.extra[p] = S.extra[p] || new Set()).add(add.value); paint(); };
    el.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => { const [pp, id] = b.dataset.gl.split('|'); if (window.goFicha) window.goFicha(pp, id); });
    el.querySelectorAll('[data-gd]').forEach(b => b.onclick = () => { const [pp, id] = b.dataset.gd.split('|'), d = pp === 'mt5' ? window.demo5 : window.demo4; if (d && d.openEA) d.openEA(id, ''); });
  }
  /* ---------- 3 · Mis cuentas: datos reales de los CSV (Demo Real MT4/MT5 y Cuentas VPS) ---------- */
  const SRCS = [['demo4', 'Demo Real MT4'], ['demo5', 'Demo Real MT5'], ['demoV', 'Cuentas VPS']];
  const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function realList() {
    const out = [];
    SRCS.forEach(([k, lbl]) => { const d = window[k] && window[k].state && window[k].state.data; if (d && d.accounts) d.accounts.forEach(ac => out.push({ key: k + '|' + ac.name, label: ac.name + (ac.number ? ' · ' + ac.number : '') + ' (' + lbl + ')', ac, name: ac.name })); });
    return out;
  }
  function autoReal(a, list) {
    const n = norm(a.name); if (!n) return null;
    let m = list.filter(x => norm(x.name) === n); if (m.length === 1) return m[0];
    m = list.filter(x => { const q = norm(x.name); return q && (q.includes(n) || n.includes(q)); }); if (m.length === 1) return m[0];
    const dig = (a.name.match(/\d{3,}/g) || []); if (dig.length) { m = list.filter(x => dig.some(d => String(x.ac.number || '').endsWith(d) || norm(x.name).includes(d))); if (m.length === 1) return m[0]; }
    return null;
  }
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function realStats(fm, st, a, ac) {
    const size = +a.size, eq = ac.equity != null ? ac.equity : ac.balance, bal = ac.balance != null ? ac.balance : eq; if (eq == null || !size) return null;
    const ph = rulesOf(fm, st, a)[0] || { t: 0, d: 0, m: 0 }, tr = ac.trades || [], td = today();
    const pnlToday = tr.filter(t => String(t[6]).slice(0, 10) === td).reduce((s, t) => s + (t[8] || 0), 0), startBal = bal - pnlToday;
    const res = (bal - size) / size * 100, ddT = Math.max(0, (size - eq) / size * 100), ddD = Math.max(0, (startBal - eq) / size * 100);
    const days = new Set(); tr.forEach(t => { days.add(String(t[5]).slice(0, 10)); days.add(String(t[6]).slice(0, 10)); });
    let last = ''; tr.forEach(t => { if (t[6] > last) last = t[6]; if (t[5] > last) last = t[5]; });
    const ld = last ? Math.max(0, Math.floor((Date.now() - new Date(last.replace(' ', 'T'))) / 864e5)) : null;
    const pr = progOf(fm, a), mm = /M[íi]n\. (\d+)/.exec(pr.days), min = mm ? +mm[1] : 0;
    const pT = ph.m ? ddT / ph.m * 100 : 0, pD = ph.d ? ddD / ph.d * 100 : 0;
    return { size, eq, bal, res, ddT, ddD, ph, nDays: days.size, min, last, ld, pT, pD, lvl: Math.max(pT, pD) >= 95 ? 2 : Math.max(pT, pD) >= 80 ? 1 : 0, left: size * ph.m / 100 - (size - eq) };
  }
  const bc = p => (p >= 80 ? 'var(--red)' : p >= 60 ? '#ff9a3c' : p >= 35 ? 'var(--gold)' : 'var(--green)');
  const ZONES = 'linear-gradient(90deg,rgba(46,230,160,.13) 0 35%,rgba(230,184,74,.15) 35% 60%,rgba(255,154,60,.17) 60% 80%,rgba(255,93,120,.20) 80% 100%)';
  const bar = (lbl, used, lim, pct) => `<div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--dim);margin-top:9px"><span>${lbl} · límite ${f(lim, 1)} %</span><b style="color:${bc(pct)}">${used > 0 ? '−' : ''}${f(used, 2)} % <span style="opacity:.8">· ${f(pct, 0)} % del límite</span></b></div><div style="height:12px;border-radius:7px;background:${ZONES};border:1px solid var(--line);position:relative;margin-top:3px"><i style="display:block;height:100%;width:${Math.min(100, pct)}%;border-radius:7px;background:${bc(pct)};opacity:.95"></i><u style="position:absolute;top:-3px;bottom:-3px;left:${Math.min(99, pct)}%;width:3px;margin-left:-1px;border-radius:2px;background:#fff;box-shadow:0 0 6px rgba(255,255,255,.7);${pct > 0 ? '' : 'display:none'}"></u></div><div style="display:flex;font-size:10px;color:var(--dimmer);margin-top:2px"><span style="width:35%">0 · seguro</span><span style="width:25%">cuidado</span><span style="width:20%">alto</span><span style="width:20%;text-align:right">peligro · límite</span></div>`;
  function goalBar(a, s) {   // fondeada: beneficio hacia el objetivo de retiro (configurable); si se pasa, la barra sigue
    const g = a.goal !== '' && a.goal != null && +a.goal > 0 ? +a.goal : 2, r = Math.max(0, s.res), scale = Math.max(g * 1.5, r * 1.08), over = r > g;
    const w1 = Math.min(r, g) / scale * 100, w2 = over ? (r - g) / scale * 100 : 0, pg = g / scale * 100;
    return `<div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:var(--dim);margin-top:9px"><span>Beneficio · objetivo de retiro <input class="in" data-goal="${a.id}" value="${g}" style="width:46px;padding:2px 5px;font-size:12px;text-align:right"> %</span><b style="color:var(--${over ? 'blue' : r > 0 ? 'green' : 'dim'})">${s.res >= 0 ? '+' : '−'}${f(Math.abs(s.res), 2)} % <span style="opacity:.8">· ${f(r / g * 100, 0)} % del objetivo${over ? ' ✔ retirable' : ''}</span></b></div>
      <div style="height:12px;border-radius:7px;background:#0a1626;border:1px solid var(--line);position:relative;margin-top:3px;display:flex;overflow:visible"><i style="display:block;height:100%;width:${w1}%;border-radius:7px 0 0 7px;background:var(--green)"></i><i style="display:block;height:100%;width:${w2}%;background:var(--blue);border-radius:0 7px 7px 0"></i><u style="position:absolute;top:-4px;bottom:-4px;left:${pg}%;width:2px;background:var(--gold);box-shadow:0 0 5px var(--gold)"></u></div>
      <div style="font-size:10px;color:var(--dimmer);margin-top:2px;position:relative;height:12px"><span>0</span><span style="position:absolute;left:${pg}%;transform:translateX(-50%);color:var(--gold)">objetivo ${f(g, 1)} % · ${f(s.size * g / 100, 0)} $</span></div>`;
  }
  const kp = (l, v, c) => `<div style="flex:1"><small style="display:block;color:var(--dimmer);font-size:11px;letter-spacing:1px;text-transform:uppercase">${l}</small><b style="font-size:17px;font-family:var(--mono);${c ? 'color:var(--' + c + ')' : ''}">${v}</b></div>`;
  function cuentasView() {
    const list = realList(), rows = allAccts().map(({ fm, a }) => { const man = a.real === '-' ? null : a.real ? list.find(x => x.key === a.real) : null, au = !a.real ? autoReal(a, list) : null, rl = man || au; return { fm, a, rl, auto: !!au, s: rl ? realStats(fm, fs_(fm.id), a, rl.ac) : null }; });
    rows.sort((x, y) => ((y.s ? y.s.lvl : -1) - (x.s ? x.s.lvl : -1)));
    const linked = rows.filter(r => r.s), alerts = linked.filter(r => r.s.lvl > 0), worst = linked.slice().sort((x, y) => Math.max(y.s.pT, y.s.pD) - Math.max(x.s.pT, x.s.pD))[0];
    const cost = rows.filter(r => r.a.status !== 'wait').reduce((s, r) => s + costOf(r.fm, r.a), 0), paid = rows.reduce((s, r) => s + (r.a.type === 'fund' ? (+r.a.paid || 0) : 0), 0);
    const sum = `<div class="box" style="font-size:13.5px;line-height:1.8"><b>${linked.length}</b> de ${rows.length} cuentas con datos reales · <b style="color:var(--${alerts.length ? 'gold' : 'green'})">${alerts.length} en alerta</b> (≥ 80 % del límite)${worst ? ` · DD más cargado: <b style="color:${bc(Math.max(worst.s.pT, worst.s.pD))}">${esc(worst.a.name)} · ${f(Math.max(worst.s.pT, worst.s.pD), 0)} %</b>` : ''} · coste <b>${f(cost, 0)} $</b> · cobrado <b class="pos">${f(paid, 0)} $</b> · neto <b style="color:var(--${paid - cost >= 0 ? 'green' : 'red'})">${f(paid - cost, 0)} $</b><div class="hint" style="margin-top:4px">Datos de los CSV (Demo Real MT4/MT5 y Cuentas VPS). DD total estático desde el tamaño de la cuenta; DD diario estimado con el balance de principio de día (operaciones cerradas hoy). Pueden diferir un poco de lo que cuenta la empresa.</div></div>`;
    const card = ({ fm, a, rl, auto, s }) => {
      const fund = a.type === 'fund', sel = `<select class="in" data-real="${a.id}" style="padding:4px 8px;font-size:12px;max-width:100%"><option value="-" ${a.real === '-' ? 'selected' : ''}>— sin enlazar —</option>${list.map(x => `<option value="${esc(x.key)}" ${rl && rl.key === x.key ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`;
      const head = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px"><b style="font-size:16px">${esc(a.name || fm.name)}</b><span class="pill ${fund ? 'g' : 'b'}">${fund ? 'fondeada' : 'examen · ' + (a.type === 'ex2' ? 'fase 2' : 'fase 1')}</span><span class="pill">${esc(fm.name)}${fm.modes ? ' ' + esc(a.mode || 'Standard') : ''} · ${esc(progOf(fm, a).name)} ${f(a.size / 1000, a.size % 1000 ? 1 : 0)}K</span><span style="flex:1"></span>${s && s.lvl === 2 ? '<span class="pill r">🔴 peligro</span>' : s && s.lvl === 1 ? '<span class="pill w">⚠ alerta</span>' : ''}</div><div class="hint" style="margin-bottom:8px">Cuenta real: ${sel}${auto ? ' <span class="pill">auto por nombre</span>' : ''}</div>`;
      let body;
      if (!s) body = `<div class="hint" style="padding:10px 0">${rl ? 'La cuenta no trae balance/equity en el CSV.' : 'Enlaza la cuenta real para ver el DD, el objetivo y los días.'}</div>`;
      else {
        const tgt = !fund && s.ph.t ? s.res / s.ph.t * 100 : null;
        body = `<div style="display:flex;gap:14px;margin:6px 0 4px">${kp('Balance', f(s.bal, 0) + ' $')}${kp('Equity', f(s.eq, 0) + ' $')}${fund || !s.ph.t ? kp('Resultado', (s.res >= 0 ? '+' : '') + f(s.res, 2) + ' %', s.res >= 0 ? 'green' : 'red') : kp('Objetivo', f(s.res, 1) + ' / ' + s.ph.t + ' %')}</div>
          ${tgt != null ? `<div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--dim);margin-top:8px"><span>Progreso al objetivo</span><b>${f(Math.max(0, tgt), 0)} %</b></div><div style="height:9px;border-radius:9px;background:#0a1626;border:1px solid var(--line);margin-top:3px"><i style="display:block;height:100%;width:${Math.max(0, Math.min(100, tgt))}%;border-radius:9px;background:var(--blue)"></i></div>` : ''}
          ${fund ? goalBar(a, s) : ''}
          ${bar('DD total', s.ddT, s.ph.m, s.pT)}${bar('DD diario', s.ddD, s.ph.d, s.pD)}
          <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--dim);margin-top:10px"><span>Última operación</span><b style="color:var(--text)">${s.ld == null ? '—' : s.ld === 0 ? 'hoy' : 'hace ' + s.ld + ' d'}</b></div>
          ${!fund && s.min ? `<div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--dim)"><span>Días operados</span><b style="color:var(--text)">${s.nDays} / ${s.min} mínimos</b></div>` : ''}
          <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--dim)"><span>${fund ? 'Cobrado / coste' : 'Coste'}</span><b style="color:var(--text)">${fund ? f(+a.paid || 0, 0) + ' $ / ' : ''}${f(costOf(fm, a), 0)} $</b></div>
          ${s.lvl ? `<div style="margin-top:10px;padding:8px 10px;border-radius:8px;font-size:12.5px;background:rgba(${s.lvl === 2 ? '255,93,120' : '230,184,74'},.09);color:var(--${s.lvl === 2 ? 'red' : 'gold'})">${s.lvl === 2 ? '🔴' : '⚠'} ${s.pD >= s.pT ? 'DD diario' : 'DD total'} al ${f(Math.max(s.pT, s.pD), 0)} % del límite${s.pT >= s.pD ? `: te quedan ${f(Math.max(0, s.left), 0)} $ antes del límite total` : ''}.</div>` : ''}`;
      }
      return `<div class="box" style="margin:0;${s && s.lvl ? 'border-color:var(--' + (s.lvl === 2 ? 'red' : 'gold') + ')' : ''}">${head}${body}</div>`;
    };
    const dd = [['demo4', 'MT4'], ['demo5', 'MT5'], ['demoV', 'VPS']].filter(([k]) => !(window[k] && window[k].state && window[k].state.data)).map(x => x[1]);
    return `${sum}${dd.length ? `<div class="hint" style="margin-bottom:10px">Cargando datos de: ${dd.join(', ')}…</div>` : ''}<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(520px,1fr));gap:14px">${rows.map(card).join('') || '<div class="empty2">Añade cuentas en «1 · Plan por empresa».</div>'}</div>`;
  }
  function bindCuentas(el) {
    el.querySelectorAll('[data-goal]').forEach(i => i.onchange = () => { const x = allAccts().find(y => y.a.id === i.dataset.goal), v = String(i.value).replace(',', '.').replace(/[^\d.]/g, ''); if (!x) return; x.a.goal = +v > 0 ? v : ''; save(); paint(); });
    el.querySelectorAll('[data-real]').forEach(sl => sl.onchange = () => { const x = allAccts().find(y => y.a.id === sl.dataset.real); if (!x) return; x.a.real = sl.value; save(); paint(); });
    ['demo4', 'demo5', 'demoV'].forEach(k => { const d = window[k]; if (d && d.boot && !(d.state && d.state.data) && !S['ld' + k]) { S['ld' + k] = 1; Promise.resolve(d.boot()).catch(() => {}).then(() => { if (document.getElementById('planMain') && S.sub === 'cuentas') paint(); }); } });
  }
  async function mount() {
    const el = document.getElementById('planMain'); if (!el) return;
    el.innerHTML = '<div class="empty2">Cargando el plan…</div>';
    await loadPlan();
    try { await Promise.all([A().load('mt4'), A().load('mt5')]); } catch (e) { /* se muestra vacío */ }
    await compute(); paint();
    ['cmp4', 'cmp5'].forEach(n => { const c = window[n]; if (c && c.ensure && !(c.state && c.state.data) && !S.cmpWait) { S.cmpWait = true; c.ensure().then(() => { S.cmpWait = false; if (document.getElementById('planMain')) paint(); }).catch(() => { S.cmpWait = false; }); } });
  }
  window.planFond = { mount, _t: { FIRMS, S, resolve, evalAcct, adjFactor, warns } };
})();
