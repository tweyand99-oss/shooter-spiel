import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
});

test('Prüfung 2a #1: gegen eine Wand laufen ohne Zombies → kein Seitensprung', async ({ page }) => {
  await page.locator('canvas').click();
  await page.evaluate(() => {
    const pl = (window as Any).__game.game.local.player;
    pl.teleport(-18.5, 0, 0);
    pl.yaw = Math.PI / 2; pl.pitch = 0; // Blick nach −X, in die Wand
    (window as Any).__step(2);
  });
  await page.keyboard.down('KeyW');
  const dz = await page.evaluate(() => {
    const p = (window as Any).__game.game.local.player.position;
    const z0 = p.z;
    (window as Any).__step(60 * 3);
    return Math.abs(p.z - z0);
  });
  await page.keyboard.up('KeyW');
  expect(dz).toBeLessThan(0.1);
});

test('Prüfung 2a #3: stehender Lava-Zombie stapelt keine Brandflächen', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const z = g.zombies.spawn({ x: -14, y: 0, z: 3 }, 1e6, 'gehen', undefined, undefined, 'lava');
    z.frozen = true;
    (window as Any).__step(60 * 4);
    return { n: g.zombies.hazards.list.length, dps: g.zombies.hazards.damageAt(z.position) };
  });
  expect(r.n).toBeLessThanOrEqual(1);
  expect(r.dps).toBeLessThanOrEqual(10);
});

test('Prüfung 2a #4: Hunde und Boss lassen sich nicht zum Kriechen schießen', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const d = g.zombies.spawn({ x: -14, y: 0, z: 3 }, 1000, 'gehen', undefined, undefined, 'hund');
    const b = g.spawnBoss({ x: -16, y: 0, z: -3 });
    for (let i = 0; i < 5; i++) g.zombies.hit(d, 'glied', 100, 0, 'bein_l');
    g.zombies.hit(b, 'glied', b.maxHp * 0.5, 0, 'bein_r');
    return { dog: d.crawling, boss: b.crawling, dogSpeed: d.speed, bossSpeed: b.speed };
  });
  expect(r.dog).toBe(false);
  expect(r.boss).toBe(false);
  expect(r.dogSpeed).toBeCloseTo(6.5);
  expect(r.bossSpeed).toBeCloseTo(2.6);
});
