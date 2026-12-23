import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { CITY_LAYER, METRO_STOPS, STAIRS } from '../../world/map/map.ts';
import { DECK, RAILS, TUNNEL } from '../../world/metro/under.ts';
import { BORE } from '../../world/metro/viaduct.ts';

/**
 * The dark where a way leads on to somewhere that is really far off: the two tunnels the metro's bridge
 * runs between, and the stairs down to its stops. It gets darker and darker there until there is nothing
 * to be seen.
 */

/** In how many veils it gets dark. */
const VEILS = 6;

interface Mouth {
  /** Where it is wholly dark, in world studs, and which way out is. */
  x: number;
  z: number;
  out: readonly [x: -1 | 0 | 1, z: 0 | 1];
  wide: number;
  /** From and to which height, in plates, and how deep the dark is. */
  bottom: number;
  top: number;
  deep: number;
}

const MOUTHS: readonly Mouth[] = [
  ...(
    [
      [RAILS.from, -1],
      [RAILS.to, 1],
    ] as const
  ).map(([x, way]): Mouth => ({
    x,
    z: RAILS.z,
    out: [way, 0],
    wide: BORE * 2,
    bottom: DECK * 3,
    top: TUNNEL.roof * 3,
    deep: 14,
  })),
  ...METRO_STOPS.map(({ square }): Mouth => ({
    x: (square.x0 + square.x1) / 2,
    z: square.z0 + STAIRS.front - STAIRS.deep,
    out: [0, 1],
    wide: STAIRS.half * 2,
    bottom: 3,
    top: CITY_LAYER * 3 + 18,
    deep: 4,
  })),
];

export function Tunnels({
  frame,
  isDrawn,
}: {
  frame: number;
  /** Whether a chunk of the world is on show: there is no dark before there is a tunnel. */
  isDrawn: (key: string) => boolean;
}) {
  // Kept for as long as the page is open, like the street lights.
  const dark = useMemo(() => {
    const group = new Group();
    const black = new MeshBasicMaterial({ color: '#000' });
    const veil = new MeshBasicMaterial({
      color: '#000',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    for (const { x, z, out, wide, bottom, top, deep } of MOUTHS) {
      const mouth = new Group();
      mouth.name = chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
      group.add(mouth);
      const height = (top - bottom) * (LAYER / 3);
      const sheet = new PlaneGeometry(wide, height);
      for (let i = 0; i <= VEILS; i++) {
        const mesh = new Mesh(sheet, i ? veil : black);
        const off = 0.05 + (i / VEILS) * deep;
        const at = toScene({ x: x + out[0] * off, z: z + out[1] * off }, frame);
        mesh.position.set(at.x, bottom * (LAYER / 3) + height / 2, at.z);
        // Each faces the way out, so that whoever comes out does not look through any.
        mesh.rotation.y = out[1] ? Math.PI : (out[0] * Math.PI) / 2;
        // The furthest first, whatever the camera makes of it.
        mesh.renderOrder = i;
        mesh.raycast = () => {};
        mouth.add(mesh);
      }
    }
    return group;
  }, [frame]);
  useFrame(() => {
    for (const mouth of dark.children) mouth.visible = isDrawn(mouth.name);
  });
  return <primitive object={dark} />;
}
