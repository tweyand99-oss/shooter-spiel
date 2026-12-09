import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
});

test('Hunderunde: nur Hunde, Anzahl = dogCount, letzter Hund lässt Munition fallen', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.local.player.health = 1e9; // unverwundbar für den Test
    g.rounds.startAt(5);
    g.roundsEnabled = true;
    (window as Any).__step(60 * 12);
    const kinds = g.zombies.list.map((z: Any) => z.kind);
    const type = g.rounds.type;
    for (const z of [...g.zombies.list]) if (z.state !== 'tot') g.zombies.hit(z, 'koerper', 1e9, 0);
    const drops = g.drops.drops.map((d: Any) => d.kind);
    return { kinds, type, drops };
  });
  expect(r.type).toBe('hunde');
  expect(r.kinds.length).toBe(6); // dogCount(5, 1)
  expect(r.kinds.every((k: string) => k === 'hund')).toBe(true);
  expect(r.drops).toContain('munition');
});

test('ein Hund aus 10 m erreicht den Spieler in unter 3 s', async ({ page }) => {
  const steps = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.local.player.health = 1e9;
    const p = g.local.player.position;
    const z = g.zombies.spawn({ x: p.x - 10, y: 0, z: p.z }, 1e6, 'gehen', undefined, undefined, 'hund');
    for (let i = 1; i <= 180; i++) {
      (window as Any).__step(1);
      if (Math.hypot(z.position.x - p.x, z.position.z - p.z) < 1.3) return i;
    }
    return 999;
  });
  expect(steps).toBeLessThan(180);
});

test('Hundebiss: 15 Schaden', async ({ page }) => {
  const lost = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const p = g.local.player.position;
    g.zombies.spawn({ x: p.x - 0.9, y: 0, z: p.z }, 1e6, 'gehen', undefined, undefined, 'hund');
    const before = g.local.player.health;
    const out: number[] = [];
    g.zombies.onAttack((_z: Any, _p: Any, _k: Any, dmg: number) => out.push(dmg));
    (window as Any).__step(10);
    return { dmg: out[0], lost: before - g.local.player.health };
  });
  expect(lost.dmg).toBe(15);
});
