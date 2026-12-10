import * as THREE from 'three';

export interface EffectEvent {
  type: 'blitz' | 'explosion' | 'strahl' | 'wirbel' | 'feuerregen' | 'bogen' | 'bolzen' | 'schiene';
  points: number[];
  weapon: string;
}

interface Live { obj: THREE.Object3D; left: number; total: number; update?: (k: number, dt: number) => void }

const STRAHL_FARBE: Record<string, number> = { frostrahler: 0x9ff0ff, lavawerfer: 0xff6a1a, flammenwerfer: 0xff8a2a };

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
      case 'feuerregen': this.feuerregen(e.points); break;
      case 'bogen': this.spur(e.points, 0xffb060, 0.04, 0.5); break;
      case 'schiene': this.spur(e.points, 0x7ac8ff, 0.07, 0.35); break;
      case 'bolzen': this.bolzen(e.points); break;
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

  /**
   * Leuchtende Spur durch die Punkte (x,y,z …): Granaten-Bogen und Schienenkanone.
   * Eine Röhre (ein Draw-Call), verblasst in `sec`.
   */
  private spur(p: number[], color: number, radius: number, sec: number) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i + 2 < p.length; i += 3) pts.push(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(64, pts.length * 4), radius, 5, false), mat);
    tube.name = 'effekt_spur';
    this.add(tube, sec, (k) => { mat.opacity = 0.85 * (1 - k); });
  }

  /** Steckender Sprengbolzen: rot blinkend bis zur Zündung (Punkte x,y,z,Sekunden). */
  private bolzen(p: number[]) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.35), mat);
    bolt.name = 'effekt_bolzen';
    bolt.position.set(p[0], p[1], p[2]);
    const sec = p[3] ?? 1;
    this.add(bolt, sec, (k) => { mat.color.setHex(Math.floor(k * sec * 8) % 2 ? 0xff3020 : 0xffe080); });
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

  /**
   * Feuerregen (F2): über jedem Zombie (Punkte x,z …) fällt Glut vom Himmel, unten schlägt eine Flamme hoch.
   * Wenige gemeinsame Geometrien, ein Material je Teil, nach 1,6 s alles freigegeben.
   */
  private feuerregen(p: number[]) {
    const g = new THREE.Group();
    g.name = 'effekt_feuerregen';
    const glutGeo = new THREE.BoxGeometry(0.16, 0.9, 0.16);
    const flamGeo = new THREE.ConeGeometry(0.55, 2.2, 8, 1, true).translate(0, 1.1, 0);
    const glutMat = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const flamMat = new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const embers: { m: THREE.Mesh; delay: number }[] = [];
    const flames: THREE.Mesh[] = [];
    for (let i = 0; i + 1 < p.length; i += 2) {
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(glutGeo, glutMat);
        m.position.set(p[i] + (Math.random() - 0.5) * 0.8, 18, p[i + 1] + (Math.random() - 0.5) * 0.8);
        embers.push({ m, delay: Math.random() * 0.15 });
        g.add(m);
      }
      const f = new THREE.Mesh(flamGeo, flamMat);
      f.position.set(p[i], 0, p[i + 1]);
      f.scale.setScalar(0.01);
      flames.push(f);
      g.add(f);
    }
    this.add(g, 1.6, (k) => {
      const t = k * 1.6;
      for (const e of embers) {
        const u = Math.min(1, Math.max(0, (t - e.delay) / 0.45)); // 0,45 s Fall
        e.m.position.y = 18 - 17 * u * u;
        e.m.visible = u < 1;
      }
      const fk = Math.max(0, (t - 0.45) / 1.15); // Flamme danach
      for (const f of flames) f.scale.set(1, 0.3 + fk * (1 - fk) * 3, 1);
      flamMat.opacity = fk > 0 ? 0.75 * (1 - fk) : 0;
    });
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
