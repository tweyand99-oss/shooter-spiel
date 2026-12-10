import { WEAPONS, WEAPON_IDS, isWonder, type WeaponId } from './weapons';

export const BOX_COST = 950;
export const MOVE_CHANCE = 0.12;
export const MIN_ROLLS_BEFORE_MOVE = 4;
export const BOX_SPIN_SEC = 3;
/** Gezogene Waffe bleibt so lange liegen [T 08.12.: „etwas länger“]. */
export const BOX_TAKE_SEC = 20;
/** Höchstens so viele Waffen trägt ein Spieler. */
export const MAX_CARRIED = 2;

/** Gewichte je Stufe [C]; Stufe 4 = Wunderwaffen. */
const TIER_WEIGHT: Record<1 | 2 | 3 | 4, number> = { 1: 0.4, 2: 0.36, 3: 0.2, 4: 0.04 };
/** Kisten-Waffen: alle außer den Stations-Waffen (Design 2.4: „nicht in der Kiste“). */
const ALL = WEAPON_IDS.filter((w) => !WEAPONS[w].station) as WeaponId[];

/** Waffenkiste: zufällige Waffe nach Stufen-Gewichtung, zieht gelegentlich um. */
export class MysteryBox {
  readonly cost = BOX_COST;
  spotIndex: number;
  private rollsHere = 0;

  constructor(private readonly spotCount: number, startIndex = 0) {
    this.spotIndex = startIndex;
  }

  /** isOpen(i): darf die Kiste zu Platz i umziehen (Zone gekauft)? */
  roll(rng: () => number, current: WeaponId[], isOpen: (i: number) => boolean = () => true): WeaponId | 'umzug' {
    const next = this.nextOpenSpot(isOpen);
    if (this.rollsHere >= MIN_ROLLS_BEFORE_MOVE && next !== null && rng() < MOVE_CHANCE) {
      this.spotIndex = next;
      this.rollsHere = 0;
      return 'umzug';
    }
    this.rollsHere++;

    // höchstens eine Wunderwaffe im Gepäck
    const hasWonder = current.some(isWonder);
    const allowed = ALL.filter((w) => !(hasWonder && isWonder(w)));
    const avail = allowed.filter((w) => !current.includes(w));
    const pool = avail.length > 0 ? avail : allowed;
    // Stufe ziehen (nur Stufen, aus denen noch etwas verfügbar ist)
    const tiers = ([1, 2, 3, 4] as const).filter((t) => pool.some((w) => WEAPONS[w].tier === t));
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

  private nextOpenSpot(isOpen: (i: number) => boolean): number | null {
    for (let k = 1; k < this.spotCount; k++) {
      const i = (this.spotIndex + k) % this.spotCount;
      if (isOpen(i)) return i;
    }
    return null;
  }
}

/**
 * Neue Waffe aufnehmen: unter `max` Waffen (2, mit Packesel 3) wird ergänzt, sonst ersetzt sie die gehaltene.
 * Liefert die neue Liste und den Index der nun gehaltenen Waffe.
 */
export function takeWeapon(carried: WeaponId[], held: number, w: WeaponId, max: number = MAX_CARRIED): { carried: WeaponId[]; held: number } {
  if (carried.length < max) return { carried: [...carried, w], held: carried.length };
  const next = [...carried];
  next[held] = w;
  return { carried: next, held };
}
