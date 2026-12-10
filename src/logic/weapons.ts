import type { Vec3 } from './vec3';
import { normalize } from './vec3';
import { upgradeMods, RARITY_DAMAGE, type AmmoType } from './arsenal';

/** Alle Waffen; die Reihenfolge ist zugleich der Index im Netzprotokoll (nur hinten anhängen!). */
export const WEAPON_IDS = ['pistole', 'revolver', 'hornisse', 'smg', 'brummer', 'funke', 'sturmgewehr', 'hammerschlag', 'feldkarabiner', 'schrotflinte', 'zwilling', 'maehdrescher', 'kettensaege', 'sturmglocke', 'langer_atem', 'habicht', 'bolzer', 'kanonenrohr', 'blitzspule', 'frostrahler', 'schwerkraft', 'lavawerfer', 'flammenwerfer', 'nagelpistole', 'sprengbolzen', 'granatwerfer', 'schienenkanone'] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];
/**
 * Trefferzonen. `koerper` = Schaden ohne Zone (Explosion, Brand, Strahler) mit Faktor 1.
 * Strahl-Treffer auf den Rumpf werden nach Höhe in `brust`/`bauch` geteilt.
 */
export type HitZone = 'kopf' | 'brust' | 'bauch' | 'koerper' | 'arm' | 'bein';
export type WeaponClass = 'pistole' | 'mp' | 'gewehr' | 'schrot' | 'lmg' | 'scharf' | 'spezial' | 'wunder';
/**
 * treffer = Strahl (ggf. Durchschlag), explosiv = Flächenschaden, kette = Kettenblitz, kegel = Strahler, wirbel = Schwerkraft-Wirbel,
 * haftbolzen = Bolzen bleibt stecken und explodiert nach `fuse` s, bogen = Granate im Bogenflug, schiene = aufladen, dann durchschlagender Strahl.
 */
export type FireMode = 'treffer' | 'explosiv' | 'kette' | 'kegel' | 'wirbel' | 'haftbolzen' | 'bogen' | 'schiene';

export interface WeaponStats {
  damage: number;
  pellets: number;
  rpm: number;
  mag: number;
  reserve: number;
  reloadSec: number;
  spreadDeg: number;
  /** 1–3 normal, 4 = Wunderwaffe. */
  tier: 1 | 2 | 3 | 4;
  class: WeaponClass;
  mode: FireMode;
  automatic: boolean;
  /** Wie viele Zombies ein Schuss zusätzlich durchschlägt. */
  pierce?: number;
  /** Explosionsradius in m. */
  splash?: number;
  /** Kettenblitz: weitere Sprünge. */
  chain?: number;
  /** Strahler: Reichweite und Öffnungswinkel. */
  cone?: { range: number; deg: number };
  effect?: 'frost' | 'brand';
  /** Unendliche Reserve (Standardpistole). */
  infinite?: boolean;
  /** Nur an der Spezialwaffen-Station, nie in der Kiste. */
  station?: boolean;
  /** Haftbolzen: Zündzeit in s. */
  fuse?: number;
  /** Schiene: Aufladezeit in s. */
  charge?: number;
  /** Bogen: Abschussgeschwindigkeit in m/s. */
  launch?: number;
  /** Kopf-Faktor dieser Waffe statt ZONE_FACTOR.kopf (CoD: je Waffe eigener „Crit“-Faktor). */
  headMul?: number;
  /** Vorbild für Feuerrate, Magazin, Reserve, Nachladen (nur Doku, nie im Spiel anzeigen). */
  model?: string;
}

/**
 * Werte [C], beim Spieltest justierbar (Design 08.12.2026, Paket 1.3).
 * Feuerrate, Magazin, Reserve und Nachladen grob nach dem jeweiligen Vorbild (Annäherung, nicht nachgemessen);
 * die Schadenshöhe folgt der Zielkurve in KILL_TARGETS (Test: tests/logic/weapon-curve.test.ts).
 */
export const WEAPONS: Record<WeaponId, WeaponStats> = {
  pistole: { damage: 40, headMul: 4, pellets: 1, rpm: 400, mag: 8, reserve: 80, reloadSec: 1.6, spreadDeg: 1, tier: 1, class: 'pistole', mode: 'treffer', automatic: false, infinite: true, model: 'M1911' },
  revolver: { damage: 60, headMul: 4, pellets: 1, rpm: 150, mag: 6, reserve: 84, reloadSec: 2.8, spreadDeg: 0.8, tier: 1, class: 'pistole', mode: 'treffer', automatic: false, pierce: 1, model: 'Python' },
  hornisse: { damage: 35, headMul: 4, pellets: 1, rpm: 900, mag: 18, reserve: 144, reloadSec: 1.8, spreadDeg: 3, tier: 1, class: 'pistole', mode: 'treffer', automatic: true, model: 'CZ75 Auto' },
  smg: { damage: 45, headMul: 4, pellets: 1, rpm: 732, mag: 30, reserve: 120, reloadSec: 2.8, spreadDeg: 2.2, tier: 2, class: 'mp', mode: 'treffer', automatic: true, model: 'MP5K / BO6 C9' },
  brummer: { damage: 50, headMul: 4, pellets: 1, rpm: 600, mag: 32, reserve: 160, reloadSec: 2.3, spreadDeg: 2.2, tier: 2, class: 'mp', mode: 'treffer', automatic: true, model: 'MPL' },
  funke: { damage: 40, headMul: 4, pellets: 1, rpm: 1000, mag: 30, reserve: 150, reloadSec: 2.0, spreadDeg: 2.8, tier: 2, class: 'mp', mode: 'treffer', automatic: true, model: 'Spectre' },
  sturmgewehr: { damage: 59, headMul: 4.65, pellets: 1, rpm: 800, mag: 30, reserve: 150, reloadSec: 2.86, spreadDeg: 2, tier: 2, class: 'gewehr', mode: 'treffer', automatic: true, model: 'BO6 XM4' },
  hammerschlag: { damage: 100, headMul: 4.65, pellets: 1, rpm: 300, mag: 20, reserve: 140, reloadSec: 2.6, spreadDeg: 1.2, tier: 2, class: 'gewehr', mode: 'treffer', automatic: false, pierce: 1, model: 'FAL' },
  feldkarabiner: { damage: 95, headMul: 4.65, pellets: 1, rpm: 220, mag: 10, reserve: 80, reloadSec: 2.2, spreadDeg: 0.6, tier: 1, class: 'gewehr', mode: 'treffer', automatic: false, pierce: 1, model: 'M14' },
  schrotflinte: { damage: 45, headMul: 2, pellets: 8, rpm: 63, mag: 6, reserve: 54, reloadSec: 3.0, spreadDeg: 8, tier: 3, class: 'schrot', mode: 'treffer', automatic: false, model: 'Stakeout / BO6 Marine SP' },
  zwilling: { damage: 40, headMul: 2, pellets: 10, rpm: 300, mag: 2, reserve: 38, reloadSec: 2.4, spreadDeg: 10, tier: 2, class: 'schrot', mode: 'treffer', automatic: false, model: 'Olympia' },
  maehdrescher: { damage: 35, headMul: 2, pellets: 8, rpm: 300, mag: 10, reserve: 70, reloadSec: 3.13, spreadDeg: 8, tier: 3, class: 'schrot', mode: 'treffer', automatic: true, model: 'SPAS-12 / BO6 Maelstrom' },
  kettensaege: { damage: 90, headMul: 4, pellets: 1, rpm: 700, mag: 100, reserve: 400, reloadSec: 5.0, spreadDeg: 3.5, tier: 3, class: 'lmg', mode: 'treffer', automatic: true, pierce: 1, model: 'HK21' },
  sturmglocke: { damage: 75, headMul: 4, pellets: 1, rpm: 450, mag: 75, reserve: 300, reloadSec: 4.5, spreadDeg: 3, tier: 3, class: 'lmg', mode: 'treffer', automatic: true, pierce: 2, model: 'RPK' },
  langer_atem: { damage: 400, headMul: 5, pellets: 1, rpm: 45, mag: 5, reserve: 50, reloadSec: 3.4, spreadDeg: 0.2, tier: 3, class: 'scharf', mode: 'treffer', automatic: false, pierce: 4, model: 'L96' },
  habicht: { damage: 200, headMul: 5, pellets: 1, rpm: 180, mag: 10, reserve: 60, reloadSec: 2.8, spreadDeg: 0.4, tier: 3, class: 'scharf', mode: 'treffer', automatic: false, pierce: 2, model: 'Dragunov' },
  bolzer: { damage: 340, pellets: 1, rpm: 60, mag: 1, reserve: 20, reloadSec: 1.6, spreadDeg: 0.3, tier: 2, class: 'spezial', mode: 'treffer', automatic: false, pierce: 3, model: 'Armbrust' },
  kanonenrohr: { damage: 900, pellets: 1, rpm: 50, mag: 1, reserve: 12, reloadSec: 3.0, spreadDeg: 0.5, tier: 3, class: 'spezial', mode: 'explosiv', automatic: false, splash: 4, model: 'China Lake' },
  blitzspule: { damage: 900, pellets: 1, rpm: 120, mag: 12, reserve: 60, reloadSec: 2.8, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'kette', automatic: false, chain: 5, model: 'Ray Gun / Wunderwaffe' },
  frostrahler: { damage: 60, pellets: 1, rpm: 600, mag: 100, reserve: 300, reloadSec: 3.0, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'kegel', automatic: true, cone: { range: 9, deg: 14 }, effect: 'frost', model: 'Winter\'s Howl' },
  // F3: Vorher 40 Schuss/min (1,5 s Pause) – fühlte sich wie Nachladen nach jedem Schuss an.
  schwerkraft: { damage: 0, pellets: 1, rpm: 100, mag: 3, reserve: 15, reloadSec: 3.2, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'wirbel', automatic: false, model: 'Gersh Device' },
  lavawerfer: { damage: 90, pellets: 1, rpm: 900, mag: 120, reserve: 360, reloadSec: 3.5, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'kegel', automatic: true, cone: { range: 9, deg: 24 }, effect: 'brand', model: 'Flammenwerfer' },
  // Spezialwaffen-Station (Paket 2B): etwa gleich stark (Schaden je Sekunde ≈ 1.000–1.500 auf ein Ziel), Preis nach Handhabung [T/C].
  flammenwerfer: { damage: 70, pellets: 1, rpm: 900, mag: 100, reserve: 300, reloadSec: 3.0, spreadDeg: 0, tier: 2, class: 'spezial', mode: 'kegel', automatic: true, cone: { range: 6, deg: 20 }, effect: 'brand', station: true },
  nagelpistole: { damage: 110, pellets: 1, rpm: 800, mag: 50, reserve: 250, reloadSec: 2.2, spreadDeg: 2.5, tier: 2, class: 'spezial', mode: 'treffer', automatic: true, pierce: 1, station: true },
  sprengbolzen: { damage: 1000, pellets: 1, rpm: 70, mag: 4, reserve: 24, reloadSec: 2.6, spreadDeg: 0.3, tier: 3, class: 'spezial', mode: 'haftbolzen', automatic: false, splash: 3.5, fuse: 1, station: true },
  granatwerfer: { damage: 1100, pellets: 1, rpm: 60, mag: 6, reserve: 24, reloadSec: 3.4, spreadDeg: 0, tier: 3, class: 'spezial', mode: 'bogen', automatic: false, splash: 4.5, launch: 28, station: true },
  schienenkanone: { damage: 2600, pellets: 1, rpm: 50, mag: 5, reserve: 25, reloadSec: 3.0, spreadDeg: 0, tier: 3, class: 'spezial', mode: 'schiene', automatic: false, pierce: 99, charge: 0.6, station: true },
};

/** Hauptwaffe je Klasse (an ihr wird die Zielkurve mit ±1 Schuss gemessen, die übrigen mit ±2). */
export const CLASS_MAIN: Partial<Record<WeaponClass, WeaponId>> = {
  pistole: 'pistole', mp: 'smg', gewehr: 'sturmgewehr', schrot: 'schrotflinte', lmg: 'kettensaege', scharf: 'langer_atem', spezial: 'bolzer', wunder: 'blitzspule',
};

/** Zielkurve: Kopfschüsse bis Kill (normaler Zombie, nah, nicht aufgerüstet) in Runde 1 / 5 / 10 / 15 als [min, max]. */
export const KILL_TARGET_ROUNDS = [1, 5, 10, 15] as const;
export const KILL_TARGETS: Record<WeaponClass, [number, number][]> = {
  // [T 10.12.: „wie im realen Leben“] – Kaliber bestimmt die Stärke: Scharfschütze > Gewehr/LMG > MP > Pistole
  pistole: [[1, 2], [3, 5], [6, 8], [10, 13]],
  mp: [[1, 2], [3, 4], [5, 7], [8, 11]],
  gewehr: [[1, 1], [2, 3], [3, 4], [4, 7]],
  schrot: [[1, 1], [1, 1], [2, 2], [3, 4]],
  lmg: [[1, 1], [2, 2], [3, 4], [5, 6]],
  scharf: [[1, 1], [1, 1], [1, 2], [1, 2]],
  spezial: [[1, 1], [1, 1], [1, 1], [1, 1]],
  wunder: [[1, 1], [1, 1], [1, 1], [1, 1]],
};

/** Reichweite: voller Schaden bis `full` m, linear fallend bis `min`-Anteil bei `end` m. Ohne Eintrag kein Abfall. */
export const FALLOFF: Partial<Record<WeaponClass, { full: number; end: number; min: number }>> = {
  // Reichweite nach Waffenart [T 10.12.]: Pistole kurz, Gewehr weit, Schrot ab 18 m fast nichts, Scharfschütze ohne Abfall
  pistole: { full: 12, end: 30, min: 0.5 },
  mp: { full: 18, end: 40, min: 0.6 }, // CoD-MP5K 100→50
  gewehr: { full: 40, end: 80, min: 0.75 },
  lmg: { full: 40, end: 80, min: 0.8 },
  schrot: { full: 6, end: 18, min: 0.1 },
};

export function falloffFactor(cls: WeaponClass, dist: number): number {
  const f = FALLOFF[cls];
  if (!f || dist <= f.full) return 1;
  if (dist >= f.end) return f.min;
  return 1 - (1 - f.min) * ((dist - f.full) / (f.end - f.full));
}

/** Fantasienamen [C] – keine echten Hersteller oder Waffen. */
export const WEAPON_NAMES: Record<WeaponId, string> = {
  pistole: 'Wachhund P8',
  revolver: 'Bulle .44',
  hornisse: 'Hornisse',
  smg: 'Wespe',
  brummer: 'Brummer',
  funke: 'Funke',
  sturmgewehr: 'Ackermann',
  hammerschlag: 'Hammerschlag',
  feldkarabiner: 'Feldkarabiner',
  schrotflinte: 'Pumpe',
  zwilling: 'Zwilling',
  maehdrescher: 'Mähdrescher',
  kettensaege: 'Kettensäge',
  sturmglocke: 'Sturmglocke',
  langer_atem: 'Langer Atem',
  habicht: 'Habicht',
  bolzer: 'Bolzer',
  kanonenrohr: 'Kanonenrohr',
  blitzspule: 'Blitzspule',
  frostrahler: 'Frost-Strahler',
  schwerkraft: 'Schwerkraft-Kanone',
  lavawerfer: 'Lava-Werfer',
  flammenwerfer: 'Flammenwerfer',
  nagelpistole: 'Nagelpistole',
  sprengbolzen: 'Sprengbolzen-Armbrust',
  granatwerfer: 'Granatwerfer',
  schienenkanone: 'Schienenkanone',
};

/** Automatische Waffen feuern bei gehaltener Taste weiter. */
export const AUTOMATIC: Record<WeaponId, boolean> = Object.fromEntries(WEAPON_IDS.map((id) => [id, WEAPONS[id].automatic])) as Record<WeaponId, boolean>;

export function isWonder(id: WeaponId): boolean {
  return WEAPONS[id].tier === 4;
}

/** Schadensfaktor je Zone [T, Design 08.12.]. */
export const ZONE_FACTOR: Record<HitZone, number> = { kopf: 2.5, brust: 1.2, bauch: 1, koerper: 1, arm: 0.6, bein: 0.5 };

export function computeDamage(base: number, hitZone: HitZone, distFactor = 1, headMul?: number): number {
  const f = hitZone === 'kopf' && headMul !== undefined ? headMul : ZONE_FACTOR[hitZone];
  return Math.round(base * f * distFactor);
}

/** Höher bewertete Zone gewinnt (ein Strahl, der Arm und Kopf desselben Zombies trifft, zählt als Kopf). */
export function betterZone(a: HitZone, b: HitZone): HitZone {
  return ZONE_FACTOR[b] > ZONE_FACTOR[a] ? b : a;
}

/** Kopfschüsse bis Kill (alle Kugeln treffen) – Grundlage der Zielkurve. */
export function headshotsToKill(id: WeaponId, hp: number): number {
  const st = WEAPONS[id];
  const perShot = st.mode === 'treffer' ? computeDamage(st.damage, 'kopf', 1, st.headMul) * st.pellets : st.damage;
  return Math.ceil(hp / perShot);
}

/** Magazin, Reserve, Feuerrate und Nachladen einer getragenen Waffe. */
export class WeaponState {
  readonly id: WeaponId;
  /** Grundwerte ohne Aufrüstung/Seltenheit. */
  readonly base: WeaponStats;
  private _upgrade = 0;
  private _rarity = 0;
  /** Perks (Paket 4): Doppelschlag, Flinkhand. */
  private buffs = { damage: 1, rpm: 1, reload: 1 };
  private cached: WeaponStats;
  /** Munitionsart aus der Waffen-Werkstatt (Paket 2B). */
  ammoType: AmmoType | null = null;
  /** Zeitpunkt der letzten ausgelösten Munitionsart (Abklingzeit je Waffe). */
  lastProc = -Infinity;
  /** Liegt gerade in der Schlackepresse (nicht benutzbar). */
  inPress = false;
  ammo: number;
  reserve: number;
  reloading = false;
  private reloadEnd = 0;
  private lastShot = -Infinity;

  constructor(id: WeaponId, upgrade = 0, rarity = 0) {
    this.id = id;
    this.base = WEAPONS[id];
    this._upgrade = upgrade;
    this._rarity = rarity;
    this.cached = this.compute();
    this.ammo = this.stats.mag;
    this.reserve = this.stats.infinite ? Infinity : this.stats.reserve;
  }

  /** Wirksame Werte: Grundwerte × Aufrüstung × Seltenheit. */
  get stats(): WeaponStats { return this.cached; }
  /** Aufrüst-Stufe der Schlackepresse (0–3). */
  get upgrade(): number { return this._upgrade; }
  set upgrade(v: number) { this._upgrade = v; this.cached = this.compute(); }
  /** Seltenheit 0 (Grau) bis 4 (Orange). */
  get rarity(): number { return this._rarity; }
  set rarity(v: number) { this._rarity = v; this.cached = this.compute(); }

  /** Perk-Wirkungen setzen (Schaden, Feuerrate, Nachladezeit als Faktoren). */
  setBuffs(b: { damage: number; rpm: number; reload: number }): void {
    if (b.damage === this.buffs.damage && b.rpm === this.buffs.rpm && b.reload === this.buffs.reload) return;
    this.buffs = { ...b };
    this.cached = this.compute();
  }

  private compute(): WeaponStats {
    const m = upgradeMods(this._upgrade);
    const b = this.base;
    const f = this.buffs ?? { damage: 1, rpm: 1, reload: 1 };
    return {
      ...b,
      damage: Math.round(b.damage * m.damage * RARITY_DAMAGE[this._rarity] * f.damage),
      mag: Math.ceil(b.mag * m.mag),
      reserve: Math.ceil(b.reserve * m.reserve),
      reloadSec: b.reloadSec * m.reload * f.reload,
      rpm: b.rpm * m.rpm * f.rpm,
    };
  }

  tryFire(nowSec: number): boolean {
    if (this.inPress || this.reloading || this.ammo <= 0) return false;
    if (nowSec - this.lastShot < 60 / this.stats.rpm - 1e-9) return false;
    this.ammo--;
    this.lastShot = nowSec;
    return true;
  }

  startReload(nowSec: number): void {
    if (this.reloading || this.ammo >= this.stats.mag || this.reserve <= 0) return;
    this.reloading = true;
    this.reloadEnd = nowSec + this.stats.reloadSec;
  }

  /** Nachladen abbrechen (z. B. Waffenwechsel). */
  cancelReload(): void {
    this.reloading = false;
  }

  update(nowSec: number): void {
    if (this.reloading && nowSec >= this.reloadEnd - 1e-9) {
      const take = Math.min(this.stats.mag - this.ammo, this.reserve);
      this.ammo += take;
      this.reserve -= take;
      this.reloading = false;
    }
  }

  /** Anteil des Nachladens 0…1 (für die Anzeige). */
  reloadProgress(nowSec: number): number {
    if (!this.reloading) return 0;
    return Math.min(1, 1 - (this.reloadEnd - nowSec) / this.stats.reloadSec);
  }

  refill(): void {
    this.ammo = this.stats.mag;
    this.reserve = this.stats.infinite ? Infinity : this.stats.reserve;
    this.reloading = false;
  }
}

/** Schussrichtungen mit zufälliger Streuung innerhalb eines Kegels von spreadDeg. */
export function spreadDirections(dir: Vec3, spreadDeg: number, pellets: number, rng: () => number): Vec3[] {
  const d = normalize(dir);
  // zwei Achsen senkrecht zur Schussrichtung
  const up = Math.abs(d.y) < 0.99 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const u = normalize({ x: up.y * d.z - up.z * d.y, y: up.z * d.x - up.x * d.z, z: up.x * d.y - up.y * d.x });
  const v = { x: d.y * u.z - d.z * u.y, y: d.z * u.x - d.x * u.z, z: d.x * u.y - d.y * u.x };
  const maxRad = (spreadDeg * Math.PI) / 180;
  const out: Vec3[] = [];
  for (let i = 0; i < pellets; i++) {
    const ang = maxRad * Math.sqrt(rng()); // gleichmäßig über die Kegelfläche
    const phi = rng() * Math.PI * 2;
    const s = Math.sin(ang), c = Math.cos(ang);
    out.push(normalize({
      x: d.x * c + (u.x * Math.cos(phi) + v.x * Math.sin(phi)) * s,
      y: d.y * c + (u.y * Math.cos(phi) + v.y * Math.sin(phi)) * s,
      z: d.z * c + (u.z * Math.cos(phi) + v.z * Math.sin(phi)) * s,
    }));
  }
  return out;
}
