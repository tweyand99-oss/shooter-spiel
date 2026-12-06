import type { Vec3 } from './vec3';

/** Schulterkamera: Abstände in Metern. */
export const SHOULDER = { back: 2.2, right: 0.55, up: 0.25, min: 0.3, crouchBack: 1.7 } as const;

/**
 * Versatz vom Auge zur gewünschten Kameraposition: entgegen der Blickrichtung (inkl. Neigung),
 * nach rechts (senkrecht zur Blickrichtung, waagerecht) und etwas nach oben.
 * Blickrichtung wie im Spiel: yaw 0 = −Z.
 */
export function shoulderOffset(yaw: number, pitch: number, crouched: boolean, back = crouched ? SHOULDER.crouchBack : SHOULDER.back): Vec3 {
  const cp = Math.cos(pitch);
  return {
    x: Math.sin(yaw) * cp * back + Math.cos(yaw) * SHOULDER.right,
    y: -Math.sin(pitch) * back + SHOULDER.up,
    z: Math.cos(yaw) * cp * back - Math.sin(yaw) * SHOULDER.right,
  };
}

/**
 * Kameraabstand an Wänden kürzen: 0,2 m vor dem ersten Treffer, möglichst nicht unter SHOULDER.min –
 * ist die Wand näher, geht die Kamera notfalls bis 5 cm ans Auge heran (nie in die Wand).
 */
export function clampCameraDistance(wanted: number, hitDist: number | null): number {
  if (hitDist === null) return wanted;
  const free = hitDist - 0.2;
  if (free < SHOULDER.min) return Math.max(0.05, Math.min(free, hitDist * 0.5));
  return Math.min(wanted, free);
}
