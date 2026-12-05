import type { Vec3 } from './vec3';
import { normalize } from './vec3';

/** Alle Waffen; die Reihenfolge ist zugleich der Index im Netzprotokoll (nur hinten anhängen!). */
export const WEAPON_IDS = ['pistole', 'revolver', 'hornisse', 'smg', 'brummer', 'funke', 'sturmgewehr', 'hammerschlag', 'feldkarabiner', 'schrotflinte', 'zwilling', 'maehdrescher', 'kettensaege', 'sturmglocke', 'langer_atem', 'habicht', 'bolzer', 'kanonenrohr', 'blitzspule', 'frostrahler', 'schwerkraft', 'lavawerfer'] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];
export type HitZone = 'kopf' | 'koerper' | 'glied';
export type WeaponClass = 'pistole' | 'mp' | 'gewehr' | 'schrot' | 'lmg' | 'scharf' | 'spezial' | 'wunder';
/** treffer = Strahl (ggf. Durchschlag), explosiv = Flächenschaden, kette = Kettenblitz, kegel = Strahler, wirbel = Schwerkraft-Wirbel. */
export type FireMode = 'treffer' | 'explosiv' | 'kette' | 'kegel' | 'wirbel';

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
}

/** Werte [C], beim Spieltest justierbar. */
export const WEAPONS: Record<WeaponId, WeaponStats> = {
  pistole: { damage: 40, pellets: 1, rpm: 300, mag: 8, reserve: 64, reloadSec: 1.4, spreadDeg: 1, tier: 1, class: 'pistole', mode: 'treffer', automatic: false },
  revolver: { damage: 110, pellets: 1, rpm: 120, mag: 6, reserve: 36, reloadSec: 2.6, spreadDeg: 0.8, tier: 1, class: 'pistole', mode: 'treffer', automatic: false, pierce: 1 },
  hornisse: { damage: 28, pellets: 1, rpm: 900, mag: 20, reserve: 120, reloadSec: 1.6, spreadDeg: 3.5, tier: 1, class: 'pistole', mode: 'treffer', automatic: true },
  smg: { damage: 30, pellets: 1, rpm: 750, mag: 30, reserve: 180, reloadSec: 2.0, spreadDeg: 3, tier: 2, class: 'mp', mode: 'treffer', automatic: true },
  brummer: { damage: 42, pellets: 1, rpm: 600, mag: 25, reserve: 175, reloadSec: 2.2, spreadDeg: 3, tier: 2, class: 'mp', mode: 'treffer', automatic: true },
  funke: { damage: 24, pellets: 1, rpm: 1100, mag: 40, reserve: 240, reloadSec: 2.1, spreadDeg: 4, tier: 2, class: 'mp', mode: 'treffer', automatic: true },
  sturmgewehr: { damage: 45, pellets: 1, rpm: 600, mag: 30, reserve: 150, reloadSec: 2.4, spreadDeg: 2, tier: 2, class: 'gewehr', mode: 'treffer', automatic: true },
  hammerschlag: { damage: 75, pellets: 1, rpm: 330, mag: 20, reserve: 120, reloadSec: 2.6, spreadDeg: 1.2, tier: 2, class: 'gewehr', mode: 'treffer', automatic: false, pierce: 1 },
  feldkarabiner: { damage: 90, pellets: 1, rpm: 200, mag: 10, reserve: 80, reloadSec: 2.2, spreadDeg: 0.6, tier: 1, class: 'gewehr', mode: 'treffer', automatic: false, pierce: 1 },
  schrotflinte: { damage: 25, pellets: 8, rpm: 70, mag: 6, reserve: 36, reloadSec: 3.0, spreadDeg: 8, tier: 3, class: 'schrot', mode: 'treffer', automatic: false },
  zwilling: { damage: 32, pellets: 10, rpm: 300, mag: 2, reserve: 32, reloadSec: 2.4, spreadDeg: 10, tier: 2, class: 'schrot', mode: 'treffer', automatic: false },
  maehdrescher: { damage: 20, pellets: 7, rpm: 300, mag: 12, reserve: 60, reloadSec: 3.2, spreadDeg: 9, tier: 3, class: 'schrot', mode: 'treffer', automatic: true },
  kettensaege: { damage: 50, pellets: 1, rpm: 700, mag: 100, reserve: 300, reloadSec: 5.0, spreadDeg: 3.5, tier: 3, class: 'lmg', mode: 'treffer', automatic: true, pierce: 1 },
  sturmglocke: { damage: 70, pellets: 1, rpm: 450, mag: 60, reserve: 240, reloadSec: 4.5, spreadDeg: 3, tier: 3, class: 'lmg', mode: 'treffer', automatic: true, pierce: 2 },
  langer_atem: { damage: 400, pellets: 1, rpm: 45, mag: 5, reserve: 30, reloadSec: 3.4, spreadDeg: 0.2, tier: 3, class: 'scharf', mode: 'treffer', automatic: false, pierce: 4 },
  habicht: { damage: 160, pellets: 1, rpm: 180, mag: 10, reserve: 60, reloadSec: 2.8, spreadDeg: 0.4, tier: 3, class: 'scharf', mode: 'treffer', automatic: false, pierce: 2 },
  bolzer: { damage: 300, pellets: 1, rpm: 60, mag: 1, reserve: 20, reloadSec: 1.6, spreadDeg: 0.3, tier: 2, class: 'spezial', mode: 'treffer', automatic: false, pierce: 3 },
  kanonenrohr: { damage: 600, pellets: 1, rpm: 50, mag: 1, reserve: 12, reloadSec: 3.0, spreadDeg: 0.5, tier: 3, class: 'spezial', mode: 'explosiv', automatic: false, splash: 4 },
  blitzspule: { damage: 900, pellets: 1, rpm: 120, mag: 12, reserve: 60, reloadSec: 2.8, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'kette', automatic: false, chain: 5 },
  frostrahler: { damage: 60, pellets: 1, rpm: 600, mag: 100, reserve: 300, reloadSec: 3.0, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'kegel', automatic: true, cone: { range: 9, deg: 14 }, effect: 'frost' },
  schwerkraft: { damage: 0, pellets: 1, rpm: 40, mag: 3, reserve: 15, reloadSec: 3.2, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'wirbel', automatic: false },
  lavawerfer: { damage: 40, pellets: 1, rpm: 900, mag: 120, reserve: 360, reloadSec: 3.5, spreadDeg: 0, tier: 4, class: 'wunder', mode: 'kegel', automatic: true, cone: { range: 7, deg: 22 }, effect: 'brand' },
};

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
};

/** Automatische Waffen feuern bei gehaltener Taste weiter. */
export const AUTOMATIC: Record<WeaponId, boolean> = Object.fromEntries(WEAPON_IDS.map((id) => [id, WEAPONS[id].automatic])) as Record<WeaponId, boolean>;

export function isWonder(id: WeaponId): boolean {
  return WEAPONS[id].tier === 4;
}

const ZONE_FACTOR: Record<HitZone, number> = { kopf: 2, koerper: 1, glied: 0.75 };

export function computeDamage(base: number, hitZone: HitZone): number {
  return Math.round(base * ZONE_FACTOR[hitZone]);
}

/** Magazin, Reserve, Feuerrate und Nachladen einer getragenen Waffe. */
export class WeaponState {
  readonly id: WeaponId;
  readonly stats: WeaponStats;
  ammo: number;
  reserve: number;
  reloading = false;
  private reloadEnd = 0;
  private lastShot = -Infinity;

  constructor(id: WeaponId) {
    this.id = id;
    this.stats = WEAPONS[id];
    this.ammo = this.stats.mag;
    this.reserve = this.stats.reserve;
  }

  tryFire(nowSec: number): boolean {
    if (this.reloading || this.ammo <= 0) return false;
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
    this.reserve = this.stats.reserve;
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
