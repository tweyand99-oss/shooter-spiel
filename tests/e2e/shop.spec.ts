import { test, expect, type Page } from '@playwright/test';

// Paket 2A: Kaufstellen (E halten), Munitionskiste, Wandwaffen, Schlachtermesser, HUD.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const g = (page: Page, fn: (game: Any) => unknown) => page.evaluate(`(${fn.toString()})(window.__game.game)`);

async function start(page: Page) {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await g(page, (game) => { game.roundsEnabled = false; });
  await page.locator('canvas').click();
}

/** Vor eine Kaufstelle stellen (1 m vor dem Marker, in Blickrichtung der Wand). */
async function standAt(page: Page, name: 'feldkarabiner' | 'schlachtermesser' | 'munition') {
  await page.evaluate((n) => {
    const game = (window as Any).__game.game;
    const d = game.level.data;
    const m = n === 'munition' ? d.ammoBoxes[0] : d.wallBuys.find((w: Any) => w.item === n);
    const fx = Math.sin(m.rot), fz = Math.cos(m.rot);
    game.local.player.teleport(m.pos.x + fx * 1.0, 0, m.pos.z + fz * 1.0);
  }, name);
  await page.waitForTimeout(250);
}

async function holdE(page: Page, ms = 500) {
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(ms);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(150);
}

test('Wandwaffe: Hinweis „E halten“, kurz drücken kauft nicht, halten kauft; nochmal = Munition halber Preis', async ({ page }) => {
  await start(page);
  await g(page, (game) => { game.local.wallet.points = 2000; });
  await standAt(page, 'feldkarabiner');
  expect(await g(page, (game) => game.hud().prompt)).toBe('[E] halten: Feldkarabiner kaufen – 500');
  await page.keyboard.press('KeyE'); // nur antippen
  await page.waitForTimeout(150);
  expect(await g(page, (game) => game.local.wallet.points)).toBe(2000);
  await holdE(page);
  const r = await g(page, (game) => ({ pts: game.local.wallet.points, held: game.local.weapons[game.local.held].id })) as Any;
  expect(r).toEqual({ pts: 1500, held: 'feldkarabiner' });
  expect(await g(page, (game) => game.hud().prompt)).toBe('Feldkarabiner: Munition voll');
  await g(page, (game) => { const w = game.local.weapons[game.local.held]; w.ammo = 0; w.reserve = 0; });
  await page.waitForTimeout(100);
  await holdE(page);
  const r2 = await g(page, (game) => ({ pts: game.local.wallet.points, ammo: game.local.weapons[game.local.held].ammo })) as Any;
  expect(r2).toEqual({ pts: 1250, ammo: 8 }); // Feldkarabiner = Warden 308: 8 Schuss
});

test('Kaufhinweis ausgegraut bei zu wenig Punkten, Kauf schlägt fehl', async ({ page }) => {
  await start(page);
  await g(page, (game) => { game.local.wallet.points = 100; });
  await standAt(page, 'feldkarabiner');
  expect(await g(page, (game) => game.hud().promptAfford)).toBe(false);
  await expect(page.locator('.hud-hinweis')).toHaveClass(/arm/);
  await holdE(page);
  expect(await g(page, (game) => game.local.weapons.length)).toBe(1);
});

test('Munitionskiste füllt die gehaltene Waffe (Stufe 2: 500), Pistole braucht nie Munition', async ({ page }) => {
  await start(page);
  await g(page, (game) => { game.local.wallet.points = 1000; game.giveWeapon(0, 'smg'); const w = game.local.weapons[game.local.held]; w.ammo = 3; w.reserve = 5; });
  await standAt(page, 'munition');
  expect(await g(page, (game) => game.hud().prompt)).toBe('[E] halten: Munition kaufen – 500');
  await holdE(page);
  const r = await g(page, (game) => { const w = game.local.weapons[game.local.held]; return { pts: game.local.wallet.points, ammo: w.ammo, res: w.reserve }; }) as Any;
  expect(r).toEqual({ pts: 500, ammo: 30, res: 120 });
  await g(page, (game) => { game.local.held = 0; });
  await page.waitForTimeout(100);
  expect(await g(page, (game) => game.hud().prompt)).toBe('Munitionskiste: Munition voll');
});

test('Schlachtermesser: 3.000, danach tötet ein Stich 900 LP', async ({ page }) => {
  await start(page);
  await g(page, (game) => { game.openZone('haus_rechts'); game.local.wallet.points = 3000; });
  await standAt(page, 'schlachtermesser');
  await holdE(page);
  expect(await g(page, (game) => ({ b: game.local.butcher, p: game.local.wallet.points }))).toEqual({ b: true, p: 0 });
  expect(await g(page, (game) => game.hud().prompt)).toBe('Schlachtermesser gekauft');
  const state = await page.evaluate(() => {
    const game = (window as Any).__game.game;
    const p = game.local.player;
    const z = game.zombies.debugSpawn(p.position.x - 1.0, p.position.z, 900, 'gehen');
    z.frozen = true;
    p.yaw = Math.PI / 2; // Blick nach −X
    p.pitch = 0;
    return z.id;
  });
  await page.waitForTimeout(150);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(250);
  expect(await page.evaluate((id) => (window as Any).__game.game.zombies.list.find((z: Any) => z.id === id)?.state ?? 'tot', state)).toBe('tot');
});

test('HUD: Lebensleiste unten links, Kreidezeichnungen und Munitionskiste in der Szene', async ({ page }) => {
  await start(page);
  await expect(page.locator('.hud-links .hud-balken.leben i')).toHaveAttribute('style', /width: 100%/);
  const n = await g(page, (game) => {
    let walls = 0, crates = 0;
    game.sceneRef.traverse((o: Any) => { if (o.name.startsWith('deko_wandkauf_')) walls++; if (o.name.startsWith('deko_munitionskiste_')) crates++; });
    return { walls, crates };
  });
  expect(n).toEqual({ walls: 6, crates: 1 });
});

test('Waffenkiste: Angebot liegt 20 s (nicht mehr 8 s)', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const game = (window as Any).__game.game;
    game.local.wallet.points = 2000;
    const spot = game.level.data.boxSpots[game.box.spotIndex];
    game.local.player.teleport(spot.x - 1.2, 0, spot.z);
    return true;
  });
  expect(r).toBe(true);
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window as Any).__game.game.boxState.phase !== 'dreht', undefined, { timeout: 5000 });
  const phase = await g(page, (game) => game.boxState.phase);
  test.skip(phase === 'umzug', 'Kiste ist zufällig umgezogen');
  expect(await g(page, (game) => game.boxState.timer)).toBeGreaterThan(19);
});
