import { POINTS } from './economy';

export const BOARD_COUNT = 6;
export const REPAIR_SEC = 0.6;
export const BOARD_POINTS_PER_ROUND = 50;

/** Ein vernageltes Fenster: Zombies reißen Bretter ab, Spieler nageln sie wieder an. */
export class Barricade {
  readonly id: string;
  boards = BOARD_COUNT;
  private lastRepair = -Infinity;

  constructor(id: string) {
    this.id = id;
  }

  get isOpen(): boolean {
    return this.boards <= 0;
  }

  /** true, wenn ein Brett abgerissen wurde. */
  tearOff(): boolean {
    if (this.boards <= 0) return false;
    this.boards--;
    return true;
  }

  /** true, wenn ein Brett angenagelt wurde (höchstens eins alle 0,6 s). */
  repair(nowSec: number): boolean {
    if (this.boards >= BOARD_COUNT) return false;
    if (nowSec - this.lastRepair < REPAIR_SEC - 1e-9) return false;
    this.boards++;
    this.lastRepair = nowSec;
    return true;
  }
}

/** Begrenzt die Brett-Punkte auf 50 pro Runde und Spieler. */
export class BoardRewardLimiter {
  private earned = new Map<number, number>();

  /** true → Spieler bekommt für dieses Brett Punkte. */
  tryReward(playerIndex: number): boolean {
    const got = this.earned.get(playerIndex) ?? 0;
    if (got + POINTS.brett > BOARD_POINTS_PER_ROUND) return false;
    this.earned.set(playerIndex, got + POINTS.brett);
    return true;
  }

  newRound(): void {
    this.earned.clear();
  }
}
