import { test, expect, type Page } from '@playwright/test';
import { startSolo, type Any } from './helpers';

async function startWith(page: Page, figur: string) {
  await page.goto('./?karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game);
  await page.evaluate((f) => (window as Any).__game.setFigure(f), figur);
  await page.waitForTimeout(300);
  await startSolo(page);
  await page.evaluate(() => { (window as Any).__game.game.viewMode = 'schulter'; });
  await page.waitForFunction(() => !!(window as Any).__game.game.localAvatar.userData.anim, undefined, { timeout: 60_000 });
}

test('Nyxpaw: Stand → Idle, vorwärts laufen → Jog, Waffe in der rechten Hand', async ({ page }) => {
  test.setTimeout(90_000);
  await startWith(page, 'nyxpaw');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as Any).__game.game.localAvatar.userData.anim.current.base)).toBe('Idle_Loop');
  await page.locator('canvas').click();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const av = (window as Any).__game.game.localAvatar;
    const anim = av.userData.anim;
    const hand = anim.handBone();
    const hp = hand.getWorldPosition(hand.position.clone());
    const gun = av.getObjectByName('waffe_pistole');
    const gp = gun.getWorldPosition(hand.position.clone());
    return { base: anim.current.base, upper: anim.current.upper, gunDist: hp.distanceTo(gp) };
  });
  await page.keyboard.up('KeyW');
  expect(r.base).toBe('Jog_Fwd_Loop');
  expect(r.upper).toBe('Pistol_Idle_Loop');
  expect(r.gunDist).toBeLessThan(0.05);
});

test('Nyxpaw: Brustknochen federt beim Anlaufen nach', async ({ page }) => {
  test.setTimeout(90_000);
  await startWith(page, 'nyxpaw');
  await page.locator('canvas').click();
  await page.keyboard.down('KeyW');
  let maxOff = 0;
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(60);
    const off = await page.evaluate(() => {
      const anim = (window as Any).__game.game.localAvatar.userData.anim;
      const s = anim.springs.find((x: Any) => x.bone.name === 'DEF-brustL');
      return s.bone.position.distanceTo(s.rest);
    });
    maxOff = Math.max(maxOff, off);
  }
  await page.keyboard.up('KeyW');
  expect(maxOff).toBeGreaterThan(0.001);
});

test('Zielen und Schießen in Schulteransicht → Oberkörper Aim/Shoot', async ({ page }) => {
  test.setTimeout(90_000);
  await startWith(page, 'ofelia');
  await page.locator('canvas').click();
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as Any).__game.game.localAvatar.userData.anim.current.upper)).toBe('Pistol_Aim_Neutral');
  await page.mouse.down();
  await page.waitForTimeout(50);
  const up = await page.evaluate(() => (window as Any).__game.game.localAvatar.userData.anim.current.upper);
  await page.mouse.up();
  await page.mouse.up({ button: 'right' });
  expect(up).toBe('Pistol_Shoot');
});

for (const id of ['mira', 'crimson', 'scarlet', 'sunny']) {
  test(`${id} (Meshy, geriggt) lädt mit Animationen und Brust-/Po-Federknochen`, async ({ page }) => {
    test.setTimeout(90_000);
    await startWith(page, id);
    const r = await page.evaluate(() => {
      const av = (window as Any).__game.game.localAvatar;
      const names: string[] = [];
      av.traverse((o: Any) => { if (o.isBone) names.push(o.name); });
      return { figur: av.userData.figur, anim: !!av.userData.anim, federn: names.filter((n) => /brust|po/.test(n)).length };
    });
    expect(r.figur).toBe(id);
    expect(r.anim).toBe(true);
    expect(r.federn).toBeGreaterThanOrEqual(4);
  });
}
