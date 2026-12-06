import { test, expect } from 'vitest';
import { loadSettings, saveSettings, DEFAULT_SETTINGS, memoryStore, type KVStore } from '../../src/logic/settings';

test('Standardwerte laut Plan', () => {
  expect(DEFAULT_SETTINGS.quality).toBe('auto');
  expect(DEFAULT_SETTINGS.musicVol).toBe(0.5);
  expect(DEFAULT_SETTINGS.sfxVol).toBe(0.8);
  expect(DEFAULT_SETTINGS.aimAssist).toBe(true);
});

test('Prüfschwerpunkt 5: leerer Speicher → Standardwerte', async () => {
  expect(await loadSettings(memoryStore())).toEqual(DEFAULT_SETTINGS);
});

test('Prüfschwerpunkt 5: kaputter Eintrag → Standardwerte ohne Fehler', async () => {
  expect(await loadSettings(memoryStore({ einstellungen: '{kaputt' }))).toEqual(DEFAULT_SETTINGS);
  expect(await loadSettings(memoryStore({ einstellungen: '42' }))).toEqual(DEFAULT_SETTINGS);
  expect(await loadSettings(memoryStore({ einstellungen: 'null' }))).toEqual(DEFAULT_SETTINGS);
});

test('Prüfschwerpunkt 5: Speicher wirft beim Lesen → Standardwerte', async () => {
  const broken: KVStore = { get: () => Promise.reject(new Error('IndexedDB weg')), set: () => Promise.resolve() };
  expect(await loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
});

test('fehlende neue Felder werden ergänzt, falsche Typen ersetzt', async () => {
  const s = await loadSettings(memoryStore({ einstellungen: JSON.stringify({ musicVol: 0.1, sfxVol: 'laut', quality: 'ultra' }) }));
  expect(s.musicVol).toBe(0.1);
  expect(s.sfxVol).toBe(DEFAULT_SETTINGS.sfxVol);
  expect(s.quality).toBe('auto');
  expect(s.bindings).toEqual(DEFAULT_SETTINGS.bindings);
});

test('Belegungen: einzelne fehlende Aktionen kommen aus dem Standard', async () => {
  const s = await loadSettings(memoryStore({ einstellungen: JSON.stringify({ bindings: { keyboard: { vor: 'ArrowUp' } } }) }));
  expect(s.bindings.keyboard.vor).toBe('ArrowUp');
  expect(s.bindings.keyboard.zurueck).toBe('KeyS');
  expect(s.bindings.gamepad.springen).toBe(0);
});

test('Speichern und wieder laden', async () => {
  const store = memoryStore();
  await saveSettings({ ...DEFAULT_SETTINGS, invertY: true, sensMouse: 0.003 }, store);
  const s = await loadSettings(store);
  expect(s.invertY).toBe(true);
  expect(s.sensMouse).toBe(0.003);
});

test('Figur: gespeicherte Wahl bleibt, unbekannte wird „standard“', async () => {
  const st = memoryStore();
  await saveSettings({ ...DEFAULT_SETTINGS, figur: 'ofelia' }, st);
  expect((await loadSettings(st)).figur).toBe('ofelia');
  const st2 = memoryStore({ einstellungen: JSON.stringify({ ...DEFAULT_SETTINGS, figur: '<script>' }) });
  expect((await loadSettings(st2)).figur).toBe('standard');
  const st3 = memoryStore({ einstellungen: JSON.stringify({ quality: 'mittel' }) });
  expect((await loadSettings(st3)).figur).toBe('standard');
});

test('Ansicht: Standard ego, gespeicherte Wahl bleibt, Unsinn → ego', async () => {
  expect(DEFAULT_SETTINGS.ansicht).toBe('ego');
  expect((await loadSettings(memoryStore({ einstellungen: JSON.stringify({ figur: 'ofelia' }) }))).ansicht).toBe('ego');
  expect((await loadSettings(memoryStore({ einstellungen: JSON.stringify({ ansicht: 'xyz' }) }))).ansicht).toBe('ego');
  const st = memoryStore();
  await saveSettings({ ...DEFAULT_SETTINGS, ansicht: 'schulter' }, st);
  expect((await loadSettings(st)).ansicht).toBe('schulter');
});

test('Ansicht: alte Belegung ohne „ansicht“ bekommt T / Knopf 8', async () => {
  const s = await loadSettings(memoryStore({ einstellungen: JSON.stringify({ bindings: { keyboard: { vor: 'ArrowUp' }, gamepad: { springen: 1 } } }) }));
  expect(s.bindings.keyboard.ansicht).toBe('KeyT');
  expect(s.bindings.gamepad.ansicht).toBe(8);
});
