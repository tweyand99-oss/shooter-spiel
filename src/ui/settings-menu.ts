import { ACTIONS, DEFAULT_BINDINGS, type Action } from '../logic/input-map';
import { DEFAULT_SETTINGS, type Settings } from '../logic/settings';
import { keyLabel } from '../engine/game';
import type { Menu } from './menu';

const ACTION_NAMES: Record<Action, string> = {
  vor: 'Vorwärts', zurueck: 'Rückwärts', links: 'Links', rechts: 'Rechts', springen: 'Springen', ducken: 'Ducken / Rutschen',
  sprinten: 'Sprinten', schiessen: 'Schießen', zielen: 'Zielen', nachladen: 'Nachladen', benutzen: 'Benutzen / Kaufen',
  waffeWechseln: 'Waffe wechseln', nahkampf: 'Nahkampf', pause: 'Pause', ansicht: 'Ansicht wechseln', teilen: 'Geld anfragen/geben',
};
const QUALITY_NAMES: Record<Settings['quality'], string> = { auto: 'Auto', niedrig: 'Niedrig', mittel: 'Mittel', hoch: 'Hoch' };

/**
 * Einstellungen: Grafik, Lautstärken (Musik und Effekte getrennt),
 * Empfindlichkeit, Zielhilfe, Y-Achse, FPS-Anzeige und freie Tastenbelegung.
 */
export function showSettings(menu: Menu, current: Settings, onChange: (s: Settings) => void, onBack: () => void, getPad: () => Gamepad | null) {
  const s: Settings = structuredClone(current);
  const box = document.createElement('div');
  box.className = 'einstellungen';
  let waitingRebind = false;

  const row = (label: string, control: HTMLElement) => {
    const r = document.createElement('label');
    r.className = 'zeile';
    const span = document.createElement('span');
    span.textContent = label;
    r.append(span, control);
    box.appendChild(r);
  };
  const commit = () => onChange(structuredClone(s));

  // Grafik
  const q = document.createElement('select');
  q.id = 'einst-grafik';
  for (const k of Object.keys(QUALITY_NAMES) as Settings['quality'][]) {
    const o = document.createElement('option');
    o.value = k; o.textContent = QUALITY_NAMES[k];
    q.appendChild(o);
  }
  q.value = s.quality;
  q.addEventListener('change', () => { s.quality = q.value as Settings['quality']; commit(); });
  row('Grafik', q);

  // Ansicht
  const v = document.createElement('select');
  v.id = 'einst-ansicht';
  for (const [k, t] of [['ego', 'Ego'], ['schulter', 'Schulter']] as const) {
    const o = document.createElement('option');
    o.value = k; o.textContent = t;
    v.appendChild(o);
  }
  v.value = s.ansicht;
  v.addEventListener('change', () => { s.ansicht = v.value as Settings['ansicht']; commit(); });
  row('Ansicht', v);

  const slider = (label: string, id: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string) => {
    const wrap = document.createElement('span');
    wrap.className = 'regler';
    const r = document.createElement('input');
    r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(get()); r.id = id;
    const out = document.createElement('output');
    out.textContent = fmt(get());
    r.addEventListener('input', () => { set(Number(r.value)); out.textContent = fmt(Number(r.value)); commit(); });
    wrap.append(r, out);
    row(label, wrap);
  };
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  slider('Musik', 'einst-musik', 0, 1, 0.05, () => s.musicVol, (v) => { s.musicVol = v; }, pct);
  slider('Effekte', 'einst-effekte', 0, 1, 0.05, () => s.sfxVol, (v) => { s.sfxVol = v; }, pct);
  slider('Maus-Empfindlichkeit', 'einst-maus', 0.0005, 0.006, 0.0001, () => s.sensMouse, (v) => { s.sensMouse = v; }, (v) => (v * 1000).toFixed(1));
  slider('Controller-Empfindlichkeit', 'einst-pad', 1, 6, 0.1, () => s.sensPad, (v) => { s.sensPad = v; }, (v) => v.toFixed(1));

  const check = (label: string, id: string, get: () => boolean, set: (v: boolean) => void) => {
    const c = document.createElement('input');
    c.type = 'checkbox'; c.checked = get(); c.id = id;
    c.addEventListener('change', () => { set(c.checked); commit(); });
    row(label, c);
  };
  check('Zielhilfe (Controller)', 'einst-zielhilfe', () => s.aimAssist, (v) => { s.aimAssist = v; });
  check('Y-Achse umkehren', 'einst-inverty', () => s.invertY, (v) => { s.invertY = v; });
  check('FPS anzeigen', 'einst-fps', () => s.showFps, (v) => { s.showFps = v; });

  // Tastenbelegung
  const h = document.createElement('h2');
  h.textContent = 'Belegung';
  box.appendChild(h);
  const table = document.createElement('div');
  table.className = 'belegung';
  const refreshBindings = () => {
    table.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => {
      const a = b.dataset.a as Action;
      b.textContent = keyLabel(a, b.dataset.dev as 'maus' | 'controller', s.bindings);
    });
  };
  for (const a of ACTIONS) {
    const name = document.createElement('span');
    name.textContent = ACTION_NAMES[a];
    table.appendChild(name);
    for (const dev of ['maus', 'controller'] as const) {
      const b = document.createElement('button');
      b.className = 'belegen';
      b.dataset.a = a; b.dataset.dev = dev;
      b.addEventListener('click', () => {
        if (waitingRebind) return;
        waitingRebind = true;
        b.textContent = dev === 'maus' ? 'Taste drücken …' : 'Knopf drücken …';
        if (dev === 'maus') {
          const onKey = (e: KeyboardEvent | MouseEvent) => {
            e.preventDefault(); e.stopPropagation();
            const code = e instanceof KeyboardEvent ? e.code : `Mouse${e.button}`;
            if (!(e instanceof KeyboardEvent && e.code === 'Escape' && a !== 'pause')) s.bindings.keyboard[a] = code;
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('mousedown', onKey, true);
            waitingRebind = false; refreshBindings(); commit();
          };
          setTimeout(() => { window.addEventListener('keydown', onKey, true); window.addEventListener('mousedown', onKey, true); }, 50);
        } else {
          // auf den nächsten Controller-Knopf warten (losgelassener A-Knopf zuerst)
          let armed = false;
          const poll = () => {
            const pad = getPad();
            const pressed = pad?.buttons.findIndex((x) => x.pressed) ?? -1;
            if (!armed) { if (pressed < 0) armed = true; requestAnimationFrame(poll); return; }
            if (pressed >= 0) { s.bindings.gamepad[a] = pressed; waitingRebind = false; refreshBindings(); commit(); return; }
            if (!waitingRebind) return;
            requestAnimationFrame(poll);
          };
          requestAnimationFrame(poll);
        }
      });
      table.appendChild(b);
    }
  }
  box.appendChild(table);
  refreshBindings();

  const reset = document.createElement('button');
  reset.className = 'menue-knopf klein';
  reset.textContent = 'Belegung zurücksetzen';
  reset.addEventListener('click', () => { s.bindings = structuredClone(DEFAULT_BINDINGS); refreshBindings(); commit(); });
  box.appendChild(reset);
  const all = document.createElement('button');
  all.className = 'menue-knopf klein';
  all.textContent = 'Alles auf Standard';
  all.addEventListener('click', () => { onChange(structuredClone(DEFAULT_SETTINGS)); showSettings(menu, DEFAULT_SETTINGS, onChange, onBack, getPad); });
  box.appendChild(all);

  menu.show('Einstellungen', { custom: box, buttons: [{ label: 'Zurück', id: 'einst-zurueck', onClick: onBack }], back: onBack });

  // Controller: links/rechts verstellt Regler und Auswahl
  menu.padHandler = (dir, el) => {
    if (dir !== 'links' && dir !== 'rechts') return false;
    const step = dir === 'links' ? -1 : 1;
    if (el instanceof HTMLInputElement && el.type === 'range') {
      const v = Number(el.value) + Number(el.step) * step * 2;
      el.value = String(Math.max(Number(el.min), Math.min(Number(el.max), v)));
      el.dispatchEvent(new Event('input'));
      return true;
    }
    if (el instanceof HTMLSelectElement) {
      el.selectedIndex = (el.selectedIndex + step + el.options.length) % el.options.length;
      el.dispatchEvent(new Event('change'));
      return true;
    }
    return false;
  };
}
