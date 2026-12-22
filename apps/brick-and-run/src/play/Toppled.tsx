import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Group, Vector3 } from 'three';
import { PLATE_HEIGHT, getWorldBounds } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { coloredLDrawModel, loadLDrawModels } from '@brick-workshop/render/ldraw';
import { LDRAW_SCALE } from '@brick-workshop/render/scene-frame';

/** Tall, thin things that fall over in one piece when a car hits them: lampposts, traffic lights and palms. */

export const TOPPLES = /^(lamp|palm|signal)\d/;
/** The parts they are made of. */
const PARTS = ['2039', '3062b', '3005', '6255'];
/** Seconds one lies in the street before it is cleared away. */
const LIES = 9;
const FLAT = Math.PI / 2;

interface Falling {
  group: Group;
  /** What it turns about: level, and square to the way it falls. */
  axis: Vector3;
  angle: number;
  turning: number;
  slide: { x: number; z: number };
  floor: number;
  age: number;
}

/** What has been knocked over, waiting for the scene to draw it. */
export class Fallen {
  readonly waiting: { bricks: readonly Brick[]; push: { x: number; z: number }; floor: number }[] =
    [];

  topple(bricks: readonly Brick[], push: { x: number; z: number }, floor: number) {
    this.waiting.push({ bricks, push, floor });
  }
}

/** Its pieces as real models, about the middle of its foot. */
function rebuild(bricks: readonly Brick[], models: Record<string, Group>, frame: number) {
  const bounds = bricks.map((brick) => getWorldBounds(brick));
  const foot = bounds.reduce((low, each) => (each.minY < low.minY ? each : low));
  const middle = { x: (foot.minX + foot.maxX) / 2, z: (foot.minZ + foot.maxZ) / 2 };
  const group = new Group();
  const [box, size] = [new Box3(), new Vector3()];
  bricks.forEach((brick, index) => {
    const model = models[brick.partId];
    if (!model) return;
    const piece = new Group();
    piece.scale.set(...LDRAW_SCALE);
    piece.add(coloredLDrawModel(model, brick.color));
    box.setFromObject(piece).getCenter(size);
    const { minX, maxX, minY, minZ, maxZ } = bounds[index]!;
    // Models hang from their own origin: set each by where its box should be.
    piece.position.set(
      (minX + maxX) / 2 - middle.x - size.x,
      (minY - foot.minY) * PLATE_HEIGHT - box.min.y,
      middle.z - (minZ + maxZ) / 2 - size.z,
    );
    group.add(piece);
  });
  group.traverse((object) => {
    object.castShadow = true;
    object.raycast = () => {};
  });
  group.position.set(middle.x - frame / 2, 0, frame / 2 - middle.z);
  return group;
}

export function Toppled({ fallen, frame }: { fallen: Fallen; frame: number }) {
  const { invalidate } = useThree();
  const [root] = useState(() => new Group());
  const [falling] = useState(() => new Set<Falling>());
  const [models, setModels] = useState<Record<string, Group> | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadLDrawModels(PARTS)
      .then((loaded) => {
        if (!cancelled) setModels(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  useFrame((_, delta) => {
    if (!models) return;
    for (const { bricks, push, floor } of fallen.waiting.splice(0)) {
      const group = rebuild(bricks, models, frame);
      const speed = Math.hypot(push.x, push.z) || 1;
      root.add(group);
      falling.add({
        group,
        axis: new Vector3(push.z / speed, 0, -push.x / speed),
        angle: 0.05,
        turning: Math.min(3.2, speed * 0.16),
        slide: { x: push.x * 0.35, z: push.z * 0.35 },
        floor,
        age: 0,
      });
    }
    const dt = Math.min(delta, 0.05);
    for (const each of falling) {
      const { group, axis, slide } = each;
      each.age += dt;
      if (each.age > LIES) {
        root.remove(group);
        falling.delete(each);
        continue;
      }
      // Slowly at first, then all at once, with a small bounce as it lands.
      each.turning += Math.sin(each.angle) * 7 * dt;
      each.angle += each.turning * dt;
      if (each.angle > FLAT) {
        each.angle = FLAT;
        each.turning *= each.turning > 1 ? -0.22 : 0;
      }
      group.position.x += slide.x * dt;
      group.position.z += slide.z * dt;
      const drag = Math.max(0, 1 - dt * 2.4);
      slide.x *= drag;
      slide.z *= drag;
      // Lying down it rests on the edge of its foot.
      group.position.y = each.floor + Math.sin(each.angle) * 0.8;
      group.quaternion.setFromAxisAngle(axis, each.angle);
      group.scale.setScalar(Math.min(1, (LIES - each.age) * 2));
      invalidate();
    }
  });
  return <primitive object={root} />;
}
