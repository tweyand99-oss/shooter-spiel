import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
});

test('Gepanzerter: Kopfschuss trifft erst den Helm, nach dem Bruch das Leben', async ({ page }) => {
  const r = await page.evaluate(() => {
    const zs = (window as Any).__game.game.zombies;
    const z = zs.spawn({ x: -12, y: 0, z: 0 }, 1000, 'gehen', undefined, undefined, 'gepanzert');
    z.frozen = true;
    z.armor = { helm: 300, weste: 400 };
    zs.hit(z, 'kopf', 80, 0, 'kopf');
    const afterOne = z.hp;
    for (let i = 0; i < 4; i++) zs.hit(z, 'kopf', 80, 0, 'kopf');
    return { afterOne, after: z.hp, helm: z.armor.helm };
  });
  expect(r.afterOne).toBe(1000);
  expect(r.helm).toBe(0);
  expect(r.after).toBe(1000 - 100);
});

test('Brocken hinterlässt Säure: 1 m daneben 12–18 LP in 1 s', async ({ page }) => {
  const lost = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const p = g.local.player.position;
    const z = g.zombies.spawn({ x: p.x - 1, y: 0, z: p.z }, 100, 'gehen', undefined, undefined, 'brocken');
    z.frozen = true;
    z.position.set(p.x - 1, 0, p.z);
    g.zombies.hit(z, 'koerper', 1e9, 0);
    const before = g.local.player.health;
    (window as Any).__step(60);
    return before - g.local.player.health;
  });
  expect(lost).toBeGreaterThanOrEqual(12);
  expect(lost).toBeLessThanOrEqual(18);
});

test('Lava-Zombie hinterlässt Brandspur, aber keine Explosion beim Tod', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const z = g.zombies.spawn({ x: -14, y: 0, z: 0 }, 1e6, 'gehen', undefined, undefined, 'lava');
    (window as Any).__step(180);
    const brand = g.zombies.hazards.list.filter((h: Any) => h.kind === 'brand').length;
    g.zombies.hit(z, 'koerper', 1e9, 0);
    (window as Any).__step(1);
    const big = g.zombies.hazards.list.filter((h: Any) => h.radius > 1).length;
    return { brand, big };
  });
  expect(r.brand).toBeGreaterThanOrEqual(4);
  expect(r.big).toBe(0);
});

test('Review Focus 1: tote Kreischer schreien nicht, tote Lava-Zombies brennen nicht', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    let screams = 0;
    g.zombies.onScream(() => screams++);
    const p = g.local.player.position;
    const k = g.zombies.spawn({ x: p.x - 6, y: 0, z: p.z }, 1e6, 'gehen', undefined, undefined, 'kreischer');
    const l = g.zombies.spawn({ x: p.x - 8, y: 0, z: p.z + 2 }, 1e6, 'gehen', undefined, undefined, 'lava');
    k.frozen = true; l.frozen = true;
    (window as Any).__step(10);
    const screamsAlive = screams;
    g.zombies.hit(k, 'koerper', 1e9, 0);
    g.zombies.hit(l, 'koerper', 1e9, 0);
    const maxId = Math.max(0, ...g.zombies.hazards.list.map((h: Any) => h.id));
    (window as Any).__step(180);
    const newer = g.zombies.hazards.list.filter((h: Any) => h.id > maxId).length;
    return { screamsAlive, screams, newer };
  });
  expect(r.screamsAlive).toBe(1);
  expect(r.screams).toBe(1);
  expect(r.newer).toBe(0);
});

test('Kriecher spawnen nur an Gullys und kriechen von Anfang an', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const gullies = g.level.data.gullies;
    const out = [];
    for (let i = 0; i < 6; i++) {
      const z = g.spawnZombie('kriecher');
      const d = Math.min(...gullies.map((q: Any) => Math.hypot(q.x - z.position.x, q.z - z.position.z)));
      out.push({ d, crawling: z.crawling, kind: z.kind, speed: z.speed });
    }
    return { gullies: gullies.length, out };
  });
  expect(r.gullies).toBe(3);
  for (const z of r.out) {
    expect(z.kind).toBe('kriecher');
    expect(z.crawling).toBe(true);
    expect(z.d).toBeLessThan(1.5);
    expect(z.speed).toBeCloseTo(2.2);
  }
});
