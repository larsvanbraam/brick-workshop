import { expect, it } from 'vite-plus/test';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { generateChunk } from '@brick-workshop/game/world/generate.ts';
import { CITY_PARTS } from './parts.ts';
import { BRICKAMI_SOURCE } from './source.ts';
import { brickamiStructures } from './city/structures.ts';

it('knows every part the city is built from, so none loads halfway down a street', () => {
  const used = new Set<string>();
  for (const structure of brickamiStructures(7))
    for (const { partId } of structure.pieces()) used.add(partId);
  // The ground and what grows on it, from chunks all over.
  const terrain = new Terrain(7, BRICKAMI_SOURCE);
  for (let i = 0; i < 60; i++)
    for (const { partId } of generateChunk(
      7,
      3 + ((i * 7) % 58),
      2 + ((i * 11) % 70),
      terrain,
      Infinity,
    ).bricks)
      used.add(partId);
  expect([...used].filter((part) => !CITY_PARTS.includes(part)).sort()).toEqual([]);
}, 60_000);
