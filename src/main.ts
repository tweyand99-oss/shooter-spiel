import { createRenderer, createBaseScene } from './engine/renderer';

const canvas = document.getElementById('spiel') as HTMLCanvasElement;
const fpsEl = document.getElementById('fps') as HTMLDivElement;

const renderer = createRenderer(canvas);
const { scene, camera } = createBaseScene();

let lastFpsUpdate = 0;
function frame(now: number) {
  renderer.render(scene, camera);
  if (now - lastFpsUpdate > 250) {
    fpsEl.textContent = `${Math.round(renderer.fps)} FPS`;
    lastFpsUpdate = now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  (window as unknown as { __game: unknown }).__game = { renderer, scene, camera };
}
