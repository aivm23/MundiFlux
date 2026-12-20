# 07 · Qué mide la fortaleza de una moneda

**Una moneda no tiene una rentabilidad cambiaria absoluta.** Proponemos medir su apreciación nominal contra una cesta común y, al lado, contar frente a cuántas monedas sube. La primera cifra resume magnitud; la segunda, amplitud. Un movimiento grande frente a una sola moneda puede dominar la primera y no la segunda. No miden entradas de capital, rentabilidad con intereses ni valor fundamental.

El explorador utiliza la convención **MF-FX 1.0**. Los cálculos son propios salvo donde se indica. [Decisión y alternativas](adr/0002-medida.md) · [evidencia reproducible](11-performance-and-benchmarks.md) · [pruebas](10-security-and-quality.md). Consulta inicial del 17-12-2026 UTC; [cortes posteriores y revisiones](05a-api-evidence.md).

## 1. Una cotización que se pueda leer en voz alta

Sea $q_i(t)>0$ el número de unidades de la moneda $i$ que se obtienen por una unidad del numerario de publicación. En el [BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html), $q_{EUR}=1$ **por identidad**, no por observación. En esta notación `i/j` siempre significa «1 i compra X j».

$$
X_{i/j}(t)=q_j(t)/q_i(t),\quad X_{i/i}=1,\quad X_{i/j}X_{j/k}=X_{i/k}.
$$

Si EUR/USD sube, el EUR se aprecia frente al USD. Si sube $q_{USD}$, el USD se deprecia frente al EUR. El 02-01-2024, 1 EUR = 1,0956 USD = 0,9305 CHF; por tanto 1 USD ≈ 0,849306 CHF. No son cotizaciones ejecutables: no incluyen diferencial comprador/vendedor, comisiones ni sincronía de mercados fuera del corte del BCE.

Para dos fechas válidas $a,t$ definimos el logaritmo de la apreciación contra el numerario y el retorno bilateral:

$$
y_i=\ln q_i(a)-\ln q_i(t),\qquad r_{ij}=\ln\frac{X_{i/j}(t)}{X_{i/j}(a)}=y_i-y_j,\qquad R_{ij}=\exp(r_{ij})-1.
$$

Los logaritmos se suman entre intervalos; los factores brutos se multiplican. $r_{ji}=-r_{ij}$ pero $R_{ji}=-R_{ij}/(1+R_{ij})$: +25 % al invertir corresponde a −20 %, no a −25 %. No sumar porcentajes simples. Usar `log1p` y `expm1` cuando proceda y redondear solo al presentar.

## 2. El índice común

Universo ordenado MF11: EUR, USD, CHF, GBP, JPY, CNY, CAD, AUD, NZD, SEK, NOK. Pesos positivos, fijos, suma uno; inicialmente $w_j=1/11$. El usuario selecciona lo que **ve**, no altera la cesta. Para toda moneda:

$$
\mu=\sum_j w_j y_j,\quad g_i=y_i-\mu=\sum_jw_jr_{ij},\quad I_i(t;a)=100\exp(g_i)=100\prod_j\left(\frac{X_{i/j}(t)}{X_{i/j}(a)}\right)^{w_j}.
$$

El término propio vale uno en el producto. Es un índice geométrico, **no** una cartera negociable con pesos monetarios constantes. Un promedio aritmético de factores no conserva inversión: para 2 y 1/2 devuelve 1,25 aun cuando sus logaritmos se compensan. Para una cartera real sí importan los pesos económicos y la estrategia de rebalanceo.

**Propiedades útiles para desarrollo y revisión:**

1. Base: $I_i(a;a)=100$. Cambiar base a $b$ equivale a $100I_i(t;a)/I_i(b;a)$ con la misma metodología y soporte. Ampliar la vista no mueve la base. Un nivel 112 significa +12 % desde la base, no un 12 % de sobrevaloración.
2. Independencia: si se recotiza $q'_i(t)=c(t)q_i(t)$ con el mismo $c(t)>0$ para todos, cada $y'_i=y_i+\ln c(a)-\ln c(t)$. El sumando común también entra en $\mu$ y desaparece. Requiere mismos cortes, fechas y cifras sin redondeos intermedios. Cambiar proveedor o pesos **no** es cambiar numerario.
3. Centro: $\sum_i w_i g_i=0$ y $\prod_i(I_i/100)^{w_i}=1$. La media aritmética de niveles no tiene por qué ser 100. El centro es una restricción de construcción, no un precio objetivo.
4. Lectura cruzada: $I_i/I_j=\exp(y_i-y_j)=1+R_{ij}$. La diferencia de logaritmos separa el movimiento del par en dos movimientos frente a la misma referencia. No reparte causalidad. Con pesos comunes fijos, el orden de las monedas en dos fechas tampoco depende de la elección de pesos; sí cambian sus niveles y signos individuales.
5. Amplitud: $B_i=\#\{j\ne i:r_{ij}>0\}/(n-1)$. Mostrar «sube frente a 7 de 10», empates por separado. Comparar $q_i(a)q_j(t)$ con $q_i(t)q_j(a)$ conservando coeficientes enteros y ajustando ambas escalas decimales a la misma potencia de diez. Igualdad exacta → empate, mismo puesto y desempate visual alfabético, sin convertir el empate en una victoria. No usar el porcentaje redondeado ni el binario para ordenar. Si falta una entrada del panel no cambiar denominador. **No es evidencia independiente del puesto:** sin empates, con los mismos extremos, ganar a `n − puesto` monedas es una identidad. El contador traduce el puesto a una frase. Para saber si una sola contraparte explica gran parte del resultado, inspeccionar las contribuciones $w_j r_{ij}$ y la mediana bilateral, no sumar votos y clasificación.

## 3. La alternativa «todas las demás» no es idéntica

Si para cada $i$ se elimina su propio peso y se renormaliza el resto, el resultado logarítmico es

$$
h_i=\sum_{j\ne i}\frac{w_j}{1-w_i}r_{ij}=\frac{g_i}{1-w_i}.
$$

En una cesta equiponderada, $h_i=n g_i/(n-1)$: misma ordenación y signo, 10 % más de amplitud **logarítmica** con once monedas. El cociente de niveles queda elevado a $11/10$ y deja de ser el factor del par. Con pesos distintos incluso la ordenación puede cambiar. Si cada país tiene socios y pesos propios ni siquiera se aplica esa reescala común. Ambas opciones son invariantes al numerario; la decisión es de interpretación.

**Contraejemplo mínimo:** A gana 21 % frente a B y C, que no varían entre sí. Con referencia común A marca $100(1,21)^{2/3}$ y B y C $100(1,21)^{-1/3}$; el cociente es 1,21. Excluyéndose, A marca 121 y B 90,9091; su cociente es 1,331. Comparar esas dos líneas como si el par hubiera ganado 33,1 % sería falso. Contra una sola moneda fija B se obtiene otro gráfico válido: B permanece en 100 por definición, no por estabilidad económica.

## 4. Tres preguntas con datos del BCE

Cálculos propios sobre el [corte medido](11-performance-and-benchmarks.md), sin interpolación. Inicio y fin son observaciones comunes. Ejemplos retrospectivos, no señales operativas.

| Periodo | CHF / EUR, retorno bilateral | Índice CHF | Índice EUR | CHF gana frente a | Lectura |
|---|---:|---:|---:|---:|---|
| 02 → 03 enero 2024 | −0,1824 % | 99,9284 | 100,1110 | 5/10 | CHF retrocede frente al EUR aunque mejora frente a la mitad del resto. |
| 14 → 15 enero 2015 | +16,8288 % | 114,0007 | 97,5793 | 10/10 | Apreciación amplia en el episodio del [fin del cambio mínimo del BNS](https://www.snb.ch/public/asset/en/www-snb-ch/publications/communication/press-releases/2015/pre_20150115/publications0_en/pre_20150115.en.pdf). No eliminar por atípico. |
| 02 enero 2014 → 02 enero 2024 | +32,2622 % | 134,4814 | 101,6778 | 10/10 | CHF lidera y USD le sigue (126,7539); el EUR también supera 100. No hace falta que el euro caiga frente a la cesta. |

**Últimos diez años al corte de la investigación:** entre el 16-12-2016 (el 17 fue sábado) y el 17-12-2026, los niveles MF11 calculados fueron CHF 127,50; CNY 111,57; GBP 110,37; EUR 110,31; USD 107,51; CAD 99,58; SEK 95,26; AUD 94,45; NOK 92,91; NZD 81,85; JPY 78,83. El CHF lideró entre **estas once**, no entre todas las divisas del mundo. Ganó un 15,58 % frente al EUR. Cálculo propio contrastado por dos vías en [11](11-performance-and-benchmarks.md); sin intereses ni inflación.

Para la consulta móvil «últimos diez años»: partir del último cierre completo, restar diez años civiles (29-02 → 28-02 si procede), usar el último día común **no posterior** a la fecha solicitada con el calendario previsto, indicar ambas fechas. Nunca saltar por encima de un fallo de datos como si fuera festivo. La comparación de crisis usa ventanas declaradas antes/después, marca la fuente del evento, muestra la sensibilidad a mover la base y no implica causalidad.

## 5. Comercio, inflación y poder de compra

**Comparación mensual del BIS.** Para cada economía, MundiFlux toma los niveles nominal y real de la [misma edición de la cesta amplia](05a-api-evidence.md#bis-tipos-efectivos-y-precios-de-las-once-economías). Calcula por separado la variación de cada índice: `(nivel final / nivel inicial − 1) × 100`. La base 2020=100 es una referencia temporal, no una escala de valor entre monedas. Cada economía tiene sus propios pesos comerciales; el resultado no equivale a un cruce ni al índice diario MF11.

Ejemplo: de octubre a noviembre de 2026, para Japón el nominal pasó de 69,25 a 69,10 (−0,22 %) y el real de 66,97 a 67,18 (+0,31 %). Se usan los dos índices oficiales. No se estima el real a partir del último IPC disponible. La fecha de captura identifica una lectura retrospectiva que puede contener revisiones.

- **NEER de la moneda i:** $100\exp(\sum_j w_{ij}r_{ij})$ para pesos fijos por socio en un tramo. No asumir que importaciones bilaterales equivalen a competencia exterior. El [BIS](https://data.bis.org/topics/EER) usa comercio manufacturero, doble ponderación por competencia en terceros mercados y ventanas trienales; el [BCE](https://www.ecb.europa.eu/mopo/eaec/eer/html/index.en.html) aporta otra referencia para el euro. Preferir serie oficial identificada a una réplica aproximada. Rebasar para comparar no iguala coberturas ni metodologías.
- **REER, convención subida = apreciación real:** sea $p_i=\ln(P_i(t)/P_i(a))$ con $P_i$ índice de precios comparable. El bien interno relativo en moneda del socio varía como $X_{i/j}P_i/P_j$; por tanto $r^{real}_{ij}=r_{ij}+p_i-p_j$. Agregar con los mismos pesos por tramo. Con tipo estable, precios internos +5 % y externos +2 %, la apreciación real es $1,05/1,02-1=2,94$ %. Puede indicar encarecimiento relativo, no enriquecimiento de los residentes. En el ejemplo, el poder de compra interno de una unidad cae 4,76 %. Si además la moneda cae un 1 % nominal, el factor real bilateral es $0,99 × 1,05 / 1,02$ y aún se aprecia un 1,91 % real. Especificar IPC, deflactor o costes laborales; no intercambiarlos.
- **Poder de compra interno:** una unidad monetaria compra $P_i(a)/P_i(t)$ de su cesta local. El rendimiento real del inversor es $(1+R_{inv})P_{inv}(a)/P_{inv}(t)-1$. No aplicar sin más el signo del REER. No derivar paridades de poder de compra en niveles a partir de índices de precios normalizados.
- **Frecuencia:** si se construye una variante experimental común, emplear periodos mensuales completos y una convención explícita (p. ej. media geométrica de niveles diarios sobre fechas comunes), IPC de nivel no desestacionalizado y geografía correspondiente, no una tasa interanual como nivel. Eurozona no es Alemania. No interpolar hacia atrás el IPC de fin de mes ni extender el último como observado. Mostrar fecha de publicación más tardía entre insumos. Separar MF11 real experimental del REER oficial.

**[Cambio real bilateral](../src/lib/prices.ts).** En el [contraste con datos de Eurostat](05a-api-evidence.md#eurostat-del-tipo-nominal-al-real-bilateral), el euro compró un 1,90 % más de coronas suecas de agosto a septiembre de 2026. En el [corte mensual](../src/lib/eurostat.ts), el IPCA subió un 0,95 % en Suecia y un 0,61 % en la zona euro. Por eso, la apreciación real bilateral fue menor: 1,56 %.

En el [ejemplo sintético de febrero a marzo](../tests/prices.test.ts), el IPC interno pasa de 100 a 105 y el del socio de 200 a 204. Con un cambio de 2 a 1,98 unidades del socio por unidad interna, la moneda pierde el 1 % nominal y se aprecia un 1,91 % real. Los niveles de partida no tienen por qué coincidir: se comparan sus variaciones.

El ensayo usa dos meses cerrados en UTC. Consulta los seis niveles (cambio e IPC de ambos lados, al inicio y al final) y devuelve el instante más tardío de disponibilidad. Si falta uno, no hay cálculo. Una revisión del mes inicial solo afecta a los cortes que ya la conocen. No es un índice efectivo, una estimación de la rentabilidad del inversor ni una serie publicada en el explorador.

### ¿Cómo pudo subir el euro frente a la corona sueca y bajar frente a dos cestas?

Entre agosto y septiembre de 2026, un euro compró más coronas suecas. Eso no significa que ganara valor frente al conjunto de divisas de MF11 ni frente a los socios comerciales de la zona euro:

| Referencia del euro | Variación nominal | Variación real | Qué se compara |
|---|---:|---:|---|
| EUR/SEK · Eurostat | +1,90 % | +1,56 % | Coronas por euro. El ajuste usa el IPCA de la zona euro y de Suecia. |
| MF11 · MundiFlux | −0,18 % | No calculada | Once divisas con el mismo peso, incluido el euro. |
| Cesta amplia · BIS | −0,26 % | −0,07 % | Índices oficiales de la zona euro frente a sus socios comerciales, con sus propios pesos y precios. |

En MF11 el euro se apreció frente a cuatro divisas, incluida la corona sueca. Las caídas frente a las otras seis pesaron más en conjunto. **Importa la magnitud de cada movimiento**, no solo cuántos fueron positivos. El BIS utiliza otros socios y ponderaciones. La diferencia entre MF11 y el índice nominal del BIS no es un ajuste por inflación.

El [contraste reproducible](05a-api-evidence.md#contraste-mensual-del-euro) compara los mismos meses completos, no dos cierres. Es retrospectivo: no demuestra qué cifras se conocían en septiembre ni permite concluir si el euro estaba caro o barato.

## 6. Muestras y estadística

Para el retorno logarítmico diario de fuerza $z_{i,d}=\ln(I_i(d)/I_i(d-1))$, considerar **sesiones previstas consecutivas**. Fin de semana entre dos sesiones válidas no es un hueco. Si falta una sesión esperada, romper el tramo diario y no introducir ceros. Un cambio acumulado entre extremos observados sigue siendo calculable con cesta fija; rotular la discontinuidad.

| Pregunta | Convención propuesta | Lo que puede engañar |
|---|---|---|
| ¿Es volátil? | $s_i=\sqrt{\sum_d(z_{i,d}-\bar z_i)^2/(k-1)}$. El explorador muestra la desviación diaria sin anualizar. | Anualizar por $\sqrt{252}$ sería una convención, no una predicción. Mostrar frecuencia, periodo y número de observaciones. |
| ¿Se mueven juntas? | Pearson en los últimos 60, 120 o 252 retornos completos, no niveles: $\rho_{ij}=\sum (z_i-\bar z_i)(z_j-\bar z_j)/[(k-1)s_i s_j]$. La ventana termina en la sesión seleccionada; $k+1$ niveles. | Varianza nula o ventana corta → no disponible. Misma muestra en toda la matriz, no eliminación por par. Probar estabilidad a 20 y 252 antes de afirmar persistencia. |
| ¿Se separan? | Dispersión transversal $D=\sqrt{\sum_i w_i g_i^2}$ sobre horizonte común; mostrar también rango intercuartílico para resistir extremos. | No es volatilidad temporal. Un valor alto no anticipa convergencia. |
| ¿Cambió el régimen? | Superponer fechas institucionales verificadas y resumir volatilidad, amplitud y correlación por tramos. En análisis posterior, detectar quiebres con ventanas y umbral fijados antes, y validar fuera de muestra. | Detección retrospectiva ≠ predicción; etiquetar la fecha de detección además de la del posible quiebre. Múltiples pares y ventanas solapadas crean coincidencias. |

**Dispersión de MF11 en el explorador.** Para cada una de las once divisas se usa $g_i=\ln(I_i/100)$ sin redondear entre la base y el cursor. Se muestra $100D$ en porcentaje logarítmico, no la diferencia entre la primera y la última moneda ni la volatilidad del trayecto. El rango intercuartílico es $100(Q_{0,75}-Q_{0,25})$ en la misma unidad. Para cada cuantil se interpola en la posición $(n-1)p$ de los cambios ordenados desde cero. Con once divisas se promedian el tercer y cuarto valor para el cuartil inferior y el octavo y noveno para el superior. En la base, ambas medidas valen cero. Cambiar de par no altera esta muestra.

**Volatilidad diaria de MF11.** Desde la base hasta el cursor se toman los $k$ cambios logarítmicos diarios comunes de cada índice, sin redondearlos. Se ordenan las divisas de mayor a menor por $s_i$ y se muestra $100s_i$ como porcentaje diario **sin anualizar**. No es la volatilidad de un par ni una predicción.

- **Muestra:** hacen falta tres sesiones consecutivas para tener dos variaciones. Si se interrumpe la serie, se conserva la dispersión entre extremos, pero no se clasifica por volatilidad ni se acorta la muestra.
- **Empates:** para evitar que el ruido numérico produzca barras o diferencias de puesto falsas, se agrupan las desviaciones de menor a mayor, empezando por cero. Se abre un grupo cuando la diferencia respecto a su primer valor supera $8\varepsilon\max(1,s_i)$, donde $\varepsilon$ es `Number.EPSILON`. No se empata por las cifras redondeadas que se ven en pantalla.

Para la serie común desde 2005 se aplica el [calendario TARGET](https://www.ecb.europa.eu/press/pr/date/2000/html/pr001214_4.en.html): de lunes a viernes salvo 1 de enero, Viernes Santo, Lunes de Pascua, 1 de mayo, 25 y 26 de diciembre. El 14 y 15 de enero de 2015 solo dan una variación; al incluir el día 16, el CHF presenta una volatilidad diaria del 8,62 % con apenas dos observaciones. Interpretar las ventanas cortas con cautela.

**Correlación móvil de MF11.** La matriz compara los cambios diarios de fuerza de cada par de divisas. Se eligen 60 (por defecto), 120 o 252 variaciones diarias: 61, 121 o 253 sesiones comunes hasta el cursor, sin retroceder más allá de la base. Los tamaños fijos permiten comparar muestras de igual longitud. El tramo corto refleja mejor los cambios recientes; uno largo puede mezclar periodos con comportamientos distintos. Son convenciones, no requisitos de Pearson ni duraciones de calendario exactas. Si solo hay 22 cambios y se piden 60, se indica que faltan 38. Una sesión prevista ausente dentro de la ventana impide calcular toda la matriz; una ausencia anterior no la invalida.

Cada par tiene el mismo coeficiente en los dos sentidos. La diagonal vale +1 si hay variación. Si los cambios de una moneda son constantes, no se define la correlación de esa fila ni de su columna, incluida la diagonal. Para distinguir este caso del ruido numérico se aplica la misma tolerancia en cero que en la volatilidad. Se calcula con los cambios originales, no con las cifras redondeadas de la tabla. Cero indica falta de correlación lineal en la muestra, no independencia.

**Dependencia inducida:** $\sum w_i z_i=0$ implica covarianza singular. Incluso si los retornos latentes fueran independientes e idénticos, al restarles la media equiponderada su correlación teórica sería $-1/(n-1)$. Compartir USD como referencia puede introducir, al contrario, correlación positiva. Mostrar siempre referencia; complementar con volatilidad del cruce $z_i-z_j$. No dibujar flechas causales ni inferir diversificación de una semana.

## 7. Cambios de cesta y sesgo temporal

Elegir monedas actuales mirando atrás introduce sesgo de selección y supervivencia. MF11 es una descripción retrospectiva **de esas once**, no «el mundo». No enlazar MF10 antes de 2005. Una redenominación exige conversión documentada y fecha efectiva; una desaparición o suspensión no justifica fijar el valor. Distinguir CNY de CNH y países de monedas compartidas.

Si cambia la cesta, nueva versión y periodo de solapamiento. Si se pide una serie encadenada, mantener pesos anteriores hasta el cierre de enlace y aplicar los nuevos al siguiente retorno: $I_i(t)=I_i(t-1)\exp[\sum_j w_{ij,t-1}r_{ij,t}]$. La entrada nueva arranca con base explícita, sin inventar pasado. Publicar contribuciones y vigencias. Con pesos comunes variables se conservan diferencias bilaterales en soporte común, pero no un centro de niveles necesariamente igual a 100 con los pesos finales. Para simulaciones, usar solo pesos ya publicados. El BIS ilustra el riesgo: para 2009 utiliza también comercio de 2010. Una descarga actual no reconstruye lo que se conocía entonces.

## 8. Impacto sobre inversiones: especificación independiente

Para un activo con retorno total $R_A$ en su moneda A y un inversor en B, definir $F=X_{A/B}(t)/X_{A/B}(a)-1$. Sin flujos intermedios, cobertura ni costes:

$$
R_B=(1+R_A)(1+F)-1=R_A+F+R_AF,\qquad R_A^*=\frac{1+R_{objetivo}}{1+F}-1.
$$

Mostrar por separado activo, cambio e interacción, o «efecto total del cambio» $R_B-R_A=(1+R_A)F$, nunca sumar ambos desgloses. Con activo +10 % y divisa −20 %, resultado −12 %, efecto total −22 puntos; para quedar a cero necesita +25 %. $F\le-1$ no admite compensación finita. Para tipo invertido invertir factores, no signos.

- Cartera sin movimientos: $R=\sum_k a_k[(1+R_k)(1+F_k)-1]$ para pesos iniciales en la moneda del inversor, suma uno incluyendo efectivo, sin apalancamiento. Ejemplo 60 % en el caso anterior y 40 % en efectivo B al 0 % → −7,2 %. Simular primero cada exposición; no promediar el FX aislado.
- El [cálculo multimoneda](../src/lib/exposure.ts) aplica a cada posición su peso inicial como fracción, no como porcentaje entero. En el [ejemplo 60/40](../tests/exposure.test.ts), el activo aporta +6 puntos y la divisa −13,2. Si el efectivo está en francos y su valor pasa de 40 a 50 EUR, la aportación de la divisa pasa a −3,2 puntos y el resultado conjunto a +2,8 %. Si falta una valoración o los pesos no suman uno, no se redistribuye la diferencia. El explorador muestra los dos escenarios con tipos ficticios. Sobre 100 EUR iniciales, la posición en dólares termina en 52,80 EUR (66 USD a 0,80 EUR por dólar). Para recuperar los 60 EUR invertidos a ese tipo de cambio harían falta 75 USD: un +25 % desde los 60 USD iniciales, no desde los 66 USD finales. Con 40 EUR en efectivo la cartera vale 92,80 EUR; con los 44 CHF del ejemplo, 102,80 EUR. No se usan las cotizaciones del gráfico ni los importes del simulador.
- Con rebalanceos, encadenar factores por subperiodo con los pesos vigentes; con aportaciones separar retorno ponderado por tiempo de TIR. Convertir distribuciones en su fecha o especificar reinversión local. La divisa de cotización de un fondo no revela la exposición de sus subyacentes. Coberturas, fiscalidad y carry necesitan datos adicionales.
- [Liquidación en otra moneda](14-mvp-and-roadmap.md#si-vendo-hoy-cuánto-recibo-en-euros): para cada sesión, $X=q_B/q_A$ expresa cuántas unidades de la moneda de liquidación B compra una unidad de la moneda de inversión A. Las monedas son distintas y la cotización del euro es 1 en cualquiera de los dos lados. Si la compra costó $C$ y la posición actual vale $V$ en A, el coste en B es $C X_a$, el valor a cambio constante es $V X_a$ y la venta estimada es $V X_t$. Restar columnas consecutivas da el resultado del activo y el efecto total del cambio. El simulador combina los importes de entrada (hasta dos decimales) y ambas cotizaciones originales del BCE como un cociente exacto. Resta antes de redondear y presenta cada importe al céntimo más próximo (al yen entero en JPY), sin redondeos intermedios. En caso de empate, se aleja de cero. Por ejemplo, 110 USD a 1,10 USD por EUR y una venta de 119,97 USD a 1,20 USD por EUR dan 100 EUR de coste y 99,975 EUR de venta. Se muestran **99,98 EUR de venta y −0,03 EUR de resultado**: restar las cifras ya redondeadas alteraría el resultado en un céntimo.
- La fecha de compra debe estar dentro de la edición. Solo se retrocede por cierres conocidos de TARGET, sin saltar una sesión que falte. La venta usa la última referencia de la edición, no un precio de ejecución ni la fecha del cursor.
- El [cálculo](../src/lib/investment.ts) no depende de red, DOM, persistencia ni clases de ValorGrid. Importes nunca en URL. Extraer paquete solo tras validar dos consumidores y definir compatibilidad de precisión, moneda y cortes.
