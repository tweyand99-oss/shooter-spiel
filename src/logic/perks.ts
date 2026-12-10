/**
 * Paket 4: Perks („Serum-Automaten“), Design 08.12.2026, Timos Antworten 10.12.:
 * verteilt wie bei CoD, Aufpreis zählt nur die Perks, die man gerade hat, Doppelschlag Schaden ×1,5.
 * Keine Obergrenze; jeder weitere Perk kostet 1.000 mehr [BO7]. Beim Zubodengehen alle weg [T].
 */

export const PERK_IDS = ['stahlhaut', 'flinkhand', 'doppelschlag', 'wiederkehr', 'ausdauer', 'packesel', 'kopfjaeger', 'elementarschuss', 'faustschlag'] as const;
export type PerkId = (typeof PERK_IDS)[number];

export interface PerkInfo {
  name: string;
  /** Grundpreis (Wiederkehr: allein / Koop). */
  price: number;
  priceCoop?: number;
  /** Kurzbeschreibung für den Kaufhinweis. */
  text: string;
  color: string;
  /** Buchstabe im HUD-Symbol. */
  icon: string;
}

/** Namen [C], Vorbilder nur als Mechanik (keine Namen aus CoD im Spiel). */
export const PERKS: Record<PerkId, PerkInfo> = {
  stahlhaut: { name: 'Stahlhaut', price: 2500, text: 'Leben 250', color: '#d8302a', icon: 'S' },
  flinkhand: { name: 'Flinkhand', price: 3000, text: 'Nachladen doppelt so schnell', color: '#3ad06a', icon: 'F' },
  doppelschlag: { name: 'Doppelschlag', price: 2000, text: 'Feuerrate +33 %, Schaden ×1,5', color: '#e8b830', icon: 'D' },
  wiederkehr: { name: 'Wiederkehr', price: 500, priceCoop: 1500, text: 'allein: selbst aufstehen · Koop: schneller wiederbeleben', color: '#4aa8ff', icon: 'W' },
  ausdauer: { name: 'Ausdauer', price: 2000, text: 'Tempo +7 %, doppelt so lange sprinten', color: '#ffe06a', icon: 'A' },
  packesel: { name: 'Packesel', price: 4000, text: 'dritte Waffe', color: '#5a9a3a', icon: 'P' },
  kopfjaeger: { name: 'Kopfjäger', price: 2000, text: 'Kopfschaden +25 %, Zielhilfe zum Kopf', color: '#a8a8b8', icon: 'K' },
  elementarschuss: { name: 'Elementarschuss', price: 3000, text: 'Treffer lösen zufällig Munitionsarten aus', color: '#c070ff', icon: 'E' },
  faustschlag: { name: 'Faustschlag', price: 2000, text: 'Nahkampf ×3, schleudert Zombies weg', color: '#ff7a3a', icon: 'N' },
};

/** Wirkungen [C, Design 4; T 10.12.: Doppelschlag ×1,5]. */
export const PERK_EFFECT = {
  maxHealth: 250,
  reloadFactor: 0.5,
  doubleRpm: 1.33,
  doubleDamage: 1.5,
  speed: 1.07,
  headBonus: 1.25,
  elementalChance: 0.05,
  meleeFactor: 3,
  /** Wegschleudern in m. */
  shove: 2.5,
  /** Wiederbeleben mit Wiederkehr (Koop). */
  reviveSec: 0.75, // Perk halbiert [T 09.12.]
  /** Allein: so oft kann man Wiederkehr kaufen, dann ist der Automat weg [CoD]. */
  soloRevives: 3,
} as const;

/** Preis eines Perks: Grundpreis + 1.000 je Perk, den man gerade hat [BO7; T: nur aktuelle Perks]. */
export function perkPrice(id: PerkId, owned: number, solo: boolean): number {
  const p = PERKS[id];
  const base = !solo && p.priceCoop !== undefined ? p.priceCoop : p.price;
  return base + 1000 * owned;
}

/** Werte, die sich aus den Perks ergeben (für Spieler und Waffen). */
export interface PerkBuffs {
  maxHealth: number;
  reload: number;
  rpm: number;
  damage: number;
  speed: number;
  maxCarried: number;
}

export function perkBuffs(perks: ReadonlySet<PerkId>): PerkBuffs {
  return {
    maxHealth: perks.has('stahlhaut') ? PERK_EFFECT.maxHealth : 100,
    reload: perks.has('flinkhand') ? PERK_EFFECT.reloadFactor : 1,
    rpm: perks.has('doppelschlag') ? PERK_EFFECT.doubleRpm : 1,
    damage: perks.has('doppelschlag') ? PERK_EFFECT.doubleDamage : 1,
    speed: perks.has('ausdauer') ? PERK_EFFECT.speed : 1,
    maxCarried: perks.has('packesel') ? 3 : 2,
  };
}

export type PerkAction =
  | { action: 'kaufen'; cost: number }
  | { action: 'nichts'; reason: 'hast' | 'weg' };

/**
 * Was passiert am Automaten? Allein darf Wiederkehr dreimal gekauft werden (jedes Mal ein Selbst-Aufstehen),
 * danach ist der Automat weg; andere Perks nur, wenn man sie nicht schon hat.
 */
export function perkAction(id: PerkId, perks: ReadonlySet<PerkId>, solo: boolean, soloRevivesBought: number): PerkAction {
  if (id === 'wiederkehr' && solo && soloRevivesBought >= PERK_EFFECT.soloRevives) return { action: 'nichts', reason: 'weg' };
  if (perks.has(id)) return { action: 'nichts', reason: 'hast' };
  return { action: 'kaufen', cost: perkPrice(id, perks.size, solo) };
}

/** Perks als Bitfeld fürs Netz. */
export function packPerks(perks: ReadonlySet<PerkId>): number {
  let m = 0;
  PERK_IDS.forEach((p, i) => { if (perks.has(p)) m |= 1 << i; });
  return m;
}
export function unpackPerks(m: number): Set<PerkId> {
  return new Set(PERK_IDS.filter((_, i) => m & (1 << i)));
}
