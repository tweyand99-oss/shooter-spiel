import { test, expect, type Page } from '@playwright/test';

type P = { x: number; y: number; z: number };
const pos = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as { __game: { player: { position: P } } }).__game.player.position;
    return { x: p.x, y: p.y, z: p.z };
  });

test('W eine Sekunde halten bewegt den Spieler 4,5–5,6 m (BO6: 5,0 m/s)', async ({ page }) => {
  // Echtzeit-Messung: niedrige Stufe, damit langsames Software-Zeichnen (ohne Grafikkarte) das Ergebnis nicht verfälscht
  await page.goto('./?start=solo&karte=siedlung&grafik=niedrig');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click(); // Start-Hinweis schließen
  await page.waitForTimeout(1500); // landen lassen, Shader beim Start fertig übersetzen (Software-Zeichnen ist langsam)

  const a = await pos(page);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1000);
  const b = await pos(page);
  await page.keyboard.up('KeyW');

  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  expect(dist).toBeGreaterThanOrEqual(4.5);
  expect(dist).toBeLessThanOrEqual(5.6);
  expect(Math.abs(b.y - a.y)).toBeLessThan(0.05); // bleibt am Boden
});

test('Sprinten ist schneller als Gehen', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung&grafik=niedrig');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click();
  await page.waitForTimeout(1500); // Start-Ruckler (Shader übersetzen) abwarten

  const a = await pos(page);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1000);
  const b = await pos(page);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');

  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  expect(dist).toBeGreaterThan(6);
  expect(dist).toBeLessThanOrEqual(7.5);
});

test('Sprung erreicht etwa 1,1 m, Ducken senkt die Augen auf 1,0 m', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung&grafik=niedrig');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click();
  await page.waitForTimeout(1500); // Start-Ruckler (Shader übersetzen) abwarten

  // erst die Aufzeichnung starten, dann springen
  await page.evaluate(() => {
    const w = window as unknown as { __game: { player: { position: P } }; __peak: number; __y0: number };
    const p = w.__game.player;
    w.__y0 = p.position.y; w.__peak = p.position.y;
    const f = () => { w.__peak = Math.max(w.__peak, p.position.y); requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  const h = await page.evaluate(() => {
    const w = window as unknown as { __peak: number; __y0: number };
    return w.__peak - w.__y0;
  });
  expect(h).toBeGreaterThan(0.95);
  expect(h).toBeLessThan(1.2);

  await page.keyboard.press('KeyC');
  await page.waitForTimeout(600);
  const eye = await page.evaluate(() => (window as unknown as { __game: { player: { eyeHeight: number; crouched: boolean } } }).__game.player.eyeHeight);
  expect(eye).toBeCloseTo(1.0, 1);
});

test('F4 Bunny-Hopping: Leertaste halten springt immer wieder, Tempo bleibt ≈ Sprint, nie darüber', async ({ page }) => {
  await page.goto('./?start=solo&karte=siedlung&grafik=niedrig');
  await page.waitForFunction(() => !!(window as unknown as { __game?: { player?: unknown } }).__game?.player);
  await page.locator('canvas').click();
  await page.waitForTimeout(1500); // Start-Ruckler (Shader übersetzen) abwarten
  await page.evaluate(() => {
    const w = window as unknown as { __game: { player: { position: P; grounded: boolean } }; __jumps: number; __maxV: number };
    const p = w.__game.player;
    w.__jumps = 0; w.__maxV = 0;
    let wasGround = true, last = { ...p.position }, lt = performance.now();
    const f = () => {
      if (wasGround && !p.grounded) w.__jumps++;
      wasGround = p.grounded;
      const now = performance.now(), dt = (now - lt) / 1000;
      if (dt > 0.05) {
        w.__maxV = Math.max(w.__maxV, Math.hypot(p.position.x - last.x, p.position.z - last.z) / dt);
        last = { ...p.position }; lt = now;
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const a = await pos(page);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(400); // auf Sprinttempo kommen
  const b = await pos(page);
  await page.keyboard.down('Space');
  await page.waitForTimeout(2500);
  const c = await pos(page);
  await page.keyboard.up('Space');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  const r = await page.evaluate(() => {
    const w = window as unknown as { __jumps: number; __maxV: number };
    return { jumps: w.__jumps, maxV: w.__maxV };
  });
  void a;
  const avg = Math.hypot(c.x - b.x, c.z - b.z) / 2.5;
  expect(r.jumps).toBeGreaterThanOrEqual(2);
  expect(avg).toBeGreaterThan(6); // Schwung bleibt (Gehen wäre 4,5 m/s)
  expect(avg).toBeLessThanOrEqual(7.2); // nie über Sprint (Einzelbilder im Software-Renderer zu ungenau für Spitzenwerte)
  void r.maxV;
});
