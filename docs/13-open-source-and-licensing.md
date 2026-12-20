# 13 · Código abierto sin relicenciar datos ajenos

**Licencias vigentes:** [MIT](../LICENSE) para código, pruebas y ejemplos propios; [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) para la documentación original. Se excluyen las marcas, los logotipos y los materiales de terceros. Consulta los [créditos de la fuente](../README.md#licencias) y las [condiciones de los datos](05-data-sources.md#descargas-de-divisas-en-la-versión-100). El resto del capítulo compara opciones y criterios de reutilización. Consulta de textos: 17-12-2026 UTC. Las dudas de redistribución internacional requieren revisión jurídica, no una deducción a partir de la licencia del software.

## Licencias de código

| Alternativa | Qué debe conservar o compartir quien reutiliza | Consecuencia para MundiFlux |
|---|---|---|
| [MIT](https://opensource.org/license/mit) | Aviso de copyright y licencia en copias o partes sustanciales. Permite modificación y explotación comercial. Sin concesión explícita de patentes comparable a Apache. | Poca fricción para integrar el motor o mantener un fork. Permite derivados cerrados. Elegida si prima la adopción. |
| [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | Licencia, indicación de cambios, avisos aplicables y tratamiento de NOTICE si existe. Patentes explícitas y cláusula de terminación asociada. | Preferible si se prevén contribuciones institucionales sensibles a patentes. Más obligaciones de distribución. |
| [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) | Al distribuir ejecutables, facilitar el código de archivos cubiertos, incluidos sus cambios; puede convivir con archivos de otras licencias. | Compromiso si se quiere reciprocidad sobre el núcleo. La web distribuye JavaScript y habría que facilitar sus fuentes. |
| [GPL-3.0](https://opensource.org/license/gpl-3-0) | Copyleft al distribuir una obra cubierta, con obligaciones de fuente correspondiente. No basta usar un servidor para activar por sí solo una obligación de red. | Mayor fricción para incorporar la biblioteca en productos incompatibles. |
| [AGPL-3.0](https://opensource.org/license/agpl-v3) | Además, una versión modificada que admita interacción remota debe ofrecer a esos usuarios el código fuente correspondiente según la sección 13. | Útil si el objetivo central fuera reciprocidad de un servicio. No impide vender software. Escaso beneficio adicional en una primera aplicación estática. |

No recomendar una licencia «no comercial» para el motor: dejaría de ser software abierto en el sentido buscado. Tampoco prometer que MIT protege frente a clones. La decisión humana relevante es si esa reutilización sin reciprocidad es deseada. La coexistencia de licencias exige conservar los avisos de cada componente, no sustituirlos por el del proyecto.

## Fronteras que debe ver el usuario

| Material | Política propuesta | Dónde se acredita |
|---|---|---|
| Código, pruebas y ejemplos sintéticos propios | MIT, autores identificados; contribuciones bajo la misma licencia. Verificar procedencia antes de integrar código sugerido por agentes. | Licencia raíz, guía breve de contribución y avisos de terceros en distribución. |
| Originales de instituciones | Términos de origen, verificando acceso automatizado, almacenamiento privado, visualización, descarga, espejo y uso comercial por separado. | [Único registro de derechos por fuente](05-data-sources.md), manifiesto, ficha y exportación. |
| Proyecciones y resultados derivados | Explicar operación y método; no inferir permiso de redistribución ni aplicar MIT o CC BY automáticamente. Valorar derechos de base de datos, condiciones de extracción y terceros. | Marca de elaboración propia separada del productor y enlace a cifras originales. Si no hay habilitación, no publicar. |
| Texto de método, guías y diagramas originales | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): atribución, enlace y cambios; excluir código, cifras, citas e imágenes ajenas. | Aviso de alcance en documentación y créditos de cada figura. |
| Nombre, dominio y logotipo | Reservar uso identificativo oficial y publicar una política de uso nominativo y forks. No asumir marca registrada ni disponibilidad del dominio. | Política de marca; permitir sustituir identidad sin impedir ejecutar el código. |
| Tipografía, iconos, mapas, estilos y teselas | Preferir fuentes del sistema y recursos originales; auditar licencia y atribución por recurso externo. El motor cartográfico no licencia el mapa. | Inventario de recursos y créditos persistentes también en exportación. |

## Posible sostenibilidad sin limitar la versión libre

Conservar gratuitos el histórico autorizado, fórmulas, comparación, accesibilidad, enlaces, exportación permitida y ejecución local. Cobrar en su caso por **servicio adicional**, no por recuperar una función retirada:

- preparación y entrega programada de informes propios o alertas configuradas, previo permiso de usos y consentimiento;
- alojamiento gestionado, soporte, garantías operativas, formación o integración para instituciones;
- espacios privados de colaboración o cálculo intensivo alojado si existe demanda y se justifica su coste de privacidad;
- patrocinios transparentes sin segmentación conductual ni influencia sobre metodología o clasificación.

No usar la mera existencia de PRO para suponer autorizadas las series gratuitas. Antes de cobrar, revisar de nuevo todas las pantallas, exportaciones, avisos de gratuidad del productor, cargos indirectos y atribuciones. Mantener separada cualquier futura infraestructura privada y sostener un artefacto público que siga funcionando por sí solo. No hay diseño de pagos, autenticación ni suscripciones en esta fase.
