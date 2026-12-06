import { FIGURE_IDS } from './figure-ids';
import { ACTIONS, DEFAULT_BINDINGS } from './input-map';
import type { QualityLevel } from './quality';

export interface Settings {
  quality: QualityLevel | 'auto';
  musicVol: number;
  sfxVol: number;
  sensMouse: number;
  sensPad: number;
  aimAssist: boolean;
  invertY: boolean;
  bindings: typeof DEFAULT_BINDINGS;
  showFps: boolean;
  /** Gewählte Spielfigur (siehe FIGURES). */
  figur: string;
  /** Ego-Sicht oder Schulterkamera. */
  ansicht: 'ego' | 'schulter';
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto',
  musicVol: 0.5,
  sfxVol: 0.8,
  sensMouse: 0.0022,
  sensPad: 3.0,
  aimAssist: true,
  invertY: false,
  bindings: DEFAULT_BINDINGS,
  showFps: true,
  figur: 'standard',
  ansicht: 'ego',
};

const KEY = 'einstellungen';

/** Einfacher Schlüssel-Wert-Speicher (im Spiel: IndexedDB). */
export interface KVStore {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
}

export function memoryStore(init: Record<string, string> = {}): KVStore {
  const m = new Map(Object.entries(init));
  return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } };
}

/** IndexedDB-Speicher „glutfeld“. Fehlt IndexedDB, bleibt alles im Arbeitsspeicher. */
export function indexedDbStore(dbName = 'glutfeld'): KVStore {
  if (typeof indexedDB === 'undefined') return memoryStore();
  const open = () => new Promise<IDBDatabase>((res, rej) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  return {
    async get(k) {
      const db = await open();
      return new Promise((res, rej) => {
        const r = db.transaction('kv', 'readonly').objectStore('kv').get(k);
        r.onsuccess = () => res(typeof r.result === 'string' ? r.result : undefined);
        r.onerror = () => rej(r.error);
      });
    },
    async set(k, v) {
      const db = await open();
      await new Promise<void>((res, rej) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(v, k);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    },
  };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const QUALITIES = ['auto', 'niedrig', 'mittel', 'hoch'];

/** Prüft jedes Feld einzeln; Ungültiges oder Fehlendes kommt aus den Standardwerten. */
function sanitize(raw: unknown): Settings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return structuredClone(DEFAULT_SETTINGS);
  const r = raw as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const kb = (r.bindings as { keyboard?: Record<string, unknown> } | undefined)?.keyboard ?? {};
  const gp = (r.bindings as { gamepad?: Record<string, unknown> } | undefined)?.gamepad ?? {};
  const bindings = structuredClone(d.bindings);
  for (const a of ACTIONS) {
    if (typeof kb[a] === 'string') bindings.keyboard[a] = kb[a] as string;
    if (isNum(gp[a])) bindings.gamepad[a] = gp[a] as number;
  }
  const clamp01 = (v: unknown, def: number) => (isNum(v) ? Math.max(0, Math.min(1, v)) : def);
  return {
    quality: QUALITIES.includes(r.quality as string) ? (r.quality as Settings['quality']) : d.quality,
    musicVol: clamp01(r.musicVol, d.musicVol),
    sfxVol: clamp01(r.sfxVol, d.sfxVol),
    sensMouse: isNum(r.sensMouse) && r.sensMouse > 0 ? r.sensMouse : d.sensMouse,
    sensPad: isNum(r.sensPad) && r.sensPad > 0 ? r.sensPad : d.sensPad,
    aimAssist: isBool(r.aimAssist) ? r.aimAssist : d.aimAssist,
    invertY: isBool(r.invertY) ? r.invertY : d.invertY,
    bindings,
    showFps: isBool(r.showFps) ? r.showFps : d.showFps,
    ansicht: r.ansicht === 'schulter' ? 'schulter' : 'ego',
    figur: (FIGURE_IDS as readonly string[]).includes(r.figur as string) ? (r.figur as string) : d.figur,
  };
}

export async function loadSettings(store: KVStore = indexedDbStore()): Promise<Settings> {
  try {
    const txt = await store.get(KEY);
    if (!txt) return structuredClone(DEFAULT_SETTINGS);
    return sanitize(JSON.parse(txt));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(s: Settings, store: KVStore = indexedDbStore()): Promise<void> {
  try {
    await store.set(KEY, JSON.stringify(s));
  } catch {
    /* Speichern fehlgeschlagen – Spiel läuft mit den aktuellen Werten weiter */
  }
}
