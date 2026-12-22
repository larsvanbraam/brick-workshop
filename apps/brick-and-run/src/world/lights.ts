import { brickamiStructures } from './structures.ts';

/** Everything in Brickami that lights up at night: lampposts, bridge towers and floodlights. */

export interface StreetLight {
  /** The structure it stands on: knock that down and the light goes with it. */
  id: string;
  /** In world studs, and plates up to the lamp and to the ground it lights. */
  x: number;
  z: number;
  top: number;
  foot: number;
  kind: 'lamp' | 'tower' | 'flood' | 'glim';
}

const KINDS = [
  [/^lamp\d+$/, 'lamp'],
  [/^tower\d+$/, 'tower'],
  [/^light\d+$/, 'flood'],
  [/^glim\d+$/, 'glim'],
] as const;

const known = new Map<number, readonly StreetLight[]>();

export function streetLights(seed: number): readonly StreetLight[] {
  let lights = known.get(seed);
  if (!lights) {
    lights = brickamiStructures(seed).flatMap(({ id, bounds }) => {
      const kind = KINDS.find(([pattern]) => pattern.test(id))?.[1];
      if (!kind) return [];
      const [x, z] = [(bounds.x0 + bounds.x1) / 2, (bounds.z0 + bounds.z1) / 2];
      return [{ id, x, z, top: bounds.top - 1.5, foot: bounds.bottom, kind }];
    });
    known.set(seed, lights);
  }
  return lights;
}

/**
 * How far on the street lights are at a time of day: 0 by day, 1 from dusk to dawn. They start to
 * glow while the sun is still well up, and are fully on before it sets.
 */
export function lampLevel(time: number) {
  const sun = Math.sin((time - 0.25) * Math.PI * 2);
  return Math.max(0, Math.min(1, (0.3 - sun) / 0.24));
}
