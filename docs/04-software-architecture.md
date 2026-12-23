# 04 · Arquitectura propuesta: publicar datos, no operar consultas

**Un sitio prerenderizado y un lote independiente del tráfico.** El lote produce ediciones verificadas; el navegador solo necesita archivos de su origen. Todo funciona sin un servicio propio siempre encendido. Los diagramas y el árbol de directorios recogen el diseño del 17/12/2026, no la distribución literal de la versión 1.0.0.

En **Divisas 1.0.0**, las vistas están en `src/routes/[lang=locale]/fx/`; el dominio, los lectores y las traducciones, en `src/lib/`. Los procesos de `scripts/` preparan y publican el [sitio estático](desarrollo-y-publicacion.md#entrega-estática). Las pruebas se reparten entre `tests/` y `e2e/`. La navegación no necesita una API de consultas. En 1.0.1, [GitHub Actions](desarrollo-y-publicacion.md#publicador-de-github-actions) ejecuta el lote de publicación, no interviene en las visitas.

## Cuatro alternativas ante la misma pregunta

Supuesto: información pública de cierre, sin cuentas, once divisas, ventanas, fechas base y selección libres. Evaluación cualitativa, no puntuaciones de rendimiento inventadas. [Capacidad medida](11-performance-and-benchmarks.md) · [costes](12-infrastructure-and-costs.md).

| Modelo | Trabajo y escala | Privacidad, fallo y operación | Veredicto / condición para elegirlo |
|---|---|---|---|
| 1. Todo precalculado | HTML, tablas e imágenes por consulta. Excelente primera pintura y poco JS; 5 561 fechas ya permiten 15 459 580 intervalos no vacíos antes de seleccionar series. | Superficie mínima, reproducible, pero explosión de variantes y regeneración tras revisiones. | Usarlo para guías, ejemplos fijos y alternativa sin JS; no como motor interactivo. |
| 2. Estático + cálculo local | Una cotización por moneda y sesión; distribuir O(nT), derivar al vuelo. Escala con CDN; memoria y CPU dependen del dispositivo. | Sin consultas por usuario al origen financiero, sin datos privados al servidor. Requiere disciplina de ediciones e integridad en cliente. | **Elegido.** Es suficiente para el panel diario medido; no para prometer consultas arbitrarias sobre terabytes. |
| 3. Híbrido con función edge | Corta ventanas, agrega o sirve consultas parametrizadas. Mejor si descargar un subconjunto evita MB incluso tras particionar. | Aparecen cuotas, entradas hostiles, registros, invalidación, pruebas de caché y dependencia de plataforma. | Introducir un único servicio acotado si las consultas dispersas incumplen [presupuestos](11-performance-and-benchmarks.md) tras optimizar. No poner una función delante de todos los archivos. |
| 4. API + base de datos | PostgreSQL para uniones cambiantes, escritura, consultas por derechos o usuarios. Índices y trabajos de mantenimiento. | Copias, recuperación, parches, disponibilidad, control de acceso, coste base y datos personales potenciales. | Justificable si hay estado transaccional o consultas no acotables; no por tener una serie larga ni un millón de lectores. |

Cálculo de intervalos: 5 561 × 5 560 / 2. No habría que generar todos si se limitasen las consultas; eso cambiaría el producto. El prerenderizado y el procesamiento local son complementarios. [ADR 1](adr/0001-distribucion.md).

## Dos planos y un contrato

```mermaid
flowchart LR
  subgraph L[Procesamiento programado]
    O[Organismo público] -->|archivo y metadatos| A[Adaptador de fuente]
    A -->|bytes y huella| R[(Original autorizado)]
    R -->|lectura determinista| N[Normalización y validación]
    N -->|candidato| V{Controles de publicación}
    V -->|no apto| Q[Cuarentena y aviso]
    V -->|apto| E[Edición inmutable]
  end
  subgraph P[Distribución]
    G[Web prerenderizada] --> H[Versión estática completa]
    E -->|manifiesto y fragmentos| H
    H -->|promoción| C[CDN reemplazable]
  end
  subgraph B[Navegador]
    C -->|HTML y módulos| U[Interfaz ES o EN]
    C -->|datos verificados| D[Panel en memoria]
    U -->|selección| S[Estado de consulta]
    S --> F[Motor financiero puro]
    D --> F
    F -->|modelo de lectura| U
  end
```

El navegador nunca consulta directamente a una institución. No depende de CORS ajeno, claves, disponibilidad en cada visita ni de una segunda fuente de verdad. Quien aloja el sitio aún ve IP, ruta y agente de usuario. No afirmar anonimato absoluto.

```mermaid
sequenceDiagram
  participant P as Persona
  participant W as Página estática
  participant C as CDN
  participant M as Motor local
  P->>W: Abrir enlace con base y edición
  W->>W: Validar parámetros y compatibilidad
  alt Vista actual sin identificador fijo
    W->>C: Pedir puntero revalidado
    C-->>W: Edición y anterior
  else Enlace fijado
    W->>C: Revalidar estado de la edición solicitada
    C-->>W: Estado y compatibilidad requerida
  end
  W->>C: Si es admisible, obtener manifiesto por huella y panel
  C-->>W: Bytes de una edición
  alt Datos completos y compatibles
    W->>W: Comprobar huellas y contrato
    W->>M: Preparar series y base
    M-->>W: Valores, amplitud y estado de calidad
    P->>W: Mover cursor
    W->>M: Consultar una fila sin red
    M-->>W: Actualizar la lectura sincronizada
  else Ausencia, corrupción o versión incompatible
    W-->>P: Conservar edición válida o informar sin sustituir la fijada
  end
```

## Límites de módulos

| Módulo | Posee | No debe conocer |
|---|---|---|
| Proveedor (solo lote) | Descarga, formatos, nombres, claves de dimensión, orientación, calendario, licencias y revisiones. | Selección visual y cálculo de fortaleza. |
| Contrato de publicación | Esquema validable, dimensiones, procedencia, compatibilidad, integridad y semántica de ausencias. | Framework o CDN. [Definición única](06-data-engineering.md). |
| Dominio FX | Conversiones, índices, amplitud, retornos y diagnósticos explícitos. Entradas tipadas ya validadas, sin estado global. | Reloj, HTTP, entorno, DOM, idioma, rutas, proveedores, importes de una cartera concreta. [Reglas](07-financial-methodology.md). |
| Carga web | Resolver edición, comprobar bytes, traducir contrato a panel denso y disponer caché efímera. | Metodología de un banco. No recalcular pesos. |
| Consulta | Divisas visibles, par orientado, rango, base, sesión activa, vista y edición. Derivados memoizados sin mutar la entrada. | Persistencia de usuario o conexión con otros repositorios. |
| Representación | Modelo numérico y de calidad común a texto, SVG y tabla. Escalas y descripciones localizadas. | Acceso directo al archivo bruto o recomputar retornos. |

Dependencias unidireccionales: vista → consulta → dominio; carga → contrato; lote → contrato y dominio si comprueba identidades. Solo el punto de composición web conecta carga y consulta. El dominio no importa el contrato de transporte. Mantener una sola implementación productiva de cada fórmula; el oráculo de pruebas debe ser independiente. [ADR 3](adr/0003-herramientas.md).

Los [eventos del explorador](../src/lib/events.ts) describen el par, las tres sesiones y la fuente. La consulta solo ofrece el episodio si las tres referencias aparecen seguidas y en orden. El diálogo reutiliza el gráfico con su propia serie y su propio cursor. Cada instancia de SVG identifica sus degradados y su recorte por separado. Los enlaces anteriores siguen abriendo comparaciones normales; un intervalo no activa un episodio. Para incorporar otro episodio de tres sesiones, añade su ficha al catálogo y sus textos y rótulos en [ambos idiomas](../src/lib/i18n.ts). No hay que modificar el gráfico.

El gráfico y las consultas comparten el editor de fechas (`DatePicker` y `Calendar`) y el catálogo de monedas (`CurrencySelect`), no la selección. Cada consulta valida sus fechas y conserva su propio estado. El conversor y el simulador crean un formulario nuevo en cada apertura. Ambos utilizan la [aritmética decimal común](../src/lib/money.ts); el [cálculo de la venta](../src/lib/investment.ts) no depende de la vista.

### Estado, configuración y fallos

- **Estado durable:** ruta de idioma y fragmento de URL con consulta normalizada. Parsear una sola vez, tipos y listas permitidas, serialización canónica. El historial guarda cambios confirmados; el desplazamiento del cursor es efímero. «Compartir» fija sesión y edición. Al cambiar la edición se prepara un panel nuevo y se intercambia en bloque; descartar respuestas tardías de otra selección. [Contrato visual](08-data-visualization.md).
- **Estado derivado:** panel numérico inmutable por edición, retornos por base/metodología y escalas por ventana. No duplicar resultados en un almacén global ni persistirlos en `localStorage`. Estado local de Svelte por página; sin biblioteca adicional. Tema del sistema y conmutador manual. Sin cuentas ni persistencia obligatoria.
- **Configuración:** catálogo versionado de coberturas, calendarios, derechos y tolerancias en el lote; cesta y algoritmo identificados por versión en dominio. Manifiesto enlaza versiones, no ejecuta expresiones remotas. Idiomas `es` y `en`, fechas ISO internas, formatos `Intl`, textos completos con pluralización. Solo información pública en la compilación web; permisos de promoción en el entorno de publicación.
- **Errores:** distinguir red, formato incompatible, muestra insuficiente, edición expirada, retraso y fallo de integridad. Mantener valores anteriores etiquetados solo cuando corresponden a la consulta, ofrecer reintento explícito o tabla local. Nunca cambiar base, moneda o fecha por una predeterminada tras un error.
- **Observabilidad:** resultado de lote y control de antigüedad en manifiesto; estado legible en la página y aviso al responsable por fallo del lote. Sin SDK de rastreo. [Operación y recuperación](06-data-engineering.md), [controles](10-security-and-quality.md).

## Estructura futura, no creada

```text
MundiFlux/
├── docs/                       Investigación, decisiones y metodología
├── src/
│   ├── routes/[lang]/          Páginas públicas prerenderizadas y guía
│   └── lib/
│       ├── finance/fx/         Magnitudes, cálculo y errores de dominio
│       ├── data/               Contrato de edición y lector del navegador
│       ├── explorer/           Estado, URL y modelos de lectura
│       ├── visual/             Ejes, trazados, controles y tabla
│       └── i18n/               Textos y formatos
├── pipeline/
│   ├── sources/ecb/            Único adaptador de partida
│   ├── validate/               Reglas, diferencias y calidad
│   └── publish/                Edición y composición estática
├── tests/                      Casos sintéticos, integración y recorridos
├── static/                     Recursos propios, no históricos mutables
└── .github/workflows/          Verificación y promoción separadas
```

Un único `package.json` y bloqueo pnpm; no directorio compartido sin dueño. Los archivos generados se ensamblan en la salida del trabajo, nunca se comete la salida compilada. Las herramientas de lote no deben entrar en el grafo del navegador.

| Organización | Ventaja | Coste o riesgo | Cuándo cambiar |
|---|---|---|---|
| Repositorio modular, un paquete | Un comando de verificación, cambios atómicos, importaciones directas, sin publicar nada. | Límites menos duros; asegurar por reglas de importación y grafo. | Inicio recomendado. |
| [pnpm workspaces](https://pnpm.io/workspaces) con `apps/web`, `packages/finance`, `packages/contracts` y lote | Exportaciones explícitas, `workspace:`, dependencias y pruebas por consumidor. | Matriz de configuración, compilación, orden de tipos, versiones y publicación accidental. | Segundo consumidor **real** o necesidad de distribuir el motor por separado. |
| Repositorios de código separados | Gobernanza y versiones independientes. | Desfase de contratos y coordinación de cambios; coste elevado para una persona. | Equipos o ciclos de vida independientes. Un archivo de datos separado no obliga a separar el código. |

**ValorGrid:** primero validar con vectores públicos y entradas sintéticas. Si ambos proyectos necesitan la misma semántica, extraer únicamente funciones y tipos financieros sin dependencias de UI, con API versionada y pruebas de conformidad. Ni importaciones entre árboles locales ni sincronización de historiales de carteras.

## Crecer por módulos verificables

| Módulo | Reutilizar | Tratar aparte |
|---|---|---|
| FX | Ediciones, fechas, selección, escala y accesibilidad. | Monedas y cruces, IPC como niveles de precios, tipos efectivos publicados. |
| Capital | Calendario de publicación, revisiones, procedencia y controles de cobertura. | Distinguir stock / transacción / revaloración, contraparte, residencia, instrumento y signo contable. Una arista solo existe por una observación fuente-destino. |
| Liquidity | Dimensiones temporales, unidades, panel de comparación y tabla. | Balance bruto/neto, definición de agregado, vencimiento y capitalización, conversión de moneda, consolidación y estacionalidad. Evitar sumar reservas y activos que las contienen. |

No crear hoy una ontología de todos los activos, un bus de eventos, GraphQL, microservicios ni repositorio de usuarios. Si cambia el volumen, escalar primero el formato y la partición. Si cambia el problema (estado privado o licencia restringida), aislar esa ruta sin convertir la versión abierta en cliente de un servicio de pago.
