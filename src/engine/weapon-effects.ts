import * as THREE from 'three';

export interface EffectEvent {
  type: 'blitz' | 'explosion' | 'strahl' | 'wirbel';
  points: number[];
  weapon: string;
}

interface Live { obj: THREE.Object3D; left: number; total: number; update?: (k: number, dt: number) => void }

const STRAHL_FARBE: Record<string, number> = { frostrahler: 0x9ff0ff, lavawerfer: 0xff6a1a };

/** Kurze Waffen-Effekte ohne echte Lichter: Blitz, Strahl, Explosion, Wirbel. */
export class WeaponEffects {
  private readonly live: Live[] = [];

  constructor(private readonly scene: THREE.Object3D) {}

  show(e: EffectEvent) {
    switch (e.type) {
      case 'blitz': this.blitz(e.points); break;
      case 'strahl': this.strahl(e.points, STRAHL_FARBE[e.weapon] ?? 0xffffff); break;
      case 'explosion': this.explosion(e.points); break;
      case 'wirbel': this.wirbel(e.points); break;
    }
  }

  update(dt: number) {
    for (const l of this.live) {
      l.left -= dt;
      l.update?.(1 - Math.max(0, l.left) / l.total, dt);
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      if (this.live[i].left > 0) continue;
      const o = this.live[i].obj;
      o.removeFromParent();
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      this.live.splice(i, 1);
    }
  }

  private add(obj: THREE.Object3D, sec: number, update?: Live['update']) {
    this.scene.add(obj);
    this.live.push({ obj, left: sec, total: sec, update });
  }

  /** Gezackte Linie durch alle Punkte (x,y,z …). */
  private blitz(p: number[]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i + 2 < p.length; i += 3) {
      const a = new THREE.Vector3(p[i], p[i + 1], p[i + 2]);
      pts.push(a);
      if (i + 5 < p.length) {
        const b = new THREE.Vector3(p[i + 3], p[i + 4], p[i + 5]);
        for (let k = 1; k < 4; k++) {
          const t = a.clone().lerp(b, k / 4);
          t.x += (Math.random() - 0.5) * 0.35; t.y += (Math.random() - 0.5) * 0.35; t.z += (Math.random() - 0.5) * 0.35;
          pts.push(t);
        }
      }
    }
    // dünne, leuchtende Röhren statt 1-Pixel-Linien
    const g = new THREE.Group();
    g.name = 'effekt_blitz';
    const mat = new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = a.distanceTo(b);
      if (len < 1e-3) continue;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 5, 1, true), mat);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      g.add(seg);
    }
    this.add(g, 0.2, (k) => { mat.opacity = 1 - k; });
  }

  /** Durchsichtiger Kegel vom Lauf nach vorn. */
  private strahl(p: number[], color: number) {
    const from = new THREE.Vector3(p[0], p[1], p[2]);
    const to = new THREE.Vector3(p[3], p[4], p[5]);
    const len = from.distanceTo(to);
    const r = Math.tan(((p[6] ?? 15) / 2) * Math.PI / 180) * len;
    const geo = new THREE.ConeGeometry(r, len, 14, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(geo, mat);
    cone.name = 'effekt_strahl';
    cone.position.copy(from);
    cone.lookAt(to);
    cone.rotateY(Math.PI); // Spitze am Lauf
    this.add(cone, 0.1, (k) => { mat.opacity = 0.35 * (1 - k); });
  }

  /** Wachsende, verblassende Kugel. */
  private explosion(p: number[]) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.8, depthWrite: false });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat);
    ball.name = 'effekt_explosion';
    ball.position.set(p[0], p[1], p[2]);
    const r = p[3] ?? 3;
    this.add(ball, 0.4, (k) => { ball.scale.setScalar(0.3 + r * k); mat.opacity = 0.8 * (1 - k); });
  }

  /** Dunkle, drehende Scheibe mit leuchtendem Kern, 3 s. */
  private wirbel(p: number[]) {
    const g = new THREE.Group();
    g.name = 'effekt_wirbel';
    g.position.set(p[0], 0.05, p[2]);
    const r = p[3] ?? 4;
    const discMat = new THREE.MeshBasicMaterial({ color: 0x3a1a6a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.3, r, 24, 1, 0, Math.PI * 1.6).rotateX(-Math.PI / 2), discMat);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xb06aff }));
    core.position.y = 1;
    g.add(disc, core);
    this.add(g, 3, (k, dt) => {
      disc.rotation.y += dt * 6;
      core.scale.setScalar(1 + Math.sin(k * 40) * 0.15);
      discMat.opacity = 0.5 * (k > 0.85 ? (1 - k) / 0.15 : 1);
    });
  }
}
