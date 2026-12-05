import { test, expect } from 'vitest';
import { HazardField, HAZARDS, MAX_HAZARDS } from '../../src/logic/hazards';

test('Werte laut Plan', () => {
  expect(HAZARDS.saeure).toEqual({ radius: 2, dps: 15, ttl: 6 });
  expect(HAZARDS.brand).toEqual({ radius: 0.8, dps: 10, ttl: 4 });
});

test('Schaden summiert sich bei Überlappung, außerhalb 0, nach Ablauf 0', () => {
  const h = new HazardField();
  h.add('saeure', { x: 0, y: 0, z: 0 });
  h.add('brand', { x: 0.5, y: 0, z: 0 });
  expect(h.damageAt({ x: 0.3, y: 0, z: 0 })).toBe(25);
  expect(h.damageAt({ x: 5, y: 0, z: 0 })).toBe(0);
  h.update(4.1);
  expect(h.damageAt({ x: 0.3, y: 0, z: 0 })).toBe(15);
  h.update(2);
  expect(h.damageAt({ x: 0.3, y: 0, z: 0 })).toBe(0);
  expect(h.list).toEqual([]);
});

test('höchstens 40 Flächen, älteste fliegt raus', () => {
  const h = new HazardField();
  for (let i = 0; i < MAX_HAZARDS + 5; i++) h.add('brand', { x: i * 10, y: 0, z: 0 });
  expect(h.list.length).toBe(MAX_HAZARDS);
  expect(h.damageAt({ x: 0, y: 0, z: 0 })).toBe(0);
  expect(h.damageAt({ x: 440, y: 0, z: 0 })).toBe(10);
});
