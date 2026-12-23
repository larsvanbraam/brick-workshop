import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { PLATE_HEIGHT, getWorldBounds } from '@brick-workshop/engine';
import { raise } from './build.ts';
import type { Blueprint, Lot } from './build.ts';

/** What is about to be built, see-through: green where it can go and red where it cannot. */

const MOST = 200;

export interface Planned {
  blueprint: Blueprint;
  lot: Lot;
  /** Whether there are bricks enough. */
  afford: boolean;
}

export function Ghost({ plan, frame }: { plan: { current: Planned | null }; frame: number }) {
  // Kept as long as the page is open, like the street lights.
  const mesh = useMemo(() => {
    const made = new InstancedMesh(
      new BoxGeometry(),
      new MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }),
      MOST,
    );
    made.frustumCulled = false;
    made.count = 0;
    made.raycast = () => {};
    return made;
  }, []);
  const seen = useMemo(
    () => ({ key: '', matrix: new Matrix4(), at: new Vector3(), size: new Vector3() }),
    [],
  );
  useFrame(() => {
    const planned = plan.current;
    if (!planned) {
      mesh.count = 0;
      seen.key = '';
      return;
    }
    const { blueprint, lot, afford } = planned;
    (mesh.material as MeshBasicMaterial).color.set(lot.no || !afford ? '#ff5a45' : '#6dff9c');
    const key = [blueprint.id, lot.x, lot.y, lot.z, lot.quarters].join();
    if (key === seen.key) return;
    seen.key = key;
    const pieces = raise(blueprint, lot, 0).slice(0, MOST);
    pieces.forEach((piece, index) => {
      const { minX, maxX, minY, maxY, minZ, maxZ } = getWorldBounds(piece);
      seen.size.set(maxX - minX - 0.06, (maxY - minY) * PLATE_HEIGHT - 0.04, maxZ - minZ - 0.06);
      seen.at.set(
        (minX + maxX) / 2 - frame / 2,
        ((minY + maxY) / 2) * PLATE_HEIGHT,
        frame / 2 - (minZ + maxZ) / 2,
      );
      seen.matrix.makeScale(seen.size.x, seen.size.y, seen.size.z).setPosition(seen.at);
      mesh.setMatrixAt(index, seen.matrix);
    });
    mesh.count = pieces.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
