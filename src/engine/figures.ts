import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

/** Wählbare Spielfiguren. „stehend“: kann als Mitspieler-Figur dienen (die übrigen sind hockend/kniend modelliert). */
/** rig: geriggte Fassung mit Animationen (wird statt file geladen). */
export interface FigureInfo { id: string; name: string; file?: string; rig?: string; stehend: boolean; credit?: string }

export const FIGURES: FigureInfo[] = [
  { id: 'standard', name: 'Standard', stehend: true },
  { id: 'nyxpaw', name: 'Nyxpaw', file: 'nyxpaw-the-midnight-cat-burglar.glb', rig: 'nyxpaw-rig.glb', stehend: true, credit: 'Atahan3D' },
  { id: 'mira', name: 'Mira', file: 'meshy-rig.glb', rig: 'meshy-rig.glb', stehend: true, credit: 'Timo Weyand (Meshy)' },
  { id: 'crimson', name: 'Crimson', file: 'crimson-rig.glb', rig: 'crimson-rig.glb', stehend: true, credit: 'Timo Weyand (Meshy)' },
  { id: 'scarlet', name: 'Scarlet', file: 'scarlet-rig.glb', rig: 'scarlet-rig.glb', stehend: true, credit: 'Timo Weyand (Meshy)' },
  { id: 'sunny', name: 'Sunny', file: 'blond-rig.glb', rig: 'blond-rig.glb', stehend: true, credit: 'Timo Weyand (Meshy)' },
  { id: 'ofelia', name: 'Ofelia', file: 'ofelia.glb', rig: 'ofelia-rig.glb', stehend: true, credit: 'Zizian1987' },
  { id: 'skimaske', name: 'Skimaske', file: 'sexy-gangsta-girl-2.glb', stehend: true, credit: 'EXOTIKA' },
  { id: 'vaelshira', name: 'Vaelshira', file: 'vaelshira-the-crimson-shadowblade.glb', stehend: false, credit: 'Atahan3D' },
  { id: 'kavrina', name: 'Kavrina', file: 'kavrina-the-urban-trailblazer.glb', stehend: false, credit: 'Atahan3D' },
  { id: 'zelinne', name: 'Zelinne', file: 'zelinne-the-olive-night-muse.glb', stehend: false, credit: 'Atahan3D' },
];

/** Muss zu FIGURE_IDS passen (Einstellungen prüfen dagegen). */
export function figureInfo(id: string): FigureInfo {
  return FIGURES.find((f) => f.id === id) ?? FIGURES[0];
}

/** Figurenhöhe im Spiel in Metern. */
export const FIGURE_HEIGHT = 1.75;

const cache = new Map<string, Promise<THREE.Object3D>>();

/**
 * Lädt eine Figur (einmal je Datei), stellt sie auf den Boden (Füße bei y = 0), mittig und
 * auf FIGURE_HEIGHT skaliert (hockende/kniende auf 60 %).
 * Gibt jedes Mal eine eigene Kopie zurück. Blickrichtung: −Z (wie die Spielerfigur).
 * Geriggte Figuren: Animationen stehen in `userData.clips`.
 */
export async function loadFigure(id: string): Promise<THREE.Object3D | null> {
  const info = figureInfo(id);
  if (!info.file) return null;
  const file = info.rig ?? info.file;
  let p = cache.get(file);
  if (!p) {
    p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}assets/figuren/${file}`).then((g) => {
      const root = g.scene;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
        m.castShadow = true;
        if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false; // Hülle passt nicht zur Pose
      });
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      // stehend → volle Höhe; hockend/kniend → etwa 60 % davon (die Originale sind auf ihre eigene Höhe normiert)
      const scale = (FIGURE_HEIGHT * (info.stehend ? 1 : 0.6)) / Math.max(size.y, 1e-3);
      const holder = new THREE.Group();
      root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      holder.add(root);
      holder.scale.setScalar(scale);
      holder.rotation.y = Math.PI; // Modelle schauen nach +Z, das Spiel nach −Z
      const wrap = new THREE.Group();
      wrap.add(holder);
      wrap.userData.clips = g.animations;
      return wrap;
    });
    cache.set(file, p);
  }
  const base = await p;
  const copy = cloneSkinned(base);
  copy.userData.clips = base.userData.clips;
  copy.name = `figur_${info.id}`;
  return copy;
}
