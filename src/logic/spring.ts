import type { Vec3 } from './vec3';

/**
 * Gedämpfte Feder für Brust/Po: Versatz gegenüber dem Ankerknochen.
 * Beschleunigt der Anker (Körper), bleibt die Masse zurück (Trägheit) und schwingt nach.
 * dt wird auf 1/30 s begrenzt (Ruckler, Tab im Hintergrund), die Auslenkung auf maxOffset Meter.
 */
export class Spring3 {
  private o = { x: 0, y: 0, z: 0 };
  private v = { x: 0, y: 0, z: 0 };
  constructor(private readonly stiffness = 180, private readonly damping = 12, private readonly maxOffset = 0.04) {}

  update(dt: number, anchorAccel: Vec3): Vec3 {
    const h = Math.min(Math.max(dt, 0), 1 / 30);
    const { o, v } = this;
    for (const k of ['x', 'y', 'z'] as const) {
      const a = -this.stiffness * o[k] - this.damping * v[k] - anchorAccel[k];
      v[k] += a * h;
      o[k] += v[k] * h;
    }
    const l = Math.hypot(o.x, o.y, o.z);
    if (l > this.maxOffset) {
      const f = this.maxOffset / l;
      o.x *= f; o.y *= f; o.z *= f;
      // Anteil der Geschwindigkeit nach außen wegnehmen
      const out = (v.x * o.x + v.y * o.y + v.z * o.z) / (this.maxOffset * this.maxOffset);
      if (out > 0) { v.x -= out * o.x; v.y -= out * o.y; v.z -= out * o.z; }
    }
    return { x: o.x, y: o.y, z: o.z };
  }
}
