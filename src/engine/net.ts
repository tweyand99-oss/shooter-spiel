import Peer, { type DataConnection } from 'peerjs';
import { encode, decode, makeRoomCode, unpackActions, type NetMsg } from '../logic/net-protocol';
import type { Action, PlayerInput } from '../logic/input-map';

export const JOIN_TIMEOUT_MS = 15_000;
/** Ohne Nachricht so lange → Mitspieler gilt als weg (Tab zu, Absturz, Netz weg). */
export const SILENCE_TIMEOUT_MS = 6_000;
const PEER_PREFIX = 'glutfeld-';
const FAIL = () => new Error('Verbindung fehlgeschlagen');
export const BUSY_TEXT = 'Raum ist besetzt – dort läuft schon ein Spiel.';
/** Ein Byte 0 = Lebenszeichen (hält die Verbindung offen, solange noch geladen wird). */
const HEARTBEAT = new Uint8Array([0]).buffer;

export type NetBackend = 'peerjs' | 'lokal';

interface Link {
  sendReliable(b: ArrayBuffer): void;
  sendFast(b: ArrayBuffer): void;
  close(): void;
}

const toBuffer = async (d: unknown): Promise<ArrayBuffer | null> => {
  if (d instanceof ArrayBuffer) return d;
  if (ArrayBuffer.isView(d)) return d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer;
  if (typeof Blob !== 'undefined' && d instanceof Blob) return d.arrayBuffer();
  return null;
};

export const FULL_TEXT = 'Raum ist voll – es spielen schon 4 Leute.';
const FULL = () => new Error(FULL_TEXT);
/** Gäste je Raum (Host + 3 = 4 Spieler wie bei CoD) [T 10.12.]. */
export const MAX_GUESTS = 3;

interface PeerState { link: Link; lastHeard: number }

/** Lokale Steuernachrichten (BroadcastChannel); Daten tragen Absender und Empfänger. */
type LocalMsg =
  | { k: 'hallo'; id: string }
  | { k: 'willkommen'; id: string; index: number }
  | { k: 'voll'; id: string }
  | { k: 'daten'; from: number; to: number; b: ArrayBuffer };

/**
 * Verbindung für den Koop mit bis zu 4 Spielern. Der Host öffnet einen Raum (5-stelliger Code),
 * bis zu 3 Gäste treten bei – auch während des Spiels. Jeder Gast bekommt einen festen Platz 1–3.
 * Schnappschüsse gehen über einen unzuverlässigen Kanal, alles andere zuverlässig.
 * Backend „peerjs“ = echtes Internet (öffentlicher PeerJS-Vermittler, WebRTC),
 * „lokal“ = mehrere Tabs im selben Browser (BroadcastChannel, für Tests).
 */
export class NetSession {
  role: 'host' | 'gast' | null = null;
  code = '';
  /** Eigener Platz: Host 0, Gast 1–3 (vom Host vergeben). */
  index = 0;
  private readonly peers = new Map<number, PeerState>();
  private peer: Peer | null = null;
  private bc: BroadcastChannel | null = null;
  private readonly localId = Math.random().toString(36).slice(2);
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private keepalive: ReturnType<typeof setInterval> | null = null;
  private msgCbs: ((m: NetMsg, from: number) => void)[] = [];
  private joinCbs: ((index: number) => void)[] = [];
  private leftCbs: ((index: number) => void)[] = [];
  private readonly silenceMs: number;
  private readonly keepaliveMs: number;

  constructor(readonly backend: NetBackend = 'peerjs', opts: { silenceMs?: number; keepaliveMs?: number } = {}) {
    this.silenceMs = opts.silenceMs ?? SILENCE_TIMEOUT_MS;
    this.keepaliveMs = opts.keepaliveMs ?? 1000;
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => { try { this.send({ t: 'bye' }); } catch { /* egal */ } });
    }
  }

  /** Mindestens ein Mitspieler verbunden. */
  get connected(): boolean { return this.peers.size > 0; }
  /** Plätze der verbundenen Mitspieler (Host: Gäste; Gast: [0]). */
  get peerIndices(): number[] { return [...this.peers.keys()]; }

  onMessage(cb: (m: NetMsg, from: number) => void) { this.msgCbs.push(cb); }
  onPeerJoined(cb: (index: number) => void) { this.joinCbs.push(cb); }
  onPeerLeft(cb: (index: number) => void) { this.leftCbs.push(cb); }

  /** An alle Mitspieler (Host) bzw. an den Host (Gast). */
  send(m: NetMsg) {
    for (const i of this.peers.keys()) this.sendTo(i, m);
  }

  sendTo(index: number, m: NetMsg) {
    const ps = this.peers.get(index);
    if (!ps) return;
    const b = encode(m);
    if (m.t === 'snap') ps.link.sendFast(b);
    else ps.link.sendReliable(b);
  }

  /** Raum öffnen; liefert den Raumcode, sobald der Raum erreichbar ist. */
  async host(): Promise<string> {
    this.role = 'host';
    this.index = 0;
    this.startTimers();
    return this.backend === 'lokal' ? this.hostLocal() : this.hostPeer();
  }

  /** Einem Raum beitreten; scheitert nach höchstens 15 s mit „Verbindung fehlgeschlagen“. */
  async join(code: string, timeoutMs = JOIN_TIMEOUT_MS): Promise<void> {
    this.role = 'gast';
    this.code = code.trim().toUpperCase();
    const attempt = this.backend === 'lokal' ? this.joinLocal(this.code) : this.joinPeer(this.code);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(FAIL()), timeoutMs); });
    try {
      await Promise.race([attempt, timeout]);
      this.startTimers();
    } catch (e) {
      this.close();
      const msg = e instanceof Error ? e.message : '';
      throw msg === BUSY_TEXT || msg === FULL_TEXT ? e : FAIL();
    } finally {
      clearTimeout(timer);
    }
  }

  close() {
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
    if (this.keepalive) clearInterval(this.keepalive);
    this.keepalive = null;
    for (const ps of this.peers.values()) ps.link.close();
    this.peers.clear();
    this.peer?.destroy();
    this.peer = null;
    this.bc?.close();
    this.bc = null;
  }

  // --- gemeinsame Verarbeitung -------------------------------------------

  private startTimers() {
    if (this.keepalive) clearInterval(this.keepalive);
    this.keepalive = setInterval(() => { for (const ps of this.peers.values()) ps.link.sendReliable(HEARTBEAT); }, this.keepaliveMs);
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = setInterval(() => {
      const now = performance.now();
      for (const [i, ps] of [...this.peers]) if (now - ps.lastHeard > this.silenceMs) this.peerLeft(i);
    }, Math.min(1000, this.silenceMs / 4));
  }

  private async receive(raw: unknown, from: number) {
    const b = await toBuffer(raw);
    if (!b) return;
    const ps = this.peers.get(from);
    if (ps) ps.lastHeard = performance.now();
    if (b.byteLength === 1 && new Uint8Array(b)[0] === 0) return; // nur Lebenszeichen
    let m: NetMsg;
    try { m = decode(b); } catch { return; }
    if (m.t === 'bye') { this.peerLeft(from); return; }
    this.msgCbs.forEach((cb) => cb(m, from));
  }

  private established(index: number, link: Link) {
    this.peers.set(index, { link, lastHeard: performance.now() });
    if (this.role === 'host') this.joinCbs.forEach((cb) => cb(index));
  }

  private peerLeft(index: number) {
    const ps = this.peers.get(index);
    if (!ps) return;
    this.peers.delete(index);
    ps.link.close();
    this.leftCbs.forEach((cb) => cb(index));
  }

  /** Kleinster freier Gast-Platz 1–3, sonst null (Raum voll). */
  private freeIndex(): number | null {
    for (let i = 1; i <= MAX_GUESTS; i++) if (!this.peers.has(i)) return i;
    return null;
  }

  // --- lokal (BroadcastChannel) ------------------------------------------

  private async hostLocal(): Promise<string> {
    this.code = makeRoomCode();
    this.bc = new BroadcastChannel(PEER_PREFIX + this.code);
    const bc = this.bc;
    const byId = new Map<string, number>();
    bc.onmessage = (e: MessageEvent<LocalMsg>) => {
      const m = e.data;
      if (m.k === 'hallo') {
        const known = byId.get(m.id);
        if (known !== undefined && this.peers.has(known)) { bc.postMessage({ k: 'willkommen', id: m.id, index: known }); return; }
        const idx = this.freeIndex();
        if (idx === null) { bc.postMessage({ k: 'voll', id: m.id }); return; }
        byId.set(m.id, idx);
        bc.postMessage({ k: 'willkommen', id: m.id, index: idx });
        this.established(idx, this.localLink(bc, 0, idx));
      } else if (m.k === 'daten' && m.to === 0) {
        void this.receive(m.b, m.from);
      }
    };
    return this.code;
  }

  private joinLocal(code: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const bc = new BroadcastChannel(PEER_PREFIX + code);
      this.bc = bc;
      bc.onmessage = (e: MessageEvent<LocalMsg>) => {
        const m = e.data;
        if (m.k === 'voll' && m.id === this.localId && !this.connected) reject(FULL());
        else if (m.k === 'willkommen' && m.id === this.localId && !this.connected) {
          this.index = m.index;
          this.established(0, this.localLink(bc, m.index, 0));
          resolve();
        } else if (m.k === 'daten' && m.from === 0 && (m.to === this.index || m.to === -1) && this.connected) {
          void this.receive(m.b, 0);
        }
      };
      const hallo: LocalMsg = { k: 'hallo', id: this.localId };
      bc.postMessage(hallo);
      // Host könnte erst gleich bereit sein: ein paarmal wiederholen
      const again = setInterval(() => { if (this.connected || !this.bc) clearInterval(again); else bc.postMessage(hallo); }, 500);
    });
  }

  private localLink(bc: BroadcastChannel, from: number, to: number): Link {
    const post = (b: ArrayBuffer) => { try { bc.postMessage({ k: 'daten', from, to, b } satisfies LocalMsg); } catch { /* Kanal zu */ } };
    return { sendReliable: post, sendFast: post, close: () => { /* Kanal gehört der Sitzung */ } };
  }

  // --- PeerJS (WebRTC über den öffentlichen Vermittler) -----------------

  private hostPeer(): Promise<string> {
    return new Promise((resolve, reject) => {
      const tryCode = (left: number) => {
        this.code = makeRoomCode();
        const peer = new Peer(PEER_PREFIX + this.code, { debug: 0 });
        this.peer = peer;
        let opened = false;
        // je Gast (PeerJS-ID) beide Kanäle sammeln
        const pending = new Map<string, { reliable?: DataConnection; fast?: DataConnection; index?: number }>();
        peer.on('open', () => { opened = true; resolve(this.code); });
        peer.on('error', (err: { type?: string }) => {
          if (err.type === 'unavailable-id' && left > 0) { peer.destroy(); tryCode(left - 1); return; }
          if (!opened) reject(FAIL());
        });
        peer.on('connection', (conn) => {
          const entry = pending.get(conn.peer) ?? {};
          pending.set(conn.peer, entry);
          if (entry.index === undefined && this.freeIndex() === null) {
            // schon 3 Gäste: höflich ablehnen
            conn.on('open', () => { if (conn.label === 'zuverlaessig') void conn.send('voll'); setTimeout(() => conn.close(), 500); });
            return;
          }
          conn.on('data', (d) => { if (entry.index !== undefined) void this.receive(d, entry.index); });
          conn.on('close', () => {
            if (conn === entry.reliable && entry.index !== undefined) { pending.delete(conn.peer); this.peerLeft(entry.index); }
          });
          conn.on('open', () => {
            if (conn.label === 'schnell') entry.fast = conn; else entry.reliable = conn;
            if (entry.reliable && entry.fast && entry.index === undefined) {
              const idx = this.freeIndex();
              if (idx === null) { void entry.reliable.send('voll'); setTimeout(() => { entry.reliable?.close(); entry.fast?.close(); }, 500); return; }
              entry.index = idx;
              void entry.reliable.send(`platz:${idx}`);
              this.established(idx, this.peerLink(entry.reliable, entry.fast));
            }
          });
        });
      };
      tryCode(3);
    });
  }

  private joinPeer(code: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;
      peer.on('error', () => reject(FAIL()));
      peer.on('open', () => {
        const opts = { serialization: 'raw' as const };
        const reliable = peer.connect(PEER_PREFIX + code, { ...opts, label: 'zuverlaessig', reliable: true });
        const fast = peer.connect(PEER_PREFIX + code, { ...opts, label: 'schnell', reliable: false });
        let open = 0;
        let placed = false;
        const ready = () => {
          if (open === 2 && placed && !this.connected) { this.established(0, this.peerLink(reliable, fast)); resolve(); }
        };
        for (const c of [reliable, fast]) {
          c.on('data', (d) => {
            if (d === 'voll' || d === 'besetzt') reject(FULL());
            else if (typeof d === 'string' && d.startsWith('platz:')) { this.index = Number(d.slice(6)); placed = true; ready(); }
            else void this.receive(d, 0);
          });
          c.on('error', () => reject(FAIL()));
          c.on('open', () => { open++; ready(); });
        }
        reliable.on('close', () => { if (this.connected) this.peerLeft(0); });
      });
    });
  }

  private peerLink(reliable: DataConnection, fast: DataConnection): Link {
    return {
      sendReliable: (b) => { if (reliable.open) void reliable.send(b); },
      sendFast: (b) => { if (fast.open) void fast.send(b); },
      close: () => { reliable.close(); fast.close(); },
    };
  }
}

/** Host-Seite: Eingaben des Gastes als PlayerInput für dessen Figur. */
export class RemoteInput implements PlayerInput {
  device: 'maus' | 'controller' = 'maus';
  yaw = 0;
  pitch = 0;
  pos: [number, number, number] = [0, 0, 0];
  crouched = false;
  hasData = false;
  private down = new Set<Action>();
  private prevDown = new Set<Action>();
  private pendingPressed = new Set<Action>();
  private pressedNow = new Set<Action>();
  private mv: [number, number] = [0, 0];

  apply(m: Extract<NetMsg, { t: 'input' }>) {
    this.down = unpackActions(m.actions);
    for (const a of unpackActions(m.pressed)) this.pendingPressed.add(a);
    this.mv = m.move;
    this.yaw = m.look[0];
    this.pitch = m.look[1];
    this.pos = m.p;
    this.crouched = m.crouched;
    this.hasData = true;
  }

  /** Einmal pro Host-Frame vor dem Spiel-Update aufrufen. */
  update() {
    this.pressedNow = new Set(this.pendingPressed);
    for (const a of this.down) if (!this.prevDown.has(a)) this.pressedNow.add(a);
    this.pendingPressed.clear();
    this.prevDown = new Set(this.down);
  }

  isDown(a: Action) { return this.down.has(a); }
  pressed(a: Action) { return this.pressedNow.has(a); }
  look(): [number, number] { return [0, 0]; }
  move(): [number, number] { return this.mv; }

  releaseAll() { this.down.clear(); this.pendingPressed.clear(); this.mv = [0, 0]; }
}
