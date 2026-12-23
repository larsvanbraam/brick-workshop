import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { brickamiColumn } from '../../world/map/column.ts';
import { CITY_LAYER } from '../../world/map/map.ts';
import { PLATFORM } from '../../world/metro/under.ts';
import { LOST_BRICKS } from '../jobs/jobs.ts';
import type { Spot, Step } from '../jobs/jobs.ts';
import { VENUES } from '../trade/trade.ts';

/** Steps the game each frame, and draws where to go and the bricks still lost. */
export function RunScene({
  seed,
  onFrame,
  frame,
  goal,
  vehicles,
  marked,
  found,
  owned,
  bare,
}: {
  seed: number;
  onFrame: (delta: number) => void;
  frame: number;
  goal: Step | null;
  vehicles: readonly Vehicle[];
  /** The vehicle a job is about, by ID. */
  marked: string | null;
  found: ReadonlySet<number>;
  owned: ReadonlySet<string>;
  /** Without its markers, for a cut scene. */
  bare: boolean;
}) {
  const { invalidate, scene, gl } = useThree();
  // For measuring in development: what is in the scene, and what a frame of it costs.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { brickAndRunScene: { scene, gl } });
  }, [scene, gl]);
  const beacon = useRef<Mesh>(null);
  const arrow = useRef<Mesh>(null);
  const bricks = useRef<Group>(null);
  // Before the vehicles move, so they go by where the player is now.
  useFrame(({ clock, camera }, delta) => {
    onFrame(Math.min(delta, 0.1));
    const time = clock.elapsedTime;
    if (beacon.current) beacon.current.rotation.y = time;
    const car = marked === null ? undefined : vehicles.find(({ id }) => id === marked);
    if (arrow.current) {
      arrow.current.visible = car?.settled ?? false;
      if (car) {
        // Never smaller than can be made out, however far ahead it is.
        const far = Math.hypot(car.x - camera.position.x, car.z - camera.position.z);
        const size = Math.max(1, far / 26);
        arrow.current.scale.setScalar(size);
        arrow.current.position.set(
          car.x,
          car.y + 5.6 + size * 1.4 + Math.sin(time * 4) * 0.4,
          car.z,
        );
      }
      arrow.current.rotation.y = time * 2;
    }
    if (bricks.current) for (const brick of bricks.current.children) brick.rotation.y = time * 1.4;
    invalidate();
  }, -1);
  // On the ground, which up the mountain is a long way up.
  const place = (spot: Spot) => {
    const { height } = brickamiColumn(seed, Math.floor(spot.x), Math.floor(spot.z));
    const { x, z } = toScene(spot, frame);
    return [x, height * LAYER, z] as const;
  };
  const markers = useMemo(
    () =>
      VENUES.map(({ id, kind, below, ...spot }) => {
        const { x, z } = toScene(spot, frame);
        return (
          <mesh
            key={id}
            position={[x, (below ? PLATFORM : CITY_LAYER) * LAYER + 0.7, z]}
            raycast={() => null}
          >
            <cylinderGeometry args={[2, 2, 1.4, 20, 1, true]} />
            <meshBasicMaterial
              color={
                kind === 'metro'
                  ? '#4da3ff'
                  : kind === 'shop'
                    ? '#ff8a2b'
                    : kind === 'clothes'
                      ? '#ff6fc1'
                      : owned.has(id)
                        ? '#8fe0c8'
                        : '#ffd83d'
              }
              transparent
              opacity={0.5}
              depthWrite={false}
              side={2}
            />
          </mesh>
        );
      }),
    [frame, owned],
  );
  // The game renders each time a chunk arrives; these change only when one is found.
  const lost = useMemo(
    () => (
      <group ref={bricks}>
        {LOST_BRICKS.map((spot, index) => {
          if (found.has(index)) return null;
          const { x, z } = toScene(spot, frame);
          return (
            <group key={index} position={[x, CITY_LAYER * LAYER + 0.3, z]}>
              <mesh raycast={() => null}>
                <boxGeometry args={[1.6, 0.96, 0.8]} />
                <meshStandardMaterial color="#e8402a" emissive="#7a1408" />
              </mesh>
              {[-0.4, 0.4].map((stud) => (
                <mesh key={stud} position={[stud, 0.56, 0]} raycast={() => null}>
                  <cylinderGeometry args={[0.24, 0.24, 0.16, 12]} />
                  <meshStandardMaterial color="#e8402a" emissive="#7a1408" />
                </mesh>
              ))}
            </group>
          );
        })}
      </group>
    ),
    [frame, found],
  );
  return (
    <>
      {goal && !bare && (
        <mesh ref={beacon} position={place(goal)} raycast={() => null}>
          <cylinderGeometry args={[5, 5, 60, 8, 1, true]} />
          <meshBasicMaterial
            color="#ff8a5c"
            transparent
            opacity={0.28}
            depthWrite={false}
            side={2}
          />
        </mesh>
      )}
      {/* Over the car a job is about, and seen through whatever is in between. */}
      <mesh ref={arrow} visible={false} rotation-x={Math.PI} raycast={() => null}>
        <coneGeometry args={[0.9, 1.8, 4]} />
        <meshBasicMaterial color="#ff8a5c" depthTest={false} transparent fog={false} />
      </mesh>
      {lost}
      <group visible={!bare}>{markers}</group>
    </>
  );
}
