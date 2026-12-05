import { test, expect } from 'vitest';
import { Barricade, BoardRewardLimiter, BOARD_COUNT, REPAIR_SEC } from '../../src/logic/barricade';

test('startet mit 6 Brettern, geschlossen', () => {
  const b = new Barricade('b1');
  expect(b.boards).toBe(BOARD_COUNT);
  expect(BOARD_COUNT).toBe(6);
  expect(b.isOpen).toBe(false);
});

test('sechsmal abreißen → offen, siebter Versuch false', () => {
  const b = new Barricade('b1');
  for (let i = 0; i < 6; i++) expect(b.tearOff()).toBe(true);
  expect(b.isOpen).toBe(true);
  expect(b.tearOff()).toBe(false);
  expect(b.boards).toBe(0);
});

test('Reparieren nur alle 0,6 s und nicht über 6', () => {
  const b = new Barricade('b1');
  b.tearOff(); b.tearOff();
  expect(b.repair(10)).toBe(true);
  expect(b.repair(10 + REPAIR_SEC - 0.01)).toBe(false);
  expect(b.repair(10 + REPAIR_SEC)).toBe(true);
  expect(b.boards).toBe(6);
  expect(b.repair(20)).toBe(false); // voll
});

test('Punkte-Limit: höchstens 50 pro Runde und Spieler', () => {
  const lim = new BoardRewardLimiter();
  let granted = 0;
  for (let i = 0; i < 8; i++) if (lim.tryReward(0)) granted++;
  expect(granted).toBe(5); // 5 × 10 = 50
  expect(lim.tryReward(1)).toBe(true); // anderer Spieler hat eigenes Limit
  lim.newRound();
  expect(lim.tryReward(0)).toBe(true);
});
