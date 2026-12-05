import * as THREE from 'three';
import { createRenderer, createBaseScene } from './engine/renderer';
import { initPhysics } from './engine/physics';
import { InputManager } from './engine/input';
import { Player } from './engine/player';

const canvas = document.getElementById('spiel') as HTMLCanvasElement;
const fpsEl = document.getElementById('fps') as HTMLDivElement;
const hintEl = document.getElementById('hinweis') as HTMLDivElement;

const renderer = createRenderer(canvas);
const { scene, camera } = createBaseScene();
camera.rotation.order = 'YXZ';

const physics = await initPhysics();
physics.addStaticBox({ x: 0, y: -0.5, z: 0 }, { x: 100, y: 0.5, z: 100 }); // Boden

// Vorläufige Orientierung bis zur Platzhalter-Siedlung (Task 5)
scene.add(new THREE.GridHelper(200, 100, 0x555555, 0x444444));
const boxMat = new THREE.MeshLambertMaterial({ color: 0x8a6a4a });
for (const [x, z, h] of [[-6, -10, 1], [5, -14, 2], [0, -24, 0.4], [9, -6, 1.5]] as const) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, h, 2), boxMat);
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  physics.addStaticBox({ x, y: h / 2, z }, { x: 1, y: h / 2, z: 1 });
}

const input = new InputManager({ target: window, doc: document });
const player = new Player(physics, { x: 0, y: 0, z: 8 });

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
  (window as unknown as { __game: unknown }).__game = { renderer, scene, camera, physics, input, player };
}
