import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { CAB_PAINT, HENCHMAN, HUB, START } from '../../world/map/map.ts';
import type { Job } from '../jobs/jobs.ts';
import { STORY } from '../jobs/story.ts';
import type { Point, Scene, Shot } from './cutscene.ts';

/** Brick & Run's cut scenes: how it begins, how it ends, and a bow after every job of the story. */

/** Every colour there is, and not one of them sorted. */
export const CONFETTI = [1, 2, 4, 5, 14, 15, 25, 27, 29, 226, 272, 320, 322, 323, 378] as const;

/** Max Clearance: a suit the colour of a sale. */
export const MAX_CLEARANCE: MinifigOutfit = {
  head: '3626bp04',
  skin: 14,
  torso: 5,
  arms: 5,
  hips: 15,
  legs: 15,
  headgear: { part: '3878', color: 5 },
};

const CITY = 4.8;
const from = (job: string) => STORY.find(({ id }) => id === job)!.giver;
const PENNY = from('surveyor');
const MAX = { who: 'Max Clearance', voice: 'low' } as const;
const COURT = { x: 1048, z: 1443 };
const BEACH = { x: 200, z: 1250 };
const BRIDGE = { x: 1116, z: 340 };
const MARINA = { x: START.x, z: START.z };
const on = (x: number, z: number, y = CITY): Point => [x, y, z];

export const INTRO: Scene = {
  id: 'intro',
  shots: [
    {
      at: MARINA,
      seconds: 5.5,
      time: 0.4,
      lens: 50,
      from: { eye: [HUB.x - 14, 15, HUB.z + 34], look: [HUB.x + 100, 24, HUB.z + 4] },
      to: { eye: [HUB.x + 8, 30, HUB.z + 8], look: [HUB.x + 110, 28, HUB.z - 8] },
      place: 'Brickami',
      lines: [
        {
          who: 'Radio Clutch',
          voice: 'low',
          at: 0.6,
          text: 'Good morning, Brickami! The sun is out. Nobody has found the switch.',
        },
      ],
    },
    {
      at: BRIDGE,
      seconds: 5,
      time: 0.42,
      lens: 50,
      from: { eye: [1150, 14, 392], look: [1120, 20, 328] },
      to: { eye: [1096, 22, 388], look: [1100, 20, 328] },
      train: 1158,
      place: 'The Rail Deal',
      lines: [
        {
          who: 'Radio Clutch',
          voice: 'low',
          at: 0.3,
          text: 'The metro is running on time. It has little choice: it clicks to the rails.',
        },
      ],
    },
    {
      at: BEACH,
      seconds: 5,
      time: 0.36,
      lens: 50,
      from: { eye: [126, 12, 1286], look: [200, 13, 1222] },
      to: { eye: [122, 20, 1254], look: [200, 13, 1206] },
      place: 'Stud Beach',
      lines: [
        {
          who: 'Radio Clutch',
          voice: 'low',
          at: 0.3,
          text: 'Hotels are fully booked, by people who cannot sit on the beach. No knees.',
        },
      ],
    },
    {
      at: COURT,
      seconds: 5.5,
      time: 0.42,
      lens: 42,
      from: { eye: [1076, 11, 1438], look: [1048, 12, 1470] },
      to: { eye: [1062, 9, 1447], look: [1048, 9, 1466] },
      place: 'Bricksby Manor, on Loop Key',
      actors: [
        { id: 'max', outfit: MAX_CLEARANCE, from: on(1048, 1464), face: on(1048, 1400) },
        { id: 'hench0', outfit: HENCHMAN, from: on(1043, 1466), face: on(1048, 1400) },
        { id: 'hench1', outfit: HENCHMAN, from: on(1053, 1466), face: on(1048, 1400) },
      ],
      props: [
        { kind: 'tag', at: on(1038, 1458), face: on(1050, 1430), text: '2 for 1' },
        { kind: 'tag', at: on(1065, 1469), face: on(1050, 1430), text: 'AS SEEN' },
      ],
      lines: [
        {
          ...MAX,
          at: 0.4,
          text: 'Look at this city. Red beside blue. Green on TOP of yellow. Anyone could trip over it.',
        },
      ],
    },
    {
      at: COURT,
      seconds: 5.5,
      time: 0.42,
      lens: 38,
      from: { eye: [1052, 9.6, 1454], look: [1048.4, 8.4, 1464] },
      to: { eye: [1049.6, 9.2, 1456.4], look: [1048.2, 8.6, 1464] },
      actors: [
        { id: 'max', outfit: MAX_CLEARANCE, from: on(1048, 1464), face: on(1050, 1452) },
        { id: 'hench0', outfit: HENCHMAN, from: on(1043, 1466), face: on(1048, 1464) },
        {
          id: 'hench1',
          outfit: HENCHMAN,
          from: on(1053, 1466),
          face: on(1048, 1464),
          does: 'wave',
        },
      ],
      lines: [
        {
          ...MAX,
          at: 0.2,
          text: 'Take it apart. All of it. Sort it by colour, and put it back in the box.',
        },
      ],
    },
    {
      seconds: 7,
      home: true,
      lens: 50,
      from: {
        eye: [START.x - 11, 12, START.z + 19],
        look: [START.x - 1, 7, START.z],
      },
      place: 'Grand Stud Avenue',
      extras: [
        {
          id: 'actor0',
          kind: 'car',
          paint: CAB_PAINT,
          from: on(START.x + 1, START.z + 12.3),
          to: on(START.x + 90, START.z + 12.3),
          at: 0.8,
        },
      ],
      lines: [
        {
          who: `${PENNY.name}, by phone`,
          voice: PENNY.voice,
          at: 0.4,
          text: 'You are the new driver? Good. I am the star on your map. Come and find me, before we are all in trays.',
        },
      ],
    },
  ],
};

/** The others Max crossed, along the marina. */
const CROWD = [
  { id: 'penny', giver: PENNY, z: 1179 },
  { id: 'bill', giver: from('fragile'), z: 1183 },
  { id: 'polly', giver: from('safe'), z: 1175 },
  { id: 'mike', giver: from('airtime'), z: 1187 },
] as const;

const crowd = (x: number, face: Point): Shot['actors'] =>
  CROWD.map(({ id, giver, z }, i) => ({
    id,
    outfit: giver.outfit,
    from: on(x + (i % 2) * 1.5, z),
    face,
    does: 'cheer',
  }));

/** The end, with `left` still to do in the city. */
export const ending = (left: string): Scene => ({
  id: 'ending',
  grace: 0.6,
  shots: [
    {
      at: MARINA,
      seconds: 6.5,
      time: 0.7,
      lens: 45,
      from: { eye: [1366, 10, 1192], look: [1387, 8, 1181] },
      to: { eye: [1371, 8.5, 1184], look: [1387, 8.4, 1181] },
      place: 'Snapped-On Marina',
      actors: crowd(1387, on(1366, 1181)),
      cues: [
        {
          at: 0.5,
          every: 1.1,
          run: ({ burst, sound }) => {
            // Behind them and beside them: not in their faces.
            for (const z of [1171, 1177, 1185, 1191]) burst(on(1392, z), CONFETTI, 0.8);
            sound('place');
          },
        },
      ],
      lines: [
        {
          who: PENNY.name,
          voice: PENNY.voice,
          at: 0.4,
          text: 'Step one: “Build whatever you like.” That is all it says. That is all it ever said.',
        },
      ],
    },
    {
      at: COURT,
      seconds: 5.5,
      time: 0.72,
      lens: 40,
      from: { eye: [1058, 11, 1446], look: [1048, 8, 1462] },
      to: { eye: [1057, 10, 1449], look: [1048, 8, 1462] },
      place: 'Bricksby Manor',
      actors: [
        {
          id: 'max',
          outfit: MAX_CLEARANCE,
          from: on(1048, 1462, CITY + 0.2),
          face: on(1053, 1448),
        },
        { id: 'hench0', outfit: HENCHMAN, from: on(1042, 1464), to: on(1026, 1452) },
      ],
      props: [
        {
          kind: 'box',
          at: on(1048, 1462),
          face: on(1053, 1448),
          text: 'MAX CLEARANCE',
          shuts: 99,
        },
      ],
      lines: [
        {
          ...MAX,
          at: 0.4,
          text: 'You cannot leave it like this. It is all MIXED. People will just… build things.',
        },
      ],
    },
    {
      at: COURT,
      seconds: 5,
      time: 0.72,
      lens: 40,
      from: { eye: [1055, 9, 1451.5], look: [1048, 7.6, 1462] },
      to: { eye: [1057, 9.8, 1450], look: [1048, 7.6, 1462] },
      actors: [
        {
          id: 'max',
          outfit: MAX_CLEARANCE,
          from: on(1048, 1462, CITY + 0.2),
          face: on(1053, 1448),
          ducks: 2.3,
        },
      ],
      props: [
        {
          kind: 'box',
          at: on(1048, 1462),
          face: on(1053, 1448),
          text: 'MAX CLEARANCE',
          shuts: 2.6,
        },
      ],
      cues: [{ at: 3.1, run: ({ sound }) => sound('clang') }],
      lines: [
        { ...MAX, at: 0.1, text: 'Fine. I will be in my room.' },
        { who: PENNY.name, voice: PENNY.voice, at: 3.2, text: 'Mint condition. Do not open.' },
      ],
    },
    {
      at: MARINA,
      seconds: 9.5,
      time: 0.735,
      lens: 55,
      from: { eye: [HUB.x + 40, 14, HUB.z + 10], look: [HUB.x + 130, 30, HUB.z - 6] },
      to: { eye: [HUB.x - 4, 40, HUB.z + 30], look: [HUB.x + 130, 34, HUB.z - 6] },
      title: {
        text: 'The End',
        under: 'Some assembly still required',
        credits: [
          'Directed by: whoever had the instructions',
          'Stunts: one minifigure, several times',
          'Head of legs: the legs department',
          'Catering: Stud Muffins (inedible)',
          'No bricks were sorted in the making of this game',
        ],
      },
    },
    {
      seconds: 5.5,
      home: true,
      orbit: { from: 2.4, to: 0.6, far: 12 },
      place: 'Brickami, still in one piece',
      lines: [{ who: `${PENNY.name}, by phone`, voice: PENNY.voice, at: 0.3, text: left }],
    },
  ],
});

/** A bow after a job of the story: long enough to read what the giver has to say about it. */
export const bow = (job: Job): Scene => ({
  id: job.id,
  grace: 0.6,
  shots: [
    {
      seconds: Math.max(4.5, Math.min(6, 2.4 + job.thanks.length / 28)),
      orbit: { from: 2.3, to: 3.7, far: 9 },
      lens: 55,
      cues: [
        {
          at: 0.2,
          run: ({ here: [x, y, z], burst }) => {
            for (const [dx, dz] of [
              [4, 0],
              [-4, 0],
              [0, 4],
              [0, -4],
            ] as const)
              // prettier-ignore
              burst([x + dx, y, z + dz], CONFETTI.slice(0, 7), 0.6);
          },
        },
      ],
      title: { text: job.name, under: `Done · ${job.pay.toLocaleString('en')} studs` },
      lines: [{ who: job.giver.name, voice: job.giver.voice, at: 0.3, text: job.thanks }],
    },
  ],
});
