import { useEffect, useRef, useState } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import { LAYER, toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { CITY_LAYER, METRO_STOPS } from '../../world/map/map.ts';
import { PLATFORM, STOPS, isUnder } from '../../world/metro/under.ts';
import type { Place } from '../wrecks/damage.ts';
import type { Spot } from '../jobs/jobs.ts';
import {
  CLOSE_ENOUGH,
  Conductor,
  SCENIC,
  STOP_PAY,
  middleOfTrain,
  nearestStop,
  platform,
  street,
  throughStairs,
  waitingAt,
} from './metro.ts';
import type { Report } from '../radio/useRadio.tsx';
import type { Run, Now } from '../core/useRun.ts';

/** The metro: its stairs, tickets and trains, and the dark in between. */
export function useMetro(run: Run, report: Report) {
  const { host, frame, walk, probe, vehicles, setHops, setDark, live, earn, show, turnTo } = run;
  const [below, setBelow] = useState(false);
  const [conductor] = useState(
    () => new Conductor(vehicles.find((vehicle) => vehicle.kind === 'metro')!),
  );
  useEffect(() => {
    const train = vehicles.find((vehicle) => vehicle.kind === 'metro');
    if (!train) return;
    train.pilot = (_, delta) => conductor.step(walk, delta);
    return () => {
      delete train.pilot;
    };
  }, [vehicles, conductor, walk]);
  /** Takes the player to a stop: its platform, or the street over it. */
  const travel = (stop: number, to: 'street' | 'platform') => {
    const { name, square } = METRO_STOPS[stop]!;
    const at = toScene(to === 'street' ? street(square) : platform(stop), frame);
    const layer = to === 'street' ? CITY_LAYER : PLATFORM;
    host.moveTo(at.x, layer * LAYER + 0.3, at.z);
    const look = probe.current?.look;
    // Out of the stairs, facing the street; or the track, from the platform.
    if (look) look.yaw = to === 'platform' && STOPS[stop]!.out > 0 ? Math.PI : 0;
    arriving.current = {
      ...at,
      y: layer * LAYER + 0.3,
      until: performance.now() + 8000,
    };
    setDark(true);
    turnTo(null);
    show({
      title: name,
      text:
        to === 'street'
          ? 'Please take your legs with you.'
          : 'Here comes the train. Get in and drive it: that is free.',
      tone: 'good',
    });
  };
  /** Where the player is held, in the dark, until the ground there has loaded. */
  const arriving = useRef<(Place & { until: number }) | null>(null);
  /** The train the player drives, on its way between the tunnels and the bridge, and where it was. */
  const crossing = useRef<{ speed: number; distance: number; from: number } | null>(null);
  const lastTrain = useRef<Spot | null>(null);
  /** The stop a train was last brought to a halt at, and paid for. */
  const served = useRef<number | null>(null);
  /** Stairs lead down and up, trains come when called, and stopping one well pays. */
  const step = (now: Now) => {
    const { walker, at, vehicle, speed } = now;
    const state = live.current;
    const under = isUnder(at.z);
    if (under !== below) setBelow(under);
    const held = arriving.current;
    if (held) {
      Object.assign(walker, { x: held.x, y: held.y, z: held.z, velocityY: 0 });
      const ground = walk.query({
        minX: held.x - 1,
        maxX: held.x + 1,
        minY: held.y - 1.5,
        maxY: held.y,
        minZ: held.z - 1,
        maxZ: held.z + 1,
      });
      const { x, z } = toWorld(held, frame);
      const drawn = host.isDrawn(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
      if ((ground.length && drawn) || performance.now() > held.until) {
        arriving.current = null;
        setDark(false);
        setHops((count) => count + 1);
      }
    } else if (!vehicle) {
      const through = throughStairs(at);
      if (through) travel(through.stop, through.to);
    }
    const waiting = vehicle ? null : waitingAt(at);
    if (waiting === null) conductor.forget();
    else conductor.call(waiting);
    const { current: change } = crossing;
    if (vehicle?.kind === 'metro') {
      // Between the tunnels and the bridge the train is somewhere else from one moment to the next. It
      // waits there in the dark until there is something to see.
      const { train, path } = vehicle.rail!;
      const last = lastTrain.current;
      if (last && !change && Math.hypot(last.x - vehicle.x, last.z - vehicle.z) > 200) {
        crossing.current = {
          speed: train.speed,
          distance: train.distance,
          from: performance.now(),
        };
        setDark(true);
      } else if (change) {
        const ahead = Math.sign(change.speed) || 1;
        // What is nearest, and on both sides of the line: the rest has its far look by then.
        const loaded = [0, 26].every((studs) => {
          const rail = path.pointAt(change.distance + ahead * studs);
          const { x, z } = toWorld(rail, frame);
          return [-24, 0, 24].every((side) =>
            host.isDrawn(chunkKey(Math.floor(x / CHUNK), Math.floor((z + side) / CHUNK))),
          );
        });
        const waited = performance.now() - change.from;
        const over = (loaded && waited > 600) || waited > 4500;
        train.distance = change.distance;
        train.speed = over ? change.speed : 0;
        if (over) {
          crossing.current = null;
          setDark(false);
          setHops((count) => count + 1);
        }
      }
      // In the open it takes it easy: there is something to see, and it has to be there in time.
      if (!isUnder(at.z) && !crossing.current)
        train.speed = Math.max(-SCENIC, Math.min(SCENIC, train.speed));
      lastTrain.current = { x: vehicle.x, z: vehicle.z };
      const stop = nearestStop(middleOfTrain(vehicle));
      if (Math.abs(speed) > 3) {
        if (stop.off > 40) served.current = null;
      } else if (
        Math.abs(speed) < 0.3 &&
        stop.off < CLOSE_ENOUGH &&
        served.current !== stop.index
      ) {
        // Where the player got in does not count.
        if (served.current !== null || state.rides) {
          report('metro');
          earn(STOP_PAY);
          chime('done');
          show({
            title: METRO_STOPS[stop.index]!.name,
            text: `${STOP_PAY} studs. Nobody fell over, mostly because nobody can sit.`,
            tone: 'good',
          });
        }
        served.current = stop.index;
      }
      if (Math.abs(speed) > 3) state.rides = true;
    } else {
      lastTrain.current = null;
      if (change) {
        crossing.current = null;
        setDark(false);
      }
      state.rides = false;
      served.current = null;
    }
  };

  return { below, travel, step };
}
export type Metro = ReturnType<typeof useMetro>;
