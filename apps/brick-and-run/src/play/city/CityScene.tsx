import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { toScene } from '@brick-workshop/game/frame.ts';
import type { Spot } from '../jobs/jobs.ts';
import { RACES } from './races.ts';
import type { Race } from './races.ts';
import { surface } from './useTown.ts';

/** The races' starts, the corners' rings, and the gate to go through next. */
export function CityScene({
  frame,
  seed,
  racing,
  goal,
}: {
  frame: number;
  seed: number;
  racing: Race | null;
  goal: Race['gates'][number] | null;
}) {
  const starts = useRef<Group>(null);
  const gate = useRef<Mesh>(null);
  useFrame(({ clock: { elapsedTime } }) => {
    if (starts.current)
      for (const start of starts.current.children) start.rotation.y = elapsedTime * 0.5;
    if (gate.current && !goal?.y) gate.current.rotation.y = elapsedTime;
  });
  const fixed = useMemo(() => {
    const place = (spot: Spot, up: number) => {
      const { x, z } = toScene(spot, frame);
      return [x, surface(seed, spot) + up, z] as const;
    };
    return (
      <group ref={starts}>
        {RACES.map((race) => (
          <mesh key={race.id} position={place(race.start, 1.4)} raycast={() => null}>
            <cylinderGeometry args={[5, 5, 2.8, 12, 1, true]} />
            <meshBasicMaterial
              color={race.par ? '#7fd4ff' : '#ffffff'}
              transparent
              opacity={0.4}
              depthWrite={false}
              side={2}
              // Both sides are one colour, so once is enough.
              forceSinglePass
            />
          </mesh>
        ))}
      </group>
    );
  }, [frame, seed]);
  if (racing && goal) {
    const ground = surface(seed, goal);
    const { x, z } = toScene(goal, frame);
    const { gates } = racing;
    const index = gates.indexOf(goal);
    const from = gates[index - 1] ?? racing.start;
    return goal.y ? (
      <mesh
        ref={gate}
        position={[x, goal.y, z]}
        rotation-y={Math.atan2(goal.x - from.x, -(goal.z - from.z))}
        raycast={() => null}
      >
        <torusGeometry args={[11, 0.9, 8, 32]} />
        <meshBasicMaterial color="#ffd83d" fog={false} />
      </mesh>
    ) : (
      <mesh ref={gate} position={[x, ground, z]} raycast={() => null}>
        <cylinderGeometry args={[8, 8, 60, 10, 1, true]} />
        <meshBasicMaterial
          color="#ffd83d"
          transparent
          opacity={0.3}
          depthWrite={false}
          side={2}
          forceSinglePass
        />
      </mesh>
    );
  }
  return fixed;
}
