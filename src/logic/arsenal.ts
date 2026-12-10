/**
 * Aufrüsten (Schlackepresse), Seltenheit und Munitionsarten (Waffen-Werkstatt) – Paket 2B,
 * Design 08.12.2026 Abschnitte 2.6 und 2.7. Reine Logik ohne Three.js.
 */

// --- Schlackepresse --------------------------------------------------------

/** Preis je Stufe [T]: 1 → 3.000, 2 → 8.000, 3 → 15.000. */
export const PRESS_COSTS = [3000, 8000, 15000] as const;
export const PRESS_MAX = 3;
/** Vorgang und Abholzeit [CoD]. */
export const PRESS_WORK_SEC = 5;
export const PRESS_PICKUP_SEC = 20;

/** Preis für die nächste Stufe, `null` wenn schon voll aufgerüstet. */
export function pressCost(level: number): number | null {
  return level >= PRESS_MAX ? null : PRESS_COSTS[level];
}

export interface StatMods {
  damage: number;
  mag: number;
  reserve: number;
  reload: number;
  rpm: number;
}

/** Wirkung je Stufe gegenüber der Grundwaffe [C]. */
export function upgradeMods(level: number): StatMods {
  return {
    damage: [1, 2, 4, 8][Math.max(0, Math.min(PRESS_MAX, level))], // BO6: Pack-a-Punch verdoppelt je Stufe
    mag: level >= 1 ? 1.5 : 1,
    reserve: level >= 1 ? 2 : 1,
    reload: level >= 2 ? 0.85 : 1,
    rpm: level >= 3 ? 1.15 : 1,
  };
}

const UPGRADE_PREFIX = ['', 'Glüh-', 'Schlacke-', 'Magma-'];
/** Neuer Name der aufgerüsteten Waffe (Fantasienamen, passend zur Lava-Siedlung). */
export function upgradedName(base: string, level: number): string {
  return `${UPGRADE_PREFIX[Math.max(0, Math.min(PRESS_MAX, level))]}${base}`;
}

// --- Seltenheit ------------------------------------------------------------

export const RARITY_NAMES = ['Grau', 'Grün', 'Blau', 'Lila', 'Orange'] as const;
export const RARITY_COLORS = ['#c8c8c8', '#5fd35f', '#4aa8ff', '#c070ff', '#ff9a2e'] as const;
/** Schaden zusätzlich zur Aufrüstung [C; T 10.12.: multiplikativ, bis ×10]. */
export const RARITY_DAMAGE = [1, 1.5, 2, 3, 4] as const; // BO6 Zombies: Common … Legendary
/** Preis, um diese Stufe zu erreichen (nur nacheinander). */
export const RARITY_COSTS = [0, 1000, 2500, 5000, 10000] as const;
export const RARITY_MAX = 4;
/** Zufällige Seltenheit für Kisten-Waffen [C, BO7] in Prozent; mehr Streuung [T 10.12.]. */
export const RARITY_BOX_WEIGHTS = [30, 30, 22, 13, 5] as const;

export function rarityUpgradeCost(rarity: number): number | null {
  return rarity >= RARITY_MAX ? null : RARITY_COSTS[rarity + 1];
}

export function rollRarity(rng: () => number): number {
  let r = rng() * 100;
  for (let i = 0; i < RARITY_BOX_WEIGHTS.length; i++) {
    if (r < RARITY_BOX_WEIGHTS[i]) return i;
    r -= RARITY_BOX_WEIGHTS[i];
  }
  return 0;
}

// --- Munitionsarten ---------------------------------------------------------

export const AMMO_TYPES = ['brand', 'frost', 'blitz', 'explosiv', 'verwirrung'] as const;
export type AmmoType = (typeof AMMO_TYPES)[number];
export const AMMO_TYPE_NAMES: Record<AmmoType, string> = {
  brand: 'Brand', frost: 'Frost', blitz: 'Blitz', explosiv: 'Explosiv', verwirrung: 'Verwirrung',
};
/** „für hohe Kosten“ [T]: 5.000 je Kauf [C]. */
export const AMMO_TYPE_PRICE = 5000;
/** Auslöse-Chance je Treffer und Abklingzeit je Waffe [C, BO7]. */
export const AMMO_PROC_CHANCE = 0.15;
export const AMMO_PROC_COOLDOWN = 3;
/** Wirkungen [C]. */
export const AMMO_EFFECT = {
  brandSec: 4,
  /** Brand-Schaden je Sekunde als Anteil der LP des Zombies. */
  brandShare: 0.25,
  frostSec: 3,
  /** Tempo-Faktor bei Frost. */
  frostSlow: 0.3,
  blitzJumps: 3,
  blitzRange: 6,
  explosivRadius: 2.5,
  verwirrungSec: 8,
} as const;

/** Löst die Munitionsart aus? Abklingzeit gilt je Waffe. */
export function tryProc(rng: () => number, now: number, lastProc: number, chance = AMMO_PROC_CHANCE): boolean {
  if (now - lastProc < AMMO_PROC_COOLDOWN) return false;
  return rng() < chance;
}

// --- Spezialwaffen-Station --------------------------------------------------

/** Die 5 Stations-Waffen und ihre Preise [T: gleich stark, Preis nach Handhabung; C: Preise]. */
export const STATION_WEAPONS = ['flammenwerfer', 'nagelpistole', 'sprengbolzen', 'granatwerfer', 'schienenkanone'] as const;
export type StationWeapon = (typeof STATION_WEAPONS)[number];
export const STATION_PRICES: Record<StationWeapon, number> = {
  flammenwerfer: 3000, nagelpistole: 3500, sprengbolzen: 4000, granatwerfer: 4500, schienenkanone: 5000,
};
