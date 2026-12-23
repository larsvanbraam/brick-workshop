import { useEffect } from 'react';
import type { City } from '../city/city.tsx';
import { INTRO, bow, ending } from '../cutscenes/scenes.ts';
import { STORY } from '../jobs/story.ts';
import { everything, weaponById } from '../fights/weapons.ts';
import type { WeatherKind } from '../weather/weather.ts';
import { leftToDo } from './kept.ts';
import type { Hands } from '../fights/useHands.ts';
import type { Jobs } from '../jobs/useJobs.ts';
import { useLatest } from './useRun.ts';
import type { Run } from './useRun.ts';

/** In development, the console can stir things up: `brickAndRun.live.current.heat.points = 9`. */
export function useConsole(
  run: Run,
  { carry, find }: Hands,
  { talkTo }: Jobs,
  cityRef: { current: City },
) {
  const {
    host,
    walk,
    probe,
    vehicles,
    buildings,
    positions,
    damage,
    events,
    climate,
    live,
    cut,
    director,
    pilots,
    earn,
    pocket,
  } = run;
  const talkRef = useLatest(talkTo);
  const findRef = useLatest(find);
  useEffect(() => {
    if (!import.meta.env.DEV && import.meta.env.MODE !== 'bench') return;
    Object.assign(window, {
      brickAndRun: {
        clock: host.clock,
        /** `weather('storm')` holds it, `weather(null)` lets it go; true skips the easing. */
        weather: (kind: WeatherKind | null, atOnce?: boolean) => climate.force(kind, atOnce),
        walk,
        pieces: host.piecesIn,
        live,
        pilots,
        vehicles,
        probe,
        damage,
        /** Runs something into a vehicle at a closing speed, at a spot in the scene. */
        bump: (id: string, closing: number, at: { x: number; z: number }) => {
          const [hit, by] = [id, 'skyhook'].map((each) => vehicles.find((v) => v.id === each)!);
          events.current.onBump(hit!, at, closing, by!, false);
        },
        people: positions,
        find: (id: string) => findRef.current(weaponById(id)!),
        /** Studs in the pocket. */
        rich: (amount = 10_000) => earn(amount),
        buildings,
        /** What stands near a spot, by the start of its pieces' IDs. */
        near: (x: number, z: number, start: string) =>
          host
            .piecesIn({ minX: x - 14, maxX: x + 14, minZ: z - 14, maxZ: z + 14 })
            .filter(({ id }) => id.startsWith(start)).length,
        /** Bricks too. */
        bricks: (amount = 500) => pocket(amount),
        /** Every weapon, full. */
        arm: () => carry(everything()),
        wield: (id: string) => carry(live.current.carried, id),
        talk: (id: string) => talkRef.current(id),
        /** Races, jumps, corners, shifts and whatever is happening in the street. */
        city: () => cityRef.current.dev,
        /** The cut scene that is on. */
        cut,
        /** Shows a cut scene: `intro`, `ending`, or a story job's by its ID. */
        scene: (id: string) => {
          const job = STORY.find((each) => each.id === id);
          director.play(id === 'intro' ? INTRO : job ? bow(job) : ending(leftToDo(live.current)));
        },
      },
    });
  }, [pilots, vehicles, probe, damage, positions, host.clock]);
}
