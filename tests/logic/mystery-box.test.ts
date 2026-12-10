import { test, expect } from 'vitest';
import { MysteryBox, BOX_WEAPONS, BOX_COST, MOVE_CHANCE, MIN_ROLLS_BEFORE_MOVE } from '../../src/logic/mystery-box';
import { WEAPONS, isWonder, type WeaponId } from '../../src/logic/weapons';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('Konstanten', () => {
  expect(BOX_COST).toBe(950);
  expect(new MysteryBox(3).cost).toBe(950);
  expect(MOVE_CHANCE).toBe(0.12);
  expect(MIN_ROLLS_BEFORE_MOVE).toBe(4);
});

test('zieht nie eine Waffe, die der Spieler trägt', () => {
  const rng = seeded(42);
  const current: WeaponId[] = ['pistole', 'smg'];
  for (let i = 0; i < 2000; i++) {
    const box = new MysteryBox(3); // neue Kiste: kein Umzug in den ersten Zügen
    const r = box.roll(rng, current);
    expect(current).not.toContain(r);
  }
});

test('alle normalen Kisten-Waffen gleich oft (±15 %), Wunderwaffen zusammen 3–5 %', () => {
  const rng = seeded(7);
  const count = new Map<WeaponId, number>();
  let n = 0, wonder = 0;
  for (let i = 0; i < 40000; i++) {
    const r = new MysteryBox(3).roll(rng, []);
    if (r === 'umzug') continue;
    n++;
    if (isWonder(r)) wonder++;
    count.set(r, (count.get(r) ?? 0) + 1);
  }
  expect(wonder / n).toBeGreaterThan(0.03);
  expect(wonder / n).toBeLessThan(0.05);
  const normal = BOX_WEAPONS.filter((w) => !isWonder(w));
  const expected = (n - wonder) / normal.length;
  for (const w of normal) {
    expect(count.get(w) ?? 0).toBeGreaterThan(expected * 0.85);
    expect(count.get(w) ?? 0).toBeLessThan(expected * 1.15);
  }
});

test('mit einer Wunderwaffe im Gepäck kommt keine zweite', () => {
  const rng = seeded(11);
  for (let i = 0; i < 10000; i++) {
    const r = new MysteryBox(3).roll(rng, ['blitzspule']);
    if (r !== 'umzug') expect(WEAPONS[r].tier).not.toBe(4);
  }
});

test('in den ersten 4 Zügen nie ein Umzug', () => {
  const always = () => 0; // würde jeden möglichen Umzug auslösen
  const box = new MysteryBox(3);
  for (let i = 0; i < 4; i++) expect(box.roll(always, [])).not.toBe('umzug');
  expect(box.roll(always, [])).toBe('umzug');
  expect(box.spotIndex).toBe(1);
});

test('Umzug wechselt reihum den Platz und setzt den Zähler zurück', () => {
  const always = () => 0;
  const box = new MysteryBox(2);
  for (let i = 0; i < 4; i++) box.roll(always, []);
  box.roll(always, []);
  expect(box.spotIndex).toBe(1);
  for (let i = 0; i < 4; i++) expect(box.roll(always, [])).not.toBe('umzug');
  expect(box.roll(always, [])).toBe('umzug');
  expect(box.spotIndex).toBe(0);
});

test('Prüfung #5: Umzug nur an Plätze in offenen Zonen', () => {
  const always = () => 0;
  const box = new MysteryBox(3, 2); // Start auf Platz 2
  expect(box.spotIndex).toBe(2);
  const open = (i: number) => i !== 0; // Platz 0 liegt in einem verschlossenen Haus
  for (let i = 0; i < 4; i++) box.roll(always, [], open);
  expect(box.roll(always, [], open)).toBe('umzug');
  expect(box.spotIndex).toBe(1); // 0 übersprungen
  for (let i = 0; i < 4; i++) box.roll(always, [], open);
  expect(box.roll(always, [], open)).toBe('umzug');
  expect(box.spotIndex).toBe(2);
});

test('Prüfung #5: kein Umzug, wenn kein anderer offener Platz existiert', () => {
  const always = () => 0;
  const box = new MysteryBox(3, 2);
  const onlyTwo = (i: number) => i === 2;
  for (let i = 0; i < 10; i++) expect(box.roll(always, [], onlyTwo)).not.toBe('umzug');
});
