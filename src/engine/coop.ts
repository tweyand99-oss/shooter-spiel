import { packActions, TickFilter } from '../logic/net-protocol';
import type { PlayerInput } from '../logic/input-map';
import type { Game, GameEvent } from './game';
import { RemoteInput, type NetSession } from './net';

export const SNAP_HZ = 20;
export const INPUT_HZ = 30;

/**
 * Host: Eingaben der Gäste (bis zu 3) übernehmen, 20× pro Sekunde Schnappschüsse an alle senden,
 * Ereignisse weiterreichen. Gäste können jederzeit beitreten (Platz 1–3) und gehen.
 */
export function attachHost(game: Game, net: NetSession, onGuestJoined: (index: number) => void, onGuestLeft: (index: number) => void, myFigure: () => string = () => 'standard') {
  const remotes = new Map<number, RemoteInput>();
  const figures = new Map<number, string>();
  const join = (index: number) => {
    const remote = new RemoteInput();
    remotes.set(index, remote);
    game.addRemotePlayer(index, remote);
    onGuestJoined(index);
  };
  net.peerIndices.forEach(join); // schon verbunden, bevor das Spiel stand
  net.onPeerJoined(join);
  net.onMessage((m, from) => {
    if (m.t === 'input') remotes.get(from)?.apply(m);
    else if (m.t === 'event' && m.kind === 'figur') {
      const id = String((m.data as { id?: unknown })?.id ?? 'standard');
      figures.set(from, id);
      void game.setAvatarFigure(from, id);
    }
  });
  /** Wird pro Host-Frame aufgerufen (Tasten der Gäste auswerten). */
  const updateRemotes = () => { for (const r of remotes.values()) r.update(); };
  // Figuren aller Spieler regelmäßig an alle (kommt auch bei spätem Beitritt an)
  setInterval(() => {
    if (!net.connected) return;
    net.send({ t: 'event', kind: 'figur', data: { player: 0, id: myFigure() } });
    for (const [i, id] of figures) if (remotes.has(i)) net.send({ t: 'event', kind: 'figur', data: { player: i, id } });
  }, 2000);
  let tick = 0;
  setInterval(() => { if (net.connected) net.send(game.makeSnapshot(tick++)); }, 1000 / SNAP_HZ);

  game.onEvent((e: GameEvent) => {
    if (!net.connected) return;
    const fwd = (kind: string, data: Record<string, unknown>) => net.send({ t: 'event', kind, data });
    switch (e.kind) {
      case 'brett': fwd('brett', { id: e.id, boards: e.boards }); break;
      case 'kiste': fwd('kiste', { state: e.state, weapon: e.weapon ?? null, spot: e.spot, owner: e.owner }); break;
      case 'kauf': if (e.what.startsWith('zone:')) fwd('zone', { zone: e.what.slice(5) }); break;
      case 'treffer': if (e.player !== game.localIndex) fwd('treffer', { player: e.player, kopf: e.kopf, kill: e.kill }); break;
      case 'spielerTreffer': if (e.player !== game.localIndex) fwd('spielerTreffer', { player: e.player, dmg: e.dmg, by: e.by ?? null }); break;
      case 'stoss': fwd('stoss', { player: e.player, dx: e.dx, dz: e.dz }); break;
      case 'schuss': fwd('schuss', { player: e.player, weapon: e.weapon }); break; // Gäste verwerfen ihre eigenen
      case 'runde': fwd('runde', { round: e.round, type: e.type }); break;
      case 'spielEnde': fwd('spielEnde', { round: e.round }); break;
      case 'drop': fwd('drop', { action: e.action, id: e.id, drop: e.drop ?? null, by: e.by ?? -1, name: e.name ?? null }); break;
      case 'gefahr': fwd('gefahr', { hazard: e.hazard, x: e.x, z: e.z, ttl: e.ttl }); break;
      case 'schrei': fwd('schrei', { x: e.x, z: e.z }); break;
      case 'stampfer': fwd('stampfer', { x: e.x, z: e.z }); break;
      case 'panzer': fwd('panzer', { part: e.part }); break;
      case 'boss': fwd('boss', { round: e.round }); break;
      case 'effekt': fwd('effekt', { type: e.type, points: e.points.map((v) => Math.round(v * 100) / 100), player: e.player, weapon: e.weapon }); break;
    }
  });

  net.onPeerLeft((index) => {
    remotes.get(index)?.releaseAll();
    remotes.delete(index);
    figures.delete(index);
    game.removeSlot(index);
    onGuestLeft(index);
  });
  return { updateRemotes, get guestCount() { return remotes.size; } };
}

/** Gast: Schnappschüsse/Ereignisse anwenden und 30× pro Sekunde die eigenen Eingaben senden. */
export function attachGuest(game: Game, net: NetSession, input: PlayerInput, onHostLeft: () => void, myFigure: () => string = () => 'standard') {
  setInterval(() => { if (net.connected) net.send({ t: 'event', kind: 'figur', data: { player: net.index, id: myFigure() } }); }, 2000);
  let seq = 0;
  let pendingPressed = 0;
  const ticks = new TickFilter();
  net.onMessage((m) => {
    if (m.t === 'snap') { if (ticks.accept(m.tick)) game.applySnapshot(m, performance.now() / 1000); }
    else if (m.t === 'event') {
      const data = (m.data ?? {}) as Record<string, unknown>;
      if (m.kind === 'schuss' && Number(data.player) === game.localIndex) return; // eigener Schuss läuft schon lokal
      game.applyNetEvent(m.kind, data);
    }
  });
  setInterval(() => {
    if (!net.connected) return;
    const blocked = game.localInputBlocked;
    const p = game.local.player;
    net.send({
      t: 'input', seq: seq++,
      move: blocked ? [0, 0] : input.move(),
      look: [p.yaw, p.pitch],
      actions: blocked ? 0 : packActions((a) => input.isDown(a)),
      pressed: blocked ? 0 : pendingPressed,
      p: [p.position.x, p.position.y, p.position.z],
      crouched: p.crouched || p.downed, // liegend: Figur beim Host geduckt zeigen
    });
    pendingPressed = 0;
  }, 1000 / INPUT_HZ);
  net.onPeerLeft(onHostLeft);
  return {
    /** Nach input.update() jeden Frame aufrufen, damit kurze Tastendrücke nicht verloren gehen. */
    onFrame() { if (!game.localInputBlocked) pendingPressed |= packActions((a) => input.pressed(a)); },
  };
}
