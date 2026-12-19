# 08 · Una sola comparación, tres lecturas

La pieza central se llamaría **Partitura de divisas**. Un eje horizontal recorre el tiempo; una línea de referencia en 100, dos trazos identificados y una regla vertical móvil conectan la historia con la clasificación y el cruce. La posición horizontal siempre significa fecha, nunca cantidad transferida. [Dirección visual](09-design-system.md) · [justificación comparativa](02-market-and-competitors.md).

## Leer primero, explorar después

Ejemplo retrospectivo: **«El CHF ganó un 32,26 % frente al EUR. Ambos subieron frente a la cesta»**. Del 02-01-2014 al 02-01-2024. Línea CHF 134,48; EUR 101,68; fuerza del CHF superior a 10 de 10 comparables. `134,4814 / 101,6778 − 1 ≈ 32,26 %`. [Cálculo y corte](07-financial-methodology.md). Los índices no son precios. No expresar la diferencia entre ambos como retorno del par.

1. La pregunta ocupa el encabezado. Debajo, «1 CHF compra … EUR», intervalo real, **cesta MF11**, fuente y fecha del dato. Acceso a «¿Cómo se calcula?» sin abandonar la selección.
2. Dos líneas parten de la misma base y terminan en etiquetas directas. Un registro lateral ordena las once por cambio acumulado de base a cursor; al enfocar una fila aparece su trayectoria, sin alterar el universo. Un tercer trazo es opcional; más series pasan a tabla o pequeños múltiples con escalas comunes.
3. Una regla vertical atraviesa los trazos. El lector la mueve por sesiones y la frase, clasificación y contador se actualizan a la misma fecha. Una franja inferior muestra contexto completo y eventos con fuente. Cambiar zoom no recalcula la base ni convierte el borde izquierdo en un nuevo 100.
4. «Cruces» revela una matriz en lugar del registro, no un segundo panel autónomo; seleccionar una celda reconstruye la pregunta con el orden correcto. «Tabla» sustituye la visualización y conserva todas las elecciones. «Restablecer» recupera la vista inicial identificada.

**Evitar una pista falsa:** las posiciones de la clasificación no deben desplazarse bajo el dedo o el foco. Durante arrastre o reproducción mantener orden de filas, actualizar valor y ordinal, reordenar al confirmar manteniendo el foco en el mismo código. La reproducción avanza por observaciones, indica fechas saltadas, tiene pausa y paso manual. Sin interpolación de cifras ni simulación de precios intradía.

**Reproducir** empieza en la fecha confirmada o, si ya estás al final, en la primera sesión del intervalo. El mismo botón indica la velocidad actual. Cada pulsación duplica la velocidad: **1× → 2× → 4× → 8× → 16× → 1×**. A 16× se recorren hasta dieciséis sesiones por segundo sin omitir ninguna. La regla indica los días sin observaciones.

El gráfico mantiene fija la fecha inicial y amplía el eje temporal a medida que avanza la reproducción. Deja por delante un margen del 10 % de los pasos recorridos, redondeado hacia arriba y con un mínimo de dos sesiones, sin superar la fecha final elegida. Las líneas, el sombreado y la escala vertical solo usan las sesiones ya recorridas. El deslizador sigue cubriendo todo el intervalo y la base del índice no cambia.

Puedes cambiar entre gráfico y tabla. **Pausar**, junto a la velocidad, detiene el trazado y confirma la fecha. Al pasar el puntero por una sesión ya dibujada, puedes consultarla sin mover los ejes ni modificar el enlace. Hasta la pausa o el final, el enlace y el orden de las filas conservan la selección anterior. Si ocultas la pestaña, la reproducción se detiene sin modificar el enlace. Pulsa **Reproducir** para continuar a 1×.

## Valor informativo por técnica

| Vista | Qué representa con rigor | Trampa y remedio | Momento / técnica |
|---|---|---|---|
| Histórico normalizado | Fuerza nominal de dos o tres monedas desde fecha definida. | Fechas base invisibles, dobles ejes o curvas suavizadas. Baseline visible, segmentos lineales y huecos. | Identidad inicial; caminos SVG, escalas D3 y etiquetas HTML. |
| Clasificación y amplitud | Magnitud y número de cruces positivos, con fecha sincronizada. | Confundir puesto y distancia; indicar valor y empates. | Inicial; tabla DOM con barras alineadas a cero. |
| Mapa de calor n × n | Fila i compra columna j; cambio entre base y cursor. 11 divisas implican 55 relaciones no redundantes y 110 sentidos. | Diagonal neutra, no faltante. Relleno simétrico sobre retorno logarítmico, texto con porcentaje simple: las celdas opuestas no son porcentajes negados. | Inicial si supera prueba de lectura; HTML, teclado y modo lista por fila en móvil. |
| Histórico de un cruce | Cuántas unidades se compran por una; inversión explícita. | No superponer nivel de precio y base 100 en un eje. | Inicial como lectura exacta del par; serie de precio en modo aparte después. |
| Eventos y reproducción | Corte por sesión, ventana antes/después y fuentes. | Una secuencia no demuestra causa; sin reproducción automática ni eventos sin referencia. | Episodio del franco suizo, avance manual y reproducción por sesiones. |
| Correlación móvil | Pearson de retornos de fuerza, no niveles; misma ventana para todos. | Centro compartido, falta de datos, coincidencia mecánica. Dominio fijo −1 a +1, indicar n y fechas. | Segunda etapa; matriz HTML o Canvas más tabla. |
| Dispersión | Eje X volatilidad, Y rendimiento del mismo horizonte, o nube de retornos sincrónicos. | No mezclar horizontes, declarar anualización y atípicos. | Segunda etapa; SVG, ejes y etiquetas, sin áreas decorativas. |
| Comparación de indicadores | Varias bandas con tiempo alineado y unidades por banda. | No presentar dato mensual como diario. Seleccionar último dato disponible al corte con su propia fecha, no inventar observaciones. | Al integrar IPC o tipos efectivos. |
| Red monetaria | Cercanía definida, por ejemplo distancia `√(2(1−ρ))` con muestra común, sin flechas. | El umbral puede fabricar grupos y las distancias de una simulación de fuerzas no son una escala. Mostrar matriz alternativa y estabilidad. | Solo exploratoria, después de validar métrica; D3. |
| Circular o chord | Magnitudes positivas de flujos brutos dirigidos entre contrapartes, mismo periodo y unidad, categorías mutuamente excluyentes. | Difícil comparar arcos; no convertir flujos netos negativos en flujos brutos inversos. No usar con retornos FX. | Capital, si se consiguen datos bilaterales. Priorizar barras o matriz; D3 para pocos nodos. |
| Mapa mundial | Exposición por economía, absoluta o relativa al PIB del mismo periodo. | Tamaño territorial y ambigüedad de moneda común. No pintar países como si fueran emisores únicos del EUR. | TopoJSON simplificado y SVG; MapLibre solo para zoom geográfico útil. |
| Globo y rutas | Origen y destino medidos, no trayectoria física del dinero. | Oculta medio mundo; perspectiva, mareo y consumo. No usar partículas por apreciación. | Experimental; deck.gl o Three solo si ayuda a una tarea espacial y existe tabla 2D equivalente. |

En matrices de variación, fijar la leyenda por consulta antes de iniciar reproducción; por ejemplo, límite simétrico por el máximo absoluto de la ventana visible, indicarlo y no reajustarlo en cada cuadro. Para comparar dos ventanas, mantener el mismo límite o declarar que cambió. Indicar valor con signo aun en los extremos saturados. Para ordenar, usar el valor sin redondear. Al reducir puntos conservar mínimos, máximos y discontinuidades; el cursor consulta siempre la serie plena.

## Contrato propuesto de enlace

Ruta pública por idioma. Ejemplo **ilustrativo**, con marcador de huella que se sustituye por los 64 dígitos reales, no un enlace operativo:

```text
/es/fx/#v=1&set=MF11&method=1.0&view=strength&pair=CHF-EUR&base=2014-01-02&from=2014-01-02&to=2024-01-02&at=2024-01-02&edition=<sha256>
```

- El par es ordenado; en este ejemplo se ven sus dos líneas. Si hay una tercera, añadir su código validado. Idioma, tema y anchura no cambian la aritmética. `base` puede quedar fuera del zoom y entonces permanece rotulada; `at` debe estar dentro de la ventana y no preceder a la base para la lectura acumulada del MVP.
- Sin edición, abrir vista actual y mostrar cuándo se actualizó. «Copiar comparación» resuelve fechas, versión y edición; su fragmento no se envía en la petición HTTP ordinaria. No incluir datos privados, posiciones, textos libres ni secretos. Navegación atrás restaura decisiones, no cada píxel de arrastre.
- El enlace es de mejor esfuerzo: verificar estado aunque el objeto esté en caché, y compatibilidad del método, no solo del esquema. Distinguir edición retirada, expirada, incompatible o inaccesible. Si la edición ya no está servida, mostrar su identificador, opción de reconstrucción si existe archivo y botón **explícito** «Abrir con datos actuales» que genera otra URL. No fingir permanencia ni sustituir automáticamente los valores. [Retención](06-data-engineering.md).
- Si se autoriza exportar, incluir en SVG/PNG título, fechas de observación y base, unidades, leyenda, fuente, estado provisional y edición; en CSV los datos subyacentes sin simplificación visual, formato decimal independiente de idioma y metadatos vinculados. No activar descarga por el mero hecho de poder verla en pantalla.
