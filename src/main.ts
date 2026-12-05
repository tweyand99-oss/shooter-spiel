import { createRenderer, createBaseScene } from './engine/renderer';
import { initPhysics } from './engine/physics';
import { InputManager } from './engine/input';
import { Game } from './engine/game';
import { buildLevel } from './engine/map-loader';
import { buildGrayboxMap } from './engine/graybox-map';

const canvas = document.getElementById('spiel') as HTMLCanvasElement;
const fpsEl = document.getElementById('fps') as HTMLDivElement;
const hintEl = document.getElementById('hinweis') as HTMLDivElement;

const renderer = createRenderer(canvas);
const { scene, camera } = createBaseScene();
camera.rotation.order = 'YXZ';

const physics = await initPhysics();
const level = await buildLevel(buildGrayboxMap(), physics);
scene.add(level.scene);

const input = new InputManager({ target: window, doc: document });
const game = new Game(scene, camera, level, physics, input, { players: 1 });
const player = game.local.player;
scene.add(camera); // Waffe hängt an der Kamera

// --- Pause (Einzelspieler) -------------------------------------------------
let paused = true;
function pause(text: string) {
  paused = true;
  hintEl.textContent = text;
  hintEl.hidden = false;
}
function resume() {
  paused = false;
  hintEl.hidden = true;
  input.releaseAll();
}
pause('Klicken zum Spielen  ·  Controller: Start drücken');

canvas.addEventListener('click', () => {
  canvas.requestPointerLock?.()?.catch?.(() => {}); // klappt nicht überall – Spiel läuft trotzdem
  if (paused) resume();
});
input.onFocusLost(() => pause('Pausiert – klicken zum Weiterspielen  ·  Controller: Start'));
input.onControllerLost(() => {
  if (input.device === 'controller' && !paused) pause('Controller getrennt – wieder anschließen und Start drücken, oder klicken');
});

// --- Spielschleife ---------------------------------------------------------
let last = performance.now();
let lastFpsUpdate = 0;

function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  input.update(dt);
  if (input.pressed('pause')) {
    if (paused) resume();
    else pause('Pausiert – klicken zum Weiterspielen  ·  Controller: Start');
  }

  if (!paused) game.update(dt);
  else game.updateView(0);
  if (game.gameOver && !paused) pause(`Spiel vorbei – Runde ${game.rounds.round}. Neu laden zum Neustart.`);

  renderer.render(scene, camera);
  if (now - lastFpsUpdate > 250) {
    fpsEl.textContent = `${Math.round(renderer.fps)} FPS`;
    lastFpsUpdate = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  (window as unknown as { __game: unknown }).__game = { renderer, scene, camera, physics, input, player, level, game };
}
