import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ANATOMY_MUSCLE_SPOTS_3D,
  EXERCISE_3D_MODELS,
  extractNormalizedSubNode,
  normalizeGlbObjectToBounds,
  resolveGlbApparatusForScene,
  resolveGlbImplementForType,
} from './exercise3DAssets';
import { MUSCLE_REGION_LABELS, type MuscleRegionId } from './routineBuilderUtils';
import type { EquipmentImplementType, EquipmentSceneType } from './biomechanicalBrain';

function readGlbNodeNames(publicUrl: string): Set<string> {
  const fullPath = path.resolve(process.cwd(), 'public', publicUrl.replace(/^\/+/, ''));
  const buf = fs.readFileSync(fullPath);
  expect(buf.toString('ascii', 0, 4)).toBe('glTF');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8')) as {
    nodes?: Array<{ name?: string }>;
  };
  return new Set((json.nodes || []).map((n) => n.name || '').filter(Boolean));
}

describe('Exercise 3D GLB assets placement, catalog & spatial normalization', () => {
  it('mantiene los 7 archivos GLB activos optimizados en public/models/exercises con cabeceras glTF válidas', () => {
    const brandDir = path.resolve(process.cwd(), 'public/brand');
    const brandGlbs = fs.readdirSync(brandDir).filter((f) => f.endsWith('.glb'));
    expect(brandGlbs).toEqual([]);

    const entries = Object.values(EXERCISE_3D_MODELS);
    expect(entries).toHaveLength(7);
    for (const entry of entries) {
      expect(entry.url.startsWith('/models/exercises/')).toBe(true);
      const diskPath = path.resolve(process.cwd(), 'public', entry.url.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath)).toBe(true);
      const header = Buffer.alloc(4);
      const fd = fs.openSync(diskPath, 'r');
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      expect(header.toString('ascii')).toBe('glTF');
    }
  });

  it('verifica que cada aparato e implemento mapeado apunta a un nodo real existente dentro del archivo GLB', () => {
    const sceneChecks: Array<{ sceneType: EquipmentSceneType; name?: string }> = [
      { sceneType: 'flat_bench_0', name: 'Press de banca plano' },
      { sceneType: 'incline_bench_30', name: 'Press inclinado 30°' },
      { sceneType: 'decline_bench_15', name: 'Press declinado' },
      { sceneType: 'preacher_bench', name: 'Curl en banco Scott' },
      { sceneType: 'leg_press_45', name: 'Prensa de piernas 45°' },
      { sceneType: 'seated_machine', name: 'Extensión de cuádriceps en máquina' },
      { sceneType: 'seated_machine', name: 'Aperturas en pec-deck mariposa' },
      { sceneType: 'seated_machine', name: 'Jalón dorsal en máquina' },
      { sceneType: 'seated_machine', name: 'Press de hombros en máquina' },
      { sceneType: 'prone_machine', name: 'Curl femoral tumbado' },
      { sceneType: 'cable_high', name: 'Jalón al pecho en polea alta' },
      { sceneType: 'high_bar', name: 'Dominadas pronas' },
      { sceneType: 'low_bar', name: 'Remo invertido en barra baja' },
      { sceneType: 'parallettes', name: 'Fondos en paralelas' },
      { sceneType: 'ergometer', name: 'Carrera en cinta' },
    ];

    for (const check of sceneChecks) {
      const spec = resolveGlbApparatusForScene(check.sceneType, check.name);
      expect(spec).not.toBeNull();
      const nodes = readGlbNodeNames(spec!.url);
      if (spec!.nodeName) {
        expect(nodes.has(spec!.nodeName)).toBe(true);
      }
      if (spec!.animatedSubNodes) {
        for (const sub of spec!.animatedSubNodes) {
          expect(nodes.has(sub)).toBe(true);
        }
      }
    }

    const implementChecks: EquipmentImplementType[] = ['dumbbells', 'barbell', 'ez_bar', 'hex_bar'];
    for (const impl of implementChecks) {
      const spec = resolveGlbImplementForType(impl);
      expect(spec).not.toBeNull();
      const nodes = readGlbNodeNames(spec!.url);
      expect(nodes.has(spec!.nodeName)).toBe(true);
      if (spec!.plateNodeName) {
        expect(nodes.has(spec!.plateNodeName)).toBe(true);
      }
    }
  });

  it('normaliza objetos desplazados (escala Sketchfab) apoyándolos al suelo en y=0 y centrados en X/Z', () => {
    const rawMesh = new THREE.Mesh(
      new THREE.BoxGeometry(50, 200, 30),
      new THREE.MeshStandardMaterial()
    );
    rawMesh.position.set(140, 85, 3600);

    const normalized = normalizeGlbObjectToBounds(rawMesh, {
      targetHeightMeters: 1.5,
      anchorMode: 'ground',
      rotationY: Math.PI / 2,
      offset: [0, 0, 0.1],
    });

    const box = new THREE.Box3().setFromObject(normalized);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    expect(size.y).toBeCloseTo(1.5, 3);
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(center.x).toBeCloseTo(0, 3);
    expect(center.z).toBeCloseTo(0.1, 3);
  });

  it('normaliza pesas de mano centradas en (0,0,0) y alineadas a lo largo del eje X', () => {
    // Original bar aligned along Z (like gym-weights-pack.glb), displaced far from origin
    const rawBar = new THREE.Mesh(
      new THREE.BoxGeometry(5, 5, 152),
      new THREE.MeshStandardMaterial()
    );
    rawBar.position.set(-48, 0, -121);

    const normalized = normalizeGlbObjectToBounds(rawBar, {
      targetWidthMeters: 1.56,
      anchorMode: 'center',
      rotationY: Math.PI / 2,
    });

    const box = new THREE.Box3().setFromObject(normalized);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    expect(size.x).toBeCloseTo(1.56, 3);
    expect(center.x).toBeCloseTo(0, 3);
    expect(center.y).toBeCloseTo(0, 3);
    expect(center.z).toBeCloseTo(0, 3);
  });

  it('extrae sub-nodos preservando la transformación mundial acumulada del padre', () => {
    const root = new THREE.Group();
    const fbxScale = new THREE.Group();
    fbxScale.scale.setScalar(0.01);
    const child = new THREE.Mesh(
      new THREE.BoxGeometry(100, 200, 100),
      new THREE.MeshStandardMaterial()
    );
    child.name = 'TargetMachine';
    child.position.set(500, 0, 0);
    fbxScale.add(child);
    root.add(fbxScale);

    const extracted = extractNormalizedSubNode(root, 'TargetMachine');
    const box = new THREE.Box3().setFromObject(extracted);
    const size = box.getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(2, 3);
  });

  it('cubre todas las regiones musculares de Alba Fitness con coordenadas válidas sobre el modelo anatómico de 1.62 m', () => {
    const allMuscleIds = Object.keys(MUSCLE_REGION_LABELS) as MuscleRegionId[];
    for (const id of allMuscleIds) {
      const spot = ANATOMY_MUSCLE_SPOTS_3D[id];
      expect(spot).toBeDefined();
      expect(spot.positions.length).toBeGreaterThan(0);
      for (const [x, y, z] of spot.positions) {
        expect(Math.abs(x)).toBeLessThanOrEqual(0.4);
        expect(y).toBeGreaterThan(0.1);
        expect(y).toBeLessThan(1.62);
        expect(Math.abs(z)).toBeLessThanOrEqual(0.25);
      }
    }
  });
});
