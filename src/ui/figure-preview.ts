import * as THREE from 'three';
import { loadFigure } from '../engine/figures';

/** Kleine, drehende 3D-Vorschau der gewählten Figur (eigener Renderer, nur im Menü). */
export class FigurePreview {
  readonly el: HTMLDivElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 320 / 420, 0.05, 50);
  private current: THREE.Object3D | null = null;
  private raf = 0;
  private wanted = '';
  private mixer: THREE.AnimationMixer | null = null;
  private readonly clock = new THREE.Clock();

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'figur-vorschau';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.setSize(320, 420);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.el.appendChild(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3030, 2.2));
    const key = new THREE.DirectionalLight(0xffe2c4, 1.6);
    key.position.set(1.5, 3, 2.5);
    this.scene.add(key);
    this.camera.position.set(0, 1.0, 4.2);
    this.camera.lookAt(0, 0.88, 0);
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.current) this.current.rotation.y += 0.01;
      this.mixer?.update(Math.min(this.clock.getDelta(), 0.1));
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  async show(id: string) {
    this.wanted = id;
    delete this.el.dataset.geladen;
    const fig = await loadFigure(id);
    if (this.wanted !== id) return; // inzwischen eine andere gewählt
    if (this.current) this.scene.remove(this.current);
    this.current = fig ?? standardFigure();
    const idle = (fig?.userData.clips as THREE.AnimationClip[] | undefined)?.find((c) => c.name === 'Idle_Loop');
    this.mixer = idle ? new THREE.AnimationMixer(this.current) : null;
    this.mixer?.clipAction(idle!).play();
    this.current.rotation.y = Math.PI; // mit der Vorderseite zur Kamera beginnen
    this.scene.add(this.current);
    this.el.dataset.geladen = id;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    this.el.remove();
  }
}

/** Die bisherige Platzhalter-Figur (blaue Kapsel). */
export function standardFigure(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 1.0, 4, 10), new THREE.MeshLambertMaterial({ color: 0x3b6fb6 }));
  body.position.y = 0.85;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshLambertMaterial({ color: 0xd8b48c }));
  head.position.y = 1.62;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.1), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  visor.position.set(0, 1.64, -0.13);
  g.add(body, head, visor);
  g.name = 'figur_standard';
  return g;
}
