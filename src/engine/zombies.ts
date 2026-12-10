import * as THREE from 'three';
import { Crowd, type CrowdAgent, type NavMesh, type NavMeshQuery } from 'recast-navigation';
import type { HitZone } from '../logic/weapons';
import type { ZombieSpeed } from '../logic/rounds';
import type { Barricade } from '../logic/barricade';
import type { Vec3 } from '../logic/vec3';
import type { Player } from './player';
import type { PhysicsWorld } from './physics';
import type RAPIER from '@dimforge/rapier3d-compat';
import { ZombieRenderer, type ZombiePart, type ZombieVisual } from './zombie-renderer';
import { ZOMBIE_STATS, type ZombieKind } from '../logic/zombie-types';
import { HazardField, type Hazard, type HazardKind } from '../logic/hazards';
import { applyArmorHit, newArmor, type Armor } from '../logic/armor';

/** Geschwindigkeiten in m/s [C]. */
/** m/s; Sprinter bleiben unter dem Gehtempo des Spielers (4,5), wie bei CoD nie schneller als ein sprintender Spieler. */
export const ZOMBIE_SPEED: Record<ZombieSpeed, number> = { gehen: 1.6, laufen: 3.0, rennen: 4.4 };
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
/** Mutanten-Hund [C]. */
/** Hund [C]; 08.12.: langsamer und schwächer (Biss 25 → 15, Abstand 0,8 → 1,0 s). */
export const DOG = { bite: 15, range: 1.1, cooldownSec: 1.0 } as const;
export type AttackKind = 'schlag' | 'tritt' | 'brettHieb' | 'biss';
/** Boss „Schlackenriese“ [C]. */
export const BOSS = {
  punch: 60, range: 2, cooldownSec: 1.6,
  stompEverySec: 8, windupSec: 1, stompRadius: 4, stompDamage: 40, stompPush: 8,
} as const;
/** Körper-Kapseln, an denen Spieler anstoßen [C]: Radius und Höhe je Art. */
const BODY: Partial<Record<ZombieKind, { r: number; h: number }>> = { hund: { r: 0.3, h: 0.8 }, boss: { r: 0.7, h: 2.4 } };
const BODY_DEFAULT = { r: 0.3, h: 1.8 };
/** Sonder-Zombies [C]. */
export const SPECIAL = {
  screamRange: 15,
  screamCooldownSec: 12,
  screamHurry: 2,
  lavaTrailSec: 0.5,
  /** Steht er still, entsteht keine neue Fläche (sonst stapeln sich die Schäden). */
  lavaTrailMinMove: 0.5,
} as const;

export type { ZombiePart } from './zombie-renderer';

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
  kind: ZombieKind = 'normal';
  visual!: ZombieVisual;
  /** Nur Gepanzerte. */
  armor?: Armor;
  screamCooldown = 0;
  trailTimer = 0;
  /** Wo die letzte Brandfläche liegt (Lava-Zombie legt nur nach Bewegung eine neue). */
  lastTrail: Vec3 | null = null;
  flashLeft = 0;
  /** Boss: Zeit bis zum nächsten Stampfer und laufendes Ausholen. */
  stompTimer: number = BOSS.stompEverySec;
  windup = 0;
  /** Frost: Tempo-Faktor und Restdauer. */
  slowLeft = 0;
  slowFactor = 1;
  /** Brand: Schaden pro Sekunde, Restdauer, Schütze. */
  burnLeft = 0;
  /** Munitionsart Verwirrung: kämpft so lange gegen andere Zombies statt gegen Spieler. */
  confusedLeft = 0;
  confusedBy = -1;
  burnDps = 0;
  burnBy = -1;
  /** Zeit im Kern eines Schwerkraft-Wirbels. */
  vortexTime = 0;
  /** Aktueller Tempo-Faktor (Frost). */
  get speedFactor(): number { return this.slowLeft > 0 ? this.slowFactor : 1; }
  /** Kinematischer Körper, an dem Spieler anstoßen. */
  body: RAPIER.RigidBody | null = null;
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
  /** Sichtbare Panzerteile (Host und Gast). */
  get armorVisible(): { helm: boolean; weste: boolean } { return this.visual.armor; }

  headPos(): Vec3 {
    const head = this.parts.find((p) => p.userData.part === 'kopf')!;
    const v = new THREE.Vector3();
    head.getWorldPosition(v);
    return { x: v.x, y: v.y, z: v.z };
  }
}

export type KillCallback = (z: Zombie, byPlayer: number, zone: HitZone) => void;

/** Zombies: Spawnen, Wegfindung (Crowd im Navmesh), Barrikaden, Angriffe, Treffer, Kriechen. */
export class ZombieSystem {
  readonly list: Zombie[] = [];
  /** Alle trefferbaren Teile (für den Raycast). */
  readonly hitMeshes: THREE.Mesh[] = [];
  /** Niedrige Grafikstufe: entfernte Zombies nur jeden 2. Frame. */
  lowQuality = false;
  /** Zeichnet alle Zombies gebündelt (Instancing). */
  readonly renderer: ZombieRenderer;
  private readonly crowd: Crowd | null;
  private nextId = 1;
  private frame = 0;
  private killCbs: KillCallback[] = [];
  private attackCbs: ((z: Zombie, player: Player, kind: AttackKind, dmg: number) => void)[] = [];
  private tearCbs: ((spot: BarricadeSpot) => void)[] = [];
  private screamCbs: ((z: Zombie) => void)[] = [];
  /** Laute (Paket 1.6): Schmerz, Tod, Angriff. */
  private voiceCbs: ((z: Zombie, cat: 'schmerz' | 'tod' | 'angriff') => void)[] = [];
  private armorCbs: ((z: Zombie, part: 'helm' | 'weste') => void)[] = [];
  private stompCbs: ((z: Zombie, hit: Player[]) => void)[] = [];
  private living: Player[] = [];
  private physics: PhysicsWorld | null = null;
  /** Säure- und Brandflächen (schaden nur Spielern). */
  readonly hazards = new HazardField();
  /** Aktuelle Runde (für die Panzerung). */
  round = 1;

  constructor(
    scene: THREE.Object3D,
    navMesh: NavMesh | null,
    private readonly navQuery: NavMeshQuery | null,
    private readonly barricades: BarricadeSpot[],
  ) {
    this.renderer = new ZombieRenderer(scene, MAX_ZOMBIES + 8);
    this.crowd = navMesh ? new Crowd(navMesh, { maxAgents: MAX_ZOMBIES + 4, maxAgentRadius: 0.4 }) : null;
  }

  onKilled(cb: KillCallback) { this.killCbs.push(cb); }
  onAttack(cb: (z: Zombie, player: Player, kind: AttackKind, dmg: number) => void) { this.attackCbs.push(cb); }
  onBoardTorn(cb: (spot: BarricadeSpot) => void) { this.tearCbs.push(cb); }
  /** Kreischer hat geschrien. */
  onScream(cb: (z: Zombie) => void) { this.screamCbs.push(cb); }
  onVoice(cb: (z: Zombie, cat: 'schmerz' | 'tod' | 'angriff') => void) { this.voiceCbs.push(cb); }
  private hazardCbs: ((h: Hazard) => void)[] = [];
  /** Neue Gefahrenfläche (für den Koop-Gast). */
  onHazard(cb: (h: Hazard) => void) { this.hazardCbs.push(cb); }
  private addHazard(kind: HazardKind, z: Zombie) {
    const h = this.hazards.add(kind, { x: z.position.x, y: 0, z: z.position.z });
    this.hazardCbs.forEach((cb) => cb(h));
  }

  /** Ziel neu anfordern, nachdem der Zombie versetzt wurde (Teleport löscht das Ziel des Agenten). */
  repath(z: Zombie) {
    if (!z.agent || z.state === 'tot') return;
    const t = z.target;
    if (z.state === 'zumFenster' && t) z.agent.requestMoveTarget(t.outside);
    else if ((z.state === 'durch' || z.state === 'reisst') && t) z.agent.requestMoveTarget(z.state === 'durch' ? t.inside : t.outside);
    else if (z.state === 'jagt') z.retargetTimer = 0;
  }

  /** Frost: Zombie für `sec` Sekunden auf `factor` seines Tempos bremsen. */
  slow(z: Zombie, factor: number, sec: number) {
    if (z.state === 'tot') return;
    z.slowFactor = Math.min(z.slowLeft > 0 ? z.slowFactor : 1, factor);
    z.slowLeft = Math.max(z.slowLeft, sec);
    this.applySpeed(z);
  }

  /** Faustschlag (Perk, Paket 4): Zombie ein Stück wegschleudern (auf dem Navmesh) und kurz taumeln lassen. */
  shove(z: Zombie, dx: number, dz: number, dist: number) {
    if (z.state === 'tot' || z.kind === 'boss') return; // Boss ist immun
    if (dist <= 0.05) { this.slow(z, 0.2, 0.8); return; }
    const l = Math.hypot(dx, dz) || 1;
    const to = { x: z.position.x + (dx / l) * dist, y: z.position.y, z: z.position.z + (dz / l) * dist };
    if (z.agent) z.agent.teleport(to);
    else z.mesh.position.set(to.x, to.y, to.z);
    this.slow(z, 0.2, 0.8);
  }

  /** Verwirrung (Munitionsart, Paket 2B): `sec` Sekunden lang greift der Zombie andere Zombies an. */
  confuse(z: Zombie, sec: number, byPlayer: number) {
    if (z.state === 'tot' || z.kind === 'boss') return;
    z.confusedLeft = Math.max(z.confusedLeft, sec);
    z.confusedBy = byPlayer;
  }

  /** Brand: `dps` Schaden pro Sekunde für `sec` Sekunden; Kill zählt für `byPlayer`. */
  burn(z: Zombie, dps: number, sec: number, byPlayer: number) {
    if (z.state === 'tot') return;
    z.burnDps = Math.max(z.burnLeft > 0 ? z.burnDps : 0, dps);
    z.burnLeft = Math.max(z.burnLeft, sec);
    z.burnBy = byPlayer;
  }

  private applySpeed(z: Zombie) {
    z.agent?.updateParameters({ maxSpeed: z.speed * z.speedFactor });
  }

  /** Frost und Brand abarbeiten (nur Host, nur lebende). */
  private updateStatus(z: Zombie, dt: number) {
    if (z.slowLeft > 0) {
      z.slowLeft -= dt;
      if (z.slowLeft <= 0) { z.slowLeft = 0; z.slowFactor = 1; this.applySpeed(z); }
    }
    if (z.burnLeft > 0) {
      const t = Math.min(dt, z.burnLeft);
      z.burnLeft -= dt;
      this.hit(z, 'koerper', z.burnDps * t, z.burnBy);
      if (z.burnLeft <= 0) { z.burnLeft = 0; z.burnDps = 0; }
    }
    if (z.confusedLeft > 0) z.confusedLeft = Math.max(0, z.confusedLeft - dt);
  }

  /** Verwirrter Zombie: zum nächsten anderen Zombie laufen und ihn schlagen (Kill zählt für den Schützen). */
  private thinkConfused(z: Zombie, dt: number) {
    let best: Zombie | null = null;
    let bd = Infinity;
    for (const o of this.list) {
      if (o === z || o.state === 'tot' || o.confusedLeft > 0) continue;
      const d = Math.hypot(o.position.x - z.position.x, o.position.z - z.position.z);
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) { z.agent?.resetMoveTarget(); return; }
    z.retargetTimer -= dt;
    if (bd > ATTACK.range * 0.8 && z.retargetTimer <= 0) {
      z.agent?.requestMoveTarget(best.position);
      z.retargetTimer = 0.25;
    }
    if (bd <= ATTACK.range && z.attackCooldown <= 0) {
      this.face(z, best.position);
      z.attackCooldown = 1;
      // ein Schlag nimmt 20 % der LP (Boss nur wenig: die Obergrenze je Treffer gilt dort nicht, also 3 %)
      this.hit(best, 'koerper', best.maxHp * (best.kind === 'boss' ? 0.03 : 0.2), z.confusedBy);
    }
  }

  /** Ab jetzt bekommt jeder Zombie eine Körper-Kapsel, an der Spieler anstoßen. */
  attachPhysics(physics: PhysicsWorld) { this.physics = physics; }

  private addBody(z: Zombie) {
    if (!this.physics) return;
    const R = this.physics.rapier;
    const b = BODY[z.kind] ?? BODY_DEFAULT;
    const half = Math.max(0.05, b.h / 2 - b.r);
    z.body = this.physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(z.position.x, z.position.y + b.h / 2, z.position.z));
    this.physics.world.createCollider(R.ColliderDesc.capsule(half, b.r), z.body);
    z.body.userData = { zombieId: z.id, h: b.h };
  }

  private removeBody(z: Zombie) {
    if (z.body && this.physics) this.physics.world.removeRigidBody(z.body);
    z.body = null;
  }

  private syncBody(z: Zombie) {
    if (!z.body) return;
    const h = (z.body.userData as { h: number }).h;
    // Kriechende liegen flach: Kapsel nach unten, damit man über sie hinweg nicht hängen bleibt
    const y = z.crawling ? z.position.y - h / 2 + 0.35 : z.position.y + h / 2;
    z.body.setNextKinematicTranslation({ x: z.position.x, y, z: z.position.z });
  }

  /** Schockwelle des Bosses (mit den getroffenen Spielern). */
  onStomp(cb: (z: Zombie, hit: Player[]) => void) { this.stompCbs.push(cb); }
  /** Helm oder Weste eines Gepanzerten ist gebrochen. */
  onArmorBreak(cb: (z: Zombie, part: 'helm' | 'weste') => void) { this.armorCbs.push(cb); }

  get aliveCount(): number { return this.list.filter((z) => z.state !== 'tot').length; }

  /** Neuen Zombie erzeugen. Mit Barrikade: erst zum Fenster, Bretter abreißen, dann durch. */
  spawn(at: Vec3, health: number, speed: ZombieSpeed, via?: BarricadeSpot, id?: number, kind: ZombieKind = 'normal'): Zombie {
    const zid = id ?? this.nextId++;
    if (id !== undefined) this.nextId = Math.max(this.nextId, id + 1);
    const visual = this.renderer.add(zid, kind);
    const group = visual.root, parts = visual.parts;
    let pos = at;
    if (this.navQuery) {
      const near = this.navQuery.findClosestPoint(at);
      if (near.success) pos = near.point;
    }
    group.position.set(pos.x, pos.y, pos.z);
    const st = ZOMBIE_STATS[kind];
    const mps = st.fixedSpeed ?? ZOMBIE_SPEED[speed] * st.speedFactor;
    const agent = this.crowd
      ? this.crowd.addAgent(pos, {
          radius: 0.35, height: 1.7, maxAcceleration: 12, maxSpeed: mps,
          collisionQueryRange: 2, pathOptimizationRange: 8, separationWeight: 1.5,
        })
      : null;
    const z = new Zombie(zid, health, mps, group, agent, via ? 'zumFenster' : 'jagt');
    z.kind = kind;
    z.visual = visual;
    if (kind === 'kriecher') z.crawling = true; // von Anfang an flach, volle Kriech-Geschwindigkeit
    if (kind === 'gepanzert') {
      z.armor = newArmor(this.round);
      visual.setArmor(true, true);
    }
    z.parts.push(...parts);
    this.hitMeshes.push(...parts);
    if (via) {
      z.target = via;
      agent?.requestMoveTarget(via.outside);
    }
    this.addBody(z);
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
    if (z.armor) {
      const r = applyArmorHit(z.armor, zone, dmg);
      dmg = r.hpDamage;
      if (r.broke) {
        z.visual.setArmor(z.armor.helm > 0, z.armor.weste > 0);
        this.armorCbs.forEach((cb) => cb(z, r.broke!));
      }
      if (dmg <= 0) return 'lebt';
    }
    z.hp -= dmg;
    if (z.hp <= 0) {
      this.kill(z, byPlayer, zone);
      this.voiceCbs.forEach((cb) => cb(z, 'tod'));
      return 'tot';
    }
    if (dmg >= 1) this.voiceCbs.forEach((cb) => cb(z, 'schmerz')); // Brand-Ticks unter 1 LP zählen nicht
    if (part === 'bein_l' || part === 'bein_r') {
      z.legDamage[part] += dmg;
      if (!z.crawling && z.legDamage[part] >= z.maxHp * 0.4) this.makeCrawl(z, part);
    }
    return 'lebt';
  }

  makeCrawl(z: Zombie, leg: 'bein_l' | 'bein_r') {
    if (z.crawling || z.kind === 'hund' || z.kind === 'boss') return; // Hunde und Boss bleiben auf den Beinen
    z.crawling = true;
    z.speed /= 2;
    this.applySpeed(z);
    const pivot = z.visual.limbs[leg];
    if (pivot) {
      z.visual.hideLimb(leg);
      pivot.traverse((o) => { const i = this.hitMeshes.indexOf(o as THREE.Mesh); if (i >= 0) this.hitMeshes.splice(i, 1); });
    }
  }

  private kill(z: Zombie, byPlayer: number, zone: HitZone) {
    z.state = 'tot';
    z.hp = 0;
    this.removeBody(z);
    if (z.flashLeft > 0) { z.flashLeft = 0; this.setHeadTint(z, null); }
    if (z.kind === 'brocken' && byPlayer >= 0) this.addHazard('saeure', z);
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
    this.renderer.remove(z.id);
    const i = this.list.indexOf(z);
    if (i >= 0) this.list.splice(i, 1);
  }

  update(dt: number, players: Player[]) {
    this.frame++;
    if (this.crowd) this.crowd.update(Math.min(dt, 0.1));
    this.hazards.update(dt);
    const living = players.filter((p) => !p.dead);
    this.living = living;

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
      this.syncBody(z);
      if (step === 0) continue;

      z.attackCooldown -= step;
      if (!z.puppetTarget) {
        this.updateStatus(z, step);
        if ((z.state as string) === 'tot') continue;
        this.special(z, step, nearest);
      }
      if (!z.frozen && !z.puppetTarget) this.think(z, step, nearest);
      this.animate(z, step);
    }
    this.renderer.update();
  }

  private nearestPlayer(z: Zombie, players: Player[]): { player: Player; dist: number } | null {
    let best: { player: Player; dist: number } | null = null;
    for (const p of players) {
      const d = Math.hypot(p.position.x - z.position.x, p.position.z - z.position.z);
      if (!best || d < best.dist) best = { player: p, dist: d };
    }
    return best;
  }

  /** Fähigkeiten der Sonder-Zombies (nur lebende, nur auf dem Host). */
  private special(z: Zombie, dt: number, nearest: { player: Player; dist: number } | null) {
    if (z.flashLeft > 0) {
      z.flashLeft -= dt;
      if (z.flashLeft <= 0) this.setHeadTint(z, null);
    }
    if (z.kind === 'kreischer') {
      z.screamCooldown -= dt;
      if (nearest && nearest.dist < SPECIAL.screamRange && z.screamCooldown <= 0) {
        z.screamCooldown = SPECIAL.screamCooldownSec;
        z.flashLeft = 0.6;
        this.setHeadTint(z, 0xfff2b0);
        this.screamCbs.forEach((cb) => cb(z));
      }
    } else if (z.kind === 'boss') {
      if (z.windup > 0) {
        z.windup -= dt;
        if (z.windup <= 0) {
          z.windup = 0;
          const hit = this.living.filter((p) => Math.hypot(p.position.x - z.position.x, p.position.z - z.position.z) <= BOSS.stompRadius);
          for (const p of hit) {
            p.takeDamage(BOSS.stompDamage);
            p.push(p.position.x - z.position.x, p.position.z - z.position.z, BOSS.stompPush);
          }
          this.stompCbs.forEach((cb) => cb(z, hit));
        }
      } else {
        z.stompTimer -= dt;
        if (z.stompTimer <= 0) {
          z.stompTimer = BOSS.stompEverySec;
          z.windup = BOSS.windupSec;
        }
      }
    } else if (z.kind === 'lava') {
      z.trailTimer -= dt;
      if (z.trailTimer <= 0) {
        z.trailTimer = SPECIAL.lavaTrailSec;
        const last = z.lastTrail;
        if (!last || Math.hypot(z.position.x - last.x, z.position.z - last.z) >= SPECIAL.lavaTrailMinMove) {
          z.lastTrail = { x: z.position.x, y: 0, z: z.position.z };
          this.addHazard('brand', z);
        }
      }
    }
  }

  private setHeadTint(z: Zombie, color: number | null) {
    const head = z.parts.find((p) => p.userData.part === 'kopf');
    if (!head) return;
    if (head.userData.baseTint === undefined) head.userData.baseTint = head.userData.tint;
    head.userData.tint = color ?? head.userData.baseTint;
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
        if (z.kind === 'boss' && z.tearTimer >= ATTACK.tearSec) {
          // reißt die ganze Barrikade in einem Schlag ab
          z.tearTimer = 0;
          let torn = false;
          while (t.barricade.tearOff()) torn = true;
          if (torn) this.tearCbs.forEach((cb) => cb(t));
        } else if (z.tearTimer >= ATTACK.tearSec) {
          z.tearTimer = 0;
          if (t.barricade.tearOff()) {
            z.carryingBoard = true;
            z.visual.setBoard(true);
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
        if (z.confusedLeft > 0) { this.thinkConfused(z, dt); break; }
        if (!nearest) { z.agent?.resetMoveTarget(); break; }
        // Läuft er auf ein geschlossenes Fenster zu? Dann erst Bretter runter.
        for (const b of this.barricades) {
          // nur wenn er draußen steht (Seite gegenüber dem Hausinneren)
          const outside = (pos.x - b.pos.x) * (b.inside.x - b.pos.x) + (pos.z - b.pos.z) * (b.inside.z - b.pos.z) < 0;
          if (outside && !b.barricade.isOpen && flat(pos, b.pos) < 0.9) {
            if (z.kind === 'hund') {
              // Hunde reißen keine Bretter ab: warten und später neu suchen
              z.agent?.resetMoveTarget();
              z.retargetTimer = 1;
              return;
            }
            z.target = b;
            z.state = 'reisst';
            z.tearTimer = 0;
            z.agent?.resetMoveTarget();
            return;
          }
        }
        z.retargetTimer -= dt;
        const range = z.kind === 'hund' ? DOG.range : z.kind === 'boss' ? BOSS.range : ATTACK.range;
        if (nearest.dist <= range * 0.8) {
          z.agent?.resetMoveTarget();
        } else if (z.retargetTimer <= 0) {
          z.agent?.requestMoveTarget(nearest.player.position);
          z.retargetTimer = 0.25;
        }
        if (nearest.dist <= range) {
          this.face(z, nearest.player.position);
          this.tryAttack(z, nearest.player);
        }
        break;
      }
    }
  }

  private tryAttack(z: Zombie, player: Player) {
    if (z.attackCooldown > 0 || player.dead) return;
    if (z.kind === 'hund') {
      z.attackCooldown = DOG.cooldownSec;
      player.takeDamage(DOG.bite);
      this.attackCbs.forEach((cb) => cb(z, player, 'biss', DOG.bite));
      this.voiceCbs.forEach((cb) => cb(z, 'angriff'));
      return;
    }
    if (z.kind === 'boss') {
      if (z.windup > 0) return; // holt gerade zum Stampfer aus
      z.attackCooldown = BOSS.cooldownSec;
      player.takeDamage(BOSS.punch);
      player.push(player.position.x - z.position.x, player.position.z - z.position.z, ATTACK.trittPushSpeed);
      z.visual.limbs.arm_r.rotation.x = -2.2;
      this.attackCbs.forEach((cb) => cb(z, player, 'schlag', BOSS.punch));
      this.voiceCbs.forEach((cb) => cb(z, 'angriff'));
      return;
    }
    z.attackCooldown = ATTACK.cooldownSec;
    let kind: AttackKind;
    if (z.carryingBoard && Math.random() < 0.6) kind = 'brettHieb';
    else kind = Math.random() < 0.65 || z.crawling ? 'schlag' : 'tritt';
    const dmg = kind === 'brettHieb' ? ATTACK.brettHieb : kind === 'tritt' ? ATTACK.tritt : ATTACK.schlag;
    if (kind === 'brettHieb') {
      z.carryingBoard = false;
      z.visual.setBoard(false);
    }
    player.takeDamage(dmg);
    if (kind === 'tritt') player.push(player.position.x - z.position.x, player.position.z - z.position.z, ATTACK.trittPushSpeed);
    z.visual.limbs.arm_r.rotation.x = -2.2; // Ausholbewegung
    this.attackCbs.forEach((cb) => cb(z, player, kind, dmg));
    this.voiceCbs.forEach((cb) => cb(z, 'angriff'));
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
    const bl = z.visual.limbs.bein_l, br = z.visual.limbs.bein_r;
    if (bl) bl.rotation.x = swing;
    if (br) br.rotation.x = -swing;
    if (z.kind === 'hund') {
      // Vorderbeine gegengleich zu den Hinterbeinen
      z.visual.limbs.arm_l.rotation.x = -swing;
      z.visual.limbs.arm_r.rotation.x = swing;
      return;
    }
    const ar = z.visual.limbs.arm_r;
    ar.rotation.x += (-1.2 + (z.state === 'reisst' ? Math.sin(z.walkPhase * 2) * 0.5 : 0) - ar.rotation.x) * Math.min(1, dt * 6);
    if (z.windup > 0) {
      // Ausholen zum Stampfer: beide Arme hoch
      z.visual.limbs.arm_l.rotation.x = -3;
      ar.rotation.x = -3;
    } else if (z.kind === 'boss') {
      z.visual.limbs.arm_l.rotation.x += (-1.2 - z.visual.limbs.arm_l.rotation.x) * Math.min(1, dt * 6);
    }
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
