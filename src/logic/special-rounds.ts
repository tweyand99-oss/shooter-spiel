/** Höchstzahl Spieler im Koop [T 10.12.: 4 wie bei CoD]. */
export const MAX_PLAYERS = 4;

/** Mehr Zombies je Spieler wie bei CoD: ×1 / 1,5 / 2 / 2,5 für 1–4 Spieler [T 10.12.]. */
export function playerFactor(players: number): number {
  return 1 + 0.5 * (Math.max(1, Math.min(MAX_PLAYERS, players)) - 1);
}

export type RoundType = 'normal' | 'hunde' | 'nebel' | 'blutmond' | 'munitionsmangel';
export const ROUND_TYPES: RoundType[] = ['normal', 'hunde', 'nebel', 'blutmond', 'munitionsmangel'];

/** Werte [C], beim Spieltest justierbar. */
export const SPECIAL_ROUNDS = {
  firstDogRound: 5,
  dogEvery: 6,
  bossEvery: 10,
  nebel: { from: 8, chance: 0.15, fogDensity: 0.06 },
  munitionsmangel: { from: 9, chance: 0.1 },
  blutmond: { from: 12, chance: 0.1, pointFactor: 2 },
  dogSpawnSec: 1,
} as const;

export function isDogRound(round: number): boolean {
  return round >= SPECIAL_ROUNDS.firstDogRound && (round - SPECIAL_ROUNDS.firstDogRound) % SPECIAL_ROUNDS.dogEvery === 0;
}

export function isBossRound(round: number): boolean {
  return round > 0 && round % SPECIAL_ROUNDS.bossEvery === 0;
}

/** Rundentyp: Hunderunden fest, Boss-Runden ohne Zufall, sonst höchstens eine Zufalls-Sonderrunde. */
export function roundType(round: number, rng: () => number): RoundType {
  if (isDogRound(round)) return 'hunde';
  if (isBossRound(round)) return 'normal';
  const r = rng();
  const s = SPECIAL_ROUNDS;
  // eine Zahl, drei Bänder – Prüfreihenfolge Blutmond, Munitionsmangel, Nebel
  let edge = 0;
  if (round >= s.blutmond.from) { edge += s.blutmond.chance; if (r < edge) return 'blutmond'; }
  if (round >= s.munitionsmangel.from) { edge += s.munitionsmangel.chance; if (r < edge) return 'munitionsmangel'; }
  if (round >= s.nebel.from) { edge += s.nebel.chance; if (r < edge) return 'nebel'; }
  return 'normal';
}

export function dogCount(round: number, players: number): number {
  const idx = Math.floor((round - SPECIAL_ROUNDS.firstDogRound) / SPECIAL_ROUNDS.dogEvery);
  return Math.round((6 + 2 * Math.max(0, idx)) * playerFactor(players));
}

/** Große Meldung zu Beginn einer Sonderrunde. */
export const SPECIAL_MESSAGES: Partial<Record<RoundType, string>> = {
  hunde: 'Hunderunde!',
  nebel: 'Nebelrunde',
  blutmond: 'Blutmond – doppelte Punkte!',
  munitionsmangel: 'Munitionsmangel – keine Drops',
};
