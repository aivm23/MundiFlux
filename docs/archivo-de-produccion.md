# Archivo privado de producción

Guarda los ZIP de producción en dos almacenes existentes: el bucket privado de Supabase y el espacio de nombres de Cloudflare KV, ambos `mundiflux-ensayo`. El nombre se conserva por compatibilidad con la política de acceso; no es un entorno de pruebas. El módulo `scripts/archive.ts` no crea recursos ni publica en Pages.

## Acceso

| Servicio | Configuración del publicador |
| --- | --- |
| Supabase | `SUPABASE_PROJECT_REF`, `SUPABASE_PUBLISHABLE_KEY` y el usuario de archivo (`MUNDIFLUX_STORAGE_EMAIL`, `MUNDIFLUX_STORAGE_PASSWORD`). Usa la clave publicable y la sesión del usuario, nunca una clave administrativa. |
| Cloudflare KV | `MUNDIFLUX_KV_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID` y `MUNDIFLUX_KV_TOKEN`, limitado a KV en la cuenta exclusiva de MundiFlux. Para guardar y comprobar copias no hace falta configurar Pages. Si se indica `CLOUDFLARE_ACCOUNT_ID`, debe coincidir con la cuenta de KV fijada en el secreto de destinos. Los tokens de Pages y KV deben ser distintos. |

Los nombres de la tabla corresponden al **proceso que publica**, no a variables que debas guardar en GitHub. En el entorno `production` usa dos comprobaciones independientes:

- **Secreto `MUNDIFLUX_ARCHIVE_TARGET`**: referencia de Supabase, cuenta de KV y espacio de KV separados por `:`, en ese orden. Conserva el secreto existente. Pages y KV deben pertenecer a la misma cuenta exclusiva.
- **Variable `MUNDIFLUX_TARGET_SHA256`**: calcula fuera de Actions el SHA-256 de esos tres campos a partir del inventario verificado, no del secreto. Comprueba primero la cuenta de Pages contra la de KV, carácter por carácter. Usa los valores originales en minúsculas (20 caracteres alfanuméricos, 32 hexadecimales y 32 hexadecimales), dos separadores `:` y ningún salto de línea. No normalices discrepancias. Guarda solo los 64 dígitos hexadecimales en minúsculas. Esta huella puede aparecer en el registro público; no es la del ZIP ni la de la edición.

**Si ya hay identificadores en GitHub**, antes del corte comprueba en privado los cuatro valores contra el inventario. Verifica que la huella guardada coincide con la calculada y que ningún flujo activo necesita las variables anteriores. Solo entonces retira `CLOUDFLARE_ACCOUNT_ID`, `MUNDIFLUX_KV_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID` y `SUPABASE_PROJECT_REF` del entorno. No vuelques los valores en una terminal, un registro ni un archivo del repositorio.

Tanto la continuidad como la publicación periódica se detienen si queda alguna referencia anterior con valor, falta la huella o el destino no coincide exactamente. La comparación se hace en Bash porque [Actions no distingue mayúsculas en las comparaciones de texto](https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#operators). Solo tras validarla se entregan los identificadores al proceso. El control no protege frente a quien pueda modificar a la vez la huella y el secreto.

En Supabase utiliza el usuario técnico limitado por las políticas del bucket a lectura e inserción. Entrega los valores privados solo mediante los secretos del publicador. `openArchive(env)` valida la configuración y los dos destinos antes de operar con objetos. No sigue redirecciones ni vuelca credenciales o cuerpos de error al registro.

## Guardar, recuperar y reanudar

1. El publicador valida el ZIP y llama a `save(bytes)`. El límite es de 25 MiB. El nombre estable es `ensayo-00000000-0000-0000-0000-000000000000-<sha256>.zip`, con la huella completa en minúsculas.
2. El módulo comprueba si ya existen copias, conserva las idénticas y vuelve a leer ambas antes de confirmar. Si KV aún devuelve 404 tras una escritura confirmada, espera 65 segundos y repite esa lectura una sola vez.
3. Para recuperar, `read(digest)` exige una huella fiable obtenida fuera de los almacenes. Verifica cada copia por separado y devuelve los bytes solo si ambas coinciden. Validar el contenido del ZIP y restaurarlo son tareas del publicador.

Tras un fallo temporal, reanuda con el mismo ZIP: se conserva cualquier copia idéntica ya guardada. Si una copia no coincide, detén la publicación e investiga; no intentes corregirla con una sobrescritura. Mantén un solo publicador activo: KV no ofrece una escritura condicional que impida carreras entre escritores.
