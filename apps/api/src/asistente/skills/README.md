# Guías del compañero

Las instrucciones permanentes viven en `assistant-instructions.ts`. Cada guía
vive en `<dominio>/v1/SKILL.md`. Describe capacidades útiles, argumentos legibles,
efectos y resultados; no asigna al modelo permisos ni mecanismos de persistencia.
El código ofrece solo las herramientas y referencias válidas para el modo actual.

Después de editar una guía, ejecutar `node scripts/assistant-skills.mjs` desde
la raíz; `--check` detecta desvíos del artefacto generado. El catálogo compilado
incluye descripción, Markdown y hash del archivo fuente.

En el motor canónico, `runtime_load_skill({skillKey:"phone-guidance"})` devuelve
texto de orientación. Las guías son opcionales: la navegación describe su propio
catálogo, y abrir rutina/caminata o pedir `phone_guide` incorpora la guía apropiada
sin consumir una llamada extra. Una guía no concede autoridad para actuar.
Las escrituras personales comprueban las palabras reales de la persona; los
identificadores y revisiones los resuelve el servidor. Las acciones de pantalla
solo reciben alias de controles vigentes y conservan sus guardas privadas.

El editorial del motor canónico está versionado en PostgreSQL: editar el seed o
regenerar el catálogo no actualiza una instalación existente. La promoción
editorial debe comparar el digest esperado, preservar los demás ajustes y dejar
versión y motivo auditables.

El registro de compatibilidad `assistant-tools.ts`, usado cuando el motor está
apagado, conserva su requisito de cargar una guía en un paso previo y valida el
hash del catálogo. Su protocolo no debe confundirse con el motor canónico.
