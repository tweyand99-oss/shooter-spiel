import { PERK_EFFECT } from '../../src/logic/perks';
import { test, expect } from 'vitest';
import { DownState, DOWN, allDown, downPenalty, respawnWeapons, MoneyRequests, REQUEST_SEC } from '../../src/logic/down';

test('Zu Boden: 5 % Punkte weg (abgerundet)', () => {
  expect(downPenalty(1234)).toBe(61);
  expect(downPenalty(0)).toBe(0);
});

test('Ausbluten nach 45 s ohne Hilfe', () => {
  const d = new DownState();
  d.goDown(false);
  expect(d.tick(44, false)).toBeNull();
  expect(d.bleedFrac).toBeCloseTo(44 / 45);
  expect(d.tick(1.01, false)).toBe('ausgeblutet');
  expect(d.state).toBe('tot');
});

test('Wiederbeleben: 1,5 s E halten; Loslassen setzt zurück; Uhr steht dabei', () => {
  const d = new DownState();
  d.goDown(false);
  d.tick(10, false);
  d.tick(1, true);
  expect(d.revive).toBeCloseTo(2 / 3);
  d.tick(0.1, false); // losgelassen
  expect(d.revive).toBe(0);
  expect(d.bleedLeft).toBeCloseTo(DOWN.bleedSec - 10.1);
  expect(d.tick(1.4, true)).toBeNull();
  expect(d.tick(0.2, true)).toBe('wiederbelebt');
  expect(d.state).toBe('lebt');
});

test('Perk-Wiederbeleben in 0,75 s', () => {
  const d = new DownState();
  d.goDown(false);
  expect(d.tick(0.7, true, PERK_EFFECT.reviveSec)).toBeNull();
  expect(d.tick(0.1, true, PERK_EFFECT.reviveSec)).toBe('wiederbelebt');
});

test('Allein: einmal kostenlos nach 5 s selbst aufstehen, danach Spielende', () => {
  const d = new DownState();
  d.selfRevives = 1;
  d.goDown(true);
  expect(allDown([d])).toBe(false); // steht gleich wieder auf
  expect(d.tick(4.9, false)).toBeNull();
  expect(d.tick(0.2, false)).toBe('selbst');
  expect(d.selfRevives).toBe(0);
  d.goDown(true);
  expect(d.selfLeft).toBeNull();
  expect(allDown([d])).toBe(true);
});

test('Spielende im Koop erst, wenn beide liegen oder tot sind', () => {
  const a = new DownState(), b = new DownState();
  a.goDown(false);
  expect(allDown([a, b])).toBe(false);
  b.goDown(false);
  expect(allDown([a, b])).toBe(true);
  b.standUp();
  a.tick(46, false);
  expect(allDown([a, b])).toBe(false);
});

test('Nach dem Ausbluten: nur neue Pistole und die Wunderwaffe', () => {
  const isW = (id: string) => id === 'blitzspule';
  const fresh = () => ({ id: 'pistole', neu: true });
  expect(respawnWeapons([{ id: 'pistole', neu: false }, { id: 'blitzspule', neu: false }], isW, fresh)).toEqual([{ id: 'pistole', neu: true }, { id: 'blitzspule', neu: false }]);
  expect(respawnWeapons([{ id: 'smg', neu: false }, { id: 'kettensaege', neu: false }], isW, fresh)).toEqual([{ id: 'pistole', neu: true }]);
});

test('Geld-Anfrage: Fehlbetrag, nur der Gefragte bestätigt, verfällt nach 15 s', () => {
  const m = new MoneyRequests();
  m.ask(1, 0, 449.5, 'Wespe', 10);
  expect(m.pendingFor(1, 11)).toBeNull();
  expect(m.pendingFor(0, 11)).toMatchObject({ from: 1, amount: 450, what: 'Wespe' });
  expect(m.accept(0, 300, 11)).toBeNull(); // zu wenig
  expect(m.accept(0, 500, 11)).toMatchObject({ from: 1, amount: 450 });
  expect(m.pendingFor(0, 11)).toBeNull();
  m.ask(1, 0, 100, 'Tür', 20);
  expect(m.pendingFor(0, 20 + REQUEST_SEC + 0.1)).toBeNull();
  expect(m.ask(0, 0, 10, 'x', 0)).toBeNull();
});
