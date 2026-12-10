import type { WeaponClass, WeaponStats } from './weapons';

/**
 * Handhabung je Waffenklasse nach Black Ops 6 [T 10.12.: „alles nach CoD-Vorlage“, Vorlage BO6].
 * Nur belegte Werte; wo keine Quelle gefunden wurde, bleibt das bisherige Verhalten
 * (Zielen sofort, kein Sprint-zu-Schuss-Abstand, Tempo wie die Grundwerte).
 * Quellen (Stand 10.12.2026): C9 210 ms / 130 ms, 5,0 / 6,6 m/s; XM4 260 ms, Sturmgewehre 4,9 / 6,5 m/s;
 * Krig C Sprint-zu-Schuss 180 ms; 9mm PM 210→110 ms Zielen; PU-21 4,5 m/s, 310 ms, LMG-Sprint ca. 6,0 m/s.
 */
export interface Handling {
  /** Zeit bis ganz angelegt (ms); 0 = sofort. */
  adsMs: number;
  /** Nach dem Sprint so lange nicht schießen (ms). */
  sprintToFireMs: number;
  /** Gehen und Sprinten relativ zu den Grundwerten (MP = 1). */
  walk: number;
  sprint: number;
}

const NONE: Handling = { adsMs: 0, sprintToFireMs: 0, walk: 1, sprint: 1 };

export const HANDLING: Record<WeaponClass, Handling> = {
  pistole: { ...NONE, adsMs: 110 },
  mp: { adsMs: 210, sprintToFireMs: 130, walk: 1, sprint: 1 },
  gewehr: { adsMs: 260, sprintToFireMs: 180, walk: 4.9 / 5.0, sprint: 6.5 / 6.6 },
  lmg: { adsMs: 310, sprintToFireMs: 0, walk: 4.5 / 5.0, sprint: 6.0 / 6.6 },
  // geschätzt [T 10.12.: nach Realität ableiten]: Schrot wie MP, Scharfschütze schwer und langsam anzulegen
  schrot: { adsMs: 220, sprintToFireMs: 150, walk: 1, sprint: 1 },
  scharf: { adsMs: 420, sprintToFireMs: 250, walk: 0.92, sprint: 0.94 },
  spezial: NONE,
  wunder: NONE,
};

/** Grundtempo (m/s), auf das sich `walk`/`sprint` der Klassen beziehen. */
export const BASE_WALK = 5.0;
export const BASE_SPRINT = 6.6;

/** Wirksame Handhabung einer Waffe: eigene BO7-Werte, sonst die der Klasse (Tempo als Faktor). */
export function handlingOf(st: Pick<WeaponStats, 'class' | 'handling'>): Handling {
  const h = st.handling;
  if (!h) return HANDLING[st.class];
  return { adsMs: h.adsMs, sprintToFireMs: h.sprintToFireMs, walk: h.walk / BASE_WALK, sprint: h.sprint / BASE_SPRINT };
}

/** Anlegen: Fortschritt 0…1 ein Bild weiter. */
export function stepAim(t: number, aiming: boolean, adsMs: number, dt: number): number {
  if (adsMs <= 0) return aiming ? 1 : 0;
  const d = (dt * 1000) / adsMs;
  return aiming ? Math.min(1, t + d) : Math.max(0, t - d);
}

/** Darf nach dem Sprint schon geschossen werden? `sinceSprint` in s. */
export function sprintReady(cls: WeaponClass | Handling, sinceSprint: number): boolean {
  const ms = typeof cls === 'string' ? HANDLING[cls].sprintToFireMs : cls.sprintToFireMs;
  return sinceSprint * 1000 >= ms;
}
