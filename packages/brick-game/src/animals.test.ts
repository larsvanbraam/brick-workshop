import { describe, expect, it } from 'vite-plus/test';
import { CALLS } from '@brick-workshop/audio/calls';
import { ANIMAL_PARTS } from '@brick-workshop/render/animal-parts';
import { ANIMAL_WORDS, SPECIES, callOf, pettable, wildlifeOf } from './animals.ts';
import { NOISE_WORLD } from './world/noise-world.ts';
import { Terrain } from './world/terrain.ts';

describe('the animals', () => {
  it('are all drawn from parts the library ships', () => {
    for (const kind of Object.values(SPECIES))
      for (const { part } of kind.parts) expect(ANIMAL_PARTS).toContain(part);
  });

  it('live wild in some chunks, on dry ground that suits them, the same every time', () => {
    const terrain = new Terrain(1234, NOISE_WORLD);
    const again = new Terrain(1234, NOISE_WORLD);
    let found = 0;
    for (let cz = -4; cz < 6; cz++)
      for (let cx = -4; cx < 6; cx++) {
        const animals = wildlifeOf(terrain, cx, cz);
        expect(wildlifeOf(again, cx, cz)).toEqual(animals);
        found += animals.length;
        for (const animal of animals)
          expect(terrain.column(Math.floor(animal.x), Math.floor(animal.z)).water).toBe(0);
        // A group is one kind.
        expect(new Set(animals.map((animal) => animal.species.name)).size).toBeLessThanOrEqual(1);
      }
    expect(found).toBeGreaterThan(0);
  });
});

describe('petting', () => {
  it('works on every animal, each with words in both languages', () => {
    for (const kind of Object.values(SPECIES)) {
      expect(pettable(kind)).toBe(true);
      expect(ANIMAL_WORDS[kind.name].nl).toBeTruthy();
    }
  });
});

describe('calls', () => {
  it('give every animal a call of its own kind, a little higher or lower for each one', () => {
    for (const kind of Object.values(SPECIES)) {
      const call = callOf(kind, 12345)!;
      expect(CALLS[call.name], kind.name).toBeDefined();
      expect(call.pitch).toBeGreaterThanOrEqual(0.9);
      expect(call.pitch).toBeLessThanOrEqual(1.12);
      expect(callOf(kind, 12345)).toEqual(call);
    }
    const pitches = new Set(
      Array.from({ length: 20 }, (_, seed) => callOf(SPECIES.cow, seed)!.pitch),
    );
    expect(pitches.size).toBeGreaterThan(15);
  });
});
