# Divisas 1.0.0 · Auditoría local

**20/12/2026 · MundiFlux · MF11 · MF-FX 1.0.** Esta comprobación corresponde a la compilación local con el conversor de importes, no a una publicación. Los resultados se refieren a la edición del 18/12/2026; no se extrapolan a otras versiones, fuentes o dispositivos.

## Cómo repetir la verificación del sitio

Usa dos copias limpias del mismo commit en Linux, Node 24.16.0, pnpm 12.18.0 y Chromium 159.0.8154.58. Recupera los [originales de esta edición](desarrollo-y-publicacion.md) y comprueba sus SHA-256. Descargar hoy el último histórico no reconstruye el anterior.

| Entrada | SHA-256 |
|---|---|
| `src/lib/eurofxref-hist.zip` | `99dded810d7bd34480b8bdef89dd15d4a3df3060b277e33053b67cd921eaa553` |
| `static/updates-<SHA-256>.zip` | `4c66a53a8202220f2e657c6105cf81da04ef58b23d36a2c28f45223d523e9813` |
| Edición combinada | `ea9e28fca64c075275c728bf99e8a29fbd68956cd17c6905cea606d45b107bf4` |

En cada copia, por separado y sin modificar el índice de Git durante la ejecución:

```sh
pnpm install --frozen-lockfile
pnpm run verify
find build -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
```

El último comando resume rutas y bytes de `build/`, no fechas, permisos ni compresión HTTP. Debe coincidir con `seal` en `.svelte-kit/mundiflux-verified.json`. El árbol Git identifica por separado código, pruebas y documentación. No subas el recibo, los originales de trabajo ni los respaldos al repositorio.

**Resultado:** 205 pruebas unitarias, 66 de Chromium, sin errores ni avisos de Svelte. Sello de los 48 archivos (1.190.801 B): `3f537b55f22ef7b9c035a8bdc6a0d8d5fba30dba125da3bf78dd85afa187fd71`.

El piloto de `e2e/pilot.spec.ts` comprueba en un directorio temporal que reconstruir el sitio conserva el inventario y que cambiar solo una página o añadir una sesión modifica el identificador de SvelteKit. Se sustituyó el reloj de compilación por huellas del programa (58 archivos en esta versión) y de los dos originales. Este identificador no sustituye el sello: por ejemplo, los nombres locales de los ZIP no forman parte de él.

`pnpm audit` detectó [GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98) en `fflate` 0.8.2. Tras actualizar a 0.8.3 no informó de vulnerabilidades conocidas. El conversor no cambió las dependencias ni el archivo de bloqueo de esa comprobación. No se ejecutó un ZIP64 malformado. Se comprobaron los avisos de doce paquetes, la licencia del código, la de la fuente y la ausencia de inventarios o respaldos privados en el sitio.

## Qué se contrastó

### Datos y cálculos

El cálculo independiente lee los originales con `zipfile` y `csv` en Python, sin el lector de MundiFlux. Se comprobaron SHA-256, CRC y fechas. El histórico tiene 7.160 fechas; la intersección MF11 empieza el 01/04/2005 y contiene 5.561 sesiones hasta el 17/12/2026. La novedad del 18/12 suma una. Las 5.562 fechas coinciden con un calendario independiente de lunes a viernes que excluye 1 de enero, Viernes Santo, Lunes de Pascua, 1 de mayo y 25 y 26 de diciembre. No se rellenaron huecos.

Para repetir el contraste usa `Decimal` con 55 cifras y los literales del BCE. Divide cada cotización por la de la primera sesión, con el euro a 1. Divide la media geométrica de los once cocientes por cada cociente y multiplica por 100. Compara el resultado con `levels`. Para cada par ordenado distinto, divide la cotización de destino por la de origen y compara con `exchange`. Tolerancia: `1e-12 + 1e-10 × max(|a|, |b|)`; fechas y redondeos monetarios exactos.

| Comprobación sobre esta edición | Resultado |
|---|---|
| 61.182 niveles MF11 y 611.820 cruces | Error absoluto máximo inferior a 6,72 × 10⁻¹⁴. Se probaron también los intervalos 01–02/09 y 02–07/04 de 2026. El segundo incluye el cierre de Pascua. |
| Análisis a 18/12/2026 | Dispersión, rango intercuartílico, once volatilidades y 363 coeficientes de Pearson en 60, 120 y 252 cambios dentro de tolerancia. |
| Inversión de 10.000 a 12.000 USD | 198 importes coincidentes: seis conceptos, once referencias, compras el 01/04/2005, 06/01/2023 y 17/12/2026. Redondeo final a dos decimales, cero para JPY. |
| Conversor de importes | 1.650 resultados exactos: 110 pares × tres sesiones (01/04/2005, 15/01/2015 y 17/12/2026) × cinco importes (`0`, `0.01`, `1`, `1234,56` y `90071992547409.91`). Multiplica por la cotización de destino y divide por la de origen antes de redondear con `ROUND_HALF_UP` a dos decimales o a unidades para JPY. |
| [Tres referencias del euro](05a-api-evidence.md#contraste-mensual-del-euro) | Agosto a septiembre de 2026: EUR/SEK +1,90 % nominal y +1,56 % real; MF11 −0,18 % nominal, sin estimación real; BIS −0,26 % y −0,07 %. |
| BIS y COFER | 5.720 niveles y 5.698 factores frente al primer mes del CSV del BIS. Para COFER se cotejaron la suma de las nueve cuotas, el total y la imputación del corte documentado; no se descargó una nueva edición. |

Los cortes de BIS, Eurostat y COFER no se actualizan con la sesión diaria. Las capturas no prueban qué revisión conocía el público en cada fecha histórica. Las [descargas](05-data-sources.md#descargas-de-divisas-en-la-versión-100) se limitan a los originales del BCE. El código no otorga una licencia nueva sobre datos ajenos.

### Navegación y privacidad

Se sirvió `build/` por HTTP local con las cinco cabeceras de `_headers`. Los dos hashes de la política de seguridad coinciden con los scripts de arranque. Chromium visitó ambas rutas con y sin JavaScript: 34 recursos locales distintos, ninguna petición externa ni error HTTP o JavaScript. Sin JavaScript se verificaron las once divisas, metodología, descarga, idioma y reservas. Con JavaScript se comprobaron también la tabla, los 110 cruces, la reproducción, los enlaces al recargar, los diálogos, las 121 celdas de correlación y la carga diferida de BIS y Eurostat.

Al introducir importes en el simulador y en el conversor no se observaron peticiones, cambios de URL ni escrituras de importes en el almacenamiento del navegador. En el conversor se comparó el almacenamiento local y de sesión con el importe aún visible y después de cerrar. Al reabrir, los campos de importe estaban vacíos.

- **Cambio de sentido:** el 15/01/2015, 1.234,56 USD equivalían a 1.460,95 CAD. Tras invertir el par, 1.234,56 CAD equivalían a 1.043,25 USD. El gráfico y el cursor no cambiaron.
- **Fecha de referencia:** durante la reproducción, el diálogo mantuvo la fecha confirmada al abrirse (14/01/2015) y el mismo resultado. Al reabrirlo después de la última sesión del intervalo, mostró el 16/01/2015.

Se comprobaron la reapertura inmediata sin perder el foco, el aviso de importe máximo y el borrado de una cifra anterior si la nueva entrada no es válida. En ambos idiomas se probaron la demora del ZIP, el almacenamiento bloqueado, el retorno del foco desde las seis consultas y una muestra del contraste del texto sobre fondos opacos, sin WebGL y con movimiento reducido. Se revisó el conversor de 320 a 1.440 px y con texto ampliado hasta el 200 %. La prueba de la política de seguridad detectó un estilo en línea generado por Svelte al abrirlo. Se trasladó el ancho del diálogo a CSS y se comprobó la apertura sin infracciones, sin cambiar la política.

El texto al 200 % sacaba la clasificación de la pantalla: ahora el recuento puede ocupar una segunda línea. Se comprobó de 320 a 1.280 px. Al enfocar otra divisa, el trazo temporal perdía contraste sobre el degradado. Antes de incorporar el conversor se midió un mes con las nueve divisas fuera del par. El mínimo calculado en modo claro pasó de 2,65:1 a 4,37:1. La prueba automática exige al menos 3:1 con la superposición más intensa en ambos temas.

En Firefox 162.0.1 (ES 320 px, EN 1.280 px) y WebKitGTK 2.54.3 por software (anchos invertidos) se verificaron once filas, seis accesos, cambio de periodo, curva enfocada, tabla, cinco cifras y una casilla «No calculada» del contraste mensual, enlace, retorno del foco y reflujo al 200 %. En ambos motores, 1.234,56 USD equivalían a 1.782,29 CAD el 18/12/2026. Fueron recorridos parciales, no las 66 pruebas de Chromium. En WebKitGTK se activó la ventana de prueba antes de comprobar el evento de foco.

### Rendimiento en este equipo

En Chromium a 390 × 844 px, la interfaz inicial ocupó 145.497 B en español y 145.326 B en inglés (374.161 y 373.876 B decodificados). Son 1.904 B más por idioma que en la candidata sin conversor. Incluye HTML, CSS, SVG, la fuente utilizada y 103.033 B de JavaScript comprimido. Cumple los [objetivos de interfaz y JS](11-performance-and-benchmarks.md#ep--presupuesto-operativo) de 220 y 150 kB. Se midieron cuerpos, no cabeceras, con gzip local salvo WOFF2 y ZIP.

**Los datos no cumplen el objetivo de 200 kB.** La primera visita recibe 645.319 B de histórico y 615 B de novedades. Se conservan los originales para comprobar su procedencia. Con la base en caché no se retransmitió el histórico en ninguna de las 30 segundas visitas. Al sumar interfaz y datos, la primera carga fue de 791.431 B en español y 791.260 B en inglés.

Prueba local en español con pestaña visible, sin limitar la CPU ni la red: 30 contextos nuevos y una segunda visita por contexto. Abrir, elegir 1M, arrastrar en diez pasos y compartir en un portapapeles de prueba. Tiempos en ms (p50 / p95 por rango más próximo). Apertura: desde la navegación hasta dos cuadros tras aparecer el cursor. Respuesta: desde cada evento de entrada hasta dos llamadas a `requestAnimationFrame` (300 eventos por grupo), no hasta el píxel físico.

| Estado | Apertura | Respuesta del cursor | Máximo observado de memoria JS | Duración de las tareas largas |
|---|---:|---:|---:|---:|
| Frío | 193,2 / 492,8 | 18,4 / 21,6 | 22,13 MB | 88 / 251 |
| Con caché | 129,6 / 342,1 | 18,3 / 20,8 | 32,75 MB | 71 / 200 |

Durante el arrastre no se estimaron cuadros perdidos a 60 Hz a partir de los intervalos entre llamadas a `requestAnimationFrame`. La apertura fue más variable: superó los 300 ms en las seis primeras visitas en frío y las cinco primeras con caché. No se descartaron esas visitas ni se identificó la causa de la diferencia. Se registraron 37 tareas de más de 50 ms en frío y 30 con caché (máximo de 264 ms). La última columna resume esas tareas, no su suma por visita.

En cinco pares adicionales de aperturas instrumentadas, la tarea larga incluyó el procesamiento del histórico y la preparación de la vista: medianas en frío de 53,3 y 52,9 ms, respectivamente. La caché ahorra red, no el trabajo de interpretar los datos. Conviene medirlo en dispositivos físicos antes de decidir si separar ese trabajo del hilo principal.

## Qué no acredita esta auditoría

- La [estrategia de calidad](10-security-and-quality.md) es más amplia que `verify`. TypeScript usa `strict`, no `noUncheckedIndexedAccess` ni `exactOptionalPropertyTypes`. No se ejecutaron ESLint, Prettier, análisis de mutaciones, axe ni Lighthouse. Los contrastes financieros y de navegador adicionales son comprobaciones de esta edición, no pasos automáticos de `verify`.
- No es una certificación WCAG. No se comprobaron todas las combinaciones de color y fondo, simulaciones de visión cromática, lectores de pantalla, Android físico, Safari o iOS. Tampoco hay métricas de campo ni medición del coste de cada fotograma. Las cifras locales no prueban los objetivos de un móvil real.
- El piloto comprueba la restauración A → B → A y el rechazo de entradas inválidas en aislamiento. No se probó un despliegue de 1.0.0, una reversión pública, la propagación mundial de caché, la sincronización remota de copias ni una ejecución programada que incorpore datos nuevos. Revisar el calendario TARGET antes de 2028.
