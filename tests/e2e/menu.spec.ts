import { test, expect } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

test('Hauptmenü mit allen Einträgen, Einstellungen öffnen und zurück', async ({ page }) => {
  await page.goto('./?karte=siedlung');
  for (const t of ['Alleine spielen', 'Koop hosten', 'Koop beitreten', 'Einstellungen']) {
    await expect(page.getByRole('button', { name: t })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.locator('#einst-grafik')).toBeVisible();
  await expect(page.locator('#einst-musik')).toBeVisible();
  await expect(page.locator('#einst-effekte')).toBeVisible();
  await page.locator('#einst-zurueck').click();
  await expect(page.getByRole('button', { name: 'Alleine spielen' })).toBeVisible();
});

test('Einstellung wird gespeichert und nach Neuladen wieder geladen', async ({ page }) => {
  await page.goto('./?karte=siedlung');
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.locator('#einst-inverty').check();
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.locator('#einst-inverty')).toBeChecked();
});

test('Prüfschwerpunkt 5: kaputter Speicher → Spiel startet mit Standardwerten', async ({ page }) => {
  await page.goto('./?karte=siedlung');
  await page.evaluate(() => new Promise<void>((res) => {
    const req = indexedDB.open('glutfeld', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => {
      const tx = req.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put('{kaputt', 'einstellungen');
      tx.oncomplete = () => { req.result.close(); res(); };
    };
  }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Alleine spielen' })).toBeVisible();
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.locator('#einst-grafik')).toHaveValue('auto');
  expect(errors).toEqual([]);
});

test('Prüfschwerpunkt 4: Esc/Fensterwechsel öffnet die Pause, Spiel steht, Tasten sind los', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.locator('canvas').click();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // Alt+Tab
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible();
  const t1 = await page.evaluate(() => (window as Any).__game.game.now);
  const down = await page.evaluate(() => (window as Any).__game.input.isDown('vor'));
  expect(down).toBe(false);
  await page.waitForTimeout(500);
  const t2 = await page.evaluate(() => (window as Any).__game.game.now);
  expect(t2).toBe(t1); // Einzelspieler: Spiel hält an
  await page.keyboard.up('KeyW');
  await page.locator('#p-weiter').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as Any).__game.game.now)).toBeGreaterThan(t2);
});

test('Prüfschwerpunkt 3: Controller getrennt → Pause mit Hinweis, wieder angesteckt → Start setzt fort', async ({ page }) => {
  await page.addInitScript(() => {
    const mk = (pressed: number[]) => ({
      index: 0, id: 'Test-Pad', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: pressed.includes(i) ? 1 : 0 })),
    });
    const w = window as Any;
    w.__pad = mk([]);
    w.__setPad = (p: number[] | null) => { w.__pad = p ? mk(p) : null; };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [w.__pad] });
  });
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.evaluate(() => (window as Any).__setPad([0])); // A drücken → Controller aktiv
  await page.waitForTimeout(150);
  await page.evaluate(() => (window as Any).__setPad([]));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (window as Any).__game.input.device)).toBe('controller');

  await page.evaluate(() => {
    (window as Any).__setPad(null);
    window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: { index: 0 } }));
  });
  await expect(page.getByText('Controller getrennt')).toBeVisible();

  await page.evaluate(() => (window as Any).__setPad([]));
  await page.waitForTimeout(150);
  await page.evaluate(() => (window as Any).__setPad([9])); // Start
  await page.waitForTimeout(150);
  await page.evaluate(() => (window as Any).__setPad([]));
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeHidden();
});

test('Spieltest: P öffnet die Pause ebenfalls', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyP');
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible();
});

test('Spieltest: Fenster ohne Maus-Fixierung → Umsehen per Maus geht trotzdem', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestPointerLock = function () { return Promise.reject(new Error('gesperrt')); } as Any;
  });
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  const y0 = await page.evaluate(() => (window as Any).__game.player.yaw);
  await page.mouse.move(700, 360); await page.mouse.move(800, 360);
  await page.waitForTimeout(200);
  const y1 = await page.evaluate(() => (window as Any).__game.player.yaw);
  expect(Math.abs(y1 - y0)).toBeGreaterThan(0.05);
});

test('Spieltest: aus den Einstellungen im Pausenmenü kommt man mit Zurück und Esc wieder raus', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyP');
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.locator('#einst-fps').click(); // etwas umstellen
  await page.locator('#einst-zurueck').click();
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible();
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.locator('#einst-zurueck').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible();
  await page.locator('#p-weiter').click();
  await expect(page.getByRole('heading', { name: 'Pause' })).toBeHidden();
});

test('Spieltest: in normalem Chrome wird die Maus beim Klick ins Bild eingefangen', async ({ page }) => {
  await page.goto('./?karte=siedlung');
  await page.getByRole('button', { name: 'Alleine spielen' }).click();
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.waitForTimeout(500);
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  expect(await page.evaluate(() => (window as Any).__game.input.lookWithoutLock)).toBe(false);
});
