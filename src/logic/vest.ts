/**
 * Westen des Spielers (Paket 2B, Design 2.5): 3 Stufen, fangen Schaden anteilig ab und nutzen sich ab.
 * Schützen gegen alles außer Lava [T 10.12.].
 */

export interface VestTier { name: string; price: number; protect: number; durability: number; speed: number }

/** Stufen 1–3 [C]. */
export const VEST_TIERS: Record<1 | 2 | 3, VestTier> = {
  1: { name: 'Leichte Weste', price: 1500, protect: 0.4, durability: 100, speed: 1 },
  2: { name: 'Mittlere Weste', price: 3000, protect: 0.55, durability: 200, speed: 1 },
  3: { name: 'Schwere Weste', price: 5000, protect: 0.7, durability: 300, speed: 0.95 },
};
/** Füllung: Punkte je fehlendem Haltbarkeitspunkt [C]. */
export const VEST_REFILL_PER_POINT = 10;

export class Vest {
  durability: number;

  constructor(readonly tier: 1 | 2 | 3, durability?: number) {
    this.durability = durability ?? VEST_TIERS[tier].durability;
  }

  get max(): number { return VEST_TIERS[this.tier].durability; }
  get frac(): number { return this.durability / this.max; }
  get speed(): number { return VEST_TIERS[this.tier].speed; }

  /**
   * Schaden abfangen: die Weste nimmt `protect` vom Schaden, höchstens so viel, wie sie noch hält.
   * Liefert den Schaden, der beim Spieler ankommt. Bei 0 Haltbarkeit wirkt sie nicht mehr (bleibt getragen).
   */
  absorb(damage: number): number {
    if (damage <= 0 || this.durability <= 0) return Math.max(0, damage);
    const blocked = Math.min(damage * VEST_TIERS[this.tier].protect, this.durability);
    this.durability -= blocked;
    return damage - blocked;
  }

  /** Preis, um die Weste wieder ganz zu füllen (0 = voll). */
  refillCost(): number {
    return Math.ceil(this.max - this.durability) * VEST_REFILL_PER_POINT;
  }
}

export type VestAction =
  | { action: 'kaufen'; tier: 1 | 2 | 3; cost: number }
  | { action: 'fuellen'; cost: number }
  | { action: 'nichts'; reason: 'voll' | 'besser' };

/**
 * Was passiert an der Westen-Wand für Stufe `tier`? Höhere Stufe kaufen ersetzt die alte;
 * dieselbe Stufe = Füllung nachkaufen; niedrigere Stufe = nichts (man trägt schon eine bessere).
 */
export function vestAction(tier: 1 | 2 | 3, current: Vest | null): VestAction {
  if (!current || tier > current.tier) return { action: 'kaufen', tier, cost: VEST_TIERS[tier].price };
  if (tier < current.tier) return { action: 'nichts', reason: 'besser' };
  const cost = current.refillCost();
  return cost > 0 ? { action: 'fuellen', cost } : { action: 'nichts', reason: 'voll' };
}
