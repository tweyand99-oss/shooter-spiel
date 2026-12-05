import { WEAPONS, type WeaponId } from './weapons';

export const BOX_COST = 950;
export const MOVE_CHANCE = 0.12;
export const MIN_ROLLS_BEFORE_MOVE = 4;
export const BOX_SPIN_SEC = 3;
export const BOX_TAKE_SEC = 8;
/** Höchstens so viele Waffen trägt ein Spieler. */
export const MAX_CARRIED = 2;

const TIER_WEIGHT: Record<1 | 2 | 3, number> = { 1: 0.5, 2: 0.35, 3: 0.15 };
const ALL = Object.keys(WEAPONS) as WeaponId[];

/** Waffenkiste: zufällige Waffe nach Stufen-Gewichtung, zieht gelegentlich um. */
export class MysteryBox {
  readonly cost = BOX_COST;
  spotIndex = 0;
  private rollsHere = 0;

  constructor(private readonly spotCount: number) {}

  roll(rng: () => number, current: WeaponId[]): WeaponId | 'umzug' {
    if (this.rollsHere >= MIN_ROLLS_BEFORE_MOVE && this.spotCount > 1 && rng() < MOVE_CHANCE) {
      this.spotIndex = (this.spotIndex + 1) % this.spotCount;
      this.rollsHere = 0;
      return 'umzug';
    }
    this.rollsHere++;

    const avail = ALL.filter((w) => !current.includes(w));
    const pool = avail.length > 0 ? avail : ALL;
    // Stufe ziehen (nur Stufen, aus denen noch etwas verfügbar ist)
    const tiers = ([1, 2, 3] as const).filter((t) => pool.some((w) => WEAPONS[w].tier === t));
    const total = tiers.reduce((s, t) => s + TIER_WEIGHT[t], 0);
    let r = rng() * total;
    let tier = tiers[tiers.length - 1];
    for (const t of tiers) {
      if (r < TIER_WEIGHT[t]) { tier = t; break; }
      r -= TIER_WEIGHT[t];
    }
    const inTier = pool.filter((w) => WEAPONS[w].tier === tier);
    return inTier[Math.min(inTier.length - 1, Math.floor(rng() * inTier.length))];
  }
}

/**
 * Neue Waffe aufnehmen: unter 2 Waffen wird ergänzt, sonst ersetzt sie die gehaltene.
 * Liefert die neue Liste und den Index der nun gehaltenen Waffe.
 */
export function takeWeapon(carried: WeaponId[], held: number, w: WeaponId): { carried: WeaponId[]; held: number } {
  if (carried.length < MAX_CARRIED) return { carried: [...carried, w], held: carried.length };
  const next = [...carried];
  next[held] = w;
  return { carried: next, held };
}
