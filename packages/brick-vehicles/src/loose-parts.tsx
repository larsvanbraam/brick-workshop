import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import type { Placement } from './models';
import type { Loose, LooseWheel } from './shed';
import { buildLoose } from './vehicle-model';

/**
 * What came off a vehicle, as the pieces they are: bricks tumble and lie down on a side, wheels run on by
 * themselves for a while, wobble and fall over. For what comes off near by; far away boxes will do.
 */

/** Most at once: past that the oldest make room. */
const MOST = 90;
const LIFE = 6;
const GRAVITY = 32;
/** Slower than this, in studs a second, a wheel topples. */
const TOPPLES = 3;
const UP = new Vector3(0, 1, 0);

type Point = { x: number; y: number; z: number };

interface Flying {
  group: Group;
  velocity: Vector3;
  floor: number;
  life: number;
  /** A brick: half its size, and how it tumbles. */
  half?: Vector3;
  spin: Vector3;
  /** A wheel: what turns in the group that points it, how far it leans over and which way. */
  hub?: Object3D;
  radius: number;
  lean: number;
  way: 1 | -1;
}

interface Waiting {
  /** What it is made of, about its middle, and a name for things made just so. */
  parts: readonly Placement[];
  key: string;
  at: Point;
  yaw: number;
  velocity: Vector3;
  floor: number;
  size?: Point;
}

const spread = (by: number) => (Math.random() - 0.5) * by;

/** Pieces on their way, waiting for the scene to draw them. */
export class LooseParts {
  readonly waiting: Waiting[] = [];

  /** Sends pieces off with `push`, what the vehicle had, and away from its middle. */
  fly(pieces: readonly Loose[], push: { x: number; z: number }, from: Point, floor: number) {
    for (const { at, size, yaw, piece } of pieces) {
      const [dx, dz] = [at.x - from.x, at.z - from.z];
      const away = 5 / Math.max(1, Math.hypot(dx, dz));
      const share = 0.5 + Math.random() * 0.4;
      // A big piece goes nowhere fast.
      const light = 1 / Math.max(1, Math.cbrt(size.x * size.y * size.z) / 1.4);
      const velocity = new Vector3(
        push.x * share + (dx * away + spread(5)) * light,
        2 + (1 + Math.random() * 7) * light,
        push.z * share + (dz * away + spread(5)) * light,
      );
      const key = `${piece.part}:${piece.color}:${piece.turn?.join() ?? ''}`;
      this.waiting.push({ parts: [piece], key, at, yaw, velocity, floor, size });
    }
  }

  roll(wheels: readonly LooseWheel[], push: { x: number; z: number }, floor: number) {
    for (const { at, yaw, parts } of wheels) {
      const velocity = new Vector3(push.x + spread(9), 4 + Math.random() * 6, push.z + spread(9));
      const key = parts.map(({ part, color, turn }) => `${part}:${color}:${turn?.join()}`).join();
      this.waiting.push({ parts, key, at, yaw, velocity, floor });
    }
  }
}

const up = new Vector3();
const flat = new Quaternion();
const step = new Quaternion();

/** How high the middle of a box lies when it touches the ground as it is turned now. */
function reach(half: Vector3, turn: Quaternion) {
  up.copy(UP).applyQuaternion(step.copy(turn).invert());
  return Math.abs(up.x) * half.x + Math.abs(up.y) * half.y + Math.abs(up.z) * half.z;
}

/** Lays a box down on a side it is near to lying on: a flat one sooner than its edge. */
function lieDown(group: Group, half: Vector3, share: number) {
  up.copy(UP).applyQuaternion(step.copy(group.quaternion).invert());
  const { x, y, z } = up;
  const [ax, ay, az] = [Math.abs(x) / half.x, Math.abs(y) / half.y, Math.abs(z) / half.z];
  if (ay >= ax && ay >= az) up.set(0, Math.sign(y), 0);
  else if (ax >= az) up.set(Math.sign(x), 0, 0);
  else up.set(0, 0, Math.sign(z));
  flat.setFromUnitVectors(up.applyQuaternion(group.quaternion), UP).multiply(group.quaternion);
  group.quaternion.slerp(flat, share);
}

export function Loosened({ parts }: { parts: LooseParts }) {
  const { invalidate } = useThree();
  const [root] = useState(() => new Group());
  const [flying] = useState(() => new Set<Flying>());
  // One model of each piece, however many of them there are.
  const [kinds] = useState(() => new Map<string, Promise<Group>>());
  useEffect(
    () => () => {
      root.clear();
      flying.clear();
    },
    [root, flying],
  );
  const drop = (each: Flying) => {
    root.remove(each.group);
    flying.delete(each);
  };
  const launch = (model: Group, { at, yaw, velocity, floor, size }: Waiting) => {
    const hub = model.clone();
    const group = new Group();
    group.add(hub);
    group.position.set(at.x, at.y, at.z);
    group.rotation.set(0, yaw, 0, 'YXZ');
    for (const oldest of flying) {
      if (flying.size < MOST) break;
      drop(oldest);
    }
    root.add(group);
    flying.add({
      group,
      velocity,
      floor,
      life: LIFE * (0.8 + Math.random() * 0.4),
      spin: new Vector3(spread(9), spread(9), spread(9)),
      ...(size ? { half: new Vector3(size.x, size.y, size.z).multiplyScalar(0.5) } : { hub }),
      radius: Math.max(0.6, at.y - floor),
      lean: 0,
      way: Math.random() < 0.5 ? 1 : -1,
    });
    invalidate();
  };

  useFrame((_, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    for (const next of parts.waiting.splice(0)) {
      let kind = kinds.get(next.key);
      if (!kind) {
        // They are the vehicles' own parts, so they have long been loaded.
        kind = loadLDrawModels([...new Set(next.parts.map(({ part }) => part))]).then((models) =>
          buildLoose(models, next.parts),
        );
        kinds.set(next.key, kind);
      }
      kind.then((model) => launch(model, next)).catch(() => {});
    }
    for (const each of flying) {
      const { group, velocity, floor, half, hub, radius } = each;
      each.life -= delta;
      if (each.life <= 0) {
        drop(each);
        continue;
      }
      velocity.y -= GRAVITY * delta;
      group.position.addScaledVector(velocity, delta);
      if (half) {
        step.setFromAxisAngle(up.copy(each.spin).normalize(), each.spin.length() * delta);
        group.quaternion.premultiply(step);
        const rest = floor + reach(half, group.quaternion);
        if (group.position.y < rest) {
          group.position.y = rest;
          velocity.y *= velocity.y < -4 ? -0.32 : 0;
          const drag = Math.exp(-delta * 5);
          velocity.x *= drag;
          velocity.z *= drag;
          each.spin.multiplyScalar(Math.exp(-delta * 14));
          lieDown(group, half, Math.min(1, delta * 9));
        }
      } else {
        const pace = Math.hypot(velocity.x, velocity.z);
        // On its side it is only as high as it is wide.
        const rest = floor + radius * Math.cos(each.lean) + 0.45 * Math.sin(each.lean);
        if (group.position.y < rest) {
          group.position.y = rest;
          velocity.y *= velocity.y < -4 ? -0.42 : 0;
          const drag = Math.exp(-delta * (each.lean > 1 ? 6 : 0.7));
          velocity.x *= drag;
          velocity.z *= drag;
          if (pace < TOPPLES)
            each.lean = Math.min(Math.PI / 2, each.lean + delta * (0.6 + each.lean * 5));
        }
        if (pace > 0.2 && each.lean < 1) group.rotation.y = Math.atan2(-velocity.x, -velocity.z);
        group.rotation.z = each.lean * each.way;
        if (hub) hub.rotation.x -= (pace / radius) * delta;
      }
      // The last half second shrinks it away.
      group.scale.setScalar(Math.min(1, each.life * 2));
    }
    if (flying.size) invalidate();
  });
  return <primitive object={root} />;
}
