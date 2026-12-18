# 05a · Bitácora reproducible de lectura

**17-12-2026 UTC.** GET de lectura sin claves, cookies de cuenta ni registros. Los ejemplos son **extractos** de respuestas recibidas, no ficheros íntegros ni resultados garantizados. Una ruta HTTP 200 no acredita datos: se comprobaron también estructura y muestra. Las URL son literales; repetir individualmente en una terminal con `curl -g -sS -i 'URL'` (comillas simples para proteger `&` y `$`; solicitar el ZIP como binario, no imprimirlo). La negociación HTTP puede variar entre clientes. [Evaluación y derechos](05-data-sources.md).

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

## Posiciones y títulos

```text
https://publicreporting.cftc.gov/api/views/gpe5-46if.json
https://publicreporting.cftc.gov/resource/gpe5-46if.json?cftc_contract_market_code=099741&report_date_as_yyyy_mm_dd=2024-01-02T00:00:00.000&$limit=1
https://treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt
```

- CFTC **200**, conjunto `TFF - Futures Only`, `id=240102099741F`, `EURO FX - CHICAGO MERCANTILE EXCHANGE`. Conservar `099741` como texto. Neto de un grupo = contratos largos menos cortos en ese corte; no convertir a USD sin multiplicador y valoración. `report_date` no es el día de difusión.
- Treasury **200**, `Table 5: Major Foreign Holders of Treasury Securities`, `Holdings at end of time period`, `Billions of dollars`, cabecera `Country`, `2026-10`, `2026-09`… La ruta con `home.treasury.gov` dio 404; se usó el enlace oficial de tabla. Despivotar por mes, multiplicar por 10⁹ si la unidad destino es USD y separar totales de países. Son **saldos**. No se verificó aquí el fichero de transacciones; es condición previa al módulo Capital.
