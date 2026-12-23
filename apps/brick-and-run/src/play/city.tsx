import { useMemo } from 'react';
import type { MapPin } from '@brick-workshop/game/Minimap.tsx';
import { toScene } from '@brick-workshop/game/frame.ts';
import { forwardOf } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { RAMPS } from '../world/ramps.ts';
import { nearestRoad } from '../world/roads.ts';
import type { Mark } from '@brick-workshop/game/Markers.tsx';
import { CityScene } from './city/CityScene.tsx';
import { useCorners } from './city/useCorners.ts';
import { useCrowd } from './city/useCrowd.ts';
import { useFuss } from './city/useFuss.ts';
import { useRaces } from './city/useRaces.ts';
import { useShifts } from './city/useShifts.ts';
import { useStunts } from './city/useStunts.ts';
import { surface, useTown } from './city/useTown.ts';
import type { CityKept, CityDeps, Moment } from './city/useTown.ts';
import { GANGS, TURFS } from './gangs.ts';
import { RACES } from './races.ts';

/**
 * What the city gets up to by itself, and what there is to do besides jobs: races, stunt jumps, shifts
 * in an ambulance or a patrol car, gangs on their corners, and now and then somebody in a hurry. Each has
 * a hook in `city/`, given what they share (`useTown`).
 */
export function useCity(deps: CityDeps) {
  const town = useTown(deps);
  const { frame, seed, pilots, positions, kept, revision, changed, state } = town;
  const { view, goal, racing, enter, leave, stepRace, stepStarts } = useRaces(town);
  const { stepStunts } = useStunts(town);
  const { stepShift, finish } = useShifts(town);
  const { stepCorners } = useCorners(town);
  const fuss = useFuss(town);
  const { stepFuss } = fuss;
  const { frighten, scares, onScared, onBlow, specs, owns, talkTo, nameOf } = useCrowd(town, fuss);

  const step = (now: Moment, delta: number) => {
    if (state.clearIn > 0) {
      state.clearIn -= delta;
      if (now.job) state.clearIn = 0;
      else if (state.clearIn <= 0) pilots.dismiss();
    }
    stepStunts(now);
    if (state.run) stepRace(state.run, now, delta);
    else stepStarts(now, delta);
    stepShift(now, delta);
    stepCorners(now, delta);
    stepFuss(now, delta);
    // A car where people walk sends them running before it gets there.
    const { vehicle, at } = now;
    if (vehicle?.grounded && Math.abs(vehicle.speed) > 9) {
      const off = nearestRoad(at.x, at.z)?.distance ?? Infinity;
      const ahead = forwardOf(vehicle.yaw);
      const reach = Math.sign(vehicle.speed) * 9;
      if (off > 7)
        frighten(
          { x: vehicle.x + ahead.x * reach, y: vehicle.y, z: vehicle.z + ahead.z * reach },
          13,
          50,
        );
    }
  };

  const marks = (): readonly Mark[] => {
    const { run, fuss } = state;
    if (run) {
      const gate = run.race.gates[run.next];
      if (!gate) return [];
      const ground = surface(seed, gate);
      return [
        {
          ...toScene(gate, frame),
          y: gate.y ?? ground + 8,
          label: run.next + 1 === run.race.gates.length ? 'Finish' : `Gate ${run.next + 1}`,
          tone: 'goal',
        },
      ];
    }
    if (fuss?.kind === 'thief') {
      const spot = positions.get(fuss.id);
      return spot ? [{ ...spot, y: spot.y + 6.4, label: 'Pickpocket', tone: 'foe' }] : [];
    }
    const lead = fuss && pilots.part(fuss.id);
    if (!lead || lead.gone || !lead.vehicle.settled) return [];
    const { x, y, z } = lead.vehicle;
    return [{ x, y: y + 6, z, label: 'Getaway car', tone: 'foe' }];
  };

  const pins = useMemo<MapPin[]>(() => {
    const { corners } = state;
    return [
      ...RACES.map(({ start, icon, name }) => ({ ...start, icon, name, kind: 'races' })),
      ...TURFS.map(({ x, z, gang, name, id }) => ({
        x,
        z,
        kind: 'gangs',
        icon: corners.held.has(id) ? '🚩' : GANGS[gang].icon,
        name: corners.held.has(id) ? `${name} (yours)` : `${name}: ${GANGS[gang].name}`,
      })),
      ...RAMPS.filter(({ id }) => !kept.jumps[id]).map(({ x, z, name }) => ({
        x,
        z,
        kind: 'jumps',
        icon: '📐',
        name,
      })),
      ...(goal
        ? [{ x: goal.x, z: goal.z, icon: '🏁', target: true, direct: racing?.by !== 'wheels' }]
        : []),
    ];
    // `revision` stands for what is in `state` and `kept`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, kept, goal, racing, revision]);

  return {
    revision,
    step,
    finish,
    specs,
    marks,
    pins,
    scares,
    onScared,
    frighten,
    onBlow,
    /** The player has rammed the car everyone is after. */
    onHelp: (id: string) => {
      if (state.fuss?.id === id) state.fuss.helped = true;
    },
    racing: racing !== null,
    /** Whether something is going on that a job's cars, or its talk, would be in the way of. */
    busy: () => state.run !== null,
    /** Whoever the player is, they are in no state to go on. */
    stop: () => {
      if (state.run) leave(state.run.race);
      state.corners.calm();
      changed();
    },
    owns,
    talkTo,
    nameOf,
    save: (): CityKept => ({ ...kept, held: [...state.corners.held] }),
    progress: [
      { name: 'Races won', done: kept.won.length, of: RACES.length },
      { name: 'Stunt jumps', done: Object.keys(kept.jumps).length, of: RAMPS.length },
      { name: 'Corners held', done: state.corners.held.size, of: TURFS.length },
    ],
    scene: <CityScene frame={frame} seed={seed} racing={racing} goal={goal} />,
    overlay: view.title ? (
      <>
        <div className="job-card plain" role="status">
          <span aria-hidden>{view.icon}</span>
          <div>
            <small>{view.title}</small>
            <strong>{view.line}</strong>
            <em>{view.note}</em>
          </div>
        </div>
        {view.count && (
          <div key={view.count} className="countdown" role="status">
            {view.count}
          </div>
        )}
      </>
    ) : null,
    /** For the console: what is going on, and a way to stir it. */
    dev: {
      state,
      kept,
      enter: (id: string, vehicle: Vehicle) =>
        enter(
          RACES.find((race) => race.id === id)!,
          vehicle,
        ),
    },
  };
}
export type City = ReturnType<typeof useCity>;
