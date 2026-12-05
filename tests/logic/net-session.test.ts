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

test('Prüfung #3: laufendes Spiel → zweiter Beitritt wird mit klarer Meldung abgelehnt', async () => {
  const host = new NetSession('lokal', { silenceMs: 400, keepaliveMs: 100 });
  const g1 = new NetSession('lokal', { silenceMs: 400, keepaliveMs: 100 });
  const code = await host.host();
  await g1.join(code, 2000);
  g1.send({ t: 'bye' });
  g1.close();
  await sleep(200);
  const g2 = new NetSession('lokal', { silenceMs: 400, keepaliveMs: 100 });
  const t0 = Date.now();
  await expect(g2.join(code, 3000)).rejects.toThrow('Raum ist besetzt');
  expect(Date.now() - t0).toBeLessThan(2000);
  host.close(); g2.close();
});
