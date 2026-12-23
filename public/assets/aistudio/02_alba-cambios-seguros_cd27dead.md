# Skill: Cómo modificar Alba Fitness sin romperla

## Antes de empezar
1. Resume en 5 líneas qué vas a cambiar y qué NO vas a tocar.
2. Haz primero un inventario de lo que existe en la pantalla (componentes, estado, datos).
3. Identifica qué datos y funciones ya existen y reutilízalos. No dupliques lógica ni fuentes de datos.

## Prohibido sin autorización expresa
- Cambiar reglas de Firebase/Firestore/Storage, autenticación, MFA, roles, membresías, pagos, Stripe ni datos existentes.
- Borrar funciones. Si algo se oculta o se mueve, debe seguir accesible desde otra parte.
- Cambiar nombres de campos guardados en la base de datos.

## Proceso
1. Cambios por etapas pequeñas (una pantalla o una sección por envío).
2. Después de cada etapa: typecheck, build y suite completa de pruebas.
3. Agrega o actualiza pruebas para lo que cambies (renderizado, estados vacíos, accesibilidad básica).
4. Una sesión de entrenamiento activa nunca debe perderse al navegar.
5. Respeta prefers-reduced-motion y el "Modo ligero".

## Reporte final (obligatorio)
- Archivos creados y modificados (lista exacta).
- Resultados REALES de typecheck, build y pruebas (números).
- Qué quedó pendiente o con dudas.
- Qué debe probar el usuario en su teléfono. No afirmes que algo "funciona" si no lo verificaste.
