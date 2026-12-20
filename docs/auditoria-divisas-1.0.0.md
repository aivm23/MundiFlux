# Divisas 1.0.0 · Auditoría local

**20–21/12/2026 · MundiFlux · MF11 · MF-FX 1.0.** Se auditó la candidata local `a4d315242bb8ac315eb0e9c988bcb6b5fab806f8` antes del despliegue, con datos del BCE hasta el 18/12/2026. Pasaron las 279 pruebas. Se comprobó que las seis consultas son independientes del gráfico y se probaron los calendarios diario y mensual y los 110 pares del simulador. **Los originales del BCE superan el presupuesto de datos** y la apertura todavía genera tareas largas.

## Cómo repetir la verificación del sitio

Usa dos copias limpias del commit indicado en Linux, Node 24.16.0, pnpm 12.18.0 y Chromium 159.0.8154.58. Se comprobó que una instalación limpia reproducía los 50 archivos, sin diferencias de contenido.

Si la huella de la edición activa coincide con la de la tabla, recupera los originales desde **Metodología**. Si no, necesitas una copia conservada de ambos ZIP. El mantenedor puede obtenerlos del directorio `build/` del [respaldo completo](desarrollo-y-publicacion.md#publicar-una-versión) de esa versión, tras cotejarlo con GitHub Deployments. El histórico está en `_app/immutable/assets/eurofxref-hist.*.zip` y las novedades en la raíz de `build/`. Colócalos en las rutas de la tabla y verifica sus huellas. Git no contiene los ZIP y `pnpm data` no recupera un corte anterior.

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

**Resultado:** 206 pruebas unitarias y 73 de Chromium, sin errores ni avisos de Svelte. Sello de los 50 archivos (1.198.700 B): `f459933cfc59dbbc43669e9fc3ae38e087af0394c6ad032448c0897596d0f335`.

El piloto de `e2e/pilot.spec.ts` comprueba en un directorio temporal que reconstruir el sitio conserva el inventario y que cambiar solo una página o añadir una sesión modifica el identificador de SvelteKit. Se sustituyó el reloj de compilación por huellas del programa (60 archivos en esta versión) y de los dos originales. Este identificador no sustituye el sello: por ejemplo, los nombres locales de los ZIP no forman parte de él.

`pnpm audit` detectó [GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98) en `fflate` 0.8.2. Tras actualizar a 0.8.3 no informó de vulnerabilidades conocidas. Se conservó el archivo de bloqueo de esa comprobación; el resultado describe ese análisis, no una consulta permanente de avisos. No se ejecutó un ZIP64 malformado. Se comprobaron los avisos de doce paquetes, la licencia del código, la de la fuente y la ausencia de inventarios o respaldos privados en el sitio.

## Qué se contrastó

### Datos y cálculos

El cálculo independiente lee los originales con `zipfile` y `csv` en Python, sin el lector de MundiFlux. Se comprobaron SHA-256, CRC y fechas. El histórico tiene 7.160 fechas; la intersección MF11 empieza el 01/04/2005 y contiene 5.561 sesiones hasta el 17/12/2026. La novedad del 18/12 suma una. Las 5.562 fechas coinciden con un calendario independiente de lunes a viernes que excluye 1 de enero, Viernes Santo, Lunes de Pascua, 1 de mayo y 25 y 26 de diciembre. No se rellenaron huecos.

Para repetir el contraste usa `Decimal` con 55 cifras y los literales del BCE. Divide cada cotización por la de la primera sesión, con el euro a 1. Divide la media geométrica de los once cocientes por cada cociente y multiplica por 100. Compara el resultado con `levels`. Para cada par ordenado distinto, divide la cotización de destino por la de origen y compara con `exchange`. Tolerancia: `1e-12 + 1e-10 × max(|a|, |b|)`; fechas y redondeos monetarios exactos.

| Comprobación sobre esta edición | Resultado |
|---|---|
| 61.182 niveles MF11 y 611.820 cruces | Error absoluto máximo inferior a 6,72 × 10⁻¹⁴. Se probaron también los intervalos 01–02/09 y 02–07/04 de 2026. El segundo incluye el cierre de Pascua. |
| Análisis a 18/12/2026 | Dispersión, rango intercuartílico, once volatilidades y 363 coeficientes de Pearson en 60, 120 y 252 cambios dentro de tolerancia. |
| Inversión de 10.000 a 12.000 unidades | En 110 pares y tres compras (01/04/2005, 06/01/2023 y 17/12/2026), coincidieron los 1.980 importes y los 660 porcentajes de rendimiento o compensación. Para cada sesión se divide la cotización de liquidación por la de inversión. Se resta antes de redondear. Los importes se presentan al céntimo o al yen entero para JPY; las tasas se redondean a cuatro decimales antes de expresarlas como porcentaje. |
| Conversor de importes | 1.650 resultados exactos: 110 pares × tres sesiones (01/04/2005, 15/01/2015 y 17/12/2026) × cinco importes (`0`, `0.01`, `1`, `1234,56` y `90071992547409.91`). Multiplica por la cotización de destino y divide por la de origen antes de redondear con `ROUND_HALF_UP` a dos decimales o a unidades para JPY. |
| [Tres referencias del euro](05a-api-evidence.md#contraste-mensual-del-euro) | Agosto a septiembre de 2026: EUR/SEK +1,90 % nominal y +1,56 % real; MF11 −0,18 % nominal, sin estimación real; BIS −0,26 % y −0,07 %. |
| BIS y COFER | 5.720 niveles y 5.698 factores frente al primer mes del CSV del BIS. Para COFER se cotejaron la suma de las nueve cuotas, el total y la imputación del corte documentado; no se descargó una nueva edición. |

En Chromium se cotejaron con `Decimal` seis importes visibles por par para la compra efectiva del 06/01/2023: coste, valor a cambio fijo, venta, resultado del activo, efecto de la divisa y resultado total. Coincidieron los 660. Al retirar la lógica específica de USD del simulador, se conservaron los resultados de las 55.620 valoraciones desde USD (5.562 sesiones × diez destinos distintos). También se mantuvieron los dos escenarios de cartera 60/40, que usan tipos numéricos en vez de cotizaciones del BCE.

Los cortes de BIS, Eurostat y COFER no se actualizan con la sesión diaria. Las capturas no prueban qué revisión conocía el público en cada fecha histórica. Las [descargas](05-data-sources.md#descargas-de-divisas-en-la-versión-100) se limitan a los originales del BCE. El código no otorga una licencia nueva sobre datos ajenos.

### Navegación y privacidad

Se sirvió `build/` por HTTP local con las cinco cabeceras de `_headers`. Los dos hashes de la política de seguridad coinciden con los scripts de arranque. Chromium visitó ambas rutas con y sin JavaScript: 36 recursos locales distintos, ninguna petición externa ni error HTTP o JavaScript. Sin JavaScript se verificaron las once divisas, metodología, descarga, idioma y reservas. Con JavaScript se comprobaron también la tabla, los 110 cruces, la reproducción, los enlaces al recargar, los diálogos, las 121 celdas de correlación y la carga diferida de BIS y Eurostat.

**Las seis consultas son independientes del gráfico.** Con los datos verificados, se mantuvieron las seis tarjetas después de filtrar fechas, mover el cursor y abrir un enlace de comparación incompatible. Abrirlas y cerrarlas no cambió el enlace ni la selección. La reproducción siguió su curso sin trasladar fechas al conversor.

- **Conversor.** Se abre en EUR → USD el 18/12/2026, incluso al reproducir enero de 2015. Al elegir el 06/01/2023, los 100 EUR introducidos se conservaron y el resultado fue 105,00 USD. Al reabrir volvió al último registro. Se rechazó el 17/01/2015, sin sesión. También se comprobaron el aviso de importe máximo y la retirada del resultado anterior al introducir un valor no válido. El día 15, 1.234,56 USD equivalían a 1.460,95 CAD; tras invertir el par, 1.234,56 CAD equivalían a 1.043,25 USD.
- **Simulador.** Se abre en USD → EUR. Cada moneda de inversión ofrece diez liquidaciones distintas. La compra solicitada el domingo 08/01/2023 conservó esa fecha e indicó que se usaba la referencia del viernes 6. Volver a confirmar el día mantuvo la valoración. Con un valor actual de 12.000 GBP, la venta estimada el 18/12/2026 fue de 161.864,00 SEK o 14.345,83 EUR. Cambiar la liquidación recalculó sin borrar importes. Cambiar la inversión los vació, con aviso previo, sin perder la fecha.
- **Privacidad.** Con los importes visibles y después de cerrar, el almacenamiento local y de sesión no cambió. No se observaron solicitudes ni cambios de URL por introducirlos. En ambos formularios se comprobó la reapertura inmediata, antes del evento de cierre anterior: campos vacíos y foco en la nueva consulta. El ancho de los diálogos se define en CSS para evitar el estilo en línea que infringía la política de seguridad al abrir el conversor; no se relajó la política.

### Calendario, listas y accesibilidad

El gráfico, el conversor, el simulador y el BIS comparten el editor, no las reglas de fecha. El gráfico exige dos sesiones distintas; el conversor, una referencia del día; la compra solo retrocede por cierres conocidos. El BIS acepta dos meses publicados y ordenados entre abril de 2005 y noviembre de 2026. No ofrece días ficticios.

- **Teclado y pantalla.** Se probaron entrada manual, flechas, confirmación, cancelación, Escape, clic exterior y retorno de foco. Tab llega a la cuadrícula de cada extremo sin modificar el otro. Se comprobaron ocho vistas diarias y seis mensuales entre 320 y 1.440 px. A 320 px con texto al 200 %, la captura de Chromium muestra «septiembre de 2026» completo. La medición automática del texto por sí sola no detectaría el espacio reservado por un control nativo.
- **Monedas.** Un único componente de selección sirve al gráfico, al conversor, al simulador y a la fila móvil de correlaciones. Usa `<select>` y conserva el menú del sistema donde no se admite `appearance: base-select`. En Chromium se probaron 23 aperturas del menú personalizado en cinco configuraciones. Se verificaron la selección, el cierre del menú sin cerrar el diálogo y el acceso a NOK al final de la lista al 200 %. El navegador calcula la altura disponible. Se comprobó el foco de ambos selectores de inversión y de correlaciones en colores forzados claros y oscuros.
- **Lectura ampliada.** Se adaptaron la clasificación y las cabeceras del análisis. Al calcular, el foco permanece en la región del resultado y se muestra la venta en vez del centro del desglose. En 320 × 740 px al 200 %, la venta en SEK del ejemplo se leyó en una línea en ambos idiomas. Con el importe máximo de entrada, los importes en SEK y JPY se dividieron entre grupos de miles, sin desplazamiento horizontal.
- **Contraste y carga.** Diez configuraciones de idioma, ancho, ampliación y tema cubrieron los diálogos, el foco y una muestra de texto sobre fondos opacos. Se probaron movimiento reducido, demora del ZIP y almacenamiento bloqueado. En la vista de un mes se enfocaron las nueve divisas fuera del par. Entre las tres curvas, el menor contraste calculado en la muestra fue de 3,093:1 en claro y 4,572:1 en oscuro, frente al umbral de 3:1.

En Firefox 162.0.1 (ES 320 px, EN 1.280 px) y WebKitGTK 2.54.3 por software (anchos invertidos) se verificaron once filas, seis accesos, cambio de periodo, curva, tabla, comparación mensual, nombres y opciones de moneda, conversión, inversión, foco y reflujo al 200 %. Firefox presentó el mes como texto. En WebKitGTK se comprobó que cerrar el calendario ya no ensancha el conversor: el límite se aplica al envoltorio del selector. Fueron recorridos parciales, no las 73 pruebas de Chromium ni una prueba manual de los menús del sistema operativo.

### Rendimiento en este equipo

En Chromium a 390 × 844 px, la interfaz inicial ocupó 148.963 B en español y 148.794 B en inglés (382.018 y 381.733 B decodificados). Incluye HTML, CSS, SVG, la fuente utilizada y 105.471 B de JavaScript comprimido. Cumple los [objetivos de interfaz y JS](11-performance-and-benchmarks.md#ep--presupuesto-operativo) de 220 y 150 kB. Se midieron los cuerpos de los recursos solicitados al abrir, no todo el inventario ni las cabeceras, con gzip local salvo WOFF2 y ZIP.

**Los datos no cumplen el objetivo de 200 kB.** La primera visita recibe 645.319 B de histórico y 615 B de novedades. Se conservan los originales para comprobar su procedencia. Al sumar interfaz y datos, la primera carga fue de 794.897 B en español y 794.728 B en inglés. Con la base en caché no se retransmitió el histórico en ninguna de las 30 segundas visitas. Para los dos ZIP juntos, `transferSize` (incluidas las cabeceras estimadas por el navegador) fue de 646.534 B en frío y 915 B con caché.

Prueba local en español con pestaña visible, sin limitar la CPU ni la red: 30 contextos nuevos y una segunda visita por contexto. Abrir, elegir 1M, arrastrar en diez pasos y compartir en un portapapeles de prueba. Tiempos en ms (p50 / p95 por rango más próximo). Apertura: desde la navegación hasta dos cuadros tras aparecer el cursor. Respuesta: desde cada evento de entrada hasta dos llamadas a `requestAnimationFrame` (300 eventos por grupo), no hasta el píxel físico.

| Estado | Apertura | Respuesta del cursor | Máximo observado de memoria JS | Duración de las tareas largas |
|---|---:|---:|---:|---:|
| Frío | 185,5 / 445,7 | 18,4 / 20,4 | 21,49 MB | 90 / 223 |
| Con caché | 132,5 / 332,3 | 18,2 / 20,2 | 32,88 MB | 70 / 190 |

Durante el arrastre no se estimaron cuadros perdidos a 60 Hz a partir de los intervalos entre llamadas a `requestAnimationFrame`. La apertura superó los 300 ms en cuatro visitas de cada grupo. Se conservaron todas las mediciones, sin atribuir la variación a una causa no comprobada. Se registraron 33 tareas de más de 50 ms en frío y 30 con caché (máximos de 233 y 192 ms). La última columna resume esas tareas, no su suma por visita.

En cinco pares adicionales de aperturas instrumentadas, la lectura del histórico coincidió con una tarea larga en las diez visitas. Medianas en frío y con caché: 0,6 y 0,6 ms para comprobar la huella del histórico, 45,0 y 42,5 ms para procesarlo y 47,4 y 28,3 ms para preparar la vista. La caché ahorra red, no el trabajo de interpretar los datos. Conviene medirlo en dispositivos físicos antes de decidir si separar ese trabajo del hilo principal.

## Qué no acredita esta auditoría

- La [estrategia de calidad](10-security-and-quality.md) es más amplia que `verify`. TypeScript usa `strict`, no `noUncheckedIndexedAccess` ni `exactOptionalPropertyTypes`. No se ejecutaron ESLint, Prettier, análisis de mutaciones, axe ni Lighthouse. Los contrastes financieros y de navegador adicionales son comprobaciones de esta edición, no pasos automáticos de `verify`.
- No es una certificación WCAG. No se comprobaron todas las combinaciones de color y fondo, simulaciones de visión cromática, lectores de pantalla, Android físico, Safari o iOS. Tampoco hay métricas de campo ni medición del coste de cada fotograma. Las cifras locales no prueban los objetivos de un móvil real.
- El piloto comprueba la restauración A → B → A y el rechazo de entradas inválidas en aislamiento. No se probó un despliegue de 1.0.0, una reversión pública, la propagación mundial de caché, la sincronización remota de copias ni una ejecución programada que incorpore datos nuevos. Revisar el calendario TARGET antes de 2028.
