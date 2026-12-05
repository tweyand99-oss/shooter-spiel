import { test, expect } from 'vitest';
import { WEAPONS, WEAPON_IDS, WEAPON_NAMES, WeaponState, computeDamage, spreadDirections, isWonder } from '../../src/logic/weapons';

test('Werte laut Plan', () => {
  expect(WEAPONS.pistole).toMatchObject({ damage: 40, pellets: 1, rpm: 300, mag: 8, reserve: 64, reloadSec: 1.4, spreadDeg: 1, tier: 1, mode: 'treffer', automatic: false });
  expect(WEAPONS.schrotflinte.pellets).toBe(8);
  expect(WEAPONS.smg.tier).toBe(2);
});

test('leeres Magazin: tryFire gibt false', () => {
  const w = new WeaponState('pistole');
  let t = 0;
  for (let i = 0; i < 8; i++) { expect(w.tryFire(t)).toBe(true); t += 1; }
  expect(w.ammo).toBe(0);
  expect(w.tryFire(t)).toBe(false);
});

test('Feuerrate: Pistole schießt in 0,1 s höchstens einmal', () => {
  const w = new WeaponState('pistole');
  expect(w.tryFire(0)).toBe(true);
  expect(w.tryFire(0.05)).toBe(false);
  expect(w.tryFire(0.1)).toBe(false);
  expect(w.tryFire(0.2)).toBe(true);
});

test('Nachladen füllt erst nach reloadSec aus der Reserve', () => {
  const w = new WeaponState('pistole');
  for (let i = 0; i < 5; i++) w.tryFire(i);
  expect(w.ammo).toBe(3);
  w.startReload(10);
  w.update(10 + 1.3);
  expect(w.ammo).toBe(3);
  expect(w.tryFire(11.35)).toBe(false); // während des Nachladens kein Schuss
  w.update(10 + 1.4);
  expect(w.ammo).toBe(8);
  expect(w.reserve).toBe(64 - 5);
});

test('Nachladen mit knapper Reserve', () => {
  const w = new WeaponState('pistole');
  w.reserve = 2;
  for (let i = 0; i < 8; i++) w.tryFire(i);
  w.startReload(20);
  w.update(22);
  expect(w.ammo).toBe(2);
  expect(w.reserve).toBe(0);
});

test('kein Nachladen bei vollem Magazin oder leerer Reserve', () => {
  const w = new WeaponState('pistole');
  w.startReload(0);
  expect(w.reloading).toBe(false);
  w.tryFire(1);
  w.reserve = 0;
  w.startReload(2);
  expect(w.reloading).toBe(false);
});

test('refill füllt Magazin und Reserve', () => {
  const w = new WeaponState('smg');
  w.tryFire(0);
  w.reserve = 3;
  w.refill();
  expect(w.ammo).toBe(30);
  expect(w.reserve).toBe(180);
});

test('Trefferzonen', () => {
  expect(computeDamage(40, 'kopf')).toBe(80);
  expect(computeDamage(40, 'koerper')).toBe(40);
  expect(computeDamage(40, 'glied')).toBe(30);
});

test('Streuung bleibt innerhalb von spreadDeg, Schrot liefert 8 Richtungen', () => {
  let s = 1;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const dirs = spreadDirections({ x: 0, y: 0, z: -1 }, 8, 8, rng);
  expect(dirs).toHaveLength(8);
  for (const d of dirs) {
    const ang = (Math.acos(-d.z / Math.hypot(d.x, d.y, d.z)) * 180) / Math.PI;
    expect(ang).toBeLessThanOrEqual(8 + 1e-6);
  }
});

test('22 Waffen: 18 normale und 4 Wunderwaffen', () => {
  expect(WEAPON_IDS.length).toBe(22);
  expect(new Set(WEAPON_IDS).size).toBe(22);
  expect(Object.keys(WEAPONS).sort()).toEqual([...WEAPON_IDS].sort());
  expect(WEAPON_IDS.filter(isWonder)).toEqual(['blitzspule', 'frostrahler', 'schwerkraft', 'lavawerfer']);
  for (const id of WEAPON_IDS) expect(isWonder(id)).toBe(WEAPONS[id].tier === 4);
});

test('Namen: deutsch, keine echten Marken', () => {
  const banned = /\b(glock|colt|beretta|uzi|ak-?47|m4|mp5|remington|barrett|kalaschnikow|heckler|sig|ray ?gun|thunder|wunderwaffe dg)\b/i;
  for (const id of WEAPON_IDS) {
    expect(WEAPON_NAMES[id].length).toBeGreaterThan(2);
    expect(WEAPON_NAMES[id]).not.toMatch(banned);
  }
});

test('Feuerarten laut Plan', () => {
  expect(WEAPONS.langer_atem).toMatchObject({ damage: 400, pierce: 4, class: 'scharf' });
  expect(WEAPONS.kanonenrohr).toMatchObject({ mode: 'explosiv', splash: 4 });
  expect(WEAPONS.blitzspule).toMatchObject({ mode: 'kette', chain: 5 });
  expect(WEAPONS.frostrahler).toMatchObject({ mode: 'kegel', effect: 'frost', automatic: true, cone: { range: 9, deg: 14 } });
  expect(WEAPONS.lavawerfer).toMatchObject({ mode: 'kegel', effect: 'brand', cone: { range: 7, deg: 22 } });
  expect(WEAPONS.schwerkraft.mode).toBe('wirbel');
});
