import { roundType, dogCount, isBossRound, playerFactor, SPECIAL_ROUNDS, type RoundType } from './special-rounds';
export { MAX_PLAYERS, playerFactor } from './special-rounds';

export type ZombieSpeed = 'gehen' | 'laufen' | 'rennen';
export type RoundPhase = 'pause' | 'spawn' | 'laeuft';

export const ROUND_PAUSE_SEC = 10;
/** Kurze Pause vor Runde 1, damit man sich orientieren kann. */
export const FIRST_ROUND_DELAY_SEC = 5;

export function zombieCount(round: number, players: number): number {
  return Math.round((6 + 2.5 * (round - 1)) * playerFactor(players));
}

export function zombieHealth(round: number): number {
  if (round <= 9) return 150 + 100 * (round - 1);
  return Math.round(950 * Math.pow(1.1, round - 9));
}

/**
 * Gangart-Anteile je Runde wie bei CoD [T 09.12.: „Zombies viel zu schnell“]: Runde 1–3 gehen alle,
 * ab Runde 4 joggen immer mehr, ab Runde 8 sprinten einige (höchstens 70 %), die übrigen joggen.
 * Liefert { laufen, rennen } als Anteile 0…1; der Rest geht.
 */
export function speedShares(round: number): { laufen: number; rennen: number } {
  if (round <= 3) return { laufen: 0, rennen: 0 };
  if (round <= 7) return { laufen: 0.25 + 0.15 * (round - 4), rennen: 0 };
  const rennen = Math.min(0.7, 0.2 + 0.05 * (round - 8));
  return { laufen: 1 - rennen, rennen };
}

/** Gangart eines neuen Zombies, gezogen nach `speedShares`. */
export function zombieSpeed(round: number, rng: () => number = Math.random): ZombieSpeed {
  const { laufen, rennen } = speedShares(round);
  const r = rng();
  if (r < rennen) return 'rennen';
  if (r < rennen + laufen) return 'laufen';
  return 'gehen';
}

/** Gleichzeitig lebende Zombies (Leistungsgrenze). */
export function maxAlive(_players: number): number {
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
  private players: number;
  private pauseLeft = FIRST_ROUND_DELAY_SEC;
  private spawnTimer = 0;
  private betweenRounds = false;
  private roundStartCbs: ((round: number) => void)[] = [];
  /** Art der laufenden Runde (Hunde, Nebel, Blutmond, Munitionsmangel oder normal). */
  type: RoundType = 'normal';
  private total: number;
  private bossFired = false;
  private hurryLeft = 0;
  private bossCbs: (() => void)[] = [];

  constructor(players: number, private readonly rng: () => number = Math.random) {
    this.players = players;
    this.type = roundType(1, rng);
    this.total = this.countFor(1);
    this.remaining = this.total;
  }

  private countFor(r: number): number {
    return this.type === 'hunde' ? dogCount(r, this.players) : zombieCount(r, this.players);
  }

  private beginRound(r: number) {
    this.round = r;
    this.type = roundType(r, this.rng);
    this.total = this.countFor(r);
    this.remaining = this.total;
    this.alive = 0;
    this.spawnTimer = 0;
    this.bossFired = false;
    this.hurryLeft = 0;
  }

  /** Feuert einmal pro Boss-Runde, sobald die Hälfte der Runde getötet ist. */
  onBossDue(cb: () => void) { this.bossCbs.push(cb); }

  /** Die nächsten n Spawns ohne Wartezeit (Kreischer). */
  hurry(n: number) { this.hurryLeft += n; }

  /** Ein zusätzlicher Gegner zählt zur Runde (Boss). */
  addExtra() { this.remaining++; this.alive++; this.total++; }

  get playerCount(): number { return this.players; }
  get pauseSecondsLeft(): number { return Math.max(0, this.pauseLeft); }

  onRoundStart(cb: (round: number) => void) { this.roundStartCbs.push(cb); }

  /** Direkt in Runde r starten (ohne Pause) – für Tests und Speicherstände. */
  startAt(r: number) {
    this.beginRound(r);
    this.pauseLeft = 0;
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
        this.beginRound(this.round + 1);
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
    const ready = this.spawnTimer <= 0 || this.hurryLeft > 0;
    if (toSpawn > 0 && this.alive < maxAlive(this.players) && ready) {
      if (this.spawnTimer > 0) this.hurryLeft--;
      this.alive++;
      this.spawnTimer = this.type === 'hunde' ? SPECIAL_ROUNDS.dogSpawnSec : spawnInterval(this.round);
      return 'spawn';
    }
    return 'laeuft';
  }

  onZombieKilled(): void {
    if (this.alive > 0) this.alive--;
    if (this.remaining > 0) this.remaining--;
    if (!this.bossFired && isBossRound(this.round) && this.remaining <= this.total / 2) {
      this.bossFired = true;
      this.bossCbs.forEach((cb) => cb());
    }
  }

  /** Spielerzahl ändert sich mitten in der Runde (z. B. Gast verlässt das Spiel). */
  setPlayers(n: number): void {
    if (n === this.players) return;
    const before = this.countFor(this.round);
    this.players = n;
    const factor = this.countFor(this.round) / before;
    this.remaining = Math.max(this.alive, Math.round(this.remaining * factor));
  }
}
