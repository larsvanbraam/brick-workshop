import { useCallback } from 'react';
import { voiceFor } from '@brick-workshop/audio/voice';
import { chime } from '@brick-workshop/game/chime.ts';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import type { PeopleContext } from '@brick-workshop/game/extension.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { wanderRules } from '@brick-workshop/game/npcs.ts';
import type { Scare, WandererSpec } from '@brick-workshop/npc/wanderers';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { CREW, GANGS, TURF, TURFS, memberId, standsOf } from './gangs.ts';
import { wears } from '../jobs/jobs.ts';
import type { Spot, Step } from '../jobs/jobs.ts';
import { THIEF } from './useFuss.ts';
import type { FussState } from './useFuss.ts';
import type { Town } from './useTown.ts';

const GANG = 'gang:';

const CREW_ID = 'crew:';

const RIDER = 'rider:';

const THIEF_PAY = 75;

/** The player's own people, in red. */
const CREW_LOOKS: readonly MinifigOutfit[] = [
  wears('3626bp02', 4, 1, '62696', 308),
  wears('3626bp03', 4, 1, '86035', 4),
];

const CREW_LINES = [
  'All quiet. Somebody tried to walk past earlier, but we let them.',
  'Your corner, boss. We have swept it. There were studs everywhere.',
] as const;

const SCREAMS = [
  'Not the face! It is printed!',
  'I am coming apart at the seams!',
  'Every brick for himself!',
  'I only bent down to pick up a hat!',
  'This never happens in the instructions!',
] as const;

/** The people in the street: who takes fright, what becomes of whoever is hit, and who stands where. */
export function useCrowd(town: Town, { endFuss }: FussState) {
  const { earn, report, show, speak, changed, state } = town;
  /** Something to run from, in scene units. */
  const frighten = (at: { x: number; y: number; z: number }, radius: number, lasts = 400) =>
    void state.scares.push({
      scare: { x: at.x, y: at.y, z: at.z, radius },
      until: performance.now() + lasts,
    });
  const scares = useCallback((): readonly Scare[] => {
    const now = performance.now();
    state.scares = state.scares.filter(({ until }) => until > now);
    return state.scares.map(({ scare }) => scare);
  }, [state]);
  const onScared = (id: string) => {
    const now = performance.now();
    if (now < state.screamed) return;
    state.screamed = now + 9000;
    const line = SCREAMS[Math.floor(Math.random() * SCREAMS.length)]!;
    speak(
      id,
      'Passer-by',
      line,
      voiceFor(id.length * 31 + Math.floor(now), Math.random() < 0.5 ? 'high' : 'low'),
    );
  };

  /** One of the city's own is hit, or comes apart. Says whether that is the end of it: no trouble. */
  const onBlow = (id: string, apart: boolean) => {
    const { corners, fuss } = state;
    if (id.startsWith(THIEF)) {
      if (!apart || fuss?.id !== id) return true;
      report('thief');
      earn(THIEF_PAY);
      chime('done');
      show({
        title: 'Caught!',
        text: `“My pocket! And it still has the lint.” ${THIEF_PAY} studs.`,
        tone: 'good',
      });
      endFuss();
      return true;
    }
    if (!id.startsWith(GANG)) return false;
    const turned = corners.provoke(id.split(':')[1]!);
    const won = apart ? corners.knock(id) : null;
    if (won) {
      const all = TURFS.every((turf) => corners.held.has(turf.id));
      report('corner', won.name);
      earn(TURF.prize + (all ? TURF.all : 0));
      chime('all');
      show({
        title: `${won.name} is yours`,
        text: all
          ? `Every corner in Brickami. ${TURF.prize + TURF.all} studs, and nobody left to argue with.`
          : `${TURF.prize} studs, and a cut of the takings whenever you come by.`,
        tone: 'good',
      });
    }
    if (turned || apart) changed();
    return true;
  };

  /** Everyone who is out because of all this. */
  const specs = (
    { terrain, buildArea, keys, isLoaded }: PeopleContext,
    steps: readonly Step[],
    from: number,
  ): WandererSpec[] => {
    const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
    const near = ({ x, z }: Spot) =>
      keys.has(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    const stand = (id: string, { x, z }: Spot, outfit: MinifigOutfit, index: number) => ({
      id,
      ...toScene({ x, z }, buildArea),
      y: terrain.column(Math.floor(x), Math.floor(z)).height * LAYER - LAYER / 2,
      look: { kind: 'minifig' as const, outfit },
      seed: 700 + index * 13,
      pace: 0.3,
      steady: true,
    });
    const { corners, fuss } = state;
    const found: WandererSpec[] = [];
    for (const turf of TURFS) {
      if (!near(turf)) continue;
      const spots = standsOf(turf);
      if (corners.held.has(turf.id)) {
        CREW_LOOKS.forEach((outfit, i) =>
          found.push({
            ...stand(`${CREW_ID}${turf.id}:${i}`, spots[i * 2]!, outfit, i),
            temper: 'friendly',
            rules: { leash: 3, canWalk },
          }),
        );
        continue;
      }
      const { outfits } = GANGS[turf.gang];
      for (let i = 0; i < CREW; i++) {
        const id = memberId(turf.id, i);
        if (corners.beaten.has(id)) continue;
        found.push({
          ...stand(id, spots[i]!, outfits[i % outfits.length]!, i),
          hostile: corners.cross === turf.id,
          temper: 'calm',
          rules: { leash: 5, canWalk },
          // Only for the one line they have.
          talks: i === 0,
        });
      }
    }
    steps.forEach(({ rider }, i) => {
      if (rider && i >= from && near(rider))
        found.push({
          ...stand(`${RIDER}${i}:${Math.round(rider.x)}`, rider, rider.outfit, i),
          temper: 'friendly',
          talks: false,
          rules: { leash: 1, canWalk },
        });
    });
    if (fuss?.outfit && near(fuss.at))
      found.push({
        ...stand(fuss.id, fuss.at, fuss.outfit, 5),
        temper: 'calm',
        pace: 0.36,
        talks: false,
        bolts: 34,
        rules: { leash: 400, canWalk },
      });
    return found;
  };

  const owns = (id: string) => [CREW_ID, GANG, THIEF, RIDER].some((kind) => id.startsWith(kind));
  const talkTo = (id: string) => {
    if (id.startsWith(CREW_ID)) {
      const index = Number(id.at(-1));
      speak(
        id,
        'One of yours',
        CREW_LINES[index % CREW_LINES.length]!,
        voiceFor(index * 77 + 5, index ? 'low' : 'high'),
      );
    } else if (id.startsWith(GANG)) {
      const turf = TURFS.find((each) => each.id === id.split(':')[1]);
      if (!turf) return;
      const gang = GANGS[turf.gang];
      speak(id, gang.name, gang.warnings[1]!, voiceFor(turf.x, gang.voice));
    }
  };
  const nameOf = (id: string) =>
    id.startsWith(CREW_ID)
      ? 'One of yours'
      : id.startsWith(GANG)
        ? GANGS[TURFS.find((turf) => turf.id === id.split(':')[1])?.gang ?? 'tiles'].name
        : null;

  return { frighten, scares, onScared, onBlow, specs, owns, talkTo, nameOf };
}
