import { useEffect } from 'react';
import { toWorld } from '@brick-workshop/game/frame.ts';
import { distanceTo, isBoat } from '@brick-workshop/vehicles/vehicle';
import { seaCurrent } from '../../world/places/boats.ts';
import { brickamiColumn, inland } from '../../world/map/column.ts';
import { HUB } from '../../world/map/map.ts';
import type { Run } from '../core/useRun.ts';

/** Hands swimmers back to the beach, and boats and aircraft back to the city’s own waters. */
export function useShore(run: Run) {
  const { seed, frame, walk, probe, vehicles } = run;
  // Minifigures sink. A few studs out the sea politely hands them back, harder the further they go.
  // Not off a jetty, though, nor back by a jump from one. Boats go where they like, within reason.
  useEffect(() => {
    let dry = false;
    const edge = (x: number, z: number) => {
      const at = toWorld({ x, z }, frame);
      const push = seaCurrent(at.x, at.z);
      return push && ([push[0], -push[1]] as const);
    };
    walk.current = edge;
    walk.drift = (x, z, aloft) => {
      if (aloft) return edge(x, z);
      const { x: wx, z: wz } = toWorld({ x, z }, frame);
      const walker = probe.current?.walker;
      if (walker?.x === x && walker.z === z && !vehicles.some(({ driven }) => driven)) {
        if (walker.grounded) dry = walker.y > (walk.water?.(x, z) ?? -1) + 0.4;
        // Nor while they hold on to a boat, to climb back in.
        if (dry || vehicles.some((each) => isBoat(each.kind) && distanceTo(each, x, z) < 2.5))
          return null;
      }
      const out = -inland(seed, wx, wz) - 5;
      if (out <= 0 || brickamiColumn(seed, Math.floor(wx), Math.floor(wz)).biome !== 'sea')
        return null;
      // Back up the slope of the coast, whichever way that is from here.
      const [dx, dz] = [
        inland(seed, wx + 4, wz) - inland(seed, wx - 4, wz),
        inland(seed, wx, wz + 4) - inland(seed, wx, wz - 4),
      ];
      const steep = Math.hypot(dx, dz);
      const [tx, tz] = steep > 0.5 ? [dx, dz] : [HUB.x - wx, HUB.z - wz];
      const length = Math.hypot(tx, tz) || 1;
      const speed = Math.min(40, 6 * (out / 6) ** 2);
      return [(tx / length) * speed, (-tz / length) * speed];
    };
    return () => {
      walk.drift = walk.current = null;
    };
  }, [walk, seed, frame, probe, vehicles]);
}
