import { test, expect, type Page } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

// Paket 4: Serum-Automaten.
test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
  await page.evaluate(() => {
    const game = (window as Any).__game.game;
    game.openZone('haus_links'); game.openZone('haus_rechts');
    game.local.wallet.points = 60000;
  });
  await page.locator('canvas').click();
});

async function standAt(page: Page, perk: string) {
  await page.evaluate((k) => {
    const game = (window as Any).__game.game;
    const st = game.level.data.stations.find((x: Any) => x.kind === `perk_${k}`);
    game.local.player.teleport(st.pos.x + Math.sin(st.rot) * 1.2, 0, st.pos.z + Math.cos(st.rot) * 1.2);
  }, perk);
  await page.waitForTimeout(250);
}

async function buy(page: Page, perk: string) {
  await standAt(page, perk);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(150);
}

const state = (page: Page) => page.evaluate(() => {
  const game = (window as Any).__game.game;
  const s = game.local;
  return { perks: [...s.perks], pts: s.wallet.points, max: s.player.maxHealth, hud: game.hud().perks.map((p: Any) => p.icon) };
});

test('Stahlhaut 2.500 → 250 Leben; nächster Perk 1.000 teurer; Symbole im HUD', async ({ page }) => {
  await standAt(page, 'stahlhaut');
  expect(await page.evaluate(() => (window as Any).__game.game.hud().prompt)).toContain('Stahlhaut (Leben 250) – 2500');
  await buy(page, 'stahlhaut');
  expect(await state(page)).toMatchObject({ perks: ['stahlhaut'], pts: 57500, max: 250, hud: ['S'] });
  await standAt(page, 'doppelschlag');
  expect(await page.evaluate(() => (window as Any).__game.game.hud().prompt)).toContain('– 3000');
  await buy(page, 'doppelschlag');
  const r = await page.evaluate(() => { const w = (window as Any).__game.game.local.weapons[0]; return { dmg: w.stats.damage, base: w.base.damage }; });
  expect(r).toEqual({ dmg: 120, base: 80 }); // ×1,5
  await expect(page.locator('.hud-perks i')).toHaveCount(2);
});

test('Zu Boden: alle Perks weg, Preis wieder Grundpreis; Packesel-Waffe weg', async ({ page }) => {
  await buy(page, 'packesel');
  await page.evaluate(() => {
    const game = (window as Any).__game.game;
    game.giveWeapon(0, 'smg');
    game.giveWeapon(0, 'zwilling');
  });
  expect(await page.evaluate(() => (window as Any).__game.game.local.weapons.length)).toBe(3);
  await buy(page, 'flinkhand');
  await page.evaluate(() => {
    const w = window as Any;
    w.__game.game.local.player.takeDamage(1e6);
    w.__step(2);
  });
  const r = await page.evaluate(() => {
    const game = (window as Any).__game.game;
    return { perks: [...game.local.perks], weapons: game.local.weapons.length, max: game.local.player.maxHealth };
  });
  expect(r).toEqual({ perks: [], weapons: 2, max: 100 });
  await page.evaluate(() => (window as Any).__step(6 * 60)); // allein wieder aufstehen
  await standAt(page, 'flinkhand');
  expect(await page.evaluate(() => (window as Any).__game.game.hud().prompt)).toContain('– 3000');
});

test('Wiederkehr allein: jedes Serum ein Selbst-Aufstehen, nach 3 Käufen ist der Automat weg', async ({ page }) => {
  for (let i = 0; i < 3; i++) {
    await buy(page, 'wiederkehr');
    // Perk wieder abgeben (wie nach dem Zubodengehen), Selbst-Aufsteher bleiben
    await page.evaluate(() => { const game = (window as Any).__game.game; game.local.perks.clear(); game.applyPerks(game.local); });
  }
  const r = await page.evaluate(() => {
    const game = (window as Any).__game.game;
    return { bought: game.local.soloRevivesBought, revives: game.local.down.selfRevives, prompt: game.hud().prompt };
  });
  expect(r.bought).toBe(3);
  expect(r.revives).toBe(4); // 1 kostenlos + 3 gekauft
  expect(r.prompt ?? '').not.toContain('Wiederkehr');
});

test('Faustschlag: Nahkampf ×3 und Zombie fliegt weg; Kopfjäger +25 % Kopfschaden', async ({ page }) => {
  await buy(page, 'faustschlag');
  await buy(page, 'kopfjaeger');
  const r = await page.evaluate(() => {
    const w = window as Any;
    const game = w.__game.game;
    const p = game.local.player;
    p.teleport(-2, 0, 0);
    p.yaw = Math.PI / 2; p.pitch = 0;
    const z = game.zombies.spawn({ x: -3.1, y: 0, z: 0 }, 1000, 'gehen', undefined, undefined, 'normal');
    w.__step(1);
    const x0 = z.position.x;
    game.local.meleeCooldown = 0;
    game.melee(game.local);
    w.__step(1);
    const melee = { lost: 1000 - z.hp, moved: x0 - z.position.x };
    const z2 = game.zombies.spawn({ x: -8, y: 0, z: 4 }, 1e6, 'gehen', undefined, undefined, 'normal');
    z2.frozen = true;
    w.__step(1);
    game.sceneRef.updateMatrixWorld();
    const h = z2.headPos();
    const eye = p.eye({ x: 0, y: 0, z: 0 });
    p.yaw = Math.atan2(-(h.x - eye.x), -(h.z - eye.z));
    p.pitch = Math.atan2(h.y - eye.y, Math.hypot(h.x - eye.x, h.z - eye.z));
    const hp0 = z2.hp;
    game.shoot(game.local, game.local.weapons[0]);
    return { melee, head: hp0 - z2.hp };
  });
  expect(r.melee.lost).toBe(450);
  expect(r.melee.moved).toBeGreaterThan(1.5);
  expect(r.head).toBe(250); // 80 × 2,5 × 1,25
});
