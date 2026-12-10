/**
 * Ausdauer zum Sprinten im CoD-Stil [T 09.12.: „stamina wäre gut“]: etwa 4 s Sprint, danach
 * nach kurzer Pause in etwa 2 s wieder voll. Leer gelaufen: erst ab 30 % wieder sprinten.
 * Perk „Ausdauer“ verdoppelt die Sprintdauer.
 */
export const STAMINA = {
  sprintSec: 4,
  refillSec: 2,
  /** Pause nach dem Sprint, bevor das Auffüllen beginnt. */
  regenDelay: 0.5,
  /** Nach dem Leerlaufen erst ab diesem Füllstand wieder sprinten. */
  minAfterEmpty: 0.3,
  perkFactor: 2,
} as const;

export class Stamina {
  /** Füllstand 0…1. */
  value = 1;
  private exhausted = false;
  private delay = 0;

  /** Darf gerade gesprintet werden? */
  get canSprint(): boolean {
    return !this.exhausted && this.value > 0;
  }

  /** Ein Bild weiter; `sprinting`: wurde in diesem Bild gesprintet; `factor`: Perk verlängert. */
  tick(dt: number, sprinting: boolean, factor = 1): void {
    if (sprinting) {
      this.value = Math.max(0, this.value - dt / (STAMINA.sprintSec * factor));
      this.delay = STAMINA.regenDelay;
      if (this.value === 0) this.exhausted = true;
      return;
    }
    if (this.delay > 0) { this.delay -= dt; return; }
    this.value = Math.min(1, this.value + dt / STAMINA.refillSec);
    if (this.exhausted && this.value >= STAMINA.minAfterEmpty) this.exhausted = false;
  }

  reset(): void {
    this.value = 1;
    this.exhausted = false;
    this.delay = 0;
  }
}
