import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from '../logic/vec3';

export const GRAVITY = 20; // m/s² – etwas straffer als 9,81 für ein knackiges Sprunggefühl

export interface PhysicsWorld {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  /** Einen Physik-Schritt mit der Frame-Zeit (begrenzt auf 1/30 s) rechnen. */
  step(dtSec: number): void;
  /** Statischer Quader (Boden, Wände, Kisten). rotY in Bogenmaß. */
  addStaticBox(center: Vec3, halfExtents: Vec3, rotY?: number): RAPIER.Collider;
}

export async function initPhysics(): Promise<PhysicsWorld> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });

  return {
    rapier: RAPIER,
    world,
    step(dtSec) {
      world.timestep = Math.min(Math.max(dtSec, 1 / 240), 1 / 30);
      world.step();
    },
    addStaticBox(center, half, rotY = 0) {
      const desc = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z);
      if (rotY) desc.setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
      return world.createCollider(desc);
    },
  };
}
