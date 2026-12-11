import { test, expect, type Page, type BrowserContext } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

async function typeCode(page: Page, code: string) {
  await page.locator('.code-feld').first().click();
  // Klick blättert ein Zeichen weiter → Feld leeren und neu tippen
  await page.keyboard.press('Backspace');
  await page.keyboard.type(code);
}

async function joinAs(context: BrowserContext, code: string): Promise<Page> {
  const guest = await context.newPage();
  await guest.goto('./?netz=lokal&karte=siedlung');
  await guest.getByRole('button', { name: 'Koop beitreten' }).click();
  await typeCode(guest, code);
  await guest.locator('#j-beitreten').click();
  return guest;
}

async function connect(context: BrowserContext, guestCount = 1) {
  const host = await context.newPage();
  await host.goto('./?netz=lokal&karte=siedlung');
  await host.getByRole('button', { name: 'Koop hosten' }).click();
  const code = (await host.locator('#raumcode').textContent())!.trim();
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);

  const guests: Page[] = [];
  for (let k = 0; k < guestCount; k++) {
    guests.push(await joinAs(context, code));
    await expect(host.locator('#lobby-start')).toContainText(`${k + 2} Spieler`);
  }
  await host.locator('#lobby-start').click();

  await host.waitForFunction((n) => (window as Any).__game?.game?.slots?.filter((s: Any) => s?.connected).length === n, guestCount + 1);
  for (const g of guests) await g.waitForFunction(() => (window as Any).__game?.game?.role === 'gast');
  return { host, guest: guests[0], guests, code };
}

test('Koop: Gast tritt bei und sieht die Zombies des Hosts', async ({ context }) => {
  test.setTimeout(45_000);
  const { host, guest } = await connect(context);
  // Host spawnt sofort einen Zombie
  await host.evaluate(() => { const g = (window as Any).__game.game; g.roundsEnabled = false; g.zombies.debugSpawn(-12, 0, 150, 'gehen'); });
  await guest.waitForFunction(() => (window as Any).__game.game.zombies.list.length === 1, undefined, { timeout: 5000 });
  // Gast bewegt sich → Host kennt die Position
  await guest.locator('canvas').click();
  await guest.keyboard.down('KeyW');
  await guest.waitForTimeout(800);
  await guest.keyboard.up('KeyW');
  await guest.waitForTimeout(300);
  const gp = await guest.evaluate(() => { const p = (window as Any).__game.game.local.player.position; return [p.x, p.z]; });
  const hp = await host.evaluate(() => { const p = (window as Any).__game.game.slots[1].player.position; return [p.x, p.z]; });
  expect(Math.hypot(gp[0] - hp[0], gp[1] - hp[1])).toBeLessThan(0.5);
  // Punkte beider Spieler beim Gast sichtbar
  const pts = await guest.evaluate(() => (window as Any).__game.game.hud().points);
  expect(pts).toEqual([500, 500]);
});

test('Prüfschwerpunkt 2: Gast schließt den Tab → Host spielt alleine weiter', async ({ context }) => {
  test.setTimeout(45_000);
  const { host, guest } = await connect(context);
  await host.evaluate(() => { (window as Any).__game.game.rounds.startAt(4); });
  const before = await host.evaluate(() => (window as Any).__game.game.rounds.remaining);
  expect(before).toBe(20); // 2 Spieler, Runde 4
  await guest.close();
  await host.waitForFunction(() => (window as Any).__game.game.slots[1].connected === false, undefined, { timeout: 10_000 });
  const r = await host.evaluate(() => ({
    players: (window as Any).__game.game.rounds.playerCount,
    remaining: (window as Any).__game.game.rounds.remaining,
    avatar: !!(window as Any).__game.scene.getObjectByName('mitspieler'),
  }));
  expect(r.players).toBe(1);
  expect(r.remaining).toBe(14);
  expect(r.avatar).toBe(false);
  await expect(host.getByText('Du spielst alleine weiter')).toBeVisible();
});

test('Host verlässt das Spiel → Gast bekommt eine Meldung', async ({ context }) => {
  test.setTimeout(45_000);
  const { host, guest } = await connect(context);
  await host.close();
  await expect(guest.getByText('Host hat das Spiel verlassen')).toBeVisible({ timeout: 10_000 });
});

test('Prüfschwerpunkt 1: Beitritt ohne Host scheitert nach höchstens 15 s mit klarer Meldung', async ({ page }) => {
  test.setTimeout(40_000);
  await page.goto('./?karte=siedlung'); // echtes Internet-Backend (PeerJS)
  await page.getByRole('button', { name: 'Koop beitreten' }).click();
  await typeCode(page, 'XXXXX');
  const t0 = Date.now();
  await page.locator('#j-beitreten').click();
  await expect(page.getByRole('heading', { name: 'Verbindung fehlgeschlagen' })).toBeVisible({ timeout: 16_000 });
  expect(Date.now() - t0).toBeLessThan(16_000);
  await expect(page.locator('#fehler-erneut')).toBeVisible();
  await page.locator('#fehler-solo').click();
  await page.waitForFunction(() => (window as Any).__game?.game?.role === 'solo');
});

test('Review Focus 3: Gast sieht Art, Panzerung, Rundenart und Drops des Hosts', async ({ context }) => {
  test.setTimeout(60_000);
  const { host, guest } = await connect(context);
  // Gepanzerter mit Helm
  await host.evaluate(() => {
    const g = (window as Any).__game.game;
    g.roundsEnabled = false;
    const z = g.zombies.spawn({ x: -14, y: 0, z: 3 }, 5000, 'gehen', undefined, undefined, 'gepanzert');
    z.frozen = true;
    (window as Any).__z = z;
  });
  await guest.waitForFunction(() => {
    const z = (window as Any).__game.game.zombies.list[0];
    return z && z.kind === 'gepanzert' && z.visual && z.armorVisible?.helm === true;
  }, undefined, { timeout: 5000 });
  // Host bricht den Helm
  await host.evaluate(() => { const g = (window as Any).__game.game; const z = (window as Any).__z; g.zombies.hit(z, 'kopf', z.armor.helm, 0, 'kopf'); });
  await guest.waitForFunction(() => (window as Any).__game.game.zombies.list[0]?.armorVisible?.helm === false, undefined, { timeout: 5000 });
  // Blutmond
  await host.evaluate(() => { (window as Any).__game.game.rounds.type = 'blutmond'; });
  await guest.waitForFunction(() => (window as Any).__game.game.rounds.type === 'blutmond', undefined, { timeout: 5000 });
  // Drop neben dem Gast → Gast hebt auf → beide haben Faktor 2 (Blutmond aus, damit nur der Drop zählt)
  await host.evaluate(() => {
    const g = (window as Any).__game.game;
    g.rounds.type = 'normal';
    const gp = g.slots[1].player.position;
    g.spawnDrop('doppelt', { x: gp.x + 4, y: 0, z: gp.z });
  });
  await guest.waitForFunction(() => (window as Any).__game.game.drops.drops.length === 1, undefined, { timeout: 5000 });
  await guest.evaluate(() => {
    const g = (window as Any).__game.game;
    const d = g.drops.drops[0];
    g.local.player.teleport(d.pos.x, 0, d.pos.z);
  });
  await host.waitForFunction(() => (window as Any).__game.game.slots.every((s: Any) => s.wallet.multiplier === 2), undefined, { timeout: 5000 });
  await guest.waitForFunction(() => {
    const g = (window as Any).__game.game;
    return g.drops.drops.length === 0 && g.local.wallet.multiplier === 2 && (g.hud().doubleSec ?? 0) > 25;
  }, undefined, { timeout: 5000 });
});

test('Koop: Blutmond beim Host färbt beim Gast Nebel und Himmel', async ({ context }) => {
  test.setTimeout(45_000);
  const { host, guest } = await connect(context);
  const before = await guest.evaluate(() => (window as Any).__game.scene.fog.color.getHex());
  await host.evaluate(() => { const g = (window as Any).__game.game; g.roundsEnabled = false; g.rounds.type = 'blutmond'; });
  await guest.waitForFunction((b) => (window as Any).__game.scene.fog.color.getHex() !== b, before, { timeout: 5000 });
});

test('Prüfung 2a #2: eingekeilter Gast wird freigeschoben', async ({ context }) => {
  test.setTimeout(60_000);
  const { host, guest } = await connect(context);
  await guest.evaluate(() => { const pl = (window as Any).__game.game.local.player; pl.teleport(-4, 0, 3); pl.yaw = Math.PI / 2; });
  await host.waitForTimeout(500);
  await host.evaluate(() => {
    const g = (window as Any).__game.game;
    g.roundsEnabled = false;
    for (const [dx, dz] of [[-0.75, 0], [0.75, 0], [0, -0.75], [0, 0.75]]) g.zombies.debugSpawn(-4 + dx, 3 + dz, 1e6, 'gehen').frozen = true;
  });
  await guest.waitForFunction(() => (window as Any).__game.game.zombies.list.length === 4, undefined, { timeout: 5000 });
  await guest.waitForTimeout(500);
  const start = await guest.evaluate(() => { const p = (window as Any).__game.game.local.player.position; return { x: p.x, z: p.z }; });
  await guest.locator('canvas').click();
  await guest.keyboard.down('KeyW');
  await guest.waitForFunction((s) => {
    const p = (window as Any).__game.game.local.player.position;
    return Math.hypot(p.x - s.x, p.z - s.z) >= 0.5;
  }, start, { timeout: 4000 });
  await guest.keyboard.up('KeyW');
});

test('RF3 Waffen: Gast feuert die Blitzspule → Host-Zombies sterben, Gast sieht den Blitz', async ({ context }) => {
  test.setTimeout(60_000);
  const { host, guest } = await connect(context);
  await guest.evaluate(() => { const pl = (window as Any).__game.game.local.player; pl.teleport(-12, 0, 0); pl.yaw = Math.PI / 2; pl.pitch = 0; });
  await host.waitForTimeout(400);
  await host.evaluate(() => {
    const g = (window as Any).__game.game;
    g.roundsEnabled = false;
    g.giveWeapon(1, 'blitzspule');
    for (const [x, z] of [[-16, 0], [-17.5, 1], [-17.5, -1]]) {
      const zz = g.zombies.spawn({ x, y: 0, z }, 50, 'gehen', undefined, undefined, 'normal');
      zz.frozen = true; zz.position.set(x, 0, z);
    }
  });
  await guest.waitForFunction(() => {
    const g = (window as Any).__game.game;
    return g.local.weapons[g.local.held]?.id === 'blitzspule' && g.zombies.list.length === 3;
  }, undefined, { timeout: 5000 });
  // Schuss ohne Mausbewegung auslösen (ein echter Klick würde den Blick verstellen)
  await guest.evaluate(() => { const pl = (window as Any).__game.game.local.player; pl.yaw = Math.PI / 2; pl.pitch = -0.08; });
  await guest.waitForTimeout(150);
  await guest.evaluate(() => window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })));
  await guest.waitForTimeout(150);
  await guest.evaluate(() => window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })));
  await host.waitForFunction(() => (window as Any).__game.game.zombies.list.filter((z: Any) => z.state === 'tot').length === 3, undefined, { timeout: 5000 });
  await guest.waitForFunction(() => (window as Any).__game.lastEffect === 'blitz', undefined, { timeout: 5000 });
  await guest.waitForTimeout(300);
  // Prüfung Waffen #2: der Gast zeigt den Effekt genau einmal
  expect(await guest.evaluate(() => (window as Any).__game.game.effectCount)).toBe(1);
});

test('Koop: Host sieht den Gast als dessen gewählte Figur', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, guest } = await connect(context);
  await guest.evaluate(() => (window as Any).__game.setFigure('ofelia'));
  await host.waitForFunction(() => {
    const g = (window as Any).__game;
    return !!g.scene.getObjectByName('mitspieler')?.getObjectByName('figur_ofelia');
  }, undefined, { timeout: 60_000 });
});

test('Koop: Mitspieler mit Ofelia ist animiert (Gehen/Joggen beim Laufen)', async ({ context }) => {
  test.setTimeout(120_000);
  const { host, guest } = await connect(context);
  await guest.evaluate(() => (window as Any).__game.setFigure('ofelia'));
  await host.waitForFunction(() => !!(window as Any).__game.scene.getObjectByName('mitspieler')?.userData.anim, undefined, { timeout: 60_000 });
  await guest.locator('canvas').click();
  await guest.keyboard.down('KeyW');
  // Der Host läuft im Hintergrund-Tab (Bildwiederholung gedrosselt): beim Prüfen selbst ein Bild weiterrechnen,
  // sonst sieht er den Mitspieler erst, wenn der schon an der Wand steht.
  await host.waitForFunction(() => {
    const w = window as Any;
    w.__game.game.update(1 / 60);
    const b = w.__game.scene.getObjectByName('mitspieler').userData.anim.current.base;
    return b === 'Walk_Loop' || b === 'Jog_Fwd_Loop';
  }, undefined, { timeout: 10_000, polling: 50 });
  await guest.keyboard.up('KeyW');
});

test('Koop bis 4: drei Gäste, jeder sieht alle Mitspieler mit Namen; Runde 1 hat 15 Zombies', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, guests } = await connect(context, 3);
  const idx = await Promise.all(guests.map((g) => g.evaluate(() => (window as Any).__game.game.localIndex)));
  expect(idx).toEqual([1, 2, 3]);
  expect(await host.evaluate(() => (window as Any).__game.game.rounds.remaining)).toBe(15);
  for (const g of guests) {
    await g.waitForFunction(() => (window as Any).__game.game.hud().points.filter((x: number) => x !== undefined).length === 4, undefined, { timeout: 5000 });
    const r = await g.evaluate(() => {
      const game = (window as Any).__game.game;
      const others = game.slots.filter((s: Any) => s?.connected && s.index !== game.localIndex).map((s: Any) => s.index);
      const tags = [...game.avatars.values()].map((av: Any) => av.children.some((c: Any) => c.name === 'namensschild'));
      return { others: others.length, tags, mates: game.hud().mates.length };
    });
    expect(r.others).toBe(3);
    expect(r.mates).toBe(3);
    expect(r.tags).toEqual([true, true, true]);
  }
});

test('Koop: später Beitritt schaut bis zur nächsten Runde zu', async ({ context }) => {
  test.setTimeout(60_000);
  const host = await context.newPage();
  await host.goto('./?netz=lokal&karte=siedlung');
  await host.getByRole('button', { name: 'Koop hosten' }).click();
  const code = (await host.locator('#raumcode').textContent())!.trim();
  await host.locator('#lobby-start').click();
  await host.waitForFunction(() => (window as Any).__game?.game?.role === 'host');
  await host.evaluate(() => { const g = (window as Any).__game.game; g.rounds.startAt(2); });
  const guest = await joinAs(context, code);
  await guest.waitForFunction(() => (window as Any).__game?.game?.role === 'gast');
  await host.waitForFunction(() => (window as Any).__game.game.slots[1]?.connected === true);
  const st = await host.evaluate(() => (window as Any).__game.game.slots[1].down.state);
  expect(st).toBe('tot');
});
