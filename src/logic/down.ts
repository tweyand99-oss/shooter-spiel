/**
 * Paket 3 „Koop und Tod“ (Design 08.12.2026, Timos Antworten 10.12.):
 * am Boden liegen, wiederbeleben, ausbluten, Selbst-Aufstehen allein, Geld-Anfrage im Koop.
 * Reine Logik ohne Three.js.
 */

export const DOWN = {
  /** So lange bis zum Ausbluten [T „wie bei CoD“]. */
  bleedSec: 45,
  /** Wiederbeleben: E halten (mit Perk Wiederkehr 1,5 s, Paket 4). */
  reviveSec: 1.5, // [T 09.12.: schneller]
  reviveRange: 1.5,
  /** Kriechen: Anteil des Gehtempos. */
  crawlFactor: 0.3,
  /** Punkteverlust beim Zubodengehen [T 10.12.: 5 %]. */
  pointsLoss: 0.05,
  /** Allein: kostenloses Selbst-Aufstehen einmal pro Spiel nach 5 s [T, BO6/7]. */
  selfReviveSec: 5,
  /** Leben nach dem Wiederbeleben. */
  reviveHealth: 100,
} as const;

export type LifeState = 'lebt' | 'amBoden' | 'tot';
export const LIFE_STATES: LifeState[] = ['lebt', 'amBoden', 'tot'];

/** Punkte, die beim Zubodengehen verloren gehen (abgerundet). */
export function downPenalty(points: number): number {
  return Math.floor(Math.max(0, points) * DOWN.pointsLoss);
}

/**
 * Zustand eines Spielers am Boden. `tick` zählt Ausbluten, Wiederbeleben (wenn jemand E hält)
 * und Selbst-Aufstehen herunter und meldet, was passiert ist.
 */
export class DownState {
  state: LifeState = 'lebt';
  bleedLeft = 0;
  /** Fortschritt des Wiederbelebens 0–1 (setzt zurück, sobald niemand mehr hält). */
  revive = 0;
  /** Restzeit bis zum Selbst-Aufstehen; `null` = kein Selbst-Aufstehen. */
  selfLeft: number | null = null;
  /** Noch verfügbare Selbst-Aufsteher (allein: 1 kostenlos; Perk Wiederkehr gibt mehr, Paket 4). */
  selfRevives = 0;

  /** Zu Boden gehen. `solo` = allein im Spiel (dann Selbst-Aufstehen, falls verfügbar). */
  goDown(solo: boolean): void {
    this.state = 'amBoden';
    this.bleedLeft = DOWN.bleedSec;
    this.revive = 0;
    this.selfLeft = solo && this.selfRevives > 0 ? DOWN.selfReviveSec : null;
  }

  /**
   * Ein Bild weiter. `reviving`: hält gerade jemand E in Reichweite; `reviveSec`: Dauer (Perk verkürzt).
   * Ergebnis: 'wiederbelebt', 'selbst' (allein aufgestanden), 'ausgeblutet' oder null.
   */
  tick(dt: number, reviving: boolean, reviveSec: number = DOWN.reviveSec): 'wiederbelebt' | 'selbst' | 'ausgeblutet' | null {
    if (this.state !== 'amBoden') return null;
    if (this.selfLeft !== null) {
      this.selfLeft -= dt;
      if (this.selfLeft <= 0) {
        this.selfRevives--;
        this.standUp();
        return 'selbst';
      }
      return null; // wer gleich selbst aufsteht, blutet nicht aus
    }
    if (reviving) {
      this.revive += dt / reviveSec;
      if (this.revive >= 1) { this.standUp(); return 'wiederbelebt'; }
    } else {
      this.revive = 0;
    }
    // während des Wiederbelebens läuft die Uhr nicht weiter [CoD]
    if (!reviving) this.bleedLeft -= dt;
    if (this.bleedLeft <= 0) {
      this.state = 'tot';
      this.bleedLeft = 0;
      this.revive = 0;
      return 'ausgeblutet';
    }
    return null;
  }

  /** Steht wieder (wiederbelebt, selbst aufgestanden oder neue Runde). */
  standUp(): void {
    this.state = 'lebt';
    this.revive = 0;
    this.bleedLeft = 0;
    this.selfLeft = null;
  }

  /** Anteil der Ausblutzeit, die schon um ist (0 frisch – 1 tot), für die rote Färbung. */
  get bleedFrac(): number {
    return this.state === 'amBoden' ? 1 - this.bleedLeft / DOWN.bleedSec : this.state === 'tot' ? 1 : 0;
  }
}

/**
 * Spielende: alle verbundenen Spieler liegen oder sind tot – außer jemand steht gleich selbst wieder auf.
 */
export function allDown(states: DownState[]): boolean {
  if (states.length === 0) return false;
  return states.every((d) => d.state === 'tot' || (d.state === 'amBoden' && d.selfLeft === null));
}

/** Waffen nach dem Ausbluten: nur Standardpistole (neu) und die Wunderwaffe bleiben [T]. */
export function respawnWeapons<W extends { id: string }>(carried: W[], isWonder: (id: string) => boolean, freshPistol: () => W): W[] {
  const wonder = carried.find((w) => isWonder(w.id));
  return wonder ? [freshPistol(), wonder] : [freshPistol()];
}

// --- Geld-Anfrage im Koop -----------------------------------------------------

/** Wie lange eine Anfrage gilt. */
export const REQUEST_SEC = 15;

export interface MoneyRequest { from: number; to: number; amount: number; what: string; until: number }

/**
 * Geld-Anfrage [T 10.12.]: Reichen beim Kauf die Punkte nicht, fragt der Spieler den Mitspieler.
 * Der Mitspieler bestätigt und gibt genau den Fehlbetrag.
 */
export class MoneyRequests {
  current: MoneyRequest | null = null;

  ask(from: number, to: number, amount: number, what: string, now: number): MoneyRequest | null {
    if (amount <= 0 || from === to) return null;
    this.current = { from, to, amount: Math.ceil(amount), what, until: now + REQUEST_SEC };
    return this.current;
  }

  /** Offene Anfrage an `to` (abgelaufene werden verworfen). */
  pendingFor(to: number, now: number): MoneyRequest | null {
    if (this.current && now > this.current.until) this.current = null;
    return this.current && this.current.to === to ? this.current : null;
  }

  /** `by` bestätigt: gibt die Anfrage zurück, wenn `by` genug Punkte hat (der Aufrufer bucht um). */
  accept(by: number, byPoints: number, now: number): MoneyRequest | null {
    const r = this.pendingFor(by, now);
    if (!r || byPoints < r.amount) return null;
    this.current = null;
    return r;
  }

  clear(): void { this.current = null; }
}
