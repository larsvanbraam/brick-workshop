import { useCallback, useEffect, useRef } from 'react';
import { PLATE_HEIGHT, getWorldBounds } from '@brick-workshop/engine';
import { chime } from '@brick-workshop/game/chime.ts';
import { brickamiStructuresIn } from '../../world/city/structures.ts';
import type { Planned } from './Ghost.tsx';
import { BLUEPRINTS, MOST_KEPT, lotFor } from './build.ts';
import type { Run, Now } from '../core/useRun.ts';

/** Building with what was smashed: what is drawn up, where it goes and what stays. */
export function useBuilding(run: Run) {
  const { host, seed, probe, setDrawing, buildings, live, pilots, show, pocket } = run;
  const planned = useRef<Planned | null>(null);
  const drawUp = (next: number | null) => {
    live.current.drawing = next;
    setDrawing(next);
  };
  const standing = useCallback((chunk: string) => buildings.inChunk(chunk), [buildings]);
  useEffect(() => {
    pilots.built = [...buildings.walls()];
  }, [pilots, buildings]);
  /** Builds what is drawn up, if there is room and there are bricks for it. */
  const build = () => {
    const plan = planned.current;
    if (!plan || plan.lot.no || !plan.afford) return chime('place');
    const { x, z, width, depth } = plan.lot;
    // Where something was knocked down it will be back, and there is no room for both.
    const taken = brickamiStructuresIn(seed, x, z, x + width, z + depth).length > 0;
    const full = buildings.kept >= MOST_KEPT;
    const raised = buildings.pieces(buildings.add(plan.blueprint, plan.lot, !taken && !full));
    host.place(raised);
    pocket(-raised.length);
    pilots.built = [...buildings.walls()];
    if (taken || full)
      show({
        title: 'Not for keeps',
        text: taken
          ? 'Somebody will rebuild what stood here, and yours will have to go.'
          : `${MOST_KEPT} buildings is all the city will put up with. Knock one down first.`,
        tone: 'bad',
      });
    chime('all');
  };
  /** What is drawn up goes a step ahead of the player, wherever they look. */
  const step = (now: Now) => {
    const { walker, at, vehicle } = now;
    const state = live.current;
    if (vehicle && state.drawing !== null) drawUp(null);
    const blueprint = state.drawing === null ? undefined : BLUEPRINTS[state.drawing];
    const yaw = probe.current?.look.yaw ?? 0;
    planned.current = blueprint
      ? {
          blueprint,
          afford: state.bricks >= blueprint.pieces.length,
          lot: lotFor(
            blueprint,
            { ...at, y: walker.y / PLATE_HEIGHT },
            // The scene runs z the other way.
            { dx: -Math.sin(yaw), dz: Math.cos(yaw) },
            (box) => host.piecesIn(box).map((brick) => getWorldBounds(brick)),
          ),
        }
      : null;
    buildings.leave(at, 240);
  };

  return { planned, drawUp, standing, build, step };
}
export type Building = ReturnType<typeof useBuilding>;
