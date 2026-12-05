import { ACTIONS, DEFAULT_BINDINGS, applyDeadzone, type Action, type PlayerInput } from '../logic/input-map';

type Bindings = typeof DEFAULT_BINDINGS;

export interface InputOptions {
  /** Empfängt Tastatur-, Maus-, Fokus- und Gamepad-Ereignisse (im Spiel: window). */
  target: EventTarget;
  /** Für Pointer-Lock-Ereignisse (im Spiel: document). */
  doc?: EventTarget & { pointerLockElement: unknown };
  getGamepads?: () => (Gamepad | null)[];
  bindings?: Bindings;
  /** Bogenmaß pro Mauspixel. */
  sensMouse?: number;
  /** Bogenmaß pro Sekunde bei vollem Stick-Ausschlag. */
  sensPad?: number;
  invertY?: boolean;
}

const TRIGGER_THRESHOLD = 0.5;

/** Fasst Maus/Tastatur und Controller zu Aktionen zusammen. update() einmal pro Frame aufrufen. */
export class InputManager implements PlayerInput {
  device: 'maus' | 'controller' = 'maus';
  bindings: Bindings;
  sensMouse: number;
  sensPad: number;
  invertY: boolean;

  private keys = new Set<string>();
  /** Seit dem letzten Bild gedrückt (auch wenn schon wieder losgelassen) – kurze Tipper gehen so nicht verloren. */
  private tapped = new Set<string>();
  /** Ohne Maus-Fixierung trotzdem mit der Maus umsehen (z. B. wenn das Fenster das Einfangen verbietet). */
  lookWithoutLock = false;
  private mouseDX = 0;
  private mouseDY = 0;
  private wheelPulse = false;
  private down = new Set<Action>();
  private prevDown = new Set<Action>();
  private lookOut: [number, number] = [0, 0];
  private moveOut: [number, number] = [0, 0];
  private pad: Gamepad | null = null;
  private padIndex: number | null = null;
  private hadLock = false;
  /** Nach releaseAll: Controller-Knöpfe, die erst losgelassen werden müssen. */
  private padSuppressed = new Set<number>();
  private suppressPending = false;
  private lostCbs: (() => void)[] = [];
  private connCbs: (() => void)[] = [];
  private focusCbs: (() => void)[] = [];
  private readonly getGamepads: () => (Gamepad | null)[];
  private readonly doc?: InputOptions['doc'];

  constructor(opts: InputOptions) {
    this.bindings = opts.bindings ?? DEFAULT_BINDINGS;
    this.sensMouse = opts.sensMouse ?? 0.0022;
    this.sensPad = opts.sensPad ?? 3.0;
    this.invertY = opts.invertY ?? false;
    this.doc = opts.doc;
    this.getGamepads = opts.getGamepads
      ?? (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? Array.from(navigator.getGamepads()) : []));

    const t = opts.target;
    t.addEventListener('keydown', (e) => {
      const ke = e as KeyboardEvent;
      this.keys.add(ke.code);
      this.tapped.add(ke.code);
      this.device = 'maus';
      if (ke.code === 'Space' || ke.code === 'Tab') ke.preventDefault?.();
    });
    t.addEventListener('keyup', (e) => this.keys.delete((e as KeyboardEvent).code));
    t.addEventListener('mousedown', (e) => { const c = `Mouse${(e as MouseEvent).button}`; this.keys.add(c); this.tapped.add(c); this.device = 'maus'; });
    t.addEventListener('mouseup', (e) => this.keys.delete(`Mouse${(e as MouseEvent).button}`));
    t.addEventListener('mousemove', (e) => {
      const me = e as MouseEvent;
      if (this.doc && !this.doc.pointerLockElement && !this.lookWithoutLock) return; // sonst nur mit eingefangener Maus drehen
      this.mouseDX += me.movementX ?? 0;
      this.mouseDY += me.movementY ?? 0;
      if (me.movementX || me.movementY) this.device = 'maus';
    });
    t.addEventListener('wheel', () => { this.wheelPulse = true; });
    t.addEventListener('contextmenu', (e) => e.preventDefault());
    t.addEventListener('blur', () => this.loseFocus());
    t.addEventListener('gamepaddisconnected', (e) => {
      const idx = (e as GamepadEvent).gamepad?.index;
      if (this.padIndex === null || idx === this.padIndex) {
        this.pad = null;
        this.padIndex = null;
        this.lostCbs.forEach((cb) => cb());
      }
    });
    t.addEventListener('gamepadconnected', () => this.connCbs.forEach((cb) => cb()));

    this.doc?.addEventListener('pointerlockchange', () => {
      if (this.doc!.pointerLockElement) this.hadLock = true;
      else if (this.hadLock) { this.hadLock = false; this.loseFocus(); }
    });
  }

  onControllerLost(cb: () => void) { this.lostCbs.push(cb); }
  onControllerConnected(cb: () => void) { this.connCbs.push(cb); }
  /** Fenster verliert Fokus oder Pointer-Lock geht verloren → Spiel soll pausieren. */
  onFocusLost(cb: () => void) { this.focusCbs.push(cb); }

  /** Liest alle Geräte für diesen Frame ein. */
  update(dtSec: number) {
    this.prevDown = this.down;
    this.down = new Set();

    this.pad = this.findPad();
    const pb = this.pad?.buttons ?? [];
    let padActive = false;

    const btnDown = (i: number) => { const b = pb[i]; return !!b && (b.pressed || b.value > TRIGGER_THRESHOLD); };
    if (this.suppressPending) {
      pb.forEach((_, i) => { if (btnDown(i)) this.padSuppressed.add(i); });
      this.suppressPending = false;
    }
    for (const i of [...this.padSuppressed]) if (!btnDown(i)) this.padSuppressed.delete(i);
    for (const a of ACTIONS) {
      const code = this.bindings.keyboard[a];
      let isDown = this.keys.has(code) || this.tapped.has(code);
      const gi = this.bindings.gamepad[a];
      if (btnDown(gi) && !this.padSuppressed.has(gi)) { isDown = true; padActive = true; }
      if (isDown) this.down.add(a);
    }
    if (this.wheelPulse) { this.down.add('waffeWechseln'); this.wheelPulse = false; }
    this.tapped.clear();

    // Bewegung
    const kx = (this.keys.has(this.bindings.keyboard.rechts) ? 1 : 0) - (this.keys.has(this.bindings.keyboard.links) ? 1 : 0);
    const ky = (this.keys.has(this.bindings.keyboard.vor) ? 1 : 0) - (this.keys.has(this.bindings.keyboard.zurueck) ? 1 : 0);
    const ax = this.pad?.axes ?? [];
    const [sx, sy] = applyDeadzone(ax[0] ?? 0, -(ax[1] ?? 0));
    const [rx, ry] = applyDeadzone(ax[2] ?? 0, -(ax[3] ?? 0));
    if (sx || sy || rx || ry) padActive = true;

    if (kx || ky) {
      const m = Math.hypot(kx, ky);
      this.moveOut = [kx / m, ky / m];
    } else if (sx || sy) {
      this.moveOut = [sx, sy];
    } else {
      const dx = (this.down.has('rechts') ? 1 : 0) - (this.down.has('links') ? 1 : 0);
      const dy = (this.down.has('vor') ? 1 : 0) - (this.down.has('zurueck') ? 1 : 0);
      const m = Math.hypot(dx, dy) || 1;
      this.moveOut = [dx / m, dy / m];
    }

    // Blick: [nach rechts, nach oben] in Bogenmaß für diesen Frame
    const inv = this.invertY ? -1 : 1;
    const lookX = this.mouseDX * this.sensMouse + rx * this.sensPad * dtSec;
    const lookY = (-this.mouseDY * this.sensMouse + ry * this.sensPad * dtSec) * inv;
    this.lookOut = [lookX, lookY];
    this.mouseDX = 0;
    this.mouseDY = 0;

    if (padActive) this.device = 'controller';
  }

  isDown(a: Action): boolean { return this.down.has(a); }
  /** Nur im ersten Frame, in dem die Aktion gedrückt ist. */
  pressed(a: Action): boolean { return this.down.has(a) && !this.prevDown.has(a); }
  look(): [number, number] { return this.lookOut; }
  move(): [number, number] { return this.moveOut; }

  /** Alles loslassen (z. B. nach Alt+Tab, wenn keyup-Ereignisse verloren gingen). */
  releaseAll() {
    this.keys.clear();
    this.tapped.clear();
    this.down.clear();
    this.prevDown.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelPulse = false;
    this.moveOut = [0, 0];
    this.lookOut = [0, 0];
    this.suppressPending = true; // gerade gehaltene Controller-Knöpfe erst nach Loslassen wieder werten
  }

  /** Vibration, falls Browser und Controller sie unterstützen. */
  rumble(strength: number, ms: number) {
    const act = (this.pad as unknown as { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } })?.vibrationActuator;
    act?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 })?.catch?.(() => {});
  }

  get hasController(): boolean { return this.pad !== null; }
  /** Aktueller Controller (für Menüs). */
  get gamepad(): Gamepad | null { return this.pad; }

  private loseFocus() {
    this.releaseAll();
    this.focusCbs.forEach((cb) => cb());
  }

  private findPad(): Gamepad | null {
    const pads = this.getGamepads().filter((p): p is Gamepad => !!p && p.connected !== false);
    const same = pads.find((p) => p.index === this.padIndex);
    const pad = same ?? pads[0] ?? null;
    this.padIndex = pad ? pad.index : null;
    return pad;
  }
}
