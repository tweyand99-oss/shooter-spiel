import { test, expect } from 'vitest';
import { AutoQuality, QUALITY_PRESETS } from '../../src/logic/quality';

test('stuft nach 3 s unter 50 FPS herunter', () => {
  const q = new AutoQuality('hoch');
  for (let t = 0; t < 3.1; t += 0.1) q.update(40, 0.1);
  expect(q.update(40, 0.1)).toBe('mittel');
});

test('stuft nach 10 s über 58 FPS wieder hoch', () => {
  const q = new AutoQuality('niedrig');
  for (let t = 0; t < 10.1; t += 0.1) q.update(60, 0.1);
  expect(q.update(60, 0.1)).toBe('mittel');
});

test('springt bei kurzem Einbruch (1 s) nicht', () => {
  const q = new AutoQuality('mittel');
  for (let t = 0; t < 1; t += 0.1) q.update(30, 0.1);
  expect(q.update(60, 0.1)).toBe('mittel');
});

test('höchstens ein Stufenwechsel alle 3 s', () => {
  const q = new AutoQuality('hoch');
  let changes = 0;
  let last = 'hoch';
  for (let t = 0; t < 5; t += 0.1) {
    const l = q.update(20, 0.1);
    if (l !== last) { changes++; last = l; }
  }
  // nach 3 s → mittel; die nächste Abstufung frühestens 3 s danach (t ≥ 6 s)
  expect(changes).toBe(1);
  expect(last).toBe('mittel');
});

test('bleibt an den Grenzen (niedrig/hoch) stehen', () => {
  const lo = new AutoQuality('niedrig');
  for (let t = 0; t < 20; t += 0.1) lo.update(10, 0.1);
  expect(lo.update(10, 0.1)).toBe('niedrig');
  const hi = new AutoQuality('hoch');
  for (let t = 0; t < 20; t += 0.1) hi.update(120, 0.1);
  expect(hi.update(120, 0.1)).toBe('hoch');
});

test('Voreinstellungen entsprechen dem Plan', () => {
  expect(QUALITY_PRESETS.niedrig).toEqual({ pixelRatio: 0.75, shadows: false, shadowMapSize: 0, drawDistance: 60, maxDecals: 20, bloom: false });
  expect(QUALITY_PRESETS.mittel).toEqual({ pixelRatio: 1.0, shadows: true, shadowMapSize: 512, drawDistance: 90, maxDecals: 60, bloom: false });
  expect(QUALITY_PRESETS.hoch).toEqual({ pixelRatio: 1.0, shadows: true, shadowMapSize: 1024, drawDistance: 120, maxDecals: 150, bloom: true });
});

test('Prüfung #8: eine Stufe, die schon gescheitert ist, wird nicht ständig neu versucht', () => {
  const q = new AutoQuality('niedrig');
  // niedrig läuft flüssig → nach 10 s hoch auf mittel
  for (let t = 0; t < 10.2; t += 0.1) q.update(60, 0.1);
  expect(q.current).toBe('mittel');
  // mittel ruckelt → nach 3 s zurück auf niedrig
  for (let t = 0; t < 3.2; t += 0.1) q.update(40, 0.1);
  expect(q.current).toBe('niedrig');
  // niedrig wieder flüssig: in der nächsten Minute kein erneuter Versuch
  let changes = 0;
  let last = q.current;
  for (let t = 0; t < 60; t += 0.1) { const l = q.update(60, 0.1); if (l !== last) { changes++; last = l; } }
  expect(changes).toBe(0);
});
