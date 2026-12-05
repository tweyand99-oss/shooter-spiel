import { test, expect } from 'vitest';
import { DropManager, DROP_CONFIG } from '../../src/logic/drops';

test('Munitionsmangel: nie ein Drop', () => {
  const d = new DropManager();
  for (let i = 0; i < 1000; i++) expect(d.roll(() => 0, 'munitionsmangel')).toBeNull();
});

test('höchstens 4 Drops pro Runde, newRound setzt zurück', () => {
  const d = new DropManager();
  let n = 0;
  for (let i = 0; i < 100; i++) if (d.roll(() => 0, 'normal')) n++;
  expect(n).toBe(DROP_CONFIG.maxPerRound);
  d.newRound();
  expect(d.roll(() => 0, 'normal')).not.toBeNull();
});

test('Chance 3 %', () => {
  const d = new DropManager();
  expect(d.roll(() => 0.031, 'normal')).toBeNull();
});

test('Drop läuft nach 25 s ab', () => {
  const d = new DropManager();
  const drop = d.spawn('munition', { x: 0, y: 0, z: 0 });
  expect(d.update(24.9)).toEqual([]);
  expect(d.update(0.2)).toEqual([drop]);
  expect(d.drops).toEqual([]);
});

test('Aufnahme nur innerhalb 1,2 m', () => {
  const d = new DropManager();
  const drop = d.spawn('doppelt', { x: 0, y: 0, z: 0 });
  expect(d.tryPickup({ x: 1.3, y: 0, z: 0 })).toBeNull();
  expect(d.tryPickup({ x: 1.1, y: 0, z: 0 })).toBe(drop);
  expect(d.drops).toEqual([]);
});

test('Review Focus 2: doppelte Punkte laufen über den Rundenwechsel', () => {
  const d = new DropManager();
  d.activateDouble();
  d.newRound();
  expect(d.doubleActive).toBe(true);
  d.update(29.9);
  expect(d.doubleActive).toBe(true);
  d.update(0.2);
  expect(d.doubleActive).toBe(false);
});

test('Drop-Art: zweiter Zufallswert wählt gleichverteilt', () => {
  const seq = (vals: number[]) => { let k = 0; return () => vals[k++]; };
  const kinds = [0.1, 0.3, 0.6, 0.9].map((v) => new DropManager().roll(seq([0, v]), 'normal'));
  expect(kinds).toEqual(['munition', 'doppelt', 'feuerregen', 'bretter']);
});
