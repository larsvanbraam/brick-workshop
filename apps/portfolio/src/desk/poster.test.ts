import { describe, expect, it } from 'vite-plus/test';
import { POSTER_COLUMNS, POSTER_PIECES, POSTER_ROWS, Poster, equalizer } from './poster.ts';

describe('the poster', () => {
  it('is a brick a pixel', () => {
    expect(POSTER_PIECES).toHaveLength(POSTER_COLUMNS * POSTER_ROWS);
    const cells = new Set(POSTER_PIECES.map(({ column, row }) => `${column},${row}`));
    expect(cells.size).toBe(POSTER_COLUMNS * POSTER_ROWS);
  });

  it('flips through its pictures, the occasion first', () => {
    const poster = new Poster();
    expect(poster.art.name).toBe('Synthwave sunset');
    const names = new Set([poster.art.name]);
    for (let flip = 0; flip < 10; flip++) {
      names.add(poster.next()!.name);
      poster.flipping = false;
    }
    expect(names.size).toBeGreaterThanOrEqual(5);
    poster.setOccasion('birthday');
    expect(poster.art.name).toBe('A birthday cake');
    for (const name of names) expect(name).toBeTruthy();
  });

  it('waits for a flip to finish before the next', () => {
    const poster = new Poster();
    const first = poster.next();
    expect(first).not.toBeNull();
    expect(poster.next()).toBeNull();
    expect(poster.art).toBe(first);
    poster.flipping = false;
    expect(poster.next()).not.toBe(first);
  });

  it('draws the music as bars', () => {
    const bars = equalizer([0, 0.5, 1]);
    const lit = (column: number) => bars.filter((row) => row[column] !== 0).length;
    expect([lit(0), lit(1), lit(2)]).toEqual([0, 4, 8]);
  });
});
