import { WEAPONS, isWonder, type WeaponId, type WeaponStats } from './weapons';
import { STATION_PRICES, AMMO_TYPES, AMMO_TYPE_NAMES, AMMO_TYPE_PRICE, RARITY_NAMES, rarityUpgradeCost, type AmmoType, type StationWeapon } from './arsenal';

/**
 * Kaufstellen (Paket 2A, Design 08.12.2026): Munitionskiste, Wandwaffen, Schlachtermesser,
 * Kaufen per „E kurz halten“. Reine Logik, die Engine bindet an.
 */

/** So lange muss die Benutzen-Taste gehalten werden, bis gekauft wird [T: 09.12.]. */
export const HOLD_BUY_SEC = 0.3;

/** Gegenstände an der Wand: Waffe oder das Schlachtermesser. */
export type WallItem = WeaponId | 'schlachtermesser';

/** Preise der Wandkäufe [C, Design 2.3]. */
export const WALL_PRICES: Partial<Record<WallItem, number>> = {
  feldkarabiner: 500,
  revolver: 750,
  smg: 1000,
  sturmgewehr: 1200,
  schrotflinte: 1500,
  schlachtermesser: 3000,
};

/** Munition an der Wand für eine aufgerüstete Waffe [CoD]. */
export const WALL_AMMO_UPGRADED = 2500;

/** Schlachtermesser [C, CoD Bowie]: mehr Schaden, schneller. */
export const BUTCHER_KNIFE = { damage: 1000, cooldownSec: 0.45 } as const;

/** Munitionskiste: Preis nach Stufe [C, Design 2.2]; Wunderwaffen 5.000 für genau ein Magazin [T]. */
const AMMO_BOX_BY_TIER: Record<1 | 2 | 3, number> = { 1: 250, 2: 500, 3: 1000 };
export const AMMO_BOX_WONDER = 5000;

export function ammoBoxPrice(id: WeaponId, upgraded = false): number {
  const base = isWonder(id) ? AMMO_BOX_WONDER : AMMO_BOX_BY_TIER[WEAPONS[id].tier as 1 | 2 | 3];
  return upgraded ? base * 2 : base;
}

export function wallAmmoPrice(item: WeaponId, upgraded = false): number {
  if (upgraded) return WALL_AMMO_UPGRADED;
  return Math.round((WALL_PRICES[item] ?? 0) / 2);
}

/** Minimaler Munitionsstand einer Waffe (wie `WeaponState`). */
export interface AmmoLike {
  id: WeaponId;
  ammo: number;
  reserve: number;
  upgrade?: number;
  /** Wirksame Werte (aufgerüstet); fehlt → Grundwerte. */
  stats?: Pick<WeaponStats, 'mag' | 'reserve' | 'infinite'>;
}

const statsOf = (w: AmmoLike) => w.stats ?? WEAPONS[w.id];

/** Fehlt der Waffe Munition (Magazin oder Reserve)? Unendliche Reserve: nur das Magazin zählt nicht. */
export function needsAmmo(w: AmmoLike): boolean {
  const st = statsOf(w);
  if (st.infinite) return false;
  return w.ammo < st.mag || w.reserve < st.reserve;
}

/**
 * Munitionskiste: füllt die gehaltene Waffe ganz auf. Wunderwaffen bekommen genau ein Magazin
 * (zuerst ins Magazin, Rest in die Reserve; nie über das Maximum).
 */
export function ammoBoxFill(w: AmmoLike): { ammo: number; reserve: number } {
  const st = statsOf(w);
  if (!isWonder(w.id)) return { ammo: st.mag, reserve: st.reserve };
  let add = st.mag;
  const toMag = Math.min(add, st.mag - w.ammo);
  add -= toMag;
  return { ammo: w.ammo + toMag, reserve: Math.min(st.reserve, w.reserve + add) };
}

export type WallAction =
  | { action: 'waffe'; cost: number }
  | { action: 'munition'; cost: number; slot: number }
  | { action: 'messer'; cost: number }
  | { action: 'nichts'; reason: 'voll' | 'gekauft' };

/** Was passiert beim Kauf an einer Wand? `carried` = getragene Waffen, `butcher` = Schlachtermesser schon gekauft. */
export function wallAction(item: WallItem, carried: AmmoLike[], butcher: boolean): WallAction {
  if (item === 'schlachtermesser') return butcher ? { action: 'nichts', reason: 'gekauft' } : { action: 'messer', cost: WALL_PRICES.schlachtermesser! };
  const slot = carried.findIndex((w) => w.id === item);
  if (slot < 0) return { action: 'waffe', cost: WALL_PRICES[item] ?? 0 };
  const w = carried[slot];
  if (!needsAmmo(w)) return { action: 'nichts', reason: 'voll' };
  return { action: 'munition', cost: wallAmmoPrice(item, (w.upgrade ?? 0) > 0), slot };
}

/**
 * Halten zum Kaufen: liefert genau einmal `true`, wenn die Taste `HOLD_BUY_SEC` lang auf demselben Ziel
 * gehalten wurde. Danach erst wieder nach Loslassen. Zielwechsel setzt zurück.
 */
export class HoldBuy {
  progress = 0;
  private target: string | null = null;
  private armed = true;

  update(down: boolean, dt: number, target: string | null): boolean {
    if (!down || target === null || target !== this.target) {
      this.progress = 0;
      this.target = target;
      if (!down) this.armed = true;
      return false;
    }
    if (!this.armed) return false;
    this.progress = Math.min(1, this.progress + dt / HOLD_BUY_SEC);
    if (this.progress >= 1) {
      this.armed = false;
      this.progress = 0;
      return true;
    }
    return false;
  }
}

// --- Paket 2B: Spezialwaffen-Station und Waffen-Werkstatt ---------------------

/** Kauf an der Spezialwaffen-Station: neue Waffe oder (schon getragen) Munition zum halben Preis. */
export function stationAction(item: StationWeapon, carried: AmmoLike[]): WallAction {
  const price = STATION_PRICES[item];
  const slot = carried.findIndex((w) => w.id === item);
  if (slot < 0) return { action: 'waffe', cost: price };
  const w = carried[slot];
  if (!needsAmmo(w)) return { action: 'nichts', reason: 'voll' };
  return { action: 'munition', cost: (w.upgrade ?? 0) > 0 ? WALL_AMMO_UPGRADED : Math.round(price / 2), slot };
}

export type WorkshopOffer =
  | { kind: 'seltenheit'; to: number; cost: number | null; label: string }
  | { kind: 'munition'; type: AmmoType; cost: number | null; label: string };

/**
 * Angebote der Waffen-Werkstatt für die gehaltene Waffe (Reihenfolge = Auswahl mit der Wechseltaste):
 * erst die nächste Seltenheit, dann die 5 Munitionsarten. `cost: null` = nicht möglich (schon da / Höchststufe).
 */
export function workshopOffers(w: { rarity: number; ammoType: AmmoType | null; id: WeaponId }): WorkshopOffer[] {
  const next = rarityUpgradeCost(w.rarity);
  const out: WorkshopOffer[] = [{
    kind: 'seltenheit', to: w.rarity + 1, cost: next,
    label: next === null ? `Seltenheit ${RARITY_NAMES[w.rarity]} (höchste Stufe)` : `Seltenheit ${RARITY_NAMES[w.rarity + 1]}`,
  }];
  const noDirectHit = WEAPONS[w.id].mode === 'wirbel'; // der Wirbel trifft nicht direkt
  for (const t of AMMO_TYPES) {
    const has = w.ammoType === t;
    out.push({ kind: 'munition', type: t, cost: has || noDirectHit ? null : AMMO_TYPE_PRICE, label: `Munitionsart ${AMMO_TYPE_NAMES[t]}${has ? ' (aktiv)' : ''}` });
  }
  return out;
}

