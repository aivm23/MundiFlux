# MundiFlux · Paquete privado anterior a la beta

**Apto para probar en privado. No publicar este paquete.** Para las versiones públicas utiliza la [guía de publicación](desarrollo-y-publicacion.md#publicar-una-versión). El sitio incluye los datos y los recursos necesarios para funcionar sin el repositorio, el entorno de compilación ni consultas al BCE. No autoriza la redistribución ni demuestra que un alojamiento externo esté listo.

## Abrir una copia

Compara la huella SHA-256 del paquete con la que conservaste por separado. Descomprime el archivo en un directorio vacío. Desde la carpeta que contiene `build/`, comprueba el inventario y sirve el sitio en la interfaz local. En Linux, con `sha256sum` y Python 3:

```sh
sha256sum -c SHA256SUMS && python3 -m http.server 4180 --bind 127.0.0.1 --directory build
```

Abre <http://127.0.0.1:4180/>. La raíz conduce a la versión española. También están disponibles `/es/fx/` y `/en/fx/`. Para detener el servidor usa `Ctrl+C`. No abras el HTML con `file://`: el lector necesita cargar el ZIP desde el mismo origen. Sirve solo `build/`, nunca el repositorio ni el directorio de archivo.

1. En **El franco suizo en enero de 2015**, pulsa **Explorar**. La referencia de CHF/EUR debe mostrar **+16,83 %** desde el día anterior.
2. Cambia a inglés y recarga la página. El par, la edición, las fechas y el cursor deben mantenerse. El resultado se presenta como **+16.83%**.
3. Sin JavaScript, comprueba el cambio de idioma, la referencia fechada, la tabla, la metodología y la descarga del original. La selección del fragmento no se interpreta en este modo.

## Identificar y conservar el corte

La edición de prueba usa el ZIP intacto del BCE hasta el **17 de diciembre de 2026**: 5 561 sesiones comunes desde el 1 de abril de 2005. Con JavaScript, pulsa **MF11 · Edición** al pie para ver el SHA-256 del ZIP de datos. Sin JavaScript, el enlace del pie descarga ese mismo original.

El inventario `SHA256SUMS` incluye el sitio completo, esta guía y la licencia del código. Detecta daños, pero no autentica al emisor ni comprueba archivos añadidos. No mezcles HTML, lector ni datos de compilaciones distintas. La copia local no sustituye a un respaldo en otra máquina.

- Código propio: licencia MIT en `LICENSE`. Guía de los colaboradores de MundiFlux: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La marca queda fuera de estas licencias.
- Bibliotecas incorporadas: `build/avisos-terceros.txt`. Manrope: `build/manrope-OFL.txt`.
- Estadísticas: [Banco Central Europeo](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). ZIP original intacto. Cruces, variaciones e índices: cálculos de MundiFlux. No son estadísticas oficiales del BCE ni evidencia de transferencias de capital.

## Criterios del paquete privado y alcance de la beta pública

La decisión de no publicar **este paquete privado** se mantiene. La [beta pública](14-mvp-and-roadmap.md) es otra entrega. Combina una base original y, cuando existen, [novedades con sus propias huellas](06-data-engineering.md#ciclo-diario-del-bce). Su [recuperación diaria](06-data-engineering.md#recuperar-una-edición-diaria) no utiliza este paquete privado. Para cerrar la beta se comprobaron la publicación de una versión y la incorporación de una sesión real del BCE. El 18/12/2026 se ensayó por separado el temporizador con una activación adicional de prueba, sin sesiones pendientes. Al tomar la decisión de cierre no se había observado todavía una cita ordinaria de las 17:30. Estas comprobaciones orientan la operación:

- **Derechos e identidad.** Confirmar permisos por uso, incluidos archivo, visualización, descarga y derivados, y autorizar la identidad que se publicará.
- **Alojamiento y seguridad.** Aceptar condiciones, coste, registros, retención, cabeceras y política de contenido en el destino elegido. Un servidor local no reproduce una CDN.
- **Operación.** Aprobar un respaldo independiente y duradero. Contrastar el calendario y la hora de control con sesiones reales. Comprobar cinco actualizaciones reales consecutivas, detección de una omisión y restauración en el destino. El piloto solo ensaya estos casos con datos sintéticos en local.
- **Acceso y rendimiento.** Comprobar lectores de pantalla, dispositivos reales y tiempos de carga. Verificar el signo del cambio, la fecha base y la amplitud. La participación de terceros es opcional. Evitar sugerir que un precio demuestra un flujo de capital. El ZIP del BCE ocupa 645 319 bytes y supera el objetivo de 200 kB. No sustituirlo por un extracto sin comprobar sus permisos.

La autorización de la beta pública no habilita la distribución de este paquete privado.
