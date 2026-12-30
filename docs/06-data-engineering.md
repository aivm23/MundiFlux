# 06 · De una observación a una edición verificable

**Invariante de publicación:** una edición candidata no es una edición visible. Si no se puede demostrar que está completa, es compatible, es íntegra y está autorizada, el último conjunto válido no se reemplaza. Una indisponibilidad puede dejar datos antiguos o impedir abrir la página; no debe convertir un vacío en cero ni mezclar ediciones. Es un criterio de diseño, no una garantía de propagación simultánea en todos los servidores.

**Operación de Divisas 1.0.0:** [ingestión](#2-ingestión-base-histórica-y-sesiones-pendientes) · [recuperación de datos](#recuperar-una-edición-diaria) · [ciclo diario](#ciclo-diario-del-bce). El contrato lógico y las alternativas del 17/12/2026 se conservan como diseño de referencia. [Formatos](05a-api-evidence.md) · [ADR de datos](adr/0004-ediciones.md) · [controles](10-security-and-quality.md).

## 1. Contrato lógico, no base de datos obligatoria

El diseño inicial proponía distribuir un panel denso. En 1.0.0 el navegador lo construye a partir de los originales del BCE. La unidad lógica es una observación atribuible. Normalizar dimensiones, no destruir las peculiaridades del productor. Repetir metadatos una vez por serie o edición, no por celda.

| Entidad | Clave y campos críticos | Invariante |
|---|---|---|
| Fuente | `provider`, `dataset`, versión de estructura, URL pública sin credenciales, calendario y zona IANA, identificador de términos, usos permitidos y fecha de comprobación. | Sin política aplicable no hay promoción. |
| Captura | `raw_hash`, tipo, tamaño, solicitud, `retrieved_at` UTC, ETag/Last-Modified si existen, revisión del proveedor y versión del adaptador. | Huella sobre bytes recibidos del archivo; `ETag` no es una firma. Conservar el original autorizado, no un CSV reescrito. |
| Serie | `series_id`, clave original, dimensiones ordenadas, frecuencia, unidad, multiplicador, moneda base y cotizada, estadístico del periodo, vigencia, método. | Identidad estable; una media y un fin de mes, un IPC y su tasa anual son series distintas. Cambios semánticos abren versión. |
| Observación | `(series_id, period, edition_id)`; decimal original, valor o ausencia, estado de origen, calidad, `published_at` si se conoce, `first_seen_at`, referencia a captura y localizador. | Como máximo una observación por serie-periodo en una edición. La revisión crea otra edición, no sobrescribe la anterior. |
| Edición | Huella del manifiesto, esquema, lista de capturas, publicación de MundiFlux, versión del generador y método, corte, cobertura, recuentos y fragmentos. | Consultable sin depender del reloj del cliente. `edition_id` se calcula fuera del documento al que identifica. |

**Ejemplo lógico, no registro de una descarga original en 2024.** `ECB / referencia EUR / USD`, frecuencia diaria, `period=2024-01-02`, 1 EUR = `1.0956` USD, escala 1, observado, localizador `Date=2024-01-02;column=USD` del ZIP. La hora de primera publicación histórica es desconocida; la recuperación en 2026 no la prueba. EUR=1 es una identidad matemática definida por el contrato, no una fila falsa.

### Dos relojes más el momento de disponibilidad

- `period` es fecha civil del fixing o intervalo estadístico; no convertir medianoche local a UTC para decidir el día. `published_at` es difusión efectiva si consta, no el horario previsto. `retrieved_at` es la lectura de un archivo y `first_seen_at` la primera vez que se observó **esa revisión**, preservada en lecturas posteriores. `released_at` es la disponibilidad de la edición propia.
- Instantes ISO 8601 UTC; conservar huso, precisión y literal originales. Calendarios `Europe/Berlin`, `America/New_York`, `Europe/Zurich` según productor, con reglas de verano, festivos y excepciones versionadas. Usar el [calendario TARGET](https://www.ecb.europa.eu/ecb/contacts/working-hours/html/index.en.html), no solo lunes a viernes.
- Para simular conocimiento del productor, seleccionar la última revisión cuya publicación se conozca anterior o igual al corte; si no hay hora fiable, usar como cota conservadora la primera captura comprobada, no adelantarla al periodo. Para reproducir la aplicación exigir además `released_at ≤ corte`. Nunca usar `last_updated` global como hora de todas las cifras. Un histórico actual sin archivo de revisiones es **retrospectivo**, no un backtest sin información futura.
- `released_at` se registra **después** de confirmar la promoción en un registro externo al manifiesto, vinculado a generación y edición. Es la primera activación comprobada, no la hora a la que todos los nodos del mundo vieron la versión. Una promoción de resultado incierto carece de esta evidencia hasta su conciliación. El MVP no cerrará la historia de revisiones anterior a la primera captura. Cuando solo se conserve un archivo diario y no existan ediciones intradía, no prometer resolución intradía. Mantener junto a cada cálculo versión de cesta, insumos y algoritmo.

El [cálculo mensual](../src/lib/prices.ts) distingue estos cortes en [pruebas sin conexión](../tests/prices.test.ts) con datos sintéticos y con [tres valores del IPCA de Eurostat para el mismo mes](05a-api-evidence.md#eurostat-tres-valores-del-mismo-mes). En el ejemplo sintético, el productor difunde el IPC de marzo el 10 de abril a las 09:00 UTC y MundiFlux lo publica a las 12:00. A las 10:00 ya se conoce el dato del productor, pero aún no aparece en la aplicación. Una revisión posterior no cambia ninguno de esos resultados históricos. Este ensayo no reconstruye una serie histórica oficial.

## 2. Ingestión: base histórica y sesiones pendientes

El [ZIP histórico](11-performance-and-benchmarks.md) aporta la base. Una actualización ordinaria no vuelve a descargarlo ni a interpretar todo su CSV en el publicador. Para el BCE, `scripts/daily.ts` calcula las fechas TARGET pendientes desde el último cierre confirmado. Sin pendientes no consulta al proveedor.

- **Una sesión:** conserva el [ZIP diario](https://www.ecb.europa.eu/stats/eurofxref/eurofxref.zip) y contrasta los valores de ese día y del cierre anterior con el [XML reciente](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml). El XML de contraste no se añade al paquete.
- **Varias sesiones:** conserva el XML reciente íntegro y solo incorpora las sesiones pendientes. Si falta el cierre anterior o no está toda la secuencia, no completa filas por estimación ni cambia de fuente. Interviene el mantenedor.
- **Límite:** este control no detecta correcciones anteriores al solapamiento. Una revisión antigua requiere conciliar los originales por separado; no se sustituye la base en silencio.

Cada original posterior lleva en su nombre el corte y el SHA-256. El ZIP que los agrupa es de MundiFlux. El navegador verifica el histórico, el paquete, las huellas internas y el corte. La compilación diaria toma los extremos de la base del respaldo de software autenticado y comprueba el sello del resumen privado. Sin sello, reconstruye y coteja los extremos. La recuperación comprueba también los bytes de la base; evitar analizar el CSV no significa que se deje de verificar el respaldo.

1. **Preparar.** Leer estado de la última promoción, condiciones, calendario y catálogo fijado. Solo la primera carga autorizada puede carecer de edición anterior. Si en producción no se recupera la anterior, abortar; no interpretar pérdida de estado como instalación nueva.
2. **Capturar.** Programar después del cierre (BCE: 17:30 en `Europe/Berlin`, calendario TARGET). GET con límites de tiempo, bytes, entradas y tamaño descomprimido. Bloquear rutas externas y enlaces en ZIP, entidades externas XML, redirecciones no autorizadas, HTML y archivos parciales. Si se usa `304`, solo sirve con copia verificada y cobertura esperada; no actualiza la fecha del dato.
3. **Interpretar.** Validar columnas por nombre, escala y orientación. Admitir explícitamente el delimitador vacío final del BCE, invertir orden y comprobar unicidad, no inferir la moneda por posición. Conservar representación decimal original; no redondear al normalizar. Ninguna entrada del proveedor es código.
4. **Conciliar.** Diferencia ordenada contra la edición anterior: altas, modificaciones, bajas, cambios de estado, de esquema y de metodología. Duplicados incluso idénticos invalidan el candidato; una nueva lectura de los mismos bytes no es un duplicado en una serie. Comparar también con calendario y cobertura mínima de la primera importación. Bloquear pérdida de sesiones o monedas históricas sin transición documentada.
5. **Calificar.** Las reglas fuertes y los cambios no explicados detienen la promoción. Construir un informe legible con claves afectadas, valores anterior/nuevo, fuente, motivo y decisión. Una corrección aprobada invalida todos los intervalos afectados, no solo la última fecha.
6. **Materializar.** Reconstruir desde originales fijados, orden de columnas y fechas fijo, decimales finitos, serialización determinista. Validar el **resultado ya serializado** releyéndolo como cliente; comparar celdas contra la proyección esperada y ejecutar vectores de dominio. Sin cambio de contenido ni de método, no generar una edición por el mero paso del tiempo.

**Otros proveedores:** adoptar incrementos solo si el proveedor o volumen lo exige. Capturar desde una marca de modificación documentada con solapamiento que cubra la revisión ordinaria (TIC puede revisar un año, no bastan siete días). Paginar hasta recuento y fin comprobados, deduplicar entregas repetidas por huella y detectar páginas inconsistentes. No mover marca hasta confirmar promoción. Comparar instantánea completa periódica cuando se permita; si no, rotar intervalos cerrados y registrar la cobertura de reconciliación. Bajas requieren registro explícito o comparación autorizada, no inferirlas de una respuesta parcial.

### Calidad y ausencias

| Situación | Decisión |
|---|---|
| Fin de semana o festivo previsto | No crear fila ni cero, anotar calendario. El retorno entre sesiones lleva el intervalo real. |
| `N/A` antes de comenzar CNY, serie suspendida o dato no aplicable | Distinguir `not_started`, `suspended`, `not_applicable` en catálogo. Nunca cambiar pesos para ocultar la ausencia. |
| Sesión esperada ausente, archivo truncado, fecha futura no justificada, `NaN`, base invertida o valor FX no positivo | Rechazar. No interpolar, no recortar al mínimo disponible y publicar como si estuviera completo. Los tipos de interés, si se incorporan, sí pueden ser negativos. |
| Salto extremo | Marcar, preservar y investigar: p. ej., retorno absoluto >10 % o desviación >8 veces 1,4826 × MAD respecto a la mediana de 60 sesiones previas. Umbral de arranque a calibrar; sin ventana o con MAD cero queda la regla absoluta. No eliminar una crisis. |
| Revisión histórica o cambio de método | Cuarentena hasta cotejo con boletín/captura y explicación; admitir por huella y alcance, nunca deshabilitar controles globales. Para ruptura, nueva definición y segmentos visibles. |
| Precisión del productor | Mantener decimales de origen; al comparar proveedores no confundir distinta hora, media, escala o redondeo con arbitraje. No usar tolerancia para ocultar una revisión en origen. |

Distinguir en el cliente hueco, festivo, latencia, valor observado y no disponible. En frecuencia semanal o mensual consolidar al último cambio común del intervalo cerrado para rendimiento, o media si se estudia el nivel medio. Etiquetar incompleto el periodo en curso. No generar una observación financiera por cada cuadro de animación.

## 3. SDMX: reutilizar herramientas, no supuestos

[Estándar SDMX](https://sdmx.org/standards/) y [especificación REST](https://github.com/sdmx-twg/sdmx-rest/) consultados el 17-12-2026. Distinguir versión de estándar (incluida 3.1), servicio REST, serialización, flujo y DSD. La DSD describe dimensiones, orden, atributos y listas de códigos. Su versión no dice cuándo cambió una observación.

- **Hoy:** leer los originales ZIP y XML, sin SDK SDMX. Guardar metadatos suficientes para mapear a una clave EXR, pero no afirmar que se recibió un campo del API que el fichero no publica.
- **Con dos proveedores SDMX reales:** compartir resolución de flujo → DSD → listas, detección de deriva por huella, construcción ordenada de claves, lectura del formato coincidente y validación de unidad/estado. Guardar versiones resueltas, incluidas las que se descubrieron con `~`. Probar una respuesta pequeña por contrato.
- **Por proveedor:** autenticación, filtros, comodines, paginación, notificación asíncrona, límites, idiomas, horas y códigos. `CH` en BIS frente a `CHE` en FMI; `M.R.B.CH` no se traduce por sustitución de texto. JSON-stat de Eurostat no es SDMX-JSON. [Ejemplos reales](05a-api-evidence.md).

## 4. Publicación sin mezcla de ediciones

**En 1.0.0** se publica el sitio estático completo en una sola entrega. La página identifica el histórico y, si corresponde, las novedades. El navegador verifica las huellas antes de habilitar la comparación. Un enlace a otra edición puede dejar de funcionar; conservar respaldos privados no significa servir un archivo histórico público. Consulta el [procedimiento de publicación](desarrollo-y-publicacion.md#publicar-una-versión).

### Alternativa estudiada: manifiestos y versión puente

El diagrama, el protocolo y las opciones de persistencia siguientes pertenecen al diseño inicial. No se implementaron el puntero JSON, la promoción en dos pasos ni el objetivo de servir 90 ediciones.

```mermaid
stateDiagram-v2
  [*] --> Captura
  Captura --> Candidata: contrato válido
  Captura --> Cuarentena: fallo de entrada
  Candidata --> Cuarentena: diferencia sin justificar
  Candidata --> Preparada: validación y relectura
  Preparada --> Cuarentena: verificación o carga fallida
  Preparada --> Vigente: promoción de versión completa
  Vigente --> Restaurada: retirar edición observada como defectuosa
  Restaurada --> Vigente: nueva promoción verificada
  Cuarentena --> Captura: nueva captura o excepción específica aprobada
```

El diagrama describe la candidata. Mientras tanto **la edición vigente sigue sirviéndose**. Publicación lógica por manifiesto, no una transacción mundial entre redes.

- **Panel** `data/objects/<sha256>.json`: fechas ISO ascendentes `d`, matriz `q[fecha][moneda]` en unidades por EUR, sin columna EUR redundante. Columnas identificadas, orden y procedencia en manifiesto. Para el contrato definitivo preferir cotizaciones como cadenas decimales canónicas, no números JSON que hayan perdido el literal al analizarse. Convertir una vez a Float64 para índices y conservar coeficiente entero y escala para comparar productos exactos al ordenar. El [ensayo de ambas proyecciones](11-performance-and-benchmarks.md) excluye metadatos y controles del artefacto definitivo. Un objeto para MF11 salvo que crecimiento o derechos exijan otro formato. Si se particiona, identificar intervalo, dimensión y huella de cada fragmento. No elegir `latest` por fragmento.
- **Manifiesto** `data/editions/<sha256>.json`: `schema`, `method`, `basket`, `generator`, capturas autorizadas y su localizador, fechas de observación, publicación conocida o nula y captura, columnas y escalas, cobertura, recuentos, excepciones autorizadas, huellas y tamaños. El identificador es SHA-256 del JSON canónico UTF-8 **sin incluir su propia huella**, no de la compresión HTTP. Usar orden y serialización fijados (p. ej. [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)). Conservar instante original al regenerar la misma edición. No meter tiempo de reconstrucción en contenido determinista.
- **Puntero** `data/current.json`: identificador activo, anterior, generación de promoción y catálogo de estado acotado para las ediciones servidas. Registrar fuera de los objetos inmutables las retiradas y el límite de retención. Un enlace fijado revalida el estado, **no** adopta la edición activa. Mostrar por separado la fecha de datos y la última comprobación de estado. Revalidar (`Cache-Control: no-cache` + ETag); HTML igualmente. Solo archivos por huella admiten caché larga `immutable`. No persistir un 404 como respuesta definitiva. Versionar esquema mayor cuando la lectura cambie; rechazar mayores desconocidas, admitir adiciones menores no obligatorias. Código etiquetado, método y cesta tienen identidades diferentes de los datos.

### Protocolo propuesto de cambio y recuperación

1. **Un único promotor** para cambios de web y de datos, exclusión por entorno sin cancelar una promoción activa. Al entrar, releer la generación vigente y verificar que la candidata se comparó con ella; descartar o reconstruir si cambió. Exigir corte no decreciente salvo restauración deliberada. No permitir escritores paralelos por otra ruta. El orden de ejecución del planificador no es garantía de orden temporal.
2. **Preparar fuera de producción** la versión entera con archivos de la edición anterior, historial público dentro de retención, recursos web aún necesarios y puntero nuevo. En **dos pasos**: primero servir una versión puente con A y B autorizadas, manteniendo HTML y puntero de A. Comprobar disponibilidad de los objetos de B antes de activar HTML y puntero B. No escribir primero `current.json` en un directorio en uso. Verificar recuentos, huellas, compatibilidad web-datos, rutas, idioma, ausencia de salidas privadas y anterior recuperable. Archivar copia autorizada y comprobar que se lee **antes** de promover.
3. **Promover la versión como unidad** con un alojamiento que permita preparar y activar versiones completas; si no puede, no usarlo con este protocolo. Si se desconoce el resultado, inspeccionar generación y huellas servidas antes de otro intento. Mantener activos web de ambas versiones durante el cambio y, como objetivo, al menos siete días desde el último uso como versión vigente; para paneles y métodos rige la ventana de ediciones de abajo. La preparación reduce el riesgo, no prueba propagación mundial. Los nodos de CDN pueden diferir temporalmente. En almacenamiento de objetos futuro, cargar objetos inmutables, verificar y al final sustituir solo el puntero con precondición de generación/ETag en origen, no en caché.
4. **En el cliente:** fijar un manifiesto, validar su huella, compatibilidad y los objetos sobre bytes decodificados antes de exponer valores. No mezclar bloques. Con fallo conservar la edición válida ya en memoria o probar la anterior íntegra para vista actual y avisar. Si no existe, mostrar indisponibilidad. Para enlace fijado no sustituir por otra edición. El HTML debe contener fecha y aviso no dependiente del arranque de JS: si falla un módulo inicial, debe quedar visible que no se está viendo la consulta solicitada. Durante propagación una lectura nueva puede fallar: mejor no mostrar una cifra que mostrar otra.
5. **Confirmar** que la ruta pública sirve una edición internamente consistente, registrar promoción y solo entonces avanzar marcas. Si se descubre un error, restaurar mediante **nueva generación** con puntero a última válida y paquete completo compatible desde una copia independiente verificada, con el mismo proceso de solapamiento, invalidar el puntero, marcar retirada y explicar alcance. No mutar objetos ya direccionados; un hash protege contra alteración accidental, no contra un promotor comprometido o un error económico verosímil. [Modelo de amenaza](10-security-and-quality.md).

### Alternativas de persistencia y reconstrucción

| Lugar | Utilidad | Decisión |
|---|---|---|
| Git del producto | Código, método, esquemas, casos sintéticos pequeños y decisiones. | No acumular ZIP diarios, históricos generados, ni credenciales en el historial de clones. |
| Otro Git | Separa revisiones y acceso, pero el historial binario sigue creciendo. | No crear otro repositorio solo para emular almacenamiento. |
| [Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) | Hasta 1 000 archivos, cada uno <2 GiB por entrega. [Inmutabilidad opcional](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases). | Posibles paquetes de investigación versionados en hitos, con derechos claros. No origen de producción ni depósito indiscriminado de copias diarias. |
| Artefacto estático | Distribución sencilla y sustitución completa. | Conservar como objetivo las últimas 90 ediciones válidas y al menos la anterior compatible en cada versión. ~14 MB gzip para 90 paneles del ensayo sin deduplicar. Revalidar tamaño al cambiar la representación. No confundir con copia de seguridad. |
| Almacenamiento de objetos | Objetos por huella, retención independiente del sitio, coste y alta aparte. | Para ejecución desatendida con archivo duradero, contenedor privado compatible con S3 y copia independiente. No asumir versionado nativo. [Coste y alternativa sin alta](12-infrastructure-and-costs.md). |

**Propuesta de arranque:** conservar originales, índice de capturas y manifiestos en directorio de archivo del operador con copia independiente; promoción manual desde ahí para el ensayo. Para automatización alojada, acordar almacenamiento duradero accesible por el trabajo (o ejecutar el mismo lote en infraestructura existente con volumen respaldado). El disco efímero de CI, sus cachés y los despliegues históricos del CDN no bastan. Sin este requisito no prometer conservación automática. Retención sujeta a la licencia; si no se permite, no habilitar esa fuente para la función de reproducción.

**Alcance de los enlaces:** mejor esfuerzo, no permanencia. Objetivo de 90 ediciones, no 90 días; mantener un lector compatible con su esquema, método y reglas de redondeo o indicar incompatibilidad. Distinguir retirada explícita, expiración por retención, método incompatible y estado temporalmente inaccesible. Ante estado no verificable, no presentar como validado un enlace fijado, aunque haya un objeto en caché. La retirada no borra descargas de terceros ni asegura invalidación instantánea. No publicar aquello que exija esa garantía.

Restauración: conservar también HTML, lector y dependencias compiladas, no solo el panel. Probar por separado retorno rápido al paquete respaldado y reconstrucción limpia: seleccionar edición conocida, recuperar capturas y metadatos por huella, fijar código, bloqueo, zona, catálogo y método, regenerar, verificar huellas, ensayar sirviendo la salida sin red a los productores y solo entonces promover. Si falta el original, descargar hoy genera **otro** corte; no fabricar la edición perdida. Repetir simulacro trimestral y tras migración. Objetivos propuestos: cero ediciones promovidas sin copia comprobada y restauración en una jornada de operador; no son SLA.

### Recuperar una edición diaria

1. Identifica en GitHub Deployments el éxito de producción que corresponde al sitio servido. En `Produccion/` busca `<etiqueta>/MundiFlux-<etiqueta>.zip` y, para un corte diario, `<clave>/MundiFlux-<clave>.zip`. La clave es `<etiqueta>-AAAA-MM-DD-<SHA-256 del respaldo>`. No uses la fecha del fichero para elegirlos.
2. Antes de abrir la diferencia coteja su SHA-256 con `payload.archive_sha256` del despliegue. Su `BASE.sha256` debe coincidir con los bytes del respaldo completo. Guarda también la huella del despliegue de software. Si falla una comprobación, detente.
3. `restoreEdition(diferencia, base)` de `scripts/difference.ts` devuelve el mapa `files` según `SHA256SUMS` y, por separado, `markets` si la versión lo incluye. Para recuperar solo el software, usa `restoreEdition(base)`. No se necesita el día anterior. Sirve únicamente `files` en un directorio nuevo; nunca los ZIP privados, `MF11.json` ni `markets.json`.
4. Si hay proyecciones, valídalas con `decodeMarkets` de `scripts/marketFiles.ts` antes de usar `writeMarketFiles` en una copia limpia. `jointEdition` de `scripts/edition.ts` combina la huella de Divisas, un salto de línea y la huella de las proyecciones mediante SHA-256. Debe coincidir con `payload.edition` y el marcador `mundiflux-edition` en ambas páginas de Divisas. La fecha BCE por sí sola no distingue revisiones.
5. Comprueba ambos idiomas, fecha, versión, descargas y huellas antes de restaurar. Conserva la base de cada versión, la edición vigente y una recuperación comprobada. No borres una copia por antigüedad ni confundas una copia local con sincronización remota acreditada.

## 5. Operación mínima

### Ciclo diario del BCE

El [publicador](desarrollo-y-publicacion.md#trasladar-el-publicador-a-otra-máquina) ejecuta un ciclo con `pnpm run daily` y termina. El programador y el almacén de copias pueden cambiar de máquina. Cloudflare Pages recibe el sitio estático completo cuando cambia la edición verificada, tanto por una sesión de Divisas como por una revisión de Capital o Liquidez.

En `v1.0.1`, el [publicador de Actions](desarrollo-y-publicacion.md#publicador-de-github-actions) reconstruye el estado en cada ejecución desde el [archivo privado](archivo-de-produccion.md). La base de software se identifica por su SHA-256 en GitHub Deployments. La diferencia de un día se identifica por su propio registro e incluye la huella de la base en `BASE.sha256`. Se verifican ambos almacenes antes de desplegar. Conserva las copias históricas previas al traslado: iniciar el archivo remoto con la versión activa no las migra.

Desde `v0.1.0`, la [configuración local](desarrollo-y-publicacion.md#programación-de-usuario-en-linux) utiliza un temporizador de usuario de `systemd` a las **17:30 de Berlín** y una carpeta privada de Nextcloud. Son elecciones del operador, no dependencias del programa. Con `Persistent=true` y sin sesión permanente, una cita perdida mientras el equipo está apagado o la sesión cerrada se recupera al volver a activar el temporizador. Esto no reintenta un servicio que sí arrancó y falló.

```mermaid
---
title: MundiFlux · actualización diaria del BCE
---
sequenceDiagram
  actor p_timer as Programador
  participant p_app as Publicador MundiFlux
  participant p_git as GitHub Deployments
  participant p_ecb as BCE
  participant p_copy as Almacén de respaldos
  participant p_pages as Cloudflare Pages
  p_timer->>p_app: 17:30 Berlín o al recuperar una ejecución omitida
  activate p_app
  p_app->>p_git: Consulta la edición confirmada
  activate p_git
  p_app->>p_pages: Comprueba qué entrega sigue activa
  activate p_pages
  p_app->>p_app: Calcula las sesiones pendientes. Si no hay, termina.
  opt Solo si hay sesiones pendientes
  p_app->>p_ecb: Pide el día o recupera las fechas que faltan
  activate p_ecb
  p_ecb-->>p_app: Originales del BCE
  deactivate p_ecb
  p_app->>p_app: Valida fechas, cotizaciones y huellas#59; si falla, no sube
  p_app->>p_copy: Guarda y comprueba la diferencia sobre la base
  activate p_copy
  deactivate p_copy
  p_app->>p_git: Registra el intento de publicación
  activate p_git
  p_app->>p_pages: Revalida el destino y sube la edición estática
  activate p_pages
  p_app->>p_pages: Verifica la web por HTTPS
  activate p_pages
  deactivate p_pages
  deactivate p_pages
  deactivate p_pages
  p_app->>p_git: Registra el resultado de la comprobación
  activate p_git
  deactivate p_app
  deactivate p_git
  deactivate p_git
  deactivate p_git
  end
```

### Registro y avisos

La [vigilancia de producción](vigilancia.md) comprueba el horario y las páginas servidas sin consultar datos privados. Usa las notificaciones de GitHub, no un canal independiente de ese proveedor.

En la configuración local, GitHub Deployments registra las entregas y el servicio de usuario registra sus ejecuciones. El aviso de fallo depende de que el servicio arranque. Los siguientes criterios de supervisión son objetivos, no garantías del temporizador.

Registrar por ejecución: identificador, fuentes, códigos HTTP, duración, bytes, filas esperadas/recibidas, diferencias, anomalías, versión, estado de promoción y fecha más reciente; sin material privado. Un error transitorio de red o 429 respeta `Retry-After` y el presupuesto del lote; un 403, cambio de formato o restricción legal detiene la ruta. No sortear bloqueos. Notificar fallos y permitir reejecución manual idempotente.

Si pasa la hora de control de una sesión esperada sin nuevos datos, indicar retraso; tras dos sesiones avisar como incidencia y exigir revisión por el mantenedor el siguiente día hábil. Un anuncio de suspensión (precedente: RUB en el [BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)) escala de inmediato: congelar MF11 y decidir si cerrar la serie o proponer otra identidad de cesta. Una descarga exitosa sin una sesión común nueva no rejuvenece el dato. Recalcular antigüedad en el navegador con el calendario, no con el HTML generado hace días. El propio trabajo no puede avisar si nunca se ejecuta: comprobar por un segundo mecanismo independiente o revisión explícita de operador durante el piloto. [Riesgo del cron](12-infrastructure-and-costs.md).
