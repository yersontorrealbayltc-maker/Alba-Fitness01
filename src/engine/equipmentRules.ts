import * as THREE from 'three';

export type EquipmentRuleType = 'barbell' | 'dumbbell' | 'machine' | 'bodyweight';

function matchesEquipmentTag(node: THREE.Object3D, tag: 'barbell' | 'dumbbell'): boolean {
  const userType = node.userData?.type;
  if (typeof userType === 'string' && userType.toLowerCase() === tag) {
    return true;
  }
  const lowerName = (node.name || '').toLowerCase();
  if (tag === 'barbell') {
    return (
      lowerName.includes('barbell') ||
      lowerName === 'bar_xl' ||
      lowerName === 'bars_large' ||
      lowerName === 'bar_medium' ||
      lowerName === 'bar_small'
    );
  }
  return (
    lowerName.includes('dumbbell') ||
    lowerName.includes('mancuerna') ||
    lowerName.startsWith('bases1_d_')
  );
}

/**
 * Aplica reglas estrictas de visibilidad de equipo en una escena 3D:
 * - Cuando el ejercicio es con mancuernas (`dumbbell`), oculta cualquier barra del banco/escena.
 * - Cuando es con barra (`barbell`), oculta las mancuernas.
 * - Cuando es máquina o peso corporal (`machine` / `bodyweight`), oculta barras y mancuernas libres.
 */
export function applyEquipmentRules(
  scene: THREE.Object3D,
  equipmentType: EquipmentRuleType
): { barbellsUpdated: number; dumbbellsUpdated: number } {
  let barbellsUpdated = 0;
  let dumbbellsUpdated = 0;

  scene.traverse((node) => {
    if (matchesEquipmentTag(node, 'barbell')) {
      node.visible = equipmentType === 'barbell';
      barbellsUpdated += 1;
      return;
    }
    if (matchesEquipmentTag(node, 'dumbbell')) {
      node.visible = equipmentType === 'dumbbell';
      dumbbellsUpdated += 1;
    }
  });

  return { barbellsUpdated, dumbbellsUpdated };
}
