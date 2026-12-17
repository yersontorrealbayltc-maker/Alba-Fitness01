# Modelo 3D Oficial de Alba Coach (`/models/alba-coach.glb`)

La aplicación está preparada para cargar automáticamente el personaje 3D oficial desde:

`public/models/alba-coach.glb` (servido en `/models/alba-coach.glb`).

Mientras ese archivo binario no exista en el repositorio, `src/utils/albaGlbRigAdapter.ts` (`hasBundledAlbaGlbAsset`) activa de forma limpia el rig 3D procedural de Alba Fitness sin provocar errores HTTP 404 ni bloquear el renderizado.

## Requisitos técnicos del archivo `alba-coach.glb`

1. **Formato y compresión**:
   - `.glb` (glTF 2.0 binario). Se admite compresión Draco (`DRACOLoader` configurado en `/draco/` o CDN de respaldo si aplica, prefiriendo geometría estándar o Draco compatible).
   - Presupuesto recomendado para Android/móvil: `<= 15 MB`, `<= 35,000` triángulos, texturas `1024x1024` (BaseColor, Normal, Roughness).

2. **Apariencia y marca Alba Fitness**:
   - Sudadera negra con capucha y cremallera naranja (`#F04E23`), franjas naranjas laterales y logotipo **ALBA FITNESS** en pecho y espalda.
   - Pantalón deportivo negro con franja naranja lateral, zapatillas negro/naranja y pulseras deportivas negras.

3. **Rig humanoide y pesos de vértices**:
   - Armature humanoide con `SkinnedMesh` y pesos de vértices limpios (Mixamo, Blender Rigify humanoide o VRM convertido a glTF).
   - Nombres de huesos compatibles detectados automáticamente por `albaGlbRigAdapter.ts`:
     - `Hips`, `Spine`, `Spine1`/`Chest`, `Neck`, `Head`
     - `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`
     - `RightShoulder`, `RightArm`, `RightForeArm`, `RightHand`
     - `LeftUpLeg`, `LeftLeg`, `LeftFoot`, `RightUpLeg`, `RightLeg`, `RightFoot`

4. **Controles faciales (Morph Targets / Blendshapes)**:
   - Parpadeo: `eyeBlinkLeft`, `eyeBlinkRight` (o `blink`)
   - Boca / habla: `jawOpen`, `mouthOpen`, `viseme_aa`
   - Expresiones: `mouthSmile` / `smile`, `browInnerUp` / `concerned`

5. **Clips de animación embebidos (opcionales pero recomendados)**:
   - Estados del Coach: `Idle`, `Greeting`/`Wave`, `Talking`/`Speak`, `Listening`, `Resting`, `Cheering`/`Celebrate`, `Motivation`, `Thinking`, `Supportive`.
   - Demostraciones de ejercicios verificados: `Squat`, `PushUp`, `PullUp`, `Dip`, `Deadlift`, `Row`, `OverheadPress`, `BenchPress`, `Lunge`, `Plank`, `L_Sit`, `Handstand`, `Planche`, `FrontLever`.
   - Si algún clip no está embebido en el `.glb`, `AlbaMascot3D.tsx` anima el rig o usa la evaluación biomecánica verificada sin inventar ejercicios no verificados.
