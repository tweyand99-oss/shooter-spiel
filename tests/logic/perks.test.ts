import { test, expect } from 'vitest';
import { PERK_IDS, PERKS, perkPrice, perkBuffs, perkAction, packPerks, unpackPerks, type PerkId } from '../../src/logic/perks';
import { WeaponState } from '../../src/logic/weapons';
import { takeWeapon } from '../../src/logic/mystery-box';

test('9 Perks mit Fantasienamen', () => {
  expect(PERK_IDS).toHaveLength(9);
  expect(PERKS.stahlhaut.price).toBe(2500);
});

test('Preis: Grundpreis + 1.000 je aktuellem Perk; Wiederkehr allein 500, Koop 1.500', () => {
  expect(perkPrice('doppelschlag', 0, true)).toBe(2000);
  expect(perkPrice('doppelschlag', 3, true)).toBe(5000);
  expect(perkPrice('wiederkehr', 0, true)).toBe(500);
  expect(perkPrice('wiederkehr', 1, false)).toBe(2500);
});

test('Wirkungen', () => {
  const b = perkBuffs(new Set<PerkId>(['stahlhaut', 'flinkhand', 'doppelschlag', 'ausdauer', 'packesel']));
  expect(b).toEqual({ maxHealth: 250, reload: 0.5, rpm: 1.33, damage: 1.5, speed: 1.07, maxCarried: 3 });
  expect(perkBuffs(new Set())).toEqual({ maxHealth: 100, reload: 1, rpm: 1, damage: 1, speed: 1, maxCarried: 2 });
});

test('Automat: schon gehabt → nichts; Wiederkehr allein höchstens 3×', () => {
  expect(perkAction('flinkhand', new Set<PerkId>(['flinkhand']), true, 0)).toEqual({ action: 'nichts', reason: 'hast' });
  expect(perkAction('wiederkehr', new Set(), true, 2)).toEqual({ action: 'kaufen', cost: 500 });
  expect(perkAction('wiederkehr', new Set(), true, 3)).toEqual({ action: 'nichts', reason: 'weg' });
  expect(perkAction('wiederkehr', new Set(), false, 5)).toEqual({ action: 'kaufen', cost: 1500 });
});

test('Perks fürs Netz packen', () => {
  const s = new Set<PerkId>(['wiederkehr', 'faustschlag']);
  expect(unpackPerks(packPerks(s))).toEqual(s);
});

test('Waffen-Buffs (Doppelschlag, Flinkhand) wirken auf die Werte', () => {
  const w = new WeaponState('smg');
  w.setBuffs({ damage: 1.5, rpm: 1.33, reload: 0.5 });
  expect(w.stats.damage).toBe(68); // 45 × 1,5
  expect(w.stats.rpm).toBeCloseTo(923 * 1.33);
  expect(w.stats.reloadSec).toBeCloseTo(2.346 * 0.5);
});

test('Packesel: drei Waffen tragen', () => {
  expect(takeWeapon(['pistole', 'smg'], 0, 'zwilling', 3)).toEqual({ carried: ['pistole', 'smg', 'zwilling'], held: 2 });
  expect(takeWeapon(['pistole', 'smg'], 0, 'zwilling')).toEqual({ carried: ['zwilling', 'smg'], held: 0 });
});
