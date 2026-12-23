# Skill: Principios de diseño y experiencia de Alba Fitness

Aplica estas reglas a TODA pantalla que toques.

## Jerarquía
1. Cada pantalla tiene UNA acción principal (un botón grande de acento naranja #F04E23). Todo lo demás es secundario.
2. Cada tarjeta muestra UN dato protagonista (número o frase grande) y, debajo, el detalle en tamaño menor.
3. Máximo 5 bloques visibles sin hacer scroll. Lo demás va detrás de "Ver más", pestañas o una hoja inferior.
4. No dupliques datos: si algo ya se muestra en una pantalla, en otra solo va un resumen con enlace.

## Divulgación progresiva
- Primero lo esencial, luego el detalle al tocar (hoja inferior o pantalla propia).
- Controles avanzados (ajustes, opciones raras) viven dentro de "Más opciones".
- Modo simple por defecto; modo avanzado opcional.

## Lenguaje y claridad
- Nada de jerga sin explicación: RPE, RIR, TDEE, 1RM llevan una ayuda breve ("¿Qué significa?") o un nombre simple.
- Estados vacíos que enseñan: explican qué falta y ofrecen un botón claro.
- Tono positivo: nunca castigar. Exceso = color ámbar, no rojo.

## Visual
- Fondo con tokens de src/design (claro y oscuro). Sin colores fijos (#0A0C0F, text-white, etc.).
- Tarjetas con la misma estructura: título pequeño, dato grande, detalle, acción.
- Espaciado generoso (múltiplos de 8 px). Texto mínimo 12 px. Botones táctiles de 48 px o más.
- Máximo 2 niveles de tarjetas anidadas. Evita bordes dentro de bordes.
- Iconos de una sola familia. Una sola animación protagonista por pantalla.

## Interacción
- Registrar algo importante debe tomar 1-2 toques.
- Toda acción da respuesta visible en menos de 100 ms (estado de carga, vibración leve, animación corta).
- Las acciones destructivas piden confirmación y permiten deshacer cuando sea posible.
- Nunca dejes al usuario en un callejón sin salida: siempre hay "Volver" o una alternativa.
