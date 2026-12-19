# 14 · Primer producto y criterios para avanzar

**MVP: una persona puede responder «¿fue el CHF, el EUR o ambos?» y compartir una comparación reproducible.** La aplicación puede ser pequeña sin perder trazabilidad. La publicación y la actualización diaria se comprobaron antes de pasar a `v0.1.0`, la primera versión sin sufijo de beta. La validación del titular basta; las pruebas con otras personas son opcionales, no un requisito para ningún hito.

## Qué entra y qué no

- Entran los once códigos de [MF11](07-financial-methodology.md), serie diaria común del BCE, fortaleza nominal equiponderada con base editable, lectura del cambio bilateral, amplitud, ordenación y matriz de cruces como vista alternativa. Un solo panel y un método versionado.
- Entran dos líneas iniciales, selector de intervalo y paso por sesión, un episodio CHF de enero de 2015, tabla, estado de actualización, explicación y fuentes, enlace fijado, español e inglés, móvil y escritorio, temas y teclado. La matriz puede ofrecer en móvil lectura por fila, nunca ocultar la información.
- Entran verificación de entradas, captura autorizada, promoción completa, restauración y observabilidad mínima. La actualización operativa debe poder automatizarse, aunque la validación inicial pueda ser manual.
- **No** entran tiempo real, alertas, cestas personalizadas, IPC interpolado, predicciones, cuentas, carteras, API pública, base de datos de usuarios, exportación masiva, streaming, reproducción automática, redes o 3D. No se llama «flujo de capital» a un cambio de precio.

## Secuencia propuesta

| Hito | Resultado que se revisa | Criterio verificable para continuar |
|---|---|---|
| 0 · Decidir | Ratificar límites del MVP, identidad, fuente, método y licencias. | Decisiones registradas en [ADR](00-executive-summary.md). Sin autorización de uso de datos, solo fixtures sintéticos; sin conformidad humana no comenzar producto. |
| 1 · Corte vertical local | Un ZIP autorizado o muestra sintética → edición → comparación en tabla sin red externa. | Mismos bytes a entradas fijas. Para el corte medido, 5 561 fechas comunes y los cuatro intervalos de [07](07-financial-methodology.md) reproducidos; para otra edición justificar diferencias. Cambiar numerario no cambia resultados. |
| 2 · Explorador | [Partitura](08-data-visualization.md), rango, regla, orden y cruce en una selección compartida. | Ocultar una línea o ampliar no cambia niveles. Mover el cursor actualiza las tres lecturas. Enlace abierto en otro navegador restaura cifras de la edición y método o explica por qué no puede restaurarlos. Cubrir ausencia, edición antigua y estado de carga. |
| 3 · Comprensión y acceso | ES/EN, claro/oscuro, lector, teclado, móvil y episodio anotado. | Pasar [controles](10-security-and-quality.md) y [presupuestos](11-performance-and-benchmarks.md) en equipo identificado. Comprobar el signo, la fecha base y la amplitud con el episodio del CHF. Corregir cualquier texto que presente un cambio de precio como una transferencia comprobada. |
| 4 · Piloto de operación | Ensayar en aislamiento la actualización y restauración antes de activar el ciclo diario. | Cinco sesiones previstas consecutivas correctamente procesadas, festivo simulado sin fila artificial, caída, truncamiento, corrección retroactiva, doble promoción y restauración ensayados. Alerta comprobada ante omisión del programador. Archivo y gasto aceptados. Probar solapamiento en ambos sentidos y recuperación del sitio completo, no solo de datos. Repetir las medidas con el formato legalmente autorizado. |
| 5 · Decisión de lanzamiento | Paquete estático portable, datos autorizados y atribuidos. | Revisar seguridad, accesibilidad, derechos, condiciones del alojamiento, identidad y copia independiente. **La publicación exige autorización separada.** |
| 6 · FX analítico | Volatilidad, dispersión, correlaciones, reproducción controlada y exportaciones permitidas. | Comparación con oráculo, ventana y n visibles, sin correlación en muestras insuficientes; pausa y tabla equivalentes. Descargar valores completos, no trazado reducido. |
| 7 · Tipos efectivos y precios | NEER/REER oficiales junto al índice común; precios mensuales publicados. | Frecuencia, signo, pesos, revisiones y fuentes visibles. Frente a un corte anterior a publicación, el IPC futuro no aparece. No llamar REER a una simple deflación de cartera. |
| 8 · Inversiones | [Riesgo de divisa al liquidar una inversión](#si-vendo-hoy-cuánto-recibo-en-euros). Escenarios locales sin datos de cartera en servidor. | Composición, compensación y desglose multimoneda comprobados. Solo extraer paquete independiente si otro consumidor verifica los mismos vectores. |
| 9 · Capital, condicional | Una serie de compras y ventas TIC con una contraparte y periodo definidos; TFF solo como posicionamiento. | Verificar archivo de transacciones, discontinuidad de 2023, signo y conciliación de totales. Prohibir flechas basadas en diferencias de saldos. No afirmar cobertura mundial. |
| 10 · Liquidity, condicional | Piloto de una serie de balance o curva oficial, sin «liquidez global» inventada. | Verificar unidades, vencimientos, FX de conversión, consolidación y política de revisiones. Solo agregar con definición defendible y cobertura comparable. |

Los hitos 6–10 no son compromisos de alcance. Priorizar el siguiente según preguntas reales y coste de mantenimiento. Antes de cualquier integración con otro repositorio, presentar una propuesta independiente con versiones, derechos y pruebas, no importar configuraciones ajenas.

## Si vendo hoy, ¿cuánto recibo en euros?

**Simulador del hito 8.** «Invertí en dólares en 2023 y aún mantengo la inversión. ¿Cuánto ganaría o perdería por el cambio si vendiera en euros?» Abre **Inversión en USD** junto a la fecha de los datos o **Simular venta** en las preguntas. Indica el día de compra y los importes inicial y actual en USD, sin separadores de miles. Elige tu **Moneda de referencia** (EUR por defecto) y pulsa **Calcular**. Puedes cambiar entre las once monedas de MF11 sin volver a escribir los importes. En USD no hay efecto cambiario.

Si el día elegido fue de cierre, verás la fecha de la sesión anterior. La venta usa la última referencia disponible de la edición, aunque el gráfico muestre otro intervalo. Ambas referencias se expresan en unidades de la moneda elegida por dólar. No son precios de ejecución.

Comparar el valor actual convertido al tipo de venta con ese mismo valor al tipo de compra. La diferencia aísla el [efecto total de la divisa](07-financial-methodology.md#8-impacto-sobre-inversiones-especificación-independiente), incluida la interacción con el activo. Separarlo del resultado del activo a cambio constante y mostrar el resultado conjunto en la moneda elegida y en porcentaje.

**Ejemplo ilustrativo, no cotizaciones de 2023.** Una compra de 10 000 USD a 0,95 EUR por dólar equivale a 9 500 EUR. Si hoy vale 12 000 USD, serían 11 400 EUR al cambio inicial, pero solo 10 800 EUR a 0,90. El activo aporta 1 900 EUR y el cambio resta 600 EUR. Resultado: **+1 300 EUR (+13,68 %)**. Supuesto sin movimientos intermedios, cobertura, comisiones ni impuestos. Los importes se calculan en el navegador, no se envían al servidor ni se incluyen en enlaces y se borran al cerrar la ventana.

**Cartera 60/40.** Pulsa **Ver ejemplo** en la sección de preguntas para abrir un diálogo y comparar [dos escenarios ilustrativos](07-financial-methodology.md#8-impacto-sobre-inversiones-especificación-independiente) con la misma inversión en dólares. Solo cambia la moneda del efectivo: euros o francos suizos. Las aportaciones del activo y de las divisas se suman en puntos porcentuales; la rentabilidad total se muestra en porcentaje.

## ¿Qué peso tiene cada divisa en el mundo?

**Idea para una fase posterior.** Explorar una gráfica con la participación de cada moneda en un total definido y su evolución. Permitir ver los importes equivalentes en EUR o USD. Si se convierte todo el gráfico de USD a EUR con el mismo tipo de cambio de la fecha, cambian los importes, no las cuotas.

Antes de diseñarla, decidir qué representa el 100 %. Una opción es la composición por moneda de las reservas oficiales de divisas (COFER del FMI). No equivale a todo el dinero en circulación ni al volumen negociado en el mercado cambiario. No usar los pesos iguales de MF11 como estimación del peso económico mundial.

Comprobar cobertura, fechas, revisiones, permisos y tratamiento de las categorías «otras» o sin desglosar. Mostrar fuente y denominador, y distinguir el efecto de la conversión de un cambio en las tenencias. Un aumento del saldo expresado en euros no prueba que se haya comprado más de esa moneda.

## Instrucciones para el primer encargo futuro

Leer primero el [informe](00-executive-summary.md) y el ADR del área. Para un cambio de fórmula, partir de la definición y del caso independiente de 07 y 10; para un proveedor, de permisos y muestra de 05 y contrato de 06. Cambiar la definición en un único lugar, enlazar desde el resto y documentar si exige nueva edición. El prototipo no debe convertirse accidentalmente en publicación ni adoptar un servicio para resolver un problema aún no medido.
