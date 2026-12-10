import { test, expect } from 'vitest';
import { NetSession } from '../../src/engine/net';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('Prüfung #2: ohne Spielnachrichten bleibt die Verbindung dank Lebenszeichen bestehen', async () => {
  const host = new NetSession('lokal', { silenceMs: 400, keepaliveMs: 100 });
  const guest = new NetSession('lokal', { silenceMs: 400, keepaliveMs: 100 });
  let left = 0;
  host.onPeerLeft(() => left++);
  guest.onPeerLeft(() => left++);
  const code = await host.host();
  await guest.join(code, 2000);
  await sleep(1200); // beide laden noch – keine Spielnachrichten
  expect(left).toBe(0);
  expect(host.connected && guest.connected).toBe(true);
  host.close(); guest.close();
});

test('Koop bis 4: drei Gäste bekommen Platz 1–3, der vierte wird mit „Raum ist voll“ abgelehnt', async () => {
  const opts = { silenceMs: 400, keepaliveMs: 100 };
  const host = new NetSession('lokal', opts);
  const joined: number[] = [];
  host.onPeerJoined((i) => joined.push(i));
  const code = await host.host();
  const guests = [new NetSession('lokal', opts), new NetSession('lokal', opts), new NetSession('lokal', opts)];
  for (const g of guests) await g.join(code, 2000);
  expect(guests.map((g) => g.index)).toEqual([1, 2, 3]);
  expect(joined).toEqual([1, 2, 3]);
  const g4 = new NetSession('lokal', opts);
  const t0 = Date.now();
  await expect(g4.join(code, 3000)).rejects.toThrow('Raum ist voll');
  expect(Date.now() - t0).toBeLessThan(2000);
  // Nachrichten gehen nur an den richtigen Gast
  const got: number[] = [];
  guests.forEach((g, k) => g.onMessage(() => got.push(k + 1)));
  host.sendTo(2, { t: 'event', kind: 'test', data: {} });
  await sleep(100);
  expect(got).toEqual([2]);
  // ein Gast geht → sein Platz wird wieder frei
  guests[1].send({ t: 'bye' });
  guests[1].close();
  await sleep(200);
  expect(host.peerIndices.sort()).toEqual([1, 3]);
  const again = new NetSession('lokal', opts);
  await again.join(code, 2000);
  expect(again.index).toBe(2);
  host.close(); g4.close(); again.close(); guests.forEach((g) => g.close());
});
