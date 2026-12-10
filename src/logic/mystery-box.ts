import { WEAPONS, WEAPON_IDS, isWonder, type WeaponId } from './weapons';

export const BOX_COST = 950;
export const MOVE_CHANCE = 0.12;
export const MIN_ROLLS_BEFORE_MOVE = 4;
export const BOX_SPIN_SEC = 3;
/** Gezogene Waffe bleibt so lange liegen [T 08.12.: „etwas länger“]. */
export const BOX_TAKE_SEC = 20;
/** Höchstens so viele Waffen trägt ein Spieler. */
export const MAX_CARRIED = 2;

/**
 * Anteil der Wunderwaffen an allen Zügen [T 10.12.: „wie CoD, alle gleich“]. Alle übrigen
 * Kisten-Waffen sind gleich wahrscheinlich (vorher: erst Stufe ziehen – dadurch kamen die
 * wenigen Stufe-1-Waffen viel zu oft).
 */
export const WONDER_CHANCE = 0.04;
/** Kisten-Waffen: alle außer den Stations-Waffen (Design 2.4: „nicht in der Kiste“). */
export const BOX_WEAPONS = WEAPON_IDS.filter((w) => !WEAPONS[w].station) as WeaponId[];

/** Waffenkiste: zufällige Waffe nach Stufen-Gewichtung, zieht gelegentlich um. */
export class MysteryBox {
  readonly cost = BOX_COST;
  spotIndex: number;
  private rollsHere = 0;

  constructor(private readonly spotCount: number, startIndex = 0) {
    this.spotIndex = startIndex;
  }

  /** isOpen(i): darf die Kiste zu Platz i umziehen (Zone gekauft)? */
  roll(rng: () => number, current: WeaponId[], isOpen: (i: number) => boolean = () => true): WeaponId | 'umzug' {
    const next = this.nextOpenSpot(isOpen);
    if (this.rollsHere >= MIN_ROLLS_BEFORE_MOVE && next !== null && rng() < MOVE_CHANCE) {
      this.spotIndex = next;
      this.rollsHere = 0;
      return 'umzug';
    }
    this.rollsHere++;

    // höchstens eine Wunderwaffe im Gepäck
    const hasWonder = current.some(isWonder);
    const allowed = BOX_WEAPONS.filter((w) => !(hasWonder && isWonder(w)));
    const avail = allowed.filter((w) => !current.includes(w));
    const pool = avail.length > 0 ? avail : allowed;
    // gleichverteilt; Wunderwaffen zusammen nur WONDER_CHANCE (falls beide Gruppen da sind)
    const wonders = pool.filter(isWonder);
    const normal = pool.filter((w) => !isWonder(w));
    const group = wonders.length === 0 ? normal : normal.length === 0 ? wonders : rng() < WONDER_CHANCE ? wonders : normal;
    return group[Math.min(group.length - 1, Math.floor(rng() * group.length))];
  }

  private nextOpenSpot(isOpen: (i: number) => boolean): number | null {
    for (let k = 1; k < this.spotCount; k++) {
      const i = (this.spotIndex + k) % this.spotCount;
      if (isOpen(i)) return i;
    }
    return null;
  }
}

/**
 * Neue Waffe aufnehmen: unter `max` Waffen (2, mit Packesel 3) wird ergänzt, sonst ersetzt sie die gehaltene.
 * Liefert die neue Liste und den Index der nun gehaltenen Waffe.
 */
export function takeWeapon(carried: WeaponId[], held: number, w: WeaponId, max: number = MAX_CARRIED): { carried: WeaponId[]; held: number } {
  if (carried.length < max) return { carried: [...carried, w], held: carried.length };
  const next = [...carried];
  next[held] = w;
  return { carried: next, held };
}
