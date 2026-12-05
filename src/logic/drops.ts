import type { Vec3 } from './vec3';
import type { RoundType } from './special-rounds';

export type DropKind = 'munition' | 'doppelt' | 'feuerregen' | 'bretter';
export const DROP_KINDS: DropKind[] = ['munition', 'doppelt', 'feuerregen', 'bretter'];
export const DROP_NAMES: Record<DropKind, string> = {
  munition: 'Volle Munition',
  doppelt: 'Doppelte Punkte',
  feuerregen: 'Feuerregen',
  bretter: 'Bretter-Blitz',
};

/** Werte [C], beim Spieltest justierbar. */
export const DROP_CONFIG = {
  chance: 0.03,
  maxPerRound: 4,
  lifeSec: 25,
  blinkSec: 5,
  pickupRadius: 1.2,
  doubleSec: 30,
  feuerregenPoints: 400,
  bretterPoints: 200,
  bossDamageShare: 0.25,
} as const;

export interface Drop {
  id: number;
  kind: DropKind;
  pos: Vec3;
  left: number;
}

/** Drops: Wurf beim Kill, Ablauf, Aufnahme, „Doppelte Punkte“-Zeit. */
export class DropManager {
  drops: Drop[] = [];
  doubleLeft = 0;
  private droppedThisRound = 0;
  private nextId = 1;

  get doubleActive(): boolean { return this.doubleLeft > 0; }

  /** Würfelt beim Kill, ob und welcher Drop fällt. */
  roll(rng: () => number, roundType: RoundType): DropKind | null {
    if (roundType === 'munitionsmangel' || this.droppedThisRound >= DROP_CONFIG.maxPerRound) return null;
    if (rng() >= DROP_CONFIG.chance) return null;
    this.droppedThisRound++;
    return DROP_KINDS[Math.min(DROP_KINDS.length - 1, Math.floor(rng() * DROP_KINDS.length))];
  }

  newRound(): void { this.droppedThisRound = 0; }

  spawn(kind: DropKind, pos: Vec3, id?: number): Drop {
    const d: Drop = { id: id ?? this.nextId++, kind, pos: { x: pos.x, y: pos.y, z: pos.z }, left: DROP_CONFIG.lifeSec };
    if (id !== undefined) this.nextId = Math.max(this.nextId, id + 1);
    this.drops.push(d);
    return d;
  }

  remove(id: number): Drop | null {
    const i = this.drops.findIndex((d) => d.id === id);
    return i >= 0 ? this.drops.splice(i, 1)[0] : null;
  }

  /** Zeit läuft; liefert abgelaufene Drops (bereits entfernt). */
  update(dt: number): Drop[] {
    if (this.doubleLeft > 0) this.doubleLeft = Math.max(0, this.doubleLeft - dt);
    const gone: Drop[] = [];
    for (const d of this.drops) {
      d.left -= dt;
      if (d.left <= 0) gone.push(d);
    }
    if (gone.length) this.drops = this.drops.filter((d) => d.left > 0);
    return gone;
  }

  /** Nächster Drop im Aufnahme-Radius (wird entfernt). */
  tryPickup(pos: Vec3): Drop | null {
    for (const d of this.drops) {
      if (Math.hypot(pos.x - d.pos.x, pos.z - d.pos.z) <= DROP_CONFIG.pickupRadius) return this.remove(d.id);
    }
    return null;
  }

  activateDouble(): void { this.doubleLeft = DROP_CONFIG.doubleSec; }
}
