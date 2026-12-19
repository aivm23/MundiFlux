import { page } from '$app/state';
import { formats } from './format.ts';
import type { Period } from './view.ts';
import type { CorrelationWindow } from './analysis.ts';

function language(lang: 'es' | 'en') {
  const english = lang === 'en';
  const text = (es: string, en: string) => english ? en : es;
  const numbers = formats(text('es-ES', 'en-GB'));
  const t = {
    heading: text('Fortaleza de las divisas', 'Currency strength'),
    description: text('Compara dos divisas y descubre cómo evoluciona cada una frente a la cesta MF11.',
      'Compare two currencies and see how each performs against the MF11 basket.'),
    home: text('MundiFlux, inicio', 'MundiFlux home'),
    navigation: text('Principal', 'Main'),
    currencies: text('Divisas', 'Currencies'),
    method: text('Metodología', 'Methodology'),
    theme: text('Cambiar tema', 'Change theme'),
    share: text('Compartir', 'Share'),
    copy: text('Copiar enlace de esta comparación', 'Copy link to this comparison'),
    copied: text('Enlace copiado', 'Link copied'),
    confirmation: text('Enlace de la comparación copiado', 'Comparison link copied'),
    manual: text('Enlace para copiar', 'Link to copy'),
    questions: text('Preguntas', 'Questions'),
    exploreQuestions: text('¿Qué quieres explorar?', 'What would you like to explore?'),
    analysisQuestion: text('¿Cómo se movieron las once divisas?', 'How did the eleven currencies move?'),
    investmentQuestion: text('¿Cuánto recibiría si vendiera mi inversión en dólares?', 'How much would I get if I sold my USD investment?'),
    calculator: text('Simulador de inversión', 'Investment calculator'),
    cashExample: text('Ejemplo de cartera', 'Portfolio example'),
    cashDetail: text('Efectivo en EUR o CHF', 'Cash in EUR or CHF'),
    estimateSale: text('Simular venta', 'Estimate proceeds'),
    showExample: text('Ver ejemplo', 'Show example'),
    showAnalysis: text('Ver análisis', 'View analysis'),
    investment: text('Inversión en USD', 'USD investment'),
    saleQuestion: text('Si vendo, ¿cuánto recibo?', 'How much would I receive if I sold?'),
    referenceCurrency: text('Moneda de referencia', 'Reference currency'),
    saleReference: (day: string) => text(
      `Usamos la última referencia del BCE (${day}), no el cursor del gráfico ni un precio de ejecución.`,
      `We use the latest ECB reference rate (${day}), not the chart cursor or a trade price.`),
    purchased: text('Fecha de compra', 'Purchase date'),
    initialUSD: text('Inversión inicial en USD', 'Initial investment in USD'),
    currentUSD: text('Valor actual en USD', 'Current value in USD'),
    purchaseError: (first: string, last: string) => text(
      `Elige una fecha de compra entre ${first} y ${last} con referencia disponible.`,
      `Choose a purchase date with an available reference rate between ${first} and ${last}.`),
    amountError: text(
      'Usa importes sin separadores de miles y con dos decimales como máximo. La inversión debe ser positiva y el valor actual puede ser cero.',
      'Use up to two decimal places and no thousands separators. The investment must be positive. The current value can be zero.'),
    calculate: text('Calcular', 'Calculate'),
    proceeds: text('Venta estimada', 'Estimated proceeds'),
    totalGain: text('Resultado', 'Total return'),
    previousRate: (day: string, previous: string) => text(
      `No hay sesión el ${day}. Usamos la referencia del ${previous}.`,
      `There was no session on ${day}. We use the reference rate from ${previous}.`),
    entry: text('Compra', 'Purchase'),
    exit: text('Venta', 'Sale'),
    initialCost: text('Coste inicial', 'Initial cost'),
    constantValue: text('Valor actual al cambio inicial', 'Current value at the initial rate'),
    assetGain: text('Resultado del activo a cambio fijo', 'Asset return at the initial rate'),
    currencyEffect: text('Efecto total del dólar', 'Total currency effect'),
    breakEven: text('Rendimiento en USD para recuperar el coste', 'USD return needed to break even'),
    fxExplanation: text(
      'El efecto del dólar compara la venta estimada con el valor actual al cambio inicial. Cada importe se redondea por separado.',
      'The currency effect compares the estimated proceeds with the current value at the initial rate. Amounts are rounded separately.'),
    saleLimits: text(
      'Sin movimientos intermedios, cobertura, comisiones ni impuestos. Los importes se calculan en este dispositivo y se borran al cerrar.',
      'Assumes no cash flows, hedging, fees or taxes. Amounts stay on this device and are cleared when you close this window.'),
    asOf: text('Datos del BCE al', 'ECB data as of'),
    failed: text('No se pudo cargar o verificar el archivo del BCE.', 'The ECB archive could not be loaded or verified.'),
    invalid: text('El enlace no corresponde a esta edición, período o método.', 'The link does not match this edition, period or method.'),
    retry: text('Volver a cargar', 'Reload'),
    current: text('Abrir con datos actuales', 'Open with current data'),
    snapshot: (rate: string, day: string) => text(
      `Referencia de esta edición, sin aplicar selecciones del enlace: 1 CHF = ${rate} EUR el ${day}.`,
      `Reference for this edition, before applying any linked selection: 1 CHF = ${rate} EUR on ${day}.`),
    enable: text('Activa JavaScript para cambiar de par y explorar la serie.', 'Enable JavaScript to change pairs and explore the series.'),
    snapshotTitle: (a: string, b: string) => text(`Fortaleza frente a MF11, de ${a} (base 100) a ${b}`, `Strength against MF11, from ${a} (base 100) to ${b}`),
    currency: text('Divisa', 'Currency'),
    index: text('Índice', 'Index'),
    ahead: text('Sube frente a', 'Gains against'),
    outOf: text('de 10', 'of 10'),
    source: text('Fuente', 'Source'),
    bank: text('Banco Central Europeo', 'European Central Bank'),
    credit: text('Cálculos de MundiFlux. No son tipos de transacción.', 'MundiFlux calculations. Not transaction rates.'),
    designedBy: text('Diseñado por', 'Designed by'),
    about: text('Créditos y privacidad', 'Credits and privacy'),
    publisher: text('MundiFlux es un proyecto personal de', 'MundiFlux is a personal project by'),
    fixed: text('La fecha junto al título indica la última sesión incluida. El BCE no publica tipos los fines de semana ni los días de cierre de TARGET.',
      'The date next to the title is the last session included. The ECB does not publish rates on weekends or TARGET closing days.'),
    dataCredit: text(
      'Los archivos originales contienen los tipos de referencia del euro publicados gratuitamente por el BCE, sin modificaciones. Los cruces, variaciones e índices son cálculos de MundiFlux; no son estadísticas oficiales del BCE ni precios de transacción.',
      'The original files contain the unmodified euro reference rates published free of charge by the ECB. Cross rates, changes and indices are calculated by MundiFlux; they are not official ECB statistics or transaction prices.'),
    privacy: text(
      'Las comparaciones se calculan en tu navegador. El enlace compartido incluye el par y las fechas después de #. Esa parte no se envía al servidor. MundiFlux no añade analítica ni cookies de seguimiento.',
      'Comparisons run in your browser. Shared links include the pair and dates after #. That part is not sent to the server. MundiFlux adds no analytics or tracking cookies.'),
    hosting: text(
      'Cloudflare aloja y protege el sitio. Para ello procesa tu dirección IP y otros datos técnicos de la petición.',
      'Cloudflare hosts and protects this site. It processes your IP address and other technical request data for that purpose.'),
    policy: text('Privacidad de Cloudflare', 'Cloudflare privacy policy'),
    licenses: text('Licencias de terceros', 'Third-party licences'),
    methodTitle: text('¿Cómo se calcula MF11?', 'How is MF11 calculated?'),
    close: text('Cerrar', 'Close'),
    methodText: [
      text('Cada curva compara una moneda con la misma cesta de once divisas, todas con el mismo peso. La fecha de partida vale 100. Un índice de 105 significa que la divisa ganó un 5 % frente a la cesta.',
        'Each line compares one currency with the same equally weighted basket of eleven currencies. The starting value is 100. An index of 105 means the currency gained 5% against the basket.'),
      text('Dividimos las unidades por euro de la fecha base entre las de la sesión elegida. Dividimos cada resultado por la media geométrica de los once factores y lo multiplicamos por 100.',
        'We divide the units per euro on the base date by those on the selected date. We divide each result by the geometric mean of all eleven factors and multiply by 100.'),
      text('El cambio del par se obtiene al dividir los dos índices y restar uno. «Supera a» cuenta victorias estrictas sobre las otras diez monedas. No mide movimientos de capital.',
        'To find the change in a pair, divide the first index by the second and subtract one. “Beats” counts how many of the other ten currencies it strictly outperformed. It does not measure capital flows.'),
      text('Solo usamos fechas con todas las referencias. Cada intervalo fija una base nueva; si la fecha no tiene sesión, se usa la anterior. Al mover el cursor no cambia la base.',
        'We only use dates with all eleven rates. Each period sets a new base. If a date has no observation, we use the previous session. Moving the cursor does not change the base.')
    ],
    download: text('Descargar original del BCE (ZIP)', 'Download original ECB archive (ZIP)'),
    baseDownload: text('Descargar base histórica original del BCE (ZIP)', 'Download original ECB historical base (ZIP)'),
    updatesDownload: text('Descargar novedades originales del BCE (ZIP)', 'Download original ECB updates (ZIP)'),
    updatesOriginals: text(
      'El ZIP de MundiFlux agrupa archivos del BCE sin modificar, con fecha y huella SHA-256 en sus nombres.',
      'The MundiFlux archive contains unmodified ECB files, with dates and SHA-256 hashes in their names.'),

    comparator: text('Comparador de divisas', 'Currency comparison'),
    fromCurrency: text('Divisa de origen', 'Source currency'),
    toCurrency: text('Divisa de destino', 'Target currency'),
    swap: text('Invertir par', 'Swap currencies'),
    period: text('Intervalo desde la base', 'Period from base date'),
    preset: (label: Period) => english ? (label === 'Máx.' ? 'Max' : label.replace('A', 'Y')) : label,
    display: text('Visualización', 'Display'),
    chart: text('Gráfico', 'Chart'),
    table: text('Tabla', 'Table'),
    history: (a: string, b: string) => text(`Evolución de ${a} y ${b}, últimos registros hasta el cursor`, `${a} and ${b}, latest sessions up to the cursor`),
    day: text('Fecha', 'Date'),
    session: text('Sesión', 'Session'),
    play: text('Reproducir', 'Play'),
    speed: (current: number, next: number) => text(
      `Velocidad ${current}×. Cambiar a ${next}×`, `Speed ${current}×. Switch to ${next}×`),
    pause: text('Pausar', 'Pause'),
    skipped: (dates: string) => text(`Sin observaciones: ${dates}.`, `No observations: ${dates}.`),
    previous: text('Sesión anterior', 'Previous session'),
    next: text('Sesión siguiente', 'Next session'),
    base: text('Todas las divisas parten de 100. Avanza una sesión para comparar.', 'All currencies start at 100. Move forward one session to compare.'),
    performance: (factor: number) => {
      if (factor === 1) return text('no cambia frente al', 'is unchanged against');
      const amount = numbers.index(Math.abs(factor - 1) * 100);
      return text(`${factor > 1 ? 'gana' : 'pierde'} un ${amount} % frente al`, `${factor > 1 ? 'gains' : 'loses'} ${amount}% against`);
    },
    bothUp: text('Ambas divisas suben frente a la cesta.', 'Both currencies rise against the basket.'),
    bothDown: text('Ambas divisas bajan frente a la cesta.', 'Both currencies fall against the basket.'),
    breadth: (code: string, wins: number) => text(`El ${code} supera a ${wins} de las otras 10 divisas.`, `${code} outperforms ${wins} of the other 10 currencies.`),
    analysis: text('Análisis de MF11: dispersión, volatilidad y correlación', 'MF11 analysis: dispersion, volatility and correlation'),
    selectionToCursor: text('Tu selección hasta el cursor', 'Your selection up to the cursor'),
    periodUsed: text('Tramo utilizado', 'Period used'),
    dailyChanges: text('Variaciones diarias', 'Daily changes'),
    correlationPeriod: (n: CorrelationWindow) => {
      const duration = {
        60: text('unos tres meses', 'about three months'),
        120: text('unos seis meses', 'about six months'),
        252: text('aproximadamente un año', 'about one year')
      }[n];
      return text(`Últimas ${n} variaciones diarias · ${n + 1} sesiones (${duration})`,
        `Last ${n} daily changes · ${n + 1} sessions (${duration})`);
    },
    correlationScope: text(
      'Comparamos periodos con el mismo número de variaciones. El tramo se mueve con el cursor. Esta elección solo afecta a la correlación.',
      'We compare periods with the same number of changes. The period moves with the cursor. This choice only affects correlation.'),
    recentPeriod: text(
      'Si eliges un año o más y dejas el cursor al final, la matriz solo abarca la parte más reciente del último año.',
      'If you select a year or more and leave the cursor at the end, the matrix only covers the most recent part of the final year.'),
    tradingYear: text('Un año natural puede tener más o menos de 252 variaciones.',
      'A calendar year can have more or fewer than 252 changes.'),
    correlationQuestion: text('¿Qué divisas se movieron juntas?', 'Which currencies moved together?'),
    correlations: text('Correlaciones de MF11', 'MF11 correlations'),
    correlation: text('Correlación', 'Correlation'),
    correlationRow: text('Fila de correlación', 'Correlation row'),
    correlationsFor: text('Correlaciones de', 'Correlations for'),
    correlationMeaning: text(
      'La correlación de Pearson compara los cambios diarios de cada divisa frente a MF11. Cerca de +1 tienden a moverse juntas; cerca de −1, en sentidos opuestos. La cesta común influye en la relación y no demuestra causalidad.',
      'Pearson correlation compares daily changes in each currency against MF11. Near +1 they tend to move together; near −1, in opposite directions. The shared basket affects the relationship and does not establish causality.'),
    missingChanges: (n: number, total: number) => text(
      `${n === 1 ? 'Falta 1 variación diaria' : `Faltan ${n} variaciones diarias`} para completar las ${total}. Amplía el intervalo o avanza el cursor.`,
      `${n === 1 ? '1 more daily change is' : `${n} more daily changes are`} needed to reach ${total}. Extend the period or move the cursor forward.`),
    correlationGap: (day: string) => text(
      `No se puede calcular la correlación: no se confirma la continuidad de las sesiones el ${day}.`,
      `Correlation unavailable: session continuity could not be confirmed on ${day}.`),
    constantChanges: text('Sin correlación definida: cambios constantes.', 'Correlation undefined: constant changes.'),
    volatilityQuestion: text('¿Qué divisas fluctuaron más?', 'Which currencies fluctuated most?'),
    volatilityTitle: text('Volatilidad diaria frente a MF11', 'Daily volatility against MF11'),
    volatility: text('Volatilidad diaria', 'Daily volatility'),
    dailyCount: (n: number) => n === 1 ? text('1 variación diaria', '1 daily change') : text(`${n} variaciones diarias`, `${n} daily changes`),
    volatilityMeaning: text('La desviación estándar muestral mide cuánto variaron los cambios diarios frente a MF11. No indica la dirección.',
      'The sample standard deviation measures how much daily changes against MF11 varied. It does not indicate direction.'),
    insufficient: text('Se necesitan al menos 3 sesiones para calcular la volatilidad.', 'At least 3 sessions are needed to calculate volatility.'),
    discontinuity: (day: string) => text(`No se puede confirmar la continuidad de la serie el ${day}. No se calcula la volatilidad del intervalo.`,
      `We cannot confirm continuity on ${day}. Volatility is unavailable for this period.`),
    spreadQuestion: text('¿Cuánto se separaron las 11 divisas?', 'How far apart did the 11 currencies move?'),
    spreadTitle: text('Dispersión de las 11 divisas', 'Dispersion across 11 currencies'),
    spreadMeaning: text('Cuanto mayor es la dispersión, más se alejaron las divisas de la cesta entre la base y el cursor. Solo importan los dos extremos.',
      'Higher dispersion means currencies moved further from the basket between the base date and the cursor. Only the two endpoints matter.'),
    dispersion: text('Dispersión', 'Dispersion'),
    spreadDefinition: text('Media cuadrática de los cambios frente a MF11.', 'Root mean square of changes against MF11.'),
    iqr: text('Rango intercuartílico', 'Interquartile range'),
    iqrDefinition: text('Anchura del 50 % central, menos sensible a valores extremos.', 'Width of the middle 50%, less sensitive to extreme values.'),
    analysisNote: text('Cálculos de MundiFlux sobre cambios logarítmicos, no estadísticas oficiales del BCE. La dispersión y la volatilidad se expresan en porcentaje; la correlación no tiene unidades.',
      'MundiFlux calculations based on log changes, not official ECB statistics. Dispersion and volatility are percentages; correlation is unitless.'),
    ranking: text('Clasificación', 'Ranking'),
    crosses: text('Cruces', 'Crosses'),
    views: text('Vista de las once divisas', 'View of the eleven currencies'),
    help: text('Cómo se calcula MF11', 'How MF11 is calculated'),
    rankingTitle: (a: string, b: string) => text(`Clasificación del ${a} al ${b}`, `Ranking from ${a} to ${b}`),
    rank: text('N.º', 'No.'),
    trend: text('Trayectoria del período completo', 'Trend over the full period'),
    change: text('Cambio', 'Change'),
    beats: text('Supera a', 'Beats'),
    compare: text('Comparar', 'Compare'),

    scale: text('Escala de color', 'Colour scale'),
    fixedScale: text('Escala logarítmica fija', 'Fixed logarithmic scale'),
    byRow: text('Ver por fila', 'View by row'),
    matrix: text('Matriz completa', 'Full matrix'),
    row: text('Cruces de', 'Crosses for'),
    origin: text('Origen', 'Source'),
    destination: text('Destino', 'Target'),
    against: text('frente a', 'against'),
    explainGrid: text('La divisa de la fila compra la de la columna. Pulsa un porcentaje para comparar.', 'The row currency buys the column currency. Select a percentage to compare.'),
    matrixTitle: text('Matriz de cruces en porcentaje', 'Cross matrix in percent'),
    swipe: text('Desliza la matriz para ver todas las columnas.', 'Swipe the matrix to see all columns.'),

    portfolioExample: (split: string) => text(`Ejemplo ilustrativo · Cartera ${split}`, `Illustrative example · ${split} portfolio`),
    cashQuestion: text('¿Qué cambia si guardas el efectivo en francos?', 'What if you hold your cash in Swiss francs?'),
    portfolioSetup: (total: string, asset: string, cash: string) => text(
      `De ${total}, inviertes ${asset} en un activo en dólares y guardas ${cash} en efectivo.`,
      `Of ${total}, you invest ${asset} in a dollar asset and keep ${cash} in cash.`),
    assetMove: (rise: string, fall: string) => text(
      `El activo sube un ${rise} en dólares, pero el dólar cae un ${fall} frente al euro.`,
      `The asset gains ${rise} in dollars, but the dollar falls ${fall} against the euro.`),
    assetOutcome: (result: string, target: number, needed: string, initial: number, current: number) => text(
      `El activo rinde ${result} en euros. A ese cambio, para no perder necesitas ${target} USD: ${needed} desde los ${initial} USD iniciales, no desde los ${current} USD actuales.`,
      `The asset returns ${result} in euros. At that exchange rate, you break even at ${target} USD: ${needed} from the initial ${initial} USD, not from the current ${current} USD.`),
    cashOutcome: (francs: number, start: string, end: string, extra: string) => text(
      `En euros, el efectivo sigue valiendo ${start}. En el segundo escenario, ${francs} CHF pasan de valer ${start} a ${end}. Esos ${extra} adicionales compensan la pérdida del activo.`,
      `The euro cash is still worth ${start}. In the second scenario, the value of ${francs} CHF rises from ${start} to ${end}. The extra ${extra} offsets the loss on the asset.`),
    cash: text('Efectivo', 'Cash'),
    asset: text('Activo', 'Asset'),
    portfolioReturn: text('Rentabilidad', 'Return'),
    finalValue: text('Valor final', 'Final value'),
    portfolioNote: text(
      'Las aportaciones se expresan en puntos porcentuales (pp). Tipos ficticios, sin movimientos, cobertura, comisiones ni impuestos.',
      'Contributions are in percentage points (pp). Hypothetical rates, with no cash flows, hedging, fees or taxes.'),
    events: text('Eventos destacados', 'Featured events'),
    explore: text('Explorar', 'Explore'),
    episodeSessions: text('Sesiones del episodio', 'Episode sessions'),
    eventQuestion: text('¿Cómo se movieron las divisas en días clave?', 'How did currencies move on key dates?'),
    episode: text('Episodio', 'Episode'),
    episodeNote: (base: string) => text(
      `Variación desde el ${base}. Las referencias diarias del BCE no demuestran causalidad ni movimientos de capital.`,
      `Change since ${base}. Daily ECB reference rates do not establish causality or show capital flows.`),
    episodeSteps: (middle: string) => [text('Antes', 'Before'), middle, text('Después', 'After')],
    stories: {
      japan2022: {
        title: text('Banco de Japón · 2022', 'Bank of Japan · 2022'),
        description: text('El 20 de diciembre, el Banco de Japón amplió de ±0,25 a ±0,50 puntos porcentuales el margen de fluctuación del rendimiento del bono público a diez años en torno al 0 %.',
          'On 20 December, the Bank of Japan widened the band for the ten-year government bond yield from ±0.25 to ±0.50 percentage points around zero.'),
        step: text('Decisión', 'Decision'),
        source: text('Comunicado del Banco de Japón (PDF)', 'Bank of Japan statement (PDF)'),
      },
      brexit2016: {
        title: 'Brexit · 2016',
        description: text('El Reino Unido votó el 23 de junio. El día 24 se anunció que el 51,9 % había votado por salir de la Unión Europea. La siguiente sesión del BCE fue el lunes 27.',
          'The UK voted on 23 June. The result announced on 24 June showed that 51.9% voted to leave the European Union. The next ECB session was Monday 27 June.'),
        step: text('Resultado', 'Result'),
        source: text('Informe de la Comisión Electoral británica (PDF)', 'UK Electoral Commission report (PDF)'),
      },
      swissFranc2015: {
        title: text('Banco Nacional Suizo · 2015', 'Swiss National Bank · 2015'),
        description: text('El 15 de enero, el Banco Nacional Suizo retiró el tipo de cambio mínimo de 1,20 CHF por euro.',
          'On 15 January, the Swiss National Bank discontinued the minimum exchange rate of CHF 1.20 per euro.'),
        step: text('Anuncio', 'Decision'),
        source: text('Comunicado del Banco Nacional Suizo (PDF)', 'Swiss National Bank press release (PDF)'),
      }
    },

    dates: text('Fechas', 'Dates'),
    choose: text('Elegir fechas', 'Choose dates'),
    available: text('Histórico', 'Available dates'),
    from: text('Desde', 'From'),
    until: text('Hasta', 'To'),
    sessions: text('sesiones comunes', 'common sessions'),
    incomplete: text('Completa las dos fechas.', 'Enter both dates.'),
    outside: text('Elige fechas dentro del histórico disponible.', 'Choose dates within the available history.'),
    order: text('La fecha inicial debe ser anterior a la final.', 'The start date must precede the end date.'),
    distinct: text('Elige dos sesiones distintas para comparar.', 'Choose two different sessions to compare.'),
    dateHelp: text('Sin datos en la fecha elegida, se usa la sesión anterior. El inicio fija la base 100.', 'If there is no rate for a date, we use the previous session. The start sets the base of 100.'),
    cancel: text('Cancelar', 'Cancel'),
    apply: text('Aplicar fechas', 'Apply dates'),
    datePart: text('Parte de la fecha', 'Part of date'),
    year: text('Año', 'Year'),
    month: text('Mes', 'Month'),
    dayOfMonth: text('Día', 'Day'),
    previousMonth: text('Mes anterior', 'Previous month'),
    nextMonth: text('Mes siguiente', 'Next month'),
    weekdays: english ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['L', 'M', 'X', 'J', 'V', 'S', 'D']
  };
  return { lang, t, ...numbers };
}

const es = language('es');
const en = language('en');
export const ui = () => page.params.lang === 'en' ? en : es;
