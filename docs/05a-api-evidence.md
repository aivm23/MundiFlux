# 05a · Bitácora reproducible de lectura

**17-12-2026 UTC, salvo donde se indica otra fecha.** GET de lectura sin claves, cookies de cuenta ni registros. Los ejemplos son **extractos** de respuestas recibidas, no ficheros íntegros ni resultados garantizados. Una ruta HTTP 200 no acredita datos: se comprobaron también estructura y muestra. Las URL son literales; repetir individualmente en una terminal con `curl -g -sS -i 'URL'` (comillas simples para proteger `&` y `$`; solicitar el ZIP como binario, no imprimirlo). La negociación HTTP puede variar entre clientes. [Evaluación y derechos](05-data-sources.md).

## BCE: fuente candidata

```text
https://data-api.ecb.europa.eu/service/data/EXR/D.USD+CHF.EUR.SP00.A?startPeriod=2024-01-02&endPeriod=2024-01-03&format=csvdata
https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml
https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip
https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml
```

REST: **503**, `text/html`, título `Security Check`. No se eludió la verificación. XML diario: **200**, `Cube time='2026-12-17'`, `currency='USD' rate='1.0711'`. ZIP: **200**, [huella, límites, cobertura y código Python](11-performance-and-benchmarks.md). XML histórico: **200**, solo se inspeccionó el comienzo (lectura limitada a 8 MB); sin prueba de paridad íntegra. Proyección del CSV del ZIP en orden creciente, no del REST:

```csv
Date,USD,CHF,CAD
2024-01-02,1.0956,0.9305,1.4565
2024-01-03,1.0919,0.9322,1.4574
```

El CSV original está en orden inverso, con `N/A` y delimitador final. Leer por nombres y validar el encabezado; no confundir el campo final vacío con una moneda. `USD→CHF = 0.9305 / 1.0956`; `CHF→EUR` cambia por un factor `0.9305 / 0.9322`. Al proyectar el ejemplo se modifican columnas y orden, no cifras. No inferir `published_at` de `Date`.

## BIS e IMF: dos contratos SDMX diferentes

```text
https://stats.bis.org/api/v2/data/dataflow/BIS/WS_EER/~/M.R.B.CH?startPeriod=2024-01&endPeriod=2024-02&format=csv
https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/ER
https://api.imf.org/external/sdmx/3.0/structure/datastructure/IMF.STA/DSD_ER_PUB/4.0.0
https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/ER/4.0.1/CHE.*.*.M?c%5BTIME_PERIOD%5D=eq:2024-01
```

- BIS, **200** CSV: `M,R,B,CH,882,,A,Switzerland - Real - Broad (64 economies),2024-01,103.73,A,F,` y febrero `102.39`. `FREQ=M`, `EER_TYPE=R`, `EER_BASKET=B`, `REF_AREA=CH`, `OBS_STATUS=A`. Conservar código de unidad `882` y verificar su lista; índice, no CHF/EUR. Cambio en febrero `102.39/103.73−1 ≈ −1,29 %`. En consultas de profundidad se observó una diferencia entre el número de economías de la etiqueta estrecha y el resumen del portal; no fijarlo en la interfaz por intuición.
- FMI, **200** en estructura y datos. El flujo ER 4.0.1 apunta a DSD 4.0.0; no tienen que coincidir. XML de datos: `COUNTRY="CHE" INDICATOR="EUR_XDC" TYPE_OF_TRANSFORMATION="EOP_RT" FREQUENCY="M"` y `OBS_VALUE="1.069376060667329" TIME_PERIOD="2024-M01"`. Para `PA_RT`, `1.067606299503771`. Normalizar a periodo `2024-01`, **dos** series de fin y media, no duplicados. Con `CH.*.*.M` o `CHE...M` hubo `DataSet` vacío aunque HTTP 200. Validar número de series y lista de países. Una muestra puntual no autoriza ingestión masiva.

## BIS: tipos efectivos y precios de las once economías

**Lectura del 19-12-2026 UTC.** El último mes común con los 33 niveles es **septiembre de 2026**. Los tipos efectivos llegan a noviembre, pero no todos los IPC. Esta consulta permite comparar la historia tal como se veía al descargarla, no reconstruir lo que se sabía en cada fecha.

### Consultas y cobertura

Dos GET al BIS, HTTP 200 CSV. Se pidió desde abril de 2005, primer mes de la serie diaria MF11, hasta diciembre de 2026 inclusive. `c[TIME_PERIOD]` filtra el mes de referencia, no la fecha de publicación.

```text
https://stats.bis.org/api/v2/data/dataflow/BIS/WS_EER/~/M.N+R.B.AU+CA+CH+CN+GB+JP+NO+NZ+SE+US+XM?c%5BTIME_PERIOD%5D=ge:2005-04%2Ble:2026-12&format=csv
https://stats.bis.org/api/v2/data/dataflow/BIS/WS_LONG_CPI/~/M.AU+CA+CH+CN+GB+JP+NO+NZ+SE+US+XM.628?c%5BTIME_PERIOD%5D=ge:2005-04%2Ble:2026-12&format=csv
```

Correspondencia `REF_AREA` → divisa: `AU→AUD`, `CA→CAD`, `CH→CHF`, `CN→CNY`, `GB→GBP`, `JP→JPY`, `NO→NOK`, `NZ→NZD`, `SE→SEK`, `US→USD`, `XM→EUR`. `XM` representa la zona euro agregada; su tipo efectivo excluye el comercio interno de la zona.

| Serie mensual del BIS | Áreas | Desde | Hasta | Filas | Niveles positivos y finitos |
|---|---|---|---|---:|---:|
| Nominal `M.N.B.<área>` y real `M.R.B.<área>` | Las 11 | 2005-04 | 2026-11 | 5.720 | 5.720 |
| IPC `M.<área>.628` | CA, CH, CN, GB, NO, SE, XM | 2005-04 | 2026-10 | 1.813 | 1.813 |
| IPC `M.US.628` | US | 2005-04 | 2026-10 | 259 | 258 |
| IPC `M.<área>.628` | AU, JP, NZ | 2005-04 | 2026-09 | 774 | 774 |

Para repetir el recuento, agrupar por clave de serie y comprobar que cada `TIME_PERIOD` aparece una sola vez entre los extremos indicados. En ese intervalo no faltaron filas ni hubo duplicados. Al contar **solo los meses con valor en las 33 series** quedan **257 de 258** entre abril de 2005 y septiembre de 2026.

- **Estados Unidos:** `M,US,628,0,,,,,,2025-10,NaN,F,,M`. El [BLS](https://www.bls.gov/cpi/additional-resources/2025-federal-government-shutdown-impact-cpi-faq.htm) no pudo recoger los datos de encuesta ni publicó el boletín de octubre de 2025 (pregunta 2, consultada en la web; el cliente Python recibió HTTP 403). Conservar la ausencia en la serie del BIS sin sustituirla por cero, arrastre ni interpolación propia. El [estado del BIS](https://stats.bis.org/api/v2/structure/codelist/BIS/CL_OBS_STATUS/1.0?format=sdmx-2.1) es `M` en esa fila y `A` (valor normal) en las demás. `A` no certifica que sea una primera publicación.
- **Australia y Nueva Zelanda:** la [documentación del BIS del 24-09-2026](https://www.bis.org/pages/statistics/cp-long-series-documentation.pdf) indica interpolación de datos trimestrales. En las dos series los tres meses de cada uno de los 86 trimestres dieron el mismo nivel. La frecuencia `M` no implica doce mediciones independientes. Esto describe las series del BIS, no toda la oferta nacional: el [ABS](https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia/oct-2025) ya publicó un IPC mensual completo para octubre de 2025.

Los [tipos efectivos del BIS](https://data.bis.org/topics/EER) seleccionados usan la cesta amplia (64 economías), con pesos trienales del comercio manufacturero que consideran la competencia en terceros mercados. Una subida indica apreciación, no sobrevaloración. El nominal (NEER) y el real ajustado por precios relativos (REER) son índices `882` (2020=100), no cruces bilaterales ni MF11. Para [precios](https://data.bis.org/topics/CPI) se pidió el nivel `628` (2010=100), no la tasa interanual `771` ([unidades](https://stats.bis.org/api/v2/structure/codelist/BIS/CL_BIS_UNIT/1.0)). La existencia de un REER no revela qué precios se estimaron ni permite completar un IPC ausente.

### Qué se podía conocer en cada fecha

El [calendario del BIS](https://data.bis.org/release-calendar) indica fechas límite por categoría, no el instante de difusión de cada valor. Para **septiembre, octubre y noviembre de 2026**, respectivamente, figuraban el **22/10, 19/11 y 17/12** para tipos efectivos mensuales y el **29/10, 26/11 y 23/12** para precios. La última fecha era futura al consultar. Aunque octubre de precios figuraba en el calendario, tres áreas aún terminaban en septiembre.

La [especificación de la API v2](https://stats.bis.org/api-doc/v2/bis-stats-api-latest.yaml) documenta `updatedAfter` para cambios desde una consulta anterior, no para recuperar el estado anterior. No declara `asOf` ni `includeHistory` en la consulta de datos. Prueba con el IPC de la zona euro:

```text
https://stats.bis.org/api/v2/data/dataflow/BIS/WS_LONG_CPI/~/M.XM.628?c%5BTIME_PERIOD%5D=ge:2024-02%2Ble:2024-02&format=csv
```

La consulta devolvió una sola fila de febrero de 2024 con `133.54`. Añadir por separado `&asOf=2020-01-01T00%3A00%3A00Z` o `&includeHistory=true` produjo la misma respuesta, aunque el corte de 2020 era anterior al propio mes. **No se acreditó un archivo de revisiones por observación.**

En el [piloto local](../src/lib/prices.ts) se usó la recepción del CSV de precios como primera captura del ensayo, sin asignar una fecha de publicación. Para los 2.845 niveles válidos, `knownLevel` devolvió ausencia un milisegundo antes y el nivel en la captura. Sin edición publicada por MundiFlux, la perspectiva de la aplicación siguió sin valor. Véanse los [criterios de disponibilidad](06-data-engineering.md#dos-relojes-más-el-momento-de-disponibilidad).

Huellas SHA-256 de los cuerpos recibidos el 19-12-2026, antes de interpretar el CSV. Sustituir el filtro `c[...]` por `startPeriod=2005-04&endPeriod=2026-12` dio las mismas huellas en esta lectura. Una consulta posterior puede cambiar.

| Flujo | Recepción UTC | Bytes | SHA-256 |
|---|---|---:|---|
| `WS_EER` | 22:47:57.466 | 438.353 | `6d27ecfa60c527c2037ebe35fe9097678662cabed22e23c6bfbacc6b75a70842` |
| `WS_LONG_CPI` | 22:47:56.782 | 111.815 | `8b2bf491ddef69f58a21e6a9c2a631ab076624d6f91a360d2fda748b39947264` |

Fuente: [BIS](https://data.bis.org/help/legal). Recuentos y comprobaciones propios; las traducciones no son oficiales del BIS.

## Otros bancos centrales y agregadores

```text
https://www.federalreserve.gov/releases/h10/hist/dat00_eu.htm
https://www.federalreserve.gov/releases/h10/current/
https://api.stlouisfed.org/fred/series/observations?series_id=DEXUSEU&file_type=json&limit=1
https://data.snb.ch/api/cube/devkum/dimensions/en
https://data.snb.ch/api/cube/devkum/data/csv/en?fromDate=2024-01&toDate=2024-02
https://www.bankofcanada.ca/valet/observations/FXEURCAD/json?start_date=2024-01-02&end_date=2024-01-03
https://api.frankfurter.dev/v1/2024-01-02?base=EUR&symbols=USD,CHF
https://api.frankfurter.dev/v2/rates?date=2024-01-02&base=EUR&quotes=USD,CHF&providers=ECB
```

| Resultado | Transformación o límite |
|---|---|
| Board: histórico 200 HTML; `current/` 403 en cliente Python. | No fue una descarga DDP validada. Extraer la unidad de cada serie antes de formar un panel USD. |
| FRED: 400 `Variable api_key is not set.` | Prueba negativa de acceso, no de valores. No pasar claves a la web ni a ejemplos. |
| BNS: 200 JSON de dimensiones, 200 CSV con BOM y preámbulo. `"2024-01";"M0";"EUR1";"0.93645"` y `"NOK100";"8.2532"`. | M0 = media mensual, M1 = fin. Para NOK dividir 8,2532 entre 100 → 0,082532 CHF por unidad de NOK: `NOK/CHF = 0.082532`. Fecha del cubo aparte. |
| Canadá: 200, `{"d":"2024-01-02","FXEURCAD":{"v":"1.4584"}}`. | Parsear decimal, CAD por EUR. BCE daba 1,4565 esa fecha; metodologías distintas, no prueba de corrupción. |
| Frankfurter: 200 en ambas; v1 `"rates":{"CHF":0.9305,"USD":1.0956}`; v2 `{"date":"2024-01-02","base":"EUR","quote":"CHF","rate":0.9305}` y análogo USD. | v2 normaliza filas, v1 requiere desplegar claves. La coincidencia con el BCE no valida la mezcla predeterminada de v2. |

## Precios

```text
https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?geo=DE&coicop=CP00&time=2024-01
https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=DE&time=2026-01&unit=I25&coicop18=TOTAL
https://sdmx.oecd.org/public/rest/v1/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/CHE.M.CPI.PA._T.N.GY?startPeriod=2024-01&endPeriod=2024-02&format=csvfile
https://api.worldbank.org/v2/country/CH/indicator/FP.CPI.TOTL?date=2023:2024&format=json
https://api.worldbank.org/v2/country/CHE/indicator/FP.CPI.TOTL?format=json&per_page=2
```

- Eurostat, **200** en ambas. Antigua: `value:{"0":3.1}`, unidad `RCH_A`, variación interanual en %. Nueva: `id:["freq","unit","coicop18","geo","time"]`, `size:[1,1,1,1,1]`, `value:{"0":100.56}`; nivel 2025=100. Leer `dimension.*.category.index` y el orden de `id` antes de descomponer el índice lineal. La combinación nueva con `coicop18=CP00` dio **200 pero 0 categorías**, no inflación nula.
- OCDE: **403** de verificación; no consta que la clave de dimensiones sea correcta. WDI: expiraron las lecturas con límites de 18 y 36 segundos; otra consulta web acotada se abortó. Ni datos ni disponibilidad comprobados; no deducir indisponibilidad global. Revalidar desde la futura red de ejecución respetando las normas del organismo.

### Eurostat: tres valores del mismo mes

**Lectura del 19-12-2026 UTC.** Contraste independiente del BIS. IPCA de septiembre de 2026 para la zona euro (`EA`), conjunto de bienes y servicios (`TOTAL`), nivel 2025=100 (`I25`).

```text
https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_fpd?geo=EA&coicop18=TOTAL&unit=I25&time=2026-09
https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&coicop18=TOTAL&unit=I25&time=2026-09
```

| Consulta | Nivel | Evidencia temporal |
|---|---:|---|
| Primera publicación `prc_hicp_fpd`, avance `FLS` (estimación `e`) | 104,30 | [Comunicado del 02/10](https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-02102026-ap) |
| Primera publicación completa `prc_hicp_fpd`, `FIN` | 104,31 | [Comunicado del 16/10](https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-16102026-ap) |
| Serie vigente `prc_hicp_minr` | 104,32 | Comprobada el 19/12 a las 23:09:48.437 UTC |

Leer `dimension.release.category.index`: `FIN` ocupa la posición 0 y `FLS` la 1, no el orden cronológico. Ambos conjuntos marcaban la misma actualización general del 17/12. La [nota de revisión del 18/11](https://ec.europa.eu/eurostat/web/hicp/information-data) describe cambios en Alemania y en agregados energéticos, pero no fecha explícitamente el cambio del índice total de la zona euro a 104,32.

Para ensayar los cortes de `knownLevel` se usaron **límites de prueba**, no horas oficiales del índice: las 00:00 UTC del día siguiente a cada comunicado y la captura de la serie vigente. Un milisegundo antes y justo en cada límite se obtuvo, respectivamente, `sin dato → 104,30`, `104,30 → 104,31` y `104,31 → 104,32`, incluso al invertir el orden de entrada. Estas fechas no acreditan cuándo el BIS difundió su propio índice.

La [prueba sin conexión](../tests/prices.test.ts) conserva las tres cifras. Usa la captura del 19/12 a las 23:09:47.565 UTC para `FLS` y `FIN`, y simula su difusión en los dos límites de octubre. Para 104,32 no supone ninguna fecha de publicación. En los seis cortes la perspectiva de MundiFlux no devuelve un valor: el ensayo no asigna una fecha de publicación propia a estos IPCA.

### Eurostat: del tipo nominal al real bilateral

**De agosto a septiembre de 2026, el euro se apreció un 1,90 % frente a la corona sueca y un 1,56 % en términos reales.** El IPCA aumentó más en Suecia que en la zona euro (0,95 % frente a 0,61 %). La comparación usa dos meses completos y los índices generales armonizados de ambas economías. No mide el tipo efectivo frente a una cesta comercial.

| Serie de Eurostat | Agosto | Septiembre | Captura del ensayo (UTC, 20/12/2026) |
|---|---:|---:|---|
| [SEK por EUR](https://ec.europa.eu/eurostat/databrowser/view/ert_bil_eur_m/default/table?lang=en), `AVG`, `NAC` | 11,0232 | 11,2329 | 07:48:05.615 |
| [IPCA](https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table?lang=en) zona euro `EA` | 103,69 | 104,32 | 07:48:06.347 |
| IPCA Suecia `SE` | 100,52 | 101,47 | 07:48:06.347 |

Consultas del 20/12/2026:

```text
https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/ert_bil_eur_m?currency=SEK&statinfo=AVG&sinceTimePeriod=2026-08&untilTimePeriod=2026-09
https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&geo=SE&coicop18=TOTAL&unit=I25&sinceTimePeriod=2026-08&untilTimePeriod=2026-09
```

- **Cambio.** Son [promedios mensuales](https://ec.europa.eu/eurostat/cache/metadata/en/ert_bil_eur_esms.htm), no cotizaciones de cierre. Las medias aritméticas de las referencias del BCE (21 en agosto y 22 en septiembre) coinciden con los promedios de Eurostat a cuatro decimales.
- **Precios.** Los códigos `TOTAL` e `I25` identifican el índice general con base 2025=100, [sin ajuste estacional](https://ec.europa.eu/eurostat/cache/metadata/en/prc_hicp_esms.htm#adjustment). Se conserva la primera captura de 104,32 del 19/12; la nueva lectura no retrasa su disponibilidad.
- **Cálculo.** Con los niveles publicados, `11,2329 / 11,0232 − 1` da la variación nominal. La real es `(11,2329 × 104,32 × 100,52) / (11,0232 × 103,69 × 101,47) − 1`. Se contrastaron ambas con aritmética decimal de 50 cifras, sin redondear los factores intermedios.
- **Disponibilidad.** Un milisegundo antes de la última captura necesaria no hay cálculo. A las 07:48:06.347 UTC ya se reúnen los seis niveles en el piloto. Es un límite conservador del ensayo, no la fecha de difusión oficial ni de publicación en MundiFlux.

Fuente de los extractos: Eurostat, [primeras publicaciones del IPCA](https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_fpd/default/table?lang=en), IPCA mensual y tipos de cambio, consultas del 19 y 20/12/2026. [Condiciones de reutilización](https://ec.europa.eu/eurostat/help/copyright-notice). MundiFlux selecciona los datos y calcula las variaciones; Eurostat no es responsable de estos cálculos ni de su interpretación.

### Contraste mensual del euro

Para reproducir la [comparación de agosto y septiembre de 2026](07-financial-methodology.md#cómo-pudo-subir-el-euro-frente-a-la-corona-sueca-y-bajar-frente-a-dos-cestas), la [prueba del explorador](../e2e/prices.spec.ts) usa la descarga local que ya recibe el navegador. No consulta al BCE en directo ni depende de la última sesión diaria.

1. **Cobertura.** En el [ZIP del BCE](#bce-fuente-candidata) del 17/12/2026 (SHA-256 `99dded810d7bd34480b8bdef89dd15d4a3df3060b277e33053b67cd921eaa553`) constaban las diez cotizaciones por euro en todas las sesiones TARGET de ambos meses: 21 del 3 al 31 de agosto y 22 del 1 al 30 de septiembre. El euro vale uno por definición. No se rellenaron huecos.
2. **MF11 nominal.** Con el 3 de agosto como base común (100), la media geométrica de los niveles diarios del euro fue 100,133536 en agosto y 99,958088 en septiembre. Dividir la segunda por la primera y restar uno da −0,175214 % sin redondear los niveles intermedios. Reiniciar el índice al principio de cada mes rompería la comparación.
3. **Contraste independiente.** Con aritmética decimal de 55 cifras, calcular para cada divisa la media geométrica mensual de sus cotizaciones por euro. Dividir la de septiembre por la de agosto y tomar la raíz undécima del producto de esos once cocientes. El factor resultante, 0,998247855768628, coincide con el obtenido a partir del índice diario. Para [EUR/SEK](#eurostat-del-tipo-nominal-al-real-bilateral) se mantienen los promedios aritméticos publicados por Eurostat, no los geométricos de este ensayo.
4. **BIS.** En la [captura del 19/12](#bis-tipos-efectivos-y-precios-de-las-once-economías), la zona euro (`XM`) pasó de 109,38 a 109,10 en `M.N.B.XM` y de 103,30 a 103,23 en `M.R.B.XM`. Se contrastaron los porcentajes de la tabla del explorador con los cocientes del CSV original del BIS. MundiFlux no reconstruye el índice real del BIS con los dos IPCA de Eurostat.

## Posiciones y títulos

```text
https://publicreporting.cftc.gov/api/views/gpe5-46if.json
https://publicreporting.cftc.gov/resource/gpe5-46if.json?cftc_contract_market_code=099741&report_date_as_yyyy_mm_dd=2024-01-02T00:00:00.000&$limit=1
https://treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt
```

- CFTC **200**, conjunto `TFF - Futures Only`, `id=240102099741F`, `EURO FX - CHICAGO MERCANTILE EXCHANGE`. Conservar `099741` como texto. Neto de un grupo = contratos largos menos cortos en ese corte; no convertir a USD sin multiplicador y valoración. `report_date` no es el día de difusión.
- Treasury **200**, `Table 5: Major Foreign Holders of Treasury Securities`, `Holdings at end of time period`, `Billions of dollars`, cabecera `Country`, `2026-10`, `2026-09`… La ruta con `home.treasury.gov` dio 404; se usó el enlace oficial de tabla. Despivotar por mes, multiplicar por 10⁹ si la unidad destino es USD y separar totales de países. Son **saldos**. La verificación de transacciones está separada a continuación.

### Capital · transacciones TIC (25/12/2026)

**Corte local:** compras y ventas del exterior de valores estadounidenses a largo plazo, mensuales, en millones de USD. Usamos `Grand Total` (99996), que incluye organismos internacionales y regionales. No son los movimientos de capital del mundo ni el total TIC, que también incluye corto plazo y banca. No identifica beneficiarios finales.

Los tres TXT de [Securities (A) del Tesoro de EE. UU.](https://home.treasury.gov/data/treasury-international-capital-tic-system-home-page/tic-forms-instructions/securities-a-us-transactions-with-foreign-residents-in-long-term-securities) respondieron 200. Son tablas separadas por tabuladores con identificadores en la línea 9; la edición puede revisarse. Huellas SHA-256 de los originales consultados:

| Tabla | Función | SHA-256 |
|---|---|---|
| [4](https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table4.txt) | Compras y ventas brutas | `aa99df0286366af3992794c8a97d8ebab65f9e230211fa8cd9b5d83d363e0276` |
| [1](https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table1.txt) | Control de ventas netas estadounidenses | `a03b86f965c8dd3db3ec037bc451806e9a529bcd893c208d21e23a9a01c1589c` |
| [2](https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table2.txt) | Contraste de signo para títulos extranjeros; fuera de la vista | `55168772c2df470513a17c899ea5ebc4c9cc89d9cda0e4430a234dcd5b2fe48b` |

- **Ruptura:** Form S termina en enero de 2023. Desde febrero se usa SLT ampliado: cambian declarantes, perspectiva y, para valores extranjeros, la asignación por país del emisor en lugar de la contraparte. No empalmar ni restar posiciones para inferir transacciones. [Nota de la Reserva Federal](https://www.federalreserve.gov/econres/notes/feds-notes/measuring-u-s-cross-border-securities-flows-new-data-and-a-guide-for-researchers-20231002.html).
- **Signo:** para `for_lt_{total,treas,agcy,corp,eqty}`, las ventas de EE. UU. son compras del exterior. `sale − pur` de la 4 coincide con `net` de la 1 en los 45 meses de febrero de 2023 a octubre de 2026 y las cinco columnas del agregado. En ambos brutos la suma de los cuatro instrumentos coincide con el total. El último neto coincide al redondear con la línea 3 del [comunicado del 15/12](https://home.treasury.gov/news/press-releases/sb0712). Para `us_lt_total`, en cambio, `pur − sale` coincide con el neto de la 2 los 45 meses.
- **Cobertura:** la tabla 4 tiene 105 códigos, no 105 países. Hay subtotales, memorandos y desgloses solapados. Entre los 4 590 pares código/mes compartidos con la tabla 1, 164 netos difieren en ±1 millón; no se presupone la causa ni se habilitan esas series. `n.a.` no significa cero.
- **Uso:** [17 USC §105](https://www.copyright.gov/title17/92chap1.html#105) se refiere a obras federales propias en EE. UU.; [los hechos no están protegidos como su expresión](https://www.copyright.gov/help/faq/faq-protect.html). No se ha acreditado una licencia mundial específica de estos TXT. Se limita el contraste de cifras a desarrollo local. No versionar originales ni extractos, no servirlos en la compilación ni extenderles la licencia del código. Antes de distribuir o monetizar hay que confirmar condiciones, ámbito territorial y posibles derechos de terceros.

#### Contrapartes de la prueba local

De los 102 códigos comunes a las dos tablas, 77 pasan todos los controles en los 45 meses. No son 77 países: también hay agregados. El selector permite contrastar Japón (`42609`), Reino Unido (`13005`), Canadá (`29998`) y Suiza (`12688`) con el total exterior. No se suman estos países para reconstruir el total. España solo cumple todos los controles en 37 meses y no se ofrece. La contraparte de la transacción no identifica necesariamente al inversor final.

Si una revisión rompe la continuidad, el desglose o la conciliación de un país, se excluye su serie completa y se avisa en la vista. Si falla el total, se rechaza la carga.

#### Qué cubre la declaración CC0 del Tesoro

El [catálogo oficial del Tesoro](https://www.treasury.gov/data.json) contiene fichas TIC con [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.es). La consulta del 25/12/2026 no encontró `slt_table1.txt` ni `slt_table4.txt` en el catálogo. Al contrastar `identifier`, `license` y `distribution[].downloadURL`, las fichas más cercanas remiten a las series anteriores:

| Identificador | Serie | Archivos identificados |
|---|---|---|
| `015-DO-076` | Compras y ventas brutas, total exterior | `s1_99996.txt` |
| `015-DO-077` | Compras y ventas brutas, por país | `s1_globl.csv`, `s1_globl.txt`, `s1_globl.tic` |
| `015-DO-069` | Compras netas mensuales por país | `snetus.txt`, `snetus.csv` |

El aviso del 31/03/2023 en **Securities (A)** explica qué archivos sustituyó el SLT ampliado. La sustitución estadística no demuestra que CC0 se extienda a los archivos sucesores. Tampoco equivale a una prohibición de mostrar cifras agregadas.

**Antes de publicar**, pedir confirmación por escrito mediante el [formulario oficial de TIC](https://forms.treasury.gov/treasuryforms/Form?templateID=a1Qt0000002aSqSEAU), enlazado en [Contact TIC](https://home.treasury.gov/data/treasury-international-capital-tic-system/contact-tic-using-tic). La consulta debe distinguir la visualización de la redistribución: ¿se pueden mostrar en una web gratuita en español e inglés, accesible fuera de EE. UU., las compras, ventas y netos mensuales del agregado `99996` por instrumento, actualizados a partir de las tablas SLT 4 y 1, sin ofrecer los TXT? ¿Qué atribución, límites territoriales o condiciones de terceros se aplican?

### Capital · cartera de la eurozona (25/12/2026)

El [corte mensual del BCE vía Eurostat](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/bop_eu6_m?geo=EA21&partner=EXT_EA21&bop_item=FA__P__F&bop_item=FA__P__F5&bop_item=FA__P__F3&stk_flow=ASS&stk_flow=LIAB&sector10=S1&sectpart=S1&s_adj=NSA&currency=MIO_EUR) se contrastó en la edición del 21/12/2026 (`bop-ea21.json`, retirado tras automatizar la consulta), SHA-256 `f8a290e065c516677a87f42e0b72e11ef4a7447766e2ecb4e12ec324fabf4d62`. Son transacciones mensuales sin ajustar de todos los sectores, no posiciones. La geografía es fija (`EA21` frente a `EXT_EA21`); no representa la composición de la eurozona en cada fecha histórica ni empalma áreas distintas.

- **Cobertura:** 331 meses de abril de 1999 a octubre de 2026. Los tres primeros meses de 1999 no tienen datos. El primer periodo móvil completo termina en marzo de 2000.
- **Signo y precisión:** activos adquiridos por residentes menos pasivos contraídos frente al exterior. Se conservan décimas de millón de euros y se suma cada serie por separado: los componentes redondeados no sustituyen a los totales publicados.
- **Contraste:** los doce meses hasta octubre de 2026 suman 695.909,8 millones en activos y 1.084.571,2 en pasivos. Los totales y los desgloses de renta variable y deuda coinciden al redondear con el [comunicado del BCE](https://www.ecb.europa.eu/press/stats/bop/2026/html/ecb.bp261218~1f96d514d0.en.html). No se presupone equivalencia íntegra con otras series históricas.
- **Uso local:** consultar [metadatos](https://ec.europa.eu/eurostat/cache/metadata/en/bop_6_esms.htm) y [condiciones de reutilización](https://ec.europa.eu/eurostat/help/copyright-notice) antes de distribuir o monetizar datos atribuidos al BCE. La licencia del código no se extiende a estos datos.

**Evolución y comparación interanual.** Se compara cada mes con el mismo mes del año anterior y cada ventana móvil de doce meses con los doce anteriores. El primer contraste mensual es abril de 2000; el primer contraste anual, marzo de 2001. Si falta el periodo de referencia, no hay variación calculable.

| Cierre · millones de euros | Activos | Pasivos | Saldo |
|---|---:|---:|---:|
| Abril de 1999 · mensual | 27.995,2 | 48.027,5 | −20.032,3 |
| Marzo de 2000 · doce meses | 426.543,4 | 277.486,2 | +149.057,2 |
| Octubre de 2025 · doce meses | 909.087,9 | 845.984,1 | +63.103,8 |
| Octubre de 2026 · doce meses | 695.909,8 | 1.084.571,2 | −388.661,4 |
| Variación interanual de los doce meses | −213.178,1 | +238.587,1 | −451.765,2 |

Los pasivos miden las transacciones netas de no residentes en la eurozona. El aumento anual se concentra en deuda (+272.374,5 millones); la renta variable y las participaciones en fondos, que la fuente agrupa, retroceden (−33.787,7 millones). No se reparte la diferencia de redondeo de 0,3 millones entre instrumentos.

**Giro observado del saldo:** entre tres cierres consecutivos, el saldo pasa de subir a bajar o al revés. El giro corresponde al mes central y solo se confirma en el tercero. Una pausa no cuenta como giro. En el acumulado de doce meses, de julio a septiembre de 2026 se pasa de −321.722,1 a −307.200,1 y después a −384.222,8 millones. Agosto es un máximo local, no una previsión.

### Capital · futuros de divisas (25/12/2026)

El [informe TFF de la CFTC](https://publicreporting.cftc.gov/d/gpe5-46if) distingue posiciones en futuros de las series que también incluyen opciones. El piloto usó solo `FutOnly`: 84 registros de doce cortes entre el 13/10 y el 21/12/2026, con los contratos CME de EUR, GBP, CHF, JPY, AUD, NZD y CAD. La edición automática conserva diez cortes y solo incluye el interés abierto y los netos por grupo. Se retiró el fichero de referencia `tff-futures.csv` con la respuesta a la selección original de columnas y contratos (SHA-256 `762c2d971d2cfdc264ca1cf45f62d1779c62d386b8a2dba10d7cc599d874456a`).

La fecha de corte no es la de publicación. La [CFTC cambió la frecuencia en diciembre](https://www.cftc.gov/PressRoom/PressReleases/9336-26); usa las fechas de los registros, no una regla de días de semana.

En el [corte de EUR del 21/12](https://publicreporting.cftc.gov/resource/gpe5-46if.json?id=261221099741F), los netos de intermediarios, gestores, fondos apalancados, otros declarantes y no declarantes son −195.637, +247.123, −80.125, −12.094 y +40.733 contratos. Los netos suman cero. Las posiciones combinadas (`spreading`) se añaden a ambos lados para conciliar cada uno con el interés abierto de 849.851 contratos; no se añaden al neto.

**Comparación entre cortes.** Para cada grupo y contrato, divide el neto entre el interés abierto de esa fecha y multiplica por 100. Si el denominador es cero, no hay porcentaje. El cambio en contratos es el neto posterior menos el anterior. El cambio en puntos porcentuales se calcula con los porcentajes sin redondear.

Por ejemplo, otros declarantes en EUR pasan de −9.971 contratos sobre 846.693 el 16/12 a −12.094 sobre 849.851 el 21/12. El cambio es de −2.123 contratos y −0,25 puntos porcentuales. Restar las cifras ya redondeadas (−1,42 % y −1,18 %) daría −0,24, una centésima de diferencia.

El catálogo no declara una licencia específica. La [política de la CFTC](https://www.cftc.gov/WebPolicy/index.htm#copyright) distingue información gubernamental y material de terceros. No asumir CC0 ni publicar este corte local sin comprobar los derechos aplicables.

### Liquidez · curva nominal del Tesoro (25/12/2026)

**Corte fijo de 246 sesiones del 2 de enero al 24 de diciembre de 2026.** La [curva nominal a la par](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2026) del Tesoro de EE. UU. relaciona el plazo con el rendimiento en USD en una misma sesión. No mide dinero disponible ni liquidez mundial. No se agregan emisores ni se convierten divisas.

- **Uso:** el [catálogo del Tesoro](https://www.treasury.gov/data.json) y [Data.gov](https://catalog.data.gov/dataset/interest-rate-statistics-daily-treasury-yield-curve-rates) identifican *Interest Rate Statistics - Daily Treasury Yield Curve Rates* (`015-DO-020`, Office of Debt Management) con [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.es). La ficha enlaza la antigua vista `data=yield`; la [página de tipos](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics) enlaza hoy la serie nominal `daily_treasury_yield_curve`. Se conserva y muestra el corte numérico con su procedencia. No se extiende CC0 a los contenidos del sitio ni a TIC.
- **Unidad:** los [CMT](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics/interest-rates-frequently-asked-questions) son rendimientos a vencimiento constante, en porcentaje anual simple equivalente al de un bono con pagos semestrales, no tipos efectivos anuales. La [metodología](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics/treasury-yield-curve-methodology) parte de precios indicativos de compra hacia las 15:30 de Nueva York, no de operaciones ejecutadas. La publicación suele estar disponible hacia las 18:00, sin garantía.
- **Vencimientos:** la descripción del catálogo no enumera todos los plazos actuales. Se contrastaron 1, 1,5, 2, 3, 4 y 6 meses; 1, 2, 3, 5, 7, 10, 20 y 30 años. La serie de 1,5 meses empieza el 18/02/2025. No se interpola entre observaciones.
- **Control:** las 3.444 cifras del [CSV anual](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv) coinciden con el [XML anual](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=2026) del mismo proveedor. En el XML se toma la fecha de `NEW_DATE` y cada `BC_*` por nombre, incluido `BC_1_5MONTH`, sin duplicar `BC_30YEARDISPLAY`. Se conservan las 252 cifras del corte anterior, ya contrastadas con el [XML de diciembre](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=202612).
- **Revisiones:** el Tesoro puede cambiar el método. No se presupone que las cifras sean definitivas. Antes de reemplazar el corte, comparar fechas, columnas y valores con la edición anterior y documentar las diferencias. Sin relleno de ausencias ni actualización automática.

**Huellas de control (SHA-256).** En orden de fecha ascendente, unir la fecha ISO y los 14 rendimientos en el orden anterior, como enteros en puntos básicos separados por comas; separar filas con LF, sin cabecera ni salto final. `tests/treasury.test.ts` comprueba ambas huellas del XML contra el corte local de `src/lib/treasury.ts`, derivado del CSV.

| XML normalizado | Sesiones | SHA-256 |
|---|---:|---|
| Del 02/01 al 24/12/2026 | 246 | `bcf4a1a20a7fb3b9d22278de0ac2e53121d380ac5809b4f77f3a9ea2d7f78d8d` |
| Del 01/12 al 24/12/2026 | 18 | `f194efdd1166dea5f16733814575c6cf30985ecfa19e49a9b05fd37a347de88d` |

**Cómo comprobar los cambios.** El diferencial de cada sesión es el rendimiento a 10 años menos el de 2 años o el de 3 meses. Los cambios por vencimiento y de cada diferencial son el valor de la fecha posterior menos el de la anterior, independientemente del orden de selección. Un punto básico (pb) equivale a 0,01 puntos porcentuales.

| Referencia | 01/12/2026 | 24/12/2026 | Cambio |
|---|---:|---:|---:|
| 10 años | 5,06 % | 5,04 % | −2 pb |
| 10 años − 2 años | 22 pb | 19 pb | −3 pb |
| 10 años − 3 meses | 74 pb | 58 pb | −16 pb |

### Liquidez · curva real del Tesoro (27/12/2026)

**Corte local del 02/01 al 24/12/2026.** El [CSV de rendimientos reales](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_real_yield_curve&field_tdr_date_value=2026&page&_format=csv) y el [XML anual](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value=2026) del mismo productor coincidieron en 246 fechas únicas y 1.230 valores. El 27/12 es la fecha del contraste, no una fecha de publicación de los tipos.

- **Reproducción:** tomar la fecha de `NEW_DATE` y los campos `TC_5YEAR`, `TC_7YEAR`, `TC_10YEAR`, `TC_20YEAR` y `TC_30YEAR` del [formato del Tesoro](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed). Convertir los porcentajes a puntos básicos enteros. Como en [la prueba de las curvas](../tests/treasury.test.ts), ordenar por fecha ascendente y unir la fecha ISO y los cinco valores anteriores con comas, sin espacios. Separar las filas con LF en UTF-8, sin cabecera ni salto final. SHA-256 normalizado: `ba6b52b01d1b0936cf1d0460a35de3a43a66121e87bcb47fa040fa734bd3ab0b`. El CSV de aquel corte local, retirado al automatizar el contraste, tenía SHA-256 `df6c7b226bf0c892fba1c72839372be2d765cf270aeadb7189c4d89621760f44`.
- **Lectura:** restar el rendimiento real de los títulos protegidos contra la inflación (TIPS) al nominal del mismo día y vencimiento. La [compensación por inflación](https://www.federalreserve.gov/data/tips-yield-curve-and-inflation-compensation.htm) también refleja primas de riesgo y liquidez. No es una previsión exacta. No hay equivalente para los otros nueve plazos nominales.
- **Uso:** la ficha `015-DO-036` del [catálogo del Tesoro](https://www.treasury.gov/data.json), *Daily Treasury Real Yield Curve Rates*, declara [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). La [ficha de Data.gov](https://catalog.data.gov/dataset/daily-treasury-real-yield-curve-rates) identifica los rendimientos reales diarios a vencimiento constante (R-CMT) de los TIPS a 5, 7, 10, 20 y 30 años. Su enlace histórico de 2014 (`data=realyield`) lleva a una página general, pero la [página de tipos del Tesoro](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics) enlaza la serie vigente *Daily Treasury PAR Real Yield Curve Rates* (`daily_treasury_real_yield_curve`), la misma del CSV y el XML cotejados. No se traslada el permiso de la curva nominal ni se extiende CC0 a otros datos del Tesoro. El corte sigue siendo local y no se incorpora a las actualizaciones de Divisas.

| A 10 años | 02/01/2026 | 24/12/2026 | Cambio |
|---|---:|---:|---:|
| Nominal | 4,19 % | 5,04 % | +85 pb |
| Real | 1,94 % | 2,87 % | +93 pb |
| Nominal menos real | 2,25 % | 2,17 % | −8 pb |

### Liquidez · tipos a un día (28/12/2026)

**El saldo y el tipo comparten fecha de referencia, no unidad.** El saldo de la facilidad de depósito está en millones de euros. Su tipo (DFR) y el €STR se expresan en porcentaje anual. El diferencial de MundiFlux en puntos básicos es 100 × (€STR − DFR). Restar primero en milésimas de punto porcentual y dividir por diez evita perder décimas de punto básico.

1. **Tipo vigente.** En la [tabla del BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html), tomar la columna de la facilidad de depósito. Desde el 11/06/2025 rige el 2,00 %; en 2026 cambió al 2,25 % el 17/06, al 2,50 % el 16/09 y al 2,75 % el 23/12. Conservar la última fecha de entrada en vigor anterior o igual a la sesión, no la del [anuncio](https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html). Limitar la consulta a las 255 fechas de los saldos del Eurosistema, del 01/01 al 23/12/2026, ambos inclusive. No prolongar el tipo vigente más allá de ese corte.
2. **€STR.** El portal EST/FM del BCE respondió con HTML de seguridad, no con observaciones. Source: Deutsche Bundesbank. En [BBMMB.D.EU000A2X2A25.WT](https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields/money-market-rates-651538) conservar las 250 cifras de 2026 hasta el 22/12, con tres decimales; excluir las filas sin valor (`.`). El [CSV](https://api.statistiken.bundesbank.de/rest/data/BBMMB/D.EU000A2X2A25.WT?format=csv&lang=en) indica actualización 23/12/2026 10:04:49 y coincide con [SDMX](https://api.statistiken.bundesbank.de/rest/data/BBMMB/D.EU000A2X2A25.WT?format=sdmx&lang=en). El [BCE](https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_short-term_rate/html/index.en.html) difundió el 24/12 a las 08:00 el 2,697 % **referido al 23/12**. Es la última observación del corte. La página cambia cada día hábil TARGET.
3. **Contraste.** En [BDE-D-000026](https://datos.bde.es/datos/es/datasets/000/026.html), [ead002.csv](https://www.bde.es/webbe/es/estadisticas/compartido/datos/csv/ead002.csv), coinciden 254 tipos de depósito (`D_DNBCEB72`) y los 250 €STR (`D_DNBAA572`) a la precisión de dos decimales de este archivo. Son otras vías de difusión del mismo origen, no otras estimaciones. Entre los 255 saldos del Eurosistema faltan €STR el 01/01, 03/04, 06/04 y 01/05. Mantener el tipo de depósito sin inventar el diferencial.

**Captura local del 28/12/2026, hora peninsular.** El archivo de contraste `euro-rates-2026.json`, sustituido por la consulta directa al BCE, contenía dos listas de pares fecha ISO y tipo decimal: `depositFacility` por vigencia y `estr` por referencia. Son extractos, no los ficheros íntegros. La [política del SEBC](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html) exige citar las estadísticas y no modificarlas; revisar derechos de terceros y de redistribución del extracto. Véanse las [condiciones del Bundesbank](https://www.bundesbank.de/en/homepage/user-information/terms-of-use-642972?index=2).

| Control | SHA-256 |
|---|---|
| Bundesbank, CSV | `bcf25e11127939e895f0c9c0a0c2b060a4eed709861753e266735a81c9e91c86` |
| Bundesbank, SDMX | `0659b3764835cb55bc2d538f617919882d5884365dbb39d190a7d792b4b6774f` |
| Banco de España, CSV | `62d440b284791722eec15aff83e0e78b82a56cf6d4567dbdf80a3d8359a8b1bf` |
| Extracto local JSON | `eab7e646f45fa8230ceabf7f4126769ac0eaa9e0597b1c39c53dfc72ec2c57a7` |

La [prueba de la sesión](../tests/euroRates.test.ts) valida las 251 observaciones que tienen ambos tipos mediante la huella `ced67826712ab71691c77def4f607b2545a7413379861d2d235886031dfdd541`. Ordena por fecha y escribe `AAAA-MM-DD,€STR,DFR` con los tipos en milésimas de punto porcentual enteras. Une las filas con LF, sin cabecera ni salto final. Las cuatro ausencias se comprueban por separado.

### Liquidez · crédito en dólares (28/12/2026)

**Fuente: Banco de Pagos Internacionales (BIS), [GLI E2.1](https://data.bis.org/topics/GLI/tables-and-dashboards/BIS,GLI_E2_1,1.0). Traducción no oficial.** Crédito en USD a prestatarios no bancarios residentes fuera de Estados Unidos. Incluye crédito transfronterizo y local en moneda extranjera. No es el crédito de bancos estadounidenses, un flujo de dinero nuevo ni una estimación de la liquidez mundial total.

En los [datos por columnas](https://data.bis.org/static/bulk/WS_GLI_csv_col.zip) de `WS_GLI`, seleccionar `Q.USD.3P.N` y los ocho trimestres desde 2024-T3 hasta 2026-T2. En el orden prestamista, posición e instrumento, elegir `A.I.B` (total), `B.I.G` (préstamos bancarios) y `A.I.D` (títulos de deuda internacionales). Para cada uno, extraer `USD` (saldo en millones de dólares, multiplicador 6) y `771` (crecimiento interanual en %, multiplicador 0). Las 48 cifras coinciden por clave y trimestre con el [formato plano](https://data.bis.org/static/bulk/WS_GLI_csv_flat.zip). El CSV local transpone las seis series sin redondearlas.

- **Saldo:** conservar el total del BIS. En 2025-T2 los préstamos (6.322.230,253) y los títulos (7.687.769,833) suman 14.010.000,086 millones de USD; el total es 14.010.000,087. No repartir ni corregir la diferencia de mil USD.
- **Crecimiento:** según la [metodología, apartados 3 y 4](https://www.bis.org/statistics/gli/gli_methodology.pdf), el BIS encadena cuatro variaciones trimestrales ajustadas por tipos de cambio y rupturas de serie. No dividir saldos de dos cierres. En 2026-T2 la tasa del total es +8,052 %.
- **Fechas:** el [comunicado del 29/10/2026](https://www.bis.org/publications/202610-commentary-ibs-gli) cubre junio de 2026. No fecha cada observación ni las posibles revisiones del archivo capturado el 28/12/2026, hora peninsular. No se acredita la fecha de actualización del extracto por el BIS.
- **Uso:** las [condiciones estadísticas](https://data.bis.org/help/legal) requieren atribución, indicar traducciones no oficiales, no sugerir aval ni cobrar un suplemento por los datos. El BIS no garantiza las cifras ni ofrece asesoramiento de inversión. La consulta se mantiene local.

| Control | SHA-256 |
|---|---|
| ZIP por columnas | `57dad06e3b07759838e6c0b5b6a4537cc24519a335953a45ef96cd4f7b7dab67` |
| CSV por columnas | `318bd3e20d8ba44da05b20b98f3b1eb71e0daa86a035f9867e9b1f308e68da8f` |
| ZIP plano | `8c791002adb3cea6f77d09e5204e0de5f3f19e55fea8e49b80727c5333727886` |
| CSV plano | `b58ca80835a83ba290181328000d688b1c18472165a2235409019b0f46621a55` |
| Corte piloto de `bis-gli-usd.csv` (retirado) | `a1ba32eb7637e9b9c0209918af215d1b74affa9b39582b11b1477eea654cb6d2` |

Para reproducir el [control de las 48 cifras](../tests/dollarCredit.test.ts), conserva el orden de las filas y columnas del CSV local. Escribe cada trimestre `AAAA-QN` seguido de los seis números multiplicados por mil, expresados como enteros. Separa los campos con comas y las filas con LF, sin cabecera ni salto final. La huella SHA-256 es `7bd0313b0a087b2ed1543be0a6cfc80f293ae75df5dc8b6d3ceb525ff2e3f265`.
