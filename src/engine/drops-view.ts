import * as THREE from 'three';
import { DROP_CONFIG, type Drop, type DropKind } from '../logic/drops';

/** Form und Farbe je Drop: schwebend, drehend, leuchtend (ohne echte Lichter – die kosten Shader-Neubauten). */
const LOOK: Record<DropKind, { geo: THREE.BufferGeometry; color: number }> = {
  munition: { geo: new THREE.BoxGeometry(0.42, 0.3, 0.26), color: 0xffd34a },
  doppelt: { geo: new THREE.TorusGeometry(0.22, 0.07, 8, 20), color: 0x8fff6a },
  feuerregen: { geo: new THREE.OctahedronGeometry(0.28), color: 0xff4a1a },
  bretter: { geo: new THREE.BoxGeometry(0.6, 0.12, 0.18), color: 0xc8925a },
};
const HALO = new THREE.CircleGeometry(0.55, 20);
/** Lichtsäule, damit Drops auch von weitem auffallen (F2). */
const BEAM = new THREE.CylinderGeometry(0.18, 0.32, 6, 10, 1, true).translate(0, 2.2, 0);

export class DropsView {
  private readonly items = new Map<number, THREE.Group>();
  private t = 0;

  constructor(private readonly scene: THREE.Object3D) {}

  sync(drops: readonly Drop[], dt: number) {
    this.t += dt;
    const seen = new Set<number>();
    for (const d of drops) {
      seen.add(d.id);
      let g = this.items.get(d.id);
      if (!g) {
        g = this.make(d.kind);
        this.items.set(d.id, g);
        this.scene.add(g);
      }
      g.position.set(d.pos.x, 0.9 + Math.sin(this.t * 2 + d.id) * 0.12, d.pos.z);
      g.children[0].rotation.y = this.t * 1.8;
      // in den letzten Sekunden blinken
      g.visible = d.left > DROP_CONFIG.blinkSec || Math.floor(d.left * 6) % 2 === 0;
    }
    for (const [id, g] of this.items) {
      if (seen.has(id)) continue;
      g.removeFromParent();
      g.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.());
      this.items.delete(id);
    }
  }

  private make(kind: DropKind): THREE.Group {
    const g = new THREE.Group();
    g.name = `drop_${kind}`;
    const look = LOOK[kind];
    const icon = new THREE.Mesh(look.geo, new THREE.MeshBasicMaterial({ color: look.color }));
    const halo = new THREE.Mesh(HALO, new THREE.MeshBasicMaterial({ color: look.color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.85;
    const beam = new THREE.Mesh(BEAM, new THREE.MeshBasicMaterial({ color: look.color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    icon.scale.setScalar(1.35);
    g.add(icon, halo, beam);
    return g;
  }
}
