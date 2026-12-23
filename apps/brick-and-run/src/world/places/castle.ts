import { hash2 } from '@brick-workshop/game/world/noise.ts';
import type { Biome } from '@brick-workshop/game/world/terrain.ts';

/**
 * Castle Clutchalot, in the pines under Mount Brickmore: its ground, from the forest road over the moat
 * to the courtyard. In world studs, with the gate to the north; `builds/keep.ts` has what stands on it.
 */

/** The curtain wall's outside, a square, and the layer its ground is levelled to. */
export const CASTLE = { x0: 1748, z0: 216, size: 56, layer: 8 } as const;
/** Studs across the moat, its water and its bed, in layers. */
export const MOAT = { width: 10, water: 7, bed: 5 } as const;
export const CASTLE_MIDDLE = {
  x: CASTLE.x0 + CASTLE.size / 2,
  z: CASTLE.z0 + CASTLE.size / 2,
} as const;
/** How far out from the middle of a wall's end a corner tower reaches, and the gate from its wall. */
export const CORNER = { out: 4, size: 14 } as const;
export const GATE = { out: 2, width: 24 } as const;
/** The keep's corner, in from the outside of the walls. */
export const KEEP_AT = { x: 29, z: 31 } as const;
/** Its size: studs to a side, steps of a brick to a storey, the plates those come to with its floor. */
export const KEEP = { side: 20, steps: 6, storey: 19, storeys: 6 } as const;
/** Excalibrick, in its stone in the middle of the keep's roof, and the layer that roof is at. */
export const SWORD = {
  x: CASTLE.x0 + KEEP_AT.x + KEEP.side / 2,
  z: CASTLE.z0 + KEEP_AT.z + KEEP.side / 2,
  layer: CASTLE.layer + (KEEP.storeys * KEEP.storey) / 3,
} as const;
/** The track from the forest road to the drawbridge. */
export const TRACK = {
  x0: CASTLE_MIDDLE.x - 5,
  x1: CASTLE_MIDDLE.x + 5,
  z0: 186,
  z1: CASTLE.z0 - MOAT.width,
} as const;
const ROAD_LAYER = 4;
/** Studs over which the bank round the moat turns back into woods. */
const BANK = 7;

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

interface Ground {
  height: number;
  water: number;
  biome?: Biome;
  paint?: number;
}

/** The ground at a stud, given how high the woods are there; null out of the castle's reach. */
export function castleGround(x: number, z: number, woods: number): Ground | null {
  const { x0, z0, size, layer } = CASTLE;
  if (x < x0 - 24 || x > x0 + size + 24 || z < TRACK.z0 || z > z0 + size + 24) return null;
  const [cx, cz] = [x + 0.5, z + 0.5];
  if (x >= TRACK.x0 && x < TRACK.x1 && z < TRACK.z1) {
    const up = (z - TRACK.z0) / (TRACK.z1 - 4 - TRACK.z0);
    const height = Math.round(ROAD_LAYER + (layer - ROAD_LAYER) * Math.min(1, up));
    return { height, water: 0, biome: 'field', paint: hash2(5, x, z) < 0.3 ? 19 : 28 };
  }
  /** Studs outside the wall. */
  const out = Math.hypot(
    Math.max(x0 - cx, 0, cx - x0 - size),
    Math.max(z0 - cz, 0, cz - z0 - size),
  );
  const { size: round, out: reach } = CORNER;
  const middle = size / 2 + reach - round / 2;
  const dx = Math.abs(cx - CASTLE_MIDDLE.x);
  const dz = Math.abs(cz - CASTLE_MIDDLE.z);
  const tower = Math.hypot(dx - middle, dz - middle) < round / 2 + 0.6;
  const gate = dx < GATE.width / 2 && cz < z0 && cz > z0 - GATE.out;
  if (!out || tower || gate) {
    // Trodden earth, with a paler way from the gate to the keep's door.
    const dice = hash2(3, x, z);
    const way = dx < 4 && cz < CASTLE_MIDDLE.z + 2;
    const paint = way ? (dice < 0.3 ? 71 : 19) : dice < 0.22 ? 72 : dice < 0.45 ? 19 : 28;
    return { height: layer, water: 0, biome: 'pavement', paint };
  }
  if (out <= MOAT.width) {
    // Shelving on the outside, so whoever falls in can walk out.
    const height = Math.min(layer - 1, MOAT.bed + Math.max(0, Math.ceil(out - MOAT.width + 2)));
    return { height, water: MOAT.water, biome: 'river' };
  }
  if (out > MOAT.width + BANK) return null;
  const height = Math.round(
    layer + (woods - layer) * smoothstep(MOAT.width + 1, MOAT.width + BANK, out),
  );
  return { height, water: 0, ...(out < MOAT.width + 3 ? { biome: 'meadow' } : {}) };
}
