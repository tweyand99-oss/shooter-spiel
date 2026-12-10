import type { ZombieKind } from '../logic/zombie-types';
import { ZOMBIE_SOUND_FILES } from '../logic/zombie-sound-list';
import { VoicePool, pickVoice, nextIdleDelay, VOICE, type VoiceCat } from '../logic/zombie-voice';

interface Pos { x: number; y: number; z: number }

/**
 * Zombie-Stimmen aus Dateien (Paket 1.6): räumlich über PannerNode, höchstens 6 zugleich (VoicePool),
 * Idle-Stöhnen je Zombie mit eigener Uhr. Dateien werden erst nach dem Freischalten des Tons geladen;
 * fehlt eine, bleibt der Laut stumm.
 */
export class ZombieVoices {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly pool = new VoicePool();
  private readonly playing = new Map<number, AudioBufferSourceNode>();
  private readonly idleTimers = new Map<number, number>();
  private readonly lastFile = new Map<number, string>();
  private readonly lastPain = new Map<number, number>();
  private loading = false;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly base: string) {}

  /** Alle Dateien im Hintergrund laden (≈ 1 MB). */
  load() {
    if (this.loading) return;
    this.loading = true;
    const names = new Set<string>();
    for (const k of Object.values(ZOMBIE_SOUND_FILES)) for (const list of Object.values(k)) for (const n of list) names.add(n);
    for (const n of names) {
      fetch(`${this.base}assets/sounds/zombies/${n}.ogg`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => this.ctx.decodeAudioData(b))
        .then((buf) => { this.buffers.set(n, buf); })
        .catch(() => { /* fehlende Datei: Laut bleibt stumm */ });
    }
  }

  get ready(): boolean { return this.buffers.size > 0; }

  /** Ohr des Hörers (Position + Blick). */
  setListener(p: Pos, yaw: number) {
    const l = this.ctx.listener;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setValueAtTime(p.x, t); l.positionY.setValueAtTime(p.y + 1.6, t); l.positionZ.setValueAtTime(p.z, t);
      l.forwardX.setValueAtTime(fx, t); l.forwardY.setValueAtTime(0, t); l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t);
    } else {
      // ältere Browser
      (l as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(p.x, p.y + 1.6, p.z);
      (l as unknown as { setOrientation(a: number, b: number, c: number, d: number, e: number, f: number): void }).setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  /**
   * Laut eines Zombies spielen. `id` = Zombie-Id (für „nicht zweimal dieselbe Datei“ und Schmerz-Abstand).
   * Liefert true, wenn gespielt wird.
   */
  play(id: number, kind: ZombieKind, cat: VoiceCat, at: Pos, listener: Pos): boolean {
    const dist = Math.hypot(at.x - listener.x, at.z - listener.z);
    if (dist > VOICE.hearRange && cat !== 'tod') return false;
    const now = this.ctx.currentTime;
    if (cat === 'schmerz') {
      if (now - (this.lastPain.get(id) ?? -9) < VOICE.painGap) return false;
      this.lastPain.set(id, now);
    }
    const pick = pickVoice(kind, cat, Math.random, this.lastFile.get(id));
    const buf = this.buffers.get(pick.file);
    if (!buf) return false;
    const slot = this.pool.request(cat, dist, now, buf.duration / pick.rate);
    if (!slot) return false;
    if (slot.stop !== null) { try { this.playing.get(slot.stop)?.stop(); } catch { /* schon zu Ende */ } this.playing.delete(slot.stop); }
    this.lastFile.set(id, pick.file);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = pick.rate;
    const pan = this.ctx.createPanner();
    pan.panningModel = 'equalpower'; // billiger als HRTF (Laptop-Schonung)
    pan.distanceModel = 'inverse';
    pan.refDistance = 2;
    pan.maxDistance = VOICE.hearRange;
    pan.rolloffFactor = 1.3;
    if (pan.positionX) {
      pan.positionX.value = at.x; pan.positionY.value = at.y + 1.5; pan.positionZ.value = at.z;
    } else {
      (pan as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(at.x, at.y + 1.5, at.z);
    }
    const g = this.ctx.createGain();
    g.gain.value = cat === 'idle' ? 0.7 : 1;
    src.connect(g).connect(pan).connect(this.out);
    src.start();
    this.playing.set(slot.id, src);
    src.onended = () => { this.playing.delete(slot.id); src.disconnect(); g.disconnect(); pan.disconnect(); };
    return true;
  }

  /** Jedes Bild: Idle-Stöhnen je Zombie nach eigener Uhr (nur in Hörweite). */
  tick(dt: number, zombies: { id: number; kind: ZombieKind; position: Pos; dead: boolean }[], listener: Pos) {
    if (!this.ready) return;
    const seen = new Set<number>();
    for (const z of zombies) {
      if (z.dead) continue;
      seen.add(z.id);
      let t = this.idleTimers.get(z.id);
      if (t === undefined) t = Math.random() * VOICE.idleMax; // nicht alle gleichzeitig
      t -= dt;
      if (t <= 0) {
        this.play(z.id, z.kind, 'idle', z.position, listener);
        t = nextIdleDelay(Math.random);
      }
      this.idleTimers.set(z.id, t);
    }
    for (const id of [...this.idleTimers.keys()]) if (!seen.has(id)) { this.idleTimers.delete(id); this.lastFile.delete(id); this.lastPain.delete(id); }
  }
}
