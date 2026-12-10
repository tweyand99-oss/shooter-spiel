import { test, expect, type Page, type BrowserContext } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

async function solo(page: Page) {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.evaluate(() => { (window as Any).__game.game.roundsEnabled = false; });
  await page.locator('canvas').click();
}

test('Prüfung #1: durch eine gekaufte Tür kann man schießen', async ({ page }) => {
  await solo(page);
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.openZone('haus_links');
    g.local.player.teleport(0, 0, -4);
    const z = g.zombies.debugSpawn(0, -12, 150, 'gehen');
    z.frozen = true;
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const p = g.local.player, h = g.zombies.list[0].headPos();
    const dx = h.x - p.position.x, dz = h.z - p.position.z, dy = h.y - (p.position.y + 1.6);
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  });
  await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as Any).__game.game.zombies.list[0].hp)).toBeLessThan(150);
});

test('Prüfung #5: Waffenkiste steht zu Beginn in einer offenen Zone', async ({ page }) => {
  await solo(page);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    return { zone: g.level.data.boxSpotZones[g.box.spotIndex], open: [...g.openZones] };
  });
  expect(r.open).toContain(r.zone);
});

test('Prüfung #10: Hinweis zeigt die eigene Belegung', async ({ page }) => {
  await solo(page);
  await page.evaluate(() => {
    const G = (window as Any).__game;
    G.input.bindings = { ...G.input.bindings, keyboard: { ...G.input.bindings.keyboard, benutzen: 'KeyF' } };
    const g = G.game;
    const spot = g.level.data.boxSpots[g.box.spotIndex];
    g.local.player.teleport(spot.x - 1.2, 0, spot.z);
  });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as Any).__game.game.hud().prompt)).toBe('[F] Waffenkiste – 950');
});

test('Prüfung #13: Zombies im Haus reißen keine Bretter von innen ab', async ({ page }) => {
  await solo(page);
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.openZone('haus_links');
    g.local.player.teleport(-3, 0, -12);
    g.zombies.debugSpawn(-3, -17.2, 5000, 'gehen'); // innen direkt am Fenster
  });
  await page.waitForTimeout(3000);
  const boards = await page.evaluate(() => (window as Any).__game.game.barricadeSpots.find((b: Any) => b.barricade.id === 'barrikade_links_1').barricade.boards);
  expect(boards).toBe(6);
});

test('Prüfung #16: nur ein Boden (kein Flimmern)', async ({ page }) => {
  await solo(page);
  const n = await page.evaluate(() => { let c = 0; (window as Any).__game.scene.traverse((o: Any) => { if (o.name === 'boden') c++; }); return c; });
  expect(n).toBe(1);
});

async function coop(context: BrowserContext, guestInit?: () => void) {
  const host = await context.newPage();
  await host.goto('./?netz=lokal&karte=siedlung');
  await host.getByRole('button', { name: 'Koop hosten' }).click();
  const code = (await host.locator('#raumcode').textContent())!.trim();
  const guest = await context.newPage();
  if (guestInit) await guest.addInitScript(guestInit);
  await guest.goto('./?netz=lokal&karte=siedlung');
  await guest.getByRole('button', { name: 'Koop beitreten' }).click();
  await guest.locator('.code-feld').first().click();
  await guest.keyboard.press('Backspace');
  await guest.keyboard.type(code);
  await guest.locator('#j-beitreten').click();
  await expect(host.locator('#lobby-start')).toContainText('2 Spieler');
  await host.locator('#lobby-start').click();
  await host.waitForFunction(() => (window as Any).__game?.game?.slots?.filter((s: Any) => s?.connected).length === 2);
  await guest.waitForFunction(() => (window as Any).__game?.game?.role === 'gast');
  return { host, guest };
}

test('Prüfung #4: Host-Tab im Hintergrund – Spiel läuft für den Gast weiter', async ({ context }) => {
  test.setTimeout(45_000);
  const { host } = await coop(context);
  const t0 = await host.evaluate(() => {
    (window as Any).requestAnimationFrame = () => 0; // wie ein verdeckter Tab: keine Bilder mehr
    return (window as Any).__game.game.now;
  });
  await host.waitForTimeout(1500);
  const t1 = await host.evaluate(() => (window as Any).__game.game.now);
  expect(t1 - t0).toBeGreaterThan(0.8);
});

test('Prüfung #9: Zielhilfe auch für den Gast mit Controller', async ({ context }) => {
  test.setTimeout(45_000);
  const { host, guest } = await coop(context, () => {
    const mk = (pressed: number[]) => ({
      index: 0, id: 'Test-Pad', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: pressed.includes(i) ? 1 : 0 })),
    });
    const w = window as Any;
    w.__pad = mk([]);
    w.__setPad = (p: number[]) => { w.__pad = mk(p); };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [w.__pad] });
  });
  await host.evaluate(() => { const g = (window as Any).__game.game; g.roundsEnabled = false; const z = g.zombies.debugSpawn(10, 0.6, 5000, 'gehen'); z.frozen = true; });
  await guest.waitForFunction(() => (window as Any).__game.game.zombies.list.length === 1);
  await guest.waitForTimeout(400);
  const before = await guest.evaluate(() => { const p = (window as Any).__game.game.local.player; p.yaw = -Math.PI / 2; p.pitch = 0; return p.yaw; });
  await guest.evaluate(() => (window as Any).__setPad([6])); // LT = zielen
  await guest.waitForTimeout(600);
  const after = await guest.evaluate(() => (window as Any).__game.game.local.player.yaw);
  expect(Math.abs(after - before)).toBeGreaterThan(0.005);
});
