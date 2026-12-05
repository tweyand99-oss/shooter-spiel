export type ZombieSpeed = 'gehen' | 'laufen' | 'rennen';
export type RoundPhase = 'pause' | 'spawn' | 'laeuft';

export const ROUND_PAUSE_SEC = 10;
/** Kurze Pause vor Runde 1, damit man sich orientieren kann. */
export const FIRST_ROUND_DELAY_SEC = 5;

export function zombieCount(round: number, players: 1 | 2): number {
  return Math.round((6 + 2.5 * (round - 1)) * (players === 2 ? 1.5 : 1));
}

export function zombieHealth(round: number): number {
  if (round <= 9) return 150 + 100 * (round - 1);
  return Math.round(950 * Math.pow(1.1, round - 9));
}

export function zombieSpeed(round: number): ZombieSpeed {
  if (round <= 3) return 'gehen';
  if (round <= 7) return 'laufen';
  return 'rennen';
}

/** Gleichzeitig lebende Zombies (Leistungsgrenze). */
export function maxAlive(_players: 1 | 2): number {
  return 24;
}

/** Abstand zwischen zwei Spawns, wird mit den Runden kürzer. */
export function spawnInterval(round: number): number {
  return Math.max(0.5, 2.0 - 0.1 * (round - 1));
}

/**
 * Steuert Runden: update() liefert 'spawn', wenn genau jetzt ein Zombie
 * erscheinen soll (alive ist dann schon erhöht), sonst 'pause' oder 'laeuft'.
 * remaining = Zombies, die in dieser Runde noch getötet werden müssen.
 */
export class RoundManager {
  round = 1;
  remaining: number;
  alive = 0;
  private players: 1 | 2;
  private pauseLeft = FIRST_ROUND_DELAY_SEC;
  private spawnTimer = 0;
  private betweenRounds = false;
  private roundStartCbs: ((round: number) => void)[] = [];

  constructor(players: 1 | 2) {
    this.players = players;
    this.remaining = zombieCount(1, players);
  }

  get playerCount(): 1 | 2 { return this.players; }
  get pauseSecondsLeft(): number { return Math.max(0, this.pauseLeft); }

  onRoundStart(cb: (round: number) => void) { this.roundStartCbs.push(cb); }

  /** Direkt in Runde r starten (ohne Pause) – für Tests und Speicherstände. */
  startAt(r: number) {
    this.round = r;
    this.remaining = zombieCount(r, this.players);
    this.alive = 0;
    this.pauseLeft = 0;
    this.spawnTimer = 0;
    this.betweenRounds = false;
  }

  update(dt: number): RoundPhase {
    if (this.pauseLeft > 0) {
      this.pauseLeft -= dt;
      if (this.pauseLeft > 1e-9) return 'pause';
      this.pauseLeft = 0;
      if (this.betweenRounds) {
        // Rundenzahl springt erst mit dem Start der neuen Runde um
        this.betweenRounds = false;
        this.round++;
        this.remaining = zombieCount(this.round, this.players);
        this.alive = 0;
        this.spawnTimer = 0;
      }
      this.roundStartCbs.forEach((cb) => cb(this.round));
    }
    if (this.remaining <= 0) {
      this.betweenRounds = true;
      this.pauseLeft = ROUND_PAUSE_SEC - dt;
      return 'pause';
    }
    this.spawnTimer -= dt;
    const toSpawn = this.remaining - this.alive;
    if (toSpawn > 0 && this.alive < maxAlive(this.players) && this.spawnTimer <= 0) {
      this.alive++;
      this.spawnTimer = spawnInterval(this.round);
      return 'spawn';
    }
    return 'laeuft';
  }

  onZombieKilled(): void {
    if (this.alive > 0) this.alive--;
    if (this.remaining > 0) this.remaining--;
  }

  /** Spielerzahl ändert sich mitten in der Runde (z. B. Gast verlässt das Spiel). */
  setPlayers(n: 1 | 2): void {
    if (n === this.players) return;
    const factor = zombieCount(this.round, n) / zombieCount(this.round, this.players);
    this.players = n;
    this.remaining = Math.max(this.alive, Math.round(this.remaining * factor));
  }
}
