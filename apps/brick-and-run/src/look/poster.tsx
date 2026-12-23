import type { CSSProperties } from 'react';
import car from './art/car.webp';
import cop from './art/cop.webp';
import duck from './art/duck.webp';
import faces from './art/faces.webp';
import hero from './art/hero.webp';
import logo from './art/logo.webp';
import shark from './art/shark.webp';
import sunset from './art/sunset.webp';

/** The game's poster taken apart: its logo, and its panels put up again as wide as a screen. */

const [WIDE, HIGH] = [1600, 900];
/** How far every upright line leans over from top to bottom, and how far a level one climbs. */
const LEAN = 130;
const CLIMB = 34;
const GUTTER = 7;

interface Panel {
  id: string;
  art: string;
  /** Where along the top its sides are, before they lean, and how far down its top and foot. */
  x: [number, number];
  y: [number, number];
  /** The picture's box. */
  box: [x: number, y: number, width: number, height: number];
  /** Which way it goes when the curtain does. */
  exit: [number, number];
}

// Past the edges by some, so that nothing shows there while they come and go.
const [ABOVE, BELOW] = [-60, HIGH + 60];
const PANELS: readonly Panel[] = [
  { id: 'shark', art: shark, x: [610, 870], y: [ABOVE, 440], box: [452, -40, 580, 516], exit: [0, -1] }, // prettier-ignore
  { id: 'faces', art: faces, x: [610, 870], y: [440, BELOW], box: [474, 400, 940, 526], exit: [0, 1] }, // prettier-ignore
  { id: 'sunset', art: sunset, x: [870, 1240], y: [ABOVE, BELOW], box: [724, -20, 548, 932], exit: [0, -1] }, // prettier-ignore
  { id: 'cop', art: cop, x: [1240, 1800], y: [ABOVE, 330], box: [1180, -70, 460, 460], exit: [1, 0] }, // prettier-ignore
  { id: 'car', art: car, x: [1240, 1800], y: [330, 610], box: [1130, 290, 540, 324], exit: [1, 0] }, // prettier-ignore
  { id: 'duck', art: duck, x: [1240, 1800], y: [610, BELOW], box: [1110, 540, 520, 440], exit: [1, 0] }, // prettier-ignore
];

const leant = (x: number, y: number) => x - (LEAN * y) / HIGH;
const outline = (corners: readonly [number, number][]) =>
  corners.map((corner) => corner.join()).join(' ');

function corners({ x: [left, right], y: [top, foot] }: Panel) {
  // A level edge climbs to the right, unless it is out of sight.
  const point = (x: number, y: number, side: 1 | -1): [number, number] => {
    const at = y === ABOVE || y === BELOW ? y : y - ((x - left) / 370) * CLIMB + side * GUTTER;
    return [leant(x, at), at];
  };
  return outline([
    point(left + GUTTER, top, 1),
    point(right - GUTTER, top, 1),
    point(right - GUTTER, foot, -1),
    point(left + GUTTER, foot, -1),
  ]);
}

export function PosterArt() {
  return (
    <div className="poster" aria-hidden>
      <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="xMinYMid slice">
        <defs>
          {PANELS.map((panel) => (
            <clipPath key={panel.id} id={`poster-${panel.id}`}>
              <polygon points={corners(panel)} />
            </clipPath>
          ))}
          <linearGradient id="poster-dusk" x2="0" y2="1">
            <stop stopColor="#2b0a6b" />
            <stop offset="1" stopColor="#0b0514" />
          </linearGradient>
        </defs>
        <rect className="poster-back" x="-200" y="-200" width="2000" height="1300" />
        {PANELS.map(({ id, art, box: [x, y, width, height], exit }, index) => (
          <g
            key={id}
            className="poster-panel"
            style={{ '--n': index, '--x': exit[0], '--y': exit[1] } as CSSProperties}
          >
            <g clipPath={`url(#poster-${id})`}>
              <image
                className="poster-picture"
                href={art}
                {...{ x, y, width, height }}
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
          </g>
        ))}
        <polygon
          className="poster-slab"
          points={outline([
            [-400, ABOVE],
            [leant(610 - GUTTER, ABOVE), ABOVE],
            [leant(610 - GUTTER, BELOW), BELOW],
            [-400, BELOW],
          ])}
        />
        <g className="poster-hero">
          <image href={hero} x="690" y="95" width="660" height="851" />
        </g>
      </svg>
    </div>
  );
}

export function PosterLogo() {
  return <img src={logo} alt="" width={1300} height={368} draggable={false} />;
}
