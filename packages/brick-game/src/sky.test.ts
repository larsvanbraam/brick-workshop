import { describe, expect, it } from 'vite-plus/test';
import {
  DAY_SECONDS,
  DayClock,
  NATURAL_SKY,
  clockTime,
  fogRange,
  isDaytime,
  overcast,
  skyAt,
} from './sky.ts';
import type { SkyState } from './sky.ts';

describe('the sky', () => {
  it('puts the sun high and bright at noon, with no stars', () => {
    const noon = skyAt(0.5);
    expect(noon.elevation).toBeGreaterThan(0.8);
    expect(noon.key.intensity).toBeGreaterThan(2);
    expect(noon.stars).toBe(0);
    expect(noon.unlit).toBe(1);
  });

  it('lights the world by a dim moon at midnight, under the stars', () => {
    const midnight = skyAt(0);
    expect(midnight.elevation).toBeLessThan(-0.8);
    expect(midnight.key.direction.y).toBeGreaterThan(0);
    expect(midnight.key.intensity).toBeGreaterThan(0);
    expect(midnight.key.intensity).toBeLessThan(1);
    expect(midnight.stars).toBe(1);
    expect(midnight.zenith.getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(0.1);
  });

  it('warms the light and the horizon while the sun is low', () => {
    const evening = skyAt(0.73);
    const noon = skyAt(0.5);
    expect(evening.key.color.r - evening.key.color.b).toBeGreaterThan(
      noon.key.color.r - noon.key.color.b,
    );
    expect(evening.horizon.r).toBeGreaterThan(evening.horizon.b);
  });

  it('rises in the east and sets in the west', () => {
    expect(skyAt(0.3).sun.x).toBeGreaterThan(0);
    expect(skyAt(0.7).sun.x).toBeLessThan(0);
  });
});

describe('the clock', () => {
  it('reads as a 24-hour clock', () => {
    expect(clockTime(0)).toBe('00:00');
    expect(clockTime(0.25)).toBe('06:00');
    expect(clockTime(0.5 + 1 / 48)).toBe('12:30');
    expect(isDaytime(0.5)).toBe(true);
    expect(isDaytime(0.9)).toBe(false);
  });

  it('runs a day in DAY_SECONDS, wraps at midnight and stands still when paused', () => {
    const clock = new DayClock(0.9);
    clock.advance(DAY_SECONDS * 0.2);
    expect(clock.time).toBeCloseTo(0.1);
    clock.paused = true;
    clock.advance(DAY_SECONDS);
    expect(clock.time).toBeCloseTo(0.1);
  });

  it('tells listeners when the minute shown changes', () => {
    const clock = new DayClock(0);
    let calls = 0;
    clock.subscribe(() => calls++);
    clock.advance(0.01);
    expect(calls).toBe(0);
    clock.advance(DAY_SECONDS / 24);
    expect(calls).toBe(1);
  });
});

describe('the weather in the sky', () => {
  const clear = { cloud: 0, rain: 0, fog: 0, flash: 0 };
  const storm = { cloud: 1, rain: 1, fog: 0.6, flash: 0 };
  const light = (color: SkyState['zenith']) =>
    0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;

  it('leaves a clear sky exactly as it is', () => {
    const noon = skyAt(0.5);
    expect(overcast(noon)).toBe(noon);
    expect(overcast(noon, clear)).toBe(noon);
    expect(fogRange(200)).toEqual({ near: 80, far: 200 });
  });

  it('greys and dims the day under cloud, without touching what it was given', () => {
    const noon = skyAt(0.5);
    const under = overcast(noon, storm);
    expect(under.key.intensity).toBeLessThan(noon.key.intensity * 0.35);
    expect(under.key.intensity).toBeGreaterThan(0.4);
    expect(under.fill.intensity).toBeGreaterThanOrEqual(noon.fill.intensity - 1e-9);
    expect(light(under.horizon)).toBeLessThan(light(noon.horizon));
    expect(under.zenith.b - under.zenith.r).toBeLessThan((noon.zenith.b - noon.zenith.r) / 2);
    expect(under.sunDisc).toBe(0);
    expect(noon.key.intensity).toBeCloseTo(2.6);
    expect(skyAt(0.5).zenith.equals(noon.zenith)).toBe(true);
  });

  it('is never darker at night than a clear night, and hides the stars', () => {
    const night = skyAt(0);
    for (const weather of [storm, { cloud: 0.6, rain: 0, fog: 0.1, flash: 0 }]) {
      const under = overcast(night, weather);
      expect(under.key.intensity).toBeCloseTo(night.key.intensity);
      expect(under.fill.intensity).toBeGreaterThanOrEqual(night.fill.intensity);
      expect(light(under.fill.sky)).toBeGreaterThanOrEqual(light(night.fill.sky) - 1e-6);
      expect(under.environment).toBeCloseTo(night.environment);
      expect(light(under.horizon)).toBeGreaterThanOrEqual(light(night.horizon));
      expect(light(under.zenith)).toBeGreaterThanOrEqual(light(night.zenith));
      expect(under.stars).toBeLessThan(0.5);
    }
  });

  it('brightens for a flash of lightning', () => {
    const night = skyAt(0);
    const flash = overcast(night, { ...storm, flash: 1 });
    const dark = overcast(night, storm);
    expect(flash.fill.intensity).toBeGreaterThan(dark.fill.intensity + 2);
    expect(light(flash.zenith)).toBeGreaterThan(light(dark.zenith) * 5);
  });

  it('draws the fog in, never nearer than half of the view', () => {
    const thick = fogRange(200, 1);
    expect(thick.far).toBe(100);
    expect(thick.near).toBeLessThan(fogRange(200).near);
  });
});

describe('a sky of a game’s own', () => {
  const look = { ...NATURAL_SKY, reach: 0.5, band: '#ff2f8e', arcadeSun: true };

  it('puts a band and a big sun up in the evening, and neither at noon', () => {
    expect(skyAt(0.74, look).band.amount).toBeGreaterThan(0.5);
    expect(skyAt(0.74, look).arcadeSun).toBe(1);
    expect(skyAt(0.5, look).band.amount).toBe(0);
    expect(skyAt(0.5, look).arcadeSun).toBe(0);
    expect(skyAt(0.74)).toMatchObject({ band: { amount: 0 }, arcadeSun: 0 });
  });

  it('loses the band behind the clouds', () => {
    const evening = overcast(skyAt(0.74, look), { cloud: 1, rain: 0, fog: 0, flash: 0 });
    expect(evening.band.amount).toBe(0);
  });

  it('lets time go by at a pace of its own', () => {
    const clock = new DayClock(0.7);
    clock.pace = (time) => (time > 0.6 ? 0.5 : 1);
    clock.advance(DAY_SECONDS * 0.1);
    expect(clock.time).toBeCloseTo(0.75);
  });
});
