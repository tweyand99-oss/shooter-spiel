export type QualityLevel = 'niedrig' | 'mittel' | 'hoch';

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  drawDistance: number;
  maxDecals: number;
  /** Leuchten (Bloom) für Lava und Lampen – kostet einen zusätzlichen Durchgang. */
  bloom: boolean;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  niedrig: { pixelRatio: 0.75, shadows: false, shadowMapSize: 0, drawDistance: 60, maxDecals: 20, bloom: false },
  mittel: { pixelRatio: 1.0, shadows: true, shadowMapSize: 512, drawDistance: 90, maxDecals: 60, bloom: false },
  hoch: { pixelRatio: 1.0, shadows: true, shadowMapSize: 1024, drawDistance: 120, maxDecals: 150, bloom: true },
};

const ORDER: QualityLevel[] = ['niedrig', 'mittel', 'hoch'];

/** Schwellen der Auto-Qualität (Hysterese). */
export const AUTO_QUALITY = {
  downFps: 50, // darunter …
  downAfterSec: 3, // … so lange am Stück → eine Stufe runter
  upFps: 58, // darüber …
  upAfterSec: 10, // … so lange am Stück → eine Stufe hoch
  minSecBetweenChanges: 3,
} as const;

const EPS = 1e-9; // gegen Rundungsfehler beim Aufsummieren von dt

/**
 * Passt die Grafikstufe anhand der gemessenen FPS an.
 * Kurze Einbrüche lösen nichts aus, weil die Zeit unter/über der Schwelle
 * am Stück erreicht werden muss; nach jedem Wechsel gilt eine Sperrzeit.
 */
export class AutoQuality {
  private level: QualityLevel;
  private lowSec = 0;
  private highSec = 0;
  private sinceChangeSec = Infinity;
  /** Stufen, die schon einmal ruckelten – darauf wird nicht wieder hochgestuft. */
  private readonly failed = new Set<QualityLevel>();

  constructor(start: QualityLevel) {
    this.level = start;
  }

  get current(): QualityLevel {
    return this.level;
  }

  update(fps: number, dtSec: number): QualityLevel {
    this.sinceChangeSec += dtSec;

    if (fps < AUTO_QUALITY.downFps) {
      this.lowSec += dtSec;
      this.highSec = 0;
    } else if (fps > AUTO_QUALITY.upFps) {
      this.highSec += dtSec;
      this.lowSec = 0;
    } else {
      this.lowSec = 0;
      this.highSec = 0;
    }

    if (this.sinceChangeSec + EPS < AUTO_QUALITY.minSecBetweenChanges) return this.level;

    const i = ORDER.indexOf(this.level);
    if (this.lowSec + EPS >= AUTO_QUALITY.downAfterSec && i > 0) {
      this.failed.add(this.level);
      this.change(ORDER[i - 1]);
    } else if (this.highSec + EPS >= AUTO_QUALITY.upAfterSec && i < ORDER.length - 1 && !this.failed.has(ORDER[i + 1])) {
      this.change(ORDER[i + 1]);
    }
    return this.level;
  }

  private change(to: QualityLevel) {
    this.level = to;
    this.lowSec = 0;
    this.highSec = 0;
    this.sinceChangeSec = 0;
  }
}
