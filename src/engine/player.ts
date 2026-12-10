import type { Vest } from '../logic/vest';
import { DOWN } from '../logic/down';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { PlayerInput } from '../logic/input-map';
import { GRAVITY, type PhysicsWorld } from './physics';
import type { Vec3 } from '../logic/vec3';
import { Stamina } from '../logic/stamina';
import { RecoilState } from '../logic/recoil';

/** Bewegungswerte [C] laut Bauplan, beim Spieltest justierbar. */
export const MOVE = {
  walk: 5.0, // BO6 MP (C9) [T 10.12.: CoD-Vorlage BO6]
  sprint: 6.6,
  crouch: 2.8, // BO6 MP geduckt (C9-Ausstattung, Annäherung)
  jumpHeight: 1.1,
  slideSec: 0.8,
  slideStartSpeed: 9,
  groundAccel: 45, // m/s² – wie schnell die Zielgeschwindigkeit erreicht wird
  airAccel: 8,
  eyeStand: 1.6,
  eyeCrouch: 1.0,
  radius: 0.35,
  heightStand: 1.7,
  heightCrouch: 1.0,
  maxHealth: 100,
  regenDelaySec: 4,
  regenPerSec: 25,
} as const;

/** Augenhöhe am Boden liegend. */
const EYE_DOWN = 0.45;
const PITCH_LIMIT = (89 * Math.PI) / 180;

export class Player {
  /** Fußpunkt der Figur (Weltkoordinaten). */
  readonly position: Vec3;
  yaw = 0; // 0 = Blick nach −Z
  pitch = 0;
  health: number = MOVE.maxHealth;
  /** Getragene Weste (Paket 2B), `null` = keine. */
  vest: Vest | null = null;
  /**
   * Am Boden (Paket 3): Leben 0, kriecht mit 30 % Tempo, kein Springen/Ducken/Sprinten, bekommt keinen Schaden.
   * `dead` ist erst nach dem Ausbluten wahr.
   */
  downed = false;
  /** Darf zu Boden gehen (sonst stirbt die Figur sofort). Setzt das Spiel. */
  canGoDown = true;
  /** Höchstes Leben (Perk Stahlhaut 250, Paket 4). */
  maxHealth: number = MOVE.maxHealth;
  /** Tempo-Faktor aus Perks (Ausdauer). */
  speedMul = 1;
  /** Sprint-Ausdauer [T 09.12.]; `staminaFactor` 2 mit Perk Ausdauer. */
  readonly stamina = new Stamina();
  staminaFactor = 1;
  /** Rückstoß, der sich von selbst zurückstellt. */
  readonly recoil = new RecoilState();
  /** Tempo der gehaltenen Waffe (BO6-Klasse), gesetzt vom Spiel. */
  walkMul = 1;
  sprintMul = 1;
  /** Sekunden seit dem letzten Sprint-Bild (für Sprint-zu-Schuss). */
  sinceSprint = 99;
  crouched = false;
  sliding = false;
  grounded = false;
  /** Aktuelle Augenhöhe über dem Fußpunkt (weich animiert). */
  eyeHeight: number = MOVE.eyeStand;

  private vel = { x: 0, y: 0, z: 0 };
  private slideLeft = 0;
  private slideDir = { x: 0, z: 0 };
  private clock = 0;
  private lastDamageAt = -Infinity;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly kcc: RAPIER.KinematicCharacterController;

  constructor(physics: PhysicsWorld, start: Vec3) {
    const R = physics.rapier;
    this.position = { x: start.x, y: start.y, z: start.z };
    const half = this.halfHeight(false);
    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + half + MOVE.radius, start.z),
    );
    this.collider = physics.world.createCollider(R.ColliderDesc.capsule(half, MOVE.radius), this.body);
    this.kcc = physics.world.createCharacterController(0.02);
    this.kcc.setUp({ x: 0, y: 1, z: 0 });
    this.kcc.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
    this.kcc.enableAutostep(0.4, 0.2, true);
    this.kcc.enableSnapToGround(0.3);
  }

  get dead(): boolean { return this.health <= 0 && !this.downed; }

  /** Wieder aufstehen (Wiederbeleben, Selbst-Aufstehen, neue Runde). */
  revive(hp: number = this.maxHealth): void {
    this.downed = false;
    this.health = hp;
    this.lastDamageAt = this.clock;
  }

  /** Ausgeblutet: liegt nicht mehr, ist tot (Zuschauer bis zur nächsten Runde). */
  bleedOut(): void {
    this.downed = false;
    this.health = 0;
  }

  /** Rückstoß eines Schusses anwenden (nur beim Spieler, der die Kamera führt). */
  kick(up: number, side: number): void {
    this.pitch = Math.min(PITCH_LIMIT, this.pitch + up);
    this.yaw -= side;
    this.recoil.add(up);
  }

  update(dt: number, input: PlayerInput): void {
    this.clock += dt;
    if (this.dead) return;

    // Blick
    const [lx, ly] = input.look();
    this.yaw -= lx;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + ly - this.recoil.tick(dt)));

    // Wunschrichtung in Weltkoordinaten
    const [mx, my] = input.move();
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); // vorwärts
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); // rechts
    let wx = rx * mx + fx * my;
    let wz = rz * mx + fz * my;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }

    const sprinting = !this.downed && input.isDown('sprinten') && my > 0.5 && !this.crouched && this.grounded && this.stamina.canSprint;
    this.stamina.tick(dt, sprinting && !this.sliding, this.staminaFactor);
    this.sinceSprint = sprinting ? 0 : this.sinceSprint + dt;

    // Ducken / Rutschen (Ducken schaltet um, aus dem Sprint heraus wird gerutscht)
    if (input.pressed('ducken') && !this.downed) {
      if (sprinting && !this.sliding) {
        this.sliding = true;
        this.slideLeft = MOVE.slideSec;
        const hv = Math.hypot(this.vel.x, this.vel.z) || 1;
        this.slideDir = { x: this.vel.x / hv, z: this.vel.z / hv };
        this.setCrouched(true);
      } else if (!this.sliding) {
        this.setCrouched(!this.crouched);
      }
    }

    // Springen (aus der Hocke: erst aufstehen). F4: gehaltene Taste springt nach jeder Landung sofort wieder.
    let jumpedNow = false;
    if (!this.downed && this.grounded && (input.pressed('springen') || (input.isDown('springen') && !this.crouched))) {
      if (this.crouched && !this.sliding) {
        this.setCrouched(false);
      } else {
        this.sliding = false;
        this.setCrouched(false);
        this.vel.y = Math.sqrt(2 * GRAVITY * MOVE.jumpHeight);
        jumpedNow = true;
      }
    }

    // Horizontale Geschwindigkeit
    if (this.sliding) {
      this.slideLeft -= dt;
      const t = Math.max(0, this.slideLeft / MOVE.slideSec);
      const speed = MOVE.crouch + (MOVE.slideStartSpeed - MOVE.crouch) * t;
      this.vel.x = this.slideDir.x * speed;
      this.vel.z = this.slideDir.z * speed;
      if (this.slideLeft <= 0) this.sliding = false; // bleibt danach geduckt
    } else {
      let speed: number = this.downed ? MOVE.walk * DOWN.crawlFactor : (this.crouched ? MOVE.crouch : sprinting ? MOVE.sprint * this.sprintMul : MOVE.walk * this.walkMul) * (this.vest?.speed ?? 1) * this.speedMul;
      // In der Luft (und im Absprung-Bild) bleibt der Schwung erhalten, aber nie über Sprinttempo.
      const air = !this.grounded || jumpedNow;
      if (air && wl > 0.1) speed = Math.max(speed, Math.min(Math.hypot(this.vel.x, this.vel.z), MOVE.sprint * this.speedMul));
      const tx = wx * speed, tz = wz * speed;
      const accel = (air ? MOVE.airAccel : MOVE.groundAccel) * dt;
      const dx = tx - this.vel.x, dz = tz - this.vel.z;
      const d = Math.hypot(dx, dz);
      if (d <= accel) { this.vel.x = tx; this.vel.z = tz; }
      else { this.vel.x += (dx / d) * accel; this.vel.z += (dz / d) * accel; }
    }

    // Schwerkraft (Mittelwert aus alter und neuer Geschwindigkeit → Sprunghöhe unabhängig von der Bildrate)
    const vyOld = this.vel.y;
    if (this.grounded && this.vel.y <= 0) this.vel.y = 0; // am Boden hält „Snap to Ground“ die Figur unten
    else this.vel.y -= GRAVITY * dt;
    const vyAvg = this.grounded && vyOld <= 0 ? 0 : (vyOld + this.vel.y) / 2;

    // Bewegung über den Character-Controller (Kollision, Stufen, Rampen)
    const desired = { x: this.vel.x * dt, y: vyAvg * dt, z: this.vel.z * dt };
    this.kcc.computeColliderMovement(this.collider, desired);
    const m = this.kcc.computedMovement();
    this.grounded = this.kcc.computedGrounded();
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;
    // Kopf gestoßen: nach oben kam weniger als die Hälfte an (kleine Kürzungen durch den Controller ignorieren)
    if (this.vel.y > 0 && desired.y > 0 && m.y < desired.y * 0.5) this.vel.y = 0;

    const c = this.body.translation();
    const next = { x: c.x + m.x, y: c.y + m.y, z: c.z + m.z };
    this.body.setNextKinematicTranslation(next);
    const half = this.halfHeight(this.crouched);
    this.position.x = next.x;
    this.position.y = next.y - half - MOVE.radius;
    this.position.z = next.z;

    // Augenhöhe weich nachführen
    const targetEye = this.downed ? EYE_DOWN : this.crouched ? MOVE.eyeCrouch : MOVE.eyeStand;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 12);

    if (!this.downed) this.regen(dt);
  }

  /**
   * Koop: Figur wird nicht selbst simuliert, sondern auf die vom Netz
   * gemeldete Lage gesetzt (Kollision für Zombies/Lava bleibt aktuell).
   */
  syncRemote(dt: number, x: number, y: number, z: number, yaw: number, pitch: number, crouched: boolean): void {
    this.clock += dt;
    if (crouched !== this.crouched) this.setCrouched(crouched);
    const half = this.halfHeight(this.crouched);
    this.body.setNextKinematicTranslation({ x, y: y + half + MOVE.radius, z });
    this.position.x = x; this.position.y = y; this.position.z = z;
    this.yaw = yaw;
    this.pitch = pitch;
    const targetEye = this.downed ? EYE_DOWN : this.crouched ? MOVE.eyeCrouch : MOVE.eyeStand;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 12);
    if (!this.dead && !this.downed) this.regen(dt);
  }

  private regen(dt: number) {
    if (this.health < this.maxHealth && this.clock - this.lastDamageAt >= MOVE.regenDelaySec) {
      this.health = Math.min(this.maxHealth, this.health + MOVE.regenPerSec * dt * (this.maxHealth / MOVE.maxHealth));
    }
  }

  /** Fußpunkt direkt setzen (Start, Wiederbeleben, Tests). */
  teleport(x: number, y: number, z: number): void {
    const half = this.halfHeight(this.crouched);
    this.body.setTranslation({ x, y: y + half + MOVE.radius, z }, true);
    this.position.x = x; this.position.y = y; this.position.z = z;
    this.vel.x = this.vel.y = this.vel.z = 0;
  }

  /** Schiebt die Figur weg (z. B. Zombie-Tritt). */
  push(dx: number, dz: number, speed: number): void {
    const l = Math.hypot(dx, dz) || 1;
    this.vel.x += (dx / l) * speed;
    this.vel.z += (dz / l) * speed;
  }

  /**
   * Schaden nehmen. Eine getragene Weste fängt anteilig ab (Paket 2B), außer `ignoreVest` (Lava).
   */
  takeDamage(n: number, ignoreVest = false): void {
    if (this.dead || this.downed || n <= 0) return;
    if (this.vest && !ignoreVest) n = this.vest.absorb(n);
    this.health = Math.max(0, this.health - n);
    this.lastDamageAt = this.clock;
    if (this.health <= 0 && this.canGoDown) this.downed = true;
  }

  /** Augenposition für die Kamera. */
  eye(out: Vec3): Vec3 {
    out.x = this.position.x;
    out.y = this.position.y + this.eyeHeight;
    out.z = this.position.z;
    return out;
  }

  private halfHeight(crouched: boolean): number {
    return (crouched ? MOVE.heightCrouch : MOVE.heightStand) / 2 - MOVE.radius;
  }

  private setCrouched(on: boolean) {
    if (on === this.crouched) return;
    // Kapsel tauschen und so verschieben, dass die Füße stehen bleiben.
    const oldHalf = this.halfHeight(this.crouched);
    const newHalf = this.halfHeight(on);
    this.crouched = on;
    this.collider.setHalfHeight(newHalf);
    const c = this.body.translation();
    this.body.setTranslation({ x: c.x, y: c.y - oldHalf + newHalf, z: c.z }, true);
  }
}
