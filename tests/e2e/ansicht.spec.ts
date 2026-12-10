import { test, expect } from '@playwright/test';
import { startSolo, type Any } from './helpers';

test('Taste T schaltet Ego ↔ Schulter, Wahl bleibt nach Neuladen', async ({ page }) => {
  await startSolo(page);
  expect(await page.evaluate(() => (window as Any).__game.game.viewMode)).toBe('ego');
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as Any).__game.game.viewMode)).toBe('schulter');
  await page.waitForTimeout(400);
  await startSolo(page);
  expect(await page.evaluate(() => (window as Any).__game.game.viewMode)).toBe('schulter');
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as Any).__game.game.viewMode)).toBe('ego');
});

test('Prüfschwerpunkt 1: Rücken an der Hecke → Kamera bleibt davor', async ({ page }) => {
  await startSolo(page);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.viewMode = 'schulter';
    const p = g.local.player;
    p.teleport(-12, 0, -7.2);
    p.yaw = Math.PI; p.pitch = 0; // Blick nach +Z, Hecke (z = −8) im Rücken
    g.updateView(1 / 60);
    const cam = (window as Any).__game.camera.position;
    const eye = { x: p.position.x, y: p.position.y + 1.6, z: p.position.z };
    return { camZ: cam.z, dist: Math.hypot(cam.x - eye.x, cam.y - eye.y, cam.z - eye.z) };
  });
  expect(r.camZ).toBeGreaterThan(-8 + 0.15);
  expect(r.dist).toBeLessThan(1.0);
  expect(r.dist).toBeGreaterThanOrEqual(0.29);
});

test('Prüfschwerpunkt 1: Blick steil nach oben → Kamera bleibt über dem Boden und hinter der Figur', async ({ page }) => {
  await startSolo(page);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.viewMode = 'schulter';
    const p = g.local.player;
    p.teleport(0, 0, 0);
    p.yaw = Math.PI / 2; p.pitch = 1.2; // steil nach oben → Kamera wandert nach unten
    g.updateView(1 / 60);
    const c = (window as Any).__game.camera.position;
    return { y: c.y, behind: c.x - p.position.x };
  });
  expect(r.y).toBeGreaterThan(0.1);
  expect(r.behind).toBeGreaterThan(0.3);
});

test('Prüfschwerpunkt 2: Schulter-Schuss trifft dort, wo das Fadenkreuz ist (Kopf auf 3 m)', async ({ page }) => {
  await startSolo(page);
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.viewMode = 'schulter';
    const p = g.local.player;
    p.teleport(0, 0, 0);
    p.yaw = Math.PI / 2; p.pitch = 0; // Blick nach −X
    g.updateView(1 / 60);
    const cam = (window as Any).__game.camera.position;
    const z = g.zombies.debugSpawn(0, 0, 1000, 'gehen');
    z.frozen = true;
    const h = z.headPos();
    // Zombie so verschieben, dass sein Kopf 3 m vor der Kamera genau in der Bildmitte liegt
    z.position.x = cam.x - 3 - (h.x - z.position.x);
    z.position.z = cam.z - (h.z - z.position.z);
    (window as Any).__hits = [];
    g.onEvent((e: Any) => { if (e.kind === 'treffer') (window as Any).__hits.push(e.kopf); });
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = (window as Any).__game.game; g.updateView(1 / 60); });
  // bis zu 3 Schüsse (unter Last ist ein frischer Zombie erst nach einem Bild treffbar); jeder Treffer muss am Kopf sitzen
  for (let i = 0; i < 3; i++) {
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.up();
    await page.waitForTimeout(400);
    if ((await page.evaluate(() => (window as Any).__hits.length)) > 0) break;
  }
  const hits = await page.evaluate(() => (window as Any).__hits);
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.every((k: boolean) => k)).toBe(true);
});

for (const id of ['standard', 'kavrina', 'nyxpaw']) {
  test(`Prüfschwerpunkt 3: Figur „${id}“ in Schulteransicht sichtbar, ohne Fehler`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?karte=siedlung');
    await page.waitForFunction(() => !!(window as Any).__game);
    await page.evaluate((f) => (window as Any).__game.setFigure(f), id);
    await page.waitForTimeout(300);
    await startSolo(page);
    await page.evaluate(() => { (window as Any).__game.game.viewMode = 'schulter'; });
    await page.waitForFunction((f) => (window as Any).__game.game.localAvatar?.userData.figur === f && (window as Any).__game.game.localAvatar.children.length > 0, id, { timeout: 60_000 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const g = (window as Any).__game.game;
      return { visible: g.localAvatar.visible, gun: g.firstPersonVisible };
    });
    expect(r).toEqual({ visible: true, gun: false });
    expect(errors).toEqual([]);
  });
}

test('Prüfschwerpunkt 4: Umschalten beim Zielen und Nachladen → FOV wieder 75, Ego-Waffe wieder an', async ({ page }) => {
  await startSolo(page);
  await page.mouse.down({ button: 'right' });
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(150);
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(150);
  await page.keyboard.press('KeyT');
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    return { fov: Math.round((window as Any).__game.camera.fov), mode: g.viewMode, gun: g.firstPersonVisible, avatar: g.localAvatar?.visible ?? false };
  });
  expect(r).toEqual({ fov: 75, mode: 'ego', gun: true, avatar: false });
});

test('Fix 1: Controller + Zielen in Schulteransicht → Blick dreht sich nicht von selbst', async ({ page }) => {
  await startSolo(page);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.viewMode = 'schulter';
    g.aimAssist = true;
    const z = g.zombies.debugSpawn(-12, 0, 5000, 'gehen'); z.frozen = true; // Ziel weit außerhalb der 6°
    z.position.z = 8;
    const s = g.local;
    s.input = { isDown: (a: string) => a === 'zielen', pressed: () => false, look: () => [0, 0], move: () => [0, 0], device: 'controller' };
    s.player.teleport(0, 0, 0); s.player.yaw = Math.PI / 2; s.player.pitch = 0;
    const yaw0 = s.player.yaw;
    for (let i = 0; i < 30; i++) g.update(1 / 60);
    return Math.abs(s.player.yaw - yaw0);
  });
  expect(r).toBeLessThan(0.01);
});

test('Fix 2: Zombie hinter der Schulter im Kamerastrahl → Schuss geht trotzdem nach vorn', async ({ page }) => {
  await startSolo(page);
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.viewMode = 'schulter';
    const p = g.local.player;
    p.teleport(0, 0, 0); p.yaw = Math.PI / 2; p.pitch = 0.2; // Blick nach −X leicht hoch → Kamera tiefer, hinten (+X) rechts (−Z)
    const z = g.zombies.debugSpawn(1.0, 0, 5000, 'gehen'); z.frozen = true;
    z.position.set(1.0, 0, -0.55);
  });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.updateView(1 / 60);
    const d = g.aimDir(g.local);
    return { x: d.x, z: d.z };
  });
  expect(r.x).toBeLessThan(-0.7); // überwiegend nach vorn (−X)
});

test('Fix 3: Rücken eng in der Ecke → Kamera nicht hinter der Wand', async ({ page }) => {
  await startSolo(page);
  const r = await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.viewMode = 'schulter';
    const p = g.local.player;
    p.teleport(-12, 0, -7.65); // Hecke z = −8 (Dicke 0,3 → Fläche bei −7,85)
    p.yaw = Math.PI; p.pitch = 0; // Blick nach +Z, Hecke direkt im Rücken
    g.updateView(1 / 60);
    return (window as Any).__game.camera.position.z;
  });
  expect(r).toBeGreaterThan(-7.85);
});
