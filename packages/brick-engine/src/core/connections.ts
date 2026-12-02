/** How pieces join: hinges, side studs, top studs and receivers, clips and bars. */
import { MAX_BUILD_AREA } from './assembly.ts';
import type { Brick } from './assembly.ts';
import { mounting, sameFrame, tiltPivot, tiltPoint } from './geometry.ts';
import type { Point } from './geometry.ts';
import { EPSILON, dot } from './math.ts';
import { FACINGS } from './part-types.ts';
import type { Clip, Facing, Part, PartPoint, Tilt } from './part-types.ts';
import { getPart } from './parts.ts';
import { isValid } from './validity.ts';

/** A part's hinge pivot and axis where an upright piece puts them, in level LDU. */
function hingeLine(brick: Brick, part: Part) {
  const hinge = part.hinge!;
  const [x, y, z] = uprightPoint(brick, part, hinge.pivot);
  const along = (hinge.axis === 'x') === (brick.rotation % 180 === 0) ? 'x' : 'z';
  return { pivot: [x, -y, z] as Point, along };
}

/**
 * Whether a hinge top sits on a hinge base: their pivots meet, along the same axis, and a tilted
 * top turns about that very line.
 */
export function isHingePair(top: Brick, base: Brick): boolean {
  const topPart = getPart(top.partId);
  const basePart = getPart(base.partId);
  if (topPart.hinge?.role !== 'top' || basePart.hinge?.role !== 'base') return false;
  if (top.facing || base.facing || base.tilt || base.upsideDown || top.upsideDown) return false;
  const upper = hingeLine(top, topPart);
  const lower = hingeLine(base, basePart);
  if (
    upper.along !== lower.along ||
    upper.pivot.some((value, axis) => Math.abs(value - lower.pivot[axis]) > EPSILON)
  )
    return false;
  if (!top.tilt) return true;
  // The tilt turns about a line level across the way it leans, through the pivot.
  if (top.tilt.toward.endsWith(upper.along)) return false;
  const [pivotX, pivotY, pivotZ] = tiltPivot(top.tilt);
  return (
    Math.abs(pivotY - upper.pivot[1]) < EPSILON &&
    Math.abs(upper.along === 'x' ? pivotZ - upper.pivot[2] : pivotX - upper.pivot[0]) < EPSILON
  );
}

/**
 * The tilt that turns pieces on this hinge base's top by `angle` degrees toward `toward`, or
 * null when the base isn't a hinge or can't lean that way.
 */
export function getHingeTilt(base: Brick, toward: Facing, angle: number): Tilt | null {
  const part = getPart(base.partId);
  if (part.hinge?.role !== 'base' || base.facing || base.tilt) return null;
  const { pivot, along } = hingeLine(base, part);
  if (toward.endsWith(along)) return null;
  return {
    toward,
    angle,
    y: pivot[1] / 8,
    at: (along === 'x' ? pivot[2] : pivot[0]) / 20,
  };
}

/** A side stud's base as a key in whole LDU, from LDraw coordinates. */
const sideKey = (facing: Facing, [x, y, z]: Point) =>
  `${facing}:${Math.round(x)}:${Math.round(y)}:${Math.round(z)}`;

/** Upright part sites, studs and plates up from its min corner, in LDraw units. */
const partPoint = (x: number, y: number, z: number): Point => [x * 20, -y * 8, z * 20];

/**
 * The side studs a piece offers, keyed by facing and base position: an upright part's own side
 * studs, turned with it, or the top studs of a piece mounted on its side.
 */
export function getSideStuds(brick: Brick, part: Part = getPart(brick.partId)): string[] {
  // Tilted frames have no side-stud grid of their own.
  if (brick.tilt) return [];
  if (brick.facing) {
    const { place } = mounting(brick, part);
    return part.connections.topStuds.map((site) =>
      sideKey(brick.facing!, place(partPoint(site.x + 0.5, part.height, site.z + 0.5))),
    );
  }
  return (part.sideStuds ?? []).map((stud) => {
    let [x, z] = [stud.x, stud.z];
    if (brick.rotation === 90) [x, z] = [stud.z, part.width - stud.x];
    else if (brick.rotation === 180) [x, z] = [part.width - stud.x, part.depth - stud.z];
    else if (brick.rotation === 270) [x, z] = [part.depth - stud.z, stud.x];
    const facing = FACINGS[(FACINGS.indexOf(stud.facing) + brick.rotation / 90) % 4];
    return sideKey(facing, partPoint(brick.x + x, brick.y + stud.y, brick.z + z));
  });
}

/** The side studs a mounted piece's underside takes, keyed like getSideStuds. */
export function getSideReceivers(brick: Brick, part: Part = getPart(brick.partId)): string[] {
  if (!brick.facing) return [];
  const { place } = mounting(brick, part);
  return part.connections.bottomReceivers.map((site) =>
    sideKey(brick.facing!, place(partPoint(site.x + 0.5, 0, site.z + 0.5))),
  );
}

/**
 * A mounted piece slid the least way that sets its underside on one of `host`'s side studs
 * pointing the way it faces, or null when the host has none it can reach on the grid. The
 * piece keeps its facing and rotation; only its position moves.
 */
export function seatOnSideStuds(brick: Brick, host: Brick): Brick | null {
  if (!brick.facing) return null;
  const parse = (key: string) => {
    const [facing, ...point] = key.split(':');
    return { facing, point: point.map(Number) };
  };
  const studs = getSideStuds(host)
    .map(parse)
    .filter(({ facing }) => facing === brick.facing);
  if (!studs.length) return null;
  let best: Brick | null = null;
  let bestDistance = Infinity;
  for (const receiver of getSideReceivers(brick).map(parse))
    for (const stud of studs) {
      const [dx, dy, dz] = stud.point.map((value, axis) => value - receiver.point[axis]);
      const seated: Brick = {
        ...brick,
        x: Math.round((brick.x + dx / 20) * 10) / 10,
        // Mounted pieces step a quarter plate up or down, as half a stud is 1 1/4 plates.
        y: Math.round((brick.y - dy / 8) * 4) / 4,
        z: Math.round((brick.z + dz / 20) * 10) / 10,
      };
      const distance = Math.hypot(dx / 20, dy / 20, dz / 20);
      if (distance < bestDistance && isValid(seated, MAX_BUILD_AREA)) {
        best = seated;
        bestDistance = distance;
      }
    }
  return best;
}

export function getConnectionSites(
  brick: Brick,
  surface: 'top' | 'bottom',
  part: Part = getPart(brick.partId),
) {
  // Mounted pieces connect through side studs only, tilted ones only within their frame.
  if (brick.facing || brick.tilt) return [];
  return frameSites(brick, surface, part);
}

/** Stud and receiver centres as if the piece stood upright: within its frame, if tilted. */
export function frameSites(
  brick: Brick,
  surface: 'top' | 'bottom',
  part: Part = getPart(brick.partId),
) {
  if (brick.strung)
    return [brick, brick.strung].map((end) => ({
      x: end.x + 0.5,
      y: end.y + (surface === 'top' ? part.height : 0),
      z: end.z + 0.5,
    }));
  const sites = surface === 'top' ? part.connections.topStuds : part.connections.bottomReceivers;
  return sites.map((site) => {
    let x = site.x;
    let z = site.z;
    if (brick.rotation === 90) {
      x = site.z;
      z = part.width - 1 - site.x;
    } else if (brick.rotation === 180) {
      x = part.width - 1 - site.x;
      z = part.depth - 1 - site.z;
    } else if (brick.rotation === 270) {
      x = part.depth - 1 - site.z;
      z = site.x;
    }
    return {
      x: brick.x + x + 0.5,
      y: brick.y + (surface === 'top' ? part.height : 0),
      z: brick.z + z + 0.5,
    };
  });
}

/** Where a point of a part lands, in LDraw units, upright, mounted on its side or tilted. */
function placePoint(brick: Brick, part: Part, point: PartPoint): Point {
  if (brick.facing) return mounting(brick, part).place(partPoint(...point));
  const upright = uprightPoint(brick, part, point);
  if (!brick.tilt) return upright;
  const [x, y, z] = tiltPoint(brick.tilt, [upright[0], -upright[1], upright[2]]);
  return [x, -y, z];
}

/** Where a point of a part lands, in LDraw units, before any tilt. */
function uprightPoint(brick: Brick, part: Part, [x, y, z]: PartPoint): Point {
  let [across, along] = [x, z];
  if (brick.rotation === 90) [across, along] = [z, part.width - x];
  else if (brick.rotation === 180) [across, along] = [part.width - x, part.depth - z];
  else if (brick.rotation === 270) [across, along] = [part.depth - z, x];
  return partPoint(brick.x + across, brick.y + y, brick.z + along);
}

const AXES: Readonly<Record<Clip['axis'], PartPoint>> = {
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
};

const minus = (first: Point, second: Point): Point => [
  first[0] - second[0],
  first[1] - second[1],
  first[2] - second[2],
];

const length = (vector: Point) => Math.sqrt(dot(vector, vector));

export function hasClipsOrBars(part: Part): boolean {
  return !!(part.clips?.length || part.bars?.length);
}

/** A piece's bars as world segments in LDraw units. */
function getBars(brick: Brick, part: Part = getPart(brick.partId)) {
  return (part.bars ?? []).map((bar) => ({
    from: placePoint(brick, part, bar.from),
    to: placePoint(brick, part, bar.to),
  }));
}

/** A piece's clips: where each grips, in LDraw units, and the way the bar it holds runs. */
function getClips(brick: Brick, part: Part = getPart(brick.partId)) {
  return (part.clips ?? []).map((clip) => {
    const at = placePoint(brick, part, clip.at);
    const step = AXES[clip.axis];
    const ahead = placePoint(brick, part, [
      clip.at[0] + step[0],
      clip.at[1] + step[1],
      clip.at[2] + step[2],
    ]);
    return { at, direction: minus(ahead, at) };
  });
}

/** How far, in LDraw units, a clip may sit off a bar's centre line or past its ends. */
const GRIP_SLACK = 0.5;

/**
 * Each place one of `holder`'s clips grips one of `bar`'s bars (on its line, along it, within
 * it): where the clip sits and the way the bar runs, a unit vector, in LDraw units.
 */
export function getClipGrips(holder: Brick, bar: Brick): { at: Point; axis: Point }[] {
  const clips = getClips(holder);
  if (!clips.length) return [];
  const bars = getBars(bar);
  return clips.flatMap(({ at, direction }) =>
    bars.flatMap(({ from, to }) => {
      const axis = minus(to, from);
      const span = length(axis);
      const unit: Point = [axis[0] / span, axis[1] / span, axis[2] / span];
      const turn = dot(unit, direction) / length(direction);
      if (Math.abs(Math.abs(turn) - 1) > 1e-6) return [];
      const offset = minus(at, from);
      const along = dot(offset, unit);
      if (along < -GRIP_SLACK || along > span + GRIP_SLACK) return [];
      return length(minus(offset, [unit[0] * along, unit[1] * along, unit[2] * along])) < GRIP_SLACK
        ? [{ at, axis: unit }]
        : [];
    }),
  );
}

/** Whether one of `holder`'s clips grips one of `bar`'s bars. */
function grips(holder: Brick, bar: Brick): boolean {
  return getClipGrips(holder, bar).length > 0;
}

/**
 * A piece slid the least way that puts one of its bars through one of `host`'s clips, or one
 * of its clips onto one of the host's bars, keeping its pose; null when no bar and clip of the
 * two run the same way, or none lines up on the grid. The bar stays where it is along its
 * length as far as its ends allow, so the pointer picks where along it the clip grips.
 */
export function seatOnClips(brick: Brick, host: Brick): Brick | null {
  const pairs = [
    { clips: getClips(host), bars: getBars(brick), sign: 1 },
    { clips: getClips(brick), bars: getBars(host), sign: -1 },
  ];
  let best: Brick | null = null;
  let bestDistance = Infinity;
  for (const { clips, bars, sign } of pairs)
    for (const { at, direction } of clips)
      for (const { from, to } of bars) {
        const axis = minus(to, from);
        const span = length(axis);
        const unit: Point = [axis[0] / span, axis[1] / span, axis[2] / span];
        if (Math.abs(Math.abs(dot(unit, direction) / length(direction)) - 1) > 1e-6) continue;
        const along = Math.min(Math.max(dot(minus(at, from), unit), 0), span);
        const nearest: Point = [
          from[0] + unit[0] * along,
          from[1] + unit[1] * along,
          from[2] + unit[2] * along,
        ];
        // Move the bar onto the clip, or the clip onto the bar.
        const [dx, dy, dz] = minus(at, nearest).map((value) => value * sign);
        const seated: Brick = {
          ...brick,
          x: Math.round((brick.x + dx / 20) * 10) / 10,
          y: Math.round((brick.y - dy / 8) * 2) / 2,
          z: Math.round((brick.z + dz / 20) * 10) / 10,
        };
        const distance = Math.hypot(dx, dy, dz);
        if (
          distance < bestDistance &&
          isValid(seated, MAX_BUILD_AREA) &&
          hasClipConnection(seated, host)
        ) {
          best = seated;
          bestDistance = distance;
        }
      }
  return best;
}

/** Whether a clip on either piece grips a bar on the other. */
export function hasClipConnection(first: Brick, second: Brick): boolean {
  return grips(first, second) || grips(second, first);
}

export function hasStudConnection(
  support: Brick,
  brick: Brick,
  supportPart: Part = getPart(support.partId),
  part: Part = getPart(brick.partId),
): boolean {
  // A strung part's two ends stand at their own heights.
  if (!support.strung && !brick.strung && support.y + supportPart.height !== brick.y) return false;
  if (support.facing || brick.facing || !sameFrame(support, brick)) return false;
  const studs = new Set(frameSites(support, 'top', supportPart).map(studKey));
  return frameSites(brick, 'bottom', part).some((site) => studs.has(studKey(site)));
}

export const studKey = (site: { x: number; y: number; z: number }) =>
  `${site.y}:${site.x}:${site.z}`;
