import * as THREE from 'three';

export interface GameRenderer {
  readonly three: THREE.WebGLRenderer;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  setPixelRatio(r: number): void;
  setShadows(on: boolean, mapSize?: number): void;
  /** Zuletzt gewählte Schattenauflösung (für Lichter). */
  readonly shadowMapSize: number;
  /** Gleitender Mittelwert der Bilder pro Sekunde über ca. 1 s. */
  readonly fps: number;
}

/** Erzeugt den WebGL-Renderer und hält die Canvas-Größe aktuell. */
export function createRenderer(canvas: HTMLCanvasElement): GameRenderer {
  const three = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  three.outputColorSpace = THREE.SRGBColorSpace;
  three.shadowMap.type = THREE.PCFShadowMap;

  let basePixelRatio = 1;
  const resize = () => {
    three.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * basePixelRatio);
    three.setSize(window.innerWidth, window.innerHeight, false);
  };
  resize();
  window.addEventListener('resize', resize);

  // FPS: Zeitstempel der Bilder der letzten Sekunde.
  const frameTimes: number[] = [];
  let fps = 0;
  let shadowMapSize = 1024;

  return {
    three,
    get fps() { return fps; },
    get shadowMapSize() { return shadowMapSize; },
    render(scene, camera) {
      const cam = camera as THREE.PerspectiveCamera;
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      if (cam.isPerspectiveCamera && cam.aspect !== aspect) {
        cam.aspect = aspect;
        cam.updateProjectionMatrix();
      }
      three.render(scene, camera);

      const now = performance.now();
      frameTimes.push(now);
      while (frameTimes.length > 0 && now - frameTimes[0] > 1000) frameTimes.shift();
      const span = frameTimes.length > 1 ? (now - frameTimes[0]) / 1000 : 0;
      fps = span > 0 ? (frameTimes.length - 1) / span : 0;
    },
    setPixelRatio(r) {
      basePixelRatio = r;
      resize();
    },
    setShadows(on, mapSize = 1024) {
      three.shadowMap.enabled = on;
      shadowMapSize = mapSize;
      three.shadowMap.needsUpdate = true;
    },
  };
}

/** Grundszene: Boden, Himmel-Farbverlauf, schwacher Nebel, Licht. */
export function createBaseScene(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; sun: THREE.DirectionalLight; ground: THREE.Mesh } {
  const scene = new THREE.Scene();
  const horizon = new THREE.Color(0x6b4a5c); // Abenddämmerung
  scene.fog = new THREE.FogExp2(horizon, 0.015);

  // Himmel: große Kugel mit Farbverlauf (Shader, kein Bild nötig).
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x14182e) },
        bottom: { value: horizon },
      },
      vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vPos; void main(){ float h = clamp(normalize(vPos).y * 1.4 + 0.1, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, h), 1.0); }',
    }),
  );
  sky.name = 'himmel';
  scene.add(sky);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshLambertMaterial({ color: 0x3a3d33 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'boden';
  scene.add(ground);

  scene.add(new THREE.HemisphereLight(0x9a8fb8, 0x3a3024, 1.5));
  const sun = new THREE.DirectionalLight(0xffb07a, 1.4);
  sun.position.set(-30, 25, 10);
  sun.castShadow = true;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500);
  camera.position.set(0, 1.6, 8);
  camera.lookAt(0, 1.2, 0);
  return { scene, camera, sun, ground };
}
