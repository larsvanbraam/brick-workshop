import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { VEHICLES, forwardOf } from './vehicle';
import type { Vehicle } from './vehicle';

/**
 * What tyres leave when they lose their grip: dark lines on the ground, and pale puffs over it. Two
 * meshes with a pool of instances each, used over again, and nothing drawn while there is nothing.
 */

const LINES = 320;
const PUFFS = 40;
/** Seconds a line stays, and a puff. */
const STAYS = 14;
const HANGS = 0.75;
/** Slip under this leaves nothing, and studs between one piece of a line and the next. */
const GRIPS = 0.3;
const PIECE = 1.2;

interface Puff {
  at: Vector3;
  left: number;
  size: number;
}

export class Tyres {
  readonly lines: InstancedMesh;
  readonly puffs: InstancedMesh;
  private readonly laid: { age: number; matrix: Matrix4 }[] = [];
  private readonly smoke: Puff[] = [];
  private next = 0;
  private nextPuff = 0;
  private busy = false;
  /** Where each rear tyre last left something. */
  private last: { x: number; z: number }[] | null = null;
  private readonly matrix = new Matrix4();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);

  constructor() {
    this.lines = new InstancedMesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: 0x14130f,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        // On the road, not in it.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      LINES,
    );
    this.puffs = new InstancedMesh(
      new IcosahedronGeometry(1, 1),
      new MeshBasicMaterial({ color: new Color(0.4, 0.39, 0.38) }),
      PUFFS,
    );
    for (const mesh of [this.lines, this.puffs]) {
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      mesh.count = 0;
    }
  }

  /** Follows the vehicle at the wheel: how much its tyres slip, 0 to 1, and in what light. */
  follow(vehicle: Vehicle | undefined, slip: number, light: () => number) {
    if (!vehicle || slip < GRIPS || !vehicle.grounded) {
      this.last = null;
      return;
    }
    const spec = VEHICLES[vehicle.kind];
    if (spec.handling !== 'ground') return;
    const { x: fx, z: fz } = forwardOf(vehicle.yaw);
    const sides = spec.track ? [-1, 1] : [0];
    const wheels = sides.map((side) => ({
      // To the right of its heading is (-fz, fx).
      x: vehicle.x - (fx * spec.wheelbase) / 2 - (fz * side * spec.track) / 2,
      z: vehicle.z - (fz * spec.wheelbase) / 2 + (fx * side * spec.track) / 2,
    }));
    const from = this.last;
    if (!from || from.length !== wheels.length) {
      this.last = wheels;
      return;
    }
    const [dx, dz] = [wheels[0]!.x - from[0]!.x, wheels[0]!.z - from[0]!.z];
    const far = Math.hypot(dx, dz);
    if (far < PIECE) return;
    this.last = wheels;
    // Set down somewhere else, it did not slide there.
    if (far > 8) return;
    (this.puffs.material as MeshBasicMaterial).color
      .setRGB(0.4, 0.39, 0.38)
      .multiplyScalar(light());
    wheels.forEach((wheel, i) => {
      const was = from[i]!;
      const long = Math.hypot(wheel.x - was.x, wheel.z - was.z);
      const y = vehicle.y + 0.04;
      this.turn.setFromAxisAngle(this.up, Math.atan2(wheel.x - was.x, wheel.z - was.z));
      this.at.set((wheel.x + was.x) / 2, y, (wheel.z + was.z) / 2);
      this.size.set(0.5, 1, long);
      const slot = this.next++ % LINES;
      const line = (this.laid[slot] ??= { age: 0, matrix: new Matrix4() });
      line.age = 0;
      line.matrix.compose(this.at, this.turn, this.size);
      this.lines.setMatrixAt(slot, line.matrix);
      // Now and then one, from either side: a wisp, not a trail.
      if (slip < 0.5 || this.next % 3) return;
      const puff = (this.smoke[this.nextPuff++ % PUFFS] ??= {
        at: new Vector3(),
        left: 0,
        size: 0,
      });
      puff.at.set(
        wheel.x + (Math.random() - 0.5) * 0.7,
        y + 0.25,
        wheel.z + (Math.random() - 0.5) * 0.7,
      );
      puff.left = HANGS;
      puff.size = 0.16 + slip * (0.12 + Math.random() * 0.2);
    });
    this.lines.instanceMatrix.needsUpdate = true;
    this.lines.count = this.laid.length;
    this.busy = true;
  }

  /** Ages what is about. Says whether anything still moves, so that the scene keeps drawing. */
  step(delta: number) {
    if (!this.busy) return false;
    let changed = false;
    let lines = 0;
    this.laid.forEach((line, slot) => {
      if (line.age > STAYS) return;
      lines++;
      line.age += delta;
      if (line.age <= STAYS) return;
      // Out of sight rather than out of the pool: its turn comes again.
      this.lines.setMatrixAt(slot, this.matrix.makeScale(0, 0, 0));
      changed = true;
    });
    if (changed) this.lines.instanceMatrix.needsUpdate = true;
    if (!lines) this.lines.count = 0;
    let puffs = 0;
    for (const puff of this.smoke) {
      if (puff.left <= 0) continue;
      puff.left -= delta;
      if (puff.left <= 0) continue;
      const age = 1 - puff.left / HANGS;
      puff.at.y += delta * 1.6;
      // It swells, and shrinks away.
      const size = puff.size * (1 + age * 1.6) * Math.min(1, (1 - age) * 2.5);
      this.puffs.setMatrixAt(
        puffs++,
        this.matrix.makeScale(size, size * 0.8, size).setPosition(puff.at),
      );
    }
    this.puffs.count = puffs;
    if (puffs) this.puffs.instanceMatrix.needsUpdate = true;
    this.busy = lines > 0 || puffs > 0;
    return puffs > 0;
  }

  dispose() {
    for (const mesh of [this.lines, this.puffs]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    }
  }
}
