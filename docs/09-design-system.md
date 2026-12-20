# 09 · Un lenguaje visual para leer el tiempo

**Divisas 1.0.0** mantiene el gráfico y la clasificación en un mismo plano. La cuadrícula de preguntas abre consultas independientes. Los colores y las reglas vigentes de la comparación están en [site.css](../src/routes/%5Blang%3Dlocale%5D/fx/site.css); las propuestas iniciales de este capítulo sirven de referencia de diseño. [Comportamiento](08-data-visualization.md).

## Composición

En pantalla amplia, pregunta y lectura principal a la izquierda, edición y fuente a la derecha. Aproximadamente dos tercios del ancho para trayectorias y un tercio para el registro ordenado. Un separador tenue y la misma referencia temporal unen ambas áreas. La guía de fechas ocupa el ancho inferior. La tabla sustituye al dibujo, no se oculta al final de otra página.

En pantalla estrecha, primero la respuesta y las fechas, después el trazado con etiquetas directas o leyenda contigua y el selector temporal. El registro sigue en filas compactas con el código y la cifra alineados. «Cruces» abre una fila frente a todas y ofrece acceso a la matriz entera con cabeceras persistentes y desplazamiento indicado. No obligar a pellizcar para leer ni bloquear zoom del navegador. Verificar desde 320 px CSS, texto al 200 %, reflujo al 400 %, orientación horizontal y cadenas largas en ambos idiomas.

## Tokens iniciales propuestos

Valores por rol, no por moneda. Modo del sistema por defecto y selección manual. Contrastes calculados el 17-12-2026 con luminancia relativa sRGB frente al fondo liso de cada tema, `(Lclaro + 0,05)/(Loscuro + 0,05)`. No son mediciones del sitio final. Para los contrastes comprobados consulta la [auditoría](auditoria-divisas-1.0.0.md#calendario-listas-y-accesibilidad).

| Rol | Claro | Oscuro | Contraste claro / oscuro | Uso |
|---|---|---|---:|---|
| `surface` | `#F8F8F4` | `#101B28` | — | Plano continuo. |
| `ink` | `#14273A` | `#F1F5F9` | 14,28 / 15,85 | Texto y primer trazo sólido. |
| `muted` | `#475969` | `#B0BDCC` | 6,80 / 9,09 | Fechas, contexto, fuente. |
| `rise` | `#00685C` | `#59DDC1` | 6,29 / 10,37 | Positivo, acompañado de `+` y dirección textual. |
| `fall` | `#A63F00` | `#FFAA72` | 5,92 / 9,30 | Negativo con `−`, no error. |
| `focus` | `#4548B4` | `#BBADFF` | 6,95 / 8,71 | Selección, foco con aro separado y segundo trazo discontinuo. |
| `axis` | `#697885` | `#8395A8` | 4,26 / 5,65 | Contornos gráficos y base, no texto pequeño. |

- Tamaño raíz 1 rem, texto normal 1/1,5 rem, datos secundarios 0,875/1,25 rem, título fluido 1,5–2,5 rem. Sistema local sans, cifras tabulares y signo alineado; anchura de texto explicativo ~65 caracteres. Espaciado 4, 8, 12, 16, 24, 32, 48 px; radio 4 px en controles, no en cada región.
- No fijar verde a una moneda y naranja a otra: el color de serie no cambia al cruzar 100. Identificar serie también por texto, patrón y marcador. En calor usar dos ramas perceptuales desde un centro neutro; probar cinco intensidades, signo legible y trama de «sin dato». Elegir tinta clara u oscura **por fondo de celda** y comprobar todas las combinaciones, incluidas selección, foco y alto contraste. Distancia cromática no es distancia financiera.
- Foco 2 px con separación y borde visible; selección persistente por forma, no solo color. Transición opcional 120 ms en cambios no financieros, instantánea si `prefers-reduced-motion`. El modo reducido permite navegar manualmente por los mismos hitos.

## Contrato de accesibilidad

Objetivo [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/), criterios de [color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) y [gráficos complejos](https://www.w3.org/WAI/tutorials/images/complex/), consultados el 17-12-2026. Contraste de texto normal ≥4,5:1, texto grande y elementos gráficos esenciales ≥3:1, sin depender solo de estos cocientes. Comprobar escalas de grises, protanopía, deuteranopía, tritanopía y colores forzados.

| Interacción | Teclado y lector de pantalla | Tacto y ratón |
|---|---|---|
| Elegir fechas | Campos etiquetados y deslizador nativo; flechas por sesión, Inicio/Fin y entrada directa. Informar fecha seleccionada y real. | Arrastre opcional, botones anterior/siguiente, objetivo de 44 × 44 px cuando sea viable. |
| Inspeccionar | Foco en control de sesión, no 5 561 tabulaciones. Resumen de tendencias y tabla con título y encabezados. Actualizar región de estado al confirmar, no en cada cuadro. | Ayuda al pasar, enfocar o tocar, fijable y cerrable con Escape. Si contiene acciones usar panel no modal, no un `tooltip` interactivo con enlaces inaccesibles. |
| Comparar | Tabla nativa y botón o selector de par independiente. Si se implementa cuadrícula compuesta, una parada y flechas con coordenadas anunciadas; retorno de foco estable. | Texto exacto y alternativa por fila, no pulsar en una celda diminuta como único camino. |
| Reproducir | Botones con nombres de acción, pausa y salto manual, sin anuncios continuos ni cambios automáticos de foco. | Desactivado inicialmente, pausa al ocultarse. Movimiento nunca imprescindible. |

**Estados con significado:** `0,00 %` si hay igualdad observada; «sin referencia ese día» ante ausencia; «último dato del 14 de mayo, actualización pendiente» si hay retraso; «no se pudo verificar la edición, se conserva la anterior» solo si se puede probar. Carga con geometría estable y explicación ya disponible. Para un rango inválido señalar el campo y mantener la selección corregible. Ningún estado se representa solo con gris o un indicador de actividad.

## Idiomas, descubrimiento y confianza

- Páginas prerenderizadas `/es/fx/` y `/en/fx/`, más metodología, fuentes y episodios con contenido propio. `lang`, título, descripción, encabezado, canonical propio y [hreflang recíproco](https://developers.google.com/search/docs/specialty/international/localized-versions), mapa de URLs públicas; no indexar combinaciones arbitrarias ni multiplicar páginas de pares vacías. Sin JS deben quedar explicación, ejemplo estático fechado, atribución y acceso a método.
- Conservar la consulta al cambiar idioma. Fechas ISO en URL, visibles con mes inequívoco y formato local, `Intl.NumberFormat`, singular y plural de frases completas. Ejemplo: «El CHF sube frente a 7 de 10 monedas» / «CHF rises against 7 of 10 currencies». Códigos ISO antes que banderas nacionales.
- Mostrar siempre periodo observado, estado y procedencia; información metodológica en dos niveles: lectura común y fórmula exacta. No generar capturas personalizadas en servidor para previsualizaciones sociales: usar una imagen pública genérica por página y conservar la selección en el enlace.
