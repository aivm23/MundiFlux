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
- Treasury **200**, `Table 5: Major Foreign Holders of Treasury Securities`, `Holdings at end of time period`, `Billions of dollars`, cabecera `Country`, `2026-10`, `2026-09`… La ruta con `home.treasury.gov` dio 404; se usó el enlace oficial de tabla. Despivotar por mes, multiplicar por 10⁹ si la unidad destino es USD y separar totales de países. Son **saldos**. No se verificó aquí el fichero de transacciones; es condición previa al módulo Capital.
