import { describe, expect, it } from 'vite-plus/test';
import { BARS, chordOf, sectionOf, writeBar, writeSong } from './band.ts';
import type { Genre } from './band.ts';
import { onAir, writeProgram } from './program.ts';
import { PATCHES, between } from './radio.ts';

const genre: Genre = {
  tempo: [100, 120],
  swing: 0.2,
  minor: true,
  tones: 4,
  verses: [[0, 5, 2, 6]],
  choruses: [[5, 6, 0, 0]],
  drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  bass: ['1.1.5---8.1.1.3.'],
  comp: ['x---------------', 'a.a.a.a.a.a.a.a.'],
  busy: 0.5,
  patches: { bass: 'upright', comp: 'electric', lead: 'sax' },
};

describe('the band', () => {
  it('plays the same song the same way every time, and another one another way', () => {
    const [a, b] = [writeSong(5, genre), writeSong(6, genre)];
    for (const bar of [0, 7, 20])
      expect(writeBar(a, bar)).toEqual(writeBar(writeSong(5, genre), bar));
    expect(writeBar(a, 6)).not.toEqual(writeBar(b, 6));
    expect(a.seconds).toBeCloseTo((BARS * 240) / a.tempo);
  });

  it('keeps to the key, within the bar and in reach of each instrument', () => {
    const minor = [0, 2, 3, 5, 7, 8, 10];
    for (let seed = 0; seed < 20; seed++) {
      const song = writeSong(seed, genre);
      const bar = 240 / song.tempo;
      for (let i = 0; i < song.bars; i++) {
        const events = writeBar(song, i);
        expect(events.length).toBeGreaterThan(0);
        for (const event of events) {
          expect(event.at).toBeGreaterThanOrEqual(0);
          expect(event.at).toBeLessThan(bar);
          expect(event.level).toBeLessThanOrEqual(1);
          if (!('part' in event)) continue;
          expect(minor).toContain((((event.midi - song.key) % 12) + 12) % 12);
          expect(event.length).toBeGreaterThan(0);
          const [low, high] = { bass: [24, 50], comp: [41, 72], lead: [64, 88] }[event.part]!;
          expect(event.midi, event.part).toBeGreaterThanOrEqual(low!);
          expect(event.midi, event.part).toBeLessThanOrEqual(high!);
          expect(PATCHES[event.patch]).toBeDefined();
        }
      }
    }
  });

  it('builds up, sings, and comes to an end on its own note', () => {
    const song = writeSong(3, genre);
    const has = (bar: number, part: string) =>
      writeBar(song, bar).some((event) => 'part' in event && event.part === part);
    expect(sectionOf(0).section).toBe('intro');
    expect(has(0, 'bass')).toBe(false);
    expect(has(0, 'lead')).toBe(false);
    expect(sectionOf(12).section).toBe('chorus');
    expect(has(12, 'lead') || has(13, 'lead')).toBe(true);
    expect(chordOf(song, 12)).toBe(5);
    const last = writeBar(song, song.bars - 1);
    expect(last.every(({ at }) => at === 0)).toBe(true);
    expect(last.some((event) => 'part' in event && (event.midi - song.key) % 12 === 0)).toBe(true);
  });
});

describe('a programme', () => {
  const plan = {
    seed: 9,
    genre,
    titles: ['One', 'Two', 'Three'],
    bands: ['A', 'B'],
    songs: 4,
    between: 2,
    talk: 12,
  };
  it('goes round by the clock, with something on at any time', () => {
    const program = writeProgram(plan);
    expect(program.items.map(({ kind }) => kind)).toEqual([
      'song',
      'song',
      'talk',
      'song',
      'song',
      'talk',
    ]);
    const { item, into } = onAir(program, 1e9);
    expect(into).toBeLessThan(item.seconds);
    // A whole round later it is the same again.
    const later = onAir(program, 1e9 + program.seconds);
    expect(later.item).toBe(item);
    expect(later.into).toBeCloseTo(into, 4);
    expect(later.round).toBe(onAir(program, 1e9).round + 1);
    // And when one ends the next begins.
    const next = onAir(program, 1e9 - into + item.seconds + 0.01);
    expect(next.item).not.toBe(item);
    expect(next.into).toBeCloseTo(0.01, 2);
  });

  it('is played once and only once, however it is cut up', () => {
    const song = writeSong(8, genre);
    const whole = between(song, 0, 40);
    const parts = Array.from({ length: 80 }, (_, i) => between(song, i / 2, (i + 1) / 2)).flat();
    expect(parts.length).toBe(whole.length);
    expect(whole.length).toBeGreaterThan(200);
  });
});
