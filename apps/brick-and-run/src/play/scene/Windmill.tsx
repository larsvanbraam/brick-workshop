import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group } from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { coloredLDrawModel, loadLDrawModels } from '@brick-workshop/render/ldraw';
import { mergeModel } from '@brick-workshop/render/merge-model';
import { LDRAW_SCALE } from '@brick-workshop/render/scene-frame';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { toScene } from '@brick-workshop/game/frame.ts';
import { MILL } from '../../world/places/farm.ts';
import { MILL_HUB } from '../../world/builds/farmyard.ts';
import { CITY_LAYER } from '../../world/map/map.ts';

/** The sails of the farm's mill, which go round while there is somebody near enough to see it. */

const TURNS = 150;
const SEEN = 200;
/** Radians a second. */
const PACE = 0.4;
/** The middle of its sails, a stud and a half off the front of its cap, which looks north. */
const FRONT = MILL.z - 6.6;

/** One arm, from the hub out along x: part, colour, studs out, studs aside and plates forward. */
const ARM: readonly (readonly [string, number, number, number, number])[] = [
  ['3460', 308, 5, 0, 0],
  ['3666', 308, 12, 0, 0],
  ['3020', 15, 5, 0.5, 1],
  ['3020', 15, 9, 0.5, 1],
  ['3020', 4, 13, 0.5, 1],
];
const HUB = [
  ['3941', 72, 0, 0, 2],
  ['4032a', 14, 0, 0, 3],
  ['3941', 72, 0, 0, -1],
] as const;
const PARTS = [...new Set([...ARM, ...HUB].map(([part]) => part))];

/** All of them as one model, studs to the front. */
function sails(models: Record<string, Group>) {
  const whole = new Group();
  whole.scale.set(...LDRAW_SCALE);
  const put = (
    into: Group,
    [part, color, out, aside, forward]: readonly [string, number, number, number, number],
  ) => {
    const piece = coloredLDrawModel(models[part]!, color);
    piece.position.set(out * 20, aside * 20, -forward * 8);
    piece.rotation.x = Math.PI / 2;
    into.add(piece);
  };
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    for (const each of ARM) put(arm, each);
    whole.add(arm);
  }
  for (const each of HUB) put(whole, each);
  const merged = mergeModel(whole);
  merged.traverse((object) => {
    object.raycast = () => {};
  });
  return merged;
}

export function Windmill({
  frame,
  probe,
  broken,
}: {
  frame: number;
  probe: { current: WalkProbe | null };
  /** The structures knocked down since the player came by. */
  broken: ReadonlyMap<string, unknown>;
}) {
  const { invalidate } = useThree();
  const [root] = useState(() => {
    const group = new Group();
    const y = ((CITY_LAYER + MILL.rise) * 3 + MILL_HUB) * PLATE_HEIGHT;
    const { x, z } = toScene({ x: MILL.x, z: FRONT }, frame);
    group.position.set(x, y, z);
    group.visible = false;
    return group;
  });
  useEffect(() => {
    let cancelled = false;
    loadLDrawModels(PARTS)
      .then((models) => {
        if (!cancelled) root.add(sails(models));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      root.clear();
    };
  }, [root]);
  useFrame((_, delta) => {
    const walker = probe.current?.walker;
    if (!walker) return;
    const away = Math.hypot(walker.x - root.position.x, walker.z - root.position.z);
    root.visible = away < SEEN && !broken.has('mill0');
    if (!root.visible || away > TURNS) return;
    root.rotation.z -= Math.min(delta, 0.05) * PACE;
    invalidate();
  });
  return <primitive object={root} />;
}
