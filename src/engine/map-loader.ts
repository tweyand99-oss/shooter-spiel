import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { init as initRecast, NavMesh, NavMeshQuery } from 'recast-navigation';
import { threeToSoloNavMesh } from '@recast-navigation/three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { parseMarkers, type MapData, type MarkerNode } from '../logic/map-markers';
import type { PhysicsWorld } from './physics';

/** Einstellungen fürs Navmesh: Zombies ca. 1,7 m hoch, Radius 0,3 m. */
const NAV_CONFIG = {
  cs: 0.15,
  ch: 0.1,
  walkableSlopeAngle: 45,
  walkableHeight: 17,
  walkableClimb: 4,
  walkableRadius: 2,
  maxSimplificationError: 1.3,
  maxEdgeLen: 40,
};

export interface Level {
  scene: THREE.Object3D;
  data: MapData;
  navMesh: NavMesh;
  navQuery: NavMeshQuery;
  /** Kauf-Türen je Zone (Mesh + Kollision). */
  doors: Map<string, { mesh: THREE.Object3D; collider: RAPIER.Collider }>;
  /** Barrikaden-Anker (Ansicht hängt hier ihre Bretter ein). */
  barricadeAnchors: Map<string, THREE.Object3D>;
  /** Tür einer Zone öffnen (Mesh weg, Kollision weg). */
  openZone(id: string): void;
}

let recastReady: Promise<void> | null = null;
export const ensureRecast = () => (recastReady ??= initRecast());

const cleanName = (n: string) => n.toLowerCase().replace(/\.\d+$/, '');
const isMarkerName = (n: string) => /^(spieler_start_|zombie_spawn_|barrikade_|waffenkiste_)/.test(n);

/** Wie ein Objekt behandelt wird – nach seinem Namen. */
function classify(mesh: THREE.Mesh): 'tuer' | 'sperre' | 'deko' | 'lava' | 'fest' {
  const n = cleanName(mesh.name);
  if (n.startsWith('zone_')) return 'tuer';
  if (n.startsWith('sperre_')) return 'sperre';
  if (n.startsWith('deko_') || isMarkerName(n)) return 'deko';
  if (n.startsWith('lava_')) return 'lava';
  return 'fest';
}

function trimeshFrom(mesh: THREE.Mesh, physics: PhysicsWorld): RAPIER.Collider {
  const geo = mesh.geometry.index ? mesh.geometry : mesh.geometry.toNonIndexed();
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  const verts = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    verts.set([v.x, v.y, v.z], i * 3);
  }
  const indices = geo.index ? new Uint32Array(geo.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
  return physics.world.createCollider(physics.rapier.ColliderDesc.trimesh(verts, indices));
}

/** Baut aus einer Karten-Szene (GLB oder Graybox) Kollision, Navmesh und Spieldaten. */
export async function buildLevel(root: THREE.Object3D, physics: PhysicsWorld): Promise<Level> {
  await ensureRecast();
  root.updateMatrixWorld(true);

  const nodes: MarkerNode[] = [];
  const navInput: THREE.Mesh[] = [];
  const doors = new Map<string, { mesh: THREE.Object3D; collider: RAPIER.Collider }>();
  const barricadeAnchors = new Map<string, THREE.Object3D>();
  const wp = new THREE.Vector3();
  const ws = new THREE.Vector3();
  const wq = new THREE.Quaternion();
  const we = new THREE.Euler(0, 0, 0, 'YXZ');

  root.traverse((o) => {
    if (o.name) {
      o.matrixWorld.decompose(wp, wq, ws);
      we.setFromQuaternion(wq);
      nodes.push({ name: o.name, position: { x: wp.x, y: wp.y, z: wp.z }, rotationY: we.y, scale: { x: ws.x, y: ws.y, z: ws.z } });
      if (cleanName(o.name).startsWith('barrikade_')) barricadeAnchors.set(cleanName(o.name), o);
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const kind = classify(mesh);
    if (kind === 'fest') {
      trimeshFrom(mesh, physics);
      navInput.push(mesh);
    } else if (kind === 'sperre') {
      trimeshFrom(mesh, physics);
    } else if (kind === 'tuer') {
      const zone = /^zone_(.+)_\d+$/.exec(cleanName(mesh.name))?.[1];
      if (zone) doors.set(zone, { mesh, collider: trimeshFrom(mesh, physics) });
    }
  });

  const data = parseMarkers(nodes);
  const { success, navMesh } = threeToSoloNavMesh(navInput, NAV_CONFIG);
  if (!success || !navMesh) throw new Error('Navmesh konnte nicht erzeugt werden');
  const navQuery = new NavMeshQuery(navMesh);

  return {
    scene: root,
    data,
    navMesh,
    navQuery,
    doors,
    barricadeAnchors,
    openZone(id) {
      const d = doors.get(id);
      if (!d) return;
      d.mesh.removeFromParent();
      physics.world.removeCollider(d.collider, false);
      doors.delete(id);
    },
  };
}

/** Lädt eine Blender-Karte (GLB) und baut daraus das Level. */
export async function loadMap(url: string, physics: PhysicsWorld): Promise<Level> {
  const gltf = await new GLTFLoader().loadAsync(url);
  return buildLevel(gltf.scene, physics);
}
