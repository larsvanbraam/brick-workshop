import { COLORS } from '@brick-workshop/engine';
import type { GameMap } from '@brick-workshop/game/game.ts';
import type { Biome } from '@brick-workshop/game/world/terrain.ts';
import { METRO_STOPS, districtOf, middleOf } from './map.ts';
import { RAILS, alongLine, betweenStops, isUnder, metroLine } from '../metro/under.ts';
import { brickamiColumn } from './column.ts';
import { brickamiStructures } from '../city/structures.ts';

/** Brickami from above, for the map: bright streets through a violet town, as if drawn in neon. */

export const MAP_BOUNDS = { x0: 50, z0: 0, x1: 2080, z1: 2440 } as const;
/** Studs per pixel. */
export const MAP_STEP = 5;
const WIDTH = (MAP_BOUNDS.x1 - MAP_BOUNDS.x0) / MAP_STEP;
const HEIGHT = (MAP_BOUNDS.z1 - MAP_BOUNDS.z0) / MAP_STEP;

/** Studs across the corner map underground: the stops lie some four times as far apart as below. */
const UNDER_SPAN = 800;
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, dz);

/**
 * Where the map shows somebody. Underground that is between the stops they are between, or a stop and
 * the end of the bridge; from further up, as they go by faster than the train does.
 */
export function locate(x: number, z: number): ReturnType<NonNullable<GameMap['locate']>> {
  if (!isUnder(z)) return { x, z };
  const along = alongLine(x, z);
  const { from, to, start, end } = betweenStops(along);
  const spot = (stop: number | null, bridge: number) =>
    stop === null ? { x: bridge, z: RAILS.z } : middleOf(METRO_STOPS[stop]!.square);
  const [a, b] = [spot(from, RAILS.to), spot(to, RAILS.from)];
  const share = (along - start) / (end - start);
  const track = (metroLine().path.pointAt(along).angle * Math.PI) / 180;
  return {
    x: a.x + (b.x - a.x) * share,
    z: a.z + (b.z - a.z) * share,
    span: UNDER_SPAN,
    turn: yawTo(b.x - a.x, b.z - a.z) - yawTo(Math.cos(track), Math.sin(track)),
  };
}

const GROUND: Partial<Record<Biome, number>> = {
  sea: 0x24106b,
  beach: 0xffb06e,
  meadow: 0x1fa596,
  forest: 0x147a78,
  rock: 0x7a66a8,
  road: 0xffd9ea,
  pavement: 0x6a56a8,
  yard: 0x2bb8a2,
  field: 0x1c9a8c,
  marsh: 0x1a7f70,
  river: 0x3a22a0,
};
/** What the roofs and crops, in their own colours, lean toward, and how far. */
const DUSK = 0x342a78;
const LEAN = 0.5;
const channel = (color: number, shift: number) => (color >> shift) & 255;
const dusky = (color: number) =>
  [16, 8, 0].reduce(
    (sum, shift) =>
      sum | (Math.round(channel(color, shift) * (1 - LEAN) + channel(DUSK, shift) * LEAN) << shift),
    0,
  );

const hexOf = new Map(COLORS.map((color) => [color.id, Number.parseInt(color.hex.slice(1), 16)]));

export function drawBrickami(seed: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const put = (px: number, py: number, color: number, shade = 1) => {
    if (px < 0 || py < 0 || px >= WIDTH || py >= HEIGHT) return;
    const i = (py * WIDTH + px) * 4;
    pixels[i] = ((color >> 16) & 255) * shade;
    pixels[i + 1] = ((color >> 8) & 255) * shade;
    pixels[i + 2] = (color & 255) * shade;
    pixels[i + 3] = 255;
  };
  for (let py = 0; py < HEIGHT; py++)
    for (let px = 0; px < WIDTH; px++) {
      const [x, z] = [MAP_BOUNDS.x0 + px * MAP_STEP + 2, MAP_BOUNDS.z0 + py * MAP_STEP + 2];
      const column = brickamiColumn(seed, x, z);
      const shade = column.water ? 0.85 + column.height * 0.07 : 0.88 + column.height * 0.012;
      // The farm's fields in the colour of what grows there.
      const crop = column.biome === 'field' && districtOf(x, z) === 'farm';
      const ground = crop ? dusky(hexOf.get(column.paint ?? 70)!) : GROUND[column.biome];
      put(px, py, ground ?? 0x888888, shade);
    }
  for (const { bounds, color, block } of brickamiStructures(seed)) {
    if (block === false || isUnder(bounds.z0)) continue;
    for (let z = bounds.z0; z < bounds.z1; z += MAP_STEP)
      for (let x = bounds.x0; x < bounds.x1; x += MAP_STEP)
        put(
          Math.floor((x - MAP_BOUNDS.x0) / MAP_STEP),
          Math.floor((z - MAP_BOUNDS.z0) / MAP_STEP),
          dusky(hexOf.get(color) ?? 0x888888),
          0.82,
        );
  }
  return pixels;
}
