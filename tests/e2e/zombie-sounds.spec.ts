import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

// Paket 1.6: Zombie-Stimmen aus Dateien.
test('Zombie-Laute: Treffer meldet Schmerz, Tod meldet Tod (mit Art und Ort); Dateien sind abrufbar', async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
  const r = await page.evaluate(async () => {
    const w = window as Any;
    const game = w.__game.game;
    const ev: Any[] = [];
    game.onEvent((e: Any) => { if (e.kind === 'zlaut') ev.push(e); });
    const z = game.zombies.spawn({ x: -10, y: 0, z: 0 }, 300, 'gehen', undefined, undefined, 'brocken');
    z.frozen = true;
    w.__step(1);
    game.zombies.hit(z, 'brust', 50, 0);
    game.zombies.hit(z, 'brust', 50, 0); // sofort danach: kein zweiter Schmerz-Laut
    w.__step(60);
    game.zombies.hit(z, 'kopf', 1000, 0);
    const files = await Promise.all(['brocken_tod_1', 'normal_idle_1', 'hund_angriff_1'].map((n) => fetch(`./assets/sounds/zombies/${n}.ogg`).then((x) => x.status)));
    return { ev: ev.map((e) => `${e.zk}:${e.cat}`), files };
  });
  expect(r.ev).toEqual(['brocken:schmerz', 'brocken:tod']);
  expect(r.files).toEqual([200, 200, 200]);
});
