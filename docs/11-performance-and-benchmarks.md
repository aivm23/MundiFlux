# 11 · ¿Cabe un observatorio FX en el navegador?

**Sí para las once monedas y la serie diaria ensayada.** El panel común comprimido ocupó 154 823 bytes con números y **159 840 bytes preservando decimales como texto**, sin metadatos. Esta proyección experimental no es el archivo que descarga el explorador. Consulta las [mediciones del sitio 1.0.0](auditoria-divisas-1.0.0.md#rendimiento-en-este-equipo). El coste que crece antes es dibujar todas las series o calcular todas las correlaciones, no cambiar de numerario. Para 200 × 50 años no enviaría todo al abrir la página.

Consulta y medidas: **17 de diciembre de 2026 UTC**. Un equipo Linux x86-64, Intel Core Ultra 7 165U, 14 CPU lógicas en el sistema, navegador integrado (UA AppleWebKit/605.1.15, 8 hilos expuestos), pestaña oculta, origen local vacío. Sin instalar herramientas. No es un móvil ni una prueba del producto. **M** = medición; **E** = estimación; **P** = presupuesto propuesto.

## M · Datos de verdad

[ZIP histórico del BCE](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip), 645 319 B; SHA-256 `99dded810d7bd34480b8bdef89dd15d4a3df3060b277e33053b67cd921eaa553`. 7 160 fechas únicas ordenables, del 04-01-1999 al 17-12-2026. Al exigir simultaneidad de las diez cotizaciones y tomar EUR como identidad quedaron 5 561 sesiones sin huecos respecto a las filas del BCE desde el 01-04-2005. No demuestra que el proveedor nunca omitiera una sesión esperada. [Protocolo y procedencia](05-data-sources.md).

| Últimas sesiones comunes | JSON compacto con fechas (B) | gzip 6 (B) |
|---:|---:|---:|
| 256 | 22 002 | 7 209 |
| 2 560 | 219 554 | 71 936 |
| 5 561 | 471 258 | 154 823 |

Medida en memoria con Python 3.14.10. Después de la revisión independiente se repitió la proyección de las 5 561 sesiones en el mismo corte con cadenas decimales de la fuente: **582 380 B, 159 840 B gzip**. Se preserva el literal y se verificó la equivalencia de la conversión a Float64 en 55 610 celdas. El sobrecoste comprimido de 5 017 B (+3,24 %) justifica conservar la precisión de entrada para determinar empates. No incluye etiquetas de edición, máscara de calidad, índices, HTTP ni costes de partición. Probar compresión real en el host: gzip local no garantiza el mismo resultado en CDN. La comparación con el ZIP no mide superioridad del formato: cambian las columnas y el intervalo.

## M · Añadir la sesión del 18 de diciembre de 2026

Ensayo de dos ediciones restauradas en HTTP local, con Chromium sin interceptar solicitudes. Tras aparecer el gráfico y cargar las fuentes, se sumó `transferSize` de navegación y recursos del mismo origen. La base mantuvo su URL; la consulta del documento cambió para obtener el HTML nuevo porque el servidor de prueba no aplicaba las cabeceras de Pages.

| Visita | Total transferido (B) | Histórico transferido (B) | Novedades transferidas (B) |
|---|---:|---:|---:|
| 17/12, contexto nuevo | 922 412 | 645 619 | — |
| 18/12, mismo contexto | 13 915 | 0 | 915 |
| 18/12, contexto nuevo | 924 418 | 645 619 | 915 |

Los cuerpos de los ZIP eran de 645 319 y 615 B. Las cifras de transferencia incluyen la estimación de cabeceras del navegador. Este ensayo local comprobó la reutilización del histórico, **no** la revalidación del mismo documento ni el rendimiento de Cloudflare.

El publicador obtuvo un original diario de 395 B y un XML de contraste de 70 564 B. Solo el primero entró en las novedades. La recuperación local reconstruyó los 41 archivos usando una diferencia de 13 467 B sobre una copia de software de 833 580 B. El tamaño del primer diferencial no predice el del siguiente: el paquete de originales es acumulativo.

**Medición en producción.** Con la versión `v0.1.0-beta.3`, Chromium abrió [la misma URL](https://mundiflux.com/es/fx/) antes y después de la primera actualización, sin interceptar peticiones. El perfil que había visitado la edición del 17/12/2026 recibió el documento del 18/12 con `no-cache, no-transform` (13 000 B) y las novedades (915 B), sin retransmitir el histórico. En total, 13 915 B frente a 924 418 B en un perfil nuevo ese mismo día. Es una observación puntual con la base aún en caché, no una garantía de ahorro en cualquier dispositivo.

El ZIP original del día ocupó 395 B. El paquete público de novedades ocupó 615 B. El respaldo privado diferencial de 13 473 B permitió reconstruir los 41 archivos con el respaldo fijo de 833 582 B. Las copias privadas no forman parte de la descarga del navegador.

## M · Sensibilidad al volumen

Datos sintéticos deterministas; un valor fijo y paseos multiplicativos, cinco decimales, sin nulos ni fechas. gzip nivel 6 en Node 26.13.0, tiempos en el navegador, **no en Node**. Dos pasadas de calentamiento, mediana de nueve ejecuciones por dimensión en orden ascendente. Se excluyen generación, descarga, descompresión y reserva de los dos vectores. La última columna divide un lote de 100 matrices por 100; no es correlación. 0 ms significa bajo la resolución observada (~1 ms por lote), no trabajo gratis.

| n × sesiones | JSON (B) | gzip (B) | Análisis JSON (ms) | Índices de todas las fechas (ms) | Una matriz de cambios (ms) |
|---|---:|---:|---:|---:|---:|
| 10 × 2 520 | 188 975 | 66 842 | 1 | <1 | <0,01 |
| 11 × 5 561 | 460 866 | 166 672 | 2 | 2 | <0,01 |
| 30 × 6 300 | 1 466 391 | 562 685 | 4 | 4 | 0,01 |
| 100 × 12 600 | 10 044 723 | 4 217 412 | 31 | 17 | 0,04 |
| 200 × 12 600 | 21 131 151 | 9 022 781 | 52 | 34 | 0,17 |

**Trabajo gráfico aislado**, 960 × 360, tres calentamientos y 15 muestras; mediana / máximo en ms. Mismas coordenadas, rutas SVG precalculadas + creación + `getBBox` frente a llamadas Canvas 2D + lectura de un píxel. Son costes parciales **no equivalentes**: SVG no fuerza pintura final, Canvas puede forzar sincronización; no se ha medido composición, etiquetas, accesibilidad, FPS ni latencia del puntero.

| Líneas × vértices | SVG | Canvas |
|---|---:|---:|
| 3 × 1 000 | 1 / 1 | 5 / 9 |
| 3 × 5 561 | 5 / 7 | 16 / 28 |
| 11 × 5 561 | 16 / 17 | 37 / 46 |

No se deduce que SVG gane siempre. Se deduce que reconstruir once trayectorias en cada movimiento ya puede consumir los 16,7 ms de un fotograma a 60 Hz **antes** de pintarlo. Mantener trayectorias y mover solo el cursor. Renderizar una ruta por línea, no un nodo por punto.

## E · Modelo extensible

Aproximación de sesiones por año: 252/52/12 (no sustituye al calendario). Para cualquier fila y columna: observaciones = monedas × periodos; con varios indicadores sumar por serie según frecuencia y cobertura. Usar unos **8,5 B JSON y 3,5 B gzip por celda** para dimensionar series densas similares; añadir ~13 B JSON por fecha y cabeceras. La compresión varía con entropía, precisión y nulos. MB decimales.

| Años / frecuencia | Periodos | 10 monedas | 30 | 100 | 200 |
|---|---:|---:|---:|---:|---:|
| 10 / diaria | 2520 | 25200 | 75600 | 252000 | 504000 |
| 10 / semanal | 520 | 5200 | 15600 | 52000 | 104000 |
| 10 / mensual | 120 | 1200 | 3600 | 12000 | 24000 |
| 25 / diaria | 6300 | 63000 | 189000 | 630000 | 1260000 |
| 25 / semanal | 1300 | 13000 | 39000 | 130000 | 260000 |
| 25 / mensual | 300 | 3000 | 9000 | 30000 | 60000 |
| 50 / diaria | 12600 | 126000 | 378000 | 1260000 | 2520000 |
| 50 / semanal | 2600 | 26000 | 78000 | 260000 | 520000 |
| 50 / mensual | 600 | 6000 | 18000 | 60000 | 120000 |

| n, diario 50 años | JSON / gzip (MB aprox., sin fechas) | Solo valores Float64 (MB) | Tres vectores densos (MB) | Pares únicos | Todos los pares × historia Float64 (MB) |
|---|---:|---:|---:|---:|---:|
| 10 | 1,07 / 0,44 | 1,008 | 3,024 | 45 | 4,54 |
| 30 | 3,21 / 1,32 | 3,024 | 9,072 | 435 | 43,85 |
| 100 | 10,71 / 4,41 | 10,080 | 30,240 | 4 950 | 498,96 |
| 200 | 21,42 / 8,82 | 20,160 | 60,480 | 19 900 | 2 005,92 |

Para 200, sumar una matriz instantánea Float64 de 320 kB y una máscara de un bit por celda (~315 kB). No confundir vectores con el pico real: texto, objetos analizados, copia al trabajador, motor gráfico y recolector coexisten. Con 21 MB de texto (21–42 MB en memoria), otros ~20 MB de valores analizados y 60 MB tipados se pueden superar 100 MB **sin** dibujar. Hipótesis de capacidad, no perfil de heap. Para 200 economías × 20 indicadores mensuales × 50 años: 2,4 M de valores, 19,2 MB Float64, ~8,4 MB gzip; descargar solo indicador y segmento visibles.

Un índice completo cuesta O(nT); una matriz puntual O(n²). Una correlación final de 60 retornos por pareja para 200 requiere 1 194 000 productos cruzados, más medias y varianzas; repetir de cero para todas las ventanas ronda 15 000 millones. Sumas deslizantes reducen a O(n²T), pero aún son ~250 millones de pares-fecha. Recalcular por bloques para controlar cancelación, no transferir esa historia al cliente. Estimar *tiempo* con un ensayo de correlación antes de ofrecerla; la matriz de cocientes no sirve como sustituto.

## E/P · Presupuesto operativo

- **P:** HTML, fuentes del sistema, CSS y JS iniciales ≤220 kB comprimidos en conjunto (JS ≤150 kB); datos y manifiestos ≤200 kB en el recorrido principal. Un panel inicial completo es más simple que cien peticiones. Si solo se pudiera distribuir el ZIP sin alterar, 645 319 B excederían el presupuesto de datos por más de tres veces: replantear el recorrido o el presupuesto, no dar por válida esta prueba. Repetir con el formato autorizado y todos los metadatos. Comparar transferido y descomprimido.
- **E:** 420 kB × 8 / 10 Mbit/s = 336 ms de transferencia; a 1,5 Mbit/s, 2,24 s. Con tres viajes críticos a 80/180 ms y 100/300 ms de CPU presupuestada: ~0,68/3,08 s hasta uso, sin conexión inicial, pérdidas ni cola. Pintar explicación y controles antes del panel. No son medidas de LCP. [Ancho de banda mensual](12-infrastructure-and-costs.md).
- **P:** p75 LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1 por tipo de dispositivo según [Web Vitals](https://web.dev/articles/vitals). En laboratorio no declarar percentiles de campo. p95 del cursor a cambio visible <100 ms en móvil de referencia, coste propio por cuadro <8 ms a 60 Hz o <16 ms a 30 Hz. Sin movimiento obligatorio.
- **Orden:** seleccionar columnas y rango → resumir por píxel conservando primero, mínimo, máximo y último en orden cronológico, cortes y extremos → memorizar por edición, medida, base y ancho → virtualizar matrices grandes con alternativa tabular paginada → trabajador con buffers transferibles si una tarea supera 50 ms → considerar Canvas o GPU solo si las trazas muestran que pintar domina. Para frecuencia inferior, último dato común o media según pregunta; nunca calcular volatilidad diaria sobre datos dibujados.
- **Antes de lanzar:** repetir en móvil Android de gama media y Safari iOS, Firefox y Chromium de escritorio, frío y caliente, pestaña visible, al menos 30 recorridos de abrir, seleccionar, arrastrar, compartir. Registrar modelo, versión, red, p50/p95, memoria máxima, tareas largas y fotogramas perdidos. Desglosar transferencia, verificación de huellas, lectura decimal, hidratación, dibujo e interacción. Si el panel supera presupuesto, dividir por intervalos cerrados y cola, no cargar el módulo histórico completo de cada indicador.

## Reproducción aislada

Ejecutar los fragmentos por separado. El ZIP cambia: comparar primero la huella y los extremos; si difieren, registrar otro corte, no esperar bytes idénticos. Las tasas y los cálculos de ejemplo son elaboración propia a partir del BCE. No son un importador de producción.

<details>
<summary>Python estándar: cobertura, compresión, ejemplos y comprobación de cocientes</summary>

```python
from urllib.request import urlopen
import csv, io, zipfile, hashlib, math, json, gzip, statistics
b = urlopen("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip", timeout=20).read(2000000)
print("ZIP", len(b), hashlib.sha256(b).hexdigest())
z = zipfile.ZipFile(io.BytesIO(b))
assert len(z.infolist()) == 1 and z.infolist()[0].file_size < 10_000_000
R = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]))))[::-1]
C = "USD CHF GBP JPY CNY CAD AUD NZD SEK NOK".split()
D = [r["Date"] for r in R]
assert D == sorted(set(D))
for c in C + "MXN PLN KRW SGD BRL ZAR INR".split():
    valid = [r["Date"] for r in R if r[c] not in ("", "N/A")]
    print(c, min(valid), max(valid), len(D)-len(valid))
X = {r["Date"]:[float(r[c]) for c in C] for r in R
     if all(r[c] not in ("", "N/A") for c in C)}
assert all(math.isfinite(v) and v>0 for row in X.values() for v in row)
print(len(D), min(D), max(D), len(X), min(X))
for n in [256, 2560, len(X)]:
    rows = list(X.items())[-n:]
    raw = json.dumps({"d":[d for d,_ in rows],"q":[q for _,q in rows]},
                     separators=(",",":")).encode()
    print(n, len(raw), len(gzip.compress(raw, compresslevel=6)))
for a,t in [("2024-01-02","2024-01-03"),("2014-01-02","2024-01-02"),
            ("2015-01-14","2015-01-15")]:
    y = [0]+[math.log(x/v) for x,v in zip(X[a],X[t])]
    m = statistics.mean(y)
    idx = [100*math.exp(u-m) for u in y]
    print(a,t,dict(zip(["EUR"]+C,idx)), "CHF vs EUR", math.expm1(y[2]),
          "USD vs CHF",X[a][1]/X[a][0], "CHF wins",sum(y[2]>r for r in y))
    for i in range(11):
        for j in range(11):
            assert math.isclose(idx[i]/idx[j], math.exp(y[i]-y[j]),rel_tol=1e-12)
```

</details>

<details>
<summary>Python estándar: comparación con representación decimal de origen</summary>

Usar las variables del primer bloque y el mismo corte:

```python
assert hashlib.sha256(b).hexdigest() == '99dded810d7bd34480b8bdef89dd15d4a3df3060b277e33053b67cd921eaa553'
text_panel = {"d":list(X),"q":[[r[c] for c in C] for r in R if r["Date"] in X]}
body = json.dumps(text_panel, separators=(",",":")).encode()
print("decimal strings",len(body),len(gzip.compress(body,compresslevel=6)))
assert all(list(map(float, q))==X[d] for d,q in zip(text_panel["d"],text_panel["q"]))
```

</details>

<details>
<summary>Python estándar: control independiente sobre el mismo corte</summary>

Ejecutar tras el bloque Python anterior. Se repitió la lectura cotejando la huella. Los 44 niveles (cuatro intervalos por once monedas) coincidieron con error relativo dentro de 10⁻¹². El oráculo vuelve a leer los decimales del CSV y usa el producto de cruces, sin centrar logaritmos. Esto contrasta la aritmética de la propuesta, no certifica la exactitud económica de cada observación del BCE ni un motor aún inexistente. Para otra captura, conservar el resultado de la comprobación de huella como diferencia de edición, no como fallo del índice.

```python
from decimal import Decimal as Dec, getcontext
getcontext().prec = 50
assert hashlib.sha256(b).hexdigest() == '99dded810d7bd34480b8bdef89dd15d4a3df3060b277e33053b67cd921eaa553'
Q = {r["Date"]:[Dec(1)]+[Dec(r[c]) for c in C] for r in R if r["Date"] in X}
currencies = ["EUR"] + C
for start,end in [("2016-12-17","2026-12-17"), ("2014-01-02","2024-01-02"),
                  ("2015-01-14","2015-01-15"), ("2024-01-02","2024-01-03")]:
    a = max(d for d in Q if d<=start)
    u,v = Q[a],Q[end]
    n = len(u)
    scores = []
    logs = [math.log(float(x)/float(y)) for x,y in zip(u,v)]
    for i,code in enumerate(currencies):
        factors = [v[j]*u[i]/(v[i]*u[j]) for j in range(n)]
        other = math.prod(factors)**(Dec(1)/n)
        as_log = math.exp(logs[i]-statistics.mean(logs))
        assert math.isclose(float(other),as_log,rel_tol=1e-12)
        scores.append((round(other*100,6),code,sum(f>1 for f in factors)))
    print(a,end,sorted(scores,reverse=True))
```

</details>

<details>
<summary>JavaScript: pegar cada expresión en una pestaña vacía, sin extensiones, y anotar motor y visibilidad</summary>

```js
(()=>{
function sample(n,t) {
  let k=42
  const p=Array.from({length:n},(_,i)=>1+i/10)
  return JSON.stringify(Array.from({length:t},()=>p.map((v,i)=>{
    k=(Math.imul(k,1664525)+1013904223)>>>0
    p[i]=i ? v*Math.exp((k/2**32-.5)*.012) : 1
    return +p[i].toFixed(5)
  })))
}
const out=[navigator.userAgent,navigator.hardwareConcurrency,document.visibilityState]
for(const [n,t] of [[10,2520],[11,5561],[30,6300],[100,12600],[200,12600]]) {
  const text=sample(n,t), times=[]
  const a=new Float64Array(n*t), m=new Float64Array(n*n)
  for(let run=-2;run<9;run++){
    const start=performance.now(), q=JSON.parse(text), parsed=performance.now()
    for(let d=0;d<t;d++){
      let sum=0
      for(let i=0;i<n;i++) sum+=(a[d*n+i]=Math.log(q[0][i]/q[d][i]))
      for(let i=0;i<n;i++) a[d*n+i]=100*Math.exp(a[d*n+i]-sum/n)
    }
    const end=performance.now()
    for(let r=0;r<100;r++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)
      m[i*n+j]=a[(t-1-r)*n+i]/a[(t-1-r)*n+j]-1
    if(run>=0) times.push([parsed-start,end-parsed,(performance.now()-end)/100])
  }
  out.push([n,t,text.length,...[0,1,2].map(j=>times.map(row=>row[j]).sort((x,y)=>x-y)[4]),m[1]])
}
return out
})()
```

Para los tamaños, copiar la función local `sample` anterior en Node (CommonJS) y ejecutar:

```js
for (const [n,t] of [[10,2520],[11,5561],[30,6300],[100,12600],[200,12600]]) {
 const s=sample(n,t); console.log(n,t,s.length,require("node:zlib").gzipSync(s,{level:6}).length)
}
```

La prueba gráfica reemplaza el cuerpo del documento: **solo en una página vacía y desechable**.

```js
(()=>{
  const ns='http://www.w3.org/2000/svg', result=[]
  for(const [n,t] of [[3,1000],[3,5561],[11,5561]]){
    const paths=Array.from({length:n},(_,i)=>Array.from({length:t},(_,k)=>
      [Math.round(960*k/(t-1)),180+Math.round(120*Math.sin(k/40+i))]))
    const lines=paths.map(p=>'M'+p.join('L'))
    for(const mode of ['svg','canvas']){
      const ms=[]
      for(let k=-3;k<15;k++){
        const start=performance.now()
        if(mode==='svg'){
          const s=document.createElementNS(ns,'svg')
          s.setAttribute('width',960);s.setAttribute('height',360)
          document.body.replaceChildren(s)
          for(const d of lines){
            const p=document.createElementNS(ns,'path')
            p.setAttribute('fill','none');p.setAttribute('stroke','black')
            p.setAttribute('d',d);s.append(p)
          }
          if(s.getBBox().width<959) throw Error('svg')
        }else{
          const c=document.createElement('canvas')
          c.width=960;c.height=360;document.body.replaceChildren(c)
          const ctx=c.getContext('2d')
          for(const p of paths){
            ctx.beginPath()
            for(const [x,y] of p)ctx.lineTo(x,y)
            ctx.stroke()
          }
          ctx.getImageData(0,0,1,1)
        }
        if(k>=0)ms.push(performance.now()-start)
      }
      const sorted=ms.sort((a,b)=>a-b)
      result.push([mode,n,t,sorted[7],sorted[14]])
    }
  }
  document.body.replaceChildren()
  return result
})()
```

</details>
