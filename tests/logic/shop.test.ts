import { test, expect } from 'vitest';
import { ammoBoxPrice, ammoBoxFill, wallAction, wallAmmoPrice, needsAmmo, HoldBuy, HOLD_BUY_SEC, WALL_PRICES, stationAction, workshopOffers } from '../../src/logic/shop';
import { WEAPONS } from '../../src/logic/weapons';

test('Munitionskiste: Preis nach Stufe, aufgerüstet doppelt, Wunderwaffe 5.000', () => {
  expect(ammoBoxPrice('feldkarabiner')).toBe(250);
  expect(ammoBoxPrice('smg')).toBe(500);
  expect(ammoBoxPrice('kettensaege')).toBe(1000);
  expect(ammoBoxPrice('smg', true)).toBe(1000);
  expect(ammoBoxPrice('blitzspule')).toBe(5000);
});

test('Munitionskiste füllt normale Waffen ganz, Wunderwaffen um genau ein Magazin', () => {
  expect(ammoBoxFill({ id: 'smg', ammo: 3, reserve: 10 })).toEqual({ ammo: 30, reserve: 120 });
  const mag = WEAPONS.blitzspule.mag;
  expect(ammoBoxFill({ id: 'blitzspule', ammo: 0, reserve: 0 })).toEqual({ ammo: mag, reserve: 0 });
  expect(ammoBoxFill({ id: 'blitzspule', ammo: mag - 2, reserve: 0 })).toEqual({ ammo: mag, reserve: mag - 2 });
  expect(ammoBoxFill({ id: 'blitzspule', ammo: mag, reserve: WEAPONS.blitzspule.reserve - 1 })).toEqual({ ammo: mag, reserve: WEAPONS.blitzspule.reserve });
});

test('Standardpistole braucht nie Munition, volle Waffe auch nicht', () => {
  expect(needsAmmo({ id: 'pistole', ammo: 0, reserve: Infinity })).toBe(false);
  expect(needsAmmo({ id: 'smg', ammo: 30, reserve: 120 })).toBe(false);
  expect(needsAmmo({ id: 'smg', ammo: 29, reserve: 120 })).toBe(true);
});

test('Wandkauf: neue Waffe zum Wandpreis, getragene Waffe = Munition zum halben Preis', () => {
  expect(wallAction('smg', [{ id: 'pistole', ammo: 8, reserve: Infinity }], false)).toEqual({ action: 'waffe', cost: 1000 });
  expect(wallAction('smg', [{ id: 'pistole', ammo: 8, reserve: Infinity }, { id: 'smg', ammo: 2, reserve: 0 }], false)).toEqual({ action: 'munition', cost: 500, slot: 1 });
  expect(wallAction('smg', [{ id: 'smg', ammo: 30, reserve: 120 }], false)).toEqual({ action: 'nichts', reason: 'voll' });
  expect(wallAction('smg', [{ id: 'smg', ammo: 1, reserve: 0, upgrade: 1 }], false)).toEqual({ action: 'munition', cost: 2500, slot: 0 });
  expect(wallAmmoPrice('revolver')).toBe(375);
});

test('Schlachtermesser: 3.000, nur einmal', () => {
  expect(wallAction('schlachtermesser', [], false)).toEqual({ action: 'messer', cost: 3000 });
  expect(wallAction('schlachtermesser', [], true)).toEqual({ action: 'nichts', reason: 'gekauft' });
  expect(Object.keys(WALL_PRICES)).toHaveLength(6);
});

test('E halten: kauft nach 0,3 s genau einmal, erst nach Loslassen wieder; Zielwechsel setzt zurück', () => {
  const h = new HoldBuy();
  const dt = HOLD_BUY_SEC / 3 + 0.001;
  h.update(false, dt, 'a'); // vor der Kaufstelle stehen
  expect(h.update(true, dt, 'a')).toBe(false);
  expect(h.update(true, dt, 'a')).toBe(false);
  expect(h.progress).toBeGreaterThan(0.5);
  expect(h.update(true, dt, 'a')).toBe(true);
  expect(h.update(true, 1, 'a')).toBe(false); // weiter gehalten: kein zweiter Kauf
  h.update(false, dt, 'a');
  expect(h.update(true, dt, 'a')).toBe(false);
  expect(h.update(true, dt, 'b')).toBe(false); // Ziel gewechselt → von vorn
  expect(h.progress).toBe(0);
  expect(h.update(true, 0.1, null)).toBe(false);
});

test('Munitionskiste rechnet mit den aufgerüsteten Werten', () => {
  expect(ammoBoxFill({ id: 'smg', ammo: 0, reserve: 0, upgrade: 1, stats: { mag: 45, reserve: 240 } })).toEqual({ ammo: 45, reserve: 240 });
});

test('Spezialwaffen-Station: Waffe zum Preis, getragen = Munition zum halben Preis', () => {
  expect(stationAction('granatwerfer', [])).toEqual({ action: 'waffe', cost: 4500 });
  expect(stationAction('granatwerfer', [{ id: 'granatwerfer', ammo: 0, reserve: 0 }])).toEqual({ action: 'munition', cost: 2250, slot: 0 });
});

test('Werkstatt: nächste Seltenheit, dann 5 Munitionsarten; aktive Art nicht nochmal', () => {
  const o = workshopOffers({ id: 'smg', rarity: 0, ammoType: 'blitz' });
  expect(o).toHaveLength(6);
  expect(o[0]).toMatchObject({ kind: 'seltenheit', to: 1, cost: 1000 });
  expect(o.find((x) => x.kind === 'munition' && x.type === 'blitz')?.cost).toBeNull();
  expect(o.find((x) => x.kind === 'munition' && x.type === 'frost')?.cost).toBe(5000);
  expect(workshopOffers({ id: 'smg', rarity: 4, ammoType: null })[0].cost).toBeNull();
});
