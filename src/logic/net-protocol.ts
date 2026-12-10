import { ACTIONS, type Action } from './input-map';
import { WEAPON_IDS, type WeaponId } from './weapons';

type V3 = [number, number, number];

/** Kennwert für unendliche Reserve (Standardpistole) im u16-Feld. */
export const RESERVE_INFINITE = 0xffff;

export interface SnapPlayer {
  p: V3;
  yaw: number;
  pitch: number;
  hp: number;
  crouched: boolean;
  weapons: WeaponId[];
  held: number;
  ammo: number;
  reserve: number;
  /** Je getragener Waffe (Paket 2B): Bit 0–1 Aufrüst-Stufe, Bit 2–4 Seltenheit, Bit 5 liegt in der Presse. */
  mods?: number[];
  /** Je getragener Waffe: 0 = keine Munitionsart, sonst 1 + Index in AMMO_TYPES. */
  ammoTypes?: number[];
  /** Weste: Stufe 0 (keine) bis 3 und Haltbarkeit. */
  vest?: number;
  vestDur?: number;
  /** Paket 3: 0 lebt, 1 am Boden, 2 ausgeblutet; Restsekunden bis zum Ausbluten; Wiederbelebung 0–100 %. */
  life?: number;
  bleed?: number;
  revive?: number;
  /** Paket 4: Perks als Bitfeld (Reihenfolge PERK_IDS). */
  perks?: number;
  /** Spielplatz 0–3 (Koop bis 4); fehlt = Reihenfolge im Feld. */
  idx?: number;
}

/** Waffen-Zusatz in ein Byte packen (Aufrüstung, Seltenheit, Presse). */
export function packMods(upgrade: number, rarity: number, inPress: boolean): number {
  return (upgrade & 3) | ((rarity & 7) << 2) | (inPress ? 32 : 0);
}
export function unpackMods(b: number): { upgrade: number; rarity: number; inPress: boolean } {
  return { upgrade: b & 3, rarity: (b >> 2) & 7, inPress: (b & 32) !== 0 };
}
/** s: Zustand (0 zumFenster, 1 reisst, 2 durch, 3 jagt, 4 tot) + 8 wenn kriechend. */
/** k = Index in ZOMBIE_KINDS, a = Panzerung (Bit 0 Helm, Bit 1 Weste). */
export interface SnapZombie { id: number; p: V3; s: number; hp: number; k: number; a: number }

export type NetMsg =
  | {
      t: 'input'; seq: number;
      move: [number, number];
      /** Absolute Blickrichtung [yaw, pitch] – der Gast steuert seine Figur selbst. */
      look: [number, number];
      actions: number; // gehaltene Aktionen (Bitmaske)
      pressed: number; // seit der letzten Nachricht neu gedrückt (Bitmaske)
      p: V3;
      crouched: boolean;
    }
  | { t: 'snap'; tick: number; round: number; roundPause: boolean; gameOver: boolean; players: SnapPlayer[]; zombies: SnapZombie[]; /** Punkte je Spielplatz 0–3. */ points: number[]; roundType: number; doubleLeft: number }
  | { t: 'event'; kind: string; data: unknown }
  | { t: 'bye' };

const TYPE = { input: 1, snap: 2, event: 3, bye: 4 } as const;

const NO_WEAPON = 255;

export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeRoomCode(rng: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length)];
  return s;
}

export function packActions(isOn: (a: Action) => boolean): number {
  let m = 0;
  ACTIONS.forEach((a, i) => { if (isOn(a)) m |= 1 << i; });
  return m;
}
export function unpackActions(mask: number): Set<Action> {
  const s = new Set<Action>();
  ACTIONS.forEach((a, i) => { if (mask & (1 << i)) s.add(a); });
  return s;
}

/** Kleiner Schreib-/Lesekopf über einem DataView (little endian). */
class W {
  private buf = new ArrayBuffer(256);
  private dv = new DataView(this.buf);
  o = 0;
  private need(n: number) {
    if (this.o + n <= this.buf.byteLength) return;
    const nb = new ArrayBuffer(Math.max(this.buf.byteLength * 2, this.o + n));
    new Uint8Array(nb).set(new Uint8Array(this.buf));
    this.buf = nb; this.dv = new DataView(nb);
  }
  u8(v: number) { this.need(1); this.dv.setUint8(this.o, v); this.o += 1; }
  u16(v: number) { this.need(2); this.dv.setUint16(this.o, v, true); this.o += 2; }
  u32(v: number) { this.need(4); this.dv.setUint32(this.o, v, true); this.o += 4; }
  i32(v: number) { this.need(4); this.dv.setInt32(this.o, v, true); this.o += 4; }
  f32(v: number) { this.need(4); this.dv.setFloat32(this.o, v, true); this.o += 4; }
  bytes(b: Uint8Array) { this.u16(b.length); this.need(b.length); new Uint8Array(this.buf, this.o, b.length).set(b); this.o += b.length; }
  done(): ArrayBuffer { return this.buf.slice(0, this.o); }
}
class R {
  private dv: DataView;
  o = 0;
  constructor(private readonly buf: ArrayBuffer) { this.dv = new DataView(buf); }
  u8() { const v = this.dv.getUint8(this.o); this.o += 1; return v; }
  u16() { const v = this.dv.getUint16(this.o, true); this.o += 2; return v; }
  u32() { const v = this.dv.getUint32(this.o, true); this.o += 4; return v; }
  i32() { const v = this.dv.getInt32(this.o, true); this.o += 4; return v; }
  f32() { const v = this.dv.getFloat32(this.o, true); this.o += 4; return v; }
  bytes() { const n = this.u16(); const b = new Uint8Array(this.buf, this.o, n).slice(); this.o += n; return b; }
}

export function encode(m: NetMsg): ArrayBuffer {
  const w = new W();
  w.u8(TYPE[m.t]);
  switch (m.t) {
    case 'input':
      w.u32(m.seq); w.f32(m.move[0]); w.f32(m.move[1]); w.f32(m.look[0]); w.f32(m.look[1]);
      w.u16(m.actions); w.u16(m.pressed); w.f32(m.p[0]); w.f32(m.p[1]); w.f32(m.p[2]); w.u8(m.crouched ? 1 : 0);
      break;
    case 'snap':
      w.u32(m.tick); w.u16(m.round); w.u8((m.roundPause ? 1 : 0) | (m.gameOver ? 2 : 0));
      w.u8(m.points.length);
      for (const pt of m.points) w.i32(pt);
      w.u8(m.roundType); w.f32(m.doubleLeft);
      w.u8(m.players.length);
      for (const p of m.players) {
        w.f32(p.p[0]); w.f32(p.p[1]); w.f32(p.p[2]); w.f32(p.yaw); w.f32(p.pitch); w.f32(p.hp); w.u8(p.crouched ? 1 : 0);
        w.u8(p.weapons[0] !== undefined ? WEAPON_IDS.indexOf(p.weapons[0]) : NO_WEAPON);
        w.u8(p.weapons[1] !== undefined ? WEAPON_IDS.indexOf(p.weapons[1]) : NO_WEAPON);
        w.u8(p.weapons[2] !== undefined ? WEAPON_IDS.indexOf(p.weapons[2]) : NO_WEAPON); // Packesel
        w.u8(p.held); w.u16(p.ammo); w.u16(p.reserve === Infinity ? RESERVE_INFINITE : Math.min(p.reserve, RESERVE_INFINITE - 1));
        for (let k = 0; k < 3; k++) w.u8(p.mods?.[k] ?? 0);
        for (let k = 0; k < 3; k++) w.u8(p.ammoTypes?.[k] ?? 0);
        w.u8(p.vest ?? 0); w.u16(Math.round(p.vestDur ?? 0));
        w.u8(p.life ?? 0); w.u8(Math.ceil(p.bleed ?? 0)); w.u8(Math.round(p.revive ?? 0));
        w.u16(p.perks ?? 0);
        w.u8(p.idx ?? 0);
      }
      w.u8(m.zombies.length);
      for (const z of m.zombies) { w.u16(z.id); w.f32(z.p[0]); w.f32(z.p[1]); w.f32(z.p[2]); w.u8(z.s); w.f32(z.hp); w.u8(z.k); w.u8(z.a); }
      break;
    case 'event':
      w.bytes(new TextEncoder().encode(m.kind));
      w.bytes(new TextEncoder().encode(JSON.stringify(m.data ?? null)));
      break;
    case 'bye':
      break;
  }
  return w.done();
}

export function decode(b: ArrayBuffer): NetMsg {
  const r = new R(b);
  const t = r.u8();
  switch (t) {
    case TYPE.input: {
      const seq = r.u32();
      const move: [number, number] = [r.f32(), r.f32()];
      const look: [number, number] = [r.f32(), r.f32()];
      const actions = r.u16(), pressed = r.u16();
      const p: V3 = [r.f32(), r.f32(), r.f32()];
      return { t: 'input', seq, move, look, actions, pressed, p, crouched: r.u8() === 1 };
    }
    case TYPE.snap: {
      const tick = r.u32(), round = r.u16(), flags = r.u8();
      const points: number[] = [];
      for (let n = r.u8(), i = 0; i < n; i++) points.push(r.i32());
      const roundType = r.u8(), doubleLeft = r.f32();
      const players: SnapPlayer[] = [];
      for (let n = r.u8(), i = 0; i < n; i++) {
        const p: V3 = [r.f32(), r.f32(), r.f32()];
        const yaw = r.f32(), pitch = r.f32(), hp = r.f32(), crouched = r.u8() === 1;
        const w0 = r.u8(), w1 = r.u8(), w2 = r.u8();
        const weapons = [w0, w1, w2].filter((x) => x !== NO_WEAPON).map((x) => WEAPON_IDS[x]);
        const held = r.u8(), ammo = r.u16(), reserve = ((v) => (v === RESERVE_INFINITE ? Infinity : v))(r.u16());
        const mods = [r.u8(), r.u8(), r.u8()].slice(0, weapons.length);
        const ammoTypes = [r.u8(), r.u8(), r.u8()].slice(0, weapons.length);
        const vest = r.u8(), vestDur = r.u16();
        const life = r.u8(), bleed = r.u8(), revive = r.u8();
        const perks = r.u16();
        const idx = r.u8();
        players.push({ p, yaw, pitch, hp, crouched, weapons, held, ammo, reserve, mods, ammoTypes, vest, vestDur, life, bleed, revive, perks, idx });
      }
      const zombies: SnapZombie[] = [];
      for (let n = r.u8(), i = 0; i < n; i++) {
        const id = r.u16();
        const p: V3 = [r.f32(), r.f32(), r.f32()];
        const st = r.u8(), hp = r.f32();
        zombies.push({ id, p, s: st, hp, k: r.u8(), a: r.u8() });
      }
      return { t: 'snap', tick, round, roundPause: !!(flags & 1), gameOver: !!(flags & 2), players, zombies, points, roundType, doubleLeft };
    }
    case TYPE.event: {
      const kind = new TextDecoder().decode(r.bytes());
      const data = JSON.parse(new TextDecoder().decode(r.bytes()));
      return { t: 'event', kind, data };
    }
    case TYPE.bye:
      return { t: 'bye' };
    default:
      throw new Error(`Unbekannte Nachricht ${t}`);
  }
}

/** Gast: stellt Zombies mit fester Verzögerung zwischen zwei Schnappschüssen dar. */
export class SnapshotInterpolator {
  private buf: { time: number; zombies: Map<number, SnapZombie> }[] = [];
  constructor(private readonly delaySec = 0.1) {}

  push(time: number, zombies: SnapZombie[]) {
    this.buf.push({ time, zombies: new Map(zombies.map((z) => [z.id, z])) });
    if (this.buf.length > 30) this.buf.shift();
  }

  sample(now: number): Map<number, SnapZombie> {
    const t = now - this.delaySec;
    if (this.buf.length === 0) return new Map();
    let i = this.buf.length - 1;
    while (i > 0 && this.buf[i - 1].time > t) i--;
    const b = this.buf[i];
    const a = this.buf[Math.max(0, i - 1)];
    if (a === b || t >= b.time) return b.zombies;
    const k = Math.max(0, Math.min(1, (t - a.time) / (b.time - a.time)));
    const out = new Map<number, SnapZombie>();
    for (const [id, zb] of b.zombies) {
      const za = a.zombies.get(id);
      if (!za) { out.set(id, zb); continue; }
      out.set(id, { ...zb, p: [za.p[0] + (zb.p[0] - za.p[0]) * k, za.p[1] + (zb.p[1] - za.p[1]) * k, za.p[2] + (zb.p[2] - za.p[2]) * k] });
    }
    return out;
  }
}

/** Gast: verwirft Schnappschüsse, die älter sind als der zuletzt übernommene (Pakete kommen ungeordnet). */
export class TickFilter {
  private last = -1;
  accept(tick: number): boolean {
    if (tick <= this.last) return false;
    this.last = tick;
    return true;
  }
}

/** Zeit, in der der Gast nach eigenem Waffenwechsel die Angabe des Hosts ignoriert (Laufzeit hin und zurück). */
export const LOCAL_SWITCH_GRACE_SEC = 0.3;

/** Welche Waffe der Gast hält: kurz nach eigenem Wechsel die eigene, sonst die des Hosts. */
export function resolveHeld(localHeld: number, hostHeld: number, nowSec: number, graceUntilSec: number): number {
  return nowSec < graceUntilSec ? localHeld : hostHeld;
}
