import { BANK_YARDS } from '../map/map.ts';
import type { Square } from '../map/map.ts';

/** Where money is kept in Brickami: a vault in each bank, and safes people thought nobody would find. */

export interface Safe {
  id: string;
  /** Its middle, in world studs, the layer it stands on and which way its door is: 0 is +z, 1 is +x and so on. */
  x: number;
  z: number;
  layer: number;
  face: number;
  size: { wide: number; deep: number; high: number };
  /** Studs in it. */
  holds: number;
  /** Said on finding what is in it, for one that is hidden. */
  line: string;
  /** The bank it is the vault of. */
  bank?: number;
}

const SMALL = { wide: 2.8, deep: 2.4, high: 3 } as const;
const VAULT = { wide: 5.6, deep: 4, high: 5.6 } as const;

/** A bank's own corner, a stud in from its yard's, and where things are in it, from there. */
export const bankCorner = (yard: Square) => ({ x: yard.x0 + 3, z: yard.z0 + 1 });
export const BANK_SPOTS = {
  vault: { x: 14, z: 3.4 },
  guard: { x: 20.5, z: 17 },
  teller: { x: 6, z: 9.8 },
} as const;

const hidden: readonly (Omit<Safe, 'id' | 'size'> & { size?: Safe['size'] })[] = [
  { x: 1686, z: 721, layer: 4, face: 2, holds: 180, line: 'The farmer’s savings. Under a cow, on paper.' },
  { x: 1658, z: 2288, layer: 4, face: 1, holds: 320, line: 'Declared at customs as “heavy sandwiches”.' },
  { x: 1785, z: 1915, layer: 4, face: 0, holds: 240, line: 'The strike fund. They will have to work after all.' },
  { x: 1008, z: 417, layer: 4, face: 2, holds: 260, line: 'Somebody retired to North Key on less than this.' },
  { x: 1827, z: 299, layer: 5, face: 1, holds: 350, line: 'So this is what the cabin was for.' },
  { x: 1578, z: 384, layer: 60, face: 0, holds: 600, line: 'Whoever carried a safe up a mountain deserved better.' },
  { x: 1861, z: 1275, layer: 4, face: 0, holds: 420, line: 'Swamp money. It is a little damp, and it blinks.' },
  { x: 319, z: 2101, layer: 4, face: 0, holds: 380, line: 'Lost luggage. Finally, somebody claims it.' },
  { x: 194, z: 917, layer: 3, face: 0, holds: 220, line: 'Offshore banking. Well. On-shore.' },
  { x: 1496, z: 1020, layer: 4, face: 0, holds: 280, line: 'Petty cash. Rather a lot of petty.' },
  { x: 577, z: 565, layer: 4, face: 0, holds: 200, line: 'The change from every sale on the Mile.' },
  { x: 1491, z: 1564, layer: 4, face: 0, holds: 260, line: 'A college fund. Architecture, by the look of it.' },
]; // prettier-ignore

export const HIDDEN_SAFES: readonly Safe[] = hidden.map((safe, i) => ({
  size: SMALL,
  ...safe,
  id: `safe${i}`,
}));

export const VAULTS: readonly Safe[] = BANK_YARDS.map((yard, bank) => {
  const corner = bankCorner(yard);
  return {
    id: `vault${bank}`,
    x: corner.x + BANK_SPOTS.vault.x,
    z: corner.z + BANK_SPOTS.vault.z,
    layer: 4,
    face: 0,
    size: VAULT,
    holds: [3000, 3600][bank]!,
    line: '',
    bank,
  };
});

export const SAFES: readonly Safe[] = [...VAULTS, ...HIDDEN_SAFES];
export const safeById = (id: string) => SAFES.find((safe) => safe.id === id) ?? null;

const WAYS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
/** Where somebody stands to work on its door. */
export function beforeDoor({ x, z, face, size }: Safe) {
  const [dx, dz] = WAYS[face]!;
  const out = size.deep / 2 + 1.3;
  return { x: x + dx * out, z: z + dz * out };
}
