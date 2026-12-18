# ADR 0003 · Un paquete y un dominio financiero aislado

**Propuesta · 17-12-2026 · Requiere prototipo tras la revisión.**

**Contexto:** una persona mantiene una experiencia coordinada, contenido bilingüe y una sola implementación productiva del cálculo.

**Decisión propuesta:** TypeScript estricto, SvelteKit estático sobre Vite, HTML y SVG con D3 modular; lote Node separado por importaciones; pnpm con un paquete y bloqueo. Oráculo científico independiente solo para verificación.

**Renuncias:** no usar React por inercia, un segundo entorno de producción para lotes pequeños ni varias bibliotecas de gráficos. Se asume el trabajo de construir ejes, interacción y accesibilidad. [Evidencia y alternativas](../03-technology-research.md).

**Reabrir** si el prototipo no pasa las pruebas móviles y accesibles, si el contenido editorial pasa a dominar o si hay dos consumidores efectivos del motor. Para este último caso evaluar workspaces y exportaciones mínimas antes de publicar un paquete.
