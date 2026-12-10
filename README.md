## v0.45.5 · Simulador de fondeo: boton «🗑 borrar» en los EAs ya sacados (los quita del historial de la cuenta y deja de contar lo que aportaron)

## v0.45.4 · Simulador de fondeo: un EA anadido hoy a mano o tras Reiniciar ya no cuenta lo que cerro antes de anadirlo (se guarda la hora de entrada). Boton «⏱ ahora» en los EAs que ya estaban anadidos hoy

## v0.45.3 · Simulador de fondeo (Rachas): al añadir un EA a mano hay buscador (por número 2.22 / 222161 o por activo NQ, oro...), con Enter o doble clic se anade

## v0.45.2 · Copiador: el aviso «Lotes incoherentes» (la proteccion de lotes del receptor v1.15+) pasa a ser informativo: no cuenta en avisos sin ver ni en el globo rojo

## v0.45.1 · Tarjeta «Cuenta entera»: cada mes, el año y el total también en % (sobre el capital inicial estimado = balance actual − P&L acumulado)

## v0.45.0 · Cuentas (Demo real y VPS) > Mensual: tarjeta nueva «Cuenta entera» arriba, con los 12 meses y el total de toda la cuenta; debajo siguen las tarjetas por EA

## v0.44.3 · Abiertas ahora sin filtro de periodo (salen todas aunque se abrieran ayer)

## v0.44.2 · Copiador > Resumen: todas las abiertas y todas las de hoy
- Nueva caja «Abiertas ahora · N» con TODAS las copias que siguen abiertas (antes solo salían las 12 más recientes y las abiertas más antiguas quedaban fuera).
- «Últimas copias cerradas» enseña todas las cerradas de hoy (mínimo las 12 últimas).

## v0.44.1 · Simulador: botones 📚 Librería y 📈 Demo junto al número de cada EA
- Tabla «EAs de esta cuenta» y «Últimas operaciones simuladas»: junto a cada número de EA salen los dos botones (ver la ficha en la Librería y verlo en Demo real). El de Librería queda apagado si el EA no está en la Librería.

## v0.44.0 · Simulador: activo y dirección, balance en la curva y avisos de cambios
- Últimas operaciones simuladas: columnas **Activo** y **Dirección** (▲ LARGO / ▼ CORTO).
- Gráfica del simulador: al pasar el ratón sale una línea con un punto y un cuadro pequeño con fecha, **balance** y % sobre el inicio.
- Cuando el modo automático mete o saca un EA queda registrado: aviso amarillo «El modo automático ha movido EAs» al abrir la cuenta (botón Entendido) y caja **Historial de cambios** con los últimos 20.
- El registro se guarda en el mismo archivo del simulador (campo `log`), la app MV no se ve afectada.

## v0.43.0 · Tarjetas de cuenta con equity y balance
- Demo/VPS: cada tarjeta de cuenta muestra un cuadrado con la curva de equity (P&L acumulado) y un cuadradito con Balance y Equity actuales.

# FGX Strategy Library v0.3.2

## v0.42.0 · Numeración MT5 (0.680417)
- La Librería (importar, escanear la carpeta, Restaurar, Seguimiento) acepta ahora los números de **dos partes** del Strategy Tester de MT5: `0.680417.csv` o `0_680417.csv` (se guarda como 0_680417). Los de tres partes (2.10.549) siguen igual.
- La segunda parte debe tener 5 o más dígitos (así «2.10» mal escrito sigue dando error).
- Demo Real: un comentario con ese número se asocia al EA solo si ya existe en la Librería.
- El CSV de MT5 (Ticket;Symbol;Type;Open time;…;MAE/MFE;Time in trade) se lee con el lector actual: no necesitaba cambios.

## v0.41.2 · Demo Real: descargar el CSV de un EA
- Botón **⬇** junto a cada EA en las cuentas de Demo Real (MT4 y MT5), en el Ranking y en el Mensual: descarga un CSV con solo las operaciones de ese EA en esa cuenta, con el mismo formato que el EA Exporter (cabecera #ACCOUNT + las filas originales).
- Simulador: si falla el modo automático al crear una cuenta, la cuenta se crea igualmente y el error se muestra en pantalla.

## v0.41.1 · Rachas → Ranking
- Las cabeceras **Racha actual, Pérdida racha, Prob. y Coincid.** del Ranking se pulsan para ordenar (pulsa Coincid. y salen arriba los de mayor coincidencia con el backtest; otra vez para invertir).
- Botón **＋🧪** en cada EA del Ranking: lo añade a una cuenta del Simulador en curso (eliges cuenta y riesgo %).

## v0.41.0 · Rachas → 🧪 Simulador de exámenes
- Vista nueva **🧪 Simulador** dentro de Rachas MT4 y de Rachas MT5: cuentas virtuales de examen (varias a la vez) alimentadas con las operaciones reales de Demo Real, reescaladas al riesgo % que pongas a cada EA (1R = pérdida media del EA en demo).
- Reglas editables por cuenta (objetivo, DD diario, DD total, días mínimos; plan FTMO por defecto, confírmalo en la web de la empresa). Curva de equity con la línea de objetivo, el límite de DD y los cambios de EA. La cuenta se da por **APROBADA** o **SUSPENDIDA** y se congela con su resultado; ↺ Reiniciar la vuelve a empezar hoy.
- Añadir / sacar EAs a mano o desde los candidatos de Rachas. Lo ya cobrado de un EA retirado se queda en la cuenta.
- **Modo automático**: entra un EA con demo en positivo, racha negativa (prob. mínima) y buena coincidencia con el backtest; sale al recuperar o tras X días. Las decisiones se toman al abrir o refrescar la Library.
- Las cuentas se guardan en sim_mt4.json / sim_mt5.json en la carpeta de Cuentas VPS (Drive), para que la app MV las lea.

## v0.40.1
- Cuentas VPS → pestaña Operaciones: ahora es idéntica a la de Demo Real (filtros Hoy / Este mes / 7 días / 30 días, fechas desde-hasta, tarjetas de resumen, tabla de trades por día y ranking de EAs).

## v0.40.0
- Copiador: la línea madre → receptor (y el estado de cada receptor) se calcula ahora con el **latido** que escribe el copiador v1.13 (uno por minuto en cada archivo ev_). Si cierras una terminal, la línea pasa a rojo («Terminal cerrada hace X min», «Sin latido hace X min»); si la madre deja de dar señal, todo el canal en rojo («Madre sin datos hace X min»).
- Umbral configurable (por defecto 4 min) y opción «Silenciar» para fines de semana. Si un archivo no trae latido (copiador antiguo) se usa la lógica anterior.

## v0.39.0
- **Fondeos → ★ Plan de cuentas → «3 · Mis cuentas»**. Una tarjeta por cuenta del plan con los datos reales de los CSV (Demo Real MT4/MT5 y Cuentas VPS): desplegable «Cuenta real» (se adivina por el nombre y puedes corregirlo), balance, equity, resultado, barras de **DD total** y **DD diario** frente al límite de la empresa (pista con zonas verde → amarillo → naranja → rojo y marcador blanco; el color de la barra es el de la zona en que está), progreso al objetivo y días operados en exámenes, última operación, cobrado / coste y aviso con el margen que queda. Las cuentas en alerta salen primero y el resumen cuenta alertas, DD más cargado y neto.
- Fondeadas: barra de **beneficio hacia el objetivo de retiro** (configurable por cuenta, 2 % por defecto): verde hasta el objetivo y azul si lo supera (✔ retirable).
- DD total estático desde el tamaño de la cuenta; DD diario estimado con el balance de principio de día (operaciones cerradas hoy): puede diferir un poco de lo que cuenta la empresa.

## v0.38.0
- **Fondeos → ★ Plan de cuentas → «2 · Reparto de EAs»**. Matriz EA × cuenta (por plataforma MT4/MT5): casillas para marcar qué EAs operan en cada cuenta, coherencia demo/backtest de cada EA (color), en cuántas cuentas está, 📚 🖥, nº de EAs por cuenta y P(pasar) / riesgo de quemar (backtest y ajustada por demo) recalculados al momento.
- Dos formas de trabajar: usar un portafolio ya guardado, o tocar casillas: la cuenta pasa a **🧪 prueba** sin modificar el portafolio guardado; «💾 guardar» lo convierte en portafolio nuevo y lo asigna; «↺ deshacer» vuelve al guardado.
- Correlación entre cuentas (P&L diario del backtest, sin escalar) y avisos (EA en 4 o más cuentas; FundedNext no admite el mismo EA repetido).

## v0.37.0
- **Fondeos → ★ Plan de cuentas (parte 1: Plan por empresa)**. Nuevo selector arriba de Fondeos: 🧪 Simulador / ★ Plan de cuentas. Cada empresa (FTMO, FundedNext, Wall Street Funded, The Trading Pit, Orion Funded, Atmos Funded, Upcomers) tiene **varias cuentas** con «+ Examen» / «+ Fondeada»: nombre editable siempre, fase, programa, tamaño, coste, portafolio asignado (guardados, ⭐ Favoritos o 🔎 Elegir EAs de MT4/MT5) y estado. Las fondeadas llevan además reparto, fecha del 1.er pago y cobrado. FTMO viene con FTMO 295, FTMO 883 y un examen de ejemplo (editables).
- **P(pasar)** (exámenes) y **riesgo de quemar** (fondeadas) salen solos del simulador de Fondeos con las reglas de esa empresa, en dos cifras: con el **backtest** y **ajustada por demo** (corregida por la coincidencia y el rendimiento demo/backtest de cada EA; sin demo no se ajusta).
- **Avisos de reglas**: plataforma no admitida, EAs que aguantan fin de semana en FTMO fondeada Standard, aviso de noticias en fondeada (propone cierre forzado el viernes), peor día / caída máxima del histórico por encima del DD de la empresa, EAs sin backtest, Atmos pide aprobación de EAs.
- Las cuentas de FTMO (examen y fondeada) tienen modalidad **Standard / Swing** (Swing no avisa de fin de semana ni noticias en fondeada).
- Cada cuenta se despliega («▸ EAs»): EAs del portafolio con 📚 🖥 y casilla «aguanta fin de semana»; cada empresa tiene «▸ Reglas» con las cifras de la simulación y TODAS las reglas en texto editable (con «↺ Reglas de fábrica»). Se guarda en `plan_fondeos.json` (carpeta de la Librería MT4).
- Las reglas vienen de webs de terceros (jun–nov 2026): verifícalas en la web oficial antes de comprar. Faltan en las fuentes: precios y copy trading de FTMO, fin de semana/noticias de The Trading Pit, y varias fuentes se contradicen (marcado en cada regla).

## v0.36.1
- **Copiador**: si el receptor no pudo leer el cierre real de una copia, la fila sale «⚠ Sin datos» (antes salía $0 y un coste falso) y no cuenta en el coste de copiar.
- **Copiador**: si la madre ya cerró y la copia sigue abierta, la fila sale «⚠ Abierta · madre cerrada» y el Resumen lo cuenta.
- Va junto con el receptor v1.12 (paquete fgx-copier-paso3h).

## v0.36.0
- **Rachas MT4/MT5**: cada EA muestra su **coincidencia con el backtest** (el mismo % de SQX vs Demo) con círculo y color (≥70 % verde, 50–70 % ámbar, <50 % rojo), también como columna en el Ranking y como criterio de orden. Los botones 📚 y 🖥 siguen en cada EA.
- **Fondeos**: nuevo modo **🔎 Elegir EAs**: lista de todos los EAs con buscador, casillas, «Marcar visibles / Quitar todos», botones 📚/🖥 y riesgo ($) por EA elegido. La selección se recuerda por plataforma.

## v0.35.1
- **Darwinex**: la tabla «Mes a mes» ahora tiene la columna **Total año** (meses encadenados); el año en curso se marca «en curso».

## v0.35.0
- **Cuentas VPS con subpestañas**: Todas · Madres · Fondeadas · Examen · Capital propio · Darwins · Sin clasificar (solo si hay) · ⭐ Mi vista. Las tarjetas, el lateral y los totales se recalculan con las cuentas del grupo.
- Cada ficha tiene un desplegable: "Auto" (clasifica por palabra clave del nombre: madre, fondead, examen, propio) o un grupo fijado a mano (lo manual manda siempre).
- ⚙ edita las palabras clave. ⭐ Mi vista: eliges con casillas qué cuentas ver juntas.
- Se guarda en un único archivo pequeño `grupos_vps.json` dentro de la carpeta Cuentas VPS (no toca los CSV; si lo borras, solo reclasificas).

## v0.34.2 · Copiador: coste de copiar con la madre al mismo riesgo

La pestaña «Coste de copiar» escalaba el P&L de la madre por la razón de **lotes**. Como cada broker tiene otro valor por punto (p. ej. US100 en Darwinex vs FTMO) y el copiador dimensiona por **riesgo en dólares**, el P&L de la madre salía inflado (×10 en un caso real). Ahora se escala por la razón de **riesgos** (riesgo copia / riesgo madre); si falta ese dato, por lotes como antes. Los textos dicen «al mismo riesgo».

## v0.34.1 · Copiador: avisos más limpios

- Los avisos **ya vistos** con más de 1 día se ocultan de la lista; un botón «Mostrar N vistos antiguos» los recupera. Los avisos sin ver se muestran siempre.
- El estado de un receptor ya **no se queda amarillo** por un «Sin latido» antiguo cuando ya se reconectó, ni por avisos que ya marcaste como vistos.

## v0.34.0 · Cuentas fondeadas sin operar + Registro de magics

**Cuentas fondeadas:** toda cuenta (Demo Real MT4/MT5 o Cuentas VPS) cuyo nombre lleva «fondeada» se vigila. 🟠 aviso a los 20 días sin operar y 🔴 a los 25 (se cambia en ⚙ Configuración, junto con «cuentas a no vigilar»). Se ve en una ficha nueva del Inicio («Cuentas fondeadas»), en la tarjeta y la lista de cuentas y con un cartel dentro de la cuenta. Los días cuentan desde la última operación abierta o cerrada.

**Registro de magics** (pestaña nueva dentro de cada cuenta de Demo Real MT4 y MT5, y botón «🔖 Registro de magics» en el Resumen general): una fila por EA y cuenta con su magic, activo y TF, fechas de la primera y la última operación, nº de operaciones y estado (Activo · Inactivo · Cambió de magic · Choque). Si un EA cambia de magic se guarda el anterior con sus fechas. Dos EAs con el mismo magic en una cuenta salen como «Choque». Se guarda en `registro_magics.json` dentro de la carpeta de la Librería de la plataforma (Drive), nunca borra nada y deja una copia `.bak`. Botón «⬇ Exportar CSV».

## v0.33.7 · Copiador: separado por canal

Cada madre se dibuja con sus propios receptores (un bloque por canal) en vez de mezclar todas las madres con todos los receptores. Nuevo selector **Canal** arriba (Todos / Canal 1 · nombre / Canal 2 · nombre) que filtra Resumen, Coste, Calidad, Seguimiento y Avisos.

## v0.33.6 · Darwinex: escalar todos los riesgos

Campo **«Escalar todos los riesgos ×»** (con atajos ×0,5 · ×0,63 · ×0,8 · ×1,25 y «↺ Restaurar»): multiplica el riesgo de todos los EAs por el mismo número sin tocar el reparto entre ellos, y las tarjetas de VaR se recalculan al momento.

## v0.33.5 · Darwinex: riesgo en la escala de SQX

Con «lotes de los datos (como SQX)», la columna «Riesgo/op.» se muestra en la escala de SQX: ×1 = tus 200 $ por EA (campo «riesgo SQX por EA», editable). Así un portafolio cargado sale a 200 $ y el resultado del optimizador se lee como sube o baja cada EA sobre esos 200 $. Al guardar se usa la convención de la app (pérdida media por operación), que se comporta igual en el resto de pestañas.

## v0.33.4 · Darwinex: «Sin riesgo guardado, usar…»

Para los EAs de un portafolio sin riesgo guardado puedes elegir: **lotes de los datos (como salen de SQX)**, que es lo que opera la cuenta y el valor por defecto, o el **riesgo por defecto de la app**. Igualar todos los EAs al mismo riesgo cambia el peso relativo entre ellos y, con él, la curva.

## v0.33.3 · Darwinex: riesgos como en el resto de pestañas

Un portafolio sin riesgos guardados usa ahora el **riesgo por defecto de la app** en cada EA (como Comparativa, Fondeos y Monte Carlo), en vez del lote crudo de los datos. «Evaluar selección», «Cargar en la tabla», «Comparar con» y el resultado del optimizador parten de ese riesgo medio por EA, así que el VaR y los riesgos por operación son comparables con tu portafolio actual.

## v0.33.2 · Darwinex: VaR en números

- Tarjetas de **VaR de la estrategia hoy**, **medio** y **máximo de 6 meses** y **objetivo del motor hoy**, con el valor de «antes» y el cociente. Aviso si el nuevo portafolio cambia el VaR más de un 30 %.
- **Tamaño de cuenta** configurable (el VaR en % depende de él).
- El VaR en el tiempo pasa a su propia caja, más grande y con ejes.

## v0.33.1 · Darwinex: botón «SQX + Demo Real»

Tercer origen de datos en la pestaña Darwinex, igual que en Fondeos: simula con el backtest de SQX, solo con los EAs que tienen demo real y una coincidencia SQX vs Demo mínima (deslizador 30–95 %, compartido con Fondeos).

## v0.33.0 · Pestaña 🎯 Darwinex

Optimizador de portafolio para una cuenta Darwinex (varios EAs = un solo DARWIN), con selector MT4 | MT5.

- **Simula el motor de riesgo de Darwinex** (aproximación): VaR a 1 mes con los últimos 45 días, objetivo entre 3,25 % y 6,5 % según el máximo de 6 meses. Importa el reparto entre EAs, no el riesgo total.
- **3 objetivos:** Máx Ret/DD · Riesgo igualado · Estabilidad rating (meses regulares, VaR estable).
- **Restricciones:** peso mín./máx. por EA, nº de EAs, mín. operaciones. Candidatos: tus favoritos por defecto, o los que elijas.
- **Resultado:** Ret/DD, puntuación estimada (proxy), estabilidad del VaR, peor mes, meses positivos, curva bruta vs. tipo DARWIN, VaR objetivo en el tiempo y tabla mes a mes (⚠ meses de −3 % o peor).
- **Reparto editable:** cambia el riesgo por operación de cada EA (p. ej. 300/100/600) y se recalcula al momento. «Comparar con»: lote base ×1 o un portafolio guardado («📥 Cargar en la tabla»).
- **💾 Guardar como portafolio** (en Portafolios de la plataforma elegida).
- Aproximación: Darwinex no publica la fórmula exacta; sirve para comparar portafolios entre sí. Optimizar y medir con los mismos datos favorece el sobreajuste.

## v0.32.0 · Sonidos, «Guardar como nuevo» y arreglo del botón 📚

- **🔊 Sonidos** sintetizados (sin archivos), sutiles: guardar, copia/nuevo, cálculo terminado, éxito, error y borrar. Botón 🔊 en la cabecera con volumen, silencio y prueba de cada sonido. Se guarda por ordenador.
- **📑 Guardar como nuevo** en Portafolios (solo si el portafolio ya está guardado): pide un nombre y crea otro guardado sin tocar el original.
- **Arreglo:** en la ficha de un EA de Demo Real, el botón 📚 ahora te lleva a la Librería (antes solo funcionaba en Favoritos).

## v0.31.1 · Portafolios: nombres largos legibles

El nombre de cada portafolio en «Guardados en Drive» ocupa todo el ancho disponible (ya no se corta) y «· en el espacio de trabajo» pasa a la línea de abajo. También se ve el nombre completo al pasar el ratón.

## v0.31.0 · Block de notas

Pestaña **📝 Notas** (antes de Monte Carlo): lista con buscador y etiquetas, editor con título y texto, 📌 fijar, 🗑 borrar (con confirmación) y **enlaces opcionales** a EAs (abre su ficha en la Librería) y portafolios. Se guarda **solo** al escribir en `notas.json`, dentro de la carpeta de la Librería (Drive), una sola lista para MT4 y MT5; si dos ordenadores escriben, se mezclan por nota (gana la más reciente). **Botón flotante 📝** en cualquier pestaña para apuntar una nota rápida (queda con la etiqueta «Rápida»).

## v0.30.2 · Fondeos: botón «Guardar como copia» en el simulador

En «Riesgo por trade por estrategia» (simulador), debajo de la lista, hay un nombre editable y el botón «💾 Guardar como copia»: guarda un portafolio nuevo en Portafolios con los riesgos que tengas puestos. El original no se toca. Sirve también en Favoritos y Todos con datos.

## v0.30.1 · Fondeos «Todos mis guardados»: riesgo de cada EA dentro de la tabla

Cada portafolio tiene una flecha ▸/▾ que despliega el riesgo de cada EA (guardado → nuevo), con slider y casilla para cambiarlo a mano; Aprobar / Quemar / meses medios se recalculan al momento. ⚡ Optimizar sobre un solo portafolio lo abre solo. «↺ Volver a optimizado» deshace tus cambios y «💾 Guardar copia con estos riesgos» guarda exactamente lo que ves («· riesgo propio»). «✏ Editar riesgos» pasa a llamarse «✏ Simulador» (abre el simulador completo).

## v0.30.0 · Fondeos: «Todos mis guardados» con optimizador de riesgo

Nueva opción en «¿Qué estrategias simular?»: pasa **todos los portafolios guardados** (de la plataforma elegida) por el desafío, con las mismas reglas, fases, modo realista y datos del simulador. Tabla ordenable (✔ Aprobar, 🔥 Quemar, meses medios, desafíos). Cada portafolio tiene un **multiplicador de riesgo** editable que escala el riesgo de todos sus EAs; **⚡ Optimizar** busca el multiplicador (×0,3 a ×4) con más % de aprobar sin pasar del tope de quemar que elijas (40 % por defecto; ⚠ si ninguno lo cumple); **✏ Editar riesgos** abre el portafolio en el simulador para ajustar EA por EA; **💾 Guardar copia** guarda un portafolio nuevo con el riesgo multiplicado (el original no se toca). Los resultados se borran solos si cambias las reglas o los datos.

## v0.29.0 · Fondeos: nuevo modo «SQX + Demo»

Tercer botón junto a «Demo real» y «Backtest SQX»: simula con el **backtest de SQX** (todos sus años) pero solo con los EAs que tienen **demo real** y una **coincidencia SQX vs Demo** igual o mayor que el mínimo (slider, 60 % por defecto, de las cuentas de demo elegidas). Aviso en pantalla de cuántos EAs cumplen. Vale para el simulador (Portafolios / Favoritos / Todos con datos) y para el generador «Elegir EAs para pasar el examen», donde el filtro de coincidencia queda siempre activo. Los portafolios guardados desde aquí quedan con fuente «backtest».

## v0.28.0 · Portafolios plegable y botón 📚 en Demo Real y Favoritos

- **Portafolios (manual):** «Estrategias disponibles» tiene flecha ▾/▸ para plegar la lista (con el nº de EAs). Empieza plegada y recuerda cómo la dejes; así «Guardados en Drive» queda a la vista.
- **Demo Real → Resumen de cuenta:** botón 📚 en cada EA del Ranking, de la tabla de EAs y del Rendimiento mensual, que abre su ficha en la Librería (apagado si el EA no está).
- **Favoritos:** botón 📚 Librería en cada tarjeta de EA y en la cabecera de su ficha.

## v0.27.1 · Ranking y resaltado en la gráfica de la Comparativa

- La leyenda es ahora un **ranking** de los portafolios comparados (🥇🥈🥉), ordenado por Score por defecto; pulsa Score, Ret/DD, Net o Max DD para reordenar. «Combinado» va al final sin puesto. Los colores no cambian.
- Al pasar el ratón por la gráfica se resalta **entera** la línea más cercana (más gruesa, con halo, el resto atenuado) y su fila se ilumina en la lista y se pone a la vista. También al revés: pasar por una fila resalta su línea.

## v0.27.0 · Comparativa y Track record con gráfica tipo QuantAnalyzer 4

- Lista de portafolios: botones **Seleccionar todo** / **Deseleccionar todo** y contador «Seleccionados N / 30».
- Límite de comparación subido de 10 a **30** portafolios (colores y letras generados automáticamente).
- Gráfica nueva (`qchart.js`) en la Comparativa y en el Track record: pestañas Equity · Drawdown · P&L mensual · Distribución diaria; escala $ / % / Log; zoom 1M·3M·6M·1A·Todo, navegador inferior arrastrable y selección arrastrando (doble clic = quitar zoom); cursor con tooltip de todas las series; panel de drawdown; tabla de leyenda con casillas (mostrar/ocultar), foco y Net/DD/Ret-DD; marca de inicio del seguimiento, punto «Peor DD» y botón ⬇ PNG.

## v0.26.0 · Nuevas pestañas «Rachas MT4» y «Rachas MT5»

Racha actual de cada EA en Demo real frente a su peor racha del backtest de SQX (trades seguidos en negativo y meses seguidos en negativo), por cuenta. Solo cuentas de Demo real (no VPS); cada plataforma usa su Librería y su carpeta. Tres vistas: Tarjetas, Ranking y Por cuenta. Orden por probabilidad (mayor primero, se puede invertir), racha actual o pérdida de la racha; filtro «Solo en racha» y buscador. Semáforo: Normal (<50 %), ⚠ (50–85 %) y 🔥 ¡Toca! (≥85 %); contador rojo en la pestaña con los EAs en «¡Toca!». Botones 📚 y 🖥 en cada EA y luces del Árbol.

## v0.25.4 · Copiador con el mismo láser que el Árbol (trazo corto que recorre el borde, más luz al acercar el ratón) y pestañas arrastrables

La pestaña Copiador usa las luces del Árbol (la madre con borde RGB y resplandor, los receptores con borde tenue que se anima al pasar el ratón y se tiñe de rojo si no dan latido; respeta el botón de luces). La barra de pestañas de arriba se puede arrastrar con el ratón, con un poco de inercia; las flechas y la rueda siguen igual.

## v0.25.0 · Nueva pestaña «Copiador»

Seguimiento del copiador MT4 → MT5 leyendo la carpeta «FGX Copier» de Drive (solo lectura; se elige en ⚙ Configuración → Copiador). Cinco subpestañas: Resumen (esquema madre → receptores con estado), Coste de copiar (slippage, retraso y P&L frente a la madre al mismo lote, equity por receptor), Calidad (retrasos, EAs con más retraso, cortes de la madre por día), Seguimiento (operación a operación con detalle madre/copia, filtros por estado) y Avisos (con «Visto»). Cada EA lleva los botones 📚 y 🖥. Para el coste hace falta el CSV de la cuenta madre en la carpeta de Cuentas VPS.

## v0.24.9 · Demo real y Cuentas VPS: botones 📚 Librería y 🖥 Demo real por EA

En Operaciones (hoy, mes, 7/30 días y día a día en VPS), cada EA tiene dos botones: 📚 abre su ficha en la Librería (apagado si no está) y 🖥 abre el EA en esa cuenta de Demo real. En «Trades del periodo» y «Ranking EAs» son solo iconos.

## v0.24.8 · Fondeos: «Riesgo por trade por estrategia» plegable
- La tarjeta es plegable: abierta en modo Portafolios, cerrada en Favoritos y Todos con datos (con el nº de EAs en el título). Al abrirla, la lista tiene altura máxima con scroll interno, así la pantalla ya no se alarga.

## v0.24.7 · Seguimiento: MAX DD con el año
- La celda MAX DD ahora lleva el importe y el año en que se dio el peor drawdown, p. ej. `915 (2026)`.
- Avg.Trade Mes = operaciones por mes y Ratio (RR) = ganancia media / pérdida media (sin cambios).

## v0.24.6 · Seguimiento: Avg.Trade Mes = operaciones por mes
- Corregido: la celda Avg.Trade Mes llevaba el beneficio $/mes; ahora lleva las operaciones por mes (trades / meses del periodo, 2 decimales).

## v0.24.5 · Portafolios robustos y Construcción automática: que los EAs vayan bien en demo
- Nueva casilla **«Exigir demo suficiente»** (marcada por defecto): los EAs recién sacados, sin operaciones/meses suficientes en demo, quedan fuera. Desmarcada entran con ⚠ y los filtros solo se aplican a los que sí tienen demo.
- **Solo EAs que ahora van bien en demo** (ganan y profit factor mínimo, por defecto 1,1).
- **Que el demo se parezca al backtest** (coincidencia SQX vs Demo mínima, por defecto 60%).
- **Comprobar cada portafolio resultante en demo**: columna/línea «En demo» (neto, DD y, en Robustos, % de pruebas Monte Carlo que pasaría) y opción de ocultar los que no pasen.

## v0.24.4 · Fondeos automático: que los EAs vayan bien en demo
- Nuevo bloque **«Que los EAs vayan bien en demo»** en «Elegir EAs para pasar el examen», con tres filtros (todos se pueden apagar y ajustar):
  1. **Solo EAs que ahora van bien en demo**: ganancia positiva, profit factor mínimo (1,1) y un mínimo de operaciones de demo (20). Se aplica antes de buscar.
  2. **Que el demo se parezca al backtest**: coincidencia mínima de SQX vs Demo (60 %). Se aplica antes de buscar.
  3. **Comprobar cada resultado en demo**: nueva columna **En demo** (ganancia, DD y % de desafíos que habría aprobado con las operaciones de Demo real). Si pierde dinero o su DD en demo supera el límite del examen, no pasa; con **Ocultar las que fallan en demo** ni se muestra.
- Los resultados indican cuántos EAs han quedado fuera por cada filtro y cuántas combinaciones se han ocultado.

## v0.24.3 · Fondeos: selector Portafolios · Favoritos · Todos con datos
- Arriba del simulador de Fondeos, un selector de tres botones: **💼 Portafolios** (el portafolio que elijas en el desplegable), **⭐ Favoritos** (todos tus favoritos con datos; debajo sigue el panel para quitar o poner grupos) y **Todos con datos**. Sustituye al antiguo «Candidatos: Todos con datos / Solo favoritos».
- El desplegable **Cuentas de demo** (una, varias o todas) queda siempre visible con «Demo real»; solo lista cuentas de Demo Real, no las de VPS. Vale para los tres botones.
- «Elegir EAs para pasar el examen» (automático) usa solo los favoritos con **Favoritos**; con Portafolios o Todos con datos busca entre todas las estrategias con datos.
- Arreglo: el filtro de favoritos del automático comparaba números con punto y con guion bajo y no encontraba ninguno.
- Recuerda el botón elegido al recargar.

## v0.24.2 · SQX vs Demo: selector de orden
- Nuevo selector **Ordenar por** en la tabla de SQX vs Demo (MT4 y MT5): Coincidencia mayor → menor (por defecto, los de más % arriba), Coincidencia menor → mayor, y Resultado vs backtest peor → mejor / mejor → peor (el orden de antes). Recuerda tu elección en cada plataforma.

## v0.24.1 · Botón «Ir a la fila» de Seguimiento
- Al apuntarse un EA en Seguimiento, el aviso lleva el botón **Ir a la fila →**: abre la pestaña Seguimiento en su grupo y hoja, resalta la fila y deja el cursor en la primera celda para seguir rellenando.
- En la ficha del EA, el botón pasa a **📋 Ver en Seguimiento** cuando ya está apuntado en la hoja de su carpeta, y te lleva a su fila.

## v0.24.0 · Seguimiento automático + botón de descargar el CSV
- **⬇ CSV** en la ficha de cada EA: descarga el CSV del snapshot que estás viendo (copia exacta del archivo de la Librería).
- **Apuntar en Seguimiento** al guardar un EA nuevo (y con el botón **📋 Seguimiento** de la ficha): crea la fila con Nombre, Avg.Trade Mes, Ret/DD Original, SQN, Ratio (RR), MAX DD y E.Chart (max DD duración y estancamiento), todo calculado del CSV. Las celdas automáticas van en azul; Parameters, indicadores, WF, Fecha future, Ret/DD Opti. y Comentarios los sigues escribiendo tú.
- **Carpeta → hoja:** la primera vez que guardas en una carpeta de la Librería, la app pregunta en qué grupo y hoja apuntar (propone el nombre) y lo recuerda en `seguimiento_mapa.json` (dentro de la carpeta de Seguimiento). Después cae sola.
- **Nunca pisa ni borra nada:** si el número de EA ya existe en Seguimiento pregunta «mismo EA» (solo actualiza las celdas automáticas) u «otro EA con el mismo número» (fila nueva). Antes de tocar guarda una copia en `copias/` (`seguimiento_antes_auto_<fecha>.json`).
- Fórmulas: Avg.Trade Mes = operaciones por mes (nº de trades / meses del periodo; SQX puede dar algo distinto porque usa todo el rango de datos); Ret/DD = profit / max DD; SQN = √n·media/desviación; Ratio = ganancia media / pérdida media.

## Dos carpetas, cada una con su papel
- **Tus CSV de SQX** (por ejemplo `CSV SQX HISTORICOS`): la carpeta que también lee tu **app móvil**.
  Contiene **un archivo por estrategia, sin fecha**: `3.6.503.csv` (o `3_6_503.csv`), siempre el más reciente.
  La app lee de aquí y **solo escribe ese archivo** cuando subes un CSV desde FGX. **Nunca renombra ni mueve**
  nada, y no deja capturas, subcarpetas ni otros archivos.
- **Librería FGX** (por defecto `FGX LIBRERIA`, al lado de la anterior, en tu Drive): aquí la app **copia** y organiza.

      FGX LIBRERIA/
        ORO/H1/LARGOS/BL1/
          3_6_503__2026-06-26.csv
          3_6_503__2026-06-26_overview.png
          3_6_503__2026-06-26_equity.png
        Sin clasificar/       (copias de CSV que aún no tienen activo/timeframe/BL)
        library.json          (nombres personalizados; no lo borres)

## Cómo actualizar (en cada PC)
1. Cierra la app (la ventana negra).
2. Descomprime este zip **encima de tu carpeta actual** y acepta reemplazar.
   El zip NO contiene `config.json` ni la carpeta `data`: tu configuración y tus datos no se tocan.
3. Abre `iniciar.bat`.
4. **Si las versiones anteriores organizaron archivos dentro de tu carpeta de SQX**, verás un aviso rojo en la Librería:
   **Restaurar la carpeta**. Pulsa, revisa lo que va a hacer y confirma.
   Mueve lo organizado a la Librería FGX y devuelve a tu carpeta de SQX **un CSV suelto por estrategia con su nombre
   original**. No borra nada y deja un registro (`restauracion-AAAA-MM-DD.txt`) en la Librería.
   Si la app no abriera, `restaurar.bat` hace lo mismo desde la ventana negra.
5. **Actualiza los dos PCs antes de usarlos.** Una versión antigua abierta en el otro PC volvería a organizar archivos
   dentro de la carpeta de SQX.

## Qué hace la app con cada cosa
- **Estrategias sueltas de tu carpeta de SQX**: aparecen en la Librería marcadas como "solo en tu carpeta de SQX".
  Al pulsar **✎ Editar** o añadir una captura, la app hace una **copia** en la Librería y trabaja con esa copia.
- **Datos más recientes**: si el CSV de tu carpeta de SQX tiene fechas posteriores a lo guardado en la Librería,
  la ficha te lo avisa y puedes **Añadir como snapshot**.
- **+ Nueva estrategia / + Añadir snapshot**: subes el CSV (y las dos capturas) **una sola vez** en FGX.
  Se guarda en la Librería (con histórico y capturas) y, si está activado en ⚙ Configuración, FGX deja también
  `2.51.576.csv` en tu carpeta de SQX para la app móvil:
  si ya existía ese archivo (con puntos o con guion bajo) se actualiza **el mismo**, con su nombre;
  si no, se crea con puntos; y **nunca se sobrescribe uno con datos más recientes**. El CSV anterior se conserva
  en el histórico de la Librería.
- **Capturas**: haz clic en la zona punteada y pulsa **Ctrl+V** (tras Win+Shift+S), o arrastra una imagen.
- **Importar de la app anterior**: aviso en la Librería; copia estrategias y capturas a la Librería FGX.

## La app móvil
Solo necesita leer los `<id>.csv` de `CSV SQX HISTORICOS` (extrae el ID del nombre). Las capturas y el histórico
son solo de FGX y viven en `FGX LIBRERIA`.

## Armar el árbol (ORO › H1 › LARGOS › BL…)
- Al subir una estrategia nueva ya eliges activo, timeframe, dirección y BL.
- Para ordenar varias de golpe: marca las casillas del árbol (o **seleccionar todas** en 📥 Sin clasificar),
  pulsa **Clasificar…** y elige activo, timeframe, dirección y BL. Con dirección **"Según el CSV de cada una"**
  cada estrategia va a LARGOS, CORTOS o LARGOS+CORTOS según sus operaciones. Se crean las carpetas que falten.

## Empezar de cero
Vacía (sin borrar las carpetas en sí) `CSV SQX HISTORICOS` y `FGX LIBRERIA` y vuelve a cargar con **+ Nueva estrategia**.
Conserva tus copias de seguridad hasta terminar: las capturas no se pueden regenerar desde los CSV.

## Con dos ordenadores
Las dos carpetas están en Drive, así que ambos PCs ven lo mismo. En cada PC se pone la ruta de la carpeta de SQX en
⚙ Configuración (la de la Librería FGX se calcula sola). Haz la restauración y la importación en **un solo** PC.


## v0.3.3 — Librería MT4 y Librería MT5
- La pestaña "Librería" ahora es **Librería MT4** (sus carpetas y datos no cambian).
- Nueva pestaña **Librería MT5**, con carpetas propias: `CSV SQX HISTORICOS MT5` y `FGX LIBRERIA MT5`.
- MT4 y MT5 nunca se mezclan: la app no deja usar la misma carpeta (ni una dentro de otra) en las dos.
- Restaurar e importar la app anterior solo existen para MT4.
- Nuevo fondo: negro con destellos azules.
- Al actualizar: NO borres `config.json` ni la carpeta `data`; copia encima los archivos nuevos.

## v0.3.4
- Nueva pestaña gris **Demo Real MT5** (sin configurar, solo el hueco). "Demo Real MT4" sigue como estaba.

## v0.4.0 — Demo Real MT4
- La pestaña **Demo Real MT4** lee (solo lectura) los `EA_Trades_*.csv` de tus cuentas, de la carpeta que pongas en ⚙ Configuración (por ejemplo `Csv demo pc`).
- Resumen general, ficha de cada cuenta (métricas, equity, P&L mensual, ranking de EAs, mensual por EA) y pestaña Operaciones con filtro de fechas.
- Cada EA se identifica por su número de estrategia (`WF_3_6_503` → 3.6.503). Si MT4 corta el comentario (`WF_1_27_5`), se completa con tus CSV de SQX si solo hay una opción.
- Nunca escribe, renombra ni mueve nada de esa carpeta. Los archivos `magic_*.csv` se ignoran.
- Demo Real MT5 sigue como pestaña gris.

## v0.4.1
- En Inicio, la casilla Demo Real MT4 muestra el profit total de todas sus cuentas (la de MT5 lo hará igual cuando se configure).

## v0.4.2
- Mensual por EA (Demo Real): la columna de cada año lleva una franja azul de arriba abajo y la de Total una franja dorada.

## v0.5.0 — Demo Real MT5 + SQX vs Demo (MT4 y MT5)
- **Demo Real MT5**: igual que Demo Real MT4, con su propia carpeta (⚙ Configuración → DEMO REAL MT5). Tiene que ser distinta de la de MT4. Solo lectura.
- **SQX vs Demo MT4 / MT5**: compara cada estrategia de la Librería con su demo real (se emparejan por número de estrategia): resultados en R, banda Monte Carlo (1.500 simulaciones), percentil, coincidencia (media de 7 métricas) y veredicto. Mínimo 5 trades en el demo para comparar. Con varias cuentas hay un selector.
- Inicio: casillas con el profit total de cada Demo Real y la coincidencia media de cada comparativa.
- Todo es solo lectura sobre tus carpetas de Drive.

## v0.6.0
- Barra lateral izquierda ajustable (Librería MT4/MT5 y Demo Real MT4/MT5): arrastra el borde; doble clic = ancho original. Se recuerda el ancho.
- Pestañas con flechas ‹ › y rueda del ratón; la pestaña activa siempre queda a la vista.
- Pestañas con luz azul premium al pasar el ratón y en la seleccionada.
- SQX vs Demo: columnas Activo y Dirección (y en el detalle de cada estrategia).
- Inicio: halo azul que respira y reflejo suave sobre el logo.

## v0.6.1
- SQX vs Demo: columna TF (timeframe) junto al activo y la dirección.


## v0.7.0 — Portafolios (manuales)
- Nueva pestaña **Portafolios** (MT4 y MT5 separados, cada portafolio pertenece a una plataforma).
- Datos a elegir: **Demo real** (todas las cuentas o una) o **Backtest SQX**; tamaño de cuenta editable.
- Arrastra estrategias (o «+») a portafolios con nombre; Net / Max DD / Ret/DD / trades en vivo; «Ver métricas» con equity y tabla mensual.
- Se guardan en Drive: `portafolios.json` dentro de la carpeta de la Librería de cada plataforma (los ven los dos PCs). No toca las estrategias.


## v0.8.0 — Constructor automático de portafolios
- En Portafolios, pestaña **⚙ Constructor automático** (usa los datos que elijas arriba: Demo real o Backtest SQX, y la cuenta).
- Ajustes: Max DD (% del tamaño de cuenta), máx. estrategias (20 = ilimitado) y **riesgo por trade** (por defecto $200 para todas, y por estrategia si quieres, p. ej. una a $500). Cada estrategia se escala para que su pérdida media base valga ese riesgo. Los ajustes se guardan en `portafolios.json`.
- **Descarte automático:** fuera las «Por debajo del backtest» (percentil < 5 en SQX vs Demo) y las que llevan ≥ 1 año en demo con profit negativo. Con menos de 5 trades demo no se descartan.
- Construcción: parte de las 12 mejores por Ret/DD y va añadiendo la que mejor Ret/DD da sin pasar el Max DD. Ranking por Ret/DD, con «Métricas» y «💾 Guardar» (pasa a manuales con sus riesgos).
- En «Ver métricas» de cualquier portafolio puedes fijar el riesgo por trade de cada estrategia (vacío = resultado real).

## v0.8.1 — Guardar y cargar portafolios
- Portafolios manuales: **espacio de trabajo** (donde montas) + lista **💾 Guardados en Drive**.
- Cada portafolio tiene «💾 Guardar» y un estado «✔ guardado / ● sin guardar». Lo que no guardes no se conserva al recargar.
- En Guardados: «📂 Cargar» (lo pasa al espacio de trabajo), «📊» métricas y «🗑» borrar de Drive.
- Quitar un portafolio del espacio de trabajo (🗑 de la tarjeta) no borra el guardado.

## v0.9.0 — Fondeos (simulador de cuenta fondeada)
- Nueva pestaña **Fondeos** (MT4/MT5): elige un portafolio (guardado o del espacio de trabajo), datos Demo real / Backtest SQX, capital, nº de simulaciones Monte Carlo, Fase 1 y Fase 2 opcional (objetivo %, DD diario %, DD total %) y el riesgo por trade de cada estrategia.
- Reglas: cada mes empieza una cuenta nueva. Pasa al llegar al objetivo; si hay Fase 2 empieza otra cuenta con las siguientes operaciones del mismo mes. Se quema si pierde más del DD diario (desde el balance a primera hora del día) o del DD total (desde el capital). Si acaba el mes sin ninguna de las dos: «no completada». Solo operaciones cerradas.
- Resultados: intentos, pasadas, quemadas, no completadas, beneficio histórico, % rentable MC, net MC medio, pasadas/quemadas MC por simulación, días medios para pasar (histórico y MC), equity, distribución del net MC y detalle mes a mes.
- Monte Carlo: remuestrea días completos de operativa (mediana de días por mes, hasta 36 meses por simulación), semilla fija.

## v0.9.1 — Avisos en Portafolios manuales
- En la lista de estrategias y en los portafolios, aviso rojo «⚠ Por debajo del backtest» (percentil < 5 en SQX vs Demo) o «⚠ Más de 1 año en demo con pérdidas». Es solo una anotación: se pueden añadir igualmente. Mismo criterio que el descarte del constructor automático.

## v0.9.2 — Fondeos: tiempo medio para pasar
- Nuevo ajuste **Plazo máximo por prueba** (1–12 meses, por defecto 3): cada mes empieza una prueba nueva y, si no pasa ni se quema, sigue operando hasta ese plazo. «No completada» = se acabó el plazo (o los datos).
- Tarjetas **Meses medios para pasar** (histórico y Monte Carlo) con el desglose Fase 1 + Fase 2, y columna **Días** en el detalle mes a mes.
- Con plazo 1 el comportamiento es el de la v0.9.0.

## v0.9.3 — Fondeos: Max DD histórico y peor día
- Dos tarjetas nuevas: **Max DD histórico** y **Peor día** del portafolio (con el riesgo elegido), con su % sobre el capital frente a los límites de la Fase 1. Explican por qué puede haber 0 quemadas: si el Max DD histórico es menor que el límite, ninguna prueba puede quemarse con esos datos.

## v0.9.4 — Renombrar portafolios guardados
- En «Guardados en Drive» el nombre es editable directamente (escribe y pulsa Tab o Enter); se guarda al momento en Drive y se actualiza también en el espacio de trabajo.

## v0.10.0 — Correlación entre estrategias
- **Correlación** = correlación del P&L diario (días laborables, sobre el periodo común de cada pareja). Verde < 30%, ámbar 30–60%, rojo > 60%.
- Portafolios manuales: cada tarjeta muestra «Correl. media / máx»; en «Métricas» hay la matriz completa de parejas.
- Constructor automático: nuevo ajuste **Correlación máxima entre estrategias** (por defecto 70%, 100% = sin límite): no junta dos EAs que superen ese límite. Cada portafolio resultante muestra su correlación media y máxima.
- Fondeos: tarjetas «Correlación media / máxima» y matriz de correlaciones del portafolio simulado.

## v0.10.1 · Demo Real con diseño FGX Premium
Rediseño solo visual de las pestañas Demo Real MT4/MT5: tarjetas de cristal con brillo, tarjeta héroe para el Net P&L, tarjetas de cuenta con color propio, avisos compactos en chips, pestañas Rendimiento/Operaciones tipo cápsula, medallas en el ranking. Datos y cálculos no se han tocado.

### v0.23.12
- Elegir entre favoritos: los botones de Dirección / Timeframe / Activo ahora son **filtros combinados** (Largo + H1 = solo los largos H1). El número de cada botón cuenta los EAs que cumplen los otros filtros.

## v0.23.11 · Demo real: dos formatos más de comentario
- Se reconocen también comentarios con el nombre del indicador pegado al número (`WF CCIPERIOD=221_29_453` → EA 1_29_453, 187 operaciones que antes no entraban) y con punto o guion final (`…_3_20_574.`).
- Probado con una copia de la Librería y de la carpeta de Demo real reales: 141 de 154 estrategias tienen demo; las 13 restantes no tienen operaciones en los CSV.

## v0.23.10 · Demo real: EAs con sufijo «_1» en el comentario
- Arreglo: comentarios como `WF_FASTTERHMA _5_17_193_1[sl]` (el `_1` final es el nº de copia del EA en MT4) se leían como el EA «17_193_1» y no se unían a su estrategia (5_17_193). Ahora se reconoce el número real. Afectaba a decenas de EAs (3_1_152, 3_27_262, 3_24_202, 5_17_193, 7_26_275…), que salían «sin operaciones en demo» en Portafolios, Robustos y Librería.
- También se aceptan puntos y guiones como separador del número.

## v0.23.9 · Aviso de demo: qué cuentas lee la app
- El aviso de «EAs sin operaciones de Demo real» ahora lista las **cuentas de demo que lee la app** (nº de operaciones, de EAs y última operación de cada una) y dice si el EA no aparece en ninguna. La lista de operaciones no reconocidas queda plegada.

## v0.23.8 · Métricas Demo real de un portafolio sin ninguna operación
- Antes salía solo el aviso «Este portafolio no tiene operaciones en estos datos». Ahora, con «Demo real», abre una ventana que explica qué EAs no tienen demo y muestra las operaciones de demo que la app no reconoce (el mismo aviso de la v0.23.7).

## v0.23.7 · Aviso «EAs sin operaciones de demo» en las métricas del portafolio
- Si miras las métricas de un portafolio con «Demo real» y algún EA no tiene operaciones, sale un aviso amarillo que dice cuáles, sugiere «posible: …» si hay operaciones sin reconocer con un nombre parecido, y lista las operaciones de demo que la app **no reconoce** (nombre/comentario, magic, símbolo, nº de ops, cuentas y fechas).
- Al leer el número del EA en el comentario de la demo se aceptan también puntos y guiones (`2.17.260`, `2-17-260`), no solo `2_17_260`.

## v0.23.6 · Librería → «Ver en Demo real»
- En la ficha de cada EA de la Librería (MT4 y MT5) hay un botón **🖥 Ver en Demo real →** que abre ese EA en Demo real (en la cuenta con más operaciones), con un resumen «n meses de demo · n ops · n cuentas».
- Si el EA no tiene operaciones de demo identificadas, el botón sale apagado («Sin operaciones en demo») y explica que el comentario de las operaciones debe llevar su número: sirve para detectar EAs que la app no reconoce.

## v0.23.5 · Elegir entre los favoritos
- Con «⭐ Solo favoritos» activo aparece el bloque **🎯 Elegir entre mis favoritos** (Portafolios: Constructor automático y Robustos; Fondeos): botones por **dirección, timeframe y activo** (se detectan solos, con el nº de EAs de cada uno; «Sin dato» si falta), lista de EAs con casilla para cambiar uno suelto, y «Marcar todos / Ninguno / Invertir».
- Los generadores usan solo los marcados; el interruptor muestra «n de N». Se recuerda por plataforma. Avisa si quedan menos de 2.

## v0.23.4 · Interruptor «Candidatos: Todos / ⭐ Solo favoritos»
- En la barra superior de Portafolios (Constructor automático y Robustos largo plazo) y de Fondeos hay un interruptor visible **«Todos con datos» / «⭐ Solo favoritos (n)»**, con el número de favoritos. Es uno por plataforma (MT4/MT5), se recuerda y vale para los tres generadores (la casilla del Constructor automático lo comparte). Sustituye a los desplegables escondidos «Candidatos».

## v0.23.3 · Riesgo automático: «Más agresivo» con SQX + Demo + comparativa
- «⚡ Más agresivo» exige pasar Monte Carlo en **SQX y en Demo real a la vez**, con DD objetivo 12 % por defecto. Usa la media de las dos fuentes (Ret/DD y caída por EA) y compara demo contra backtest con castigos suaves (demo en pérdidas ×0,7; demo cae más que el backtest ×0,85), frente a los del modo prudente (×0,4 / ×0,6, peor caso).

## v0.23.2 · Riesgo automático: modo ⚡ Más agresivo
- Nuevo botón de datos **⚡ Más agresivo**: pasa Monte Carlo en la fuente más favorable (basta una), no castiga a los EAs por su demo y sube el DD objetivo a 12 % por defecto (editable; vuelve a 8 % al cambiar de modo si no lo tocaste).

## v0.23.1 · Riesgo automático: curva de equity
- Bajo la tabla, botones **📚 SQX recalculado / 🖥 Demo real recalculada**: curva de equity con los riesgos sugeridos (dorada) y los actuales (gris discontinuo), con Net, Max DD, Ret/DD, DD Monte Carlo 95 %, pruebas MC y peor día de cada una.
- Si editas un «Sugerido», la curva y las métricas se recalculan solas.

## v0.23.0 · Riesgo automático
- Botón **🤖 Riesgo** en Portafolios (junto a 📊 Métricas, en la lista de trabajo y en los guardados).
- Propone el riesgo por operación de cada EA para que el portafolio quede dentro de tu **DD máx. objetivo** (por defecto 8 % de la cuenta) **y pase las pruebas de Monte Carlo**. Datos: SQX, Demo o «el más prudente».
- Reparte según Ret/DD, correlación (duplicados bajan, diversificadores suben) y comportamiento en demo; da su **opinión** por EA.
- Sugeridos editables; antes → después (Net, Max DD, Ret/DD, DD Monte Carlo 95 %, pruebas superadas, peor día).
- ✅ Aplicar (no guarda hasta 💾), 🧪 Probar en Monte Carlo, 💾 Guardar como portafolio nuevo.
- Si no pasa ni con el riesgo mínimo, lo dice y deja el mínimo.

## v0.22.5 · Monte Carlo: el riesgo del EA se actualiza en su fila
- Al mover la bola del riesgo de un EA, la caja con el importe, la bola y la nota de «neto» se actualizan en la propia fila del EA, sin buscar el EA por su nombre (antes, con algunos nombres de EA, el importe se quedaba como estaba aunque el cálculo sí cambiaba).

## v0.22.4 · Monte Carlo: riesgo por EA más estable
- Las bolas del riesgo por EA actualizan al instante el neto del EA mientras las arrastras, y el recálculo de la prueba se lanza **al soltar** (antes se relanzaba mientras arrastrabas y la pantalla se vaciaba).
- Al recalcular, los resultados anteriores se quedan atenuados con el aviso «↻ Recalculando con el nuevo riesgo…» en vez de vaciarse, para que la página no salte.

## v0.22.3 · Hover en el abanico del Monte Carlo
- Al pasar el ratón por el **abanico de equity** sale una línea vertical con los valores de ese punto del recorrido: mediana, rango P25–P75, rango P5–P95 y tu curva original. Solo visualización: no cambia los cálculos ni el veredicto.

## v0.22.2 · Zoom en la curva de equity + Demo real encima del SQX
- **Zoom en la curva del Track record:** botones Todo · Solo Demo real · 1 año · 6 meses · 3 meses · 1 mes, o arrastrar sobre la gráfica para acercar un tramo (doble clic quita el zoom). La escala vertical se ajusta al tramo y el cursor sigue mostrando las dos líneas.
- **Demo real encima del backtest:** ahora usa toda la demo real desde su primera operación (antes solo desde la fecha de seguimiento y podía no verse). Línea dorada más gruesa con un punto donde empieza; la línea del backtest acaba donde acaba su historial.

## v0.22.1 · Track SQX del portafolio
- En el **Track record** de un portafolio, interruptor **🖥 Demo real | 📚 Track SQX** (se recuerda). El Track SQX muestra las mismas tarjetas, curva, mes a mes y tabla de EAs con las operaciones del **backtest** de cada EA y el riesgo del portafolio, sin fecha de inicio de seguimiento.
- En modo SQX, botón **➕ Ver Demo real encima del backtest**: línea dorada con la demo real desde que empezó el seguimiento, colocada sobre el backtest en ese día.
- La simulación de riesgo funciona en los dos modos; congelar versiones y guardar versión solo en Demo real.
- Desde **★ Favoritos › Portafolios**, la tarjeta abre el Track record en la fuente que tengas elegida (SQX o Demo real).

## v0.22.0 · Favoritos de portafolios
- **★ Favoritos** pasa a tener dos secciones, **🤖 EAs** y **📁 Portafolios**, y dentro de cada una **MT4** y **MT5** por separado (los EAs de Cuentas VPS siguen junto a MT4).
- Estrella ☆/★ en cada portafolio guardado: en **Portafolios**, en el ranking de la **Comparativa** y en el **Track record**. Se guardan en Drive en `favoritos_portafolios.json`, dentro de la carpeta de la Librería de cada plataforma.
- Tarjetas de portafolio favorito con Net, Ret/DD, Max DD, win rate, trades y mini curva. Botones **📚 Backtest SQX / 🖥 Demo real** para cambiar los números. Al pulsar una tarjeta se abre su Track record.
- **⚖ Comparar favoritos** abre la Comparativa con los favoritos de esa plataforma ya marcados (hasta 10) y con la misma fuente de datos.

## v0.21.0 · Peor día en Monte Carlo + Track record simulado
- **Monte Carlo:** nueva tarjeta «PEOR DÍA ORIGINAL» y dos filas en la tabla de percentiles de cada prueba: «Peor día ($)» y «Peor día (% capital)». En cada simulación se mantiene el número de operaciones de cada día de la historia y se mide el peor día resultante. Solo datos: no cambia el veredicto.
- **Track record:** al cambiar el riesgo de un EA, toda la página se recalcula con ese riesgo **desde la primera operación** (tarjetas, curva, mes a mes y tabla de EAs). Aparece la etiqueta «🧪 SIMULADO» y un aviso rosa con los cambios y el botón «↺ Volver al original». La curva rosa cubre todo el historial frente a la original.

## v0.20.3 · Láser flojito + luz al acercar el ratón (sin aura que sigue al cursor)
- Las luces de Seguimiento y Árbol pasan al estilo de las tarjetas de demo real: un haz corto de luz RGB recorre el borde por sí solo, flojito y a distinto ritmo en cada elemento.
- Al acercar el ratón el haz y el borde brillan más (cuanto más cerca, más luz).
- Los elementos seleccionados llevan el haz algo más fuerte. El botón 💡 sigue apagando todo.

## v0.20.1 · Luces RGB premium
- Seguimiento y Árbol llevan un borde de luz RGB que gira despacio, con resplandor suave por fuera: botón MT4/MT5 activo, hoja seleccionada y marco de la tabla (Seguimiento); tarjeta del total, activo seleccionado, tipos, tarjetas y panel de prioridades (Árbol). Los demás nodos y hojas tienen un borde tenue y se encienden al pasar el ratón.
- Botón **💡** junto al título de las dos pestañas para apagar o encender las luces (se recuerda). Se apagan solas si el sistema pide reducir animaciones.

## v0.20.0 · Pestaña «Árbol»
- Nueva pestaña **Árbol** (después de Seguimiento): activo → tipo de estrategia → dirección → timeframe, con lo que tienes en la **Librería** y en **Demo real**. MT4, MT5 o Ambas.
- Dos vistas con botón para alternar: **🌳 Árbol** (ramas, anillos de progreso y hojas «3/5») y **▦ Tarjetas** (una por activo con tabla de calor dirección × timeframe).
- **Qué cuenta:** cada EA con operaciones en demo recibe un estado: ✅ va bien (gana en neto y su caída actual no pasa del máximo de su backtest, medido en R), 🟡 en prueba (menos de 20 operaciones o 60 días, configurable) o ❌ pierde (no cuenta). Los de la Librería que aún no tienen demo cuentan aparte. Los EAs que están en demo pero no en la Librería también entran, si van bien. Se configura en «⚙ Criterios de demo».
- **Objetivo por casilla** (5 por defecto, configurable; también por activo en las tarjetas). La lista **«Dónde concentrarte»** ordena los huecos (activo sin cortos, tipo sin ninguna estrategia, casillas por debajo del objetivo).
- **Tipos:** Ruptura, Acción del precio y Retroceso (más los que añadas con «＋ Tipo»). La app los sugiere leyendo los indicadores de Entrada y Precio de Seguimiento (por el nombre del sistema) y tú los corriges en cada EA. Lo que corriges se guarda en `arbol.json`, dentro de la carpeta de la Librería de cada plataforma.
- Al pulsar un tipo, una hoja o una casilla se abre la lista de EAs, con estado y motivo, tipo editable y los botones **📚** (ficha en la Librería) y **📈** (Demo real).

## v0.19.5 · Fondeos: elegir varias cuentas
- En Fondeos, el selector «Cuenta» pasa a ser el desplegable de «Cuentas» con casillas (Todas / una o varias), igual que en Portafolios robustos. Vale para el simulador, la correlación, el selector automático de EAs y los botones de métricas.

## v0.19.4 · Fondeos: botones de métricas
- Cada combinación del selector automático de Fondeos tiene ahora **📊 Métricas SQX** y **📊 Métricas Demo real**, con los riesgos de esa combinación, el capital de Fondeos y las cuentas que tengas elegidas allí. Se pueden cambiar los riesgos dentro de la ventana para ver cómo cambian las métricas.

## v0.19.3 · Fondeos: elegir EAs con pruebas de robustez
- El selector automático de Fondeos, además de buscar las combinaciones que más desafíos aprueban, pasa a las 12 mejores las mismas pruebas que Portafolios robustos: **Monte Carlo** (4 pruebas × 4 criterios) con el **límite de pérdida del examen** (el DD máximo de la Fase 1 / Fase 2 que tengas puesto), **sin el mejor EA** y **peso máximo de un EA en el beneficio**.
- Nuevo bloque «Pruebas de robustez» con casillas y deslizadores (% de pruebas Monte Carlo a superar, peso máximo). 
- Las combinaciones que no pasan siguen apareciendo, al final y en rojo, con el **motivo** en la columna «Veredicto». Columnas nuevas: Monte Carlo, Sin el mejor EA, Mayor peso.

## v0.19.2 · Cursor en las curvas de equity
- Al pasar el ratón por una curva de equity aparece una línea vertical con un punto sobre la curva y una etiqueta con la **ganancia acumulada**, la **fecha** (día, mes y año), lo que ganó ese día y esa operación y el balance.
- Está en: ficha de la Librería (fecha aproximada, porque la curva guardada no lleva fechas por trade), Portafolios, Demo Real MT4/MT5 (por cuenta y por EA), Favoritos, Fondeos, Comparativa de portafolios (con el valor de cada curva), Track record (real y simulado) y SQX vs Demo (en R, por nº de trade).
- En pantallas táctiles funciona al arrastrar el dedo.

## v0.19.1 · Seguimiento: Sistemas MT4 / Sistemas MT5
- Dos botones grandes arriba de Seguimiento: **SISTEMAS MT4** y **SISTEMAS MT5** (con el nº de sistemas de cada uno). Debajo, todo igual: grupos, hojas, tarjetas y tabla.
- Tus hojas actuales pasan solas a MT4 (no hay que hacer nada). MT5 empieza vacío con botón «Nueva hoja MT5».
- «Todos», las tarjetas y «Exportar Excel» (`Seguimiento_de_Sistemas_MT4.xlsx` / `_MT5.xlsx`) trabajan solo con la plataforma que estás viendo. Recuerda la última plataforma elegida.

## v0.19.0 · Pestaña «Seguimiento»
- **Seguimiento** (al lado de las Librerías): hojas tipo Excel, editables, con el estilo de la app. Grupos arriba (NASDAQ, XAUUSD, DAX…), hojas debajo, más una vista «Todos» de solo lectura.
- Tus columnas de siempre (Parameters … Comentarios), escribes en cualquier celda: Enter baja, Tab avanza, Alt+Enter salto de línea, Ctrl+V pega filas desde Excel, Ctrl+C copia celdas. Siempre quedan 3 filas vacías con formato debajo. Las filas se quedan en tu orden.
- Tarjetas arriba (SISTEMAS, MEJOR SQN, RET/DD OPTI. PROMEDIO, ACTUALIZADO) y SQN coloreado solo (acepta números escritos con coma o punto).
- **Colores a mano:** fondo y color de texto (7 colores) para celdas, rango (Shift+clic) o fila entera (clic en su número); color de etiqueta por hoja.
- Hojas: crear (plantilla de siempre, en blanco o copia de otra), renombrar, cambiar de grupo, duplicar, mover, borrar; columnas: añadir, renombrar (doble clic en la cabecera), quitar.
- **Guardado en Drive** en una carpeta propia (⚙ → «Seguimiento de sistemas»): `seguimiento.json` + subcarpeta `copias` (una al día, las últimas 30; botón «Copias» para restaurar). Si el archivo cambia desde fuera (otro ordenador), avisa y no pisa nada.
- **Exportar Excel** (.xlsx con todas las hojas y los colores).
- **Importación inicial:** al elegir la carpeta, botón «Importar mis sistemas del Excel» con los 217 sistemas / 19 hojas (consolidado + originales, comprobados fila a fila; en `seed/seguimiento_inicial.json`).

## v0.18.4
- Ventana de Métricas de portafolio: en la lista de riesgo por estrategia, en la matriz de correlación y en las etiquetas de arriba, cada EA muestra activo, timeframe y Largo/Corto.

## v0.18.3
- Activo, timeframe y Largo/Corto también en cada EA del constructor automático, de los portafolios manuales y del selector de EAs para examen (Fondeos).

## v0.18.2
- **Robustos largo plazo:** botones «📊 Métricas SQX» y «📊 Métricas Demo real» en cada portafolio (misma ventana que en Manuales, con la fuente elegida). Cada EA muestra activo, timeframe y si es Largo, Corto o Largo+Corto.

## v0.18.1
- **Robustos largo plazo:** si eliges cuentas concretas de Demo real, solo entran EAs que tienen operaciones en esas cuentas (antes entraban también EAs sin demo ahí, puntuados solo con SQX).

## v0.18.0 · Portafolios robustos a largo plazo
- **Portafolios → «🛡 Robustos largo plazo»** (modo nuevo; el constructor automático y los manuales siguen igual). Usa Backtest SQX y Demo real a la vez.
- Puntúa cada EA con SQX y Demo (peso configurable, 50/50 por defecto). EA que va muy mal en Demo: se descarta o solo se avisa. EA con pocos datos (menos de 30 operaciones o 3 meses): entra con ⚠ y se puntúa solo con SQX.
- Busca combinaciones de 4–8 EAs y el riesgo de cada uno ($100–$500, paso $50) dentro de tus límites: DD máximo, correlación máxima, peso máximo de un EA en el beneficio y máximo riesgo por activo. Búsqueda con tiempo configurable, barra de progreso y botón Parar.
- Robustez: bueno en la 1ª y 2ª mitad del tiempo, sigue funcionando sin el mejor EA (si no, «depende de X»), peor mes y meses seguidos en pérdida.
- Los mejores pasan por Monte Carlo completo (orden, saltar 10%, bloques, degradar 30%; 1.000 sims, confianza 95%). Top 5 con DD máx. (MC 95%), Ret/DD, % de pruebas superadas, correlación y botones Usar · 💾 Portafolio · 🎲 Monte Carlo.
- Monte Carlo exporta `mcarlo._t.evalMC` para reutilizar el mismo motor.

## v0.17.0
- **Fondeos · Elegir EAs para pasar el examen** (apartado nuevo bajo el simulador; lo anterior no cambia): la app busca combinaciones de EAs **y el riesgo de cada uno** con las reglas que tengas puestas (capital, objetivo, DD diario/total, fases, modo realista). Configurable: qué optimizar (máx. % aprobar / equilibrio con peso / mín. quemar), EAs mín–máx o sin límite, correlación máxima, candidatos (todos o favoritos ★), rango y paso de riesgo y tiempo máximo (con botón Parar). Prueba cada combinación empezando un desafío cada semana; muestra top 5 con % aprobar, % quemar, días medios, correlación y estabilidad en las dos mitades del tiempo (penaliza el sobreajuste). Botones por resultado: **Usar** (carga en el simulador), **💾 Portafolio** (guarda en Portafolios) y **🎲 Monte Carlo**.

## v0.16.7
- Portafolios: el desplegable de cuentas se cierra al pulsar fuera, con Esc o con el botón «Listo» (antes se quedaba abierto tapando la pantalla).

## v0.16.6
- Track record: curva de equity más pequeña y cuidada (tramo gris antes del inicio, azul con degradado desde el inicio, etiqueta «Inicio» en una pastilla amarilla) con el recuadro «Original frente a simulación» a su lado; gráfico de barras mensual compacto (mes arriba y año debajo).
- Mes a mes: tabla centrada con columnas **Largos** y **Cortos** (cantidad y % sobre los trades del mes), también en los totales de año. Se lee el tipo (BUY/SELL) de los CSV de Demo Real; si alguna operación no lo trae, se avisa bajo la tabla.

## v0.16.5
- Comparativa: los nombres largos de portafolio ya no se montan sobre las cifras del ranking (se ven enteros; si no cabe, se desplaza).
- Track record: el mes a mes es ahora una tabla limpia (mes, P&L, % cuenta, trades, win rate, peor día) con una fila **Total del año** al acabar cada año y un TOTAL final si hay varios años. Las columnas por EA pasan a un desplegable «Ver el detalle mes a mes por EA».

## v0.16.4
- Portafolios (manual y automático): el selector de cuenta de Demo real ahora es **multiselección**: marcas todas las cuentas que quieras (o «Todas»); el portafolio, métricas, correlaciones y el constructor usan solo los trades de esas cuentas.

## v0.16.3
- **Fechas unificadas:** toda la app muestra DD/MM/AAAA con el año completo (`13/08/2025`); los meses salen como `Ago 2025` o `08/2025`. Los campos de fecha (Demo Real Desde/Hasta, inicio del Track record, fecha de versión) son de texto DD/MM/AAAA con barras automáticas y no dependen del idioma del navegador. Los datos guardados no cambian.
- **Comparativa:** ahora se pueden comparar hasta **10** portafolios (antes 4), con 10 colores; la leyenda es pulsable (oculta/muestra una curva y reescala) y al pasar el ratón resalta la curva. «Combinado» suma todos los seleccionados.

## v0.16.2
- Comparativa y Track record: todo apilado en una sola columna y tablas compactadas (cabeceras y cifras ajustadas, primera columna fija) para verlo todo sin desplazarte a la derecha.

## v0.16.1
- Track record: botón **⏮ Ver desde las primeras operaciones**. Es solo una vista (no cambia la fecha de seguimiento guardada): tarjetas, mes a mes, tabla de EAs y curva se calculan con todo el histórico desde la primera operación, y la línea amarilla marca dónde empieza el seguimiento real.

## v0.16.0
- **Track record de portafolios** (pestaña Comparativa → botón «📈 Track record» de cada fila): lo que habría hecho el portafolio **desde que lo creaste** con las operaciones reales cerradas de cada EA en Demo real (todas las cuentas) y el riesgo del portafolio.
  - Curva de equity (histórico atenuado antes de la fecha de inicio), tarjetas, **mes a mes** (P&L, % cuenta, trades, WR, peor día y una columna por EA) y tabla de EAs con su aportación antes y después.
  - **Riesgo editable por EA** para simular (original frente a simulado) y **«Guardar como versión nueva»** desde la fecha que elijas.
  - **Congelar composición**: fija qué EAs y riesgos tiene el seguimiento para que cambios posteriores en Portafolios no lo alteren. Aviso si cambias los EAs del portafolio. Fecha de inicio editable.
  - Ranking con columnas nuevas **Net / Ret/DD desde creación** y «⏳ aún es pronto» si hay pocos días o trades.
  - Se guarda en `seguimiento.json` dentro de la carpeta de la Librería (no toca `portafolios.json`).

## v0.15.0
- **Nueva pestaña «Comparativa»** (Portafolios, Fondeos y Monte Carlo no cambian; solo lee tus portafolios guardados, MT4/MT5 con selector arriba).
  - **Ranking** de todos los guardados: Net, Max DD, Ret/DD, WR, PF, correlación media interna, concentración, Fondeos ✔/🔥 y un **score** con pesos ajustables (Ret/DD 35 · Fondeos 30 · Diversificación 20 · Estabilidad 15). Ordenable por cualquier columna. Opción de comparar en el **periodo común**.
  - **Parecido**: matriz de correlación de las curvas (P&L diario) y matriz de EAs en común. Aviso de **«casi iguales»** (umbral configurable, 85 % por defecto) y a cuál quedarse.
  - **Comparar 2–4**: curvas de equity superpuestas, métricas y P&L mensual lado a lado, EAs de cada uno (con 📚 y 📈) y **«¿Y si los juntas?»** (portafolio combinado).

## v0.14.8
- La ventana de **Métricas del portafolio** también lleva los botones 📚 (Librería) y 📈 (Demo Real) por cada EA. Al pulsarlos se cierra la ventana y te lleva allí.

## v0.14.7
- Portafolios (automáticos y manuales): cada EA de la tarjeta lleva dos botones, **📚** (ficha en la Librería) y **📈** (el EA en Demo Real, con sus métricas).

## v0.14.6
- Arreglo en «Construir solo con favoritos»: los EAs marcados con ★ en Demo Real entran siempre en los datos de portafolios, aunque la Librería no los tenga identificados (sin backtest). Antes se quedaban fuera en silencio.
- Si un favorito no entra, la lista «Estrategias descartadas» dice por qué (pocas operaciones, sin datos, coincidencia, etc.).

## v0.14.5
- **Portafolios automáticos solo con favoritos**: en el Constructor automático hay una caja «⭐ Origen de las estrategias» con la casilla «Construir solo con mis favoritos». Usa los ★ de la plataforma (en MT4 incluye los de Cuentas VPS) y respeta el resto de la configuración (Max DD, correlación, riesgo, coincidencia).

## v0.14.4
- Resumen de **Demo Real MT4, MT5 y Cuentas VPS** con el mismo estilo (aro RGB): recuadro **P&L de hoy · todas** y cuadrado **Hoy** con el P&L diario en cada tarjeta de cuenta.

## v0.14.3 · Cuentas VPS con el diseño de la app móvil
- **Cuentas VPS** ahora se ve como en la app MV: tarjeta grande «P&L total de hoy» (con día, Net total y chips de cuentas / EAs / operaciones de hoy / sin operar), tarjetas de cuenta (Net, Balance, Hoy, Max DD, Ret/DD, WR) y, al abrir una cuenta, **Rendimiento** (equity, Balance, Equity, P&L hoy, Max DD, Ret/DD, Win rate y Ranking de EAs), **Mensual EAs** y **Operaciones** con navegador de días ‹ ›. Tocar un EA o una operación abre su ficha. Demo Real MT4/MT5 no cambia.

## v0.14.2 · Fondeos: modo realista
- Nueva caja «Realismo (modo estrés)» en Fondeos, activada por defecto: recorta las ganancias un 10 % y alarga las pérdidas un 10 % (slippage, spreads, comisiones) y deja un **margen de seguridad del 80 %** del límite de DD (diario y total), porque una prop firm mide el equity con las operaciones abiertas en negativo y el simulador solo ve las cerradas.
- Si se supera el margen, el desafío se cuenta como **quemado** («QUEMADA (margen)») o solo se avisa con ⚠, a elegir. Tarjeta nueva «Al borde del límite». Todo se puede desactivar o ajustar.

## v0.14.1 · SQX vs Demo → Demo Real, y coincidencia en el constructor
- En **SQX vs Demo**, al elegir un EA hay un botón nuevo **«Ver en Demo Real →»**: abre la ficha de ese EA (Stats / Mensual / Operaciones) en su cuenta de Demo Real (la cuenta elegida arriba o, si son todas, la que más trades tiene de ese EA).
- **Constructor automático**: nueva caja «Coincidencia con el backtest». Si la coincidencia de SQX vs Demo está por debajo del mínimo (50 % por defecto) **y** el demo rinde menos por trade (▼), la estrategia se **marca ⚠** (sigue dentro) o se **descarta**, a elegir. Si el demo rinde más, nunca se toca. Solo se aplica con un mínimo de trades en demo (30 por defecto).

## v0.14.0 · Ficha de EA, Cuentas VPS y acceso directo
- **Ficha de EA en Demo Real MT4/MT5** (igual que la app móvil): toca un EA de una cuenta → Stats · Mensual · Operaciones, ⭐, «Ver en las N cuentas · Comparar» (te lleva a Favoritos) y la tarjeta «Racha vs SQX».
- **Cuentas VPS**: pestaña nueva, misma vista y misma ficha. Lee otra carpeta de Drive con los `EA_Trades_*.csv` del VPS (⚙ Configuración → CUENTAS VPS). Una sola carpeta sirve para MT4 y MT5. Las ⭐ de VPS se guardan en Favoritos junto a las de MT4 y se marcan con la etiqueta VPS.
- **Acceso directo con tu logo**: ejecuta una vez `crear_acceso_directo.bat`. Crea «FGX Strategy Library» en el escritorio con el logo; abre `iniciar.bat` (la ventana de texto se queda visible).

## v0.13.2 · Monte Carlo: riesgo por trade de cada estrategia

- Al elegir un portafolio en Monte Carlo aparece su lista de estrategias con el riesgo por trade que trae (control deslizante y cuadro numérico, de $50 a $2.000 y más si lo escribes).
- Si ya hay un resultado en pantalla, se recalcula solo al cambiar el riesgo de cualquier estrategia. Cada fila muestra sus trades, su beneficio neto con ese riesgo y «era $X» si lo has cambiado.
- «Todas a $» aplica el mismo riesgo a todas, y «Volver al riesgo del portafolio» deshace los cambios.
- Los cambios son solo para la prueba: no modifican el portafolio guardado.

## v0.13.1 · Fondeos: desafíos uno tras otro

El simulador de Fondeos sigue ahora el calendario real de los desafíos:

- El día 1 del mes empieza la Fase 1 y sigue **sin límite de tiempo** hasta que se supera o se quema. Nunca hay dos desafíos a la vez.
- Si pasa la Fase 1, la Fase 2 empieza **al día siguiente** (las operaciones que queden ese día no cuentan).
- Si pasa la Fase 2, o se quema en cualquier fase, el siguiente desafío empieza el **día 1 del mes siguiente**.
- «En curso» = el último desafío no ha terminado cuando acaban los datos. Se quitó el plazo máximo por prueba.
- El Monte Carlo usa el mismo calendario. La tabla de detalle muestra las fechas de cada fase.

## v0.13.0 · Pestaña Monte Carlo

Nueva pestaña **Monte Carlo** (MT4 y MT5) para pasar portafolios y estrategias por pruebas de robustez. Trabaja con los trades (Demo real o Backtest SQX), sin repetir backtests.

- **Qué probar:** un portafolio guardado o una estrategia suelta (con su riesgo por trade), con la cuenta demo que quieras y el capital de la cuenta.
- **Pruebas:** orden de trades, saltar un % de trades, bloques de trades seguidos y degradar ejecución (slippage/spread aproximado en $).
- **Métricas y percentiles:** beneficio, drawdown ($ y %), Ret/DD, profit factor, win rate y racha perdedora máxima: original, mediana, confianza 80/90/95/99 % (como en SQX) y peor caso. Abanico de equity y distribución del drawdown.
- **Probabilidad de tocar el límite** de drawdown que tú fijes.
- **Semáforo** 🟢🟡🔴 con criterios editables: % de simulaciones rentables, beneficio > 0 con la confianza elegida, drawdown dentro del límite y probabilidad máxima de tocarlo.
- **Ranking de todas las estrategias** de una plataforma de una vez (300 simulaciones por prueba).
- No hace «Randomize Strategy Parameters» ni «Randomize History Data»: eso requiere repetir el backtest y se hace en SQX.
- Con 12 pestañas, por debajo de 1900 px se compactan un poco y, si no caben, las flechas desplazan.

## v0.12.3 · Rediseño premium suave y nombres editables

- **Diseño:** tarjetas de cristal oscuro y tranquilo; el anillo RGB en movimiento aparece solo al pasar el ratón por una tarjeta, en las cabeceras de cuenta y en Favoritos. Se quitaron las manchas que pulsaban y las sombras latiendo. Fondo con aurora suave azul FGX.
- **Logo entero** arriba a la izquierda (como la app móvil), con brillo que lo recorre. Las 11 pestañas caben sin flechas a 1700 px.
- **Brillo que recorre la pestaña activa** (azul; dorado en Favoritos), como en la app móvil.
- **Inicio:** las tarjetas llevan un anillo suave en movimiento siempre.
- **Filtro de dirección múltiple:** puedes marcar una o varias (Solo Long, Solo Short, Long + Short) a la vez; «Todos» las marca todas. Vale en manual y en automático.
- **Constructor automático:** el nombre de cada portafolio se edita en la propia tarjeta antes de guardar y se guarda con ese nombre.

## v0.11.0 · RGB premium, pestañas nuevas, filtro de dirección y Favoritos
- **RGB premium animado** (el de la app móvil) en toda la app: línea de luz que recorre el borde de las tarjetas, brillo que respira, tarjetas de cuenta y tarjetas héroe con luz de su color, botones con glow, logo y punto de estado que pulsan. Respeta «reducir movimiento» del sistema.
- **Pestañas de arriba**: se quitó el destello que las recorría; la activa es una píldora con borde azul y glow, las demás van apagadas. Hay una línea de luz que recorre la barra.
- **Portafolios · filtro de dirección** (manuales y constructor automático): Todos · Solo Long · Solo Short · Long + Short (solo sistemas bidireccionales). La dirección sale de la clasificación de la Librería; los sistemas sin dirección conocida no entran cuando hay un filtro activo. Se recuerda la última elección.
- **Favoritos** (nueva pestaña ★): marca con ★ cualquier EA en Demo Real MT4/MT5. Aparece una sola vez, con borde dorado, aunque corra en varias cuentas.
  - Los números (Net, hoy, curva, métricas, racha vs SQX) son de la **cuenta escogida** (donde lo marcaste); las demás cuentas **no se suman**, solo sirven para comparar.
  - Ficha con Resumen · Comparar (cada cuenta frente a la escogida, con avisos y botón «Usar como base») · Mensual · Operaciones.
  - Se guardan en Drive: `favoritos.json` dentro de la carpeta de la Librería de cada plataforma. Son independientes de la app móvil.
