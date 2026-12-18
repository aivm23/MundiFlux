# ADR 0001 · Distribuir una aplicación estática y calcular en el dispositivo

**Propuesta · 17-12-2026 · Responsable de aceptar: mantenedor.**

**Contexto:** no hay sesión de usuario, la actualización depende del organismo y el panel comprimido de referencia cabe en [160 kB antes de metadatos](../11-performance-and-benchmarks.md).

**Decisión propuesta:** prerenderizar contenido indexable, publicar ediciones como archivos por HTTPS y resolver selecciones localmente. Elegir un host de activos intercambiable sin código de servidor en la ruta ordinaria. El plano de actualización existe aunque no exista una API propia.

**Renuncias:** precalcular todas las ventanas limita consultas; edge añade cuota y operación; servidor y SQL introducen disponibilidad y estado sin consumidor. El cliente asume CPU, compatibilidad y validación. [Comparación](../04-software-architecture.md).

**Reabrir** si la partición no cumple los objetivos móviles, se necesita acceso por usuario o las condiciones de datos impiden distribuir el panel. Un obstáculo legal no se resuelve ocultando una API.
