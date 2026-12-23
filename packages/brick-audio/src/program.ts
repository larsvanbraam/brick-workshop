import { writeSong } from './band.ts';
import type { Genre, Song } from './band.ts';
import { seeded } from './voice.ts';

/**
 * A radio station's programme: songs and talk one after the other, round and round, by the clock and
 * whether or not anybody listens. So whoever tunes in lands in the middle of something.
 */

export type Item =
  | { kind: 'song'; song: Song; title: string; by: string; seconds: number }
  /** Talk over a quiet bed of the station's own music. `slot` counts them, for what is said. */
  | { kind: 'talk'; slot: number; bed: Song; seconds: number };

export interface Program {
  items: readonly Item[];
  seconds: number;
  /** Where in it the clock's zero falls, so that no two stations start together. */
  offset: number;
}

export interface ProgramPlan {
  seed: number;
  genre: Genre;
  titles: readonly string[];
  bands: readonly string[];
  /** Songs in it, songs between one talk and the next, and how long the talk is. */
  songs: number;
  between: number;
  talk: number;
}

const shuffled = <T>(list: readonly T[], next: () => number): T[] => {
  const cards = [...list];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  return cards;
};

export function writeProgram(plan: ProgramPlan): Program {
  const next = seeded(plan.seed);
  const titles = shuffled(plan.titles, next);
  const bands = shuffled(plan.bands, next);
  const items: Item[] = [];
  let slot = 0;
  for (let i = 0; i < plan.songs; i++) {
    const song = writeSong(plan.seed * 131 + i * 17, plan.genre);
    items.push({
      kind: 'song',
      song,
      title: titles[i % titles.length]!,
      by: bands[i % bands.length]!,
      seconds: song.seconds,
    });
    if ((i + 1) % plan.between === 0)
      items.push({ kind: 'talk', slot: slot++, bed: song, seconds: plan.talk });
  }
  const seconds = items.reduce((sum, item) => sum + item.seconds, 0);
  return { items, seconds, offset: next() * seconds };
}

/** What is on at a time of the clock, in seconds, how far into it that is, and when it began. */
export function onAir({ items, seconds, offset }: Program, time: number) {
  const round = Math.floor((time + offset) / seconds);
  let into = (((time + offset) % seconds) + seconds) % seconds;
  for (const [index, item] of items.entries()) {
    if (into < item.seconds) return { item, into, index, began: time - into, round };
    into -= item.seconds;
  }
  const item = items.at(-1)!;
  return { item, into: item.seconds, index: items.length - 1, began: time - item.seconds, round };
}
