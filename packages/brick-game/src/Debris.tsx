import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { COLORS, PLATE_HEIGHT, getWorldBounds } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { keptOf } from '@brick-workshop/walk/frame-rate';
import { toScene } from './frame.ts';

/** Loose bricks: what flies off when something is driven into, tumbles, settles and is gone. */

const MOST = 500;
const GRAVITY = 32;
const LIFE = 5;

interface Point {
  x: number;
  y: number;
  z: number;
}

interface Bit {
  at: Vector3;
  velocity: Vector3;
  turn: Euler;
  spin: Vector3;
  size: Vector3;
  floor: number;
  life: number;
}

const hexOf = new Map(COLORS.map((color) => [color.id, new Color(color.hex)]));

export class Rubble {
  readonly bits: Bit[] = [];
  readonly colors: Color[] = [];
  /** Goes up when a bit is added, to colour it. */
  version = 0;
  private next = 0;

  private add(bit: Bit, color: number) {
    const slot = this.next++ % MOST;
    this.bits[slot] = bit;
    this.colors[slot] = hexOf.get(color) ?? new Color('#888');
    this.version++;
  }

  /** Bricks of the world flying off, away from what hit them. */
  scatter(bricks: readonly Brick[], frame: number, push: { x: number; z: number }, floor: number) {
    // A whole building is more than anyone can follow: a fair share of its pieces will do.
    const every = Math.max(1, Math.ceil(bricks.length / 260));
    bricks.forEach((brick, index) => {
      if (index % every) return;
      const { minX, maxX, minY, maxY, minZ, maxZ } = getWorldBounds(brick);
      // A door or a window frame is one tall piece: as a box it would be a slab, so it comes
      // apart into brick-high bits.
      const tall = maxY - minY;
      const { x, z } = toScene({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 }, frame);
      const parts = Math.min(4, Math.max(1, Math.round(tall / 4)));
      for (let part = 0; part < parts; part++) {
        const height = parts > 1 ? 3 : tall;
        const middle = parts > 1 ? minY + (tall * (part + 0.5)) / parts : (minY + maxY) / 2;
        // What was near the ground took the knock; what stood above it mostly drops.
        const low = (middle - height / 2) * PLATE_HEIGHT;
        const share = Math.max(0.12, 1 - (low - floor) / 7);
        const spread = () => (Math.random() - 0.5) * 7;
        this.add(
          {
            at: new Vector3(x, middle * PLATE_HEIGHT, z),
            velocity: new Vector3(
              push.x * share + spread(),
              share * 9 * Math.random(),
              push.z * share + spread(),
            ),
            turn: new Euler(),
            spin: new Vector3(spread(), spread(), spread()),
            size: new Vector3(maxX - minX, height * PLATE_HEIGHT, maxZ - minZ).multiplyScalar(0.96),
            floor,
            life: LIFE * (0.7 + Math.random() * 0.6),
          },
          brick.color,
        );
      }
    });
  }

  /** Pieces of something that moved, each from where it was: on with `push`, and away from `from`. */
  fly(
    pieces: readonly { at: Point; size: Point; yaw: number; color: number }[],
    push: { x: number; z: number },
    from: Point,
    floor: number,
  ) {
    // A big piece as one box would be a slab: it is as many of a couple of studs each.
    const bits = pieces.flatMap(({ at, size, yaw, color }) => {
      const [across, along] = [Math.ceil(size.x / 2.2), Math.ceil(size.z / 2.2)];
      const part = { x: size.x / across, y: Math.min(size.y, 1.2), z: size.z / along };
      return Array.from({ length: Math.min(6, across * along) }, (_, i) => {
        const x = ((i % across) + 0.5) * part.x - size.x / 2;
        const z = (Math.floor(i / across) + 0.5) * part.z - size.z / 2;
        const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
        const spot = { x: at.x + x * cos + z * sin, y: at.y, z: at.z - x * sin + z * cos };
        return { at: spot, size: part, yaw, color };
      });
    });
    for (const { at, size, yaw, color } of bits) {
      const spread = () => (Math.random() - 0.5) * 5;
      const [dx, dz] = [at.x - from.x, at.z - from.z];
      const away = 5 / Math.max(1, Math.hypot(dx, dz));
      this.add(
        {
          at: new Vector3(at.x, at.y, at.z),
          velocity: new Vector3(
            push.x * (0.5 + Math.random() * 0.4) + dx * away + spread(),
            3 + Math.random() * 7,
            push.z * (0.5 + Math.random() * 0.4) + dz * away + spread(),
          ),
          turn: new Euler(0, yaw, 0),
          spin: new Vector3(spread(), spread(), spread()).multiplyScalar(1.6),
          size: new Vector3(size.x, size.y, size.z).multiplyScalar(0.96),
          floor,
          life: LIFE * (0.8 + Math.random() * 0.6),
        },
        color,
      );
    }
  }

  /** A few loose bits thrown up from a spot: a bump, or somebody coming apart. */
  burst(
    at: { x: number; y: number; z: number },
    colors: readonly number[],
    push: { x: number; z: number },
    size = 0.8,
  ) {
    for (const color of colors) {
      const spread = () => (Math.random() - 0.5) * 6;
      this.add(
        {
          at: new Vector3(at.x, at.y + 1 + Math.random() * 2.5, at.z),
          velocity: new Vector3(push.x + spread(), 6 + Math.random() * 6, push.z + spread()),
          turn: new Euler(),
          spin: new Vector3(spread(), spread(), spread()).multiplyScalar(2),
          size: new Vector3(size, size * 0.8, size * 0.7),
          floor: at.y,
          life: LIFE * 0.7,
        },
        color,
      );
    }
  }

  step(delta: number) {
    let moving = false;
    for (const bit of this.bits) {
      if (bit.life <= 0) continue;
      moving = true;
      bit.life -= delta;
      bit.velocity.y -= GRAVITY * delta;
      bit.at.addScaledVector(bit.velocity, delta);
      const rest = bit.floor + bit.size.y / 2;
      if (bit.at.y < rest) {
        bit.at.y = rest;
        bit.velocity.y *= bit.velocity.y < -3 ? -0.35 : 0;
        const kept = keptOf(0.7, delta);
        bit.velocity.x *= kept;
        bit.velocity.z *= kept;
        bit.spin.multiplyScalar(keptOf(0.6, delta));
      }
      bit.turn.x += bit.spin.x * delta;
      bit.turn.y += bit.spin.y * delta;
      bit.turn.z += bit.spin.z * delta;
    }
    return moving;
  }
}

export function Debris({ rubble }: { rubble: Rubble }) {
  const mesh = useRef<InstancedMesh>(null);
  const { invalidate } = useThree();
  const scratch = useMemo(
    () => ({ matrix: new Matrix4(), turn: new Quaternion(), size: new Vector3(), seen: -1 }),
    [],
  );
  useEffect(() => {
    if (!mesh.current) return;
    mesh.current.count = 0;
    // With colours from the start its shaders, the shadow's too, are made behind the loading screen:
    // they are others than those without, and would hold up the first crash.
    mesh.current.setColorAt(0, new Color());
  }, []);
  useFrame((_, delta) => {
    const target = mesh.current;
    if (!target) return;
    const moving = rubble.step(Math.min(delta, 0.05));
    if (!moving && target.count === 0) return;
    if (scratch.seen !== rubble.version) {
      scratch.seen = rubble.version;
      rubble.colors.forEach((color, index) => target.setColorAt(index, color));
      if (target.instanceColor) target.instanceColor.needsUpdate = true;
    }
    rubble.bits.forEach((bit, index) => {
      // The last half second shrinks it away.
      scratch.size.copy(bit.size).multiplyScalar(Math.max(0, Math.min(1, bit.life * 2)));
      scratch.matrix.compose(bit.at, scratch.turn.setFromEuler(bit.turn), scratch.size);
      target.setMatrixAt(index, scratch.matrix);
    });
    target.count = moving ? rubble.bits.length : 0;
    target.instanceMatrix.needsUpdate = true;
    invalidate();
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, MOST]}
      frustumCulled={false}
      castShadow
      raycast={() => null}
    >
      <boxGeometry />
      <meshStandardMaterial roughness={0.35} />
    </instancedMesh>
  );
}
