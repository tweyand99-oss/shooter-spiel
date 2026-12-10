import { test, expect } from 'vitest';
import { WEAPONS, WEAPON_IDS, CLASS_MAIN, KILL_TARGETS, KILL_TARGET_ROUNDS, headshotsToKill, falloffFactor, betterZone, computeDamage } from '../../src/logic/weapons';
import { zombieHealth } from '../../src/logic/rounds';

// Strahler und Wirbel haben keine „Schüsse bis Kill“ (Dauerschaden bzw. Sog) – nicht in der Kurve.
// Stations-Waffen werden über Schaden je Sekunde verglichen (eigener Test unten).
const CURVE_WEAPONS = WEAPON_IDS.filter((id) => !WEAPONS[id].station && WEAPONS[id].mode !== 'kegel' && WEAPONS[id].mode !== 'wirbel');

test.each(CURVE_WEAPONS)('Zielkurve: %s', (id) => {
  const st = WEAPONS[id];
  const tol = CLASS_MAIN[st.class] === id ? 1 : 2;
  KILL_TARGET_ROUNDS.forEach((round, i) => {
    const [min, max] = KILL_TARGETS[st.class][i];
    const n = headshotsToKill(id, zombieHealth(round));
    expect(n, `${id} Runde ${round}: ${n} (Ziel ${min}–${max} ±${tol})`).toBeGreaterThanOrEqual(Math.max(1, min - tol));
    expect(n, `${id} Runde ${round}: ${n} (Ziel ${min}–${max} ±${tol})`).toBeLessThanOrEqual(max + tol);
  });
});

test('realistische Reihenfolge: Scharfschütze > Gewehr > MP > Pistole (Kopfschaden je Schuss)', () => {
  const head = (id: keyof typeof WEAPONS) => computeDamage(WEAPONS[id].damage, 'kopf', 1, WEAPONS[id].headMul);
  expect(head('langer_atem')).toBeGreaterThan(head('hammerschlag'));
  expect(head('hammerschlag')).toBeGreaterThan(head('sturmgewehr'));
  expect(head('sturmgewehr')).toBeGreaterThan(head('smg'));
  expect(head('smg')).toBeGreaterThan(head('pistole'));
  expect(headshotsToKill('langer_atem', zombieHealth(15))).toBe(1);
});

test('F1: in Runde 1 reichen mit jeder Kurvenwaffe höchstens 2 Kopfschüsse', () => {
  for (const id of CURVE_WEAPONS) expect(headshotsToKill(id, zombieHealth(1)), id).toBeLessThanOrEqual(2);
});

test('Trefferzonen nach Design', () => {
  expect(computeDamage(100, 'kopf')).toBe(250);
  expect(computeDamage(100, 'brust')).toBe(120);
  expect(computeDamage(100, 'bauch')).toBe(100);
  expect(computeDamage(100, 'arm')).toBe(60);
  expect(computeDamage(100, 'bein')).toBe(50);
  expect(betterZone('arm', 'kopf')).toBe('kopf');
  expect(betterZone('brust', 'bein')).toBe('brust');
});

test('Reichweite: voll bis R1, linear bis Mindestanteil, Scharfschütze ohne Abfall', () => {
  expect(falloffFactor('pistole', 10)).toBe(1);
  expect(falloffFactor('pistole', 21)).toBeCloseTo(0.75);
  expect(falloffFactor('pistole', 80)).toBe(0.5);
  expect(falloffFactor('schrot', 18)).toBe(0.1);
  expect(falloffFactor('scharf', 200)).toBe(1);
  expect(falloffFactor('wunder', 200)).toBe(1);
});

test('Stations-Waffen sind etwa gleich stark (Schaden je Sekunde auf ein Ziel innerhalb ±40 %)', () => {
  const ids = WEAPON_IDS.filter((id) => WEAPONS[id].station);
  expect(ids).toHaveLength(5);
  const dps = ids.map((id) => {
    const st = WEAPONS[id];
    const cycle = 60 / st.rpm + (st.charge ?? 0);
    return st.damage * st.pellets / cycle;
  });
  const mean = dps.reduce((a, b) => a + b, 0) / dps.length;
  for (const [i, d] of dps.entries()) expect(Math.abs(d - mean) / mean, ids[i]).toBeLessThan(0.4);
});
