import type { Weather } from '@brick-workshop/game/sky.ts';

/**
 * Brickami's weather: a subtropical coast, mostly sunny. Clouds come over, now and then it pours,
 * sometimes with thunder, and some mornings start misty. Spells last a few minutes and ease into
 * one another. It is not saved: every game starts clear.
 */

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'mist';

/** Seconds a spell lasts: at least and at most. */
const LASTS: Record<WeatherKind, readonly [number, number]> = {
  clear: [270, 510],
  cloudy: [60, 120],
  rain: [60, 130],
  storm: [50, 100],
  mist: [70, 130],
};
const LOOKS: Record<WeatherKind, Omit<Weather, 'flash'>> = {
  clear: { cloud: 0, rain: 0, fog: 0 },
  cloudy: { cloud: 0.6, rain: 0, fog: 0.1 },
  rain: { cloud: 0.88, rain: 0.7, fog: 0.45 },
  storm: { cloud: 1, rain: 1, fog: 0.65 },
  mist: { cloud: 0.2, rain: 0, fog: 1 },
};
/** What may come after a spell, and how likely it is. A storm only comes out of rain. */
const NEXT: Record<WeatherKind, readonly (readonly [WeatherKind, number])[]> = {
  clear: [['cloudy', 1]],
  cloudy: [
    ['clear', 0.65],
    ['rain', 0.35],
  ],
  rain: [
    ['cloudy', 0.7],
    ['storm', 0.3],
  ],
  storm: [['rain', 1]],
  mist: [['clear', 1]],
};
/** Times of day between which mist may settle, how likely that is, and when it has burnt off. */
const MIST = { from: 0.21, to: 0.3, chance: 0.4, gone: 0.38 };
/** How long a new game stays clear for certain. */
const SETTLED = 240;
/** How quickly each eases, in shares a second. */
const EASE = { cloud: 1 / 25, rain: 1 / 14, fog: 1 / 30 };
/** How much cloud there is before the first drop falls. */
const HEAVY = 0.55;

const toward = (from: number, to: number, most: number) =>
  from + Math.max(-most, Math.min(most, to - from));

/** How bright a flash still is, seconds after it struck: two flickers, quickly gone. */
export function flashAt(since: number) {
  if (since < 0 || since > 0.8) return 0;
  const first = Math.exp(-since * 14);
  const second = since < 0.16 ? 0 : 0.8 * Math.exp(-(since - 0.16) * 9);
  return Math.min(1, first + second);
}

/** How murky it is for lamps, 0 to 1: from headlights weather to as dark as they get. */
export const gloom = ({ rain, fog }: Weather) =>
  Math.max(0, Math.min(1, Math.max(rain * 2.5, (fog - 0.35) * 2)));

export class Climate {
  kind: WeatherKind = 'clear';
  /** The weather as it is to be seen: changed in place, read every frame. */
  readonly current: Weather = { cloud: 0, rain: 0, fog: 0, flash: 0 };
  /** How many flashes there have been, so that each is heard once. */
  strikes = 0;
  private left = SETTLED + 60;
  private age = 0;
  private held = false;
  /** Whether this morning's dice for mist have been thrown. */
  private dawned = false;
  private readonly sky = { cloud: 0, rain: 0, fog: 0 };
  private nextStrike = 0;
  private struck = Infinity;

  /**
   * Holds one kind of weather until told otherwise (null), for trying it out; `at once` skips the
   * easing.
   */
  force(kind: WeatherKind | null, atOnce = false, dice = Math.random) {
    this.held = kind !== null;
    if (kind) this.become(kind, dice);
    if (atOnce) Object.assign(this.sky, LOOKS[this.kind]);
  }

  /**
   * Moves the weather on by `delta` seconds at a time of day. Hidden (in a cut scene, or down in
   * the metro) it goes on, but nothing of it is to be seen.
   */
  step(delta: number, time: number, hidden = false, dice: () => number = Math.random) {
    this.age += delta;
    if (!this.held) this.turn(delta, time, dice);
    const look = LOOKS[this.kind];
    const { sky } = this;
    sky.cloud = toward(sky.cloud, look.cloud, delta * EASE.cloud);
    sky.rain = toward(sky.rain, sky.cloud < HEAVY ? 0 : look.rain, delta * EASE.rain);
    sky.fog = toward(sky.fog, look.fog, delta * EASE.fog);
    this.struck += delta;
    if (this.kind === 'storm' && sky.rain > 0.6 && !hidden) {
      this.nextStrike -= delta;
      if (this.nextStrike <= 0) {
        this.strikes++;
        this.struck = 0;
        this.nextStrike = 6 + dice() * 14;
      }
    }
    const { current } = this;
    current.cloud = hidden ? 0 : sky.cloud;
    current.rain = hidden ? 0 : sky.rain;
    current.fog = hidden ? 0 : sky.fog;
    current.flash = hidden ? 0 : flashAt(this.struck);
  }

  private turn(delta: number, time: number, dice: () => number) {
    if (time < MIST.from || time >= MIST.to) this.dawned = false;
    else if (!this.dawned && this.kind === 'clear' && this.age > SETTLED) {
      this.dawned = true;
      if (dice() < MIST.chance) return this.become('mist', dice);
    }
    this.left -= delta;
    const burnt = this.kind === 'mist' && (time < MIST.from || time > MIST.gone);
    if (this.left > 0 && !burnt) return;
    let roll = dice();
    const options = NEXT[this.kind];
    const next = options.find(([, share]) => (roll -= share) < 0) ?? options[options.length - 1]!;
    this.become(next[0], dice);
  }

  private become(kind: WeatherKind, dice: () => number) {
    this.kind = kind;
    const [least, most] = LASTS[kind];
    this.left = least + dice() * (most - least);
    if (kind === 'storm') this.nextStrike = 3 + dice() * 6;
  }
}
