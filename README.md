<img src="static/mundiflux.svg" width="72" alt="">

# MundiFlux

MundiFlux es un observatorio de divisas de código abierto. Permite comparar once monedas desde 2005 y explorar una pregunta: **cuando el euro sube frente al dólar, ¿también gana terreno frente a las demás divisas?**

**[Abrir el explorador en español](https://mundiflux.com/es/fx/)** · [English](https://mundiflux.com/en/fx/) · [Cómo usarlo](docs/desarrollo-y-publicacion.md#probar-el-explorador)

## Cuatro formas de leer el mercado

- **De una moneda a otra.** Elige un par y dos fechas para ver cuánto cambió su tipo de cambio. En la matriz de cruces puedes comparar los 110 pares posibles sin perder el período elegido. Para calcular un importe en otra moneda, abre **¿Qué quieres explorar? → Convertir divisas**. Empieza en la última sesión registrada del BCE. Puedes cambiar la fecha y las monedas sin modificar el gráfico.
- **Con y sin ajuste por precios.** En **¿Qué quieres explorar?**, abre **EUR/SEK y precios**. De agosto a septiembre de 2026, el euro se apreció un 1,90 % frente a la corona sueca. Al tener en cuenta los precios de las dos economías, la apreciación fue del 1,56 %. En esos mismos meses, el euro bajó un 0,18 % en MF11 y un 0,26 % en el índice nominal del BIS. La tabla explica [por qué cambian los resultados](docs/07-financial-methodology.md#cómo-pudo-subir-el-euro-frente-a-la-corona-sueca-y-bajar-frente-a-dos-cestas).
- **Frente al conjunto.** El índice MF11 compara cada moneda con la misma cesta de once divisas. Todas las curvas parten de 100, de modo que puedes ver cuáles ganaron o perdieron terreno durante el período.
- **Frente a los socios comerciales.** Abre **Tipos efectivos** y elige dos meses. Compara el cambio nominal de cada divisa con su cambio real, ajustado por los precios relativos de consumo. Los [índices mensuales del BIS](https://data.bis.org/topics/EER) usan pesos comerciales propios de cada economía, no la cesta de MF11.

La clasificación muestra frente a cuántas de las otras diez monedas se apreció cada divisa. Pulsa **Reproducir** para recorrer las sesiones o abre **¿Cómo se movieron las once divisas?** para consultar la dispersión, la volatilidad diaria y las correlaciones.

## ¿Cuánto recibiría al vender una inversión?

Abre **Simulador de inversión**. Elige la fecha de compra, la moneda en la que valoras la inversión y la moneda en la que quieres cobrar. Puedes usar cualquiera de los 110 pares, por ejemplo NOK → EUR o GBP → SEK. La simulación separa el resultado de la inversión del efecto del cambio. Los importes no salen del navegador y se borran al cerrar. En **Ejemplo de cartera** puedes comparar dos escenarios 60/40 con tipos ficticios: solo cambia la moneda del efectivo.

## Tres momentos para explorar

En **Eventos destacados**, pulsa **Explorar** y elige una pestaña: la decisión del Banco de Japón de 2022, el resultado del referéndum británico de 2016 o la decisión del Banco Nacional Suizo de 2015. Compara las tres sesiones de cada episodio y consulta la fuente original. Al cerrar, tu comparación sigue disponible.

**Compartir** guarda en el enlace la comparación, no los importes ni las consultas. Si la edición de datos ya no está disponible, tendrás que elegir explícitamente si quieres usar la actual.

## Reservas mundiales de divisas

En **¿Qué quieres explorar?**, abre **Ver mosaico**. Elige un bloque o una fila de la lista para identificar la cuota de cada moneda en las reservas oficiales de divisas. Es una fotografía trimestral del [Fondo Monetario Internacional, COFER](https://data.imf.org/en/datasets/IMF.STA%3ACOFER), independiente de las fechas de tu comparación. Los datos conservan las [condiciones del FMI](https://www.imf.org/en/about/copyright-and-terms), no la licencia del código.

## De dónde salen los tipos de cambio

La comparación diaria utiliza los [tipos de referencia del Banco Central Europeo](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). La fecha del explorador indica la última sesión común disponible. No son cotizaciones en tiempo real ni precios de compraventa.

Los cruces y los índices diarios MF11 son cálculos de MundiFlux, no estadísticas oficiales del BCE. Se calculan en tu navegador. Las variaciones diarias reflejan tipos de cambio nominales, no movimientos de capital ni rentabilidades de inversión.

**Descargas.** En **Metodología** encontrarás el ZIP histórico del BCE y, cuando haya novedades, otro ZIP que agrupa los originales posteriores sin modificarlos. Comprueba la huella SHA-256 de cada archivo. Para Eurostat, el BIS y el FMI, cada consulta enlaza a su fuente. MundiFlux no ofrece un CSV combinado ni exporta los datos del simulador. Consulta el [alcance por fuente](docs/05-data-sources.md#descargas-de-divisas-en-la-versión-100).

El ejemplo EUR/SEK usa las medias mensuales del cambio y los índices de precios de consumo armonizados de la [consulta de Eurostat del 20 de diciembre de 2026](docs/05a-api-evidence.md#eurostat-del-tipo-nominal-al-real-bilateral). El ajuste bilateral es un cálculo retrospectivo de MundiFlux, no un índice oficial.

Los tipos efectivos proceden del Banco de Pagos Internacionales (BIS). La [consulta del 19 de diciembre de 2026](docs/05a-api-evidence.md#bis-tipos-efectivos-y-precios-de-las-once-economías) cubre de abril de 2005 a noviembre de 2026 y puede incluir revisiones. MundiFlux calcula los cambios entre meses. Las traducciones no son oficiales del BIS y los datos conservan las [condiciones del BIS](https://data.bis.org/help/legal).

[Cómo se calcula MF11](docs/07-financial-methodology.md) · [Fuentes y condiciones de uso](docs/05-data-sources.md) · [Documentación del proyecto](docs/00-executive-summary.md) · [Desarrollo y publicación](docs/desarrollo-y-publicacion.md)

## Licencias

[Código, pruebas y ejemplos propios: MIT](LICENSE) · [Documentación original: CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) con atribución a los colaboradores de MundiFlux. Las marcas y logotipos de MundiFlux y [aivm23](https://aivm23.com/) quedan excluidos.

[Manrope](static/manrope-OFL.txt) se distribuye bajo SIL OFL 1.1. Los datos y demás materiales de terceros conservan sus condiciones de uso. [Política del SEBC](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html) · [Aviso del BCE](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html).
