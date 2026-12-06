import { test, expect } from 'vitest';
import { applyDeadzone, aimAssistPull, ACTIONS, DEFAULT_BINDINGS } from '../../src/logic/input-map';
import { InputManager } from '../../src/engine/input';

const deg = (d: number) => (d * Math.PI) / 180;
const dirAt = (angleDeg: number) => ({ x: Math.sin(deg(angleDeg)), y: 0, z: -Math.cos(deg(angleDeg)) });
const angleBetween = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => {
  const la = Math.hypot(a.x, a.y, a.z), lb = Math.hypot(b.x, b.y, b.z);
  return (Math.acos(Math.min(1, (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb))) * 180) / Math.PI;
};
const ev = (type: string, props: Record<string, unknown> = {}) => Object.assign(new Event(type), props);

test('Totzone: kleiner Ausschlag wird 0', () => {
  expect(applyDeadzone(0.1, 0)).toEqual([0, 0]);
});

test('Totzone: Vollausschlag bleibt 1', () => {
  expect(applyDeadzone(1, 0)).toEqual([1, 0]);
});

test('Totzone ist radial und skaliert stufenlos', () => {
  const [x, y] = applyDeadzone(0.4, 0.4);
  expect(x).toBeCloseTo(y);
  expect(x).toBeGreaterThan(0);
  expect(Math.hypot(...applyDeadzone(3, 4))).toBeCloseTo(1); // auf Länge 1 begrenzt
});

test('Zielhilfe zieht zu einem Ziel bei 4°', () => {
  const aim = dirAt(0);
  const target = dirAt(4);
  const out = aimAssistPull(aim, [target]);
  expect(angleBetween(out, target)).toBeLessThan(4);
  expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(1);
});

test('Zielhilfe lässt ein Ziel bei 10° unverändert', () => {
  const aim = dirAt(0);
  const out = aimAssistPull(aim, [dirAt(10)]);
  expect(angleBetween(out, aim)).toBeCloseTo(0, 5);
});

test('jede Aktion hat Tastatur- und Controller-Belegung', () => {
  for (const a of ACTIONS) {
    expect(typeof DEFAULT_BINDINGS.keyboard[a]).toBe('string');
    expect(typeof DEFAULT_BINDINGS.gamepad[a]).toBe('number');
  }
});

test('Prüfschwerpunkt 4: releaseAll lässt alle Tasten los', () => {
  const win = new EventTarget();
  const input = new InputManager({ target: win, getGamepads: () => [] });
  win.dispatchEvent(ev('keydown', { code: 'KeyW' }));
  win.dispatchEvent(ev('mousedown', { button: 0 }));
  input.update(1 / 60);
  expect(input.isDown('vor')).toBe(true);
  expect(input.isDown('schiessen')).toBe(true);
  input.releaseAll();
  for (const a of ACTIONS) expect(input.isDown(a)).toBe(false);
});

test('Prüfschwerpunkt 4: Fensterwechsel (blur) lässt los und meldet Pause', () => {
  const win = new EventTarget();
  const input = new InputManager({ target: win, getGamepads: () => [] });
  let paused = 0;
  input.onFocusLost(() => paused++);
  win.dispatchEvent(ev('keydown', { code: 'KeyD' }));
  win.dispatchEvent(ev('blur'));
  input.update(1 / 60);
  expect(input.isDown('rechts')).toBe(false);
  expect(paused).toBe(1);
});

test('Prüfschwerpunkt 4: Verlust des Pointer-Locks meldet Pause', () => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { pointerLockElement: {} as unknown });
  const input = new InputManager({ target: win, doc, getGamepads: () => [] });
  let paused = 0;
  input.onFocusLost(() => paused++);
  doc.dispatchEvent(ev('pointerlockchange')); // Lock erhalten
  doc.pointerLockElement = null;
  doc.dispatchEvent(ev('pointerlockchange')); // Lock verloren
  expect(paused).toBe(1);
});

test('Prüfschwerpunkt 3: Trennen des Controllers ruft onControllerLost', () => {
  const win = new EventTarget();
  const input = new InputManager({ target: win, getGamepads: () => [] });
  let lost = 0;
  input.onControllerLost(() => lost++);
  win.dispatchEvent(ev('gamepaddisconnected', { gamepad: { index: 0 } }));
  expect(lost).toBe(1);
});

test('Controller übernimmt ohne Neustart, sobald er wieder da ist', () => {
  const win = new EventTarget();
  let pads: unknown[] = [];
  const input = new InputManager({ target: win, getGamepads: () => pads as Gamepad[] });
  input.update(1 / 60);
  expect(input.isDown('springen')).toBe(false);
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, value: i === 0 ? 1 : 0 }));
  pads = [{ index: 0, connected: true, axes: [0, 0, 0, 0], buttons }];
  input.update(1 / 60);
  expect(input.isDown('springen')).toBe(true);
  expect(input.pressed('springen')).toBe(true);
  expect(input.device).toBe('controller');
  input.update(1 / 60);
  expect(input.pressed('springen')).toBe(false); // nur im ersten Frame
});

test('Tastatur-Bewegung ist normalisiert', () => {
  const win = new EventTarget();
  const input = new InputManager({ target: win, getGamepads: () => [] });
  win.dispatchEvent(ev('keydown', { code: 'KeyW' }));
  win.dispatchEvent(ev('keydown', { code: 'KeyD' }));
  input.update(1 / 60);
  const [x, y] = input.move();
  expect(Math.hypot(x, y)).toBeCloseTo(1);
  expect(x).toBeGreaterThan(0);
  expect(y).toBeGreaterThan(0);
});

test('Prüfung #11: nach releaseAll zählt ein noch gehaltener Controller-Knopf nicht als neuer Druck', () => {
  const win = new EventTarget();
  const btn = (on: boolean) => Array.from({ length: 17 }, (_, i) => ({ pressed: on && i === 0, value: on && i === 0 ? 1 : 0 }));
  let pads: unknown[] = [{ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: btn(true) }];
  const input = new InputManager({ target: win, getGamepads: () => pads as Gamepad[] });
  input.update(1 / 60);
  input.releaseAll(); // z. B. Menü mit A bestätigt
  input.update(1 / 60);
  expect(input.pressed('springen')).toBe(false);
  expect(input.isDown('springen')).toBe(false);
  pads = [{ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: btn(false) }];
  input.update(1 / 60);
  pads = [{ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: btn(true) }];
  input.update(1 / 60);
  expect(input.pressed('springen')).toBe(true);
});

test('Spieltest: kurzer Tastendruck zwischen zwei Bildern geht nicht verloren', () => {
  const win = new EventTarget();
  const input = new InputManager({ target: win, getGamepads: () => [] });
  input.update(1 / 60);
  win.dispatchEvent(ev('keydown', { code: 'Escape' }));
  win.dispatchEvent(ev('keyup', { code: 'Escape' }));
  win.dispatchEvent(ev('mousedown', { button: 0 }));
  win.dispatchEvent(ev('mouseup', { button: 0 }));
  input.update(1 / 60);
  expect(input.pressed('pause')).toBe(true);
  expect(input.pressed('schiessen')).toBe(true);
  input.update(1 / 60);
  expect(input.pressed('pause')).toBe(false);
});

test('Spieltest: ohne Maus-Fixierung dreht die Maus trotzdem, wenn lookWithoutLock an ist', () => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { pointerLockElement: null as unknown });
  const input = new InputManager({ target: win, doc, getGamepads: () => [] });
  win.dispatchEvent(ev('mousemove', { movementX: 50, movementY: 0 }));
  input.update(1 / 60);
  expect(input.look()[0]).toBe(0); // Standard: nur mit Fixierung
  input.lookWithoutLock = true;
  win.dispatchEvent(ev('mousemove', { movementX: 50, movementY: 0 }));
  input.update(1 / 60);
  expect(input.look()[0]).toBeGreaterThan(0);
});

test('Aktion „ansicht“: T und Back/Select, keine Doppelbelegung', () => {
  expect(DEFAULT_BINDINGS.keyboard.ansicht).toBe('KeyT');
  expect(DEFAULT_BINDINGS.gamepad.ansicht).toBe(8);
  const kb = Object.values(DEFAULT_BINDINGS.keyboard);
  const gp = Object.values(DEFAULT_BINDINGS.gamepad);
  expect(new Set(kb).size).toBe(kb.length);
  expect(new Set(gp).size).toBe(gp.length);
});
