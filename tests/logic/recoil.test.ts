import { test, expect } from 'vitest';
import { recoilKick, RecoilState, RECOIL, RECOIL_RECOVER } from '../../src/logic/recoil';

test('Schrot schlägt stärker als MP, Zielen dämpft', () => {
  const mp = recoilKick('mp', false, () => 0.5)[0];
  expect(recoilKick('schrot', false, () => 0.5)[0]).toBeGreaterThan(mp * 4);
  expect(recoilKick('mp', true, () => 0.5)[0]).toBeLessThan(mp);
  expect(mp).toBeCloseTo((RECOIL.mp * Math.PI) / 180);
});

test('seitlich zufällig in beide Richtungen', () => {
  expect(recoilKick('mp', false, () => 0)[1]).toBeLessThan(0);
  expect(recoilKick('mp', false, () => 1)[1]).toBeGreaterThan(0);
});

test('Rückstellung bringt 70 % zurück, nicht mehr', () => {
  const r = new RecoilState();
  r.add(0.1);
  let back = 0;
  for (let i = 0; i < 120; i++) back += r.tick(1 / 60);
  expect(back).toBeCloseTo(0.1 * RECOIL_RECOVER, 3);
});
