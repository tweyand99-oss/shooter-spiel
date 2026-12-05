import * as THREE from 'three';
import { createRenderer, createBaseScene } from './engine/renderer';
import { initPhysics } from './engine/physics';
import { InputManager } from './engine/input';
import { Player } from './engine/player';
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
const player = new Player(physics, level.data.playerStarts[0]);
player.yaw = Math.PI / 2; // Blick die Straße entlang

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
const eye = new THREE.Vector3();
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

  if (!paused) {
    player.update(dt, input);
    physics.step(dt);
  }

  player.eye(eye);
  camera.position.copy(eye);
  camera.rotation.set(player.pitch, player.yaw, 0);

  renderer.render(scene, camera);
  if (now - lastFpsUpdate > 250) {
    fpsEl.textContent = `${Math.round(renderer.fps)} FPS`;
    lastFpsUpdate = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  (window as unknown as { __game: unknown }).__game = { renderer, scene, camera, physics, input, player, level };
}
