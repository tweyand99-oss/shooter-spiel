import { test, expect } from 'vitest';
// @ts-expect-error Node-Modul, im Projekt gibt es keine Node-Typen
import { existsSync } from 'node:fs';
import { FIGURES } from '../../src/engine/figures';
import { FIGURE_IDS } from '../../src/logic/figure-ids';

test('Figurenliste passt zu den erlaubten IDs, Dateien liegen bereit', () => {
  expect(FIGURES.map((f) => f.id)).toEqual([...FIGURE_IDS]);
  for (const f of FIGURES) if (f.file) expect(existsSync(`public/assets/figuren/${f.file}`)).toBe(true);
  expect(FIGURES.filter((f) => f.file).every((f) => !!f.credit)).toBe(true);
});
