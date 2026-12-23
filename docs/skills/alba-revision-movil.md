# Skill: Revisión de calidad en celular

Antes de dar una pantalla por terminada, comprueba cada punto y repórtalo:

## Tamaños y distribución
- [ ] Se ve bien en 360x640 y en 412x915. Nada cortado ni solapado.
- [ ] Respeta zonas seguras (barra de navegación inferior, notch).
- [ ] El contenido principal es visible sin scroll; el resto hace scroll sin tocar nada.
- [ ] Botones de 48 px o más, texto de 12 px o más.

## Temas
- [ ] Modo claro y modo oscuro legibles (contraste suficiente).
- [ ] Sin colores fijos que rompan el tema.

## Estados
- [ ] Carga (esqueleto), vacío (con acción), error (con "Reintentar") y éxito.
- [ ] Sin conexión: mensaje claro, no pantalla en blanco.

## Interacción
- [ ] Todo botón hace algo visible. Sin botones muertos.
- [ ] Doble toque no duplica acciones.
- [ ] Teclado: el campo activo no queda tapado.
- [ ] Gestos: volver con el botón del teléfono funciona de forma lógica.

## Rendimiento
- [ ] Sin lag al desplazar listas largas (paginación o virtualización).
- [ ] Imágenes con carga diferida.
- [ ] Sin animaciones pesadas con "Modo ligero".

## Accesibilidad básica
- [ ] Etiquetas en botones con solo icono. Orden de foco lógico.
- [ ] No transmitir información solo con el color.
