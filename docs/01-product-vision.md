# 01 · MundiFlux: distinguir lo que se mueve de lo que se mide

**Pregunta de entrada:** «¿Se fortalece el franco o se debilita el euro?». Un conversor responde cuánto vale uno en el otro. MundiFlux debe mostrar además cómo cambió cada uno frente al mismo conjunto, frente a cuántas monedas y entre qué fechas.

Nombre: **MundiFlux**. Eslogan previsto: **Visualizing global money flows**. Dominio previsto `mundiflux.app`, repositorio previsto `aivm23/MundiFlux`, web pública gratuita y abierta en español e inglés, sin registro. No se han comprobado ni reservado esos nombres. [Licencia propuesta](13-open-source-and-licensing.md).

**Objeción al eslogan en el estreno:** describe una aspiración, no lo que acreditan precios relativos. Mantendría el eslogan como visión de proyecto y encabezaría la aplicación inicial con «Fortaleza de las divisas, en contexto» / «Currency strength in context». No titular «El dinero entra en Suiza» a partir de una subida del CHF.

## A quién debe servir

| Persona y pregunta | Respuesta mínima útil | Cómo evaluar comprensión |
|---|---|---|
| Persona sin formación financiera: «¿Qué significa 105?» | Una comparación desde fecha explícita y frase en lenguaje natural. | Identifica el +5 %, la base y la referencia sin abrir una fórmula. |
| Inversor: «¿Me afectó el dólar?» | Ahora, cruce orientado; después, desglose activo/cambio/interacción. | Distingue moneda de cotización de exposición económica y reproduce el signo. |
| Estudiante: «¿Qué pasó en una crisis?» | Línea temporal, fecha documentada y comparación anterior/posterior. | Separa coincidencia temporal de causalidad. |
| Investigador o profesional: «¿Puedo repetirlo?» | Edición, calidad, unidades, método y procedencia. | Restaura valores sin depender del día en que abra la URL, o recibe aviso de edición no disponible. |

## Universo de lanzamiento

Mantener **EUR, USD, CHF, GBP, JPY, CNY, CAD, AUD, NZD, SEK y NOK**. Representan distintos regímenes y sensibilidades, con especial peso europeo y de economías avanzadas. No es una clasificación exhaustiva por liquidez. El [estudio trienal BIS de 2025](https://www.bis.org/statistics/rpfx25_fx.htm) registra presencia del renminbi y franco en el 8,5 % y 6,4 % de la negociación respectivamente; cada operación tiene dos lados, esas cuotas no son pesos de comercio ni movimientos netos. Mantener CNY aunque acorte la historia. No sustituirlo por CNH. Consulta: 17-12-2026 UTC.

| Alternativa | Primera fecha observada en el [ZIP del BCE](11-performance-and-benchmarks.md) | Valor y compromiso |
|---|---|---|
| Diez sin CNY, EUR incluido por definición | 04-01-1999 | Más historia, omite China. Útil después como universo identificado aparte, no como sustituto anterior silencioso. |
| MF11 | 01-04-2005 | Ventana común de 5 561 fechas al corte. Suficiente para crisis financiera, episodio CHF y pandemia; no para 25 o 50 años completos. |
| KRW, SGD, PLN y ZAR | 04-01-1999, sin ausencias detectadas en las filas examinadas | Candidatas para Asia, Europa central y África sin recortar la ventana; ponderación por bloques sigue siendo un sesgo. |
| MXN y BRL; INR | 02-01-2008; 02-01-2009 | Mayor diversidad regional y regímenes. Como cesta conjunta se perdería parte del inicio de la crisis de 2008. |

Primero probar monedas adicionales como **comparadores externos** contra MF11: mismos pesos de referencia, sin reescribir el índice histórico ni mezclar sus clasificaciones. Para pertenecer a una nueva cesta exigir cobertura, términos, control de unidades y sensibilidad de la comparación. Un par individual puede tener más historia que el panel; nunca atribuirla al índice.

## Límites del producto

- **FX:** precios de referencia, no ejecución, señales ni consejo financiero. La capa didáctica facilita una lectura sencilla sin ocultar cómo se obtuvo.
- **Capital:** una posición es un saldo y una transacción, un movimiento durante un intervalo. En general, cambio de posición = transacciones + cambios de valoración, incluido FX + otros ajustes. Sin desglose, no reconstruir compras. Contratos de futuros no localizan al inversor final.
- **Liquidity:** balances, dinero, reservas, curvas y tipos no son una única variable sumable. Antes de una cifra «global» definir unidad, cobertura, doble contabilización, fechas de publicación y efecto de conversión.

El indicador de éxito inicial no son visitas: es que las personas sepan **qué cambió, con respecto a qué y con qué evidencia**. Validarlo con sesiones de prueba consentidas, sin instrumentar individualmente a quienes visiten la web. [Recorrido](08-data-visualization.md) · [criterios de entrega](14-mvp-and-roadmap.md).
