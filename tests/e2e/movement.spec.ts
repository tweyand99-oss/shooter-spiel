import { test, expect, type Page } from '@playwright/test';

type P = { x: number; y: number; z: number };
const pos = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as { __game: { player: { position: P } } }).__game.player.position;
    return { x: p.x, y: p.y, z: p.z };
  });

test('W eine Sekunde halten bewegt den Spieler 4–5 m', async ({ page }) => {
  await page.goto('./?start=solo');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click(); // Start-Hinweis schließen
  await page.waitForTimeout(500); // landen lassen

  const a = await pos(page);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1000);
  const b = await pos(page);
  await page.keyboard.up('KeyW');

  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  expect(dist).toBeGreaterThanOrEqual(4);
  expect(dist).toBeLessThanOrEqual(5);
  expect(Math.abs(b.y - a.y)).toBeLessThan(0.05); // bleibt am Boden
});

test('Sprinten ist schneller als Gehen', async ({ page }) => {
  await page.goto('./?start=solo');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click();
  await page.waitForTimeout(500);

  const a = await pos(page);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1000);
  const b = await pos(page);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');

  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  expect(dist).toBeGreaterThan(6);
  expect(dist).toBeLessThanOrEqual(7.5);
});

test('Sprung erreicht etwa 1,1 m, Ducken senkt die Augen auf 1,0 m', async ({ page }) => {
  await page.goto('./?start=solo');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click();
  await page.waitForTimeout(500);

  // erst die Aufzeichnung starten, dann springen
  await page.evaluate(() => {
    const w = window as unknown as { __game: { player: { position: P } }; __peak: number; __y0: number };
    const p = w.__game.player;
    w.__y0 = p.position.y; w.__peak = p.position.y;
    const f = () => { w.__peak = Math.max(w.__peak, p.position.y); requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  const h = await page.evaluate(() => {
    const w = window as unknown as { __peak: number; __y0: number };
    return w.__peak - w.__y0;
  });
  expect(h).toBeGreaterThan(0.95);
  expect(h).toBeLessThan(1.2);

  await page.keyboard.press('KeyC');
  await page.waitForTimeout(600);
  const eye = await page.evaluate(() => (window as unknown as { __game: { player: { eyeHeight: number; crouched: boolean } } }).__game.player.eyeHeight);
  expect(eye).toBeCloseTo(1.0, 1);
});
