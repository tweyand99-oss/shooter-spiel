import { test, expect } from 'vitest';
import { VoicePool, pickVoice, voiceFiles, nextIdleDelay, VOICE, type VoiceCat } from '../../src/logic/zombie-voice';
import { ZOMBIE_KINDS } from '../../src/logic/zombie-types';

test('jede Zombie-Art hat für jeden Anlass mindestens 3 Varianten', () => {
  for (const k of ZOMBIE_KINDS) {
    for (const c of ['idle', 'angriff', 'schmerz', 'tod'] as VoiceCat[]) {
      expect(voiceFiles(k, c).length, `${k}/${c}`).toBeGreaterThanOrEqual(3);
      for (const f of voiceFiles(k, c)) expect(f.startsWith(`${k}_${c}_`)).toBe(true);
    }
  }
});

test('Tonhöhe ±12 %, nicht zweimal dieselbe Datei hintereinander', () => {
  expect(pickVoice('normal', 'tod', () => 0).rate).toBeCloseTo(0.88);
  expect(pickVoice('normal', 'tod', () => 0.9999).rate).toBeCloseTo(1.12, 3);
  const first = pickVoice('hund', 'angriff', () => 0).file;
  expect(pickVoice('hund', 'angriff', () => 0, first).file).not.toBe(first);
  expect(nextIdleDelay(() => 0)).toBe(VOICE.idleMin);
});

test('höchstens 6 Stimmen; Tod verdrängt das entfernteste Stöhnen, Stöhnen weit weg wird abgelehnt', () => {
  const p = new VoicePool();
  for (let i = 0; i < 6; i++) expect(p.request('idle', 5 + i, 0, 2)).not.toBeNull();
  expect(p.active).toHaveLength(6);
  expect(p.request('idle', 20, 0, 2)).toBeNull(); // weiter weg als alle → nicht wichtiger
  const r = p.request('tod', 30, 0, 1);
  expect(r?.stop).toBe(6); // das Stöhnen in 10 m
  expect(p.active).toHaveLength(6);
  const near = p.request('idle', 1, 0, 2);
  expect(near?.stop).toBe(5); // nächstes Stöhnen verdrängt das entfernteste Stöhnen
});

test('abgelaufene Stimmen machen Platz', () => {
  const p = new VoicePool(2);
  p.request('idle', 1, 0, 1);
  p.request('idle', 1, 0, 1);
  expect(p.request('idle', 9, 0.5, 1)).toBeNull();
  expect(p.request('idle', 9, 1.1, 1)?.stop).toBeNull();
});
