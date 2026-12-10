import { test, expect } from '@playwright/test';

test('Platzhalter-Siedlung: Marker, Navmesh und Wege', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { level?: unknown } }).__game?.level);

  const r = await page.evaluate(() => {
    type V = { x: number; y: number; z: number };
    const lvl = (window as unknown as { __game: { level: {
      data: { zombieSpawns: unknown[]; barricades: unknown[]; zones: { id: string; cost: number }[]; lava: unknown[]; boxSpots: unknown[]; playerStarts: unknown[] };
      navQuery: { computePath(a: V, b: V): { success: boolean; path: V[] } };
    } } }).__game.level;
    const reach = (a: V, b: V) => {
      const res = lvl.navQuery.computePath(a, b);
      const end = res.path[res.path.length - 1];
      return res.success && !!end && Math.hypot(end.x - b.x, end.z - b.z) < 0.6;
    };
    return {
      spawns: lvl.data.zombieSpawns.length,
      barricades: lvl.data.barricades.length,
      zones: lvl.data.zones.sort((a, b) => a.id.localeCompare(b.id)),
      lava: lvl.data.lava.length,
      boxes: lvl.data.boxSpots.length,
      starts: lvl.data.playerStarts.length,
      strasseZuSpieler: reach({ x: -18, y: 0, z: -5 }, { x: -2, y: 0, z: 0 }),
      gartenLinksZurStrasse: reach({ x: -3, y: 0, z: -24 }, { x: 0, y: 0, z: 0 }),
      gartenRechtsZurStrasse: reach({ x: 3, y: 0, z: 24 }, { x: 0, y: 0, z: 0 }),
    };
  });

  expect(r.spawns).toBe(12); // + 4 vor den Heckenfenstern
  expect(r.barricades).toBe(8); // 4 Hausfenster + 4 Heckenfenster zur Straße
  expect(r.zones).toEqual([{ id: 'haus_links', cost: 750 }, { id: 'haus_rechts', cost: 750 }, { id: 'strasse', cost: 0 }]);
  expect(r.lava).toBe(3);
  expect(r.boxes).toBe(3);
  expect(r.starts).toBe(4); // Koop bis 4
  expect(r.strasseZuSpieler).toBe(true);
  expect(r.gartenLinksZurStrasse).toBe(true);
  expect(r.gartenRechtsZurStrasse).toBe(true);
});

test('Spieler kommt nicht durch die verschlossene Haustür', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { level?: unknown } }).__game?.level);
  await page.locator('canvas').click();
  await page.evaluate(() => {
    const g = (window as unknown as { __game: { player: { teleport(x: number, y: number, z: number): void; yaw: number } } }).__game;
    g.player.teleport(0, 0, -5); // vor der Tür des linken Hauses
    g.player.yaw = 0; // Blick nach −Z (zum Haus)
  });
  await page.waitForTimeout(300);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyW');
  const z = await page.evaluate(() => (window as unknown as { __game: { player: { position: { z: number } } } }).__game.player.position.z);
  expect(z).toBeGreaterThan(-8); // Tür liegt bei z = −8
});
