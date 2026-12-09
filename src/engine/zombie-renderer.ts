import * as THREE from 'three';
import type { HitZone } from '../logic/weapons';
import type { ZombieKind } from '../logic/zombie-types';

/** Trefferbare Körperteile (Menschen-Zombies, Boss). Hunde nutzen dieselben Namen für ihre Teile. */
export type ZombiePart = 'kopf' | 'koerper' | 'arm_l' | 'arm_r' | 'bein_l' | 'bein_r';
/** Rumpf: die Zone (Brust/Bauch) ergibt sich erst aus der Trefferhöhe, siehe `torsoZone`. */
export const PART_ZONE: Record<ZombiePart, HitZone> = { kopf: 'kopf', koerper: 'koerper', arm_l: 'arm', arm_r: 'arm', bein_l: 'bein', bein_r: 'bein' };
export type Limb = 'arm_l' | 'arm_r' | 'bein_l' | 'bein_r';

/** Was die Spiellogik von der Darstellung eines Zombies sieht. */
export interface ZombieVisual {
  /** Unsichtbarer Wurzelknoten: Position, Drehung, Kippen. Wird selbst nie gezeichnet. */
  root: THREE.Group;
  /** Gelenke (unsichtbar), die die Logik dreht. */
  limbs: Record<Limb, THREE.Object3D>;
  /** Unsichtbare Trefferkörper mit userData { zombieId, zone, part }. */
  parts: THREE.Mesh[];
  setBoard(visible: boolean): void;
  setArmor(helm: boolean, weste: boolean): void;
  /** Sichtbare Panzerteile. */
  readonly armor: { helm: boolean; weste: boolean };
  hideLimb(name: Limb): void;
}

// Gemeinsame Geometrien. Die unsichtbaren Stellvertreter nutzen sie auch für den Raycast.
const GEO = {
  kopf: new THREE.SphereGeometry(0.15, 10, 8),
  koerper: new THREE.BoxGeometry(0.5, 0.7, 0.3),
  arm: new THREE.BoxGeometry(0.12, 0.6, 0.12),
  bein: new THREE.BoxGeometry(0.16, 0.8, 0.16),
  wunde: new THREE.BoxGeometry(0.2, 0.15, 0.02),
  brett: new THREE.BoxGeometry(0.1, 0.9, 0.03),
  helm: new THREE.SphereGeometry(0.175, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  weste: new THREE.BoxGeometry(0.56, 0.5, 0.36),
  glut: new THREE.BoxGeometry(0.3, 0.4, 0.02),
  hund_koerper: new THREE.BoxGeometry(0.3, 0.3, 0.75),
  hund_kopf: new THREE.BoxGeometry(0.22, 0.22, 0.3),
  hund_bein: new THREE.BoxGeometry(0.08, 0.4, 0.08),
};
type VisKey = keyof typeof GEO;

/** Pro Darstellungs-Schlüssel ein InstancedMesh. Farben kommen über instanceColor (Material weiß). */
const SPEC: Record<VisKey, { glow?: boolean; shadow?: boolean }> = {
  kopf: {}, koerper: { shadow: true }, arm: {}, bein: {}, wunde: {}, brett: {}, helm: {}, weste: {},
  glut: { glow: true }, hund_koerper: { shadow: true }, hund_kopf: {}, hund_bein: {},
};

const COLOR = {
  kleidung: 0x3b3428, wunde: 0x5c1010, brett: 0x8a6a42, panzer: 0x2b2e30, glut: 0xff6a1a, hund: 0x4a3328,
};
/** Hautfarbe je Art (normal = bisheriges Grün-Grau). */
export const KIND_SKIN: Record<ZombieKind, number> = {
  normal: 0x6f7d5a, kreischer: 0xa4ad92, brocken: 0x56603f, kriecher: 0x7d7a6a,
  gepanzert: 0x6f7d5a, lava: 0x8a3a1a, hund: 0x4a3328, boss: 0x3a2a22,
};
/** Größe je Art. */
export const KIND_SCALE: Record<ZombieKind, number> = {
  normal: 1, kreischer: 0.95, brocken: 1.25, kriecher: 1, gepanzert: 1.05, lava: 1, hund: 1, boss: 1.35, // Boss ≈ 2,4 m
};

const tmpColor = new THREE.Color();

function proxy(key: VisKey, color: number, ud: Record<string, unknown> = {}): THREE.Mesh {
  const m = new THREE.Mesh(GEO[key]);
  m.userData = { ...ud, vis: key, tint: color };
  return m;
}

function buildHumanoid(id: number, kind: ZombieKind): ZombieVisual {
  const root = new THREE.Group();
  root.name = `zombie_${id}`;
  root.rotation.order = 'YXZ'; // erst drehen, dann (beim Kriechen/Sterben) kippen
  root.visible = false; // gezeichnet wird über die Instanzen
  root.scale.setScalar(KIND_SCALE[kind]);
  const skin = KIND_SKIN[kind];
  const parts: THREE.Mesh[] = [];
  const limbs = {} as Record<Limb, THREE.Object3D>;
  const add = (part: ZombiePart, key: VisKey, color: number, x: number, y: number, z: number, pivotY = 0) => {
    const m = proxy(key, color, { zombieId: id, zone: PART_ZONE[part], part });
    if (pivotY) {
      const pivot = new THREE.Group();
      pivot.position.set(x, pivotY, z);
      m.position.set(0, y - pivotY, 0);
      pivot.add(m);
      pivot.name = part;
      root.add(pivot);
      limbs[part as Limb] = pivot;
    } else {
      m.position.set(x, y, z);
      root.add(m);
    }
    parts.push(m);
    return m;
  };
  add('bein_l', 'bein', COLOR.kleidung, -0.12, 0.4, 0, 0.8);
  add('bein_r', 'bein', COLOR.kleidung, 0.12, 0.4, 0, 0.8);
  const body = add('koerper', 'koerper', COLOR.kleidung, 0, 1.15, 0);
  const head = add('kopf', 'kopf', skin, 0, 1.65, 0.03);
  add('arm_l', 'arm', skin, -0.33, 1.2, 0, 1.45);
  add('arm_r', 'arm', skin, 0.33, 1.2, 0, 1.45);
  const wound = proxy('wunde', COLOR.wunde);
  wound.position.set(0.08, 0.1, -0.16);
  body.add(wound);
  const board = proxy('brett', COLOR.brett);
  board.name = 'brett';
  board.position.set(0.05, -0.35, -0.12);
  board.visible = false;
  limbs.arm_r.add(board);
  const helm = proxy('helm', COLOR.panzer);
  helm.position.set(0, 0.02, 0);
  helm.visible = false;
  head.add(helm);
  const weste = proxy('weste', COLOR.panzer);
  weste.visible = false;
  body.add(weste);
  if (kind === 'lava' || kind === 'boss') {
    const glut = proxy('glut', COLOR.glut);
    glut.position.set(0, 0.05, 0.16);
    body.add(glut);
  }
  // Arme nach vorn gestreckt
  limbs.arm_l.rotation.x = -1.2;
  limbs.arm_r.rotation.x = -1.2;
  return {
    root, limbs, parts,
    setBoard(v) { board.visible = v; },
    setArmor(h, w) { helm.visible = h; weste.visible = w; },
    get armor() { return { helm: helm.visible, weste: weste.visible }; },
    hideLimb(name) { limbs[name].visible = false; },
  };
}

/** Hund: Rumpf, Kopf, vier Beine. Die Vorderbeine heißen arm_l/arm_r, damit die Logik gleich bleibt. */
function buildDog(id: number): ZombieVisual {
  const root = new THREE.Group();
  root.name = `zombie_${id}`;
  root.rotation.order = 'YXZ';
  root.visible = false;
  const parts: THREE.Mesh[] = [];
  const limbs = {} as Record<Limb, THREE.Object3D>;
  const body = proxy('hund_koerper', COLOR.hund, { zombieId: id, zone: 'koerper', part: 'koerper' });
  body.position.set(0, 0.55, 0);
  root.add(body); parts.push(body);
  const head = proxy('hund_kopf', 0x3a2620, { zombieId: id, zone: 'kopf', part: 'kopf' });
  head.position.set(0, 0.72, 0.5);
  root.add(head); parts.push(head);
  const legs: [Limb, number, number][] = [['arm_l', -0.11, 0.28], ['arm_r', 0.11, 0.28], ['bein_l', -0.11, -0.28], ['bein_r', 0.11, -0.28]];
  for (const [name, x, z] of legs) {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, 0.45, z);
    const leg = proxy('hund_bein', COLOR.hund, { zombieId: id, zone: 'bein', part: name });
    leg.position.set(0, -0.2, 0);
    pivot.add(leg);
    root.add(pivot);
    limbs[name] = pivot;
    parts.push(leg);
  }
  return {
    root, limbs, parts,
    setBoard() { /* Hunde tragen keine Bretter */ },
    setArmor() { /* keine Panzerung */ },
    armor: { helm: false, weste: false },
    hideLimb(name) { limbs[name].visible = false; },
  };
}

/**
 * Zeichnet alle Zombies mit wenigen InstancedMeshes (ein Draw-Call je Körperteil-Art statt je Zombie).
 * Die Logik bewegt unsichtbare Object3D-Gelenke; update() kopiert deren Weltmatrizen in die Instanzen.
 */
export class ZombieRenderer {
  private readonly visuals = new Map<number, ZombieVisual>();
  private readonly meshes = new Map<VisKey, THREE.InstancedMesh>();
  private readonly counts = new Map<VisKey, number>();

  constructor(private readonly scene: THREE.Object3D, private readonly max = 32) {}

  add(id: number, kind: ZombieKind): ZombieVisual {
    const v = kind === 'hund' ? buildDog(id) : buildHumanoid(id, kind);
    this.visuals.set(id, v);
    this.scene.add(v.root);
    return v;
  }

  remove(id: number) {
    const v = this.visuals.get(id);
    if (!v) return;
    v.root.removeFromParent();
    this.visuals.delete(id);
  }

  get size(): number { return this.visuals.size; }

  private mesh(key: VisKey): THREE.InstancedMesh {
    let m = this.meshes.get(key);
    if (!m) {
      const spec = SPEC[key];
      // Basis-Hund-Rumpf braucht Platz für viele Hunde; alle anderen reichen mit max
      const cap = this.max * (key === 'hund_bein' ? 4 : 1);
      const mat = spec.glow ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : new THREE.MeshLambertMaterial({ color: 0xffffff });
      m = new THREE.InstancedMesh(GEO[key], mat, cap);
      m.name = `zombie_inst_${key}`;
      m.frustumCulled = false; // die Instanzen bewegen sich, eine feste Hüllkugel wäre falsch
      m.castShadow = !!spec.shadow;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, tmpColor.set(0xffffff));
      this.scene.add(m);
      this.meshes.set(key, m);
    }
    return m;
  }

  /** Nach der Logik und vor dem Zeichnen aufrufen. */
  update() {
    this.counts.clear();
    for (const v of this.visuals.values()) {
      v.root.updateMatrixWorld(true);
      for (const c of v.root.children) this.collect(c);
    }
    for (const [key, m] of this.meshes) {
      const n = this.counts.get(key) ?? 0;
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  private collect(o: THREE.Object3D) {
    if (!o.visible) return; // versteckte Gelenke (abgeschossene Beine) und ihre Kinder
    const key = o.userData.vis as VisKey | undefined;
    if (key) {
      const m = this.mesh(key);
      const i = this.counts.get(key) ?? 0;
      if (i < m.instanceMatrix.count) {
        m.setMatrixAt(i, o.matrixWorld);
        m.setColorAt(i, tmpColor.set(o.userData.tint as number));
        this.counts.set(key, i + 1);
      }
    }
    for (const c of o.children) this.collect(c);
  }
}
