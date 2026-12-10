import { test, expect } from 'vitest';
import { Stamina, STAMINA } from '../../src/logic/stamina';

const run = (s: Stamina, sec: number, sprint: boolean, factor = 1) => {
  for (let t = 0; t < sec - 1e-9; t += 0.01) s.tick(0.01, sprint, factor);
};

test('4 s Sprint leeren die Ausdauer, danach kein Sprint bis 30 %', () => {
  const s = new Stamina();
  run(s, 3.9, true);
  expect(s.canSprint).toBe(true);
  run(s, 0.2, true);
  expect(s.value).toBe(0);
  expect(s.canSprint).toBe(false);
  run(s, STAMINA.regenDelay + 0.5, false); // 0,5 s Auffüllen = 25 %
  expect(s.canSprint).toBe(false);
  run(s, 0.2, false);
  expect(s.canSprint).toBe(true);
});

test('nach 2 s Auffüllen (plus Pause) wieder voll', () => {
  const s = new Stamina();
  run(s, 4.1, true);
  run(s, STAMINA.regenDelay + 2.05, false);
  expect(s.value).toBe(1);
});

test('Perk Ausdauer verdoppelt die Sprintdauer', () => {
  const s = new Stamina();
  run(s, 7.9, true, STAMINA.perkFactor);
  expect(s.canSprint).toBe(true);
  run(s, 0.2, true, STAMINA.perkFactor);
  expect(s.canSprint).toBe(false);
});
