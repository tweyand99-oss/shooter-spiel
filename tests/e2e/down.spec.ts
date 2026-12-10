import { test, expect, type Page } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

// Paket 3: am Boden, Wiederbeleben, Ausbluten, Selbst-Aufstehen, Geld-Anfrage.

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
});

/** Zweite Figur mit fester Eingabe (Tasten in window.__keys2) neben den Spieler stellen. */
async function addMate(page: Page) {
  await page.evaluate(() => {
    const w = window as Any;
    const game = w.__game.game;
    w.__keys2 = new Set<string>();
    w.__press2 = new Set<string>();
    const input = {
      device: 'maus',
      isDown: (a: string) => w.__keys2.has(a),
      pressed: (a: string) => { const p = w.__press2.has(a); w.__press2.delete(a); return p; },
      look: () => [0, 0], move: () => [0, 0],
    };
    const s = game.addSlot(1, input);
    s.player.teleport(-2, 0, 1.0);
  });
}

test('Allein: zu Boden (−5 % Punkte, Pistole), nach 5 s kostenlos wieder auf; beim zweiten Mal Spielende', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const game = w.__game.game;
    const s = game.local;
    s.wallet.points = 2000;
    game.giveWeapon(0, 'smg');
    s.player.takeDamage(500);
    w.__step(1);
    const down = { downed: s.player.downed, pts: s.wallet.points, held: game.heldWeapon(s).id, hud: game.hud().down, over: game.gameOver };
    w.__step(5.2 * 60);
    const up = { downed: s.player.downed, hp: s.player.health, held: game.heldWeapon(s).id };
    s.player.takeDamage(500);
    w.__step(2);
    return { down, up, over: game.gameOver };
  });
  expect(r.down).toMatchObject({ downed: true, pts: 1900, held: 'pistole', over: false });
  expect(r.down.hud.self).toBeGreaterThan(4);
  expect(r.up).toEqual({ downed: false, hp: 100, held: 'smg' });
  expect(r.over).toBe(true);
});

test('Koop: Zombies ignorieren Liegende; Mitspieler belebt mit 1,5 s E halten wieder', async ({ page }) => {
  await addMate(page);
  const r = await page.evaluate(() => {
    const w = window as Any;
    const game = w.__game.game;
    const s = game.local;
    s.player.takeDamage(500);
    w.__step(1);
    const icon = game.sceneRef.getObjectByName('deko_wiederbeleben'); // nur für Mitspieler sichtbar → hier keins
    const before = { downed: s.player.downed, state: s.down.state, icon: !!icon?.visible, over: game.gameOver };
    w.__keys2.add('benutzen');
    w.__step(1 * 60);
    const mid = s.down.revive;
    w.__step(0.6 * 60);
    w.__keys2.delete('benutzen');
    return { before, mid, after: { downed: s.player.downed, hp: s.player.health } };
  });
  expect(r.before).toEqual({ downed: true, state: 'amBoden', icon: false, over: false });
  expect(r.mid).toBeGreaterThan(0.6);
  expect(r.after).toEqual({ downed: false, hp: 100 });
});

test('Koop: Mitspieler liegt → Symbol über ihm; nach 45 s ausgeblutet; neue Runde: Pistole + Wunderwaffe, Messer weg', async ({ page }) => {
  await addMate(page);
  const r = await page.evaluate(() => {
    const w = window as Any;
    const game = w.__game.game;
    const m = game.slots[1];
    game.giveWeapon(1, 'smg');
    game.giveWeapon(1, 'blitzspule');
    m.butcher = true;
    m.player.takeDamage(1e6);
    w.__step(1);
    game.updateView(0);
    const icon = game.sceneRef.getObjectByName('deko_wiederbeleben');
    const shown = !!icon?.visible;
    w.__step(46 * 60);
    const out = { state: m.down.state, dead: m.player.dead, over: game.gameOver };
    game.onRoundStart(2);
    return { shown, out, after: { state: m.down.state, hp: m.player.health, weapons: m.weapons.map((x: Any) => x.id), butcher: m.butcher } };
  });
  expect(r.shown).toBe(true);
  expect(r.out).toEqual({ state: 'tot', dead: true, over: false });
  expect(r.after).toEqual({ state: 'lebt', hp: 100, weapons: ['pistole', 'blitzspule'], butcher: false });
});

test('Geld-Anfrage: zu wenig Punkte an der Wand → G fragt, Mitspieler gibt mit G genau den Fehlbetrag', async ({ page }) => {
  await addMate(page);
  const r = await page.evaluate(() => {
    const w = window as Any;
    const game = w.__game.game;
    const s = game.local;
    const m = game.slots[1];
    const wall = game.level.data.wallBuys.find((x: Any) => x.item === 'feldkarabiner');
    s.player.teleport(wall.pos.x, 0, wall.pos.z + 1);
    s.wallet.points = 200;
    m.wallet.points = 1000;
    w.__step(1);
    const prompt = game.hud().prompt;
    // lokaler Spieler drückt G (über die Testeingabe des Spiels)
    const inp = s.input;
    const orig = inp.pressed;
    let once = true;
    inp.pressed = (a: string) => (a === 'teilen' && once ? (once = false, true) : orig.call(inp, a));
    w.__step(1);
    inp.pressed = orig;
    const req = game.money.pendingFor(1, game.now);
    w.__press2.add('teilen');
    w.__step(1);
    return { prompt, req: req && { amount: req.amount, what: req.what }, pts: [s.wallet.points, m.wallet.points] };
  });
  expect(r.prompt).toContain('[G] Mitspieler fragen');
  expect(r.req).toEqual({ amount: 300, what: 'Feldkarabiner kaufen' });
  expect(r.pts).toEqual([500, 700]);
});
