export const POINTS = { start: 500, treffer: 10, kill: 60, kopfschussKill: 100, nahkampfKill: 130, brett: 10 } as const;

export type EarnKind = 'treffer' | 'kill' | 'kopfschussKill' | 'nahkampfKill' | 'brett';

export class Wallet {
  points: number = POINTS.start;

  earn(kind: EarnKind): void {
    this.points += POINTS[kind];
  }

  trySpend(n: number): boolean {
    if (n > this.points) return false;
    this.points -= n;
    return true;
  }
}
