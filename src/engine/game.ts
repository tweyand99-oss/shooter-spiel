import * as THREE from 'three';
import type { PlayerInput, Action } from '../logic/input-map';
import { DEFAULT_BINDINGS, aimAssistPull } from '../logic/input-map';
import { WeaponState, WEAPON_NAMES, AUTOMATIC, computeDamage, spreadDirections, type WeaponId, type HitZone } from '../logic/weapons';
import { Wallet } from '../logic/economy';
import { RoundManager, zombieHealth, zombieSpeed } from '../logic/rounds';
import { Barricade, BoardRewardLimiter, BOARD_COUNT } from '../logic/barricade';
import { MysteryBox, BOX_SPIN_SEC, BOX_TAKE_SEC, takeWeapon } from '../logic/mystery-box';
import type { Vec3 } from '../logic/vec3';
import type { Level } from './map-loader';
import type { PhysicsWorld } from './physics';
import { Player } from './player';
import { ZombieSystem, type BarricadeSpot, type Zombie, type ZombiePart } from './zombies';
import { WeaponView } from './weapon-view';

export const LAVA_DPS = 20;
export const MELEE = { range: 1.6, damage: 150, cooldownSec: 0.7 } as const;
const INTERACT_RANGE = 1.9;
const ALL_WEAPONS: WeaponId[] = ['pistole', 'smg', 'sturmgewehr', 'schrotflinte'];

export type GameEvent =
  | { kind: 'schuss'; player: number; weapon: WeaponId }
  | { kind: 'treffer'; player: number; kopf: boolean; kill: boolean }
  | { kind: 'kill'; player: number; zone: HitZone }
  | { kind: 'spielerTreffer'; player: number; dmg: number }
  | { kind: 'brett'; id: string; boards: number }
  | { kind: 'kauf'; player: number; what: string }
  | { kind: 'kiste'; state: BoxState['phase']; weapon?: WeaponId }
  | { kind: 'runde'; round: number }
  | { kind: 'nachladen'; player: number }
  | { kind: 'spielEnde'; round: number };

export interface Slot {
  index: number;
  player: Player;
  input: PlayerInput;
  wallet: Wallet;
  weapons: WeaponState[];
  held: number;
  meleeCooldown: number;
  connected: boolean;
}

export interface BoxState {
  phase: 'bereit' | 'dreht' | 'angebot' | 'umzug';
  timer: number;
  owner: number;
  weapon: WeaponId | null;
}

export interface HudState {
  health: number;
  dead: boolean;
  weapon: string;
  ammo: number;
  reserve: number;
  reloading: boolean;
  points: number[];
  round: number;
  roundPause: boolean;
  prompt: string | null;
  device: 'maus' | 'controller';
  gameOver: boolean;
  lowHealth: boolean;
}

const PAD_NAMES: Record<number, string> = {
  0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'Back', 9: 'Start', 10: 'L3', 11: 'R3', 12: '▲', 13: '▼', 14: '◀', 15: '▶',
};
export function keyLabel(a: Action, device: 'maus' | 'controller', bindings = DEFAULT_BINDINGS): string {
  if (device === 'controller') return `(${PAD_NAMES[bindings.gamepad[a]] ?? bindings.gamepad[a]})`;
  const k = bindings.keyboard[a];
  const pretty = k.replace(/^Key/, '').replace(/^Digit/, '').replace('Mouse0', 'Linksklick').replace('Mouse2', 'Rechtsklick').replace('Space', 'Leertaste').replace('ShiftLeft', 'Shift').replace('Escape', 'Esc');
  return `[${pretty}]`;
}

/**
 * Eine laufende Partie: Spieler, Waffen, Zombies, Runden, Barrikaden,
 * Türen und Waffenkiste. Im Koop rechnet nur der Host diese Klasse voll.
 */
export class Game {
  readonly slots: Slot[] = [];
  readonly zombies: ZombieSystem;
  readonly rounds: RoundManager;
  readonly barricadeSpots: BarricadeSpot[];
  readonly box: MysteryBox;
  readonly boxState: BoxState = { phase: 'bereit', timer: 0, owner: -1, weapon: null };
  readonly openZones = new Set<string>(['strasse']);
  readonly localIndex: number;
  roundsEnabled = true;
  aimAssist = true;
  gameOver = false;
  now = 0;

  private readonly limiter = new BoardRewardLimiter();
  private readonly raycaster = new THREE.Raycaster();
  private readonly worldMeshes: THREE.Object3D[] = [];
  private readonly boardMeshes = new Map<string, THREE.Mesh[]>();
  private readonly boxMesh: THREE.Group;
  private readonly boxWeaponMesh: THREE.Mesh;
  private readonly view: WeaponView;
  private eventCbs: ((e: GameEvent) => void)[] = [];
  private meleeKill = false;

  constructor(
    scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    readonly level: Level,
    private readonly physics: PhysicsWorld,
    localInput: PlayerInput,
    opts: { players: 1 | 2; localIndex?: number; maxDecals?: number } = { players: 1 },
  ) {
    this.localIndex = opts.localIndex ?? 0;
    this.rounds = new RoundManager(opts.players);
    this.rounds.onRoundStart((r) => this.onRoundStart(r));

    // Barrikaden mit Innen-/Außenpunkt (lokale +Z der Markierung zeigt ins Haus)
    this.barricadeSpots = level.data.barricades.map((b) => {
      const dir = { x: Math.sin(b.rot), z: Math.cos(b.rot) };
      return {
        barricade: new Barricade(b.id),
        pos: b.pos,
        inside: { x: b.pos.x + dir.x * 1.3, y: b.pos.y, z: b.pos.z + dir.z * 1.3 },
        outside: { x: b.pos.x - dir.x * 1.3, y: b.pos.y, z: b.pos.z - dir.z * 1.3 },
      };
    });
    this.buildBoardViews();

    this.zombies = new ZombieSystem(scene, level.navMesh, level.navQuery, this.barricadeSpots);
    this.zombies.onKilled((z, by, zone) => this.onZombieKilled(z, by, zone));
    this.zombies.onBoardTorn((spot) => {
      this.updateBoards(spot);
      this.emit({ kind: 'brett', id: spot.barricade.id, boards: spot.barricade.boards });
    });
    this.zombies.onAttack((_z, player, _k, dmg) => {
      const slot = this.slots.find((s) => s.player === player);
      if (slot) this.emit({ kind: 'spielerTreffer', player: slot.index, dmg });
    });

    // Wände/Türen für Sichtlinie und Blutflecken (Fenster-Sperren und Deko ausgenommen)
    level.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const n = m.name.toLowerCase();
      if (n.startsWith('sperre_') || n.startsWith('deko_') || n.startsWith('lava_')) return;
      this.worldMeshes.push(m);
    });

    this.box = new MysteryBox(Math.max(1, level.data.boxSpots.length));
    const boxMat = new THREE.MeshLambertMaterial({ color: 0x3d2a17, emissive: 0x2a1c05 });
    this.boxMesh = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.6), boxMat);
    crate.position.y = 0.35;
    crate.castShadow = true;
    const glow = new THREE.PointLight(0x7fd0ff, 2, 4, 2);
    glow.position.y = 1.2;
    this.boxMesh.add(crate, glow);
    this.boxWeaponMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: 0xbfe8ff }));
    this.boxWeaponMesh.position.y = 1.0;
    this.boxWeaponMesh.visible = false;
    this.boxMesh.add(this.boxWeaponMesh);
    scene.add(this.boxMesh);
    this.placeBox();

    this.view = new WeaponView(camera, scene, opts.maxDecals ?? 60);

    // Spieler anlegen
    for (let i = 0; i < opts.players; i++) this.addSlot(i, i === this.localIndex ? localInput : IDLE_INPUT);
    this.view.setWeapon('pistole');
  }

  get local(): Slot { return this.slots[this.localIndex]; }
  set maxDecals(n: number) { this.view.maxDecals = n; }

  onEvent(cb: (e: GameEvent) => void) { this.eventCbs.push(cb); }
  private emit(e: GameEvent) { this.eventCbs.forEach((cb) => cb(e)); }

  addSlot(index: number, input: PlayerInput): Slot {
    const start = this.level.data.playerStarts[index % this.level.data.playerStarts.length];
    const player = new Player(this.physics, start);
    player.yaw = index === 0 ? Math.PI / 2 : -Math.PI / 2;
    const slot: Slot = { index, player, input, wallet: new Wallet(), weapons: [new WeaponState('pistole')], held: 0, meleeCooldown: 0, connected: true };
    this.slots[index] = slot;
    return slot;
  }

  /** Mitspieler verlässt das Spiel: Figur weg, Zombie-Zahl auf 1 Spieler. */
  removeSlot(index: number) {
    const slot = this.slots[index];
    if (!slot) return;
    slot.connected = false;
    slot.player.health = 0;
    slot.player.teleport(0, -50, 0);
    this.rounds.setPlayers(1);
  }

  setRemoteInput(index: number, input: PlayerInput) {
    if (this.slots[index]) this.slots[index].input = input;
  }

  /** Ein Spiel-Frame (nur Host bzw. Einzelspieler). */
  update(dt: number) {
    if (this.gameOver) return;
    this.now += dt;
    const active = this.slots.filter((s) => s.connected);

    for (const s of active) {
      s.player.update(dt, s.input);
      if (s.player.dead) continue;
      if (s.index === this.localIndex) this.applyAimAssist(s, dt);
      this.updateWeapons(s, dt);
      this.updateInteraction(s);
      this.applyLava(s, dt);
    }
    this.physics.step(dt);

    if (this.roundsEnabled) {
      const phase = this.rounds.update(dt);
      if (phase === 'spawn') this.spawnZombie();
    }
    this.zombies.update(dt, active.map((s) => s.player));
    this.updateBox(dt);

    // Spiel vorbei, wenn alle verbundenen Spieler tot sind
    if (active.length > 0 && active.every((s) => s.player.dead)) {
      this.gameOver = true;
      this.emit({ kind: 'spielEnde', round: this.rounds.round });
    }
    this.updateView(dt);
  }

  /** Kamera und Waffe der lokalen Figur nachführen (auch beim Gast). */
  updateView(dt: number) {
    const s = this.local;
    if (!s) return;
    const eye = new THREE.Vector3();
    s.player.eye(eye);
    this.camera.position.copy(eye);
    this.camera.rotation.set(s.player.pitch, s.player.yaw, 0, 'YXZ');
    const aiming = s.input.isDown('zielen') && !s.player.dead;
    const targetFov = aiming ? 58 : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }
    const w = s.weapons[s.held];
    const [mx, my] = s.input.move();
    this.view.update(dt, mx !== 0 || my !== 0, aiming, w ? w.reloadProgress(this.now) : 0);
  }

  hud(): HudState {
    const s = this.local;
    const w = s.weapons[s.held];
    return {
      health: s.player.health,
      dead: s.player.dead,
      weapon: WEAPON_NAMES[w.id],
      ammo: w.ammo,
      reserve: w.reserve,
      reloading: w.reloading,
      points: this.slots.filter((x) => x.connected).map((x) => x.wallet.points),
      round: this.rounds.round,
      roundPause: this.rounds.pauseSecondsLeft > 0,
      prompt: s.player.dead ? null : this.promptFor(s),
      device: s.input.device,
      gameOver: this.gameOver,
      lowHealth: s.player.health < 40,
    };
  }

  // --- Waffen ------------------------------------------------------------

  private updateWeapons(s: Slot, dt: number) {
    const w = s.weapons[s.held];
    w.update(this.now);
    s.meleeCooldown -= dt;

    if (s.input.pressed('waffeWechseln') && s.weapons.length > 1) {
      w.cancelReload();
      s.held = (s.held + 1) % s.weapons.length;
      if (s.index === this.localIndex) this.view.setWeapon(s.weapons[s.held].id);
      return;
    }
    if (s.input.pressed('nachladen')) {
      const was = w.reloading;
      w.startReload(this.now);
      if (!was && w.reloading) this.emit({ kind: 'nachladen', player: s.index });
    }
    if (s.input.pressed('nahkampf') && s.meleeCooldown <= 0) {
      s.meleeCooldown = MELEE.cooldownSec;
      this.melee(s);
      return;
    }
    const wantFire = AUTOMATIC[w.id] ? s.input.isDown('schiessen') : s.input.pressed('schiessen');
    if (!wantFire) return;
    if (w.tryFire(this.now)) {
      this.shoot(s, w);
    } else if (w.ammo === 0 && !w.reloading && w.reserve > 0) {
      w.startReload(this.now);
      this.emit({ kind: 'nachladen', player: s.index });
    }
  }

  private aimDir(s: Slot): THREE.Vector3 {
    const { yaw, pitch } = s.player;
    return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  private shoot(s: Slot, w: WeaponState) {
    const origin = s.player.eye(new THREE.Vector3()) as THREE.Vector3;
    const aiming = s.input.isDown('zielen');
    const spread = w.stats.spreadDeg * (aiming ? 0.35 : 1);
    const dirs = spreadDirections(this.aimDir(s), spread, w.stats.pellets, Math.random);
    const hitZombies = new Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>();
    const targets: THREE.Object3D[] = [...this.zombies.hitMeshes, ...this.worldMeshes];

    for (const d of dirs) {
      this.raycaster.set(origin, new THREE.Vector3(d.x, d.y, d.z));
      this.raycaster.far = 120;
      const hit = this.raycaster.intersectObjects(targets, false)[0];
      if (!hit) continue;
      const ud = hit.object.userData as { zombieId?: number; zone?: HitZone; part?: ZombiePart };
      if (ud.zombieId !== undefined) {
        const z = this.zombies.list.find((q) => q.id === ud.zombieId);
        if (!z || z.state === 'tot') continue;
        const dmg = computeDamage(w.stats.damage, ud.zone!);
        const prev = hitZombies.get(z);
        // Schrot: Schaden je Zombie aufsummieren, beste Trefferzone merken
        const zone = prev && prev.zone === 'kopf' ? 'kopf' : ud.zone!;
        hitZombies.set(z, { dmg: (prev?.dmg ?? 0) + dmg, zone, part: prev?.part ?? ud.part! });
        // Blut an der Wand dahinter
        this.raycaster.set(hit.point, new THREE.Vector3(d.x, d.y, d.z));
        this.raycaster.far = 3;
        const wall = this.raycaster.intersectObjects(this.worldMeshes, false)[0];
        if (wall?.face && s.index === this.localIndex) {
          const n = wall.face.normal.clone().transformDirection(wall.object.matrixWorld);
          this.view.addDecal(wall.point, n);
        }
      }
    }

    for (const [z, h] of hitZombies) {
      const res = this.zombies.hit(z, h.zone, h.dmg, s.index, h.part);
      if (res === 'lebt') s.wallet.earn('treffer');
      this.emit({ kind: 'treffer', player: s.index, kopf: h.zone === 'kopf', kill: res === 'tot' });
      if (s.index === this.localIndex) this.view.showHitMarker(res === 'tot');
    }
    if (s.index === this.localIndex) this.view.fire();
    this.emit({ kind: 'schuss', player: s.index, weapon: w.id });
  }

  private melee(s: Slot) {
    const dir = this.aimDir(s);
    let best: Zombie | null = null;
    let bestD = Infinity;
    for (const z of this.zombies.list) {
      if (z.state === 'tot') continue;
      const dx = z.position.x - s.player.position.x, dz = z.position.z - s.player.position.z;
      const d = Math.hypot(dx, dz);
      if (d > MELEE.range || d < 1e-3) continue;
      if ((dx * dir.x + dz * dir.z) / (d * Math.hypot(dir.x, dir.z) || 1) < 0.5) continue; // nur vorn
      if (d < bestD) { best = z; bestD = d; }
    }
    if (!best) return;
    this.meleeKill = true;
    const res = this.zombies.hit(best, 'koerper', MELEE.damage, s.index);
    this.meleeKill = false;
    if (res === 'lebt') s.wallet.earn('treffer');
    if (s.index === this.localIndex) this.view.showHitMarker(res === 'tot');
  }

  private applyAimAssist(s: Slot, dt: number) {
    if (!this.aimAssist || s.input.device !== 'controller' || !s.input.isDown('zielen')) return;
    const eye = s.player.eye(new THREE.Vector3());
    const targets: Vec3[] = [];
    for (const z of this.zombies.list) {
      if (z.state === 'tot') continue;
      const h = z.headPos();
      const d = Math.hypot(h.x - eye.x, h.z - eye.z);
      if (d > 30) continue;
      targets.push({ x: h.x - eye.x, y: h.y - 0.35 - eye.y, z: h.z - eye.z }); // Brust
    }
    if (targets.length === 0) return;
    const out = aimAssistPull(this.aimDir(s), targets, 6, 0.35 * Math.min(1, dt * 10));
    s.player.yaw = Math.atan2(-out.x, -out.z);
    s.player.pitch = Math.asin(Math.max(-1, Math.min(1, out.y)));
  }

  // --- Zombies & Runden --------------------------------------------------

  private spawnZombie() {
    const living = this.slots.filter((s) => s.connected && !s.player.dead).map((s) => s.player.position);
    const spawns = this.level.data.zombieSpawns.filter((sp) => this.openZones.has(sp.zone));
    if (spawns.length === 0) return;
    const farEnough = spawns.filter((sp) => living.every((p) => Math.hypot(p.x - sp.pos.x, p.z - sp.pos.z) > 8));
    const pool = farEnough.length > 0 ? farEnough : spawns;
    const sp = pool[Math.floor(Math.random() * pool.length)];
    // Spawn hinter einem Fenster? Dann muss er durch die nächste Barrikade.
    let via: BarricadeSpot | undefined;
    let best = 12;
    for (const b of this.barricadeSpots) {
      const d = Math.hypot(b.pos.x - sp.pos.x, b.pos.z - sp.pos.z);
      if (d < best) { best = d; via = b; }
    }
    const r = this.rounds.round;
    this.zombies.spawn(sp.pos, zombieHealth(r), zombieSpeed(r), via);
  }

  private onZombieKilled(_z: Zombie, by: number, zone: HitZone) {
    this.rounds.onZombieKilled();
    const slot = this.slots[by];
    if (slot) {
      if (this.meleeKill) slot.wallet.earn('nahkampfKill');
      else if (zone === 'kopf') slot.wallet.earn('kopfschussKill');
      else slot.wallet.earn('kill');
      this.emit({ kind: 'kill', player: by, zone });
    }
  }

  private onRoundStart(round: number) {
    this.limiter.newRound();
    // Im Koop stehen Gefallene zur neuen Runde wieder auf
    for (const s of this.slots) {
      if (s.connected && s.player.dead) {
        const start = this.level.data.playerStarts[s.index % this.level.data.playerStarts.length];
        s.player.health = 100;
        s.player.teleport(start.x, start.y, start.z);
      }
    }
    this.emit({ kind: 'runde', round });
  }

  // --- Lava --------------------------------------------------------------

  private applyLava(s: Slot, dt: number) {
    const p = s.player.position;
    if (p.y > 0.4) return;
    for (const l of this.level.data.lava) {
      if (Math.hypot(p.x - l.pos.x, p.z - l.pos.z) < l.radius) {
        s.player.takeDamage(LAVA_DPS * dt);
        return;
      }
    }
  }

  // --- Barrikaden, Türen, Kiste -----------------------------------------

  private buildBoardViews() {
    const geo = new THREE.BoxGeometry(1.5, 0.16, 0.05);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a6a42 });
    for (const spot of this.barricadeSpots) {
      const anchor = this.level.barricadeAnchors.get(spot.barricade.id);
      if (!anchor) continue;
      const boards: THREE.Mesh[] = [];
      for (let i = 0; i < BOARD_COUNT; i++) {
        const b = new THREE.Mesh(geo, mat);
        b.name = `deko_brett_${i}`;
        b.position.set(0, 1.0 + i * 0.25, -0.2);
        b.rotation.z = (i % 2 ? 1 : -1) * (0.15 + 0.05 * i);
        anchor.add(b);
        boards.push(b);
      }
      this.boardMeshes.set(spot.barricade.id, boards);
    }
  }

  updateBoards(spot: BarricadeSpot) {
    const boards = this.boardMeshes.get(spot.barricade.id);
    boards?.forEach((b, i) => { b.visible = i < spot.barricade.boards; });
  }

  private nearestBarricade(p: Vec3): BarricadeSpot | null {
    let best: BarricadeSpot | null = null;
    let bd = INTERACT_RANGE;
    for (const b of this.barricadeSpots) {
      const d = Math.hypot(p.x - b.inside.x, p.z - b.inside.z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  private nearestDoor(p: Vec3): { zone: string; cost: number } | null {
    for (const [zone, d] of this.level.doors) {
      const wp = new THREE.Vector3();
      d.mesh.getWorldPosition(wp);
      if (Math.hypot(p.x - wp.x, p.z - wp.z) < INTERACT_RANGE + 0.4) {
        const cost = this.level.data.zones.find((z) => z.id === zone)?.cost ?? 0;
        return { zone, cost };
      }
    }
    return null;
  }

  private nearBox(p: Vec3): boolean {
    const spot = this.level.data.boxSpots[this.box.spotIndex];
    return !!spot && Math.hypot(p.x - spot.x, p.z - spot.z) < INTERACT_RANGE + 0.3;
  }

  private promptFor(s: Slot): string | null {
    const key = keyLabel('benutzen', s.input.device);
    const p = s.player.position;
    if (this.nearBox(p)) {
      const b = this.boxState;
      if (b.phase === 'bereit') return `${key} Waffenkiste – ${this.box.cost}`;
      if (b.phase === 'angebot' && b.owner === s.index && b.weapon) return `${key} ${WEAPON_NAMES[b.weapon]} nehmen`;
      if (b.phase === 'umzug') return 'Die Kiste zieht um …';
    }
    const door = this.nearestDoor(p);
    if (door) return `${key} Tür öffnen – ${door.cost}`;
    const bar = this.nearestBarricade(p);
    if (bar && bar.barricade.boards < BOARD_COUNT) return `${key} Brett reparieren`;
    return null;
  }

  private updateInteraction(s: Slot) {
    const p = s.player.position;
    // Waffenkiste
    if (this.nearBox(p) && s.input.pressed('benutzen')) {
      const b = this.boxState;
      if (b.phase === 'bereit' && s.wallet.trySpend(this.box.cost)) {
        b.phase = 'dreht'; b.timer = BOX_SPIN_SEC; b.owner = s.index; b.weapon = null;
        this.emit({ kind: 'kauf', player: s.index, what: 'kiste' });
        this.emit({ kind: 'kiste', state: 'dreht' });
        return;
      }
      if (b.phase === 'angebot' && b.owner === s.index && b.weapon) {
        const next = takeWeapon(s.weapons.map((w) => w.id), s.held, b.weapon);
        const states = next.carried.map((id) => s.weapons.find((w) => w.id === id) ?? new WeaponState(id));
        s.weapons = states;
        s.held = next.held;
        if (s.index === this.localIndex) this.view.setWeapon(s.weapons[s.held].id);
        b.phase = 'bereit'; b.weapon = null; b.owner = -1;
        this.boxWeaponMesh.visible = false;
        this.emit({ kind: 'kiste', state: 'bereit' });
        return;
      }
    }
    // Tür kaufen
    const door = this.nearestDoor(p);
    if (door && s.input.pressed('benutzen')) {
      if (s.wallet.trySpend(door.cost)) this.openZone(door.zone, s.index);
      return;
    }
    // Barrikade reparieren (Taste halten)
    const bar = this.nearestBarricade(p);
    if (bar && s.input.isDown('benutzen') && bar.barricade.repair(this.now)) {
      if (this.limiter.tryReward(s.index)) s.wallet.earn('brett');
      this.updateBoards(bar);
      this.emit({ kind: 'brett', id: bar.barricade.id, boards: bar.barricade.boards });
    }
  }

  openZone(zone: string, by = -1) {
    if (this.openZones.has(zone)) return;
    this.level.openZone(zone);
    this.openZones.add(zone);
    if (by >= 0) this.emit({ kind: 'kauf', player: by, what: `zone:${zone}` });
  }

  private placeBox() {
    const spot = this.level.data.boxSpots[this.box.spotIndex];
    if (spot) this.boxMesh.position.set(spot.x, spot.y, spot.z);
  }

  private updateBox(dt: number) {
    const b = this.boxState;
    if (b.phase === 'bereit') return;
    b.timer -= dt;
    if (b.phase === 'dreht') {
      // wechselnde Waffen-Silhouette über der Kiste
      this.boxWeaponMesh.visible = true;
      this.boxWeaponMesh.scale.z = 0.5 + ((this.now * 7) % 1);
      this.boxWeaponMesh.rotation.y += dt * 4;
      if (b.timer <= 0) {
        const owner = this.slots[b.owner];
        const res = this.box.roll(Math.random, owner ? owner.weapons.map((w) => w.id) : []);
        if (res === 'umzug') {
          if (owner) owner.wallet.points += this.box.cost; // Geld zurück
          b.phase = 'umzug'; b.timer = 3; b.weapon = null;
          this.boxWeaponMesh.visible = false;
          this.emit({ kind: 'kiste', state: 'umzug' });
        } else {
          b.phase = 'angebot'; b.timer = BOX_TAKE_SEC; b.weapon = res;
          this.boxWeaponMesh.scale.z = ALL_WEAPONS.indexOf(res) * 0.3 + 0.6;
          this.emit({ kind: 'kiste', state: 'angebot', weapon: res });
        }
      }
    } else if (b.phase === 'angebot') {
      this.boxWeaponMesh.rotation.y += dt * 1.5;
      if (b.timer <= 0) {
        b.phase = 'bereit'; b.weapon = null; b.owner = -1;
        this.boxWeaponMesh.visible = false;
        this.emit({ kind: 'kiste', state: 'bereit' });
      }
    } else if (b.phase === 'umzug') {
      this.boxMesh.position.y += dt * 2;
      if (b.timer <= 0) {
        b.phase = 'bereit'; b.owner = -1;
        this.placeBox();
        this.emit({ kind: 'kiste', state: 'bereit' });
      }
    }
  }
}

/** Eingabe, die nichts tut (Platzhalter für den Gast, bis Eingaben ankommen). */
export const IDLE_INPUT: PlayerInput = {
  isDown: () => false,
  pressed: () => false,
  look: () => [0, 0],
  move: () => [0, 0],
  device: 'maus',
};
