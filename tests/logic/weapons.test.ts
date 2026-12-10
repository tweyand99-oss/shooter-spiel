import { test, expect } from 'vitest';
import { WEAPONS, WEAPON_IDS, WEAPON_NAMES, WeaponState, computeDamage, spreadDirections, isWonder } from '../../src/logic/weapons';

test('Werte laut Plan', () => {
  expect(WEAPONS.pistole).toMatchObject({ damage: 40, headMul: 4, pellets: 1, rpm: 400, mag: 7, reloadSec: 2.46, spreadDeg: 1, tier: 1, mode: 'treffer', automatic: false, infinite: true });
  expect(WEAPONS.schrotflinte.pellets).toBe(8);
  expect(WEAPONS.smg.tier).toBe(2);
});

test('leeres Magazin: tryFire gibt false', () => {
  const w = new WeaponState('pistole');
  let t = 0;
  for (let i = 0; i < 7; i++) { expect(w.tryFire(t)).toBe(true); t += 1; }
  expect(w.ammo).toBe(0);
  expect(w.tryFire(t)).toBe(false);
});

test('Feuerrate: Pistole schießt in 0,1 s höchstens einmal', () => {
  const w = new WeaponState('pistole');
  expect(w.tryFire(0)).toBe(true);
  expect(w.tryFire(0.05)).toBe(false);
  expect(w.tryFire(0.1)).toBe(false);
  expect(w.tryFire(0.15)).toBe(true);
});

test('Nachladen füllt erst nach reloadSec aus der Reserve', () => {
  const w = new WeaponState('smg');
  for (let i = 0; i < 5; i++) w.tryFire(i);
  expect(w.ammo).toBe(25);
  w.startReload(10);
  w.update(10 + 2.3);
  expect(w.ammo).toBe(25);
  expect(w.tryFire(12.32)).toBe(false); // während des Nachladens kein Schuss
  w.update(10 + 2.35);
  expect(w.ammo).toBe(30);
  expect(w.reserve).toBe(120 - 5);
});

test('Standardpistole: unendliche Reserve, bleibt nach Nachladen und Auffüllen unendlich', () => {
  const w = new WeaponState('pistole');
  expect(w.reserve).toBe(Infinity);
  for (let i = 0; i < 7; i++) w.tryFire(i);
  w.startReload(20);
  w.update(22.5); // 1911: 2,46 s
  expect(w.ammo).toBe(7);
  expect(w.reserve).toBe(Infinity);
  w.refill();
  expect(w.reserve).toBe(Infinity);
});

test('F3: Schwerkraft-Kanone verschießt ihr Magazin ohne Nachladen', () => {
  const w = new WeaponState('schwerkraft');
  expect(w.tryFire(0)).toBe(true);
  expect(w.tryFire(0.7)).toBe(true);
  expect(w.tryFire(1.4)).toBe(true);
  expect(w.reloading).toBe(false);
  expect(w.ammo).toBe(0);
});

test('Nachladen mit knapper Reserve', () => {
  const w = new WeaponState('revolver');
  w.reserve = 2;
  for (let i = 0; i < 6; i++) w.tryFire(i);
  w.startReload(20);
  w.update(23);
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
  expect(w.reserve).toBe(120);
});

test('Trefferzonen', () => {
  expect(computeDamage(40, 'kopf')).toBe(100);
  expect(computeDamage(40, 'koerper')).toBe(40);
  expect(computeDamage(40, 'bein')).toBe(20);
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

test('27 Waffen: 18 normale, 4 Wunderwaffen, 5 Stations-Waffen', () => {
  expect(WEAPON_IDS.length).toBe(27);
  expect(new Set(WEAPON_IDS).size).toBe(27);
  expect(WEAPON_IDS.filter((id) => WEAPONS[id].station)).toEqual(['flammenwerfer', 'nagelpistole', 'sprengbolzen', 'granatwerfer', 'schienenkanone']);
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
  expect(WEAPONS.lavawerfer).toMatchObject({ mode: 'kegel', effect: 'brand', cone: { range: 9, deg: 24 } });
  expect(WEAPONS.schwerkraft.mode).toBe('wirbel');
});

test('Aufrüsten und Seltenheit wirken multiplikativ auf die wirksamen Werte', () => {
  const w = new WeaponState('smg');
  expect(w.stats.damage).toBe(45);
  w.upgrade = 1;
  expect(w.stats).toMatchObject({ damage: 90, mag: 45, reserve: 240 });
  w.upgrade = 3;
  w.rarity = 4;
  expect(w.stats.damage).toBe(45 * 8 * 4); // ×32 wie BO6 (Pack-a-Punch III × Legendär)
  expect(w.stats.reloadSec).toBeCloseTo(2.346 * 0.85);
  expect(w.stats.rpm).toBeCloseTo(923 * 1.15);
  expect(w.base.damage).toBe(45);
});

test('Waffe in der Schlackepresse schießt nicht', () => {
  const w = new WeaponState('smg');
  w.inPress = true;
  expect(w.tryFire(0)).toBe(false);
});
