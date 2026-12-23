import { seeded } from './voice.ts';

/**
 * Writes songs for a small band: drums, bass, chords and a tune, in a style described by a `Genre`.
 * It knows nothing about audio; `radio.ts` plays what it writes. A song follows from its seed, bar by
 * bar in any order, so it can be joined half way through.
 */

export type Drum =
  | 'kick'
  | 'snare'
  | 'clap'
  | 'hat'
  | 'open'
  | 'shaker'
  | 'rim'
  | 'bell'
  | 'low'
  | 'high';
export type Part = 'bass' | 'comp' | 'lead';

export interface Genre {
  /** Beats a minute, slowest and quickest. */
  tempo: readonly [number, number];
  /** How late every other sixteenth comes, of a sixteenth: 0 is straight, a third swings. */
  swing: number;
  minor: boolean;
  /** Notes in a chord: 2 is root and fifth, 3 a triad, 4 a seventh. */
  tones: 2 | 3 | 4;
  /** Four chords each, as steps of the scale from 0: the first few for verses, the rest for choruses. */
  verses: readonly (readonly number[])[];
  choruses: readonly (readonly number[])[];
  /** A bar of sixteenths for each drum: `x` hits, `X` harder, `o` softer. */
  drums: Partial<Record<Drum, string>>;
  /** A bar of sixteenths: `1` the root, `5` the fifth, `8` the octave, `3` the third, `-` holds. */
  bass: readonly string[];
  /** When the chords are struck: `x` all of it, `a` one note after another, `-` holds. */
  comp: readonly string[];
  /** How busy the tune is, 0 to 1. */
  busy: number;
  /** How loud it is all played, to come out level with other genres: 1 when left out. */
  loud?: number;
  /** The patch each part is played on (see `PATCHES` in `radio.ts`). */
  patches: Record<Part, string>;
}

export interface Song {
  seed: number;
  genre: Genre;
  /** Beats a minute. */
  tempo: number;
  /** The key's MIDI note, in the bass. */
  key: number;
  bars: number;
  seconds: number;
}

export type Event =
  | { at: number; drum: Drum; level: number }
  | { at: number; part: Part; patch: string; midi: number; length: number; level: number };

type Section = 'intro' | 'verse' | 'chorus' | 'break' | 'outro';
const FORM: readonly (readonly [Section, number])[] = [
  ['intro', 4],
  ['verse', 8],
  ['chorus', 8],
  ['verse', 8],
  ['chorus', 8],
  ['break', 4],
  ['chorus', 8],
  ['outro', 4],
];
export const BARS = FORM.reduce((sum, [, bars]) => sum + bars, 0);

const MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
const MINOR = [0, 2, 3, 5, 7, 8, 10] as const;
/** The five steps of each scale that go with anything. */
const SAFE = { major: [0, 1, 2, 4, 5], minor: [0, 2, 3, 4, 6] } as const;

export function writeSong(seed: number, genre: Genre): Song {
  const next = seeded(seed);
  const [slow, quick] = genre.tempo;
  const tempo = Math.round(slow + next() * (quick - slow));
  return {
    seed,
    genre,
    tempo,
    key: 33 + Math.floor(next() * 10),
    bars: BARS,
    seconds: (BARS * 240) / tempo,
  };
}

/** What part of the song a bar is in, and how far into it. */
export function sectionOf(bar: number): { section: Section; into: number; left: number } {
  let from = 0;
  for (const [section, bars] of FORM) {
    if (bar < from + bars) return { section, into: bar - from, left: from + bars - bar - 1 };
    from += bars;
  }
  return { section: 'outro', into: bar - from, left: 0 };
}

const scaleOf = ({ minor }: Genre) => (minor ? MINOR : MAJOR);
/** The MIDI note some steps up the key's scale. */
function pitch({ key, genre }: Song, step: number) {
  const scale = scaleOf(genre);
  return key + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7]!;
}

/** The chord of a bar, as a step of the scale. */
export function chordOf(song: Song, bar: number) {
  const { section, into } = sectionOf(bar);
  const { verses, choruses } = song.genre;
  const next = seeded(song.seed ^ 0xc0d);
  const [verse, chorus] = [next(), next()];
  const list = section === 'chorus' ? choruses : verses;
  const roll = section === 'chorus' ? chorus : verse;
  const chords = list[Math.floor(roll * list.length)]!;
  return chords[into % chords.length]!;
}

/** Two bars of tune, as sixteenths to steps of the scale over the chord: verses and choruses each have their own. */
function motif(song: Song, section: Section) {
  const next = seeded(song.seed ^ (section === 'chorus' ? 0xc4 : 0x5e));
  const { busy } = song.genre;
  const notes: { at: number; step: number; length: number }[] = [];
  let step = section === 'chorus' ? 4 : 2;
  for (let at = 0; at < 32;) {
    const strong = at % 4 === 0;
    const gap = next() < busy ? (next() < 0.45 ? 1 : 2) : next() < 0.6 ? 4 : 6;
    // A breath at the end of the line.
    if (at < 28 && next() < (strong ? 0.92 : 0.45 + busy * 0.5)) {
      step += Math.round((next() - 0.5) * 5);
      step = Math.max(-1, Math.min(9, step));
      notes.push({ at, step, length: Math.min(gap, 28 - at) });
    }
    at += gap;
  }
  return notes;
}

/** Everything played in a bar, with times in seconds from where the bar starts. */
export function writeBar(song: Song, bar: number): Event[] {
  const { genre } = song;
  const { section, into, left } = sectionOf(bar);
  const beat = 60 / song.tempo;
  const sixteenth = beat / 4;
  const next = seeded(song.seed + bar * 7919);
  const time = (step: number) => (step + (step % 2 ? genre.swing : 0)) * sixteenth;
  const events: Event[] = [];
  const last = bar === song.bars - 1;

  // The last bar of a section runs up to the next one.
  const fill = left === 0 && !last && section !== 'intro';
  for (const [drum, pattern] of Object.entries(genre.drums) as [Drum, string][])
    for (let step = 0; step < 16; step++) {
      const mark = pattern[step % pattern.length];
      if (!mark || mark === '.' || (last && step > 0)) continue;
      const backbone = drum === 'kick' || drum === 'snare' || drum === 'clap';
      if ((section === 'intro' && into < 2) || section === 'break' ? backbone : false) continue;
      if (fill && step >= 12 && !backbone) continue;
      const level = { X: 1, x: 0.75, o: 0.4 }[mark] ?? 0;
      events.push({ at: time(step), drum, level: level * (0.9 + next() * 0.1) });
    }
  if (fill)
    for (let step = 12; step < 16; step++)
      events.push({ at: time(step), drum: step % 2 ? 'low' : 'snare', level: 0.45 + step / 40 });
  if (into === 0 && section === 'chorus') events.push({ at: 0, drum: 'open', level: 1 });

  const chord = chordOf(song, bar);
  /** Plays a line of marks, each held through the dashes after it. */
  const line = (marks: string, strike: (mark: string, step: number, length: number) => void) => {
    for (let step = 0; step < 16; step++) {
      const mark = marks[step]!;
      if (mark === '.' || mark === '-') continue;
      let length = 1;
      while (step + length < 16 && marks[step + length] === '-') length++;
      strike(mark, step, length);
    }
  };
  const held = '1---------------';
  if (section !== 'intro' || into >= 2)
    line(last ? held : genre.bass[bar % genre.bass.length]!, (mark, step, length) => {
      const up = { '1': 0, '3': 2, '5': 4, '8': 7 }[mark] ?? 0;
      let midi = pitch(song, chord + up);
      // Down where a bass belongs.
      while (midi > 50) midi -= 12;
      events.push({
        at: time(step),
        part: 'bass',
        patch: genre.patches.bass,
        midi,
        length: length * sixteenth * 0.92,
        level: step % 4 === 0 ? 0.9 : 0.75,
      });
    });

  // Every chord the way up or down that lies nearest the middle, so that they flow into each other.
  const steps = genre.tones === 2 ? [0, 4, 7] : [0, 2, 4, 6].slice(0, genre.tones);
  const notes = steps
    .map((up) => {
      let midi = pitch(song, chord + up) + 12;
      while (midi < 53) midi += 12;
      while (midi > 53 + 12) midi -= 12;
      return genre.tones === 2 ? pitch(song, chord + up) + 12 : midi;
    })
    .sort((a, b) => a - b);
  let rolled = 0;
  line(
    last ? held.replace('1', 'x') : genre.comp[bar % genre.comp.length]!,
    (mark, step, length) => {
      const chosen = mark === 'a' ? [notes[rolled++ % notes.length]!] : notes;
      for (const midi of chosen)
        events.push({
          at: time(step),
          part: 'comp',
          patch: genre.patches.comp,
          midi,
          length: length * sixteenth * 0.95,
          level: (section === 'chorus' ? 0.8 : 0.65) * (step % 4 === 0 ? 1 : 0.85),
        });
    },
  );

  if (section === 'verse' || section === 'chorus' || last) {
    const safe = SAFE[genre.minor ? 'minor' : 'major'];
    const second = into % 2;
    if (last)
      events.push({
        at: 0,
        part: 'lead',
        patch: genre.patches.lead,
        midi: pitch(song, 0) + 36,
        length: beat * 3,
        level: 0.8,
      });
    else
      for (const { at, step, length } of motif(song, section)) {
        if (Math.floor(at / 16) !== second) continue;
        const within = at % 16;
        // The second time round, some of it is left out or said differently.
        if (into % 4 > 1 && next() < 0.18) continue;
        const turned = into % 8 > 3 && next() < 0.25 ? step + 1 : step;
        // On the beat it is a note of the chord, off it one that goes with anything.
        const tone = Math.round(turned / 2) * 2;
        const degree =
          within % 8 === 0
            ? chord + tone
            : 7 * Math.floor(turned / 5) + safe[((turned % 5) + 5) % 5]!;
        let midi = pitch(song, degree) + 36;
        while (midi > 88) midi -= 12;
        while (midi < 64) midi += 12;
        events.push({
          at: time(within),
          part: 'lead',
          patch: genre.patches.lead,
          midi,
          length: length * sixteenth * 0.9,
          level: (section === 'chorus' ? 0.95 : 0.8) * (0.85 + next() * 0.15),
        });
      }
  }
  return events.sort((a, b) => a.at - b.at);
}
