import * as THREE from 'three';
import type { WeaponId } from '../logic/weapons';

/** Merkmale für die Platzhalter-Modelle (bis echte Modelle kommen). */
type Feature = 'trommel' | 'zielfernrohr' | 'doppellauf' | 'rippen' | 'magazin' | 'trommelmag' | 'spule' | 'tank' | 'bogen' | 'rohr' | 'pumpe' | 'kolben';
interface Shape { len: number; h: number; color: number; features: Feature[]; glow?: number }

/** Maße, Farbe und Merkmale je Waffe [C]. */
export const WEAPON_SHAPES: Record<WeaponId, Shape> = {
  pistole: { len: 0.22, h: 0.1, color: 0x2b2b2b, features: [] },
  revolver: { len: 0.28, h: 0.1, color: 0x6b6b70, features: ['trommel'] },
  hornisse: { len: 0.26, h: 0.11, color: 0x3a3226, features: ['magazin'] },
  smg: { len: 0.42, h: 0.12, color: 0x3a3f36, features: ['magazin'] },
  brummer: { len: 0.46, h: 0.14, color: 0x2e2e33, features: ['magazin', 'kolben'] },
  funke: { len: 0.38, h: 0.11, color: 0x4a4a3a, features: ['magazin'] },
  sturmgewehr: { len: 0.62, h: 0.12, color: 0x4a3b2a, features: ['magazin', 'kolben'] },
  hammerschlag: { len: 0.7, h: 0.13, color: 0x3b3f2a, features: ['magazin', 'kolben', 'zielfernrohr'] },
  feldkarabiner: { len: 0.78, h: 0.1, color: 0x6a4a2a, features: ['kolben'] },
  schrotflinte: { len: 0.7, h: 0.1, color: 0x5b3a22, features: ['pumpe', 'kolben'] },
  zwilling: { len: 0.66, h: 0.1, color: 0x4a3020, features: ['doppellauf', 'kolben'] },
  maehdrescher: { len: 0.68, h: 0.14, color: 0x2a2a2a, features: ['trommelmag', 'kolben'] },
  kettensaege: { len: 0.82, h: 0.15, color: 0x343a2e, features: ['trommelmag', 'rippen', 'kolben'] },
  sturmglocke: { len: 0.86, h: 0.16, color: 0x2b2f33, features: ['magazin', 'rippen', 'kolben'] },
  langer_atem: { len: 0.95, h: 0.1, color: 0x2f3a2c, features: ['zielfernrohr', 'kolben'] },
  habicht: { len: 0.85, h: 0.11, color: 0x3a3a3a, features: ['zielfernrohr', 'magazin', 'kolben'] },
  bolzer: { len: 0.55, h: 0.1, color: 0x5a4030, features: ['bogen', 'kolben'] },
  kanonenrohr: { len: 0.9, h: 0.16, color: 0x3c4a3a, features: ['rohr'] },
  blitzspule: { len: 0.5, h: 0.14, color: 0x2a2c3a, features: ['spule'], glow: 0x6ad8ff },
  frostrahler: { len: 0.6, h: 0.14, color: 0xcfe3f0, features: ['tank', 'rippen'], glow: 0x9ff0ff },
  schwerkraft: { len: 0.55, h: 0.16, color: 0x2a1f3a, features: ['spule', 'rohr'], glow: 0xb06aff },
  lavawerfer: { len: 0.65, h: 0.14, color: 0x3a2a22, features: ['tank'], glow: 0xff6a1a },
  flammenwerfer: { len: 0.7, h: 0.14, color: 0x4a3a28, features: ['tank', 'rohr'], glow: 0xff8a2a },
  nagelpistole: { len: 0.36, h: 0.13, color: 0xc8a020, features: ['magazin'] },
  sprengbolzen: { len: 0.6, h: 0.1, color: 0x3a3028, features: ['bogen', 'kolben'], glow: 0xff3a2a },
  granatwerfer: { len: 0.6, h: 0.16, color: 0x3a4a2e, features: ['trommelmag', 'rohr'] },
  schienenkanone: { len: 0.9, h: 0.14, color: 0x2a3040, features: ['spule', 'rippen'], glow: 0x6ab8ff },
};

/** Baut ein Platzhalter-Waffenmodell, Mündung bei z = −len. */
export function buildWeaponModel(id: WeaponId): THREE.Group {
  const s = WEAPON_SHAPES[id];
  const g = new THREE.Group();
  g.name = `waffe_${id}`;
  const mat = new THREE.MeshLambertMaterial({ color: s.color, emissive: 0x1a1612 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1c1c1c, emissive: 0x0c0c0c });
  const glow = s.glow ? new THREE.MeshBasicMaterial({ color: s.glow }) : null;
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.rotation.x = rx;
    g.add(b);
    return b;
  };
  const cyl = (r: number, len: number, m: THREE.Material, x: number, y: number, z: number, axis: 'z' | 'x' = 'z') => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), m);
    if (axis === 'z') c.rotation.x = Math.PI / 2; else c.rotation.z = Math.PI / 2;
    c.position.set(x, y, z);
    g.add(c);
    return c;
  };
  // Gehäuse, Lauf, Griff
  box(0.05, s.h * 0.7, s.len * 0.65, mat, 0, 0, -s.len * 0.32);
  cyl(0.012, s.len * 0.4, dark, 0, 0.015, -s.len * 0.8);
  box(0.045, 0.11, 0.05, mat, 0, -0.08, -0.06, 0.25);
  for (const f of s.features) {
    switch (f) {
      case 'trommel': cyl(0.03, 0.05, dark, 0, 0.0, -0.08); break;
      case 'zielfernrohr': cyl(0.018, 0.2, dark, 0, s.h * 0.55, -s.len * 0.35); break;
      case 'doppellauf': cyl(0.014, s.len * 0.5, dark, -0.016, 0.02, -s.len * 0.72); cyl(0.014, s.len * 0.5, dark, 0.016, 0.02, -s.len * 0.72); break;
      case 'rippen': for (let i = 0; i < 4; i++) box(0.07, 0.012, 0.012, dark, 0, 0.02, -s.len * (0.55 + i * 0.07)); break;
      case 'magazin': box(0.035, 0.12, 0.05, dark, 0, -0.1, -s.len * 0.3, -0.15); break;
      case 'trommelmag': cyl(0.055, 0.04, dark, 0, -0.08, -s.len * 0.3, 'x'); break;
      case 'kolben': box(0.045, s.h * 0.9, 0.18, mat, 0, -0.02, 0.1); break;
      case 'pumpe': box(0.05, 0.04, 0.12, dark, 0, -0.035, -s.len * 0.6); break;
      case 'bogen': box(0.4, 0.02, 0.03, dark, 0, 0.02, -s.len * 0.85); break;
      case 'rohr': cyl(0.045, s.len * 0.8, mat, 0, 0.03, -s.len * 0.5); break;
      case 'spule': for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 14), glow ?? dark); t.position.set(0, 0.02, -s.len * (0.5 + i * 0.12)); g.add(t); } break;
      case 'tank': { const t = cyl(0.04, 0.2, glow ?? dark, 0, -0.07, -s.len * 0.35); t.scale.set(1, 1, 1); break; }
    }
  }
  return g;
}

/**
 * Waffe in der Ego-Sicht, Mündungsblitz, Treffermarker und Blutflecken.
 * Die Waffe hängt an der Kamera; Decals liegen in der Welt (begrenzt).
 */
export class WeaponView {
  private readonly holder = new THREE.Group();
  private gun: THREE.Object3D | null = null;
  private readonly flash: THREE.Mesh;
  private readonly flashLight: THREE.PointLight;
  private flashLeft = 0;
  private recoil = 0;
  private bob = 0;
  private aim = 0;
  private readonly decals: THREE.Mesh[] = [];
  private readonly decalGeo = new THREE.CircleGeometry(0.12, 10);
  private readonly decalMat = new THREE.MeshBasicMaterial({ color: 0x5a0808, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private hitMarkerEl: HTMLElement | null;
  private hitMarkerLeft = 0;
  maxDecals: number;

  constructor(camera: THREE.Camera, private readonly world: THREE.Object3D, maxDecals = 60) {
    this.maxDecals = maxDecals;
    camera.add(this.holder);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    this.flash.visible = false;
    this.flashLight = new THREE.PointLight(0xffb050, 0, 6, 2);
    this.holder.add(this.flash, this.flashLight);
    this.hitMarkerEl = typeof document !== 'undefined' ? document.getElementById('treffermarker') : null;
  }

  /** Ego-Waffe (inkl. Mündungsfeuer) ein-/ausblenden – aus in der Schulteransicht. */
  setFirstPersonVisible(on: boolean) { this.holder.visible = on; }
  get firstPersonVisible(): boolean { return this.holder.visible; }

  setWeapon(id: WeaponId) {
    if (this.gun) this.holder.remove(this.gun);
    const s = WEAPON_SHAPES[id];
    this.gun = buildWeaponModel(id);
    this.holder.add(this.gun);
    this.flash.position.set(0, 0.02, -s.len - 0.03);
    this.flashLight.position.copy(this.flash.position);
  }

  /** Mündungsblitz + Rückstoß. */
  fire() {
    this.flashLeft = 0.05;
    this.recoil = Math.min(1, this.recoil + 0.6);
  }

  showHitMarker(kill: boolean) {
    this.hitMarkerLeft = kill ? 0.25 : 0.12;
    if (this.hitMarkerEl) {
      this.hitMarkerEl.classList.toggle('kill', kill);
      this.hitMarkerEl.hidden = false;
    }
  }

  /** Blutfleck an Wand/Boden; älteste werden über maxDecals hinaus entfernt. */
  addDecal(point: THREE.Vector3, normal: THREE.Vector3) {
    if (this.maxDecals <= 0) return;
    const d = new THREE.Mesh(this.decalGeo, this.decalMat);
    d.position.copy(point).addScaledVector(normal, 0.01);
    d.lookAt(point.clone().add(normal));
    d.scale.setScalar(0.6 + Math.random() * 0.8);
    this.world.add(d);
    this.decals.push(d);
    while (this.decals.length > this.maxDecals) this.decals.shift()!.removeFromParent();
  }

  update(dt: number, moving: boolean, aiming: boolean, reloadProgress: number) {
    this.aim += ((aiming ? 1 : 0) - this.aim) * Math.min(1, dt * 14);
    if (moving) this.bob += dt * 9;
    const bobAmt = (moving ? 1 : 0) * (1 - this.aim * 0.8);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    const reloadDip = Math.sin(Math.PI * reloadProgress) * 0.25;
    // Hüfte rechts unten → Zielen mittig
    this.holder.position.set(
      0.16 * (1 - this.aim) + Math.sin(this.bob) * 0.012 * bobAmt,
      -0.17 + 0.09 * this.aim + Math.abs(Math.cos(this.bob)) * 0.01 * bobAmt - reloadDip,
      -0.42 + this.recoil * 0.05,
    );
    this.holder.rotation.x = this.recoil * 0.12 - reloadDip * 0.8;

    this.flashLeft -= dt;
    const on = this.flashLeft > 0;
    this.flash.visible = on;
    this.flashLight.intensity = on ? 3 : 0;

    if (this.hitMarkerLeft > 0) {
      this.hitMarkerLeft -= dt;
      if (this.hitMarkerLeft <= 0 && this.hitMarkerEl) this.hitMarkerEl.hidden = true;
    }
  }
}
