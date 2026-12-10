import { test, expect, type Page } from '@playwright/test';

type G = {
  game: {
    roundsEnabled: boolean;
    local: { player: { position: { x: number; y: number; z: number }; health: number; yaw: number; pitch: number; teleport(x: number, y: number, z: number): void }; wallet: { points: number } };
    zombies: {
      list: { id: number; hp: number; frozen: boolean; headPos(): { x: number; y: number; z: number } }[];
      debugSpawn(x: number, z: number, health: number, speed: string): { id: number; hp: number; frozen: boolean; headPos(): { x: number; y: number; z: number } };
      hit(z: unknown, zone: string, dmg: number): string;
    };
  };
};

async function start(page: Page) {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { game?: unknown } }).__game?.game);
  await page.evaluate(() => { (window as unknown as { __game: G }).__game.game.roundsEnabled = false; });
  await page.locator('canvas').click();
  await page.evaluate(() => (window as unknown as { __game: G }).__game.game.local.player.teleport(-2, 0, 0));
  await page.waitForTimeout(300);
}

test('Zombie aus 10 m erreicht den Spieler und verletzt ihn innerhalb von 6 s', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (window as unknown as { __game: G }).__game.game.zombies.debugSpawn(-12, 0, 150, 'gehen'));
  await page.waitForFunction(() => (window as unknown as { __game: G }).__game.game.local.player.health < 100, undefined, { timeout: 6000 });
});

test('zwei Kopfschüsse (2 × computeDamage) töten einen Zombie mit 150 LP', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const zs = (window as unknown as { __game: G }).__game.game.zombies;
    const z = zs.debugSpawn(-10, 0, 150, 'gehen');
    return [zs.hit(z, 'kopf', 80), zs.hit(z, 'kopf', 80)];
  });
  expect(r).toEqual(['lebt', 'tot']);
});

test('Schießen trifft per Raycast den Kopf und gibt Punkte', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const g = (window as unknown as { __game: G }).__game.game;
    const z = g.zombies.debugSpawn(-8, 0, 150, 'gehen');
    z.frozen = true;
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const g = (window as unknown as { __game: G }).__game.game;
    const p = g.local.player;
    const h = g.zombies.list[0].headPos();
    const eyeY = p.position.y + 1.6;
    const dx = h.x - p.position.x, dz = h.z - p.position.z, dy = h.y - eyeY;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  });
  await page.waitForTimeout(100);
  for (let i = 0; i < 2; i++) {
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  const res = await page.evaluate(() => {
    const g = (window as unknown as { __game: G }).__game.game;
    return { alive: g.zombies.list.filter((z) => z.hp > 0).length, points: g.local.wallet.points };
  });
  expect(res.alive).toBe(0);
  expect(res.points).toBe(500 + 100); // Kopfschuss-Kill (Runde 1: ein Kopfschuss reicht)
});
