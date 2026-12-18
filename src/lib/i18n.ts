import { page } from '$app/state';
import { formats } from './format.ts';
import type { Period } from './view.ts';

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
    beta: text('Beta pública', 'Public beta'),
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

    episode: text('El franco suizo en enero de 2015', 'The Swiss franc in January 2015'),
    reset: text('Restablecer', 'Reset'),
    explore: text('Explorar', 'Explore'),
    announcement: text('El 15 de enero, el Banco Nacional Suizo retiró el tipo de cambio mínimo de 1,20 CHF por euro.',
      'On 15 January, the Swiss National Bank discontinued the minimum exchange rate of CHF 1.20 per euro.'),
    episodeSessions: text('Sesiones del episodio', 'Episode sessions'),
    steps: english ? ['Before', 'Announcement', 'After'] : ['Antes', 'Anuncio', 'Después'],
    caution: text('Compara cada sesión con el día 14. Estas referencias diarias no demuestran causalidad ni movimientos de capital.',
      'Compare each session with 14 January. Daily reference rates do not establish causality or show capital flows.'),
    release: text('Comunicado del Banco Nacional Suizo (PDF)', 'Swiss National Bank press release (PDF)'),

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
