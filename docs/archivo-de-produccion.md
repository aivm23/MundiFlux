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

La publicación se detiene si queda alguna referencia anterior con valor, falta la huella o el destino no coincide exactamente. La comparación se hace en Bash porque [Actions no distingue mayúsculas en las comparaciones de texto](https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#operators). Solo tras validarla se entregan los identificadores al proceso. El control no protege frente a quien pueda modificar a la vez la huella y el secreto.

En Supabase utiliza el usuario técnico limitado por las políticas del bucket a lectura e inserción. Entrega los valores privados solo mediante los secretos del publicador. `openArchive(env)` valida la configuración y los dos destinos antes de operar con objetos. No sigue redirecciones ni vuelca credenciales o cuerpos de error al registro.

### Qué código recibe los accesos

[Producción](../.github/workflows/produccion.yml) comprueba primero la revisión de `main` sin acceder al entorno `production`. Para `release`, esa revisión debe tener la etiqueta anotada de la versión que se va a publicar. Para `daily`, si `main` avanzó sin cambiar de versión, la actualización sigue usando el commit de la etiqueta desplegada. Debe coincidir con la última entrega correcta de GitHub y ser antecesor de `main`. Un despliegue sin estados, pendiente o con un estado desconocido impide continuar. Si todos sus estados son `inactive`, se trata de una entrega retirada y se sigue buscando. No muevas la etiqueta para resolver una discrepancia.

**Si falla la preparación** (por ejemplo, durante el checkout o la instalación), puedes usar **Re-run failed jobs**. Antes de descargar el código, el flujo comprueba en GitHub que en todos los intentos anteriores se omitió el trabajo de publicación o su paso final. Vuelve a comprobar la rama, la etiqueta y la entrega activa antes de instalar nada. Si el paso final empezó o el historial no permite descartarlo, no se repite. Concilia los registros, las copias y el sitio antes de decidir si hace falta una ejecución nueva. Una repetición no convierte el primer intento en correcto para la vigilancia.

El publicador original de `v1.0.1` exigía que ambos commits fueran iguales. Solo para actualizar esa entrega con `main` adelantada, Actions adapta las dos comparaciones en una copia temporal de su publicador antes de instalar dependencias y entregar los accesos. Comprueba el commit de origen y las huellas del archivo antes y después. La compilación, el respaldo y el registro siguen correspondiendo a la etiqueta original. Las versiones posteriores usan directamente su propio publicador.

## Guardar, recuperar y reanudar

1. El publicador valida el ZIP y llama a `save(bytes)`. El límite es de 25 MiB. El nombre estable es `ensayo-00000000-0000-0000-0000-000000000000-<sha256>.zip`, con la huella completa en minúsculas.
2. El módulo comprueba si ya existen copias, conserva las idénticas y vuelve a leer ambas antes de confirmar. Si KV aún devuelve 404 tras una escritura confirmada, espera 65 segundos y repite esa lectura una sola vez.
3. En Actions, `save` entrega cada copia releída al publicador para que la restaure por separado. Para una diferencia diaria, vuelve a descargar la base exacta del mismo proveedor. No usa la base local ni la del otro almacén para reconstruir esa copia. Comprueba el inventario, cada archivo y las proyecciones privadas, incluidas las que se heredan de la base. Si algo falla, no registra la entrega ni carga el sitio en Pages.
4. Para recuperar, `read(digest)` exige una huella fiable obtenida fuera de los almacenes. Verifica cada copia por separado y devuelve los bytes solo si ambas coinciden. Validar el contenido del ZIP y restaurarlo son tareas del publicador.

Tras un fallo temporal, reanuda con el mismo ZIP: se conserva cualquier copia idéntica ya guardada. Si una copia no coincide, detén la publicación e investiga; no intentes corregirla con una sobrescritura. Mantén un solo publicador activo: KV no ofrece una escritura condicional que impida carreras entre escritores.

### Respaldo con proyecciones privadas

El formato admite un `markets.json` no vacío en la raíz del ZIP completo de software, fuera de `build/` y del inventario público `SHA256SUMS`. Los respaldos anteriores sin esa entrada siguen siendo válidos.

Para empaquetar una edición diaria con proyecciones, hacen falta esa base completa y el `markets.json` vigente. El ZIP diario incluye `BASE.sha256`, que vincula los bytes exactos de la base, y solo guarda `markets.json` si cambió. Si no aparece en la diferencia, se recupera el de la base. Una diferencia no puede añadir proyecciones a una base que no las contiene.

Antes de restaurar, verifica la huella del ZIP de la edición. `restoreEdition` acepta el ZIP completo o el ZIP diario con su base exacta; devuelve los archivos públicos por un lado y, si existe, `markets.json` por otro. La restauración comprueba la integridad del ZIP y el inventario público, pero no interpreta esos bytes privados. El publicador debe validar su contenido antes de usarlo.
