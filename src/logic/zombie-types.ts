export const ZOMBIE_KINDS = ['normal', 'kreischer', 'brocken', 'kriecher', 'gepanzert', 'lava', 'hund', 'boss'] as const;
export type ZombieKind = (typeof ZOMBIE_KINDS)[number];

export interface ZombieKindStats {
  /** Faktor auf zombieHealth(r); Boss: × Spielerzahl. */
  hpFactor: number;
  /** Faktor auf das Rundentempo; 0 = festes Tempo in fixedSpeed. */
  speedFactor: number;
  /** Festes Tempo in m/s (Kriecher, Hund, Boss). */
  fixedSpeed?: number;
  /** Ab dieser Runde kann die Art in normalen Runden auftauchen. */
  minRound: number;
  /** Anteil, wenn freigeschaltet. */
  weight: number;
  /** Anzeigename. */
  label: string;
}

/** Werte [C], beim Spieltest justierbar. */
export const ZOMBIE_STATS: Record<ZombieKind, ZombieKindStats> = {
  normal: { hpFactor: 1, speedFactor: 1, minRound: 1, weight: 0, label: 'Zombie' },
  kriecher: { hpFactor: 0.6, speedFactor: 0, fixedSpeed: 2.2, minRound: 3, weight: 0.1, label: 'Kriecher' },
  kreischer: { hpFactor: 0.8, speedFactor: 1.1, minRound: 4, weight: 0.08, label: 'Kreischer' },
  brocken: { hpFactor: 2, speedFactor: 0.75, minRound: 5, weight: 0.08, label: 'Fetter Brocken' },
  lava: { hpFactor: 1.2, speedFactor: 1, minRound: 6, weight: 0.08, label: 'Lava-Zombie' },
  gepanzert: { hpFactor: 1, speedFactor: 0.9, minRound: 7, weight: 0.07, label: 'Gepanzerter' },
  hund: { hpFactor: 0.4, speedFactor: 0, fixedSpeed: 6.5, minRound: Infinity, weight: 0, label: 'Mutanten-Hund' },
  boss: { hpFactor: 25, speedFactor: 0, fixedSpeed: 2.6, minRound: 10, weight: 0, label: 'Schlackenriese' },
};

/** Höchstens dieser Anteil der Lebenden darf Sonder-Zombie sein. */
export const MAX_SPECIAL_SHARE = 0.3;
const SPECIALS: ZombieKind[] = ['kriecher', 'kreischer', 'brocken', 'lava', 'gepanzert'];

/** Art für einen neuen Zombie in einer normalen Runde (nie Hund oder Boss). */
export function pickKind(round: number, rng: () => number, specialsAlive: number, alive: number): ZombieKind {
  if (alive > 0 && specialsAlive >= Math.ceil(alive * MAX_SPECIAL_SHARE)) return 'normal';
  let r = rng();
  for (const k of SPECIALS) {
    const s = ZOMBIE_STATS[k];
    if (round < s.minRound) continue;
    if (r < s.weight) return k;
    r -= s.weight;
  }
  return 'normal';
}
