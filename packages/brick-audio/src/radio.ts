import { writeBar } from './band.ts';
import type { Drum, Event, Song } from './band.ts';
import { mixer } from './mixer.ts';
import { onAir } from './program.ts';
import type { Item, Program } from './program.ts';

/**
 * A radio: plays a station's programme (see `program.ts`) through the music channel, note by note, on
 * instruments made from a few oscillators and some noise. Another station cuts it off with a burst of
 * static. No sound files.
 */

/** How far ahead notes are put on the audio clock, in seconds, and how often, in milliseconds. */
const LOOKAHEAD = 0.7;
const TICK = 150;
/** Further apart than this the two clocks are set side by side again, in seconds. */
const DRIFT = 0.12;
/** How loud a talk's bed is next to a song. */
const BED = 0.3;

interface Patch {
  waves: readonly (readonly [wave: OscillatorType, ratio: number, cents: number, level: number])[];
  /** The filter: where it opens to and settles, as multiples of the note, and how quickly. */
  open: number;
  settle: number;
  close: number;
  attack: number;
  /** Seconds to die away while held; 0 holds. */
  decay: number;
  release: number;
  level: number;
  /** How much of it goes to the echo. */
  echo: number;
  vibrato?: number;
  /** Through an amplifier turned up too far. */
  drive?: boolean;
}

export const PATCHES: Readonly<Record<string, Patch>> = {
  // Basses.
  synthBass: {
    waves: [['sawtooth', 1, 0, 0.6], ['square', 1, 5, 0.4]],
    open: 9, settle: 3, close: 0.12, attack: 0.004, decay: 0.5, release: 0.05, level: 0.34, echo: 0,
  },
  upright: {
    waves: [['triangle', 1, 0, 1], ['sine', 2, 0, 0.3]],
    open: 8, settle: 4, close: 0.2, attack: 0.008, decay: 0.45, release: 0.08, level: 0.5, echo: 0.04,
  },
  pickBass: {
    waves: [['sawtooth', 1, 0, 0.7], ['triangle', 1, 0, 0.6]],
    open: 12, settle: 6, close: 0.1, attack: 0.003, decay: 0.6, release: 0.04, level: 0.32, echo: 0,
  },
  // Chords.
  strings: {
    waves: [['sawtooth', 1, -9, 0.5], ['sawtooth', 1, 9, 0.5]],
    open: 5, settle: 4, close: 0.6, attack: 0.09, decay: 0, release: 0.25, level: 0.075, echo: 0.35,
  },
  piano: {
    waves: [['triangle', 1, 0, 1], ['sine', 2, 2, 0.45], ['sine', 3, 0, 0.18]],
    open: 14, settle: 7, close: 0.15, attack: 0.003, decay: 0.35, release: 0.08, level: 0.15, echo: 0.12,
  },
  electric: {
    waves: [['sine', 1, 0, 1], ['sine', 2, 4, 0.25], ['sine', 7, 0, 0.06]],
    open: 12, settle: 8, close: 0.3, attack: 0.006, decay: 0.9, release: 0.2, level: 0.15, echo: 0.3,
  },
  fuzz: {
    waves: [['sawtooth', 1, -4, 0.6], ['square', 1, 4, 0.4]],
    open: 16, settle: 11, close: 0.2, attack: 0.004, decay: 1.6, release: 0.05, level: 0.1, echo: 0.08,
    drive: true,
  },
  strum: {
    waves: [['triangle', 1, 0, 0.8], ['sawtooth', 1, 3, 0.25], ['sine', 2, 0, 0.3]],
    open: 16, settle: 5, close: 0.1, attack: 0.002, decay: 0.28, release: 0.06, level: 0.13, echo: 0.12,
  },
  // Tunes.
  neon: {
    waves: [['sawtooth', 1, -7, 0.5], ['sawtooth', 1, 7, 0.5], ['square', 0.5, 0, 0.25]],
    open: 7, settle: 4, close: 0.25, attack: 0.012, decay: 0, release: 0.14, level: 0.13, echo: 0.4,
    vibrato: 5,
  },
  trumpet: {
    waves: [['sawtooth', 1, 0, 0.8], ['square', 1, 3, 0.2]],
    open: 6, settle: 4.5, close: 0.08, attack: 0.025, decay: 0, release: 0.06, level: 0.13, echo: 0.2,
    vibrato: 9,
  },
  sax: {
    waves: [['sawtooth', 1, 0, 0.6], ['triangle', 1, 5, 0.6]],
    open: 4.5, settle: 3, close: 0.2, attack: 0.04, decay: 0, release: 0.12, level: 0.17, echo: 0.35,
    vibrato: 14,
  },
  squeal: {
    waves: [['square', 1, 0, 0.6], ['sawtooth', 1, 6, 0.4]],
    open: 10, settle: 8, close: 0.2, attack: 0.004, decay: 0, release: 0.05, level: 0.065, echo: 0.18,
    vibrato: 8, drive: true,
  },
  fiddle: {
    waves: [['sawtooth', 1, 0, 0.7], ['sawtooth', 1, 8, 0.3]],
    open: 6, settle: 5, close: 0.2, attack: 0.035, decay: 0, release: 0.07, level: 0.1, echo: 0.25,
    vibrato: 16,
  },
}; // prettier-ignore

/** How loud each drum is. */
const DRUMS: Readonly<Record<Drum, number>> = {
  kick: 0.75,
  snare: 0.34,
  clap: 0.3,
  hat: 0.11,
  open: 0.13,
  shaker: 0.09,
  rim: 0.2,
  bell: 0.08,
  low: 0.34,
  high: 0.28,
};

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface Desk {
  context: BaseAudioContext;
  /** Straight out, and by way of the echo. */
  dry: AudioNode;
  wet: AudioNode;
  drive: AudioNode;
  noise: AudioBuffer;
}

/** The desk everything is played through, into a node: an echo, and an amplifier for guitars. */
export function makeDesk(context: BaseAudioContext, out: AudioNode, noise: AudioBuffer): Desk {
  const dry = context.createGain();
  dry.connect(out);
  const wet = context.createConvolver();
  wet.buffer = room(context, 1.4);
  const back = context.createGain();
  back.gain.value = 0.5;
  wet.connect(back).connect(out);
  const drive = context.createWaveShaper();
  drive.curve = Float32Array.from(
    { length: 513 },
    (_, i) => Math.tanh(((i - 256) / 256) * 9) * 0.2,
  );
  // An amplifier's own box, which takes the edge off.
  const box = context.createBiquadFilter();
  box.type = 'lowpass';
  box.frequency.value = 3800;
  drive.connect(box);
  box.connect(dry);
  return { context, dry, wet, drive, noise };
}

/** A small room's echo: noise that dies away, and loses its top first. */
function room(context: BaseAudioContext, seconds: number) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      low += (Math.random() * 2 - 1 - low) * (0.7 - 0.55 * t);
      data[i] = low * (1 - t) ** 3;
    }
  }
  return buffer;
}

/** Plays one note or beat, at a time on the audio clock. */
export function strike(desk: Desk, event: Event, at: number, loud = 1) {
  if ('drum' in event) return beat(desk, event.drum, at, event.level * DRUMS[event.drum] * loud);
  const patch = PATCHES[event.patch];
  if (!patch) return;
  const { context } = desk;
  const pitch = hertz(event.midi);
  const release = at + event.length;
  const end = release + patch.release * 5;
  const peak = patch.level * event.level * loud;
  const voice = context.createGain();
  voice.gain.setValueAtTime(0, at);
  voice.gain.linearRampToValueAtTime(peak, at + patch.attack);
  if (patch.decay) voice.gain.setTargetAtTime(0, at + patch.attack, patch.decay);
  voice.gain.setTargetAtTime(0, Math.max(release, at + patch.attack), patch.release);
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(Math.min(12000, pitch * patch.open), at);
  filter.frequency.setTargetAtTime(Math.min(9000, pitch * patch.settle), at, patch.close);
  filter.connect(voice);
  voice.connect(patch.drive ? desk.drive : desk.dry);
  let send: GainNode | null = null;
  if (patch.echo) {
    send = context.createGain();
    // What has been through the amplifier comes out quieter than it went in.
    send.gain.value = patch.echo * (patch.drive ? 0.4 : 1);
    voice.connect(send).connect(desk.wet);
  }
  // A singer's wobble, which only longer notes have time for.
  let wobble: OscillatorNode | null = null;
  let depth: GainNode | null = null;
  if (patch.vibrato && event.length > 0.25) {
    wobble = context.createOscillator();
    wobble.frequency.value = 5.4;
    depth = context.createGain();
    depth.gain.setValueAtTime(0, at + 0.15);
    depth.gain.linearRampToValueAtTime(patch.vibrato, at + 0.4);
    wobble.connect(depth);
    wobble.start(at);
    wobble.stop(end);
  }
  for (const [index, [wave, ratio, cents, level]] of patch.waves.entries()) {
    const oscillator = context.createOscillator();
    oscillator.type = wave;
    oscillator.frequency.value = pitch * ratio;
    oscillator.detune.value = cents;
    depth?.connect(oscillator.detune);
    const share = context.createGain();
    share.gain.value = level;
    oscillator.connect(share).connect(filter);
    oscillator.start(at);
    oscillator.stop(end);
    if (index === 0)
      oscillator.onended = () => {
        voice.disconnect();
        send?.disconnect();
        depth?.disconnect();
      };
  }
}

function beat({ context, dry, noise }: Desk, drum: Drum, at: number, level: number) {
  const out = context.createGain();
  out.connect(dry);
  const fade = (length: number, peak = level) => {
    out.gain.setValueAtTime(peak, at);
    out.gain.exponentialRampToValueAtTime(0.0001, at + length);
  };
  const tone = (wave: OscillatorType, from: number, to: number, drop: number, length: number) => {
    const oscillator = context.createOscillator();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + drop);
    oscillator.connect(out);
    oscillator.start(at);
    oscillator.stop(at + length);
    oscillator.onended = () => out.disconnect();
  };
  const hiss = (type: BiquadFilterType, frequency: number, length: number, to: AudioNode = out) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter).connect(to);
    source.start(at, Math.random() * 0.5, length);
    source.onended = () => {
      filter.disconnect();
      if (to === out) out.disconnect();
    };
  };
  switch (drum) {
    case 'kick':
      fade(0.28);
      return tone('sine', 150, 46, 0.09, 0.3);
    case 'snare': {
      fade(0.16);
      hiss('highpass', 1400, 0.17);
      const body = context.createOscillator();
      const thud = context.createGain();
      thud.gain.value = 0.7;
      body.type = 'triangle';
      body.frequency.setValueAtTime(230, at);
      body.frequency.exponentialRampToValueAtTime(165, at + 0.08);
      body.connect(thud).connect(out);
      body.start(at);
      body.stop(at + 0.16);
      return;
    }
    case 'clap':
      // Several hands, not quite together.
      out.gain.setValueAtTime(level, at);
      for (const late of [0.01, 0.02]) {
        out.gain.setValueAtTime(level * 0.3, at + late - 0.001);
        out.gain.setValueAtTime(level, at + late);
      }
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      return hiss('bandpass', 1500, 0.19);
    case 'hat':
      fade(0.045);
      return hiss('highpass', 7500, 0.05);
    case 'open':
      fade(0.32);
      return hiss('highpass', 6500, 0.33);
    case 'shaker':
      out.gain.setValueAtTime(0.0001, at);
      out.gain.linearRampToValueAtTime(level, at + 0.02);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
      return hiss('highpass', 5200, 0.08);
    case 'rim':
      fade(0.05);
      return tone('sine', 2500, 2300, 0.04, 0.06);
    case 'bell':
      fade(0.16);
      tone('square', 800, 800, 0.1, 0.17);
      return tone('square', 540, 540, 0.1, 0.17);
    case 'low':
    case 'high':
      fade(0.22);
      return drum === 'low'
        ? tone('sine', 210, 150, 0.1, 0.23)
        : tone('sine', 340, 270, 0.08, 0.23);
  }
}

/** Everything a song plays between two times into it, with when, in seconds into the song. */
export function between(song: Song, from: number, to: number) {
  const bar = 240 / song.tempo;
  const found: { event: Event; at: number }[] = [];
  for (let i = Math.max(0, Math.floor(from / bar) - 1); i < song.bars && i * bar < to; i++)
    for (const event of writeBar(song, i)) {
      const at = i * bar + event.at;
      if (at >= from && at < to) found.push({ event, at });
    }
  return found;
}

export class Radio {
  private strip: { gain: GainNode; tone: BiquadFilterNode; desk: Desk } | null = null;
  private program: Program | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private volume = 0;
  private tone = 1;
  /** Up to when everything is on the audio clock already, by the station's clock. */
  private done = 0;
  /** What the audio clock shows when the station's shows nothing. */
  private anchor = 0;
  private playing: Item | null = null;
  /** Told what comes on, and how far into it that is, in seconds; and again each time a station is picked. */
  onItem: ((item: Item, into: number, round: number) => void) | null = null;

  private readonly clock: () => number;
  constructor(clock: () => number = () => Date.now() / 1000) {
    this.clock = clock;
  }

  /** Turns to a station, or off. */
  tune(program: Program | null) {
    if (program === this.program) return;
    const was = this.program;
    this.program = program;
    this.playing = null;
    this.drop(was && !program ? 0.25 : 0.04);
    if (!program) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      return;
    }
    const context = mixer().wake();
    if (!context) return;
    if (was) this.crackle(context);
    this.done = this.clock() + (was ? 0.22 : 0.05);
    this.timer ??= setInterval(() => this.schedule(), TICK);
    this.schedule();
  }

  /** How loud it plays, 0 to 1, and how much of the top is let through: less from outside the car. */
  set(volume: number, tone = 1, fade = 0.3) {
    this.volume = volume;
    this.tone = tone;
    const { strip } = this;
    if (!strip) return;
    const now = strip.gain.context.currentTime;
    strip.gain.gain.setTargetAtTime(volume, now, fade / 3);
    strip.tone.frequency.setTargetAtTime(300 + 15000 * tone ** 2, now, fade / 3);
  }

  dispose() {
    this.tune(null);
    this.onItem = null;
  }

  /** Takes the station that was on off the air, with whatever it had still to play. */
  private drop(fade: number) {
    const { strip } = this;
    if (!strip) return;
    this.strip = null;
    const now = strip.gain.context.currentTime;
    strip.gain.gain.cancelScheduledValues(now);
    strip.gain.gain.setTargetAtTime(0, now, fade / 3);
    setTimeout(() => strip.gain.disconnect(), 1200 + fade * 1000);
  }

  private makeStrip(context: AudioContext, noise: AudioBuffer) {
    const gain = context.createGain();
    gain.gain.value = this.volume;
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 300 + 15000 * this.tone ** 2;
    tone.connect(gain).connect(mixer().bus('music')!);
    return { gain, tone, desk: makeDesk(context, tone, noise) };
  }

  /** The static between two stations. */
  private crackle(context: AudioContext) {
    const noise = mixer().noise();
    const bus = mixer().bus('music');
    if (!noise || !bus || context.state !== 'running') return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(900, now);
    band.frequency.exponentialRampToValueAtTime(3200, now + 0.2);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.16 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    source.connect(band).connect(gain).connect(bus);
    source.start(now, Math.random() * 0.6, 0.27);
    source.onended = () => gain.disconnect();
  }

  private schedule() {
    const { program } = this;
    const context = mixer().running;
    const noise = mixer().noise();
    if (!program || !context || !noise) return;
    const now = this.clock();
    this.strip ??= this.makeStrip(context, noise);
    // The two clocks run side by side; after a pause of one of them they are set again.
    const anchor = context.currentTime - now;
    if (Math.abs(anchor - this.anchor) > DRIFT) this.anchor = anchor;
    const live = onAir(program, now);
    if (live.item !== this.playing) {
      this.playing = live.item;
      this.onItem?.(live.item, live.into, live.round);
    }
    // What was missed while nobody could play it is over.
    let from = Math.max(this.done, now + 0.02);
    const until = now + LOOKAHEAD;
    while (from < until) {
      const { item, into, began } = onAir(program, from);
      const to = Math.min(until, began + item.seconds);
      const song = item.kind === 'song' ? item.song : item.bed;
      // A bed is the quieter parts of the song before it.
      const skip = item.kind === 'song' ? 0 : (240 / song.tempo) * 4;
      const loud = (song.genre.loud ?? 1) * (item.kind === 'talk' ? BED : 1);
      for (const { event, at } of between(song, into + skip, to - began + skip)) {
        if (item.kind === 'talk' && 'part' in event && event.part === 'lead') continue;
        strike(this.strip.desk, event, began + at - skip + this.anchor, loud);
      }
      if (to <= from) break;
      from = to;
    }
    this.done = Math.max(this.done, until);
  }
}
