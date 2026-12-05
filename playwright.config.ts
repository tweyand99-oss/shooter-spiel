import { defineConfig } from '@playwright/test';

// Rauchtests laufen gegen den gebauten Stand (vite preview).
// BASE_URL erlaubt später den Test gegen die GitHub-Pages-URL (Task 14).
const baseURL = process.env.BASE_URL ?? 'http://localhost:4173/shooter-spiel/';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  use: {
    baseURL,
    // Im Container ist nur das System-Chrome verfügbar.
    launchOptions: {
      executablePath: process.env.CHROME_PATH ?? undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npx vite build --mode e2e && npx vite preview --port 4173 --strictPort',
        url: 'http://localhost:4173/shooter-spiel/',
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
