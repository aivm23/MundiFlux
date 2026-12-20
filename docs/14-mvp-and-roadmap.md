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

Los hitos 9 y 10 son propuestas, no compromisos de alcance. Antes de cualquier integración con otro repositorio, presentar una propuesta independiente con versiones, derechos y pruebas, no importar configuraciones ajenas.

## Si vendo hoy, ¿cuánto recibo en euros?

Para una inversión en coronas noruegas elige **NOK → EUR** en el [simulador](desarrollo-y-publicacion.md#simulador-de-inversión). La venta utiliza la última referencia disponible, no una cotización de ejecución. El [desglose](07-financial-methodology.md#8-impacto-sobre-inversiones-especificación-independiente) separa el resultado del activo a cambio constante del efecto total de la divisa. El ejemplo 60/40 usa tipos ficticios y no lee los importes del simulador.

## ¿Qué peso tiene cada divisa en el mundo?

**Desde 0.7.0.** El mosaico muestra la participación de cada moneda en las [reservas oficiales mundiales de divisas](05-data-sources.md#reservas-mundiales-de-divisas-cofer) según el FMI. No representa todo el dinero en circulación, el volumen negociado ni los pesos de MF11. La fuente da un agregado mundial, no la distribución de las reservas por país.

Es un corte trimestral. No se infieren compras ni ventas a partir de los saldos: también influyen los tipos de cambio. Una futura comparación entre trimestres requeriría controlar las revisiones de la fuente. Expresar todos los importes en EUR en lugar de USD con un mismo tipo de cambio no alteraría las cuotas.

## Antes de ampliar el alcance

Para cambiar una fórmula, parte del [método](07-financial-methodology.md) y de una [prueba independiente](10-security-and-quality.md). Para añadir un proveedor, comprueba los [permisos](05-data-sources.md), la [muestra](05a-api-evidence.md) y el [contrato de datos](06-data-engineering.md). Mantén una única definición y documenta si exige otra edición.
