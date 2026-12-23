import { useRef } from 'react';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import { LAYER, toScene, toWorld } from '@brick-workshop/game/frame.ts';
import type { Run, Now } from './useRun.ts';

/** Somewhere to come to: a spot in world studs, the brick layer it is on and the way to look there. */
export interface Destination {
  x: number;
  z: number;
  layer: number;
  yaw: number;
  /** Once there, with the lights about to come on. */
  then?: () => void;
}

/** How long it takes to get dark, in milliseconds: as long as `.hop.dusk` does. */
const DUSK = 320;
/** The longest anybody is kept in the dark for a place that will not load. */
const PATIENCE = 8000;

/** Takes the player elsewhere: it gets dark, and light again once there is somewhere to stand. */
export function usePassage(run: Run) {
  const { host, frame, walk, probe, setDark, setHops } = run;
  const leaving = useRef<{ to: Destination; at: number } | null>(null);
  const arriving = useRef<{ to: Destination; until: number } | null>(null);
  const busy = () => leaving.current !== null || arriving.current !== null;
  const go = (to: Destination) => {
    if (busy()) return;
    leaving.current = { to, at: performance.now() };
    setDark('dusk');
  };
  const placeOf = ({ x, z, layer }: Destination) => ({
    ...toScene({ x, z }, frame),
    y: layer * LAYER + 0.3,
  });
  const step = ({ walker }: Now) => {
    const now = performance.now();
    if (leaving.current) {
      // Until then they walk on, down the stairs or up.
      if (now - leaving.current.at < DUSK) return;
      const { to } = leaving.current;
      leaving.current = null;
      arriving.current = { to, until: now + PATIENCE };
      setDark(true);
      const place = placeOf(to);
      host.moveTo(place.x, place.y, place.z);
    }
    const held = arriving.current;
    if (!held) return;
    const place = placeOf(held.to);
    Object.assign(walker, { ...place, velocityY: 0 });
    const look = probe.current?.look;
    if (look) Object.assign(look, { yaw: held.to.yaw, pitch: 0 });
    const ground = walk.query({
      minX: place.x - 1,
      maxX: place.x + 1,
      minY: place.y - 1.5,
      maxY: place.y,
      minZ: place.z - 1,
      maxZ: place.z + 1,
    });
    const { x, z } = toWorld(place, frame);
    const drawn = host.isDrawn(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    if (!(ground.length && drawn) && now < held.until) return;
    arriving.current = null;
    held.to.then?.();
    setDark(false);
    setHops((count) => count + 1);
  };
  return { go, busy, step };
}
export type Passage = ReturnType<typeof usePassage>;
