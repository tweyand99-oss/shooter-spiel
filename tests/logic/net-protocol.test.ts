import { test, expect } from 'vitest';
import { encode, decode, makeRoomCode, ROOM_ALPHABET, packActions, unpackActions, SnapshotInterpolator, TickFilter, resolveHeld, packMods, unpackMods, type NetMsg } from '../../src/logic/net-protocol';

// nur in float32 exakt darstellbare Werte, damit Gleichheit gilt
const input: NetMsg = { t: 'input', seq: 77, move: [0.5, -1], look: [1.25, -0.5], actions: 0b1010, pressed: 0b10, p: [1.5, 0, -3.25], crouched: true };
const snap: NetMsg = {
  t: 'snap', tick: 1234, round: 7, roundPause: false, gameOver: false,
  players: [
    { p: [1, 0, 2], yaw: 0.5, pitch: -0.25, hp: 87.5, crouched: false, weapons: ['pistole', 'smg', 'zwilling'], held: 0, ammo: 7, reserve: Infinity, mods: [0, packMods(3, 4, true), 0], ammoTypes: [0, 3, 0], vest: 2, vestDur: 150, life: 1, bleed: 32, revive: 40, perks: 0b100100001, idx: 0 },
    { p: [-2, 0.5, 4], yaw: 3, pitch: 0, hp: 100, crouched: true, weapons: ['lavawerfer', 'blitzspule'], held: 0, ammo: 6, reserve: 30, mods: [0, 0], ammoTypes: [0, 0], vest: 0, vestDur: 0, life: 0, bleed: 0, revive: 0, perks: 0, idx: 3 },
  ],
  zombies: [{ id: 3, p: [10.5, 0, -2], s: 4, hp: 150, k: 4, a: 3 }, { id: 9, p: [-1, 0, 0.25], s: 1, hp: 32.5, k: 7, a: 0 }],
  points: [1450, 0, 0, 990],
  roundType: 3,
  doubleLeft: 12.5,
};
const ev: NetMsg = { t: 'event', kind: 'kiste', data: { state: 'angebot', weapon: 'smg' } };
const bye: NetMsg = { t: 'bye' };

test.each([['input', input], ['snap', snap], ['event', ev], ['bye', bye]])('decode(encode(m)) = m für %s', (_n, m) => {
  expect(decode(encode(m))).toEqual(m);
});

test('Schnappschuss mit 24 Zombies ist kleiner als 1.200 Byte', () => {
  const zombies = Array.from({ length: 24 }, (_, i) => ({ id: i + 1, p: [i, 0, -i] as [number, number, number], s: 4, hp: 2000, k: 4, a: 3 }));
  const size = encode({ ...(snap as Extract<NetMsg, { t: 'snap' }>), zombies }).byteLength;
  expect(size).toBeLessThan(1200);
});

test('Raumcode: 5 Zeichen ohne I, O, 0, 1', () => {
  expect(ROOM_ALPHABET).not.toMatch(/[IO01]/);
  for (let i = 0; i < 200; i++) expect(makeRoomCode()).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
});

test('Aktionen als Bitmaske', () => {
  const m = packActions((a) => a === 'schiessen' || a === 'vor');
  const set = unpackActions(m);
  expect(set.has('schiessen')).toBe(true);
  expect(set.has('vor')).toBe(true);
  expect(set.size).toBe(2);
});

test('Interpolation mit Verzögerung zwischen zwei Schnappschüssen', () => {
  const ip = new SnapshotInterpolator(0.1);
  ip.push(1.0, [{ id: 1, p: [0, 0, 0], s: 4, hp: 100, k: 0, a: 0 }]);
  ip.push(1.05, [{ id: 1, p: [1, 0, 0], s: 4, hp: 100, k: 0, a: 0 }]);
  const m = ip.sample(1.125); // Darstellungszeit 1.025 → Mitte
  expect(m.get(1)!.p[0]).toBeCloseTo(0.5);
});

test('Prüfung #6: veraltete Schnappschüsse werden verworfen', () => {
  const f = new TickFilter();
  expect(f.accept(5)).toBe(true);
  expect(f.accept(7)).toBe(true);
  expect(f.accept(6)).toBe(false);
  expect(f.accept(7)).toBe(false);
  expect(f.accept(8)).toBe(true);
});

test('Prüfung #7: gehaltene Waffe vom Host wird kurz nach eigenem Wechsel ignoriert', () => {
  expect(resolveHeld(1, 0, 10.0, 10.3)).toBe(1); // eigener Wechsel vor < 300 ms → lokal bleibt
  expect(resolveHeld(1, 0, 10.4, 10.3)).toBe(0); // danach gilt der Host
});

test('Waffen-Zusatz: Aufrüstung, Seltenheit, Presse in einem Byte', () => {
  expect(unpackMods(packMods(3, 4, true))).toEqual({ upgrade: 3, rarity: 4, inPress: true });
  expect(unpackMods(packMods(1, 0, false))).toEqual({ upgrade: 1, rarity: 0, inPress: false });
});
