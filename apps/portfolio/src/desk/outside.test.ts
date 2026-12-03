import { describe as group, expect, it } from 'vite-plus/test';
import {
  describe,
  outsideAt,
  parseWeather,
  phaseAt,
  seasonOf,
  skyOf,
  sunTimes,
} from './outside.ts';

/** Open-Meteo's answer for Utrecht on 3 December 2026, trimmed. */
const ANSWER = {
  current: { time: 1796325300, temperature_2m: 7.4, weather_code: 3 },
  daily: { sunrise: [1796282897], sunset: [1796311801] },
};

group("Utrecht's sky", () => {
  it("reads Open-Meteo's answer", () => {
    const weather = parseWeather(ANSWER, 0)!;
    expect(weather.sky).toBe('overcast');
    expect(weather.temperature).toBe(7.4);
    expect(weather.sunrise).toBe(1796282897000);
    expect(parseWeather({ current: {} }, 0)).toBeNull();
  });

  it('works sunrise and sunset out from the date alone, close to the real thing', () => {
    const { sunrise, sunset } = sunTimes(1796325300000);
    expect(Math.abs(sunrise - 1796282897000)).toBeLessThan(20 * 60_000);
    expect(Math.abs(sunset - 1796311801000)).toBeLessThan(20 * 60_000);
  });

  it('turns weather codes into skies', () => {
    expect([0, 2, 3, 45, 53, 63, 81, 73, 95].map(skyOf)).toEqual([
      'clear',
      'cloudy',
      'overcast',
      'fog',
      'drizzle',
      'rain',
      'rain',
      'snow',
      'storm',
    ]);
  });

  it('knows the time of day around sunrise and sunset', () => {
    const hour = 3_600_000;
    const [rise, set] = [10 * hour, 18 * hour];
    expect(phaseAt(5 * hour, rise, set)).toBe('night');
    expect(phaseAt(rise, rise, set)).toBe('dawn');
    expect(phaseAt(13 * hour, rise, set)).toBe('day');
    expect(phaseAt(set - 0.5 * hour, rise, set)).toBe('golden');
    expect(phaseAt(set + 0.25 * hour, rise, set)).toBe('dusk');
    expect(phaseAt(set + 2 * hour, rise, set)).toBe('night');
    expect([0, 3, 6, 9, 11].map(seasonOf)).toEqual([
      'winter',
      'spring',
      'summer',
      'autumn',
      'winter',
    ]);
  });

  it("tells the terminal what it's like, on Utrecht's clock", () => {
    // 20:15 in Utrecht (19:15 UTC).
    const outside = outsideAt(1796325300000, parseWeather(ANSWER, 0));
    expect(outside.clock).toBe('20:15');
    expect(outside.phase).toBe('night');
    expect(describe(outside)).toBe(
      "Grey and overcast in Utrecht, 7°C. Very Dutch. It's 20:15 here, night.",
    );
    expect(outsideAt(1796325300000, null, { sky: 'snow', phase: 'dusk' }).sky).toBe('snow');
  });
});
