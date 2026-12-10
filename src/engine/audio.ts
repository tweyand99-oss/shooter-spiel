import type { GameEvent } from './game';
import { WEAPONS, type WeaponId } from '../logic/weapons';
import type { ZombieKind } from '../logic/zombie-types';
import { ZombieVoices } from './zombie-voices';

/**
 * Ton: Musik und Effekte über getrennte Lautstärke-Regler (GainNodes).
 * Effekte werden vorerst im Code erzeugt (eigene Arbeit, keine fremden Dateien).
 * Musikdateien (CC0) können später in MUSIC_FILES eingetragen werden;
 * fehlt eine Datei, wird sie stumm übersprungen.
 */
export const MUSIC_FILES: string[] = [];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private heartTimer = 0;
  private groanTimer = 2;
  private sfxVol = 0.8;
  /** Zombie-Stimmen aus Dateien (Paket 1.6); bis sie geladen sind, gilt das alte erzeugte Stöhnen. */
  private voices: ZombieVoices | null = null;
  private ear = { x: 0, y: 0, z: 0 };
  private musicVol = 0.5;

  /** Muss nach einer Nutzer-Aktion (Klick/Taste) aufgerufen werden. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = this.musicVol;
    this.music.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.voices = new ZombieVoices(c, this.sfx, import.meta.env.BASE_URL);
    this.voices.load();
    void this.startMusic();
  }

  /** Jedes Bild: Ohr setzen und Zombies stöhnen lassen (räumlich). */
  zombieTick(dt: number, zombies: { id: number; kind: ZombieKind; position: { x: number; y: number; z: number }; dead: boolean }[], ear: { x: number; y: number; z: number }, yaw: number) {
    if (!this.voices) return;
    this.ear = { x: ear.x, y: ear.y, z: ear.z };
    this.voices.setListener(ear, yaw);
    this.voices.tick(dt, zombies, ear);
  }

  private get voicesReady(): boolean { return !!this.voices?.ready; }

  setVolumes(sfx: number, music: number) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.ctx) {
      this.sfx.gain.value = sfx;
      this.music.gain.value = music;
    }
  }

  private async startMusic() {
    if (!this.ctx || MUSIC_FILES.length === 0) return;
    for (const f of MUSIC_FILES) {
      try {
        const res = await fetch(f);
        if (!res.ok) continue;
        const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(this.music);
        src.start();
        return;
      } catch {
        /* fehlt → stumm weiter */
      }
    }
  }

  // --- Bausteine -----------------------------------------------------------

  private burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'lowpass', pan = 0, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.sfx);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', endFreq?: number, delay = 0, pan = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    o.connect(g).connect(p).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // --- Effekte -------------------------------------------------------------

  shot(w: WeaponId, local: boolean) {
    const v = local ? 1 : 0.35;
    const st = WEAPONS[w];
    switch (st.class) {
      case 'schrot': this.burst(0.35, 900, 0.7, 0.9 * v); this.tone(70, 0.25, 0.5 * v, 'sine', 40); break;
      case 'pistole': this.burst(0.12, 2400, 0.8, 0.6 * v); this.tone(w === 'revolver' ? 95 : 140, 0.1, 0.35 * v, 'square', 60); break;
      case 'lmg': this.burst(0.12, 1400, 0.9, 0.65 * v); this.tone(85, 0.09, 0.3 * v, 'square', 45); break;
      case 'scharf': this.burst(0.45, 1200, 0.6, 0.95 * v); this.tone(60, 0.4, 0.5 * v, 'sine', 30); break;
      case 'spezial':
        if (st.mode === 'explosiv') { this.burst(0.2, 700, 0.6, 0.5 * v); this.burst(1.0, 220, 0.6, 0.9 * v, 'lowpass', 0, 0.12); this.tone(48, 0.9, 0.6 * v, 'sine', 25, 0.12); }
        else { this.tone(900, 0.06, 0.2 * v, 'triangle', 300); this.burst(0.08, 3000, 1, 0.3 * v, 'highpass'); }
        break;
      case 'wunder':
        if (w === 'blitzspule') { this.burst(0.3, 4500, 3, 0.5 * v, 'bandpass'); this.tone(180, 0.3, 0.25 * v, 'sawtooth', 90); }
        else if (w === 'frostrahler') { this.burst(0.15, 6000, 0.5, 0.18 * v, 'highpass'); }
        else if (w === 'lavawerfer') { this.burst(0.15, 500, 0.5, 0.3 * v, 'lowpass'); }
        else { this.tone(140, 1.0, 0.35 * v, 'sine', 40); this.tone(620, 0.6, 0.12 * v, 'triangle', 90); }
        break;
      default: this.burst(0.1, 1800, 0.9, 0.55 * v); this.tone(110, 0.07, 0.25 * v, 'square', 55);
    }
  }

  hit(head: boolean, kill: boolean) {
    this.tone(head ? 1800 : 1200, 0.05, 0.25, 'triangle');
    if (head) this.tone(2600, 0.12, 0.18, 'sine', 2400, 0.03);
    if (kill) this.burst(0.18, 400, 1.2, 0.35, 'lowpass', 0, 0.02);
  }

  hurt() { this.burst(0.25, 250, 1, 0.8); this.tone(90, 0.2, 0.4, 'sine', 50); }
  board() { this.burst(0.08, 700, 4, 0.5, 'bandpass'); this.burst(0.06, 500, 4, 0.4, 'bandpass', 0, 0.09); }
  buy() { this.tone(880, 0.08, 0.2, 'square'); this.tone(1320, 0.12, 0.2, 'square', undefined, 0.08); }
  reload() { this.burst(0.05, 3000, 3, 0.3, 'bandpass'); this.burst(0.05, 2200, 3, 0.3, 'bandpass', 0, 0.25); }

  box(state: string) {
    if (state === 'dreht') [523, 659, 784, 1047, 784, 659].forEach((f, i) => this.tone(f, 0.25, 0.12, 'triangle', undefined, i * 0.45));
    if (state === 'angebot') this.tone(1047, 0.4, 0.15, 'triangle');
    if (state === 'umzug') this.tone(400, 1.2, 0.2, 'sawtooth', 120);
  }

  /** Rundenbeginn: Sirene im 50er-Stil, wird mit jeder Runde verzerrter. */
  roundStart(round: number, type = 'normal') {
    if (!this.ctx) return;
    if (type === 'hunde') this.growl();
    const c = this.ctx, t = c.currentTime;
    const pitch = type === 'blutmond' ? 0.6 : 1; // Blutmond: tiefere Sirene
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(320 * pitch, t);
    o.frequency.linearRampToValueAtTime(620 * pitch, t + 1.4);
    o.frequency.linearRampToValueAtTime(380 * pitch, t + 3.0);
    const shaper = c.createWaveShaper();
    const k = Math.min(400, round * 25);
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = (i / 128) - 1; curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x)); }
    shaper.curve = curve;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    o.connect(shaper).connect(f).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 3.3);
  }

  /** Zombie-Stöhnen aus Richtung/Entfernung. */
  groan(distance: number, pan: number) {
    const v = Math.max(0, 1 - distance / 25) * 0.35;
    if (v < 0.02 || !this.ctx) return;
    const base = 70 + Math.random() * 50;
    this.tone(base, 0.9 + Math.random() * 0.6, v, 'sawtooth', base * 0.7, 0, pan);
    this.burst(0.7, 300 + Math.random() * 200, 6, v * 0.8, 'bandpass', pan);
  }

  /** Jeden Frame: Herzschlag bei wenig Leben, gelegentliches Stöhnen. */
  tick(dt: number, health: number, dead: boolean, zombieSounds: () => { distance: number; pan: number } | null) {
    if (!this.ctx) return;
    if (!dead && health < 40) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) {
        this.heartTimer = 0.55 + health / 100;
        this.tone(55, 0.15, 0.5, 'sine', 40);
        this.tone(50, 0.12, 0.35, 'sine', 38, 0.18);
      }
    }
    this.groanTimer -= dt;
    if (this.groanTimer <= 0 && !this.voicesReady) {
      this.groanTimer = 0.8 + Math.random() * 2.2;
      const z = zombieSounds();
      if (z) this.groan(z.distance, z.pan);
    }
  }

  /** Spielereignisse auf Töne abbilden. */
  /** Kreischer: schriller, fallender Schrei. */
  scream() {
    this.tone(1900, 0.9, 0.14, 'sawtooth', 700);
    this.tone(2400, 0.7, 0.07, 'square', 900, 0.05);
    this.burst(0.8, 3200, 2, 0.12, 'bandpass');
  }

  /** Fetter Brocken platzt, Säure zischt. */
  acid() {
    this.burst(0.25, 400, 1, 0.35, 'lowpass');
    this.tone(90, 0.3, 0.2, 'sine', 40);
    this.burst(1.6, 5000, 0.7, 0.08, 'highpass', 0, 0.15);
  }

  /** Hunde knurren (Beginn der Hunderunde). */
  growl() {
    for (let i = 0; i < 3; i++) this.tone(70 + i * 9, 1.1, 0.12, 'sawtooth', 55, i * 0.35);
    this.burst(1.4, 300, 3, 0.1, 'bandpass');
  }

  /** Hund beißt/bellt. */
  bark() {
    this.tone(420, 0.12, 0.18, 'square', 260);
    this.burst(0.12, 900, 2, 0.15, 'bandpass');
  }

  /** Boss erscheint: tiefes Brüllen. */
  roar() {
    this.tone(95, 2.2, 0.22, 'sawtooth', 55);
    this.tone(142, 2.0, 0.12, 'sawtooth', 70, 0.1);
    this.burst(2.0, 500, 1, 0.15, 'lowpass');
  }

  /** Feuerregen: Rauschen von oben, dann dumpfes Fauchen. */
  fireRain() {
    this.tone(900, 0.5, 0.08, 'sine', 200);
    this.burst(0.5, 3000, 0.6, 0.15, 'highpass');
    this.burst(1.2, 400, 0.8, 0.35, 'lowpass', 0, 0.45);
    this.tone(70, 1.0, 0.25, 'sine', 40, 0.45);
  }

  /** Stampfer: dumpfes Dröhnen. */
  stomp() {
    this.tone(55, 0.9, 0.4, 'sine', 28);
    this.burst(0.6, 180, 0.7, 0.4, 'lowpass');
  }

  /** Helm oder Weste bricht: metallisches Klirren. */
  armorBreak() {
    [1250, 1870, 2630].forEach((f, i) => this.tone(f, 0.35, 0.09, 'triangle', f * 0.8, i * 0.015));
    this.burst(0.15, 4000, 1, 0.15, 'highpass');
  }

  /** Drop erscheint (leises Funkeln) oder wird genommen (Fanfare). */
  drop(action: 'neu' | 'weg' | 'genommen') {
    if (action === 'neu') { this.tone(1320, 0.18, 0.16, 'sine'); this.tone(1760, 0.22, 0.13, 'sine', undefined, 0.09); this.tone(2200, 0.3, 0.1, 'sine', undefined, 0.18); }
    if (action === 'genommen') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 0.12, 'triangle', undefined, i * 0.07));
  }

  onGameEvent(e: GameEvent, localIndex: number) {
    switch (e.kind) {
      case 'schuss': this.shot(e.weapon, e.player === localIndex); break;
      case 'treffer': if (e.player === localIndex) this.hit(e.kopf, e.kill); break;
      case 'spielerTreffer': if (e.player === localIndex) { this.hurt(); if (e.by === 'hund' && !this.voicesReady) this.bark(); } break;
      case 'zlaut': this.voices?.play(e.id, e.zk, e.cat, { x: e.x, y: e.y, z: e.z }, this.ear); break;
      case 'brett': this.board(); break;
      case 'kauf': if (e.player === localIndex) this.buy(); break;
      case 'kiste': this.box(e.state); break;
      case 'runde': this.roundStart(e.round, e.type); break;
      case 'schrei': if (!this.voices?.play(-1, 'kreischer', 'angriff', { x: e.x, y: 0, z: e.z }, this.ear)) this.scream(); break;
      case 'gefahr': if (e.hazard === 'saeure') this.acid(); break;
      case 'boss': this.roar(); break;
      case 'stampfer': this.stomp(); break;
      case 'panzer': this.armorBreak(); break;
      case 'nachladen': if (e.player === localIndex) this.reload(); break;
      case 'drop': this.drop(e.action); break;
      case 'effekt': if (e.type === 'feuerregen') this.fireRain(); break;
    }
  }
}
