# 15 · Qué invalidaría la propuesta

**El mayor riesgo no es que falte una base de datos.** Es servir una cifra creíble con significado, vigencia, derechos o procedencia equivocados. Evaluación cualitativa al 17-12-2026, no probabilidades calculadas. P0 bloquea el lanzamiento afectado, P1 exige control y seguimiento, P2 condiciona una ampliación. El mantenedor es responsable operativo; las cuestiones de derechos y límites de gasto requieren decisión del titular.

| Prioridad y riesgo | Señal o contraejemplo | Prevención, respuesta y prueba de salida |
|---|---|---|
| P0 · Permiso insuficiente | La API permite descargar, pero sus términos impiden guardar o revender. El aviso web y la norma estadística del BCE tratan de forma distinta las modificaciones. | [Ficha por uso](05-data-sources.md). Aclarar panel, derivados, archivo y exportación. Sin resolución, detener esa distribución y ensayar con datos sintéticos. No crear un proxy para eludirla. |
| P0 · Inversión del significado | La gráfica llama «fuerza USD» a dólares por euro crecientes, o «flujo» a una subida. | [Identidades y lenguaje](07-financial-methodology.md), oráculo independiente y prueba de lectura. Retirar edición o texto defectuoso y publicar corrección trazable. |
| P0 · Datos válidos en apariencia | HTTP 200 con cero observaciones, calendario incompleto, delimitador final, columna a escala 100. | Validar semántica, cobertura y diferencias antes de promover. Rechazar a cuarentena sin sustituir el anterior. [Casos observados](05a-api-evidence.md). |
| P0 · Mezcla de versiones | Puntero nuevo con objeto 404 en otro nodo, lote antiguo termina después del nuevo o rollback pierde archivos. | [Protocolo de edición](06-data-engineering.md): un promotor, huellas y retención, comprobación de generación, fallo cerrado. Ensayar la carrera y el retorno a la edición anterior. |
| P0 · Pérdida del archivo | Solo se conservaron el último ZIP y los artefactos temporales de CI. No se puede reproducir una revisión sustituida. | Archivo duradero y copia independiente autorizados, restauración probada sin contactar al productor. No anunciar reproducción previa a la primera captura. |
| P0 · Compromiso del publicador | Web, manifiesto y datos alterados a la vez pueden tener hashes internamente coherentes. | [Separación de privilegios](10-security-and-quality.md), procedencia y copia fuera de la autoridad de despliegue. Aislar promoción, revocar acceso afectado y restaurar desde origen verificado. |
| P1 · Falta de actualización | 503 del BCE, 403 de una fuente, cron desactivado, ausencia de CNY futura o día festivo nuevo. | Aviso de antigüedad en cliente, monitor independiente, calendario fijado y procedimiento manual. Mantener edición completa fechada; una baja estructural exige nueva cesta. |
| P1 · Falsa certeza histórica | Usar IPC posterior a la observación o pesos comerciales calculados con un año futuro. | Ediciones y fechas de disponibilidad separadas. Etiquetar retrospectivo, restringir consultas a fecha de conocimiento. No vender como simulación histórica verificable. |
| P1 · Inclusión y rendimiento | El arrastre se bloquea en móvil o el color es el único indicador. | Presupuestos y pruebas en dispositivo, tabla equivalente y reducción de trazos. No extrapolar [micropruebas](11-performance-and-benchmarks.md) a dispositivos no ensayados. |
| P1 · Coste o dependencia de un proveedor | Cambios de tarifa, cuota compartida, falta de DNS transferible o restricción sobre descargas. | [Umbrales y salida](12-infrastructure-and-costs.md). Directorio portable y copia separada. Revisar antes de habilitar facturación. |
| P1 · Privacidad | Compartir una exposición privada en URL, telemetría o registros. | Lista cerrada de parámetros públicos. No recoger portafolios ni identificadores, informar sobre datos técnicos del alojamiento. |
| P2 · Expansión prematura | Segundo runtime, grafo mundial o infraestructura PRO sin fuente o consumidor. | [Criterios por hito](14-mvp-and-roadmap.md). Exigir evidencia del problema; rechazar el módulo y mantener FX operativo de forma independiente. |

## Dictamen crítico independiente

Una revisión separada del diseño y de las fuentes primarias **mantuvo el modelo estático para MF11**, pero no avaló la redistribución pública, la publicación desatendida ni la permanencia de los enlaces. Estas son las objeciones y los cambios incorporados al plan; no son verificaciones de un servicio en funcionamiento.

| Objeción | Resolución propuesta o evidencia | Límite restante |
|---|---|---|
| El formato pequeño podría no ser el autorizado. | Decidir derechos por artefacto y medir la versión autorizada. El ZIP superaría el presupuesto. | Falta criterio jurídico. |
| Una activación de host no es una sesión atómica. | Versión puente, solapamiento, aviso antes de hidratar y recuperación desde paquete completo. | Probar A→B y B→A con rutas solo de activos en el host seleccionado. |
| Un hash antiguo no demuestra vigencia ni reproduce el método. | Estado revalidable fuera de objetos, compatibilidad de lector y método, ventana objetivo, enlaces de mejor esfuerzo. | Una copia descargada no se puede retirar a distancia. |
| Una suspensión estructural no se arregla reintentando. | Distinguir retraso de cese y activar decisión del operador. Confirmar disponibilidad después de promover. | No se puede garantizar la continuidad infinita de MF11. |
| Los empates decimales pueden cambiar por representación binaria. | Comparar productos exactos; [medición](11-performance-and-benchmarks.md) del coste de preservar decimales y nuevos casos de signo real en [10](10-security-and-quality.md). | Pendiente prueba del motor productivo, no construido. |
| Laboratorio y tráfico supuesto no prueban experiencia ni factura. | Incorporar recorridos móviles completos, costes de versión puente, robots, recuperación y redondeo de cuotas. | Faltan mediciones del producto y condiciones del alta efectiva. |

## Experimentos que pueden cambiar la elección

- **Legal:** pedir un criterio sobre el caso exacto, no «¿es gratis?»: copiar datos diarios, conservar originales, generar JSON con metadatos, mostrar índices propios, archivar y exportar, y reutilizar en contexto de pago. Cada respuesta puede ser distinta. No se ha enviado solicitud.
- **Operativo:** partir de la última edición y cortar el proceso antes y después de la promoción. Si un cliente muestra una celda de una edición y su leyenda de otra, no es aceptable el mecanismo, incluso si el proveedor anuncia despliegues atómicos.
- **De producto:** probar si el lector distingue un cruce de la cesta y una tasa de una transacción. Si no puede, simplificar a dos trazos y una frase antes de incorporar otras vistas. No justificar un globo con el eslogan.
- **De arquitectura:** si descargar el subconjunto necesario sigue violando la capacidad medida del dispositivo después de particionar, evaluar consulta híbrida contra el mismo recorrido. No comparar una maqueta vacía con la aplicación completa.
