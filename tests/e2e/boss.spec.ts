import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
});

test('Runde 10: nach der Hälfte der Zombies kommt genau ein Schlackenriese', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.local.player.health = 1e9;
    g.rounds.startAt(10);
    g.roundsEnabled = true;
    let bosses = 0;
    for (let i = 0; i < 400 && g.rounds.remaining > 0; i++) {
      (window as Any).__step(30);
      for (const z of [...g.zombies.list]) {
        if (z.kind === 'boss') continue;
        if (z.state !== 'tot') g.zombies.hit(z, 'koerper', 1e9, 0);
      }
      bosses = g.zombies.list.filter((z: Any) => z.kind === 'boss').length;
      if (bosses > 0 && i > 0 && g.rounds.remaining <= 1) break;
    }
    const boss = g.zombies.list.find((z: Any) => z.kind === 'boss');
    return { bosses, hp: boss?.maxHp, health: g.zombies.list.length };
  });
  expect(r.bosses).toBe(1);
  expect(r.hp).toBeGreaterThan(1000);
});

async function stompRun(page: Any, dist: number, killDuringWindup = false) {
  return page.evaluate(({ dist, killDuringWindup }: { dist: number; killDuringWindup: boolean }) => {
    const g = (window as Any).__game.game;
    const p = g.local.player.position;
    const boss = g.spawnBoss({ x: p.x - dist, y: 0, z: p.z });
    boss.frozen = true;
    let stomps = 0;
    g.zombies.onStomp(() => stomps++);
    const before = g.local.player.health;
    let lostAtStomp = -1;
    for (let i = 0; i < 60 * 11; i++) {
      (window as Any).__step(1);
      if (killDuringWindup && boss.windup > 0 && boss.state !== 'tot') g.zombies.hit(boss, 'koerper', 1e12, 0);
      if (stomps > 0 && lostAtStomp < 0) lostAtStomp = before - g.local.player.health;
    }
    return { stomps, lostAtStomp, lost: before - g.local.player.health };
  }, { dist, killDuringWindup });
}

test('Stampfer: 40 Schaden in 3 m, nichts in 5 m', async ({ page }) => {
  const near = await stompRun(page, 3);
  expect(near.stomps).toBeGreaterThanOrEqual(1);
  expect(near.lostAtStomp).toBeCloseTo(40, 0);
});

test('Stampfer trifft nicht in 5 m', async ({ page }) => {
  const far = await stompRun(page, 5);
  expect(far.stomps).toBeGreaterThanOrEqual(1);
  expect(far.lost).toBe(0);
});

test('Review Focus 1: Boss stirbt beim Ausholen → keine Schockwelle', async ({ page }) => {
  const r = await stompRun(page, 3, true);
  expect(r.stomps).toBe(0);
  expect(r.lost).toBe(0);
});

test('Boss-Tod: +500 Punkte und Drop Munition', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const p = g.local.player.position;
    const boss = g.spawnBoss({ x: p.x - 8, y: 0, z: p.z });
    const before = g.local.wallet.points;
    g.zombies.hit(boss, 'koerper', 1e12, 0);
    return { diff: g.local.wallet.points - before, drops: g.drops.drops.map((d: Any) => d.kind), boss: !!g.hud().boss };
  });
  expect(r.diff).toBeGreaterThanOrEqual(500);
  expect(r.diff).toBeLessThan(700);
  expect(r.drops).toContain('munition');
});

test('HUD zeigt Boss-Leiste mit Namen', async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const p = g.local.player.position;
    const boss = g.spawnBoss({ x: p.x - 8, y: 0, z: p.z });
    boss.frozen = true;
    g.zombies.hit(boss, 'koerper', boss.maxHp / 2, 0);
    return g.hud().boss;
  });
  expect(r.name).toBe('Schlackenriese');
  expect(r.frac).toBeCloseTo(0.5, 2);
});
