import { ESTATE } from '../../world/places/estate.ts';
import { beachCross, northCross, southCross } from '../../world/map/map.ts';
import { SUMMIT } from '../../world/places/wild.ts';
import { JOBS, corner, curb, road, wears } from './jobs.ts';
import type { Job, Spot } from './jobs.ts';

/**
 * The story of Brickami: Max Clearance has rented Bricksby Manor and means to have the whole city
 * taken apart, sorted by colour and put back in the box. Penny Plate would rather it stayed built.
 * Seven jobs, one after the other, each offered once the one before is done.
 */

const PENNY = {
  name: 'Penny Plate',
  voice: 'high',
  outfit: wears('3626bp08', 4, 272, '62696', 70),
} as const;
const MAX = 'Max Clearance';
const [BLACK, WHITE, VAN] = [0, 15, 226];

const GATE: Spot = { x: ESTATE.middle, z: 1393 };
const { court } = ESTATE;
const ringOf = (at: Spot, radius: number, count: number): Spot[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((i + 0.5) / count) * Math.PI * 2;
    return { x: at.x + Math.cos(angle) * radius, z: at.z + Math.sin(angle) * radius };
  });

export const STORY: readonly Job[] = [
  {
    id: 'surveyor',
    name: 'Price Tag',
    icon: '⭐',
    giver: { ...PENNY, ...curb(1, 176) },
    ask: [
      'You drive like the floor is covered in bricks. Good. I am Penny Plate, and I need a driver.',
      'Overnight, every street sign in the Heights got a price tag. Somebody is selling this city by the piece.',
      'Their surveyor is parked on Bricks Mortimer Boulevard. Follow him. Not too close: he has a mirror, and it is chrome.',
    ],
    steps: [
      {
        ...road(2, 180),
        text: 'Get a car, and find the surveyor on Bricks Mortimer Boulevard',
        sign: 'The surveyor is here',
        by: 'wheels',
      },
      {
        ...GATE,
        kind: 'tail',
        text: 'Follow the white car. Not too close',
        sign: 'The surveyor',
        car: { ...road(2, 190), paint: WHITE },
        call: ['Penny, by phone', 'There he goes. Hang back, and act like traffic.'],
      },
    ],
    thanks:
      'Bricksby Manor? Then it is Max Clearance. The man has never finished a build in his life. He keeps them sealed.',
    pay: 300,
  },
  {
    id: 'sorted',
    name: 'Out of Sorts',
    icon: '⭐',
    after: 'surveyor',
    giver: { ...PENNY, ...curb(1, 204) },
    ask: [
      'Max calls it the Big Sort. The whole city, taken apart and put in trays. By colour.',
      'By COLOUR. Not even by shape. The man is an animal.',
      'His courier has the plans, and leaves Windwall Works any minute. Stop that car. It will not want to stop.',
    ],
    steps: [
      { ...southCross(3, 1), text: 'Drive to Windwall Works', by: 'wheels' },
      {
        ...southCross(2, 2),
        kind: 'stop',
        text: 'Stop the black car: ram it, or shoot it to pieces',
        sign: 'The courier',
        car: { ...southCross(2, 1), paint: BLACK },
        route: [southCross(1, 2), southCross(1, 3), southCross(3, 3), southCross(3, 1)],
        call: ['Penny, by phone', 'Black car! Hit it until something important falls off.'],
      },
      {
        ...road(1, 200),
        text: 'Take the plans to Penny, without the Separators',
        clean: true,
      },
    ],
    thanks: 'Tray one: red. Tray two: slightly different red. He is starting with the hospital.',
    pay: 500,
  },
  {
    id: 'fragile',
    name: 'This Way Up',
    icon: '⭐',
    after: 'sorted',
    giver: {
      name: 'Bill Dozer',
      ...corner(southCross(3, 3), 9, 9),
      voice: 'low',
      outfit: wears('3626bp04', 25, 1, '3833', 15),
    },
    ask: [
      'Penny sent you? I run the docks. I also fall over a lot. It is the feet.',
      'Without spare hands the hospital has to close, and Max gets it for parts. I have a van full. Mostly left ones.',
      'It leaves now. His people will try to ram it. See that they do not.',
    ],
    steps: [
      {
        ...southCross(3, 2),
        text: 'Get a car and meet the van outside the works',
        by: 'wheels',
      },
      {
        ...road(2, 190),
        kind: 'guard',
        text: 'See the yellow van safely to Reassembly General',
        sign: 'The van',
        car: { ...southCross(3, 2), paint: VAN },
        ambush: [0.3, 0.55, 0.8],
        call: ['Bill, by phone', 'The van waits if you fall behind. It is very polite.'],
      },
    ],
    thanks: 'Every hand accounted for! The nurses would clap, but, well. Give them a day.',
    pay: 700,
  },
  {
    id: 'safe',
    name: 'Safe Two by Two',
    icon: '⭐',
    after: 'fragile',
    giver: {
      name: 'Polly Styrene',
      ...curb(3, 160),
      voice: 'high',
      outfit: wears('3626bp02', 15, 0, '85974', 0),
    },
    ask: [
      'Polly Styrene. I open things. Boxes, mostly. Never along the dotted line.',
      'Max keeps the deed to the city in a safe on the Boulevard. I taught you nothing, but it is only a 2 x 2.',
      'It makes a noise when it opens. Have a car ready, then lose whoever turns up.',
    ],
    steps: [
      { ...road(2, 160), text: 'Bring a getaway car to the Boulevard', by: 'wheels' },
      {
        ...curb(2, 163),
        kind: 'hold',
        hold: 12,
        text: 'Get out and crack the safe. Stay close to it',
        sign: 'The safe',
        call: ['Polly, by phone', 'Left, right, left. No, your other left. Keep turning.'],
      },
      {
        ...northCross(2, 4),
        text: 'Lose the Separators and get the deed to Last Stop Lane',
        clean: true,
        call: [MAX, 'That deed is MINT. It was never even UNFOLDED!'],
      },
    ],
    thanks:
      'One deed, one city, some assembly completed. Penny will frame it. I will not steal it.',
    pay: 1200,
  },
  {
    id: 'airtime',
    name: 'High Notes',
    icon: '⭐',
    after: 'safe',
    giver: {
      name: 'Mike Stand',
      ...corner(northCross(1, 4), 9, 9),
      voice: 'low',
      outfit: wears('3626bp03', 5, 72, '62810', 0),
    },
    ask: [
      'Mike Stand, Radio Clutch. We were going to tell the whole city about the Big Sort.',
      'Then Max put his people at our mast, up on Mount Brickmore. Now we only play the sound of bags being opened.',
      'Go up there. Remove them. Then hold the plug in until I have read the news. I read slowly.',
    ],
    steps: [
      { x: SUMMIT.x, z: SUMMIT.z + 9, text: 'Get to the top of Mount Brickmore' },
      {
        ...SUMMIT,
        kind: 'fight',
        text: "Take Max's people off the mast, and apart",
        guards: ringOf(SUMMIT, 10, 3),
        call: [MAX, 'You climbed up there? There is a ROAD. It is still for sale.'],
      },
      {
        x: SUMMIT.x,
        z: SUMMIT.z + 6,
        kind: 'hold',
        hold: 14,
        text: 'Hold the plug in while Mike reads the news',
        sign: 'The plug',
        call: [
          'Radio Clutch',
          'Good evening, Brickami. Somebody wants to put you back in the box.',
        ],
      },
    ],
    thanks: 'Everybody heard it. Two people even stopped walking into a wall.',
    pay: 1000,
  },
  {
    id: 'trays',
    name: 'Clearance Event',
    icon: '⭐',
    after: 'airtime',
    giver: { ...PENNY, ...corner(beachCross(1, 7), 9, 9) },
    ask: [
      'The city is cross, so Max is in a hurry. He has started with the beach.',
      'Two cars full of beach houses, already in trays. The pink ones are SEPARATED from the white ones.',
      'Stop them both before they reach the airport. After that it is hand luggage.',
    ],
    steps: [
      { ...beachCross(2, 7), text: 'Get a car to Hinge Street', by: 'wheels' },
      {
        ...beachCross(2, 8),
        kind: 'stop',
        seconds: 150,
        text: 'Stop the first car of trays',
        sign: 'Stolen houses',
        car: { ...beachCross(2, 9), paint: BLACK },
        route: [beachCross(3, 9), beachCross(3, 5), beachCross(2, 5), beachCross(2, 9)],
        call: ['Penny, by phone', 'That is them! Mind the houses. They are in the boot.'],
      },
      {
        ...beachCross(1, 9),
        kind: 'stop',
        seconds: 170,
        text: 'Now the second, and it is quicker',
        sign: 'More stolen houses',
        car: { ...beachCross(1, 9), paint: BLACK, kind: 'racecar' },
        route: [beachCross(0, 9), beachCross(0, 4), beachCross(3, 4), beachCross(3, 9)],
        call: [MAX, 'Those were ALPHABETICAL! Alphabetical by COLOUR!'],
      },
    ],
    thanks:
      'Trays all over Ocean Stud Drive, and everybody helping themselves. Now for the man himself.',
    pay: 1500,
  },
  {
    id: 'unboxing',
    name: 'The Big Unboxing',
    icon: '⭐',
    after: 'trays',
    giver: { ...PENNY, ...curb(0, 184) },
    ask: [
      'This is it. Max is at the manor, packing. He is taking the instructions for the whole city with him.',
      'Without those, one good earthquake and we are a car park. A grey one.',
      'Bring something heavy. When he runs, do not let him reach the end of the road. There is no last page.',
    ],
    steps: [
      { ...GATE, text: 'Go to Bricksby Manor, on Loop Key' },
      {
        x: court.x,
        z: court.z,
        kind: 'fight',
        text: "Take Max's people apart",
        guards: ringOf(court, 16, 6),
        call: [MAX, 'You are standing on my LAWN. That lawn has never been PLAYED with!'],
      },
      {
        ...GATE,
        kind: 'stop',
        text: 'Max is getting away! Stop his car',
        sign: 'Max',
        car: { ...GATE, paint: 5, kind: 'racecar' },
        route: [
          beachCross(0, 9),
          beachCross(3, 9),
          beachCross(3, 6),
          beachCross(0, 7),
          beachCross(0, 9),
          GATE,
        ],
        call: [MAX, 'You will never build this city without me! I have the BAGS!'],
      },
      {
        ...road(0, 180),
        text: 'Bring the instructions home to the marina',
        call: [MAX, 'Fine. FINE. I will be in my room. It is still in the box.'],
      },
    ],
    thanks: 'Step one: "Build whatever you like." That is all it says. That is all it ever said.',
    pay: 5000,
  },
];

/** The last of them, which wins the manor. */
export const FINALE = 'unboxing';
export const MANOR = 'house3';

const ALL: readonly Job[] = [...STORY, ...JOBS];
export const jobById = (id: string) => ALL.find((job) => job.id === id) ?? null;

/** The jobs to be had, with these done: every errand, and the next of the story. */
export const jobsOpen = (done: ReadonlySet<string>): Job[] =>
  ALL.filter(({ id, after }) => !isStory(id) || (!done.has(id) && (!after || done.has(after))));

export const isStory = (id: string) => STORY.some((job) => job.id === id);
