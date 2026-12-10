import { test, expect } from 'vitest';
import { zombieCount, zombieHealth, zombieSpeed, speedShares, maxAlive, RoundManager, ROUND_PAUSE_SEC } from '../../src/logic/rounds';

test('Formeln', () => {
  expect(zombieCount(1, 1)).toBe(6);
  expect(zombieCount(1, 2)).toBe(9);
  expect(zombieHealth(1)).toBe(150);
  expect(zombieHealth(9)).toBe(950);
  expect(zombieHealth(10)).toBe(Math.round(950 * 1.1));
  expect(zombieSpeed(3, () => 0)).toBe('gehen');
  expect(zombieSpeed(4, () => 0.1)).toBe('laufen');
  expect(zombieSpeed(4, () => 0.5)).toBe('gehen');
  expect(zombieSpeed(8, () => 0.1)).toBe('rennen');
  expect(zombieSpeed(8, () => 0.5)).toBe('laufen');
  expect(speedShares(3)).toEqual({ laufen: 0, rennen: 0 });
  expect(speedShares(30).rennen).toBe(0.7);
  expect(maxAlive(1)).toBe(24);
  expect(maxAlive(2)).toBe(24);
});

/** Lässt die Zeit laufen und zählt Spawns. */
function run(rm: RoundManager, sec: number, step = 0.05) {
  let spawns = 0;
  for (let t = 0; t < sec; t += step) if (rm.update(step) === 'spawn') spawns++;
  return spawns;
}

test('Runde 1 spawnt genau zombieCount Zombies', () => {
  const rm = new RoundManager(1);
  const spawns = run(rm, 60);
  expect(rm.round).toBe(1);
  expect(spawns).toBe(6);
  expect(rm.alive).toBe(6);
  expect(rm.remaining).toBe(6);
});

test('alle Zombies tot → 10 s Pause → Runde 2', () => {
  const rm = new RoundManager(1);
  run(rm, 60);
  for (let i = 0; i < 6; i++) rm.onZombieKilled();
  expect(rm.remaining).toBe(0);
  expect(rm.update(0.1)).toBe('pause');
  run(rm, ROUND_PAUSE_SEC - 0.5);
  expect(rm.round).toBe(1);
  run(rm, 1);
  expect(rm.round).toBe(2);
  expect(rm.remaining).toBe(zombieCount(2, 1));
});

test('höchstens maxAlive gleichzeitig', () => {
  const rm = new RoundManager(2);
  rm.startAt(20);
  run(rm, 200);
  expect(rm.alive).toBe(24);
  expect(rm.remaining).toBe(zombieCount(20, 2));
});

test('Prüfschwerpunkt 2: Wechsel auf 1 Spieler senkt remaining anteilig, nie unter alive', () => {
  const rm = new RoundManager(2);
  rm.startAt(4); // 2 Spieler: round((6+7.5)*1.5) = 20 (Runde 5 ist seit Stufe 2a Hunderunde)
  run(rm, 4); // ein paar Zombies sind unterwegs
  const alive = rm.alive;
  expect(rm.remaining).toBe(20);
  rm.setPlayers(1); // 1 Spieler: 14 → 20 * 14/20 = 14
  expect(rm.remaining).toBe(14);
  expect(rm.remaining).toBeGreaterThanOrEqual(alive);

  const rm2 = new RoundManager(2);
  run(rm2, 60); // Runde 1: 9 Zombies, alle leben
  for (let i = 0; i < 2; i++) rm2.onZombieKilled(); // remaining 7, alive 7
  rm2.setPlayers(1); // 7 * 6/9 = 4.67 → 5, aber alive = 7
  expect(rm2.remaining).toBe(7);
});

test('Koop bis 4: Zombies je Spieler wie CoD (Runde 1: 6 / 9 / 12 / 15)', () => {
  expect([1, 2, 3, 4].map((n) => zombieCount(1, n))).toEqual([6, 9, 12, 15]);
});
