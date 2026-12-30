# Vigilancia diaria de producción

[**Vigilancia de producción**](https://github.com/aivm23/MundiFlux/actions/workflows/vigilancia.yml) comprueba el sitio real a las **20:15 de Berlín**, todos los días y sin depender del Dell. A partir de la publicación de MundiFlux v1.1.0, comprueba Divisas, Capital y Liquidez en español e inglés. Usa el token automático de GitHub solo para leer ejecuciones: no lo envía al sitio público, no usa secretos de proyecto ni de entorno y no publica nada.

## Recibir y atender un aviso

1. En los [ajustes de notificaciones de GitHub](https://github.com/settings/notifications), activa **Actions** para las ejecuciones fallidas en la cuenta responsable de la programación. Los avisos nativos no se envían sin suscripción; para una cita programada, GitHub notifica a la cuenta que modificó por última vez el cron.
2. Si falla la vigilancia, abre el registro del paso **Verificar la cita diaria y el sitio**. Si falta una ejecución válida o acabó tarde, revisa [Producción](https://github.com/aivm23/MundiFlux/actions/workflows/produccion.yml). Si el registro indica un cierre atrasado, una página inaccesible o un problema de idioma o versión, revisa el despliegue activo en Pages y las URL señaladas.
3. Para repetir la comprobación de solo lectura, elige **Vigilancia de producción → Run workflow** en `main`. No uses **Producción de MundiFlux** como prueba: puede publicar.

Tras el [relevo a Actions](desarrollo-y-publicacion.md#configurar-el-relevo-una-vez), conserva las unidades del Dell con el temporizador deshabilitado. No las elimines hasta confirmar una publicación programada con datos nuevos, la restauración desde cada proveedor y la recepción del aviso.

## Qué cuenta como correcto

- La cita de `produccion.yml` en `main` debe haberse creado a partir de las **17:30** y completado con éxito en el primer intento antes de las **20:15**, hora de Berlín. Una publicación o un reintento manual no acreditan ese primer intento, ni siquiera en festivos o fines de semana.
- Las seis páginas deben responder sin redirecciones, declarar el idioma de su URL y mostrar la misma versión de MundiFlux en el pie, con el identificador correspondiente:

  | Sección | Español | Inglés | Identificador |
  | --- | --- | --- | --- |
  | Divisas | [ES](https://mundiflux.com/es/fx/) | [EN](https://mundiflux.com/en/fx/) | `MF11` |
  | Capital | [ES](https://mundiflux.com/es/capital/) | [EN](https://mundiflux.com/en/capital/) | `TIC` |
  | Liquidez | [ES](https://mundiflux.com/es/liquidity/) | [EN](https://mundiflux.com/en/liquidity/) | `CMT` |

- Solo Divisas debe mostrar al menos el último cierre de TARGET previsto. En días sin sesión se espera el último cierre hábil. Si falta el calendario, la comprobación falla en vez de adivinar. Capital y Liquidez tienen sus propios cierres; no se les exige la fecha de Divisas.
- Se comprueba la última cita de vigilancia ya vencida: después de medianoche y antes de las 20:15 se mira el día anterior, sin exigir el cierre del nuevo día. Si la vigilancia no se ejecuta, una cita posterior no comprueba todos los días omitidos.

**Límite:** la vigilancia es independiente del Dell y del publicador, no de GitHub. GitHub puede retrasar u omitir ejecuciones o desactivar las programaciones del repositorio público tras 60 días sin actividad. Si la vigilancia no arranca, no puede emitir su propio aviso; comprueba en Actions que sigue activa.
