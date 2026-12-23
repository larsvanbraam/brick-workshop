import { useCallback, useRef } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { forwardOf } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { CITY_LAYER, STATIONS, nearestSquare } from '../../world/map/map.ts';
import { isUnder } from '../../world/metro/under.ts';
import { CELL } from '../../world/builds/civic.ts';
import { cellOf, cornerOf } from '../../world/city/civic.ts';
import type { City } from '../city/city.tsx';
import type { Passage } from '../core/usePassage.ts';
import { clank } from '../fights/impact.ts';
import type { Place } from '../wrecks/damage.ts';
import { cause, heatLevel, stepHeat } from './heat.ts';
import { SIGHT } from '../traffic/pilots.ts';
import type { Report } from '../radio/useRadio.tsx';
import { OFFICER } from '../jobs/people.ts';
import type { Run, Now } from '../core/useRun.ts';

/** How near a Separator has to be to someone standing still, in studs: a car is easier to box in. */
const CAUGHT = { driving: 19, walking: 4.5 } as const;
/** Seconds in the cell, and what its gate is called among the things one can walk into. */
const SENTENCE = 5;
const GATE = 'cell-gate';

/** The Separators’ interest in the player: trouble, those who get out and run, and being caught. */
export function usePolice(run: Run, passage: Passage, city: City, report: Report) {
  const {
    frame,
    walk,
    officers,
    setOfficers,
    positions,
    live,
    cut,
    pilots,
    earn,
    bag,
    show,
    setJob,
  } = run;
  const trouble = useCallback(
    (kind: Parameters<typeof cause>[1]) => {
      if (cut.current) return;
      const before = heatLevel(live.current.heat);
      live.current.heat = cause(live.current.heat, kind);
      if (heatLevel(live.current.heat) > before) chime('siren');
    },
    [cut, live],
  );
  const sheltered = useRef(false);
  /** Whether there is a roof over somebody's head. */
  const roofed = ({ x, y, z }: Place) =>
    walk.query({
      minX: x - 0.4,
      maxX: x + 0.4,
      minY: y + 6,
      maxY: y + 60,
      minZ: z - 0.4,
      maxZ: z + 0.4,
    }).length > 0;
  /** Whether somebody can stand at a spot: whoever would be inside a wall never comes to life. */
  const roomAt = ({ x, y, z }: Place) =>
    walk.query({
      minX: x - 0.7,
      maxX: x + 0.7,
      minY: y + 1.5,
      maxY: y + 4.5,
      minZ: z - 0.7,
      maxZ: z + 0.7,
    }).length === 0;
  /** Seconds before another Separator gets out, and how many have, for their names. */
  const footwork = useRef({ wait: 0, count: 0 });
  /** Separators get out of a patrol car that has stopped by the player, and go home again. */
  const deploy = (walker: Place, vehicle: Vehicle | null, speed: number, delta: number) => {
    const { wanted } = pilots;
    const out = officers.filter(({ id, x, z }) => {
      const spot = positions.get(id) ?? { x, z };
      return wanted > 0 && Math.hypot(spot.x - walker.x, spot.z - walker.z) < 75;
    });
    footwork.current.wait -= delta;
    const slow = !vehicle || Math.abs(speed) < 4;
    if (wanted >= 2 && slow && footwork.current.wait <= 0 && out.length < Math.min(3, wanted)) {
      const car = pilots
        .separators()
        .find((each) => each.distance < 26 && Math.abs(each.vehicle.speed) < 7)?.vehicle;
      if (car) {
        footwork.current = { wait: 1.6, count: footwork.current.count + 1 };
        const ahead = forwardOf(car.yaw);
        // On whichever side of it the player is, or the other one if there is a wall in the way.
        const side = Math.sign(-ahead.z * (walker.x - car.x) + ahead.x * (walker.z - car.z)) || 1;
        const door = [side, -side]
          .map((way) => ({ x: car.x - ahead.z * way * 4, z: car.z + ahead.x * way * 4, y: car.y }))
          .find(roomAt);
        if (door) out.push({ id: `${OFFICER}${footwork.current.count}`, ...door });
      }
    }
    if (out.length !== officers.length || out.some((each, i) => each !== officers[i]))
      setOfficers(out);
  };

  /** The station whose cell the player is locked up in, and when they are let out. */
  const shut = useRef<number | null>(null);
  const release = useRef<number | null>(null);
  const lockUp = (station: number) => {
    shut.current = station;
    release.current = performance.now() + SENTENCE * 1000;
    const corner = cornerOf(STATIONS[station]!);
    const { gate } = CELL;
    const a = toScene({ x: corner.x + gate.x, z: corner.z + gate.z }, frame);
    const b = toScene({ x: corner.x + gate.x + gate.wide, z: corner.z + gate.z + 1 }, frame);
    const foot = CITY_LAYER * LAYER;
    walk.setBoxes(GATE, [
      {
        minX: Math.min(a.x, b.x),
        maxX: Math.max(a.x, b.x),
        minY: foot,
        maxY: foot + gate.high * PLATE_HEIGHT,
        minZ: Math.min(a.z, b.z),
        maxZ: Math.max(a.z, b.z),
      },
    ]);
    chime('clang');
  };

  /** One frame on. Says whether they have the player, and how near the closest car is, in studs. */
  const step = (now: Now) => {
    const { walker, at, vehicle, speed, delta } = now;
    const state = live.current;
    const [closest] = pilots.separators();
    const near = closest?.distance ?? Infinity;
    // Whoever has got out of a patrol car, and the helicopter, which sees everything but through roofs.
    let grab = Infinity;
    for (const [id, spot] of positions)
      if (id.startsWith(OFFICER))
        grab = Math.min(grab, Math.hypot(spot.x - walker.x, spot.z - walker.z));
    const overhead = pilots.skyhook();
    if (overhead) sheltered.current = isUnder(at.z) || roofed(walker);
    const spotted =
      overhead !== null &&
      !sheltered.current &&
      Math.hypot(overhead.x - walker.x, overhead.z - walker.z) < 60;
    const result = stepHeat(state.heat, delta, {
      seen: near < SIGHT || grab < SIGHT || spotted,
      caught: vehicle
        ? near < CAUGHT.driving && Math.abs(speed) < 2.5
        : Math.min(near, grab) < CAUGHT.walking,
    });
    state.heat = result.heat;
    if (result.separated) {
      city.stop();
      report('separated');
      const { loot } = state;
      if (loot) bag(0);
      const fine = Math.round(state.studs * 0.1);
      earn(-fine);
      setJob(null);
      pilots.callOff();
      const station = STATIONS.indexOf(nearestSquare(STATIONS, at));
      passage.go({
        ...cellOf(STATIONS[station]!),
        layer: CITY_LAYER,
        yaw: 0,
        then: () => {
          lockUp(station);
          show({
            title: 'Separated!',
            text: `${loot ? `The bank has its ${loot.toLocaleString()} back. ` : ''}Put back together, mostly, for ${fine} studs. You are in for ${SENTENCE} seconds. They can only count to ${SENTENCE}.`,
            tone: 'bad',
          });
        },
      });
    }
    if (release.current && performance.now() > release.current) {
      release.current = null;
      shut.current = null;
      walk.removeGroup(GATE);
      clank(false);
      show({
        title: 'Time served',
        text: 'Good behaviour, or near enough. Mind the gate, and see you soon.',
        tone: 'good',
      });
    }
    pilots.wanted = heatLevel(state.heat);
    deploy(walker, vehicle, speed, delta);
    return { separated: result.separated, near };
  };

  return { trouble, sheltered, shut, step };
}
export type Police = ReturnType<typeof usePolice>;
