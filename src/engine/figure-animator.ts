import * as THREE from 'three';
import { chooseAnim, type AnimClip, type AnimInput } from '../logic/anim-state';
import { Spring3 } from '../logic/spring';

/** Knochen, die der Oberkörper-Clip steuert (alles ab der Wirbelsäule aufwärts inkl. Arme). */
const UPPER = /spine|neck|head|shoulder|arm|hand|brust/;
const FADE = 0.2;

/**
 * Spielt die UAL-Clips einer geriggten Figur: Grund-Clip (Beine/Hüfte) + Oberkörper-Clip,
 * weich überblendet. Brust-/Po-Knochen federn der Bewegung ihres Elternknochens nach.
 * Die Waffe sitzt an der rechten Hand und zeigt in Blickrichtung.
 */
export class FigureAnimator {
  readonly mixer: THREE.AnimationMixer;
  private readonly lower = new Map<string, THREE.AnimationAction>();
  private readonly upper = new Map<string, THREE.AnimationAction>();
  private readonly full = new Map<string, THREE.AnimationAction>();
  private curBase: THREE.AnimationAction | null = null;
  private curUpper: THREE.AnimationAction | null = null;
  current: { base: AnimClip | null; upper: AnimClip | null } = { base: null, upper: null };
  private readonly springs: { bone: THREE.Bone; rest: THREE.Vector3; spring: Spring3; prev: THREE.Vector3 | null; prevVel: THREE.Vector3 | null }[] = [];
  private readonly hand: THREE.Bone | null;
  private weapon: THREE.Object3D | null = null;
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) {
      const boneOf = (t: THREE.KeyframeTrack) => t.name.split('.')[0];
      const lo = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => !UPPER.test(boneOf(t))));
      const up = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => UPPER.test(boneOf(t))));
      this.lower.set(c.name, this.mixer.clipAction(lo));
      this.upper.set(c.name, this.mixer.clipAction(up));
      this.full.set(c.name, this.mixer.clipAction(c));
    }
    for (const once of ['Death01', 'Jump_Start', 'Jump_Land']) {
      const a = this.full.get(once);
      if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    }
    let hand: THREE.Bone | null = null;
    root.traverse((o) => {
      const b = o as THREE.Bone;
      if (!b.isBone) return;
      if (b.name.startsWith('DEF-brust') || b.name.startsWith('DEF-po')) {
        this.springs.push({ bone: b, rest: b.position.clone(), spring: new Spring3(), prev: null, prevVel: null });
      }
      if (b.name === 'DEF-handR' || b.name === 'DEF-hand.R') hand = b; // GLTFLoader entfernt Punkte aus Namen
    });
    this.hand = hand;
  }

  handBone(): THREE.Bone | null { return this.hand; }

  /** Waffe an die rechte Hand hängen (null = keine). */
  setWeapon(obj: THREE.Object3D | null) {
    if (this.weapon) this.weapon.removeFromParent();
    this.weapon = obj;
    if (obj) this.root.add(obj);
  }

  update(dt: number, st: AnimInput, pitch = 0) {
    const want = chooseAnim(st);
    const dead = want.base === 'Death01';
    if (want.base !== this.current.base || dead !== (this.current.base === 'Death01')) {
      const next = (dead ? this.full : this.lower).get(want.base) ?? null;
      this.fadeTo(next, 'base');
    }
    if (want.upper !== this.current.upper) {
      this.fadeTo(want.upper ? this.upper.get(want.upper) ?? null : null, 'upper');
    }
    // ohne Oberkörper-Clip (tot) liefert der volle Clip auch den Oberkörper
    this.current = want;
    this.mixer.update(dt);
    this.root.updateMatrixWorld(true);
    this.updateSprings(dt);
    this.updateWeapon(pitch);
  }

  private fadeTo(next: THREE.AnimationAction | null, slot: 'base' | 'upper') {
    const cur = slot === 'base' ? this.curBase : this.curUpper;
    if (cur === next) return;
    if (cur) cur.fadeOut(FADE);
    if (next) next.reset().setEffectiveWeight(1).fadeIn(FADE).play();
    if (slot === 'base') this.curBase = next; else this.curUpper = next;
  }

  private updateSprings(dt: number) {
    if (dt <= 0) return;
    for (const s of this.springs) {
      const parent = s.bone.parent as THREE.Object3D;
      const p = parent.getWorldPosition(new THREE.Vector3());
      let acc = new THREE.Vector3();
      if (s.prev) {
        const vel = p.clone().sub(s.prev).divideScalar(dt);
        if (s.prevVel) acc = vel.clone().sub(s.prevVel).divideScalar(dt);
        s.prevVel = vel;
      }
      s.prev = p;
      const off = s.spring.update(dt, acc);
      // Weltversatz (Meter) in den Raum des Elternknochens umrechnen
      const q = parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const sc = parent.getWorldScale(this.tmp).x || 1;
      const local = new THREE.Vector3(off.x, off.y, off.z).applyQuaternion(q).divideScalar(sc);
      s.bone.position.copy(s.rest).add(local);
    }
  }

  private updateWeapon(pitch: number) {
    if (!this.weapon || !this.hand) return;
    const w = this.hand.getWorldPosition(new THREE.Vector3());
    this.root.worldToLocal(w);
    this.weapon.position.copy(w);
    this.weapon.rotation.set(pitch, 0, 0);
  }
}

/** Geschwindigkeit/Vertikalbewegung einer Figur aus ihrer Positionsänderung (für Mitspieler). */
export class MotionTracker {
  private prev: THREE.Vector3 | null = null;
  speed = 0;
  vy = 0;
  update(pos: { x: number; y: number; z: number }, dt: number) {
    if (dt <= 0) return;
    if (this.prev) {
      const sp = Math.hypot(pos.x - this.prev.x, pos.z - this.prev.z) / dt;
      this.speed += (sp - this.speed) * Math.min(1, dt * 10);
      this.vy += ((pos.y - this.prev.y) / dt - this.vy) * Math.min(1, dt * 10);
    }
    this.prev = new THREE.Vector3(pos.x, pos.y, pos.z);
  }
}
