import type { Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;

/** Solo-Spiel starten, Runden aus, Spieler an (-2, 0, 0). */
export async function startSolo(page: Page) {
  await page.goto('./?start=solo&karte=siedlung');
  await page.waitForFunction(() => !!(window as Any).__game?.game);
  await page.evaluate(() => {
    const g = (window as Any).__game.game;
    g.roundsEnabled = false;
    g.local.player.teleport(-2, 0, 0);
  });
  await page.waitForTimeout(200);
}

/**
 * Im Browser: das Spiel n-mal synchron mit festem dt weiterrechnen.
 * Die echte Bildschleife kann dazwischen nicht laufen – das macht Zeitmessungen genau.
 */
export const STEP_FN = `window.__step = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) window.__game.game.update(dt); };`;
