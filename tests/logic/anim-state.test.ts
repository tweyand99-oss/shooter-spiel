import { test, expect } from 'vitest';
import { chooseAnim } from '../../src/logic/anim-state';

const base = { speed: 0, crouched: false, grounded: true, vy: 0, sprint: false, aiming: false, reloading: false, shotAgo: 99, dead: false, armed: true };

test('Grundbewegung nach Geschwindigkeit', () => {
  expect(chooseAnim({ ...base, speed: 0.2 }).base).toBe('Idle_Loop');
  expect(chooseAnim({ ...base, speed: 2 }).base).toBe('Walk_Loop');
  expect(chooseAnim({ ...base, speed: 3.5 }).base).toBe('Jog_Fwd_Loop');
  expect(chooseAnim({ ...base, speed: 3.5, sprint: true }).base).toBe('Jog_Fwd_Loop');
  expect(chooseAnim({ ...base, speed: 5, sprint: true }).base).toBe('Sprint_Loop');
});

test('geduckt und in der Luft', () => {
  expect(chooseAnim({ ...base, crouched: true }).base).toBe('Crouch_Idle_Loop');
  expect(chooseAnim({ ...base, crouched: true, speed: 1 }).base).toBe('Crouch_Fwd_Loop');
  expect(chooseAnim({ ...base, grounded: false, vy: 2 }).base).toBe('Jump_Start');
  expect(chooseAnim({ ...base, grounded: false, vy: -1 }).base).toBe('Jump_Loop');
});

test('Oberkörper: Nachladen > Schuss > Zielen > bewaffnet', () => {
  expect(chooseAnim({ ...base, reloading: true, aiming: true, shotAgo: 0 }).upper).toBe('Pistol_Reload');
  expect(chooseAnim({ ...base, aiming: true, shotAgo: 0.1 }).upper).toBe('Pistol_Shoot');
  expect(chooseAnim({ ...base, aiming: true }).upper).toBe('Pistol_Aim_Neutral');
  expect(chooseAnim({ ...base }).upper).toBe('Pistol_Idle_Loop');
  expect(chooseAnim({ ...base, armed: false }).upper).toBeNull();
});

test('tot schlägt alles', () => {
  expect(chooseAnim({ ...base, dead: true, speed: 5, sprint: true, reloading: true })).toEqual({ base: 'Death01', upper: null });
});
