import { test, expect } from 'vitest';
import { HANDLING, stepAim, sprintReady } from '../../src/logic/handling';

test('Anlegen dauert je Klasse (MP 210 ms), Loslassen geht genauso zurück', () => {
  let t = 0;
  for (let i = 0; i < 10; i++) t = stepAim(t, true, HANDLING.mp.adsMs, 0.01);
  expect(t).toBeCloseTo(100 / 210);
  for (let i = 0; i < 30; i++) t = stepAim(t, true, HANDLING.mp.adsMs, 0.01);
  expect(t).toBe(1);
  expect(stepAim(1, false, 0, 0.01)).toBe(0);
  expect(stepAim(0, true, 0, 0.01)).toBe(1);
});

test('Sprint-zu-Schuss: MP 130 ms, Sturmgewehr 180 ms, Spezial ohne', () => {
  expect(sprintReady('mp', 0.12)).toBe(false);
  expect(sprintReady('mp', 0.13)).toBe(true);
  expect(sprintReady('gewehr', 0.15)).toBe(false);
  expect(sprintReady('spezial', 0)).toBe(true);
});

test('LMG langsamer als Sturmgewehr langsamer als MP', () => {
  expect(HANDLING.lmg.walk).toBeLessThan(HANDLING.gewehr.walk);
  expect(HANDLING.gewehr.walk).toBeLessThan(HANDLING.mp.walk);
  expect(HANDLING.lmg.sprint).toBeLessThan(HANDLING.mp.sprint);
});

test('BO7-Handhabung je Waffe hat Vorrang vor der Klasse', async () => {
  const { WEAPONS } = await import('../../src/logic/weapons');
  const { handlingOf, BASE_WALK } = await import('../../src/logic/handling');
  const h = handlingOf(WEAPONS.langer_atem);
  expect(h.adsMs).toBe(510);
  expect(h.walk).toBeCloseTo(4.8 / BASE_WALK);
  expect(handlingOf(WEAPONS.zwilling)).toEqual(HANDLING.schrot); // ohne Vorbild: Klasse
});
