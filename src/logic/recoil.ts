import type { WeaponClass } from './weapons';

/**
 * Rückstoß im CoD-Stil [T 09.12.: „Waffenphysik von CoD“]: jeder Schuss hebt den Blick, seitlich
 * etwas zufällig; beim Zielen schwächer. Ein Teil (`recover`) zieht sich danach von selbst zurück,
 * den Rest gleicht man wie bei CoD mit der Maus aus. Werte in Grad je Schuss [C, eigene Abstimmung].
 */
export const RECOIL: Record<WeaponClass, number> = {
  pistole: 0.9, mp: 0.45, gewehr: 0.7, lmg: 0.6, schrot: 2.4, scharf: 3, spezial: 1.4, wunder: 0.5,
};
export const RECOIL_AIM = 0.6;
export const RECOIL_SIDE = 0.4;
export const RECOIL_RECOVER = 0.7;
/** Rückstellung: Anteil der noch offenen Auslenkung je Sekunde. */
export const RECOIL_RETURN_RATE = 10;

/** Ein Schuss: liefert [hoch, seitlich] in Radiant. */
export function recoilKick(cls: WeaponClass, aiming: boolean, rng: () => number): [number, number] {
  const k = RECOIL[cls] * (aiming ? RECOIL_AIM : 1) * (Math.PI / 180);
  return [k, (rng() * 2 - 1) * RECOIL_SIDE * k];
}

/** Merkt sich den Teil der Auslenkung, der von selbst zurückgeht. */
export class RecoilState {
  pending = 0;

  add(up: number): void {
    this.pending += up * RECOIL_RECOVER;
  }

  /** Rückstellung in diesem Bild (Radiant, abwärts). */
  tick(dt: number): number {
    if (this.pending <= 1e-6) { this.pending = 0; return 0; }
    const r = Math.min(this.pending, this.pending * RECOIL_RETURN_RATE * dt + 0.002 * dt);
    this.pending -= r;
    return r;
  }
}
