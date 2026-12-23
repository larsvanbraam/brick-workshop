import { describe, expect, it } from 'vite-plus/test';
import { PATCHES } from '@brick-workshop/audio/radio';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import {
  ADS, CALLS, NEWS, STATIONS, TALK, hasRadio, saying, stationById, tunedTo, whatToSay,
} from './stations.ts'; // prettier-ignore
import type { Facts } from './stations.ts';

const quiet: Facts = { heat: 0, weather: 'clear', daytime: true, lately: [] };

describe('the stations', () => {
  it('have patterns of a whole bar, on instruments there are', () => {
    for (const { genre, name } of STATIONS) {
      for (const pattern of [...Object.values(genre.drums), ...genre.bass, ...genre.comp])
        expect(pattern, name).toHaveLength(16);
      for (const patch of Object.values(genre.patches)) expect(PATCHES[patch], name).toBeDefined();
      for (const chords of [...genre.verses, ...genre.choruses]) expect(chords).toHaveLength(4);
    }
    expect(new Set(STATIONS.map(({ id }) => id)).size).toBe(STATIONS.length);
    expect(new Set(STATIONS.map(({ at }) => at)).size).toBe(STATIONS.length);
  });

  it('never talk longer than there is time for', () => {
    const takes = (lines: readonly { text: string }[]) =>
      lines.reduce((sum, { text }) => sum + saying(text), 0);
    for (const station of STATIONS) {
      const room = station.talks ? TALK.talk : TALK.music;
      for (const weather of ['clear', 'cloudy', 'rain', 'storm', 'mist'] as const)
        for (const heat of [0, 1, 2, 3, 4])
          for (let count = 0; count < 24; count++) {
            const { lines } = whatToSay(station, count, { ...quiet, weather, heat }, new Set());
            expect(takes(lines), lines[0]!.text).toBeLessThan(room);
          }
      for (const kind of Object.keys(NEWS)) {
        const news = `${kind}|Castle Clutchalot`;
        const { lines } = whatToSay(station, 1, { ...quiet, lately: [news] }, new Set());
        expect(takes(lines), lines[0]!.text).toBeLessThan(room);
      }
    }
    for (const call of CALLS) expect(takes(call)).toBeLessThan(TALK.talk);
    expect(ADS.length).toBeGreaterThan(6);
  });

  it('tell each bit of news once, the latest first', () => {
    const [station] = STATIONS;
    const facts = { ...quiet, lately: ['jump|Quay Decision', 'race|Loose Bolt Rally'] };
    const first = whatToSay(station!, 1, facts, new Set());
    expect(first.lines[0]!.text).toContain('Loose Bolt Rally');
    const second = whatToSay(station!, 1, facts, new Set([first.news!]));
    expect(second.lines[0]!.text).toContain('Quay Decision');
    expect(whatToSay(station!, 1, facts, new Set(facts.lately)).news).toBeUndefined();
  });

  it('are already on in whatever has a radio', () => {
    for (const kind of Object.keys(VEHICLES) as (keyof typeof VEHICLES)[])
      expect(stationById(tunedTo({ id: `${kind}0`, kind }))).not.toBeNull();
    expect(hasRadio('bike')).toBe(false);
    expect(hasRadio('car')).toBe(true);
    expect(tunedTo({ id: 'tractor', kind: 'tractor' })).toBe('country');
  });
});
