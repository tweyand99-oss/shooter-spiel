import type { HitZone } from './weapons';

/** Rüstung des Gepanzerten: Helm schützt den Kopf, Weste Brust und Bauch. */
export interface Armor {
  helm: number;
  weste: number;
}

/** Werte [C]: Helm 150 + 40·r, Weste 200 + 60·r. */
export function newArmor(round: number): Armor {
  return { helm: 150 + 40 * round, weste: 200 + 60 * round };
}

/**
 * Treffer auf einen Gepanzerten. Solange das getroffene Teil hält, geht nichts aufs Leben;
 * beim Brechen geht der Überschuss aufs Leben. Glieder sind nie geschützt.
 */
export function applyArmorHit(a: Armor, zone: HitZone, dmg: number): { hpDamage: number; broke: 'helm' | 'weste' | null } {
  const part = zone === 'kopf' ? 'helm' : zone === 'brust' || zone === 'bauch' || zone === 'koerper' ? 'weste' : null;
  if (!part || a[part] <= 0) return { hpDamage: dmg, broke: null };
  if (dmg < a[part]) {
    a[part] -= dmg;
    return { hpDamage: 0, broke: null };
  }
  const over = dmg - a[part];
  a[part] = 0;
  return { hpDamage: over, broke: part };
}
