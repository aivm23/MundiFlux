# MundiFlux

Compara el poder de compra de una divisa frente a otra y su evolución frente a una cesta de once monedas. La fortaleza nominal no mide transferencias de capital ni la rentabilidad de una inversión.

## Probar en local

Con Node 24.16 o superior y pnpm 12.18, desde la raíz:

```sh
pnpm install --frozen-lockfile
pnpm data
pnpm dev
```

Abre `/es/fx/` en la dirección que indique Vite. Si usas mise y tu versión activa de Node no incluye pnpm, antepón `mise exec node@24.16.0 -- ` a cada comando en una instalación con esa versión.

`pnpm data` descarga el [ZIP histórico del BCE](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip) sin alterarlo y muestra su SHA-256. Comprueba formato, fechas y cotizaciones antes de sustituir la copia local ignorada por Git. La muestra incluye únicamente fechas comunes de MF11. Repite la descarga y vuelve a compilar cuando quieras actualizar el corte; para reproducir una edición, conserva el original con la huella correspondiente. La huella identifica los bytes, no autentica al proveedor.

`pnpm test` usa casos sintéticos sin consultar al BCE. `pnpm check` comprueba tipos y componentes. `pnpm build` genera el sitio estático en `build/` y `pnpm preview` sirve esa compilación localmente.

## Entregas para probar

1. **Comparación local.** Abrir CHF/EUR, recorrer la serie y cotejar el resultado con la tabla.
2. **Exploración.** Analizar la matriz de cruces, comparar intervalos personalizados y cambiar de idioma sin perder la selección.
3. **Piloto.** Comprobar la actualización, la recuperación y la lectura en dispositivos reales antes de publicar.

[Investigación y decisiones](docs/00-executive-summary.md) · [Cómo se calcula MF11](docs/07-financial-methodology.md) · [Alcance completo](docs/14-mvp-and-roadmap.md)

## Procedencia y licencias

El código, las pruebas y los ejemplos sintéticos propios usan la [licencia MIT](LICENSE). El texto original de la documentación se distribuye bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), con atribución a los colaboradores de MundiFlux. No se incluye autorización de uso de marca.

Las estadísticas, citas, fuentes tipográficas y demás materiales de terceros conservan sus condiciones. Fuente de los tipos de referencia: [Banco Central Europeo](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). Los cruces, variaciones e índices son cálculos de MundiFlux, no estadísticas oficiales del BCE ni tipos de transacción. [Política del SEBC](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html) · [Aviso del BCE](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html).
