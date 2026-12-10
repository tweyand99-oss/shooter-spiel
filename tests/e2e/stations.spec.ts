import { test, expect, type Page } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

// Paket 2B: Westen, Schlackepresse, Waffen-Werkstatt, Spezialwaffen-Station, neue Feuerarten, Munitionsarten.
const g = (page: Page, fn: (game: Any) => unknown) => page.evaluate(`(${fn.toString()})(window.__game.game)`);

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
  await g(page, (game) => { game.openZone('haus_links'); game.openZone('haus_rechts'); game.local.wallet.points = 50000; });
  await page.locator('canvas').click();
});

/** Vor eine Station stellen (1,3 m vor dem Marker in Blickrichtung). */
async function standAt(page: Page, kind: string) {
  await page.evaluate((k) => {
    const game = (window as Any).__game.game;
    const st = game.level.data.stations.find((x: Any) => x.kind === k);
    game.local.player.teleport(st.pos.x + Math.sin(st.rot) * 1.3, 0, st.pos.z + Math.cos(st.rot) * 1.3);
  }, kind);
  await page.waitForTimeout(250);
}

async function holdE(page: Page) {
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(150);
}

const prompt = (page: Page) => g(page, (game) => game.hud().prompt) as Promise<string>;

test('Westen: Q blättert die Stufen, Kauf, Schaden wird anteilig abgefangen, Lava geht durch', async ({ page }) => {
  await standAt(page, 'weste');
  expect(await prompt(page)).toContain('Leichte Weste – 1500');
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(150);
  expect(await prompt(page)).toContain('Mittlere Weste – 3000');
  await holdE(page);
  const r = await g(page, (game) => {
    const p = game.local.player;
    p.takeDamage(50);
    const afterHit = { hp: p.health, dur: p.vest.durability, tier: p.vest.tier };
    p.health = 100;
    p.takeDamage(10, true); // Lava
    return { ...afterHit, lava: p.health, pts: game.local.wallet.points, hud: game.hud().vest };
  }) as Any;
  expect(r).toMatchObject({ tier: 2, hp: 77.5, dur: 172.5, lava: 90, pts: 47000 });
  expect(r.hud.tier).toBe(2);
  await expect(page.locator('.hud-weste')).toBeVisible();
});

test('Schlackepresse: Waffe hinein, 5 s, abholen → Glüh-Wespe mit größerem Magazin', async ({ page }) => {
  await g(page, (game) => game.giveWeapon(0, 'smg'));
  await standAt(page, 'presse');
  expect(await prompt(page)).toContain('Wespe aufrüsten (Stufe 1) – 3000');
  await holdE(page);
  const mid = await g(page, (game) => ({ inPress: game.local.weapons.find((w: Any) => w.id === 'smg').inPress, held: game.local.weapons[game.local.held].id, phase: game.local.press.phase })) as Any;
  expect(mid).toEqual({ inPress: true, held: 'pistole', phase: 'arbeitet' });
  await page.evaluate(() => (window as Any).__step(5.2 * 60));
  expect(await prompt(page)).toContain('Glüh-Wespe nehmen');
  await holdE(page);
  const r = await g(page, (game) => { const w = game.local.weapons[game.local.held]; return { id: w.id, up: w.upgrade, ammo: w.ammo, dmg: w.stats.damage, name: game.hud().weapon }; });
  expect(r).toEqual({ id: 'smg', up: 1, ammo: 45, dmg: 180, name: 'Glüh-Wespe' });
});

test('Schlackepresse: nicht abgeholt → Waffe nach 20 s weg', async ({ page }) => {
  await g(page, (game) => game.giveWeapon(0, 'smg'));
  await standAt(page, 'presse');
  await holdE(page);
  await page.evaluate(() => (window as Any).__step(26 * 60));
  expect(await g(page, (game) => game.local.weapons.map((w: Any) => w.id))).toEqual(['pistole']);
});

test('Werkstatt: Seltenheit Grün, dann mit Q Munitionsart Brand kaufen', async ({ page }) => {
  await g(page, (game) => game.giveWeapon(0, 'smg'));
  await standAt(page, 'werkstatt');
  expect(await prompt(page)).toContain('Seltenheit Grün – 1000');
  await holdE(page);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(150);
  expect(await prompt(page)).toContain('Munitionsart Brand – 5000');
  await holdE(page);
  const r = await g(page, (game) => { const w = game.local.weapons[game.local.held]; return { rar: w.rarity, typ: w.ammoType, dmg: w.stats.damage, held: w.id, color: game.hud().weaponColor }; });
  expect(r).toEqual({ rar: 1, typ: 'brand', dmg: 113, held: 'smg', color: '#5fd35f' });
});

test('Spezialwaffen-Station: Flammenwerfer 3.000, Q → Nagelpistole 3.500', async ({ page }) => {
  await standAt(page, 'spezial');
  expect(await prompt(page)).toContain('Flammenwerfer – 3000');
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(150);
  expect(await prompt(page)).toContain('Nagelpistole – 3500');
  await holdE(page);
  expect(await g(page, (game) => ({ id: game.local.weapons[game.local.held].id, pts: game.local.wallet.points }))).toEqual({ id: 'nagelpistole', pts: 46500 });
});

test.describe('neue Feuerarten', () => {
  test.beforeEach(async ({ page }) => {
    await page.evaluate(() => {
      const w = window as Any;
      w.__fire = (id: string, yaw = Math.PI / 2, pitch = 0) => {
        const game = w.__game.game;
        const s = game.local;
        game.giveWeapon(s.index, id);
        s.player.yaw = yaw; s.player.pitch = pitch;
        game.shoot(s, s.weapons[s.held]);
      };
      w.__z = (x: number, z: number, hp = 1e6) => {
        const zz = w.__game.game.zombies.spawn({ x, y: 0, z }, hp, 'gehen', undefined, undefined, 'normal');
        zz.frozen = true;
        zz.position.set(x, 0, z);
        return zz;
      };
    });
  });

  test('Schienenkanone: lädt 0,6 s, durchschlägt alle Zombies in einer Reihe', async ({ page }) => {
    const r = await page.evaluate(() => {
      const w = window as Any;
      const zs = [-6, -8, -10, -12].map((x) => w.__z(x, 0, 2000));
      w.__step(1);
      w.__game.game.sceneRef.updateMatrixWorld();
      w.__fire('schienenkanone');
      const before = zs.filter((z: Any) => z.state === 'tot').length;
      w.__step(45); // 0,75 s
      return { before, after: zs.filter((z: Any) => z.state === 'tot').length };
    });
    expect(r).toEqual({ before: 0, after: 4 });
  });

  test('Sprengbolzen: steckt im Zombie, explodiert erst nach 1 s', async ({ page }) => {
    const r = await page.evaluate(() => {
      const w = window as Any;
      const z = w.__z(-7, 0, 900);
      const z2 = w.__z(-8, 1.2, 600);
      w.__step(1);
      w.__game.game.sceneRef.updateMatrixWorld();
      w.__fire('sprengbolzen');
      w.__step(30);
      const half = [z.state, z2.state];
      w.__step(40);
      return { half, end: [z.state, z2.state] };
    });
    expect(r.half).toEqual(['jagt', 'jagt']);
    expect(r.end).toEqual(['tot', 'tot']);
  });

  test('Granatwerfer: Bogenflug, Flächenschaden beim Einschlag', async ({ page }) => {
    const r = await page.evaluate(() => {
      const w = window as Any;
      const zs = [w.__z(-14, 0, 700), w.__z(-14, 1.5, 700), w.__z(-15, -1.2, 700)];
      w.__step(1);
      w.__game.game.sceneRef.updateMatrixWorld();
      w.__fire('granatwerfer', Math.PI / 2, -0.06); // Bogen landet bei ≈ 12 m
      w.__step(120);
      return zs.filter((z: Any) => z.state === 'tot').length;
    });
    expect(r).toBeGreaterThanOrEqual(2);
  });

  test('Munitionsart Verwirrung: getroffener Zombie greift andere Zombies an', async ({ page }) => {
    const r = await page.evaluate(() => {
      const w = window as Any;
      const game = w.__game.game;
      const a = w.__z(-6, 0, 1e6);
      const b = w.__z(-7.2, 0, 600);
      w.__step(1);
      game.sceneRef.updateMatrixWorld();
      game.giveWeapon(0, 'smg');
      const smg = game.local.weapons[game.local.held];
      smg.ammoType = 'verwirrung';
      const rnd = Math.random;
      Math.random = () => 0.01; // sicher auslösen
      game.local.player.yaw = Math.PI / 2; game.local.player.pitch = 0;
      game.shoot(game.local, smg);
      Math.random = rnd;
      a.frozen = false;
      const confused = a.confusedLeft > 0;
      w.__step(6 * 60);
      return { confused, bHp: b.state === 'tot' ? 0 : b.hp };
    });
    expect(r.confused).toBe(true);
    expect(r.bHp).toBeLessThan(600);
  });
});
