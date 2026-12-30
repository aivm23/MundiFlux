# 14 · Primer producto y criterios para avanzar

**Divisas 1.0.0** incluye la comparación de once divisas, el análisis y la reproducción, los índices del BIS, el ejemplo EUR/SEK, el simulador y la cartera educativa (hitos 1–8). También incluye tres episodios, reservas oficiales y un conversor de importes. [Uso del explorador](desarrollo-y-publicacion.md#probar-el-explorador) · [Pruebas y límites](auditoria-divisas-1.0.0.md).

## Alcance del MVP inicial

- Entran los once códigos de [MF11](07-financial-methodology.md), serie diaria común del BCE, fortaleza nominal equiponderada con base editable, lectura del cambio bilateral, amplitud, ordenación y matriz de cruces como vista alternativa. Un solo panel y un método versionado.
- Entran dos líneas iniciales, selector de intervalo y paso por sesión, un episodio CHF de enero de 2015, tabla, estado de actualización, explicación y fuentes, enlace fijado, español e inglés, móvil y escritorio, temas y teclado. La matriz puede ofrecer en móvil lectura por fila, nunca ocultar la información.
- Entran verificación de entradas, captura autorizada, promoción completa, restauración y observabilidad mínima. La actualización operativa debe poder automatizarse, aunque la validación inicial pueda ser manual.
- **No** entran tiempo real, alertas, cestas personalizadas, IPC interpolado, predicciones, cuentas, gestión de carteras personales, API pública, base de datos de usuarios, exportación masiva, streaming, reproducción automática, redes o 3D. No se llama «flujo de capital» a un cambio de precio.

## Hitos y criterios de revisión

La tabla conserva los criterios de diseño, no certifica que se hayan cumplido todos. Por ejemplo, el [piloto](desarrollo-y-publicacion.md#piloto-local-sin-conexión-al-bce) simula cinco sesiones, no cinco actualizaciones reales consecutivas.

| Hito | Resultado que se revisa | Criterio verificable para continuar |
|---|---|---|
| 0 · Decidir | Ratificar límites del MVP, identidad, fuente, método y licencias. | Decisiones registradas en [ADR](00-executive-summary.md). Sin autorización de uso de datos, solo fixtures sintéticos; sin conformidad humana no comenzar producto. |
| 1 · Corte vertical local | Un ZIP autorizado o muestra sintética → edición → comparación en tabla sin red externa. | Mismos bytes a entradas fijas. Para el corte medido, 5 561 fechas comunes y los cuatro intervalos de [07](07-financial-methodology.md) reproducidos; para otra edición justificar diferencias. Cambiar numerario no cambia resultados. |
| 2 · Explorador | [Partitura](08-data-visualization.md), rango, regla, orden y cruce en una selección compartida. | Ocultar una línea o ampliar no cambia niveles. Mover el cursor actualiza las tres lecturas. Enlace abierto en otro navegador restaura cifras de la edición y método o explica por qué no puede restaurarlos. Cubrir ausencia, edición antigua y estado de carga. |
| 3 · Comprensión y acceso | ES/EN, claro/oscuro, lector, teclado, móvil y episodio anotado. | Pasar [controles](10-security-and-quality.md) y [presupuestos](11-performance-and-benchmarks.md) en equipo identificado. Comprobar el signo, la fecha base y la amplitud con el episodio del CHF. Corregir cualquier texto que presente un cambio de precio como una transferencia comprobada. |
| 4 · Piloto de operación | Ensayar en aislamiento la actualización y restauración antes de activar el ciclo diario. | Cinco sesiones previstas consecutivas correctamente procesadas, festivo simulado sin fila artificial, caída, truncamiento, corrección retroactiva, doble promoción y restauración ensayados. Alerta comprobada ante omisión del programador. Archivo y gasto aceptados. Probar solapamiento en ambos sentidos y recuperación del sitio completo, no solo de datos. Repetir las medidas con el formato legalmente autorizado. |
| 5 · Decisión de lanzamiento | Paquete estático portable, datos autorizados y atribuidos. | Revisar seguridad, accesibilidad, derechos, condiciones del alojamiento, identidad y copia independiente. **La publicación exige autorización separada.** |
| 6 · FX analítico | Volatilidad diaria, dispersión, rango intercuartílico, correlaciones, reproducción controlada y conversor. | Contrastar con un cálculo independiente; indicar la muestra y no calcular correlaciones sin datos suficientes. [Descargas](05-data-sources.md#descargas-de-divisas-en-la-versión-100) limitadas a los originales del BCE. |
| 7 · Tipos efectivos y precios | NEER y REER oficiales y [comparación retrospectiva del euro](05a-api-evidence.md#contraste-mensual-del-euro). | Distinguir frecuencia, signo, pesos y revisiones. El ejemplo de precios usa dos meses fijos, no reconstruye los datos conocidos en cualquier fecha. |
| 8 · Inversiones | [Simulador en 110 pares](#si-vendo-hoy-cuánto-recibo-en-euros) y ejemplo 60/40. | Verificar composición, compensación y desglose sin enviar ni conservar importes. |
| 9 · Capital, condicional | Una serie de compras y ventas TIC con una contraparte y periodo definidos; TFF solo como posicionamiento. | Verificar archivo de transacciones, discontinuidad de 2023, signo y conciliación de totales. Prohibir flechas basadas en diferencias de saldos. No afirmar cobertura mundial. |
| 10 · Liquidity, condicional | Piloto de una serie de balance o curva oficial, sin «liquidez global» inventada. | Verificar unidades, vencimientos, FX de conversión, consolidación y política de revisiones. Solo agregar con definición defendible y cobertura comparable. |

Los hitos 9 y 10 se ensayan en local. No implican una publicación. Antes de cualquier integración con otro repositorio, presentar una propuesta independiente con versiones, derechos y pruebas, no importar configuraciones ajenas.

## Ampliaciones locales de Capital y Liquidez

Se mantienen las tres pestañas. Las consultas usan cortes fijos, no una sincronización automática. Las [instrucciones de prueba](desarrollo-y-publicacion.md#probar-capital-en-local) y las [fuentes y condiciones de uso](05a-api-evidence.md#posiciones-y-títulos) forman parte de la revisión previa a una eventual distribución.

- **11 · Comparación de curvas.** Elegir dos de las 246 sesiones del Tesoro, contrastar 14 variaciones en puntos básicos y comprobar que invertir la selección no cambia el signo cronológico. Verificar también los diferenciales de diez años frente a dos años y tres meses.
- **12 · Cartera de la eurozona.** Comparar activos y pasivos frente al exterior, distinguiendo deuda de renta variable y participaciones en fondos. La fuente agrupa estas dos últimas. El acumulado exige doce meses completos de la misma área geográfica.
- **13 · Liquidez bancaria.** Distinguir el exceso diario publicado por el BCE del cálculo con los componentes redondeados y de los rendimientos de la curva estadounidense.

En Capital, el ensayo por contrapartes TIC exige conciliación completa. Los originales no se incluyen en el sitio estático. Los futuros de divisas de la CFTC son una consulta independiente de posiciones por contrato y participante, no una serie de transferencias.

## Segunda hoja de ruta · Entregas locales

### Entrega I · Disponible en local

**14 · Distinguir la vista previa de la entrega.** Cada consulta informa de su fuente, cobertura y fecha de referencia. No deduzcas la fecha de publicación a partir de una observación ni de la fecha de compilación. Una vista previa con Capital y Liquidez puede incorporar datos en el JavaScript de una consulta aunque no estén en el HTML. No es un paquete para distribuir. El control de entrega rechaza el árbol mixto; no basta con retirar enlaces o páginas.

**15 · ¿Qué explica el cambio del rendimiento nominal?** En [Liquidez](desarrollo-y-publicacion.md#probar-liquidez-en-local), selecciona un vencimiento y compara dos sesiones. La curva nominal conserva sus 14 plazos. La real coincide en 5, 7, 10, 20 y 30 años durante las 246 sesiones. El rendimiento nominal menos el real aproxima la compensación por inflación; también incorpora primas de riesgo y liquidez. La [evidencia sobre la curva real](05a-api-evidence.md#liquidez--curva-real-del-tesoro-27122026) vincula la serie vigente con la ficha CC0. Esto no autoriza publicar la beta completa.

**16 · ¿Cómo cambia la inversión del exterior en la eurozona?** En [Capital → Cartera de la eurozona](desarrollo-y-publicacion.md#probar-capital-en-local), el mes de cierre delimita el gráfico, la tabla y la comparación interanual. Se pueden consultar 331 meses y 320 ventanas completas de doce meses. Los pasivos muestran la inversión del exterior y su desglose por instrumento. El saldo es la diferencia entre activos y pasivos. Los giros se señalan solo cuando los confirma un cierre posterior.

### Entrega II · Capital internacional, disponible en local

La entrega II se identificó en el [pie de página](desarrollo-y-publicacion.md#versiones) como **MundiFlux v1.1.0-beta.1**. La versión identifica el programa, no la fecha de las operaciones o las posiciones. Esta vista previa no es una publicación.

**17 · ¿Cambió el neto por las compras o por las ventas?** En [Capital](desarrollo-y-publicacion.md#probar-capital-en-local), elige un mes de comparación. Las dos columnas muestran el mismo instrumento y la misma contraparte. La variación del neto es el cambio de las compras del exterior menos el cambio de sus ventas. El ejemplo estático es ficticio.

**18 · ¿Cómo cambió el posicionamiento de cada grupo?** En **Futuros de divisas**, elige dos fechas del mismo contrato. Compara los netos en contratos y como porcentaje del interés abierto de cada fecha. La [variación en puntos porcentuales](05a-api-evidence.md#capital--futuros-de-divisas-25122026) se calcula antes de redondear. No mide transacciones.

### Entrega III · Liquidez internacional, disponible en local

La entrega III se identificó como **MundiFlux v1.1.0-beta.2**. Las dos preguntas de [Liquidez](desarrollo-y-publicacion.md#probar-liquidez-en-local) tienen fechas independientes: una sesión del Eurosistema y un trimestre del BIS.

**19 · ¿A qué tipo se negoció el dinero a un día?** En **Liquidez bancaria**, compara el €STR con el tipo de depósito vigente en la fecha del saldo. Hay [251 observaciones para 255 sesiones](05a-api-evidence.md#liquidez--tipos-a-un-día-28122026). Cuando falta el €STR, tampoco se calcula la diferencia.

**20 · ¿Cuánto deben en dólares los prestatarios no bancarios fuera de EE. UU.?** En **Crédito en dólares**, consulta el saldo de los préstamos y títulos y el crecimiento interanual ajustado de [ocho trimestres del BIS](05a-api-evidence.md#liquidez--crédito-en-dólares-28122026). El total corresponde a esa cobertura, no a toda la liquidez mundial.

### Entrega IV · Lectura integrada y restauración local

**MundiFlux v1.1.0-beta.3** completa los hitos 21 y 22 de la segunda hoja de ruta en local.

**21 · ¿Qué cambió en septiembre de 2026?** En [Capital → Preguntas](desarrollo-y-publicacion.md#septiembre-de-2026), compara la cotización media del euro frente a la corona sueca, las transacciones de cartera de la eurozona y los tipos a un día. Cada lectura conserva su periodo y su fuente. Es una reconstrucción con datos de diciembre, no una señal disponible en septiembre.

**22 · ¿Se puede recuperar la edición anterior?** El [ensayo local](desarrollo-y-publicacion.md#piloto-local-sin-conexión-al-bce) comprueba qué ve el lector en las tres secciones antes y después de una actualización y al recuperar la copia inicial. No actúa sobre la web pública.

### Límites antes de distribuir

Antes de distribuir Capital, quedan tres comprobaciones independientes:

- **Uso de datos.** Documentar el permiso para los archivos SLT actuales, la reutilización del extracto del BCE vía Eurostat y los posibles derechos de terceros en los futuros. No extender la licencia de un archivo a otro por compartir proveedor. Ver [evidencia y límites](05a-api-evidence.md#posiciones-y-títulos).
- **Aislamiento de TIC.** El ejemplo estático no debe incluir los datos locales, tampoco en módulos diferidos. La revisión anterior de la protección de TIC quedó detenida por una discrepancia sobre el módulo de entorno de SvelteKit. Mantener esa incidencia separada de las pruebas de la edición actual.
- **Controles.** La verificación independiente anterior de los selectores quedó incompleta por faltar la salida del servidor en su copia de prueba. La ejecución conjunta de Chromium posterior sí comprobó los selectores; no sustituye aquella revisión.

Antes de distribuir Liquidez, verifica los derechos sobre los extractos del Eurosistema, la continuidad de la licencia de los rendimientos reales del Tesoro y las [condiciones de uso de las estadísticas del BIS](05-data-sources.md#derechos-operativos-decisión-por-producto-no-por-dominio-web). Estos hitos no autorizan la publicación ni cambian el ciclo de actualización de Divisas.

## Si vendo hoy, ¿cuánto recibo en euros?

Para una inversión en coronas noruegas elige **NOK → EUR** en el [simulador](desarrollo-y-publicacion.md#simulador-de-inversión). La venta utiliza la última referencia disponible, no una cotización de ejecución. El [desglose](07-financial-methodology.md#8-impacto-sobre-inversiones-especificación-independiente) separa el resultado del activo a cambio constante del efecto total de la divisa. El ejemplo 60/40 usa tipos ficticios y no lee los importes del simulador.

## ¿Qué peso tiene cada divisa en el mundo?

**Desde 0.7.0.** El mosaico muestra la participación de cada moneda en las [reservas oficiales mundiales de divisas](05-data-sources.md#reservas-mundiales-de-divisas-cofer) según el FMI. No representa todo el dinero en circulación, el volumen negociado ni los pesos de MF11. La fuente da un agregado mundial, no la distribución de las reservas por país.

Es un corte trimestral. No se infieren compras ni ventas a partir de los saldos: también influyen los tipos de cambio. Una futura comparación entre trimestres requeriría controlar las revisiones de la fuente. Expresar todos los importes en EUR en lugar de USD con un mismo tipo de cambio no alteraría las cuotas.

## Antes de ampliar el alcance

Para cambiar una fórmula, parte del [método](07-financial-methodology.md) y de una [prueba independiente](10-security-and-quality.md). Para añadir un proveedor, comprueba los [permisos](05-data-sources.md), la [muestra](05a-api-evidence.md) y el [contrato de datos](06-data-engineering.md). Mantén una única definición y documenta si exige otra edición.
