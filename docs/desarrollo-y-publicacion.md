# Desarrollo y publicación de MundiFlux

[Volver a MundiFlux](../README.md) · [Usar el explorador](#probar-el-explorador) · [Probar en local](#probar-en-local) · [Publicar una versión](#publicar-una-versión) · [Actualizar los datos](#actualizar-los-datos-de-producción) · [Trasladar el publicador](#trasladar-el-publicador-a-otra-máquina)

Para explorar las divisas, abre [MundiFlux](https://mundiflux.com/es/fx/). Esta guía explica cómo trabajar con el código y cómo mantener la edición pública. La instalación local y el piloto no necesitan acceso al alojamiento de producción.

## Probar en local

Con Node 24.16 o superior y pnpm 12.18, desde la raíz:

```sh
pnpm install --frozen-lockfile
pnpm data
pnpm dev
```

Abre `/es/fx/` en español o `/en/fx/` en inglés en la dirección que indique Vite. Si usas mise y tu versión activa de Node no incluye pnpm, antepón `mise exec node@24.16.0 -- ` a cada comando en una instalación con esa versión.

En una copia limpia, `pnpm data` prepara los datos de Divisas, Capital y Liquidez sin credenciales. Consulta las fuentes públicas y guarda seis proyecciones validadas en `src/lib/markets/`; no descarga los originales TIC. Las seis proyecciones deben ser válidas para crear la edición local. Si la carpeta ya existe, se valida sin sobrescribirla. Si está incompleta o dañada, el comando se detiene: revisa la carpeta o restaura una edición válida antes de reintentar. Git ignora estos archivos.

Para Divisas, `pnpm data` descarga el [ZIP histórico del BCE](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip) sin alterarlo. Comprueba formato, fechas y cotizaciones, y muestra el SHA-256 de la copia que queda instalada. La huella identifica los bytes, no autentica al proveedor. Conserva el original y su huella para reproducir la edición; Git no guarda el ZIP.

**Para actualizar una base local sin novedades**, ejecuta `pnpm data` y vuelve a compilar. No lo uses para la actualización diaria de producción. El importador solo sustituye el ZIP si añade sesiones comunes MF11 sin perder ni revisar las anteriores. El importador compara los valores decimales exactos: `0.9000` y `0.90000000` son la misma cotización. Sin sesiones nuevas conserva la copia instalada, incluso si cambia la compresión. Si retrocede, cambia una cotización histórica o el original no se puede leer, se detiene: contrasta las fechas y cifras con la fuente antes de sustituir nada. Este control no equivale a comprobar el calendario de publicación del BCE.

Una segunda escritura simultánea falla con `EEXIST` sobre `src/lib/pending.zip`. Espera a que termine la primera. Si el proceso se interrumpió, comprueba que ningún importador sigue activo y aparta el temporal para inspeccionarlo antes de reintentar. Si también falla la limpieza, el error muestra el motivo original y el fallo al retirar el temporal. No borres el histórico instalado.

`pnpm test` usa casos sintéticos y comprueba las proyecciones de la edición sin consultar a los proveedores. `pnpm check` comprueba tipos y componentes. `pnpm build` genera el sitio estático en `build/` y `pnpm preview` sirve esa compilación localmente.

### Probar Capital en local

Abre **Capital** en `/es/capital/` o `/en/capital/`. Elige un instrumento y un mes para ver las compras, las ventas y el neto desde la perspectiva del exterior. El gráfico y la tabla muestran el mismo periodo en millones de USD.

**¿Por qué cambia el neto?** En el ejemplo sintético, selecciona **Bonos del Tesoro**, deja la regla en diciembre de 2025 y elige noviembre de 2025 en **Mes de comparación**. Las compras bajan de 960 a 880 y las ventas de 840 a 820 millones de USD. El neto baja de +120 a +60: las compras se reducen en 80 y la caída de las ventas compensa 20. El cambio siempre se lee del mes anterior al posterior. Al cambiar de instrumento o contraparte se recalculan los dos meses. Si acortas el periodo y el mes de comparación queda fuera, la comparación desaparece.

**Sin la carpeta local y en toda compilación estática**, verás un ejemplo sintético de doce meses, sin selector de contraparte. Para probar las series reales:

1. Coloca los dos archivos originales de la misma edición del Tesoro en `tic-local/`, en la raíz del proyecto. Git ignora esa carpeta. Usa los TXT tal como se descargan, sin convertirlos ni sobrescribir los originales.
   - [`tic-local/slt_table4.txt`](https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table4.txt): compras y ventas.
   - [`tic-local/slt_table1.txt`](https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table1.txt): control de los netos.
2. Ejecuta `pnpm dev` y abre **Capital**. **Contraparte TIC** empieza en **Total exterior** (no es la suma de los países del menú). Cambia a Japón, Reino Unido, Canadá o Suiza. El mes, el instrumento y el periodo visible se mantienen al cambiar de contraparte. El corte verificado tiene 45 meses a partir de febrero de 2023.

El país identifica a la contraparte registrada en la transacción, no necesariamente al inversor final ni su residencia.

Si falta un archivo en `tic-local/` o no concilia el agregado, el servidor de desarrollo rechaza la carga. Revisa la pareja o aparta la carpeta para volver al ejemplo. Si solo falla una contraparte, no aparece en el selector: debe cubrir los mismos meses que el agregado y cuadrar en compras, ventas y neto por instrumento y en total. En cada mes e instrumento, ni las compras ni las ventas pueden superar los respectivos importes del total exterior. Este límite no se aplica al neto. España no está habilitada.

No copies los originales a `static/`, no expongas el servidor de desarrollo ni publiques este ensayo. Consulta la [validación de las tablas y los límites de uso](05a-api-evidence.md#capital--transacciones-tic-25122026).

**Cartera de la eurozona** funciona con independencia de los originales TIC. Los importes de los ejemplos son históricos: la fuente puede revisarlos. La fecha de consulta de Eurostat no es una fecha de publicación. Abre **Mes de cierre**, elige octubre de 2026 en el calendario y pulsa **Aplicar fecha**. Selecciona **Últimos 12 meses**. Entre noviembre de 2025 y octubre de 2026, los residentes adquirieron 695.909,8 millones de euros netos de activos exteriores y los no residentes invirtieron 1.084.571,2 millones netos en la eurozona. El saldo de cartera (activos menos pasivos) fue de **−388.661,4 millones de euros**.

Para saber si crece la inversión del exterior, mira los **pasivos**, no el saldo. Frente a los doce meses cerrados en octubre de 2025, aumentaron **238.587,1 millones**. La deuda creció y la renta variable y los fondos retrocedieron. El [contraste de las series](05a-api-evidence.md#capital--cartera-de-la-eurozona-25122026) explica el redondeo y la diferencia entre las lecturas mensual y anual.

Cambia el cierre a agosto de 2026 y después a septiembre. Solo en septiembre hay datos para confirmar el máximo local del saldo de agosto. En marzo de 2000 hay doce meses, pero aún no hay doce anteriores con los que comparar. Si eliges abril de 1999 solo hay una lectura mensual.

**Futuros de divisas** permite elegir entre siete contratos de la CME y los diez últimos cortes completos de la CFTC. Elige EUR y cambia a JPY sin mover la fecha. La suma de los cinco netos de cada contrato es cero. Las cuotas dividen cada neto entre el interés abierto del mismo contrato y fecha. No reconstruyas largos y cortos a partir de los netos ni los interpretes como transferencias de dinero.

Selecciona otra **Fecha de comparación** e invierte el orden: el cambio siempre se calcula de la fecha anterior a la posterior. Por ejemplo, del 16 al 21 de diciembre de 2026 los gestores de activos pasaron de +241.819 a +247.123 contratos netos en EUR: **+5.304 contratos** y **+0,52 puntos porcentuales** del interés abierto. El [ejemplo de redondeo](05a-api-evidence.md#capital--futuros-de-divisas-25122026) explica por qué no siempre basta con restar los porcentajes visibles.

Las tres consultas se cargan al abrirlas, sin pedir datos a los proveedores. Consulta sus [condiciones de uso](05a-api-evidence.md#posiciones-y-títulos).

#### Septiembre de 2026

En **Capital → Preguntas → Septiembre de 2026**, contrasta tres lecturas. Las dos primeras comparan meses completos. La tercera compara dos sesiones en torno a un cambio del tipo de depósito.

| Consulta | Qué comprobar | Procedencia |
|---|---|---|
| Divisas | El euro pasó de 11,0232 a 11,2329 coronas suecas en promedio, de agosto a septiembre: **+1,90 %** nominal. | [Eurostat](05a-api-evidence.md#eurostat-del-tipo-nominal-al-real-bilateral), captura del 20/12/2026. |
| Capital | El saldo mensual de cartera pasó de **+49.194,8** a **−28.147,4 millones de euros**. En septiembre, los residentes adquirieron 10.479,6 millones netos de activos exteriores y los no residentes invirtieron 38.627,0 millones netos en la eurozona. | [BCE vía Eurostat](05a-api-evidence.md#capital--cartera-de-la-eurozona-25122026), extracto actualizado el 21/12/2026. |
| Liquidez | Del 15 al 16 de septiembre, el €STR pasó del 2,190 % al 2,441 % y el tipo de depósito del 2,250 % al 2,500 %. El diferencial pasó de **−6,0 a −5,9 pb**. | [Deutsche Bundesbank y BCE](05a-api-evidence.md#liquidez--tipos-a-un-día-28122026), captura del 28/12/2026. |

La tabla documenta la lectura retrospectiva del 28 de diciembre de 2026. En la web se conservan esos meses y sesiones, pero las cifras de cartera y de tipos pueden incorporar revisiones. Los tipos se consultan directamente en el BCE. Las fechas de la última columna no indican cuándo se publicó cada observación. La coincidencia temporal no demuestra que el cambio de tipos causara el movimiento del euro o de la cartera.

### Probar Liquidez en local

Abre **Liquidez** en `/es/liquidity/` o `/en/liquidity/`. La regla comienza el 2 de enero de 2026 y termina en la última sesión común de las curvas nominal y real. Pulsa un punto de la curva o activa un plazo en la tabla con el teclado. El 24 de diciembre, la referencia a diez años debe mostrar **5,04 %**. Los trazos de la tabla tienen escalas independientes. Sin JavaScript se puede consultar la última sesión.

Abre **Fecha de comparación**, elige el 1 de diciembre en el calendario y pulsa **Aplicar fecha**. Deja la regla en el 24. Los círculos indican tipos nominales y los rombos, tipos reales. Los trazos discontinuos corresponden al día 1. El diferencial de 10 años menos 2 años pasa de +22 a +19 puntos básicos (pb); el de 10 años menos 3 meses, de +74 a +58 pb. El cambio siempre se calcula restando el valor anterior al posterior, incluso si eliges las fechas al revés. **Quitar comparación** retira los datos del día de contraste sin mover la regla.

Para comprobar la descomposición a diez años, compara el **2 de enero** con el **24 de diciembre** de 2026. El nominal subió de 4,19 % a 5,04 % (+85 pb) y el real de 1,94 % a 2,87 % (+93 pb). La diferencia pasó de 2,25 % a 2,17 % (−8 pb). Incluye primas de riesgo y liquidez; no es una previsión exacta de inflación.

Elige un vencimiento de dos años: solo hay rendimiento nominal. La [curva real](05a-api-evidence.md#liquidez--curva-real-del-tesoro-27122026) solo tiene equivalente en cinco de los catorce plazos de la [nominal](05a-api-evidence.md#liquidez--curva-nominal-del-tesoro-25122026). Las dos curvas tienen licencia CC0. No miden la liquidez mundial.

**Liquidez bancaria** abre los saldos diarios del Eurosistema. En **Sesión**, escribe la fecha o elígela en el calendario. Solo puedes aplicar una fecha con saldo publicado. El gráfico y la primera fila usan el exceso de liquidez oficial, no la suma de los componentes.

Para localizar la serie desde el enlace **Fuente**, busca «Daily liquidity conditions» en la [página del BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/minimum_reserves/html/index.en.html) y elige [2026](https://www.ecb.europa.eu/stats/pdf/monetary/lm/liq_daily_2026.zip).

Para contrastarlo, abre el 24 de febrero: se publicaron 2.434.716 millones de euros y el cálculo con componentes da 2.434.714. La diferencia se conserva. La edición conserva los seis campos de cada sesión, no el archivo del proveedor. [Método del BCE](https://www.ecb.europa.eu/press/economic-bulletin/focus/2026/html/ecb.ebbox202606_07~68d5d49c60.en.html) · [Reutilización de las estadísticas del SEBC](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html).

**¿Cuánto costó el dinero a un día?** En la misma **Sesión**, compara el [€STR y el tipo de la facilidad de depósito](05a-api-evidence.md#liquidez--tipos-a-un-día-28122026). No confundas el tipo en porcentaje con el saldo depositado en millones de euros. Si el saldo es posterior al último €STR, se conserva su fecha y no se inventan tipos para esa sesión.

- **22/12/2026:** 2,446 % frente a 2,500 %. El diferencial es −5,4 puntos básicos.
- **23/12/2026:** el tipo oficial sube al 2,750 %. El €STR del 23 se difundió el 24, pero se muestra con el saldo del 23: 2,697 % y −5,3 puntos básicos.
- **01/05/2026:** hay saldo y tipo de depósito, pero faltan el €STR y el diferencial. No se arrastra la observación anterior.

**Crédito en dólares** tiene su propio selector de trimestre. Compara el [crédito a prestatarios no bancarios fuera de EE. UU.](05a-api-evidence.md#liquidez--crédito-en-dólares-28122026) en los ocho últimos trimestres publicados. Los préstamos y los títulos son saldos, no dinero recibido durante el trimestre.

Como ejemplo histórico, en el segundo trimestre de 2026 el crédito total fue de 15.143,76 miles de millones de USD. El crecimiento interanual ajustado del BIS fue del 8,052 %. No se obtiene dividiendo los saldos de dos cierres. Cambiar el trimestre no mueve la fecha de la curva del Tesoro.

### Probar el explorador

**EN** y **ES** cambian el idioma de la página sin alterar la comparación. La ruta indica el idioma y el fragmento conserva la edición, el método, la vista, el par, las fechas y el cursor. Sin JavaScript, **EN** y **ES** abren la referencia estática del otro idioma. Se puede desplegar la metodología y descargar el original; recuperar la selección de un enlace requiere JavaScript.

Elige un par en los selectores o pulsa una fila de la clasificación para cambiar la primera moneda. Los desplegables de la comparación, el conversor, el simulador y la fila de correlaciones comparten catálogo: busca el código ISO y el nombre de la moneda. Si el navegador no admite listas personalizadas, abre el menú del sistema. Los intervalos (1M a Máx.) fijan una nueva base 100. Mueve el puntero sobre el gráfico para inspeccionar; pulsa para fijar una sesión o utiliza el deslizador con las flechas, Inicio y Fin. La tabla muestra hasta doce sesiones anteriores, incluida la seleccionada. Las miniaturas de la clasificación representan el período completo con escala propia.

Pulsa [**Reproducir**](08-data-visualization.md#reproducir-una-comparación) para recorrer las sesiones del intervalo. Vuelve a pulsar para cambiar la velocidad. **Pausar** confirma la sesión visible.

**Compartir** copia un enlace con el par, la vista, las fechas, el cursor y la edición. No incluye los importes ni las consultas. Si la edición ya no está disponible, puedes elegir abrir la actual. Compartir un enlace local no da acceso a tu servidor desde Internet.

**Elegir fechas** permite comparar dos sesiones históricas. Selecciona **Desde** o **Hasta** y pulsa un año para saltar directamente a él. Puedes elegir mes y día o escribir la fecha. En móvil se muestran los años primero; cambia entre **Año**, **Mes** y **Día**. Revisa las sesiones efectivas antes de aplicar: si falta una referencia, se usa la última sesión común anterior dentro de la edición. Los límites deben corresponder a dos sesiones distintas. Mover el cursor no altera la fecha final. Para volver al histórico más reciente, elige un intervalo predefinido.

**Cruces** sustituye la clasificación por una matriz. La fila es el origen y la columna, el destino. Pulsa una celda para comparar el par sin perder las fechas. También puedes usar las flechas para recorrer las celdas, confirmar con Intro y salir con Tab. **Cambio** mide la variación desde la base hasta el cursor; la intensidad del color se fija para el intervalo completo según la máxima variación logarítmica absoluta. En pantallas pequeñas verás primero los diez cruces del origen seleccionado; **Matriz completa** abre el resto con desplazamiento horizontal.

**¿Cómo se movieron las once divisas?** abre el análisis justo debajo de la comparación. La dispersión y la volatilidad abarcan desde la fecha base hasta el cursor. La [correlación](07-financial-methodology.md#6-muestras-y-estadística) usa las últimas **60, 120 o 252 variaciones diarias** de ese intervalo (unos tres meses, seis meses o un año). Empieza en 60. El selector solo cambia la matriz, no el gráfico, el enlace ni los demás cálculos. Se conserva al cerrar y volver a abrir el análisis en la misma comparación. Comprueba las fechas reales: 252 cambios requieren 253 sesiones y no equivalen necesariamente a un año natural. Al mover el cursor o reproducir, también cambia el tramo utilizado. Si faltan variaciones, se indica cuántas sin recurrir a fechas anteriores a la base.

### ¿Qué quieres explorar?

**Preguntas** lleva a las consultas situadas después del análisis. Las seis consultas tienen sus propias referencias. No heredan el par, el intervalo ni el cursor del gráfico y tampoco los modifican. El calendario es el mismo para elegir un día o dos fechas: selecciona el año, el mes y el día o escribe la fecha y confirma. En los intervalos, Tab lleva de **Desde** a sus cuadrículas y después a **Hasta** y las suyas. Usa las flechas para mover el foco e Intro para elegir. Para cerrar cualquier diálogo, pulsa fuera de él, usa **Cerrar** o presiona **Escape**. El foco vuelve al botón de apertura. Al cerrar el calendario no se aplican las fechas pendientes y al cerrar el simulador o el conversor se borran los importes y las fechas introducidos.

### Simulador de inversión

Ábrelo desde la cabecera o pulsa **Simular venta** en las preguntas. Se inicia en USD → EUR. Elige la **Moneda de la inversión** para los dos importes y otra **Moneda de liquidación** para los resultados. Hay once monedas de inversión y diez de liquidación para cada una. Cambiar solo la liquidación recalcula la venta sin borrar los importes. Cambiar la moneda de la inversión borra ambos importes y conserva la fecha. Si eliges como inversión la moneda de liquidación, se invierte el par.

Abre **Fecha de compra**. Si eliges un día de cierre conocido, el calendario indica qué sesión anterior usará. Al pulsar **Aplicar fecha** se conserva el día que indicaste. Confirmar de nuevo el mismo día mantiene la valoración. Si cambias la fecha, se conservan los importes.

Escribe un importe inicial positivo y un valor actual igual o mayor que cero, con hasta dos decimales y sin separadores de miles. Pulsa **Calcular** para obtener o actualizar la valoración. La venta se estima siempre con la última sesión verificada de la edición. El [desglose](07-financial-methodology.md#8-impacto-sobre-inversiones-especificación-independiente) no incluye movimientos intermedios, coberturas, comisiones ni impuestos.

En **Ejemplo de cartera**, pulsa **Ver ejemplo** para comparar dos carteras 60/40. Solo cambia la moneda del efectivo: EUR o CHF. Los tipos son ficticios y no se usan los importes del simulador.

### Episodios y otras consultas

En **Eventos destacados**, pulsa **Explorar**. Cada episodio tiene una pestaña, del más reciente al más antiguo. Usa las flechas izquierda y derecha para cambiar de episodio o Inicio y Fin para saltar al primero y al último. El cursor empieza en el anuncio y la variación se calcula desde la sesión anterior. El gráfico tiene su propio cursor: no cambia el par, las fechas ni el enlace de la comparación principal.

- **JPY/USD, 19–21 de diciembre de 2022.** El [Banco de Japón](https://www.boj.or.jp/en/mopo/mpmdeci/mpr_2022/k221220a.pdf) amplió el margen de fluctuación del rendimiento del bono a diez años el día 20.
- **GBP/EUR, 23, 24 y 27 de junio de 2016.** La [Comisión Electoral británica](https://www.electoralcommission.org.uk/sites/default/files/pdf_file/2016-EU-referendum-report.pdf) anunció el resultado del referéndum el día 24. La siguiente referencia fue la del lunes.
- **CHF/EUR, 14–16 de enero de 2015.** El [Banco Nacional Suizo](https://www.snb.ch/public/asset/en/www-snb-ch/publications/communication/press-releases/2015/pre_20150115/publications0_en/pre_20150115.en.pdf) retiró el tipo mínimo el día 15.

Las fuentes documentan los hechos. Las referencias diarias del BCE no permiten atribuirles toda la variación ni identificar movimientos de capital.

**Tipos efectivos.** Abre la comparación mensual junto al título y pulsa **Elegir meses**. El mismo calendario muestra solo años y meses, sin días. En **Desde** y **Hasta**, elige dos meses publicados en orden y pulsa **Aplicar fechas**. Si cancelas, la tabla conserva el intervalo anterior. Inicialmente se compara el último año disponible. En cada columna verás la variación porcentual y los niveles de partida y llegada. Las fechas no dependen del gráfico diario ni se añaden a su enlace. El navegador carga la consulta desde el propio sitio solo al abrirla, incluso si falla la descarga del BCE.

El [corte del BIS](05a-api-evidence.md#bis-tipos-efectivos-y-precios-de-las-once-economías) es fijo. Para actualizarlo en otro cambio de software, comprueba la consulta `WS_EER`, su huella y las 22 series completas. Conserva en `src/lib/bis-eer.ts` el instante de captura UTC y una fila por `TIME_PERIOD` ascendente con los niveles `OBS_VALUE` por `EER_TYPE` y `REF_AREA`. No rellenes ausencias. Contrasta el resultado con el CSV original: `tests/effective.test.ts` usa como control la huella SHA-256 de las líneas `AAAA-MM DIVISA NEER REER` ordenadas por mes y código de divisa, niveles con dos decimales y punto, espacios simples, LF entre líneas y sin salto final. No es la huella del CSV ni la del BCE. El actualizador diario no interviene.

**EUR/SEK y precios.** En **¿Qué quieres explorar?**, pulsa **Ver ejemplo** en la tarjeta de EUR/SEK. Es la quinta pregunta, al inicio de la segunda fila en escritorio. El diálogo muestra cuántas coronas compraba un euro en promedio y cómo cambió el resultado al ajustar por los precios de las dos economías. No usa el cursor ni modifica la comparación diaria. Al abrir el diálogo, el navegador carga el [corte de Eurostat](../src/lib/eurostat.ts) y los [factores de las dos cestas](../src/lib/euro-baskets.ts). La segunda tabla compara esos mismos meses en los tres casos. «No calculada» no significa que el cambio real de MF11 sea cero. Si no se puede verificar la edición del BCE, el acceso aparece junto a **Tipos efectivos**.

El ejemplo es fijo: no usa la última edición diaria para calcularse ni descarga el histórico completo del BIS. Para actualizarlo hay que [reproducir el contraste](05a-api-evidence.md#contraste-mensual-del-euro) y comprobar el periodo y las fuentes. La prueba de Chromium contrasta MF11 con el ZIP del BCE y la prueba unitaria coteja los factores del BIS con ambos índices de la captura identificada.

Para reproducir el cálculo usa los [seis niveles mensuales publicados](05a-api-evidence.md#eurostat-del-tipo-nominal-al-real-bilateral), no las tasas redondeadas. Conserva la primera captura de cada valor. La última captura necesaria fija la fecha de consulta, no la de publicación. Las pruebas de `tests/prices.test.ts` comprueban esa distinción.

**Convertir divisas.** Abre la sexta tarjeta, junto a **EUR/SEK y precios**. Cada apertura comienza con EUR → USD y la última sesión verificada del BCE, aunque estés viendo un intervalo histórico. Para consultar otro día, pulsa **Cambiar fecha** y después **Aplicar fecha**. Solo se aceptan días con cotización: no se sustituye un día sin referencia por otro. El resultado se recalcula con el mismo importe. Puedes cambiar las dos monedas o invertirlas sin mover el gráfico. Escribe el importe con coma o punto decimal, sin separadores de miles. El resultado se actualiza al escribir. El importe no se envía ni se guarda y se borra al cerrar.

El cálculo usa las referencias verificadas de esa sesión: `importe × cotización de destino / cotización de origen`, con EUR = 1. No multiplica por el tipo redondeado en pantalla. Admite desde cero hasta `90071992547409,91` con dos decimales como máximo. Es el límite para representar los céntimos como un entero seguro. Redondea una vez al final, a unidades para JPY y a dos decimales para las demás monedas. Es una referencia sin comisiones, no una oferta de cambio.

**Reservas mundiales de divisas.** En **¿Qué quieres explorar?**, pulsa **Ver mosaico**. En el diálogo, elige un bloque o una fila. Con el teclado, entra con Tab y usa las flechas. Al cerrar y volver a abrir, se mantiene la moneda elegida. Sin JavaScript o si no se puede verificar la edición del BCE, el mosaico se muestra directamente en la página. El [corte de COFER](05-data-sources.md#reservas-mundiales-de-divisas-cofer) se incluye en la aplicación; ni el navegador ni el actualizador diario consultan al FMI. Para cambiar de trimestre, contrasta ambas consultas de la misma edición y revisa los datos, la fecha de publicación, los redondeos y las pruebas en un cambio de software independiente de los ZIP del BCE.

### Datos locales y comprobaciones

**Para reproducir la web con novedades**, usa `static/updates.zip` como entrada de `pnpm build`. El adaptador publica una sola copia, `/updates-<SHA-256>.zip`. Si utilizas `pnpm dev` sin compilación, guarda el archivo en `static/` con ese nombre completo en lugar del nombre corto. No mezcles ambos nombres ni bases distintas.

El navegador verifica la base y, si existen, las novedades y la identidad combinada antes de mostrar el explorador. Reutiliza la base con nombre inmutable si sigue en caché y revalida `/updates-<SHA-256>.zip`. Si la edición cambia, el enlace anterior conserva su propia huella y puede dejar de estar disponible; nunca apunta al paquete nuevo. Si falla una comprobación, no mezcla ediciones. La primera visita requiere unos 645 kB de histórico original, por encima del objetivo inicial de 200 kB, más las novedades.

Con el sitio compilado y el puerto 4173 libre, ejecuta `pnpm exec playwright test --project=chromium`. Playwright usa `/usr/bin/chromium` o la ruta absoluta indicada en `MUNDIFLUX_CHROMIUM`.

**Reproducibilidad.** El identificador de SvelteKit en `/_app/version.json` combina la versión de `package.json`, una huella de las rutas y contenidos del programa y las huellas de los ZIP de entrada, no la hora de compilación. La huella incluye las seis proyecciones de `src/lib/markets/`: `portfolio.json`, `futures.json`, `treasury.json`, `balances.json`, `rates.json` y `credit.json`. Se generan antes de compilar y Git no las guarda. Si solo cambia uno de ellos, una pestaña abierta puede detectar la nueva compilación sin que cambie la edición de Divisas.

Si añades o mueves un archivo de datos, sigue el [registro de fuentes locales](#publicar-una-versión): la huella de Vite detecta cambios; el control de entrega impide publicar los cortes locales; el piloto copia cada archivo y comprueba por separado que cambiar sus bytes cambia la huella de compilación. El identificador no sustituye la huella de la edición ni el sello de la entrega. Para comprobar una reconstrucción, compara el inventario completo, incluidos los HTML y `_headers`.

La compilación incluye las licencias de las bibliotecas en `build/avisos-terceros.txt`. Sirve `build/` completo en la raíz del servidor. Si tienes el [paquete privado de prueba](16-decision-de-lanzamiento.md), verifica su inventario antes de abrirlo. El paquete y su `SHA256SUMS` se preparan aparte, no los genera `pnpm build` ni se distribuyen con el repositorio.

## Piloto local sin conexión al BCE

`pnpm test` incluye una simulación de cinco sesiones previstas con ZIP sintéticos. Distingue una sesión ausente de una fila inesperada en festivo. Simula una caída, truncamiento, revisión histórica en cuarentena y omisión del trabajo. El control de retrasos compara la última sesión confirmada con las que ya deberían haberse recibido: una ausente indica retraso y dos o más indican incidencia. El calendario es de prueba; no hay programador ni alertas externas.

El [recorrido de Chromium](../e2e/pilot.spec.ts) ensaya **A → vista previa de B → B → A** sin ejecutar `pnpm data` ni reemplazar el ZIP de trabajo. En una carpeta temporal copia las dependencias instaladas, genera seis proyecciones de prueba y un ZIP de Divisas sintético y verifica cada copia del sitio por SHA-256. En español e inglés abre Divisas, Capital y Liquidez y comprueba fechas, importes y consultas diferidas. Para la descarga de Divisas, lee el enlace que muestra el navegador y compara los bytes de esa ruta en la copia del piloto con el ZIP esperado.

**Aislamiento.** El piloto necesita un directorio físico `node_modules`. Conserva los enlaces relativos internos de pnpm, pero no copia enlaces absolutos ni enlaces que conduzcan fuera de ese directorio. Si aparece `External dependency link: <ruta>.`, revisa el enlace indicado antes de repetir el ensayo. No apuntes la copia temporal a las dependencias de otro árbol.

1. **Conservar A.** Si la siguiente sesión se retrasa o llega sin cotización de CHF, la fecha común no avanza. Una revisión de una sesión anterior queda en cuarentena. Ninguno de estos casos sustituye la edición activa.
2. **Distinguir dos cambios.** La vista previa de B añade una sesión de Divisas. B conserva ese mismo ZIP y simula un aumento de 1.000 millones de euros en los activos de cartera de octubre. Cambian el identificador de compilación y la huella conjunta, pero no el [episodio de septiembre](#septiembre-de-2026), las cifras bancarias ni el SHA-256 que identifica las comparaciones de Divisas. El piloto permite esa revisión, pero rechaza volver a aplicar la misma edición o cambiar el ZIP de Divisas sin adelantar su cierre.
3. **Recuperar A.** Tras borrar la carpeta de compilación temporal, se restaura la copia verificada. La cuarta generación recupera la huella de A y sus activos de octubre: **55.852,4 millones** frente a los **56.852,4** simulados en B. Los documentos anteriores conservan acceso a sus recursos inmutables. El ensayo también rechaza una activación obsoleta. Si se daña el HTML inglés de Liquidez en la copia de A, la restauración se detiene: los seis documentos activos y el identificador de B permanecen intactos.

Este ensayo usa un único proceso, respuestas locales interceptadas y copias en disco temporal. No comprueba propagación por CDN, concurrencia entre máquinas, conservación en un archivo externo ni cinco días reales de operación.

## Versiones

[Auditoría local de Divisas 1.0.0](auditoria-divisas-1.0.0.md): originales, sello reproducible, pruebas y límites de las mediciones.

**Comprobar la versión local.** El pie de las tres secciones muestra la versión de `package.json` con el prefijo `v`, también sin JavaScript. La sigla que la acompaña identifica la serie principal (MF11, TIC o CMT). En Divisas sin JavaScript la versión aparece en el enlace de descarga. El identificador de `/_app/version.json` debe empezar por esa misma versión, sin la `v` y seguida de un guion.

La beta identifica una vista previa sin etiqueta ni publicación. El parche `v1.0.1` queda reservado a la infraestructura. Cada lanzamiento tiene una etiqueta Git `v<versión>`. Desde `v0.1.0` se utiliza `vMAYOR.MENOR.PARCHE` para el programa. Una nueva sesión del BCE no incrementa la versión. La versión de la aplicación no sustituye a la del método MF-FX ni a la huella de la edición. En la metodología (botón de versión o desplegable sin JavaScript) están las descargas y sus SHA-256. Sin novedades, la huella de edición sigue siendo la del histórico. Con novedades, se calcula el SHA-256 del texto UTF-8 formado por las dos huellas hexadecimales en minúsculas, primero la base y después el paquete, separadas por un salto de línea `LF` sin salto final. Los enlaces compartidos identifican esa edición, no solo la fecha.

## Publicador de GitHub Actions

Solo en `aivm23/MundiFlux`, desde `main`. El ejecutor comprueba la [etiqueta anotada que recibe los accesos](archivo-de-produccion.md#qué-código-recibe-los-accesos): la de `main` para `release` y la del programa publicado para `daily`. Estos comandos **publican en el Pages real**; no son simulaciones ni requieren los ZIP de desarrollo:

- `node scripts/release.ts production release`: lanzamiento manual de software. Recupera los originales de Divisas y las proyecciones de la edición activa. Solo en el paso de Divisas a las tres secciones necesita consultar las seis fuentes nuevas; si falta una, no publica. Verifica y compila sin adelantar el cierre del BCE.
- `node scripts/release.ts production daily`: actualización manual o programada. Recupera la edición activa y comprueba las seis proyecciones incluso cuando no toca añadir sesiones de Divisas. Si falla una fuente secundaria, avisa y conserva el último bloque válido. Si no hay cambios en ninguna sección, termina sin compilar ni publicar.

La ejecución necesita `GH_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `MUNDIFLUX_PAGES_HOST` y `CLOUDFLARE_API_TOKEN` de Pages, y los [accesos al archivo privado](archivo-de-produccion.md). El publicador localiza la entrega de GitHub que coincide con el dominio. Descarga de ambos proveedores el ZIP identificado por `payload.archive_sha256` y, para una edición diaria, la base identificada por `BASE.sha256`. Si no puede conciliarlos o detecta una reversión, no publica. Antes de registrar una nueva entrega exige guardar, volver a leer y restaurar las dos copias por separado. Una interrupción tras una escritura de KV puede dejar una copia aún no visible: comprueba su propagación antes de reanudar; un 404 inmediato no demuestra su ausencia.

Busca una confirmación de Supabase y otra de Cloudflare KV en el paso de publicación. El mensaje `restauración verificada (software)` confirma un ZIP completo. El mensaje `restauración verificada (base y diferencia)` confirma que ese proveedor permite reconstruir por sí solo la edición diaria. Una ejecución sin cambios no genera una diferencia ni acredita esta última prueba.

Solo GitHub CLI recibe `GH_TOKEN` y solo Wrangler recibe el token de Pages. Git, las pruebas y la compilación no heredan estos tokens ni las credenciales del archivo en su entorno. Esto no aísla procesos hostiles del mismo ejecutor: revisa el código de `main` y sus dependencias antes de autorizar una entrega. Nunca incluyas el directorio privado temporal, los inventarios o los respaldos en Pages ni en artefactos de Actions.

## Publicar una versión

El [flujo de producción](../.github/workflows/produccion.yml) usa el proyecto `mundiflux` de Pages por carga directa, sin integración Git, vistas previas ni cambios de DNS. El envío de commits por sí solo no publica. **Solo un publicador a la vez**: el horario y los lanzamientos manuales comparten el grupo `mundiflux-production`, sin cancelar una carga activa. Ese grupo no excluye al adaptador local.

### Configurar el relevo una vez

1. En **Settings → Environments → production**, admite exclusivamente la rama `main`, sin etiquetas ni excepciones de administrador. Usa el entorno existente. `deployment: false` evita crear un despliegue vacío antes del que registra el publicador. No añadas reglas personalizadas de aplicaciones de protección incompatibles con [esta opción](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idenvironment).
2. Configura la [huella independiente de destinos](archivo-de-produccion.md#acceso) `MUNDIFLUX_TARGET_SHA256` en lugar de guardar los identificadores en variables visibles. Conserva los secretos `MUNDIFLUX_ARCHIVE_TARGET`, `MUNDIFLUX_KV_TOKEN`, `SUPABASE_PUBLISHABLE_KEY`, `MUNDIFLUX_STORAGE_EMAIL` y `MUNDIFLUX_STORAGE_PASSWORD`. Para sembrar el archivo no se necesita Pages.
3. Reserva la cuenta de Cloudflare exclusivamente para MundiFlux. **No crees un token de la cuenta que aloja otros proyectos**: [Pages Write permite modificarlos y borrarlos](https://developers.cloudflare.com/fundamentals/api/reference/permissions/). Usa dos tokens distintos de la cuenta exclusiva: **Workers KV Storage → Edit** para el archivo y **Cloudflare Pages → Edit** para `CLOUDFLARE_API_TOKEN`, sin DNS ni otros permisos. Comprueba que Pages y KV usan la misma cuenta. Configura `MUNDIFLUX_PAGES_HOST` con el valor exacto de `subdomain` de Pages, sin protocolo, identificador de entrega ni rutas. [Puede incluir un sufijo](https://developers.cloudflare.com/pages/get-started/direct-upload/). No lo deduzcas a partir del nombre del proyecto. GitHub proporciona el token del trabajo. Rota los accesos por separado antes de su vencimiento y revoca los anteriores tras comprobar el relevo.
4. Antes del primer envío recupera el ZIP de la versión activa, comprueba su SHA-256 contra GitHub y carga esos mismos bytes con `save` y `read` del [archivo privado](archivo-de-produccion.md). Si hay una diferencia activa, incluye también su base. No sustituyas una copia por una recompilación. Conserva los archivos históricos locales.
5. **Preparación sin corte.** Si cambias de cuenta, completa solo la [preparación de Pages y el inventario del dominio](#trasladar-pages-a-la-cuenta-exclusiva). El Dell sigue a cargo del horario. Detente aquí hasta que el titular autorice el corte.
6. **Corte autorizado.** [Deshabilita el temporizador local](#programación-de-usuario-en-linux) y espera a que termine el servicio. Comprueba que no haya publicaciones activas ni en cola en Actions. Vuelve a cotejar la entrega activa y ambas copias. Si cambió la edición, actualiza y verifica los respaldos antes de continuar. Si cambias de cuenta, realiza ahora el [traslado de Pages](#trasladar-pages-a-la-cuenta-exclusiva) con ambos publicadores parados.
7. **Relevo a Actions.** Solo cuando coincidan el dominio, el origen de Pages, la entrega registrada en GitHub y las dos copias, [entrega la versión de software](#entregar-una-versión-de-software). Al incorporar `produccion.yml` a `main`, el horario de `daily` puede ejecutarse sin esperar al primer `release`. Deja margen para completar y verificar `release` antes de las **17:30 de Berlín**. Mantén deshabilitado el temporizador del Dell.

### Trasladar Pages a la cuenta exclusiva

**Preparación sin afectar al sitio actual.** En la cuenta exclusiva crea solo el proyecto definitivo `mundiflux` por carga directa, rama `main`, sin integración Git, dominios personalizados ni despliegues. Comprueba el nombre, la cuenta, la rama y el subdominio asignado. Un proyecto vacío no es una producción conciliada: no ejecutes `release` ni `daily` para inicializarlo. El publicador valida el mismo origen exacto en el registro de GitHub, la lista de Pages y el resultado de Wrangler.

**Antes de deshabilitar el temporizador del Dell**, comprueba que el traslado sea viable. El [dominio raíz](https://developers.cloudflare.com/pages/configuration/custom-domains/) debe estar en la cuenta del proyecto. El [traslado entre cuentas de Cloudflare Registrar](https://developers.cloudflare.com/registrar/account-options/inter-account-transfer/) exige más de diez días desde el registro, validación de ambas cuentas y cumplir las demás condiciones del registrador. La cuenta de destino asume la renovación. La configuración no se transfiere y el registro se bloquea para otro traslado durante 30 días.

Inventaría y conserva fuera de Git los registros DNS, correo, DNSSEC, certificados, reglas y redirecciones del dominio. Comprueba en destino el plan gratuito, las condiciones de renovación y cómo reconstruirlos. No inicies el corte si falta algún registro, certificado o vía de recuperación.

**Traslado durante el corte autorizado.** Antes de enviar el parche, confirma en UTC que se superó el plazo del registrador y que el titular autorizó el corte. Sigue el paso 6 de [Configurar el relevo](#configurar-el-relevo-una-vez): detén y drena ambos publicadores y coteja la entrega vigente. El flujo temporal comprueba las dos copias privadas antes de escribir en Pages.

1. **Continuidad temporal de `v1.0.0`.** Ejecuta **Continuidad de MundiFlux** una sola vez en `main`, sobre el parche aislado de Divisas sin los flujos de producción ni de vigilancia y con el proyecto `mundiflux` preexistente y vacío. El flujo coteja ambos respaldos y los dos orígenes HTTPS. Envía solo los recursos públicos que faltan y solicita [un despliegue de Pages](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/create/) con el manifiesto y `_headers`. Comprueba su estado por ID y verifica los 50 archivos, cabeceras y 404 en la nueva URL inmutable. No registra un despliegue en GitHub ni traslada el dominio. Conserva la entrega anterior. Si falla o se pierde la respuesta, **no vuelvas a ejecutar el flujo**: concilia en Pages por fase, commit y URL inmutable antes de actuar.
2. Solo entonces tramita el traslado conforme al registrador, reconstruye la zona y vincula el dominio. Comprueba HTTPS, DNS, correo y contenido en el dominio y el origen. Registra en GitHub una entrega nueva de continuidad con el mismo commit y los mismos metadatos de respaldo, versión y edición, y la nueva URL inmutable en `log_url`. No alteres el registro histórico ni marques éxito sin verificar el dominio. Tras conciliar este registro, retira `continuidad.yml`, su script, su prueba y la exportación temporal antes de recuperar los horarios. Vuelve al paso 7 de [Configurar el relevo](#configurar-el-relevo-una-vez).

**Si algo falla**, mantén los publicadores parados. Antes del traslado conserva el sitio original; después, restaura el contenido y la configuración verificados en la nueva cuenta. No cuentes con una transferencia de vuelta inmediata ni con que Pages importe el historial de reversiones.

### Entregar una versión de software

No avances `main` mientras haya otro publicador activo. Para una versión posterior al relevo, comprueba también la cola de Actions y evita la ventana diaria. Si es necesario, desactiva temporalmente el flujo y vuelve a activarlo antes del lanzamiento manual.

**La beta integrada es solo para la vista previa local.** Puedes probarla con `pnpm build` y `pnpm preview`. Parte de la línea pública de `v1.0.1` (`b3ea781`) y envía solo historial autorizado para distribución. `59d9808` es la integración mixta, no una versión pública. No envíes `local/mundiflux` ni todas las referencias: el historial mixto conserva cortes no públicos, aunque se filtre el árbol final o la compilación. El control de entrega solo admite Capital y Liquidez juntas, en versión estable y sin originales ni proyecciones en Git. Las tablas de `tic-local/` no se publican: el sitio estático muestra el ejemplo ficticio. El nombre de un archivo JavaScript no permite saber qué cifras contiene, incluso si se carga de forma diferida. `pnpm run verify` invalida el recibo anterior y comprueba el árbol preparado antes de compilar. Tanto `release` como `daily`, en GitHub Actions y en el adaptador local, comprueban el árbol del commit antes de consultar a proveedores o destinos; un recibo previo no autoriza la edición mixta.

**Al añadir, mover o renombrar una fuente local**, revisa `privateInputs`, `jointSources` y `deliveryEntries` en [el control de entrega](../scripts/release.ts) y en [sus pruebas](../tests/release.test.ts). El control identifica las rutas de los datos financieros; no considera privado todo archivo JSON. La configuración, las traducciones y las pruebas pueden usar ese formato. El inventario de salida sigue rechazando un JSON independiente ajeno al sitio. Revisa también el contenido de los módulos. Incluye las proyecciones autorizadas en la huella de [Vite](../vite.config.ts), la copia de prueba y la comprobación de versión del [piloto](../e2e/pilot.spec.ts). No guardes las respuestas de los proveedores en Git.

1. Incrementa la versión de `package.json`. Usa los originales de la **última edición publicada**, no una descarga histórica más reciente. Descarga la base desde la metodología a `src/lib/eurofxref-hist.zip` y, si se ofrecen novedades, guarda el paquete como `static/updates.zip`. Para `pnpm run verify` también sirve el nombre `static/updates-<SHA-256>.zip` si la huella coincide. Usa solo uno de los dos nombres. Si la edición solo tiene base, aparta cualquier `static/updates*.zip` que ya exista. Conserva las copias de desarrollo fuera de `static/` antes de sustituirlas. Coteja los SHA-256 de Divisas con la metodología. Si la edición ya incluye Capital y Liquidez, recupera además las seis proyecciones del [respaldo privado](archivo-de-produccion.md#respaldo-con-proyecciones-privadas) y comprueba la huella conjunta contra `payload.edition` en GitHub Deployments. Para las betas 1 y 2, sin ese campo, comprueba el respaldo completo con `payload.archive_sha256` y usa su único ZIP del BCE. Prepara con `git add` solo el código y la documentación; Git ignora los ZIP.
2. Ejecuta `pnpm run verify` antes del commit o sobre el commit final limpio. No dejes cambios sin preparar ni modifiques el índice mientras se verifica. El comando prueba y compila una copia del índice con los originales y las dependencias instaladas. Si pasan las pruebas, los tipos y Chromium, deja el sitio en `build/` y el recibo en `.svelte-kit/mundiflux-verified.json`.
3. Revisa `git diff --cached` y confirma los cambios si aún no lo has hecho. Integra la versión en `main` por avance rápido. Si la integración cambia el árbol, vuelve a verificarlo. Etiqueta el commit final, nunca una rama anterior a la integración. Desde `main` y con el árbol limpio, publica la rama y la etiqueta anotada juntas, sin forzar:

   ```sh
   version="v$(node -p "require('./package.json').version")"
   git tag -a "$version" -m "MundiFlux $version"
   git push --atomic origin HEAD:refs/heads/main "refs/tags/$version"
   ```

4. En **Actions → Producción de MundiFlux → Run workflow**, selecciona `main` y `release` (o `gh workflow run produccion.yml --ref main -f operation=release`). Debe conservar el cierre y las descargas de Divisas. La primera incorporación de las proyecciones cambia la huella conjunta, no el SHA-256 de Divisas. El ejecutor obtiene la etiqueta, instala con el bloqueo de dependencias, comprueba el programa con Chromium y usa Wrangler 4.157.0. Cada ejecución necesita un checkout nuevo, también después de un fallo: no reutilices los ZIP escritos en un intento anterior.
5. Verifica el éxito en GitHub Deployments, las páginas ES/EN y los respaldos. Después utiliza `daily` para procesar las sesiones pendientes (`gh workflow run produccion.yml --ref main -f operation=daily`). Una ejecución sin novedades debe terminar sin subir nada. La tarea automática usará `daily` a las **17:30 de Berlín**, también en fines de semana. GitHub puede retrasarla u omitirla.
6. Comprueba la [vigilancia de las 20:15](vigilancia.md) y la recepción de los avisos. Mantén las unidades locales deshabilitadas, sin borrarlas, hasta observar una cita programada con datos nuevos, confirmar el cierre publicado y recuperar la base y la diferencia desde **cada proveedor**. Revisa la actividad de Actions antes de 60 días de inactividad del repositorio público.

**Si falla el primer lanzamiento de software en Actions tras el cambio de origen.** Si el nuevo origen de Pages tiene sufijo y la última etiqueta es `v1.0.0`, **no reactives el temporizador**: ese adaptador no reconoce el nuevo host. Mantén las páginas de continuidad confirmadas y coteja la URL activa con el historial de Pages, el registro de GitHub y ambas copias archivadas. Durante el relevo, no hagas cambios manuales en Pages mientras se guardan las copias. Si la etiqueta ya está publicada, concilia el estado de la entrega antes de reintentar: no repitas la carga a ciegas. Antes de plantearte la reversión, corrige el lanzamiento con un publicador compatible con el nuevo host y una versión etiquetada.

**Reversión al publicador local.** Desactiva primero `produccion.yml` y comprueba que no queden ejecuciones activas ni en cola. Espera a que termine cualquier carga en curso. Concilia GitHub, Pages y los ZIP de la última edición aceptada. Restablece el [directorio de producción](#trasladar-el-publicador-a-otra-máquina) y el clon de la versión etiquetada antes de volver a habilitar el temporizador: `Persistent=true` puede dispararlo de inmediato. Solo en este modo, con Actions desactivado, se usan directamente `pnpm run release` y `pnpm run daily` con GitHub CLI y Wrangler autenticados y el archivo local, por defecto `~/Nextcloud/Proyectos/MundiFlux/Produccion/`. Nunca los uses como simulación.

La publicación exige que `HEAD`, `main` en GitHub y el commit de la etiqueta anotada coincidan. También contrasta el árbol, la versión y el sello con el recibo local. Guarda ZIP y huellas en una carpeta por versión y comprueba la restauración local, no la sincronización remota. Registra el commit en [GitHub Deployments](https://api.github.com/repos/aivm23/MundiFlux/deployments?environment=production), sube solo el sitio estático y exige coincidencia por HTTPS en [mundiflux.com](https://mundiflux.com/), incluidas las cabeceras HTML y dos respuestas 404. En estas últimas Pages usa `Cache-Control: no-store`. El respaldo no admite enlaces simbólicos.

Después de cada carga nueva, `release` y `daily` comprueban el sitio en el dominio público. Pages puede confirmar la carga antes de que se propague la política de seguridad o un recurso nuevo. Si aparece «Cabecera distinta: Content-Security-Policy» o un HTTP 404 para un archivo del inventario bajo `/_app/immutable/`, el mensaje indica la ruta afectada. Solo se repite la verificación HTTPS completa: hasta tres veces más en total, con cinco segundos de espera entre intentos. Nunca se vuelve a subir el sitio. Si el error persiste, se registra el fallo. Un contenido distinto, un 404 inesperado en otra ruta o cualquier otro error detienen la comprobación de inmediato.

Si la misma entrega de software ya está activa (misma versión, commit y respaldo verificado, sin una edición diaria posterior), `pnpm run release` comprueba el sitio por HTTPS sin subirlo de nuevo. Si el HTML candidato coincide con otra entrega de Pages, el publicador se detiene con «La entrega ya existe en Pages» o avisa de una ambigüedad. No activa esa copia.

**Si Pages aceptó la carga y falló la comprobación o el registro final**, conserva el ID y la URL impresos. Contrasta el respaldo con el dominio y la URL de la entrega. Solo si coinciden, corrige el estado de ese despliegue en GitHub, sin repetir la subida. El fallo no revierte automáticamente la publicación. Nunca muevas una etiqueta publicada.

## Actualizar los datos de producción

En Actions, `daily` recupera el respaldo en un directorio privado temporal; en el adaptador local, `pnpm run daily` comprueba el corte de la última entrega confirmada en GitHub contra el respaldo local de producción. Requiere la versión ya publicada, el árbol limpio, los mismos accesos que `release` y el puerto 4173 libre. No modifica el ZIP de desarrollo ni ejecuta commits o pushes.

El control se fija a las **17:30 en Europe/Berlin**. El [BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) suele publicar alrededor de las 16:00 CET. Se cuentan días laborables salvo [cierres TARGET](https://www.ecb.europa.eu/ecb/contacts/working-hours/html/index.en.html), no todos los festivos de oficina. Antes de 2028 hay que revisar el [calendario TARGET](../src/lib/target.ts) y la [cobertura del actualizador](../src/lib/updates.ts).

Sin sesiones pendientes no se descargan cotizaciones. Una revisión de Capital o Liquidez sí puede generar una edición con la misma fecha BCE y las mismas descargas de Divisas. Para una sesión se conserva el ZIP diario y se contrasta con el XML reciente, que también permite detectar rectificaciones del cierre anterior. Para varias sesiones se usa solo el XML reciente. Si falta el solapamiento, hay discrepancias o quedan huecos, no se publica. La base histórica no se descarga de nuevo. La compilación aislada recibe sus extremos verificados; el explorador sigue necesitando el histórico para las comparaciones.

Cada edición mantiene el commit y la etiqueta del programa. El despliegue registra el corte de datos, la huella de la edición y la del respaldo. El [procedimiento de recuperación](06-data-engineering.md#recuperar-una-edición-diaria) necesita **dos** ZIP privados: la versión de software y la diferencia del corte elegido. No se encadenan los días ni se borran respaldos al publicar. Solo si falta la carpeta con huella se busca la anterior, `<etiqueta>-AAAA-MM-DD`. Una carpeta incompleta o dañada detiene el proceso. Si el respaldo diario antiguo es **completo**, no sirve de base para diferencias: publica primero una nueva versión de software con esa misma edición verificada.

`release` y `daily` se excluyen mediante `.publicando` en la carpeta de producción. Si el proceso se interrumpió, comprueba antes los procesos activos, GitHub Deployments, Pages y las huellas del respaldo.

La autorización de `daily` en Actions se detiene ante un despliegue sin estados: hay que conciliarlo antes de continuar. El publicador busca entre los 100 registros recientes el éxito que corresponde a la URL de Pages cuyo HTML español coincide byte por byte con el dominio. Si una URL no responde, solo se descarta cuando GitHub confirma que corresponde a otra versión o a una edición distinta de la misma versión. Sin esa evidencia, o si puede ser una copia idéntica, se detiene la publicación. Se exige una coincidencia legible y confirmada. El cotejo usa los registros y el HTML servido, no un identificador canónico de Pages. Al terminar la consulta se comprueba de nuevo el dominio, por si hubo una restauración durante la espera. Tras una restauración puede ser una entrega anterior marcada como inactiva por GitHub.

**Excepción para cargas antiguas repetidas del software.** Si varias URL sirven el mismo HTML que el dominio, no se elige una por orden. Solo se admite la misma versión, commit, huella de respaldo y edición (si consta) con éxito en GitHub para cada URL, sin corte diario. Se contrasta la rama `main` y el commit abreviado de Pages con GitHub. Se verifica el ZIP de software, se comparan en cada URL y en el dominio todas las rutas de su inventario y se vuelve a consultar la lista de Pages. El alcance de la carga lo acredita el publicador: solo sube los archivos del respaldo desde un directorio temporal vacío y registra la URL inmutable devuelta por Wrangler. HTTP no permite enumerar rutas adicionales; no atribuyas a este proceso una carga manual. El éxito equivalente más reciente identifica la entrega, no qué URL está activa. Si no coinciden, revisa las URL indicadas, los registros y el respaldo antes de publicar. No borres ninguna copia para resolver la ambigüedad.

Antes de subir una diferencia se restaura la copia con los dos ZIP de disco y después se vuelve a comprobar la producción. Si la base falta o las copias cambian mientras se consulta Pages, no se sube la edición. Si Pages ya cambió o hay una operación en curso, detente y contrasta la entrega real y su estado; no marques como correcta una carga fallida. No repitas una carga aceptada. Solo si no queda ningún publicador activo y el estado está conciliado, retira el directorio vacío con `rmdir`. Una carpeta de respaldo incompleta se conserva aparte; nunca se sobrescribe.

### Reactivar una edición diaria sin volver a subirla

Si alguien restaura una entrega anterior en Pages, `daily` no deshace esa decisión. En Actions se detiene para que el operador concilie la reversión. En el adaptador local, cuando la última entrega correcta de GitHub es una edición diaria posterior del mismo software (incluso una revisión de las proyecciones con idéntico cierre y SHA de Divisas), comprueba su respaldo y todos sus archivos públicos en la URL de producción de esa entrega. Si la identifica sin ambigüedad, termina con error e indica la URL activa, la fecha, la URL que se puede reactivar y su identificador. No consulta al BCE, no compila ni crea otro despliegue.

1. Revisa por qué se retiró la edición. Si aún hay un problema, no la reactives.
2. En **Workers & Pages → mundiflux → Deployments → All deployments**, comprueba que la activa no cambió. Localiza la entrega de producción por la URL y el identificador indicados. Elige **⋯ → Rollback to this deployment** y confirma. [Pages permite volver a una entrega más reciente](https://developers.cloudflare.com/pages/configuration/rollbacks/); Wrangler 4.157.0 no ofrece esta operación para Pages.
3. Comprueba la fecha y las descargas en ambos idiomas del dominio. Ejecuta `daily` desde el publicador activo para verificar qué edición está activa y procesar solo las sesiones pendientes. Sin novedades, no repite la carga.

Si el mensaje solo dice «La entrega ya existe en Pages», no hay una reactivación verificada. Concilia primero la URL, GitHub y el respaldo.

### Trasladar el publicador a otra máquina

`pnpm run daily` comprueba las sesiones pendientes una vez y termina. **No requiere systemd ni Nextcloud**. El programador solo debe ejecutarlo desde la raíz de la versión publicada a las 17:30 de Berlín (incluido el horario de verano) y avisar si el proceso falla. No uses la carpeta de desarrollo para una ejecución desatendida.

1. **Detén el programador de origen** y espera a que termine la ejecución activa. Concilia antes cualquier intento incompleto. Solo debe haber un publicador: `.publicando` no coordina dos máquinas con copias sincronizadas.
2. En el destino, prepara una copia limpia del commit etiquetado de producción, con su etiqueta anotada y acceso al remoto. Instala Node ≥24.16, pnpm 12.18, Git, GitHub CLI, Wrangler 4 y Chromium. Ejecuta `pnpm install --frozen-lockfile` con las dependencias de desarrollo. No copies `node_modules`, perfiles ni credenciales. Autoriza GitHub y Pages por separado en el destino y comprueba que funcionan sin interacción.
3. Traslada el directorio privado de respaldos fuera del repositorio. Conserva nombres, permisos y huellas; verifica la [base y la diferencia activa](06-data-engineering.md#recuperar-una-edición-diaria) contra GitHub. El clon no contiene los datos. No necesitas el ZIP de desarrollo ni ejecutar `pnpm data`.
4. Configura en el proceso y en su programador la cuenta exclusiva de Wrangler y el mismo `MUNDIFLUX_PAGES_HOST` comprobado en GitHub. El adaptador local sin esa variable identifica solo el origen histórico `mundiflux.pages.dev`. Usa rutas absolutas. Por ejemplo:

   ```sh
   export MUNDIFLUX_BACKUP_DIR=/srv/mundiflux/respaldos
   export MUNDIFLUX_CHROMIUM=/opt/chromium/chrome
   ```

   `release` y `daily` deben usar **la misma carpeta** existente, escribible y sin enlaces simbólicos. Si omites las variables se conservan los valores locales anteriores. Una ruta explícita vacía o relativa es un error; no se busca otra copia. Define también el `PATH` de las herramientas en el entorno del programador.
5. Con el puerto 4173 libre, ejecuta `pnpm run daily` **solo en el destino**. Es una ejecución real: si faltan sesiones puede publicar. Comprueba el corte y el estado de GitHub y Pages. Activa el nuevo horario únicamente después de verificar el resultado. Para volver al origen, aplica el mismo procedimiento en sentido inverso con las copias vigentes.

### Programación de usuario en Linux

Si utilizas el adaptador local, `mundiflux-daily.timer` activa `mundiflux-daily.service` con `OnCalendar=*-*-* 17:30:00 Europe/Berlin` y `Persistent=true`. El servicio de tipo `oneshot` ejecuta únicamente `pnpm run daily` en la copia de producción. Las unidades y los accesos se configuran en cada equipo; no se distribuyen con el sitio.

- Consulta la próxima cita con `systemctl --user list-timers mundiflux-daily.timer` y la última ejecución con `journalctl --user -u mundiflux-daily.service`. Si el proceso falla, `OnFailure` solicita un aviso de escritorio. Un equipo apagado no puede avisar por sí mismo.
- Antes de publicar **otra versión del programa**, deshabilita el temporizador con `systemctl --user disable --now mundiflux-daily.timer` y espera a que termine el servicio. Así no se reactivará si reinicias el equipo durante la publicación. No adelantes `main` por separado: la actualización comprueba que el commit, la etiqueta y `main` coincidan.
- **Solo si el publicador sigue siendo local**, tras verificar la nueva entrega, cambia `WorkingDirectory` a su copia limpia. Recarga con `systemctl --user daemon-reload`, comprueba el servicio y activa el horario con `systemctl --user enable --now mundiflux-daily.timer`. Si trasladas el proceso, deshabilita antes el temporizador de origen con `systemctl --user disable --now mundiflux-daily.timer` y sigue el procedimiento de traslado.

## Entrega estática

`pnpm build` prerenderiza el sitio y ejecuta `scripts/pages.ts`. Incluye la licencia propia, los avisos de terceros, `404.html` para las rutas ausentes y las reglas de respuesta en `_headers`. La política de contenido permite recursos locales y autoriza mediante SHA-256 los bloques de arranque de esta compilación. Si cambia su estructura, revisa el HTML: no reutilices las cabeceras de otra compilación. `pnpm preview` no aplica las reglas de Cloudflare; las pruebas de Chromium ensayan la política en modo informe y en modo obligatorio.

Si aparece «Revisar el anunciador de SvelteKit antes de publicar.», comprueba que el preprocesador de `vite.config.ts` adapta la región de avisos de la versión instalada. La compilación espera `aria-live="assertive"` y la clase `sr` sin estilo en línea. Revisa la plantilla emitida y prueba el cambio de idioma con la política activa antes de publicar.

La entrega se hace en un proyecto de Pages independiente, solo con el contenido comprobado de `build/`. No se publica el ZIP privado de prueba, el repositorio ni el inventario de recuperación. Conserva juntos el árbol de la entrega y sus huellas fuera del alojamiento. Para recuperar una edición, comprueba las huellas y restaura el árbol entero o usa una versión de producción anterior de Pages ya verificada. Comprueba después HTTPS, raíz, ambos idiomas, las cabeceras y la huella del original. Pide una ruta y un recurso inexistentes: ambos deben devolver HTTP 404 con enlaces a `/es/fx/` y `/en/fx/`.

Un ciclo ejecutado a mano no demuestra que exista una tarea diaria programada. El [paquete privado inicial](16-decision-de-lanzamiento.md) se conserva por separado.
