import { test, expect } from '@playwright/test';
import { STEP_FN } from './helpers';

type V = { x: number; y: number; z: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

test('Fabrik Glutwerk: Marker, Zonen und Wege von jedem Spawn zum Start', async ({ page }) => {
  await page.goto('./?start=solo');
  await page.waitForFunction(() => !!(window as Any).__game?.level);
  const r = await page.evaluate(() => {
    const lvl = (window as Any).__game.level;
    const reach = (a: V, b: V) => {
      const res = lvl.navQuery.computePath(a, b);
      const end = res.path[res.path.length - 1];
      return res.success && !!end && Math.hypot(end.x - b.x, end.z - b.z) < 0.8;
    };
    const d = lvl.data;
    return {
      zones: d.zones.map((z: Any) => `${z.id}:${z.cost}`).sort(),
      spawns: d.zombieSpawns.length,
      barricades: d.barricades.length,
      boxes: d.boxSpots.length,
      starts: d.playerStarts.length,
      wallBuys: d.wallBuys.map((w: Any) => w.item).sort(),
      stations: d.stations.length,
      lava: d.lava.length,
      doors: [...lvl.doors.keys()].sort(),
      open: [...(window as Any).__game.game.openZones].sort(),
      unreachable: d.zombieSpawns.filter((s: Any) => !reach(s.pos, { x: 0, y: 0, z: 0 })).map((s: Any) => s.zone),
    };
  });
  expect(r.zones).toEqual(['bahnhof:1000', 'giesserei:1250', 'hof:0', 'kesselhaus:1500', 'lager:750', 'verwaltung:1000']);
  expect(r.doors).toEqual(['bahnhof', 'giesserei', 'kesselhaus', 'lager', 'verwaltung']);
  expect(r.barricades).toBe(14);
  expect(r.spawns).toBe(15);
  expect(r.boxes).toBe(4);
  expect(r.starts).toBe(4);
  expect(r.wallBuys).toEqual(['feldkarabiner', 'revolver', 'schlachtermesser', 'schrotflinte', 'smg', 'sturmgewehr']);
  expect(r.stations).toBe(13);
  expect(r.lava).toBe(3);
  expect(r.unreachable).toEqual([]);
  expect(r.open).toContain('hof');
});

test('Fabrik: Ansichten zum Prüfen (Bilder nach test-results)', async ({ page }) => {
  test.skip(!(globalThis as Any).process?.env?.FABRIK_BILDER, 'nur bei Bedarf');
  test.setTimeout(240_000); // ohne Grafikkarte (Software-Zeichnen) dauert „hoch“ lange
  await page.setViewportSize({ width: 1280, height: 720 });
  const grafik = (globalThis as Any).process?.env?.FABRIK_GRAFIK ?? 'hoch';
  await page.goto(`./?start=solo&grafik=${grafik}`);
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.waitForTimeout(4000);
  await page.evaluate(STEP_FN);
  const views: [string, number, number, number, number][] = [
    ['meshy-tor', -5, 11.5, 1, Math.PI], // zuerst: Türen noch zu
    ['hof', 0, 0, -1, 0.0], ['lager', -5, 20, 1, 0.0], ['verwaltung', -27, 25, 1, -Math.PI / 2],
    ['giesserei', 15, 20, 1, -Math.PI * 0.75], ['kesselhaus', 25, 47, 1, Math.PI], ['bahnhof', 25, 0, 1, -Math.PI / 2],
    ['hof-ausstattung', 2, -4, 1, Math.PI * 0.85], ['giesserei-ausstattung', 14, 23, 1, 0.3],
    // Timos Meshy-Modelle: Westen-Station, Perk-Automat + Rolltor, Fensterbretter, Werkstatt, Spezialwaffen
    ['meshy-weste', -15.5, 7, 1, Math.PI / 2], ['meshy-perk-tor', -6, 9, 1, Math.PI], ['meshy-bretter', -16, 0, 1, Math.PI / 2],
    ['meshy-werkstatt', -36, 25, 1, Math.PI / 2], ['meshy-spezial', 5.5, 36, 1, -Math.PI / 2],
  ];
  for (const [name, x, z, , yaw] of views) {
    await page.evaluate(([x, z, yaw, keepDoors]) => {
      const g = (window as Any).__game.game;
      if (!keepDoors) for (const id of ['lager', 'verwaltung', 'giesserei', 'kesselhaus', 'bahnhof']) g.level.openZone(id);
      g.local.player.teleport(x, 0.1, z);
      g.local.player.yaw = yaw;
      g.local.player.pitch = -0.05;
      (window as Any).__step(5);
    }, [x, z, yaw, name === 'meshy-tor'] as const);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `/tmp/fabrik-${name}.png` });
  }
});

test('Fabrik: Runde 1 läuft – Zombies kommen durch die Hof-Fenster', async ({ page }) => {
  await page.goto('./?start=solo');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.evaluate(STEP_FN);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.local.player.health = 1e9;
    (window as Any).__step(60 * 40, 1 / 30);
    const zs = g.zombies.list;
    return { killedOrAlive: g.rounds.alive + (g.rounds.killed ?? 0), inHof: [...zs].filter((z: Any) => Math.abs(z.position.x) < 20 && Math.abs(z.position.z) < 15).length };
  });
  expect(r.killedOrAlive).toBeGreaterThan(0);
  expect(r.inHof).toBeGreaterThan(0);
});
