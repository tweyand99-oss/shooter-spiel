import { test, expect } from 'vitest';
import { SHOULDER, shoulderOffset, clampCameraDistance } from '../../src/logic/third-person';

test('Versatz bei yaw 0 / pitch 0: hinten (+Z), rechts (+X), oben', () => {
  const o = shoulderOffset(0, 0, false);
  expect(o.z).toBeCloseTo(2.2);
  expect(o.x).toBeCloseTo(0.55);
  expect(o.y).toBeCloseTo(0.25);
});

test('Versatz dreht mit der Blickrichtung (yaw π/2 = Blick nach −X)', () => {
  const o = shoulderOffset(Math.PI / 2, 0, false);
  expect(o.x).toBeCloseTo(2.2);
  expect(o.z).toBeCloseTo(-0.55);
});

test('Blick nach oben → Kamera geht nach unten-hinten', () => {
  const o = shoulderOffset(0, 0.5, false);
  expect(o.y).toBeCloseTo(0.25 - Math.sin(0.5) * 2.2);
  expect(o.z).toBeCloseTo(Math.cos(0.5) * 2.2);
});

test('geduckt: Rückabstand 1,7', () => {
  const o = shoulderOffset(0, 0, true);
  expect(o.z).toBeCloseTo(SHOULDER.crouchBack);
});

test('Wand-Klemmung', () => {
  expect(clampCameraDistance(2.2, null)).toBe(2.2);
  expect(clampCameraDistance(2.2, 1.0)).toBeCloseTo(0.8);
  expect(clampCameraDistance(2.2, 0.4)).toBeCloseTo(0.2); // Wand näher als 0,5 m: nicht auf 0,3 aufrunden
  expect(clampCameraDistance(2.2, 0.1)).toBeCloseTo(0.05);
  expect(clampCameraDistance(2.2, 5)).toBe(2.2);
});
