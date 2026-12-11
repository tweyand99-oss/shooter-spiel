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
  // Timos Meshy-Modelle (11.12.2026)
  'meshy_armor_vest_station', 'meshy_barricade_plank', 'meshy_perk_vending_machine', 'meshy_roll_up_gate',
  'meshy_special_weapon_station', 'meshy_workbench',
  'meshy_mystery_box', 'meshy_slag_press', 'meshy_steam_boiler', 'meshy_zombie_containment_cage', 'meshy_blast_furnace',
  'meshy_freight_boxcar', 'meshy_semi_truck', 'meshy_foundry_ladle', 'meshy_reinforced_container', 'meshy_open_wagon',
  'meshy_armed_forklift', 'meshy_zombie_lab_rack', 'meshy_combat_hypercar', 'meshy_server_gaming_lounge',
  'meshy_saschas_wiesel_diorama', 'meshy_mikes_dream_vault_diorama', 'meshy_hypercar_workshop_diorama',
  'meshy_marcos_lounge_diorama',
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
  /** Auf Maß bringen [Breite, Höhe, Tiefe] (0 = folgt dem Seitenverhältnis), siehe `loadFitted`; Unterkante auf y. */
  fit?: [number, number, number];
  /** Mit `fit`: jede Achse einzeln strecken. */
  stretch?: boolean;
  /**
   * Möbel als feste Hindernisse (Dreiecks-Kollision + Navmesh), z. B. in den Diorama-Räumen: unsichtbare Kopie
   * ohne flache Teile (< 0,35 m, Boden/Kleinkram) und ohne Dreiecke in `clear` (freie Gänge, Welt-x1/z1/x2/z2).
   */
  collide?: boolean;
  clear?: [number, number, number, number][];
  /** Um diesen Anteil der Modellhöhe absenken (Bodenplatte eines Dioramas verschwindet im Boden). */
  sinkFrac?: number;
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

/** Timos Meshy-Modelle für Stationen, Türen und Bretter: vor dem Spielstart laden (kein Ruckler mitten im Spiel). */
export const MESHY_PROPS: PropName[] = PROP_NAMES.filter((n) => n.startsWith('meshy_'));
export function preloadProps(names: PropName[]): Promise<void> {
  return Promise.all(names.map((n) => loadProp(n).catch(() => null))).then(() => undefined);
}

/**
 * Lädt ein Modell und gibt eine Kopie zurück, die auf dem Boden steht (Unterkante y = 0), in x/z mittig ist
 * und auf die gewünschten Maße gebracht wird: `size` = [Breite, Höhe, Tiefe]; fehlende/0-Werte folgen dem
 * Seitenverhältnis (nimmt den ersten gesetzten Wert). `stretch`: jede Achse einzeln (z. B. Rolltor).
 * Alle Teile heißen `deko_…` (keine Kollision). Gibt null zurück, wenn die Datei fehlt.
 */
export async function loadFitted(name: PropName, size: [number, number, number], stretch = false): Promise<THREE.Group | null> {
  let src: THREE.Object3D;
  try { src = await loadProp(name); } catch (e) { console.warn(`Modell ${name} fehlt`, e); return null; }
  const inner = src.clone(true);
  const b = new THREE.Box3().setFromObject(inner);
  const dim = b.getSize(new THREE.Vector3());
  const c = b.getCenter(new THREE.Vector3());
  const f = [size[0] / dim.x, size[1] / dim.y, size[2] / dim.z];
  const first = f.find((v) => v > 0 && Number.isFinite(v)) ?? 1;
  const sc = stretch ? f.map((v) => (v > 0 && Number.isFinite(v) ? v : first)) : [first, first, first];
  if (!stretch) { const m = Math.min(...f.filter((v) => v > 0 && Number.isFinite(v))); sc.fill(m); }
  inner.position.set(-c.x * sc[0], -b.min.y * sc[1], -c.z * sc[2]);
  inner.scale.set(sc[0], sc[1], sc[2]);
  inner.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.name = `deko_${name}_${m.name || 'teil'}`; m.castShadow = true; m.receiveShadow = true; }
  });
  const g = new THREE.Group();
  g.name = `deko_${name}`;
  g.add(inner);
  return g;
}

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
  const fitted = await Promise.all(list.map((p) => (p.fit ? loadFitted(p.prop, p.fit, p.stretch) : null)));
  list.forEach((p, i) => {
    const src = loaded.get(p.prop);
    if (!src) return;
    const o: THREE.Object3D = fitted[i] ?? src.clone(true);
    o.name = `deko_${p.prop}_${i}`;
    o.position.set(p.x, p.y, p.z);
    o.rotation.y = p.rotY ?? 0;
    if (!p.fit) o.scale.setScalar(p.scale ?? 1);
    if (p.sinkFrac) o.position.y -= p.sinkFrac * box.setFromObject(o).getSize(size).y;
    const shadow = p.shadow ?? !!p.solid;
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      m.name = `deko_${p.prop}_${i}_${m.name || 'teil'}`;
      m.castShadow = shadow;
      m.receiveShadow = true;
    });
    root.add(o);
    if (p.collide) root.add(collisionCopy(o, `moebel_${p.prop}_${i}`, p.clear ?? []));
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

/** Unsichtbare Kollisionskopie in Weltkoordinaten (ohne flache Teile und freie Gänge), siehe `PropPlacement.collide`. */
function collisionCopy(o: THREE.Object3D, name: string, clear: [number, number, number, number][]): THREE.Mesh {
  o.updateMatrixWorld(true);
  const out: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute('position');
    const idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      if (Math.max(a.y, b.y, c.y) < 0.35) continue;
      const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3;
      if (clear.some(([x1, z1, x2, z2]) => cx > Math.min(x1, x2) && cx < Math.max(x1, x2) && cz > Math.min(z1, z2) && cz < Math.max(z1, z2))) continue;
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  const mesh = new THREE.Mesh(g, hullMat);
  mesh.name = name;
  return mesh;
}

/**
 * Türen (`zone_…`) bekommen Timos Rolltor-Modell; der Kasten bleibt unsichtbar als Kollision.
 * Wird mit der Tür entfernt, wenn die Zone gekauft ist.
 */
export async function dressDoors(root: THREE.Object3D): Promise<void> {
  const doors: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.name.startsWith('zone_')) doors.push(o as THREE.Mesh); });
  await Promise.all(doors.map(async (door) => {
    const p = (door.geometry as THREE.BoxGeometry).parameters;
    if (!p) return;
    const alongX = p.width >= p.depth;
    const gate = await loadFitted('meshy_roll_up_gate', [alongX ? p.width : p.depth, p.height, 0.25], true);
    if (!gate) return;
    gate.position.y = -p.height / 2;
    if (!alongX) gate.rotation.y = Math.PI / 2;
    door.add(gate);
    door.material = hullMat;
  }));
}

/**
 * Bretter der Barrikaden: Meshy-Brett, je Barrikade als ein InstancedMesh (ein Zeichenaufruf statt eines je Brett).
 * Die Brett-Kästen bleiben als unsichtbare Platzhalter; sichtbar sind die ersten `count` Bretter.
 */
export async function dressBoards(groups: THREE.Mesh[][], length: number): Promise<THREE.InstancedMesh[] | null> {
  const plank = await loadFitted('meshy_barricade_plank', [length, 0, 0]);
  if (!plank) return null;
  plank.updateMatrixWorld(true);
  const h = new THREE.Box3().setFromObject(plank).getSize(new THREE.Vector3()).y;
  let src: THREE.Mesh | null = null;
  plank.traverse((o) => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; });
  if (!src) return null;
  const m = src as THREE.Mesh;
  const geo = m.geometry.clone().applyMatrix4(m.matrixWorld).translate(0, -h / 2, 0);
  return groups.map((boards) => {
    const inst = new THREE.InstancedMesh(geo, m.material, boards.length);
    inst.name = 'deko_bretter';
    inst.castShadow = true;
    boards.forEach((b, i) => { b.updateMatrix(); inst.setMatrixAt(i, b.matrix); b.material = hullMat; });
    inst.count = boards.filter((b) => b.visible).length;
    boards[0]?.parent?.add(inst);
    return inst;
  });
}
