import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { CELL } from '../../world/builds/civic.ts';
import { cornerOf } from '../../world/city/civic.ts';
import { CITY_LAYER, STATIONS } from '../../world/map/map.ts';

/** The gates of the stations' cells: they stand open but for whoever is in. */

/** How far a gate slides, and how much of the way it goes in a second. */
const [SLIDE, PACE] = [3.4, 1.6];

export function CellGates({ frame, shut }: { frame: number; shut: { current: number | null } }) {
  const { invalidate } = useThree();
  const gates = useMemo(() => {
    const { gate } = CELL;
    const high = gate.high * PLATE_HEIGHT;
    const steel = new MeshStandardMaterial({ color: '#8d9298', roughness: 0.35 });
    const bar = new CylinderGeometry(0.16, 0.16, high, 10);
    const rail = new BoxGeometry(gate.wide, 0.3, 0.36);
    return STATIONS.map((yard) => {
      const corner = cornerOf(yard);
      const { x, z } = toScene(
        { x: corner.x + gate.x + gate.wide / 2, z: corner.z + gate.z + 0.5 },
        frame,
      );
      const group = new Group();
      group.position.set(x, CITY_LAYER * LAYER, z);
      const leaf = new Group();
      for (let i = 0; i < 5; i++) {
        const mesh = new Mesh(bar, steel);
        mesh.position.set(((i + 0.5) / 5 - 0.5) * gate.wide, high / 2, 0);
        leaf.add(mesh);
      }
      for (const y of [0.4, high * 0.5, high - 0.3]) {
        const mesh = new Mesh(rail, steel);
        mesh.position.y = y;
        leaf.add(mesh);
      }
      leaf.traverse((object) => {
        object.castShadow = true;
        object.raycast = () => {};
      });
      leaf.position.x = SLIDE;
      group.add(leaf);
      return { group, leaf };
    });
  }, [frame]);
  useFrame((_, delta) => {
    gates.forEach(({ leaf }, i) => {
      const to = shut.current === i ? 0 : SLIDE;
      const off = to - leaf.position.x;
      if (!off) return;
      // It is shut on whoever wakes up behind it, and slides open.
      const step = to ? SLIDE * PACE * Math.min(delta, 0.05) : Infinity;
      leaf.position.x += Math.sign(off) * Math.min(Math.abs(off), step);
      invalidate();
    });
  });
  return gates.map(({ group }, i) => <primitive key={i} object={group} />);
}
