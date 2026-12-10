import { test, expect } from 'vitest';
import { pressCost, upgradeMods, upgradedName, rarityUpgradeCost, rollRarity, tryProc, AMMO_PROC_COOLDOWN, STATION_PRICES, RARITY_BOX_WEIGHTS } from '../../src/logic/arsenal';
import { Vest, vestAction, VEST_TIERS } from '../../src/logic/vest';
import { MysteryBox } from '../../src/logic/mystery-box';
import { WEAPONS } from '../../src/logic/weapons';

test('Schlackepresse: 3.000 / 8.000 / 15.000, danach nichts', () => {
  expect([0, 1, 2, 3].map(pressCost)).toEqual([3000, 8000, 15000, null]);
  expect(upgradeMods(0)).toEqual({ damage: 1, mag: 1, reserve: 1, reload: 1, rpm: 1 });
  expect(upgradeMods(2)).toEqual({ damage: 3, mag: 1.5, reserve: 2, reload: 0.85, rpm: 1 });
  expect(upgradedName('Wespe', 0)).toBe('Wespe');
  expect(upgradedName('Wespe', 3)).toBe('Magma-Wespe');
});

test('Seltenheit nur nacheinander, Kisten-Gewichte ergeben 100 %', () => {
  expect([0, 1, 2, 3, 4].map(rarityUpgradeCost)).toEqual([1000, 2500, 5000, 10000, null]);
  expect(RARITY_BOX_WEIGHTS.reduce((a, b) => a + b, 0)).toBe(100);
  expect(rollRarity(() => 0)).toBe(0);
  expect(rollRarity(() => 0.5)).toBe(1); // 30 ≤ 50 < 60
  expect(rollRarity(() => 0.7)).toBe(2); // 60 ≤ 70 < 82
  expect(rollRarity(() => 0.9)).toBe(3); // 82 ≤ 90 < 95
  expect(rollRarity(() => 0.97)).toBe(4);
});

test('Munitionsart: 15 % Chance, 3 s Abklingzeit je Waffe', () => {
  expect(tryProc(() => 0.1, 10, -Infinity)).toBe(true);
  expect(tryProc(() => 0.2, 10, -Infinity)).toBe(false);
  expect(tryProc(() => 0, 10, 10 - AMMO_PROC_COOLDOWN + 0.1)).toBe(false);
  expect(tryProc(() => 0, 10, 10 - AMMO_PROC_COOLDOWN)).toBe(true);
});

test('Stations-Waffen: 3.000–5.000, nie aus der Kiste', () => {
  expect(Object.values(STATION_PRICES)).toEqual([3000, 3500, 4000, 4500, 5000]);
  const box = new MysteryBox(1);
  let i = 0;
  const rng = () => ((i = (i * 9301 + 49297) % 233280) / 233280);
  for (let n = 0; n < 500; n++) {
    const w = box.roll(rng, []);
    if (w !== 'umzug') expect(WEAPONS[w].station).toBeFalsy();
  }
});

test('Weste fängt anteilig ab und nutzt sich ab; bei 0 wirkungslos', () => {
  const v = new Vest(1); // 40 %, 100
  expect(v.absorb(50)).toBe(30);
  expect(v.durability).toBe(80);
  const heavy = new Vest(3, 10);
  expect(heavy.absorb(100)).toBe(90); // nur noch 10 übrig
  expect(heavy.durability).toBe(0);
  expect(heavy.absorb(100)).toBe(100);
  expect(heavy.refillCost()).toBe(3000);
  expect(VEST_TIERS[3].speed).toBe(0.95);
});

test('Westen-Wand: höhere Stufe ersetzt, gleiche füllt nach, niedrigere nicht', () => {
  expect(vestAction(2, null)).toEqual({ action: 'kaufen', tier: 2, cost: 3000 });
  const v = new Vest(2, 150);
  expect(vestAction(3, v)).toEqual({ action: 'kaufen', tier: 3, cost: 5000 });
  expect(vestAction(2, v)).toEqual({ action: 'fuellen', cost: 500 });
  expect(vestAction(1, v)).toEqual({ action: 'nichts', reason: 'besser' });
  expect(vestAction(2, new Vest(2))).toEqual({ action: 'nichts', reason: 'voll' });
});
