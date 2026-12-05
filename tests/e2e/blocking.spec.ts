import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
  await page.locator('canvas').click();
});

test('Spieler läuft nicht durch einen Zombie hindurch', async ({ page }) => {
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const pl = g.local.player;
    pl.yaw = Math.PI / 2; pl.pitch = 0; // Blick nach −X
    const z = g.zombies.debugSpawn(pl.position.x - 3, pl.position.z, 1e6, 'gehen');
    z.frozen = true;
    (window as Any).__z = z;
    (window as Any).__step(2);
  });
  await page.keyboard.down('KeyW');
  const minDist = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const z = (window as Any).__z, p = g.local.player.position;
    let min = Infinity;
    for (let i = 0; i < 90; i++) {
      (window as Any).__step(1);
      min = Math.min(min, Math.hypot(p.x - z.position.x, p.z - z.position.z));
    }
    return min;
  });
  await page.keyboard.up('KeyW');
  expect(minDist).toBeGreaterThanOrEqual(0.55);
});

test('Review Focus 5: umzingelt und W gedrückt → nach spätestens 1,5 s frei', async ({ page }) => {
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const pl = g.local.player;
    pl.yaw = Math.PI / 2; pl.pitch = 0;
    const p = pl.position;
    for (const [dx, dz] of [[-0.75, 0], [0.75, 0], [0, -0.75], [0, 0.75]]) g.zombies.debugSpawn(p.x + dx, p.z + dz, 1e6, 'gehen').frozen = true;
    (window as Any).__start = { x: p.x, z: p.z };
    (window as Any).__step(2);
  });
  await page.keyboard.down('KeyW');
  const moved = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const s = (window as Any).__start, p = g.local.player.position;
    let max = 0;
    for (let i = 0; i < 90; i++) {
      (window as Any).__step(1);
      max = Math.max(max, Math.hypot(p.x - s.x, p.z - s.z));
    }
    return max;
  });
  await page.keyboard.up('KeyW');
  expect(moved).toBeGreaterThanOrEqual(0.5);
});
