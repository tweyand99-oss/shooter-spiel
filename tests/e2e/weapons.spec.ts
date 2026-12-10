import { test, expect } from '@playwright/test';
import { startSolo, STEP_FN, type Any } from './helpers';

test.beforeEach(async ({ page }) => {
  await startSolo(page);
  await page.evaluate(STEP_FN);
  await page.evaluate(() => {
    const w = window as Any;
    /** Waffe geben, Blick nach −X (Augenhöhe), einen Schuss abgeben. */
    w.__fire = (id: string, yaw = Math.PI / 2, pitch = 0) => {
      const g = w.__game.game;
      const s = g.local;
      g.giveWeapon(s.index, id);
      s.player.yaw = yaw; s.player.pitch = pitch;
      g.shoot(s, s.weapons[s.held]);
    };
    /** eingefrorener Zombie an fester Stelle */
    w.__z = (x: number, z: number, hp = 1e6, kind = 'normal') => {
      const zz = w.__game.game.zombies.spawn({ x, y: 0, z }, hp, 'gehen', undefined, undefined, kind);
      zz.frozen = true;
      zz.position.set(x, 0, z);
      return zz;
    };
  });
});

test('Langer Atem durchschlägt 3 Zombies in einer Reihe, die Pistole nur einen', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    const row = [3, 4.5, 6].map((d) => w.__z(p.x - d, p.z));
    w.__step(1);
    w.__fire('langer_atem');
    const sniper = row.map((z: Any) => z.hp < z.maxHp);
    return { sniper };
  });
  expect(r.sniper).toEqual([true, true, true]);
});

test('Pistole ohne Durchschlag trifft nur den vordersten', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const p = w.__game.game.local.player.position;
    const row = [3, 4.5, 6].map((d) => w.__z(p.x - d, p.z));
    w.__step(1);
    w.__fire('pistole');
    return row.map((z: Any) => z.hp < z.maxHp);
  });
  expect(r).toEqual([true, false, false]);
});

test('Kanonenrohr: Gruppe im Radius tot, 6 m weiter heil, kein Eigenschaden (RF1)', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    const group = [[-8, 0], [-8, 1], [-8, -1]].map(([dx, dz]) => w.__z(p.x + dx, p.z + dz, 100));
    const far = w.__z(p.x - 8, p.z + 6, 100);
    w.__step(1);
    const hp0 = g.local.player.health;
    w.__fire('kanonenrohr');
    const res = { group: group.map((z: Any) => z.state), far: far.hp, lostFar: hp0 - g.local.player.health };
    // Explosion direkt vor den Füßen
    const near = w.__z(p.x - 1.2, p.z, 100);
    w.__step(1);
    const hp1 = g.local.player.health;
    g.local.weapons[g.local.held].refill();
    w.__fire('kanonenrohr');
    return { ...res, near: near.state, lostNear: hp1 - g.local.player.health };
  });
  expect(r.group).toEqual(['tot', 'tot', 'tot']);
  expect(r.far).toBe(100);
  expect(r.near).toBe('tot');
  expect(r.lostFar).toBe(0);
  expect(r.lostNear).toBe(0);
});

test('Blitzspule springt auf 5 weitere, nie doppelt, nicht durch die Mauer (RF2)', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    g.local.player.teleport(-12, 0, 0);
    const p = g.local.player.position;
    const first = w.__z(p.x - 3, p.z);
    const others = [[-5, 2], [-5, -2], [-7, 0], [-6, 3], [-6, -3], [-7.5, 2]].map(([dx, dz]) => w.__z(p.x + dx, p.z + dz));
    const behindWall = w.__z(-21.5, 0); // jenseits der Westmauer (x = −20)
    w.__step(1);
    let hits = 0;
    g.onEvent((e: Any) => { if (e.kind === 'treffer') hits++; });
    w.__fire('blitzspule');
    return { first: first.hp < first.maxHp, others: others.filter((z: Any) => z.hp < z.maxHp).length, wall: behindWall.hp < behindWall.maxHp, hits };
  });
  expect(r.first).toBe(true);
  expect(r.others).toBe(5);
  expect(r.hits).toBe(1); // ein Treffer-Ereignis pro Schuss
  expect(r.wall).toBe(false);
});

test('Frost-Strahler: Tempo 35 % für 3 s', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    const z = w.__z(p.x - 5, p.z);
    w.__step(1);
    w.__fire('frostrahler');
    const during = z.speedFactor;
    w.__step(60 * 3.2);
    return { during, after: z.speedFactor };
  });
  expect(r.during).toBeCloseTo(0.35);
  expect(r.after).toBe(1);
});

test('Lava-Werfer: Brand tötet, Kill zählt genau einmal, danach kein Schaden (RF4)', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    const z = w.__z(p.x - 4, p.z, 150);
    w.__step(1);
    let kills = 0, treffer = 0;
    g.onEvent((e: Any) => { if (e.kind === 'kill') kills++; if (e.kind === 'treffer') treffer++; });
    w.__fire('lavawerfer');
    const afterShot = z.hp;
    w.__step(60 * 2);
    const t = treffer;
    w.__step(60 * 2);
    return { afterShot, state: z.state, kills, extraTreffer: treffer - t };
  });
  expect(r.afterShot).toBeGreaterThan(0);
  expect(r.state).toBe('tot');
  expect(r.kills).toBe(1);
  expect(r.extraTreffer).toBe(0);
});

test('Schwerkraft-Kanone: Wirbel tötet 4 Zombies in 3 s, Boss überlebt', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    const center = w.__z(p.x - 8, p.z, 500);
    const ring = [[0, 2], [0, -2], [1.5, 1]].map(([dx, dz]) => w.__z(p.x - 8 + dx, p.z + dz, 500));
    for (const z of [center, ...ring]) z.frozen = false;
    const boss = g.spawnBoss({ x: p.x - 10, y: 0, z: p.z + 2.5 });
    boss.frozen = true;
    w.__step(1);
    w.__fire('schwerkraft');
    w.__step(60 * 3.2);
    return { dead: [center, ...ring].filter((z: Any) => z.state === 'tot').length, boss: boss.state, frac: boss.hp / boss.maxHp };
  });
  expect(r.dead).toBe(4);
  expect(r.boss).not.toBe('tot');
  expect(r.frac).toBeGreaterThan(0.85);
});

test('RF2: Blitz springt nicht durch die Mauer, auch wenn nur dort ein Ziel steht', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    g.local.player.teleport(-12, 0, 0);
    const first = w.__z(-18.5, 0);
    const behind = w.__z(-21.5, 0); // jenseits der Westmauer (x = −20), 3 m vom ersten Ziel
    w.__step(1);
    w.__fire('blitzspule');
    return { first: first.hp < first.maxHp, behind: behind.hp < behind.maxHp };
  });
  expect(r.first).toBe(true);
  expect(r.behind).toBe(false);
});

test('Ego-Ansicht: alle 27 Waffen bauen ein Modell ohne Fehler', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const ids: string[] = g.allWeaponIds;
    const ok: string[] = [];
    for (const id of ids) {
      g.giveWeapon(g.localIndex, id);
      const m = w.__game.camera.getObjectByName(`waffe_${id}`);
      if (m && m.children.length >= 3) ok.push(id);
    }
    return { n: ids.length, ok: ok.length };
  });
  expect(r.n).toBe(27);
  expect(r.ok).toBe(27);
  expect(errors).toEqual([]);
});

test('Effekte: Blitz und Wirbel erscheinen und verschwinden wieder', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    w.__z(p.x - 4, p.z);
    w.__step(1);
    w.__fire('blitzspule');
    w.__step(1);
    const blitz = !!w.__game.scene.getObjectByName('effekt_blitz');
    w.__fire('schwerkraft');
    w.__step(1);
    const wirbel = !!w.__game.scene.getObjectByName('effekt_wirbel');
    w.__step(60 * 4);
    return { blitz, wirbel, after: !!w.__game.scene.getObjectByName('effekt_blitz') || !!w.__game.scene.getObjectByName('effekt_wirbel') };
  });
  expect(r.blitz).toBe(true);
  expect(r.wirbel).toBe(true);
  expect(r.after).toBe(false);
});

test('Prüfung Waffen #1: vom Wirbel gezogene Zombies laufen danach weiter', async ({ page }) => {
  const moved = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    g.local.player.teleport(6, 0, 0);
    // Zombie auf dem Weg zum Fenster (Zustand „zumFenster“ – sucht sein Ziel nicht von selbst neu)
    const b = g.barricadeSpots[0];
    const z = g.zombies.spawn({ x: b.outside.x + (b.outside.x - b.inside.x) * 4, y: 0, z: b.outside.z + (b.outside.z - b.inside.z) * 4 }, 1e6, 'gehen', b);
    w.__step(30);
    if (z.state !== 'zumFenster') throw new Error('Zustand ' + z.state);
    // Wirbel 2,5 m neben dem Zombie, läuft gleich aus (Zombie bleibt im Zugring)
    g.vortices.push({ x: z.position.x + 2.5, z: z.position.z, left: 0.3, owner: 0, bossHit: new Set() });
    w.__step(30);
    const a = { x: z.position.x, z: z.position.z };
    w.__step(120);
    return { state: z.state, d: Math.hypot(z.position.x - a.x, z.position.z - a.z) };
  });
  expect(moved.state).not.toBe('tot');
  expect(moved.d).toBeGreaterThan(0.5);
});

test('Prüfung Waffen #3: Strahler meldet einen Treffer pro Schuss, nicht pro Zombie', async ({ page }) => {
  const n = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player.position;
    for (const [dx, dz] of [[4, -0.3], [4, 0.3], [5, 0], [6, 0.2]]) w.__z(p.x - dx, p.z + dz);
    w.__step(1);
    let treffer = 0;
    g.onEvent((e: Any) => { if (e.kind === 'treffer') treffer++; });
    w.__fire('lavawerfer');
    return treffer;
  });
  expect(n).toBe(1);
});

test('Prüfung Waffen (minor): Explosion wirkt nicht durch die Mauer', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    g.local.player.teleport(-14, 0, 0);
    const behind = w.__z(-21.5, 0, 100);
    w.__step(1);
    w.__fire('kanonenrohr', Math.PI / 2, -0.05); // trifft die Westmauer bei x = −20
    return behind.hp;
  });
  expect(r).toBe(100);
});

/** Zombie seitlich drehen, Arm senkrecht hoch: von der Seite liegt der Arm vor dem Kopf. */
async function zielKopf(page: import('@playwright/test').Page, opts: { armHoch: boolean; zielY: 'kopf' | 'brust' | 'bauch' }) {
  return page.evaluate((o) => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player;
    const z = w.__z(p.position.x - 3, p.position.z, 1e6);
    w.__step(1);
    z.mesh.rotation.y = Math.PI; // lokale −X-Seite zeigt zum Spieler
    if (o.armHoch) z.visual.limbs.arm_l.rotation.set(-Math.PI, 0, 0);
    g.sceneRef.updateMatrixWorld();
    const ziel = o.zielY === 'kopf' ? z.headPos() : { x: z.position.x, y: z.position.y + (o.zielY === 'brust' ? 1.35 : 0.95), z: z.position.z };
    const eye = p.eye({ x: 0, y: 0, z: 0 });
    const dx = ziel.x - eye.x, dz = ziel.z - eye.z;
    const hp0 = z.hp;
    w.__fire('pistole', Math.atan2(-dx, -dz), Math.atan2(ziel.y - eye.y, Math.hypot(dx, dz)));
    const lost = hp0 - z.hp;
    g.zombies.hit(z, 'koerper', 1e12, -1); // weg für den nächsten Aufruf
    w.__step(1);
    return lost;
  }, opts);
}

test('F1: Arm vor dem Gesicht – Schuss auf den Kopf zählt als Kopftreffer (80 × 2,5)', async ({ page }) => {
  expect(await zielKopf(page, { armHoch: true, zielY: 'kopf' })).toBe(200);
});

test('Rumpf geteilt: Brust ×1,2, Bauch ×1,0', async ({ page }) => {
  expect(await zielKopf(page, { armHoch: false, zielY: 'brust' })).toBe(96);
  expect(await zielKopf(page, { armHoch: false, zielY: 'bauch' })).toBe(80);
});

test('Standardpistole tötet in Runde 1 mit einem Kopfschuss, Reserve unendlich', async ({ page }) => {
  const r = await page.evaluate(() => {
    const w = window as Any;
    const g = w.__game.game;
    const p = g.local.player;
    const z = w.__z(p.position.x - 4, p.position.z, 150);
    w.__step(1);
    g.sceneRef.updateMatrixWorld();
    const h = z.headPos();
    const eye = p.eye({ x: 0, y: 0, z: 0 });
    const dx = h.x - eye.x, dz = h.z - eye.z;
    w.__fire('pistole', Math.atan2(-dx, -dz), Math.atan2(h.y - eye.y, Math.hypot(dx, dz)));
    return { state: z.state, reserve: g.local.weapons[g.local.held].reserve };
  });
  expect(r.state).toBe('tot');
  expect(r.reserve).toBe(Infinity);
});
