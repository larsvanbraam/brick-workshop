/**
 * Draws a share image in the style of the poster: pictures in leaning panels with ink between them, a hero
 * cut out over them, dots all over and the name in brick letters along the foot. Everything is one SVG.
 */

export const [WIDE, HIGH] = [1200, 630];
const INK = '#0b0514';
const CREAM = '#fff3d6';
/** How far an upright line leans over from top to bottom, and how far a level one climbs to the right. */
const LEAN = 44;
const CLIMB = 0.09;
const GUTTER = 5;

/** Letters ten high, of strokes nearly three wide with their corners cut: an outline, and holes. */
const LETTERS = {
  A: ['1.4,0 6.4,0 7.8,1.4 7.8,10 5.1,10 5.1,7 2.7,7 2.7,10 0,10 0,1.4', '2.7,2.4 5.1,2.4 5.1,4.7 2.7,4.7'], // prettier-ignore
  B: ['0,0 6.6,0 7.8,1.2 7.8,4 6.9,5 7.8,6 7.8,8.8 6.6,10 0,10', '2.7,2.3 5.1,2.3 5.1,3.9 2.7,3.9', '2.7,6.1 5.1,6.1 5.1,7.7 2.7,7.7'], // prettier-ignore
  C: ['1.2,0 6.6,0 7.8,1.2 7.8,3.7 5.1,3.7 5.1,2.4 2.7,2.4 2.7,7.6 5.1,7.6 5.1,6.3 7.8,6.3 7.8,8.8 6.6,10 1.2,10 0,8.8 0,1.2'], // prettier-ignore
  D: ['0,0 6.2,0 7.8,1.6 7.8,8.4 6.2,10 0,10', '2.7,2.4 4.5,2.4 5.1,3 5.1,7 4.5,7.6 2.7,7.6'],
  F: ['0,0 7.4,0 7.4,2.5 2.7,2.5 2.7,3.9 6.4,3.9 6.4,6.3 2.7,6.3 2.7,10 0,10'],
  H: ['0,0 2.7,0 2.7,3.7 5.1,3.7 5.1,0 7.8,0 7.8,10 5.1,10 5.1,6.2 2.7,6.2 2.7,10 0,10'],
  I: ['0,0 2.8,0 2.8,10 0,10'],
  K: ['0,0 2.7,0 2.7,3.5 4.9,0 8.1,0 5.2,4.9 8.1,10 4.9,10 2.7,6.2 2.7,10 0,10'],
  L: ['0,0 2.7,0 2.7,7.5 6.8,7.5 6.8,10 0,10'],
  N: ['0,0 2.7,0 5.2,4.6 5.2,0 7.9,0 7.9,10 5.2,10 2.7,5.4 2.7,10 0,10'],
  O: ['1.2,0 6.6,0 7.8,1.2 7.8,8.8 6.6,10 1.2,10 0,8.8 0,1.2', '2.7,2.4 5.1,2.4 5.1,7.6 2.7,7.6'],
  R: ['0,0 6.6,0 7.8,1.2 7.8,4.9 6.8,5.9 7.8,6.9 7.8,10 5.1,10 5.1,6.9 2.7,6.9 2.7,10 0,10', '2.7,2.3 5.1,2.3 5.1,4.6 2.7,4.6'], // prettier-ignore
  S: ['1.2,0 6.6,0 7.8,1.2 7.8,3.2 5.1,3.2 5.1,2.3 2.7,2.3 2.7,3.8 6.6,3.8 7.8,5 7.8,8.8 6.6,10 1.2,10 0,8.8 0,6.8 2.7,6.8 2.7,7.7 5.1,7.7 5.1,6.1 1.2,6.1 0,4.9 0,1.2'], // prettier-ignore
  T: ['0,0 7.6,0 7.6,2.5 5.15,2.5 5.15,10 2.45,10 2.45,2.5 0,2.5'],
  U: ['0,0 2.7,0 2.7,7.6 5.1,7.6 5.1,0 7.8,0 7.8,8.8 6.6,10 1.2,10 0,8.8'],
  W: ['0,0 2.6,0 2.6,7.4 4.1,7.4 4.1,2.8 6.5,2.8 6.5,7.4 8,7.4 8,0 10.6,0 10.6,8.8 9.4,10 1.2,10 0,8.8'], // prettier-ignore
};
const points = (outline) => outline.split(' ').map((point) => point.split(',').map(Number));
const widthOf = (letter) => Math.max(...points(LETTERS[letter][0]).map(([x]) => x));

/** A letter's outline with studs along whatever of it is level with its top. */
function letterPath(letter) {
  const [outline, ...holes] = LETTERS[letter].map(points);
  const [STUD, APART, TALL] = [0.86, 1.36, 0.46];
  const studded = [];
  outline.forEach(([x, y], index) => {
    studded.push([x, y]);
    const [nx, ny] = outline[(index + 1) % outline.length];
    if (y !== 0 || ny !== 0 || nx <= x) return;
    const many = Math.max(1, Math.round((nx - x) / APART));
    const step = (nx - x) / many;
    for (let i = 0; i < many; i++) {
      const from = x + step * (i + 0.5) - STUD / 2;
      studded.push([from, 0], [from, -TALL], [from + STUD, -TALL], [from + STUD, 0]);
    }
  });
  const draw = (corners) => `M${corners.map((corner) => corner.map((n) => +n.toFixed(3)).join()).join('L')}Z`; // prettier-ignore
  return [studded, ...holes].map(draw).join('');
}

/**
 * Words in brick letters, `high` pixels, their left foot at `x`, `y`. Each word is
 * `{ text, face: [top, middle, foot], side, glow, tilt }`; `tilt` turns each letter by so many degrees.
 */
function lettering({ words, x, y, high, climb = 3.6, gap = 3.4 }) {
  const unit = high / 10;
  const SPACE = 0.85;
  const DEEP = 1.15;
  const layers = [[], [], [], [], []];
  const defs = [];
  let at = 0;
  words.forEach(({ text, face, side, glow, tilt = [] }, w) => {
    defs.push(
      `<linearGradient id="face${w}" gradientUnits="userSpaceOnUse" x1="0" y1="-0.4" x2="0" y2="10">${face.map((color, i) => `<stop offset="${i / (face.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`,
    );
    [...text].forEach((letter, l) => {
      const path = letterPath(letter);
      const wide = widthOf(letter);
      const [turn = 0, down = 0] = [tilt[l] ?? 0].flat();
      const place = `transform="translate(${at.toFixed(3)} ${down}) rotate(${turn} ${wide / 2} 10)"`;
      const id = `letter${w}-${l}`;
      const deep = (style) =>
        [0, 0.25, 0.5, 0.75, 1].map((s) => `<path d="${path}" ${style} transform="translate(${-DEEP * 0.42 * s} ${DEEP * s})"/>`).join(''); // prettier-ignore
      const line = (color, width) => `fill="${color}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"`; // prettier-ignore
      layers[0].push(`<g ${place}>${deep(line(glow, 2.1))}</g>`);
      layers[1].push(`<g ${place}>${deep(line(CREAM, 1.5))}</g>`);
      layers[2].push(`<g ${place}>${deep(line(INK, 0.95))}</g>`);
      defs.push(`<clipPath id="${id}"><path d="${path}" clip-rule="evenodd"/></clipPath>`);
      // Courses of bricks, every other one half a brick along.
      let seams = '';
      const COURSE = 10 / 6;
      const BRICK = 2.7;
      for (let row = 0; row < 6; row++) {
        const top = row * COURSE;
        seams += `M-1 ${top}H12`;
        for (let c = row % 2 ? BRICK / 2 : 0; c < 12; c += BRICK) seams += `M${c} ${top}V${top + COURSE}`; // prettier-ignore
      }
      layers[3].push(`<g ${place}>${deep(`fill="${side}" fill-rule="evenodd"`)}</g>`);
      layers[4].push(
        `<g ${place}><path d="${path}" fill="url(#face${w})" fill-rule="evenodd" stroke="${INK}" stroke-width="0.16" stroke-linejoin="round"/>` +
          `<g clip-path="url(#${id})" fill="none"><path d="${seams}" stroke="${side}" stroke-opacity="0.5" stroke-width="0.09"/>` +
          `<path d="${seams}" transform="translate(0.08 0.09)" stroke="#fff" stroke-opacity="0.35" stroke-width="0.07"/>` +
          `<path d="${path}" stroke="#fff" stroke-opacity="0.75" stroke-width="0.3" transform="translate(0.16 0.18)"/></g></g>`,
      );
      at += wide + SPACE;
    });
    at += gap - SPACE;
  });
  return {
    width: (at - gap) * unit,
    svg: `<defs>${defs.join('')}</defs><g transform="translate(${x} ${y - high}) skewY(${-climb}) scale(${unit})">${layers.map((layer) => layer.join('')).join('')}</g>`,
  };
}

const leant = (x, y) => x - (LEAN * (y - HIGH / 2)) / HIGH;

/** Rays from a point, for behind a hero. */
function rays([x, y], color, many = 14) {
  let path = '';
  for (let i = 0; i < many; i++) {
    const [a, b] = [i, i + 0.5].map((n) => (n / many) * Math.PI * 2);
    path += `M${x} ${y}L${x + Math.cos(a) * 1500} ${y + Math.sin(a) * 1500}L${x + Math.cos(b) * 1500} ${y + Math.sin(b) * 1500}Z`; // prettier-ignore
  }
  return `<path d="${path}" fill="${color}"/>`;
}

/**
 * The whole card. `columns` are where the uprights are, `panels` what is between them, each
 * `{ column, from, to, sky, art, box, extra }` with `from` and `to` shares of the height, and
 * `hero` `{ art, box }`.
 */
export function card({ columns, panels, hero, logo, picture, dots = 0.15 }) {
  // Pictures of bricks by themselves come out paler than the poster's.
  const vivid = dots ? 'style="filter: contrast(1.14) saturate(1.22)"' : '';
  const defs = [];
  let body = '';
  panels.forEach((panel, index) => {
    const { column, from = 0, to = 1, sky, art, box, extra = '', dim = '' } = panel;
    const [left, right] = [columns[column], columns[column + 1]];
    const corner = (x, share, side) => {
      const level = share === 0 ? -40 : share === 1 ? HIGH + 40 : share * HIGH - (x - (left + right) / 2) * CLIMB + side * GUTTER; // prettier-ignore
      return `${leant(x, level)},${level}`;
    };
    const [l, r] = [left <= 0 ? -60 : left + GUTTER, right >= WIDE ? WIDE + 60 : right - GUTTER];
    const outline = [corner(l, from, 1), corner(r, from, 1), corner(r, to, -1), corner(l, to, -1)].join(' '); // prettier-ignore
    const [y0, y1] = [from * HIGH, to * HIGH];
    defs.push(
      `<clipPath id="panel${index}"><polygon points="${outline}"/></clipPath>`,
      `<linearGradient id="sky${index}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${y0}" y2="${y1}">${sky.map((color, i) => `<stop offset="${i / (sky.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`,
    );
    body += `<g clip-path="url(#panel${index})"><rect x="-80" y="-80" width="1400" height="800" fill="url(#sky${index})"/>${extra}`;
    if (art)
      body += `<image href="${art}" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" preserveAspectRatio="xMidYMid slice" ${vivid}/>`;
    body += `<rect x="-80" y="-80" width="1400" height="800" fill="url(#dots)" opacity="${dots}"/>${dim}</g>`;
  });
  if (hero) {
    defs.push(
      // An ink line round it and a cream one round that, as if cut out of paper.
      `<filter id="cutout" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">` +
        `<feMorphology in="SourceAlpha" operator="dilate" radius="7" result="wide"/><feGaussianBlur in="wide" stdDeviation="0.8"/><feComponentTransfer result="wideS"><feFuncA type="linear" slope="3" intercept="-1"/></feComponentTransfer>` +
        `<feFlood flood-color="${CREAM}"/><feComposite in2="wideS" operator="in" result="paper"/>` +
        `<feMorphology in="SourceAlpha" operator="dilate" radius="3.4" result="near"/><feGaussianBlur in="near" stdDeviation="0.6"/><feComponentTransfer result="nearS"><feFuncA type="linear" slope="3" intercept="-1"/></feComponentTransfer>` +
        `<feFlood flood-color="${INK}"/><feComposite in2="nearS" operator="in" result="ink"/>` +
        `<feMerge><feMergeNode in="paper"/><feMergeNode in="ink"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    );
    const [x, y, w, h] = hero.box;
    body += `<g ${hero.cut === false ? '' : 'filter="url(#cutout)"'}><image href="${hero.art}" x="${x}" y="${y}" width="${w}" height="${h}" ${hero.cut === false ? '' : vivid}/></g>`;
  }
  body += `<rect width="${WIDE}" height="${HIGH}" fill="url(#foot)"/>`;
  if (picture) {
    const [x, y, w, h] = picture.box;
    body += `<image href="${picture.art}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  }
  if (logo) {
    const { width } = lettering({ ...logo, x: 0, y: 0, high: 100 });
    const high = Math.min(logo.high ?? 160, (logo.wide / width) * 100);
    const wide = (width / 100) * high;
    body += lettering({ ...logo, x: (WIDE - wide) / 2 + 8, y: logo.y ?? 590, high }).svg;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${HIGH}" viewBox="0 0 ${WIDE} ${HIGH}">` +
    `<defs><pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="1.7" fill="#1a0533"/></pattern>` +
    `<linearGradient id="foot" x2="0" y2="1"><stop offset="0.55" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.62"/></linearGradient>${defs.join('')}</defs>` +
    `<rect width="${WIDE}" height="${HIGH}" fill="${INK}"/>${body}` +
    // The frame.
    `<rect x="5" y="5" width="${WIDE - 10}" height="${HIGH - 10}" fill="none" stroke="${INK}" stroke-width="10"/></svg>`
  );
}

export { rays };
