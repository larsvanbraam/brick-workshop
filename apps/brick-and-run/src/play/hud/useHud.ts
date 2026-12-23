import { useState } from 'react';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { METRO_STOPS } from '../../world/map/map.ts';
import type { Planned } from '../building/Ghost.tsx';
import { SEPARATE_SECONDS, heatLevel } from '../police/heat.ts';
import type { Lead } from '../jobs/jobs.ts';
import { CLOSE_ENOUGH, middleOfTrain, nearestStop, nextStop } from '../metro/metro.ts';
import { tailing } from '../jobs/stage.ts';
import type { Run, Now } from '../core/useRun.ts';

/** What a train's driver has to know: which stop is next, and how far. */
function lineTo(train: Vehicle) {
  const middle = middleOfTrain(train);
  const { index, off } = nearestStop(middle);
  if (off < CLOSE_ENOUGH) return METRO_STOPS[index]!.name;
  const next = nextStop(middle);
  const studs = Math.round(next.studs / 10) * 10;
  return `Next stop: ${METRO_STOPS[next.index]!.name}, ${studs} studs`;
}

/** What the display shows, worked out every frame and only passed on when it reads differently. */
export function useHud(run: Run) {
  const { damage, live } = run;
  const [hud, setHud] = useState({
    level: 0,
    held: 0,
    cooling: false,
    left: null as number | null,
    wear: 0,
    burning: false,
    health: 1,
    armor: 0,
    till: 0,
    no: '',
    meter: 0,
    line: '',
    away: '',
  });
  /** Where the car a job is about is, for the map, and which of a job's guards are in pieces. */
  const step = (now: Now, planned: Planned | null, lead: Lead | null) => {
    const { at, vehicle } = now;
    const state = live.current;
    const next = {
      level: heatLevel(state.heat),
      held: Math.round((state.heat.held / SEPARATE_SECONDS) * 10) / 10,
      cooling: heatLevel(state.heat) > 0 && state.heat.hidden > 1,
      left: state.active?.progress.left == null ? null : Math.ceil(state.active.progress.left),
      wear: vehicle ? Math.round(damage.level(vehicle.id) * 20) / 20 : 0,
      health: Math.ceil(state.health.left * 20) / 20,
      armor: Math.ceil(state.armor * 20) / 20,
      meter: Math.round((state.active?.progress.meter ?? 0) * 40) / 40,
      line: vehicle?.kind === 'metro' ? lineTo(vehicle) : '',
      away:
        lead && state.active?.job.steps[state.active.progress.step]?.kind === 'tail'
          ? tailing(Math.hypot(lead.x - at.x, lead.z - at.z))
          : '',
      no: planned
        ? planned.afford
          ? (planned.lot.no ?? '')
          : 'Smash something for more bricks'
        : '',
      till: Math.floor(state.tills.get(state.counter?.id ?? '') ?? 0),
      burning: vehicle ? damage.burning(vehicle.id) : false,
    };
    setHud((now) =>
      now.level === next.level &&
      now.held === next.held &&
      now.cooling === next.cooling &&
      now.left === next.left &&
      now.wear === next.wear &&
      now.burning === next.burning &&
      now.health === next.health &&
      now.armor === next.armor &&
      now.till === next.till &&
      now.meter === next.meter &&
      now.line === next.line &&
      now.away === next.away &&
      now.no === next.no
        ? now
        : next,
    );
  };

  return { hud, step };
}
export type HudState = ReturnType<typeof useHud>;
