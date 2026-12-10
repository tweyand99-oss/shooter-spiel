import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Fotogescannte Ausstattung (Poly Haven, CC0) für die Karten [T 10.12.: „real aussehen“, 75 % Optik].
 * Dateien: public/assets/modelle/<name>.glb (gltf-transform: vereinfacht, WebP-Texturen, meshopt).
 */
export const PROP_NAMES = [
  'barrel_01', 'barrel_02', 'barrel_03', 'cardboard_box_01', 'concrete_road_barrier', 'covered_car',
  'exterior_aircon_unit', 'korean_fire_extinguisher_01', 'metal_jerrycan', 'metal_tool_chest', 'metal_trash_can',
  'old_tyre', 'overhead_crane', 'portable_generator', 'portable_welding_cart',
  'power_box_01', 'propane_tank', 'utility_box_01', 'water_manhole_cover', 'wooden_crate_02', 'wooden_military_crate',
] as const;
export type PropName = (typeof PROP_NAMES)[number];

/** Eine Platzierung. `solid`: unsichtbare Kollisionsbox um das Modell (Spieler, Zombies, Navmesh). */
export interface PropPlacement {
  prop: PropName;
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
  solid?: boolean;
  /** Wirft Schatten (Standard: nur bei Kollisionsmodellen). */
  shadow?: boolean;
}

const cache = new Map<PropName, Promise<THREE.Object3D>>();

function loadProp(name: PropName): Promise<THREE.Object3D> {
  let p = cache.get(name);
  if (!p) {
    p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(`${import.meta.env.BASE_URL}assets/modelle/${name}.glb`)
      .then((g) => g.scene);
    cache.set(name, p);
  }
  return p;
}

const hullMat = new THREE.MeshBasicMaterial({ visible: false });

/**
 * Lädt alle benötigten Modelle und setzt die Platzierungen in `root`.
 * Alle Teile heißen `deko_…` (keine Dreiecks-Kollision, kein Navmesh); feste Modelle bekommen eine
 * unsichtbare Box `huelle_…`, die als Hindernis zählt. Fehlt eine Datei, bleibt die Stelle leer.
 */
export async function placeProps(root: THREE.Object3D, list: PropPlacement[]): Promise<void> {
  const needed = [...new Set(list.map((p) => p.prop))];
  const loaded = new Map<PropName, THREE.Object3D>();
  await Promise.all(needed.map(async (n) => {
    try { loaded.set(n, await loadProp(n)); } catch (e) { console.warn(`Modell ${n} fehlt`, e); }
  }));
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  list.forEach((p, i) => {
    const src = loaded.get(p.prop);
    if (!src) return;
    const o = src.clone(true);
    o.name = `deko_${p.prop}_${i}`;
    o.position.set(p.x, p.y, p.z);
    o.rotation.y = p.rotY ?? 0;
    o.scale.setScalar(p.scale ?? 1);
    const shadow = p.shadow ?? !!p.solid;
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      m.name = `deko_${p.prop}_${i}_${m.name || 'teil'}`;
      m.castShadow = shadow;
      m.receiveShadow = true;
    });
    root.add(o);
    if (p.solid) {
      o.updateMatrixWorld(true);
      // Box im eigenen Drehsinn messen: kurz ohne Drehung auswerten
      const rot = o.rotation.y;
      o.rotation.y = 0;
      o.updateMatrixWorld(true);
      box.setFromObject(o);
      o.rotation.y = rot;
      o.updateMatrixWorld(true);
      box.getSize(size);
      box.getCenter(center);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), hullMat);
      hull.name = `huelle_${p.prop}_${i}`;
      const off = center.sub(o.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      hull.position.copy(o.position).add(off);
      hull.rotation.y = rot;
      root.add(hull);
    }
  });
}
