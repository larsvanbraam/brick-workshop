import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import { toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { CITY_LAYER } from '../../world/map/map.ts';
import { LAMP_PLATES, POSTS, lightAt } from '../../world/roads/signals.ts';
import type { Light, Post } from '../../world/roads/signals.ts';

/** The lamps in the traffic lights: the one that is lit bright, the other two dark. */

const SEEN = 130;
const MOST = 120;
const LIGHTS = ['red', 'amber', 'green'] as const;
const LIT: Record<Light, Color> = {
  red: new Color('#ff3b28'),
  amber: new Color('#ffb52e'),
  green: new Color('#3dff8a'),
};
const DARK: Record<Light, Color> = {
  red: new Color('#3a0f0b'),
  amber: new Color('#3a2a0b'),
  green: new Color('#0b3018'),
};

export function TrafficLights({
  frame,
  probe,
  time,
  broken,
}: {
  frame: number;
  probe: { current: WalkProbe | null };
  /** The signals' clock, in seconds. */
  time: () => number;
  broken: ReadonlyMap<string, unknown>;
}) {
  // Kept as long as the page is open, like the street lights.
  const lamps = useMemo(() => {
    const mesh = new InstancedMesh(
      new SphereGeometry(0.42, 12, 8),
      new MeshBasicMaterial(),
      MOST * LIGHTS.length,
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.raycast = () => {};
    // Made now, so the first lamps do not change the material's shader.
    mesh.setColorAt(0, LIT.red);
    return mesh;
  }, []);
  const seen = useMemo(
    () => ({ x: Infinity, z: Infinity, broken: -1, near: [] as Post[], matrix: new Matrix4() }),
    [],
  );
  useFrame(() => {
    const walker = probe.current?.walker;
    if (!walker) return;
    const { x, z } = toWorld(walker, frame);
    if (Math.hypot(x - seen.x, z - seen.z) > 8 || seen.broken !== broken.size) {
      Object.assign(seen, { x, z, broken: broken.size });
      seen.near = POSTS.filter(
        (post) => Math.hypot(post.x - x, post.z - z) < SEEN && !broken.has(post.id),
      ).slice(0, MOST);
      seen.near.forEach((post, index) =>
        LIGHTS.forEach((light, slot) => {
          // Proud of the housing, on the side the traffic comes from.
          const { dx, dz } = post.approach;
          const at = toScene({ x: post.x + dx * 0.42, z: post.z + dz * 0.42 }, frame);
          const y = (CITY_LAYER * 3 + LAMP_PLATES[light]) * PLATE_HEIGHT;
          seen.matrix.makeTranslation(at.x, y, at.z);
          lamps.setMatrixAt(index * LIGHTS.length + slot, seen.matrix);
        }),
      );
      lamps.count = seen.near.length * LIGHTS.length;
      lamps.instanceMatrix.needsUpdate = true;
    }
    const now = time();
    seen.near.forEach((post, index) => {
      const lit = lightAt(post.signal, post.approach, now);
      LIGHTS.forEach((light, slot) =>
        lamps.setColorAt(index * LIGHTS.length + slot, (light === lit ? LIT : DARK)[light]),
      );
    });
    lamps.instanceColor!.needsUpdate = true;
  });
  return <primitive object={lamps} />;
}
