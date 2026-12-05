import type { Vec3 } from './vec3';
import { normalize } from './vec3';

export type WeaponId = 'pistole' | 'smg' | 'sturmgewehr' | 'schrotflinte';
export type HitZone = 'kopf' | 'koerper' | 'glied';

export interface WeaponStats {
  damage: number;
  pellets: number;
  rpm: number;
  mag: number;
  reserve: number;
  reloadSec: number;
  spreadDeg: number;
  tier: 1 | 2 | 3;
}

/** Werte [C], beim Spieltest justierbar. */
export const WEAPONS: Record<WeaponId, WeaponStats> = {
  pistole: { damage: 40, pellets: 1, rpm: 300, mag: 8, reserve: 64, reloadSec: 1.4, spreadDeg: 1, tier: 1 },
  smg: { damage: 30, pellets: 1, rpm: 750, mag: 30, reserve: 180, reloadSec: 2.0, spreadDeg: 3, tier: 2 },
  sturmgewehr: { damage: 45, pellets: 1, rpm: 600, mag: 30, reserve: 150, reloadSec: 2.4, spreadDeg: 2, tier: 2 },
  schrotflinte: { damage: 25, pellets: 8, rpm: 70, mag: 6, reserve: 36, reloadSec: 3.0, spreadDeg: 8, tier: 3 },
};

export const WEAPON_NAMES: Record<WeaponId, string> = {
  pistole: 'Pistole',
  smg: 'MP',
  sturmgewehr: 'Sturmgewehr',
  schrotflinte: 'Schrotflinte',
};

/** Automatische Waffen feuern bei gehaltener Taste weiter. */
export const AUTOMATIC: Record<WeaponId, boolean> = { pistole: false, smg: true, sturmgewehr: true, schrotflinte: false };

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
