import type { ZombieKind } from './zombie-types';
import { ZOMBIE_SOUND_FILES } from './zombie-sound-list';

/**
 * Zombie-Stimmen (Paket 1.6, Design 08.12.2026): je Art eigene Klangfamilie, ≥ 3 Varianten,
 * zufällige Tonhöhe ±12 %, räumlich, höchstens 6 gleichzeitige Zombie-Stimmen.
 */

export type VoiceCat = 'idle' | 'angriff' | 'schmerz' | 'tod';

export const VOICE = {
  maxVoices: 6,
  pitchSpread: 0.12,
  /** Stöhnen nur in dieser Entfernung (m); weiter weg hört man nichts. */
  hearRange: 30,
  /** Pause zwischen zwei Idle-Lauten eines Zombies (s). */
  idleMin: 3,
  idleMax: 8,
  /** Schmerz höchstens so oft je Zombie (s). */
  painGap: 0.6,
} as const;

/** Wichtigkeit: wer eine Stimme verdrängen darf. */
const PRIORITY: Record<VoiceCat, number> = { idle: 0, schmerz: 1, angriff: 2, tod: 3 };

/** Dateien einer Art/eines Anlasses (fehlende Art → normal). */
export function voiceFiles(kind: ZombieKind, cat: VoiceCat): readonly string[] {
  const k = (ZOMBIE_SOUND_FILES as Record<string, Record<VoiceCat, readonly string[]>>)[kind] ?? ZOMBIE_SOUND_FILES.normal;
  return k[cat];
}

/** Variante und Tonhöhe würfeln; nie zweimal hintereinander dieselbe Datei, wenn es Auswahl gibt. */
export function pickVoice(kind: ZombieKind, cat: VoiceCat, rng: () => number, last?: string): { file: string; rate: number } {
  const files = voiceFiles(kind, cat);
  let file = files[Math.floor(rng() * files.length)];
  if (files.length > 1 && file === last) file = files[(files.indexOf(file) + 1) % files.length];
  const rate = 1 + (rng() * 2 - 1) * VOICE.pitchSpread;
  return { file, rate };
}

export function nextIdleDelay(rng: () => number): number {
  return VOICE.idleMin + rng() * (VOICE.idleMax - VOICE.idleMin);
}

export interface ActiveVoice { id: number; cat: VoiceCat; dist: number; until: number }

/**
 * Stimmen-Begrenzung: höchstens `max` gleichzeitig. Ist alles belegt, verdrängt ein Laut die unwichtigste,
 * bei gleicher Wichtigkeit die entfernteste Stimme – aber nur, wenn er selbst wichtiger oder näher ist.
 */
export class VoicePool {
  readonly active: ActiveVoice[] = [];
  private nextId = 1;

  constructor(private readonly max: number = VOICE.maxVoices) {}

  /** Abgelaufene Stimmen entfernen. */
  prune(now: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) if (this.active[i].until <= now) this.active.splice(i, 1);
  }

  /**
   * Platz für einen neuen Laut? Liefert `{ id, stop }`: `stop` = Id der verdrängten Stimme (oder null);
   * `null`, wenn der Laut nicht gespielt werden soll.
   */
  request(cat: VoiceCat, dist: number, now: number, durSec: number): { id: number; stop: number | null } | null {
    this.prune(now);
    let stop: number | null = null;
    if (this.active.length >= this.max) {
      let worst = 0;
      for (let i = 1; i < this.active.length; i++) {
        const a = this.active[i], w = this.active[worst];
        if (PRIORITY[a.cat] < PRIORITY[w.cat] || (PRIORITY[a.cat] === PRIORITY[w.cat] && a.dist > w.dist)) worst = i;
      }
      const w = this.active[worst];
      const better = PRIORITY[cat] > PRIORITY[w.cat] || (PRIORITY[cat] === PRIORITY[w.cat] && dist < w.dist);
      if (!better) return null;
      stop = w.id;
      this.active.splice(worst, 1);
    }
    const id = this.nextId++;
    this.active.push({ id, cat, dist, until: now + durSec });
    return { id, stop };
  }
}
