import { test, expect } from '@playwright/test';

test('Seite lädt mit Canvas, FPS-Anzeige und ohne Konsolenfehler', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('./?karte=siedlung');
  await expect(page.locator('canvas')).toHaveCount(1);

  await page.waitForTimeout(2000);
  const fpsText = await page.locator('#fps').textContent();
  const fps = Number((fpsText ?? '').match(/\d+(\.\d+)?/)?.[0] ?? 0);
  expect(fps).toBeGreaterThan(0);

  expect(errors).toEqual([]);
});
