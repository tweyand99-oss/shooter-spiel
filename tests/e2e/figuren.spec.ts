import { test, expect } from '@playwright/test';

test('Figur wählen: Vorschau lädt die Figur, Wahl wird gespeichert', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./?karte=siedlung');
  await page.locator('#m-figur').click();
  await expect(page.locator('#figur-vorschau canvas')).toBeVisible();
  await page.locator('#f-ofelia').click();
  await page.waitForFunction(() => (document.querySelector('#figur-vorschau') as HTMLElement)?.dataset.geladen === 'ofelia', undefined, { timeout: 60_000 });
  await expect(page.locator('#f-ofelia')).toHaveClass(/gewaehlt/);
  // gespeichert: nach dem Neuladen ist Ofelia gewählt
  await page.waitForTimeout(300);
  await page.reload();
  await page.locator('#m-figur').click();
  await expect(page.locator('#f-ofelia')).toHaveClass(/gewaehlt/);
});
