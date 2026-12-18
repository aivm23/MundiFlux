# ADR 0004 · Lote reconstruible y publicación por edición

**Propuesta · 17-12-2026 · Condicionada a permisos de datos y restauración probada.**

**Contexto:** el ZIP histórico resultó accesible cuando la ruta REST no lo era. Los datos se pueden revisar y un éxito HTTP no demuestra que haya observaciones.

**Decisión propuesta:** un transporte BCE de origen directo, validar la historia completa por sesión y conservar las capturas permitidas. Proyectar un panel JSON compacto si se autoriza, con manifiesto por huella y promoción de una versión completa. No reemplazar un valor ausente. [Protocolo](../06-data-engineering.md).

**Renuncias:** archivos mutables en Git no resuelven atomicidad; el navegador no debe recomponer varias fuentes; un adaptador SDMX universal es prematuro; Parquet y consultas remotas no compensan todavía. El archivo y la recuperación tienen coste y obligación de custodia.

**Reabrir** si cambian permisos o cobertura, hay revisiones que no permite capturar el lote, se rebasa presupuesto o el host no cumple el protocolo. No habilitar un espejo público hasta resolver la [condición de uso](../05-data-sources.md).
