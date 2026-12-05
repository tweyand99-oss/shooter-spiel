import * as THREE from 'three';
import { Crowd, type CrowdAgent, type NavMesh, type NavMeshQuery } from 'recast-navigation';
import type { HitZone } from '../logic/weapons';
import type { ZombieSpeed } from '../logic/rounds';
import type { Barricade } from '../logic/barricade';
import type { Vec3 } from '../logic/vec3';
import type { Player } from './player';

/** Geschwindigkeiten in m/s [C]. */
export const ZOMBIE_SPEED: Record<ZombieSpeed, number> = { gehen: 1.8, laufen: 3.2, rennen: 4.8 };
export const ATTACK = {
  range: 1.3,
  cooldownSec: 1.2,
  schlag: 35,
  tritt: 45,
  trittPushSpeed: 6, // ergibt etwa 1 m Rückstoß
  brettHieb: 50,
  tearSec: 1.5,
} as const;
export const MAX_ZOMBIES = 24;

export type ZombiePart = 'kopf' | 'koerper' | 'arm_l' | 'arm_r' | 'bein_l' | 'bein_r';
const PART_ZONE: Record<ZombiePart, HitZone> = { kopf: 'kopf', koerper: 'koerper', arm_l: 'glied', arm_r: 'glied', bein_l: 'glied', bein_r: 'glied' };

type State = 'zumFenster' | 'reisst' | 'durch' | 'jagt' | 'tot';

export interface BarricadeSpot {
  barricade: Barricade;
  pos: Vec3; // Mitte des Fensters (Boden)
  outside: Vec3;
  inside: Vec3;
}

export class Zombie {
  readonly id: number;
  hp: number;
  readonly maxHp: number;
  state: State;
  frozen = false; // nur für Tests
  crawling = false;
  carryingBoard = false;
  target?: BarricadeSpot;
  readonly mesh: THREE.Group;
  readonly parts: THREE.Mesh[] = [];
  agent: CrowdAgent | null;
  speed: number;
  attackCooldown = 0;
  tearTimer = 0;
  retargetTimer = 0;
  legDamage = { bein_l: 0, bein_r: 0 };
  deadFor = 0;
  walkPhase = Math.random() * 6;
  /** Nur Gast im Koop: Zielposition aus dem Schnappschuss. */
  puppetTarget: Vec3 | null = null;
  puppetVel: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(id: number, hp: number, speed: number, mesh: THREE.Group, agent: CrowdAgent | null, state: State) {
    this.id = id; this.hp = hp; this.maxHp = hp; this.speed = speed; this.mesh = mesh; this.agent = agent; this.state = state;
  }

  get position(): THREE.Vector3 { return this.mesh.position; }

  headPos(): Vec3 {
    const head = this.parts.find((p) => p.userData.part === 'kopf')!;
    const v = new THREE.Vector3();
    head.getWorldPosition(v);
    return { x: v.x, y: v.y, z: v.z };
  }
}

// gemeinsame Geometrien/Materialien für alle Platzhalter-Zombies
const MAT = {
  haut: new THREE.MeshLambertMaterial({ color: 0x6f7d5a }),
  kleidung: new THREE.MeshLambertMaterial({ color: 0x3b3428 }),
  wunde: new THREE.MeshLambertMaterial({ color: 0x5c1010 }),
  brett: new THREE.MeshLambertMaterial({ color: 0x8a6a42 }),
};
const GEO = {
  kopf: new THREE.SphereGeometry(0.15, 10, 8),
  koerper: new THREE.BoxGeometry(0.5, 0.7, 0.3),
  arm: new THREE.BoxGeometry(0.12, 0.6, 0.12),
  bein: new THREE.BoxGeometry(0.16, 0.8, 0.16),
  wunde: new THREE.BoxGeometry(0.2, 0.15, 0.02),
  brett: new THREE.BoxGeometry(0.1, 0.9, 0.03),
};

function buildZombieMesh(id: number): { group: THREE.Group; parts: THREE.Mesh[] } {
  const g = new THREE.Group();
  g.name = `zombie_${id}`;
  g.rotation.order = 'YXZ'; // erst drehen, dann (beim Kriechen/Sterben) kippen
  const parts: THREE.Mesh[] = [];
  const add = (part: ZombiePart, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, pivotY = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.userData = { zombieId: id, zone: PART_ZONE[part], part };
    m.castShadow = true;
    if (pivotY) {
      // Glieder um das Gelenk drehen
      const pivot = new THREE.Group();
      pivot.position.set(x, pivotY, z);
      m.position.set(0, y - pivotY, 0);
      pivot.add(m);
      pivot.name = part;
      g.add(pivot);
    } else {
      m.position.set(x, y, z);
      g.add(m);
    }
    parts.push(m);
    return m;
  };
  add('bein_l', GEO.bein, MAT.kleidung, -0.12, 0.4, 0, 0.8);
  add('bein_r', GEO.bein, MAT.kleidung, 0.12, 0.4, 0, 0.8);
  const body = add('koerper', GEO.koerper, MAT.kleidung, 0, 1.15, 0);
  add('kopf', GEO.kopf, MAT.haut, 0, 1.65, 0.03);
  add('arm_l', GEO.arm, MAT.haut, -0.33, 1.2, 0, 1.45);
  add('arm_r', GEO.arm, MAT.haut, 0.33, 1.2, 0, 1.45);
  const wound = new THREE.Mesh(GEO.wunde, MAT.wunde);
  wound.position.set(0.08, 0.1, -0.16);
  body.add(wound);
  const board = new THREE.Mesh(GEO.brett, MAT.brett);
  board.name = 'brett';
  board.position.set(0.05, -0.35, -0.12);
  board.visible = false;
  g.getObjectByName('arm_r')!.add(board);
  // Arme nach vorn gestreckt
  (g.getObjectByName('arm_l') as THREE.Object3D).rotation.x = -1.2;
  (g.getObjectByName('arm_r') as THREE.Object3D).rotation.x = -1.2;
  return { group: g, parts };
}

export type KillCallback = (z: Zombie, byPlayer: number, zone: HitZone) => void;

/** Zombies: Spawnen, Wegfindung (Crowd im Navmesh), Barrikaden, Angriffe, Treffer, Kriechen. */
export class ZombieSystem {
  readonly list: Zombie[] = [];
  /** Alle trefferbaren Teile (für den Raycast). */
  readonly hitMeshes: THREE.Mesh[] = [];
  /** Niedrige Grafikstufe: entfernte Zombies nur jeden 2. Frame. */
  lowQuality = false;
  private readonly crowd: Crowd | null;
  private nextId = 1;
  private frame = 0;
  private killCbs: KillCallback[] = [];
  private attackCbs: ((z: Zombie, player: Player, kind: 'schlag' | 'tritt' | 'brettHieb', dmg: number) => void)[] = [];
  private tearCbs: ((spot: BarricadeSpot) => void)[] = [];

  constructor(
    private readonly scene: THREE.Object3D,
    navMesh: NavMesh | null,
    private readonly navQuery: NavMeshQuery | null,
    private readonly barricades: BarricadeSpot[],
  ) {
    this.crowd = navMesh ? new Crowd(navMesh, { maxAgents: MAX_ZOMBIES + 4, maxAgentRadius: 0.4 }) : null;
  }

  onKilled(cb: KillCallback) { this.killCbs.push(cb); }
  onAttack(cb: (z: Zombie, player: Player, kind: 'schlag' | 'tritt' | 'brettHieb', dmg: number) => void) { this.attackCbs.push(cb); }
  onBoardTorn(cb: (spot: BarricadeSpot) => void) { this.tearCbs.push(cb); }

  get aliveCount(): number { return this.list.filter((z) => z.state !== 'tot').length; }

  /** Neuen Zombie erzeugen. Mit Barrikade: erst zum Fenster, Bretter abreißen, dann durch. */
  spawn(at: Vec3, health: number, speed: ZombieSpeed, via?: BarricadeSpot, id?: number): Zombie {
    const zid = id ?? this.nextId++;
    if (id !== undefined) this.nextId = Math.max(this.nextId, id + 1);
    const { group, parts } = buildZombieMesh(zid);
    let pos = at;
    if (this.navQuery) {
      const near = this.navQuery.findClosestPoint(at);
      if (near.success) pos = near.point;
    }
    group.position.set(pos.x, pos.y, pos.z);
    this.scene.add(group);
    const mps = ZOMBIE_SPEED[speed];
    const agent = this.crowd
      ? this.crowd.addAgent(pos, {
          radius: 0.35, height: 1.7, maxAcceleration: 12, maxSpeed: mps,
          collisionQueryRange: 2, pathOptimizationRange: 8, separationWeight: 1.5,
        })
      : null;
    const z = new Zombie(zid, health, mps, group, agent, via ? 'zumFenster' : 'jagt');
    z.parts.push(...parts);
    this.hitMeshes.push(...parts);
    if (via) {
      z.target = via;
      agent?.requestMoveTarget(via.outside);
    }
    this.list.push(z);
    return z;
  }

  /** Für Tests: Zombie direkt an (x, z) setzen, ohne Barrikade. */
  debugSpawn(x: number, zPos: number, health: number, speed: ZombieSpeed): Zombie {
    return this.spawn({ x, y: 0, z: zPos }, health, speed);
  }

  /** Treffer: Schaden abziehen, Beine merken (→ Kriechen), Tod melden. */
  hit(z: Zombie, zone: HitZone, dmg: number, byPlayer = 0, part?: ZombiePart): 'lebt' | 'tot' {
    if (z.state === 'tot') return 'tot';
    z.hp -= dmg;
    if (z.hp <= 0) {
      this.kill(z, byPlayer, zone);
      return 'tot';
    }
    if (part === 'bein_l' || part === 'bein_r') {
      z.legDamage[part] += dmg;
      if (!z.crawling && z.legDamage[part] >= z.maxHp * 0.4) this.makeCrawl(z, part);
    }
    return 'lebt';
  }

  makeCrawl(z: Zombie, leg: 'bein_l' | 'bein_r') {
    if (z.crawling) return;
    z.crawling = true;
    z.speed /= 2;
    if (z.agent) z.agent.maxSpeed = z.speed;
    const pivot = z.mesh.getObjectByName(leg);
    if (pivot) {
      pivot.visible = false;
      pivot.traverse((o) => { const i = this.hitMeshes.indexOf(o as THREE.Mesh); if (i >= 0) this.hitMeshes.splice(i, 1); });
    }
  }

  private kill(z: Zombie, byPlayer: number, zone: HitZone) {
    z.state = 'tot';
    z.hp = 0;
    if (z.agent && this.crowd) this.crowd.removeAgent(z.agent);
    z.agent = null;
    for (const p of z.parts) {
      const i = this.hitMeshes.indexOf(p);
      if (i >= 0) this.hitMeshes.splice(i, 1);
    }
    this.killCbs.forEach((cb) => cb(z, byPlayer, zone));
  }

  /** Sofort entfernen (Rundenwechsel, Koop-Gast). */
  remove(z: Zombie) {
    if (z.state !== 'tot') this.kill(z, -1, 'koerper');
    z.mesh.removeFromParent();
    const i = this.list.indexOf(z);
    if (i >= 0) this.list.splice(i, 1);
  }

  update(dt: number, players: Player[]) {
    this.frame++;
    if (this.crowd) this.crowd.update(Math.min(dt, 0.1));
    const living = players.filter((p) => !p.dead);

    for (const z of [...this.list]) {
      if (z.state === 'tot') {
        this.animateDeath(z, dt);
        continue;
      }
      const nearest = this.nearestPlayer(z, living);
      const far = nearest ? nearest.dist > 40 : true;
      const step = this.lowQuality && far ? (this.frame % 2 === 0 ? dt * 2 : 0) : dt;

      if (z.puppetTarget) {
        // Koop-Gast: Lage kommt (interpoliert) vom Host
        const t = z.puppetTarget;
        if (dt > 0) z.puppetVel = { x: (t.x - z.mesh.position.x) / dt, y: 0, z: (t.z - z.mesh.position.z) / dt };
        z.mesh.position.set(t.x, t.y, t.z);
      } else if (z.agent) {
        if (z.frozen) {
          z.agent.teleport(z.mesh.position);
        }
        const p = z.agent.position();
        z.mesh.position.set(p.x, p.y, p.z);
      }
      if (step === 0) continue;

      z.attackCooldown -= step;
      if (!z.frozen && !z.puppetTarget) this.think(z, step, nearest);
      this.animate(z, step);
    }
  }

  private nearestPlayer(z: Zombie, players: Player[]): { player: Player; dist: number } | null {
    let best: { player: Player; dist: number } | null = null;
    for (const p of players) {
      const d = Math.hypot(p.position.x - z.position.x, p.position.z - z.position.z);
      if (!best || d < best.dist) best = { player: p, dist: d };
    }
    return best;
  }

  private think(z: Zombie, dt: number, nearest: { player: Player; dist: number } | null) {
    const pos = z.position;
    const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

    switch (z.state) {
      case 'zumFenster': {
        const t = z.target!;
        if (flat(pos, t.outside) < 0.6) {
          z.state = t.barricade.isOpen ? 'durch' : 'reisst';
          z.tearTimer = 0;
          z.agent?.resetMoveTarget();
          if (z.state === 'durch') z.agent?.requestMoveTarget(t.inside);
        }
        break;
      }
      case 'reisst': {
        const t = z.target!;
        this.face(z, t.pos);
        if (t.barricade.isOpen) {
          z.state = 'durch';
          z.agent?.requestMoveTarget(t.inside);
          break;
        }
        z.tearTimer += dt;
        if (z.tearTimer >= ATTACK.tearSec) {
          z.tearTimer = 0;
          if (t.barricade.tearOff()) {
            z.carryingBoard = true;
            (z.mesh.getObjectByName('brett') as THREE.Object3D).visible = true;
            this.tearCbs.forEach((cb) => cb(t));
          }
        }
        // Spieler direkt am Fenster wird auch durch die Bretter geschlagen
        if (nearest && nearest.dist <= ATTACK.range) this.tryAttack(z, nearest.player);
        break;
      }
      case 'durch': {
        const t = z.target!;
        if (flat(pos, t.inside) < 0.6) {
          z.state = 'jagt';
          z.target = undefined;
          z.retargetTimer = 0;
        }
        break;
      }
      case 'jagt': {
        if (!nearest) { z.agent?.resetMoveTarget(); break; }
        // Läuft er auf ein geschlossenes Fenster zu? Dann erst Bretter runter.
        for (const b of this.barricades) {
          // nur wenn er draußen steht (Seite gegenüber dem Hausinneren)
          const outside = (pos.x - b.pos.x) * (b.inside.x - b.pos.x) + (pos.z - b.pos.z) * (b.inside.z - b.pos.z) < 0;
          if (outside && !b.barricade.isOpen && flat(pos, b.pos) < 0.9) {
            z.target = b;
            z.state = 'reisst';
            z.tearTimer = 0;
            z.agent?.resetMoveTarget();
            return;
          }
        }
        z.retargetTimer -= dt;
        if (nearest.dist <= ATTACK.range * 0.8) {
          z.agent?.resetMoveTarget();
        } else if (z.retargetTimer <= 0) {
          z.agent?.requestMoveTarget(nearest.player.position);
          z.retargetTimer = 0.25;
        }
        if (nearest.dist <= ATTACK.range) {
          this.face(z, nearest.player.position);
          this.tryAttack(z, nearest.player);
        }
        break;
      }
    }
  }

  private tryAttack(z: Zombie, player: Player) {
    if (z.attackCooldown > 0 || player.dead) return;
    z.attackCooldown = ATTACK.cooldownSec;
    let kind: 'schlag' | 'tritt' | 'brettHieb';
    if (z.carryingBoard && Math.random() < 0.6) kind = 'brettHieb';
    else kind = Math.random() < 0.65 || z.crawling ? 'schlag' : 'tritt';
    const dmg = kind === 'brettHieb' ? ATTACK.brettHieb : kind === 'tritt' ? ATTACK.tritt : ATTACK.schlag;
    if (kind === 'brettHieb') {
      z.carryingBoard = false;
      (z.mesh.getObjectByName('brett') as THREE.Object3D).visible = false;
    }
    player.takeDamage(dmg);
    if (kind === 'tritt') player.push(player.position.x - z.position.x, player.position.z - z.position.z, ATTACK.trittPushSpeed);
    (z.mesh.getObjectByName('arm_r') as THREE.Object3D).rotation.x = -2.2; // Ausholbewegung
    this.attackCbs.forEach((cb) => cb(z, player, kind, dmg));
  }

  private face(z: Zombie, p: Vec3) {
    z.mesh.rotation.y = Math.atan2(p.x - z.position.x, p.z - z.position.z);
  }

  private animate(z: Zombie, dt: number) {
    const v = z.agent ? z.agent.velocity() : z.puppetTarget ? z.puppetVel : undefined;
    const speed = v ? Math.hypot(v.x, v.z) : 0;
    if (v && speed > 0.2 && z.state !== 'reisst') z.mesh.rotation.y = Math.atan2(v.x, v.z);
    z.walkPhase += dt * (2 + speed * 2.5);
    const swing = Math.sin(z.walkPhase) * Math.min(1, speed / 2) * 0.6;
    const bl = z.mesh.getObjectByName('bein_l'), br = z.mesh.getObjectByName('bein_r');
    if (bl) bl.rotation.x = swing;
    if (br) br.rotation.x = -swing;
    const ar = z.mesh.getObjectByName('arm_r') as THREE.Object3D;
    ar.rotation.x += (-1.2 + (z.state === 'reisst' ? Math.sin(z.walkPhase * 2) * 0.5 : 0) - ar.rotation.x) * Math.min(1, dt * 6);
    // Kriechen: Körper flach legen
    const targetTilt = z.crawling ? 1.35 : 0;
    z.mesh.rotation.x += (targetTilt - z.mesh.rotation.x) * Math.min(1, dt * 5);
  }

  private animateDeath(z: Zombie, dt: number) {
    z.deadFor += dt;
    z.mesh.rotation.x = Math.max(-Math.PI / 2, z.mesh.rotation.x - dt * 5);
    if (z.deadFor > 2.5) this.remove(z);
  }
}
