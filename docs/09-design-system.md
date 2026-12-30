# 09 · Patrón de diseño para nuevas secciones de MundiFlux

**Divisas es la referencia visual y de interacción.** Una sección nueva cambia la pregunta financiera, los datos y la representación que necesitan. Conserva la navegación, el orden de lectura, los controles, el catálogo de preguntas y la forma de consultar el detalle.

Antes de crear una pestaña, comprueba si la pregunta necesita un gráfico y un registro propios. Si se puede responder sin abandonar el análisis actual, añade una consulta al catálogo de la sección correspondiente. Por ejemplo, «Futuros de divisas» se abre desde Capital; no necesita otra pestaña.

## Plantilla de una sección

Empieza por [Divisas](../src/routes/%5Blang%3Dlocale%5D/fx/+page.svelte). Para ver una aplicación más sencilla del patrón, compara [Capital](../src/routes/%5Blang%3Dlocale%5D/capital/+page.svelte) y [Liquidez](../src/routes/%5Blang%3Dlocale%5D/liquidity/+page.svelte). Las rutas de componentes de esta guía son relativas a `src/routes/[lang=locale]/`.

| Orden | Qué ve la persona | Qué reutilizar |
|---|---|---|
| 1. Navegación | Marca, sección activa, metodología, idioma y tema. | [Site.svelte](../src/routes/%5Blang%3Dlocale%5D/Site.svelte). No duplicar la cabecera ni el pie en la ruta. |
| 2. Encabezado | Un `h1` que identifica la lectura, fuente o fecha de corte y acceso «Preguntas». | `.wrap`, `.heading`, `.references`, `.asof` y `QuestionsLink.svelte`. |
| 3. Análisis principal | Selección, cifra y unidad, controles, gráfico y regla temporal cuando proceda. | `.board` con `.studio`. El cambio de vista de gráfico a tabla, si lo hay, conserva fecha, filtros y selección. |
| 4. Registro | Filas alineadas con la selección y la fecha del gráfico. | `aside` dentro de `.board`. Señalar la fila activa con forma o borde además del color. |
| 5. Preguntas | «¿Qué quieres explorar?» y las consultas disponibles para esa sección. | `Consultation.svelte` después del tablero, antes de la atribución. No mostrar un catálogo vacío. |
| 6. Procedencia | Fuente enlazada, edición, unidades y límites de interpretación. | `.help` para la atribución; metodología para la fórmula, la cobertura y las excepciones. |

En escritorio, gráfico y registro comparten un plano y un separador fino. El registro ocupa aproximadamente un tercio del ancho. Hasta 1010 px, el tablero ordinario pasa a una columna: primero el gráfico con sus controles y después el registro. No envolver cada zona en una tarjeta independiente. No mover el catálogo por encima de la respuesta principal.

### Qué cambia con los datos

| Sección | Representación principal | Registro asociado |
|---|---|---|
| Divisas | Fortaleza relativa de dos monedas en el tiempo, base 100. | Clasificación y cruces. |
| Capital | Compras netas mensuales del exterior, con signo y unidad. | Desglose por instrumento del mes seleccionado. |
| Liquidez | Rendimientos por vencimiento para una sesión y, opcionalmente, otra de comparación. | Tipos por plazo y variación en puntos básicos cuando se compara. |

El eje horizontal de una curva representa **plazos**, no fechas. Reutilizar el patrón no implica repetir la geometría de Divisas. Nombra los ejes, distingue porcentajes de puntos básicos y explica desde qué perspectiva se calcula cada signo. No conviertas una posición en un flujo ni una observación ausente en cero. Véase [visualización de datos](08-data-visualization.md).

## Añadir una pregunta

1. Incluye un solo [QuestionsLink](../src/routes/%5Blang%3Dlocale%5D/QuestionsLink.svelte) junto a la fecha de corte. Al activarlo, la vista y el foco pasan al título `#questions`. El siguiente tabulador llega al catálogo.
2. Para una consulta independiente, añade una entrada a `questions` en [Consultation.svelte](../src/routes/%5Blang%3Dlocale%5D/Consultation.svelte) desde la página. Define `icon`, `title`, `question`, `context` y `load`. Pasa una función `() => import(...)` para cargar el contenido solo al abrirlo.
3. Usa un título breve como nombre accesible, una pregunta que describa lo que se puede averiguar y una línea de contexto con fuente, periodo o alcance. Ejemplo: **Cartera de la eurozona** → «¿Cuánta inversión de cartera entra y sale de la eurozona?» → «BCE vía Eurostat · Datos mensuales» → «Ver datos».
4. Mantén la selección del tablero al abrir y cerrar. [ReadingDialog](../src/routes/%5Blang%3Dlocale%5D/fx/ReadingDialog.svelte) da nombre al diálogo y coloca el foco en el título o control inicial. Verifica el retorno al activador con el botón de cierre y con Escape. Una carga pendiente o fallida debe comunicarse dentro del diálogo y permitir cerrarlo.

[QuestionCatalog](../src/routes/%5Blang%3Dlocale%5D/QuestionCatalog.svelte) y [QuestionCard](../src/routes/%5Blang%3Dlocale%5D/QuestionCard.svelte) definen la cuadrícula, el icono, la jerarquía y la acción. Reutilízalos directamente cuando una interacción especial lo exija, como en [Eventos destacados](../src/routes/%5Blang%3Dlocale%5D/fx/Questions.svelte). No dupliques las consultas como una fila de botones en el encabezado. La cuadrícula admite hasta cuatro columnas en escritorio, dos entre 641 y 1010 px y una hasta 640 px. Una o dos consultas aprovechan el ancho disponible sin casillas de relleno.

## Controles y lenguaje visual

La fuente de verdad es [site.css](../src/routes/%5Blang%3Dlocale%5D/site.css), en el nivel compartido de las rutas. Consulta `.app` y `.app.dark` para los valores vigentes. No copies una paleta hexadecimal ni fijes colores por sección. Reserva los estilos locales para requisitos del contenido, como los rótulos de vencimientos.

| Necesidad | Regla |
|---|---|
| Tipografía y cifras | Heredar Manrope Variable, escala en `rem` y cifras tabulares. Alinear las magnitudes a la derecha, con signos y unidades inequívocos. |
| Fondo, texto y separadores | `--surface` para el plano, `--raised` para superficies elevadas, `--ink` para datos, `--muted` para contexto, `--hair` para divisiones, `--axis` para ejes y `--tint` para realce. |
| Series y variaciones | Jade y violeta (`--jade`, `--violet`) distinguen series. Añadir etiqueta, trazo o marcador. `--rise` y `--fall` acompañan al signo, no identifican una moneda. Una bajada no es un error. |
| Selección y foco | Estado persistente con `aria-current` o `aria-pressed` según corresponda. Respetar `:focus-visible` y `.picker:focus-within`: contorno violeta de 2 px separado 3 px. No depender de pasar el ratón. |
| Periodos y vistas | Agrupar en `.tools`. Usar `.periods` para ventanas rápidas y `.modes` para gráfico o tabla. Etiquetar cada grupo y mostrar qué opción está activa. |
| Opciones de datos | Seguir [CurrencySelect](../src/routes/%5Blang%3Dlocale%5D/fx/CurrencySelect.svelte): selector nativo, indicador de apertura y nombre localizado. El código identifica la moneda; la bandera es complementaria. Para contrapartes, periodos o listas cortas de fechas usar [ValueSelect](../src/routes/%5Blang%3Dlocale%5D/ValueSelect.svelte), con el mismo [estilo de selección](../src/routes/%5Blang%3Dlocale%5D/picker.css). Una contraparte es un país o agregado, no una moneda. Ofrecer solo opciones presentes en la fuente. |
| Fecha o mes | **Un solo control por fecha.** Si los cortes publicados se reconocen de un vistazo, usa solo la lista de `ValueSelect` (los 12 de Futuros). Si buscar en la lista obliga a recorrer meses o años, usa solo [ObservationSelect](../src/routes/%5Blang%3Dlocale%5D/ObservationSelect.svelte): la fecha visible y el icono abren el mismo calendario. No hay un umbral fijo de observaciones. |
| Calendario | En Cartera se elige un mes de cierre; en el Tesoro y el BCE, una sesión. Admite teclado y entrada directa; valida la selección contra las fechas ISO publicadas y ordenadas. Aplicar confirma; cancelar conserva el valor. Quitar la comparación del Tesoro no cambia la sesión principal. Para intervalos usa [DatePicker](../src/routes/%5Blang%3Dlocale%5D/fx/DatePicker.svelte). Ambos modos comparten [Calendar](../src/routes/%5Blang%3Dlocale%5D/fx/Calendar.svelte). |

## Accesibilidad, idiomas y estados

- Usa [ui()](../src/lib/i18n.ts) y `Intl` para textos, fechas y números en español e inglés. Traduce también nombres accesibles, mensajes de carga, errores y unidades. Mantén la sección al cambiar de idioma y la consulta cuando el enlace la representa. Cada ruta tiene título, descripción, URL canónica y alternativas de idioma propias.
- Conserva una lectura fechada, una tabla o ejemplo estático, la fuente y el acceso al método sin JavaScript. No dejes activadores que no funcionan. Distingue «sin referencia ese día», «periodo incompleto» y un cero observado. No afirmes que hay una edición anterior válida si no se ha comprobado.
- Para explorar series largas usa un control de sesión con flechas, Inicio/Fin y entrada directa cuando proceda. No crees una parada de tabulación por punto. Ofrece alternativa al arrastre y a la animación. Comunica la selección confirmada, no cada fotograma. Respeta `prefers-reduced-motion`.
- Conserva las tablas nativas y sus encabezados. Si falta espacio, elimina primero minigráficos decorativos; después apila cada etiqueta con su importe. [reading-reflow.css](../src/routes/%5Blang%3Dlocale%5D/reading-reflow.css) contiene el patrón de las consultas: contenedor `.reading-reflow`, `.reading-comparison` para comparativas y `data-reading-label` tomado del mismo texto que la cabecera. No recortes cifras, reduzcas la ampliación ni ocultes el desbordamiento para que pase la prueba.
- Objetivo [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/): contraste de texto normal ≥ 4,5:1; texto grande y gráficos esenciales ≥ 3:1. Comprueba foco, colores forzados y lectura sin color. Procura objetivos táctiles de 44 × 44 px. La [auditoría de Divisas 1.0.0](auditoria-divisas-1.0.0.md#calendario-listas-y-accesibilidad) documenta esa versión; no certifica una sección nueva.

### Casos particulares de Divisas que siguen vigentes

- En «Cruces», ofrecer la lectura de una fila frente a todas y acceso a la matriz con cabeceras persistentes y desplazamiento indicado. En una escala de calor, partir de un centro neutro y distinguir «sin dato» mediante una trama. Comprobar el contraste sobre cada fondo, también en la selección y el foco.
- La ayuda contextual debe poder consultarse al enfocar o tocar, fijarse y cerrarse con Escape. Si contiene acciones, usar un panel accesible, no un aviso emergente que desaparece al intentar entrar. La reproducción empieza desactivada, se pausa al ocultarse y permite el avance manual.
- En una comparación compartible, conservar la selección en el enlace con fechas ISO y mostrar fechas localizadas. No multiplicar páginas indexables para cada combinación ni generar capturas personalizadas en el servidor. Usar una imagen pública genérica por página.

## Lista de comprobación antes de incorporar una sección

- [ ] Comparar la nueva pantalla con Divisas al mismo ancho, en ES y EN y en temas claro y oscuro. Confirmar orden, jerarquía, espaciado, foco y cifras tabulares.
- [ ] Comprobar que gráfico, registro y tabla muestran la misma selección. Probar los extremos del histórico, un dato ausente y el importe más largo que pueda aparecer.
- [ ] Recorrer con teclado «Preguntas» → título → consulta → cierre → activador. Comprobar que no cambian la fecha, los filtros ni la vista anterior.
- [ ] Probar 320 px CSS, orientación horizontal, texto al 200 % y reflujo al 400 % (1280 px de partida equivalen a 320 px CSS). Revisar también el interior de cada diálogo: sin solapamientos, cifras truncadas ni controles inaccesibles.
- [ ] Desactivar JavaScript y verificar contenido, fecha, fuente y método. Revisar los estados de carga, error y ausencia de datos con JavaScript activo.
- [ ] Cubrir el nuevo comportamiento siguiendo [las pruebas de catálogo](../e2e/catalog.spec.ts) y [las de reflujo](../e2e/reading-reflow.spec.ts). Ejecutar `pnpm test`, `pnpm check`, `pnpm build` y `pnpm exec playwright test --project=chromium` según la [guía de desarrollo](desarrollo-y-publicacion.md).
