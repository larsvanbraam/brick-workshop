import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { toScene } from '@brick-workshop/game/frame.ts';
import type { DayClock } from '@brick-workshop/game/sky.ts';
import { POSTER } from '../../world/builds/billboard.ts';
import { lampLevel } from '../../world/city/lights.ts';
import { brickamiStructures } from '../../world/city/structures.ts';
import { hoardingsOf } from '../../world/city/winks.ts';
import { CITY_LAYER } from '../../world/map/map.ts';
import { ADS } from './ads.ts';
import type { Ad } from './ads.ts';

/** The posters on the billboards: all of them on one sheet and in one mesh, so they cost next to nothing. */

/** Posters on the sheet, across and down, and the size of each in pixels. */
const [ACROSS, DOWN] = [4, 8];
const [WIDE, HIGH] = [512, 256];
const FONT = 'Impact, "Arial Black", "Helvetica Neue", system-ui, sans-serif';

/** Writes a line as large as fits. */
function write(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  room: number,
  font = FONT,
) {
  context.font = `${size}px ${font}`;
  const wide = context.measureText(text).width;
  if (wide > room) context.font = `${Math.floor((size * room) / wide)}px ${font}`;
  context.fillText(text, x, y);
}

function paint(context: CanvasRenderingContext2D, ad: Ad) {
  const { title, line, icon, ground, ink, band, sender } = ad;
  context.fillStyle = ground;
  context.fillRect(0, 0, WIDE, HIGH);
  const foot = band ? HIGH - 44 : HIGH;
  if (band) {
    context.fillStyle = band;
    context.fillRect(0, foot, WIDE, 44);
  }
  context.textBaseline = 'middle';
  const room = icon ? WIDE - 190 : WIDE - 40;
  const middle = icon ? 20 + room / 2 : WIDE / 2;
  context.textAlign = 'center';
  if (icon) {
    context.font = '118px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    context.fillStyle = '#000';
    context.fillText(icon, WIDE - 88, foot / 2 + 4);
  }
  context.fillStyle = ink;
  const size = [0, 92, 70, 52][title.length]!;
  const under = line ? 42 : 0;
  const top = (foot - under - title.length * size) / 2;
  title.forEach((words, i) => write(context, words, middle, top + (i + 0.55) * size, size, room));
  if (line)
    write(context, line, middle, foot - under + 4, 26, room, '"Helvetica Neue", Arial, sans-serif');
  if (band && sender) {
    // Whichever of the poster's own two can be read on it.
    context.fillStyle =
      band === ink ? ground : ink === '#ffffff' || lightness(band) < 0.45 ? '#fff' : '#111';
    write(
      context,
      sender,
      WIDE / 2,
      foot + 23,
      25,
      WIDE - 30,
      '"Helvetica Neue", Arial, sans-serif',
    );
  }
}
const lightness = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  return r! * 0.3 + g! * 0.59 + b! * 0.11;
};

function sheet() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [ACROSS * WIDE, DOWN * HIGH];
  const context = canvas.getContext('2d')!;
  ADS.forEach((ad, i) => {
    context.save();
    context.translate((i % ACROSS) * WIDE, Math.floor(i / ACROSS) * HIGH);
    context.beginPath();
    context.rect(0, 0, WIDE, HIGH);
    context.clip();
    paint(context, ad);
    context.restore();
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  return texture;
}

export function Billboards({
  seed,
  frame,
  clock,
  broken,
}: {
  seed: number;
  frame: number;
  clock: DayClock;
  /** The structures knocked down since the player came by. */
  broken: ReadonlyMap<string, unknown>;
}) {
  // Kept for as long as the page is open, like the street lights.
  const { mesh, places, whole } = useMemo(() => {
    // Laying out the city is what finds them their places.
    brickamiStructures(seed);
    const boards = hoardingsOf(seed);
    const [at, normals, uvs, index]: number[][] = [[], [], [], []];
    boards.forEach(({ x, z, quarters }, board) => {
      const middle = toScene({ x, z }, frame);
      const y = (CITY_LAYER * 3 + POSTER.middle) * PLATE_HEIGHT;
      for (const side of [0, 1]) {
        // The way it looks in the scene, whose z runs the other way to the world's.
        const turn = ((quarters + side * 2) * Math.PI) / 2;
        const [nx, nz] = [Math.round(Math.sin(turn)), -Math.round(Math.cos(turn))];
        const ad = (board * 2 + side) % ADS.length;
        const [u, v] = [ad % ACROSS, Math.floor(ad / ACROSS)];
        const first = at.length / 3;
        for (const [right, up] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          at.push(
            middle.x + nx * 0.53 + nz * right * (POSTER.wide / 2),
            y + (up * POSTER.high) / 2,
            middle.z + nz * 0.53 - nx * right * (POSTER.wide / 2),
          );
          normals.push(nx, 0, nz);
          uvs.push((u + (right + 1) / 2) / ACROSS, 1 - (v + (1 - up) / 2) / DOWN);
        }
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    const map = sheet();
    // Lit from within after dark.
    const material = new MeshStandardMaterial({
      map,
      roughness: 0.6,
      emissive: '#fff',
      emissiveMap: map,
      emissiveIntensity: 0,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    return { mesh, places: boards.map(({ id }) => id), whole: index };
  }, [seed, frame]);
  const seen = useMemo(() => ({ down: '' }), []);
  useFrame(() => {
    mesh.material.emissiveIntensity = lampLevel(clock.time) * 0.85;
    // A poster is gone with its board.
    const down = places.filter((id) => broken.has(id)).join();
    if (down === seen.down) return;
    seen.down = down;
    mesh.geometry.setIndex(whole.filter((_, i) => !broken.has(places[Math.floor(i / 12)]!)));
  });
  return <primitive object={mesh} />;
}
