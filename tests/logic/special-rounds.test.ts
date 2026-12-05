import { test, expect } from 'vitest';
import { roundType, dogCount, isBossRound } from '../../src/logic/special-rounds';
import { RoundManager } from '../../src/logic/rounds';

const any = () => 0.5;

test('Hunderunden fest: 5, 11, 17', () => {
  expect(roundType(5, any)).toBe('hunde');
  expect(roundType(11, any)).toBe('hunde');
  expect(roundType(17, () => 0)).toBe('hunde');
  expect(roundType(6, () => 0)).not.toBe('hunde');
});

test('vor Runde 8 kein Zufall, Boss-Runde ohne Sonderrunde', () => {
  expect(roundType(7, () => 0)).toBe('normal');
  expect(roundType(12, () => 0)).toBe('blutmond');
  expect(roundType(10, () => 0)).toBe('normal');
  expect(roundType(9, () => 0)).toBe('munitionsmangel');
  expect(roundType(8, () => 0)).toBe('nebel');
  expect(roundType(13, () => 0.99)).toBe('normal');
  expect(isBossRound(10)).toBe(true);
  expect(isBossRound(20)).toBe(true);
  expect(isBossRound(15)).toBe(false);
});

test('Hundezahl', () => {
  expect(dogCount(5, 1)).toBe(6);
  expect(dogCount(11, 2)).toBe(12);
});

test('Boss-Auslöser feuert genau einmal bei der Hälfte', () => {
  const rm = new RoundManager(2, () => 0.99);
  rm.startAt(10);
  const total = rm.remaining;
  let fired = 0;
  rm.onBossDue(() => fired++);
  for (let i = 0; i < Math.ceil(total / 2) - 1; i++) rm.onZombieKilled();
  expect(fired).toBe(0);
  rm.onZombieKilled();
  expect(fired).toBe(1);
  for (let i = 0; i < 5; i++) rm.onZombieKilled();
  expect(fired).toBe(1);
});

test('Hunderunde: remaining = dogCount, type hunde', () => {
  const rm = new RoundManager(1, () => 0.99);
  rm.startAt(5);
  expect(rm.type).toBe('hunde');
  expect(rm.remaining).toBe(dogCount(5, 1));
});

test('addExtra: Boss zählt zur Runde dazu', () => {
  const rm = new RoundManager(1, () => 0.99);
  rm.startAt(10);
  const r0 = rm.remaining, a0 = rm.alive;
  rm.addExtra();
  expect(rm.remaining).toBe(r0 + 1);
  expect(rm.alive).toBe(a0 + 1);
});

test('hurry(2): zwei Spawns sofort, danach wieder mit Abstand', () => {
  const rm = new RoundManager(1, () => 0.99);
  rm.startAt(3);
  expect(rm.update(0.01)).toBe('spawn'); // erster Spawn sofort
  expect(rm.update(0.01)).toBe('laeuft');
  rm.hurry(2);
  expect(rm.update(0.01)).toBe('spawn');
  expect(rm.update(0.01)).toBe('spawn');
  expect(rm.update(0.01)).toBe('laeuft');
});
