import { test, expect } from '@playwright/test';
import { startSolo, type Any } from './helpers';

test('Nebelrunde: Nebel zieht langsam auf (0.06), danach langsam zurück (0.015)', async ({ page }) => {
  await startSolo(page);
  await page.evaluate(() => { (window as Any).__game.game.rounds.type = 'nebel'; (window as Any).__t0 = performance.now(); });
  // nach etwa 1 s noch mitten im Übergang
  await page.waitForTimeout(1000);
  const mid = await page.evaluate(() => (window as Any).__game.scene.fog.density);
  expect(mid).toBeGreaterThan(0.015);
  expect(mid).toBeLessThan(0.06);
  await page.waitForFunction(() => Math.abs((window as Any).__game.scene.fog.density - 0.06) < 1e-9, undefined, { timeout: 15000 });
  await page.evaluate(() => { (window as Any).__game.game.rounds.type = 'normal'; });
  await page.waitForFunction(() => Math.abs((window as Any).__game.scene.fog.density - 0.015) < 1e-9, undefined, { timeout: 15000 });
});

test('Blutmond: Nebel und Himmel rötlich', async ({ page }) => {
  await startSolo(page);
  const before = await page.evaluate(() => (window as Any).__game.scene.fog.color.getHex());
  await page.evaluate(() => { (window as Any).__game.game.rounds.type = 'blutmond'; });
  await page.waitForFunction((b) => (window as Any).__game.scene.fog.color.getHex() !== b, before, { timeout: 3000 });
  await page.waitForTimeout(9000);
  const c = await page.evaluate(() => { const f = (window as Any).__game.scene.fog.color; return { r: f.r, g: f.g, b: f.b }; });
  expect(c.r).toBeGreaterThan(c.g * 2);
  expect(c.r).toBeGreaterThan(c.b * 2);
});

const MESSAGES: [string, string][] = [
  ['hunde', 'Hunderunde!'],
  ['nebel', 'Nebelrunde'],
  ['blutmond', 'Blutmond – doppelte Punkte!'],
  ['munitionsmangel', 'Munitionsmangel – keine Drops'],
];
for (const [type, text] of MESSAGES) {
  test(`Sonderrunden-Meldung: ${text}`, async ({ page }) => {
    await startSolo(page);
    await page.evaluate((t) => {
      const g = (window as Any).__game.game;
      g.rounds.type = t;
      g.onRoundStart(7);
    }, type);
    await expect(page.locator('.hud-sonder')).toHaveText(text);
    await expect(page.locator('.hud-sonder')).toBeVisible();
  });
}
