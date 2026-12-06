// node rig-pruefen.mjs <glb relativ zum Repo> <Panels> <aus.png>  – braucht laufenden `npx vite` auf Port 5173
import { chromium } from '@playwright/test';
const [glb, panels, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.error('Seitenfehler:', e.message));
await p.goto(`http://localhost:5173/shooter-spiel/assets-quelle/figuren/rig-pruefen.html?f=/shooter-spiel/${glb}&p=${encodeURIComponent(panels)}`);
await p.waitForFunction(() => document.title.startsWith('fertig'), undefined, { timeout: 120000 });
console.log(await p.title());
await p.locator('#c').screenshot({ path: out });
await b.close();
