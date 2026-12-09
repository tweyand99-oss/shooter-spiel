import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
});

/** Drop 3 m neben den Spieler legen, Spieler hineinstellen, ein paar Bilder rechnen. */
async function pickup(page: Any, kind: string, before?: string) {
  return page.evaluate(({ kind, before }: { kind: string; before?: string }) => {
    const g = (window as Any).__game.game;
    if (before) new Function('g', before)(g);
    const p = g.local.player.position;
    const events: Any[] = [];
    g.onEvent((e: Any) => { if (e.kind === 'drop') events.push(e); });
    g.drops.spawn(kind, { x: p.x + 3, y: 0, z: p.z });
    (window as Any).__step(2);
    const left = g.drops.drops.length;
    g.local.player.teleport(p.x + 3, p.y, p.z);
    const points = g.local.wallet.points;
    (window as Any).__step(3);
    return { left, after: g.drops.drops.length, events: events.map((e) => e.action), gained: g.local.wallet.points - points };
  }, { kind, before });
}

test('Drop wird beim Hineinlaufen aufgenommen', async ({ page }) => {
  const r = await pickup(page, 'munition');
  expect(r.left).toBe(1);
  expect(r.after).toBe(0);
  expect(r.events).toContain('genommen');
});

test('Volle Munition füllt alle Waffen', async ({ page }) => {
  await pickup(page, 'munition', `const w = g.local.weapons[0]; w.ammo = 0; w.reserve = 0;`);
  const w = await page.evaluate(() => { const w = (window as Any).__game.game.local.weapons[0]; return { a: w.ammo, r: w.reserve }; });
  expect(w.a).toBeGreaterThan(0);
  expect(w.r).toBeGreaterThan(0);
});

test('Doppelte Punkte: 30 s, Kill zählt doppelt, HUD zeigt Restzeit', async ({ page }) => {
  await pickup(page, 'doppelt');
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    const z = g.zombies.debugSpawn(-12, 0, 10, 'gehen');
    const before = g.local.wallet.points;
    g.zombies.hit(z, 'koerper', 100, 0);
    return { gained: g.local.wallet.points - before, hud: g.hud().doubleSec };
  });
  expect(r.gained).toBe(120);
  expect(r.hud).toBeGreaterThan(29);
  expect(r.hud).toBeLessThanOrEqual(30);
});

test('Feuerregen (F2): Glut-Effekt, Zombies verbrennen in ≈ 1 s, nur +400 für den Aufheber', async ({ page }) => {
  await page.evaluate(() => { const w = window as Any; w.__fx = []; w.__game.game.onEvent((e: Any) => { if (e.kind === 'effekt') w.__fx.push(e.type); }); });
  const r = await pickup(page, 'feuerregen', `for (let i = 0; i < 3; i++) g.zombies.debugSpawn(-14 + i, 3, 500, 'gehen').frozen = true;`);
  const aliveNow = await page.evaluate(() => (window as Any).__game.game.zombies.list.filter((z: Any) => z.state !== 'tot').length);
  expect(aliveNow).toBe(3); // brennen noch sichtbar
  await page.evaluate(() => (window as Any).__step(75));
  const alive = await page.evaluate(() => (window as Any).__game.game.zombies.list.filter((z: Any) => z.state !== 'tot').length);
  expect(alive).toBe(0);
  expect(await page.evaluate(() => (window as Any).__fx)).toContain('feuerregen');
  expect(r.gained).toBe(400);
});

test('Review Focus 4: Feuerregen nimmt dem Boss nur 25 % seiner LP', async ({ page }) => {
  await pickup(page, 'feuerregen', `const b = g.spawnBoss({ x: -16, y: 0, z: 4 }); b.frozen = true; window.__boss = b;`);
  const r = await page.evaluate(() => { const b = (window as Any).__boss; return { state: b.state, frac: b.hp / b.maxHp }; });
  expect(r.state).not.toBe('tot');
  expect(r.frac).toBeCloseTo(0.75, 3);
});

test('Bretter-Blitz: alle Barrikaden voll, +200', async ({ page }) => {
  const r = await pickup(page, 'bretter', `for (const b of g.barricadeSpots) b.barricade.boards = 0;`);
  const boards = await page.evaluate(() => (window as Any).__game.game.barricadeSpots.map((b: Any) => b.barricade.boards));
  expect(boards.every((n: number) => n === 6)).toBe(true);
  expect(r.gained).toBe(200);
});

test('Blutmond: Kill gibt 120 statt 60', async ({ page }) => {
  const gained = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.rounds.type = 'blutmond';
    const z = g.zombies.debugSpawn(-12, 0, 10, 'gehen');
    const before = g.local.wallet.points;
    g.zombies.hit(z, 'koerper', 100, 0);
    return g.local.wallet.points - before;
  });
  expect(gained).toBe(120);
});
