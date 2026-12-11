import * as THREE from 'three';
import { dressBoards, loadFitted } from './props';
import type { PlayerInput, Action } from '../logic/input-map';
import { DEFAULT_BINDINGS, aimAssistPull } from '../logic/input-map';
import { WeaponState, WEAPON_IDS, WEAPON_NAMES, isWonder, AUTOMATIC, computeDamage, spreadDirections, betterZone, falloffFactor, type WeaponId, type HitZone, type WeaponClass } from '../logic/weapons';
import { Wallet } from '../logic/economy';
import { RoundManager, zombieHealth, zombieSpeed, MAX_PLAYERS } from '../logic/rounds';
import { Barricade, BoardRewardLimiter, BOARD_COUNT } from '../logic/barricade';
import { MysteryBox, BOX_WEAPONS, BOX_SPIN_SEC, BOX_TAKE_SEC, takeWeapon } from '../logic/mystery-box';
import { HoldBuy, BUTCHER_KNIFE, WALL_PRICES, ammoBoxFill, ammoBoxPrice, needsAmmo, wallAction, stationAction, workshopOffers, type WallItem } from '../logic/shop';
import { STATION_WEAPONS, PRESS_WORK_SEC, PRESS_PICKUP_SEC, pressCost, upgradedName, rollRarity, tryProc, AMMO_TYPES, AMMO_EFFECT, RARITY_NAMES, RARITY_COLORS, AMMO_TYPE_NAMES, type AmmoType } from '../logic/arsenal';
import { Vest, VEST_TIERS, vestAction } from '../logic/vest';
import { PERKS, PERK_EFFECT, perkAction, perkBuffs, packPerks, unpackPerks, type PerkId } from '../logic/perks';
import { DownState, DOWN, LIFE_STATES, MoneyRequests, allDown, downPenalty, respawnWeapons } from '../logic/down';
import { buildShopView, wallItemName } from './shop-view';
import type { Vec3 } from '../logic/vec3';
import type { Level } from './map-loader';
import type { PhysicsWorld } from './physics';
import { Player } from './player';
import { ZombieSystem, SPECIAL, type BarricadeSpot, type Zombie, type ZombiePart } from './zombies';
import { HazardView } from './hazard-view';
import { WeaponEffects } from './weapon-effects';
import { figureInfo, loadFigure } from './figures';
import { standardFigure } from '../ui/figure-preview';
import { shoulderOffset, clampCameraDistance } from '../logic/third-person';
import { FigureAnimator, MotionTracker } from './figure-animator';
import { ZOMBIE_STATS, ZOMBIE_KINDS, pickKind, type ZombieKind } from '../logic/zombie-types';
import { DropManager, DROP_CONFIG, DROP_NAMES, type Drop, type DropKind } from '../logic/drops';
import { DropsView } from './drops-view';
import { SPECIAL_ROUNDS } from '../logic/special-rounds';
import { ROUND_TYPES, type RoundType } from '../logic/special-rounds';
import { WeaponView, buildWeaponModel, WEAPON_SHAPES } from './weapon-view';
import { SnapshotInterpolator, resolveHeld, LOCAL_SWITCH_GRACE_SEC, packMods, unpackMods, type NetMsg, type SnapPlayer } from '../logic/net-protocol';
import { STAMINA } from '../logic/stamina';
import { recoilKick } from '../logic/recoil';
import { HANDLING, handlingOf, stepAim, sprintReady } from '../logic/handling';

export const LAVA_DPS = 20;
export const MELEE = { range: 1.6, damage: 150, cooldownSec: 0.7, lunge: 5 } as const;
/** Feuerregen: so lange brennen die Zombies, bis sie umfallen (nach der fallenden Glut). */
const FIRE_RAIN_BURN_SEC = 0.9;
const TMP_LOCAL = new THREE.Vector3();
/** Granaten-Bogen: Schwerkraft und längste Flugzeit. */
const ARC_GRAVITY = 9.81;
const ARC_MAX_SEC = 3;
const INTERACT_RANGE = 1.9;

export type GameEvent =
  | { kind: 'schuss'; player: number; weapon: WeaponId }
  | { kind: 'treffer'; player: number; kopf: boolean; kill: boolean }
  | { kind: 'kill'; player: number; zone: HitZone }
  | { kind: 'spielerTreffer'; player: number; dmg: number; by?: ZombieKind }
  | { kind: 'brett'; id: string; boards: number }
  | { kind: 'kauf'; player: number; what: string }
  | { kind: 'kiste'; state: BoxState['phase']; weapon?: WeaponId; spot: number; owner: number; rarity?: number }
  | { kind: 'presse'; player: number; phase: PressState['phase']; weapon?: WeaponId }
  | { kind: 'zlaut'; id: number; zk: ZombieKind; cat: 'schmerz' | 'tod' | 'angriff'; x: number; y: number; z: number }
  | { kind: 'amBoden'; player: number; lost: number }
  | { kind: 'wiederbelebt'; player: number; by: number }
  | { kind: 'ausgeblutet'; player: number }
  | { kind: 'geldanfrage'; from: number; to: number; amount: number; what: string }
  | { kind: 'geld'; from: number; to: number; amount: number }
  | { kind: 'stoss'; player: number; dx: number; dz: number }
  | { kind: 'runde'; round: number; type: RoundType }
  | { kind: 'nachladen'; player: number }
  | { kind: 'spielEnde'; round: number }
  | { kind: 'schrei'; x: number; z: number }
  | { kind: 'panzer'; part: 'helm' | 'weste' }
  | { kind: 'stampfer'; x: number; z: number }
  | { kind: 'boss'; round: number }
  | { kind: 'effekt'; type: 'blitz' | 'explosion' | 'strahl' | 'wirbel' | 'feuerregen' | 'bogen' | 'bolzen' | 'schiene'; points: number[]; player: number; weapon: WeaponId }
  | { kind: 'gefahr'; hazard: 'saeure' | 'brand'; x: number; z: number; ttl: number }
  | { kind: 'drop'; action: 'neu' | 'weg' | 'genommen'; id: number; drop?: Drop; by?: number; name?: string };

/** Schwerkraft-Wirbel [C]. */
const VORTEX = { sec: 3, radius: 4, core: 1.2, pull: 6, killSec: 1, max: 2 } as const;
/** Kettenblitz-Reichweite pro Sprung [C]. */
const CHAIN_RANGE = 8;
/** Wunderwaffen nehmen dem Boss pro Treffer höchstens diesen Anteil seiner LP [C]. */
const WONDER_BOSS_SHARE = 0.08;

export interface Slot {
  /** Anlegen 0…1 (BO6-Zielzeit je Waffenklasse). */
  aimT?: number;
  /** Gedränge-Erkennung: seit wann steckt der Spieler fest, und wo. */
  stuck?: { time: number; x: number; z: number };
  index: number;
  player: Player;
  input: PlayerInput;
  wallet: Wallet;
  weapons: WeaponState[];
  held: number;
  meleeCooldown: number;
  /** Schlachtermesser gekauft (Paket 2A). */
  butcher: boolean;
  /** Kaufen per „E halten“. */
  hold: HoldBuy;
  /** Auswahl an Stationen mit mehreren Angeboten (Spezialwaffen, Westen, Werkstatt); Wechseltaste blättert. */
  stationSel: number;
  /** Auftrag in der Schlackepresse (Paket 2B). */
  press: PressState;
  /** Paket 3: am Boden / ausgeblutet, Wiederbeleben, Selbst-Aufstehen. */
  down: DownState;
  /** Pistole am Boden (die eigene Wachhund P8 oder eine geliehene). */
  downPistol: WeaponState | null;
  /** Paket 4: getrunkene Seren; allein gekaufte Wiederkehr-Seren (höchstens 3). */
  perks: Set<PerkId>;
  soloRevivesBought: number;
  connected: boolean;
  /** Koop-Host: Figur des Gastes, Lage kommt vom Netz. */
  remote: boolean;
}

export interface BoxState {
  phase: 'bereit' | 'dreht' | 'angebot' | 'umzug';
  timer: number;
  owner: number;
  weapon: WeaponId | null;
  /** Seltenheit der angebotenen Waffe (Paket 2B, zufällig nach BO7-Gewichten). */
  rarity?: number;
}

/** Schlackepresse je Spieler. Seit 10.12. rüstet sie sofort auf [T]; die Phasen bleiben für ältere Netz-Schnappschüsse. */
export interface PressState {
  phase: 'leer' | 'arbeitet' | 'fertig';
  timer: number;
  weapon: WeaponState | null;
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
  reloadKey: string;
  /** Lebensleiste des Bosses, solange einer lebt. */
  boss?: { name: string; frac: number };
  /** Restsekunden „Doppelte Punkte“. */
  doubleSec?: number;
  /** Kaufhinweis: reicht das Geld? (sonst ausgegraut) */
  promptAfford: boolean;
  /** Fortschritt beim „E halten“ (0–1). */
  holdProgress: number;
  /** Farbe des Waffennamens (Seltenheit) und Munitionsart (Paket 2B). */
  weaponColor?: string;
  ammoType?: string;
  /** Paket 3: eigener Zustand am Boden (Restsekunden, Wiederbelebung 0–1, Selbst-Aufstehen in s) oder ausgeblutet. */
  down?: { bleed: number; revive: number; self: number | null };
  out?: boolean;
  /** Offene Geld-Anfrage an mich (Text). */
  request?: string;
  /** Paket 4: Perk-Symbole über der Lebensleiste. */
  perks: { icon: string; color: string; name: string }[];
  /** Höchstes Leben (für die Lebensleiste). */
  maxHealth: number;
  /** Weste: Stufe 1–3 und Füllstand 0–1 (Paket 2B; fehlt = keine Weste). */
  vest?: { tier: number; frac: number };
  /** Sprint-Ausdauer 0…1 (Balken nur sichtbar, wenn nicht voll). */
  stamina: number;
  /** Leben der Mitspieler (Index, Leben 0–1). */
  mates: { index: number; points: number; health: number }[];
}

/** Kaufziel in Reichweite. */
interface ShopTarget {
  key: string; text: string; cost: number | null; wall?: WallItem; ammoBox?: boolean;
  /** Station (Paket 2B) und ob die Wechseltaste dort durch die Angebote blättert. */
  station?: string; selectable?: boolean;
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


/** Namensschild über dem Kopf eines Mitspielers (durch Wände sichtbar, feste Größe auf dem Bildschirm). */
function nameTag(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(text, 128, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 128, 32);
  }
  const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false });
  const sp = new THREE.Sprite(mat);
  sp.name = 'namensschild';
  sp.scale.set(0.12, 0.03, 1);
  sp.position.y = 2.15;
  sp.renderOrder = 10;
  return sp;
}
/** Liegt p auf der Außenseite des Fensters (näher am Außen- als am Innenpunkt)? */
function isOutside(b: BarricadeSpot, p: Vec3): boolean {
  return Math.hypot(b.outside.x - p.x, b.outside.z - p.z) < Math.hypot(b.inside.x - p.x, b.inside.z - p.z);
}
export class Game {
  readonly slots: Slot[] = [];
  readonly zombies: ZombieSystem;
  readonly rounds: RoundManager;
  readonly barricadeSpots: BarricadeSpot[];
  readonly box: MysteryBox;
  /** Waffenkiste je Spieler (Index = Spieler): im Koop zieht jeder unabhängig (Design 2.8). */
  readonly boxStates: BoxState[] = [0, 1, 2, 3].map(() => ({ phase: 'bereit' as const, timer: 0, owner: -1, weapon: null }));
  /** Ziehung des lokalen Spielers. */
  get boxState(): BoxState { return this.boxStates[this.localIndex]; }
  readonly openZones = new Set<string>(['strasse']);
  readonly localIndex: number;
  roundsEnabled = true;
  aimAssist = true;
  gameOver = false;
  now = 0;
  /** Koop: Menü offen → eigene Figur bekommt keine Eingaben, Spiel läuft weiter. */
  localInputBlocked = false;
  readonly role: 'solo' | 'host' | 'gast';
  private readonly avatars = new Map<number, THREE.Group>();
  /** Ego-Sicht oder Schulterkamera (nur für die lokale Figur). */
  viewMode: 'ego' | 'schulter' = 'ego';
  /** Eigene Figur – nur in der Schulteransicht sichtbar. */
  readonly localAvatar: THREE.Group;
  /** Schulteransicht: Punkt unter dem Fadenkreuz (Ziel für Schüsse vom Auge aus). */
  private aimPoint: THREE.Vector3 | null = null;
  private readonly camRay = new THREE.Raycaster();
  /** Zeitpunkt des letzten Schusses je Spieler (Ansichts-Uhr, für die Schuss-Animation). */
  private readonly lastShot = new Map<number, number>();
  private viewClock = 0;
  private readonly interp = new SnapshotInterpolator(0.1);
  private lastSnap: Extract<NetMsg, { t: 'snap' }> | null = null;
  private localSwitchGraceUntil = 0;

  private readonly limiter = new BoardRewardLimiter();
  private readonly raycaster = new THREE.Raycaster();
  private readonly worldMeshes: THREE.Object3D[] = [];
  private readonly boardMeshes = new Map<string, THREE.Mesh[]>();
  private readonly boardInstances = new Map<string, THREE.InstancedMesh>();
  private readonly boxMesh: THREE.Group;
  private readonly boxWeaponMeshes: THREE.Group[] = [];
  private readonly boxShown: (WeaponId | null)[] = [null, null];
  private readonly boxCycle = [0, 0, 0, 0];
  private readonly view: WeaponView;
  private eventCbs: ((e: GameEvent) => void)[] = [];
  private readonly sceneRef: THREE.Scene;
  private meleeKill = false;
  private readonly hazardView: HazardView;
  private readonly effects: WeaponEffects;
  /** Zuletzt gezeigter Waffen-Effekt (Tests). */
  lastEffect = '';
  effectCount = 0;
  /** Aktive Schwerkraft-Wirbel. */
  vortices: { x: number; z: number; left: number; owner: number; bossHit: Set<number> }[] = [];
  /** Aufsammelbare Drops (Munition, Doppelte Punkte, …). */
  readonly drops = new DropManager();
  private readonly dropsView: DropsView;

  constructor(
    scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    readonly level: Level,
    private readonly physics: PhysicsWorld,
    localInput: PlayerInput,
    opts: { players: number; localIndex?: number; maxDecals?: number; role?: 'solo' | 'host' | 'gast' } = { players: 1 },
  ) {
    this.role = opts.role ?? 'solo';
    this.localIndex = opts.localIndex ?? 0;
    // Startbereich jeder Karte (Zone mit Kosten 0) ist von Anfang an offen (Siedlung: strasse, Fabrik: hof)
    for (const z of level.data.zones) if (z.cost === 0) this.openZones.add(z.id);
    this.sceneRef = scene;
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

    const sim = this.role !== 'gast';
    this.zombies = new ZombieSystem(scene, sim ? level.navMesh : null, sim ? level.navQuery : null, this.barricadeSpots);
    this.zombies.onKilled((z, by, zone) => this.onZombieKilled(z, by, zone));
    this.zombies.attachPhysics(physics);
    this.zombies.onHazard((h) => this.emit({ kind: 'gefahr', hazard: h.kind, x: h.pos.x, z: h.pos.z, ttl: h.left }));
    this.hazardView = new HazardView(scene);
    this.dropsView = new DropsView(scene);
    this.effects = new WeaponEffects(scene);
    // Zombie-Laute (Paket 1.6): der Host meldet sie, der Gast bekommt sie über die Koop-Weitergabe
    this.zombies.onVoice((z, cat) => {
      if (this.role === 'gast') return;
      // Schmerz je Zombie höchstens alle 0,6 s melden (Strahler treffen 15× pro Sekunde)
      if (cat === 'schmerz') {
        if (this.now - (this.lastPainLaut.get(z.id) ?? -9) < 0.6) return;
        this.lastPainLaut.set(z.id, this.now);
      } else if (cat === 'tod') this.lastPainLaut.delete(z.id);
      this.emit({ kind: 'zlaut', id: z.id, zk: z.kind, cat, x: Math.round(z.position.x * 10) / 10, y: 0, z: Math.round(z.position.z * 10) / 10 });
    });
    this.zombies.onScream((z) => {
      this.rounds.hurry(SPECIAL.screamHurry);
      this.emit({ kind: 'schrei', x: z.position.x, z: z.position.z });
    });
    this.zombies.onArmorBreak((_z, part) => this.emit({ kind: 'panzer', part }));
    this.zombies.onStomp((z, hit) => {
      this.emit({ kind: 'stampfer', x: z.position.x, z: z.position.z });
      for (const p of hit) {
        const slot = this.slots.find((s) => s.player === p);
        if (!slot) continue;
        this.emit({ kind: 'spielerTreffer', player: slot.index, dmg: 40 });
        if (slot.remote) this.emit({ kind: 'stoss', player: slot.index, dx: p.position.x - z.position.x, dz: p.position.z - z.position.z });
      }
    });
    this.rounds.onBossDue(() => { if (this.role !== 'gast') this.spawnBoss(); });
    this.zombies.onBoardTorn((spot) => {
      this.updateBoards(spot);
      this.emit({ kind: 'brett', id: spot.barricade.id, boards: spot.barricade.boards });
    });
    this.zombies.onAttack((z, player, kind, dmg) => {
      const slot = this.slots.find((s) => s.player === player);
      if (!slot) return;
      this.emit({ kind: 'spielerTreffer', player: slot.index, dmg, by: z.kind });
      if (kind === 'tritt' && slot.remote) this.emit({ kind: 'stoss', player: slot.index, dx: player.position.x - z.position.x, dz: player.position.z - z.position.z });
    });

    // Wände/Türen für Sichtlinie und Blutflecken (Fenster-Sperren und Deko ausgenommen)
    level.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const n = m.name.toLowerCase();
      if (n.startsWith('sperre_') || n.startsWith('deko_') || n.startsWith('lava_')) return;
      this.worldMeshes.push(m);
    });

    const startSpot = Math.max(0, level.data.boxSpotZones.findIndex((z) => this.openZones.has(z)));
    this.box = new MysteryBox(Math.max(1, level.data.boxSpots.length), startSpot);
    const boxMat = new THREE.MeshLambertMaterial({ color: 0x3d2a17, emissive: 0x2a1c05 });
    this.boxMesh = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.6), boxMat);
    crate.position.y = 0.35;
    crate.castShadow = true;
    const glow = new THREE.PointLight(0x7fd0ff, 2, 4, 2);
    glow.position.y = 1.2;
    this.boxMesh.add(crate, glow);
    // Timos Meshy-Kiste statt des braunen Kastens (vorgeladen, daher praktisch sofort da)
    void loadFitted('meshy_mystery_box', [1.4, 0, 0]).then((m) => {
      if (!m) return;
      this.boxMesh.add(m);
      crate.visible = false;
    });
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const wm = new THREE.Group();
      wm.position.y = 1.0;
      wm.visible = false;
      this.boxMesh.add(wm);
      this.boxWeaponMeshes.push(wm);
    }
    scene.add(this.boxMesh);
    this.placeBox();

    scene.add(buildShopView(level.data));

    this.view = new WeaponView(camera, scene, opts.maxDecals ?? 60);
    this.localAvatar = makeAvatar(scene);
    this.localAvatar.name = 'eigene_figur';
    this.localAvatar.visible = false;

    // Spieler anlegen
    for (let i = 0; i < opts.players; i++) this.addSlot(i, i === this.localIndex ? localInput : IDLE_INPUT);
    this.view.setWeapon('pistole');
  }

  get local(): Slot { return this.slots[this.localIndex]; }
  set maxDecals(n: number) { this.view.maxDecals = n; }

  onEvent(cb: (e: GameEvent) => void) { this.eventCbs.push(cb); }
  private emit(e: GameEvent) {
    if (e.kind === 'effekt') { this.effects.show(e); this.lastEffect = e.type; this.effectCount++; }
    if (e.kind === 'schuss') this.lastShot.set(e.player, this.viewClock);
    this.eventCbs.forEach((cb) => cb(e));
  }

  /** Alle Waffen-IDs (für Tests und Menüs). */
  get allWeaponIds(): WeaponId[] { return [...WEAPON_IDS]; }

  addSlot(index: number, input: PlayerInput): Slot {
    const start = this.level.data.playerStarts[index % this.level.data.playerStarts.length];
    const player = new Player(this.physics, start);
    player.yaw = [Math.PI / 2, -Math.PI / 2, 0, Math.PI][index] ?? 0;
    const slot: Slot = {
      index, player, input, wallet: new Wallet(), weapons: [new WeaponState('pistole')], held: 0, meleeCooldown: 0, butcher: false, hold: new HoldBuy(), stationSel: 0, press: { phase: 'leer', timer: 0, weapon: null }, down: this.newDownState(), downPistol: null, perks: new Set(), soloRevivesBought: 0, connected: true,
      remote: this.role === 'host' && index !== this.localIndex,
    };
    this.slots[index] = slot;
    if (index !== this.localIndex) {
      this.avatars.get(index)?.removeFromParent();
      const av = makeAvatar(this.sceneRef);
      av.add(nameTag(`Spieler ${index + 1}`)); // Koop bis 4: Name über dem Kopf [T 10.12.]
      this.avatars.set(index, av);
    }
    return slot;
  }

  /** Figur des Mitspielers setzen (nur stehende Figuren; sonst Standard). */
  async setAvatarFigure(index: number, id: string) {
    const avatar = this.avatars.get(index);
    if (!avatar || avatar.userData.figur === id) return;
    avatar.userData.figur = id;
    const info = figureInfo(id);
    const fig = info.stehend ? await loadFigure(id) : null;
    if (avatar.userData.figur !== id) return; // inzwischen wieder geändert
    this.mountFigure(avatar, fig);
  }

  /** Figur in die Hülle setzen; geriggte Figuren bekommen einen Animator. */
  private mountFigure(av: THREE.Group, fig: THREE.Object3D | null) {
    for (const c of [...av.children]) if (c.name !== 'namensschild') c.removeFromParent(); // Namensschild bleibt
    av.add(fig ?? standardFigure());
    const clips = fig?.userData.clips as THREE.AnimationClip[] | undefined;
    av.userData.anim = clips?.length ? new FigureAnimator(fig!, clips) : undefined;
    av.userData.motion = new MotionTracker();
    av.userData.weaponId = undefined;
  }

  /** Animator einer Figur weiterrechnen (inkl. Waffe in der Hand). */
  private animateAvatar(av: THREE.Group, slot: Slot | undefined, dt: number, local: boolean) {
    const anim = av.userData.anim as FigureAnimator | undefined;
    const p = slot?.player;
    if (!p) return;
    const motion = av.userData.motion as MotionTracker | undefined;
    motion?.update(p.position, dt);
    av.scale.y = !anim && p.crouched ? 0.62 : 1;
    if (!anim) return;
    const w = slot.weapons[slot.held];
    if (w && av.userData.weaponId !== w.id) {
      av.userData.weaponId = w.id;
      anim.setWeapon(buildWeaponModel(w.id));
    }
    const inp = local ? this.inputOf(slot) : null;
    anim.update(dt, {
      speed: motion?.speed ?? 0,
      crouched: p.crouched,
      grounded: local ? p.grounded : Math.abs(motion?.vy ?? 0) < 1,
      vy: motion?.vy ?? 0,
      sprint: inp ? inp.isDown('sprinten') : (motion?.speed ?? 0) > 5,
      aiming: inp ? inp.isDown('zielen') : false,
      reloading: !!w?.reloading,
      shotAgo: this.viewClock - (this.lastShot.get(slot.index) ?? -99),
      dead: p.dead,
      armed: !!w,
    }, p.pitch);
  }

  /** Eigene Figur setzen (für die Schulteransicht; auch hockende Figuren, starr). */
  async setLocalFigure(id: string) {
    const av = this.localAvatar;
    if (av.userData.figur === id) return;
    av.userData.figur = id;
    const fig = await loadFigure(id);
    if (av.userData.figur !== id) return;
    this.mountFigure(av, fig);
  }

  toggleView() { this.viewMode = this.viewMode === 'ego' ? 'schulter' : 'ego'; }

  get firstPersonVisible(): boolean { return this.view.firstPersonVisible; }

  /** Mitspieler verlässt das Spiel: Figur weg, Zombie-Zahl auf 1 Spieler. */
  removeSlot(index: number) {
    const slot = this.slots[index];
    if (!slot) return;
    slot.connected = false;
    slot.player.health = 0;
    slot.player.teleport(0, -50, 0);
    const gone = this.avatars.get(index);
    gone?.traverse((o) => { if (o instanceof THREE.Sprite && o.name === 'namensschild') { o.material.map?.dispose(); o.material.dispose(); } });
    gone?.removeFromParent();
    this.avatars.delete(index);
    // Wiederbeleben-Symbol des gegangenen Mitspielers entfernen (die Textur wird geteilt und bleibt)
    const icon = this.reviveIcons.get(index);
    if (icon) { icon.removeFromParent(); icon.material.dispose(); this.reviveIcons.delete(index); }
    this.rounds.setPlayers(Math.max(1, this.slots.filter((x) => x?.connected).length));
  }

  /**
   * Host: Gast tritt bei (auch mitten im Spiel). Läuft schon eine Runde, schaut er bis zur
   * nächsten Runde zu und startet dann wie nach dem Ausbluten [T 10.12.].
   */
  addRemotePlayer(index: number, input: PlayerInput): Slot {
    const old = this.slots[index];
    if (old && old.connected) { old.input = input; return old; }
    const slot = this.addSlot(index, input);
    const running = this.rounds.round > 1 || this.rounds.alive > 0 || this.rounds.pauseSecondsLeft <= 0;
    if (running) this.makeSpectator(slot);
    this.rounds.setPlayers(Math.max(1, this.slots.filter((x) => x?.connected).length));
    return slot;
  }

  /** Gast: Mitspieler aus dem Schnappschuss anlegen bzw. entfernen. */
  private syncGuestSlots(present: number[]) {
    for (const i of present) {
      if (i === this.localIndex) continue;
      const sl = this.slots[i];
      if (!sl || !sl.connected) this.addSlot(i, IDLE_INPUT);
    }
    for (const sl of this.slots.filter(Boolean)) {
      if (sl.connected && sl.index !== this.localIndex && !present.includes(sl.index)) this.removeSlot(sl.index);
    }
  }

  setRemoteInput(index: number, input: PlayerInput) {
    if (this.slots[index]) this.slots[index].input = input;
  }

  /** Ein Spiel-Frame (nur Host bzw. Einzelspieler). */
  update(dt: number) {
    this.shopCache.clear();
    if (this.gameOver) { this.updateView(dt); return; }
    if (this.role === 'gast') { this.updateGuest(dt); return; }
    this.now += dt;
    const active = this.slots.filter((s) => s.connected);
    this.updateMultipliers();

    for (const s of active) {
      if (s.remote) {
        const ri = s.input as PlayerInput & { hasData?: boolean; pos?: [number, number, number]; yaw?: number; pitch?: number; crouched?: boolean };
        if (ri.hasData && ri.pos && !s.player.dead) s.player.syncRemote(dt, ri.pos[0], ri.pos[1], ri.pos[2], ri.yaw ?? 0, ri.pitch ?? 0, !!ri.crouched);
      } else {
        this.prepHandling(s, dt);
        s.player.update(dt, this.inputOf(s));
        this.unstick(s, dt);
      }
      if (s.player.downed && s.down.state === 'lebt') this.onDowned(s, active.length === 1);
      if (s.player.dead) continue;
      if (s.index === this.localIndex) this.applyAimAssist(s, dt);
      this.updateWeapons(s, dt);
      this.updateInteraction(s, dt);
      this.updateMoneyRequest(s);
      this.applyLava(s, dt);
      this.applyHazards(s, dt);
      const d = this.drops.tryPickup(s.player.position);
      if (d) this.pickUpDrop(d, s);
    }
    for (const d of this.drops.update(dt)) this.emit({ kind: 'drop', action: 'weg', id: d.id });
    this.physics.step(dt);

    if (this.roundsEnabled) {
      const phase = this.rounds.update(dt);
      if (phase === 'spawn') this.spawnZombie();
    }
    this.updateVortices(dt);
    this.updateDowned(active, dt);
    // Zombies ignorieren Liegende [Design 3]
    this.zombies.update(dt, active.filter((s) => !s.player.downed).map((s) => s.player));
    this.hazardView.sync(this.zombies.hazards.list);
    this.dropsView.sync(this.drops.drops, dt);
    this.updatePresses(dt);
    this.updatePending(dt);
    this.updateBox(dt);

    // Spiel vorbei, wenn alle verbundenen Spieler liegen oder tot sind (außer jemand steht gleich selbst auf)
    if (allDown(active.map((s) => s.down))) {
      this.gameOver = true;
      this.emit({ kind: 'spielEnde', round: this.rounds.round });
    }
    this.updateView(dt);
  }

  /** Kamera und Waffe der lokalen Figur nachführen (auch beim Gast). */
  updateView(dt: number) {
    this.effects.update(dt);
    const s = this.local;
    if (!s) return;
    const eye = new THREE.Vector3();
    s.player.eye(eye);
    this.camera.rotation.set(s.player.pitch, s.player.yaw, 0, 'YXZ');
    const aimingNow = this.inputOf(s).isDown('zielen') && !s.player.dead;
    const shoulder = this.viewMode === 'schulter';
    if (shoulder) this.placeShoulderCamera(eye, s, aimingNow);
    else { this.camera.position.copy(eye); this.aimPoint = null; }
    this.view.setFirstPersonVisible(!shoulder);
    const la = this.localAvatar;
    la.visible = shoulder && (!s.player.dead || !!la.userData.anim);
    la.position.set(s.player.position.x, s.player.position.y, s.player.position.z);
    la.rotation.y = s.player.yaw;
    this.viewClock += dt;
    if (shoulder) this.animateAvatar(la, s, dt, true);
    this.updateReviveIcons();
    for (const [i, av] of this.avatars) {
      const p = this.slots[i]?.player;
      if (!p) continue;
      av.position.set(p.position.x, p.position.y, p.position.z);
      av.rotation.y = p.yaw;
      av.visible = !p.dead || !!av.userData.anim; // geriggte Figuren zeigen die Sterbe-Animation
      this.animateAvatar(av, this.slots[i], dt, false);
    }
    const aiming = (s.aimT ?? 0) > 0.5;
    const targetFov = 75 - 17 * (s.aimT ?? 0); // Anlegen nach BO6-Zielzeit
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }
    const w = s.weapons[s.held];
    const [mx, my] = this.inputOf(s).move();
    this.view.update(dt, mx !== 0 || my !== 0, aiming, w ? w.reloadProgress(this.now) : 0);
  }

  /** Kamera hinter die Schulter setzen (an Wänden näher heran) und den Punkt unter dem Fadenkreuz bestimmen. */
  private placeShoulderCamera(eye: THREE.Vector3, s: Slot, aiming: boolean) {
    const o = shoulderOffset(s.player.yaw, s.player.pitch, s.player.crouched);
    const off = new THREE.Vector3(o.x, o.y, o.z);
    let len = off.length();
    if (aiming) len *= 0.6;
    const dir = off.normalize();
    this.camRay.set(eye, dir);
    this.camRay.far = len + 0.2;
    const hit = this.camRay.intersectObjects(this.worldMeshes, false)[0];
    const dist = clampCameraDistance(len, hit ? hit.distance : null);
    this.camera.position.copy(eye).addScaledVector(dir, dist);
    // Fadenkreuz-Strahl aus der Kamera: erster Treffer auf Welt oder Zombie, sonst 100 m
    const fwd = this.aimDirRaw(s);
    this.camRay.set(this.camera.position, fwd);
    this.camRay.far = 100;
    // nur Treffer vor dem Auge zählen (Dinge zwischen Kamera und Figur würden den Schuss nach hinten lenken)
    const first = this.camRay.intersectObjects(this.rayTargets(), false)
      .find((h) => h.point.clone().sub(eye).dot(fwd) > 0.3);
    this.aimPoint = first ? first.point.clone() : this.camera.position.clone().addScaledVector(fwd, 100);
  }

  hud(): HudState {
    const s = this.local;
    const w = this.heldWeapon(s);
    return {
      health: s.player.health,
      dead: s.player.dead,
      weapon: w.inPress ? 'In der Schlackepresse …' : this.weaponLabel(w),
      weaponColor: w.rarity > 0 ? RARITY_COLORS[w.rarity] : w.upgrade > 0 ? '#ffb040' : undefined,
      ammoType: w.ammoType ? AMMO_TYPE_NAMES[w.ammoType] : undefined,
      vest: s.player.vest ? { tier: s.player.vest.tier, frac: s.player.vest.frac } : undefined,
      stamina: s.player.stamina.value,
      ammo: w.ammo,
      reserve: w.reserve,
      reloading: w.reloading,
      points: this.role === 'gast' && this.lastSnap
        ? this.lastSnap.points
        : this.slots.reduce<number[]>((acc, x) => { if (x?.connected) acc[x.index] = x.wallet.points; return acc; }, []),
      round: this.role === 'gast' && this.lastSnap ? this.lastSnap.round : this.rounds.round,
      roundPause: this.role === 'gast' && this.lastSnap ? this.lastSnap.roundPause : this.rounds.pauseSecondsLeft > 0,
      prompt: s.player.dead ? null : this.promptWithRequest(s),
      promptAfford: s.player.dead ? true : this.promptAfford(s),
      holdProgress: this.downedNear(s)?.down.revive ?? s.hold.progress,
      down: s.down.state === 'amBoden' ? { bleed: s.down.bleedLeft, revive: s.down.revive, self: s.down.selfLeft } : undefined,
      out: s.down.state === 'tot',
      request: this.requestText(s),
      maxHealth: s.player.maxHealth,
      perks: [...s.perks].map((p) => ({ icon: PERKS[p].icon, color: PERKS[p].color, name: PERKS[p].name })),
      mates: this.mates(),
      device: s.input.device,
      gameOver: this.gameOver,
      lowHealth: s.player.health < 40,
      reloadKey: keyLabel('nachladen', s.input.device, this.bindingsOf(s)),
      boss: this.bossHud(),
      doubleSec: this.drops.doubleActive ? this.drops.doubleLeft : undefined,
    };
  }

  /** Kaufhinweis; reicht das Geld im Koop nicht, mit Hinweis auf die Geld-Anfrage. */
  private promptWithRequest(s: Slot): string | null {
    const text = this.promptFor(s);
    if (!text) return null;
    const cost = this.promptCost(s);
    const mates = this.slots.filter((o) => o?.connected).length > 1;
    if (mates && cost !== null && this.pointsOf(s) < cost) return `${text} · ${keyLabel('teilen', s.input.device, this.bindingsOf(s))} Mitspieler fragen`;
    return text;
  }

  /** Offene Geld-Anfrage an mich als Text. */
  private requestText(s: Slot): string | undefined {
    const r = this.money.pendingFor(s.index, this.now);
    if (!r) return undefined;
    return `Mitspieler braucht ${r.amount} Punkte (${r.what}) – ${keyLabel('teilen', s.input.device, this.bindingsOf(s))} geben`;
  }

  /** Mitspieler (nicht der lokale) für den HUD-Rand. */
  private mates(): HudState['mates'] {
    const out: HudState['mates'] = [];
    if (this.role === 'gast' && this.lastSnap) {
      this.lastSnap.players.forEach((p, k) => { const i = p.idx ?? k; if (i !== this.localIndex) out.push({ index: i, points: this.lastSnap!.points[i] ?? 0, health: Math.max(0, p.hp) / 100 }); });
      return out;
    }
    for (const x of this.slots.filter(Boolean)) {
      if (!x?.connected || x.index === this.localIndex) continue;
      out.push({ index: x.index, points: x.wallet.points, health: Math.max(0, x.player.health) / 100 });
    }
    return out;
  }

  private bossHud(): HudState['boss'] {
    const b = this.zombies.list.find((z) => z.kind === 'boss' && z.state !== 'tot');
    return b ? { name: ZOMBIE_STATS.boss.label, frac: Math.max(0, b.hp / b.maxHp) } : undefined;
  }

  private bindingsOf(s: Slot): typeof DEFAULT_BINDINGS {
    return (s.input as { bindings?: typeof DEFAULT_BINDINGS }).bindings ?? DEFAULT_BINDINGS;
  }

  private inputOf(s: Slot): PlayerInput {
    return s.index === this.localIndex && this.localInputBlocked ? IDLE_INPUT : s.input;
  }

  // --- Koop: Host → Gast --------------------------------------------------

  makeSnapshot(tick: number): Extract<NetMsg, { t: 'snap' }> {
    const conn = this.slots.filter((s) => s.connected);
    const pts: number[] = [];
    for (const sl of conn) pts[sl.index] = sl.wallet.points;
    for (let i = 0; i < pts.length; i++) pts[i] ??= 0;
    return {
      t: 'snap', tick, round: this.rounds.round, roundPause: this.rounds.pauseSecondsLeft > 0, gameOver: this.gameOver,
      points: pts,
      players: conn.map((s) => {
        const w = this.heldWeapon(s);
        return {
          p: [s.player.position.x, s.player.position.y, s.player.position.z] as [number, number, number],
          yaw: s.player.yaw, pitch: s.player.pitch, hp: s.player.health, crouched: s.player.crouched || s.player.downed,
          life: LIFE_STATES.indexOf(s.down.state), bleed: s.down.bleedLeft, revive: s.down.revive * 100,
          perks: packPerks(s.perks),
          weapons: s.weapons.map((x) => x.id), held: s.held, ammo: w.ammo, reserve: w.reserve,
          mods: s.weapons.map((x) => packMods(x.upgrade, x.rarity, x.inPress)),
          ammoTypes: s.weapons.map((x) => (x.ammoType ? AMMO_TYPES.indexOf(x.ammoType) + 1 : 0)),
          vest: s.player.vest?.tier ?? 0,
          vestDur: s.player.vest?.durability ?? 0,
          idx: s.index,
        };
      }),
      zombies: this.zombies.list.map((z) => ({
        id: z.id,
        p: [z.position.x, z.position.y, z.position.z] as [number, number, number],
        s: ({ zumFenster: 0, reisst: 1, durch: 2, jagt: 3, tot: 4 } as const)[z.state] + (z.crawling ? 8 : 0),
        hp: Math.max(0, z.hp),
        k: ZOMBIE_KINDS.indexOf(z.kind),
        a: (z.armorVisible.helm ? 1 : 0) | (z.armorVisible.weste ? 2 : 0),
      })),
      roundType: ROUND_TYPES.indexOf(this.rounds.type),
      doubleLeft: this.drops.doubleLeft,
    };
  }

  /** Gast: zuletzt angewandte Perks/Waffen (Perks nur bei Änderung neu anwenden). */
  private guestPerkMask = -1;
  private guestWeaponRefs: WeaponState[] = [];

  /** Gast: Schnappschuss vom Host übernehmen. */
  applySnapshot(m: Extract<NetMsg, { t: 'snap' }>, recvTimeSec: number) {
    this.lastSnap = m;
    this.interp.push(recvTimeSec, m.zombies);
    this.rounds.type = ROUND_TYPES[m.roundType] ?? 'normal';
    this.drops.doubleLeft = m.doubleLeft;
    this.updateMultipliers();
    this.gameOver = m.gameOver;
    const idxOf = (p: SnapPlayer, i: number) => p.idx ?? i;
    this.syncGuestSlots(m.players.map(idxOf));
    // Paket 3: Zustand am Boden / ausgeblutet aller Spieler (für Hinweise und das Wiederbeleben-Symbol)
    m.players.forEach((p, k) => {
      const i = idxOf(p, k);
      const sl = this.slots[i];
      if (!sl) return;
      sl.down.state = LIFE_STATES[p.life ?? 0] ?? 'lebt';
      sl.down.bleedLeft = p.bleed ?? 0;
      sl.down.revive = (p.revive ?? 0) / 100;
      if (i !== this.localIndex) {
        sl.player.downed = sl.down.state === 'amBoden';
        // Mitspieler-Figuren (Host und andere Gäste)
        sl.player.health = p.hp;
        sl.player.syncRemote(0, p.p[0], p.p[1], p.p[2], p.yaw, p.pitch, p.crouched);
      }
    });
    // eigene Werte (Leben, Waffen, Munition) – der Host entscheidet
    const me = m.players.find((p, k) => idxOf(p, k) === this.localIndex);
    const ls = this.local;
    if (me && ls) {
      const wasDead = ls.player.dead;
      const wasDown = ls.player.downed;
      ls.player.downed = (me.life ?? 0) === 1;
      if (ls.player.downed && !wasDown) {
        ls.downPistol = ls.weapons.find((w) => w.id === 'pistole') ?? new WeaponState('pistole');
        this.view.setWeapon('pistole');
      } else if (!ls.player.downed && wasDown) {
        ls.downPistol = null;
        if (ls.weapons[ls.held]) this.view.setWeapon(ls.weapons[ls.held].id);
      }
      ls.player.health = me.hp;
      if (wasDead && me.hp > 0) {
        const st = this.level.data.playerStarts[this.localIndex % this.level.data.playerStarts.length];
        ls.player.teleport(st.x, st.y, st.z);
      }
      const ids = me.weapons;
      if (ids.length > 0 && (ids.length !== ls.weapons.length || ids.some((id, i) => ls.weapons[i]?.id !== id))) {
        ls.weapons = ids.map((id) => ls.weapons.find((w) => w.id === id) ?? new WeaponState(id));
      }
      const held = resolveHeld(ls.held, me.held, this.now, this.localSwitchGraceUntil);
      if (held !== ls.held && ls.weapons[held]) {
        ls.held = held;
        this.view.setWeapon(ls.weapons[ls.held].id);
      }
      // Aufrüstung, Seltenheit, Presse, Munitionsart (Paket 2B)
      ls.weapons.forEach((x, i) => {
        const mods = unpackMods(me.mods?.[i] ?? 0);
        if (x.upgrade !== mods.upgrade) x.upgrade = mods.upgrade;
        if (x.rarity !== mods.rarity) x.rarity = mods.rarity;
        x.inPress = mods.inPress;
        const at = me.ammoTypes?.[i] ?? 0;
        x.ammoType = at > 0 ? AMMO_TYPES[at - 1] : null;
      });
      // Perks (Paket 4): Tempo, höchstes Leben, Waffen-Buffs auch beim Gast für Bewegung und Anzeige
      const perkMask = me.perks ?? 0;
      const sameWeapons = ls.weapons.length === this.guestWeaponRefs.length && ls.weapons.every((x, i) => x === this.guestWeaponRefs[i]);
      if (perkMask !== this.guestPerkMask || !sameWeapons) {
        this.guestPerkMask = perkMask;
        this.guestWeaponRefs = [...ls.weapons];
        ls.perks = unpackPerks(perkMask);
        this.applyPerks(ls); // nur bei neuen Perks oder neuen Waffen
      }
      const tier = me.vest ?? 0;
      if (tier === 0) ls.player.vest = null;
      else {
        if (!ls.player.vest || ls.player.vest.tier !== tier) ls.player.vest = new Vest(tier as 1 | 2 | 3);
        ls.player.vest.durability = me.vestDur ?? 0;
      }
      const w = this.heldWeapon(ls);
      if (w) { w.ammo = me.ammo; w.reserve = me.reserve; }
    }
  }

  /** Gast: Ereignis vom Host übernehmen. */
  applyNetEvent(kind: string, data: Record<string, unknown>) {
    switch (kind) {
      case 'brett': {
        const spot = this.barricadeSpots.find((b) => b.barricade.id === data.id);
        if (spot) { spot.barricade.boards = Number(data.boards); this.updateBoards(spot); }
        break;
      }
      case 'kiste': {
        // owner = Spieler der Ziehung; −1 = Umzug beendet (alle zurücksetzen)
        const owner = Number(data.owner ?? -1);
        const phase = data.state as BoxState['phase'];
        this.box.spotIndex = Number(data.spot ?? 0);
        for (let i = 0; i < this.boxStates.length; i++) {
          if (owner >= 0 && i !== owner) continue;
          const b = this.boxStates[i];
          b.phase = phase;
          b.weapon = (data.weapon as WeaponId) ?? null;
          b.owner = owner;
          b.rarity = Number(data.rarity ?? 0);
          b.timer = phase === 'dreht' ? BOX_SPIN_SEC : phase === 'angebot' ? BOX_TAKE_SEC : 3;
          if (phase === 'bereit') this.resetBox(i);
          if (phase === 'angebot' && b.weapon) this.setBoxWeapon(i, b.weapon);
        }
        if (phase === 'bereit' && owner < 0) this.placeBox();
        break;
      }
      case 'presse': {
        // Gast: Zustand der Presse nur für den Hinweis (Waffe und Stufe kommen mit dem Schnappschuss)
        const sl = this.slots[Number(data.player)];
        if (sl) {
          sl.press.phase = data.phase as PressState['phase'];
          sl.press.timer = sl.press.phase === 'arbeitet' ? PRESS_WORK_SEC : sl.press.phase === 'fertig' ? PRESS_PICKUP_SEC : 0;
          sl.press.weapon = sl.press.phase === 'leer' ? null : sl.weapons.find((x) => x.id === data.weapon) ?? null;
        }
        break;
      }
      case 'geldanfrage':
        this.money.ask(Number(data.from), Number(data.to), Number(data.amount), String(data.what), this.now);
        break;
      case 'geld':
        this.money.clear();
        break;
      case 'kauf':
        // Schlachtermesser: der Gast braucht es nur für den Kaufhinweis (Schaden rechnet der Host)
        if (data.what === 'messer' && this.slots[Number(data.player)]) this.slots[Number(data.player)].butcher = true;
        break;
      case 'zone':
        this.openZone(String(data.zone));
        break;
      case 'treffer':
        if (Number(data.player) === this.localIndex) this.view.showHitMarker(!!data.kill);
        break;
      case 'stoss':
        if (Number(data.player) === this.localIndex) this.local.player.push(Number(data.dx), Number(data.dz), 6);
        break;
      case 'spielEnde':
        this.gameOver = true;
        break;
      case 'drop':
        if (data.action === 'neu' && data.drop) {
          const d = data.drop as Drop;
          if (!this.drops.drops.some((x) => x.id === d.id)) this.drops.spawn(d.kind, d.pos, d.id);
        } else {
          this.drops.remove(Number(data.id));
        }
        break;
      case 'effekt':
        break; // die allgemeine Weitergabe unten zeigt ihn (sonst doppelt)
      case 'figur':
        void this.setAvatarFigure(Number(data.player), String(data.id));
        return;
      case 'gefahr':
        this.zombies.hazards.add(data.hazard as 'saeure' | 'brand', { x: Number(data.x), y: 0, z: Number(data.z) }, Number(data.ttl));
        break;
    }
    this.emit({ kind, ...data } as GameEvent);
  }

  private updateGuest(dt: number) {
    this.now += dt;
    const s = this.local;
    const inp = this.inputOf(s);
    this.prepHandling(s, dt);
    s.player.update(dt, inp);
    this.unstick(s, dt);
    this.physics.step(dt);
    if (!s.player.dead) this.applyAimAssist(s, dt);
    if (!s.player.dead) {
      // Mündungsfeuer und Wechsel sofort zeigen; Treffer rechnet der Host
      const w = this.heldWeapon(s);
      w.update(this.now);
      s.hold.update(inp.isDown('benutzen'), dt, this.shopTarget(s)?.key ?? null); // nur Anzeige, gekauft wird beim Host
      if (s.press.phase !== 'leer') s.press.timer = Math.max(0, s.press.timer - dt);
      s.meleeCooldown -= dt;
      if (inp.pressed('nahkampf') && s.meleeCooldown <= 0) {
        s.meleeCooldown = s.butcher ? BUTCHER_KNIFE.cooldownSec : MELEE.cooldownSec;
        const d = this.aimDirRaw(s);
        s.player.push(d.x, d.z, MELEE.lunge); // Ausfallschritt lokal, Treffer rechnet der Host
      }
      if (inp.pressed('waffeWechseln') && this.shopTarget(s)?.selectable) {
        s.stationSel++; // Auswahl an der Station (der Host zählt mit)
        this.shopCache.delete(s.index);
      } else if (inp.pressed('waffeWechseln') && s.weapons.length > 1 && !s.player.downed) {
        s.held = this.nextHeld(s);
        this.localSwitchGraceUntil = this.now + LOCAL_SWITCH_GRACE_SEC;
        this.view.setWeapon(s.weapons[s.held].id);
      } else {
        const wantFire = AUTOMATIC[w.id] ? inp.isDown('schiessen') : inp.pressed('schiessen');
        if (inp.pressed('nachladen')) w.startReload(this.now);
        if (wantFire && sprintReady(handlingOf(w.stats), s.player.sinceSprint) && w.tryFire(this.now)) {
          this.fireFx(s, w);
          this.emit({ kind: 'schuss', player: s.index, weapon: w.id });
        }
      }
    }
    // Zombies als Puppen (100 ms verzögert interpoliert)
    const sample = this.interp.sample(performance.now() / 1000);
    const seen = new Set<number>();
    for (const [id, zs] of sample) {
      seen.add(id);
      let z = this.zombies.list.find((q) => q.id === id);
      if (!z) {
        if ((zs.s & 7) === 4) continue;
        z = this.zombies.spawn({ x: zs.p[0], y: zs.p[1], z: zs.p[2] }, Math.max(1, zs.hp), 'gehen', undefined, id, ZOMBIE_KINDS[zs.k] ?? 'normal');
        z.armor = undefined; // Panzerung rechnet der Host; der Gast zeigt nur, was er meldet
      }
      if (z.state !== 'tot') z.hp = Math.max(1, zs.hp);
      z.visual.setArmor(!!(zs.a & 1), !!(zs.a & 2));
      z.puppetTarget = { x: zs.p[0], y: zs.p[1], z: zs.p[2] };
      z.state = z.state === 'tot' ? 'tot' : (['zumFenster', 'reisst', 'durch', 'jagt', 'tot'] as const)[zs.s & 7];
      if ((zs.s & 8) && !z.crawling) this.zombies.makeCrawl(z, 'bein_l');
      if ((zs.s & 7) === 4 && z.hp > 0) { z.state = 'jagt'; this.zombies.hit(z, 'koerper', 1e9, -1); }
    }
    for (const z of [...this.zombies.list]) if (!seen.has(z.id) && z.state !== 'tot') this.zombies.remove(z);
    this.zombies.update(dt, []);
    this.drops.update(dt);
    this.hazardView.sync(this.zombies.hazards.list);
    this.dropsView.sync(this.drops.drops, dt);
    this.updateBox(dt);
    this.updateView(dt);
  }

  // --- Waffen ------------------------------------------------------------

  private updateWeapons(s: Slot, dt: number) {
    const inp = this.inputOf(s);
    const w = this.heldWeapon(s);
    w.update(this.now);
    s.meleeCooldown -= dt;
    if (s.player.downed && inp.pressed('waffeWechseln')) return; // am Boden nur Pistole und Messer

    if (inp.pressed('waffeWechseln') && this.shopTarget(s)?.selectable) {
      s.stationSel++; // an einer Station blättert die Wechseltaste durch die Angebote
      this.shopCache.delete(s.index);
      return;
    }
    if (inp.pressed('waffeWechseln') && s.weapons.length > 1) {
      const next = this.nextHeld(s);
      if (next !== s.held) {
        w.cancelReload();
        s.held = next;
        if (s.index === this.localIndex) this.view.setWeapon(s.weapons[s.held].id);
      }
      return;
    }
    if (inp.pressed('nachladen')) {
      const was = w.reloading;
      w.startReload(this.now);
      if (!was && w.reloading) this.emit({ kind: 'nachladen', player: s.index });
    }
    if (inp.pressed('nahkampf') && s.meleeCooldown <= 0) {
      s.meleeCooldown = s.butcher ? BUTCHER_KNIFE.cooldownSec : MELEE.cooldownSec;
      this.melee(s);
      return;
    }
    const wantFire = AUTOMATIC[w.id] ? inp.isDown('schiessen') : inp.pressed('schiessen');
    if (!wantFire || !sprintReady(handlingOf(w.stats), s.player.sinceSprint)) return;
    if (w.tryFire(this.now)) {
      this.shoot(s, w);
    } else if (w.ammo === 0 && !w.reloading && w.reserve > 0) {
      w.startReload(this.now);
      this.emit({ kind: 'nachladen', player: s.index });
    }
  }

  private aimDir(s: Slot): THREE.Vector3 {
    if (s.index === this.localIndex && this.viewMode === 'schulter' && this.aimPoint) {
      const d = this.aimPoint.clone().sub(s.player.eye(new THREE.Vector3()) as THREE.Vector3);
      if (d.lengthSq() > 0.01) return d.normalize();
    }
    return this.aimDirRaw(s);
  }

  private aimDirRaw(s: Slot): THREE.Vector3 {
    const { yaw, pitch } = s.player;
    return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  /** Waffenmodell über der Kiste zeigen. */
  /**
   * Waffenmodell über der Kiste zeigen. Modelle werden je Spieler einmal gebaut und danach nur
   * ein-/ausgeblendet (beim Drehen wechselt das Bild alle 0,15 s – kein Neubau, keine GC-Spitzen).
   */
  private setBoxWeapon(i: number, id: WeaponId) {
    if (this.boxShown[i] === id) return;
    this.boxShown[i] = id;
    const cache = this.boxModels[i];
    let model = cache.get(id);
    if (!model) {
      model = buildWeaponModel(id);
      model.position.z = WEAPON_SHAPES[id].len / 2; // mittig über der Kiste
      cache.set(id, model);
      this.boxWeaponMeshes[i].add(model);
    }
    for (const m of cache.values()) m.visible = m === model;
  }
  /** Je Spieler (höchstens 2, AGENTS.md) gebaute Kistenmodelle; leben so lange wie die Kiste. */
  private readonly boxModels: Map<WeaponId, THREE.Object3D>[] = this.boxStates.map(() => new Map());

  /** Waffe in die Hand geben (wie aus der Kiste genommen). */
  giveWeapon(slot: number, id: WeaponId, rarity = 0) {
    const s = this.slots[slot];
    if (!s) return;
    const next = takeWeapon(s.weapons.map((w) => w.id), s.held, id, perkBuffs(s.perks).maxCarried);
    s.weapons = next.carried.map((wid) => s.weapons.find((w) => w.id === wid) ?? new WeaponState(wid, 0, wid === id ? rarity : 0));
    s.held = next.held;
    this.applyPerks(s);
    if (s.index === this.localIndex) this.view.setWeapon(s.weapons[s.held].id);
  }

  /** Mündungsbild und Rückstoß – nur für den Spieler, der hier die Kamera führt. */
  private fireFx(s: Slot, w: WeaponState) {
    if (s.index !== this.localIndex) return;
    this.view.fire();
    const [up, side] = recoilKick(w.stats.class, (s.aimT ?? 0) > 0.5, Math.random);
    s.player.kick(up, side);
  }

  /** Tempo und Anlegen der gehaltenen Waffe (BO6-Handhabung) vor dem Bewegungsschritt. */
  private prepHandling(s: Slot, dt: number) {
    const w = s.weapons[s.held];
    const h = w ? handlingOf(w.stats) : HANDLING.pistole;
    s.player.walkMul = h.walk;
    s.player.sprintMul = h.sprint;
    const want = this.inputOf(s).isDown('zielen') && !s.player.dead;
    s.aimT = stepAim(s.aimT ?? 0, want, h.adsMs, dt);
  }

  private shoot(s: Slot, w: WeaponState) {
    const origin = s.player.eye(new THREE.Vector3()) as THREE.Vector3;
    const spread = w.stats.spreadDeg * (1 - 0.65 * (s.aimT ?? (s.input.isDown('zielen') ? 1 : 0)));
    const hits = new Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>();
    const add = (z: Zombie, dmg: number, zone: HitZone, part: ZombiePart) => {
      const prev = hits.get(z);
      // Schrot: Schaden je Zombie aufsummieren, beste Trefferzone merken
      hits.set(z, { dmg: (prev?.dmg ?? 0) + dmg, zone: prev ? betterZone(prev.zone, zone) : zone, part: prev?.part ?? part });
    };
    const st = w.stats;
    const dir = this.aimDir(s);
    switch (st.mode) {
      case 'treffer':
        for (const d of spreadDirections(dir, spread, st.pellets, Math.random)) this.traceShot(s, origin, d, st.damage, st.pierce ?? 0, add, st.class, st.headMul);
        break;
      case 'explosiv': {
        const at = this.impactPoint(origin, spreadDirections(dir, spread, 1, Math.random)[0]);
        this.blast(s, w, at, origin, st.damage, st.splash ?? 3, add);
        break;
      }
      case 'haftbolzen': {
        // Bolzen bleibt im Zombie oder in der Wand stecken und zündet nach `fuse` s
        const d = spreadDirections(dir, spread, 1, Math.random)[0];
        let stuck: { z: Zombie | null; at: THREE.Vector3 } | null = null;
        this.traceShot(s, origin, d, 0, 0, (z) => { stuck ??= { z, at: this.chest(z) }; });
        const at = stuck ? (stuck as { at: THREE.Vector3 }).at : this.impactPoint(origin, d);
        const fuse = st.fuse ?? 1;
        this.pendingBlasts.push({ slot: s.index, weapon: w, at, from: origin.clone(), follow: (stuck as { z: Zombie | null } | null)?.z ?? null, left: fuse, dmg: st.damage, r: st.splash ?? 3 });
        this.emit({ kind: 'effekt', type: 'bolzen', points: [at.x, at.y, at.z, fuse], player: s.index, weapon: w.id });
        break;
      }
      case 'bogen': {
        // Granate im Bogenflug; Einschlag nach der echten Flugzeit
        const arc = this.arcFlight(origin, dir, st.launch ?? 25);
        this.pendingBlasts.push({ slot: s.index, weapon: w, at: arc.at, from: arc.before, follow: null, left: arc.time, dmg: st.damage, r: st.splash ?? 4 });
        this.emit({ kind: 'effekt', type: 'bogen', points: arc.points, player: s.index, weapon: w.id });
        break;
      }
      case 'schiene':
        // erst aufladen, dann feuern (Richtung beim Auslösen)
        this.pendingRails.push({ slot: s.index, weapon: w, left: st.charge ?? 0.6 });
        this.fireFx(s, w);
        this.emit({ kind: 'schuss', player: s.index, weapon: w.id });
        return;
      case 'kette': this.chainShot(s, origin, dir, w, add); break;
      case 'kegel': this.coneShot(s, origin, dir, w, add); break;
      case 'wirbel': {
        const at = this.impactPoint(origin, dir);
        this.vortices.push({ x: at.x, z: at.z, left: VORTEX.sec, owner: s.index, bossHit: new Set() });
        while (this.vortices.length > VORTEX.max) this.vortices.shift();
        this.emit({ kind: 'effekt', type: 'wirbel', points: [at.x, 0, at.z, VORTEX.radius], player: s.index, weapon: w.id });
        break;
      }
    }

    this.applyHits(s, w, hits);
    this.fireFx(s, w);
    this.emit({ kind: 'schuss', player: s.index, weapon: w.id });
  }

  /**
   * Treffer eines Schusses verbuchen: Schaden, Punkte, Waffen-Effekt, Munitionsart, ein Treffer-Ereignis
   * (Strahler treffen viele Zombies zugleich). Auch für verzögerte Explosionen und die Schienenkanone.
   */
  private applyHits(s: Slot, w: WeaponState, hits: Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>) {
    const st = w.stats;
    let any = false, head = false, killed = false;
    let procDone = false;
    for (const [z, h] of hits) {
      // Kopfjäger: Kopfschaden +25 % (Paket 4)
      const raw = h.zone === 'kopf' && s.perks.has('kopfjaeger') ? h.dmg * PERK_EFFECT.headBonus : h.dmg;
      // Wunderwaffen töten den Boss nie auf einen Schlag
      const dmg = z.kind === 'boss' && isWonder(w.id) ? Math.min(raw, z.maxHp * WONDER_BOSS_SHARE) : raw;
      const res = this.zombies.hit(z, h.zone, dmg, s.index, h.part);
      if (res === 'lebt') s.wallet.earn('treffer');
      any = true;
      head ||= h.zone === 'kopf';
      killed ||= res === 'tot';
      if (res === 'lebt' && st.effect === 'frost') this.zombies.slow(z, 0.35, 3);
      if (res === 'lebt' && st.effect === 'brand') this.zombies.burn(z, 30, 3, s.index);
      // Munitionsart (Werkstatt): 15 % Chance, 3 s Abklingzeit je Waffe
      if (!procDone && w.ammoType && tryProc(Math.random, this.now, w.lastProc)) {
        w.lastProc = this.now;
        procDone = true;
        this.ammoProc(s, w, w.ammoType, z, Math.max(1, h.dmg));
      }
      // Elementarschuss: Treffer lösen mit 5 % eine zufällige Munitionsart aus (gleiche Abklingzeit)
      if (!procDone && s.perks.has('elementarschuss') && tryProc(Math.random, this.now, w.lastProc, PERK_EFFECT.elementalChance)) {
        w.lastProc = this.now;
        procDone = true;
        this.ammoProc(s, w, AMMO_TYPES[Math.floor(Math.random() * AMMO_TYPES.length)], z, Math.max(1, h.dmg));
      }
    }
    if (any) {
      this.emit({ kind: 'treffer', player: s.index, kopf: head, kill: killed });
      if (s.index === this.localIndex) this.view.showHitMarker(killed);
    }
  }

  /** Wirkung einer ausgelösten Munitionsart am getroffenen Zombie (Paket 2B, BO7-Vorbild). */
  private ammoProc(s: Slot, w: WeaponState, type: AmmoType, z: Zombie, shotDmg: number) {
    switch (type) {
      case 'brand':
        this.zombies.burn(z, z.maxHp * AMMO_EFFECT.brandShare, AMMO_EFFECT.brandSec, s.index);
        break;
      case 'frost':
        this.zombies.slow(z, AMMO_EFFECT.frostSlow, AMMO_EFFECT.frostSec);
        break;
      case 'blitz': {
        // springt auf bis zu 3 weitere Zombies
        const pts = [z.position.x, z.position.y + 1.2, z.position.z];
        const done = new Set<Zombie>([z]);
        let cur = z;
        const extra = new Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>();
        for (let k = 0; k < AMMO_EFFECT.blitzJumps; k++) {
          let best: Zombie | null = null, bd: number = AMMO_EFFECT.blitzRange;
          for (const o of this.zombies.list) {
            if (done.has(o) || o.state === 'tot') continue;
            const d = Math.hypot(o.position.x - cur.position.x, o.position.z - cur.position.z);
            if (d < bd && this.lineOfSight(this.chest(cur), this.chest(o))) { bd = d; best = o; }
          }
          if (!best) break;
          done.add(best);
          extra.set(best, { dmg: shotDmg, zone: 'koerper', part: 'koerper' });
          pts.push(best.position.x, best.position.y + 1.2, best.position.z);
          cur = best;
        }
        for (const [o, h] of extra) this.zombies.hit(o, h.zone, h.dmg, s.index, h.part);
        if (pts.length > 3) this.emit({ kind: 'effekt', type: 'blitz', points: pts, player: s.index, weapon: w.id });
        break;
      }
      case 'explosiv': {
        const at = this.chest(z);
        const hits = new Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>();
        this.blast(s, w, at, at.clone().setY(at.y + 0.5), shotDmg * 0.6, AMMO_EFFECT.explosivRadius, (o, dmg, zone, part) => { if (o !== z) hits.set(o, { dmg, zone, part }); });
        for (const [o, h] of hits) this.zombies.hit(o, h.zone, h.dmg, s.index, h.part);
        break;
      }
      case 'verwirrung':
        this.zombies.confuse(z, AMMO_EFFECT.verwirrungSec, s.index);
        break;
    }
  }

  /** Flächenschaden um `at` (Sichtlinie von knapp vor dem Einschlag), Explosions-Effekt. */
  private blast(s: Slot, w: WeaponState, at: THREE.Vector3, from: THREE.Vector3, damage: number, r: number, add: (z: Zombie, dmg: number, zone: HitZone, part: ZombiePart) => void) {
    // Prüfpunkt etwas vor der Aufschlagstelle (Richtung Schütze), damit die getroffene Wand nicht selbst blockiert
    const back = from.clone().sub(at);
    const probe = back.lengthSq() > 1e-6 ? at.clone().addScaledVector(back.normalize(), 0.3) : at.clone();
    for (const z of this.zombies.list) {
      if (z.state === 'tot') continue;
      const d = Math.hypot(z.position.x - at.x, z.position.y + 1 - at.y, z.position.z - at.z);
      if (d <= r && this.lineOfSight(probe, this.chest(z))) add(z, Math.round(damage * (1 - (d / r) * 0.6)), 'koerper', 'koerper');
    }
    this.emit({ kind: 'effekt', type: 'explosion', points: [at.x, at.y, at.z, r], player: s.index, weapon: w.id });
  }

  /**
   * Bogenflug einer Granate: Schritte von 1/30 s mit Schwerkraft, Strahl je Schritt gegen Welt und Zombies.
   * Liefert Einschlag, Flugzeit, den Punkt kurz davor (für die Sichtlinie) und die Bahnpunkte (Effekt).
   */
  private arcFlight(origin: THREE.Vector3, dir: THREE.Vector3, speed: number) {
    // 1/15 s je Abschnitt und höchstens 3 s Flug: im schlimmsten Fall 45 Strahlen – nur beim Abschuss, nicht je Bild
    const step = 1 / 15;
    const pos = origin.clone();
    const vel = dir.clone().multiplyScalar(speed);
    const points = [pos.x, pos.y, pos.z];
    const targets = this.rayTargets();
    let before = pos.clone();
    for (let t = step; t <= ARC_MAX_SEC; t += step) {
      const next = pos.clone().addScaledVector(vel, step);
      vel.y -= ARC_GRAVITY * step;
      const seg = next.clone().sub(pos);
      const len = seg.length();
      this.raycaster.set(pos, seg.normalize());
      this.raycaster.far = len;
      const hit = this.raycaster.intersectObjects(targets, false)[0];
      if (hit || next.y <= 0) {
        const at = hit ? hit.point.clone() : next.setY(0.05);
        points.push(at.x, at.y, at.z);
        return { at, time: t, before, points };
      }
      before = pos.clone();
      pos.copy(next);
      if (Math.round(t / step) % 2 === 0) points.push(pos.x, pos.y, pos.z);
    }
    points.push(pos.x, pos.y, pos.z);
    return { at: pos, time: ARC_MAX_SEC, before, points };
  }

  /** Verzögerte Explosionen (Sprengbolzen, Granaten) und aufgeladene Schienen-Schüsse (Host/Einzelspieler). */
  private updatePending(dt: number) {
    for (let i = this.pendingBlasts.length - 1; i >= 0; i--) {
      const b = this.pendingBlasts[i];
      b.left -= dt;
      if (b.left > 0) continue;
      this.pendingBlasts.splice(i, 1);
      const s = this.slots[b.slot];
      if (!s) continue;
      const at = b.follow && b.follow.state !== 'tot' ? this.chest(b.follow) : b.at;
      const hits = new Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>();
      this.blast(s, b.weapon, at, b.follow ? at.clone().setY(at.y + 0.5) : b.from, b.dmg, b.r, (z, dmg, zone, part) => hits.set(z, { dmg, zone, part }));
      this.applyHits(s, b.weapon, hits);
    }
    for (let i = this.pendingRails.length - 1; i >= 0; i--) {
      const r = this.pendingRails[i];
      r.left -= dt;
      if (r.left > 0) continue;
      this.pendingRails.splice(i, 1);
      const s = this.slots[r.slot];
      if (!s || s.player.dead) continue;
      const origin = s.player.eye(new THREE.Vector3()) as THREE.Vector3;
      const dir = this.aimDir(s);
      const hits = new Map<Zombie, { dmg: number; zone: HitZone; part: ZombiePart }>();
      this.traceShot(s, origin, dir, r.weapon.stats.damage, r.weapon.stats.pierce ?? 99, (z, dmg, zone, part) => hits.set(z, { dmg, zone, part }), r.weapon.stats.class);
      const end = this.impactPoint(origin, dir);
      this.emit({ kind: 'effekt', type: 'schiene', points: [origin.x, origin.y - 0.15, origin.z, end.x, end.y, end.z], player: s.index, weapon: r.weapon.id });
      this.applyHits(s, r.weapon, hits);
    }
  }
  private readonly pendingBlasts: { slot: number; weapon: WeaponState; at: THREE.Vector3; from: THREE.Vector3; follow: Zombie | null; left: number; dmg: number; r: number }[] = [];
  private readonly pendingRails: { slot: number; weapon: WeaponState; left: number }[] = [];

  /**
   * Ein Strahl: trifft bis zu 1 + pierce verschiedene Zombies, eine Wand stoppt ihn.
   * Je Zombie zählt die beste Zone entlang des Strahls (Arm vor dem Gesicht → Kopf; F1).
   * Der Rumpf wird nach Trefferhöhe in Brust (obere Hälfte) und Bauch geteilt.
   */
  private traceShot(s: Slot, origin: THREE.Vector3, d: Vec3, damage: number, pierce: number, add: (z: Zombie, dmg: number, zone: HitZone, part: ZombiePart) => void, cls?: WeaponClass, headMul?: number) {
    this.raycaster.set(origin, new THREE.Vector3(d.x, d.y, d.z));
    this.raycaster.far = 120;
    const found: { z: Zombie; zone: HitZone; part: ZombiePart; dist: number }[] = [];
    let firstPoint: THREE.Vector3 | null = null;
    for (const hit of this.raycaster.intersectObjects(this.rayTargets(), false)) {
      const ud = hit.object.userData as { zombieId?: number; zone?: HitZone; part?: ZombiePart; vis?: string };
      if (ud.zombieId === undefined) break; // Wand
      const z = this.zombies.list.find((q) => q.id === ud.zombieId);
      if (!z || z.state === 'tot') continue;
      let zone = ud.zone!;
      if (ud.vis === 'koerper') zone = hit.object.worldToLocal(TMP_LOCAL.copy(hit.point)).y >= 0 ? 'brust' : 'bauch';
      const known = found.find((f) => f.z === z);
      if (known) {
        if (betterZone(known.zone, zone) !== known.zone) { known.zone = zone; known.part = ud.part!; }
        continue;
      }
      if (found.length > pierce) break;
      found.push({ z, zone, part: ud.part!, dist: hit.distance });
      firstPoint ??= hit.point.clone();
    }
    for (const f of found) add(f.z, computeDamage(damage, f.zone, cls ? falloffFactor(cls, f.dist) : 1, headMul), f.zone, f.part);
    if (firstPoint && s.index === this.localIndex) this.bloodBehind(firstPoint, d);
  }

  /**
   * Zombies + Wände für Strahlen; das Feld wird nur neu gebaut, wenn sich die Zahl der Zombie-Teile geändert hat
   * (Schrot ruft traceShot bis zu 10× pro Schuss – keine neuen Felder pro Kugel).
   */
  private rayTargets(): THREE.Object3D[] {
    const n = this.zombies.hitMeshes.length + this.worldMeshes.length;
    if (!this.rayTargetCache || this.rayTargetCacheN !== n || this.rayTargetCacheFrame !== this.now) {
      this.rayTargetCache = [...this.zombies.hitMeshes, ...this.worldMeshes];
      this.rayTargetCacheN = n;
      this.rayTargetCacheFrame = this.now;
    }
    return this.rayTargetCache;
  }
  private rayTargetCache: THREE.Object3D[] | null = null;
  private rayTargetCacheN = -1;
  private rayTargetCacheFrame = -1;

  private bloodBehind(point: THREE.Vector3, d: Vec3) {
    this.raycaster.set(point, new THREE.Vector3(d.x, d.y, d.z));
    this.raycaster.far = 3;
    const wall = this.raycaster.intersectObjects(this.worldMeshes, false)[0];
    if (wall?.face) this.view.addDecal(wall.point, wall.face.normal.clone().transformDirection(wall.object.matrixWorld));
  }

  /** Ungefähre Mündung der gehaltenen Waffe (rechts unten vor dem Auge). */
  private muzzle(origin: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 {
    const f = dir.clone().normalize();
    const right = new THREE.Vector3(-f.z, 0, f.x).normalize();
    return origin.clone().addScaledVector(f, 0.7).addScaledVector(right, 0.16).add(new THREE.Vector3(0, -0.15, 0));
  }

  /** Aufschlagpunkt eines Schusses (Zombie oder Wand, sonst 120 m weit). */
  private impactPoint(origin: THREE.Vector3, d: Vec3): THREE.Vector3 {
    this.raycaster.set(origin, new THREE.Vector3(d.x, d.y, d.z));
    this.raycaster.far = 120;
    const hit = this.raycaster.intersectObjects(this.rayTargets(), false)
      .find((h) => { const id = h.object.userData.zombieId; return id === undefined || this.zombies.list.some((z) => z.id === id && z.state !== 'tot'); });
    if (hit) return hit.point.clone();
    // Boden (Ebene y = 0)
    const t = d.y < -1e-4 ? Math.min(120, -origin.y / d.y) : 120;
    return origin.clone().addScaledVector(new THREE.Vector3(d.x, d.y, d.z), t);
  }

  /** Freie Sicht zwischen zwei Punkten (nur Welt, keine Zombies)? */
  private lineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 1e-3) return true;
    this.raycaster.set(a, dir.normalize());
    this.raycaster.far = len;
    return this.raycaster.intersectObjects(this.worldMeshes, false).length === 0;
  }

  private chest(z: Zombie): THREE.Vector3 {
    return new THREE.Vector3(z.position.x, z.position.y + (z.kind === 'hund' ? 0.55 : 1.1), z.position.z);
  }

  /** Kettenblitz: erstes Ziel per Strahl, dann zum nächsten Zombie mit Sichtlinie (≤ 8 m), nie doppelt. */
  private chainShot(s: Slot, origin: THREE.Vector3, dir: THREE.Vector3, w: WeaponState, add: (z: Zombie, dmg: number, zone: HitZone, part: ZombiePart) => void) {
    let first: Zombie | null = null;
    let firstZone: HitZone = 'koerper';
    let firstPart: ZombiePart = 'koerper';
    this.traceShot(s, origin, dir, 0, 0, (z, _d, zone, part) => { first = z; firstZone = zone; firstPart = part; });
    const m = this.muzzle(origin, dir);
    const points: number[] = [m.x, m.y, m.z];
    if (!first) {
      const at = this.impactPoint(origin, dir);
      points.push(at.x, at.y, at.z);
      this.emit({ kind: 'effekt', type: 'blitz', points, player: s.index, weapon: w.id });
      return;
    }
    let cur: Zombie = first;
    let dmg = w.stats.damage;
    const done = new Set<Zombie>([cur]);
    add(cur, dmg, firstZone, firstPart);
    let p = this.chest(cur);
    points.push(p.x, p.y, p.z);
    for (let i = 0; i < (w.stats.chain ?? 0); i++) {
      let best: Zombie | null = null;
      let bestD = CHAIN_RANGE;
      for (const z of this.zombies.list) {
        if (z.state === 'tot' || done.has(z)) continue;
        const d = this.chest(z).distanceTo(p);
        if (d <= bestD && this.lineOfSight(p, this.chest(z))) { best = z; bestD = d; }
      }
      if (!best) break;
      cur = best;
      done.add(cur);
      dmg *= 0.8;
      add(cur, Math.round(dmg), 'koerper', 'koerper');
      p = this.chest(cur);
      points.push(p.x, p.y, p.z);
    }
    this.emit({ kind: 'effekt', type: 'blitz', points, player: s.index, weapon: w.id });
  }

  /** Strahler (Frost/Lava): alle Zombies im Kegel mit Sichtlinie. */
  private coneShot(s: Slot, origin: THREE.Vector3, dir: THREE.Vector3, w: WeaponState, add: (z: Zombie, dmg: number, zone: HitZone, part: ZombiePart) => void) {
    const cone = w.stats.cone ?? { range: 6, deg: 20 };
    const cosHalf = Math.cos(((cone.deg / 2) * Math.PI) / 180);
    const d = dir.clone().normalize();
    for (const z of this.zombies.list) {
      if (z.state === 'tot') continue;
      const c = this.chest(z);
      const to = c.clone().sub(origin);
      const len = to.length();
      // Nahe Zombies zählen immer (der Kegel ist vorne schmal)
      if (len > cone.range || (len > 1.2 && to.normalize().dot(d) < cosHalf)) continue;
      if (!this.lineOfSight(origin, c)) continue;
      add(z, w.stats.damage, 'koerper', 'koerper');
    }
    const end = origin.clone().addScaledVector(d, cone.range);
    const m = this.muzzle(origin, d);
    this.emit({ kind: 'effekt', type: 'strahl', points: [m.x, m.y, m.z, end.x, end.y, end.z, cone.deg], player: s.index, weapon: w.id });
  }

  /** Schwerkraft-Wirbel: ziehen Zombies an, töten sie im Kern; Boss nimmt einmalig Schaden. */
  private updateVortices(dt: number) {
    for (const v of this.vortices) {
      v.left -= dt;
      for (const z of [...this.zombies.list]) {
        if (z.state === 'tot') continue;
        const dx = v.x - z.position.x, dz = v.z - z.position.z;
        const d = Math.hypot(dx, dz);
        if (d > VORTEX.radius) continue;
        if (z.kind === 'boss') {
          if (!v.bossHit.has(z.id)) {
            v.bossHit.add(z.id);
            this.zombies.hit(z, 'koerper', z.maxHp * WONDER_BOSS_SHARE, v.owner);
          }
          continue;
        }
        // Zeit im Wirbel zählt, solange er im Radius ist; getötet wird im Kern
        z.vortexTime += dt;
        if (d <= VORTEX.core && z.vortexTime >= VORTEX.killSec) { this.zombies.hit(z, 'koerper', 1e12, v.owner); continue; }
        if (d > 0.3) {
          const step = Math.min(d - 0.2, VORTEX.pull * dt);
          const nx = z.position.x + (dx / d) * step, nz = z.position.z + (dz / d) * step;
          z.position.set(nx, z.position.y, nz);
          z.agent?.teleport({ x: nx, y: z.position.y, z: nz });
          this.zombies.repath(z);
        }
      }
      if (v.left <= 0) {
        // Wirbel vorbei: Zeiten der Überlebenden zurücksetzen (sonst tötet ein späterer Wirbel sofort)
        for (const z of this.zombies.list) if (Math.hypot(v.x - z.position.x, v.z - z.position.z) <= VORTEX.radius + 0.5) z.vortexTime = 0;
      }
    }
    this.vortices = this.vortices.filter((v) => v.left > 0);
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
    // kurzer Ausfallschritt nach vorn (der Gast macht ihn selbst, er steuert seine Bewegung)
    if (!s.remote) s.player.push(dir.x, dir.z, MELEE.lunge);
    if (!best) return;
    this.meleeKill = true;
    const fist = s.perks.has('faustschlag');
    const meleeDmg = (s.butcher ? BUTCHER_KNIFE.damage : MELEE.damage) * (fist ? PERK_EFFECT.meleeFactor : 1);
    const res = this.zombies.hit(best, 'koerper', meleeDmg, s.index);
    if (fist && res === 'lebt') {
      // Faustschlag schleudert weg – aber nie durch eine Wand (Strahl gegen die Welt begrenzt die Weite)
      const from = this.chest(best);
      const flat = new THREE.Vector3(dir.x, 0, dir.z);
      if (flat.lengthSq() < 1e-6) flat.set(-Math.sin(s.player.yaw), 0, -Math.cos(s.player.yaw)); // senkrecht geschlagen
      flat.normalize();
      this.raycaster.set(from, flat);
      this.raycaster.far = PERK_EFFECT.shove + 0.5;
      const wall = this.raycaster.intersectObjects(this.worldMeshes, false)[0];
      const dist = wall ? Math.max(0, wall.distance - 0.5) : PERK_EFFECT.shove;
      this.zombies.shove(best, flat.x, flat.z, dist);
    }
    this.meleeKill = false;
    if (res === 'lebt') s.wallet.earn('treffer');
    // Treffer-Ereignis: Ton beim Schläger, Marker beim Gast (über die Koop-Weitergabe)
    this.emit({ kind: 'treffer', player: s.index, kopf: false, kill: res === 'tot' });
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
      // Brust, mit Kopfjäger der Kopf (Paket 4)
      targets.push({ x: h.x - eye.x, y: h.y - (s.perks.has('kopfjaeger') ? 0 : 0.35) - eye.y, z: h.z - eye.z });
    }
    if (targets.length === 0) return;
    // Blickrichtung, nicht die Schulter-Schussrichtung (sonst dreht sich die Kamera selbst weg)
    const out = aimAssistPull(this.aimDirRaw(s), targets, 6, 0.35 * Math.min(1, dt * 10));
    s.player.yaw = Math.atan2(-out.x, -out.z);
    s.player.pitch = Math.asin(Math.max(-1, Math.min(1, out.y)));
  }

  // --- Zombies & Runden --------------------------------------------------

  /** Neuen Zombie erzeugen (Art nach Runde, oder fest vorgegeben). Kriecher kommen aus Gullys. */
  spawnZombie(forced?: ZombieKind): Zombie | null {
    const living = this.slots.filter((s) => s.connected && !s.player.dead).map((s) => s.player.position);
    const r = this.rounds.round;
    const alive = this.zombies.list.filter((z) => z.state !== 'tot');
    const kind = forced ?? (this.rounds.type === 'hunde' ? 'hund' : null) ?? pickKind(r, Math.random, alive.filter((z) => z.kind !== 'normal').length, alive.length);
    const health = zombieHealth(r) * ZOMBIE_STATS[kind].hpFactor;
    const farFrom = <T,>(list: T[], get: (t: T) => Vec3) => {
      const far = list.filter((t) => living.every((p) => Math.hypot(p.x - get(t).x, p.z - get(t).z) > 8));
      const pool = far.length > 0 ? far : list;
      return pool[Math.floor(Math.random() * pool.length)];
    };
    if (kind === 'kriecher' && this.level.data.gullies.length > 0) {
      const g = farFrom(this.level.data.gullies, (v) => v);
      return this.zombies.spawn(g, health, zombieSpeed(r), undefined, undefined, 'kriecher');
    }
    const open = this.level.data.zombieSpawns.filter((sp) => this.openZones.has(sp.zone));
    if (open.length === 0) return null;
    // Hunde kommen nur von der Straße (Spawns ohne Fenster in der Nähe) und jagen direkt
    const street = open.filter((sp) => !this.behindBarricade(sp.pos));
    const spawns = kind === 'hund' && street.length > 0 ? street : open;
    const sp = farFrom(spawns, (s) => s.pos);
    if (kind === 'hund') return this.zombies.spawn(sp.pos, health, zombieSpeed(r), undefined, undefined, 'hund');
    // Spawn hinter einem Fenster? Dann muss er durch die nächste Barrikade.
    let via: BarricadeSpot | undefined;
    let best = 12;
    for (const b of this.barricadeSpots) {
      const d = Math.hypot(b.pos.x - sp.pos.x, b.pos.z - sp.pos.z);
      if (d < best && isOutside(b, sp.pos)) { best = d; via = b; }
    }
    // ohne Gullys auf der Karte wird ein Kriecher zum normalen Zombie
    const k = kind === 'kriecher' ? 'normal' : kind;
    return this.zombies.spawn(sp.pos, k === kind ? health : zombieHealth(r), zombieSpeed(r), via, undefined, k);
  }

  /** Boss am Straßen-Spawn mit dem größten Abstand zu den Spielern (oder an `at`, für Tests). */
  spawnBoss(at?: Vec3): Zombie {
    const r = this.rounds.round;
    const players = this.slots.filter((s) => s.connected).length;
    const living = this.slots.filter((s) => s.connected && !s.player.dead).map((s) => s.player.position);
    let pos = at;
    if (!pos) {
      const open = this.level.data.zombieSpawns.filter((sp) => this.openZones.has(sp.zone));
      let best = -1;
      for (const sp of open) {
        const d = Math.min(...living.map((p) => Math.hypot(p.x - sp.pos.x, p.z - sp.pos.z)), 1e9);
        if (d > best) { best = d; pos = sp.pos; }
      }
      pos ??= this.level.data.playerStarts[0];
    }
    const health = ZOMBIE_STATS.boss.hpFactor * Math.max(1, players) * zombieHealth(r);
    this.rounds.addExtra();
    const z = this.zombies.spawn(pos, health, zombieSpeed(r), undefined, undefined, 'boss');
    this.emit({ kind: 'boss', round: r });
    return z;
  }

  private onZombieKilled(z: Zombie, by: number, zone: HitZone) {
    if (this.role === 'gast') return;
    this.updateMultipliers();
    this.rounds.onZombieKilled();
    // Zufalls-Drop nur bei Kills durch Spieler (nicht Boss/Hunde-Sonderdrops doppelt)
    if (this.slots[by] && z.kind !== 'boss') {
      const kind = this.drops.roll(Math.random, this.rounds.type);
      if (kind) this.spawnDrop(kind, z.position);
    }
    if (z.kind === 'boss') {
      for (const s of this.slots.filter(Boolean)) if (s.connected) s.wallet.bonus(500);
      this.spawnDrop('munition', z.position);
    }
    // Letzter Hund der Hunderunde: volle Munition
    if (z.kind === 'hund' && this.rounds.type === 'hunde' && this.rounds.remaining === 0) {
      this.spawnDrop('munition', z.position);
    }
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
    this.drops.newRound();
    this.zombies.round = round;
    // Ausgeblutete stehen zur neuen Runde am Start auf: Pistole, Weste (mit Abnutzung), Wunderwaffe [T];
    // normale Waffen, Schlachtermesser und Perks sind weg [T 10.12.]
    for (const s of this.slots.filter(Boolean)) {
      if (s?.connected && s.down.state === 'tot') this.respawn(s);
    }
    this.emit({ kind: 'runde', round, type: this.rounds.type });
  }

  // --- Paket 3: am Boden, Wiederbeleben, Ausbluten, Geld-Anfrage ----------

  /** Wiederbeleben-Symbole über liegenden Mitspielern: durch Wände sichtbar, färben sich beim Ausbluten rot. */
  private updateReviveIcons() {
    for (const s of this.slots.filter(Boolean)) {
      if (!s || s.index === this.localIndex) continue;
      let icon = this.reviveIcons.get(s.index);
      const show = s.connected && s.down.state === 'amBoden';
      if (!show) { if (icon) icon.visible = false; continue; }
      if (!icon) {
        icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: reviveTexture(), depthTest: false, depthWrite: false, transparent: true }));
        icon.name = 'deko_wiederbeleben';
        icon.scale.set(0.6, 0.6, 1);
        icon.renderOrder = 999;
        this.sceneRef.add(icon);
        this.reviveIcons.set(s.index, icon);
      }
      icon.visible = true;
      icon.position.set(s.player.position.x, s.player.position.y + 1.4, s.player.position.z);
      const k = s.down.bleedFrac; // 0 weiß → 1 rot
      (icon.material as THREE.SpriteMaterial).color.setRGB(1, 1 - k, 1 - k);
    }
  }
  private readonly reviveIcons = new Map<number, THREE.Sprite>();
  private readonly lastPainLaut = new Map<number, number>();

  /** Allein im Spiel (Einzelspieler oder Koop ohne Mitspieler)? */
  private get isSolo(): boolean {
    return this.slots.filter((o) => o?.connected).length <= 1;
  }

  /** Perk-Wirkungen auf Spieler und alle Waffen übertragen (nach Kauf, Waffenwechsel, Zubodengehen). */
  applyPerks(s: Slot) {
    const b = perkBuffs(s.perks);
    for (const w of [...s.weapons, ...(s.downPistol ? [s.downPistol] : [])]) w.setBuffs({ damage: b.damage, rpm: b.rpm, reload: b.reload });
    s.player.maxHealth = b.maxHealth;
    if (s.player.health > b.maxHealth) s.player.health = b.maxHealth;
    s.player.speedMul = b.speed;
    s.player.staminaFactor = s.perks.has('ausdauer') ? STAMINA.perkFactor : 1;
  }

  /** Neuer Zustand; allein gibt es einmal pro Spiel kostenloses Selbst-Aufstehen [T]. */
  private newDownState(): DownState {
    const d = new DownState();
    d.selfRevives = this.role === 'solo' ? 1 : 0;
    return d;
  }

  /** Waffe in der Hand: am Boden die Pistole. */
  heldWeapon(s: Slot): WeaponState {
    return s.player.downed && s.downPistol ? s.downPistol : s.weapons[s.held];
  }

  /** Spieler ist gerade zu Boden gegangen. */
  private onDowned(s: Slot, solo: boolean) {
    const lost = downPenalty(s.wallet.points);
    s.wallet.points -= lost;
    s.down.goDown(solo);
    s.hold = new HoldBuy();
    // alle Perks weg [CoD; T], mit Packesel auch die dritte Waffe
    s.perks.clear();
    if (s.weapons.length > 2) {
      s.weapons = s.weapons.slice(0, 2);
      s.held = Math.min(s.held, 1);
    }
    s.weapons.forEach((w) => w.cancelReload());
    // eigene Wachhund P8 ziehen, sonst eine geliehene
    s.downPistol = s.weapons.find((w) => w.id === 'pistole') ?? new WeaponState('pistole');
    this.applyPerks(s);
    if (s.index === this.localIndex) this.view.setWeapon('pistole');
    this.emit({ kind: 'amBoden', player: s.index, lost });
  }

  /** Wer belebt gerade wen wieder (Index Helfer → Index Liegender). */
  private readonly reviving = new Map<number, number>();

  /** Wiederbeleben, Selbst-Aufstehen und Ausbluten aller Liegenden (Host/Einzelspieler). */
  private updateDowned(active: Slot[], dt: number) {
    this.reviving.clear();
    for (const s of active) {
      if (s.down.state !== 'amBoden') continue;
      // Helfer: steht, ist nah genug und hält E
      const helper = active.find((h) => h !== s && h.down.state === 'lebt' && !h.player.dead
        && Math.hypot(h.player.position.x - s.player.position.x, h.player.position.z - s.player.position.z) <= DOWN.reviveRange
        && this.inputOf(h).isDown('benutzen'));
      if (helper) this.reviving.set(helper.index, s.index);
      const res = s.down.tick(dt, !!helper, helper?.perks.has('wiederkehr') ? PERK_EFFECT.reviveSec : DOWN.reviveSec);
      if (res === 'wiederbelebt' || res === 'selbst') {
        s.player.revive(Math.min(DOWN.reviveHealth, s.player.maxHealth));
        s.downPistol = null;
        if (s.index === this.localIndex) this.view.setWeapon(s.weapons[s.held].id);
        this.emit({ kind: 'wiederbelebt', player: s.index, by: helper ? helper.index : s.index });
      } else if (res === 'ausgeblutet') {
        s.player.bleedOut();
        s.downPistol = null;
        this.emit({ kind: 'ausgeblutet', player: s.index });
      }
    }
  }

  /** Später Beitritt: zuschauen bis zur nächsten Runde (dann `respawn`). */
  private makeSpectator(s: Slot) {
    s.down.state = 'tot';
    s.player.bleedOut();
  }

  /** Neue Runde nach dem Ausbluten: am Start mit Pistole, Weste und Wunderwaffe. */
  private respawn(s: Slot) {
    const start = this.level.data.playerStarts[s.index % this.level.data.playerStarts.length];
    s.weapons = respawnWeapons(s.weapons.filter((w) => !w.inPress), (id) => isWonder(id as WeaponId), () => new WeaponState('pistole'));
    s.held = 0;
    s.butcher = false;
    s.press = { phase: 'leer', timer: 0, weapon: null };
    s.down.standUp();
    s.downPistol = null;
    this.applyPerks(s);
    s.player.revive(s.player.maxHealth);
    s.player.teleport(start.x, start.y, start.z);
    if (s.index === this.localIndex) this.view.setWeapon(s.weapons[0].id);
  }

  readonly money = new MoneyRequests();

  /**
   * Geld-Anfrage [T 10.12.]: G an einer Kaufstelle mit zu wenig Punkten fragt den Mitspieler nach dem Fehlbetrag;
   * G beim Gefragten gibt ihn (nur Host/Einzelspieler; allein ohne Wirkung).
   */
  private updateMoneyRequest(s: Slot) {
    if (!this.inputOf(s).pressed('teilen')) return;
    // Koop bis 4: Anfrage geht an den nächsten Mitspieler, der stehend in der Nähe ist
    const others = this.slots.filter((o) => o && o !== s && o.connected && !o.player.dead);
    if (others.length === 0) return;
    const dist = (o: Slot) => Math.hypot(o.player.position.x - s.player.position.x, o.player.position.z - s.player.position.z);
    const other = others.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    const req = this.money.accept(s.index, s.wallet.points, this.now);
    if (req) {
      const asker = this.slots[req.from];
      if (!asker?.connected) return;
      s.wallet.points -= req.amount;
      asker.wallet.points += req.amount;
      this.emit({ kind: 'geld', from: s.index, to: req.from, amount: req.amount });
      return;
    }
    if (s.player.downed) return;
    const need = this.promptCost(s);
    if (need === null || need <= s.wallet.points) return;
    const what = this.promptFor(s) ?? 'Kauf';
    const r = this.money.ask(s.index, other.index, need - s.wallet.points, shortWhat(what), this.now);
    if (r) this.emit({ kind: 'geldanfrage', from: r.from, to: r.to, amount: r.amount, what: r.what });
  }

  // --- Lava --------------------------------------------------------------

  // --- Drops -------------------------------------------------------------

  /** Punkte-Faktor: Doppelte Punkte × Blutmond. */
  private updateMultipliers() {
    const m = (this.drops.doubleActive ? 2 : 1) * (this.rounds.type === 'blutmond' ? SPECIAL_ROUNDS.blutmond.pointFactor : 1);
    for (const s of this.slots.filter(Boolean)) if (s) s.wallet.multiplier = m;
  }

  spawnDrop(kind: DropKind, at: Vec3): Drop {
    const d = this.drops.spawn(kind, { x: at.x, y: 0, z: at.z });
    this.emit({ kind: 'drop', action: 'neu', id: d.id, drop: d });
    return d;
  }

  private pickUpDrop(d: Drop, by: Slot) {
    switch (d.kind) {
      case 'munition':
        for (const s of this.slots.filter(Boolean)) if (s?.connected) for (const w of s.weapons) w.refill();
        break;
      case 'doppelt':
        this.drops.activateDouble();
        break;
      case 'feuerregen': {
        // F2: Glut fällt sichtbar vom Himmel, die Zombies verbrennen in ≈ 1 s (statt lautlos umzufallen).
        const points: number[] = [];
        for (const z of [...this.zombies.list]) {
          if (z.state === 'tot') continue;
          points.push(Math.round(z.position.x * 100) / 100, Math.round(z.position.z * 100) / 100);
          // Boss verliert nur einen Teil seiner LP; alle anderen sterben ohne Einzelpunkte
          if (z.kind === 'boss') this.zombies.hit(z, 'koerper', z.maxHp * DROP_CONFIG.bossDamageShare, -1);
          else this.zombies.burn(z, (z.hp + (z.armor?.weste ?? 0)) / FIRE_RAIN_BURN_SEC + 50, FIRE_RAIN_BURN_SEC + 0.3, -1);
        }
        this.emit({ kind: 'effekt', type: 'feuerregen', points, player: by.index, weapon: 'pistole' });
        by.wallet.bonus(DROP_CONFIG.feuerregenPoints);
        break;
      }
      case 'bretter':
        for (const b of this.barricadeSpots) {
          b.barricade.boards = BOARD_COUNT;
          this.updateBoards(b);
          this.emit({ kind: 'brett', id: b.barricade.id, boards: b.barricade.boards });
        }
        by.wallet.bonus(DROP_CONFIG.bretterPoints);
        break;
    }
    this.updateMultipliers();
    this.emit({ kind: 'drop', action: 'genommen', id: d.id, by: by.index, name: DROP_NAMES[d.kind] });
  }

  /**
   * Steckt ein Spieler über 1 s im Gedränge fest (will laufen, kommt aber keine 0,05 m voran),
   * wird er 0,6 m in die freieste Richtung geschoben.
   */
  private unstick(s: Slot, dt: number) {
    const p = s.player.position;
    const [mx, my] = this.inputOf(s).move();
    // nur Gedränge durch Zombies zählt – gegen Wände und Türen laufen ist kein Feststecken
    const crowded = this.zombies.list.some((z) => z.state !== 'tot' && Math.hypot(z.position.x - p.x, z.position.z - p.z) < 1.2);
    if (Math.hypot(mx, my) < 0.2 || s.player.dead || !crowded) { s.stuck = undefined; return; }
    if (!s.stuck || Math.hypot(p.x - s.stuck.x, p.z - s.stuck.z) >= 0.05) { s.stuck = { time: 0, x: p.x, z: p.z }; return; }
    s.stuck.time += dt;
    if (s.stuck.time < 1) return;
    s.stuck = undefined;
    const near = this.zombies.list.filter((z) => z.state !== 'tot' && Math.hypot(z.position.x - p.x, z.position.z - p.z) < 3);
    const R = this.physics.rapier;
    let best: { x: number; z: number } | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      // Wände in dieser Richtung? (Zombie- und Spieler-Körper zählen nicht)
      const ray = new R.Ray({ x: p.x, y: p.y + 0.9, z: p.z }, { x: dx, y: 0, z: dz });
      const wall = this.physics.world.castRay(ray, 1.0, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC);
      if (wall) continue;
      const tx = p.x + dx * 0.6, tz = p.z + dz * 0.6;
      const score = Math.min(9, ...near.map((z) => Math.hypot(z.position.x - tx, z.position.z - tz)));
      if (score > bestScore) { bestScore = score; best = { x: tx, z: tz }; }
    }
    if (best) s.player.teleport(best.x, p.y, best.z);
  }

  /** Säure und Brandspuren schaden nur Spielern am Boden. */
  private applyHazards(s: Slot, dt: number) {
    const p = s.player.position;
    if (p.y > 0.6) return;
    const dps = this.zombies.hazards.damageAt(p);
    if (dps > 0) s.player.takeDamage(dps * dt);
  }

  private applyLava(s: Slot, dt: number) {
    const p = s.player.position;
    if (p.y > 0.4) return;
    for (const l of this.level.data.lava) {
      if (Math.hypot(p.x - l.pos.x, p.z - l.pos.z) < l.radius) {
        s.player.takeDamage(LAVA_DPS * dt, true); // Lava geht durch jede Weste [T 10.12.]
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
    // Timos Meshy-Brett statt einfarbiger Kästen (lädt nach; bis dahin bleiben die Kästen sichtbar)
    const ids = [...this.boardMeshes.keys()];
    void dressBoards(ids.map((id) => this.boardMeshes.get(id)!), 1.5).then((list) => {
      list?.forEach((inst, k) => {
        this.boardInstances.set(ids[k], inst);
        const spot = this.barricadeSpots.find((b) => b.barricade.id === ids[k]);
        if (spot) inst.count = spot.barricade.boards;
      });
    });
  }

  updateBoards(spot: BarricadeSpot) {
    const boards = this.boardMeshes.get(spot.barricade.id);
    boards?.forEach((b, i) => { b.visible = i < spot.barricade.boards; });
    const inst = this.boardInstances.get(spot.barricade.id);
    if (inst) inst.count = spot.barricade.boards;
  }

  /** Liegt der Punkt draußen vor einem Fenster (höchstens 12 m)? Dann muss ein Zombie dort hindurch. */
  private behindBarricade(p: Vec3): boolean {
    return this.barricadeSpots.some((b) => Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 12 && isOutside(b, p));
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

  /** Punkte eines Spielers (beim Gast aus dem letzten Abgleich). */
  private pointsOf(s: Slot): number {
    if (this.role === 'gast' && this.lastSnap) return this.lastSnap.points[s.index] ?? 0;
    return s.wallet.points;
  }

  /** Kaufstelle in Reichweite: Wandkauf oder Munitionskiste (Paket 2A). */
  private shopTarget(s: Slot): ShopTarget | null {
    const cached = this.shopCache.get(s.index);
    if (cached !== undefined) return cached;
    const t = this.findShopTarget(s);
    this.shopCache.set(s.index, t);
    return t;
  }
  /** Kaufziel je Spieler, gilt für ein Bild (wird in update/updateGuest geleert). */
  private readonly shopCache = new Map<number, ShopTarget | null>();

  private findShopTarget(s: Slot): ShopTarget | null {
    const p = s.player.position;
    const key = keyLabel('benutzen', s.input.device, this.bindingsOf(s));
    let best: ShopTarget | null = null;
    let bd = INTERACT_RANGE;
    this.level.data.wallBuys.forEach((w, i) => {
      if (!(w.item in WALL_PRICES)) return;
      const d = Math.hypot(p.x - w.pos.x, p.z - w.pos.z);
      if (d >= bd) return;
      const item = w.item as WallItem;
      const act = wallAction(item, s.weapons, s.butcher);
      const name = wallItemName(item);
      let text: string, cost: number | null;
      if (act.action === 'nichts') { text = act.reason === 'voll' ? `${name}: Munition voll` : `${name} gekauft`; cost = null; }
      else if (act.action === 'munition') { text = `${key} halten: Munition ${name} – ${act.cost}`; cost = act.cost; }
      else { text = `${key} halten: ${name} kaufen – ${act.cost}`; cost = act.cost; }
      bd = d;
      best = { key: `wand${i}`, text, cost, wall: item };
    });
    this.level.data.ammoBoxes.forEach((a, i) => {
      const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
      if (d >= bd) return;
      const w = s.weapons[s.held];
      const price = ammoBoxPrice(w.id, w.upgrade > 0);
      bd = d;
      best = needsAmmo(w)
        ? { key: `muni${i}`, text: `${key} halten: Munition kaufen – ${price}`, cost: price, ammoBox: true }
        : { key: `muni${i}`, text: 'Munitionskiste: Munition voll', cost: null, ammoBox: true };
    });
    this.level.data.stations.forEach((st, i) => {
      const d = Math.hypot(p.x - st.pos.x, p.z - st.pos.z);
      if (d >= bd + 0.3) return;
      const t = this.stationTarget(s, st.kind, i, key);
      if (!t) return;
      bd = d;
      best = t;
    });
    return best;
  }

  /** Bezeichnung einer getragenen Waffe mit Aufrüst-Namen. */
  weaponLabel(w: WeaponState): string {
    return upgradedName(WEAPON_NAMES[w.id], w.upgrade);
  }

  /** Erste benutzbare Waffe (nicht in der Presse), bevorzugt die gehaltene. */
  private usableHeld(s: Slot): WeaponState | null {
    const w = s.weapons[s.held];
    if (w && !w.inPress) return w;
    return s.weapons.find((x) => !x.inPress) ?? null;
  }

  /** Kaufziel an einer Station (Paket 2B). */
  private stationTarget(s: Slot, kind: string, i: number, key: string): ShopTarget | null {
    const next = keyLabel('waffeWechseln', s.input.device, this.bindingsOf(s));
    const blaetter = ` · ${next} nächste`;
    if (kind.startsWith('perk_')) {
      const id = kind.slice(5) as PerkId;
      const info = PERKS[id];
      if (!info) return null;
      const act = perkAction(id, s.perks, this.isSolo, s.soloRevivesBought);
      if (act.action === 'nichts') return act.reason === 'weg' ? null : { key: `perk${i}`, text: `${info.name}: getrunken`, cost: null, station: kind };
      return { key: `perk${i}`, text: `${key} halten: ${info.name} (${info.text}) – ${act.cost}`, cost: act.cost, station: kind };
    }
    switch (kind) {
      case 'spezial': {
        const item = STATION_WEAPONS[s.stationSel % STATION_WEAPONS.length];
        const act = stationAction(item, s.weapons);
        const name = WEAPON_NAMES[item];
        const text = act.action === 'nichts' ? `${name}: Munition voll${blaetter}`
          : act.action === 'munition' ? `${key} halten: Munition ${name} – ${act.cost}${blaetter}`
            : `${key} halten: ${name} – ${act.cost}${blaetter}`;
        return { key: `spez${i}:${item}`, text, cost: act.action === 'nichts' ? null : act.cost, station: kind, selectable: true };
      }
      case 'weste': {
        const tier = ((s.stationSel % 3) + 1) as 1 | 2 | 3;
        const act = vestAction(tier, s.player.vest);
        const name = VEST_TIERS[tier].name;
        const text = act.action === 'nichts' ? `${name}: ${act.reason === 'voll' ? 'voll' : 'du trägst eine bessere'}${blaetter}`
          : act.action === 'fuellen' ? `${key} halten: ${name} auffüllen – ${act.cost}${blaetter}`
            : `${key} halten: ${name} – ${act.cost}${blaetter}`;
        return { key: `weste${i}:${tier}`, text, cost: act.action === 'nichts' ? null : act.cost, station: kind, selectable: true };
      }
      case 'presse': {
        const pr = s.press;
        if (pr.phase === 'arbeitet') return { key: `presse${i}`, text: `Schlackepresse arbeitet … ${Math.ceil(pr.timer)} s`, cost: null, station: kind };
        if (pr.phase === 'fertig' && pr.weapon) return { key: `presse${i}:fertig`, text: `${key} halten: ${upgradedName(WEAPON_NAMES[pr.weapon.id], pr.weapon.upgrade + 1)} nehmen (${Math.ceil(pr.timer)} s)`, cost: 0, station: kind };
        const w = this.usableHeld(s);
        if (!w) return null;
        const cost = pressCost(w.upgrade);
        return cost === null
          ? { key: `presse${i}`, text: `${this.weaponLabel(w)}: höchste Stufe`, cost: null, station: kind }
          : { key: `presse${i}:${w.id}`, text: `${key} halten: ${WEAPON_NAMES[w.id]} aufrüsten (Stufe ${w.upgrade + 1}) – ${cost}`, cost, station: kind };
      }
      case 'werkstatt': {
        const w = this.usableHeld(s);
        if (!w) return null;
        const offers = workshopOffers(w);
        const o = offers[s.stationSel % offers.length];
        const text = o.cost === null ? `${o.label}${blaetter}` : `${key} halten: ${o.label} – ${o.cost}${blaetter}`;
        return { key: `werk${i}:${w.id}:${s.stationSel % offers.length}`, text, cost: o.cost, station: kind, selectable: true };
      }
    }
    return null;
  }

  /** Liegender Mitspieler in Wiederbelebe-Reichweite. */
  private downedNear(s: Slot): Slot | null {
    return this.slots.find((o) => o && o !== s && o.connected && o.down.state === 'amBoden'
      && Math.hypot(o.player.position.x - s.player.position.x, o.player.position.z - s.player.position.z) <= DOWN.reviveRange) ?? null;
  }

  private promptFor(s: Slot): string | null {
    const key = keyLabel('benutzen', s.input.device, this.bindingsOf(s));
    const p = s.player.position;
    if (s.player.downed) return null;
    if (this.downedNear(s)) return `${key} halten: Mitspieler wiederbeleben`;
    if (this.nearBox(p)) {
      const b = this.boxStates[s.index];
      if (this.boxMoving) return 'Die Kiste zieht um …';
      if (b.phase === 'dreht') return 'Die Kiste dreht …';
      if (b.phase === 'bereit') return `${key} Waffenkiste – ${this.box.cost}`;
      if (b.phase === 'angebot' && b.weapon) return `${key} ${WEAPON_NAMES[b.weapon]}${b.rarity ? ` (${RARITY_NAMES[b.rarity]})` : ''} nehmen`;
    }
    const shop = this.shopTarget(s);
    if (shop) return shop.text;
    const door = this.nearestDoor(p);
    if (door) return `${key} Tür öffnen – ${door.cost}`;
    const bar = this.nearestBarricade(p);
    if (bar && bar.barricade.boards < BOARD_COUNT) return `${key} Brett reparieren`;
    return null;
  }

  /** Preis dessen, was der Hinweis gerade anbietet (`null` = nichts zu kaufen). */
  private promptCost(s: Slot): number | null {
    if (s.player.downed || s.player.dead) return null;
    const p = s.player.position;
    if (this.nearBox(p)) return !this.boxMoving && this.boxStates[s.index].phase === 'bereit' ? this.box.cost : null;
    const shop = this.shopTarget(s);
    if (shop) return shop.cost;
    const door = this.nearestDoor(p);
    return door ? door.cost : null;
  }

  /** Reicht das Geld für das, was der Hinweis anbietet? */
  private promptAfford(s: Slot): boolean {
    const cost = this.promptCost(s);
    return cost === null || this.pointsOf(s) >= cost;
  }

  /** Läuft gerade ein Umzug der Kiste (gilt für beide Spieler)? */
  private get boxMoving(): boolean {
    return this.boxStates.some((b) => b.phase === 'umzug');
  }

  /** Kauf an einer Kaufstelle ausführen (nur Host/Einzelspieler). */
  private buyAt(s: Slot, t: ShopTarget) {
    this.shopCache.delete(s.index);
    if (t.wall) {
      const act = wallAction(t.wall, s.weapons, s.butcher);
      if (act.action === 'nichts' || !s.wallet.trySpend(act.cost)) return;
      if (act.action === 'messer') {
        s.butcher = true;
        this.emit({ kind: 'kauf', player: s.index, what: 'messer' });
      } else if (act.action === 'munition') {
        s.weapons[act.slot].refill();
        this.emit({ kind: 'kauf', player: s.index, what: `munition:${t.wall}` });
      } else {
        this.giveWeapon(s.index, t.wall as WeaponId);
        this.emit({ kind: 'kauf', player: s.index, what: `waffe:${t.wall}` });
      }
      return;
    }
    if (t.station) {
      this.buyAtStation(s, t.station);
      return;
    }
    if (t.ammoBox) {
      const w = s.weapons[s.held];
      if (!needsAmmo(w) || !s.wallet.trySpend(ammoBoxPrice(w.id, w.upgrade > 0))) return;
      const fill = ammoBoxFill(w);
      w.ammo = fill.ammo;
      w.reserve = fill.reserve;
      this.emit({ kind: 'kauf', player: s.index, what: `munitionskiste:${w.id}` });
    }
  }

  /** Kauf an einer Station (nur Host/Einzelspieler). */
  private buyAtStation(s: Slot, kind: string) {
    if (kind.startsWith('perk_')) {
      const id = kind.slice(5) as PerkId;
      const act = perkAction(id, s.perks, this.isSolo, s.soloRevivesBought);
      if (act.action === 'nichts' || !s.wallet.trySpend(act.cost)) return;
      s.perks.add(id);
      if (id === 'wiederkehr' && this.isSolo) {
        s.soloRevivesBought++;
        s.down.selfRevives++;
        // allein nach dem dritten Kauf verschwindet der Automat [CoD]
        if (s.soloRevivesBought >= PERK_EFFECT.soloRevives) this.sceneRef.traverse((o) => { if (o.name.startsWith('deko_station_perk_wiederkehr')) o.visible = false; });
      }
      if (id === 'stahlhaut') s.player.health = PERK_EFFECT.maxHealth; // sofort voll
      this.applyPerks(s);
      this.emit({ kind: 'kauf', player: s.index, what: `perk:${id}` });
      return;
    }
    switch (kind) {
      case 'spezial': {
        const item = STATION_WEAPONS[s.stationSel % STATION_WEAPONS.length];
        const act = stationAction(item, s.weapons);
        if (act.action === 'nichts' || !s.wallet.trySpend(act.cost)) return;
        if (act.action === 'munition') s.weapons[act.slot].refill();
        else this.giveWeapon(s.index, item);
        this.emit({ kind: 'kauf', player: s.index, what: `spezial:${item}` });
        return;
      }
      case 'weste': {
        const tier = ((s.stationSel % 3) + 1) as 1 | 2 | 3;
        const act = vestAction(tier, s.player.vest);
        if (act.action === 'nichts' || !s.wallet.trySpend(act.cost)) return;
        if (act.action === 'kaufen') s.player.vest = new Vest(act.tier);
        else if (s.player.vest) s.player.vest.durability = s.player.vest.max;
        this.emit({ kind: 'kauf', player: s.index, what: `weste:${tier}` });
        return;
      }
      case 'presse': {
        const pr = s.press;
        if (pr.phase === 'fertig' && pr.weapon) {
          // abholen: Stufe hoch, Munition voll, wieder in die Hand
          const w = pr.weapon;
          w.inPress = false;
          w.upgrade += 1;
          w.refill();
          const idx = s.weapons.indexOf(w);
          if (idx >= 0) { s.held = idx; if (s.index === this.localIndex) this.view.setWeapon(w.id); }
          pr.phase = 'leer'; pr.weapon = null; pr.timer = 0;
          this.emit({ kind: 'presse', player: s.index, phase: 'leer', weapon: w.id });
          return;
        }
        if (pr.phase !== 'leer') return;
        const w = this.usableHeld(s);
        const cost = w ? pressCost(w.upgrade) : null;
        if (!w || cost === null || !s.wallet.trySpend(cost)) return;
        // sofort fertig [T 10.12.: „direkt fertig, nicht so lange“]: Stufe hoch, Munition voll, bleibt in der Hand
        w.cancelReload();
        w.upgrade += 1;
        w.refill();
        this.emit({ kind: 'kauf', player: s.index, what: `presse:${w.id}` });
        this.emit({ kind: 'presse', player: s.index, phase: 'leer', weapon: w.id });
        return;
      }
      case 'werkstatt': {
        const w = this.usableHeld(s);
        if (!w) return;
        const offers = workshopOffers(w);
        const o = offers[s.stationSel % offers.length];
        if (o.cost === null || !s.wallet.trySpend(o.cost)) return;
        if (o.kind === 'seltenheit') w.rarity = o.to;
        else w.ammoType = o.type;
        this.emit({ kind: 'kauf', player: s.index, what: `werkstatt:${o.kind === 'seltenheit' ? `selten${o.to}` : o.type}` });
        return;
      }
    }
  }

  /** Nächste benutzbare Waffe (Presse überspringen). */
  private nextHeld(s: Slot): number {
    for (let k = 1; k <= s.weapons.length; k++) {
      const i = (s.held + k) % s.weapons.length;
      if (!s.weapons[i].inPress) return i;
    }
    return s.held;
  }

  /** Schlackepresse: Vorgang und Abholzeit (Host/Einzelspieler). */
  private updatePresses(dt: number) {
    for (const s of this.slots.filter(Boolean)) {
      if (!s) continue;
      const pr = s.press;
      if (pr.phase === 'leer') continue;
      pr.timer -= dt;
      if (pr.timer > 0) continue;
      if (pr.phase === 'arbeitet') {
        pr.phase = 'fertig'; pr.timer = PRESS_PICKUP_SEC;
        this.emit({ kind: 'presse', player: s.index, phase: 'fertig', weapon: pr.weapon?.id });
      } else {
        // nicht abgeholt: Waffe ist weg [CoD]
        const w = pr.weapon;
        pr.phase = 'leer'; pr.weapon = null;
        if (w) {
          s.weapons = s.weapons.filter((x) => x !== w);
          if (s.weapons.length === 0) s.weapons = [new WeaponState('pistole')];
          s.held = Math.min(s.held, s.weapons.length - 1);
          if (s.index === this.localIndex) this.view.setWeapon(s.weapons[s.held].id);
        }
        this.emit({ kind: 'presse', player: s.index, phase: 'leer', weapon: w?.id });
      }
    }
  }

  private updateInteraction(s: Slot, dt: number) {
    if (s.player.downed) return; // am Boden kein Kaufen
    if (this.downedNear(s)) return; // E gehört dem Wiederbeleben
    const p = s.player.position;
    const input = this.inputOf(s);
    // Waffenkiste: jeder Spieler hat seine eigene Ziehung (Koop gleichzeitig möglich)
    // An der Kiste fängt die Kiste die Taste immer ab (auch ohne genug Punkte, beim Drehen oder Umzug) –
    // sonst würde eine Tür oder Kaufstelle dahinter ausgelöst.
    if (this.nearBox(p)) {
      const b = this.boxStates[s.index];
      if (!input.pressed('benutzen') || this.boxMoving) return;
      if (b.phase === 'bereit' && s.wallet.trySpend(this.box.cost)) {
        b.phase = 'dreht'; b.timer = BOX_SPIN_SEC; b.owner = s.index; b.weapon = null;
        this.emit({ kind: 'kauf', player: s.index, what: 'kiste' });
        this.emit({ kind: 'kiste', state: 'dreht', spot: this.box.spotIndex, owner: s.index });
      } else if (b.phase === 'angebot' && b.weapon) {
        this.giveWeapon(s.index, b.weapon, b.rarity ?? 0);
        this.resetBox(s.index);
        this.emit({ kind: 'kiste', state: 'bereit', spot: this.box.spotIndex, owner: s.index });
      }
      return;
    }
    // Kaufstellen: Taste kurz halten
    const shop = this.shopTarget(s);
    if (s.hold.update(input.isDown('benutzen'), dt, shop?.key ?? null) && shop) {
      this.buyAt(s, shop);
      return;
    }
    if (shop) return; // an einer Kaufstelle keine Tür/Barrikade daneben auslösen
    // Tür kaufen
    const door = this.nearestDoor(p);
    if (door && input.pressed('benutzen')) {
      if (s.wallet.trySpend(door.cost)) this.openZone(door.zone, s.index);
      return;
    }
    // Barrikade reparieren (Taste halten)
    const bar = this.nearestBarricade(p);
    if (bar && input.isDown('benutzen') && bar.barricade.repair(this.now)) {
      if (this.limiter.tryReward(s.index)) s.wallet.earn('brett');
      this.updateBoards(bar);
      this.emit({ kind: 'brett', id: bar.barricade.id, boards: bar.barricade.boards });
    }
  }

  openZone(zone: string, by = -1) {
    if (this.openZones.has(zone)) return;
    const door = this.level.doors.get(zone)?.mesh;
    if (door) {
      const i = this.worldMeshes.indexOf(door);
      if (i >= 0) this.worldMeshes.splice(i, 1); // sonst blockiert die offene Tür weiter Schüsse
    }
    this.level.openZone(zone);
    this.openZones.add(zone);
    if (by >= 0) this.emit({ kind: 'kauf', player: by, what: `zone:${zone}` });
  }

  private placeBox() {
    const spot = this.level.data.boxSpots[this.box.spotIndex];
    if (spot) this.boxMesh.position.set(spot.x, spot.y, spot.z);
  }

  /** Ziehung eines Spielers beenden, Modell ausblenden. */
  private resetBox(i: number) {
    const b = this.boxStates[i];
    b.phase = 'bereit'; b.weapon = null; b.owner = -1;
    this.boxWeaponMeshes[i].visible = false;
  }

  /** Waffen über der Kiste: im Koop nebeneinander, allein mittig. */
  private boxOffset(i: number): number {
    // Angebote nebeneinander, wenn mehrere ziehen: Plätze 0–3 auf −0,45 … +0,45 m
    return this.slots.filter((x) => x?.connected).length > 1 ? -0.45 + 0.3 * i : 0;
  }

  private updateBox(dt: number) {
    for (let i = 0; i < this.boxStates.length; i++) {
      const b = this.boxStates[i];
      const mesh = this.boxWeaponMeshes[i];
      if (b.phase === 'bereit') continue;
      b.timer -= dt;
      mesh.position.x = this.boxOffset(i);
      if (b.phase === 'dreht') {
        mesh.visible = true;
        // beim Drehen wechseln die gezeigten Waffen
        this.boxCycle[i] -= dt;
        if (this.boxCycle[i] <= 0) {
          this.boxCycle[i] = 0.15;
          this.setBoxWeapon(i, BOX_WEAPONS[Math.floor(Math.random() * BOX_WEAPONS.length)]);
        }
        mesh.rotation.y += dt * 4;
        if (b.timer <= 0 && this.role !== 'gast') {
          const owner = this.slots[i];
          // Umzug nur, wenn der andere Spieler gerade nicht zieht oder ein Angebot hat
          const otherBusy = this.boxStates.some((o, k) => k !== i && o.phase !== 'bereit');
          const res = this.box.roll(Math.random, owner ? owner.weapons.map((w) => w.id) : [], (k) => !otherBusy && this.openZones.has(this.level.data.boxSpotZones[k]));
          if (res === 'umzug') {
            if (owner) owner.wallet.points += this.box.cost; // Geld zurück
            b.phase = 'umzug'; b.timer = 3; b.weapon = null;
            mesh.visible = false;
            this.emit({ kind: 'kiste', state: 'umzug', spot: this.box.spotIndex, owner: i });
          } else {
            b.phase = 'angebot'; b.timer = BOX_TAKE_SEC; b.weapon = res;
            b.rarity = rollRarity(Math.random); // Kisten-Waffen mit zufälliger Seltenheit [C, BO7]
            this.setBoxWeapon(i, res);
            this.emit({ kind: 'kiste', state: 'angebot', weapon: res, spot: this.box.spotIndex, owner: i, rarity: b.rarity });
          }
        }
      } else if (b.phase === 'angebot') {
        mesh.rotation.y += dt * 1.5;
        if (b.timer <= 0 && this.role !== 'gast') {
          this.resetBox(i);
          this.emit({ kind: 'kiste', state: 'bereit', spot: this.box.spotIndex, owner: i });
        }
      } else if (b.phase === 'umzug') {
        this.boxMesh.position.y += dt * 2;
        if (b.timer <= 0) {
          b.phase = 'bereit'; b.owner = -1;
          this.placeBox();
          if (this.role !== 'gast') this.emit({ kind: 'kiste', state: 'bereit', spot: this.box.spotIndex, owner: -1 });
        }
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

/** Platzhalter-Figur des Mitspielers (bis Timos Modelle da sind). */
function makeAvatar(scene: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  g.add(standardFigure());
  g.name = 'mitspieler';
  scene.add(g);
  return g;
}

/** Aus einem Kaufhinweis den Gegenstand für die Geld-Anfrage holen („[E] halten: Wespe kaufen – 1000“ → „Wespe kaufen“). */
function shortWhat(prompt: string): string {
  return prompt.replace(/^\S+\s+(halten:\s*)?/, '').replace(/\s+–.*$/, '').replace(/\s+·.*$/, '').trim() || 'Kauf';
}

let reviveTex: THREE.CanvasTexture | null = null;
/** Weißes Kreuz im Kreis (einmal gebaut, von allen Symbolen geteilt). */
function reviveTexture(): THREE.CanvasTexture {
  if (reviveTex) return reviveTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 4;
  g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffffff';
  g.fillRect(27, 14, 10, 36);
  g.fillRect(14, 27, 36, 10);
  reviveTex = new THREE.CanvasTexture(c);
  return reviveTex;
}
