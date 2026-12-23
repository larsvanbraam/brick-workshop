import type { Genre } from '@brick-workshop/audio/band';
import { writeProgram } from '@brick-workshop/audio/program';
import type { Program } from '@brick-workshop/audio/program';
import { voiceFor } from '@brick-workshop/audio/voice';
import type { VoiceTraits } from '@brick-workshop/audio/voice';
import type { VehicleKind } from '@brick-workshop/vehicles/vehicle';
import type { WeatherKind } from '../weather/weather.ts';

/**
 * What is on the air in Brickami: five stations with music of their own and one that only talks. All
 * of the songs, bands and products are made up, and so is most of the news.
 */

export interface Line {
  who: string;
  voice: VoiceTraits;
  text: string;
}

export interface Station {
  id: string;
  name: string;
  /** On the dial. */
  at: string;
  genre: Genre;
  host: Omit<Line, 'text'>;
  /** What the host says between songs. */
  chatter: readonly string[];
  program: Program;
  /** Nothing but talk: every break is a call or an advertisement. */
  talks?: boolean;
}

/** Seconds of talk between songs, and on the station that does little else. */
export const TALK = { music: 13, talk: 27 } as const;
/** How long a line takes to be said, with a breath after it. */
export const saying = (text: string) => 1.2 + text.length * 0.066;

const SYNTHWAVE: Genre = {
  loud: 1.15,
  tempo: [104, 116],
  swing: 0,
  minor: true,
  tones: 3,
  verses: [
    [0, 5, 2, 6],
    [0, 3, 5, 6],
  ],
  choruses: [
    [5, 6, 0, 0],
    [3, 5, 0, 6],
  ],
  drums: { kick: 'X...x...X...x...', snare: '....X.......X...', hat: 'o.x.o.x.o.x.o.x.' },
  bass: ['1.1.1.1.1.1.8.1.', '1.1.1.8.1.1.5.8.'],
  comp: ['x---------------', 'x-------x-------'],
  busy: 0.4,
  patches: { bass: 'synthBass', comp: 'strings', lead: 'neon' },
};
const SALSA: Genre = {
  tempo: [92, 102],
  swing: 0,
  minor: true,
  tones: 3,
  verses: [
    [0, 3, 4, 0],
    [0, 0, 4, 4],
  ],
  choruses: [
    [0, 3, 4, 3],
    [5, 4, 0, 4],
  ],
  // The clave on the rim: three and two.
  drums: {
    kick: 'x.......x.......',
    rim: 'x..x..x...x.x...',
    shaker: 'xoxoxoxoxoxoxoxo',
    bell: 'x...x.x.x...x.x.',
    low: '......x.......xx',
    high: '....x.......x...',
  },
  bass: ['...5--1-...5--1-', '1..5--8-...5--1-'],
  comp: ['x.xx.x.x.x.xx.x.', '.xx.x.x.x.xx.x.x'],
  busy: 0.55,
  patches: { bass: 'upright', comp: 'piano', lead: 'trumpet' },
};
const SMOOTH: Genre = {
  loud: 0.92,
  tempo: [74, 86],
  swing: 0.28,
  minor: false,
  tones: 4,
  verses: [
    [1, 4, 0, 5],
    [0, 5, 1, 4],
  ],
  choruses: [
    [3, 4, 2, 5],
    [3, 2, 1, 4],
  ],
  drums: { kick: 'x.....o.x.o.....', snare: '....x.......x..o', hat: 'x.oox.oox.oox.oo' },
  bass: ['1-----5-1---3-5-', '1---5---8---5-3-'],
  comp: ['x-----..x---....', '..x---....x-----'],
  busy: 0.3,
  patches: { bass: 'upright', comp: 'electric', lead: 'sax' },
};
const PUNK: Genre = {
  loud: 0.95,
  tempo: [168, 186],
  swing: 0,
  minor: false,
  tones: 2,
  verses: [
    [0, 3, 4, 3],
    [0, 4, 5, 3],
  ],
  choruses: [
    [0, 4, 5, 3],
    [3, 0, 4, 4],
  ],
  drums: { kick: 'X.x...x.X.x...x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' },
  bass: ['1.1.1.1.1.1.1.1.'],
  comp: ['x-x-x-x-x-x-x-x-', 'x---x-x-x---x-x-'],
  busy: 0.35,
  patches: { bass: 'pickBass', comp: 'fuzz', lead: 'squeal' },
};
const COUNTRY: Genre = {
  loud: 1.1,
  tempo: [100, 116],
  swing: 0.12,
  minor: false,
  tones: 3,
  verses: [
    [0, 0, 3, 0],
    [0, 3, 0, 4],
  ],
  choruses: [
    [3, 0, 4, 0],
    [0, 3, 4, 0],
  ],
  drums: { kick: 'x.......x.......', snare: '..o...o...o...oo', rim: '....x.......x...' },
  bass: ['1---....5---....', '1---....5---1-3-'],
  comp: ['....x-......x-..', '....x-x-....x-x-'],
  busy: 0.45,
  patches: { bass: 'upright', comp: 'strum', lead: 'fiddle' },
};
const JINGLES: Genre = { ...SMOOTH, loud: 0.8, tempo: [112, 118], swing: 0.1, busy: 0.4 };

const host = (who: string, seed: number, register: 'high' | 'low') => ({
  who,
  voice: voiceFor(seed, register),
});

const station = (
  index: number,
  plan: Omit<Station, 'program'> & { titles: readonly string[]; bands: readonly string[] },
): Station => {
  const { titles, bands, ...rest } = plan;
  return {
    ...rest,
    program: writeProgram({
      seed: 4021 + index * 977,
      genre: plan.genre,
      titles,
      bands,
      songs: plan.talks ? 8 : 9,
      between: 1,
      talk: plan.talks ? TALK.talk : TALK.music,
    }),
  };
};

export const STATIONS: readonly Station[] = [
  station(0, {
    id: 'neon',
    name: 'Neon Stud',
    at: '104.4',
    genre: SYNTHWAVE,
    host: host('Dusty Shelf', 11, 'low'),
    titles: [
      'Transparent Pink', 'Clutch Me Tonight', 'Glow in the Dark Heart', 'Midnight on the Baseplate',
      'Your Side of the Box', 'Hinge on You', 'Two by Two', 'Sunset (Sticker Applied Crooked)',
      'I Can Still Hear You Click',
    ],
    bands: ['Trans Neon', 'The Inverted Slopes', 'Miami Plates', 'Kid Greeble', 'Chrome Gold'],
    chatter: [
      'That was three minutes of keyboard, and I played none of it. Dusty Shelf, Neon Stud.',
      'It is always sunset on Neon Stud. The bulb is orange, and nobody can reach it.',
      'Sunglasses on. Mine are printed. Mine are always on.',
      'If you are driving along Ocean Stud Drive right now: so is everybody else. That is the problem.',
    ],
  }),
  station(1, {
    id: 'salsa',
    name: 'Radio Conga Rod',
    at: '98.8',
    genre: SALSA,
    host: host('Rosa Knob', 23, 'high'),
    titles: [
      'Turn at the Waist', 'No Tengo Rodillas', 'Loose Hips (Part 3815)', 'Havabrick Nights',
      'La Vida en Plástico', 'Hands Like Cs', 'Arroz con Tiles', 'Dance Till You Separate',
      'The Swivel',
    ],
    bands: ['Orquesta Studs', 'Los Ladrillos', 'Tito Plate', 'Celia Clutch', 'The Hip Joints'],
    chatter: [
      'We have no knees, and we dance anyway! Rosa Knob, Radio Conga Rod!',
      'From Little Havabrick, with the windows open, because somebody drove through them.',
      'My grandmother danced to this one until her legs came off. Then she put them back and danced again.',
      'Everybody turn left! Now everybody turn right! That is all the moves. Again!',
    ],
  }),
  station(2, {
    id: 'smooth',
    name: 'Smooth Tile',
    at: '92.2',
    genre: SMOOTH,
    host: host('Slick Finish', 37, 'low'),
    titles: [
      'No Studs Tonight', 'Flat, but in a Good Way', 'Rounded Corner', 'Satin White',
      'Slide Off Me', 'Low Friction', 'One Plate Lower', 'Café on Level Three',
      'The Long Way Round the Marina',
    ],
    bands: ['The Tile Set Trio', 'Curt N. Wall', 'Polly Styrene', 'Four Flat Fifths', 'Velvet Slope'],
    chatter: [
      'Smooth Tile. No studs. No bumps. No pulse, according to the doctor.',
      'This next one has a saxophone in it. They all do. We have only the one saxophone.',
      'Pour yourself something. It will not come out. It is one piece with the glass.',
      'Slick Finish here. I have been whispering since nineteen seventy-eight, and nobody has asked why.',
    ],
  }),
  station(3, {
    id: 'underside',
    name: 'The Underside',
    at: '87.9',
    genre: PUNK,
    host: host('Annie Tube', 41, 'high'),
    titles: [
      'Barefoot in the Dark', 'Smash the Sorting Tray', 'Not in the Instructions', 'Bite Marks',
      'I Lost the Box', 'Separate This', 'Wrong Colour, Right Now', 'Glue Is for Cowards', 'Pull!',
    ],
    bands: ['The Loose Parts', 'Illegal Technique', 'Hazard Stripes', 'Stepped On', 'Gutted Set'],
    chatter: [
      'THAT WAS LOUD. THIS ONE IS ALSO LOUD. ANNIE TUBE. THE UNDERSIDE.',
      'We do not take requests! We took one once and somebody wanted it back!',
      'That was two chords. They have a third at home. They are saving it.',
      'My neighbours have asked me to turn it down. I have asked them to be built better.',
    ],
  }),
  station(4, {
    id: 'country',
    name: 'Baseplate Country',
    at: '101.6',
    genre: COUNTRY,
    host: host('Clay Gutters', 59, 'low'),
    titles: [
      'My Tractor Has Better Tyres Than Me', 'Thirty-Two Studs of Green', 'She Took the Horse (It Is One Piece)',
      'Lonesome Hinge', 'Mama, Don’t Let Your Bricks Get Sorted', 'Cow in Two Halves',
      'Fence Around My Heart (Four Wide)', 'Gator Trail', 'The Barn Came Down Again',
    ],
    bands: ['Hank Plate', 'The Hay Bales', 'Dolly Wheels', 'Rusty Axle', 'The Stud Farm Boys'],
    chatter: [
      'Clay Gutters, Baseplate Country. My dog is one solid piece, and he is the only one who listens.',
      'That song was about a truck. This one is about a different truck.',
      'Weather for the farm: green, with some darker green. Back to you, me.',
      'Somebody borrowed the tractor again. It does eight studs a second, friend. We can see you.',
    ],
  }),
  station(5, {
    id: 'talk',
    name: 'Brick Talk',
    at: '106.5',
    genre: JINGLES,
    host: host('Norma Lee Built', 71, 'high'),
    titles: ['The Brick Talk Tune', 'The Other Brick Talk Tune', 'Hold Music'],
    bands: ['The Station Band'],
    chatter: ['You are on Brick Talk, where everybody has an opinion and nobody has fingers.'],
    talks: true,
  }),
]; // prettier-ignore

export const stationById = (id: string | null) => STATIONS.find((each) => each.id === id) ?? null;

const [ANNOUNCER, KEEN] = [host('Advertisement', 83, 'low'), host('Advertisement', 97, 'high')];
const ad = ({ who, voice }: Omit<Line, 'text'>, text: string): Line => ({ who, voice, text });

export const ADS: readonly Line[] = [
  ad(ANNOUNCER, 'Vroom & Board! No deposit, no returns, no windows since Tuesday. Come and test drive. We cannot stop you.'),
  ad(KEEN, 'Tired of finding bricks with your feet? Try Shoes! From the makers of Socks.'),
  ad(ANNOUNCER, 'Loose Connection International. We will get you there. We make no claims about your luggage, or your legs.'),
  ad(KEEN, 'Spray It Don’t Say It! New colour, no questions. Was it red? It was never red.'),
  ad(ANNOUNCER, 'Reassembly General. Over ninety percent of our patients leave with the head they came in with.'),
  ad(KEEN, 'Arms and Legs! We sell arms. We do not sell legs. We have had complaints about the sign.'),
  ad(ANNOUNCER, 'Glue. Because you were never coming back from this anyway. Glue: read the box.'),
  ad(KEEN, 'Macaroni’s on Clearance Sale Mile. Everything is curved, and everything must go. Slowly, round a corner.'),
  ad(ANNOUNCER, 'The Studium, tonight: two times four against two times four. Somebody will lose. It is arithmetic.'),
  ad(KEEN, 'The Brickami Metro. There are no seats, because nobody can stand up again.'),
]; // prettier-ignore

const caller = (who: string, seed: number, register: 'high' | 'low') => host(who, seed, register);
const NORMA = STATIONS[5]!.host;
/** Calls to Brick Talk: who rings, and how it goes. */
export const CALLS: readonly (readonly Line[])[] = [
  (() => {
    const gary = caller('Gary from Windwall', 101, 'low');
    return [
      ad(NORMA, 'You are on Brick Talk. What is your complaint?'),
      ad(gary, 'It is about the new grey. It is not the old grey.'),
      ad(NORMA, 'They changed it years ago, Gary.'),
      ad(gary, 'I know. I have been on hold.'),
    ];
  })(),
  (() => {
    const pam = caller('Pam from Coral Gaps', 113, 'high');
    return [
      ad(NORMA, 'Pam, you are on the air.'),
      ad(pam, 'A car came through my living room.'),
      ad(NORMA, 'How awful. When was this?'),
      ad(pam, 'It is still doing it. It is parking.'),
    ];
  })(),
  (() => {
    const max = caller('A caller called Max', 127, 'low');
    return [
      ad(max, 'I think the whole city should be sorted. By colour. In trays.'),
      ad(NORMA, 'And what do you do for a living, caller?'),
      ad(max, 'I sell trays.'),
    ];
  })(),
  (() => {
    const lou = caller('Lou, first-time caller', 139, 'low');
    return [
      ad(NORMA, 'Tonight we ask: are roundabouts studs?'),
      ad(lou, 'Yes. I drove over one and it clicked.'),
      ad(NORMA, 'Lou, that was your axle.'),
      ad(lou, 'It felt like belonging.'),
    ];
  })(),
  (() => {
    const bea = caller('Bea from the beach', 151, 'high');
    return [
      ad(bea, 'My husband has not moved for three weeks.'),
      ad(NORMA, 'Have you called a doctor?'),
      ad(bea, 'Well, no. Then we would lose the parking space.'),
    ];
  })(),
  (() => {
    const chief = caller('Chief Separator', 163, 'low');
    return [
      ad(NORMA, 'With us is the Chief of the Brick Separators. Chief, how is crime?'),
      ad(chief, 'Down. We took it apart. It went back up.'),
      ad(NORMA, 'Any message for the public?'),
      ad(chief, 'Stop building ramps.'),
    ];
  })(),
];

/** What the newsroom can know about. */
export interface Facts {
  heat: number;
  weather: WeatherKind;
  daytime: boolean;
  /** What the player has got up to lately, newest last (see `NEWS`). */
  lately: readonly string[];
}

/** What is made of it. By what happened; `place` is whatever it was about. */
export const NEWS: Readonly<Record<string, (place: string) => string>> = {
  separated: () =>
    'News. A suspect was separated earlier today, put back together, and released. Witnesses say the head is on straight. Mostly.',
  hospital: () =>
    'News. Reassembly General has admitted somebody in fourteen pieces. Doctors describe the condition as: loose.',
  fall: () =>
    'News. A building has come down. The owner says it was always going to be a kit again one day.',
  race: (place) =>
    `Sport. ${place} has been won by a driver in no uniform, no helmet and no doubt. The others blame the road.`,
  jump: (place) =>
    `News. Somebody has been seen flying over ${place} in a car. Air traffic control has asked for a plan, and an apology.`,
  corner: (place) =>
    `News. ${place} is under new management. Residents say the new people hit harder, but do say good morning.`,
  story: () =>
    'Politics. Max Clearance denies wanting to sort the city by colour, and asks that everybody stand next to somebody similar.',
  finale: () =>
    'News! Max Clearance is back in his box, the city stays built, and the box has been put somewhere very high up.',
  thief: () =>
    'Good news. A stolen pocket was returned today, lint and all. The hero left without giving a name, or slowing down.',
  metro: () =>
    'Traffic. The metro is running on time. The driver is not one of ours. We have decided not to mention it.',
};

const WEATHER: Readonly<Record<WeatherKind, string>> = {
  clear: 'Weather. Sunny. It has been moulded that way.',
  cloudy: 'Weather. Clouds coming in, one stud at a time. Take a hat. Take two, they stack.',
  rain: 'Weather. It is raining. If you are made of plastic, carry on.',
  storm:
    'Weather. A thunderstorm over the bay. Do not stand under The Big Brick. Do not stand on it either.',
  mist: 'Weather. Mist. If you cannot see the end of your street, it may not have loaded yet.',
};
const HEAT: readonly string[] = [
  '',
  'Traffic. The Separators are after somebody. If they pull you over: you are the one they pull.',
  'Traffic. Separators on foot in the city. If somebody in orange offers you a hand, count your own first.',
  'Traffic. There are roadblocks up ahead. You, driving very fast: yes. Up ahead of you.',
  'Traffic. That noise is a helicopter. Whoever is under it, wave. You are on every channel.',
];

/** Turns round a list, however long the programme has been going. */
const turn = <T>(list: readonly T[], count: number): T => list[count % list.length]!;

/**
 * What is said in a break. The news comes first, if there is any that this station has not told; then
 * the host, an advertisement or the weather, by turns.
 */
export function whatToSay(
  { host: dj, chatter, talks }: Station,
  count: number,
  facts: Facts,
  told: ReadonlySet<string>,
): { lines: readonly Line[]; news?: string } {
  const say = (text: string): Line => ({ ...dj, text });
  const news = [...facts.lately].reverse().find((each) => !told.has(each));
  if (facts.heat && count % 2 === 0) return { lines: [say(HEAT[Math.min(4, facts.heat)]!)] };
  if (news) {
    const [kind = '', place = ''] = news.split('|');
    const text = NEWS[kind]?.(place);
    if (text) return { lines: [say(text), ...(talks ? [turn(ADS, count)] : [])], news };
  }
  if (talks)
    return count % 3 === 2
      ? { lines: [say(WEATHER[facts.weather]), turn(ADS, count)] }
      : { lines: turn(CALLS, count - Math.floor(count / 3)) };
  switch (count % 4) {
    case 1:
      return { lines: [turn(ADS, count + dj.who.length)] };
    case 3:
      return { lines: [say(WEATHER[facts.weather])] };
    default:
      return { lines: [say(turn(chatter, count >> 1))] };
  }
}

/** Nothing on two wheels has a radio, and nor has a train. */
const SILENT: ReadonlySet<VehicleKind> = new Set([
  'bike',
  'motorcycle',
  'jetski',
  'airplane',
  'train',
  'metro',
]);
export const hasRadio = (kind: VehicleKind) => !SILENT.has(kind);

/** What a vehicle is tuned to before anybody has touched it. */
export function tunedTo({ id, kind, beacon }: { id: string; kind: VehicleKind; beacon?: boolean }) {
  if (kind === 'tractor') return 'country';
  if (beacon) return 'talk';
  if (kind === 'ambulance') return 'underside';
  if (kind === 'speedboat') return 'smooth';
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return STATIONS[sum % STATIONS.length]!.id;
}
