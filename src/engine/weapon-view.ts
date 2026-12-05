import * as THREE from 'three';
import type { WeaponId } from '../logic/weapons';

/** Platzhalter-Maße je Waffe (bis Timos Modelle da sind). */
const SHAPE: Record<WeaponId, { len: number; h: number; color: number }> = {
  pistole: { len: 0.22, h: 0.1, color: 0x2b2b2b },
  smg: { len: 0.42, h: 0.12, color: 0x3a3f36 },
  sturmgewehr: { len: 0.62, h: 0.12, color: 0x4a3b2a },
  schrotflinte: { len: 0.7, h: 0.1, color: 0x5b3a22 },
};

/**
 * Waffe in der Ego-Sicht, Mündungsblitz, Treffermarker und Blutflecken.
 * Die Waffe hängt an der Kamera; Decals liegen in der Welt (begrenzt).
 */
export class WeaponView {
  private readonly holder = new THREE.Group();
  private gun: THREE.Mesh | null = null;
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

  setWeapon(id: WeaponId) {
    if (this.gun) this.holder.remove(this.gun);
    const s = SHAPE[id];
    const mat = new THREE.MeshLambertMaterial({ color: s.color, emissive: 0x1a1612 });
    this.gun = new THREE.Mesh(new THREE.BoxGeometry(0.05, s.h * 0.7, s.len), mat);
    this.gun.position.z = -s.len / 2;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.05), mat);
    grip.position.set(0, -0.08, s.len / 2 - 0.06);
    grip.rotation.x = 0.25;
    this.gun.add(grip);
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
