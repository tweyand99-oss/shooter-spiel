import { type Vec3, normalize, dot } from './vec3';

export const ACTIONS = [
  'vor', 'zurueck', 'links', 'rechts', 'springen', 'ducken', 'sprinten',
  'schiessen', 'zielen', 'nachladen', 'benutzen', 'waffeWechseln', 'nahkampf', 'pause', 'ansicht', 'teilen',
] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Standard-Belegung. Tastatur: KeyboardEvent.code bzw. 'Mouse0'…'Mouse2'.
 * Controller: Knopf-Index der Standard-Belegung der Gamepad-API
 * (0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back/Select, 9 Start, 10 L3, 11 R3).
 * Bewegung/Blick am Controller laufen über die Sticks; die Knöpfe 12–15
 * (Steuerkreuz) sind für vor/zurück/links/rechts als Ersatz belegt.
 */
export const DEFAULT_BINDINGS: { keyboard: Record<Action, string>; gamepad: Record<Action, number> } = {
  keyboard: {
    vor: 'KeyW', zurueck: 'KeyS', links: 'KeyA', rechts: 'KeyD',
    springen: 'Space', ducken: 'KeyC', sprinten: 'ShiftLeft',
    schiessen: 'Mouse0', zielen: 'Mouse2', nachladen: 'KeyR', benutzen: 'KeyE',
    waffeWechseln: 'KeyQ', nahkampf: 'KeyV', pause: 'Escape', ansicht: 'KeyT', teilen: 'KeyG',
  },
  gamepad: {
    vor: 12, zurueck: 13, links: 14, rechts: 15,
    springen: 0, ducken: 1, sprinten: 10,
    schiessen: 7, zielen: 6, nachladen: 2, benutzen: 4,
    waffeWechseln: 3, nahkampf: 11, pause: 9, ansicht: 8, teilen: 5,
  },
};

/** Radiale Totzone: unterhalb dz → 0, darüber stufenlos auf 0…1 skaliert. */
export function applyDeadzone(x: number, y: number, dz = 0.15): [number, number] {
  const m = Math.hypot(x, y);
  if (m <= dz) return [0, 0];
  const scaled = Math.min(1, (m - dz) / (1 - dz));
  return [(x / m) * scaled, (y / m) * scaled];
}

/**
 * Zielhilfe (nur Controller): zieht die Blickrichtung ein Stück zum nächsten
 * Ziel, wenn es höchstens maxAngleDeg neben der Blickrichtung liegt.
 * targets sind Richtungen vom Auge zum Ziel (müssen nicht normiert sein).
 */
export function aimAssistPull(aimDir: Vec3, targets: Vec3[], maxAngleDeg = 6, strength = 0.35): Vec3 {
  const aim = normalize(aimDir);
  const maxRad = (maxAngleDeg * Math.PI) / 180;
  let best: Vec3 | null = null;
  let bestAngle = Infinity;
  for (const t of targets) {
    const d = normalize(t);
    const a = Math.acos(Math.max(-1, Math.min(1, dot(aim, d))));
    if (a <= maxRad && a < bestAngle) { best = d; bestAngle = a; }
  }
  if (!best || bestAngle < 1e-6) return aim;
  // näher am Ziel → etwas schwächerer Zug, damit es nicht „einrastet“
  const k = strength * (0.5 + 0.5 * (bestAngle / maxRad));
  return normalize({
    x: aim.x + (best.x - aim.x) * k,
    y: aim.y + (best.y - aim.y) * k,
    z: aim.z + (best.z - aim.z) * k,
  });
}

/** Was eine Spielfigur pro Frame an Eingabe braucht (lokal: InputManager, im Koop: Gast-Eingaben). */
export interface PlayerInput {
  isDown(a: Action): boolean;
  pressed(a: Action): boolean;
  look(): [number, number];
  move(): [number, number];
  readonly device: 'maus' | 'controller';
}
