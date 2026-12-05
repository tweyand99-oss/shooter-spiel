import type { Vec3 } from './vec3';

export type HazardKind = 'saeure' | 'brand';

/** Werte [C]: Säure vom Fetten Brocken, Brandspur vom Lava-Zombie. */
export const HAZARDS: Record<HazardKind, { radius: number; dps: number; ttl: number }> = {
  saeure: { radius: 2, dps: 15, ttl: 6 },
  brand: { radius: 0.8, dps: 10, ttl: 4 },
};
export const MAX_HAZARDS = 40;

export interface Hazard {
  id: number;
  kind: HazardKind;
  pos: Vec3;
  radius: number;
  dps: number;
  left: number;
}

/** Gefahrenflächen auf dem Boden – schaden nur Spielern. */
export class HazardField {
  list: Hazard[] = [];
  private nextId = 1;

  add(kind: HazardKind, pos: Vec3, ttl = HAZARDS[kind].ttl): Hazard {
    const h: Hazard = { id: this.nextId++, kind, pos: { x: pos.x, y: pos.y, z: pos.z }, radius: HAZARDS[kind].radius, dps: HAZARDS[kind].dps, left: ttl };
    this.list.push(h);
    if (this.list.length > MAX_HAZARDS) this.list.shift();
    return h;
  }

  update(dt: number): void {
    for (const h of this.list) h.left -= dt;
    if (this.list.some((h) => h.left <= 0)) this.list = this.list.filter((h) => h.left > 0);
  }

  /** Schaden pro Sekunde an dieser Stelle (Summe aller Flächen). */
  damageAt(pos: Vec3): number {
    let d = 0;
    for (const h of this.list) if (Math.hypot(pos.x - h.pos.x, pos.z - h.pos.z) < h.radius) d += h.dps;
    return d;
  }
}
