# MundiFlux · Documentación de Divisas 1.0.0

- **Usar el producto:** [explorador](https://mundiflux.com/es/fx/) y [guía de uso](desarrollo-y-publicacion.md#probar-el-explorador).
- **Interpretar los resultados:** [método MF-FX 1.0](07-financial-methodology.md), [fuentes y descargas](05-data-sources.md#descargas-de-divisas-en-la-versión-100) y [licencias](../README.md#licencias).
- **Reproducir y mantener el sitio:** [auditoría local](auditoria-divisas-1.0.0.md), [desarrollo y publicación](desarrollo-y-publicacion.md) y [alcance y próximos hitos](14-mvp-and-roadmap.md).

## Informe inicial de viabilidad y arquitectura · 17/12/2026

El informe y los cuatro ADR documentan las alternativas estudiadas antes de construir el explorador. Divisas adoptó el sitio estático, el cálculo local y la cesta común. Para los datos se eligieron los ZIP del BCE y la [actualización incremental](06-data-engineering.md#ciclo-diario-del-bce), no la publicación de paneles JSON. El alojamiento usa Cloudflare Pages sin funciones.

**Recomendación inicial: construir un prototipo local antes del lanzamiento.** El problema inicial es comparar precios relativos de once divisas, no rastrear transferencias de dinero. El histórico cabe holgadamente en el navegador ensayado. Los condicionantes para abrirlo al público son los derechos de redistribución, la conservación de ediciones y la comprensión de las medidas, antes que el coste de cómputo.

En ese corte aún no había producto ni despliegues. Los ADR conservan su estado original de propuesta. Lectura: **verificado** = fuente primaria o consulta identificada; **medido** = prueba aislada reproducible; **estimación** = depende de hipótesis; **propuesta** = decisión que aún puede cambiar.

## La pregunta que demuestra el producto

**¿Se fortaleció el franco o se debilitó el euro?** Entre el 16-12-2016 y el 17-12-2026, a partir de las referencias del BCE, el CHF subió un 27,50 % respecto de la cesta común propuesta y el EUR un 10,31 %. El CHF se apreció un **15,58 % frente al EUR** y ganó frente a las otras diez monedas. El euro también se fortaleció respecto de la cesta. Ninguna de esas cifras mide cuántos euros se transfirieron a Suiza.

Es un cálculo nominal retrospectivo de MundiFlux, no un índice oficial ni una rentabilidad de inversión. El 17-12-2016 era sábado. El retorno bilateral se obtiene dividiendo los niveles sin redondear, no restando porcentajes. [Fórmula y demás ejemplos](07-financial-methodology.md) · [código de reproducción y control decimal](11-performance-and-benchmarks.md).

## Qué se comprobó

| Evidencia | Implicación para decidir |
|---|---|
| **Medido:** ZIP histórico de 645 319 bytes, 7 160 fechas desde enero de 1999. Los diez cruces en EUR coinciden en 5 561 sesiones desde 01-04-2005 por la entrada del CNY. | Mantener MF11 desde esa fecha. No vender 25 o 50 años de cobertura común ni empalmar otra cesta sin avisar. |
| **Medido:** proyección compacta del panel, 471 258 bytes JSON y 154 823 con gzip; **159 840 bytes gzip** si se conservan los decimales como texto. En carga sintética numérica del mismo orden, medianas de 2 ms para analizar y 2 ms para calcular en un navegador de escritorio. | Cálculo local plausible. No justifica una API de consultas, SQL en el navegador o GPU. Falta validar la aplicación real y móviles. |
| **Medido:** 44 índices en cuatro intervalos coincidieron con un cálculo decimal independiente dentro de 10⁻¹² relativo. | El modelo se puede especificar y verificar sin framework. No es prueba de producción. |
| **Verificado:** ZIP/XML del BCE accesibles pese a un 503 de REST. Lecturas útiles de BIS, FMI, CFTC, Treasury TIC, Eurostat, BNS, Banco de Canadá y Frankfurter; histórico HTML del Board accesible. | Un archivo pequeño y completo puede ser mejor interfaz que un API. FRED pidió clave, OCDE devolvió 403 y WDI agotó el tiempo; no se dan por verificadas esas series. [Peticiones y respuestas](05a-api-evidence.md). |
| **Documentado:** el SEBC condiciona el uso de estadísticas y metadatos sin modificar; el aviso del BCE pide declarar transformaciones. FRED restringe el archivo por API. | Resolver la habilitación del formato y usos concretos. No tratar acceso gratuito como licencia MIT de la base de datos. [Matriz de derechos](05-data-sources.md). |

## Decisiones de arquitectura

Cada ADR es la fuente de la elección y su criterio de reapertura. Los capítulos correspondientes contienen su desarrollo, no una segunda decisión independiente.

| Decisión propuesta | Motivo y límite | Registro |
|---|---|---|
| Sitio estático prerenderizado + cálculo interactivo local. | Precalcular todo limita ventanas; edge o backend permanente no aportan valor para archivos públicos pequeños. | [ADR 1 · Distribución](adr/0001-distribucion.md) |
| Base 100 y media geométrica equiponderada de una cesta común fija. | Los cocientes reproducen pares; excluir la moneda propia cambia la escala. Competitividad real y fortaleza nominal son medidas distintas. | [ADR 2 · Medida](adr/0002-medida.md) |
| TypeScript estricto, SvelteKit estático con Vite, D3 modular, SVG y tabla. Node para el lote. Un paquete pnpm. | Un modelo de lectura, pocas fronteras técnicas. Separar el motor por módulos ahora; workspace o publicación de biblioteca solo con un segundo consumidor. | [ADR 3 · Herramientas](adr/0003-herramientas.md) |
| Ingestión completa del BCE, validación y edición por huella. | Histórico pequeño, correcciones antiguas detectables y último conjunto válido recuperable. Distribuir solo lo autorizado. | [ADR 4 · Ediciones](adr/0004-ediciones.md) |

**Recorrido:** fuente pública → captura autorizada → conciliación y validación → panel y manifiesto inmutables → versión estática completa → CDN → lectura verificada → cálculo local → texto, tabla y gráficos sincronizados. Archivar antes de promover. Ante fallo no sustituir el panel válido y mostrar antigüedad. Ningún hash sustituye la confianza en el publicador. [Diagramas Mermaid y directorios](04-software-architecture.md) · [publicación y restauración](06-data-engineering.md).

**Experiencia:** una «Partitura de divisas» que une dos trayectorias, una regla temporal y la clasificación. La comparación tiene un idioma, base, par, fechas y edición compartibles. Zoom no es cambio de base. Una matriz explica frente a quién se gana; no se trazan arcos de capital a partir de FX. Diferenciación frente a FX Compass: cocientes bilaterales exactos con referencia común, cobertura simultánea y procedencia temporal visible. [Referentes](02-market-and-competitors.md) · [interacción](08-data-visualization.md) · [diseño y accesibilidad](09-design-system.md).

**Calidad:** contratos y pruebas financieras por propiedades, oráculo independiente, PR sin credenciales, permisos mínimos, artefactos trazables, CSP, navegación accesible, regresiones visuales y simulacros de actualización fallida. Bloquear por cifras, permisos o accesibilidad esencial; ejecutar periódicamente análisis caros de mutación, rendimiento y recuperación. [Controles](10-security-and-quality.md).

**Revisión independiente:** se mantiene la arquitectura, no la promesa de disponibilidad universal. La [revisión crítica](15-risks-and-mitigations.md) motivó la propuesta de publicación en dos pasos, las reglas de compatibilidad y retirada de ediciones y la comparación exacta de empates. Los enlaces son de mejor esfuerzo. En aquel corte no se habían aprobado la operación desatendida ni la redistribución.

## Economía y sostenibilidad

**Estimación:** 0 € al mes de infraestructura incremental en desarrollo y primer lanzamiento, excluido dominio, si encajan las condiciones de archivos estáticos, CI pública y archivo respaldado. Con dos visitas y 1 MB total mensual por persona, 1 000 / 10 000 / 100 000 / 1 000 000 personas representan **1 / 10 / 100 / 1 000 GB al mes**. No hay una tarifa ilimitada garantizada ni un coste de mantenimiento humano nulo.

Candidato del estudio inicial: Workers Static Assets sin invocaciones de script, salida transportable a otro alojamiento. Antes de 100 GB revisar términos; antes de 1 TB confirmar condiciones y presupuesto. No depender de CI efímera para guardar revisiones. Contratar almacenamiento no está incluido en esta propuesta. [Escenarios, tarifas, cuotas y salida](12-infrastructure-and-costs.md).

**Código abierto:** la recomendación de MIT para código y CC BY 4.0 para texto propio se refleja en las [licencias vigentes](../README.md#licencias). Los datos, la marca y los recursos de terceros quedan fuera de esas licencias. La posible oferta comercial cobraría servicios adicionales, no el acceso hoy abierto. [Licencias y alternativas](13-open-source-and-licensing.md).

## Decisiones pendientes al cierre del estudio inicial

1. **Producto:** aceptar MF11 nominal, desde abril de 2005, y un mensaje de estreno centrado en divisas. Mantener «Visualizing global money flows» como visión, no como afirmación de flujos observados. [Visión y ampliaciones](01-product-vision.md).
2. **Método:** ratificar la cesta común, la convención «1 moneda de fila compra X de columna», el tratamiento de ausencias y la distinción entre instantáneas revisadas e información conocida en su momento.
3. **Derechos:** decidir licencia de código, documentación e identidad y resolver alcance de la política del BCE para panel transformado, derivados, conservación, exportación y posible uso comercial. Sin aclaración suficiente, el primer prototipo debe quedarse con datos sintéticos.
4. **Operación:** elegir responsable y destino de archivo, duración de enlaces reproducibles, copia independiente, DNS y límite de gasto antes de cualquier alta. Confirmar condiciones del host en ese momento.
5. **Siguiente autorización:** decidir si se inicia el corte vertical local. No equivale a autorización de publicar, cobrar o vincular ValorGrid. [Alternativas tecnológicas](03-technology-research.md) · [riesgos y mitigaciones](15-risks-and-mitigations.md).

El [MVP y plan de aceptación](14-mvp-and-roadmap.md) propone primero **corte local → explorador accesible → piloto de datos → decisión de lanzamiento**. Después, y solo si se justifican, estadística descriptiva, precios y tipos efectivos, escenarios de inversión y módulos Capital y Liquidity con fuentes propias. La investigación termina antes del desarrollo.
