import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { DECK, RAILS, TUNNEL } from '../../world/metro/under.ts';
import { BORE } from '../../world/metro/viaduct.ts';

/**
 * The dark in the two tunnels the metro's bridge runs between. The line stops a few studs in, to go on
 * far underground, so it gets darker and darker there until there is nothing to be seen.
 */

/** How deep the dark is, in studs, and in how many veils. */
const [DEEP, VEILS] = [14, 6];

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
    const height = (TUNNEL.roof - DECK) * LAYER;
    const sheet = new PlaneGeometry(BORE * 2, height);
    const black = new MeshBasicMaterial({ color: '#000' });
    const veil = new MeshBasicMaterial({
      color: '#000',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    // Each faces the bridge, so that whoever comes out does not look through any.
    for (const [end, out] of [
      [RAILS.from, -1],
      [RAILS.to, 1],
    ] as const) {
      const tunnel = new Group();
      tunnel.name = chunkKey(Math.floor(end / CHUNK), Math.floor(RAILS.z / CHUNK));
      group.add(tunnel);
      for (let i = 0; i <= VEILS; i++) {
        const mesh = new Mesh(sheet, i ? veil : black);
        const x = end + out * (0.05 + (i / VEILS) * DEEP);
        const at = toScene({ x, z: RAILS.z }, frame);
        mesh.position.set(at.x, DECK * LAYER + height / 2, at.z);
        mesh.rotation.y = (out * Math.PI) / 2;
        // The furthest first, whatever the camera makes of it.
        mesh.renderOrder = i;
        mesh.raycast = () => {};
        tunnel.add(mesh);
      }
    }
    return group;
  }, [frame]);
  useFrame(() => {
    for (const tunnel of dark.children) tunnel.visible = isDrawn(tunnel.name);
  });
  return <primitive object={dark} />;
}
