import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Group as ThreeGroup } from 'three';
import { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import type { LookCache } from '@brick-workshop/render/ldraw-batches';
import { BALLOONS, DESK_TOP, occasionBuilds } from '../desk/occasions.ts';
import type { Occasion } from '../desk/occasions.ts';
import { BOARD, scenePoint } from '../desk/scene-units.ts';

/**
 * The desk dressed up for the day: the occasion's builds where they stand, dropping in once their
 * parts have loaded, and on my birthday, balloons bobbing on their strings.
 */
export function OccasionProps({
  occasion,
  models,
  cache,
}: {
  occasion: Occasion;
  /** The baked parts, the occasions' own among them once they have loaded. */
  models: Record<string, ThreeGroup>;
  cache: LookCache;
}) {
  const [batch] = useMemo(() => [new LDrawBatch(undefined, { cache, cullEach: false })], [cache]);
  const shadows = useThree((state) => state.gl.shadowMap);
  const entries = useMemo(() => {
    const placed = occasionBuilds(occasion).flatMap(({ assembly, x, z }) =>
      assembly.bricks.map((brick) => ({
        brick: { ...brick, x: brick.x + x, y: brick.y + DESK_TOP, z: brick.z + z },
        model: models[brick.partId],
      })),
    );
    return placed.every((entry) => entry.model) ? placed : null;
  }, [occasion, models]);
  useEffect(() => {
    if (!entries) return;
    batch.update(entries, BOARD);
    batch.object.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    shadows.needsUpdate = true;
  }, [entries, batch, shadows]);
  useEffect(() => () => batch.dispose(), [batch]);
  return (
    <>
      {entries && <primitive object={batch.object} dispose={null} />}
      {occasion === 'birthday' && <Balloons />}
    </>
  );
}

const PLATE = scenePoint(0, 1, 0).y;

/** Shiny balloons on thin strings, each tied to the desk and bobbing at its own pace. */
function Balloons() {
  const balloons = useMemo(
    () =>
      BALLOONS.map(({ x, z, color, height }, index) => {
        const tie = scenePoint(x + 0.5, DESK_TOP, z + 0.5);
        const material = new MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.05 });
        const balloon = new Mesh(new SphereGeometry(1, 24, 16), material);
        balloon.scale.set(1.15, 1.35, 1.15);
        balloon.castShadow = true;
        const knot = new Mesh(new SphereGeometry(0.18, 8, 6), material);
        knot.position.y = -1.38;
        const string = new Mesh(
          new CylinderGeometry(1, 1, 2, 5),
          new MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.9 }),
        );
        const group = new Group();
        group.add(balloon, knot);
        return { tie, group, string, length: height * PLATE, phase: index * 1.7 };
      }),
    [],
  );
  useEffect(
    () => () =>
      balloons.forEach(({ group, string }) => {
        group.traverse((child) => {
          if (child instanceof Mesh) {
            child.geometry.dispose();
            (child.material as MeshStandardMaterial).dispose();
          }
        });
        string.geometry.dispose();
        (string.material as MeshStandardMaterial).dispose();
      }),
    [balloons],
  );
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const top = useRef(new Vector3());
  useFrame(({ clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    for (const { tie, group, string, length, phase } of balloons) {
      // A slow sway about the knot, and a little bob.
      const sway = Math.sin(t * 0.7 + phase) * 0.6;
      const lean = Math.cos(t * 0.5 + phase) * 0.4;
      top.current.set(
        tie.x + sway,
        tie.y + length + Math.sin(t * 1.1 + phase) * 0.15,
        tie.z + lean,
      );
      group.position.copy(top.current).add(new Vector3(0, 1.38, 0));
      group.rotation.z = -sway * 0.08;
      // The string: a thin cylinder from the tie to the knot.
      string.position.copy(tie).add(top.current).multiplyScalar(0.5);
      const span = top.current.clone().sub(tie);
      string.scale.set(0.02, span.length() / 2, 0.02);
      string.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), span.normalize());
    }
  });
  return (
    <>
      {balloons.map(({ group, string }, index) => (
        <group key={index}>
          <primitive object={group} dispose={null} />
          <primitive object={string} dispose={null} />
        </group>
      ))}
    </>
  );
}
