import {
  Color,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { VEHICLES, forwardOf, isBoat } from './vehicle';
import type { Vehicle } from './vehicle';

/**
 * What boats leave behind: round white plates that spread from the stern in a V, and more thrown up
 * by the bow at speed. One mesh, a pool of instances that are used over again, and nothing at all to
 * do while no boat moves.
 */

const POOL = 260;
/** Below this many studs a second a boat leaves the water as it was. */
const SLOW = 2.5;
/** Boats further off than this many studs from the camera leave no wake. */
const SEEN = 150;
/** Studs between one bit of foam and the next. */
const SPACING = 1.1;
const GRAVITY = 16;
/** Foam rides on top of the water's studs, which would come up through it otherwise. */
const ON_STUDS = 0.24;

/** A bit of foam lies on the water; spray falls back to it, and is gone. */
interface Drop {
  left: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  spray: boolean;
}

export class Wake {
  readonly mesh: InstancedMesh;
  private readonly drops: Drop[] = Array.from({ length: POOL }, () => ({
    left: 0,
    life: 1,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0,
    spray: false,
  }));
  private readonly travelled = new Map<string, number>();
  private next = 0;
  private alive = 0;
  private seed = 1;
  private readonly matrix = new Matrix4();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly flat = new Quaternion();

  constructor() {
    const material = new MeshStandardMaterial({ roughness: 0.5 });
    this.mesh = new InstancedMesh(new CylinderGeometry(0.5, 0.5, 1, 10), material, POOL);
    const color = new Color();
    for (let i = 0; i < POOL; i++) this.mesh.setColorAt(i, color.set(i % 4 ? 0xf4f8fb : 0xbfe0ee));
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.count = 0;
  }

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private drop(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    spray: boolean,
  ) {
    const drop = this.drops[this.next]!;
    this.next = (this.next + 1) % POOL;
    drop.life = spray ? 0.9 : 1.5 + this.random() * 0.7;
    drop.left = drop.life;
    drop.x = x;
    drop.y = y;
    drop.z = z;
    drop.vx = vx;
    drop.vy = vy;
    drop.vz = vz;
    drop.size = spray ? 0.25 + this.random() * 0.25 : 0.35 + this.random() ** 2 * 0.8;
    drop.spray = spray;
  }

  /** Lets a boat stir up the water it went over in `delta` seconds, seen from a spot. */
  follow(vehicle: Vehicle, delta: number, from: { x: number; z: number }) {
    if (!isBoat(vehicle.kind)) return;
    const pace = Math.hypot(vehicle.velocityX, vehicle.velocityZ);
    if (pace < SLOW || Math.hypot(vehicle.x - from.x, vehicle.z - from.z) > SEEN) return;
    const { length, width, maxSpeed } = VEHICLES[vehicle.kind];
    let travelled = (this.travelled.get(vehicle.id) ?? 0) + pace * delta;
    const { x: fx, z: fz } = forwardOf(vehicle.yaw);
    const fast = Math.min(1, pace / maxSpeed);
    while (travelled >= SPACING) {
      travelled -= SPACING;
      // What the screw churns up stays where it was, right behind it.
      const astern = -length / 2 - travelled;
      const stray = (this.random() - 0.5) * width * 0.4;
      this.drop(
        vehicle.x + fx * astern - fz * stray,
        vehicle.y + ON_STUDS,
        vehicle.z + fz * astern + fx * stray,
        0,
        0,
        0,
        false,
      );
      for (const side of [-1, 1]) {
        // To the right of its heading is (-fz, fx).
        const [rx, rz] = [-fz * side, fx * side];
        const wide = width * (0.2 + this.random() * 0.25);
        const back = -length / 2 + this.random() - travelled;
        const out = 0.6 + 1.6 * fast + 1.6 * this.random();
        this.drop(
          vehicle.x + fx * back + rx * wide,
          vehicle.y + ON_STUDS,
          vehicle.z + fz * back + rz * wide,
          rx * out,
          0,
          rz * out,
          false,
        );
        if (fast < 0.5) continue;
        const bow = length * (0.12 + this.random() * 0.2);
        this.drop(
          vehicle.x + fx * bow + rx * width * 0.45,
          vehicle.y + 0.2,
          vehicle.z + fz * bow + rz * width * 0.45,
          rx * (2.5 + 3 * this.random()) + vehicle.velocityX * 0.55,
          2 + 3.4 * fast * this.random(),
          rz * (2.5 + 3 * this.random()) + vehicle.velocityZ * 0.55,
          true,
        );
      }
    }
    this.travelled.set(vehicle.id, travelled);
    this.alive = 1;
  }

  /** Moves and ages what is about; returns whether there is any, so the scene keeps drawing. */
  step(delta: number) {
    if (!this.alive) return false;
    this.alive = 0;
    for (const drop of this.drops) {
      if (drop.left <= 0) continue;
      drop.left -= delta;
      if (drop.left <= 0) continue;
      const age = 1 - drop.left / drop.life;
      drop.x += drop.vx * delta;
      drop.z += drop.vz * delta;
      if (drop.spray) {
        drop.vy -= GRAVITY * delta;
        drop.y += drop.vy * delta;
        if (drop.vy < -6) drop.left = 0;
      } else {
        const drag = Math.max(0, 1 - delta * 0.8);
        drop.vx *= drag;
        drop.vz *= drag;
      }
      // Foam spreads, and is gone a plate at a time.
      const wide = drop.size * (drop.spray ? 1 : (1 + age * 1.1) * Math.min(1, (1 - age) * 3));
      this.at.set(drop.x, drop.y, drop.z);
      this.size.set(wide, drop.spray ? 0.2 : 0.1, wide);
      this.mesh.setMatrixAt(this.alive++, this.matrix.compose(this.at, this.flat, this.size));
    }
    this.mesh.count = this.alive;
    this.mesh.instanceMatrix.needsUpdate = true;
    return this.alive > 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.dispose();
  }
}
