import { test, expect } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

test('24 Zombies auf „mittel“: weniger als 120 Draw-Calls pro Bild', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.evaluate(() => {
    const G = (window as Any).__game;
    G.setQuality('mittel');
    const g = G.game;
    g.roundsEnabled = false;
    for (let i = 0; i < 24; i++) g.zombies.debugSpawn(-16 + (i % 6) * 1.2, -4 + Math.floor(i / 6) * 1.5, 5000, 'gehen').frozen = true;
  });
  await page.waitForTimeout(1000);
  const calls = await page.evaluate(() => (window as Any).__game.renderer.three.info.render.calls);
  console.log('Draw-Calls:', calls);
  expect(calls).toBeLessThan(120);
});

test('Schulteransicht mit animierter Nyxpaw + 24 Zombies: weniger als 135 Draw-Calls', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./?karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game);
  await page.evaluate(() => (window as Any).__game.setFigure('nyxpaw'));
  await page.waitForTimeout(400);
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.evaluate(() => {
    const G = (window as Any).__game;
    G.setQuality('mittel');
    const g = G.game;
    g.roundsEnabled = false;
    g.viewMode = 'schulter';
    for (let i = 0; i < 24; i++) g.zombies.debugSpawn(-16 + (i % 6) * 1.2, -4 + Math.floor(i / 6) * 1.5, 5000, 'gehen').frozen = true;
  });
  await page.waitForFunction(() => !!(window as Any).__game.game.localAvatar.userData.anim, undefined, { timeout: 60_000 });
  await page.waitForTimeout(1000);
  const calls = await page.evaluate(() => (window as Any).__game.renderer.three.info.render.calls);
  console.log('Draw-Calls Schulter:', calls);
  expect(calls).toBeLessThan(135);
});
