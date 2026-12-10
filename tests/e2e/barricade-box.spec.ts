import { test, expect, type Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const g = (page: Page, fn: (game: Any) => unknown) =>
  page.evaluate(`(${fn.toString()})(window.__game.game)`);

async function start(page: Page) {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await g(page, (game) => { game.roundsEnabled = false; });
  await page.locator('canvas').click();
}

test('Zombie reißt Bretter ab, kommt durchs Fenster und jagt im Haus', async ({ page }) => {
  test.setTimeout(45_000);
  await start(page);
  await g(page, (game) => {
    game.openZone('haus_links');
    game.local.player.teleport(0, 0, -12); // im linken Haus
    const spot = game.barricadeSpots.find((b: Any) => b.barricade.id === 'barrikade_links_1');
    game.zombies.spawn({ x: -3, y: 0, z: -23 }, 150, 'laufen', spot);
  });
  await page.waitForFunction(() => (window as Any).__game.game.barricadeSpots.find((b: Any) => b.barricade.id === 'barrikade_links_1').barricade.boards < 6, undefined, { timeout: 8000 });
  await page.waitForFunction(() => (window as Any).__game.game.zombies.list[0]?.state === 'jagt', undefined, { timeout: 20000 });
  const z = await g(page, (game) => game.zombies.list[0].position.z) as number;
  expect(z).toBeGreaterThan(-18); // innen
});

test('Brett reparieren mit gehaltenem E gibt Punkte', async ({ page }) => {
  await start(page);
  await g(page, (game) => {
    game.openZone('haus_links');
    const spot = game.barricadeSpots.find((b: Any) => b.barricade.id === 'barrikade_links_1');
    spot.barricade.tearOff(); spot.barricade.tearOff();
    game.updateBoards(spot);
    game.local.player.teleport(spot.inside.x, 0, spot.inside.z);
  });
  await page.waitForTimeout(200);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyE');
  const r = await g(page, (game) => ({
    boards: game.barricadeSpots.find((b: Any) => b.barricade.id === 'barrikade_links_1').barricade.boards,
    points: game.local.wallet.points,
  })) as { boards: number; points: number };
  expect(r.boards).toBe(6);
  expect(r.points).toBe(520);
});

test('Waffenkiste: 950 zahlen, nach 3 s Waffe nehmen', async ({ page }) => {
  await start(page);
  await g(page, (game) => {
    game.local.wallet.points = 1500;
    const spot = game.level.data.boxSpots[game.box.spotIndex];
    game.local.player.teleport(spot.x - 1.2, 0, spot.z);
  });
  await page.waitForTimeout(200);
  const prompt = await g(page, (game) => game.hud().prompt);
  expect(prompt).toBe('[E] Waffenkiste – 950');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  expect(await g(page, (game) => game.local.wallet.points)).toBe(550);
  await page.waitForTimeout(3200);
  expect(await g(page, (game) => game.boxState.phase)).toBe('angebot');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  const r = await g(page, (game) => ({ n: game.local.weapons.length, held: game.local.weapons[game.local.held].id })) as { n: number; held: string };
  expect(r.n).toBe(2);
  expect(r.held).not.toBe('pistole');
});

test('Tür kaufen öffnet den Weg ins Haus', async ({ page }) => {
  await start(page);
  await g(page, (game) => { game.local.wallet.points = 800; game.local.player.teleport(0, 0, -6.5); game.local.player.yaw = 0; });
  await page.waitForTimeout(200);
  expect(await g(page, (game) => game.hud().prompt)).toBe('[E] Tür öffnen – 750');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyW');
  const r = await g(page, (game) => ({ z: game.local.player.position.z, pts: game.local.wallet.points })) as { z: number; pts: number };
  expect(r.pts).toBe(50);
  expect(r.z).toBeLessThan(-8.5);
});
