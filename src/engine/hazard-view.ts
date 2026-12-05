import * as THREE from 'three';
import type { Hazard, HazardKind } from '../logic/hazards';
import { MAX_HAZARDS } from '../logic/hazards';

const COLORS: Record<HazardKind, number> = { saeure: 0x6fdc2a, brand: 0xff6a1a };

/** Gefahrenflächen als flache, leuchtende Scheiben (ein Draw-Call je Art). */
export class HazardView {
  private readonly meshes: Record<HazardKind, THREE.InstancedMesh>;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(scene: THREE.Object3D) {
    const geo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    const make = (kind: HazardKind) => {
      const mat = new THREE.MeshBasicMaterial({ color: COLORS[kind], transparent: true, opacity: 0.55, depthWrite: false });
      const mesh = new THREE.InstancedMesh(geo, mat, MAX_HAZARDS);
      mesh.name = `gefahr_${kind}`;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      mesh.renderOrder = 1;
      scene.add(mesh);
      return mesh;
    };
    this.meshes = { saeure: make('saeure'), brand: make('brand') };
  }

  sync(list: readonly Hazard[]) {
    const n: Record<HazardKind, number> = { saeure: 0, brand: 0 };
    for (const h of list) {
      const mesh = this.meshes[h.kind];
      // kurz vor dem Verschwinden schrumpfen
      const r = h.radius * Math.min(1, h.left / 0.5);
      this.m.compose(this.v.set(h.pos.x, 0.04 + (h.kind === 'saeure' ? 0.005 : 0), h.pos.z), this.q, this.s.set(r, 1, r));
      mesh.setMatrixAt(n[h.kind]++, this.m);
    }
    for (const k of Object.keys(this.meshes) as HazardKind[]) {
      const mesh = this.meshes[k];
      mesh.count = n[k];
      mesh.visible = n[k] > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
