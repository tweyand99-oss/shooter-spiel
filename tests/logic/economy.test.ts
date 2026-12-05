import { test, expect } from 'vitest';
import { Wallet, POINTS } from '../../src/logic/economy';

test('Startwert 500', () => {
  expect(new Wallet().points).toBe(500);
  expect(POINTS.start).toBe(500);
});

test('zu teuer: trySpend scheitert, Stand bleibt', () => {
  const w = new Wallet();
  expect(w.trySpend(600)).toBe(false);
  expect(w.points).toBe(500);
});

test('Kauf zieht ab', () => {
  const w = new Wallet();
  expect(w.trySpend(500)).toBe(true);
  expect(w.points).toBe(0);
});

test('Punkte je Ereignis', () => {
  const w = new Wallet();
  w.earn('kopfschussKill');
  expect(w.points).toBe(600);
  w.earn('treffer'); w.earn('kill'); w.earn('nahkampfKill'); w.earn('brett');
  expect(w.points).toBe(600 + 10 + 60 + 130 + 10);
});

test('Multiplikator verdoppelt Punkte', () => {
  const w = new Wallet();
  w.multiplier = 2;
  w.earn('kill');
  expect(w.points).toBe(620);
});
