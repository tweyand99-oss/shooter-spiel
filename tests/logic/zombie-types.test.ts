import { test, expect } from 'vitest';
import { pickKind, ZOMBIE_STATS, ZOMBIE_KINDS } from '../../src/logic/zombie-types';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('Werte laut Plan', () => {
  expect(ZOMBIE_STATS.brocken.hpFactor).toBe(2);
  expect(ZOMBIE_STATS.kriecher.minRound).toBe(3);
  expect(ZOMBIE_STATS.gepanzert.minRound).toBe(7);
  expect(ZOMBIE_KINDS).toEqual(['normal', 'kreischer', 'brocken', 'kriecher', 'gepanzert', 'lava', 'hund', 'boss']);
});

test('Runde 2: nur normale Zombies', () => {
  const rng = seeded(3);
  for (let i = 0; i < 10000; i++) expect(pickKind(2, rng, 0, 5)).toBe('normal');
});

test('Runde 7: alle fünf Sonderarten, Anteil normal 55–65 %', () => {
  const rng = seeded(11);
  const n: Record<string, number> = {};
  for (let i = 0; i < 20000; i++) { const k = pickKind(7, rng, 0, 20); n[k] = (n[k] ?? 0) + 1; }
  for (const k of ['kreischer', 'brocken', 'kriecher', 'gepanzert', 'lava']) expect(n[k]).toBeGreaterThan(0);
  const normal = n.normal / 20000;
  expect(normal).toBeGreaterThan(0.55);
  expect(normal).toBeLessThan(0.65);
});

test('Obergrenze 30 % Sonder-Zombies', () => {
  const rng = seeded(5);
  for (let i = 0; i < 2000; i++) expect(pickKind(9, rng, 3, 10)).toBe('normal');
});

test('nie Hund oder Boss', () => {
  const rng = seeded(9);
  for (let i = 0; i < 20000; i++) expect(['hund', 'boss']).not.toContain(pickKind(30, rng, 0, 20));
});
