# 03 · Qué tecnología merece entrar

**Propuesta inicial del 17/12/2026:** TypeScript estricto, SvelteKit prerenderizado con Vite, módulos de D3 para geometría y escalas, SVG y tabla HTML. Lote Node con la misma matemática pura. Se estudió JSON comprimido; para la [distribución de Divisas](05-data-sources.md#descargas-de-divisas-en-la-versión-100) se eligieron los originales del BCE. No instalar una base de datos, otro lenguaje de producción ni un motor 3D para demostrar que existen. [Decisión](adr/0003-herramientas.md) · [arquitectura](04-software-architecture.md).

## Cómo se comparó

Consulta **17-12-2026 UTC**. Mismo escenario: una persona mantiene dos idiomas, un cursor sincroniza tres representaciones, se muestran normalmente dos o tres líneas de 5 561 sesiones y hay que conservar una vía por teclado. Primero descartar incompatibilidades de licencia, privacidad y publicación estática. Después minimizar el coste total de corrección y el código descargado; una optimización solo gana si cambia una medida del [recorrido objetivo](11-performance-and-benchmarks.md).

**Datos observados:** peticiones GET a `https://registry.npmjs.org/<paquete>/latest` sin instalar ni ejecutar paquetes. Enlaces a la versión resuelta para repetir la inspección. **D/P** = número de claves en `dependencies` / `peerDependencies`, incluidas pares opcionales declaradas. No es recuento transitivo, auditoría de seguridad ni coste del cliente. Las licencias son las declaradas, no sustituyen leer LICENSE y NOTICE. No fijar producción automáticamente a estas versiones. Las evaluaciones son juicio técnico, no benchmarks entre librerías.

**Criterios comunes:** coste de CPU por interacción y trabajo evitable; memoria, descarga, escala y móvil; compatibilidad y alternativa DOM; mantenibilidad, comunidad y seguridad de dependencias; licencia, coste operativo y capacidad de comprobar lo que produzca un agente. En herramientas de compilación se evalúa el entorno del mantenedor, no accesibilidad del binario. Sin aplicación ni bloqueo de dependencias no hay base para prometer kB finales, lista transitiva cerrada ni ausencia de vulnerabilidades.

### Comparación con la misma tarea

El coste relativo es una **hipótesis previa a compilar**, no un dato de descarga. Se comparan combinaciones viables, no el peso de herramientas de desarrollo contra el de un trazador. Todas se pueden servir como estáticos y todas necesitan validación de dependencias, teclado y tabla. Una comunidad grande ayuda a encontrar ejemplos, no garantiza que estén vigentes.

| Combinación | Inicio, memoria y escala interactiva | Móvil, navegadores y acceso | Madurez, superficie de riesgo y trabajo con agentes |
|---|---|---|---|
| Vite + TS nativo + SVG | Menor infraestructura en cliente; buen control de asignaciones. Coste de sincronización manual al crecer vistas. | DOM estándar; foco, navegación y reactividad propios. | Plataforma estable y pocas dependencias; más código específico para revisar y mantener. |
| SvelteKit estático + D3 modular | Una hidratación coordinada y pocas rutas SVG; el límite está en la densidad de puntos. | HTML primero; tabla y botones nativos. No requiere aceleración. | Convenciones de rutas y tipos compartidos. Riesgo de ejemplos obsoletos entre versiones de Kit/Svelte; fijar documentación de la versión. |
| Astro + isla de exploración | Muy poco JS fuera del explorador. Dentro de él sigue siendo necesaria la biblioteca interactiva. | Buen contenido sin JS; confirmar que interacción y foco sobreviven a la hidratación. | Adecuado para un sitio editorial; dos modelos de componentes y sus actualizaciones si se combina con Svelte. |
| React + generador estático + Recharts | Calcular fuera del render y evitar reconciliar puntos individuales. Coste del generador y del DOM. | SVG, amplio soporte; accesibilidad del recorrido depende de composición propia. | Ecosistema extenso, pares y versiones a conciliar; buenos ejemplos pero patrones heterogéneos. |
| Vue + generador estático + ECharts | Módulos de gráfico más amplios; Canvas permite muchas marcas a cambio de superficies y redibujos. | Ensayar memoria por densidad de píxel, gestos, ARIA y representación no gráfica. | Componentes y gráficos consolidados; dos ciclos de actualización y necesidad de auditar adaptadores. |
| Solid + uPlot + tabla | Actualización fina y lienzo especializado, buena hipótesis para series densas; más trabajo para la matriz. | Controles y acceso sin puntero a construir fuera del lienzo. | Menos ejemplos específicos de integración; verificar manualmente adaptación, liberación de recursos y compatibilidad de versiones. |

**Desempate:** para dos curvas, una tabla y una URL, el coste de aplicaciones con varias islas o motores de gráficos no resuelve un problema medido. Si el prototipo falla por accesibilidad o coste de interacción, comparar la misma página con el candidato que resuelva esa causa. Sin comparación instrumentada, no afirmar que Svelte sea más rápido que React o Vue.

## Interfaz y construcción

| Paquete y versión | Licencia · D/P | Evaluación para MundiFlux |
|---|---|---|
| [typescript](https://registry.npmjs.org/typescript/7.1.2) 7.1.2 | Apache-2.0 · 21/0 | Tipos estáticos, sin validar bytes en ejecución. Coste de compilación; ayuda a agentes con unidades y contratos explícitos. **Sí**, modo estricto y comprobación separada. |
| [vite](https://registry.npmjs.org/vite/8.4.4) 8.4.4 | MIT · 5/12 | Desarrollo y compilación de módulos, división de carga. No es framework ni comprobador de tipos. **Sí** a través de Kit, sin otra cadena paralela. |
| [svelte](https://registry.npmjs.org/svelte/5.61.1) 5.61.1 | MIT · 15/0 | Compila componentes y permite actualizar texto y SVG directamente. Buen ajuste a estado local. La mezcla de ejemplos de generaciones distintas requiere fijar convenciones. **Sí**. |
| [@sveltejs/kit](https://registry.npmjs.org/@sveltejs%2Fkit/3.5.3) 3.5.3 | MIT · 9/5 | Rutas, prerenderizado e hidratación en una sola herramienta. Más convención que Vite solo; evitar dependencias de servidor en el explorador. **Sí**. |
| [@sveltejs/adapter-static](https://registry.npmjs.org/@sveltejs%2Fadapter-static/4.0.1) 4.0.1 | MIT · 0/1 | Genera archivos; comprobar todas las rutas ES/EN en compilación. **Sí**, sin rescate SPA universal que enmascare un 404. |
| [astro](https://registry.npmjs.org/astro/7.5.2) 7.5.2 | MIT · 52/1 | Muy buen HTML editorial y carga por islas. Con un explorador coordinado dominante acabaría siendo una gran isla más otro sistema de componentes. Reconsiderar si domina el contenido. |
| [react](https://registry.npmjs.org/react/19.3.1) 19.3.1 | MIT · 0/0 | Ecosistema amplio, JSX y abundantes ejemplos; no aporta SSG por sí mismo. Cuidar perfiles de actualizaciones y APIs desactualizadas sugeridas por agentes. Alternativa si el equipo ya lo domina. |
| [react-dom](https://registry.npmjs.org/react-dom/19.3.1) 19.3.1 | MIT · 1/1 | Renderiza e hidrata React en navegador. Contar junto al núcleo y al enrutamiento, no evaluar solo react. |
| [solid-js](https://registry.npmjs.org/solid-js/2.0.5) 2.0.5 | MIT · 3/0 | Reactividad fina atractiva para cursores. Menor oferta específica de integraciones y más necesidad de validar ejemplos frente a la versión elegida. Sin evidencia local de ventaja determinante. |
| [vue](https://registry.npmjs.org/vue/3.5.47) 3.5.47 | MIT · 5/1 | Plantillas, reactividad y comunidad consolidadas. Muy viable con generador estático; otra convención y posible capa adicional sin ventaja medida. |

**JavaScript nativo + módulos web** sería la opción de menor dependencia para una visualización incrustada. En este caso obliga a mantener rutas estáticas bilingües, restauración de selección y sincronización del DOM a mano. Mantener APIs web nativas para URL, fechas, accesibilidad y cancelación sin convertir la aplicación en un framework propio. TypeScript es compatible con las distintas opciones, no una alternativa a React. [TS estricto](https://www.typescriptlang.org/tsconfig/strict.html), [Vite](https://vite.dev/guide/features.html), [salida de Kit](https://svelte.dev/docs/kit/adapter-static), [islas de Astro](https://docs.astro.build/en/concepts/islands/).

## Gráficos analíticos

| Paquete y versión | Licencia · D/P | Evaluación para MundiFlux |
|---|---|---|
| [d3](https://registry.npmjs.org/d3/7.9.2) 7.9.2 | ISC · 30/0 | Caja de herramientas madura. No importar el agregado por defecto ni dejar que D3 y el framework posean los mismos nodos. |
| [d3-scale](https://registry.npmjs.org/d3-scale/4.0.3) 4.0.3 | ISC · 5/0 | Dominios, ejes y escalas compartidas. **Sí**; una función por vista, con dominio y saturación visibles. |
| [d3-shape](https://registry.npmjs.org/d3-shape/3.2.1) 3.2.1 | ISC · 1/0 | Genera rutas SVG o contexto Canvas. **Sí** para líneas, cortes explícitos y sin alisado que invente máximos. |
| [d3-array](https://registry.npmjs.org/d3-array/3.2.5) 3.2.5 | ISC · 1/0 | Extremos, búsqueda y agrupación. Solo si es necesario y declarado directamente si se importa; no duplicar la matemática financiera. |
| [echarts](https://registry.npmjs.org/echarts/6.1.0) 6.1.0 | Apache-2.0 · 2/0 | Canvas o SVG, zoom, enlaces y mapas de calor listos. Buen plan B modular si crecen las vistas estándar. Configuración y eventos imperativos; ARIA no reemplaza tabla. |
| [@observablehq/plot](https://registry.npmjs.org/@observablehq%2Fplot/0.6.19) 0.6.19 | ISC · 3/0 | Muy expresivo para explorar datos con marcas SVG y transformaciones declarativas. Menos directo para cursor, matriz y narración a medida. Útil para análisis de diseño. |
| [vega](https://registry.npmjs.org/vega/6.4.3) 6.4.3 | BSD-3-Clause · 27/0 | Motor de gramática con señales y flujos de datos. Reproducible para informes; añade intérprete y modelo de estado. No aceptar especificaciones externas sin validar. |
| [vega-lite](https://registry.npmjs.org/vega-lite/6.5.0) 6.5.0 | BSD-3-Clause · 6/1 | Sintaxis breve compilada a Vega para comparaciones y selecciones. Contabilizar también el motor; integrar interacciones especiales cuesta más. |
| [highcharts](https://registry.npmjs.org/highcharts/13.1.1) 13.1.1 | [propia](https://www.highcharts.com/license) · 0/2 | Excelentes componentes y soporte de accesibilidad; licencia propia. No asumir gratuidad por publicar el código. Descartar como requisito de un fork libre. |
| [lightweight-charts](https://registry.npmjs.org/lightweight-charts/5.4.0) 5.4.0 | Apache-2.0 · 1/0 | Canvas ágil para precios y tiempo, buenos cursores. Atribución obligatoria y poca cobertura de matrices o relatos; considerar en una vista especializada. |
| [plotly.js](https://registry.npmjs.org/plotly.js/4.3.1) 4.3.1 | MIT · 42/0 | Cobertura científica, interacción y 3D. Superficie amplia de distribución y mantenimiento, posibles módulos parciales. Mejor para análisis ad hoc. |
| [uplot](https://registry.npmjs.org/uplot/1.6.32) 1.6.32 | MIT · 0/0 | Series temporales Canvas muy focalizadas, poco acoplamiento. Candidato si el trazado domina el perfil; requiere construir accesibilidad, gestos y otras vistas por separado. |
| [@antv/g2](https://registry.npmjs.org/@antv%2Fg2/5.4.9) 5.4.9 | MIT · 12/0 | Gramática de marcas e interacción y variedad de gráficos. Otra abstracción para controlar en detalle foco, transición, estados y exportación. Alternativa a Vega. |
| [recharts](https://registry.npmjs.org/recharts/3.11.3) 3.11.3 | MIT · 10/4 | Declarativo SVG e integrado en React. Útil en ese stack, no justifica introducir React; evitar miles de elementos por punto. |

[Qué ofrece D3](https://d3js.org/what-is-d3) · [ECharts: SVG y Canvas](https://echarts.apache.org/handbook/en/best-practices/canvas-vs-svg/) · [Vega-Lite](https://vega.github.io/vega-lite/) · [Plotly.js](https://plotly.com/javascript/) · [contrato de Highsoft](https://www.highcharts.com/license) · [requisitos de TradingView](https://tradingview.github.io/lightweight-charts/docs). Para esta última revisar el NOTICE y el enlace exigido; no confundir con otros productos de TradingView. La página de introducción de Plot respondió 429; se tomó como referencia su paquete original, no una prueba funcional.

## Geografía y aceleración

| Paquete y versión | Licencia · D/P | Evaluación para MundiFlux |
|---|---|---|
| [topojson-client](https://registry.npmjs.org/topojson-client/3.1.0) 3.1.0 | ISC · 1/0 | Geometría compartida compacta para coropletas simplificadas con SVG. Primera opción si una métrica futura tiene geografía legítima; licenciar fronteras aparte. |
| [maplibre-gl](https://registry.npmjs.org/maplibre-gl/6.22.0) 6.22.0 | BSD-3-Clause · 19/0 | Mapas vectoriales WebGL con zoom y estilo. Más GPU, memoria y descargas de teselas; coste y privacidad dependen también de la fuente cartográfica. |
| [deck.gl](https://registry.npmjs.org/deck.gl/9.4.2) 9.4.2 | MIT · 17/4 | Capas GPU para muchos arcos o puntos y selección espacial. Diferir a datos bilaterales densos; carga bajo demanda y vista tabular equivalente. |
| [three](https://registry.npmjs.org/three/0.187.0) 0.187.0 | MIT · 0/0 | Escena 3D flexible; controlar geometría, texturas, cámara, energía y pérdida de contexto. No resuelve proyecciones ni semántica financiera. |
| [@react-three/fiber](https://registry.npmjs.org/@react-three%2Ffiber/9.8.2) 9.8.2 | MIT · 10/8 | Integración declarativa de Three con React; requiere ambos. No introducir un segundo framework para un globo. |
| [globe.gl](https://registry.npmjs.org/globe.gl/2.46.2) 2.46.2 | MIT · 6/0 | Rápido para prototipar arcos en un globo, apoyado en Three. Oclusión, perspectiva y coste gráfico no desaparecen. |
| [cesium](https://registry.npmjs.org/cesium/1.148.1) 1.148.1 | Apache-2.0 · 5/0 | Globo geoespacial, terreno y tiempo de alta capacidad. Demasiada especialización para FX; motor libre no implica que datos o servicios ion lo sean. |

| Técnica | CPU, memoria y alcance | Compatibilidad, accesibilidad y operación |
|---|---|---|
| SVG | Vectorial, inspeccionable y exportable; coste del DOM y trayectos. | Amplia cobertura, integrar etiquetas y resumen. No crear puntos enfocables por millares. |
| Canvas 2D | Dibujo inmediato; exige redibujar e implementar selección. 960 × 360 RGBA a doble densidad ≈5,53 MB por superficie sin copias. | Amplia cobertura; dibujo no ofrece semántica HTML. Tabla y controles nativos. |
| WebGL | Miles de primitivas en GPU, costes de preparación, memoria de vídeo y contexto. | Detectar soporte real; batería, controladores y recuperación. Mantener alternativa 2D. |
| [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) | Cómputo y renderizado programables, alto coste inicial de programación y pruebas. | No asumir disponibilidad universal en dispositivos objetivo. No condicionar acceso a una GPU. |

[Three](https://threejs.org/docs/) · [MapLibre](https://maplibre.org/maplibre-gl-js/docs/) · [CesiumJS](https://cesium.com/platform/cesiumjs/). Ninguna API gráfica hace accesible por sí sola una comparación. La cuestión previa es si existe la relación que se dibuja: [criterios por vista](08-data-visualization.md).

## Datos y cálculo

| Paquete y versión | Licencia · D/P | Evaluación para MundiFlux |
|---|---|---|
| [apache-arrow](https://registry.npmjs.org/apache-arrow/21.2.0) 21.2.0 | Apache-2.0 · 4/0 | Intercambio columnar tipado. Evaluar cuando perfil y múltiples columnas justifiquen decodificador y conversión de tipos. |
| [@duckdb/duckdb-wasm](https://registry.npmjs.org/@duckdb%2Fduckdb-wasm/1.33.1-dev57.0) 1.33.1-dev57.0 | MIT · 2/0 | SQL local y consultas sobre archivos; descarga, instanciación y memoria adicionales. No adoptar una etiqueta de desarrollo por aparecer como latest. |
| [@sqlite.org/sqlite-wasm](https://registry.npmjs.org/@sqlite.org%2Fsqlite-wasm/3.55.0-build1) 3.55.0-build1 | Apache-2.0 · 0/0 | SQL local persistente posible; empaquetado y VFS importan, revisar el artefacto concreto además del núcleo SQLite. |
| [decimal.js](https://registry.npmjs.org/decimal.js/10.6.0) 10.6.0 | MIT · 0/0 | Precisión configurable para importes y redondeos contractuales. Más CPU y asignaciones. No necesario para índices exploratorios en Float64. |

| Tecnología | Rendimiento, memoria, escala y operación | Decisión |
|---|---|---|
| JSON por panel | Lectura nativa, tipos básicos, compacto sin repetir claves. Analizar bloquea y puede duplicar memoria. | **Distribución inicial**, contrato explícito, cotizaciones como cadenas decimales comprobadas, gzip o Brotli por HTTP. |
| CSV | Universal y auditable; texto, separadores, BOM, comillas, decimales y ausencias ambiguos. | Ingestión y exportación autorizada; analizador mantenido y protección de hojas de cálculo. |
| NDJSON | Procesamiento fila a fila, primera fila rápida; repite campos, validación del final necesaria. | Lotes grandes secuenciales, no servir parcialmente un panel como válido. |
| [Arrow](https://arrow.apache.org/docs/format/Columnar.html) / [Parquet](https://parquet.apache.org/docs/overview/) | Arrow prioriza memoria tipada e intercambio; Parquet, archivo comprimido, columnas y grupos de filas. Requieren lector, rangos y metadatos para acceso selectivo eficiente. | Valorar Parquet en archivo analítico y Arrow entre procesos, no como prerrequisitos del gráfico. |
| DuckDB nativo / [Wasm](https://duckdb.org/docs/2.0/clients/wasm/overview.html) | OLAP local, proyecciones y uniones sin servicio. En navegador pagar por motor, trabajador, permisos CSP y memoria. | Primero DuckDB de lote si crecen uniones; versión web solo si SQL interactivo reduce coste neto. Verificar HTTP Range real del host. |
| [SQLite](https://www.sqlite.org/whentouse.html) / [Wasm](https://sqlite.org/wasm/doc/trunk/persistence.md) | Fichero transaccional sencillo de operar en un proceso; en web importan VFS, trabajadores y restricciones privadas. | Posible catálogo local de revisiones, no servidor de escritura multiusuario ni requisito móvil. |
| IndexedDB / OPFS | Objetos indexados frente a archivos privados del origen. [Cuotas y desalojo](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) variables. | Solo si se demuestra uso sin conexión. Borrables; no son archivo histórico ni garantía de recuperación. |
| [PostgreSQL](https://www.postgresql.org/docs/current/) / D1 | SQL compartido con transacciones; PostgreSQL ofrece control y ecosistema, D1 reduce operación pero acopla cuotas y acceso al proveedor. | Solo con consultas o escrituras que requieran servicio. R2 es almacenamiento de objetos, no SQL. [Comparativa económica](12-infrastructure-and-costs.md). |
| TypeScript y Float64 | Compartir cálculo con navegador, vectores contiguos y pruebas. Error binario acotable, no redondeo monetario exacto. | **Núcleo de producción.** Decimales de origen intactos en captura, tratamiento de importes aparte. |
| Python, [NumPy](https://numpy.org/doc/stable/reference/generated/numpy.corrcoef.html) y [Polars](https://docs.pola.rs/user-guide/lazy/using/) | Ecosistema científico maduro. NumPy para vectores y referencia; Polars para planes diferidos y columnas. Coste de segundo entorno. | Python estándar como oráculo independiente. Añadir librerías solo si una carga lo exige, no un backend Python. |
| Rust / [WebAssembly](https://developer.mozilla.org/en-US/docs/WebAssembly) | Buen control de memoria y cómputo intensivo. Compilación, interoperabilidad, copias y otra competencia de mantenimiento. | Perfilar antes. No compilar un segundo motor para una tarea de pocos ms. |
| [Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) | Sacan tareas largas del hilo principal, no aceleran necesariamente; mensajes y copias tienen coste. | Transferir buffers y descartar resultados obsoletos para cargas grandes. Para MF11 medir primero sin trabajador. |

### Verificación de las decisiones tecnológicas

1. Antes de aceptar cada dependencia revisar autoría, licencia, cambios incompatibles, actividad de mantenimiento y avisos. En el prototipo medir compilación por ruta, bytes comprimidos, grafo transitivo y memoria. En el registro, por ejemplo, `dist.unpackedSize` de uPlot fue 545 468 B, ECharts 60 297 703 B y DuckDB-Wasm 149 377 663 B: **ninguna** cifra es la descarga resultante.
2. Comparar la misma tarea con datos, eje, tabla y teclado idénticos; tratar la falta de una ruta accesible como veto y no compensarla con mayor velocidad. Para agentes, favorecer tipos y ejemplos verificables, no la cantidad de código sugerido. No hay evidencia de una productividad de IA cuantificada entre frameworks.
3. No combinar D3, ECharts y una tercera biblioteca «por seguridad». Si el prototipo no cumple, sustituir primero el trazador y conservar el modelo de lectura y la prueba. [Cómo impedir regresiones](10-security-and-quality.md).
