import { describe, expect, it } from 'vite-plus/test';
import { CALLS, callLength } from './calls.ts';
import type { CallName } from './calls.ts';
import { HEARING, edgeFade, loudnessAt } from './mixer.ts';

describe('animal calls', () => {
  const names = Object.keys(CALLS) as CallName[];

  it('stay short, so a call never talks over the next', () => {
    for (const name of names) {
      expect(callLength(name), name).toBeGreaterThan(0.05);
      expect(callLength(name), name).toBeLessThan(1.6);
    }
  });

  it('keep their pitches and formants where a speaker plays them well', () => {
    for (const name of names)
      for (const note of CALLS[name]) {
        if (note.source !== 'noise')
          for (const hz of note.pitch) expect(hz, name).toBeGreaterThanOrEqual(60);
        for (const hz of note.pitch) expect(hz, name).toBeLessThan(4000);
        for (const formant of note.formants ?? [])
          for (const hz of typeof formant === 'number' ? [formant] : formant)
            expect(hz, name).toBeLessThan(5000);
        expect(note.level, name).toBeGreaterThan(0);
        expect(note.level, name).toBeLessThanOrEqual(1);
        if (note.source === 'noise') expect(note.band, name).toBeGreaterThan(0);
      }
  });

  it('play their notes in order', () => {
    for (const name of names) {
      const starts = CALLS[name].map((note) => note.at);
      expect(starts, name).toEqual([...starts].sort((a, b) => a - b));
    }
  });
});

describe('hearing', () => {
  it('is full up close, fades with distance and is silent from the far edge', () => {
    expect(loudnessAt(0)).toBe(1);
    expect(loudnessAt(HEARING.near)).toBe(1);
    expect(loudnessAt(HEARING.near * 2)).toBeCloseTo(0.5);
    expect(loudnessAt(HEARING.far)).toBe(0);
    expect(loudnessAt(HEARING.far * 2)).toBe(0);
    let last = 1;
    for (let distance = 0; distance <= HEARING.far; distance += 0.5) {
      expect(loudnessAt(distance)).toBeLessThanOrEqual(last);
      last = loudnessAt(distance);
    }
  });

  it('eases out over the last stretch instead of cutting off', () => {
    expect(edgeFade(HEARING.near)).toBe(1);
    expect(edgeFade((HEARING.near + HEARING.far) / 2)).toBe(1);
    expect(edgeFade(HEARING.far - 2)).toBeGreaterThan(0);
    expect(edgeFade(HEARING.far - 2)).toBeLessThan(0.3);
  });
});
