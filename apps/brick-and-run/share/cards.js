import { rays } from './card.js';

/**
 * What is on each app's share image. `shots` are pictures to take first (see `photograph` in `scene.js`), and
 * `card` lays them out (see `card.js`), given those pictures by name.
 */

const art = (name) => new URL(`../src/look/art/${name}.webp`, import.meta.url).href;
const film = (name) => new URL(`../trailer/art/${name}.jpg`, import.meta.url).href;
const sun = (x, y, r, from, to, id) =>
  `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;

/** A picture taken in the game, in `art` here. */
const here = (name) => new URL(`./art/${name}.jpg`, import.meta.url).href;
/** Brick Shift's robot, a 1x2 brick with studs for eyes, as `StudBot.css` has it: its middle and how big. */
const robot = (x, y, size) =>
  `<g transform="translate(${x} ${y}) rotate(-5) scale(${size}) translate(-38 -26)">` +
  `<g stroke="#0b0514" stroke-width="3" stroke-linejoin="round"><path d="M38 -6V-22" stroke-width="7"/><circle cx="38" cy="-25" r="6"/><rect x="13" y="-9" width="20" height="12" rx="3"/><rect x="43" y="-9" width="20" height="12" rx="3"/><rect width="76" height="52" rx="6"/></g>` +
  `<path d="M38 -4V-22" stroke="#9ba5b3" stroke-width="3.4"/><circle cx="38" cy="-25" r="5" fill="#4ade80"/>` +
  `<rect x="13" y="-9" width="20" height="12" rx="3" fill="#ffb062"/><rect x="43" y="-9" width="20" height="12" rx="3" fill="#ffb062"/>` +
  `<rect width="76" height="52" rx="6" fill="#fe8a18"/><path d="M0 45H76V46A6 6 0 0 1 70 52H6A6 6 0 0 1 0 46Z" fill="#c96a0c"/><rect x="3" y="2" width="70" height="4" rx="2" fill="#ffb062"/>` +
  `<circle cx="23" cy="20" r="11" fill="#fbfbfb"/><circle cx="25" cy="21" r="5" fill="#1b2430"/><circle cx="53" cy="20" r="11" fill="#fbfbfb"/><circle cx="55" cy="21" r="5" fill="#1b2430"/>` +
  `<path d="M28 36H48A10 6 0 0 1 28 36Z" fill="#3a1c06"/></g>`;
/** Square rooms one behind the other, each turned a little further. */
const tunnel = (x, y) =>
  [430, 330, 245, 175, 118, 74, 42]
    .map(
      (size, i) =>
        `<rect x="${-size}" y="${-size}" width="${size * 2}" height="${size * 2}" transform="translate(${x} ${y}) rotate(${i * 9})" fill="${['#16265e', '#1a4a90', '#1a6fb8', '#2a98d8', '#4fc0ee', '#96e6ff', '#fff6c0'][i]}" stroke="#dffaff" stroke-opacity="0.75" stroke-width="${5 - i * 0.55}"/>`,
    )
    .join('');
/** A wall of studs between two uprights. */
const studs = (from, to, color) => {
  let wall = '';
  for (let x = from - 60; x < to + 60; x += 46)
    for (let y = -20; y < 660; y += 46)
      wall += `<circle cx="${x + 3}" cy="${y + 4}" r="14" fill="#0b0514" fill-opacity="0.35"/><circle cx="${x}" cy="${y}" r="14" fill="${color}" stroke="#fff" stroke-opacity="0.3"/>`;
  return wall;
};

export const CARDS = {
  'brick-and-run': {
    shots: {},
    card: () => ({
      columns: [0, 235, 425, 775, 965, 1200],
      panels: [
        { column: 0, to: 0.52, sky: ['#4a0bb0', '#ff4f9a'], art: art('shark'), box: [-40, -70, 330, 420] }, // prettier-ignore
        { column: 0, from: 0.52, sky: ['#ff3fa0', '#ff9a4a'], art: art('car'), box: [-90, 310, 460, 320] }, // prettier-ignore
        { column: 1, sky: ['#4a0bb0', '#ff4f9a', '#ff9a4a'], art: art('cop'), box: [120, -20, 450, 500] }, // prettier-ignore
        { column: 2, sky: ['#6a1b9a', '#ff9a4a'], art: art('sunset'), box: [385, -20, 420, 690] },
        {
          column: 3,
          sky: ['#4a0bb0', '#ff9a4a'],
          art: film('p-duck1'),
          box: [560, -215, 640, 640],
        },
        { column: 4, to: 0.42, sky: ['#4a0bb0', '#ff4f9a'], art: film('p-heli1'), box: [745, -50, 520, 429] }, // prettier-ignore
        { column: 4, from: 0.42, sky: ['#ff3fa0', '#ff9a4a'], art: art('faces'), box: [900, 236, 660, 380] }, // prettier-ignore
      ],
      hero: { art: art('hero'), box: [368, 8, 540, 697], cut: false },
      picture: { art: art('logo'), box: [105, 340, 990, 280] },
      dots: 0,
    }),
  },

  'brick-world': {
    shots: {
      hero: {
        subject: {
          type: 'figure',
          outfit: { head: '3626bp03', skin: 14, torso: 25, arms: 25, hips: 70, legs: 70, headgear: { part: '61506', color: 70 } }, // prettier-ignore
          pose: { arms: [8, 158], legs: [-12, 14], head: 8 },
        },
        size: [1000, 1300],
        from: [-24, 2, 1.12],
        rim: ['#ffd23c', '#4ff0c0'],
      },
      penguin: { subject: { type: 'animal', kind: 'penguin' }, size: [800, 800], from: [28, 2, 1.25], rim: ['#7fd8ff', '#ff9ad0'] }, // prettier-ignore
      camel: { subject: { type: 'animal', kind: 'camel' }, size: [900, 900], from: [48, 2, 1.25], rim: ['#ff9a3c', '#ff5f9a'] }, // prettier-ignore
      fawn: { subject: { type: 'animal', kind: 'fawn' }, size: [800, 800], from: [-38, 2, 1.25], rim: ['#d8ff5a', '#4ff0c0'] }, // prettier-ignore
      squirrel: { subject: { type: 'animal', kind: 'squirrel' }, size: [800, 800], from: [-40, 4, 1.25], rim: ['#ffd23c', '#4ff0c0'] }, // prettier-ignore
      hedgehog: { subject: { type: 'animal', kind: 'hedgehog' }, size: [800, 800], from: [-30, 6, 1.25], rim: ['#ffd23c', '#4ff0c0'] }, // prettier-ignore
      crab: { subject: { type: 'animal', kind: 'crab' }, size: [800, 800], from: [20, 22, 1.25], rim: ['#ffd23c', '#4fd8ff'] }, // prettier-ignore
    },
    card: (shot) => ({
      columns: [0, 235, 425, 775, 965, 1200],
      panels: [
        { column: 0, to: 0.5, sky: ['#0a4fa8', '#7fe0ff'], art: shot.penguin, box: [-30, 10, 300, 300] }, // prettier-ignore
        { column: 0, from: 0.5, sky: ['#12a0b8', '#ffe08a'], art: shot.crab, box: [-30, 255, 290, 290] }, // prettier-ignore
        { column: 1, sky: ['#0b6b4a', '#8fd84a'], art: shot.fawn, box: [150, 50, 380, 380] },
        { column: 2, sky: ['#0a8f8a', '#7fdc6a', '#ffe45a'], extra: rays([600, 260], '#ffffff2e') + sun(600, 250, 185, '#fff6b0', '#ffc02e', 'sun') }, // prettier-ignore
        { column: 3, sky: ['#ff7a2e', '#ffd86a'], art: shot.camel, box: [640, 15, 400, 400] },
        { column: 4, to: 0.42, sky: ['#7a3a10', '#ffa63c'], art: shot.squirrel, box: [955, -5, 270, 270] }, // prettier-ignore
        {
          column: 4,
          from: 0.42,
          sky: ['#0b6b4a', '#c8e85a'],
          art: shot.hedgehog,
          box: [955, 238, 235, 235],
        },
      ],
      hero: { art: shot.hero, box: [345, 5, 510, 663] },
      logo: {
        words: [
          {
            text: 'BRICK',
            face: ['#fff06a', '#ffb52e', '#ff5a2e'],
            side: '#8a1f3a',
            glow: '#ff8a2e',
          },
          {
            text: 'WORLD',
            face: ['#d6ff7a', '#3fcf6a', '#0b8f8a'],
            side: '#0a3f5a',
            glow: '#3fe0a0',
          },
        ],
        wide: 1050,
        high: 150,
      },
    }),
  },

  'brick-island': {
    shots: {
      hero: {
        subject: {
          type: 'figure',
          outfit: { head: '3626bp02', skin: 14, torso: 5, arms: 5, hips: 1, legs: 1, headgear: { part: '62696', color: 25 } }, // prettier-ignore
          pose: { arms: [150, 12], legs: [14, -12], head: -8 },
        },
        size: [1000, 1300],
        from: [24, 2, 1.12],
        rim: ['#4fe8ff', '#ffb03c'],
      },
      lighthouse: { subject: { type: 'build', example: 'seaside-lighthouse' }, size: [900, 1200], from: [28, 12, 1.3], rim: ['#ffb03c', '#4fd8ff'] }, // prettier-ignore
      motorcycle: { subject: { type: 'vehicle', kind: 'motorcycle', outfit: { head: '3626bp04', skin: 14, torso: 4, arms: 4, hips: 0, legs: 0, headgear: { part: '92081', color: 0 } } }, size: [900, 900], from: [42, 8, 1.3], rim: ['#ff9a3c', '#ff5f9a'] }, // prettier-ignore
      speedboat: { subject: { type: 'vehicle', kind: 'speedboat', outfit: { head: '3626cp01', skin: 14, torso: 1, arms: 1, hips: 15, legs: 15, headgear: { part: '86035', color: 4 } } }, size: [900, 900], from: [-48, 12, 1.3], rim: ['#ffe05a', '#ffffff'] }, // prettier-ignore
      cow: { subject: { type: 'animal', kind: 'cow' }, size: [900, 900], from: [-36, 4, 1.3], rim: ['#ffe05a', '#4ff0c0'] }, // prettier-ignore
      officer: { subject: { type: 'figure', outfit: { head: '3626bp04', skin: 14, torso: 272, arms: 272, hips: 0, legs: 0, headgear: { part: '3624', color: 0 } }, pose: { arms: [10, 70], head: -14 } }, size: [900, 1200], from: [-26, -4, 1.2], rim: ['#ff9ad0', '#ffe05a'] }, // prettier-ignore
      seagull: { subject: { type: 'animal', kind: 'seagull' }, size: [800, 800], from: [30, 4, 1.25], rim: ['#ffe05a', '#ffffff'] }, // prettier-ignore
    },
    card: (shot) => ({
      columns: [0, 235, 425, 775, 965, 1200],
      panels: [
        { column: 0, to: 0.5, sky: ['#ff4f6a', '#ffc46a'], art: shot.motorcycle, box: [-50, -10, 330, 330] }, // prettier-ignore
        { column: 0, from: 0.5, sky: ['#4f9f2e', '#d8f07a'], art: shot.cow, box: [-60, 285, 350, 350] }, // prettier-ignore
        { column: 1, sky: ['#ff6a8a', '#ffd86a'], art: shot.officer, box: [130, 30, 420, 560] },
        { column: 2, sky: ['#1560d0', '#4fc8ff', '#d8fbff'], extra: rays([600, 260], '#ffffff2e') + sun(600, 250, 185, '#fffbd0', '#ffd84a', 'sun') }, // prettier-ignore
        { column: 3, sky: ['#1560d0', '#7fe0ff'], art: shot.lighthouse, box: [690, -20, 360, 480] },
        { column: 4, to: 0.42, sky: ['#0a8fc0', '#a8f5ff'], art: shot.speedboat, box: [925, -35, 320, 320] }, // prettier-ignore
        {
          column: 4,
          from: 0.42,
          sky: ['#ff7a5a', '#ffd86a'],
          art: shot.seagull,
          box: [955, 240, 230, 230],
        },
      ],
      hero: { art: shot.hero, box: [345, 5, 510, 663] },
      logo: {
        words: [
          {
            text: 'BRICK',
            face: ['#fff06a', '#ff9a3c', '#ff3f6a'],
            side: '#7a1050',
            glow: '#ff5f7a',
          },
          {
            text: 'ISLAND',
            face: ['#b8fbff', '#3fc0f0', '#1560d0'],
            side: '#0a2a70',
            glow: '#4fd8ff',
          },
        ],
        wide: 1050,
        high: 150,
      },
    }),
  },

  'brick-shift': {
    shots: {
      hero: {
        subject: {
          type: 'figure',
          outfit: { head: '3626cp01', skin: 14, torso: 4, arms: 4, hips: 1, legs: 1 },
          pose: { arms: [120, 165], legs: [48, -38], head: 6 },
        },
        size: [1200, 1300],
        from: [-34, 4, 1.05],
        roll: -32,
        rim: ['#ff8a2e', '#3fe0ff'],
      },
      cube: { subject: { type: 'build', pieces: [{ partId: '3003', color: 22, x: 15, z: 15 }] }, size: [800, 800], from: [34, 24, 1.1], roll: 14, rim: ['#ff8a2e', '#3fe0ff'] }, // prettier-ignore
      walker: {
        subject: {
          type: 'figure',
          outfit: { head: '3626cp01', skin: 14, torso: 4, arms: 4, hips: 1, legs: 1 },
          pose: { arms: [-30, 34], legs: [30, -30] },
        },
        size: [900, 900],
        from: [-70, 4, 1.1],
        roll: 90,
        rim: ['#ff8a2e', '#3fe0ff'],
      },
    },
    card: (shot) => ({
      columns: [0, 235, 425, 775, 965, 1200],
      panels: [
        { column: 0, to: 0.5, sky: ['#ff8a2e', '#ffd84a'], art: shot.cube, box: [5, 35, 245, 245] }, // prettier-ignore
        { column: 0, from: 0.5, sky: ['#0a2a50', '#1ab0d0'], art: here('corridor'), box: [-60, 290, 480, 360] }, // prettier-ignore
        { column: 1, sky: ['#0f1b3d', '#1a7fc0', '#5fe8ff'], extra: robot(332, 225, 2.35) },
        { column: 2, sky: ['#101a44', '#1560a8', '#3fd8ff'], extra: tunnel(600, 250) },
        { column: 3, sky: ['#0a6a8a', '#0fa0b8'], extra: studs(790, 960, '#19b4cc'), art: shot.walker, box: [735, 60, 270, 270] }, // prettier-ignore
        { column: 4, to: 0.42, sky: ['#0f1b3d', '#1a7fc0'], art: here('chamber'), box: [930, -20, 460, 345] }, // prettier-ignore
        { column: 4, from: 0.42, sky: ['#ff5a2e', '#ffb03c'], extra: studs(960, 1220, '#ff8f4a') },
      ],
      hero: { art: shot.hero, box: [330, 5, 520, 563] },
      logo: {
        words: [
          {
            text: 'BRICK',
            face: ['#fff06a', '#ffab2e', '#ff5a1e'],
            side: '#7a1a2a',
            glow: '#ff8a2e',
          },
          {
            text: 'SHIFT',
            face: ['#c8fbff', '#3fd0f0', '#1560d0'],
            side: '#0a2a70',
            glow: '#3fe0ff',
            tilt: [0, 0, [3, 0.05], [8, 0.3], [15, 0.9]],
          },
        ],
        wide: 1030,
        high: 158,
      },
    }),
  },

  'brick-studio': {
    shots: {
      hero: {
        subject: {
          type: 'figure',
          outfit: { head: '3626bp05', skin: 14, torso: 1, arms: 1, hips: 72, legs: 72, headgear: { part: '3833', color: 14 } }, // prettier-ignore
          pose: { arms: [150, 14], legs: [10, -8], head: -6 },
        },
        size: [1000, 1300],
        from: [24, 0, 1.1],
        rim: ['#ff5fb0', '#ffe05a'],
      },
      house: { subject: { type: 'build', example: 'courtyard-house' }, size: [1000, 1000], from: [36, 22, 1.45], rim: ['#ffb03c', '#4fd8ff'] }, // prettier-ignore
      castle: { subject: { type: 'build', example: 'castle' }, size: [1000, 1000], from: [32, 20, 1.45], rim: ['#ff5f9a', '#ffb03c'] }, // prettier-ignore
      bakery: { subject: { type: 'build', example: 'bakery' }, size: [1000, 1000], from: [30, 14, 1.45], rim: ['#ff9ad0', '#ffe05a'] }, // prettier-ignore
      clock: { subject: { type: 'build', example: 'hill-valley' }, size: [1000, 1000], from: [20, 12, 1.5], rim: ['#ffb03c', '#4fd8ff'] }, // prettier-ignore
      tower: { subject: { type: 'build', example: 'dom-tower' }, size: [900, 1200], from: [30, 6, 1.35], rim: ['#ffb03c', '#ff5f9a'] }, // prettier-ignore
      train: { subject: { type: 'build', example: 'steam-train' }, size: [1000, 1000], from: [40, 14, 1.5], rim: ['#ffe05a', '#4fd8ff'] }, // prettier-ignore
    },
    card: (shot) => ({
      columns: [0, 235, 425, 775, 965, 1200],
      panels: [
        { column: 0, to: 0.5, sky: ['#5a2fd0', '#ff7ac0'], art: shot.castle, box: [-60, -20, 360, 360] }, // prettier-ignore
        { column: 0, from: 0.5, sky: ['#ff5a4a', '#ffc85a'], art: shot.train, box: [-175, 215, 520, 380] }, // prettier-ignore
        { column: 1, sky: ['#ff7a2e', '#ffd86a'], art: shot.tower, box: [135, -10, 400, 533] },
        { column: 2, sky: ['#3a1fb0', '#8a3fe0', '#ff7ac0'], extra: rays([600, 260], '#ffffff22') + sun(600, 250, 185, '#ffe98a', '#ff9a3c', 'sun') }, // prettier-ignore
        { column: 3, sky: ['#0a9a8a', '#c8f07a'], art: shot.bakery, box: [650, -10, 440, 440] },
        { column: 4, to: 0.42, sky: ['#1560d0', '#8fe8ff'], art: shot.house, box: [925, -30, 320, 320] }, // prettier-ignore
        { column: 4, from: 0.42, sky: ['#ff4f8a', '#ffb06a'], art: shot.clock, box: [905, 235, 330, 330] }, // prettier-ignore
      ],
      hero: { art: shot.hero, box: [345, 5, 510, 663] },
      logo: {
        words: [
          {
            text: 'BRICK',
            face: ['#fff06a', '#ffb52e', '#ff5a2e'],
            side: '#7a1a4a',
            glow: '#ff7a5a',
          },
          {
            text: 'STUDIO',
            face: ['#ffd0f4', '#c86aff', '#5a2fd0'],
            side: '#2a0a6a',
            glow: '#d88aff',
          },
        ],
        wide: 1050,
        high: 150,
      },
    }),
  },
};
