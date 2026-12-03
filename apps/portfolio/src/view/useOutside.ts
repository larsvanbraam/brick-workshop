import { useEffect, useMemo, useState } from 'react';
import { PHASES, SKIES, fetchWeather, outsideAt } from '../desk/outside.ts';
import type { Outside, Phase, Sky, Weather } from '../desk/outside.ts';
import { OCCASIONS } from '../desk/occasions.ts';
import type { Occasion } from '../desk/occasions.ts';

const PARAMS = new URLSearchParams(location.search);
/** `?weather=snow`, `?time=dusk` and `?occasion=birthday` show any of them, for checking each. */
const OVERRIDES = {
  sky: SKIES.find((sky) => sky === PARAMS.get('weather')) as Sky | undefined,
  phase: PHASES.find((phase) => phase === PARAMS.get('time')) as Phase | undefined,
  occasion: OCCASIONS.find((occasion) => occasion === PARAMS.get('occasion')) as
    | Occasion
    | undefined,
};

/**
 * Utrecht's sky now: worked out from the date at once, then from the weather once it is heard,
 * and again every minute (the clock) and every half hour (the weather).
 */
export function useOutside() {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let live = true;
    const ask = () =>
      void fetchWeather().then((heard) => {
        if (live && heard) setWeather(heard);
      });
    ask();
    const clock = setInterval(() => setNow(Date.now()), 60_000);
    const refresh = setInterval(ask, 30 * 60_000);
    return () => {
      live = false;
      clearInterval(clock);
      clearInterval(refresh);
    };
  }, []);
  return useMemo<Outside>(() => outsideAt(now, weather, OVERRIDES), [now, weather]);
}
