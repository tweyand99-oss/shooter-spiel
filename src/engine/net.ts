import Peer, { type DataConnection } from 'peerjs';
import { encode, decode, makeRoomCode, unpackActions, type NetMsg } from '../logic/net-protocol';
import type { Action, PlayerInput } from '../logic/input-map';

export const JOIN_TIMEOUT_MS = 15_000;
/** Ohne Nachricht so lange → Mitspieler gilt als weg (Tab zu, Absturz, Netz weg). */
export const SILENCE_TIMEOUT_MS = 6_000;
const PEER_PREFIX = 'glutfeld-';
const FAIL = () => new Error('Verbindung fehlgeschlagen');
export const BUSY_TEXT = 'Raum ist besetzt – dort läuft schon ein Spiel.';
const BUSY = () => new Error(BUSY_TEXT);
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

/**
 * Verbindung für den 2-Spieler-Koop. Host öffnet einen Raum (5-stelliger Code),
 * der Gast tritt bei. Schnappschüsse gehen über einen unzuverlässigen Kanal,
 * alles andere zuverlässig.
 * Backend „peerjs“ = echtes Internet (öffentlicher PeerJS-Vermittler, WebRTC),
 * „lokal“ = zwei Tabs im selben Browser (BroadcastChannel, für Tests).
 */
export class NetSession {
  role: 'host' | 'gast' | null = null;
  code = '';
  connected = false;
  private link: Link | null = null;
  private peer: Peer | null = null;
  private bc: BroadcastChannel | null = null;
  private lastHeard = 0;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private leftFired = false;
  private msgCbs: ((m: NetMsg) => void)[] = [];
  private joinCbs: (() => void)[] = [];
  private leftCbs: (() => void)[] = [];

  private readonly silenceMs: number;
  private readonly keepaliveMs: number;
  private keepalive: ReturnType<typeof setInterval> | null = null;
  private hadGuest = false;

  constructor(readonly backend: NetBackend = 'peerjs', opts: { silenceMs?: number; keepaliveMs?: number } = {}) {
    this.silenceMs = opts.silenceMs ?? SILENCE_TIMEOUT_MS;
    this.keepaliveMs = opts.keepaliveMs ?? 1000;
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => { try { this.send({ t: 'bye' }); } catch { /* egal */ } });
    }
  }

  onMessage(cb: (m: NetMsg) => void) { this.msgCbs.push(cb); }
  onPeerJoined(cb: () => void) { this.joinCbs.push(cb); }
  onPeerLeft(cb: () => void) { this.leftCbs.push(cb); }

  send(m: NetMsg) {
    if (!this.link) return;
    const b = encode(m);
    if (m.t === 'snap') this.link.sendFast(b);
    else this.link.sendReliable(b);
  }

  /** Raum öffnen; liefert den Raumcode, sobald der Raum erreichbar ist. */
  async host(): Promise<string> {
    this.role = 'host';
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
    } catch (e) {
      this.close();
      throw e instanceof Error && e.message === BUSY_TEXT ? e : FAIL();
    } finally {
      clearTimeout(timer);
    }
  }

  close() {
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
    if (this.keepalive) clearInterval(this.keepalive);
    this.keepalive = null;
    this.link?.close();
    this.link = null;
    this.peer?.destroy();
    this.peer = null;
    this.bc?.close();
    this.bc = null;
    this.connected = false;
  }

  // --- gemeinsame Verarbeitung -------------------------------------------

  private async receive(raw: unknown) {
    const b = await toBuffer(raw);
    if (!b) return;
    this.lastHeard = performance.now();
    if (b.byteLength === 1 && new Uint8Array(b)[0] === 0) return; // nur Lebenszeichen
    let m: NetMsg;
    try { m = decode(b); } catch { return; }
    if (m.t === 'bye') { this.peerLeft(); return; }
    this.msgCbs.forEach((cb) => cb(m));
  }

  private established(link: Link) {
    this.link = link;
    this.connected = true;
    this.leftFired = false;
    this.lastHeard = performance.now();
    if (this.watchdog) clearInterval(this.watchdog);
    if (this.role === 'host') this.hadGuest = true;
    if (this.keepalive) clearInterval(this.keepalive);
    this.keepalive = setInterval(() => { if (this.connected) this.link?.sendReliable(HEARTBEAT); }, this.keepaliveMs);
    this.watchdog = setInterval(() => {
      if (this.connected && performance.now() - this.lastHeard > this.silenceMs) this.peerLeft();
    }, Math.min(1000, this.silenceMs / 4));
    if (this.role === 'host') this.joinCbs.forEach((cb) => cb());
  }

  private peerLeft() {
    if (this.leftFired) return;
    this.leftFired = true;
    this.connected = false;
    this.link = null;
    this.leftCbs.forEach((cb) => cb());
  }

  // --- lokal (BroadcastChannel) ------------------------------------------

  private async hostLocal(): Promise<string> {
    this.code = makeRoomCode();
    this.bc = new BroadcastChannel(PEER_PREFIX + this.code);
    const bc = this.bc;
    bc.onmessage = (e) => {
      if (e.data === 'hallo' && this.hadGuest) {
        bc.postMessage('besetzt');
      } else if (e.data === 'hallo' && !this.connected) {
        bc.postMessage('willkommen');
        this.established(this.localLink(bc));
      } else if (e.data instanceof ArrayBuffer) {
        void this.receive(e.data);
      }
    };
    return this.code;
  }

  private joinLocal(code: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const bc = new BroadcastChannel(PEER_PREFIX + code);
      this.bc = bc;
      bc.onmessage = (e) => {
        if (e.data === 'besetzt' && !this.connected) {
          reject(BUSY());
        } else if (e.data === 'willkommen' && !this.connected) {
          this.established(this.localLink(bc));
          resolve();
        } else if (e.data instanceof ArrayBuffer) {
          void this.receive(e.data);
        }
      };
      bc.postMessage('hallo');
      // Host könnte erst gleich bereit sein: ein paarmal wiederholen
      const again = setInterval(() => { if (this.connected || !this.bc) clearInterval(again); else bc.postMessage('hallo'); }, 500);
    });
  }

  private localLink(bc: BroadcastChannel): Link {
    return { sendReliable: (b) => bc.postMessage(b), sendFast: (b) => bc.postMessage(b), close: () => bc.close() };
  }

  // --- PeerJS (WebRTC über den öffentlichen Vermittler) -----------------

  private hostPeer(): Promise<string> {
    return new Promise((resolve, reject) => {
      const tryCode = (left: number) => {
        this.code = makeRoomCode();
        const peer = new Peer(PEER_PREFIX + this.code, { debug: 0 });
        this.peer = peer;
        let reliable: DataConnection | null = null;
        let fast: DataConnection | null = null;
        peer.on('open', () => resolve(this.code));
        peer.on('error', (err: { type?: string }) => {
          if (err.type === 'unavailable-id' && left > 0) { peer.destroy(); tryCode(left - 1); return; }
          if (!this.connected) reject(FAIL());
        });
        peer.on('connection', (conn) => {
          if (this.hadGuest || (this.connected && conn.label === 'zuverlaessig')) {
            // Spiel läuft schon: höflich ablehnen
            conn.on('open', () => { if (conn.label === 'zuverlaessig') void conn.send('besetzt'); setTimeout(() => conn.close(), 500); });
            return;
          }
          conn.on('data', (d) => void this.receive(d));
          conn.on('close', () => { if (conn === reliable) this.peerLeft(); });
          conn.on('open', () => {
            if (conn.label === 'schnell') fast = conn; else reliable = conn;
            if (reliable && fast && !this.connected) this.established(this.peerLink(reliable, fast));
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
        for (const c of [reliable, fast]) {
          c.on('data', (d) => { if (d === 'besetzt') reject(BUSY()); else void this.receive(d); });
          c.on('error', () => reject(FAIL()));
          c.on('open', () => {
            if (++open === 2) { this.established(this.peerLink(reliable, fast)); resolve(); }
          });
        }
        reliable.on('close', () => { if (this.connected) this.peerLeft(); });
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
