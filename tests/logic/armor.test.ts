import { test, expect } from 'vitest';
import { applyArmorHit, newArmor } from '../../src/logic/armor';

test('Rüstung wächst mit der Runde', () => {
  expect(newArmor(10)).toEqual({ helm: 550, weste: 800 });
});

test('Helm hält: kein Schaden aufs Leben', () => {
  const a = { helm: 300, weste: 400 };
  expect(applyArmorHit(a, 'kopf', 80)).toEqual({ hpDamage: 0, broke: null });
  expect(a.helm).toBe(220);
});

test('Helm bricht: Überschuss geht aufs Leben', () => {
  const a = { helm: 220, weste: 400 };
  expect(applyArmorHit(a, 'kopf', 250)).toEqual({ hpDamage: 30, broke: 'helm' });
  expect(a.helm).toBe(0);
  expect(applyArmorHit(a, 'kopf', 50)).toEqual({ hpDamage: 50, broke: null });
});

test('Weste schützt den Körper, Glieder immer ungeschützt', () => {
  const a = { helm: 100, weste: 100 };
  expect(applyArmorHit(a, 'koerper', 60).hpDamage).toBe(0);
  expect(applyArmorHit(a, 'glied', 60)).toEqual({ hpDamage: 60, broke: null });
  expect(a).toEqual({ helm: 100, weste: 40 });
});
