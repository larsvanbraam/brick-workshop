import { occasionOn } from './occasions.ts';
import type { Occasion } from './occasions.ts';

/**
 * What is outside the window: the sky over Utrecht as it is now. The weather comes from
 * Open-Meteo (free, no key, called from the browser), kept for half an hour; the time of day
 * from Utrecht's sunrise and sunset. Nothing about the visitor is sent or used: it is the view
 * from this desk, wherever they are. `?weather=snow` and `?time=dusk` show any of it.
 */

export const PLACE = {
  name: 'Utrecht',
  latitude: 52.09,
  longitude: 5.12,
  zone: 'Europe/Amsterdam',
};

export type Sky = 'clear' | 'cloudy' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';
export type Phase = 'night' | 'dawn' | 'day' | 'golden' | 'dusk';
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

export const SKIES: readonly Sky[] = [
  'clear',
  'cloudy',
  'overcast',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'storm',
];
export const PHASES: readonly Phase[] = ['night', 'dawn', 'day', 'golden', 'dusk'];

/** The weather as last heard: sunrise and sunset in ms since the epoch. */
export interface Weather {
  sky: Sky;
  /** In °C. */
  temperature: number;
  sunrise: number;
  sunset: number;
  /** When it was fetched, ms since the epoch. */
  at: number;
}

/** Everything the window and the terminal need, for one moment. */
export interface Outside {
  sky: Sky;
  phase: Phase;
  season: Season;
  /** How far the sun is across its arc, 0 at sunrise to 1 at sunset; outside that at night. */
  sun: number;
  /** In °C; null when the weather couldn't be heard. */
  temperature: number | null;
  /** Utrecht's clock, as "21:14". */
  clock: string;
  /** What the desk dresses up for today, if anything. */
  occasion: Occasion | null;
}

/** Open-Meteo's weather codes (WMO), as the window draws them. */
export function skyOf(code: number): Sky {
  if (code <= 1) return 'clear';
  if (code === 2) return 'cloudy';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

const MINUTE = 60_000;

/** The light around sunrise and sunset: dawn and dusk either side, golden hour before sunset. */
export function phaseAt(now: number, sunrise: number, sunset: number): Phase {
  if (now < sunrise - 40 * MINUTE || now > sunset + 45 * MINUTE) return 'night';
  if (now < sunrise + 30 * MINUTE) return 'dawn';
  if (now > sunset - 10 * MINUTE) return 'dusk';
  if (now > sunset - 75 * MINUTE) return 'golden';
  return 'day';
}

/** Northern seasons, by the month in Utrecht. */
export function seasonOf(month: number): Season {
  if (month === 11 || month <= 1) return 'winter';
  if (month <= 4) return 'spring';
  if (month <= 7) return 'summer';
  return 'autumn';
}

/** The date and clock in Utrecht, whatever the visitor's time zone. */
function utrechtTime(now: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: PLACE.zone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month) - 1,
    day: Number(parts.day),
    clock: `${parts.hour}:${parts.minute}`,
  };
}

/**
 * Sunrise and sunset in Utrecht, worked out from the date, for when the weather can't be heard:
 * the sun's declination and the hour angle at which it crosses the horizon, close enough for a
 * window.
 */
export function sunTimes(now: number) {
  const day = new Date(now);
  const start = Date.UTC(day.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86_400_000);
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const rad = Math.PI / 180;
  const cosHour =
    (Math.sin(-0.83 * rad) - Math.sin(PLACE.latitude * rad) * Math.sin(declination * rad)) /
    (Math.cos(PLACE.latitude * rad) * Math.cos(declination * rad));
  const halfDay = (Math.acos(Math.max(-1, Math.min(1, cosHour))) / rad / 15) * 3_600_000;
  // Solar noon in UTC: 12:00 less the longitude's share of the day.
  const noon =
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12) -
    (PLACE.longitude / 15) * 3_600_000;
  return { sunrise: noon - halfDay, sunset: noon + halfDay };
}

/** The moment outside, from the weather if it was heard, or from the date alone. */
export function outsideAt(
  now: number,
  weather: Weather | null,
  overrides: { sky?: Sky; phase?: Phase; occasion?: Occasion } = {},
): Outside {
  const { sunrise, sunset } = weather ?? sunTimes(now);
  const { year, month, day, clock } = utrechtTime(now);
  return {
    sky: overrides.sky ?? weather?.sky ?? 'clear',
    phase: overrides.phase ?? phaseAt(now, sunrise, sunset),
    season: seasonOf(month),
    // Where the sun stands: from the clock, or where it would at a time of day asked for.
    sun: overrides.phase
      ? { night: -1, dawn: 0.04, day: 0.45, golden: 0.88, dusk: 0.99 }[overrides.phase]
      : (now - sunrise) / (sunset - sunrise),
    temperature: weather ? weather.temperature : null,
    clock,
    occasion: overrides.occasion ?? occasionOn(year, month, day),
  };
}

const CACHE_KEY = 'portfolio-weather-v1';
/** How long a reading is kept before asking again. */
const KEEP = 30 * MINUTE;
const TIMEOUT = 5000;

const ENDPOINT =
  'https://api.open-meteo.com/v1/forecast' +
  `?latitude=${PLACE.latitude}&longitude=${PLACE.longitude}` +
  '&current=temperature_2m,weather_code&daily=sunrise,sunset' +
  '&timezone=GMT&timeformat=unixtime&forecast_days=1';

/** Reads Open-Meteo's answer; null if it isn't one. */
export function parseWeather(body: unknown, at: number): Weather | null {
  const data = body as {
    current?: { temperature_2m?: number; weather_code?: number };
    daily?: { sunrise?: number[]; sunset?: number[] };
  };
  const temperature = data?.current?.temperature_2m;
  const code = data?.current?.weather_code;
  const sunrise = data?.daily?.sunrise?.[0];
  const sunset = data?.daily?.sunset?.[0];
  if (![temperature, code, sunrise, sunset].every((value) => typeof value === 'number'))
    return null;
  return {
    sky: skyOf(code!),
    temperature: temperature!,
    sunrise: sunrise! * 1000,
    sunset: sunset! * 1000,
    at,
  };
}

function cached(now: number): Weather | null {
  try {
    const weather = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Weather | null;
    return weather && now - weather.at < KEEP ? weather : null;
  } catch {
    return null;
  }
}

/** Utrecht's weather: kept from the last half hour, or asked for; null if it can't be had. */
export async function fetchWeather(now = Date.now()): Promise<Weather | null> {
  const kept = cached(now);
  if (kept) return kept;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    const response = await fetch(ENDPOINT, { signal: abort.signal });
    if (!response.ok) return null;
    const weather = parseWeather(await response.json(), now);
    if (weather)
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(weather));
      } catch {
        // Not kept: the next visit asks again.
      }
    return weather;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** What the terminal's `weather` says about a moment outside. */
export function describe(outside: Outside): string {
  const night = outside.phase === 'night';
  /** What it is like, and a word on it. */
  const lines: Record<Sky, [string, string]> = {
    clear: night
      ? ['A clear night over Utrecht', 'A few stars out.']
      : ['Clear skies over Utrecht', 'Rare. Enjoy it.'],
    cloudy: ['A few clouds over Utrecht', 'Good light for screenshots.'],
    overcast: ['Grey and overcast in Utrecht', 'Very Dutch.'],
    fog: ['Fog in Utrecht', 'The Dom tower has vanished.'],
    drizzle: ['Drizzle in Utrecht', 'Not rain, says every Dutch person.'],
    rain: ['Rain in Utrecht', 'Good weather for side projects.'],
    snow: ['Snow in Utrecht', 'Everyone is outside but me.'],
    storm: ['Thunder over Utrecht', 'Saving often.'],
  };
  const [what, aside] = lines[outside.sky];
  const temperature = outside.temperature === null ? '' : `, ${Math.round(outside.temperature)}°C`;
  const when: Record<Phase, string> = {
    night: 'night',
    dawn: 'dawn',
    day: 'day',
    golden: 'golden hour',
    dusk: 'dusk',
  };
  return `${what}${temperature}. ${aside} It's ${outside.clock} here, ${when[outside.phase]}.`;
}
