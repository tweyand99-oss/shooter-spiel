/**
 * Menüs als HTML-Overlay. Bedienbar mit Maus/Tastatur und Controller:
 * Steuerkreuz/Stick bewegt den Fokus, A wählt, B geht zurück.
 */
export interface MenuButton {
  label: string;
  id?: string;
  onClick: () => void;
}

export class Menu {
  readonly root: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private backAction: (() => void) | null = null;
  private padPrev = new Set<number>();
  private axisHold = 0;
  /** Eigene Steuerkreuz-Behandlung für ein fokussiertes Element (z. B. Code-Walzen, Regler). */
  padHandler: ((dir: 'hoch' | 'runter' | 'links' | 'rechts', el: Element) => boolean) | null = null;

  constructor(parent: HTMLElement = document.body) {
    this.root = document.createElement('div');
    this.root.id = 'menue';
    this.panel = document.createElement('div');
    this.panel.className = 'menue-panel';
    this.root.appendChild(this.panel);
    parent.appendChild(this.root);
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.backAction) { e.stopPropagation(); this.backAction(); }
    });
  }

  get isOpen(): boolean { return !this.root.hidden; }

  hide() {
    this.root.hidden = true;
    this.padHandler = null;
  }

  /** Bildschirm mit Titel, Text und Knöpfen zeigen. */
  show(title: string, opts: { text?: string; buttons?: MenuButton[]; back?: () => void; custom?: HTMLElement; subtitle?: string } = {}) {
    this.root.hidden = false;
    this.panel.innerHTML = '';
    this.backAction = opts.back ?? null;
    this.padHandler = null;
    const h = document.createElement('h1');
    h.textContent = title;
    this.panel.appendChild(h);
    if (opts.subtitle) {
      const sub = document.createElement('div');
      sub.className = 'untertitel';
      sub.textContent = opts.subtitle;
      this.panel.appendChild(sub);
    }
    if (opts.text) {
      const p = document.createElement('p');
      p.className = 'menue-text';
      p.textContent = opts.text;
      this.panel.appendChild(p);
    }
    if (opts.custom) this.panel.appendChild(opts.custom);
    for (const b of opts.buttons ?? []) {
      const btn = document.createElement('button');
      btn.className = 'menue-knopf';
      btn.textContent = b.label;
      if (b.id) btn.id = b.id;
      btn.addEventListener('click', () => b.onClick());
      this.panel.appendChild(btn);
    }
    queueMicrotask(() => this.focusables()[0]?.focus());
  }

  private focusables(): HTMLElement[] {
    return Array.from(this.panel.querySelectorAll<HTMLElement>('button, input, select')).filter((e) => !e.hasAttribute('disabled') && e.offsetParent !== null);
  }

  private moveFocus(step: number) {
    const list = this.focusables();
    if (list.length === 0) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + step + list.length) % list.length].focus();
  }

  /** Jeden Frame mit dem aktuellen Controller aufrufen, solange das Menü offen ist. */
  updateGamepad(pad: Gamepad | null, dt: number) {
    if (!pad || !this.isOpen) { this.padPrev.clear(); return; }
    const down = new Set<number>();
    pad.buttons.forEach((b, i) => { if (b.pressed) down.add(i); });
    const edge = (i: number) => down.has(i) && !this.padPrev.has(i);
    // Stick wie Steuerkreuz, mit Wiederholung
    const ay = pad.axes[1] ?? 0, ax = pad.axes[0] ?? 0;
    let stickDir: 'hoch' | 'runter' | 'links' | 'rechts' | null = null;
    if (Math.abs(ay) > 0.6 || Math.abs(ax) > 0.6) {
      this.axisHold -= dt;
      if (this.axisHold <= 0) {
        this.axisHold = 0.22;
        stickDir = Math.abs(ay) > Math.abs(ax) ? (ay < 0 ? 'hoch' : 'runter') : ax < 0 ? 'links' : 'rechts';
      }
    } else {
      this.axisHold = 0;
    }
    const dir = edge(12) ? 'hoch' : edge(13) ? 'runter' : edge(14) ? 'links' : edge(15) ? 'rechts' : stickDir;
    if (dir) {
      const active = document.activeElement;
      const handled = active && this.padHandler ? this.padHandler(dir, active) : false;
      if (!handled) this.moveFocus(dir === 'hoch' || dir === 'links' ? -1 : 1);
    }
    if (edge(0)) (document.activeElement as HTMLElement | null)?.click();
    if (edge(1) && this.backAction) this.backAction();
    this.padPrev = down;
  }
}

/** Eingabe für den 5-stelligen Raumcode: tippen oder mit dem Controller durchblättern. */
export function codeInput(alphabet: string, onEnter: () => void): { el: HTMLDivElement; value: () => string; padHandler: Menu['padHandler'] } {
  const wrap = document.createElement('div');
  wrap.className = 'code-eingabe';
  const slots: HTMLButtonElement[] = [];
  const chars = ['', '', '', '', ''];
  const render = () => slots.forEach((s, i) => { s.textContent = chars[i] || '·'; });
  for (let i = 0; i < 5; i++) {
    const b = document.createElement('button');
    b.className = 'code-feld';
    b.dataset.i = String(i);
    b.setAttribute('aria-label', `Zeichen ${i + 1}`);
    slots.push(b);
    wrap.appendChild(b);
  }
  render();
  const cycle = (i: number, step: number) => {
    const cur = alphabet.indexOf(chars[i]);
    chars[i] = alphabet[(cur + step + alphabet.length) % alphabet.length];
    render();
  };
  slots.forEach((b, i) => {
    b.addEventListener('click', () => cycle(i, 1));
    b.addEventListener('keydown', (e) => {
      const k = e.key.toUpperCase();
      if (k.length === 1 && alphabet.includes(k)) {
        chars[i] = k; render(); slots[Math.min(4, i + 1)].focus(); e.preventDefault();
      } else if (e.key === 'Backspace') {
        if (!chars[i] && i > 0) { chars[i - 1] = ''; slots[i - 1].focus(); } else chars[i] = '';
        render(); e.preventDefault();
      } else if (e.key === 'Enter') {
        onEnter(); e.preventDefault();
      }
    });
  });
  // Einfügen eines ganzen Codes (Strg+V)
  wrap.addEventListener('paste', (e) => {
    const t = (e.clipboardData?.getData('text') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    [...t].forEach((c, i) => { if (alphabet.includes(c)) chars[i] = c; });
    render(); e.preventDefault();
  });
  return {
    el: wrap,
    value: () => chars.join(''),
    padHandler: (dir, el) => {
      const i = slots.indexOf(el as HTMLButtonElement);
      if (i < 0) return false;
      if (dir === 'hoch') { cycle(i, 1); return true; }
      if (dir === 'runter') { cycle(i, -1); return true; }
      return false;
    },
  };
}
