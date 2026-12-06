import { test, expect } from 'vitest';
import { Spring3 } from '../../src/logic/spring';

const len = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);

test('konstante Beschleunigung → Auslenkung pendelt sich ein, bleibt ≤ 4 cm, zeigt entgegen der Beschleunigung', () => {
  const s = new Spring3();
  let o = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 600; i++) o = s.update(1 / 60, { x: 0, y: 0, z: 3 });
  expect(len(o)).toBeLessThanOrEqual(0.04);
  expect(o.z).toBeLessThan(0);
  const o2 = s.update(1 / 60, { x: 0, y: 0, z: 3 });
  expect(Math.abs(o2.z - o.z)).toBeLessThan(1e-4);
});

test('Prüfschwerpunkt 5: riesiges dt bleibt endlich und begrenzt', () => {
  const s = new Spring3();
  const o = s.update(5, { x: 200, y: -300, z: 50 });
  expect(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z)).toBe(true);
  expect(len(o)).toBeLessThanOrEqual(0.04 + 1e-9);
});

test('ohne Beschleunigung kommt die Feder nach 2 s zur Ruhe', () => {
  const s = new Spring3();
  for (let i = 0; i < 10; i++) s.update(1 / 60, { x: 20, y: 0, z: 0 });
  let o = { x: 1, y: 1, z: 1 };
  for (let i = 0; i < 120; i++) o = s.update(1 / 60, { x: 0, y: 0, z: 0 });
  expect(len(o)).toBeLessThan(0.001);
});
