/**
 * Everything the site says, in one place: the terminal, the boxes on the desk and the plain HTML
 * version all read from here. Placeholder copy is marked TODO.
 */

export const PERSON = {
  name: 'Lars van Braam',
  handle: 'lars',
  role: 'Frontend developer',
  about: [
    'Frontend developer from the Netherlands. I studied Communication and Multimedia Design at the Amsterdam University of Applied Sciences and graduated in 2012.',
    "Right after, I joined .monks (then still MediaMonks), and I've been building awesome things for the web there ever since. 🤘",
    'After hours I build with bricks in TypeScript: a whole engine, a few games and this desk.',
  ],
  location: 'The Netherlands',
};

export interface Link {
  label: string;
  url: string;
}

// TODO: check these and add the rest (LinkedIn, Mastodon).
export const LINKS: readonly Link[] = [
  { label: 'email', url: 'mailto:larsvanbraam@gmail.com' },
  { label: 'github', url: 'https://github.com/larsvanbraam' },
  { label: 'source', url: 'https://github.com/larsvanbraam/brick-workshop' },
];

/** A screenshot in `public/projects`, with what it shows for people who can't see it. */
export interface Shot {
  src: string;
  alt: string;
  /** Its size in pixels, so the frame keeps its shape: a wide terminal shot isn't cropped. */
  width: number;
  height: number;
}

export interface Project {
  /** The name the terminal knows it by: `open <id>`. */
  id: string;
  title: string;
  /**
   * `side` is my own, made in my own time; `work` is made at work, and its booklet and listing
   * say so. A `confidential` one shows no link or screenshots, only what it is.
   */
  kind: 'side' | 'work';
  /** For work: who it was made for, when that can be said. */
  client?: string;
  confidential?: boolean;
  /**
   * The project this one is built on, when it is part of a series: it is then a chapter of that
   * project's booklet rather than a box of its own.
   */
  series?: string;
  /** The box's colour, as a parts-library colour code. The desk's boxes have their own. */
  color: number;
  /** Printed on the box like a set number. */
  setNumber: string;
  year: number;
  tagline: string;
  stack: readonly string[];
  url?: string;
  /** The picture on the box: the project at its best. */
  shot?: Shot;
  /** Pieces, for the box: lines of code, bricks, whatever fits the project. */
  pieces: string;
  /**
   * The case study, a step at a time, like an instruction booklet. `uses` is the step's parts
   * callout: which of the stack it is built with.
   */
  steps: readonly { title: string; body: string; uses?: readonly string[]; shot?: Shot }[];
}

// The desk has a box for each of the first three without a series; the rest are in the terminal,
// the booklets and the reader view. Side projects come first, then work. A project in a series
// (`series`) follows the one it is built on, as a chapter of its booklet.
export const PROJECTS: readonly Project[] = [
  {
    id: 'brick-workshop',
    kind: 'side',
    color: 4,
    title: 'Brick Workshop',
    setNumber: '10001',
    year: 2026,
    tagline:
      'A brick assembly engine with physics, instructions and a Claude adapter, and the games and this desk built on it.',
    stack: ['typescript', 'react', 'three.js', 'highs'],
    url: 'https://brick-workshop.larsvanbraam.nl',
    shot: {
      src: '/projects/workshop-editor.webp',
      width: 1200,
      height: 750,
      alt: 'The workshop editor: a parts palette on the left and a courtyard house built from bricks in the middle.',
    },
    pieces: '1 engine, 4 sets',
    steps: [
      {
        title: 'The rules',
        body: 'A UI-free engine that knows studs, connections and gravity, so every build is valid.',
        uses: ['typescript', 'highs'],
      },
      {
        title: 'The workshop',
        body: 'A browser app to build, inspect and print step-by-step instructions.',
        uses: ['react', 'three.js'],
      },
      {
        title: 'The robot',
        body: 'A Claude adapter that builds through the same rules as people do.',
        uses: ['typescript'],
      },
    ],
  },
  {
    id: 'brick-island',
    kind: 'side',
    series: 'brick-workshop',
    color: 322,
    title: 'Brick Island',
    setNumber: '10002',
    year: 2026,
    tagline: 'A hand-built island to explore as a minifigure, with townsfolk to talk to.',
    stack: ['typescript', 'react-three-fiber', 'ldraw'],
    url: 'https://brick-island.larsvanbraam.nl',
    shot: {
      src: '/projects/island-town.webp',
      width: 1200,
      height: 675,
      alt: "A minifigure walking down the harbour town's main street, with townsfolk and the minimap.",
    },
    pieces: 'one island',
    steps: [
      {
        title: 'The map',
        body: 'A harbour town, a farm, a lake and a mountain, all in bricks.',
        uses: ['ldraw', 'react-three-fiber'],
        shot: {
          src: '/projects/island-map.webp',
          width: 1200,
          height: 675,
          alt: 'The island map: the town, the farm, the lake and the mountain, with townsfolk marked.',
        },
      },
      {
        title: 'The people',
        body: 'Townsfolk with jobs, hats and something to ask.',
        uses: ['typescript'],
      },
    ],
  },
  {
    id: 'brick-shift',
    kind: 'side',
    series: 'brick-workshop',
    color: 14,
    title: 'Brick Shift',
    setNumber: '10003',
    year: 2026,
    tagline: 'A puzzle-platformer where gravity follows the studs under your feet.',
    stack: ['typescript', 'react-three-fiber', 'postprocessing'],
    url: 'https://brick-shift.larsvanbraam.nl',
    shot: {
      src: '/projects/shift-chamber.webp',
      width: 1200,
      height: 750,
      alt: 'A chamber of stud walls in orange and blue, the minifigure in front and the robot S.T.U.D. talking in the corner.',
    },
    pieces: '10 chambers + ∞',
    steps: [
      {
        title: 'The twist',
        body: 'Walk into a stud wall and it becomes the floor.',
        uses: ['typescript', 'react-three-fiber'],
        shot: {
          src: '/projects/shift-twist.webp',
          width: 1200,
          height: 750,
          alt: 'The minifigure standing on a blue stud wall, the yellow floor now rising beside it as a wall.',
        },
      },
      {
        title: 'The run',
        body: 'An endless mode that combines the moves from the chambers.',
        uses: ['postprocessing'],
        shot: {
          src: '/projects/shift-run.webp',
          width: 1200,
          height: 750,
          alt: 'A long corridor of the endless run, with stud strips, a timed button and the next door far ahead.',
        },
      },
    ],
  },
  {
    id: 'brick-world',
    kind: 'side',
    series: 'brick-workshop',
    color: 2,
    title: 'Brick World',
    setNumber: '10006',
    year: 2026,
    tagline: 'An endless generated world to wander and build in, with animals to meet.',
    stack: ['typescript', 'react-three-fiber', 'ldraw'],
    url: 'https://brick-world.larsvanbraam.nl',
    shot: {
      src: '/projects/world-wildlife.jpg',
      width: 1200,
      height: 675,
      alt: 'A minifigure meeting penguins in a snowy pine forest, built from bricks.',
    },
    pieces: '∞ chunks',
    steps: [
      {
        title: 'The land',
        body: 'Pine forests, snowfields, desert and sea, generated as you walk, all real parts.',
        uses: ['ldraw', 'react-three-fiber'],
      },
      {
        title: 'The brick box',
        body: 'Pick parts and colours and build as you go; every world keeps its own building.',
        uses: ['typescript'],
      },
    ],
  },
  {
    id: 'this-desk',
    kind: 'side',
    series: 'brick-workshop',
    color: 70,
    title: 'This desk',
    setNumber: '10007',
    year: 2026,
    tagline: "The homepage you're on: a desk of bricks the engine checks before it renders.",
    stack: ['typescript', 'react-three-fiber', 'web-audio'],
    pieces: 'one desk',
    steps: [
      {
        title: 'The room',
        body: "One of the engine's examples, every piece placed through its rules, with a terminal on the monitor.",
        uses: ['typescript', 'react-three-fiber'],
      },
      {
        title: 'The details',
        body: "Utrecht's real sky in the window, a poster that dances to a synthesised mixtape, and a plate to build on.",
        uses: ['web-audio'],
      },
    ],
  },
  {
    id: 'setlist',
    kind: 'side',
    color: 10,
    title: 'Setlist Generator',
    setNumber: '10004',
    year: 2024,
    tagline: 'Turn any setlist.fm concert into a Spotify playlist, from a terminal UI.',
    stack: ['typescript', 'node', 'ink', 'spotify-api'],
    url: 'https://github.com/larsvanbraam/spotify-setlist-generator',
    shot: {
      src: '/projects/setlist-concerts.webp',
      width: 1200,
      height: 313,
      alt: "The terminal UI: an artist's recent concerts on the left, the highlighted show's setlist on the right.",
    },
    pieces: 'one keypress',
    steps: [
      {
        title: 'The show',
        body: 'Search an artist and pick a concert from their last 60 setlists, with the songs previewed alongside.',
        uses: ['typescript', 'ink'],
      },
      {
        title: 'The match',
        body: 'Every song is found on Spotify, four at a time, covers under the original artist.',
        uses: ['spotify-api'],
      },
      {
        title: 'The poster',
        body: "A concert-poster cover with the artist, venue and date over the night's albums.",
        uses: ['node'],
      },
    ],
  },
  {
    id: 'roadtrip',
    kind: 'side',
    color: 25,
    title: 'Roadtrip Visualizer',
    setNumber: '10005',
    year: 2023,
    tagline: 'Turn a road trip spreadsheet into an interactive map, day by day.',
    stack: ['react', 'typescript', 'tailwind', 'google-maps', 'google-sheets'],
    url: 'https://roadtrip.larsvanbraam.nl',
    shot: {
      src: '/projects/roadtrip-trip.webp',
      width: 1200,
      height: 792,
      alt: 'A three-week trip through the American southwest on a map, numbered stops joined by an orange route, the days listed on the left.',
    },
    pieces: '14 travel days',
    steps: [
      {
        title: 'The sheet',
        body: 'Planning stays in Google Sheets; the map follows, so there is one source of truth.',
        uses: ['google-sheets'],
      },
      {
        title: 'The days',
        body: "Each day's route, distance and driving time, with flights arcing between airports.",
        uses: ['react', 'google-maps'],
        shot: {
          src: '/projects/roadtrip-day.webp',
          width: 1200,
          height: 792,
          alt: 'One day of the trip: the drive from Las Vegas to Kingman on the map, with its distance and time.',
        },
      },
      {
        title: 'The export',
        body: 'Every travel day saved as a screenshot, all of them in one zip.',
        uses: ['typescript', 'tailwind'],
      },
    ],
  },
];

/** The projects with a box and a booklet of their own: the ones not part of a series. */
export const TOP_PROJECTS: readonly Project[] = PROJECTS.filter((project) => !project.series);

/** The projects built on one, its booklet's chapters. */
export function chaptersOf(id: string): readonly Project[] {
  return PROJECTS.filter((project) => project.series === id);
}

/** The project whose booklet a project is in: its series', or its own. */
export function bookletOf(project: Project): Project {
  return (project.series && PROJECTS.find((entry) => entry.id === project.series)) || project;
}
