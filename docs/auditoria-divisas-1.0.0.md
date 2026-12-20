# Divisas 1.0.0 · Auditoría local

**20/12/2026 · MundiFlux · MF11 · MF-FX 1.0.** Esta comprobación corresponde a una compilación local, no a una publicación. Los resultados se refieren a la edición del 18/12/2026; no se extrapolan a otras versiones, fuentes o dispositivos.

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

**Resultado:** 200 pruebas unitarias, 62 de Chromium, sin errores ni avisos de Svelte. Sello de los 48 archivos (1.184.651 B): `6a552eee6cea734dd307c5630f8f7ab354cc60a1b1221898ccc582ad1e35c721`.

El piloto de `e2e/pilot.spec.ts` comprueba en un directorio temporal que reconstruir el sitio conserva el inventario y que cambiar solo una página o añadir una sesión modifica el identificador de SvelteKit. Se sustituyó el reloj de compilación por huellas del programa y los originales. Este identificador no sustituye el sello: por ejemplo, los nombres locales de los ZIP no forman parte de él.

`pnpm audit` detectó [GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98) en `fflate` 0.8.2. Tras actualizar a 0.8.3 no informó de vulnerabilidades conocidas. No se ejecutó un ZIP64 malformado. Se comprobaron los avisos de doce paquetes, la licencia del código, la de la fuente y la ausencia de inventarios o respaldos privados en el sitio.

## Qué se contrastó

### Datos y cálculos

El cálculo independiente lee los originales con `zipfile` y `csv` en Python, sin el lector de MundiFlux. Se comprobaron SHA-256, CRC y fechas. El histórico tiene 7.160 fechas; la intersección MF11 empieza el 01/04/2005 y contiene 5.561 sesiones hasta el 17/12/2026. La novedad del 18/12 suma una. Las 5.562 fechas coinciden con un calendario independiente de lunes a viernes que excluye 1 de enero, Viernes Santo, Lunes de Pascua, 1 de mayo y 25 y 26 de diciembre. No se rellenaron huecos.

Para repetir el contraste usa `Decimal` con 55 cifras y los literales del BCE. Divide cada cotización por la de la primera sesión, con el euro a 1. Divide la media geométrica de los once cocientes por cada cociente y multiplica por 100. Compara el resultado con `levels`. Para cada par ordenado distinto, divide la cotización de destino por la de origen y compara con `exchange`. Tolerancia: `1e-12 + 1e-10 × max(|a|, |b|)`; fechas y redondeos monetarios exactos.

| Comprobación sobre esta edición | Resultado |
|---|---|
| 61.182 niveles MF11 y 611.820 cruces | Error absoluto máximo inferior a 6,72 × 10⁻¹⁴. Se probaron también los intervalos 01–02/09 y 02–07/04 de 2026. El segundo incluye el cierre de Pascua. |
| Análisis a 18/12/2026 | Dispersión, rango intercuartílico, once volatilidades y 363 coeficientes de Pearson en 60, 120 y 252 cambios dentro de tolerancia. |
| Inversión de 10.000 a 12.000 USD | 198 importes coincidentes: seis conceptos, once referencias, compras el 01/04/2005, 06/01/2023 y 17/12/2026. Redondeo final a dos decimales, cero para JPY. |
| [Tres referencias del euro](05a-api-evidence.md#contraste-mensual-del-euro) | Agosto a septiembre de 2026: EUR/SEK +1,90 % nominal y +1,56 % real; MF11 −0,18 % nominal, sin estimación real; BIS −0,26 % y −0,07 %. |
| BIS y COFER | 5.720 niveles y 5.698 factores frente al primer mes del CSV del BIS. Para COFER se cotejaron la suma de las nueve cuotas, el total y la imputación del corte documentado; no se descargó una nueva edición. |

Los cortes de BIS, Eurostat y COFER no se actualizan con la sesión diaria. Las capturas no prueban qué revisión conocía el público en cada fecha histórica. Las [descargas](05-data-sources.md#descargas-de-divisas-en-la-versión-100) se limitan a los originales del BCE. El código no otorga una licencia nueva sobre datos ajenos.

### Navegación y privacidad

Se sirvió `build/` por HTTP local con las cinco cabeceras de `_headers`. Los dos hashes de la política de seguridad coinciden con los scripts de arranque. Chromium visitó ambas rutas con y sin JavaScript: 34 recursos locales distintos, ninguna petición externa ni error HTTP o JavaScript. Sin JavaScript se verificaron las once divisas, metodología, descarga, idioma y reservas. Con JavaScript se comprobaron también la tabla, los 110 cruces, la reproducción, los enlaces al recargar, los diálogos, las 121 celdas de correlación y la carga diferida de BIS y Eurostat.

Al simular una inversión se comprobó que no había peticiones, cambios de URL ni escritura de importes en el almacenamiento del navegador. El formulario se vació al cerrar. En ambos idiomas se probaron también la demora del ZIP, el almacenamiento bloqueado, el foco al volver de las cinco consultas y una muestra del contraste del texto sobre fondos opacos, sin WebGL y con movimiento reducido.

El texto al 200 % sacaba la clasificación de la pantalla: ahora el recuento puede ocupar una segunda línea. Se comprobó de 320 a 1.280 px. Al enfocar otra divisa, el trazo temporal perdía contraste sobre el degradado. En la muestra de un mes con las nueve divisas fuera del par, el mínimo calculado en modo claro pasó de 2,65:1 a 4,37:1. La prueba automática exige al menos 3:1 con la superposición más intensa en ambos temas.

En Firefox 162.0.1 (ES 320 px, EN 1.280 px) y WebKitGTK 2.54.3 por software (anchos invertidos) se verificaron once filas, cinco accesos, cambio de periodo, curva enfocada, tabla, seis resultados del contraste mensual, enlace, retorno del foco y reflujo al 200 %. Fueron recorridos parciales, no las 62 pruebas de Chromium. En WebKitGTK se activó la ventana de prueba antes de comprobar el evento de foco.

### Rendimiento en este equipo

En Chromium a 390 × 844 px, la interfaz inicial ocupó 143.593 B en español y 143.422 B en inglés (367.997 y 367.712 B decodificados). Incluye HTML, CSS, SVG, la fuente utilizada y 101.347 B de JavaScript comprimido. Cumple los [objetivos de interfaz y JS](11-performance-and-benchmarks.md#ep--presupuesto-operativo) de 220 y 150 kB. Se midieron cuerpos, no cabeceras, con gzip local salvo WOFF2 y ZIP.

**Los datos no cumplen el objetivo de 200 kB.** La primera visita recibe 645.319 B de histórico y 615 B de novedades. Se conservan los originales para comprobar su procedencia. Con la base en caché no se retransmitió el histórico en ninguna de las 30 segundas visitas. Al sumar interfaz y datos, la primera carga en español fue de 789.527 B.

Prueba local en español con pestaña visible, sin limitar la CPU ni la red: 30 contextos nuevos y una segunda visita por contexto. Abrir, elegir 1M, arrastrar en diez pasos y compartir en un portapapeles de prueba. Tiempos en ms (p50 / p95 por rango más próximo). Apertura: desde la navegación hasta dos cuadros tras aparecer el cursor. Respuesta: desde cada evento de entrada hasta dos llamadas a `requestAnimationFrame` (300 eventos por grupo), no hasta el píxel físico.

| Estado | Apertura | Respuesta del cursor | Máximo observado de memoria JS | Tarea larga por visita |
|---|---:|---:|---:|---:|
| Frío | 178,7 / 208,8 | 18,0 / 18,8 | 21,48 MB | 84 / 103 |
| Con caché | 123,6 / 146,8 | 17,9 / 18,9 | 32,86 MB | 68 / 83 |

Durante el arrastre no se estimaron cuadros perdidos a 60 Hz a partir de los intervalos entre llamadas a `requestAnimationFrame`. Sí hubo una tarea de más de 50 ms por visita (máximo 109 ms). En cinco pares de aperturas instrumentadas, esa tarea incluyó el procesamiento del histórico y la preparación de la vista: medianas en frío de 43 y 40 ms, respectivamente. La caché ahorra red, no el trabajo de interpretar los datos. Conviene medirlo en dispositivos físicos antes de decidir si separar ese trabajo del hilo principal.

## Qué no acredita esta auditoría

- La [estrategia de calidad](10-security-and-quality.md) es más amplia que `verify`. TypeScript usa `strict`, no `noUncheckedIndexedAccess` ni `exactOptionalPropertyTypes`. No se ejecutaron ESLint, Prettier, análisis de mutaciones, axe ni Lighthouse. Los contrastes financieros y de navegador adicionales son comprobaciones de esta edición, no pasos automáticos de `verify`.
- No es una certificación WCAG. No se comprobaron todas las combinaciones de color y fondo, simulaciones de visión cromática, lectores de pantalla, Android físico, Safari o iOS. Tampoco hay métricas de campo ni medición del coste de cada fotograma. Las cifras locales no prueban los objetivos de un móvil real.
- El piloto comprueba la restauración A → B → A y el rechazo de entradas inválidas en aislamiento. No se probó un despliegue de 1.0.0, una reversión pública, la propagación mundial de caché, la sincronización remota de copias ni una ejecución programada que incorpore datos nuevos. Revisar el calendario TARGET antes de 2028.
